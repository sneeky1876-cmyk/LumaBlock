# Repeating the original-sheet audit

This historical test uses VeltGuard 0.31.4. It is separate from the [later HTTPS suite](../). See [reference.json](reference.json) for the original script hash, versions, archived measurements and package hashes. The sheet and its saved measurements disagree on timing. The recovered script and JSON used 20 measured loads despite the sheet saying ten. They sampled protection once per configuration.

## What changed in the rerun

The [runner](run.mjs) preserves the original 192 fixtures, HTTP server, browser options, preset choices, timing boundaries and weighted formula. We compared the fixture definitions to the source, ignoring comments. We used the archived competitor ZIPs and verified all extracted files against them, excluding generated browser metadata. The previous working directory had been overwritten. We reconstructed VeltGuard from its archived ZIP and development manifest. The development manifest adds declarativeNetRequestFeedback and the development folder excludes two policy documents. The 92 files and 6.13 MiB agree with the saved JSON. The original HTML says 6.11 MiB. We cannot verify the historical working folder byte for byte.

1. **Original start window.** Ten passes through eight configurations, one browser at a time in fresh profiles. Products rotate through all eight slots over the first eight rounds. The final two rounds use opposite orders. We wait 2.5 seconds after worker discovery and, for VeltGuard, click its preset and wait another 800 ms as in the original. This extra setup time may favor VeltGuard. Other products retain defaults with no permission upgrades or onboarding clicks.
2. **Settled sensitivity test.** Each configuration gets a fresh profile with an additional 20 seconds to start, then ten complete passes in the same profile. Up to four browsers run concurrently on separate local ports. Only protection and integrity results are used. Profile reuse, list availability, onboarding and scheduling can all affect this comparison. It cannot isolate a single cause.

Each pass loads the publisher fixture once for warm-up and ten more times. Only the first arm contributes to the 800 timing observations. All ten scores enter the arithmetic mean, including low and zero results. Ranges are observed minima and maxima. Standard deviations use the population formula, as in the original.

## Sources of bias

- The weights are 25%, 25%, 12%, 10%, 12%, 10% and 6% for ads, trackers, threat hosts, paths, cosmetics, privacy and interruption tests. The original code rounds category percentages and each weighted score to a tenth before averaging. Integrity is separate. Its 20 points cover five artificial fetches, ten small images and a single all-or-nothing five-point paragraph check.
- The 120 hostnames use three repeated filenames. All network probes are HTTP fetches on a random nonstandard port. They do not execute actual ad code. No streaming playback, CNAME resolution or public site visit is tested. The ad, tracker and threat sets have 16, 28 and 9 literal host matches in the VeltGuard core file. All nine collector URLs map to explicit path patterns. Such coverage is expected for common trackers, but this set cannot establish performance on unseen sites.
- The original counts every fetch exception and extension redirect. We retained that formula and recorded server arrivals and Chromium failures independently. The 140 network entries follow the original array order of 50 ads, 50 trackers, 20 threats, 15 paths and five legitimate controls. “No request” means no server arrival or explicit failure observed. An SSL error can result from HTTPS upgrading against an HTTP-only server.
- One privacy point is conditional on other checks even when the baseline already lacks both high-entropy headers. Three stealth checks look for specific page globals. The diagnostic column replaces the legacy weights with an equal count across 135 client-confirmed blocks, 20 cosmetic checks, 11 privacy checks and two interruption checks. This omits ambiguous failures and redirects.
- Original load includes a 250 ms sleep. We also took a reading immediately after the load event. CPU deltas across navigations can be negative. The original calculation sets those to zero. We retain that calculation for audit purposes only. Worker heap averages post-GC readings rounded to 0.01 MiB. Startup measures launch to discovery, not readiness.
- The [other suite](../METHOD.md) used different URLs, request types, protocols, cosmetics and popup probes, an online setup and restart phase, a store build and different timing definitions. It also used AdGuard 5.6.3.15 instead of 5.6.3.12. The scores are not a protection trend.

## Verify the archived results

Use Node 24, Python 3.10+ without optimization and the project Playwright browser. From the repository root on Windows run

~~~powershell
npm ci
npx playwright install chromium
node benchmarks/recheck/report.mjs
py benchmarks/recheck/verify.py
node benchmarks/recheck/verify.mjs
~~~

The report builds the offline HTML, Markdown and CSV from local data. Python independently checks the network observations, score calculations, integrity, timing and CSV. The last command checks the rendered matrix, plot and downloads. Raw results retain group counts for cosmetics without a per-selector DOM recording.

## Run from the historical packages

Use a disposable checkout. Save the original ZIPs as ubol-mv3.zip, adguard-mv3.zip, ghostery.zip and ddg-privacy.zip under output/sheet and extract each into a same-named folder without the ZIP extension. Use the exact archives specified in reference.json. Save the [0.31.4 ZIP](https://github.com/sneeky1876-cmyk/LumaBlock/releases/tag/v0.31.4) in dist. Extract it under output/sheet/velt without the two policy Markdown files. Use the development manifest from extension/manifest.json at commit 34bfbc4 with LF line endings. Verify all archives with packages.py. Competitor packages are not redistributed.

The scripts resume existing results. In the disposable checkout only, put the archived runs.json and settled-*.json outside benchmarks/recheck before launching. Keep reference.json.

~~~powershell
py benchmarks/recheck/packages.py
node benchmarks/recheck/run.mjs
node benchmarks/recheck/settled.mjs
~~~

Follow with the report and verification commands above. All listed test hosts are mapped to localhost. Extension startup and list updates may still reach external servers.
