# Page protection

LumaBlock runs two small scripts in top-level HTTP and HTTPS documents. Neither reads the page's text, submits a URL, polls for changes, nor inspects network payloads. Both are declared at document start. Chrome describes the execution environments in its [content scripts guide](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts).

## What gets blocked

When popup protection is enabled, the main-world wrapper declines `window.open` calls targeting a new window without transient user activation. It returns `null`, matching the usual [blocked popup return value](https://developer.mozilla.org/en-US/docs/Web/API/Window/open). Calls during activation and named or reserved targets pass through to the browser. The browser's own popup policy still applies.

The isolated script reads preferences locally, rechecks them on back/forward cache restoration, and listens for changes. A site exception includes its subdomains. Pausing protection restores the original function if LumaBlock still owns the wrapper. Protection begins after the first settings read to avoid interfering with exempt pages.

Cosmetic hiding uses one removable constructed stylesheet per page. It covers common ad slots including Google Publisher Tags and AdSense containers. CSS handles new matching elements without a mutation observer. Turning off ad blocking or cosmetic hiding removes the stylesheet. Hiding an element does not increment a network counter.

## Privacy and limitations

The scripts exchange a per-document random channel identifier at startup, a boolean for popup protection and a notification for each denied call. Only the isolated script can send the extension's popup count message. There are no destination URLs or user rules in that message. The counter records intervention attempts, including calls Chrome itself might also decline. Reports are capped at ten per second per document.

The main world is page-controlled. A page may tamper with the wrapper or its signals, so treat popup counts as best-effort. The bridge cannot change settings or issue privileged commands. The wrapper skips earlier overrides, cached native references, navigations from frames, and click-triggered popunders. Delayed legitimate popups may be declined after activation expires. A page may also use an ad-like CSS class for unrelated content. In either case, pause protection for that site and reload. Reload open tabs after installing or reloading the extension.
