// Self-check for the route/variant/cache/operator logic in api.js.
//   node scripts/api.selftest.js
// All checks run offline using mocked loaders/fetch.

const assert = require('assert');
const path = require('path');

const memStorage = {};
global.chrome = {
    storage: {
        local: {
            get: async (k) => (k ? { [k]: memStorage[k] } : { ...memStorage }),
            set: async (obj) => { Object.assign(memStorage, obj); }
        }
    }
};
global.window = global;

require(path.join(__dirname, 'api.js'));
const API = global.API;

async function run() {
    // --- CTB direction codes ('O'/'I' in ETA rows vs 'outbound'/'inbound' in URLs)
    assert.strictEqual(API._ctbDirMatches('O', 'outbound'), true);
    assert.strictEqual(API._ctbDirMatches('I', 'outbound'), false);
    assert.strictEqual(API._ctbDirMatches('I', 'inbound'), true);

    // --- CTB uses v2 endpoint
    assert.strictEqual(API.baseUrls.ctb, 'https://rt.data.gov.hk/v2/transport/citybus');

    // --- _fresh drops buses that already left, keeps the future sorted
    const now = Date.now();
    const list = [
        { ts: now + 60000, minutes: 1 },
        { ts: now - 120000, minutes: -2 },
        { ts: now + 30000, minutes: 0 }
    ];
    const fresh = API._fresh(list);
    assert.deepStrictEqual(fresh.map(e => e.minutes), [0, 1]);

    // --- searchRoutes tags all 4 providers and puts exact then prefix matches first
    API.loadKmbRoutes = async () => [{ route: '1' }, { route: '10' }, { route: '1A' }, { route: '2E' }, { route: 'E11' }, { route: '18' }, { route: '8A' }, { route: '8' }];
    API.loadCtbRoutes = async () => [{ route: '1' }, { route: 'A11' }];
    API.loadGmbIndex = async () => [{ route: '1', region: 'HKI' }, { route: '10', region: 'KOW' }];
    API.loadNlbRoutes = async () => [{ routeId: '1', route: '1', routeName_c: '梅窩 > 大澳', routeName_e: 'Mui Wo > Tai O' }, { routeId: '37', route: 'B2', routeName_c: '元朗 > 深圳灣', routeName_e: 'Yuen Long > Shenzhen Bay' }];

    const hits = await API.searchRoutes('1');
    assert.deepStrictEqual(hits[0], { route: '1', providers: ['kmb', 'ctb', 'gmb', 'nlb'] });
    assert.deepStrictEqual(hits.slice(0, 4).map(h => h.route), ['1', '10', '18', '1A']);

    const eHits = await API.searchRoutes('E');
    assert.deepStrictEqual(eHits.map(h => h.route), ['E11', '2E'], 'prefix match E11 must precede substring match 2E');

    const aHits = await API.searchRoutes('A');
    assert.deepStrictEqual(aHits[0].route, 'A11', 'prefix match A11 must precede substring matches 1A/8A');

    const eightHits = await API.searchRoutes('8');
    assert.deepStrictEqual(eightHits.map(h => h.route), ['8', '8A', '18'], 'exact 8, prefix 8A, then substring 18');

    const b2Hits = await API.searchRoutes('B2');
    assert.deepStrictEqual(b2Hits, [{ route: 'B2', providers: ['nlb'] }]);

    // --- getRouteVariants: KMB keeps distinct destinations, collapses identical endpoints while keeping service_types
    API.loadKmbRoutes = async () => ([
        { route: '1', bound: 'O', service_type: '1', orig_en: 'Star Ferry', dest_en: 'Chuk Yuen', orig_tc: '尖沙咀碼頭', dest_tc: '竹園' },
        { route: '1', bound: 'O', service_type: '2', orig_en: 'Star Ferry', dest_en: 'Chuk Yuen', orig_tc: '尖沙咀碼頭', dest_tc: '竹園' },
        { route: '1', bound: 'I', service_type: '1', orig_en: 'Chuk Yuen', dest_en: 'Star Ferry', orig_tc: '竹園', dest_tc: '尖沙咀碼頭' }
    ]);
    API.loadCtbRoutes = async () => ([
        { route: '1', orig_en: 'Central', dest_en: 'Happy Valley', orig_tc: '中環', dest_tc: '跑馬地' }
    ]);
    API.loadGmbIndex = async () => [];
    API.loadNlbRoutes = async () => [];

    const variants = await API.getRouteVariants('1');
    assert.strictEqual(variants.length, 4, 'KMB identical endpoints collapse to one row per direction, CTB adds both');
    const kmbOut = variants.find(v => v._provider === 'kmb' && v.dir === 'O');
    assert.deepStrictEqual(kmbOut.service_types, ['1', '2']);
    const ctbIn = variants.find(v => v._provider === 'ctb' && v.dir === 'inbound');
    assert.strictEqual(ctbIn.orig_en, 'Happy Valley');
    assert.strictEqual(ctbIn.dest_en, 'Central');

    // Distinct destination with same bound/origin is preserved
    API.loadKmbRoutes = async () => ([
        { route: '99', bound: 'O', service_type: '1', orig_en: 'A', dest_en: 'B', orig_tc: '甲', dest_tc: '乙' },
        { route: '99', bound: 'O', service_type: '2', orig_en: 'A', dest_en: 'C', orig_tc: '甲', dest_tc: '丙' }
    ]);
    API.loadCtbRoutes = async () => [];
    const v99 = await API.getRouteVariants('99');
    assert.strictEqual(v99.length, 2, 'KMB distinct dest_en variants must both be preserved');
    assert.strictEqual(v99[1].note_en, 'Special');

    // --- NLB variant splitting & stop/ETA normalization (+08:00)
    API.loadKmbRoutes = async () => [];
    API.loadCtbRoutes = async () => [];
    API.loadGmbIndex = async () => [];
    API.loadNlbRoutes = async () => ([
        { routeId: '87', route: 'B4', routeName_c: '大橋香港口岸 > 機場', routeName_e: 'HZMB Port > Airport' }
    ]);
    const nlbVars = await API.getRouteVariants('B4');
    assert.strictEqual(nlbVars.length, 1);
    assert.strictEqual(nlbVars[0].orig_tc, '大橋香港口岸');
    assert.strictEqual(nlbVars[0].dest_en, 'Airport');
    assert.strictEqual(API._normalizeNlbTime('2026-12-25 14:30:00'), '2026-12-25T14:30:00+08:00');

    // --- Offline fetch mocks for inflight dedup, forceRefresh, CTB fallback, GMB numeric match, NLB stops/ETA
    let fetchCount = 0;
    const futureTs = new Date(Date.now() + 5 * 60000).toISOString();
    const nlbFuture = new Date(Date.now() + (8 * 60 + 6) * 60000).toISOString().slice(0, 19).replace('T', ' ');
    global.fetch = async (url) => {
        fetchCount++;
        await new Promise(r => setTimeout(r, 15));
        if (url.includes('/route-stop/ctb/40M/inbound')) return { ok: true, json: async () => ({ data: [] }) };
        if (url.includes('/route-stop/ctb/40M/outbound')) return { ok: true, json: async () => ({ data: [{ seq: 1, stop: 'S1' }, { seq: 2, stop: 'S2' }] }) };
        if (url.includes('/stop/S1')) return { ok: true, json: async () => ({ data: { name_tc: '站一', name_en: 'Stop 1' } }) };
        if (url.includes('/stop/S2')) return { ok: true, json: async () => ({ data: { name_tc: '站二', name_en: 'Stop 2' } }) };
        if (url.includes('/eta/stop/G1')) {
            return {
                ok: true, json: async () => ({
                    data: [
                        { route_id: 2001, route_seq: 1, stop_seq: 1, eta: [{ timestamp: futureTs, remarks_tc: '未開出', remarks_en: 'Scheduled' }] },
                        { route_id: 2001, route_seq: 1, stop_seq: 5, eta: [{ timestamp: new Date(Date.now() + 25 * 60000).toISOString(), remarks_tc: '', remarks_en: '' }] }
                    ]
                })
            };
        }
        if (url.includes('action=list&routeId=87')) {
            return { ok: true, json: async () => ({ stops: [{ stopId: '307', stopName_c: '口岸', stopName_e: 'Port' }] }) };
        }
        if (url.includes('action=estimatedArrivals')) {
            return { ok: true, json: async () => ({ estimatedArrivals: [{ estimatedArrivalTime: nlbFuture, noGPS: 1, routeVariantName: '' }] }) };
        }
        return { ok: true, json: async () => ({ data: [{ value: fetchCount }] }) };
    };

    // In-flight deduplication & forceRefresh bypass
    API.cache.clear();
    const testUrl = 'https://data.etabus.gov.hk/v1/transport/kmb/test-dedup';
    const beforeDedup = fetchCount;
    const [d1, d2] = await Promise.all([API.rateLimitedFetch(testUrl), API.rateLimitedFetch(testUrl)]);
    assert.strictEqual(fetchCount - beforeDedup, 1, 'concurrent identical fetches must share one request');
    assert.deepStrictEqual(d1, d2);
    await API.rateLimitedFetch(testUrl);
    assert.strictEqual(fetchCount - beforeDedup, 1, 'cached fetch must not hit network');
    await API.rateLimitedFetch(testUrl, { forceRefresh: true });
    assert.strictEqual(fetchCount - beforeDedup, 2, 'forceRefresh must bypass cache');

    // CTB circular/one-way fallback mutates variant dir to working direction and resolves stops in parallel
    const ctbVar = { _provider: 'ctb', route: '40M', dir: 'inbound' };
    const t0 = Date.now();
    const ctbStops = await API.getRouteStops(ctbVar);
    assert.strictEqual(ctbVar.dir, 'outbound', 'empty CTB direction must fall back to opposite direction');
    assert.strictEqual(ctbStops.length, 2);
    assert.strictEqual(ctbStops[0].name_tc, '站一');
    assert.strictEqual(ctbStops[1].name_en, 'Stop 2');
    assert.ok(Date.now() - t0 < 500, 'parallel CTB stop resolution should be fast');

    // GMB numeric route_id/route_seq and stop_seq matching
    const gmbEtas = await API.getStopRouteEtas('G1', { _provider: 'gmb', route_id: '2001', dir: '1' }, 5);
    assert.strictEqual(gmbEtas.length, 1);
    assert.ok(gmbEtas[0].minutes >= 20, 'GMB stop_seq should select seq 5 entry');

    // NLB stops & ETA
    const nlbStops = await API.getRouteStops(nlbVars[0]);
    assert.strictEqual(nlbStops.length, 1);
    assert.strictEqual(nlbStops[0].id, '307');
    const nlbEtas = await API.getStopRouteEtas('307', nlbVars[0]);
    assert.strictEqual(nlbEtas.length, 1);
    assert.strictEqual(nlbEtas[0].remark_en, 'Scheduled');

    // GMB parallel region loading
    API.loadKmbRoutes = async () => [];
    API.loadCtbRoutes = async () => [];
    API.loadNlbRoutes = async () => [];
    API.loadGmbIndex = async () => [{ route: '1A', region: 'HKI' }, { route: '1A', region: 'NT' }];
    API._memo.delete('gmbRoute:HKI:1A');
    API._memo.delete('gmbRoute:NT:1A');
    global.fetch = async (url) => ({
        ok: true,
        json: async () => ({
            data: [{
                route_id: url.includes('HKI') ? 101 : 202,
                route_code: '1A',
                description_tc: url.includes('HKI') ? '港島註釋' : '新界註釋',
                description_en: url.includes('HKI') ? 'HKI note' : 'NT note',
                directions: [{ route_seq: 1, orig_tc: '起', orig_en: 'O', dest_tc: '終', dest_en: 'D' }]
            }]
        })
    });
    const gmbVars = await API.getRouteVariants('1A');
    assert.strictEqual(gmbVars.length, 2);
    assert.ok(gmbVars.some(v => v.region === 'HKI' && v.note_tc === '港島註釋'));
    assert.ok(gmbVars.some(v => v.region === 'NT' && v.note_tc === '新界註釋'));

    // areRoutesWarm() and getInstantRouteVariants() with partial GMB cache
    API._memo.clear();
    assert.strictEqual(API.areRoutesWarm(), false, 'empty memo must not be warm');
    API._memo.set('kmbRoutes', [{ route: '1A', bound: 'O', service_type: '1', orig_en: 'A', dest_en: 'B', orig_tc: '甲', dest_tc: '乙' }]);
    API._memo.set('ctbRoutes', [{ route: '1A', orig_en: 'C', dest_en: 'D', orig_tc: '丙', dest_tc: '丁' }]);
    API._memo.set('gmbIndex', [{ route: '1A', region: 'HKI' }, { route: '1A', region: 'NT' }]);
    API._memo.set('nlbRoutes', [{ routeId: '99', route: '1A', routeName_c: '東 > 西', routeName_e: 'East > West' }]);
    API._memo.set('gmbRoute:HKI:1A', [{
        route_id: 101, route_code: '1A', description_tc: '港島註釋', description_en: 'HKI note',
        directions: [{ route_seq: 1, orig_tc: '起', orig_en: 'O', dest_tc: '終', dest_en: 'D' }]
    }]);
    assert.strictEqual(API.areRoutesWarm(), true, 'all 4 indices present must report warm');
    const instant = API.getInstantRouteVariants('1A');
    assert.deepStrictEqual(instant.pendingGmbRegions, ['NT'], 'uncached GMB region must be reported as pending');
    assert.ok(instant.variants.some(v => v._provider === 'kmb'));
    assert.ok(instant.variants.some(v => v._provider === 'ctb'));
    assert.ok(instant.variants.some(v => v._provider === 'nlb'));
    assert.ok(instant.variants.some(v => v._provider === 'gmb' && v.region === 'HKI'));
    assert.ok(!instant.variants.some(v => v._provider === 'gmb' && v.region === 'NT'));

    // prioritySeq puts focused stop (seq 18) in the first ETA batch
    const twentyStops = Array.from({ length: 20 }, (_, i) => ({ seq: i + 1, id: `ST${i + 1}` }));
    const fetchedOrder = [];
    API.getStopRouteEtas = async (stopId, _v, stopSeq) => {
        fetchedOrder.push(stopSeq);
        return [{ minutes: 3, time: '12:00', ts: Date.now() + 180000 }];
    };
    let batchCount = 0;
    let batch1HasSeq18 = false;
    await API.getRouteEtas({ _provider: 'ctb', route: '101', dir: 'outbound' }, twentyStops, (map) => {
        batchCount++;
        if (batchCount === 1 && map.has(18)) batch1HasSeq18 = true;
    }, { prioritySeq: 18 });
    assert.strictEqual(batch1HasSeq18, true, 'prioritySeq 18 must be delivered in batch #1');
    assert.strictEqual(fetchedOrder.length, 20, 'all 20 stops must still be fetched');

    console.log('api.selftest: all checks passed');
}

run().catch(err => {
    console.error('api.selftest FAILED:', err.message);
    process.exit(1);
});
