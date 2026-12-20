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
 const page=await browser.newPage({viewport:{width:1360,height:940}})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('request',req=>{if(!req.url().startsWith('file:'))errors.push(req.url())})
 await page.goto(pathToFileURL(resolve('dist/VeltGuard-benchmarks.html')).href)
 const count=()=>page.locator('#results tr').count()
 assert.equal(await count(),192)
 await page.selectOption('#setup','offline')
 await page.selectOption('#pass','2')
 await page.selectOption('#group','trackers')
 assert.equal(await count(),50)
 await page.fill('#search','hotjar')
 assert.equal(await count(),2)
 await page.locator('summary').click()
 assert.equal(await page.locator('details tbody tr').count(),24)
 for(const name of ['matrix','timings','footprint','field']){
  const svg=fs.readFileSync('benchmarks/'+name+'.svg','utf8')
  assert.ok(await page.evaluate(text=>!new DOMParser().parseFromString(text,'image/svg+xml').querySelector('parsererror'),svg))
 }
 const clipped=await page.evaluate(()=>[...document.querySelectorAll('svg text')].filter(el=>{
  const b=el.getBBox(),vb=el.ownerSVGElement.viewBox.baseVal
  return b.x<0||b.y<0||b.x+b.width>vb.width||b.y+b.height>vb.height
 }).map(el=>el.textContent))
 assert.deepEqual(clipped,[])
 fs.mkdirSync('output',{recursive:true})
 await page.locator('#protection').screenshot({path:'output/matrix.png'})
 await page.locator('#runtime').screenshot({path:'output/timings.png'})
 for(const width of [1360,390]){
  await page.setViewportSize({width,height:900})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
 }
 assert.deepEqual(errors,[])
 console.log('PASS report filters, source CSV, site table, plots, offline rendering and desktop/mobile widths')
}finally{await browser.close()}
