import {parseStrict} from './strict-lists.js'
import {normalize,exception,MAX_CUSTOM_PATHS} from './core.js'
import {parseDomains} from './filters.js'

const RESOURCE_TYPES = {
  script:'script', image:'image', stylesheet:'stylesheet', css:'stylesheet',
  xmlhttprequest:'xmlhttprequest', xhr:'xmlhttprequest',
  subdocument:'sub_frame', frame:'sub_frame',
  media:'media', font:'font', ping:'ping', object:'object', websocket:'websocket', other:'other'
}
const PATH_RULE = /^(@@)?(\|\|[a-z0-9.-]{3,253}\/[^\s${}<>]{1,200})(?:\$([a-z0-9,|.=~-]+))?$/i
const DOMAIN_SCOPED = /^(@@)?\|\|([a-z0-9.-]{3,253})\^\$([a-z0-9,|.=~-]+)$/i
const PROCEDURAL_PSEUDO = /:(?:has-text|matches-css|matches-path|min-text-length|upward|xpath|remove|remove-attr|remove-class|style|watch-attr|others|shadow)\b/i
const SCRIPTLET_VALUES = new Set(['true','false','null','undefined','0','1',"''",'""','noopFunc','trueFunc','falseFunc'])
const MAX_PROCEDURAL = 200
const MAX_SCRIPTLETS = 100

