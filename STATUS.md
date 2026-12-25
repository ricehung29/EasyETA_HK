# EasyETA_HK Development Status

## Current Version: v1.2.0

## What's Working

### Core Features
- **Route Search & Display**: Search KMB, CTB (v2), GMB, and NLB routes with prefix-first ranking and 15-per-page pagination
- **Stop Search**: Search by bus stop name (KMB stops, ~6,700 stops)
- **ETA Display**: Real-time ETA data for all stops on a route with auto-refresh (30s intervals) and manual force-refresh
- **Favorites System**: Add/remove favorites with custom nicknames and folder organization
- **Folder Management**: Create folders with timeslots (including overnight windows) and priority ordering
- **Side Panel Support**: Responsive layout supporting both toolbar popup (`380×600px`) and Chrome Side Panel
- **Dark Mode**: Full dark mode support across all pages
- **Internationalization**: English and Traditional Chinese (zh-HK) support

### Popup & Side Panel Interface
- Home view with ETA chips per favourite, auto-selected active timeslot folder, force-refresh, 30s auto-refresh, and recent searches
- Folder tab pills sorted by priority — off-hours folders stay reachable, active ones carry a live dot
- Search view with a route/stop segmented control, 150ms debounce, race guards, parallel variant loading, GMB region tags, pagination, and provider-badged result cards (KMB/CTB/GMB/NLB)
- Route details view: timeline stop list with inline ETA chips, in-place force-refresh, 30s auto-refresh, abortable ETA batches, focus-stop auto-expand & scroll, tap a stop for absolute times and remarks
- Settings view with dark mode, language, and auto-refresh toggles

### Options Page
- Folders & Favorites management with visual timeslot editor, provider chips, localized destinations, and nickname editing
- Notification Rules tab with create, edit, live test, preview notification, pause/resume, delete, and custom message template support (fully bilingual EN/zh-HK)
- App settings (dark mode, auto-refresh, language) — reliable button delegation and inline test-notification feedback
- Reset All Data row wired to the same confirmation flow as Clear Everything
- Data management (export/import JSON with route-aware merge deduplication, clear all data)
- Storage usage display
- Folder priority management with drag-and-drop and arrow button reordering

### Background Service Worker
- Persistent alarm-based rule checking (`chrome.alarms.get` avoids resetting active timer on wake-up, plus `onStartup` listener)
- ETA fetching for rules (including `stopSeq` and KMB `service_types`)
- Fixed `list` notification formatting (string `items` for multiple ETAs) and extension-URL button icons
- Safe popup opening with tab fallback when no browser window can host a popup
- Live rule testing (`testRule`) honoring schedule windows, thresholds, and optional preview notifications

### API Integration
- **KMB API**: Route search, stop details, bulk route ETA with sibling `service_type` fallback; preserves all distinct `(bound, origin, destination)` variants
- **CTB API (v2)**: Unified `rt.data.gov.hk/v2/transport/citybus` endpoints, automatic circular/one-way direction fallback, parallel stop-name resolution persisted once
- **GMB API**: Cached parallel per-region route detail lookups, numeric `route_id`/`route_seq`/`stop_seq` matching, region tags, bilingual notes
- **NLB API**: Route list, stop list, and `+08:00` normalized per-stop ETAs
- In-flight request deduplication (`_inflight` / `_cachedInflight`), 10s request timeout, external `AbortSignal` support
- Per-host rate limiting (40 requests/second/host, 50ms queue tick), 15-second ETA cache with `forceRefresh` bypass, 24-hour route-stop cache, 7-day reference list cache
- Stale ETAs (bus already departed) dropped after 60 s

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

- Rule alerts are evaluated once per minute (Chrome alarms granularity); sound is controlled by OS notification settings
- Custom JavaScript rules are disabled because user-authored scripts would run with extension privileges
- No weather API integration
- No geolocation/nearby stops feature
- No MTR, tram, or ferry support
- KMB API does not expose timetable/schedule data (only real-time ETA)
- Stop-name search covers KMB stops only (the stop index is KMB's); CTB/GMB/NLB stops are reachable from a route
- GMB terminal names from `/route/{region}/{code}` can differ cosmetically from the names in `/route-stop/{route_id}/{seq}` — the header uses the former, the rows the latter

## File Structure

```
EasyETA_HK/
├── manifest.json              # Chrome Manifest V3 (popup + side_panel)
├── popup/                     # Popup & Side Panel interface
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── options/                   # Options/settings & rules page
│   ├── options.html
│   ├── options.css
│   └── options.js
├── background/                # Background service worker
│   └── service-worker.js
├── scripts/                   # Shared utilities
│   ├── api.js                 # HK transport API client (KMB, CTB v2, GMB, NLB)
│   ├── storage.js             # Chrome storage utilities
│   ├── rule-engine.js         # Rule evaluation engine
│   ├── import-export.js       # Data export/import
│   ├── i18n.js                # Internationalization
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
5. Test route search, favorites, rules (edit/test), and settings
6. Run `node scripts/api.selftest.js`, `node scripts/rule-engine.selftest.js`, `node scripts/storage.selftest.js`, and `node scripts/service-worker.selftest.js`

---

**Last Updated**: 2026-12-25
