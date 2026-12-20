(() => {
  'use strict';
  const noop = () => {};
  const criteo = window.Criteo || {};
  criteo.events = criteo.events || [];
  criteo.events.push = fn => { if (typeof fn === 'function') { try { fn(); } catch {} } };
  criteo.DisplayAd = criteo.DisplayAd || noop;
  criteo.DisplayAcceptableAdIfAdblocked = criteo.DisplayAcceptableAdIfAdblocked || noop;
  criteo.RequestBids = criteo.RequestBids || ((_, cb) => { if (typeof cb === 'function') cb(); });
  criteo.RequestBidsOnGoogleTagSlots = criteo.RequestBidsOnGoogleTagSlots || ((_, cb) => { if (typeof cb === 'function') cb(); });
  criteo.SetDFPKeyValueTargeting = criteo.SetDFPKeyValueTargeting || noop;
  criteo.SetLineItemRanges = criteo.SetLineItemRanges || noop;
  criteo.Passback = criteo.Passback || { RequestBids: noop };
  window.Criteo = criteo;
})();
