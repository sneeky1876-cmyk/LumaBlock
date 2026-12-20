// LumaBlock Amazon Publisher Services (apstag) surrogate stub.
(() => {
  const noop = () => {};
  const apstag = window.apstag || {};
  const queue = Array.isArray(apstag._Q) ? apstag._Q : [];
  apstag.init = noop;
  apstag.fetchBids = (cfg, cb) => { if (typeof cb === 'function') setTimeout(() => { try { cb([]); } catch {} }, 0); };
  apstag.setDisplayBids = noop;
  apstag.targetingKeys = () => [];
  apstag.renderImp = noop;
  apstag.rpa = noop;
  apstag.upa = noop;
  apstag.dpa = noop;
  apstag._Q = { push: ([cmd, args]) => { if (typeof apstag[cmd] === 'function') try { apstag[cmd](...(args || [])); } catch {} } };
  window.apstag = apstag;
  for (const item of queue) apstag._Q.push(item);
})();
