import {launch,ids} from './common.mjs'
import fs from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const extra=process.argv.includes('--extra')
const sites=extra?['www.heise.de','www.tagesschau.de','www.zeit.de','arstechnica.com','techcrunch.com','www.wired.com','developer.mozilla.org','stackoverflow.com','www.python.org','www.ikea.com','www.bbcgoodfood.com','www.speedtest.net']:['www.bbc.com','www.theguardian.com','www.spiegel.de','www.theverge.com','www.tomshardware.com','www.espn.com','www.ebay.com','www.imdb.com','www.youtube.com','www.twitch.tv','en.wikipedia.org','github.com']
const rows=[]
for(let round=1;round<=2;round++){
 const queue=round===1?[...ids]:[...ids].reverse()
 async function visit(){
 while(queue.length){
 const id=queue.shift()
 const {ctx,info}=await launch(id)
 try{
 for(let i=0;i<sites.length;i+=3)await Promise.all(sites.slice(i,i+3).map(async site=>{
  const p=await ctx.newPage(), c=await ctx.newCDPSession(p)
  await c.send('Network.enable')
  await c.send('Network.setCacheDisabled',{cacheDisabled:true})
  const row={round,id,version:info.version,site,status:0,requests:0,blocked:0,bytes:0}
  p.on('request',r=>{if(r.url().startsWith('https://'))row.requests++})
  p.on('requestfailed',r=>{if(r.failure()?.errorText.includes('ERR_BLOCKED_BY_CLIENT'))row.blocked++})
  c.on('Network.loadingFinished',e=>row.bytes+=e.encodedDataLength)
  try{
   row.status=(await p.goto('https://'+site+'/',{waitUntil:'commit',timeout:12000})).status()
   await wait(5500)
   Object.assign(row,await p.evaluate(()=>({characters:document.body?.innerText.length||0,challenge:/just a moment|captcha|access denied|robot check|are you a human|security verification/i.test(document.title),dcl:Math.round(performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd||0)})))
  }catch{row.error=true}
  await p.close()
  rows.push(row)
 }))
 fs.writeFileSync(extra?'benchmarks/extra.json':'benchmarks/live.json',JSON.stringify(rows,null,2))
 console.log(round,id,rows.length)
 }finally{await ctx.close()}
 }
 }
 await Promise.all(Array.from({length:extra?3:1},visit))
}
