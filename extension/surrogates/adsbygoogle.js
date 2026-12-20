// Clean-room AdSense stub for anti-adblock compatibility.
(() => {
  const existing = Array.isArray(window.adsbygoogle) ? window.adsbygoogle : [];
  const stub = {
    loaded: true,
    length: existing.length,
    push() { return 0; }
  };
  try {
    Object.defineProperty(window, 'adsbygoogle', { value: stub, writable: true, configurable: true });
  } catch {
    window.adsbygoogle = stub;
  }
})();
