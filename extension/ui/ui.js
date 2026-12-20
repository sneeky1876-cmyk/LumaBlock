import {dateKey, normalize, presets, choices, defaults} from '../core.js'
import {sources} from '../filters.js'

const $ = id => document.getElementById(id)
const popup = document.body.classList.contains('popup')
const send = message => chrome.runtime.sendMessage(message)
const format = value => value.toLocaleString()
const short = new Intl.NumberFormat(undefined, {notation:'compact', maximumFractionDigits:1})
const labels = {ads:'Ads', trackers:'Trackers', popups:'Pop-ups', custom:'Custom', extended:'Extended', scams:'Scams'}
const keys = Object.keys(labels)
const sum = counts => keys.reduce((n,k) => n + (counts[k] || 0), 0)
const filterCategories = {
  ads: {label:'Ads', cls:'ads', order:0},
  trackers: {label:'Trackers', cls:'trackers', order:1},
  extended: {label:'Extended', cls:'extended', order:2},
  popupHosts: {label:'Pop-ups', cls:'popups', order:3},
  scams: {label:'Scams', cls:'scams', order:4},
  annoyances: {label:'Annoyances', cls:'annoyances', order:5},
  unbreak: {label:'Unbreak', cls:'custom', order:6}
}
const sourceCategory = new Map(sources.map(([title, category], idx) => [title, {category, idx}]))
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
}

const icons = {
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  pick:'<path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4"/><circle cx="12" cy="12" r="4"/>',
  sliders:'<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M10 2h4l.7 2.6 2.4 1.4 2.6-.6 2 3.4-1.9 2v2.4l1.9 2-2 3.4-2.6-.6-2.4 1.4L14 22h-4l-.7-2.6L6.9 18l-2.6.6-2-3.4 1.9-2v-2.4l-1.9-2 2-3.4 2.6.6 2.4-1.4z"/>',
  globe:'<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
  home:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  shield:'<path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M8 12l3 3 5-6"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  refresh:'<path d="M20 5v6h-6M20 11a8 8 0 1 0-1 5"/>',
  activity:'<path d="M3 12h4l3-7 4 14 3-7h4"/>'
}
for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML('afterbegin', `<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${icons[el.dataset.icon]}</svg>`)
}

// Contour lines behind the protection control.
for(let i=0;i<30;i++) {
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d',`M -15 ${144+4*i} C 166 ${160-9*i}, 198 ${-147+10*i}, 322 ${13+5*i} S 475 ${180-8*i}, 526 ${8-4*i}`)
  $('waves').append(path)
}
let renderAdvanced
function element(tag, parent, text = '', name = '') {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = name
  parent.append(el)
  return el
}

function chart(stats) {
  const today = new Date()
  const week = Array.from({length:7}, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i - 6)
    const key = dateKey(date)
    return {date, counts: stats.days[key] || {}}
  })
  const max = Math.max(...week.map(d => sum(d.counts)), 1)
  const totals = Object.fromEntries(keys.map(k => [k, week.reduce((n,d) => n + (d.counts[k] || 0),0)]))
  function show(counts, date) {
    $('sum').textContent = format(sum(counts))
    $('period').textContent = date ? 'blocked on ' + date.toLocaleDateString(undefined,{month:'short',day:'numeric'}) : 'blocked in 7 days'
    $('legend').replaceChildren()
    for (const k of keys) {
      const row = element('div', $('legend'), labels[k], k)
      element('b', row, format(counts[k] || 0))
    }
  }
  $('chart').replaceChildren()
  show(totals)
  for (const {date, counts} of week) {
    const col = element('button', $('chart'))
    col.classList.toggle('empty', !sum(counts))
    col.setAttribute('aria-label', date.toDateString() + ', ' + format(sum(counts)) + ' blocked')
    const track = element('span', col)
    for (const k of keys) {
      const part = element('i', track, '', k)
      part.style.height = ((counts[k] || 0) * 100 / max) + '%'
    }
    element('span', col, date.toLocaleDateString('en',{weekday:'short'}))
    col.onmouseenter = col.onfocus = () => show(counts, date)
    col.onmouseleave = col.onblur = () => show(totals)
  }
  $('lifetime').textContent = popup ? short.format(sum(stats.total))+' blocked all time' : format(sum(stats.total))
}

