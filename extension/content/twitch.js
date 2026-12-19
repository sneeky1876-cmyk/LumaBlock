(() => {
  const host = location.hostname
  const styles = new CSSStyleSheet()
  styles.replaceSync(`
    :is(#twilight-sticky-footer-root .advertisement,
      [data-a-target="stream-display-ad"], [data-test-selector="stream-display-ad"],
      [data-a-target="channel-leaderboard-ad"], .stream-display-ad,
      #twitch-ads-banner, #twitch-ads-video-companion) {
      display: none !important;
    }
  `)
  let enabled = false
  let revision = 0
  function apply(settings={}) {
    const allowed = settings.allowlist?.some(d=>host===d || host.endsWith('.'+d))
    enabled = !allowed && settings.enabled!==false && settings.ads!==false && settings.twitch!==false
    window.dispatchEvent(new CustomEvent('lumablock:twitch',{detail:enabled}))
    const sheets = document.adoptedStyleSheets
    const index = sheets.indexOf(styles)
    const hide = enabled && settings.cosmetic!==false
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
