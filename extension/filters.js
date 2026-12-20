const MAX_BYTES = 26 * 1024 * 1024;
const MAX_HOSTS = 400_000;
const adguard = 'https://filters.adtidy.org/extension/chromium/filters/'
const hagezi = 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/'
const uassets = 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/'
export const sources = [
  ['EasyList','ads','https://easylist.to/easylist/easylist.txt',30000],
  ['EasyPrivacy','trackers','https://easylist.to/easylist/easyprivacy.txt',30000],
  ['AdGuard Base filter','ads',adguard+'2.txt',40000],
  ['AdGuard Mobile Ads filter','ads',adguard+'11.txt',500],
  ['AdGuard Tracking Protection filter','trackers',adguard+'3.txt',80000],
  ['AdGuard DNS filter','extended','https://adguardteam.github.io/AdGuardSDNSFilter/Filters/filter.txt',30000],
  ["HaGeZi's Multi PRO",'extended',hagezi+'pro.txt',150000],
  ["HaGeZi's Fake",'scams',hagezi+'fake.txt',4000],
  ["HaGeZi's Threat Intelligence Feeds - mini",'scams',hagezi+'tif.mini.txt',10000],
  ["HaGeZi's Badware Hoster",'scams',hagezi+'hoster.txt',400],
  ["HaGeZi's Pop-Up Ads",'popupHosts',hagezi+'popupads.txt',30000],
  ['oisd big','extended','https://big.oisd.nl/',150000],
  ['AdGuard Popups filter','popupHosts',adguard+'19.txt',80],
  ["Fanboy's Annoyance List",'annoyances','https://easylist.to/easylist/fanboy-annoyance.txt',150],
  ["HaGeZi's Microsoft Tracker",'trackers',hagezi+'native.winoffice.txt',200],
  ["Peter Lowe's Ad and tracking server list",'ads','https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=1&mimetype=plaintext',2500,'https://pgl.yoyo.org/adservers/'],
  ['uBlock filters – Privacy','trackers',uassets+'privacy.txt',50],
  ['uBlock filters – Badware risks','scams',uassets+'badware.txt',1500,'! Title: uBlock₀ filters – Badware risks'],
  ['AdGuard Cookie Notices filter','annoyances',adguard+'18.txt',50],
  ["HaGeZi's Apple Tracker",'trackers',hagezi+'native.apple.txt',50],
  ["HaGeZi's Amazon Tracker",'trackers',hagezi+'native.amazon.txt',200]
]
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const RULE = /^\|\|([a-z0-9.-]{3,253})\^$/i;
const THIRD = /\$(?:third-party|3p)$/i;
const DOC = /\$(?:all|doc|document)$/i;

// Never strip options, paths or exceptions to turn them into broader blocks.
export function parseDomains(text, thirdParty, allow, includeDoc = false) {
  const domains = new Set();
  for (const line of text.split('\n')) {
    const rule = line.trim()
    const isException = allow && rule.startsWith('@@')
    const body = isException ? rule.slice(2) : rule
    const conditional = !isException && thirdParty && THIRD.test(body)
    const docRule = !isException && !conditional && includeDoc && DOC.test(body)
    const target = conditional ? body.replace(THIRD, '') : docRule ? body.replace(DOC, '') : body
    const match = RULE.exec(target);
    if (!match) continue;
    const domain = match[1].toLowerCase();
    const labels = domain.split('.');
    if (labels.length < 2 || !labels.every(label => LABEL.test(label))) continue;
    if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(labels.at(-1))) continue;
    if (isException) allow.add(domain)
    else if (conditional) thirdParty.add(domain)
    else domains.add(domain);
    if (domains.size + (thirdParty?.size || 0) + (allow?.size || 0) > MAX_HOSTS) throw new Error('Filter list has too many domains.');
  }
  return domains;
}

export async function fetchList(url, maxBytes = 8 * 1024 * 1024, title = 'Filter list') {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:') throw new Error('Use an HTTPS URL.')
  const response = await fetch(parsed.href, {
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
    if (bytes > maxBytes) {
      await reader.cancel();
      throw new Error(title + ' exceeds the size limit.');
    }
    text += decoder.decode(value, {stream: true});
  }
  return text + decoder.decode();
}

async function readSource([title,category,url,min,altHeader]) {
  const text = await fetchList(url, MAX_BYTES, title);
  const header = text.slice(0, 1024).split(/\r?\n/)
  const validHeader = header.some(line =>
    line.startsWith('! Title: ' + title) ||
    (altHeader && line.startsWith('!') && line.includes(altHeader))
  )
  if (!validHeader) {
    throw new Error('Invalid ' + title + ' header.')
  }
  const third = new Set()
  const allow = new Set()
  const domains = parseDomains(text,third,allow,category==='scams')
  if (domains.size < min) throw new Error('Incomplete ' + title + ' list.')
  return {title,category,domains,third,allow}
}

export async function download() {
  const groups = {
    ads:new Set(), trackers:new Set(), extended:new Set(), scams:new Set(),
    popupHosts:new Set(), annoyances:new Set(), widgets:new Set(),
    adsThird:new Set(), trackersThird:new Set(), annoyancesThird:new Set(), allow:new Set()
  }
  const counts = {}
  const bySource = {}
  // Limit peak memory from decompression and parsing.
  for (let i=0; i<sources.length; i+=2) {
    const pair = await Promise.all(sources.slice(i,i+2).map(readSource))
    for (const {title,category,domains,third,allow} of pair) {
      const hasThird = Boolean(groups[category+'Third']) || category === 'popupHosts'
      counts[title] = category === 'popupHosts' ? new Set([...domains, ...third]).size : domains.size + (hasThird ? third.size : 0)
      bySource[title] = {category, domains:[...domains], third:hasThird ? [...third] : [], allow:[...allow]}
      for (const host of domains) groups[category].add(host)
      if (groups[category+'Third']) for (const host of third) groups[category+'Third'].add(host)
      else if (category === 'popupHosts') for (const host of third) groups.popupHosts.add(host)
      for (const host of allow) groups.allow.add(host)
    }
  }
  const result = {counts,bySource,updated:Date.now()}
  const seen = new Set()
  for (const [key,domains] of Object.entries(groups)) {
    result[key] = [...domains].filter(host=>key==='scams' || key==='allow' || !seen.has(host)).sort()
    if (key==='ads' || key==='trackers') for (const host of domains) seen.add(host)
  }
  return result
}

export async function bundled() {
  const response = await fetch(chrome.runtime.getURL('data/domains.json'));
  if (!response.ok) throw new Error('Bundled filters unavailable.');
  return response.json();
}
