// ISOLATED world. Host-scoped native/sponsored feed ad hiding.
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

  const matchesHost = domain => host === domain || host.endsWith('.' + domain);
  const isReddit = matchesHost('reddit.com');
  const isX = matchesHost('x.com') || matchesHost('twitter.com');
  const isLinkedIn = matchesHost('linkedin.com');
  const isGoogle = matchesHost('google.com');
  const isBing = matchesHost('bing.com');
  const isDuckDuckGo = matchesHost('duckduckgo.com');

  if (!isReddit && !isX && !isLinkedIn && !isGoogle && !isBing && !isDuckDuckGo) return;

  const cssRules = [];
  if (isReddit) {
    cssRules.push(
      'shreddit-ad-post',
      'article:has(> shreddit-ad-post)',
      '.promotedlink',
      'shreddit-comments-page-ad',
      'shreddit-dynamic-ad-link',
      'shreddit-sidebar-ad',
      'shreddit-async-loader[bundlename="comment_ad"]'
    );
  }
  if (isGoogle) {
    cssRules.push(
      '[data-text-ad]',
      '#tads',
      '#tadsb',
      '.commercial-unit-desktop-top',
      '.commercial-unit-desktop-rhs',
      '.commercial-unit-mobile-top',
      '.pla-unit-container',
      '[data-ads-container]'
    );
  }
  if (isBing) {
    cssRules.push(
      'li.b_ad',
      'li.b_adTop',
      'li.b_adBottom',
      '.b_ad',
      '.sb_add',
      '.pa_sb'
    );
  }
  if (isDuckDuckGo) {
    cssRules.push(
      '#ads',
      '.results--ads',
      '[data-testid="ad"]',
      'article[data-nrn="ad"]',
      'li[data-layout="ad"]'
    );
  }
  if (isLinkedIn) {
    cssRules.push(
      '.ad-banner-container',
      'iframe.ad-banner',
      '[data-ad-banner]',
      '[data-luma-native-ad]'
    );
  }
  if (isX) {
    cssRules.push(
      '[data-luma-native-ad]',
      '[data-testid="cellInnerDiv"]:has([data-luma-native-ad])'
    );
  }

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`${cssRules.join(', ')} { display: none !important; }`);

  let active = false;
  let timer;
  let sheetTimer;
  let revision = 0;

  function toggleSheet(on) {
    const sheets = document.adoptedStyleSheets;
    const idx = sheets.indexOf(sheet);
    if (on && idx === -1) sheets.push(sheet);
    if (!on && idx !== -1) sheets.splice(idx, 1);
  }

  function syncSheetSoon() {
    toggleSheet(active);
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(() => toggleSheet(active), 150);
  }

  function isXPromoted(article) {
    if (article.querySelector('[data-testid="placementTracking"]')) {
      for (const span of article.querySelectorAll('span')) {
        if (span.closest('[data-testid="tweetText"]')) continue;
        if (span.childElementCount > 0) continue;
        const text = span.textContent.trim();
        if (text === 'Ad' || text === 'Promoted' || text.startsWith('Promoted by ')) {
          return true;
        }
      }
    }
    for (const span of article.querySelectorAll('span')) {
      if (span.closest('[data-testid="tweetText"], [data-testid="User-Name"]')) continue;
      if (span.childElementCount > 0) continue;
      const text = span.textContent.trim();
      if (text !== 'Ad' && text !== 'Promoted') continue;
      const parent = span.parentElement;
      if (parent && parent.closest('[data-testid="cellInnerDiv"]') === article.closest('[data-testid="cellInnerDiv"]') &&
          parent.textContent.trim() === text) {
        return true;
      }
    }
    return false;
  }

  function isXTrendPromoted(trend) {
    for (const span of trend.querySelectorAll('span')) {
      if (span.childElementCount > 0) continue;
      const text = span.textContent.trim();
      if (text === 'Promoted' || text.startsWith('Promoted by ')) return true;
    }
    return false;
  }

  function isLinkedInPromoted(card) {
    const meta = card.querySelectorAll(
      '.update-components-actor__sub-description, .feed-shared-actor__sub-description, ' +
      '.update-components-actor__meta span, .feed-shared-actor__meta span'
    );
    for (const el of meta) {
      if (el.childElementCount > 0 && el.querySelector('span[aria-hidden="true"]')) {
        const hidden = el.querySelector('span[aria-hidden="true"]');
        if (hidden.textContent.trim() === 'Promoted') return true;
        continue;
      }
      if (el.textContent.trim() === 'Promoted') return true;
    }
    return false;
  }

  function scan() {
    timer = undefined;
    if (!active) return;
    if (isX) {
      for (const article of document.querySelectorAll('article:not([data-luma-native-ad])')) {
        if (isXPromoted(article)) {
          article.setAttribute('data-luma-native-ad', '');
        }
      }
      for (const trend of document.querySelectorAll('[data-testid="trend"]:not([data-luma-native-ad])')) {
        if (isXTrendPromoted(trend)) {
          trend.setAttribute('data-luma-native-ad', '');
        }
      }
    } else if (isLinkedIn) {
      for (const card of document.querySelectorAll('.feed-shared-update-v2:not([data-luma-native-ad]), [data-view-name="feed-full-update"]:not([data-luma-native-ad])')) {
        if (card.closest('[data-luma-native-ad]')) continue;
        if (isLinkedInPromoted(card)) {
          card.setAttribute('data-luma-native-ad', '');
        }
      }
    }
  }

  function scheduleScan() {
    if (!active || timer !== undefined) return;
    timer = setTimeout(scan, 150);
  }

  const observer = (isX || isLinkedIn)
    ? new MutationObserver(scheduleScan)
    : null;

  function apply(settings = {}, tempAllow = []) {
    const now = Date.now();
    const exemptList = [...(settings.allowlist ?? []), ...tempAllow.filter(e => e && e.until > now).map(e => e.host)];
    const isExempt = h => exemptList.some(domain => h === domain || h.endsWith('.' + domain));
    const enabled = settings.enabled !== false && settings.ads !== false && settings.nativeAds !== false &&
      !isExempt(host) && !isExempt(topHost);

    active = enabled;
    toggleSheet(enabled);

    if (observer) {
      observer.disconnect();
      clearTimeout(timer);
      timer = undefined;
      if (enabled) {
        if (document.body) {
          scan();
          observer.observe(document.body, {childList: true, subtree: true});
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            if (!active) return;
            scan();
            observer.observe(document.body, {childList: true, subtree: true});
          }, {once: true});
        }
      } else {
        for (const el of document.querySelectorAll('[data-luma-native-ad]')) {
          el.removeAttribute('data-luma-native-ad');
        }
      }
    }
  }

  async function refresh() {
    const current = ++revision;
    const {settings, tempAllow} = await chrome.storage.local.get(['settings', 'tempAllow']);
    if (current === revision) apply(settings, tempAllow);
  }

  chrome.storage.local.onChanged.addListener(changes => {
    if (!changes.settings && !changes.tempAllow) return;
    refresh();
  });
  window.addEventListener('popstate', syncSheetSoon);
  window.addEventListener('hashchange', syncSheetSoon);
  window.addEventListener('pageshow', event => {
    if (event.persisted && chrome.runtime?.id) refresh();
    else toggleSheet(active);
  });
  refresh();
})();
