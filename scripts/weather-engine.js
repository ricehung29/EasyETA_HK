// EasyETA_HK Hong Kong Observatory (HKO) Weather Engine
// Fetches free official HKO Open Data (warnsum + rhrread) with zero API key.

const WeatherEngine = {
    WARNSUM_URL: 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=warnsum&lang=tc',
    RHRREAD_URL: 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc',
    CACHE_TTL_MS: 5 * 60 * 1000,

    parseWarnings(warnsum = {}, rhrread = {}) {
        const rainObj = warnsum?.WRAIN || null;
        const rainCode = String(rainObj?.code || '').toUpperCase();
        let rainLevel = 0; // 0 none, 1 amber, 2 red, 3 black
        if (rainCode === 'WRAINA') rainLevel = 1;
        else if (rainCode === 'WRAINR') rainLevel = 2;
        else if (rainCode === 'WRAINB') rainLevel = 3;

        const tcObj = warnsum?.WTCSGNL || null;
        const tcCode = String(tcObj?.code || '').toUpperCase();
        let typhoonLevel = 0; // 0, 1, 3, 8, 9, 10
        if (tcCode === 'TC1') typhoonLevel = 1;
        else if (tcCode === 'TC3') typhoonLevel = 3;
        else if (tcCode.startsWith('TC8')) typhoonLevel = 8;
        else if (tcCode === 'TC9') typhoonLevel = 9;
        else if (tcCode === 'TC10') typhoonLevel = 10;

        const hasThunderstorm = Boolean(warnsum?.WTS?.code);

        // Extract maximum district rainfall (mm/hr) from rhrread
        const rainfallRows = Array.isArray(rhrread?.rainfall?.data) ? rhrread.rainfall.data : [];
        let maxRainfallMm = 0;
        for (const r of rainfallRows) {
            const val = Number(r?.max);
            if (Number.isFinite(val) && val > maxRainfallMm) maxRainfallMm = val;
        }
        const isRaining = rainLevel > 0 || maxRainfallMm >= 1;

        const warnings = [];
        if (typhoonLevel >= 8) warnings.push({ type: 'typhoon', level: typhoonLevel, tc: `${typhoonLevel}號風球`, en: `Signal No. ${typhoonLevel}` });
        else if (typhoonLevel === 3) warnings.push({ type: 'typhoon', level: 3, tc: '3號風球', en: 'Signal No. 3' });
        else if (typhoonLevel === 1) warnings.push({ type: 'typhoon', level: 1, tc: '1號風球', en: 'Signal No. 1' });

        if (rainLevel === 3) warnings.push({ type: 'rain', level: 3, tc: '黑雨警告', en: 'Black Rain' });
        else if (rainLevel === 2) warnings.push({ type: 'rain', level: 2, tc: '紅雨警告', en: 'Red Rain' });
        else if (rainLevel === 1) warnings.push({ type: 'rain', level: 1, tc: '黃雨警告', en: 'Amber Rain' });

        if (hasThunderstorm) warnings.push({ type: 'thunder', level: 1, tc: '雷暴警告', en: 'Thunderstorm' });

        let badgeTextTc = '';
        let badgeTextEn = '';
        let stealthTextTc = '';
        let stealthTextEn = '';

        if (typhoonLevel >= 3) {
            badgeTextTc = `🌀 ${typhoonLevel}號風球`;
            badgeTextEn = `🌀 T${typhoonLevel}`;
            stealthTextTc = `[T${typhoonLevel}]`;
            stealthTextEn = `[T${typhoonLevel}]`;
        } else if (rainLevel >= 2) {
            badgeTextTc = rainLevel === 3 ? '🌧 黑雨' : '🌧 紅雨';
            badgeTextEn = rainLevel === 3 ? '🌧 Black Rain' : '🌧 Red Rain';
            stealthTextTc = rainLevel === 3 ? '[黑雨]' : '[紅雨]';
            stealthTextEn = rainLevel === 3 ? '[BRain]' : '[RRain]';
        } else if (rainLevel === 1) {
            badgeTextTc = '☔ 黃雨 · 帶遮';
            badgeTextEn = '☔ Amber · Umbrella';
            stealthTextTc = '[黃雨]';
            stealthTextEn = '[Rain]';
        } else if (typhoonLevel === 1) {
            badgeTextTc = '🌀 1號風球';
            badgeTextEn = '🌀 T1';
            stealthTextTc = '[T1]';
            stealthTextEn = '[T1]';
        } else if (maxRainfallMm >= 1) {
            badgeTextTc = '☔ 有雨 · 帶遮';
            badgeTextEn = '☔ Rain · Umbrella';
            stealthTextTc = '[雨]';
            stealthTextEn = '[Rain]';
        } else if (hasThunderstorm) {
            badgeTextTc = '⚡ 雷暴警告';
            badgeTextEn = '⚡ Thunderstorm';
            stealthTextTc = '[雷]';
            stealthTextEn = '[TS]';
        }

        const isSevere = rainLevel >= 2 || typhoonLevel >= 3;
        return {
            updatedAt: Date.now(),
            rainLevel,
            typhoonLevel,
            hasThunderstorm,
            maxRainfallMm,
            isRaining,
            isSevere,
            warnings,
            badgeTextTc,
            badgeTextEn,
            stealthTextTc,
            stealthTextEn,
            summaryTc: badgeTextTc || '無特別天氣警告',
            summaryEn: badgeTextEn || 'No active warning'
        };
    },

    matchesWeatherTrigger(trigger, weatherCtx) {
        if (!trigger || trigger === 'none' || !weatherCtx) return false;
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

    isSevereTrigger(trigger) {
        return ['red_black_rain', 't3_plus', 't8_plus', 'red_black_rain_or_t3'].includes(trigger);
    },

    async fetchWeather(fetchFn = fetch) {
        const fetchJson = async (url) => {
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
            try {
                const res = await fetchFn(url, controller ? { signal: controller.signal } : undefined);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return await res.json();
            } finally {
                if (timer) clearTimeout(timer);
            }
        };

        const [warnRes, rhrRes] = await Promise.allSettled([
            fetchJson(this.WARNSUM_URL),
            fetchJson(this.RHRREAD_URL)
        ]);

        const warnsum = warnRes.status === 'fulfilled' ? (warnRes.value || {}) : {};
        const rhrread = rhrRes.status === 'fulfilled' ? (rhrRes.value || {}) : {};
        if (warnRes.status === 'rejected' && rhrRes.status === 'rejected') {
            throw new Error('HKO weather fetch failed');
        }
        return this.parseWarnings(warnsum, rhrread);
    }
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = WeatherEngine;
}
if (typeof window !== 'undefined') {
    window.WeatherEngine = WeatherEngine;
} else if (typeof globalThis !== 'undefined') {
    globalThis.WeatherEngine = WeatherEngine;
}
