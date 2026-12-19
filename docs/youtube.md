# YouTube protection (beta)

On top-level YouTube watch pages, a page-world script removes explicit client-side ad schedules from playable initial responses and supported same-origin player fetches. The video format list, captions, audio settings and stream URLs stay under YouTube's control. The script processes responses locally.

An isolated script watches the active player for ad-state changes. It activates visible, enabled YouTube skip buttons. During marked ads it retries every 250 ms, and can jump to the end of a separate short, seekable ad clip when the original media source is known. It never covers the video, changes playback speed or mutes the player. A transition out of ad mode following intervention counts once. Removing metadata or hiding promoted cards adds no count.

Global protection, Ads, the YouTube switch and the site allowlist control these scripts. Cosmetic hiding separately controls promoted cards and banner slots. Reload YouTube after settings changes to obtain fresh playback data. Already processed responses cannot be restored in place.

Ads delivered on the same timeline as the program, server-side insertions, third-party embeds, changed player markup or early responses may escape the beta. Network conditions and YouTube's quality selection still affect playback.

Run `node tests/youtube.mjs` after installing Playwright and its Chromium build. The isolated fixture tests initial and fetched player metadata, skip button timing, the count, untouched video controls, site exceptions and the YouTube switch. Real ad availability varies by account and region.
