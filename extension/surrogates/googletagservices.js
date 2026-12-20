(() => {
  'use strict';
  const noop = () => {};
  window.googletag = window.googletag || {};
  window.googletag.cmd = window.googletag.cmd || [];
  window.googletag.cmd.push = fn => { if (typeof fn === 'function') { try { fn(); } catch {} } };
  window.googletag.apiReady = true;
  window.googletag.pubadsReady = true;
  window.googletag.enableServices = window.googletag.enableServices || noop;
  window.googletag.display = window.googletag.display || noop;
})();
