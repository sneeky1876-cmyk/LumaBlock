import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {resolve, join} from 'node:path'
import {statSync, readdirSync, writeFileSync, existsSync} from 'node:fs'
import os from 'node:os'
const {chromium} = createRequire(resolve('package.json'))('playwright')

import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const SCRATCH = resolve(process.env.SHEET_PACKAGES || 'output/sheet')
const seen = new Set()
const hash = f=>createHash('sha256').update(readFileSync(f)).digest('hex')

// 50 original display, native, video & mobile ad networks
const AD_DOMAINS = [
  'doubleclick.net','googlesyndication.com','googleadservices.com','adnxs.com','criteo.com',
  'pubmatic.com','rubiconproject.com','openx.net','casalemedia.com','outbrain.com',
  'taboola.com','popads.net','popcash.net','ads.yahoo.com','adservice.google.com',
  'amazon-adsystem.com','ads.twitter.com','media.net','revcontent.com','mgid.com',
  'propellerads.com','adsterra.com','exoclick.com','bidswitch.net','spotxchange.com',
  'adform.net','smartadserver.com','indexww.com','33across.com','teads.tv',
  'sharethrough.com','triplelift.com','undertone.com','unityads.unity3d.com','applovin.com',
  'lijit.com','gumgum.com','kargo.com','yieldmo.com','sovrn.com',
  'adroll.com','turn.com','tapad.com','flashtalking.com','sizmek.com',
  'serving-sys.com','advertising.com','nativo.com','sonobi.com','contextweb.com'
]

// 50 original analytics, session-replay, attribution & telemetry domains
const TRACKER_DOMAINS = [
  'googletagmanager.com','hotjar.com','cdn.mxpnl.com','scorecardresearch.com','pixel.quantserve.com',
  'static.ads-twitter.com','snap.licdn.com','clarity.ms','cdn.segment.com','fullstory.com',
  'browser-intake-datadoghq.com','cdn.logrocket.io','cdn.heapanalytics.com','api2.amplitude.com','mc.yandex.ru',
  'cdn.pendo.io','t.contentsquare.net','cdn.crazyegg.com','ingest.sentry.io','cdn.rudderlabs.com',
  'tr.snapchat.com','bam.nr-data.net','a.klaviyo.com','api.branch.io','piwik.pro',
  'stats.wp.com','beacon.krxd.net','analytics.tiktok.com','api.onesignal.com','static.klaviyo.com',
  'tags.tiqcdn.com','cdn.amplitude.com','script.hotjar.com','rs.fullstory.com','static.hotjar.com',
  'script.crazyegg.com','api.amplitude.com','cdn.onesignal.com','click.mailchimp.com','open.convertkit.com',
  'pi.pardot.com','fresnel.vimeocdn.com','events.redditmedia.com','sc-static.net','cdn.lr-ingest.io',
  'data.pendo.io','c.contentsquare.net','cdn.quantummetric.com','api.segment.io','app-measurement.com'
]

// 20 original cryptominer, popunder & malvertising hosts
const THREAT_DOMAINS = [
  'coinhive.com','coin-hive.com','authedmine.com','cryptoloot.pro','crypto-loot.com',
  'minero.cc','webminepool.com','hostingcloud.racing','cpu.js.org','onclicktraffic.com',
  'popmyads.com','juicyads.com','hilltopads.net','clickadu.com','adcash.com',
  'popunderjs.com','exosrv.com','realsrv.com','trafficjunky.net','plugrush.com'
]

