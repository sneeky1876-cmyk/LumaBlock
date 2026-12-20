import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {cp,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {gunzipSync,gzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {tmpdir} from 'node:os'
const path = await mkdtemp(resolve(tmpdir(),'luma-warning-'))
let browser
try {
  await cp('dist/LumaBlock',path,{recursive:true})
  const file = resolve(path,'data/domains.json.gz')
  const data = JSON.parse(gunzipSync(await readFile(file)))
  assert.ok(data.scams.length>4000)
  data.scams.push('fraud.test')
  await writeFile(file,gzipSync(JSON.stringify(data)))
  browser = await chromium.launchPersistentContext('',{channel:'chromium',args:[
    '--disable-extensions-except='+path,'--load-extension='+path,'--host-resolver-rules=MAP *.test 127.0.0.1']})
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker',{timeout:10000})
  const base = new URL('/',worker.url()).href
  const page = await browser.newPage()
  await page.goto(base+'ui/options.html')
  await page.waitForSelector('#chart button',{timeout:8000})
  const warning = await browser.newPage()
  const url = 'http://shop.fraud.test/checkout?private=123'
  await warning.goto(url).catch(()=>{})
  await warning.waitForURL(base+'warning.html#shop.fraud.test',{timeout:4000})
  assert.equal(await warning.locator('#host').innerText(),'shop.fraud.test')
  await warning.click('summary')
  await warning.route('https://shop.fraud.test/**',route=>route.fulfill({body:'trusted'}))
  await warning.click('#trust')
  await warning.waitForURL('https://shop.fraud.test/',{timeout:8000})
  await page.click('nav [href="#advanced"]')
  await page.click('[href="#rules"]')
  await page.click('#trustedSites button',{timeout:4000})
  await page.waitForFunction(async()=>!(await chrome.runtime.sendMessage({type:'state'})).settings.trustedSites.length)
  await warning.goto(url).catch(()=>{})
  await warning.waitForURL(base+'warning.html#shop.fraud.test',{timeout:4000})
  console.log('PASS warning redirects, hostname privacy, trusted site exception and removal')
} finally {
  await browser?.close()
  await rm(path,{recursive:true,force:true,maxRetries:3})
}
