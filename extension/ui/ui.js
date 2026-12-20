import {dateKey, normalize, presets, choices, defaults} from '../core.js'
import {sources} from '../filters.js'
import {applyLocale, currentLocale, t, tFmt} from './i18n.js'

const $ = id => document.getElementById(id)
const popup = document.body.classList.contains('popup')
const send = message => chrome.runtime.sendMessage(message)
const format = value => value.toLocaleString()
const short = new Intl.NumberFormat(undefined, {notation:'compact', maximumFractionDigits:1})
const labels = {ads:'Ads', trackers:'Trackers', popups:'Pop-ups', custom:'Custom', extended:'Extended', scams:'Scams'}
const keys = Object.keys(labels)
const sum = counts => keys.reduce((n,k) => n + (counts[k] || 0), 0)
const filterGroups = {
  standard:'Standard', ads:'Ads', trackers:'Privacy', scams:'Malware & security',
  annoyances:'Annoyances', popupHosts:'Pop-ups', extended:'Extended protection',
  regional:'Regions & languages', unbreak:'Compatibility', other:'Other'
}
const sourceCategory = new Map(sources.map(([title, category, url]) => {
  if (title==='EasyList' || title==='EasyPrivacy' || title.startsWith('Peter Lowe')) category='standard'
  if (title==='EasyList Germany') category='regional'
  return [title, {category,url}]
}))
const openGroups = new Set(['standard','ads'])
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
const sunSvg = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>'
const moonSvg = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
function isDarkTheme(theme) {
  return theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme:dark)').matches)
}
function syncThemeQuick(theme) {
  const btn = $('theme-quick')
  if (!btn) return
  const dark = isDarkTheme(theme)
  btn.innerHTML = dark ? sunSvg : moonSvg
  btn.setAttribute('aria-pressed', String(dark))
}
if ($('theme-quick')) {
  $('theme-quick').onclick = () => {
    const dark = isDarkTheme(state?.settings?.theme || 'system')
    set({theme: dark ? 'light' : 'dark'})
  }
}

let renderAdvanced
let lastLang
async function syncLocale(language) {
  const next = language || 'auto'
  if (next === lastLang) return
  lastLang = next
  await applyLocale(next)
}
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
    $('period').textContent = date ? tFmt('blocked on {0}', date.toLocaleDateString(undefined,{month:'short',day:'numeric'})) : t('blocked in 7 days')
    $('legend').replaceChildren()
    for (const k of keys) {
      const row = element('div', $('legend'), t(labels[k]), k)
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
  $('lifetime').textContent = format(sum(stats.total))
}