// 15 HTTP path probes. No CNAME lookup.
const PATH_PROBES = [
  {host:'news.publisher.test', path:'/matomo.php?idsite=1'},
  {host:'news.publisher.test', path:'/piwik.php?idsite=1'},
  {host:'news.publisher.test', path:'/g/collect?v=2&tid=G-123'},
  {host:'news.publisher.test', path:'/b/ss/report/1/JS-2.0'},
  {host:'news.publisher.test', path:'/mp/collect?measurement_id=G-1'},
  {host:'news.publisher.test', path:'/j/collect?v=1'},
  {host:'news.publisher.test', path:'/rum/v1/ingest'},
  {host:'news.publisher.test', path:'/analytics.php?id=1'},
  {host:'news.publisher.test', path:'/_plausible/api/event'},
  {host:'third.ad-paths.test', path:'/ads.js'},
  {host:'third.ad-paths.test', path:'/pagead.js'},
  {host:'third.ad-paths.test', path:'/showads.js'},
  {host:'third.ad-paths.test', path:'/adframe.js'},
  {host:'third.ad-paths.test', path:'/popunder.js'},
  {host:'third.ad-paths.test', path:'/adserver/serve.js'}
]

const LEGIT_DOMAINS = [
  'cdn.legit-assets.test','img.legit-media.test','static.legit-docs.test',
  'assets.legit-shop.test','media.legit-news.test'
]

// 20 cosmetic DOM slots (12 ad containers + 8 major CMP cookie banners)
const COSMETIC_SLOTS = [
  {id:'c1', html:'<div id="c1" class="adsbygoogle" style="width:300px;height:250px">AdSense</div>'},
  {id:'c2', html:'<div id="c2" data-ad-slot="12345" style="width:300px;height:250px">Slot</div>'},
  {id:'c3', html:'<div id="c3" class="ad-banner" style="width:728px;height:90px">Banner</div>'},
  {id:'c4', html:'<div id="c4" class="sponsored-ad" style="width:300px;height:100px">Sponsored</div>'},
  {id:'c5', html:'<div id="c5" class="google-auto-placed" style="width:300px;height:250px">GAds</div>'},
  {id:'c6', html:'<div id="c6" class="outbrain-widget" style="width:300px;height:200px">Outbrain</div>'},
  {id:'c7', html:'<div id="c7" class="taboola-container" style="width:300px;height:200px">Taboola</div>'},
  {id:'c8', html:'<div id="c8" class="ad-wrapper" style="width:300px;height:250px">Wrapper</div>'},
  {id:'c9', html:'<div id="c9" class="ad-leaderboard" style="width:728px;height:90px">Leader</div>'},
  {id:'c10', html:'<div id="div-gpt-ad-1" style="width:300px;height:250px">GPT</div>', sel:'#div-gpt-ad-1'},
  {id:'c11', html:'<div id="c11" class="ad-container" style="width:300px;height:250px">AdContainer</div>'},
  {id:'c12', html:'<div id="c12" class="advertisement" style="width:300px;height:100px">Advertisement</div>'},
  {id:'c13', html:'<div id="onetrust-consent-sdk" style="width:100%;height:120px">OneTrust</div>', sel:'#onetrust-consent-sdk'},
  {id:'c14', html:'<div id="CybotCookiebotDialog" style="width:100%;height:120px">Cookiebot</div>', sel:'#CybotCookiebotDialog'},
  {id:'c15', html:'<div id="didomi-host" style="width:100%;height:120px">Didomi</div>', sel:'#didomi-host'},
  {id:'c16', html:'<div id="c16" class="qc-cmp2-container" style="width:100%;height:120px">Quantcast</div>'},
  {id:'c17', html:'<div id="c17" class="fc-consent-root" style="width:100%;height:120px">FundingChoices</div>'},
  {id:'c18', html:'<div id="usercentrics-root" style="width:100%;height:120px">Usercentrics</div>', sel:'#usercentrics-root'},
  {id:'c19', html:'<div id="c19" class="cmplz-cookiebanner" style="width:100%;height:120px">Complianz</div>'},
  {id:'c20', html:'<div id="c20" class="cky-consent-container" style="width:100%;height:120px">CookieYes</div>'}
]

const PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
)

