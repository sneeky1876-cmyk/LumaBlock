// Dedicated ad-decision endpoints only. Do not match shared audio CDN paths.
export const audioRules = [
  {topDomains:['open.spotify.com'], urlFilter:'||spotify.com/ad-logic/'},
  {topDomains:['soundcloud.com'], urlFilter:'||soundcloud.com/audio-ads^'}
]
