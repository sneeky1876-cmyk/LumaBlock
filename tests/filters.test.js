import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { bundled, download, parseDomains } from '../extension/filters.js';

test('only plain domain rules survive parsing', () => {
  const lines = [
    '||ADS.Example^\r', '||ads.example^', '||a.example.co.uk^', '||xn--caf-dma.example^',
    '@@||allowed.example^', '||conditional.example^$third-party', '||only.example/file',
    '||*.bad.example^', '||a..example^', '||-a.example^', '||b-.example^', '||a.localhost:80^',
    '||127.0.0.1^', '||com^', '||injection.example^\t<script>', '||' + 'x'.repeat(64) + '.com^',
    '||foo_bar.example^', 'example.com##.ad', '||foo.example^$badfilter'
  ];
  assert.deepEqual([...parseDomains(lines.join('\n'))],
    ['ads.example', 'a.example.co.uk', 'xn--caf-dma.example']);
});

test('bundled categories are distinct, valid and populated', async t => {
  const raw = await readFile(new URL('../extension/data/domains.json', import.meta.url));
  t.after(() => { delete globalThis.chrome; });
  globalThis.chrome = {runtime: {getURL: path => 'chrome-extension://fixture/' + path}};
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'chrome-extension://fixture/data/domains.json');
    return new Response(raw);
  });
  const { ads, trackers, updated } = await bundled();
  assert.ok(Number.isSafeInteger(updated) && updated > 0);
  assert.ok(ads.length >= 30_000 && trackers.length >= 30_000);
  const all = [...ads, ...trackers];
  assert.deepEqual([...parseDomains(all.map(host => '||' + host + '^').join('\n'))], all);
});

function source(title, content) {
  return new Response('[Adblock Plus 2.0]\n! Version: 202612191529\n! Title: ' + title + '\n' + content);
}

test('downloads both feeds without credentials and gives ads priority on duplicates', async t => {
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.match(url, /^https:\/\/easylist\.to\/easylist\/(easylist|easyprivacy)\.txt$/);
    const title = url.endsWith('easylist.txt') ? 'EasyList' : 'EasyPrivacy';
    const lines = Array.from({length: 30_000}, (_, i) => '||' + title + i + '.example^');
    return source(title, '||both.example^\n' + lines.join('\n'));
  });
  const { ads, trackers } = await download();
  assert.equal(ads.length, 30_001);
  assert.equal(trackers.length, 30_000);
  assert.ok(ads.includes('both.example'));
  assert.ok(!trackers.includes('both.example'));
});

test('rejects failures, captive portals, oversized and sparse feeds', async t => {
  const response = t.mock.method(globalThis, 'fetch', async () => new Response(null, {status: 503}));
  await assert.rejects(download(), /HTTP 503/);
  response.mock.mockImplementation(async () => new Response('<html>login</html>'));
  await assert.rejects(download(), /header/);
  response.mock.mockImplementation(async () => new Response(new Uint8Array(6 * 1024 * 1024 + 1)));
  await assert.rejects(download(), /size limit/);
  response.mock.mockImplementation(async url =>
    source(url.endsWith('easylist.txt') ? 'EasyList' : 'EasyPrivacy', '||a.example^'));
  await assert.rejects(download(), /Incomplete/);
});
