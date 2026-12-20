# LumaBlock 0.24 comparison notes

These are development measurements on Windows. The request tests replayed URLs against a local HTTPS origin with all names resolved to loopback. A response replaced locally by a surrogate counts as prevented from contacting the original server. These results do not measure ads seen on live sites.

| Check | 0.23 | 0.24 | uBO Lite | uBO full |
| --- | ---: | ---: | ---: | ---: |
| 482 legacy fetch URLs prevented | 470 | 470 | 345 | 345 |
| 482 legacy script URLs prevented | 470 | 470 | 353 | 353 |
| 352 DuckDuckGo tracker probes prevented | 284 | 284 | 257 | 256 |
| Neutral control URLs allowed out of 20 | 20 | 20 | 20 | 20 |
| Mixed-use services blocked out of 10 | 6 | 6 | 1 | 1 |
| Generic ad-like elements hidden out of 30 | 16 | 22 | 0 Optimal, 16 Complete | 17 |
| Initial whole-browser private memory in MiB | 710 | 356 | 353 | 372 |
| Settled five-tab private memory in MiB | 429 | 420 | 459 | 396 |
| CPU seconds during the 532 fetch requests | 0.363 | 0.396 | 0.626 | 0.878 |

LumaBlock and Lite 2026.1218.1630 used Chromium 161. Full 1.77.4 required Chromium 136. Full and 0.23 measurements and the Lite request tests came from the earlier comparison. Lite memory was remeasured alongside 0.24. Browser differences, scheduling, and different numbers of network deliveries limit CPU comparisons. CPU values are individual samples. Private memory is an average of two fresh-profile runs, sampled a few seconds after launch and after settling. It includes the browser and renderer processes. It does not report peak allocation or extension-only RAM.

The [DuckDuckGo dataset](https://github.com/duckduckgo/tracker-blocklists/tree/d1cb6b9c3a5e232a04a0e516457a15b7d659fc7e) sample uses default-block entries. The cosmetic fixture informed the new selectors, so it only measures regression coverage. The mixed-use sample includes social SDKs, consent tools, diagnostics and chat widgets. A blocked service can prevent tracking or break a feature.

The main remaining gaps are site compatibility on unseen sites, the full uBO filter language and rule diagnostics, and evidence from live ad breaks. The Twitch fixture exercises playlist replacement, audio and player controls. It cannot establish how often Twitch offers a clean equivalent stream. YouTube tests cover controlled responses and recovery events.
