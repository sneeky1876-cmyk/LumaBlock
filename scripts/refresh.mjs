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
const target = process.argv[2] || new URL('../extension/data/domains.json', import.meta.url);
await writeFile(target, JSON.stringify(data) + '\n');
console.log('Bundled %d lists (%d ads, %d trackers, %d extended, %d scams, %d popups, %d annoyances) on %s',
  Object.keys(data.counts).length, data.ads.length, data.trackers.length,
  data.extended.length, data.scams.length, data.popupHosts.length,
  (data.annoyances?.length || 0) + (data.annoyancesThird?.length || 0),
  new Date(data.updated).toISOString());
