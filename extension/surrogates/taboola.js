(() => {
  'use strict';
  const noop = () => {};
  const q = Array.isArray(window._taboola) ? window._taboola : [];
  q.push = () => 0;
  window._taboola = q;
  window.TRC = window.TRC || {
    adMode: noop,
    md: noop,
    utm: noop,
    page: noop,
    flush: noop,
    isLoaded: () => true
  };
})();
