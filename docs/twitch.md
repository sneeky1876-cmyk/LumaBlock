# Twitch playback

LumaBlock 0.8.0 bundles [TwitchAdSolutions VAFT 68.23.1](https://github.com/Helli24/TwitchAdSolutions/tree/0f4c2961da070d27d1b2c0285e2faca0f47e2663) under its [MIT license](../extension/data/TwitchAdSolutions-LICENSE.txt). Do not run a separate VAFT userscript alongside it.

## Controls and audio

**Show Twitch blocking banner** is off by default. Change it in Settings → Protection to show or hide VAFT’s status notice immediately without changing playback or the badge.

Enable Protection, Ads and Twitch, then refresh the Twitch tab. Global pause, site exceptions, the Twitch switch and quality settings require a page refresh to replace an already running playback worker. These controls cover top-level Twitch pages listed in the manifest. Cosmetic filtering separately controls display ads and localized labels.

VAFT detects ad markers in Twitch playlists, checks alternative playback types, filters ad segments and manages recovery in Twitch's own media player. Video and audio use the same playback pipeline. LumaBlock no longer enlarges the chat preview or transfers sound between two video elements. It tries source profiles first. **Allow lower quality during Twitch ads** reuses the former preview preference and permits VAFT's 360p fallback. It does not lock Twitch's adaptive quality.

Twitch may deliver ads on every feed. Playback can pause, drop quality or show an ad. VAFT can reload the player to clear mixed audio and video buffers or restore source quality. This can briefly interrupt playback. The badge counts clean playlist replacements at most once per 30 seconds. It cannot verify the content of decoded frames or audio.

## Local integration

The isolated content script reads extension settings, starts the bundled main-world script and handles cosmetics and counts. The adaptation restricts worker wrapping to classic IVS blobs, appends Twitch's original worker bootstrap without eval, handles low-latency playlist query parameters, disables upstream update requests and removes the public ad simulation commands. No new permissions or external proxies are used.

VAFT runs inside the Twitch page. It can reuse Twitch session headers for Twitch playback requests, try signed-out playback, and use Twitch local storage for player settings. The GraphQL relay only accepts the Twitch GraphQL endpoint and rejects redirects. LumaBlock receives a replacement event without playlist URLs or session headers. Upstream debug messages can include playback details. Avoid sharing raw logs.

## Maintenance and tests

The checked-in extension/content/vaft.js works offline as part of the package. To reproduce it from the pinned upstream bytes in PowerShell, run

    New-Item -ItemType Directory -Force output
    Invoke-WebRequest https://raw.githubusercontent.com/Helli24/TwitchAdSolutions/0f4c2961da070d27d1b2c0285e2faca0f47e2663/vaft/vaft.user.js -OutFile output/upstream.js
    node scripts/vendor-vaft.mjs output/upstream.js
    npm run build
    node tests/twitch.mjs

The adaptation script verifies SHA-256 and fails on missing patch contexts. Review upstream changes and licensing before updating the pin. The Chromium fixture checks local IVS worker interception, clean and marked playlists, low-latency parameters, HD and autoplay selection, unchanged preview mute state, controls, counts and site exceptions. Live delivery varies by account, channel and region.
