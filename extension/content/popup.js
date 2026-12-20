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
  const noWindowOpenNeedles = [];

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
    if (noWindowOpenNeedles.length) {
      const href = String(url || '');
      if (noWindowOpenNeedles.some(n => !n || href.includes(n))) return null;
    }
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
    function applyState(detail) {
      if (mode === detail || !['off','basic','strict'].includes(detail)) return;
      const wasPending = mode === 'pending';
      mode = detail;
      gesture = undefined;
      for (const type of events) {
        if (mode === 'strict') listen(type, capture, true);
        else window.removeEventListener(type, capture, true);
      }
      if (mode !== 'off' || noWindowOpenNeedles.length) {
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
    }
    let stealthApplied = false;
    function applyStealth(detail) {
      if (!detail || stealthApplied) return;
      stealthApplied = true;
      try {
        const flags = [
          ['canRunAds', true], ['isAdBlockActive', false], ['isAdBlockEnabled', false],
          ['adBlockDetected', false], ['adsBlocked', false], ['google_ad_status', 1]
        ];
        for (const [k, v] of flags) {
          if (!(k in window)) window[k] = v;
        }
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
          if (!(name in window)) window[name] = stub;
        }
        if (!('admiral' in window)) {
          const adm = function() {};
          adm.q = [];
          window.admiral = adm;
        }
        if (!('adblockDetector' in window)) {
          window.adblockDetector = {init() {}};
        }
      } catch {}
    }
    const scriptletValues = {
      true: true, false: false, null: null, undefined: undefined, 0: 0, 1: 1,
      "''": '', '""': '', noopFunc: () => {}, trueFunc: () => true, falseFunc: () => false
    };
    const nostifRules = [];
    const nosiifRules = [];
    const listenerRules = [];
    const undoScriptlets = [];
    let timerHooksInstalled = false;
    let listenerHookInstalled = false;
    function installTimerHooks() {
      if (timerHooksInstalled) return;
      timerHooksInstalled = true;
      const origSetTimeout = window.setTimeout;
      const origSetInterval = window.setInterval;
      const matchTimer = (rules, fn, delay) => {
        if (!rules.length) return false;
        const src = String(fn || '');
        const ms = Number(delay) || 0;
        return rules.some(r => src.includes(r.needle) && (r.delay < 0 || ms === r.delay));
      };
      function timeout(fn, delay) {
        if (matchTimer(nostifRules, fn, delay)) return 0;
        return call(origSetTimeout, this, arguments);
      }
      function interval(fn, delay) {
        if (matchTimer(nosiifRules, fn, delay)) return 0;
        return call(origSetInterval, this, arguments);
      }
      window.setTimeout = timeout;
      window.setInterval = interval;
      undoScriptlets.push(() => {
        if (window.setTimeout === timeout) window.setTimeout = origSetTimeout;
        if (window.setInterval === interval) window.setInterval = origSetInterval;
        timerHooksInstalled = false;
      });
    }
    function installListenerHook() {
      if (listenerHookInstalled) return;
      listenerHookInstalled = true;
      const proto = EventTarget.prototype;
      const originalAdd = proto.addEventListener;
      function add(type, listener) {
        if (listenerRules.some(rule => type === rule.event && String(listener).includes(rule.needle))) return;
        return call(originalAdd, this, arguments);
      }
      proto.addEventListener = add;
      undoScriptlets.push(() => {
        if (proto.addEventListener === add) proto.addEventListener = originalAdd;
        listenerHookInstalled = false;
      });
    }
    let abortMagic = '';
    function ensureAbortListener() {
      if (abortMagic) return abortMagic;
      abortMagic = 'LumaBlockAbort_' + Math.random().toString(36).slice(2, 10);
      window.addEventListener('error', e => {
        if (typeof e.message === 'string' && e.message.includes(abortMagic)) e.preventDefault();
      }, true);
      return abortMagic;
    }
    function resolvePropTarget(prop) {
      const parts = prop.split('.');
      if (parts.some(p => !p || p === '__proto__' || p === 'prototype' || p === 'constructor')) return null;
      let obj = window;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!obj || typeof obj !== 'object') return null;
        if (!(parts[i] in obj)) {
          const parent = obj, key = parts[i], created = {};
          parent[key] = created;
          undoScriptlets.push(() => {
            if (parent[key] === created && Reflect.ownKeys(created).length === 0) delete parent[key];
          });
        }
        obj = obj[parts[i]];
      }
      return obj && typeof obj === 'object' ? {obj, key: parts[parts.length - 1]} : null;
    }
    function applyProperty(t, item) {
      const original = Object.getOwnPropertyDescriptor(t.obj, t.key);
      let current = t.obj[t.key];
      let written = false;
      const remember = value => { current = value; written = true; };
      const trap = () => { throw new ReferenceError(ensureAbortListener()); };
      const descriptor = item.kind === 'set' ? {
        get:() => scriptletValues[item.value], set:remember, configurable:true, enumerable:original?.enumerable ?? true
      } : {
        get:item.kind === 'aopr' ? trap : () => current,
        set:item.kind === 'aopw' ? trap : remember, configurable:true, enumerable:original?.enumerable ?? true
      };
      Object.defineProperty(t.obj, t.key, descriptor);
      undoScriptlets.push(() => {
        const actual = Object.getOwnPropertyDescriptor(t.obj, t.key);
        if (!actual || actual.get !== descriptor.get || actual.set !== descriptor.set || actual.value !== descriptor.value) return;
        if (original) {
          if (written && Object.hasOwn(original, 'value') && original.writable) original.value = current;
          Object.defineProperty(t.obj, t.key, original);
        } else if (written) {
          Object.defineProperty(t.obj, t.key, {value:current, configurable:true, writable:true, enumerable:true});
        } else delete t.obj[t.key];
      });
    }
    const jsonPrunePaths = [];
    const noFetchNeedles = [];
    const noXhrNeedles = [];
    let jsonHookInstalled = false;
    let fetchHookInstalled = false;
    let xhrHookInstalled = false;
    let nowoifHookInstalled = false;
    function pruneObject(obj) {
      if (!obj || typeof obj !== 'object') return obj;
      for (const path of jsonPrunePaths) {
        const parts = path.split('.');
        let cur = obj;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!cur || typeof cur !== 'object' || !Object.hasOwn(cur, parts[i])) { cur = null; break; }
          cur = cur[parts[i]];
        }
        if (cur && typeof cur === 'object' && Object.hasOwn(cur, parts[parts.length - 1])) {
          delete cur[parts[parts.length - 1]];
        }
      }
      return obj;
    }
    function installJsonHook() {
      if (jsonHookInstalled) return;
      jsonHookInstalled = true;
      const origParse = JSON.parse;
      const origRespJson = Response.prototype.json;
      function wrappedParse() {
        return pruneObject(call(origParse, this, arguments));
      }
      function wrappedRespJson() {
        return call(origRespJson, this, arguments).then(pruneObject);
      }
      JSON.parse = wrappedParse;
      Response.prototype.json = wrappedRespJson;
      undoScriptlets.push(() => {
        if (JSON.parse === wrappedParse) JSON.parse = origParse;
        if (Response.prototype.json === wrappedRespJson) Response.prototype.json = origRespJson;
        jsonHookInstalled = false;
      });
    }
    function installFetchHook() {
      if (fetchHookInstalled) return;
      fetchHookInstalled = true;
      const origFetch = window.fetch;
      function wrappedFetch(input) {
        const url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
        if (url && noFetchNeedles.some(n => url.includes(n))) {
          return Promise.resolve(new Response('', {status: 200, statusText: 'OK'}));
        }
        return call(origFetch, this, arguments);
      }
      window.fetch = wrappedFetch;
      undoScriptlets.push(() => {
        if (window.fetch === wrappedFetch) window.fetch = origFetch;
        fetchHookInstalled = false;
      });
    }
    function installXhrHook() {
      if (xhrHookInstalled) return;
      xhrHookInstalled = true;
      const origOpen = XMLHttpRequest.prototype.open;
      const origSend = XMLHttpRequest.prototype.send;
      const blockedXhr = new WeakSet();
      function wrappedOpen(method, url) {
        const href = String(url || '');
        if (href && noXhrNeedles.some(n => href.includes(n))) blockedXhr.add(this);
        else blockedXhr.delete(this);
        return call(origOpen, this, arguments);
      }
      function wrappedSend() {
        if (blockedXhr.has(this)) {
          Object.defineProperty(this, 'readyState', {value: 4, configurable: true});
          Object.defineProperty(this, 'status', {value: 200, configurable: true});
          Object.defineProperty(this, 'responseText', {value: '', configurable: true});
          Object.defineProperty(this, 'response', {value: '', configurable: true});
          try { this.dispatchEvent(new Event('load')); } catch {}
          return;
        }
        return call(origSend, this, arguments);
      }
      XMLHttpRequest.prototype.open = wrappedOpen;
      XMLHttpRequest.prototype.send = wrappedSend;
      undoScriptlets.push(() => {
        if (XMLHttpRequest.prototype.open === wrappedOpen) XMLHttpRequest.prototype.open = origOpen;
        if (XMLHttpRequest.prototype.send === wrappedSend) XMLHttpRequest.prototype.send = origSend;
        xhrHookInstalled = false;
      });
    }
    function installNowoifHook() {
      if (nowoifHookInstalled) return;
      nowoifHookInstalled = true;
      if (window.open !== open) window.open = open;
      undoScriptlets.push(() => {
        nowoifHookInstalled = false;
        if (mode === 'off' && window.open === open) window.open = original;
      });
    }
    listen(channel + ':scriptlets', ({detail}) => {
      if (!Array.isArray(detail)) return;
      for (const undo of undoScriptlets.reverse()) { try { undo(); } catch {} }
      undoScriptlets.length = nostifRules.length = nosiifRules.length = listenerRules.length = jsonPrunePaths.length = noFetchNeedles.length = noXhrNeedles.length = noWindowOpenNeedles.length = 0;
      for (const item of detail) {
        if (!item || typeof item !== 'object') continue;
        const kind = item.kind || 'set';
        try {
          if (kind === 'set' || kind === 'aopr' || kind === 'aopw') {
            if (typeof item.prop !== 'string' || (kind === 'set' && !Object.hasOwn(scriptletValues, item.value))) continue;
            const target = resolvePropTarget(item.prop);
            if (target) applyProperty(target, {...item, kind});
          } else if (kind === 'nostif' && typeof item.needle === 'string') {
            nostifRules.push({needle: item.needle, delay: typeof item.delay === 'number' ? item.delay : -1});
            installTimerHooks();
          } else if (kind === 'nosiif' && typeof item.needle === 'string') {
            nosiifRules.push({needle: item.needle, delay: typeof item.delay === 'number' ? item.delay : -1});
            installTimerHooks();
          } else if (kind === 'aeld' && typeof item.event === 'string' && typeof item.needle === 'string') {
            listenerRules.push({event:item.event, needle:item.needle});
            installListenerHook();
          } else if (kind === 'json-prune' && Array.isArray(item.paths)) {
            for (const p of item.paths) if (typeof p === 'string') jsonPrunePaths.push(p);
            if (jsonPrunePaths.length) installJsonHook();
          } else if (kind === 'no-fetch-if' && typeof item.needle === 'string') {
            noFetchNeedles.push(item.needle);
            installFetchHook();
          } else if (kind === 'no-xhr-if' && typeof item.needle === 'string') {
            noXhrNeedles.push(item.needle);
            installXhrHook();
          } else if (kind === 'nowoif' && typeof item.needle === 'string') {
            noWindowOpenNeedles.push(item.needle);
            installNowoifHook();
          }
        } catch {}
      }
    });
    let undoGpc;
    function applyGpc(detail) {
      if (!detail) {
        undoGpc?.();
        undoGpc = undefined;
        return;
      }
      if (undoGpc || navigator.globalPrivacyControl) return;
      for (const target of [Navigator.prototype, navigator]) {
        try {
          const key = 'globalPrivacyControl';
          const previous = Object.getOwnPropertyDescriptor(target, key);
          const get = () => true;
          Object.defineProperty(target, key, {get, configurable:true});
          undoGpc = () => {
            if (Object.getOwnPropertyDescriptor(target, key)?.get !== get) return;
            if (previous) Object.defineProperty(target, key, previous);
            else delete target[key];
          };
          break;
        } catch {}
      }
    }
    let fpEnabled = false;
    let fpInstalled = false;
    function applyFp(on) {
      fpEnabled = Boolean(on);
      if (!fpEnabled || fpInstalled) return;
      fpInstalled = true;
      const seed = new Uint32Array(2);
      try { crypto.getRandomValues(seed); } catch { seed[0] = (Math.random() * 0xffffffff) >>> 0; seed[1] = (Math.random() * 0xffffffff) >>> 0; }
      const s0 = seed[0] || 0x9e3779b9, s1 = seed[1] || 0x85ebca6b;
      const mix32 = (a, b) => {
        let h = (a ^ s0) >>> 0;
        h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0;
        h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
        return (h ^ (h >>> 16)) >>> 0;
      };
      const hashStr = str => {
        let h = s1;
        for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0;
        return (h ^ (h >>> 16)) >>> 0;
      };
      // Fast prototype assignment avoids mutating Function.prototype (which deopts V8 inline caches).
      const wrap = (proto, prop, fn) => {
        try { proto[prop] = fn; } catch {}
      };
      // 1. Canvas
      try {
        const origCreate = document.createElement.bind(document);
        const origCtx = HTMLCanvasElement.prototype.getContext;
        const origGetImg = CanvasRenderingContext2D.prototype.getImageData;
        const origPutImg = CanvasRenderingContext2D.prototype.putImageData;
        const origDraw = CanvasRenderingContext2D.prototype.drawImage;
        const origDataUrl = HTMLCanvasElement.prototype.toDataURL;
        const origBlob = HTMLCanvasElement.prototype.toBlob;
        const nudge = (v, bit) => v === 0 ? 1 : v === 255 ? 254 : (bit ? v + 1 : v - 1);
        const perturb = (data, w, h) => {
          const total = w * h;
          if (!total || data.length < 4) return false;
          let mod = 0; const max = Math.min(8, total), seen = new Set();
          const touch = idx => {
            if (seen.has(idx)) return;
            const off = idx * 4;
            if (data[off + 3] === 0) return;
            seen.add(idx);
            const r = mix32(idx, (w << 16) ^ h);
            data[off + (r % 3)] = nudge(data[off + (r % 3)], (r >>> 3) & 1);
            mod++;
          };
          for (let k = 0; k < Math.min(64, total) && mod < max; k++) touch(mix32(k, total) % total);
          if (!mod) {
            const step = Math.max(1, Math.floor(total / 256));
            for (let idx = mix32(w, h) % step; idx < total && mod < max; idx += step) touch(idx);
          }
          return mod > 0;
        };
        const cloneCanvas = c => {
          const w = c.width, h = c.height;
          if (!w || !h || w * h > 16777216) return null;
          const cl = origCreate('canvas'); cl.width = w; cl.height = h;
          const ctx = call(origCtx, cl, ['2d', {willReadFrequently: true}]);
          if (!ctx) return null;
          call(origDraw, ctx, [c, 0, 0]);
          const img = call(origGetImg, ctx, [0, 0, w, h]);
          if (perturb(img.data, w, h)) call(origPutImg, ctx, [img, 0, 0]);
          return cl;
        };
        if (typeof origDataUrl === 'function') wrap(HTMLCanvasElement.prototype, 'toDataURL', function toDataURL() {
          if (fpEnabled && this instanceof HTMLCanvasElement) { try { const cl = cloneCanvas(this); if (cl) return call(origDataUrl, cl, arguments); } catch {} }
          return call(origDataUrl, this, arguments);
        }, origDataUrl);
        if (typeof origBlob === 'function') wrap(HTMLCanvasElement.prototype, 'toBlob', function toBlob() {
          if (fpEnabled && this instanceof HTMLCanvasElement) { try { const cl = cloneCanvas(this); if (cl) return call(origBlob, cl, arguments); } catch {} }
          return call(origBlob, this, arguments);
        }, origBlob);
        if (typeof origGetImg === 'function') wrap(CanvasRenderingContext2D.prototype, 'getImageData', function getImageData() {
          const img = call(origGetImg, this, arguments);
          if (fpEnabled && img?.data) { try { perturb(img.data, img.width, img.height); } catch {} }
          return img;
        }, origGetImg);
      } catch {}
      // 2. WebGL
      const wrapGL = Ctor => {
        if (typeof Ctor !== 'function' || !Ctor.prototype) return;
        const orig = Ctor.prototype.getParameter;
        if (typeof orig !== 'function') return;
        wrap(Ctor.prototype, 'getParameter', function getParameter(p) {
          if (fpEnabled) {
            if (p === 37445) return 'Google Inc. (Generic)';
            if (p === 37446) return 'ANGLE (Generic, OpenGL ES 3.0)';
          }
          return call(orig, this, arguments);
        }, orig);
      };
      try { wrapGL(window.WebGLRenderingContext); wrapGL(window.WebGL2RenderingContext); } catch {}
      // 3. AudioContext
      const audioNoise = idx => { const h = mix32(idx, s1); return ((h & 1) ? 1 : -1) * (1 + (((h >>> 1) & 7) * 0.125)) * 1e-7; };
      const doneArr = new WeakSet(), doneBuf = new WeakMap();
      try {
        const origCh = window.AudioBuffer?.prototype?.getChannelData;
        if (typeof origCh === 'function') wrap(AudioBuffer.prototype, 'getChannelData', function getChannelData(ch) {
          const d = call(origCh, this, arguments);
          if (fpEnabled && d?.length && !doneArr.has(d)) {
            doneArr.add(d);
            let set = doneBuf.get(this); if (!set) { set = new Set(); doneBuf.set(this, set); }
            const c = Number(ch) || 0;
            if (!set.has(c)) {
              set.add(c);
              const step = Math.max(1, Math.floor(d.length / 64));
              for (let i = 0; i < d.length; i += step) d[i] += audioNoise(i ^ (c << 24));
            }
          }
          return d;
        }, origCh);
      } catch {}
      try {
        const origFreq = window.AnalyserNode?.prototype?.getFloatFrequencyData;
        if (typeof origFreq === 'function') wrap(AnalyserNode.prototype, 'getFloatFrequencyData', function getFloatFrequencyData(arr) {
          const r = call(origFreq, this, arguments);
          if (fpEnabled && arr?.length) {
            const step = Math.max(1, Math.floor(arr.length / 64));
            for (let i = 0; i < arr.length; i += step) if (Number.isFinite(arr[i])) arr[i] += audioNoise(i) * Math.max(1, Math.abs(arr[i]) * 2);
          }
          return r;
        }, origFreq);
      } catch {}
      // 4. Font metrics
      try {
        const origMt = CanvasRenderingContext2D.prototype.measureText;
        if (typeof origMt === 'function') wrap(CanvasRenderingContext2D.prototype, 'measureText', function measureText(text) {
          const m = call(origMt, this, arguments);
          if (!fpEnabled || !m || typeof m !== 'object') return m;
          const h = hashStr((typeof this.font === 'string' ? this.font : '') + '\0' + String(text ?? ''));
          const off = ((h & 1) ? 1 : -1) * (1 + ((h >>> 1) % 10)) * 0.001;
          return new Proxy(m, { get(t, p) { if (p === 'width') return t.width > 0 ? t.width + off : t.width; const v = t[p]; return typeof v === 'function' ? v.bind(t) : v; } });
        }, origMt);
      } catch {}
    }

    listen(channel + ':sync', ({detail}) => {
      if (!detail || typeof detail !== 'object') return;
      applyState(detail.mode);
      applyGpc(detail.gpc);
      if (detail.stealth) applyStealth(true);
      if ('fp' in detail) applyFp(detail.fp);
    });
    emit(new Notice(channel + ':connected'));
  }
  listen('lumablock:connect', connect, true);
  emit(new Notice('lumablock:ready'));
})();
