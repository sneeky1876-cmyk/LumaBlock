import test from 'node:test'
import assert from 'node:assert/strict'
import {allRuleIds,applyPatch,categories,compile,defaults,emptyStats,merge,dateKey,normalize,exception,presets} from '../extension/core.js'
import {parseList} from '../extension/imports.js'

test('normalize IDNs and deduplicate, disallow paths and wildcard syntax',()=>{
  const settings = applyPatch(defaults,{allowlist:['  EXAMPLE.org.','example.org','bücher.de']})
  assert.deepEqual(settings.allowlist,['example.org','xn--bcher-kva.de'])
  assert.equal(exception('a.example.org',settings),'example.org')
  assert.equal(exception('notexample.org',settings),'')
  for (const bad of [null,'','*.foo.test','a.b:80','http://a.b','a.b/','a.b?x','a@b.c','a..b','com','-abc.test'])
    assert.throws(()=>normalize(bad))
})
test('invalid patches cannot alter defaults',()=>{
  for (const patch of [{ads:1},{theme:'wrong'},{unknown:true},{blocked:Array(2001).fill('example.org')}])
    assert.throws(()=>applyPatch(defaults,patch))
  assert.equal(defaults.ads,true)
  assert.deepEqual(defaults.blocked,[])
})
test('network rules honor global and category switches and scope exceptions to top frame',()=>{
  const lists={ads:['a.test'],trackers:['b.test']}
  const s={...defaults,blocked:['c.test'],allowlist:['site.test']}
  assert.deepEqual(compile({...s,enabled:false},lists),[])
  const rules=compile(s,lists)
  assert.ok(rules.some(rule=>rule.condition.urlFilter==='||facebook.com/tr^'))
  assert.ok(rules.some(rule=>rule.condition.topDomains?.includes('twitch.tv')))
  for(const {action,condition} of rules) {
    assert.ok(s.allowlist.every(d => condition.excludedTopDomains?.includes(d)))
    if (action.type==='block') {
      if (condition.resourceTypes) assert.ok(!condition.resourceTypes.includes('main_frame') && !condition.excludedResourceTypes)
      else assert.deepEqual(condition.excludedResourceTypes,['main_frame'])
    }
  }
  assert.ok(rules.some(rule=>rule.id===12 && rule.action.redirect?.transform?.queryTransform?.removeParams?.includes('fbclid')))
  assert.deepEqual(compile({...s,ads:false,trackers:false,annoyances:false},lists).map(r=>r.id),[18,52,26,3])
  assert.deepEqual(compile({...s,ads:false,trackers:false,annoyances:false,gpc:false,fingerprint:false,httpsUpgrade:false},lists).map(r=>r.id),[3])
  const withAllow = compile(s,{...lists,allow:['ok.test']},[],['temp.test'])
  const allowRule = withAllow.find(r=>r.id===13)
  assert.equal(allowRule.action.type,'allow')
  assert.deepEqual(allowRule.condition.requestDomains,['ok.test'])
  assert.ok(withAllow.find(r=>r.id===1).condition.excludedTopDomains.includes('temp.test'))
  assert.ok(rules.some(r=>r.id===14 && r.condition.resourceTypes?.includes('ping')))
  assert.ok(rules.some(r=>r.id===16 && r.action.redirect?.extensionPath==='/surrogates/gpt.js'))
  const perSource = compile({...s,disabledFilters:['ListA']},{
    bySource:{ListA:{category:'ads',domains:['a.test']},ListB:{category:'ads',domains:['b.test']}}
  })
  assert.deepEqual(perSource.find(r=>r.id===1).condition.requestDomains,['b.test'])
})
test('v0.13 defaults, presets, privacy headers, social/reddit/spotify rules',()=>{
  for (const key of ['gpc','trimReferer','unwrapLinks','autoRejectCookies','nativeAds','socialTrackers'])
    assert.equal(defaults[key], true)
  for (const key of ['ytHideShorts','ytClean','sponsorBlock'])
    assert.equal(defaults[key], false)
  for (const name of ['minimal','standard','strict']) {
    const applied = applyPatch(defaults, presets[name])
    assert.equal(applied.enabled, true)
  }
  assert.equal(presets.strict.widgets, true)
  assert.equal(presets.minimal.nativeAds, false)

  const s = {...defaults, allowlist:['site.test']}
  const rules = compile(s, {ads:['a.test'], trackers:['b.test']})

  // Rule 18: GPC modifyHeaders, not counted in categories
  const gpc = rules.find(r=>r.id===18)
  assert.equal(gpc.action.type, 'modifyHeaders')
  assert.deepEqual(gpc.action.requestHeaders, [{header:'Sec-GPC', operation:'set', value:'1'}])
  assert.deepEqual(gpc.condition.resourceTypes, ['main_frame','sub_frame','xmlhttprequest'])
  assert.deepEqual(gpc.condition.excludedTopDomains, ['site.test'])
  assert.equal(categories[18], undefined)
  assert.ok(allRuleIds.includes(18))
  assert.ok(!compile({...s, gpc:false}, {}).some(r=>r.id===18))

  // Rule 19: trimReferer modifyHeaders, thirdParty, never main_frame, not counted in categories
  const ref = rules.find(r=>r.id===19)
  assert.equal(ref.action.type, 'modifyHeaders')
  assert.deepEqual(ref.action.requestHeaders, [{header:'Referer', operation:'remove'}])
  assert.equal(ref.condition.domainType, 'thirdParty')
  assert.ok(!ref.condition.resourceTypes.includes('main_frame'))
  assert.deepEqual(ref.condition.excludedTopDomains, ['site.test'])
  assert.equal(categories[19], undefined)
  assert.ok(allRuleIds.includes(19))
  assert.ok(!compile({...s, trimReferer:false}, {}).some(r=>r.id===19))

  // Rule 20 & 28: Social trackers gated on trackers && socialTrackers
  const fbSdk = rules.find(r=>r.id===20)
  assert.ok(fbSdk.condition.requestDomains.includes('connect.facebook.net'))
  assert.ok(fbSdk.condition.requestDomains.includes('graph.facebook.com'))
  assert.ok(fbSdk.condition.requestDomains.includes('platform.twitter.com'))
  assert.equal(fbSdk.condition.domainType, 'thirdParty')
  assert.equal(categories[20], 'trackers')
  assert.ok(!compile({...s, socialTrackers:false}, {}).some(r=>r.id===20 || r.id===28))

  // Reddit Pixel rules
  for (const pat of ['||redditstatic.com/ads/','||alb.reddit.com^','||events.reddit.com^','||events.redditmedia.com^','||pixel-config.reddit.com^']) {
    assert.ok(rules.some(r=>r.condition.urlFilter===pat), 'Missing Reddit Pixel rule: '+pat)
  }

  // Spotify ad hosts & paths work without topDomains lock
  for (const pat of ['||spotify.com/ad-logic/','||spotify.com/ads/','||spotify.com/sponsorship/','||spotify.com/ads-api/']) {
    const r = rules.find(rule=>rule.condition.urlFilter===pat)
    assert.ok(r, 'Missing Spotify rule: '+pat)
    assert.equal(r.condition.topDomains, undefined)
  }
  const spotifyHostRule = rules.find(r=>r.id>=400 && r.id<500 && r.condition.requestDomains?.includes('adeventtracker.spotify.com'))
  assert.ok(spotifyHostRule)
  for (const host of ['adeventtracker.spotify.com','ads.spotify.com','ads-fa.spotify.com','pixel.spotify.com','analytics.spotify.com','pixel.byspotify.com','adstudio-assets.scdn.co','adxcel.com','amillionads.com']) {
    assert.ok(spotifyHostRule.condition.requestDomains.includes(host))
  }
  for (const pat of ['||spotifycdn.com/audio/','||scdn.co/audio/','||scdn.co/mp3/','||audio-ak-spotify-com.akamaized.net/audio/']) {
    const r = rules.find(rule=>rule.condition.urlFilter===pat)
    assert.ok(r, 'Missing Spotify $media ad rule: '+pat)
    assert.deepEqual(r.condition.topDomains, ['open.spotify.com'])
    assert.deepEqual(r.condition.resourceTypes, ['media'])
    assert.equal(r.condition.excludedResourceTypes, undefined)
  }
  for (const pat of ['||scdn.co/mp3-ad/','||spotify.com/gabo-receiver-service/public/v3/events','||spotify.com/gabo-receiver-service/v3/events','||spotifycdn.com/cdn/js/retargeting-pixels.']) {
    assert.ok(rules.some(rule=>rule.condition.urlFilter===pat), 'Missing Spotify rule: '+pat)
  }
  const wlRule = rules.find(rule=>rule.condition.urlFilter==='||wl.spotify.com/ss/o/')
  assert.ok(wlRule && wlRule.condition.resourceTypes.includes('image'))
  assert.ok(rules.some(rule=>rule.id>=400 && rule.condition.requestDomains?.includes('2mdn.net') && rule.condition.resourceTypes?.includes('media')))
})
test('v0.14 DNR invariants, annoyances, redirector.googlevideo.com, expanded audio & tracker rules',()=>{
  const richLists = {
    ads:['a.test'], trackers:['b.test'], extended:['e.test'], popupHosts:['p.test'],
    annoyances:['annoy.test'], annoyancesThird:['cookie3p.test'], allow:['ok.test'],
    bySource:{
      ListA:{category:'annoyances',domains:['annoy1.test'],third:['c1.test']},
      ListB:{category:'annoyances',domains:['annoy2.test'],third:['c2.test']},
      PopList:{category:'popupHosts',domains:['pop1.test'],third:['pop3p.test']}
    }
  }
  const imports = [{
    enabled:true, domains:['imp.test'], third:['imp3.test'], allow:['impok.test'],
    paths:[{urlFilter:'||custom.test/ad.js',thirdParty:true,resourceTypes:['script']}]
  }]
  // Invariants across all presets
  for (const name of ['minimal','standard','strict']) {
    const s = {...applyPatch(defaults, presets[name]), allowlist:['site.test'], blocked:['blk.test']}
    const rules = compile(s, richLists, imports, ['temp.test'])
    const ids = new Set()
    for (const rule of rules) {
      assert.ok(Number.isInteger(rule.id) && allRuleIds.includes(rule.id), 'Unregistered rule ID: '+rule.id)
      assert.ok(!ids.has(rule.id), 'Duplicate rule ID: '+rule.id)
      ids.add(rule.id)
      assert.ok(Number.isInteger(rule.priority) && rule.priority >= 1, 'Invalid priority on rule '+rule.id)
      assert.ok(!(rule.condition.resourceTypes && rule.condition.excludedResourceTypes),
        'Rule '+rule.id+' sets both resourceTypes and excludedResourceTypes')
    }
  }

  // Rule 23: redirector.googlevideo.com blocks third-party testers while excluding YouTube initiators
  const rules = compile({...defaults, allowlist:['site.test']}, richLists, [], ['temp.test'])
  const ytRedir = rules.find(r=>r.id===23)
  assert.ok(ytRedir)
  assert.deepEqual(ytRedir.condition.requestDomains, ['redirector.googlevideo.com'])
  assert.deepEqual(ytRedir.condition.excludedInitiatorDomains, ['youtube.com','youtube-nocookie.com','googlevideo.com'])
  assert.deepEqual(ytRedir.condition.excludedTopDomains, ['site.test','temp.test'])
  assert.equal(categories[23], 'ads')
  assert.ok(!compile({...defaults, ads:false}, richLists).some(r=>r.id===23))

  // Rules 21 & 22: annoyances gated on s.annoyances and disabledFilters
  assert.deepEqual(rules.find(r=>r.id===21).condition.requestDomains, ['annoy.test'])
  assert.ok(rules.find(r=>r.id===22).condition.requestDomains.includes('cookie3p.test'))
  assert.ok(rules.find(r=>r.id===22).condition.requestDomains.includes('wrapper-api.sp-prod.net'))
  assert.ok(rules.find(r=>r.id===22).condition.requestDomains.includes('cookies-data.onetrust.io'))
  assert.equal(rules.find(r=>r.id===22).condition.domainType, 'thirdParty')
  assert.ok(!compile({...defaults, annoyances:false}, richLists).some(r=>r.id===21 || r.id===22))
  const filtered = compile({...defaults, disabledFilters:['ListA']}, richLists)
  assert.deepEqual(filtered.find(r=>r.id===21).condition.requestDomains, ['annoy2.test'])
  assert.ok(filtered.find(r=>r.id===22).condition.requestDomains.includes('c2.test'))
  assert.ok(!filtered.find(r=>r.id===22).condition.requestDomains.includes('c1.test'))
  assert.ok(filtered.find(r=>r.id===10).condition.requestDomains.includes('pop3p.test'))

  // Audio rules backward compat (400 & 401) + expanded platforms without shared CDNs
  const r400 = rules.find(r=>r.id===400)
  const r401 = rules.find(r=>r.id===401)
  assert.equal(r400.condition.urlFilter, '||spotify.com/ad-logic/')
  assert.equal(r401.condition.urlFilter, '||soundcloud.com/audio-ads^')
  assert.deepEqual(r401.condition.topDomains, ['soundcloud.com'])
  const audioCompiled = rules.filter(r=>r.id>=400 && r.id<500)
  for (const host of ['iheart.com','tunein.com','deezer.com','pandora.com','music.youtube.com','soundcloud.com']) {
    assert.ok(audioCompiled.some(r=>r.condition.topDomains?.includes(host)), 'Missing audio coverage for '+host)
  }
  for (const cdn of ['scdn.co','sndcdn.com','dzcdn.net','p-cdn.us','googlevideo.com']) {
    assert.ok(!audioCompiled.some(r=>r.condition.requestDomains?.includes(cdn)), 'Shared CDN must not be in audioRules: '+cdn)
  }

  // Expanded tracking paths, ad paths & params
  assert.ok(rules.some(r=>r.condition.urlFilter==='||t.co/i/adsct'))
  assert.ok(rules.some(r=>r.condition.urlFilter==='/adsbygoogle.js^'))
  assert.ok(rules.find(r=>r.id===12).action.redirect.transform.queryTransform.removeParams.includes('ttclid'))

  // Priority hierarchy (stripParams < extended < ads/popups < trackers/allow < custom/antiAdblock < scams)
  const stripRule = rules.find(r=>r.id===12)
  assert.equal(stripRule.priority, 1)
  for (const r of rules) {
    if (r.action.type === 'block') assert.ok(r.priority > stripRule.priority, 'Block rule '+r.id+' must beat stripParams')
  }
  const withBlockedSub = compile({...defaults, blocked:['ads.example.com']}, {ads:['a.test'], allow:['example.com']})
  const allowRule = withBlockedSub.find(r=>r.id===13)
  const customRule = withBlockedSub.find(r=>r.id===3)
  assert.equal(allowRule.priority, 4)
  assert.equal(customRule.priority, 5)
  assert.deepEqual(allowRule.condition.excludedRequestDomains, ['ads.example.com'])
  assert.ok(audioCompiled.some(r=>r.condition.urlFilter==='||deezer.com/ajax/gw-light.php*method=ad.'))

  // Spotify podcast media allow rules (24 & 25, uBO filters-2020)
  for (const [id, pat] of [[24,'||podscribe.com/rss/'],[25,'||mgln.ai/e/']]) {
    const r = rules.find(rule=>rule.id===id)
    assert.ok(r, 'Missing Spotify podcast allow rule '+id)
    assert.equal(r.action.type, 'allow')
    assert.equal(r.priority, 4)
    assert.equal(r.condition.urlFilter, pat)
    assert.deepEqual(r.condition.topDomains, ['open.spotify.com'])
    assert.deepEqual(r.condition.resourceTypes, ['media'])
    assert.equal(categories[id], undefined)
    assert.ok(allRuleIds.includes(id))
  }
  assert.ok(!compile({...defaults, audio:false}, richLists).some(r=>r.id===24 || r.id===25))

  // Parent allowlist domain must override subdomain-scoped topDomains rules (Chromium longest-match fix)
  const spExempt = compile({...defaults, allowlist:['spotify.com','youtube.com','pandora.com']}, richLists)
  assert.ok(!spExempt.some(r=>r.action.type==='block' && r.condition.topDomains?.includes('open.spotify.com')))
  assert.ok(!spExempt.some(r=>r.action.type==='block' && r.condition.topDomains?.includes('music.youtube.com')))
  const adswizz = spExempt.find(r=>r.condition.requestDomains?.includes('adswizz.com'))
  assert.ok(adswizz && !adswizz.condition.topDomains.includes('pandora.com') && adswizz.condition.topDomains.includes('iheart.com'))
})
test('v0.15 security defaults, httpsUpgrade safety, blockAbTests, and third-party tracker/video/cryptominer hosts',()=>{
  // Security defaults & presets
  assert.equal(defaults.webrtc, true)
  assert.equal(defaults.fingerprint, true)
  assert.equal(defaults.httpsUpgrade, true)
  assert.equal(defaults.blockAbTests, true)
  assert.equal(defaults.privacySandbox, true)
  assert.equal(presets.minimal.blockAbTests, false)
  assert.equal(presets.standard.blockAbTests, true)
  assert.equal(presets.strict.blockAbTests, true)
  assert.equal(presets.minimal.httpsUpgrade, true)
  assert.equal(presets.standard.webrtc, true)
  assert.equal(presets.standard.fingerprint, true)
  assert.equal(presets.strict.webrtc, true)
  assert.equal(presets.strict.fingerprint, true)

  const s = {...defaults, allowlist:['site.test']}
  const rules = compile(s, {ads:['a.test'], trackers:['b.test']}, [], ['temp.test'])

  // Rule 26: httpsUpgrade (priority 2, not in categories, registered in allRuleIds)
  const upgrade = rules.find(r=>r.id===26)
  assert.ok(upgrade)
  assert.equal(upgrade.priority, 2)
  assert.equal(upgrade.action.type, 'upgradeScheme')
  assert.deepEqual(upgrade.condition.resourceTypes, ['main_frame'])
  assert.equal(upgrade.condition.excludedResourceTypes, undefined)
  assert.deepEqual(upgrade.condition.excludedRequestDomains, ['localhost','127.0.0.1','test','local','internal','lan'])
  assert.deepEqual(upgrade.condition.excludedTopDomains, ['site.test','temp.test'])
  assert.equal(categories[26], undefined)
  assert.ok(allRuleIds.includes(26))
  assert.ok(!compile({...s, httpsUpgrade:false}, {}).some(r=>r.id===26))

  // Verify httpsUpgrade regexFilter upgrades standard port-80 HTTP and never touches explicit ports or HTTPS
  const re = new RegExp(upgrade.condition.regexFilter)
  assert.ok(re.test('http://example.com'))
  assert.ok(re.test('http://example.com/path/to/page?x=1'))
  assert.ok(!re.test('http://www.site.test:54321'))
  assert.ok(!re.test('http://www.site.test:54321/index.html'))
  assert.ok(!re.test('http://localhost:3000/'))
  assert.ok(!re.test('http://example.com:8080/app'))
  assert.ok(!re.test('https://example.com/'))

  // Rule 27: A/B testing / feature-flag SDK blocking (on in standard/strict, off in minimal)
  assert.ok(rules.some(r=>r.id===27))
  assert.ok(!compile({...applyPatch(defaults, presets.minimal)}, {}).some(r=>r.id===27))
  assert.equal(categories[27], 'trackers')
  assert.ok(allRuleIds.includes(27))
  const strictRules = compile({...applyPatch(defaults, presets.strict), allowlist:['site.test']}, {})
  const abRule = strictRules.find(r=>r.id===27)
  assert.ok(abRule)
  assert.equal(abRule.priority, 4)
  assert.equal(abRule.action.type, 'block')
  assert.equal(abRule.condition.domainType, 'thirdParty')
  assert.deepEqual(abRule.condition.excludedResourceTypes, ['main_frame'])
  assert.deepEqual(abRule.condition.excludedTopDomains, ['site.test'])
  for (const host of [
    'sdk.split.io','streaming.split.io','cdn.split.io',
    'stream.launchdarkly.com','mobile.launchdarkly.com','app.launchdarkly.com',
    'cdn.configcat.com','cdn-eu.configcat.com','edge.api.flagsmith.com','api.flagsmith.com'
  ]) {
    assert.ok(abRule.condition.requestDomains.includes(host), 'Missing A/B test host: '+host)
  }

  // New thirdParty tracker/error/OEM/affiliate/email/cryptominer hosts in Rule 5
  const r5 = rules.find(r=>r.id===5)
  assert.equal(r5.condition.domainType, 'thirdParty')
  assert.deepEqual(r5.condition.excludedResourceTypes, ['main_frame'])
  for (const host of [
    'trackjs.com','api.honeybadger.io','js.honeybadger.io',
    'tags.tiqcdn.com','app.link','tagmanager.google.com','metrika.yandex.com','fresnel.vimeocdn.com',
    'clientservices.googleapis.com','api.impact.com','impact.com',
    'click.mailchimp.com','click.mailerlite.com','open.convertkit.com',
    'clicks.aweber.com','pixel.aweber.com','pi.pardot.com',
    'cdn.onesignal.com','api.onesignal.com','email.mailgun.net','mandrillapp.com',
    'cpu.js.org'
  ]) {
    assert.ok(r5.condition.requestDomains.includes(host), 'Missing thirdParty tracker host: '+host)
  }

  // New thirdParty video ad hosts in Rule 6
  const r6 = rules.find(r=>r.id===6)
  assert.equal(r6.condition.domainType, 'thirdParty')
  assert.deepEqual(r6.condition.excludedResourceTypes, ['main_frame'])
  for (const host of ['dai.google.com','cd.connatix.com','vid.connatix.com']) {
    assert.ok(r6.condition.requestDomains.includes(host), 'Missing thirdParty video ad host: '+host)
  }

  // Scoped video/social rules keep real embeds and Reddit working
  const r28 = rules.find(r=>r.id===28)
  assert.ok(r28 && r28.condition.excludedTopDomains.includes('reddit.com'))
  const r29 = rules.find(r=>r.id===29)
  assert.ok(r29 && r29.condition.excludedInitiatorDomains.includes('player.vimeo.com'))
  const r30 = rules.find(r=>r.id===30)
  assert.ok(r30 && !r30.condition.resourceTypes.includes('script'))
  // ssl.p.jwpcdn.com must remain unblocked
  const allBlockedDomains = [...r5.condition.requestDomains, ...r6.condition.requestDomains]
  assert.ok(!allBlockedDomains.includes('ssl.p.jwpcdn.com'))
})
test('stats keep 30 active dates plus lifetime counters across month boundaries',()=>{
  const stats=emptyStats()
  for(let i=1;i<=35;i++) merge(stats,{[dateKey(new Date(2026,0,i))]:{ads:2}})
  assert.equal(Object.keys(stats.days).length,30)
  assert.equal(stats.days['2026-01-05'],undefined)
  assert.equal(stats.days['2026-02-04'].ads,2)
  assert.equal(stats.total.ads,70)
})
test('v0.21 uBO-parity features: siteRules, CNAME paths, surrogates, subPaths, scopedAllow, procedural & scriptlets',()=>{
  const s = applyPatch(defaults, {siteRules:['news.example>cdn.tracker.example:allow','shop.example>evil.example:block']})
  assert.deepEqual(s.siteRules, ['news.example>cdn.tracker.example:allow','shop.example>evil.example:block'])
  assert.throws(()=>applyPatch(defaults,{siteRules:['invalid-rule']}))
  const lists = {
    ads:['a.test'], trackers:['b.test'],
    subPaths:[{urlFilter:'||firstparty.example/ads/promo.js', category:'ads', resourceTypes:['script']}],
    scopedAllow:[{domain:'cdn.example', topDomains:['app.example'], resourceTypes:['script']}]
  }
  const rules = compile(s, lists)
  assert.ok(rules.some(r=>r.id===35 && r.action.redirect?.extensionPath==='/surrogates/google-ima.js'))
  assert.ok(rules.some(r=>r.id===36 && r.action.redirect?.extensionPath==='/surrogates/amazon-apstag.js'))
  assert.ok(rules.some(r=>r.id===37 && r.condition.urlFilter==='/matomo.php?'))
  assert.ok(rules.some(r=>r.id===40 && r.condition.urlFilter==='/b/ss/'))
  const siteAllow = rules.find(r=>r.id===700)
  assert.equal(siteAllow.action.type, 'allow')
  assert.equal(siteAllow.priority, 6)
  assert.deepEqual(siteAllow.condition.topDomains, ['news.example'])
  assert.deepEqual(siteAllow.condition.requestDomains, ['cdn.tracker.example'])
  const siteBlock = rules.find(r=>r.id===900)
  assert.equal(siteBlock.action.type, 'block')
  assert.deepEqual(siteBlock.condition.topDomains, ['shop.example'])
  assert.deepEqual(siteBlock.condition.requestDomains, ['evil.example'])
  assert.ok(rules.some(r=>r.id===1100 && r.condition.urlFilter==='||firstparty.example/ads/promo.js'))
  assert.ok(rules.some(r=>r.id===1600 && r.action.type==='allow' && r.condition.requestDomains.includes('cdn.example')))
  assert.ok(rules.some(r=>r.id===41 && r.action.redirect?.extensionPath==='/surrogates/adsbygoogle.js'))
  assert.ok(rules.some(r=>r.id===42 && r.action.redirect?.extensionPath==='/surrogates/analytics.js'))
  assert.ok(rules.some(r=>r.id===43 && r.action.redirect?.extensionPath==='/surrogates/gtag.js'))
  assert.ok(rules.some(r=>r.id===44 && r.action.redirect?.extensionPath==='/surrogates/scorecard.js'))
  assert.ok(rules.some(r=>r.id===45 && r.condition.urlFilter==='||accounts.google.com/gsi/iframe'))
  const parsed = parseList([
    'example.org##.card:has-text(/Sponsored/i):upward(2)',
    'example.org##.nag:remove()',
    'example.org##+js(set, canRunAds, true)',
    'example.org##+js(aopr, adblockDetect)',
    'example.org##+js(nostif, antiAdblock, 1000)',
    'example.org##+js(rc, modal-open, body)',
    '||ads.example^$domain=news.example|~ok.example',
    '@@||cdn.example^$domain=news.example'
  ].join('\n'))
  assert.equal(parsed.procedural['example.org'].length, 2)
  assert.equal(parsed.scriptlets['example.org'].length, 4)
  assert.equal(parsed.scriptlets['example.org'][0].prop, 'canRunAds')
  assert.equal(parsed.scriptlets['example.org'][1].kind, 'aopr')
  assert.equal(parsed.scriptlets['example.org'][2].kind, 'nostif')
  assert.equal(parsed.scriptlets['example.org'][3].kind, 'rc')
  assert.equal(parsed.paths.length, 2)
  assert.equal(parsed.paths[1].allow, true)
})

