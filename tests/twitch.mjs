import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'

const path=resolve('dist/LumaBlock')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',
  args:['--disable-extensions-except='+path,'--load-extension='+path,'--autoplay-policy=no-user-gesture-required']})
const master='https://usher.ttvnw.net/api/v2/channel/hls/example.m3u8?allow_source=true'
const base='https://test.playlist.ttvnw.net/'
let ad=false, lowOnly=false
const profiles=[], outside=[]
try {
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
  const ui=await ctx.newPage()
  await ui.goto(new URL('/ui/options.html',worker.url()).href)
  await ui.waitForFunction(async()=>!!(await chrome.storage.local.get('settings')).settings)
  const set=async patch=>assert.ok((await ui.evaluate(patch=>chrome.runtime.sendMessage({type:'set',patch}),patch)).ok)
  await ctx.route('https://**/*',async route=>{
    const url=new URL(route.request().url())
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
    if(route.request().method()==='OPTIONS')return route.fulfill({headers,body:''})
    let body
    if(url.hostname==='www.twitch.tv') return route.fulfill({contentType:'text/html',body:
      '<div class="stream-display-ad">Ad</div><div class="video-player"><div class="video-ref"><video width="640"></video></div><span>Werbung</span><button>Weitere Informationen</button><button id="pause">Pause</button></div><div class="pbyp-player-instance"><video width="200" muted></video></div>'})
    if(url.hostname==='assets.twitch.tv')return route.fulfill({headers,contentType:'text/javascript',body:
      'self.onmessage=async e=>{if(typeof e.data==="string")postMessage({playlist:await(await fetch(e.data)).text()})}'})
    if(url.hostname==='gql.twitch.tv'){
      const vars=route.request().postDataJSON().variables
      profiles.push(vars.playerType)
      body=JSON.stringify({data:{streamPlaybackAccessToken:{signature:'sig',value:vars.playerType}}})
    }else if(url.hostname==='usher.ttvnw.net'){
      const type=url.searchParams.get('token')||'native'
      const size=type==='autoplay'?'640x360':'1920x1080'
      body=['#EXTM3U','#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION='+size+',CODECS="avc1.64002A,mp4a.40.2",FRAME-RATE=60',base+type+'.m3u8',''].join('\n')
    }else if(url.hostname==='test.playlist.ttvnw.net'){
      const marked=ad && (url.pathname==='/native.m3u8' || (lowOnly && url.pathname!=='/autoplay.m3u8'))
      body=['#EXTM3U','#EXT-X-TARGETDURATION:2','#EXT-X-MEDIA-SEQUENCE:100',
        ...(marked?['#EXT-X-DATERANGE:ID="stitched-ad-test",CLASS="twitch-stitched-ad"']:[]),
        ...[0,2,4,6].flatMap(t=>['#EXT-X-PROGRAM-DATE-TIME:2026-01-01T10:00:0'+t+'Z',
          '#EXTINF:2.0,'+(marked?'ad':'live'),base+(marked?'ad':url.pathname.slice(1,-5))+t+'.ts']),''].join('\n')
    }else {outside.push(url.hostname);return route.abort()}
    return route.fulfill({headers,body})
  })
  const page=await ctx.newPage()
  page.on('pageerror',e=>console.log(e.message.slice(0,120)))
  const open=()=>page.goto('https://www.twitch.tv/example')
  async function start(){
    await open()
    await page.waitForFunction(()=>window.twitchAdSolutionsVersion===136)
    await page.evaluate(()=>{
      const boot="importScripts('https://assets.twitch.tv/assets/amazon-ivs-wasmworker.min-test.js')"
      window.ivs=new Worker(URL.createObjectURL(new Blob([boot.slice(0,5),boot.slice(5)])))
      for(const v of document.querySelectorAll('video')){
        const canvas=document.createElement('canvas')
        setInterval(()=>canvas.getContext('2d').fillRect(0,0,20,20),80)
        v.srcObject=canvas.captureStream(10)
        v.play()
      }
    })
    await read(master)
  }
  const read=url=>page.evaluate(url=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('worker timeout')),6000)
    ivs.onmessage=e=>{if(e.data.playlist){clearTimeout(timer);resolve(e.data.playlist)}}
    ivs.postMessage(url)
  }),url)
  const poll=()=>read(base+'native.m3u8')
  await start()
  assert.match(await poll(),/native0\.ts/)
  ad=true
  const result=await read(base+'native.m3u8?_HLS_msn=101&_HLS_part=2')
  assert.doesNotMatch(result,/ad0\.ts|stitched-ad-test/)
  assert.match(result,/site0\.ts|popout0\.ts/)
  assert.ok(profiles.length>0)
  assert.ok(await page.locator('#pause').isVisible())
  assert.equal(await page.locator('.stream-display-ad').isVisible(),false)
  await ui.waitForFunction(async()=> (await chrome.runtime.sendMessage({type:'state'})).stats.total.ads===1,undefined,{timeout:4000})
  const banner = page.locator('.tas-adblock-overlay .player-adblock-notice')
  // The fixture lacks Twitch's React live-state flag. Force VAFT's live inline style.
  await banner.evaluate(el=>{el.parentElement.style.display='block'})
  assert.equal(await banner.isVisible(),false)
  await ui.click('[href="#protection"]')
  const toggle = ui.locator('[data-toggle=twitchBanner]')
  await toggle.click()
  await banner.waitFor({state:'visible',timeout:3000})
  await ui.reload()
  await ui.waitForSelector('[data-toggle=twitchBanner][aria-checked=true]')
  await toggle.click()
  await banner.waitFor({state:'hidden',timeout:3000})
  assert.ok(await page.locator('#pause').isVisible())
  await set({twitchPreview:true})
  lowOnly=true
  await start()
  const low=await poll()
  assert.match(low,/autoplay0\.ts/)
  assert.doesNotMatch(low,/ad0\.ts/)
  assert.equal(await page.locator('.video-ref canvas').count(),0)
  assert.deepEqual(await page.locator('video').evaluateAll(vs=>vs.map(v=>v.muted)),[false,true])
  for(const patch of [{twitch:false},{twitch:true,allowlist:['twitch.tv']},{allowlist:[],enabled:false},{enabled:true,ads:false}]){
    await set(patch)
    await open()
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(()=>window.twitchAdSolutionsVersion),undefined)
    assert.ok(await page.locator('.stream-display-ad').isVisible())
  }
  await set({ads:true})
  assert.ok((await ui.evaluate(()=>chrome.runtime.sendMessage({type:'tempPause',host:'www.twitch.tv',minutes:15}))).ok)
  await open()
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(()=>window.twitchAdSolutionsVersion),undefined)
  assert.ok(await page.locator('.stream-display-ad').isVisible())
  assert.ok((await ui.evaluate(()=>chrome.runtime.sendMessage({type:'tempResume',host:'www.twitch.tv'}))).ok)
  await open()
  await page.waitForFunction(()=>window.twitchAdSolutionsVersion===136)
  assert.deepEqual(outside,[])
  console.log('PASS VAFT HD and 360p native playlist replacement, audio ownership, controls, badge and exceptions')
}finally{await ctx.close()}
