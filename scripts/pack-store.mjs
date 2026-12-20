import { readFile, writeFile, cp, mkdir, copyFile, mkdtemp, rename, rm, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { packFilterData } from './pack-data.mjs';

await mkdir('dist', { recursive: true });
const stage = await mkdtemp('dist/store-stage-');

await cp('extension', stage, { recursive: true, filter: p => !p.endsWith('_metadata') });

// Split, delta-index, and gzip filter data for compact store package (~5.3 MiB zipped).
await packFilterData(stage);

// Strip dev-only declarativeNetRequestFeedback permission for Chrome Web Store / Edge Add-ons.
const manifestPath = join(stage, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.permissions = (manifest.permissions || []).filter(p => p !== 'declarativeNetRequestFeedback');
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

// Include legal & attribution files inside the store bundle.
for (const doc of ['LICENSE', 'PRIVACY.md', 'TERMS.md']) {
  await copyFile(doc, join(stage, doc));
}

// Automated pre-flight store & security verification.
if (manifest.manifest_version !== 3) throw Error('Manifest must be MV3.');
if (manifest.permissions.includes('declarativeNetRequestFeedback')) throw Error('Dev-only permission still present.');
if (!manifest.content_security_policy?.extension_pages) throw Error('Missing explicit extension_pages CSP.');
const surrogateWar = (manifest.web_accessible_resources || []).find(w => w.resources?.some(r => r.startsWith('surrogates/')));
if (!surrogateWar?.use_dynamic_url) throw Error('Surrogates must set use_dynamic_url: true.');

async function scanJs(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await scanJs(full);
    else if (entry.name.endsWith('.js')) {
      const code = await readFile(full, 'utf8');
      if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(code)) {
        throw Error('Disallowed dynamic code execution in ' + full);
      }
    }
  }
}
await scanJs(stage);

const outDir = 'dist/VeltGuard-store';
await rm(outDir, { recursive: true, force: true });
await rename(stage, outDir);

const zipName = `dist/VeltGuard-v${manifest.version}-store.zip`;
await rm(zipName, { force: true });
// Pass top-level entry names (not ".") so manifest.json has no "./" prefix for Chrome Web Store.
const topEntries = await readdir(outDir);
execFileSync('tar', ['-a', '-cf', zipName, '-C', outDir, ...topEntries], { stdio: 'inherit' });
const archiveList = execFileSync('tar', ['-tf', zipName], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
if (!archiveList.includes('manifest.json')) {
  throw Error('Store zip is missing root-level manifest.json (without "./" prefix).');
}

const zipBytes = (await stat(zipName)).size;
const zipMiB = (zipBytes / 1048576).toFixed(2);
if (zipBytes > 50 * 1024 * 1024) throw Error(`Store zip (${zipMiB} MiB) exceeds Edge 50 MiB limit.`);

console.log(`Store build verified & packed: ${zipName} (${zipMiB} MiB)`);
console.log(`Unpacked store preview: ${outDir}`);
