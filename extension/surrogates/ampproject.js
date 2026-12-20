(() => {
  'use strict';
  const noop = () => {};
  window.AMP = window.AMP || [];
  window.AMP.push = fn => { if (typeof fn === 'function') { try { fn({ registerExtension: noop }); } catch {} } };
})();
