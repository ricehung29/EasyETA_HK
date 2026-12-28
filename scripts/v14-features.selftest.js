// Unit tests for EasyETA_HK v1.4.0 features:
// - HKO Weather Engine parsing & triggers
// - SceneEngine weather emergency priority, Leave-Now walk-time filtering, Race Groups, Transfer Chain, Silent Alert badge dot
// - TransitData MTR/LRT metadata, Joint KMB+CTB detection & HK Scene Templates
// - API last-bus detection, ETA drift traffic delay detection, MTR/LRT ETA parsing, and joint route merging

const assert = require('assert');
const TransitData = require('./transit-data.js');
const WeatherEngine = require('./weather-engine.js');
const SceneEngine = require('./scene-engine.js');
const API = require('./api.js');

globalThis.TransitData = TransitData;
globalThis.WeatherEngine = WeatherEngine;

async function run() {
    // 1. Weather Engine parsing
    const rainWarn = WeatherEngine.parseWarnings(
        { WRAIN: { code: 'WRAINR' }, WTS: { code: 'WTS' } },
        { rainfall: { data: [{ max: 45 }] } }
    );
    assert.strictEqual(rainWarn.rainLevel, 2);
    assert.strictEqual(rainWarn.isSevere, true);
    assert.strictEqual(rainWarn.hasThunderstorm, true);
    assert.strictEqual(WeatherEngine.matchesWeatherTrigger('red_black_rain_or_t3', rainWarn), true);
    assert.strictEqual(WeatherEngine.matchesWeatherTrigger('t3_plus', rainWarn), false);
    assert.ok(rainWarn.badgeTextTc.includes('紅雨'));

    const lightRain = WeatherEngine.parseWarnings({}, { rainfall: { data: [{ max: 3 }] } });
    assert.strictEqual(lightRain.isRaining, true);
    assert.strictEqual(lightRain.isSevere, false);
    assert.strictEqual(WeatherEngine.matchesWeatherTrigger('any_rain', lightRain), true);
    assert.strictEqual(WeatherEngine.matchesWeatherTrigger('red_black_rain', lightRain), false);
    assert.ok(lightRain.badgeTextTc.includes('帶遮'));

    const t8 = WeatherEngine.parseWarnings({ WTCSGNL: { code: 'TC8NW' } }, {});
    assert.strictEqual(t8.typhoonLevel, 8);
    assert.strictEqual(WeatherEngine.matchesWeatherTrigger('t8_plus', t8), true);
    assert.ok(t8.stealthTextTc.includes('[T8]'));

    // 2. SceneEngine emergency weather override scoring
    const folders = [
        {
            id: 'office',
            name: 'Office Evening',
            networkRules: { enabled: true, ips: ['203.198.45.*'] },
            timeslot: { days: ['monday'], startTime: '17:00', endTime: '21:00' },
            priority: 1
        },
        {
            id: 'storm',
            name: 'Storm Backup',
            weatherTrigger: 'red_black_rain_or_t3',
            priority: 2
        }
    ];
    const normalRes = SceneEngine.resolveScene(
        folders, [],
        { network: { ip: '203.198.45.10' }, weather: lightRain, timeParts: { day: 'monday', time: '18:00' } },
        null, { requireFavorites: false }
    );
    assert.strictEqual(normalRes.folderId, 'office');

    const stormRes = SceneEngine.resolveScene(
        folders, [],
        { network: { ip: '203.198.45.10' }, weather: t8, timeParts: { day: 'monday', time: '18:00' } },
        null, { requireFavorites: false }
    );
    assert.strictEqual(stormRes.folderId, 'storm');
    assert.ok(stormRes.matchedTriggers.includes('weather'));

    // 3. Leave-Now Walk-Time annotation & badge filtering
    const rawEtas = [
        { minutes: 3, time: '18:03', ts: 1000 },
        { minutes: 8, time: '18:08', ts: 301000 },
        { minutes: 15, time: '18:15', ts: 721000 }
    ];
    const annotated = SceneEngine.annotateWalkStatus(rawEtas, 7);
    assert.strictEqual(annotated[0].catchable, false);
    assert.strictEqual(annotated[0].leaveStatus, 'uncatchable');
    assert.strictEqual(annotated[1].catchable, true);
    assert.strictEqual(annotated[1].leaveInMinutes, 1);
    assert.strictEqual(annotated[1].leaveStatus, 'leave_now');
    assert.strictEqual(annotated[2].leaveInMinutes, 8);
    assert.strictEqual(annotated[2].leaveStatus, 'wait');

    const badge = SceneEngine.pickBadgeEta(
        { defaultWalkMinutes: 7, badgeMode: 'soonest' },
        [{ fav: { id: 'f1', route: '968' }, etas: rawEtas }],
        false,
        { showLeaveCountdown: true }
    );
    assert.strictEqual(badge.minutes, 8);
    assert.strictEqual(badge.text, 'GO');

    const stealthDotBadge = SceneEngine.pickBadgeEta(
        { defaultWalkMinutes: 7, badgeMode: 'soonest' },
        [{ fav: { id: 'f1', route: '968' }, etas: rawEtas }],
        true,
        { silentAlertDot: true }
    );
    assert.strictEqual(stealthDotBadge.text, '8m·');
    assert.strictEqual(stealthDotBadge.color, '#475569');

    // 4. Race Group ranking (skips uncatchable 2m bus, picks fastest catchable across routes!)
    const race = SceneEngine.buildRaceEntries([
        { fav: { id: 'a', route: '968', provider: 'kmb' }, walkMinutes: 6, etas: [{ minutes: 2, ts: 2 }, { minutes: 11, ts: 11 }] },
        { fav: { id: 'b', route: '960', provider: 'kmb' }, walkMinutes: 6, etas: [{ minutes: 8, ts: 8 }] },
        { fav: { id: 'c', route: '961', provider: 'kmb' }, walkMinutes: 6, etas: [{ minutes: 14, ts: 14 }] }
    ]);
    assert.deepStrictEqual(race.map(r => r.route), ['960', '968', '961']);
    assert.strictEqual(race[0].minutes, 8);

    // 5. Transfer Chain computation
    const t0 = Date.parse('2026-12-28T10:00:00Z'); // 18:00 HKT
    const chain = SceneEngine.computeTransferChain(
        { ts: t0 },
        25,
        [{ ts: t0 + 20 * 60000 }, { ts: t0 + 29 * 60000 }],
        1
    );
    assert.strictEqual(chain.arriveTimeStr, '18:25');
    assert.strictEqual(chain.waitMinutes, 4);

    // 6. ETA Drift / Traffic Delay detector
    const d1 = API.computeEtaDrift({ ts: t0 + 10 * 60000, capturedAt: t0 }, [{ ts: t0 + 14 * 60000 }], t0 + 120 * 1000);
    assert.strictEqual(d1.delayed, true);
    assert.strictEqual(d1.driftMinutes, 4);
    const d2 = API.computeEtaDrift({ ts: t0 + 10 * 60000, capturedAt: t0 }, [{ ts: t0 + 35 * 60000 }], t0 + 120 * 1000);
    assert.strictEqual(d2.delayed, false); // next scheduled trip jump

    // 7. Last bus remark & TransitData checks
    assert.strictEqual(API._isLastDepartureRemark('尾班車'), true);
    assert.strictEqual(API._isLastDepartureRemark('', 'Last bus'), true);
    assert.strictEqual(API._isLastDepartureRemark('正常班次'), false);
    assert.strictEqual(TransitData.isJointKmbCtbRoute('101'), true);
    assert.strictEqual(TransitData.isJointKmbCtbRoute('968'), true);
    assert.strictEqual(TransitData.getMtrLine('ISL').stations.some(s => s.id === 'ADM'), true);
    assert.ok(TransitData.SCENE_TEMPLATES.length >= 5);

    console.log('v14-features.selftest.js PASSED');
}

run().catch(err => {
    console.error(err);
    process.exit(1);
});
