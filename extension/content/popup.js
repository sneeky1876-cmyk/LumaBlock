// MAIN world. Only a mode and count events cross the document boundary.
(() => {
  const listen = window.addEventListener.bind(window);
  const emit = window.dispatchEvent.bind(window);
  const Notice = Event;
  const activation = navigator.userActivation;
  const original = window.open;
  const origSubmit = HTMLFormElement.prototype.submit;
  const origRequestSubmit = HTMLFormElement.prototype.requestSubmit;
  const origClick = HTMLElement.prototype.click;
  const getAttr = Element.prototype.getAttribute;
  const anchorHref = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, 'href')?.get;
  const areaHref = Object.getOwnPropertyDescriptor(HTMLAreaElement.prototype, 'href')?.get;
  const call = Reflect.apply;
  const clock = performance.now.bind(performance);
  const controls = 'a[href],area[href],button,input,select,label,[role="button"],[role="link"],[role="menuitem"],[tabindex="0"]';
  const submitControls = 'button:not([type="button"]):not([type="reset"]),input[type="submit"],input[type="image"]';
  // Start in 'pending' synchronously at document_start to stop chained/onload popups
  // before async settings arrive from the isolated world.
  let mode = 'pending';
  let channel = '';
  let pendingBlocked = 0;
  let gesture;

  function newContext(target) {
    return !['_self', '_parent', '_top', '_unfencedtop'].includes(String(target).toLowerCase());
  }

  function baseTarget() {
    const base = document.querySelector('base[target]');
    return base ? (call(getAttr, base, ['target']) || '').trim() : '';
  }

  function formTarget(form, submitter) {
    const t = (submitter && call(getAttr, submitter, ['formtarget'])) ||
      call(getAttr, form, ['target']) || baseTarget();
    return (t || '').trim();
  }

  function formAction(form, submitter) {
    const raw = (submitter && call(getAttr, submitter, ['formaction'])) ||
      call(getAttr, form, ['action']) || '';
    return raw.trim() || location.href;
  }

  function adDestination(url) {
    if (typeof url !== 'string' || !url) return false;
    try {
      const target = new URL(url, document.baseURI);
      return /(^|\.)(doubleclick\.net|popads\.net|popcash\.net|adsterra\.com|onclicktraffic\.com|googleadservices\.com|propellerads\.com|popmyads\.com|juicyads\.com|exoclick\.com|hilltopads\.net|clickadu\.com|adcash\.com)$/.test(target.hostname) ||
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

  function deny() {
    if (channel && mode !== 'pending') emit(new Notice(channel + ':blocked'));
    else if (pendingBlocked < 10) pendingBlocked++;
    return null;
  }

  function allowed(url) {
    if (!activation.isActive) return false;
    if (mode === 'pending') return !adDestination(url);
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
    const linkTarget = control?.matches('a[href],area[href]') ? (call(getAttr, control, ['target']) || baseTarget()).trim() : '';
    const link = !!linkTarget && newContext(linkTarget);
    if (!event.isTrusted) {
      if (click && link && !control.hasAttribute('download') && !allowed(control.href)) {
        event.preventDefault();
        deny();
        return;
      }
      if (click && !link && control?.matches(submitControls) && control.form instanceof HTMLFormElement) {
        const target = formTarget(control.form, control);
        if (target && newContext(target) && !allowed(formAction(control.form, control))) {
          event.preventDefault();
          deny();
        }
      }
      return;
    }
    if (event.type === 'keydown' && !['Enter',' '].includes(event.key)) return;
    const overlay = control && suspiciousOverlay(control);
    if (click && link && (overlay || adDestination(control.href))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      gesture = undefined;
      deny();
      return;
    }
    const used = click && gesture && gesture.control === control && gesture.used && clock() - gesture.time < 1000;
    gesture = {control:overlay ? null : control, time:clock(), used};
  }

  function open(url, target, features) {
    if (mode !== 'off' && newContext(target) && !allowed(url)) return deny();
    return call(original, this, arguments);
  }

  function submit() {
    if ((mode === 'strict' || mode === 'pending') && this instanceof HTMLFormElement) {
      const target = formTarget(this);
      if (target && newContext(target) && !allowed(formAction(this))) {
        deny();
        return;
      }
    }
    return call(origSubmit, this, arguments);
  }

  function requestSubmit(submitter) {
    if ((mode === 'strict' || mode === 'pending') && this instanceof HTMLFormElement) {
      const el = submitter instanceof Element ? submitter : null;
      const target = formTarget(this, el);
      if (target && newContext(target) && !allowed(formAction(this, el))) {
        deny();
        return;
      }
    }
    return call(origRequestSubmit, this, arguments);
  }

  function elementClick() {
    if ((mode === 'strict' || mode === 'pending') && (this instanceof HTMLAnchorElement || this instanceof HTMLAreaElement)) {
      const root = this.getRootNode();
      const reachesWindow = root === document || (root instanceof ShadowRoot && root.mode === 'open');
      if (!reachesWindow && call(getAttr, this, ['href']) !== null && !this.hasAttribute('download')) {
        const target = (call(getAttr, this, ['target']) || baseTarget()).trim();
        if (target && newContext(target)) {
          const href = this instanceof HTMLAnchorElement
            ? (anchorHref ? call(anchorHref, this, []) : this.href)
            : (areaHref ? call(areaHref, this, []) : this.href);
          if (!allowed(href)) {
            deny();
            return;
          }
        }
      }
    }
    return call(origClick, this, arguments);
  }

  // Install guards synchronously at document_start.
  window.open = open;
  HTMLFormElement.prototype.submit = submit;
  if (origRequestSubmit) HTMLFormElement.prototype.requestSubmit = requestSubmit;
  HTMLElement.prototype.click = elementClick;

  function connect(event) {
    if (typeof event.detail !== 'string' || !/^[0-9a-f]{32}$/.test(event.detail)) return;
    event.stopImmediatePropagation();
    window.removeEventListener('lumablock:connect', connect, true);
    channel = event.detail;

    const events = ['pointerdown','click','auxclick','keydown'];
    listen(channel + ':state', ({detail}) => {
      if (mode === detail || !['off','basic','strict'].includes(detail)) return;
      const wasPending = mode === 'pending';
      mode = detail;
      gesture = undefined;
      for (const type of events) {
        if (mode === 'strict') listen(type, capture, true);
        else window.removeEventListener(type, capture, true);
      }
      if (mode !== 'off') {
        if (window.open !== open) window.open = open;
      } else {
        if (window.open === open) window.open = original;
      }
      if (mode === 'strict') {
        if (HTMLFormElement.prototype.submit !== submit) HTMLFormElement.prototype.submit = submit;
        if (origRequestSubmit && HTMLFormElement.prototype.requestSubmit !== requestSubmit) HTMLFormElement.prototype.requestSubmit = requestSubmit;
        if (HTMLElement.prototype.click !== elementClick) HTMLElement.prototype.click = elementClick;
      } else {
        if (HTMLFormElement.prototype.submit === submit) HTMLFormElement.prototype.submit = origSubmit;
        if (origRequestSubmit && HTMLFormElement.prototype.requestSubmit === requestSubmit) HTMLFormElement.prototype.requestSubmit = origRequestSubmit;
        if (HTMLElement.prototype.click === elementClick) HTMLElement.prototype.click = origClick;
      }
      if (wasPending && pendingBlocked > 0) {
        const count = pendingBlocked;
        pendingBlocked = 0;
        if (mode !== 'off') {
          for (let i = 0; i < count; i++) emit(new Notice(channel + ':blocked'));
        }
      }
    });
    let stealthApplied = false;
    listen(channel + ':stealth', ({detail}) => {
      if (!detail || stealthApplied) return;
      stealthApplied = true;
      try {
        if (!('canRunAds' in window)) Object.defineProperty(window, 'canRunAds', {value: true, writable: true, configurable: true});
        if (!('isAdBlockActive' in window)) Object.defineProperty(window, 'isAdBlockActive', {value: false, writable: true, configurable: true});
        const stub = {
          check() { return false; },
          clearEvent() {},
          emitEvent() { return this; },
          on(detected, fn) { if (!detected && typeof fn === 'function') setTimeout(fn, 1); return this; },
          onDetected() { return this; },
          onNotDetected(fn) { if (typeof fn === 'function') setTimeout(fn, 1); return this; },
          setOption() { return this; }
        };
        for (const name of ['blockAdBlock', 'fuckAdBlock', 'sniffAdBlock']) {
          if (!(name in window)) Object.defineProperty(window, name, {value: stub, configurable: true});
        }
      } catch {}
    });
    let gpcApplied = false;
    listen(channel + ':gpc', ({detail}) => {
      if (!detail || gpcApplied) return;
      gpcApplied = true;
      try {
        if (!navigator.globalPrivacyControl) {
          try {
            Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {
              get() { return true; },
              configurable: true
            });
          } catch {
            Object.defineProperty(navigator, 'globalPrivacyControl', {
              get() { return true; },
              configurable: true
            });
          }
        }
      } catch {}
    });
    emit(new Notice(channel + ':connected'));
  }
  listen('lumablock:connect', connect, true);
  emit(new Notice('lumablock:ready'));
})();
