// ISOLATED world. Only the popup mode crosses into the page.
(() => {
  const host = location.hostname.toLowerCase().replace(/\.$/, '');
  const isTop = window === window.top;
  const topHost = (() => {
    if (isTop) return host;
    try {
      const origins = location.ancestorOrigins;
      if (origins?.length) return new URL(origins[origins.length - 1]).hostname.toLowerCase().replace(/\.$/, '');
    } catch {}
    return host;
  })();
  if (isTop) {
    chrome.storage.local.get('scriptHosts').then(({scriptHosts})=>{
      if (scriptHosts?.includes(host) && chrome.runtime?.id)
        chrome.runtime.sendMessage({type:'runImports'}).catch(()=>{})
    });
  }
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'hostname' && isTop) reply(host);
  });
  const styles = new CSSStyleSheet();
  styles.replaceSync(`
    ins.adsbygoogle, [id^="div-gpt-ad-"], [id^="google_ads_iframe_"],
    [data-ad-slot][data-ad-client], [data-ad-unit-path], [data-google-query-id],
    [id^="ad_iframe_"], [id^="ad-slot-"], [data-ad-slot-id], [data-advertisement-id],
    .ad-placement, .ad-wrapper, .ad-leaderboard, .ad-unit, .ad-zone, .adsbygoogle,
    .ad-container, #ad-banner, #ad-container, .ad-banner, .ad-slot, .advertisement,
    .adsbox, .adbox, .adbox-wrapper, .banner_ads, .banner-ads, .textads,
    .ad-space, .ad-box, .ad-block, .ad-sidebar, .sponsored-ad, .google-ad,
    object[data*="_ads_banner."], embed[src*="_ads_banner."],
    object[data*="/ad_banner"], embed[src*="/ad_banner"],
    object[data*="/ads_banner"], embed[src*="/ads_banner"] {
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
        !(target instanceof Element) || !target.matches(overlays) || target.hasAttribute('data-luma-dismissed-ad')) return;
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
  let initialized = false;
  let strict = false;
  let active = false;
  let gpcEnabled = false;
  let stealthEnabled = false;
  let fpEnabled = false;
  let unwrapLinks = false;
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

  function notifyFp() {
    if (!initialized) return;
    window.dispatchEvent(new CustomEvent('lumablock:fp', {detail: fpEnabled}));
  }

  function notify() {
    if (!initialized) return;
    window.dispatchEvent(new CustomEvent(channel + ':state', {detail: active ? (strict ? "strict" : "basic") : "off"}));
    if (gpcEnabled) window.dispatchEvent(new CustomEvent(channel + ':gpc', {detail: true}));
    if (stealthEnabled) window.dispatchEvent(new CustomEvent(channel + ':stealth', {detail: true}));
    notifyFp();
  }

  function unwrapClick(event) {
    if (!unwrapLinks) return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    const anchor = event.target?.closest?.('a[href]');
    if (!anchor) return;
    let url;
    try { url = new URL(anchor.href, location.href); } catch { return; }
    const h = url.hostname.toLowerCase();
    let target;
    if ((h === 'google.com' || h.endsWith('.google.com')) && url.pathname === '/url') {
      target = url.searchParams.get('q') || url.searchParams.get('url');
    } else if ((h === 'l.facebook.com' || h === 'lm.facebook.com') && url.pathname === '/l.php') {
      target = url.searchParams.get('u');
    } else if (h === 'out.reddit.com' && url.pathname === '/') {
      target = url.searchParams.get('url');
    } else if (h === 'l.instagram.com' && url.pathname === '/') {
      target = url.searchParams.get('u');
    } else if ((h === 'youtube.com' || h.endsWith('.youtube.com')) && url.pathname === '/redirect') {
      target = url.searchParams.get('q');
    }
    if (!target || !/^https?:\/\//i.test(target)) return;
    try {
      const dest = new URL(target);
      if (dest.protocol === 'http:' || dest.protocol === 'https:') {
        anchor.href = dest.href;
      }
    } catch {}
  }
  document.addEventListener('click', unwrapClick, true);
  document.addEventListener('auxclick', unwrapClick, true);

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
  window.addEventListener('lumablock:fp-ready', notifyFp);
  connect();

  const annoyanceStyle = new CSSStyleSheet();
  annoyanceStyle.replaceSync(`
    #onetrust-consent-sdk, #CybotCookiebotDialog, #CybotCookiebotDialogBodyUnderlay,
    #didomi-host, .qc-cmp2-container, #truste-consent-track, #usercentrics-root,
    .klaro, .cmplz-cookiebanner, .cky-consent-container, .osano-cm-window,
    #cookie-law-info-bar, #moove_gdpr_cookie_info_bar, [id^="sp_message_container_"],
    .fc-consent-root, .fc-ab-root, .fc-dialog-overlay, .fc-monetization-dialog-container,
    #admiral-overlay, #consent_blackbar, #cookiescript_injected {
      display: none !important;
    }
  `);
  const siteStyle = new CSSStyleSheet();
  let lastSiteCss = '';
  let wantStyles = false;
  let wantAnnoyances = false;
  let wantSite = false;
  let sheetTimer;

  function toggleSheet(sheets, sheet, on) {
    const idx = sheets.indexOf(sheet);
    if (on && idx === -1) sheets.push(sheet);
    if (!on && idx !== -1) sheets.splice(idx, 1);
  }

  function syncSheets() {
    const sheets = document.adoptedStyleSheets;
    toggleSheet(sheets, interstitialStyle, interstitials);
    toggleSheet(sheets, styles, wantStyles);
    toggleSheet(sheets, annoyanceStyle, wantAnnoyances);
    toggleSheet(sheets, siteStyle, wantSite);
  }

  function syncSheetsSoon() {
    syncSheets();
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(syncSheets, 150);
  }

  // O(labels) domain suffix lookup instead of scanning all stored domains.
  function lookupCosmetics(source, targetHost, out) {
    if (!source) return;
    let domain = targetHost;
    while (domain) {
      const list = source[domain];
      if (list) for (const s of list) if (!out.includes(s)) out.push(s);
      const dot = domain.indexOf('.');
      if (dot === -1) break;
      domain = domain.slice(dot + 1);
    }
  }

  function apply(settings = {}, tempAllow = [], cosmeticRules = {}, listCosmetics = {}) {
    const now = Date.now();
    const exemptList = [...(settings.allowlist ?? []), ...tempAllow.filter(e => e && e.until > now).map(e => e.host)];
    const isExempt = h => exemptList.some(domain => h === domain || h.endsWith('.' + domain));
    const enabled = settings.enabled !== false && !isExempt(host) && !isExempt(topHost);
    strict = settings.strictPopups !== false;
    active = enabled && settings.popups !== false;
    gpcEnabled = enabled && settings.gpc !== false;
    stealthEnabled = enabled && settings.antiAdblock !== false;
    fpEnabled = enabled && settings.fingerprint !== false;
    unwrapLinks = enabled && settings.unwrapLinks !== false;
    initialized = true;
    notify();

    wantStyles = enabled && settings.ads !== false && settings.cosmetic !== false;
    wantAnnoyances = enabled && settings.annoyances !== false;
    const wasEnabled = interstitials;
    interstitials = enabled && settings.interstitials !== false;
    if (wasEnabled && !interstitials) {
      for (const element of document.querySelectorAll('[data-luma-dismissed-ad],[data-luma-unlock]')) {
        element.removeAttribute('data-luma-dismissed-ad');
        element.removeAttribute('data-luma-unlock');
      }
    }

    const matchedSelectors = [];
    if (enabled) {
      lookupCosmetics(cosmeticRules, host, matchedSelectors);
      lookupCosmetics(listCosmetics, host, matchedSelectors);
    }
    const validSelectors = matchedSelectors.filter(s => {
      try { return CSS.supports(`selector(${s})`); } catch { return false; }
    });
    const nextCss = validSelectors.length
      ? validSelectors.map(s => `${s} { display: none !important; }`).join('\n')
      : '';
    if (nextCss !== lastSiteCss) {
      lastSiteCss = nextCss;
      try { siteStyle.replaceSync(nextCss); } catch { siteStyle.replaceSync(''); }
    }
    wantSite = !!nextCss;
    syncSheets();
  }

  // Page frameworks can replace adoptedStyleSheets during SPA navigation.
  let revision = 0;
  async function refresh() {
    const current = ++revision;
    const {settings, tempAllow, cosmeticRules, listCosmetics} =
      await chrome.storage.local.get(['settings', 'tempAllow', 'cosmeticRules', 'listCosmetics']);
    if (current === revision) apply(settings, tempAllow, cosmeticRules, listCosmetics);
  }
  chrome.storage.local.onChanged.addListener(changes => {
    if (!changes.settings && !changes.tempAllow && !changes.cosmeticRules && !changes.listCosmetics) return;
    refresh();
  });
  window.addEventListener('popstate', syncSheetsSoon);
  window.addEventListener('hashchange', syncSheetsSoon);
  window.addEventListener('pageshow', event => {
    if (event.persisted && chrome.runtime?.id) refresh();
    else syncSheets();
  });
  refresh();
})();
