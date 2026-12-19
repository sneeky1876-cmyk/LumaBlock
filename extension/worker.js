import {defaults,applyPatch,compile,exception,categories,merge,zero,dateKey,emptyStats} from './core.js'
import {bundled,download} from './filters.js'

const {local,session} = chrome.storage
const dnr = chrome.declarativeNetRequest
const interval = 4 * 86400000
const alarm = 'check-lists'
let pending = Promise.resolve()
function serialize(fn) {
  const operation = pending.then(fn)
  pending = operation.catch(e => console.warn(e.message))
  return operation
}

async function install(settings, lists) {
  await dnr.updateDynamicRules({removeRuleIds:[1,2,3,4,5],addRules:compile(settings,lists)})
}

async function commit(settings, lists, replace=false) {
  const changes = {settings}
  if (replace) Object.assign(changes,{lists,filters:{
    updated:lists.updated,ads:lists.ads.length,trackers:lists.trackers.length,error:''
  }})
  await install(settings,lists)
  try {
    await local.set(changes)
  } catch (error) {
    const old = await local.get(['settings','lists'])
    if (old.lists) await install(old.settings,old.lists)
    throw error
  }
  await chrome.action.setBadgeBackgroundColor({color:'#53616a'})
  await chrome.action.setBadgeText({text:settings.enabled?'':'OFF'})
}

async function initialize() {
  const {settings,lists} = await local.get(['settings','lists'])
  const seed = await bundled()
  const replace = !lists || seed.updated > lists.updated
  await commit({...defaults,...settings},replace ? seed : lists,replace)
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
    const {stats=emptyStats()} = await local.get('stats')
    const {tabCounts={}} = await session.get('tabCounts')
    for (const [id,n] of Object.entries(counts)) tabCounts[id] = (tabCounts[id]||0)+n
    await session.set({tabCounts})
    await local.set({stats:merge(stats,increments)})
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
      const tab = await chrome.tabs.get(tabId).catch(()=>null)
      if (/^https?:/.test(tab?.url)) host = new URL(tab.url).hostname.replace(/\.$/,'')
    }
    return {settings,filters,stats,host,allowedBy:exception(host,settings),tabCount:tabCounts[tabId]||0}
  }
  if (type==='set') await serialize(async()=>{
    const {settings} = await local.get('settings')
    const next = applyPatch(settings,patch)
    if (Object.keys(patch).some(k=>['enabled','ads','trackers','blocked','allowlist'].includes(k)))
      await commit(next,(await local.get('lists')).lists)
    else await local.set({settings:next})
  })
  else if (type==='update') await refresh()
  else if (type==='reset') {
    clearTimeout(timer)
    timer = undefined
    days = {}
    tabs = {}
    await serialize(async()=>{
      await session.set({tabCounts:{}})
      await local.set({stats:emptyStats()})
    })
  } else throw Error('Unknown command.')
  return {ok:true}
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if (message.type==='popup' && sender.tab && sender.frameId===0) {
    record('popups',sender.tab.id)
    return
  }
  if (!sender.url?.startsWith(chrome.runtime.getURL('ui/'))) return
  handle(message).then(reply,error=>reply({error:error.message}))
  return true
})
