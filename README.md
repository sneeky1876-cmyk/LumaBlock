# VeltGuard

[Download](https://github.com/sneeky1876-cmyk/LumaBlock/releases/latest) · [Benchmarks](benchmarks/) · [Privacy / Datenschutz](PRIVACY.md) · [Terms / Nutzungsbedingungen](TERMS.md) · [Architecture](docs/architecture.md)

**VeltGuard** is a fast, local-first Manifest V3 ad, tracker, and privacy blocker for desktop Chromium 145+ (Chrome, Edge, Brave, Vivaldi, Opera). It works offline out of the box with **28 built-in filter lists** (639K+ domains), **26 opt-in regional & language lists**, **6 optional strict HaGeZi feeds**, **14 UI languages**, and **no developer telemetry or account requirement**.

## Highlights

- **Network & Privacy Blocking:** 28 curated built-in lists (EasyList, EasyPrivacy, AdGuard, HaGeZi Multi PRO, oisd big, Threat Intelligence Feeds, Pop-Up Ads, uBlock Quick Fixes & Unbreak, EasyList Germany, device tracker lists) compressed via delta-indexed gzip (`~5.3 MiB` store package, `~1.1 MiB` service worker heap).
- **Regional & Advanced Lists:** 26 opt-in regional/language lists downloaded on demand (with browser-language suggestions) plus 6 opt-in aggressive HaGeZi feeds.
- **Anti-Breakage & Stealth:** 19 local surrogate stubs (GPT, Google IMA, Amazon apstag, AdSense, Analytics, gtag, Scorecard, Prebid, Outbrain, Taboola, Criteo, Chartbeat, Quantserve, Facebook SDK, PopAds, AMP, VAST/VMAP) with `use_dynamic_url: true`, plus uBO-compatible scriptlets (`set`, `aopr`, `aopw`, `nostif`, `nosiif`, `aeld`, `ra`, `rc`, `sa`, `json-prune`, `no-fetch-if`, `no-xhr-if`, `nowoif`).
- **Streaming Protection:** YouTube ad handling, optional SponsorBlock integration, Spotify/SoundCloud audio ad blocking, and bundled TwitchAdSolutions VAFT.
- **Security & Privacy Hardening:** Scam & malware warning pages, automatic HTTPS upgrade, WebRTC IP leak protection, Privacy Sandbox disablement, anti-fingerprinting shield, Client-Hints stripping, Global Privacy Control (`Sec-GPC`), third-party Referer trimming, tracking parameter stripping, and tracking redirect unwrapping.
- **Minimalist Element Picker & Zapper:** Floating pill HUD with stable selector generation, live match preview, one-click selector copy, temporary zap + undo zap, and persistent hiding.
- **Syntax-Highlighted Custom Filter Editor:** Line numbers, color-coded rule syntax, invalid-line warnings, and live rule counts in **Advanced → My filters**.
- **14 Languages + Quick Dark/Light Mode:** Instant live switching across English, German, French, Spanish, Italian, Portuguese (Brazil), Dutch, Polish, Russian, Turkish, Japanese, Korean, Simplified Chinese, and Arabic (RTL), with a zero-flash theme boot and quick dark/light toggle.

## Benchmarks

[Ten-run audit of the original sheet](benchmarks/recheck/) · [Methods and limitations](benchmarks/recheck/METHOD.md). The original HTTP probes and the HTTPS suite below measure different workloads.

[See the full comparison, charts and raw data](benchmarks/README.md) for VeltGuard, uBlock Origin Lite, Ghostery, AdGuard, Adblock Plus, DuckDuckGo and unmodified Chromium. The local suite measures filtering separately from browsing integrity. The live comparison includes all attempts and lists exclusions. This project runs its own tests.

![Protection and browsing integrity](benchmarks/matrix.png)

![Protection versus worker heap](benchmarks/frontier.png)

## Build & Install

For the prebuilt extension, download the ZIP from [Releases](https://github.com/sneeky1876-cmyk/LumaBlock/releases/latest), extract it to a permanent folder and load the folder containing manifest.json. The historical repository and development output folder keep the name LumaBlock.

For development, use Node 24, npm and Windows tar. Install dependencies with `npm ci` and the test browser with `npx playwright install chromium`. Run `npm test` for unit tests and `npm run e2e` after building for browser tests. [Benchmark instructions](benchmarks/METHOD.md) cover the optional competitor downloads and live visits.

### Load Unpacked (Development)
```bash
npm run build
```
Open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, click **Load unpacked**, and select `dist/LumaBlock`.

### Store Package (Chrome Web Store / Edge Add-ons)
```bash
npm run pack:store
```
Outputs a locally checked submission package at `dist/VeltGuard-v<version>-store.zip` (automatically strips dev-only `declarativeNetRequestFeedback`, verifies MV3 CSP, checks `use_dynamic_url`, scans for dynamic code execution, and bundles `LICENSE`, `PRIVACY.md`, and `TERMS.md`).

### Full Release Verification
```bash
npm run release
```
Runs unit tests, builds both bundles and runs selected browser and memory checks. The development build uses Chrome network debug feedback for detailed statistics. The store package omits that permission. Detailed logs and counts can differ between packages.

## Legal & Privacy

- [Privacy Policy (EN / DE)](PRIVACY.md)
- [Terms of Use (EN / DE)](TERMS.md)
- [License (GPL-3.0-only)](LICENSE)
- [Third-Party Filter Attributions](extension/data/NOTICE.md)
