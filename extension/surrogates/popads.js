(() => {
  'use strict';
  const noop = () => {};
  window.PopAds = window.PopAds || { show: noop };
  window.popns = window.popns || 'PopAds';
  window._pop = window._pop || [];
  window._pop.push = () => 0;
})();
