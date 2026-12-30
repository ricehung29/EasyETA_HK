// EasyETA_HK Options Page Script

// State
let state = {
    favorites: [],
    folders: [],
    rules: [],
    raceGroups: [],
    weatherCache: null,
    detectedContext: {},
    sceneOverride: { mode: 'auto' },
    settings: {},
    ruleVariant: null,
    ruleStops: []
};

// DOM Elements
const elements = {
    navTabs: document.querySelectorAll('.nav-tab'),
    tabPanes: document.querySelectorAll('.tab-pane'),
    
    // Folders & Favorites (combined)
    foldersAndFavoritesList: document.getElementById('foldersAndFavoritesList'),
    addFavouriteBtn: document.getElementById('addFavouriteBtn'),

    // Folders
    addFolderBtn: document.getElementById('addFolderBtn'),

    // Settings
    settingDarkMode: document.getElementById('setting-dark-mode'),
    settingAutoRefresh: document.getElementById('setting-auto-refresh'),

    // Data
    exportAllBtn: document.getElementById('exportAllBtn'),
    importFile: document.getElementById('importFile'),
    importBtn: document.getElementById('importBtn'),
    clearAllBtn: document.getElementById('clearAllBtn'),
    storageInfo: document.getElementById('storageInfo')
};

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    await I18n.init();
    await loadData();
    setupEventListeners();
    renderFoldersAndFavorites();
    renderRules();
    updateStorageInfo();
    setupLanguageSwitcher();
    applyI18nToDocument();
    setTimeout(() => { if (typeof API !== 'undefined' && API.prewarm) API.prewarm(); }, 50);
});

// Listen for messages from popup to refresh favourites
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'refreshFavourites') {
        loadData().then(() => {
            renderFoldersAndFavorites();
        });
    }
});

async function loadData() {
    state.favorites = await Storage.getFavorites() || [];
    state.folders = await Storage.getFolders() || [];
    state.rules = await Storage.getRules() || [];
    state.detectedContext = await Storage.getDetectedContext();
    state.sceneOverride = await Storage.getSceneOverride();
    state.raceGroups = await Storage.getRaceGroups();
    state.weatherCache = await Storage.getWeatherCache();
    state.settings = await Storage.getSettings();

    // Migrate old folders with timeslotId to new timeslot object
    const timeslots = await Storage.getTimeslots() || [];
    state.folders.forEach(folder => {
        if (folder.timeslotId && !folder.timeslot) {
            const slot = timeslots.find(s => s.id === folder.timeslotId);
            if (slot) {
                folder.timeslot = { days: slot.days, startTime: slot.startTime, endTime: slot.endTime };
            }
            delete folder.timeslotId;
        }
    });
    
    // Migrate folders to have priority values
    let needsPriorityMigration = false;
    state.folders.forEach((folder, index) => {
        if (typeof folder.priority !== 'number') {
            folder.priority = index + 1;
            needsPriorityMigration = true;
        }
    });
    
    // Save migrated folders
    if (needsPriorityMigration) {
        await Storage.saveFolders(state.folders);
    }
    
    // Create default folder if none exist
    if (state.folders.length === 0) {
        state.folders = [{
            id: 'default',
            name: 'My Favourite',
            color: '#007AFF',
            favoritesCount: 0,
            timeslot: null, // No specific timeslot by default
            isDefault: true
        }];
        await Storage.saveFolders(state.folders);
    }
    
    updateFolderCounts();
}

function timeslotsOverlap(slot1, slot2) {
    if (!slot1 || !slot2) return false;
    const days1 = new Set(slot1.days);
    const days2 = new Set(slot2.days);
    const commonDays = [...days1].filter(day => days2.has(day));
    if (commonDays.length === 0) return false;
    // If they share days, check time overlap
    const start1 = slot1.startTime;
    const end1 = slot1.endTime;
    const start2 = slot2.startTime;
    const end2 = slot2.endTime;
    return start1 < end2 && start2 < end1;
}
function generateTimeOptions(selectedValue) {
    const times = [];
    for (let hour = 0; hour < 24; hour++) {
        for (let minute = 0; minute < 60; minute += 30) {
            const time = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
            times.push(time);
        }
    }
    let options = times.map(time => `<option value="${time}" ${time === selectedValue ? 'selected' : ''}>${time}</option>`).join('');
    options += `<option value="custom" ${selectedValue === 'custom' ? 'selected' : ''}>Custom...</option>`;
    return options;
}

function timeToAngle(time) {
    const [hour, minute] = time.split(':').map(Number);
    const angle = ((hour % 12) + minute / 60) * 30;
    return angle;
}

function updateClockMarkers() {
    const startTime = document.getElementById('folderStartTime').value;
    const endTime = document.getElementById('folderEndTime').value;
    const startAngle = timeToAngle(startTime);
    const endAngle = timeToAngle(endTime);
    const startMarker = document.getElementById('startMarker');
    const endMarker = document.getElementById('endMarker');
    if (startMarker) startMarker.style.transform = `translateX(-50%) rotate(${startAngle}deg)`;
    if (endMarker) endMarker.style.transform = `translateX(-50%) rotate(${endAngle}deg)`;
}

function populatePerDayTimes(modal, currentTimeslot) {
    const container = modal.querySelector('.per-day-times');
    const checkedDays = Array.from(modal.querySelectorAll('#folderDaysContainer input:checked')).map(cb => cb.value);
    container.innerHTML = checkedDays.map(day => `
        <div class="per-day-item">
            <span class="day-name">${day.charAt(0).toUpperCase() + day.slice(1)}</span>
            <select class="per-day-start" data-day="${day}">
                ${generateTimeOptions(currentTimeslot && currentTimeslot.perday && currentTimeslot.perday[day] ? currentTimeslot.perday[day].start : '08:00')}
            </select>
            <span class="time-separator">to</span>
            <select class="per-day-end" data-day="${day}">
                ${generateTimeOptions(currentTimeslot && currentTimeslot.perday && currentTimeslot.perday[day] ? currentTimeslot.perday[day].end : '18:00')}
            </select>
        </div>
    `).join('');
}

