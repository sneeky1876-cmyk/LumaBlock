import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {collect,root} from './analysis.mjs'
const all=collect()
const browser=await chromium.launch({channel:'chromium'})
try{
 const page=await browser.newPage({viewport:{width:1360,height:1000},deviceScaleFactor:2})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('request',req=>{if(!/^(file|blob):/.test(req.url()))errors.push(req.url())})
 await page.goto(pathToFileURL(resolve('dist/VeltGuard-sheet-recheck.html')).href)
 assert.deepEqual(errors,[])
 const cells=await page.locator('#matrix tbody tr').evaluateAll(rows=>rows.map(row=>
   [...row.cells].slice(1).map(cell=>parseFloat(cell.firstChild.textContent))))
 assert.equal(cells.length,13)
 const totals=[50,50,20,15,20,12,5]
 for(const [i,m] of all.slice(0,5).entries()){
   const expected=[m.score,...m.counts.map((n,j)=>100*n/totals[j]),m.integrity,m.load,m.legacy,m.heap,m.zip]
   for(const [j,value] of expected.entries())assert.ok(Math.abs(cells[j][i]-value)<(j<10?.050001:.005001),m.id+' '+j)
 }
 const pts=await page.locator('#pareto-svg .pt-node').evaluateAll(nodes=>nodes.map(n=>({
  x:Number(n.querySelector('circle').getAttribute('cx')),
  y:Number(n.querySelector('circle').getAttribute('cy')),
  label:n.querySelector('text').getBoundingClientRect().toJSON()
 })))
 assert.equal(pts.length,6)
 const chart=await page.locator('#pareto-svg').boundingBox()
 for(const [i,m] of [all[6],...all.slice(0,5)].entries()){
   const {x,y,label:a}=pts[i]
   assert.ok(Math.abs(x-72-740*Math.log(m.heap/.7)/Math.log(180/.7))<.051)
   assert.ok(Math.abs(y-380+350*m.score/106)<.051)
   assert.ok(a.left>=chart.x&&a.right<=chart.x+chart.width)
   for(const {label:b} of pts.slice(i+1)){
    assert.ok(a.right<b.left||b.right<a.left||a.top>b.bottom||b.top>a.bottom,'overlapping chart labels')
   }
 }
 for(const [section,file] of [['comparison','matrix'],['plot','plot']]){
   const el=page.locator('#'+section)
   await el.screenshot({path:root+file+'.png'})
   await el.screenshot({path:'output/sheet/'+file+'.png',scale:'css'})
 }
 for(const ext of ['png','svg']){
   const dl=page.waitForEvent('download',{timeout:5000})
   await page.click('#download-'+ext)
   const data=fs.readFileSync(await (await dl).path())
   if(ext==='png')assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[1720,880])
   else assert.ok(data.toString().includes('VeltGuard Minimal'))
 }
 for(const width of [1360,390]){
   await page.setViewportSize({width,height:900})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
 }
 assert.deepEqual(errors,[])
 console.log('Verified 65 matrix values, six plot locations, label spacing, SVG and PNG exports, offline and narrow layouts.')
}finally{await browser.close()}
