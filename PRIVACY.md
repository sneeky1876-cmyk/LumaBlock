# Privacy Policy / Datenschutzerklärung — VeltGuard

**Effective Date / Stand:** December 20, 2026  
**Extension:** VeltGuard (Browser Extension for Chromium-based Browsers)  
**License:** GNU General Public License v3.0 (`GPL-3.0-only`)

---

## English — Privacy Policy

### 1. Core Principle: Zero Data Collection
VeltGuard has no developer telemetry or remote browsing history. Filtering runs locally. Network exceptions are described below.

### 2. Data Stored Locally on Your Device
To provide blocking and your chosen preferences, VeltGuard stores the following data solely inside your browser's local storage (`chrome.storage.local` and `chrome.storage.session`):
- Your extension settings, allowlisted sites, custom blocked domains, per-site rules, and element picker cosmetic rules.
- Optional imported filter lists or local user scripts you explicitly add.
- Local block counts (rolling 30-day history and lifetime totals) and session request logs (full mode by default where supported, may include URLs) (which clear automatically when your browser closes or when you click **Clear log**).
- Cached snapshots of public filter lists so blocking works offline.

Preferences supports settings backups. Uninstalling clears extension storage. Delete any exported files separately.

### 3. External Network Connections
Network destinations can see your IP address and connection metadata.
1. **Filter list updates** (if **Automatic updates** is enabled, or when you click **Update now** / opt into an Advanced list / subscribe to a custom HTTPS list URL): VeltGuard downloads plain-text filter lists from the public upstream hosts listed in `extension/data/NOTICE.md` using `credentials: 'omit'` and `referrerPolicy: 'no-referrer'` (no cookies, no referrer, no user identifiers).
2. **Optional SponsorBlock API** (strictly **off by default**): Only if you manually enable **Skip sponsored YouTube segments** in Advanced settings, VeltGuard queries the public SponsorBlock API using a privacy-preserving 4-character SHA-256 hash prefix of the YouTube video ID so the full video ID is never sent.

3. **Playback and links:** Twitch playback protection can request alternative playlists and playback tokens from Twitch in the current session. Opening project links contacts GitHub. User scripts you enable can make their own requests and read page data within their granted scope.

### 4. Browser Permissions Used
VeltGuard requests only the permissions required for its advertised ad-blocking, privacy, and security features:
- `declarativeNetRequest`: Compiles and enforces ad, tracker, scam, and privacy header rules natively in the browser.
- `host_permissions` (`http://*/*`, `https://*/*`): Required to block third-party requests, hide ad containers, and guard against pop-ups on websites you visit.
- `storage` & `unlimitedStorage`: Stores your local settings, custom rules, and cached filter lists on-device.
- `alarms`: Schedules periodic filter-list refreshes and temporary site-pause expirations.
- `scripting`: Supports page protection and injects the interactive Element Picker when you click **Pick element** (or press `Alt+Shift+P`).
- `privacy`: Controls browser-level WebRTC IP leak protection, hyperlink auditing (`<a ping>`), and Chrome Privacy Sandbox ad APIs according to your Security settings.
- `favicon`: Displays the active website's icon inside the VeltGuard toolbar popup.
- `userScripts`: Allows running local `.js` scripts that you explicitly import and enable (disabled by default; additionally gated by Chrome's *"Allow User Scripts"* toggle).

### 5. Third-Party Services & Children's Privacy
VeltGuard contains no third-party advertising SDKs, crash reporters, or analytics trackers, and does not knowingly collect information from anyone, including children under 13/16.

### 6. Changes & Contact
Updates to this policy will be published in the project repository alongside the extension release. For privacy inquiries or data-protection questions, contact the maintainer via the [public issue tracker](https://github.com/sneeky1876-cmyk/LumaBlock/issues) without posting sensitive data or contact email listed on the Chrome Web Store / Edge Add-ons listing.

---

## Deutsch — Datenschutzerklärung (DSGVO / GDPR)

### 1. Grundsatz: Keine Datenerhebung
VeltGuard sendet keine Telemetrie und keinen Browserverlauf an den Entwickler. Die Filterung erfolgt lokal. Netzwerkzugriffe sind unten beschrieben.

### 2. Lokal gespeicherte Daten auf Ihrem Gerät
Zur Bereitstellung der Schutzfunktionen speichert VeltGuard ausschließlich im lokalen Browserspeicher (`chrome.storage.local` und `chrome.storage.session`):
- Ihre Einstellungen, Ausnahmelisten (Allowlist), manuell blockierte Domains, seitenspezifische Regeln und ausgeblendete Elemente (Element Picker).
- Optional von Ihnen manuell importierte Filterlisten oder lokale Benutzerskripte.
- Lokale Blockierungszähler (30-Tage-Verlauf und Gesamtzähler) sowie temporäre Sitzungsprotokolle (standardmäßig, soweit unterstützt, mit URLs) (werden beim Schließen des Browsers oder über **Clear log** gelöscht).
- Lokal zwischengespeicherte öffentliche Filterlisten für den Offline-Betrieb.

Die Einstellungen unterstützen Sicherungskopien. Eine Deinstallation löscht den Erweiterungsspeicher. Exportierte Dateien müssen separat gelöscht werden.

### 3. Externe Netzwerkverbindungen
Netzwerkdienste können Ihre IP-Adresse und Verbindungsdaten sehen.
1. **Aktualisierung öffentlicher Filterlisten** (bei aktivierten automatischen Updates, beim Klick auf **Update all**, beim Aktivieren optionaler erweiterter Listen oder eigener HTTPS-Abonnements): Der Abruf erfolgt ohne Cookies (`credentials: 'omit'`) und ohne Referrer (`referrerPolicy: 'no-referrer'`).
2. **Optionales SponsorBlock** (standardmäßig **deaktiviert**): Nur wenn Sie diese Funktion manuell aktivieren, wird ein datensparsames 4-Zeichen-SHA-256-Präfix der YouTube-Video-ID an die öffentliche SponsorBlock-API gesendet, sodass die vollständige Video-ID nicht übertragen wird.

3. **Wiedergabe und Links:** Der Twitch-Schutz kann in der aktuellen Sitzung alternative Wiedergabelisten und Wiedergabe-Token von Twitch abrufen. Projektlinks führen zu GitHub. Aktivierte Benutzerskripte können im zulässigen Bereich Seiteninhalte lesen und eigene Anfragen senden.

### 4. Kontrolle über lokale Daten
Sie können Protokolle löschen, die Protokollierung einschränken und optionale Dienste deaktivieren.

### 5. Kontakt & Änderungen
Änderungen dieser Datenschutzerklärung werden im offiziellen Projekt-Repository sowie im jeweiligen Browser-Store veröffentlicht. Bei Fragen zum Datenschutz erreichen Sie den Entwickler über die im Chrome Web Store / Microsoft Edge Add-ons angegebene Kontaktadresse bzw. das [öffentliche Projekt-Repository](https://github.com/sneeky1876-cmyk/LumaBlock/issues) (bitte keine vertraulichen Daten posten).