let tabId, state, timer, request = 0, loggerEntries = [], disabledInFlight = 0, localDisabled = null
function renderFilterLists(filters, settings) {
  if (popup || !filters?.counts) return
  const list = $('builtin-filters')
  if (!list) return
  const disabledSet = new Set(localDisabled ?? settings?.disabledFilters ?? [])
  const allEntries = Object.entries(filters.counts)
  const enabledCount = allEntries.filter(([title]) => !disabledSet.has(title)).length
  $('filter-summary').textContent = enabledCount + ' of ' + allEntries.length + ' enabled'
  if ($('enable-all-filters')) $('enable-all-filters').disabled = disabledSet.size === 0

  const query = ($('filter-search')?.value || '').trim().toLowerCase()
  const catFilter = $('filter-category')?.value || 'all'
  const enriched = allEntries.map(([title, count], fallbackIdx) => {
    const info = sourceCategory.get(title)
    const category = info?.category || ''
    const meta = filterCategories[category] || (category ? {label:category[0].toUpperCase() + category.slice(1), cls:'custom', order:99} : null)
    return {title, count, category, meta, order:meta?.order ?? 99, idx:info?.idx ?? (1000 + fallbackIdx)}
  })
  enriched.sort((a, b) => a.order - b.order || a.idx - b.idx)

  const filtered = enriched.filter(item => {
    if (catFilter !== 'all' && item.category !== catFilter) return false
    if (!query) return true
    return item.title.toLowerCase().includes(query) ||
      (item.meta?.label || '').toLowerCase().includes(query)
  })

  list.replaceChildren()
  if (!filtered.length) {
    element('li', list, 'No matching filter lists.', 'muted')
    return
  }
  for (const {title, count, meta} of filtered) {
    const checked = !disabledSet.has(title)
    const li = element('li', list, '', 'row filter-row')
    const info = element('div', li, '', 'grow')
    const titleRow = element('div', info, '', 'filter-title-row')
    element('h3', titleRow, title)
    if (meta) element('span', titleRow, meta.label, 'filter-badge ' + meta.cls)
    element('span', info, format(count) + ' rules', 'muted')
    const sw = element('button', li, '', 'switch')
    sw.setAttribute('role', 'switch')
    sw.setAttribute('aria-label', 'Enable ' + title)
    sw.setAttribute('aria-checked', String(checked))
    sw.onclick = () => {
      if (!state) return
      const next = new Set(localDisabled ?? state.settings.disabledFilters ?? [])
      if (next.has(title)) next.delete(title)
      else next.add(title)
      localDisabled = [...next]
      sw.setAttribute('aria-checked', String(!next.has(title)))
      if ($('enable-all-filters')) $('enable-all-filters').disabled = next.size === 0
      disabledInFlight++
      set({disabledFilters: localDisabled}).finally(() => {
        if (--disabledInFlight === 0) localDisabled = null
      })
    }
  }
}
function renderSecurityOverview(settings, filters) {
  if (popup) return
  const badge = $('security-status')
  const summary = $('security-summary')
  if (!badge || !summary) return
  const active = Boolean(settings.enabled)
  const layers = [
    Boolean(settings.scams),
    Boolean(settings.httpsUpgrade),
    settings.webrtc !== false,
    settings.fingerprint !== false,
    Boolean(settings.gpc || (settings.trackers && settings.trimReferer)),
    Boolean(settings.ads && settings.antiAdblock),
    Boolean(settings.privacySandbox !== false)
  ]
  const enabledCount = active ? layers.filter(Boolean).length : 0
  if ($('kpi-security')) $('kpi-security').textContent = active ? enabledCount + '/' + layers.length : 'Paused'
  badge.textContent = !active ? 'Paused' : enabledCount === layers.length ? 'Protected' : enabledCount + '/' + layers.length + ' active'
  badge.className = 'security-pill ' + (!active ? 'off' : enabledCount === layers.length ? 'pass' : 'warn')
  const totalSec = (filters?.scams || 0) + (filters?.trackers || 0)
  summary.textContent = !active
    ? 'Global protection is paused. Enable protection to activate security shields.'
    : enabledCount + ' of ' + layers.length + ' security layers enabled' +
      (totalSec > 0 ? ' · ' + format(totalSec) + ' scam & tracker domains guarded' : '')
}
function renderSecurityChecks(checks) {
  const container = $('security-checks')
  if (!container || !checks) return
  const webrtcActive = checks.webrtcPolicy === 'disable_non_proxied_udp'
  const privacyBoth = Boolean(checks.gpc && checks.refererTrim)
  const privacyAny = Boolean(checks.gpc || checks.refererTrim)
  const items = [
    {
      name: 'Scam & Malware Shield',
      status: checks.scamShield ? 'pass' : 'off',
      badge: checks.scamShield ? 'Active' : 'Off',
      detail: checks.scamShield
        ? (checks.totalSecurityDomains ? format(checks.totalSecurityDomains) + ' scam & tracker domains guarded' : 'DNR scam redirect active')
        : 'Scam warning rule inactive'
    },
    {
      name: 'HTTPS Auto-Upgrade',
      status: checks.httpsUpgrade ? 'pass' : 'off',
      badge: checks.httpsUpgrade ? 'Active' : 'Off',
      detail: checks.httpsUpgrade ? 'Port-80 HTTP upgrades to HTTPS (localhost exempt)' : 'HTTPS upgrade rule inactive'
    },
    {
      name: 'WebRTC IP Leak Guard',
      status: webrtcActive ? 'pass' : 'off',
      badge: webrtcActive ? 'Active' : 'Off',
      detail: 'Policy: ' + (checks.webrtcPolicy || 'unknown')
    },
    {
      name: 'Anti-Fingerprinting Shield',
      status: checks.fingerprint ? 'pass' : 'off',
      badge: checks.fingerprint ? 'Active' : 'Off',
      detail: checks.fingerprint ? 'Canvas, WebGL, Audio & Font protection active' : 'Fingerprinting shield disabled'
    },
    {
      name: 'Privacy Headers',
      status: privacyBoth ? 'pass' : privacyAny ? 'warn' : 'off',
      badge: privacyBoth ? 'Active' : privacyAny ? 'Partial' : 'Off',
      detail: 'GPC: ' + (checks.gpc ? 'On' : 'Off') + ' · Referer trim: ' + (checks.refererTrim ? 'On' : 'Off') + ' · Beacons: ' + (checks.beacons ? 'Blocked' : 'Off')
    },
    {
      name: 'Anti-Adblock Stealth',
      status: checks.antiAdblock ? 'pass' : 'off',
      badge: checks.antiAdblock ? 'Active' : 'Off',
      detail: checks.antiAdblock ? 'Local surrogate stubs active' : 'Stealth stubs disabled'
    },
    {
      name: 'Privacy Sandbox Guard',
      status: checks.privacySandbox ? 'pass' : 'off',
      badge: checks.privacySandbox ? 'Active' : 'Off',
      detail: checks.privacySandbox ? 'Ad Topics, FLEDGE & Ad Measurement disabled' : 'Browser ad APIs allowed'
    }
  ]
  container.replaceChildren()
  for (const item of items) {
    const row = element('div', container, '', 'security-check-item')
    const info = element('div', row, '', 'grow')
    element('div', info, item.name, 'security-check-name')
    element('span', info, item.detail, 'muted security-check-detail')
    const pill = element('span', row, item.badge, 'security-pill ' + item.status)
    pill.dataset.status = item.status
  }
  container.hidden = false
}
async function runSecurityCheck() {
  if (popup) return
  const btn = $('run-security-check')
  if (btn) btn.disabled = true
  try {
    const res = await send({type:'securityCheck'})
    if (!res?.ok || !res.checks) throw Error(res?.error || 'Could not run security check')
    renderSecurityChecks(res.checks)
  } catch (error) {
    notify(error.message)
  } finally {
    if (btn) btn.disabled = false
  }
}
function renderHealth(health, enabled) {
  if (popup) return
  const card = $('health-card')
  const line = $('engine-health')
  if (!card || !line) return
  if (!health) {
    card.hidden = true
    return
  }
  card.hidden = false
  card.classList.toggle('health-error', health.lastRefreshStatus === 'error')
  card.classList.toggle('health-paused', !enabled)
  const parts = []
  if (health.customLists > 0) parts.push(health.customLists + ' custom ' + (health.customLists===1?'list':'lists'))
  if (Number.isFinite(health.storageBytes)) {
    parts.push(formatBytes(health.storageBytes) + ' storage')
  }
  if (health.lastRefreshStatus === 'error') parts.push('Refresh error')
  else if (health.lastRefreshStatus === 'bundled') parts.push('Bundled lists')
  else if (health.lastRefreshStatus === 'ok') parts.push('Up to date')
  line.textContent = parts.join(' · ')
  line.title = health.lastRefreshError || ''
  if ($('kpi-grid')) {
    $('kpi-grid').hidden = false
    $('kpi-rules').textContent = Number.isFinite(health.dnrRules) ? format(health.dnrRules) : '–'
    $('kpi-domains').textContent = Number.isFinite(health.totalDomains) ? short.format(health.totalDomains) : '–'
    $('kpi-lists').textContent = Number.isFinite(health.activeLists) ? health.activeLists + ' of ' + health.totalLists + ' lists active' : '–'
  }
}
const ruleModes = {allow:'Allow on site', block:'Block on site', inherit:'Inherit'}
const rulePrefix = (site, target) => site + '>' + target + ':'
function exactRule(site, target, settings = state?.settings) {
  const prefix = rulePrefix(site, target)
  const rules = settings?.siteRules || []
  return rules.find(r => r === prefix + 'allow') ? 'allow' :
    rules.find(r => r === prefix + 'block') ? 'block' : 'inherit'
}
const changeSiteRule = (site, target, mode) => mutate({type:'siteRule', site, target, mode},
  'Site rule saved. Reload the affected website to apply changes.')
