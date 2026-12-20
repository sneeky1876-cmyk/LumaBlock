import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseList} from '../extension/imports.js'

test('custom cosmetic exceptions, generic selectors and excluded domains preserve their scope',()=>{
  const parsed = parseList([
    '##.banner', 'site.test#@#.banner', 'site.test,~sub.site.test##div > .promotion',
    'site.test##.card:matches-path(/news/):min-text-length(4)',
    'site.test#@#.card:matches-path(/news/):min-text-length(4)',
    'site.test##+js(aeld, click, advertisement)', 'site.test#@#+js(aeld, click, advertisement)',
    'site.test##+js(ra, data-nag, , stay)'
  ].join('\n'))
  assert.deepEqual(parsed.cosmetics['*'],['.banner'])
  assert.deepEqual(parsed.cosmetics['!site.test'],['.banner'])
  assert.deepEqual(parsed.cosmetics['site.test'],[{selector:'div > .promotion',excludedHosts:['sub.site.test']}])
  assert.deepEqual(parsed.procedural['site.test'],parsed.procedural['!site.test'])
  assert.deepEqual(parsed.scriptlets['site.test'][0],parsed.scriptlets['!site.test'][0])
  assert.equal(parsed.scriptlets['site.test'][1].stay,true)
})

test('custom network path exceptions and typed domain filters retain their match conditions',()=>{
  const parsed = parseList([
    '||ads.test/path*^$script', '@@||ads.test/path/allowed.js$script,domain=site.test|~sub.site.test',
    '||scripts.test^$script', '@@||scripts.test^$3p,image', '||ignore.test^$unknown'
  ].join('\n'))
  assert.deepEqual(parsed.paths[0],{urlFilter:'||ads.test/path*^',resourceTypes:['script']})
  assert.deepEqual(parsed.paths[1],{urlFilter:'||ads.test/path/allowed.js',allow:true,resourceTypes:['script'],topDomains:['site.test'],excludedTopDomains:['sub.site.test']})
  assert.deepEqual(parsed.paths[2],{urlFilter:'||scripts.test^',allow:false,resourceTypes:['script']})
  assert.deepEqual(parsed.paths[3],{urlFilter:'||scripts.test^',allow:true,thirdParty:true,resourceTypes:['image']})
  assert.equal(parsed.skipped,1)
})
