import {cp,mkdir,copyFile,mkdtemp,rename,rm} from 'node:fs/promises'
await mkdir('dist',{recursive:true})
const stage = await mkdtemp('dist/stage-')
await cp('extension',stage,{recursive:true,filter:path=>!path.endsWith('_metadata')})
await copyFile('LICENSE',stage+'/LICENSE')
await rm('dist/LumaBlock',{recursive:true,force:true})
await rename(stage,'dist/LumaBlock')
console.log('Load unpacked from dist/LumaBlock')
