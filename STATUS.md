# EasyETA_HK Development Status

## Current Version: v1.4.1

## What's Working

### Core Features
- **Route Search & Display**: Search KMB, CTB (v2), GMB, NLB, **MTR Next Train (10 lines)**, and **Light Rail** with prefix-first ranking, 15-per-page pagination, and sub-16ms warm instant search
- **Stop Search**: Search by bus stop name (KMB stops, ~6,700 stops)
- **ETA Display**: Real-time ETA data formatted in `Asia/Hong_Kong` timezone with SWR Home cache, auto-refresh (30s), manual force-refresh, prioritySeq batching, **last-bus detection (`尾班`)**, and **traffic-delay ETA drift detection (`延誤 +Xm`)**
- **Joint KMB+CTB Merger & Route Race Groups (`多線最快比較`)**: Automatically merges alternating cross-harbour KMB+CTB departures (`6城 · 12城 · 16九`) and supports custom multi-route comparison cards
- **Leave-Now Walk-Time Engine**: Per-stop or per-scene `walkMinutes` dims uncatchable departures, filters toolbar badge & floating pill, and displays `而家出發` / `X 分鐘後出發` countdowns
- **Smart Context Scenes (`scripts/scene-engine.js`)**: Upgrades folders into auto-switching scenes triggered by **4 dimensions** — HKT schedules (incl. overnight), public network fingerprints (IP / wildcard subnet / CIDR / ISP keyword), geolocation geofences (GPS + 18 HK presets), and **HKO Weather warnings (`scripts/weather-engine.js`)** — plus 5 **HK Scene Templates (`scripts/transit-data.js`)**
- **Stealth Work Mode Pro (`扮工模式`)**: Monochrome layout (`Alt+S` / `Alt+Shift+S`), custom disguise header title, real editable scratchpad memo pad, **silent alerts during screen sharing** (suppresses desktop popups and shows badge dot `·`), and Chrome **Omnibox `eta` keyword** quick lookup
- **Toolbar Icon Live Badge & Tooltip**: Live countdown minutes / `GO` directly on the extension icon plus multi-line hover tooltip with weather, walk-time, last-bus & drift indicators
- **Webpage Corner Micro ETA Bar (`content/floating-eta.js`)**: Shadow DOM frosted floating pill on webpages (`off` / `approaching` / `active_scene` / `always`) with weather pill, Leave-Now cues, MTR/LRT badges, and **`Esc` / double-`Esc` boss-key hide**
- **Transfer Chain (`轉乘接駁預算`)**: Links leg-1 favorites to leg-2 favorites with ride time to estimate arrival and transfer wait time
- **Favorites System**: Add/remove favorites with optimistic 0ms star toggle, custom nicknames, walk time, transfer link, and scene organization
- **Side Panel Support**: Responsive modern rounded layout supporting both toolbar popup (`380×600px`) and Chrome Side Panel (`320px+`)
- **Dark Mode**: Full neutral carbon-slate dark theme across all pages
- **Internationalization**: English and Traditional Chinese (zh-HK) support

### Popup & Side Panel Interface
- Home view with Smart Scene auto-detection banner (showing trigger reasons & manual override recovery), live-dot scene tab pills, SWR cached ETA chips, force-refresh, 30s auto-refresh, and recent searches
- Header quick-toggle button for Stealth Mode (`#stealth-btn`, `Alt+S`) alongside force-refresh
- Search view with route/stop segmented control, `requestAnimationFrame` warm instant search, race guards, two-stage GMB hydration, GMB region tags, pagination, and provider-badged result cards (KMB/CTB/GMB/NLB)
- Route details view: rounded timeline stop list with shimmer skeletons, inline ETA chips, in-place force-refresh, 30s auto-refresh, abortable ETA batches, focus-stop auto-expand & scroll, tap a stop for absolute HKT times and remarks
- Settings view with Stealth Mode, Toolbar Icon Countdown, Webpage Mini ETA Bar mode, Dark Mode, Language, and Auto-Refresh controls

### Options Page (Smart Scene Studio)
- Live Context Status Bar showing current HKT time, detected IP/ISP, coordinates, and winning Smart Scene with 1-click Detect Network / Update Location buttons
- Smart Scenes & Favorites management with trigger pills (`🌐`, `📍`, `🕶️`, `⚡`), visual timeslot editor, network IP/subnet/CIDR rules (`⚡ 一鍵記住目前網段`), 18 HK district geofence presets, auto-stealth, and toolbar countdown route selection
- Notification Rules tab with create, edit, live test, preview notification, pause/resume, delete, and custom message template support (fully bilingual EN/zh-HK)
- App settings (dark mode, auto-refresh, stealth mode, toolbar live badge, webpage floating widget mode & threshold, language)
- Reset All Data row wired to the same confirmation flow as Clear Everything
- Data management (export/import JSON with route-aware merge deduplication, clear all data)
- Storage usage display
- Scene priority management with drag-and-drop and arrow button reordering

