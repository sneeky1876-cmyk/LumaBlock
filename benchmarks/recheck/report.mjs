import fs from 'node:fs'
import {collect,denominators,env,fields,mean,reference,results,root} from './analysis.mjs'
const all=collect()
const main=all.slice(0,5)
const [vg,lite,ghost,adg,ddg,control,minimal]=all
const fmt=(n,d=1)=>n.toFixed(d)
const pct=n=>fmt(n)+'%'
const num=n=>Number(fmt(n))
const write=(name,data)=>fs.writeFileSync(root+name,data)
const range=m=>pct(m.lo)+(m.hi===m.lo?'':' – '+pct(m.hi))
const table=(heads,rows)=>[heads,heads.map((_,i)=>i?'---:':'---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n')
const asHTML=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const sensitivity=['Profile','Original record','Fresh mean','Fresh range','After setup','After setup range','Zero network¹']
const comparisons=all.map(m=>[m.name,pct(reference.original[m.id].saved.overallPct),pct(m.score),range(m),pct(m.settled.score),range(m.settled),m.networkZero+'/10'])
const timings=['Profile','Elapsed ms','To load ms','Page heap MiB','Worker heap MiB','Discovery ms','Negative deltas']
const measures=all.map(m=>[m.name,fmt(m.load)+' ± '+fmt(m.loadSD),fmt(m.toLoad)+' ± '+fmt(m.toLoadSD),fmt(m.page,2),m.heap?fmt(m.heap,2):'—',m.startup?fmt(m.startup):'—',m.resets+'/100'])
const network=['Profile','Fresh failures²','Client blocks','Other errors³','Settled client blocks','Equal weight','Diagnostic⁴']
const comparisons2=all.map(m=>[m.name,fmt(m.absent),fmt(m.verified),m.otherFailures,fmt(m.settled.verified),pct(m.equal),pct(m.sensitivity)])
const labels=[
 ['Display & Video Ad Networks','50 cross-site fetches to /ad.js'],
 ['Trackers & Session Replay','50 cross-site fetches to /analytics.js'],
 ['Cryptominers & Threat Hosts','20 historical domains · inert responses'],
 ['Ad & Collector Paths','9 first-party and 6 third-party paths'],
 ['Cosmetic Ads & Cookie Banners','12 ad slots and 8 consent banners'],
 ['Privacy & Header Hardening','12 original checks · see caveats'],
 ['Pop-ups, Interstitials & Stealth','2 interruptions and 3 JS markers']
]
const previous=JSON.parse(fs.readFileSync('benchmarks/primed.json')).runs.filter(r=>r.id==='velt')
const prevKeys=['ads','trackers','miners','paths','cosmetics','privacy','interruptions']
const changes=prevKeys.map((k,i)=>{
 const n=mean(previous.map(r=>r.result[k].filter(Boolean).length))
 const weight=[25,25,12,10,12,10,6][i]
 const gap=weight*(vg.counts[i]-n)/denominators[i]
 return [labels[i][0],n+'/'+denominators[i],num(vg.counts[i])+'/'+denominators[i],fmt(gap,2)+' pp']
})
const changeLabels=['VeltGuard Standard','HTTPS suite','Original sheet rerun','Index difference']
const previousScore=prevKeys.reduce((n,k,i)=>n+[25,25,12,10,12,10,6][i]*mean(previous.map(r=>mean(r.result[k].map(Number)))),0)
const gapNote='The two suites test different requests and page elements. The path category alone accounts for '+changes[3][3]+' of the '+fmt(vg.score-previousScore,2)+' percentage points between '+fmt(previousScore,2)+'% and '+fmt(vg.score,2)+'%. Both measure version 0.31.4.'

const columns=[
 ['Composite Protection Index','172 weighted probes · 20 integrity checks',m=>[m.score,pct(m.score),'±'+fmt(m.spread)+' pp across runs']],
 ...labels.map(([label,sub],i)=>[label,sub,m=>{
  const n=m.counts[i],total=denominators[i]
  return [n,pct(100*n/total),num(n)+'/'+total+' '+(i<4?'blocked':i===4?'hidden':'passed')]
 }]),
 ['Browsing Integrity','20 synthetic integrity points',m=>[m.integrity,pct(m.integrity),num(m.integrity/5)+'/20 passed']],
 ['Page Load Time','100 loads · includes 250 ms wait',m=>[null,fmt(m.load)+' ms',fmt(m.toLoad)+' ms before wait']],
 ['Legacy Task Delta','Unreliable across navigations',m=>[null,fmt(m.legacy,2)+' ms',m.resets+'/100 clipped']],
 ['Background Memory & Startup','Post-GC JS heap · worker discovery',m=>[-m.heap,fmt(m.heap,2)+' MiB',fmt(m.startup)+' ms discovery']],
 ['Package & Disk Footprint','Archive size · unpacked build',m=>[-m.zip,fmt(m.zip,2)+' MiB',fmt(m.disk,2)+' MiB · '+m.files+' files']]
]
const matrix=columns.map(([label,sub,extract])=>{
 const row=main.map(extract)
 const max=Math.max(...row.map(a=>a[0]))
 return '<tr><td>'+label+'<small>'+sub+'</small></td>'+row.map(([n,value,detail],i)=>'<td class="'+(n===max?(i?'win-other':'win-vg'):'')+'">'+value+'<small>'+detail+'</small></td>').join('')+'</tr>'
}).join('')
const point=(m,id,name)=>({
 id,name,swRam:m.heap,overall:m.score,ads:[num(m.counts[0]),50],trackers:[num(m.counts[1]),50],
 threats:[num(m.counts[2]),20],cosmetics:[num(m.counts[4]),20],privacy:[num(m.counts[5]),12],
 avgCpu:fmt(m.legacy,2),load:fmt(m.load),zip:fmt(m.zip,2),startup:fmt(m.startup)
})
const series=[
 {label:'VeltGuard (Minimal → Standard)',shape:'star',color:'#60a5fa',points:[point(minimal,'minimal','VeltGuard Minimal'),point(vg,'velt','VeltGuard Standard')]},
 {label:lite.name,shape:'square',color:'#94a3b8',points:[point(lite,'lite',lite.name)]},
 {label:ghost.name,shape:'cross',color:'#a78bfa',points:[point(ghost,'ghostery',ghost.name)]},
 {label:adg.name,shape:'triangle',color:'#f59e0b',points:[point(adg,'adguard',adg.name)]},
 {label:ddg.name,shape:'diamond',color:'#fb7185',points:[point(ddg,'ddg',ddg.name)]}
]
const resets=all.reduce((total,m)=>total+m.resets,0)
const discrepancies=all.reduce((total,m)=>total+m.discrepancies+m.settled.discrepancies,0)
const caveats=[
 '¹ Fresh profiles with zero hits on all 135 original network probes. The control is expected to score zero. The settled arm repeats the same protection checks ten times in one profile per configuration after another 20 seconds. Results describe those sessions, with no guarantee that every list finished loading.',
 '² Mean failures or extension redirects out of 135, checked against loopback server non-arrival. Client blocks count only ERR_BLOCKED_BY_CLIENT. The server and fetch counts differ by '+discrepancies+' in absolute group totals across both arms.',
 '³ Other request errors across 1,350 fresh network attempts per configuration. An SSL error against the HTTP fixture is ambiguous. It can reflect HTTPS upgrading. Non-arrival without a logged failure may be a redirect.',
 '⁴ Diagnostic percentage gives one point per positive client block, cosmetic success, independently observable privacy outcome and interruption stopped (168 possible). It excludes the conditional client-hints point and the three JS globals. This deliberately conservative sensitivity check can miss replacements and is not an unbiased ranking.',
 'The original runner labels 192 checks, comprising 172 scored probes and 20 separate integrity points. Nine first-party URLs test path patterns. There is no CNAME lookup. All five integrity paragraph points are awarded together if 50 paragraphs remain displayed.',
 'The original HTML shows 278.5 ms load and 0.72 ms CPU for VeltGuard. The accompanying saved file records a 277.3 ms median and a 0.29 ms mean task delta from 20 loads. Those artifacts differ. New elapsed times use arithmetic means of 100 loads per configuration. The 250 ms pause is included to match the sheet. The separate before-wait timer ends at Playwright load.',
 'The old CPU calculation subtracts separate document counters and replaces negative values with zero. '+resets+' of 800 deltas were negative. The legacy row is for reproduction only. No CPU winner is assigned.',
 'In the control, the two selected client hints were absent on '+control.hints+'/10 passes. The formula credits their absence only when GPC or parameter stripping also triggers. This conflates distinct checks. Three stealth points test specific JavaScript properties, not real anti-blocker outcomes.',
 'The host list overlaps the implementation. 53 of the first 120 hosts appear literally in the VeltGuard core source. All nine collector paths correspond to explicit URL rules. Repeating these same examples reduces timing noise but cannot remove selection bias.',
 'All requests to listed test hosts were mapped to a local server. No conclusion about real ad exposure, page reliability, malicious content prevention or streaming playback follows from these percentages.'
]
const title='VeltGuard · Original sheet recheck'
const warning='The original start window understates two products. After setup, Ghostery scored '+pct(ghost.settled.score)+' vs '+pct(ghost.score)+' fresh and DuckDuckGo scored '+pct(ddg.settled.score)+' vs '+pct(ddg.score)+' fresh.'
const summary='Ten fresh profiles per configuration. The original weights and fixtures are preserved. '+warning+' The scores measure these fixtures only.'
const assets='https://github.com/sneeky1876-cmyk/LumaBlock/releases/download/v0.31.5/'
const frontier=fs.readFileSync('benchmarks/frontier.js','utf8').replace('CPU avg / Load','Legacy Δ / Load').replace('ghostery:[0,-16','ghostery:[0,-20').replace('ddg:[0,24','ddg:[-14,4').replace("ddg:[-14,4,'middle']","ddg:[-14,4,'end']")
const css=fs.readFileSync('benchmarks/dashboard.css','utf8')
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/VeltGuard-sheet-recheck.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><style>${css}
section p{margin-top:5px}.compact td{font:12px/1.5 ui-monospace,Consolas,monospace;white-space:nowrap}.compact td:first-child{font-family:inherit}.warning{color:#f8bf77}#matrix td{overflow-wrap:anywhere}
</style><header>
<div class="kicker">Original fixtures &nbsp; • &nbsp; 80 fresh profiles &nbsp; • &nbsp; 800 measured loads</div>
<h1>VeltGuard benchmark recheck</h1><p class="intro">${summary}</p>
<div class="tags"><span>VeltGuard Standard: ${pct(vg.score)}</span><span>Control: ${pct(control.score)}</span><span>Before wait: ${fmt(vg.toLoad)} ms</span><span>Worker heap: ${fmt(vg.heap,2)} MiB</span></div>
<div class="meta"><div>Operating system<strong>${env.os}</strong></div><div>Processor<strong>${env.cpu.replace(' 8-Core Processor','')}</strong></div><div>System memory<strong>${env.ramGiB} GiB</strong></div><div>Browser<strong>${env.browser}</strong></div><div>Harness<strong>Playwright · Node ${env.node}</strong></div></div></header>
<section id="comparison"><div class="row"><h2>Benchmark Matrix — Original Configurations</h2><div class="key"><span><i class="win-vg"></i> VeltGuard leading</span><span><i class="win-other"></i> Competitor leading</span></div></div>
<p class="warning">${warning} Task deltas are unreliable.</p>
<div class="scroll"><table id="matrix"><thead><tr><th>Benchmark</th>${main.map(m=>'<th>'+m.name+'</th>').join('')}</tr></thead><tbody>${matrix}</tbody></table></div></section>
<section id="plot"><h2>Protection Efficiency Frontier</h2><p>Fresh-profile score vs. worker JS heap. ${warning}</p>
<div class="panel"><div class="row"><div><h3>Composite Protection Score vs. Background Memory</h3><div id="plot-legend"></div></div><div class="exports"><button id="download-png">PNG</button><button id="download-svg">SVG</button></div></div>
<div class="plot"><svg id="pareto-svg" viewBox="0 0 860 440" role="img" aria-label="Score versus worker heap"></svg></div><div id="tooltip"></div></div></section>
<section class="compact"><h2>Startup sensitivity</h2><p>Fresh sessions use the original startup window. The separate settled test adds 20 seconds and reuses a profile.</p>${asHTML(sensitivity,comparisons)}</section>
<section class="compact"><h2>Why the scores differ</h2><p>${gapNote}</p>${asHTML(changeLabels,changes)}</section>
<section class="compact"><h2>Timing audit</h2><p>Means ± population standard deviation. Elapsed time includes the scripted delay.</p>${asHTML(timings,measures)}</section>
<section class="compact"><h2>Evidence and weighting</h2>${asHTML(network,comparisons2)}</section>
<div class="note"><h3>Interpretation and limitations</h3><ul>${caveats.map(t=>'<li>'+t+'</li>').join('')}</ul><p><a href="https://github.com/sneeky1876-cmyk/LumaBlock/tree/main/benchmarks/recheck">Methods and measurements</a></p></div>
<script>const SERIES=${JSON.stringify(series)}
${frontier}</script></html>`)
const headings=['round','profile','weighted_percent',...fields,'integrity_percent','mean_with_wait_ms','mean_to_load_ms','legacy_delta_ms','negative_deltas','worker_heap_mib','worker_discovery_ms']
const values=results.map(r=>[r.round,r.id,r.overallPct,...fields.map(f=>r[f]),r.integrityPct,fmt(mean(r.timings.map(t=>t.elapsed)),4),fmt(mean(r.timings.map(t=>t.beforeWait)),4),r.avgCpuMs,r.timings.filter(t=>t.taskAfter<t.taskBefore).length,r.workerHeapMiB,r.startupMs])
write('recheck.csv',[headings,...values].map(row=>row.join(',')).join('\n')+'\n')
write('README.md',[
 '# '+title,summary,
 '[Interactive matrix and plot]('+assets+'VeltGuard-sheet-recheck.html) · [Per-profile CSV](recheck.csv) · [Raw observations](runs.json) · [Reproduction](METHOD.md)',
 '## Startup sensitivity',table(sensitivity,comparisons),
 '![Comparison of original-sheet outcomes](matrix.png)',
 '![Memory and protection on startup](plot.png)',
 '## Why the scores differ',gapNote,table(changeLabels,changes),
 '## Timing audit','Mean ± population standard deviation, including the control. The original elapsed timer includes the 250 ms delay.',table(timings,measures),
 '## Evidence and weighting',table(network,comparisons2),
 '## Reading the numbers',...caveats,
 'See also the [separate HTTPS suite](../). Its fixtures, versions, request types, startup windows and timing definitions differ.'
].join('\n\n')+'\n')
console.table(comparisons)
console.table(measures)
console.table(comparisons2)