let activeUrl, tabId, state, timer, request = 0, loggerEntries = [], disabledInFlight = 0, localDisabled = null
function renderFilterLists(filters, settings) {
  if (popup || !filters?.counts) return
  const list = $('builtin-filters')
  if (!list) return
  const disabledSet = new Set(localDisabled ?? settings?.disabledFilters ?? [])
  const allEntries = Object.entries(filters.counts)
  const enabledCount = allEntries.filter(([title]) => !disabledSet.has(title)).length
  $('filter-summary').textContent = tFmt('{0} of {1} enabled', enabledCount, allEntries.length)
  if ($('enable-all-filters')) $('enable-all-filters').disabled = disabledSet.size === 0

  const query = ($('filter-search')?.value || '').trim().toLowerCase()
  const focused = document.activeElement?.dataset.source
  list.replaceChildren()
  for (const [id,label] of Object.entries(filterGroups)) {
    const group = allEntries.filter(([title]) => (sourceCategory.get(title)?.category || 'other') === id)
    const matches = group.filter(([title]) => (label+' '+title).toLowerCase().includes(query))
    if (!matches.length) continue
    const li = element('li',list,'','filter-group')
    const details = element('details',li)
    details.open = Boolean(query) || openGroups.has(id)
    const summary = element('summary',details,t(label))
    element('span',summary,group.filter(([title])=>!disabledSet.has(title)).length+'/'+group.length,'muted')
    details.ontoggle = () => {
      if (!query && details.isConnected) {
        if (details.open) openGroups.add(id)
        else openGroups.delete(id)
        updateExpandLabel()
      }
    }
    for (const [title,count] of matches.sort(([a],[b])=>a.localeCompare(b))) {
      const row = element('div',details,'','filter-row')
      const name = element('label',row)
      const box = element('input',name)
      box.type='checkbox'
      box.dataset.source=title
      box.checked=!disabledSet.has(title)
      name.append(title)
      const url = sourceCategory.get(title)?.url
      if (url) {
        const link = element('a',row,'','source-link')
        link.href=url
        link.target='_blank'
        link.rel='noopener noreferrer'
        link.title='View source for '+title
        link.setAttribute('aria-label',link.title)
        link.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 10 12 3l9 7v11h-7v-7h-4v7H3z"/></svg>'
      }
      element('span',row,format(count),'muted').title='Imported entries'
      box.onchange=()=>{
        if (!state) return
        const next=new Set(localDisabled ?? state.settings.disabledFilters)
        if (box.checked) next.delete(title)
        else next.add(title)
        saveSelection([...next])
      }
      if (focused===title) box.focus({preventScroll:true})
    }
  }
  if (!list.children.length && $('strict-panel').hidden && (!$('regional-panel') || $('regional-panel').hidden)) element('li',list,t('No matching filter lists.'),'muted')
  $('expand-groups').hidden=!!query
  updateExpandLabel()
}
function updateExpandLabel() {
  $('expand-groups').textContent=$('builtin-filters').querySelector('details:not([open])')?t('Expand all'):t('Collapse all')
}
async function saveSelection(disabledFilters) {
  localDisabled=disabledFilters
  disabledInFlight++
  renderFilterLists(state.filters,state.settings)
  try { await set({disabledFilters}) }
  finally {
    if (--disabledInFlight===0) {
      localDisabled=null
      renderFilterLists(state.filters,state.settings)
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
  if ($('kpi-security')) $('kpi-security').textContent = active ? enabledCount + '/' + layers.length : t('Paused')
  badge.textContent = !active ? t('Paused') : enabledCount === layers.length ? t('Protected') : enabledCount + '/' + layers.length + ' ' + t('Active')
  badge.className = 'security-pill ' + (!active ? 'off' : enabledCount === layers.length ? 'pass' : 'warn')
  const totalSec = (filters?.scams || 0) + (filters?.trackers || 0)
  summary.textContent = !active
    ? t('Global protection is paused. Enable protection to activate security shields.')
    : tFmt('{0} of {1} security layers enabled', enabledCount, layers.length) +
      (totalSec > 0 ? ' · ' + format(totalSec) : '')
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
function renderHealth(health) {
  const storage = $('storage-used')
  storage.hidden = !Number.isFinite(health?.storageBytes)
  storage.textContent = storage.hidden ? '' : formatBytes(health.storageBytes)+' storage'
  if (health && $('kpi-grid')) {
    $('kpi-grid').hidden = false
    $('kpi-rules').textContent = Number.isFinite(health.dnrRules) ? format(health.dnrRules) : '–'
    $('kpi-domains').textContent = Number.isFinite(health.totalDomains) ? short.format(health.totalDomains) : '–'
    $('kpi-lists').textContent = Number.isFinite(health.activeLists) ? health.activeLists + ' of ' + health.totalLists + ' lists active' + (health.optionalLists ? ' + ' + health.optionalLists + ' optional' : '') : '–'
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
let renderedLogger, loggerLoading = false, loggerRevision = 0
function renderLogger() {
  if (popup) return
  const list = $('logger-list')
  if (!list) return
  updateLogOptions('logger-site', loggerEntries.map(entry => entry.site || '?'), t('All sites'))
  updateLogOptions('logger-type', loggerEntries.map(entry => entry.resourceType || '?'), t('All resource types'))
  const query = ($('logger-search')?.value || '').trim().toLowerCase()
  const catFilter = $('logger-category')?.value || 'all'
  const siteFilter = $('logger-site').value, typeFilter = $('logger-type').value
  const fingerprint = JSON.stringify([currentLocale(), loggerEntries, query, catFilter, siteFilter, typeFilter,
    state?.settings.siteRules, state?.settings.logMode, state?.settings.groupRequests, state?.settings.showRequestUrls])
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
  $('logger-count').textContent = tFmt('Showing {0} of {1} entries', format(filtered.length), format(loggerEntries.length))
  list.replaceChildren()
  if (!filtered.length) {
    element('li', list, state?.settings.logMode === 'counts' ? t('Only counts are saved. Change request history in Preferences to see requests.') : loggerEntries.length ? t('No matching requests.') : t('No blocked requests recorded yet.'), 'muted')
    return
  }
  const groups = new Map()
  for (const entry of filtered) {
    const key = state?.settings.groupRequests === false ? groups.size : JSON.stringify([entry.site,entry.host,entry.category,entry.resourceType,entry.ruleId,entry.url])
    if (groups.has(key)) groups.get(key).repeats++
    else groups.set(key, {...entry,repeats:1})
  }
  $('logger-count').textContent = tFmt('{0} of {1} requests', format(filtered.length), format(loggerEntries.length)) +
    (groups.size < filtered.length ? ' · ' + tFmt('{0} unique', format(groups.size)) : '')
  for (const entry of groups.values()) {
    const li = element('li', list, '', 'logger-row')
    const timeStr = entry.time ? new Date(entry.time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'}) : ''
    element('span', li, timeStr, 'logger-time')
    element('span', li, t(labels[entry.category] || entry.category || 'Other'), 'logger-badge ' + (entry.category || ''))
    const target = element('div', li, '', 'logger-target')
    const name = element('div', target, entry.host || '(unknown)', 'log-host')
    if (entry.repeats > 1) element('span', name, '×' + entry.repeats, 'repeat-count')
    const meta = [entry.site || 'Unknown site', entry.resourceType, entry.ruleId ? 'Rule ' + entry.ruleId : ''].filter(Boolean)
    element('span', target, meta.join(' · '), 'logger-meta muted')
    if (entry.url) {
      const url = element('span', target, entry.url, 'logger-url muted')
      url.hidden = !state?.settings.showRequestUrls
      const reveal = element('button',target,'','log-reveal')
      reveal.setAttribute('aria-label','View request URL for '+entry.host)
      const toggle = () => {
        reveal.textContent = url.hidden ? 'URL +' : 'URL −'
        reveal.setAttribute('aria-expanded',String(!url.hidden))
      }
      reveal.onclick = () => { url.hidden = !url.hidden; toggle() }
      target.querySelector('.logger-meta').append(reveal)
      toggle()
    }
    const actions = element('div', li, '', 'logger-actions')
    const scoped = scopedRequest(entry)
    if (scoped && state) {
      const {site, target: domain} = scoped
      const mode = exactRule(site, domain)
      for (const next of ['allow','block','inherit']) {
        if (next === 'inherit' && mode === 'inherit') continue
        const button = element('button', actions, next === 'inherit' ? t('Reset') : t(ruleModes[next]), 'secondary')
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
    if (entry.host) {
      const copyRule = element('button', actions, t('Copy @@'), 'secondary')
      const ruleText = entry.site ? `@@||${entry.host}^$domain=${entry.site}` : `@@||${entry.host}^`
      copyRule.title = ruleText
      copyRule.onclick = () => navigator.clipboard?.writeText(ruleText).then(() => notify('Copied exception rule')).catch(() => {})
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
  $('toast').textContent = t(message)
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
  $('rules-count').textContent = tFmt('{0} of {1} rules', filtered.length, rules.length)
  if (!filtered.length) element('li', list, rules.length ? t('No matching rules.') : t('No per-site third-party rules yet.'), 'muted')
  for (const raw of filtered) {
    const m = /^([^>:]+)>([^>:]+):(allow|block)$/.exec(raw)
    if (!m) continue
    const [,site,target,mode] = m
    const item = element('li', list, '', 'row')
    const info = element('div', item, '', 'grow')
    element('div', info, site + ' → ' + target)
    element('span', info, mode === 'allow' ? t('Allow third-party on site') : t('Block third-party on site'), 'muted')
    const edit = element('button', item, t('Edit'))
    edit.onclick = () => {
      $('rule-site').value = site
      $('rule-target').value = target
      $('rule-action').value = mode
      $('rule-action').focus()
    }
    const remove = element('button', item, t('Reset'))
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
      const remove = element('button',item,t('Remove'))
      remove.setAttribute('aria-label','Remove '+selector+' on '+host)
      remove.onclick = () => mutate({type:'removeCosmetic',host,selector},'Picker rule removed')
    }
  }
  $('reset-picked').disabled = !total
  $('picked-count').textContent = query ? tFmt('{0} of {1}', shown, total) : tFmt(total===1 ? '{0} rule' : '{0} rules', total)
  if (!shown) element('li',list,total ? t('No matching elements.') : t('No picked elements yet.'),'muted')
}

async function refresh() {
  const ticket = ++request
  try {
    const next = await send({type:'state', tabId, popup})
    if (ticket !== request) return
    if (next.error) throw Error(next.error)
    const {settings, host, allowedBy, tempUntil, tempHost, cosmeticRules={}, filters, stats, health} = next
    document.documentElement.dataset.theme = settings.theme
    try { localStorage.setItem('veltguard-theme', settings.theme) } catch {}
    syncThemeQuick(settings.theme)
    const langChanged = (settings.language || 'auto') !== (state?.settings?.language || 'auto')
    await syncLocale(settings.language)
    document.body.classList.toggle('paused', !settings.enabled)
    if (langChanged || JSON.stringify(state?.settings) !== JSON.stringify(settings)) renderAdvanced?.(settings)
    $('status').textContent = settings.enabled ? t('Active') : t('Paused')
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
        $('preset-status').textContent = matchedPreset || t('Custom')
        $('preset-status').classList.toggle('custom-preset', !matchedPreset)
      }
    }
    if (!popup && (langChanged || JSON.stringify(state?.stats) !== JSON.stringify(stats))) chart(stats)
    if (popup) {
      $('host').textContent = $('host').title = host || t('Unavailable here')
      $('site').disabled = !settings.enabled || !host
      for (const [id, value] of [['site-count',host ? next.siteCount : null],['lifetime',sum(stats.total)]]) {
        const label = value == null ? '–' : format(value)
        $(id).textContent = label.length > 10 ? short.format(value) : label
        $(id).title = label
      }
      if (!state || state.host !== host) {
        const icon = $('favicon')
        const initial = $('initial')
        initial.textContent = host?.replace(/^www\./,'')[0]?.toUpperCase() || '–'
        initial.hidden = false
        icon.hidden = true
        if (host && activeUrl && new URL(activeUrl).hostname === host) {
          const url = new URL(chrome.runtime.getURL('/_favicon/'))
          url.searchParams.set('pageUrl',activeUrl)
          url.searchParams.set('size','32')
          icon.onload = () => { icon.hidden = false; initial.hidden = true }
          icon.src = url.href
        } else icon.removeAttribute('src')
      }
      const tempActive = tempUntil > Date.now()
      document.body.classList.toggle('site-paused', Boolean(settings.enabled && (allowedBy || tempActive)))
      const minsLeft = tempActive ? Math.max(1, Math.ceil((tempUntil - Date.now()) / 60000)) : 0
      $('site').setAttribute('aria-checked', !!host && settings.enabled && !allowedBy && !tempActive)
      $('site-status').textContent = !host ? t('Open or reload a website') :
        !settings.enabled ? t('Global protection paused') :
        allowedBy ? tFmt('Paused on {0}', allowedBy) :
        tempActive ? tFmt('Paused for {0}m on {1}', minsLeft, tempHost) :
        t('Protection active')
      $('temp-pause').disabled = !settings.enabled || !host || !!allowedBy
      $('temp-pause').textContent = tempActive ? t('Resume now') : tFmt('Pause for {0} min', pauseMinutes(settings))
      $('temp-pause').title = tempActive ? t('Resume now') : tFmt('Pause for {0} min', pauseMinutes(settings))
      $('pick').disabled = !next.picking && (!settings.enabled || !host || !!allowedBy || tempActive)
      $('pick').setAttribute('aria-pressed',String(!!next.picking))
      $('pick-label').textContent = next.picking ? t('Picking… Cancel') : t('Pick element')
      $('pick').title = next.picking ? 'Cancel picking (Esc)' : 'Hide an element on this site'
    } else {
      $('today').textContent = new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})
      renderHealth(health)
      renderSecurityOverview(settings, filters)
      for (const key of Object.keys(choices)) $(key).value = settings[key] ?? defaults[key]
      $('theme').value = settings.theme
      if (settings.logMode !== state?.settings.logMode) {
        loggerRevision++
        loggerEntries = []
        renderedLogger = undefined
        $('logger-list').replaceChildren()
        if (!$('logger').hidden) loadLogger()
      }
      if (filters) {
        $('filters').textContent = format(filters.ads || 0) + ' ad domains · ' + format(filters.trackers || 0) + ' tracker domains'
        if (filters.counts) {
          $('filters').textContent += ' · ' + format(filters.extended || 0) + ' extended domains'
          if (filters.scams!=null) $('filters').textContent += ' · ' + format(filters.scams) + ' scam domains'
          $('sources').previousElementSibling.textContent = tFmt('{0} subscriptions', format(Object.keys(filters.counts).length))
          if (state?.filters?.updated !== filters.updated ||
              JSON.stringify(state?.filters?.counts) !== JSON.stringify(filters.counts)) {
            $('sources').replaceChildren()
            for (const [title,count] of Object.entries(filters.counts)) {
              const row = element('div',$('sources'),title,'row')
              element('b',row,format(count))
            }
          }
          if (langChanged || state?.filters?.updated !== filters.updated ||
              JSON.stringify(state?.filters?.counts) !== JSON.stringify(filters.counts) ||
              JSON.stringify(settings.disabledFilters) !== JSON.stringify(state?.settings?.disabledFilters)) {
            renderFilterLists(filters, settings)
          }
        }
        $('updated').textContent = filters.updated ? tFmt('Last updated {0}', new Date(filters.updated).toLocaleString()) : t('Using bundled filters')
        $('error').hidden = !filters.error
        $('error').textContent = filters.error || ''
      }
      for (const key of ['blocked','allowlist','trustedSites']) {
        if (!langChanged && JSON.stringify(settings[key]) === JSON.stringify(state?.settings[key])) continue
        $(key).replaceChildren()
        if (!settings[key].length) element('li', $(key), key==='trustedSites' ? t('No exceptions') : t('No domains added yet.'), 'muted')
        for (const domain of settings[key]) {
          const item = element('li', $(key), domain, 'row')
          const remove = element('button', item, t('Remove'))
          remove.onclick = () => set({[key]:state.settings[key].filter(d => d !== domain)})
        }
      }
      if (langChanged) renderedLogger = undefined
      if (langChanged || JSON.stringify(settings.siteRules || []) !== JSON.stringify(state?.settings?.siteRules)) renderSiteRules(settings)
      if (!$('picked').hidden && (langChanged || JSON.stringify(cosmeticRules) !== JSON.stringify(state?.cosmeticRules))) {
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
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true})
  tabId = tab?.id
  activeUrl = tab?.url
  chrome.runtime.onMessage.addListener(message=>{
    if (message.type==='pickerState' && message.tabId===tabId) refresh()
  })
  $('options').onclick = () => chrome.runtime.openOptionsPage()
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
    if (!$('logger').hidden && !document.hidden) {
      loggerTimer = setInterval(loadLogger, 1500)
    }
  }
  document.addEventListener('visibilitychange', () => {
    syncLoggerLive()
    if (!document.hidden) loadLogger()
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
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { menu(false); return }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const candidates = ['filter-search', 'logger-search', 'advanced-search', 'picked-search', 'rules-search']
      const target = candidates.map($).find(el => el && el.offsetParent !== null)
      if (target) { e.preventDefault(); target.focus(); target.select() }
    }
  })
  $('navigation').onclick=()=>menu(false)
  const navigate = () => {
    menu(false)
    const links = Array.from(document.querySelectorAll('nav a'))
    const tools = Array.from(document.querySelectorAll('.subnav a'))
    const route = location.hash === '#imports' ? '#filter-lists' : location.hash
    const tool = tools.find(a => a.hash === route)
    const active = links.find(a => a.hash === (tool ? '#advanced' : route)) || links[0]
    for (const link of tools) {
      link.setAttribute('aria-current', link === tool ? 'page' : 'false')
      $(link.hash === '#advanced' ? 'controls' : link.hash.slice(1)).hidden = link !== tool
    }
    for (const link of links) {
      link.setAttribute('aria-current', link === active ? 'page' : 'false')
      $(link.hash.slice(1)).hidden = link !== active
    }
    $('hint').hidden = !['#protection','#security','#rules','#advanced'].includes(route)
    if (active.hash === '#advanced' && !loadingAdvanced) {
      loadingAdvanced = import('./advanced.js').then(module => {
        renderAdvanced = module.advanced(set,notify)
        if (state) renderAdvanced(state.settings)
      }).catch(error => { loadingAdvanced = null; notify(error.message) })
    }
    renderPicked()
    if (route === '#logger') loadLogger()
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
  $('log-settings').onclick = async () => {
    location.hash='advanced'
    await loadingAdvanced
    $('advanced-search').value=''
    if ($('changed-only').getAttribute('aria-pressed')==='true') $('changed-only').click()
    $('advanced-group').value='Request log'
    $('advanced-group').dispatchEvent(new Event('change'))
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
  $('version').textContent = 'VeltGuard v' + chrome.runtime.getManifest().version
  $('manage').onclick = () => { location.hash = 'protection' }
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
      a.download = 'veltguard-backup.json'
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
  $('add-list').onclick=()=>{
    const form=$('list-form')
    form.hidden=!form.hidden
    $('add-list').setAttribute('aria-expanded',String(!form.hidden))
    if (!form.hidden) $('sub-url').focus()
  }
  $('filter-search').oninput=()=>{
    document.dispatchEvent(new Event('filterSearch'))
    if (state) renderFilterLists(state.filters,state.settings)
  }
  $('expand-groups').onclick=()=>{
    const expand=!!$('builtin-filters').querySelector('details:not([open])')
    for (const el of $('builtin-filters').querySelectorAll('details')) el.open=expand
    openGroups.clear()
    if (expand) for (const id of Object.keys(filterGroups)) openGroups.add(id)
    updateExpandLabel()
  }
  $('enable-all-filters').onclick=()=>state && saveSelection([])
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
  if (state && !popup && changes.stats?.newValue && Object.keys(changes).length === 1) {
    chart(changes.stats.newValue)
    state.stats = changes.stats.newValue
    return
  }
  refresh()
})
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
await refresh()
