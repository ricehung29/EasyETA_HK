// EasyETA_HK Internationalization (i18n) System
// Supports English (en) and Traditional Chinese (zh-HK)

const I18n = {
    _currentLang: 'en',
    _listeners: [],

    translations: {
        'en': {
            // App
            'app.name': 'EasyETA',
            'app.title': 'EasyETA_HK - HK Bus Tracker',

            // Navigation
            'nav.home': 'Home',
            'nav.search': 'Search',
            'nav.settings': 'Settings',

            // Home
            'home.favorites': 'Favorites',
            'home.recent': 'Recent Searches',
            'home.no_favorites': 'No favorites in this category',
            'home.no_favorites_all': 'No favorites yet',
            'home.no_recent': 'No recent searches',
            'home.show_more': 'Show {count} more...',
            'home.all_favorites': 'All Favorites',
            'home.last_viewed': 'Last viewed: {date}',
            'home.start_search': 'Search for a route',
            'search.hint_route': 'Type a route number to see both directions',
            'search.hint_stop': 'Type a stop name to see buses arriving there',
            'details.from_stop': 'Buses at this stop',
            'details.arriving': 'Now',


            // Search
            'search.placeholder': 'Route or stop (e.g. 968, Central)',
            'search.placeholder_stop': 'Stop name (e.g. Central, 中環)',
            'search.searching': 'Searching...',
            'search.no_results': 'No routes found',
            'search.no_results_stop': 'No routes or stops found',
            'search.error': 'Error searching: {message}',
            'search.search_routes': 'Routes',
            'search.search_stops': 'Stops',

            // Route Details
            'details.to': 'To {dest}',
            'details.from': 'From {orig}',
            'details.loading': 'Loading stops...',
            'details.no_stops': 'No stops found',
            'details.loading_eta': 'Loading real-time data...',
            'details.no_scheduled': 'No scheduled bus',
            'details.error_eta': 'Error loading data',
            'details.error_stops': 'Error loading stops',

            // Favorites
            'fav.add_title': 'Added to Favourites',
            'fav.add_message': 'Stop added to your favourites successfully.',
            'fav.add_message_folder': 'Stop added to folder successfully.',
            'fav.exists_title': 'Already Added',
            'fav.exists_message': 'This stop is already in your favourites.',
            'fav.updated_title': 'Updated',
            'fav.updated_message': 'Favorite has been updated successfully.',
            'fav.remove': 'Remove from favourites',
            'fav.add': 'Add to favourites',
            'fav.choose_folder': 'Choose Folder',
            'fav.select_folder': 'Select a folder for this favorite:',
            'fav.unassigned': 'Unassigned',
            'fav.cancel': 'Cancel',
            'fav.add_favorite': 'Add Favorite',
            'fav.ok': 'OK',

            // Settings (popup)
            'settings.open': 'Open Settings',
            'settings.subtitle': 'Manage rules, favorites, and preferences',
            'settings.dark_mode': 'Dark Mode',
            'settings.dark_mode_desc': 'Enable dark theme for the extension',
            'settings.auto_refresh': 'Auto Refresh (30s)',
            'settings.auto_refresh_desc': 'Automatically refresh ETA data every 30 seconds',
            'settings.language': 'Language',
            'settings.language_desc': 'Choose display language',
            'settings.reset_all': 'Reset All Data',
            'settings.reset_desc': 'Remove all favorites and history',
            'settings.reset_confirm': 'Are you sure you want to reset all data? This cannot be undone.',
            'settings.reset_title': 'Reset All Data',
            'settings.reset_button': 'Reset',

            // Options page
            'options.favorites': 'Favorites',
            'options.settings': 'Settings',
            'options.data': 'Data',
            'options.about': 'About',
            'options.folders_favorites': 'Folders & Favorites',
            'options.priority_order': 'Priority Order',
            'options.add_folder': 'Add Folder',
            'options.add_favourite': 'Add Favourite',
            'options.app_settings': 'App Settings',
            'options.test_notification': 'Test Notification',
            'options.test_notification_desc': 'Send a test notification to verify functionality',
            'options.test': 'Test',
            'options.version': 'Version',
            'options.backup_restore': 'Backup & Restore',
            'options.export_data': 'Export Data',
            'options.export_desc': 'Save your favorites to a file',
            'options.export_json': 'Export JSON',
            'options.import_data': 'Import Data',
            'options.import_desc': 'Restore from a backup file',
            'options.import': 'Import',
            'options.danger_zone': 'Danger Zone',
            'options.clear_all': 'Clear All Data',
            'options.clear_all_desc': 'Remove all favorites and history',
            'options.clear_everything': 'Clear Everything',
            'options.storage_usage': 'Storage Usage',
            'options.calculating': 'Calculating...',
            'options.storage_used': '{size} KB used by EasyETA',
            'options.no_folders': 'No folders or favorites created yet',
            'options.no_folders_desc': 'Create folders to organize your favorites into categories.',
            'options.favorites_count': '{count} favorites',
            'options.no_folder': 'No Folder',
            'options.unassigned': 'Unassigned Favorites',
            'options.edit': 'Edit',
            'options.delete': 'Delete',
            'options.save': 'Save',
            'options.cancel': 'Cancel',
            'options.remove_favorite': 'Remove Favorite',
            'options.save_changes': 'Save Changes',
            'options.edit_favorite': 'Edit Favorite',
            'options.folder': 'Folder:',
            'options.search_route': 'Search Route',
            'options.placeholder_route': 'e.g. 968, 1A',
            'options.direction': 'Direction',
            'options.select_stop': 'Select Stop',
            'options.select_direction': 'Select direction first...',
            'options.rule_name': 'Rule Name (Optional)',
            'options.placeholder_rule_name': 'e.g. Morning Bus',

            // Folder editor
            'folder.add': 'Add Folder',
            'folder.edit': 'Edit Folder',
            'folder.name': 'Name:',
            'folder.name_placeholder': 'e.g., Work Routes',
            'folder.color': 'Color:',
            'folder.days': 'Days:',
            'folder.per_day': 'Use different times per day',
            'folder.time_range': 'Time Range:',
            'folder.help': 'Favorites in this folder will appear during the selected days and time range',
            'folder.missing_name': 'Please enter a folder name.',
            'folder.conflict_title': 'Timeslot Conflict',
            'folder.conflict_save': 'Save Anyway',
            'folder.delete_confirm': 'Delete this folder? Favorites in this folder will be moved to "No Folder".',
            'folder.priority_title': 'Folder Priority Order',
            'folder.priority_help': 'Drag or use arrows to reorder folders. Higher priority folders appear first when timeslots overlap.',
            'folder.priority_saved': 'Folder priority order has been saved.',
            'folder.priority_updated': 'Priority Updated',

            // Modal
            'modal.confirm': 'OK',
            'modal.cancel': 'Cancel',

            // Timeslot
            'timeslot.none': 'No specific timeslot',
            'timeslot.no_config': 'No times configured',
            'timeslot.max_range': '(max range)',
            'timeslot.custom': 'Custom...',

            // About
            'about.description': 'A fast, privacy-focused Hong Kong bus tracker supporting KMB, CTB, and GMB.',

            // Data
            'data.import_success': 'Import successful! Reloading page...',
            'data.import_error': 'Error parsing file: {message}',
            'data.clear_confirm': "Type 'DELETE' to confirm clearing all data.",
            'data.clear_prompt': "Type 'DELETE' to confirm clearing all data.",
            'data.clear_success': 'All data cleared.',
            'data.select_file': 'Please select a JSON file first',
            'data.backup_file': 'easyeta-backup-{date}.json',

            // Search types
            'search_type.route': 'Route',
            'search_type.stop': 'Stop',

            // Regions
            'region.HKI': 'HKI',
            'region.KLN': 'KLN',
            'region.NT': 'NT',

            // Favorites nickname
            'fav.nickname': 'Nickname (optional):',
            'fav.nickname_placeholder': 'e.g. Home stop, Office',

            // Test notification feedback
            'options.test_sent': 'Test notification sent!',
            'options.test_failed': 'Notification failed: {message}',

            // Rules tab
            'options.rules': 'Rules',
            'rules.title': 'Notification Rules',
            'rules.add': 'Add Rule',
            'rules.empty': 'No notification rules yet.',
            'rules.empty_desc': 'Create a rule to be notified when a bus is approaching.',
            'rules.edit': 'Edit',
            'rules.test': 'Test',
            'rules.pause': 'Pause',
            'rules.enable': 'Enable',
            'rules.delete': 'Delete',
            'rules.enabled': 'Enabled',
            'rules.paused': 'Paused',
            'rules.eta_within': 'ETA ≤ {min} min',
            'rules.test_result_title': 'Rule Test Result',
            'rules.test_triggered': 'This rule WOULD trigger right now!',
            'rules.test_not_triggered': 'This rule would NOT trigger right now.',
            'rules.test_no_eta': 'No live ETA available right now.',
            'rules.test_eta_line': 'Next bus: {min} min ({time})',
            'rules.test_schedule_on': 'Schedule: Active now',
            'rules.test_schedule_off': 'Schedule: Inactive right now',
            'rules.send_preview': 'Send Preview Notification',
            'rules.preview_sent': 'Preview notification sent.',
            'rules.delete_confirm': 'Delete this notification rule?',

            // Rule Editor Wizard
            'wizard.new_title': 'New ETA Notification',
            'wizard.edit_title': 'Edit ETA Notification',
            'wizard.step1': '1. Route & stop',
            'wizard.step2': '2. Trigger',
            'wizard.step3': '3. Schedule',
            'wizard.search_route': 'Search route',
            'wizard.operator_dir': 'Operator and direction',
            'wizard.stop': 'Stop',
            'wizard.loading_stops': 'Loading stops...',
            'wizard.when_notify': 'When should we notify you?',
            'wizard.within': 'When next bus is within',
            'wizard.arriving': 'When bus is arriving (1 minute)',
            'wizard.min_option': '{min} minute(s)',
            'wizard.schedule_title': 'Active schedule',
            'wizard.schedule_desc': 'Choose when the alert should be active.',
            'wizard.time_range': 'Time range',
            'wizard.to': 'to',
            'wizard.days': 'Days',
            'wizard.rule_name': 'Rule name (optional)',
            'wizard.rule_name_placeholder': 'Morning commute',
            'wizard.custom_msg': 'Custom message (optional)',
            'wizard.custom_msg_placeholder': '{{route}} in {{eta.next}} min at {{stopName}}',
            'wizard.custom_msg_hint': 'Variables: {{route}}, {{eta.next}}, {{eta.time}}, {{stopName}}',
            'wizard.back': 'Back',
            'wizard.next': 'Next',
            'wizard.create': 'Create rule',
            'wizard.save': 'Save changes',
            'wizard.invalid_schedule': 'Choose at least one day and a valid time range.',
            'day.mon': 'Mon',
            'day.tue': 'Tue',
            'day.wed': 'Wed',

            // Stealth Mode, Toolbar Badge & Floating Bar
            'header.stealth_title': 'Notes',
            'stealth.tooltip': 'Stealth Work Mode (Alt+S)',
            'settings.stealth_mode': 'Stealth Work Mode',
            'settings.stealth_mode_desc': 'Monochrome understated layout for discreet checking (Alt+Shift+S)',
            'settings.toolbar_badge': 'Toolbar Icon Countdown',
            'settings.toolbar_badge_desc': 'Show next bus minutes on the extension icon and hover tooltip',
            'settings.floating_widget': 'Webpage Mini ETA Bar',
            'settings.floating_widget_desc': 'On-demand for current tab by default, or opt in to auto-show on all sites',
            'floating.off': 'Off',
            'floating.approaching': 'When arriving soon',
            'floating.active_scene': 'Active scene only',
            'floating.always': 'Always show',
            'floating.threshold': 'Threshold (min)',
            'floating.show_this_tab': 'Show on this tab',
            'floating.shown_feedback': 'Shown on this tab',
            'floating.restricted_tab': 'Cannot show on browser internal pages',
            'floating.perm_auto': 'All sites enabled',
            'floating.perm_ondemand': 'On-demand (this tab only)',
            'floating.perm_revoke': 'Revoke',
            'floating.perm_enable': 'Enable all sites',
            'floating.perm_denied': 'Permission not granted — you can still use "Show on this tab".',

            // Smart Scenes
            'scene.auto_label': 'Auto Scene',
            'scene.manual_label': 'Manual',
            'scene.resume_auto': 'Resume Auto',
            'scene.all_routes': 'All Favorites',
            'scene.reason.network': 'Network',
            'scene.reason.location': 'Location',
            'scene.reason.time': 'Schedule',
            'scene.reason.manual': 'Manual',
            'options.smart_scenes': 'Smart Scenes & Favorites',
            'options.add_scene': 'Add Scene',
            'scene.live_context': 'Live Context',
            'scene.current_network': 'Network',
            'scene.current_location': 'Location',
            'scene.detect_network': 'Detect Network',
            'scene.detect_location': 'Update Location',
            'scene.detecting': 'Detecting...',
            'scene.not_detected': 'Not detected',
            'scene.active_now': 'Active Scene',
            'scene.none_active': 'No auto scene matched',
            'scene.network_title': 'Network Auto-Switch',
            'scene.network_enable': 'Match office/home network',
            'scene.network_label': 'Network Label',
            'scene.network_label_ph': 'e.g. Office Wi-Fi',
            'scene.network_ips': 'IP / Subnet / CIDR (comma separated)',
            'scene.network_ips_ph': 'e.g. 203.198.45.*, 10.24.0.0/16',
            'scene.use_my_ip': 'Use Exact IP',
            'scene.use_my_subnet': 'Remember Subnet (.*)',
            'scene.isp_keyword': 'ISP / Org keyword (optional)',
            'scene.isp_keyword_ph': 'e.g. HKT, Science Park',
            'scene.location_title': 'Location Geofence',
            'scene.location_enable': 'Match place / district radius',
            'scene.hk_preset': 'HK District Preset',
            'scene.choose_preset': 'Choose HK district...',
            'scene.use_my_location': 'Use Current Location',
            'scene.location_label': 'Place Label',
            'scene.location_label_ph': 'e.g. Central Office',
            'scene.radius': 'Radius (m)',
            'scene.auto_stealth': 'Auto-enable Stealth Mode in this scene',
            'scene.badge_target': 'Toolbar Icon Countdown',
            'scene.badge_soonest': 'Soonest bus in scene',
            'scene.badge_first': 'First favourite in scene',
            'scene.schedule_title': 'Schedule (Optional)',
            'scene.help': 'Network or location matches take priority over schedule-only scenes. Combine network + time for e.g. Office Lunch vs Going Home.',
            'scene.reason.weather': 'Weather',
            'scene.weather_title': 'Weather Trigger (HKO)',
            'scene.weather_none': 'Disabled',
            'scene.weather_any_rain': 'Any Rain',
            'scene.weather_amber_rain': 'Amber Rain+',
            'scene.weather_red_black_rain': 'Red / Black Rain',
            'scene.weather_t1_plus': 'Signal No. 1+',
            'scene.weather_t3_plus': 'Signal No. 3+',
            'scene.weather_t8_plus': 'Signal No. 8+',
            'scene.weather_thunderstorm': 'Thunderstorm Warning',
            'scene.weather_red_black_rain_or_t3': 'Red/Black Rain or T3+',
            'scene.default_walk': 'Default walk time (min)',
            'scene.default_walk_hint': 'Filter out buses you cannot catch before leaving your desk',
            'scene.badge_race': 'Fastest in Race Group',
            'scene.templates_btn': 'Templates',
            'scene.templates_title': '1-Click HK Scene Templates',
            'scene.templates_desc': 'Create ready-to-use scenes tailored for Hong Kong commuters. Add your stops afterwards.',
            'scene.template_apply': 'Add Scene',
            'scene.template_added': 'Added!',
            'scene.weather_now': 'Weather',
            'scene.refresh_weather': 'Refresh Weather',
            'walk.label': 'Walk time (min)',
            'walk.hint': 'e.g. 7 min lift + walk from desk to stop',
            'walk.miss': 'Miss',
            'walk.leave_now': 'Leave now',
            'walk.leave_in': 'Go in {min}m',
            'eta.last_bus': 'Last',
            'eta.delay': 'Delay +{min}m',
            'eta.joint_merged': 'KMB+CTB',
            'race.btn': 'Race Groups',
            'race.title': 'Fastest Route Race',
            'race.manage_title': 'Manage Race Groups',
            'race.manage_desc': 'Combine 2+ interchangeable routes (e.g. 960/961/968) into one live ranking card.',
            'race.create': 'Create Group',
            'race.name_ph': 'e.g. WHT Home Race',
            'race.scene_bind': 'Show in scene',
            'race.empty': 'No race groups yet.',
            'race.select_favs': 'Select 2 or more routes',
            'transfer.title': 'Transfer Chain (Optional)',
            'transfer.to': 'Connects to',
            'transfer.none': 'None',
            'transfer.ride_min': 'Ride time (min)',
            'transfer.summary': 'Arr {time} → wait {wait}m',
            'transfer.no_leg2': 'Arr {time} · no leg 2 ETA',
            'stealth.memo_ph': 'Meeting notes / TODOs...',
            'stealth.silent_alert': 'Alert fired silently',
            'stealth.clear_alert': 'Dismiss',
            'settings.silent_alerts': 'Silent Alerts in Stealth',
            'settings.silent_alerts_desc': 'No toast popups during Share Screen; show badge dot',
            'settings.stealth_title': 'Disguise Title',
            'settings.stealth_title_desc': 'Custom header text in Stealth Mode',
            'settings.stealth_title_ph': 'Notes',
            'settings.stealth_skin': 'Stealth Interface Style',
            'settings.stealth_skin_desc': 'Choose how Stealth Mode looks on screen',
            'stealth.skin_excel': 'Excel',
            'stealth.skin_teams': 'Teams',
            'stealth.skin_notes': 'Notes (Legacy)',
            'stealth.memo_teams_ph': 'Type a message...',
            'settings.popup_eta_count': 'ETAs per Route',
            'settings.popup_eta_count_desc': 'How many upcoming arrivals to show per route',
            'badge.showing_label': 'Icon badge',
            'badge.auto_soonest': 'Auto (Soonest)',
            'badge.auto_first': 'First route',
            'badge.auto_race': 'Fastest group',
            'badge.pin_tooltip': 'Show this route on toolbar icon',
            'badge.pinned_tooltip': 'Showing on toolbar icon',
            'settings.merge_joint': 'Merge Joint KMB+CTB',
            'settings.merge_joint_desc': 'Combine alternating KMB & CTB cross-harbour ETAs',
            'settings.leave_countdown': 'Leave-Now Countdown',
            'settings.leave_countdown_desc': 'Filter uncatchable buses using walk time',
            'settings.weather_enabled': 'HKO Weather Alerts',
            'settings.weather_enabled_desc': 'Umbrella pill & rainstorm/typhoon auto-scenes',
            'day.thu': 'Thu',
            'day.fri': 'Fri',
            'day.sat': 'Sat',
            'day.sun': 'Sun',
        },

        'zh-HK': {
            // App
            'app.name': 'EasyETA',
            'app.title': 'EasyETA_HK - 香港巴士追蹤',

            // Navigation
            'nav.home': '首頁',
            'nav.search': '搜尋',
            'nav.settings': '設定',

            // Home
            'home.favorites': '我的最愛',
            'home.recent': '最近搜尋',
            'home.no_favorites': '此分類沒有最愛',
            'home.no_favorites_all': '暫無最愛',
            'home.no_recent': '暫無最近搜尋',
            'home.show_more': '顯示多 {count} 個...',
            'home.all_favorites': '所有最愛',
            'home.last_viewed': '上次瀏覽：{date}',
            'home.start_search': '搜尋路線',
            'search.hint_route': '輸入路線號碼以查看兩個方向',
            'search.hint_stop': '輸入站名以查看到站巴士',
            'details.from_stop': '此站路線',
            'details.arriving': '即將到站',


            // Search
            'search.placeholder': '路線或站名（例如 968, 中環）',
            'search.placeholder_stop': '站名（例如 中環, Central）',
            'search.searching': '搜尋中...',
            'search.no_results': '找不到路線',
            'search.no_results_stop': '找不到路線或站點',
            'search.error': '搜尋錯誤：{message}',
            'search.search_routes': '路線',
            'search.search_stops': '站點',

            // Route Details
            'details.to': '往 {dest}',
            'details.from': '由 {orig}',
            'details.loading': '載入站點中...',
            'details.no_stops': '找不到站點',
            'details.loading_eta': '載入實時數據中...',
            'details.no_scheduled': '沒有預定班次',
            'details.error_eta': '載入數據錯誤',
            'details.error_stops': '載入站點錯誤',

            // Favorites
            'fav.add_title': '已加入最愛',
            'fav.add_message': '站點已成功加入最愛。',
            'fav.add_message_folder': '站點已成功加入資料夾。',
            'fav.exists_title': '已加入',
            'fav.exists_message': '此站點已存在於你的最愛中。',
            'fav.updated_title': '已更新',
            'fav.updated_message': '最愛已成功更新。',
            'fav.remove': '從最愛中移除',
            'fav.add': '加入最愛',
            'fav.choose_folder': '選擇資料夾',
            'fav.select_folder': '為此最愛選擇資料夾：',
            'fav.unassigned': '未分類',
            'fav.cancel': '取消',
            'fav.add_favorite': '加入最愛',
            'fav.ok': '確定',

            // Settings (popup)
            'settings.open': '開啟設定',
            'settings.subtitle': '管理規則、最愛和偏好設定',
            'settings.dark_mode': '深色模式',
            'settings.dark_mode_desc': '啟用擴充功能的深色主題',
            'settings.auto_refresh': '自動更新（30秒）',
            'settings.auto_refresh_desc': '每30秒自動更新ETA數據',
            'settings.language': '語言',
            'settings.language_desc': '選擇顯示語言',
            'settings.reset_all': '重設所有數據',
            'settings.reset_desc': '移除所有最愛和歷史記錄',
            'settings.reset_confirm': '你確定要重設所有數據嗎？此操作無法撤銷。',
            'settings.reset_title': '重設所有數據',
            'settings.reset_button': '重設',

            // Options page
            'options.favorites': '最愛',
            'options.settings': '設定',
            'options.data': '數據',
            'options.about': '關於',
            'options.folders_favorites': '資料夾與最愛',
            'options.priority_order': '優先順序',
            'options.add_folder': '新增資料夾',
            'options.add_favourite': '新增最愛',
            'options.app_settings': '應用程式設定',
            'options.test_notification': '測試通知',
            'options.test_notification_desc': '發送測試通知以驗證功能',
            'options.test': '測試',
            'options.version': '版本',
            'options.backup_restore': '備份與還原',
            'options.export_data': '匯出數據',
            'options.export_desc': '將最愛儲存到檔案',
            'options.export_json': '匯出 JSON',
            'options.import_data': '匯入數據',
            'options.import_desc': '從備份檔案還原',
            'options.import': '匯入',
            'options.danger_zone': '危險區域',
            'options.clear_all': '清除所有數據',
            'options.clear_all_desc': '移除所有最愛和歷史記錄',
            'options.clear_everything': '清除全部',
            'options.storage_usage': '儲存空間使用量',
            'options.calculating': '計算中...',
            'options.storage_used': 'EasyETA 使用了 {size} KB',
            'options.no_folders': '尚未建立資料夾或最愛',
            'options.no_folders_desc': '建立資料夾以將最愛分類整理。',
            'options.favorites_count': '{count} 個最愛',
            'options.no_folder': '無資料夾',
            'options.unassigned': '未分類最愛',
            'options.edit': '編輯',
            'options.delete': '刪除',
            'options.save': '儲存',
            'options.cancel': '取消',
            'options.remove_favorite': '移除最愛',
            'options.save_changes': '儲存變更',
            'options.edit_favorite': '編輯最愛',
            'options.folder': '資料夾：',
            'options.search_route': '搜尋路線',
            'options.placeholder_route': '例如 968, 1A',
            'options.direction': '方向',
            'options.select_stop': '選擇站點',
            'options.select_direction': '請先選擇方向...',
            'options.rule_name': '規則名稱（可選）',
            'options.placeholder_rule_name': '例如 早上巴士',

            // Folder editor
            'folder.add': '新增資料夾',
            'folder.edit': '編輯資料夾',
            'folder.name': '名稱：',
            'folder.name_placeholder': '例如：工作路線',
            'folder.color': '顏色：',
            'folder.days': '日子：',
            'folder.per_day': '每日不同時間',
            'folder.time_range': '時間範圍：',
            'folder.help': '此資料夾中的最愛將在選定的日子和時間範圍內顯示',
            'folder.missing_name': '請輸入資料夾名稱。',
            'folder.conflict_title': '時間衝突',
            'folder.conflict_save': '仍要儲存',
            'folder.delete_confirm': '刪除此資料夾？資料夾中的最愛將移至「無資料夾」。',
            'folder.priority_title': '資料夾優先順序',
            'folder.priority_help': '拖曳或使用箭頭重新排序。當時間重疊時，優先順序較高的資料夾會優先顯示。',
            'folder.priority_saved': '資料夾優先順序已儲存。',
            'folder.priority_updated': '優先順序已更新',

            // Modal
            'modal.confirm': '確定',
            'modal.cancel': '取消',

            // Timeslot
            'timeslot.none': '無特定時間',
            'timeslot.no_config': '未設定時間',
            'timeslot.max_range': '（最大範圍）',
            'timeslot.custom': '自訂...',

            // About
            'about.description': '一個快速、注重隱私的香港巴士追蹤工具，支援九巴、城巴、綠色小巴及新大嶼山巴士。',

            // Data
            'data.import_success': '匯入成功！正在重新載入頁面...',
            'data.import_error': '解析檔案錯誤：{message}',
            'data.clear_confirm': "請輸入 'DELETE' 以確認清除所有數據。",
            'data.clear_prompt': "請輸入 'DELETE' 以確認清除所有數據。",
            'data.clear_success': '所有數據已清除。',
            'data.select_file': '請先選擇一個 JSON 檔案',
            'data.backup_file': 'easyeta-backup-{date}.json',

            // Search types
            'search_type.route': '路線',
            'search_type.stop': '站點',

            // Regions
            'region.HKI': '港島',
            'region.KLN': '九龍',
            'region.NT': '新界',

            // Favorites nickname
            'fav.nickname': '別名（可選）：',
            'fav.nickname_placeholder': '例如：屋企站、公司',

            // Test notification feedback
            'options.test_sent': '測試通知已發送！',
            'options.test_failed': '發送通知失敗：{message}',

            // Rules tab
            'options.rules': '通知規則',
            'rules.title': '通知規則',
            'rules.add': '新增規則',
            'rules.empty': '尚未建立任何通知規則。',
            'rules.empty_desc': '建立規則以在巴士即將到站時收到提醒。',
            'rules.edit': '編輯',
            'rules.test': '測試',
            'rules.pause': '暫停',
            'rules.enable': '啟用',
            'rules.delete': '刪除',
            'rules.enabled': '已啟用',
            'rules.paused': '已暫停',
            'rules.eta_within': '到站 ≤ {min} 分鐘',
            'rules.test_result_title': '規則測試結果',
            'rules.test_triggered': '此規則目前會觸發通知！',
            'rules.test_not_triggered': '此規則目前不會觸發通知。',
            'rules.test_no_eta': '暫時沒有實時到站數據。',
            'rules.test_eta_line': '下班車：{min} 分鐘（{time}）',
            'rules.test_schedule_on': '時段：目前生效中',
            'rules.test_schedule_off': '時段：目前非生效時間',
            'rules.send_preview': '發送預覽通知',
            'rules.preview_sent': '已發送預覽通知。',
            'rules.delete_confirm': '確定刪除此通知規則？',

            // Rule Editor Wizard
            'wizard.new_title': '新增到站提醒',
            'wizard.edit_title': '編輯到站提醒',
            'wizard.step1': '1. 路線與站點',
            'wizard.step2': '2. 觸發條件',
            'wizard.step3': '3. 生效時段',
            'wizard.search_route': '搜尋路線',
            'wizard.operator_dir': '營辦商及方向',
            'wizard.stop': '巴士站',
            'wizard.loading_stops': '載入站點中...',
            'wizard.when_notify': '何時發送提醒？',
            'wizard.within': '當下班車在',
            'wizard.arriving': '當巴士即將到站（1 分鐘內）',
            'wizard.min_option': '{min} 分鐘內',
            'wizard.schedule_title': '生效時段',
            'wizard.schedule_desc': '選擇提醒規則的生效時間。',
            'wizard.time_range': '時間範圍',
            'wizard.to': '至',
            'wizard.days': '星期',
            'wizard.rule_name': '規則名稱（可選）',
            'wizard.rule_name_placeholder': '例如：返工巴士',
            'wizard.custom_msg': '自訂通知訊息（可選）',
            'wizard.custom_msg_placeholder': '{{route}} 將於 {{eta.next}} 分鐘到達 {{stopName}}',
            'wizard.custom_msg_hint': '可用變數：{{route}}、{{eta.next}}、{{eta.time}}、{{stopName}}',
            'wizard.back': '上一步',
            'wizard.next': '下一步',
            'wizard.create': '建立規則',
            'wizard.save': '儲存變更',
            'wizard.invalid_schedule': '請至少選擇一日及填寫有效的時間範圍。',
            'day.mon': '一',
            'day.tue': '二',
            'day.wed': '三',
            'day.thu': '四',
            'day.fri': '五',
            'day.sat': '六',
            'day.sun': '日',

            // Stealth Mode, Toolbar Badge & Floating Bar
            'header.stealth_title': '筆記',
            'stealth.tooltip': '扮工模式 (Alt+S)',
            'settings.stealth_mode': '扮工模式',
            'settings.stealth_mode_desc': '極簡灰階文字介面（Alt+Shift+S）',
            'settings.toolbar_badge': '工具列圖示倒數',
            'settings.toolbar_badge_desc': '右上角圖示顯示分鐘及提示',
            'settings.floating_widget': '網頁角落浮動提示條',
            'settings.floating_widget_desc': '預設按需要喺目前分頁顯示，亦可自選授權於所有網頁自動顯示',
            'floating.off': '關閉',
            'floating.approaching': '快到站時顯示',
            'floating.active_scene': '僅有生效場景時',
            'floating.always': '保持顯示',
            'floating.threshold': '提醒門檻（分鐘）',
            'floating.show_this_tab': '於目前分頁顯示',
            'floating.shown_feedback': '已於目前分頁顯示',
            'floating.restricted_tab': '未能於瀏覽器內部頁面顯示',
            'floating.perm_auto': '已啟用所有網頁',
            'floating.perm_ondemand': '按需要（僅目前分頁）',
            'floating.perm_revoke': '取消授權',
            'floating.perm_enable': '啟用所有網頁',
            'floating.perm_denied': '未授權所有網頁 — 你仍可按「於目前分頁顯示」。',

            // Smart Scenes
            'scene.auto_label': '自動場景',
            'scene.manual_label': '手動',
            'scene.resume_auto': '恢復自動',
            'scene.all_routes': '所有最愛',
            'scene.reason.network': '網絡',
            'scene.reason.location': '位置',
            'scene.reason.time': '時段',
            'scene.reason.manual': '手動',
            'options.smart_scenes': '智能場景與最愛',
            'options.add_scene': '新增場景',
            'scene.live_context': '目前偵測環境',
            'scene.current_network': '網絡',
            'scene.current_location': '位置',
            'scene.detect_network': '偵測網絡',
            'scene.detect_location': '更新位置',
            'scene.detecting': '偵測中...',
            'scene.not_detected': '尚未偵測',
            'scene.active_now': '目前生效場景',
            'scene.none_active': '暫無自動吻合場景',
            'scene.network_title': '網絡自動切換',
            'scene.network_enable': '符合公司／屋企網絡',
            'scene.network_label': '網絡名稱',
            'scene.network_label_ph': '例如：公司 Wi-Fi',
            'scene.network_ips': 'IP／網段／CIDR（逗號分隔）',
            'scene.network_ips_ph': '例如：203.198.45.*, 10.24.0.0/16',
            'scene.use_my_ip': '填入精確 IP',
            'scene.use_my_subnet': '記住目前網段 (.*)',
            'scene.isp_keyword': 'ISP／機構關鍵字（可選）',
            'scene.isp_keyword_ph': '例如：HKT、Science Park',
            'scene.location_title': '地址／位置圍欄',
            'scene.location_enable': '進入地區範圍自動切換',
            'scene.hk_preset': '香港常用地區',
            'scene.choose_preset': '選擇香港地區...',
            'scene.use_my_location': '使用目前位置',
            'scene.location_label': '地點名稱',
            'scene.location_label_ph': '例如：中環公司',
            'scene.radius': '範圍半徑（米）',
            'scene.auto_stealth': '進入此場景時自動開啟扮工模式',
            'scene.badge_target': '工具列圖示倒數路線',
            'scene.badge_soonest': '場景內最快到達的路線',
            'scene.badge_first': '場景內第一條收藏路線',
            'scene.schedule_title': '生效時段（可選）',
            'scene.help': '網絡或位置條件優先於純時間表；可配搭時間區分同一網絡下的「午飯」及「放工」場景。',
            'scene.reason.weather': '天氣',
            'scene.weather_title': '天文台天氣觸發',
            'scene.weather_none': '不啟用',
            'scene.weather_any_rain': '有雨 / 帶遮',
            'scene.weather_amber_rain': '黃雨以上',
            'scene.weather_red_black_rain': '紅雨／黑雨',
            'scene.weather_t1_plus': '1號風球以上',
            'scene.weather_t3_plus': '3號風球以上',
            'scene.weather_t8_plus': '8號風球以上',
            'scene.weather_thunderstorm': '雷暴警告',
            'scene.weather_red_black_rain_or_t3': '紅／黑雨或 3 號風球以上',
            'scene.default_walk': '預設步行時間（分鐘）',
            'scene.default_walk_hint': '自動淡化趕唔切嘅班次，只報趕到嘅車',
            'scene.badge_race': '比較群組最快班次',
            'scene.templates_btn': '場景範本',
            'scene.templates_title': '香港場景範本',
            'scene.templates_desc': '快速建立常用場景，之後再加入你常搭嘅車站。',
            'scene.template_apply': '套用',
            'scene.template_added': '已加入',
            'scene.weather_now': '天氣',
            'scene.refresh_weather': '更新天氣',
            'walk.label': '步行時間（分鐘）',
            'walk.hint': '例如：等𨋢＋行去車站需時 7 分鐘',
            'walk.miss': '趕唔切',
            'walk.leave_now': '而家出發',
            'walk.leave_in': '{min} 分鐘後出發',
            'eta.last_bus': '尾班',
            'eta.delay': '延誤 +{min}m',
            'eta.joint_merged': '九巴城巴聯營',
            'race.btn': '比較群組',
            'race.title': '多線最快比較',
            'race.manage_title': '管理多線比較群組',
            'race.manage_desc': '將 2 條或以上同方向路線（如 960/961/968）合併顯示最快班次。',
            'race.create': '新增群組',
            'race.name_ph': '例如：西隧返屋企',
            'race.scene_bind': '顯示於場景',
            'race.empty': '未有比較群組。',
            'race.select_favs': '請剔選至少 2 條路線',
            'transfer.title': '轉乘時間估算（可選）',
            'transfer.to': '下一程',
            'transfer.none': '不設定',
            'transfer.ride_min': '預計車程（分鐘）',
            'transfer.summary': '{time} 到 · 轉車等 {wait}m',
            'transfer.no_leg2': '{time} 到 · 暫無下程班次',
            'stealth.memo_ph': '會議筆記／待辦事項...',
            'stealth.silent_alert': '已靜默提醒',
            'stealth.clear_alert': '清除',
            'settings.silent_alerts': '扮工模式靜默提醒',
            'settings.silent_alerts_desc': '唔彈系統通知，改用圖示微點提示',
            'settings.stealth_title': '偽裝標題',
            'settings.stealth_title_desc': '扮工模式下頂部顯示嘅標題',
            'settings.stealth_title_ph': '筆記',
            'settings.stealth_skin': '扮工模式介面風格',
            'settings.stealth_skin_desc': '選擇扮工模式嘅偽裝畫面',
            'stealth.skin_excel': 'Excel 試算表',
            'stealth.skin_teams': 'Teams 訊息',
            'stealth.skin_notes': '筆記（經典）',
            'stealth.memo_teams_ph': '輸入訊息...',
            'settings.popup_eta_count': '每條線顯示班次',
            'settings.popup_eta_count_desc': '喺清單顯示幾多班即將到站時間',
            'badge.showing_label': '圖示顯示中',
            'badge.auto_soonest': '自動（最快）',
            'badge.auto_first': '第一條線',
            'badge.auto_race': '比較群組最快',
            'badge.pin_tooltip': '將呢條線顯示喺工具列圖示',
            'badge.pinned_tooltip': '目前顯示喺工具列圖示',
            'settings.merge_joint': '合併九巴及城巴聯營班次',
            'settings.merge_joint_desc': '合併過海聯營路線兩間公司嘅時間',
            'settings.leave_countdown': '出發時間提示',
            'settings.leave_countdown_desc': '按步行時間淡化趕唔切嘅班次',
            'settings.weather_enabled': '天文台天氣提示',
            'settings.weather_enabled_desc': '下雨帶遮提示及惡劣天氣切換',
        }
    },

    /**
     * Initialize i18n system - load saved language preference
     */
    async init() {
        try {
            const result = await chrome.storage.sync.get('language');
            if (result.language) {
                this._currentLang = result.language;
            }
        } catch (e) {
            // Fallback to default
        }
        this.applyToDocument();
    },

    /**
     * Get current language code
     * @returns {string}
     */
    getLang() {
        return this._currentLang;
    },

    /**
     * Set language and persist
     * @param {string} lang - 'en' or 'zh-HK'
     */
    async setLang(lang) {
        if (!this.translations[lang]) return;
        this._currentLang = lang;
        try {
            await chrome.storage.sync.set({ language: lang });
        } catch (e) {
            // Fallback
        }
        this.applyToDocument();
        this._notifyListeners();
    },

    /**
     * Translate a key with optional variables
     * @param {string} key - Translation key
     * @param {Object} vars - Variables to interpolate
     * @returns {string}
     */
    t(key, vars = {}) {
        const lang = this._currentLang;
        let text = this.translations[lang]?.[key] || this.translations['en']?.[key] || key;
        // Interpolate variables
        for (const [k, v] of Object.entries(vars)) {
            text = text.replace(`{${k}}`, v);
        }
        return text;
    },

    /**
     * Apply translations to all elements with data-i18n attributes
     */
    applyToDocument() {
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.dataset.i18n;
            const vars = {};
            if (el.dataset.i18nVars) {
                try {
                    Object.assign(vars, JSON.parse(el.dataset.i18nVars));
                } catch (e) {}
            }
            el.textContent = this.t(key, vars);
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            el.placeholder = this.t(el.dataset.i18nPlaceholder);
        });
        document.querySelectorAll('[data-i18n-title]').forEach(el => {
            el.title = this.t(el.dataset.i18nTitle);
        });
    },

    /**
     * Register a listener for language changes
     * @param {Function} fn
     */
    onChange(fn) {
        this._listeners.push(fn);
    },

    _notifyListeners() {
        this._listeners.forEach(fn => fn(this._currentLang));
    }
};

// Expose globally
if (typeof window !== 'undefined') {
    window.I18n = I18n;
}