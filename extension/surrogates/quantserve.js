(() => {
  'use strict';
  const noop = () => {};
  window._qevents = window._qevents || [];
  window._qevents.push = () => 0;
  window.quantserve = window.quantserve || noop;
  window.__qc = window.__qc || { fire: noop };
})();
