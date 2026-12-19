# Twitch live protection

The Twitch toggle applies to top-level Twitch web, mobile and player pages. Enable both global protection and Ads, then reload Twitch. Allowlisted sites bypass the feature. Display-slot hiding also requires cosmetic filtering.

## Playback

The main-world script recognizes Twitch's Amazon IVS worker bootstrap at document start. It adds a local fetch wrapper to that worker. The isolated script sends the user's enabled state and controls a removable stylesheet. The worker tracks the live channel master playlist and matches individual media playlists to their advertised variants.

The page requests the popout profile for ordinary site live playback and retries the original GraphQL request if Twitch declines. The channel page and native controls stay in place.

Playlist markers, player ad labels and active previews trigger staggered searches across ten playback profiles. The worker remembers successful profiles for the channel. It checks resolution, frame rate, codecs, advertised bandwidth and timestamps before switching. It can recover a live tail of three or more segments after a completed ad break. Each search has a 1.9 second deadline and failed searches back off for 2.2 seconds.

On a picture-by-picture request, the worker can prepare up to three full-quality variant URLs for 20 seconds. A slow HD probe may finish after a preview wins and is checked again on the next poll. With preview enabled, the worker can request Android autoplay and picture-by-picture variants directly. This approach draws on [TTV AB](https://github.com/GosuDRM/TTV-AB) and [Purple](https://github.com/arthurbolsoni/Purple-adblock). A preview request can start the search early. The worker accepts a lower resolution with the same audio codec, giving HD another 300 ms once a clean backup arrives. It retries HD every eight seconds during continued playlist updates and checks for two consecutive unmarked polls before releasing a working backup.

On failure or mismatch the player gets its original response. Video ads can play during a break, especially when every version has ads, the timing differs or Twitch changes its player. By default the extension leaves the video element, mute and volume controls alone. Twitch's player can still adapt quality. Matching playlist metadata cannot guarantee perceptual quality, sample rate or uninterrupted playback. Separate client-side ad players, VOD, clips and third-party embeds are outside this implementation.

Under Protection, **Use Twitch preview during ads** is optional. When the live preview starts playing, it can immediately fill the video area beneath Twitch controls while full-quality recovery runs. Audio transfers to the preview and returns when the preview disappears, stalls, or protection stops. When the main player fetches two distinct segments from a checked HD playlist, reaches at least 720p and plays past its previous buffer, the preview can give way to the main player during the break. This is a playback heuristic. It cannot verify the content of individual frames. Preview quality may be lower. This approach was informed by [StreamXR’s player observations](https://github.com/FauxxYT/StreamXR/blob/main/docs/twitch.md) and [Twitch Ads Dodger](https://addons.mozilla.org/en-US/firefox/addon/twitch-ads-dodger/).

The player hides ad labels, banners and associated calls to action using known selectors and German and English player text.

## Privacy and counting

The additional requests use Twitch GraphQL, Usher and Twitch video hosts. They include the channel name and public playback parameters, omit browser credentials and use no external proxy. Playlist addresses and signatures stay in the worker's memory. A successful replacement adds one ad count, rate-limited to once per 30 seconds per page across workers. The badge shows the total for that tab. A replacement measures a playlist substitution, not verified viewing time saved.

## Research and testing

The alternate-player approach and timing checks draw on [TwitchAdSolutions VAFT](https://github.com/Helli24/TwitchAdSolutions/tree/0f4c2961da070d27d1b2c0285e2faca0f47e2663) and [reports on ad-filled alternatives](https://github.com/Helli24/TwitchAdSolutions/issues/36). LumaBlock implements its own worker integration. It ships no downloaded userscript. See the [MIT notice](../extension/data/TwitchAdSolutions-LICENSE.txt).

Run npm run build and node tests/twitch.mjs for the local Chromium fixture. It checks worker injection, replacement and recovery, rejection of lower resolution and different audio codecs, unavailable backups, counting and disabling protection. Live verification requires a separate viewing session.
