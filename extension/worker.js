import {strictSource} from './strict-lists.js'
import {regionalSource} from './regional-lists.js'
import {picking} from './picker-indicator.js'
import './audio-worker.js'
import {change,runScripts,scriptsAllowed,validSelector,parseList} from './imports.js'
import {defaults,resourceBlocks,applyPatch,compile,compileSiteRules,isSiteRule,exception,categories,merge,zero,dateKey,emptyStats,normalize,MAX_CUSTOM_PATHS} from './core.js'
import {bundled,download,fetchList,sources} from './filters.js'

const {local,session} = chrome.storage
const dnr = chrome.declarativeNetRequest
const hour = 3600000
const alarm = 'check-lists'
const tempAlarm = 'temp-expire'
const FLUSH_DELAY = 250
const NON_DNR_KEYS = new Set([
  'groupRequests','showRequestUrls','logMode','pauseDuration','badgeMode','updateHours',
  'twitchPreview','twitchBanner','cosmetic','interstitials','strictPopups',
  'unwrapLinks','autoRejectCookies','nativeAds','ytHideShorts','ytClean',
  'sponsorBlock','autoUpdate','theme','language'
])

let pending = Promise.resolve()
let verified = false
// Retain IDs only. Chrome owns the large domain arrays after installation.
let installedIds
function rememberIds(rules) {
  installedIds = new Set(rules.map(rule => rule.id))
}

function serialize(fn) {
  const operation = pending.then(fn)
  pending = operation.catch(e => console.warn(e?.message || e))
  return operation
}

function isWebUrl(url) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false
  try {
    const u = new URL(url)
    if (u.hostname === 'chromewebstore.google.com') return false
    if (u.hostname === 'chrome.google.com' && u.pathname.startsWith('/webstore')) return false
    return true
  } catch { return false }
}

function safeStats(stats) {
  if (stats && typeof stats === 'object' && stats.total && typeof stats.total === 'object' &&
      stats.days && typeof stats.days === 'object') return stats
  return emptyStats()
}

function validLists(data) {
  return Boolean(data && typeof data === 'object' &&
    Array.isArray(data.ads) && Array.isArray(data.trackers) && Array.isArray(data.scams))
}

function filterMetadata(lists, error = '') {
  return {
    counts: lists.counts,
    scams: lists.scams.length,
    extended: (lists.extended || []).length,
    annoyances: (lists.annoyances || []).length,
    updated: lists.updated,
    ads: lists.ads.length,
    trackers: lists.trackers.length,
    error
  }
}

function sameStringSet(a = [], b = []) {
  const setA = new Set(Array.isArray(a) ? a : [])
  const setB = new Set(Array.isArray(b) ? b : [])
  if (setA.size !== setB.size) return false
  for (const x of setA) if (!setB.has(x)) return false
  return true
}

function dnrNeedsRepair(existing, settings, activeTempHosts, hasEnabledImports) {
  if (!settings.enabled) return existing.length !== 0
  const ids = new Set(existing.map(r => r.id))
  const expectedExempt = [...new Set([...(settings.allowlist || []), ...activeTempHosts])]
  const twitchExempt = expectedExempt.some(e => e === 'twitch.tv' || 'twitch.tv'.endsWith('.' + e))
  const mismatch = (cond, id) => Boolean(cond) !== ids.has(id)
  if (resourceBlocks.some(([id,key]) => mismatch(settings[key],id))) return true
  if (mismatch(settings.ads, 6)) return true
  if (mismatch(settings.ads, 200)) return true
  if (!settings.ads && ids.has(1)) return true
  if (mismatch(settings.ads && settings.antiAdblock, 16)) return true
  if (mismatch(settings.ads && settings.antiAdblock, 17)) return true
  if (mismatch(settings.ads && settings.antiAdblock, 41)) return true
  if (mismatch(settings.trackers && settings.antiAdblock, 42)) return true
  if (mismatch(settings.ads && settings.audio, 400)) return true
  if (mismatch(settings.ads && settings.twitch && !twitchExempt, 8)) return true
  if (mismatch(settings.trackers, 5)) return true
  if (mismatch(settings.trackers, 100)) return true
  if (!settings.trackers && ids.has(2)) return true
  if (mismatch(settings.trackers && settings.stripParams, 12)) return true
  if (mismatch(settings.trackers && settings.beacons, 14)) return true
  if (mismatch(settings.trackers && settings.trimReferer, 19)) return true
  if (mismatch(settings.trackers && settings.socialTrackers, 20)) return true
  if (mismatch(settings.gpc, 18)) return true
  if (mismatch(settings.httpsUpgrade, 26)) return true
  if (mismatch(settings.widgets, 15)) return true
  if (!settings.annoyances && (ids.has(21) || ids.has(22))) return true
  if (!settings.scams && ids.has(9)) return true
  if (!settings.popups && ids.has(10)) return true
  if (!(settings.extended && settings.ads && settings.trackers) && ids.has(7)) return true
  if (settings.blocked?.length && !ids.has(3)) return true
  if (existing.length === 0 && (settings.ads || settings.trackers || settings.gpc || settings.widgets ||
      settings.popups || settings.scams || settings.blocked?.length || hasEnabledImports)) return true
  const sample = existing.find(r => r.id === 6 || r.id === 5 || r.id === 18 || r.id === 3 || r.id === 200 || r.id === 100)
  if (sample && !sameStringSet(sample.condition?.excludedTopDomains, expectedExempt)) return true
  return false
}

async function readTempAllow() {
  const {tempAllow = []} = await local.get('tempAllow')
  const list = Array.isArray(tempAllow) ? tempAllow : []
  const now = Date.now()
  const active = list.filter(entry =>
    entry && typeof entry.host === 'string' && Number.isFinite(entry.until) && entry.until > now
  )
  return {active, expired: active.length !== list.length}
}

async function scheduleTempAlarm(active) {
  await chrome.alarms.clear(tempAlarm)
  if (!active.length) return
  const next = Math.min(...active.map(e => e.until))
  await chrome.alarms.create(tempAlarm, {when: Math.max(Date.now() + 1000, next)})
}

function mergeListMap(imports, field) {
  const map = {}
  for (const item of imports) {
    if (!item.enabled || !item[field]) continue
    for (const [host, entries] of Object.entries(item[field])) {
      const target = map[host] ??= []
      for (const s of entries) {
        if (typeof s === 'string' ? !target.includes(s) : true) target.push(s)
      }
    }
  }
  return map
}
const mergeListCosmetics = imports => mergeListMap(imports, 'cosmetics')
const mergeListProcedural = imports => mergeListMap(imports, 'procedural')
const mergeListScriptlets = imports => mergeListMap(imports, 'scriptlets')

async function install(settings, lists, imports, tempHosts) {
  let activeHosts = tempHosts
  if (!activeHosts) {
    const {active, expired} = await readTempAllow()
    if (expired) {
      await local.set({tempAllow: active})
      await scheduleTempAlarm(active)
    }
    activeHosts = active.map(e => e.host)
  }
  // Pausing needs only the IDs. The source index is used for custom list selections.
  const rules = settings.enabled ? compile(settings,
    lists ?? await currentLists(Boolean(settings.disabledFilters?.length)),
    imports ?? await importedLists(), activeHosts) : []
  if (!installedIds) rememberIds(await dnr.getDynamicRules())
  const removeRuleIds = [...installedIds]
  await dnr.updateDynamicRules({removeRuleIds, addRules: rules})
  rememberIds(rules)
}

