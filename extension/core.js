export const defaults = {
  enabled:true, ads:true, trackers:true, popups:true, cosmetic:true,
  autoUpdate:true, theme:'system', allowlist:[], blocked:[]
}

export function normalize(value) {
  if (typeof value !== 'string') throw Error('Enter a domain.')
  const input = value.trim().replace(/\.$/, '')
  if (!input || /[\s\\/:@?#%[\]]/.test(input)) throw Error('Enter just a domain, such as example.org.')
  let domain
  try { domain = new URL('https://' + input).hostname } catch {}
  if (!domain || domain.length > 253 || (domain !== 'localhost' && !domain.includes('.')) ||
      !domain.split('.').every(p => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p)))
    throw Error('Invalid domain. Use a hostname such as example.org.')
  return domain
}

export function applyPatch(settings, patch) {
  const next = {...settings}
  for (const [key,value] of Object.entries(patch)) {
    if (!Object.hasOwn(defaults,key)) throw Error('Unknown setting.')
    if (Array.isArray(defaults[key])) {
      if (!Array.isArray(value) || value.length > 2000) throw Error('Limit is 2,000 domains per list.')
      next[key] = [...new Set(value.map(normalize))]
    } else {
      if (key === 'theme' ? !['light','dark','system'].includes(value) : typeof value !== 'boolean')
        throw Error('Invalid setting.')
      next[key] = value
    }
  }
  return next
}

export function exception(host, settings) {
  return settings.allowlist.find(d => host === d || host.endsWith('.'+d)) || ''
}

export const categories = {1:'ads',2:'trackers',3:'custom',5:'trackers',6:'ads'}
export function compile(s, lists) {
  if (!s.enabled) return []
  const rules = []
  function block(id, domains, thirdParty=false) {
    if (!domains.length) return
    const condition = {requestDomains:domains,excludedResourceTypes:['main_frame']}
    if (thirdParty) condition.domainType = 'thirdParty'
    if (s.allowlist.length) condition.excludedTopDomains = s.allowlist
    const priority = {ads:1,trackers:2,custom:3}[categories[id]]
    rules.push({id,priority,action:{type:'block'},condition})
  }
  if (s.ads) {
    block(1, lists.ads)
    block(6, ['doubleclick.net','googlesyndication.com','ads.yahoo.com',
      'adservice.google.com','ads.twitter.com'], true)
  }
  if (s.trackers) {
    block(2, lists.trackers)
    block(5, ['google-analytics.com','analytics.google.com','hotjar.com',
      'mouseflow.com','api.mixpanel.com','scorecardresearch.com'], true)
  }
  block(3, s.blocked)
  return rules
}

export const zero = () => ({ads:0,trackers:0,custom:0,popups:0})
export const emptyStats = () => ({total:zero(),days:{}})
export function dateKey(d) {
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function merge(stats, deltas) {
  for (const [key,counts] of Object.entries(deltas)) {
    const day = stats.days[key] ??= zero()
    for (const name in counts) {
      day[name] += counts[name]
      stats.total[name] += counts[name]
    }
  }
  for (const key of Object.keys(stats.days).sort().slice(0,-30)) delete stats.days[key]
  return stats
}
