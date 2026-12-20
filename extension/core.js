import {audioRules} from './audio-rules.js'
export const defaults = {
  audio:true, enabled:true, extended:true, twitch:true, twitchPreview:false, twitchBanner:false,
  ads:true, trackers:true, stripParams:true, beacons:true, antiAdblock:true, widgets:false,
  popups:true, cosmetic:true, annoyances:true,
  youtube:true, interstitials:true, strictPopups:true, scams:true, trustedSites:[],
  gpc:true, trimReferer:true, unwrapLinks:true, autoRejectCookies:true, nativeAds:true,
  socialTrackers:true, ytHideShorts:false, ytClean:false, sponsorBlock:false,
  webrtc:true, fingerprint:true, httpsUpgrade:true, blockAbTests:true, privacySandbox:true,
  siteResources:[], pauseMinutes:15, autoUpdate:true, theme:'system', allowlist:[], blocked:[], disabledFilters:[]
}

export const presets = {
  minimal: {
    ads:true, trackers:true, extended:false, popups:true, strictPopups:false,
    scams:true, cosmetic:true, annoyances:false, interstitials:false,
    stripParams:true, beacons:false, antiAdblock:false, widgets:false,
    gpc:true, trimReferer:false, unwrapLinks:false, autoRejectCookies:false,
    nativeAds:false, socialTrackers:false, ytHideShorts:false, ytClean:false, sponsorBlock:false,
    webrtc:false, fingerprint:false, httpsUpgrade:true, blockAbTests:false, privacySandbox:false
  },
  standard: {
    ads:true, trackers:true, extended:true, popups:true, strictPopups:true,
    scams:true, cosmetic:true, annoyances:true, interstitials:true,
    stripParams:true, beacons:true, antiAdblock:true, widgets:false,
    gpc:true, trimReferer:true, unwrapLinks:true, autoRejectCookies:true,
    nativeAds:true, socialTrackers:true, ytHideShorts:false, ytClean:false, sponsorBlock:false,
    webrtc:true, fingerprint:true, httpsUpgrade:true, blockAbTests:true, privacySandbox:true
  },
  strict: {
    ads:true, trackers:true, extended:true, popups:true, strictPopups:true,
    scams:true, cosmetic:true, annoyances:true, interstitials:true,
    stripParams:true, beacons:true, antiAdblock:true, widgets:true,
    gpc:true, trimReferer:true, unwrapLinks:true, autoRejectCookies:true,
    nativeAds:true, socialTrackers:true, ytHideShorts:true, ytClean:true, sponsorBlock:false,
    webrtc:true, fingerprint:true, httpsUpgrade:true, blockAbTests:true, privacySandbox:true
  }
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

export const resourceTypes = {
  '3p-script':'script', '3p-frame':'sub_frame', '3p-media':'media',
  '3p-font':'font', '3p-image':'image', '3p-xhr':'xmlhttprequest'
}

export function parseResources(lines) {
  if (!Array.isArray(lines) || lines.length > 2000) throw Error('Limit is 2,000 lines.')
  const result = new Set()
  lines.forEach((line,i)=>{
    try {
      if (typeof line !== 'string' || line.length > 512) throw Error('Invalid rule.')
      if (!line.trim()) return
      const [host,type,action,...extra] = line.trim().split(/\s+/)
      if (!Object.hasOwn(resourceTypes,type) || action !== 'block' || extra.length)
        throw Error('Expected a rule like example.org 3p-script block')
      result.add(normalize(host)+' '+type+' block')
    } catch (error) { throw Error('Line '+(i+1)+' · '+error.message) }
  })
  return [...result]
}

export function applyPatch(settings, patch) {
  const next = {...settings}
  for (const [key,value] of Object.entries(patch)) {
    if (!Object.hasOwn(defaults,key)) throw Error('Unknown setting.')
    if (key === 'siteResources') {
      next[key] = parseResources(value)
    } else if (key === 'pauseMinutes') {
      if (![5,15,30,60,120].includes(value)) throw Error('Invalid pause duration.')
      next[key] = value
    } else if (Array.isArray(defaults[key])) {
      if (key === 'disabledFilters') {
        if (!Array.isArray(value) || value.length > 100 || !value.every(v => typeof v === 'string' && v.length <= 200))
          throw Error('Invalid filter selection.')
        next[key] = [...new Set(value)]
      } else {
        if (!Array.isArray(value) || value.length > 2000) throw Error('Limit is 2,000 domains per list.')
        next[key] = [...new Set(value.map(normalize))]
      }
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
  '||bing.com/action/', '||reddit.com/rp.gif',
  '||snapchat.com/p^', '||pinterest.com/ct.html',
  '||amazon-adsystem.com/aax2/', '||clarity.ms/tag/',
  '||bat.bing.com/bat.js', '||cdn.segment.com/analytics.js',
  '||sc-static.net/scevent.min.js', '||s.pinimg.com/ct/core.js',
  '||redditstatic.com/ads/', '||alb.reddit.com^', '||events.reddit.com^',
  '||events.redditmedia.com^', '||pixel-config.reddit.com^',
  '||googletagmanager.com/gtm.js', '||google-analytics.com/g/collect',
  '||google-analytics.com/j/collect', '||analytics.tiktok.com/i18n/pixel/',
  '||px.ads.linkedin.com^', '||tr.snapchat.com^', '||ct.pinterest.com^',
  '||t.co/i/adsct', '||analytics.twitter.com/i/adsct',
  '||static.ads-twitter.com/uwt.js', '||cdn.amplitude.com/libs/',
  '||api2.amplitude.com^', '||cdn.mxpnl.com/libs/',
  '||mc.yandex.ru/metrika/', '||static.hotjar.com/c/hotjar-',
  '||script.hotjar.com^', '||fullstory.com/s/fs.js',
  '||edge.fullstory.com/s/fs.js', '||rs.fullstory.com^',
  '||cdn.heapanalytics.com^', '||heapanalytics.com/h?',
  '||sb.scorecardresearch.com/beacon.js', '||pixel.quantserve.com/pixel',
  '||secure.quantserve.com/quant.js', '||cdn.taboola.com/libtrc/',
  '||trc.taboola.com^', '||widgets.outbrain.com/outbrain.js',
  '||log.outbrainimg.com^', '||browser.events.data.microsoft.com^',
  '||vortex.data.microsoft.com^', '||app-measurement.com/a',
  '||bam.nr-data.net^', '||js-agent.newrelic.com^'
]

const adPaths = [
  {urlFilter:'/ads.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/pagead.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/showads.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/adframe.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/popunder.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/ad_banner', domainType:'thirdParty', resourceTypes:['image','sub_frame','object','xmlhttprequest','other']},
  {urlFilter:'/ads_banner', domainType:'thirdParty', resourceTypes:['image','sub_frame','object','xmlhttprequest','other']},
  {urlFilter:'_ads_banner.', resourceTypes:['image','sub_frame','object','xmlhttprequest','other']},
  {urlFilter:'/adserver/', resourceTypes:['script','image','sub_frame','xmlhttprequest']},
  {urlFilter:'/advertisements/', domainType:'thirdParty', resourceTypes:['script','image','sub_frame','xmlhttprequest']},
  {urlFilter:'/banner_ads/', resourceTypes:['image','sub_frame','script']},
  {urlFilter:'/adsbygoogle.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/prebid.js^', resourceTypes:['script','xmlhttprequest']},
  {urlFilter:'/admanager.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/popads.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/advertisement.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/ad_script.js^', resourceTypes:['script','xmlhttprequest','sub_frame']},
  {urlFilter:'/adbanner.', domainType:'thirdParty', resourceTypes:['image','sub_frame','object','xmlhttprequest','other']},
  {urlFilter:'/ads/banner', domainType:'thirdParty', resourceTypes:['image','sub_frame','script','xmlhttprequest']},
  {urlFilter:'/sponsored_ad', domainType:'thirdParty', resourceTypes:['image','sub_frame','script','xmlhttprequest']}
]

export const trackingParams = [
  'utm_source','utm_medium','utm_campaign','utm_term','utm_content','utm_id',
  'fbclid','gclid','gbraid','wbraid','dclid','msclkid','mc_cid','mc_eid',
  'yclid','_hsenc','_hsmi','igshid','ref_src','ref_url','vero_id',
  'ttclid','twclid','li_fat_id','ScCid','epik','sclid','srsltid',
  'mkt_tok','oly_enc_id','oly_anon_id','rb_clickid','wickedid',
  '__hsfp','__hssc','__hstc'
]

const widgetDomains = [
  'widget.intercom.io','js.intercomcdn.com','js.driftt.com','static.zdassets.com',
  'client.crisp.chat','embed.tawk.to','cdn.livechatinc.com','connect.facebook.net',
  'platform.twitter.com'
]

const abTestDomains = [
  'sdk.split.io','streaming.split.io','cdn.split.io',
  'stream.launchdarkly.com','mobile.launchdarkly.com','app.launchdarkly.com',
  'cdn.configcat.com','cdn-eu.configcat.com',
  'edge.api.flagsmith.com','api.flagsmith.com'
]

const socialTrackerDomains = [
  'connect.facebook.net','graph.facebook.com','staticxx.facebook.com',
  'platform.twitter.com','platform.instagram.com','widgets.pinterest.com',
  'plus.google.com','st-widget.s3.amazonaws.com'
]

export const categories = {
  1:'ads',2:'trackers',3:'custom',5:'trackers',6:'ads',7:'extended',8:'ads',9:'scams',
  10:'popups',11:'custom',12:'trackers',14:'trackers',15:'trackers',16:'ads',17:'ads',20:'trackers',
  21:'extended',22:'extended',23:'ads',27:'trackers',28:'trackers',29:'ads',30:'ads'
}
audioRules.forEach((_,index)=>{ categories[400+index]='ads' })
trackingPaths.forEach((_,index)=>{ categories[100+index]='trackers' })
adPaths.forEach((_,index)=>{ categories[200+index]='ads' })
export const MAX_CUSTOM_PATHS = 200
for (let i=0; i<MAX_CUSTOM_PATHS; i++) categories[500+i] = 'custom'
Object.keys(resourceTypes).forEach((_,i)=>{ categories[700+i]='custom' })
export const allRuleIds = [4, 13, 18, 19, 24, 25, 26, ...Object.keys(categories).map(Number)]

function resolveLists(lists, disabledFilters=[]) {
  if (!lists.bySource || !disabledFilters.length) return lists
  const off = new Set(disabledFilters)
  const groups = {
    ads:new Set(), trackers:new Set(), extended:new Set(), scams:new Set(),
    popupHosts:new Set(), annoyances:new Set(), widgets:new Set(),
    adsThird:new Set(), trackersThird:new Set(), annoyancesThird:new Set(), allow:new Set()
  }
  for (const [title, entry] of Object.entries(lists.bySource)) {
    if (off.has(title)) continue
    for (const h of entry.domains || []) groups[entry.category]?.add(h)
    if (groups[entry.category+'Third']) for (const h of entry.third || []) groups[entry.category+'Third'].add(h)
    else if (entry.category === 'popupHosts') for (const h of entry.third || []) groups.popupHosts.add(h)
    for (const h of entry.allow || []) groups.allow.add(h)
  }
  const out = {}
  const seen = new Set()
  for (const [key, set] of Object.entries(groups)) {
    out[key] = [...set].filter(h => key==='scams' || key==='allow' || !seen.has(h))
    if (key==='ads' || key==='trackers') for (const h of set) seen.add(h)
  }
  return out
}

export function compile(s, rawLists, imports=[], tempAllow=[]) {
  if (!s.enabled) return []
  const lists = resolveLists(rawLists, s.disabledFilters)
  const rules = []
  const exempt = [...new Set([...s.allowlist, ...tempAllow])]
  function add(id, condition) {
    if (!condition.resourceTypes) condition.excludedResourceTypes = ['main_frame']
    else delete condition.excludedResourceTypes
    if (exempt.length) {
      if (condition.topDomains) {
        condition.topDomains = condition.topDomains.filter(d => !exempt.some(e => d === e || d.endsWith('.' + e)))
        if (!condition.topDomains.length) return
      }
      condition.excludedTopDomains = condition.excludedTopDomains
        ? [...new Set([...condition.excludedTopDomains, ...exempt])]
        : exempt
    }
    const priority = {extended:2,popups:3,ads:3,trackers:4,custom:5}[categories[id]]
    rules.push({id,priority,action:{type:'block'},condition})
  }
  Object.entries(resourceTypes).forEach(([type,resource],i)=>{
    const hosts = (s.siteResources || []).filter(line=>line.endsWith(' '+type+' block')).map(line=>line.split(' ')[0])
    if (hosts.length) add(700+i,{topDomains:hosts,domainType:'thirdParty',resourceTypes:[resource]})
  })
  function block(id, domains, thirdParty=false, topDomains) {
    if (!domains?.length) return
    const condition = {requestDomains:domains}
    if (topDomains) condition.topDomains = topDomains
    if (thirdParty) condition.domainType = 'thirdParty'
    add(id,condition)
  }
  if (s.audio && s.ads) audioRules.forEach((condition,index)=>add(400+index,{...condition}))
  if (s.ads) {
    block(1, lists.ads)
    block(6, [...new Set([...(lists.adsThird || []),'doubleclick.net','googlesyndication.com','ads.yahoo.com',
      'adservice.google.com','ads.twitter.com',
      'adeventtracker.spotify.com','ads.spotify.com','ads-fa.spotify.com','pixel.spotify.com',
      'pixel.byspotify.com','adstudio-assets.scdn.co','adxcel.com','amillionads.com',
      'adnxs.com','criteo.com','pubmatic.com','rubiconproject.com','openx.net','casalemedia.com',
      'outbrain.com','taboola.com','popads.net','popcash.net',
      'dai.google.com','cd.connatix.com','vid.connatix.com'])], true)
    adPaths.forEach((entry,index)=>add(200+index,{...entry}))
    add(23, {
      requestDomains:['redirector.googlevideo.com'],
      excludedInitiatorDomains:['youtube.com','youtube-nocookie.com','googlevideo.com']
    })
    add(29, {
      requestDomains:['f.vimeocdn.com'],
      domainType:'thirdParty',
      excludedInitiatorDomains:['vimeo.com','player.vimeo.com'],
      excludedTopDomains:[...new Set(['vimeo.com', ...exempt])]
    })
    add(30, {
      requestDomains:['cdn.jwplayer.com'],
      domainType:'thirdParty',
      resourceTypes:['xmlhttprequest','image','ping']
    })
    if (s.antiAdblock) {
      const gptCond = {urlFilter:'||securepubads.g.doubleclick.net/tag/js/gpt.js',resourceTypes:['script']}
      const aaCond = {requestDomains:['fundingchoicesmessages.google.com','getadmiral.com','functionalclam.com','blockadblock.com'],resourceTypes:['script']}
      if (exempt.length) {
        gptCond.excludedTopDomains = exempt
        aaCond.excludedTopDomains = exempt
      }
      rules.push({id:16,priority:5,condition:gptCond,action:{type:'redirect',redirect:{extensionPath:'/surrogates/gpt.js'}}})
      rules.push({id:17,priority:5,condition:aaCond,action:{type:'redirect',redirect:{extensionPath:'/surrogates/noop.js'}}})
    }
  }
  if (s.trackers) {
    block(2, lists.trackers)
    block(5, [...new Set([...(lists.trackersThird || []),'google-analytics.com','analytics.google.com','hotjar.com',
      'mouseflow.com','api.mixpanel.com','scorecardresearch.com',
      'analytics.twitter.com','snap.licdn.com','udc.yahoo.com','s.youtube.com',
      'eu.posthog.com','us.posthog.com','us.i.posthog.com','eu.i.posthog.com',
      'xp.apple.com','settings-win.data.microsoft.com','amoeba.web.roku.com',
      'a.klaviyo.com','static.klaviyo.com','appsflyer.com','adjust.com','analytics.spotify.com',
      'coinhive.com','coin-hive.com','authedmine.com','cryptoloot.pro','crypto-loot.com',
      'minero.cc','webminepool.com','hostingcloud.racing','cpu.js.org',
      'trackjs.com','api.honeybadger.io','js.honeybadger.io',
      'tags.tiqcdn.com','app.link','tagmanager.google.com','metrika.yandex.com','fresnel.vimeocdn.com',
      'clientservices.googleapis.com','api.impact.com','impact.com',
      'click.mailchimp.com','click.mailerlite.com','open.convertkit.com',
      'clicks.aweber.com','pixel.aweber.com','pi.pardot.com',
      'cdn.onesignal.com','api.onesignal.com','email.mailgun.net','mandrillapp.com',
      'assets.mailerlite.com','mailchimp.com','app.convertkit.com'])], true)
    trackingPaths.forEach((urlFilter,index)=>add(100+index,{urlFilter}))
    if (s.socialTrackers) {
      block(20, socialTrackerDomains, true)
      const redditCond = {
        requestDomains:['redditmedia.com'],
        domainType:'thirdParty',
        excludedTopDomains:[...new Set(['reddit.com','redd.it', ...exempt])]
      }
      add(28, redditCond)
    }
    if (s.stripParams) {
      const condition = {resourceTypes:['main_frame','sub_frame']}
      if (exempt.length) condition.excludedTopDomains = exempt
      rules.push({
        id:12, priority:1, condition,
        action:{type:'redirect',redirect:{transform:{queryTransform:{removeParams:trackingParams}}}}
      })
    }
    if (s.beacons) {
      add(14, {domainType:'thirdParty', resourceTypes:['ping']})
    }
    if (s.trimReferer) {
      const condition = {domainType:'thirdParty', resourceTypes:['script','image','xmlhttprequest','ping']}
      if (exempt.length) condition.excludedTopDomains = exempt
      rules.push({
        id:19, priority:3, condition,
        action:{type:'modifyHeaders', requestHeaders:[{header:'Referer', operation:'remove'}]}
      })
    }
    if (s.audio) {
      for (const [id, urlFilter] of [[24,'||podscribe.com/rss/'],[25,'||mgln.ai/e/']]) {
        const condition = {topDomains:['open.spotify.com'], urlFilter, resourceTypes:['media']}
        if (exempt.length) condition.excludedTopDomains = exempt
        rules.push({id, priority:4, action:{type:'allow'}, condition})
      }
    }
  }
  if (s.gpc) {
    const condition = {resourceTypes:['main_frame','sub_frame','xmlhttprequest']}
    if (exempt.length) condition.excludedTopDomains = exempt
    rules.push({
      id:18, priority:3, condition,
      action:{type:'modifyHeaders', requestHeaders:[{header:'Sec-GPC', operation:'set', value:'1'}]}
    })
  }
  if (s.httpsUpgrade) {
    const condition = {
      regexFilter:'^http://[^/:]+(?:/.*)?$',
      resourceTypes:['main_frame'],
      excludedRequestDomains:['localhost','127.0.0.1','test','local','internal','lan']
    }
    if (exempt.length) condition.excludedTopDomains = exempt
    rules.push({id:26, priority:2, action:{type:'upgradeScheme'}, condition})
  }
  if (s.widgets) {
    block(15, [...new Set([...widgetDomains, ...(lists.widgets || [])])], true)
  }
  if (s.blockAbTests && s.trackers) {
    block(27, abTestDomains, true)
  }
  if (s.extended && s.ads && s.trackers && lists.extended) block(7, lists.extended)
  if (s.ads && s.twitch) block(8, ['ads.twitch.tv','amazon-adsystem.com','aaxads.com'],false,['twitch.tv'])
  if (s.popups && lists.popupHosts) block(10,lists.popupHosts,true)
  if (s.annoyances) {
    block(21, lists.annoyances)
    block(22, [...new Set([...(lists.annoyancesThird || []), 'wrapper-api.sp-prod.net', 'cookies-data.onetrust.io'])], true)
  }
  if (s.scams && lists.scams?.length) {
    const condition = {
      requestDomains:lists.scams,resourceTypes:['main_frame'],
      regexFilter:'^https?://(?:[^/]*@)?([a-z0-9.-]+)(?::[0-9]+)?(?:/.*)?$'
    }
    if (s.trustedSites.length) condition.excludedRequestDomains = s.trustedSites
    rules.push({id:9,priority:6,condition,action:{type:'redirect',redirect:{
      regexSubstitution:chrome.runtime.getURL('warning.html')+'#\\1'
    }}})
  }
  const active = imports.filter(item=>item.enabled)
  const allowedDomains = [...new Set([...(lists.allow || []), ...active.flatMap(i=>i.allow || [])])]
    .filter(d=>!s.blocked.some(b=>d===b || d.endsWith('.'+b)))
  if (allowedDomains.length) {
    const allowCond = {requestDomains:allowedDomains,excludedResourceTypes:['main_frame']}
    if (s.blocked.length) allowCond.excludedRequestDomains = s.blocked
    rules.push({
      id:13, priority:4,
      action:{type:'allow'},
      condition:allowCond
    })
  }
  block(3, [...new Set([...s.blocked,...active.flatMap(i=>i.domains)])])
  block(11, [...new Set(active.flatMap(i=>i.third))],true)
  const customPaths = active.flatMap(i=>i.paths || []).slice(0, MAX_CUSTOM_PATHS)
  customPaths.forEach((entry,index)=>{
    const condition = {urlFilter:entry.urlFilter}
    if (entry.thirdParty) condition.domainType = 'thirdParty'
    if (entry.resourceTypes?.length) condition.resourceTypes = entry.resourceTypes
    add(500+index, condition)
  })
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
