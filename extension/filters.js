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
  ["HaGeZi's Amazon Tracker",'trackers',hagezi+'native.amazon.txt',200],
  ['uBlock filters – Unbreak','unbreak',uassets+'unbreak.txt',0,'! Title: uBlock₀ filters – Unbreak'],
  ['uBlock filters – Quick fixes','unbreak',uassets+'quick-fixes.txt',0,'uBlock'],
  ['uBlock filters – Resource abuse','scams',uassets+'resource-abuse.txt',0,'uBlock'],
  ["HaGeZi's Samsung Tracker",'trackers',hagezi+'native.samsung.txt',50],
  ["HaGeZi's Xiaomi Tracker",'trackers',hagezi+'native.xiaomi.txt',50],
  ['EasyList Germany','ads','https://easylist.to/easylistgermany/easylistgermany.txt',0,'EasyList Germany'],
  ['AdGuard Other Annoyances filter','annoyances',adguard+'21.txt',0,'AdGuard Other Annoyances']
]
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const RULE = /^\|\|([a-z0-9.-]{3,253})\^$/i;
const THIRD = /\$(?:third-party|3p)$/i;
const DOC = /\$(?:all|doc|document)$/i;
const SUB_RES = {
  script:'script', image:'image', stylesheet:'stylesheet', css:'stylesheet',
  xmlhttprequest:'xmlhttprequest', xhr:'xmlhttprequest',
  subdocument:'sub_frame', frame:'sub_frame', media:'media', font:'font', ping:'ping'
};
const SUB_PATH = /^(\|\|[a-z0-9.-]{3,253}\/[^\s${}<>*]{2,140})(?:\$([a-z0-9,|.=~-]+))?$/i;
const SCOPED_ALLOW = /^@@\|\|([a-z0-9.-]{3,253})\^\$([a-z0-9,|.=~-]+)$/i;
const MAX_SUB_PATHS = 1200;
const MAX_SUB_PATHS_PER_SOURCE = 300;
const MAX_SCOPED_ALLOW = 1200;
const MAX_SCOPED_ALLOW_PER_SOURCE = 240;
const MAX_SITE_COSMETICS = 12000;
const MAX_SITE_COSMETICS_PER_SOURCE = 2500;
const UNSAFE_COSMETIC = /[{}\n\r<>@]|url\(|:(?:has-text|matches-css|matches-path|min-text-length|upward|xpath|remove|remove-attr|remove-class|style|watch-attr|others|shadow|is\(|has\()/i;

function validHost(domain) {
  const labels = domain.split('.');
  return labels.length >= 2 &&
    labels.every(label => LABEL.test(label)) &&
    /^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(labels.at(-1));
}

export function parseExtras(text, category, subPaths, scopedAllow, siteCosmetics, cosState, cosmeticExceptions) {
  const wantPaths = category === 'ads' || category === 'trackers';
  const wantCosmetics = Boolean(siteCosmetics) && (category === 'ads' || category === 'annoyances');
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line[0] === '!') continue;
    if (line.includes('#@#')) {
      if (cosmeticExceptions) {
        const idx = line.indexOf('#@#');
        if (idx > 0) {
          const sel = line.slice(idx + 3).trim();
          const hosts = line.slice(0, idx).split(',').map(h => h.trim().toLowerCase());
          if (sel && sel.length <= 140 && hosts.length <= 6 && hosts.every(h => h && !h.startsWith('~') && validHost(h))) {
            for (const h of hosts) (cosmeticExceptions[h] ??= new Set()).add(sel);
          }
        }
      }
      continue;
    }
    if (line.includes('##')) {
      if (!wantCosmetics || (cosState && cosState.count >= MAX_SITE_COSMETICS)) continue;
      if (line.includes('#@#') || line.includes('#?#') || line.includes('#$#') || line.includes('#%#')) continue;
      const idx = line.indexOf('##');
      if (idx <= 0) continue;
      const hostPart = line.slice(0, idx);
      const sel = line.slice(idx + 2).trim();
      if (!sel || sel.length > 140 || sel.startsWith('+js(') || sel.startsWith('^') || UNSAFE_COSMETIC.test(sel)) continue;
      const hosts = hostPart.split(',').map(h => h.trim().toLowerCase());
      if (hosts.length > 4 || hosts.some(h => !h || h.startsWith('~') || !validHost(h))) continue;
      for (const h of hosts) {
        if (cosState && cosState.count >= MAX_SITE_COSMETICS) break;
        const list = siteCosmetics[h] ??= [];
        if (list.length < 12 && !list.includes(sel)) {
          list.push(sel);
          if (cosState) cosState.count++;
        }
      }
      continue;
    }
    if (line.includes('#@#')) continue;
    if (scopedAllow && scopedAllow.length < MAX_SCOPED_ALLOW && line.startsWith('@@||')) {
      const m = SCOPED_ALLOW.exec(line);
      if (!m) continue;
      const domain = m[1].toLowerCase();
      if (!validHost(domain)) continue;
      const opts = m[2].toLowerCase().split(',');
      let topDomains = [], excludedTopDomains = [], resourceTypes = [], thirdParty = false, ok = true;
      for (const opt of opts) {
        if (opt.startsWith('domain=')) {
          for (const d of opt.slice(7).split('|')) {
            const negative = d.startsWith('~');
            const host = negative ? d.slice(1) : d;
            if (!validHost(host)) { ok = false; break; }
            (negative ? excludedTopDomains : topDomains).push(host);
          }
        } else if (Object.hasOwn(SUB_RES, opt)) {
          resourceTypes.push(SUB_RES[opt]);
        } else if (opt === '3p' || opt === 'third-party') {
          thirdParty = true;
        } else {
          ok = false; break;
        }
      }
      if (ok && topDomains.length && topDomains.length <= 10) {
        const entry = {domain, topDomains:[...new Set(topDomains)]};
        if (resourceTypes.length) entry.resourceTypes = [...new Set(resourceTypes)];
        if (excludedTopDomains.length) entry.excludedTopDomains = [...new Set(excludedTopDomains)];
        if (thirdParty) entry.thirdParty = true;
        scopedAllow.push(entry);
      }
      continue;
    }
    if (wantPaths && subPaths && subPaths.length < MAX_SUB_PATHS && line.startsWith('||') && line.includes('/')) {
      const m = SUB_PATH.exec(line);
      if (!m) continue;
      const urlFilter = m[1];
      const hostInPath = urlFilter.slice(2, urlFilter.indexOf('/')).toLowerCase();
      if (/[^\x21-\x7e]/.test(urlFilter) || !validHost(hostInPath)) continue;
      const opts = m[2] ? m[2].toLowerCase().split(',') : [];
      let thirdParty = false, ok = true, topDomains = [], excludedTopDomains = [], resourceTypes = [];
      for (const opt of opts) {
        if (!opt) { ok = false; break; }
        if (opt === 'third-party' || opt === '3p') thirdParty = true;
        else if (Object.hasOwn(SUB_RES, opt)) resourceTypes.push(SUB_RES[opt]);
        else if (opt.startsWith('domain=')) {
          for (const d of opt.slice(7).split('|')) {
            if (!d) { ok = false; break; }
            if (d.startsWith('~')) {
              const ex = d.slice(1);
              if (!validHost(ex)) { ok = false; break; }
              excludedTopDomains.push(ex);
            } else {
              if (!validHost(d)) { ok = false; break; }
              topDomains.push(d);
            }
          }
        } else { ok = false; break; }
      }
      if (ok && (resourceTypes.length || thirdParty || topDomains.length)) {
        const entry = {urlFilter, category};
        if (thirdParty) entry.thirdParty = true;
        if (resourceTypes.length) entry.resourceTypes = [...new Set(resourceTypes)];
        if (topDomains.length) entry.topDomains = [...new Set(topDomains)];
        if (excludedTopDomains.length) entry.excludedTopDomains = [...new Set(excludedTopDomains)];
        subPaths.push(entry);
      }
    }
  }
}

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
  const h = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (h === 'localhost' || h === '::1' || h === '::' || h === '0.0.0.0' || h.endsWith('.local') || h.endsWith('.internal') ||
      /^(?:0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(h) ||
      /^(?:fe[89ab][0-9a-f]:|f[cd][0-9a-f]{2}:|::ffff:)/i.test(h)) {
    throw new Error('Private or local network URLs are not allowed.')
  }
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
  const subPaths = []
  const scopedAllow = []
  const siteCosmetics = {}
  const cosmeticExceptions = {}
  const cosState = {count: 0}
  parseExtras(text, category, subPaths, scopedAllow, siteCosmetics, cosState, cosmeticExceptions)
  if (domains.size < min) throw new Error('Incomplete ' + title + ' list.')
  return {title,category,domains,third,allow,subPaths,scopedAllow,siteCosmetics,cosmeticExceptions}
}

export async function download() {
  const groups = {
    ads:new Set(), trackers:new Set(), extended:new Set(), scams:new Set(),
    popupHosts:new Set(), annoyances:new Set(), widgets:new Set(), unbreak:new Set(),
    adsThird:new Set(), trackersThird:new Set(), annoyancesThird:new Set(), allow:new Set()
  }
  const counts = {}
  const bySource = {}
  const allSubPaths = []
  const seenSubPaths = new Set()
  const allScopedAllow = []
  const seenScopedAllow = new Set()
  const allSiteCosmetics = {}
  const allCosmeticExceptions = {}
  const cosmeticsBySource = {}
  let totalCosmetics = 0
  // Limit peak memory from decompression and parsing.
  for (let i=0; i<sources.length; i+=2) {
    const pair = await Promise.all(sources.slice(i,i+2).map(readSource))
    for (const {title,category,domains,third,allow,subPaths,scopedAllow,siteCosmetics,cosmeticExceptions} of pair) {
      for (const [h, set] of Object.entries(cosmeticExceptions || {})) {
        const dest = allCosmeticExceptions[h] ??= new Set()
        for (const s of set) dest.add(s)
      }
      const hasThird = Boolean(groups[category+'Third']) || category === 'popupHosts'
      const dedupPaths = []
      for (const p of subPaths) {
        if (dedupPaths.length >= MAX_SUB_PATHS_PER_SOURCE || allSubPaths.length >= MAX_SUB_PATHS) break
        const k = JSON.stringify(p)
        if (!seenSubPaths.has(k)) {
          seenSubPaths.add(k)
          allSubPaths.push(p)
          dedupPaths.push(p)
        }
      }
      const dedupScoped = []
      const scopedCap = category === 'unbreak' ? 250 : MAX_SCOPED_ALLOW_PER_SOURCE
      for (const a of scopedAllow) {
        if (dedupScoped.length >= scopedCap || allScopedAllow.length >= MAX_SCOPED_ALLOW) break
        const k = JSON.stringify(a)
        if (!seenScopedAllow.has(k)) {
          seenScopedAllow.add(k)
          allScopedAllow.push(a)
          dedupScoped.push(a)
        }
      }
      const owned = cosmeticsBySource[title] = {}
      let addedCos = 0
      for (const [host, sels] of Object.entries(siteCosmetics || {})) {
        if (addedCos >= MAX_SITE_COSMETICS_PER_SOURCE || totalCosmetics >= MAX_SITE_COSMETICS) break
        const target = allSiteCosmetics[host] ??= []
        for (const sel of sels) {
          if (addedCos >= MAX_SITE_COSMETICS_PER_SOURCE || totalCosmetics >= MAX_SITE_COSMETICS || target.length >= 12) break
          ;(owned[host] ??= []).push(sel)
          if (!target.includes(sel)) {
            target.push(sel)
            totalCosmetics++
            addedCos++
          }
        }
      }
      counts[title] = category === 'unbreak'
        ? allow.size + dedupScoped.length
        : (category === 'popupHosts' ? new Set([...domains, ...third]).size : domains.size + (hasThird ? third.size : 0) + dedupPaths.length + addedCos)
      bySource[title] = {category, domains:[...domains], third:hasThird ? [...third] : [], allow:[...allow], subPaths:dedupPaths, scopedAllow:dedupScoped}
      for (const host of domains) groups[category]?.add(host)
      if (groups[category+'Third']) for (const host of third) groups[category+'Third'].add(host)
      else if (category === 'popupHosts') for (const host of third) groups.popupHosts.add(host)
      for (const host of allow) groups.allow.add(host)
    }
  }
  // Honor #@#-scoped cosmetic exceptions (e.g. from uBlock Unbreak and EasyList).
  for (const [host, exc] of Object.entries(allCosmeticExceptions)) {
    if (allSiteCosmetics[host]) {
      allSiteCosmetics[host] = allSiteCosmetics[host].filter(s => !exc.has(s))
      if (!allSiteCosmetics[host].length) delete allSiteCosmetics[host]
    }
    for (const owned of Object.values(cosmeticsBySource)) {
      if (owned[host]) {
        owned[host] = owned[host].filter(s => !exc.has(s))
        if (!owned[host].length) delete owned[host]
      }
    }
  }
  const result = {counts,bySource,subPaths:allSubPaths,scopedAllow:allScopedAllow,siteCosmetics:allSiteCosmetics,cosmeticsBySource,updated:Date.now()}
  const seen = new Set()
  for (const [key,domains] of Object.entries(groups)) {
    if (key === 'unbreak') continue
    result[key] = [...domains].filter(host=>key==='scams' || key==='allow' || !seen.has(host)).sort()
    if (key==='ads' || key==='trackers') for (const host of domains) seen.add(host)
  }
  return result
}

async function fetchBundledJson(name) {
  try {
    const gz = await fetch(chrome.runtime.getURL('data/' + name + '.gz'));
    if (gz.ok && gz.body) {
      return await new Response(gz.body.pipeThrough(new DecompressionStream('gzip'))).json();
    }
  } catch {}
  const response = await fetch(chrome.runtime.getURL('data/' + name));
  if (!response.ok) throw new Error('Bundled filters unavailable.');
  return response.json();
}

const POOL_KEYS = [
  'ads', 'trackers', 'extended', 'scams', 'popupHosts', 'annoyances',
  'adsThird', 'trackersThird', 'annoyancesThird', 'allow'
];

function unpackBySource(raw, data) {
  if (!raw || raw.v !== 2 || !raw.sources) return raw;
  const pool = [];
  const seen = new Set();
  for (const key of POOL_KEYS) {
    for (const d of data[key] || []) {
      if (!seen.has(d)) { seen.add(d); pool.push(d); }
    }
  }
  for (const d of raw.extras || []) pool.push(d);
  const decodeArr = deltas => {
    const out = [];
    let cur = 0;
    for (const delta of deltas || []) {
      cur += delta;
      if (pool[cur] !== undefined) out.push(pool[cur]);
    }
    return out;
  };
  const bySource = {};
  for (const [title, entry] of Object.entries(raw.sources)) {
    bySource[title] = {
      category: entry.category,
      domains: decodeArr(entry.d),
      third: decodeArr(entry.t),
      allow: decodeArr(entry.a),
      subPaths: entry.subPaths || [],
      scopedAllow: entry.scopedAllow || []
    };
  }
  return bySource;
}

export async function bundled(needSources = true) {
  const data = await fetchBundledJson('domains.json');
  if (needSources && !data.bySource) {
    try {
      const raw = await fetchBundledJson('sources.json');
      data.bySource = unpackBySource(raw, data);
    } catch {
      throw Error('Bundled source index unavailable.');
    }
  }
  return data;
}
