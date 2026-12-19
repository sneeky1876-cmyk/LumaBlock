import {chromium} from 'playwright'
import {mkdtemp, copyFile, writeFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

// Run the actual isolated script on a local fixture under a routed Twitch URL.
const dir = await mkdtemp(join(tmpdir(),'luma-twitch-'))
let browser
try {
  await copyFile('extension/content/twitch.js',join(dir,'twitch.js'))
  await writeFile(join(dir,'worker.js'),'chrome.runtime.onInstalled.addListener(()=>{})')
  await writeFile(join(dir,'manifest.json'),JSON.stringify({
    manifest_version:3, name:'Twitch fixture', version:'1', permissions:['storage'],
    background:{service_worker:'worker.js'},
    content_scripts:[{matches:['https://*.twitch.tv/*'],js:['twitch.js']}]
  }))
  browser = await chromium.launchPersistentContext('',{channel:'chromium',headless:true,
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]})
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker')
  const settings = patch => worker.evaluate(settings=>chrome.storage.local.set({settings}),patch)
  const page = await browser.newPage()
  page.setDefaultTimeout(4500)
  await page.route('https://www.twitch.tv/**',route=>route.fulfill({contentType:'text/html',body:`
    <div data-a-target="video-player" style="position:relative">
      <video></video><span data-a-target="video-ad-countdown" hidden>Ad 1</span>
    </div><aside class="stream-display-ad">Display</aside>`}))
  await page.goto('https://www.twitch.tv/channel')
  const marker = hidden=>page.locator('span').evaluate((element,value)=>{element.hidden=value},hidden)
  const verify = async (covered, muted=covered) => {
    await page.waitForFunction(([expected, sound])=>{
      const video=document.querySelector('video')
      return video.muted===sound && (getComputedStyle(video).filter==='brightness(0)')===expected &&
        !!document.querySelector('button')===expected
    },[covered,muted])
  }
  await page.locator('aside').waitFor({state:'hidden'})
  await verify(false)
  await marker(false)
  await verify(true)
  await marker(true)
  await verify(false)
  await page.locator('video').evaluate(video=>{video.muted=true})
  await marker(false)
  await verify(true)
  await marker(true)
  await verify(false,true)
  await marker(false)
  await verify(true)
  await page.locator('video').evaluate(video=>{video.muted=false})
  await verify(false)
  await page.locator('span').evaluate(node=>node.append('2'))
  await page.waitForTimeout(200)
  assert.equal(await page.locator('button').count(),0)
  await marker(true)
  await page.waitForTimeout(180)
  await marker(false)
  await verify(true)
  await page.locator('button').click()
  await verify(false)
  for(const patch of [{allowlist:['twitch.tv']},{enabled:false},{twitch:false},{ads:false}]){
    await settings(patch)
    await page.locator('aside').waitFor({state:'visible'})
    await verify(false)
    await settings({})
    await verify(true)
  }
  await page.evaluate(()=>history.pushState({},'','/another'))
  await verify(false)
  await page.evaluate(()=>document.querySelector('div').replaceWith(document.querySelector('div').cloneNode(true)))
  await verify(true)
  await page.evaluate(()=>document.querySelector('div').append(document.createElement('video')))
  await verify(false)
  console.log('PASS Twitch fixture: marker, mute restoration, overrides, site/global switches, navigation, replacement and ambiguous players')
} finally {
  await browser?.close()
  await rm(dir,{recursive:true,force:true,maxRetries:3})
}
