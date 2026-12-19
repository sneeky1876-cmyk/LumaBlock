import {dateKey, normalize} from '../core.js'

const $ = id => document.getElementById(id)
const popup = document.body.classList.contains('popup')
const send = message => chrome.runtime.sendMessage(message)
const format = value => value.toLocaleString()
const short = new Intl.NumberFormat(undefined, {notation:'compact', maximumFractionDigits:1})
const labels = {ads:'Ads', trackers:'Trackers', popups:'Pop-ups', custom:'Custom', extended:'Extended', scams:'Scams'}
const keys = Object.keys(labels)
const sum = counts => keys.reduce((n,k) => n + (counts[k] || 0), 0)

const icons = {
  settings:'<circle cx="12" cy="12" r="3"/><path d="M10 2h4l.7 2.6 2.4 1.4 2.6-.6 2 3.4-1.9 2v2.4l1.9 2-2 3.4-2.6-.6-2.4 1.4L14 22h-4l-.7-2.6L6.9 18l-2.6.6-2-3.4 1.9-2v-2.4l-1.9-2 2-3.4 2.6.6 2.4-1.4z"/>',
  globe:'<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
  home:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  shield:'<path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M8 12l3 3 5-6"/>',
  refresh:'<path d="M20 5v6h-6M20 11a8 8 0 1 0-1 5"/>'
}
for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML('afterbegin', `<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${icons[el.dataset.icon]}</svg>`)
}

// Interleaved curves give the status banner depth at both toolbar and desktop sizes.
for (let i=0;i<42;i++) {
  const curve = document.createElementNS('http://www.w3.org/2000/svg','path')
  const y = 52 + i * 3
  curve.setAttribute('d',`M0 ${y} C 170 ${y-155} 200 ${245-i*3} 330 ${107-i*1.7} S 520 ${-94+i*6} 640 ${96+i*3}`)
  curve.setAttribute('stroke',i%3 ? '#4ce4be' : '#74caff')
  curve.setAttribute('stroke-opacity',0.17+Math.sin(i/41*Math.PI)*0.43)
  curve.setAttribute('fill','none')
  $('waves').append(curve)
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
  $('lifetime').textContent = (popup ? short.format(sum(stats.total)) : format(sum(stats.total))) + ' blocked' + (popup?' all time':'')
}

let tabId, state, timer, request = 0
function notify(message) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => $('toast').hidden = true, 4500)
}
async function refresh() {
  const ticket = ++request
  try {
    const next = await send({type:'state', tabId})
    if (ticket !== request) return
    if (next.error) throw Error(next.error)
    const {settings, host, allowedBy, tabCount, filters, stats} = next
    document.documentElement.dataset.theme = settings.theme
    document.body.classList.toggle('paused', !settings.enabled)
    $('status').textContent = settings.enabled ? 'Active' : 'Paused'
    for (const toggle of document.querySelectorAll('[data-toggle]')) {
      toggle.setAttribute('aria-checked', settings[toggle.dataset.toggle])
      toggle.disabled = false
    }
    if (JSON.stringify(state?.stats) !== JSON.stringify(stats)) chart(stats)
    if (popup) {
      $('host').textContent = $('host').title = host || 'Unavailable here'
      $('site').disabled = !settings.enabled || !host
      $('site').setAttribute('aria-checked', !!host && settings.enabled && !allowedBy)
      $('site-status').textContent = !host ? 'Open or reload a website' :
        !settings.enabled ? 'Global protection paused' : allowedBy ? 'Paused on ' + allowedBy :
        format(tabCount) + ' blocked in this tab'
    } else {
      $('today').textContent = new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})
      $('theme').value = settings.theme
      $('filters').textContent = format(filters.ads) + ' ad domains · ' + format(filters.trackers) + ' tracker domains'
      if (filters.counts) {
        $('filters').textContent += ' · ' + format(filters.extended) + ' extended domains'
        if (filters.scams!=null) $('filters').textContent += ' · ' + format(filters.scams) + ' scam domains'
        document.querySelector('summary').textContent = format(Object.keys(filters.counts).length) + ' subscriptions'
        if (state?.filters.updated !== filters.updated) {
          $('sources').replaceChildren()
          for (const [title,count] of Object.entries(filters.counts)) {
            const row = element('div',$('sources'),title,'row')
            element('b',row,format(count))
          }
        }
      }
      $('updated').textContent = filters.updated ? 'Last updated ' + new Date(filters.updated).toLocaleString() : 'Using bundled filters'
      $('error').hidden = !filters.error
      $('error').textContent = filters.error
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
    }
    state = next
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
  $('options').onclick = () => chrome.runtime.openOptionsPage()
  $('reload').onclick = async () => { await chrome.tabs.reload(tabId); window.close() }
  $('site').onclick = () => {
    const {host, allowedBy, settings:{allowlist}} = state
    if (allowedBy && host !== allowedBy && !confirm('Restore protection for ' + allowedBy + ' and its subdomains?')) return
    set({allowlist: allowedBy ? allowlist.filter(d => d !== allowedBy) : [...allowlist, host]})
  }
} else {
  const navigate = () => {
    const links = Array.from(document.querySelectorAll('nav a'))
    const active = links.find(a => a.hash === location.hash) || links[0]
    for (const link of links) {
      link.setAttribute('aria-current', link === active ? 'page' : 'false')
      $(link.hash.slice(1)).hidden = link !== active
    }
    $('hint').hidden = !['#protection','#rules'].includes(active.hash)
    window.scrollTo(0,0)
  }
  window.onhashchange = navigate
  navigate()
  $('version').textContent = 'LumaBlock v' + chrome.runtime.getManifest().version
  $('manage').onclick = () => { location.hash = 'protection' }
  $('theme').onchange = e => set({theme:e.target.value})
  $('reset').onclick = () => {
    if (confirm('Permanently clear your block counts?')) mutate({type:'reset'},'Statistics cleared')
  }
  $('update').onclick = async () => {
    $('update').disabled = true
    await mutate({type:'update'},'Filters updated')
    $('update').disabled = false
  }
  for (const form of document.forms) {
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
chrome.storage.local.onChanged.addListener(refresh)
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
await refresh()