function validHost(value) {
  try { return value ? normalize(value) : '' } catch { return '' }
}
function scopedRequest(entry) {
  const site = validHost(entry.site), target = validHost(entry.host)
  if (!site || !target || entry.resourceType === 'main_frame' || entry.thirdParty === false ||
      site === target || site.endsWith('.' + target) || target.endsWith('.' + site)) return null
  return {site, target}
}
function updateLogOptions(id, values, placeholder) {
  const select = $(id), previous = select.value
  const options = [...new Set(values.filter(Boolean))].sort()
  if (previous && !options.includes(previous)) options.push(previous)
  if (Array.from(select.options).slice(1).map(o=>o.value).join('|') === options.join('|')) return
  select.replaceChildren(new Option(placeholder, ''), ...options.map(value => new Option(value === '?' ? 'Unknown' : value, value)))
  select.value = previous
}
let renderedLogger, loggerLive = true, loggerLoading = false, loggerRevision = 0
function renderLogger() {
  if (popup) return
  const list = $('logger-list')
  if (!list) return
  updateLogOptions('logger-site', loggerEntries.map(entry => entry.site || '?'), 'All sites')
  updateLogOptions('logger-type', loggerEntries.map(entry => entry.resourceType || '?'), 'All resource types')
  const query = ($('logger-search')?.value || '').trim().toLowerCase()
  const catFilter = $('logger-category')?.value || 'all'
  const siteFilter = $('logger-site').value, typeFilter = $('logger-type').value
  const fingerprint = JSON.stringify([loggerEntries, query, catFilter, siteFilter, typeFilter,
    state?.settings.siteRules, state?.settings.logMode])
  if (fingerprint === renderedLogger) return
  renderedLogger = fingerprint
  const filtered = loggerEntries.filter(entry => {
    if (catFilter !== 'all' && entry.category !== catFilter) return false
    if (siteFilter && (entry.site || '?') !== siteFilter) return false
    if (typeFilter && (entry.resourceType || '?') !== typeFilter) return false
    if (!query) return true
    return (entry.host || '').toLowerCase().includes(query) ||
      (entry.url || '').toLowerCase().includes(query) ||
      (entry.site || '').toLowerCase().includes(query) ||
      (entry.resourceType || '').toLowerCase().includes(query) ||
      (entry.category || '').toLowerCase().includes(query) || String(entry.ruleId || '').includes(query)
  })
  $('logger-count').textContent = 'Showing ' + format(filtered.length) + ' of ' + format(loggerEntries.length) + ' entries'
  list.replaceChildren()
  if (!filtered.length) {
    element('li', list, state?.settings.logMode === 'counts' ? 'Only counts are saved. Change request history in Preferences to see requests.' : loggerEntries.length ? 'No matching requests.' : 'No blocked requests recorded yet.', 'muted')
    return
  }
  for (const entry of filtered) {
    const li = element('li', list, '', 'logger-row')
    const timeStr = entry.time ? new Date(entry.time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'}) : ''
    element('span', li, timeStr, 'logger-time')
    element('span', li, labels[entry.category] || entry.category || 'Other', 'logger-badge ' + (entry.category || ''))
    const target = element('div', li, '', 'logger-target')
    element('div', target, entry.host || '(unknown)', 'log-host')
    const meta = [entry.site || 'Unknown site', entry.resourceType, entry.ruleId ? 'Rule ' + entry.ruleId : ''].filter(Boolean)
    element('span', target, meta.join(' · '), 'logger-meta muted')
    if (entry.url) element('span', target, entry.url, 'logger-url muted').title = entry.url
    const actions = element('div', li, '', 'logger-actions')
    const scoped = scopedRequest(entry)
    if (scoped && state) {
      const {site, target: domain} = scoped
      const mode = exactRule(site, domain)
      for (const next of ['allow','block','inherit']) {
        if (next === 'inherit' && mode === 'inherit') continue
        const button = element('button', actions, next === 'inherit' ? 'Reset' : ruleModes[next], 'secondary')
        button.disabled = mode === next
        button.setAttribute('aria-label', ruleModes[next] + ' ' + domain + ' on ' + site)
        button.onclick = async () => {
          for (const control of actions.children) control.disabled = true
          await changeSiteRule(site, domain, next)
          renderedLogger = undefined
          renderLogger()
        }
      }
    } else {
      const note = element('span', actions, '—', 'muted')
      note.title = 'Per-site rules require a recorded third-party request and its originating site.'
    }
  }
}
async function loadLogger() {
  if (popup || document.hidden || $('logger').hidden || loggerLoading) return
  loggerLoading = true
  const revision = loggerRevision
  try {
    const res = await send({type:'logger'})
    if (res?.error) throw Error(res.error)
    if (revision !== loggerRevision) return
    loggerEntries = Array.isArray(res?.log) ? res.log : []
    renderLogger()
  } catch (error) { notify(error.message) }
  finally { loggerLoading = false }
}
function notify(message) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => $('toast').hidden = true, 4500)
}
function pauseMinutes(settings) {
  return choices.pauseDuration.includes(settings.pauseDuration) ? settings.pauseDuration : defaults.pauseDuration
}

