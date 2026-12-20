(() => {
  'use strict';
  const noop = () => {};
  if (!window.fbq) {
    const fbq = function() {};
    fbq.callMethod = noop;
    fbq.queue = [];
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.push = fbq;
    window.fbq = fbq;
    if (!window._fbq) window._fbq = fbq;
  }
  if (!window.FB) {
    window.FB = {
      init: noop,
      api: noop,
      ui: noop,
      getLoginStatus: cb => { if (typeof cb === 'function') cb({ status: 'unknown' }); },
      getAuthResponse: () => null,
      Event: { subscribe: noop, unsubscribe: noop },
      XFBML: { parse: noop },
      AppEvents: { logPageView: noop, logEvent: noop, activateApp: noop }
    };
    if (typeof window.fbAsyncInit === 'function') {
      try { window.fbAsyncInit(); } catch {}
    }
  }
})();