### Background Service Worker
- Persistent alarm-based rule checking & Smart Scene badge/tooltip sync (`chrome.alarms.get` avoids resetting active timer on wake-up, plus `onStartup` listener)
- `chrome.commands` handler for `Alt+Shift+S` global Stealth Mode toggle
- Message handlers for `syncSceneBadge`, `getSceneSnapshot`, `detectNetwork`, `toggleStealth`, and `openPopupOrTab`
- ETA fetching for rules (including `stopSeq` and KMB `service_types`)
- Fixed `list` notification formatting (string `items` for multiple ETAs) and extension-URL button icons
- Safe popup opening with tab fallback when no browser window can host a popup
- Live rule testing (`testRule`) honoring schedule windows, thresholds, and optional preview notifications

### API Integration
- **KMB API**: Route search, stop details, bulk route ETA with sibling `service_type` fallback; preserves all distinct `(bound, origin, destination)` variants
- **CTB API (v2)**: Unified `rt.data.gov.hk/v2/transport/citybus` endpoints, automatic circular/one-way direction fallback, parallel stop-name resolution persisted once
- **GMB API**: Cached parallel per-region route detail lookups, numeric `route_id`/`route_seq`/`stop_seq` matching, region tags, bilingual notes
- **NLB API**: Route list, stop list, and `+08:00` normalized per-stop ETAs
- In-flight request deduplication (`_inflight` / `_cachedInflight`), 10s request timeout, external `AbortSignal` support, `getInstantRouteVariants()` synchronous warm lookup, `prioritySeq` batch #1 ordering
- Per-host rate limiting (40 requests/second/host, 50ms queue tick), 15-second ETA cache with `forceRefresh` bypass, 24-hour route-stop cache, 7-day reference list cache
- Stale ETAs (bus already departed) dropped after 60 s; display times fixed to `Asia/Hong_Kong`

### Rule Engine
- Recurring rules (daily/weekly schedule)
- One-time rules (specific date/time)
- Route/stop ETA rules for KMB, CTB, GMB, and NLB
- Shared `isWithinSchedule` helper supporting overnight time windows
- Threshold-crossing notifications (re-arms after the ETA moves above threshold)
- Template variable system (`{{route}}`, `{{stopName}}`, `{{eta.next}}`, `{{eta.time}}`)
- Custom JavaScript rules are intentionally disabled for extension security

### Data Management
- JSON export/import with validation
- Selective import (rules, favorites, settings)
- Route-aware favorite and recent-search merge deduplication
- Version compatibility checking

## Known Limitations

- Chrome does not expose Wi-Fi SSID names to extensions; network auto-switching uses public IP / wildcard subnet / CIDR / ISP keyword fingerprinting
- Rule alerts and background badge polling run once per minute (Chrome alarms granularity); sound is controlled by OS notification settings
- Custom JavaScript rules are disabled because user-authored scripts would run with extension privileges
- No weather API integration
- No MTR, tram, or ferry support
- KMB API does not expose timetable/schedule data (only real-time ETA)
- Stop-name search covers KMB stops only (the stop index is KMB's); CTB/GMB/NLB stops are reachable from a route
- GMB terminal names from `/route/{region}/{code}` can differ cosmetically from the names in `/route-stop/{route_id}/{seq}` — the header uses the former, the rows the latter

## File Structure

```
EasyETA_HK/
├── manifest.json              # Chrome Manifest V3 (popup + side_panel + commands + activeTab + scripting)
├── popup/                     # Popup & Side Panel interface
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── content/
│   └── floating-eta.js        # Webpage corner Shadow DOM micro floating ETA bar
├── options/                   # Smart Scene Studio, settings & rules page
│   ├── options.html
│   ├── options.css
│   └── options.js
├── background/                # Background service worker
│   └── service-worker.js
├── scripts/                   # Shared utilities
│   ├── api.js                 # HK transport API client (KMB, CTB v2, GMB, NLB)
│   ├── storage.js             # Chrome storage utilities
│   ├── rule-engine.js         # Rule evaluation engine
│   ├── scene-engine.js        # Smart Context Scene resolver & HK district presets
│   ├── import-export.js       # Data export/import
│   ├── i18n.js                # Internationalization
│   ├── scene-engine.selftest.js
│   ├── api.selftest.js        # node scripts/api.selftest.js
│   ├── rule-engine.selftest.js
│   ├── storage.selftest.js
│   └── service-worker.selftest.js
├── icons/                     # Extension icons
│   ├── icon.svg
│   ├── icon16.png
│   ├── icon48.png
│   ├── icon128.png
│   └── sprite.svg
├── _locales/                  # Chrome i18n
│   ├── en/messages.json
│   └── zh_HK/messages.json
└── PLAN.md                    # Development roadmap
```

## Testing

1. Open Chrome → `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" → select the EasyETA_HK folder
4. Click the extension icon (or open Side Panel) to use EasyETA_HK
5. Test Smart Scenes, Stealth Mode (`Alt+Shift+S`), floating bar, route search, favorites, rules (edit/test), and settings
6. Run `node scripts/scene-engine.selftest.js`, `node scripts/api.selftest.js`, `node scripts/rule-engine.selftest.js`, `node scripts/storage.selftest.js`, and `node scripts/service-worker.selftest.js`

---

**Last Updated**: 2026-12-25
