// EasyETA popup — home / search / route details / settings.

const PROVIDERS = { kmb: 'KMB', ctb: 'CTB', gmb: 'GMB', nlb: 'NLB', mtr: 'MTR', lrt: 'LRT' };
const GMB_REGIONS = {
    en: { HKI: 'HKI', KLN: 'KLN', NT: 'NT' },
    'zh-HK': { HKI: '港島', KLN: '九龍', NT: '新界' }
};
const REFRESH_MS = 30000;
const SEARCH_PAGE_SIZE = 15;

const $ = (id) => document.getElementById(id);

class App {
    constructor() {
        this.favorites = [];
        this.folders = [];
        this.raceGroups = [];
        this.weatherCache = null;
        this.etaDriftMap = {};
        this.stealthMemo = '';
        this.silentAlert = null;
        this.settings = {};
        this.detectedContext = {};
        this.sceneOverride = { mode: 'auto' };
        this.resolvedScene = null;
        this.stealthMode = false;
        this.view = 'view-home';
        this.searchMode = 'route';
        this.searchTimer = null;
        this.searchRaf = null;
        this.memoSaveTimer = null;
        this.favEtaCache = new Map();
        this.refreshTimer = null;
        this.homeRefreshTimer = null;
        this.variant = null;
        this.stops = [];
        this.etaMap = new Map();
        this.expanded = new Set();
        this.favTab = 'all';
        this.recentExpanded = false;
        this.searchSeq = 0;
        this.homeSeq = 0;
        this.detailsSeq = 0;
        this.detailsAbort = null;
    }

    async init() {
        this.detectFluidMode();
        this.applyTheme();
        this.bindNav();
        this.bindSearch();
        this.bindHeader();
        this.bindStealthMemo();
        this.bindStealthSkins();
        await I18n.init();
        await this.loadData();
        this.resolveActiveScene(true);
        this.applyStealthMode(this.effectiveStealth());
        this.bindStaticI18n();
        this.renderSettings();

        if (location.hash === '#search') {
            this.navigate('view-search');
        } else if (this.view === 'view-home') {
            $('refresh-btn').classList.remove('hidden');
            await this.renderHome();
            this.startHomeRefresh();
        }

        // Pre-warm static route indices and refresh context probes after first paint.
        setTimeout(() => API.prewarm(), 30);
        setTimeout(() => this.probeContextInBackground(), 120);
    }

    detectFluidMode() {
        try {
            const popups = chrome.extension?.getViews?.({ type: 'popup' }) || [];
            if (!popups.includes(window)) {
                document.documentElement.classList.add('fluid-mode');
            }
        } catch (_) {
            document.documentElement.classList.add('fluid-mode');
        }
    }

    // ---------- data ----------

    async loadData() {
        const [favorites, folders, settings, detectedContext, sceneOverride, raceGroups, weatherCache, etaDriftMap, stealthMemo, silentAlert] = await Promise.all([
            Storage.getFavorites(),
            Storage.getFolders(),
            Storage.getSettings(),
            Storage.getDetectedContext(),
            Storage.getSceneOverride(),
            Storage.getRaceGroups(),
            Storage.getWeatherCache(),
            Storage.getEtaDriftMap(),
            Storage.getStealthMemo(),
            Storage.getSilentAlert()
        ]);
        this.favorites = favorites || [];
        this.folders = folders || [];
        this.settings = settings || Storage.getDefaultSettings();
        this.detectedContext = detectedContext || {};
        this.sceneOverride = sceneOverride || { mode: 'auto' };
        this.raceGroups = raceGroups || [];
        this.weatherCache = weatherCache || null;
        this.etaDriftMap = etaDriftMap || {};
        this.stealthMemo = stealthMemo || '';
        this.silentAlert = silentAlert || null;
        this.stealthMode = Boolean(this.settings.stealthMode);
        const memoEl = $('stealth-memo-input');
        if (memoEl && memoEl.value !== this.stealthMemo) memoEl.value = this.stealthMemo;
    }

    bindStealthMemo() {
        const memoEl = $('stealth-memo-input');
        if (!memoEl) return;
        memoEl.addEventListener('input', () => {
            this.stealthMemo = memoEl.value;
            clearTimeout(this.memoSaveTimer);
            this.memoSaveTimer = setTimeout(() => {
                Storage.saveStealthMemo(this.stealthMemo);
            }, 220);
        });
    }

    bindStealthSkins() {
        const strip = $('stealth-skin-strip');
        if (!strip) return;
        strip.querySelectorAll('.skin-pill').forEach(btn => {
            btn.addEventListener('click', async () => {
                const skin = btn.dataset.skin || 'notes';
                this.settings = { ...this.settings, stealthSkin: skin };
                await Storage.saveSettings(this.settings);
                this.applyStealthMode(this.effectiveStealth());
                const sel = $('set-stealth-skin');
                if (sel) sel.value = skin;
                chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
            });
        });
    }

    effectiveStealth() {
        return Boolean(this.stealthMode || this.resolvedScene?.scene?.autoStealth);
    }

    _activeStealthSkin() {
        const raw = this.settings?.stealthSkin || 'notes';
        return (raw === 'excel' || raw === 'teams' || raw === 'notes') ? raw : 'notes';
    }

    resolveActiveScene(applyTab = false) {
        const ctxWithWeather = { ...this.detectedContext, weather: this.weatherCache };
        this.resolvedScene = SceneEngine.resolveScene(
            this.folders,
            this.favorites,
            ctxWithWeather,
            this.sceneOverride,
            { requireFavorites: true }
        );
        if (applyTab) {
            this.favTab = this.resolvedScene.folderId || 'all';
        }
        return this.resolvedScene;
    }

    getActiveFolders() {
        const evals = this.resolvedScene?.evaluations
            || this.folders.map(f => SceneEngine.evaluateFolder(f, this.detectedContext));
        return evals
            .filter(e => e.active)
            .sort((a, b) => (b.score - a.score) || ((a.folder.priority || 999) - (b.folder.priority || 999)))
            .map(e => e.folder);
    }

    probeContextInBackground() {
        const needsNet = this.folders.some(f => f?.networkRules?.enabled);
        if (needsNet && (!this.detectedContext?.network || Date.now() - (this.detectedContext.network.updatedAt || 0) > 5 * 60 * 1000)) {
            chrome.runtime.sendMessage({ action: 'detectNetwork' }).then(res => {
                if (res?.success && res.network) {
                    const prevId = this.resolvedScene?.folderId;
                    this.detectedContext = { ...this.detectedContext, network: res.network };
                    this.resolveActiveScene(false);
                    if (!this.resolvedScene.isManual && this.resolvedScene.folderId !== prevId) {
                        this.favTab = this.resolvedScene.folderId;
                        this.applyStealthMode(this.effectiveStealth());
                        if (this.view === 'view-home') this.renderHome();
                    } else if (this.view === 'view-home') {
                        this.renderSceneBar();
                    }
                }
            }).catch(() => {});
        }

        const needsLoc = this.folders.some(f => f?.locationRule?.enabled);
        const loc = this.detectedContext?.location;
        const locFresh = loc && (loc.pinned || (Date.now() - (loc.updatedAt || 0) < 5 * 60 * 1000));
        if (needsLoc && !locFresh && navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(async (pos) => {
                const location = {
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: pos.coords.accuracy,
                    updatedAt: Date.now()
                };
                await Storage.saveDetectedContext({ location });
                const prevId = this.resolvedScene?.folderId;
                this.detectedContext = { ...this.detectedContext, location };
                this.resolveActiveScene(false);
                if (!this.resolvedScene.isManual && this.resolvedScene.folderId !== prevId) {
                    this.favTab = this.resolvedScene.folderId;
                    this.applyStealthMode(this.effectiveStealth());
                    if (this.view === 'view-home') this.renderHome();
                } else if (this.view === 'view-home') {
                    this.renderSceneBar();
                }
            }, () => {}, { timeout: 4000, maximumAge: 180000 });
        }
    }

    variantOfFav(fav) {
        return {
            _provider: fav.provider, route: fav.route, dir: fav.dir,
            service_type: fav.service_type,
            ...(fav.service_types ? { service_types: fav.service_types } : {}),
            route_id: fav.route_id, region: fav.region,
            orig_tc: fav.orig_tc, orig_en: fav.orig_en, dest_tc: fav.dest_tc, dest_en: fav.dest_en
        };
    }

    // ---------- chrome ----------

    applyTheme() {
        chrome.storage.sync.get('theme', ({ theme } = {}) => {
            document.body.classList.toggle('dark-mode', theme === 'dark');
        });
    }

