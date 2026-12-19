# Twitch live protection

The Twitch toggle applies to top-level Twitch web, mobile and player pages. Enable both global protection and Ads, then reload Twitch. Allowlisted sites bypass the feature. Display-slot hiding also requires cosmetic filtering.

## Playback

The main-world script recognizes Twitch's Amazon IVS worker bootstrap at document start. It adds a local fetch wrapper to that worker. The isolated script sends the user's enabled state and controls a removable stylesheet. The worker tracks the live channel master playlist and matches individual media playlists to their advertised variants.

A marked break or active picture-by-picture preview triggers staggered requests for matching public streams. LumaBlock tries web, PS4 and Android variants as well as popout, mobile web and embed, preferring the previous winner for that channel. Only a clean live playlist with matching resolution, frame rate and codec strings and at least the advertised bandwidth qualifies. The wrapper checks segment timing, aligns sequence numbers and resolves relative media URLs. It reuses the successful playlist until the original runs clean. Each lookup has a 1.5 second deadline. Failed searches back off for 3.2 seconds.

On failure or mismatch the player gets its original response. Video ads can play during a break, especially when every version has ads, the timing differs or Twitch changes its player. By default the extension leaves the video element, mute and volume controls alone. Twitch's player can still adapt quality. Matching playlist metadata cannot guarantee perceptual quality, sample rate or uninterrupted playback. Separate client-side ad players, VOD, clips and third-party embeds are outside this implementation.

Under Protection, **Use Twitch preview during ads** is optional. When full-quality replacements fail, it draws the live preview from above chat onto the main player and transfers audio to the preview. It restores the original audio state when the preview disappears, a full-quality replacement succeeds, or the feature is disabled. Preview quality may be lower. This approach was informed by [StreamXR’s player observations](https://github.com/FauxxYT/StreamXR/blob/main/docs/twitch.md) and [Twitch Ads Dodger](https://addons.mozilla.org/en-US/firefox/addon/twitch-ads-dodger/).

The player hides ad labels, banners and associated calls to action using known selectors and German and English player text.

## Privacy and counting

The additional requests use Twitch GraphQL, Usher and Twitch video hosts. They include the channel name and public playback parameters, omit browser credentials and use no external proxy. Playlist addresses and signatures stay in the worker's memory. A successful replacement adds one ad count, rate-limited to once per 30 seconds per page across workers. The badge shows the total for that tab. A replacement measures a playlist substitution, not verified viewing time saved.

## Research and testing

The alternate-player approach and timing checks draw on [TwitchAdSolutions VAFT](https://github.com/Helli24/TwitchAdSolutions/tree/0f4c2961da070d27d1b2c0285e2faca0f47e2663) and [reports on ad-filled alternatives](https://github.com/Helli24/TwitchAdSolutions/issues/36). LumaBlock implements its own worker integration. It ships no downloaded userscript. See the [MIT notice](../extension/data/TwitchAdSolutions-LICENSE.txt).

Run npm run build and node tests/twitch.mjs for the local Chromium fixture. It checks worker injection, replacement and recovery, rejection of lower resolution and different audio codecs, unavailable backups, counting and disabling protection. Live verification requires a separate viewing session.
