// Lazy-injected interactive element picker (Shadow DOM).
(() => {
  if (window.__lumablockPickerCleanup) {
    window.__lumablockPickerCleanup();
    return;
  }
  function buildSelector(el) {
    if (el.id && /^[a-zA-Z_-][\w-]*$/.test(el.id)) return '#' + CSS.escape(el.id);
    const parts = [];
    let node = el;
    while (node && node instanceof Element && node !== document.body && node !== document.documentElement && parts.length < 4) {
      let part = node.tagName.toLowerCase();
      if (node.id && /^[a-zA-Z_-][\w-]*$/.test(node.id)) {
        parts.unshift('#' + CSS.escape(node.id));
        break;
      }
      const classes = [...node.classList].filter(c => c.length < 40 && !/^\d/.test(c)).slice(0, 2);
      if (classes.length) part += classes.map(c => '.' + CSS.escape(c)).join('');
      else if (node.parentElement) {
        const siblings = [...node.parentElement.children].filter(s => s.tagName === node.tagName);
        if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  }

  const container = document.createElement('div');
  container.id = 'lumablock-picker-host';
  container.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
  const shadow = container.attachShadow({mode: 'closed'});
  shadow.innerHTML = `
    <style>
      .box{position:fixed;border:2px solid #00a88f;background:rgba(0,168,143,.16);border-radius:4px;pointer-events:none;transition:all 50ms ease-out;display:none}
      .bar{position:fixed;bottom:16px;right:16px;background:#101a26;color:#f4f8fc;border:1px solid #2b3c4e;border-radius:12px;padding:12px 14px;font:13px/1.4 "Segoe UI",sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.4);pointer-events:auto;display:flex;flex-direction:column;gap:8px;width:320px;max-width:calc(100vw - 32px)}
      .row{display:flex;align-items:center;gap:8px}
      .title{font-weight:700;color:#51dfc0;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
      .meta{margin-left:auto;color:#9eb0c4;font-size:12px}
      input{width:100%;box-sizing:border-box;background:#0a111a;color:#f4f8fc;border:1px solid #2b3c4e;border-radius:6px;padding:6px 8px;font:12px monospace}
      button{border:0;border-radius:7px;padding:6px 11px;font:600 12px "Segoe UI",sans-serif;cursor:pointer;background:#1e2d3d;color:#f4f8fc}
      button:hover{background:#293c52}
      button.primary{background:#008470;color:#fff}
      button.primary:hover{background:#006e5d}
    </style>
    <div class="box"></div>
    <div class="bar">
      <div class="row"><span class="title">LumaBlock Picker</span><span class="meta">Hover &amp; click an element</span></div>
      <input type="text" placeholder="CSS selector" spellcheck="false">
      <div class="row">
        <button id="up" title="Select parent">Parent</button>
        <button id="cancel">Cancel</button>
        <button id="hide" class="primary" style="margin-left:auto" disabled>Hide element</button>
      </div>
    </div>
  `;
  const box = shadow.querySelector('.box');
  const meta = shadow.querySelector('.meta');
  const input = shadow.querySelector('input');
  const hideBtn = shadow.querySelector('#hide');
  const upBtn = shadow.querySelector('#up');
  const cancelBtn = shadow.querySelector('#cancel');
  let target = null, locked = false;

  function highlight(el) {
    target = el;
    if (!el || !(el instanceof Element)) { box.style.display = 'none'; return; }
    const r = el.getBoundingClientRect();
    box.style.display = 'block';
    box.style.left = r.left + 'px';
    box.style.top = r.top + 'px';
    box.style.width = r.width + 'px';
    box.style.height = r.height + 'px';
    const sel = buildSelector(el);
    input.value = sel;
    updateMeta(sel);
    hideBtn.disabled = false;
  }
  function updateMeta(sel) {
    try {
      const count = document.querySelectorAll(sel).length;
      meta.textContent = count + (count === 1 ? ' match' : ' matches');
      hideBtn.disabled = !count;
    } catch {
      meta.textContent = 'Invalid selector';
      hideBtn.disabled = true;
    }
  }
  function onMove(e) {
    if (locked) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el !== container && !container.contains(el)) highlight(el);
  }
  function onClick(e) {
    if (e.composedPath().includes(container)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el !== container) { locked = true; highlight(el); }
  }
  function onKey(e) { if (e.key === 'Escape') cleanup(); }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let indicator;
  function syncIndicator() {
    if (document.hidden) {
      indicator?.disconnect();
      indicator = undefined;
    } else if (chrome.runtime?.id) {
      indicator ??= chrome.runtime.connect({name:'element-picker'});
      indicator.postMessage({reduced:motion.matches});
    }
  }
  function cleanup() {
    document.removeEventListener('visibilitychange', syncIndicator);
    motion.removeEventListener('change', syncIndicator);
    window.removeEventListener('pagehide', cleanup);
    indicator?.disconnect();
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    container.remove();
    delete window.__lumablockPickerCleanup;
  }
  input.oninput = () => { locked = true; updateMeta(input.value.trim()); };
  upBtn.onclick = () => {
    if (target?.parentElement && target.parentElement !== document.documentElement) {
      locked = true;
      highlight(target.parentElement);
    }
  };
  cancelBtn.onclick = cleanup;
  hideBtn.onclick = async () => {
    const selector = input.value.trim();
    if (!selector) return;
    hideBtn.disabled = true;
    try {
      const res = await chrome.runtime.sendMessage({type: 'addCosmetic', selector});
      if (res?.ok) cleanup();
      else { meta.textContent = res?.error || 'Could not save'; hideBtn.disabled = false; }
    } catch { cleanup(); }
  };
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  (document.body || document.documentElement).append(container);
  window.__lumablockPickerCleanup = cleanup;
  document.addEventListener('visibilitychange', syncIndicator);
  motion.addEventListener('change', syncIndicator);
  window.addEventListener('pagehide', cleanup);
  syncIndicator();
})();
