# EasyETA_HK 🚌🚇

A fast, privacy-first Chrome extension for Hong Kong real-time public transport ETAs — featuring **Smart Context Scenes**, **Stealth Mode (`扮工模式`)**, **Walk-Time Leave-Now alerts**, **HKO weather triggers**, and **MTR / Light Rail** support.

- **Product Website**: https://ricehung29.github.io/EasyETA_HK/
- **Privacy Policy**: https://ricehung29.github.io/EasyETA_HK/privacy.html
- **Latest Version**: `v1.4.1` (Manifest V3)

<p align="center">
  <img src="docs/images/preview-light.png" alt="EasyETA_HK Light Mode" width="260">
  &nbsp;
  <img src="docs/images/preview-stealth.png" alt="EasyETA_HK 扮工模式" width="260">
  &nbsp;
  <img src="docs/images/preview-dark.png" alt="EasyETA_HK Dark Mode" width="260">
</p>

## Features

- **Real-time HK Transit ETAs** — KMB (九巴／龍運), CTB v2 (城巴), GMB (專線小巴), NLB (新大嶼山巴士), **MTR Next Train (10 lines)**, and **Light Rail (輕鐵)**
- **Smart Context Scenes (`智能場景自動切換`)** — Automatically switch route lists using:
  - **HKT Schedules** (including overnight ranges & per-day rules)
  - **Network Fingerprints** (exact IP / wildcard subnet / CIDR / ISP keyword)
  - **Location Geofences** (GPS + 18 Hong Kong district presets)
  - **HKO Weather Alerts** (rainstorm / T3+ / T8+ automatic backup scenes)
  - **5 Built-in HK Scene Templates** (Home/Office pair, Lunch/Home/OT triple, Storm backup, Happy Friday, Weekend Border & Airport)
- **Stealth Mode (`扮工模式`, `Alt+Shift+S`)** — Monochrome understated `筆記` layout with customizable header title, editable local scratchpad memo, **silent badge-dot alerts during screen sharing**, and **double-Esc** boss-key hide for the webpage floating pill
- **Address-Bar Quick Lookup (`eta`)** — Type `eta ` in Chrome's omnibox to check active-scene ETAs without opening a popup
- **Walk-Time & Leave-Now Engine** — Set walk/lift minutes per stop or scene to dim uncatchable departures and show exact leave-now countdowns (`而家出發` / `X 分鐘後出發`)
- **Multi-Route Fastest Comparison (`多線最快比較`) & Joint KMB+CTB Merge** — Automatically combines alternating cross-harbour KMB & CTB departures (e.g., `101`, `111`, `170`, `960`, `968`) and supports custom comparison cards
- **Last-Bus, Delay Drift & Transfer Estimates** — Flags tail departures (`尾班`), detects traffic delays (`延誤 +Xm`), and estimates two-leg transfer wait times
- **Toolbar Icon Live Badge & Webpage Floating Pill** — Next catchable ETA right on the extension icon, hover tooltip, and optional Shadow DOM corner bar (`off` / `approaching` / `active_scene` / `always`)
- **Side Panel, Dark Mode & Bilingual UI** — Responsive layout for both popup and Chrome Side Panel, neutral carbon-slate dark theme, and English / 繁體中文
- **Export / Import & Notification Rules** — JSON backup/restore with merge deduplication and threshold-based arrival alerts

## Installation

### From Source (Developer Mode)

1. Clone this repository:
   ```bash
   git clone https://github.com/ricehung29/EasyETA_HK.git
   ```
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (top right toggle)
4. Click **Load unpacked** and select the `EasyETA_HK` folder

### Quick Usage

1. Click the toolbar icon for the popup, or **right-click → Open side panel** to keep it pinned.
2. Type `eta` + Space in Chrome's address bar for instant active-scene ETAs.
3. Press **`Alt+Shift+S`** (or click the eye icon) to toggle **扮工模式 (Stealth Mode)**.
4. Open **Settings → Smart Scenes** to apply a 1-click HK template, bind your office/home network subnet, or configure walk times and comparison groups.

## Supported Operators & Open Data Sources

