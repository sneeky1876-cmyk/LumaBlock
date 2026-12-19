import './audio-worker.js'
import {defaults,applyPatch,compile,exception,categories,merge,zero,dateKey,emptyStats} from './core.js'
import {bundled,download} from './filters.js'

const {local,session} = chrome.storage
const dnr = chrome.declarativeNetRequest
const interval = 86400000
const alarm = 'check-lists'
let pending = Promise.resolve()
function serialize(fn) {
  const operation = pending.then(fn)
  pending = operation.catch(e => console.warn(e.message))
  return operation
}

async function install(settings, lists) {
  await dnr.updateDynamicRules({removeRuleIds:[4,...Object.keys(categories).map(Number)],addRules:compile(settings,lists)})
}

async function encode(lists) {
  const stream = new Blob([JSON.stringify(lists)]).stream().pipeThrough(new CompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  return bytes.toBase64()
}

async function currentLists() {
  const {snapshot} = await local.get('snapshot')
  if (!snapshot) return bundled()
  const stream = new Blob([Uint8Array.fromBase64(snapshot)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

async function commit(settings, lists, replace=false) {
  const changes = {settings}
  if (replace) Object.assign(changes,{snapshot:await encode(lists),filters:{counts:lists.counts,scams:lists.scams.length,extended:lists.extended.length,
    updated:lists.updated,ads:lists.ads.length,trackers:lists.trackers.length,error:''
  }})
  await install(settings,lists)
  try {
    await local.set(changes)
  } catch (error) {
    const {settings:previous} = await local.get('settings')
    await install(previous || defaults,await currentLists())
    throw error
  }
  await chrome.action.setBadgeBackgroundColor({color:settings.enabled?'#007668':'#53616a'})
  await chrome.action.setBadgeText({text:settings.enabled?'0':'OFF'})
  const {tabCounts={}} = await session.get('tabCounts')
  await updateBadges(tabCounts,settings.enabled)
}

async function updateBadges(tabCounts,enabled,ids=Object.keys(tabCounts)) {
  await Promise.all(ids.map(async id=>{
    const count = tabCounts[id]
    // Null restores the global badge on pause or reset.
    const text = enabled && count ? (count>9999?'9k+':String(count)) : null
    try {
      await chrome.action.setBadgeText({tabId:Number(id),text})
    } catch (error) {
      // The tab may have closed while its counts were being saved.
      if (!error.message.includes('No tab with id')) console.warn(error.message)
    }
  }))
}

// Chrome clears tab-specific action state when the main document changes.
chrome.tabs.onUpdated.addListener((id,change)=>{
  if (change.status!=='complete') return
  serialize(async()=>{
    const {tabCounts={}} = await session.get('tabCounts')
    if (!tabCounts[id]) return
    const {settings} = await local.get('settings')
    if (settings?.enabled) await updateBadges(tabCounts,true,[id])
  })
})

async function initialize() {
  const {settings,filters} = await local.get(['settings','filters'])
  const seed = await bundled()
  let lists = seed
  if (filters?.scams && filters.updated >= seed.updated) {
    try { lists = await currentLists() } catch { lists = seed }
  }
  await commit({...defaults,...settings},lists,lists===seed)
  await local.remove('lists')
  if (!await chrome.alarms.get(alarm)) await chrome.alarms.create(alarm,{periodInMinutes:360})
}
chrome.runtime.onInstalled.addListener(()=>serialize(initialize))
chrome.runtime.onStartup.addListener(()=>serialize(initialize).then(check))

let refreshing
function refresh(auto=false) {
  if (!refreshing) refreshing = download().then(lists=>serialize(async()=>{
    const {settings} = await local.get('settings')
    if (!auto || settings.autoUpdate) await commit(settings,lists,true)
  })).catch(async error=>{
    const {filters} = await local.get('filters')
    await local.set({filters:{...filters,error:error.message}})
    throw error
  }).finally(()=>{refreshing=null})
  return refreshing
}
async function check() {
  const {settings,filters} = await local.get(['settings','filters'])
  if (settings?.autoUpdate && Date.now()-filters.updated >= interval)
    await refresh(true).catch(()=>{})
}
chrome.alarms.onAlarm.addListener(a=>{if(a.name===alarm) check()})

let days = {}, tabs = {}, timer
function record(category,id) {
  const day = days[dateKey(new Date())] ??= zero()
  day[category]++
  if (id >= 0) tabs[id] = (tabs[id] || 0)+1
  timer ??= setTimeout(flush,350)
}
function flush() {
  timer = undefined
  const increments = days, counts = tabs
  days = {}
  tabs = {}
  return serialize(async()=>{
    const {stats=emptyStats(),settings} = await local.get(['stats','settings'])
    const {tabCounts={}} = await session.get('tabCounts')
    for (const [id,n] of Object.entries(counts)) tabCounts[id] = (tabCounts[id]||0)+n
    await session.set({tabCounts})
    await local.set({stats:merge(stats,increments)})
    if (settings?.enabled) await updateBadges(tabCounts,true,Object.keys(counts))
  })
}
dnr.onRuleMatchedDebug?.addListener(({rule,request})=>{
  const category = categories[rule.ruleId]
  if (category) record(category,request.tabId)
})
chrome.tabs.onRemoved.addListener(id=>{
  delete tabs[id]
  serialize(async()=>{
    const {tabCounts={}} = await session.get('tabCounts')
    if (id in tabCounts) {
      delete tabCounts[id]
      await session.set({tabCounts})
    }
  })
})

async function handle({type,patch,tabId}) {
  if (type==='state') {
    await pending
    const {settings,filters,stats=emptyStats()} = await local.get(['settings','filters','stats'])
    if (!settings) throw Error('Initializing protection. Reopen in a moment.')
    const {tabCounts={}} = await session.get('tabCounts')
    let host = ''
    if (Number.isInteger(tabId)) {
      host = await chrome.tabs.sendMessage(tabId,{type:'hostname'},{frameId:0}).catch(()=>'')
    }
    return {settings,filters,stats,host,allowedBy:exception(host,settings),tabCount:tabCounts[tabId]||0}
  }
  if (type==='set') await serialize(async()=>{
    const {settings} = await local.get('settings')
    const next = applyPatch(settings,patch)
    if (Object.keys(patch).some(k=>['enabled','ads','audio','trackers','extended','twitch','popups','trustedSites','scams','blocked','allowlist'].includes(k)))
      await commit(next,await currentLists())
    else await local.set({settings:next})
  })
  else if (type==='update') await refresh()
  else if (type==='reset') {
    clearTimeout(timer)
    timer = undefined
    days = {}
    tabs = {}
    await serialize(async()=>{
      const {tabCounts={}} = await session.get('tabCounts')
      await session.set({tabCounts:{}})
      await local.set({stats:emptyStats()})
      await updateBadges(tabCounts,false)
    })
  } else throw Error('Unknown command.')
  return {ok:true}
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if (sender.url?.startsWith(chrome.runtime.getURL('warning.html')+'#') && message.type==='trust') {
    serialize(async()=>{
      const host = new URL(sender.url).hash.slice(1)
      const {settings} = await local.get('settings')
      const lists = await currentLists()
      if (!lists.scams.some(d=>host===d || host.endsWith('.'+d))) throw Error('This address is no longer listed.')
      const next = applyPatch(settings,{trustedSites:[...settings.trustedSites,host]})
      await commit(next,lists)
      return {ok:true}
    }).then(reply,e=>reply({error:e.message}))
    return true
  }
  if (sender.tab && sender.frameId===0 && (message.type==='interstitial' ||
      (message.type==='youtubeBlock' && /^https:\/\/(?:(?:www|m)\.)?youtube(?:-nocookie)?\.com\//.test(sender.url)))) {
    record('ads',sender.tab.id)
    return
  }
  if (message.type==='twitchBlock' && sender.tab && sender.frameId===0 &&
      /^https:\/\/(?:www\.|m\.|player\.)?twitch\.tv\//.test(sender.url)) {
    record('ads',sender.tab.id)
    return
  }
  if (message.type==='popup' && sender.tab && sender.frameId===0) {
    record('popups',sender.tab.id)
    return
  }
  if (!sender.url?.startsWith(chrome.runtime.getURL('ui/'))) return
  handle(message).then(reply,error=>reply({error:error.message}))
  return true
})
