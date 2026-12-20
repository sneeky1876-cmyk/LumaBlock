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
  let scriptsTriggered = false;
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'hostname' && isTop) reply(host);
  });
  const STYLES_CSS = `
    ins.adsbygoogle, [id^="div-gpt-ad-"], [id^="google_ads_iframe_"],
    [data-ad-slot], [data-ad-unit-path], [data-google-query-id],
    [id^="ad_iframe_"], [id^="ad-slot-"], [data-ad-slot-id], [data-advertisement-id],
    .ad-placement, .ad-wrapper, .ad-leaderboard, .ad-unit, .ad-zone, .adsbygoogle,
    .ad-placeholder, .ad-unit-container, .ad-banner-wrapper, .ad-container-top,
    .ad-banner-top, .ad-300x250, .ad-728x90, .ad-320x50, .ad-160x600,
    [data-ad-client^="ca-pub-"], [id^="gpt-ad-"], [id^="ad-placement-"],
    .ad-container, #ad-banner, #ad-container, .ad-banner, .ad-slot, .advertisement,
    .adsbox, .adbox, .adbox-wrapper, .banner_ads, .banner-ads, .textads,
    .ad-space, .ad-box, .ad-block, .ad-sidebar, .sponsored-ad, .google-ad, .google-auto-placed,
    .OUTBRAIN, .outbrain-widget, [data-widget-id*="outbrain"], [id^="taboola-"], .taboola-container, .trc_related_container,
    [data-revcontent], .mgbox, [id^="M"][id*="ScriptRoot"],
    object[data*="_ads_banner."], embed[src*="_ads_banner."],
    object[data*="/ad_banner"], embed[src*="/ad_banner"],
    object[data*="/ads_banner"], embed[src*="/ads_banner"] {
      display: none !important;
    }
  `;
  let styles;

  // A one-shot CSS event finds inserted overlays without scanning every DOM mutation.
  const overlays = '#ad-interstitial,#interstitial-ad,#interstitialAd,#interstitial_ad,.ad-interstitial,.interstitial-ad,.interstitialAd,.interstitial_ad,[id^="google_ads_interstitial"],[id^="google_vignette"],ins.adsbygoogle[data-vignette-loaded="true"],iframe[name="google_vignette"],[data-ad-format="interstitial"],[data-ad-type="interstitial"],#ad-overlay,.ad-overlay,#ad-modal,.ad-modal,.ad-takeover,.ad-interstitial-backdrop,.interstitial-ad-backdrop';
  const INTERSTITIAL_CSS = `@keyframes luma-dismiss-ad{from{opacity:0}to{opacity:0}}:is(${overlays}){visibility:hidden!important;pointer-events:none!important;animation:luma-dismiss-ad 1ms!important}:is(${overlays})::backdrop{display:none!important}[data-luma-dismissed-ad]:not(dialog){display:none!important}[data-luma-unlock]{overflow-y:auto!important}`;
  let interstitialStyle;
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
      requestAnimationFrame(() => {
        if (document.querySelector(':modal')) return;
        for (const root of [document.documentElement, document.body]) {
          if (root && getComputedStyle(root).overflowY === 'hidden') root.setAttribute('data-luma-unlock','');
        }
      });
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

  function notify() {
    if (!initialized) return;
    window.dispatchEvent(new CustomEvent(channel + ':sync', {
      detail: {mode: active ? (strict ? 'strict' : 'basic') : 'off', gpc: gpcEnabled, stealth: stealthEnabled, fp: fpEnabled}
    }));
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
    } else if (h.endsWith('.safelinks.protection.outlook.com')) {
      target = url.searchParams.get('url');
    } else if (h === 'slack-redir.net' && url.pathname === '/link') {
      target = url.searchParams.get('url');
    } else if (h === 'l.messenger.com' && url.pathname === '/l.php') {
      target = url.searchParams.get('u');
    } else if (h === 'gate.sc' && url.pathname === '/') {
      target = url.searchParams.get('url');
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
  connect();

  const ANNOYANCE_SELECTORS = [
    '#onetrust-consent-sdk', '#onetrust-banner-sdk', '#onetrust-pc-sdk', '.onetrust-pc-dark-filter',
    '#CybotCookiebotDialog', '#CybotCookiebotDialogBodyUnderlay',
    '#didomi-host', '.qc-cmp2-container', '#truste-consent-track', '#usercentrics-root',
    '.klaro', '.cmplz-cookiebanner', '.cky-consent-container', '.osano-cm-window',
    '#cookie-law-info-bar', '#moove_gdpr_cookie_info_bar', '[id^="sp_message_container_"]',
    '.fc-consent-root', '.fc-ab-root', '.fc-dialog-overlay', '.fc-monetization-dialog-container',
    '#admiral-overlay', '#consent_blackbar', '#cookiescript_injected',
    '#google-one-tap-container', '#credential_picker_container'
  ].join(', ');
  const ANNOYANCE_CSS = `
    ${ANNOYANCE_SELECTORS} { display: none !important; }
    [data-luma-scroll-unlock] { overflow: auto !important; overflow-y: auto !important; position: static !important; }
  `;
  let baseStyle;
  let baseKey = '';
  let stylesCssOverride = '';
  let siteStyle;
  let lastSiteCss = '';
  let wantStyles = false;
  let wantAnnoyances = false;
  let wantSite = false;
  let sheetTimer;
  let genericExceptions = '';
  function updateGenericExceptions(exceptions) {
    // Rebuild only when a custom exception affects the generic sheet.
    const split = STYLES_CSS.indexOf('{');
    const selectors = STYLES_CSS.slice(0, split).split(',').map(s => s.trim());
    const excluded = selectors.filter(s => exceptions.has(s));
    const key = excluded.join(',');
    if (key === genericExceptions) return;
    genericExceptions = key;
    const keep = selectors.filter(s => !exceptions.has(s));
    stylesCssOverride = key ? (keep.length ? keep.join(',') + STYLES_CSS.slice(split) : '') : '';
  }

  function toggleSheet(sheets, sheet, on) {
    if (!sheet) return;
    const idx = sheets.indexOf(sheet);
    if (on && idx === -1) sheets.push(sheet);
    if (!on && idx !== -1) sheets.splice(idx, 1);
  }

  function syncSheets() {
    const nextBaseKey = (wantStyles ? '1' : '0') + (wantAnnoyances ? '1' : '0') + (interstitials ? '1' : '0') + '|' + genericExceptions;
    const wantBase = wantStyles || wantAnnoyances || interstitials;
    if (nextBaseKey !== baseKey) {
      baseKey = nextBaseKey;
      if (wantBase) {
        baseStyle ??= new CSSStyleSheet();
        const parts = [];
        if (wantStyles) parts.push(genericExceptions ? stylesCssOverride : STYLES_CSS);
        if (wantAnnoyances) parts.push(ANNOYANCE_CSS);
        if (interstitials) parts.push(INTERSTITIAL_CSS);
        baseStyle.replaceSync(parts.join('\n'));
      } else if (baseStyle) {
        baseStyle.replaceSync('');
      }
    }
    const sheets = document.adoptedStyleSheets;
    const desired = [];
    if (wantBase && baseStyle) desired.push(baseStyle);
    if (wantSite && siteStyle) desired.push(siteStyle);
    if (activeProcedural.length > 0 && procSheet) desired.push(procSheet);
    const managed = [baseStyle, siteStyle, procSheet].filter(Boolean);
    const changed = desired.some(s => !sheets.includes(s)) ||
      managed.some(s => !desired.includes(s) && sheets.includes(s));
    if (!changed) return;
    const next = sheets.filter(s => !managed.includes(s));
    for (const s of desired) next.push(s);
    document.adoptedStyleSheets = next;
  }

  function unlockHiddenOverlayScroll() {
    if (!wantAnnoyances || !document.body) return;
    // Fast bailout: avoid forced style recalculation when no hidden CMP overlay is present.
    if (!document.querySelector(ANNOYANCE_SELECTORS)) return;
    if (document.querySelector(':modal')) return;
    for (const root of [document.documentElement, document.body]) {
      if (root && getComputedStyle(root).overflowY === 'hidden') {
        root.setAttribute('data-luma-scroll-unlock', '');
      }
    }
  }

  function syncSheetsSoon() {
    syncSheets();
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(syncSheets, 150);
  }

  const SITE_COSMETICS = {
    'amazon.com': ['[data-component-type="sp-sponsored-result"]', '.AdHolder', '[cel_widget_id*="sponsored"]', '.s-widget-container:has(.puis-sponsored-label-text)'],
    'amazon.de': ['[data-component-type="sp-sponsored-result"]', '.AdHolder', '[cel_widget_id*="sponsored"]', '.s-widget-container:has(.puis-sponsored-label-text)'],
    'amazon.co.uk': ['[data-component-type="sp-sponsored-result"]', '.AdHolder', '[cel_widget_id*="sponsored"]'],
    'ebay.com': ['.s-item:has(.s-item__title--tagblock .POSITIVE)', '.hl-ad-slot'],
    'yahoo.com': ['.stream-ad-item', '[data-test-locator="ad-container"]', '#Masterwrap-ad'],
    'stackoverflow.com': ['.everyonelovesstackoverflow', '#dfp-tlb', '#dfp-tsb', '.js-zone-container'],
    'fandom.com': ['.top-ads-container', '.bottom-ads-container', '#WikiaBarWrapper', '.gpt-ad'],
    'forbes.com': ['.fbs-ad--top-wrapper', '.fbs-ad--rail-wrapper', '.fbs-ad--ntv-wrapper'],
    'cnn.com': ['.ad-slot-header', '.ad-slot-rail', '.ad-feedback-link-container'],
    'msn.com': ['.nativead', '[data-t*="ad_"]']
  };

  function lookupList(source, targetHost, prefix = '') {
    if (!source) return [];
    const out = [...(source[prefix + '*'] || [])];
    let domain = targetHost;
    while (domain) {
      const entries = source[prefix + domain];
      if (Array.isArray(entries)) out.push(...entries);
      const dot = domain.indexOf('.');
      if (dot === -1) break;
      domain = domain.slice(dot + 1);
    }
    return out.filter(entry => !entry?.excludedHosts?.some(h => targetHost === h || targetHost.endsWith('.' + h)));
  }

  function ruleValue(entry) {
    if (typeof entry === 'string') return entry;
    const {excludedHosts, ...value} = entry;
    return value.selector !== undefined && !value.kind ? value.selector : value;
  }

  function matchedRules(source, targetHost) {
    if (!source) return [];
    const list = lookupList(source, targetHost);
    if (!list.length) return [];
    const keys = new Map(list.map(entry => {
      const value = ruleValue(entry);
      return [JSON.stringify(value), value];
    }));
    for (const entry of lookupList(source, targetHost, '!')) keys.delete(JSON.stringify(ruleValue(entry)));
    return [...keys.values()];
  }

  let activeProcedural = [];
  let procObserver;
  let procTimer;
  let procSheet;
  const procAttr = 'data-luma-proc-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const marked = new Map();
  const removed = new Map();
  function restoreProcedural() {
    for (const el of marked.keys()) el.removeAttribute(procAttr);
    marked.clear();
    for (const [el, placeholder] of removed) {
      if (placeholder.parentNode) placeholder.replaceWith(el);
    }
    removed.clear();
  }
  function matchText(text, pattern) {
    const sample = text.length > 2000 ? text.slice(0, 2000) : text;
    if (pattern.startsWith('/') && pattern.lastIndexOf('/') > 0) {
      const last = pattern.lastIndexOf('/');
      try { return new RegExp(pattern.slice(1, last), pattern.slice(last + 1)).test(sample); } catch { return false; }
    }
    return sample.includes(pattern);
  }
  function runProcedural() {
    procTimer = undefined;
    if (!activeProcedural.length || !document.documentElement) return;
    procObserver?.disconnect();
    const next = new Map();
    activeProcedural.forEach((rule, index) => {
      let nodes;
      try { nodes = document.querySelectorAll(rule.base); } catch { return; }
      for (const el of nodes) {
        let target = el;
        let action = 'hide';
        for (const {op, arg} of rule.ops) {
          if (!target) break;
          if (op === 'has-text' && !matchText(target.textContent || '', arg)) target = null;
          else if (op === 'matches-path' && !matchText(location.pathname + location.search, arg)) target = null;
          else if (op === 'min-text-length' && (target.textContent || '').length < Number(arg)) target = null;
          else if (op === 'upward') {
            if (/^\d+$/.test(arg)) {
              for (let n = Number(arg); n > 0 && target; n--) target = target.parentElement;
            } else {
              try { target = target.parentElement?.closest(arg); } catch { target = null; }
            }
          } else if (op === 'remove' || op === 'style') action = op;
        }
        if (!target || !target.isConnected) continue;
        if (action === 'remove' && ![document.documentElement, document.body].includes(target)) {
          const placeholder = document.createComment('LumaBlock');
          target.replaceWith(placeholder);
          removed.set(target, placeholder);
        } else {
          const ids = next.get(target) || [];
          ids.push(index);
          next.set(target, ids);
        }
      }
    });
    for (const el of marked.keys()) if (!next.has(el)) el.removeAttribute(procAttr);
    marked.clear();
    for (const [el, ids] of next) {
      const value = [...new Set(ids)].join(' ');
      if (el.getAttribute(procAttr) !== value) el.setAttribute(procAttr, value);
      marked.set(el, value);
    }
    for (const [el, placeholder] of removed) if (!placeholder.isConnected) removed.delete(el);
    procObserver?.observe(document, {childList:true, characterData:true, attributes:true, subtree:true});
  }
  function syncProcedural(rules) {
    if (JSON.stringify(rules) === JSON.stringify(activeProcedural)) {
      if (rules.length) toggleSheet(document.adoptedStyleSheets, procSheet, true);
      return;
    }
    procObserver?.disconnect();
    clearTimeout(procTimer);
    procTimer = undefined;
    restoreProcedural();
    activeProcedural = rules;
    if (!rules.length) {
      toggleSheet(document.adoptedStyleSheets, procSheet, false);
      return;
    }
    const css = rules.map((rule, index) => {
      const op = rule.ops.at(-1);
      const declarations = op?.op === 'style' ? op.arg : 'display: none !important';
      return `[${procAttr}~="${index}"] { ${declarations} }`;
    }).join('\n');
    procSheet ??= new CSSStyleSheet();
    try { procSheet.replaceSync(css); } catch { procSheet.replaceSync(''); }
    toggleSheet(document.adoptedStyleSheets, procSheet, true);
    procObserver ??= new MutationObserver(() => { procTimer ??= setTimeout(runProcedural, 120); });
    runProcedural();
    procObserver.observe(document, {childList:true, characterData:true, attributes:true, subtree:true});
  }

  let activeDomItems = [];
  let domObserver;
  let domTimer;
  const removedAttributes = new Map();
  function restoreDomScriptlets() {
    for (const [el, attrs] of removedAttributes) {
      for (const [attr, {before, after}] of attrs) {
        if (el.getAttribute(attr) !== after) continue;
        if (before === null) el.removeAttribute(attr);
        else el.setAttribute(attr, before);
      }
    }
    removedAttributes.clear();
  }
  function runDomScriptlets(items) {
    for (const el of removedAttributes.keys()) if (!el.isConnected) removedAttributes.delete(el);
    for (const item of items) {
      const tokens = item.kind === 'sa' ? [] : item.token.split('|').filter(Boolean);
      const selector = item.selector || tokens.map(token => item.kind === 'ra' ? `[${CSS.escape(token)}]` : '.' + CSS.escape(token)).join(',');
      let nodes;
      try { nodes = document.querySelectorAll(selector); } catch { continue; }
      for (const el of nodes) {
        if (item.kind === 'sa') {
          const before = el.getAttribute(item.attr);
          if (before === item.value) continue;
          el.setAttribute(item.attr, item.value);
          const attrs = removedAttributes.get(el) || new Map();
          attrs.set(item.attr, {before: attrs.get(item.attr)?.after === before ? attrs.get(item.attr).before : before, after: item.value});
          removedAttributes.set(el, attrs);
          continue;
        }
        for (const tok of tokens) {
          const attr = item.kind === 'ra' ? tok : 'class';
          const before = el.getAttribute(attr);
          if (before === null) continue;
          if (item.kind === 'ra') el.removeAttribute(tok);
          else el.classList.remove(tok);
          const after = el.getAttribute(attr);
          if (after === before) continue;
          const attrs = removedAttributes.get(el) || new Map();
          attrs.set(attr, {before: attrs.get(attr)?.after === before ? attrs.get(attr).before : before, after});
          removedAttributes.set(el, attrs);
        }
      }
    }
  }
  function syncDomScriptlets(items) {
    if (JSON.stringify(items) === JSON.stringify(activeDomItems)) return;
    domObserver?.disconnect();
    clearTimeout(domTimer);
    domTimer = undefined;
    restoreDomScriptlets();
    activeDomItems = items;
    if (!items.length) return;
    runDomScriptlets(items);
    const persistent = items.filter(item => item.stay);
    if (persistent.length) {
      domObserver ??= new MutationObserver(() => {
        domTimer ??= setTimeout(() => {
          domTimer = undefined;
          runDomScriptlets(activeDomItems.filter(item => item.stay));
        }, 120);
      });
      domObserver.observe(document, {childList:true, attributes:true, subtree:true});
    }
  }
  document.addEventListener('DOMContentLoaded', () => runDomScriptlets(activeDomItems), {once:true});

  let lastMainScriptlets = '[]';
  function apply(settings = {}, tempAllow = [], cosmeticRules = {}, listCosmetics = {}, listProcedural = {}, listScriptlets = {}, bundledCosmetics = {}) {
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

    const matchedScriptlets = enabled && isTop ? matchedRules(listScriptlets, host) : [];
    const mainItems = matchedScriptlets.filter(s => s.kind !== 'ra' && s.kind !== 'rc' && s.kind !== 'sa');
    const domItems = matchedScriptlets.filter(s => s.kind === 'ra' || s.kind === 'rc' || s.kind === 'sa');
    const mainSignature = JSON.stringify(mainItems);
    if (mainSignature !== lastMainScriptlets) {
      lastMainScriptlets = mainSignature;
      window.dispatchEvent(new CustomEvent(channel + ':scriptlets', {detail: mainItems}));
    }
    syncDomScriptlets(domItems);

    wantStyles = enabled && settings.ads !== false && settings.cosmetic !== false;
    wantAnnoyances = enabled && settings.annoyances !== false;
    const wasEnabled = interstitials;
    interstitials = enabled && settings.interstitials !== false;
    if (wasEnabled && !interstitials) {
      for (const element of document.querySelectorAll('[data-luma-dismissed-ad],[data-luma-unlock],[data-luma-scroll-unlock]')) {
        element.removeAttribute('data-luma-dismissed-ad');
        element.removeAttribute('data-luma-unlock');
        element.removeAttribute('data-luma-scroll-unlock');
      }
    }

    const matchedSelectors = new Set();
    if (enabled) {
      if (wantStyles) {
        for (const selector of matchedRules(SITE_COSMETICS, host)) matchedSelectors.add(selector);
        for (const selector of matchedRules(bundledCosmetics, host)) matchedSelectors.add(selector);
      }
      for (const selector of matchedRules(cosmeticRules, host)) matchedSelectors.add(selector);
      for (const selector of matchedRules(listCosmetics, host)) matchedSelectors.add(selector);
      const exceptions = new Set(lookupList(listCosmetics, host, '!').map(ruleValue));
      for (const selector of exceptions) matchedSelectors.delete(selector);
      if (genericExceptions || exceptions.size) updateGenericExceptions(exceptions);
    }
    const validSelectors = [...matchedSelectors].filter(s => {
      try { return CSS.supports(`selector(${s})`); } catch { return false; }
    });
    const nextCss = validSelectors.length
      ? validSelectors.map(s => `${s} { display: none !important; }`).join('\n')
      : '';
    if (nextCss !== lastSiteCss) {
      lastSiteCss = nextCss;
      if (nextCss) {
        siteStyle ??= new CSSStyleSheet();
        try { siteStyle.replaceSync(nextCss); } catch { siteStyle.replaceSync(''); }
      } else if (siteStyle) {
        siteStyle.replaceSync('');
      }
    }
    wantSite = !!nextCss;
    syncSheets();
    syncProcedural(enabled && isTop ? matchedRules(listProcedural, host) : []);
    let unlockScheduled = false;
    if (wantAnnoyances && isTop && !unlockScheduled) {
      unlockScheduled = true;
      const scheduleUnlock = () => {
        const idle = cb => typeof requestIdleCallback === 'function' ? requestIdleCallback(cb, {timeout: 1200}) : setTimeout(cb, 500);
        setTimeout(() => idle(unlockHiddenOverlayScroll), 550);
        setTimeout(() => idle(unlockHiddenOverlayScroll), 1600);
      };
      if (document.readyState === 'complete') scheduleUnlock();
      else window.addEventListener('load', scheduleUnlock, {once: true});
    }
    syncCookieReject(enabled && settings.autoRejectCookies !== false, wantAnnoyances);
  }

  // Integrated lazy cookie-banner rejecter (runs once per page load; zero extra storage IPC).
  const REJECT_SELECTORS = [
    '#onetrust-reject-all-handler', '#CybotCookiebotDialogBodyButtonDecline',
    '#didomi-notice-disagree-button', '.qc-cmp2-summary-buttons button[mode="secondary"]',
    '.fc-cta-do-not-consent', '.cmplz-deny', '.cky-btn-reject',
    '#truste-consent-required', '#truste-consent-track .rejectAll',
    '.truste_box_overlay .rejectAll', '.pdynamicbutton a.rejectAll', '.trustarc-reject-btn',
    'button[data-testid="ketch-reject-all-button"]', '#lanyard_root button[aria-label="Reject All" i]',
    '#ketch-banner button[aria-label="Reject All" i]', '#ketch-banner .ketch-reject-all',
    'button.sp_choice_type_13', 'button.sp_choice_type_REJECT_ALL'
  ].join(',');
  const SHADOW_CMPS = [
    {ids: ['usercentrics-root', 'usercentrics-cmp-ui'], selector: 'button[data-testid="uc-deny-all-button"], button#deny, button[data-action-type="deny"]'},
    {ids: ['lanyard_root'], selector: 'button[data-testid="ketch-reject-all-button"], button[aria-label="Reject All" i], button[aria-label="Decline All" i]'}
  ];
  const HIDDEN_CMP_HOSTS = [
    '#onetrust-consent-sdk', '#CybotCookiebotDialog', '#didomi-host', '.qc-cmp2-container',
    '#truste-consent-track', '.truste_box_overlay', '#trustarc-banner-overlay', '#consent_blackbar',
    '#usercentrics-root', '#usercentrics-cmp-ui', '.cmplz-cookiebanner', '.cky-consent-container',
    '[id^="sp_message_container_"]', '.fc-consent-root'
  ].join(',');
  const ACCEPT_RE = /\b(accept|agree|allow all|consent all)\b/i;
  const REJECT_RE = /\b(reject|deny|decline|disagree|refuse|essential|necessary|required|do not|without accept|opt out|non-essential)\b/i;
  const CMP_HINT = /onetrust|cookie|consent|didomi|qc-cmp|truste|usercentrics|klaro|cmplz|cky|sp_message|fc-consent|ketch|lanyard/i;
  let cmpClicked = false, cmpStarted = false, cmpAnnoyancesHidden = false;
  let cmpObserver, cmpDebounce, cmpStopTimer;
  const cmpShadowObservers = [];
  const cmpObservedShadows = new WeakSet();

  function stopCmp() {
    cmpObserver?.disconnect();
    cmpObserver = undefined;
    for (const so of cmpShadowObservers) so.disconnect();
    cmpShadowObservers.length = 0;
    clearTimeout(cmpDebounce);
    clearTimeout(cmpStopTimer);
    cmpDebounce = cmpStopTimer = undefined;
  }
  function isHiddenBySite(el, stopAt) {
    let cur = el;
    while (cur && cur instanceof Element) {
      if (cur.hasAttribute('hidden') || cur.getAttribute('aria-hidden') === 'true') return true;
      if (cur instanceof HTMLElement && (cur.style.display === 'none' || cur.style.visibility === 'hidden')) return true;
      if (cur === stopAt) break;
      cur = cur.parentElement;
    }
    return false;
  }
  function isActionableCmp(btn, shadowHost = null) {
    if (!(btn instanceof HTMLElement) || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return false;
    const label = ((btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '') + ' ' + (btn.getAttribute('title') || '')).trim();
    if (label && ACCEPT_RE.test(label) && !REJECT_RE.test(label)) return false;
    if (btn.getClientRects().length > 0) return true;
    if (!cmpAnnoyancesHidden) return false;
    if (shadowHost) {
      return (shadowHost.matches(HIDDEN_CMP_HOSTS) || !isTop) && !isHiddenBySite(shadowHost, shadowHost) && !isHiddenBySite(btn, null);
    }
    const cmpHost = btn.closest(HIDDEN_CMP_HOSTS);
    if (cmpHost) return !isHiddenBySite(btn, cmpHost);
    return !isTop && !isHiddenBySite(btn, document.documentElement);
  }
  function clickCmp(btn, shadowHost = null) {
    if (!isActionableCmp(btn, shadowHost)) return false;
    cmpClicked = true;
    stopCmp();
    btn.click();
    return true;
  }
  function tryRejectCmp() {
    cmpDebounce = undefined;
    if (cmpClicked) return;
    const direct = document.querySelector(REJECT_SELECTORS);
    if (direct && clickCmp(direct)) return;
    for (const {ids, selector} of SHADOW_CMPS) {
      for (const id of ids) {
        const cmpHost = document.getElementById(id);
        const sr = cmpHost?.shadowRoot;
        if (!sr) continue;
        const btn = sr.querySelector(selector);
        if (btn && clickCmp(btn, cmpHost)) return;
        if (!cmpClicked && !cmpObservedShadows.has(sr)) {
          cmpObservedShadows.add(sr);
          const so = new MutationObserver(scheduleCmp);
          so.observe(sr, {childList: true, subtree: true});
          cmpShadowObservers.push(so);
        }
      }
    }
  }
  function scheduleCmp() {
    if (cmpClicked || cmpDebounce !== undefined) return;
    cmpDebounce = setTimeout(tryRejectCmp, 150);
  }
  function startCmpObserver() {
    if (cmpClicked || cmpObserver) return;
    tryRejectCmp();
    if (cmpClicked) return;
    const root = document.body || document.documentElement;
    if (!root) return;
    cmpObserver = new MutationObserver(records => {
      for (const rec of records) {
        for (const node of rec.addedNodes) {
          if (!(node instanceof Element)) continue;
          const idCls = (node.id || '') + ' ' + (typeof node.className === 'string' ? node.className : '');
          if (CMP_HINT.test(idCls) || node.tagName === 'DIALOG' || node.getAttribute('role') === 'dialog') {
            scheduleCmp();
            return;
          }
        }
      }
    });
    // Observe direct children of body only: CMP overlays mount at top level, avoiding
    // main-thread observer wakeups on every SPA/React DOM mutation inside the page.
    cmpObserver.observe(root, {childList: true});
    cmpStopTimer = setTimeout(stopCmp, 4000);
  }
  function syncCookieReject(on, annoyancesOn) {
    cmpAnnoyancesHidden = annoyancesOn;
    if (!on) { stopCmp(); cmpStarted = false; return; }
    if (cmpClicked || cmpStarted) return;
    cmpStarted = true;
    const defer = () => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(startCmpObserver, {timeout: 1000});
      else setTimeout(startCmpObserver, 450);
    };
    if (document.readyState === 'complete') defer();
    else window.addEventListener('load', () => setTimeout(defer, 300), {once: true});
  }

  function cosBucket(domain) {
    const parts = domain.split('.');
    const base = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
    let h = 2166136261;
    for (let i = 0; i < base.length; i++) h = Math.imul(h ^ base.charCodeAt(i), 16777619);
    return 'bc_' + ((h >>> 0) & 255).toString(16).padStart(2, '0');
  }
  const bucketKey = host ? cosBucket(host) : '';

  // Page frameworks can replace adoptedStyleSheets during SPA navigation.
  let revision = 0;
  async function refresh() {
    const current = ++revision;
    if (!host) {
      const data = await chrome.storage.local.get(['fastCfg', 'settings', 'tempAllow']);
      if (current === revision) apply(data.fastCfg?.s || data.settings, data.fastCfg?.t || data.tempAllow);
      return;
    }
    const fast = await chrome.storage.local.get(['fastCfg', bucketKey]);
    if (current !== revision) return;
    const fc = fast.fastCfg;
    if (fc && fc.s) {
      const extraKeys = [];
      if (fc.f?.cos) extraKeys.push('cosmeticRules');
      if (fc.f?.lcos) extraKeys.push('listCosmetics');
      if (isTop && fc.f?.proc) extraKeys.push('listProcedural');
      if (isTop && fc.f?.scr) extraKeys.push('listScriptlets');
      if (isTop && fc.f?.sh) extraKeys.push('scriptHosts');
      const extra = extraKeys.length ? await chrome.storage.local.get(extraKeys) : {};
      if (current !== revision) return;
      if (isTop && !scriptsTriggered && extra.scriptHosts?.includes(host) && chrome.runtime?.id) {
        scriptsTriggered = true;
        chrome.runtime.sendMessage({type: 'runImports'}).catch(() => {});
      }
      apply(fc.s, fc.t, extra.cosmeticRules, extra.listCosmetics, extra.listProcedural, extra.listScriptlets, fast[bucketKey]);
      return;
    }
    const keys = isTop
      ? ['settings', 'tempAllow', 'cosmeticRules', 'listCosmetics', 'listProcedural', 'listScriptlets', 'scriptHosts']
      : ['settings', 'tempAllow', 'cosmeticRules', 'listCosmetics'];
    const data = await chrome.storage.local.get(keys);
    if (isTop && !scriptsTriggered && data.scriptHosts?.includes(host) && chrome.runtime?.id) {
      scriptsTriggered = true;
      chrome.runtime.sendMessage({type: 'runImports'}).catch(() => {});
    }
    if (current === revision) {
      apply(data.settings, data.tempAllow, data.cosmeticRules, data.listCosmetics, data.listProcedural, data.listScriptlets, fast[bucketKey]);
    }
  }
  chrome.storage.local.onChanged.addListener(changes => {
    if (!changes.fastCfg && !changes.settings && !changes.tempAllow && !changes.cosmeticRules && !changes.listCosmetics &&
        !changes.listProcedural && !changes.listScriptlets && (!bucketKey || !changes[bucketKey])) return;
    refresh();
  });
  const onNavigation = () => {
    syncSheetsSoon();
    if (activeProcedural.length) {
      restoreProcedural();
      runProcedural();
    }
  };
  window.addEventListener('popstate', onNavigation);
  window.addEventListener('hashchange', onNavigation);
  window.addEventListener('pageshow', event => {
    if (event.persisted && chrome.runtime?.id) refresh();
    else syncSheets();
  });
  refresh();
})();
