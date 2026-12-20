import fs from 'node:fs'

// Portable report. The generated file is published as a release asset.
export function dashboard({lines,metrics,order,labels,matched,sites,live,usable}){
 const charts=['matrix','timings','footprint','field'].map(name=>fs.readFileSync('benchmarks/'+name+'.svg','utf8'))
 const headings=order.map(id=>'<th>'+labels[id]+'</th>').join('')
 const pretty=n=>n.toFixed(1)
 const cards=order.map(id=>{
  const m=metrics[id]
  return '<tr><td>'+labels[id]+'</td><td>'+(m.version||'—')+'</td><td>'+pretty(m.score)+'%</td><td>'+pretty(m.cold)+'%</td><td>'+pretty(m.storyload)+' ms</td><td>'+pretty(m.storytask)+' ms</td><td>'+m.good+'/48</td></tr>'
 }).join('')
 const siteRows=sites.map(site=>'<tr><td>'+(matched.includes(site)?'✓ ':'')+site+'</td>'+order.map(id=>'<td>'+live.filter(r=>r.site===site&&r.id===id).map(r=>usable(r)?r.blocked:'—').join(' / ')+'</td>').join('')+'</tr>').join('')
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;')
 const options=[...new Set(lines.slice(1).map(row=>row[2]))].map(k=>'<option>'+esc(k)+'</option>').join('')
 fs.mkdirSync('dist',{recursive:true})
 fs.writeFileSync('dist/VeltGuard-benchmarks.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>VeltGuard · Benchmark report</title>
<style>
*{box-sizing:border-box}html{background:#090c12;color:#edf2fc;font:16px/1.55 system-ui;color-scheme:dark}body{max-width:1296px;margin:auto;padding:28px}h1{font-size:clamp(28px,4vw,47px);letter-spacing:-.04em;line-height:1.13;margin:14px 0}h2{font-size:25px;letter-spacing:-.02em;margin:40px 0 10px}p{color:#b4c1d5;max-width:92ch}a{color:#95beff}header{color:#67dfbd;font:600 13px monospace;letter-spacing:.08em}nav,.filters{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0}nav a,input,select{background:#151b25;padding:9px 14px;border:1px solid #293144;border-radius:8px;font-size:14px;text-decoration:none;max-width:100%}nav a:hover{border-color:#67dfbd}.scroll{overflow:auto;border-radius:12px;margin:16px 0 28px;border:1px solid #222b38}table{width:100%;border-collapse:collapse;font:14px/1.4 ui-monospace,Consolas,monospace;text-align:right;font-variant-numeric:tabular-nums}th,td{padding:13px;border-bottom:1px solid #222b38;white-space:nowrap}th{background:#171f2d;color:#aac6f1;position:sticky;top:0}td:first-child,th:first-child{text-align:left}tbody tr:hover{background:#161f2b}svg{display:block;width:100%;height:auto;min-width:870px}.hit{color:#6bdfbf}.miss{color:#a7afbe}.checks{max-height:65vh}summary{cursor:pointer;color:#abccff}output{color:#6bdfbf}@media(max-width:600px){body{padding:16px}}
</style>
<header>VELTGUARD ${metrics.velt.version} &nbsp; / &nbsp; CHROMIUM MV3</header>
<h1>Performance and protection</h1>
<p>Six extensions, one control, 192 probes per profile and 336 public website visits. This project-maintained test uses default settings. Scores describe the fixtures and do not predict the percentage of ads blocked online.</p>
<nav><a href="#protection">Protection</a><a href="#runtime">Performance</a><a href="#field">Live sites</a><a href="#tests">Explore checks</a><a href="https://github.com/sneeky1876-cmyk/LumaBlock/blob/main/benchmarks/METHOD.md" rel="noreferrer">Methodology</a></nav>
<div class="scroll"><table><thead><tr><th>Product</th><th>Version</th><th>Initialized</th><th>Offline</th><th>Publisher load</th><th>Renderer CPU</th><th>Usable visits</th></tr></thead><tbody>${cards}</tbody></table></div>
<p>Initialized profiles had a network connection during setup and were restarted for local testing. The offline profiles relied on bundled rules. Timings use those offline profiles. Integrity is separate from the protection index.</p>
<section id="protection" class="scroll">${charts[0]}</section>
<section id="runtime" class="scroll">${charts[1]}</section>
<div class="scroll">${charts[2]}</div>
<p>Neither a small worker heap nor a low renderer task time establishes total browser resource usage. First-party paths do not test CNAME resolution. Playback, cookie rejection and live threat detection require separate tests.</p>
<section id="field" class="scroll">${charts[3]}</section>
<details><summary>All public sites · client-blocked failures by pass</summary><p>✓ marks sites used for comparison. Missing or excluded visits show a dash. We require HTTP 200, at least 500 visible characters, a recorded DOMContentLoaded event, no detected challenge title and no measurement error.</p><div class="scroll"><table><thead><tr><th>Website</th>${headings}</tr></thead><tbody>${siteRows}</tbody></table></div></details>
<h2 id="tests">Explore individual checks</h2>
<p>A check mark means the protection triggered, or for integrity checks, the legitimate resource remained reachable or visible.</p>
<div class="filters"><select aria-label="Setup" id="setup"><option value="initialized">Online setup</option><option value="offline">Offline install</option></select><select id="pass" aria-label="Pass"><option value="1">Pass 1</option><option value="2">Pass 2</option></select><select aria-label="Category" id="group"><option value="">All categories</option>${options}</select><input type="search" aria-label="Search checks" placeholder="Search checks" id="search"></div>
<output id="count"></output><div class="scroll checks"><table><thead><tr><th>Probe</th>${headings}</tr></thead><tbody id="results"></tbody></table></div>
<script>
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
