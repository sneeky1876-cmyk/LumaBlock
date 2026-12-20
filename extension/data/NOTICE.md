# Filter data attribution

The EasyList authors (https://easylist.to/) created the original
[EasyList](https://easylist.to/easylist/easylist.txt) and
[EasyPrivacy](https://easylist.to/easylist/easyprivacy.txt) subscriptions.
VeltGuard uses both under the GNU General Public License, version 3 or later,
as permitted by the [upstream licence](https://easylist.to/pages/licence.html).
See the project LICENSE for the GNU GPL v3 text.

VeltGuard extracted plain domain rules, normalized hostnames, removed
duplicates and sorted them into the two arrays in domains.json. The file's
`updated` field records the modification date in milliseconds since the Unix
epoch (UTC). These subsets are distributed under the GNU GPL v3 or later,
without warranty. The transformation source is in extension/filters.js and
scripts/refresh.mjs in the VeltGuard source tree.


Additional subscriptions in version 0.2.0

- AdGuard Software Ltd. [Base](https://filters.adtidy.org/extension/chromium/filters/2.txt), [Mobile Ads](https://filters.adtidy.org/extension/chromium/filters/11.txt) and [Tracking Protection](https://filters.adtidy.org/extension/chromium/filters/3.txt) filters. [GPLv3](https://github.com/AdguardTeam/AdguardFilters/blob/master/LICENSE). Base includes EasyList.
- HaGeZi [Multi PRO](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/pro.txt). [GPLv3](https://github.com/hagezi/dns-blocklists/blob/main/LICENSE).
- Stephan van Ruth [oisd big](https://big.oisd.nl/). [GPLv3](https://github.com/sjhgvr/oisd/blob/main/LICENSE).

The same extraction, normalization and deduplication apply to these subscriptions. VeltGuard also preserves third-party-only domain rules from EasyList, EasyPrivacy and the three AdGuard feeds in separate arrays. The combined snapshot is distributed under GPLv3.

Version 0.4.0 adds HaGeZi’s [Fake](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/fake.txt) and [Pop-Up Ads](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/popupads.txt) under the same [GPLv3 license](https://github.com/hagezi/dns-blocklists/blob/main/LICENSE). The importer extracts and sorts plain domain rules, retaining scam entries independently of ad and tracker lists.

## Additional bundled sources in 0.18

The filter snapshot also includes normalized domain subsets from these projects. Exact download locations and the parser are in extension/filters.js.

- [AdGuard](https://github.com/AdguardTeam/AdguardFilters) Popups, Cookie Notices and [DNS filter](https://github.com/AdguardTeam/AdGuardSDNSFilter).
- [HaGeZi](https://github.com/hagezi/dns-blocklists) Threat Intelligence Feeds mini, Badware Hoster, Microsoft Tracker, Apple Tracker and Amazon Tracker.
- [Fanboy’s Annoyance List](https://easylist.to/easylist/fanboy-annoyance.txt) from the EasyList project.
- [Peter Lowe’s Ad and tracking server list](https://pgl.yoyo.org/adservers/).
- [uBlock Origin contributors](https://github.com/uBlockOrigin/uAssets) Privacy, Badware risks, Unbreak, Quick fixes, and Resource abuse filters (GPLv3).
- [HaGeZi](https://github.com/hagezi/dns-blocklists) Samsung Tracker and Xiaomi Tracker lists (GPLv3).
- [EasyList Germany](https://easylist.to/easylistgermany/easylistgermany.txt) from the EasyList project (GPLv3).
- [AdGuard Other Annoyances filter](https://github.com/AdguardTeam/AdguardFilters) (GPLv3).

## Optional strict feeds & bundled components (v0.26+)

- Optional opt-in [HaGeZi DNS Blocklists](https://github.com/hagezi/dns-blocklists) (Multi PRO++, Multi ULTIMATE, Threat Intelligence Feeds - medium, TikTok Extended Tracker, Blocklist Referral, Social Networks), downloaded only when explicitly enabled by the user (GPLv3).
- Bundled Twitch playlist replacement logic derived from [TwitchAdSolutions (VAFT)](https://github.com/Helli24/TwitchAdSolutions); see `TwitchAdSolutions-LICENSE.txt` for full license terms.

## Additional sources in 0.23 and 0.24

- [EasyList Germany](https://easylist.to/easylistgermany/easylistgermany.txt) from the EasyList project.
- [AdGuard Other Annoyances](https://filters.adtidy.org/extension/chromium/filters/21.txt) from AdGuard Software Ltd.
- [Unbreak](https://github.com/uBlockOrigin/uAssets/blob/master/filters/unbreak.txt) from uBlock Origin contributors.

The transformed data includes selected network paths, exceptions and cosmetic selectors. The build separates the source index into data/sources.json. See extension/filters.js and scripts/build.mjs for the transformations.
