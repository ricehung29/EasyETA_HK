// Hong Kong Public Transport API Client
//   KMB: https://data.etabus.gov.hk/v1/transport/kmb
//   CTB: https://rt.data.gov.hk/v2/transport/citybus
//   GMB: https://data.etagmb.gov.hk            (root-level routes, NOT under /v1/transport)
//   NLB: https://rt.data.gov.hk/v2/transport/nlb
//
// Everything the UI touches is a "variant":
//   { _provider, route, dir, service_type, service_types?, route_id?, region?,
//     orig_tc, orig_en, dest_tc, dest_en, note_tc?, note_en? }
// `dir` is opaque to callers: KMB 'O'/'I', CTB 'outbound'/'inbound', GMB route_seq, NLB routeId.

const API = {
    baseUrls: {
        kmb: 'https://data.etabus.gov.hk/v1/transport/kmb',
        ctb: 'https://rt.data.gov.hk/v2/transport/citybus',
        gmb: 'https://data.etagmb.gov.hk',
        nlb: 'https://rt.data.gov.hk/v2/transport/nlb',
        mtr: 'https://rt.data.gov.hk/v1/transport/mtr/getSchedule.php',
        lrt: 'https://rt.data.gov.hk/v1/transport/mtr/lrt/getSchedule'
    },

    _transitData() {
        if (typeof TransitData !== 'undefined') return TransitData;
        if (typeof globalThis !== 'undefined' && globalThis.TransitData) return globalThis.TransitData;
        return null;
    },

    // In-memory cache for live API responses (15s window)
    cache: new Map(),
    cacheTimeout: 15000,

    // In-flight deduplication maps
    _inflight: new Map(),
    _cachedInflight: new Map(),

    // In-memory cache for static lists (also persisted in storage)
    _memo: new Map(),
    _kmbStopMap: null,
    _ctbStopNames: new Map(),
    _ctbStopsLoadedPromise: null,

    // Per-host rate limiting: max 40 requests per second per hostname
    rateLimit: {
        maxPerSecond: 40,
        hosts: new Map(),
        queue: [],
        timer: null
    },

    clearEtaCache() {
        this.cache.clear();
    },

    areRoutesWarm() {
        return ['kmbRoutes', 'ctbRoutes', 'gmbIndex', 'nlbRoutes'].every(k => this._memo.has(k));
    },

    async prewarm() {
        const res = await Promise.allSettled([
            this.loadKmbRoutes(),
            this.loadCtbRoutes(),
            this.loadGmbIndex(),
            this.loadNlbRoutes()
        ]);
        // Warm KMB stop index in the background right after route tables.
        this.getAllStops().catch(() => {});
        return res;
    },

    // ---------- transport ----------

    _hostKey(url) {
        try {
            return new URL(url).hostname;
        } catch (_) {
            return 'default';
        }
    },

    async rateLimitedFetch(url, options = {}) {
        if (options.signal?.aborted) {
            throw new Error('aborted: request cancelled');
        }
        return new Promise((resolve, reject) => {
            this.rateLimit.queue.push({ url, options, resolve, reject });
            this._processQueue();
        });
    },

    _processQueue() {
        if (this.rateLimit.timer) {
            clearTimeout(this.rateLimit.timer);
            this.rateLimit.timer = null;
        }

        const now = Date.now();
        const remaining = [];

        for (const item of this.rateLimit.queue) {
            if (item.options.signal?.aborted) {
                item.reject(new Error('aborted: request cancelled'));
                continue;
            }
            const host = this._hostKey(item.url);
            const recent = (this.rateLimit.hosts.get(host) || []).filter(t => now - t < 1000);

            if (recent.length < this.rateLimit.maxPerSecond) {
                recent.push(Date.now());
                this.rateLimit.hosts.set(host, recent);
                this._executeFetch(item.url, item.options).then(item.resolve).catch(item.reject);
            } else {
                this.rateLimit.hosts.set(host, recent);
                remaining.push(item);
            }
        }

        this.rateLimit.queue = remaining;
        if (remaining.length > 0) {
            this.rateLimit.timer = setTimeout(() => {
                this.rateLimit.timer = null;
                this._processQueue();
            }, 50);
        }
    },

    async _executeFetch(url, options = {}) {
        const forceRefresh = Boolean(options.forceRefresh);
        const externalSignal = options.signal || null;

        if (!forceRefresh) {
            const cached = this.cache.get(url);
            if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
                return cached.data;
            }
            if (!externalSignal && this._inflight.has(url)) {
                return this._inflight.get(url);
            }
        }

        const run = async () => {
            const controller = new AbortController();
            let externalAbortHandler = null;

            if (externalSignal) {
                if (externalSignal.aborted) {
                    throw new Error('aborted: request cancelled');
                }
                externalAbortHandler = () => controller.abort();
                externalSignal.addEventListener('abort', externalAbortHandler, { once: true });
            }

            const timeoutId = setTimeout(() => controller.abort(), 10000);
            const fetchOptions = { ...options };
            delete fetchOptions.forceRefresh;
            delete fetchOptions.signal;

            try {
                const response = await fetch(url, {
                    ...fetchOptions,
                    signal: controller.signal,
                    headers: { 'Accept': 'application/json', ...fetchOptions.headers }
                });

                clearTimeout(timeoutId);

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}: ${response.statusText || ''}`);
                }

                const data = await response.json();
                this.cache.set(url, { data, timestamp: Date.now() });
                return data;
            } catch (error) {
                clearTimeout(timeoutId);
                if (error.name === 'AbortError') {
                    throw new Error(externalSignal?.aborted ? 'aborted: request cancelled' : 'timeout: request aborted');
                }
                throw error;
            } finally {
                if (externalSignal && externalAbortHandler) {
                    externalSignal.removeEventListener('abort', externalAbortHandler);
                }
            }
        };

        const promise = run();
        const trackInflight = !forceRefresh && !externalSignal;
        if (trackInflight) {
            this._inflight.set(url, promise);
        }
        try {
            return await promise;
        } finally {
            if (trackInflight) {
                this._inflight.delete(url);
            }
        }
    },

    async fetch(url, options = {}) {
        return this.rateLimitedFetch(url, options);
    },

    // Storage-backed cache for reference data (routes/stops change rarely).
    async _cached(key, ttl, loader) {
        if (this._memo.has(key)) return this._memo.get(key);
        if (this._cachedInflight.has(key)) return this._cachedInflight.get(key);

        const task = (async () => {
            try {
                const stored = (await chrome.storage.local.get(key))[key];
                if (stored && stored.data && Date.now() - stored.timestamp < ttl) {
                    this._memo.set(key, stored.data);
                    return stored.data;
                }
            } catch (_) { /* no cache available */ }

            const data = await loader();
            const hasData = Array.isArray(data) ? data.length > 0 : Boolean(data);
            if (hasData) {
                this._memo.set(key, data);
                try {
                    await chrome.storage.local.set({ [key]: { data, timestamp: Date.now() } });
                } catch (_) { /* storage full */ }
            }
            return data || [];
        })();

        this._cachedInflight.set(key, task);
        try {
            return await task;
        } finally {
            this._cachedInflight.delete(key);
        }
    },

    staticTtl: 7 * 24 * 60 * 60 * 1000,
    routeStopTtl: 24 * 60 * 60 * 1000,

    // ---------- reference data ----------

    loadKmbRoutes() {
        return this._cached('kmbRoutes', this.staticTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.kmb}/route/`);
            return res?.data || [];
        });
    },

    loadCtbRoutes() {
        return this._cached('ctbRoutes', this.staticTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.ctb}/route/ctb`);
            return res?.data || [];
        });
    },

    // GMB only publishes an index of region -> route codes; details are per region.
    loadGmbIndex() {
        return this._cached('gmbIndex', this.staticTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.gmb}/route/`);
            const regions = res?.data?.routes || {};
            return Object.entries(regions).flatMap(([region, codes]) =>
                codes.map(route => ({ route, region }))
            );
        });
    },

    loadNlbRoutes() {
        return this._cached('nlbRoutes', this.staticTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.nlb}/route.php?action=list`);
            return (res?.routes || []).map(r => ({
                routeId: String(r.routeId),
                route: String(r.routeNo || '').trim(),
                routeName_c: r.routeName_c || '',
                routeName_e: r.routeName_e || ''
            })).filter(r => r.route);
        });
    },

    _splitNlbName(name) {
        const text = String(name || '').trim();
        const idx = text.indexOf('>');
        if (idx === -1) return [text, text];
        return [text.slice(0, idx).trim(), text.slice(idx + 1).trim()];
    },

    // The full KMB stop list (~6.7k stops, one request) — used to name every
    // KMB stop on a route without 20 individual lookups.
    getAllStops() {
        return this._cached('kmbStops', this.staticTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.kmb}/stop`);
            return res?.data || [];
        });
    },

    async _stopsById() {
        if (!this._kmbStopMap) {
            this._kmbStopMap = new Map((await this.getAllStops()).map(s => [s.stop, s]));
        }
        return this._kmbStopMap;
    },

    async _loadCtbStopsStorage() {
        if (this._ctbStopsLoadedPromise) return this._ctbStopsLoadedPromise;
        this._ctbStopsLoadedPromise = (async () => {
            try {
                const known = (await chrome.storage.local.get('ctbStops')).ctbStops || {};
                for (const [id, info] of Object.entries(known)) {
                    if (info && info.name_tc && !this._ctbStopNames.has(id)) {
                        this._ctbStopNames.set(id, info);
                    }
                }
            } catch (_) { /* ignore storage errors */ }
        })();
        return this._ctbStopsLoadedPromise;
    },

    // ---------- search ----------

    _routeRank(route, q) {
        const u = String(route || '').toUpperCase();
        if (u === q) return 0;
        if (u.startsWith(q)) return 1;
        return 2;
    },

    // Returns [{ route, providers: ['kmb','ctb','gmb','nlb'] }], exact then prefix matches first.
    async searchRoutes(query) {
        const q = String(query).trim().toUpperCase();
        if (!q) return [];

        const [kmb, ctb, gmb, nlb] = await Promise.all([
            this.loadKmbRoutes(), this.loadCtbRoutes(), this.loadGmbIndex(), this.loadNlbRoutes()
        ]);

        const hits = new Map();
        const add = (route, provider) => {
            if (!hits.has(route)) hits.set(route, new Set());
            hits.get(route).add(provider);
        };
        kmb.forEach(r => r.route && r.route.toUpperCase().includes(q) && add(r.route, 'kmb'));
        ctb.forEach(r => r.route && r.route.toUpperCase().includes(q) && add(r.route, 'ctb'));
        gmb.forEach(r => r.route && r.route.toUpperCase().includes(q) && add(r.route, 'gmb'));
        nlb.forEach(r => r.route && r.route.toUpperCase().includes(q) && add(r.route, 'nlb'));

        const td = this._transitData();
        if (td) {
            const rawLower = String(query).trim().toLowerCase();
            const isMtrQuery = q === 'MTR' || q.includes('港鐵') || q.includes('地鐵');
            for (const line of td.MTR_LINES || []) {
                const match = isMtrQuery ||
                    line.code.toUpperCase().includes(q) ||
                    line.name_en.toLowerCase().includes(rawLower) ||
                    line.name_tc.includes(rawLower);
                if (match) add(line.code, 'mtr');
            }
            const isLrtQuery = q === 'LRT' || q.includes('輕鐵');
            if (isLrtQuery || (td.LRT_STATIONS || []).some(s => s.name_tc.includes(rawLower) || s.name_en.toLowerCase().includes(rawLower))) {
                add('LRT', 'lrt');
            }
        }

        return [...hits.entries()]
            .map(([route, providers]) => ({ route, providers: [...providers] }))
            .sort((a, b) =>
                this._routeRank(a.route, q) - this._routeRank(b.route, q) ||
                a.route.length - b.route.length ||
                a.route.localeCompare(b.route)
            );
    },

    _buildMtrVariants(rn) {
        const td = this._transitData();
        if (!td) return [];
        const line = td.getMtrLine(rn);
        if (!line) return [];
        return [
            {
                _provider: 'mtr', route: line.code, dir: 'UP', service_type: '1',
                orig_tc: line.down_tc, orig_en: line.down_en,
                dest_tc: line.up_tc, dest_en: line.up_en,
                note_tc: line.name_tc, note_en: line.name_en,
                color: line.color
            },
            {
                _provider: 'mtr', route: line.code, dir: 'DOWN', service_type: '1',
                orig_tc: line.up_tc, orig_en: line.up_en,
                dest_tc: line.down_tc, dest_en: line.down_en,
                note_tc: line.name_tc, note_en: line.name_en,
                color: line.color
            }
        ];
    },

    _buildStaticVariants(rn, kmb, ctb, nlb) {
        const kmbAndCtb = [];

        // KMB: keep every distinct (bound, origin, destination); collapse only
        // duplicate service types sharing identical endpoints while retaining their IDs.
        const kmbRows = kmb
            .filter(r => r.route && r.route.toUpperCase() === rn)
            .sort((a, b) => a.bound.localeCompare(b.bound) || Number(a.service_type) - Number(b.service_type));
        const byEndpoint = new Map();
        const kmbOut = [];
        for (const r of kmbRows) {
            const key = `${r.bound}|${r.orig_en}|${r.dest_en}`;
            const st = String(r.service_type || '1');
            if (byEndpoint.has(key)) {
                const existing = byEndpoint.get(key);
                if (!existing.service_types.includes(st)) existing.service_types.push(st);
                continue;
            }
            const variant = {
                _provider: 'kmb', route: r.route, dir: r.bound, service_type: st,
                service_types: [st],
                orig_tc: r.orig_tc, orig_en: r.orig_en, dest_tc: r.dest_tc, dest_en: r.dest_en
            };
            byEndpoint.set(key, variant);
            kmbOut.push(variant);
        }
        const boundCounts = new Map();
        kmbOut.forEach(v => boundCounts.set(v.dir, (boundCounts.get(v.dir) || 0) + 1));
        kmbOut.forEach(v => {
            if (boundCounts.get(v.dir) > 1 && v.service_type !== '1') {
                v.note_tc = '特別班次';
                v.note_en = 'Special';
            }
            kmbAndCtb.push(v);
        });

        // CTB: the list row describes the outbound; the inbound is its reverse.
        const ctbSeen = new Set();
        for (const c of ctb.filter(r => r.route && r.route.toUpperCase() === rn)) {
            const key = `${c.orig_en}|${c.dest_en}`;
            if (ctbSeen.has(key)) continue;
            ctbSeen.add(key);
            const base = { _provider: 'ctb', route: c.route, service_type: '1' };
            kmbAndCtb.push({ ...base, dir: 'outbound', orig_tc: c.orig_tc, orig_en: c.orig_en, dest_tc: c.dest_tc, dest_en: c.dest_en });
            kmbAndCtb.push({ ...base, dir: 'inbound', orig_tc: c.dest_tc, orig_en: c.dest_en, dest_tc: c.orig_tc, dest_en: c.orig_en });
        }

        // NLB: each routeId is already a single direction.
        const nlbVariants = [];
        for (const r of nlb.filter(x => x.route && x.route.toUpperCase() === rn)) {
            const [orig_tc, dest_tc] = this._splitNlbName(r.routeName_c);
            const [orig_en, dest_en] = this._splitNlbName(r.routeName_e);
            nlbVariants.push({
                _provider: 'nlb', route: r.route, dir: String(r.routeId),
                service_type: String(r.routeId), route_id: String(r.routeId),
                orig_tc, orig_en, dest_tc, dest_en
            });
        }

        // MTR lines & Light Rail
        const railVariants = this._buildMtrVariants(rn);
        if (rn === 'LRT') {
            railVariants.push({
                _provider: 'lrt', route: 'LRT', dir: 'ALL', service_type: '1',
                orig_tc: '屯門 / 元朗 / 天水圍', orig_en: 'Tuen Mun / Yuen Long / TSW',
                dest_tc: '輕鐵實時班次', dest_en: 'Light Rail Live ETA',
                note_tc: '選擇輕鐵車站', note_en: 'Pick LRT station'
            });
        }

        return { kmbAndCtb, nlbVariants: [...nlbVariants, ...railVariants] };
    },

    _buildGmbVariants(region, entries) {
        const regionVariants = [];
        for (const e of entries || []) {
            for (const d of e.directions || []) {
                regionVariants.push({
                    _provider: 'gmb', route: e.route_code, dir: d.route_seq,
                    service_type: String(e.route_id), route_id: e.route_id, region,
                    orig_tc: d.orig_tc, orig_en: d.orig_en,
                    dest_tc: d.dest_tc, dest_en: d.dest_en,
                    note_tc: e.description_tc || '',
                    note_en: e.description_en || ''
                });
            }
        }
        return regionVariants;
    },

    // Synchronous lookup from warm in-memory indices; uncached GMB regions are returned for async hydration.
    getInstantRouteVariants(routeCode) {
        const rn = String(routeCode || '').trim().toUpperCase();
        const td = this._transitData();
        if (td && (td.getMtrLine(rn) || rn === 'LRT')) {
            const { nlbVariants } = this._buildStaticVariants(rn, [], [], []);
            return { variants: nlbVariants, pendingGmbRegions: [] };
        }
        if (!this.areRoutesWarm()) return { variants: [], pendingGmbRegions: [] };
        const kmb = this._memo.get('kmbRoutes') || [];
        const ctb = this._memo.get('ctbRoutes') || [];
        const gmbIndex = this._memo.get('gmbIndex') || [];
        const nlb = this._memo.get('nlbRoutes') || [];

        const { kmbAndCtb, nlbVariants } = this._buildStaticVariants(rn, kmb, ctb, nlb);
        const regions = [...new Set(gmbIndex.filter(r => r.route && r.route.toUpperCase() === rn).map(r => r.region))];
        const gmbVariants = [];
        const pendingGmbRegions = [];

        for (const region of regions) {
            const key = `gmbRoute:${region}:${rn}`;
            if (this._memo.has(key)) {
                gmbVariants.push(...this._buildGmbVariants(region, this._memo.get(key) || []));
            } else {
                pendingGmbRegions.push(region);
            }
        }

        return {
            variants: [...kmbAndCtb, ...gmbVariants, ...nlbVariants],
            pendingGmbRegions
        };
    },

    // Every direction of a route code, from all operators that run it.
    async getRouteVariants(routeCode) {
        const rn = String(routeCode).toUpperCase();
        const td = this._transitData();
        if (td && (td.getMtrLine(rn) || rn === 'LRT')) {
            return this._buildStaticVariants(rn, [], [], []).nlbVariants;
        }
        const [kmb, ctb, gmbIndex, nlb] = await Promise.all([
            this.loadKmbRoutes(), this.loadCtbRoutes(), this.loadGmbIndex(), this.loadNlbRoutes()
        ]);
        const { kmbAndCtb, nlbVariants } = this._buildStaticVariants(rn, kmb, ctb, nlb);

        // GMB: codes repeat across regions, so resolve each region in parallel and cache.
        const regions = [...new Set(gmbIndex.filter(r => r.route && r.route.toUpperCase() === rn).map(r => r.region))];
        const gmbVariants = [];
        const gmbRegionResults = await Promise.all(regions.map(async (region) => {
            try {
                const entries = await this._cached(`gmbRoute:${region}:${rn}`, this.staticTtl, async () => {
                    const res = await this.rateLimitedFetch(`${this.baseUrls.gmb}/route/${region}/${rn}`);
                    return res?.data || [];
                });
                return this._buildGmbVariants(region, entries);
            } catch (_) {
                return [];
            }
        }));
        for (const list of gmbRegionResults) gmbVariants.push(...list);

        return [...kmbAndCtb, ...gmbVariants, ...nlbVariants];
    },

    // ---------- stops on a route ----------

    async getRouteStops(variant) {
        if (variant._provider === 'mtr') return this._mtrStops(variant);
        if (variant._provider === 'lrt') return this._lrtStops();
        if (variant._provider === 'ctb') return this._ctbStops(variant);
        if (variant._provider === 'gmb') return this._gmbStops(variant);
        if (variant._provider === 'nlb') return this._nlbStops(variant);
        return this._kmbStops(variant);
    },

    _mtrStops(v) {
        const td = this._transitData();
        const line = td?.getMtrLine(v.route);
        if (!line) return [];
        const ordered = v.dir === 'DOWN' ? [...line.stations].reverse() : line.stations;
        return ordered.map((s, i) => ({
            seq: i + 1,
            id: s.id,
            name_tc: s.name_tc,
            name_en: s.name_en
        }));
    },

    _lrtStops() {
        const td = this._transitData();
        return (td?.LRT_STATIONS || []).map((s, i) => ({
            seq: i + 1,
            id: s.id,
            name_tc: s.name_tc,
            name_en: s.name_en
        }));
    },

    async _kmbStops(v) {
        const dir = v.dir === 'I' ? 'inbound' : 'outbound';
        const st = v.service_type || '1';
        const rows = await this._cached(`kmbRouteStops:${v.route}:${dir}:${st}`, this.routeStopTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.kmb}/route-stop/${v.route}/${dir}/${st}`);
            return res?.data || [];
        });
        const byId = await this._stopsById();
        return rows.map((rs, i) => {
            const info = byId.get(rs.stop) || {};
            return {
                seq: Number(rs.seq || i + 1),
                id: rs.stop,
                name_tc: info.name_tc || `站 ${rs.stop}`,
                name_en: info.name_en || rs.stop
            };
        });
    },

    async _ctbStops(v) {
        const fetchDir = (dir) => this._cached(`ctbRouteStops:${v.route}:${dir}`, this.routeStopTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.ctb}/route-stop/ctb/${v.route}/${dir}`);
            return res?.data || [];
        });

        let stopRows = await fetchDir(v.dir);
        if (!stopRows.length) {
            const altDir = v.dir === 'outbound' ? 'inbound' : 'outbound';
            const altRows = await fetchDir(altDir);
            if (altRows.length) {
                v.dir = altDir;
                stopRows = altRows;
            }
        }
        if (!stopRows.length) return [];

        await this._loadCtbStopsStorage();

        const missingIds = [...new Set(stopRows.map(rs => rs.stop).filter(id => !this._ctbStopNames.has(id)))];
        if (missingIds.length) {
            let added = 0;
            await Promise.all(missingIds.map(async (id) => {
                try {
                    const d = (await this.rateLimitedFetch(`${this.baseUrls.ctb}/stop/${id}`))?.data;
                    if (d && d.name_tc) {
                        this._ctbStopNames.set(id, { name_tc: d.name_tc, name_en: d.name_en });
                        added++;
                    }
                } catch (_) { /* keep stop ID fallback */ }
            }));
            if (added > 0) {
                const persisted = Object.fromEntries(this._ctbStopNames.entries());
                try { await chrome.storage.local.set({ ctbStops: persisted }); } catch (_) {}
            }
        }

        return stopRows.map(rs => {
            const d = this._ctbStopNames.get(rs.stop);
            return {
                seq: Number(rs.seq),
                id: rs.stop,
                name_tc: d?.name_tc || rs.stop,
                name_en: d?.name_en || rs.stop
            };
        });
    },

    async _gmbStops(v) {
        const rows = await this._cached(`gmbRouteStops:${v.route_id}:${v.dir}`, this.routeStopTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.gmb}/route-stop/${v.route_id}/${v.dir}`);
            return res?.data?.route_stops || [];
        });
        return rows.map(s => ({
            seq: Number(s.stop_seq),
            id: String(s.stop_id),
            name_tc: s.name_tc,
            name_en: s.name_en
        }));
    },

    async _nlbStops(v) {
        const routeId = String(v.route_id || v.dir);
        const rows = await this._cached(`nlbRouteStops:${routeId}`, this.routeStopTtl, async () => {
            const res = await this.rateLimitedFetch(`${this.baseUrls.nlb}/stop.php?action=list&routeId=${encodeURIComponent(routeId)}`);
            return res?.stops || [];
        });
        return rows.map((s, i) => ({
            seq: i + 1,
            id: String(s.stopId),
            name_tc: s.stopName_c || String(s.stopId),
            name_en: s.stopName_e || String(s.stopId)
        }));
    },

    // ---------- ETA ----------

    _normalizeNlbTime(str) {
        if (!str) return null;
        const s = String(str).trim();
        if (s.includes('T')) return s;
        return `${s.replace(' ', 'T')}+08:00`;
    },

    _eta(row) {
        const f = this.formatETA(row.eta);
        return {
            minutes: f.minutes, time: f.time, status: f.status,
            remark_tc: row.rmk_tc || '', remark_en: row.rmk_en || '',
            dest_tc: row.dest_tc || '', dest_en: row.dest_en || '',
            ts: row.eta ? new Date(row.eta).getTime() : Infinity,
            isLast: this._isLastDepartureRemark(row.rmk_tc, row.rmk_en),
            ...(row._op ? { _op: row._op } : {}),
            ...(row.plat ? { plat: String(row.plat) } : {})
        };
    },

    _isLastDepartureRemark(rmkTc = '', rmkEn = '') {
        const s = `${rmkTc || ''} ${rmkEn || ''}`.toLowerCase();
        return s.includes('尾班') || s.includes('最後一班') || s.includes('last bus') || s.includes('last train') || s.includes('final dep');
    },

    // Annotate late-night tail departures (<=2 remaining buses after 22:00 HKT)
    annotateLastBus(etas = [], now = new Date()) {
        if (!Array.isArray(etas) || !etas.length) return [];
        const hasExplicit = etas.some(e => e.isLast);
        let hktHour = 12;
        try {
            const hStr = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Hong_Kong', hour: '2-digit', hour12: false }).format(now);
            hktHour = Number(hStr) % 24;
        } catch (_) {
            hktHour = now.getHours();
        }
        const isLateNight = hktHour >= 22 || hktHour <= 1;
        return etas.map((e, idx) => ({
            ...e,
            isLast: Boolean(e.isLast || (!hasExplicit && isLateNight && etas.length === 1 && idx === 0))
        }));
    },

    // Detect traffic delay when the next scheduled bus's predicted arrival drifts later by >= 3 min
    computeEtaDrift(prevSnapshot, currentEtas = [], nowTs = Date.now()) {
        const curFirst = currentEtas?.[0];
        if (!curFirst || !Number.isFinite(curFirst.ts)) return { driftMinutes: 0, delayed: false };
        if (!prevSnapshot || !Number.isFinite(prevSnapshot.ts) || !Number.isFinite(prevSnapshot.capturedAt)) {
            return { driftMinutes: 0, delayed: false };
        }
        const elapsedMs = nowTs - prevSnapshot.capturedAt;
        // Only compare snapshots between 45 seconds and 10 minutes apart
        if (elapsedMs < 45 * 1000 || elapsedMs > 10 * 60 * 1000) {
            return { driftMinutes: 0, delayed: false };
        }
        const shiftMins = Math.round((curFirst.ts - prevSnapshot.ts) / 60000);
        // Ignore jumps >= 20 mins (almost certainly the previous bus arrived and switched to the next departure)
        if (shiftMins >= 3 && shiftMins < 20) {
            return { driftMinutes: shiftMins, delayed: true };
        }
        return { driftMinutes: 0, delayed: false };
    },

    _normStopName(name = '') {
        return String(name || '')
            .toLowerCase()
            .replace(/[\s,.\-()（）/]+/g, '')
            .replace(/巴士總站|總站|站|b\.?t\.?|busterminus/g, '');
    },

    _sortEtas(list) {
        return list.sort((a, b) => a.ts - b.ts);
    },

    // CTB's ETA payload uses 'O'/'I' even though its route-stop URLs use 'outbound'/'inbound'.
    _ctbDirMatches(rowDir, dir) {
        return (rowDir === 'O' ? 'outbound' : 'inbound') === dir;
    },

    // Drops buses that already left (operators keep a row for a minute or two).
    _fresh(list) {
        const cutoff = Date.now() - 60000;
        return this._sortEtas(list.filter(e => e.ts >= cutoff));
    },

    // Map of stop seq -> [eta]. KMB answers the whole route in one call;
    // CTB, GMB, and NLB expose per-stop ETA, so they are fetched in batches.
    async getRouteEtas(variant, stops, onBatch, options = {}) {
        const map = new Map();
        const signal = options.signal || null;
        const fetchOpts = {
            forceRefresh: Boolean(options.forceRefresh),
            ...(signal ? { signal } : {})
        };

        if (variant._provider === 'kmb') {
            try {
                const primarySt = String(variant.service_type || '1');
                const res = await this.rateLimitedFetch(
                    `${this.baseUrls.kmb}/route-eta/${variant.route}/${primarySt}`,
                    fetchOpts
                );
                for (const row of res?.data || []) {
                    if (row.dir !== variant.dir || !row.eta) continue;
                    const seq = Number(row.seq);
                    if (!map.has(seq)) map.set(seq, []);
                    map.get(seq).push(this._eta(row));
                }
                map.forEach((list, seq) => map.set(seq, this._fresh(list)));

                // If primary service_type has no active ETAs, check sibling service_types mapped by stop ID.
                const hasAny = [...map.values()].some(list => list.length > 0);
                const siblings = (variant.service_types || []).map(String).filter(st => st !== primarySt);
                if (!hasAny && siblings.length > 0 && !signal?.aborted) {
                    const seqByStopId = new Map(stops.map(s => [s.id, s.seq]));
                    await Promise.all(siblings.map(async (st) => {
                        try {
                            const [sibRes, sibStops] = await Promise.all([
                                this.rateLimitedFetch(`${this.baseUrls.kmb}/route-eta/${variant.route}/${st}`, fetchOpts),
                                this._kmbStops({ ...variant, service_type: st })
                            ]);
                            const stopIdBySeq = new Map(sibStops.map(s => [s.seq, s.id]));
                            for (const row of sibRes?.data || []) {
                                if (row.dir !== variant.dir || !row.eta) continue;
                                const stopId = stopIdBySeq.get(Number(row.seq));
                                const targetSeq = seqByStopId.get(stopId);
                                if (targetSeq == null) continue;
                                if (!map.has(targetSeq)) map.set(targetSeq, []);
                                map.get(targetSeq).push(this._eta(row));
                            }
                        } catch (_) { /* ignore sibling errors */ }
                    }));
                    map.forEach((list, seq) => map.set(seq, this._fresh(list)));
                }
            } catch (e) {
                if (!signal?.aborted) console.warn('KMB route ETA failed:', e);
            }
            if (onBatch && !signal?.aborted) onBatch(map);
            return map;
        }

        let orderedStops = stops;
        if (options.prioritySeq != null) {
            const target = Number(options.prioritySeq);
            const near = stops.filter(s => Math.abs(s.seq - target) <= 4)
                .sort((a, b) => Math.abs(a.seq - target) - Math.abs(b.seq - target));
            const nearSet = new Set(near.map(s => s.seq));
            orderedStops = [...near, ...stops.filter(s => !nearSet.has(s.seq))];
        }

        const chunk = 10;
        for (let i = 0; i < orderedStops.length; i += chunk) {
            if (signal?.aborted) return map;
            await Promise.all(orderedStops.slice(i, i + chunk).map(async stop => {
                if (signal?.aborted) return;
                const list = await this.getStopRouteEtas(stop.id, variant, stop.seq, options);
                if (list.length) map.set(stop.seq, list);
            }));
            if (signal?.aborted) return map;
            if (onBatch) onBatch(map);
        }
        return map;
    },

    // Merge KMB & CTB ETAs on joint-operated routes (e.g. 101, 111, 112, 170, 905, 948, 960, 968)
    async getJointStopRouteEtas(stopId, variant, stopSeq = null, options = {}) {
        const primary = await this.getStopRouteEtas(stopId, variant, stopSeq, { ...options, mergeJoint: false });
        const taggedPrimary = primary.map(e => ({ ...e, _op: variant._provider }));
        const td = this._transitData();
        const isJoint = (variant._provider === 'kmb' || variant._provider === 'ctb') &&
            (td ? td.isJointKmbCtbRoute(variant.route) : false);
        if (!isJoint) return this.annotateLastBus(taggedPrimary);

        try {
            const otherProv = variant._provider === 'kmb' ? 'ctb' : 'kmb';
            const otherDir = variant._provider === 'kmb'
                ? (variant.dir === 'I' ? 'inbound' : 'outbound')
                : (variant.dir === 'inbound' ? 'I' : 'O');
            const otherVariant = {
                _provider: otherProv,
                route: variant.route,
                dir: otherDir,
                service_type: '1',
                service_types: ['1']
            };

            const [curStops, otherStops] = await Promise.all([
                this.getRouteStops(variant).catch(() => []),
                this.getRouteStops(otherVariant).catch(() => [])
            ]);
            const curStop = curStops.find(s => String(s.id) === String(stopId)) || curStops.find(s => Number(s.seq) === Number(stopSeq));
            if (!curStop || !otherStops.length) return this.annotateLastBus(taggedPrimary);

            const targetTc = this._normStopName(curStop.name_tc);
            const targetEn = this._normStopName(curStop.name_en);
            let match = otherStops.find(s =>
                (targetTc && this._normStopName(s.name_tc) === targetTc) ||
                (targetEn && this._normStopName(s.name_en) === targetEn)
            );
            if (!match && curStop.seq != null && otherStops.length === curStops.length) {
                match = otherStops.find(s => Number(s.seq) === Number(curStop.seq));
            }
            if (!match) return this.annotateLastBus(taggedPrimary);

            const otherEtas = await this.getStopRouteEtas(match.id, otherVariant, match.seq, {
                forceRefresh: Boolean(options.forceRefresh),
                signal: options.signal || null,
                mergeJoint: false
            });
            if (!otherEtas.length) return this.annotateLastBus(taggedPrimary);

            const merged = [...taggedPrimary, ...otherEtas.map(e => ({ ...e, _op: otherProv }))]
                .sort((a, b) => a.ts - b.ts);
            // Deduplicate identical-minute/timestamp duplicates
            const dedup = [];
            for (const item of merged) {
                const prev = dedup[dedup.length - 1];
                if (prev && prev._op === item._op && Math.abs(prev.ts - item.ts) < 25000) continue;
                dedup.push(item);
            }
            return this.annotateLastBus(dedup.slice(0, 6));
        } catch (_) {
            return this.annotateLastBus(taggedPrimary);
        }
    },

    // ETAs for one stop on one route (favourites, expanded stop rows).
    async getStopRouteEtas(stopId, variant, stopSeq = null, options = {}) {
        if (options.mergeJoint && (variant._provider === 'kmb' || variant._provider === 'ctb')) {
            return this.getJointStopRouteEtas(stopId, variant, stopSeq, { ...options, mergeJoint: false });
        }
        const signal = options.signal || null;
        const fetchOpts = {
            forceRefresh: Boolean(options.forceRefresh),
            ...(signal ? { signal } : {})
        };
        try {
            if (variant._provider === 'mtr') {
                const res = await this.rateLimitedFetch(
                    `${this.baseUrls.mtr}?line=${encodeURIComponent(variant.route)}&sta=${encodeURIComponent(stopId)}&lang=TC`,
                    fetchOpts
                );
                const key = `${String(variant.route).toUpperCase()}-${String(stopId).toUpperCase()}`;
                const bucket = res?.data?.[key] || {};
                const rows = Array.isArray(bucket[variant.dir]) ? bucket[variant.dir] : [];
                const td = this._transitData();
                const list = rows
                    .filter(r => r.time && r.valid !== 'N')
                    .map(r => {
                        const destInfo = td ? td.getStationName(r.dest) : { tc: r.dest, en: r.dest };
                        const iso = this._normalizeNlbTime(r.time);
                        return this._eta({
                            eta: iso,
                            rmk_tc: r.plat ? `${r.plat}號月台` : '',
                            rmk_en: r.plat ? `Plat ${r.plat}` : '',
                            dest_tc: destInfo.tc,
                            dest_en: destInfo.en,
                            plat: r.plat || '',
                            _op: 'mtr'
                        });
                    });
                return this.annotateLastBus(this._fresh(list));
            }
            if (variant._provider === 'lrt') {
                const res = await this.rateLimitedFetch(
                    `${this.baseUrls.lrt}?station_id=${encodeURIComponent(stopId)}`,
                    fetchOpts
                );
                const platforms = Array.isArray(res?.platform_list) ? res.platform_list : [];
                const nowMs = Date.now();
                const list = [];
                for (const p of platforms) {
                    const platId = p.platform_id || '';
                    for (const r of (p.route_list || [])) {
                        if (Number(r.stop) === 1) continue;
                        const tStr = String(r.time_en || '').trim().toLowerCase();
                        let mins = 0;
                        if (tStr === 'arriving' || tStr === 'departing' || tStr === '-') mins = 0;
                        else {
                            const m = parseInt(tStr, 10);
                            if (!Number.isFinite(m)) continue;
                            mins = m;
                        }
                        const ts = nowMs + mins * 60000;
                        list.push(this._eta({
                            eta: new Date(ts).toISOString(),
                            rmk_tc: `${r.route_no} · ${platId}號月台`,
                            rmk_en: `${r.route_no} · Plat ${platId}`,
                            dest_tc: r.dest_ch || '',
                            dest_en: r.dest_en || '',
                            plat: platId,
                            _op: 'lrt'
                        }));
                    }
                }
                return this.annotateLastBus(this._fresh(list).slice(0, 6));
            }
            if (variant._provider === 'ctb') {
                const res = await this.rateLimitedFetch(`${this.baseUrls.ctb}/eta/ctb/${stopId}/${variant.route}`, fetchOpts);
                const dirRows = (res?.data || []).filter(r => this._ctbDirMatches(r.dir, variant.dir) && r.eta);
                let matched = dirRows;
                if (stopSeq != null) {
                    const seqRows = dirRows.filter(r => !r.seq || Number(r.seq) === Number(stopSeq));
                    if (seqRows.length) matched = seqRows;
                }
                return this._fresh(matched.map(r => this._eta(r)));
            }
            if (variant._provider === 'gmb') {
                const res = await this.rateLimitedFetch(`${this.baseUrls.gmb}/eta/stop/${stopId}`, fetchOpts);
                const matches = (res?.data || []).filter(d =>
                    Number(d.route_id) === Number(variant.route_id) && Number(d.route_seq) === Number(variant.dir)
                );
                const entry = (stopSeq != null && matches.find(d => Number(d.stop_seq) === Number(stopSeq))) || matches[0];
                return this._fresh((entry?.eta || []).map(e => this._eta({
                    eta: e.timestamp, rmk_tc: e.remarks_tc, rmk_en: e.remarks_en
                })));
            }
            if (variant._provider === 'nlb') {
                const routeId = String(variant.route_id || variant.dir);
                const res = await this.rateLimitedFetch(
                    `${this.baseUrls.nlb}/stop.php?action=estimatedArrivals&routeId=${encodeURIComponent(routeId)}&stopId=${encodeURIComponent(stopId)}&language=zh`,
                    fetchOpts
                );
                return this._fresh((res?.estimatedArrivals || [])
                    .filter(e => e.estimatedArrivalTime)
                    .map(e => this._eta({
                        eta: this._normalizeNlbTime(e.estimatedArrivalTime),
                        rmk_tc: e.routeVariantName || (Number(e.noGPS) === 1 ? '原定班次' : ''),
                        rmk_en: e.routeVariantName || (Number(e.noGPS) === 1 ? 'Scheduled' : '')
                    })));
            }
            const primarySt = String(variant.service_type || '1');
            const res = await this.rateLimitedFetch(
                `${this.baseUrls.kmb}/eta/${stopId}/${variant.route}/${primarySt}`,
                fetchOpts
            );
            let list = this._fresh((res?.data || [])
                .filter(r => r.dir === variant.dir && r.eta)
                .map(r => this._eta(r)));

            const siblings = (variant.service_types || []).map(String).filter(st => st !== primarySt);
            if (!list.length && siblings.length > 0 && !signal?.aborted) {
                const sibLists = await Promise.all(siblings.map(async (st) => {
                    try {
                        const r = await this.rateLimitedFetch(
                            `${this.baseUrls.kmb}/eta/${stopId}/${variant.route}/${st}`,
                            fetchOpts
                        );
                        return this._fresh((r?.data || [])
                            .filter(row => row.dir === variant.dir && row.eta)
                            .map(row => this._eta(row)));
                    } catch (_) {
                        return [];
                    }
                }));
                list = sibLists.find(l => l.length > 0) || [];
            }
            return list;
        } catch (e) {
            if (!signal?.aborted) console.warn('Stop ETA failed:', e);
            return [];
        }
    },

    // All routes at a KMB stop (stop-name search results).
    async getETA(stopId, route = null) {
        try {
            const res = await this.rateLimitedFetch(`${this.baseUrls.kmb}/stop-eta/${stopId}`);
            let etas = res?.data || [];
            if (route) etas = etas.filter(e => e.route === route);
            etas.sort((a, b) => new Date(a.eta) - new Date(b.eta));
            return etas.map(e => ({ ...e, formatted: this.formatETA(e.eta) }));
        } catch (e) {
            console.warn('Stop ETA list failed:', e);
            return [];
        }
    },

    // Stop-name search (KMB carries the full stop list).
    async searchStops(query) {
        const q = String(query).trim().toLowerCase();
        if (!q) return [];
        const stops = await this.getAllStops();
        return stops.filter(s =>
            (s.name_en && s.name_en.toLowerCase().includes(q)) ||
            (s.name_tc && s.name_tc.includes(q)) ||
            (s.stop && s.stop.toLowerCase().includes(q))
        ).slice(0, 20);
    },

    formatETA(etaISO, format = 'both') {
        if (!etaISO) {
            return { minutes: null, text: '*', status: 'scheduled', time: '--:--', display: '*' };
        }

        const eta = new Date(etaISO);
        const diffMins = Math.round((eta - new Date()) / 60000);

        let status = 'normal';
        let text = '';
        if (diffMins <= 0) {
            status = 'arriving';
            text = 'Arriving';
        } else if (diffMins <= 3) {
            status = 'arriving';
            text = `${diffMins} min${diffMins > 1 ? 's' : ''}`;
        } else {
            text = `${diffMins} mins`;
            if (diffMins <= 10) status = 'soon';
        }

        const time = eta.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Hong_Kong' });

        let display;
        switch (format) {
            case 'relative': display = text; break;
            case 'absolute': display = time; break;
            default: display = `${text} (${time})`;
        }

        return { minutes: diffMins, text, status, time, display };
    }
};

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
}

// Make API available globally for browser extension context
if (typeof window !== 'undefined') {
    window.API = API;
} else if (typeof globalThis !== 'undefined') {
    globalThis.API = API;
}
