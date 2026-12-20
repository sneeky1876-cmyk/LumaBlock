import {chromium} from 'playwright'
import {resolve} from 'node:path'
import fs from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
export const names={bare:'No blocker',velt:'VeltGuard',lite:'uBlock Origin Lite',adguard:'AdGuard',ghostery:'Ghostery',ddg:'DuckDuckGo',abp:'Adblock Plus'}
export const ids=Object.keys(names)
export const dir=id=>id==='velt'?'dist/VeltGuard-store':'output/lab/'+id
export async function launch(id,port,profile=''){
 const path=resolve(dir(id))
 const args=['--disable-quic','--disable-background-networking']
 if(port)args.push('--no-proxy-server','--host-resolver-rules=MAP * 127.0.0.1:'+port)
 if(id!=='bare')args.push('--disable-extensions-except='+path,'--load-extension='+path)
 const start=performance.now()
 const ctx=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,ignoreHTTPSErrors:!!port,args,viewport:{width:1440,height:900},locale:'en-US'})
 try{
 const w=id==='bare'?null:ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:15000})
 const startup=Math.round(performance.now()-start)
 await wait(5500)
 const info=w?await w.evaluate(async()=>{
   const api=chrome.declarativeNetRequest
   return {version:chrome.runtime.getManifest().version,staticSets:(await api.getEnabledRulesets()).length,dynamic:(await api.getDynamicRules()).length}
 }):{}
 if(w && info.version!==JSON.parse(fs.readFileSync(path+'/manifest.json')).version)throw Error('Incorrect version')
 if(id==='velt'&&!info.dynamic)throw Error('Rules not initialized')
 for(const p of ctx.pages())if(p.url()!=='about:blank')await p.close()
 console.log(id,info)
 return {ctx,w,startup,info}
 }catch(e){await ctx.close();throw e}
}
