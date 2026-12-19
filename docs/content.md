# Popup and overlay protection

Two scripts run in top-level HTTP and HTTPS documents at document start. Chrome describes the execution environments in its [content scripts guide](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts). The isolated script reads preferences locally, rechecks them on back/forward cache restoration and tab visibility changes, and applies storage changes. Site exceptions include subdomains.

## Popups

Basic protection rejects JavaScript window creation without transient user activation, including named popups. It returns [null](https://developer.mozilla.org/en-US/docs/Web/API/Window/open) on denial. Same-window and parent-frame navigation passes through.

Strict popup protection also checks for recent trusted interaction with a link, button, form control or accessible equivalent. It allows one scripted window per qualifying interaction within 1.6 seconds. It checks for unrelated destinations attached to links, synthetic new-tab clicks, transparent full-screen anchors, selected advertising hosts and popunder paths. Normal direct links and button-based sign-in popups can open. Turning off strict protection retains activation checks. Pausing popup protection restores the original window.open when LumaBlock still owns the wrapper.

A per-document random channel carries the mode and denial notifications. No URLs or user rules cross this bridge. Reports count up to ten denials per second per document, including attempts the browser might independently decline. A page may tamper with its own scripts or signals. Counts are best effort.

## Interstitials and cosmetics

The independent interstitial switch hides explicitly marked advertising overlays and backdrops with a removable stylesheet. A one-shot CSS animation event identifies each matching insertion, closes native ad dialogs, handles common scroll locks and reports an intervention. Ordinary modal dialogs and unmarked interstitials remain available. Disabling protection removes the stylesheet and temporary markers. Closed dialogs require a page reload to reopen.

General cosmetic hiding requires the Ads and Hide ad spaces switches. It uses CSS for known Google Publisher Tags, AdSense containers and common ad slots. General cosmetic hiding does not increment a network counter.

## Limits

Scripts can create windows before the initial settings read, from nested frames, via cached native functions, or behind legitimate-looking controls. Some delayed, scripted or unconventional navigation and login controls may need basic mode. Ad-like selectors may hide unrelated content. Pause protection for an affected site and reload. Reload open tabs after updating the extension.

Run `node tests/windows.mjs` after installing the project's Playwright browser to verify popup suppression, authenticated-style button flows, ordinary links, dynamic interstitial dialogs, settings and site exceptions in a temporary local fixture.
