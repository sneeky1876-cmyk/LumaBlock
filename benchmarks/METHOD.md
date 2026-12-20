# How to reproduce this comparison

Use a Windows machine with Node 24, npm, OpenSSL, curl.exe and Windows tar available on PATH. Run the following in the repository root in a fresh checkout. The report commands replace the checked-in snapshots locally. Budget several minutes, a few hundred MB of network traffic or more, and close heavy applications before timing.

```powershell
npm ci
npx playwright install chromium
npm run pack:store
npm run bench:download
npm run bench:local
npm run bench:live
npm run bench:report
```

[Download script](download.mjs) fetches public CRX3 packages over HTTPS from Google's update service into ignored output/lab. It extracts the ZIP payload without store metadata. Use a clean folder for new versions. The harness launches these packages unpacked, outside the user's browser profile. The published [local results](local.json) include archive hashes and versions. Google serves current releases, so re-running later can select different versions. To repeat a historical run, retain the original CRX files and extracted directories locally. VeltGuard uses dist/VeltGuard-store, with debug feedback removed. Original CRX files and private test certificates stay out of Git.

## Products

Google Chrome Web Store package links for [uBlock Origin Lite](https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh), [Ghostery](https://chromewebstore.google.com/detail/ghostery-adblocker-for-pr/mlomiejdfkolichcflejclcbmpeaniij), [AdGuard](https://chromewebstore.google.com/detail/adguard-adblocker/bgnkhhnnamicmpeenaelnjfhikgbkllg), [DuckDuckGo](https://chromewebstore.google.com/detail/duckduckgo-search-tracker/bkdgflcldnnnapblkhphbgpggdiikppg) and [Adblock Plus](https://chromewebstore.google.com/detail/adblock-plus-free-ad-bloc/cfhdojbkjhnklbpkdaibdccddilifddb). Competitor packages remain under their publishers' licenses and are not redistributed.

The report generator writes a self-contained HTML dashboard into dist, and creates the Markdown, SVG plots and [per-probe CSV](checks.csv) here. A value of 1 in the CSV indicates a positive protection outcome or, for integrity probes, preserved content. The public website runs are separate. The supplemental live batch and online initialization checks ran concurrently on the test PC. All local timing measurements finished before this batch.

## Reading the matrix and frontier

The matrix shows five products. The supporting tables and downloadable dashboard retain Adblock Plus and the control. For the main index, use 172 protection probes and keep 20 integrity checks separate. Highlighting uses the first number in each row, with lower values preferred for time, heap and archive size. Ties share the highlight.

The plot pairs the initialized protection index with the offline worker heap. Each coordinate uses a mean of two profiles. [Minimal setup](minimal-primed.json) and [Minimal memory](minimal.json) were measured separately using the same 0.31.4 build. The harness applies the Minimal settings, verifies the saved values and runs the same probes. The size of the difference between two heap snapshots should not be interpreted as a consistent memory advantage. The default comparison covers 140 timed loads. The extra preset adds 20 timed loads. To reproduce the exact historical extension build, use the 0.31.4 release ZIP in dist/VeltGuard-store and retain the original ZIP as dist/VeltGuard-v0.31.4-store.zip instead of packing the latest source.

## Test boundaries

- Seven configurations share one Playwright Chromium version, en-US locale, 1440 × 900 viewport and headless mode. No imported settings, sign-in or interaction with onboarding prompts. Each pass uses a fresh temporary profile. Installation tabs close after a 5.5 second settling window. Worker discovery and manifest version are checked. Local snapshots record enabled static set and dynamic rule counts both before and after the probes. A worker can still be initializing or downloading lists. Defaults observed in this setup may differ from a configured daily browser.
- uBlock Origin Lite is the MV3 product. Full uBlock Origin would require a different browser or an older Chromium engine. Mixing engines would confound this comparison. No optional mode or permission upgrades were applied. DuckDuckGo has a different product scope from a dedicated ad blocker.
- The extension author selected the probes and weights. These are descriptive engineering measurements, with small samples, correlated hosts and possible list overlap. No independent audit, geographic replication or statistical significance is implied. The screenshots supplied design references only.

## Two installation conditions

The primary matrix uses [online initialization](primed.json). After observing different rule counts in live and offline sessions, we added this check for all products. Each temporary profile launches online for the standard settling window plus 15 seconds, with a queue of at most three browsers. The browser exits, then restarts with that same profile on loopback. No synthetic test host is contacted during setup. We record enabled static sets and dynamic rules before closing and on restart. A fixed delay cannot guarantee that a product completed downloading every list.

The [offline cold install](local.json) starts without external network access, and uses the packaged lists. Only this condition includes timings, heap and startup. It runs one browser at a time and measures speed before protection. A blocker with fewer filters available offline can have less work to do. Do not combine online protection and offline speed into one ranking.

## Local checks and weighting

[Fixtures](cases.mjs) and [runner](local.mjs) use a private HTTPS server bound to 127.0.0.1. Chromium maps all hosts to that server for this phase only. HSTS hosts keep HTTPS. No actual miner, ad script or credential is sent to a listed host. The server serves inert comments for resource probes. We never install a root certificate. Full checks run twice in reverse order. A no-blocker pass must have zero positive protections and full integrity. The report stops on a failed control.

| Group | Probes | Weight | Test |
|---|---:|---:|---|
| Ad delivery | 50 | 25% | Display, bid and video ad URLs |
| Trackers | 50 | 25% | Analytics, marketing, telemetry and session replay |
| Mining | 20 | 12% | Historical host and URL patterns, including alternate names |
| First-party paths | 15 | 10% | Script URLs at publisher.test |
| Cosmetics | 20 | 12% | 15 ad and 5 cookie placeholders |
| Privacy | 12 | 10% | GPC header and JS signal, Referer and Sec-CH-UA absence, six tracking parameters, beacon and pixel |
| Interruptions | 5 | 6% | Automatic window, synthetic targeted link and three overlay placeholders |
| Integrity | 20 | Separate | 15 reachable legitimate URL patterns and 5 visible content controls |

The index sums each group's hit fraction multiplied by its weight in percentage points, averaged over both profiles. No contribution from speed, integrity or live visits. The unweighted total helps show sensitivity to weighting.

- Network hits mean the original host and path did not reach the server. Blocks, surrogates and redirects can all qualify. URLs are requested as scripts for consistency, even for mixed-use hosts. A script can fail for reasons other than blocking. Integrity checks network reachability and visibility, not usable payments or sign-ins. Some analytics services may be desired by visitors. Historical miner domains are a legacy regression set, not a current threat intelligence evaluation.
- The first-party set does not perform CNAME resolution. The synthetic ads do not measure YouTube, Twitch or Spotify playback. A hidden cookie banner does not imply consent was rejected. The privacy probe checks specific signals, not anonymity or fingerprint uniqueness. Six tracking keys share a single navigation with a retained control parameter.
- Visibility uses checkVisibility plus height after a settling period. The two window tests use timers, an 850 ms observation window and Chromium's automation defaults. The interruption set does not establish anti-adblock stealth. Outcomes are boolean arrays in fixture order in local.json.
- Each fresh profile loads a publisher page and a clean page. Both contain 400 articles and 32 deferred scripts. The publisher mixes 8 advertising, 8 tracking and 16 other URLs plus placeholders. Clean uses first-party modules without the placeholders. Per scenario we discard one warm-up, measure five new tabs, repeat with the second profile and report mean ± sample standard deviation over ten. No artificial WAN latency or real ad code. Blocking saves little execution work here, so overhead can dominate.
- Load is Navigation Timing loadEventEnd. CPU is DevTools Performance TaskDuration in threadTicks from enabling metrics on a fresh tab through load. It includes renderer work and instrumentation, excludes separate processes and is not whole-system CPU. Browser startup ends at worker discovery (browser return for control), before the settling delay. It does not time full list compilation. Heap is worker JS used bytes after forced garbage collection on the two warmed profiles, excluding browser, native rules, GPU and content scripts. File sizes are logical byte sums and the same tar ZIP compression for every extracted tree. Original archive sizes are given separately.

## Public website visits

[Live runner](live.mjs) contacts public websites and their embedded third parties using the normal network and certificate validation. Sites can observe the test machine's public IP. No login, consent action, clicking, playback verification or form submission. Only hostnames, measurements and status flags are persisted. The first 12 sites run one browser at a time. The supplemental 12 run in a queue of up to three browsers to widen coverage after several sites in wave one returned interstitials or non-200 responses. Each browser opens batches of three pages with cache disabled. Product dispatch order reverses in pass two. A 12 second commit timeout and 5.5 second observation window follow each navigation attempt.

Each matched site must have 14 usable visits. We require HTTP 200, at least 500 visible text characters, DOMContentLoaded recorded, no measurement error and no obvious challenge in the title. This conservative rule can exclude slow or sparse pages and cannot catch every consent wall. All attempted visits and failures remain public. The per-site table includes partial results. A separate pairwise comparison uses only identical site and round pairs usable under both the product and control. Its populations differ by product.

Live data counts HTTPS attempts, browser-reported ERR_BLOCKED_BY_CLIENT failures and encoded bytes from completed CDP requests on the page target. Subframes in separate processes, unfinished transfers, cosmetic filtering and replacement scripts can escape these metrics. More failures can mean retries. Fewer bytes can mean missing content. Live timing depends on bandwidth, content changes and concurrent pages. No live result contributes to the weighted score.
