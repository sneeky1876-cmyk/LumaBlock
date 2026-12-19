const MAX_BYTES = 6 * 1024 * 1024;
const MAX_HOSTS = 100_000;
const MIN_HOSTS = 30_000;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const RULE = /^\|\|([a-z0-9.-]{3,253})\^$/i;

// Never strip options, paths or exceptions to turn them into broader blocks.
export function parseDomains(text) {
  const domains = new Set();
  for (const line of text.split('\n')) {
    const match = RULE.exec(line.trim());
    if (!match) continue;
    const domain = match[1].toLowerCase();
    const labels = domain.split('.');
    if (labels.length < 2 || !labels.every(label => LABEL.test(label))) continue;
    if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(labels.at(-1))) continue;
    domains.add(domain);
    if (domains.size > MAX_HOSTS) throw new Error('Filter list has too many domains.');
  }
  return domains;
}

async function readSource(title) {
  const response = await fetch('https://easylist.to/easylist/' + title.toLowerCase() + '.txt', {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(25_000)
  });
  if (!response.ok || !response.body) throw new Error(title + ' unavailable (HTTP ' + response.status + ').');

  // Bound decompressed bytes, even if Content-Length is absent or misleading.
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BYTES) {
      await reader.cancel();
      throw new Error(title + ' exceeds the size limit.');
    }
    text += decoder.decode(value, {stream: true});
  }
  text += decoder.decode();
  const header = text.slice(0, 512).split(/\r?\n/);
  if (!header[0].startsWith('[Adblock Plus ') || !header.includes('! Title: ' + title)
      || !header.some(line => /^! Version: \d{12}$/.test(line))) {
    throw new Error('Invalid ' + title + ' header.');
  }
  return parseDomains(text);
}

export async function download() {
  const [ads, trackers] = await Promise.all([readSource('EasyList'), readSource('EasyPrivacy')]);
  for (const host of ads) trackers.delete(host);
  if (ads.size < MIN_HOSTS || trackers.size < MIN_HOSTS) {
    throw new Error('Incomplete filter lists. Please retry later.');
  }
  return { ads: [...ads].sort(), trackers: [...trackers].sort(), updated: Date.now() };
}

export async function bundled() {
  const response = await fetch(chrome.runtime.getURL('data/domains.json'));
  if (!response.ok) throw new Error('Bundled filters unavailable.');
  return response.json();
}
