(() => {
  const host = location.hostname
  const styles = new CSSStyleSheet()
  styles.replaceSync(`
    [data-luma-twitch-overlay], [data-a-target="video-ad-label"],
    [data-a-target="video-ad-countdown"], [data-a-target="ad-countdown"],
    [data-a-target="video-ad-cta"], [data-a-target="video-ad-info"],
    [data-test-selector="ad-banner-default-id"]:not(:has(video)),
    [data-test-selector="ad-banner-default-text"],
    [data-test-selector="ad-cta-button"],
    [data-test-selector="sda-wrapper"]:not(:has(.video-ref)),
    :is(#twilight-sticky-footer-root .advertisement,
      [data-a-target="stream-display-ad"], [data-test-selector="stream-display-ad"],
      [data-a-target="channel-leaderboard-ad"], .stream-display-ad,
      #twitch-ads-banner, #twitch-ads-video-companion) {
      display: none !important;
    }
  `)
  // React sometimes renders localized ad copy without stable selectors.
  const playerSelector = '[data-a-target="video-player"],[data-test-selector="video-player"],.video-player,.persistent-player'
  const banner = /direkt nach dieser werbung|bleib dran, um den stream zu unterstützen|right after this ad|stick around to support|^(werbung|advertisement|ad)(?:\s*\(\d+:\d+\))?$/i
  const cta = /^(weitere informationen|mehr erfahren|learn more|more information)$/i
  let player, scanTimer, discovery, lastMarker
  function scan() {
    scanTimer = undefined
    if (!player?.isConnected) return
    const hide = new Set()
    const buttons = []
    const nodes = document.createTreeWalker(player,NodeFilter.SHOW_TEXT)
    while (nodes.nextNode()) {
      const node = nodes.currentNode
      const value = node.data.trim()
      if (!value || value.length>350) continue
      const parent = node.parentElement
      if (banner.test(value)) hide.add(parent)
      if (cta.test(value)) buttons.push(parent.closest('button,a,[role=button]') || parent)
    }
    const ad = hide.size || player.querySelector('[data-a-target="video-ad-label"],[data-test-selector="ad-banner-default-id"]')
    const marker = !!ad
    if (marker!==lastMarker) {
      lastMarker = marker
      window.dispatchEvent(new CustomEvent('lumablock:break',{detail:marker}))
    }
    if (ad) for (const button of buttons) hide.add(button)
    for (const node of player.querySelectorAll('[data-luma-twitch-overlay]')) {
      if (!hide.has(node)) node.removeAttribute('data-luma-twitch-overlay')
    }
    for (const node of hide) {
      if (!node.querySelector('video,input,[data-a-target="player-controls"]')) node.setAttribute('data-luma-twitch-overlay','')
    }
  }
  const observer = new MutationObserver(()=>{ scanTimer ??= setTimeout(scan,80) })
  function connect() {
    const next = document.querySelector(playerSelector)
    if (next===player) return
    if (lastMarker) window.dispatchEvent(new CustomEvent('lumablock:break',{detail:false}))
    lastMarker = false
    observer.disconnect()
    player = next
    if (player) {
      observer.observe(player,{childList:true,subtree:true,characterData:true})
      scan()
    }
  }
  function overlays(hide) {
    if (hide && !discovery) {
      connect()
      discovery = setInterval(connect,1500)
    } else if (!hide) {
      clearInterval(discovery)
      clearTimeout(scanTimer)
      observer.disconnect()
      discovery = scanTimer = player = undefined
      document.querySelectorAll('[data-luma-twitch-overlay]').forEach(node=>node.removeAttribute('data-luma-twitch-overlay'))
    }
  }
  const previewSelector = '.pbyp-player-instance video,video.pbyp-player-instance,.picture-by-picture-player video'
  let previewTimer, currentPreview, mirror, usePreview, stalled
  let recovery
  function mainVideo(small) {
    return Array.from(document.querySelectorAll('.video-ref video,.video-player__container video,.video-player video'))
      .filter(video=>video!==small && !video.matches(previewSelector) && !video.paused &&
        video.getBoundingClientRect().width>small.getBoundingClientRect().width)
      .sort((a,b)=>b.clientWidth-a.clientWidth)[0]
  }
  window.addEventListener('lumablock:hd',event=>{
    if (!enabled || !usePreview || !currentPreview || event.detail!==true) {
      recovery = undefined
      return
    }
    const main = mainVideo(currentPreview)
    if (!main) return
    const now = performance.now()
    if (recovery?.main!==main || now-recovery.last>6500) {
      const buffer = main.buffered
      const end = buffer.length ? buffer.end(buffer.length-1) : main.currentTime
      recovery = {main,after:Math.max(end,main.currentTime+1)+0.25,count:0}
    }
    recovery.last = now
    recovery.count++
  })
  // Keep the mirror inside a video-only stacking context. Twitch positions
  // its buttons and menus in a sibling of the video container.
  const layers = new CSSStyleSheet()
  layers.replaceSync(`
    [data-luma-video-plane] { isolation:isolate !important; z-index:0 !important }
    .video-player:has([data-luma-video-plane]) .video-player__overlay {
      z-index:2 !important;
    }
  `)
  function restore() {
    if (!mirror) return
    const {main,small,canvas,frame,volume,muted,wasMuted} = mirror
    small.cancelVideoFrameCallback(frame)
    canvas.parentElement?.removeAttribute('data-luma-video-plane')
    canvas.remove()
    const index = document.adoptedStyleSheets.indexOf(layers)
    if (index>=0) document.adoptedStyleSheets.splice(index,1)
    small.muted = muted
    small.volume = volume
    main.muted = wasMuted
    mirror = undefined
  }

  function displayPreview(main,small) {
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;object-fit:contain;z-index:1'
    const context = canvas.getContext('2d',{alpha:false})
    if (!context) return
    mirror = {main,small,canvas,muted:small.muted,volume:small.volume,wasMuted:main.muted,updated:performance.now()}
    function draw() {
      if (!mirror || mirror.canvas!==canvas) return
      if (!main.isConnected) return restore()
      if (small.paused || small.readyState<2) {
        mirror.frame = small.requestVideoFrameCallback(draw)
        return
      }
      try {
        if (canvas.width!==small.videoWidth || canvas.height!==small.videoHeight) {
          canvas.width = small.videoWidth
          canvas.height = small.videoHeight
        }
        context.drawImage(small,0,0)
        if (!canvas.isConnected) {
          document.adoptedStyleSheets.push(layers)
          main.parentElement.setAttribute('data-luma-video-plane','')
          main.parentElement.append(canvas)
          small.volume = main.volume
          small.muted = mirror.wasMuted
          main.muted = true
        }
        mirror.updated = performance.now()
        mirror.frame = small.requestVideoFrameCallback(draw)
      } catch { restore() }
    }
    draw()
  }

  function checkPreview() {
    const now = performance.now()
    // Keep the last good frame during short buffering gaps and React remounts.
    // A stalled element must produce a new frame before it can take over again.
    if (mirror && now-mirror.updated>1500 && !document.hidden) {
      stalled = mirror.small
      const video = stalled
      video.requestVideoFrameCallback(()=>{ if (stalled===video) stalled = undefined })
      restore()
    }
    const playable = video=>video && video!==stalled && video.isConnected && video.matches(previewSelector) &&
      !video.paused && video.readyState>=2 && video.videoWidth && video.getClientRects().length
    const next = playable(currentPreview) ? currentPreview :
      Array.from(document.querySelectorAll(previewSelector)).find(playable) || null
    if (!next && mirror && mirror.main.isConnected && !mirror.main.paused && now-mirror.updated<1000) return
    if (next!==currentPreview) {
      restore()
      recovery = undefined
      currentPreview = next
      window.dispatchEvent(new CustomEvent('lumablock:preview',{detail:!!next}))
    }
    if (!next || !usePreview) return
    const main = mainVideo(next)
    if (main && recovery?.main===main && recovery.count>=2 && now-recovery.last<6500 &&
        main.readyState>=2 && main.videoHeight>=720 && main.currentTime>recovery.after) {
      restore()
      return
    }
    if (mirror && (mirror.main!==main || !mirror.canvas.isConnected)) restore()
    if (!main || mirror || main.parentElement.contains(next)) return
    displayPreview(main,next)
  }
  function stopPreview() {
    recovery = undefined
    document.removeEventListener('playing',checkPreview,true)
    document.removeEventListener('loadeddata',checkPreview,true)
    clearInterval(previewTimer)
    previewTimer = undefined
    restore()
    currentPreview = undefined
    stalled = undefined
    window.dispatchEvent(new CustomEvent('lumablock:preview',{detail:false}))
  }
  window.addEventListener('pagehide',stopPreview)
  let enabled = false
  let revision = 0
  function apply(settings={}) {
    const allowed = settings.allowlist?.some(d=>host===d || host.endsWith('.'+d))
    enabled = !allowed && settings.enabled!==false && settings.ads!==false && settings.twitch!==false
    window.dispatchEvent(new CustomEvent('lumablock:twitch',{detail:enabled}))
    usePreview = settings.twitchPreview === true
    window.dispatchEvent(new CustomEvent('lumablock:quality',{detail:enabled && usePreview}))
    if (!enabled || !usePreview) restore()
    if (enabled && !previewTimer) {
      checkPreview()
      document.addEventListener('playing',checkPreview,true)
      document.addEventListener('loadeddata',checkPreview,true)
      previewTimer = setInterval(checkPreview,250)
    } else if (!enabled) stopPreview()
    const sheets = document.adoptedStyleSheets
    const index = sheets.indexOf(styles)
    const hide = enabled && settings.cosmetic!==false
    overlays(enabled)
    if (hide && index<0) sheets.push(styles)
    if (!hide && index>=0) sheets.splice(index,1)
  }
  window.addEventListener('lumablock:replaced',()=>{
    if (enabled && chrome.runtime?.id) chrome.runtime.sendMessage({type:'twitchBlock'}).catch(()=>{})
  })
  async function load() {
    const current = ++revision
    const {settings} = await chrome.storage.local.get('settings')
    if (current===revision) apply(settings)
  }
  chrome.storage.local.onChanged.addListener(({settings})=>{
    if (settings) { revision++; apply(settings.newValue) }
  })
  window.addEventListener('pageshow', event=>{ if (event.persisted && chrome.runtime?.id) load() })
  load()
})()
