import {chromium} from 'playwright'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const path=resolve('dist/LumaBlock')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',args:['--disable-extensions-except='+path,'--load-extension='+path]})
try {
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const id=new URL(worker.url()).hostname
 const options='chrome-extension://'+id+'/ui/options.html#filter-lists'
 const page=await ctx.newPage()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>console.log(e.message))
 page.on('dialog',d=>d.accept())
 await page.goto(options)
 await page.waitForFunction(async()=>!!(await chrome.storage.local.get('settings')).settings)
 const api=async()=>page.evaluate(async()=> (await chrome.runtime.sendMessage({type:'imports'})).allowed)
 assert.equal(await api(),false)
 const details=await ctx.newPage()
 await details.goto('chrome://extensions/?id='+id)
 await details.waitForTimeout(600)
 const upload=async(kind,name,text)=>{
   const chosen=page.waitForEvent('filechooser')
   await page.click('[data-file='+kind+']')
   await (await chosen).setFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)})
 }
 let items=page.locator('#list-items li')
 const switchFor=i=>items.nth(i).getByRole('switch')
 const set=async patch=>assert.ok((await page.evaluate(patch=>chrome.runtime.sendMessage({type:'set',patch}),patch)).ok)
 const matched=()=>page.evaluate(async()=> (await chrome.declarativeNetRequest.testMatchOutcome({
    url:'https://test-filter.example/ad.js',type:'script',initiator:'https://site.test'
 })).matchedRules.some(r=>r.ruleId===3))
 await page.bringToFront()
 await page.click('#add-list')
 await upload('list','bad.txt','example.com#@#.ad:xpath(not-supported)')
 await page.locator('#list-status.failed').waitFor()
 await upload('list','local.txt','test-filter.example\n0.0.0.0 other.example\n||third.example^$third-party\n@@||allowed.example^\n||path.example/ad.js$script\nsite.test##.promo-box\nexample.com#@#.skip:xpath(not-supported)')
 await items.first().waitFor()
 assert.match(await items.first().innerText(),/6 rules · 1 skipped/)
 assert.equal(await matched(),false)
 await switchFor(0).click()
 await page.waitForSelector('#list-items [aria-checked=true]')
 assert.equal(await matched(),true)
 await page.click('nav [href="#advanced"]')
 await page.click('[href="#scripts"]')
 items=page.locator('#script-items li')
 await page.fill('#script-host','site.test')
 await upload('script','example.js','document.body.dataset.imported="yes"')
 await items.first().waitFor()
 await items.first().locator('summary').click()
 assert.equal(await items.first().locator('pre').textContent(),'document.body.dataset.imported="yes"')
 await switchFor(0).click()
 await page.locator('#script-status.failed').waitFor()
 await details.bringToFront()
 await details.locator('#allow-user-scripts cr-toggle').click({timeout:4000})
 await details.waitForTimeout(300)
 await page.bringToFront()
 if(!await api()) {
   const started=ctx.waitForEvent('serviceworker',{timeout:5000})
   await page.evaluate(()=>chrome.runtime.reload()).catch(()=>{})
   await started
   await page.goto(options.replace('#filter-lists','#scripts'))
 }
 await page.bringToFront()
 assert.equal(await api(),true)
 await switchFor(0).click()
 await page.waitForFunction(()=>document.querySelectorAll('#script-items [aria-checked=true]').length===1)
 await page.reload()
 await items.first().waitFor()
 assert.equal(await switchFor(0).getAttribute('aria-checked'),'true')
 await page.screenshot({path:'output/imports.png',animations:'disabled'})
 await page.setViewportSize({width:390,height:844})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await ctx.route('https://*.test/**',route=>route.fulfill({contentType:'text/html',body:'<body>OK</body>'}))
 const target=await ctx.newPage()
 const visit=async(host,yes)=>{
   await target.goto('https://'+host+'/')
   if(yes) await target.locator('body[data-imported=yes]').waitFor({timeout:3000})
   else {await target.waitForTimeout(300);assert.equal(await target.locator('body').getAttribute('data-imported'),null)}
 }
 await visit('site.test',true)
 await visit('sub.site.test',false)
 await set({allowlist:['site.test']})
 await visit('site.test',false)
 assert.equal(await matched(),false)
 await set({enabled:false,allowlist:[]})
 assert.equal(await matched(),false)
 await visit('site.test',false)
 await set({enabled:true})
 await visit('site.test',true)
 assert.equal(await matched(),true)
 await page.bringToFront()
 await items.first().getByText('Remove').click()
 await items.first().waitFor({state:'detached'})
 await page.setViewportSize({width:1100,height:800})
 await page.click('nav [href="#filter-lists"]')
 items=page.locator('#list-items li')
 await page.click('#add-list')
 await items.first().getByText('Remove').click()
 await items.first().waitFor({state:'detached'})
 assert.equal(await matched(),false)
 await visit('site.test',false)
 await upload('list','cosmetics.txt',[
   '##.generic-ad', 'site.test#@#.generic-ad',
   'site.test##.card:has-text(Sponsored)', 'site.test##.style-target:style(color: rgb(255, 0, 0) !important)',
   'site.test##.remove-target:remove()', 'site.test##+js(ra, data-test-attr, .remove-attr, stay)',
   'site.test##+js(set, importFlag, true)', 'site.test##+js(aeld, test-event, blockedHandler)'
 ].join('\n'))
 await items.first().waitFor()
 await switchFor(0).click()
 await page.waitForSelector('#list-items [aria-checked=true]')
 await ctx.route('https://site.test/procedural',route=>route.fulfill({contentType:'text/html',body:
   '<body><div class="generic-ad">Generic</div><div class="card">Sponsored</div><div class="style-target" style="color:blue">Style</div><div class="remove-target">Removed</div><div class="remove-attr" data-test-attr="yes">Attribute</div><script>window.importFlag=false</script></body>'}))
 await target.goto('https://site.test/procedural')
 await target.waitForFunction(()=>window.importFlag===true && getComputedStyle(document.querySelector('.card')).display==='none' && !document.querySelector('.remove-target'))
 assert.notEqual(await target.locator('.generic-ad').evaluate(el=>getComputedStyle(el).display),'none')
 assert.equal(await target.locator('.style-target').evaluate(el=>getComputedStyle(el).color),'rgb(255, 0, 0)')
 await target.waitForFunction(()=>!document.querySelector('.remove-attr').hasAttribute('data-test-attr'))
 assert.equal(await target.evaluate(()=>{
   let triggered=false
   window.addEventListener('test-event',function blockedHandler(){triggered=true})
   window.dispatchEvent(new Event('test-event'))
   return triggered
 }),false)
 await target.locator('.card').evaluate(el=>el.textContent='Article')
 await target.waitForFunction(()=>getComputedStyle(document.querySelector('.card')).display!=='none')
 await target.locator('.card').evaluate(el=>el.textContent='Sponsored')
 await target.waitForFunction(()=>getComputedStyle(document.querySelector('.card')).display==='none')
 await set({enabled:false})
 await target.waitForFunction(()=>window.importFlag===false && getComputedStyle(document.querySelector('.card')).display!=='none' && !!document.querySelector('.remove-target'))
 assert.equal(await target.locator('.style-target').evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 255)')
 assert.equal(await target.locator('.remove-attr').getAttribute('data-test-attr'),'yes')
 assert.equal(await target.evaluate(()=>{
   let triggered=false
   window.addEventListener('test-event',function blockedHandler(){triggered=true},{once:true})
   window.dispatchEvent(new Event('test-event'))
   return triggered
 }),true)
 console.log('PASS imports')
} finally {await ctx.close()}
