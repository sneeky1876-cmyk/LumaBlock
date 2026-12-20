(() => {
  const host = location.hostname.toLowerCase().replace(/\.$/, '')
  const spotify = host === 'open.spotify.com'
  const soundcloud = host === 'soundcloud.com' || host.endsWith('.soundcloud.com')
  const deezer = host === 'deezer.com' || host.endsWith('.deezer.com')
  const pandora = host === 'pandora.com' || host.endsWith('.pandora.com')
  const styles = new CSSStyleSheet()
  styles.replaceSync(spotify
    ? `#leaderboard-ad-element, [data-testid="ad-slot-container"], [data-testid="hpto-parent-container"],
       [data-testid="in-stream-ad"], [data-testid="billboard-ad"], [data-testid="hpto-ad"],
       [data-testid="ad-banner"], [data-testid="audio-ad-container"], [data-testid="sponsorship-slot"],
       [data-testid="video-ad-container"], [data-testid="display-ad-container"], [data-testid="marquee-ad"],
       a[data-context-item-type="ad"], div[aria-label="Advertisement"],
       [href^="https://adclick.g.doubleclick.net/"], .ads-container,
       .ad-slot-container, .ReactModal__Overlay:has([data-testid="in-stream-ad"]) { display:none !important }`
    : soundcloud
      ? `.soundList__item:has(.sc-promoted-icon-medium), .soundList__item:has(.sc-promoted-icon-small),
         .visualSound__wrapper:has(.sc-promoted-icon-medium), .visualSound__wrapper:has(.sc-promoted-icon-small),
         .stream__item:has(.sc-promoted-icon-medium), .stream__item:has(.sc-promoted-icon-small),
         .audibleTile:has(.sc-promoted-icon-medium), .audibleTile:has(.sc-promoted-icon-small),
         .inStreamAd, .adOverlay, .promoted-track, [data-test-id="promoted-track"],
         .adUnit, .companion-ad, .visualAd, .displayAd, .audioAdOverlay,
         .streamAd, .leaderboardAd, .sc-ad-slot { display:none !important }`
      : deezer
        ? `.ads-container, .ad-banner, [data-testid="ad-banner"], .page-ads, #ads_container { display:none !important }`
        : pandora
          ? `.DisplayAdController, .AdContainer, .AudioAdContainer, .VideoAdContainer, [data-qa="ad_container"] { display:none !important }`
          : '')
  const bar = '[data-testid="now-playing-bar"],[data-testid="now-playing-widget"]'
  const marker = '[data-testadtype="ad-type-ad"],[data-testadtype="ad-type-ad-audio"],' +
    '[data-testadtype="ad-type-ad-video"],[data-context-item-type="ad"],' +
    '[data-testid="ad-controls"],[data-testid="context-item-info-ad-subtitle"],' +
    '[data-testid="context-item-info-ad-title"],[data-testid="context-item-info-ad-advertiser"],' +
    '[data-testid="ad-progress-bar"],[data-testid="ad-link"],[data-testid="ad-icon"],' +
    '[data-testid="sponsored-badge"],[data-testid="ad-advertiser-name"],' +
    '[data-testid="ad-cta-button"],[data-testid="ad-companion-card"],[data-testid="ad-info"]'
  const scAdMarker = '.playControls.m-playingAd, .playControls__adBanner, .audioAd, .playbackSoundBadge__adBadge'
  let active = false, initialized = false, hideSheet = false, ad = false, revision = 0, current, sheetTimer
  const scMuted = new Map()

  function syncSheet() {
    const sheets = document.adoptedStyleSheets
    const idx = sheets.indexOf(styles)
    if (hideSheet && idx === -1) sheets.push(styles)
    if (!hideSheet && idx !== -1) sheets.splice(idx, 1)
  }
  function syncSheetSoon() {
    syncSheet()
    clearTimeout(sheetTimer)
    sheetTimer = setTimeout(syncSheet, 150)
  }

  let spChannel = ''
  function notifySpotify() {
    if (spotify && initialized && spChannel) window.dispatchEvent(new CustomEvent(spChannel + ':state', {detail: active}))
  }
  function connectSpotify() {
    if (spChannel) window.removeEventListener(spChannel + ':connected', spConnected)
    spChannel = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
    window.addEventListener(spChannel + ':connected', spConnected, {once: true})
    window.dispatchEvent(new CustomEvent('lumablock:sp-connect', {detail: spChannel}))
    notifySpotify()
  }
  function spConnected() {
    window.removeEventListener('lumablock:spotify-ready', connectSpotify)
  }

  function report(next) {
    if (ad === next) return
    ad = next
    if (chrome.runtime?.id) chrome.runtime.sendMessage({type:'audioChanged'}).catch(()=>{})
  }
  function inspect() {
    current = undefined
    if (active) {
      for (const root of document.querySelectorAll(bar)) {
        current = [root,...root.querySelectorAll(marker)].find(node => node.matches(marker) &&
          !node.closest('[aria-hidden="true"],[hidden]') && node.checkVisibility({visibilityProperty:true}))
        if (current) break
      }
    }
    report(!!current)
  }
  function restoreScMedia() {
    for (const [el, owned] of scMuted) {
      if (owned && el.muted) el.muted = false
    }
    scMuted.clear()
  }
  function inspectSoundCloud() {
    if (!active) {
      restoreScMedia()
      return
    }
    const playingAd = [...document.querySelectorAll(scAdMarker)].some(node =>
      !node.closest('[aria-hidden="true"],[hidden]') && node.checkVisibility({visibilityProperty:true}))
    if (playingAd) {
      for (const media of document.querySelectorAll('audio, video')) {
        if (media.paused || media.ended || scMuted.has(media) || media.muted) continue
        scMuted.set(media, true)
        media.muted = true
      }
    } else if (scMuted.size) {
      restoreScMedia()
    }
  }
  // Avoid rescanning the document on unrelated playlist or progress updates.
  const observer = new MutationObserver(records=>{
    if (soundcloud) {
      inspectSoundCloud()
      return
    }
    for (const {target,addedNodes,attributeName} of records) {
      const affectsAd = current && (!current.isConnected || target.contains(current))
      const styleChange = attributeName === 'style' || attributeName === 'class'
      const affectsBar = target.closest?.(bar) &&
        (!styleChange || target.matches(marker) || target.querySelector(marker))
      const affectsBarVisibility = attributeName && target.querySelector?.(bar)
      if (affectsAd || affectsBar || affectsBarVisibility ||
          [...addedNodes].some(n=>n.matches?.(bar) || n.querySelector?.(bar))) {
        inspect()
        return
      }
    }
  })
  if (spotify) {
    window.addEventListener('lumablock:spotify-ready', connectSpotify, {once: true})
    connectSpotify()
    chrome.runtime.onMessage.addListener((message,sender,reply)=>{
      if (message?.type === 'audioState') reply(ad)
    })
    window.addEventListener('pagehide',()=>{
      observer.disconnect()
      active = false
      notifySpotify()
      report(false)
    })
  } else if (soundcloud) {
    // Playback can start without a DOM mutation, even when the ad marker is
    // already rendered. A manual unmute is respected until that break ends.
    document.addEventListener('play',inspectSoundCloud,true)
    document.addEventListener('volumechange',event=>{
      if (scMuted.has(event.target) && !event.target.muted) scMuted.set(event.target, false)
    },true)
    window.addEventListener('pagehide',()=>{
      observer.disconnect()
      active = false
      restoreScMedia()
    })
  }
  function apply(settings, tempAllow = []) {
    const now = Date.now()
    const exemptList = [...(settings?.allowlist ?? []), ...tempAllow.filter(e => e && e.until > now).map(e => e.host)]
    const enabled = !!(settings?.enabled && settings.ads && settings.audio &&
      !exemptList.some(domain=>host === domain || host.endsWith('.'+domain)))
    hideSheet = enabled && settings.cosmetic !== false
    syncSheet()
    active = enabled
    initialized = true
    if (spotify) {
      notifySpotify()
      observer.disconnect()
      if (active) observer.observe(document,{subtree:true,childList:true,
        attributeFilter:['data-testid','data-testadtype','data-context-item-type','hidden','aria-hidden','class','style']})
      inspect()
    } else if (soundcloud) {
      observer.disconnect()
      if (active) observer.observe(document,{subtree:true,childList:true,
        attributeFilter:['class','hidden','aria-hidden','style']})
      inspectSoundCloud()
    }
  }
  async function load() {
    const version = ++revision
    const {settings, tempAllow} = await chrome.storage.local.get(['settings', 'tempAllow'])
    if (revision === version) apply(settings, tempAllow)
  }
  chrome.storage.local.onChanged.addListener(changes=>{
    if (changes.settings || changes.tempAllow) load()
  })
  window.addEventListener('popstate', syncSheetSoon)
  window.addEventListener('hashchange', syncSheetSoon)
  window.addEventListener('pageshow',event=>{
    if (event.persisted && chrome.runtime?.id) load()
    else syncSheet()
  })
  load()
})()