async function saveSiteRules(previous, next) {
  const {active, expired} = await readTempAllow()
  if (expired) return commit(next)
  const hosts = active.map(entry => entry.host)
  async function replace(settings) {
    const removeRuleIds = [...installedIds].filter(isSiteRule)
    const addRules = compileSiteRules(settings, hosts)
    if (!removeRuleIds.length && !addRules.length) return
    await dnr.updateDynamicRules({removeRuleIds, addRules})
    for (const id of removeRuleIds) installedIds.delete(id)
    for (const rule of addRules) installedIds.add(rule.id)
  }
  await replace(next)
  try {
    await local.set({settings: next})
  } catch (error) {
    await replace(previous)
    throw error
  }
}

async function encode(data) {
  const stream = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  return bytes.toBase64()
}

async function decode(encoded) {
  if (typeof encoded !== 'string' || !encoded) throw Error('Empty encoded payload.')
  const stream = new Blob([Uint8Array.fromBase64(encoded)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

// Reuse a warm snapshot without pinning its parsed domains between operations.
let listsCache
function cosBucket(domain) {
  const parts = domain.split('.')
  const base = parts.length >= 2 ? parts[parts.length - 2] : parts[0]
  let h = 2166136261
  for (let i = 0; i < base.length; i++) h = Math.imul(h ^ base.charCodeAt(i), 16777619)
  return 'bc_' + ((h >>> 0) & 255).toString(16).padStart(2, '0')
}

function cosmeticBuckets(lists, settings) {
  // 256 uniform hash buckets (~1.4 KB each vs 19–44 KB per-letter) for fast page-load IPC.
  const buckets = Object.fromEntries(Array.from({length: 256}, (_, i) => ['bc_' + i.toString(16).padStart(2, '0'), {}]))
  const disabled = new Set(settings.disabledFilters)
  for (const [title, category] of sources) {
    if (disabled.has(title) || (category === 'annoyances' && !settings.annoyances)) continue
    for (const [domain, sels] of Object.entries(lists.cosmeticsBySource?.[title] || {})) {
      const target = buckets[cosBucket(domain)][domain] ??= []
      for (const sel of sels) if (!target.includes(sel)) target.push(sel)
    }
  }
  return buckets
}

async function packSnapshot(lists, settings, packaged = false) {
  const {bySource, siteCosmetics, ...merged} = lists
  return {
    snapshot: packaged ? null : await encode(merged),
    sourceSnapshot: packaged ? null : await encode(bySource),
    ...cosmeticBuckets(lists, settings),
    filters: filterMetadata(lists)
  }
}
async function unpackSnapshot(snapshot, sourceSnapshot, needSources) {
  const lists = await decode(snapshot)
  if (needSources && !lists.bySource) lists.bySource = await decode(sourceSnapshot)
  return lists
}
async function currentLists(needSources = true) {
  const warm = listsCache?.deref()
  if (warm && (!needSources || warm.bySource)) return warm
  const {snapshot, sourceSnapshot} = await local.get(needSources ? ['snapshot','sourceSnapshot'] : 'snapshot')
  if (snapshot) {
    try {
      const decoded = await unpackSnapshot(snapshot, sourceSnapshot, needSources)
      if (validLists(decoded)) {
        listsCache = new WeakRef(decoded)
        return decoded
      }
    } catch (e) {
      console.warn('Corrupted filter snapshot; recovering from bundled filters:', e?.message || e)
    }
  }
  const seed = await bundled(needSources)
  listsCache = new WeakRef(seed)
  if (snapshot) {
    try {
      const {settings = defaults} = await local.get('settings')
      await local.set(await packSnapshot(seed, settings, true))
    } catch (e) {
      console.warn('Could not persist recovered snapshot:', e?.message || e)
    }
  }
  return seed
}

async function importedLists() {
  const {listFiles} = await local.get('listFiles')
  if (!listFiles) return []
  try {
    const decoded = await decode(listFiles)
    if (Array.isArray(decoded)) return decoded
  } catch (e) {
    console.warn('Corrupted imported list storage; resetting to empty:', e?.message || e)
  }
  try {
    await local.set({listFiles: await encode([]), listCosmetics: {}, listProcedural: {}, listScriptlets: {}, listInfo: []})
  } catch (e) {
    console.warn('Could not reset corrupted listFiles:', e?.message || e)
  }
  return []
}

function checkPaths(imports) {
  const total = imports.reduce((n, item) => n + (item.enabled ? item.paths?.length || 0 : 0), 0)
  if (total > MAX_CUSTOM_PATHS) throw Error('Too many active custom path rules. Disable a list first.')
}

async function editImports(patch) {
  const {settings, scripts = []} = await local.get(['settings', 'scripts'])
  if (patch.kind === 'script') {
    const next = change(scripts, patch)
    if (patch.action === 'toggle' && patch.enabled && !await scriptsAllowed())
      throw Error('Enable Allow User Scripts in the browser extension details, then reload VeltGuard.')
    await local.set({scripts: next, scriptHosts: next.filter(i => i.enabled).map(i => i.host)})
    return
  }
  if (patch.kind !== 'list') throw Error('Invalid import type.')
  const previous = await importedLists()
  let next, extra = {}
  if (patch.action === 'strict') {
    const source = strictSource(patch.strictId)
    next = previous.filter(i=>i.strictId !== source.id)
    if (patch.enabled) {
      if (source.multi) next = next.filter(i=>!i.strictId || !strictSource(i.strictId).multi)
      if (next.some(i=>i.url===source.url)) throw Error('This URL is already in Custom lists.')
      next = change(next, {action:'add',kind:'list',strictId:source.id,name:'HaGeZi '+source.title,url:source.url,text:patch.text})
      next.at(-1).enabled = true
    }
  } else if (patch.action === 'regional') {
    const source = regionalSource(patch.regionalId)
    next = previous.filter(i=>i.regionalId !== source.id)
    if (patch.enabled) {
      if (next.some(i=>i.url===source.url)) throw Error('This URL is already in Custom lists.')
      next = change(next, {action:'add',kind:'list',regionalId:source.id,name:source.title,url:source.url,text:patch.text})
      next.at(-1).enabled = true
    }
  } else if (patch.action === 'personal') {
    const {personalText=''} = await local.get('personalText')
    if (patch.before !== personalText) throw Error('Filters changed in another tab. Revert to load the latest version.')
    if (typeof patch.text !== 'string' || patch.text.length>200000) throw Error('Limit is 200,000 characters.')
    next = previous.filter(i=>i.id!=='personal')
    if (patch.text.trim()) {
      const parsed = parseList(patch.text)
      const used = next.reduce((n,i)=>n+(i.enabled ? i.paths?.length || 0 : 0),0)
      if (used+parsed.paths.length>MAX_CUSTOM_PATHS) throw Error('Path rule limit reached. Disable a list or reduce path rules.')
      next.push({id:'personal',kind:'list',enabled:true,name:'My filters',...parsed})
    }
    extra = {personalText:patch.text}
  } else {
    if (patch.id==='personal') throw Error('Edit this list in Advanced.')
    next = change(previous, patch)
  }
  checkPaths(next)
  const listFiles = await encode(next)
  const listCosmetics = mergeListCosmetics(next)
  const listProcedural = mergeListProcedural(next)
  const listScriptlets = mergeListScriptlets(next)
  await install(settings || defaults, undefined, next)
  try {
    await local.set({
      ...extra, listFiles, listCosmetics, listProcedural, listScriptlets,
      listInfo: next.map(({domains, third, allow, paths, cosmetics, procedural, scriptlets, ...info}) => info)
    })
  } catch (error) {
    await install(settings || defaults, undefined, previous)
    throw error
  }
}

async function applyWebRtcPolicy(settings) {
  // Release our overrides on pause so the browser's own preferences win.
  async function override(control, active, value) {
    if (!control) return
    await (active ? control.set({value}) : control.clear({})).catch(()=>{})
  }
  await override(chrome.privacy?.network?.webRTCIPHandlingPolicy,
    settings.enabled && settings.webrtc !== false, 'disable_non_proxied_udp')
  const blockBeacons = Boolean(settings.enabled && settings.trackers && settings.beacons !== false)
  await override(chrome.privacy?.websites?.hyperlinkAuditingEnabled, blockBeacons, false)
  const blockSandbox = Boolean(settings.enabled && settings.privacySandbox !== false)
  for (const key of ['topicsEnabled', 'fledgeEnabled', 'adMeasurementEnabled']) {
    await override(chrome.privacy?.websites?.[key], blockSandbox, false)
  }
}

async function commit(settings, lists, replace = false, tempHosts, imports, packaged = false) {
  const changes = {settings}
  if (replace) {
    Object.assign(changes, await packSnapshot(lists, settings, packaged))
  } else {
    const {settings: previous} = await local.get('settings')
    if (previous?.annoyances !== settings.annoyances ||
        !sameStringSet(previous?.disabledFilters, settings.disabledFilters)) {
      lists ??= await currentLists(Boolean(settings.disabledFilters?.length))
      Object.assign(changes, cosmeticBuckets(lists, settings))
    }
  }
  await install(settings, lists, imports, tempHosts)
  try {
    await local.set(changes)
    if (replace) listsCache = new WeakRef(lists)
  } catch (error) {
    const {settings: previous} = await local.get('settings')
    await install(previous || defaults)
    throw error
  }
  await applyWebRtcPolicy(settings)
  await restrictHistory(settings.logMode)
  cachedSettings = settings
  await syncFastCfg()
  await restoreBadges(settings, tempHosts)
}

const FAST_CFG_KEYS = ['settings', 'tempAllow', 'cosmeticRules', 'listCosmetics', 'listProcedural', 'listScriptlets', 'scriptHosts']
async function syncFastCfg() {
  try {
    const d = await local.get(FAST_CFG_KEYS)
    const s = d.settings || defaults
    const fastCfg = {
      s: {
        enabled: s.enabled, ads: s.ads, cosmetic: s.cosmetic, annoyances: s.annoyances,
        interstitials: s.interstitials, popups: s.popups, strictPopups: s.strictPopups,
        gpc: s.gpc, antiAdblock: s.antiAdblock, fingerprint: s.fingerprint,
        unwrapLinks: s.unwrapLinks, autoRejectCookies: s.autoRejectCookies,
        allowlist: s.allowlist || []
      },
      t: Array.isArray(d.tempAllow) ? d.tempAllow : [],
      f: {
        cos: Boolean(d.cosmeticRules && Object.keys(d.cosmeticRules).length),
        lcos: Boolean(d.listCosmetics && Object.keys(d.listCosmetics).length),
        proc: Boolean(d.listProcedural && Object.keys(d.listProcedural).length),
        scr: Boolean(d.listScriptlets && Object.keys(d.listScriptlets).length),
        sh: Boolean(Array.isArray(d.scriptHosts) && d.scriptHosts.length)
      }
    }
    await local.set({fastCfg})
  } catch {}
}
chrome.storage.local.onChanged.addListener(changes => {
  if (FAST_CFG_KEYS.some(k => k in changes)) syncFastCfg()
})

let cachedSettings
let cachedTempHosts
let cachedGreyIcon
function greyIconData() {
  if (cachedGreyIcon) return cachedGreyIcon
  const out = {}
  for (const size of [16, 32]) {
    const ctx = new OffscreenCanvas(size, size).getContext('2d')
    const s = size / 64
    ctx.scale(s, s)
    // Exact Veyl faceted V-shield geometry from ui/logo.svg in monochrome slate grey.
    ctx.fillStyle = '#6b7280'
    ctx.fill(new Path2D('M5 12 32 2l27 10-7 9-20-8-13 5 13 22-6 10C14 40 6 28 5 12Z'))
    ctx.fillStyle = '#9ca3af'
    ctx.fill(new Path2D('m23 22 9-4 9 4-9 13Zm5 32L49 22l10-4c-1 18-11 34-27 44Z'))
    out[size] = ctx.getImageData(0, 0, size, size)
  }
  return (cachedGreyIcon = out)
}

function isHostPaused(host, settings, tempHosts = []) {
  if (!host) return false
  if (exception(host, settings)) return true
  return tempHosts.some(e => host === e || host.endsWith('.' + e))
}

async function syncTabIcon(tabId, host, settings, tempHosts = [], tabCounts) {
  if (!Number.isInteger(tabId) || picking(tabId)) return
  const paused = !settings.enabled || isHostPaused(host, settings, tempHosts)
  const opts = paused ? {tabId, imageData: greyIconData()} : {tabId, path: chrome.runtime.getManifest().icons}
  await chrome.action.setIcon(opts).catch(() => {})
  if (paused) {
    await chrome.action.setBadgeText({tabId, text: ''}).catch(() => {})
  } else if (tabCounts) {
    const count = tabCounts[tabId]
    const text = showBadge(settings) && count ? formatBadge(count) : ''
    await chrome.action.setBadgeText({tabId, text}).catch(() => {})
  }
}

async function syncActionIcons(settings, tempHosts) {
  const hosts = tempHosts ?? (await readTempAllow()).active.map(e => e.host)
  cachedTempHosts = hosts
  const {tabCounts = {}} = await session.get('tabCounts')
  const defaultOpts = settings.enabled
    ? {path: chrome.runtime.getManifest().icons}
    : {imageData: greyIconData()}
  await chrome.action.setIcon(defaultOpts).catch(() => {})
  const openTabs = await chrome.tabs.query({}).catch(() => [])
  await Promise.all(openTabs.map(tab => {
    if (!Number.isInteger(tab.id) || picking(tab.id)) return
    const host = webHost(tab.url) || tabHosts.get(tab.id) || ''
    return syncTabIcon(tab.id, host, settings, hosts, tabCounts)
  }))
}

function showBadge(settings) {
  return settings?.enabled && settings.badgeMode !== 'off'
}

async function restoreBadges(settings, tempHosts) {
  await chrome.action.setBadgeBackgroundColor({color: settings.enabled ? '#0e4f48' : '#475569'})
  await chrome.action.setBadgeTextColor?.({color: '#f0fdfa'}).catch(() => {})
  if (!dnr.onRuleMatchedDebug && dnr.setExtensionActionOptions) {
    await dnr.setExtensionActionOptions({displayActionCountAsBadgeText: showBadge(settings)}).catch(() => {})
  }
  await chrome.action.setBadgeText({text: ''})
  const {tabCounts = {}} = await session.get('tabCounts')
  await updateBadges(tabCounts, showBadge(settings))
  await syncActionIcons(settings, tempHosts)
}

function formatBadge(count) {
  if (count >= 1_000_000) return '1M'
  if (count >= 100_000) return '99k'
  if (count >= 1000) return Math.floor(count / 1000) + 'k'
  return String(count)
}

async function updateBadges(tabCounts, enabled, ids = Object.keys(tabCounts)) {
  await Promise.all(ids.map(async id => {
    const count = tabCounts[id]
    // Null restores the global badge on pause or reset.
    const text = enabled && count ? formatBadge(count) : null
    try {
      await chrome.action.setBadgeText({tabId: Number(id), text})
    } catch (error) {
      // The tab may have closed while its counts were being saved.
      if (!error?.message?.includes('No tab with id')) console.warn(error?.message || error)
    }
  }))
}

// A cold worker can receive matches before initialization. Flush always checks
// persisted privacy settings before writing any details.
let captureMode
const logKey = id => 'requests:' + id
const logKeys = async () => (await session.getKeys()).filter(key => key.startsWith('requests:'))

async function clearHistory() {
  await session.remove(['globalLog','tabLogs',...await logKeys()])
}

async function restrictHistory(mode) {
  if (captureMode === mode) return
  if (mode === 'counts') {
    globalLogBatch = []
    tabLogsBatch = {}
    await clearHistory()
  } else if (mode === 'domains') {
    const {globalLog = []} = await session.get('globalLog')
    if (globalLog.some(item => item.url)) await session.set({globalLog:globalLog.map(({url,...item})=>item)})
    for (const entry of globalLogBatch) delete entry.url
  }
  captureMode = mode
}

async function pruneDeadTabSession() {
  const openIds = new Set((await chrome.tabs.query({})).map(t => String(t.id)))
  const {tabCounts = {}, tabLogs, siteCounts = {}} = await session.get(['tabCounts','tabLogs','siteCounts'])
  const stale = (await logKeys()).filter(key => !openIds.has(key.slice('requests:'.length)))
  const changes = {}
  for (const id of Object.keys(tabCounts)) {
    if (!openIds.has(id)) { delete tabCounts[id]; changes.tabCounts = tabCounts }
  }
  for (const id of Object.keys(siteCounts)) {
    if (!openIds.has(id)) { delete siteCounts[id]; changes.siteCounts = siteCounts }
  }
  // Migrate older shared logs only once, without touching unrelated tabs again.
  if (tabLogs) {
    for (const [id,entries] of Object.entries(tabLogs)) {
      if (openIds.has(id) && Array.isArray(entries)) changes[logKey(id)] = entries.slice(0,50)
    }
    stale.push('tabLogs')
  }
  if (Object.keys(changes).length) await session.set(changes)
  if (stale.length) await session.remove(stale)
}

// Chrome clears tab-specific action state when the main document changes.
// Keep just the current hostname per open tab. Never retain a list of visited sites.
const tabHosts = new Map()
function webHost(url) {
  try { return isWebUrl(url) ? new URL(url).hostname.toLowerCase().replace(/\.$/,'') : '' }
  catch { return '' }
}
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.url !== undefined) {
    const host = webHost(change.url)
    if (tabHosts.get(id) !== host) {
      tabHosts.set(id,host)
      serialize(async()=>{
        const {siteCounts = {}} = await session.get('siteCounts')
        if (siteCounts[id] && siteCounts[id].host !== host) {
          delete siteCounts[id]
          await session.set({siteCounts})
        }
        const s = cachedSettings ?? (await local.get('settings')).settings ?? defaults
        const hosts = cachedTempHosts ?? (await readTempAllow()).active.map(e => e.host)
        await syncTabIcon(id, host, s, hosts)
      })
    }
  }
  if (change.status !== 'complete') return
  serialize(async () => {
    const s = cachedSettings ?? (await local.get('settings')).settings ?? defaults
    const host = webHost(tab?.url) || tabHosts.get(id) || ''
    const hosts = cachedTempHosts ?? (await readTempAllow()).active.map(e => e.host)
    const {tabCounts = {}} = await session.get('tabCounts')
    await syncTabIcon(id, host, s, hosts, tabCounts)
  })
})

