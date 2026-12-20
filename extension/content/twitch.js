(() => {
  const host = location.hostname.toLowerCase().replace(/\.$/, '')
  const hideBanner = new CSSStyleSheet()
  hideBanner.replaceSync('.tas-adblock-overlay { display:none !important }')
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
  let player, scanTimer, discovery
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
      if (!parent) continue
      if (banner.test(value)) hide.add(parent)
      if (cta.test(value)) buttons.push(parent.closest('button,a,[role=button]') || parent)
    }
    const ad = hide.size || player.querySelector('[data-a-target="video-ad-label"],[data-test-selector="ad-banner-default-id"]')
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
    observer.disconnect()
    clearTimeout(scanTimer)
    scanTimer = undefined
    player?.querySelectorAll('[data-luma-twitch-overlay]').forEach(node=>node.removeAttribute('data-luma-twitch-overlay'))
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
  // VAFT owns the native player, including audio. Never mirror another video.
  let enabled = false, fallback = false
  function start() {
    if (enabled) window.dispatchEvent(new CustomEvent('lumablock:start-vaft',{detail:fallback}))
  }
  window.addEventListener('lumablock:vaft-ready',start)
  let revision = 0
  function apply(settings={}, tempAllow=[]) {
    const now = Date.now()
    const exceptions = [...(settings.allowlist ?? []), ...tempAllow.filter(entry=>entry && entry.until>now).map(entry=>entry.host)]
    const allowed = exceptions.some(d=>host===d || host.endsWith('.'+d))
    enabled = !allowed && settings.enabled!==false && settings.ads!==false && settings.twitch!==false
    fallback = settings.twitchPreview === true
    // Keep VAFT's playback bookkeeping active even when the notice is hidden.
    const sheets = document.adoptedStyleSheets
    const bannerIndex = sheets.indexOf(hideBanner)
    const show = enabled && settings.twitchBanner === true
    if (!show && bannerIndex<0) sheets.push(hideBanner)
    if (show && bannerIndex>=0) sheets.splice(bannerIndex,1)
    start()
    const index = sheets.indexOf(styles)
    const hide = enabled && settings.cosmetic!==false
    overlays(hide)
    if (hide && index<0) sheets.push(styles)
    if (!hide && index>=0) sheets.splice(index,1)
  }
  window.addEventListener('lumablock:replaced',()=>{
    if (enabled && chrome.runtime?.id) chrome.runtime.sendMessage({type:'twitchBlock'}).catch(()=>{})
  })
  async function load() {
    const current = ++revision
    const {settings,tempAllow} = await chrome.storage.local.get(['settings','tempAllow'])
    if (current===revision) apply(settings,tempAllow)
  }
  chrome.storage.local.onChanged.addListener(changes=>{
    if (changes.settings || changes.tempAllow) load()
  })
  window.addEventListener('pageshow', event=>{ if (event.persisted && chrome.runtime?.id) load() })
  load()
})()
