import fs from 'node:fs'

// Portable report. The generated file is published as a release asset.
export function dashboard({local,lines,metrics,order,labels,matched,sites,live,usable}){
 const headings=order.map(id=>'<th>'+labels[id]+'</th>').join('')
 const pretty=n=>n.toFixed(1)
 const cards=order.map(id=>{
  const m=metrics[id]
  return '<tr><td>'+labels[id]+'</td><td>'+(m.version||'—')+'</td><td>'+pretty(m.score)+'%</td><td>'+pretty(m.cold)+'%</td><td>'+pretty(m.storyload)+' ms</td><td>'+pretty(m.storytask)+' ms</td><td>'+m.good+'/48</td></tr>'
 }).join('')
 const siteRows=sites.map(site=>'<tr><td>'+(matched.includes(site)?'✓ ':'')+site+'</td>'+order.map(id=>'<td>'+live.filter(r=>r.site===site&&r.id===id).map(r=>usable(r)?r.blocked:'—').join(' / ')+'</td>').join('')+'</tr>').join('')
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;')
 const options=[...new Set(lines.slice(1).map(row=>row[2]))].map(k=>'<option>'+esc(k)+'</option>').join('')
const read=file=>fs.readFileSync('benchmarks/'+file,'utf8')
 const v=metrics.velt
 const title='VeltGuard v'+v.version
 const products=[
  ['velt',title,'star','#60a5fa'],
  ['lite','uBlock Origin Lite','square','#94a3b8'],
  ['ghostery','Ghostery','cross','#a78bfa'],
  ['adguard','AdGuard MV3','triangle','#f59e0b'],
  ['ddg','DuckDuckGo Privacy','diamond','#fb7185']
 ]
 const probes=[
  ['Display & Video Ad Networks','50 advertising requests',50,'blocked'],
  ['Trackers & Session Replay','50 analytics & telemetry requests',50,'blocked'],
  ['Cryptominers & Threat Hosts','20 historical miner URLs',20,'blocked'],
  ['First-Party Ad & Script Paths','15 first-party path probes',15,'blocked'],
  ['Cosmetic Ads & Cookie Banners','20 DOM ad & consent overlays',20,'hidden'],
  ['Privacy & Header Hardening','GPC, 6 tracking keys, headers, beacons',12,'passed'],
  ['Pop-ups & Interstitials','2 windows & 3 overlay checks',5,'passed'],
  ['Browsing Integrity','20 legitimate assets & content blocks',20,'passed']
 ]
 const pct=n=>n.toFixed(1)+'%'
 const rows=[
  ['Composite Protection Index','172 weighted checks · 20 integrity checks',m=>[m.score,pct(m.score),m.archive.toFixed(2)+' MiB package']],
  ...probes.map(([name,desc,total,verb],i)=>[name,desc,m=>{
    const n=m.counts[i]
    return [n,i===7&&n===total?'100%':pct(100*n/total),i===7?(total-n)+' false positives':n+'/'+total+' '+verb]
  }]),
  ['Page Load Time','32-script publisher page · 10 runs',m=>[-m.storyload,pretty(m.storyload)+' ms','±'+pretty(m.storyloadSD)+' ms std dev']],
  ['Main-Thread Task CPU','Average CDP TaskDuration · 10 runs',m=>[-m.storytask,m.storytask.toFixed(2)+' ms','±'+m.storytaskSD.toFixed(2)+' ms std dev']],
  ['Background Memory & Startup','Service worker JS heap & discovery',m=>[-m.heap,m.heap.toFixed(2)+' MiB',m.start+' ms to worker']],
  ['Package & Disk Footprint','Original archive & extracted files',m=>[-m.archive,m.archive.toFixed(2)+' MiB',m.disk.toFixed(2)+' MiB unpacked']]
 ]
 const matrix=rows.map(([name,desc,cell])=>{
  const cells=products.map(([id])=>cell(metrics[id]))
  const best=Math.max(...cells.map(c=>c[0]))
  return '<tr><td>'+esc(name)+'<small>'+esc(desc)+'</small></td>'+cells.map(([n,main,sub],i)=>
   '<td class="'+(n===best?(i?'win-other':'win-vg'):'')+'">'+main+'<small>'+sub+'</small></td>').join('')+'</tr>'
 }).join('')
 function point(id,name){
  const m=metrics[id],pair=i=>[m.counts[i],probes[i][2]]
  return {id,name,swRam:m.heap,overall:m.score,ads:pair(0),trackers:pair(1),threats:pair(2),cosmetics:pair(4),privacy:pair(5),
   avgCpu:m.storytask.toFixed(2),load:pretty(m.storyload),zip:m.archive.toFixed(2),startup:m.start}
 }
 const series=products.map(([id,label,shape,color],i)=>({id,label:i?label:title+' (Minimal → Standard)',shape,color,
   points:i?[point(id,label)]:[point('minimal','VeltGuard Minimal'),point(id,label)]}))
 fs.mkdirSync('dist',{recursive:true})
 fs.writeFileSync('dist/VeltGuard-benchmarks.html',`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>VeltGuard — Manifest V3 Benchmark Evaluation</title>
<style>${read('dashboard.css')}</style>
<header>
<div class="kicker">Manifest V3 Evaluation &nbsp; • &nbsp; 192 Automated Checks &nbsp; • &nbsp; 10 Measured Runs</div>
<h1>VeltGuard Performance &amp; Protection Benchmarks</h1>
<p class="intro">Controlled Chromium Manifest V3 evaluation comparing ${title} with leading content blockers under default settings across network filtering, cosmetic hiding, privacy hardening and runtime efficiency.</p>
<div class="tags"><span>Protection: ${pct(v.score)}</span><span>CPU: ${v.storytask.toFixed(2)} ms</span><span>Load: ${pretty(v.storyload)} ms</span><span>Package: ${v.archive.toFixed(2)} MiB</span></div>
<div class="meta"><div>Operating System<strong>${esc(local.system||local.os)}</strong></div><div>Processor<strong>${esc(local.cpu.trim().replace(/ \d+-Core Processor$/,''))} (${local.threads}T)</strong></div><div>System Memory<strong>${pretty(local.ram/1073741824)} GiB RAM</strong></div><div>Browser Engine<strong>Chromium ${local.chromium}</strong></div><div>Test Harness<strong>Playwright · Node ${local.node}</strong></div></div>
</header>
<section id="protection">
<div class="row"><h2>Benchmark Matrix — Default Configurations</h2><div class="key"><span><i class="win-vg"></i> VeltGuard Leading</span><span><i class="win-other"></i> Competitor Leading</span></div></div>
<div class="scroll"><table id="matrix"><thead><tr><th>Benchmark</th>${products.map(([,label])=>'<th>'+label+'</th>').join('')}</tr></thead><tbody>${matrix}</tbody></table></div>
</section>
<section id="frontier">
<h2>Protection Efficiency Frontier</h2>
<p>Composite protection after online setup versus offline service worker JS heap (log scale). Upper left indicates higher protection at lower memory cost.</p>
<div class="panel">
<div class="row"><div><h3>Composite Protection Score vs. Background Memory</h3><div id="plot-legend"></div></div>
<div class="exports"><button id="download-png" title="Download 2× PNG"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>PNG</button><button id="download-svg" title="Download vector SVG">SVG</button></div></div>
<div class="plot"><svg id="pareto-svg" role="img" aria-label="Protection score versus worker heap" viewBox="0 0 860 440"></svg></div>
<div id="tooltip"></div></div>
</section>
<div class="note"><h3>Methodology &amp; Test Conditions</h3><ul>
<li>Tested ${local.time.slice(0,10)} in separate Chromium profiles. ${products.map(([id,name],i)=>i?name+' '+metrics[id].version:name).join(', ')}.</li>
<li>Scores average two initialized runs. Weights are 25% advertising, 25% trackers, 12% miners, 10% first-party paths, 12% cosmetic filtering, 10% privacy and 6% interruptions. Integrity is separate. Equal leaders share the highlight.</li>
<li>Ten measured offline page loads per default configuration. CPU is renderer thread time. Worker memory is the mean of two post-GC JS heap readings, excluding native filtering and other processes. Startup ends at worker discovery. Minimal uses a separately measured preset.</li>
<li>Control without a blocker: ${pct(metrics.bare.score)} protection, ${metrics.bare.counts[7]}/20 integrity, ${pretty(metrics.bare.storyload)} ms load and ${metrics.bare.storytask.toFixed(2)} ms CPU. The synthetic probes do not establish live ad removal rates. <a href="https://github.com/sneeky1876-cmyk/LumaBlock/tree/main/benchmarks" rel="noreferrer">Raw data and methods</a></li></ul></div>
<details id="more"><summary>All products, including Adblock Plus and control · ${matched.length} matched live sites · Explore individual checks</summary>
<div class="scroll"><table><thead><tr><th>Product</th><th>Version</th><th>Initialized</th><th>Offline</th><th>Publisher load</th><th>Renderer CPU</th><th>Usable visits</th></tr></thead><tbody>${cards}</tbody></table></div>
<h2>All public sites · client-blocked failures by pass</h2>
<p>✓ marks sites used for comparison. Missing or excluded visits show a dash. We require HTTP 200, at least 500 visible characters, a recorded DOMContentLoaded event, no detected challenge title and no measurement error.</p><div class="scroll"><table><thead><tr><th>Website</th>${headings}</tr></thead><tbody>${siteRows}</tbody></table></div>
<h2 id="tests">Explore individual checks</h2>
<p>A check mark means the protection triggered, or for integrity checks, the legitimate resource remained reachable or visible.</p>
<div class="filters"><select aria-label="Setup" id="setup"><option value="initialized">Online setup</option><option value="offline">Offline install</option></select><select id="pass" aria-label="Pass"><option value="1">Pass 1</option><option value="2">Pass 2</option></select><select aria-label="Category" id="group"><option value="">All categories</option>${options}</select><input type="search" aria-label="Search checks" placeholder="Search checks" id="search"></div>
<output id="count"></output><div class="scroll checks"><table><thead><tr><th>Probe</th>${headings}</tr></thead><tbody id="results"></tbody></table></div>
</details>
<script>
const SERIES=${JSON.stringify(series)}
${read("frontier.js")}

const data=${JSON.stringify(lines.slice(1)).replaceAll('<','\\u003c')}
const get=id=>document.getElementById(id)
function update(){
 const rows=data.filter(([s,p,g,n])=>s===get('setup').value&&p===+get('pass').value&&(!get('group').value||g===get('group').value)&&n.toLowerCase().includes(get('search').value.toLowerCase()))
 get('count').textContent=rows.length+' checks'
 get('results').replaceChildren()
 for(const [,,,name,...hits] of rows){
  const row=get('results').insertRow()
  row.insertCell().textContent=name
  for(const hit of hits){
   const cell=row.insertCell()
   cell.textContent=hit?'✓':'×'
   cell.className=hit?'hit':'miss'
  }
 }
}
document.addEventListener('input',update);update()
</script></html>`)
}