export function validSelector(selector) {
  if (typeof selector !== 'string') return false
  const trimmed = selector.trim()
  if (!trimmed || trimmed.length > 240) return false
  if (/[{}\n\r<@]|url\(/i.test(trimmed)) return false
  if (/^(?:\+js\(|\^)|##|#@#|#\?#|#\$#|#%#/.test(trimmed)) return false
  if (PROCEDURAL_PSEUDO.test(trimmed)) return false
  return true
}

function parseProcedural(rawSelector) {
  if (!rawSelector || rawSelector.length > 280 || /[{}\n\r<@]|url\(/i.test(rawSelector)) return null
  let rest = rawSelector.trim()
  const ops = []
  let base = ''
  const firstIdx = rest.search(/:(?:has-text|upward|style|remove|matches-path|min-text-length)\(/)
  if (firstIdx <= 0) return null
  base = rest.slice(0, firstIdx).trim()
  if (!validSelector(base)) return null
  rest = rest.slice(firstIdx)
  while (rest.length) {
    const m = /^:(has-text|upward|style|remove|matches-path|min-text-length)\(/.exec(rest)
    if (!m) return null
    const op = m[1]
    let i = m[0].length, depth = 1
    while (i < rest.length && depth > 0) {
      if (rest[i] === '\\' && i + 1 < rest.length) { i += 2; continue }
      if (rest[i] === '(') depth++
      else if (rest[i] === ')') depth--
      i++
    }
    if (depth !== 0) return null
    const arg = rest.slice(m[0].length, i - 1).trim()
    if (op === 'has-text' || op === 'matches-path') {
      if (!arg || arg.length > 100) return null
      if (arg.startsWith('/') && arg.lastIndexOf('/') > 0 && /\([^)]*[+*][^)]*\)[+*]/.test(arg)) return null
    }
    if (op === 'min-text-length' && !/^\d{1,6}$/.test(arg)) return null
    if (op === 'remove' && arg) return null
    if (op === 'upward' && (!arg || (!/^[1-9]\d?$/.test(arg) && !validSelector(arg)))) return null
    if (op === 'style' && (!arg || /url\(|expression\(|[{}<>@]/i.test(arg))) return null
    ops.push({op, arg})
    rest = rest.slice(i).trim()
    if ((op === 'style' || op === 'remove') && rest) return null
  }
  return ops.length ? {base, ops} : null
}

function safePropPath(prop) {
  return /^[a-zA-Z_$][\w$.]{0,80}$/.test(prop) &&
    !prop.includes('__proto__') && !prop.includes('prototype') && !prop.includes('constructor')
}

function parseScriptlet(expr) {
  const m = /^\+js\(\s*([a-zA-Z0-9.-]+)\s*(?:,\s*(.*))?\)$/.exec(expr)
  if (!m) return null
  const fn = m[1].toLowerCase()
  const rawArgs = (m[2] || '').split(/(?<!\\),/).map(s => s.trim().replace(/\\,/g, ','))
  if (fn === 'set' || fn === 'set-constant' || fn === 'set-constant.js') {
    const [prop, value] = rawArgs
    if (rawArgs.length !== 2 || !prop || !value || !SCRIPTLET_VALUES.has(value) || !safePropPath(prop)) return null
    return {kind:'set', prop, value}
  }
  if (fn === 'abort-on-property-read' || fn === 'aopr') {
    const [prop] = rawArgs
    if (rawArgs.length !== 1 || !prop || !safePropPath(prop)) return null
    return {kind:'aopr', prop}
  }
  if (fn === 'abort-on-property-write' || fn === 'aopw') {
    const [prop] = rawArgs
    if (rawArgs.length !== 1 || !prop || !safePropPath(prop)) return null
    return {kind:'aopw', prop}
  }
  if (fn === 'no-settimeout-if' || fn === 'nostif' || fn === 'no-setinterval-if' || fn === 'nosiif' || fn === 'prevent-settimeout' || fn === 'prevent-setinterval') {
    const needle = (rawArgs[0] || '').replace(/^['"]|['"]$/g, '')
    const delay = rawArgs[1] && /^\d{1,6}$/.test(rawArgs[1]) ? Number(rawArgs[1]) : -1
    if (!needle || needle.length > 80 || rawArgs.length > 2 || (rawArgs[1] && delay < 0)) return null
    return {kind: (fn === 'no-setinterval-if' || fn === 'nosiif' || fn === 'prevent-setinterval') ? 'nosiif' : 'nostif', needle, delay}
  }
  if (fn === 'aeld' || fn === 'prevent-addeventlistener' || fn === 'addeventlistener-defuser') {
    const [event, needle] = rawArgs
    if (rawArgs.length !== 2 || !/^[a-zA-Z][\w:-]{0,40}$/.test(event) || !needle || needle.length > 80 || needle.startsWith('/')) return null
    return {kind:'aeld', event, needle}
  }
  if (fn === 'remove-attr' || fn === 'ra' || fn === 'remove-class' || fn === 'rc') {
    const token = (rawArgs[0] || '').replace(/^['"]|['"]$/g, '')
    const selector = (rawArgs[1] || '').replace(/^['"]|['"]$/g, '')
    if (!token || !/^[a-zA-Z0-9_|-]{1,64}$/.test(token)) return null
    const flags = rawArgs[2] || ''
    if (rawArgs.length > 3 || (flags && flags !== 'stay') || (selector && !validSelector(selector))) return null
    return {kind: (fn === 'remove-class' || fn === 'rc') ? 'rc' : 'ra', token, selector, ...(flags ? {stay:true} : {})}
  }
  if (fn === 'json-prune') {
    const rawPaths = (rawArgs[0] || '').replace(/^['"]|['"]$/g, '').split(/\s+/).filter(Boolean)
    if (!rawPaths.length || rawPaths.length > 10 || rawPaths.some(p => !safePropPath(p))) return null
    return {kind:'json-prune', paths:rawPaths}
  }
  if (fn === 'no-fetch-if' || fn === 'nofif') {
    const needle = (rawArgs[0] || '').replace(/^['"]|['"]$/g, '')
    if (!needle || needle.length > 100 || (needle.startsWith('/') && needle.endsWith('/'))) return null
    return {kind:'no-fetch-if', needle}
  }
  if (fn === 'no-xhr-if' || fn === 'noxif') {
    const needle = (rawArgs[0] || '').replace(/^['"]|['"]$/g, '')
    if (!needle || needle.length > 100 || (needle.startsWith('/') && needle.endsWith('/'))) return null
    return {kind:'no-xhr-if', needle}
  }
  if (fn === 'no-window-open-if' || fn === 'nowoif') {
    const needle = (rawArgs[0] || '').replace(/^['"]|['"]$/g, '')
    if (needle.length > 100 || (needle.startsWith('/') && needle.endsWith('/'))) return null
    return {kind:'nowoif', needle}
  }
  if (fn === 'set-attr' || fn === 'sa') {
    const selector = (rawArgs[0] || '').replace(/^['"]|['"]$/g, '')
    const attr = (rawArgs[1] || '').replace(/^['"]|['"]$/g, '')
    const value = (rawArgs[2] || '').replace(/^['"]|['"]$/g, '')
    if (!selector || !validSelector(selector) || !/^[a-zA-Z][a-zA-Z0-9_-]{0,48}$/.test(attr) || /^on/i.test(attr) || attr === 'style' || attr === 'src' || attr === 'href' || value.length > 64) return null
    return {kind:'sa', selector, attr, value}
  }
  return null
}

function parseNetworkOpts(optsRaw) {
  const opts = optsRaw ? optsRaw.toLowerCase().split(',') : []
  let thirdParty = false, supported = true
  const resourceTypes = [], topDomains = [], excludedTopDomains = []
  for (const opt of opts) {
    if (!opt) { supported = false; break }
    if (opt === 'third-party' || opt === '3p') thirdParty = true
    else if (Object.hasOwn(RESOURCE_TYPES, opt)) resourceTypes.push(RESOURCE_TYPES[opt])
    else if (opt.startsWith('domain=')) {
      for (const d of opt.slice(7).split('|')) {
        if (!d) { supported = false; break }
        try {
          if (d.startsWith('~')) excludedTopDomains.push(normalize(d.slice(1)))
          else topDomains.push(normalize(d))
        } catch { supported = false; break }
      }
      if (!supported) break
    } else { supported = false; break }
  }
  return supported ? {thirdParty, resourceTypes:[...new Set(resourceTypes)], topDomains:[...new Set(topDomains)], excludedTopDomains:[...new Set(excludedTopDomains)]} : null
}

export function parseList(text) {
  if (typeof text !== 'string') throw Error('Choose a nonempty UTF-8 text file.')
  const cleaned = text.replace(/^\uFEFF/, '')
  const lines = []
  const pathCandidates = []
  const cosmetics = {}
  const procedural = {}
  const scriptlets = {}
  let cosmeticCount = 0, proceduralCount = 0, scriptletCount = 0
  let totalNonComment = 0
  for (const raw of cleaned.split(/\r?\n|\r/)) {
    const line = raw.trim()
    if (!line || /^!/.test(line) || (/^#/.test(line) && !/^#(?:@|\?)?#/.test(line)) || /^\[Adblock[^\]]*\]$/i.test(line)) continue
    totalNonComment++
    const cosmeticMatch = /^(.*?)((?:#@#|#\?#|##))(.*)$/.exec(line)
    if (cosmeticMatch) {
      const [, hostPart, marker, rawSelector] = cosmeticMatch
      const selector = rawSelector.trim()
      const targets = [], excludedHosts = []
      try {
        if (hostPart) {
          for (const rawHost of hostPart.split(',')) {
            const h = rawHost.trim()
            if (h.startsWith('~')) excludedHosts.push(normalize(h.slice(1)))
            else targets.push(normalize(h))
          }
        }
      } catch { continue }
      const hosts = targets.length ? targets : ['*']
      const except = marker === '#@#'
      const store = (map, entry, count, limit) => {
        for (const h of hosts) {
          if (count >= limit) break
          const list = map[(except ? '!' : '') + h] ??= []
          const scoped = excludedHosts.length
            ? {...(typeof entry === 'string' ? {selector:entry} : entry), excludedHosts}
            : entry
          const signature = JSON.stringify(scoped)
          if (!list.some(s => JSON.stringify(s) === signature)) { list.push(scoped); count++ }
        }
        return count
      }
      if (selector.startsWith('+js(')) {
        const sc = parseScriptlet(selector)
        if (sc && targets.length) scriptletCount = store(scriptlets, sc, scriptletCount, MAX_SCRIPTLETS)
      } else if (validSelector(selector)) {
        cosmeticCount = store(cosmetics, selector, cosmeticCount, 500)
      } else {
        const proc = parseProcedural(selector)
        if (proc && targets.length) proceduralCount = store(procedural, proc, proceduralCount, MAX_PROCEDURAL)
      }
      continue
    }
    const host = line.match(/^(?:(?:0\.0\.0\.0|127\.0\.0\.1|::1)\s+)?([a-z0-9.-]+)(?:\s+#.*)?$/i)
    if (host) {
      lines.push('||' + host[1] + '^')
      continue
    }
    if (/^\|\|[a-z0-9.-]{3,253}\^\$(?:3p|third-party)$/i.test(line)) {
      lines.push(line.replace(/\$3p$/i, '$third-party'))
      continue
    }
    const scopedDom = DOMAIN_SCOPED.exec(line)
    if (scopedDom && pathCandidates.length < MAX_CUSTOM_PATHS) {
      const parsedOpts = parseNetworkOpts(scopedDom[3])
      if (parsedOpts) {
        try {
          const dom = normalize(scopedDom[2])
          const entry = {urlFilter: '||' + dom + '^', allow: Boolean(scopedDom[1])}
          if (parsedOpts.thirdParty) entry.thirdParty = true
          if (parsedOpts.resourceTypes.length) entry.resourceTypes = parsedOpts.resourceTypes
          if (parsedOpts.topDomains.length) entry.topDomains = parsedOpts.topDomains
          if (parsedOpts.excludedTopDomains.length) entry.excludedTopDomains = parsedOpts.excludedTopDomains
          pathCandidates.push(entry)
          continue
        } catch {}
      }
    }
    const pathMatch = PATH_RULE.exec(line)
    if (pathMatch && pathCandidates.length < MAX_CUSTOM_PATHS) {
      const urlFilter = pathMatch[2]
      const hostInPath = urlFilter.slice(2, urlFilter.indexOf('/'))
      if (!/[^\x21-\x7e]/.test(urlFilter) && hostInPath.includes('.')) {
        const parsedOpts = parseNetworkOpts(pathMatch[3])
        if (parsedOpts) {
          const entry = {urlFilter, ...(pathMatch[1] ? {allow:true} : {})}
          if (parsedOpts.thirdParty) entry.thirdParty = true
          if (parsedOpts.resourceTypes.length) entry.resourceTypes = parsedOpts.resourceTypes
          if (parsedOpts.topDomains.length) entry.topDomains = parsedOpts.topDomains
          if (parsedOpts.excludedTopDomains.length) entry.excludedTopDomains = parsedOpts.excludedTopDomains
          pathCandidates.push(entry)
          continue
        }
      }
    }
    lines.push(line)
  }
  const third = new Set()
  const allow = new Set()
  const domains = parseDomains(lines.join('\n'), third, allow)
  for (const d of domains) third.delete(d)
  const paths = []
  const seenPaths = new Set()
  for (const p of pathCandidates) {
    const key = (p.allow ? '@' : '') + p.urlFilter + '|' + (p.thirdParty ? '1' : '0') + '|' +
      (p.resourceTypes?.join(',') || '') + '|' + (p.topDomains?.join(',') || '') + '|' + (p.excludedTopDomains?.join(',') || '')
    if (!seenPaths.has(key)) { seenPaths.add(key); paths.push(p) }
  }
  const count = domains.size + third.size + allow.size + paths.length + cosmeticCount + proceduralCount + scriptletCount
  if (!count) throw Error('No supported domains found. Check the list format.')
  return {
    domains: [...domains], third: [...third], allow: [...allow], paths, cosmetics, procedural, scriptlets,
    count, skipped: Math.max(0, totalNonComment - count)
  }
}

export function change(items, {action, id, kind, name, text, host, enabled, url, strictId, regionalId}) {
  if (action === 'add') {
    const cleanName = typeof name === 'string' ? name.trim() : ''
    if (!['list', 'script'].includes(kind) || !cleanName || cleanName.length > 255 ||
        typeof text !== 'string' || !text.trim() || text.includes('\0'))
      throw Error('Choose a nonempty UTF-8 text file.')
    const bytes = new TextEncoder().encode(text).length
    if (bytes > (kind === 'list' ? (strictId ? 12 : 8) : 1) * 1024 * 1024) throw Error('This file exceeds the upload limit.')
    const item = {id: crypto.randomUUID(), kind, name: cleanName, enabled: false}
    if (kind === 'script') {
      if (!/\.js$/i.test(cleanName)) throw Error('Choose a JavaScript file (.js).')
      Object.assign(item, {host: normalize(host), code: text, bytes})
    } else {
      if (strictId) Object.assign(item, parseStrict(strictId,url,text), {strictId})
      else Object.assign(item, parseList(text), ...(regionalId ? [{regionalId}] : []))
      if (url) Object.assign(item, {url, updated: Date.now(), error: ''})
    }
    if (items.some(i => i.kind === kind && ((url && i.url === url) || (!url && i.name === cleanName && i.host === item.host))))
      throw Error('Already imported. Remove the existing file or rename the new one.')
    return [...items, item]
  }
  const existing = items.find(i => i.id === id)
  if (!existing) throw Error('File no longer exists.')
  if (action === 'remove') return items.filter(i => i.id !== id)
  if (action === 'refresh') {
    if (existing.kind !== 'list') throw Error('Only filter lists can be refreshed.')
    if (typeof text !== 'string' || !text.trim() || text.includes('\0'))
      throw Error('Downloaded filter list is empty or invalid.')
    const bytes = new TextEncoder().encode(text).length
    if (bytes > (existing.strictId ? 12 : 8) * 1024 * 1024) throw Error('Filter list exceeds the size limit.')
    const parsed = existing.strictId ? parseStrict(existing.strictId,existing.url,text) : parseList(text)
    return items.map(i => i.id === id ? {...i, ...parsed, updated: Date.now(), error: ''} : i)
  }
  if (action !== 'toggle' || typeof enabled !== 'boolean') throw Error('Invalid import action.')
  return items.map(i => i.id === id ? {...i, enabled} : i)
}

export async function scriptsAllowed() {
  try {
    if (!chrome.userScripts?.getScripts) return false
    await chrome.userScripts.getScripts()
    return true
  } catch { return false }
}

export async function runScripts(sender) {
  if (!sender.tab || sender.frameId !== 0 || !sender.documentId || !/^https?:\/\//.test(sender.url)) return
  const host = new URL(sender.url).hostname.toLowerCase().replace(/\.$/, '')
  const {settings, scripts = [], tempAllow = []} = await chrome.storage.local.get(['settings', 'scripts', 'tempAllow'])
  const now = Date.now()
  const tempPaused = Array.isArray(tempAllow) && tempAllow.some(e =>
    e && Number.isFinite(e.until) && e.until > now && (host === e.host || host.endsWith('.' + e.host))
  )
  if (!settings?.enabled || exception(host, settings) || tempPaused || !chrome.userScripts?.execute) return
  for (const script of scripts) {
    if (!script.enabled || script.host !== host) continue
    // Bind to this document so a navigation cannot send code to a different site.
    const target = {tabId: sender.tab.id, documentIds: [sender.documentId]}
    chrome.userScripts.execute({target, world: 'USER_SCRIPT', worldId: script.id, js: [{code: script.code + '\n;void 0'}]})
      .catch(() => {}) // Closed document or browser access revoked.
  }
}
