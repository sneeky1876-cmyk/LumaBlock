// LumaBlock Google IMA SDK surrogate stub so video players skip pre-rolls cleanly.
(() => {
  const noop = () => {};
  const listeners = new Map();
  class EventTargetStub {
    addEventListener(type, fn) {
      if (typeof fn !== 'function') return;
      if (!listeners.has(this)) listeners.set(this, new Map());
      const map = listeners.get(this);
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
    }
    removeEventListener(type, fn) { listeners.get(this)?.get(type)?.delete(fn); }
    _emit(type, data) {
      for (const fn of listeners.get(this)?.get(type) || []) {
        try { fn(data); } catch {}
      }
    }
  }
  const AdErrorEvent = { Type: { AD_ERROR: 'adError' } };
  const AdsManagerLoadedEvent = { Type: { ADS_MANAGER_LOADED: 'adsManagerLoaded' } };
  const AdEvent = { Type: { ALL_ADS_COMPLETED: 'allAdsCompleted', COMPLETE: 'complete', CONTENT_RESUME_REQUESTED: 'contentResumeRequested', CONTENT_PAUSE_REQUESTED: 'contentPauseRequested', LOADED: 'loaded', STARTED: 'started' } };
  class AdsManager extends EventTargetStub {
    init() {}
    start() {
      setTimeout(() => {
        this._emit(AdEvent.Type.CONTENT_RESUME_REQUESTED, { type: AdEvent.Type.CONTENT_RESUME_REQUESTED });
        this._emit(AdEvent.Type.ALL_ADS_COMPLETED, { type: AdEvent.Type.ALL_ADS_COMPLETED });
      }, 0);
    }
    destroy() {}
    resize() {}
    pause() {}
    resume() {}
    stop() {}
    setVolume() {}
    getVolume() { return 0; }
    getRemainingTime() { return 0; }
    getCuePoints() { return []; }
  }
  class AdsLoader extends EventTargetStub {
    contentComplete() {}
    destroy() {}
    getSettings() { return settings; }
    requestAds() {
      const mgr = new AdsManager();
      setTimeout(() => {
        this._emit(AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED, {
          getAdsManager: () => mgr
        });
      }, 0);
    }
  }
  const settings = {
    setVpaidMode: noop, setLocale: noop, setNumRedirects: noop,
    setPlayerType: noop, setPlayerVersion: noop, setPpid: noop,
    setAutoPlayAdBreaks: noop, setDisableCustomPlaybackForIOS10Plus: noop,
    setSessionId: noop, setCookiesEnabled: noop
  };
  window.google = window.google || {};
  window.google.ima = window.google.ima || {
    AdDisplayContainer: class { initialize() {} destroy() {} },
    AdsLoader,
    AdsManager,
    AdsManagerLoadedEvent,
    AdsRenderingSettings: class {},
    AdsRequest: class {},
    AdErrorEvent,
    AdEvent,
    ImaSdkSettings: { VpaidMode: { DISABLED: 0, ENABLED: 1, INSECURE: 2 } },
    OmidAccessMode: { FULL: 'full', DOMAIN: 'domain', LIMITED: 'limited' },
    UiElements: { AD_ATTRIBUTION: 'adAttribution', COUNTDOWN: 'countdown' },
    ViewMode: { NORMAL: 'normal', FULLSCREEN: 'fullscreen' },
    settings,
    VERSION: '3.600.0'
  };
})();
