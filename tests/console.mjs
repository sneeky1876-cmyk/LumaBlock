import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'

await mkdir('output',{recursive:true})
const path=resolve('dist/LumaBlock')
let icon
const server=createServer((req,res)=>{
  if(req.url.startsWith('/favicon.ico')) return res.writeHead(200,{'Content-Type':'image/png'}).end(icon)
  res.writeHead(200,{'Content-Type':'text/html'}).end('<link rel="icon" href="/favicon.ico"><body>Test</body>')
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const port=server.address().port
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',colorScheme:'dark',args:['--disable-extensions-except='+path,'--load-extension='+path,'--no-proxy-server','--host-resolver-rules=MAP *.test 127.0.0.1']})
try {
 const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const page=await ctx.newPage()
 page.setDefaultTimeout(12000)
 const errors=[]
 ctx.on('weberror',e=>errors.push(e.error().message))
 const url=new URL('/ui/options.html#advanced',w.url()).href
 icon=Buffer.from(await page.evaluate(()=>{
   const c=document.createElement('canvas')
   c.width=c.height=32
   const g=c.getContext('2d')
   g.fillStyle='#7550ef'
   g.beginPath()
   g.roundRect(0,0,32,32,8)
   g.fill()
   g.fillStyle='white'
   g.fillRect(7,8,18,4)
   g.fillRect(14,12,4,13)
   return c.toDataURL().split(',')[1]
 }),'base64')
 await page.goto(url)
 await page.waitForSelector('#advanced-rows .value:enabled')
 await page.keyboard.press('/')
 assert.equal(await page.evaluate(()=>document.activeElement.id),'advanced-search')
 await page.check('#descriptions')
 await page.selectOption('#duration','30')
 await page.waitForFunction(async()=> (await chrome.storage.local.get('settings')).settings.pauseMinutes===30)
 await page.reload()
 await page.waitForSelector('#advanced-rows.expanded')
 await page.uncheck('#descriptions')
 await page.screenshot({animations:'disabled',path:'output/console.png'})
 await page.click('#show-firewall')
 await page.fill('#resource-text','example.org 3p-script allow')
 assert.ok(await page.isDisabled('#commit'))
 await page.fill('#resource-text','site.test 3p-image block')
 await page.keyboard.press('Control+s')
 await page.waitForFunction(()=>document.querySelector('#resource-count').textContent==='1 rule')
 await page.reload()
 await page.click('#show-firewall')
 await page.waitForSelector('#resource-text:enabled')
 assert.equal(await page.inputValue('#resource-text'),'site.test 3p-image block')
 const target=await ctx.newPage()
 await target.goto('http://www.site.test:'+port)
 const imageLoaded=host=>target.evaluate(url=>new Promise(r=>{
   const img=new Image()
   img.onerror=()=>r(false)
   img.onload=()=>r(true)
   img.src=url
 }),'http://'+host+':'+port+'/favicon.ico?'+Math.random())
 // Use fetchable images on a distinct third party.
 assert.ok(await imageLoaded('static.site.test'))
 assert.equal(await imageLoaded('cdn.test'),false)
 const popup=await ctx.newPage()
 await target.bringToFront()
 await page.waitForFunction(async()=>!!(await chrome.tabs.query({active:true,currentWindow:true}))[0].favIconUrl)
 await popup.goto(new URL('popup.html',url).href)
 await popup.waitForSelector('#host')
 await popup.waitForSelector('#favicon',{timeout:5000})
 await popup.locator('body').screenshot({animations:'disabled',path:'output/toolbar.png'})
 assert.equal(await popup.innerText('#host'),'www.site.test')
 assert.equal(await popup.innerText('#pause-label'),'Pause 30m')
 assert.ok(await popup.isVisible('#favicon'))
 assert.deepEqual(await popup.evaluate(()=>{
   const g=document.createElement('canvas').getContext('2d')
   g.drawImage(document.querySelector('#favicon'),0,0,32,32)
   return [...g.getImageData(7,18,1,1).data]
 }),[117,80,239,255])
 const stale=await page.evaluate(()=>chrome.runtime.sendMessage({type:'set',patch:{siteResources:[]},beforeRules:''}))
 assert.match(stale.error,/changed elsewhere/)
 assert.ok(await popup.evaluate(()=>document.querySelector('#activity').scrollHeight<=document.querySelector('#activity').clientHeight))
 await popup.click('[aria-controls=resources]')
 assert.ok(await popup.isDisabled('[data-resource="3p-image"]'))
 await popup.click('[data-resource="3p-script"]')
 await popup.waitForSelector('[data-resource="3p-script"][aria-pressed=true]')
 await popup.click('#temp-pause')
 await popup.waitForSelector('#site[aria-checked=false]')
 assert.ok(await imageLoaded('cdn.test'))
 await popup.click('[aria-controls=log-card]')
 assert.ok(await popup.isVisible('#log-card'))
 assert.deepEqual(errors,[])
 console.log('PASS site rules, inheritance, pause, favicon, keyboard and persistence')
}finally{await ctx.close();server.close()}