// Custom modal for alerts
function showCustomModal({ title, message, confirmText = 'OK', cancelText, onConfirm, onCancel }) {
    // Remove existing modal if any
    const existingModal = document.getElementById('customModal');
    if (existingModal) {
        existingModal.remove();
    }

    const modalHtml = `
        <div id="customModal" class="modal" style="display: flex;">
            <div class="modal-content" style="max-width: 400px;">
                <div class="modal-header">
                    <h3 class="modal-title">${title}</h3>
                </div>
                <div class="modal-body">
                    <p style="margin: 0; line-height: 1.5;">${message}</p>
                </div>
                <div class="modal-footer">
                    ${cancelText ? `<button class="btn-secondary" id="modalCancelBtn">${cancelText}</button>` : ''}
                    <button class="btn-primary" id="modalConfirmBtn">${confirmText}</button>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const modal = document.getElementById('customModal');

    // Event listeners
    document.getElementById('modalConfirmBtn').addEventListener('click', () => {
        modal.remove();
        if (onConfirm) onConfirm();
    });

    const cancelBtn = document.getElementById('modalCancelBtn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            modal.remove();
            if (onCancel) onCancel();
        });
    }

    // Close on backdrop click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
            if (onCancel) onCancel();
        }
    });
}

// Check for timeslot conflicts
function checkTimeslotConflicts(newTimeslot, excludeFolderId = null) {
    if (!newTimeslot) return [];

    const conflicts = [];

    state.folders.forEach(folder => {
        if (excludeFolderId && folder.id === excludeFolderId) return;
        if (!folder.timeslot) return;

        const conflictDetails = {
            folderName: folder.name,
            folderColor: folder.color,
            conflictingTimeslots: []
        };

        if (newTimeslot.perday && folder.timeslot.perday) {
            // Both are per-day - check each day
            Object.keys(newTimeslot.perday).forEach(day => {
                const newDayTimes = newTimeslot.perday[day];
                const existingDayTimes = folder.timeslot.perday[day];
                if (existingDayTimes &&
                    newDayTimes.start < existingDayTimes.end &&
                    existingDayTimes.start < newDayTimes.end) {
                    conflictDetails.conflictingTimeslots.push({
                        day: day.charAt(0).toUpperCase() + day.slice(1),
                        newTimeslot: `${newDayTimes.start}-${newDayTimes.end}`,
                        existingTimeslot: `${existingDayTimes.start}-${existingDayTimes.end}`
                    });
                }
            });
        } else if (!newTimeslot.perday && !folder.timeslot.perday) {
            // Both are regular timeslots - check day overlap
            const newDays = new Set(newTimeslot.days);
            const existingDays = new Set(folder.timeslot.days);
            const commonDays = [...newDays].filter(day => existingDays.has(day));
            if (commonDays.length > 0) {
                // Check time overlap
                if (newTimeslot.startTime < folder.timeslot.endTime &&
                    folder.timeslot.startTime < newTimeslot.endTime) {
                    conflictDetails.conflictingTimeslots.push({
                        days: commonDays.map(d => d.charAt(0).toUpperCase() + d.slice(1)).join(', '),
                        newTimeslot: `${newTimeslot.startTime}-${newTimeslot.endTime}`,
                        existingTimeslot: `${folder.timeslot.startTime}-${folder.timeslot.endTime}`
                    });
                }
            }
        } else {
            // Mixed types - simplified check (could be improved)
            // For now, just warn about potential conflicts
            conflictDetails.conflictingTimeslots.push({
                type: 'mixed',
                description: 'Different timeslot types may conflict'
            });
        }

        if (conflictDetails.conflictingTimeslots.length > 0) {
            conflicts.push(conflictDetails);
        }
    });

    return conflicts;
}

function setupEventListeners() {
    // Navigation
    elements.navTabs.forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // Favorites
    elements.addFavouriteBtn.addEventListener('click', async () => {
        try {
            await chrome.action.openPopup();
        } catch (_) {
            const url = chrome.runtime.getURL('popup/popup.html#search');
            chrome.tabs.create({ url });
        }
    });

    // Folders
    elements.addFolderBtn.addEventListener('click', () => openFolderEditor());

    // Folder Priority Management
    const managePriorityBtn = document.getElementById('manageFolderPriorityBtn');
    if (managePriorityBtn) {
        managePriorityBtn.addEventListener('click', manageFolderPriority);
    }

    // Data
    elements.exportAllBtn.addEventListener('click', handleExport);
    elements.importBtn.addEventListener('click', handleImport);
    elements.clearAllBtn.addEventListener('click', handleClearAll);

    const resetAllBtn = document.getElementById('clear-data-btn');
    if (resetAllBtn) resetAllBtn.addEventListener('click', handleClearAll);

    const testNotificationBtn = document.getElementById('testNotificationBtn');
    if (testNotificationBtn) testNotificationBtn.addEventListener('click', handleTestNotification);

    // Notification rules
    document.getElementById('addRuleBtn').addEventListener('click', () => openRuleEditor());
    setupRuleEvents();

    // Settings
    setupSettings();
}

function setupSettings() {
    // Dark Mode Toggle Logic (shared via chrome.storage.sync with popup)
    if (elements.settingDarkMode) {
        chrome.storage.sync.get('theme', (result) => {
            const theme = result.theme || 'light';
            if (theme === 'dark') {
                elements.settingDarkMode.classList.add('active');
                document.body.classList.add('dark-mode');
            }
        });

        elements.settingDarkMode.addEventListener('click', (e) => {
            const btn = e.currentTarget;
            const isActive = btn.classList.contains('active');
            const nextTheme = isActive ? 'light' : 'dark';
            btn.classList.toggle('active', !isActive);
            document.body.classList.toggle('dark-mode', !isActive);
            chrome.storage.sync.set({ theme: nextTheme });
            Storage.getSettings().then(settings => Storage.saveSettings({ ...settings, theme: nextTheme }));
        });
    }

    // Auto Refresh Toggle Logic (shared via chrome.storage.sync with popup)
    if (elements.settingAutoRefresh) {
        chrome.storage.sync.get('autoRefresh', (result) => {
            const saved = result.autoRefresh;
            if (saved === false) {
                elements.settingAutoRefresh.classList.remove('active');
            }
        });

        elements.settingAutoRefresh.addEventListener('click', (e) => {
            const btn = e.currentTarget;
            const nextVal = !btn.classList.contains('active');
            btn.classList.toggle('active', nextVal);
            chrome.storage.sync.set({ autoRefresh: nextVal });
            Storage.getSettings().then(settings => Storage.saveSettings({ ...settings, autoRefresh: nextVal }));
        });
    }

    // Stealth Mode Toggle
    const stealthBtn = document.getElementById('setting-stealth-mode');
    if (stealthBtn) {
        stealthBtn.classList.toggle('active', Boolean(state.settings?.stealthMode));
        stealthBtn.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const nextVal = !btn.classList.contains('active');
            btn.classList.toggle('active', nextVal);
            state.settings = { ...state.settings, stealthMode: nextVal };
            await Storage.saveSettings(state.settings);
            chrome.runtime.sendMessage({ action: 'toggleStealth', stealthMode: nextVal }).catch(() => {});
        });
    }

    // Toolbar Icon Live Badge Toggle
    const badgeBtn = document.getElementById('setting-toolbar-badge');
    if (badgeBtn) {
        badgeBtn.classList.toggle('active', state.settings?.toolbarBadge !== false);
        badgeBtn.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const nextVal = !btn.classList.contains('active');
            btn.classList.toggle('active', nextVal);
            state.settings = { ...state.settings, toolbarBadge: nextVal };
            await Storage.saveSettings(state.settings);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });
    }

    // Webpage Floating Mini ETA Bar Controls (activeTab by default, optional all-sites auto-show)
    const OPTIONAL_ALL_SITES = ['http://*/*', 'https://*/*'];
    const floatingMode = document.getElementById('setting-floating-mode');
    const floatingThreshold = document.getElementById('setting-floating-threshold');
    const floatingPermStatus = document.getElementById('floating-perm-status');
    const floatingPermBtn = document.getElementById('floating-perm-btn');
    const floatingPermFeedback = document.getElementById('floating-perm-feedback');

    async function refreshFloatingPermUI() {
        if (!floatingPermStatus || !floatingPermBtn || !chrome.permissions?.contains) return;
        let hasPerm = false;
        try {
            hasPerm = await chrome.permissions.contains({ origins: OPTIONAL_ALL_SITES });
        } catch (_) {}
        floatingPermStatus.textContent = I18n.t(hasPerm ? 'floating.perm_auto' : 'floating.perm_ondemand');
        floatingPermBtn.style.display = 'inline-flex';
        floatingPermBtn.textContent = I18n.t(hasPerm ? 'floating.perm_revoke' : 'floating.perm_enable');
        floatingPermBtn.dataset.granted = hasPerm ? '1' : '0';
    }

    if (floatingPermBtn) {
        floatingPermBtn.addEventListener('click', async () => {
            if (floatingPermFeedback) floatingPermFeedback.textContent = '';
            const granted = floatingPermBtn.dataset.granted === '1';
            try {
                if (granted) {
                    await chrome.permissions.remove({ origins: OPTIONAL_ALL_SITES });
                } else {
                    const ok = await chrome.permissions.request({ origins: OPTIONAL_ALL_SITES });
                    if (!ok && floatingPermFeedback) {
                        floatingPermFeedback.textContent = I18n.t('floating.perm_denied');
                    }
                }
            } catch (_) {}
            await refreshFloatingPermUI();
            chrome.runtime.sendMessage({ action: 'syncFloatingScript' }).catch(() => {});
        });
    }

    if (floatingMode) {
        floatingMode.value = state.settings?.floatingWidget?.mode || 'off';
        refreshFloatingPermUI();
        floatingMode.addEventListener('change', async () => {
            if (floatingPermFeedback) floatingPermFeedback.textContent = '';
            let nextMode = floatingMode.value;
            if (nextMode !== 'off' && chrome.permissions?.contains && chrome.permissions?.request) {
                let hasPerm = false;
                try { hasPerm = await chrome.permissions.contains({ origins: OPTIONAL_ALL_SITES }); } catch (_) {}
                if (!hasPerm) {
                    try { hasPerm = await chrome.permissions.request({ origins: OPTIONAL_ALL_SITES }); } catch (_) {}
                    if (!hasPerm) {
                        nextMode = 'off';
                        floatingMode.value = 'off';
                        if (floatingPermFeedback) floatingPermFeedback.textContent = I18n.t('floating.perm_denied');
                    }
                }
            }
            state.settings = {
                ...state.settings,
                floatingWidget: { ...(state.settings.floatingWidget || {}), mode: nextMode }
            };
            await Storage.saveSettings(state.settings);
            await refreshFloatingPermUI();
            chrome.runtime.sendMessage({ action: 'syncFloatingScript' }).catch(() => {});
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });
    }
    if (floatingThreshold) {
        floatingThreshold.value = String(state.settings?.floatingWidget?.thresholdMinutes || 8);
        floatingThreshold.addEventListener('change', async () => {
            const min = Math.max(1, Math.min(30, Number(floatingThreshold.value) || 8));
            floatingThreshold.value = String(min);
            state.settings = {
                ...state.settings,
                floatingWidget: { ...(state.settings.floatingWidget || {}), thresholdMinutes: min }
            };
            await Storage.saveSettings(state.settings);
        });
    }

    // Templates & Race Groups buttons
    document.getElementById('sceneTemplatesBtn')?.addEventListener('click', openTemplatesModal);
    document.getElementById('manageRaceGroupsBtn')?.addEventListener('click', openRaceGroupsModal);

    // v1.5.0 Stealth skin & ETA count controls
    const stealthSkinSel = document.getElementById('setting-stealth-skin');
    if (stealthSkinSel) {
        stealthSkinSel.value = state.settings?.stealthSkin || 'notes';
        stealthSkinSel.addEventListener('change', async () => {
            state.settings = { ...state.settings, stealthSkin: stealthSkinSel.value };
            await Storage.saveSettings(state.settings);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });
    }
    const popupEtaCountSel = document.getElementById('setting-popup-eta-count');
    if (popupEtaCountSel) {
        popupEtaCountSel.value = String(state.settings?.popupEtaCount || 3);
        popupEtaCountSel.addEventListener('change', async () => {
            const count = Math.max(1, Math.min(3, Number(popupEtaCountSel.value) || 3));
            state.settings = { ...state.settings, popupEtaCount: count };
            await Storage.saveSettings(state.settings);
        });
    }

    // v1.4.0 Settings controls
    const stealthTitleInput = document.getElementById('setting-stealth-title');
    if (stealthTitleInput) {
        stealthTitleInput.value = state.settings?.stealthTitle || '';
        stealthTitleInput.addEventListener('input', async () => {
            state.settings = { ...state.settings, stealthTitle: stealthTitleInput.value.trim() };
            await Storage.saveSettings(state.settings);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });
    }
    const bindSimpleToggle = (id, key, defaultOn = true, sendSync = false) => {
        const el = document.getElementById(id);
        if (!el) return;
        const val = state.settings?.[key] !== undefined ? Boolean(state.settings[key]) : defaultOn;
        el.classList.toggle('active', val);
        el.addEventListener('click', async () => {
            const nextVal = !el.classList.contains('active');
            el.classList.toggle('active', nextVal);
            state.settings = { ...state.settings, [key]: nextVal };
            await Storage.saveSettings(state.settings);
            if (sendSync) chrome.runtime.sendMessage({ action: 'syncSceneBadge', forceRefresh: key === 'mergeJointRoutes', forceWeather: key === 'weatherEnabled' && nextVal }).catch(() => {});
        });
    };
    bindSimpleToggle('setting-silent-alerts', 'silentAlertsInStealth', true, false);
    bindSimpleToggle('setting-leave-cd', 'showLeaveCountdown', true, true);
    bindSimpleToggle('setting-merge-joint', 'mergeJointRoutes', true, true);
    bindSimpleToggle('setting-weather-enabled', 'weatherEnabled', true, true);
}

function localized(tc, en) {
    return I18n.getLang() === 'zh-HK' ? (tc || en || '') : (en || tc || '');
}

function regionLabel(region) {
    if (!region) return '';
    const key = `region.${region}`;
    const val = I18n.t(key);
    return val === key ? region : val;
}

function providerChip(provider) {
    const p = String(provider || 'kmb').toLowerCase();
    return `<span class="provider-chip ${escapeHtml(p)}">${escapeHtml(p.toUpperCase())}</span>`;
}

function favDisplayDest(fav) {
    return localized(fav.dest_tc, fav.dest_en) || fav.dest || '';
}

function favDisplayStop(fav) {
    return localized(fav.stopNameTc, fav.stopName) || fav.stopName || fav.stopId || '';
}

function switchTab(tabName) {
    elements.navTabs.forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    elements.tabPanes.forEach(pane => {
        pane.classList.toggle('active', pane.id === `${tabName}Tab`);
    });
}

function renderFavoriteRowHtml(fav) {
    const dest = favDisplayDest(fav);
    const stop = favDisplayStop(fav);
    const routeTitle = dest ? `${fav.route} → ${dest}` : fav.route;
    const title = fav.nickname ? `${fav.nickname} · ${routeTitle}` : routeTitle;
    return `
        <div class="favorite-item">
            <div class="list-content">
                <div class="list-title">${providerChip(fav.provider)}${escapeHtml(title)}</div>
                <div class="list-subtitle">${escapeHtml(stop)} (${escapeHtml(fav.stopId)})</div>
            </div>
            <div class="list-trailing">
                <button class="btn-secondary edit-fav-btn" data-id="${escapeHtml(fav.id)}">${escapeHtml(I18n.t('options.edit'))}</button>
            </div>
        </div>
    `;
}

function renderLiveContextBar() {
    const bar = document.getElementById('liveContextBar');
    if (!bar) return;
    const isZh = I18n.getLang() === 'zh-HK';
    const net = state.detectedContext?.network;
    const loc = state.detectedContext?.location;
    const weather = state.weatherCache;
    const hk = SceneEngine.getHkTimeParts();
    const resolved = SceneEngine.resolveScene(
        state.folders, state.favorites,
        { ...state.detectedContext, weather },
        null, { requireFavorites: false }
    );

    const netText = net?.ip
        ? `${escapeHtml(net.ip)}${net.org ? ` · ${escapeHtml(net.org)}` : ''}`
        : escapeHtml(I18n.t('scene.not_detected'));
    const locText = (loc && Number.isFinite(Number(loc.lat)))
        ? `${Number(loc.lat).toFixed(4)}, ${Number(loc.lng).toFixed(4)}`
        : escapeHtml(I18n.t('scene.not_detected'));
    const weatherText = weather
        ? escapeHtml(isZh ? weather.summaryTc : weather.summaryEn)
        : escapeHtml(I18n.t('scene.not_detected'));
    const weatherCls = weather?.isSevere ? 'weather-severe' : (weather?.isRaining || weather?.typhoonLevel > 0 ? 'weather-active' : '');
    const sceneText = resolved.scene
        ? `⚡ ${escapeHtml(resolved.scene.name)}`
        : escapeHtml(I18n.t('scene.none_active'));

    bar.innerHTML = `
        <span class="ctx-pill"><span class="ctx-label">🕒 HKT</span><span>${escapeHtml(hk.time)}</span></span>
        <span class="ctx-pill"><span class="ctx-label">🌐 ${escapeHtml(I18n.t('scene.current_network'))}</span><span id="ctxNetVal">${netText}</span></span>
        <span class="ctx-pill"><span class="ctx-label">📍 ${escapeHtml(I18n.t('scene.current_location'))}</span><span id="ctxLocVal">${locText}</span></span>
        <span class="ctx-pill ${weatherCls}"><span class="ctx-label">🌦 ${escapeHtml(I18n.t('scene.weather_now'))}</span><span id="ctxWeatherVal">${weatherText}</span></span>
        <span class="ctx-pill ${resolved.scene ? 'active-scene' : ''}"><span class="ctx-label">${escapeHtml(I18n.t('scene.active_now'))}</span><span>${sceneText}</span></span>
        <div class="ctx-actions">
            <button type="button" class="btn-secondary btn-xs" id="detectNetworkBtn">${escapeHtml(I18n.t('scene.detect_network'))}</button>
            <button type="button" class="btn-secondary btn-xs" id="detectLocationBtn">${escapeHtml(I18n.t('scene.detect_location'))}</button>
            <button type="button" class="btn-secondary btn-xs" id="refreshWeatherBtn">${escapeHtml(I18n.t('scene.refresh_weather'))}</button>
        </div>
    `;

    document.getElementById('refreshWeatherBtn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = I18n.t('scene.detecting');
        try {
            const w = await WeatherEngine.fetchWeather();
            state.weatherCache = w;
            await Storage.saveWeatherCache(w);
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
            renderFoldersAndFavorites();
        } catch (err) {
            btn.disabled = false;
            btn.textContent = orig;
            showCustomModal({ title: I18n.t('scene.weather_now'), message: escapeHtml(err.message), confirmText: I18n.t('modal.confirm') });
        }
    });

    document.getElementById('detectNetworkBtn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = I18n.t('scene.detecting');
        try {
            const network = await SceneEngine.detectPublicNetwork();
            state.detectedContext = await Storage.saveDetectedContext({ network });
            chrome.runtime.sendMessage({ action: 'syncSceneBadge', forceNetwork: false }).catch(() => {});
            renderFoldersAndFavorites();
        } catch (err) {
            btn.disabled = false;
            btn.textContent = orig;
            showCustomModal({ title: I18n.t('scene.current_network'), message: escapeHtml(err.message), confirmText: I18n.t('modal.confirm') });
        }
    });

    document.getElementById('detectLocationBtn')?.addEventListener('click', (e) => {
        const btn = e.currentTarget;
        if (!navigator.geolocation) return;
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = I18n.t('scene.detecting');
        navigator.geolocation.getCurrentPosition(async (pos) => {
            const location = {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracy: pos.coords.accuracy,
                updatedAt: Date.now()
            };
            state.detectedContext = await Storage.saveDetectedContext({ location });
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
            renderFoldersAndFavorites();
        }, (err) => {
            btn.disabled = false;
            btn.textContent = orig;
            showCustomModal({ title: I18n.t('scene.current_location'), message: escapeHtml(err.message), confirmText: I18n.t('modal.confirm') });
        }, { timeout: 6000, maximumAge: 60000 });
    });
}

function renderSceneTriggerPills(folder, isLive) {
    const isZh = I18n.getLang() === 'zh-HK';
    const pills = [];
    if (isLive) {
        pills.push(`<span class="trigger-pill live">⚡ ${escapeHtml(I18n.t('scene.auto_label'))}</span>`);
    }
    if (folder.weatherTrigger && folder.weatherTrigger !== 'none') {
        pills.push(`<span class="trigger-pill weather">🌧 ${escapeHtml(I18n.t(`scene.weather_${folder.weatherTrigger}`))}</span>`);
    }
    if (folder.networkRules?.enabled) {
        const netLabel = folder.networkRules.label || (folder.networkRules.ips || []).join(', ') || folder.networkRules.orgKeyword || I18n.t('scene.reason.network');
        pills.push(`<span class="trigger-pill net">🌐 ${escapeHtml(netLabel)}</span>`);
    }
    if (folder.locationRule?.enabled) {
        const locLabel = folder.locationRule.label || I18n.t('scene.reason.location');
        const radius = Number(folder.locationRule.radiusMeters) || 500;
        pills.push(`<span class="trigger-pill loc">📍 ${escapeHtml(locLabel)} · ${radius}m</span>`);
    }
    if (Number(folder.defaultWalkMinutes) > 0) {
        pills.push(`<span class="trigger-pill walk">🏃 ${Number(folder.defaultWalkMinutes)}${isZh ? '分步行' : 'm walk'}</span>`);
    }
    if (folder.autoStealth) {
        pills.push(`<span class="trigger-pill stealth">🕶️ ${escapeHtml(I18n.t('settings.stealth_mode'))}</span>`);
    }
    return pills.length ? `<div class="scene-triggers">${pills.join('')}</div>` : '';
}

function renderFoldersAndFavorites() {
    const container = elements.foldersAndFavoritesList;

    // Update folder counts first
    updateFolderCounts();
    renderLiveContextBar();

    const resolved = SceneEngine.resolveScene(
        state.folders, state.favorites,
        { ...state.detectedContext, weather: state.weatherCache },
        null, { requireFavorites: false }
    );

    // Get favorites not in any folder
    const unassignedFavorites = state.favorites.filter(fav => !fav.folder);

    if (state.folders.length === 0 && unassignedFavorites.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <p>${escapeHtml(I18n.t('options.no_folders'))}</p>
                <small>${escapeHtml(I18n.t('options.no_folders_desc'))}</small>
            </div>
        `;
        return;
    }

    let html = '';

    // Render folders with their favorites
    state.folders.forEach(folder => {
        const folderFavorites = state.favorites.filter(fav => fav.folder === folder.id);
        const isLive = resolved.scene?.id === folder.id;

        html += `
        <div class="folder-item" style="--folder-accent: ${escapeHtml(folder.color)}; --folder-tint: ${escapeHtml(folder.color)}20;">
            <div class="folder-header">
                <div class="folder-icon" style="color: ${escapeHtml(folder.color)};"><svg class="icon icon-lg" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-folder"/></svg></div>
                <div class="folder-info">
                    <div class="folder-name">${escapeHtml(folder.name)}</div>
                    <div class="folder-count">${escapeHtml(I18n.t('options.favorites_count', { count: folder.favoritesCount || 0 }))}</div>
                    <div class="folder-timeslot">${getFolderTimeslotDisplay(folder.timeslot)}</div>
                    ${renderSceneTriggerPills(folder, isLive)}
                </div>
                ${!folder.isDefault ? `
                <div class="folder-actions">
                    <button class="btn-secondary folder-edit-btn" data-folder-id="${escapeHtml(folder.id)}">${escapeHtml(I18n.t('options.edit'))}</button>
                    <button class="btn-danger folder-delete-btn" data-folder-id="${escapeHtml(folder.id)}">${escapeHtml(I18n.t('options.delete'))}</button>
                </div>
                ` : ''}
            </div>
        `;

        if (folderFavorites.length > 0) {
            html += '<div class="folder-favorites">';
            folderFavorites.forEach(fav => { html += renderFavoriteRowHtml(fav); });
            html += '</div>';
        }

        html += '</div>';
    });

    // Render unassigned favorites
    if (unassignedFavorites.length > 0) {
        html += `
        <div class="unassigned-favorites">
            <div class="unassigned-header">
                <div class="folder-icon" style="color: var(--text-secondary);"><svg class="icon icon-lg" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-file"/></svg></div>
                <div class="folder-info">
                    <div class="folder-name">${escapeHtml(I18n.t('options.unassigned'))}</div>
                    <div class="folder-count">${escapeHtml(I18n.t('options.favorites_count', { count: unassignedFavorites.length }))}</div>
                </div>
            </div>
            <div class="folder-favorites">
        `;

        unassignedFavorites.forEach(fav => { html += renderFavoriteRowHtml(fav); });

        html += '</div></div>';
    }

    container.innerHTML = html;

    // Attach event listeners
    container.querySelectorAll('.folder-edit-btn').forEach(btn => {
        btn.addEventListener('click', () => openFolderEditor(btn.dataset.folderId));
    });

    container.querySelectorAll('.folder-delete-btn').forEach(btn => {
        btn.addEventListener('click', () => deleteFolder(btn.dataset.folderId));
    });

    container.querySelectorAll('.edit-fav-btn').forEach(btn => {
        btn.addEventListener('click', () => handleEditFavorite(btn.dataset.id));
    });
}

