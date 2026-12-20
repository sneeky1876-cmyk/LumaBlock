import {chromium} from 'playwright'
import {resolve} from 'node:path'
const path=resolve(process.argv[2] || 'dist/LumaBlock')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',args:['--disable-extensions-except='+path,'--load-extension='+path]})
try {
 const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const page=await ctx.newPage()
 await page.goto(new URL('/ui/options.html',w.url()).href)
 await page.waitForSelector('#chart button')
 const c=await ctx.browser().newBrowserCDPSession()
 const {targetId}=(await c.send('Target.getTargets')).targetInfos.find(t=>t.url===w.url())
 const {sessionId}=await c.send('Target.attachToTarget',{targetId,flatten:false})
 let id=0
 async function run(method){
   const req=++id
   return new Promise((ok,fail)=>{
     function receive(e){
       if(e.sessionId!==sessionId)return
       const m=JSON.parse(e.message)
       if(m.id!==req)return
       c.off('Target.receivedMessageFromTarget',receive)
       if(m.error)fail(m.error)
       else ok(m.result)
     }
     c.on('Target.receivedMessageFromTarget',receive)
     c.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id:req,method})}).catch(fail)
   })
 }
 await w.evaluate(()=>{globalThis.reads=0;const api=chrome.declarativeNetRequest;const read=api.getDynamicRules.bind(api);api.getDynamicRules=(...args)=>{reads++;return read(...args)}})
 const elapsed=[]
 for(const enabled of [false,true]){
   await run('HeapProfiler.collectGarbage')
   const start=performance.now()
   const result=await page.evaluate(enabled=>chrome.runtime.sendMessage({type:'set',patch:{enabled}}),enabled)
   elapsed.push(Math.round(performance.now()-start))
   if(!result.ok)throw Error(result.error)
 }
 await run('HeapProfiler.collectGarbage')
 const heap=await run('Runtime.getHeapUsage')
 console.log(await w.evaluate(()=>chrome.runtime.getManifest().version),{workerHeapMiB:(heap.usedSize/1048576).toFixed(2),ruleReads:await w.evaluate(()=>reads),coldToggleMs:elapsed})
}finally{await ctx.close()}
