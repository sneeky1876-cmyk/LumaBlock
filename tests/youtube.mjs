import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {copyFile,mkdtemp,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createServer} from 'node:http'

const path = await mkdtemp(join(tmpdir(),'luma-youtube-'))
const matches = ['https://www.youtube.com/*','http://127.0.0.1/*']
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
const data = {videoDetails:{videoId:'fixture',lengthSeconds:'60'},playabilityStatus:{status:'OK'},
  streamingData:{adaptiveFormats:[{quality:'hd1080',audioQuality:'high'}]},
  playerAds:[{}],adPlacements:[{}],adSlots:[{}]}
const server = createServer((request,response)=>{
  if (request.url.startsWith('/youtubei/v1/get_watch')) {
    response.writeHead(200,{'content-type':'application/json'})
    if (request.url.includes('batch-schedule')) {
      response.end(JSON.stringify([
        {playerResponse:{videoDetails:{videoId:'adFixture',lengthSeconds:'60'},adSlots:[{}]}},
        {playerResponse:{videoDetails:{videoId:'plainFixture',lengthSeconds:'60'},adSlots:[]}}
      ]))
      return
    }
    response.write('[{"playerResponse":{"adPla')
    setTimeout(()=>{
      response.write('cements":[{"nested":[1,2],"label":"a\\')
      setTimeout(()=>{
        response.write('" ] }"}],"streamingData":{"url":"é","id":9007199254740993}}},')
        setTimeout(()=>response.end('{"other":{"adSlots":[1]}}]'),700)
      },30)
    },30)
    return
  }
  if (request.url.startsWith('/youtubei/v1/player')) {
    response.writeHead(200,{'content-type':'application/json'})
    if (request.url.includes('metadata')) {
      response.end(JSON.stringify({videoDetails:{videoId:'fixture',lengthSeconds:'90'}}))
      return
    }
    if (request.url.includes('malformed')) {
      response.end('{"adSlots":é')
      return
    }
    response.write('{"videoDetails":')
    // Keep an incomplete but valid JSON transfer open after its headers arrive.
    setTimeout(()=>response.end(JSON.stringify(data).slice('{"videoDetails":'.length)),700)
    return
  }
  response.writeHead(200,{'content-type':'text/html'})
  response.end('<ytd-ad-slot-renderer>Ad</ytd-ad-slot-renderer>')
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  const settings = patch=>worker.evaluate(settings=>chrome.storage.local.set({settings}),patch)
  await context.route('https://www.youtube.com/**',route=>{
    if(route.request().url().includes('get_watch')) return route.fulfill({json:[{playerResponse:data}]})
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
  const xhr = type=>page.evaluate(type=>new Promise((resolve,reject)=>{
    const req = new XMLHttpRequest()
    req.open('GET','/youtubei/v1/get_watch')
    req.responseType = type
    req.onload = ()=>resolve(type==='json' ? req.response : req.responseText)
    req.onerror = reject
    req.send()
  }),type)
  assert.deepEqual(await xhr('json'),[{playerResponse:cleaned}])
  assert.deepEqual(JSON.parse(await xhr('text')),[{playerResponse:cleaned}])
  assert.deepEqual(await page.evaluate(()=>fetch('/youtubei/v1/get_watch').then(r=>r.json())),[{playerResponse:cleaned}])
  assert.deepEqual(await page.evaluate(data=>{
    window.ytInitialPlayerResponse.adSlots = [{}]
    return [window.ytInitialPlayerResponse, JSON.parse(JSON.stringify({playerResponse:data}))]
  },data),[cleaned,{playerResponse:cleaned}])

  // Time the network headers independently from the body, while preserving
  // native response consumers, including a cloned body stream.
  const timingPage = await context.newPage()
  await timingPage.goto(`http://127.0.0.1:${server.address().port}/watch?v=fixture`)
  await timingPage.locator('ytd-ad-slot-renderer').waitFor({state:'hidden',timeout:3000})
  const timing = await timingPage.evaluate(async()=>{
    const start = performance.now()
    const response = await fetch('/youtubei/v1/player')
    const headers = performance.now()-start
    const clone = response.clone()
    const [json,bytes] = await Promise.all([response.json(),clone.arrayBuffer()])
    return {headers,body:performance.now()-start,json,bytes:JSON.parse(new TextDecoder().decode(bytes))}
  })
  assert(timing.body-timing.headers>400,`fetch headers waited for the body: ${JSON.stringify(timing)}`)
  assert.deepEqual(timing.json,cleaned)
  assert.deepEqual(timing.bytes,cleaned)
  const progressive = await timingPage.evaluate(async()=>{
    const response = await fetch('/youtubei/v1/get_watch')
    let text = '', firstPlayer
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      text += chunk
      if (!firstPlayer && text.includes('9007199254740993')) firstPlayer = performance.now()
    }
    return {text,lead:performance.now()-firstPlayer}
  })
  assert.equal(progressive.text,'[{"playerResponse":{"adPlacements":[],"streamingData":{"url":"é","id":9007199254740993}}},{"other":{"adSlots":[1]}}]')
  assert(progressive.lead>400,'first player waited for the rest of the watch response')
  console.log('First filtered player available',Math.round(progressive.lead),'ms before watch response ended')
  assert.equal(await timingPage.evaluate(async()=>{
    await fetch('/youtubei/v1/player?metadata').then(response=>response.json())
    let length
    window.addEventListener('lumablock:duration',event=>{ length=event.detail },{once:true})
    window.dispatchEvent(new Event('lumablock:duration-request'))
    return length
  }),90)
  assert.equal(await timingPage.evaluate(()=>fetch('/youtubei/v1/player?malformed').then(response=>response.text())),'{"adSlots":é')
  // Schedules from one batched player response cannot mark another video
  // as having an interrupted pre-roll.
  await timingPage.evaluate(async()=>{
    history.pushState({},'','/watch?v=plainFixture')
    await fetch('/youtubei/v1/get_watch?batch-schedule').then(response=>response.json())
    const player=document.createElement('div')
    player.id='movie_player'
    player.className='ad-created'
    player.getPlayerState=()=>3
    player.getCurrentTime=()=>0
    player.getVideoData=()=>({video_id:'plainFixture'})
    window.reloads=[]
    player.loadVideoById=id=>reloads.push(id)
    const video=document.createElement('video')
    Object.defineProperties(video,{duration:{value:60},paused:{value:false}})
    player.append(video)
    document.body.append(player)
    video.dispatchEvent(new Event('waiting'))
  })
  await timingPage.waitForTimeout(1400)
  assert.deepEqual(await timingPage.evaluate(()=>reloads),[])
  console.log(`YouTube fetch resolved at ${Math.round(timing.headers)} ms; filtered JSON available at ${Math.round(timing.body)} ms`)
  await timingPage.close()

  // A filtered pre-roll can leave the program with no bytes. The retry must
  // target the selected program and never repeat on a failed second load.
  await page.evaluate(data=>{
    const player=document.querySelector('#movie_player')
    const video=document.createElement('video')
    video.id='stall'
    player.append(video)
    window.reloads=[]
    player.getPlayerState=()=>3
    player.getCurrentTime=()=>0
    player.getVideoData=()=>({video_id:'fixture'})
    player.loadVideoById=id=>reloads.push(id)
    player.className='ad-created'
    Object.defineProperties(video,{duration:{value:60},paused:{value:false}})
    window.ytInitialPlayerResponse=data
    video.dispatchEvent(new Event('waiting'))
    window.repeatWaiting=setInterval(()=>video.dispatchEvent(new Event('waiting')),100)
  },data)
  await page.waitForFunction(()=>reloads.length===1,undefined,{timeout:1900})
  await page.evaluate(()=>clearInterval(repeatWaiting))
  await page.evaluate(()=>document.querySelector('#stall').dispatchEvent(new Event('waiting')))
  await page.waitForTimeout(1400)
  assert.deepEqual(await page.evaluate(()=>{
    document.querySelector('#stall').remove()
    document.querySelector('#movie_player').className=''
    return reloads
  }),['fixture'])

  // Two unskippable clips, same element and blob URL, no previous program source.
  await page.evaluate(()=>{
    const v=document.querySelector('video')
    window.seeks=[]
    v.onseeking=()=>seeks.push(v.currentTime)
    window.source=seconds=>{
      const size=8000*seconds
      const bytes=new Uint8Array(44+size).fill(128)
      const header=new DataView(bytes.buffer)
      for (const [offset,name] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])
        bytes.set(new TextEncoder().encode(name),offset)
      for (const [offset,value] of [[4,size+36],[16,16],[20,65537],[24,8000],[28,8000],[32,524289],[40,size]])
        header.setUint32(offset,value,true)
      return URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}))
    }
    v.src=source(15)
    const badge=document.createElement('span')
    badge.className='ytp-ad-text'
    badge.textContent='Anzeige 1 von 2'
    v.parentElement.append(badge)
    v.parentElement.className='ad-showing ad-interrupting'
  })
  await page.waitForFunction(()=>seeks.length===1,undefined,{timeout:1500})
  await page.evaluate(()=>{ document.querySelector('video').load(); document.querySelector('.ytp-ad-text').textContent='Anzeige 2 von 2' })
  await page.waitForFunction(()=>seeks.length===2,undefined,{timeout:1500})
  await page.evaluate(()=>{ document.querySelector('video').src=source(60) })
  await page.waitForTimeout(700)
  assert.deepEqual(await page.evaluate(()=>[seeks,document.querySelector('video').currentTime]),[[15,15],0])
  await page.evaluate(()=>{
    document.querySelector('.ytp-ad-text').remove()
    document.querySelector('#movie_player').className=''
  })
  await page.waitForTimeout(100)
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
  assert.deepEqual(await xhr('json'),[{playerResponse:data}])
  await settings({youtube:false})
  await page.evaluate(()=>document.querySelector('#movie_player').className='ad-showing')
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(()=>clicks),1)
  assert.equal(await worker.evaluate(()=>self.skips),2)
  console.log('PASS YouTube initial, cached, fetch, XHR, double pre-roll, program safety, skip, media settings, count, allowlist and toggle')
} finally {
  await context.close()
  await new Promise(resolve=>server.close(resolve))
  await rm(path,{recursive:true,force:true,maxRetries:3})
}
