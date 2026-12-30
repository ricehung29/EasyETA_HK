// Background Service Worker
// Handles alarms, notifications, and rule evaluation

importScripts('../scripts/storage.js', '../scripts/transit-data.js', '../scripts/weather-engine.js', '../scripts/api.js', '../scripts/rule-engine.js', '../scripts/scene-engine.js');

// Initialize on installation
chrome.runtime.onInstalled.addListener(async (details) => {
    try {
        console.log('EasyETA_HK installed:', details.reason);

        if (details.reason === 'install') {
            await initializeExtension();
            console.log('EasyETA_HK installed! Click the extension icon to use.');
        } else if (details.reason === 'update') {
            console.log('Extension updated to version', chrome.runtime.getManifest().version);
        }
        await setupRuleChecking();
        await syncSceneAndBadge();
    } catch (error) {
        console.error('Error during extension installation:', error);
    }
});

chrome.runtime.onStartup.addListener(async () => {
    try {
        await setupRuleChecking();
        await syncSceneAndBadge();
    } catch (error) {
        console.error('Error during browser startup:', error);
    }
});

// Initialize extension with default data
async function initializeExtension() {
    const defaults = {
        favorites: [],
        rules: [],
        settings: Storage.getDefaultSettings(),
        recent: [],
        stats: {
            totalNotifications: 0,
            rulesTriggered: 0,
            lastUpdate: new Date().toISOString()
        }
    };
    
    const existing = await chrome.storage.local.get(null);
    const missing = Object.fromEntries(Object.entries(defaults).filter(([key]) => existing[key] === undefined));
    if (Object.keys(missing).length) await Storage.setMultiple(missing);
    console.log('Extension initialized with defaults');
}

// Listen for alarm events
chrome.alarms.onAlarm.addListener(async (alarm) => {
    try {
        console.log('Alarm triggered:', alarm.name);
        
        if (alarm.name === 'checkRules') {
            await checkAllRules();
            await syncSceneAndBadge();
        }
    } catch (error) {
        console.error('Error handling alarm:', error);
    }
});

// Set up periodic rule checking without resetting an active alarm
async function setupRuleChecking() {
    const existing = await chrome.alarms.get('checkRules');
    if (!existing) {
        // Chrome alarms have a minimum practical period of one minute.
        chrome.alarms.create('checkRules', { periodInMinutes: 1 });
    }
}

// Check all active rules
async function checkAllRules() {
    const rules = await Storage.getRules();
    const activeRules = rules.filter(rule => rule.enabled);
    
    for (const rule of activeRules) {
        await evaluateRule(rule.id);
    }
}

// Evaluate a specific rule
async function evaluateRule(ruleId) {
    const rules = await Storage.getRules();
    const rule = rules.find(r => r.id === ruleId);
    
    if (!rule || !rule.enabled) {
        return;
    }
    
    try {
        // Build context for rule evaluation
        const context = await buildEvaluationContext(rule);
        
        // ETA thresholds are edge-triggered; legacy time rules use the shared evaluator.
        let shouldTrigger = rule.thresholdMinutes == null ? await RuleEngine.evaluate(rule, context) : false;
        if (rule.thresholdMinutes != null) {
            const current = context.eta?.next;
            const scheduled = RuleEngine.isWithinSchedule(rule, context.currentTime);
            shouldTrigger = scheduled && Number.isFinite(current) && current <= rule.thresholdMinutes &&
                !(Number.isFinite(rule.lastEtaMinutes) && rule.lastEtaMinutes <= rule.thresholdMinutes);
            rule.lastEtaMinutes = current;
            await Storage.saveRules(rules);
        }

        if (shouldTrigger) {
            await triggerRuleActions(rule, context);
            
            // Update rule stats
            rule.lastTriggered = new Date().toISOString();
            rule.triggerCount = (rule.triggerCount || 0) + 1;
            await Storage.saveRules(rules);
        }
    } catch (error) {
        console.error(`Error evaluating rule ${ruleId}:`, error);
    }
}

