# Web audio protection

With protection, ads and audio enabled, LumaBlock blocks requests to the
Spotify ad-logic path on open.spotify.com and the SoundCloud audio-ads
endpoint on soundcloud.com. The usual site allowlist applies. With cosmetic
filtering enabled it also hides Spotify's leaderboard slot and SoundCloud
list items marked as promoted. General domain filters operate independently.

Spotify can deliver audio through detached media elements. When a visible
now-playing bar or widget identifies an advertisement, LumaBlock temporarily
mutes the Spotify tab through Chrome. This silences all local sound in the
tab during that break, including simultaneous previews. It leaves the player
volume, media files, quality, playback speed, DRM and reporting untouched.
Chrome must identify LumaBlock as the current owner of a mute before it
will restore sound. A manual unmute is respected for the rest of that
continuous ad indication. Muting does not shorten the break.

The detector ignores titles, song lengths and page-wide ad labels. Markers
can change or lag playback, so an ad may remain audible or the start of
a song may be quiet. SoundCloud has no tab muting. These protections do
not cover native apps, remote playback, or sponsorships baked into a track.
If playback stalls, disable audio protection and reload the tab. Turning off
or uninstalling the whole extension while muted may require restoring sound
through Chrome's tab menu.

## Evidence and checks

- [AdGuard Base](https://filters.adtidy.org/extension/chromium/filters/2.txt)
  lists the Spotify ad-logic path and SoundCloud audio-ads requests.
  Shared media CDN rules and media substitution were deliberately excluded.
- [EasyList](https://easylist.to/easylist/easylist.txt) lists the leaderboard
  slot and SoundCloud audio-ads query.
- [uAssets](https://github.com/uBlockOrigin/uAssets/blob/master/filters/filters.txt)
  identifies SoundCloud promoted list entries.
- [Mutify](https://github.com/seekerlee/mutify) documents Spotify's
  data-testadtype, data-context-item-type and ad-controls signals.
  [Spotify Ad Skipper](https://github.com/skgtheking/spotify-ad-skipper)
  documents the context-item-info-ad-subtitle marker.

Run `npm run build` then `node tests/audio.mjs`. This uses the built extension
in a temporary Chromium profile with fixture pages. It checks Chrome rule
matching, tab muting, manual override, restoration, settings, and cosmetics.
It does not establish a live signed-in ad removal rate.
