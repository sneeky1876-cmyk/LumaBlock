import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {existsSync} from 'node:fs'
const ids=['baseline','vg-standard','ubol','adguard','ghostery','ddg','vg-minimal','vg-strict']
async function run(){
 while(ids.length){
  const id=ids.shift()
  if(existsSync('benchmarks/recheck/settled-'+id+'.json'))continue
  const {stdout}=await promisify(execFile)(process.execPath,['benchmarks/recheck/run.mjs','--settled',id])
  console.log(id,stdout.trim().split('\n').at(-1))
 }
}
await Promise.all(Array.from({length:4},run))
