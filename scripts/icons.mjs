import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'
const browser = await chromium.launch({channel:'chromium'})
try {
  const page = await browser.newPage()
  const svg = await readFile('extension/ui/logo.svg','utf8')
  for (const size of [16,32,48,128]) {
    await page.setContent('<style>body{margin:0}svg{width:'+size+'px;height:'+size+'px}</style>'+svg)
    await writeFile('extension/ui/'+size+'.png',await page.locator('svg').screenshot({omitBackground:true}))
  }
} finally { await browser.close() }
