import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {copyFile,mkdtemp,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

const path = await mkdtemp(join(tmpdir(),'luma-youtube-'))
const matches = ['https://www.youtube.com/*']
const scripts = ['youtube-player.js','youtube.js']
for(const file of scripts) await copyFile('extension/content/'+file,join(path,file))
await writeFile(join(path,'manifest.json'),JSON.stringify({
  manifest_version:3,version:'1',name:'YouTube test',permissions:['storage'],
  background:{service_worker:'worker.js'},
  content_scripts:scripts.map((file,i)=>({matches,run_at:'document_start',
    world:i?'ISOLATED':'MAIN',js:[file]}))
}))
await writeFile(join(path,'worker.js'),`self.skips=0
chrome.runtime.onMessage.addListener(m=>{if(m.type==='youtubeBlock') self.skips++})`)
const context = await chromium.launchPersistentContext('', {
  channel:'chromium',args:['--disable-extensions-except='+path,'--load-extension='+path]
})
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  const settings = patch=>worker.evaluate(settings=>chrome.storage.local.set({settings}),patch)
  const data = {videoDetails:{videoId:'fixture'},playabilityStatus:{status:'OK'},
    streamingData:{adaptiveFormats:[{quality:'hd1080',audioQuality:'high'}]},
    playerAds:[{}],adPlacements:[{}],adSlots:[{}]}
  await context.route('https://www.youtube.com/**',route=>{
    if(route.request().url().includes('youtubei/')) return route.fulfill({json:data})
    return route.fulfill({contentType:'text/html',body:`<div id="movie_player">
      <video></video><button class="ytp-skip-ad-button" disabled>Skip</button>
    </div><ytd-ad-slot-renderer>Ad</ytd-ad-slot-renderer>`})
  })
  const page = await context.newPage()
  await page.goto('https://www.youtube.com/watch?v=fixture')
  const slot = page.locator('ytd-ad-slot-renderer')
  await slot.waitFor({state:'hidden',timeout:3000})
  const initial = await page.evaluate(data=>{
    window.ytInitialPlayerResponse=data
    return window.ytInitialPlayerResponse
  },data)
  const cleaned = {...data,playerAds:[],adPlacements:[],adSlots:[]}
  assert.deepEqual(initial,cleaned)
  const player = ()=>page.evaluate(()=>fetch('/youtubei/v1/player?test').then(r=>r.json()))
  assert.deepEqual(await player(),cleaned)
  await page.evaluate(()=>{
    const button = document.querySelector('button')
    const video = document.querySelector('video')
    video.volume = 0.6
    video.playbackRate = 1.25
    window.clicks = 0
    button.onclick = ()=>{ clicks++; button.parentElement.className='' }
    button.parentElement.className='ad-showing'
  })
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(()=>clicks),0)
  await page.evaluate(()=>document.querySelector('button').disabled=false)
  await page.waitForFunction(()=>clicks===1,undefined,{timeout:2000})
  const playback = await page.evaluate(()=>{
    const v=document.querySelector('video')
    return [v.volume,v.playbackRate,v.muted,getComputedStyle(v).display,getComputedStyle(v).filter]
  })
  assert.deepEqual(playback,[0.6,1.25,false,'inline','none'])
  await settings({allowlist:['youtube.com']})
  await slot.waitFor({state:'visible',timeout:3000})
  assert.deepEqual(await player(),data)
  await settings({youtube:false})
  await page.evaluate(()=>document.querySelector('#movie_player').className='ad-showing')
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(()=>clicks),1)
  assert.equal(await worker.evaluate(()=>self.skips),1)
  console.log('PASS YouTube initial and subsequent player responses, skip, media settings, count, allowlist and toggle')
} finally {
  await context.close()
  await rm(path,{recursive:true,force:true,maxRetries:3})
}
