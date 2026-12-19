(() => {
  const host = location.hostname
  const spotify = host === 'open.spotify.com'
  const styles = new CSSStyleSheet()
  styles.replaceSync(spotify
    ? '#leaderboard-ad-element { display:none !important }'
    : '.soundList__item:has(.sc-promoted-icon-medium) { display:none !important }')
  const bar = '[data-testid="now-playing-bar"],[data-testid="now-playing-widget"]'
  const marker = '[data-testadtype="ad-type-ad"],[data-context-item-type="ad"],' +
    '[data-testid="ad-controls"],[data-testid="context-item-info-ad-subtitle"],' +
    '[data-testid="context-item-info-ad-title"]'
  let active = false, ad = false, revision = 0, current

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
  // Avoid rescanning the document on unrelated playlist or progress updates.
  const observer = new MutationObserver(records=>{
    for (const {target,addedNodes,attributeName} of records) {
      const affectsAd = current && (!current.isConnected || target.contains(current))
      const styleChange = attributeName === 'style' || attributeName === 'class'
      const affectsBar = target.closest?.(bar) &&
        (!styleChange || target.matches(marker) || target.querySelector(marker))
      if (affectsAd || affectsBar ||
          [...addedNodes].some(n=>n.matches?.(bar) || n.querySelector?.(bar))) {
        inspect()
        return
      }
    }
  })
  if (spotify) {
    chrome.runtime.onMessage.addListener((message,sender,reply)=>{
      if (message.type === 'audioState') reply(ad)
    })
    window.addEventListener('pagehide',()=>{
      observer.disconnect()
      active = false
      report(false)
    })
  }
  function apply(settings) {
    const enabled = settings?.enabled && settings.ads && settings.audio &&
      !settings.allowlist.some(domain=>host === domain || host.endsWith('.'+domain))
    const sheets = document.adoptedStyleSheets
    const hide = enabled && settings.cosmetic
    if (hide && !sheets.includes(styles)) sheets.push(styles)
    if (!hide && sheets.includes(styles)) sheets.splice(sheets.indexOf(styles),1)
    if (!spotify) return
    active = !!enabled
    observer.disconnect()
    if (active) observer.observe(document,{subtree:true,childList:true,
      attributeFilter:['data-testid','data-testadtype','data-context-item-type','hidden','aria-hidden','class','style']})
    inspect()
  }
  async function load() {
    const version = ++revision
    const {settings} = await chrome.storage.local.get('settings')
    if (revision === version) apply(settings)
  }
  chrome.storage.local.onChanged.addListener(({settings})=>{
    if (settings) {
      revision++
      apply(settings.newValue)
    }
  })
  window.addEventListener('pageshow',event=>{ if (event.persisted) load() })
  load()
})()
