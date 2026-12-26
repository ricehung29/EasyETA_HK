// EasyETA_HK Smart Context Scene Engine
// Resolves active commute scenes from HKT schedule, public network fingerprint,
// and geolocation geofences, plus badge/tooltip formatting helpers.

const HK_LOCATION_PRESETS = [
    { id: 'central', name_tc: '中環', name_en: 'Central', lat: 22.2819, lng: 114.1581 },
    { id: 'admiralty', name_tc: '金鐘', name_en: 'Admiralty', lat: 22.2790, lng: 114.1655 },
    { id: 'wanchai', name_tc: '灣仔', name_en: 'Wan Chai', lat: 22.2775, lng: 114.1733 },
    { id: 'cwb', name_tc: '銅鑼灣', name_en: 'Causeway Bay', lat: 22.2802, lng: 114.1849 },
    { id: 'quarrybay', name_tc: '鰂魚涌 / 太古坊', name_en: 'Quarry Bay', lat: 22.2879, lng: 114.2121 },
    { id: 'cyberport', name_tc: '數碼港', name_en: 'Cyberport', lat: 22.2612, lng: 114.1307 },
    { id: 'tst', name_tc: '尖沙咀', name_en: 'Tsim Sha Tsui', lat: 22.2988, lng: 114.1722 },
    { id: 'mongkok', name_tc: '旺角', name_en: 'Mong Kok', lat: 22.3193, lng: 114.1694 },
    { id: 'kowloonbay', name_tc: '九龍灣', name_en: 'Kowloon Bay', lat: 22.3235, lng: 114.2119 },
    { id: 'kwuntong', name_tc: '觀塘', name_en: 'Kwun Tong', lat: 22.3121, lng: 114.2258 },
    { id: 'sciencepark', name_tc: '科學園', name_en: 'Science Park', lat: 22.4262, lng: 114.2108 },
    { id: 'shatin', name_tc: '沙田', name_en: 'Sha Tin', lat: 22.3820, lng: 114.1887 },
    { id: 'tsuenwan', name_tc: '荃灣', name_en: 'Tsuen Wan', lat: 22.3714, lng: 114.1140 },
    { id: 'kwaichung', name_tc: '葵涌', name_en: 'Kwai Chung', lat: 22.3614, lng: 114.1322 },
    { id: 'tko', name_tc: '將軍澳', name_en: 'Tseung Kwan O', lat: 22.3075, lng: 114.2600 },
    { id: 'yuenlong', name_tc: '元朗', name_en: 'Yuen Long', lat: 22.4445, lng: 114.0222 },
    { id: 'tuenmun', name_tc: '屯門', name_en: 'Tuen Mun', lat: 22.3918, lng: 113.9725 },
    { id: 'tungchung', name_tc: '東涌', name_en: 'Tung Chung', lat: 22.2892, lng: 113.9415 }
];

