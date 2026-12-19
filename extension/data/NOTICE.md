# Filter data attribution

The EasyList authors (https://easylist.to/) created the original
[EasyList](https://easylist.to/easylist/easylist.txt) and
[EasyPrivacy](https://easylist.to/easylist/easyprivacy.txt) subscriptions.
LumaBlock uses both under the GNU General Public License, version 3 or later,
as permitted by the [upstream licence](https://easylist.to/pages/licence.html).
See the project LICENSE for the GNU GPL v3 text.

LumaBlock extracted plain domain rules, normalized hostnames, removed
duplicates and sorted them into the two arrays in domains.json. The file's
`updated` field records the modification date in milliseconds since the Unix
epoch (UTC). These subsets are distributed under the GNU GPL v3 or later,
without warranty. The transformation source is in extension/filters.js and
scripts/refresh.mjs in the LumaBlock source tree.