| Operator / Source | Route Search | Stop Search | Real-time ETA |
|-------------------|:-----------:|:-----------:|:-------------:|
| KMB (九巴／龍運) | ✅ | ✅ (~6,700 stops) | ✅ (bulk route ETA) |
| CTB v2 (城巴) | ✅ | — | ✅ (batched, circular fallback) |
| GMB (綠色專線小巴) | ✅ | — | ✅ (batched, region tags) |
| NLB (新大嶼山巴士) | ✅ | — | ✅ (batched) |
| MTR (港鐵 10 綫) | ✅ | — | ✅ (Next Train API) |
| LRT (輕鐵) | ✅ | — | ✅ (major stations) |
| HKO (香港天文台) | — | — | ✅ (rain/typhoon warnings & rainfall) |

All requests go directly to official free Hong Kong Open Data endpoints:
- `data.etabus.gov.hk` (KMB)
- `rt.data.gov.hk/v2/transport/citybus` (CTB v2)
- `data.etagmb.gov.hk` (GMB)
- `rt.data.gov.hk/v2/transport/nlb` (NLB)
- `rt.data.gov.hk/v1/transport/mtr/` (MTR & Light Rail)
- `data.weather.gov.hk` (Hong Kong Observatory)

## Project Structure

```text
EasyETA_HK/
├── manifest.json              # Chrome Manifest V3 config (popup, sidePanel, omnibox, commands, activeTab, scripting)
├── index.html                 # Product website (GitHub Pages)
├── privacy.html               # Bilingual Privacy Policy (GitHub Pages)
├── docs/images/               # Website & README preview screenshots
├── popup/                     # Popup & Side Panel interface
├── content/floating-eta.js    # Shadow DOM webpage corner floating ETA pill
├── options/                   # Smart Scene Studio, templates, comparison groups & rules
├── background/service-worker.js # Alarms, silent/standard notifications, badge/tooltip, omnibox
├── scripts/
│   ├── api.js                 # Unified HK transit client (KMB, CTB v2, GMB, NLB, MTR, LRT)
│   ├── scene-engine.js        # Smart Context Scene resolver, walk-time, comparison & transfers
│   ├── weather-engine.js      # HKO weather warning & rainfall parser
│   ├── transit-data.js        # Offline MTR/LRT metadata, joint routes & HK scene templates
│   ├── rule-engine.js         # Arrival rule evaluation engine
│   ├── storage.js             # Local/sync Chrome storage wrapper
│   ├── import-export.js       # JSON backup/restore
│   ├── i18n.js                # English & 繁體中文
│   └── *.selftest.js          # Offline Node unit tests
├── icons/                     # Extension icons & SVG sprite
└── _locales/                  # Chrome Web Store i18n manifests
```

## Development & Tests

```bash
# Syntax check
for f in scripts/*.js content/*.js popup/*.js options/*.js background/*.js; do node --check "$f" || exit 1; done

# Run all 6 offline unit test suites
node scripts/v14-features.selftest.js
node scripts/scene-engine.selftest.js
node scripts/api.selftest.js
node scripts/rule-engine.selftest.js
node scripts/storage.selftest.js
node scripts/service-worker.selftest.js
```

## Privacy

- **100% local storage** — Saved routes, scenes, notes, and settings remain on your device.
- **Zero telemetry & zero ads** — No accounts, analytics, or developer backend servers.
- **Opt-in network/location matching** — Public IP lookup (`ipwho.is` / `api.ipify.org`) and browser geolocation run only when enabled by you for Smart Scenes.

See the full **[Privacy Policy](https://ricehung29.github.io/EasyETA_HK/privacy.html)**.

## Roadmap

- [x] KMB, CTB v2, GMB, NLB, MTR Next Train & Light Rail support
- [x] Smart Context Scenes (Schedule + Network + 18 HK District Geofences + HKO Weather)
- [x] 扮工模式 (Stealth Mode `Alt+Shift+S`), Omnibox `eta`, Silent Alerts & Floating Pill
- [x] Walk-time Leave-Now countdown, Joint KMB+CTB merge & Multi-route Fastest Comparison
- [x] Last-bus warning, delay drift detection, two-leg transfer estimates & HK scene templates
- [x] Product website (`index.html`) & bilingual Privacy Policy (`privacy.html`)
- [ ] Chrome Web Store public release

## License

MIT · © [Rice Hung](https://github.com/ricehung29) 2026
