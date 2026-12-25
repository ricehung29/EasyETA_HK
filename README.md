# EasyETA_HK 🚌

A Chrome extension for Hong Kong public transport ETA (Estimated Time of Arrival) with smart favourites, folder organisation, and real-time bus tracking.

## Features

- **Real-time ETA** — Live arrival times for KMB, CTB (v2), GMB, and NLB buses
- **Route & Stop Search** — Prefix-first search ranking with pagination and autocomplete
- **Side Panel & Popup** — Responsive layout for both the toolbar popup and Chrome Side Panel
- **Smart Favourites** — Save frequently used stops with custom nicknames and folder organisation
- **Timeslot-aware Folders** — Folders activate automatically based on time of day (e.g., "Work" folder shows only during commute hours)
- **Folder Priority** — When timeslots overlap, priority determines which folder appears first
- **Notification Rules** — Threshold-based ETA alerts with schedule windows, edit, live test, and custom message templates
- **Dark Mode** — Full dark theme support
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
5. **Create folders and notification rules** in Settings to organise favourites and get ETA alerts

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
├── manifest.json              # Chrome Manifest V3 config (popup + sidePanel)
├── popup/                     # Main popup & Side Panel interface
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── options/                   # Settings & notification rules page
│   ├── options.html
│   ├── options.css
│   └── options.js
├── background/
│   └── service-worker.js      # Alarms, notifications, rule evaluation
├── scripts/
│   ├── api.js                 # HK transport API client (KMB, CTB v2, GMB, NLB)
│   ├── storage.js             # Chrome storage utilities
│   ├── rule-engine.js         # Rule evaluation engine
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
- **Chrome APIs** — Storage, Alarms, Notifications, Side Panel
- **HK Open Data** — Official government transport APIs:
  - `data.etabus.gov.hk` (KMB)
  - `rt.data.gov.hk/v2/transport/citybus` (CTB v2)
  - `data.etagmb.gov.hk` (GMB)
  - `rt.data.gov.hk/v2/transport/nlb` (NLB)

## Privacy

- **100% local storage** — All data stays in your browser
- **Zero telemetry** — No tracking, no analytics
- **No cloud dependency** — Works offline after initial route cache
- **API calls** — Only to official HK government transport APIs, no personal data sent

## Development

```bash
# No build step needed — load directly in Chrome
# 1. Make changes to the source files
# 2. Go to chrome://extensions/
# 3. Click the refresh icon on the EasyETA_HK card

# Logic self-checks
node scripts/api.selftest.js
node scripts/rule-engine.selftest.js
node scripts/storage.selftest.js
node scripts/service-worker.selftest.js
```

## Roadmap

- [x] Route search (KMB, CTB v2, GMB, NLB) with prefix-first ranking & pagination
- [x] Real-time ETA display with circular/one-way CTB fallback
- [x] Chrome Side Panel responsive layout
- [x] Favourites with nicknames and folder organisation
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
