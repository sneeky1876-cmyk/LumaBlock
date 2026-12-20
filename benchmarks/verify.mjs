import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const rows=fs.readFileSync('benchmarks/checks.csv','utf8').trim().split('\n')
assert.equal(rows.length,769)
assert.ok(rows.every(row=>row.split(',').length===11))
const browser=await chromium.launch({channel:'chromium'})
try{
 const page=await browser.newPage({viewport:{width:1360,height:940,deviceScaleFactor:2}})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('request',req=>{if(!/^(file|blob):/.test(req.url()))errors.push(req.url())})
 await page.goto(pathToFileURL(resolve('dist/VeltGuard-benchmarks.html')).href)
 assert.deepEqual(errors,[])
 assert.equal(await page.locator('#matrix tbody tr').count(),13)
 assert.equal(await page.locator('#pareto-svg .pt-node').count(),6)
 for(const [section,file] of [['protection','matrix'],['frontier','frontier']]){
  await page.locator('#'+section).screenshot({path:'benchmarks/'+file+'.png'})
 }
 for(const ext of ['svg','png']){
  const event=page.waitForEvent('download',{timeout:5000})
  await page.click('#download-'+ext)
  const data=fs.readFileSync(await (await event).path())
  if(ext==='png')assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[1720,880])
  else assert.ok(data.toString().includes('VeltGuard Minimal'))
 }
 await page.locator('summary').click()
// Recompute values from recorded observations, independently of the renderer.
 const read=name=>JSON.parse(fs.readFileSync('benchmarks/'+name+'.json')).runs
 const online=read('primed'),offline=read('local')
 const plot=await page.locator('#pareto-svg .pt-node').evaluateAll(nodes=>nodes.map(n=>({...n.dataset,x:+n.querySelector('circle').getAttribute('cx'),y:+n.querySelector('circle').getAttribute('cy')})))
 const mean=a=>a.reduce((s,n)=>s+n,0)/a.length
 const denom=[50,50,20,15,20,12,5,20]
 for(const [col,id] of ['velt','lite','ghostery','adguard','ddg','minimal'].entries()){
  const a=id==='minimal'?read('minimal-primed'):online.filter(r=>r.id===id)
  const b=id==='minimal'?read('minimal'):offline.filter(r=>r.id===id)
  const rates=denom.map((n,j)=>mean(a.map(r=>Object.values(r.result)[j].filter(Boolean).length))/n)
  const score=[25,25,12,10,12,10,6].reduce((s,w,j)=>s+w*rates[j],0)
  const heap=mean(b.map(r=>r.memory))/1048576
  const p=plot.find(item=>item.name.startsWith(['VeltGuard v','uBlock','Ghostery','AdGuard','DuckDuckGo','VeltGuard Minimal'][col]))
  assert.equal(p.overall,score.toFixed(1))
  assert.equal(p.ram,heap.toFixed(2))
  assert.ok(Math.abs(p.x-(72+740*Math.log(heap/0.7)/Math.log(180/0.7)))<0.051)
  assert.ok(Math.abs(p.y-(380-350*score/106))<0.051)
  if(id==='minimal')continue
  const samples=b.flatMap(r=>r.samples.filter(s=>s.kind==='story'))
  const task=mean(samples.map(s=>s.task)),load=mean(samples.map(s=>s.load))
  const values=await page.locator('#matrix tbody td:nth-child('+(col+2)+')').evaluateAll(nodes=>nodes.map(n=>parseFloat(n.firstChild.textContent)))
  assert.deepEqual(values,[+score.toFixed(1),...rates.map(r=>+(r*100).toFixed(1)),+load.toFixed(1),+task.toFixed(2),+heap.toFixed(2),+(b[0].archive/1048576).toFixed(2)])
 }
 const count=()=>page.locator('#results tr').count()
 assert.equal(await count(),192)
 await page.selectOption('#setup','offline')
 await page.selectOption('#pass','2')
 await page.selectOption('#group','trackers')
 assert.equal(await count(),50)
 await page.fill('#search','hotjar')
 assert.equal(await count(),2)
 assert.equal(await page.locator('details table').nth(1).locator('tbody tr').count(),24)
 for(const name of ['timings','footprint','field']){
  const svg=fs.readFileSync('benchmarks/'+name+'.svg','utf8')
  assert.ok(await page.evaluate(text=>!new DOMParser().parseFromString(text,'image/svg+xml').querySelector('parsererror'),svg))
 }
 const clipped=await page.evaluate(()=>[...document.querySelectorAll('svg text')].filter(el=>{
  const b=el.getBoundingClientRect(),vb=el.ownerSVGElement.getBoundingClientRect()
  return b.left<vb.left||b.top<vb.top||b.right>vb.right||b.bottom>vb.bottom
 }).map(el=>el.textContent))
 assert.deepEqual(clipped,[])
 fs.mkdirSync('output',{recursive:true})
 await page.locator('#protection').screenshot({path:'output/matrix.png',scale:'css'})
 await page.locator('#frontier').screenshot({path:'output/frontier.png',scale:'css'})
 for(const width of [1360,390]){
  await page.setViewportSize({width,height:900})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
 }
 assert.deepEqual(errors,[])
 console.log('PASS report filters, source CSV, site table, plots, offline rendering and desktop/mobile widths')
}finally{await browser.close()}
