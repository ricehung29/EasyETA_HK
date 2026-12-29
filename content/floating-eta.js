// EasyETA_HK Webpage Corner Micro Floating ETA Bar
// Shadow DOM frosted pill that discreetly shows active scene ETAs on webpages.

(() => {
    if (window.__easyEtaFloatingLoaded) {
        if (window.__easyEtaForceShow && typeof window.__easyEtaShowNow === 'function') {
            window.__easyEtaForceShow = false;
            window.__easyEtaShowNow();
        }
        return;
    }
    window.__easyEtaFloatingLoaded = true;

    const HOST_ID = 'easyeta-floating-host';
    const SNOOZE_KEY = 'easyeta_snooze_until';
    let currentSettings = null;
    let currentSnapshot = null;
    let host = null;
    let shadow = null;
    let expanded = false;
    let refreshTimer = null;
    let forceShown = Boolean(window.__easyEtaForceShow);
    window.__easyEtaForceShow = false;

    function isSnoozed() {
        try {
            const until = Number(sessionStorage.getItem(SNOOZE_KEY) || 0);
            return until > Date.now();
        } catch (_) {
            return false;
        }
    }

    function clearSnooze() {
        try { sessionStorage.removeItem(SNOOZE_KEY); } catch (_) {}
    }

    function snoozeTab() {
        forceShown = false;
        try {
            sessionStorage.setItem(SNOOZE_KEY, String(Date.now() + 60 * 60 * 1000));
        } catch (_) {}
        removeHost();
    }

    function shouldDisplay(settings, snapshot) {
        if (forceShown) {
            return Boolean(snapshot && Array.isArray(snapshot.items) && snapshot.items.length > 0);
        }
        if (isSnoozed()) return false;
        const mode = settings?.floatingWidget?.mode || 'off';
        if (mode === 'off') return false;
        if (!snapshot || !Array.isArray(snapshot.items) || snapshot.items.length === 0) return false;
        if (mode === 'always') return true;
        if (mode === 'active_scene') {
            return Boolean(snapshot.sceneName && snapshot.sceneId && snapshot.sceneId !== 'all');
        }
        if (mode === 'approaching') {
            const threshold = Number(settings?.floatingWidget?.thresholdMinutes) || 8;
            return snapshot.items.some(item => {
                const m = item?.etas?.[0]?.minutes;
                return Number.isFinite(m) && m <= threshold;
            });
        }
        return false;
    }

    function escapeHtml(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function fmtMin(m, isZh) {
        if (!Number.isFinite(m)) return '–';
        if (m <= 0) return isZh ? '到站' : '0m';
        return `${m}m`;
    }

    function ensureHost() {
        if (host && host.isConnected) return;
        host = document.createElement('div');
        host.id = HOST_ID;
        host.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:2147483646;pointer-events:auto;';
        shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `
            <style>
                :host {
                    all: initial;
                    font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang HK", "Noto Sans CJK HK", "Noto Sans TC", sans-serif;
                    color: #0F172A;
                }
                .wrap {
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    align-items: flex-end;
                    gap: 8px;
                }
                .eta-drawer {
                    display: none;
                    min-width: 224px;
                    max-width: 276px;
                    padding: 11px 13px;
                    border-radius: 18px;
                    background: rgba(255, 255, 255, 0.92);
                    border: 1px solid rgba(15, 23, 42, 0.10);
                    backdrop-filter: blur(16px);
                    -webkit-backdrop-filter: blur(16px);
                    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16);
                    font-size: 12px;
                }
                .wrap:hover .eta-drawer,
                .wrap.expanded .eta-drawer {
                    display: block;
                    animation: fadeUp 0.15s ease-out;
                }
                @keyframes fadeUp {
                    from { opacity: 0; transform: translateY(4px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .drawer-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                    margin-bottom: 8px;
                    padding-bottom: 7px;
                    border-bottom: 1px solid rgba(15, 23, 42, 0.08);
                }
                .drawer-title {
                    font-weight: 700;
                    font-size: 12px;
                    color: #0F172A;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .drawer-meta {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    flex-shrink: 0;
                }
                .updated {
                    font-size: 10.5px;
                    color: #64748B;
                    font-variant-numeric: tabular-nums;
                }
                .open-btn {
                    border: none;
                    background: rgba(10, 102, 255, 0.10);
                    color: #0A66FF;
                    font-size: 10.5px;
                    font-weight: 600;
                    padding: 3px 8px;
                    border-radius: 9999px;
                    cursor: pointer;
                    font-family: inherit;
                }
                .open-btn:hover { background: rgba(10, 102, 255, 0.18); }
                .row {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    padding: 5px 0;
                    cursor: pointer;
                }
                .row + .row { border-top: 1px solid rgba(15, 23, 42, 0.05); }
                .badge {
                    min-width: 40px;
                    text-align: center;
                    padding: 2px 7px;
                    border-radius: 8px;
                    font-size: 11px;
                    font-weight: 700;
                    color: #fff;
                    background: #FF4747;
                    font-variant-numeric: tabular-nums;
                    flex-shrink: 0;
                }
                .badge.ctb { background: #E5B800; color: #18181B; }
                .badge.gmb { background: #17A64B; }
                .badge.nlb { background: #00897B; }
                .badge.mtr { background: #8B1D3B; }
                .badge.lrt { background: #D97706; }
                .label {
                    flex: 1;
                    min-width: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    color: #334155;
                    font-weight: 500;
                }
                .meta-tag {
                    display: inline-block;
                    font-size: 9.5px;
                    font-weight: 700;
                    padding: 1px 5px;
                    border-radius: 6px;
                    margin-left: 4px;
                    background: rgba(225, 29, 72, 0.12);
                    color: #E11D48;
                    vertical-align: middle;
                }
                .meta-tag.delay { background: rgba(217, 119, 6, 0.15); color: #B45309; }
                .meta-tag.walk { background: rgba(16, 185, 129, 0.14); color: #047857; }
                .weather-tag {
                    font-size: 10.5px;
                    font-weight: 600;
                    color: #0369A1;
                    padding: 1px 6px;
                    border-radius: 9999px;
                    background: rgba(14, 165, 233, 0.12);
                }
                .chips {
                    display: flex;
                    gap: 4px;
                    flex-shrink: 0;
                }
                .chip {
                    padding: 2px 6px;
                    border-radius: 8px;
                    background: #EEF2F7;
                    color: #0F172A;
                    font-size: 10.5px;
                    font-weight: 700;
                    font-variant-numeric: tabular-nums;
                }
                .chip.soon { background: rgba(245, 158, 11, 0.16); color: #B45309; }
                .chip.now { background: rgba(225, 29, 72, 0.14); color: #E11D48; }
                .chip.miss { opacity: 0.42; text-decoration: line-through; }
                .eta-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 7px;
                    padding: 6px 12px;
                    border-radius: 9999px;
                    background: rgba(255, 255, 255, 0.88);
                    border: 1px solid rgba(15, 23, 42, 0.10);
                    backdrop-filter: blur(14px);
                    -webkit-backdrop-filter: blur(14px);
                    box-shadow: 0 6px 20px rgba(15, 23, 42, 0.14);
                    font-size: 12px;
                    font-weight: 600;
                    color: #0F172A;
                    cursor: pointer;
                    user-select: none;
                    transition: opacity 0.15s ease, transform 0.15s ease;
                    font-variant-numeric: tabular-nums;
                }
                .eta-pill:hover { transform: translateY(-1px); }
                .dot {
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                    background: #0A66FF;
                    flex-shrink: 0;
                }
                .sep { color: #94A3B8; font-weight: 400; }
                .close-btn {
                    width: 16px;
                    height: 16px;
                    border: none;
                    border-radius: 50%;
                    background: transparent;
                    color: #94A3B8;
                    font-size: 13px;
                    line-height: 1;
                    display: grid;
                    place-items: center;
                    cursor: pointer;
                    padding: 0;
                }
                .close-btn:hover { background: rgba(15, 23, 42, 0.08); color: #0F172A; }

                /* Stealth monochrome mode */
                .wrap.stealth .eta-pill {
                    opacity: 0.72;
                    background: rgba(244, 246, 250, 0.85);
                    border-color: rgba(15, 23, 42, 0.08);
                    color: #475569;
                    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
                    font-weight: 500;
                    font-size: 11.5px;
                    padding: 4px 10px;
                }
                .wrap.stealth:hover .eta-pill { opacity: 1; }
                .wrap.stealth .dot { display: none; }
                .wrap.stealth .badge,
                .wrap.stealth .weather-tag,
                .wrap.stealth .meta-tag,
                .wrap.stealth .meta-tag.delay,
                .wrap.stealth .meta-tag.walk {
                    background: #E2E8F0;
                    color: #334155;
                    font-weight: 600;
                }
                .wrap.stealth .chip,
                .wrap.stealth .chip.soon,
                .wrap.stealth .chip.now {
                    background: #F1F5F9;
                    color: #334155;
                }
                .wrap.stealth .open-btn {
                    background: #F1F5F9;
                    color: #475569;
                }
                @media (prefers-color-scheme: dark) {
                    .eta-pill, .eta-drawer {
                        background: rgba(20, 25, 35, 0.90);
                        border-color: rgba(255, 255, 255, 0.12);
                        color: #F1F5F9;
                    }
                    .drawer-head { border-bottom-color: rgba(255, 255, 255, 0.08); }
                    .drawer-title, .label { color: #E2E8F0; }
                    .row + .row { border-top-color: rgba(255, 255, 255, 0.06); }
                    .chip { background: #1C2331; color: #F1F5F9; }
                    .wrap.stealth .eta-pill {
                        background: rgba(20, 25, 35, 0.78);
                        color: #94A3B8;
                    }
                    .wrap.stealth .badge,
                    .wrap.stealth .chip,
                    .wrap.stealth .chip.soon,
                    .wrap.stealth .chip.now,
                    .wrap.stealth .open-btn,
                    .wrap.stealth .weather-tag,
                    .wrap.stealth .meta-tag {
                        background: #1C2331;
                        color: #CBD5E1;
                    }
                }
            </style>
            <div class="wrap">
                <div class="eta-drawer"></div>
                <div class="eta-pill"></div>
            </div>
        `;
        const wrap = shadow.querySelector('.wrap');
        shadow.querySelector('.eta-pill').addEventListener('click', (e) => {
            if (e.target.closest('.close-btn')) return;
            expanded = !expanded;
            wrap.classList.toggle('expanded', expanded);
        });
        document.documentElement.appendChild(host);
    }

    function removeHost() {
        if (host && host.parentNode) host.parentNode.removeChild(host);
        host = null;
        shadow = null;
        expanded = false;
    }

    function pickBestCatchableEta(item) {
        const list = item?.etas || [];
        const catchable = list.find(e => e.catchable !== false && Number.isFinite(e.minutes));
        return catchable || list[0] || null;
    }

    function render() {
        if (!shouldDisplay(currentSettings, currentSnapshot)) {
            removeHost();
            return;
        }
        ensureHost();

        const isZh = (currentSettings?.language || 'zh-HK') === 'zh-HK';
        const stealth = Boolean(currentSettings?.stealthMode || currentSnapshot?.stealthMode);
        const wrap = shadow.querySelector('.wrap');
        wrap.classList.toggle('stealth', stealth);
        wrap.classList.toggle('expanded', expanded);

        const dotColor = currentSnapshot.sceneColor || '#0A66FF';
        const sceneTitle = currentSnapshot.sceneName || (isZh ? '所有最愛' : 'All Favorites');
        const weather = currentSnapshot.weather;
        const weatherTxt = weather
            ? (stealth ? (isZh ? weather.stealthTextTc : weather.stealthTextEn) : (isZh ? weather.badgeTextTc : weather.badgeTextEn))
            : '';

        // Prefer Race Group fastest entries if configured, else top 2 items (catchable only!)
        const pillParts = [];
        if (Array.isArray(currentSnapshot.raceEntries) && currentSnapshot.raceEntries.length >= 2) {
            currentSnapshot.raceEntries.slice(0, 2).forEach(r => {
                let tag = fmtMin(r.minutes, isZh);
                if (r.walkMinutes > 0 && r.leaveStatus === 'leave_now') {
                    tag = stealth ? `[${tag}]` : `${tag} 🏃`;
                }
                pillParts.push(`${escapeHtml(r.route)}${stealth ? '·' : ' '}${escapeHtml(tag)}`);
            });
        } else {
            currentSnapshot.items.slice(0, 2).forEach(item => {
                const eta = pickBestCatchableEta(item);
                let tag = fmtMin(eta?.minutes, isZh);
                if (eta && eta.catchable !== false && item.walkMinutes > 0 && eta.leaveStatus === 'leave_now') {
                    tag = stealth ? `[${tag}]` : `${tag} 🏃`;
                }
                pillParts.push(`${escapeHtml(item.route)}${stealth ? '·' : ' '}${escapeHtml(tag)}`);
            });
        }

        const pill = shadow.querySelector('.eta-pill');
        pill.innerHTML = `
            <span class="dot" style="background:${escapeHtml(dotColor)}"></span>
            <span>${pillParts.join('<span class="sep"> · </span>')}</span>
            ${weatherTxt ? `<span class="weather-tag">${escapeHtml(weatherTxt)}</span>` : ''}
            <button class="close-btn" type="button" title="${isZh ? '暫時隱藏 1 小時 (連按兩次 Esc)' : 'Snooze 1h (double Esc)'}">&times;</button>
        `;
        pill.querySelector('.close-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            snoozeTab();
        });

        const drawer = shadow.querySelector('.eta-drawer');
        const rowsHtml = currentSnapshot.items.slice(0, 4).map(item => {
            const label = item.nickname || (isZh ? (item.stopNameTc || item.stopName || '') : (item.stopName || item.stopNameTc || ''));
            const best = pickBestCatchableEta(item);
            let metaHtml = '';
            if (best?.isLast) {
                metaHtml += `<span class="meta-tag">${isZh ? (stealth ? '末' : '尾班') : 'Last'}</span>`;
            }
            if (item.driftMinutes >= 3) {
                metaHtml += `<span class="meta-tag delay">${isZh ? `+${item.driftMinutes}m` : `+${item.driftMinutes}m`}</span>`;
            }
            if (item.walkMinutes > 0 && best && best.catchable !== false && Number.isFinite(best.leaveInMinutes)) {
                const walkLabel = best.leaveStatus === 'leave_now'
                    ? (isZh ? (stealth ? '出發' : '出發!') : 'Go!')
                    : (isZh ? `${best.leaveInMinutes}m後行` : `L${best.leaveInMinutes}m`);
                metaHtml += `<span class="meta-tag walk">${escapeHtml(walkLabel)}</span>`;
            }
            const chips = (item.etas && item.etas.length)
                ? item.etas.slice(0, 2).map(e => {
                    const cls = e.catchable === false ? 'miss' : e.minutes <= 0 ? 'now' : e.minutes <= 5 ? 'soon' : '';
                    return `<span class="chip ${cls}">${escapeHtml(fmtMin(e.minutes, isZh))}</span>`;
                }).join('')
                : `<span class="chip">–</span>`;
            return `
                <div class="row">
                    <span class="badge ${escapeHtml(item.provider || 'kmb')}">${escapeHtml(item.route)}</span>
                    <span class="label">${escapeHtml(label)}${metaHtml}</span>
                    <span class="chips">${chips}</span>
                </div>`;
        }).join('');

        const headTitle = stealth ? (currentSettings?.stealthTitle || (isZh ? '筆記' : 'Notes')) : `⚡ ${sceneTitle}`;
        drawer.innerHTML = `
            <div class="drawer-head">
                <span class="drawer-title">${escapeHtml(headTitle)}</span>
                <span class="drawer-meta">
                    <span class="updated">${escapeHtml(currentSnapshot.updatedTimeStr || '')}</span>
                    <button class="open-btn" type="button">${isZh ? '開啟' : 'Open'}</button>
                </span>
            </div>
            ${rowsHtml}
        `;
        drawer.querySelector('.open-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            chrome.runtime.sendMessage({ action: 'openPopupOrTab' }).catch(() => {});
        });
        drawer.querySelectorAll('.row').forEach(r => {
            r.addEventListener('click', () => {
                chrome.runtime.sendMessage({ action: 'openPopupOrTab' }).catch(() => {});
            });
        });
    }

    // Boss-Key Esc handler: single Esc collapses drawer; double Esc within 650ms snoozes pill for 1h
    let lastEscAt = 0;
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !host) return;
        const now = Date.now();
        if (expanded) {
            expanded = false;
            shadow?.querySelector('.wrap')?.classList.remove('expanded');
            lastEscAt = now;
            return;
        }
        if (now - lastEscAt < 650) {
            snoozeTab();
            lastEscAt = 0;
        } else {
            lastEscAt = now;
        }
    });

    async function requestSnapshotIfVisible() {
        if (document.visibilityState !== 'visible') return;
        const mode = currentSettings?.floatingWidget?.mode || 'off';
        if (!forceShown && (mode === 'off' || isSnoozed())) return;
        try {
            const res = await chrome.runtime.sendMessage({ action: 'getSceneSnapshot' });
            if (res?.success && res.snapshot) {
                currentSnapshot = res.snapshot;
                render();
            }
        } catch (_) {}
    }

    async function loadInitial() {
        try {
            const [local, sync] = await Promise.all([
                chrome.storage.local.get(['settings', 'sceneSnapshot']),
                chrome.storage.sync.get(['language', 'stealthMode'])
            ]);
            currentSettings = { ...(local.settings || {}) };
            if (sync.language !== undefined) currentSettings.language = sync.language;
            if (sync.stealthMode !== undefined) currentSettings.stealthMode = sync.stealthMode;
            currentSnapshot = local.sceneSnapshot || null;
            render();
            if ((forceShown || (currentSettings?.floatingWidget?.mode || 'off') !== 'off') && !currentSnapshot) {
                await requestSnapshotIfVisible();
            }
        } catch (_) {}
    }

    window.__easyEtaShowNow = () => {
        clearSnooze();
        forceShown = true;
        render();
        if (!currentSnapshot) {
            requestSnapshotIfVisible();
        }
    };

    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local') {
            if (changes.settings) currentSettings = { ...(currentSettings || {}), ...(changes.settings.newValue || {}) };
            if (changes.sceneSnapshot) currentSnapshot = changes.sceneSnapshot.newValue || null;
            render();
        }
        if (area === 'sync') {
            if (!currentSettings) currentSettings = {};
            if (changes.language) currentSettings.language = changes.language.newValue;
            if (changes.stealthMode) currentSettings.stealthMode = changes.stealthMode.newValue;
            render();
        }
    });

    refreshTimer = setInterval(requestSnapshotIfVisible, 30000);
    window.addEventListener('unload', () => clearInterval(refreshTimer), { once: true });
    loadInitial();
})();