test('advanced third-party controls are opt-in and honor temporary and permanent pauses',()=>{
  const keys=['thirdPartyFonts','thirdPartyFrames','thirdPartyMedia','thirdPartyScripts']
  const settings={...defaults,allowlist:['site.test']}
  const lists={ads:[],trackers:[]}
  const custom=opts=>compile(opts,lists,[],['paused.test']).filter(rule=>rule.id>=31&&rule.id<=34)
  assert.deepEqual(custom(settings),[])
  const enabled=applyPatch(settings,Object.fromEntries(keys.map(key=>[key,true])))
  assert.deepEqual(custom(enabled).map(r=>r.condition.resourceTypes[0]),['font','sub_frame','media','script'])
  for(const rule of custom(enabled)){
    assert.equal(rule.action.type,'block')
    assert.equal(rule.condition.domainType,'thirdParty')
    assert.deepEqual(rule.condition.excludedTopDomains,['site.test','paused.test'])
    assert.ok(allRuleIds.includes(rule.id))
  }
  assert.deepEqual(custom({...enabled,enabled:false}),[])
})
test('new preferences validate backup values and default to a 30 minute pause',()=>{
  assert.equal(defaults.pauseDuration,30)
  for(const patch of [{pauseDuration:'30'},{pauseDuration:0},{updateHours:1},{logMode:true},{badgeMode:'wrong'}])
    assert.throws(()=>applyPatch(defaults,patch))
  const next=applyPatch(defaults,{pauseDuration:60,updateHours:48,logMode:'domains',badgeMode:'off'})
  assert.deepEqual(applyPatch(defaults,JSON.parse(JSON.stringify(next))),next)
})

