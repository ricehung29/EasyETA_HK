# EasyETA_HK 🚌

A Chrome extension for Hong Kong public transport ETA (Estimated Time of Arrival) with smart favourites, folder organisation, and real-time bus tracking.

## Features

- **Real-time ETA** — Live arrival times for KMB, CTB (v2), GMB, and NLB buses
- **Route & Stop Search** — Prefix-first search ranking with pagination and autocomplete
- **Side Panel & Popup** — Responsive layout for both the toolbar popup and Chrome Side Panel
- **Smart Favourites** — Save frequently used stops with custom nicknames and folder organisation
- **Smart Context Scenes** — Upgrade folders into auto-switching scenes triggered by **Time Schedules** (HKT, incl. overnight), **Network Fingerprints** (IP / wildcard subnet / CIDR / ISP keyword), and **Geolocation Geofences** (GPS + 18 HK district presets), with temporary manual overrides
- **Stealth Work Mode (`低調返工模式`)** — Monochrome understated notes-style layout (`Alt+S` in popup / `Alt+Shift+S` globally) with muted toolbar badge and auto-stealth per scene
- **Toolbar Icon Live Badge & Tooltip** — Shows next bus minutes (e.g. `4m`) directly on the extension icon with multi-route ETA hover tooltip
- **Webpage Corner Micro ETA Bar** — Discreet Shadow DOM floating pill (`content/floating-eta.js`) in the corner of webpages (`off` / `approaching` / `active_scene` / `always`)
- **Notification Rules** — Threshold-based ETA alerts with schedule windows, edit, live test, and custom message templates
- **Dark Mode** — Full neutral carbon-slate dark theme support
- **Bilingual** — English and 繁體中文 (Traditional Chinese)
- **Export/Import** — Backup and restore your data as JSON
- **Privacy-first** — All data stored locally, zero telemetry

## Installation

### From Source (Developer)

1. Clone this repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/EasyETA_HK.git
   ```
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top right)
4. Click **Load unpacked**
5. Select the `EasyETA_HK` folder

### Usage

1. **Click the extension icon** for the popup, or **right-click the extension icon** → "Open side panel"
2. **Search** for a route number (e.g., `968`, `1A`, `NA30`, `B2`) or stop name
3. **Click a route** to see all stops with real-time ETA
4. **Star a stop** to add it to favourites
5. **Create Smart Scenes and notification rules** in Settings to auto-switch routes by time, office/home network, or HK district location
6. **Press `Alt+Shift+S`** (or click the eye icon in the popup) to toggle **Stealth Work Mode**

## Supported Operators

| Operator | Route Search | Stop Search | Real-time ETA |
|----------|:-----------:|:-----------:|:-------------:|
| KMB (九巴／龍運) | ✅ | ✅ | ✅ (bulk, one call per route) |
| CTB (城巴 v2) | ✅ | — | ✅ (per-stop, batched, circular fallback) |
| GMB (綠色小巴) | ✅ | — | ✅ (per-stop, batched, region tags) |
| NLB (新大嶼山巴士) | ✅ | — | ✅ (per-stop, batched) |

> Stop-name search is powered by the KMB stop index (~6,700 stops), so it covers KMB stops only. CTB, GMB, and NLB stops still show up when you open a route.

> **Note**: Some route numbers exist in multiple operators as completely different routes (e.g., KMB route 1 = Chuk Yuen Estate ↔ Star Ferry, CTB route 1 = Central ↔ Happy Valley, NLB route 1 = Mui Wo ↔ Tai O). The extension shows all matching operators with provider badges so you can pick the right one.

## Project Structure

```
EasyETA_HK/
├── manifest.json              # Chrome Manifest V3 config (popup + sidePanel + commands + content script)
├── popup/                     # Main popup & Side Panel interface
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── content/
│   └── floating-eta.js        # Webpage corner Shadow DOM micro floating ETA bar
├── options/                   # Smart Scene Studio, settings & notification rules page
│   ├── options.html
│   ├── options.css
│   └── options.js
├── background/
│   └── service-worker.js      # Alarms, notifications, scene sync, badge/tooltip, stealth command
├── scripts/
│   ├── api.js                 # HK transport API client (KMB, CTB v2, GMB, NLB)
│   ├── storage.js             # Chrome storage utilities (incl. scene context/override)
│   ├── rule-engine.js         # Rule evaluation engine
│   ├── scene-engine.js        # Smart Context Scene resolver & HK district presets
│   ├── scene-engine.selftest.js
│   ├── rule-engine.selftest.js
│   ├── storage.selftest.js
│   ├── service-worker.selftest.js
│   ├── import-export.js       # Data backup/restore
│   ├── i18n.js                # English + 繁體中文
│   └── api.selftest.js        # node scripts/api.selftest.js
├── icons/                     # Extension icons + SVG sprite
└── _locales/                  # Chrome i18n manifests
```

## Tech Stack

- **Vanilla JavaScript** — No frameworks, no build step
- **Chrome Manifest V3** — Latest extension standard
- **Chrome APIs** — Storage, Alarms, Notifications, Side Panel, Commands, Action Badge/Tooltip, Geolocation
- **HK Open Data** — Official government transport APIs:
  - `data.etabus.gov.hk` (KMB)
  - `rt.data.gov.hk/v2/transport/citybus` (CTB v2)
  - `data.etagmb.gov.hk` (GMB)
  - `rt.data.gov.hk/v2/transport/nlb` (NLB)

## Privacy

- **100% local storage** — All data stays in your browser
- **Zero telemetry** — No tracking, no analytics
- **No cloud dependency** — Works offline after initial route cache
- **Opt-in network/location matching** — Public IP lookup (`ipwho.is` / `api.ipify.org`) only runs when you trigger detection or enable network rules on a scene; browser geolocation only runs when location rules are enabled or you click Update Location

## Development

```bash
# No build step needed — load directly in Chrome
# 1. Make changes to the source files
# 2. Go to chrome://extensions/
# 3. Click the refresh icon on the EasyETA_HK card

# Logic self-checks
node scripts/scene-engine.selftest.js
node scripts/api.selftest.js
node scripts/rule-engine.selftest.js
node scripts/storage.selftest.js
node scripts/service-worker.selftest.js
```

## Roadmap

- [x] Route search (KMB, CTB v2, GMB, NLB) with prefix-first ranking & pagination
- [x] Real-time ETA display with circular/one-way CTB fallback
- [x] Chrome Side Panel responsive layout
- [x] Smart Context Scenes (Time + Network Fingerprint + HK District Geofence)
- [x] Stealth Work Mode (`Alt+Shift+S`), Toolbar Live Badge/Tooltip & Webpage Floating Bar
- [x] Timeslot-aware folder filtering & auto-selection
- [x] Dark mode
- [x] Bilingual UI (EN/繁體中文)
- [x] Export/Import data with route-aware merge deduplication
- [x] ETA threshold notification rules with schedules, editing, live test & custom templates
- [ ] Custom JavaScript rules (intentionally disabled for security)
- [ ] Weather API integration
- [ ] MTR, tram, ferry support
- [ ] Chrome Web Store release

## License

MIT
