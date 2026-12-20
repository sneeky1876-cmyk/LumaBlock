import fs from 'node:fs'
import assert from 'node:assert/strict'
import {ids,names} from './common.mjs'
import {groups,weights} from './cases.mjs'
const read=name=>JSON.parse(fs.readFileSync('benchmarks/'+name+'.json'))
const write=(file,data)=>fs.writeFileSync('benchmarks/'+file,data)
const primed=read('primed')
const local=read('local'),live=[...read('live'),...read('extra')]
const keys=Object.keys(groups)
const captions=['Display and video ad requests','Analytics and session replay','Historical miner requests','First-party script paths','Ad slots and cookie banners','Privacy signals and tracking','Pop-ups and overlays','Browsing integrity']
const avg=a=>a.reduce((s,n)=>s+n,0)/a.length
const fixed=n=>n.toFixed(1)
const mib=n=>n/1048576
const pct=n=>fixed(n)+'%'
const sum=a=>a.reduce((n,x)=>n+x,0)
const sites=[...new Set(live.map(r=>r.site))].sort()
const usable=r=>!r.error&&r.status===200&&!r.challenge&&r.characters>=500&&r.dcl>0
assert.equal(sites.length,24)
assert.equal(live.length,336)
const matched=sites.filter(site=>live.filter(r=>r.site===site).every(usable))
assert.ok(matched.length)
const metrics={}
for(const id of ids){
 const runs=local.runs.filter(r=>r.id===id)
 assert.deepEqual(runs.map(r=>r.round),[1,2])
 for(const site of sites)for(const round of [1,2]){
  const rows=live.filter(r=>r.site===site&&r.id===id&&r.round===round)
  assert.equal(rows.length,1)
  assert.equal(rows[0].version,runs[0].version)
 }
 const online=primed.runs.filter(r=>r.id===id)
 assert.deepEqual(online.map(r=>r.round),[1,2])
 for(const r of online)assert.equal(r.sha256,runs[0].sha256)
 const countChecks=profiles=>keys.map(k=>avg(profiles.map(r=>{
  assert.equal(r.result[k].length,groups[k].length)
  return r.result[k].filter(Boolean).length
 })))
 const counts=countChecks(online),offline=countChecks(runs)
 const index=hits=>sum(weights.map((w,i)=>w*hits[i]/groups[keys[i]].length))
 const score=index(counts),cold=index(offline)
 if(id==='bare')assert.deepEqual(offline,[0,0,0,0,0,0,0,20])
 const rows=live.filter(r=>r.id===id&&matched.includes(r.site))
 const samples=runs.flatMap(r=>r.samples)
 const timings={}
 for(const kind of ['story','clean'])for(const field of ['task','load']){
  const a=samples.filter(s=>s.kind===kind).map(s=>s[field])
  assert.equal(a.length,10)
  assert.ok(a.every(n=>n>0))
  const mean=avg(a)
  timings[kind+field]=mean
  timings[kind+field+'SD']=Math.sqrt(sum(a.map(n=>(n-mean)**2))/9)
 }
 const first=runs[0]
 if(id!=='bare')assert.equal(first.sha256,runs[1].sha256)
 metrics[id]={counts,score,cold,offline,...timings,start:avg(runs.map(r=>r.startup)),heap:mib(avg(runs.map(r=>r.memory))),zip:mib(first.zip),disk:mib(first.disk),archive:mib(first.archive),version:first.version,blocked:avg(rows.map(r=>r.blocked)),bytes:mib(avg(rows.map(r=>r.bytes))),requests:avg(rows.map(r=>r.requests)),good:live.filter(r=>r.id===id&&usable(r)).length}
}
assert.deepEqual(metrics.bare.counts,[0,0,0,0,0,0,0,20])
const order=['velt','lite','adguard','ghostery','ddg','abp','bare']
const x=id=>metrics[id]
const labels={...names,lite:'uBO Lite',bare:'Control'}
const environment=(local.system||local.os)+'   /   '+local.cpu.trim()+' ('+local.threads+' threads)   /   '+fixed(local.ram/1073741824)+' GiB RAM'
const sub='Chromium '+local.chromium+'    /    Node '+local.node+'    /    '+local.time.slice(0,10)+' UTC'
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
const white='#f0f5fa',dim='#a1adc0',mint='#64dfbd',blue='#89afff'
const box=(x,y,w,h,fill='#151a23',r=9)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>'
const text=(x,y,s,size=15,color=white,bold=400,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+bold+'" text-anchor="'+anchor+'">'+escape(s)+'</text>'
function graphic(title,kicker,height,body){
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="'+height+'" viewBox="0 0 1240 '+height+'" font-family="Segoe UI, Arial, sans-serif"><title>'+escape(title)+'</title>'+box(0,0,1240,height,'#0c1017',14)+text(32,38,kicker,14,blue,700)+text(32,84,title,32,white,700)+body+'</svg>\n'
}
let matrix=text(32,117,environment,16,dim)+text(32,145,sub,16,dim)
matrix+=box(28,173,1184,55)
matrix+=text(46,207,'Online setup',17,white,600)
order.forEach((id,i)=>matrix+=text(388+125*i,207,labels[id],16,id==='velt'?mint:white,600,'middle'))
for(let i=-1;i<keys.length;i++){
 const y=241+(i+1)*66
 matrix+=text(42,y+24,i<0?'Weighted protection':captions[i],17,white,600)+text(42,y+46,i<0?'172 checks across seven groups':groups[keys[i]].length+' checks · '+(i===7?'reported separately':weights[i]+'% weight'),14,dim)
 order.forEach((id,j)=>{
  const m=x(id),cx=388+125*j
  const n=i<0?m.score:m.counts[i],ratio=i<0?n/100:n/groups[keys[i]].length
  matrix+=box(cx-59,y,118,57,i<0?'#202e45':'#161e28',6)
  matrix+=text(cx,y+31,i<0?pct(n):+fixed(n)+' / '+groups[keys[i]].length,18,id==='velt'?mint:white,600,'middle')
  matrix+=box(cx-45,y+43,90,4,'#303a48',2)+box(cx-45,y+43,90*ratio,4,id==='velt'?mint:blue,2)
 })
}
matrix+=text(36,866,'Mean of two initialized profiles. Half points indicate inconsistent results. Higher is better. Control = Chromium without an extension.',16,dim)
write('matrix.svg',graphic('Protection and browsing integrity','VELTGUARD   /   MANIFEST V3      •      192 CHECKS PER PROFILE      •      2 PASSES',898,matrix))
function plots(file,title,kicker,panels,foot){
 let body=''
 panels.forEach(([label,key,unit],i)=>{
  const ox=30+i%2*596,oy=119+Math.floor(i/2)*324
  body+=box(ox,oy,582,310)+text(ox+20,oy+35,label,19,white,600)
  const max=Math.max(...order.map(id=>x(id)[key]||0))
  order.forEach((id,j)=>{
   const n=x(id)[key],h=oy+69+j*34
   const missing=id==='bare'&&['heap','zip','disk'].includes(key)
   body+=text(ox+20,h,labels[id],16,id==='velt'?mint:white)
   if(!missing)body+=box(ox+150,h-12,292*n/max,13,id==='velt'?mint:id==='bare'?'#8995a8':blue,3)
   body+=text(ox+560,h,missing?'—':(n<10?n.toFixed(2):fixed(n))+unit,16,white,600,'end')
  })
 })
 write(file,graphic(title,kicker,812,body+text(32,788,foot,15,dim)))
}
plots('timings.svg','Page load and main-thread CPU','LOCAL HTTPS    /    10 LOADS PER SCENARIO    /    LOWER IS BETTER',[
 ['Publisher · load','storyload',' ms'],['Publisher · CPU','storytask',' ms'],['Clean page · load','cleanload',' ms'],['Clean page · CPU','cleantask',' ms']
],'Each page requests 32 scripts. Load ends at the load event. CPU is renderer TaskDuration in thread time. Worker CPU is excluded.')
plots('footprint.svg','Startup and footprint','TWO FRESH PROFILES    /    LOWER IS BETTER',[
 ['Browser launch to worker discovery','start',' ms'],['Worker JS heap after GC','heap',' MiB'],['Repacked ZIP','zip',' MiB'],['Extracted files','disk',' MiB']
],'Control shows browser launch alone. Heap excludes browser processes and native filtering memory. ZIP uses the same compressor for all products.')
plots('field.svg','Public websites · matched sample','LIVE    /    '+matched.length+' OF 24 SITES ELIGIBLE    /    TWO VISITS EACH',[
 ['Requests attempted per visit','requests',''],['Client-blocked failures per visit','blocked',''],['Completed transfers per visit','bytes',' MiB'],['Usable visits across all sites','good',' / 48']
],'Descriptive only. Request failures exclude silent redirects and cosmetic hiding. Page content, consent walls, auctions and network conditions vary.')
console.table(order.map(id=>({id,score:pct(x(id).score),counts:x(id).counts.join('/'),load:fixed(x(id).storyload),cpu:fixed(x(id).storytask),heap:fixed(x(id).heap),live:fixed(x(id).blocked)})))
console.log(matched)
function table(header,rows){
 return [header,header.map((_,i)=>i?'---:':'---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n')
}
const misses=keys.slice(0,-1).map((k,i)=>[captions[i],groups[k].filter((_,j)=>primed.runs.filter(r=>r.id==='velt').every(r=>!r.result[k][j])).map(n=>'\x60'+n+'\x60').join(', ')||'—'])
const docs=['# VeltGuard performance and protection benchmarks',
 'Chromium Manifest V3 · '+local.time.slice(0,10)+' · Default settings · '+live.length+' live visits · '+local.runs.length*10+' measured local page loads',
 '**Scope.** This project-maintained test covers six products plus a control. Each profile gets 172 protection and 20 integrity checks. The index is specific to these fixtures. It cannot establish the fraction of ads blocked on the web or prove interruption-free streaming.',
 environment+' · '+sub,
 '[Download the interactive HTML report](https://github.com/sneeky1876-cmyk/LumaBlock/releases/download/v'+x('velt').version+'/VeltGuard-benchmarks.html) · [Method and reproduction](METHOD.md) · [Probe definitions](cases.mjs) · [Every result](checks.csv) · [Live data A](live.json) · [Live data B](extra.json)',
 '## Protection after online initialization',
 '![Protection by group and product](matrix.svg)',
 table(['Product','Version','Weighted','Hits / 172','Integrity / 20','Offline index'],[...order].sort((a,b)=>x(b).score-x(a).score).map(id=>[names[id],x(id).version||'—',pct(x(id).score),sum(x(id).counts.slice(0,7)),x(id).counts[7],pct(x(id).cold)])),
 'The main test restarts profiles after an online setup window. The offline column uses a fresh install with no list downloads. Differences in downloaded rules, setup time, restart behavior and list defaults can all change the outcome. These are measurements of the tested configurations only.',
 '### Where VeltGuard fell short',
 'These checks missed on both initialized passes. A broad rule for every first-party analytics filename or cookie dialog risks breaking legitimate pages. The live sample does not establish that blocking each one would help.',
 table(['Group','Repeated misses'],misses),
 '## Local performance with bundled rules',
 '![Load and renderer CPU plots](timings.svg)',
 'Mean ± sample standard deviation in milliseconds. Each scenario includes ten measured loads across two profiles. CPU measures renderer thread time. The clean page provides a better view of overhead when little is blocked.',
 table(['Product','Publisher load','Publisher CPU','Clean load','Clean CPU'],order.map(id=>[labels[id],...['storyload','storytask','cleanload','cleantask'].map(k=>fixed(x(id)[k])+' ± '+fixed(x(id)[k+'SD']))])),
 '![Heap, startup and package charts](footprint.svg)',
 table(['Product','Launch ms','JS heap MiB','Original MiB','Repacked MiB','Files MiB'],order.map(id=>[labels[id],fixed(x(id).start),...['heap','archive','zip','disk'].map(k=>id==='bare'?'—':x(id)[k].toFixed(2))])),
 'Worker discovery is earlier than full rule readiness. Heap is a post-GC snapshot of worker JavaScript only. Original sizes use a VeltGuard store ZIP and competitor CRX files. Repacked sizes use identical ZIP tooling.',
 '## Public websites',
 '![Descriptive website plots](field.svg)',
 'Matched sites ('+matched.length+'/24) · '+matched.join(', ')+'. All products and the control had to return usable pages in both rounds. Every other site is excluded from the plots, even when only one visit failed. Counts reflect attempts and client-blocked failures, including retries. They cannot establish how many ads a visitor saw.',
 table(['Product','Usable / 48','Attempts / visit','Client blocks / visit','MiB / visit'],order.map(id=>[labels[id],x(id).good,fixed(x(id).requests),fixed(x(id).blocked),x(id).bytes.toFixed(2)])),
 'VeltGuard missed the completion window on '+live.filter(r=>r.id==='velt'&&!usable(r)&&live.some(b=>b.id==='bare'&&b.site===r.site&&b.round===r.round&&usable(b))).length+' visits where the control passed. These visits deserve follow-up. The measurement alone does not establish a site breakage caused by the extension.',
 '### Paired results against the control',
 'This wider comparison matches each visit to a usable control on the same site and round. It retains visits that would be discarded because another product failed. Populations differ, so use these rows only to compare each product to its own control. Negative transfer change means fewer completed bytes.',
 table(['Product','Pairs','Sites','Control MiB / visit','Product MiB / visit','Transfer change'],order.slice(0,-1).map(id=>{
  const pairs=live.filter(r=>r.id===id&&usable(r)).map(r=>[r,live.find(c=>c.id==='bare'&&c.site===r.site&&c.round===r.round)]).filter(([,c])=>usable(c))
  const a=avg(pairs.map(([r])=>r.bytes)),b=avg(pairs.map(([,c])=>c.bytes))
  return [labels[id],pairs.length,new Set(pairs.map(([r])=>r.site)).size,mib(b).toFixed(2),mib(a).toFixed(2),pct(100*(a/b-1))]
 })),
 '### Every site and exclusion',
 'Cells show client-blocked failures on visit 1 / visit 2. A letter means excluded. H indicates an HTTP status other than 200, E a measurement error, C a challenge title, T fewer than 500 visible characters and D no recorded DOMContentLoaded. A check indicates a fully matched site.',
 table(['Site',...order.map(id=>labels[id])],sites.map(site=>[(matched.includes(site)?'✓ ':'')+site,...order.map(id=>live.filter(r=>r.id===id&&r.site===site).map(r=>usable(r)?r.blocked:r.error?'E':r.status!==200?'H'+r.status:r.challenge?'C':r.characters<500?'T':'D').join(' / '))])),
 '## Startup sensitivity and source data',
 'Enabled static sets + dynamic rule counts at the end of each run, shown for both passes. A single rule may contain hundreds of thousands of domains. Counts cannot be compared as blocking strength.',
 table(['Product','Online setup','After restart','Offline install'],order.slice(0,-1).map(id=>[labels[id],...[ [primed,'online'],[primed,'finalSets'],[local,'finalSets'] ].map(([data,key])=>data.runs.filter(r=>r.id===id).map(r=>r[key].join('+')).join(' / '))])),
 '[First launch and timing data](local.json) · [Initialized profiles](primed.json) · [Weights and exclusions](METHOD.md) · [Official package IDs](download.mjs)',
 'The local network set uses inert scripts and historical hostnames. No CNAME resolution, real malware, checkout, login, streaming ad break, sponsor skipping or cookie consent outcome is certified by this report. Test your own sites before changing blockers.']
write('README.md',docs.join('\n\n')+'\n')
const lines=[['setup','pass','category','probe',...order.map(id=>names[id])]]
for(const data of [primed,local])for(const round of [1,2])for(const [k,list] of Object.entries(groups)){
 list.forEach((name,i)=>lines.push([data===primed?'initialized':'offline',round,k,name,...order.map(id=>+data.runs.find(r=>r.round===round&&r.id===id).result[k][i])]))
}
write('checks.csv',lines.map(row=>row.join(',')).join('\n')+'\n')

import {dashboard} from './dashboard.mjs'
dashboard({lines,metrics,order,labels,matched,sites,live,usable})
