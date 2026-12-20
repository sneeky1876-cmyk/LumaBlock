import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {resolve} from 'node:path'
import {mkdtemp,rm,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'

const hits = []
const server = createServer((req,res)=>{
  hits.push(req.headers.host.split(':')[0])
  res.setHeader('Access-Control-Allow-Origin','*')
  res.setHeader('Content-Type','text/html')
  res.end('<body><div id="ad-banner">Ad</div><button onclick="window.open()">Click</button></body>')
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const port = server.address().port
const path = resolve('dist/LumaBlock')
const profile = await mkdtemp(resolve(tmpdir(),'luma-'))
await mkdir('output',{recursive:true})
const launch = ()=>chromium.launchPersistentContext(profile,{
  channel:'chromium',headless:true,args:['--disable-extensions-except='+path,'--load-extension='+path,
    '--no-proxy-server','--host-resolver-rules=MAP *.test 127.0.0.1, MAP g.doubleclick.net 127.0.0.1, MAP analytics.adobe.io 127.0.0.1']
})
async function until(fn) {
  for(let i=0;i<100;i++) {
    if(await fn()) return
    await delay(100)
  }
  throw Error('Timed out: '+fn)
}
let context
try {
  context = await launch()
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker',{timeout:10000})
  const base = new URL('ui/',worker.url()).href
  console.log('Chromium',context.browser().version())
  context.on('console',msg=>{if(msg.type()==='warning' && !msg.text().includes('shutting down')) console.log(msg.text())})
  const errors = []
  context.on('weberror',event=>errors.push(event.error().message))
  await until(()=>worker.evaluate(async()=>!!(await chrome.storage.local.get('settings')).settings))
  const ui = await context.newPage()
  await ui.goto(base+'options.html')
  const send = msg=>ui.evaluate(m=>chrome.runtime.sendMessage(m),msg)
  const state = ()=>send({type:'state'})
  const set = async patch=>assert.deepEqual(await send({type:'set',patch}),{ok:true})
  const page = await context.newPage()
  await page.goto('http://www.site.test:'+port)
  const cdp = await context.newCDPSession(page)
  await until(async()=> (await cdp.send('Runtime.evaluate',{expression:"getComputedStyle(document.querySelector('#ad-banner')).display==='none' && !navigator.userActivation.isActive"})).result.value)
  assert.equal((await cdp.send('Runtime.evaluate',{expression:'window.open()===null',userGesture:false})).result.value,true)
  const ad = 'g.doubleclick.net', tracker = 'analytics.adobe.io', custom = 'sub.custom.test'
  const probe = async (domain,allowed) => {
    hits.length = 0
    const ok = await page.evaluate(url=>fetch(url,{cache:'no-store'}).then(r=>r.ok,()=>false),'http://'+domain+':'+port+'/resource')
    assert.equal(ok,allowed,domain)
    assert.equal(hits.includes(domain),allowed,'server hits for '+domain)
  }
  await probe(ad,false)
  await probe(tracker,false)
  await probe(custom,true)
  await until(async()=> (await state()).stats.total.trackers===1)
  assert.deepEqual((await state()).stats.total,{ads:1,scams:0,extended:0,trackers:1,popups:1,custom:0})
  const activeBadge = extensionPage=>extensionPage.evaluate(async()=>{
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true})
    return chrome.action.getBadgeText({tabId:tab.id})
  })
  await page.bringToFront()
  await until(async()=>await activeBadge(ui)==='3')
  await ui.bringToFront()
  assert.equal(await activeBadge(ui),'')
  await page.bringToFront()
  await page.reload()
  await until(async()=>await activeBadge(ui)==='3')
  console.log('PASS toolbar count follows tabs and survives reload')
  console.log('PASS network, cosmetics, popup, exact category counts')
  await ui.click('[href="#protection"]')
  await ui.click('summary')
  assert.equal(await ui.locator('#sources .row').count(),24)
  const match = (url,initiator='https://site.test')=>worker.evaluate(async([url,initiator])=>{
    const result = await chrome.declarativeNetRequest.testMatchOutcome({
      url,initiator,type:'xmlhttprequest'
    })
    return result.matchedRules.map(rule=>rule.ruleId)
  },[url,initiator])
  const matchBlocks = (url,initiator='https://site.test')=>worker.evaluate(async([url,initiator])=>{
    const result = await chrome.declarativeNetRequest.testMatchOutcome({
      url,initiator,type:'xmlhttprequest'
    })
    const ids = result.matchedRules.map(rule=>rule.ruleId)
    if (!ids.length) return []
    const rules = await chrome.declarativeNetRequest.getDynamicRules({ruleIds:ids})
    return rules.filter(r=>r.action.type==='block').map(r=>r.id)
  },[url,initiator])
  assert.ok((await match('https://connect.facebook.net/en_US/fbevents.js')).length)
  assert.ok((await match('https://connect.facebook.net/en_US/sdk.js')).includes(20))
  assert.ok((await matchBlocks('https://redirector.googlevideo.com/videoplayback?id=1')).includes(23))
  assert.deepEqual(await matchBlocks('https://redirector.googlevideo.com/videoplayback?id=1','https://www.youtube.com'),[])
  assert.deepEqual(await matchBlocks('https://redirector.googlevideo.com/videoplayback?id=1','https://www.youtube-nocookie.com'),[])
  await set({socialTrackers:false})
  assert.ok(!(await match('https://connect.facebook.net/en_US/sdk.js')).includes(20))
  await set({socialTrackers:true})
  const extra = await worker.evaluate(async()=>{
    const [rule] = await chrome.declarativeNetRequest.getDynamicRules({ruleIds:[7]})
    for (const host of rule.condition.requestDomains.slice(0,100)) {
      const url = 'https://'+host+'/'
      const result = await chrome.declarativeNetRequest.testMatchOutcome({url,initiator:'https://site.test',type:'xmlhttprequest'})
      if (result.matchedRules.some(match=>match.ruleId===7)) return url
    }
    throw Error('No independent extended rule found')
  })
  assert.ok((await match(extra)).includes(7))
  await ui.click('[data-toggle=extended]')
  await until(async()=>!(await state()).settings.extended)
  assert.ok(!(await match(extra)).includes(7))
  await set({extended:true})
  await set({disabledFilters:['AdGuard DNS filter',"HaGeZi's Multi PRO",'oisd big']})
  assert.ok(!(await match(extra)).includes(7))
  await set({disabledFilters:[]})
  assert.ok((await match(extra)).includes(7))
  console.log('PASS 24 subscriptions, scoped pixel filters and extended toggle')
  await ui.click('[href="#rules"]')
  const add = async (key,value)=>{
    const input=ui.locator('form[data-list='+key+'] input')
    await input.fill(value)
    await input.press('Enter')
    await until(async()=>await input.inputValue()==='')
  }
  await add('blocked','custom.test')
  await probe(custom,false)
  await add('allowlist','site.test')
  await probe(ad,true)
  await probe(custom,true)
  await page.waitForSelector('#ad-banner',{state:'visible',timeout:3000})
  await ui.click('#allowlist button')
  await until(async()=>!(await state()).settings.allowlist.length)
  await probe(ad,false)
  await ui.click('[href="#overview"]')
  await ui.click('[data-toggle=enabled]')
  await until(async()=>!(await state()).settings.enabled)
  await page.bringToFront()
  assert.equal(await activeBadge(ui),'OFF')
  await probe(tracker,true)
  await probe(custom,true)
  await set({enabled:true,ads:false})
  await until(async()=>await activeBadge(ui)==='5')
  await probe(ad,true)
  await probe(tracker,false)
  await set({ads:true})
  await until(async()=> (await state()).stats.total.custom===1)
  console.log('PASS site exemptions, global pause, category switch and custom subdomain')
  await ui.bringToFront()
  await ui.screenshot({path:'output/light.png',fullPage:true})
  await ui.click('[href="#preferences"]')
  await ui.selectOption('#theme','dark')
  await until(async()=> (await state()).settings.theme==='dark')
  await ui.click('[href="#overview"]')
  await ui.waitForSelector('#overview')
  await delay(400)
  await ui.screenshot({path:'output/dashboard.png',fullPage:true})
  await page.bringToFront()
  await worker.evaluate(()=>chrome.action.openPopup())
  await until(()=>ui.evaluate(()=>chrome.extension.getViews({type:'popup'})[0]?.document.querySelector('#host')?.textContent==='www.site.test'))
  const popupDetails = () => ui.evaluate(()=>{
    const doc = chrome.extension.getViews({type:'popup'})[0].document
    return {hidden:doc.querySelector('#log-card').hidden, status:doc.querySelector('#site-status').textContent}
  })
  assert.deepEqual(await popupDetails(), {hidden:true,status:'Protection active'})
  await ui.evaluate(()=>document.querySelector('#tab-details').click())
  await until(async()=>!(await popupDetails()).hidden)
  assert.match((await popupDetails()).status,/blocked in this tab/)
  await ui.evaluate(()=>chrome.storage.local.set({showTabDetails:false}))
  await until(async()=>(await popupDetails()).hidden)
  const toggleSite = ()=>ui.evaluate(()=>chrome.extension.getViews({type:'popup'})[0].document.querySelector('#site').click())
  await toggleSite()
  await until(async()=> (await state()).settings.allowlist.includes('www.site.test'))
  await probe(ad,true)
  await toggleSite()
  await until(async()=> !(await state()).settings.allowlist.length)
  await probe(ad,false)
  console.log('PASS actual toolbar popup, hostname and both toggle directions')
  const popup = await context.newPage()
  await popup.goto(base+'popup.html')
  await popup.waitForSelector('#chart button')
  await delay(400)
  await popup.locator('body').screenshot({path:'output/popup.png'})
  const last = (await state()).filters.updated
  assert.equal(await worker.evaluate(async()=> (await chrome.alarms.get('check-lists')).periodInMinutes),360)
  await worker.evaluate(()=>{globalThis.savedFetch=fetch;globalThis.fetch=async()=>new Response('offline',{status:503})})
  assert.match((await send({type:'update'})).error,/503/)
  assert.equal((await state()).filters.updated,last)
  await probe(tracker,false)
  await worker.evaluate(async()=>{
    const {filters}=await chrome.storage.local.get('filters')
    await chrome.storage.local.set({filters:{...filters,updated:1,error:''}})
    await chrome.alarms.create('check-lists',{when:Date.now()+150,periodInMinutes:360})
  })
  await until(async()=> (await state()).filters.error.includes('503'))
  await worker.evaluate(()=>{globalThis.fetch=globalThis.savedFetch})
  console.log('PASS overdue alarm attempts refresh')
  console.log('PASS failed update retains rules')
  if(process.env.LIVE) {
    const before = (await state()).filters.updated
    assert.deepEqual(await send({type:'update'}),{ok:true})
    assert.ok((await state()).filters.updated>before)
    console.log('PASS live refresh')
  }
  assert.deepEqual(errors,[])
  await context.close()
  context = await launch()
  const reopened = await context.newPage()
  await reopened.goto(base+'options.html')
  await reopened.waitForSelector('#chart button')
  const saved = await reopened.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))
  const restored = await context.newPage()
  await restored.goto('http://www.site.test:'+port)
  await restored.bringToFront()
  assert.equal(await activeBadge(reopened),'')
  for(const domain of [ad,tracker,custom]) {
    const blocked = await restored.evaluate(url=>fetch(url).then(()=>false,()=>true),'http://'+domain+':'+port+'/after')
    assert.equal(blocked,true,domain+' after restart')
  }
  assert.equal(saved.settings.theme,'dark')
  assert.deepEqual(saved.settings.blocked,['custom.test'])
  assert.equal(saved.stats.total.custom,1)
  await until(async()=>await activeBadge(reopened)==='3')
  await reopened.evaluate(()=>chrome.runtime.sendMessage({type:'reset'}))
  assert.equal(await activeBadge(reopened),'')
  assert.equal((await reopened.evaluate(()=>chrome.runtime.sendMessage({type:'state'}))).stats.total.custom,0)
  console.log('PASS persistent settings, counters and reset')
} finally {
  await context?.close()
  server.close()
  await rm(profile,{recursive:true,force:true,maxRetries:3})
}
