// ISOLATED world. Only the enabled flag crosses into the page.
(() => {
  const host = location.hostname.toLowerCase().replace(/\.$/, '');
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message.type === 'hostname') reply(host);
  });
  const styles = new CSSStyleSheet();
  styles.replaceSync(`
    ins.adsbygoogle, [id^="div-gpt-ad-"], [id^="google_ads_iframe_"],
    [data-ad-slot][data-ad-client], [data-ad-unit-path],
    [id^="ad_iframe_"], [data-ad-slot-id], [data-advertisement-id], .ad-placement,
    .ad-wrapper, .ad-leaderboard, .ad-unit, .ad-zone, .adsbygoogle, .ad-container,
    #ad-banner, #ad-container, .ad-banner, .ad-slot, .advertisement {
      display: none !important;
    }
  `);

  let channel;
  let active = false;
  let intervalStart = 0;
  let reports = 0;
  function report() {
    if (!active || !chrome.runtime?.id) return;
    const now = performance.now();
    if (now - intervalStart >= 1000) {
      intervalStart = now;
      reports = 0;
    }
    if (++reports <= 10) chrome.runtime.sendMessage({type: 'popup'}).catch(() => {});
  }

  function notify() {
    window.dispatchEvent(new CustomEvent(channel + ':state', {detail: active}));
  }

  // The order of injection across worlds may differ. If MAIN is not ready,
  // reconnect once when it loads. Never reuse an earlier handshake token.
  function connect() {
    if (channel) {
      window.removeEventListener(channel + ':blocked', report);
      window.removeEventListener(channel + ':connected', connected);
    }
    channel = Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join('');
    window.addEventListener(channel + ':blocked', report);
    window.addEventListener(channel + ':connected', connected, {once: true});
    window.dispatchEvent(new CustomEvent('lumablock:connect', {detail: channel}));
    notify();
  }
  function connected() {
    window.removeEventListener('lumablock:ready', connect);
  }
  window.addEventListener('lumablock:ready', connect, {once: true});
  connect();

  function apply(settings = {}) {
    const enabled = settings.enabled !== false && !(settings.allowlist ?? [])
      .some(domain => host === domain || host.endsWith('.' + domain));
    active = enabled && settings.popups !== false;
    notify();

    const hide = enabled && settings.ads !== false && settings.cosmetic !== false;
    const sheets = document.adoptedStyleSheets;
    const index = sheets.indexOf(styles);
    if (hide && index === -1) sheets.push(styles);
    if (!hide && index !== -1) sheets.splice(index, 1);
  }

  // Page frameworks can replace adoptedStyleSheets during navigation.
  let revision = 0;
  async function refresh() {
    const current = ++revision;
    const {settings} = await chrome.storage.local.get('settings');
    if (current === revision) apply(settings);
  }
  chrome.storage.local.onChanged.addListener(({settings}) => {
    if (!settings) return;
    revision++;
    apply(settings.newValue);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && chrome.runtime?.id) refresh();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && chrome.runtime?.id) refresh();
  });
  refresh();
})();