// Backup includes all local application data and is validated before import.
async function handleExport() {
    const data = await ImportExport.exportAll();
    ImportExport.downloadJSON(data, `easyeta-backup-${new Date().toISOString().slice(0,10)}.json`);
}
async function handleImport() {
    const file = elements.importFile.files[0];
    if (!file) { alert(I18n.t('data.select_file')); return; }
    try {
        const data = await ImportExport.readJSONFile(file);
        await ImportExport.importData(data);
        alert(I18n.t('data.import_success'));
        location.reload();
    } catch (err) { alert(I18n.t('data.import_error', { message: err.message })); }
}

let ruleSearchTimer = null;
let ruleSearchSeq = 0;
let ruleStopsSeq = 0;

function renderRules() {
    const list = document.getElementById('rulesList');
    if (!list) return;
    if (!state.rules.length) {
        list.innerHTML = `<div class="empty-state"><p>${escapeHtml(I18n.t('rules.empty'))}</p><small>${escapeHtml(I18n.t('rules.empty_desc'))}</small></div>`;
        return;
    }
    list.innerHTML = state.rules.map(rule => {
        const statusText = rule.enabled ? I18n.t('rules.enabled') : I18n.t('rules.paused');
        const toggleText = rule.enabled ? I18n.t('rules.pause') : I18n.t('rules.enable');
        const etaText = rule.thresholdMinutes != null
            ? I18n.t('rules.eta_within', { min: Number(rule.thresholdMinutes) })
            : '';
        return `<div class="list-item rule-row" data-id="${escapeHtml(rule.id)}">
            <div class="list-content">
                <div class="list-title">${providerChip(rule.provider)}${escapeHtml(rule.name)}</div>
                <div class="list-subtitle">${escapeHtml(rule.route || '')} · ${escapeHtml(rule.stopName || rule.stopId || '')}${etaText ? ` · ${escapeHtml(etaText)}` : ''} · ${escapeHtml(statusText)}</div>
            </div>
            <div class="list-trailing">
                <button class="btn-secondary rule-test" data-id="${escapeHtml(rule.id)}">${escapeHtml(I18n.t('rules.test'))}</button>
                <button class="btn-secondary rule-edit" data-id="${escapeHtml(rule.id)}">${escapeHtml(I18n.t('rules.edit'))}</button>
                <button class="btn-secondary rule-toggle" data-id="${escapeHtml(rule.id)}">${escapeHtml(toggleText)}</button>
                <button class="btn-danger rule-delete" data-id="${escapeHtml(rule.id)}">${escapeHtml(I18n.t('rules.delete'))}</button>
            </div>
        </div>`;
    }).join('');
    list.querySelectorAll('.rule-test').forEach(btn => btn.onclick = () => testRuleFromOptions(btn.dataset.id));
    list.querySelectorAll('.rule-edit').forEach(btn => btn.onclick = () => openRuleEditor(btn.dataset.id));
    list.querySelectorAll('.rule-toggle').forEach(btn => btn.onclick = () => updateRule(btn.dataset.id, r => { r.enabled = !r.enabled; }));
    list.querySelectorAll('.rule-delete').forEach(btn => btn.onclick = () => {
        if (confirm(I18n.t('rules.delete_confirm'))) updateRule(btn.dataset.id, null);
    });
}

async function testRuleFromOptions(id) {
    const rule = state.rules.find(r => r.id === id);
    if (!rule) return;
    chrome.runtime.sendMessage({ action: 'testRule', rule }, (response) => {
        if (chrome.runtime.lastError || !response?.success) {
            const msg = chrome.runtime.lastError?.message || response?.error || 'Unknown error';
            showCustomModal({
                title: I18n.t('rules.test_result_title'),
                message: escapeHtml(I18n.t('options.test_failed', { message: msg })),
                confirmText: I18n.t('modal.confirm')
            });
            return;
        }
        const statusLine = response.shouldTrigger
            ? `<strong>${escapeHtml(I18n.t('rules.test_triggered'))}</strong>`
            : `<strong>${escapeHtml(I18n.t('rules.test_not_triggered'))}</strong>`;
        const schedLine = escapeHtml(response.withinSchedule ? I18n.t('rules.test_schedule_on') : I18n.t('rules.test_schedule_off'));
        const etaLine = response.context?.eta?.next != null
            ? escapeHtml(I18n.t('rules.test_eta_line', { min: response.context.eta.next, time: response.context.eta.time || '--:--' }))
            : escapeHtml(I18n.t('rules.test_no_eta'));

        showCustomModal({
            title: I18n.t('rules.test_result_title'),
            message: `${statusLine}<br><br>${etaLine}<br>${schedLine}`,
            confirmText: I18n.t('rules.send_preview'),
            cancelText: I18n.t('modal.cancel'),
            onConfirm: () => {
                chrome.runtime.sendMessage({ action: 'testRule', rule, sendPreviewNotification: true }, (previewRes) => {
                    if (chrome.runtime.lastError || !previewRes?.success) {
                        const msg = chrome.runtime.lastError?.message || previewRes?.error || 'Unknown error';
                        showCustomModal({
                            title: I18n.t('rules.test_result_title'),
                            message: escapeHtml(I18n.t('options.test_failed', { message: msg })),
                            confirmText: I18n.t('modal.confirm')
                        });
                    }
                });
            }
        });
    });
}

async function updateRule(id, edit) {
    state.rules = state.rules.filter(rule => {
        if (rule.id !== id) return true;
        if (edit) { edit(rule); return true; }
        return false;
    });
    await Storage.saveRules(state.rules);
    renderRules();
}

function formatVariantOption(v) {
    const prov = String(v._provider || '').toUpperCase();
    const reg = v._provider === 'gmb' && v.region ? ` [${regionLabel(v.region)}]` : '';
    const note = localized(v.note_tc, v.note_en);
    return `${prov}${reg} · ${localized(v.orig_tc, v.orig_en)} → ${localized(v.dest_tc, v.dest_en)}${note ? ` (${note})` : ''}`;
}

function setupRuleEvents() {
    const modal = document.getElementById('ruleEditor');
    modal.querySelector('.modal-header .close-btn').onclick = () => modal.classList.add('hidden');
    modal.addEventListener('click', e => { if (e.target === modal) modal.classList.add('hidden'); });
    const routeInput = document.getElementById('routeSearchInput');
    routeInput.addEventListener('input', e => {
        const results = document.getElementById('routeResults');
        const q = e.target.value.trim();
        clearTimeout(ruleSearchTimer);
        ruleSearchSeq++;
        results.innerHTML = '';
        if (!q) { results.classList.add('hidden'); return; }
        const seq = ruleSearchSeq;
        ruleSearchTimer = setTimeout(async () => {
            try {
                const hits = (await API.searchRoutes(q)).slice(0, 15);
                if (seq !== ruleSearchSeq) return;
                results.innerHTML = hits.map(h => `<button type="button" class="list-item rule-route-hit" data-route="${escapeHtml(h.route)}">${escapeHtml(h.route)} <small>${h.providers.map(p => escapeHtml(p.toUpperCase())).join(' · ')}</small></button>`).join('');
                results.classList.toggle('hidden', !hits.length);
                results.querySelectorAll('.rule-route-hit').forEach(btn => btn.onclick = async () => {
                    try {
                        const variants = await API.getRouteVariants(btn.dataset.route);
                        modal._variants = variants;
                        const select = document.getElementById('routeDirectionSelect');
                        select.innerHTML = variants.map((v, i) => `<option value="${i}">${escapeHtml(formatVariantOption(v))}</option>`).join('');
                        document.getElementById('route-dir-selection').classList.toggle('hidden', !variants.length);
                        routeInput.value = btn.dataset.route;
                        results.innerHTML = '';
                        results.classList.add('hidden');
                        await loadRuleStops();
                    } catch (error) {
                        results.textContent = `Could not load route: ${error.message}`;
                        results.classList.remove('hidden');
                    }
                });
            } catch (error) {
                if (seq !== ruleSearchSeq) return;
                results.textContent = `Search failed: ${error.message}`;
                results.classList.remove('hidden');
            }
        }, (typeof API !== 'undefined' && API.areRoutesWarm && API.areRoutesWarm()) ? 25 : 100);
    });
    document.getElementById('routeDirectionSelect').addEventListener('change', () => loadRuleStops());
    document.getElementById('finishStepBtn').onclick = saveRule;
    document.getElementById('nextStepBtn').onclick = () => {
        const cur = Number(document.querySelector('.wizard-step:not(.hidden)')?.id.split('-')[1]) || 1;
        setWizardStep(cur + 1);
    };
    document.getElementById('prevStepBtn').onclick = () => {
        const cur = Number(document.querySelector('.wizard-step:not(.hidden)')?.id.split('-')[1]) || 2;
        setWizardStep(cur - 1);
    };
}