// Build context for rule evaluation
async function buildEvaluationContext(rule) {
    const now = new Date();
    
    const context = {
        currentTime: {
            hour: now.getHours(),
            minute: now.getMinutes(),
            day: now.getDay(), // 0 = Sunday, 1 = Monday, etc.
            date: now.getDate(),
            month: now.getMonth(),
            year: now.getFullYear(),
            timestamp: now.getTime()
        },
        route: rule.route || '',
        stopName: rule.stopName || rule.stopId || '',
        eta: null,
        weather: null, // Can be added later with weather API
        rule: rule
    };
    
    if (rule.stopId && rule.provider && rule.route) {
        try {
            const variant = {
                _provider: rule.provider,
                route: rule.route,
                dir: rule.dir,
                service_type: rule.service_type,
                ...(rule.service_types ? { service_types: rule.service_types } : {}),
                route_id: rule.route_id,
                region: rule.region
            };
            const etas = await API.getStopRouteEtas(rule.stopId, variant, rule.stopSeq ?? null);
            context.eta = {
                all: etas,
                next: etas[0]?.minutes ?? null,
                second: etas[1]?.minutes ?? null,
                third: etas[2]?.minutes ?? null,
                time: etas[0]?.time || null,
                raw: etas
            };
        } catch (error) {
            console.error('Error fetching ETA for rule:', error);
        }
    }
    
    return context;
}

// Trigger rule actions (notifications, etc.)
async function triggerRuleActions(rule, context) {
    console.log('Triggering actions for rule:', rule.name);
    
    // Process each action
    const actions = rule.actions || [{
        type: 'notification',
        title: rule.name || 'Bus Alert',
        message: rule.message || 'Your bus is arriving soon!',
        sound: rule.sound !== false
    }];
    
    for (const action of actions) {
        try {
            await executeAction(action, context);
        } catch (error) {
            console.error('Error executing action:', error);
        }
    }
    
    // Update stats
    const stats = await Storage.get('stats') || {};
    stats.totalNotifications = (stats.totalNotifications || 0) + 1;
    stats.rulesTriggered = (stats.rulesTriggered || 0) + 1;
    stats.lastUpdate = new Date().toISOString();
    await Storage.set('stats', stats);
}

// Execute a single action
async function executeAction(action, context) {
    switch (action.type) {
        case 'notification':
            await showNotification(action, context);
            break;
            
        case 'badge':
            await updateBadge(action, context);
            break;
            
        default:
            console.warn('Unknown action type:', action.type);
    }
}

// Show notification (suppressed to a silent badge dot when Stealth Mode + silentAlertsInStealth is active)
async function showNotification(action = {}, context = {}) {
    // Replace template variables in title and message
    const title = replaceTemplateVars(action.title, context) || 'EasyETA_HK';
    const message = replaceTemplateVars(action.message, context) || '';

    if (!context?.isManualTest) {
        try {
            const [settings, folders, favorites, detected, override] = await Promise.all([
                Storage.getSettings(),
                Storage.getFolders(),
                Storage.getFavorites(),
                Storage.getDetectedContext(),
                Storage.getSceneOverride()
            ]);
            const resolved = SceneEngine.resolveScene(folders, favorites, detected, override, { requireFavorites: true });
            const effectiveStealth = Boolean(settings.stealthMode || resolved.scene?.autoStealth);
            if (effectiveStealth && settings.silentAlertsInStealth !== false) {
                await Storage.saveSilentAlert({
                    at: Date.now(),
                    title,
                    message,
                    route: context?.route || ''
                });
                await syncSceneAndBadge();
                return `silent-${Date.now()}`;
            }
        } catch (_) {
            // Fall through to standard notification if context lookup fails
        }
    }
    
    // Determine notification type based on available data
    let notificationType = 'basic';
    let items = [];
    
    // If we have multiple ETAs, use list type with formatted string items
    if (context?.eta && Array.isArray(context.eta.all) && context.eta.all.length > 1) {
        notificationType = 'list';
        items = context.eta.all.slice(0, 3).map((eta, index) => {
            const mins = eta.minutes <= 0 ? 'Arriving' : `${eta.minutes} min`;
            const remark = eta.remark_tc || eta.remark_en;
            return {
                title: `#${index + 1}`,
                message: `${mins} (${eta.time || '--:--'})${remark ? ` · ${remark}` : ''}`
            };
        });
    }
    
    const notificationOptions = {
        type: notificationType,
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: title,
        message: message,
        contextMessage: 'EasyETA_HK - Hong Kong Bus Tracker',
        priority: action.priority === 'high' ? 2 : 0,
        requireInteraction: action.priority === 'high',
        eventTime: Date.now(),
        buttons: [
            {
                title: 'Open EasyETA',
                iconUrl: chrome.runtime.getURL('icons/icon16.png')
            }
        ]
    };

    if (notificationType === 'list') {
        notificationOptions.items = items;
    }
    
    // Create unique notification ID
    const notificationId = `notification-${Date.now()}`;
    
    // Show notification
    await chrome.notifications.create(notificationId, notificationOptions);
    
    // Chrome notification sound is controlled by the operating system.
    return notificationId;
}

