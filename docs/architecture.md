# Architecture

## Build variants

VeltGuard retains the original LumaBlock directory name. Both builds use scripts/pack-data.mjs to gzip the merged rules and delta-encode per-source indices in data/domains.json.gz and data/sources.json.gz. The development build retains declarativeNetRequestFeedback for the request log. The store build removes it, so detailed rule-match events may be unavailable. [Benchmark runs](../benchmarks/) use the store package and external browser measurements.

## Request path

Chrome owns matching through [declarativeNetRequest](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest). The worker compiles dynamic domain arrays plus individually scoped path and exception rules. These persist across worker suspension. No JS callback decides whether a request proceeds. There is no request body interception or page polling.

| Rule ID | Class | Priority |
| --- | --- | --- |
| 7 | Extended mixed lists | 2 |
| 1, 6 and 8 | Ads, third-party and Twitch rules | 3 |
| 2, 5 and tracker paths | Trackers | 4 |
| 3 | User-defined destinations | 5 |
| Site firewall | Third-party block / allow | 5 / 6 |

Rule 9 redirects listed scam sites to a local warning page unless explicitly trusted. Rule 10 blocks third-party popup hosts. Every subresource block excludes main-frame navigations and allowlisted top-level domains. Subframes inherit the top-level site's exception. Chrome picks the highest-priority matching block. Custom rules therefore win for counting. The supplement covers selected ad networks and analytics services only on third-party requests. Its domains are separate from subscription counts.

## Configuration and recovery

The worker is the single writer. UI pages request state or send a validated settings patch, reset, or update. Only messages from the extension UI can issue these commands. The popup asks the tab's isolated content script for its hostname through the worker. The worker does not persist the response. Isolated scripts relay intervention reports and apply settings to page hooks.

Installation and browser startup reconcile local preferences, the cached lists and the bundled snapshot. The newer compatible snapshot wins. The packaged seed is read directly from the extension. Only downloaded updates require compressed cache copies. Builds split the merged list from the per-source domain index to avoid parsing duplicate data at install. Site CSS is partitioned into local storage buckets. A serialized queue orders preference mutations, filter replacements and statistics writes. Theme and page-only changes bypass rule recompilation. Single site firewall edits replace just the site rules and roll back on storage failure. Dynamic rules are replaced in one atomic Chrome operation. The cache and preferences are saved afterwards. If storage rejects that write, the worker attempts to reinstall the previous rules. These two APIs have no shared transaction. A crash between writes may leave a temporary mismatch until startup.

An alarm checks age every six hours. A refresh downloads the configured lists outside the queue and re-reads current settings before applying the candidate. Concurrent downloads share one promise. A failed candidate leaves the prior rules in place and exposes the error for retry. The [filter guide](filters.md) documents validation and coverage.

## Statistics and rendering

Match events are classified by rule ID. Bounded batches keep up to 200 recent session entries and 50 details per tab after each flush. Third-party resource blocks (IDs 31–34) count as custom rules. Domains-only mode omits URLs. Counts-only mode skips history writes and retains totals. Each tab has its own request history key, so a flush only loads and writes details for affected tabs. Every 250 ms while active, the worker persists aggregate lifetime and daily counts in local storage and tab totals in session storage. The most recent 30 active local dates are retained. The UI displays seven calendar days and reacts to storage changes. Closing a tab removes its session counter and request details. An abrupt shutdown may lose the current batch.

A visible element picker connects to the worker through a tab-specific port. The worker draws the toolbar target only while connected, then restores the standard icon. Settings initializes the advanced editor on first use.

Shared HTML, CSS and JavaScript live under ui/. The page scripts are separate from the network and settings logic. See [page protection](content.md) for timing, trust boundaries and compatibility limits. The [Twitch beta](twitch.md) is isolated to Twitch pages. Future player-specific features should use independent, host-scoped modules with their own settings, cleanup and playback tests.
