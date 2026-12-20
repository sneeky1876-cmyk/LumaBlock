# LumaBlock

A local-first Manifest V3 ad and tracker blocker for desktop Chromium 145+. This release targets **Load unpacked**. It ships usable filters and works offline from the first installation. There are no runtime dependencies, accounts, remote scripts or telemetry.

## Install

1. Download the private release ZIP and extract it to a permanent folder. Alternatively clone this repository and use the `extension` directory directly.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Enable **Developer mode** and click **Load unpacked**.
3. Select the directory containing **manifest.json**. Keep it in place. Pin LumaBlock using the extensions menu and reload existing websites.
4. Open a normal HTTP or HTTPS site. The badge counts blocks across navigations in the current tab. Click the shield to see that tab's count and the last seven days of blocking. Click the gear for settings.

Chrome 145 introduced [top-frame domain exclusions](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest#type-RuleCondition). Older browsers and Firefox are unsupported. Browser-internal pages and other restricted pages may have no site control. Chromium is the tested engine. Other Chromium variants may have different policies.

## Controls

- **Popup** uses Chrome’s [local favicon cache](https://developer.chrome.com/docs/extensions/how-to/ui/favicons) with the favicon permission. A site initial is used when the tab has no icon. Activity shows weekly totals. Requests shows the tab’s recent blocks.
- **Site rules in the popup** and **Advanced → My rules** share the same third-party block rules. Use one line per rule, such as `example.org 3p-script block`. Supported types are `3p-script`, `3p-frame`, `3p-media`, `3p-font`, `3p-image` and `3p-xhr`. Rules apply on the named site and subdomains. Remove inherited rules in the editor. Auto leaves regular filters in control. Rules are included in settings backups. Reload tabs after changes. Blocking entire resource types can break sites.
- Press **/** to search Advanced settings and **Ctrl+S** or **Cmd+S** to apply either text editor. Toggle descriptions for more detail. Pause duration can be set from 5 minutes to 2 hours.
- **Advanced → Settings** groups 33 switches by purpose. Search names, descriptions and keys, or select **Changed only** to see differences from the extension defaults. **Reset** restores one option. **Restore defaults** resets all 33 switches, including those outside the current search. It preserves global pause, lists, site rules and appearance.
- **Advanced → My filters** accepts a local multiline list. Review the accepted and skipped counts and click **Apply changes**. **Revert** restores the last saved text. Clear and apply to remove all personal rules. The editor supports domains, hosts entries, basic domain exceptions, third-party filters, some path and resource options, and site-specific CSS selectors. Path rules share a 200-rule budget with imports. This is a subset of uBlock Origin syntax. Unsupported entries are skipped. The editor and imported files are separate from settings backups.
- **Filter lists** searches and enables individual built-in sources. **Imports** accepts local files and HTTPS subscriptions. Scripts start off. Review the source and choose an exact hostname before enabling a trusted script. Turn on **Allow User Scripts** under the browser's extension details to run scripts. They can read and modify matching pages.
- **Request log** shows up to 200 recent session entries with category and URL filters. The popup provides a configurable pause (15 minutes by default) and an element picker.

- **Streaming** includes [YouTube](docs/youtube.md) startup recovery and [Spotify and SoundCloud](docs/audio.md) web filtering. To prioritize Twitch continuity, turn on **Protection → Allow lower quality during Twitch ads**. Refresh Twitch after changing protection. The bundled [TwitchAdSolutions VAFT](docs/twitch.md) uses the native player for both video and audio.

- **Global protection** pauses all categories and custom blocks. An OFF badge indicates a global pause. Filter downloads have their own switch.
- **Site switch** exempts the displayed hostname and all subdomains. A parent exception may need removal before a child can be protected. Reload after changing rules to restore or remove previously loaded content.
- **Protection** controls ads, trackers, unsolicited pop-ups and ad-space hiding. Hiding also requires ads to be enabled. Extended protection adds HaGeZi PRO and oisd big when both ads and trackers are enabled. [Twitch protection](docs/twitch.md) hides display slots and looks for a matching clean live playlist during marked breaks. Both features default to enabled. Check list counts and update errors here. Manual updates work with automatic updates disabled.
- **Site rules** accepts one hostname at a time, up to 2,000 entries per list. Allowlisting `news.example.org` exempts pages visited there. Blocking `ads.example.org` blocks requests to it and its subdomains on protected pages. Direct top-level visits remain available. Wildcards, paths, IPv6 literals and Adblock Plus expressions are unsupported.
- **Preferences** follows your system or forces light or dark mode. Clearing local statistics preserves preferences and rules. Hover or focus a day to inspect its breakdown.

Strict popup protection, interstitial hiding and scam warnings start enabled. Under **Advanced**, switch off strict pop-up blocking if a legitimate window fails to open. Scam warnings check the HaGeZi Fake list locally before navigation. Trusting a site opens its HTTPS homepage and exempts its subdomains. Remove the exception under **Site rules**.

## Privacy and permissions

Twitch protection can request alternate playback directly from Twitch using signed-out or current Twitch session headers. The [21 built-in sources](extension/filters.js) and user subscriptions are fetched over HTTPS. List providers receive the connection IP address. Filter downloads omit credentials and referrers. Optional SponsorBlock queries send a four-character video ID hash prefix to sponsor.ajay.app. User scripts can make their own requests. Filter data, settings, imported files and aggregate counters stay in local storage. Recent request URLs and per-tab counters use browser session storage.

| Capability | Purpose |
| --- | --- |
| declarativeNetRequest | Browser-native subresource blocking |
| declarativeNetRequestFeedback | Match events for unpacked statistics |
| storage and unlimitedStorage | Settings, imported files, filter snapshot and counters |
| scripting | Element picker |
| userScripts | User-provided JavaScript on chosen hosts |
| privacy | WebRTC, hyperlink auditing and supported browser ad settings |
| alarms | Six-hour checks for due refreshes |
| HTTP and HTTPS host access | Redirect listed scam sites to local warnings and fetch filter lists |
| HTTP and HTTPS content scripts | Hostname for the toolbar, page cosmetics and popup control |

## Development

Use Node.js 24 and npm. The build is a local copy with the license included. Only browser testing and regenerating PNG icons require Playwright. From the project root run

```sh
npm ci
npm run build
npm test
npx playwright install chromium --no-shell
npm run e2e
```

Load `dist/LumaBlock` after building. Rebuild after edits, reload the extension in the extensions manager and refresh test pages. To work directly on source load `extension` instead. For Windows packaging run `Compress-Archive -Path dist/LumaBlock/* -DestinationPath dist/LumaBlock.zip -Force` before loading the build in a browser.

Tests use an isolated temporary Chromium profile and a loopback HTTP fixture with browser-local hostname mappings. They verify request delivery at the server, popup denial, cosmetic hiding, counts, UI controls including the real action popup, refresh failure, due alarms and restart persistence. Screenshots go to ignored `output/`. Set `$env:LIVE='1'` in PowerShell before running the browser suite to include a real subscription download. The tests never use the user's browser profile. Unit tests cover parsing, limits, hostname validation, precedence and history retention.

Run `npm run refresh` to replace the bundled snapshot after review, and `node scripts/icons.mjs` to regenerate the PNG icons from the SVG. Filter updates in an installed extension change only its local cache. Code upgrades require replacing files and reloading the extension.

## Boundaries and troubleshooting

The importer supports plain domains and third-party domain conditions. Additional targeted paths and ad providers are in core.js. Unsupported exceptions may cause breakage. First-party ads, sponsored segments, activated popunders and ads embedded inside media may remain. Twitch ads may still play when a matching alternative is unavailable. The [YouTube beta](docs/youtube.md) handles supported ad schedules and visible skip controls. Server-inserted ads may remain. If a page breaks, pause for that site and reload. If updating fails, the last accepted rules remain available. Check the Protection panel and retry later.

Statistics count matched requests and popup interventions. A single visible ad can make multiple requests. Cosmetic hiding adds no counts. [Chrome limits the debug match event to unpacked extensions](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest#event-onRuleMatchedDebug). A store build needs a different counter before release.

## Further reading

[Architecture](docs/architecture.md) · [Filter maintenance](docs/filters.md) · [Page protection](docs/content.md) · [Roadmap](docs/roadmap.md)

LumaBlock is distributed under [GNU GPL version 3](LICENSE). EasyList and EasyPrivacy are used under GPL version 3 or later. See [filter attribution](extension/data/NOTICE.md) for authorship and modifications. The bundled TwitchAdSolutions code retains its [MIT license](extension/data/TwitchAdSolutions-LICENSE.txt). Playwright is a development dependency licensed under Apache 2.0 and is excluded from the extension.
