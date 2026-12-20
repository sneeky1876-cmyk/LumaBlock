(() => {
  const sheets = new CSSStyleSheet()
  sheets.replaceSync(`
    ytd-ad-slot-renderer, ytd-display-ad-renderer, ytd-promoted-sparkles-web-renderer,
    ytd-promoted-video-renderer, ytd-in-feed-ad-layout-renderer, ytd-action-companion-ad-renderer,
    ytd-companion-slot-renderer, ytd-player-legacy-desktop-watch-ads-renderer, ytm-promoted-video-renderer,
    ytm-ad-slot-renderer, ytm-promoted-sparkles-web-renderer, #masthead-ad, .ytp-ad-overlay-container, .ytp-ad-image-overlay,
    ytd-rich-item-renderer:has(ytd-ad-slot-renderer), ytd-reel-video-renderer[is-ad],
    ytd-enforcement-message-view-model, tp-yt-paper-dialog:has(ytd-enforcement-message-view-model) {
      display: none !important;
    }
  `)
  const shortsSheet = new CSSStyleSheet()
  shortsSheet.replaceSync(`
    ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], ytm-reel-shelf-renderer {
      display: none !important;
    }
  `)
  const cleanSheet = new CSSStyleSheet()
  cleanSheet.replaceSync(`
    .ytp-ce-element, ytd-merch-shelf-renderer, ytd-ticket-shelf-renderer {
      display: none !important;
    }
  `)
  function toggleSheet(styles, sheet, on) {
    const index = styles.indexOf(sheet)
    if (on && index < 0) styles.push(sheet)
    if (!on && index >= 0) styles.splice(index, 1)
  }
  const selector = '#movie_player, .html5-video-player'
  const skipButtons = [
    '.ytp-skip-ad-button','.ytp-ad-skip-button','.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-slot button','.ytp-ad-skip-button-container button'
  ].join(',')
  let enabled = false
  let sponsorBlockEnabled = false
  let sponsorVideoId
  let sponsorSegments = []
  let revision = 0
  let player
  let attempted = false
  let lastAction
  let programLength
  window.addEventListener('lumablock:duration', event => {
    if (Number.isFinite(event.detail)) programLength = event.detail
  })
  let ytChannel = ''
  function connectYt() {
    if (ytChannel) window.removeEventListener(ytChannel + ':connected', ytConnected)
    ytChannel = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
    window.addEventListener(ytChannel + ':connected', ytConnected, {once: true})
    window.dispatchEvent(new CustomEvent('lumablock:yt-connect', {detail: ytChannel}))
    notify()
  }
  function ytConnected() {
    window.removeEventListener('lumablock:youtube-ready', connectYt)
  }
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
  async function loadSponsorSegments() {
    if (!sponsorBlockEnabled || location.pathname !== '/watch') {
      sponsorVideoId = undefined
      sponsorSegments = []
      return
    }
    const videoId = new URLSearchParams(location.search).get('v')
    if (!videoId) {
      sponsorVideoId = undefined
      sponsorSegments = []
      return
    }
    if (videoId === sponsorVideoId) return
    sponsorVideoId = videoId
    sponsorSegments = []
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(videoId))
      const prefix = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('').slice(0, 4)
      const categories = encodeURIComponent(JSON.stringify(['sponsor', 'selfpromo']))
      const response = await fetch(`https://sponsor.ajay.app/api/skipSegments/${prefix}?categories=${categories}`)
      if (!response.ok || sponsorVideoId !== videoId) return
      const data = await response.json()
      if (!Array.isArray(data) || sponsorVideoId !== videoId) return
      const entry = data.find(item => item && item.videoID === videoId)
      if (!entry || !Array.isArray(entry.segments)) return
      sponsorSegments = entry.segments
        .map(s => s?.segment)
        .filter(seg => Array.isArray(seg) && Number.isFinite(seg[0]) && Number.isFinite(seg[1]) && seg[1] > seg[0])
    } catch { /* Fail silently on network errors. */ }
  }
  document.addEventListener('timeupdate', event => {
    if (!sponsorBlockEnabled || !sponsorSegments.length) return
    const video = event.target
    if (!player?.isConnected || video !== (player.querySelector('video.html5-main-video') || player.querySelector('video')) ||
        video.seeking || video.paused || sponsorVideoId !== new URLSearchParams(location.search).get('v') ||
        player.matches('.ad-showing, .ad-interrupting')) return
    const t = video.currentTime
    for (const [start, end] of sponsorSegments) {
      if (t >= start && t < end - 0.3) {
        if (Number.isFinite(video.duration) && end <= video.duration && video.seekable.length &&
            video.seekable.end(video.seekable.length-1)>=end) {
          try { video.currentTime = end } catch {}
        }
        return
      }
    }
  }, true)
  function findPlayer() {
    if (!enabled) return
    loadSponsorSegments()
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
    if (ytChannel) window.dispatchEvent(new CustomEvent(ytChannel + ':state', {detail: enabled}))
  }
  let wantAdsSheet = false
  let wantShortsSheet = false
  let wantCleanSheet = false
  function syncSheets() {
    const styles = document.adoptedStyleSheets
    toggleSheet(styles, sheets, wantAdsSheet)
    toggleSheet(styles, shortsSheet, wantShortsSheet)
    toggleSheet(styles, cleanSheet, wantCleanSheet)
  }
  function apply(settings={}, tempAllow=[]) {
    const host = location.hostname.toLowerCase().replace(/\.$/, '')
    const now = Date.now()
    const exemptList = [...(settings.allowlist ?? []), ...tempAllow.filter(e => e && e.until > now).map(e => e.host)]
    const allowed = exemptList.some(domain=>host===domain || host.endsWith('.'+domain))
    enabled = !allowed && settings.enabled!==false && settings.ads!==false && settings.youtube!==false
    sponsorBlockEnabled = enabled && settings.sponsorBlock === true
    notify()
    wantAdsSheet = enabled && settings.cosmetic!==false
    wantShortsSheet = enabled && settings.ytHideShorts === true
    wantCleanSheet = enabled && settings.ytClean === true
    syncSheets()
    if (enabled) return findPlayer()
    sponsorVideoId = undefined
    sponsorSegments = []
    clearTimeout(timer)
    clearTimeout(pendingCheck)
    pendingCheck = undefined
    observer.disconnect()
    player = lastAction = normalSource = undefined
    attempted = false
  }
  async function load() {
    const current = ++revision
    const {settings, tempAllow} = await chrome.storage.local.get(['settings', 'tempAllow'])
    if (current===revision) apply(settings, tempAllow)
  }
  window.addEventListener('lumablock:youtube-ready', connectYt, {once: true})
  connectYt()
  for (const event of ['DOMContentLoaded','yt-navigate-finish','yt-player-updated','loadedmetadata','durationchange','canplay','playing'])
    document.addEventListener(event,()=>{ syncSheets(); findPlayer() },true)
  window.addEventListener('popstate',()=>{ syncSheets(); findPlayer() })
  window.addEventListener('hashchange',()=>{ syncSheets(); findPlayer() })
  window.addEventListener('pageshow',event=>{
    if (event.persisted && chrome.runtime?.id) load()
    else syncSheets()
  })
  chrome.storage.local.onChanged.addListener(changes=>{
    if (changes.settings || changes.tempAllow) load()
  })
  load()
})()
