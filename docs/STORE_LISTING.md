# Publishing Guide — Chrome Web Store & Microsoft Edge Add-ons

## 1. Build the Store Package
Run:
```bash
npm run pack:store
```
This creates:
- `dist/VeltGuard-v<version>-store.zip` — ready to upload directly to **Chrome Web Store** and **Microsoft Edge Add-ons** (also works on **Brave**, **Opera**, **Vivaldi**, and **Arc**).
- `dist/VeltGuard-store/` — unpacked preview of the exact store build (with `declarativeNetRequestFeedback` stripped and pre-flight security checks passed).

---

## 2. Recommended Store Listing Copy (Policy-Safe)

> **Important:** Avoid mentioning *"Bypass YouTube/Twitch/Spotify ads"* or using third-party brand logos in store screenshots/descriptions, as Chrome Web Store reviewers frequently reject listings for trademark or platform-monetization phrasing.

- **Name:** `VeltGuard — Fast Ad, Tracker & Privacy Blocker`
- **Short Summary (≤ 132 chars):**
  `Lightweight local-first ad blocker, tracker shield, pop-up guard, and privacy protector with zero telemetry.`
- **Description:**
  > VeltGuard is a fast, local-first Manifest V3 ad and tracker blocker built for low memory usage, rapid page loads, and everyday browsing privacy.
  >
  > **Key Features:**
  > - **Native MV3 Network Filtering:** Blocks ads, analytics trackers, cryptominers, and known scam/phishing domains using Chrome's native `declarativeNetRequest` engine.
  > - **Pop-up & Cookie Banner Protection:** Stops intrusive pop-ups, interstitial overlays, and auto-rejects supported cookie consent banners.
  > - **Privacy & Security Hardening:** Automatic HTTPS upgrades, WebRTC IP leak protection, Global Privacy Control (`Sec-GPC`), high-entropy Client Hints stripping, URL tracking-parameter removal, and anti-fingerprinting.
  > - **Minimalist Element Picker & Zapper:** Clean floating pill to hide or temporarily zap page clutter with smart selector generation.
  > - **100% Local & Open Source (GPL-3.0):** Zero accounts, zero telemetry, zero remote tracking — all settings, statistics, and filter rules stay on your device.

---

## 3. Chrome Web Store Privacy Practices & Permission Justifications

### Data Usage Checkboxes
- Verify the final store disclosures against [the privacy policy](../PRIVACY.md) and actual permissions. Review local session logs, filter subscriptions, optional SponsorBlock requests, user scripts and Twitch playback requests before certifying.
- **Privacy Policy URL:** https://github.com/sneeky1876-cmyk/LumaBlock/blob/main/PRIVACY.md

### Single Purpose Statement
> Blocks unwanted advertisements, tracking scripts, intrusive pop-ups, and known malicious domains while protecting user privacy locally in the browser.

### Permission Justifications (Copy-Paste Ready)
| Permission | Justification |
| :--- | :--- |
| `declarativeNetRequest` | Compiles and enforces ad, tracker, scam-warning, and privacy header rules natively in the browser. |
| `host_permissions` (`http://*/*`, `https://*/*`) | Required to filter third-party ads/trackers, collapse empty ad containers, hide cookie notices, and block pop-ups on websites the user visits. |
| `storage` & `unlimitedStorage` | Stores user preferences, allowlists, custom rules, and cached filter-list snapshots locally on the user's device. |
| `alarms` | Schedules periodic background updates for public filter lists and expires temporary site pauses. |
| `scripting` | Injects the interactive Element Picker UI on demand when the user clicks "Pick element" or presses the shortcut. |
| `privacy` | Applies user-controlled browser privacy settings (WebRTC IP leak protection, hyperlink auditing, and Privacy Sandbox ad APIs). |
| `favicon` | Displays the active website's favicon inside the extension toolbar popup. |
| `userScripts` | Allows advanced users to run local `.js` scripts they explicitly import and enable (off by default and gated by Chrome's "Allow User Scripts" toggle). |
| **Remote Code** | **No.** All executable JavaScript is bundled in the extension package. List updates contain filter data. Supported scriptlet names invoke bundled implementations. Optional scripts are supplied by the user. |

---

## 4. Publishing Checklist
1. Push `PRIVACY.md`, `TERMS.md`, `LICENSE`, and `extension/data/NOTICE.md` to your public GitHub repo.
2. Register a Chrome Web Store Developer account (\$5 one-time fee) and/or Microsoft Edge Partner Center account (free).
3. Upload `dist/VeltGuard-v<version>-store.zip`.
4. Add 2–3 clean screenshots (1280×800 PNG) of VeltGuard's Popup, Overview dashboard, and Filter lists (with no third-party trademarked logos).
5. Paste the Privacy Policy URL and permission justifications above, then submit for review.
