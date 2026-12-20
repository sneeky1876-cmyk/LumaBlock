// Neutralize Spotify Web Player audio ads in MAIN world without stalling playback.
// Combines uBlock Origin Lite (track-playback + storage-resolve v1 + RegExp shim),
// AdGuard Base (Promise _getCacheKey spotify:ad: hook), and media-element ad URL guards.
(() => {
  const SILENT_MP4_B64 = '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'
  const SILENT_MP4 = 'data:video/mp4;base64,' + SILENT_MP4_B64
  const SILENT_PREFIX = SILENT_MP4.slice(0, 40)

  let enabled = false
  let cachedBytes = null

  function silentBytes() {
    if (cachedBytes) return cachedBytes
    const bin = atob(SILENT_MP4_B64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    cachedBytes = bytes
    return bytes
  }

  function parseUrl(raw) {
    if (raw instanceof URL) raw = raw.href
    if (typeof raw !== 'string' || !raw || raw.startsWith('data:') || raw.startsWith('blob:')) return null
    try { return new URL(raw, location.href) } catch { return null }
  }

  function hostMatches(host, domain) {
    return host === domain || host.endsWith('.' + domain)
  }

  // Dedicated ad-only audio hosts/paths (never serve songs, previews, or podcasts).
  function isDedicatedAdAudioUrl(raw) {
    const u = parseUrl(raw)
    if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:')) return false
    const host = u.hostname.toLowerCase()
    const path = u.pathname.toLowerCase()
    if (hostMatches(host, 'adstudio-assets.scdn.co') ||
        hostMatches(host, 'amillionads.com') ||
        hostMatches(host, 'adxcel.com')) return true
    if (hostMatches(host, 'scdn.co') && path.startsWith('/mp3-ad/')) return true
    return false
  }

  // Media-element ($media) ad URLs from uBlock Origin & AdGuard Base.
  // Real DRM songs play via MediaSource blob: URLs + XHR/fetch, never direct <audio src>.
  function isMediaAdUrl(raw) {
    if (isDedicatedAdAudioUrl(raw)) return true
    const u = parseUrl(raw)
    if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:')) return false
    const host = u.hostname.toLowerCase()
    const path = u.pathname.toLowerCase()
    if (hostMatches(host, '2mdn.net')) return true
    if (hostMatches(host, 'spotifycdn.com') && path.startsWith('/audio/')) return true
    if (hostMatches(host, 'scdn.co') && (path.startsWith('/audio/') || path.startsWith('/mp3/'))) return true
    if (/^audio-[a-z0-9-]+-spotify-com\.akamaized\.net$/.test(host) && path.startsWith('/audio/')) return true
    if (hostMatches(host, 'spotify.com') && path.startsWith('/ad-logic/')) return true
    return false
  }

  function isTrackPlaybackUrl(raw) {
    const u = parseUrl(raw)
    if (!u || !hostMatches(u.hostname.toLowerCase(), 'spotify.com')) return false
    return u.pathname.toLowerCase().includes('/track-playback')
  }

  // Legacy v1 storage-resolve used for unencrypted ad audio (never matches /v2/ DRM songs or prefetch).
  function isLegacyStorageResolveUrl(raw) {
    const u = parseUrl(raw)
    if (!u || !hostMatches(u.hostname.toLowerCase(), 'spotify.com')) return false
    return /^\/storage-resolve\/files\/audio\/interactive(?:\/|$)/i.test(u.pathname)
  }

  function scrubManifestEntry(item) {
    let changed = false
    if ('file_id' in item && item.file_id !== 1) {
      item.file_id = 1
      changed = true
    }
    if (typeof item.file_url === 'string' && item.file_url !== SILENT_MP4) {
      item.file_url = SILENT_MP4
      changed = true
    } else if (typeof item.url === 'string' && item.url !== SILENT_MP4) {
      item.url = SILENT_MP4
      changed = true
    }
    return changed
  }

  function scrubManifestMap(entries) {
    if (!entries || typeof entries !== 'object') return false
    let changed = false
    if (Array.isArray(entries)) {
      for (let i = 0; i < entries.length; i++) {
        const item = entries[i]
        if (typeof item === 'string' && item !== SILENT_MP4) {
          entries[i] = SILENT_MP4
          changed = true
        } else if (item && typeof item === 'object') {
          changed = scrubManifestEntry(item) || changed
        }
      }
    } else {
      for (const key of Object.keys(entries)) {
        const item = entries[key]
        if (typeof item === 'string' && item !== SILENT_MP4) {
          entries[key] = SILENT_MP4
          changed = true
        } else if (item && typeof item === 'object') {
          changed = scrubManifestEntry(item) || changed
        }
      }
    }
    return changed
  }

  function scrubTrack(track) {
    if (!track || typeof track !== 'object') return false
    const uri = track.metadata?.uri ?? track.uri
    if (typeof uri !== 'string' || !uri.startsWith('spotify:ad:')) return false
    let changed = false
    const manifest = track.manifest
    if (manifest && typeof manifest === 'object') {
      for (const key of ['file_urls_mp3', 'file_urls_mp4', 'file_urls_ogg', 'file_urls_aac']) {
        if (manifest[key]) changed = scrubManifestMap(manifest[key]) || changed
      }
    }
    if (typeof track._url === 'string' && track._url !== SILENT_MP4) {
      track._url = SILENT_MP4
      changed = true
    }
    return changed
  }

  function scrubAdTracks(root, seen = new WeakSet(), depth = 0) {
    if (!root || typeof root !== 'object' || depth > 12 || seen.has(root)) return false
    seen.add(root)
    let changed = false
    if (Array.isArray(root)) {
      for (const item of root) changed = scrubAdTracks(item, seen, depth + 1) || changed
      return changed
    }
    if (scrubTrack(root)) changed = true
    if (root.tracks && typeof root.tracks === 'object') {
      const tracks = Array.isArray(root.tracks) ? root.tracks : Object.values(root.tracks)
      for (const track of tracks) changed = scrubTrack(track) || changed
    }
    if (root.state_machine && typeof root.state_machine === 'object') {
      changed = scrubAdTracks(root.state_machine, seen, depth + 1) || changed
    }
    for (const key of ['payloads', 'payload', 'state_ref', 'cluster', 'player_state', 'data', 'response']) {
      if (root[key] && typeof root[key] === 'object') {
        changed = scrubAdTracks(root[key], seen, depth + 1) || changed
      }
    }
    return changed
  }

  function scrubStorageResolve(data) {
    if (!data || typeof data !== 'object') return false
    if (Array.isArray(data.cdnurl) && data.cdnurl.length) {
      if (data.cdnurl.length === 1 && data.cdnurl[0] === SILENT_MP4) return false
      data.cdnurl = [SILENT_MP4]
      return true
    }
    return false
  }

  function endpointKind(url) {
    if (isTrackPlaybackUrl(url)) return 'track-playback'
    if (isLegacyStorageResolveUrl(url)) return 'storage-resolve'
    return ''
  }

  let spChannel = ''
  function connectSp(event) {
    if (typeof event.detail !== 'string' || !/^[0-9a-f]{32}$/.test(event.detail)) return
    event.stopImmediatePropagation()
    window.removeEventListener('lumablock:sp-connect', connectSp, true)
    spChannel = event.detail
    window.addEventListener(spChannel + ':state', ev => {
      enabled = ev.detail === true
    })
    window.dispatchEvent(new Event(spChannel + ':connected'))
  }
  window.addEventListener('lumablock:sp-connect', connectSp, true)

  // 1. Allow Spotify URL-protocol RegExp checks to accept our silent MP4 data URI (uBOL).
  const origTest = RegExp.prototype.test
  const protocolChecks = new Set(['^https?:\\/\\/', '^https?:', '^https:\\/\\/', '^https:'])
  RegExp.prototype.test = function(str) {
    if (enabled && typeof str === 'string' && str.length > 40 &&
        str.charCodeAt(0) === 100 && str.startsWith(SILENT_PREFIX) &&
        protocolChecks.has(this.source)) {
      return origTest.call(this, 'https://')
    }
    return origTest.call(this, str)
  }

  // 2. Neutralize spotify:ad: track descriptors in Spotify's internal player Promise chain (AdGuard).
  const origThen = Promise.prototype.then
  const fnToString = Function.prototype.toString
  const wrappedFns = new WeakMap()
  const checkedFns = new WeakSet()
  function wrapAdResolver(fn) {
    if (typeof fn !== 'function') return fn
    const cached = wrappedFns.get(fn)
    if (cached) return cached
    if (checkedFns.has(fn)) return fn
    checkedFns.add(fn)
    try {
      if (!fnToString.call(fn).includes('this._getCacheKey')) return fn
    } catch { return fn }
    const wrapped = new Proxy(fn, {
      apply(target, thisArg, args) {
        if (enabled) {
          try {
            const item = args[0]
            if (item && typeof item._uri === 'string' && item._uri.startsWith('spotify:ad:') && item._url) {
              item._url = SILENT_MP4
            }
          } catch {}
        }
        return Reflect.apply(target, thisArg, args)
      }
    })
    wrappedFns.set(fn, wrapped)
    return wrapped
  }
  Promise.prototype.then = function(onFulfilled, onRejected) {
    if (enabled && typeof onFulfilled === 'function') {
      onFulfilled = wrapAdResolver(onFulfilled)
    }
    return origThen.call(this, onFulfilled, onRejected)
  }

  // 3. Scrub spotify:ad: manifests parsed from WebSocket (dealer.spotify.com) or cached JSON.
  const origParse = JSON.parse
  JSON.parse = function(...args) {
    const data = Reflect.apply(origParse, this, args)
    if (!enabled || !data || typeof data !== 'object') return data
    const raw = args[0]
    if (typeof raw !== 'string' || !raw.includes('spotify:ad:')) return data
    try { scrubAdTracks(data) } catch {}
    return data
  }

  // 4. Intercept fetch() for /track-playback, legacy v1 /storage-resolve, and dedicated ad-audio URLs.
  const origFetch = window.fetch
  function requestUrl(input) {
    if (typeof input === 'string') return input
    if (input instanceof URL) return input.href
    if (input && typeof input.url === 'string') return input.url
    return ''
  }
  function silentMediaResponse(url) {
    const bytes = silentBytes()
    const response = new Response(bytes.slice(), {
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'video/mp4', 'content-length': String(bytes.byteLength) }
    })
    try { Object.defineProperty(response, 'url', { value: url }) } catch {}
    return response
  }
  function rewriteJsonText(text, kind) {
    if (kind === 'track-playback' && !text.includes('spotify:ad:')) return null
    let data
    try { data = origParse(text) } catch { return null }
    const changed = kind === 'track-playback' ? scrubAdTracks(data) : scrubStorageResolve(data)
    return changed ? JSON.stringify(data) : null
  }
  window.fetch = async function(...args) {
    if (!enabled) return Reflect.apply(origFetch, this, args)
    const reqUrl = requestUrl(args[0])
    if (isDedicatedAdAudioUrl(reqUrl)) return silentMediaResponse(reqUrl)
    const original = await Reflect.apply(origFetch, this, args)
    if (!enabled || !original.ok) return original
    const kind = endpointKind(original.url || reqUrl)
    if (!kind) return original
    const ct = original.headers.get('content-type') || ''
    if (ct && !/(?:json|text\/plain)/i.test(ct)) return original
    try {
      const text = await original.clone().text()
      const rewritten = rewriteJsonText(text, kind)
      if (rewritten === null) return original
      const headers = new Headers(original.headers)
      headers.delete('content-length')
      headers.delete('content-encoding')
      const response = new Response(rewritten, {
        status: original.status,
        statusText: original.statusText,
        headers
      })
      for (const key of ['url', 'type', 'redirected']) {
        try { Object.defineProperty(response, key, { value: original[key] }) } catch {}
      }
      return response
    } catch { return original }
  }

  // 5. Intercept XMLHttpRequest for the same endpoints so both fetch and XHR paths are covered.
  const xhrProto = XMLHttpRequest.prototype
  const origOpen = xhrProto.open
  xhrProto.open = function(method, url, ...rest) {
    if (enabled && isDedicatedAdAudioUrl(url)) {
      url = SILENT_MP4
    }
    return origOpen.call(this, method, url, ...rest)
  }
  const xhrCache = new WeakMap()
  for (const key of ['response', 'responseText']) {
    const desc = Object.getOwnPropertyDescriptor(xhrProto, key)
    if (!desc?.configurable || !desc.get) continue
    Object.defineProperty(xhrProto, key, {
      ...desc,
      get() {
        const value = desc.get.call(this)
        if (!enabled || this.readyState !== 4 || this.status !== 200) return value
        const kind = endpointKind(this.responseURL)
        if (!kind) return value
        if (this.responseType === 'json') {
          try {
            if (kind === 'track-playback') scrubAdTracks(value)
            else scrubStorageResolve(value)
          } catch {}
          return value
        }
        if (typeof value !== 'string') return value
        try {
          const prev = xhrCache.get(this)
          if (prev?.input === value && prev.kind === kind) return prev.output
          const rewritten = rewriteJsonText(value, kind)
          const output = rewritten === null ? value : rewritten
          xhrCache.set(this, { input: value, output, kind })
          return output
        } catch { return value }
      }
    })
  }

  // 6. Swap direct <audio>/<video>/<source> and new Audio() ad-media URLs to silent MP4
  //    before network load (avoids Chromium MV3 ERR_UNSAFE_REDIRECT stalls).
  for (const proto of [HTMLMediaElement.prototype, HTMLSourceElement.prototype]) {
    const desc = Object.getOwnPropertyDescriptor(proto, 'src')
    if (!desc?.configurable || !desc.set) continue
    Object.defineProperty(proto, 'src', {
      ...desc,
      set(value) {
        if (enabled && isMediaAdUrl(value)) value = SILENT_MP4
        return desc.set.call(this, value)
      }
    })
  }
  const origSetAttr = Element.prototype.setAttribute
  Element.prototype.setAttribute = function(name, value) {
    if (enabled && typeof name === 'string' && name.toLowerCase() === 'src' &&
        (this instanceof HTMLMediaElement || this instanceof HTMLSourceElement) &&
        isMediaAdUrl(value)) {
      value = SILENT_MP4
    }
    return origSetAttr.call(this, name, value)
  }
  if (typeof window.Audio === 'function') {
    window.Audio = new Proxy(window.Audio, {
      construct(target, args, newTarget) {
        if (enabled && args.length > 0 && isMediaAdUrl(args[0])) {
          args = [SILENT_MP4, ...args.slice(1)]
        }
        return Reflect.construct(target, args, newTarget)
      }
    })
  }

  window.dispatchEvent(new Event('lumablock:spotify-ready'))
})()
