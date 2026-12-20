// Recheck the active document rather than keeping tab state in an MV3 worker.
// A Spotify tab may play through detached elements, so mute at the browser.
const jobs = new Map()
const spotify = 'https://open.spotify.com/'

function ours(info) {
  return Boolean(info?.muted && info.reason === 'extension' && info.extensionId === chrome.runtime.id)
}

function audioAllowed(settings, tempAllow) {
  if (!settings?.enabled || !settings.ads || !settings.audio) return false
  const host = 'open.spotify.com'
  if (settings.allowlist?.some(d => host === d || host.endsWith('.' + d))) return false
  const now = Date.now()
  if (Array.isArray(tempAllow) && tempAllow.some(e =>
    e && Number.isFinite(e.until) && e.until > now && (host === e.host || host.endsWith('.' + e.host))
  )) return false
  return true
}

async function reconcile(id) {
  const tab = await chrome.tabs.get(id)
  const {settings, tempAllow} = await chrome.storage.local.get(['settings', 'tempAllow'])
  if (tab.url?.startsWith(spotify) && audioAllowed(settings, tempAllow)) {
    const ad = await chrome.tabs.sendMessage(id, {type: 'audioState'}, {frameId: 0}).catch(() => false)
    if (ad === true) {
      const latest = await chrome.tabs.get(id)
      if (latest.url?.startsWith(spotify) && !latest.mutedInfo?.muted) {
        await chrome.tabs.update(id, {muted: true})
      }
      return
    }
  }
  const latest = await chrome.tabs.get(id)
  if (ours(latest.mutedInfo)) {
    await chrome.tabs.update(id, {muted: false})
  }
}

function schedule(id) {
  if (!Number.isInteger(id) || id < 0) return
  const job = (jobs.get(id) || Promise.resolve()).then(() => reconcile(id))
    .catch(() => {}) // Closed tab or navigation.
    .finally(() => { if (jobs.get(id) === job) jobs.delete(id) })
  jobs.set(id, job)
}

async function reconcileAllMuted() {
  const tabs = await chrome.tabs.query({muted: true}).catch(() => [])
  for (const tab of tabs) {
    if (Number.isInteger(tab.id) && ours(tab.mutedInfo)) schedule(tab.id)
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === 'audioChanged' && sender.tab && sender.frameId === 0 &&
      sender.url?.startsWith(spotify)) schedule(sender.tab.id)
})

chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if ((change.status === 'loading' || change.status === 'complete' || change.url !== undefined) &&
      (ours(tab.mutedInfo) || jobs.has(id))) {
    schedule(id)
  }
})

chrome.tabs.onRemoved.addListener(id => {
  jobs.delete(id)
})

chrome.storage.local.onChanged.addListener(changes => {
  if (changes.settings || changes.tempAllow) reconcileAllMuted()
})

chrome.runtime.onInstalled.addListener(() => { reconcileAllMuted() })
chrome.runtime.onStartup.addListener(() => { reconcileAllMuted() })
