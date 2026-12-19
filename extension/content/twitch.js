// Top-level Twitch pages only. Keep the player running through stitched ad breaks.
(() => {
  const host = location.hostname.toLowerCase().replace(/\.$/, '')
  const markerSelector = [
    '[data-a-target="video-ad-label"]',
    '[data-a-target="video-ad-countdown"]',
    '[data-a-target="ad-countdown"]',
    '[data-test-selector="ad-banner-default-text"]'
  ].join(',')
  const playerSelector = '[data-a-target="video-player"],[data-test-selector="video-player"],.video-player,.persistent-player'
  const styles = new CSSStyleSheet()
  styles.replaceSync(`
    video[data-lumablock-ad] { filter: brightness(0) !important; }
    [data-lumablock-slots] :is(#twilight-sticky-footer-root .advertisement,
      [data-a-target="stream-display-ad"], [data-test-selector="stream-display-ad"],
      [data-a-target="channel-leaderboard-ad"], .stream-display-ad,
      #twitch-ads-banner, #twitch-ads-video-companion) {
      display: none !important;
    }
  `)
  let active, dismissed, timer, scheduled, revision = 0

  function restore() {
    if (!active) return
    const {video, button, wasMuted} = active
    active = undefined
    video.removeEventListener('volumechange', onVolume)
    video.removeAttribute('data-lumablock-ad')
    if (!wasMuted && video.muted) video.muted = false
    button.remove()
  }

  function dismiss() {
    dismissed = active?.player
    restore()
  }
  function onVolume() {
    if (active && !active.video.muted) dismiss()
  }

  function suppress(player, video) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = 'Ad break hidden · Show'
    button.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:10000;color:#e5fff9;background:#152727;border:1px solid #47726b;border-radius:20px;padding:9px 16px;font:600 14px system-ui;cursor:pointer'
    button.addEventListener('click', dismiss)
    active = {player, video, button, wasMuted:video.muted, path:location.pathname, start:Date.now()}
    video.setAttribute('data-lumablock-ad','')
    video.addEventListener('volumechange', onVolume)
    video.muted = true
    player.append(button)
  }

  function visible(element) {
    return element.checkVisibility({opacityProperty:true,visibilityProperty:true}) && element.getClientRects().length > 0
  }

  function check() {
    scheduled = undefined
    if (!chrome.runtime?.id) return stop()
    const marker = Array.from(document.querySelectorAll(markerSelector)).find(visible)
    const player = marker?.closest(playerSelector)
    if (player !== dismissed) dismissed = undefined
    // Fail open for ambiguous multi-video layouts and stale markers.
    const videos = player ? Array.from(player.querySelectorAll('video')).filter(visible) : []
    if (active && player === active.player &&
        (location.pathname !== active.path || Date.now() - active.start > 300000)) dismiss()
    if (active && (player !== active.player || videos.length !== 1 || videos[0] !== active.video)) restore()
    if (!active && player && player !== dismissed && videos.length === 1) suppress(player,videos[0])
  }

  // Observe only player subtrees. The low-frequency scan discovers replacements
  // on channel navigation without observing the chat stream.
  const observer = new MutationObserver(() => {
    scheduled ??= setTimeout(check, 60)
  })
  function scan() {
    observer.disconnect()
    clearTimeout(scheduled)
    check()
    if (!timer) return
    for (const player of document.querySelectorAll(playerSelector)) {
      observer.observe(player, {subtree:true, childList:true, attributes:true,
        attributeFilter:['hidden','data-a-target','data-test-selector']})
    }
  }
  function stop() {
    clearInterval(timer)
    clearTimeout(scheduled)
    timer = scheduled = dismissed = undefined
    observer.disconnect()
    restore()
    document.documentElement.removeAttribute('data-lumablock-slots')
    const sheets = document.adoptedStyleSheets
    const index = sheets.indexOf(styles)
    if (index >= 0) sheets.splice(index,1)
  }

  function apply(settings = {}) {
    const allowed = settings.allowlist?.some(domain => host === domain || host.endsWith('.'+domain))
    if (allowed || settings.enabled === false || settings.ads === false || settings.twitch === false) return stop()
    document.documentElement.toggleAttribute('data-lumablock-slots', settings.cosmetic !== false)
    if (timer) return
    document.adoptedStyleSheets.push(styles)
    timer = setInterval(scan, 1500)
    scan()
  }
  async function load() {
    const current = ++revision
    const {settings} = await chrome.storage.local.get('settings')
    if (current === revision) apply(settings)
  }
  chrome.storage.local.onChanged.addListener(({settings}) => {
    if (!settings) return
    revision++
    apply(settings.newValue)
  })
  window.addEventListener('pagehide', () => { revision++; stop() })
  window.addEventListener('pageshow', event => { if (event.persisted && chrome.runtime?.id) load() })
  load()
})()
