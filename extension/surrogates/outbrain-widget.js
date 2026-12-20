// Clean-room Outbrain widget stub so publisher pages never throw on OBR calls.
(() => {
  const noop = () => {};
  window.OBR = window.OBR || {
    extern: {
      video: { getVideoRecs: noop, initInPlayerWidget: noop },
      researchWidget: noop,
      reloadWidget: noop,
      refreshWidget: noop,
      callRecs: noop,
      callClick: noop,
      callWhatIs: noop,
      renderSpaWidgets: noop
    },
    error: noop
  };
})();