    bindNav() {
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', () => this.navigate(item.dataset.target));
        });
        document.querySelectorAll('[data-section]').forEach(t => {
            t.addEventListener('click', () => {
                this.recentExpanded = !this.recentExpanded;
                t.classList.toggle('expanded', this.recentExpanded);
                this.renderRecent();
            });
        });
    }

    _stealthHeaderTitle() {
        const custom = String(this.settings?.stealthTitle || '').trim();
        if (custom) return custom;
        const skin = this._activeStealthSkin();
        if (skin === 'excel') return 'Q4_Transit_Budget.xlsx';
        if (skin === 'teams') return 'Project Sync';
        return I18n.t('header.stealth_title');
    }

    applyStealthMode(on) {
        const active = Boolean(on);
        const skin = this._activeStealthSkin();
        document.body.classList.toggle('stealth-mode', active);
        document.body.classList.remove('stealth-excel', 'stealth-teams', 'stealth-notes');
        if (active) document.body.classList.add(`stealth-${skin}`);

        const btn = $('stealth-btn');
        if (btn) {
            btn.classList.toggle('active', active);
            btn.title = I18n.t('stealth.tooltip');
        }
        const iconUse = $('stealth-icon-use');
        if (iconUse) {
            iconUse.setAttribute('href', `../icons/sprite.svg#icon-${active ? 'eye' : 'eye-off'}`);
        }
        if (this.view !== 'view-details') {
            $('header-title').textContent = active ? this._stealthHeaderTitle() : 'EasyETA';
        }
        const strip = $('stealth-skin-strip');
        if (strip) {
            strip.classList.toggle('hidden', !active);
            strip.querySelectorAll('.skin-pill').forEach(p => {
                p.classList.toggle('active', p.dataset.skin === skin);
            });
        }
        const isExcel = active && skin === 'excel';
        const isTeams = active && skin === 'teams';
        $('excel-formula-bar')?.classList.toggle('hidden', !isExcel);
        $('excel-col-headers')?.classList.toggle('hidden', !isExcel);
        $('excel-sheet-tabs')?.classList.toggle('hidden', !isExcel);

        const memoBar = $('stealth-memo-bar');
        const memoInput = $('stealth-memo-input');
        if (memoBar) memoBar.classList.toggle('hidden', !active || isExcel);
        if (memoInput) {
            memoInput.placeholder = isTeams ? I18n.t('stealth.memo_teams_ph') : I18n.t('stealth.memo_ph');
        }
        const toggle = $('set-stealth');
        if (toggle) toggle.checked = Boolean(this.stealthMode);
        this.renderSilentAlertBar();
        if (this.view === 'view-home') {
            this.renderSceneBar();
            this.renderBadgeBar();
        }
    }

    renderSilentAlertBar() {
        const bar = $('silent-alert-bar');
        if (!bar) return;
        const alert = this.silentAlert;
        const active = Boolean(alert?.at && (Date.now() - alert.at < 10 * 60 * 1000));
        if (!active) {
            bar.classList.add('hidden');
            return;
        }
        bar.classList.remove('hidden');
        const txt = alert.title || I18n.t('stealth.silent_alert');
        bar.innerHTML = `<span>${escapeHtml(I18n.t('stealth.silent_alert'))} · ${escapeHtml(txt)}</span><button type="button" id="dismiss-silent-alert">${escapeHtml(I18n.t('stealth.clear_alert'))}</button>`;
        $('dismiss-silent-alert')?.addEventListener('click', async () => {
            this.silentAlert = null;
            bar.classList.add('hidden');
            await Storage.saveSilentAlert(null);
            chrome.runtime.sendMessage({ action: 'clearSilentAlert' }).catch(() => {});
        });
    }

    async toggleStealthMode(forceVal) {
        const next = typeof forceVal === 'boolean' ? forceVal : !this.stealthMode;
        this.stealthMode = next;
        this.settings = { ...this.settings, stealthMode: next };
        this.applyStealthMode(this.effectiveStealth());
        await Storage.saveSettings(this.settings);
        chrome.runtime.sendMessage({ action: 'toggleStealth', stealthMode: next }).catch(() => {});
    }

    bindHeader() {
        $('back-btn').addEventListener('click', () => this.navigate('view-home'));
        const stealthBtn = $('stealth-btn');
        if (stealthBtn) {
            stealthBtn.addEventListener('click', () => this.toggleStealthMode());
        }
        document.addEventListener('keydown', (e) => {
            if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 's') {
                e.preventDefault();
                this.toggleStealthMode();
            }
        });
        $('refresh-btn').addEventListener('click', async () => {
            const btn = $('refresh-btn');
            if (btn.classList.contains('spinning')) return;
            btn.classList.add('spinning');
            try {
                if (this.view === 'view-details' && this.variant) {
                    await this.refreshEtas(this.variant, { forceRefresh: true });
                } else if (this.view === 'view-home') {
                    await this.refreshHomeEtas({ forceRefresh: true });
                }
            } finally {
                btn.classList.remove('spinning');
            }
        });
    }

    cancelDetails() {
        if (this.detailsAbort) {
            this.detailsAbort.abort();
            this.detailsAbort = null;
        }
    }

    navigate(view) {
        this.view = view;
        document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === view));
        document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.target === view));

        const detail = view === 'view-details';
        const canRefresh = detail || view === 'view-home';
        $('back-btn').classList.toggle('hidden', !detail);
        $('refresh-btn').classList.toggle('hidden', !canRefresh);
        $('header-title').classList.toggle('hidden', detail);
        $('header-sub').classList.toggle('hidden', !detail);

        if (!detail) {
            this.stopRefresh();
            this.cancelDetails();
            $('header-title').textContent = this.effectiveStealth() ? I18n.t('header.stealth_title') : 'EasyETA';
            $('header-sub').textContent = '';
            $('header-sub').classList.remove('visible');
        }
        if (view !== 'view-home') {
            this.stopHomeRefresh();
        }
        if (view === 'view-home') {
            this.renderHome();
            this.startHomeRefresh();
        }
        if (view === 'view-search') setTimeout(() => $('search-input').focus(), 50);
    }

    // ---------- home ----------

    async renderHome() {
        this.renderSceneBar();
        await this.renderFavTabs();
        this.renderBadgeBar();
        await this.renderFavorites();
        this.renderRecent();
    }

    _resolveBadgeSelection() {
        const scene = this.resolvedScene?.scene || null;
        const favs = this._visibleFavorites();
        if (!favs.length) return { mode: 'soonest', favId: '', item: null, minutes: null };

        const raceGroup = this._activeRaceGroup();
        const badgeScene = scene || {
            badgeMode: this.settings.globalBadgeMode || 'soonest',
            badgeFavId: this.settings.globalBadgeFavId || ''
        };
        const itemsWithEtas = favs.map(fav => ({
            fav,
            etas: this._getCachedFavEtas(fav.id) || [],
            walkMinutes: SceneEngine.getWalkMinutes(fav, scene)
        }));
        const picked = SceneEngine.pickBadgeEta(badgeScene, itemsWithEtas, this.effectiveStealth(), {
            raceFavIds: raceGroup?.favIds || [],
            showLeaveCountdown: this.settings.showLeaveCountdown !== false
        });
        const selectVal = (badgeScene.badgeFavId && (!badgeScene.badgeMode || badgeScene.badgeMode === 'specific'))
            ? badgeScene.badgeFavId
            : (badgeScene.badgeMode || 'soonest');
        return {
            mode: badgeScene.badgeMode || 'soonest',
            selectVal,
            favId: picked.item?.fav?.id || badgeScene.badgeFavId || '',
            item: picked.item || null,
            minutes: picked.minutes
        };
    }

    async _applyBadgeChoice(val) {
        const isPreset = val === 'soonest' || val === 'first' || val === 'race';
        const badgeMode = isPreset ? val : 'specific';
        const badgeFavId = isPreset ? '' : val;
        const scene = this.resolvedScene?.scene || null;

        if (scene) {
            const idx = this.folders.findIndex(f => f.id === scene.id);
            if (idx >= 0) {
                this.folders[idx] = { ...this.folders[idx], badgeMode, badgeFavId };
                await Storage.saveFolders(this.folders);
                this.resolveActiveScene(false);
            }
        } else {
            this.settings = { ...this.settings, globalBadgeMode: badgeMode, globalBadgeFavId: badgeFavId };
            await Storage.saveSettings(this.settings);
        }
        this.renderBadgeBar();
        this._paintBadgePinStates();
        chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
    }

    _paintBadgePinStates() {
        const sel = this._resolveBadgeSelection();
        const pinnedId = sel.item?.fav?.id || sel.favId || '';
        document.querySelectorAll('#favorites-list .fav-row').forEach(row => {
            const isPinned = Boolean(pinnedId && row.dataset.id === pinnedId);
            row.classList.toggle('is-badge-pinned', isPinned);
            const pinBtn = row.querySelector('.fav-pin-btn');
            if (pinBtn) {
                pinBtn.classList.toggle('pinned', isPinned);
                pinBtn.title = I18n.t(isPinned ? 'badge.pinned_tooltip' : 'badge.pin_tooltip');
                pinBtn.textContent = isPinned ? '★' : '☆';
            }
        });
    }

    renderBadgeBar() {
        const bar = $('badge-bar');
        const favs = this._visibleFavorites();
        if (!bar) return;
        if (!favs.length || this.settings.toolbarBadge === false) {
            bar.classList.add('hidden');
            return;
        }
        const isZh = I18n.getLang() === 'zh-HK';
        const sel = this._resolveBadgeSelection();
        const shownFav = sel.item?.fav || favs.find(f => f.id === sel.favId) || favs[0];
        const minTxt = Number.isFinite(sel.minutes)
            ? (sel.minutes <= 0 ? (isZh ? '到站' : 'Now') : `${sel.minutes}m`)
            : '–';

        const fxText = $('excel-formula-text');
        const fxCell = $('excel-cell-ref');
        if (fxText && shownFav) {
            const rowIdx = Math.max(1, favs.findIndex(f => f.id === shownFav.id) + 1);
            if (fxCell) fxCell.textContent = `C${rowIdx}`;
            fxText.textContent = `=ETA("${shownFav.route}", "${minTxt}")`;
        }

        const options = [
            `<option value="soonest">${escapeHtml(I18n.t('badge.auto_soonest'))}</option>`,
            `<option value="first">${escapeHtml(I18n.t('badge.auto_first'))}</option>`,
            `<option value="race">${escapeHtml(I18n.t('badge.auto_race'))}</option>`
        ].concat(favs.map(f => {
            const name = f.nickname || (isZh ? (f.stopNameTc || f.stopName || '') : (f.stopName || f.stopNameTc || ''));
            return `<option value="${escapeHtml(f.id)}">${escapeHtml(`${f.route} · ${name}`.slice(0, 26))}</option>`;
        }));

        bar.classList.remove('hidden');
        bar.innerHTML = `
            <div class="badge-bar-info">
                <span class="badge-bar-dot"></span>
                <span>${escapeHtml(I18n.t('badge.showing_label'))}:</span>
                <span class="badge-bar-current">${escapeHtml(shownFav ? `${shownFav.route} · ${minTxt}` : '–')}</span>
            </div>
            <select id="badge-route-select" class="badge-bar-select">${options.join('')}</select>
        `;
        const selectEl = $('badge-route-select');
        if (selectEl) {
            selectEl.value = sel.selectVal;
            if (selectEl.value !== sel.selectVal) selectEl.value = 'soonest';
            selectEl.addEventListener('change', () => this._applyBadgeChoice(selectEl.value));
        }
    }

    renderSceneBar() {
        const bar = $('scene-bar');
        if (!bar) return;
        const resolved = this.resolvedScene;
        const weather = this.settings.weatherEnabled !== false ? this.weatherCache : null;
        const isZh = I18n.getLang() === 'zh-HK';
        const stealth = this.effectiveStealth();
        const weatherText = weather
            ? (stealth ? (isZh ? weather.stealthTextTc : weather.stealthTextEn) : (isZh ? weather.badgeTextTc : weather.badgeTextEn))
            : '';

        if ((!resolved || (!resolved.scene && !resolved.isManual)) && !weatherText) {
            bar.classList.add('hidden');
            return;
        }
        const isManual = Boolean(resolved?.isManual);
        const sceneName = resolved?.scene ? resolved.scene.name : I18n.t('scene.all_routes');
        const reasonIcons = { weather: '🌧', network: '🌐', location: '📍', time: '🕒', manual: '✋' };
        const reasons = (resolved?.matchedTriggers || [])
            .map(t => `<span class="scene-reason">${stealth ? '' : `${reasonIcons[t] || ''} `}${escapeHtml(I18n.t(`scene.reason.${t}`))}</span>`)
            .join('');
        const displayName = isManual
            ? `${I18n.t('scene.manual_label')} · ${sceneName}`
            : (stealth ? sceneName : `⚡ ${sceneName}`);
        const colorStyle = resolved?.scene?.color ? `style="--scene-color:${escapeHtml(resolved.scene.color)}"` : '';
        const weatherPill = weatherText
            ? `<span class="weather-pill ${weather?.isSevere ? 'severe' : ''}">${escapeHtml(weatherText)}</span>`
            : '';

        bar.classList.remove('hidden');
        bar.innerHTML = `
            <span class="scene-dot" ${colorStyle}></span>
            <div class="scene-text">
                <span class="scene-name">${escapeHtml(displayName)}</span>
                <span class="scene-reasons">${reasons}</span>
            </div>
            ${weatherPill}
            ${isManual ? `<button type="button" id="resume-auto-btn" class="scene-auto-btn">${escapeHtml(I18n.t('scene.resume_auto'))}</button>` : ''}`;

        const resumeBtn = $('resume-auto-btn');
        if (resumeBtn) {
            resumeBtn.addEventListener('click', async () => {
                this.sceneOverride = { mode: 'auto' };
                await Storage.saveSceneOverride(this.sceneOverride);
                this.resolveActiveScene(true);
                this.applyStealthMode(this.effectiveStealth());
                await this.renderHome();
                chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
            });
        }
    }

    async renderFavTabs() {
        const tabsEl = $('fav-tabs');
        const active = this.getActiveFolders();
        const activeIds = new Set(active.map(f => f.id));

        if (this.folders.length === 0) {
            tabsEl.classList.add('hidden');
            this.favTab = 'all';
            return;
        }

        const ordered = [...active, ...this.folders.filter(f => !activeIds.has(f.id))];
        const tabs = [{ id: 'all', name: I18n.t('home.all_favorites'), active: false }]
            .concat(ordered.map(f => ({ id: f.id, name: f.name, color: f.color, active: activeIds.has(f.id) })));

        if (!tabs.some(t => t.id === this.favTab)) this.favTab = 'all';
        tabsEl.classList.remove('hidden');
        tabsEl.innerHTML = tabs.map(t => `
            <button class="tab-btn ${this.favTab === t.id ? 'active' : ''} ${t.active ? 'is-live' : ''}"
                    data-fav-tab="${escapeHtml(t.id)}" ${t.color ? `style="--tab-color:${escapeHtml(t.color)}"` : ''}>
                ${t.active ? '<span class="live-dot"></span>' : ''}${escapeHtml(t.name)}
            </button>`).join('');

        tabsEl.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const targetId = btn.dataset.favTab;
                this.favTab = targetId;
                const autoResolved = SceneEngine.resolveScene(
                    this.folders, this.favorites,
                    { ...this.detectedContext, weather: this.weatherCache },
                    null, { requireFavorites: true }
                );
                if (targetId === autoResolved.folderId) {
                    this.sceneOverride = { mode: 'auto' };
                } else {
                    this.sceneOverride = {
                        mode: 'manual',
                        folderId: targetId,
                        expiresAt: Date.now() + 2 * 3600 * 1000
                    };
                }
                await Storage.saveSceneOverride(this.sceneOverride);
                this.resolveActiveScene(false);
                this.applyStealthMode(this.effectiveStealth());
                await this.renderHome();
                chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
            });
        });
    }

    _visibleFavorites() {
        return this.favTab === 'all'
            ? this.favorites
            : this.favorites.filter(f => f.folder === this.favTab);
    }

    _activeRaceGroup() {
        const groups = Array.isArray(this.raceGroups) ? this.raceGroups : [];
        return groups.find(g => g.folderId === this.favTab)
            || (this.favTab === 'all' ? groups.find(g => !g.folderId || g.folderId === 'all') : null)
            || null;
    }

    _getCachedFavEtas(favId) {
        const entry = this.favEtaCache.get(favId);
        if (!entry || Date.now() - entry.fetchedAt > 90000) return null;
        const now = Date.now();
        const cutoff = now - 60000;
        return (entry.etas || [])
            .filter(e => e.ts == null || e.ts >= cutoff)
            .map(e => e.ts && Number.isFinite(e.ts)
                ? { ...e, minutes: Math.round((e.ts - now) / 60000) }
                : e);
    }

    _buildFavMetaHtml(fav, annotatedEtas, driftMinutes = 0) {
        const stealth = this.effectiveStealth();
        const isZh = I18n.getLang() === 'zh-HK';
        const showWalk = this.settings.showLeaveCountdown !== false;
        const scene = this.resolvedScene?.scene || null;
        const walk = SceneEngine.getWalkMinutes(fav, scene);
        const pills = [];

        if (showWalk && walk > 0) {
            const firstCatchable = (annotatedEtas || []).find(e => e.catchable && Number.isFinite(e.minutes));
            if (firstCatchable && Number.isFinite(firstCatchable.leaveInMinutes)) {
                if (firstCatchable.leaveStatus === 'leave_now') {
                    pills.push(`<span class="meta-pill leave-now">${stealth ? '' : '🏃 '}${escapeHtml(I18n.t('walk.leave_now'))}</span>`);
                } else if (firstCatchable.leaveInMinutes <= 12) {
                    pills.push(`<span class="meta-pill leave-soon">${escapeHtml(I18n.t('walk.leave_in', { min: firstCatchable.leaveInMinutes }))}</span>`);
                }
            } else if ((annotatedEtas || []).length) {
                pills.push(`<span class="meta-pill">${escapeHtml(walk)}${isZh ? '分步行' : 'm walk'}</span>`);
            }
        }
        if ((annotatedEtas || []).some(e => e.isLast)) {
            pills.push(`<span class="meta-pill last">${escapeHtml(I18n.t('eta.last_bus'))}</span>`);
        }
        if (driftMinutes >= 3) {
            pills.push(`<span class="meta-pill delay">${escapeHtml(I18n.t('eta.delay', { min: driftMinutes }))}</span>`);
        }
        if (fav.transferToFavId && Number(fav.transferRideMinutes) > 0 && annotatedEtas?.[0]) {
            const leg2 = this.favorites.find(f => f.id === fav.transferToFavId);
            const leg2Etas = leg2 ? this._getCachedFavEtas(leg2.id) : null;
            if (leg2 && leg2Etas?.length) {
                const chain = SceneEngine.computeTransferChain(annotatedEtas[0], fav.transferRideMinutes, leg2Etas);
                if (chain) {
                    const txt = chain.waitMinutes != null
                        ? I18n.t('transfer.summary', { time: chain.arriveTimeStr, wait: chain.waitMinutes })
                        : I18n.t('transfer.no_leg2', { time: chain.arriveTimeStr });
                    pills.push(`<span class="meta-pill transfer">${stealth ? '' : '⇄ '}${escapeHtml(leg2.route)} · ${escapeHtml(txt)}</span>`);
                }
            }
        }
        return pills.length ? `<div class="fav-meta-row">${pills.join('')}</div>` : '';
    }

    renderRaceCard() {
        const card = $('race-card');
        if (!card) return;
        const group = this._activeRaceGroup();
        const visibleFavs = this._visibleFavorites();
        if (!group || !Array.isArray(group.favIds) || group.favIds.length < 2) {
            card.classList.add('hidden');
            return;
        }
        const scene = this.resolvedScene?.scene || null;
        const pool = group.favIds
            .map(id => visibleFavs.find(f => f.id === id) || this.favorites.find(f => f.id === id))
            .filter(Boolean)
            .map(fav => ({ fav, etas: this._getCachedFavEtas(fav.id) || [], walkMinutes: SceneEngine.getWalkMinutes(fav, scene) }));

        const entries = SceneEngine.buildRaceEntries(pool, scene, 5);
        if (!entries.length) {
            card.classList.add('hidden');
            return;
        }
        const stealth = this.effectiveStealth();
        const isZh = I18n.getLang() === 'zh-HK';
        card.classList.remove('hidden');
        card.innerHTML = `
            <div class="race-head">
                <span>${stealth ? '' : '🏁 '}${escapeHtml(group.name || I18n.t('race.title'))}</span>
                <span>${escapeHtml(isZh ? '最快班次' : 'Next catchable')}</span>
            </div>
            <div class="race-strip">
                ${entries.map((e, i) => `
                    <div class="race-pill ${i === 0 ? 'winner' : ''} ${e.leaveStatus === 'leave_now' ? 'leave-now' : ''}" data-race-fav="${escapeHtml(e.fav.id)}">
                        <span class="r-route">${escapeHtml(e.route)}</span>
                        <span class="r-min">${e.minutes <= 0 ? (isZh ? '到' : 'Now') : `${e.minutes}m`}</span>
                    </div>`).join('')}
            </div>`;
        card.querySelectorAll('.race-pill').forEach(el => {
            el.addEventListener('click', () => {
                const fav = this.favorites.find(f => f.id === el.dataset.raceFav);
                if (fav) this.openDetails(this.variantOfFav(fav), { focusStop: fav.stopId, focusSeq: fav.stopSeq });
            });
        });
    }

    async renderFavorites() {
        const list = $('favorites-list');
        const favs = this._visibleFavorites();
        this.homeSeq++;
        this.renderRaceCard();

        if (favs.length === 0) {
            list.innerHTML = `<div class="empty-state">
                <svg class="icon icon-lg" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-bus"/></svg>
                <p>${I18n.t('home.no_favorites')}</p>
                <button class="link-btn" id="empty-search">${I18n.t('home.start_search')}</button>
            </div>`;
            const go = $('empty-search');
            if (go) go.addEventListener('click', () => this.navigate('view-search'));
            return;
        }

        const scene = this.resolvedScene?.scene || null;
        const showWalk = this.settings.showLeaveCountdown !== false;
        const etaCount = Math.max(1, Math.min(3, Number(this.settings.popupEtaCount) || 3));
        const badgeSel = this._resolveBadgeSelection();
        const pinnedId = badgeSel.item?.fav?.id || badgeSel.favId || '';

        list.innerHTML = favs.map(fav => {
            const destText = localized(fav.dest_tc, fav.dest_en) || fav.dest || '';
            const stopText = localized(fav.stopNameTc, fav.stopName) || fav.stopName || '';
            const title = fav.nickname ? fav.nickname : destText;
            const subtitle = fav.nickname
                ? `${destText ? `→ ${destText} · ` : ''}${stopText}`
                : stopText;
            const cached = this._getCachedFavEtas(fav.id);
            const walk = showWalk ? SceneEngine.getWalkMinutes(fav, scene) : 0;
            const annotated = cached ? SceneEngine.annotateWalkStatus(cached, walk) : null;
            const metaHtml = annotated ? this._buildFavMetaHtml(fav, annotated, this.favEtaCache.get(fav.id)?.driftMinutes || 0) : '';
            const isPinned = Boolean(pinnedId && fav.id === pinnedId);
            return `
            <div class="list-item fav-row ${isPinned ? 'is-badge-pinned' : ''}" data-id="${escapeHtml(fav.id)}">
                <div class="route-badge ${escapeHtml(fav.provider)}">${escapeHtml(fav.route)}</div>
                <div class="list-content">
                    <div class="list-title">${escapeHtml(title)}</div>
                    <div class="list-subtitle">${escapeHtml(subtitle)}</div>
                    <div class="fav-meta-slot" data-meta-for="${escapeHtml(fav.id)}">${metaHtml}</div>
                </div>
                <div class="eta-chips" data-eta-for="${escapeHtml(fav.id)}">${annotated ? etaChips(annotated, etaCount) : etaSkeletonChips(Math.min(2, etaCount))}</div>
                <button type="button" class="fav-pin-btn ${isPinned ? 'pinned' : ''}" data-pin-id="${escapeHtml(fav.id)}" title="${escapeHtml(I18n.t(isPinned ? 'badge.pinned_tooltip' : 'badge.pin_tooltip'))}">${isPinned ? '★' : '☆'}</button>
            </div>`;
        }).join('');

        list.querySelectorAll('.fav-pin-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this._applyBadgeChoice(btn.dataset.pinId);
            });
        });

        list.querySelectorAll('.fav-row').forEach(row => {
            row.addEventListener('click', () => {
                const fav = this.favorites.find(f => f.id === row.dataset.id);
                if (fav) this.openDetails(this.variantOfFav(fav), { focusStop: fav.stopId, focusSeq: fav.stopSeq });
            });
        });

        this.refreshHomeEtas();
    }

    async refreshHomeEtas(options = {}) {
        const list = $('favorites-list');
        const favs = this._visibleFavorites();
        if (!favs.length) return;
        const seq = this.homeSeq;
        const scene = this.resolvedScene?.scene || null;
        const showWalk = this.settings.showLeaveCountdown !== false;
        const mergeJoint = this.settings.mergeJointRoutes !== false;
        const etaCount = Math.max(1, Math.min(3, Number(this.settings.popupEtaCount) || 3));
        const nowTs = Date.now();

        await Promise.all(favs.map(async fav => {
            let etas;
            try {
                const raw = await API.getStopRouteEtas(fav.stopId, this.variantOfFav(fav), fav.stopSeq ?? null, {
                    ...options,
                    mergeJoint
                });
                const walk = showWalk ? SceneEngine.getWalkMinutes(fav, scene) : 0;
                etas = SceneEngine.annotateWalkStatus(API.annotateLastBus(raw), walk);
            } catch (_) {
                return;
            }
            const driftInfo = API.computeEtaDrift(this.etaDriftMap?.[fav.id], etas, nowTs);
            if (etas[0] && Number.isFinite(etas[0].ts)) {
                this.etaDriftMap[fav.id] = { ts: etas[0].ts, capturedAt: nowTs };
            }
            this.favEtaCache.set(fav.id, { etas, driftMinutes: driftInfo.driftMinutes, fetchedAt: nowTs });
            if (seq !== this.homeSeq || this.view !== 'view-home') return;
            const slot = list.querySelector(`[data-eta-for="${CSS.escape(fav.id)}"]`);
            if (slot) slot.innerHTML = etaChips(etas, etaCount);
            const metaSlot = list.querySelector(`[data-meta-for="${CSS.escape(fav.id)}"]`);
            if (metaSlot) metaSlot.innerHTML = this._buildFavMetaHtml(fav, etas, driftInfo.driftMinutes);
        }));
        if (seq === this.homeSeq) {
            this.renderRaceCard();
            this.renderBadgeBar();
            this._paintBadgePinStates();
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        }
    }

    startHomeRefresh() {
        this.stopHomeRefresh();
        chrome.storage.sync.get('autoRefresh', ({ autoRefresh }) => {
            if (autoRefresh === false) return;
            if (this.view !== 'view-home') return;
            this.homeRefreshTimer = setInterval(() => {
                if (this.view !== 'view-home') return this.stopHomeRefresh();
                this.refreshHomeEtas();
            }, REFRESH_MS);
        });
    }

    stopHomeRefresh() {
        if (this.homeRefreshTimer) clearInterval(this.homeRefreshTimer);
        this.homeRefreshTimer = null;
    }

    renderRecent() {
        const list = $('recent-list');
        const section = document.querySelector('[data-section="recent"]');
        Storage.getRecentSearches().then(recents => {
            if (!recents.length) {
                list.innerHTML = `<div class="list-item"><div class="list-content"><div class="list-subtitle">${I18n.t('home.no_recent')}</div></div></div>`;
                return;
            }
            const shown = this.recentExpanded ? recents : recents.slice(0, 3);
            list.innerHTML = shown.map(r => `
                <div class="list-item recent-row" data-route="${escapeHtml(r.route)}">
                    <div class="route-badge ${escapeHtml(r._provider || 'kmb')}">${escapeHtml(r.route)}</div>
                    <div class="list-content">
                        <div class="list-title">${escapeHtml(localized(r.dest_tc, r.dest_en) || '')}</div>
                        <div class="list-subtitle">${I18n.t('home.last_viewed', { date: new Date(r.searchedAt).toLocaleDateString() })}</div>
                    </div>
                </div>`).join('');

            list.querySelectorAll('.recent-row').forEach(row => {
                row.addEventListener('click', () => {
                    this.navigate('view-search');
                    $('search-input').value = row.dataset.route;
                    $('search-clear').classList.remove('hidden');
                    this.runSearch(row.dataset.route);
                });
            });

            if (!this.recentExpanded && recents.length > 3) {
                const more = document.createElement('div');
                more.className = 'list-item show-more-item';
                more.innerHTML = `<div class="list-content"><div class="list-subtitle">${I18n.t('home.show_more', { count: recents.length - 3 })}</div></div>`;
                more.addEventListener('click', () => {
                    this.recentExpanded = true;
                    section.classList.add('expanded');
                    this.renderRecent();
                });
                list.appendChild(more);
            }
        });
    }

    // ---------- search ----------

    _cancelSearchSchedule() {
        clearTimeout(this.searchTimer);
        this.searchTimer = null;
        if (this.searchRaf) {
            cancelAnimationFrame(this.searchRaf);
            this.searchRaf = null;
        }
    }

    bindSearch() {
        const input = $('search-input');
        input.addEventListener('input', () => {
            const q = input.value.trim();
            $('search-clear').classList.toggle('hidden', !q);
            this._cancelSearchSchedule();
            this.searchSeq++;
            if (!q) {
                $('search-results').innerHTML = this.searchHint();
                return;
            }
            const isWarm = this.searchMode === 'stop' ? API._memo.has('kmbStops') : API.areRoutesWarm();
            if (isWarm) {
                this.searchRaf = requestAnimationFrame(() => {
                    this.searchRaf = null;
                    this.runSearch(q);
                });
            } else {
                this.searchTimer = setTimeout(() => this.runSearch(q), 90);
            }
        });

        $('search-clear').addEventListener('click', () => {
            this._cancelSearchSchedule();
            this.searchSeq++;
            input.value = '';
            $('search-clear').classList.add('hidden');
            $('search-results').innerHTML = this.searchHint();
            input.focus();
        });

        $('search-mode-toggle').addEventListener('click', (e) => {
            const btn = e.target.closest('.segment-btn');
            if (!btn) return;
            this._cancelSearchSchedule();
            this.searchSeq++;
            document.querySelectorAll('#search-mode-toggle .segment-btn').forEach(b => b.classList.toggle('active', b === btn));
            this.searchMode = btn.dataset.mode;
            input.placeholder = I18n.t(this.searchMode === 'stop' ? 'search.placeholder_stop' : 'search.placeholder');
            input.value = '';
            $('search-clear').classList.add('hidden');
            $('search-results').innerHTML = this.searchHint();
            input.focus();
        });

        $('search-results').innerHTML = this.searchHint();
    }

    searchHint() {
        return `<div class="empty-state"><svg class="icon icon-lg" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-search"/></svg>
            <p>${I18n.t(this.searchMode === 'stop' ? 'search.hint_stop' : 'search.hint_route')}</p></div>`;
    }

    async runSearch(query) {
        const seq = ++this.searchSeq;
        const box = $('search-results');
        const isWarm = this.searchMode === 'stop' ? API._memo.has('kmbStops') : API.areRoutesWarm();
        if (!isWarm) {
            box.innerHTML = searchSkeletonHtml();
        }
        try {
            return this.searchMode === 'stop'
                ? await this.runStopSearch(query, seq)
                : await this.runRouteSearch(query, seq);
        } catch (e) {
            if (seq !== this.searchSeq) return;
            box.innerHTML = `<div class="empty-state"><p>${I18n.t('search.error', { message: escapeHtml(e.message) })}</p></div>`;
        }
    }

    _renderBoundRows(boundsEl, variants) {
        boundsEl.innerHTML = '';
        variants.forEach(v => {
            const noteText = localized(v.note_tc, v.note_en);
            const regTag = v._provider === 'gmb' && v.region
                ? `<span class="region-tag">${escapeHtml(regionLabel(v.region))}</span>`
                : '';
            const row = document.createElement('div');
            row.className = 'bound-row';
            row.innerHTML = `
                <div class="bound-dest">
                    <span class="arrow">→</span> ${escapeHtml(localized(v.dest_tc, v.dest_en))}
                    ${noteText ? `<span class="note">${escapeHtml(noteText)}</span>` : ''}
                </div>
                <div class="bound-orig">
                    <span class="chip ${escapeHtml(v._provider)}">${PROVIDERS[v._provider] || escapeHtml(v._provider.toUpperCase())}</span>
                    ${regTag}
                    ${escapeHtml(localized(v.orig_tc, v.orig_en))}
                </div>`;
            row.addEventListener('click', () => this.openDetails(v));
            boundsEl.appendChild(row);
        });
    }

    async runRouteSearch(query, seq) {
        const box = $('search-results');
        const matches = await API.searchRoutes(query);
        if (seq !== this.searchSeq) return;

        if (!matches.length) {
            box.innerHTML = `<div class="empty-state"><p>${I18n.t('search.no_results')}</p></div>`;
            return;
        }

        box.innerHTML = '';

        const renderPage = async (offset) => {
            const slice = matches.slice(offset, offset + SEARCH_PAGE_SIZE);
            const frag = document.createDocumentFragment();

            if (API.areRoutesWarm()) {
                slice.forEach(match => {
                    const { variants, pendingGmbRegions } = API.getInstantRouteVariants(match.route);
                    if (!variants.length && !pendingGmbRegions.length) return;

                    const group = document.createElement('div');
                    group.className = 'route-group';
                    group.innerHTML = `
                        <div class="route-group-head">
                            <span class="route-code">${escapeHtml(match.route)}</span>
                            <span class="chips">${match.providers.map(p => `<span class="chip ${escapeHtml(p)}">${PROVIDERS[p] || escapeHtml(p.toUpperCase())}</span>`).join('')}</span>
                        </div>
                        <div class="route-bounds"></div>`;
                    const bounds = group.querySelector('.route-bounds');
                    this._renderBoundRows(bounds, variants);

                    if (pendingGmbRegions.length > 0) {
                        const placeholder = document.createElement('div');
                        placeholder.className = 'bound-row skeleton-bound';
                        placeholder.innerHTML = '<span class="skeleton-line medium shimmer"></span><span class="skeleton-line tiny shimmer"></span>';
                        bounds.appendChild(placeholder);

                        API.getRouteVariants(match.route).then(fullVariants => {
                            if (seq !== this.searchSeq || !group.isConnected) return;
                            if (!fullVariants.length) { group.remove(); return; }
                            this._renderBoundRows(bounds, fullVariants);
                        }).catch(() => {});
                    }

                    frag.appendChild(group);
                });
                box.appendChild(frag);
            } else {
                const variantLists = await Promise.all(slice.map(m => API.getRouteVariants(m.route)));
                if (seq !== this.searchSeq) return;

                slice.forEach((match, idx) => {
                    const variants = variantLists[idx] || [];
                    if (!variants.length) return;

                    const group = document.createElement('div');
                    group.className = 'route-group';
                    group.innerHTML = `
                        <div class="route-group-head">
                            <span class="route-code">${escapeHtml(match.route)}</span>
                            <span class="chips">${match.providers.map(p => `<span class="chip ${escapeHtml(p)}">${PROVIDERS[p] || escapeHtml(p.toUpperCase())}</span>`).join('')}</span>
                        </div>
                        <div class="route-bounds"></div>`;
                    const bounds = group.querySelector('.route-bounds');
                    this._renderBoundRows(bounds, variants);
                    frag.appendChild(group);
                });

                box.appendChild(frag);
            }

            const nextOffset = offset + SEARCH_PAGE_SIZE;
            if (nextOffset < matches.length) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'load-more-btn';
                btn.textContent = I18n.t('home.show_more', { count: matches.length - nextOffset });
                btn.addEventListener('click', async () => {
                    btn.disabled = true;
                    btn.textContent = I18n.t('search.searching');
                    await renderPage(nextOffset);
                    btn.remove();
                });
                box.appendChild(btn);
            }
        };

        await renderPage(0);
    }

    async runStopSearch(query, seq) {
        const box = $('search-results');
        const stops = await API.searchStops(query);
        if (seq !== this.searchSeq) return;

        if (!stops.length) {
            box.innerHTML = `<div class="empty-state"><p>${I18n.t('search.no_results_stop')}</p></div>`;
            return;
        }

        box.innerHTML = '';
        const group = document.createElement('div');
        group.className = 'section-group';
        stops.forEach(stop => {
            const row = document.createElement('div');
            row.className = 'list-item stop-result';
            row.innerHTML = `
                <div class="list-content">
                    <div class="list-title">${escapeHtml(localized(stop.name_tc, stop.name_en))}</div>
                    <div class="list-subtitle">${escapeHtml(localized(stop.name_en, stop.name_tc))}</div>
                </div>
                <svg class="icon icon-sm chevron" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-arrow-right"/></svg>`;
            row.addEventListener('click', () => this.openStop(stop));
            group.appendChild(row);
        });
        box.appendChild(group);
    }

    // Routes arriving at a stop, with their next buses.
    async openStop(stop) {
        const seq = ++this.searchSeq;
        const box = $('search-results');
        box.innerHTML = stopListSkeletonHtml(5);

        const etas = await API.getETA(stop.stop);
        if (seq !== this.searchSeq) return;

        if (!etas.length) {
            box.innerHTML = `<div class="empty-state"><p>${I18n.t('search.no_results_stop')}</p></div>`;
            return;
        }

        const byRoute = new Map();
        for (const e of etas) {
            const st = String(e.service_type || '1');
            const key = `${e.route}|${e.dir}|${st}`;
            if (!byRoute.has(key)) {
                byRoute.set(key, {
                    route: e.route, dir: e.dir, service_type: st,
                    dest_tc: e.dest_tc, dest_en: e.dest_en, list: []
                });
            }
            byRoute.get(key).list.push(e);
        }

        box.innerHTML = `<div class="section-title">${escapeHtml(localized(stop.name_tc, stop.name_en))}</div>`;
        const group = document.createElement('div');
        group.className = 'section-group';

        byRoute.forEach(route => {
            const row = document.createElement('div');
            row.className = 'list-item route-at-stop';
            row.innerHTML = `
                <div class="route-badge kmb">${escapeHtml(route.route)}</div>
                <div class="list-content">
                    <div class="list-title">${escapeHtml(localized(route.dest_tc, route.dest_en))}</div>
                    <div class="list-subtitle">${I18n.t('details.from_stop')}</div>
                </div>
                <div class="eta-chips">${etaChips(route.list.map(e => API.formatETA(e.eta)))}</div>`;
            row.addEventListener('click', async () => {
                const variants = await API.getRouteVariants(route.route);
                const match = variants.find(v =>
                    v._provider === 'kmb' && v.dir === route.dir &&
                    (String(v.service_type) === route.service_type || (v.service_types || []).includes(route.service_type))
                ) || variants.find(v => v._provider === 'kmb' && v.dir === route.dir)
                  || variants.find(v => v._provider !== 'kmb' && v.dest_tc === route.dest_tc)
                  || variants[0];
                if (match) this.openDetails(match, { focusStop: stop.stop });
            });
            group.appendChild(row);
        });

        box.appendChild(group);
    }

    // ---------- details ----------

    async openDetails(variant, opts = {}) {
        this.variant = variant;
        this.navigate('view-details');
        $('header-sub').textContent = `${PROVIDERS[variant._provider] || variant._provider.toUpperCase()} · ${localized(variant.orig_tc, variant.orig_en)} → ${localized(variant.dest_tc, variant.dest_en)}`;
        $('header-sub').classList.add('visible');
        $('header-title').classList.add('hidden');

        Storage.addRecentSearch(variant.route, {
            dest_tc: variant.dest_tc, dest_en: variant.dest_en,
            _provider: variant._provider, dir: variant.dir
        }).catch(() => {});

        await this.loadStops(variant, opts);
    }

    _findFocusStop(focus) {
        if (!focus || !this.stops.length) return null;
        if (typeof focus === 'object') {
            if (focus.focusSeq != null) {
                const bySeq = this.stops.find(s =>
                    s.seq === Number(focus.focusSeq) && (!focus.focusStop || s.id === String(focus.focusStop))
                );
                if (bySeq) return bySeq;
            }
            if (focus.focusStop != null) {
                return this.stops.find(s => s.id === String(focus.focusStop)) || null;
            }
            return null;
        }
        return this.stops.find(s => s.id === String(focus)) ||
            this.stops.find(s => s.seq === Number(focus)) || null;
    }

    async loadStops(variant, focus = null) {
        this.stopRefresh();
        this.cancelDetails();
        const seq = ++this.detailsSeq;
        const container = $('stops-container');
        const noteText = localized(variant.note_tc, variant.note_en);
        $('details-meta').innerHTML = `<div class="route-code">${escapeHtml(variant.route)}</div>
            <div class="meta-line"><span class="chip ${escapeHtml(variant._provider)}">${PROVIDERS[variant._provider] || escapeHtml(variant._provider.toUpperCase())}</span>
            ${escapeHtml(localized(variant.orig_tc, variant.orig_en))} → ${escapeHtml(localized(variant.dest_tc, variant.dest_en))}${noteText ? ` · ${escapeHtml(noteText)}` : ''}</div>`;
        container.innerHTML = stopListSkeletonHtml(6);

        try {
            const stops = await API.getRouteStops(variant);
            if (seq !== this.detailsSeq || this.view !== 'view-details') return;
            this.stops = stops;
        } catch (e) {
            if (seq !== this.detailsSeq || this.view !== 'view-details') return;
            container.innerHTML = `<div class="empty-state"><p>${I18n.t('details.error_stops')}</p></div>`;
            return;
        }

        if (!this.stops.length) {
            container.innerHTML = `<div class="empty-state"><p>${I18n.t('details.no_stops')}</p></div>`;
            return;
        }

        const targetStop = this._findFocusStop(focus);
        this.expanded.clear();
        if (targetStop) this.expanded.add(targetStop.seq);

        container.innerHTML = '<div class="stop-list"></div>';
        const list = container.querySelector('.stop-list');

        this.stops.forEach(stop => {
            const row = document.createElement('div');
            row.className = 'stop-row';
            row.dataset.seq = stop.seq;
            row.dataset.stopId = stop.id;
            row.innerHTML = `
                <div class="stop-line"><span class="stop-dot"></span></div>
                <div class="stop-body">
                    <div class="stop-head">
                        <div class="stop-name">${escapeHtml(localized(stop.name_tc, stop.name_en))}</div>
                        <div class="eta-chips" data-eta-seq="${stop.seq}">${etaSkeletonChips(2)}</div>
                        <button class="fav-btn" aria-label="${I18n.t('fav.add')}"></button>
                    </div>
                    <div class="stop-extra"></div>
                </div>`;
            row.querySelector('.stop-head').addEventListener('click', (e) => {
                if (e.target.closest('.fav-btn')) return;
                this.toggleStop(row, stop);
            });
            row.querySelector('.fav-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleFavorite(row, variant, stop);
            });
            list.appendChild(row);
        });

        this.paintStars();

        if (targetStop) {
            const row = list.querySelector(`.stop-row[data-seq="${CSS.escape(String(targetStop.seq))}"]`);
            if (row) {
                row.classList.add('open', 'focused');
                row.scrollIntoView({ block: 'center' });
            }
        }

        await this.refreshEtas(variant, { prioritySeq: targetStop ? targetStop.seq : null });
        if (seq !== this.detailsSeq || this.view !== 'view-details') return;

        if (targetStop) {
            const row = list.querySelector(`.stop-row[data-seq="${CSS.escape(String(targetStop.seq))}"]`);
            if (row) this.renderStopExtra(row, targetStop, this.etaMap.get(targetStop.seq) || []);
        }

        this.startRefresh(variant);
    }

    async refreshEtas(variant, options = {}) {
        this.cancelDetails();
        const controller = new AbortController();
        this.detailsAbort = controller;
        const { signal } = controller;

        const paint = (map) => {
            if (signal.aborted || this.view !== 'view-details' || variant !== this.variant) return;
            this.etaMap = map;
            this.stops.forEach(stop => {
                const slot = document.querySelector(`[data-eta-seq="${stop.seq}"]`);
                if (!slot) return;
                const etas = map.get(stop.seq) || [];
                slot.innerHTML = etaChips(etas);
                const row = slot.closest('.stop-row');
                if (row && (row.classList.contains('open') || this.expanded.has(stop.seq))) {
                    row.classList.add('open');
                    this.renderStopExtra(row, stop, etas);
                }
            });
        };

        try {
            const map = await API.getRouteEtas(variant, this.stops, paint, {
                signal,
                forceRefresh: Boolean(options.forceRefresh),
                prioritySeq: options.prioritySeq ?? null
            });
            paint(map);
        } finally {
            if (this.detailsAbort === controller) this.detailsAbort = null;
        }
    }

    startRefresh(variant) {
        this.stopRefresh();
        chrome.storage.sync.get('autoRefresh', ({ autoRefresh }) => {
            if (autoRefresh === false) return;
            if (this.view !== 'view-details' || variant !== this.variant) return;
            this.refreshTimer = setInterval(() => {
                if (this.view !== 'view-details') return this.stopRefresh();
                this.refreshEtas(variant);
            }, REFRESH_MS);
        });
    }

    stopRefresh() {
        if (this.refreshTimer) clearInterval(this.refreshTimer);
        this.refreshTimer = null;
    }

    toggleStop(row, stop) {
        const isOpen = row.classList.toggle('open');
        if (isOpen) {
            this.expanded.add(stop.seq);
            this.renderStopExtra(row, stop, this.etaMap.get(stop.seq) || []);
        } else {
            this.expanded.delete(stop.seq);
        }
    }

    renderStopExtra(row, stop, etas) {
        const extra = row.querySelector('.stop-extra');
        if (!etas.length) {
            extra.innerHTML = `<div class="stop-empty">${I18n.t('details.no_scheduled')}</div>`;
            return;
        }
        extra.innerHTML = etas.map(e => {
            const rmk = localized(e.remark_tc, e.remark_en);
            return `
            <div class="eta-detail">
                <span class="eta-time">${escapeHtml(e.time)}</span>
                <span class="eta-min">${e.minutes <= 0 ? I18n.t('details.arriving') : `${e.minutes} min`}</span>
                ${rmk ? `<span class="eta-remark">${escapeHtml(rmk)}</span>` : ''}
            </div>`;
        }).join('');
    }

    paintStars() {
        if (!this.variant) return;
        document.querySelectorAll('.stop-row').forEach(row => {
            const stopId = row.dataset.stopId;
            const on = this.favorites.some(f =>
                f.stopId === stopId && f.route === this.variant.route &&
                f.provider === this.variant._provider && String(f.dir) === String(this.variant.dir)
            );
            row.classList.toggle('is-fav', on);
            row.querySelector('.fav-btn').innerHTML =
                `<svg class="icon icon-sm" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-${on ? 'star' : 'star-empty'}"/></svg>`;
        });
    }

    // ---------- favourites ----------

    async toggleFavorite(row, variant, stop) {
        const stopId = stop.id;
        const popStar = () => {
            const btn = row?.querySelector('.fav-btn');
            if (!btn) return;
            btn.classList.remove('star-pop');
            void btn.offsetWidth;
            btn.classList.add('star-pop');
        };

        const existing = this.favorites.find(f =>
            f.stopId === stopId && f.route === variant.route &&
            f.provider === variant._provider && String(f.dir) === String(variant.dir)
        );

        if (existing) {
            this.favorites = this.favorites.filter(f => f !== existing);
            this.paintStars();
            popStar();
            await Storage.saveFavorites(this.favorites);
            chrome.runtime.sendMessage({ action: 'refreshFavourites' }).catch(() => {});
            return;
        }

        const folder = await this.chooseFolder();
        if (folder === undefined) return; // cancelled

        this.favorites.push({
            id: `${variant._provider}-${variant.route}-${variant.dir}-${stopId}`,
            route: variant.route,
            stopId,
            stopSeq: stop.seq,
            stopName: localized(stop.name_tc, stop.name_en),
            stopNameTc: stop.name_tc,
            nickname: '',
            dest_tc: variant.dest_tc,
            dest_en: variant.dest_en,
            orig_tc: variant.orig_tc,
            orig_en: variant.orig_en,
            provider: variant._provider,
            dir: variant.dir,
            service_type: variant.service_type,
            ...(variant.service_types ? { service_types: variant.service_types } : {}),
            route_id: variant.route_id,
            region: variant.region,
            folder: folder || undefined
        });
        this.paintStars();
        popStar();
        await Storage.saveFavorites(this.favorites);
        chrome.runtime.sendMessage({ action: 'refreshFavourites' }).catch(() => {});
    }

    chooseFolder() {
        return new Promise(resolve => {
            if (!this.folders.length) return resolve(null);

            const modal = $('app-modal');
            $('modal-title').textContent = I18n.t('fav.choose_folder');
            $('modal-message').innerHTML = `<div class="folder-list">${this.folders.map(f => `
                <button class="folder-option" data-folder="${escapeHtml(f.id)}">
                    <span class="folder-dot" style="background:${escapeHtml(f.color || 'var(--primary-color)')}"></span>${escapeHtml(f.name)}
                </button>`).join('')}</div>`;
            $('modal-actions').innerHTML = `<button class="modal-btn" data-act="cancel">${I18n.t('modal.cancel')}</button>`;

            const close = (value) => {
                modal.classList.remove('active');
                setTimeout(() => modal.classList.add('hidden'), 180);
                resolve(value);
            };

            $('modal-message').querySelectorAll('.folder-option').forEach(btn => {
                btn.addEventListener('click', () => close(btn.dataset.folder));
            });
            $('modal-actions').querySelector('[data-act="cancel"]').addEventListener('click', () => close(undefined));

            modal.classList.remove('hidden');
            requestAnimationFrame(() => modal.classList.add('active'));
        });
    }

    // ---------- settings ----------

    renderSettings() {
        const list = $('settings-list');
        list.innerHTML = `
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.stealth_mode')}</div>
                    <div class="list-subtitle">${I18n.t('settings.stealth_mode_desc')}</div>
                </div>
                <label class="toggle-switch"><input type="checkbox" id="set-stealth"><span class="slider"></span></label>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.stealth_title')}</div>
                    <div class="list-subtitle">${I18n.t('settings.stealth_title_desc')}</div>
                </div>
                <input type="text" class="setting-text-input" id="set-stealth-title" maxlength="24" placeholder="${escapeHtml(I18n.t('settings.stealth_title_ph'))}">
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.stealth_skin')}</div>
                    <div class="list-subtitle">${I18n.t('settings.stealth_skin_desc')}</div>
                </div>
                <select class="lang-select setting-select-compact" id="set-stealth-skin">
                    <option value="excel">${I18n.t('stealth.skin_excel')}</option>
                    <option value="teams">${I18n.t('stealth.skin_teams')}</option>
                    <option value="notes">${I18n.t('stealth.skin_notes')}</option>
                </select>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.popup_eta_count')}</div>
                    <div class="list-subtitle">${I18n.t('settings.popup_eta_count_desc')}</div>
                </div>
                <select class="lang-select setting-select-compact" id="set-popup-eta-count" style="max-width:72px;">
                    <option value="1">1</option>
                    <option value="2">2</option>
                    <option value="3">3</option>
                </select>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.silent_alerts')}</div>
                    <div class="list-subtitle">${I18n.t('settings.silent_alerts_desc')}</div>
                </div>
                <label class="toggle-switch"><input type="checkbox" id="set-silent-alerts"><span class="slider"></span></label>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.leave_countdown')}</div>
                    <div class="list-subtitle">${I18n.t('settings.leave_countdown_desc')}</div>
                </div>
                <label class="toggle-switch"><input type="checkbox" id="set-leave-cd"><span class="slider"></span></label>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.merge_joint')}</div>
                    <div class="list-subtitle">${I18n.t('settings.merge_joint_desc')}</div>
                </div>
                <label class="toggle-switch"><input type="checkbox" id="set-merge-joint"><span class="slider"></span></label>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.weather_enabled')}</div>
                    <div class="list-subtitle">${I18n.t('settings.weather_enabled_desc')}</div>
                </div>
                <label class="toggle-switch"><input type="checkbox" id="set-weather"><span class="slider"></span></label>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.toolbar_badge')}</div>
                    <div class="list-subtitle">${I18n.t('settings.toolbar_badge_desc')}</div>
                </div>
                <label class="toggle-switch"><input type="checkbox" id="set-badge"><span class="slider"></span></label>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.floating_widget')}</div>
                    <div class="list-subtitle">${I18n.t('settings.floating_widget_desc')}</div>
                    <div style="margin-top:6px;display:flex;align-items:center;gap:8px;">
                        <button type="button" class="btn-secondary" id="btn-show-floating-tab" style="padding:4px 10px;font-size:11px;border-radius:9999px;">${I18n.t('floating.show_this_tab')}</button>
                        <span id="floating-tab-feedback" style="font-size:11px;color:var(--text-secondary);"></span>
                    </div>
                </div>
                <select class="lang-select setting-select-compact" id="set-floating">
                    <option value="off">${I18n.t('floating.off')}</option>
                    <option value="approaching">${I18n.t('floating.approaching')}</option>
                    <option value="active_scene">${I18n.t('floating.active_scene')}</option>
                    <option value="always">${I18n.t('floating.always')}</option>
                </select>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.dark_mode')}</div>
                    <div class="list-subtitle">${I18n.t('settings.dark_mode_desc')}</div>
                </div>
                <label class="toggle-switch"><input type="checkbox" id="set-dark"><span class="slider"></span></label>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.language')}</div>
                    <div class="list-subtitle">${I18n.t('settings.language_desc')}</div>
                </div>
                <select class="lang-select" id="set-lang">
                    <option value="en">English</option>
                    <option value="zh-HK">繁體中文</option>
                </select>
            </div>
            <div class="list-item">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.auto_refresh')}</div>
                    <div class="list-subtitle">${I18n.t('settings.auto_refresh_desc')}</div>
                </div>
                <label class="toggle-switch"><input type="checkbox" id="set-refresh"><span class="slider"></span></label>
            </div>
            <div class="list-item" id="open-options">
                <div class="list-content">
                    <div class="list-title">${I18n.t('settings.open')}</div>
                    <div class="list-subtitle">${I18n.t('settings.subtitle')}</div>
                </div>
                <svg class="icon icon-sm chevron" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-arrow-right"/></svg>
            </div>`;

        const stealth = $('set-stealth');
        stealth.checked = Boolean(this.stealthMode);
        stealth.addEventListener('change', () => {
            this.toggleStealthMode(stealth.checked);
        });

        const stealthTitleEl = $('set-stealth-title');
        stealthTitleEl.value = this.settings.stealthTitle || '';
        stealthTitleEl.addEventListener('input', async () => {
            this.settings = { ...this.settings, stealthTitle: stealthTitleEl.value.trim() };
            if (this.effectiveStealth() && this.view !== 'view-details') {
                $('header-title').textContent = this._stealthHeaderTitle();
            }
            await Storage.saveSettings(this.settings);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });

        const stealthSkinEl = $('set-stealth-skin');
        if (stealthSkinEl) {
            stealthSkinEl.value = this._activeStealthSkin();
            stealthSkinEl.addEventListener('change', async () => {
                this.settings = { ...this.settings, stealthSkin: stealthSkinEl.value };
                await Storage.saveSettings(this.settings);
                this.applyStealthMode(this.effectiveStealth());
                chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
            });
        }

        const etaCountEl = $('set-popup-eta-count');
        if (etaCountEl) {
            etaCountEl.value = String(Math.max(1, Math.min(3, Number(this.settings.popupEtaCount) || 3)));
            etaCountEl.addEventListener('change', async () => {
                const count = Math.max(1, Math.min(3, Number(etaCountEl.value) || 3));
                this.settings = { ...this.settings, popupEtaCount: count };
                await Storage.saveSettings(this.settings);
                if (this.view === 'view-home') this.renderFavorites();
            });
        }

        const silentAlerts = $('set-silent-alerts');
        silentAlerts.checked = this.settings.silentAlertsInStealth !== false;
        silentAlerts.addEventListener('change', async () => {
            this.settings = { ...this.settings, silentAlertsInStealth: silentAlerts.checked };
            await Storage.saveSettings(this.settings);
        });

        const leaveCd = $('set-leave-cd');
        leaveCd.checked = this.settings.showLeaveCountdown !== false;
        leaveCd.addEventListener('change', async () => {
            this.settings = { ...this.settings, showLeaveCountdown: leaveCd.checked };
            await Storage.saveSettings(this.settings);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
            if (this.view === 'view-home') this.renderFavorites();
        });

        const mergeJoint = $('set-merge-joint');
        mergeJoint.checked = this.settings.mergeJointRoutes !== false;
        mergeJoint.addEventListener('change', async () => {
            this.settings = { ...this.settings, mergeJointRoutes: mergeJoint.checked };
            await Storage.saveSettings(this.settings);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge', forceRefresh: true }).catch(() => {});
        });

        const weatherToggle = $('set-weather');
        weatherToggle.checked = this.settings.weatherEnabled !== false;
        weatherToggle.addEventListener('change', async () => {
            this.settings = { ...this.settings, weatherEnabled: weatherToggle.checked };
            await Storage.saveSettings(this.settings);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge', forceWeather: weatherToggle.checked }).catch(() => {});
        });

        const badge = $('set-badge');
        badge.checked = this.settings.toolbarBadge !== false;
        badge.addEventListener('change', async () => {
            this.settings = { ...this.settings, toolbarBadge: badge.checked };
            await Storage.saveSettings(this.settings);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });

        const showFloatingBtn = $('btn-show-floating-tab');
        const floatingFeedback = $('floating-tab-feedback');
        if (showFloatingBtn) {
            showFloatingBtn.addEventListener('click', async () => {
                if (floatingFeedback) floatingFeedback.textContent = '';
                try {
                    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                    if (!tab?.id || !tab.url || !/^https?:\/\//.test(tab.url)) {
                        if (floatingFeedback) floatingFeedback.textContent = I18n.t('floating.restricted_tab');
                        return;
                    }
                    await chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        func: () => { window.__easyEtaForceShow = true; }
                    });
                    await chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        files: ['content/floating-eta.js']
                    });
                    if (floatingFeedback) floatingFeedback.textContent = I18n.t('floating.shown_feedback');
                } catch (_) {
                    if (floatingFeedback) floatingFeedback.textContent = I18n.t('floating.restricted_tab');
                }
            });
        }

        const floating = $('set-floating');
        floating.value = this.settings.floatingWidget?.mode || 'off';
        floating.addEventListener('change', async () => {
            const OPTIONAL_ALL_SITES = ['http://*/*', 'https://*/*'];
            let nextMode = floating.value;
            if (nextMode !== 'off' && chrome.permissions?.contains && chrome.permissions?.request) {
                let hasPerm = false;
                try { hasPerm = await chrome.permissions.contains({ origins: OPTIONAL_ALL_SITES }); } catch (_) {}
                if (!hasPerm) {
                    try { hasPerm = await chrome.permissions.request({ origins: OPTIONAL_ALL_SITES }); } catch (_) {}
                    if (!hasPerm) {
                        nextMode = 'off';
                        floating.value = 'off';
                        if (floatingFeedback) floatingFeedback.textContent = I18n.t('floating.perm_denied');
                    }
                }
            }
            this.settings = {
                ...this.settings,
                floatingWidget: { ...(this.settings.floatingWidget || {}), mode: nextMode }
            };
            await Storage.saveSettings(this.settings);
            chrome.runtime.sendMessage({ action: 'syncFloatingScript' }).catch(() => {});
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });

        const dark = $('set-dark');
        chrome.storage.sync.get('theme', ({ theme } = {}) => { dark.checked = theme === 'dark'; });
        dark.addEventListener('change', () => {
            document.body.classList.toggle('dark-mode', dark.checked);
            chrome.storage.sync.set({ theme: dark.checked ? 'dark' : 'light' });
            Storage.getSettings().then(settings => Storage.saveSettings({ ...settings, theme: dark.checked ? 'dark' : 'light' }));
        });

        const lang = $('set-lang');
        lang.value = I18n.getLang();
        lang.addEventListener('change', async () => {
            await I18n.setLang(lang.value);
            this.settings = { ...this.settings, language: lang.value };
            this.renderSettings();
            this.bindStaticI18n();
            await this.renderHome();
            $('search-results').innerHTML = this.searchHint();
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });

        const auto = $('set-refresh');
        chrome.storage.sync.get('autoRefresh', ({ autoRefresh }) => { auto.checked = autoRefresh !== false; });
        auto.addEventListener('change', () => {
            chrome.storage.sync.set({ autoRefresh: auto.checked });
            Storage.getSettings().then(settings => Storage.saveSettings({ ...settings, autoRefresh: auto.checked }));
            if (!auto.checked) {
                this.stopRefresh();
                this.stopHomeRefresh();
            } else if (this.view === 'view-details' && this.variant) {
                this.startRefresh(this.variant);
            } else if (this.view === 'view-home') {
                this.startHomeRefresh();
            }
        });

        $('open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
    }

    bindStaticI18n() {
        I18n.applyToDocument();
        $('search-input').placeholder = I18n.t(this.searchMode === 'stop' ? 'search.placeholder_stop' : 'search.placeholder');
        if (!$('search-input').value.trim()) {
            $('search-results').innerHTML = this.searchHint();
        }
        if (this.view !== 'view-details') {
            $('header-title').textContent = this.effectiveStealth() ? this._stealthHeaderTitle() : 'EasyETA';
        }
        const stealthBtn = $('stealth-btn');
        if (stealthBtn) stealthBtn.title = I18n.t('stealth.tooltip');
        if (this.variant) {
            $('header-sub').textContent = `${PROVIDERS[this.variant._provider] || this.variant._provider.toUpperCase()} · ${localized(this.variant.orig_tc, this.variant.orig_en)} → ${localized(this.variant.dest_tc, this.variant.dest_en)}`;
        }
    }
}

