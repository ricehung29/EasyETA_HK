// Self-test for scripts/scene-engine.js
//   node scripts/scene-engine.selftest.js

const assert = require('assert');
const path = require('path');
const SceneEngine = require(path.join(__dirname, 'scene-engine.js'));

// 1. HK district presets
assert.ok(SceneEngine.HK_LOCATION_PRESETS.length >= 18);
assert.ok(SceneEngine.HK_LOCATION_PRESETS.some(p => p.id === 'central' && p.name_tc === '中環'));

// 2. IP exact, wildcard, CIDR, and ISP/org keyword matching
assert.strictEqual(SceneEngine.ipMatchesPattern('203.198.45.12', '203.198.45.12'), true);
assert.strictEqual(SceneEngine.ipMatchesPattern('203.198.45.12', '203.198.45.13'), false);
assert.strictEqual(SceneEngine.ipMatchesPattern('203.198.45.88', '203.198.45.*'), true);
assert.strictEqual(SceneEngine.ipMatchesPattern('203.198.46.88', '203.198.45.*'), false);
assert.strictEqual(SceneEngine.ipMatchesPattern('10.24.8.15', '10.24.8.0/24'), true);
assert.strictEqual(SceneEngine.ipMatchesPattern('10.24.9.15', '10.24.8.0/24'), false);
assert.strictEqual(SceneEngine.toSubnetWildcard('203.198.45.88'), '203.198.45.*');
assert.strictEqual(SceneEngine.toSubnetWildcard('2001:0db8:85a3:0000:0000:8a2e:0370:7334'), '2001:0db8:85a3:0000:*');

assert.strictEqual(
    SceneEngine.matchesNetwork(
        { enabled: true, ips: ['203.198.45.*'], orgKeyword: 'HKT' },
        { ip: '203.198.45.20', org: 'HKT Enterprise Solutions' }
    ),
    true
);
assert.strictEqual(
    SceneEngine.matchesNetwork(
        { enabled: true, ips: ['203.198.45.*'], orgKeyword: 'HKT' },
        { ip: '203.198.45.20', org: 'PCCW Mobile' }
    ),
    false
);
assert.strictEqual(
    SceneEngine.matchesNetwork(
        { enabled: true, ips: [], orgKeyword: 'science park' },
        { ip: '1.2.3.4', org: 'HK Science Park Corp' }
    ),
    true
);

// 3. Haversine geofence matching
const centralToAdmiralty = SceneEngine.distanceMeters(22.2819, 114.1581, 22.2790, 114.1655);
assert.ok(centralToAdmiralty > 700 && centralToAdmiralty < 950, `Expected ~820m, got ${centralToAdmiralty}`);
assert.strictEqual(
    SceneEngine.matchesLocation(
        { enabled: true, lat: 22.2819, lng: 114.1581, radiusMeters: 500 },
        { lat: 22.2825, lng: 114.1589, updatedAt: Date.now() }
    ).matched,
    true
);
assert.strictEqual(
    SceneEngine.matchesLocation(
        { enabled: true, lat: 22.2819, lng: 114.1581, radiusMeters: 500 },
        { lat: 22.2825, lng: 114.1589, updatedAt: Date.now() - 3 * 3600 * 1000 }
    ).matched,
    false,
    'stale unpinned location must be ignored'
);

// 4. Timeslot matching (normal & overnight)
assert.strictEqual(
    SceneEngine.matchesTimeslot(
        { days: ['monday', 'tuesday'], startTime: '08:00', endTime: '10:00' },
        { day: 'monday', time: '09:15' }
    ),
    true
);
assert.strictEqual(
    SceneEngine.matchesTimeslot(
        { days: ['friday'], startTime: '22:00', endTime: '02:00' },
        { day: 'friday', time: '01:30' }
    ),
    true
);
assert.strictEqual(
    SceneEngine.matchesTimeslot(
        { perday: { saturday: { start: '11:00', end: '14:00' } } },
        { day: 'saturday', time: '12:30' }
    ),
    true
);

