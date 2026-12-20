(() => {
  'use strict';
  const noop = () => {};
  window.pSUPERFLY = window.pSUPERFLY || {
    virtualPage: noop,
    activity: noop,
    registerGutter: noop,
    refresh: noop
  };
  window.pSUPERFLY_mab = window.pSUPERFLY_mab || { init: noop };
})();
