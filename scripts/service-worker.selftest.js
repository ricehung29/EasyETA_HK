const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const swPath = require.resolve('../background/service-worker.js');
const swCode = fs.readFileSync(swPath, 'utf8');

// Static sanity checks
assert.match(swCode, /importScripts\('\.\.\/scripts\/storage\.js', '\.\.\/scripts\/transit-data\.js', '\.\.\/scripts\/weather-engine\.js', '\.\.\/scripts\/api\.js', '\.\.\/scripts\/rule-engine\.js', '\.\.\/scripts\/scene-engine\.js'\)/);
assert.match(swCode, /API\.getStopRouteEtas\(rule\.stopId, variant, rule\.stopSeq \?\? null\)/);
assert.match(swCode, /RuleEngine\.isWithinSchedule\(rule, context\.currentTime\)/);
assert.doesNotMatch(swCode, /rule\.conditions && rule\.conditions\.length/);

(async () => {
    const notifications = [];
    const createdAlarms = [];
    const badgeState = { text: '', color: '', title: '', textColor: '' };
    let existingAlarm = { name: 'checkRules' };
    let messageHandler = null;
    const fakeStorage = {
        rules: [],
        favorites: [],
        folders: [],
        settings: { stealthMode: false, toolbarBadge: true, language: 'zh-HK' },
        stats: {}
    };

    const sandbox = {
        console: { log: () => {}, warn: () => {}, error: () => {} },
        Date, Math, Object, Array, Number, String, Boolean, JSON, Map, Set, Promise, Error, Intl, RegExp,
        setTimeout, clearTimeout,
        importScripts: (...scripts) => {
            for (const rel of scripts) {
                const full = path.resolve(path.dirname(swPath), rel);
                vm.runInContext(fs.readFileSync(full, 'utf8'), ctx, { filename: full });
            }
        },
        chrome: {
            runtime: {
                getURL: (p) => `chrome-extension://test/${p}`,
                getManifest: () => ({ version: '1.3.0' }),
                onInstalled: { addListener: () => {} },
                onStartup: { addListener: () => {} },
                onMessage: { addListener: (fn) => { messageHandler = fn; } },
                sendMessage: async () => {}
            },
            alarms: {
                get: async (name) => (existingAlarm?.name === name ? existingAlarm : undefined),
                create: (name, opts) => { createdAlarms.push({ name, opts }); existingAlarm = { name, ...opts }; },
                onAlarm: { addListener: () => {} }
            },
            notifications: {
                create: async (id, opts) => { notifications.push({ id, opts }); },
                clear: () => {},
                onClicked: { addListener: () => {} },
                onClosed: { addListener: () => {} },
                onButtonClicked: { addListener: () => {} }
            },
            commands: {
                onCommand: { addListener: () => {} }
            },
            action: {
                openPopup: async () => { throw new Error('No window'); },
                setBadgeText: async ({ text }) => { badgeState.text = text; },
                setBadgeBackgroundColor: async ({ color }) => { badgeState.color = color; },
                setBadgeTextColor: async ({ color }) => { badgeState.textColor = color; },
                setTitle: async ({ title }) => { badgeState.title = title; }
            },
            tabs: {
                query: async () => [],
                create: async () => ({})
            },
            storage: {
                local: {
                    get: async (k) => (k ? { [k]: fakeStorage[k] } : { ...fakeStorage }),
                    set: async (vals) => Object.assign(fakeStorage, vals)
                },
                sync: {
                    get: async () => ({}),
                    set: async () => {}
                }
            }
        }
    };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(swCode, ctx, { filename: swPath });

    // Wait for async startup setupRuleChecking()
    await new Promise(r => setTimeout(r, 10));
    assert.strictEqual(createdAlarms.length, 0, 'existing checkRules alarm must not be recreated');

    // If alarm missing, setupRuleChecking creates it
    existingAlarm = null;
    await ctx.setupRuleChecking();
    assert.strictEqual(createdAlarms.length, 1, 'missing checkRules alarm must be created');

    // Stub API.getStopRouteEtas to return 2 buses (triggers list notification)
    ctx.API.getStopRouteEtas = async () => ([
        { minutes: 3, time: '08:33', remark_tc: '實時', remark_en: 'Real-time' },
        { minutes: 12, time: '08:42', remark_tc: '', remark_en: '' }
    ]);

    const testRes = await new Promise((resolve) => {
        messageHandler({
            action: 'testRule',
            sendPreviewNotification: true,
            rule: {
                id: 'r1',
                name: '968 Alert',
                type: 'conditional',
                mode: 'visual',
                enabled: false, // paused rules should still be testable
                provider: 'kmb',
                route: '968',
                dir: 'O',
                stopId: 'S1',
                stopName: 'Tin Hau',
                thresholdMinutes: 5,
                schedule: { days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '23:59' },
                actions: [{ type: 'notification', title: '{{route}} Alert', message: '{{eta.next}} min at {{stopName}}' }]
            }
        }, {}, resolve);
    });

    assert.strictEqual(testRes.success, true);
    assert.strictEqual(testRes.withinSchedule, true);
    assert.strictEqual(testRes.shouldTrigger, true);
    assert.strictEqual(notifications.length, 1);
    const nOpts = notifications[0].opts;
    assert.strictEqual(nOpts.type, 'list');
    assert.strictEqual(nOpts.title, '968 Alert');
    assert.strictEqual(nOpts.message, '3 min at Tin Hau');
    assert.strictEqual(nOpts.buttons[0].iconUrl, 'chrome-extension://test/icons/icon16.png');
    assert.ok(Array.isArray(nOpts.items) && nOpts.items.length === 2);
    assert.strictEqual(typeof nOpts.items[0].message, 'string');
    assert.ok(nOpts.items[0].message.includes('3 min'));

    // Smart Scene badge/tooltip + stealth color + sceneSnapshot persistence
    fakeStorage.folders = [{
        id: 'office',
        name: '公司放工',
        color: '#0A66FF',
        networkRules: { enabled: true, ips: ['203.198.45.*'] }
    }];
    fakeStorage.favorites = [{
        id: 'kmb-968-O-S1',
        route: '968',
        provider: 'kmb',
        dir: 'O',
        stopId: 'S1',
        nickname: '返工站',
        folder: 'office'
    }];
    fakeStorage.detectedContext = {
        network: { ip: '203.198.45.22', org: 'HKT', updatedAt: Date.now() }
    };

    const snap = await ctx.syncSceneAndBadge();
    assert.strictEqual(snap.sceneId, 'office');
    assert.strictEqual(badgeState.text, '3m');
    assert.strictEqual(badgeState.color, '#D97706'); // 3 min -> soon amber
    assert.ok(badgeState.title.includes('968 返工站: 3分, 12分'));
    assert.strictEqual(fakeStorage.sceneSnapshot.sceneName, '公司放工');

    // Toggle Stealth Mode -> muted slate badge color and low-key tooltip
    fakeStorage.settings.stealthMode = true;
    await ctx.syncSceneAndBadge();
    assert.strictEqual(badgeState.color, '#475569');
    assert.ok(badgeState.title.startsWith('ETA · [968 '), `unexpected stealth title: ${badgeState.title}`);
    assert.ok(badgeState.title.includes('公司放工'), `missing scene name: ${badgeState.title}`);
    assert.ok(badgeState.title.includes('▸ 968'), `missing badge pin marker: ${badgeState.title}`);

    // Non-manual notification during Stealth Mode is suppressed (silent dot on badge!)
    const prevNotifCount = notifications.length;
    const silentId = await ctx.showNotification({ title: '968 Soon', message: '3m' }, { route: '968' });
    assert.ok(silentId.startsWith('silent-'));
    assert.strictEqual(notifications.length, prevNotifCount, 'toast must not pop up in Stealth Mode');
    assert.strictEqual(badgeState.text, '3m·');

    console.log('service-worker.selftest: all checks passed');
})().catch(err => { console.error(err); process.exit(1); });
