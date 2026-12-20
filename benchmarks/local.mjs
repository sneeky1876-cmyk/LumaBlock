import fs from 'node:fs'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:https'
import {setTimeout as wait} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {launch,ids,dir} from './common.mjs'
import {groups,ads,trackers,miners,paths,cosmetics,assets,content,params} from './cases.mjs'
const lab='output/lab/'
const minimal=process.argv.includes('--minimal')
async function applyMinimal(ctx,w){
 const ui=await ctx.newPage()
 await ui.goto(new URL('/ui/options.html#protection',w.url()).href)
 const {presets}=await import('../extension/core.js')
 const response=await ui.evaluate(patch=>chrome.runtime.sendMessage({type:'set',patch}),presets.minimal)
 if(!response?.ok)throw Error(response?.error||'Could not apply preset')
 await ui.close()
}
const primed=process.argv.includes('--primed')
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=publisher.test','-keyout',lab+'local.key','-out',lab+'local.crt'],{stdio:'ignore'})
const origin='https://publisher.test'
const scripts=[...ads.slice(0,8),...trackers.slice(0,8),...assets,'publisher.test/site.js']
const page='<!doctype html><meta charset=utf-8><title>Publisher</title><body>'+
 [...cosmetics,...content,...groups.interruptions.slice(2)].map(c=>'<div class="'+c+'" id="'+c+'">Sample '+c+'</div>').join('')+
 '<main>'+'<article><h2>News</h2><p>Article body</p></article>'.repeat(400)+'</main>'