test('all 500 per-site groups compile with no collisions and obey pauses', async () => {
  const {compileSiteRules, isSiteRule} = await import('../extension/core.js')
  for (const mode of ['allow','block']) {
    const siteRules = Array.from({length:500}, (_,i)=>'pub'+i+'.test>vendor.test:'+mode)
    const s = applyPatch(defaults,{siteRules})
    const rules = compileSiteRules(s)
    assert.equal(rules.length,500)
    assert.equal(new Set(rules.map(r=>r.id)).size,500)
    assert.ok(rules.every(r=>isSiteRule(r.id) && allRuleIds.includes(r.id) && r.condition.domainType==='thirdParty'))
    assert.deepEqual(compile(s,{}).filter(r=>isSiteRule(r.id)),rules)
    assert.equal(compileSiteRules(s,['pub201.test']).length,499)
    assert.equal(compileSiteRules({...s,enabled:false}).length,0)
  }
  assert.equal(new Set(allRuleIds).size,allRuleIds.length)
  assert.deepEqual(applyPatch(defaults,{siteRules:['a.test>b.test:block','a.test>b.test:allow']}).siteRules,['a.test>b.test:allow'])
})

test('tracker paths keep tracker priority and exceptions never count as blocks', async () => {
  const {parseExtras} = await import('../extension/filters.js')
  const subPaths=[], scopedAllow=[]
  parseExtras([
    '||stats.test/path$script',
    '@@||stats.test^$3p,script,domain=shop.test|~private.shop.test',
    '@@||stats.test^$domain=shop.test,unsupported'
  ].join('\n'),'trackers',subPaths,scopedAllow)
  assert.equal(scopedAllow.length,1)
  const rules=compile(defaults,{subPaths,scopedAllow},[{enabled:true,domains:[],third:[],allow:[],paths:[{allow:true,urlFilter:'||cdn.test/script'}]}])
  const path=rules.find(r=>r.condition.urlFilter==='||stats.test/path')
  assert.equal(categories[path.id],'trackers')
  assert.equal(path.priority,4)
  const exception=rules.find(r=>r.id===1600)
  assert.deepEqual(exception.condition.excludedTopDomains,['private.shop.test'])
  assert.deepEqual(exception.condition.resourceTypes,['script'])
  assert.equal(exception.condition.domainType,'thirdParty')
  assert.ok(rules.filter(r=>r.action.type==='allow').every(r=>!categories[r.id]))
})
