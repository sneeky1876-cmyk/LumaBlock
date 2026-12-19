# Twitch protection · experimental

On top-level Twitch pages, the isolated script looks for visible ad labels or countdowns inside a player containing one visible video. It darkens that video, mutes its audio and offers **Show**. The break still runs at the player's chosen quality and duration. No media URLs, playlists, cookies or credentials are read or redirected. The overlay and cosmetic hiding add no network counts.

The script restores the previous mute state when the marker disappears, the player is replaced or protection stops. **Show** or unmuting dismisses suppression for the current marker. A channel path change or a marker lasting over five minutes also releases the player. A player-scoped observer handles changes. A 1.5-second scan discovers new players and visibility changes.

The global, site, ads and Twitch controls apply immediately. Hiding selected display ad slots also requires cosmetic hiding. Reload a page after updating or removing the extension.

Embedded players, ambiguous multi-video layouts, ads without visible markers and changed site markup can escape detection. A delayed or stale marker can briefly suppress normal content. Twitch may override audio changes. Marker names such as video-ad-label and video-ad-countdown are also documented in [uAssets experimental filters](https://github.com/uBlockOrigin/uAssets/blob/master/filters/experimental.txt).

Run `node tests/twitch.mjs` after installing the project's Playwright browser. This exercises the real content script in a temporary Chromium extension against a local DOM fixture, including site exceptions, manual overrides, navigation and player replacement. Live ad inventory and playback quality require separate viewing tests.