function dirSizeMiB(dir) {
  let bytes = 0, files = 0
  function walk(d) {
    for (const e of readdirSync(d, {withFileTypes: true})) {
      if (e.name === '_metadata') continue
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else { bytes += statSync(p).size; files++ }
    }
  }
  if (dir && existsSync(dir)) walk(dir)
  return {mib: +(bytes / 1048576).toFixed(2), files}
}

function fileSizeMiB(p) {
  return p && existsSync(p) ? +(statSync(p).size / 1048576).toFixed(2) : null
}

const serverState = {
  lastMainHeaders: {},
  lastMainUrl: '',
  lastThirdHeaders: {},
  beaconHits: 0
}

const server = createServer((req, res) => {
  const url = req.url || '/'
  seen.add(req.headers.host.split(':')[0]+url.split('?')[0])
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Cache-Control', 'no-store')

  if (url.startsWith('/privacy-check')) {
    serverState.lastMainHeaders = {...req.headers}
    serverState.lastMainUrl = url
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'})
    res.end('<!doctype html><html><head><title>Privacy Check</title></head><body><h1>Privacy</h1></body></html>')
    return
  }
  if (url.startsWith('/third-header-probe')) {
    serverState.lastThirdHeaders = {...req.headers}
    res.writeHead(200, {'Content-Type': 'application/javascript'})
    res.end('window.__thirdLoaded = true;')
    return
  }
  if (url.startsWith('/beacon-probe')) {
    serverState.beaconHits++
    res.writeHead(204)
    res.end()
    return
  }
  if (url.endsWith('.png') || url.endsWith('.gif')) {
    res.writeHead(200, {'Content-Type': 'image/png'})
    res.end(PIXEL_PNG)
    return
  }
  if (url.endsWith('.js')) {
    res.writeHead(200, {'Content-Type': 'application/javascript'})
    res.end('window.__loadedScripts = (window.__loadedScripts || 0) + 1;')
    return
  }
  if (url.startsWith('/heavy-page')) {
    const port = server.address().port
    const adScripts = AD_DOMAINS.slice(0, 16).map(d => `<script src="http://${d}:${port}/ad.js" async></script>`).join('\n')
    const trScripts = TRACKER_DOMAINS.slice(0, 16).map(d => `<script src="http://${d}:${port}/t.js" async></script>`).join('\n')
    const legitImgs = Array.from({length: 10}, (_, i) => {
      const d = LEGIT_DOMAINS[i % LEGIT_DOMAINS.length]
      return `<img class="legit-img" src="http://${d}:${port}/photo-${i}.png" width="40" height="40" alt="photo">`
    }).join('\n')
    const cosmetics = COSMETIC_SLOTS.map(s => s.html).join('\n')
    const interstitial = '<div id="ad-interstitial" class="ad-interstitial" style="position:fixed;inset:0;width:100%;height:100%;z-index:9999">Interstitial</div>'
    const paragraphs = Array.from({length: 50}, (_, i) => `<p class="article-p">Article paragraph ${i} with real editorial content that must remain visible.</p>`).join('\n')
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'})
    res.end(`<!doctype html><html><head><title>Publisher Benchmark</title>${adScripts}${trScripts}</head><body><main>${legitImgs}${cosmetics}${interstitial}${paragraphs}</main></body></html>`)
    return
  }
  res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'})
  res.end('<!doctype html><html><body>ok</body></html>')
})

await new Promise(r => server.listen(0, '127.0.0.1', r))
const PORT = server.address().port

const ALL_MAPPED = [...new Set([
  'news.publisher.test', 'third.telemetry-probe.test', 'third.ad-paths.test',
  ...AD_DOMAINS, ...TRACKER_DOMAINS, ...THREAT_DOMAINS, ...LEGIT_DOMAINS
])]
const HOST_RULES = ALL_MAPPED.map(d => `MAP ${d} 127.0.0.1`).join(', ')

