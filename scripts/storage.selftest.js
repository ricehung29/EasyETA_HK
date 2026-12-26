const assert = require('assert');
const local = { settings: { notifications: { sound: false } } };
const sync = { theme: 'dark', autoRefresh: false };
global.chrome = { storage: {
    local: { get: async key => key === 'settings' ? { settings: local.settings } : {}, set: async values => Object.assign(local, values) },
    sync: { get: async () => sync, set: async values => Object.assign(sync, values) }
} };
const Storage = require('./storage.js');
(async () => {
    const settings = await Storage.getSettings();
    assert.strictEqual(settings.theme, 'dark');
    assert.strictEqual(settings.autoRefresh, false);
    assert.strictEqual(settings.notifications.sound, false);
    await Storage.saveSettings({ ...settings, autoRefresh: true });
    assert.strictEqual(sync.autoRefresh, true);

    // ImportExport merge deduplication checks
    global.Storage = Storage;
    const ImportExport = require('./import-export.js');
    local.favorites = [
        { id: 'kmb-1-O-S1', provider: 'kmb', route: '1', dir: 'O', stopId: 'S1' }
    ];
    local.recentSearches = [
        { route: '1', _provider: 'kmb', searchedAt: '2026-01-01T00:00:00Z' }
    ];
    // Rewire local get/set for generic keys
    global.chrome.storage.local.get = async (k) => k ? { [k]: local[k] } : { ...local };
    global.chrome.storage.local.set = async (values) => Object.assign(local, values);

    await ImportExport.importData({
        version: '1.0.0',
        data: {
            favorites: [
                { id: 'kmb-1-O-S1', provider: 'kmb', route: '1', dir: 'O', stopId: 'S1' }, // duplicate
                { id: 'kmb-2-O-S1', provider: 'kmb', route: '2', dir: 'O', stopId: 'S1' }  // same stopId, different route
            ],
            recentSearches: [
                { route: '1', _provider: 'kmb', searchedAt: '2026-01-02T00:00:00Z' }, // duplicate
                { route: '968', _provider: 'kmb', searchedAt: '2026-01-02T00:00:00Z' },
                { route: '1', _provider: 'ctb', searchedAt: '2026-01-02T00:00:00Z' }
            ]
        }
    }, { merge: true, importRules: false, importFolders: false, importTimeslots: false, importSettings: false });

    assert.strictEqual(local.favorites.length, 2, 'favorites merge must keep different routes at the same stopId');
    assert.strictEqual(local.recentSearches.length, 3, 'recentSearches merge must dedupe by route + provider');

    console.log('storage.selftest: all checks passed');
})().catch(error => { console.error(error); process.exit(1); });
