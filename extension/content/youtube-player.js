// Run before player initialization. Only edit explicit client-side ad schedules.
(() => {
  let enabled = false
  const fields = ['adPlacements','playerAds','adSlots']
  function clean(player) {
    if (!enabled || !player?.videoDetails?.videoId || player.playabilityStatus?.status !== 'OK') return
    try {
      for (const field of fields) {
        if (Array.isArray(player[field]) && player[field].length) player[field] = []
      }
    } catch { /* Leave immutable responses to the player. */ }
  }

  window.addEventListener('lumablock:youtube',event=>{
    enabled = event.detail === true
    if (enabled) clean(window.ytInitialPlayerResponse)
  })

  if (!Object.hasOwn(window,'ytInitialPlayerResponse')) {
    let current
    Object.defineProperty(window,'ytInitialPlayerResponse',{
      configurable:true,enumerable:true,
      get() { return current },
      set(value) {
        current = value
        clean(value)
      }
    })
  }

  // YouTube also fetches fresh player metadata when navigating between videos.
  const fetch = window.fetch
  window.fetch = async function(input,options) {
    const original = await fetch.call(this,input,options)
    if (!enabled || !original.ok || !original.url.includes('/youtubei/v1/player')) return original
    try {
      const url = new URL(original.url)
      if (url.origin !== location.origin || url.pathname !== '/youtubei/v1/player') return original
      const player = await original.clone().json()
      if (!fields.some(field=>Array.isArray(player?.[field]) && player[field].length)) return original
      clean(player)
      if (!enabled || fields.some(field=>player[field]?.length)) return original
      const headers = new Headers(original.headers)
      headers.delete('content-length')
      headers.delete('content-encoding')
      return new Response(JSON.stringify(player),{status:original.status,statusText:original.statusText,headers})
    } catch { return original }
  }
  window.dispatchEvent(new Event('lumablock:youtube-ready'))
})()
