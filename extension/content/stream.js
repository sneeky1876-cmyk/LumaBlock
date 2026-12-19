// Twitch IVS creates classic workers from a tiny importScripts blob.
// Install before the page constructs them. Only touch the player bootstrap.
(() => {
  const name = 'luma-' + crypto.randomUUID()
  const channel = new BroadcastChannel(name)
  let enabled = false
  let allowPreview = false
  window.addEventListener('lumablock:quality',event=>{
    allowPreview = event.detail===true
    configure()
  })
  // Request the normal live popout playback profile before the initial
  // playlist is chosen. Keep the original request intact for a retry.
  const pageFetch = window.fetch
  window.fetch = async function(input,init) {
    const url = typeof input==='string' ? input : input?.url
    if (!enabled || url!=='https://gql.twitch.tv/gql' || typeof init?.body!=='string' ||
        !init.body.includes('PlaybackAccessToken')) return pageFetch.apply(this,arguments)
    try {
      const operation = JSON.parse(init.body)
      for (const item of Array.isArray(operation) ? operation : [operation]) {
        const vars = item?.variables
        if (vars?.playerType==='picture-by-picture' && vars.login) {
          channel.postMessage({warm:vars.login.toLowerCase()})
        }
      }
      const vars = operation.variables
      if (operation.operationName?.startsWith('PlaybackAccessToken') && vars?.isLive &&
          !vars.isVod && vars.playerType==='site' && vars.login) {
        vars.playerType = 'popout'
        const response = await pageFetch.call(this,input,{...init,body:JSON.stringify(operation)})
        if (response.ok && (await response.clone().json()).data?.streamPlaybackAccessToken?.signature) return response
      }
    } catch { /* Retry the unchanged request below. */ }
    return pageFetch.apply(this,arguments)
  }
  let breakChannel = ''
  window.addEventListener('lumablock:break',event=>{
    breakChannel = event.detail===true ? location.pathname.split('/')[1].toLowerCase() : ''
    configure()
  })
  let previewChannel = ''
  window.addEventListener('lumablock:preview',event=>{
    previewChannel = event.detail === true ? location.pathname.split('/')[1].toLowerCase() : ''
    configure()
  })
  let lastBlock = -Infinity
  function configure() {
    channel.postMessage({enabled,previewChannel,breakChannel,allowPreview})
  }
  window.addEventListener('lumablock:twitch',event=>{
    enabled = event.detail === true
    configure()
  })
  channel.onmessage = ({data})=>{
    if (data === 'ready') configure()
    if (enabled && allowPreview && data?.login===location.pathname.split('/')[1].toLowerCase() &&
        typeof data.hd==='boolean') {
      window.dispatchEvent(new CustomEvent('lumablock:hd',{detail:data.hd}))
    }
    if (enabled && data === 'count' && performance.now()-lastBlock > 30000) {
      lastBlock = performance.now()
      window.dispatchEvent(new Event('lumablock:replaced'))
    }
  }

  function protect(channelName) {
    const bus = new BroadcastChannel(channelName)
    const nativeFetch = self.fetch.bind(self)
    const streams = new Map()
    const preferred = new Map()
    let previewLogin = '', breakLogin = ''
    let active = false, lastTrack, allowPreview = false
    const bridges = new Map()
    let delivery
    function resetDelivery() {
      if (delivery) bus.postMessage({login:delivery.login,hd:false})
      delivery = undefined
    }
    // Track media the player actually asks for, not speculative playlist probes.
    function trackDelivery(stream,text) {
      if (stream.low || !allowPreview || Number(stream.size.split('x')[1])<720) return resetDelivery()
      if (delivery?.login!==stream.login) {
        resetDelivery()
        delivery = {login:stream.login,seen:new Set()}
      }
      delivery.urls = new Set(Array.from(text.matchAll(/^(?:#EXT-X-TWITCH-PREFETCH:)?(https?:\/\/[^\r\n]+)/gm),m=>m[1]))
    }
    bus.onmessage = ({data})=>{
      if (active && data?.warm) {
        const stream = streams.get(lastTrack)
        if (stream?.login===data.warm && !stream.previewOnly && !(stream.warm?.expires>Date.now())) {
          // Request only variant URLs in advance. Fetch fresh media at the break.
          const signal = AbortSignal.timeout(1800)
          const profiles = new Set([preferred.get(stream.login) || 'site','popout','mobile_web'])
          stream.warm = {expires:Date.now()+20000,urls:new Map([...profiles].map(type=>
            [type,alternate(stream,type,signal).catch(()=>null)]))}
          if (allowPreview) bridge(stream)
        }
        return
      }
      if (typeof data?.enabled !== 'boolean') return
      allowPreview = data.allowPreview===true
      if (!allowPreview || !data.enabled) resetDelivery()
      if (!allowPreview || !data.enabled) bridges.clear()
      previewLogin = data.previewChannel
      breakLogin = data.breakChannel
      if (data.enabled && (previewLogin || breakLogin)) {
        const stream = streams.get(lastTrack)
        if (stream && !stream.previewOnly && (stream.login===previewLogin || stream.login===breakLogin) && stream.original) {
          // Start looking while Twitch is still playing its buffered segments.
          prepare(stream,stream.original)
        }
      }
      active = data.enabled === true
      if (!active) {
        for (const stream of streams.values()) {
          stream.backup = stream.original = null
          stream.warm = stream.upgrade = null
          stream.counted = false
        }
        lastTrack = undefined
      }
    }
    bus.postMessage('ready')

    function variants(text,base) {
      const result = []
      const lines = text.split(/\r?\n/)
      for (let i=0;i<lines.length-1;i++) {
        const line = lines[i]
        if (!line.startsWith('#EXT-X-STREAM-INF:')) continue
        const url = new URL(lines[i+1],base)
        if (url.protocol !== 'https:' || !url.hostname.endsWith('.ttvnw.net')) continue
        const size = line.match(/RESOLUTION=(\d+x\d+)/)?.[1]
        const codecs = line.match(/CODECS="([^"]+)"/)?.[1]
        const fps = Number(line.match(/FRAME-RATE=([\d.]+)/)?.[1])
        const rate = Number(line.match(/BANDWIDTH=(\d+)/)?.[1])
        if (size && codecs && fps && rate) result.push({url:url.href,size,codecs,fps,rate})
      }
      return result
    }

    // Ordinary broadcasts also carry twitch-trigger date ranges.
    function hasAd(text) {
      // Eligibility metadata and past ad identifiers also appear on clean streams.
      const tags = text.replace(/^#EXT-X-DATERANGE:[^\r\n]*CLASS="twitch-(?:session|stream-source)"[^\r\n]*/gm,'')
      return /^#EXTINF:[\d.]+,\s*(?:ad\b|advertisement|commercial|amazon|stitched|dcm\b)/im.test(tags) ||
        /SCTE35-OUT|CLASS="twitch-(?:stitched|ad-break|ad-pod|ad-midroll|maf-ad)|#EXT-X-CUE-OUT|ID="stitched-ad-|X-TV-TWITCH-AD-(?:AD-SESSION-ID|RADS-TOKEN)|\/(?:adsquared|_404|processing)\//i.test(tags)
    }

    async function alternate(stream,candidate,signal,flexible=false) {
      const [type,platform='web'] = candidate.split(':')
      // Public stream only. No account headers, page cookies or proxy.
      const options = {credentials:'omit',signal,redirect:'error',referrerPolicy:'no-referrer'}
      const response = await nativeFetch('https://gql.twitch.tv/gql',{
        ...options,method:'POST',
        headers:{'Client-ID':'kimne78kx3ncx6brgo4mv6wki5h1ko','Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify({
          operationName:'PlaybackAccessToken',
          query:'query PlaybackAccessToken($login:String!,$type:String!,$platform:String!){streamPlaybackAccessToken(channelName:$login,params:{platform:$platform,playerBackend:"mediaplayer",playerType:$type}){value signature}}',
          variables:{login:stream.login,type,platform}
        })
      })
      const token = (await response.json()).data?.streamPlaybackAccessToken
      if (!token?.signature || !token.value) throw Error()
      const master = new URL(stream.master)
      master.searchParams.set('platform',platform)
      master.searchParams.set('sig',token.signature)
      master.searchParams.set('token',token.value)
      master.searchParams.set('p',String(Math.floor(Math.random()*10000000)))
      const res = await nativeFetch(master,options)
      const choices = variants(await res.text(),master)
      const exact = choices.find(v=>v.size===stream.size && v.codecs===stream.codecs &&
        v.fps===stream.fps && v.rate>=stream.rate)
      if (exact) return {url:exact.url,reduced:false}
      if (flexible || allowPreview) {
        const [codec,audio] = stream.codecs.split(',')
        const compatible = choices.filter(v=>v.codecs.split(',')[1]===audio &&
          v.codecs.split(',')[0].split('.')[0]===codec.split('.')[0] &&
          Number(v.size.split('x')[1])<=Number(stream.size.split('x')[1]))
        const best = compatible.sort((a,b)=>b.rate-a.rate)[0]
        if (best && (flexible || (Number(best.size.split('x')[1])>=720 &&
            best.fps===stream.fps && best.size!==stream.size))) return {url:best.url,reduced:true}
      }
      throw Error('No matching variant')
    }

    // Some Twitch sessions retain completed ad ranges in the rolling window.
    // Recover only an explicitly resumed, independently decodable live tail.
    function liveTail(text) {
      if (!hasAd(text)) return text
      const boundary = text.lastIndexOf('#EXT-X-DISCONTINUITY\n')
      if (boundary<0 || /#EXT-X-(?:KEY|BYTERANGE):/.test(text)) throw Error()
      const before = text.slice(0,boundary)
      const tail = text.slice(boundary)
      const segments = tail.match(/^#EXTINF:.*$/gm) || []
      if (hasAd(tail) || segments.length<3 || !segments.every(line=>/,live\s*$/i.test(line)) ||
          !tail.includes('#EXT-X-PROGRAM-DATE-TIME:') ||
          (before.includes('#EXT-X-MAP:') && !tail.includes('#EXT-X-MAP:'))) throw Error()
      const header = before.split('\n').filter(line=>
        /^#EXTM3U$|^#EXT-X-(?:VERSION|TARGETDURATION|MEDIA-SEQUENCE|INDEPENDENT-SEGMENTS|SERVER-CONTROL|PART-INF)\b/.test(line))
      return header.join('\n')+'\n'+tail
    }

    async function clean(stream,url,original,signal) {
      const response = await nativeFetch(url,{signal,credentials:'omit',redirect:'error'})
      if (!response.ok) throw Error()
      const text = liveTail((await response.text()).replace(/\r\n/g,'\n'))
      if (!text.startsWith('#EXTM3U') || !text.includes('#EXTINF:') || hasAd(text) ||
          text.includes('#EXT-X-ENDLIST')) throw Error()
      // Require matching timelines. Anchor segment numbers to Twitch's original clock.
      const sequence = /#EXT-X-MEDIA-SEQUENCE:(\d+)/
      const timestamps = playlist=>Array.from(
        playlist.matchAll(/^#EXT-X-PROGRAM-DATE-TIME:([^\r\n]+)/gm),
        match=>Date.parse(match[1]))
      const nativeTimes = timestamps(original)
      const backupTimes = timestamps(text)
      const first = Number(original.match(sequence)?.[1])
      if (!Number.isFinite(first) || !sequence.test(text)) throw Error()
      // The first segment after a discontinuity can be shorter than its neighbors.
      // Use the nearest pair of actual timestamps to establish the offset.
      let difference = Infinity
      let number
      for (const [i,time] of nativeTimes.entries()) {
        for (const [j,other] of backupTimes.entries()) {
          const delta = Math.abs(time-other)
          if (delta < difference) {
            difference = delta
            number = first+i-j
          }
        }
      }
      if (difference>1100 || number<0 || Math.abs(nativeTimes.at(-1)-backupTimes.at(-1))>8000) throw Error()
      const absolute = path=>new URL(path,url).href
      return text.replace(sequence,'#EXT-X-MEDIA-SEQUENCE:'+number)
        .replace(/^([^#\r\n][^\r\n]*)/gm,absolute)
        .replace(/URI="([^"]+)"/g,(_,uri)=>'URI="'+absolute(uri)+'"')
        .replace(/^#EXT-X-TWITCH-PREFETCH:([^\r\n]+)/gm,(_,uri)=>'#EXT-X-TWITCH-PREFETCH:'+absolute(uri))
    }

    // A picture-by-picture request can precede the actual ad. Resolve only
    // the variant in advance. Fetch fresh media when the break starts.
    function bridge(stream) {
      const key = stream.login+'|'+stream.codecs+'|'+stream.size
      const previous = bridges.get(key)
      if (previous && previous.expires>Date.now()) return previous
      if (bridges.size>8) bridges.clear()
      const entry = {expires:Date.now()+45000}
      const signal = AbortSignal.timeout(1800)
      entry.options = ['autoplay:android','picture-by-picture'].map(type=>
        alternate(stream,type,signal,true).catch(()=>null))
      bridges.set(key,entry)
      return entry
    }

    async function fallback(stream,original,signal) {
      const entry = bridge(stream)
      try {
        return await Promise.any(entry.options.map(async option=>{
          const url = (await option)?.url
          if (!url || !allowPreview || !active) throw Error()
          return {url,text:await clean(stream,url,original,signal)}
        }))
      } catch {
        entry.expires = 0
        throw Error('No clean fallback')
      }
    }

    function prepare(stream,original) {
      if (!stream.pending) {
        stream.pending = replace(stream,original).finally(()=>{stream.pending = undefined})
      }
      return stream.pending
    }

    async function replace(stream,original) {
      if (Date.now()<stream.retry) return
      const controller = new AbortController()
      const timer = setTimeout(()=>controller.abort(),1900)
      let background = false
      try {
        // A slower full-quality candidate can finish after we returned 360p.
        // Always validate a fresh playlist before promoting it.
        if (stream.upgrade?.reduced && !allowPreview) stream.upgrade = null
        if (stream.upgrade) {
          const candidate = stream.upgrade
          stream.upgrade = null
          try {
            const text = await clean(stream,candidate.url,original,controller.signal)
            stream.backup = candidate.url
            stream.reduced = candidate.reduced
            stream.low = false
            preferred.set(stream.login,candidate.type)
            return text
          } catch { /* Continue with the working source. */ }
        }
        if ((stream.low || stream.reduced) && !allowPreview) stream.backup = null
        if (stream.backup && (!stream.low || Date.now()<stream.nextHD)) {
          try { return await clean(stream,stream.backup,original,controller.signal) }
          catch { stream.backup = null }
        }
        const warm = stream.warm
        stream.warm = null
        const probe = async type=>{
          const cached = warm?.expires>Date.now() && await warm.urls.get(type)
          const {url,reduced} = cached || await alternate(stream,type,controller.signal)
          if (reduced && !allowPreview) throw Error()
          const text = await clean(stream,url,original,controller.signal)
          if (reduced) await new Promise(resolve=>setTimeout(resolve,150))
          return {type,url,reduced,text}
        }
        // Race small groups so a slow web response cannot consume the entire deadline.
        const candidates = new Set([preferred.get(stream.login), 'site:ps4', 'popout',
          'site:android', 'site', 'channel_home_live', 'frontpage', 'mobile_web', 'embed', 'site:ps5', 'site:ios'])
        candidates.delete(undefined)
        const order = [...candidates]
        // A fast preview may win before later groups even start. Rotate
        // the first group on each retry so all HD profiles get a chance.
        if (stream.low) {
          stream.offset = ((stream.offset || 0)+3)%order.length
          order.push(...order.splice(0,stream.offset))
        }
        const hd = Promise.any(order.map(async (type,index)=>{
          if (index>=2) await new Promise(resolve=>setTimeout(resolve,175*Math.floor(index/2)))
          if (controller.signal.aborted || !active) throw Error()
          return probe(type)
        }))
        // Keep the clean bridge alive while periodically retrying HD.
        const choices = [hd]
        if (allowPreview) {
          const low = stream.low && stream.backup
            ? clean(stream,stream.backup,original,controller.signal).then(text=>({url:stream.backup,text}))
            : fallback(stream,original,controller.signal)
          choices.push(low.then(async result=>{
            await Promise.race([hd.catch(()=>{}),new Promise(resolve=>setTimeout(resolve,300))])
            if (!allowPreview) throw Error()
            return result
          }))
        }
        const winner = await Promise.any(choices)
        stream.low = !winner.type
        stream.reduced = !!winner.reduced
        if (stream.low) {
          stream.nextHD = Date.now()+8000
          background = true
          hd.then(candidate=>{
            if (active && stream.low && stream.backup===winner.url) stream.upgrade = candidate
          },()=>{}).finally(()=>{ clearTimeout(timer); controller.abort() })
        }
        else preferred.set(stream.login,winner.type)
        stream.backup = winner.url
        return winner.text
      } catch {
        stream.retry = Date.now() + 2200
        stream.backup = null
      } finally {
        if (!background) {
          clearTimeout(timer)
          controller.abort()
        }
      }
    }

    self.fetch = async function(input,options) {
      const response = await nativeFetch(input,options)
      if (active && delivery) {
        const url = typeof input==='string' ? input : input.url || input.href
        if (delivery.urls.has(url) && !delivery.seen.has(url)) {
          if (!response.ok) resetDelivery()
          else {
            delivery.seen.add(url)
            if (delivery.seen.size>32) delivery.seen.delete(delivery.seen.values().next().value)
            bus.postMessage({login:delivery.login,hd:true})
          }
        }
      }
      if (!response.ok || !response.url.includes('.m3u8')) return response
      try {
        const url = new URL(response.url)
        const login = url.hostname==='usher.ttvnw.net' && url.pathname.match(/\/channel\/hls\/(\w+)\.m3u8$/)?.[1]
        if (login) {
          const tracks = variants(await response.clone().text(),url)
          if (streams.size>80) streams.clear()
          // Both players can receive the same page-wide ad signal. Never
          // redirect a clean preview in response to the main player's label.
          const previewOnly = tracks.every(t=>Number(t.size.split('x')[1])<=360)
          for (const track of tracks) streams.set(track.url,{...track,login,master:url.href,previewOnly})
          return response
        }
        if (!active) return response
        // Low-latency players append sequence parameters after the master loads.
        for (const key of ['_HLS_msn','_HLS_part','_HLS_skip']) {
          if (url.searchParams.has(key)) url.searchParams.delete(key)
        }
        const stream = streams.get(url.href)
        if (!stream) return response
        const original = await response.clone().text()
        if (stream.previewOnly && !hasAd(original)) return response
        const previewActive = previewLogin === stream.login && Number(stream.size.split('x')[1]) > 360
        lastTrack = url.href
        stream.original = original
        if (!hasAd(original) && !previewActive && stream.login!==breakLogin) {
          // A single unmarked poll can occur between ads in one pod.
          if (stream.backup && stream.counted && !stream.confirming) {
            stream.confirming = true
            try {
              const held = await clean(stream,stream.backup,original,AbortSignal.timeout(650))
              if (active && (!(stream.low || stream.reduced) || allowPreview)) return new Response(held,{headers:{'Content-Type':'application/vnd.apple.mpegurl'}})
            } catch { /* The original is already playable. */ }
          }
          stream.backup = null
          stream.upgrade = null
          resetDelivery()
          stream.retry = 0
          stream.counted = false
          stream.low = false
          return response
        }
        stream.confirming = false
        const text = stream.pending
          ? await stream.pending.then(()=>replace(stream,original))
          : await prepare(stream,original)
        if (!active || ((stream.low || stream.reduced) && !allowPreview) || streams.get(url.href)!==stream) return response
        if (!text) {
          resetDelivery()
          return response
        }
        trackDelivery(stream,text)
        if (!stream.counted) bus.postMessage('count')
        stream.counted = true
        const headers = new Headers(response.headers)
        headers.delete('content-length')
        headers.delete('content-encoding')
        return new Response(text,{headers})
      } catch { return response }
    }
  }

  const prefix = '('+protect.toString()+')('+JSON.stringify(name)+');\n'
  // Some releases construct the classic IVS worker directly, bypassing Blob.
  window.Worker = new Proxy(Worker,{
    construct(target,args,receiver) {
      const url = String(args[0])
      if (args[1]?.type!=='module' && /^https:\/\/assets\.twitch\.tv\/assets\/amazon-ivs-wasmworker[\w.-]+\.js$/.test(url)) {
        const blob = new Blob([prefix,'importScripts('+JSON.stringify(url)+')'],{type:'text/javascript'})
        const local = URL.createObjectURL(blob)
        try { return Reflect.construct(target,[local,...args.slice(1)],receiver) }
        finally { URL.revokeObjectURL(local) }
      }
      return Reflect.construct(target,args,receiver)
    }
  })
  window.Blob = new Proxy(Blob,{
    construct(target,args,receiver) {
      const parts = args[0]
      if (Array.isArray(parts) && parts.length<=8 && parts.every(p=>typeof p==='string' && p.length<2048) &&
          /^\s*importScripts\(['"]https:\/\/assets\.twitch\.tv\/assets\/amazon-ivs-wasmworker[^'"]+\.js['"]\)/.test(parts.join(''))) {
        args[0] = [prefix,...parts]
      }
      return Reflect.construct(target,args,receiver)
    }
  })
})()
