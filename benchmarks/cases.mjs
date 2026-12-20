const words=s=>s.trim().split(/\s+/)
export const ads=words(`
pagead2.googlesyndication.com/pagead/js/adsbygoogle.js securepubads.g.doubleclick.net/tag/js/gpt.js
ad.doubleclick.net/adj/test googleads.g.doubleclick.net/pagead/ads www.googletagservices.com/tag/js/gpt.js
imasdk.googleapis.com/js/sdkloader/ima3.js c.amazon-adsystem.com/aax2/apstag.js aax-us-east.amazon-adsystem.com
ib.adnxs.com secure.adnxs.com acdn.adnxs.com/prebid/prebid.js ads.pubmatic.com image6.pubmatic.com
fastlane.rubiconproject.com prebid.adnxs.com bidder.criteo.com static.criteo.net/js/ld/ld.js
cdn.taboola.com/libtrc/test/loader.js widgets.outbrain.com/outbrain.js trc.taboola.com
ads.yahoo.com adservice.google.com tpc.googlesyndication.com cdn.adsafeprotected.com
cdn.doubleverify.com delivery.adrecover.com go.ezodn.com cdn.adpushup.com
ads.stickyadstv.com ads.tremorhub.com adserving.yahoo.com video.unrulymedia.com
ads.teads.tv cdn.teads.tv cdn.flashtalking.com bs.serving-sys.com
adserver.adtech.de adform.net track.adform.net s0.2mdn.net ads.linkedin.com
ads-twitter.com ads.reddit.com ads.youtube.com ads.tiktok.com ads.pinterest.com
ads.snapchat.com ads.spotify.com ads.twitch.tv cdn.bidr.io`)
export const trackers=words(`
www.google-analytics.com/analytics.js www.googletagmanager.com/gtm.js stats.g.doubleclick.net
analytics.google.com region1.google-analytics.com/g/collect connect.facebook.net/en_US/fbevents.js
www.facebook.com/tr/ bat.bing.com/bat.js analytics.twitter.com static.ads-twitter.com/uwt.js
snap.licdn.com/li.lms-analytics/insight.min.js analytics.tiktok.com/i18n/pixel/events.js
ct.pinterest.com s.pinimg.com/ct/core.js sc-static.net/scevent.min.js
cdn.segment.com/analytics.js api.segment.io/v1/t api.mixpanel.com cdn.mxpnl.com
cdn.amplitude.com api.amplitude.com cdn.heap.io heapanalytics.com
static.hotjar.com/c/hotjar.js script.hotjar.com www.clarity.ms/tag/test
rs.fullstory.com/s/fs.js edge.fullstory.com cdn.mouseflow.com cdn.luckyorange.com
cdn.logrocket.io cdn.inspectlet.com www.smartlook.com recorder.smartlook.com
cdn.rudderlabs.com cdn.pendo.io cdn.optimizely.com sb.scorecardresearch.com/beacon.js
pixel.quantserve.com secure.quantserve.com/quant.js static.chartbeat.com/js/chartbeat.js
api.chartbeat.com metrics.brightcove.com bam.nr-data.net js-agent.newrelic.com
browser.sentry-cdn.com cdn.metrica.yandex.ru mc.yandex.ru/metrika/tag.js
plausible.io/js/script.js stats.wp.com/e.js`)
export const miners=words(`
coinhive.com/lib/coinhive.min.js authedmine.com coinhive.io
coin-hive.com cryptoloot.pro crypto-loot.com webminepool.com webmine.pro
coinimp.com www.coinimp.com/lib/coinimp.min.js miner.pr0gramm.com jsecoin.com
minero.cc browsermine.com webminerpool.com monerominer.rocks
minr.pw coinblind.com coinhiveproxy.com deepminer.net`)
export const paths=words(`ads.js adserver/serve.js banner-ad.js assets/advertisement.js pagead.js
showads.js popunder.js prebid.js ads/banner.js tracking/pixel.gif analytics.js stats/collect
tracker.js doubleclick.js sponsored.js`).map(p=>'publisher.test/'+p)
export const cosmetics=words(`ad-banner adsbygoogle ad-slot advertisement ad-container sponsored-ad adsbox ad-leaderboard ad-wrapper ad-placement banner-ads ad-unit ad-sidebar ad-space ad-placeholder cookie-banner cookie-consent cookie-notice cookie-law-info-bar onetrust-banner-sdk`)
export const assets=words(`cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js
fonts.gstatic.com/s/roboto/font.woff2 images.unsplash.com/photo-1 www.google.com/recaptcha/api.js
challenges.cloudflare.com/turnstile/v0/api.js accounts.google.com/gsi/client login.microsoftonline.com/common/oauth2/v2.0/authorize
js.stripe.com/v3/ www.paypal.com/sdk/js maps.googleapis.com/maps/api/js api.github.com/repos
i.ytimg.com/vi/abc/hqdefault.jpg static-cdn.jtvnw.net/previews-ttv/live_user_test.jpg cdn.shopify.com/s/files/image.jpg`)
export const content=words('article navigation player-controls shop-cart search-results')
export const params=words('utm_source utm_campaign fbclid gclid msclkid mc_eid')
export const groups={ads,trackers,miners,paths,cosmetics,privacy:['Sec-GPC','navigator.globalPrivacyControl','Referer removed','UA hint removed',...params,'beacon','tracking pixel'],interruptions:['automatic popup','synthetic link','ad-interstitial','popup-ad','adblock-overlay'],integrity:[...assets,...content]}
export const weights=[25,25,12,10,12,10,6]
