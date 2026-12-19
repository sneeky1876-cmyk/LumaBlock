# YouTube protection (beta)

On supported YouTube pages, LumaBlock removes client-side ad schedules from the initial player data, parsed JSON and same-origin fetch and XMLHttpRequest responses for player, get_watch, watch and playlist requests. Fetch returns when response headers are available, and filtering runs when the full targeted JSON body has arrived. Re-reading the initial response checks it again for schedules added later. The script keeps a local cache of up to 32 video IDs and durations for the current page, including responses without ad schedules. It leaves stream URLs, adaptive formats, quality selection, captions and audio settings under YouTube’s control.

The fallback watches the player for immediate ad-state changes and checks every 120 ms during a break. Other player DOM updates are coalesced into short batches. It clicks a visible, enabled skip button when available. With no working button, it can seek to the end of a clip up to three minutes long if the end is seekable and visible ad indicators accompany the player’s ad state. It checks each new clip, including consecutive pre-rolls on the same player, and resets its source history when the selected video changes.

The fallback avoids a previously observed program source and media matching the selected video’s known duration. Without either reference, it requires a visible countdown matching the media clock. These checks are heuristic. The script never covers the video, changes speed or mutes the player. A transition out of ad mode following intervention counts once per break. Metadata and cosmetic filtering add no count.

Global protection, Ads, the YouTube switch and the site allowlist control these scripts. Cosmetic hiding separately controls promoted cards and banner slots. Reload YouTube after settings changes to obtain fresh playback data. Already processed responses cannot be restored in place.

Ads delivered on the same timeline as the program, server-side insertions, third-party embeds, changed markup, non-seekable clips and early responses may escape the beta.

Run `node tests/youtube.mjs` after installing Playwright and its Chromium build. The fixture uses real seekable media in Chromium to simulate two consecutive 15-second pre-rolls without an enabled skip button. It also checks program position, metadata filtering, skip timing, media controls, counting, site exceptions and the YouTube switch. A local HTTP test holds a player response body open for 700 ms and checks that fetch resolves before the body completes, with filtered data available through both JSON and a cloned response. Real startup times and ad availability vary by account and region.

The [uAssets YouTube filters](https://github.com/uBlockOrigin/uAssets/blob/master/filters/filters.txt) informed the choice of endpoints and schedule fields. LumaBlock implements these checks independently and does not download or execute external scriptlets.