function setWizardStep(step) {
    const modal = document.getElementById('ruleEditor');
    step = Math.max(1, Math.min(3, step));
    modal.querySelectorAll('.wizard-step').forEach((el, i) => el.classList.toggle('hidden', i !== step - 1));
    modal.querySelectorAll('.wizard-progress .step').forEach((el, i) => el.classList.toggle('active', i === step - 1));
    document.getElementById('prevStepBtn').classList.toggle('hidden', step === 1);
    document.getElementById('nextStepBtn').classList.toggle('hidden', step === 3);
    document.getElementById('finishStepBtn').classList.toggle('hidden', step !== 3);
    document.getElementById('finishStepBtn').disabled = document.getElementById('routeStopSelect').options.length === 0 || document.getElementById('routeStopSelect').disabled;
}

async function loadRuleStops(selectedStopId = null) {
    const seq = ++ruleStopsSeq;
    const modal = document.getElementById('ruleEditor');
    const variant = modal._variants?.[Number(document.getElementById('routeDirectionSelect').value)];
    const select = document.getElementById('routeStopSelect');
    if (!variant) {
        select.innerHTML = '';
        select.disabled = true;
        document.getElementById('nextStepBtn').disabled = true;
        document.getElementById('finishStepBtn').disabled = true;
        return;
    }
    select.innerHTML = `<option value="">${escapeHtml(I18n.t('wizard.loading_stops'))}</option>`;
    select.disabled = true;
    document.getElementById('nextStepBtn').disabled = true;
    document.getElementById('finishStepBtn').disabled = true;

    const stops = await API.getRouteStops(variant);
    if (seq !== ruleStopsSeq) return;
    modal._stops = stops;
    select.innerHTML = stops.map((stop, i) => `<option value="${i}">${escapeHtml(localized(stop.name_tc, stop.name_en))} · ${escapeHtml(localized(stop.name_en, stop.name_tc))}</option>`).join('');
    if (selectedStopId != null) {
        const matchIdx = stops.findIndex(s => String(s.id) === String(selectedStopId));
        if (matchIdx >= 0) select.value = String(matchIdx);
    }
    select.disabled = !stops.length;
    document.getElementById('nextStepBtn').disabled = !stops.length;
    document.getElementById('finishStepBtn').disabled = !stops.length;
}

async function openRuleEditor(ruleId = null) {
    const modal = document.getElementById('ruleEditor');
    const existing = ruleId ? state.rules.find(r => r.id === ruleId) : null;
    modal._editingRuleId = existing ? existing.id : null;
    modal._variants = [];
    modal._stops = [];
    modal.classList.remove('hidden');

    document.getElementById('wizardTitle').textContent = I18n.t(existing ? 'wizard.edit_title' : 'wizard.new_title');
    document.getElementById('finishStepBtn').textContent = I18n.t(existing ? 'wizard.save' : 'wizard.create');
    document.getElementById('routeResults').innerHTML = '';
    document.getElementById('routeResults').classList.add('hidden');
    document.getElementById('routeStopSelect').innerHTML = '';
    document.getElementById('routeStopSelect').disabled = true;
    document.getElementById('nextStepBtn').disabled = true;

    const msgInput = document.getElementById('customRuleMessage');
    if (existing) {
        document.getElementById('routeSearchInput').value = existing.route || '';
        document.getElementById('finalRuleName').value = existing.name || '';
        if (msgInput) {
            const firstNotif = existing.actions?.find(a => a.type === 'notification');
            msgInput.value = firstNotif?.message || '';
        }
        const threshold = existing.thresholdMinutes ?? 5;
        if (threshold === 1) {
            document.getElementById('trig-arrive').checked = true;
            document.getElementById('triggerMinutes').value = '1';
        } else {
            document.getElementById('trig-eta').checked = true;
            document.getElementById('triggerMinutes').value = String(threshold);
        }
        document.getElementById('startTime').value = existing.schedule?.startTime || '00:00';
        document.getElementById('endTime').value = existing.schedule?.endTime || '23:59';
        const days = new Set(existing.schedule?.days || [0, 1, 2, 3, 4, 5, 6]);
        document.querySelectorAll('#step-3 .days-selector input').forEach(cb => {
            cb.checked = days.has(Number(cb.value));
        });
        setWizardStep(1);
        if (existing.route) {
            try {
                const variants = await API.getRouteVariants(existing.route);
                modal._variants = variants;
                const dirSelect = document.getElementById('routeDirectionSelect');
                dirSelect.innerHTML = variants.map((v, i) => `<option value="${i}">${escapeHtml(formatVariantOption(v))}</option>`).join('');
                const matchIdx = variants.findIndex(v =>
                    v._provider === existing.provider &&
                    String(v.dir) === String(existing.dir) &&
                    (!existing.route_id || String(v.route_id) === String(existing.route_id))
                );
                if (matchIdx >= 0) dirSelect.value = String(matchIdx);
                document.getElementById('route-dir-selection').classList.toggle('hidden', !variants.length);
                await loadRuleStops(existing.stopId);
            } catch (_) {
                document.getElementById('route-dir-selection').classList.add('hidden');
            }
        }
    } else {
        document.getElementById('routeSearchInput').value = '';
        document.getElementById('route-dir-selection').classList.add('hidden');
        document.getElementById('finalRuleName').value = '';
        if (msgInput) msgInput.value = '';
        document.getElementById('trig-eta').checked = true;
        document.getElementById('triggerMinutes').value = '5';
        document.getElementById('startTime').value = '00:00';
        document.getElementById('endTime').value = '23:59';
        document.querySelectorAll('#step-3 .days-selector input').forEach(cb => { cb.checked = true; });
        setWizardStep(1);
    }
}

async function saveRule() {
    const modal = document.getElementById('ruleEditor');
    const variant = modal._variants?.[Number(document.getElementById('routeDirectionSelect').value)];
    const stop = modal._stops?.[Number(document.getElementById('routeStopSelect').value)];
    if (!variant || !stop) return;
    const thresholdMinutes = document.querySelector('input[name="triggerType"]:checked')?.value === 'arriving'
        ? 1
        : Number(document.getElementById('triggerMinutes').value);
    const startTime = document.getElementById('startTime').value;
    const endTime = document.getElementById('endTime').value;
    const days = [...document.querySelectorAll('#step-3 .days-selector input:checked')].map(input => Number(input.value));
    if (!days.length || !startTime || !endTime) {
        alert(I18n.t('wizard.invalid_schedule'));
        return;
    }
    const stopDisplay = localized(stop.name_tc, stop.name_en);
    const name = document.getElementById('finalRuleName').value.trim() || `${variant.route} at ${stopDisplay}`;
    const customMsg = (document.getElementById('customRuleMessage')?.value || '').trim();
    const message = customMsg || `{{eta.next}} min at {{stopName}}`;
    const editingId = modal._editingRuleId;
    const prev = editingId ? state.rules.find(r => r.id === editingId) : null;

    const rule = {
        id: prev ? prev.id : crypto.randomUUID(),
        name,
        type: 'conditional',
        mode: 'visual',
        enabled: prev ? prev.enabled : true,
        provider: variant._provider,
        route: variant.route,
        dir: variant.dir,
        service_type: variant.service_type,
        ...(variant.service_types ? { service_types: variant.service_types } : {}),
        route_id: variant.route_id,
        region: variant.region,
        stopId: stop.id,
        stopSeq: stop.seq,
        stopName: stopDisplay,
        thresholdMinutes,
        schedule: { days, startTime, endTime },
        conditions: { operator: 'AND', rules: [{ field: 'eta', target: 'next_bus', operator: '<=', value: thresholdMinutes }] },
        actions: [{ type: 'notification', title: `${variant.route} bus approaching`, message, sound: true }],
        createdAt: prev?.createdAt || new Date().toISOString(),
        ...(prev?.lastTriggered ? { lastTriggered: prev.lastTriggered } : {}),
        ...(prev?.triggerCount ? { triggerCount: prev.triggerCount } : {}),
        updatedAt: new Date().toISOString()
    };

    const validation = RuleEngine.validateRule(rule);
    if (!validation.valid) { alert(validation.errors.join('\n')); return; }

    if (prev) {
        const idx = state.rules.findIndex(r => r.id === prev.id);
        state.rules[idx] = rule;
    } else {
        state.rules.push(rule);
    }
    await Storage.saveRules(state.rules);
    modal._editingRuleId = null;
    modal.classList.add('hidden');
    renderRules();
}

async function handleClearAll() {
    const check = prompt(I18n.t('data.clear_confirm'));
    if (check === 'DELETE') {
        await chrome.storage.local.clear();
        await chrome.storage.sync.clear();
        await chrome.storage.local.set({ settings: Storage.getDefaultSettings() });
        alert(I18n.t('data.clear_success'));
        location.reload();
    }
}

async function handleTestNotification() {
    const statusEl = document.getElementById('testNotificationStatus');
    if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.remove('error');
    }

    const testAction = {
        type: 'notification',
        title: 'EasyETA Test Notification',
        message: 'This is a test notification from EasyETA_HK. If you see this, notifications are working!',
        sound: true,
        priority: 'normal'
    };

    const testContext = {
        currentTime: {
            hour: new Date().getHours(),
            minute: new Date().getMinutes(),
            day: new Date().getDay()
        }
    };

    chrome.runtime.sendMessage({
        action: 'testNotification',
        notificationAction: testAction,
        context: testContext
    }, (response) => {
        if (!statusEl) return;
        if (chrome.runtime.lastError || !response?.success) {
            const msg = chrome.runtime.lastError?.message || response?.error || 'Unknown error';
            statusEl.textContent = I18n.t('options.test_failed', { message: msg });
            statusEl.classList.add('error');
        } else {
            statusEl.textContent = I18n.t('options.test_sent');
            setTimeout(() => { statusEl.textContent = ''; }, 4000);
        }
    });
}

