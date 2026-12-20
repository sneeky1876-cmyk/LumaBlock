import {normalize,exception,MAX_CUSTOM_PATHS} from './core.js'
import {parseDomains} from './filters.js'

const RESOURCE_TYPES = {
  script:'script', image:'image', stylesheet:'stylesheet', css:'stylesheet',
  xmlhttprequest:'xmlhttprequest', xhr:'xmlhttprequest',
  subdocument:'sub_frame', frame:'sub_frame',
  media:'media', font:'font', ping:'ping', object:'object', websocket:'websocket', other:'other'
}
const PATH_RULE = /^(\|\|[a-z0-9.-]{3,253}\/[^\s${}<>]{1,200})(?:\$([a-z0-9,-]+))?$/i
const PROCEDURAL_PSEUDO = /:(?:has-text|matches-css|matches-path|min-text-length|upward|xpath|remove|remove-attr|remove-class|style|watch-attr|others|shadow)\b/i

export function validSelector(selector) {
  if (typeof selector !== 'string') return false
  const trimmed = selector.trim()
  if (!trimmed || trimmed.length > 240) return false
  if (/[{}\n\r<>@]|url\(/i.test(trimmed)) return false
  if (/^(?:\+js\(|\^)|##|#@#|#\?#|#\$#|#%#/.test(trimmed)) return false
  if (PROCEDURAL_PSEUDO.test(trimmed)) return false
  return true
}

export function parseList(text) {
  if (typeof text !== 'string') throw Error('Choose a nonempty UTF-8 text file.')
  const cleaned = text.replace(/^\uFEFF/, '')
  const lines = []
  const pathCandidates = []
  const cosmetics = {}
  let cosmeticCount = 0
  let totalNonComment = 0
  for (const raw of cleaned.split(/\r?\n|\r/)) {
    const line = raw.trim()
    if (!line || /^[!#]/.test(line) || /^\[Adblock[^\]]*\]$/i.test(line)) continue
    totalNonComment++
    // Per-site cosmetic rule: example.com##.selector (single or comma-separated hosts)
    const cosmeticIdx = line.indexOf('##')
    if (cosmeticIdx > 0 && !line.includes('#@#') && !line.includes('#?#') && !line.includes('#$#') && !line.includes('#%#')) {
      const hostPart = line.slice(0, cosmeticIdx)
      const selector = line.slice(cosmeticIdx + 2).trim()
      if (validSelector(selector) && cosmeticCount < 500) {
        const hosts = hostPart.split(',').map(h => h.trim()).filter(Boolean)
        for (const h of hosts) {
          if (cosmeticCount >= 500) break
          if (h.startsWith('~')) continue
          try {
            const norm = normalize(h)
            const list = cosmetics[norm] ??= []
            if (!list.includes(selector)) { list.push(selector); cosmeticCount++ }
          } catch {}
        }
      }
      continue
    }
    const host = line.match(/^(?:(?:0\.0\.0\.0|127\.0\.0\.1|::1)\s+)?([a-z0-9.-]+)(?:\s+#.*)?$/i)
    if (host) {
      lines.push('||' + host[1] + '^')
      continue
    }
    if (/^\|\|[a-z0-9.-]{3,253}\^\$3p$/i.test(line)) {
      lines.push(line.slice(0, -3) + '$third-party')
      continue
    }
    const pathMatch = PATH_RULE.exec(line)
    if (pathMatch && pathCandidates.length < MAX_CUSTOM_PATHS) {
      const urlFilter = pathMatch[1]
      const hostInPath = urlFilter.slice(2, urlFilter.indexOf('/'))
      // Chrome DNR requires ASCII-only urlFilter and a domain containing at least one dot.
      if (!/[^\x21-\x7e]/.test(urlFilter) && hostInPath.includes('.')) {
        const opts = pathMatch[2] ? pathMatch[2].toLowerCase().split(',') : []
        let thirdParty = false, supported = true
        const resourceTypes = []
        for (const opt of opts) {
          if (!opt) { supported = false; break }
          if (opt === 'third-party' || opt === '3p') thirdParty = true
          else if (RESOURCE_TYPES[opt]) resourceTypes.push(RESOURCE_TYPES[opt])
          else { supported = false; break }
        }
        if (supported) {
          const entry = {urlFilter}
          if (thirdParty) entry.thirdParty = true
          if (resourceTypes.length) entry.resourceTypes = [...new Set(resourceTypes)]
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
    const key = p.urlFilter + '|' + (p.thirdParty ? '1' : '0') + '|' + (p.resourceTypes?.join(',') || '')
    if (!seenPaths.has(key)) { seenPaths.add(key); paths.push(p) }
  }
  const count = domains.size + third.size + allow.size + paths.length + cosmeticCount
  if (!count) throw Error('No supported domains found. Check the list format.')
  return {
    domains: [...domains], third: [...third], allow: [...allow], paths, cosmetics,
    count, skipped: Math.max(0, totalNonComment - count)
  }
}

export function change(items, {action, id, kind, name, text, host, enabled, url}) {
  if (action === 'add') {
    const cleanName = typeof name === 'string' ? name.trim() : ''
    if (!['list', 'script'].includes(kind) || !cleanName || cleanName.length > 255 ||
        typeof text !== 'string' || !text.trim() || text.includes('\0'))
      throw Error('Choose a nonempty UTF-8 text file.')
    const bytes = new TextEncoder().encode(text).length
    if (bytes > (kind === 'list' ? 8 : 1) * 1024 * 1024) throw Error('This file exceeds the upload limit.')
    const item = {id: crypto.randomUUID(), kind, name: cleanName, enabled: false}
    if (kind === 'script') {
      if (!/\.js$/i.test(cleanName)) throw Error('Choose a JavaScript file (.js).')
      Object.assign(item, {host: normalize(host), code: text, bytes})
    } else {
      Object.assign(item, parseList(text))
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
    if (bytes > 8 * 1024 * 1024) throw Error('Filter list exceeds the 8 MB size limit.')
    const parsed = parseList(text)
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