function renderSiteRules(settings = state?.settings) {
  const list = $('siteRules')
  const query = $('rules-search').value.trim().toLowerCase()
  const rules = settings?.siteRules || []
  const filtered = rules.filter(raw => raw.toLowerCase().includes(query)).sort()
  list.replaceChildren()
  $('rules-count').textContent = filtered.length + ' of ' + rules.length + ' rules'
  if (!filtered.length) element('li', list, rules.length ? 'No matching rules.' : 'No per-site third-party rules yet.', 'muted')
  for (const raw of filtered) {
    const m = /^([^>:]+)>([^>:]+):(allow|block)$/.exec(raw)
    if (!m) continue
    const [,site,target,mode] = m
    const item = element('li', list, '', 'row')
    const info = element('div', item, '', 'grow')
    element('div', info, site + ' → ' + target)
    element('span', info, mode === 'allow' ? 'Allow third-party on site' : 'Block third-party on site', 'muted')
    const edit = element('button', item, 'Edit')
    edit.onclick = () => {
      $('rule-site').value = site
      $('rule-target').value = target
      $('rule-action').value = mode
      $('rule-action').focus()
    }
    const remove = element('button', item, 'Reset')
    remove.setAttribute('aria-label', 'Reset rule for ' + target + ' on ' + site)
    remove.onclick = () => changeSiteRule(site, target, 'inherit')
  }
}

