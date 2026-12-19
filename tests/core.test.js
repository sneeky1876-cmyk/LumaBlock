import test from 'node:test'
import assert from 'node:assert/strict'
import {applyPatch,compile,defaults,emptyStats,merge,dateKey,normalize,exception} from '../extension/core.js'

test('normalize IDNs and deduplicate, disallow paths and wildcard syntax',()=>{
  const settings = applyPatch(defaults,{allowlist:['  EXAMPLE.org.','example.org','bücher.de']})
  assert.deepEqual(settings.allowlist,['example.org','xn--bcher-kva.de'])
  assert.equal(exception('a.example.org',settings),'example.org')
  assert.equal(exception('notexample.org',settings),'')
  for (const bad of [null,'','*.foo.test','a.b:80','http://a.b','a.b/','a.b?x','a@b.c','a..b','com','-abc.test'])
    assert.throws(()=>normalize(bad))
})
test('invalid patches cannot alter defaults',()=>{
  for (const patch of [{ads:1},{theme:'wrong'},{unknown:true},{blocked:Array(2001).fill('example.org')}])
    assert.throws(()=>applyPatch(defaults,patch))
  assert.equal(defaults.ads,true)
  assert.deepEqual(defaults.blocked,[])
})
test('network rules honor global and category switches and scope exceptions to top frame',()=>{
  const lists={ads:['a.test'],trackers:['b.test']}
  const s={...defaults,blocked:['c.test'],allowlist:['site.test']}
  assert.deepEqual(compile({...s,enabled:false},lists),[])
  const rules=compile(s,lists)
  assert.ok(rules.some(rule=>rule.condition.urlFilter==='||facebook.com/tr^'))
  assert.ok(rules.some(rule=>rule.condition.topDomains?.includes('twitch.tv')))
  for(const {condition} of rules) {
    assert.deepEqual(condition.excludedTopDomains,s.allowlist)
    assert.deepEqual(condition.excludedResourceTypes,['main_frame'])
  }
  assert.deepEqual(compile({...s,ads:false,trackers:false},lists).map(r=>r.id),[3])
})
test('stats keep 30 active dates plus lifetime counters across month boundaries',()=>{
  const stats=emptyStats()
  for(let i=1;i<=35;i++) merge(stats,{[dateKey(new Date(2026,0,i))]:{ads:2}})
  assert.equal(Object.keys(stats.days).length,30)
  assert.equal(stats.days['2026-01-05'],undefined)
  assert.equal(stats.days['2026-02-04'].ads,2)
  assert.equal(stats.total.ads,70)
})
