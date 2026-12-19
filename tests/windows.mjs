import {chromium} from 'playwright'
import {mkdtemp, copyFile, writeFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const dir = await mkdtemp(join(tmpdir(), 'lumablock-windows-'))
let browser
try {
  const scripts = ['popup.js','protection.js']
  for (const script of scripts) await copyFile('extension/content/'+script,join(dir,script))
  await writeFile(join(dir,'worker.js'),`
    globalThis.reports = []
    chrome.runtime.onMessage.addListener(msg=>{ reports.push(msg.type) })
  `)
  await writeFile(join(dir,'manifest.json'),JSON.stringify({
    manifest_version:3, name:'Window guard tests', version:'1', permissions:['storage'],
    background:{service_worker:'worker.js'},
    content_scripts:scripts.map((name,i)=>({
      js:[name],matches:['https://*.test/*'],world:i?'ISOLATED':'MAIN',run_at:'document_start'
    }))
  }))
  browser = await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]})
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker')
  const set = settings=>worker.evaluate(settings=>chrome.storage.local.set({settings}),settings)
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  await browser.route('https://**/*',route=>route.fulfill({contentType:'text/html',body:`
    <div class="ad-banner">Banner</div>
    <div id="play" onclick="window.result = window.open('https://promo.test','promo')===null">Play</div>
    <button id="offer" onclick="window.promoBlocked=window.open('https://promo.test/popunder')===null">Play</button>
    <button id="auth" onclick="window.open('https://auth.test','login','width=400,height=400')">Log in</button>
    <a id="link" href="https://target.test" target="_blank" onclick="window.hijack = window.open('https://promo.test')===null">Visit</a>
    <div id="article" onclick="document.querySelector('#scriptlink').click()">Read</div>
    <a href="https://promo.test" id="scriptlink" target="_blank"></a>
    <div class="interstitial-ad">Ad</div>
    <div class="interstitial">Legitimate message</div>
  `}))
  await page.goto('https://www.site.test/')
  await page.waitForSelector('.ad-banner',{state:'hidden'})
  await page.waitForSelector('.interstitial-ad[data-luma-dismissed-ad]',{state:'attached'})
  assert.ok(await page.locator('.interstitial').isVisible())
  await page.evaluate(()=>{
    const dialog = document.createElement('dialog')
    dialog.id = 'ad-modal'
    document.body.append(dialog)
    dialog.showModal()
  })
  await page.waitForFunction(()=>!document.querySelector('dialog').open)
  await page.click('#play')
  assert.ok(await page.evaluate(()=>window.result))
  await page.click('#offer')
  assert.ok(await page.evaluate(()=>window.promoBlocked))
  await page.click('#article')
  assert.equal(browser.pages().length,2)
  const open = async selector=>{
    const [popup] = await Promise.all([page.waitForEvent('popup'),page.click(selector)])
    const host = new URL(popup.url()).hostname
    await popup.close()
    return host
  }
  assert.equal(await open('#auth'),'auth.test')
  assert.equal(await open('#link'),'target.test')
  assert.ok(await page.evaluate(()=>window.hijack))
  const reports = await worker.evaluate(()=>globalThis.reports)
  assert.equal(reports.filter(type=>type==='popup').length,4)
  assert.equal(reports.filter(type=>type==='interstitial').length,2)
  await set({strictPopups:false,interstitials:false})
  await page.waitForSelector('.interstitial-ad')
  assert.equal(await open('#play'),'promo.test')
  await set({allowlist:['site.test']})
  await page.waitForSelector('.ad-banner')
  assert.equal(await open('#play'),'promo.test')
  console.log('PASS popup hijacking, synthetic links, auth, user navigation, interstitials, dialogs, toggles and parent exceptions')
} finally {
  await browser?.close()
  await rm(dir,{recursive:true,force:true,maxRetries:3})
}
