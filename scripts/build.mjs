import {readFile,writeFile,cp,mkdir,copyFile,mkdtemp,rename,rm} from 'node:fs/promises'
await mkdir('dist',{recursive:true})
const stage = await mkdtemp('dist/stage-')
await cp('extension',stage,{recursive:true,filter:path=>!path.endsWith('_metadata')})
// Most installations only need the merged domains. Avoid parsing the much
// larger per-list index until someone customizes their list selection.
const dataFile = stage+'/data/domains.json'
const {bySource,siteCosmetics, ...merged} = JSON.parse(await readFile(dataFile,'utf8'))
if (!bySource || !merged.cosmeticsBySource) throw Error('Run npm run refresh to rebuild filter ownership.')
await writeFile(dataFile, JSON.stringify(merged))
await writeFile(stage+'/data/sources.json', JSON.stringify(bySource))
await copyFile('LICENSE',stage+'/LICENSE')
await rm('dist/LumaBlock',{recursive:true,force:true})
await rename(stage,'dist/LumaBlock')
console.log('Load unpacked from dist/LumaBlock')
