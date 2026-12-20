import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const products={
  lite:'ddkjiahejlhfcafbddmgiahcphecmpfh',
  ghostery:'mlomiejdfkolichcflejclcbmpeaniij',
  adguard:'bgnkhhnnamicmpeenaelnjfhikgbkllg',
  ddg:'bkdgflcldnnnapblkhphbgpggdiikppg',
  abp:'cfhdojbkjhnklbpkdaibdccddilifddb'
}
fs.mkdirSync('output/lab',{recursive:true})
for(const [name,id] of Object.entries(products)){
 const path='output/lab/'+name
 if(fs.existsSync(path+'/manifest.json'))continue
 const url='https://clients2.google.com/service/update2/crx?response=redirect&prodversion=161.0.8219.4&acceptformat=crx3&x=id%3D'+id+'%26installsource%3Dondemand%26uc'
 execFileSync('curl.exe',['--proto','=https','--proto-redir','=https','-fsSL','--retry','2',url,'-o',path+'.crx'])
 const data=fs.readFileSync(path+'.crx')
 if(data.toString('ascii',0,4)!=='Cr24'||data.readUInt32LE(4)!==3)throw Error('Expected CRX3')
 fs.writeFileSync(path+'.zip',data.subarray(12+data.readUInt32LE(8)))
 fs.mkdirSync(path,{recursive:true})
 execFileSync('tar',['-xf',path+'.zip','-C',path,'--exclude=_metadata'])
 console.log(name,JSON.parse(fs.readFileSync(path+'/manifest.json')).version)
}
