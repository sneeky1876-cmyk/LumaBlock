import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const path = resolve('dist/LumaBlock')
const context = await chromium.launchPersistentContext('', {
  channel:'chromium',
  args:['--disable-extensions-except='+path,'--load-extension='+path,'--autoplay-policy=no-user-gesture-required']
})

try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  while (!await worker.evaluate(async()=>!!(await chrome.storage.local.get('settings')).settings)) await delay(100)

  const baseSettings = await worker.evaluate(async()=> (await chrome.storage.local.get('settings')).settings)
  const extId = new URL(worker.url()).host
  const ui = await context.newPage()
  await ui.goto(`chrome-extension://${extId}/ui/options.html`)
  const send = msg => ui.evaluate(m => chrome.runtime.sendMessage(m), msg)
  const resetSettings = async (patch={}) => {
    const res = await send({type:'set', patch:{...baseSettings, ...patch}})
    assert.equal(res?.ok, true, 'Expected worker set ok: ' + JSON.stringify(res))
    await send({type:'tempResume', host:'open.spotify.com'})
  }
  await resetSettings({})

  // 1. Verify Spotify DNR network rules cover all uBO/AdGuard ad endpoints without touching normal playback/podcasts.
  const getBlockIds = () => worker.evaluate(async () =>
    (await chrome.declarativeNetRequest.getDynamicRules())
      .filter(r => r.action.type === 'block')
      .map(r => r.id)
  )
  const dnrMatch = (url, type='xmlhttprequest', initiator='https://open.spotify.com') =>
    worker.evaluate(async ({url, type, initiator})=>{
      const res = await chrome.declarativeNetRequest.testMatchOutcome({url, initiator, type})
      return res.matchedRules.map(r=>r.ruleId)
    }, {url, type, initiator})

  const blockIds = new Set(await getBlockIds())
  const mustBlock = [
    ['https://spclient.wg.spotify.com/ad-logic/v1', 'xmlhttprequest', true],
    ['https://gue1-spclient.spotify.com/ad-logic/state/config', 'xmlhttprequest', true],
    ['https://gue1-spclient.spotify.com/ads/v2/config', 'xmlhttprequest', true],
    ['https://spclient.wg.spotify.com/sponsorship/v1/offers', 'xmlhttprequest', true],
    ['https://spclient.wg.spotify.com/ads-api/v1/slots', 'xmlhttprequest', true],
    ['https://audio-gm-off.spotifycdn.com/audio/0123456789abcdef0123456789abcdef01234567', 'media', true],
    ['https://audio-fa.scdn.co/audio/0123456789abcdef0123456789abcdef01234567', 'media', true],
    ['https://audio-fa.scdn.co/mp3/0123456789abcdef0123456789abcdef01234567', 'media', true],
    ['https://creativeservice-production.scdn.co/mp3-ad/spot.mp3', 'media', true],
    ['https://creativeservice-production.scdn.co/mp3-ad/spot.mp3', 'xmlhttprequest', true],
    ['https://audio-ak-spotify-com.akamaized.net/audio/0123456789abcdef0123456789abcdef01234567', 'media', true],
    ['https://adstudio-assets.scdn.co/ad-spot.mp3', 'media', false],
    ['https://adstudio-assets.scdn.co/ad-spot.mp3', 'xmlhttprequest', false],
    ['https://media-us.amillionads.com/ad-spot.mp3', 'media', false],
    ['https://media-us.amillionads.com/ad-spot.mp3', 'xmlhttprequest', false],
    ['https://cf.adxcel.com/ad-spot.mp3', 'media', false],
    ['https://cf.adxcel.com/ad-spot.mp3', 'xmlhttprequest', false],
    ['https://s0.2mdn.net/video-ad.mp4', 'media', false],
    ['https://gue1-spclient.spotify.com/gabo-receiver-service/v3/events', 'xmlhttprequest', true],
    ['https://gue1-spclient.spotify.com/gabo-receiver-service/public/v3/events', 'xmlhttprequest', true],
    ['https://wl.spotify.com/ss/o/pixel.gif', 'image', false],
    ['https://pixel.byspotify.com/event', 'xmlhttprequest', false],
    ['https://open.spotifycdn.com/cdn/js/retargeting-pixels.min.js', 'script', true],
    ['https://adeventtracker.spotify.com/track', 'xmlhttprequest', false],
    ['https://ads-fa.spotify.com/slot', 'xmlhttprequest', false]
  ]
  for (const [url, type, requireAudioRule] of mustBlock) {
    const ids = await dnrMatch(url, type)
    const blockedBy = ids.filter(id => blockIds.has(id))
    assert.ok(blockedBy.length > 0, `Expected DNR block for [${type}] ${url}, got ${JSON.stringify(ids)}`)
    if (requireAudioRule) {
      assert.ok(blockedBy.some(id=>id>=400 && id<500), `Expected Spotify audio rule (400-499) for [${type}] ${url}, got ${JSON.stringify(blockedBy)}`)
    }
  }
  assert.ok((await dnrMatch('https://spclient.wg.spotify.com/ad-logic/v1')).includes(400), 'Rule 400 must remain Spotify ad-logic')

  const mustAllow = [
    ['https://audio-gm-off.spotifycdn.com/audio/0123456789abcdef0123456789abcdef01234567', 'xmlhttprequest'],
    ['https://audio-fa.scdn.co/audio/0123456789abcdef0123456789abcdef01234567', 'xmlhttprequest'],
    ['https://audio-ak-spotify-com.akamaized.net/audio/0123456789abcdef0123456789abcdef01234567', 'xmlhttprequest'],
    ['https://spclient.wg.spotify.com/audio/v1', 'xmlhttprequest'],
    ['https://gue1-spclient.spotify.com/track-playback/v1/devices', 'xmlhttprequest'],
    ['https://gue1-spclient.spotify.com/storage-resolve/v2/files/audio/interactive/10/0123456789abcdef', 'xmlhttprequest'],
    ['https://gue1-spclient.spotify.com/storage-resolve/files/audio/interactive/10/0123456789abcdef', 'xmlhttprequest'],
    ['https://gue1-spclient.spotify.com/melody/v1/msg/batch', 'xmlhttprequest'],
    ['https://api.spotify.com/v1/me/player', 'xmlhttprequest'],
    ['https://api-partner.spotify.com/pathfinder/v2/query', 'xmlhttprequest'],
    ['https://p.scdn.co/mp3-preview/abc123def456', 'media'],
    ['https://i.scdn.co/image/ab67616d0000b2731234', 'image'],
    ['https://traffic.megaphone.fm/POD123456.mp3', 'media'],
    ['https://podscribe.com/rss/ep.mp3', 'media'],
    ['https://mgln.ai/e/ep.mp3', 'media']
  ]
  for (const [url, type] of mustAllow) {
    const ids = await dnrMatch(url, type)
    const blockedBy = ids.filter(id => blockIds.has(id))
    assert.equal(blockedBy.length, 0, `Normal Spotify request must NOT be blocked by ANY DNR rule: [${type}] ${url} matched ${JSON.stringify(blockedBy)}`)
  }

  // 2. Fixture test for MAIN-world content/spotify.js + ISOLATED content/audio.js on https://open.spotify.com/
  const trackPlaybackPayload = {
    state_machine: {
      tracks: [
        {
          metadata: { uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC', name: 'Normal Song' },
          manifest: {
            file_ids_mp4: [{ file_id: 'songmp4id', bitrate: 128000 }],
            file_urls_mp3: [{ file_id: 'songmp3id', file_url: 'https://audio-fa.scdn.co/audio/songfilehash' }]
          }
        },
        {
          metadata: { uri: 'spotify:episode:512ojhOuo1ktJprKbVcKyQ', name: 'Normal Podcast' },
          manifest: {
            file_urls_mp3: [{ file_id: 'podid', file_url: 'https://traffic.megaphone.fm/POD123456.mp3' }]
          }
        },
        {
          metadata: { uri: 'spotify:ad:0000000000000000000001', name: 'Audio Advertisement' },
          manifest: {
            file_urls_mp3: [
              { file_id: 'deadbeef01', file_url: 'https://audio-fa.scdn.co/audio/deadbeef0123456789abcdef0123456789abcdef' }
            ]
          }
        }
      ]
    }
  }
  const storageResolveV1Payload = {
    result: 'CDN',
    cdnurl: [
      'https://audio-fa.scdn.co/audio/0123456789abcdef0123456789abcdef01234567?token=abc',
      'https://audio-gm-off.spotifycdn.com/audio/0123456789abcdef0123456789abcdef01234567?token=def'
    ],
    fileid: '0123456789abcdef0123456789abcdef01234567',
    ttl: 86400
  }
  const storageResolveV2Payload = {
    result: 'CDN',
    cdnurl: ['https://audio-gm-off.spotifycdn.com/audio/9999999999999999999999999999999999999999?drm=1'],
    fileid: '9999999999999999999999999999999999999999',
    ttl: 86400
  }

  const cors = {'access-control-allow-origin':'https://open.spotify.com'}
  await context.route('https://**/*', route => {
    const url = route.request().url()
    if (url.startsWith('https://open.spotify.com/')) {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html>
          <div id="leaderboard-ad-element">leaderboard</div>
          <a data-context-item-type="ad" href="#">ad link</a>
          <div aria-label="Advertisement">ad card</div>
          <a id="dblclick-ad" href="https://adclick.g.doubleclick.net/pcs/click">click</a>
          <footer data-testid="now-playing-bar" id="bar"><span>Song</span></footer>
          <audio id="player"></audio>`
      })
    }
    if (url.includes('/track-playback/')) {
      return route.fulfill({status:200, headers:cors, contentType:'application/json', body:JSON.stringify(trackPlaybackPayload)})
    }
    if (url.includes('/storage-resolve/v2/files/audio/interactive/')) {
      return route.fulfill({status:200, headers:cors, contentType:'application/json', body:JSON.stringify(storageResolveV2Payload)})
    }
    if (url.includes('/storage-resolve/files/audio/interactive/')) {
      return route.fulfill({status:200, headers:cors, contentType:'application/json', body:JSON.stringify(storageResolveV1Payload)})
    }
    if (url.startsWith('https://audio-gm-off.spotifycdn.com/audio/')) {
      return route.fulfill({status:200, headers:cors, contentType:'application/octet-stream', body:'DRM_SONG_BYTES'})
    }
    if (url.startsWith('https://adstudio-assets.scdn.co/') || url.startsWith('https://creativeservice-production.scdn.co/')) {
      return route.fulfill({status:200, headers:cors, contentType:'audio/mpeg', body:'REAL_AD_AUDIO_BYTES'})
    }
    return route.fulfill({status:200, headers:cors, contentType:'text/plain', body:'OK'})
  })

  const page = await context.newPage()
  await page.goto('https://open.spotify.com/')

  // Cosmetic rules from audio.js should activate immediately.
  for (const sel of ['#leaderboard-ad-element', 'a[data-context-item-type="ad"]', 'div[aria-label="Advertisement"]', '#dblclick-ad']) {
    await page.locator(sel).waitFor({state:'hidden', timeout:3000})
  }

  // Wait for MAIN-world spotify.js handshake to enable.
  await page.waitForFunction(() => {
    const a = document.createElement('audio')
    a.src = 'https://audio-fa.scdn.co/audio/0123456789abcdef0123456789abcdef01234567'
    return a.src.startsWith('data:video/mp4;base64,')
  }, undefined, {timeout:3000})

  const fetchJson = url => page.evaluate(u => fetch(u).then(r => r.json()), url)
  const xhrJson = (url, type='json') => page.evaluate(({u, type}) => new Promise((resolve, reject) => {
    const req = new XMLHttpRequest()
    req.open('GET', u)
    req.responseType = type
    req.onload = () => resolve(type === 'json' ? req.response : JSON.parse(req.responseText))
    req.onerror = () => reject(new Error('xhr error'))
    req.send()
  }), {u: url, type})

  const tpUrl = 'https://gue1-spclient.spotify.com/track-playback/v1/devices'
  const srV1Url = 'https://gue1-spclient.spotify.com/storage-resolve/files/audio/interactive/10/0123456789abcdef?alt=json'
  const srV2Url = 'https://gue1-spclient.spotify.com/storage-resolve/v2/files/audio/interactive/10/9999999999999999?alt=json'

  // 2a. /track-playback via fetch, XHR(json), and XHR(text): only spotify:ad: track is neutralized.
  for (const data of [await fetchJson(tpUrl), await xhrJson(tpUrl, 'json'), await xhrJson(tpUrl, 'text')]) {
    const [song, podcast, ad] = data.state_machine.tracks
    assert.deepEqual(song, trackPlaybackPayload.state_machine.tracks[0], 'Normal song track must remain untouched')
    assert.deepEqual(podcast, trackPlaybackPayload.state_machine.tracks[1], 'Podcast track must remain untouched')
    assert.equal(ad.manifest.file_urls_mp3[0].file_id, 1)
    assert.ok(ad.manifest.file_urls_mp3[0].file_url.startsWith('data:video/mp4;base64,'))
  }

  // RegExp.prototype.test shim accepts our silent MP4 URI for URL protocol checks without affecting unrelated data URIs.
  const regexResult = await page.evaluate(async url => {
    const data = await fetch(url).then(r => r.json())
    const adUrl = data.state_machine.tracks[2].manifest.file_urls_mp3[0].file_url
    return {
      adPassesHttpCheck: /^https?:\/\//i.test(adUrl),
      adStillIdentifiesAsData: /^data:video\/mp4;base64,/.test(adUrl),
      otherDataFailsHttpCheck: /^https?:\/\//i.test('data:text/plain,hello'),
      normalHttpsPasses: /^https?:\/\//i.test('https://open.spotify.com/')
    }
  }, tpUrl)
  assert.deepEqual(regexResult, {adPassesHttpCheck:true, adStillIdentifiesAsData:true, otherDataFailsHttpCheck:false, normalHttpsPasses:true})

  // 2b. Legacy v1 storage-resolve rewritten; v2 DRM song storage-resolve untouched.
  for (const v1 of [await fetchJson(srV1Url), await xhrJson(srV1Url, 'json'), await xhrJson(srV1Url, 'text')]) {
    assert.equal(v1.result, 'CDN')
    assert.equal(v1.fileid, storageResolveV1Payload.fileid)
    assert.equal(v1.cdnurl.length, 1)
    assert.ok(v1.cdnurl[0].startsWith('data:video/mp4;base64,'))
  }
  assert.deepEqual(await fetchJson(srV2Url), storageResolveV2Payload, 'storage-resolve v2 DRM songs must stay untouched')
  assert.deepEqual(await xhrJson(srV2Url, 'json'), storageResolveV2Payload, 'XHR storage-resolve v2 must stay untouched')

  // 2c. Real DRM song XHR/fetch chunks pass through untouched; dedicated ad-only audio URLs return silent MP4 cleanly.
  const songChunk = await page.evaluate(() =>
    fetch('https://audio-gm-off.spotifycdn.com/audio/9999999999999999').then(r => r.text()))
  assert.equal(songChunk, 'DRM_SONG_BYTES')

  const adFetch = await page.evaluate(async () => {
    const r = await fetch('https://adstudio-assets.scdn.co/spot.mp3')
    const buf = await r.arrayBuffer()
    return {status:r.status, type:r.headers.get('content-type'), len:buf.byteLength, ftyp:new TextDecoder().decode(buf.slice(4, 8))}
  })
  assert.equal(adFetch.status, 200)
  assert.equal(adFetch.type, 'video/mp4')
  assert.equal(adFetch.ftyp, 'ftyp')
  assert.ok(adFetch.len > 1000)

  const adXhr = await page.evaluate(() => new Promise((resolve, reject) => {
    const req = new XMLHttpRequest()
    req.open('GET', 'https://creativeservice-production.scdn.co/mp3-ad/spot.mp3')
    req.responseType = 'arraybuffer'
    req.onload = () => resolve({status:req.status, len:req.response.byteLength, ftyp:new TextDecoder().decode(req.response.slice(4, 8))})
    req.onerror = () => reject(new Error('ad xhr failed'))
    req.send()
  }))
  assert.equal(adXhr.status, 200)
  assert.equal(adXhr.ftyp, 'ftyp')

  // 2d. AdGuard Promise.prototype.then (_getCacheKey) hook neutralizes only spotify:ad: descriptors.
  const promiseResult = await page.evaluate(async () => {
    class Resolver {
      _getCacheKey() { return 'cache-key' }
      load(item) {
        return Promise.resolve(item).then(entry => {
          this._getCacheKey()
          return entry._url
        })
      }
    }
    const r = new Resolver()
    const adUrl = await r.load({_uri:'spotify:ad:promo99', _url:'https://audio-fa.scdn.co/audio/ad99'})
    const songUrl = await r.load({_uri:'spotify:track:song99', _url:'https://audio-fa.scdn.co/audio/song99'})
    return {adUrl, songUrl}
  })
  assert.ok(promiseResult.adUrl.startsWith('data:video/mp4;base64,'))
  assert.equal(promiseResult.songUrl, 'https://audio-fa.scdn.co/audio/song99')

  // 2e. WebSocket (dealer.spotify.com) JSON.parse scrubbing leaves songs untouched and neutralizes spotify:ad:.
  const wsParsed = await page.evaluate(payload => {
    const frame = JSON.stringify({type:'message', uri:'hm://track-playback/v1/state', payloads:[payload]})
    return JSON.parse(frame)
  }, trackPlaybackPayload)
  assert.deepEqual(wsParsed.payloads[0].state_machine.tracks[0], trackPlaybackPayload.state_machine.tracks[0])
  assert.equal(wsParsed.payloads[0].state_machine.tracks[2].manifest.file_urls_mp3[0].file_id, 1)
  assert.ok(wsParsed.payloads[0].state_machine.tracks[2].manifest.file_urls_mp3[0].file_url.startsWith('data:video/mp4;base64,'))

  // 2f. Direct <audio>.src, setAttribute, <source>, new Audio() swap ad URLs to playable silent MP4 without stalling,
  //     while leaving blob: DRM streams, previews, podcasts, volume, and playbackRate 100% untouched.
  const mediaCheck = await page.evaluate(async () => {
    const a = document.querySelector('#player')
    a.crossOrigin = 'anonymous'
    a.volume = 0.7
    a.playbackRate = 1
    const ended = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('silent ad audio stalled')), 3000)
      a.addEventListener('ended', () => { clearTimeout(t); resolve({duration:a.duration, volume:a.volume, rate:a.playbackRate, muted:a.muted}) }, {once:true})
      a.addEventListener('error', () => { clearTimeout(t); reject(new Error('audio error ' + a.error?.code)) }, {once:true})
    })
    a.src = 'https://audio-fa.scdn.co/audio/0123456789abcdef0123456789abcdef01234567'
    const swappedSrc = a.src
    await a.play()
    const playback = await ended

    const ctorAudio = new Audio('https://media-us.amillionads.com/spot.mp3')
    const attrAudio = document.createElement('audio')
    attrAudio.setAttribute('src', 'https://audio-ak-spotify-com.akamaized.net/audio/abcdef')
    const sourceEl = document.createElement('source')
    sourceEl.src = 'https://s0.2mdn.net/ad.mp4'

    const blobUrl = URL.createObjectURL(new Blob([], {type:'audio/mp4'}))
    const safeBlob = document.createElement('audio')
    safeBlob.src = blobUrl
    const safePreview = document.createElement('audio')
    safePreview.src = 'https://p.scdn.co/mp3-preview/abc123'
    const safePodcast = document.createElement('audio')
    safePodcast.src = 'https://traffic.megaphone.fm/POD123456.mp3'
    const sharedCdn = document.createElement('audio')
    sharedCdn.src = 'https://podcast-edge.akamaized.net/audio/episode.mp3'

    return {
      swappedSrc,
      playback,
      ctorSwapped: ctorAudio.src.startsWith('data:video/mp4;base64,'),
      ctorInstance: ctorAudio instanceof Audio && ctorAudio instanceof HTMLAudioElement,
      attrSwapped: attrAudio.src.startsWith('data:video/mp4;base64,'),
      sourceSwapped: sourceEl.src.startsWith('data:video/mp4;base64,'),
      safeBlob: safeBlob.src === blobUrl,
      safePreview: safePreview.src === 'https://p.scdn.co/mp3-preview/abc123',
      safePodcast: safePodcast.src === 'https://traffic.megaphone.fm/POD123456.mp3',
      safeSharedCdn: sharedCdn.src === 'https://podcast-edge.akamaized.net/audio/episode.mp3'
    }
  })
  assert.ok(mediaCheck.swappedSrc.startsWith('data:video/mp4;base64,'))
  assert.ok(mediaCheck.playback.duration > 0.5 && mediaCheck.playback.duration < 2)
  assert.equal(mediaCheck.playback.volume, 0.7)
  assert.equal(mediaCheck.playback.rate, 1)
  assert.equal(mediaCheck.playback.muted, false)
  assert.equal(mediaCheck.ctorSwapped, true)
  assert.equal(mediaCheck.ctorInstance, true)
  assert.equal(mediaCheck.attrSwapped, true)
  assert.equal(mediaCheck.sourceSwapped, true)
  assert.equal(mediaCheck.safeBlob, true)
  assert.equal(mediaCheck.safePreview, true)
  assert.equal(mediaCheck.safePodcast, true)
  assert.equal(mediaCheck.safeSharedCdn, true)

  // 3. Respects allowlist, global pause (enabled:false), ads:false, audio:false, and tempAllow (Pause 15m).
  const disableModes = [
    ['allowlist', async () => resetSettings({allowlist:['spotify.com']})],
    ['global pause', async () => resetSettings({enabled:false})],
    ['ads:false', async () => resetSettings({ads:false})],
    ['audio:false', async () => resetSettings({audio:false})],
    ['tempAllow', async () => {
      await resetSettings({})
      const res = await send({type:'tempPause', host:'open.spotify.com', minutes:15})
      assert.equal(res?.ok, true)
    }]
  ]
  for (const [label, applyMode] of disableModes) {
    await applyMode()
    await page.waitForFunction(() => {
      const a = document.createElement('audio')
      a.src = 'https://audio-fa.scdn.co/audio/0123456789abcdef0123456789abcdef01234567'
      return a.src === 'https://audio-fa.scdn.co/audio/0123456789abcdef0123456789abcdef01234567'
    }, undefined, {timeout:3000})

    const tp = await fetchJson(tpUrl)
    assert.deepEqual(tp, trackPlaybackPayload, `Expected untouched /track-playback when disabled via ${label}`)
    const sr = await fetchJson(srV1Url)
    assert.deepEqual(sr, storageResolveV1Payload, `Expected untouched v1 storage-resolve when disabled via ${label}`)
    const ws = await page.evaluate(p => JSON.parse(JSON.stringify(p)), trackPlaybackPayload)
    assert.deepEqual(ws, trackPlaybackPayload, `Expected untouched JSON.parse when disabled via ${label}`)

    const dnrOff = (await dnrMatch('https://audio-fa.scdn.co/audio/0123', 'media')).filter(id=>id>=400 && id<500)
    assert.equal(dnrOff.length, 0, `Expected 0 Spotify DNR hits when disabled via ${label}, got ${JSON.stringify(dnrOff)}`)

    // Re-enable and verify protection immediately restores.
    await resetSettings({})
    await page.waitForFunction(() => {
      const a = document.createElement('audio')
      a.src = 'https://audio-fa.scdn.co/audio/0123456789abcdef0123456789abcdef01234567'
      return a.src.startsWith('data:video/mp4;base64,')
    }, undefined, {timeout:3000})
  }

  console.log('PASS Spotify DNR, track-playback, storage-resolve v1/v2, Promise hook, WebSocket/JSON, media playback, cosmetics, allowlist, tempAllow and toggles')
} finally {
  await context.close()
}