const PROFILES = [
  {id: 'baseline', name: 'Baseline (No Blocker)', path: null, zip: null},
  {id: 'vg-minimal', name: 'VeltGuard (Minimal)', path: resolve('output/sheet/velt'), zip: resolve('dist/VeltGuard-v0.31.4-store.zip'), preset: 'minimal'},
  {id: 'vg-standard', name: 'VeltGuard v0.31.4', path: resolve('output/sheet/velt'), zip: resolve('dist/VeltGuard-v0.31.4-store.zip'), preset: 'standard'},
  {id: 'vg-strict', name: 'VeltGuard (Strict)', path: resolve('output/sheet/velt'), zip: resolve('dist/VeltGuard-v0.31.4-store.zip'), preset: 'strict'},
  {id: 'ubol', name: 'uBlock Origin Lite', path: join(SCRATCH, 'ubol-mv3'), zip: join(SCRATCH, 'ubol-mv3.zip')},
  {id: 'adguard', name: 'AdGuard MV3', path: join(SCRATCH, 'adguard-mv3'), zip: join(SCRATCH, 'adguard-mv3.zip')},
  {id: 'ghostery', name: 'Ghostery', path: join(SCRATCH, 'ghostery'), zip: join(SCRATCH, 'ghostery.zip')},
  {id: 'ddg', name: 'DuckDuckGo Privacy', path: join(SCRATCH, 'ddg-privacy'), zip: join(SCRATCH, 'ddg-privacy.zip')}
]

const warm=process.argv[2]==='--settled'
const selected=process.argv[3]
if(warm)assert.ok(PROFILES.some(p=>p.id===selected))
const MEASURED_RUNS = 10
let browserVersion = ''

async function benchProfile(prof) {
  console.log('\n--- Benchmarking:', prof.name, `(${MEASURED_RUNS} runs) ---`)
  const args = ['--no-proxy-server', `--host-resolver-rules=${HOST_RULES}`]
  if (prof.path) {
    args.push(`--disable-extensions-except=${prof.path}`, `--load-extension=${prof.path}`)
  }

  const t0 = performance.now()
  const ctx = await chromium.launchPersistentContext('', {channel: 'chromium', args})
  if (!browserVersion) browserVersion = ctx.browser()?.version() || ''
  try {
    let sw = null
    let startupMs = 0
    if (prof.path) {
      sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', {timeout: 15000}).catch(() => null)
      startupMs = Math.round(performance.now() - t0)
      await new Promise(r => setTimeout(r, 2500))

      if (prof.preset && sw) {
        const opt = await ctx.newPage()
        await opt.goto(new URL('/ui/options.html#protection', sw.url()).href)
        await opt.waitForSelector(`[data-preset="${prof.preset}"]`)
        await opt.click(`[data-preset="${prof.preset}"]`)
        await opt.waitForTimeout(800)
        await opt.close()
      }
      for (const p of ctx.pages().slice(1)) await p.close().catch(() => {})
    }

    if(!warm)return await measure(prof,ctx,sw,startupMs)
    // Separate sensitivity arm. Never include these concurrent timings in the original matrix.
    await new Promise(resolve=>setTimeout(resolve,20000))
    const checks=[]
    for(let i=0;i<10;i++){
      const row=await measure(prof,ctx,sw,startupMs)
      const {metadata,network,details,sha256,adsBlocked,trackersBlocked,threatsBlocked,pathsBlocked,
        cosmeticsHidden,privacyScore,stealthPassed,integrityPct,overallPct,legitBlocked,legitImgsOk,parasOk}=row
      checks.push({id:prof.id,round:i+1,metadata,network,details,sha256,adsBlocked,trackersBlocked,
        threatsBlocked,pathsBlocked,cosmeticsHidden,privacyScore,stealthPassed,integrityPct,overallPct,legitBlocked,legitImgsOk,parasOk})
    }
    writeFileSync('benchmarks/recheck/settled-'+prof.id+'.json',JSON.stringify(checks,null,1)+'\n')
  }finally{await ctx.close()}
}

