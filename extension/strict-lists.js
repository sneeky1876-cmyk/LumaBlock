import {parseDomains} from './filters.js'

// These feeds are never requested by the default download or bulk enable action.
export const strictLists = [
  ['pro.plus','Multi PRO++',180000,'Aggressive',
    'Blocks more telemetry and advertising infrastructure. Some sign-ins, embedded content and shopping features may fail.'],
  ['ultimate','Multi ULTIMATE',200000,'Very aggressive',
    'The broadest option. Location detection, social features and app services can break. Expect more CAPTCHAs on some sites.'],
  ['tif.medium','Threat Intelligence Feeds - medium',140000,'Security',
    'Blocks resources from additional threat feeds. Shared hosting may cause legitimate images, scripts or downloads to fail.'],
  ['native.tiktok.extended','TikTok Extended Tracker',500,'Privacy',
    'Restricts TikTok and ByteDance tracking. Embedded videos, analytics and sharing may stop working.'],
  ['blocklist-referral-native','Blocklist Referral',600,'Privacy',
    'Blocks affiliate and referral requests. Cashback, rewards and purchase attribution may fail.'],
  ['social','Social Networks',4000,'Very aggressive',
    'Restricts social network resources, including Facebook, Instagram and X. Social logins, feeds and embedded posts may stop working.']
].map(([id,title,min,risk,warning])=>({
  id,title,min,risk,warning,
  url:'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/'+id+'.txt',
  multi:id==='pro.plus'||id==='ultimate'
}))

export function strictSource(id) {
  const item=strictLists.find(source=>source.id===id)
  if (!item) throw Error('Unknown optional list.')
  return item
}

export function parseStrict(id,url,text) {
  const source=strictSource(id)
  const header="! Title: HaGeZi's "+source.title
  const lines=text.slice(0,1024).split(/\r?\n/)
  if (source.url!==url || !lines.some(line=>line===header || line.startsWith(header+' ')))
    throw Error('Unexpected filter source or title.')
  // Accept only plain hostname blocks. A feed cannot inject scriptlets or exceptions.
  const domains=[...parseDomains(text)]
  if (domains.length<source.min) throw Error('Incomplete optional filter list.')
  return {domains, third:[], allow:[], paths:[], cosmetics:{}, count:domains.length, skipped:0}
}