// Update extension badge
async function updateBadge(action, context) {
    const text = replaceTemplateVars(action.text, context);

    await chrome.action.setBadgeText({ text: String(text).slice(0, 4) });
    await chrome.action.setBadgeBackgroundColor({ color: '#FF4747' });
}

// Replace template variables in strings
function replaceTemplateVars(template, context) {
    if (!template) return '';
    
    return String(template).replace(/\{\{([^}]+)\}\}/g, (match, path) => {
        // Support nested paths like {{eta.next}}
        const value = path.trim().split('.').reduce((obj, key) => obj?.[key], context);
        return value !== undefined && value !== null ? String(value) : match;
    });
}

// Open extension popup with tab fallback when no browser window can host a popup
async function openExtensionUi() {
    try {
        if (chrome.action?.openPopup) {
            await chrome.action.openPopup();
            return;
        }
    } catch (_) {
        // Fallback to opening the extension UI in a tab.
    }

    const url = chrome.runtime.getURL('popup/popup.html');
    try {
        if (chrome.tabs?.query) {
            const tabs = await chrome.tabs.query({ url });
            if (tabs && tabs.length > 0 && tabs[0].id != null) {
                await chrome.tabs.update(tabs[0].id, { active: true });
                if (tabs[0].windowId != null && chrome.windows?.update) {
                    await chrome.windows.update(tabs[0].windowId, { focused: true });
                }
                return;
            }
        }
        if (chrome.tabs?.create) {
            await chrome.tabs.create({ url });
        }
    } catch (error) {
        console.error('Failed to open EasyETA UI:', error);
    }
}

// Handle notification events
chrome.notifications.onClicked.addListener((notificationId) => {
    try {
        console.log('Notification clicked:', notificationId);
        openExtensionUi();
        chrome.notifications.clear(notificationId);
    } catch (error) {
        console.error('Error handling notification click:', error);
    }
});

chrome.notifications.onClosed.addListener((notificationId, byUser) => {
    try {
        console.log('Notification closed:', notificationId, 'by user:', byUser);
    } catch (error) {
        console.error('Error handling notification close:', error);
    }
});

chrome.notifications.onButtonClicked.addListener((notificationId, buttonIndex) => {
    try {
        console.log('Notification button clicked:', notificationId, 'button:', buttonIndex);
        if (buttonIndex === 0) {
            openExtensionUi();
        }
        chrome.notifications.clear(notificationId);
    } catch (error) {
        console.error('Error handling notification button click:', error);
    }
});