async function initializeUnlocked() {
  const {settings, filters, snapshot, sourceSnapshot} = await local.get(['settings', 'filters', 'snapshot', 'sourceSnapshot'])
  const seed = await bundled(Boolean(settings?.disabledFilters?.length))
  let lists = seed
  if (filters?.scams && filters.updated >= seed.updated && snapshot) {
    try {
      const cached = await unpackSnapshot(snapshot, sourceSnapshot, true)
      const seedSources = Object.keys(seed.bySource || seed.counts || {})
      const cachedSources = Object.keys(cached?.bySource || {})
      const hasMatchingSources = cached?.bySource &&
        cachedSources.length === seedSources.length &&
        seedSources.every(t => Object.hasOwn(cached.bySource, t))
      const hasAnnoyances = !Array.isArray(seed.annoyances) || Array.isArray(cached?.annoyances)
      if (validLists(cached) && cached.cosmeticsBySource && hasMatchingSources && hasAnnoyances) lists = cached
    } catch { lists = seed }
  }
  const {active, expired} = await readTempAllow()
  if (expired) await local.set({tempAllow: active})
  await scheduleTempAlarm(active)
  const mergedSettings = {...defaults, ...(settings && typeof settings === 'object' ? settings : {})}
  // Remove settings from the retired 0.19.0 site console on upgrade.
  delete mergedSettings.siteResources
  delete mergedSettings.pauseMinutes
  await commit(mergedSettings, lists, lists === seed, active.map(e => e.host), undefined, lists === seed)
  await local.remove('lists')
  if (!await chrome.alarms.get(alarm)) await chrome.alarms.create(alarm, {periodInMinutes: 360})
  await pruneDeadTabSession()
  verified = true
}

