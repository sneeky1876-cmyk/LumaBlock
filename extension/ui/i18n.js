const RTL_LOCALES = new Set(['ar', 'he', 'fa', 'ur'])
const SUPPORTED = new Set(['en', 'de', 'fr', 'es', 'it', 'pt_BR', 'nl', 'pl', 'ru', 'tr', 'ja', 'ko', 'zh_CN', 'ar'])
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'SVG'])
const SKIP_IDS = new Set([
  'builtin-filters', 'regional-items', 'strict-items', 'list-items', 'script-items',
  'logger-list', 'sources', 'allowlist', 'blocked', 'trustedSites', 'siteRules',
  'cosmeticRules', 'filter-highlight', 'filter-gutter', 'language', 'version', 'today', 'host'
])

const cache = new Map()
const origText = new WeakMap()
const origPlaceholder = new WeakMap()
const origTitle = new WeakMap()

let activeDict = null
let activeLang = 'en'

function resolveLocale(language) {
  if (typeof language === 'string' && language !== 'auto' && SUPPORTED.has(language)) return language
  const raw = (chrome.i18n?.getUILanguage?.() || navigator.language || 'en').replace('-', '_')
  if (SUPPORTED.has(raw)) return raw
  const base = raw.split('_')[0].toLowerCase()
  if (base === 'pt') return 'pt_BR'
  if (base === 'zh') return 'zh_CN'
  if (SUPPORTED.has(base)) return base
  return 'en'
}

async function loadDict(lang) {
  if (lang === 'en') return null
  if (cache.has(lang)) return cache.get(lang)
  try {
    const res = await fetch(chrome.runtime.getURL(`ui/locales/${lang}.json`))
    if (!res.ok) return null
    const data = await res.json()
    cache.set(lang, data)
    return data
  } catch {
    return null
  }
}

export function t(str) {
  if (!str || !activeDict) return str
  return Object.hasOwn(activeDict, str) ? activeDict[str] : str
}

export function tFmt(template, ...args) {
  let out = t(template)
  for (let i = 0; i < args.length; i++) {
    out = out.replaceAll(`{${i}}`, String(args[i]))
  }
  return out
}

export function currentLocale() {
  return activeLang
}

function shouldSkip(node) {
  let cur = node
  while (cur && cur.nodeType === 1) {
    if (SKIP_TAGS.has(cur.tagName) || (cur.id && SKIP_IDS.has(cur.id))) return true
    cur = cur.parentElement
  }
  return false
}

function directTextNodes(el) {
  const out = []
  for (const child of el.childNodes) {
    if (child.nodeType === 3 && child.nodeValue && child.nodeValue.trim()) out.push(child)
  }
  return out
}

function translateTree(root) {
  if (!root) return
  // 1. Elements with explicit or captured data-i18n-en (survives cloneNode!)
  if (root.querySelectorAll) {
    for (const el of root.querySelectorAll('[data-i18n-en]')) {
      if (shouldSkip(el)) continue
      const key = el.dataset.i18nEn
      const next = t(key)
      const nodes = directTextNodes(el)
      if (nodes.length === 1) {
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(nodes[0].nodeValue || '')
        const full = (m ? m[1] : '') + next + (m ? m[3] : '')
        if (nodes[0].nodeValue !== full) nodes[0].nodeValue = full
      } else if (nodes.length === 0 && !el.children.length) {
        if (el.textContent !== next) el.textContent = next
      }
    }
  }
  // 2. Remaining text nodes
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let node
  while ((node = walker.nextNode())) {
    const parent = node.parentElement
    if (!parent || shouldSkip(parent) || parent.dataset.i18nEn) continue
    let meta = origText.get(node)
    if (!meta) {
      const raw = node.nodeValue || ''
      const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw)
      const trimmed = match ? match[2].replace(/\s+/g, ' ') : ''
      if (!trimmed || trimmed.length < 2 || /^[\d\s–—·•…\/]+$/.test(trimmed)) continue
      meta = {leading: match[1], trimmed, trailing: match[3]}
      origText.set(node, meta)
      // Tag single-text-node elements so cloneNode(true) preserves the English key!
      if (directTextNodes(parent).length === 1) parent.dataset.i18nEn = trimmed
    }
    const next = meta.leading + t(meta.trimmed) + meta.trailing
    if (node.nodeValue !== next) node.nodeValue = next
  }
  if (root.querySelectorAll) {
    for (const el of root.querySelectorAll('[placeholder]')) {
      if (shouldSkip(el)) continue
      let orig = origPlaceholder.get(el)
      if (orig === undefined) {
        orig = el.getAttribute('placeholder') || ''
        origPlaceholder.set(el, orig)
      }
      const next = t(orig)
      if (el.getAttribute('placeholder') !== next) el.setAttribute('placeholder', next)
    }
    for (const el of root.querySelectorAll('[data-i18n-title]')) {
      let orig = origTitle.get(el)
      if (orig === undefined) {
        orig = el.getAttribute('title') || ''
        origTitle.set(el, orig)
      }
      const next = t(orig)
      if (next) {
        el.title = next
        el.setAttribute('aria-label', next)
      }
    }
    const langAuto = root.querySelector?.('#language option[value="auto"]')
    if (langAuto) langAuto.textContent = t('Auto (Browser)')
  }
}

// Capture English originals immediately before any dynamic cloning or locale load.
if (document.body) {
  translateTree(document.body)
  const tpl = document.getElementById('extra-settings')
  if (tpl?.content) translateTree(tpl.content)
}

export async function applyLocale(language = 'auto') {
  const lang = resolveLocale(language)
  activeLang = lang
  activeDict = await loadDict(lang)
  const baseLang = lang.split('_')[0].toLowerCase()
  document.documentElement.lang = lang.replace('_', '-')
  document.documentElement.dir = RTL_LOCALES.has(baseLang) ? 'rtl' : 'ltr'
  translateTree(document.body)
  const tpl = document.getElementById('extra-settings')
  if (tpl?.content) translateTree(tpl.content)
  window.dispatchEvent(new Event('veltguard:locale'))
}