// Handle messages from popup or options page
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Message received:', request);
    
    switch (request.action) {
        case 'testNotification':
            showNotification(request.notificationAction, request.context).then(notificationId => {
                sendResponse({ success: true, notificationId });
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;
            
        case 'evaluateRule':
            evaluateRule(request.ruleId).then(() => {
                sendResponse({ success: true });
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;
            
        case 'testRule':
            testRule(request.rule, Boolean(request.sendPreviewNotification)).then(result => {
                sendResponse(result);
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;
            
        case 'refreshETA':
            refreshETA(request.stopId).then(eta => {
                sendResponse({ eta });
            }).catch(error => {
                sendResponse({ eta: [], error: error.message });
            });
            return true;

        case 'refreshFavourites':
        case 'refreshFolders':
            syncSceneAndBadge().catch(() => {});
            return false;

        case 'syncSceneBadge':
            syncSceneAndBadge({
                forceRefresh: Boolean(request.forceRefresh),
                forceNetwork: Boolean(request.forceNetwork)
            }).then(snapshot => {
                sendResponse({ success: true, snapshot });
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;

        case 'syncFloatingScript':
            syncFloatingContentScript().then(registered => {
                sendResponse({ success: true, registered });
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;

        case 'getSceneSnapshot':
            (async () => {
                const cached = await Storage.get('sceneSnapshot');
                if (cached && cached.updatedAt && (Date.now() - cached.updatedAt < 45000)) {
                    return cached;
                }
                return await syncSceneAndBadge();
            })().then(snapshot => {
                sendResponse({ success: true, snapshot });
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;

        case 'detectNetwork':
            refreshNetworkContextIfNeeded(true).then(network => {
                sendResponse({ success: true, network });
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;

        case 'toggleStealth':
            (async () => {
                const settings = await Storage.getSettings();
                const next = typeof request.stealthMode === 'boolean' ? request.stealthMode : !settings.stealthMode;
                await Storage.saveSettings({ ...settings, stealthMode: next });
                await syncSceneAndBadge();
                return next;
            })().then(stealthMode => {
                sendResponse({ success: true, stealthMode });
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;

        case 'refreshWeather':
            refreshWeatherContextIfNeeded(true).then(weather => {
                sendResponse({ success: true, weather });
            }).catch(error => {
                sendResponse({ success: false, error: error.message });
            });
            return true;

        case 'clearSilentAlert':
            Storage.saveSilentAlert(null).then(() => syncSceneAndBadge()).then(() => {
                sendResponse({ success: true });
            }).catch(() => sendResponse({ success: false }));
            return true;

        case 'openPopupOrTab':
            openExtensionUi();
            sendResponse({ success: true });
            return false;
            
        default:
            sendResponse({ error: 'Unknown action' });
    }
});

// Refresh public network fingerprint only when forced or when a scene uses network rules
async function refreshNetworkContextIfNeeded(force = false) {
    const folders = await Storage.getFolders();
    const detected = await Storage.getDetectedContext();
    const anyNet = folders.some(f => f?.networkRules?.enabled);
    if (!force && !anyNet) {
        return detected.network || null;
    }
    const cur = detected.network;
    if (!force && cur?.updatedAt && (Date.now() - cur.updatedAt < 5 * 60 * 1000)) {
        return cur;
    }
    try {
        const network = await SceneEngine.detectPublicNetwork();
        await Storage.saveDetectedContext({ network });
        return network;
    } catch (error) {
        console.warn('Network detection failed:', error.message || error);
        return cur || null;
    }
}

// Refresh HKO weather warnings & rainfall (5 min cache TTL)
async function refreshWeatherContextIfNeeded(force = false) {
    const [settings, cached] = await Promise.all([Storage.getSettings(), Storage.getWeatherCache()]);
    if (!force && settings.weatherEnabled === false) {
        return null;
    }
    if (!force && cached?.updatedAt && (Date.now() - cached.updatedAt < WeatherEngine.CACHE_TTL_MS)) {
        return cached;
    }
    try {
        const weather = await WeatherEngine.fetchWeather();
        await Storage.saveWeatherCache(weather);
        return weather;
    } catch (error) {
        console.warn('HKO weather detection failed:', error.message || error);
        return cached || null;
    }
}

// Resolve active Smart Scene, refresh top route ETAs, update toolbar badge/tooltip, and save snapshot
async function syncSceneAndBadge(options = {}) {
    const [folders, favorites, settings, sceneOverride, raceGroups, driftMap, silentAlert] = await Promise.all([
        Storage.getFolders(),
        Storage.getFavorites(),
        Storage.getSettings(),
        Storage.getSceneOverride(),
        Storage.getRaceGroups(),
        Storage.getEtaDriftMap(),
        Storage.getSilentAlert()
    ]);

    if (options.forceNetwork || folders.some(f => f?.networkRules?.enabled)) {
        await refreshNetworkContextIfNeeded(Boolean(options.forceNetwork));
    }
    const weather = (settings.weatherEnabled !== false || folders.some(f => f?.weatherTrigger && f.weatherTrigger !== 'none'))
        ? await refreshWeatherContextIfNeeded(Boolean(options.forceWeather))
        : null;
    const detectedContext = { ...(await Storage.getDetectedContext()), weather };

    const resolved = SceneEngine.resolveScene(folders, favorites, detectedContext, sceneOverride, {
        requireFavorites: true
    });
    const effectiveStealth = Boolean(settings.stealthMode || resolved.scene?.autoStealth);

    const targetFavs = (resolved.scene
        ? favorites.filter(f => f.folder === resolved.scene.id)
        : favorites
    ).slice(0, 6);

    const nowTs = Date.now();
    const nextDriftMap = { ...(driftMap || {}) };
    const itemsWithEtas = await Promise.all(targetFavs.map(async (fav) => {
        const walkMinutes = SceneEngine.getWalkMinutes(fav, resolved.scene);
        try {
            const variant = {
                _provider: fav.provider,
                route: fav.route,
                dir: fav.dir,
                service_type: fav.service_type,
                ...(fav.service_types ? { service_types: fav.service_types } : {}),
                route_id: fav.route_id,
                region: fav.region
            };
            const rawEtas = await API.getStopRouteEtas(fav.stopId, variant, fav.stopSeq ?? null, {
                forceRefresh: Boolean(options.forceRefresh),
                mergeJoint: settings.mergeJointRoutes !== false
            });
            const annotated = SceneEngine.annotateWalkStatus(API.annotateLastBus(rawEtas), walkMinutes);
            const driftInfo = API.computeEtaDrift(driftMap?.[fav.id], annotated, nowTs);
            if (annotated[0] && Number.isFinite(annotated[0].ts)) {
                nextDriftMap[fav.id] = { ts: annotated[0].ts, capturedAt: nowTs };
            }
            return { fav, etas: annotated, walkMinutes, driftMinutes: driftInfo.driftMinutes };
        } catch (_) {
            return { fav, etas: [], walkMinutes, driftMinutes: 0 };
        }
    }));

    // Keep drift map tidy (only known favorites)
    const favIdSet = new Set(favorites.map(f => f.id));
    Object.keys(nextDriftMap).forEach(k => { if (!favIdSet.has(k)) delete nextDriftMap[k]; });
    await Storage.saveEtaDriftMap(nextDriftMap);

    // Find Race Group for active scene (or global)
    const activeRaceGroup = (raceGroups || []).find(g => g.folderId === resolved.folderId)
        || (resolved.folderId === 'all' ? (raceGroups || []).find(g => !g.folderId || g.folderId === 'all') : null);
    const raceItems = activeRaceGroup?.favIds?.length
        ? itemsWithEtas.filter(x => activeRaceGroup.favIds.includes(x.fav.id))
        : (resolved.scene?.badgeMode === 'race' ? itemsWithEtas : []);
    const raceEntries = raceItems.length >= 2 ? SceneEngine.buildRaceEntries(raceItems, resolved.scene, 4) : [];

    const updatedTimeStr = new Date().toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Hong_Kong'
    });

    const hasRecentSilentAlert = Boolean(silentAlert?.at && (Date.now() - silentAlert.at < 10 * 60 * 1000));

    const snapshot = {
        updatedAt: nowTs,
        updatedTimeStr,
        sceneId: resolved.folderId,
        sceneName: resolved.scene?.name || null,
        sceneColor: resolved.scene?.color || null,
        isManual: resolved.isManual,
        matchedTriggers: resolved.matchedTriggers,
        stealthMode: effectiveStealth,
        weather,
        silentAlert: hasRecentSilentAlert ? silentAlert : null,
        raceGroupName: activeRaceGroup?.name || null,
        raceEntries: raceEntries.map(r => ({
            favId: r.fav.id,
            route: r.route,
            provider: r.provider,
            minutes: r.minutes,
            time: r.time,
            walkMinutes: r.walkMinutes,
            leaveInMinutes: r.leaveInMinutes,
            leaveStatus: r.leaveStatus,
            isLast: r.isLast
        })),
        items: itemsWithEtas.map(({ fav, etas, walkMinutes, driftMinutes }) => ({
            id: fav.id,
            route: fav.route,
            provider: fav.provider,
            nickname: fav.nickname || '',
            dest_tc: fav.dest_tc || '',
            dest_en: fav.dest_en || '',
            stopNameTc: fav.stopNameTc || fav.stopName || '',
            stopName: fav.stopName || '',
            walkMinutes,
            driftMinutes,
            etas: (etas || []).slice(0, 3).map(e => ({
                minutes: e.minutes,
                time: e.time,
                catchable: e.catchable !== false,
                leaveInMinutes: e.leaveInMinutes,
                leaveStatus: e.leaveStatus,
                isLast: Boolean(e.isLast),
                ...(e._op ? { _op: e._op } : {}),
                ...(e.plat ? { plat: e.plat } : {})
            }))
        }))
    };

    const badgeScene = resolved.scene
        ? resolved.scene
        : {
            badgeMode: settings.globalBadgeMode || 'soonest',
            badgeFavId: settings.globalBadgeFavId || ''
        };
    const badge = itemsWithEtas.length > 0
        ? SceneEngine.pickBadgeEta(badgeScene, itemsWithEtas, effectiveStealth, {
            raceFavIds: activeRaceGroup?.favIds || [],
            showLeaveCountdown: settings.showLeaveCountdown !== false,
            silentAlertDot: hasRecentSilentAlert && effectiveStealth
        })
        : { text: '', color: '#475569', item: null, minutes: null, leaveInMinutes: null };

    snapshot.badgeFavId = badge.item?.fav?.id || null;
    snapshot.badgeRoute = badge.item?.fav?.route || '';
    snapshot.badgeProvider = badge.item?.fav?.provider || '';
    snapshot.badgeStopName = badge.item?.fav?.nickname || badge.item?.fav?.stopNameTc || badge.item?.fav?.stopName || '';
    snapshot.badgeMinutes = badge.minutes;
    snapshot.badgeText = badge.text;

    await Storage.set('sceneSnapshot', snapshot);

    if (chrome.action) {
        if (settings.toolbarBadge !== false && itemsWithEtas.length > 0) {
            await chrome.action.setBadgeText({ text: badge.text });
            if (badge.text) {
                await chrome.action.setBadgeBackgroundColor({ color: badge.color });
                if (chrome.action.setBadgeTextColor) {
                    await chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
                }
            }
            if (chrome.action.setTitle) {
                const title = SceneEngine.formatHoverTooltip({
                    scene: resolved.scene,
                    matchedTriggers: resolved.matchedTriggers,
                    items: itemsWithEtas,
                    stealthMode: effectiveStealth,
                    lang: settings.language || 'zh-HK',
                    updatedTimeStr,
                    weather,
                    stealthTitle: settings.stealthTitle || '',
                    stealthSkin: settings.stealthSkin || 'notes',
                    badgeItem: badge.item || null
                });
                await chrome.action.setTitle({ title });
            }
        } else {
            await chrome.action.setBadgeText({ text: '' });
            if (chrome.action.setTitle) {
                await chrome.action.setTitle({ title: effectiveStealth ? (settings.stealthTitle || 'ETA') : 'EasyETA_HK' });
            }
        }
    }

    return snapshot;
}

if (chrome.commands?.onCommand) {
    chrome.commands.onCommand.addListener(async (command) => {
        if (command === 'toggle-stealth') {
            try {
                const settings = await Storage.getSettings();
                const next = !settings.stealthMode;
                await Storage.saveSettings({ ...settings, stealthMode: next });
                await syncSceneAndBadge();
                chrome.runtime.sendMessage({ action: 'stealthChanged', stealthMode: next }).catch(() => {});
            } catch (error) {
                console.error('Failed to toggle stealth command:', error);
            }
        }
    });
}

// Chrome Omnibox keyword `eta` for instant address-bar blind peeking
function escapeXml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

if (chrome.omnibox) {
    chrome.omnibox.onInputChanged.addListener(async (text, suggest) => {
        try {
            const q = String(text || '').trim().toLowerCase();
            const [snapshot, settings] = await Promise.all([
                Storage.get('sceneSnapshot'),
                Storage.getSettings()
            ]);
            const isZh = (settings.language || 'zh-HK') === 'zh-HK';
            const stealth = Boolean(settings.stealthMode || snapshot?.stealthMode);
            const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
            const filtered = q
                ? items.filter(it =>
                    String(it.route || '').toLowerCase().includes(q) ||
                    String(it.nickname || '').toLowerCase().includes(q) ||
                    String(it.stopNameTc || '').toLowerCase().includes(q) ||
                    String(it.stopName || '').toLowerCase().includes(q)
                )
                : items;

            const suggestions = filtered.slice(0, 6).map(it => {
                const label = it.nickname || (isZh ? (it.stopNameTc || it.stopName) : (it.stopName || it.stopNameTc));
                const etaStr = (it.etas && it.etas.length)
                    ? it.etas.slice(0, 3).map(e => {
                        let s = e.minutes <= 0 ? (isZh ? '到站' : 'Now') : `${e.minutes}${isZh ? '分' : 'm'}`;
                        if (e.catchable === false) s = `${s}(趕唔切)`;
                        else if (it.walkMinutes > 0 && e.leaveStatus === 'leave_now') s = isZh ? `${s}[出發]` : `${s}[GO]`;
                        if (e.isLast) s += isZh ? '[尾]' : '[L]';
                        return s;
                    }).join(' / ')
                    : (isZh ? '暫無班次' : 'No ETA');
                const head = stealth ? `${it.route} · ${label}` : `${it.route} → ${label}`;
                return {
                    content: `route:${it.route}`,
                    description: `${escapeXml(head)}  <dim>— ${escapeXml(etaStr)}</dim>`
                };
            });

            if (q && suggestions.length === 0) {
                suggestions.push({
                    content: `search:${text.trim()}`,
                    description: escapeXml(isZh ? `在 EasyETA 搜尋路線「${text.trim()}」` : `Search route "${text.trim()}" in EasyETA`)
                });
            }
            if (chrome.omnibox.setDefaultSuggestion) {
                const sceneTitle = snapshot?.sceneName || (isZh ? '全部最愛' : 'All Favorites');
                const wTxt = snapshot?.weather ? (isZh ? snapshot.weather.badgeTextTc : snapshot.weather.badgeTextEn) : '';
                chrome.omnibox.setDefaultSuggestion({
                    description: escapeXml(`${stealth ? (settings.stealthTitle || 'ETA') : 'EasyETA'} · ${sceneTitle}${wTxt ? ` ${wTxt}` : ''}`)
                });
            }
            suggest(suggestions);
        } catch (_) {
            suggest([]);
        }
    });

    chrome.omnibox.onInputEntered.addListener(async (text) => {
        const raw = String(text || '').trim();
        if (raw.startsWith('search:') || (!raw.startsWith('route:') && raw)) {
            const url = chrome.runtime.getURL('popup/popup.html#search');
            try { await chrome.tabs.create({ url }); } catch (_) {}
            return;
        }
        await openExtensionUi();
    });
}

// Test a rule without saving it
async function testRule(rule, sendPreviewNotification = false) {
    try {
        const context = await buildEvaluationContext(rule);
        const withinSchedule = RuleEngine.isWithinSchedule(rule, context.currentTime);
        const shouldTrigger = rule.thresholdMinutes != null
            ? (withinSchedule && Number.isFinite(context.eta?.next) && context.eta.next <= rule.thresholdMinutes)
            : await RuleEngine.evaluate({ ...rule, enabled: true }, context);

        if (sendPreviewNotification) {
            const action = (rule.actions && rule.actions.find(a => a.type === 'notification')) || {
                type: 'notification',
                title: rule.name || `${rule.route || ''} bus alert`.trim(),
                message: rule.message || `{{eta.next}} min at {{stopName}}`,
                priority: 'normal'
            };
            await showNotification(action, { ...context, isManualTest: true });
        }
        
        return {
            success: true,
            shouldTrigger,
            withinSchedule,
            context
        };
    } catch (error) {
        return {
            success: false,
            error: error.message
        };
    }
}

// Refresh ETA for a stop
async function refreshETA(stopId) {
    try {
        const etas = await API.getETA(stopId);
        return etas;
    } catch (error) {
        console.error('Error refreshing ETA:', error);
        return [];
    }
}

const FLOATING_CS_ID = 'easyeta-floating-eta';
const OPTIONAL_ALL_SITES = ['http://*/*', 'https://*/*'];

async function syncFloatingContentScript(settingsInput = null) {
    if (!chrome.scripting?.registerContentScripts || !chrome.permissions?.contains) {
        return false;
    }
    try {
        const settings = settingsInput || await Storage.getSettings();
        const mode = settings?.floatingWidget?.mode || 'off';
        const hasPerm = await chrome.permissions.contains({ origins: OPTIONAL_ALL_SITES });
        const existing = chrome.scripting.getRegisteredContentScripts
            ? await chrome.scripting.getRegisteredContentScripts({ ids: [FLOATING_CS_ID] })
            : [];
        const isRegistered = existing.some(s => s.id === FLOATING_CS_ID);

        if (mode !== 'off' && hasPerm) {
            if (!isRegistered) {
                await chrome.scripting.registerContentScripts([{
                    id: FLOATING_CS_ID,
                    matches: OPTIONAL_ALL_SITES,
                    js: ['content/floating-eta.js'],
                    runAt: 'document_idle'
                }]);
            }
            return true;
        } else if (isRegistered) {
            await chrome.scripting.unregisterContentScripts({ ids: [FLOATING_CS_ID] });
        }
        return false;
    } catch (error) {
        console.error('Failed to sync floating content script:', error);
        return false;
    }
}

if (chrome.permissions?.onAdded) {
    chrome.permissions.onAdded.addListener(() => {
        syncFloatingContentScript().catch(() => {});
    });
}
if (chrome.permissions?.onRemoved) {
    chrome.permissions.onRemoved.addListener(() => {
        syncFloatingContentScript().catch(() => {});
    });
}

// Ensure alarm exists when service worker starts
setupRuleChecking().catch(error => {
    console.error('Failed to setup rule checking:', error);
});

syncSceneAndBadge().catch(error => {
    console.error('Failed to sync initial scene badge:', error);
});

syncFloatingContentScript().catch(error => {
    console.error('Failed to sync floating content script:', error);
});

console.log('EasyETA_HK service worker loaded');