async function ensureInitializedUnlocked(forceCheck = false) {
  if (verified && !forceCheck) return
  const {settings, filters, listInfo = []} = await local.get(['settings', 'filters', 'listInfo'])
  if (!settings || typeof settings !== 'object' || !filters || typeof filters.ads !== 'number' ||
      Object.hasOwn(settings,'siteResources') || Object.hasOwn(settings,'pauseMinutes')) {
    await initializeUnlocked()
    return
  }
  const missingKeys = Object.keys(defaults).some(k => !Object.hasOwn(settings, k))
  const effectiveSettings = missingKeys ? {...defaults, ...settings} : settings
  const {active, expired} = await readTempAllow()
  if (expired) await local.set({tempAllow: active})
  if (expired || (active.length && !await chrome.alarms.get(tempAlarm))) {
    await scheduleTempAlarm(active)
  }
  const existing = await dnr.getDynamicRules()
  rememberIds(existing)
  const hasEnabledImports = Array.isArray(listInfo) && listInfo.some(i => i?.kind === 'list' && i.enabled)
  const activeHosts = active.map(e => e.host)
  const expectsStrict = effectiveSettings.enabled && Array.isArray(listInfo) && listInfo.some(i=>i?.enabled && i.strictId)
  if (missingKeys || expired || expectsStrict !== installedIds.has(47) ||
      dnrNeedsRepair(existing, effectiveSettings, activeHosts, hasEnabledImports)) {
    await commit(effectiveSettings, undefined, false, activeHosts)
  } else {
    await restrictHistory(effectiveSettings.logMode)
    await applyWebRtcPolicy(effectiveSettings)
    if (!verified) await restoreBadges(effectiveSettings)
  }
  if (!await chrome.alarms.get(alarm)) await chrome.alarms.create(alarm, {periodInMinutes: 360})
  if (!verified) await pruneDeadTabSession()
  verified = true
}

function ensureInitialized(forceCheck = false) {
  if (verified && !forceCheck) return pending
  return serialize(() => ensureInitializedUnlocked(forceCheck))
}

chrome.runtime.onInstalled.addListener(() => serialize(initializeUnlocked))
// Installed dynamic rules survive restarts. Verify them before rebuilding.
chrome.runtime.onStartup.addListener(() => ensureInitialized(true).then(check))

async function fetchSubscriptionUpdates() {
  const current = await importedLists()
  const subs = current.filter(i => i.url && i.enabled)
  if (!subs.length) return []
  const updates = []
  for (const sub of subs) {
    try {
      const text = await fetchList(sub.url, (sub.strictId ? 12 : 8) * 1024 * 1024, sub.name)
      updates.push({id: sub.id, text, error: ''})
    } catch (error) {
      updates.push({id: sub.id, text: null, error: error?.message || 'Update failed.'})
    }
  }
  return updates
}