async function updateStorageInfo() {
    const bytes = await new Promise(resolve => chrome.storage.local.getBytesInUse(null, resolve));
    elements.storageInfo.textContent = I18n.t('options.storage_used', { size: (bytes / 1024).toFixed(2) });
}
function escapeHtml(text) { if (text == null) return ''; return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;"); }

function updateFolderCounts() {
    state.folders.forEach(folder => {
        folder.favoritesCount = state.favorites.filter(fav => fav.folder === folder.id).length;
    });
}

async function handleEditFavorite(id) {
    const fav = state.favorites.find(f => f.id === id);
    if (!fav) return;

    const folderOptions = state.folders.map(folder =>
        `<option value="${escapeHtml(folder.id)}" ${fav.folder === folder.id ? 'selected' : ''}>${escapeHtml(folder.name)}</option>`
    ).join('');
    const dest = favDisplayDest(fav);
    const stop = favDisplayStop(fav);
    const routeTitle = dest ? `${fav.route} → ${dest}` : fav.route;

    const otherFavOptions = state.favorites
        .filter(f => f.id !== fav.id)
        .map(f => {
            const lbl = `${f.route} · ${f.nickname || favDisplayStop(f)}`;
            return `<option value="${escapeHtml(f.id)}" ${fav.transferToFavId === f.id ? 'selected' : ''}>${escapeHtml(lbl)}</option>`;
        }).join('');

    const modalHtml = `
        <div id="favoriteModal" class="modal" style="display: flex;">
            <div class="modal-content" style="max-width: 440px;">
                <div class="modal-header">
                    <h3 class="modal-title">${escapeHtml(I18n.t('options.edit_favorite'))}</h3>
                    <button class="close-btn" id="favoriteCloseBtn">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="favorite-info" style="margin-bottom: 16px; padding: 14px 16px; background: var(--surface-alt); border: 1px solid var(--separator-color); border-radius: 16px;">
                        <div style="font-weight: 600; margin-bottom: 5px;">${providerChip(fav.provider)}${escapeHtml(routeTitle)}</div>
                        <div style="color: var(--text-secondary); font-size: 14px;">${escapeHtml(stop)}</div>
                    </div>

                    <div class="form-group" style="margin-bottom: 12px;">
                        <label for="favoriteNicknameInput" style="display: block; margin-bottom: 6px; font-weight: 500;">${escapeHtml(I18n.t('fav.nickname'))}</label>
                        <input type="text" id="favoriteNicknameInput" class="form-input" maxlength="40" value="${escapeHtml(fav.nickname || '')}" placeholder="${escapeHtml(I18n.t('fav.nickname_placeholder'))}" style="width: 100%;">
                    </div>

                    <div class="scene-grid-2" style="margin-bottom: 12px;">
                        <div class="form-group" style="margin-bottom: 0;">
                            <label for="favoriteFolderSelect" style="display: block; margin-bottom: 6px; font-weight: 500;">${escapeHtml(I18n.t('options.folder'))}</label>
                            <select id="favoriteFolderSelect" class="form-select" style="width: 100%;">
                                <option value="" ${!fav.folder ? 'selected' : ''}>${escapeHtml(I18n.t('options.no_folder'))}</option>
                                ${folderOptions}
                            </select>
                        </div>
                        <div class="form-group" style="margin-bottom: 0;">
                            <label for="favoriteWalkInput" style="display: block; margin-bottom: 6px; font-weight: 500;">${escapeHtml(I18n.t('walk.label'))}</label>
                            <input type="number" id="favoriteWalkInput" class="form-input" min="0" max="60" value="${fav.walkMinutes != null ? escapeHtml(String(fav.walkMinutes)) : ''}" placeholder="7">
                        </div>
                    </div>

                    <div class="scene-rule-box" style="margin-top: 8px; padding: 12px;">
                        <div style="font-size: 12.5px; font-weight: 700; margin-bottom: 8px;">⇄ ${escapeHtml(I18n.t('transfer.title'))}</div>
                        <div class="scene-grid-2">
                            <div class="form-group" style="margin-bottom: 0;">
                                <label for="favTransferTo" class="form-label">${escapeHtml(I18n.t('transfer.to'))}</label>
                                <select id="favTransferTo" class="form-select">
                                    <option value="">${escapeHtml(I18n.t('transfer.none'))}</option>
                                    ${otherFavOptions}
                                </select>
                            </div>
                            <div class="form-group" style="margin-bottom: 0;">
                                <label for="favTransferMin" class="form-label">${escapeHtml(I18n.t('transfer.ride_min'))}</label>
                                <input type="number" id="favTransferMin" class="form-input" min="1" max="120" value="${fav.transferRideMinutes ? escapeHtml(String(fav.transferRideMinutes)) : ''}" placeholder="25">
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn-danger" id="favoriteDeleteBtn">${escapeHtml(I18n.t('options.remove_favorite'))}</button>
                    <div style="flex: 1;"></div>
                    <button class="btn-secondary" id="favoriteCancelBtn">${escapeHtml(I18n.t('options.cancel'))}</button>
                    <button class="btn-primary" id="favoriteSaveBtn">${escapeHtml(I18n.t('options.save_changes'))}</button>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const modal = document.getElementById('favoriteModal');

    // Event listeners
    document.getElementById('favoriteCloseBtn').addEventListener('click', () => modal.remove());
    document.getElementById('favoriteCancelBtn').addEventListener('click', () => modal.remove());

    document.getElementById('favoriteSaveBtn').addEventListener('click', async () => {
        const newFolderId = document.getElementById('favoriteFolderSelect').value;
        const nickname = document.getElementById('favoriteNicknameInput').value.trim();
        const walkRaw = document.getElementById('favoriteWalkInput').value.trim();
        const transferTo = document.getElementById('favTransferTo').value;
        const transferMinRaw = document.getElementById('favTransferMin').value.trim();
        fav.folder = newFolderId || undefined;
        fav.nickname = nickname;
        fav.walkMinutes = walkRaw !== '' ? Math.max(0, Math.min(60, Number(walkRaw))) : undefined;
        fav.transferToFavId = transferTo || '';
        fav.transferRideMinutes = transferTo && transferMinRaw !== '' ? Math.max(1, Math.min(120, Number(transferMinRaw))) : undefined;
        await Storage.saveFavorites(state.favorites);
        updateFolderCounts();
        renderFoldersAndFavorites();
        modal.remove();

        chrome.runtime.sendMessage({ action: 'refreshFavourites' }).catch(() => {});
    });

    document.getElementById('favoriteDeleteBtn').addEventListener('click', async () => {
        if (confirm(I18n.t('options.remove_favorite') + '?')) {
            state.favorites = state.favorites.filter(f => f.id !== id);
            await Storage.saveFavorites(state.favorites);
            updateFolderCounts();
            renderFoldersAndFavorites();
            modal.remove();

            chrome.runtime.sendMessage({ action: 'refreshFavourites' }).catch(() => {});
        }
    });

    // Close on backdrop click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    });
}

// --- FOLDER MANAGEMENT ---

function getFolderTimeslotDisplay(timeslot) {
    if (!timeslot) {
        return `<span class="timeslot-none">${I18n.t('timeslot.none')}</span>`;
    }

    if (timeslot.perday) {
        // For per-day timeslots, calculate the maximum time range
        const dayEntries = Object.entries(timeslot.perday);
        
        if (dayEntries.length === 0) {
            return `<span class="timeslot-none">${I18n.t('timeslot.no_config')}</span>`;
        }
        
        // Find the earliest start time and latest end time across all days
        let earliestStart = '23:59';
        let latestEnd = '00:00';
        
        dayEntries.forEach(([, times]) => {
            if (times.start < earliestStart) earliestStart = times.start;
            if (times.end > latestEnd) latestEnd = times.end;
        });
        
        const dayNames = dayEntries.map(([day]) => day.charAt(0).toUpperCase() + day.slice(1, 3));
        
        return `<div class="timeslot-display">
            <div class="timeslot-text">${dayNames.join(', ')}: ${earliestStart} - ${latestEnd} ${I18n.t('timeslot.max_range')}</div>
            <div class="timeslot-visual">${createTimeslotVisual(earliestStart, latestEnd)}</div>
        </div>`;
    } else {
        // Single timeslot
        const dayNames = timeslot.days.map(day => {
            const dayMap = { 'monday': 'Mon', 'tuesday': 'Tue', 'wednesday': 'Wed', 'thursday': 'Thu', 'friday': 'Fri', 'saturday': 'Sat', 'sunday': 'Sun' };
            return dayMap[day] || day.charAt(0).toUpperCase() + day.slice(1, 3);
        });
        return `<div class="timeslot-display">
            <div class="timeslot-text">${dayNames.join(', ')}: ${timeslot.startTime} - ${timeslot.endTime}</div>
            <div class="timeslot-visual">${createTimeslotVisual(timeslot.startTime, timeslot.endTime)}</div>
        </div>`;
    }
}

function createTimeslotVisual(startTime, endTime) {
    if (!startTime || !endTime) {
        return '<div class="timeslot-bar empty"></div>';
    }

    // Convert times to minutes since midnight
    const startMinutes = timeToMinutes(startTime);
    const endMinutes = timeToMinutes(endTime);
    const totalMinutes = 24 * 60;

    // Calculate position and width as percentages
    const startPercent = (startMinutes / totalMinutes) * 100;
    const widthPercent = ((endMinutes - startMinutes) / totalMinutes) * 100;

    return `<div class="timeslot-bar">
        <div class="timeslot-fill" style="left: ${startPercent}%; width: ${widthPercent}%"></div>
    </div>`;
}

function timeToMinutes(time) {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
}



function readSceneExtrasFromModal() {
    const netEnabled = Boolean(document.getElementById('sceneNetEnabled')?.checked);
    const netLabel = (document.getElementById('sceneNetLabel')?.value || '').trim();
    const netIps = SceneEngine.normalizeIpList(document.getElementById('sceneNetIps')?.value || '');
    const netOrg = (document.getElementById('sceneNetOrg')?.value || '').trim();
    const networkRules = (netEnabled || netIps.length || netOrg || netLabel) ? {
        enabled: netEnabled,
        label: netLabel,
        ips: netIps,
        orgKeyword: netOrg
    } : null;

    const locEnabled = Boolean(document.getElementById('sceneLocEnabled')?.checked);
    const locLabel = (document.getElementById('sceneLocLabel')?.value || '').trim();
    const locLatRaw = document.getElementById('sceneLocLat')?.value;
    const locLngRaw = document.getElementById('sceneLocLng')?.value;
    const locLat = locLatRaw !== '' && locLatRaw != null ? Number(locLatRaw) : NaN;
    const locLng = locLngRaw !== '' && locLngRaw != null ? Number(locLngRaw) : NaN;
    const radiusMeters = Number(document.getElementById('sceneLocRadius')?.value) || 500;
    const locationRule = (locEnabled || (Number.isFinite(locLat) && Number.isFinite(locLng))) ? {
        enabled: locEnabled,
        label: locLabel,
        lat: Number.isFinite(locLat) ? locLat : null,
        lng: Number.isFinite(locLng) ? locLng : null,
        radiusMeters
    } : null;

    const autoStealth = Boolean(document.getElementById('sceneAutoStealth')?.checked);
    const badgeSel = document.getElementById('sceneBadgeTarget')?.value || 'soonest';
    const badgeMode = (badgeSel === 'soonest' || badgeSel === 'first' || badgeSel === 'race') ? badgeSel : 'specific';
    const badgeFavId = badgeMode === 'specific' ? badgeSel : '';
    const weatherTrigger = document.getElementById('sceneWeatherTrigger')?.value || 'none';
    const walkRaw = document.getElementById('sceneDefaultWalk')?.value;
    const defaultWalkMinutes = walkRaw !== '' && walkRaw != null ? Math.max(0, Math.min(60, Number(walkRaw))) : 0;

    return { networkRules, locationRule, autoStealth, badgeMode, badgeFavId, weatherTrigger, defaultWalkMinutes };
}

function openFolderEditor(folderId = null) {
    const folder = folderId ? state.folders.find(f => f.id === folderId) : null;
    const isZh = I18n.getLang() === 'zh-HK';
    
    const name = folder ? folder.name : '';
    const color = folder ? folder.color : '#0A66FF';
    const currentTimeslot = folder ? folder.timeslot : null;
    const net = folder?.networkRules || {};
    const loc = folder?.locationRule || {};
    const sceneFavs = folder ? state.favorites.filter(f => f.folder === folder.id) : [];
    const badgeCurrentVal = folder?.badgeFavId || folder?.badgeMode || 'soonest';
    
    const dayLabels = {
        monday: I18n.t('day.mon'), tuesday: I18n.t('day.tue'), wednesday: I18n.t('day.wed'),
        thursday: I18n.t('day.thu'), friday: I18n.t('day.fri'), saturday: I18n.t('day.sat'), sunday: I18n.t('day.sun')
    };
    const daysCheckboxes = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(day => {
        const isChecked = (currentTimeslot && currentTimeslot.days && currentTimeslot.days.includes(day)) ||
                         (currentTimeslot && currentTimeslot.perday && currentTimeslot.perday[day]);
        return `
        <label class="day-checkbox">
            <input type="checkbox" value="${day}" ${isChecked ? 'checked' : ''}>
            <span class="day-label">${escapeHtml(dayLabels[day] || day)}</span>
        </label>
        `;
    }).join('');

    const presetOptions = SceneEngine.HK_LOCATION_PRESETS.map(p =>
        `<option value="${escapeHtml(p.id)}">${escapeHtml(isZh ? `${p.name_tc} (${p.name_en})` : `${p.name_en} (${p.name_tc})`)}</option>`
    ).join('');

    const badgeOptions = `
        <option value="soonest" ${badgeCurrentVal === 'soonest' ? 'selected' : ''}>${escapeHtml(I18n.t('scene.badge_soonest'))}</option>
        <option value="race" ${badgeCurrentVal === 'race' ? 'selected' : ''}>${escapeHtml(I18n.t('scene.badge_race'))}</option>
        <option value="first" ${badgeCurrentVal === 'first' ? 'selected' : ''}>${escapeHtml(I18n.t('scene.badge_first'))}</option>
        ${sceneFavs.map(f => {
            const label = f.nickname ? `${f.route} · ${f.nickname}` : `${f.route} · ${localized(f.stopNameTc, f.stopName)}`;
            return `<option value="${escapeHtml(f.id)}" ${badgeCurrentVal === f.id ? 'selected' : ''}>${escapeHtml(label)}</option>`;
        }).join('')}
    `;
    const wt = folder?.weatherTrigger || 'none';
    const weatherOpts = ['none', 'any_rain', 'amber_rain', 'red_black_rain', 't1_plus', 't3_plus', 't8_plus', 'red_black_rain_or_t3', 'thunderstorm']
        .map(k => `<option value="${k}" ${wt === k ? 'selected' : ''}>${escapeHtml(I18n.t(`scene.weather_${k}`))}</option>`).join('');
    
    const title = folder ? (isZh ? '編輯智能場景' : 'Edit Smart Scene') : (isZh ? '新增智能場景' : 'Add Smart Scene');
    
    const modalHtml = `
        <div class="modal-content scene-modal-content">
            <div class="modal-header">
                <h3 class="modal-title">${escapeHtml(title)}</h3>
                <button class="close-btn" id="folderCloseBtn">&times;</button>
            </div>
            <div class="modal-body">
                <div class="scene-grid-2">
                    <div class="form-group">
                        <label class="form-label">${escapeHtml(I18n.t('folder.name'))}</label>
                        <input type="text" class="form-input" id="folderName" value="${escapeHtml(name)}" placeholder="${escapeHtml(I18n.t('folder.name_placeholder'))}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">${escapeHtml(I18n.t('folder.color'))}</label>
                        <input type="color" id="folderColor" value="${escapeHtml(color)}" style="width: 100%; height: 40px; border-radius: 12px; border: 1px solid var(--separator-color); padding: 2px; background: var(--surface-alt); cursor: pointer;">
                    </div>
                </div>

                <!-- Network Auto-Switch -->
                <div class="scene-rule-box">
                    <div class="scene-rule-head">
                        <span class="scene-rule-title">🌐 ${escapeHtml(I18n.t('scene.network_title'))}</span>
                        <label class="scene-checkbox-row">
                            <input type="checkbox" id="sceneNetEnabled" ${net.enabled ? 'checked' : ''}>
                            <span>${escapeHtml(I18n.t('scene.network_enable'))}</span>
                        </label>
                    </div>
                    <div id="sceneNetFields" class="scene-rule-fields ${net.enabled ? '' : 'hidden'}">
                        <div class="scene-grid-2">
                            <div class="form-group">
                                <label class="form-label">${escapeHtml(I18n.t('scene.network_label'))}</label>
                                <input type="text" class="form-input" id="sceneNetLabel" value="${escapeHtml(net.label || '')}" placeholder="${escapeHtml(I18n.t('scene.network_label_ph'))}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">${escapeHtml(I18n.t('scene.isp_keyword'))}</label>
                                <input type="text" class="form-input" id="sceneNetOrg" value="${escapeHtml(net.orgKeyword || '')}" placeholder="${escapeHtml(I18n.t('scene.isp_keyword_ph'))}">
                            </div>
                        </div>
                        <div class="form-group">
                            <label class="form-label">${escapeHtml(I18n.t('scene.network_ips'))}</label>
                            <input type="text" class="form-input" id="sceneNetIps" value="${escapeHtml((net.ips || []).join(', '))}" placeholder="${escapeHtml(I18n.t('scene.network_ips_ph'))}">
                            <div class="quick-btn-row">
                                <button type="button" class="btn-secondary btn-xs" id="btnUseMySubnet">⚡ ${escapeHtml(I18n.t('scene.use_my_subnet'))}</button>
                                <button type="button" class="btn-secondary btn-xs" id="btnUseMyIp">${escapeHtml(I18n.t('scene.use_my_ip'))}</button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Location Geofence -->
                <div class="scene-rule-box">
                    <div class="scene-rule-head">
                        <span class="scene-rule-title">📍 ${escapeHtml(I18n.t('scene.location_title'))}</span>
                        <label class="scene-checkbox-row">
                            <input type="checkbox" id="sceneLocEnabled" ${loc.enabled ? 'checked' : ''}>
                            <span>${escapeHtml(I18n.t('scene.location_enable'))}</span>
                        </label>
                    </div>
                    <div id="sceneLocFields" class="scene-rule-fields ${loc.enabled ? '' : 'hidden'}">
                        <div class="scene-grid-2">
                            <div class="form-group">
                                <label class="form-label">${escapeHtml(I18n.t('scene.hk_preset'))}</label>
                                <select class="form-select" id="sceneLocPreset">
                                    <option value="">${escapeHtml(I18n.t('scene.choose_preset'))}</option>
                                    ${presetOptions}
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label">${escapeHtml(I18n.t('scene.location_label'))}</label>
                                <input type="text" class="form-input" id="sceneLocLabel" value="${escapeHtml(loc.label || '')}" placeholder="${escapeHtml(I18n.t('scene.location_label_ph'))}">
                            </div>
                        </div>
                        <div class="scene-grid-3">
                            <div class="form-group">
                                <label class="form-label">Lat</label>
                                <input type="number" step="0.0001" class="form-input" id="sceneLocLat" value="${loc.lat != null && Number.isFinite(Number(loc.lat)) ? escapeHtml(String(loc.lat)) : ''}" placeholder="22.2819">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Lng</label>
                                <input type="number" step="0.0001" class="form-input" id="sceneLocLng" value="${loc.lng != null && Number.isFinite(Number(loc.lng)) ? escapeHtml(String(loc.lng)) : ''}" placeholder="114.1581">
                            </div>
                            <div class="form-group">
                                <label class="form-label">${escapeHtml(I18n.t('scene.radius'))}</label>
                                <select class="form-select" id="sceneLocRadius">
                                    ${[...new Set([200, 400, 500, 600, 800, 1000, 2000, Number(loc.radiusMeters) || 500])].sort((a, b) => a - b).map(r => `<option value="${r}" ${(Number(loc.radiusMeters) || 500) === r ? 'selected' : ''}>${r}m</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="quick-btn-row">
                            <button type="button" class="btn-secondary btn-xs" id="btnUseMyLoc">📍 ${escapeHtml(I18n.t('scene.use_my_location'))}</button>
                        </div>
                    </div>
                </div>

                <!-- Schedule (optional) -->
                <div class="scene-rule-box">
                    <div class="scene-rule-head">
                        <span class="scene-rule-title">🕒 ${escapeHtml(I18n.t('scene.schedule_title'))}</span>
                        <div class="toggle-container">
                            <button type="button" id="usePerDayTimes" class="toggle-btn">
                                <span class="toggle-slider"></span>
                            </button>
                            <span style="font-size:12px;color:var(--text-secondary);">${escapeHtml(I18n.t('folder.per_day'))}</span>
                        </div>
                    </div>
                    <div class="form-group">
                        <div id="folderDaysContainer">${daysCheckboxes}</div>
                    </div>
                    <div id="perDayTimesContainer" style="display:none;">
                        <div class="per-day-times"></div>
                    </div>
                    <div class="form-group" id="singleTimeGroup">
                        <div class="time-range-selector">
                            <div class="time-inputs">
                                <select id="folderStartTime" class="form-select inline-select">
                                    ${generateTimeOptions(currentTimeslot ? currentTimeslot.startTime : '08:00')}
                                </select>
                                <input type="time" id="customStartTime" style="display:none; margin-left: 10px;">
                                <span class="time-separator">${escapeHtml(I18n.t('wizard.to'))}</span>
                                <select id="folderEndTime" class="form-select inline-select">
                                    ${generateTimeOptions(currentTimeslot ? currentTimeslot.endTime : '18:00')}
                                </select>
                                <input type="time" id="customEndTime" style="display:none; margin-left: 10px;">
                            </div>
                        </div>
                    </div>
                </div>

                <!-- HKO Weather & Default Walk Time -->
                <div class="scene-rule-box">
                    <div class="scene-grid-2">
                        <div class="form-group" style="margin-bottom:0;">
                            <label class="form-label">🌧 ${escapeHtml(I18n.t('scene.weather_title'))}</label>
                            <select class="form-select" id="sceneWeatherTrigger">${weatherOpts}</select>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label class="form-label">🏃 ${escapeHtml(I18n.t('scene.default_walk'))}</label>
                            <input type="number" class="form-input" id="sceneDefaultWalk" min="0" max="60" value="${Number(folder?.defaultWalkMinutes) > 0 ? escapeHtml(String(folder.defaultWalkMinutes)) : ''}" placeholder="0">
                            <small class="form-help" style="display:block;margin-top:4px;">${escapeHtml(I18n.t('scene.default_walk_hint'))}</small>
                        </div>
                    </div>
                </div>

                <!-- Stealth & Toolbar Badge -->
                <div class="scene-rule-box">
                    <div class="scene-grid-2">
                        <label class="scene-checkbox-row">
                            <input type="checkbox" id="sceneAutoStealth" ${folder?.autoStealth ? 'checked' : ''}>
                            <span>🕶️ ${escapeHtml(I18n.t('scene.auto_stealth'))}</span>
                        </label>
                        <div class="form-group" style="margin-bottom:0;">
                            <label class="form-label">${escapeHtml(I18n.t('scene.badge_target'))}</label>
                            <select class="form-select" id="sceneBadgeTarget">${badgeOptions}</select>
                        </div>
                    </div>
                </div>

                <small class="form-help" style="display:block;margin-top:12px;">${escapeHtml(I18n.t('scene.help'))}</small>
            </div>
            <div class="modal-footer">
                <button class="btn-secondary" id="folderCancelBtn">${escapeHtml(I18n.t('options.cancel'))}</button>
                <button class="btn-primary" id="folderSaveBtn" data-folder-id="${escapeHtml(folderId || '')}">${escapeHtml(I18n.t('options.save'))}</button>
            </div>
        </div>
    `;
    
    const modal = document.createElement('div');
    modal.id = 'folderModal';
    modal.className = 'modal';
    modal.innerHTML = modalHtml;
    document.body.appendChild(modal);
    modal.style.display = 'flex';
    
    updateClockMarkers();
    
    modal.querySelector('#folderCloseBtn').addEventListener('click', closeFolderEditor);
    modal.querySelector('#folderCancelBtn').addEventListener('click', closeFolderEditor);
    modal.querySelector('#folderSaveBtn').addEventListener('click', () => {
        const fid = modal.querySelector('#folderSaveBtn').dataset.folderId;
        if (fid) updateFolder(fid);
        else createFolder();
    });

    // Toggle network & location sections
    modal.querySelector('#sceneNetEnabled').addEventListener('change', (e) => {
        modal.querySelector('#sceneNetFields').classList.toggle('hidden', !e.target.checked);
    });
    modal.querySelector('#sceneLocEnabled').addEventListener('change', (e) => {
        modal.querySelector('#sceneLocFields').classList.toggle('hidden', !e.target.checked);
    });

    // Quick-fill current network buttons
    const fillNetwork = async (useSubnet) => {
        const btn = modal.querySelector(useSubnet ? '#btnUseMySubnet' : '#btnUseMyIp');
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = I18n.t('scene.detecting');
        try {
            const netInfo = state.detectedContext?.network?.ip
                ? state.detectedContext.network
                : await SceneEngine.detectPublicNetwork();
            state.detectedContext = await Storage.saveDetectedContext({ network: netInfo });
            const val = useSubnet ? SceneEngine.toSubnetWildcard(netInfo.ip) : netInfo.ip;
            const ipsInput = modal.querySelector('#sceneNetIps');
            const existing = SceneEngine.normalizeIpList(ipsInput.value);
            if (!existing.includes(val)) existing.push(val);
            ipsInput.value = existing.join(', ');
            if (netInfo.org && !modal.querySelector('#sceneNetOrg').value.trim()) {
                modal.querySelector('#sceneNetOrg').value = netInfo.org;
            }
            modal.querySelector('#sceneNetEnabled').checked = true;
            modal.querySelector('#sceneNetFields').classList.remove('hidden');
        } catch (err) {
            showCustomModal({ title: I18n.t('scene.current_network'), message: escapeHtml(err.message), confirmText: I18n.t('modal.confirm') });
        } finally {
            btn.disabled = false;
            btn.textContent = orig;
        }
    };
    modal.querySelector('#btnUseMySubnet').addEventListener('click', () => fillNetwork(true));
    modal.querySelector('#btnUseMyIp').addEventListener('click', () => fillNetwork(false));

    // HK district preset selector
    modal.querySelector('#sceneLocPreset').addEventListener('change', (e) => {
        const preset = SceneEngine.HK_LOCATION_PRESETS.find(p => p.id === e.target.value);
        if (!preset) return;
        modal.querySelector('#sceneLocLat').value = preset.lat;
        modal.querySelector('#sceneLocLng').value = preset.lng;
        modal.querySelector('#sceneLocLabel').value = isZh ? preset.name_tc : preset.name_en;
        modal.querySelector('#sceneLocEnabled').checked = true;
        modal.querySelector('#sceneLocFields').classList.remove('hidden');
    });

    // Use current browser geolocation
    modal.querySelector('#btnUseMyLoc').addEventListener('click', (e) => {
        if (!navigator.geolocation) return;
        const btn = e.currentTarget;
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = I18n.t('scene.detecting');
        navigator.geolocation.getCurrentPosition(async (pos) => {
            const locObj = {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracy: pos.coords.accuracy,
                updatedAt: Date.now()
            };
            state.detectedContext = await Storage.saveDetectedContext({ location: locObj });
            modal.querySelector('#sceneLocLat').value = pos.coords.latitude.toFixed(4);
            modal.querySelector('#sceneLocLng').value = pos.coords.longitude.toFixed(4);
            modal.querySelector('#sceneLocEnabled').checked = true;
            modal.querySelector('#sceneLocFields').classList.remove('hidden');
            btn.disabled = false;
            btn.textContent = orig;
        }, (err) => {
            btn.disabled = false;
            btn.textContent = orig;
            showCustomModal({ title: I18n.t('scene.current_location'), message: escapeHtml(err.message), confirmText: I18n.t('modal.confirm') });
        }, { timeout: 6000, maximumAge: 60000 });
    });
    
    modal.querySelector('#folderStartTime').addEventListener('change', updateClockMarkers);
    modal.querySelector('#folderEndTime').addEventListener('change', updateClockMarkers);
    
    function toggleCustomTime(selectId, inputId) {
        const select = modal.querySelector(selectId);
        const input = modal.querySelector(inputId);
        select.addEventListener('change', function() {
            if (this.value === 'custom') {
                input.style.display = 'inline-block';
                input.focus();
            } else {
                input.style.display = 'none';
            }
        });
    }
    toggleCustomTime('#folderStartTime', '#customStartTime');
    toggleCustomTime('#folderEndTime', '#customEndTime');
    
    const toggleBtn = modal.querySelector('#usePerDayTimes');
    if (currentTimeslot && currentTimeslot.perday) {
        toggleBtn.classList.add('active');
    }
    
    const isActive = toggleBtn.classList.contains('active');
    const singleGroup = modal.querySelector('#singleTimeGroup');
    const perDayContainer = modal.querySelector('#perDayTimesContainer');
    if (isActive) {
        singleGroup.style.display = 'none';
        perDayContainer.style.display = 'block';
        populatePerDayTimes(modal, currentTimeslot);
    }
    
    toggleBtn.addEventListener('click', function() {
        this.classList.toggle('active');
        const active = this.classList.contains('active');
        if (active) {
            singleGroup.style.display = 'none';
            perDayContainer.style.display = 'block';
            populatePerDayTimes(modal, currentTimeslot);
        } else {
            singleGroup.style.display = 'block';
            perDayContainer.style.display = 'none';
        }
    });
    
    modal.querySelectorAll('#folderDaysContainer input[type="checkbox"]').forEach(checkbox => {
        checkbox.addEventListener('change', function() {
            if (toggleBtn.classList.contains('active')) {
                populatePerDayTimes(modal, currentTimeslot);
            }
        });
    });
    
    setTimeout(() => { modal.querySelector('#folderName').focus(); }, 100);
}

function closeFolderEditor() {
    const modal = document.getElementById('folderModal');
    if (modal) {
        modal.style.display = 'none';
        modal.remove();
    }
}

async function createFolder() {
    const name = document.getElementById('folderName').value.trim();
    const color = document.getElementById('folderColor').value;
    const days = Array.from(document.querySelectorAll('#folderDaysContainer input:checked')).map(cb => cb.value);
    const usePerDay = document.getElementById('usePerDayTimes').classList.contains('active');
    const extras = readSceneExtrasFromModal();
    
    if (!name) {
        showCustomModal({
            title: 'Missing Information',
            message: I18n.t('folder.missing_name'),
            confirmText: I18n.t('modal.confirm')
        });
        return;
    }
    
    let timeslot = null;
    if (days.length > 0) {
        if (usePerDay) {
            timeslot = { perday: {} };
            days.forEach(day => {
                const startSelect = document.querySelector(`.per-day-start[data-day="${day}"]`);
                const endSelect = document.querySelector(`.per-day-end[data-day="${day}"]`);
                const start = startSelect.value === 'custom' ? document.getElementById('customStartTime').value : startSelect.value;
                const end = endSelect.value === 'custom' ? document.getElementById('customEndTime').value : endSelect.value;
                timeslot.perday[day] = { start, end };
            });
        } else {
            const startSelect = document.getElementById('folderStartTime');
            const endSelect = document.getElementById('folderEndTime');
            const startTime = startSelect.value === 'custom' ? document.getElementById('customStartTime').value : startSelect.value;
            const endTime = endSelect.value === 'custom' ? document.getElementById('customEndTime').value : endSelect.value;
            timeslot = { days, startTime, endTime };
        }
    }
    
    const conflicts = checkTimeslotConflicts(timeslot);
    if (conflicts.length > 0 && !extras.networkRules?.enabled && !extras.locationRule?.enabled) {
        let conflictMessage = '<div class="conflict-details">';
        conflicts.forEach(conflict => {
            conflictMessage += `<strong style="color: ${escapeHtml(conflict.folderColor)};">${escapeHtml(conflict.folderName)}</strong>`;
            conflict.conflictingTimeslots.forEach(slot => {
                if (slot.day) conflictMessage += `<br>• ${escapeHtml(slot.day)}: ${escapeHtml(slot.newTimeslot)} overlaps with ${escapeHtml(slot.existingTimeslot)}`;
                else if (slot.days) conflictMessage += `<br>• ${escapeHtml(slot.days)}: ${escapeHtml(slot.newTimeslot)} overlaps with ${escapeHtml(slot.existingTimeslot)}`;
                else if (slot.type === 'mixed') conflictMessage += `<br>• ${escapeHtml(slot.description)}`;
            });
        });
        conflictMessage += '</div>';
        conflictMessage += `<em>${escapeHtml(I18n.t('folder.priority_help'))}</em>`;

        showCustomModal({
            title: I18n.t('folder.conflict_title'),
            message: conflictMessage,
            confirmText: I18n.t('folder.conflict_save'),
            cancelText: I18n.t('options.cancel'),
            onConfirm: async () => {
                await saveNewFolder(name, color, timeslot, extras);
            }
        });
        return;
    }
    
    await saveNewFolder(name, color, timeslot, extras);
}

async function saveNewFolder(name, color, timeslot, extras = {}) {
    const maxPriority = state.folders.length > 0 ? Math.max(...state.folders.map(f => f.priority || 0)) : 0;
    
    const newFolder = {
        id: Date.now().toString(),
        name,
        color,
        favoritesCount: 0,
        timeslot,
        priority: maxPriority + 1,
        networkRules: extras.networkRules || null,
        locationRule: extras.locationRule || null,
        weatherTrigger: extras.weatherTrigger || 'none',
        defaultWalkMinutes: Number(extras.defaultWalkMinutes) || 0,
        autoStealth: Boolean(extras.autoStealth),
        badgeMode: extras.badgeMode || 'soonest',
        badgeFavId: extras.badgeFavId || ''
    };
    
    state.folders.push(newFolder);
    await Storage.saveFolders(state.folders);
    renderFoldersAndFavorites();
    closeFolderEditor();
    chrome.runtime.sendMessage({ action: 'refreshFolders' }).catch(() => {});
}

async function updateFolder(id) {
    const name = document.getElementById('folderName').value.trim();
    const color = document.getElementById('folderColor').value;
    const days = Array.from(document.querySelectorAll('#folderDaysContainer input:checked')).map(cb => cb.value);
    const usePerDay = document.getElementById('usePerDayTimes').classList.contains('active');
    const extras = readSceneExtrasFromModal();
    
    if (!name) {
        showCustomModal({
            title: 'Missing Information',
            message: I18n.t('folder.missing_name'),
            confirmText: I18n.t('modal.confirm')
        });
        return;
    }
    
    let timeslot = null;
    if (days.length > 0) {
        if (usePerDay) {
            timeslot = { perday: {} };
            days.forEach(day => {
                const startSelect = document.querySelector(`.per-day-start[data-day="${day}"]`);
                const endSelect = document.querySelector(`.per-day-end[data-day="${day}"]`);
                const start = startSelect.value === 'custom' ? document.getElementById('customStartTime').value : startSelect.value;
                const end = endSelect.value === 'custom' ? document.getElementById('customEndTime').value : endSelect.value;
                timeslot.perday[day] = { start, end };
            });
        } else {
            const startSelect = document.getElementById('folderStartTime');
            const endSelect = document.getElementById('folderEndTime');
            const startTime = startSelect.value === 'custom' ? document.getElementById('customStartTime').value : startSelect.value;
            const endTime = endSelect.value === 'custom' ? document.getElementById('customEndTime').value : endSelect.value;
            timeslot = { days, startTime, endTime };
        }
    }
    
    const conflicts = checkTimeslotConflicts(timeslot, id);
    if (conflicts.length > 0 && !extras.networkRules?.enabled && !extras.locationRule?.enabled && (!extras.weatherTrigger || extras.weatherTrigger === 'none')) {
        let conflictMessage = '<div class="conflict-details">';
        conflicts.forEach(conflict => {
            conflictMessage += `<strong style="color: ${escapeHtml(conflict.folderColor)};">${escapeHtml(conflict.folderName)}</strong>`;
            conflict.conflictingTimeslots.forEach(slot => {
                if (slot.day) conflictMessage += `<br>• ${escapeHtml(slot.day)}: ${escapeHtml(slot.newTimeslot)} overlaps with ${escapeHtml(slot.existingTimeslot)}`;
                else if (slot.days) conflictMessage += `<br>• ${escapeHtml(slot.days)}: ${escapeHtml(slot.newTimeslot)} overlaps with ${escapeHtml(slot.existingTimeslot)}`;
                else if (slot.type === 'mixed') conflictMessage += `<br>• ${escapeHtml(slot.description)}`;
            });
        });
        conflictMessage += '</div>';
        conflictMessage += `<em>${escapeHtml(I18n.t('folder.priority_help'))}</em>`;

        showCustomModal({
            title: I18n.t('folder.conflict_title'),
            message: conflictMessage,
            confirmText: I18n.t('folder.conflict_save'),
            cancelText: I18n.t('options.cancel'),
            onConfirm: async () => {
                await saveUpdatedFolder(id, name, color, timeslot, extras);
            }
        });
        return;
    }
    
    await saveUpdatedFolder(id, name, color, timeslot, extras);
}

async function saveUpdatedFolder(id, name, color, timeslot, extras = {}) {
    const folder = state.folders.find(f => f.id === id);
    if (folder) {
        folder.name = name;
        folder.color = color;
        folder.timeslot = timeslot;
        folder.networkRules = extras.networkRules || null;
        folder.locationRule = extras.locationRule || null;
        folder.weatherTrigger = extras.weatherTrigger || 'none';
        folder.defaultWalkMinutes = Number(extras.defaultWalkMinutes) || 0;
        folder.autoStealth = Boolean(extras.autoStealth);
        folder.badgeMode = extras.badgeMode || 'soonest';
        folder.badgeFavId = extras.badgeFavId || '';
        await Storage.saveFolders(state.folders);
        renderFoldersAndFavorites();
        closeFolderEditor();
        chrome.runtime.sendMessage({ action: 'refreshFolders' }).catch(() => {});
    }
}

function openTemplatesModal() {
    document.getElementById('templatesModal')?.remove();
    const isZh = I18n.getLang() === 'zh-HK';
    const templates = (typeof TransitData !== 'undefined' && TransitData.SCENE_TEMPLATES) ? TransitData.SCENE_TEMPLATES : [];
    const cardsHtml = templates.map(tpl => `
        <div class="template-card">
            <div class="template-icon">${tpl.icon}</div>
            <div class="template-info">
                <div class="template-title">${escapeHtml(isZh ? tpl.title_tc : tpl.title_en)}</div>
                <div class="template-desc">${escapeHtml(isZh ? tpl.desc_tc : tpl.desc_en)}</div>
            </div>
            <button type="button" class="btn-primary btn-xs apply-tpl-btn" data-tpl-id="${escapeHtml(tpl.id)}">${escapeHtml(I18n.t('scene.template_apply'))}</button>
        </div>`).join('');

    const modalHtml = `
        <div id="templatesModal" class="modal" style="display: flex;">
            <div class="modal-content" style="max-width: 580px;">
                <div class="modal-header">
                    <h3 class="modal-title">⚡ ${escapeHtml(I18n.t('scene.templates_title'))}</h3>
                    <button class="close-btn" id="tplCloseBtn">&times;</button>
                </div>
                <div class="modal-body">
                    <p style="font-size:13px;color:var(--text-secondary);margin-top:0;margin-bottom:14px;">${escapeHtml(I18n.t('scene.templates_desc'))}</p>
                    <div class="template-list">${cardsHtml}</div>
                </div>
                <div class="modal-footer">
                    <button class="btn-secondary" id="tplDoneBtn">${escapeHtml(I18n.t('options.cancel'))}</button>
                </div>
            </div>
        </div>`;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const modal = document.getElementById('templatesModal');
    const close = () => modal.remove();
    modal.querySelector('#tplCloseBtn').addEventListener('click', close);
    modal.querySelector('#tplDoneBtn').addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });

    modal.querySelectorAll('.apply-tpl-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const tpl = templates.find(t => t.id === btn.dataset.tplId);
            if (!tpl) return;
            const created = tpl.build(isZh, state.detectedContext?.network || null);
            let maxP = state.folders.length ? Math.max(...state.folders.map(f => f.priority || 0)) : 0;
            for (const item of created) {
                if (state.folders.some(f => f.name === item.name)) continue;
                maxP++;
                state.folders.push({
                    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    favoritesCount: 0,
                    priority: maxP,
                    ...item
                });
            }
            await Storage.saveFolders(state.folders);
            renderFoldersAndFavorites();
            chrome.runtime.sendMessage({ action: 'refreshFolders' }).catch(() => {});
            btn.textContent = I18n.t('scene.template_added');
            btn.disabled = true;
        });
    });
}

