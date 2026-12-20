// Clean-room Google Tag Manager (gtag.js) stub preserving event_callback execution.
(() => {
  const dl = Array.isArray(window.dataLayer) ? window.dataLayer : (window.dataLayer = []);
  const handle = (entry) => {
    if (!entry) return;
    if (typeof entry === 'object' && typeof entry.eventCallback === 'function') {
      setTimeout(() => { try { entry.eventCallback(); } catch {} }, 1);
    }
    if (entry.length >= 3 && entry[2] && typeof entry[2].event_callback === 'function') {
      setTimeout(() => { try { entry[2].event_callback(); } catch {} }, 1);
    }
  };
  for (const item of dl) handle(item);
  const origPush = dl.push.bind(dl);
  dl.push = function() {
    for (const item of arguments) handle(item);
    return origPush.apply(dl, arguments);
  };
  if (typeof window.gtag !== 'function') {
    window.gtag = function() { dl.push(arguments); };
  }
})();