async function applySubscriptionUpdates(updates) {
  if (!updates.length) return undefined
  let updated = await importedLists()
  let changed = false
  for (const u of updates) {
    if (!updated.some(i => i.id === u.id)) continue
    if (u.text !== null) {
      try {
        const candidate = change(updated, {action: 'refresh', id: u.id, text: u.text})
        checkPaths(candidate)
        updated = candidate
        changed = true
      } catch (error) {
        updated = updated.map(i => i.id === u.id ? {...i, error: error?.message || 'Invalid list.'} : i)
        changed = true
      }
    } else {
      updated = updated.map(i => i.id === u.id ? {...i, error: u.error} : i)
      changed = true
    }
  }
  if (!changed) return undefined
  const listFiles = await encode(updated)
  const listCosmetics = mergeListCosmetics(updated)
  const listProcedural = mergeListProcedural(updated)
  const listScriptlets = mergeListScriptlets(updated)
  await local.set({
    listFiles, listCosmetics, listProcedural, listScriptlets,
    listInfo: updated.map(({domains, third, allow, paths, cosmetics, procedural, scriptlets, ...info}) => info)
  })
  return updated
}

let refreshing
function refresh(auto = false) {
  if (!refreshing) refreshing = (async () => {
    const [lists, subUpdates] = await Promise.all([
      download(),
      fetchSubscriptionUpdates().catch(() => [])
    ])
    await serialize(async () => {
      await ensureInitializedUnlocked()
      const {settings} = await local.get('settings')
      if (!auto || settings?.autoUpdate) {
        const nextImports = await applySubscriptionUpdates(subUpdates).catch(() => undefined)
        await commit(settings || defaults, lists, true, undefined, nextImports)
      }
    })
  })().catch(async error => {
    await serialize(async () => {
      const {filters} = await local.get('filters')
      if (filters) await local.set({filters: {...filters, error: error?.message || String(error)}})
    })
    throw error
  }).finally(() => { refreshing = null })
  return refreshing
}

async function check() {
  await ensureInitialized()
  const {settings, filters} = await local.get(['settings', 'filters'])
  if (settings?.autoUpdate && filters && Date.now() - filters.updated >= (settings.updateHours ?? 24) * hour)
    await refresh(true).catch(() => {})
}

chrome.alarms.onAlarm.addListener(a => {
  if (a.name === alarm) {
    check().catch(() => {})
  } else if (a.name === tempAlarm) {
    serialize(async () => {
      await ensureInitializedUnlocked()
      const {active, expired} = await readTempAllow()
      if (expired) await local.set({tempAllow: active})
      await scheduleTempAlarm(active)
      const {settings} = await local.get('settings')
      const hosts = active.map(e => e.host)
      await install(settings || defaults, undefined, undefined, hosts)
      await syncActionIcons(settings || defaults, hosts)
    })
  }
})

let days = {}, tabs = {}, siteBatch = {}, tabLogsBatch = {}, globalLogBatch = [], timer

function hasPendingBatch() {
  return Object.keys(days).length > 0 || Object.keys(tabs).length > 0 ||
    Object.keys(tabLogsBatch).length > 0 || globalLogBatch.length > 0
}

function record(category, id, host = '', url = '', ruleId = 0, site = '', resourceType = '') {
  const now = Date.now()
  const day = days[dateKey(new Date())] ??= zero()
  day[category]++
  if (id >= 0) {
    tabs[id] = (tabs[id] || 0) + 1
    const origin = site || tabHosts.get(id) || ''
    const byHost = siteBatch[id] ??= new Map()
    byHost.set(origin,(byHost.get(origin) || 0)+1)
    if (host && captureMode !== 'counts') {
      const entries = tabLogsBatch[id] ??= []
      if (entries.length >= 100) entries.splice(0,50)
      entries.push({host, category, time: now, site, resourceType})
    }
  }
  if ((host || url) && captureMode !== 'counts') {
    if (globalLogBatch.length >= 400) globalLogBatch.splice(0,200)
    const entry = {time:now, tabId:id, host, category, ruleId, site, resourceType}
    if (captureMode !== 'domains') entry.url = url || host
    globalLogBatch.push(entry)
  }
  timer ??= setTimeout(flush, FLUSH_DELAY)
}

function flush() {
  if (timer !== undefined) {
    clearTimeout(timer)
    timer = undefined
  }
  if (!hasPendingBatch()) return Promise.resolve()
  const increments = days, counts = tabs, sites = siteBatch, logs = tabLogsBatch, globalEntries = globalLogBatch
  days = {}
  tabs = {}
  siteBatch = {}
  tabLogsBatch = {}
  globalLogBatch = []
  return serialize(async () => {
    const {stats, settings} = await local.get(['stats', 'settings'])
    // Only fetch logs for tabs touched in this batch.
    captureMode ??= settings?.logMode
    const keep = settings?.logMode !== 'counts'
    const keys = ['tabCounts','siteCounts']
    if (keep && globalEntries.length) keys.push('globalLog')
    if (keep) keys.push(...Object.keys(logs).map(logKey))
    const stored = await session.get(keys)
    const tabCounts = stored.tabCounts || {}
    const siteCounts = stored.siteCounts || {}
    for (const [id,byHost] of Object.entries(sites)) {
      const tab = Number(id)
      if (!tabHosts.has(tab)) {
        const current = await chrome.tabs.get(tab).catch(()=>null)
        if (!current) continue
        if (!tabHosts.has(tab)) tabHosts.set(tab,webHost(current.url))
      }
      const host = tabHosts.get(tab)
      if (!host) continue
      const previous = siteCounts[id]?.host === host ? siteCounts[id].count : 0
      siteCounts[id] = {host,count:previous+(byHost.get(host)||0)+(byHost.get('')||0)}
    }
    const changes = {tabCounts,siteCounts}
    for (const [id, n] of Object.entries(counts)) tabCounts[id] = (tabCounts[id] || 0) + n
    if (keep) {
      for (const [id, entries] of Object.entries(logs)) {
        const key = logKey(id)
        changes[key] = entries.reverse().concat(stored[key] || []).slice(0,50)
      }
      if (globalEntries.length) {
        const latest = globalEntries.reverse().slice(0,200)
        if (settings?.logMode === 'domains') for (const entry of latest) delete entry.url
        changes.globalLog = latest.concat(stored.globalLog || []).slice(0,200)
      }
    }
    await session.set(changes)
    await local.set({stats: merge(safeStats(stats), increments)})
    if (showBadge(settings)) await updateBadges(tabCounts, true, Object.keys(counts))
  })
}

chrome.runtime.onSuspend?.addListener(() => { flush() })

dnr.onRuleMatchedDebug?.addListener(({rule, request}) => {
  const category = categories[rule.ruleId]
  if (!category) return
  let host = ''
  if (captureMode !== 'counts') {
    try { host = new URL(request.url).hostname } catch {}
  }
  // An iframe's initiator may differ from the top site. Leave it unassigned.
  let site = ''
  if (request.frameId === 0 && request.type !== 'main_frame' && isWebUrl(request.initiator)) {
    try { site = new URL(request.initiator).hostname } catch {}
  }
  record(category, request.tabId, host, request.url, rule.ruleId, site, request.type)
})

chrome.tabs.onRemoved.addListener(id => {
  tabHosts.delete(id)
  delete siteBatch[id]
  delete tabs[id]
  delete tabLogsBatch[id]
  serialize(async () => {
    const {tabCounts = {},siteCounts = {}} = await session.get(['tabCounts','siteCounts'])
    if (id in tabCounts || id in siteCounts) {
      delete tabCounts[id]
      delete siteCounts[id]
      await session.set({tabCounts,siteCounts})
      await session.remove(logKey(id))
    }
  })
})

