# VeltGuard performance and protection benchmarks

[VeltGuard v1.0.0 20-Run Benchmark Sheet](veltguard-v1.0.0-benchmarks.html) · [Raw 20-Run JSON](v1.0.0-20run-results.json) · [Historical reference sheet](reference-sheet.html) · [Download standalone HTML](https://github.com/sneeky1876-cmyk/VeltGuard/releases/download/v1.0.0/VeltGuard-reference-sheet.html). The audited rerun documents the limitations of the historical figures.

Chromium Manifest V3 · 2026-12-20 · Default settings · 336 live visits · 140 measured local page loads

[Ten-run audit of the original sheet](recheck/) · **Scope.** This project-maintained test covers six products plus a control. Each profile gets 172 protection and 20 integrity checks. The index is specific to these fixtures. It cannot establish the fraction of ads blocked on the web or prove interruption-free streaming.

Windows 11 Pro 10.0.26300 x64   /   AMD Ryzen 7 9800X3D 8-Core Processor (16 threads)   /   31.1 GiB RAM · Chromium 161.0.8219.4    /    Node v24.18.0    /    2026-12-20 UTC

[Download the interactive HTML report](https://github.com/sneeky1876-cmyk/VeltGuard/releases/download/v0.31.5/VeltGuard-benchmarks.html) · [Method and reproduction](METHOD.md) · [Probe definitions](cases.mjs) · [Every result](checks.csv) · [Live data A](live.json) · [Live data B](extra.json)

## Protection after online initialization

![Protection by group and product](matrix.png)

![Protection versus worker heap](frontier.png)

| Product | Version | Weighted | Hits / 172 | Integrity / 20 | Offline index |
| --- | ---: | ---: | ---: | ---: | ---: |
| VeltGuard | 0.31.4 | 86.1% | 152 | 20 | 86.1% |
| Ghostery | 10.6.18 | 66.4% | 122.5 | 20 | 62.8% |
| uBlock Origin Lite | 2026.1218.1630 | 58.2% | 110 | 20 | 58.2% |
| DuckDuckGo | 2026.12.4 | 38.7% | 72 | 20 | 5.0% |
| AdGuard | 5.6.3.15 | 35.9% | 64 | 20 | 35.9% |
| Adblock Plus | 4.56.0 | 32.1% | 57 | 20 | 32.1% |
| No blocker | — | 0.0% | 0 | 20 | 0.0% |

The main test restarts profiles after an online setup window. The offline column uses a fresh install with no list downloads. Differences in downloaded rules, setup time, restart behavior and list defaults can all change the outcome. These are measurements of the tested configurations only.

### Where VeltGuard fell short

These checks missed on both initialized passes. A broad rule for every first-party analytics filename or cookie dialog risks breaking legitimate pages. The live sample does not establish that blocking each one would help.

| Group | Repeated misses |
| --- | ---: |
| Display and video ad requests | `adserving.yahoo.com` |
| Analytics and session replay | — |
| Historical miner requests | `coinhive.io`, `webmine.pro`, `minr.pw`, `coinhiveproxy.com`, `deepminer.net` |
| First-party script paths | `publisher.test/banner-ad.js`, `publisher.test/ads/banner.js`, `publisher.test/tracking/pixel.gif`, `publisher.test/analytics.js`, `publisher.test/stats/collect`, `publisher.test/tracker.js`, `publisher.test/doubleclick.js`, `publisher.test/sponsored.js` |
| Ad slots and cookie banners | `cookie-banner`, `cookie-consent`, `cookie-notice` |
| Privacy signals and tracking | `UA hint removed` |
| Pop-ups and overlays | `popup-ad`, `adblock-overlay` |

## Local performance with bundled rules

![Load and renderer CPU plots](timings.svg)

Mean ± sample standard deviation in milliseconds. Each scenario includes ten measured loads across two profiles. CPU measures renderer thread time. The clean page provides a better view of overhead when little is blocked.

| Product | Publisher load | Publisher CPU | Clean load | Clean CPU |
| --- | ---: | ---: | ---: | ---: |
| VeltGuard | 28.3 ± 1.3 | 23.2 ± 0.6 | 25.6 ± 1.0 | 21.3 ± 1.0 |
| uBO Lite | 35.9 ± 1.1 | 30.0 ± 0.5 | 34.6 ± 1.0 | 29.5 ± 0.7 |
| AdGuard | 41.7 ± 3.5 | 36.4 ± 3.3 | 40.3 ± 4.0 | 35.3 ± 4.0 |
| Ghostery | 43.7 ± 5.0 | 34.8 ± 4.4 | 35.7 ± 3.8 | 29.0 ± 2.8 |
| DuckDuckGo | 48.7 ± 4.3 | 43.6 ± 4.4 | 48.5 ± 4.5 | 42.2 ± 4.1 |
| Adblock Plus | 41.8 ± 3.2 | 37.0 ± 3.4 | 41.2 ± 2.8 | 36.3 ± 2.9 |
| Control | 20.2 ± 0.4 | 15.8 ± 0.5 | 19.6 ± 1.5 | 15.1 ± 0.9 |

![Heap, startup and package charts](footprint.svg)

| Product | Launch ms | JS heap MiB | Original MiB | Repacked MiB | Files MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| VeltGuard | 225.0 | 0.98 | 5.33 | 5.33 | 6.14 |
| uBO Lite | 712.5 | 1.05 | 8.98 | 13.87 | 46.17 |
| AdGuard | 1928.0 | 149.03 | 31.12 | 49.32 | 198.33 |
| Ghostery | 746.5 | 11.25 | 8.15 | 13.90 | 47.70 |
| DuckDuckGo | 416.5 | 5.97 | 5.47 | 7.57 | 26.24 |
| Adblock Plus | 4840.5 | 85.74 | 75.12 | 135.08 | 510.54 |
| Control | 173.5 | — | — | — | — |

Worker discovery is earlier than full rule readiness. Heap is a post-GC snapshot of worker JavaScript only. Original sizes use a VeltGuard store ZIP and competitor CRX files. Repacked sizes use identical ZIP tooling.

## Public websites

![Descriptive website plots](field.svg)

Matched sites (10/24) · developer.mozilla.org, en.wikipedia.org, techcrunch.com, www.bbcgoodfood.com, www.heise.de, www.python.org, www.spiegel.de, www.tagesschau.de, www.theguardian.com, www.tomshardware.com. All products and the control had to return usable pages in both rounds. Every other site is excluded from the plots, even when only one visit failed. Counts reflect attempts and client-blocked failures, including retries. They cannot establish how many ads a visitor saw.

| Product | Usable / 48 | Attempts / visit | Client blocks / visit | MiB / visit |
| --- | ---: | ---: | ---: | ---: |
| VeltGuard | 33 | 72.0 | 5.0 | 1.69 |
| uBO Lite | 35 | 78.1 | 4.4 | 1.66 |
| AdGuard | 33 | 89.8 | 2.4 | 2.01 |
| Ghostery | 28 | 90.3 | 7.0 | 1.81 |
| DuckDuckGo | 30 | 82.5 | 3.3 | 1.69 |
| Adblock Plus | 34 | 86.8 | 1.4 | 2.04 |
| Control | 35 | 91.5 | 0.0 | 2.09 |

VeltGuard missed the completion window on 2 visits where the control passed. These visits deserve follow-up. The measurement alone does not establish a site breakage caused by the extension.

### Paired results against the control

This wider comparison matches each visit to a usable control on the same site and round. It retains visits that would be discarded because another product failed. Populations differ, so use these rows only to compare each product to its own control. Negative transfer change means fewer completed bytes.

| Product | Pairs | Sites | Control MiB / visit | Product MiB / visit | Transfer change |
| --- | ---: | ---: | ---: | ---: | ---: |
| VeltGuard | 33 | 17 | 2.61 | 2.18 | -16.5% |
| uBO Lite | 35 | 18 | 2.71 | 2.23 | -17.8% |
| AdGuard | 33 | 17 | 2.61 | 2.50 | -4.4% |
| Ghostery | 28 | 15 | 2.38 | 2.08 | -12.6% |
| DuckDuckGo | 30 | 18 | 2.67 | 2.28 | -14.5% |
| Adblock Plus | 33 | 17 | 2.61 | 2.62 | 0.4% |

### Every site and exclusion

Cells show client-blocked failures on visit 1 / visit 2. A letter means excluded. H indicates an HTTP status other than 200, E a measurement error, C a challenge title, T fewer than 500 visible characters and D no recorded DOMContentLoaded. A check indicates a fully matched site.

| Site | VeltGuard | uBO Lite | AdGuard | Ghostery | DuckDuckGo | Adblock Plus | Control |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| arstechnica.com | 4 / D | 2 / 3 | D / 9 | D / D | 2 / D | 7 / D | 0 / 0 |
| ✓ developer.mozilla.org | 6 / 6 | 4 / 4 | 1 / 1 | 1 / 1 | 0 / 0 | 0 / 0 | 0 / 0 |
| ✓ en.wikipedia.org | 0 / 0 | 1 / 1 | 0 / 0 | 1 / 1 | 0 / 0 | 0 / 0 | 0 / 0 |
| github.com | 4 / 4 | 5 / 4 | 0 / 0 | 4 / 4 | 0 / D | 0 / 0 | 0 / 0 |
| stackoverflow.com | E / H403 | E / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / E | E / H403 |
| ✓ techcrunch.com | 9 / 9 | 5 / 9 | 13 / 12 | 5 / 5 | 19 / 19 | 13 / 7 | 0 / 0 |
| www.bbc.com | 15 / 15 | 10 / 10 | 0 / 0 | 11 / 0 | 3 / D | 1 / 1 | 0 / 0 |
| ✓ www.bbcgoodfood.com | 4 / 5 | 3 / 3 | 0 / 0 | 5 / 4 | 6 / 3 | 0 / 0 | 0 / 0 |
| www.ebay.com | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 |
| www.espn.com | H202 / H202 | H202 / H202 | H202 / H202 | H202 / H202 | H202 / H202 | H202 / H202 | H202 / H202 |
| ✓ www.heise.de | 2 / 2 | 1 / 1 | 0 / 0 | 12 / 35 | 1 / 1 | 0 / 0 | 0 / 0 |
| www.ikea.com | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 |
| www.imdb.com | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 |
| ✓ www.python.org | 1 / 1 | 1 / 1 | 0 / 0 | 1 / 1 | 0 / 0 | 0 / 0 | 0 / 0 |
| www.speedtest.net | 3 / 3 | 6 / 6 | 7 / 7 | 5 / D | 2 / D | 7 / 7 | 0 / 0 |
| ✓ www.spiegel.de | 0 / 0 | 0 / 0 | 2 / 2 | 17 / 0 | 0 / 0 | 2 / 2 | 0 / 0 |
| ✓ www.tagesschau.de | 2 / 2 | 2 / 2 | 0 / 0 | 2 / 2 | 0 / 0 | 0 / 0 | 0 / 0 |
| ✓ www.theguardian.com | 11 / 11 | 12 / 12 | 0 / 0 | 24 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| www.theverge.com | 7 / 7 | 8 / 8 | 5 / 5 | 11 / D | 6 / 2 | 6 / 6 | 0 / 0 |
| ✓ www.tomshardware.com | 15 / 15 | 13 / 13 | 8 / 8 | 12 / 11 | 11 / 6 | 2 / 2 | 0 / 0 |
| www.twitch.tv | 6 / 6 | 3 / 3 | 3 / 3 | 3 / 3 | 0 / T | 2 / 2 | 0 / 0 |
| www.wired.com | D / D | D / 3 | D / D | D / D | D / 0 | 1 / D | D / 0 |
| www.youtube.com | 0 / 0 | 1 / 7 | 0 / 0 | T / T | 0 / 0 | 0 / 0 | 0 / 0 |
| www.zeit.de | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 | H403 / H403 |

## Startup sensitivity and source data

Enabled static sets + dynamic rule counts at the end of each run, shown for both passes. A single rule may contain hundreds of thousands of domains. Counts cannot be compared as blocking strength.

| Product | Online setup | After restart | Offline install |
| --- | ---: | ---: | ---: |
| VeltGuard | 0+2103 / 0+2103 | 0+2103 / 0+2103 | 0+2103 / 0+2103 |
| uBO Lite | 6+185 / 6+185 | 6+185 / 6+185 | 6+185 / 6+185 |
| AdGuard | 2+0 / 2+0 | 2+0 / 2+0 | 2+0 / 2+0 |
| Ghostery | 4+2133 / 4+2132 | 4+2133 / 4+2132 | 5+1 / 5+1 |
| DuckDuckGo | 1+2912 / 1+2912 | 1+2912 / 1+2912 | 1+508 / 1+508 |
| Adblock Plus | 3+2407 / 3+2408 | 3+2407 / 3+2408 | 3+0 / 3+0 |

[First launch and timing data](local.json) · [Initialized profiles](primed.json) · [Weights and exclusions](METHOD.md) · [Official package IDs](download.mjs)

The local network set uses inert scripts and historical hostnames. No CNAME resolution, real malware, checkout, login, streaming ad break, sponsor skipping or cookie consent outcome is certified by this report. Test your own sites before changing blockers.
