import fs from 'node:fs'
import assert from 'node:assert/strict'

export const root='benchmarks/recheck/'
const read=name=>JSON.parse(fs.readFileSync(root+name+'.json'))
export const reference=read('reference')
export const ids=['vg-standard','ubol','ghostery','adguard','ddg','baseline','vg-minimal','vg-strict']
export const fields=['adsBlocked','trackersBlocked','threatsBlocked','pathsBlocked','cosmeticsHidden','privacyScore','stealthPassed']
export const denominators=[50,50,20,15,20,12,5]
const factors=[25,25,12,10,12,10,6]
export const mean=a=>a.reduce((s,n)=>s+n,0)/a.length
const sd=a=>Math.sqrt(mean(a.map(n=>(n-mean(a))**2)))
const median=a=>[...a].sort((a,b)=>a-b).slice(4,6).reduce((a,b)=>a+b)/2
const {env,results}=read('runs')
export {env,results}
const round=(n,p=1)=>Number(n.toFixed(p))
const size=n=>round(n/1048576,2)
const blocks=xs=>xs.filter(value=>value!=='received').length
const positive=xs=>xs.filter(value=>value==='net::ERR_BLOCKED_BY_CLIENT').length

export function validate(r){
 const {details:d,network:n}=r
 assert.equal(n.length,140)
 const takes=[n.slice(0,50),n.slice(50,100),n.slice(100,120),n.slice(120,135),n.slice(135)]
 // Independently compare fetch outcomes to server reception, preserving discrepancies.
 const delta=takes.map((set,i)=>blocks(set)-r[i===4?'legitBlocked':fields[i]])
 const ps=Number(d.gpcHeader)+Number(d.gpcNav)+d.strippedParams+Number(d.refererStripped)+Number(d.beaconBlocked)+Number(d.chStripped&&(d.gpcHeader||d.strippedParams>0))
 assert.equal(ps,r.privacyScore)
 assert.equal(d.stealthScore+Number(d.popupBlocked)+Number(d.interstitialHidden),r.stealthPassed)
 assert.equal(r.integrityPct,5*(5-r.legitBlocked+r.legitImgsOk+(r.parasOk===50?5:0)))
 const rates=fields.map((f,i)=>{
  assert.ok(Number.isInteger(r[f])&&r[f]>=0&&r[f]<=denominators[i])
  return round(100*r[f]/denominators[i])
 })
 const index=round(rates.reduce((v,p,i)=>v+p*(factors[i]/100),0))
 assert.equal(index,r.overallPct)
 if(r.id==='baseline'){
  assert.equal(index,0)
  assert.equal(r.integrityPct,100)
  assert.equal(blocks(n),0)
 }else{
  const a=reference.artifacts[r.id.startsWith('vg-')?'velt':({ubol:'ubol-mv3',adguard:'adguard-mv3',ddg:'ddg-privacy'})[r.id]||r.id]
  assert.equal(r.metadata.version,a.version)
  assert.equal(r.sha256,a.sha256)
  if(r.timings){
   assert.equal(a.files,r.fileCount)
   assert.equal(size(a.bytes),r.unpackedMiB)
   assert.equal(size(a.archiveBytes),r.zipMiB)
   assert.ok(r.workerHeapMiB>0&&r.startupMs>0)
  }
 }
 if(r.timings){
  assert.equal(r.timings.length,10)
  const loads=r.timings.map(t=>t.elapsed)
  const tasks=r.timings.map(t=>Math.max(0,1000*(t.taskAfter-t.taskBefore)))
  assert.ok(r.timings.every(t=>t.elapsed>t.beforeWait&&t.beforeWait>0&&t.heapAfter>0))
  assert.equal(r.medianLoadMs,round(median(loads)))
  assert.equal(r.loadStdMs,round(sd(loads)))
  assert.equal(r.avgCpuMs,round(mean(tasks),2))
  assert.equal(r.medianCpuMs,round(median(tasks),2))
  assert.equal(r.cpuStdMs,round(sd(tasks),2))
  assert.equal(r.avgPageHeapMiB,size(mean(r.timings.map(t=>t.heapAfter))))
 }
 return {delta,positive:positive(n.slice(0,135)),absent:blocks(n.slice(0,135))}
}

export function aggregate(rows,id){
 const a=rows.filter(r=>r.id===id)
 assert.deepEqual(a.map(r=>r.round),Array.from({length:10},(_,i)=>i+1))
 const checks=a.map(validate)
 const scores=a.map(r=>r.overallPct)
 const counts=fields.map(f=>mean(a.map(r=>r[f])))
 const times=a.flatMap(r=>r.timings||[])
 const avg=f=>mean(a.map(r=>r[f]))
 const loads=times.map(t=>t.elapsed)
 const normal=times.map(t=>t.beforeWait)
 const tasks=times.map(t=>Math.max(0,1000*(t.taskAfter-t.taskBefore)))
 const summary={
  id,name:a[0].name,version:a[0].metadata.version,counts,
  score:mean(scores),spread:sd(scores),lo:Math.min(...scores),hi:Math.max(...scores),
  integrity:avg('integrityPct'),equal:100*counts.reduce((s,x)=>s+x,0)/172,
  verified:mean(checks.map(c=>c.positive)),absent:mean(checks.map(c=>c.absent)),
  discrepancies:checks.reduce((n,c)=>n+c.delta.reduce((x,k)=>x+Math.abs(k),0),0),
  otherFailures:a.flatMap(r=>r.network.slice(0,135)).filter(s=>!['received','net::ERR_BLOCKED_BY_CLIENT','no request'].includes(s)).length,
  missingHeader:a.filter(r=>!r.details.thirdReceived).length,
  hints:a.filter(r=>r.details.chStripped).length,
  networkZero:a.filter(r=>r.adsBlocked+r.trackersBlocked+r.threatsBlocked+r.pathsBlocked===0).length,
  // Strict evidence-only diagnostic: client-blocked requests + cosmetics + 11 independent privacy tests + two interruptions.
  // Excludes three JS property checks and the conditional high-entropy header point.
  sensitivity:100*mean(a.map((r,i)=>{
   const d=r.details
   return checks[i].positive+r.cosmeticsHidden+Number(d.gpcHeader)+Number(d.gpcNav)+d.strippedParams+
     Number(d.thirdReceived&&d.refererStripped)+Number(d.beaconBlocked)+Number(d.popupBlocked)+Number(d.interstitialHidden)
  }))/168
 }
 if(times.length)Object.assign(summary,{
  load:mean(loads),loadSD:sd(loads),toLoad:mean(normal),toLoadSD:sd(normal),
  legacy:mean(tasks),resets:times.filter(t=>t.taskAfter<t.taskBefore).length,
  page:mean(times.map(t=>t.heapAfter))/1048576,heap:avg('workerHeapMiB'),startup:avg('startupMs'),
  disk:avg('unpackedMiB'),zip:avg('zipMiB'),files:a[0].fileCount
 })
 return summary
}
export function collect(){
 assert.equal(results.length,80)
 return ids.map(id=>({...aggregate(results,id),settled:aggregate(read('settled-'+id),id)}))
}
if(process.argv.includes('--audit')){
 for(const r of results)validate(r)
 console.log('Checked',results.length,'original runs')
}