async function buildHealth(settings, filters, listInfo) {
  const counts = filters?.counts || {}
  const titles = Object.keys(counts)
  const disabled = new Set(settings?.disabledFilters || [])
  const optionalLists = (Array.isArray(listInfo) ? listInfo : []).filter(i => (i?.strictId || i?.regionalId) && i.enabled)
  const activeLists = titles.filter(t => !disabled.has(t)).length
  const customLists = Array.isArray(listInfo) ? listInfo.filter(i => i?.kind === 'list' && i.enabled && !i.strictId && !i.regionalId).length : 0
  const totalDomains = (filters?.ads || 0) + (filters?.trackers || 0) + (filters?.extended || 0) +
    (filters?.scams || 0) + (filters?.annoyances || 0)
  const storageBytes = await local.getBytesInUse(null).catch(() => 0)
  const lastUpdated = filters?.updated || 0
  const lastRefreshError = filters?.error || ''
  const lastRefreshStatus = lastRefreshError ? 'error' : (lastUpdated ? 'ok' : 'bundled')
  return {
    dnrRules: installedIds.size,
    activeLists,
    optionalLists: optionalLists.length,
    totalLists: titles.length,
    customLists,
    totalDomains,
    storageBytes,
    lastUpdated,
    lastRefreshStatus,
    lastRefreshError
  }
}

