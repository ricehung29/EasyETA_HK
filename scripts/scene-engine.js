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

    matchesWeatherTrigger(trigger, weatherCtx) {
        if (!trigger || trigger === 'none' || !weatherCtx) return false;
        const w = typeof WeatherEngine !== 'undefined' ? WeatherEngine : (typeof globalThis !== 'undefined' ? globalThis.WeatherEngine : null);
        if (w && typeof w.matchesWeatherTrigger === 'function') {
            return w.matchesWeatherTrigger(trigger, weatherCtx);
        }
        const rainLevel = Number(weatherCtx.rainLevel) || 0;
        const typhoonLevel = Number(weatherCtx.typhoonLevel) || 0;
        const isRaining = Boolean(weatherCtx.isRaining || rainLevel > 0 || (Number(weatherCtx.maxRainfallMm) || 0) >= 1);
        const hasThunderstorm = Boolean(weatherCtx.hasThunderstorm);
        switch (trigger) {
            case 'any_rain': return isRaining;
            case 'amber_rain': return rainLevel >= 1;
            case 'red_black_rain': return rainLevel >= 2;
            case 't1_plus': return typhoonLevel >= 1;
            case 't3_plus': return typhoonLevel >= 3;
            case 't8_plus': return typhoonLevel >= 8;
            case 'thunderstorm': return hasThunderstorm;
            case 'red_black_rain_or_t3': return rainLevel >= 2 || typhoonLevel >= 3;
            default: return false;
        }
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
        const weatherTrigger = folder?.weatherTrigger && folder.weatherTrigger !== 'none' ? folder.weatherTrigger : null;
        const hasWeather = Boolean(weatherTrigger);

        if (!hasNet && !hasLoc && !hasTime && !hasWeather) {
            return { folder, active: false, score: 0, matchedTriggers: [], distance: null, hasNet, hasLoc, hasTime, hasWeather };
        }

        const netOk = hasNet && this.matchesNetwork(folder.networkRules, context.network);
        const locRes = hasLoc ? this.matchesLocation(folder.locationRule, context.location, nowTs) : { matched: false, distance: null };
        const locOk = locRes.matched;
        const timeOk = hasTime && this.matchesTimeslot(folder.timeslot, timeParts);
        const weatherOk = hasWeather && this.matchesWeatherTrigger(weatherTrigger, context.weather);

        let active = false;
        const isSevereWeather = hasWeather && ['red_black_rain', 't3_plus', 't8_plus', 'red_black_rain_or_t3'].includes(weatherTrigger);
        if (weatherOk && isSevereWeather) {
            // Emergency weather scenes automatically override normal commute rules
            active = true;
        } else if (hasNet || hasLoc) {
            const contextOk = netOk || locOk;
            active = hasTime ? (contextOk && timeOk) : contextOk;
            if (hasWeather) active = active && weatherOk;
        } else if (hasWeather) {
            active = hasTime ? (weatherOk && timeOk) : weatherOk;
        } else {
            active = timeOk;
        }

        const matchedTriggers = [];
        if (weatherOk) matchedTriggers.push('weather');
        if (locOk) matchedTriggers.push('location');
        if (netOk) matchedTriggers.push('network');
        if (timeOk) matchedTriggers.push('time');

        const weatherScore = weatherOk ? (isSevereWeather ? 160 : 120) : 0;
        const score = active ? (weatherScore + (locOk ? 100 : 0) + (netOk ? 80 : 0) + (timeOk ? 40 : 0)) : 0;
        return { folder, active, score, matchedTriggers, distance: locRes.distance, hasNet, hasLoc, hasTime, hasWeather };
    },

    getWalkMinutes(fav, scene = null) {
        if (fav && fav.walkMinutes != null && fav.walkMinutes !== '' && Number.isFinite(Number(fav.walkMinutes))) {
            return Math.max(0, Math.min(60, Math.round(Number(fav.walkMinutes))));
        }
        if (scene && scene.defaultWalkMinutes != null && scene.defaultWalkMinutes !== '' && Number.isFinite(Number(scene.defaultWalkMinutes))) {
            return Math.max(0, Math.min(60, Math.round(Number(scene.defaultWalkMinutes))));
        }
        return 0;
    },

    annotateWalkStatus(etas = [], walkMinutes = 0) {
        const walk = Math.max(0, Number(walkMinutes) || 0);
        return (Array.isArray(etas) ? etas : []).map(eta => {
            const mins = Number(eta?.minutes);
            if (!Number.isFinite(mins)) {
                return { ...eta, catchable: true, leaveInMinutes: null, leaveStatus: 'wait' };
            }
            if (walk <= 0) {
                return { ...eta, catchable: true, leaveInMinutes: null, leaveStatus: mins <= 2 ? 'leave_now' : mins <= 5 ? 'soon' : 'wait' };
            }
            const leaveIn = mins - walk;
            let leaveStatus = 'wait';
            if (leaveIn < 0) leaveStatus = 'uncatchable';
            else if (leaveIn <= 2) leaveStatus = 'leave_now';
            else if (leaveIn <= 5) leaveStatus = 'soon';
            return {
                ...eta,
                catchable: leaveIn >= 0,
                leaveInMinutes: leaveIn,
                leaveStatus
            };
        });
    },

    buildRaceEntries(itemsWithEtas = [], scene = null, maxEntries = 5) {
        const entries = [];
        for (const item of itemsWithEtas || []) {
            if (!item?.fav) continue;
            const walk = item.walkMinutes != null ? Number(item.walkMinutes) : this.getWalkMinutes(item.fav, scene);
            const annotated = this.annotateWalkStatus(item.etas || [], walk);
            for (const eta of annotated) {
                if (!Number.isFinite(eta.minutes) || !eta.catchable) continue;
                entries.push({
                    fav: item.fav,
                    route: item.fav.route,
                    provider: eta._op || item.fav.provider || 'kmb',
                    minutes: eta.minutes,
                    time: eta.time,
                    ts: eta.ts,
                    walkMinutes: walk,
                    leaveInMinutes: eta.leaveInMinutes,
                    leaveStatus: eta.leaveStatus,
                    isLast: Boolean(eta.isLast),
                    plat: eta.plat || ''
                });
            }
        }
        entries.sort((a, b) => (a.minutes - b.minutes) || ((a.ts || Infinity) - (b.ts || Infinity)));
        return entries.slice(0, maxEntries);
    },

    computeTransferChain(leg1Eta, rideMinutes, leg2Etas = [], bufferMinutes = 1) {
        if (!leg1Eta || !Number.isFinite(leg1Eta.ts) || !Number.isFinite(Number(rideMinutes)) || Number(rideMinutes) <= 0) {
            return null;
        }
        const arriveTs = leg1Eta.ts + Number(rideMinutes) * 60000;
        const minBoardTs = arriveTs + Math.max(0, Number(bufferMinutes) || 0) * 60000;
        const leg2 = (leg2Etas || []).find(e => Number.isFinite(e?.ts) && e.ts >= minBoardTs) || null;
        const arriveTimeStr = new Date(arriveTs).toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Asia/Hong_Kong'
        });
        const waitMinutes = leg2 ? Math.max(0, Math.round((leg2.ts - arriveTs) / 60000)) : null;
        return { arriveTs, arriveTimeStr, leg2Eta: leg2, waitMinutes };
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
            .filter(e => !requireFavorites || favList.some(fav => fav.folder === e.folder.id) || (e.folder.weatherTrigger && e.folder.weatherTrigger !== 'none'))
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

    pickBadgeEta(scene, itemsWithEtas = [], stealthMode = false, options = {}) {
        const annotatedItems = itemsWithEtas.map(item => {
            const walk = item.walkMinutes != null ? Number(item.walkMinutes) : this.getWalkMinutes(item.fav, scene);
            const catchable = this.annotateWalkStatus(item.etas || [], walk).filter(e => e.catchable);
            return { ...item, walkMinutes: walk, catchableEtas: catchable };
        });

        let chosen = null;
        let chosenEta = null;

        if (scene?.badgeFavId && (!scene.badgeMode || scene.badgeMode === 'specific')) {
            const specific = annotatedItems.find(x => x.fav?.id === scene.badgeFavId && x.catchableEtas.length);
            if (specific) {
                chosen = specific;
                chosenEta = specific.catchableEtas[0];
            }
        } else if (scene?.badgeMode === 'first') {
            const first = annotatedItems.find(x => x.catchableEtas.length);
            if (first) {
                chosen = first;
                chosenEta = first.catchableEtas[0];
            }
        }

        if (!chosenEta) {
            let pool = annotatedItems;
            if (scene?.badgeMode === 'race' && Array.isArray(options.raceFavIds) && options.raceFavIds.length) {
                const idSet = new Set(options.raceFavIds);
                const racePool = annotatedItems.filter(x => idSet.has(x.fav?.id));
                if (racePool.length) pool = racePool;
            }
            let bestMins = Infinity;
            for (const item of pool) {
                const eta = item.catchableEtas[0];
                if (eta && Number.isFinite(eta.minutes) && eta.minutes < bestMins) {
                    bestMins = eta.minutes;
                    chosen = item;
                    chosenEta = eta;
                }
            }
        }

        if (!chosenEta || !Number.isFinite(chosenEta.minutes)) {
            return { text: '', color: '#475569', item: null, minutes: null, leaveInMinutes: null };
        }

        const minutes = chosenEta.minutes;
        const leaveIn = chosenEta.leaveInMinutes;
        const hasSilentDot = Boolean(options.silentAlertDot);
        let baseText = '';
        if (options.showLeaveCountdown && Number.isFinite(leaveIn) && leaveIn >= 0 && leaveIn <= 1 && !stealthMode) {
            baseText = 'GO';
        } else {
            baseText = minutes <= 0 ? '0m' : minutes <= 99 ? `${minutes}m` : '99+';
        }
        const text = hasSilentDot && baseText.length < 4 ? `${baseText}·` : baseText;
        const color = stealthMode
            ? '#475569'
            : (chosenEta.leaveStatus === 'leave_now' ? '#E11D48' : minutes <= 5 ? '#D97706' : '#0A66FF');
        return { text, color, item: chosen, minutes, leaveInMinutes: leaveIn, leaveStatus: chosenEta.leaveStatus };
    },

    formatHoverTooltip({ scene, matchedTriggers = [], items = [], stealthMode = false, lang = 'zh-HK', updatedTimeStr = '', weather = null, stealthTitle = '', stealthSkin = 'notes', badgeItem = null }) {
        const isZh = lang === 'zh-HK';
        const sceneName = scene?.name || (isZh ? '全部最愛' : 'All Favorites');
        const reasonLabels = {
            weather: isZh ? '天氣' : 'Weather',
            network: isZh ? '網絡' : 'Network',
            location: isZh ? '位置' : 'Location',
            time: isZh ? '時段' : 'Schedule',
            manual: isZh ? '手動' : 'Manual'
        };
        const reasonStr = matchedTriggers.map(t => reasonLabels[t]).filter(Boolean).join(' · ');
        const weatherStr = weather
            ? (stealthMode ? (isZh ? weather.stealthTextTc : weather.stealthTextEn) : (isZh ? weather.badgeTextTc : weather.badgeTextEn))
            : '';

        const badgeFavId = badgeItem?.fav?.id || null;
        const badgeRoute = badgeItem?.fav?.route || '';
        const badgeMin = Number.isFinite(badgeItem?.catchableEtas?.[0]?.minutes)
            ? (badgeItem.catchableEtas[0].minutes <= 0 ? (isZh ? '即將到站' : 'Now') : `${badgeItem.catchableEtas[0].minutes}m`)
            : '';
        const badgeTag = badgeRoute ? ` · [${badgeRoute}${badgeMin ? ` ${badgeMin}` : ''}]` : '';

        const lines = [];
        if (stealthMode) {
            const defaultHead = stealthSkin === 'excel' ? 'Q4_Summary.xlsx' : stealthSkin === 'teams' ? 'Project Sync' : 'ETA';
            const head = stealthTitle || defaultHead;
            lines.push(`${head}${badgeTag} · ${sceneName}${weatherStr ? ` ${weatherStr}` : ''}${updatedTimeStr ? ` (${updatedTimeStr})` : ''}`);
        } else {
            lines.push(`EasyETA${badgeTag} · ${sceneName}${reasonStr ? ` (${reasonStr})` : ''}${weatherStr ? ` ${weatherStr}` : ''}${updatedTimeStr ? ` · ${updatedTimeStr}` : ''}`);
        }

        const maxRows = 5;
        items.slice(0, maxRows).forEach((entry) => {
            const { fav, etas } = entry;
            const walk = entry.walkMinutes != null ? Number(entry.walkMinutes) : this.getWalkMinutes(fav, scene);
            const annotated = this.annotateWalkStatus(etas || [], walk);
            const label = fav.nickname || (isZh ? (fav.stopNameTc || fav.stopName || '') : (fav.stopName || fav.stopNameTc || ''));
            const pinMark = badgeFavId && fav.id === badgeFavId ? (stealthMode ? '▸ ' : '★ ') : '';
            if (!annotated.length) {
                lines.push(`${pinMark}${fav.route} ${label}: ${isZh ? '暫無班次' : 'No data'}`);
                return;
            }
            const minsText = annotated.slice(0, 3).map(e => {
                let s = e.minutes <= 0 ? (isZh ? '即將到站' : 'Now') : `${e.minutes}${isZh ? '分' : 'm'}`;
                if (!e.catchable) s = isZh ? `${s}(趕唔切)` : `${s}(miss)`;
                else if (walk > 0 && e.leaveStatus === 'leave_now') s = isZh ? `${s}(出發)` : `${s}(go)`;
                if (e.isLast) s += isZh ? '[尾]' : '[L]';
                return s;
            }).join(', ');
            const driftTxt = entry.driftMinutes >= 3 ? (isZh ? ` [延誤+${entry.driftMinutes}m]` : ` [+${entry.driftMinutes}m]`) : '';
            lines.push(`${pinMark}${fav.route} ${label}: ${minsText}${driftTxt}`);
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
