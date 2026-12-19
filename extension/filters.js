const MAX_BYTES = 26 * 1024 * 1024;
const MAX_HOSTS = 400_000;
const adguard = 'https://filters.adtidy.org/extension/chromium/filters/'
export const sources = [
  ['EasyList','ads','https://easylist.to/easylist/easylist.txt',30000],
  ['EasyPrivacy','trackers','https://easylist.to/easylist/easyprivacy.txt',30000],
  ['AdGuard Base filter','ads',adguard+'2.txt',40000],
  ['AdGuard Mobile Ads filter','ads',adguard+'11.txt',500],
  ['AdGuard Tracking Protection filter','trackers',adguard+'3.txt',80000],
  ["HaGeZi's Multi PRO",'extended','https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/pro.txt',150000],
  ["HaGeZi's Fake",'scams','https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/fake.txt',4000],
  ["HaGeZi's Pop-Up Ads",'popupHosts','https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/popupads.txt',30000],
  ['oisd big','extended','https://big.oisd.nl/',150000]
]
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const RULE = /^\|\|([a-z0-9.-]{3,253})\^$/i;

// Never strip options, paths or exceptions to turn them into broader blocks.
export function parseDomains(text, thirdParty) {
  const domains = new Set();
  for (const line of text.split('\n')) {
    const rule = line.trim()
    const conditional = thirdParty && rule.endsWith('$third-party')
    const match = RULE.exec(conditional ? rule.slice(0,-'$third-party'.length) : rule);
    if (!match) continue;
    const domain = match[1].toLowerCase();
    const labels = domain.split('.');
    if (labels.length < 2 || !labels.every(label => LABEL.test(label))) continue;
    if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(labels.at(-1))) continue;
    if (conditional) thirdParty.add(domain)
    else domains.add(domain);
    if (domains.size + (thirdParty?.size || 0) > MAX_HOSTS) throw new Error('Filter list has too many domains.');
  }
  return domains;
}

async function readSource([title,category,url,min]) {
  const response = await fetch(url, {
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
  const header = text.slice(0, 1024).split(/\r?\n/)
  if (!header.some(line => line.startsWith('! Title: ' + title))) {
    throw new Error('Invalid ' + title + ' header.')
  }
  const third = new Set()
  const domains = parseDomains(text,third)
  if (domains.size < min) throw new Error('Incomplete ' + title + ' list.')
  return {title,category,domains,third}
}

export async function download() {
  const groups = {ads:new Set(),trackers:new Set(),extended:new Set(),scams:new Set(),popupHosts:new Set(),adsThird:new Set(),trackersThird:new Set()}
  const counts = {}
  // Limit peak memory from decompression and parsing.
  for (let i=0; i<sources.length; i+=2) {
    const pair = await Promise.all(sources.slice(i,i+2).map(readSource))
    for (const {title,category,domains,third} of pair) {
      counts[title] = domains.size + (groups[category+'Third'] ? third.size : 0)
      for (const host of domains) groups[category].add(host)
      if (groups[category+'Third']) for (const host of third) groups[category+'Third'].add(host)
    }
  }
  const result = {counts,updated:Date.now()}
  const seen = new Set()
  for (const [key,domains] of Object.entries(groups)) {
    result[key] = [...domains].filter(host=>key==='scams' || !seen.has(host)).sort()
    if (key==='ads' || key==='trackers') for (const host of domains) seen.add(host)
  }
  return result
}

export async function bundled() {
  const response = await fetch(chrome.runtime.getURL('data/domains.json'));
  if (!response.ok) throw new Error('Bundled filters unavailable.');
  return response.json();
}
