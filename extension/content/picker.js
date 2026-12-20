// Lazy-injected minimalist element picker & zapper (Shadow DOM).
(() => {
  if (window.__lumablockPickerCleanup) {
    window.__lumablockPickerCleanup();
    return;
  }

  function isStableClass(cls) {
    if (!cls || cls.length < 2 || cls.length > 36) return false;
    if (/^\d/.test(cls) || /[:[\]/!@]/.test(cls)) return false;
    if (/^(?:css|sc|jsx|styled|emotion|chakra|MuiBox|mantine|tw)-[a-z0-9_-]{3,}$/i.test(cls)) return false;
    if (/_[a-z0-9]{5,}$/i.test(cls) && cls.includes('__')) return false;
    if (/^_[a-zA-Z0-9]{6,}$/.test(cls)) return false;
    if (!cls.includes('-') && !cls.includes('_') && cls.length >= 8) {
      const transitions = (cls.match(/[a-z][A-Z]|[A-Z][a-z]|\d[a-zA-Z]|[a-zA-Z]\d/g) || []).length;
      if (transitions >= 4) return false;
    }
    if (/^[a-f0-9]{7,}$/i.test(cls)) return false;
    if (/^[a-z]{1,2}\d{3,}$/i.test(cls)) return false;
    return true;
  }

  function isStableId(id) {
    if (!id || id.length > 64 || !/^[a-zA-Z_-][\w-]*$/.test(id)) return false;
    // Reject framework-generated IDs: React 19 useId (_R_..._), Base UI, Radix, HeadlessUI, Mantine, Chakra, MUI, etc.
    if (/(?:^|[-_])(?:_R_|_r_)[a-z0-9]+_?$/i.test(id)) return false;
    if (/^(?:base-ui|radix|headlessui|downshift|mantine|chakra|mui|react|ember|aria|el|uid|id|v)[-_]/i.test(id)) return false;
    if (/^(?:ember|react|radix|mui|el|uid|id)\d+$/i.test(id)) return false;
    if (/[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id)) return false;
    if (/\d{5,}/.test(id)) return false;
    if (!id.includes('-') && !id.includes('_') && id.length >= 12) {
      const transitions = (id.match(/[a-z][A-Z]|[A-Z][a-z]|\d[a-zA-Z]|[a-zA-Z]\d/g) || []).length;
      if (transitions >= 5) return false;
    }
    return true;
  }

  function attrEscape(val) {
    return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  const STABLE_ATTRS = [
    'data-testid', 'data-test-id', 'data-cy', 'data-qa',
    'data-ad-slot', 'data-ad-unit', 'data-ad-client', 'data-component-type',
    'data-widget-id', 'aria-label', 'name', 'role'
  ];

  function attrToken(el, includeRole = false) {
    for (const attr of STABLE_ATTRS) {
      if (attr === 'role' && !includeRole) continue;
      const val = el.getAttribute(attr);
      if (val && val.length >= 2 && val.length <= 64 && !/[\r\n]/.test(val)) {
        return `[${attr}="${attrEscape(val)}"]`;
      }
    }
    return '';
  }

  function countMatches(sel) {
    if (!sel || sel.length > 240) return -1;
    try { return document.querySelectorAll(sel).length; } catch { return -1; }
  }

  function buildStructural(el, preferStable = true) {
    const parts = [];
    let node = el;
    while (node && node instanceof Element && node !== document.body && node !== document.documentElement && parts.length < 4) {
      const tag = node.tagName.toLowerCase();
      if (isStableId(node.id)) {
        parts.unshift('#' + CSS.escape(node.id));
        break;
      }
      const aTok = attrToken(node, false);
      if (preferStable && aTok) {
        parts.unshift(tag + aTok);
        if (countMatches(parts.join(' > ')) === 1) break;
        node = node.parentElement;
        continue;
      }
      const allClasses = [...node.classList].filter(c => c.length < 40 && !/^\d/.test(c));
      const stable = allClasses.filter(isStableClass);
      const chosen = (preferStable && stable.length ? stable : allClasses).slice(0, 2);
      let part = tag;
      if (chosen.length) {
        part += chosen.map(c => '.' + CSS.escape(c)).join('');
      } else {
        const rTok = attrToken(node, true);
        if (rTok) part += rTok;
      }
      if (node.parentElement) {
        const siblings = [...node.parentElement.children].filter(s => s.tagName === node.tagName);
        if (siblings.length > 1 && (!chosen.length || preferStable)) {
          part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
        }
      }
      parts.unshift(part);
      node = node.parentElement;
    }
    const sel = parts.join(' > ') || el.tagName.toLowerCase();
    return sel.length <= 240 ? sel : parts.slice(-2).join(' > ').slice(0, 240);
  }

  function buildCandidates(el) {
    const list = [];
    const seen = new Set();
    const push = (label, sel) => {
      if (!sel || sel.length > 240 || seen.has(sel)) return;
      const n = countMatches(sel);
      if (n <= 0) return;
      seen.add(sel);
      list.push({label, sel, count: n});
    };

    const tag = el.tagName.toLowerCase();
    if (isStableId(el.id)) push('ID', '#' + CSS.escape(el.id));

    const aTok = attrToken(el, false);
    if (aTok) push('Attr', tag + aTok);

    const stableClasses = [...el.classList].filter(isStableClass);
    if (stableClasses.length) {
      push('Class', tag + '.' + CSS.escape(stableClasses[0]));
      if (stableClasses.length > 1) {
        push('Exact', tag + stableClasses.slice(0, 2).map(c => '.' + CSS.escape(c)).join(''));
      }
    }

    push('Smart', buildStructural(el, true));

    if (!list.length) {
      const rawClasses = [...el.classList].filter(c => c.length < 40 && !/^\d/.test(c));
      if (rawClasses.length) push('Class', tag + '.' + CSS.escape(rawClasses[0]));
      push('Path', buildStructural(el, false));
    }
    return list.slice(0, 4);
  }

  function resolveLightTarget(x, y) {
    let el = document.elementFromPoint(x, y);
    if (!el || el === container || container.contains(el)) {
      const stack = document.elementsFromPoint(x, y);
      el = stack.find(n => n !== container && !container.contains(n)) || null;
    }
    while (el && el.getRootNode() instanceof ShadowRoot) {
      el = el.getRootNode().host;
    }
    return el;
  }

  const container = document.createElement('div');
  container.id = 'lumablock-picker-host';
  container.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
  const shadow = container.attachShadow({mode: 'closed'});
  shadow.innerHTML = `
    <style>
      :host{all:initial}
      *{box-sizing:border-box}
      .layer{position:fixed;inset:0;pointer-events:none}
      .box{
        position:fixed;border:1.5px solid rgba(255,255,255,.9);
        background:rgba(16,185,129,.12);border-radius:4px;pointer-events:none;
        transition:left 40ms ease-out,top 40ms ease-out,width 40ms ease-out,height 40ms ease-out;
        display:none;box-shadow:0 0 0 1px rgba(16,185,129,.75)
      }
      .box.locked{border-color:#34d399;background:rgba(16,185,129,.18);box-shadow:0 0 0 2px rgba(16,185,129,.28)}
      .peer{position:fixed;border:1px dashed rgba(52,211,153,.65);background:rgba(16,185,129,.07);border-radius:3px;pointer-events:none}
      .tag{
        position:fixed;background:rgba(17,19,24,.88);color:#d4d8e1;
        border:1px solid rgba(255,255,255,.12);border-radius:5px;padding:1px 6px;
        font:500 10.5px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;
        white-space:nowrap;pointer-events:none;display:none;backdrop-filter:blur(8px)
      }

      .dock{
        position:fixed;bottom:16px;right:16px;
        display:flex;flex-direction:column;gap:6px;align-items:flex-end;
        font:12.5px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;
        pointer-events:none;user-select:none;
      }
      .drawer{
        width:332px;max-width:calc(100vw - 24px);
        background:rgba(17,19,24,.94);color:#eef1f6;
        border:1px solid rgba(255,255,255,.11);border-radius:12px;
        padding:8px;box-shadow:0 12px 32px rgba(0,0,0,.45);
        backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);
        pointer-events:auto;display:flex;flex-direction:column;gap:6px;
      }
      .drawer[hidden]{display:none}
      .drawer input{
        width:100%;background:rgba(255,255,255,.05);color:#f1f5f9;
        border:1px solid rgba(255,255,255,.1);border-radius:8px;
        padding:6px 8px;outline:0;font:11.5px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;
      }
      .drawer input:focus{border-color:rgba(255,255,255,.32);background:rgba(255,255,255,.07)}
      .chips{display:flex;flex-wrap:wrap;gap:4px}
      .chips:empty{display:none}
      .chip{
        border:1px solid rgba(255,255,255,.1);background:transparent;color:#9ca3af;
        border-radius:6px;padding:2px 7px;font:500 11px/1.35 inherit;cursor:pointer;
      }
      .chip:hover{color:#f8fafc;background:rgba(255,255,255,.07)}
      .chip.active{color:#f8fafc;background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.26)}

      .pill{
        height:46px;padding:5px 7px 5px 8px;
        background:rgba(17,19,24,.93);color:#f1f5f9;
        border:1px solid rgba(255,255,255,.12);border-radius:999px;
        box-shadow:0 10px 30px rgba(0,0,0,.48),0 1px 0 rgba(255,255,255,.06) inset;
        backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);
        pointer-events:auto;display:inline-flex;align-items:center;gap:3px;
        max-width:calc(100vw - 24px);
      }
      .grip{
        width:16px;height:28px;display:grid;place-items:center;cursor:grab;
        color:rgba(255,255,255,.28);flex-shrink:0;
      }
      .grip:hover{color:rgba(255,255,255,.55)}
      .grip:active{cursor:grabbing}
      .sep{width:1px;height:18px;background:rgba(255,255,255,.1);margin:0 3px;flex-shrink:0}
      .count{
        min-width:26px;text-align:center;padding:0 6px;
        font:600 11.5px/1 ui-monospace,SFMono-Regular,Consolas,monospace;
        color:#9ca3af;white-space:nowrap;
      }
      .count.ok{color:#e2e8f0}
      .count.err{color:#f87171}

      .icon{
        border:0;background:transparent;color:#cbd5e1;
        width:30px;height:30px;border-radius:999px;padding:0;
        display:grid;place-items:center;cursor:pointer;flex-shrink:0;
        transition:background 110ms ease,color 110ms ease,opacity 110ms ease;
      }
      .icon:hover:not(:disabled){background:rgba(255,255,255,.1);color:#fff}
      .icon:disabled{opacity:.3;cursor:not-allowed}
      .icon.on{background:rgba(255,255,255,.16);color:#fff}
      .icon svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}

      .hide{
        border:0;height:32px;padding:0 15px;margin-left:2px;border-radius:999px;
        background:#f8fafc;color:#0f172a;font:600 12.5px/1 inherit;
        cursor:pointer;white-space:nowrap;flex-shrink:0;
        transition:background 110ms ease,opacity 110ms ease;
      }
      .sel-row{display:flex;gap:6px;align-items:center}
      .sel-row input{flex:1;min-width:0}
      .mini-btn{height:28px;padding:0 9px;border:1px solid rgba(255,255,255,.14);border-radius:7px;background:rgba(255,255,255,.06);color:#e2e8f0;font-size:11px;font-weight:600;cursor:pointer;flex-shrink:0}
      .mini-btn:hover:not(:disabled){background:rgba(255,255,255,.14);color:#fff}
      .mini-btn:disabled{opacity:.35;cursor:not-allowed}
      .hide:hover:not(:disabled){background:#fff}
      .hide:disabled{opacity:.35;cursor:not-allowed}
    </style>
    <div class="layer"></div>
    <div class="box"></div>
    <div class="tag"></div>
    <div class="dock" id="dock">
      <div class="drawer" id="drawer" hidden>
        <div class="sel-row">
          <input type="text" id="sel" placeholder="CSS selector…" spellcheck="false" autocomplete="off">
          <button class="mini-btn" id="copy-sel" type="button" title="Copy selector">Copy</button>
          <button class="mini-btn" id="undo-zap" type="button" title="Undo last zap" hidden>Undo zap</button>
        </div>
        <div class="chips" id="chips"></div>
      </div>
      <div class="pill" id="pill">
        <div class="grip" id="drag" title="Drag to move">
          <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor"><circle cx="3" cy="3" r="1.1"/><circle cx="7" cy="3" r="1.1"/><circle cx="3" cy="7" r="1.1"/><circle cx="7" cy="7" r="1.1"/><circle cx="3" cy="11" r="1.1"/><circle cx="7" cy="11" r="1.1"/></svg>
        </div>
        <button class="icon" id="up" title="Parent (↑)" aria-label="Select parent" disabled>
          <svg viewBox="0 0 24 24"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>
        </button>
        <button class="icon" id="down" title="Child (↓)" aria-label="Select child" disabled>
          <svg viewBox="0 0 24 24"><path d="M12 5v14m6-6-6 6-6-6"/></svg>
        </button>
        <span class="count" id="meta" title="Matching elements">–</span>
        <span class="sep"></span>
        <button class="icon" id="preview" title="Preview hidden" aria-label="Preview" disabled>
          <svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
        </button>
        <button class="icon" id="zap" title="Zap once (temporary)" aria-label="Zap once" disabled>
          <svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>
        </button>
        <button class="icon" id="edit" title="Edit selector" aria-label="Edit selector">
          <svg viewBox="0 0 24 24"><path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/></svg>
        </button>
        <span class="sep"></span>
        <button class="hide" id="hide" disabled>Hide element</button>
        <button class="icon" id="cancel" title="Cancel (Esc)" aria-label="Cancel">
          <svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
    </div>
  `;

  const layer = shadow.querySelector('.layer');
  const box = shadow.querySelector('.box');
  const tagEl = shadow.querySelector('.tag');
  const dock = shadow.querySelector('#dock');
  const dragGrip = shadow.querySelector('#drag');
  const drawer = shadow.querySelector('#drawer');
  const meta = shadow.querySelector('#meta');
  const input = shadow.querySelector('#sel');
  const chipsEl = shadow.querySelector('#chips');
  const upBtn = shadow.querySelector('#up');
  const downBtn = shadow.querySelector('#down');
  const previewBtn = shadow.querySelector('#preview');
  const zapBtn = shadow.querySelector('#zap');
  const editBtn = shadow.querySelector('#edit');
  const hideBtn = shadow.querySelector('#hide');
  const cancelBtn = shadow.querySelector('#cancel');
  const copyBtn = shadow.querySelector('#copy-sel');
  const undoZapBtn = shadow.querySelector('#undo-zap');
  const syncUndoZap = () => {
    const zapped = window.__lumablockLastZap;
    undoZapBtn.hidden = !(Array.isArray(zapped) && zapped.length > 0);
  };
  syncUndoZap();

  let target = null;
  let locked = false;
  let previewing = false;
  let childStack = [];
  let previewSheet = null;

  function setPreview(on) {
    previewing = on;
    previewBtn.classList.toggle('on', on);
    if (previewSheet) {
      const idx = document.adoptedStyleSheets.indexOf(previewSheet);
      if (idx !== -1) document.adoptedStyleSheets.splice(idx, 1);
    }
    if (on) {
      const sel = input.value.trim();
      if (!sel) { previewing = false; previewBtn.classList.remove('on'); return; }
      previewSheet ??= new CSSStyleSheet();
      try {
        previewSheet.replaceSync(`${sel} { display: none !important; visibility: hidden !important; }`);
        if (!document.adoptedStyleSheets.includes(previewSheet)) {
          document.adoptedStyleSheets.push(previewSheet);
        }
        box.style.display = 'none';
        layer.textContent = '';
        tagEl.style.display = 'none';
      } catch {
        setPreview(false);
      }
    } else if (target) {
      paintHighlights(input.value.trim(), target);
    }
  }

  function paintHighlights(sel, primaryEl) {
    layer.textContent = '';
    if (previewing) return;
    if (primaryEl && primaryEl instanceof Element && primaryEl.isConnected) {
      const r = primaryEl.getBoundingClientRect();
      box.style.display = 'block';
      box.classList.toggle('locked', locked);
      box.style.left = r.left + 'px';
      box.style.top = r.top + 'px';
      box.style.width = r.width + 'px';
      box.style.height = r.height + 'px';
      tagEl.textContent = `${primaryEl.tagName.toLowerCase()} · ${Math.round(r.width)}×${Math.round(r.height)}`;
      tagEl.style.display = 'block';
      tagEl.style.left = Math.max(8, Math.min(window.innerWidth - 150, r.left)) + 'px';
      tagEl.style.top = Math.max(8, r.top > 24 ? r.top - 22 : r.bottom + 4) + 'px';
    } else {
      box.style.display = 'none';
      tagEl.style.display = 'none';
    }
    if (!sel) return;
    try {
      const matches = [...document.querySelectorAll(sel)].slice(0, 24);
      for (const node of matches) {
        if (node === primaryEl || node === container || container.contains(node)) continue;
        const r = node.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const peer = document.createElement('div');
        peer.className = 'peer';
        peer.style.left = r.left + 'px';
        peer.style.top = r.top + 'px';
        peer.style.width = r.width + 'px';
        peer.style.height = r.height + 'px';
        layer.append(peer);
      }
    } catch {}
  }

  function updateMeta(sel) {
    const count = countMatches(sel);
    const valid = count > 0;
    meta.className = 'count ' + (count < 0 || count === 0 ? 'err' : 'ok');
    meta.textContent = count < 0 ? '!' : String(count);
    meta.title = count < 0 ? 'Invalid selector' : (count + (count === 1 ? ' match' : ' matches'));
    hideBtn.disabled = !valid;
    previewBtn.disabled = !valid;
    zapBtn.disabled = !valid;
    upBtn.disabled = !(target?.parentElement && target.parentElement !== document.documentElement && target.parentElement !== document.body);
    downBtn.disabled = childStack.length === 0;
    for (const c of chipsEl.children) {
      c.classList.toggle('active', c.dataset.sel === sel);
    }
    paintHighlights(valid ? sel : '', target);
    if (previewing && valid) setPreview(true);
  }

  function renderChips(candidates, selected) {
    chipsEl.textContent = '';
    for (const c of candidates) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (c.sel === selected ? ' active' : '');
      btn.dataset.sel = c.sel;
      btn.title = c.sel;
      btn.textContent = `${c.label} (${c.count})`;
      btn.onclick = () => {
        locked = true;
        input.value = c.sel;
        updateMeta(c.sel);
      };
      chipsEl.append(btn);
    }
  }

  function selectElement(el, resetStack = false) {
    if (!el || !(el instanceof Element) || el === container || container.contains(el)) return;
    if (resetStack) childStack = [];
    if (previewing) setPreview(false);
    target = el;
    const candidates = buildCandidates(el);
    const best = candidates[0]?.sel || el.tagName.toLowerCase();
    input.value = best;
    renderChips(candidates, best);
    updateMeta(best);
  }

  function isHudEvent(e) {
    return e.composedPath().includes(container);
  }

  function onMove(e) {
    if (locked || isHudEvent(e)) return;
    const el = resolveLightTarget(e.clientX, e.clientY);
    if (el && el !== target) selectElement(el, true);
  }

  function blockPointer(e) {
    if (isHudEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function onPointerDown(e) {
    if (isHudEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const el = resolveLightTarget(e.clientX, e.clientY);
    if (el) {
      locked = true;
      selectElement(el, true);
    }
  }

  function onClick(e) {
    if (isHudEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const el = resolveLightTarget(e.clientX, e.clientY);
    if (el && (!locked || el !== target)) {
      locked = true;
      selectElement(el, true);
    }
  }

  function stepParent() {
    if (target?.parentElement && target.parentElement !== document.documentElement && target.parentElement !== document.body) {
      childStack.push(target);
      locked = true;
      selectElement(target.parentElement, false);
    }
  }

  function stepChild() {
    const prev = childStack.pop();
    if (prev && prev.isConnected) {
      locked = true;
      selectElement(prev, false);
    }
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      cleanup();
    } else if (e.key === 'ArrowUp' && document.activeElement !== input) {
      e.preventDefault();
      stepParent();
    } else if (e.key === 'ArrowDown' && document.activeElement !== input) {
      e.preventDefault();
      stepChild();
    }
  }

  // Draggable dock grip.
  let dragging = null;
  dragGrip.addEventListener('pointerdown', e => {
    const rect = dock.getBoundingClientRect();
    dragging = {dx: e.clientX - rect.left, dy: e.clientY - rect.top};
    dock.style.right = 'auto';
    dock.style.bottom = 'auto';
    dock.style.left = rect.left + 'px';
    dock.style.top = rect.top + 'px';
    dragGrip.setPointerCapture(e.pointerId);
  });
  dragGrip.addEventListener('pointermove', e => {
    if (!dragging) return;
    const x = Math.max(8, Math.min(window.innerWidth - dock.offsetWidth - 8, e.clientX - dragging.dx));
    const y = Math.max(8, Math.min(window.innerHeight - dock.offsetHeight - 8, e.clientY - dragging.dy));
    dock.style.left = x + 'px';
    dock.style.top = y + 'px';
  });
  dragGrip.addEventListener('pointerup', () => { dragging = null; });

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let indicator;
  function syncIndicator() {
    if (document.hidden) {
      indicator?.disconnect();
      indicator = undefined;
    } else if (chrome.runtime?.id) {
      indicator ??= chrome.runtime.connect({name: 'element-picker'});
      indicator.postMessage({reduced: motion.matches});
    }
  }

  function onScrollOrResize() {
    if (target && !previewing) paintHighlights(input.value.trim(), target);
  }

  function cleanup() {
    setPreview(false);
    document.removeEventListener('visibilitychange', syncIndicator);
    motion.removeEventListener('change', syncIndicator);
    window.removeEventListener('pagehide', cleanup);
    window.removeEventListener('scroll', onScrollOrResize, true);
    window.removeEventListener('resize', onScrollOrResize, true);
    indicator?.disconnect();
    window.removeEventListener('mousemove', onMove, true);
    window.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('mousedown', blockPointer, true);
    window.removeEventListener('mouseup', blockPointer, true);
    window.removeEventListener('pointerup', blockPointer, true);
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('auxclick', blockPointer, true);
    window.removeEventListener('contextmenu', blockPointer, true);
    window.removeEventListener('keydown', onKey, true);
    container.remove();
    delete window.__lumablockPickerCleanup;
  }

  editBtn.onclick = () => {
    const open = drawer.hidden;
    drawer.hidden = !open;
    editBtn.classList.toggle('on', open);
    if (open) input.focus();
  };
  input.oninput = () => {
    locked = true;
    updateMeta(input.value.trim());
  };
  upBtn.onclick = stepParent;
  downBtn.onclick = stepChild;
  previewBtn.onclick = () => setPreview(!previewing);
  copyBtn.onclick = async () => {
    const sel = input.value.trim();
    if (!sel) return;
    try {
      await navigator.clipboard.writeText(sel);
      copyBtn.textContent = 'Copied';
      setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
    } catch {}
  };
  undoZapBtn.onclick = () => {
    const zapped = window.__lumablockLastZap;
    if (!Array.isArray(zapped)) return;
    for (const {node, prev, prio} of zapped) {
      if (!node || !node.isConnected) continue;
      if (prev) node.style.setProperty('display', prev, prio);
      else node.style.removeProperty('display');
    }
    window.__lumablockLastZap = [];
    syncUndoZap();
  };
  zapBtn.onclick = () => {
    const sel = input.value.trim();
    if (!sel) return;
    const saved = [];
    try {
      for (const node of document.querySelectorAll(sel)) {
        if (node !== container && !container.contains(node)) {
          saved.push({node, prev: node.style.getPropertyValue('display'), prio: node.style.getPropertyPriority('display')});
          node.style.setProperty('display', 'none', 'important');
        }
      }
    } catch {}
    if (saved.length) window.__lumablockLastZap = saved;
    cleanup();
  };
  cancelBtn.onclick = cleanup;
  hideBtn.onclick = async () => {
    const selector = input.value.trim();
    if (!selector) return;
    hideBtn.disabled = true;
    try {
      const res = await chrome.runtime.sendMessage({type: 'addCosmetic', selector});
      if (res?.ok) cleanup();
      else {
        meta.className = 'count err';
        meta.textContent = '!';
        meta.title = res?.error || 'Could not save';
        hideBtn.disabled = false;
      }
    } catch {
      cleanup();
    }
  };

  window.addEventListener('mousemove', onMove, true);
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('mousedown', blockPointer, true);
  window.addEventListener('mouseup', blockPointer, true);
  window.addEventListener('pointerup', blockPointer, true);
  window.addEventListener('click', onClick, true);
  window.addEventListener('auxclick', blockPointer, true);
  window.addEventListener('contextmenu', blockPointer, true);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('scroll', onScrollOrResize, true);
  window.addEventListener('resize', onScrollOrResize, true);
  (document.body || document.documentElement).append(container);
  window.__lumablockPickerCleanup = cleanup;
  document.addEventListener('visibilitychange', syncIndicator);
  motion.addEventListener('change', syncIndicator);
  window.addEventListener('pagehide', cleanup);
  syncIndicator();
})();
