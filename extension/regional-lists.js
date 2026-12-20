// Opt-in regional & language filter lists downloaded on demand.
// Kept off by default so they consume zero RAM and zero DNR slots until enabled.
const adguard = 'https://filters.adtidy.org/extension/chromium/filters/'

export const regionalLists = [
  ['fra-0', 'FR', 'French', 'Liste FR', 'https://easylist-downloads.adblockplus.org/liste_fr.txt'],
  ['spa-0', 'ES', 'Spanish', 'EasyList Spanish', 'https://easylist-downloads.adblockplus.org/easylistspanish.txt'],
  ['ita-0', 'IT', 'Italian', 'EasyList Italy', 'https://easylist-downloads.adblockplus.org/easylistitaly.txt'],
  ['nld-0', 'NL', 'Dutch', 'EasyList Dutch', 'https://easylist-downloads.adblockplus.org/easylistdutch.txt'],
  ['pol-0', 'PL', 'Polish', 'EasyList Polish', 'https://easylist-downloads.adblockplus.org/easylistpolish.txt'],
  ['rus-0', 'RU', 'Russian', 'RU AdList', 'https://easylist-downloads.adblockplus.org/advblock.txt'],
  ['chn-0', 'ZH', 'Chinese', 'EasyList China', 'https://easylist-downloads.adblockplus.org/easylistchina.txt'],
  ['jpn-0', 'JA', 'Japanese', 'AdGuard Japanese filter', adguard + '7.txt'],
  ['kor-1', 'KO', 'Korean', 'List-KR', 'https://cdn.jsdelivr.net/gh/List-KR/List-KR@latest/filter-AdGuard.txt'],
  ['por-0', 'PT', 'Portuguese', 'EasyList Portuguese', 'https://easylist-downloads.adblockplus.org/easylistportuguese.txt'],
  ['ara-0', 'AR', 'Arabic', 'Liste AR', 'https://easylist-downloads.adblockplus.org/Liste_AR.txt'],
  ['tur-0', 'TR', 'Turkish', 'AdGuard Turkish filter', adguard + '13.txt'],
  ['cze-0', 'CS', 'Czech & Slovak', 'EasyList Czech and Slovak', 'https://raw.githubusercontent.com/tomasko126/easylistczechandslovak/master/filters.txt'],
  ['isr-0', 'HE', 'Hebrew', 'EasyList Hebrew', 'https://raw.githubusercontent.com/easylist/EasyListHebrew/master/EasyListHebrew.txt'],
  ['fin-0', 'FI', 'Finnish', 'Adblock List for Finland', 'https://raw.githubusercontent.com/finnish-easylist-addition/finnish-easylist-addition/gh-pages/Finland_adb.txt'],
  ['swe-1', 'SV', 'Swedish', "Frellwit's Swedish Filter", 'https://raw.githubusercontent.com/lassekongo83/Frellwits-filter-lists/master/Frellwits-Swedish-Filter.txt'],
  ['nor-0', 'NO', 'Nordic', "Dandelion Sprout's Nordic Filters", 'https://raw.githubusercontent.com/DandelionSprout/adfilt/master/NorwegianExperimentalList%20alternate%20versions/NordicFiltersABP-Inclusion.txt'],
  ['hun-0', 'HU', 'Hungarian', 'hufilter', 'https://cdn.jsdelivr.net/gh/hufilter/hufilter@gh-pages/hufilter-ublock.txt'],
  ['rou-1', 'RO', 'Romanian', 'ROList', 'https://www.zoso.ro/pages/rolist.txt'],
  ['grc-0', 'EL', 'Greek', 'Greek AdBlock Filter', 'https://www.void.gr/kargig/void-gr-filters.txt'],
  ['bgr-0', 'BG', 'Bulgarian', 'Bulgarian Adblock list', 'https://stanev.org/abp/adblock_bg.txt'],
  ['vie-1', 'VI', 'Vietnamese', 'ABPVN List', 'https://raw.githubusercontent.com/abpvn/abpvn/master/filter/abpvn_ublock.txt'],
  ['idn-0', 'ID', 'Indonesian', 'ABPindo', 'https://raw.githubusercontent.com/ABPindo/indonesianadblockrules/master/subscriptions/abpindo.txt'],
  ['irn-0', 'FA', 'Persian', 'PersianBlocker', 'https://raw.githubusercontent.com/MasterKia/PersianBlocker/main/PersianBlocker.txt'],
  ['ukr-0', 'UK', 'Ukrainian', 'AdGuard Ukrainian filter', adguard + '23.txt'],
  ['ind-0', 'IN', 'Indian', 'IndianList', 'https://easylist-downloads.adblockplus.org/indianlist.txt']
].map(([id, code, region, title, url]) => ({id, code, region, title, url}))

export function regionalSource(id) {
  const item = regionalLists.find(source => source.id === id)
  if (!item) throw Error('Unknown regional filter list.')
  return item
}
