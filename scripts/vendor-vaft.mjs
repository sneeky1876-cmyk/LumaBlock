import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

// Rebuild from the pinned upstream source described in docs/twitch.md.
const input = readFileSync(process.argv[2])
if (createHash('sha256').update(input).digest('hex')!=='243d91574613671f54685072855a6c056aa8afa4d4f1cb1fe0f95cf6cbd94f04')
  throw Error('Unexpected upstream VAFT revision')
let src = input.toString().replaceAll('\r','')
function patch(pattern,value) {
  const next=src.replace(pattern,value)
  if(next===src) throw Error('Missing VAFT patch context '+pattern)
  src=next
}
patch('(function() {',`// LumaBlock adaptation. See data/TwitchAdSolutions-LICENSE.txt and docs/twitch.md.
window.addEventListener('lumablock:start-vaft', function(event) {
    const allowFallback = event.detail === true;
    let lastReplacement = -Infinity;`)
patch(/    window\.simulateAds = [\s\S]+$/, '}, {once:true});\nwindow.dispatchEvent(new Event("lumablock:vaft-ready"));\n')
patch(/    \/\/ Fork \(68\.16\.1\): update notice[\s\S]+?    checkForUpdate\(\);/,`    // Prefer original quality and honor the extension setting.
    LowQualityFirst = FastAutoplayFirstTry = false;
    PreferLowQualityBackup = PictureByPictureBackup = allowFallback;
    if (!allowFallback) WarmBackup = false;`)
// Keep the original Twitch worker bootstrap as a separate blob part.
// This avoids eval and a second synchronous load after Twitch revokes its URL.
patch(/ +const workerString = getWasmWorkerJs\(.*\n/,'')
patch(/ +\/\/ Guard the eval[\s\S]+?try \{ eval\(workerString\).*\n/,'')
patch('new Blob([newBlobStr])',"new Blob([newBlobStr, '\\n', prefetchedWorkerJs], {type:'text/javascript'})")
patch('if (!isTwitchWorker) {', "if (!isTwitchWorker || options?.type === 'module' || !String(twitchBlobUrl).startsWith('blob:')) {")
patch('if (!prefetchedWorkerJs) {',"if (!prefetchedWorkerJs || (!prefetchedWorkerJs.includes('amazon-ivs-wasmworker') && !prefetchedWorkerJs.includes('hookWorkerFetch'))) {")
patch('const response = await window.realFetch(fetchRequest.url, {',`if (fetchRequest.url !== 'https://gql.twitch.tv/gql') throw Error('Unexpected playback endpoint');
            const response = await window.realFetch(fetchRequest.url, {`)
patch('...fetchRequest.options,',"...fetchRequest.options, redirect: 'error',")
// Preserve Twitch's request URL. Only remove LL-HLS cursor parameters
// when mapping the response back to its master playlist.
patch("if (url.endsWith('m3u8')) {",`if (/\\.m3u8(?:\\?|$)/.test(url) && !url.includes('/channel/hls/')) {
                    let lookup = url;
                    if (!StreamInfosByUrl[lookup] && url.includes('_HLS_')) {
                        const parsed = new URL(url, self.location.origin);
                        for (const key of ['_HLS_msn','_HLS_part','_HLS_skip']) parsed.searchParams.delete(key);
                        if (StreamInfosByUrl[parsed.href]) lookup = parsed.href;
                    }`)
patch('processM3U8(url, await response.text()', 'processM3U8(lookup, await response.text()')
for (const name of ['ClientVersion','ClientSession','ClientIntegrityHeader','AuthorizationHeader','GQLDeviceID','ForceAccessTokenPlayerType']) {
  patch(new RegExp('^                    '+name+' = .*;$','m'),'                    '+name+' = ${JSON.stringify('+name+')};')
}
patch('activeBackupPlayerType: streamInfo.ActiveBackupPlayerType,',`activeBackupPlayerType: streamInfo.ActiveBackupPlayerType,
            lumaReplaced: !!servedBackupType && streamInfo.ActiveBackupWasClean,`)
patch('updateAdblockBanner(e.data);',`if (e.data.lumaReplaced && performance.now()-lastReplacement>30000) {
                            lastReplacement = performance.now();
                            window.dispatchEvent(new Event('lumablock:replaced'));
                        }
                        updateAdblockBanner(e.data);`)
// The extension switch owns banner visibility, including on already open tabs.
patch(/        const lsHideAdOverlay = [\s\S]*?\n        }\n/,'')
writeFileSync('extension/content/vaft.js',src.replace(/[ \t]+$/gm,''))
