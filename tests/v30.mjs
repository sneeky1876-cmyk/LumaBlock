import {chromium} from 'playwright'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {regionalLists} from '../extension/regional-lists.js'
import {parseList} from '../extension/imports.js'
import {compile, defaults} from '../extension/core.js'

// 1. Unit checks for new v0.30.0 scriptlets & surrogates
const parsed = parseList([
  '! comment',
  'example.org##+js(no-xhr-if, /ads/track)',
  'example.org##+js(nowoif, popunder)',
  'example.org##+js(set-attr, .banner, data-consent, accepted)'
].join('\n'))
assert.equal(parsed.scriptlets['example.org'].length, 3)
assert.deepEqual(parsed.scriptlets['example.org'].map(s => s.kind), ['no-xhr-if', 'nowoif', 'sa'])

const compiled = compile(defaults, {ads: ['ad.test'], trackers: ['tr.test'], scams: []})
for (const id of [59, 60, 61, 62]) {
  assert.ok(compiled.some(r => r.id === id && r.action.type === 'redirect'), 'Missing surrogate rule ' + id)
}

// 2. Live browser E2E: regional lists, 14-language i18n + RTL, syntax editor
const path = resolve('dist/LumaBlock')
const ctx = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  args: ['--disable-extensions-except=' + path, '--load-extension=' + path]
})
try {
  const w = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker')
  const ui = await ctx.newPage()
  ui.setDefaultTimeout(15000)
  const errors = []
  ctx.on('weberror', e => errors.push(e.error().message))

  // Mock Liste FR download so test runs offline in sandbox
  await w.evaluate(() => {
    const orig = fetch
    globalThis.fetch = (url, opts) => {
      if (!String(url).endsWith('/liste_fr.txt')) return orig(url, opts)
      return Promise.resolve(new Response('! Title: Liste FR\n||pub-fr.test^\nexample.fr##.banniere-pub\n'))
    }
  })

  await ui.goto(new URL('/ui/options.html#filter-lists', w.url()).href)
  await ui.waitForSelector('#builtin-filters summary')
  await ui.waitForSelector('#regional-panel summary')
  const metrics = await ui.evaluate(() => {
    const sums = [...document.querySelectorAll('#builtin-filters summary, #regional-panel > summary, #strict-panel > summary')]
    const last4 = sums.slice(-4).map(el => ({
      text: el.textContent.trim(),
      fontSize: getComputedStyle(el).fontSize,
      top: Math.round(el.getBoundingClientRect().top)
    }))
    return last4
  })
  assert.equal(metrics[2].fontSize, metrics[3].fontSize, 'Regional summary font size should match Advanced lists')
  const gap1 = metrics[1].top - metrics[0].top
  const gap2 = metrics[2].top - metrics[1].top
  const gap3 = metrics[3].top - metrics[2].top
  assert.ok(Math.abs(gap1 - gap2) <= 2 && Math.abs(gap2 - gap3) <= 2, `Uneven filter group spacing: ${gap1}, ${gap2}, ${gap3}`)
  await ui.click('#regional-panel summary')
  await ui.waitForSelector('[data-regional]')
  assert.equal(await ui.locator('[data-regional]').count(), regionalLists.length)
  assert.equal(await ui.locator('[data-regional]:checked').count(), 0)

  // Search filters regional lists
  await ui.fill('#filter-search', 'French')
  assert.equal(await ui.locator('[data-regional]:visible').count(), 1)
  await ui.locator('[data-regional="fra-0"]').setChecked(true)
  await ui.waitForFunction(() => /enabled\./.test(document.querySelector('#regional-status').textContent))
  assert.equal(await ui.locator('[data-regional]:checked').count(), 1)

  // Persists across reload & cleans up on uncheck
  await ui.reload()
  await ui.waitForFunction(() => document.querySelectorAll('[data-regional]:checked').length === 1)
  await ui.click('#regional-panel summary')
  await ui.locator('[data-regional="fra-0"]').setChecked(false)
  await ui.waitForFunction(() => /removed\./.test(document.querySelector('#regional-status').textContent))

  // Test full-UI i18n switching (German -> Arabic RTL -> Auto)
  await ui.click('nav [href="#preferences"]')
  await ui.selectOption('#language', 'de')
  await ui.waitForFunction(() => document.querySelector('nav [href="#filter-lists"]').textContent.trim() !== 'Filter lists')
  assert.equal(await ui.evaluate(() => document.documentElement.dir), 'ltr')
  // Verify Filter lists, Protection, and Security tabs are actually translated in German
  await ui.click('nav [href="#filter-lists"]')
  const filterTextDe = await ui.innerText('#filter-lists')
  assert.ok(!filterTextDe.includes('Advanced lists'), 'Advanced lists should be translated in DE')
  assert.ok(!filterTextDe.includes('Regional & language lists'), 'Regional lists should be translated in DE')
  assert.ok(!filterTextDe.includes('Compatibility'), 'Compatibility group should be translated in DE')
  await ui.click('nav [href="#protection"]')
  const protTextDe = await ui.innerText('#protection')
  assert.ok(!protTextDe.includes('Protection presets'), 'Protection presets should be translated in DE')
  assert.ok(!protTextDe.includes('Block requests to advertising domains.'), 'Setting descriptions should be translated in DE')
  await ui.click('nav [href="#security"]')
  const secTextDe = await ui.innerText('#security')
  assert.ok(!secTextDe.includes('Security overview'), 'Security overview should be translated in DE')
  assert.ok(!secTextDe.includes('Run security check'), 'Run security check should be translated in DE')

  // Lazy-open Advanced while in German, then switch directly to Spanish WITHOUT reload
  await ui.click('nav [href="#advanced"]')
  await ui.waitForSelector('#advanced-rows h2')
  const advDe = await ui.innerText('#advanced-rows')
  assert.ok(!advDe.includes('Network filtering'), 'Advanced group headings should be in DE')
  await ui.click('nav [href="#preferences"]')
  const project = ui.locator('.project-links a')
  assert.deepEqual(await project.allTextContents(), ['Benchmarks', 'Datenschutz', 'Nutzungsbedingungen', 'GitHub'])
  const base = 'https://github.com/sneeky1876-cmyk/LumaBlock'
  assert.deepEqual(await project.evaluateAll(as=>as.map(a=>a.href)), ['/tree/main/benchmarks','/blob/main/PRIVACY.md','/blob/main/TERMS.md',''].map(path=>base+path))
  for(const hash of ['overview','protection','security','filter-lists','picked','advanced','logger','preferences']){
    await ui.evaluate(hash=>location.hash=hash,hash)
    await ui.waitForSelector('main > footer.project-links')
    assert.equal(await ui.locator('.project-links a:visible').count(),4)
  }
  await ui.waitForSelector('#language:visible')
  await ui.selectOption('#language', 'es')
  await ui.click('nav [href="#advanced"]')
  const advEs = await ui.innerText('#advanced-rows')
  assert.ok(!advEs.includes('Netzwerkfilterung'), 'Advanced headings must not stay stuck in DE after switching to ES')
  assert.ok(!advEs.includes('Network filtering'), 'Advanced headings should be translated to ES')
  await ui.click('nav [href="#picked"]')
  const pickedTextEs = await ui.innerText('#picked')
  assert.ok(!pickedTextEs.includes('0 rules'), '0 rules should be translated in ES')
  assert.ok(!pickedTextEs.includes('No picked elements yet.'), 'Empty picked text should be translated in ES')

  await ui.click('nav [href="#preferences"]')
  await ui.selectOption('#language', 'ar')
  await ui.waitForFunction(() => document.documentElement.dir === 'rtl')
  assert.equal(await ui.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)

  await ui.selectOption('#language', 'auto')
  await ui.waitForFunction(() => document.documentElement.dir === 'ltr')
  await ui.waitForFunction(() => document.querySelector('nav [href="#filter-lists"]').textContent.trim() === 'Filter lists')

  // Test syntax-highlighted filter editor
  await ui.click('nav [href="#advanced"]')
  await ui.click('#show-editor')
  await ui.fill('#filter-text', '! My comment\n@@||good.test^$third-party\nexample.org##+js(nowoif, pop)')
  await ui.waitForFunction(() => document.querySelector('#filter-gutter').textContent === '1\n2\n3')
  assert.ok(await ui.locator('#filter-highlight .hl-comment').count() >= 1)
  assert.ok(await ui.locator('#filter-highlight .hl-allow').count() >= 1)
  assert.ok(await ui.locator('#filter-highlight .hl-scriptlet').count() >= 1)
  assert.ok(await ui.locator('#filter-highlight .hl-opt').count() >= 1)

  // Discard unsaved text before exit
  await ui.click('#revert-rules')
  assert.deepEqual(errors, [])
  console.log('PASS v0.30.0 regional lists (26), 14-language i18n + RTL, syntax editor, surrogates & scriptlets')
} finally {
  await ctx.close()
}
