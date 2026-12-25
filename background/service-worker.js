// Background Service Worker
// Handles alarms, notifications, and rule evaluation

importScripts('../scripts/storage.js', '../scripts/api.js', '../scripts/rule-engine.js');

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
    } catch (error) {
        console.error('Error during extension installation:', error);
    }
});

chrome.runtime.onStartup.addListener(async () => {
    try {
        await setupRuleChecking();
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

// Show notification
async function showNotification(action = {}, context = {}) {
    // Replace template variables in title and message
    const title = replaceTemplateVars(action.title, context) || 'EasyETA_HK';
    const message = replaceTemplateVars(action.message, context) || '';
    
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
            return false;
            
        default:
            sendResponse({ error: 'Unknown action' });
    }
});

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
            await showNotification(action, context);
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

// Ensure alarm exists when service worker starts
setupRuleChecking().catch(error => {
    console.error('Failed to setup rule checking:', error);
});

console.log('EasyETA_HK service worker loaded');
