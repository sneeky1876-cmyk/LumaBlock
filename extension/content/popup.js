// MAIN world. Only a mode and count events cross the document boundary.
(() => {
  const listen = window.addEventListener.bind(window);
  const emit = window.dispatchEvent.bind(window);
  const Notice = Event;
  const activation = navigator.userActivation;
  const original = window.open;
  const call = Reflect.apply;
  const clock = performance.now.bind(performance);
  const controls = 'a[href],area[href],button,input,select,label,[role="button"],[role="link"],[role="menuitem"],[tabindex="0"]';
  let mode = 'off';
  let gesture;

  function newContext(target) {
    return !['_self', '_parent', '_top', '_unfencedtop'].includes(String(target).toLowerCase());
  }

  function adDestination(url) {
    if (typeof url !== 'string' || !url) return false;
    try {
      const target = new URL(url, document.baseURI);
      return /(^|\.)(doubleclick\.net|popads\.net|popcash\.net|adsterra\.com|onclicktraffic\.com|googleadservices\.com)$/.test(target.hostname) ||
        (target.origin !== location.origin && /\/(popunder|adclick|clickunder|adredirect)(\/|$)/i.test(target.pathname));
    } catch { return false; }
  }

  function suspiciousOverlay(control) {
    const rect = control.getBoundingClientRect();
    if (rect.width < innerWidth * .8 || rect.height < innerHeight * .8) return false;
    const style = getComputedStyle(control);
    return ['fixed', 'absolute'].includes(style.position) &&
      (Number(style.opacity) < .1 || (!control.textContent.trim() && !control.children.length));
  }

  function connect(event) {
    if (typeof event.detail !== 'string' || !/^[0-9a-f]{32}$/.test(event.detail)) return;
    event.stopImmediatePropagation();
    window.removeEventListener('lumablock:connect', connect, true);
    const channel = event.detail;
    function deny() {
      emit(new Notice(channel + ':blocked'));
      return null;
    }

    function allowed(url) {
      if (!activation.isActive) return false;
      if (mode === 'basic') return true;
      if (!gesture || gesture.used || clock() - gesture.time > 1600 || !gesture.control) return false;
      if (adDestination(url)) return false;
      const link = gesture.control;
      // A script attached to a link may try to open an unrelated destination.
      if (link.matches('a[href],area[href]') && link.getAttribute('href') !== '#') {
        try {
          const destination = new URL(url, document.baseURI);
          const intended = new URL(link.href, document.baseURI);
          if (destination.origin !== intended.origin && destination.href !== 'about:blank') return false;
        } catch { return false; }
      }
      gesture.used = true;
      return true;
    }

    function capture(event) {
      if (mode !== 'strict') return;
      const click = event.type === 'click' || event.type === 'auxclick';
      const control = event.composedPath().find(node => node instanceof Element && node.matches(controls));
      const link = control?.matches('a[href],area[href]') && control.target && newContext(control.target);
      if (!event.isTrusted) {
        if (click && link && !control.hasAttribute('download') && !allowed(control.href)) {
          event.preventDefault();
          deny();
        }
        return;
      }
      if (event.type === 'keydown' && !['Enter',' '].includes(event.key)) return;
      const overlay = control && suspiciousOverlay(control);
      if (click && link && (overlay || adDestination(control.href))) {
        event.preventDefault();
        event.stopImmediatePropagation();
        deny();
      }
      const used = click && gesture && gesture.control === control && gesture.used && clock() - gesture.time < 1000;
      gesture = {control:overlay ? null : control, time:clock(), used};
    }

    function open(url, target, features) {
      if (mode !== 'off' && newContext(target) && !allowed(url)) return deny();
      return call(original, this, arguments);
    }

    const events = ['pointerdown','click','auxclick','keydown'];
    listen(channel + ':state', ({detail}) => {
      if (mode === detail || !['off','basic','strict'].includes(detail)) return;
      mode = detail;
      gesture = undefined;
      for (const type of events) {
        if (mode === 'strict') listen(type, capture, true);
        else window.removeEventListener(type, capture, true);
      }
      if (mode !== 'off' && window.open === original) window.open = open;
      if (mode === 'off' && window.open === open) window.open = original;
    });
    emit(new Notice(channel + ':connected'));
  }
  listen('lumablock:connect', connect, true);
  emit(new Notice('lumablock:ready'));
})();
