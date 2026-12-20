import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'

const path = resolve('dist/LumaBlock')
const {cosmeticsBySource} = JSON.parse(gunzipSync(await readFile(path + '/data/domains.json.gz')))
// Derive a unique selector from the installed lists so the fixture survives feed updates.
const entries = Object.entries(cosmeticsBySource)
let sample
for (const [title, map] of entries) {
  for (const [host, sels] of Object.entries(map)) {
    const selector = sels.find(sel => /^#[A-Za-z][\w-]{6,}$/.test(sel) &&
      !entries.some(([other, rules]) => other !== title && rules[host]?.includes(sel)))
    if (selector) { sample = {title,host,selector}; break }
  }
  if (sample) break
}
assert.ok(sample)
const {title,host,selector} = sample
const server = createServer((req,res) => res.writeHead(200, {'Content-Type':'text/html'}).end(
  '<body><div id="'+selector.slice(1)+'">sample</div><div class="ad-placeholder">advert</div><article>content</article>'))
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const port = server.address().port
const ctx = await chromium.launchPersistentContext('',{channel:'chromium',args:[
  '--disable-extensions-except='+path,'--load-extension='+path,'--no-proxy-server',
  '--host-resolver-rules=MAP * 127.0.0.1'
]})
try {
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
  const ui=await ctx.newPage()
  await ui.goto(new URL('/ui/options.html',worker.url()).href)
  const send=message=>ui.evaluate(message=>chrome.runtime.sendMessage(message),message)
  await send({type:'state'})
  const page=await ctx.newPage()
  page.setDefaultTimeout(6000)
  await page.goto('http://publisher.test:'+port+'/search?q=shoes&qid=inventory&si=session&pp=3&utm_source=test')
  assert.equal(new URL(page.url()).search,'?q=shoes&qid=inventory&si=session&pp=3')
  await page.goto('http://'+host+':'+port+'/')
  const sampleNode=page.locator(selector)
  await sampleNode.waitFor({state:'attached'})
  await sampleNode.waitFor({state:'hidden'})
  const set=async patch=>assert.deepEqual(await send({type:'set',patch}),{ok:true})
  await set({disabledFilters:[title]})
  await sampleNode.waitFor({state:'visible'})
  await page.reload()
  await sampleNode.waitFor({state:'visible'})
  await set({disabledFilters:[]})
  await sampleNode.waitFor({state:'hidden'})
  assert.ok(await page.locator('article').isVisible())
  assert.ok(await page.locator('.ad-placeholder').isHidden())
  await page.waitForFunction(()=>navigator.globalPrivacyControl === true)
  await set({gpc:false})
  await page.waitForFunction(()=>navigator.globalPrivacyControl !== true)
  const personal = (before,text) => send({type:'imports',patch:{kind:'list',action:'personal',before,text}})
  const exception = host+'#@#.ad-placeholder'
  await personal('',exception)
  await page.locator('.ad-placeholder').waitFor({state:'visible'})
  await personal(exception,'')
  await page.locator('.ad-placeholder').waitFor({state:'hidden'})
  console.log('PASS query safety and live list ownership across reload, disable and re-enable')
} finally {
  await ctx.close()
  await new Promise(r=>server.close(r))
}