function openRaceGroupsModal() {
    document.getElementById('raceGroupsModal')?.remove();
    const isZh = I18n.getLang() === 'zh-HK';

    const renderModalBody = () => {
        const groupsHtml = state.raceGroups.length
            ? state.raceGroups.map(g => {
                const folderName = g.folderId && g.folderId !== 'all'
                    ? (state.folders.find(f => f.id === g.folderId)?.name || g.folderId)
                    : I18n.t('home.all_favorites');
                const routes = (g.favIds || []).map(id => state.favorites.find(f => f.id === id)?.route).filter(Boolean).join(' · ');
                return `
                    <div class="race-group-card">
                        <div>
                            <div style="font-weight:700;font-size:13.5px;">🏁 ${escapeHtml(g.name)}</div>
                            <div style="font-size:12px;color:var(--text-secondary);">${escapeHtml(routes)} · ${escapeHtml(folderName)}</div>
                        </div>
                        <button type="button" class="btn-danger btn-xs del-race-btn" data-race-id="${escapeHtml(g.id)}">${escapeHtml(I18n.t('options.delete'))}</button>
                    </div>`;
            }).join('')
            : `<p style="font-size:12.5px;color:var(--text-secondary);">${escapeHtml(I18n.t('race.empty'))}</p>`;

        const sceneOpts = `<option value="all">${escapeHtml(I18n.t('home.all_favorites'))}</option>` +
            state.folders.map(f => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`).join('');
        const favChecks = state.favorites.map(f => {
            const lbl = `${f.route} · ${f.nickname || favDisplayStop(f)}`;
            return `<label class="race-fav-check"><input type="checkbox" value="${escapeHtml(f.id)}"><span>${escapeHtml(lbl)}</span></label>`;
        }).join('');

        return `
            <p style="font-size:13px;color:var(--text-secondary);margin-top:0;margin-bottom:12px;">${escapeHtml(I18n.t('race.manage_desc'))}</p>
            <div id="raceGroupsList" style="margin-bottom:14px;">${groupsHtml}</div>
            <div class="scene-rule-box">
                <div class="scene-grid-2">
                    <div class="form-group" style="margin-bottom:0;">
                        <label class="form-label">${escapeHtml(isZh ? '群組名稱' : 'Group Name')}</label>
                        <input type="text" class="form-input" id="newRaceName" placeholder="${escapeHtml(I18n.t('race.name_ph'))}">
                    </div>
                    <div class="form-group" style="margin-bottom:0;">
                        <label class="form-label">${escapeHtml(I18n.t('race.scene_bind'))}</label>
                        <select class="form-select" id="newRaceScene">${sceneOpts}</select>
                    </div>
                </div>
                <div class="form-group" style="margin-top:10px;margin-bottom:0;">
                    <label class="form-label">${escapeHtml(I18n.t('race.select_favs'))}</label>
                    <div class="race-fav-checks" id="newRaceFavs">${favChecks || `<span style="font-size:12px;color:var(--text-secondary);">${escapeHtml(I18n.t('home.no_favorites_all'))}</span>`}</div>
                </div>
                <div style="margin-top:12px;text-align:right;">
                    <button type="button" class="btn-primary btn-xs" id="createRaceGroupBtn">${escapeHtml(I18n.t('race.create'))}</button>
                </div>
            </div>`;
    };

    const modalHtml = `
        <div id="raceGroupsModal" class="modal" style="display: flex;">
            <div class="modal-content" style="max-width: 580px;">
                <div class="modal-header">
                    <h3 class="modal-title">🏁 ${escapeHtml(I18n.t('race.manage_title'))}</h3>
                    <button class="close-btn" id="raceCloseBtn">&times;</button>
                </div>
                <div class="modal-body" id="raceModalBody">${renderModalBody()}</div>
                <div class="modal-footer">
                    <button class="btn-secondary" id="raceDoneBtn">${escapeHtml(I18n.t('options.cancel'))}</button>
                </div>
            </div>
        </div>`;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const modal = document.getElementById('raceGroupsModal');
    const close = () => modal.remove();
    modal.querySelector('#raceCloseBtn').addEventListener('click', close);
    modal.querySelector('#raceDoneBtn').addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });

    const bindInner = () => {
        modal.querySelectorAll('.del-race-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                state.raceGroups = state.raceGroups.filter(g => g.id !== btn.dataset.raceId);
                await Storage.saveRaceGroups(state.raceGroups);
                modal.querySelector('#raceModalBody').innerHTML = renderModalBody();
                bindInner();
                chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
            });
        });
        modal.querySelector('#createRaceGroupBtn')?.addEventListener('click', async () => {
            const name = modal.querySelector('#newRaceName').value.trim();
            const folderId = modal.querySelector('#newRaceScene').value;
            const favIds = Array.from(modal.querySelectorAll('#newRaceFavs input:checked')).map(cb => cb.value);
            if (!name || favIds.length < 2) {
                alert(I18n.t('race.select_favs'));
                return;
            }
            state.raceGroups.push({ id: `race-${Date.now()}`, name, folderId, favIds });
            await Storage.saveRaceGroups(state.raceGroups);
            modal.querySelector('#raceModalBody').innerHTML = renderModalBody();
            bindInner();
            chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
        });
    };
    bindInner();
}

async function deleteFolder(id) {
    if (confirm(I18n.t('folder.delete_confirm'))) {
        // Remove the folder
        state.folders = state.folders.filter(f => f.id !== id);
        
        // Move favorites from this folder to "No Folder"
        state.favorites.forEach(fav => {
            if (fav.folder === id) {
                fav.folder = '';
            }
        });
        
        await Storage.saveFolders(state.folders);
        await Storage.saveFavorites(state.favorites);
        renderFoldersAndFavorites();
        
        // Notify popup to refresh folders
        chrome.runtime.sendMessage({ action: 'refreshFolders' }).catch(() => {});
    }
}

function manageFolderPriority() {
    // Sort folders by priority for display
    const sortedFolders = [...state.folders].sort((a, b) => (a.priority || 0) - (b.priority || 0));
    
    const folderItems = sortedFolders.map(folder => `
        <div class="priority-item" data-folder-id="${escapeHtml(folder.id)}" draggable="true" style="--folder-accent: ${escapeHtml(folder.color)}; --folder-tint: ${escapeHtml(folder.color)}20;">
            <div class="priority-drag-handle">⋮⋮</div>
            <div class="priority-content">
                <div class="priority-icon" style="color: ${escapeHtml(folder.color)};"><svg class="icon icon-lg" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-folder"/></svg></div>
                <div class="priority-info">
                    <div class="priority-name">${escapeHtml(folder.name)}</div>
                    <div class="priority-count">${escapeHtml(I18n.t('options.favorites_count', { count: folder.favoritesCount || 0 }))}</div>
                </div>
            </div>
            <div class="priority-controls">
                <button type="button" class="priority-btn priority-up" ${folder.priority === 1 ? 'disabled' : ''}><svg class="icon icon-sm" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-arrow-up"/></svg></button>
                <button type="button" class="priority-btn priority-down" ${folder.priority === sortedFolders.length ? 'disabled' : ''}><svg class="icon icon-sm" viewBox="0 0 24 24"><use href="../icons/sprite.svg#icon-arrow-down"/></svg></button>
            </div>
        </div>
    `).join('');
    
    const modalHtml = `
        <div id="priorityModal" class="modal" style="display: flex;">
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h3 class="modal-title">${escapeHtml(I18n.t('folder.priority_title'))}</h3>
                    <button class="close-btn" id="priorityCloseBtn">&times;</button>
                </div>
                <div class="modal-body">
                    <p style="margin-bottom: 16px; color: var(--text-secondary); font-size: 14px;">
                        ${escapeHtml(I18n.t('folder.priority_help'))}
                    </p>
                    <div id="priorityList" class="priority-list">
                        ${folderItems}
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn-secondary" id="priorityCancelBtn">${escapeHtml(I18n.t('options.cancel'))}</button>
                    <button class="btn-primary" id="prioritySaveBtn">${escapeHtml(I18n.t('options.save'))}</button>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const modal = document.getElementById('priorityModal');
    
    // Event listeners
    document.getElementById('priorityCloseBtn').addEventListener('click', () => modal.remove());
    document.getElementById('priorityCancelBtn').addEventListener('click', () => modal.remove());
    
    document.getElementById('prioritySaveBtn').addEventListener('click', async () => {
        // Update priorities based on current order
        const priorityItems = Array.from(document.querySelectorAll('.priority-item'));
        priorityItems.forEach((item, index) => {
            const folderId = item.dataset.folderId;
            const folder = state.folders.find(f => f.id === folderId);
            if (folder) {
                folder.priority = index + 1;
            }
        });
        
        await Storage.saveFolders(state.folders);
        renderFoldersAndFavorites();
        
        // Notify popup to refresh folders
        chrome.runtime.sendMessage({ action: 'refreshFolders' }).catch(() => {});
        
        modal.remove();
        
        showCustomModal({
            title: I18n.t('folder.priority_updated'),
            message: I18n.t('folder.priority_saved'),
            confirmText: I18n.t('modal.confirm')
        });
    });
    
    // Up/Down button handlers (use closest so clicks on child SVG/path still work)
    modal.addEventListener('click', (e) => {
        const upBtn = e.target.closest('.priority-up');
        const downBtn = e.target.closest('.priority-down');
        if (upBtn || downBtn) {
            const btn = upBtn || downBtn;
            if (btn.disabled) return;
            const item = btn.closest('.priority-item');
            const list = document.getElementById('priorityList');
            const items = Array.from(list.children);
            const currentIndex = items.indexOf(item);
            
            if (upBtn && currentIndex > 0) {
                list.insertBefore(item, items[currentIndex - 1]);
            } else if (downBtn && currentIndex < items.length - 1) {
                list.insertBefore(items[currentIndex + 1], item);
            }
            
            updatePriorityButtons();
        }
    });
    
    // Drag and drop functionality
    let draggedElement = null;
    
    modal.addEventListener('dragstart', (e) => {
        if (e.target.classList.contains('priority-item')) {
            draggedElement = e.target;
            e.target.style.opacity = '0.5';
            e.dataTransfer.effectAllowed = 'move';
        }
    });
    
    modal.addEventListener('dragend', (e) => {
        if (e.target.classList.contains('priority-item')) {
            e.target.style.opacity = '';
            draggedElement = null;
        }
    });
    
    modal.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        
        const afterElement = getDragAfterElement(document.getElementById('priorityList'), e.clientY);
        const draggable = document.querySelector('.priority-item[style*="opacity: 0.5"]');
        
        if (afterElement == null) {
            document.getElementById('priorityList').appendChild(draggable);
        } else {
            document.getElementById('priorityList').insertBefore(draggable, afterElement);
        }
    });
    
    modal.addEventListener('drop', (e) => {
        e.preventDefault();
        updatePriorityButtons();
    });
    
    function getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll('.priority-item:not([style*="opacity: 0.5"])')];
        
        return draggableElements.reduce((closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;
            
            if (offset < 0 && offset > closest.offset) {
                return { offset: offset, element: child };
            } else {
                return closest;
            }
        }, { offset: Number.NEGATIVE_INFINITY }).element;
    }
    
    // Close on backdrop click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    function updatePriorityButtons() {
        const items = document.querySelectorAll('.priority-item');
        items.forEach((item, index) => {
            const upBtn = item.querySelector('.priority-up');
            const downBtn = item.querySelector('.priority-down');
            upBtn.disabled = index === 0;
            downBtn.disabled = index === items.length - 1;
        });
    }
    updatePriorityButtons();
}

