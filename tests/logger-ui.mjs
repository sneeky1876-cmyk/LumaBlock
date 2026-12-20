import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'

const server = createServer((req,res) => res.writeHead(200, {'Content-Type':'text/html','Access-Control-Allow-Origin':'*'}).end('<body>Test</body>'))
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const port = server.address().port
const path = resolve('dist/LumaBlock')
const ctx = await chromium.launchPersistentContext('',{channel:'chromium',args:[
  '--disable-extensions-except='+path,'--load-extension='+path,'--no-proxy-server',
  '--host-resolver-rules=MAP *.test 127.0.0.1, MAP tracker.test 127.0.0.1'
]})
try {
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
  const ui=await ctx.newPage()
  const errors=[]
  ui.on('pageerror',error=>errors.push(error.message))
  ui.setDefaultTimeout(12000)
  await ui.goto(new URL('/ui/options.html#logger',worker.url()).href)
  await ui.waitForFunction(()=>document.querySelector('#status').textContent==='Active')
  const send=message=>ui.evaluate(message=>chrome.runtime.sendMessage(message),message)
  assert.ok((await send({type:'set',patch:{blocked:['tracker.test']}})).ok)
  const first=await ctx.newPage(), second=await ctx.newPage()
  await first.goto('http://first.test:'+port)
  await second.goto('http://second.test:'+port)
  const request=(page,path)=>page.evaluate(url=>fetch(url).then(()=>true,()=>false),'http://tracker.test:'+port+'/'+path)
  assert.equal(await request(first,'first-block'),false)
  await ui.bringToFront()
  const row=ui.locator('#logger-list .logger-row').filter({hasText:'first-block'})
  await row.waitFor()
  assert.match(await row.textContent(),/first\.test/)
  assert.match(await row.textContent(),/xmlhttprequest/)
  await row.getByRole('button',{name:'Allow on site tracker.test on first.test'}).click()
  await ui.waitForFunction(async()=>
    (await chrome.storage.local.get('settings')).settings.siteRules.includes('first.test>tracker.test:allow'))
  assert.equal(await request(first,'allowed'),true)
  assert.equal(await request(second,'second-block'),false)
  await ui.bringToFront()
  await ui.locator('#logger-list .logger-row').filter({hasText:'second-block'}).waitFor()
  await ui.selectOption('#logger-site','first.test')
  assert.ok(await row.count())
  assert.equal(await ui.getByText('second-block',{exact:false}).count(),0)
  await ui.selectOption('#logger-site','')
  await ui.click('#logger-live')
  assert.equal(await ui.getAttribute('#logger-live','aria-pressed'),'false')
  await second.bringToFront()
  assert.equal(await request(second,'paused-block'),false)
  await ui.bringToFront()
  await ui.waitForTimeout(1700)
  assert.equal(await ui.getByText('paused-block',{exact:false}).count(),0)
  await ui.click('#logger-refresh')
  await ui.locator('#logger-list .logger-row').filter({hasText:'paused-block'}).waitFor()
  await ui.click('nav [href="#rules"]')
  await ui.fill('#rule-site','second.test')
  await ui.fill('#rule-target','tracker.test')
  await ui.selectOption('#rule-action','allow')
  await ui.click('#site-rule-form button')
  await ui.locator('#siteRules li').filter({hasText:'second.test'}).waitFor()
  assert.equal(await request(second,'manual-allow'),true)
  await ui.bringToFront()
  await ui.fill('#rules-search','second.test')
  assert.equal(await ui.locator('#siteRules li').count(),1)
  await ui.locator('#siteRules li').getByRole('button',{name:'Reset rule for tracker.test on second.test'}).click()
  await ui.getByText('No matching rules.').waitFor()
  assert.equal(await request(second,'manual-reset'),false)
  assert.deepEqual((await send({type:'state'})).settings.siteRules,['first.test>tracker.test:allow'])
  assert.deepEqual(errors,[])
  console.log('PASS logger attribution, scoped exceptions, source filter, live pause, manual rule and reset')
} finally {
  await ctx.close()
  await new Promise(r=>server.close(r))
}
