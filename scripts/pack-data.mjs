import {readFile, writeFile, rm} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'

export const POOL_KEYS = [
  'ads', 'trackers', 'extended', 'scams', 'popupHosts', 'annoyances',
  'adsThird', 'trackersThird', 'annoyancesThird', 'allow'
]

export async function packFilterData(stageDir) {
  const dataFile = stageDir + '/data/domains.json'
  const {bySource, siteCosmetics, ...merged} = JSON.parse(await readFile(dataFile, 'utf8'))
  if (!bySource || !merged.cosmeticsBySource) throw Error('Run npm run refresh to rebuild filter ownership.')

  const pool = []
  const idxMap = new Map()
  const indexOf = d => {
    let i = idxMap.get(d)
    if (i === undefined) {
      i = pool.length
      idxMap.set(d, i)
      pool.push(d)
    }
    return i
  }
  for (const key of POOL_KEYS) {
    for (const d of merged[key] || []) indexOf(d)
  }
  const mergedLen = pool.length
  const encodeArr = arr => {
    const ids = (arr || []).map(indexOf).sort((a, b) => a - b)
    const out = []
    let prev = 0
    for (const id of ids) {
      out.push(id - prev)
      prev = id
    }
    return out
  }
  const sources = {}
  for (const [title, entry] of Object.entries(bySource)) {
    sources[title] = {
      category: entry.category,
      d: encodeArr(entry.domains),
      t: encodeArr(entry.third),
      a: encodeArr(entry.allow),
      subPaths: entry.subPaths || [],
      scopedAllow: entry.scopedAllow || []
    }
  }
  const extras = pool.slice(mergedLen)
  await writeFile(stageDir + '/data/domains.json.gz', gzipSync(JSON.stringify(merged), {level: 9}))
  await writeFile(stageDir + '/data/sources.json.gz', gzipSync(JSON.stringify({v: 2, extras, sources}), {level: 9}))
  await rm(dataFile, {force: true})
}
