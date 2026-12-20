import test from 'node:test'
import assert from 'node:assert/strict'
import {parseStrict,strictLists} from '../extension/strict-lists.js'
import {change} from '../extension/imports.js'
import {compile,defaults} from '../extension/core.js'

test('optional feeds require expected addresses, titles and domain counts',()=>{
  const source=strictLists.find(s=>s.id==='native.tiktok.extended')
  const {id,url,title,min}=source
  const head="! Title: HaGeZi's "+title+" - fixture\n"
  const text=head+Array.from({length:min},(_,i)=>'||ad'+i+'.test^').join('\n')+'\n@@||untrusted.test^\nsite.test##+js(set, x, true)'
  assert.throws(()=>parseStrict(id,url,head+'||one.test^'))
  assert.throws(()=>parseStrict(id,url,text.replace(title,'Unexpected')))
  assert.throws(()=>parseStrict(id,url+'?other',text))
  assert.throws(()=>parseStrict('unknown',url,text))
  const [list]=change([],{action:'add',kind:'list',strictId:id,name:title,url,text})
  assert.equal(list.count,min)
  assert.deepEqual(list.allow,[])
  assert.equal(list.scriptlets,undefined)
  assert.throws(()=>change([list],{action:'refresh',id:list.id,text:head+'||one.test^'}))
  assert.equal(list.count,min)
  const rule=(s,items)=>compile(s,{},items,['temp.test']).find(r=>r.id===47)
  assert.equal(rule(defaults,[list]),undefined)
  list.enabled=true
  const result=rule({...defaults,allowlist:['paused.test']},[list,list])
  assert.equal(result.condition.requestDomains.length,min)
  assert.deepEqual(result.condition.excludedResourceTypes,['main_frame'])
  assert.deepEqual(result.condition.excludedTopDomains,['paused.test','temp.test'])
  assert.equal(rule({...defaults,enabled:false},[list]),undefined)
})
