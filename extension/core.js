import {audioRules} from './audio-rules.js'
export const defaults = {
  audio:true, enabled:true, extended:true, twitch:true, twitchPreview:false, twitchBanner:false,
  ads:true, trackers:true, stripParams:true, beacons:true, antiAdblock:true, widgets:false,
  popups:true, cosmetic:true, annoyances:true,
  youtube:true, interstitials:true, strictPopups:true, scams:true, trustedSites:[],
  gpc:true, trimReferer:true, unwrapLinks:true, autoRejectCookies:true, nativeAds:true,
  socialTrackers:true, ytHideShorts:false, ytClean:false, sponsorBlock:false,
  webrtc:true, fingerprint:true, httpsUpgrade:true, blockAbTests:true, privacySandbox:true,
  thirdPartyFonts:false, thirdPartyFrames:false, thirdPartyMedia:false, thirdPartyScripts:false,
  groupRequests:true, showRequestUrls:false, logMode:'full', badgeMode:'count', pauseDuration:30, updateHours:24,
  autoUpdate:true, theme:'system', language:'auto', allowlist:[], blocked:[], disabledFilters:[], siteRules:[]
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

export const choices = {
  logMode:['full','domains','counts'], badgeMode:['count','off'],
  pauseDuration:[5,15,30,60,120], updateHours:[12,24,48,72],
  language:['auto','en','de','fr','es','it','pt_BR','nl','pl','ru','tr','ja','ko','zh_CN','ar']
}

export function applyPatch(settings, patch) {
  const next = {...settings}
  for (const [key,value] of Object.entries(patch)) {
    if (!Object.hasOwn(defaults,key)) throw Error('Unknown setting.')
    if (Object.hasOwn(choices,key)) {
      if (!choices[key].includes(value)) throw Error('Invalid setting.')
      next[key] = value
    } else if (Array.isArray(defaults[key])) {
      if (key === 'disabledFilters') {
        if (!Array.isArray(value) || value.length > 100 || !value.every(v => typeof v === 'string' && v.length <= 200))
          throw Error('Invalid filter selection.')
        next[key] = [...new Set(value)]
      } else if (key === 'siteRules') {
        if (!Array.isArray(value) || value.length > 500) throw Error('Limit is 500 per-site rules.')
        const clean = new Map()
        for (const raw of value) {
          if (typeof raw !== 'string') throw Error('Invalid per-site rule.')
          const m = /^([^>:]+)>([^>:]+):(allow|block)$/.exec(raw.trim())
          if (!m) throw Error('Invalid per-site rule.')
          clean.set(normalize(m[1]) + '>' + normalize(m[2]), m[3])
        }
        next[key] = Array.from(clean, ([pair, mode]) => pair + ':' + mode)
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
  '||bam.nr-data.net^', '||js-agent.newrelic.com^',
  '/_vercel/insights/', '/_vercel/speed-insights/', '/cdn-cgi/rum'
]

const cnameTrackerPaths = [
  {id:37, urlFilter:'/matomo.php?', resourceTypes:['image','xmlhttprequest','ping']},
  {id:38, urlFilter:'/piwik.php?', resourceTypes:['image','xmlhttprequest','ping']},
  {id:39, urlFilter:'/g/collect?v=2', resourceTypes:['image','xmlhttprequest','ping']},
  {id:40, urlFilter:'/b/ss/', resourceTypes:['image','xmlhttprequest','ping']},
  {id:53, urlFilter:'/mp/collect?', resourceTypes:['image','xmlhttprequest','ping']},
  {id:54, urlFilter:'/j/collect?', resourceTypes:['image','xmlhttprequest','ping']},
  {id:55, urlFilter:'/v1/t', domainType:'thirdParty', resourceTypes:['xmlhttprequest','ping']},
  {id:56, urlFilter:'/rum/v1/', resourceTypes:['xmlhttprequest','ping']},
  {id:57, urlFilter:'/analytics.php?', resourceTypes:['image','xmlhttprequest','ping']},
  {id:58, urlFilter:'/_plausible/api/event', resourceTypes:['xmlhttprequest','ping']}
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
  'utm_name','utm_reader','utm_source_platform','utm_creative_format','utm_marketing_tactic',
  'fbclid','fb_action_ids','fb_action_types','fb_source','fb_ref',
  'gclid','gbraid','wbraid','dclid','msclkid','mc_cid','mc_eid',
  'yclid','ymclid','_openstat','_hsenc','_hsmi','__hsfp','__hssc','__hstc',
  'igshid','ref_src','ref_url','vero_id','vero_conv',
  'ttclid','twclid','li_fat_id','ScCid','epik','sclid','srsltid',
  'mkt_tok','oly_enc_id','oly_anon_id','rb_clickid','wickedid',
  'pf_rd_p','pf_rd_r','pf_rd_s','pf_rd_t','pf_rd_i','pf_rd_m',
  'pd_rd_r','pd_rd_w','pd_rd_wg','trkCampaign',
  'sc_campaign','sc_channel','sc_content','sc_medium','sc_outcome','sc_geo','sc_country',
  'ga_source','ga_medium','ga_term','ga_content','ga_campaign','ga_place',
  'hsa_acc','hsa_cam','hsa_grp','hsa_ad','hsa_src','hsa_net','hsa_ver',
  'pk_campaign','pk_kwd','pk_source','pk_medium','pk_content',
  'mtm_campaign','mtm_kwd','mtm_source','mtm_medium','mtm_content',
  'icid','irclickid','irgwc','zanpid','is_from_webapp','sender_device',
  '_gl','_ga','hsCtaTracking','ad_id','adset_id','campaign_id','utm_cid','utm_referrer',
  'guccounter','guce_referrer','guce_referrer_sig','spm','scm'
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

export const resourceBlocks = [
  [31,'thirdPartyFonts','font'], [32,'thirdPartyFrames','sub_frame'],
  [33,'thirdPartyMedia','media'], [34,'thirdPartyScripts','script']
]
export const categories = {
  1:'ads',2:'trackers',3:'custom',5:'trackers',6:'ads',7:'extended',8:'ads',9:'scams',
  10:'popups',11:'custom',12:'trackers',14:'trackers',15:'trackers',16:'ads',17:'ads',20:'trackers',
  21:'extended',22:'extended',23:'ads',27:'trackers',28:'trackers',29:'ads',30:'ads',
  35:'ads',36:'ads',37:'trackers',38:'trackers',39:'trackers',40:'trackers',
  41:'ads',42:'trackers',43:'trackers',44:'trackers',45:'extended',46:'trackers',47:'extended',
  48:'ads',49:'ads',50:'ads',51:'ads',53:'trackers',54:'trackers',55:'trackers',56:'trackers',
  57:'trackers',58:'trackers',59:'ads',60:'ads',61:'trackers',62:'trackers',
  63:'trackers',64:'ads',65:'ads',66:'ads'
}
for (const [id] of resourceBlocks) categories[id] = 'custom'
audioRules.forEach((_,index)=>{ categories[400+index]='ads' })
trackingPaths.forEach((_,index)=>{ categories[100+index]='trackers' })
adPaths.forEach((_,index)=>{ categories[200+index]='ads' })
export const MAX_CUSTOM_PATHS = 200
export const MAX_SITE_RULES = 500
export const MAX_SUB_PATHS = 1200
export const MAX_SCOPED_ALLOW = 1200
// Keep legacy rule ids stable and reserve disjoint overflow ranges.
const siteAllowId = i => i < 200 ? 700+i : 3000+i
const siteBlockId = i => i < 200 ? 900+i : 3500+i
const adPathId = i => i < 500 ? 1100+i : 4000+i
const trackerPathId = i => 5200+i
const customAllowId = i => 6400+i
for (let i=0; i<MAX_CUSTOM_PATHS; i++) categories[500+i] = 'custom'
for (let i=0; i<MAX_SITE_RULES; i++) categories[siteBlockId(i)] = 'custom'
for (let i=0; i<MAX_SUB_PATHS; i++) {
  categories[adPathId(i)] = 'ads'
  categories[trackerPathId(i)] = 'trackers'
}
const nonBlockRuleIds = [4, 13, 18, 19, 24, 25, 26, 52]
for (let i=0; i<MAX_SITE_RULES; i++) nonBlockRuleIds.push(siteAllowId(i))
for (let i=0; i<MAX_CUSTOM_PATHS; i++) nonBlockRuleIds.push(customAllowId(i))
for (let i=0; i<MAX_SCOPED_ALLOW; i++) nonBlockRuleIds.push(1600+i)
export const allRuleIds = [...nonBlockRuleIds, ...Object.keys(categories).map(Number)]

function resolveLists(lists, disabledFilters=[]) {
  if (!lists.bySource || !disabledFilters.length) return lists
  const off = new Set(disabledFilters)
  const groups = {
    ads:new Set(), trackers:new Set(), extended:new Set(), scams:new Set(),
    popupHosts:new Set(), annoyances:new Set(), widgets:new Set(),
    adsThird:new Set(), trackersThird:new Set(), annoyancesThird:new Set(), allow:new Set()
  }
  const subPaths = []
  const scopedAllow = []
  for (const [title, entry] of Object.entries(lists.bySource)) {
    if (off.has(title)) continue
    for (const h of entry.domains || []) groups[entry.category]?.add(h)
    if (groups[entry.category+'Third']) for (const h of entry.third || []) groups[entry.category+'Third'].add(h)
    else if (entry.category === 'popupHosts') for (const h of entry.third || []) groups.popupHosts.add(h)
    for (const h of entry.allow || []) groups.allow.add(h)
    for (const p of entry.subPaths || []) if (subPaths.length < MAX_SUB_PATHS) subPaths.push(p)
    for (const a of entry.scopedAllow || []) if (scopedAllow.length < MAX_SCOPED_ALLOW) scopedAllow.push(a)
  }
  const out = {subPaths, scopedAllow}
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
  function block(id, domains, thirdParty=false, topDomains) {
    if (!domains?.length) return
    const condition = {requestDomains:domains}
    if (topDomains) condition.topDomains = topDomains
    if (thirdParty) condition.domainType = 'thirdParty'
    add(id,condition)
  }
  for (const [id,key,type] of resourceBlocks) {
    if (s[key]) add(id, {domainType:'thirdParty', resourceTypes:[type]})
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
      const imaCond = {urlFilter:'||imasdk.googleapis.com/js/sdkloader/ima3.js',resourceTypes:['script']}
      const apstagCond = {urlFilter:'||c.amazon-adsystem.com/aax2/apstag.js',resourceTypes:['script']}
      const adsbygoogleCond = {urlFilter:'||pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',resourceTypes:['script']}
      if (exempt.length) {
        gptCond.excludedTopDomains = exempt
        aaCond.excludedTopDomains = exempt
        imaCond.excludedTopDomains = exempt
        apstagCond.excludedTopDomains = exempt
        adsbygoogleCond.excludedTopDomains = exempt
      }
      rules.push({id:16,priority:5,condition:gptCond,action:{type:'redirect',redirect:{extensionPath:'/surrogates/gpt.js'}}})
      rules.push({id:17,priority:5,condition:aaCond,action:{type:'redirect',redirect:{extensionPath:'/surrogates/noop.js'}}})
      rules.push({id:35,priority:5,condition:imaCond,action:{type:'redirect',redirect:{extensionPath:'/surrogates/google-ima.js'}}})
      rules.push({id:36,priority:5,condition:apstagCond,action:{type:'redirect',redirect:{extensionPath:'/surrogates/amazon-apstag.js'}}})
      rules.push({id:41,priority:5,condition:adsbygoogleCond,action:{type:'redirect',redirect:{extensionPath:'/surrogates/adsbygoogle.js'}}})
      const extraAdSurrogates = [
        [48, '/prebid-ads.js', ['script'], '/surrogates/prebid-ads.js'],
        [49, '||widgets.outbrain.com/outbrain.js', ['script'], '/surrogates/outbrain-widget.js'],
        [50, '||pubads.g.doubleclick.net/gampad/ads', ['xmlhttprequest'], '/surrogates/noop-vast3.xml'],
        [51, '||pubads.g.doubleclick.net/gampad/live/ads', ['xmlhttprequest'], '/surrogates/noop-vmap1.xml'],
        [59, '||cdn.taboola.com/libtrc/*/loader.js', ['script'], '/surrogates/taboola.js'],
        [60, '||static.criteo.net/js/ld/publishertag.js', ['script'], '/surrogates/criteo.js'],
        [64, '||c1.popads.net/pop.js', ['script'], '/surrogates/popads.js'],
        [65, '||cdn.ampproject.org/v0/amp-ad-', ['script'], '/surrogates/ampproject.js'],
        [66, '||www.googletagservices.com/tag/js/gpt.js', ['script'], '/surrogates/googletagservices.js']
      ]
      for (const [id, urlFilter, resourceTypes, extensionPath] of extraAdSurrogates) {
        const cond = {urlFilter, resourceTypes}
        if (exempt.length) cond.excludedTopDomains = exempt
        rules.push({id, priority:5, condition:cond, action:{type:'redirect', redirect:{extensionPath}}})
      }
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
      'assets.mailerlite.com','mailchimp.com','app.convertkit.com',
      'browser-intake-datadoghq.com','browser-intake-datadoghq.eu','cdn.logrocket.io',
      'cdn.lr-ingest.io','r.lr-ingest.io','cdn.pendo.io','data.pendo.io','api.segment.io',
      'events.launchdarkly.com','t.contentsquare.net','c.contentsquare.net','cdn.quantummetric.com',
      'api.branch.io','api2.branch.io','metrics.icloud.com','telemetry.mozilla.org',
      'dc.services.visualstudio.com','in.appcenter.ms','api.amplitude.com','api.eu.amplitude.com',
      'in.logs.betterstack.com','o0.ingest.sentry.io','ingest.sentry.io','ingest.us.sentry.io',
      'ingest.de.sentry.io','plausible.io','analytics.umami.is','cdn.rudderlabs.com',
      'api.rudderlabs.com','cdn.mouseflow.com','tools.mouseflow.com','cdn.crazyegg.com',
      'script.crazyegg.com','static.ads-twitter.com','analytics.s3.amazonaws.com'])], true)
    trackingPaths.forEach((urlFilter,index)=>add(100+index,{urlFilter}))
    cnameTrackerPaths.forEach(({id,urlFilter,resourceTypes,domainType})=>{
      const cond = {urlFilter, resourceTypes}
      if (domainType) cond.domainType = domainType
      add(id, cond)
    })
    if (s.antiAdblock) {
      const trackerSurrogates = [
        [42, '||google-analytics.com/analytics.js', '/surrogates/analytics.js'],
        [43, '||googletagmanager.com/gtag/js', '/surrogates/gtag.js'],
        [44, '||sb.scorecardresearch.com/beacon.js', '/surrogates/scorecard.js'],
        [61, '||static.chartbeat.com/js/chartbeat.js', '/surrogates/chartbeat.js'],
        [62, '||connect.facebook.net/*/fbevents.js', '/surrogates/fb-sdk.js'],
        [63, '||secure.quantserve.com/quant.js', '/surrogates/quantserve.js']
      ]
      for (const [id, urlFilter, extensionPath] of trackerSurrogates) {
        const cond = {urlFilter, resourceTypes:['script']}
        if (exempt.length) cond.excludedTopDomains = exempt
        rules.push({id, priority:5, condition:cond, action:{type:'redirect', redirect:{extensionPath}}})
      }
    }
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
      // Only remove the share id on YouTube. Short keys may carry application state elsewhere.
      rules.push({id:46, priority:2, condition:{...condition,requestDomains:['youtube.com','youtu.be']},
        action:{type:'redirect',redirect:{transform:{queryTransform:{removeParams:[...trackingParams,'si']}}}}})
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
  if (s.fingerprint !== false) {
    const condition = {domainType:'thirdParty', resourceTypes:['script','image','xmlhttprequest','sub_frame','ping','font']}
    if (exempt.length) condition.excludedTopDomains = exempt
    rules.push({
      id:52, priority:3, condition,
      action:{type:'modifyHeaders', requestHeaders:[
        {header:'Sec-CH-UA-Full-Version-List', operation:'remove'},
        {header:'Sec-CH-UA-Model', operation:'remove'},
        {header:'Sec-CH-UA-Platform-Version', operation:'remove'},
        {header:'Sec-CH-UA-Arch', operation:'remove'},
        {header:'Sec-CH-UA-Bitness', operation:'remove'},
        {header:'Sec-CH-UA-Full-Version', operation:'remove'}
      ]}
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
    add(45, {urlFilter:'||accounts.google.com/gsi/iframe', domainType:'thirdParty', resourceTypes:['sub_frame']})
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
  const active = imports.filter(item=>item.enabled && !item.strictId)
  const strict = imports.filter(item=>item.enabled && item.strictId)
  if (strict.length) block(47, [...new Set(strict.flatMap(item=>item.domains))])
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
  const subPaths = (lists.subPaths || []).filter(p => (p.category === 'ads' && s.ads) || (p.category === 'trackers' && s.trackers)).slice(0, MAX_SUB_PATHS)
  subPaths.forEach((entry, index) => {
    const condition = {urlFilter: entry.urlFilter}
    if (entry.thirdParty) condition.domainType = 'thirdParty'
    if (entry.resourceTypes?.length) condition.resourceTypes = entry.resourceTypes
    if (entry.topDomains?.length) condition.topDomains = [...entry.topDomains]
    if (entry.excludedTopDomains?.length) condition.excludedTopDomains = [...entry.excludedTopDomains]
    add(entry.category === 'trackers' ? trackerPathId(index) : adPathId(index), condition)
  })
  const scopedAllow = (lists.scopedAllow || []).slice(0, MAX_SCOPED_ALLOW)
  scopedAllow.forEach((entry, index) => {
    if (s.blocked.some(b => entry.domain === b || entry.domain.endsWith('.' + b))) return
    const condition = {requestDomains:[entry.domain], topDomains:entry.topDomains}
    if (entry.thirdParty) condition.domainType = 'thirdParty'
    if (entry.excludedTopDomains?.length) condition.excludedTopDomains = entry.excludedTopDomains
    if (entry.resourceTypes?.length) condition.resourceTypes = entry.resourceTypes
    else condition.excludedResourceTypes = ['main_frame']
    rules.push({id:1600 + index, priority:4, action:{type:'allow'}, condition})
  })
  block(3, [...new Set([...s.blocked,...active.flatMap(i=>i.domains)])])
  block(11, [...new Set(active.flatMap(i=>i.third))],true)
  // Legacy profiles could enable more paths than the editor permits. Keep them bootable.
  const customPaths = active.flatMap(i=>i.paths || []).slice(0, MAX_CUSTOM_PATHS)
  customPaths.forEach((entry,index)=>{
    const condition = {urlFilter:entry.urlFilter}
    if (entry.thirdParty) condition.domainType = 'thirdParty'
    if (entry.resourceTypes?.length) condition.resourceTypes = entry.resourceTypes
    if (entry.topDomains?.length) condition.topDomains = [...entry.topDomains]
    if (entry.excludedTopDomains?.length) condition.excludedTopDomains = [...entry.excludedTopDomains]
    if (entry.allow) {
      if (!condition.resourceTypes) condition.excludedResourceTypes = ['main_frame']
      rules.push({id:customAllowId(index), priority:5, action:{type:'allow'}, condition})
    } else {
      add(500+index, condition)
    }
  })
  rules.push(...compileSiteRules(s, tempAllow))
  return rules
}

// Updating the per-site firewall never needs to reparse the subscription database.
export function isSiteRule(id) {
  return (id >= 700 && id < 1100) || (id >= 3200 && id < 3500) || (id >= 3700 && id < 4000)
}
export function compileSiteRules(s, tempAllow = []) {
  const rules = []
  if (!s.enabled) return rules
  const exempt = [...new Set([...s.allowlist, ...tempAllow])]
  const siteAllowMap = new Map()
  const siteBlockMap = new Map()
  for (const raw of s.siteRules || []) {
    const m = /^([^>:]+)>([^>:]+):(allow|block)$/.exec(raw)
    if (!m) continue
    const [, site, host, mode] = m
    if (exempt.some(d => site === d || site.endsWith('.' + d))) continue
    const target = mode === 'allow' ? siteAllowMap : siteBlockMap
    const set = target.get(site) || new Set()
    set.add(host)
    target.set(site, set)
  }
  for (const [type, groups, ruleId] of [['allow', siteAllowMap, siteAllowId], ['block', siteBlockMap, siteBlockId]]) {
    let index = 0
    for (const [site, hosts] of groups) {
      if (index >= MAX_SITE_RULES) throw Error('Too many site rules.')
      const condition = {domainType:'thirdParty', topDomains:[site], requestDomains:[...hosts], excludedResourceTypes:['main_frame']}
      if (exempt.length) condition.excludedTopDomains = exempt
      rules.push({id:ruleId(index++), priority:type === 'allow' ? 6 : 5, action:{type}, condition})
    }
  }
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
