// MAIN world. No chrome.* APIs, injected resources, or page data collection.
(() => {
  const listen = window.addEventListener.bind(window);
  const emit = window.dispatchEvent.bind(window);
  const Notice = Event;
  const activation = navigator.userActivation;
  const original = window.open;
  const call = Reflect.apply;
  let enabled = false;

  function connect(event) {
    if (typeof event.detail !== 'string' || !/^[0-9a-f]{32}$/.test(event.detail)) return;
    event.stopImmediatePropagation();
    window.removeEventListener('lumablock:connect', connect, true);
    const channel = event.detail;

    function open(url, target, features) {
      // Reusing a named browsing context is common in payment/SSO flows.
      // Let Chrome handle all named and reserved targets except _blank.
      const newWindow = target == null || target === '' ||
        (typeof target === 'string' && target.toLowerCase() === '_blank');
      if (enabled && newWindow && !activation.isActive) {
        emit(new Notice(channel + ':blocked'));
        return null;
      }
      return call(original, this, arguments);
    }

    listen(channel + ':state', ({detail}) => {
      enabled = detail === true;
      // Avoid replacing site overrides or other extensions' wrappers.
      if (enabled && window.open === original) window.open = open;
      if (!enabled && window.open === open) window.open = original;
    });
    emit(new Notice(channel + ':connected'));
  }
  listen('lumablock:connect', connect, true);
  emit(new Notice('lumablock:ready'));
})();
