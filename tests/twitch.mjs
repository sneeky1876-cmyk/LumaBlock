import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {resolve} from 'node:path'

const path = resolve('dist/LumaBlock')
const context = await chromium.launchPersistentContext('', {
  channel:'chromium',args:['--disable-extensions-except='+path,'--load-extension='+path]
})
const master = 'https://usher.ttvnw.net/api/v2/channel/hls/example.m3u8'
const media = 'https://test.playlist.ttvnw.net/'
const ad = '#EXT-X-DATERANGE:ID="break",CLASS="twitch-stitched-ad"'
let mode = 'clean'
let requests = 0
const profiles = []
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  while (!await worker.evaluate(async()=>!!(await chrome.storage.local.get('settings')).settings))
    await new Promise(resolve=>setTimeout(resolve,100))
  await context.route('https://**/*',async route=>{
    const url = new URL(route.request().url())
    const headers = {'Access-Control-Allow-Origin':'*'}
    let body
    if (url.hostname==='www.twitch.tv') {
      return route.fulfill({contentType:'text/html',body:'<div class="stream-display-ad">Ad</div><div class="video-player"><video></video><span>Erlebe DerNafriTN direkt nach dieser Werbung.</span><span>Werbung</span><button>Weitere Informationen</button><button id="pause">Pause</button></div>'})
    }
    if (url.hostname==='assets.twitch.tv') {
      body = 'self.onmessage = async e=>postMessage(await (await fetch(e.data)).text())'
      return route.fulfill({contentType:'text/javascript',body,headers})
    }
    if (url.hostname==='gql.twitch.tv') {
      const vars = route.request().postDataJSON().variables
      if (vars.isLive) {
        profiles.push(vars.playerType)
        if (mode==='reject' && vars.playerType==='popout') return route.fulfill({status:403,headers})
      }
      requests++
      const {type,platform} = route.request().postDataJSON().variables
      if (mode==='late' && type!=='autoplay') {
        if (platform!=='ps4') return route.fulfill({status:503,headers})
        await new Promise(resolve=>setTimeout(resolve,650))
      }
      if (mode==='bridge' && !(type==='autoplay' && platform==='android')) return route.fulfill({status:503,headers})
      if (mode==='platform' && platform!=='ps4') return route.fulfill({status:503,headers})
      if (mode==='fallback' && type!=='mobile_web') return route.fulfill({status:503,headers})
      if (mode==='error') return route.fulfill({status:503,headers})
      body = JSON.stringify({data:{streamPlaybackAccessToken:{signature:'sig',value:mode==='late' && type==='autoplay'?'small':'backup'}}})
    } else if (url.hostname==='usher.ttvnw.net') {
      const backup = url.searchParams.has('sig')
      const small = url.searchParams.get('token')==='small'
      const size = small || url.searchParams.has('preview') || (backup && ['low','bridge'].includes(mode)) ? '640x360':
        backup && mode==='hdOnly'?'1280x720':'1920x1080'
      const codecs = backup && mode==='audio' ? 'avc1,mp4a.40.5':'avc1,mp4a.40.2'
      body = ['#EXTM3U','#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION='+size+',CODECS="'+codecs+'",FRAME-RATE=60',
        media+(small?'backup-small':backup?'backup':'native')+'.m3u8'].join('\n')
    } else if (url.hostname==='test.playlist.ttvnw.net') {
      const backup = url.pathname.includes('backup')
      if (mode==='late' && backup) {
        const segment = url.pathname.includes('small')?'360':'1080'
        body = ['#EXTM3U','#EXT-X-MEDIA-SEQUENCE:78','#EXT-X-PROGRAM-DATE-TIME:2026-01-01T10:00:00Z',
          '#EXTINF:2,live',segment+'-a.ts','#EXTINF:2,live',segment+'-b.ts'].join('\n')
        return route.fulfill({headers,body})
      }
      if (backup && mode==='tail') {
        body = ['#EXTM3U','#EXT-X-MEDIA-SEQUENCE:78',ad,'#EXTINF:2,ad','ad.ts',
          '#EXT-X-DISCONTINUITY',...[0,2,4].map(t=>'#EXT-X-PROGRAM-DATE-TIME:2026-01-01T10:00:0'+t+'Z\n#EXTINF:2,live\nlive'+t+'.ts')].join('\n')
        return route.fulfill({headers,body})
      }
      const marked = backup ? mode==='ads' : mode!=='normal'
      body = ['#EXTM3U','#EXT-X-MEDIA-SEQUENCE:'+(backup?80:100),marked?(mode==='fallback'?ad.replace('twitch-stitched-ad','twitch-maf-ad'):ad):'#EXT-X-DATERANGE:CLASS="twitch-trigger"',
        '#EXT-X-PROGRAM-DATE-TIME:2026-01-01T10:00:00Z','#EXTINF:2.0,',backup?'live.ts':'native.ts'].join('\n')
    } else return route.abort()
    return route.fulfill({headers,body})
  })
  const page = await context.newPage()
  await page.goto('https://www.twitch.tv/example')
  await page.waitForSelector('.stream-display-ad',{state:'hidden',timeout:3000})
  await page.locator('.video-player span').first().waitFor({state:'hidden',timeout:3500})
  assert.equal(await page.locator('.video-player button').first().isVisible(),false)
  assert.equal(await page.locator('#pause').isVisible(),true)
  assert.equal(await page.locator('video').isVisible(),true)
  await page.evaluate(()=>{
    const code = "importScripts('https://assets.twitch.tv/assets/amazon-ivs-wasmworker.min-test.js')"
    window.player = new Worker(URL.createObjectURL(new Blob([code.slice(0,5),code.slice(5)])))
  })
  const initial = ()=>page.evaluate(()=>fetch('https://gql.twitch.tv/gql',{
    method:'POST',body:JSON.stringify({operationName:'PlaybackAccessToken_Template',
      variables:{login:'example',isLive:true,isVod:false,playerType:'site'}})
  }).then(r=>r.ok))
  assert.ok(await initial())
  mode='reject'
  assert.ok(await initial())
  assert.deepEqual(profiles,['popout','popout','site'])
  mode='clean'
  const read = url=>page.evaluate(url=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('worker timeout')),4000)
    player.onmessage=e=>{clearTimeout(timer);resolve(e.data)}
    player.postMessage(url)
  }),url)
  await page.waitForTimeout(150)
  const poll = ()=>read(media+'native.m3u8')
  await read(master)
  const clean = await poll()
  assert.ok(clean.includes(media+'live.ts'))
  assert.match(clean,/#EXT-X-MEDIA-SEQUENCE:100/)
  const probes = requests
  await poll()
  assert.equal(requests,probes)
  await page.evaluate(()=>document.querySelectorAll('.video-player span').forEach(el=>el.remove()))
  await page.waitForTimeout(200)
  mode='normal'
  await poll()
  assert.match(await poll(),/native.ts/)
  mode='fallback'
  await read(master)
  assert.match(await read(media+'native.m3u8?_HLS_msn=3'),/live.ts/)
  mode='tail'
  await read(master)
  const recovered = await poll()
  assert.match(recovered,/live4\.ts/)
  assert.doesNotMatch(recovered,/ad\.ts|stitched-ad/)
  mode='platform'
  await read(master)
  assert.match(await poll(),/live.ts/)
  mode='normal'
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('lumablock:preview',{detail:true})))
  await page.waitForTimeout(100)
  assert.match(await poll(),/live.ts/)
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('lumablock:preview',{detail:false})))
  await page.waitForTimeout(100)
  await poll()
  assert.match(await poll(),/native.ts/)
  for (mode of ['low','hdOnly','audio','ads','error']) {
    await read(master)
    assert.match(await poll(),/native.ts/,mode)
  }
  assert.equal(await page.evaluate(()=>document.querySelector('video').muted),false)
  const ui = await context.newPage()
  await ui.goto(new URL('ui/options.html',worker.url()).href)
  await ui.waitForFunction(async()=> (await chrome.runtime.sendMessage({type:'state'})).stats.total.ads===1,undefined,{timeout:3000})
  await ui.click('[href="#protection"]')
  await ui.click('[data-toggle=twitchPreview]')
  await page.bringToFront()
  await page.waitForTimeout(100)
  mode='hdOnly'
  await read(master)
  assert.match(await poll(),/live.ts/)
  // Drop cached preview URLs before isolating the Android-only case.
  await ui.click('[data-toggle=twitchPreview]')
  await ui.waitForFunction(async()=>!(await chrome.storage.local.get('settings')).settings.twitchPreview)
  await ui.click('[data-toggle=twitchPreview]')
  await ui.waitForFunction(async()=>(await chrome.storage.local.get('settings')).settings.twitchPreview)
  await page.bringToFront()
  await page.waitForTimeout(100)
  mode='bridge'
  await read(master)
  assert.match(await poll(),/live.ts/)
  const afterBridge = requests
  assert.match(await poll(),/live.ts/)
  assert.equal(requests,afterBridge)
  mode='normal'
  await poll()
  assert.match(await poll(),/native.ts/)
  await page.evaluate(()=>{
    document.querySelector('.video-player').innerHTML = '<div class="video-ref" style="width:640px"><video width="640"></video></div><button style="position:absolute;top:8px;left:8px" id="settings">Settings</button><div class="pbyp-player-instance"><video width="200" muted></video></div>'
    document.querySelector('.video-player').style.cssText='position:relative;width:640px;height:340px'
    for (const video of document.querySelectorAll('video')) {
      const canvas = document.createElement('canvas')
      if (!video.muted) { canvas.width=1280; canvas.height=720 }
      const paint = canvas.getContext('2d')
      paint.fillStyle = video.muted?'lime':'red'
      setInterval(()=>paint.fillRect(0,0,300,150),50)
      video.srcObject = canvas.captureStream(20)
      video.play()
    }
  })
  await page.waitForSelector('.video-ref canvas',{timeout:1500})
  assert.equal(await page.evaluate(()=>{
    const rect=document.querySelector('#settings').getBoundingClientRect()
    return document.elementFromPoint(rect.x+5,rect.y+5)?.id
  }),'settings')
  assert.equal(await page.locator('.video-ref').evaluate(el=>getComputedStyle(el).isolation),'isolate')
  assert.equal(await page.locator('.video-ref video').evaluate(v=>v.muted),true)
  await read(master+'?preview=1')
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('lumablock:break',{detail:true})))
  await page.waitForTimeout(100)
  const beforePreview = requests
  assert.match(await poll(),/native.ts/)
  assert.equal(requests,beforePreview)
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('lumablock:break',{detail:false})))
  await read(master)
  assert.match(await poll(),/live.ts/)
  // A playlist response does not prove that the buffered commercial ended.
  await page.evaluate(()=>{window.firstMirror=document.querySelector('.video-ref canvas')})
  for (const detail of ['replacement','unavailable','replacement']) {
    await page.evaluate(detail=>window.dispatchEvent(new CustomEvent('lumablock:stream-status',{detail})),detail)
    await page.waitForTimeout(180)
    assert.ok(await page.evaluate(()=>firstMirror.isConnected && document.querySelector('.video-ref video').muted &&
      firstMirror.getContext('2d').getImageData(5,5,1,1).data[1]===255),'preview should stay pinned over buffered ads')
  }
  await page.locator('.pbyp-player-instance video').evaluate(v=>v.pause())
  await page.waitForTimeout(350)
  assert.ok(await page.evaluate(()=>firstMirror.isConnected))
  await page.locator('.pbyp-player-instance video').evaluate(v=>v.play())
  await page.waitForTimeout(300)
  assert.ok(await page.evaluate(()=>firstMirror.isConnected))
  mode='late'
  await read(master+'?preview=1')
  // Use a new worker so the earlier test's 45-second preview cache is empty.
  await page.evaluate(()=>{
    player.terminate()
    const code = "importScripts('https://assets.twitch.tv/assets/amazon-ivs-wasmworker.min-test.js')"
    window.player = new Worker(URL.createObjectURL(new Blob([code])))
  })
  await page.waitForTimeout(150)
  await read(master)
  assert.match(await poll(),/360-a/)
  await page.waitForTimeout(600)
  assert.match(await poll(),/1080-a/)
  await read(media+'1080-a.ts')
  await page.waitForTimeout(1450)
  assert.ok(await page.evaluate(()=>firstMirror.isConnected),'one fetched segment cannot prove stable HD')
  await read(media+'1080-b.ts')
  await page.waitForSelector('.video-ref canvas',{state:'detached',timeout:2000})
  assert.equal(await page.locator('.video-ref video').evaluate(v=>v.muted),false)
  assert.equal(await page.locator('.pbyp-player-instance video').evaluate(v=>v.muted),true)
  await page.locator('.pbyp-player-instance').evaluate(el=>el.remove())
  await page.waitForSelector('.video-ref canvas',{state:'detached',timeout:2000})
  assert.equal(await page.locator('.video-ref video').evaluate(v=>v.muted),false)
  await ui.click('[data-toggle=twitch]')
  await page.waitForSelector('.stream-display-ad',{state:'visible',timeout:6000})
  mode='clean'
  await read(master)
  assert.match(await poll(),/native.ts/)
  console.log('PASS Twitch worker swap, clock alignment, reuse, recovery, quality, failure, count and switch')
} finally { await context.close() }
