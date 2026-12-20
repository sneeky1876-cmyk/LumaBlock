// Clean-room Google Analytics (analytics.js) stub so hitCallbacks still run without sending data.
(() => {
  const name = typeof window.GoogleAnalyticsObject === 'string' && window.GoogleAnalyticsObject ? window.GoogleAnalyticsObject : 'ga';
  const prev = window[name];
  const tracker = {
    get() { return ''; },
    set() {},
    send() {}
  };
  function ga() {
    const args = Array.from(arguments);
    const last = args[args.length - 1];
    if (typeof args[0] === 'function') {
      try { args[0](tracker); } catch {}
      return;
    }
    if (last && typeof last === 'object' && typeof last.hitCallback === 'function') {
      setTimeout(() => { try { last.hitCallback(); } catch {} }, 1);
    }
  }
  ga.create = () => tracker;
  ga.getByName = () => tracker;
  ga.getAll = () => [tracker];
  ga.remove = () => {};
  ga.loaded = true;
  ga.l = Date.now();
  const queue = Array.isArray(prev?.q) ? prev.q : [];
  window[name] = ga;
  for (const call of queue) {
    try { ga.apply(null, call); } catch {}
  }
})();
