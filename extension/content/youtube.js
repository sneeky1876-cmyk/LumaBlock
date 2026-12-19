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
  let attempted = false
  let lastAction
  let programLength
  window.addEventListener('lumablock:duration',event=>{
    if (Number.isFinite(event.detail)) programLength = event.detail
  })
  let normalSource
  let timer
  let pendingCheck
  let selection
  let wasAd = false

  function visible(element) {
    return element.checkVisibility({opacityProperty:true,visibilityProperty:true}) && element.getClientRects().length > 0
  }

  function check() {
    clearTimeout(timer)
    clearTimeout(pendingCheck)
    pendingCheck = undefined
    if (!enabled || !player?.isConnected) return
    const ad = player.matches('.ad-showing, .ad-interrupting')
    // Normal playback only needs the player class transition. Subscribe to
    // descendant updates for skip controls just while an ad is showing.
    if (wasAd !== ad) {
      wasAd = ad
      observePlayer()
    }
    const video = player.querySelector('video.html5-main-video') || player.querySelector('video')
    if (!ad) {
      if (attempted && chrome.runtime?.id) chrome.runtime.sendMessage({type:'youtubeBlock'}).catch(()=>{})
      attempted = false
      lastAction = undefined
      if (video?.currentSrc && !video.paused && video.currentTime>1) normalSource = video.currentSrc
      return
    }
    timer = setTimeout(check,120)
    const source = video?.currentSrc
    const now = performance.now()
    const same = lastAction && lastAction.video===video && lastAction.source===source &&
      lastAction.duration===video?.duration
    const button = [...player.querySelectorAll(skipButtons)].find(el=>
      !el.disabled && el.getAttribute('aria-disabled') !== 'true' && visible(el))
    if (button && (!same || button!==lastAction.button || now-lastAction.time>800)) {
      attempted = true
      lastAction = {button,video,source,duration:video?.duration,time:now}
      button.click()
      return
    }
    // A pod can reuse both the element and the same blob URL. Only retry
    // after a failed seek or a new clip, never seek a known program source.
    if (!source || normalSource===source || !player.classList.contains('ad-showing') ||
        !Number.isFinite(video.duration) || video.duration<=0 || video.duration>180 ||
        video.seeking || video.ended || video.currentTime>=video.duration-0.1 ||
        !video.seekable.length || video.seekable.end(video.seekable.length-1)<video.duration-0.1 ||
        (same && now-lastAction.time<(lastAction.button ? 200 : 550))) return
    const indicators = [...player.querySelectorAll(
      '.ytp-ad-text, .ytp-ad-preview-text, .ytp-ad-duration-remaining, .ytp-ad-badge, .ytp-ad-simple-ad-badge, .ytp-ad-player-overlay, .ytp-ad-visit-advertiser-button'
    )].filter(visible)
    if (!indicators.length) return
    programLength = undefined
    window.dispatchEvent(new Event('lumablock:duration-request'))
    if (programLength && Math.abs(programLength-video.duration)<1.5) return
    // Without a known program duration or previous source, require a
    // countdown matching the media clock. Language-independent, e.g. 0:15.
    if (!programLength && !normalSource && !indicators.some(el=>{
      const match = el.textContent.match(/\b(\d{1,2}):(\d{2})\b/)
      return match && Math.abs(Number(match[1])*60+Number(match[2])-(video.duration-video.currentTime))<1.6
    })) return
    lastAction = {video,source,duration:video.duration,time:now}
    try {
      video.currentTime = video.duration
      attempted = true
    } catch { /* The source can detach during a transition. */ }
  }
  // Reset the throttle for a newly loaded clip, even on a reused blob URL.
  document.addEventListener('loadedmetadata',event=>{
    if (event.target===lastAction?.video) lastAction = undefined
  },true)
  // YouTube changes many player classes and descendants during startup.
  // Handle a batch together instead of repeating layout reads for every mutation.
  const observer = new MutationObserver(()=>{
    if (player?.matches('.ad-showing, .ad-interrupting') !== wasAd) return check()
    if (wasAd && pendingCheck === undefined) pendingCheck = setTimeout(check,16)
  })
  function observePlayer() {
    observer.observe(player,wasAd ? {childList:true,subtree:true,attributes:true,
      attributeFilter:['class','disabled','aria-disabled','hidden']} :
      {attributes:true,attributeFilter:['class']})
  }
  function findPlayer() {
    if (!enabled) return
    const next = document.getElementById('movie_player') || document.querySelector(selector)
    const currentSelection = location.pathname + '|' + new URLSearchParams(location.search).get('v')
    if (player !== next || selection !== currentSelection) {
      observer.disconnect()
      player = next
      selection = currentSelection
      lastAction = normalSource = undefined
      attempted = false
      wasAd = false
      if (player) observePlayer()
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
    clearTimeout(pendingCheck)
    pendingCheck = undefined
    observer.disconnect()
    player = lastAction = normalSource = undefined
    attempted = false
  }
  async function load() {
    const current = ++revision
    const {settings} = await chrome.storage.local.get('settings')
    if (current===revision) apply(settings)
  }
  window.addEventListener('lumablock:youtube-ready',notify)
  for (const event of ['DOMContentLoaded','yt-navigate-finish','yt-player-updated','loadedmetadata','durationchange','canplay','playing'])
    document.addEventListener(event,findPlayer,true)
  window.addEventListener('pageshow',event=>{ if (event.persisted && chrome.runtime?.id) load() })
  chrome.storage.local.onChanged.addListener(({settings})=>{
    if (settings) { revision++; apply(settings.newValue) }
  })
  load()
})()
