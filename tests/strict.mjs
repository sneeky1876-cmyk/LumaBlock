import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {strictLists} from '../extension/strict-lists.js'
await mkdir('output',{recursive:true})
const path=resolve('dist/LumaBlock')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',args:['--disable-extensions-except='+path,'--load-extension='+path]})
try {
 const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const ui=await ctx.newPage()
 ui.setDefaultTimeout(20000)
 const errors=[]
 ctx.on('weberror',e=>errors.push(e.error().message))
 const send=m=>ui.evaluate(m=>chrome.runtime.sendMessage(m),m)
 await ui.goto(new URL('/ui/options.html',w.url()).href)
 await ui.waitForSelector('#storage-used')
 assert.match(await ui.innerText('#storage-used'),/storage$/)
 assert.equal(await ui.locator('.health-label').count(),0)
 await send({type:'set',patch:{theme:'dark'}})
 await ui.click('nav [href="#advanced"]')
 await ui.click('[href="#scripts"]')
 assert.equal(await ui.locator('#twitch-credit a').first().getAttribute('href'),'https://github.com/Helli24/TwitchAdSolutions')
 assert.match(await ui.innerText('#twitch-credit'),/Installed/)
 await ui.waitForTimeout(300)
 await ui.screenshot({path:'output/veyl-credit.png'})
 if (!process.env.LIVE_STRICT) await w.evaluate(()=>{
   const orig=fetch
   globalThis.fetch=(url,options)=>{
     if(!String(url).endsWith('/native.tiktok.extended.txt'))return orig(url,options)
     return Promise.resolve(new Response("! Title: HaGeZi's TikTok Extended Tracker - fixture\n"+Array.from({length:600},(_,i)=>'||tracker'+i+'.test^').join('\n')))
   }
 })
 await ui.click('nav [href="#filter-lists"]')
 await ui.click('#strict-panel summary')
 await ui.waitForSelector('[data-strict]')
 const selected=ui.locator('[data-strict]:checked')
 assert.equal(await selected.count(),0)
 assert.equal(await ui.locator('[data-strict]').count(),strictLists.length)
 await ui.waitForTimeout(300)
 await ui.locator('#strict-panel').screenshot({path:'output/veyl-strict.png'})
 const rules=()=>w.evaluate(async()=>(await chrome.declarativeNetRequest.getDynamicRules({ruleIds:[47]}))[0]?.condition.requestDomains.length || 0)
 assert.equal(await rules(),0)
 const change=async(id,on)=>{
   await ui.locator('[data-strict="'+id+'"]').setChecked(on)
   await ui.waitForFunction(()=>/enabled\.|removed\./.test(document.querySelector('#strict-status').textContent)||document.querySelector('#strict-status').classList.contains('failed'))
   assert.equal(await ui.locator('#strict-status.failed').count(),0,await ui.innerText('#strict-status'))
   console.log(id,on,await rules())
 }
 await ui.fill('#filter-search','TikTok')
 assert.equal(await ui.locator('[data-strict]:visible').count(),1)
 await change('native.tiktok.extended',true)
 assert.ok(await rules()>=500)
 await ui.reload()
 await ui.waitForFunction(()=>document.querySelectorAll('[data-strict]:checked').length===1)
 await ui.click('#strict-panel summary')
 await change('native.tiktok.extended',false)
 assert.equal(await rules(),0)
 if(process.env.LIVE_STRICT) {
   for(const id of ['pro.plus','ultimate','tif.medium','blocklist-referral-native','social']) await change(id,true)
   assert.equal(await selected.count(),4)
   assert.ok(await rules()>300000)
   await send({type:'set',patch:{enabled:false}})
   assert.equal(await rules(),0)
   await send({type:'set',patch:{enabled:true}})
   assert.ok(await rules()>300000)
 }
 await ui.setViewportSize({width:390,height:850})
 assert.equal(await ui.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
 assert.deepEqual(errors,[])
 console.log('PASS optional feeds, storage line, VAFT credit and persistence')
}finally{await ctx.close()}
