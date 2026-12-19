(() => {
  const sheets = new CSSStyleSheet()
  sheets.replaceSync(`
    ytd-ad-slot-renderer, ytd-display-ad-renderer, ytd-promoted-sparkles-web-renderer,
    ytd-promoted-video-renderer, ytd-in-feed-ad-layout-renderer, ytd-action-companion-ad-renderer,
    ytd-companion-slot-renderer, ytd-player-legacy-desktop-watch-ads-renderer, ytm-promoted-video-renderer,
    ytm-ad-slot-renderer, #masthead-ad, .ytp-ad-overlay-container, .ytp-ad-image-overlay,
    ytd-rich-item-renderer:has(ytd-ad-slot-renderer), ytd-reel-video-renderer[is-ad] {
      display: none !important;
    }
  `)
  const selector = '#movie_player, .html5-video-player'
  const skipButtons = [
    '.ytp-skip-ad-button','.ytp-ad-skip-button','.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-slot button','.ytp-ad-skip-button-container button'
  ].join(',')
  let enabled = false
  let revision = 0
  let player
  let attempt
  let normalSource
  let timer

  function visible(element) {
    return element.checkVisibility({opacityProperty:true,visibilityProperty:true}) && element.getClientRects().length > 0
  }

  function check() {
    clearTimeout(timer)
    if (!enabled || !player?.isConnected) return
    const video = player.querySelector('video.html5-main-video') || player.querySelector('video')
    const ad = player.matches('.ad-showing, .ad-interrupting')
    if (!ad) {
      if (attempt && chrome.runtime?.id) chrome.runtime.sendMessage({type:'youtubeBlock'}).catch(()=>{})
      attempt = undefined
      if (video?.currentSrc) normalSource = video.currentSrc
      return
    }
    // Retry only while the player reports an ad. A visible skip control can
    // become enabled without a DOM mutation when a countdown finishes.
    timer = setTimeout(check,250)
    const button = [...player.querySelectorAll(skipButtons)].find(el=>
      !el.disabled && el.getAttribute('aria-disabled') !== 'true' && visible(el))
    if (button && button !== attempt?.button) {
      attempt = {button}
      button.click()
      return
    }
    // Seek only a separate, short and fully seekable ad clip. A main video
    // with an inserted ad on the same timeline must never be jumped to its end.
    if (attempt || !video?.currentSrc || !normalSource || normalSource === video.currentSrc ||
        !player.classList.contains('ad-showing') || ![...player.querySelectorAll('.ytp-ad-text, .ytp-ad-preview-text, .ytp-ad-duration-remaining')].some(visible) ||
        !Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 90 ||
        video.seeking || video.ended || !video.seekable.length ||
        video.seekable.end(video.seekable.length-1) < video.duration-0.1) return
    attempt = {video}
    video.currentTime = video.duration
  }
  const observer = new MutationObserver(check)
  function findPlayer() {
    if (!enabled) return
    const next = document.querySelector(selector)
    if (player !== next) {
      observer.disconnect()
      player = next
      attempt = normalSource = undefined
      if (player) observer.observe(player,{childList:true,subtree:true,attributes:true,
        attributeFilter:['class','disabled','aria-disabled','hidden']})
    }
    check()
  }
  function notify() {
    window.dispatchEvent(new CustomEvent('lumablock:youtube',{detail:enabled}))
  }
  function apply(settings={}) {
    const allowed = settings.allowlist?.some(domain=>location.hostname===domain || location.hostname.endsWith('.'+domain))
    enabled = !allowed && settings.enabled!==false && settings.ads!==false && settings.youtube!==false
    notify()
    const styles = document.adoptedStyleSheets
    const index = styles.indexOf(sheets)
    const hide = enabled && settings.cosmetic!==false
    if (hide && index<0) styles.push(sheets)
    if (!hide && index>=0) styles.splice(index,1)
    if (enabled) return findPlayer()
    clearTimeout(timer)
    observer.disconnect()
    player = attempt = normalSource = undefined
  }
  async function load() {
    const current = ++revision
    const {settings} = await chrome.storage.local.get('settings')
    if (current===revision) apply(settings)
  }
  window.addEventListener('lumablock:youtube-ready',notify)
  for (const event of ['DOMContentLoaded','yt-navigate-finish','yt-player-updated','loadedmetadata','playing'])
    document.addEventListener(event,findPlayer,true)
  window.addEventListener('pageshow',event=>{ if (event.persisted && chrome.runtime?.id) load() })
  chrome.storage.local.onChanged.addListener(({settings})=>{
    if (settings) { revision++; apply(settings.newValue) }
  })
  load()
})()
