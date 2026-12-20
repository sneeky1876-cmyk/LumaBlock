// LumaBlock Google Publisher Tag (GPT) surrogate stub.
(() => {
  const noop = () => {};
  const chain = () => slot;
  const slot = {
    addService: chain, clearCategoryExclusions: chain, clearTargeting: chain,
    defineSizeMapping: chain, get: () => null, getAdUnitPath: () => '',
    getAttributeKeys: () => [], getCategoryExclusions: () => [],
    getDomId: () => '', getSlotElementId: () => '', getTargeting: () => [],
    getTargetingKeys: () => [], set: chain, setCategoryExclusion: chain,
    setClickUrl: chain, setCollapseEmptyDiv: chain, setForceSafeFrame: chain,
    setSafeFrameConfig: chain, setTargeting: chain, updateTargetingFromMap: chain
  };
  const pubads = {
    addEventListener: noop, clear: noop, clearCategoryExclusions: noop,
    clearTagForChildDirectedTreatment: noop, clearTargeting: noop,
    collapseEmptyDivs: noop, defineOutOfPagePassback: () => slot,
    definePassback: () => slot, disableInitialLoad: noop, display: noop,
    enableAsyncRendering: noop, enableSingleRequest: noop, enableSyncRendering: noop,
    enableVideoAds: noop, get: () => null, getAttributeKeys: () => [],
    getSlots: () => [], getTargeting: () => [], getTargetingKeys: () => [],
    isInitialLoadDisabled: () => true, refresh: noop, removeEventListener: noop,
    set: () => pubads, setCategoryExclusion: () => pubads, setCentering: noop,
    setCookieOptions: () => pubads, setForceSafeFrame: () => pubads,
    setLocation: () => pubads, setPrivacySettings: () => pubads,
    setPublisherProvidedId: () => pubads, setRequestNonPersonalizedAds: () => pubads,
    setSafeFrameConfig: () => pubads, setTagForChildDirectedTreatment: () => pubads,
    setTagForUnderAgeOfConsent: () => pubads, setTargeting: () => pubads,
    setVideoContent: () => pubads, updateCorrelator: noop
  };
  const companion = { addEventListener: noop, enableSyncLoading: noop, setRefreshUnfilledSlots: noop };
  const sizeMapping = { addSize: () => sizeMapping, build: () => [] };
  const gt = window.googletag || {};
  const queue = Array.isArray(gt.cmd) ? gt.cmd : [];
  gt.apiReady = true;
  gt.pubadsReady = true;
  gt.cmd = { push: fn => { try { if (typeof fn === 'function') fn(); } catch {} return 1; } };
  gt.pubads = () => pubads;
  gt.companionAds = () => companion;
  gt.defineSlot = () => slot;
  gt.defineOutOfPageSlot = () => slot;
  gt.destroySlots = () => true;
  gt.display = noop;
  gt.enableServices = noop;
  gt.getVersion = () => '20260101';
  gt.openConsole = noop;
  gt.setAdIframeTitle = noop;
  gt.sizeMapping = () => sizeMapping;
  window.googletag = gt;
  for (const fn of queue) gt.cmd.push(fn);
})();