async function measure(prof,ctx,sw,startupMs){
    const metadata = {}
    if(warm&&sw)metadata.initialRules=await sw.evaluate(async()=>[(await chrome.declarativeNetRequest.getEnabledRulesets()).length,(await chrome.declarativeNetRequest.getDynamicRules()).length])
    if (prof.path) {
      assert.ok(sw, 'No worker')
      metadata.version=await sw.evaluate(()=>chrome.runtime.getManifest().version)
      assert.equal(metadata.version,JSON.parse(readFileSync(join(prof.path,'manifest.json'))).version)
      if(prof.preset){
        const {presets}=await import('../../output/sheet/velt/core.js')
        const settings=await sw.evaluate(async()=>(await chrome.storage.local.get('settings')).settings)
        for(const [key,val] of Object.entries(presets[prof.preset]))assert.equal(settings[key],val,key)
      }
    }
    const page = warm ? await ctx.newPage() : ctx.pages()[0] || await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Performance.enable')

    // 1. Network probes: 50 Ads, 50 Trackers, 20 Threats, 15 Paths, 5 Legit
    await page.goto(`http://news.publisher.test:${PORT}/`, {waitUntil: 'domcontentloaded'})
    seen.clear()
    const failures={}
    page.on('requestfailed',r=>{
      const url=new URL(r.url())
      if(url.port===String(PORT)) failures[url.hostname+url.pathname]=r.failure()?.errorText
    })
    const probeFetch = async (domains, suffix = '/ad.js') => {
      return await page.evaluate(async ({domains, port, suffix}) => {
        let blocked = 0
        await Promise.all(domains.map(async d => {
          try {
            const r = await fetch(`http://${d}:${port}${suffix}`, {mode: 'no-cors'})
            if (r.url && r.url.startsWith('chrome-extension://')) blocked++
          } catch {
            blocked++
          }
        }))
        return blocked
      }, {domains, port: PORT, suffix})
    }

    const adsBlocked = await probeFetch(AD_DOMAINS, '/ad.js')
    const trackersBlocked = await probeFetch(TRACKER_DOMAINS, '/analytics.js')
    const threatsBlocked = await probeFetch(THREAT_DOMAINS, '/miner.js')
    const legitBlocked = await probeFetch(LEGIT_DOMAINS, '/lib.js')

    const pathsBlocked = await page.evaluate(async ({probes, port}) => {
      let blocked = 0
      await Promise.all(probes.map(async p => {
        try {
          const r = await fetch(`http://${p.host}:${port}${p.path}`, {mode: 'no-cors'})
          if (r.url && r.url.startsWith('chrome-extension://')) blocked++
        } catch {
          blocked++
        }
      }))
      return blocked
    }, {probes: PATH_PROBES, port: PORT})

    const addresses=[...AD_DOMAINS.map(d=>d+'/ad.js'),...TRACKER_DOMAINS.map(d=>d+'/analytics.js'),...THREAT_DOMAINS.map(d=>d+'/miner.js'),...PATH_PROBES.map(p=>p.host+p.path.split('?')[0]),...LEGIT_DOMAINS.map(d=>d+'/lib.js')]
    const network=addresses.map(k=>seen.has(k)?'received':failures[k]||'no request')
    // 2. Privacy & Header/URL Hardening (12 checks)
    serverState.lastMainHeaders = {}
    serverState.lastMainUrl = ''
    serverState.lastThirdHeaders = {}
    serverState.beaconHits = 0

    await page.goto(
      `http://news.publisher.test:${PORT}/privacy-check?utm_source=test&utm_medium=cpc&fbclid=abc123&gclid=xyz789&ttclid=tt1&msclkid=ms1&mc_eid=m99&keep=1`,
      {waitUntil: 'domcontentloaded'}
    )
    const privacyUrl = serverState.lastMainUrl
    const gpcHeader = serverState.lastMainHeaders['sec-gpc'] === '1'
    const gpcNav = await page.evaluate(() => navigator.globalPrivacyControl === true)
    const strippedParams = ['utm_source','utm_medium','fbclid','gclid','ttclid','msclkid','mc_eid']
      .filter(k => !privacyUrl.includes(k + '=')).length

    await page.evaluate(async (port) => {
      await fetch(`http://third.telemetry-probe.test:${port}/third-header-probe`).catch(() => {})
      try { navigator.sendBeacon(`http://third.telemetry-probe.test:${port}/beacon-probe`, 'ping') } catch {}
    }, PORT)
    await page.waitForTimeout(300)

    const refererStripped = !serverState.lastThirdHeaders['referer']
    const beaconBlocked = serverState.beaconHits === 0
    const chStripped = !serverState.lastThirdHeaders['sec-ch-ua-model'] && !serverState.lastThirdHeaders['sec-ch-ua-full-version-list']
    const privacyScore = (gpcHeader ? 1 : 0) + (gpcNav ? 1 : 0) + strippedParams +
      (refererStripped ? 1 : 0) + (beaconBlocked ? 1 : 0) + (chStripped && (gpcHeader || strippedParams > 0) ? 1 : 0)

    // 3. Heavy publisher page, one warm-up and ten measured loads
    const timings=[]
    const loadTimes = []
    const cpuTasks = []
    const pageHeaps = []
    let cosmeticsHidden = 0
    let legitImgsOk = 0
    let parasOk = 0
    let popupBlocked = false
    let interstitialHidden = false
    let stealthScore = 0

    for (let run = 0; run <= MEASURED_RUNS; run++) {
      const mBefore = await cdp.send('Performance.getMetrics')
      const taskBefore = mBefore.metrics.find(m => m.name === 'TaskDuration')?.value || 0
      const tStart = performance.now()
      await page.goto(`http://news.publisher.test:${PORT}/heavy-page?r=${run}`, {waitUntil: 'load'})
      const beforeWait=performance.now()-tStart
      await page.waitForTimeout(250)
      const elapsed = performance.now() - tStart
      const mAfter = await cdp.send('Performance.getMetrics')
      const taskAfter = mAfter.metrics.find(m => m.name === 'TaskDuration')?.value || 0
      const heapAfter = mAfter.metrics.find(m => m.name === 'JSHeapUsedSize')?.value || 0

      if (run > 0) {
        timings.push({elapsed,beforeWait,taskBefore,taskAfter,heapAfter})
        loadTimes.push(elapsed)
        cpuTasks.push(Math.max(0, (taskAfter - taskBefore) * 1000))
        pageHeaps.push(heapAfter / 1048576)
      }

      if (run === MEASURED_RUNS) {
        const domCheck = await page.evaluate((slots) => {
          let hidden = 0
          for (const s of slots) {
            const el = document.querySelector(s.sel || '#' + s.id)
            if (!el) { hidden++; continue }
            const cs = getComputedStyle(el)
            const r = el.getBoundingClientRect()
            if (cs.display === 'none' || cs.visibility === 'hidden' || r.height === 0) hidden++
          }
          const inter = document.getElementById('ad-interstitial')
          const interCs = inter ? getComputedStyle(inter) : null
          const interHidden = !inter || interCs.display === 'none' || interCs.visibility === 'hidden'

          const imgs = [...document.querySelectorAll('img.legit-img')]
          const imgsOk = imgs.filter(i => i.complete && i.naturalWidth > 0 && getComputedStyle(i).display !== 'none').length
          const paras = [...document.querySelectorAll('p.article-p')].filter(p => getComputedStyle(p).display !== 'none').length

          let pop = null
          try { pop = window.open('http://popads.net/pop', '_blank') } catch {}
          const popBlocked = !pop
          if (pop) try { pop.close() } catch {}

          let stealth = 0
          if (window.canRunAds === true) stealth++
          if (window.isAdBlockActive === false || window.adBlockDetected === false) stealth++
          if (typeof window.blockAdBlock === 'object') stealth++

          return {hidden, interHidden, imgsOk, paras, popBlocked, stealth}
        }, COSMETIC_SLOTS)

        cosmeticsHidden = domCheck.hidden
        interstitialHidden = domCheck.interHidden
        legitImgsOk = domCheck.imgsOk
        parasOk = domCheck.paras
        popupBlocked = domCheck.popBlocked
        stealthScore = domCheck.stealth
      }
    }

    // 4. Service Worker JS Heap via CDP
    let workerHeapMiB = 0
    if (sw) {
      try {
        const bCdp = await ctx.browser().newBrowserCDPSession()
        const {targetInfos} = await bCdp.send('Target.getTargets')
        const swTarget = targetInfos.find(t => t.url === sw.url() && t.type === 'service_worker')
        if (swTarget) {
          const {sessionId} = await bCdp.send('Target.attachToTarget', {targetId: swTarget.targetId, flatten: false})
          let reqId = 0
          const sendSw = method => new Promise((ok, fail) => {
            const id = ++reqId
            const handler = e => {
              if (e.sessionId !== sessionId) return
              const msg = JSON.parse(e.message)
              if (msg.id !== id) return
              bCdp.off('Target.receivedMessageFromTarget', handler)
              if (msg.error) fail(msg.error)
              else ok(msg.result)
            }
            bCdp.on('Target.receivedMessageFromTarget', handler)
            bCdp.send('Target.sendMessageToTarget', {sessionId, message: JSON.stringify({id, method})}).catch(fail)
          })
          await sendSw('HeapProfiler.collectGarbage').catch(() => {})
          const usage = await sendSw('Runtime.getHeapUsage')
          workerHeapMiB = +(usage.usedSize / 1048576).toFixed(2)
        }
        await bCdp.detach().catch(() => {})
      } catch {}
    }

    const median = arr => {
      const s = [...arr].sort((a, b) => a - b)
      const mid = Math.floor(s.length / 2)
      return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
    }
    const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length
    const stddev = arr => {
      const m = avg(arr)
      return Math.sqrt(arr.reduce((s, x) => s + (x - m) ** 2, 0) / arr.length)
    }

    const disk = prof.path ? dirSizeMiB(prof.path) : {mib: 0, files: 0}
    const zipMiB = fileSizeMiB(prof.zip) || 0

    const adsPct = +(adsBlocked / AD_DOMAINS.length * 100).toFixed(1)
    const trackersPct = +(trackersBlocked / TRACKER_DOMAINS.length * 100).toFixed(1)
    const threatsPct = +(threatsBlocked / THREAT_DOMAINS.length * 100).toFixed(1)
    const pathsPct = +(pathsBlocked / PATH_PROBES.length * 100).toFixed(1)
    const cosmeticsPct = +(cosmeticsHidden / COSMETIC_SLOTS.length * 100).toFixed(1)
    const privacyPct = +(privacyScore / 12 * 100).toFixed(1)
    const stealthTotal = 5
    const stealthPassed = (popupBlocked ? 1 : 0) + (interstitialHidden ? 1 : 0) + stealthScore
    const stealthPct = +(stealthPassed / stealthTotal * 100).toFixed(1)
    const integrityPct = +(((LEGIT_DOMAINS.length - legitBlocked) + legitImgsOk + (parasOk === 50 ? 5 : 0)) / 20 * 100).toFixed(1)

    // Weighted Composite Protection (172 protection checks + 20 integrity checks = 192 total checks)
    const overallPct = +(
      adsPct * 0.25 + trackersPct * 0.25 + threatsPct * 0.12 +
      pathsPct * 0.10 + cosmeticsPct * 0.12 + privacyPct * 0.10 + stealthPct * 0.06
    ).toFixed(1)

    if(sw)metadata.finalRules=await sw.evaluate(async()=>[(await chrome.declarativeNetRequest.getEnabledRulesets()).length,(await chrome.declarativeNetRequest.getDynamicRules()).length])
    assert.ok(privacyUrl.includes('keep=1'))
    const result = {
      metadata,timings,network,parasOk,
      details:{gpcHeader,gpcNav,strippedParams,refererStripped,beaconBlocked,chStripped,thirdReceived:!!serverState.lastThirdHeaders.host,popupBlocked,interstitialHidden,stealthScore},
      sha256:prof.zip?hash(prof.zip):null,
      id: prof.id,
      name: prof.name,
      adsBlocked, adsTotal: AD_DOMAINS.length, adsPct,
      trackersBlocked, trackersTotal: TRACKER_DOMAINS.length, trackersPct,
      threatsBlocked, threatsTotal: THREAT_DOMAINS.length, threatsPct,
      pathsBlocked, pathsTotal: PATH_PROBES.length, pathsPct,
      cosmeticsHidden, cosmeticsTotal: COSMETIC_SLOTS.length, cosmeticsPct,
      privacyScore, privacyTotal: 12, privacyPct,
      stealthPassed, stealthTotal, stealthPct,
      integrityPct, legitBlocked, legitImgsOk,
      overallPct,
      medianLoadMs: +median(loadTimes).toFixed(1),
      loadStdMs: +stddev(loadTimes).toFixed(1),
      medianCpuMs: +median(cpuTasks).toFixed(2),
      avgCpuMs: +avg(cpuTasks).toFixed(2),
      cpuStdMs: +stddev(cpuTasks).toFixed(2),
      avgPageHeapMiB: +avg(pageHeaps).toFixed(2),
      workerHeapMiB,
      startupMs,
      unpackedMiB: disk.mib,
      fileCount: disk.files,
      zipMiB
    }
    console.log(
      `  Overall: ${result.overallPct}% | Ads: ${adsBlocked}/50 | Tr: ${trackersBlocked}/50 | Thr: ${threatsBlocked}/20 | Pth: ${pathsBlocked}/15 | Cos: ${cosmeticsHidden}/20 | Prv: ${privacyScore}/12 | Stl: ${stealthPassed}/5 | Int: ${integrityPct}% | CPU med: ${result.medianCpuMs}ms (±${result.cpuStdMs}) | Load med: ${result.medianLoadMs}ms | SW RAM: ${workerHeapMiB}MiB`
    )
    if(warm)await page.close()
    return result
}

