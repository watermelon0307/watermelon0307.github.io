/* 餘溫・平行漫遊 WANDER — 城市資料（window.WanderData；node 也能 require）
   這裡只有「資料」：街道格線、分區、地標、地點（POI）、配色。產生 3D 城市的是 wander-city.js，模擬旅行的是 wander-sim.js。
   座標是「平面座標」（公尺，x 往東、z 往南）；wander-city.js 會再套一層平滑的彎曲（warp），街道才不會全是直線。
   上海是微縮比例：地理關係（黃浦江轉彎、外灘在西岸、陸家嘴在東岸、蘇州河在北）照實擺，距離壓到步行看得完的大小；
   店名一律是虛構的，地標是依輪廓做的簡化模型。
   之後要加城市：照 shanghai 這一筆寫（regions／zones／pois），wander-city.js 不用改；需要新地標造型時在 wander-city.js 的 LM 加一個函式。 */
(function (root) {
  'use strict';

  // 全球統一美術規範（企劃 V3.0 第 03 節）
  var PALETTE = {
    wall: '#D8D9D5', wall2: '#DEDCD6', wall3: '#D2D5D6', wall4: '#E3E2DD',
    roof: '#9DA7AE', roofFlat: '#C6C8C6', roofWarm: '#A9A29B',
    road: '#A9AFB2', walk: '#C4C7C6', plaza: '#D0D0CB', path: '#CFCBBF',
    green: '#A3B49B', water: '#91AAB9', bank: '#B9BBB8',
    historic: '#C4B5A0', historic2: '#CDBFAA', historic3: '#BCB09F', historic4: '#D3C8B6',
    brick: '#BDB1A6', shikumen: '#BEB8B0', glass: '#B3C0C9', glass2: '#A9B8C4', steel: '#B9BEC2',
    night: '#344457', lamp: '#E8CCA0',
    accents: ['#C7A9A0', '#A9B7C4', '#BDB58F', '#C7B299', '#B4A7BE', '#9FB8AE']
  };

  // 四季的樹（低飽和；每季三個深淺）＋落葉／花瓣粒子顏色
  var SEASONS = {
    spring: { name: '春', trees: ['#A9BE9C', '#B6C8A6', '#9DB394'], blossom: '#E3C4CC', blossomRate: 0.16, bare: 0, petal: '#EFD6DC' },
    summer: { name: '夏', trees: ['#8FA888', '#9BB092', '#86A081'], blossom: null, blossomRate: 0, bare: 0, petal: null },
    autumn: { name: '秋', trees: ['#C9B37E', '#C2A777', '#B7AE85'], blossom: '#C59A7A', blossomRate: 0.22, bare: 0.05, petal: '#D1B273' },
    winter: { name: '冬', trees: ['#B4AE9A', '#97A892', '#A3AE98'], blossom: null, blossomRate: 0, bare: 0.28, petal: '#C9B98C' }
  };

  var L = function (v, cls, name) { return { v: v, cls: cls, name: name || '' }; };

  var shanghai = {
    id: 'shanghai', name: '上海', en: 'SHANGHAI', country: '中國', lat: 31.23, lng: 121.47, tz: 8,
    /* 上海 16 個行政區：[名字, 特色, 企劃建議的探索點位數, 這一版已經建好的地方]。中心城區壓縮還原，其餘各區還沒建（介面上標「製作中」） */
    admin: [
      ['黃浦區', '老上海與繁華都市', 100, ['外灘', '海關鐘樓', '外白渡橋', '南京東路步行街', '人民公園', '城市博物館', '城市模型館', '豫園', '城隍廟老街', '新天地', '太平橋湖畔', '復興公園', '田子坊', '江岸美術館', '浦江夜遊']],
      ['浦東新區', '摩天大樓與未來都市', 150, ['東方明珠', '雲端觀景台', '陸家嘴圓環天橋', '陸家嘴中心綠地', '海洋水族館', '濱江大道', '世紀綠洲公園', '雲雀樂園']],
      ['徐匯區', '梧桐街道與文藝生活', 85, ['武康路梧桐道', '武康大樓']],
      ['靜安區', '時尚與都市購物', 80, []], ['長寧區', '洋房與國際街區', 60, []], ['虹口區', '北外灘與歷史記憶', 50, []],
      ['楊浦區', '大學、文創與工業遺址', 60, []], ['普陀區', '蘇州河與居民生活', 50, []], ['閔行區', '古鎮與現代生活', 65, []],
      ['寶山區', '港口、濱江與森林', 40, []], ['嘉定區', '江南古城與汽車文化', 45, []], ['松江區', '歐式小鎮與遊樂園', 65, []],
      ['青浦區', '江南水鄉與湖泊', 50, []], ['奉賢區', '海岸、鄉村與花海', 40, []], ['金山區', '沙灘、漁村與農田', 30, []], ['崇明區', '海島、濕地與自然', 35, []]
    ],
    currency: '¥', seed: 20261203, hScale: 0.72,
    bounds: { x0: -1700, x1: 1700, z0: -1400, z1: 1400 }, outer: 2500,
    warp: { rot: -0.11, a1: 62, l1: 760, p1: 0.5, a2: 16, l2: 330, m2: 940, p2: 1.3, b1: 44, n1: 860, q1: 1.0, b2: 13, n2: 370, o2: 720, q2: 0.4 },
    // 路寬（公尺）：ave 大道、st 一般街道、lane 巷弄、ped 步行街
    roadW: { ave: 26, st: 15, lane: 8.5, ped: 15 },
    // 水域（平面座標的矩形）＋兩個圓角：外彎補一塊地（fillet）、陸家嘴尖端削成四分之一圓（tip）
    water: [[300, -560, 580, 2600], [300, -880, 2600, -560], [-2600, -640, 300, -590]],
    fillet: { x: 300, z: -880, r: 180 }, tip: { x: 580, z: -560, r: 200 },
    riverPath: [[440, 1500], [440, 600], [440, -200], [470, -560], [600, -700], [900, -720], [1700, -720], [2400, -720]],
    // 岸壁：幾條折線（O＝地圖外緣）；{ arc } 是圓角
    banks: function (O) { var PI = Math.PI; return [
      [[300, O], [300, -590], [-O, -590]],
      [[-O, -640], [300, -640], [300, -700], { arc: [480, -700, 180, PI, PI * 1.5, 12] }, [O, -880]],
      [[O, -560], [780, -560], { arc: [780, -360, 200, PI * 1.5, PI, 14] }, [580, O]]
    ]; },
    regions: [
      { id: 'puxi',
        xs: [L(-1700, 'st'), L(-1560, 'lane', '武康路'), L(-1420, 'st'), L(-1280, 'st', '烏魯木齊路'), L(-1130, 'st', '陝西南路'), L(-980, 'st'), L(-840, 'st', '重慶路'),
          L(-700, 'ave', '西藏中路'), L(-560, 'st', '浙江路'), L(-430, 'st', '福建路'), L(-300, 'ave', '河南中路'), L(-180, 'lane', '江西路'), L(-70, 'st', '四川中路'), L(40, 'lane'), L(130, 'lane', '圓明園路'), L(240, 'ave', '中山東一路')],
        zs: [L(-565, 'st', '南蘇州路'), L(-470, 'st', '北京東路'), L(-330, 'st', '南京路'), L(-240, 'lane', '九江路'), L(-150, 'st', '福州路'), L(-50, 'lane'), L(60, 'ave', '延安路'),
          L(150, 'st', '金陵路'), L(240, 'lane'), L(330, 'ave', '淮海路'), L(430, 'st'), L(520, 'st', '復興路'), L(610, 'lane'), L(700, 'st', '建國路'), L(800, 'lane'), L(900, 'ave', '徐家匯路'),
          L(1010, 'st'), L(1120, 'st'), L(1250, 'st'), L(1400, 'st')] },
      { id: 'hongkouW',
        xs: [L(-1700, 'st'), L(-1420, 'st'), L(-1130, 'st'), L(-840, 'st'), L(-700, 'ave', '西藏北路'), L(-430, 'st'), L(-300, 'ave', '河南北路'), L(-70, 'st', '四川北路'), L(130, 'lane'), L(240, 'ave', '大名路')],
        zs: [L(-1400, 'st'), L(-1260, 'st'), L(-1120, 'st'), L(-980, 'st'), L(-840, 'st'), L(-690, 'st', '北蘇州路')] },
      { id: 'hongkouE',
        xs: [L(360, 'st'), L(520, 'st'), L(680, 'st'), L(840, 'st'), L(1000, 'st'), L(1160, 'st'), L(1320, 'st'), L(1480, 'st'), L(1700, 'st')],
        zs: [L(-1400, 'st'), L(-1260, 'st'), L(-1120, 'st'), L(-980, 'st'), L(-915, 'st', '北外灘')] },
      { id: 'pudong',
        xs: [L(640, 'st', '濱江大道'), L(780, 'ave', '陸家嘴西路'), L(900, 'st'), L(1020, 'ave', '銀城中路'), L(1150, 'st'), L(1290, 'st'), L(1430, 'ave'), L(1570, 'st'), L(1700, 'st')],
        zs: [L(-500, 'st', '濱江北路'), L(-360, 'ave', '陸家嘴環路'), L(-240, 'st'), L(-120, 'st'), L(10, 'ave', '世紀大道'), L(150, 'st', '東昌路'), L(290, 'st'), L(430, 'st'), L(580, 'ave'), L(730, 'st'), L(880, 'st'), L(1040, 'st'), L(1200, 'st'), L(1400, 'st')] }
    ],
    // 同一條線上的某一段換等級／名字
    over: [
      { axis: 'z', at: -330, from: -700, to: 240, cls: 'ped', name: '南京東路步行街' },
      { axis: 'z', at: 330, from: -300, to: 240, cls: 'st', name: '人民路' },
      { axis: 'z', at: 610, from: -300, to: -70, cls: 'ped', name: '夜燈小吃街' }
    ],
    // 商店街（街邊一樓是店面、有招牌）
    commercial: [{ axis: 'z', at: -330, from: -1300, to: 240 }, { axis: 'z', at: 330, from: -1560, to: -430 }, { axis: 'z', at: -150, from: -700, to: 240 }, { axis: 'x', at: -700, from: -470, to: 520 }, { axis: 'z', at: 430, from: -70, to: 240 }],
    // 梧桐濃密的街
    leafy: [{ axis: 'x', at: -1560, from: 100, to: 900 }, { axis: 'z', at: 330, from: -1700, to: -700 }, { axis: 'z', at: 520, from: -1700, to: -700 }, { axis: 'x', at: -1130, from: 150, to: 900 }, { axis: 'z', at: 430, from: -1700, to: -840 }, { axis: 'x', at: -1280, from: 150, to: 900 }],
    // 跨區的橋（平面座標的兩端，接到最近的路口）
    links: [
      { a: [240, -565], b: [240, -690], type: 'bridge', name: '外白渡橋', lm: 'waibaidu' },
      { a: [-70, -565], b: [-70, -690], type: 'bridge', name: '四川路橋' },
      { a: [-300, -565], b: [-300, -690], type: 'bridge', name: '河南路橋' },
      { a: [-700, -565], b: [-700, -690], type: 'bridge', name: '西藏路橋' },
      { a: [240, -840], b: [360, -915], type: 'st' }, { a: [240, -980], b: [360, -980], type: 'st' }, { a: [240, -1120], b: [360, -1120], type: 'st' }
    ],
    ferry: { a: 'pierW', b: 'pierE', period: 16, dock: 3, fare: 2 },   // 一趟 16 分鐘：靠西岸 3、過江 5、靠東岸 3、回程 5
    /* 行程設定（wander-sim.js 讀）：傍晚大家會合看風景的地方、下雨改去的地方、第一天去哪、晚飯後夜遊的清單（nightCruise＝離遊船碼頭近的時候）、
       找不到想吃的就去哪、整點報時的鐘、拍天際線時鏡頭朝向的地標。home＝俯瞰全城的鏡頭位置（wander-3d.js 讀） */
    plan: { views: ['bund', 'pudongprom', 'waibaidu', 'skywalk', 'pudongprom', 'bund'], rainViews: ['cafe_bund', 'cafe_river'], firstView: 'bund', nightCruise: ['cruise', 'bund', 'nanjing'], night: ['nanjing', 'bund', 'dessert_nj'],
      lunch: 'noodle', dinner: 'snack', chime: 'customs', skyline: 'shtower', cruiseLook: 'pearl', cruiseShot: '遊船上看陸家嘴' },
    home: { look: [80, 0, -40], pos: [-1750, 2050, 2350], fov: 30 },
    cruisePath: [[430, 380], [440, 60], [440, -260], [456, -470]],   // 夜遊船的航線（去程，回程照原路）
    meet: '黃昏在江邊會合',
    note: '這一版是壓縮還原的中心城區（外灘、陸家嘴、老城廂、衡復、武康路一帶）。其餘各區、可以走進去的室內、公車／計程車／磁浮都還沒建。',
    metro: [
      { id: 'L2', name: '2 號線', color: '#9DBF8F', stops: ['m_jingan', 'm_people', 'm_nanjing', 'm_lujiazui'] },
      { id: 'L10', name: '10 號線', color: '#B9A5CF', stops: ['m_nanjing', 'm_yuyuan', 'm_xtd', 'm_shaanxi', 'm_wukang'] }
    ],
    // 分區：type 決定用哪個產生器（wander-city.js 的 ZONE）；free＝不在格線上的自由區塊
    zones: [
      { id: 'bundprom', type: 'bundprom', rect: [254, -565, 300, 560], free: true },
      { id: 'southbund', type: 'riverside', rect: [254, 560, 300, 1400], free: true, side: 'E' },
      { id: 'ppark', type: 'park', rect: [-980, -330, -700, -150], pond: 1, dense: 1.3 },
      { id: 'psquare', type: 'square', rect: [-980, -150, -700, 60] },
      { id: 'dept', type: 'lm', lm: 'dept', rect: [-560, -330, -430, -240] },
      { id: 'gallery', type: 'lm', lm: 'gallery', rect: [130, -565, 240, -470] },
      { id: 'peace', type: 'lm', lm: 'peace', rect: [130, -470, 240, -330] },
      { id: 'customs', type: 'lm', lm: 'customs', rect: [130, -240, 240, -150] },
      { id: 'hsbc', type: 'lm', lm: 'hsbc', rect: [130, -150, 240, -50] },
      { id: 'bazaar', type: 'bazaar', rect: [-70, 330, 240, 430], cells: true },
      { id: 'yugarden', type: 'yugarden', rect: [-70, 430, 130, 610] },
      { id: 'xintiandi', type: 'xintiandi', rect: [-700, 330, -430, 520], cells: true },
      { id: 'lake', type: 'park', rect: [-560, 520, -430, 700], pond: 2, dense: 0.8 },
      { id: 'fuxing', type: 'park', rect: [-980, 430, -840, 610], dense: 1.5 },
      { id: 'tzf', type: 'lanes', rect: [-980, 800, -840, 900], cells: true },
      { id: 'wukangb', type: 'lm', lm: 'wukang', rect: [-1700, 800, -1560, 900] },
      { id: 'broadway', type: 'lm', lm: 'broadway', rect: [130, -840, 240, -690] },
      { id: 'postoffice', type: 'lm', lm: 'postoffice', rect: [-70, -840, 130, -690] },
      { id: 'pearl', type: 'pearl', rect: [580, -560, 780, -360] },
      { id: 'aquarium', type: 'lm', lm: 'aquarium', rect: [780, -500, 900, -360] },
      { id: 'mall', type: 'lm', lm: 'mall', rect: [640, -360, 780, -240] },
      { id: 'twin', type: 'lm', lm: 'twin', rect: [780, -360, 900, -240] },
      { id: 'lujiagreen', type: 'park', rect: [900, -360, 1020, -240], pond: 1, dense: 0.7 },
      { id: 'jinmao', type: 'lm', lm: 'jinmao', rect: [900, -240, 1020, -120] },
      { id: 'swfc', type: 'lm', lm: 'swfc', rect: [1020, -240, 1150, -120] },
      { id: 'shtower', type: 'lm', lm: 'shtower', rect: [1020, -120, 1150, 10] },
      { id: 'century', type: 'park', rect: [1430, 10, 1700, 290], pond: 2, dense: 1 },
      { id: 'themepark', type: 'themepark', rect: [1290, 580, 1570, 880] },
      { id: 'pudongprom', type: 'riverside', rect: [582, -360, 626, 1400], free: true, side: 'W' },
      { id: 'pudongpromN', type: 'riverside', rect: [780, -558, 1700, -516], free: true, side: 'N' },
      { id: 'nbund', type: 'riverside', rect: [360, -905, 1700, -882], free: true, side: 'S' }
    ],
    districts: {
      bund: { name: '外灘', typo: [['bund', 1]] },
      huangpu: { name: '黃浦', typo: [['perim', 0.55], ['mid', 0.25], ['tower', 0.2]], floors: [6, 12], tower: [18, 32] },
      oldtown: { name: '老城廂', typo: [['rows', 0.7], ['mid', 0.2], ['tower', 0.1]], floors: [3, 6], tower: [20, 28] },
      french: { name: '衡復風貌區', typo: [['rows', 0.34], ['villas', 0.26], ['perim', 0.26], ['tower', 0.14]], floors: [4, 6], tower: [16, 22] },
      wukang: { name: '武康路', typo: [['villas', 0.7], ['rows', 0.2], ['perim', 0.1]], floors: [3, 4], tower: [12, 16] },
      jingan: { name: '靜安', typo: [['perim', 0.3], ['tower', 0.4], ['mid', 0.3]], floors: [6, 14], tower: [25, 45] },
      hongkou: { name: '虹口', typo: [['rows', 0.4], ['perim', 0.35], ['mid', 0.15], ['tower', 0.1]], floors: [4, 8], tower: [18, 30] },
      lujiazui: { name: '陸家嘴', typo: [['tower', 1]], floors: [4, 6], tower: [36, 68], big: true },
      pudong: { name: '浦東', typo: [['slabs', 0.6], ['tower', 0.14], ['mid', 0.16], ['green', 0.1]], floors: [5, 8], tower: [24, 34] }
    },
    district: function (x, z) {
      if (x > 580) return (z < 150 && x < 1300) ? 'lujiazui' : 'pudong';
      if (z < -640 || (x > 300 && z < -880)) return 'hongkou';
      if (x > 120 && z < 430) return 'bund';
      if (x > -320 && z > 230) return 'oldtown';
      if (x > -700 && z <= 230) return 'huangpu';
      if (z > 230) return x > -1300 ? 'french' : 'wukang';
      return 'jingan';
    },
    /* 地點。k＝種類；zone＝在哪個分區（位置由分區產生器決定）或 p:[x,z]＋s（店面貼在哪一側的街：N/S/E/W）；
       h＝營業時間 [開, 關]（24 小時制，可跨午夜；沒有＝全天）；c＝每人大約花費；seats＝座位；tags 給角色喜好比對；
       spots＝戶外可以站的點（平面座標）；look＝拍照時朝哪個地點看 */
    pois: [
      { id: 'inn', n: '弄堂裡・石庫門民宿', short: '石庫門民宿', k: 'stay', zone: 'xintiandi', lp: [-642, 396], desc: '新天地巷子深處的老石庫門，天井裡有一棵桂花。' },
      { id: 'shengjian', n: '阿婆生煎', k: 'breakfast', p: [-772, 430], s: 'S', h: [6, 14], c: 18, seats: 14, tags: ['salty', 'local', 'cheap'], desc: '門口一口大鐵鍋，生煎底煎得金黃。' },
      { id: 'doujiang', n: '清晨豆漿', k: 'breakfast', p: [-240, 610], s: 'N', h: [5.5, 11], c: 12, seats: 10, tags: ['light', 'local', 'cheap'], desc: '只賣到上午的豆漿油條攤。' },
      { id: 'benbang', n: '老弄堂飯店', k: 'restaurant', p: [-125, 150], s: 'S', h: [11, 21.5], c: 88, seats: 40, tags: ['local', 'sweet', 'rich'], desc: '本幫菜，紅燒肉和油爆蝦是招牌。' },
      { id: 'xiaolong', n: '湖心小籠', k: 'restaurant', zone: 'bazaar', lp: [18, 384], h: [9, 21], c: 56, seats: 36, tags: ['local', 'salty'], desc: '城隍廟旁的小籠包老店，蟹粉的要現點現蒸。' },
      { id: 'noodle', n: '一碗陽春', k: 'noodle', p: [-365, 240], s: 'S', h: [10.5, 22], c: 32, seats: 18, tags: ['light', 'local', 'cheap'], desc: '湯清麵細，蔥油香。' },
      { id: 'cafe_wk', n: '梧桐咖啡', k: 'cafe', p: [-1560, 384], s: 'W', h: [9, 21], c: 42, seats: 16, tags: ['coffee', 'quiet', 'sweet'], desc: '武康路邊的老洋房一樓，窗外就是梧桐。' },
      { id: 'cafe_tz', n: '貓與手沖', k: 'cafe', zone: 'tzf', lp: [-930, 852], h: [10, 22], c: 46, seats: 12, tags: ['coffee', 'cat', 'quiet'], desc: '田子坊巷子裡的二樓咖啡館，店貓叫奶蓋。' },
      { id: 'cafe_bund', n: '鐘樓咖啡', k: 'cafe', p: [130, -196], s: 'E', h: [8.5, 22], c: 52, seats: 20, tags: ['coffee', 'view'], desc: '靠窗的位子正對海關大樓的鐘。' },
      { id: 'cafe_river', n: '江景咖啡', k: 'cafe', zone: 'pudongprom', lp: [606, -180], h: [10, 23], c: 58, seats: 24, tags: ['coffee', 'view', 'sweet'], desc: '濱江步道上的玻璃屋，對面是整排外灘。' },
      { id: 'dessert_nj', n: '雲朵甜品', k: 'dessert', p: [-112, -330], s: 'N', h: [10, 22.5], c: 38, seats: 18, tags: ['sweet', 'cold'], desc: '舒芙蕾鬆餅和當季水果聖代。' },
      { id: 'dessert_xtd', n: '蝴蝶酥舖', k: 'dessert', zone: 'xintiandi', lp: [-520, 470], h: [9.5, 21.5], c: 30, seats: 8, tags: ['sweet', 'local', 'takeaway'], desc: '現烤蝴蝶酥，常常要排隊。' },
      { id: 'tea', n: '湖心亭茶樓', k: 'tea', zone: 'yugarden', lp: [22, 512], h: [9, 20], c: 68, seats: 22, tags: ['tea', 'quiet', 'view'], desc: '九曲橋盡頭的水上茶樓。' },
      { id: 'snack', n: '夜燈小吃街', k: 'snack', p: [-185, 610], s: 'N', street: [[-290, 610], [-80, 610]], h: [17, 24], c: 36, seats: 60, tags: ['salty', 'spicy', 'local', 'cheap'], desc: '入夜才亮燈的小吃巷，燒烤、餛飩、糖炒栗子。' },
      { id: 'bar', n: '梧桐下', k: 'bistro', zone: 'xintiandi', lp: [-470, 384], h: [11.5, 24], c: 128, seats: 30, tags: ['western', 'rich', 'wine'], desc: '石庫門裡的小酒館，露天座位在樹下。' },
      { id: 'conv1', n: '日月便利・新天地店', short: '日月便利', k: 'conv', p: [-700, 478], s: 'E', c: 15, desc: '24 小時。充電線、雨傘、關東煮都有。' },
      { id: 'conv2', n: '日月便利・南京路店', short: '日月便利', k: 'conv', p: [-362, -240], s: 'N', c: 15, desc: '24 小時。' },
      { id: 'conv3', n: '日月便利・陸家嘴店', short: '日月便利', k: 'conv', p: [900, -30], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'book', n: '舊書與新紙', k: 'book', p: [-372, -150], s: 'S', h: [10, 21.5], c: 60, tags: ['quiet', 'art'], desc: '福州路上的書店，二樓是二手書與舊地圖。' },
      { id: 'record', n: '迴聲唱片', k: 'record', p: [-1052, 330], s: 'S', h: [11, 21], c: 90, tags: ['music', 'art'], desc: '可以戴耳機試聽的唱片行。' },
      { id: 'fashion', n: '白日夢選物', k: 'fashion', p: [-908, 330], s: 'S', h: [10.5, 21.5], c: 220, tags: ['style'], desc: '淮海路上的選物店。' },
      { id: 'stationery', n: '手帳研究室', k: 'stationery', zone: 'tzf', lp: [-878, 832], h: [10.5, 21], c: 55, tags: ['art', 'cute'], desc: '貼紙、紙膠帶與試寫台。' },
      { id: 'scent', n: '香氛實驗室', k: 'scent', zone: 'tzf', lp: [-950, 878], h: [11, 21], c: 160, tags: ['style', 'quiet'], desc: '可以自己配香調的小店。' },
      { id: 'toy', n: '絨毛星球', k: 'toy', p: [-246, -330], s: 'N', h: [10, 22], c: 80, tags: ['cute'], desc: '整面牆的玩偶。' },
      { id: 'dept', n: '永晝百貨', k: 'dept', zone: 'dept', h: [10, 22], c: 150, tags: ['style'], desc: '南京東路上的老百貨，夜裡整棟亮燈。' },
      { id: 'flower', n: '花與信', k: 'flower', p: [-1560, 562], s: 'E', h: [9, 20], c: 48, tags: ['cute', 'quiet'], desc: '花店兼賣手寫卡片。' },
      { id: 'souvenir', n: '豫園伴手禮', k: 'souvenir', zone: 'bazaar', lp: [150, 384], h: [9, 21], c: 45, tags: ['local'], desc: '冰箱貼、明信片、五香豆。' },
      { id: 'antique', n: '舊物倉', k: 'antique', p: [-128, 700], s: 'S', h: [10, 19], c: 120, tags: ['art', 'quiet'], desc: '老鐘、搪瓷杯、月份牌，每件都有來歷。' },
      { id: 'mall', n: '江畔廣場', k: 'mall', zone: 'mall', h: [10, 22], c: 120, tags: ['style'], desc: '陸家嘴的大型商場。' },
      { id: 'bund', n: '外灘', en: 'The Bund', k: 'view', zone: 'bundprom', look: 'pearl', spots: [[289, -420], [289, -300], [289, -180], [289, -60], [289, 60], [289, 190], [289, 300]], tags: ['view', 'walk'], desc: '黃浦江西岸的觀景步道，對面是陸家嘴的天際線。' },
      { id: 'customs', n: '海關鐘樓', k: 'landmark', zone: 'customs', look: 'customs', tags: ['history'], desc: '整點會敲鐘。' },
      { id: 'waibaidu', n: '外白渡橋', k: 'view', lp: [240, -628], spots: [[236, -640], [244, -615], [236, -605]], look: 'pearl', tags: ['view', 'history'], desc: '蘇州河口的老鋼橋。' },
      { id: 'nanjing', n: '南京東路步行街', k: 'street', lp: [-200, -330], street: [[-650, -330], [200, -330]], tags: ['walk', 'shop'], desc: '霓虹招牌一路亮到外灘。' },
      { id: 'ppark', n: '人民公園', k: 'park', zone: 'ppark', h: [6, 22], tags: ['walk', 'quiet'], desc: '市中心的一片綠，池邊有長椅。' },
      { id: 'museum', n: '城市博物館', k: 'museum', zone: 'psquare', lp: [-840, 6], h: [9, 17], c: 0, tags: ['history', 'art'], desc: '青銅、陶瓷與書畫。' },
      { id: 'modelhall', n: '城市模型館', k: 'museum', zone: 'psquare', lp: [-760, -110], h: [9, 17], c: 30, tags: ['art', 'view'], desc: '一整層樓的城市微縮模型。' },
      { id: 'gallery', n: '江岸美術館', k: 'gallery', zone: 'gallery', h: [10, 18], c: 60, tags: ['art', 'quiet'], desc: '外灘源的老樓改成的美術館。' },
      { id: 'yugarden', n: '豫園', k: 'garden', zone: 'yugarden', h: [9, 17], c: 40, tags: ['history', 'walk', 'quiet'], desc: '假山、迴廊與錦鯉池。' },
      { id: 'bazaar', n: '城隍廟老街', k: 'street', zone: 'bazaar', lp: [80, 420], street: [[-50, 424], [220, 424]], tags: ['walk', 'shop', 'local'], desc: '飛簷下掛滿紅燈籠。' },
      { id: 'xtd', n: '新天地', k: 'street', zone: 'xintiandi', lp: [-560, 430], street: [[-680, 430], [-450, 430]], tags: ['walk', 'style'], desc: '石庫門里弄改成的街區。' },
      { id: 'lake', n: '太平橋湖畔', k: 'park', zone: 'lake', tags: ['walk', 'quiet', 'view'], desc: '湖邊步道，傍晚有人餵鴿子。' },
      { id: 'fuxing', n: '復興公園', k: 'park', zone: 'fuxing', h: [6, 21], tags: ['walk', 'quiet'], desc: '法式花壇與成排的梧桐。' },
      { id: 'tzf', n: '田子坊', k: 'street', zone: 'tzf', lp: [-910, 850], tags: ['walk', 'art', 'shop'], desc: '窄巷裡擠著小店與畫室。' },
      { id: 'wukangb', n: '武康大樓', k: 'landmark', zone: 'wukangb', look: 'wukangb', tags: ['history', 'view'], desc: '像船頭一樣的老公寓。' },
      { id: 'wukangrd', n: '武康路梧桐道', k: 'street', lp: [-1560, 480], street: [[-1560, 200], [-1560, 780]], tags: ['walk', 'quiet'], desc: '梧桐樹蔭下的老洋房。' },
      { id: 'pearl', n: '東方明珠', k: 'deck', zone: 'pearl', h: [9, 21], c: 180, look: 'bund', tags: ['view'], desc: '登上球體俯瞰整條黃浦江。' },
      { id: 'skywalk', n: '陸家嘴圓環天橋', k: 'view', lp: [780, -360], look: 'pearl', tags: ['view'], desc: '繞著路口的環形天橋，三座高塔都在頭頂。' },
      { id: 'shtower', n: '雲端觀景台', k: 'deck', zone: 'shtower', h: [9, 21.5], c: 180, look: 'bund', tags: ['view'], desc: '上海中心頂樓的觀景層。' },
      { id: 'lujiagreen', n: '陸家嘴中心綠地', k: 'park', zone: 'lujiagreen', tags: ['walk', 'quiet'], desc: '高樓圍著的一塊草地。' },
      { id: 'pudongprom', n: '濱江大道', k: 'view', zone: 'pudongprom', look: 'customs', spots: [[604, -300], [604, -160], [604, -20], [604, 120], [604, 260]], tags: ['view', 'walk'], desc: '從東岸回望外灘的萬國建築。' },
      { id: 'aquarium', n: '海洋水族館', k: 'aquarium', zone: 'aquarium', h: [9, 18], c: 160, tags: ['cute', 'quiet'], desc: '海底隧道與水母牆。' },
      { id: 'themepark', n: '雲雀樂園', k: 'themepark', zone: 'themepark', h: [9.5, 21], c: 120, tags: ['cute', 'thrill'], desc: '湖心島上有一座雲雀堡的童話樂園：商店街、旋轉木馬、摩天輪，晚上八點城堡後面放煙火。' },
      { id: 'century', n: '世紀綠洲公園', k: 'park', zone: 'century', h: [6, 21], tags: ['walk', 'quiet'], desc: '浦東的大湖與草坪。' },
      { id: 'cruise', n: '十六鋪碼頭・浦江夜遊', short: '浦江夜遊', k: 'cruise', lp: [290, 520], h: [18, 21.5], c: 120, tags: ['view'], desc: '入夜後沿江繞一圈的遊船。' },
      { id: 'pierW', n: '金陵東路渡口', k: 'pier', lp: [297, 150], desc: '過江輪渡，一趟兩塊錢。' },
      { id: 'pierE', n: '東昌路渡口', k: 'pier', lp: [583, 150], desc: '過江輪渡。' },
      { id: 'post', n: '外灘郵局', k: 'post', p: [130, -52], s: 'E', h: [8.5, 18], desc: '可以蓋風景郵戳。' },
      { id: 'm_jingan', n: '靜安寺站', k: 'metro', lp: [-1280, -150] },
      { id: 'm_people', n: '人民廣場站', k: 'metro', lp: [-700, -150] },
      { id: 'm_nanjing', n: '南京東路站', k: 'metro', lp: [-300, -330] },
      { id: 'm_lujiazui', n: '陸家嘴站', k: 'metro', lp: [900, -360] },
      { id: 'm_yuyuan', n: '豫園站', k: 'metro', lp: [-70, 330] },
      { id: 'm_xtd', n: '新天地站', k: 'metro', lp: [-560, 520] },
      { id: 'm_shaanxi', n: '陝西南路站', k: 'metro', lp: [-1130, 330] },
      { id: 'm_wukang', n: '武康路站', k: 'metro', lp: [-1420, 520] }
    ]
  };

  /* 規劃中的世界（企劃 V3.0）。ready:false 的還沒有建置，介面上照實標「製作中」。 */
  var WORLD = [
    { id: 'china', name: '中國', en: 'CHINA',
      /* ll＝經緯度（區域地圖上的落點）、lb＝名字放在點的哪一邊（r 右、l 左、t 上、b 下）、tag＝企劃裡寫的場景特色。ready＝城市已經建好（cities 裡要有同名的定義） */
      cities: [
        { id: 'shanghai', name: '上海', ready: true, ll: [121.47, 31.23], lb: 'r', tag: '外灘、弄堂、梧桐街道、陸家嘴高樓' },
        { id: 'beijing', name: '北京', ready: true, ll: [116.40, 39.90], lb: 'l', tag: '中軸線、宮殿、胡同、現代商業街區' },
        { name: '廣州', ll: [113.26, 23.13], lb: 't', tag: '騎樓老街、珠江、花市、現代高塔' },
        { name: '深圳', ll: [114.06, 22.54], lb: 'b', tag: '科技園區、玻璃高樓、海濱公園' },
        { name: '杭州', ll: [120.15, 30.27], lb: 'b', tag: '西湖、石橋、柳樹、茶山、遊船' },
        { name: '蘇州', ll: [120.58, 31.30], lb: 't', tag: '白牆黛瓦、水巷、古典園林' },
        { name: '成都', ll: [104.07, 30.57], lb: 't', tag: '茶館、竹林、寬窄巷子、熊貓園區' },
        { name: '重慶', ll: [106.55, 29.56], lb: 'b', tag: '多層道路、山城階梯、穿樓列車、江岸夜景' },
        { name: '西安', ll: [108.94, 34.34], lb: 't', tag: '古城牆、鐘鼓樓、唐風街道' },
        { name: '南京', ll: [118.80, 32.06], lb: 'l', tag: '梧桐大道、古城門、秦淮河' },
        { name: '青島', ll: [120.38, 36.07], lb: 'r', tag: '紅瓦屋頂、海岸坡道、歐式建築' },
        { name: '哈爾濱', ll: [126.53, 45.80], lb: 'l', tag: '俄式建築、冰雕廣場、雪地街道' }
      ],
      /* 區域地圖的底圖：只有海岸線（陸地輪廓）和幾條大河，手描的簡化折線，不畫任何界線。view＝[西, 東, 南, 北] */
      map: { view: [100, 130, 17.5, 48.5],
        land: [[100, 48.5], [130, 48.5], [130, 42.6], [129.7, 41.4], [129.7, 40.8], [128.3, 40.0], [127.5, 39.3], [128.4, 38.6], [129.3, 37.3], [129.5, 36.0], [129.2, 35.2], [128.0, 34.8], [126.5, 34.4], [126.4, 35.4], [126.6, 36.6], [126.4, 37.4], [125.2, 37.8], [125.4, 38.6], [125.1, 39.5], [124.3, 39.9],
          [123.0, 39.6], [121.7, 38.9], [121.3, 39.5], [122.1, 40.5], [121.2, 40.9], [119.6, 39.9], [118.3, 39.2], [117.7, 38.7], [118.2, 38.0], [119.2, 37.7], [119.0, 37.2], [120.0, 37.4], [120.8, 37.8], [122.5, 37.4], [122.2, 36.8], [120.9, 36.4], [120.3, 36.0], [119.4, 35.2], [119.3, 34.6], [120.3, 34.1], [120.9, 33.0],
          [121.9, 31.7], [121.9, 30.9], [120.9, 30.4], [122.1, 29.9], [121.7, 29.2], [121.6, 28.3], [120.8, 27.9], [120.0, 26.8], [119.6, 25.9], [118.9, 25.0], [118.1, 24.5], [117.3, 23.7], [116.7, 23.3], [115.5, 22.7], [114.3, 22.4], [113.8, 22.6], [113.5, 22.2], [112.6, 21.7], [111.6, 21.5], [110.5, 21.3], [110.5, 20.4],
          [109.9, 20.4], [109.8, 21.4], [109.1, 21.5], [108.1, 21.6], [107.0, 21.0], [106.6, 20.4], [105.8, 19.2], [106.5, 17.8], [106.9, 17.5], [100, 17.5]],
        isles: [[[110.0, 20.1], [110.7, 20.1], [111.0, 19.6], [110.5, 18.8], [109.6, 18.2], [108.7, 18.6], [108.6, 19.3], [109.2, 19.9]], [[121.5, 25.3], [122.0, 25.0], [121.6, 24.0], [121.4, 23.2], [120.9, 22.0], [120.6, 22.4], [120.1, 23.1], [120.2, 23.9], [120.7, 24.6], [121.1, 25.0]]],
        rivers: [
          [[100.2, 26.9], [101.8, 26.6], [103.0, 27.3], [104.6, 28.8], [105.4, 28.9], [106.55, 29.56], [107.4, 29.7], [108.4, 30.8], [110.4, 31.0], [111.3, 30.7], [112.2, 30.3], [113.1, 29.5], [113.9, 30.0], [114.3, 30.6], [115.1, 30.2], [116.0, 29.7], [117.0, 30.5], [117.8, 30.9], [118.4, 31.3], [118.8, 32.1], [119.5, 32.2], [120.3, 31.9], [121.0, 31.8], [121.9, 31.5]],
          [[102.0, 35.9], [103.8, 36.06], [104.6, 37.4], [106.3, 38.5], [106.8, 39.6], [107.4, 40.7], [109.8, 40.6], [111.2, 40.2], [111.0, 39.0], [110.5, 37.5], [110.4, 35.5], [110.3, 34.6], [111.2, 34.8], [112.4, 34.9], [113.7, 34.9], [115.4, 35.5], [116.2, 36.2], [117.0, 36.7], [117.9, 37.3], [118.9, 37.8]],
          [[107.5, 24.0], [109.0, 23.6], [110.1, 23.4], [111.3, 23.5], [112.5, 23.1], [113.2, 23.0], [113.6, 22.6]],
          [[124.0, 45.0], [125.3, 45.4], [126.6, 45.8], [127.9, 46.0], [129.5, 46.6], [130, 46.9]]
        ] } },
    { id: 'japan', name: '日本', en: 'JAPAN', cities: [{ name: '東京' }, { name: '京都' }, { name: '名古屋' }, { name: '大阪' }, { name: '奈良' }, { name: '札幌' }, { name: '福岡' }, { name: '鎌倉' }, { name: '橫濱' }, { name: '神戶' }, { name: '仙台' }, { name: '那霸' }] },
    { id: 'korea', name: '韓國', en: 'SOUTH KOREA', cities: [{ name: '首爾' }, { name: '釜山' }, { name: '濟州' }, { name: '仁川' }, { name: '大邱' }, { name: '慶州' }] },
    { id: 'uk', name: '英國', en: 'UNITED KINGDOM', cities: [{ name: '倫敦' }, { name: '愛丁堡' }, { name: '曼徹斯特' }, { name: '牛津' }, { name: '劍橋' }, { name: '約克' }, { name: '巴斯' }] },
    { id: 'france', name: '法國', en: 'FRANCE', cities: [{ name: '巴黎' }, { name: '尼斯' }, { name: '里昂' }, { name: '馬賽' }, { name: '波爾多' }, { name: '史特拉斯堡' }, { name: '亞維儂' }] },
    { id: 'canada', name: '加拿大', en: 'CANADA', cities: [{ name: '多倫多' }, { name: '溫哥華' }, { name: '蒙特婁' }, { name: '魁北克' }, { name: '渥太華' }, { name: '班夫' }] },
    { id: 'usa', name: '美國', en: 'USA', cities: [{ name: '紐約' }, { name: '洛杉磯' }, { name: '舊金山' }, { name: '西雅圖' }, { name: '芝加哥' }, { name: '波士頓' }, { name: '邁阿密' }, { name: '奧蘭多' }, { name: '拉斯維加斯' }, { name: '檀香山' }] },
    { id: 'australia', name: '澳洲', en: 'AUSTRALIA', cities: [{ name: '雪梨' }, { name: '墨爾本' }, { name: '布里斯本' }, { name: '伯斯' }, { name: '黃金海岸' }, { name: '阿德雷德' }] },
    { id: 'taiwan', name: '台灣', en: 'TAIWAN', cities: [{ name: '台北' }, { name: '新北' }, { name: '桃園' }, { name: '新竹' }, { name: '台中' }, { name: '台南' }, { name: '高雄' }, { name: '花蓮' }] },
    { id: 'singapore', name: '新加坡', en: 'SINGAPORE', cities: [{ name: '濱海灣' }, { name: '聖淘沙' }, { name: '牛車水' }, { name: '小印度' }, { name: '烏節路' }, { name: '武吉士' }, { name: '甘榜格南' }, { name: '樟宜' }] },
    { id: 'thailand', name: '泰國', en: 'THAILAND', cities: [{ name: '曼谷' }, { name: '清邁' }, { name: '清萊' }, { name: '普吉' }, { name: '芭達雅' }] },
    { id: 'vietnam', name: '越南', en: 'VIETNAM', cities: [{ name: '河內' }, { name: '胡志明市' }, { name: '峴港' }, { name: '會安' }, { name: '大叻' }] },
    { id: 'turkiye', name: '土耳其', en: 'TÜRKİYE', cities: [{ name: '伊斯坦堡' }, { name: '安卡拉' }, { name: '伊茲密爾' }, { name: '安塔利亞' }, { name: '格雷梅' }] },
    { id: 'beyond', name: '外星世界', en: 'BEYOND EARTH', cities: [{ name: '星環都市' }, { name: '螢光森林' }, { name: '深海星城' }, { name: '浮空群島' }, { name: '月面小鎮' }, { name: '水晶之都' }, { name: '雙日沙城' }, { name: '極光冰都' }, { name: '糖果星球' }, { name: '銀河中轉站' }] }
  ];

  /* 太陽：依城市的經緯度、一年裡的第幾天、當地時鐘（小時）算高度角與方位。日出日落因此跟著地點與季節走。
     回傳 { el（弧度）, az, dir:[x,y,z]（世界座標：x 東、z 南、y 上）, rise, set（時鐘小時）} */
  function sun(city, doy, hour) {
    var rad = Math.PI / 180, lat = city.lat * rad, B = 2 * Math.PI * (doy - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    var shift = (4 * (city.lng - 15 * city.tz) + eot) / 60, decl = -23.44 * rad * Math.cos(2 * Math.PI * (doy + 10) / 365);
    var H = ((hour + shift) - 12) * 15 * rad, sinEl = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(H), el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
    var az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) + Math.PI, ce = Math.cos(el);
    var c0 = (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(decl)) / (Math.cos(lat) * Math.cos(decl)), H0 = Math.acos(Math.max(-1, Math.min(1, c0))) / rad / 15;
    return { el: el, az: az, dir: [Math.sin(az) * ce, Math.sin(el), -Math.cos(az) * ce], rise: 12 - H0 - shift, set: 12 + H0 - shift };
  }
  function dayOfYear(d) { var s = new Date(d.getFullYear(), 0, 0); return Math.floor((d - s) / 864e5); }
  function seasonOf(month, lat) { var m = lat < 0 ? (month + 6) % 12 : month; return m <= 1 || m === 11 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'; }

  var api = { PALETTE: PALETTE, SEASONS: SEASONS, cities: { shanghai: shanghai }, WORLD: WORLD, sun: sun, dayOfYear: dayOfYear, seasonOf: seasonOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WanderData = api;
})(typeof window !== 'undefined' ? window : globalThis);
