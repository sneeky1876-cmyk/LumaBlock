import { writeFile } from 'node:fs/promises';
import { download } from '../extension/filters.js';

import {get} from 'node:https'
import {Readable} from 'node:stream'

// Stream the raw HTTPS response through the same bounded parser as Chromium.
globalThis.fetch = (url,{signal})=>new Promise((resolve,reject)=>{
  get(url,{signal},res=>resolve(new Response(Readable.toWeb(res),{status:res.statusCode})))
    .on('error',reject)
})
const data = await download();
const target = new URL('../extension/data/domains.json', import.meta.url);
await writeFile(target, JSON.stringify(data, null, 2) + '\n');
console.log('Bundled %d ad and %d tracker domains on %s',
  data.ads.length, data.trackers.length, new Date(data.updated).toISOString());