// ---------- helpers ----------

function localized(tc, en) {
    return I18n.getLang() === 'zh-HK' ? (tc || en || '') : (en || tc || '');
}

function regionLabel(region) {
    const lang = I18n.getLang() === 'zh-HK' ? 'zh-HK' : 'en';
    return GMB_REGIONS[lang][region] || region || '';
}

function escapeHtml(text) {
    return String(text == null ? '' : text)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

// Up to maxCount (1–3) minute-chips; "–" when the operator has nothing scheduled.
function etaChips(etas, maxCount = 3) {
    if (!etas || !etas.length) return '<span class="eta-chip muted">–</span>';
    const limit = Math.max(1, Math.min(3, Number(maxCount) || 3));
    const isZh = I18n.getLang() === 'zh-HK';
    const hasMixedOps = new Set(etas.map(e => e._op).filter(Boolean)).size > 1;
    return etas.slice(0, limit).map(e => {
        const miss = e.catchable === false;
        const cls = miss ? 'miss' : e.minutes <= 0 ? 'now' : e.minutes <= 5 ? 'soon' : '';
        const label = e.minutes <= 0 ? I18n.t('details.arriving') : `${e.minutes}`;
        const opMark = hasMixedOps && e._op ? `<span class="eta-op-dot">${e._op === 'ctb' ? (isZh ? '城' : 'C') : (isZh ? '九' : 'K')}</span>` : '';
        const tip = `${e.time || ''}${miss ? ` · ${I18n.t('walk.miss')}` : ''}${e.isLast ? ` · ${I18n.t('eta.last_bus')}` : ''}`;
        return `<span class="eta-chip ${cls}" title="${escapeHtml(tip)}">${label}${opMark}</span>`;
    }).join('');
}

function etaSkeletonChips(count = 2) {
    return '<span class="eta-skeleton shimmer"></span>'.repeat(count);
}

function searchSkeletonHtml(count = 3) {
    return Array.from({ length: count }, () => `
        <div class="skeleton-card">
            <span class="skeleton-line short shimmer"></span>
            <span class="skeleton-line medium shimmer"></span>
        </div>`).join('');
}

function stopListSkeletonHtml(count = 6) {
    const rows = Array.from({ length: count }, () => `
        <div class="stop-skeleton-row">
            <span class="stop-skeleton-dot shimmer"></span>
            <div class="list-content"><span class="skeleton-line medium shimmer"></span></div>
            <div class="eta-chips">${etaSkeletonChips(2)}</div>
        </div>`).join('');
    return `<div class="stop-list">${rows}</div>`;
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
    window.app.init();
});

chrome.runtime.onMessage.addListener((message) => {
    if (!window.app) return;
    if (message.action === 'stealthChanged') {
        window.app.stealthMode = Boolean(message.stealthMode);
        window.app.settings = { ...window.app.settings, stealthMode: window.app.stealthMode };
        window.app.applyStealthMode(window.app.effectiveStealth());
        return;
    }
    if (message.action === 'refreshFavourites' || message.action === 'refreshFolders') {
        window.app.loadData().then(() => {
            window.app.resolveActiveScene(false);
            window.app.applyStealthMode(window.app.effectiveStealth());
            if (window.app.view === 'view-home') window.app.renderHome();
            else window.app.paintStars();
        });
    }
});
