# VeltGuard · Original sheet recheck

Ten fresh profiles per configuration. The original weights and fixtures are preserved. The original start window understates two products. After setup, Ghostery scored 67.5% vs 6.0% fresh and DuckDuckGo scored 43.6% vs 5.7% fresh. The scores measure these fixtures only.

[Interactive matrix and plot](https://github.com/sneeky1876-cmyk/LumaBlock/releases/download/v0.31.5/VeltGuard-sheet-recheck.html) · [Per-profile CSV](recheck.csv) · [Raw observations](runs.json) · [Reproduction](METHOD.md)

## Startup sensitivity

| Profile | Original record | Fresh mean | Fresh range | After setup | After setup range | Zero network¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| VeltGuard v0.31.4 | 98.9% | 98.9% | 98.9% | 98.9% | 98.9% | 0/10 |
| uBlock Origin Lite | 58.8% | 58.8% | 58.8% | 58.8% | 58.8% | 0/10 |
| Ghostery | 62.7% | 6.0% | 3.1% – 7.9% | 67.5% | 67.5% | 10/10 |
| AdGuard MV3 | 28.9% | 28.9% | 28.9% | 28.9% | 28.9% | 0/10 |
| DuckDuckGo Privacy | 6.1% | 5.7% | 1.1% – 6.9% | 43.6% | 38.6% – 45.2% | 0/10 |
| Baseline (No Blocker) | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 10/10 |
| VeltGuard (Minimal) | 85.9% | 85.9% | 85.9% | 85.9% | 85.9% | 0/10 |
| VeltGuard (Strict) | 98.9% | 98.9% | 98.9% | 98.9% | 98.9% | 0/10 |

![Comparison of original-sheet outcomes](matrix.png)

![Memory and protection on startup](plot.png)

## Why the scores differ

The two suites test different requests and page elements. The path category alone accounts for 5.33 pp of the 12.77 percentage points between 86.13% and 98.90%. Both measure version 0.31.4.

| VeltGuard Standard | HTTPS suite | Original sheet rerun | Index difference |
| --- | ---: | ---: | ---: |
| Display & Video Ad Networks | 49/50 | 49/50 | 0.00 pp |
| Trackers & Session Replay | 50/50 | 50/50 | 0.00 pp |
| Cryptominers & Threat Hosts | 15/20 | 19/20 | 2.40 pp |
| Ad & Collector Paths | 7/15 | 15/15 | 5.33 pp |
| Cosmetic Ads & Cookie Banners | 17/20 | 20/20 | 1.80 pp |
| Privacy & Header Hardening | 11/12 | 12/12 | 0.83 pp |
| Pop-ups, Interstitials & Stealth | 3/5 | 5/5 | 2.40 pp |

## Timing audit

Mean ± population standard deviation, including the control. The original elapsed timer includes the 250 ms delay.

| Profile | Elapsed ms | To load ms | Page heap MiB | Worker heap MiB | Discovery ms | Negative deltas |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| VeltGuard v0.31.4 | 278.1 ± 6.8 | 22.9 ± 5.1 | 7.96 | 1.14 | 245.7 | 49/100 |
| uBlock Origin Lite | 280.2 ± 13.9 | 25.9 ± 13.8 | 8.85 | 1.04 | 701.4 | 56/100 |
| Ghostery | 292.4 ± 7.2 | 38.3 ± 6.0 | 22.12 | 15.06 | 845.8 | 60/100 |
| AdGuard MV3 | 292.6 ± 4.8 | 37.3 ± 3.9 | 8.66 | 147.49 | 1944.7 | 57/100 |
| DuckDuckGo Privacy | 290.8 ± 12.3 | 35.2 ± 12.2 | 22.68 | 8.31 | 474.7 | 60/100 |
| Baseline (No Blocker) | 285.2 ± 4.6 | 28.3 ± 2.4 | 4.16 | — | — | 51/100 |
| VeltGuard (Minimal) | 278.9 ± 14.2 | 23.4 ± 13.8 | 6.44 | 1.14 | 246.7 | 57/100 |
| VeltGuard (Strict) | 278.1 ± 5.0 | 22.3 ± 2.2 | 7.99 | 1.14 | 246.4 | 50/100 |

## Evidence and weighting

| Profile | Fresh failures² | Client blocks | Other errors³ | Settled client blocks | Equal weight | Diagnostic⁴ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| VeltGuard v0.31.4 | 133.0 | 133.0 | 0 | 133.0 | 98.8% | 98.8% |
| uBlock Origin Lite | 102.0 | 101.0 | 0 | 101.0 | 63.4% | 63.7% |
| Ghostery | 0.0 | 0.0 | 0 | 104.0 | 4.8% | 4.3% |
| AdGuard MV3 | 46.0 | 45.0 | 0 | 45.0 | 30.8% | 31.0% |
| DuckDuckGo Privacy | 1.0 | 0.0 | 10 | 65.0 | 4.4% | 3.5% |
| Baseline (No Blocker) | 0.0 | 0.0 | 0 | 0.0 | 0.0% | 0.0% |
| VeltGuard (Minimal) | 132.0 | 132.0 | 0 | 132.0 | 89.5% | 91.1% |
| VeltGuard (Strict) | 133.0 | 133.0 | 0 | 133.0 | 98.8% | 98.8% |

## Reading the numbers

¹ Fresh profiles with zero hits on all 135 original network probes. The control is expected to score zero. The settled arm repeats the same protection checks ten times in one profile per configuration after another 20 seconds. Results describe those sessions, with no guarantee that every list finished loading.

² Mean failures or extension redirects out of 135, checked against loopback server non-arrival. Client blocks count only ERR_BLOCKED_BY_CLIENT. The server and fetch counts differ by 0 in absolute group totals across both arms.

³ Other request errors across 1,350 fresh network attempts per configuration. An SSL error against the HTTP fixture is ambiguous. It can reflect HTTPS upgrading. Non-arrival without a logged failure may be a redirect.

⁴ Diagnostic percentage gives one point per positive client block, cosmetic success, independently observable privacy outcome and interruption stopped (168 possible). It excludes the conditional client-hints point and the three JS globals. This deliberately conservative sensitivity check can miss replacements and is not an unbiased ranking.

The original runner labels 192 checks, comprising 172 scored probes and 20 separate integrity points. Nine first-party URLs test path patterns. There is no CNAME lookup. All five integrity paragraph points are awarded together if 50 paragraphs remain displayed.

The original HTML shows 278.5 ms load and 0.72 ms CPU for VeltGuard. The accompanying saved file records a 277.3 ms median and a 0.29 ms mean task delta from 20 loads. Those artifacts differ. New elapsed times use arithmetic means of 100 loads per configuration. The 250 ms pause is included to match the sheet. The separate before-wait timer ends at Playwright load.

The old CPU calculation subtracts separate document counters and replaces negative values with zero. 440 of 800 deltas were negative. The legacy row is for reproduction only. No CPU winner is assigned.

In the control, the two selected client hints were absent on 10/10 passes. The formula credits their absence only when GPC or parameter stripping also triggers. This conflates distinct checks. Three stealth points test specific JavaScript properties, not real anti-blocker outcomes.

The host list overlaps the implementation. 53 of the first 120 hosts appear literally in the VeltGuard core source. All nine collector paths correspond to explicit URL rules. Repeating these same examples reduces timing noise but cannot remove selection bias.

All requests to listed test hosts were mapped to a local server. No conclusion about real ad exposure, page reliability, malicious content prevention or streaming playback follows from these percentages.

See also the [separate HTTPS suite](../). Its fixtures, versions, request types, startup windows and timing definitions differ.
