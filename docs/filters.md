# Maintaining the filters

LumaBlock ships a snapshot of [EasyList](https://easylist.to/easylist/easylist.txt)
for advertising and [EasyPrivacy](https://easylist.to/easylist/easyprivacy.txt)
for tracking. Both are published by [the EasyList authors](https://easylist.to/).
See the [data notice](../extension/data/NOTICE.md) for attribution and licensing.

## What the importer supports

The importer accepts only lines of the form `||ads.example.org^`. A browser
domain match covers that hostname and its subdomains. The importer accepts ASCII
DNS labels including punycode, lowercases them, sorts the results and removes
duplicates. A host listed in both feeds belongs to ads. Subdomain overlaps can
still occur between feeds.

This is a subset of the original subscriptions. Paths, wildcards, regular
expressions, rule options, exceptions, HTML selectors and scriptlets are
ignored. A conditional entry like `||analytics.example.org^$third-party`
therefore contributes no domain. An exception on one page for an otherwise
blocked host will also be lost. Expect some missed requests and potential site
breakage. Allowlist an affected site while reviewing an issue.

## Network and validation

Updates request only the two fixed HTTPS addresses above. The server sees
normal connection metadata including the client's IP address. Fetch omits
cookies, the referrer and browsing history, rejects redirects and bypasses the
HTTP cache. No code from the subscriptions executes.

Each request has a 25-second timeout and a six MiB decompressed limit.
The loader checks the Adblock Plus header, title and version format and
requires 30,000 to 100,000 distinct hosts per category, with the upper limit
applied before cross-category deduplication. Either source failing rejects the
entire candidate. These checks detect many incomplete responses. They cannot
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
inspect both original feeds before changing the parser or thresholds. Commit
the reviewed snapshot with any parser changes. The extension and the refresh
script share the same download and parsing functions. Ordinary builds and the
filter unit tests work offline.
