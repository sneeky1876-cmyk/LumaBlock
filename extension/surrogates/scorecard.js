// Clean-room Comscore (beacon.js) stub.
(() => {
  window._comscore = Array.isArray(window._comscore) ? window._comscore : [];
  if (!window.COMSCORE) {
    window.COMSCORE = {
      beacon() {},
      purge() { window._comscore = []; }
    };
  }
})();
