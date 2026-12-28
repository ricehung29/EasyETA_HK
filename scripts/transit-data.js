// EasyETA_HK Static Transit Metadata & HK Scene Templates
// Offline reference data for MTR Next Train, Light Rail, Joint KMB+CTB routes,
// and 1-click Hong Kong Smart Scene templates.

const TransitData = {
    // Official MTR Next Train API lines (rt.data.gov.hk/v1/transport/mtr/getSchedule.php)
    MTR_LINES: [
        {
            code: 'ISL',
            name_tc: '港島綫',
            name_en: 'Island Line',
            color: '#0860A8',
            up_tc: '柴灣', up_en: 'Chai Wan',
            down_tc: '堅尼地城', down_en: 'Kennedy Town',
            stations: [
                { id: 'KET', name_tc: '堅尼地城', name_en: 'Kennedy Town' },
                { id: 'HKU', name_tc: '香港大學', name_en: 'HKU' },
                { id: 'SYP', name_tc: '西營盤', name_en: 'Sai Ying Pun' },
                { id: 'SHW', name_tc: '上環', name_en: 'Sheung Wan' },
                { id: 'CEN', name_tc: '中環', name_en: 'Central' },
                { id: 'ADM', name_tc: '金鐘', name_en: 'Admiralty' },
                { id: 'WAC', name_tc: '灣仔', name_en: 'Wan Chai' },
                { id: 'CAB', name_tc: '銅鑼灣', name_en: 'Causeway Bay' },
                { id: 'TIH', name_tc: '天后', name_en: 'Tin Hau' },
                { id: 'FOH', name_tc: '炮台山', name_en: 'Fortress Hill' },
                { id: 'NOP', name_tc: '北角', name_en: 'North Point' },
                { id: 'QUB', name_tc: '鰂魚涌', name_en: 'Quarry Bay' },
                { id: 'TAK', name_tc: '太古', name_en: 'Tai Koo' },
                { id: 'SWH', name_tc: '西灣河', name_en: 'Sai Wan Ho' },
                { id: 'SKW', name_tc: '筲箕灣', name_en: 'Shau Kei Wan' },
                { id: 'HFC', name_tc: '杏花邨', name_en: 'Heng Fa Chuen' },
                { id: 'CHW', name_tc: '柴灣', name_en: 'Chai Wan' }
            ]
        },
        {
            code: 'TWL',
            name_tc: '荃灣綫',
            name_en: 'Tsuen Wan Line',
            color: '#ED1D24',
            up_tc: '荃灣', up_en: 'Tsuen Wan',
            down_tc: '中環', down_en: 'Central',
            stations: [
                { id: 'CEN', name_tc: '中環', name_en: 'Central' },
                { id: 'ADM', name_tc: '金鐘', name_en: 'Admiralty' },
                { id: 'TST', name_tc: '尖沙咀', name_en: 'Tsim Sha Tsui' },
                { id: 'JOR', name_tc: '佐敦', name_en: 'Jordan' },
                { id: 'YMT', name_tc: '油麻地', name_en: 'Yau Ma Tei' },
                { id: 'MOK', name_tc: '旺角', name_en: 'Mong Kok' },
                { id: 'PRE', name_tc: '太子', name_en: 'Prince Edward' },
                { id: 'SSP', name_tc: '深水埗', name_en: 'Sham Shui Po' },
                { id: 'CSW', name_tc: '長沙灣', name_en: 'Cheung Sha Wan' },
                { id: 'LCK', name_tc: '荔枝角', name_en: 'Lai Chi Kok' },
                { id: 'MEF', name_tc: '美孚', name_en: 'Mei Foo' },
                { id: 'LAK', name_tc: '荔景', name_en: 'Lai King' },
                { id: 'KWF', name_tc: '葵芳', name_en: 'Kwai Fong' },
                { id: 'KWH', name_tc: '葵興', name_en: 'Kwai Hing' },
                { id: 'TWH', name_tc: '大窩口', name_en: 'Tai Wo Hau' },
                { id: 'TSW', name_tc: '荃灣', name_en: 'Tsuen Wan' }
            ]
        },
        {
            code: 'KTL',
            name_tc: '觀塘綫',
            name_en: 'Kwun Tong Line',
            color: '#00AB4E',
            up_tc: '調景嶺', up_en: 'Tiu Keng Leng',
            down_tc: '黃埔', down_en: 'Whampoa',
            stations: [
                { id: 'WHA', name_tc: '黃埔', name_en: 'Whampoa' },
                { id: 'HOM', name_tc: '何文田', name_en: 'Ho Man Tin' },
                { id: 'YMT', name_tc: '油麻地', name_en: 'Yau Ma Tei' },
                { id: 'MOK', name_tc: '旺角', name_en: 'Mong Kok' },
                { id: 'PRE', name_tc: '太子', name_en: 'Prince Edward' },
                { id: 'SKM', name_tc: '石硤尾', name_en: 'Shek Kip Mei' },
                { id: 'KOT', name_tc: '九龍塘', name_en: 'Kowloon Tong' },
                { id: 'LOF', name_tc: '樂富', name_en: 'Lok Fu' },
                { id: 'WTS', name_tc: '黃大仙', name_en: 'Wong Tai Sin' },
                { id: 'DIH', name_tc: '鑽石山', name_en: 'Diamond Hill' },
                { id: 'CHH', name_tc: '彩虹', name_en: 'Choi Hung' },
                { id: 'KOB', name_tc: '九龍灣', name_en: 'Kowloon Bay' },
                { id: 'NTK', name_tc: '牛頭角', name_en: 'Ngau Tau Kok' },
                { id: 'KWT', name_tc: '觀塘', name_en: 'Kwun Tong' },
                { id: 'LAT', name_tc: '藍田', name_en: 'Lam Tin' },
                { id: 'YAT', name_tc: '油塘', name_en: 'Yau Tong' },
                { id: 'TIK', name_tc: '調景嶺', name_en: 'Tiu Keng Leng' }
            ]
        },
        {
            code: 'TML',
            name_tc: '屯馬綫',
            name_en: 'Tuen Ma Line',
            color: '#923011',
            up_tc: '烏溪沙', up_en: 'Wu Kai Sha',
            down_tc: '屯門', down_en: 'Tuen Mun',
            stations: [
                { id: 'TUM', name_tc: '屯門', name_en: 'Tuen Mun' },
                { id: 'SIH', name_tc: '兆康', name_en: 'Siu Hong' },
                { id: 'TIS', name_tc: '天水圍', name_en: 'Tin Shui Wai' },
                { id: 'LOP', name_tc: '朗屏', name_en: 'Long Ping' },
                { id: 'YUL', name_tc: '元朗', name_en: 'Yuen Long' },
                { id: 'KSR', name_tc: '錦上路', name_en: 'Kam Sheung Road' },
                { id: 'TWW', name_tc: '荃灣西', name_en: 'Tsuen Wan West' },
                { id: 'MEF', name_tc: '美孚', name_en: 'Mei Foo' },
                { id: 'NAC', name_tc: '南昌', name_en: 'Nam Cheong' },
                { id: 'AUS', name_tc: '柯士甸', name_en: 'Austin' },
                { id: 'ETS', name_tc: '尖東', name_en: 'East Tsim Sha Tsui' },
                { id: 'HUH', name_tc: '紅磡', name_en: 'Hung Hom' },
                { id: 'HOM', name_tc: '何文田', name_en: 'Ho Man Tin' },
                { id: 'TKW', name_tc: '土瓜灣', name_en: 'To Kwa Wan' },
                { id: 'SUW', name_tc: '宋皇臺', name_en: 'Sung Wong Toi' },
                { id: 'KAT', name_tc: '啟德', name_en: 'Kai Tak' },
                { id: 'DIH', name_tc: '鑽石山', name_en: 'Diamond Hill' },
                { id: 'HIK', name_tc: '顯徑', name_en: 'Hin Keng' },
                { id: 'TAW', name_tc: '大圍', name_en: 'Tai Wai' },
                { id: 'CKT', name_tc: '車公廟', name_en: 'Che Kung Temple' },
                { id: 'STW', name_tc: '沙田圍', name_en: 'Sha Tin Wai' },
                { id: 'CIO', name_tc: '第一城', name_en: 'City One' },
                { id: 'SHM', name_tc: '石門', name_en: 'Shek Mun' },
                { id: 'TSH', name_tc: '大水坑', name_en: 'Tai Shui Hang' },
                { id: 'HEO', name_tc: '恆安', name_en: 'Heng On' },
                { id: 'MOS', name_tc: '馬鞍山', name_en: 'Ma On Shan' },
                { id: 'WKS', name_tc: '烏溪沙', name_en: 'Wu Kai Sha' }
            ]
        },
        {
            code: 'EAL',
            name_tc: '東鐵綫',
            name_en: 'East Rail Line',
            color: '#53B7E8',
            up_tc: '羅湖 / 落馬洲', up_en: 'Lo Wu / Lok Ma Chau',
            down_tc: '金鐘', down_en: 'Admiralty',
            stations: [
                { id: 'ADM', name_tc: '金鐘', name_en: 'Admiralty' },
                { id: 'EXC', name_tc: '會展', name_en: 'Exhibition Centre' },
                { id: 'HUH', name_tc: '紅磡', name_en: 'Hung Hom' },
                { id: 'MKK', name_tc: '旺角東', name_en: 'Mong Kok East' },
                { id: 'KOT', name_tc: '九龍塘', name_en: 'Kowloon Tong' },
                { id: 'TAW', name_tc: '大圍', name_en: 'Tai Wai' },
                { id: 'SHT', name_tc: '沙田', name_en: 'Sha Tin' },
                { id: 'FOT', name_tc: '火炭', name_en: 'Fo Tan' },
                { id: 'UNI', name_tc: '大學', name_en: 'University' },
                { id: 'TAP', name_tc: '大埔墟', name_en: 'Tai Po Market' },
                { id: 'TWO', name_tc: '太和', name_en: 'Tai Wo' },
                { id: 'FAN', name_tc: '粉嶺', name_en: 'Fanling' },
                { id: 'SHS', name_tc: '上水', name_en: 'Sheung Shui' },
                { id: 'LOW', name_tc: '羅湖', name_en: 'Lo Wu' },
                { id: 'LMC', name_tc: '落馬洲', name_en: 'Lok Ma Chau' }
            ]
        },
        {
            code: 'TKL',
            name_tc: '將軍澳綫',
            name_en: 'Tseung Kwan O Line',
            color: '#7D499D',
            up_tc: '寶琳 / 康城', up_en: 'Po Lam / LOHAS Park',
            down_tc: '北角', down_en: 'North Point',
            stations: [
                { id: 'NOP', name_tc: '北角', name_en: 'North Point' },
                { id: 'QUB', name_tc: '鰂魚涌', name_en: 'Quarry Bay' },
                { id: 'YAT', name_tc: '油塘', name_en: 'Yau Tong' },
                { id: 'TIK', name_tc: '調景嶺', name_en: 'Tiu Keng Leng' },
                { id: 'TKO', name_tc: '將軍澳', name_en: 'Tseung Kwan O' },
                { id: 'LHP', name_tc: '康城', name_en: 'LOHAS Park' },
                { id: 'HAH', name_tc: '坑口', name_en: 'Hang Hau' },
                { id: 'POA', name_tc: '寶琳', name_en: 'Po Lam' }
            ]
        },
        {
            code: 'TCL',
            name_tc: '東涌綫',
            name_en: 'Tung Chung Line',
            color: '#F7943E',
            up_tc: '東涌', up_en: 'Tung Chung',
            down_tc: '香港', down_en: 'Hong Kong',
            stations: [
                { id: 'HOK', name_tc: '香港', name_en: 'Hong Kong' },
                { id: 'KOW', name_tc: '九龍', name_en: 'Kowloon' },
                { id: 'OLY', name_tc: '奧運', name_en: 'Olympic' },
                { id: 'NAC', name_tc: '南昌', name_en: 'Nam Cheong' },
                { id: 'LAK', name_tc: '荔景', name_en: 'Lai King' },
                { id: 'TSY', name_tc: '青衣', name_en: 'Tsing Yi' },
                { id: 'SUN', name_tc: '欣澳', name_en: 'Sunny Bay' },
                { id: 'TUC', name_tc: '東涌', name_en: 'Tung Chung' }
            ]
        },
        {
            code: 'SIL',
            name_tc: '南港島綫',
            name_en: 'South Island Line',
            color: '#BAC429',
            up_tc: '海怡半島', up_en: 'South Horizons',
            down_tc: '金鐘', down_en: 'Admiralty',
            stations: [
                { id: 'ADM', name_tc: '金鐘', name_en: 'Admiralty' },
                { id: 'OCP', name_tc: '海洋公園', name_en: 'Ocean Park' },
                { id: 'WCH', name_tc: '黃竹坑', name_en: 'Wong Chuk Hang' },
                { id: 'LET', name_tc: '利東', name_en: 'Lei Tung' },
                { id: 'SOH', name_tc: '海怡半島', name_en: 'South Horizons' }
            ]
        },
        {
            code: 'AEL',
            name_tc: '機場快綫',
            name_en: 'Airport Express',
            color: '#00888A',
            up_tc: '機場 / 博覽館', up_en: 'Airport / AsiaWorld-Expo',
            down_tc: '香港', down_en: 'Hong Kong',
            stations: [
                { id: 'HOK', name_tc: '香港', name_en: 'Hong Kong' },
                { id: 'KOW', name_tc: '九龍', name_en: 'Kowloon' },
                { id: 'TSY', name_tc: '青衣', name_en: 'Tsing Yi' },
                { id: 'AIR', name_tc: '機場', name_en: 'Airport' },
                { id: 'AWE', name_tc: '博覽館', name_en: 'AsiaWorld-Expo' }
            ]
        },
        {
            code: 'DRL',
            name_tc: '迪士尼綫',
            name_en: 'Disneyland Resort Line',
            color: '#F173AC',
            up_tc: '迪士尼', up_en: 'Disneyland Resort',
            down_tc: '欣澳', down_en: 'Sunny Bay',
            stations: [
                { id: 'SUN', name_tc: '欣澳', name_en: 'Sunny Bay' },
                { id: 'DIS', name_tc: '迪士尼', name_en: 'Disneyland Resort' }
            ]
        }
    ],

    // Popular Hong Kong Light Rail stations (rt.data.gov.hk/v1/transport/mtr/lrt/getSchedule)
    LRT_STATIONS: [
        { id: '600', name_tc: '元朗', name_en: 'Yuen Long' },
        { id: '590', name_tc: '大棠路', name_en: 'Tai Tong Road' },
        { id: '570', name_tc: '豐年路', name_en: 'Fung Nin Road' },
        { id: '550', name_tc: '屏山', name_en: 'Ping Shan' },
        { id: '430', name_tc: '天水圍', name_en: 'Tin Shui Wai' },
        { id: '455', name_tc: '銀座', name_en: 'Ginza' },
        { id: '460', name_tc: '天榮', name_en: 'Tin Wing' },
        { id: '510', name_tc: '天瑞', name_en: 'Tin Shui' },
        { id: '540', name_tc: '天逸', name_en: 'Tin Yat' },
        { id: '100', name_tc: '兆康', name_en: 'Siu Hong' },
        { id: '295', name_tc: '屯門', name_en: 'Tuen Mun' },
        { id: '280', name_tc: '市中心', name_en: 'Town Centre' },
        { id: '275', name_tc: '友愛', name_en: 'Yau Oi' },
        { id: '260', name_tc: '安定', name_en: 'On Ting' },
        { id: '250', name_tc: '兆禧', name_en: 'Siu Hei' },
        { id: '001', name_tc: '屯門碼頭', name_en: 'Tuen Mun Ferry Pier' },
        { id: '920', name_tc: '三聖', name_en: 'Sam Shing' },
        { id: '380', name_tc: '良景', name_en: 'Leung King' },
        { id: '370', name_tc: '田景', name_en: 'Tin King' }
    ],

    // Frequently joint-operated KMB+CTB cross-harbour routes
    JOINT_KMB_CTB_ROUTES: new Set([
        '101', '101X', '102', '102P', '103', '104', '106', '106P', '107', '107P',
        '109', '110', '111', '111P', '112', '113', '115', '115P', '116', '117',
        '118', '118P', '170', '171', '171A', '171P', '182', '182X', '301', '307',
        '307A', '307P', '601', '601P', '603', '606', '606A', '606X', '619', '619P',
        '641', '671', '671X', '680', '680A', '680B', '680X', '681', '681P', '682',
        '690', '690P', '904', '905', '905A', '905P', '914', '914X', '948', '948A',
        '948B', '948E', '948P', '948X', '960', '961', '968', '970', '971', '980A',
        '980X', '981P', '982X', '985', '985A', '985B', 'N118', 'N121', 'N122',
        'N170', 'N171', 'N182', 'N307', 'N619', 'N680', 'N691', 'N905'
    ]),

    // 1-Click Hong Kong Smart Scene Templates
    SCENE_TEMPLATES: [
        {
            id: 'commute_pair',
            icon: '🏢',
            title_tc: '返放工雙場景',
            title_en: 'Home & Office Pair',
            desc_tc: '一鍵建立「返工出門」及「公司放工（自動綁定目前網絡 + 低調模式）」',
            desc_en: 'Creates Morning Home & Evening Office scenes (auto-binds current network + Stealth)',
            build(isZh, network) {
                const netSubnet = network?.ip ? `${network.ip.split('.').slice(0, 3).join('.')}.*` : '';
                const useNet = Boolean(netSubnet && network.ip.includes('.'));
                return [
                    {
                        name: isZh ? '返工出門' : 'Morning Commute',
                        color: '#0A66FF',
                        timeslot: { days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], startTime: '07:00', endTime: '10:00' },
                        defaultWalkMinutes: 4,
                        autoStealth: false,
                        badgeMode: 'soonest'
                    },
                    {
                        name: isZh ? '公司放工' : 'Evening Office',
                        color: '#F59E0B',
                        timeslot: { days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], startTime: '17:30', endTime: '21:00' },
                        networkRules: useNet ? { enabled: true, label: isZh ? '公司網絡' : 'Office Wi-Fi', ips: [netSubnet], orgKeyword: network?.org || '' } : null,
                        defaultWalkMinutes: 7,
                        autoStealth: true,
                        badgeMode: 'soonest'
                    }
                ];
            }
        },
        {
            id: 'office_triple',
            icon: '🍱',
            title_tc: '公司一日三變（午飯 + 放工 + OT）',
            title_en: 'Office Day Triple (Lunch / Home / OT)',
            desc_tc: '同一公司網絡下自動切換：午飯搵食、傍晚放工、深夜 23:15 後通宵 N 線',
            desc_en: 'Auto-switches on the same office network: Lunch, Evening Home, and late-night OT N-buses',
            build(isZh, network) {
                const netSubnet = network?.ip ? `${network.ip.split('.').slice(0, 3).join('.')}.*` : '';
                const netObj = (netSubnet && network.ip.includes('.'))
                    ? { enabled: true, label: isZh ? '公司網絡' : 'Office Wi-Fi', ips: [netSubnet], orgKeyword: network?.org || '' }
                    : null;
                return [
                    {
                        name: isZh ? '午飯外出' : 'Lunch Out',
                        color: '#10B981',
                        timeslot: { days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], startTime: '12:00', endTime: '13:45' },
                        networkRules: netObj,
                        defaultWalkMinutes: 5,
                        autoStealth: true,
                        badgeMode: 'soonest'
                    },
                    {
                        name: isZh ? 'OT 夜歸通宵線' : 'OT Late Night',
                        color: '#6366F1',
                        timeslot: { days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], startTime: '23:15', endTime: '04:00' },
                        networkRules: netObj,
                        defaultWalkMinutes: 6,
                        autoStealth: true,
                        badgeMode: 'soonest'
                    }
                ];
            }
        },
        {
            id: 'weather_emergency',
            icon: '🌀',
            title_tc: '打風／紅黑雨應急場景',
            title_en: 'Typhoon / Rainstorm Backup',
            desc_tc: '天文台發出紅／黑雨或三號風球以上自動切換，適合放有蓋總站大線或港鐵',
            desc_en: 'Auto-activates on Red/Black Rain or T3+ Signal — ideal for covered terminus & MTR',
            build(isZh) {
                return [
                    {
                        name: isZh ? '惡劣天氣應急' : 'Storm Backup',
                        color: '#E11D48',
                        timeslot: null,
                        weatherTrigger: 'red_black_rain_or_t3',
                        defaultWalkMinutes: 8,
                        autoStealth: false,
                        badgeMode: 'soonest'
                    }
                ];
            }
        },
        {
            id: 'happy_friday',
            icon: '🍻',
            title_tc: 'Happy Friday 約會第二程',
            title_en: 'Happy Friday Hangout',
            desc_tc: '逢星期五 17:30–20:30 優先切換，放工約會路線唔會同平日返屋企撞埋',
            desc_en: 'Friday 17:30–20:30 scene for dinner/hangout routes separate from weekday commute',
            build(isZh) {
                return [
                    {
                        name: 'Happy Friday',
                        color: '#EC4899',
                        timeslot: { days: ['friday'], startTime: '17:30', endTime: '20:30' },
                        defaultWalkMinutes: 6,
                        autoStealth: false,
                        badgeMode: 'soonest'
                    }
                ];
            }
        },
        {
            id: 'weekend_border_airport',
            icon: '🛂',
            title_tc: '週末口岸／機場快線',
            title_en: 'Weekend Border & Airport',
            desc_tc: '週末 08:00–22:00 自動切換，方便睇 B 線口岸車、機場 A 車及港鐵機場快綫',
            desc_en: 'Weekend 08:00–22:00 for B-series border buses, A-series Airport buses & AEL',
            build(isZh) {
                return [
                    {
                        name: isZh ? '口岸／機場' : 'Border & Airport',
                        color: '#0D9488',
                        timeslot: { days: ['saturday', 'sunday'], startTime: '08:00', endTime: '22:00' },
                        defaultWalkMinutes: 5,
                        autoStealth: false,
                        badgeMode: 'soonest'
                    }
                ];
            }
        }
    ],

    getMtrLine(code) {
        const up = String(code || '').toUpperCase();
        return this.MTR_LINES.find(l => l.code === up) || null;
    },

    getStationName(code) {
        const up = String(code || '').toUpperCase();
        for (const line of this.MTR_LINES) {
            const st = line.stations.find(s => s.id === up);
            if (st) return { tc: st.name_tc, en: st.name_en };
        }
        return { tc: up, en: up };
    },

    isJointKmbCtbRoute(routeCode) {
        return this.JOINT_KMB_CTB_ROUTES.has(String(routeCode || '').trim().toUpperCase());
    }
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = TransitData;
}
if (typeof window !== 'undefined') {
    window.TransitData = TransitData;
} else if (typeof globalThis !== 'undefined') {
    globalThis.TransitData = TransitData;
}