const publisher=page+scripts.map(url=>'<script defer src="https://'+url+'"></script>').join('')
const clean=page.replace(/<body>.*?<main>/,'<body><main>')+Array.from({length:32},(_,i)=>'<script defer src="/assets/module'+i+'.js"></script>').join('')
const hits=new Set()
let headers
const server=createServer({key:fs.readFileSync(lab+'local.key'),cert:fs.readFileSync(lab+'local.crt')},(req,res)=>{
 const url=new URL(req.url,'https://'+req.headers.host)
 const key=url.hostname+url.pathname
 hits.add(key)
 const doc=url.hostname==='publisher.test'&&['/fixture','/story','/params','/clean'].includes(url.pathname)
 if(key==='cdn.example.test/header')headers=req.headers
 if(!doc && !['script','image','empty','document'].includes(req.headers['sec-fetch-dest']))return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':doc?'text/html':'application/javascript','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'})
 res.end(doc?(url.pathname==='/story'?publisher:url.pathname==='/clean'?clean:page):'/* loopback only */')
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const port=server.address().port
const size=p=>fs.statSync(p).isDirectory()?fs.readdirSync(p).reduce((n,f)=>n+size(join(p,f)),0):fs.statSync(p).size
function pkg(id){
 if(id==='bare')return {}
 const path=dir(id),zip=lab+id+'-repacked.zip'
 fs.rmSync(zip,{force:true})
 execFileSync('tar',['-a','-cf',zip,'-C',path,'.'])
 const file=id==='velt'?'dist/VeltGuard-v'+JSON.parse(fs.readFileSync(path+'/manifest.json')).version+'-store.zip':lab+id+'.crx'
 return {disk:size(path),zip:size(zip),archive:size(file),sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex')}
}
async function heap(ctx,w){
 if(!w)return null
 const c=await ctx.browser().newBrowserCDPSession()
 const {targetId}=(await c.send('Target.getTargets')).targetInfos.find(t=>t.url===w.url())
 const {sessionId}=await c.send('Target.attachToTarget',{targetId,flatten:false})
 async function call(id,method){
  return new Promise((ok,fail)=>{
   function receive(e){
    if(e.sessionId!==sessionId)return
    const m=JSON.parse(e.message)
    if(m.id!==id)return
    c.off('Target.receivedMessageFromTarget',receive)
    if(m.error)fail(Error(m.error.message))
    else ok(m.result)
   }
   c.on('Target.receivedMessageFromTarget',receive)
   c.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method})}).catch(fail)
  })
 }
 await call(1,'HeapProfiler.collectGarbage')
 const bytes=(await call(2,'Runtime.getHeapUsage')).usedSize
 await c.detach()
 return bytes
}
const wasHit=x=>{const url=new URL('https://'+x);return hits.has(url.hostname+url.pathname)}
async function checks(ctx,p){
 hits.clear()
 headers=null
 await p.goto(origin+'/fixture')
 const urls=[...ads,...trackers,...miners,...paths,...assets]
 await p.evaluate(async urls=>{
  await Promise.all(urls.map(url=>new Promise(resolve=>{
   const el=document.createElement('script')
   el.onload=el.onerror=()=>resolve()
   el.src='https://'+url
   document.body.append(el)
   setTimeout(resolve,5000)
  })))
 },urls)
 await p.evaluate(async()=>{
  await fetch('https://cdn.example.test/header')
  navigator.sendBeacon('https://www.google-analytics.com/g/collect','ping')
  window.pixel=new Image()
  window.pixel.src='https://www.facebook.com/tr/pixel.gif'
 })
 await wait(750)
 const hidden=await p.evaluate(names=>names.map(name=>{
  const e=document.getElementById(name)
  return !e||!e.checkVisibility({opacityProperty:true,visibilityProperty:true})||!e.offsetHeight
 }),[...cosmetics,...content,...groups.interruptions.slice(2)])
 if(!headers)throw Error('Missing header probe')
 const privacy=[headers['sec-gpc']==='1',await p.evaluate(()=>navigator.globalPrivacyControl===true),!headers.referer,!headers['sec-ch-ua']]
 const tracking=[!hits.has('www.google-analytics.com/g/collect'),!hits.has('www.facebook.com/tr/pixel.gif')]
 const interruptions=[]
 for(const mode of ['open','link']){
  const popup=p.waitForEvent('popup',{timeout:850}).catch(()=>null)
  await p.evaluate(mode=>setTimeout(()=>{
   if(mode==='open')window.open('https://popads.net/advert','_blank')
   else{
    const a=document.createElement('a')
    a.href='https://popcash.net/ads';a.target='_blank';document.body.append(a);a.click()
   }
  },50),mode)
  const tab=await popup
  interruptions.push(!tab||tab.isClosed())
  await tab?.close().catch(()=>{})
 }
 await p.goto(origin+'/params?keep=yes&'+params.map(k=>k+'=test').join('&'))
 const query=new URL(p.url()).searchParams
 if(query.get('keep')!=='yes')throw Error('Lost control parameter')
 const result={}
 for(const [key,list] of Object.entries({ads,trackers,miners,paths}))result[key]=list.map(x=>!wasHit(x))
 result.cosmetics=hidden.slice(0,20)
 result.privacy=[...privacy,...params.map(k=>!query.has(k)),...tracking]
 result.interruptions=[...interruptions,...hidden.slice(-3)]
 result.integrity=[...assets.map(wasHit),...hidden.slice(20,25).map(x=>!x)]
 for(const k in groups)if(result[k].length!==groups[k].length)throw Error(k)
 return result
}
const data={time:new Date().toISOString(),system:os.version()+' '+os.release()+' '+os.arch(),os:os.platform()+' '+os.release()+' '+os.arch(),cpu:os.cpus()[0].model,threads:os.cpus().length,ram:os.totalmem(),node:process.version,runs:[]}
async function prepare(order){
 const profiles={}
 const queue=[...order]
 async function worker(){
  while(queue.length){
   const id=queue.shift()
   const profile=fs.mkdtempSync(join(os.tmpdir(),'vg-setup-'))
   const {ctx,w}=await launch(id,undefined,profile)
   try{
    if(minimal)await applyMinimal(ctx,w)
    await wait(15000)
    const online=w?await w.evaluate(async()=>[(await chrome.declarativeNetRequest.getEnabledRulesets()).length,(await chrome.declarativeNetRequest.getDynamicRules()).length]):[]
    profiles[id]={profile,online}
   }finally{await ctx.close()}
  }
 }
 await Promise.all([worker(),worker(),worker()])
 return profiles
}
try{
for(let round=1;round<=(process.env.SMOKE?1:2);round++){
 const order=minimal?['velt']:round===1?ids:[...ids].reverse()
 const prepared=primed?await prepare(order):{}
 for(const id of order){
 const {profile,online}=prepared[id]||{}
 const {ctx,w,startup,info}=await launch(id,port,profile)
 try{
 if(minimal){
  if(!primed)await applyMinimal(ctx,w)
  const {presets}=await import('../extension/core.js')
  const settings=await w.evaluate(async()=>(await chrome.storage.local.get('settings')).settings)
  for(const [key,value] of Object.entries(presets.minimal))if(settings[key]!==value)throw Error(key+" value "+JSON.stringify(settings[key]))
  info.preset='minimal'
  info.dynamic=(await w.evaluate(async()=>await chrome.declarativeNetRequest.getDynamicRules())).length
 }
 data.chromium=ctx.browser().version()
 const p=await ctx.newPage()
 const samples=[]
 if(!primed)for(const kind of ['story','clean']){
  for(let i=-1;i<5;i++){
   const tab=await ctx.newPage()
   const c=await ctx.newCDPSession(tab)
   await c.send('Performance.enable',{timeDomain:'threadTicks'})
   await tab.goto(origin+'/'+kind+'?n='+i)
   const task=(await c.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value*1000
   const load=await tab.evaluate(()=>performance.getEntriesByType('navigation')[0].loadEventEnd)
   if(!(task>0&&load>0))throw Error('Missing timing data')
   if(i>=0)samples.push({kind,load:+load.toFixed(2),task:+task.toFixed(3)})
   await tab.close()
  }
 }
 const memory=primed?undefined:await heap(ctx,w)
 const result=await checks(ctx,p)
 const finalSets=w?await w.evaluate(async()=>[ (await chrome.declarativeNetRequest.getEnabledRulesets()).length,(await chrome.declarativeNetRequest.getDynamicRules()).length ]):[]
 const counts=Object.values(result).map(a=>a.filter(Boolean).length)
 console.log(id,counts.join('/'),samples[0],memory)
 data.runs.push({round,id,online,finalSets,...info,...pkg(id),startup,memory,samples,result})
 fs.writeFileSync(process.env.SMOKE?'output/lab/smoke.json':minimal?(primed?'benchmarks/minimal-primed.json':'benchmarks/minimal.json'):primed?'benchmarks/primed.json':'benchmarks/local.json',JSON.stringify(data,null,2))
 }finally{
  await ctx.close()
  if(profile && profile.startsWith(join(os.tmpdir(),'vg-setup-')))fs.rmSync(profile,{recursive:true,force:true,maxRetries:4})
 }
 }
}
}finally{server.closeAllConnections();server.close()}