async function handle({type, patch, popup, tabId, host, minutes, selector, data, site, target, mode}) {
  if (type === 'imports') {
    if (patch) {
      let preparedPatch = patch
      if (patch.action==='strict') {
        if (patch.kind!=='list' || typeof patch.enabled!=='boolean') throw Error('Invalid list selection.')
        const source = strictSource(patch.strictId)
        const text = patch.enabled ? await fetchList(source.url, 12*1024*1024, source.title) : ''
        preparedPatch = {kind:'list', action:'strict', strictId:source.id, enabled:patch.enabled, text}
      } else if (patch.action==='regional') {
        if (patch.kind!=='list' || typeof patch.enabled!=='boolean') throw Error('Invalid list selection.')
        const source = regionalSource(patch.regionalId)
        const text = patch.enabled ? await fetchList(source.url, 8*1024*1024, source.title) : ''
        preparedPatch = {kind:'list', action:'regional', regionalId:source.id, enabled:patch.enabled, text}
      } else if (patch.strictId || patch.regionalId) throw Error('Invalid optional list action.')
      if (patch.kind === 'list' && patch.action === 'subscribe') {
        const parsed = new URL(patch.url)
        if (parsed.protocol !== 'https:') throw Error('Use an HTTPS URL.')
        const text = await fetchList(parsed.href, 8 * 1024 * 1024, 'Filter list')
        const titleLine = text.replace(/^\uFEFF/, '').slice(0, 1024).split(/\r?\n|\r/).find(l => l.startsWith('! Title: '))
        const name = (titleLine ? titleLine.slice(9).trim() : parsed.hostname + parsed.pathname.split('/').pop()).slice(0, 200) || parsed.hostname
        preparedPatch = {action: 'add', kind: 'list', name, text, url: parsed.href}
      }
      await serialize(async () => {
        await ensureInitializedUnlocked()
        await editImports(preparedPatch)
      })
    } else {
      await ensureInitialized()
    }
    const {listInfo = [], scripts = []} = await local.get(['listInfo', 'scripts'])
    return {items: [...listInfo.filter(i=>i.id!=='personal'), ...scripts.map(({code, ...info}) => info)], allowed: await scriptsAllowed()}
  }
  if (type === 'health') {
    await ensureInitialized(true)
    const {settings, filters, listInfo = []} = await local.get(['settings', 'filters', 'listInfo'])
    const health = await buildHealth(settings || defaults, filters, listInfo)
    return {ok: true, health}
  }
  if (type === 'securityCheck') {
    await ensureInitialized(true)
    const {settings, filters} = await local.get(['settings', 'filters'])
    const s = {...defaults, ...(settings || {})}
    const ruleIds = installedIds
    let webrtcPolicy = 'unknown'
    try {
      const res = await chrome.privacy?.network?.webRTCIPHandlingPolicy?.get({})
      if (res?.value) webrtcPolicy = res.value
    } catch {}
    let sandboxDisabled = Boolean(s.enabled && s.privacySandbox !== false)
    try {
      const topics = await chrome.privacy?.websites?.topicsEnabled?.get({})
      if (typeof topics?.value === 'boolean') sandboxDisabled = !topics.value
    } catch {}
    const totalSecurityDomains = (filters?.scams || 0) + (filters?.trackers || 0)
    return {
      ok: true,
      checks: {
        dnrActive: Boolean(s.enabled && ruleIds.size > 0),
        scamShield: Boolean(s.enabled && s.scams && ruleIds.has(9)),
        httpsUpgrade: Boolean(s.enabled && s.httpsUpgrade && ruleIds.has(26)),
        webrtcPolicy,
        privacySandbox: sandboxDisabled,
        gpc: Boolean(s.enabled && s.gpc && ruleIds.has(18)),
        refererTrim: Boolean(s.enabled && s.trackers && s.trimReferer && ruleIds.has(19)),
        fingerprint: Boolean(s.enabled && s.fingerprint !== false),
        beacons: Boolean(s.enabled && s.trackers && s.beacons && ruleIds.has(14)),
        antiAdblock: Boolean(s.enabled && s.ads && s.antiAdblock && (ruleIds.has(16) || ruleIds.has(17))),
        totalSecurityDomains
      }
    }
  }
  if (type === 'state') {
    await ensureInitialized()
    if (hasPendingBatch()) await flush()
    const keys = popup ? ['settings','filters','stats'] : ['settings','filters','stats','cosmeticRules','listInfo']
    let {settings, filters, stats, cosmeticRules = {}, listInfo = []} =
      await local.get(keys)
    if (!settings || !filters) {
      await ensureInitialized(true)
      ;({settings, filters, stats, cosmeticRules = {}, listInfo = []} =
        await local.get(keys))
    }
    let {active: activeTemp, expired} = await readTempAllow()
    if (expired) {
      activeTemp = await serialize(async () => {
        const latest = await readTempAllow()
        if (latest.expired) {
          await local.set({tempAllow: latest.active})
          await scheduleTempAlarm(latest.active)
          const {settings: currentSettings} = await local.get('settings')
          await install(currentSettings || defaults, undefined, undefined, latest.active.map(e => e.host))
        }
        return latest.active
      })
    }
    const tabState = Number.isInteger(tabId)
      ? await session.get(popup ? ['siteCounts'] : ['siteCounts','tabCounts',logKey(tabId)]) : {}
    let currentHost = ''
    if (Number.isInteger(tabId)) {
      const reply = await chrome.tabs.sendMessage(tabId, {type: 'hostname'}, {frameId: 0}).catch(() => '')
      if (typeof reply === 'string' && reply) currentHost = reply
      if (!currentHost) {
        const tab = await chrome.tabs.get(tabId).catch(() => null)
        if (tab && isWebUrl(tab.url)) {
          try { currentHost = normalize(new URL(tab.url).hostname) } catch {}
        }
      }
    }
    const tempEntry = currentHost ? activeTemp.find(e => currentHost === e.host || currentHost.endsWith('.' + e.host)) : null
    const health = popup ? undefined : await buildHealth(settings, filters, listInfo)
    return {
      settings, picking:picking(tabId), filters: popup ? undefined : filters, stats: safeStats(stats), cosmeticRules, host: currentHost,
      allowedBy: exception(currentHost, settings),
      tempUntil: tempEntry?.until || 0, tempHost: tempEntry?.host || '',
      siteCount: tabState.siteCounts?.[tabId]?.host === currentHost ? tabState.siteCounts[tabId].count : 0,
      tabCount: tabState.tabCounts?.[tabId] || 0, tabLog: tabState[logKey(tabId)] || [],
      health
    }
  }
  if (type === 'siteRule') {
    const pair = normalize(site) + '>' + normalize(target) + ':'
    if (!['block','allow','inherit'].includes(mode)) throw Error('Invalid site action.')
    await serialize(async () => {
      await ensureInitializedUnlocked()
      const {settings} = await local.get('settings')
      const siteRules = settings.siteRules.filter(rule => !rule.startsWith(pair))
      if (mode !== 'inherit') siteRules.push(pair + mode)
      await saveSiteRules(settings, applyPatch(settings, {siteRules}))
    })
  }
  else if (type === 'set') {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('Invalid setting.')
    await serialize(async () => {
      await ensureInitializedUnlocked()
      const {settings} = await local.get('settings')
      const next = applyPatch(settings || defaults, patch)
      if (Object.keys(patch).some(k => !NON_DNR_KEYS.has(k) || k === 'httpsUpgrade' || k === 'blockAbTests' || k === 'webrtc' || k === 'privacySandbox'))
        await commit(next)
      else {
        await local.set({settings: next})
        if (next.logMode !== settings.logMode) await restrictHistory(next.logMode)
        if (next.badgeMode !== settings.badgeMode) await restoreBadges(next)
      }
    })
  }
  else if (type === 'tempPause') await serialize(async () => {
    await ensureInitializedUnlocked()
    const target = normalize(host)
    const duration = Math.min(Math.max(Number(minutes) || defaults.pauseDuration, 1), 1440) * 60000
    const {active} = await readTempAllow()
    const nextActive = active.filter(e => e.host !== target)
    nextActive.push({host: target, until: Date.now() + duration})
    await local.set({tempAllow: nextActive})
    await scheduleTempAlarm(nextActive)
    const {settings} = await local.get('settings')
    const hosts = nextActive.map(e => e.host)
    await install(settings || defaults, undefined, undefined, hosts)
    await syncActionIcons(settings || defaults, hosts)
  })
  else if (type === 'tempResume') await serialize(async () => {
    await ensureInitializedUnlocked()
    const target = normalize(host)
    const {active} = await readTempAllow()
    const nextActive = active.filter(e => e.host !== target)
    await local.set({tempAllow: nextActive})
    await scheduleTempAlarm(nextActive)
    const {settings} = await local.get('settings')
    const hosts = nextActive.map(e => e.host)
    await install(settings || defaults, undefined, undefined, hosts)
    await syncActionIcons(settings || defaults, hosts)
  })
  else if (type === 'resetPicked') await serialize(async () => {
    await ensureInitializedUnlocked()
    await local.set({cosmeticRules:{}})
  })
  else if (type === 'removeCosmetic') await serialize(async () => {
    await ensureInitializedUnlocked()
    const target = normalize(host)
    const {cosmeticRules = {}} = await local.get('cosmeticRules')
    if (cosmeticRules[target]) {
      cosmeticRules[target] = cosmeticRules[target].filter(s => s !== selector)
      if (!cosmeticRules[target].length) delete cosmeticRules[target]
      await local.set({cosmeticRules})
    }
  })
  else if (type === 'startPicker') {
    if (!Number.isInteger(tabId)) throw Error('Open a website to pick an element.')
    const tab = await chrome.tabs.get(tabId).catch(() => null)
    if (!tab || (tab.url !== undefined && !isWebUrl(tab.url)))
      throw Error('Element picker is unavailable on this page.')
    try {
      await chrome.scripting.executeScript({target: {tabId}, files: ['content/picker.js']})
    } catch {
      throw Error('Element picker is unavailable on this page.')
    }
  }
  else if (type === 'export') {
    await ensureInitialized()
    const {settings, cosmeticRules = {}, listInfo = []} = await local.get(['settings', 'cosmeticRules', 'listInfo'])
    const subscriptions = (Array.isArray(listInfo) ? listInfo : [])
      .filter(i => i && i.kind === 'list' && typeof i.url === 'string' && /^https:\/\//i.test(i.url))
      .map(({url, name, enabled, strictId, regionalId}) => ({url, name: String(name || ''), enabled: Boolean(enabled), ...(strictId ? {strictId} : {}), ...(regionalId ? {regionalId} : {})}))
    return {
      ok: true,
      backup: {
        version: 2,
        exported: Date.now(),
        settings: {...defaults, ...(settings || {})},
        cosmeticRules,
        subscriptions
      }
    }
  }
  else if (type === 'importBackup') {
    if (!data || typeof data !== 'object' || !data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings))
      throw Error('Invalid backup file.')
    const filteredSettings = {}
    for (const [k, v] of Object.entries(data.settings)) {
      if (Object.hasOwn(defaults, k)) filteredSettings[k] = v
    }
    const next = applyPatch(defaults, filteredSettings)
    const nextCosmetics = {}
    if (data.cosmeticRules && typeof data.cosmeticRules === 'object' && !Array.isArray(data.cosmeticRules)) {
      let total = 0
      for (const [h, list] of Object.entries(data.cosmeticRules)) {
        if (!Array.isArray(list)) continue
        let norm
        try { norm = normalize(h) } catch { continue }
        const valid = [...new Set(list.filter(validSelector).map(s => s.trim()))].slice(0, 200)
        if (valid.length && total + valid.length <= 2000) {
          nextCosmetics[norm] = valid
          total += valid.length
        }
      }
    }
    const subSpecs = []
    const seenUrls = new Set()
    if (Array.isArray(data.subscriptions)) {
      for (const entry of data.subscriptions.slice(0, 50)) {
        if (!entry || typeof entry !== 'object' || typeof entry.url !== 'string') continue
        let parsed
        try { parsed = new URL(entry.url.trim()) } catch { continue }
        if (parsed.protocol !== 'https:' || seenUrls.has(parsed.href)) continue
        seenUrls.add(parsed.href)
        const fallbackName = (typeof entry.name === 'string' && entry.name.trim())
          ? entry.name.trim().slice(0, 200)
          : (parsed.hostname + (parsed.pathname.split('/').pop() || '')).slice(0, 200) || parsed.hostname
        const strictId = entry.strictId
        const regionalId = entry.regionalId
        if (strictId && strictSource(strictId).url !== parsed.href) throw Error('Invalid optional list address.')
        if (regionalId && regionalSource(regionalId).url !== parsed.href) throw Error('Invalid regional list address.')
        subSpecs.push({url: parsed.href, name: fallbackName, enabled: Boolean(entry.enabled), strictId, regionalId})
      }
    }
    await ensureInitialized()
    const existingImports = subSpecs.length ? await importedLists() : []
    const existingByUrl = new Map(existingImports.filter(i => i.url).map(i => [i.url, i]))
    const fetchedSubs = []
    for (const spec of subSpecs) {
      if (existingByUrl.has(spec.url)) {
        fetchedSubs.push({...spec, existing: true})
        continue
      }
      try {
        const text = await fetchList(spec.url, (spec.strictId ? 12 : 8) * 1024 * 1024, spec.name)
        const titleLine = text.replace(/^\uFEFF/, '').slice(0, 1024).split(/\r?\n|\r/).find(l => l.startsWith('! Title: '))
        const resolvedName = (spec.name || (titleLine ? titleLine.slice(9).trim() : '') || spec.url).slice(0, 200)
        fetchedSubs.push({...spec, name: resolvedName, text, error: ''})
      } catch (err) {
        fetchedSubs.push({...spec, text: null, error: err?.message || 'Could not fetch subscription.'})
      }
    }
    await serialize(async () => {
      await ensureInitializedUnlocked()
      let nextImports
      let importStorage
      const {settings: previousSettings} = await local.get('settings')
      if (fetchedSubs.length) {
        let updated = await importedLists()
        for (const sub of fetchedSubs) {
          const idx = updated.findIndex(i => i.kind === 'list' && i.url === sub.url)
          if (sub.strictId && idx<0 && sub.text===null) throw Error(sub.error || 'Could not restore optional list.')
          if (idx >= 0) {
            if (sub.strictId && updated[idx].strictId !== sub.strictId) throw Error('This optional list is already a custom subscription.')
            updated = updated.map((item, i) => i === idx ? {...item, name: sub.name || item.name, enabled: sub.enabled} : item)
          } else if (sub.text !== null) {
            try {
              updated = change(updated, {action: 'add', kind: 'list', name: sub.name, text: sub.text, url: sub.url, strictId:sub.strictId, regionalId:sub.regionalId})
              const added = updated[updated.length - 1]
              if (added && sub.enabled) updated = change(updated, {action: 'toggle', kind: 'list', id: added.id, enabled: true})
            } catch (err) {
              if (sub.strictId) throw err
              updated = [...updated, {
                id: crypto.randomUUID(), kind: 'list', name: sub.name, url: sub.url,
                enabled: sub.enabled, domains: [], third: [], allow: [], paths: [], cosmetics: {},
                count: 0, skipped: 0, updated: 0, error: err?.message || 'Could not parse subscription.'
              }]
            }
          } else {
            updated = [...updated, {
              id: crypto.randomUUID(), kind: 'list', name: sub.name, url: sub.url,
              enabled: sub.enabled, domains: [], third: [], allow: [], paths: [], cosmetics: {},
              count: 0, skipped: 0, updated: 0, error: sub.error
            }]
          }
        }
        if (updated.filter(i=>i.enabled && i.strictId && strictSource(i.strictId).multi).length>1)
          throw Error('Choose only one optional Multi list before restoring.')
        checkPaths(updated)
        nextImports = updated
        importStorage = {
          listFiles: await encode(updated),
          listCosmetics: mergeListCosmetics(updated),
          listProcedural: mergeListProcedural(updated),
          listScriptlets: mergeListScriptlets(updated),
          listInfo: updated.map(({domains, third, allow, paths, cosmetics, procedural, scriptlets, ...info}) => info)
        }
      }
      await commit(next, undefined, false, undefined, nextImports)
      try {
        await local.set({cosmeticRules: nextCosmetics, ...(importStorage || {})})
      } catch (error) {
        await commit(previousSettings || defaults)
        throw error
      }
    })
  }
  else if (type === 'logger') {
    await ensureInitialized()
    if (hasPendingBatch()) await flush()
    const {globalLog = []} = await session.get('globalLog')
    return {ok: true, log: Array.isArray(globalLog) ? globalLog : []}
  }
  else if (type === 'clearLog') {
    globalLogBatch = []
    tabLogsBatch = {}
    await serialize(clearHistory)
  }
  else if (type === 'update') {
    await ensureInitialized()
    await refresh()
  }
  else if (type === 'reset') {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    days = {}
    tabs = {}
    siteBatch = {}
    tabLogsBatch = {}
    globalLogBatch = []
    await serialize(async () => {
      const {tabCounts = {}} = await session.get('tabCounts')
      await clearHistory()
      await session.set({tabCounts: {}, siteCounts: {}})
      await local.set({stats: emptyStats()})
      await updateBadges(tabCounts, false)
    })
  } else throw Error('Unknown command.')
  return {ok: true}
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return
  if (!message || typeof message !== 'object') return
  if (message.type === 'runImports') {
    runScripts(sender).then(() => reply(true), () => reply(false))
    return true
  }
  if (message.type === 'addCosmetic' && sender.tab && sender.frameId === 0 && /^https?:\/\//.test(sender.url)) {
    serialize(async () => {
      await ensureInitializedUnlocked()
      const host = normalize(new URL(sender.url).hostname)
      if (!validSelector(message.selector)) throw Error('Invalid selector.')
      const sel = message.selector.trim()
      const {cosmeticRules = {}} = await local.get('cosmeticRules')
      const list = cosmeticRules[host] ??= []
      if (!list.includes(sel)) {
        if (list.length >= 200) throw Error('Element rule limit reached for this site.')
        list.push(sel)
        await local.set({cosmeticRules})
      }
      return {ok: true}
    }).then(reply, e => reply({error: e?.message || String(e)}))
    return true
  }
  if (sender.url?.startsWith(chrome.runtime.getURL('warning.html') + '#') && message.type === 'trust') {
    serialize(async () => {
      await ensureInitializedUnlocked()
      const host = normalize(new URL(sender.url).hash.slice(1))
      const {settings} = await local.get('settings')
      const current = settings || defaults
      const lists = await currentLists(Boolean(current.disabledFilters?.length))
      if (!lists.scams.some(d => host === d || host.endsWith('.' + d))) throw Error('This address is no longer listed.')
      const next = applyPatch(current, {trustedSites: [...current.trustedSites, host]})
      await commit(next, lists)
      return {ok: true}
    }).then(reply, e => reply({error: e?.message || String(e)}))
    return true
  }
  if (sender.tab && (message.type === 'interstitial' ||
      (sender.frameId === 0 && message.type === 'youtubeBlock' && /^https:\/\/(?:(?:www|m)\.)?youtube(?:-nocookie)?\.com\//.test(sender.url)))) {
    let host = ''
    try { host = new URL(sender.url).hostname } catch {}
    record('ads', sender.tab.id, host, sender.url)
    return
  }
  if (message.type === 'twitchBlock' && sender.tab && sender.frameId === 0 &&
      /^https:\/\/(?:www\.|m\.|player\.)?twitch\.tv\//.test(sender.url)) {
    record('ads', sender.tab.id, 'twitch.tv', sender.url)
    return
  }
  if (message.type === 'popup' && sender.tab) {
    let host = ''
    try { host = new URL(sender.url).hostname } catch {}
    record('popups', sender.tab.id, host, sender.url)
    return
  }
  if (!sender.url?.startsWith(chrome.runtime.getURL('ui/'))) return
  handle(message).then(reply, error => reply({error: error?.message || String(error)}))
  return true
})

chrome.commands?.onCommand.addListener(async command => {
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true})
    if (!tab || !Number.isInteger(tab.id)) return
    if (tab.url !== undefined && !isWebUrl(tab.url)) return
    if (command === 'pick-element') {
      await chrome.scripting.executeScript({target: {tabId: tab.id}, files: ['content/picker.js']}).catch(() => {})
    } else if (command === 'toggle-site') {
      let host = ''
      if (isWebUrl(tab.url)) {
        try { host = normalize(new URL(tab.url).hostname) } catch {}
      }
      if (!host) {
        const reply = await chrome.tabs.sendMessage(tab.id, {type: 'hostname'}, {frameId: 0}).catch(() => '')
        if (typeof reply === 'string' && reply) {
          try { host = normalize(reply) } catch {}
        }
      }
      if (!host) return
      await serialize(async () => {
        await ensureInitializedUnlocked()
        const {settings} = await local.get('settings')
        const current = settings || defaults
        const allowedBy = exception(host, current)
        const allowlist = allowedBy ? current.allowlist.filter(d => d !== allowedBy) : [...current.allowlist, host]
        const next = applyPatch(current, {allowlist})
        await commit(next)
      })
    }
  } catch (e) { console.warn(e?.message || e) }
})