// 5. Scene resolution priority & combo rules
const folders = [
    {
        id: 'time-only',
        name: '時間返工',
        priority: 1,
        timeslot: { days: ['monday'], startTime: '08:00', endTime: '20:00' }
    },
    {
        id: 'office-any',
        name: '公司一般',
        priority: 2,
        networkRules: { enabled: true, label: 'Office Wi-Fi', ips: ['203.198.45.*'] }
    },
    {
        id: 'office-lunch',
        name: '公司午飯',
        priority: 3,
        networkRules: { enabled: true, label: 'Office Wi-Fi', ips: ['203.198.45.*'] },
        timeslot: { days: ['monday'], startTime: '12:00', endTime: '14:00' }
    },
    {
        id: 'home-loc',
        name: '屋企出門',
        priority: 4,
        locationRule: { enabled: true, label: '元朗', lat: 22.4445, lng: 114.0222, radiusMeters: 600 }
    }
];
const favorites = [
    { id: 'f1', folder: 'time-only', route: '968', stopNameTc: '元朗' },
    { id: 'f2', folder: 'office-any', route: '968', stopNameTc: '天后' },
    { id: 'f3', folder: 'office-lunch', route: 'A11', stopNameTc: '中環' },
    { id: 'f4', folder: 'home-loc', route: 'B2', stopNameTc: '大棠' }
];

// Office Wi-Fi at 12:30 -> office-lunch (120) beats office-any (80) beats time-only (40)
const lunchRes = SceneEngine.resolveScene(folders, favorites, {
    timeParts: { day: 'monday', time: '12:30' },
    network: { ip: '203.198.45.99', org: 'HKT' }
}, null, { requireFavorites: true });
assert.strictEqual(lunchRes.folderId, 'office-lunch');
assert.deepStrictEqual(lunchRes.matchedTriggers, ['network', 'time']);

// Office Wi-Fi at 18:00 -> office-any (80) beats time-only (40)
const eveRes = SceneEngine.resolveScene(folders, favorites, {
    timeParts: { day: 'monday', time: '18:00' },
    network: { ip: '203.198.45.99', org: 'HKT' }
}, null, { requireFavorites: true });
assert.strictEqual(eveRes.folderId, 'office-any');
assert.deepStrictEqual(eveRes.matchedTriggers, ['network']);

// Location at Yuen Long beats time-only
const homeRes = SceneEngine.resolveScene(folders, favorites, {
    timeParts: { day: 'monday', time: '08:30' },
    location: { lat: 22.4447, lng: 114.0220, updatedAt: Date.now() }
}, null, { requireFavorites: true });
assert.strictEqual(homeRes.folderId, 'home-loc');
assert.deepStrictEqual(homeRes.matchedTriggers, ['location']);

// Manual override active vs expired
const manualRes = SceneEngine.resolveScene(folders, favorites, {
    timeParts: { day: 'monday', time: '12:30' },
    network: { ip: '203.198.45.99' }
}, { mode: 'manual', folderId: 'home-loc', expiresAt: Date.now() + 60000 });
assert.strictEqual(manualRes.folderId, 'home-loc');
assert.strictEqual(manualRes.isManual, true);

const expiredManual = SceneEngine.resolveScene(folders, favorites, {
    timeParts: { day: 'monday', time: '12:30' },
    network: { ip: '203.198.45.99' }
}, { mode: 'manual', folderId: 'home-loc', expiresAt: Date.now() - 1000 });
assert.strictEqual(expiredManual.folderId, 'office-lunch');
assert.strictEqual(expiredManual.isManual, false);

// 6. Badge & Tooltip formatting (Normal vs Stealth)
const items = [
    { fav: { id: 'f2', route: '968', nickname: '公司站' }, etas: [{ minutes: 4 }, { minutes: 12 }] },
    { fav: { id: 'f3', route: 'A11', stopNameTc: '中環' }, etas: [{ minutes: 0 }, { minutes: 15 }] }
];
const normalBadge = SceneEngine.pickBadgeEta({ badgeMode: 'soonest' }, items, false);
assert.strictEqual(normalBadge.text, '0m');
assert.strictEqual(normalBadge.color, '#E11D48');

const stealthBadge = SceneEngine.pickBadgeEta({ badgeFavId: 'f2' }, items, true);
assert.strictEqual(stealthBadge.text, '4m');
assert.strictEqual(stealthBadge.color, '#475569');

const tipStealth = SceneEngine.formatHoverTooltip({
    scene: { name: '公司放工' },
    matchedTriggers: ['network'],
    items,
    stealthMode: true,
    lang: 'zh-HK',
    updatedTimeStr: '18:05'
});
assert.ok(tipStealth.startsWith('ETA · 公司放工 (18:05)'));
assert.ok(!tipStealth.includes('EasyETA'));
assert.ok(tipStealth.includes('968 公司站: 4分, 12分'));

console.log('scene-engine.selftest: all checks passed');
