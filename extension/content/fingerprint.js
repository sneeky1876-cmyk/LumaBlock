// MAIN world. Zero-breakage anti-fingerprinting shield (Canvas, WebGL, Audio, Font metrics).
(() => {
  const listen = window.addEventListener.bind(window);
  const emit = window.dispatchEvent.bind(window);
  const Notice = Event;
  const call = Reflect.apply;

  // Start active at document_start so synchronous <head> fingerprinting checks
  // are covered before async settings arrive from the isolated world.
  let enabled = true;
  let fpChannel = '';
  function connectFp(event) {
    if (typeof event.detail !== 'string' || !/^[0-9a-f]{32}$/.test(event.detail)) return;
    event.stopImmediatePropagation();
    window.removeEventListener('lumablock:fp-connect', connectFp, true);
    fpChannel = event.detail;
    listen(fpChannel + ':fp', e => {
      enabled = e.detail === true;
    });
    emit(new Notice(fpChannel + ':fp-connected'));
  }
  listen('lumablock:fp-connect', connectFp, true);

  // Per-page session seed: deterministic within this page session so repeated
  // reads stay consistent, while defeating cross-site and cross-session tracking.
  const seed = new Uint32Array(4);
  try {
    crypto.getRandomValues(seed);
  } catch {
    seed[0] = (Math.random() * 0xffffffff) >>> 0;
    seed[1] = (Math.random() * 0xffffffff) >>> 0;
    seed[2] = (Math.random() * 0xffffffff) >>> 0;
    seed[3] = (Math.random() * 0xffffffff) >>> 0;
  }
  const s0 = seed[0] || 0x9e3779b9;
  const s1 = seed[1] || 0x85ebca6b;

  function mix32(a, b) {
    let h = (a ^ s0) >>> 0;
    h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  function hashString(str) {
    let h = s1;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0;
    }
    return (h ^ (h >>> 16)) >>> 0;
  }

  // Preserve Function.prototype.toString appearance for wrapped methods.
  const nativeNames = new WeakMap();
  try {
    const origToString = Function.prototype.toString;
    const wrappedToString = function toString() {
      if (nativeNames.has(this)) return nativeNames.get(this);
      return call(origToString, this, arguments);
    };
    nativeNames.set(wrappedToString, 'function toString() { [native code] }');
    Object.defineProperty(Function.prototype, 'toString', {
      value: wrappedToString,
      writable: true,
      enumerable: false,
      configurable: true
    });
  } catch {}

  function install(proto, prop, fn, orig) {
    try {
      Object.defineProperty(fn, 'name', {value: prop, configurable: true});
      if (typeof orig?.length === 'number') {
        Object.defineProperty(fn, 'length', {value: orig.length, configurable: true});
      }
      nativeNames.set(fn, `function ${prop}() { [native code] }`);
      Object.defineProperty(proto, prop, {
        value: fn,
        writable: true,
        enumerable: true,
        configurable: true
      });
    } catch {}
  }

  // 1. Canvas protection: deterministic +/-1 LSB perturbation on a cloned buffer
  //    (never mutates the visible onscreen canvas).
  try {
    const MAX_CLONE_PIXELS = 4096 * 4096;
    const origCreateElement = document.createElement.bind(document);
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
    const origPutImageData = CanvasRenderingContext2D.prototype.putImageData;
    const origDrawImage = CanvasRenderingContext2D.prototype.drawImage;
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    const origToBlob = HTMLCanvasElement.prototype.toBlob;

    function nudgeByte(val, bit) {
      if (val === 0) return 1;
      if (val === 255) return 254;
      return bit ? val + 1 : val - 1;
    }

    function perturbPixels(data, width, height) {
      const total = width * height;
      if (!total || data.length < 4) return false;
      let modified = 0;
      const maxMods = Math.min(8, total);
      const seen = new Set();

      const touchPixel = idx => {
        if (seen.has(idx)) return false;
        const off = idx * 4;
        // Only perturb non-transparent pixels so blank canvases stay blank and
        // changes survive premultiplied PNG/JPEG encoding.
        if (data[off + 3] === 0) return false;
        seen.add(idx);
        const h = mix32(idx, (width << 16) ^ height);
        const ch = h % 3;
        data[off + ch] = nudgeByte(data[off + ch], (h >>> 3) & 1);
        modified++;
        return true;
      };

      // Fast deterministic probe of up to 64 positions.
      const probes = Math.min(64, total);
      for (let k = 0; k < probes && modified < maxMods; k++) {
        const idx = mix32(k, total) % total;
        touchPixel(idx);
      }

      // Fallback strided scan for sparse canvases (at most 256 samples).
      if (modified === 0) {
        const step = Math.max(1, Math.floor(total / 256));
        const start = mix32(width, height) % step;
        for (let idx = start; idx < total && modified < maxMods; idx += step) {
          touchPixel(idx);
        }
      }
      return modified > 0;
    }

    function cloneAndPerturbCanvas(canvas) {
      const w = canvas.width;
      const h = canvas.height;
      if (!w || !h || w * h > MAX_CLONE_PIXELS) return null;
      const clone = origCreateElement('canvas');
      clone.width = w;
      clone.height = h;
      const ctx = call(origGetContext, clone, ['2d', {willReadFrequently: true}]);
      if (!ctx) return null;
      call(origDrawImage, ctx, [canvas, 0, 0]);
      const imgData = call(origGetImageData, ctx, [0, 0, w, h]);
      if (perturbPixels(imgData.data, w, h)) {
        call(origPutImageData, ctx, [imgData, 0, 0]);
      }
      return clone;
    }

    if (typeof origToDataURL === 'function') {
      install(HTMLCanvasElement.prototype, 'toDataURL', function toDataURL() {
        if (enabled && this instanceof HTMLCanvasElement) {
          try {
            const clone = cloneAndPerturbCanvas(this);
            if (clone) return call(origToDataURL, clone, arguments);
          } catch {}
        }
        return call(origToDataURL, this, arguments);
      }, origToDataURL);
    }

    if (typeof origToBlob === 'function') {
      install(HTMLCanvasElement.prototype, 'toBlob', function toBlob() {
        if (enabled && this instanceof HTMLCanvasElement) {
          try {
            const clone = cloneAndPerturbCanvas(this);
            if (clone) return call(origToBlob, clone, arguments);
          } catch {}
        }
        return call(origToBlob, this, arguments);
      }, origToBlob);
    }

    if (typeof origGetImageData === 'function') {
      install(CanvasRenderingContext2D.prototype, 'getImageData', function getImageData() {
        const imgData = call(origGetImageData, this, arguments);
        if (enabled && imgData && imgData.data) {
          try {
            perturbPixels(imgData.data, imgData.width, imgData.height);
          } catch {}
        }
        return imgData;
      }, origGetImageData);
    }
  } catch {}

  // 2. WebGL protection: mask only UNMASKED_VENDOR_WEBGL (37445) and
  //    UNMASKED_RENDERER_WEBGL (37446), leaving all rendering untouched.
  function wrapWebGL(Ctor) {
    if (typeof Ctor !== 'function' || !Ctor.prototype) return;
    const orig = Ctor.prototype.getParameter;
    if (typeof orig !== 'function') return;
    install(Ctor.prototype, 'getParameter', function getParameter(pname) {
      if (enabled) {
        if (pname === 37445) return 'Google Inc. (Generic)';
        if (pname === 37446) return 'ANGLE (Generic, OpenGL ES 3.0)';
      }
      return call(orig, this, arguments);
    }, orig);
  }
  try { wrapWebGL(window.WebGLRenderingContext); } catch {}
  try { wrapWebGL(window.WebGL2RenderingContext); } catch {}

  // 3. AudioContext protection: sub-audible deterministic 1e-7 noise applied
  //    at most once per buffer via WeakSet so repeated reads never accumulate.
  function audioNoise(idx) {
    const h = mix32(idx, s1);
    const sign = (h & 1) ? 1 : -1;
    const scale = 1 + (((h >>> 1) & 7) * 0.125);
    return sign * scale * 1e-7;
  }

  const perturbedChannelArrays = new WeakSet();
  const perturbedAudioBuffers = new WeakMap();
  try {
    if (typeof window.AudioBuffer === 'function' && AudioBuffer.prototype) {
      const origGetChannelData = AudioBuffer.prototype.getChannelData;
      if (typeof origGetChannelData === 'function') {
        install(AudioBuffer.prototype, 'getChannelData', function getChannelData(channel) {
          const data = call(origGetChannelData, this, arguments);
          if (enabled && data && data.length > 0 && !perturbedChannelArrays.has(data)) {
            perturbedChannelArrays.add(data);
            let channels = perturbedAudioBuffers.get(this);
            if (!channels) {
              channels = new Set();
              perturbedAudioBuffers.set(this, channels);
            }
            const ch = Number(channel) || 0;
            if (!channels.has(ch)) {
              channels.add(ch);
              try {
                const step = Math.max(1, Math.floor(data.length / 64));
                for (let i = 0; i < data.length; i += step) {
                  data[i] += audioNoise(i ^ (ch << 24));
                }
              } catch {}
            }
          }
          return data;
        }, origGetChannelData);
      }
    }
  } catch {}

  try {
    if (typeof window.AnalyserNode === 'function' && AnalyserNode.prototype) {
      const origGetFloatFreq = AnalyserNode.prototype.getFloatFrequencyData;
      if (typeof origGetFloatFreq === 'function') {
        install(AnalyserNode.prototype, 'getFloatFrequencyData', function getFloatFrequencyData(array) {
          const result = call(origGetFloatFreq, this, arguments);
          if (enabled && array && array.length > 0) {
            try {
              const step = Math.max(1, Math.floor(array.length / 64));
              for (let i = 0; i < array.length; i += step) {
                const v = array[i];
                if (Number.isFinite(v)) {
                  const scale = Math.max(1, Math.abs(v) * 2);
                  array[i] = v + audioNoise(i) * scale;
                }
              }
            } catch {}
          }
          return result;
        }, origGetFloatFreq);
      }
    }
  } catch {}

  // 4. Font metrics protection: deterministic +/-0.01px offset on
  //    CanvasRenderingContext2D.measureText().width via a wrapped TextMetrics Proxy.
  try {
    const origMeasureText = CanvasRenderingContext2D.prototype.measureText;
    if (typeof origMeasureText === 'function') {
      install(CanvasRenderingContext2D.prototype, 'measureText', function measureText(text) {
        const metrics = call(origMeasureText, this, arguments);
        if (!enabled || !metrics || typeof metrics !== 'object') return metrics;
        try {
          const key = (typeof this.font === 'string' ? this.font : '') + '\0' + String(text ?? '');
          const h = hashString(key);
          const sign = (h & 1) ? 1 : -1;
          const mag = (1 + ((h >>> 1) % 10)) * 0.001; // 0.001px .. 0.01px
          const offset = sign * mag;
          return new Proxy(metrics, {
            get(target, prop) {
              if (prop === 'width') {
                const w = target.width;
                return w > 0 ? w + offset : w;
              }
              const val = target[prop];
              return typeof val === 'function' ? val.bind(target) : val;
            }
          });
        } catch {
          return metrics;
        }
      }, origMeasureText);
    }
  } catch {}

  emit(new Notice('lumablock:fp-ready'));
})();
