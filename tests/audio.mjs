import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const path = resolve('dist/LumaBlock')
const context = await chromium.launchPersistentContext('', {
  channel:'chromium',args:['--disable-extensions-except='+path,'--load-extension='+path]
})
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  while (!await worker.evaluate(async()=>!!(await chrome.storage.local.get('settings')).settings)) await delay(100)
  const page = await context.newPage()
  const settings = await worker.evaluate(async()=> (await chrome.storage.local.get('settings')).settings)
  const set = patch => worker.evaluate(settings=>chrome.storage.local.set({settings}),{...settings,...patch})
  await set({})
  await context.route('**/*',route=>route.fulfill({contentType:'text/html',body:`
    <div id="leaderboard-ad-element">banner</div>
    <div data-context-item-type="ad">outside</div>
    <div class="soundList__item"><span class="sc-promoted-icon-medium">sponsored</span></div>
    <footer data-testid="now-playing-bar" id="bar"><span>Advertisement</span></footer>
    <audio></audio>`}))
  await page.goto('https://open.spotify.com/')
  const id = await worker.evaluate(async()=> (await chrome.tabs.query({url:'https://open.spotify.com/*'}))[0].id)
  const check = async expected=>{
    for (let i=0;i<80;i++) {
      if (await worker.evaluate(async id=>(await chrome.tabs.get(id)).mutedInfo.muted,id) === expected) return
      await delay(25)
    }
    assert.fail('Expected tab muted = '+expected)
  }
  const ad = on=>page.evaluate(on=>document.querySelector('#bar').setAttribute('data-testadtype',on?'ad-type-ad':'track'),on)
  await page.locator('#leaderboard-ad-element').waitFor({state:'hidden'})
  await check(false)
  await ad(true)
  await check(true)
  await page.evaluate(()=>document.querySelector('#bar').style.display='none')
  await check(false)
  await page.evaluate(()=>document.querySelector('#bar').style.display='')
  await check(true)
  await ad(false)
  await check(false)
  await page.evaluate(()=>document.querySelector('#bar').innerHTML='<div data-testid="ad-controls">Ad</div>')
  await check(true)
  for (const patch of [{allowlist:['spotify.com']},{enabled:false},{audio:false},{ads:false}]) {
    await set(patch)
    await check(false)
    await set({})
    await check(true)
  }
  await worker.evaluate(id=>chrome.tabs.update(id,{muted:false}),id)
  await page.evaluate(()=>document.querySelector('#bar').append('still ad'))
  await delay(120)
  await check(false)
  await page.evaluate(()=>document.querySelector('#bar').replaceChildren())
  await delay(100)
  await ad(true)
  await check(true)
  assert.deepEqual(await page.locator('audio').evaluate(a=>[a.muted,a.volume,a.playbackRate]),[false,1,1])
  await page.goto('https://soundcloud.com/')
  await check(false)
  await page.locator('.soundList__item').waitFor({state:'hidden'})
  await set({cosmetic:false})
  await page.locator('.soundList__item').waitFor({state:'visible'})
  const matches = (url,initiator)=>worker.evaluate(async ({url,initiator})=>
    (await chrome.declarativeNetRequest.testMatchOutcome({url,initiator,type:'xmlhttprequest'})).matchedRules.filter(r=>[400,401].includes(r.ruleId)).length,{url,initiator})
  const spotify = 'https://open.spotify.com'
  assert.equal(await matches('https://spclient.wg.spotify.com/ad-logic/v1',spotify),1)
  assert.equal(await matches('https://api-v2.soundcloud.com/audio-ads?foo','https://soundcloud.com'),1)
  assert.equal(await matches('https://api-v2.soundcloud.com/audio-ads?foo',spotify),0)
  assert.equal(await matches('https://spclient.wg.spotify.com/audio/v1',spotify),0)
  console.log('Audio protection checks passed')
} finally {
  await context.close()

}
