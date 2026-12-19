// Recheck the active document rather than keeping tab state in an MV3 worker.
// A Spotify tab may play through detached elements, so mute at the browser.
const jobs = new Map()
const spotify = 'https://open.spotify.com/'
function ours(info) {
  return info?.muted && info.reason === 'extension' && info.extensionId === chrome.runtime.id
}
async function reconcile(id) {
  const ad = await chrome.tabs.sendMessage(id,{type:'audioState'},{frameId:0}).catch(()=>false)
  const tab = await chrome.tabs.get(id)
  if (ad === true && tab.url?.startsWith(spotify)) {
    if (!tab.mutedInfo?.muted) await chrome.tabs.update(id,{muted:true})
  } else if (ours(tab.mutedInfo)) {
    await chrome.tabs.update(id,{muted:false})
  }
}
function schedule(id) {
  const job = (jobs.get(id) || Promise.resolve()).then(()=>reconcile(id))
    .catch(()=>{}) // Closed tab or navigation.
    .finally(()=>{ if (jobs.get(id) === job) jobs.delete(id) })
  jobs.set(id,job)
}
chrome.runtime.onMessage.addListener((message,sender)=>{
  if (message.type === 'audioChanged' && sender.tab && sender.frameId === 0 &&
      sender.url?.startsWith(spotify)) schedule(sender.tab.id)
})
chrome.tabs.onUpdated.addListener((id,change,tab)=>{
  if (change.status === 'loading' && (ours(tab.mutedInfo) || jobs.has(id))) schedule(id)
})
