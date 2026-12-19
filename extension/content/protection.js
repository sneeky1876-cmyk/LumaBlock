// ISOLATED world. Only the popup mode crosses into the page.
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

  // A one-shot CSS event finds inserted overlays without scanning every DOM mutation.
  const overlays = [
    '#ad-interstitial', '#interstitial-ad', '#interstitialAd', '#interstitial_ad',
    '.ad-interstitial', '.interstitial-ad', '.interstitialAd', '.interstitial_ad',
    '[id^="google_ads_interstitial"]', '[id^="google_vignette"]',
    'ins.adsbygoogle[data-vignette-loaded="true"]', 'iframe[name="google_vignette"]',
    '[data-ad-format="interstitial"]', '[data-ad-type="interstitial"]',
    '#ad-overlay', '.ad-overlay', '#ad-modal', '.ad-modal', '.ad-takeover',
    '.ad-interstitial-backdrop', '.interstitial-ad-backdrop',
    ':is(dialog,[role="dialog"],[aria-modal="true"]):has(> iframe[src*="doubleclick.net/"])'
  ].join(',');
  const interstitialStyle = new CSSStyleSheet();
  interstitialStyle.replaceSync(`
    @keyframes luma-dismiss-ad { from { opacity:0 } to { opacity:0 } }
    :is(${overlays}) {
      visibility:hidden !important;
      pointer-events:none !important;
      animation:luma-dismiss-ad 1ms !important;
    }
    :is(${overlays})::backdrop { display:none !important; }
    [data-luma-unlock]:has([data-luma-dismissed-ad]):not(:has(:modal,[aria-modal="true"]:not([data-luma-dismissed-ad]))) {
      overflow-y:auto !important;
    }
    [data-luma-dismissed-ad]:not(dialog) { display:none !important; }
  `);
  let interstitials = false;
  function dismiss(event) {
    const target = event.target;
    if (!interstitials || event.animationName !== 'luma-dismiss-ad' ||
        !target.matches(overlays) || target.hasAttribute('data-luma-dismissed-ad')) return;
    if (target instanceof HTMLDialogElement) {
      if (!target.open) return;
      target.close();
    } else {
      target.setAttribute('data-luma-dismissed-ad','');
      for (const root of [document.documentElement, document.body]) {
        if (root && getComputedStyle(root).overflowY === 'hidden') root.setAttribute('data-luma-unlock','');
      }
    }
    if (chrome.runtime?.id) chrome.runtime.sendMessage({type:'interstitial'}).catch(() => {});
  }
  document.addEventListener('animationstart', dismiss, true);

  let channel;
  let strict = false;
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
    window.dispatchEvent(new CustomEvent(channel + ':state', {detail: active ? (strict ? "strict" : "basic") : "off"}));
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
    strict = settings.strictPopups !== false;
    active = enabled && settings.popups !== false;
    notify();

    const hide = enabled && settings.ads !== false && settings.cosmetic !== false;
    const sheets = document.adoptedStyleSheets;
    const wasEnabled = interstitials;
    interstitials = enabled && settings.interstitials !== false;
    const overlayIndex = sheets.indexOf(interstitialStyle);
    if (interstitials && overlayIndex === -1) sheets.push(interstitialStyle);
    if (!interstitials && overlayIndex !== -1) sheets.splice(overlayIndex, 1);
    if (wasEnabled && !interstitials) {
      for (const element of document.querySelectorAll('[data-luma-dismissed-ad],[data-luma-unlock]')) {
        element.removeAttribute('data-luma-dismissed-ad');
        element.removeAttribute('data-luma-unlock');
      }
    }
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
