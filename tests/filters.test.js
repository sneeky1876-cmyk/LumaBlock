import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { bundled, download, parseDomains, sources } from '../extension/filters.js';

test('only plain domain rules survive parsing', () => {
  const lines = [
    '||ADS.Example^\r', '||ads.example^', '||a.example.co.uk^', '||xn--caf-dma.example^',
    '@@||allowed.example^', '||conditional.example^$third-party', '||short3p.example^$3p',
    '||doconly.example^$doc', '||allonly.example^$all', '||only.example/file',
    '||*.bad.example^', '||a..example^', '||-a.example^', '||b-.example^', '||a.localhost:80^',
    '||127.0.0.1^', '||com^', '||injection.example^\t<script>', '||' + 'x'.repeat(64) + '.com^',
    '||foo_bar.example^', 'example.com##.ad', '||foo.example^$badfilter', '||foo.example^$3p,script'
  ];
  assert.deepEqual([...parseDomains(lines.join('\n'))],
    ['ads.example', 'a.example.co.uk', 'xn--caf-dma.example']);
  const third = new Set();
  const allow = new Set();
  parseDomains(lines.join('\n'), third, allow);
  assert.deepEqual([...third], ['conditional.example', 'short3p.example']);
  assert.deepEqual([...allow], ['allowed.example']);
  const scamDomains = parseDomains(lines.join('\n'), new Set(), new Set(), true);
  assert.ok(scamDomains.has('doconly.example'));
  assert.ok(scamDomains.has('allonly.example'));
  assert.ok(!scamDomains.has('conditional.example'));
});

test('bundled categories are distinct, valid and populated', async t => {
  const raw = await readFile(new URL('../extension/data/domains.json', import.meta.url));
  t.after(() => { delete globalThis.chrome; });
  globalThis.chrome = {runtime: {getURL: path => 'chrome-extension://fixture/' + path}};
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'chrome-extension://fixture/data/domains.json');
    return new Response(raw);
  });
  const { ads, trackers, annoyances, annoyancesThird, subPaths, scopedAllow, siteCosmetics, bySource, counts, updated } = await bundled();
  assert.ok(Number.isSafeInteger(updated) && updated > 0);
  assert.ok(ads.length >= 30_000 && trackers.length >= 30_000);
  assert.ok((annoyances?.length || 0) + (annoyancesThird?.length || 0) > 100);
  assert.ok((subPaths?.length || 0) > 200 && (scopedAllow?.length || 0) > 200);
  assert.ok(Object.keys(siteCosmetics || {}).length > 200);
  assert.equal(sources.length, 28);
  assert.equal(Object.keys(bySource).length, sources.length);
  assert.equal(Object.keys(counts).length, sources.length);
  const validCategories = new Set(['ads', 'trackers', 'extended', 'popupHosts', 'scams', 'annoyances', 'unbreak']);
  for (const [, category] of sources) assert.ok(validCategories.has(category), 'Invalid category: ' + category);
  const all = [...ads, ...trackers];
  assert.deepEqual([...parseDomains(all.map(host => '||' + host + '^').join('\n'))], all);
});

function source(title, content) {
  return new Response('[Adblock Plus 2.0]\n! Version: 202612191529\n! Title: ' + title + '\n' + content);
}

test('downloads all validated feeds and preserves third-party, popup, annoyance and scam rules', async t => {
  const calls = new Set()
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.credentials, 'omit')
    assert.equal(opts.redirect, 'error')
    assert.equal(opts.referrerPolicy, 'no-referrer')
    const [title,category,,min] = sources.find(entry=>entry[2]===url)
    calls.add(title)
    if (url.includes('pgl.yoyo.org')) {
      const lines = Array.from({length:min}, (_, i) => '||pgl' + i + '.example^')
      return new Response('[Adblock Plus 1.1]\n!Homepage:          https://pgl.yoyo.org/adservers/\n' + lines.join('\n'))
    }
    if (url.endsWith('badware.txt')) {
      const lines = Array.from({length:min}, (_, i) => '||badware' + i + '.example^$doc')
      return new Response('! Title: uBlock₀ filters – Badware risks\n' + lines.join('\n'))
    }
    const lines = Array.from({length:min}, (_, i) => '||' + category + i + '.example^')
    const extra = category === 'popupHosts' ? '||popthird.example^$third-party\n' :
      category === 'annoyances' ? '||annoy3p.example^$3p\n' : ''
    return source(title, '||both.example^\n||conditional.example^$third-party\n' + extra + lines.join('\n'))
  })
  const lists = await download()
  assert.equal(calls.size,sources.length)
  assert.ok(lists.ads.includes('both.example'))
  assert.ok(!lists.trackers.includes('both.example'))
  assert.ok(lists.adsThird.includes('conditional.example'))
  assert.ok(!lists.ads.includes('conditional.example'))
  assert.ok(lists.ads.includes('pgl0.example'))
  assert.ok(lists.scams.includes('badware0.example'))
  assert.ok(lists.popupHosts.includes('popthird.example'))
  assert.ok(lists.annoyancesThird.includes('annoy3p.example'))
})

test('rejects failures, captive portals, oversized and sparse feeds', async t => {
  const response = t.mock.method(globalThis, 'fetch', async () => new Response(null, {status: 503}));
  await assert.rejects(download(), /HTTP 503/);
  response.mock.mockImplementation(async () => new Response('<html>https://pgl.yoyo.org/adservers/ login</html>'));
  await assert.rejects(download(), /header/);
  response.mock.mockImplementation(async () => new Response(new Uint8Array(26 * 1024 * 1024 + 1)));
  await assert.rejects(download(), /size limit/);
  response.mock.mockImplementation(async url =>
    source(url.endsWith('easylist.txt') ? 'EasyList' : 'EasyPrivacy', '||a.example^'));
  await assert.rejects(download(), /Incomplete/);
});
