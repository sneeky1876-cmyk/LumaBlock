// Keep all filtering local and limited to client-side schedules.
(() => {
  let enabled = false
  const fields = ['adPlacements','playerAds','adSlots']
  const parse = JSON.parse
  const playerData = /"(?:adPlacements|adSlots|playerAds|videoDetails)"\s*:/
  const lengths = new Map()
  const scheduled = new Set()
  let retriedId, retry, retryVideo, retryUrl
  function rememberProgram(details, hasSchedule) {
    if (!details?.videoId || !(Number(details.lengthSeconds)>0) || details.isLive) return
    const id = details.videoId
    if (hasSchedule) scheduled.add(id)
    lengths.set(id, Number(details.lengthSeconds))
    if (lengths.size > 32) {
      const oldest = lengths.keys().next().value
      lengths.delete(oldest)
      scheduled.delete(oldest)
    }
  }
  function cancelRetry() {
    clearTimeout(retry)
    retry = retryVideo = retryUrl = undefined
  }
  // Some pre-rolls leave the program at HAVE_NOTHING in YouTube's buffering
  // state after the ad schedule is removed. Ask the player for a fresh load
  // once, only for a standalone video that has not started.
  function watchStartup(event) {
    const video = event.target
    const player = video.closest?.('#movie_player')
    if (!enabled || !player || !(video instanceof HTMLVideoElement)) return
    const mainVideo = player.querySelector('video.html5-main-video')
    if (mainVideo && video!==mainVideo) return
    const url = new URL(location.href)
    const id = url.searchParams.get('v')
    if (!scheduled.has(id) || id===retriedId || url.pathname!=='/watch') return
    if (url.hash ||
        ['list','start','t','time_continue'].some(k=>url.searchParams.has(k))) return
    if (event.type==='playing') {
      if (player.matches('.ad-showing,.ad-interrupting')) return
      if (!Number.isFinite(video.duration) || Math.abs(video.duration-lengths.get(id))>=1.5) return
      scheduled.delete(id)
      cancelRetry()
      return
    }
    // Repeated waiting and durationchange events must not postpone recovery.
    if (retry && retryVideo===video && retryUrl===url.href) return
    cancelRetry()
    retryVideo = video
    retryUrl = url.href
    retry = setTimeout(()=>{
      cancelRetry()
      if (!enabled || !scheduled.has(id) || retriedId===id || location.href!==url.href ||
          !video.isConnected || video.paused || video.ended || video.seeking || video.error ||
          video.readyState!==0 || video.currentTime!==0 || video.buffered.length ||
          !player.matches('.ad-created:not(.ad-showing):not(.ad-interrupting)') ||
          Math.abs(video.duration-lengths.get(id))>=1.5 || !Number.isFinite(video.duration) ||
          !lengths.has(id)) return
      try {
        if (player.getPlayerState()!==3 || player.getVideoData().video_id!==id ||
            player.getCurrentTime()>0 || typeof player.loadVideoById!=='function') return
        retriedId = id
        player.loadVideoById(id)
      } catch { /* Player API unavailable or detached. */ }
    },1200)
  }
  for (const type of ['play','waiting','playing','durationchange'])
    document.addEventListener(type,watchStartup,true)
  function clean(record) {
    if (!enabled || !record || typeof record !== 'object') return false
    if (Array.isArray(record)) {
      let changed = false
      for (const item of record) changed = clean(item) || changed
      return changed
    }
    let changed = false
    for (const player of [record,record.playerResponse,record.response?.playerResponse,
      record.player,record.player?.playerResponse,record.playerResponse?.playerResponse]) {
      if (!player || typeof player !== 'object') continue
      const details = player.videoDetails
      if (player.playabilityStatus && player.playabilityStatus.status !== 'OK') continue
      rememberProgram(details, fields.some(field=>Array.isArray(player[field]) && player[field].length))
      for (const field of fields) {
        if (Array.isArray(player[field]) && player[field].length) {
          player[field] = []
          changed = true
        }
      }
      if (player.adBreakHeartbeatParams) {
        delete player.adBreakHeartbeatParams
        changed = true
      }
      if (player.auxiliaryUi?.messageRenderers?.bkaEnforcementMessageViewModel) {
        delete player.auxiliaryUi.messageRenderers.bkaEnforcementMessageViewModel
        changed = true
      }
    }
    return changed
  }
  function filter(data) {
    try { clean(data) } catch { /* Leave immutable objects alone. */ }
    return data
  }
  let ytChannel = ''
  function connectYt(event) {
    if (typeof event.detail !== 'string' || !/^[0-9a-f]{32}$/.test(event.detail)) return
    event.stopImmediatePropagation()
    window.removeEventListener('lumablock:yt-connect', connectYt, true)
    ytChannel = event.detail
    window.addEventListener(ytChannel + ':state', ev => {
      enabled = ev.detail === true
      if (enabled) filter(window.ytInitialPlayerResponse)
      else {
        cancelRetry()
        retriedId = undefined
        scheduled.clear()
        lengths.clear()
      }
    })
    window.dispatchEvent(new Event(ytChannel + ':connected'))
  }
  window.addEventListener('lumablock:yt-connect', connectYt, true)
  // Compare media duration to the selected program, including on SPA navigations.
  window.addEventListener('lumablock:duration-request', () => {
    if (!enabled) return
    const id = new URL(location.href).searchParams.get('v')
    const duration = lengths.get(id)
    if (duration) window.dispatchEvent(new CustomEvent('lumablock:duration', {detail: duration}))
  })
  if (!Object.hasOwn(window,'ytInitialPlayerResponse')) {
    let current
    Object.defineProperty(window,'ytInitialPlayerResponse',{
      configurable:true,enumerable:true,
      get() { return filter(current) },
      set(value) { current = filter(value) }
    })
  }
  // Player data can also be serialized inside a watch response or read from cache.
  JSON.parse = function(...args) {
    const data = Reflect.apply(parse,this,args)
    // Check parsed object keys directly. Avoid scanning every string in large
    // unrelated page JSON. Arrays still need a marker before traversal.
    if (!enabled || !data || typeof data !== 'object') return data
    if (Array.isArray(data) && (typeof args[0]!=='string' || !playerData.test(args[0]))) return data
    return filter(data)
  }

  function endpoint(url) {
    if (!url || !url.startsWith(location.origin+'/')) return false
    return /^\/(?:youtubei\/v1\/(?:player|get_watch)|watch|playlist)$/.test(new URL(url).pathname)
  }
  function rewrite(text) {
    if (!enabled || !playerData.test(text)) return text
    const prefix = text.match(/^\)\]\}'\s*/)?.[0] || ''
    const data = parse(text.slice(prefix.length))
    return clean(data) ? prefix + JSON.stringify(data) : text
  }
  // Forward player bytes immediately, dropping only the contents of schedule
  // arrays. Track JSON punctuation across chunks without decoding media URLs,
  // reserializing numbers, or holding up a completed player in a watch stream.
  function playerStream() {
    const stack = []
    let quoted = false, escaped = false, name = '', key = ''
    let hiding = 0, scheduleOwner, details = null
    const decoder = new TextDecoder()
    return new TransformStream({
      transform(bytes,controller) {
        let start = hiding ? bytes.length : 0
        for (let i=0;i<bytes.length;i++) {
          const b = bytes[i]
          if (scheduleOwner && b > 32 && b !== 93) {
            scheduleOwner.hasSchedule = true
            rememberProgram(scheduleOwner.details, true)
            scheduleOwner = undefined
          }
          if (details) {
            if (details.length < 65536) details.push(b)
            else details = null
          }
          if (quoted) {
            if (escaped) escaped = false
            else if (b===92) escaped = true
            else if (b===34) quoted = false
            if (quoted && name.length<16) name += String.fromCharCode(b)
            continue
          }
          if (b===34) { quoted = true; name = ''; continue }
          if (b===58) { key = name; continue }
          if (b===44) { key = ''; continue }
          if (b===123 || b===91) {
            const owner = stack[stack.length-1]
            const parent = owner?.scope
            const player = !parent || parent==='batch' ||
              (parent==='player' && (key==='playerResponse' || key==='player')) ||
              (parent==='response' && key==='playerResponse')
            let scope = 'other'
            if (b===91) {
              if (player && !key) scope = 'batch'
              if (parent==='player' && fields.includes(key)) {
                controller.enqueue(bytes.subarray(start,i+1))
                hiding = stack.length+1
                scheduleOwner = owner
                start = bytes.length
              }
            } else if (player) scope = 'player'
            else if (parent==='player' && key==='response') scope = 'response'
            else if (parent==='player' && key==='videoDetails') {
              scope = 'details'
              details = [b]
            }
            stack.push({scope})
            key = ''
          } else if (b===125 || b===93) {
            if (hiding && hiding===stack.length) {
              hiding = 0
              scheduleOwner = undefined
              start = i
            }
            if (stack.pop()?.scope==='details' && details) {
              try {
                const videoDetails = parse(decoder.decode(Uint8Array.from(details)))
                const owner = stack[stack.length-1]
                if (owner?.scope==='player') {
                  owner.details = videoDetails
                  rememberProgram(videoDetails, owner.hasSchedule)
                }
              } catch {}
              details = null
            }
            key = ''
          }
        }
        if (start<bytes.length) controller.enqueue(bytes.subarray(start))
      }
    })
  }
  const fetch = window.fetch
  window.fetch = async function(...args) {
    const original = await Reflect.apply(fetch,this,args)
    if (!enabled || !original.ok || !original.body || !endpoint(original.url) ||
        !/^(?:application\/(?:json|x-json|json\+protobuf)|text\/(?:json|plain))(?:;|$)/i.test(original.headers.get('content-type') || 'application/json')) return original
    try {
      const headers = new Headers(original.headers)
      headers.delete('content-length')
      headers.delete('content-encoding')
      const body = original.body.pipeThrough(playerStream())
      const response = new Response(body,{status:original.status,statusText:original.statusText,headers})
      for (const key of ['url','type','redirected']) Object.defineProperty(response,key,{value:original[key]})
      return response
    } catch { return original }
  }

  // Read at DONE so partial transfers, binary media and unrelated XHRs pass through.
  const cache = new WeakMap()
  const proto = XMLHttpRequest.prototype
  for (const key of ['response','responseText']) {
    const descriptor = Object.getOwnPropertyDescriptor(proto,key)
    if (!descriptor?.configurable || !descriptor.get) continue
    Object.defineProperty(proto,key,{...descriptor,get() {
      const value = descriptor.get.call(this)
      if (!enabled || this.readyState!==4 || this.status!==200 || !endpoint(this.responseURL)) return value
      if (this.responseType==='json') return filter(value)
      if (typeof value !== 'string') return value
      try {
        const previous = cache.get(this)
        if (previous?.input===value) return previous.output
        const output = rewrite(value)
        cache.set(this,{input:value,output})
        return output
      } catch { return value }
    }})
  }
  window.dispatchEvent(new Event('lumablock:youtube-ready'))
})()
