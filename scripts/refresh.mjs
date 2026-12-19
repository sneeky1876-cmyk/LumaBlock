import { writeFile } from 'node:fs/promises';
import { download } from '../extension/filters.js';

const data = await download();
const target = new URL('../extension/data/domains.json', import.meta.url);
await writeFile(target, JSON.stringify(data, null, 2) + '\n');
console.log('Bundled %d ad and %d tracker domains on %s',
  data.ads.length, data.trackers.length, new Date(data.updated).toISOString());