// --- LANGUAGE SWITCHING ---

function setupLanguageSwitcher() {
    const select = document.getElementById('setting-lang');
    if (!select) return;

    select.value = I18n.getLang();

    select.addEventListener('change', async () => {
        await I18n.setLang(select.value);
        state.settings = { ...state.settings, language: select.value };
        applyI18nToDocument();
        renderFoldersAndFavorites();
        renderRules();
        updateStorageInfo();
        chrome.runtime.sendMessage({ action: 'syncSceneBadge' }).catch(() => {});
    });

    I18n.onChange(() => {
        select.value = I18n.getLang();
    });
}

function applyI18nToDocument() {
    I18n.applyToDocument();
    renderLiveContextBar();

    // Action buttons
    const btnMap = {
        'manageFolderPriorityBtn': 'options.priority_order',
        'addFolderBtn': 'options.add_scene',
        'addFavouriteBtn': 'options.add_favourite',
        'addRuleBtn': 'rules.add',
        'exportAllBtn': 'options.export_json',
        'importBtn': 'options.import',
        'clearAllBtn': 'options.clear_everything',
        'testNotificationBtn': 'options.test'
    };
    for (const [id, key] of Object.entries(btnMap)) {
        const el = document.getElementById(id);
        if (el) el.textContent = I18n.t(key);
    }

    // Trigger minutes dropdown labels
    const trigMin = document.getElementById('triggerMinutes');
    if (trigMin) {
        Array.from(trigMin.options).forEach(opt => {
            opt.textContent = I18n.t('wizard.min_option', { min: opt.value });
        });
    }

    // Unassigned header
    document.querySelectorAll('.unassigned-header .folder-name').forEach(el => {
        el.textContent = I18n.t('options.unassigned');
    });

    // Empty state strictly scoped to folders/favorites (do not clobber #rulesList)
    document.querySelectorAll('#foldersAndFavoritesList .empty-state p').forEach(el => {
        el.textContent = I18n.t('options.no_folders');
    });
    document.querySelectorAll('#foldersAndFavoritesList .empty-state small').forEach(el => {
        el.textContent = I18n.t('options.no_folders_desc');
    });

    // No Folder option in edit modal
    const noFolderOption = document.querySelector('#favoriteFolderSelect option[value=""]');
    if (noFolderOption) noFolderOption.textContent = I18n.t('options.no_folder');
}