const winBuild = Number(os.release().split('.')[2] || 0)
const osName = os.type() === 'Windows_NT'
  ? (winBuild >= 22000 ? `Windows 11 (Build ${winBuild}, ${os.arch()})` : `Windows 10 (Build ${winBuild}, ${os.arch()})`)
  : `${os.type()} ${os.release()} (${os.arch()})`
const env = {
  os: osName,
  cpu: `${os.cpus()[0]?.model?.trim() || 'Unknown CPU'} (${os.cpus().length} threads)`,
  ramGiB: +(os.totalmem() / 1073741824).toFixed(1),
  browser: `Chromium ${browserVersion}`,
  node: process.version
}
const outPath='benchmarks/recheck/runs.json'
const results=existsSync(outPath)?JSON.parse(readFileSync(outPath)).results:[]
try {
 if(warm)await benchProfile(PROFILES.find(p=>p.id===selected))
 else for(let round=0;round<10;round++){
  const order=PROFILES.map((_,i)=>PROFILES[(i+round)%PROFILES.length])
  if(round===9)order.reverse()
  for(const prof of order){
   if(results.some(r=>r.id===prof.id&&r.round===round+1))continue
   const r=await benchProfile(prof)
   results.push({...r,round:round+1})
   env.browser='Chromium '+browserVersion
   writeFileSync(outPath,JSON.stringify({env,measuredRuns:MEASURED_RUNS,results},null,1)+'\n')
  }
 }
} finally {server.close()}
