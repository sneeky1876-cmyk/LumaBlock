// ISOLATED world. Click native "Reject all" / "Essential only" cookie buttons once per page load.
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

  const rejectSelectors = [
    '#onetrust-reject-all-handler',
    '#CybotCookiebotDialogBodyButtonDecline',
    '#didomi-notice-disagree-button',
    '.qc-cmp2-summary-buttons button[mode="secondary"]',
    '.fc-cta-do-not-consent',
    '.cmplz-deny',
    '.cky-btn-reject',
    // TrustArc
    '#truste-consent-required',
    '#truste-consent-track .rejectAll',
    '.truste_box_overlay .rejectAll',
    '.pdynamicbutton a.rejectAll',
    '.trustarc-reject-btn',
    // Ketch
    'button[data-testid="ketch-reject-all-button"]',
    '#lanyard_root button[aria-label="Reject All" i]',
    '#ketch-banner button[aria-label="Reject All" i]',
    '#ketch-banner .ketch-reject-all',
    // Sourcepoint (choice type 13 = Reject All; never 11 = Accept All)
    'button.sp_choice_type_13',
    'button.sp_choice_type_REJECT_ALL'
  ].join(',');

  // Known Shadow DOM CMP hosts and their strict reject-only selectors.
  const shadowCmps = [
    {
      host: '#usercentrics-root, #usercentrics-cmp-ui',
      selector: 'button[data-testid="uc-deny-all-button"], button#deny, button[data-action-type="deny"]'
    },
    {
      host: '#lanyard_root',
      selector: 'button[data-testid="ketch-reject-all-button"], button[aria-label="Reject All" i], button[aria-label="Decline All" i]'
    }
  ];

  const hiddenCmpHosts = [
    '#onetrust-consent-sdk', '#CybotCookiebotDialog', '#didomi-host',
    '.qc-cmp2-container', '#truste-consent-track', '.truste_box_overlay',
    '#trustarc-banner-overlay', '#consent_blackbar', '#usercentrics-root',
    '#usercentrics-cmp-ui', '.cmplz-cookiebanner', '.cky-consent-container',
    '[id^="sp_message_container_"]', '.fc-consent-root'
  ].join(',');

  const ACCEPT_RE = /\b(accept|agree|allow all|consent all)\b/i;
  const REJECT_RE = /\b(reject|deny|decline|disagree|refuse|essential|necessary|required|do not|without accept|opt out|non-essential)\b/i;

  let clicked = false;
  let annoyancesHidden = false;
  let observer;
  const observedShadows = new WeakSet();
  const shadowObservers = [];
  let debounceTimer;
  let stopTimer;

  function stop() {
    if (observer) observer.disconnect();
    for (const so of shadowObservers) so.disconnect();
    shadowObservers.length = 0;
    clearTimeout(debounceTimer);
    clearTimeout(stopTimer);
    debounceTimer = undefined;
    stopTimer = undefined;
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

  function isActionable(btn, shadowHost = null) {
    if (!(btn instanceof HTMLElement)) return false;
    if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return false;
    // Safety guard: strictly never click Accept/Agree buttons.
    const label = ((btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '') + ' ' + (btn.getAttribute('title') || '')).trim();
    if (label && ACCEPT_RE.test(label) && !REJECT_RE.test(label)) return false;

    if (btn.getClientRects().length > 0) return true;
    // When LumaBlock's annoyance stylesheet hides the CMP container (or parent iframe container),
    // still click if the site itself has not hidden the container or button.
    if (!annoyancesHidden) return false;
    if (shadowHost) {
      return (shadowHost.matches(hiddenCmpHosts) || !isTop) &&
        !isHiddenBySite(shadowHost, shadowHost) &&
        !isHiddenBySite(btn, null);
    }
    const cmpHost = btn.closest(hiddenCmpHosts);
    if (cmpHost) return !isHiddenBySite(btn, cmpHost);
    if (!isTop) return !isHiddenBySite(btn, document.documentElement);
    return false;
  }

  function clickIfReady(btn, shadowHost = null) {
    if (!isActionable(btn, shadowHost)) return false;
    clicked = true;
    stop();
    btn.click();
    return true;
  }

  function tryShadowCmps() {
    for (const {host: hostSel, selector} of shadowCmps) {
      for (const cmpHost of document.querySelectorAll(hostSel)) {
        const sr = cmpHost.shadowRoot;
        if (!sr) continue;
        for (const btn of sr.querySelectorAll(selector)) {
          if (clickIfReady(btn, cmpHost)) return true;
        }
        // Observe async shadow DOM renders (e.g. Usercentrics mounting after host insertion).
        if (!clicked && !observedShadows.has(sr)) {
          observedShadows.add(sr);
          const so = new MutationObserver(schedule);
          so.observe(sr, {childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden']});
          shadowObservers.push(so);
        }
      }
    }
    return false;
  }

  function tryReject() {
    debounceTimer = undefined;
    if (clicked) return;
    for (const btn of document.querySelectorAll(rejectSelectors)) {
      if (clickIfReady(btn)) return;
    }
    tryShadowCmps();
  }

  function schedule() {
    if (clicked || debounceTimer !== undefined) return;
    debounceTimer = setTimeout(tryReject, 150);
  }

  async function init() {
    let data;
    try {
      data = await chrome.storage.local.get(['settings', 'tempAllow']);
    } catch {
      return;
    }
    const settings = data.settings ?? {};
    const tempAllow = data.tempAllow ?? [];
    const now = Date.now();
    const exemptList = [...(settings.allowlist ?? []), ...tempAllow.filter(e => e && e.until > now).map(e => e.host)];
    const isExempt = h => exemptList.some(domain => h === domain || h.endsWith('.' + domain));
    if (settings.enabled === false || settings.autoRejectCookies === false || isExempt(host) || isExempt(topHost)) {
      return;
    }
    annoyancesHidden = settings.annoyances !== false;

    tryReject();
    if (clicked) return;

    const CMP_HINT = /onetrust|cookie|consent|didomi|qc-cmp|truste|usercentrics|klaro|cmplz|cky|sp_message|fc-consent|ketch|lanyard/i;
    observer = new MutationObserver(records => {
      for (const rec of records) {
        for (const node of rec.addedNodes) {
          if (!(node instanceof Element)) continue;
          const idCls = (node.id || '') + ' ' + (typeof node.className === 'string' ? node.className : '');
          if (CMP_HINT.test(idCls) || node.tagName === 'DIALOG' || node.getAttribute('role') === 'dialog') {
            schedule();
            return;
          }
        }
      }
    });
    const root = document.body || document.documentElement;
    if (root) {
      observer.observe(root, {childList: true, subtree: true});
    }
    stopTimer = setTimeout(stop, 4000);
  }

  init();
})();
