# Maintaining the filters

LumaBlock ships a snapshot of [EasyList](https://easylist.to/easylist/easylist.txt)
for advertising and [EasyPrivacy](https://easylist.to/easylist/easyprivacy.txt)
for tracking, plus AdGuard Base, Mobile Ads and Tracking Protection, HaGeZi Multi PRO, Fake, Pop-Up Ads and oisd big. Both are published by [the EasyList authors](https://easylist.to/).
See the [data notice](../extension/data/NOTICE.md) for attribution and licensing.

## What the importer supports

The importer accepts `||ads.example.org^` and, for EasyList, EasyPrivacy and AdGuard, `||ads.example.org^$third-party`. A browser
domain match covers that hostname and its subdomains. The importer accepts ASCII
DNS labels including punycode, lowercases them, sorts the results and removes
duplicates. A host listed in both feeds belongs to ads. Subdomain overlaps can
still occur between feeds.

Built-in feeds also provide selected typed path rules, host exceptions,
site-scoped exceptions and site-specific CSS. The merged limits are 1,200 paths,
1,200 scoped allows and 12,000 site selectors. Each feed has its own cap.
Unsupported modifiers are skipped. Disabling a feed rebuilds the active CSS
buckets and network selection. A rule present in several feeds can still apply.

Custom files support a subset of uBO syntax, including typed path exceptions,
generic and scoped cosmetic rules, negative domains, text filters and a limited
set of built-in scriptlets. The implementation is in extension/imports.js.
For example, these three lines hide a class, make one site exempt and select
sponsored cards on another site.

```text
##.sponsored-panel
shop.example#@#.sponsored-panel
news.example##.card:has-text(Sponsored)
```

Pausing removes extension-owned styles and restores eligible DOM changes.
Reload to replay page initialization, skipped timers or suppressed listeners.
Site overrides are the quickest way to diagnose a broken third-party embed.

## Optional advanced lists

The six entries in extension/strict-lists.js are selected individually. Veyl fetches
only selected feeds from HaGeZi over HTTPS. Each must match its expected URL,
title and minimum domain count. Only plain hostname blocks are accepted. A failed
refresh retains the prior data and displays an error on the affected list.
The 12 MiB limit applies to these known feeds. Custom uploads retain their 8 MiB limit.

The optional lists use rule 47 for subresources. Site pauses, user exceptions
and normal unbreak rules take priority. Selecting a different optional Multi
tier replaces the previous tier after successful validation. Existing built-in
list settings stay unchanged. Counts overlap across feeds and do not represent
additional unique blocks. The data is fetched on demand and is not shipped in the ZIP.

## Network and validation

Updates request the 24 fixed URLs listed in extension/filters.js. The server sees
normal connection metadata including the client's IP address. Fetch omits
cookies, the referrer and browsing history, rejects redirects and bypasses the
HTTP cache. No code from the subscriptions executes.

Each request has a 25-second timeout and a 26 MiB decompressed limit.
The loader checks the list title, a per-source minimum from 0 to 150,000 domains and a maximum of 400,000 entries per source. A failure rejects the entire candidate. Chrome checks every six hours for a snapshot older than the interval selected in Preferences (24 hours by default) and retains the previous rules on failure. The worker compresses the accepted JSON with gzip before writing to local storage. These checks detect many incomplete responses. They cannot
guarantee the upstream host selection is correct or detect all stale responses.
Trust rests on the HTTPS publisher. The update timestamp is the local
processing time.

## Refresh the shipped snapshot

From the project root, run the following with Node.js and internet access.

```sh
node scripts/refresh.mjs
node --test tests/filters.test.js
git diff --stat -- extension/data/domains.json
git diff -- extension/data/domains.json
```

Review additions and removals, especially short domains and shared hosting
providers. If an upstream format change or unusual count trips validation,
inspect the affected feeds before changing the parser or thresholds. Commit
the reviewed snapshot with any parser changes. The extension and the refresh
script share the same download and parsing functions. Ordinary builds and the
filter unit tests work offline.