function renderPicked(rules = state?.cosmeticRules || {}) {
  const list = $('cosmeticRules')
  list.replaceChildren()
  if ($('picked').hidden) return
  const query = $('picked-search').value.trim().toLowerCase()
  let total = 0, shown = 0
  for (const host of Object.keys(rules).sort()) {
    for (const selector of rules[host]) {
      total++
      if (query && !host.includes(query) && !selector.toLowerCase().includes(query)) continue
      shown++
      const item = element('li',list,'','row')
      const info = element('div',item,'','grow')
      element('div',info,host)
      element('code',info,selector,'muted')
      const remove = element('button',item,'Remove')
      remove.setAttribute('aria-label','Remove '+selector+' on '+host)
      remove.onclick = () => mutate({type:'removeCosmetic',host,selector},'Picker rule removed')
    }
  }
  $('reset-picked').disabled = !total
  $('picked-count').textContent = query ? shown+' of '+total : total+(total===1?' rule':' rules')
  if (!shown) element('li',list,total ? 'No matching elements.' : 'No picked elements yet.','muted')
}

async function refresh() {
  const ticket = ++request
  try {
    const next = await send({type:'state', tabId, popup})
    if (ticket !== request) return
    if (next.error) throw Error(next.error)
    const {settings, host, allowedBy, tempUntil, tempHost, tabCount, tabLog=[], cosmeticRules={}, filters, stats, health} = next
    document.documentElement.dataset.theme = settings.theme
    document.body.classList.toggle('paused', !settings.enabled)
    if (JSON.stringify(state?.settings) !== JSON.stringify(settings)) renderAdvanced?.(settings)
    $('status').textContent = settings.enabled ? 'Active' : 'Paused'
    for (const toggle of document.querySelectorAll('[data-toggle]')) {
      toggle.setAttribute('aria-checked', String(Boolean(settings[toggle.dataset.toggle])))
      toggle.disabled = false
    }
    if (!popup && presets) {
      let matchedPreset = ''
      for (const btn of document.querySelectorAll('[data-preset]')) {
        const spec = presets[btn.dataset.preset]
        const active = !!spec && Object.entries(spec).every(([k,v]) => settings[k] === v)
        btn.setAttribute('aria-pressed', String(active))
        btn.classList.toggle('active', active)
        if (active) matchedPreset = btn.textContent.trim()
      }
      if ($('preset-status')) {
        $('preset-status').textContent = matchedPreset || 'Custom'
        $('preset-status').classList.toggle('custom-preset', !matchedPreset)
      }
    }
    if (JSON.stringify(state?.stats) !== JSON.stringify(stats)) chart(stats)
    if (popup) {
      $('host').textContent = $('host').title = host || 'Unavailable here'
      $('site').disabled = !settings.enabled || !host
      $('site-settings').disabled = $('site-requests').disabled = !host
      const tempActive = tempUntil > Date.now()
      const minsLeft = tempActive ? Math.max(1, Math.ceil((tempUntil - Date.now()) / 60000)) : 0
      $('site').setAttribute('aria-checked', !!host && settings.enabled && !allowedBy && !tempActive)
      $('site-status').textContent = !host ? 'Open or reload a website' :
        !settings.enabled ? 'Global protection paused' :
        allowedBy ? 'Paused on ' + allowedBy :
        tempActive ? 'Paused for ' + minsLeft + 'm on ' + tempHost :
        next.showTabDetails ? format(tabCount) + ' blocked in this tab' : 'Protection active'
      $('temp-pause').disabled = !settings.enabled || !host || !!allowedBy
      $('temp-pause').textContent = tempActive ? 'Resume now' : 'Pause for '+pauseMinutes(settings)+' min'
      $('temp-pause').title = tempActive ? 'Resume protection on '+tempHost :
        'Pause protection for this site and its subdomains. Change the duration in Preferences.'
      $('pick').disabled = !next.picking && (!settings.enabled || !host || !!allowedBy || tempActive)
      $('pick').setAttribute('aria-pressed',String(!!next.picking))
      $('pick-label').textContent = next.picking ? 'Picking… Cancel' : 'Pick element'
      $('pick').title = next.picking ? 'Cancel picking (Esc)' : 'Hide an element on this site'
      const currentLog = tabLog.filter(entry => !entry.site || entry.site === host)
      $('log-card').hidden = !currentLog.length
      if (currentLog.length) {
        $('log-summary').textContent = 'Recent blocks on this tab (' + currentLog.length + ')'
        if (JSON.stringify(state?.tabLog) !== JSON.stringify(tabLog) ||
            state?.host !== host || JSON.stringify(state?.settings?.siteRules) !== JSON.stringify(settings.siteRules)) {
          $('tab-log').replaceChildren()
          const seen = new Map()
          for (const entry of currentLog) {
            const scope = scopedRequest(entry)
            const key = entry.host + '|' + entry.category + '|' + (scope ? scope.site : '')
            const existing = seen.get(key)
            seen.set(key, {entry, scope, count:(existing?.count || 0) + 1})
          }
          for (const {entry,scope,count} of seen.values()) {
            const {host:blockedHost,category:cat} = entry
            const li = element('li', $('tab-log'), '', 'row log-item')
            const info = element('div', li, '', 'grow')
            element('div', info, blockedHost, 'log-host')
            element('span', info, (labels[cat] || cat) + (count > 1 ? ' × ' + count : ''), 'muted')
            if (scope) {
              const {site,target} = scope
              const allowed = exactRule(site, target, settings) === 'allow'
              const button = element('button', li, allowed ? 'Allowed · Undo' : 'Allow on site')
              button.onclick = () => changeSiteRule(site, target, allowed ? 'inherit' : 'allow')
            }
          }
        }
      }
    } else {
      $('today').textContent = new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})
      renderHealth(health, settings.enabled)
      renderSecurityOverview(settings, filters)
      for (const key of Object.keys(choices)) $(key).value = settings[key] ?? defaults[key]
      $('theme').value = settings.theme
      if (settings.logMode !== state?.settings.logMode) {
        loggerRevision++
        loggerEntries = []
        renderedLogger = undefined
        $('logger-list').replaceChildren()
        if (loggerLive && !$('logger').hidden) loadLogger()
      }
      $('tab-details').disabled = false
      $('tab-details').setAttribute('aria-checked',String(next.showTabDetails))
      if (filters) {
        $('filters').textContent = format(filters.ads || 0) + ' ad domains · ' + format(filters.trackers || 0) + ' tracker domains'
        if (filters.counts) {
          $('filters').textContent += ' · ' + format(filters.extended || 0) + ' extended domains'
          if (filters.scams!=null) $('filters').textContent += ' · ' + format(filters.scams) + ' scam domains'
          $('sources').previousElementSibling.textContent = format(Object.keys(filters.counts).length) + ' subscriptions'
          if (state?.filters?.updated !== filters.updated ||
              JSON.stringify(state?.filters?.counts) !== JSON.stringify(filters.counts)) {
            $('sources').replaceChildren()
            for (const [title,count] of Object.entries(filters.counts)) {
              const row = element('div',$('sources'),title,'row')
              element('b',row,format(count))
            }
          }
          if (state?.filters?.updated !== filters.updated ||
              JSON.stringify(state?.filters?.counts) !== JSON.stringify(filters.counts) ||
              JSON.stringify(settings.disabledFilters) !== JSON.stringify(state?.settings?.disabledFilters)) {
            renderFilterLists(filters, settings)
          }
        }
        $('updated').textContent = filters.updated ? 'Last updated ' + new Date(filters.updated).toLocaleString() : 'Using bundled filters'
        $('error').hidden = !filters.error
        $('error').textContent = filters.error || ''
      }
      for (const key of ['blocked','allowlist','trustedSites']) {
        if (JSON.stringify(settings[key]) === JSON.stringify(state?.settings[key])) continue
        $(key).replaceChildren()
        if (!settings[key].length) element('li', $(key), key==='trustedSites' ? 'No exceptions' : 'No domains added yet.', 'muted')
        for (const domain of settings[key]) {
          const item = element('li', $(key), domain, 'row')
          const remove = element('button', item, 'Remove')
          remove.onclick = () => set({[key]:state.settings[key].filter(d => d !== domain)})
        }
      }
      if (JSON.stringify(settings.siteRules || []) !== JSON.stringify(state?.settings?.siteRules)) renderSiteRules(settings)
      if (!$('picked').hidden && JSON.stringify(cosmeticRules) !== JSON.stringify(state?.cosmeticRules)) {
        renderPicked(cosmeticRules)
      }
    }
    state = next
    if (!popup && !$('logger').hidden) renderLogger()
  } catch (error) {
    notify(error.message)
  }
}
async function mutate(message, success) {
  try {
    const result = await send(message)
    if (!result?.ok) throw Error(result?.error || 'Could not save changes')
    if (success) notify(success)
    return true
  } catch (error) {
    notify(error.message)
    return false
  } finally {
    await refresh()
  }
}
const set = patch => mutate({type:'set', patch}, popup && 'Saved. Reload this tab to apply changes.')
for (const toggle of document.querySelectorAll('[data-toggle]')) {
  const key = toggle.dataset.toggle
  toggle.onclick = () => set({[key]:!state.settings[key]})
}
if (popup) {
  tabId = (await chrome.tabs.query({active:true,currentWindow:true}))[0]?.id
  chrome.runtime.onMessage.addListener(message=>{
    if (message.type==='pickerState' && message.tabId===tabId) refresh()
  })
  $('options').onclick = () => chrome.runtime.openOptionsPage()
  function openSitePage(section) {
    const url = new URL(chrome.runtime.getURL('ui/options.html'))
    if (state?.host) url.searchParams.set('site', state.host)
    url.hash = section
    chrome.tabs.create({url:url.href})
  }
  $('site-settings').onclick = () => openSitePage('rules')
  $('site-requests').onclick = () => openSitePage('logger')
  $('reload').onclick = async () => { if (tabId != null) await chrome.tabs.reload(tabId); window.close() }
  $('site').onclick = () => {
    const {host, allowedBy, tempUntil, tempHost, settings:{allowlist}} = state
    if (tempUntil > Date.now()) return mutate({type:'tempResume', host:tempHost}, 'Protection resumed. Reload to apply.')
    if (allowedBy && host !== allowedBy && !confirm('Restore protection for ' + allowedBy + ' and its subdomains?')) return
    set({allowlist: allowedBy ? allowlist.filter(d => d !== allowedBy) : [...allowlist, host]})
  }
  $('temp-pause').onclick = () => {
    const {host, tempUntil, tempHost} = state
    if (tempUntil > Date.now()) mutate({type:'tempResume', host:tempHost}, 'Protection resumed. Reload to apply.')
    else mutate({type:'tempPause', host, minutes:pauseMinutes(state.settings)}, 'Paused for '+pauseMinutes(state.settings)+' minutes. Reload this tab to apply.')
  }
  $('pick').onclick = async () => {
    try {
      const res = await send({type:'startPicker', tabId})
      if (!res?.ok) throw Error(res?.error || 'Could not start picker')
      window.close()
    } catch (error) { notify(error.message) }
  }
} else {
  $('picked-search').oninput = () => renderPicked()
  $('reset-picked').onclick = () => {
    if (confirm('Remove all picker rules on every website, including any outside this search? Your filter lists, site rules and statistics will stay unchanged.')) {
      mutate({type:'resetPicked'},'All picker rules removed')
    }
  }
  let loadingAdvanced
  let loggerTimer
  function syncLoggerLive() {
    clearInterval(loggerTimer)
    loggerTimer = undefined
    if (loggerLive && !$('logger').hidden && !document.hidden) {
      loggerTimer = setInterval(loadLogger, 1500)
    }
  }
  document.addEventListener('visibilitychange', () => {
    syncLoggerLive()
    if (!document.hidden && loggerLive) loadLogger()
  })
  const startSite = validHost(new URLSearchParams(location.search).get('site'))
  if (startSite) {
    $('rule-site').value = startSite
    $('rules-search').value = startSite
    $('logger-site').add(new Option(startSite, startSite))
    $('logger-site').value = startSite
  }
  $('rules-search').oninput = () => renderSiteRules()
  $('site-rule-form').onsubmit = async e => {
    e.preventDefault()
    let site, target
    try { site = normalize($('rule-site').value); target = normalize($('rule-target').value) }
    catch (error) { notify(error.message); return }
    if (site === target || site.endsWith('.' + target) || target.endsWith('.' + site)) {
      notify('Use a third-party domain distinct from the site.')
      return
    }
    const button = e.currentTarget.querySelector('button')
    button.disabled = true
    try { await changeSiteRule(site, target, $('rule-action').value) }
    finally { button.disabled = false }
  }
  function menu(open) {
    $('menu').setAttribute('aria-expanded',String(open))
    document.body.classList.toggle('menu-open',open)
  }
  $('menu').onclick=()=>menu(!document.body.classList.contains('menu-open'))
  document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
  $('navigation').onclick=()=>menu(false)
  const navigate = () => {
    menu(false)
    const links = Array.from(document.querySelectorAll('nav a'))
    const active = links.find(a => a.hash === location.hash) || links[0]
    for (const link of links) {
      link.setAttribute('aria-current', link === active ? 'page' : 'false')
      $(link.hash.slice(1)).hidden = link !== active
    }
    $('hint').hidden = !['#protection','#security','#rules','#advanced'].includes(active.hash)
    if (active.hash === '#advanced' && !loadingAdvanced) {
      loadingAdvanced = import('./advanced.js').then(module => {
        renderAdvanced = module.advanced(set,notify)
        if (state) renderAdvanced(state.settings)
      }).catch(error => { loadingAdvanced = null; notify(error.message) })
    }
    renderPicked()
    if (active.hash === '#logger') loadLogger()
    syncLoggerLive()
    window.scrollTo(0,0)
  }
  window.onhashchange = navigate
  navigate()
  for (const btn of document.querySelectorAll('[data-preset]')) {
    btn.onclick = () => {
      const spec = presets?.[btn.dataset.preset]
      if (!spec) return
      set(spec)
    }
  }
  if ($('run-security-check')) $('run-security-check').onclick = runSecurityCheck
  if ($('logger-live')) {
    $('logger-live').onclick = () => {
      loggerLive = !loggerLive
      $('logger-live').setAttribute('aria-pressed', String(loggerLive))
      $('logger-live').textContent = loggerLive ? 'Live · On' : 'Live · Paused'
      if (loggerLive) loadLogger()
      syncLoggerLive()
    }
  }
  $('logger-refresh').onclick = loadLogger
  $('logger-clear').onclick = async () => {
    try {
      const res = await send({type:'clearLog'})
      if (!res?.ok) throw Error(res?.error || 'Could not clear log')
      loggerRevision++
      loggerEntries = []
      renderLogger()
      notify('Request log cleared')
    } catch (error) { notify(error.message) }
  }
  $('logger-search').oninput = renderLogger
  $('logger-category').onchange = renderLogger
  $('logger-site').onchange = renderLogger
  $('logger-type').onchange = renderLogger
  $('version').textContent = 'LumaBlock v' + chrome.runtime.getManifest().version
  $('manage').onclick = () => { location.hash = 'protection' }
  $('tab-details').onclick = async () => {
    try { await chrome.storage.local.set({showTabDetails: !state.showTabDetails}) }
    catch (error) { notify(error.message) }
  }
  for (const [key,values] of Object.entries(choices)) {
    $(key).onchange = e => set({[key]:typeof values[0] === 'number' ? Number(e.target.value) : e.target.value})
  }
  $('theme').onchange = e => set({theme:e.target.value})
  $('reset').onclick = () => {
    if (confirm('Permanently clear your block counts?')) mutate({type:'reset'},'Statistics cleared')
  }
  $('export').onclick = async () => {
    try {
      const res = await send({type:'export'})
      if (!res?.ok) throw Error(res?.error || 'Could not export settings')
      const blob = new Blob([JSON.stringify(res.backup, null, 2)], {type:'application/json'})
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'lumablock-backup.json'
      a.click()
      URL.revokeObjectURL(url)
      notify('Settings exported')
    } catch (error) { notify(error.message) }
  }
  $('import-backup').onclick = () => $('backup-file').click()
  $('backup-file').onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      await mutate({type:'importBackup', data}, 'Settings restored')
    } catch (error) { notify(error.message) }
  }
  $('update').onclick = $('update-filters').onclick = async () => {
    $('update').disabled = $('update-filters').disabled = true
    await mutate({type:'update'},'Filters updated')
    $('update').disabled = $('update-filters').disabled = false
  }
  if ($('enable-all-filters')) {
    $('enable-all-filters').onclick = () => {
      localDisabled = []
      disabledInFlight++
      mutate({type:'set', patch:{disabledFilters:[]}}, 'All filter lists enabled').finally(() => {
        if (--disabledInFlight === 0) localDisabled = null
      })
    }
  }
  if ($('filter-search')) {
    $('filter-search').oninput = () => state && renderFilterLists(state.filters, state.settings)
  }
  if ($('filter-category')) {
    $('filter-category').onchange = () => state && renderFilterLists(state.filters, state.settings)
  }
  for (const form of document.querySelectorAll('form[data-list]')) {
    form.onsubmit = async e => {
      e.preventDefault()
      const key = form.dataset.list
      const input = form.querySelector('input')
      let domain
      try { domain = normalize(input.value) } catch (error) { return notify(error.message) }
      if (!state) return notify('Protection is still starting')
      if (state.settings[key].includes(domain)) return notify('Already in this list')
      if (await set({[key]:[...state.settings[key],domain]})) input.value = ''
    }
  }
}
chrome.storage.local.onChanged.addListener(changes => {
  if (!popup && document.hidden) return
  // Statistics arrive in batches. Avoid fetching settings, rules and diagnostics
  // or rebuilding the options dashboard just to update the chart.
  if (state && (!popup || !state.showTabDetails) && changes.stats?.newValue && Object.keys(changes).length === 1) {
    chart(changes.stats.newValue)
    state.stats = changes.stats.newValue
    return
  }
  refresh()
})
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
await refresh()
