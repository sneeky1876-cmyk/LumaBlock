// Keep all filtering local and limited to client-side schedules.
(() => {
  let enabled = false
  const fields = ['adPlacements','playerAds','adSlots']
  const parse = JSON.parse
  const playerData = /"(?:adPlacements|adSlots|playerAds|videoDetails)"\s*:/
  const lengths = new Map()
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
      if (details?.videoId && Number(details.lengthSeconds)>0 && !details.isLive) {
        lengths.set(details.videoId, Number(details.lengthSeconds))
        if (lengths.size > 32) lengths.delete(lengths.keys().next().value)
      }
      for (const field of fields) {
        if (Array.isArray(player[field]) && player[field].length) {
          player[field] = []
          changed = true
        }
      }
    }
    return changed
  }
  function filter(data) {
    try { clean(data) } catch { /* Leave immutable objects alone. */ }
    return data
  }
  window.addEventListener('lumablock:youtube',event=>{
    enabled = event.detail === true
    if (enabled) filter(window.ytInitialPlayerResponse)
    else lengths.clear()
  })
  // Compare media duration to the selected program, including on SPA navigations.
  window.addEventListener('lumablock:duration-request',()=>{
    if (!enabled) return
    const id = new URL(location.href).searchParams.get('v')
    const duration = lengths.get(id)
    if (duration) window.dispatchEvent(new CustomEvent('lumablock:duration',{detail:duration}))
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
    return enabled && typeof args[0]==='string' && playerData.test(args[0]) ? filter(data) : data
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
  const fetch = window.fetch
  window.fetch = async function(...args) {
    const original = await Reflect.apply(fetch,this,args)
    if (!enabled || !original.ok || !original.body || !endpoint(original.url) ||
        original.headers.get('content-type')?.includes('text/html')) return original
    try {
      const headers = new Headers(original.headers)
      headers.delete('content-length')
      headers.delete('content-encoding')
      // Resolve fetch as soon as the network response headers arrive. Buffer only
      // the targeted JSON body and run the existing filter when all bytes arrive.
      const decoder = new TextDecoder()
      const chunks = []
      const parts = []
      const body = original.body.pipeThrough(new TransformStream({
        transform(chunk) {
          chunks.push(chunk)
          parts.push(decoder.decode(chunk,{stream:true}))
        },
        flush(controller) {
          parts.push(decoder.decode())
          const text = parts.join('')
          let output = text
          try { output = rewrite(text) } catch { /* Preserve non-JSON responses. */ }
          if (output === text) {
            for (const chunk of chunks) controller.enqueue(chunk)
          } else controller.enqueue(new TextEncoder().encode(output))
        }
      }))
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
