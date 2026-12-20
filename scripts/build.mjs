import {cp, mkdir, copyFile, mkdtemp, rename, rm} from 'node:fs/promises'
import {packFilterData} from './pack-data.mjs'

await mkdir('dist', {recursive: true})
const stage = await mkdtemp('dist/stage-')
await cp('extension', stage, {recursive: true, filter: path => !path.endsWith('_metadata')})
await packFilterData(stage)
for(const file of ['LICENSE','PRIVACY.md','TERMS.md']) await copyFile(file, stage + '/' + file)
await rm('dist/LumaBlock', {recursive: true, force: true})
await rename(stage, 'dist/LumaBlock')
console.log('Load unpacked from dist/LumaBlock')