const SceneEngine = {
    HK_LOCATION_PRESETS,

    getHkTimeParts(now = new Date()) {
        try {
            const parts = new Intl.DateTimeFormat('en-US', {
                timeZone: 'Asia/Hong_Kong',
                weekday: 'long',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            }).formatToParts(now);
            const map = {};
            parts.forEach(p => { map[p.type] = p.value; });
            let hour = String(map.hour || '00').padStart(2, '0');
            if (hour === '24') hour = '00';
            const minute = String(map.minute || '00').padStart(2, '0');
            return {
                day: String(map.weekday || 'monday').toLowerCase(),
                time: `${hour}:${minute}`
            };
        } catch (_) {
            const d = now instanceof Date ? now : new Date(now);
            return {
                day: d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase(),
                time: d.toTimeString().slice(0, 5)
            };
        }
    },

    matchesTimeslot(timeslot, timeParts = this.getHkTimeParts()) {
        if (!timeslot || !timeParts) return false;
        const { day, time } = timeParts;
        const inRange = (start, end) => {
            if (!start || !end) return false;
            return start <= end ? (time >= start && time <= end) : (time >= start || time <= end);
        };
        if (timeslot.perday) {
            const d = timeslot.perday[day];
            return d ? inRange(d.start, d.end) : false;
        }
        if (!Array.isArray(timeslot.days) || !timeslot.days.includes(day)) return false;
        return inRange(timeslot.startTime, timeslot.endTime);
    },

    _ipv4ToInt(ip) {
        const parts = String(ip || '').trim().split('.');
        if (parts.length !== 4) return null;
        let out = 0;
        for (const p of parts) {
            if (!/^\d+$/.test(p)) return null;
            const n = Number(p);
            if (n < 0 || n > 255) return null;
            out = ((out << 8) | n) >>> 0;
        }
        return out;
    },

    normalizeIpList(ips) {
        if (Array.isArray(ips)) {
            return ips.map(s => String(s || '').trim()).filter(Boolean);
        }
        if (typeof ips === 'string') {
            return ips.split(/[,\n;\s]+/).map(s => s.trim()).filter(Boolean);
        }
        return [];
    },

    ipMatchesPattern(ip, pattern) {
        const rawIp = String(ip || '').trim().toLowerCase();
        const rawPat = String(pattern || '').trim().toLowerCase();
        if (!rawIp || !rawPat) return false;
        if (rawIp === rawPat) return true;

        // IPv4 CIDR e.g. 203.198.45.0/24
        if (rawPat.includes('/')) {
            const [netStr, prefixStr] = rawPat.split('/');
            const prefix = Number(prefixStr);
            const ipInt = this._ipv4ToInt(rawIp);
            const netInt = this._ipv4ToInt(netStr);
            if (ipInt !== null && netInt !== null && Number.isInteger(prefix) && prefix >= 0 && prefix <= 32) {
                const mask = prefix === 0 ? 0 : ((0xFFFFFFFF << (32 - prefix)) >>> 0);
                return ((ipInt & mask) >>> 0) === ((netInt & mask) >>> 0);
            }
            return false;
        }

        // Wildcard prefix e.g. 203.198.45.* or 2001:db8:abcd:*
        if (rawPat.includes('*')) {
            const escaped = rawPat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
            try {
                return new RegExp(`^${escaped}$`, 'i').test(rawIp);
            } catch (_) {
                return false;
            }
        }

        // IPv6 prefix fallback
        if (rawIp.includes(':') && rawPat.endsWith(':')) {
            return rawIp.startsWith(rawPat);
        }
        return false;
    },

    toSubnetWildcard(ip) {
        const s = String(ip || '').trim();
        if (!s) return '';
        if (s.includes('.') && !s.includes(':')) {
            const parts = s.split('.');
            if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.*`;
        }
        if (s.includes(':')) {
            const parts = s.split(':').filter(Boolean);
            if (parts.length >= 4) return `${parts.slice(0, 4).join(':')}:*`;
        }
        return s;
    },

    matchesNetwork(networkRules, netCtx) {
        if (!networkRules?.enabled || !netCtx) return false;
        const patterns = this.normalizeIpList(networkRules.ips);
        const orgKeyword = String(networkRules.orgKeyword || '').trim().toLowerCase();
        if (!patterns.length && !orgKeyword) return false;

        const ipOk = patterns.length > 0
            ? Boolean(netCtx.ip && patterns.some(p => this.ipMatchesPattern(netCtx.ip, p)))
            : true;
        const orgSource = String(netCtx.org || netCtx.isp || '').toLowerCase();
        const orgOk = orgKeyword
            ? Boolean(orgSource && orgSource.includes(orgKeyword))
            : true;

        return ipOk && orgOk;
    },

    distanceMeters(lat1, lng1, lat2, lng2) {
        const R = 6371000;
        const toRad = (deg) => (deg * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
        return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    },

    matchesLocation(locationRule, locCtx, nowTs = Date.now()) {
        if (!locationRule?.enabled || !locCtx) return { matched: false, distance: null };
        const tLat = Number(locationRule.lat);
        const tLng = Number(locationRule.lng);
        const cLat = Number(locCtx.lat);
        const cLng = Number(locCtx.lng);
        if (!Number.isFinite(tLat) || !Number.isFinite(tLng) || !Number.isFinite(cLat) || !Number.isFinite(cLng)) {
            return { matched: false, distance: null };
        }
        if (locCtx.updatedAt && !locCtx.pinned && (nowTs - locCtx.updatedAt > 2 * 3600 * 1000)) {
            return { matched: false, distance: null };
        }
        const radius = Math.max(50, Number(locationRule.radiusMeters) || 500);
        const distance = this.distanceMeters(tLat, tLng, cLat, cLng);
        return { matched: distance <= radius, distance };
    },

    evaluateFolder(folder, context = {}, now = new Date()) {
        const nowTs = now instanceof Date ? now.getTime() : Date.now();
        const timeParts = context.timeParts || this.getHkTimeParts(now instanceof Date ? now : new Date(now));
        const ips = this.normalizeIpList(folder?.networkRules?.ips);
        const orgKeyword = String(folder?.networkRules?.orgKeyword || '').trim();
        const hasNet = Boolean(folder?.networkRules?.enabled && (ips.length > 0 || orgKeyword));
        const hasLoc = Boolean(
            folder?.locationRule?.enabled &&
            Number.isFinite(Number(folder.locationRule.lat)) &&
            Number.isFinite(Number(folder.locationRule.lng))
        );
        const hasTime = Boolean(
            folder?.timeslot &&
            ((Array.isArray(folder.timeslot.days) && folder.timeslot.days.length > 0) ||
                (folder.timeslot.perday && Object.keys(folder.timeslot.perday).length > 0))
        );

        if (!hasNet && !hasLoc && !hasTime) {
            return { folder, active: false, score: 0, matchedTriggers: [], distance: null, hasNet, hasLoc, hasTime };
        }

        const netOk = hasNet && this.matchesNetwork(folder.networkRules, context.network);
        const locRes = hasLoc ? this.matchesLocation(folder.locationRule, context.location, nowTs) : { matched: false, distance: null };
        const locOk = locRes.matched;
        const timeOk = hasTime && this.matchesTimeslot(folder.timeslot, timeParts);

        let active = false;
        if (hasNet || hasLoc) {
            const contextOk = netOk || locOk;
            active = hasTime ? (contextOk && timeOk) : contextOk;
        } else {
            active = timeOk;
        }

        const matchedTriggers = [];
        if (locOk) matchedTriggers.push('location');
        if (netOk) matchedTriggers.push('network');
        if (timeOk) matchedTriggers.push('time');

        const score = active ? ((locOk ? 100 : 0) + (netOk ? 80 : 0) + (timeOk ? 40 : 0)) : 0;
        return { folder, active, score, matchedTriggers, distance: locRes.distance, hasNet, hasLoc, hasTime };
    },

    resolveScene(folders = [], favorites = [], context = {}, override = null, options = {}) {
        const now = options.now instanceof Date ? options.now : new Date();
        const nowTs = now.getTime();
        const requireFavorites = Boolean(options.requireFavorites);
        const folderList = Array.isArray(folders) ? folders : [];
        const favList = Array.isArray(favorites) ? favorites : [];

        const evaluations = folderList.map(f => this.evaluateFolder(f, context, now));

        if (override && override.mode === 'manual' && (!override.expiresAt || override.expiresAt > nowTs)) {
            if (override.folderId === 'all') {
                return { scene: null, folderId: 'all', isManual: true, matchedTriggers: ['manual'], score: 999, evaluations };
            }
            const manual = folderList.find(f => f.id === override.folderId);
            if (manual) {
                return { scene: manual, folderId: manual.id, isManual: true, matchedTriggers: ['manual'], score: 999, evaluations };
            }
        }

        const activeMatches = evaluations
            .filter(e => e.active)
            .filter(e => !requireFavorites || favList.some(fav => fav.folder === e.folder.id))
            .sort((a, b) => (b.score - a.score) || ((a.folder.priority || 999) - (b.folder.priority || 999)));

        const best = activeMatches[0] || null;
        return {
            scene: best ? best.folder : null,
            folderId: best ? best.folder.id : 'all',
            isManual: false,
            matchedTriggers: best ? best.matchedTriggers : [],
            score: best ? best.score : 0,
            distance: best ? best.distance : null,
            evaluations
        };
    },

    async detectPublicNetwork(fetchFn = fetch) {
        const fetchWithTimeout = async (url) => {
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
            try {
                const res = await fetchFn(url, controller ? { signal: controller.signal } : undefined);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return await res.json();
            } finally {
                if (timer) clearTimeout(timer);
            }
        };

        try {
            const data = await fetchWithTimeout('https://ipwho.is/');
            if (data && data.success !== false && data.ip) {
                return {
                    ip: String(data.ip).trim(),
                    org: String(data.connection?.org || data.connection?.isp || '').trim(),
                    city: String(data.city || '').trim(),
                    updatedAt: Date.now()
                };
            }
        } catch (_) {
            // Fall through to ipify fallback
        }

        const fallback = await fetchWithTimeout('https://api.ipify.org?format=json');
        if (fallback && fallback.ip) {
            return {
                ip: String(fallback.ip).trim(),
                org: '',
                city: '',
                updatedAt: Date.now()
            };
        }
        throw new Error('Could not detect public network IP');
    },

    pickBadgeEta(scene, itemsWithEtas = [], stealthMode = false) {
        let chosen = null;

        if (scene?.badgeFavId) {
            const specific = itemsWithEtas.find(x => x.fav?.id === scene.badgeFavId && x.etas?.length);
            if (specific) chosen = specific;
        } else if (scene?.badgeMode === 'first') {
            const first = itemsWithEtas.find(x => x.etas?.length);
            if (first) chosen = first;
        }

        if (!chosen) {
            let bestMins = Infinity;
            for (const item of itemsWithEtas) {
                const mins = item?.etas?.[0]?.minutes;
                if (Number.isFinite(mins) && mins < bestMins) {
                    bestMins = mins;
                    chosen = item;
                }
            }
        }

        const eta = chosen?.etas?.[0];
        if (!eta || !Number.isFinite(eta.minutes)) {
            return { text: '', color: '#475569', item: null, minutes: null };
        }

        const minutes = eta.minutes;
        const text = minutes <= 0 ? '0m' : minutes <= 99 ? `${minutes}m` : '99+';
        const color = stealthMode
            ? '#475569'
            : (minutes <= 2 ? '#E11D48' : minutes <= 5 ? '#D97706' : '#0A66FF');
        return { text, color, item: chosen, minutes };
    },

    formatHoverTooltip({ scene, matchedTriggers = [], items = [], stealthMode = false, lang = 'zh-HK', updatedTimeStr = '' }) {
        const isZh = lang === 'zh-HK';
        const sceneName = scene?.name || (isZh ? '全部最愛' : 'All Favorites');
        const reasonLabels = {
            network: isZh ? '網絡' : 'Network',
            location: isZh ? '位置' : 'Location',
            time: isZh ? '時段' : 'Schedule',
            manual: isZh ? '手動' : 'Manual'
        };
        const reasonStr = matchedTriggers.map(t => reasonLabels[t]).filter(Boolean).join(' · ');

        const lines = [];
        if (stealthMode) {
            lines.push(`ETA · ${sceneName}${updatedTimeStr ? ` (${updatedTimeStr})` : ''}`);
        } else {
            lines.push(`EasyETA · ${sceneName}${reasonStr ? ` (${reasonStr})` : ''}${updatedTimeStr ? ` · ${updatedTimeStr}` : ''}`);
        }

        const maxRows = 5;
        items.slice(0, maxRows).forEach(({ fav, etas }) => {
            const label = fav.nickname || (isZh ? (fav.stopNameTc || fav.stopName || '') : (fav.stopName || fav.stopNameTc || ''));
            if (!etas || !etas.length) {
                lines.push(`${fav.route} ${label}: ${isZh ? '暫無班次' : 'No data'}`);
                return;
            }
            const minsText = etas.slice(0, 3).map(e => {
                if (e.minutes <= 0) return isZh ? '即將到站' : 'Now';
                return `${e.minutes}${isZh ? '分' : 'm'}`;
            }).join(', ');
            lines.push(`${fav.route} ${label}: ${minsText}`);
        });

        if (!items.length) {
            lines.push(isZh ? '未有收藏路線' : 'No favorite routes');
        }
        return lines.join('\n');
    }
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = SceneEngine;
}
if (typeof window !== 'undefined') {
    window.SceneEngine = SceneEngine;
} else if (typeof globalThis !== 'undefined') {
    globalThis.SceneEngine = SceneEngine;
}
