import {audioRules} from './audio-rules.js'
export const defaults = {
  audio:true, enabled:true, extended:true, twitch:true, twitchPreview:false, twitchBanner:false,
  ads:true, trackers:true, popups:true, cosmetic:true,
  youtube:true, interstitials:true, strictPopups:true, scams:true, trustedSites:[],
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

const trackingPaths = [
  '||facebook.com/tr^', '||connect.facebook.net/*/fbevents.js',
  '||vk.com/rtrg', '||youtube.com/api/stats/ads',
  '||linkedin.com/px/', '||tiktok.com/i18n/pixel/',
  '||googletagmanager.com/gtag/js', '||google.com/pagead/',
  '||bing.com/action/', '||reddit.com/rp.gif'
]

export const categories = {1:'ads',2:'trackers',3:'custom',5:'trackers',6:'ads',7:'extended',8:'ads',9:'scams',10:'popups'}
audioRules.forEach((_,index)=>{ categories[400+index]='ads' })
trackingPaths.forEach((_,index)=>{ categories[100+index]='trackers' })

export function compile(s, lists) {
  if (!s.enabled) return []
  const rules = []
  function add(id, condition) {
    condition.excludedResourceTypes = ['main_frame']
    if (s.allowlist.length) condition.excludedTopDomains = s.allowlist
    const priority = {extended:1,popups:2,ads:2,trackers:3,custom:4}[categories[id]]
    rules.push({id,priority,action:{type:'block'},condition})
  }
  function block(id, domains, thirdParty=false, topDomains) {
    if (!domains.length) return
    const condition = {requestDomains:domains}
    if (topDomains) condition.topDomains = topDomains
    if (thirdParty) condition.domainType = 'thirdParty'
    add(id,condition)
  }
  if (s.audio && s.ads) audioRules.forEach((condition,index)=>add(400+index,{...condition}))
  if (s.ads) {
    block(1, lists.ads)
    block(6, [...(lists.adsThird || []),'doubleclick.net','googlesyndication.com','ads.yahoo.com',
      'adservice.google.com','ads.twitter.com'], true)
  }
  if (s.trackers) {
    block(2, lists.trackers)
    block(5, [...(lists.trackersThird || []),'google-analytics.com','analytics.google.com','hotjar.com',
      'mouseflow.com','api.mixpanel.com','scorecardresearch.com',
      'analytics.twitter.com','snap.licdn.com','udc.yahoo.com','s.youtube.com',
      'eu.posthog.com','us.posthog.com','us.i.posthog.com','eu.i.posthog.com',
      'xp.apple.com','settings-win.data.microsoft.com','amoeba.web.roku.com',
      'a.klaviyo.com','static.klaviyo.com','appsflyer.com','adjust.com'], true)
    trackingPaths.forEach((urlFilter,index)=>add(100+index,{urlFilter}))
  }
  if (s.extended && s.ads && s.trackers && lists.extended) block(7, lists.extended)
  if (s.ads && s.twitch) block(8, ['ads.twitch.tv','amazon-adsystem.com','aaxads.com'],false,['twitch.tv'])
  if (s.popups && lists.popupHosts) block(10,lists.popupHosts,true)
  if (s.scams && lists.scams?.length) {
    const condition = {
      requestDomains:lists.scams,resourceTypes:['main_frame'],
      regexFilter:'^https?://(?:[^/]*@)?([a-z0-9.-]+)(?::[0-9]+)?(?:/.*)?$'
    }
    if (s.trustedSites.length) condition.excludedRequestDomains = s.trustedSites
    rules.push({id:9,priority:5,condition,action:{type:'redirect',redirect:{
      regexSubstitution:chrome.runtime.getURL('warning.html')+'#\\1'
    }}})
  }
  block(3, s.blocked)
  return rules
}

export const zero = () => ({ads:0,scams:0,extended:0,trackers:0,custom:0,popups:0})
export const emptyStats = () => ({total:zero(),days:{}})
export function dateKey(d) {
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function merge(stats, deltas) {
  for (const [key,counts] of Object.entries(deltas)) {
    const day = stats.days[key] ??= zero()
    for (const name in counts) {
      day[name] = (day[name] || 0) + counts[name]
      stats.total[name] = (stats.total[name] || 0) + counts[name]
    }
  }
  for (const key of Object.keys(stats.days).sort().slice(0,-30)) delete stats.days[key]
  return stats
}
