/* 餘溫・平行漫遊 WANDER — 城市資料（window.WanderData；node 也能 require）
   這裡只有「資料」：街道格線、分區、地標、地點（POI）、配色。產生 3D 城市的是 wander-city.js，模擬旅行的是 wander-sim.js。
   座標是「平面座標」（公尺，x 往東、z 往南）；wander-city.js 會再套一層平滑的彎曲（warp），街道才不會全是直線。
   上海是微縮比例：地理關係（黃浦江轉彎、外灘在西岸、陸家嘴在東岸、蘇州河在北）照實擺，距離壓到步行看得完的大小；
   店名一律是虛構的，地標是依輪廓做的簡化模型。
   之後要加城市：照 shanghai／beijing 這樣寫一筆（regions／zones／pois，加上 plan、climate、home 這些城市自己的設定），放進最底下的 cities；
   需要新的分區或地標造型時，在 wander-city.js 的 ZG／LM 加一個函式。文字（句子、菜單、商品）在 wander-text.js 的 CITY 補該城市跟上海不一樣的部分。 */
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
    id: 'shanghai', name: '上海', neon: [{ axis: 'z', at: -330, from: -700, to: 240, big: 1 }, { axis: 'z', at: 610, from: -300, to: -70 }], en: 'SHANGHAI', country: '中國', lat: 31.23, lng: 121.47, tz: 8,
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
  /* ── 北京 ──────────────────────────────────────────────────────────────
     壓縮還原二環以內：中軸線由北到南是鐘樓、鼓樓、（地安門外大街）、景山、故宮、天安門、廣場、正陽門、箭樓、前門大街；
     西邊什剎海與北海，東邊南鑼鼓巷、王府井，東南天壇與北京站，最東邊是國貿。街道是正南正北的棋盤（整體只偏兩度，和真的中軸線一樣）。
     胡同區的街廓用「hutong」這種四合院街廓；湖、護城河、山都由分區產生器自己鋪。店名一律虛構，地標是依輪廓做的簡化模型 */
  var beijing = {
    id: 'beijing', name: '北京', neon: [{ axis: 'x', at: 560, from: 80, to: 300, big: 1 }], en: 'BEIJING', country: '中國', lat: 39.90, lng: 116.40, tz: 8,
    admin: [
      ['東城區', '中軸線、皇城與胡同', 110, ['故宮', '天安門', '角樓・筒子河', '景山・萬春亭', '鐘鼓樓', '南鑼鼓巷', '王府井步行街', '雍和宮', '天安門廣場', '歷史博物館', '正陽門箭樓', '前門大街', '鮮魚口小吃街', '天壇', '北京站']],
      ['西城區', '湖泊、白塔與老字號', 100, ['北海公園', '什剎海・銀錠橋', '湖心大劇院']],
      ['朝陽區', '摩天樓與使館街區', 120, ['國貿・雲端觀景台', '中國尊', '央視總部大樓', '日壇公園']],
      ['海淀區', '學府、園林與科技園', 90, []], ['豐台區', '花鄉與鐵道', 50, []], ['石景山區', '舊鋼廠與山景', 40, []], ['通州區', '運河與副中心', 50, []], ['順義區', '機場與田園', 35, []],
      ['昌平區', '陵寢與長城', 45, []], ['大興區', '新機場與瓜田', 35, []], ['房山區', '石窟與山村', 30, []], ['門頭溝區', '古道與山寺', 30, []],
      ['平谷區', '桃花與峽谷', 25, []], ['懷柔區', '長城與湖', 35, []], ['密雲區', '水庫與古鎮', 30, []], ['延慶區', '長城與雪場', 30, []]
    ],
    note: '這一版是壓縮還原的二環以內（中軸線、故宮、什剎海、北海、前門、天壇）加上東邊的國貿。端門、中南海、頤和園、長城都沒有建；可以走進去的室內也還沒做。',
    meet: '黃昏在景山上會合',
    currency: '¥', seed: 20261204, hScale: 0.72, freeze: true, fallbackDistrict: 'hutong',
    bounds: { x0: -1500, x1: 1700, z0: -1400, z1: 1400 }, outer: 2500,
    warp: { rot: -0.035, a1: 0, l1: 760, p1: 0, a2: 0, l2: 330, m2: 940, p2: 0, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 30, st: 15, lane: 8.5, ped: 15 },
    water: [], riverPath: [],
    regions: [
      { id: 'city',
        xs: [L(-1500, 'st'), L(-1340, 'lane'), L(-1180, 'st', '西直門南小街'), L(-1040, 'lane'), L(-900, 'ave', '西單北大街'), L(-760, 'lane'), L(-620, 'st', '西黃城根街'), L(-460, 'lane'), L(-300, 'st', '北長街'),
          L(-130, 'lane'), L(0, 'st', '地安門外大街'), L(130, 'lane'), L(300, 'st', '北池子大街'), L(430, 'lane', '交道口南大街'), L(560, 'ave', '王府井大街'), L(700, 'st', '東四南大街'), L(830, 'lane'),
          L(960, 'st', '朝陽門南小街'), L(1100, 'ave', '東二環'), L(1240, 'st'), L(1400, 'ave', '東三環'), L(1550, 'st'), L(1700, 'st')],
        zs: [L(-1400, 'st', '安定門西大街'), L(-1280, 'lane'), L(-1160, 'st', '鼓樓東大街'), L(-1030, 'lane'), L(-900, 'st'), L(-780, 'lane'), L(-660, 'ave', '平安大街'), L(-460, 'st', '景山前街'), L(-330, 'lane'), L(-200, 'st'),
          L(-60, 'lane'), L(80, 'st', '東華門大街'), L(190, 'lane'), L(300, 'ave', '長安街'), L(420, 'lane'), L(540, 'st'), L(660, 'lane'), L(780, 'st'), L(900, 'ave', '前門東大街'), L(1010, 'lane'), L(1120, 'lane'),
          L(1250, 'st', '珠市口大街'), L(1400, 'st')] }
    ],
    over: [
      { axis: 'x', at: 430, from: -1160, to: -660, cls: 'ped', name: '南鑼鼓巷' },
      { axis: 'x', at: 560, from: 80, to: 300, cls: 'ped', name: '王府井步行街' },
      { axis: 'x', at: 0, from: 1010, to: 1400, cls: 'ped', name: '前門大街' },
      { axis: 'z', at: 1120, from: -300, to: 300, cls: 'ped', name: '鮮魚口・大柵欄' },
      { axis: 'z', at: 300, from: 1100, to: 1700, name: '建國門外大街' }
    ],
    commercial: [{ axis: 'x', at: 430, from: -1160, to: -660 }, { axis: 'x', at: 560, from: -200, to: 300 }, { axis: 'x', at: 0, from: 1010, to: 1400 }, { axis: 'z', at: 1120, from: -300, to: 300 },
      { axis: 'x', at: 0, from: -1160, to: -660 }, { axis: 'x', at: -900, from: -200, to: 540 }, { axis: 'z', at: -1160, from: -130, to: 430 }, { axis: 'x', at: 700, from: 80, to: 300 }],
    leafy: [{ axis: 'x', at: 300, from: -460, to: 300 }, { axis: 'x', at: -300, from: -460, to: 300 }, { axis: 'z', at: -460, from: -300, to: 300 }, { axis: 'z', at: 300, from: -900, to: 1100 },
      { axis: 'x', at: 130, from: -1160, to: -660 }, { axis: 'z', at: -660, from: -900, to: 960 }, { axis: 'x', at: -130, from: -780, to: -660 }],
    links: [],
    /* 行程設定：傍晚大家上景山看太陽落到西山後面；下雨改去能看見角樓或鼓樓的咖啡館；北京沒有輪渡和夜遊船。報時的是北京站的大鐘 */
    plan: { views: ['jingshan', 'moat', 'houhai', 'beihai', 'jingshan'], rainViews: ['cafe_moat', 'cafe_drum'], firstView: 'jingshan', night: ['qianmen', 'wangfujing', 'nanluo', 'naizhi'],
      lunch: 'zhajiang', dinner: 'snack', chime: 'station', skyline: 'palace' },
    climate: { temp: { winter: [-7, 3], spring: [9, 21], summer: [23, 32], autumn: [8, 20] },
      wx: { winter: [['clear', 52], ['partly', 24], ['cloudy', 12], ['overcast', 6], ['snow', 6]], spring: [['clear', 40], ['partly', 28], ['cloudy', 16], ['overcast', 6], ['drizzle', 6], ['rain', 4]],
        summer: [['clear', 26], ['partly', 26], ['cloudy', 14], ['drizzle', 8], ['rain', 14], ['storm', 12]], autumn: [['clear', 48], ['partly', 26], ['cloudy', 14], ['overcast', 4], ['drizzle', 5], ['rain', 3]] } },
    home: { look: [0, 0, -60], pos: [-900, 2000, 2700], fov: 30 },
    metro: [
      { id: 'L1', name: '1 號線', color: '#CF9A9A', stops: ['m_xidan', 'm_tamw', 'm_tame', 'm_wfj', 'm_jgm', 'm_guomao'] },
      { id: 'L2', name: '2 號線', color: '#9DA9CF', stops: ['m_qianmen', 'm_station', 'm_jgm', 'm_lama', 'm_drum'] },
      { id: 'L8', name: '8 號線', color: '#9DBF8F', stops: ['m_drum', 'm_shicha', 'm_nanluo', 'm_wfj', 'm_qianmen', 'm_zsk'] }
    ],
    zones: [
      { id: 'belldrum', type: 'belldrum', rect: [-130, -1400, 130, -1160] },
      { id: 'shichahai', type: 'shichahai', rect: [-620, -1160, -130, -780] },
      { id: 'beihai', type: 'beihai', rect: [-620, -660, -300, -200] },
      { id: 'jingshan', type: 'jingshan', rect: [-300, -660, 300, -460] },
      { id: 'palace', type: 'palace', rect: [-300, -460, 300, 300] },
      { id: 'tsquare', type: 'tsquare', rect: [-300, 300, 300, 900] },
      { id: 'arrow', type: 'qianmen', rect: [-130, 900, 130, 1010] },
      { id: 'ncpa', type: 'ncpa', rect: [-620, 300, -300, 540] },
      { id: 'tiantan', type: 'tiantan', rect: [300, 1010, 960, 1400] },
      { id: 'station', type: 'station', rect: [830, 540, 1100, 780] },
      { id: 'lama', type: 'lama', rect: [700, -1400, 830, -1160] },
      { id: 'guomao', type: 'lm', lm: 'guomao', rect: [1240, 190, 1400, 300] },
      { id: 'zun', type: 'lm', lm: 'zun', rect: [1400, 80, 1550, 190] },
      { id: 'cctv', type: 'lm', lm: 'cctv', rect: [1400, -200, 1550, -60] },
      { id: 'ritan', type: 'park', rect: [1100, -200, 1240, -60], pond: 1, dense: 1.2 }
    ],
    /* shop＝這一區沿街店面的樣子（wander-city.js 的 poiBuilding 讀）：灰磚牆、灰瓦人字頂，最多兩層 */
    districts: {
      hutong: { name: '老城胡同', typo: [['hutong', 0.9], ['mid', 0.1]], floors: [2, 4], tower: [10, 14], shop: { wall: [158, 159, 157], roof: [114, 119, 124], maxFl: 2 } },
      shicha: { name: '什剎海', typo: [['hutong', 1]], floors: [2, 3], tower: [10, 12], shop: { wall: [158, 159, 157], roof: [114, 119, 124], maxFl: 2 } },
      qianmen: { name: '前門', typo: [['laozihao', 0.75], ['hutong', 0.25]], floors: [2, 3], tower: [10, 12], shop: { wall: [162, 160, 156], roof: [114, 119, 124], maxFl: 2 } },
      dongcheng: { name: '東城', typo: [['hutong', 0.5], ['perim', 0.3], ['mid', 0.2]], floors: [3, 6], tower: [12, 18], shop: { wall: [158, 159, 157], roof: [114, 119, 124], maxFl: 2 } },
      wangfujing: { name: '王府井', typo: [['perim', 0.5], ['mid', 0.3], ['tower', 0.2]], floors: [5, 9], tower: [14, 22] },
      xidan: { name: '西單', typo: [['perim', 0.4], ['mid', 0.3], ['tower', 0.3]], floors: [5, 10], tower: [16, 26] },
      finance: { name: '金融街', typo: [['tower', 0.7], ['mid', 0.3]], floors: [6, 10], tower: [22, 38] },
      xicheng: { name: '西城', typo: [['hutong', 0.5], ['slabs', 0.28], ['mid', 0.22]], floors: [4, 7], tower: [14, 22], shop: { wall: [158, 159, 157], roof: [114, 119, 124], maxFl: 2 } },
      chongwen: { name: '崇文', typo: [['slabs', 0.45], ['hutong', 0.35], ['mid', 0.2]], floors: [5, 8], tower: [16, 24] },
      chaoyang: { name: '朝陽', typo: [['slabs', 0.45], ['mid', 0.3], ['tower', 0.25]], floors: [6, 10], tower: [20, 34] },
      cbd: { name: '國貿', typo: [['tower', 1]], floors: [5, 8], tower: [34, 60], big: true }
    },
    district: function (x, z) {
      if (x > 1100) return (z > -340 && z < 560) ? 'cbd' : 'chaoyang';
      if (x < -900) return (z > -200 && z < 560) ? 'finance' : 'xicheng';
      if (z > 900) return x > 300 ? 'chongwen' : x > -460 ? 'qianmen' : 'xicheng';
      if (x > 430 && x < 830 && z > -200 && z < 560) return 'wangfujing';
      if (x < -620 && z > -200 && z < 560) return 'xidan';
      if (x < -130 && z < -660) return 'shicha';
      if (x > 830) return 'dongcheng';
      return 'hutong';
    },
    pois: [
      { id: 'inn', n: '胡同裡・四合院民宿', short: '四合院民宿', k: 'stay', p: [130, -990], s: 'W', desc: '鼓樓東邊胡同裡的小院，院子中間有一棵棗樹。' },
      { id: 'baozi', n: '老街坊包子舖', k: 'breakfast', p: [0, -960], s: 'W', h: [6, 13.5], c: 16, seats: 14, tags: ['salty', 'local', 'cheap'], desc: '蒸籠疊得比人高，包子配炒肝。' },
      { id: 'doufunao', n: '清晨豆腐腦', k: 'breakfast', p: [-130, 1060], s: 'E', h: [5.5, 11], c: 12, seats: 10, tags: ['light', 'local', 'cheap'], desc: '只賣到上午的豆腐腦、油餅和糖火燒。' },
      { id: 'kaoya', n: '果木烤鴨店', k: 'restaurant', p: [0, 1070], s: 'W', h: [11, 21.5], c: 128, seats: 60, tags: ['local', 'rich'], desc: '前門大街上的烤鴨店，鴨子在果木炭火上轉。' },
      { id: 'shuan', n: '銅鍋涮肉館', k: 'restaurant', p: [0, -740], s: 'E', h: [11, 22], c: 92, seats: 36, tags: ['local', 'rich', 'salty'], desc: '炭火銅鍋、手切羊肉、麻醬小料。' },
      { id: 'jiaozi', n: '餃子館', k: 'restaurant', p: [560, 240], s: 'E', h: [10.5, 21.5], c: 48, seats: 40, tags: ['local', 'salty', 'cheap'], desc: '王府井步行街上的餃子館，現包現煮。' },
      { id: 'zhajiang', n: '一碗炸醬麵', k: 'noodle', p: [300, -130], s: 'W', h: [10.5, 21.5], c: 30, seats: 18, tags: ['salty', 'local', 'cheap'], desc: '八樣菜碼一字排開，醬是小碗乾炸。' },
      { id: 'cafe_moat', n: '筒子河咖啡', k: 'cafe', p: [300, -400], s: 'W', h: [8.5, 21.5], c: 48, seats: 20, tags: ['coffee', 'view'], desc: '靠窗的位子隔著護城河正對角樓。' },
      { id: 'cafe_drum', n: '鼓樓屋頂咖啡', k: 'cafe', p: [130, -1100], s: 'W', h: [9, 22], c: 46, seats: 16, tags: ['coffee', 'view', 'quiet'], desc: '胡同平房的屋頂露台，抬頭就是鼓樓。' },
      { id: 'cafe_hutong', n: '院子咖啡', k: 'cafe', p: [430, -980], s: 'E', h: [10, 22], c: 42, seats: 12, tags: ['coffee', 'cat', 'quiet'], desc: '南鑼鼓巷邊上的小院，店貓叫芝麻。' },
      { id: 'cafe_cbd', n: '高樓咖啡', k: 'cafe', p: [1240, 130], s: 'E', h: [7.5, 21], c: 52, seats: 24, tags: ['coffee', 'sweet'], desc: '國貿寫字樓底下的咖啡館，早上排滿上班的人。' },
      { id: 'tanghulu', n: '冰糖葫蘆舖', k: 'dessert', p: [430, -740], s: 'W', h: [10, 22], c: 22, seats: 6, tags: ['sweet', 'local', 'takeaway'], desc: '山楂串上裹著脆糖殼，冬天最好吃。' },
      { id: 'naizhi', n: '宮廷奶酪舖', k: 'dessert', p: [560, 130], s: 'W', h: [10, 22.5], c: 26, seats: 14, tags: ['sweet', 'cold', 'local'], desc: '瓷碗裝的奶酪和雙皮奶。' },
      { id: 'tea', n: '大碗茶館', k: 'tea', p: [-200, 1120], s: 'S', h: [9, 21], c: 58, seats: 26, tags: ['tea', 'quiet', 'local'], desc: '八仙桌、蓋碗茶，下午有人說書。' },
      { id: 'snack', n: '鮮魚口小吃街', k: 'snack', p: [150, 1120], s: 'S', street: [[30, 1120], [280, 1120]], h: [16.5, 24], c: 38, seats: 60, tags: ['salty', 'spicy', 'local', 'cheap'], desc: '入夜亮起紅燈籠的小吃街：爆肚、鹵煮、羊肉串、烤紅薯。' },
      { id: 'bar', n: '後海・水邊小酒館', short: '水邊小酒館', k: 'bistro', zone: 'shichahai', lp: [-436, -932], h: [11.5, 24], c: 118, seats: 30, tags: ['western', 'rich', 'wine', 'view'], desc: '後海南岸的小樓，露台底下就是水。' },
      { id: 'conv1', n: '日月便利・鼓樓店', short: '日月便利', k: 'conv', p: [0, -1100], s: 'W', c: 15, desc: '24 小時。充電線、雨傘、關東煮都有。' },
      { id: 'conv2', n: '日月便利・王府井店', short: '日月便利', k: 'conv', p: [560, 270], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'conv3', n: '日月便利・前門店', short: '日月便利', k: 'conv', p: [60, 1250], s: 'N', c: 15, desc: '24 小時。' },
      { id: 'conv4', n: '日月便利・國貿店', short: '日月便利', k: 'conv', p: [1400, 130], s: 'E', c: 15, desc: '24 小時。' },
      { id: 'book', n: '胡同舊書舖', k: 'book', p: [430, -860], s: 'E', h: [10, 21.5], c: 60, tags: ['quiet', 'art'], desc: '舊書、老地圖和一隻不怕人的貓。' },
      { id: 'record', n: '鼓樓唱片', k: 'record', p: [0, -1060], s: 'E', h: [11, 21], c: 90, tags: ['music', 'art'], desc: '可以戴耳機試聽的唱片行。' },
      { id: 'fashion', n: '東單選物', k: 'fashion', p: [700, 240], s: 'W', h: [10.5, 21.5], c: 220, tags: ['style'], desc: '東四南大街上的選物店。' },
      { id: 'stationery', n: '紙與墨', k: 'stationery', p: [430, -1090], s: 'W', h: [10.5, 21], c: 55, tags: ['art', 'cute'], desc: '信箋、印章與試寫台。' },
      { id: 'scent', n: '香事舖', k: 'scent', p: [430, -700], s: 'E', h: [11, 21], c: 160, tags: ['style', 'quiet'], desc: '線香、香囊，可以自己配香。' },
      { id: 'toy', n: '兔兒爺工坊', k: 'toy', p: [-80, 1120], s: 'N', h: [10, 21.5], c: 70, tags: ['cute', 'local'], desc: '整面牆的泥塑兔兒爺和布老虎。' },
      { id: 'flower', n: '胡同花房', k: 'flower', p: [130, -860], s: 'W', h: [9, 20], c: 48, tags: ['cute', 'quiet'], desc: '院門口擺滿盆花的小花店。' },
      { id: 'souvenir', n: '前門伴手禮', k: 'souvenir', p: [0, 1180], s: 'E', h: [9, 21.5], c: 45, tags: ['local'], desc: '冰箱貼、明信片、果脯和茯苓夾餅。' },
      { id: 'antique', n: '舊物與字畫', k: 'antique', p: [-300, 1070], s: 'E', h: [10, 19], c: 120, tags: ['art', 'quiet'], desc: '舊瓷、鼻煙壺、老畫片，每件都有來歷。' },
      { id: 'post', n: '東華門郵局', k: 'post', p: [300, 130], s: 'W', h: [8.5, 18], desc: '可以蓋風景郵戳。' },
      { id: 'mall', n: '東環商場', k: 'mall', zone: 'guomao', h: [10, 22], c: 120, tags: ['style'], desc: '國貿樓底下的大型商場。' },
      { id: 'tiananmen', n: '天安門', en: 'Tiananmen', k: 'landmark', zone: 'palace', lp: [0, 270], spots: [[0, 270]], look: 'tiananmen', tags: ['history', 'view'], desc: '紅牆黃瓦的城樓，門前是金水橋。' },
      { id: 'palace', n: '故宮', en: 'Forbidden City', k: 'garden', zone: 'palace', h: [8.5, 17], c: 60, look: 'palace', tags: ['history', 'walk', 'art'], desc: '從午門進去，沿著中軸線穿過三大殿、後三宮和御花園，從神武門出來。' },
      { id: 'moat', n: '角樓・筒子河', k: 'view', lp: [288, -438], spots: [[288, -438], [288, -400], [288, -360]], look: 'palace', tags: ['view', 'walk', 'history'], desc: '護城河東北角：角樓的三重簷倒映在水裡。' },
      { id: 'jingshan', n: '景山・萬春亭', short: '景山', k: 'view', zone: 'jingshan', h: [6.5, 21], look: 'palace', tags: ['view', 'walk'], desc: '城中心的小山，山頂的亭子正對著整座故宮。' },
      { id: 'beihai', n: '北海公園', k: 'park', zone: 'beihai', h: [6.5, 21], c: 10, look: 'beihai', tags: ['walk', 'quiet', 'view'], desc: '湖心的島上立著一座白塔。' },
      { id: 'houhai', n: '什剎海・銀錠橋', short: '銀錠橋', k: 'view', zone: 'shichahai', look: 'drum', tags: ['view', 'walk'], desc: '前海和後海之間的小石橋，岸邊一排柳樹。' },
      { id: 'drum', n: '鼓樓', k: 'deck', zone: 'belldrum', h: [9, 17], c: 20, look: 'jingshan', tags: ['view', 'history'], desc: '登上城台，往南正對中軸線。' },
      { id: 'belldrum', n: '鐘鼓樓廣場', k: 'landmark', zone: 'belldrum', look: 'drum', tags: ['history', 'walk'], desc: '鐘樓和鼓樓一北一南，中間的小廣場有人踢毽子。' },
      { id: 'nanluo', n: '南鑼鼓巷', k: 'street', lp: [430, -910], street: [[430, -1150], [430, -670]], tags: ['walk', 'shop', 'local'], desc: '一條直直的老巷子，兩邊各伸出八條胡同。' },
      { id: 'wangfujing', n: '王府井步行街', k: 'street', lp: [560, 190], street: [[560, 90], [560, 290]], tags: ['walk', 'shop'], desc: '百貨、老字號與霓虹招牌。' },
      { id: 'tsquare', n: '天安門廣場', k: 'landmark', zone: 'tsquare', look: 'tiananmen', tags: ['history', 'walk'], desc: '中軸線上最大的一塊空地，中間立著紀念碑。' },
      { id: 'nmuseum', n: '歷史博物館', k: 'museum', zone: 'tsquare', h: [9, 17], c: 0, tags: ['history', 'art'], desc: '廣場東側的柱廊後面是青銅、陶瓷與書畫。' },
      { id: 'ncpa', n: '湖心大劇院', k: 'gallery', zone: 'ncpa', h: [10, 18], c: 60, tags: ['art', 'quiet'], desc: '一顆浮在水面上的銀色蛋形劇院。' },
      { id: 'arrow', n: '正陽門箭樓', k: 'landmark', zone: 'arrow', look: 'arrow', tags: ['history'], desc: '前門大街北口的灰磚城樓，牆上一排排箭窗。' },
      { id: 'qianmen', n: '前門大街', k: 'street', lp: [0, 1200], street: [[0, 1030], [0, 1380]], tags: ['walk', 'shop', 'local'], desc: '牌樓後面一條筆直的步行街，兩邊都是老字號。' },
      { id: 'tiantan', n: '天壇', en: 'Temple of Heaven', k: 'garden', zone: 'tiantan', h: [8, 17.5], c: 34, look: 'tiantan', tags: ['history', 'walk', 'quiet'], desc: '柏樹林裡的祈年殿、皇穹宇和圜丘。' },
      { id: 'lama', n: '雍和宮', k: 'garden', zone: 'lama', h: [9, 16.5], c: 25, tags: ['history', 'quiet'], desc: '一進一進往北升高的黃瓦殿宇，院裡是銀杏。' },
      { id: 'station', n: '北京站', k: 'landmark', zone: 'station', look: 'station', tags: ['history'], desc: '兩座鐘樓夾著大廳的老車站，整點會報時。' },
      { id: 'deck', n: '國貿・雲端觀景台', short: '雲端觀景台', k: 'deck', zone: 'guomao', h: [9, 21.5], c: 180, look: 'palace', tags: ['view'], desc: '東三環邊最高那棟樓的頂層。' },
      { id: 'zun', n: '中國尊', k: 'landmark', zone: 'zun', look: 'zun', tags: ['view'], desc: '腰身收進去、像一只酒器的摩天樓。' },
      { id: 'cctv', n: '央視總部大樓', k: 'landmark', zone: 'cctv', look: 'cctv', tags: ['view', 'art'], desc: '兩座斜塔在半空中接起來的一個大環。' },
      { id: 'ritan', n: '日壇公園', k: 'park', zone: 'ritan', h: [6, 21], tags: ['walk', 'quiet'], desc: '使館區旁邊的一塊綠地。' },
      { id: 'm_xidan', n: '西單站', k: 'metro', lp: [-900, 300] }, { id: 'm_tamw', n: '天安門西站', k: 'metro', lp: [-300, 300] }, { id: 'm_tame', n: '天安門東站', k: 'metro', lp: [300, 300] },
      { id: 'm_wfj', n: '王府井站', k: 'metro', lp: [560, 300] }, { id: 'm_jgm', n: '建國門站', k: 'metro', lp: [1100, 300] }, { id: 'm_guomao', n: '國貿站', k: 'metro', lp: [1400, 300] },
      { id: 'm_drum', n: '鼓樓大街站', k: 'metro', lp: [0, -1160] }, { id: 'm_shicha', n: '什剎海站', k: 'metro', lp: [0, -780] }, { id: 'm_nanluo', n: '南鑼鼓巷站', k: 'metro', lp: [430, -660] },
      { id: 'm_qianmen', n: '前門站', k: 'metro', lp: [0, 900] }, { id: 'm_zsk', n: '珠市口站', k: 'metro', lp: [0, 1250] }, { id: 'm_station', n: '北京站站', k: 'metro', lp: [960, 540] }, { id: 'm_lama', n: '雍和宮站', k: 'metro', lp: [700, -1160] }
    ]
  };

  /* ── 廣州 ──────────────────────────────────────────────────────────────
     珠江由西往東橫過城中間（z 240…360）。北岸由西到東：沙面與西關（騎樓老街、上下九、陳家祠、荔灣湖）、越秀（北京路、花市、中山紀念堂、越秀山鎮海樓、石室教堂、
     江邊的海關大鐘樓）、東山（洋樓）、珠江新城（花城廣場、東西雙塔）；南岸是海珠，廣州塔正對花城廣場。六座橋過江，另有輪渡與珠江夜遊。
     老城的街廓用「qilou」這種騎樓街廓。樹四季常綠（evergreen）。店名一律虛構，地標是依輪廓做的簡化模型 */
  var GZX = [-1500, -700, -420, -140, 420, 980, 1390, 1700], gzProm = [];
  for (var gi = 0; gi + 1 < GZX.length; gi++) {
    var gx0 = GZX[gi] + (gi ? 14 : 0), gx1 = GZX[gi + 1] - (gi + 2 < GZX.length ? 14 : 0);
    gzProm.push({ id: 'npromG' + gi, type: 'riverside', rect: [gx0, 210, gx1, 240], free: true, side: 'S', piers: gi === 3 ? [{ id: 'pierW', at: [-10, 240] }, { id: 'cruise', at: [200, 240] }] : null });
    gzProm.push({ id: 'spromG' + gi, type: 'riverside', rect: [gx0, 360, gx1, 390], free: true, side: 'N', piers: gi === 3 ? [{ id: 'pierE', at: [-10, 360] }] : null });
  }
  var guangzhou = {
    id: 'guangzhou', name: '廣州', neon: [{ axis: 'x', at: -140, from: -460, to: 60, big: 1 }, { axis: 'z', at: -70, from: -1220, to: -700, minTop: 7 }], flora: [null, 'banyan', 'banyan', 'palm'], en: 'GUANGZHOU', country: '中國', lat: 23.13, lng: 113.26, tz: 8,
    admin: [
      ['荔灣區', '西關騎樓與老字號', 100, ['上下九步行街', '陳家祠', '沙面', '荔灣湖公園']],
      ['越秀區', '老城中軸與山上的樓', 110, ['北京路步行街', '西湖路花市', '中山紀念堂', '越秀公園', '鎮海樓', '石室聖心大教堂', '海關大鐘樓', '沿江路']],
      ['天河區', '新中軸線與高塔', 110, ['花城廣場', '西塔', '東塔']],
      ['海珠區', '江南岸與廣州塔', 90, ['廣州塔', '濱江東路']],
      ['白雲區', '白雲山與機場', 60, []], ['黃埔區', '古港與科學城', 50, []], ['番禺區', '嶺南園林與大學城', 60, []], ['花都區', '花卉與山水', 35, []], ['南沙區', '濕地與海港', 40, []], ['從化區', '溫泉與荔枝', 30, []], ['增城區', '荔枝與綠道', 30, []]
    ],
    note: '這一版是壓縮還原的珠江兩岸：西關、越秀老城、東山、珠江新城和江南岸的廣州塔。二沙島、白雲山、長隆、黃埔古港都沒有建；可以走進去的室內也還沒做。',
    meet: '黃昏在江邊會合',
    currency: '¥', seed: 20261205, hScale: 0.72, evergreen: true, fallbackDistrict: 'yuexiu',
    bounds: { x0: -1500, x1: 1700, z0: -1300, z1: 1300 }, outer: 2500,
    warp: { rot: 0.05, a1: 26, l1: 900, p1: 0.4, a2: 10, l2: 380, m2: 940, p2: 1.1, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 26, st: 15, lane: 8.5, ped: 15 },
    water: [[-9999, 240, 9999, 360]], riverPath: [[-1700, 300], [-600, 300], [600, 300], [1700, 300]],
    regions: [
      { id: 'north',
        xs: [L(-1500, 'st'), L(-1360, 'lane'), L(-1220, 'st', '荔灣路'), L(-1090, 'lane'), L(-960, 'st', '康王路'), L(-830, 'lane'), L(-700, 'ave', '人民路'), L(-560, 'lane'), L(-420, 'st', '解放路'), L(-280, 'lane', '教育路'),
          L(-140, 'st', '北京路'), L(0, 'lane'), L(140, 'st', '德政路'), L(280, 'lane'), L(420, 'ave', '東濠涌路'), L(560, 'lane'), L(700, 'st', '農林路'), L(840, 'lane'), L(980, 'ave', '廣州大道'), L(1110, 'st', '華夏路'),
          L(1250, 'st', '冼村路'), L(1390, 'ave', '獵德大道'), L(1540, 'st'), L(1700, 'st')],
        zs: [L(-1300, 'st'), L(-1160, 'lane'), L(-1020, 'ave', '環市路'), L(-880, 'lane'), L(-740, 'st', '東風路'), L(-600, 'lane'), L(-460, 'ave', '中山路'), L(-330, 'lane'), L(-200, 'st', '惠福路'), L(-70, 'lane', '大南路'),
          L(60, 'st', '一德路'), L(130, 'lane'), L(196, 'st', '沿江路')] },
      { id: 'south',
        xs: [L(-1500, 'st'), L(-1220, 'lane'), L(-960, 'st'), L(-700, 'ave', '洪德路'), L(-560, 'lane'), L(-420, 'st', '同福路'), L(-280, 'lane'), L(-140, 'st', '江南大道'), L(0, 'lane'), L(140, 'st'), L(280, 'lane'), L(420, 'ave', '東曉路'),
          L(560, 'lane'), L(700, 'st'), L(840, 'lane'), L(980, 'ave', '廣州大道南'), L(1110, 'st'), L(1250, 'st'), L(1390, 'ave'), L(1540, 'st'), L(1700, 'st')],
        zs: [L(404, 'st', '濱江路'), L(520, 'lane'), L(640, 'st'), L(760, 'lane'), L(900, 'ave', '新港路'), L(1040, 'lane'), L(1180, 'st'), L(1300, 'st')] }
    ],
    over: [
      { axis: 'z', at: -70, from: -1220, to: -700, cls: 'ped', name: '上下九步行街' },
      { axis: 'x', at: -140, from: -460, to: 60, cls: 'ped', name: '北京路步行街' },
      { axis: 'z', at: 130, from: -1500, to: -1220, cls: 'ped', name: '沙面大街' }
    ],
    commercial: [{ axis: 'z', at: -70, from: -1220, to: -700 }, { axis: 'x', at: -140, from: -460, to: 60 }, { axis: 'z', at: 60, from: -960, to: -140 }, { axis: 'x', at: -700, from: -330, to: 60 }, { axis: 'z', at: -460, from: -700, to: 420 }, { axis: 'x', at: 980, from: -460, to: -200 }, { axis: 'x', at: -140, from: 404, to: 900 }],
    leafy: [{ axis: 'z', at: 196, from: -1500, to: 1700 }, { axis: 'z', at: 404, from: -1500, to: 1700 }, { axis: 'z', at: 130, from: -1500, to: -1220 }, { axis: 'x', at: -1360, from: 60, to: 196 }, { axis: 'x', at: 700, from: -460, to: 60 }, { axis: 'z', at: -200, from: 420, to: 840 }, { axis: 'x', at: 1110, from: -460, to: 196 }, { axis: 'x', at: 1250, from: -460, to: 196 }],
    links: [
      { a: [-700, 196], b: [-700, 404], type: 'bridge', name: '人民橋', lit: true }, { a: [-420, 196], b: [-420, 404], type: 'bridge', name: '解放大橋', lit: true }, { a: [-140, 196], b: [-140, 404], type: 'bridge', name: '海珠橋', lm: 'waibaidu', lit: true },
      { a: [420, 196], b: [420, 404], type: 'bridge', name: '海印橋', lm: 'cable', lit: true }, { a: [980, 196], b: [980, 404], type: 'bridge', name: '廣州大橋', lit: true }, { a: [1390, 196], b: [1390, 404], type: 'bridge', name: '獵德大橋', lm: 'cable', lit: true }   // lit＝橋上一排燈；cable＝斜張橋的橋塔與拉索
    ],
    ferry: { a: 'pierW', b: 'pierE', period: 14, dock: 3, fare: 2 },   // 過江輪渡：北岸天字碼頭 ↔ 南岸（pierW／pierE 是沿用上海的代號，這裡其實是北、南）
    plan: { views: ['yanjiang', 'cantonview', 'yanjiang', 'huacheng', 'cantonview'], rainViews: ['cafe_river', 'cafe_shamian'], firstView: 'yanjiang', nightCruise: ['cruise', 'yanjiang', 'beijinglu'], night: ['beijinglu', 'shangxiajiu', 'tongsui'],
      lunch: 'noodle', dinner: 'snack', chime: 'customs', skyline: 'canton', cruiseLook: 'canton', cruiseShot: '遊船上看廣州塔' },
    climate: { temp: { winter: [11, 20], spring: [18, 26], summer: [26, 34], autumn: [20, 29] },
      wx: { winter: [['clear', 40], ['partly', 28], ['cloudy', 18], ['overcast', 8], ['drizzle', 6]], spring: [['clear', 18], ['partly', 22], ['cloudy', 20], ['overcast', 10], ['drizzle', 14], ['rain', 12], ['fog', 4]],
        summer: [['clear', 22], ['partly', 26], ['cloudy', 12], ['drizzle', 8], ['rain', 16], ['storm', 16]], autumn: [['clear', 44], ['partly', 28], ['cloudy', 14], ['overcast', 4], ['drizzle', 6], ['rain', 4]] } },
    home: { look: [100, 0, 100], pos: [-1300, 1900, 2700], fov: 30 },
    cruisePath: [[400, 300], [900, 300], [1320, 300]],
    metro: [
      { id: 'L1', name: '1 號線', color: '#D9B36A', stops: ['m_chenci', 'm_gongyuan', 'm_tiyu'] },
      { id: 'L2', name: '2 號線', color: '#8FA9CF', stops: ['m_yuexiu', 'm_gongyuan', 'm_haizhu', 'm_jnx'] },
      { id: 'L3', name: '3 號線', color: '#D99A7A', stops: ['m_tiyu', 'm_zjxc', 'm_canton'] }
    ],
    zones: [
      { id: 'liwan', type: 'park', rect: [-1500, -460, -1220, -200], pond: 2, dense: 1.2 },
      { id: 'chenci', type: 'lm', lm: 'chenci', rect: [-1220, -600, -1090, -460] },
      { id: 'yuexiu', type: 'park', rect: [-560, -1300, -280, -1020], pond: 1, dense: 1.4 },
      { id: 'zhenhai', type: 'lm', lm: 'zhenhai', rect: [-280, -1300, -140, -1160] },
      { id: 'memorial', type: 'lm', lm: 'memorial', rect: [-560, -1020, -420, -880] },
      { id: 'huashi', type: 'huashi', rect: [-280, -330, -140, -200] },
      { id: 'cathedral', type: 'lm', lm: 'cathedral', rect: [-560, 60, -420, 130] },
      { id: 'customs', type: 'lm', lm: 'gzcustoms', rect: [-830, 130, -700, 196] },
      { id: 'huacheng', type: 'park', rect: [1110, -460, 1250, 60], pond: 1 },
      { id: 'ifc', type: 'lm', lm: 'ifc', rect: [980, -200, 1110, -70] },
      { id: 'ctf', type: 'lm', lm: 'ctf', rect: [1250, -200, 1390, -70] },
      { id: 'canton', type: 'lm', lm: 'canton', rect: [1110, 404, 1250, 640] }
    ].concat(gzProm),
    districts: {
      xiguan: { name: '西關', typo: [['qilou', 0.5], ['yongqing', 0.32], ['rows', 0.18]], floors: [3, 5], tower: [10, 14] },
      liwanN: { name: '荔灣', typo: [['rows', 0.5], ['slabs', 0.3], ['mid', 0.2]], floors: [4, 7], tower: [12, 18] },
      yuexiu: { name: '越秀老城', typo: [['qilou', 0.4], ['perim', 0.3], ['mid', 0.3]], floors: [4, 7], tower: [14, 22] },
      yuexiuN: { name: '越秀', typo: [['slabs', 0.4], ['mid', 0.4], ['perim', 0.2]], floors: [5, 8], tower: [16, 24] },
      shamian: { name: '沙面', typo: [['villas', 1]], floors: [2, 3], tower: [10, 12] },
      dongshan: { name: '東山', typo: [['villas', 0.55], ['mid', 0.25], ['perim', 0.2]], floors: [3, 5], tower: [12, 18] },
      tianhe: { name: '天河', typo: [['tower', 0.4], ['mid', 0.3], ['slabs', 0.3]], floors: [6, 10], tower: [22, 40] },
      cbd: { name: '珠江新城', typo: [['tower', 1]], floors: [5, 8], tower: [36, 64], big: true },
      haizhu: { name: '海珠', typo: [['slabs', 0.45], ['rows', 0.25], ['mid', 0.3]], floors: [5, 8], tower: [16, 26] },
      pazhou: { name: '琶洲', typo: [['tower', 0.5], ['slabs', 0.3], ['mid', 0.2]], floors: [6, 10], tower: [24, 44] }
    },
    district: function (x, z) {
      if (z > 300) return x > 700 ? 'pazhou' : 'haizhu';
      if (x < -1220 && z > 60) return 'shamian';
      if (x < -560) return z < -600 ? 'liwanN' : 'xiguan';
      if (x < 420) return z < -600 ? 'yuexiuN' : 'yuexiu';
      if (x < 840) return 'dongshan';
      return z < -500 ? 'tianhe' : 'cbd';
    },
    pois: [
      { id: 'inn', n: '西關・騎樓民宿', short: '騎樓民宿', k: 'stay', p: [-960, -130], s: 'W', desc: '騎樓二樓的老房子，滿洲窗把陽光染成一格一格的顏色。' },
      { id: 'zaocha', n: '得閒茶樓', k: 'breakfast', p: [-900, -70], s: 'S', h: [6, 14], c: 58, seats: 40, tags: ['local', 'salty', 'tea'], desc: '一盅兩件的早茶：蝦餃、燒賣、鳳爪，推車在桌子之間轉。' },
      { id: 'changfen', n: '街坊腸粉', k: 'breakfast', p: [-420, -130], s: 'W', h: [6, 13], c: 14, seats: 12, tags: ['light', 'local', 'cheap'], desc: '現蒸的布拉腸，淋一勺甜豉油。' },
      { id: 'shaola', n: '明記燒臘', k: 'restaurant', p: [-140, -30], s: 'E', h: [10.5, 21.5], c: 46, seats: 30, tags: ['local', 'rich', 'salty'], desc: '櫥窗裡掛著燒鵝和叉燒，斬料上碟。' },
      { id: 'baozai', n: '瓦煲煲仔飯', k: 'restaurant', p: [-1000, -70], s: 'N', h: [11, 22], c: 38, seats: 24, tags: ['local', 'salty', 'cheap'], desc: '一個一個瓦煲在爐頭上，鍋巴焦香。' },
      { id: 'riverside', n: '江畔酒家', k: 'restaurant', p: [200, 196], s: 'S', h: [11, 22], c: 128, seats: 60, tags: ['local', 'rich', 'view'], desc: '臨江的老酒家：白切雞、清蒸魚、老火湯。' },
      { id: 'noodle', n: '竹昇雲吞麵', k: 'noodle', p: [-700, -130], s: 'W', h: [9, 22], c: 24, seats: 16, tags: ['salty', 'local', 'cheap'], desc: '竹竿壓出來的麵，雲吞裡一整隻蝦。' },
      { id: 'cafe_river', n: '碼頭邊咖啡', k: 'cafe', p: [60, 196], s: 'S', h: [8.5, 22], c: 46, seats: 20, tags: ['coffee', 'view'], desc: '落地窗外是天字碼頭和來來去去的渡輪。' },
      { id: 'cafe_shamian', n: '榕蔭咖啡', k: 'cafe', p: [-1360, 100], s: 'W', h: [9, 21.5], c: 44, seats: 16, tags: ['coffee', 'quiet', 'view'], desc: '沙面老洋樓的一樓，門口一棵大榕樹。' },
      { id: 'cafe_dongshan', n: '洋樓咖啡', k: 'cafe', p: [560, -130], s: 'E', h: [10, 22], c: 42, seats: 14, tags: ['coffee', 'cat', 'quiet'], desc: '東山紅磚小洋樓的院子，店貓叫陳皮。' },
      { id: 'cafe_cbd', n: '塔下咖啡', k: 'cafe', p: [980, -130], s: 'E', h: [7.5, 21], c: 50, seats: 24, tags: ['coffee', 'sweet'], desc: '珠江新城寫字樓底下，早上排滿上班的人。' },
      { id: 'tongsui', n: '西關糖水舖', k: 'dessert', p: [-830, -130], s: 'E', h: [10, 23.5], c: 20, seats: 16, tags: ['sweet', 'local', 'cold'], desc: '雙皮奶、薑撞奶、芝麻糊，開到很晚。' },
      { id: 'tea', n: '陶陶茶居', k: 'tea', p: [-140, -400], s: 'W', h: [8, 21], c: 52, seats: 28, tags: ['tea', 'quiet', 'local'], desc: '老式茶居，一壺鐵觀音可以坐一下午。' },
      { id: 'snack', n: '上下九小食街', k: 'snack', p: [-1150, -70], s: 'S', street: [[-1200, -70], [-720, -70]], h: [16.5, 24], c: 34, seats: 60, tags: ['salty', 'sweet', 'local', 'cheap'], desc: '騎樓底下一檔接一檔：牛雜、缽仔糕、艇仔粥、魚蛋。' },
      { id: 'bistro', n: '江邊小館', k: 'bistro', p: [-280, 160], s: 'E', h: [11.5, 23.5], c: 118, seats: 28, tags: ['western', 'rich', 'wine'], desc: '開在老倉庫裡的小餐館。' },
      { id: 'conv1', n: '日月便利・西關店', short: '日月便利', k: 'conv', p: [-960, 0], s: 'E', c: 15, desc: '24 小時。' },
      { id: 'conv2', n: '日月便利・北京路店', short: '日月便利', k: 'conv', p: [-140, -260], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'conv3', n: '日月便利・珠江新城店', short: '日月便利', k: 'conv', p: [1250, 100], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'conv4', n: '日月便利・江南店', short: '日月便利', k: 'conv', p: [-140, 460], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'book', n: '騎樓書店', k: 'book', p: [-140, -130], s: 'W', h: [10, 22], c: 60, tags: ['quiet', 'art'], desc: '北京路上的舊書店，二樓賣嶺南畫冊。' },
      { id: 'record', n: '東濠唱片', k: 'record', p: [420, -30], s: 'W', h: [11, 21], c: 90, tags: ['music', 'art'], desc: '粵語老歌的黑膠特別多。' },
      { id: 'fashion', n: '北京路選物', k: 'fashion', p: [-140, 20], s: 'W', h: [10.5, 22], c: 210, tags: ['style'], desc: '步行街上的選物店。' },
      { id: 'stationery', n: '紙筆墨', k: 'stationery', p: [700, -130], s: 'E', h: [10.5, 21], c: 55, tags: ['art', 'cute'], desc: '手帳、信紙和印章。' },
      { id: 'scent', n: '沙面香事', k: 'scent', p: [-1360, 160], s: 'E', h: [11, 21], c: 160, tags: ['style', 'quiet'], desc: '白蘭花與陳皮調的香。' },
      { id: 'toy', n: '西關玩具舖', k: 'toy', p: [-1090, -130], s: 'E', h: [10, 21.5], c: 70, tags: ['cute'], desc: '鐵皮青蛙、公仔紙和扭蛋。' },
      { id: 'flower', n: '花地花舖', k: 'flower', p: [-280, -130], s: 'E', h: [8.5, 20], c: 48, tags: ['cute', 'quiet'], desc: '一年四季都有花，門口擺著年桔。' },
      { id: 'souvenir', n: '嶺南手信', k: 'souvenir', p: [-760, -70], s: 'N', h: [9, 22], c: 45, tags: ['local'], desc: '雞仔餅、杏仁餅、廣繡小件。' },
      { id: 'antique', n: '西關舊物', k: 'antique', p: [-1090, -400], s: 'W', h: [10, 19], c: 120, tags: ['art', 'quiet'], desc: '滿洲窗、酸枝椅、老月份牌。' },
      { id: 'post', n: '一德路郵局', k: 'post', p: [-420, 0], s: 'E', h: [8.5, 18], desc: '可以蓋風景郵戳。' },
      { id: 'shangxiajiu', n: '上下九步行街', k: 'street', lp: [-960, -70], street: [[-1210, -70], [-710, -70]], tags: ['walk', 'shop', 'local'], desc: '一整條連著的騎樓，下雨也不用撐傘。' },
      { id: 'beijinglu', n: '北京路步行街', k: 'street', lp: [-140, -200], street: [[-140, -450], [-140, 50]], tags: ['walk', 'shop'], desc: '千年沒挪過位置的老街，晚上招牌全亮。' },
      { id: 'shamian', n: '沙面', k: 'street', lp: [-1360, 130], street: [[-1490, 130], [-1230, 130]], tags: ['walk', 'quiet', 'history'], desc: '榕樹底下的歐式老洋樓。' },
      { id: 'huashi', n: '西湖路花市', k: 'landmark', zone: 'huashi', tags: ['walk', 'local', 'cute'], desc: '一排排花檔：桃花、年桔、劍蘭、菊花。' },
      { id: 'chenci', n: '陳家祠', k: 'garden', zone: 'chenci', h: [9, 17.5], c: 10, tags: ['history', 'art'], desc: '屋脊上滿是彩色灰塑的大祠堂。' },
      { id: 'liwan', n: '荔灣湖公園', k: 'park', zone: 'liwan', h: [6, 22], tags: ['walk', 'quiet'], desc: '西關人散步的湖。' },
      { id: 'yuexiu', n: '越秀公園', k: 'park', zone: 'yuexiu', h: [6, 22], tags: ['walk', 'quiet'], desc: '老城北邊的一座山。' },
      { id: 'zhenhai', n: '鎮海樓', k: 'museum', zone: 'zhenhai', h: [9, 17.5], c: 10, tags: ['history', 'view'], desc: '越秀山上的五層紅樓。' },
      { id: 'memorial', n: '中山紀念堂', k: 'landmark', zone: 'memorial', look: 'memorial', tags: ['history'], desc: '藍琉璃瓦的八角大堂。' },
      { id: 'cathedral', n: '石室聖心大教堂', short: '石室教堂', k: 'landmark', zone: 'cathedral', look: 'cathedral', tags: ['history', 'art'], desc: '整座用花崗石砌的雙尖塔教堂。' },
      { id: 'customs', n: '海關大鐘樓', k: 'landmark', zone: 'customs', look: 'customs', tags: ['history'], desc: '江邊的老海關，樓頂的大鐘整點報時。' },
      { id: 'yanjiang', n: '沿江路', k: 'view', lp: [60, 232], spots: [[-70, 232], [60, 232], [150, 232], [270, 232], [350, 232]], look: 'canton', tags: ['view', 'walk'], desc: '珠江北岸的步道，晚上兩岸的燈都映在水裡。' },
      { id: 'cantonview', n: '濱江東路', k: 'view', lp: [700, 368], spots: [[620, 368], [700, 368], [800, 368], [900, 368]], look: 'ifc', tags: ['view', 'walk'], desc: '江南岸的步道，對面是珠江新城的高樓。' },
      { id: 'huacheng', n: '花城廣場', k: 'park', zone: 'huacheng', h: [6, 23], look: 'canton', tags: ['walk', 'view'], desc: '新中軸線上的長條公園，南邊正對廣州塔。' },
      { id: 'ifc', n: '西塔', k: 'landmark', zone: 'ifc', look: 'ifc', tags: ['view'], desc: '圓角、微微鼓起來的玻璃塔。' },
      { id: 'ctf', n: '東塔', k: 'landmark', zone: 'ctf', look: 'ctf', tags: ['view'], desc: '一節一節往上收的白色高樓。' },
      { id: 'canton', n: '廣州塔', en: 'Canton Tower', k: 'deck', zone: 'canton', h: [9.5, 22.5], c: 150, look: 'ifc', tags: ['view'], desc: '收腰的高塔，大家叫它小蠻腰。' },
      { id: 'cruise', n: '天字碼頭・珠江夜遊', short: '珠江夜遊', k: 'cruise', lp: [200, 236], h: [18.5, 22], c: 98, tags: ['view'], desc: '入夜後往東開到廣州塔再折回來的遊船。' },
      { id: 'pierW', n: '天字碼頭', k: 'pier', lp: [-10, 237], desc: '過江輪渡，一趟兩塊錢。' },
      { id: 'pierE', n: '江南碼頭', k: 'pier', lp: [-10, 363], desc: '過江輪渡。' },
      { id: 'm_chenci', n: '陳家祠站', k: 'metro', lp: [-1220, -460] }, { id: 'm_gongyuan', n: '公園前站', k: 'metro', lp: [-140, -460] }, { id: 'm_tiyu', n: '體育西路站', k: 'metro', lp: [980, -460] },
      { id: 'm_yuexiu', n: '紀念堂站', k: 'metro', lp: [-420, -1020] }, { id: 'm_haizhu', n: '海珠廣場站', k: 'metro', lp: [-140, 60] }, { id: 'm_jnx', n: '江南西站', k: 'metro', lp: [-140, 640] },
      { id: 'm_zjxc', n: '珠江新城站', k: 'metro', lp: [980, -70] }, { id: 'm_canton', n: '廣州塔站', k: 'metro', lp: [1110, 640] }
    ]
  };

  /* ── 深圳 ──────────────────────────────────────────────────────────────
     東西向的一長條城市，南邊是海（z 640 以南）。由西到東：海上世界、後海的春筍與人才公園、南山科技園（campus 街廓）、華僑城、
     福田中軸線（蓮花山、市民中心、市民廣場、平安金融中心、會展中心）、華強北、羅湖的地王與京基、東門老街；沿海一整條深圳灣公園。
     沒有輪渡與夜遊船，也沒有整點報時的鐘。樹四季常綠。店名一律虛構，地標是依輪廓做的簡化模型 */
  var shenzhen = {
    id: 'shenzhen', name: '深圳', neon: [{ axis: 'x', at: 600, from: -460, to: -200, big: 1 }, { axis: 'x', at: 1300, from: -460, to: -200, minTop: 7 }], flora: [null, 'banyan', 'palm', 'palm'], en: 'SHENZHEN', country: '中國', lat: 22.54, lng: 114.06, tz: 8,
    admin: [
      ['南山區', '科技園與海灣', 110, ['深圳灣公園', '人才公園', '春筍', '濱海雙塔', '海上世界']],
      ['福田區', '中軸線與 CBD', 110, ['蓮花山', '市民中心', '市民廣場', '平安金融中心', '會展中心', '華強北']],
      ['羅湖區', '老商圈與口岸', 90, ['地王大廈', '京基 100', '東門老街', '荔枝公園']],
      ['寶安區', '機場與前海', 70, []], ['龍崗區', '大運與客家圍屋', 60, []], ['龍華區', '北站與觀瀾', 50, []], ['鹽田區', '海港與梅沙', 40, []], ['坪山區', '山與新城', 30, []], ['光明區', '科學城與農場', 30, []], ['大鵬新區', '半島與古城', 35, []]
    ],
    note: '這一版是壓縮還原的深南大道一線：南山、福田、羅湖，加上南邊沿海的公園。世界之窗、歡樂港灣、梅沙、大鵬都沒有建；可以走進去的室內也還沒做。',
    meet: '黃昏在海邊會合',
    currency: '¥', seed: 20261206, hScale: 0.72, evergreen: true, fallbackDistrict: 'futian',
    bounds: { x0: -1500, x1: 1700, z0: -1300, z1: 640 }, outer: 2500,
    warp: { rot: 0.03, a1: 18, l1: 980, p1: 0.8, a2: 8, l2: 420, m2: 940, p2: 0.3, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 28, st: 15, lane: 8.5, ped: 15 },
    water: [[-9999, 640, 9999, 9999]], riverPath: [[-1700, 760], [0, 820], [1700, 760]],
    regions: [
      { id: 'city',
        xs: [L(-1500, 'st'), L(-1360, 'lane'), L(-1220, 'st', '後海大道'), L(-1080, 'lane'), L(-940, 'ave', '科苑大道'), L(-800, 'lane'), L(-660, 'st', '沙河西路'), L(-520, 'lane'), L(-380, 'ave', '僑城東路'), L(-240, 'st', '新洲路'),
          L(-100, 'st', '益田路'), L(40, 'st', '中心四路'), L(180, 'st', '中心五路'), L(320, 'ave', '彩田路'), L(460, 'lane'), L(600, 'st', '華強北路'), L(740, 'lane'), L(880, 'ave', '上步路'), L(1020, 'lane'), L(1160, 'st', '紅嶺路'),
          L(1300, 'lane', '東門中路'), L(1440, 'ave', '人民南路'), L(1570, 'st'), L(1700, 'st')],
        zs: [L(-1300, 'st'), L(-1160, 'lane'), L(-1020, 'ave', '北環大道'), L(-880, 'lane'), L(-740, 'st', '蓮花路'), L(-600, 'lane'), L(-460, 'ave', '紅荔路'), L(-330, 'lane'), L(-200, 'ave', '深南大道'), L(-70, 'lane'),
          L(60, 'st', '福華路'), L(190, 'lane'), L(320, 'ave', '濱河大道'), L(450, 'lane'), L(560, 'st', '濱海大道')] }
    ],
    over: [
      { axis: 'x', at: 600, from: -460, to: -200, cls: 'ped', name: '華強北步行街' },
      { axis: 'x', at: 1300, from: -460, to: -200, cls: 'ped', name: '東門老街' }
    ],
    commercial: [{ axis: 'x', at: 600, from: -460, to: -200 }, { axis: 'x', at: 1300, from: -460, to: -200 }, { axis: 'z', at: -200, from: 320, to: 1440 }, { axis: 'z', at: -330, from: 1160, to: 1570 }, { axis: 'x', at: -940, from: -200, to: 190 }, { axis: 'z', at: 450, from: -1360, to: -940 }],
    leafy: [{ axis: 'z', at: -200, from: -1500, to: 1700 }, { axis: 'z', at: 560, from: -1500, to: 1700 }, { axis: 'x', at: -940, from: -740, to: 560 }, { axis: 'x', at: 40, from: -200, to: 320 }, { axis: 'x', at: 180, from: -200, to: 320 }, { axis: 'z', at: -460, from: -380, to: 880 }],
    links: [],
    plan: { views: ['baypark', 'lianhua', 'talent', 'baypark'], rainViews: ['cafe_bay', 'cafe_book'], firstView: 'baypark', night: ['huaqiangbei', 'dongmen', 'tongsui'], lunch: 'noodle', dinner: 'snack', skyline: 'pingan' },
    climate: { temp: { winter: [13, 21], spring: [19, 27], summer: [26, 33], autumn: [21, 29] },
      wx: { winter: [['clear', 44], ['partly', 28], ['cloudy', 16], ['overcast', 6], ['drizzle', 6]], spring: [['clear', 20], ['partly', 24], ['cloudy', 20], ['overcast', 8], ['drizzle', 12], ['rain', 12], ['fog', 4]],
        summer: [['clear', 22], ['partly', 26], ['cloudy', 12], ['drizzle', 8], ['rain', 16], ['storm', 16]], autumn: [['clear', 46], ['partly', 28], ['cloudy', 14], ['overcast', 4], ['drizzle', 5], ['rain', 3]] } },
    home: { look: [0, 0, -200], pos: [-900, 1900, 2500], fov: 30 },
    metro: [
      { id: 'L1', name: '1 號線', color: '#8FBF9A', stops: ['m_luohu', 'm_laojie', 'm_huaqiang', 'm_huizhan', 'm_chegong', 'm_keji'] },
      { id: 'L2', name: '2 號線', color: '#D9A07A', stops: ['m_seaworld', 'm_houhai', 'm_keyuan', 'm_futian', 'm_hqn'] },
      { id: 'L4', name: '4 號線', color: '#D98A8A', stops: ['m_lianhua', 'm_civic', 'm_huizhan'] }
    ],
    zones: [
      { id: 'lianhua', type: 'lianhua', rect: [-100, -740, 320, -460] },
      { id: 'civic', type: 'civic', rect: [-100, -460, 320, -200] },
      { id: 'shimin', type: 'park', rect: [40, -200, 180, 60], pond: 1 },
      { id: 'pingan', type: 'lm', lm: 'pingan', rect: [180, -70, 320, 60] },
      { id: 'expo', type: 'lm', lm: 'expo', rect: [40, 60, 180, 190] },
      { id: 'tencent', type: 'lm', lm: 'tencent', rect: [-1220, -200, -1080, -70] },
      { id: 'chunsun', type: 'lm', lm: 'chunsun', rect: [-1220, 190, -1080, 320] },
      { id: 'talent', type: 'park', rect: [-1220, 320, -940, 560], pond: 2, dense: 0.9 },
      { id: 'mingwah', type: 'lm', lm: 'mingwah', rect: [-1500, 320, -1360, 450] },
      { id: 'lizhi', type: 'park', rect: [880, -460, 1020, -200], pond: 1, dense: 1.3 },
      { id: 'kk100', type: 'lm', lm: 'kk100', rect: [1020, -200, 1160, -70] },
      { id: 'diwang', type: 'lm', lm: 'diwang', rect: [1160, -200, 1300, -70] },
      { id: 'baypark', type: 'baypark', rect: [-1500, 574, 1700, 640], free: true, side: 'S' }
    ],
    districts: {
      techpark: { name: '南山科技園', typo: [['campus', 0.8], ['tower', 0.2]], floors: [6, 14], tower: [20, 34] },
      techN: { name: '西麗', typo: [['campus', 0.5], ['slabs', 0.5]], floors: [5, 10], tower: [16, 24] },
      houhai: { name: '後海', typo: [['tower', 1]], floors: [5, 8], tower: [30, 56], big: true },
      oct: { name: '華僑城', typo: [['slabs', 0.4], ['villas', 0.3], ['mid', 0.3]], floors: [4, 8], tower: [16, 24] },
      futiancbd: { name: '福田中心區', typo: [['tower', 1]], floors: [5, 8], tower: [30, 54], big: true },
      futian: { name: '福田', typo: [['slabs', 0.45], ['mid', 0.3], ['perim', 0.25]], floors: [6, 10], tower: [18, 28] },
      huaqiang: { name: '華強北', typo: [['perim', 0.4], ['mid', 0.3], ['tower', 0.3]], floors: [6, 10], tower: [18, 30] },
      luohu: { name: '羅湖', typo: [['tower', 0.4], ['perim', 0.3], ['mid', 0.3]], floors: [6, 10], tower: [22, 40] },
      dongmen: { name: '東門', typo: [['qilou', 0.6], ['rows', 0.4]], floors: [3, 5], tower: [10, 14] },
      village: { name: '城中村', typo: [['handshake', 0.7], ['rows', 0.15], ['slabs', 0.15]], floors: [6, 9], tower: [14, 20] }
    },
    district: function (x, z) {
      if (z < -740) return x < -660 ? 'techN' : 'village';
      if (x < -660) return z < -200 ? 'techpark' : 'houhai';
      if (x < -380) return 'oct';
      if (x < 460) return (z > -460 && z < 320) ? 'futiancbd' : 'futian';
      if (x < 880) return 'huaqiang';
      if (x > 1160 && x < 1570 && z > -460 && z < -200) return 'dongmen';
      return 'luohu';
    },
    pois: [
      { id: 'inn', n: '海邊・白牆旅舍', short: '白牆旅舍', k: 'stay', p: [-870, 450], s: 'S', desc: '離海走路十分鐘的小旅舍，頂樓有個能看見海灣的露台。' },
      { id: 'changfen', n: '潮汕腸粉舖', k: 'breakfast', p: [-520, 100], s: 'W', h: [6, 13], c: 14, seats: 12, tags: ['light', 'local', 'cheap'], desc: '薄得透光的腸粉，淋花生醬。' },
      { id: 'zaocha', n: '日日早茶', k: 'breakfast', p: [600, -100], s: 'W', h: [6.5, 14], c: 52, seats: 36, tags: ['local', 'salty', 'tea'], desc: '華強北邊上的茶樓，早上坐滿看報紙的人。' },
      { id: 'hotpot', n: '潮汕牛肉火鍋', k: 'restaurant', p: [-660, -100], s: 'W', h: [11, 23], c: 98, seats: 40, tags: ['local', 'rich', 'salty'], desc: '現切的牛肉一盤一盤上，清湯裡涮幾秒就好。' },
      { id: 'coconut', n: '椰子雞小館', k: 'restaurant', p: [-240, 100], s: 'E', h: [11, 22], c: 88, seats: 36, tags: ['local', 'light'], desc: '椰子水煮的雞湯，沾沙薑醬油。' },
      { id: 'seafood', n: '蛇口海鮮酒家', k: 'restaurant', p: [-1360, 500], s: 'W', h: [11, 22.5], c: 138, seats: 60, tags: ['local', 'rich', 'view'], desc: '門口一排水箱，挑好了秤斤現做。' },
      { id: 'noodle', n: '街角粉麵檔', k: 'noodle', p: [460, -100], s: 'E', h: [7, 23], c: 22, seats: 16, tags: ['salty', 'local', 'cheap'], desc: '湯粉、撈麵、豬腳飯，上班的人十分鐘吃完。' },
      { id: 'cafe_bay', n: '海灣咖啡', k: 'cafe', p: [-940, 500], s: 'W', h: [8.5, 22], c: 48, seats: 22, tags: ['coffee', 'view'], desc: '窗外是人才公園的湖，再過去就是海。' },
      { id: 'cafe_book', n: '書城咖啡', k: 'cafe', p: [-100, -400], s: 'E', h: [9, 22], c: 44, seats: 20, tags: ['coffee', 'quiet', 'view'], desc: '對面就是市民中心那片大屋頂。' },
      { id: 'cafe_tech', n: '園區咖啡', k: 'cafe', p: [-940, -400], s: 'W', h: [7.5, 21], c: 46, seats: 24, tags: ['coffee', 'sweet'], desc: '科技園裡的咖啡館，筆電比杯子多。' },
      { id: 'cafe_luohu', n: '老街咖啡', k: 'cafe', p: [1300, -100], s: 'W', h: [9, 22], c: 42, seats: 14, tags: ['coffee', 'cat', 'quiet'], desc: '開在老樓二樓，店貓叫奶茶。' },
      { id: 'tongsui', n: '東門糖水舖', k: 'dessert', p: [1300, -300], s: 'W', h: [10, 23.5], c: 20, seats: 16, tags: ['sweet', 'local', 'cold'], desc: '楊枝甘露、雙皮奶、清補涼。' },
      { id: 'tea', n: '工夫茶館', k: 'tea', p: [1440, -400], s: 'E', h: [9, 22], c: 56, seats: 24, tags: ['tea', 'quiet', 'local'], desc: '小杯小壺的潮汕工夫茶。' },
      { id: 'snack', n: '東門小吃街', k: 'snack', p: [1300, -380], s: 'W', street: [[1300, -450], [1300, -210]], h: [16.5, 24], c: 36, seats: 60, tags: ['salty', 'spicy', 'local', 'cheap'], desc: '一條街的攤子：腸粉、牛雜、烤生蠔、糖葫蘆。' },
      { id: 'bistro', n: '碼頭小酒館', k: 'bistro', p: [-1360, 380], s: 'W', h: [11.5, 24], c: 128, seats: 30, tags: ['western', 'rich', 'wine', 'view'], desc: '對著那艘白色大船的露天座位。' },
      { id: 'conv1', n: '日月便利・僑城店', short: '日月便利', k: 'conv', p: [-660, 100], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'conv2', n: '日月便利・福田店', short: '日月便利', k: 'conv', p: [320, 100], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'conv3', n: '日月便利・東門店', short: '日月便利', k: 'conv', p: [1160, -300], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'conv4', n: '日月便利・海灣店', short: '日月便利', k: 'conv', p: [-800, 100], s: 'W', c: 15, desc: '24 小時。' },
      { id: 'book', n: '二十四小時書吧', k: 'book', p: [-100, -260], s: 'E', h: [0, 24], c: 60, tags: ['quiet', 'art'], desc: '不打烊的書店，半夜也有人坐在台階上看書。' },
      { id: 'record', n: '上步唱片', k: 'record', p: [740, -300], s: 'E', h: [11, 21], c: 90, tags: ['music', 'art'], desc: '可以戴耳機試聽。' },
      { id: 'fashion', n: '華強選物', k: 'fashion', p: [600, -260], s: 'W', h: [10.5, 22], c: 210, tags: ['style'], desc: '步行街上的選物店。' },
      { id: 'stationery', n: '手帳實驗室', k: 'stationery', p: [-520, -100], s: 'E', h: [10.5, 21], c: 55, tags: ['art', 'cute'], desc: '一整面牆的筆和紙膠帶。' },
      { id: 'scent', n: '海風香氛', k: 'scent', p: [-1360, 250], s: 'W', h: [11, 21], c: 160, tags: ['style', 'quiet'], desc: '海鹽和白花調的香。' },
      { id: 'toy', n: '創客模型店', k: 'toy', p: [460, -300], s: 'W', h: [10, 21.5], c: 80, tags: ['cute'], desc: '可以自己焊的小機器人和積木。' },
      { id: 'flower', n: '轉角花店', k: 'flower', p: [-380, 100], s: 'W', h: [9, 20.5], c: 48, tags: ['cute', 'quiet'], desc: '三角梅和簕杜鵑開得滿門口都是。' },
      { id: 'souvenir', n: '東門手信', k: 'souvenir', p: [1440, -300], s: 'E', h: [9, 22], c: 45, tags: ['local'], desc: '明信片、冰箱貼和一包一包的老婆餅。' },
      { id: 'antique', n: '電子舊貨行', k: 'antique', p: [740, -400], s: 'E', h: [10, 20], c: 110, tags: ['art', 'quiet'], desc: '老相機、隨身聽、按鍵手機，還都能開機。' },
      { id: 'post', n: '福田郵局', k: 'post', p: [-240, -100], s: 'W', h: [8.5, 18], desc: '可以蓋風景郵戳。' },
      { id: 'huaqiangbei', n: '華強北步行街', k: 'street', lp: [600, -330], street: [[600, -450], [600, -210]], tags: ['walk', 'shop'], desc: '電子零件和手機殼的海洋，晚上招牌全亮。' },
      { id: 'dongmen', n: '東門老街', k: 'street', lp: [1300, -330], street: [[1300, -450], [1300, -210]], tags: ['walk', 'shop', 'local'], desc: '這座城市最老的一條商業街。' },
      { id: 'baypark', n: '深圳灣公園', k: 'view', lp: [-300, 630], spots: [[-720, 630], [-500, 630], [-300, 630], [-100, 630], [120, 630]], look: 'chunsun', tags: ['view', 'walk'], desc: '沿著海的步道和自行車道，傍晚整片天是橘色的。' },
      { id: 'lianhua', n: '蓮花山', k: 'view', zone: 'lianhua', h: [6, 22], look: 'pingan', tags: ['view', 'walk'], desc: '山頂的平台往南看，中軸線上的高樓排成一排。' },
      { id: 'talent', n: '人才公園', k: 'park', zone: 'talent', h: [6, 23], look: 'chunsun', tags: ['walk', 'view', 'quiet'], desc: '一圈湖，湖對面是那支「春筍」。' },
      { id: 'civic', n: '市民中心', k: 'landmark', zone: 'civic', look: 'civic', tags: ['view', 'art'], desc: '一片像翅膀的大屋頂，底下一紅一黃兩座塔。' },
      { id: 'shimin', n: '市民廣場', k: 'park', zone: 'shimin', h: [6, 23], tags: ['walk'], desc: '中軸線上的綠地。' },
      { id: 'pingan', n: '平安金融中心・雲端觀光層', short: '雲端觀光層', k: 'deck', zone: 'pingan', h: [9, 22], c: 180, look: 'civic', tags: ['view'], desc: '全城最高的樓。' },
      { id: 'expo', n: '會展中心', k: 'gallery', zone: 'expo', h: [9, 18], c: 40, tags: ['art'], desc: '拱頂的大展館，常常有設計展。' },
      { id: 'chunsun', n: '春筍', k: 'landmark', zone: 'chunsun', look: 'chunsun', tags: ['view'], desc: '像一支筍的圓塔。' },
      { id: 'tencent', n: '濱海雙塔', k: 'landmark', zone: 'tencent', look: 'tencent', tags: ['view'], desc: '一高一矮兩棟樓，中間三道空中連廊。' },
      { id: 'seaworld', n: '海上世界', k: 'landmark', zone: 'mingwah', look: 'seaworld', tags: ['walk', 'view'], desc: '一艘開上岸的白色郵輪，四周是餐館和噴泉。' },
      { id: 'lizhi', n: '荔枝公園', k: 'park', zone: 'lizhi', h: [6, 22], tags: ['walk', 'quiet'], desc: '老城區的一個湖。' },
      { id: 'kk100', n: '京基 100', k: 'landmark', zone: 'kk100', look: 'kk100', tags: ['view'], desc: '頂端收成圓弧的薄樓。' },
      { id: 'diwang', n: '地王大廈', k: 'landmark', zone: 'diwang', look: 'diwang', tags: ['view', 'history'], desc: '綠色玻璃、一對桅杆，九十年代的第一高樓。' },
      { id: 'm_luohu', n: '國貿站', k: 'metro', lp: [1440, -70] }, { id: 'm_laojie', n: '老街站', k: 'metro', lp: [1300, -200] }, { id: 'm_huaqiang', n: '華強路站', k: 'metro', lp: [600, -200] }, { id: 'm_huizhan', n: '會展中心站', k: 'metro', lp: [180, 60] },
      { id: 'm_chegong', n: '車公廟站', k: 'metro', lp: [-380, -200] }, { id: 'm_keji', n: '深大站', k: 'metro', lp: [-940, -200] }, { id: 'm_seaworld', n: '海上世界站', k: 'metro', lp: [-1360, 450] }, { id: 'm_houhai', n: '後海站', k: 'metro', lp: [-1080, 190] },
      { id: 'm_keyuan', n: '科苑站', k: 'metro', lp: [-940, -70] }, { id: 'm_futian', n: '福田站', k: 'metro', lp: [-100, 60] }, { id: 'm_hqn', n: '華強北站', k: 'metro', lp: [600, -460] }, { id: 'm_lianhua', n: '蓮花北站', k: 'metro', lp: [180, -740] }, { id: 'm_civic', n: '市民中心站', k: 'metro', lp: [180, -200] }
    ]
  };

  /* ── 新城市共用的小工具 ── */
  /* 把一串店擺到街邊：每家只要給 near（大概在哪）。這裡找離它最近、還空著的一段街邊：落點在格線上那一段的中點，店面朝街，背後那一格要是普通街區（不是景區、不是水） */
  function shops(def, list) {
    var xs = [], zs = [], slots = [], used = {}, i, j;
    def.regions.forEach(function (rg) { rg.xs.forEach(function (l) { if (xs.indexOf(l.v) < 0) xs.push(l.v); }); rg.zs.forEach(function (l) { if (zs.indexOf(l.v) < 0) zs.push(l.v); }); });
    xs.sort(function (a, b) { return a - b; }); zs.sort(function (a, b) { return a - b; });
    function free(x0, z0, x1, z1) { var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if ((def.zones || []).some(function (z) { var q = z.rect; return !z.free && cx > q[0] && cx < q[2] && cz > q[1] && cz < q[3]; })) return false; return !(def.water || []).some(function (q) { return cx > q[0] && cx < q[2] && cz > q[1] && cz < q[3]; }); }
    for (i = 0; i < xs.length; i++) for (j = 0; j + 1 < zs.length; j++) { var mz = (zs[j] + zs[j + 1]) / 2; if (i + 1 < xs.length && i > 0 && free(xs[i], zs[j], xs[i + 1], zs[j + 1])) slots.push({ p: [xs[i], mz], s: 'W' }); if (i > 0 && i + 1 < xs.length && free(xs[i - 1], zs[j], xs[i], zs[j + 1])) slots.push({ p: [xs[i], mz], s: 'E' }); }
    for (j = 0; j < zs.length; j++) for (i = 0; i + 1 < xs.length; i++) { var mx = (xs[i] + xs[i + 1]) / 2; if (j > 0 && j + 1 < zs.length && free(xs[i], zs[j], xs[i + 1], zs[j + 1])) slots.push({ p: [mx, zs[j]], s: 'N' }); if (j > 0 && j + 1 < zs.length && free(xs[i], zs[j - 1], xs[i + 1], zs[j])) slots.push({ p: [mx, zs[j]], s: 'S' }); }
    return list.map(function (sp) {
      var best = -1, bd = 1e18; slots.forEach(function (q, k) { if (used[q.p[0] + ',' + q.p[1]]) return; var d = Math.pow(q.p[0] - sp.near[0], 2) + Math.pow(q.p[1] - sp.near[1], 2); if (d < bd) { bd = d; best = k; } });
      var q = slots[best], o = {}; used[q.p[0] + ',' + q.p[1]] = 1; for (var k2 in sp) if (k2 !== 'near') o[k2] = sp[k2]; o.p = q.p; o.s = q.s; return o;
    });
  }
  /* 一圈步道（繞著湖走）：回傳 n 段首尾相接的線段 */
  function ring(cx, cz, rx, rz, n, rot) { var out = [], k, c = Math.cos(rot || 0), s = Math.sin(rot || 0); function P(a) { var x = Math.cos(a) * rx, z = Math.sin(a) * rz; return [R1(cx + x * c - z * s), R1(cz + x * s + z * c)]; } for (k = 0; k < n; k++) { var A = P(k / n * Math.PI * 2), B = P((k + 1) / n * Math.PI * 2); out.push([A[0], A[1], B[0], B[1]]); } return out; }
  function R1(v) { return Math.round(v * 10) / 10; }
  var WX_JIANGNAN = { winter: [['clear', 30], ['partly', 26], ['cloudy', 20], ['overcast', 10], ['drizzle', 8], ['rain', 4], ['snow', 2]], spring: [['clear', 24], ['partly', 26], ['cloudy', 18], ['overcast', 8], ['drizzle', 14], ['rain', 10]],
    summer: [['clear', 26], ['partly', 24], ['cloudy', 12], ['drizzle', 10], ['rain', 14], ['storm', 14]], autumn: [['clear', 42], ['partly', 28], ['cloudy', 16], ['overcast', 4], ['drizzle', 6], ['rain', 4]] };

  /* 水巷（一條水道，兩邊是臨水的老房子，幾座小石橋）：ax＝水道的走向（'z' 南北、'x' 東西）；nb＝幾座橋 */
  function canalZone(id, rect, ax, nb, o) {
    o = o || {}; var NS = ax === 'z', u0 = (NS ? rect[1] : rect[0]) + 16, u1 = (NS ? rect[3] : rect[2]) - 16, v0 = (NS ? rect[0] : rect[1]) + 14, v1 = (NS ? rect[2] : rect[3]) - 14, vc = (v0 + v1) / 2, hw = o.hw || 5, qy = hw + 6.5, hf = hw + 12, items = [], paths = [], k, us = [u0 + 2];
    function Q(a0, b0, a1, b1) { return NS ? [b0, a0, b1, a1] : [a0, b0, a1, b1]; }
    function Pt(u, v) { return NS ? [u === null ? 0 : v, u] : [u, v]; }
    function seg(ua, va, ub, vb) { var A = Pt(ua, va), B = Pt(ub, vb); return [A[0], A[1], B[0], B[1]]; }
    items.push({ t: 'water', q: Q(u0 - 8, vc - hw, u1 + 8, vc + hw), ax: NS ? 'z' : 'x' });
    for (k = 0; k < nb; k++) us.push(Math.round(u0 + (u1 - u0) * (k + 0.5) / nb)); us.push(u1 - 2);
    for (k = 0; k + 1 < us.length; k++) {
      var a = us[k] + (k ? 6 : 0), b = us[k + 1] - (k + 2 < us.length ? 6 : 0);
      items.push({ t: 'houses', q: Q(a, v0, b, vc - hf), typ: 'jiangnan', d: o.d, sides: NS ? { E: true } : { S: true } }, { t: 'houses', q: Q(a, vc + hf, b, v1), typ: 'jiangnan', d: o.d, sides: NS ? { W: true } : { N: true } });
      paths.push(seg(us[k], vc - qy, us[k + 1], vc - qy), seg(us[k], vc + qy, us[k + 1], vc + qy));
      var um = (a + b) / 2; items.push({ t: 'boat', at: Pt(um + 9, vc + (k % 2 ? 1.2 : -1.2)), ax: NS ? 'z' : 'x', big: k % 3 === 1, c: k % 2 ? [86, 72, 60] : [60, 60, 62] });
      items.push({ t: 'row', a: Pt(a + 6, vc - hw - 1.6), b: Pt(b - 6, vc - hw - 1.6), kind: k % 2 ? 'willow' : 'peach', gap: 17, h: 6, r: 2 }, { t: 'row', a: Pt(a + 12, vc + hw + 1.6), b: Pt(b - 8, vc + hw + 1.6), lamp: 1, gap: 26 });
    }
    for (k = 1; k + 1 < us.length; k++) { items.push({ t: 'bridge', at: Pt(us[k], vc), len: hw * 2 + 13, w: k === ((nb + 1) >> 1) ? 5 : 3.2, ax: NS ? 'x' : 'z', arc: k === ((nb + 1) >> 1) ? 2.2 : 1.3 }); paths.push(seg(us[k], vc - qy, us[k], vc + qy)); }
    paths.push(seg(us[0], vc - qy, us[0], vc + qy), seg(us[us.length - 1], vc - qy, us[us.length - 1], vc + qy));
    var mid = us[(us.length >> 1)], E0 = Pt(us[0], vc - qy), E1 = Pt(us[us.length - 1], vc - qy), gates = NS ? [['N', E0[0], E0[0], E0[1]], ['S', E1[0], E1[0], E1[1]]] : [['W', E0[1], E0[0], E0[1]], ['E', E1[1], E1[0], E1[1]]];
    return { id: id, type: 'scene', rect: rect, scene: { ground: 'walk', items: items.concat(o.extra || []), paths: paths, pw: 0, hub: Pt(mid, vc - qy), pos: Pt(mid, vc), top: 5, spots: [Pt(mid, vc - qy), Pt(mid, vc + qy), Pt(us[1], vc - qy), Pt(us[us.length - 2], vc + qy)], gates: gates } };
  }
  /* 古典園林：白牆圍一圈、南邊開門；中間一池水，池裡一座小島和曲橋；北邊主廳、西邊長廊、幾座亭子、假山、竹子。o.extra＝這座園子自己多出來的東西 */
  function gardenZone(id, rect, o) {
    o = o || {}; var x0 = rect[0] + 16, z0 = rect[1] + 16, x1 = rect[2] - 16, z1 = rect[3] - 16, W = x1 - x0, H = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wc = o.wall || 'white', px = W * 0.37, pz = H * 0.3, big = W > 150;
    var it = [
      { t: 'wall', q: [x0, z0, x1, z0], h: 3.2, c: wc, cap: 'black' }, { t: 'wall', q: [x0, z0, x0, z1], h: 3.2, c: wc, cap: 'black' }, { t: 'wall', q: [x1, z0, x1, z1], h: 3.2, c: wc, cap: 'black' }, { t: 'wall', q: [x0, z1, cx - 5, z1], h: 3.2, c: wc, cap: 'black' }, { t: 'wall', q: [cx + 5, z1, x1, z1], h: 3.2, c: wc, cap: 'black' },
      { t: 'hall', q: [cx - 8, z1 - 8, cx + 8, z1 - 2], o: { h: 3.6, gab: true, c: wc, rc: 'black', open: true, noMap: true, noPlq: true, bay: 3.6 } },
      { t: 'lake', e: [cx, cz - H * 0.03, W * 0.27, H * 0.19, o.rot == null ? 0.22 : o.rot], willow: false }, { t: 'lake', e: [cx + W * 0.14, cz + H * 0.07, W * 0.16, H * 0.11, -0.5], willow: false }, { t: 'lake', e: [cx - W * 0.17, cz - H * 0.1, W * 0.12, H * 0.1, 0.9], willow: false },
      { t: 'isle', at: [cx - W * 0.07, cz - H * 0.03], r: Math.min(9, W * 0.07), pav: 6, pr: 2.6, trees: 0 },
      { t: 'strip', pts: [[cx - W * 0.07, cz + H * 0.17], [cx - W * 0.07 + 4, cz + H * 0.12], [cx - W * 0.07 - 3, cz + H * 0.07], [cx - W * 0.07, cz + H * 0.03]], w: 2, c: 'stone', y: 0.34, step: 3 },
      { t: 'hall', q: [cx - W * 0.13, cz - pz - 13, cx + W * 0.13, cz - pz - 3], o: { h: 4.6, c: wc, rc: 'black', porch: 's', pd: 2.2, base: [1.2, 0.5], bay: 3.8, noPlq: !big } },
      { t: 'hall', q: [x0 + 3, cz - pz + 4, x0 + 7, cz + pz - 4], o: { h: 3, gab: true, c: wc, rc: 'black', open: true, noMap: true, noPlq: true, bay: 3.4 } },
      { t: 'pav', at: [cx + W * 0.33, cz - H * 0.15], r: 2.8, n: 6 }, { t: 'pav', at: [cx - W * 0.2, cz + H * 0.23], r: 2.6, n: 4 }, { t: 'pav', at: [cx + W * 0.42, cz + H * 0.4], r: 2.4, n: 4 },
      { t: 'hall', q: [cx - W * 0.4, z0 + 8, cx - W * 0.17, z0 + 12], o: { h: 3, gab: true, c: wc, rc: 'black', open: true, noMap: true, noPlq: true, bay: 3.4 } }, { t: 'hall', q: [cx + W * 0.17, z1 - 16, cx + W * 0.36, z1 - 9], o: { h: 3.6, gab: true, c: wc, rc: 'black', noPlq: true } },
      { t: 'rock', at: [cx - W * 0.43, cz + H * 0.08], r: 2.4, h: 3.4 }, { t: 'rock', at: [cx + W * 0.06, cz + H * 0.4], r: 2, h: 2.8 }, { t: 'row', a: [x0 + 14, z1 - 5], b: [cx - 14, z1 - 5], kind: 'peach', gap: 7, h: 5, r: 1.8 },
      { t: 'rock', at: [cx + W * 0.3, cz - H * 0.4], r: big ? 5 : 3.2, h: big ? 6.5 : 4.5, n: 4, map: true }, { t: 'rock', at: [cx - W * 0.3, cz - H * 0.22], r: 2.6, h: 3.6 }, { t: 'rock', at: [cx + W * 0.18, cz + H * 0.24], r: 2.2, h: 3 },
      { t: 'row', a: [x1 - 4, z0 + 6], b: [x1 - 4, z1 - 6], kind: 'bamboo', gap: 4.5, h: 6, r: 1.5 }, { t: 'row', a: [x0 + 12, z0 + 4], b: [x1 - 10, z0 + 4], kind: 'bamboo', gap: 5, h: 6.5, r: 1.6 },
      { t: 'lotus', at: [cx + W * 0.12, cz + H * 0.03], r: W * 0.05 }, { t: 'tree', at: [cx - W * 0.33, cz + H * 0.36], kind: 'maple', h: 6.5 }, { t: 'tree', at: [cx + W * 0.33, cz + H * 0.38], kind: 'ginkgo', h: 8 }, { t: 'tree', at: [cx + W * 0.42, cz - H * 0.18], kind: 'peach', h: 5.5, r: 2 }
    ].concat(o.extra || []);
    var A = [cx - px, cz + pz], B = [cx + px, cz + pz], C = [cx + px, cz - pz], D = [cx - px, cz - pz], S = [cx, cz + pz], N = [cx, cz - pz];
    var paths = [[cx, z1 - 10, S[0], S[1]], [A[0], A[1], S[0], S[1]], [S[0], S[1], B[0], B[1]], [B[0], B[1], C[0], C[1]], [C[0], C[1], N[0], N[1]], [N[0], N[1], D[0], D[1]], [D[0], D[1], A[0], A[1]]].concat(o.paths || []);
    return { id: id, type: 'scene', rect: rect, scene: { items: it, paths: paths, pw: 2.2, pc: 'stone', hub: S, pos: [cx, cz], top: 8, spots: [S, B, C, N, D, A].concat(o.spots || []), gates: [['S', cx, cx, z1 - 10]], trees: { n: Math.round(W * H / 190), kinds: [null, 'maple', 'bamboo', 'ginkgo', 'peach'], hmin: 5, hmax: 8 } } };
  }

  /* 一整圈城牆：牆是一條條窄長的景區（夾在內外兩條環城路中間）。gx／gz＝有城門的街（牆在這些街上留門洞、上面架過梁；其餘的街到牆就斷）。main＝正門所在的街，上面蓋大城樓 */
  function wallRing(X0, X1, Z0, Z1, T, gx, gz, o) {
    o = o || {}; var H = o.h || 12, hw = 7, out = [], WO = { c: 'grey', st: 'stone', cl: 'flood' }, LO = { c: 'grey', st: 'stone', noMap: true }, n = 0;
    function mg(v) { return v === 0 ? 17 : 12; }
    function tower(q, big) { return { t: 'hall', q: q, y: H, o: { h: big ? 7.5 : 5, dbl: !!big, c: 'red', rc: [86, 88, 92], noMap: true, noPlq: !big, bay: 4.4 } }; }
    function zone(rect, items, gate) { out.push({ id: 'wall' + (n++), type: 'scene', rect: rect, scene: { ground: 'walk', items: items, paths: [], pw: 0, hub: [gate[2], gate[3]], pos: [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2], top: H + 8, spots: [[gate[2], gate[3]]], gates: [gate] } }); }
    [[Z0 - T / 2, 'S', 1], [Z1 + T / 2, 'N', -1]].forEach(function (S) {
      var zc = S[0], bx = [X0 - T].concat(gx).concat([X1 + T]), i;
      for (i = 0; i + 1 < bx.length; i++) {
        var xa = bx[i], xb = bx[i + 1], first = i === 0, last = i + 2 === bx.length, wa = first ? X0 - T / 2 - hw : xa + mg(xa), wb = last ? X1 + T / 2 + hw : xb - mg(xb), it = [{ t: 'box', q: [wa, zc - hw, wb, zc + hw], y1: H, o: WO }], k;
        if (!first) { it.push({ t: 'box', q: [xa - mg(xa), zc - hw, xa + mg(xa), zc + hw], y0: 7, y1: H, o: LO, keep: false }); it.push(tower(xa === 0 ? [xa - 21, zc - 9, xa + 21, zc + 9] : [xa - 9, zc - 5, xa + 9, zc + 5], xa === 0)); if (xa === 0) it.push({ t: 'lmglow', at: [xa, zc], r: 16, y: H + 4, n: 8, size: 5, c: [255, 196, 120] }); }
        if (first) it.push(tower([wa, zc - hw, wa + 14, zc + hw], false)); if (last) it.push(tower([wb - 14, zc - hw, wb, zc + hw], false));
        for (k = wa + 20; k < wb - 10; k += 34) it.push({ t: 'glow', at: [k, zc + S[2] * (hw + 0.5)], y: H - 0.6, size: 3, c: [255, 190, 110] });
        var xm = (Math.max(wa, xa + 20) + Math.min(wb, xb - 20)) / 2; zone([xa, zc - T / 2, xb, zc + T / 2], it, [S[1], xm, xm, zc + S[2] * (T / 2 - 11)]);
      }
    });
    [[X0 - T / 2, 'E', 1], [X1 + T / 2, 'W', -1]].forEach(function (S) {
      var xc = S[0], bz = [Z0].concat(gz).concat([Z1]), i;
      for (i = 0; i + 1 < bz.length; i++) {
        var za = bz[i], zb = bz[i + 1], first = i === 0, last = i + 2 === bz.length, wa = first ? Z0 + 9 : za + mg(za), wb = last ? Z1 - 9 : zb - mg(zb), it = [{ t: 'box', q: [xc - hw, wa, xc + hw, wb], y1: H, o: WO }], k;
        if (first) it.push({ t: 'box', q: [xc - hw, Z0 - T / 2 + hw - 1, xc + hw, wa], y0: 6, y1: H, o: LO, keep: false }); else { it.push({ t: 'box', q: [xc - hw, za - mg(za), xc + hw, za + mg(za)], y0: 7, y1: H, o: LO, keep: false }); it.push(tower([xc - 9, za - 21, xc + 9, za + 21], true)); it.push({ t: 'lmglow', at: [xc, za], r: 16, y: H + 4, n: 8, size: 5, c: [255, 196, 120] }); }
        if (last) it.push({ t: 'box', q: [xc - hw, wb, xc + hw, Z1 + T / 2 - hw + 1], y0: 6, y1: H, o: LO, keep: false });
        for (k = wa + 20; k < wb - 10; k += 34) it.push({ t: 'glow', at: [xc + S[2] * (hw + 0.5), k], y: H - 0.6, size: 3, c: [255, 190, 110] });
        var zm = (wa + wb) / 2; zone([xc - T / 2, za, xc + T / 2, zb], it, [S[1], zm, xc + S[2] * (T / 2 - 11), zm]);
      }
    });
    return out;
  }
  var TANG = { c: [226, 220, 208], rc: [72, 74, 80] };

  /* ───────── 杭州：西湖一圈（蘇堤、白堤、三潭印月、雷峰塔、保俶塔）、靈隱、龍井茶山、西溪、運河邊的水鄉街、河坊街與吳山、錢江新城 ───────── */
  var hangzhou = {
    id: 'hangzhou', name: '杭州', neon: [{ axis: 'x', at: 40, from: -180, to: 100, big: 1 }, { axis: 'x', at: 180, from: -460, to: 240 }], en: 'HANGZHOU', country: '中國', lat: 30.27, lng: 120.15, tz: 8,
    admin: [['上城區', '湖濱、河坊街、錢江新城', 120, ['河坊街', '吳山', '錢江新城']], ['西湖區', '西湖、靈隱、龍井、西溪', 130, ['西湖', '蘇堤', '雷峰塔', '靈隱寺', '龍井村', '西溪濕地']], ['拱墅區', '運河與武林', 90, ['拱宸橋', '小河直街', '武林廣場']],
      ['濱江區', '錢塘江南岸', 60, []], ['蕭山區', '機場與湘湖', 60, []], ['餘杭區', '良渚與未來科技城', 60, []], ['臨平區', '塘棲古鎮', 40, []], ['錢塘區', '下沙', 40, []], ['富陽區', '富春江', 40, []], ['臨安區', '天目山', 40, []]],
    note: '這一版是壓縮還原：西湖在西邊，湖的東岸是城區，東南是錢江新城。湖心的島只能遠看，船還不能搭；千島湖、良渚、湘湖都沒有建。',
    meet: '黃昏在湖邊會合', currency: '¥', seed: 20261207, hScale: 0.72, fallbackDistrict: 'shangcheng',
    bounds: { x0: -1500, x1: 1700, z0: -1300, z1: 1180 }, outer: 2500,
    warp: { rot: -0.04, a1: 16, l1: 1040, p1: 0.4, a2: 7, l2: 430, m2: 900, p2: 1.1, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 26, st: 15, lane: 8.5, ped: 14 },
    water: [[-9999, 1180, 9999, 9999]], riverPath: [[-1700, 1320], [0, 1380], [1700, 1320]],
    regions: [{ id: 'city',
      xs: [L(-1500, 'st'), L(-1360, 'lane'), L(-1220, 'st', '靈隱路'), L(-1080, 'lane'), L(-940, 'st', '龍井路'), L(-800, 'st', '楊公堤'), L(-660, 'lane'), L(-520, 'lane'), L(-380, 'st', '保俶路'), L(-240, 'lane'), L(-100, 'ave', '南山路'), L(40, 'st', '湖濱路'), L(180, 'ave', '延安路'), L(320, 'st', '中山中路'),
        L(460, 'st', '建國路'), L(600, 'ave', '中河高架'), L(740, 'lane'), L(880, 'ave', '秋濤路'), L(1020, 'st', '富春路'), L(1160, 'lane'), L(1300, 'st', '民心路'), L(1440, 'ave', '錢江路'), L(1570, 'st'), L(1700, 'st')],
      zs: [L(-1300, 'st'), L(-1160, 'lane', '小河路'), L(-1020, 'ave', '大關路'), L(-880, 'lane'), L(-740, 'ave', '文一路'), L(-600, 'st', '體育場路'), L(-460, 'ave', '慶春路'), L(-320, 'st', '北山街'), L(-180, 'lane', '平海路'), L(-40, 'ave', '解放路'), L(100, 'lane'), L(240, 'st', '西湖大道'),
        L(380, 'st', '清波街'), L(520, 'st', '河坊街'), L(660, 'lane'), L(800, 'ave', '望江路'), L(940, 'lane'), L(1080, 'st', '之江路'), L(1180, 'st')] }],
    over: [{ axis: 'z', at: 520, from: 320, to: 600, cls: 'ped', name: '河坊街' }, { axis: 'x', at: 40, from: -180, to: 100, cls: 'ped', name: '湖濱步行街' }],
    commercial: [{ axis: 'z', at: 520, from: 320, to: 600 }, { axis: 'x', at: 40, from: -320, to: 240 }, { axis: 'x', at: 180, from: -460, to: 380 }, { axis: 'z', at: -40, from: -100, to: 600 }, { axis: 'x', at: 320, from: 380, to: 660 }, { axis: 'z', at: -1160, from: 320, to: 600 }],
    leafy: [{ axis: 'x', at: -100, from: -320, to: 520 }, { axis: 'z', at: -320, from: -800, to: 180 }, { axis: 'x', at: -800, from: -320, to: 520 }, { axis: 'z', at: 240, from: -100, to: 600 }, { axis: 'z', at: 1080, from: 600, to: 1700 }],
    links: [],
    plan: { views: ['hubin', 'westlake', 'baoshi', 'hubin', 'wushan'], rainViews: ['cafe_lake', 'tea'], firstView: 'hubin', night: ['hefang', 'hubinst', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'leifeng' },
    climate: { temp: { winter: [2, 10], spring: [11, 21], summer: [25, 34], autumn: [14, 23] }, wx: WX_JIANGNAN },
    home: { look: [-200, 0, 0], pos: [-1100, 1900, 2500], fov: 30 },
    metro: [{ id: 'L1', name: '1 號線', color: '#D98A8A', stops: ['m_wulin', 'm_fengqi', 'm_longxiang', 'm_dingan', 'm_chengzhan', 'm_jiangjin'] }, { id: 'L2', name: '2 號線', color: '#D9A07A', stops: ['m_gongchen', 'm_wulin', 'm_fengqi'] }, { id: 'L4', name: '4 號線', color: '#8FBF9A', stops: ['m_chengzhan', 'm_jiangjin', 'm_civic'] }],
    zones: [
      { id: 'westlake', type: 'scene', rect: [-800, -320, -100, 380], scene: {
        items: [
          { t: 'lake', e: [-450, 30, 318, 282, 0.28], boats: 22, gap: 0.055, lamps: 0.085 },
          { t: 'isle', at: [-176, -40], r: 6, pav: 6, pr: 3, trees: 0 }, { t: 'strip', pts: [[-150, -33], [-171, -39]], w: 2.2, c: 'stone', y: 0.34 },
          { t: 'causeway', pts: [[-584, -249.9], [-584, -113.7], [-584, 22.6], [-584, 158.8], [-584, 295.1]], w: 9, bridges: [[-584, -181.8, 18, 'z'], [-584, -45.5, 18, 'z'], [-584, 90.7, 18, 'z'], [-584, 227.0, 18, 'z']] },
          { t: 'causeway', pts: [[-197.9, -148.0], [-381.0, -205.9], [-584, -249.9]], w: 8, bridges: [[-237.9, -160.6, 26, 'x', 2.6]] },
          { t: 'isle', at: [-381.0, -217.9], r: 46, rz: 20, pav: 4, pr: 3, trees: 8, kind: 'peach' },
          { t: 'isle', at: [-440, 130], r: 52, pav: 8, pr: 4.2, tiers: 2, trees: 10 }, { t: 'disc', at: [-440, 130], r: 30, c: 'water' }, { t: 'isle', at: [-440, 130], r: 9, pav: 4, pr: 2.6, trees: 0 },
          { t: 'isle', at: [-360, -10], r: 22, pav: 4, pr: 3.4, tiers: 2, rc: 'teal', trees: 5 }, { t: 'isle', at: [-500, 20], r: 15, trees: 6 },
          { t: 'lathe', at: [-420, 200], prof: [[0.7, 0.2], [1.1, 1.1], [0.8, 1.8], [1.2, 2.2], [0.05, 3]], seg: 8, o: { c: 'stone' }, keep: false }, { t: 'lathe', at: [-460, 200], prof: [[0.7, 0.2], [1.1, 1.1], [0.8, 1.8], [1.2, 2.2], [0.05, 3]], seg: 8, o: { c: 'stone' }, keep: false }, { t: 'lathe', at: [-440, 222], prof: [[0.7, 0.2], [1.1, 1.1], [0.8, 1.8], [1.2, 2.2], [0.05, 3]], seg: 8, o: { c: 'stone' }, keep: false },
          { t: 'lotus', at: [-330, -190], r: 17 }, { t: 'lotus', at: [-660, -120], r: 20 }, { t: 'lotus', at: [-640, 200], r: 18 }, { t: 'lotus', at: [-230, 120], r: 12 },
          { t: 'hill', e: [-226, 346, 70, 26, 20], top: 10, trees: 90, kinds: [null, 'maple', 'pine'] }, { t: 'pagoda', at: [-226, 346], y: 'g', r: 7.2, n: 5, o: { c: [176, 108, 84], rc: [96, 100, 104], fh: 6.2, taper: 0.07 } },
          { t: 'pav', at: [-132, -296], r: 3.4, n: 4 }, { t: 'pav', at: [-770, 340], r: 3.6, n: 8, rc: 'teal' }, { t: 'pav', at: [-760, -290], r: 3.2, n: 4 }, { t: 'disc', at: [-720, -250], r: 22, rz: 16, c: 'water' },
          { t: 'boat', at: [-200, 20], ax: 'z', big: 1, c: [150, 96, 70] }, { t: 'boat', at: [-196, -40], ax: 'z' }, { t: 'boat', at: [-204, 80], ax: 'z' }
        ],
        paths: ring(-450, 30, 332, 296, 18, 0.28), pw: 3.4, hub: [-120.7, 39.6], pos: [-450, 30], top: 22,
        spots: [[-120.7, 39.6], [-197.9, -148.0], [-584, 22.6], [-381.0, -205.9], [-459.9, 327.7], [-584, -113.7], [-258.7, 283.4]],
        gates: [['E', 39.6, -120.7, 39.6], ['N', -426.4, -426.4, -266.3], ['S', -459.9, -459.9, 327.7], ['W', 20.4, -779.3, 20.4]],
        trees: { n: 300, kinds: ['willow', 'willow', null, 'peach', 'ginkgo', 'maple'] }, lamps: [[-119, -60], [-119, 120], [-150, -200], [-150, 250], [-330, -292], [-330, 352], [-600, -296], [-600, 356], [-776, -60], [-776, 120]] } },
      { id: 'baoshi', type: 'scene', rect: [-800, -600, -380, -320], scene: {
        items: [{ t: 'hill', e: [-590, -466, 200, 128, 52], top: 9, trees: 620, kinds: [null, null, 'pine', 'maple'], up: [[-590, -340], [-650, -384], [-548, -412], [-622, -440], [-590, -455]] },
          { t: 'pagoda', at: [-590, -468], y: 'g', r: 2.8, n: 7, o: { c: [170, 120, 96], rc: [120, 104, 92], fh: 3.6, taper: 0.085, st: 'brick', map: false } }, { t: 'rock', at: [-640, -470], r: 4, h: 5 }, { t: 'rock', at: [-545, -480], r: 3, h: 4 }],
        paths: [[-700, -340, -590, -340], [-590, -340, -480, -340]], hub: [-590, -340], pos: [-590, -466], top: 60, spots: [[-590, -455], [-590, -340], [-700, -340]], gates: [['S', -590, -590, -340]], trees: { n: 16 } } },
      { id: 'lingyin', type: 'scene', rect: [-1220, -320, -800, 100], scene: {
        items: [
          { t: 'hill', e: [-1010, -256, 204, 58, 84], trees: 420, kinds: [null, 'pine', 'ginkgo', 'bamboo'], step: 6 }, { t: 'hill', e: [-1154, -90, 56, 190, 104], trees: 420, kinds: [null, 'pine', 'bamboo'], step: 6 }, { t: 'hill', e: [-866, -200, 54, 100, 46], trees: 200, kinds: [null, 'pine', 'maple'] },
          { t: 'wall', q: [-1090, 44, -1024, 44], h: 3.4, c: 'yellow', cap: 'black' }, { t: 'wall', q: [-996, 44, -930, 44], h: 3.4, c: 'yellow', cap: 'black' }, { t: 'wall', q: [-1090, -196, -1090, 44], h: 3.4, c: 'yellow', cap: 'black' }, { t: 'wall', q: [-930, -196, -930, 44], h: 3.4, c: 'yellow', cap: 'black' },
          { t: 'hall', q: [-1024, 36, -996, 52], o: { h: 5.4, gab: true, c: 'yellow', rc: 'black', open: true, noMap: true, bay: 4.4 } },
          { t: 'hall', q: [-1038, -6, -982, 12], o: { h: 6.4, dbl: true, c: [150, 70, 58], rc: 'black', base: [2, 0.9], bay: 4.6 } },
          { t: 'hall', q: [-1046, -86, -974, -58], o: { h: 10.5, dbl: true, c: [150, 70, 58], rc: 'black', base: [3.5, 1.5], bay: 5, porch: 's', pd: 3 } },
          { t: 'hall', q: [-1034, -160, -986, -142], o: { h: 6.8, dbl: true, c: [150, 70, 58], rc: 'black', base: [2, 0.9], bay: 4.6 } },
          { t: 'hall', q: [-1080, -60, -1064, -20], o: { h: 4.2, gab: true, c: 'yellow', rc: 'black', noPlq: true } }, { t: 'hall', q: [-956, -60, -940, -20], o: { h: 4.2, gab: true, c: 'yellow', rc: 'black', noPlq: true } },
          { t: 'lathe', at: [-1010, -28], prof: [[1.2, 0.15], [0.9, 0.9], [1.5, 1.5], [1.3, 2.1], [0.4, 2.3], [1.6, 3.1], [0.05, 3.9]], seg: 8, o: { c: [120, 108, 86] } },
          { t: 'pagoda', at: [-1062, 20], r: 1.4, n: 5, o: { c: 'stone', rc: 'stone', fh: 1.5, lit: false, map: false, st: 'stone' } }, { t: 'pagoda', at: [-958, 20], r: 1.4, n: 5, o: { c: 'stone', rc: 'stone', fh: 1.5, lit: false, map: false, st: 'stone' } }
        ],
        paths: [[-1010, 84, -1010, 62], [-1010, 62, -1010, 24], [-1010, 24, -1054, 24], [-1054, 24, -1054, -34], [-1054, -34, -1010, -34], [-1054, -34, -1054, -112], [-1054, -112, -1010, -112], [-1010, 84, -900, 84], [-1010, 84, -1120, 84]],
        hub: [-1010, 84], pos: [-1010, -72], top: 18, spots: [[-1010, 24], [-1010, -34], [-1010, -112], [-900, 84]], gates: [['S', -1010, -1010, 84], ['E', 84, -900, 84]], trees: { n: 130, kinds: [null, 'pine', 'ginkgo', 'maple'] }, lamps: [[-1004, 70], [-950, 88], [-1070, 88]] } },
      { id: 'longjing', type: 'scene', rect: [-1220, 100, -800, 520], scene: {
        items: [
          { t: 'houses', q: [-1008, 262, -934, 318], typ: 'jiangnan' }, { t: 'houses', q: [-1016, 372, -972, 440], typ: 'jiangnan' },
          { t: 'hill', e: [-1112, 230, 94, 108, 44], tea: 1, trees: 40, kinds: [null, 'pine'] }, { t: 'hill', e: [-888, 432, 70, 70, 26], tea: 1, trees: 24 }, { t: 'hill', e: [-1132, 440, 72, 60, 30], tea: 1, trees: 20 }, { t: 'hill', e: [-1176, 300, 30, 190, 96], trees: 300, kinds: [null, 'pine', 'bamboo'], step: 6 },
          { t: 'pav', at: [-946, 352], r: 3.2, n: 4 }, { t: 'disc', at: [-900, 300], r: 16, rz: 11, c: 'water' }
        ],
        paths: [[-812, 344, -880, 344], [-880, 344, -930, 344], [-930, 344, -1024, 344], [-1024, 344, -1024, 462], [-1024, 462, -1024, 506]],
        hub: [-880, 344], pos: [-1024, 344], top: 20, spots: [[-930, 344], [-1024, 344], [-1024, 462]], gates: [['E', 344, -812, 344], ['S', -1024, -1024, 506]], trees: { n: 60, kinds: [null, 'bamboo', 'bamboo', 'ginkgo'] }, lamps: [[-860, 348], [-1020, 400]] } },
      { id: 'xixi', type: 'scene', rect: [-1500, -1160, -940, -740], scene: {
        items: [
          { t: 'lake', e: [-1320, -1030, 100, 58, 0.2], boats: 5, kinds: ['willow', null, 'maple'] }, { t: 'lake', e: [-1100, -846, 88, 52, -0.3], boats: 4, kinds: ['willow', null] }, { t: 'lake', e: [-1390, -830, 56, 44, 0.5], boats: 2, kinds: ['willow', 'maple'] },
          { t: 'strip', pts: [[-1232, -1000], [-1180, -975], [-1150, -905], [-1120, -880]], w: 9, c: 'water' }, { t: 'strip', pts: [[-1340, -862], [-1300, -905], [-1300, -975]], w: 8, c: 'water' },
          { t: 'bridge', at: [-1200, -940], len: 14, w: 3.4, ax: 'x', arc: 1.2 }, { t: 'bridge', at: [-1300, -940], len: 12, w: 3.4, ax: 'x', arc: 1 },
          { t: 'pav', at: [-1084, -962], r: 3.2, n: 4 }, { t: 'pav', at: [-1456, -958], r: 3.2, n: 8 }, { t: 'boat', at: [-1320, -1030], ax: 'x', big: 1 },
          { t: 'houses', q: [-1010, -1140, -956, -1068], typ: 'jiangnan' }
        ],
        paths: [[-952, -940, -1062, -940], [-1062, -940, -1193, -940], [-1193, -940, -1207, -940], [-1207, -940, -1294, -940], [-1294, -940, -1306, -940], [-1306, -940, -1440, -940], [-1062, -940, -1062, -1130], [-1440, -940, -1440, -760]],
        hub: [-1062, -940], pos: [-1200, -940], top: 4, spots: [[-1062, -940], [-1193, -940], [-1306, -940], [-1440, -940]], gates: [['E', -940, -952, -940], ['N', -1062, -1062, -1130], ['S', -1440, -1440, -760]], pw: 2.6, pc: 'wood',
        trees: { n: 240, kinds: ['willow', null, 'maple', 'bamboo'] }, lamps: [[-1000, -936], [-1250, -936], [-1380, -936]] } },
      { id: 'canal', type: 'scene', rect: [40, -1300, 320, -1020], scene: { ground: 'walk',
        items: [
          { t: 'water', q: [170, -1292, 190, -1028] },
          { t: 'houses', q: [58, -1288, 154, -1180], typ: 'jiangnan', sides: { E: true } }, { t: 'houses', q: [58, -1140, 154, -1032], typ: 'jiangnan', sides: { E: true } }, { t: 'houses', q: [206, -1288, 302, -1180], typ: 'jiangnan', sides: { W: true } }, { t: 'houses', q: [206, -1140, 302, -1032], typ: 'jiangnan', sides: { W: true } },
          { t: 'bridge', at: [180, -1160], len: 26, w: 5.4, ax: 'x', arc: 2.4 }, { t: 'bridge', at: [180, -1060], len: 22, w: 3.2, ax: 'x', arc: 1.4 }, { t: 'bridge', at: [180, -1262], len: 22, w: 3.2, ax: 'x', arc: 1.4 },
          { t: 'boat', at: [180, -1110], ax: 'z', big: 1, c: [86, 72, 60] }, { t: 'boat', at: [180, -1215], ax: 'z', c: [60, 60, 62] }, { t: 'boat', at: [176, -1090], ax: 'z', c: [60, 60, 62] },
          { t: 'row', a: [164, -1280], b: [164, -1184], lamp: 1, gap: 30 }, { t: 'row', a: [196, -1136], b: [196, -1040], lamp: 1, gap: 30 }, { t: 'row', a: [166.5, -1136], b: [166.5, -1076], kind: 'willow', gap: 20, h: 6.5, r: 2.2 }, { t: 'row', a: [193.5, -1282], b: [193.5, -1190], kind: 'willow', gap: 22, h: 6.5, r: 2.2 }
        ],
        paths: [[162, -1262, 162, -1160], [162, -1160, 162, -1060], [198, -1262, 198, -1160], [198, -1160, 198, -1060], [162, -1160, 198, -1160], [162, -1060, 198, -1060], [162, -1262, 198, -1262], [56, -1160, 162, -1160], [198, -1160, 304, -1160]],
        hub: [162, -1160], pos: [180, -1160], top: 5, spots: [[162, -1160], [198, -1160], [162, -1060], [198, -1262]], gates: [['W', -1160, 56, -1160], ['E', -1160, 304, -1160]], pw: 0 } },
      { id: 'wushan', type: 'scene', rect: [-100, 520, 320, 800], scene: {
        items: [{ t: 'hill', e: [110, 676, 196, 112, 44], top: 12, trees: 520, kinds: [null, null, 'pine', 'maple'], up: [[110, 540], [58, 584], [156, 612], [92, 642], [110, 662]], stairs: 1 },
          { t: 'pagoda', at: [110, 678], y: 'g', r: 7.5, n: 4, o: { c: 'red', rc: 'black', fh: 5.2, taper: 0.1 } }],
        paths: [[-40, 540, 110, 540], [110, 540, 260, 540]], hub: [110, 540], pos: [110, 676], top: 60, spots: [[110, 662], [110, 540], [-40, 540]], gates: [['N', 110, 110, 540]], trees: { n: 14 } } },
      { id: 'wulin', type: 'scene', rect: [-100, -600, 40, -460], scene: { ground: 'plaza',
        items: [{ t: 'lathe', at: [-30, -530], prof: [[15, 0.15], [15, 0.9], [14, 0.9], [14, 0.55], [0.05, 0.55]], seg: 22, o: { c: 'stone' } }, { t: 'disc', at: [-30, -530], r: 13.8, y: 0.6, c: 'water' },
          { t: 'lathe', at: [-30, -530], prof: [[1.4, 0.55], [1, 2.4], [2.6, 2.6], [0.05, 2.9]], seg: 10, o: { c: 'stone' }, keep: false },
          { t: 'row', a: [-86, -588], b: [-86, -472], kind: 'ginkgo', gap: 12 }, { t: 'row', a: [26, -588], b: [26, -472], kind: 'ginkgo', gap: 12 }, { t: 'row', a: [-70, -584], b: [10, -584], lamp: 1, gap: 40 }, { t: 'row', a: [-70, -476], b: [10, -476], lamp: 1, gap: 40 }],
        paths: [[-30, -592, -30, -552], [-30, -552, -56, -530], [-56, -530, -30, -508], [-30, -552, -4, -530], [-4, -530, -30, -508], [-30, -508, -30, -468], [-92, -530, -56, -530], [-4, -530, 32, -530]],
        hub: [-30, -508], pos: [-30, -530], top: 4, spots: [[-30, -508], [-56, -530], [-4, -530], [-30, -552]], gates: [['N', -30, -30, -592], ['S', -30, -30, -468], ['W', -530, -92, -530], ['E', -530, 32, -530]], pw: 0 } },
      { id: 'park_e', type: 'park', rect: [740, -180, 880, -40], pond: 1, dense: 1.2 },
      { id: 'civic', type: 'scene', rect: [1020, 800, 1440, 1080], scene: { ground: 'plaza',
        items: [
          { t: 'lathe', at: [1350, 980], prof: [[26, 0.15], [36, 10], [40, 24], [38, 38], [30, 52], [16, 62], [0.05, 66]], seg: 22, o: { st: 'curtain', cl: 'flood', c: [212, 176, 100], seed: 9, map: true } },
          { t: 'lathe', at: [1350, 980], prof: [[46, 0.15], [46, 3], [0.05, 3.2]], seg: 22, o: { c: 'cream' }, keep: false },
          { t: 'lathe', at: [1112, 980], prof: [[44, 0.15], [42, 10], [34, 22], [20, 30], [0.05, 33]], seg: 22, o: { st: 'curtain', cl: 'office', c: [196, 206, 214], seed: 5, map: true } },
          { t: 'frust', at: [1112, 980], a: [50, 5], b: [8, 2], y0: 0.15, y1: 46, o: { c: [214, 220, 224], st: 'curtain', cl: 'office' }, rot: 0.5 },
          { t: 'box', q: [1279, 869, 1301, 891], y1: 96, o: { st: 'curtain', cl: 'office', c: 'glass', seed: 1 } }, { t: 'box', q: [1249, 921, 1271, 943], y1: 96, o: { st: 'curtain', cl: 'office', c: 'glass', seed: 2 } }, { t: 'box', q: [1189, 921, 1211, 943], y1: 96, o: { st: 'curtain', cl: 'office', c: 'glass', seed: 3 } },
          { t: 'box', q: [1159, 869, 1181, 891], y1: 96, o: { st: 'curtain', cl: 'office', c: 'glass', seed: 4 } }, { t: 'box', q: [1189, 817, 1211, 839], y1: 96, o: { st: 'curtain', cl: 'office', c: 'glass', seed: 5 } }, { t: 'box', q: [1249, 817, 1271, 839], y1: 96, o: { st: 'curtain', cl: 'office', c: 'glass', seed: 6 } },
          { t: 'disc', at: [1230, 880], r: 20, c: 'water' }, { t: 'disc', at: [1230, 1030], r: 46, rz: 20, c: 'cream', pave: 1 },
          { t: 'row', a: [1060, 1064], b: [1400, 1064], kind: 'ginkgo', gap: 14 }, { t: 'row', a: [1060, 1058], b: [1400, 1058], lamp: 1, gap: 34 }, { t: 'row', a: [1070, 1054], b: [1390, 1054], bench: 1, gap: 22 },
          { t: 'row', a: [1216, 916], b: [1216, 1004], planter: 1, gap: 14, fc: [206, 120, 128] }, { t: 'row', a: [1244, 916], b: [1244, 1004], planter: 1, gap: 14, fc: [226, 186, 96] }, { t: 'row', a: [1200, 916], b: [1200, 1004], kind: 'ginkgo', gap: 11, h: 7, r: 2.2 }, { t: 'row', a: [1260, 916], b: [1260, 1004], kind: 'ginkgo', gap: 11, h: 7, r: 2.2 },
          { t: 'row', a: [1060, 830], b: [1140, 830], kind: 'maple', gap: 10 }, { t: 'row', a: [1320, 830], b: [1400, 830], kind: 'maple', gap: 10 }, { t: 'row', a: [1150, 1020], b: [1206, 1020], lantern: 1, gap: 14 }, { t: 'row', a: [1254, 1020], b: [1310, 1020], lantern: 1, gap: 14 },
          { t: 'lathe', at: [1230, 880], prof: [[2.2, 0.2], [1.2, 1.4], [3.2, 1.7], [0.05, 2.4]], seg: 12, o: { c: 'stone' }, keep: false }, { t: 'lmglow', at: [1230, 880], r: 12, y: 0.8, n: 10, size: 2.4, c: [170, 210, 240] }
        ],
        paths: [[1230, 812, 1230, 852], [1230, 852, 1230, 908], [1230, 908, 1230, 1030], [1230, 1030, 1150, 1050], [1230, 1030, 1310, 1050], [1036, 1050, 1150, 1050], [1310, 1050, 1424, 1050]],
        hub: [1230, 1030], pos: [1230, 880], top: 96, spots: [[1230, 1030], [1150, 1050], [1310, 1050]], gates: [['N', 1230, 1230, 812], ['W', 1050, 1036, 1050], ['E', 1050, 1424, 1050]], pw: 0, trees: { n: 30, kinds: ['ginkgo', null] } } }
    ],
    districts: {
      hubin: { name: '湖濱', typo: [['perim', 0.5], ['mid', 0.35], ['tower', 0.15]], floors: [5, 9], tower: [14, 22] },
      wulin: { name: '武林', typo: [['tower', 0.4], ['mid', 0.3], ['perim', 0.3]], floors: [6, 10], tower: [20, 34] },
      oldtown: { name: '清河坊', typo: [['jiangnan', 0.75], ['rows', 0.25]], floors: [2, 3], tower: [10, 12], shop: { wall: [236, 234, 228], roof: [80, 84, 90], maxFl: 2 } },
      gongshu: { name: '拱墅', typo: [['jiangnan', 0.4], ['slabs', 0.35], ['mid', 0.25]], floors: [4, 7], tower: [14, 20] },
      xihu: { name: '西湖山區', typo: [['villas', 0.7], ['green', 0.3]], floors: [2, 3], tower: [10, 12] },
      wenjiao: { name: '文教區', typo: [['slabs', 0.45], ['mid', 0.3], ['villas', 0.25]], floors: [4, 7], tower: [14, 22] },
      qianjiang: { name: '錢江新城', typo: [['tower', 1]], floors: [5, 8], tower: [30, 56], big: true },
      shangcheng: { name: '上城', typo: [['slabs', 0.4], ['mid', 0.35], ['perim', 0.25]], floors: [5, 9], tower: [16, 26] }
    },
    district: function (x, z) {
      if (x < -800) return z < -740 ? 'wenjiao' : 'xihu';
      if (x < -100) return z < -600 ? 'wenjiao' : 'xihu';
      if (z < -1020) return 'gongshu';
      if (x > 880 && z > 520) return 'qianjiang';
      if (z > 380 && x < 740) return 'oldtown';
      if (x < 320 && z > -460) return 'hubin';
      if (z < -320 && x < 600) return 'wulin';
      return 'shangcheng';
    },
    pois: []
  };
  hangzhou.pois = shops(hangzhou, [
    { id: 'inn', n: '湖畔・桂花民宿', short: '桂花民宿', k: 'stay', near: [40, 310], desc: '離西湖走路五分鐘的老房子，院子裡一棵桂花樹。' },
    { id: 'baozi', n: '巷口小籠包', k: 'breakfast', near: [180, 170], h: [6, 13], c: 16, seats: 14, tags: ['light', 'local', 'cheap'], desc: '一籠十個，皮薄湯多，配一碗鹹豆漿。' },
    { id: 'pianerchuan', n: '老底子片兒川', k: 'breakfast', near: [320, 450], h: [6.5, 14], c: 22, seats: 18, tags: ['salty', 'local'], desc: '雪菜、筍片、瘦肉片澆在麵上，早上就有人排隊。' },
    { id: 'hangbang', n: '樓外・杭幫菜館', k: 'restaurant', near: [-100, 170], h: [11, 21.5], c: 128, seats: 60, tags: ['local', 'rich', 'view'], desc: '西湖醋魚、龍井蝦仁、東坡肉，靠窗看得到湖。' },
    { id: 'teafood', n: '茶山農家菜', k: 'restaurant', near: [-800, 310], h: [10.5, 20.5], c: 78, seats: 40, tags: ['local', 'light', 'tea'], desc: '茶園邊上的土菜館，筍乾老鴨煲要燉半天。' },
    { id: 'jiangnan', n: '運河人家', k: 'restaurant', near: [320, -1090], h: [11, 21.5], c: 92, seats: 44, tags: ['local', 'rich'], desc: '臨水的二樓，窗下就是搖過去的船。' },
    { id: 'noodle', n: '望江門麵館', k: 'noodle', near: [460, 590], h: [7, 23], c: 24, seats: 18, tags: ['salty', 'local', 'cheap'], desc: '蝦爆鱔麵和腰花拌川，澆頭現炒。' },
    { id: 'cafe_lake', n: '湖邊咖啡', k: 'cafe', near: [-100, -110], h: [8.5, 22], c: 46, seats: 22, tags: ['coffee', 'view'], desc: '落地窗外就是白堤那一頭。' },
    { id: 'cafe_canal', n: '橋西咖啡', k: 'cafe', near: [320, -1230], h: [9, 21.5], c: 42, seats: 18, tags: ['coffee', 'quiet', 'cat'], desc: '老廠房改的咖啡館，店貓叫小橋。' },
    { id: 'cafe_cbd', n: '城市陽台咖啡', k: 'cafe', near: [1020, 730], h: [7.5, 21], c: 48, seats: 24, tags: ['coffee', 'sweet'], desc: '新城區的玻璃盒子，下班的人來買一杯帶走。' },
    { id: 'cafe_book', n: '曉風書屋咖啡', k: 'cafe', near: [-380, -390], h: [9, 22], c: 44, seats: 20, tags: ['coffee', 'quiet'], desc: '書比桌子多的地方。' },
    { id: 'dessert', n: '桂花糖藕舖', k: 'dessert', near: [460, 450], h: [10, 23], c: 18, seats: 14, tags: ['sweet', 'local'], desc: '桂花糖藕、藕粉、定勝糕。' },
    { id: 'tea', n: '湖畔居茶樓', k: 'tea', near: [-100, 310], h: [9, 22.5], c: 68, seats: 30, tags: ['tea', 'quiet', 'view', 'local'], desc: '一杯明前龍井，茶點一直上。' },
    { id: 'snack', n: '河坊街小吃', k: 'snack', near: [390, 520], street: [[330, 520], [590, 520]], h: [16, 24], c: 34, seats: 60, tags: ['salty', 'sweet', 'local', 'cheap'], desc: '蔥包檜、臭豆腐、定勝糕、酥油餅，一路吃過去。' },
    { id: 'bistro', n: '南山路小酒館', k: 'bistro', near: [-100, 450], h: [11.5, 24], c: 118, seats: 28, tags: ['western', 'rich', 'wine'], desc: '梧桐樹底下的露天座。' },
    { id: 'conv1', n: '日月便利・湖濱店', short: '日月便利', k: 'conv', near: [40, 30], c: 15, desc: '24 小時。' }, { id: 'conv2', n: '日月便利・河坊店', short: '日月便利', k: 'conv', near: [320, 590], c: 15, desc: '24 小時。' },
    { id: 'conv3', n: '日月便利・武林店', short: '日月便利', k: 'conv', near: [180, -530], c: 15, desc: '24 小時。' }, { id: 'conv4', n: '日月便利・新城店', short: '日月便利', k: 'conv', near: [1160, 730], c: 15, desc: '24 小時。' },
    { id: 'book', n: '曉風書屋', k: 'book', near: [180, -250], h: [9.5, 22], c: 58, tags: ['quiet', 'art'], desc: '開了很多年的獨立書店。' },
    { id: 'record', n: '延安路唱片行', k: 'record', near: [180, 310], h: [11, 21], c: 90, tags: ['music', 'art'], desc: '可以戴耳機試聽。' },
    { id: 'fashion', n: '湖濱選物', k: 'fashion', near: [40, -110], h: [10.5, 22], c: 220, tags: ['style'], desc: '步行街上的選物店。' },
    { id: 'stationery', n: '紙與扇', k: 'stationery', near: [460, 520], h: [10, 21], c: 60, tags: ['art', 'cute', 'local'], desc: '手工紙、摺扇、油紙傘。' },
    { id: 'scent', n: '桂花香氛', k: 'scent', near: [40, 170], h: [11, 21], c: 150, tags: ['style', 'quiet'], desc: '桂花和綠茶調的香。' },
    { id: 'toy', n: '絲綢小舖', k: 'toy', near: [320, 520], h: [10, 21.5], c: 85, tags: ['cute', 'local'], desc: '絲巾、絹扇和小布老虎。' },
    { id: 'flower', n: '轉角花店', k: 'flower', near: [320, -110], h: [9, 20.5], c: 48, tags: ['cute', 'quiet'], desc: '桂花枝、荷花和蓮蓬。' },
    { id: 'souvenir', n: '河坊手信', k: 'souvenir', near: [530, 520], h: [9, 22], c: 45, tags: ['local'], desc: '龍井茶、藕粉、西湖明信片。' },
    { id: 'antique', n: '舊物與茶器', k: 'antique', near: [320, 730], h: [10, 20], c: 120, tags: ['art', 'quiet'], desc: '老茶壺、銅香爐和舊字畫。' },
    { id: 'dept', n: '武林百貨', k: 'dept', near: [40, -390], h: [10, 22], c: 260, tags: ['style'], desc: '武林廣場邊的老百貨。' },
    { id: 'mall', n: '湖濱商場', k: 'mall', near: [180, 30], h: [10, 22], c: 200, tags: ['style'], desc: '玻璃中庭的大商場。' },
    { id: 'post', n: '湖濱郵局', k: 'post', near: [180, -110], h: [8.5, 18], desc: '可以蓋西湖的風景郵戳。' }
  ]).concat([
    { id: 'hubin', n: '湖濱', k: 'view', lp: [-100, -40], spots: [[-100, -110], [-100, 30], [-100, 170], [-100, 310]], look: 'leifeng', tags: ['view', 'walk'], desc: '湖的東岸，一排梧桐，坐在長椅上看對面的山。' },
    { id: 'westlake', n: '西湖', en: 'West Lake', k: 'park', zone: 'westlake', h: [0, 24], look: 'leifeng', tags: ['walk', 'view', 'quiet'], desc: '繞湖一圈的步道，兩條長堤，湖心三個小島。' },
    { id: 'leifeng', n: '雷峰塔', k: 'landmark', zone: 'westlake', look: 'leifeng', tags: ['view', 'history'], desc: '南岸小山上的塔，傍晚整座塔是金紅色的。' },
    { id: 'baoshi', n: '寶石山', k: 'view', zone: 'baoshi', h: [5.5, 22], look: 'leifeng', tags: ['view', 'walk'], desc: '湖北岸的小山，山頂一座細細的磚塔，往南看整個西湖。' },
    { id: 'lingyin', n: '靈隱寺', k: 'landmark', zone: 'lingyin', h: [7, 18], c: 45, tags: ['history', 'quiet', 'walk'], desc: '黃牆、深紅色的殿，山谷裡很安靜。' },
    { id: 'longjing', n: '龍井村', k: 'park', zone: 'longjing', h: [6, 20], tags: ['walk', 'tea', 'quiet'], desc: '一層一層的茶田，中間幾棟白牆的小樓。' },
    { id: 'xixi', n: '西溪濕地', k: 'park', zone: 'xixi', h: [7, 19], tags: ['walk', 'quiet', 'view'], desc: '一片水塘和蘆葦，木棧道從中間穿過去。' },
    { id: 'canal', n: '小河直街', k: 'street', zone: 'canal', tags: ['walk', 'local', 'history'], desc: '運河邊的老街，白牆黑瓦，一座大石拱橋。' },
    { id: 'wushan', n: '吳山・城隍閣', short: '城隍閣', k: 'deck', zone: 'wushan', h: [7, 22], c: 30, look: 'leifeng', tags: ['view'], desc: '山頂的樓閣，一邊看西湖，一邊看錢塘江。' },
    { id: 'wulin', n: '武林廣場', k: 'park', zone: 'wulin', tags: ['walk'], desc: '市中心的廣場，中間一座噴泉。' },
    { id: 'park_e', n: '城東公園', k: 'park', zone: 'park_e', h: [6, 22], tags: ['walk', 'quiet'], desc: '居民區裡的一個小湖。' },
    { id: 'civic', n: '錢江新城', k: 'landmark', zone: 'civic', look: 'civic', tags: ['view', 'art'], desc: '一顆金色的球、一彎月牙形的劇院，中間六棟樓圍成一圈。' },
    { id: 'hefang', n: '河坊街', k: 'street', lp: [460, 520], street: [[330, 520], [590, 520]], tags: ['walk', 'shop', 'local'], desc: '白牆黑瓦的老街，兩邊是茶莊、藥舖和小吃。' },
    { id: 'hubinst', n: '湖濱步行街', k: 'street', lp: [40, -40], street: [[40, -170], [40, 90]], tags: ['walk', 'shop'], desc: '湖邊的步行街，晚上有噴泉。' },
    { id: 'm_wulin', n: '武林廣場站', k: 'metro', lp: [180, -460] }, { id: 'm_fengqi', n: '鳳起路站', k: 'metro', lp: [180, -320] }, { id: 'm_longxiang', n: '龍翔橋站', k: 'metro', lp: [180, -40] }, { id: 'm_dingan', n: '定安路站', k: 'metro', lp: [180, 240] },
    { id: 'm_chengzhan', n: '城站', k: 'metro', lp: [600, 240] }, { id: 'm_jiangjin', n: '近江站', k: 'metro', lp: [880, 800] }, { id: 'm_gongchen', n: '拱宸橋東站', k: 'metro', lp: [320, -1020] }, { id: 'm_civic', n: '市民中心站', k: 'metro', lp: [1160, 800] }
  ]);

  /* ───────── 蘇州：古城（平江路、拙政園、蘇州博物館、獅子林、觀前街與玄妙觀、盤門）、山塘街與虎丘、留園、寒山寺、金雞湖與東方之門 ───────── */
  var suzhou = {
    id: 'suzhou', name: '蘇州', neon: [{ axis: 'z', at: -120, from: -140, to: 140, minTop: 7 }], en: 'SUZHOU', country: '中國', lat: 31.30, lng: 120.62, tz: 8,
    admin: [['姑蘇區', '古城、平江路、園林、山塘、虎丘', 130, ['平江路', '拙政園', '蘇州博物館', '獅子林', '觀前街', '山塘街', '虎丘', '盤門']], ['工業園區', '金雞湖', 110, ['金雞湖', '東方之門']], ['高新區', '寒山寺以西', 60, ['寒山寺']],
      ['吳中區', '太湖邊', 60, []], ['相城區', '陽澄湖', 50, []], ['吳江區', '同里、震澤', 50, []], ['崑山市', '周莊、錦溪', 50, []], ['常熟市', '虞山', 40, []], ['張家港市', '長江邊', 40, []], ['太倉市', '瀏河', 40, []]],
    note: '這一版是壓縮還原：古城在中間，西北是山塘和虎丘，東邊是金雞湖。護城河沒有整圈做出來；周莊、同里、太湖都沒有建。',
    meet: '黃昏在平江路的橋上會合', currency: '¥', seed: 20261208, hScale: 0.72, fallbackDistrict: 'south',
    bounds: { x0: -1400, x1: 1600, z0: -1100, z1: 1100 }, outer: 2400,
    warp: { rot: 0.03, a1: 10, l1: 1200, p1: 0.9, a2: 5, l2: 520, m2: 900, p2: 0.3, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 24, st: 14, lane: 8, ped: 13 },
    water: [], riverPath: [],
    regions: [{ id: 'city',
      xs: [L(-1400, 'st'), L(-1260, 'lane'), L(-1120, 'st', '虎丘路'), L(-980, 'lane'), L(-840, 'st', '廣濟路'), L(-700, 'lane', '留園路'), L(-560, 'ave', '閶胥路'), L(-420, 'lane', '養育巷'), L(-280, 'lane', '皮市街'), L(-140, 'ave', '人民路'), L(0, 'lane', '宮巷'), L(140, 'st', '臨頓路'), L(280, 'lane', '平江路'), L(420, 'ave', '東環路'),
        L(560, 'st', '星港街'), L(700, 'ave', '星海街'), L(840, 'lane'), L(980, 'lane'), L(1120, 'lane'), L(1260, 'ave', '星湖街'), L(1400, 'st', '南施街'), L(1600, 'st')],
      zs: [L(-1100, 'st'), L(-960, 'lane'), L(-820, 'st', '虎丘路'), L(-680, 'ave', '北環路'), L(-540, 'st', '東北街'), L(-400, 'st', '白塔路'), L(-260, 'lane', '舊學前'), L(-120, 'st', '觀前街'), L(20, 'ave', '干將路'), L(160, 'lane', '鳳凰街'), L(300, 'st', '十全街'), L(440, 'st', '竹輝路'), L(580, 'lane'), L(720, 'ave', '南環路'), L(860, 'lane'), L(1000, 'st'), L(1100, 'st')] }],
    over: [{ axis: 'z', at: -120, from: -140, to: 140, cls: 'ped', name: '觀前街' }],
    commercial: [{ axis: 'z', at: -120, from: -280, to: 140 }, { axis: 'x', at: -140, from: -400, to: 300 }, { axis: 'z', at: 300, from: -280, to: 420 }, { axis: 'x', at: 140, from: -400, to: 160 }, { axis: 'z', at: 20, from: -560, to: 700 }, { axis: 'x', at: 560, from: -260, to: 300 }, { axis: 'z', at: -540, from: -140, to: 140 }],
    leafy: [{ axis: 'z', at: 20, from: -560, to: 420 }, { axis: 'x', at: -140, from: -680, to: 720 }, { axis: 'z', at: 300, from: -280, to: 420 }, { axis: 'x', at: 700, from: -400, to: 300 }, { axis: 'x', at: 1260, from: -400, to: 300 }],
    links: [],
    plan: { views: ['pingjiang', 'zhuozheng', 'jinji', 'shantang', 'huqiu'], rainViews: ['museum', 'tea'], firstView: 'pingjiang', night: ['guanqianst', 'shantang', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'gate' },
    climate: { temp: { winter: [1, 9], spring: [10, 20], summer: [25, 34], autumn: [13, 22] }, wx: WX_JIANGNAN },
    home: { look: [100, 0, -100], pos: [-600, 1700, 2300], fov: 30 },
    metro: [{ id: 'L1', name: '1 號線', color: '#8FBF9A', stops: ['m_guangji', 'm_yangyu', 'm_leqiao', 'm_lindun', 'm_xiangmen', 'm_xinghai', 'm_times'] }, { id: 'L4', name: '4 號線', color: '#8AA6D9', stops: ['m_beisi', 'm_chayuan', 'm_leqiao', 'm_sanyuan', 'm_nanmen'] }, { id: 'L2', name: '2 號線', color: '#D98A8A', stops: ['m_shantang', 'm_guangji'] }],
    zones: [
      gardenZone('zhuozheng', [140, -680, 420, -400], { extra: [
        { t: 'hall', q: [310, -452, 336, -440], o: { h: 4.2, c: 'white', rc: 'black', porch: 'n', pd: 2, noPlq: true } }, { t: 'pav', at: [200, -642], r: 3, n: 8, tiers: 2 }, { t: 'pav', at: [388, -440], r: 2.6, n: 4 },
        { t: 'disc', at: [214, -465.6], r: 20, rz: 10, c: 'water' }, { t: 'bridge', at: [214, -465.6], len: 44, w: 2.6, ax: 'x', arc: 1.5 }, { t: 'hall', q: [384, -600, 390, -500], o: { h: 3, gab: true, c: 'white', rc: 'black', open: true, noMap: true, noPlq: true, bay: 3.4 } },
        { t: 'lotus', at: [250, -560], r: 14 }, { t: 'rock', at: [232, -646], r: 4, h: 5 }], trees: 90 }),
      { id: 'museum', type: 'scene', rect: [0, -680, 140, -540], scene: { ground: 'plaza',
        items: [
          { t: 'box', q: [24, -660, 116, -630], y1: 9, o: { c: 'white', st: 'plain', cr: [228, 228, 224] } }, { t: 'box', q: [22, -662, 118, -628], y0: 9, y1: 9.5, o: { c: 'black', cr: [228, 228, 224], noMap: true }, keep: false }, { t: 'frust', at: [70, -645], a: [16, 10], b: [5, 3], y0: 9.5, y1: 16, o: { c: 'white', cr: 'black' }, rot: 0.785 }, { t: 'frust', at: [70, -645], a: [5.4, 3.4], b: [0.4, 0.4], y0: 16, y1: 19, o: { c: [150, 180, 204], st: 'curtain', cl: 'flood' }, rot: 0.785 },
          { t: 'box', q: [20, -628, 44, -574], y1: 6.5, o: { c: 'white', st: 'plain', cr: [228, 228, 224] } }, { t: 'box', q: [18, -630, 46, -572], y0: 6.5, y1: 7, o: { c: 'black', cr: [228, 228, 224], noMap: true }, keep: false }, { t: 'box', q: [96, -628, 120, -574], y1: 6.5, o: { c: 'white', st: 'plain', cr: [228, 228, 224] } }, { t: 'box', q: [94, -630, 122, -572], y0: 6.5, y1: 7, o: { c: 'black', cr: [228, 228, 224], noMap: true }, keep: false },
          { t: 'disc', at: [70, -598], r: 22, rz: 17, c: 'water' }, { t: 'pav', at: [70, -598], r: 2.6, n: 8, map: false }, { t: 'strip', pts: [[48, -598], [67, -598]], w: 2, c: 'stone', y: 0.34 }, { t: 'strip', pts: [[73, -598], [92, -598]], w: 2, c: 'stone', y: 0.34 },
          { t: 'wall', q: [18, -568, 62, -568], h: 3, c: 'white', cap: 'black' }, { t: 'wall', q: [78, -568, 122, -568], h: 3, c: 'white', cap: 'black' }, { t: 'rock', at: [100, -618], r: 2.4, h: 4 }, { t: 'row', a: [52, -622], b: [88, -622], kind: 'bamboo', gap: 5, h: 6, r: 1.5 }, { t: 'tree', at: [30, -560], kind: 'maple' }, { t: 'tree', at: [110, -560], kind: 'ginkgo' }
        ],
        paths: [[70, -552, 70, -572], [70, -572, 50, -572], [50, -572, 50, -598], [70, -572, 90, -572], [90, -572, 90, -598]], pw: 0, hub: [70, -572], pos: [70, -610], top: 16, spots: [[70, -572], [50, -598], [90, -598]], gates: [['S', 70, 70, -552]] } },
      gardenZone('shizilin', [140, -400, 280, -260], { rot: -0.3, extra: [{ t: 'rock', at: [178, -375], r: 4.4, h: 7, n: 5 }, { t: 'rock', at: [240, -344], r: 3.6, h: 6, n: 4 }, { t: 'rock', at: [180, -312], r: 3.4, h: 5, n: 4 }, { t: 'rock', at: [232, -306], r: 3, h: 4.6, n: 4 }], trees: 10 }),
      canalZone('pingjiang', [280, -400, 420, 20], 'z', 5, { d: 'oldtown' }),
      { id: 'xuanmiao', type: 'scene', rect: [-140, -260, 0, -120], scene: { ground: 'plaza',
        items: [
          { t: 'hall', q: [-100, -232, -40, -206], o: { h: 9, dbl: true, c: 'red', rc: 'black', base: [3, 1.3], bay: 4.6, porch: 's', pd: 2.6 } }, { t: 'hall', q: [-84, -158, -56, -148], o: { h: 5, gab: true, c: 'red', rc: 'black', open: true, noMap: true, bay: 4.4 } },
          { t: 'lathe', at: [-70, -182], prof: [[1.2, 0.15], [0.9, 0.9], [1.5, 1.5], [1.3, 2.1], [0.4, 2.3], [1.6, 3.1], [0.05, 3.9]], seg: 8, o: { c: [120, 108, 86] } },
          { t: 'row', a: [-118, -236], b: [-118, -150], kind: 'ginkgo', gap: 14 }, { t: 'row', a: [-22, -236], b: [-22, -150], kind: 'ginkgo', gap: 14 }, { t: 'row', a: [-108, -142], b: [-32, -142], lamp: 1, gap: 38 }
        ],
        paths: [[-70, -134, -70, -166], [-70, -166, -92, -182], [-92, -182, -70, -198], [-70, -166, -48, -182], [-48, -182, -70, -198]], pw: 0, hub: [-70, -166], pos: [-70, -220], top: 14, spots: [[-70, -166], [-92, -182], [-48, -182], [-70, -198]], gates: [['S', -70, -70, -134]] } },
      { id: 'panmen', type: 'scene', rect: [-420, 440, -140, 720], scene: {
        items: [
          { t: 'water', q: [-404, 640, -156, 672], ax: 'x' }, { t: 'box', q: [-400, 606, -300, 618], y1: 8, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-260, 606, -160, 618], y1: 8, o: { c: 'grey', st: 'stone', cl: 'flood' } },
          { t: 'box', q: [-300, 600, -260, 624], y1: 9.5, o: { c: 'grey', st: 'stone', cl: 'flood', noMap: true }, keep: false }, { t: 'hall', q: [-298, 603, -262, 621], y: 9.5, o: { h: 5, dbl: true, c: 'red', rc: 'black', noMap: true, noPlq: true } }, { t: 'map', q: [-300, 600, -286, 624], top: 20 }, { t: 'map', q: [-274, 600, -260, 624], top: 20 },
          { t: 'bridge', at: [-280, 656], len: 44, w: 6, ax: 'z', arc: 3.2 },
          { t: 'pagoda', at: [-350, 510], r: 5.2, n: 7, o: { c: [204, 178, 140], rc: [92, 84, 80], fh: 4.6, taper: 0.06 } },
          { t: 'lake', e: [-214, 526, 40, 30, 0.2], kinds: ['willow', 'peach'], gap: 0.5 }, { t: 'pav', at: [-214, 480], r: 3, n: 6 }, { t: 'hall', q: [-232, 566, -196, 578], o: { h: 4.4, c: 'white', rc: 'black', porch: 'n', pd: 2, noPlq: true } }, { t: 'boat', at: [-200, 656], ax: 'x', big: 1 }, { t: 'boat', at: [-360, 652], ax: 'x' }
        ],
        paths: [[-280, 456, -280, 510], [-280, 510, -334, 510], [-280, 510, -280, 592], [-280, 592, -280, 634], [-280, 634, -280, 678], [-280, 678, -280, 704], [-280, 592, -330, 592], [-280, 592, -230, 592]],
        hub: [-280, 510], pos: [-280, 612], top: 20, spots: [[-280, 592], [-334, 510], [-330, 592], [-230, 592], [-280, 678]], gates: [['N', -280, -280, 456], ['S', -280, -280, 704]], trees: { n: 70, kinds: ['willow', null, 'ginkgo', 'peach'] }, lamps: [[-276, 480], [-276, 560], [-276, 690]] } },
      canalZone('shantang', [-1120, -960, -560, -820], 'x', 6, { d: 'shantang' }),
      { id: 'huqiu', type: 'scene', rect: [-1400, -1100, -1120, -820], scene: {
        items: [
          { t: 'hill', e: [-1260, -980, 118, 100, 26], top: 13, trees: 420, kinds: [null, null, 'pine', 'maple', 'bamboo'], up: [[-1260, -850], [-1260, -876], [-1300, -900], [-1232, -924], [-1272, -948], [-1260, -964]], stairs: 1 },
          { t: 'pagoda', at: [-1260, -984], y: 'g', r: 5.4, n: 7, o: { c: [186, 150, 112], rc: [112, 98, 88], fh: 4.5, taper: 0.07, st: 'brick', lean: [0.28, -0.12] } },
          { t: 'hall', q: [-1274, -862, -1246, -852], o: { h: 4.6, gab: true, c: 'yellow', rc: 'black', open: true, noMap: true, bay: 4.4 } }, { t: 'disc', at: [-1190, -870], r: 20, rz: 9, c: 'water' }, { t: 'bridge', at: [-1190, -870], len: 22, w: 3, ax: 'z', arc: 1.6 },
          { t: 'rock', at: [-1310, -880], r: 4, h: 4 }, { t: 'pav', at: [-1340, -858], r: 3, n: 6 }
        ],
        paths: [[-1260, -836, -1260, -850], [-1260, -836, -1190, -836], [-1260, -836, -1340, -842]], hub: [-1260, -836], pos: [-1260, -980], top: 60, spots: [[-1260, -964], [-1260, -836], [-1190, -836]], gates: [['S', -1260, -1260, -836], ['E', -836, -1190, -836]], trees: { n: 20, kinds: [null, 'maple'] } } },
      gardenZone('liuyuan', [-840, -680, -700, -540], { rot: 0.5, trees: 10 }),
      { id: 'hanshan', type: 'scene', rect: [-1400, -260, -1120, 20], scene: {
        items: [
          { t: 'water', q: [-1384, -70, -1136, -52], ax: 'x' }, { t: 'bridge', at: [-1260, -61], len: 30, w: 4.4, ax: 'z', arc: 2.8 }, { t: 'boat', at: [-1200, -61], ax: 'x', big: 1 }, { t: 'boat', at: [-1320, -58], ax: 'x' },
          { t: 'wall', q: [-1330, -90, -1276, -90], h: 3.4, c: 'yellow', cap: 'black' }, { t: 'wall', q: [-1244, -90, -1190, -90], h: 3.4, c: 'yellow', cap: 'black' }, { t: 'wall', q: [-1330, -236, -1330, -90], h: 3.4, c: 'yellow', cap: 'black' }, { t: 'wall', q: [-1190, -236, -1190, -90], h: 3.4, c: 'yellow', cap: 'black' },
          { t: 'hall', q: [-1272, -100, -1248, -88], o: { h: 4.6, gab: true, c: 'yellow', rc: 'black', open: true, noMap: true, bay: 4.2 } }, { t: 'hall', q: [-1286, -150, -1234, -132], o: { h: 7, dbl: true, c: [150, 70, 58], rc: 'black', base: [2.4, 1], bay: 4.6, porch: 's', pd: 2.4 } },
          { t: 'pagoda', at: [-1260, -206], r: 4.6, n: 5, o: { c: [150, 70, 58], rc: [70, 72, 76], fh: 4.4, taper: 0.07 } }, { t: 'hall', q: [-1318, -140, -1304, -112], o: { h: 5.2, dbl: true, c: 'yellow', rc: 'black', noPlq: true } }, { t: 'row', a: [-1210, -230], b: [-1210, -100], kind: 'ginkgo', gap: 16 }
        ],
        paths: [[-1260, -4, -1260, -30], [-1260, -30, -1260, -76], [-1260, -76, -1260, -112], [-1260, -112, -1296, -112], [-1296, -112, -1296, -180], [-1296, -180, -1260, -180], [-1260, -112, -1224, -112], [-1224, -112, -1224, -180], [-1224, -180, -1260, -180], [-1260, -30, -1180, -30], [-1260, -30, -1340, -30]],
        hub: [-1260, -30], pos: [-1260, -150], top: 30, spots: [[-1260, -112], [-1260, -180], [-1180, -30], [-1340, -30]], gates: [['S', -1260, -1260, -4]], trees: { n: 70, kinds: [null, 'ginkgo', 'maple', 'willow'] }, lamps: [[-1256, -20], [-1200, -26]] } },
      { id: 'gate', type: 'scene', rect: [560, -120, 700, 20], scene: { ground: 'plaza',
        items: [
          { t: 'box', q: [606, -104, 654, -76], y1: 216, o: { st: 'curtain', cl: 'office', c: [176, 196, 212], seed: 1 } }, { t: 'box', q: [606, -24, 654, 4], y1: 216, o: { st: 'curtain', cl: 'office', c: [176, 196, 212], seed: 2 } },
          { t: 'box', q: [606, -76, 654, -24], y0: 176, y1: 216, o: { st: 'curtain', cl: 'office', c: [176, 196, 212], seed: 3, noMap: true }, keep: false },
          { t: 'box', q: [608, -76, 652, -68], y0: 150, y1: 176, o: { st: 'curtain', cl: 'office', c: [176, 196, 212], seed: 4, noMap: true }, keep: false }, { t: 'box', q: [608, -32, 652, -24], y0: 150, y1: 176, o: { st: 'curtain', cl: 'office', c: [176, 196, 212], seed: 5, noMap: true }, keep: false },
          { t: 'box', q: [610, -68, 650, -60], y0: 164, y1: 176, o: { st: 'curtain', cl: 'office', c: [176, 196, 212], seed: 6, noMap: true }, keep: false }, { t: 'box', q: [610, -40, 650, -32], y0: 164, y1: 176, o: { st: 'curtain', cl: 'office', c: [176, 196, 212], seed: 7, noMap: true }, keep: false },
          { t: 'lmglow', at: [630, -50], r: 22, y: 176, n: 8, size: 6 }, { t: 'box', q: [596, -70, 664, -30], y1: 0.5, o: { c: 'cream', noMap: true }, keep: false }
        ],
        paths: [[578, -50, 630, -50], [630, -50, 684, -50]], pw: 0, hub: [630, -50], pos: [630, -50], top: 216, spots: [[630, -50], [684, -50], [578, -50]], gates: [['W', -50, 578, -50], ['E', -50, 684, -50]] } },
      { id: 'jinji', type: 'scene', rect: [700, -400, 1260, 300], scene: {
        items: [
          { t: 'lake', e: [980, -50, 236, 306, 0], boats: 12, gap: 0.09, kinds: ['willow', 'ginkgo'] },
          { t: 'wheel', at: [1196, 236], r: 42, ax: 'z' }, { t: 'lathe', at: [1190, -338], prof: [[30, 0.15], [36, 8], [36, 16], [28, 24], [0.05, 27]], seg: 22, o: { st: 'curtain', cl: 'flood', c: [206, 210, 214], seed: 7, map: true } },
          { t: 'strip', pts: [[730, -50], [800, -50]], w: 5, c: 'wood', y: 0.36 }, { t: 'pav', at: [806, -50], r: 3.4, n: 8, map: false, y: 0.3 }, { t: 'isle', at: [1010, 40], r: 26, pav: 6, pr: 3.4, trees: 8, kind: 'peach' },
          { t: 'pav', at: [770, -340], r: 3.2, n: 4 }, { t: 'pav', at: [770, 240], r: 3.2, n: 6 }, { t: 'boat', at: [820, -20], ax: 'z', big: 1 }, { t: 'boat', at: [816, -84], ax: 'z', big: 1, c: [150, 96, 70] }
        ],
        paths: ring(980, -50, 250, 320, 18).concat([[730, -50, 800, -50]]), pw: 3.4, hub: [730, -50], pos: [980, -50], top: 30,
        spots: [[730, -50], [800, -50], [980, 270], [980, -370], [1230, -50], [803.2, 176.3]], gates: [['W', -50, 730, -50], ['E', -50, 1230, -50], ['N', 980, 980, -370], ['S', 980, 980, 270]],
        trees: { n: 110, kinds: ['willow', null, 'ginkgo', 'peach'] }, lamps: [[726, -120], [726, 30], [860, -330], [1100, -330], [860, 232], [1080, 240], [1236, -120], [1236, 30]] } }
    ],
    districts: {
      oldtown: { name: '古城', typo: [['jiangnan', 0.62], ['rows', 0.14], ['mid', 0.14], ['green', 0.1]], floors: [2, 3], tower: [8, 10], shop: { wall: [236, 234, 228], roof: [80, 84, 90], maxFl: 2 } },
      guanqian: { name: '觀前', typo: [['perim', 0.55], ['jiangnan', 0.3], ['mid', 0.15]], floors: [3, 5], tower: [10, 14] },
      shantang: { name: '山塘', typo: [['jiangnan', 0.5], ['slabs', 0.3], ['villas', 0.2]], floors: [2, 5], tower: [10, 14] },
      west: { name: '高新區', typo: [['slabs', 0.45], ['mid', 0.3], ['tower', 0.25]], floors: [5, 9], tower: [16, 28] },
      sip: { name: '工業園區', typo: [['tower', 1]], floors: [5, 8], tower: [26, 50], big: true },
      hudong: { name: '湖東', typo: [['tower', 0.5], ['slabs', 0.5]], floors: [6, 10], tower: [22, 40] },
      south: { name: '城南', typo: [['slabs', 0.45], ['mid', 0.35], ['perim', 0.2]], floors: [5, 8], tower: [14, 22] }
    },
    district: function (x, z) {
      if (x >= 1260) return 'hudong';
      if (x >= 560) return 'sip';
      if (x >= -560 && x <= 420 && z >= -680 && z <= 720) return (z > -260 && z < 160 && x > -280 && x < 280) ? 'guanqian' : 'oldtown';
      if (x < -560 && z < -540) return 'shantang';
      return x < -560 ? 'west' : 'south';
    },
    pois: []
  };
  suzhou.pois = shops(suzhou, [
    { id: 'inn', n: '平江・枕河客棧', short: '枕河客棧', k: 'stay', near: [280, 90], desc: '臨著小河的老宅，推開窗就是石橋。' },
    { id: 'tangbao', n: '巷口湯包', k: 'breakfast', near: [140, 90], h: [6, 13], c: 18, seats: 14, tags: ['light', 'local', 'cheap'], desc: '一籠湯包配一碗蛋皮絲小餛飩。' },
    { id: 'mian', n: '老蘇州麵館', k: 'breakfast', near: [-140, -190], h: [6, 14], c: 28, seats: 20, tags: ['salty', 'local'], desc: '一碗頭湯麵，澆頭另外裝一碟。' },
    { id: 'subang', n: '得月・蘇幫菜館', k: 'restaurant', near: [0, -120], h: [11, 21.5], c: 138, seats: 60, tags: ['local', 'rich', 'sweet'], desc: '松鼠桂魚、響油鱔糊、清炒蝦仁，口味偏甜。' },
    { id: 'yuanlin', n: '園外樓', k: 'restaurant', near: [140, -470], h: [11, 21], c: 96, seats: 40, tags: ['local', 'light', 'view'], desc: '園林隔壁的菜館，窗外是一堵白牆和幾竿竹子。' },
    { id: 'hubin', n: '湖濱餐廳', k: 'restaurant', near: [700, -190], h: [11, 22], c: 128, seats: 50, tags: ['rich', 'view'], desc: '落地窗外是整片金雞湖。' },
    { id: 'noodle', n: '十全街麵館', k: 'noodle', near: [0, 300], h: [6.5, 22.5], c: 26, seats: 18, tags: ['salty', 'local', 'cheap'], desc: '燜肉麵、爆魚麵，湯頭是紅湯。' },
    { id: 'cafe_canal', n: '橋邊咖啡', k: 'cafe', near: [280, -50], h: [9, 22], c: 44, seats: 20, tags: ['coffee', 'quiet', 'view'], desc: '平江路上的老房子，二樓的窗對著小河。' },
    { id: 'cafe_cat', n: '貓的天空之城', short: '貓空咖啡', k: 'cafe', near: [280, -330], h: [9.5, 22], c: 40, seats: 18, tags: ['coffee', 'cat', 'cute'], desc: '可以寄明信片給未來的咖啡館，店貓叫團子。' },
    { id: 'cafe_lake', n: '月光碼頭咖啡', k: 'cafe', near: [700, 90], h: [8, 22], c: 50, seats: 24, tags: ['coffee', 'view'], desc: '湖邊的玻璃房子。' },
    { id: 'cafe_book', n: '十全街書店咖啡', k: 'cafe', near: [140, 300], h: [9, 22], c: 44, seats: 20, tags: ['coffee', 'quiet'], desc: '梧桐樹下的小書店。' },
    { id: 'dessert', n: '黃天・糕團店', k: 'dessert', near: [70, -120], h: [8, 21.5], c: 16, seats: 12, tags: ['sweet', 'local'], desc: '青團、定勝糕、桂花糖粥、酒釀圓子。' },
    { id: 'tea', n: '評彈茶館', k: 'tea', near: [420, -190], h: [9.5, 22], c: 68, seats: 30, tags: ['tea', 'quiet', 'music', 'local'], desc: '一杯碧螺春，台上一把三弦一把琵琶。' },
    { id: 'snack', n: '觀前街小吃', k: 'snack', near: [-70, -120], street: [[-130, -120], [130, -120]], h: [15, 23.5], c: 32, seats: 60, tags: ['salty', 'sweet', 'local', 'cheap'], desc: '鮮肉月餅、生煎、海棠糕、梅花糕，一路吃過去。' },
    { id: 'bistro', n: '十全街小酒館', k: 'bistro', near: [280, 300], h: [11.5, 24], c: 118, seats: 28, tags: ['western', 'rich', 'wine'], desc: '梧桐樹底下的露天座。' },
    { id: 'conv1', n: '日月便利・觀前店', short: '日月便利', k: 'conv', near: [-140, -50], c: 15, desc: '24 小時。' }, { id: 'conv2', n: '日月便利・平江店', short: '日月便利', k: 'conv', near: [420, 90], c: 15, desc: '24 小時。' },
    { id: 'conv3', n: '日月便利・山塘店', short: '日月便利', k: 'conv', near: [-560, -750], c: 15, desc: '24 小時。' }, { id: 'conv4', n: '日月便利・湖西店', short: '日月便利', k: 'conv', near: [560, 90], c: 15, desc: '24 小時。' },
    { id: 'book', n: '慢書房', k: 'book', near: [140, -190], h: [9.5, 22], c: 58, tags: ['quiet', 'art'], desc: '老宅裡的獨立書店。' },
    { id: 'record', n: '評彈唱片行', k: 'record', near: [-140, 90], h: [10.5, 21], c: 90, tags: ['music', 'art', 'local'], desc: '評彈、崑曲和老唱片。' },
    { id: 'fashion', n: '蘇繡與旗袍', k: 'fashion', near: [-200, -120], h: [10, 21.5], c: 320, tags: ['style', 'local'], desc: '可以量身訂做的旗袍店。' },
    { id: 'stationery', n: '桃花塢木版年畫', short: '年畫舖', k: 'stationery', near: [-280, -470], h: [9.5, 20.5], c: 60, tags: ['art', 'local'], desc: '木版年畫、信箋和團扇。' },
    { id: 'scent', n: '梔子與白蘭', k: 'scent', near: [140, -50], h: [10.5, 21], c: 150, tags: ['style', 'quiet'], desc: '梔子花和白蘭花調的香。' },
    { id: 'toy', n: '絲綢小舖', k: 'toy', near: [0, -540], h: [9.5, 21], c: 85, tags: ['cute', 'local'], desc: '絲巾、蘇繡小貓和香囊。' },
    { id: 'flower', n: '轉角花店', k: 'flower', near: [-140, 230], h: [9, 20.5], c: 48, tags: ['cute', 'quiet'], desc: '白蘭花用鐵絲串成一對，別在衣襟上。' },
    { id: 'souvenir', n: '平江手信', k: 'souvenir', near: [280, -190], h: [9, 22], c: 45, tags: ['local'], desc: '碧螺春、松子糖、園林明信片。' },
    { id: 'antique', n: '舊物與摺扇', k: 'antique', near: [-420, -330], h: [10, 20], c: 120, tags: ['art', 'quiet'], desc: '舊摺扇、核雕和老花窗。' },
    { id: 'dept', n: '觀前百貨', k: 'dept', near: [-140, -120], h: [10, 22], c: 260, tags: ['style'], desc: '觀前街口的老百貨。' },
    { id: 'mall', n: '湖西商場', k: 'mall', near: [560, -190], h: [10, 22], c: 200, tags: ['style'], desc: '屋頂像一隻展開翅膀的大鳥。' },
    { id: 'post', n: '觀前郵局', k: 'post', near: [70, 20], h: [8.5, 18], desc: '可以蓋園林的風景郵戳。' }
  ]).concat([
    { id: 'pingjiang', n: '平江路', k: 'street', zone: 'pingjiang', look: 'gate', tags: ['walk', 'local', 'history', 'view'], desc: '一條河、一條石板路，兩邊是白牆黑瓦，每隔一段就有一座小石橋。' },
    { id: 'zhuozheng', n: '拙政園', k: 'park', zone: 'zhuozheng', h: [7.5, 17.5], c: 70, tags: ['walk', 'quiet', 'history', 'art'], desc: '一池水，亭子、曲橋、長廊繞著它轉，每走幾步景就不一樣。' },
    { id: 'museum', n: '蘇州博物館', k: 'museum', zone: 'museum', h: [9, 17], tags: ['art', 'quiet', 'history'], desc: '白牆、深灰色的線條，中庭一池水，牆邊一排片石假山。' },
    { id: 'shizilin', n: '獅子林', k: 'park', zone: 'shizilin', h: [7.5, 17.5], c: 40, tags: ['walk', 'history'], desc: '一整園的太湖石假山，鑽進去像走迷宮。' },
    { id: 'xuanmiao', n: '玄妙觀', k: 'landmark', zone: 'xuanmiao', h: [7.5, 17], tags: ['history', 'quiet'], desc: '觀前街北邊的道觀，大殿是重簷的。' },
    { id: 'panmen', n: '盤門', k: 'landmark', zone: 'panmen', h: [7.5, 18], c: 40, look: 'gate', tags: ['history', 'walk', 'view'], desc: '水陸兩道城門並排，旁邊一座高高的石拱橋和一座塔。' },
    { id: 'shantang', n: '七里山塘', short: '山塘街', k: 'street', zone: 'shantang', tags: ['walk', 'local', 'history', 'shop'], desc: '沿河的老街，晚上紅燈籠一排映在水裡。' },
    { id: 'huqiu', n: '虎丘', k: 'deck', zone: 'huqiu', h: [7.5, 18], c: 60, look: 'gate', tags: ['view', 'history'], desc: '小山頂上一座微微歪著的磚塔。' },
    { id: 'liuyuan', n: '留園', k: 'park', zone: 'liuyuan', h: [7.5, 17.5], c: 55, tags: ['walk', 'quiet', 'history'], desc: '長廊繞著水池，花窗一扇一個樣。' },
    { id: 'hanshan', n: '寒山寺', k: 'landmark', zone: 'hanshan', h: [7, 17.5], c: 20, tags: ['history', 'quiet'], desc: '黃牆的寺，門前一條河和一座石拱橋。' },
    { id: 'gate', n: '東方之門', k: 'landmark', zone: 'gate', look: 'gate', tags: ['view'], desc: '兩棟樓在頂上連起來，像一道很大的門，門洞對著湖。' },
    { id: 'jinji', n: '金雞湖', k: 'park', zone: 'jinji', h: [0, 24], look: 'gate', tags: ['walk', 'view'], desc: '很大的一片湖，繞湖是步道，東南角有一座摩天輪。' },
    { id: 'guanqianst', n: '觀前街', k: 'street', lp: [0, -120], street: [[-130, -120], [130, -120]], tags: ['walk', 'shop', 'local'], desc: '古城裡最熱鬧的步行街，老字號一家挨著一家。' },
    { id: 'm_guangji', n: '廣濟南路站', k: 'metro', lp: [-840, 20] }, { id: 'm_yangyu', n: '養育巷站', k: 'metro', lp: [-420, 20] }, { id: 'm_leqiao', n: '樂橋站', k: 'metro', lp: [-140, 20] }, { id: 'm_lindun', n: '臨頓路站', k: 'metro', lp: [140, 20] },
    { id: 'm_xiangmen', n: '相門站', k: 'metro', lp: [420, 20] }, { id: 'm_xinghai', n: '星海廣場站', k: 'metro', lp: [700, 20] }, { id: 'm_times', n: '時代廣場站', k: 'metro', lp: [1260, 20] },
    { id: 'm_beisi', n: '北寺塔站', k: 'metro', lp: [-140, -540] }, { id: 'm_chayuan', n: '察院場站', k: 'metro', lp: [-140, -120] }, { id: 'm_sanyuan', n: '三元坊站', k: 'metro', lp: [-140, 300] }, { id: 'm_nanmen', n: '南門站', k: 'metro', lp: [-140, 720] }, { id: 'm_shantang', n: '山塘街站', k: 'metro', lp: [-840, -820] }
  ]);

  /* ───────── 南京：玄武湖與明城牆、雞鳴寺、紫金山中山陵、新街口、總統府、頤和路、夫子廟秦淮河、老門東、中華門、河西 ───────── */
  var nanjing = {
    id: 'nanjing', name: '南京', en: 'NANJING', country: '中國', lat: 32.06, lng: 118.80, tz: 8, neon: [{ axis: 'x', at: -280, from: -360, to: 200, big: 1 }, { axis: 'z', at: 200, from: -140, to: 280, minTop: 7 }],
    admin: [['玄武區', '玄武湖、紫金山、新街口東', 120, ['玄武湖', '雞鳴寺', '中山陵', '總統府']], ['秦淮區', '夫子廟、老門東、中華門', 130, ['夫子廟', '秦淮河', '老門東', '中華門']], ['鼓樓區', '頤和路、新街口西', 100, ['頤和路', '新街口']], ['建鄴區', '河西新城', 70, []],
      ['雨花臺區', '城南', 50, []], ['棲霞區', '棲霞山', 50, []], ['江寧區', '牛首山', 50, []], ['浦口區', '江北', 40, []], ['六合區', '江北', 30, []], ['溧水區', '城南郊', 30, []], ['高淳區', '固城湖', 30, []]],
    note: '這一版是壓縮還原：北邊玄武湖、東邊紫金山、中間新街口、南邊秦淮河到中華門，西邊是長江。城牆只做了玄武湖南岸和中華門兩段；長江大橋、牛首山、棲霞山都沒有建。',
    meet: '黃昏在秦淮河邊會合', currency: '¥', seed: 20261209, hScale: 0.72, fallbackDistrict: 'gulou',
    bounds: { x0: -1400, x1: 1500, z0: -1200, z1: 1100 }, outer: 2400,
    warp: { rot: -0.05, a1: 12, l1: 1100, p1: 0.2, a2: 6, l2: 480, m2: 900, p2: 0.8, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 26, st: 15, lane: 8.5, ped: 14 },
    water: [[-9999, -9999, -1400, 9999]], riverPath: [[-1540, -1500], [-1580, 0], [-1540, 1400]],
    regions: [{ id: 'city',
      xs: [L(-1400, 'st', '揚子江大道'), L(-1260, 'lane'), L(-1120, 'ave', '江東中路'), L(-980, 'lane'), L(-840, 'st', '虎踞路'), L(-700, 'lane', '寧海路'), L(-560, 'st', '頤和路'), L(-420, 'lane', '上海路'), L(-280, 'ave', '中山路'), L(-140, 'lane', '洪武路'), L(0, 'st', '太平南路'), L(140, 'lane', '長白街'), L(280, 'ave', '龍蟠中路'),
        L(420, 'lane'), L(560, 'st', '苜蓿園大街'), L(700, 'lane'), L(840, 'ave', '陵園路'), L(980, 'lane'), L(1120, 'lane'), L(1260, 'st', '靈谷寺路'), L(1500, 'st')],
      zs: [L(-1200, 'st'), L(-1060, 'lane'), L(-920, 'lane'), L(-780, 'lane'), L(-640, 'ave', '北京東路'), L(-500, 'lane', '雞鳴寺路'), L(-360, 'st', '珠江路'), L(-220, 'lane', '長江路'), L(-80, 'ave', '中山東路'), L(60, 'lane', '淮海路'), L(200, 'st', '建康路'), L(340, 'lane', '貢院街'), L(480, 'st', '升州路'), L(620, 'lane', '剪子巷'), L(760, 'ave', '集慶路'), L(900, 'st', '應天大街'), L(1100, 'st')] }],
    over: [{ axis: 'z', at: 340, from: -140, to: 280, cls: 'ped', name: '貢院街' }],
    commercial: [{ axis: 'x', at: -280, from: -500, to: 340 }, { axis: 'z', at: -80, from: -560, to: 280 }, { axis: 'z', at: 200, from: -280, to: 280 }, { axis: 'z', at: 340, from: -140, to: 280 }, { axis: 'x', at: 0, from: -220, to: 340 }, { axis: 'z', at: -360, from: -560, to: 0 }, { axis: 'z', at: 760, from: -140, to: 280 }],
    leafy: [{ axis: 'x', at: -280, from: -640, to: 760 }, { axis: 'z', at: -80, from: -840, to: 840 }, { axis: 'x', at: 840, from: -640, to: 200 }, { axis: 'z', at: -640, from: -840, to: 840 }, { axis: 'x', at: -560, from: -640, to: -80 }, { axis: 'x', at: -700, from: -640, to: -220 }, { axis: 'z', at: -500, from: -840, to: -280 }, { axis: 'x', at: 280, from: -640, to: 760 }, { axis: 'z', at: -360, from: -840, to: 280 }],
    links: [],
    plan: { views: ['qinhuai', 'xuanwu', 'zhongshan', 'yihelu', 'zhonghuamen'], rainViews: ['zongtong', 'tea'], firstView: 'qinhuai', night: ['gongyuan', 'qinhuai', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'zifeng' },
    climate: { temp: { winter: [0, 8], spring: [10, 20], summer: [25, 34], autumn: [13, 22] }, wx: WX_JIANGNAN },
    home: { look: [0, 0, -50], pos: [-700, 1800, 2400], fov: 30 },
    metro: [{ id: 'L1', name: '1 號線', color: '#8AA6D9', stops: ['m_xuanwumen', 'm_gulou', 'm_zhujiang', 'm_xinjiekou', 'm_sanshanjie', 'm_zhonghuamen'] }, { id: 'L2', name: '2 號線', color: '#D98A8A', stops: ['m_hanzhongmen', 'm_xinjiekou', 'm_daxinggong', 'm_minggugong', 'm_muxuyuan'] }, { id: 'L3', name: '3 號線', color: '#8FBF9A', stops: ['m_jimingsi', 'm_daxinggong', 'm_fuzimiao'] }],
    zones: [
      { id: 'xuanwu', type: 'scene', rect: [-280, -1200, 280, -640], scene: {
        items: [
          { t: 'lake', e: [10, -950, 226, 206, 0.15], boats: 14, gap: 0.07, lamps: 0.11 },
          { t: 'isle', at: [-70, -1010], r: 56, rz: 44, pav: 6, pr: 3.4, trees: 12, kind: 'peach' }, { t: 'isle', at: [80, -1030], r: 44, pav: 4, pr: 3, trees: 10 }, { t: 'isle', at: [-40, -880], r: 50, rz: 40, pav: 8, pr: 3.6, tiers: 2, trees: 12, kind: 'ginkgo' }, { t: 'isle', at: [110, -900], r: 40, rz: 34, trees: 9, kind: 'maple' },
          { t: 'causeway', pts: [[-225.6, -985], [-126, -1010]], w: 7, gap: 12 }, { t: 'causeway', pts: [[-14, -1010], [36, -1030]], w: 7, gap: 12, bridges: [[10, -1020, 14, 'x', 1.4]] }, { t: 'causeway', pts: [[-40, -966], [-40, -920]], w: 7, gap: 12 }, { t: 'causeway', pts: [[10, -880], [70, -900]], w: 7, gap: 12, bridges: [[40, -890, 14, 'x', 1.4]] }, { t: 'causeway', pts: [[-40, -840], [-40, -734]], w: 7, gap: 12, bridges: [[-40, -790, 14, 'z', 1.4]] },
          { t: 'lotus', at: [150, -820], r: 20 }, { t: 'lotus', at: [-150, -860], r: 16 }, { t: 'lotus', at: [140, -1090], r: 14 },
          { t: 'box', q: [-262, -690, -52, -678], y1: 12, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-28, -690, 262, -678], y1: 12, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-52, -690, -28, -678], y0: 6, y1: 12, o: { c: 'grey', st: 'stone', noMap: true }, keep: false },
          { t: 'hall', q: [-56, -692, -24, -676], y: 12, o: { h: 5, dbl: true, c: 'red', rc: 'black', noMap: true, noPlq: true } },
          { t: 'hill', e: [-210, -1150, 50, 34, 16], trees: 40 }, { t: 'pagoda', at: [-210, -1150], y: 'g', r: 3.6, n: 7, o: { c: [228, 190, 96], rc: [96, 100, 104], fh: 3.6, taper: 0.07 } },
          { t: 'boat', at: [-60, -760], ax: 'x', big: 1, c: [150, 96, 70] }, { t: 'boat', at: [20, -752], ax: 'x' }
        ],
        paths: ring(10, -950, 240, 220, 18, 0.15).concat([[-40, -734, -40, -660], [-126, -1010, -14, -1010], [36, -1030, 124, -1030], [-40, -920, -40, -840], [-40, -880, 10, -880], [70, -900, 150, -900], [-126, -1010, -40, -966]]), pw: 3.2, hub: [-40, -734], pos: [10, -950], top: 20,
        spots: [[-40, -734], [-40, -880], [-70, -1010], [80, -1030], [110, -900], [-225.6, -985], [247.3, -914.1]], gates: [['S', -40, -40, -660], ['W', -985, -225.6, -985], ['E', -914, 247.3, -914.1]],
        trees: { n: 150, kinds: ['willow', 'willow', null, 'ginkgo', 'peach'] } } },
      { id: 'zhongshan', type: 'scene', rect: [840, -640, 1260, -80], scene: {
        items: [
          { t: 'hill', e: [1050, -460, 196, 190, 96], top: 26, trees: 1300, kinds: [null, 'pine', 'pine', 'maple'], step: 6, up: [[1050, -236], [1050, -300], [1050, -360], [1050, -420]], upw: 12, stairs: 1 },
          { t: 'hall', q: [1034, -476, 1066, -452], y: 'g', o: { h: 9, c: [236, 234, 228], rc: 'blue', base: [3, 1.2], bay: 5, porch: 's', pd: 2.4 } },
          { t: 'lathe', at: [1050, -496], prof: [[10, 0], [10, 6], [7, 9], [0.05, 10.5]], seg: 16, o: { c: [236, 234, 228] }, keep: false },
          { t: 'hall', q: [1036, -252, 1064, -238], o: { h: 6.5, c: [236, 234, 228], rc: 'blue', open: true, noMap: true, bay: 4.6, base: [1.6, 0.6] } },
          { t: 'hall', q: [1040, -176, 1060, -168], o: { h: 6, gab: true, c: [236, 234, 228], rc: 'blue', open: true, noMap: true, bay: 6.6 } },
          { t: 'strip', pts: [[1050, -110], [1050, -236]], w: 12, c: 'marble', pave: 1 }, { t: 'row', a: [1040, -112], b: [1040, -232], kind: 'pine', gap: 8, h: 8, r: 2.2 }, { t: 'row', a: [1060, -112], b: [1060, -232], kind: 'pine', gap: 8, h: 8, r: 2.2 },
          { t: 'disc', at: [1050, -128], r: 16, c: 'cream', pave: 1 }, { t: 'row', a: [1022, -150], b: [1022, -230], lantern: 1, gap: 20 }, { t: 'row', a: [1078, -150], b: [1078, -230], lantern: 1, gap: 20 }
        ],
        paths: [[1050, -96, 1050, -128], [1050, -128, 1050, -180], [1050, -180, 1050, -236], [1050, -128, 960, -128], [1050, -128, 1140, -128]], pw: 0, hub: [1050, -128], pos: [1050, -460], top: 110,
        spots: [[1050, -420], [1050, -128], [1050, -236], [960, -128], [1140, -128]], gates: [['S', 1050, 1050, -96], ['W', -128, 960, -128], ['E', -128, 1140, -128]], trees: { n: 60, kinds: [null, 'pine', 'maple', 'ginkgo'] } } },
      gardenZone('zongtong', [0, -360, 140, -220], { wall: 'cream', rot: 0.1 }),
      { id: 'fuzimiao', type: 'scene', rect: [-140, 340, 280, 620], scene: { ground: 'walk',
        items: [
          { t: 'water', q: [-126, 478, 266, 502], ax: 'x' },
          { t: 'hall', q: [34, 378, 106, 404], o: { h: 9, dbl: true, c: 'red', rc: [110, 104, 96], base: [3, 1.2], bay: 4.8, porch: 's', pd: 2.6 } }, { t: 'hall', q: [50, 432, 90, 442], o: { h: 5.6, gab: true, c: 'red', rc: [110, 104, 96], open: true, noMap: true, bay: 4.4 } },
          { t: 'hall', q: [0, 392, 16, 430], o: { h: 4.6, gab: true, c: 'red', rc: [110, 104, 96], noPlq: true } }, { t: 'hall', q: [124, 392, 140, 430], o: { h: 4.6, gab: true, c: 'red', rc: [110, 104, 96], noPlq: true } },
          { t: 'wall', q: [16, 512, 124, 512], h: 7, w: 1.4, c: 'red', cap: 'black', lit: 1 }, { t: 'lmglow', at: [70, 508], r: 30, y: 4, n: 8, size: 4, c: [255, 200, 90] },
          { t: 'pagoda', at: [-56, 449.6], r: 3, n: 3, o: { c: 'red', rc: [110, 104, 96], fh: 3.8, taper: 0.1 } },
          { t: 'bridge', at: [-90, 490], len: 34, w: 6, ax: 'z', arc: 2.6 }, { t: 'bridge', at: [210, 490], len: 34, w: 5, ax: 'z', arc: 2.2 },
          { t: 'boat', at: [-20, 490], ax: 'x', big: 1, c: [196, 70, 58] }, { t: 'boat', at: [60, 486], ax: 'x', big: 1, c: [222, 172, 86] }, { t: 'boat', at: [140, 494], ax: 'x', big: 1, c: [196, 70, 58] }, { t: 'boat', at: [240, 488], ax: 'x', c: [86, 72, 60] },
          { t: 'houses', q: [-124, 356, -16, 440], typ: 'jiangnan', sides: { S: true, E: true } }, { t: 'houses', q: [156, 356, 264, 440], typ: 'jiangnan', sides: { S: true, W: true } }, { t: 'houses', q: [-124, 530, 6, 604], typ: 'jiangnan', sides: { N: true } }, { t: 'houses', q: [134, 530, 264, 604], typ: 'jiangnan', sides: { N: true } }, { t: 'houses', q: [30, 546, 110, 604], typ: 'jiangnan', sides: { N: true } },
          { t: 'row', a: [-120, 470], b: [-110, 470], lantern: 1, gap: 10 }, { t: 'row', a: [-64, 472], b: [190, 472], lamp: 1, gap: 30 }, { t: 'row', a: [-50, 474], b: [176, 474], kind: 'willow', gap: 30, h: 6.5, r: 2.2 }, { t: 'row', a: [-60, 508], b: [8, 508], kind: 'willow', gap: 22, h: 6.5, r: 2.2 }, { t: 'row', a: [134, 508], b: [190, 508], kind: 'willow', gap: 22, h: 6.5, r: 2.2 }
        ],
        paths: [[70, 354, 70, 366], [-110, 460, -90, 460], [-90, 460, 70, 460], [70, 460, 210, 460], [210, 460, 250, 460], [70, 460, 70, 448], [-90, 460, -90, 520], [210, 460, 210, 520], [-90, 520, 20, 522], [20, 522, 20, 606], [210, 520, 122, 522], [-8, 366, 70, 366], [70, 366, 148, 366], [-8, 366, -8, 460], [148, 366, 148, 460]],
        pw: 0, hub: [70, 460], pos: [70, 480], top: 16, spots: [[70, 460], [-90, 460], [210, 460], [-90, 520], [210, 520], [70, 448]], gates: [['N', 70, 70, 366], ['S', 20, 20, 606], ['W', 460, -110, 460], ['E', 460, 250, 460]] } },
      { id: 'zhonghuamen', type: 'scene', rect: [-280, 900, 0, 1100], scene: {
        items: [
          { t: 'box', q: [-250, 960, -145, 988], y1: 15, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-135, 960, -30, 988], y1: 15, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-145, 960, -135, 988], y0: 6, y1: 15, o: { c: 'grey', st: 'stone', noMap: true }, keep: false }, { t: 'box', q: [-250, 1004, -145, 1022], y1: 12, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-135, 1004, -30, 1022], y1: 12, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-145, 1004, -135, 1022], y0: 6, y1: 12, o: { c: 'grey', st: 'stone', noMap: true }, keep: false }, { t: 'box', q: [-250, 1040, -145, 1058], y1: 12, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-135, 1040, -30, 1058], y1: 12, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-145, 1040, -135, 1058], y0: 6, y1: 12, o: { c: 'grey', st: 'stone', noMap: true }, keep: false },
          { t: 'box', q: [-250, 990, -238, 1050], y1: 12, o: { c: 'grey', st: 'stone' } }, { t: 'box', q: [-42, 990, -30, 1050], y1: 12, o: { c: 'grey', st: 'stone' } },
          { t: 'hall', q: [-164, 962, -116, 986], y: 15, o: { h: 6, dbl: true, c: 'red', rc: 'black', noMap: true, noPlq: true } },
          { t: 'ramp', q: [-236, 992, -226, 1048], ya: 0.2, yb: 12, c: 'grey' }, { t: 'ramp', q: [-54, 992, -44, 1048], ya: 0.2, yb: 12, c: 'grey' },
          { t: 'water', q: [-266, 1076, -14, 1090], ax: 'x' }, { t: 'bridge', at: [-140, 1083], len: 22, w: 8, ax: 'z', arc: 1.2 },
          { t: 'row', a: [-240, 930], b: [-170, 930], kind: 'ginkgo', gap: 12 }, { t: 'row', a: [-110, 930], b: [-40, 930], kind: 'ginkgo', gap: 12 }, { t: 'row', a: [-220, 944], b: [-60, 944], lantern: 1, gap: 32 }
        ],
        paths: [[-140, 914, -140, 950], [-140, 950, -140, 1000], [-140, 1000, -140, 1040], [-140, 1040, -140, 1072], [-140, 950, -220, 950], [-140, 950, -60, 950]], pw: 0, hub: [-140, 950], pos: [-140, 1010], top: 22, spots: [[-140, 950], [-140, 1000], [-140, 1040], [-220, 950], [-60, 950]], gates: [['N', -140, -140, 914]], trees: { n: 16, kinds: [null, 'ginkgo'] } } },
      { id: 'zifeng', type: 'scene', rect: [-420, -640, -280, -500], scene: { ground: 'plaza',
        items: [{ t: 'frust', at: [-350, -570], a: [24, 24], b: [15, 15], y0: 0.15, y1: 250, o: { st: 'curtain', cl: 'office', c: [150, 176, 190], seed: 3 }, rot: 0.3 }, { t: 'map', q: [-374, -594, -326, -546], top: 250 },
          { t: 'lathe', at: [-350, -570], prof: [[3, 250], [1.4, 290], [0.3, 324]], seg: 8, o: { c: [214, 218, 222] }, keep: false }, { t: 'lmglow', at: [-350, -570], r: 3, y: 300, n: 3, size: 6, c: [255, 120, 100] },
          { t: 'box', q: [-404, -624, -380, -600], y1: 60, o: { st: 'curtain', cl: 'office', c: [150, 176, 190], seed: 5 } }],
        paths: [[-350, -516, -350, -532], [-350, -532, -400, -532], [-350, -532, -300, -532]], pw: 0, hub: [-350, -532], pos: [-350, -570], top: 250, spots: [[-350, -532], [-400, -532], [-300, -532]], gates: [['S', -350, -350, -516]] } }
    ],
    districts: {
      xinjiekou: { name: '新街口', typo: [['tower', 0.6], ['perim', 0.25], ['mid', 0.15]], floors: [6, 10], tower: [24, 46], big: true },
      gulou: { name: '鼓樓', typo: [['slabs', 0.4], ['mid', 0.35], ['perim', 0.25]], floors: [5, 9], tower: [16, 26] },
      yihe: { name: '頤和路', typo: [['villas', 0.8], ['green', 0.2]], floors: [2, 3], tower: [8, 10] },
      qinhuai: { name: '秦淮', typo: [['jiangnan', 0.55], ['rows', 0.2], ['mid', 0.25]], floors: [2, 4], tower: [10, 14], shop: { wall: [236, 234, 228], roof: [80, 84, 90], maxFl: 2 } },
      mendong: { name: '老門東', typo: [['jiangnan', 0.9], ['green', 0.1]], floors: [1, 2], tower: [8, 10] },
      hexi: { name: '河西', typo: [['tower', 0.75], ['slabs', 0.25]], floors: [6, 9], tower: [26, 48], big: true },
      zijin: { name: '紫金山', typo: [['green', 0.6], ['villas', 0.4]], floors: [2, 3], tower: [8, 10] },
      east: { name: '城東', typo: [['slabs', 0.5], ['mid', 0.3], ['villas', 0.2]], floors: [4, 8], tower: [14, 22] }
    },
    district: function (x, z) {
      if (x > 700) return z < 60 ? 'zijin' : 'east';
      if (x < -840) return z > 200 ? 'hexi' : 'gulou';
      if (z > 620 && x > -280 && x < 420) return 'mendong';
      if (z > 200) return 'qinhuai';
      if (x < -420 && z < -220 && z > -640) return 'yihe';
      if (Math.abs(x + 280) < 300 && Math.abs(z + 80) < 300) return 'xinjiekou';
      return 'gulou';
    },
    pois: []
  };
  nanjing.pois = shops(nanjing, [
    { id: 'inn', n: '秦淮・河房客棧', short: '河房客棧', k: 'stay', near: [140, 270], desc: '秦淮河邊的老河房，晚上聽得到槳聲。' },
    { id: 'tangbao', n: '巷口湯包', k: 'breakfast', near: [0, 270], h: [6, 13], c: 18, seats: 14, tags: ['light', 'local', 'cheap'], desc: '一籠湯包配一碗辣油小餛飩。' },
    { id: 'yaxue', n: '老城南・鴨血粉絲', short: '鴨血粉絲', k: 'breakfast', near: [-140, 270], h: [6.5, 21], c: 22, seats: 18, tags: ['salty', 'local', 'cheap'], desc: '鴨血、鴨腸、鴨肝，湯是鴨架熬的。' },
    { id: 'jinling', n: '金陵菜館', k: 'restaurant', near: [-280, 130], h: [11, 21.5], c: 128, seats: 60, tags: ['local', 'rich'], desc: '鹽水鴨、獅子頭、清燉雞孚、蘆蒿炒香干。' },
    { id: 'minguo', n: '民國紅公館', short: '紅公館', k: 'restaurant', near: [-560, -290], h: [11, 21], c: 108, seats: 44, tags: ['local', 'rich', 'quiet'], desc: '老洋房改的餐館，梧桐樹影落在窗上。' },
    { id: 'hefang', n: '秦淮人家', k: 'restaurant', near: [70, 340], h: [11, 22], c: 98, seats: 50, tags: ['local', 'view'], desc: '臨河的二樓，一桌秦淮八絕小吃。' },
    { id: 'noodle', n: '皮肚麵館', k: 'noodle', near: [0, 130], h: [7, 22.5], c: 26, seats: 18, tags: ['salty', 'local', 'cheap'], desc: '一大碗皮肚麵，澆頭堆得像小山。' },
    { id: 'cafe_wutong', n: '梧桐咖啡', k: 'cafe', near: [-560, -430], h: [9, 22], c: 46, seats: 20, tags: ['coffee', 'quiet'], desc: '頤和路上的小洋樓，院子裡一棵老梧桐。' },
    { id: 'cafe_cat', n: '先鋒書店咖啡', short: '書店咖啡', k: 'cafe', near: [-420, -150], h: [9.5, 22], c: 42, seats: 22, tags: ['coffee', 'quiet', 'cat'], desc: '地下車庫改的書店，店貓叫栗子。' },
    { id: 'cafe_lake', n: '湖畔咖啡', k: 'cafe', near: [70, -640], h: [8, 21.5], c: 46, seats: 22, tags: ['coffee', 'view'], desc: '城牆腳下，窗外是玄武湖。' },
    { id: 'cafe_river', n: '河房咖啡', k: 'cafe', near: [210, 340], h: [9, 23], c: 44, seats: 20, tags: ['coffee', 'view'], desc: '窗下就是畫舫來來去去。' },
    { id: 'dessert', n: '蓮湖・糕團店', k: 'dessert', near: [-70, 340], h: [8, 22], c: 16, seats: 12, tags: ['sweet', 'local'], desc: '赤豆元宵、桂花糖芋苗、梅花糕。' },
    { id: 'tea', n: '雨花茶館', k: 'tea', near: [140, 130], h: [9.5, 22], c: 62, seats: 30, tags: ['tea', 'quiet', 'local'], desc: '一杯雨花茶，一碟五香蛋和乾絲。' },
    { id: 'snack', n: '夫子廟小吃', k: 'snack', near: [140, 340], street: [[-130, 340], [270, 340]], h: [15, 24], c: 34, seats: 60, tags: ['salty', 'sweet', 'local', 'cheap'], desc: '牛肉鍋貼、鴨油燒餅、什錦豆腐澇、梅花糕，一路吃過去。' },
    { id: 'bistro', n: '1912 小酒館', k: 'bistro', near: [0, -220], h: [11.5, 24], c: 118, seats: 28, tags: ['western', 'rich', 'wine'], desc: '青磚老樓裡的酒館。' },
    { id: 'conv1', n: '日月便利・新街口店', short: '日月便利', k: 'conv', near: [-280, -10], c: 15, desc: '24 小時。' }, { id: 'conv2', n: '日月便利・夫子廟店', short: '日月便利', k: 'conv', near: [280, 270], c: 15, desc: '24 小時。' },
    { id: 'conv3', n: '日月便利・頤和路店', short: '日月便利', k: 'conv', near: [-560, -150], c: 15, desc: '24 小時。' }, { id: 'conv4', n: '日月便利・陵園路店', short: '日月便利', k: 'conv', near: [840, 10], c: 15, desc: '24 小時。' },
    { id: 'book', n: '先鋒書店', k: 'book', near: [-420, -290], h: [10, 22], c: 58, tags: ['quiet', 'art'], desc: '很長的斜坡走下去，兩邊全是書。' },
    { id: 'record', n: '長江路唱片行', k: 'record', near: [-140, -220], h: [11, 21], c: 90, tags: ['music', 'art'], desc: '可以戴耳機試聽。' },
    { id: 'fashion', n: '新街口選物', k: 'fashion', near: [-280, -150], h: [10.5, 22], c: 240, tags: ['style'], desc: '百貨樓裡的選物店。' },
    { id: 'stationery', n: '十竹齋信箋', k: 'stationery', near: [70, 200], h: [9.5, 20.5], c: 60, tags: ['art', 'local'], desc: '木版水印的信箋和雲錦書籤。' },
    { id: 'scent', n: '梅花與桂', k: 'scent', near: [-140, 130], h: [10.5, 21], c: 150, tags: ['style', 'quiet'], desc: '梅花和桂花調的香。' },
    { id: 'toy', n: '雲錦小舖', k: 'toy', near: [210, 200], h: [9.5, 21], c: 95, tags: ['cute', 'local'], desc: '雲錦小包、絨花和泥人。' },
    { id: 'flower', n: '轉角花店', k: 'flower', near: [-420, -430], h: [9, 20.5], c: 48, tags: ['cute', 'quiet'], desc: '臘梅、梅花和雛菊。' },
    { id: 'souvenir', n: '夫子廟手信', k: 'souvenir', near: [-70, 200], h: [9, 22], c: 45, tags: ['local'], desc: '雨花茶、雨花石、鹽水鴨和明信片。' },
    { id: 'antique', n: '朝天宮舊物', k: 'antique', near: [-560, 200], h: [9.5, 19.5], c: 120, tags: ['art', 'quiet'], desc: '舊書、老郵票、民國的月份牌。' },
    { id: 'dept', n: '新街口百貨', k: 'dept', near: [-280, -80], h: [10, 22], c: 260, tags: ['style'], desc: '十字路口的老百貨。' },
    { id: 'mall', n: '德基・新街口商場', short: '新街口商場', k: 'mall', near: [-210, -80], h: [10, 22], c: 220, tags: ['style'], desc: '很大的商場，頂樓有美術館。' },
    { id: 'post', n: '鼓樓郵局', k: 'post', near: [-280, -430], h: [8.5, 18], desc: '可以蓋城牆的風景郵戳。' }
  ]).concat([
    { id: 'qinhuai', n: '夫子廟・秦淮河', short: '秦淮河', k: 'street', zone: 'fuzimiao', look: 'zifeng', tags: ['walk', 'local', 'history', 'view'], desc: '一條河、一面紅色的大照壁，畫舫掛著燈籠來來去去。' },
    { id: 'xuanwu', n: '玄武湖', k: 'park', zone: 'xuanwu', h: [0, 24], look: 'zifeng', tags: ['walk', 'view', 'quiet'], desc: '湖裡幾個島用堤連起來，南岸是一長段明城牆。' },
    { id: 'jiming', n: '雞鳴寺', k: 'landmark', zone: 'xuanwu', tags: ['history', 'view'], desc: '城牆邊小山上的黃色寶塔，春天山下的櫻花開成一條路。' },
    { id: 'zhongshan', n: '中山陵', k: 'deck', zone: 'zhongshan', h: [7, 17.5], look: 'zifeng', tags: ['view', 'history', 'walk'], desc: '很長很長的石階，最上面是藍色屋頂的祭堂，兩邊全是松樹。' },
    { id: 'zongtong', n: '總統府・煦園', short: '煦園', k: 'park', zone: 'zongtong', h: [8.5, 17.5], c: 35, tags: ['history', 'quiet', 'walk'], desc: '一座江南園林，池子裡停著一艘石舫。' },
    { id: 'zhonghuamen', n: '中華門', k: 'landmark', zone: 'zhonghuamen', h: [8, 20], c: 50, look: 'zifeng', tags: ['history', 'view', 'walk'], desc: '三道甕城一層套一層的大城門，可以沿著馬道走上城牆。' },
    { id: 'zifeng', n: '紫峰大廈', k: 'landmark', zone: 'zifeng', look: 'zifeng', tags: ['view'], desc: '城北最高的樓，頂上一根長長的尖。' },
    { id: 'yihelu', n: '頤和路', k: 'view', lp: [-560, -360], spots: [[-560, -430], [-560, -360], [-560, -290], [-630, -360]], tags: ['walk', 'quiet', 'history'], desc: '黃牆的小洋樓，梧桐樹在頭頂合成一條隧道。' },
    { id: 'gongyuan', n: '貢院街', k: 'street', lp: [70, 340], street: [[-130, 340], [270, 340]], tags: ['walk', 'shop', 'local'], desc: '夫子廟前面的步行街，晚上整條街都是燈籠。' },
    { id: 'laomendong', n: '老門東', k: 'view', lp: [140, 690], spots: [[140, 630], [140, 690], [140, 750]], tags: ['walk', 'local', 'history'], desc: '青磚黛瓦的老巷子，巷口一座石牌坊。' },
    { id: 'm_xuanwumen', n: '玄武門站', k: 'metro', lp: [-280, -920] }, { id: 'm_gulou', n: '鼓樓站', k: 'metro', lp: [-280, -640] }, { id: 'm_zhujiang', n: '珠江路站', k: 'metro', lp: [-280, -360] }, { id: 'm_xinjiekou', n: '新街口站', k: 'metro', lp: [-280, -80] }, { id: 'm_sanshanjie', n: '三山街站', k: 'metro', lp: [-280, 480] }, { id: 'm_zhonghuamen', n: '中華門站', k: 'metro', lp: [-280, 900] },
    { id: 'm_hanzhongmen', n: '漢中門站', k: 'metro', lp: [-840, -80] }, { id: 'm_daxinggong', n: '大行宮站', k: 'metro', lp: [0, -80] }, { id: 'm_minggugong', n: '明故宮站', k: 'metro', lp: [280, -80] }, { id: 'm_muxuyuan', n: '苜蓿園站', k: 'metro', lp: [560, -80] }, { id: 'm_jimingsi', n: '雞鳴寺站', k: 'metro', lp: [0, -640] }, { id: 'm_fuzimiao', n: '夫子廟站', k: 'metro', lp: [0, 200] }
  ]);

  /* ───────── 西安：一整圈城牆、鐘樓鼓樓、回民街、碑林書院門、大雁塔與大唐不夜城、小雁塔、陝西歷史博物館、大明宮、大唐芙蓉園、高新區 ───────── */
  var xian = {
    id: 'xian', name: '西安', en: "XI'AN", country: '中國', lat: 34.26, lng: 108.94, tz: 8, neon: [{ axis: 'z', at: 0, from: -420, to: 420, big: 1 }, { axis: 'x', at: 0, from: 640, to: 920, minTop: 8 }],
    admin: [['碑林區', '城牆內南半、書院門、小雁塔', 120, ['鐘樓', '碑林', '書院門', '永寧門', '小雁塔']], ['蓮湖區', '城牆內西北、回民街', 110, ['鼓樓', '回民街']], ['新城區', '城牆內東北', 80, []], ['雁塔區', '大雁塔、不夜城、博物館、高新', 130, ['大雁塔', '大唐不夜城', '陝西歷史博物館', '大唐芙蓉園']],
      ['未央區', '大明宮、北郊', 80, ['大明宮']], ['灞橋區', '東郊', 40, []], ['長安區', '南郊', 40, []], ['臨潼區', '兵馬俑、華清池', 40, []], ['閻良區', '', 20, []], ['高陵區', '', 20, []], ['鄠邑區', '', 20, []]],
    note: '這一版是壓縮還原：城牆是完整的一圈，但只在東西南北四條大街和南北各兩條街開門洞；城牆上面還不能走。兵馬俑、華清池在城外很遠，沒有建。',
    meet: '黃昏在鐘樓底下會合', currency: '¥', seed: 20261210, hScale: 0.72, freeze: false, fallbackDistrict: 'east',
    bounds: { x0: -1400, x1: 1400, z0: -1100, z1: 1180 }, outer: 2400,
    warp: { rot: 0, a1: 0, l1: 1100, p1: 0, a2: 0, l2: 480, m2: 900, p2: 0, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 26, st: 15, lane: 8.5, ped: 14 },
    water: [], riverPath: [],
    regions: [{ id: 'city',
      xs: [L(-1400, 'st'), L(-1260, 'lane'), L(-1120, 'ave', '太白路'), L(-980, 'lane'), L(-840, 'st', '勞動路'), L(-748, 'st', '環城西路'), L(-700, 'lane', '順城西巷'), L(-560, 'lane', '灑金橋'), L(-420, 'st', '含光路'), L(-280, 'lane', '北院門'), L(-140, 'st', '竹笆市'), L(0, 'ave', '南北大街'), L(140, 'st', '柏樹林'), L(280, 'lane'), L(420, 'st', '和平路'), L(560, 'lane'), L(700, 'lane', '順城東巷'), L(748, 'st', '環城東路'), L(840, 'st'), L(980, 'lane'), L(1120, 'ave', '太乙路'), L(1260, 'lane'), L(1400, 'st')],
      zs: [L(-1100, 'st'), L(-960, 'lane'), L(-820, 'ave', '自強路'), L(-660, 'st', '太華路'), L(-508, 'st', '環城北路'), L(-460, 'lane', '順城北巷'), L(-345, 'lane', '西五路'), L(-230, 'st', '蓮湖路'), L(-115, 'lane', '西羊市'), L(0, 'ave', '東西大街'), L(115, 'lane', '粉巷'), L(230, 'st', '東木頭市'), L(345, 'lane', '書院門'), L(460, 'lane', '順城南巷'), L(508, 'st', '環城南路'), L(640, 'st', '友誼路'), L(780, 'lane'), L(920, 'ave', '小寨路'), L(1060, 'lane'), L(1180, 'st')] }],
    over: [{ axis: 'x', at: -280, from: -345, to: -115, cls: 'ped', name: '北院門・回民街' }, { axis: 'z', at: 345, from: 0, to: 280, cls: 'ped', name: '書院門' }],
    commercial: [{ axis: 'z', at: 0, from: -700, to: 700 }, { axis: 'x', at: 0, from: -460, to: 460 }, { axis: 'x', at: -280, from: -345, to: 0 }, { axis: 'z', at: -115, from: -420, to: -140 }, { axis: 'z', at: 345, from: 0, to: 280 }, { axis: 'x', at: 0, from: 640, to: 920 }, { axis: 'z', at: 920, from: -420, to: 420 }, { axis: 'z', at: 230, from: -420, to: 420 }],
    leafy: [{ axis: 'z', at: 508, from: -748, to: 748 }, { axis: 'z', at: -508, from: -748, to: 748 }, { axis: 'x', at: -748, from: -508, to: 508 }, { axis: 'x', at: 748, from: -508, to: 508 }, { axis: 'x', at: 0, from: 508, to: 1180 }, { axis: 'z', at: 640, from: -840, to: 840 }, { axis: 'z', at: 230, from: -700, to: 700 }],
    links: [],
    plan: { views: ['zhonglou', 'yongning', 'dayanta', 'huimin', 'furong'], rainViews: ['museum', 'tea'], firstView: 'zhonglou', night: ['huimin', 'buyecheng', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'zhonglou' },
    climate: { temp: { winter: [-3, 6], spring: [9, 22], summer: [23, 34], autumn: [9, 20] }, wx: beijing.climate.wx },
    home: { look: [0, 0, 100], pos: [-600, 1800, 2500], fov: 30 },
    metro: [{ id: 'L2', name: '2 號線', color: '#D98A8A', stops: ['m_beidajie', 'm_zhonglou', 'm_yongningmen', 'm_xiaozhai'] }, { id: 'L1', name: '1 號線', color: '#8AA6D9', stops: ['m_sajinqiao', 'm_beidajie', 'm_chaoyangmen'] }, { id: 'L3', name: '3 號線', color: '#C49AD9', stops: ['m_xiaozhai', 'm_dayanta'] }, { id: 'L4', name: '4 號線', color: '#8FBF9A', stops: ['m_daminggong', 'm_heping', 'm_dayanta', 'm_furong'] }],
    zones: wallRing(-700, 700, -460, 460, 48, [-420, 0, 420], [0]).concat([
      { id: 'zhonglou', type: 'scene', rect: [0, -115, 140, 0], scene: { ground: 'plaza',
        items: [
          { t: 'box', q: [44, -84, 96, -32], y1: 8.6, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'hall', q: [50, -78, 90, -38], y: 8.6, o: { h: 7, c: 'red', rc: [74, 104, 92], dbl: true, noMap: true, bay: 4.4, porch: 'nsew', pd: 2.4 } },
          { t: 'frust', at: [70, -58], a: [15, 15], b: [0.3, 0.3], y0: 24.4, y1: 31, o: { c: [74, 104, 92], st: 'glaze' } }, { t: 'lathe', at: [70, -58], prof: [[0.9, 30.6], [1.3, 32], [0.2, 34.4]], seg: 8, o: { c: 'gold' }, keep: false }, { t: 'lmglow', at: [70, -58], r: 30, y: 6, n: 10, size: 6, c: [255, 196, 120] },
          { t: 'row', a: [22, -100], b: [22, -16], planter: 1, gap: 14, fc: [214, 112, 120] }, { t: 'row', a: [120, -100], b: [120, -16], planter: 1, gap: 14, fc: [230, 190, 96] }, { t: 'row', a: [34, -104], b: [108, -104], lantern: 1, gap: 18 }
        ],
        paths: [[70, -12, 30, -18], [30, -18, 30, -98], [30, -98, 110, -98], [110, -98, 110, -18], [110, -18, 70, -12]], pw: 0, hub: [70, -12], pos: [70, -58], top: 34, spots: [[70, -12], [30, -18], [110, -18], [30, -98], [110, -98]], gates: [['S', 70, 70, -12]] } },
      { id: 'gulou', type: 'scene', rect: [-280, -115, -140, 0], scene: { ground: 'plaza',
        items: [
          { t: 'box', q: [-248, -88, -172, -58], y1: 8, o: { c: 'grey', st: 'stone', cl: 'flood' } }, { t: 'box', q: [-218, -88, -202, -58], y0: 0.15, y1: 5, o: { c: 'black', noMap: true }, keep: false },
          { t: 'hall', q: [-244, -86, -176, -60], y: 8, o: { h: 7.5, c: 'red', rc: [86, 88, 92], dbl: true, noMap: true, bay: 4.6, porch: 'ns', pd: 2.2 } }, { t: 'lmglow', at: [-210, -73], r: 34, y: 6, n: 10, size: 6, c: [255, 196, 120] },
          { t: 'row', a: [-262, -30], b: [-158, -30], lantern: 1, gap: 16 }, { t: 'row', a: [-262, -16], b: [-158, -16], kind: 'ginkgo', gap: 15, h: 7, r: 2.3 }
        ],
        paths: [[-210, -12, -210, -40], [-210, -40, -256, -40], [-210, -40, -162, -40], [-256, -40, -256, -100], [-162, -40, -162, -100]], pw: 0, hub: [-210, -40], pos: [-210, -73], top: 26, spots: [[-210, -40], [-256, -40], [-162, -40]], gates: [['S', -210, -210, -12], ['W', -100, -256, -100], ['E', -100, -162, -100]] } },
      { id: 'beilin', type: 'scene', rect: [140, 345, 280, 460], scene: {
        items: [
          { t: 'wall', q: [160, 362, 260, 362], h: 3.2, c: 'red', cap: 'black' }, { t: 'wall', q: [160, 362, 160, 440], h: 3.2, c: 'red', cap: 'black' }, { t: 'wall', q: [260, 362, 260, 440], h: 3.2, c: 'red', cap: 'black' },
          { t: 'hall', q: [186, 372, 234, 388], o: { h: 6, dbl: true, c: 'red', rc: [86, 88, 92], base: [1.6, 0.7], bay: 4.4, porch: 's', pd: 2 } }, { t: 'pav', at: [210, 414], r: 4, n: 8, tiers: 2, rc: 'green' },
          { t: 'hall', q: [168, 396, 180, 432], o: { h: 4, gab: true, c: 'red', rc: [86, 88, 92], open: true, noMap: true, noPlq: true, bay: 3.6 } }, { t: 'hall', q: [240, 396, 252, 432], o: { h: 4, gab: true, c: 'red', rc: [86, 88, 92], open: true, noMap: true, noPlq: true, bay: 3.6 } },
          { t: 'row', a: [192, 440], b: [228, 440], kind: 'pine', gap: 9, h: 7, r: 2 }
        ],
        paths: [[210, 452, 210, 426], [210, 426, 194, 414], [194, 414, 210, 400], [210, 426, 226, 414], [226, 414, 210, 400]], pw: 2.4, pc: 'stone', hub: [210, 426], pos: [210, 400], top: 12, spots: [[210, 426], [194, 414], [226, 414], [210, 400]], gates: [['S', 210, 210, 452]], trees: { n: 14, kinds: [null, 'pine', 'ginkgo'] } } },
      { id: 'dayanta', type: 'scene', rect: [-140, 640, 140, 920], scene: { ground: 'plaza',
        items: [
          { t: 'box', q: [-22, 742, 22, 786], y1: 4.6, o: { c: [186, 160, 124], st: 'stone', cl: 'flood' } }, { t: 'pagoda', at: [0, 764], y: 4.6, r: 12.4, n: 7, o: { seg: 4, c: [198, 164, 122], rc: [150, 126, 100], fh: 6.4, taper: 0.085, st: 'brick', sc: [120, 110, 100] } }, { t: 'lmglow', at: [0, 764], r: 26, y: 8, n: 10, size: 7, c: [255, 200, 120] },
          { t: 'hall', q: [-30, 812, 30, 830], o: { h: 7, dbl: true, c: TANG.c, rc: TANG.rc, base: [2, 0.9], bay: 4.8, porch: 'ns', pd: 2.4 } }, { t: 'hall', q: [-22, 876, 22, 886], o: { h: 5, gab: true, c: TANG.c, rc: TANG.rc, open: true, noMap: true, bay: 4.4 } },
          { t: 'wall', q: [-70, 800, -70, 890], h: 3.2, c: 'red', cap: 'black' }, { t: 'wall', q: [70, 800, 70, 890], h: 3.2, c: 'red', cap: 'black' }, { t: 'wall', q: [-70, 890, -26, 890], h: 3.2, c: 'red', cap: 'black' }, { t: 'wall', q: [26, 890, 70, 890], h: 3.2, c: 'red', cap: 'black' },
          { t: 'water', q: [-36, 664, 36, 724], rim: false }, { t: 'lmglow', at: [0, 694], r: 24, y: 0.8, n: 12, size: 2.6, c: [170, 210, 240] }, { t: 'row', a: [-18, 676], b: [-18, 712], lantern: 1, gap: 12 }, { t: 'row', a: [18, 676], b: [18, 712], lantern: 1, gap: 12 },
          { t: 'row', a: [-100, 664], b: [-100, 900], kind: 'ginkgo', gap: 13 }, { t: 'row', a: [100, 664], b: [100, 900], kind: 'ginkgo', gap: 13 }, { t: 'row', a: [-54, 668], b: [-54, 724], bench: 1, bx: 1, gap: 14 }, { t: 'row', a: [54, 668], b: [54, 724], bench: 1, bx: 1, gap: 14 }, { t: 'row', a: [-118, 670], b: [-118, 900], lamp: 1, gap: 40 }, { t: 'row', a: [118, 670], b: [118, 900], lamp: 1, gap: 40 }
        ],
        paths: [[0, 656, -46, 660], [0, 656, 46, 660], [-46, 660, -46, 734], [46, 660, 46, 734], [-46, 734, 0, 736], [46, 734, 0, 736], [-46, 734, -84, 734], [-84, 734, -84, 904], [46, 734, 84, 734], [84, 734, 84, 904], [-84, 904, 0, 904], [84, 904, 0, 904], [0, 904, 0, 892], [0, 892, 0, 840]],
        pw: 0, hub: [0, 736], pos: [0, 764], top: 60, spots: [[0, 736], [-46, 660], [46, 660], [0, 840], [-84, 734], [84, 734]], gates: [['N', 0, 0, 656], ['S', 0, 0, 904]] } },
      { id: 'buyecheng', type: 'scene', rect: [-140, 920, 140, 1180], scene: { ground: 'plaza',
        items: [
          { t: 'hall', q: [-112, 946, -62, 990], o: { h: 8, dbl: true, c: TANG.c, rc: TANG.rc, base: [1.6, 0.7], bay: 4.8, porch: 'e', pd: 2.4 } }, { t: 'hall', q: [62, 946, 112, 990], o: { h: 8, dbl: true, c: TANG.c, rc: TANG.rc, base: [1.6, 0.7], bay: 4.8, porch: 'w', pd: 2.4 } },
          { t: 'hall', q: [-112, 1010, -62, 1060], o: { h: 9.5, dbl: true, c: TANG.c, rc: TANG.rc, base: [1.6, 0.7], bay: 4.8, porch: 'e', pd: 2.4 } }, { t: 'hall', q: [62, 1010, 112, 1060], o: { h: 9.5, dbl: true, c: TANG.c, rc: TANG.rc, base: [1.6, 0.7], bay: 4.8, porch: 'w', pd: 2.4 } },
          { t: 'hall', q: [-112, 1082, -62, 1150], o: { h: 8, dbl: true, c: TANG.c, rc: TANG.rc, base: [1.6, 0.7], bay: 4.8, porch: 'e', pd: 2.4 } }, { t: 'hall', q: [62, 1082, 112, 1150], o: { h: 8, dbl: true, c: TANG.c, rc: TANG.rc, base: [1.6, 0.7], bay: 4.8, porch: 'w', pd: 2.4 } },
          { t: 'lathe', at: [0, 1000], prof: [[7, 0.15], [7, 1.2], [0.05, 1.2]], seg: 12, o: { c: 'marble' } }, { t: 'lathe', at: [0, 1000], prof: [[1.6, 1.2], [1.2, 4.4], [2.2, 4.8], [0.05, 6.2]], seg: 8, o: { c: [150, 120, 96] }, keep: false },
          { t: 'lathe', at: [0, 1100], prof: [[7, 0.15], [7, 1.2], [0.05, 1.2]], seg: 12, o: { c: 'marble' } }, { t: 'lathe', at: [0, 1100], prof: [[1.6, 1.2], [1.2, 4.4], [2.2, 4.8], [0.05, 6.2]], seg: 8, o: { c: [150, 120, 96] }, keep: false },
          { t: 'row', a: [-40, 940], b: [-40, 1160], lantern: 1, gap: 11 }, { t: 'row', a: [40, 940], b: [40, 1160], lantern: 1, gap: 11 }, { t: 'row', a: [-52, 944], b: [-52, 1160], kind: 'ginkgo', gap: 16, h: 7, r: 2.2 }, { t: 'row', a: [52, 944], b: [52, 1160], kind: 'ginkgo', gap: 16, h: 7, r: 2.2 },
          { t: 'lmglow', at: [0, 1000], r: 8, y: 3, n: 6, size: 5, c: [255, 190, 110] }, { t: 'lmglow', at: [0, 1100], r: 8, y: 3, n: 6, size: 5, c: [255, 190, 110] }, { t: 'glow', at: [-56, 968], y: 5, size: 9, c: [255, 180, 100] }, { t: 'glow', at: [56, 968], y: 5, size: 9, c: [255, 180, 100] }, { t: 'glow', at: [-56, 1035], y: 5, size: 9, c: [255, 180, 100] }, { t: 'glow', at: [56, 1035], y: 5, size: 9, c: [255, 180, 100] }, { t: 'glow', at: [-56, 1116], y: 5, size: 9, c: [255, 180, 100] }, { t: 'glow', at: [56, 1116], y: 5, size: 9, c: [255, 180, 100] }
        ],
        paths: [[-20, 936, -20, 1000], [-20, 1000, -20, 1100], [-20, 1100, -20, 1164], [20, 936, 20, 1000], [20, 1000, 20, 1100], [20, 1100, 20, 1164], [-20, 936, 20, 936], [-20, 1164, 20, 1164], [-20, 1050, 20, 1050]],
        pw: 0, hub: [-20, 1050], pos: [0, 1050], top: 16, spots: [[-20, 1000], [20, 1000], [-20, 1100], [20, 1100], [-20, 1050], [20, 1050]], gates: [['N', -20, -20, 936], ['S', 20, 20, 1164]] } },
      { id: 'xiaoyanta', type: 'scene', rect: [-420, 640, -280, 780], scene: {
        items: [{ t: 'pagoda', at: [-350, 700], r: 5.6, n: 13, o: { seg: 4, c: [176, 150, 118], rc: [140, 120, 98], fh: 2.5, taper: 0.045, st: 'brick', sc: [120, 110, 100] } }, { t: 'hall', q: [-370, 742, -330, 754], o: { h: 5, c: 'red', rc: [86, 88, 92], porch: 's', pd: 2, noPlq: true } },
          { t: 'row', a: [-400, 660], b: [-400, 760], kind: 'pine', gap: 12 }, { t: 'row', a: [-300, 660], b: [-300, 760], kind: 'ginkgo', gap: 12 }, { t: 'lmglow', at: [-350, 700], r: 12, y: 6, n: 6, size: 5, c: [255, 200, 120] }],
        paths: [[-350, 768, -320, 760], [-320, 760, -320, 720], [-320, 720, -350, 716]], pw: 2.4, pc: 'stone', hub: [-320, 760], pos: [-350, 700], top: 44, spots: [[-350, 716], [-320, 760], [-320, 720]], gates: [['S', -350, -350, 768]], trees: { n: 30, kinds: [null, 'pine', 'ginkgo'] } } },
      { id: 'museum', type: 'scene', rect: [-280, 780, -140, 920], scene: { ground: 'plaza',
        items: [{ t: 'hall', q: [-250, 806, -170, 846], o: { h: 10, dbl: true, c: TANG.c, rc: TANG.rc, base: [2.6, 1.1], bay: 5.2, porch: 's', pd: 3 } }, { t: 'hall', q: [-262, 856, -238, 886], o: { h: 6, c: TANG.c, rc: TANG.rc, noPlq: true } }, { t: 'hall', q: [-182, 856, -158, 886], o: { h: 6, c: TANG.c, rc: TANG.rc, noPlq: true } },
          { t: 'row', a: [-228, 892], b: [-192, 892], lantern: 1, gap: 12 }, { t: 'row', a: [-262, 900], b: [-158, 900], kind: 'pine', gap: 13, h: 7, r: 2 }],
        paths: [[-210, 908, -210, 880], [-210, 880, -210, 858]], pw: 0, hub: [-210, 880], pos: [-210, 826], top: 20, spots: [[-210, 880], [-210, 858]], gates: [['S', -210, -210, 908]] } },
      { id: 'daminggong', type: 'scene', rect: [140, -960, 560, -660], scene: {
        items: [
          { t: 'box', q: [200, -700, 330, -684], y1: 10, o: { c: [214, 186, 132], st: 'stone', cl: 'flood' } }, { t: 'box', q: [370, -700, 500, -684], y1: 10, o: { c: [214, 186, 132], st: 'stone', cl: 'flood' } }, { t: 'box', q: [330, -700, 370, -684], y0: 6, y1: 10, o: { c: [214, 186, 132], st: 'stone', noMap: true }, keep: false },
          { t: 'hall', q: [296, -704, 404, -680], y: 10, o: { h: 8, c: TANG.c, rc: TANG.rc, noMap: true, bay: 5, noPlq: true } },
          { t: 'box', q: [280, -900, 420, -850], y1: 3, o: { c: 'stone', st: 'stone' } }, { t: 'hall', q: [300, -892, 400, -858], y: 3, o: { h: 9, dbl: true, c: TANG.c, rc: TANG.rc, noMap: true, bay: 5.2, porch: 's', pd: 3 } },
          { t: 'strip', pts: [[350, -720], [350, -844]], w: 16, c: 'cream', pave: 1 }, { t: 'lake', e: [220, -800, 44, 60, 0.2], kinds: ['willow'], gap: 0.3 }, { t: 'row', a: [336, -724], b: [336, -840], lantern: 1, gap: 24 }, { t: 'row', a: [364, -724], b: [364, -840], lantern: 1, gap: 24 }
        ],
        paths: [[350, -672, 350, -720], [350, -720, 350, -780], [350, -780, 350, -844], [350, -780, 290, -780], [350, -780, 440, -780]], pw: 0, hub: [350, -720], pos: [350, -780], top: 22, spots: [[350, -720], [350, -844], [290, -780], [440, -780]], gates: [['S', 350, 350, -672]], trees: { n: 120, kinds: [null, 'pine', 'ginkgo', 'willow'] } } },
      { id: 'furong', type: 'scene', rect: [280, 920, 700, 1180], scene: {
        items: [
          { t: 'lake', e: [470, 1060, 130, 76, 0.1], boats: 6, gap: 0.12, lamps: 0.2, kinds: ['willow', 'peach'] },
          { t: 'box', q: [436, 944, 544, 972], y1: 5, o: { c: 'stone', st: 'stone', cl: 'flood' } }, { t: 'hall', q: [446, 946, 534, 970], y: 5, o: { h: 9, dbl: true, c: TANG.c, rc: TANG.rc, noMap: true, bay: 5, porch: 's', pd: 2.6 } }, { t: 'hall', q: [470, 950, 510, 966], y: 23, o: { h: 6, c: TANG.c, rc: TANG.rc, noMap: true, noPlq: true } }, { t: 'lmglow', at: [490, 958], r: 40, y: 8, n: 10, size: 7, c: [255, 196, 120] },
          { t: 'isle', at: [440, 1066], r: 18, pav: 6, pr: 3.2, tiers: 2, trees: 6, kind: 'peach' }, { t: 'pav', at: [640, 1060], r: 3.4, n: 8, tiers: 2 }, { t: 'pav', at: [320, 1120], r: 3, n: 4 }, { t: 'hall', q: [600, 1140, 660, 1156], o: { h: 5, gab: true, c: TANG.c, rc: TANG.rc, open: true, noMap: true, bay: 4.4 } }, { t: 'lotus', at: [540, 1080], r: 16 }
        ],
        paths: ring(470, 1060, 144, 90, 14, 0.1).concat([[326.7, 1045.7, 300, 1046]]), pw: 3, hub: [326.7, 1045.7], pos: [470, 1060], top: 30, spots: [[326.7, 1045.7], [613.3, 1074.3], [479, 1149.6], [461, 970.4]], gates: [['W', 1046, 300, 1046], ['E', 1074, 613.3, 1074.3]], trees: { n: 110, kinds: ['willow', null, 'peach', 'ginkgo'] } } }
    ]),
    districts: {
      old: { name: '城牆內', typo: [['hutong', 0.4], ['mid', 0.3], ['perim', 0.3]], floors: [3, 6], tower: [10, 14] },
      center: { name: '鐘樓', typo: [['perim', 0.6], ['mid', 0.4]], floors: [5, 8], tower: [12, 18] },
      huimin: { name: '回坊', typo: [['laozihao', 0.55], ['hutong', 0.45]], floors: [2, 3], tower: [8, 10] },
      shuyuan: { name: '書院門', typo: [['laozihao', 0.5], ['hutong', 0.5]], floors: [2, 3], tower: [8, 10] },
      qujiang: { name: '曲江', typo: [['slabs', 0.4], ['villas', 0.3], ['mid', 0.3]], floors: [4, 8], tower: [14, 24] },
      gaoxin: { name: '高新', typo: [['tower', 0.75], ['slabs', 0.25]], floors: [6, 9], tower: [24, 46], big: true },
      north: { name: '城北', typo: [['slabs', 0.5], ['mid', 0.5]], floors: [5, 9], tower: [16, 26] },
      east: { name: '城東', typo: [['slabs', 0.45], ['mid', 0.35], ['perim', 0.2]], floors: [5, 9], tower: [14, 24] }
    },
    district: function (x, z) {
      if (Math.abs(x) < 700 && Math.abs(z) < 460) {
        if (x > -420 && x < -140 && z > -345 && z < 0) return 'huimin';
        if (x > 0 && x < 420 && z > 230) return 'shuyuan';
        if (Math.abs(x) < 300 && Math.abs(z) < 240) return 'center';
        return 'old';
      }
      if (z > 508) return x < -420 ? 'gaoxin' : 'qujiang';
      if (z < -508) return 'north';
      return 'east';
    },
    pois: []
  };
  xian.pois = shops(xian, [
    { id: 'inn', n: '書院・青磚客棧', short: '青磚客棧', k: 'stay', near: [140, 290], desc: '南門裡的老院子，青磚灰瓦，院裡一棵石榴樹。' },
    { id: 'roujiamo', n: '巷口肉夾饃', k: 'breakfast', near: [140, 170], h: [6.5, 21], c: 16, seats: 14, tags: ['salty', 'local', 'cheap'], desc: '臘汁肉剁碎夾進白吉饃，配一碗涼皮。' },
    { id: 'hulatang', n: '回坊胡辣湯', k: 'breakfast', near: [-420, -170], h: [6, 12.5], c: 14, seats: 16, tags: ['spicy', 'local', 'cheap'], desc: '肉丸胡辣湯，饃掰碎了泡進去。' },
    { id: 'paomo', n: '老孫家・羊肉泡饃', short: '羊肉泡饃', k: 'restaurant', near: [140, 0], h: [10.5, 21.5], c: 58, seats: 50, tags: ['local', 'rich', 'salty'], desc: '饃要自己掰，掰得越小越入味。' },
    { id: 'tangfood', n: '長安・唐風食府', short: '唐風食府', k: 'restaurant', near: [140, 850], h: [11, 21.5], c: 128, seats: 60, tags: ['local', 'rich', 'view'], desc: '葫蘆雞、溫拌腰絲、黃桂柿子餅，窗外是大雁塔。' },
    { id: 'huifang', n: '回坊烤肉', k: 'restaurant', near: [-280, -60], h: [11, 24], c: 78, seats: 44, tags: ['local', 'spicy', 'rich'], desc: '紅柳烤肉一把一把上，配一瓶冰峰。' },
    { id: 'noodle', n: 'biangbiang 麵館', k: 'noodle', near: [0, 170], h: [9.5, 22], c: 24, seats: 20, tags: ['salty', 'spicy', 'local', 'cheap'], desc: '一根麵一碗，熱油往辣子上一潑。' },
    { id: 'cafe_wall', n: '城牆根咖啡', k: 'cafe', near: [70, 460], h: [9, 22], c: 44, seats: 20, tags: ['coffee', 'quiet', 'view'], desc: '順城巷裡的小院，抬頭就是城牆。' },
    { id: 'cafe_cat', n: '書院門書店咖啡', short: '書店咖啡', k: 'cafe', near: [280, 290], h: [9.5, 22], c: 42, seats: 20, tags: ['coffee', 'quiet', 'cat'], desc: '賣宣紙和毛筆的街上，店貓叫墨墨。' },
    { id: 'cafe_ta', n: '雁塔咖啡', k: 'cafe', near: [140, 710], h: [8.5, 22.5], c: 48, seats: 24, tags: ['coffee', 'view'], desc: '露台正對著大雁塔。' },
    { id: 'cafe_cbd', n: '高新咖啡', k: 'cafe', near: [-840, 710], h: [7.5, 21], c: 46, seats: 22, tags: ['coffee', 'sweet'], desc: '辦公樓底下的玻璃盒子。' },
    { id: 'dessert', n: '甑糕與柿子餅', k: 'dessert', near: [-280, -170], h: [8, 23], c: 14, seats: 12, tags: ['sweet', 'local'], desc: '甑糕、黃桂柿子餅、鏡糕、醪糟。' },
    { id: 'tea', n: '茯茶館', k: 'tea', near: [280, 400], h: [9.5, 22], c: 58, seats: 30, tags: ['tea', 'quiet', 'local'], desc: '一壺涇陽茯茶，聽一段秦腔。' },
    { id: 'snack', n: '回民街小吃', k: 'snack', near: [-280, -230], street: [[-280, -335], [-280, -125]], h: [11, 24], c: 34, seats: 60, tags: ['salty', 'sweet', 'spicy', 'local', 'cheap'], desc: '烤肉、灌湯包子、酸梅湯、石榴汁、柿子餅，一路吃過去。' },
    { id: 'bistro', n: '德福巷小酒館', k: 'bistro', near: [-140, 170], h: [12, 24], c: 108, seats: 28, tags: ['western', 'rich', 'wine'], desc: '南門裡一條全是酒吧和咖啡館的巷子。' },
    { id: 'conv1', n: '日月便利・鐘樓店', short: '日月便利', k: 'conv', near: [0, 60], c: 15, desc: '24 小時。' }, { id: 'conv2', n: '日月便利・南門店', short: '日月便利', k: 'conv', near: [0, 400], c: 15, desc: '24 小時。' },
    { id: 'conv3', n: '日月便利・回坊店', short: '日月便利', k: 'conv', near: [-420, -60], c: 15, desc: '24 小時。' }, { id: 'conv4', n: '日月便利・雁塔店', short: '日月便利', k: 'conv', near: [-140, 710], c: 15, desc: '24 小時。' },
    { id: 'book', n: '關中書屋', k: 'book', near: [140, 290], h: [9.5, 22], c: 58, tags: ['quiet', 'art'], desc: '舊書、碑帖和地方志。' },
    { id: 'record', n: '秦腔唱片行', k: 'record', near: [-140, 60], h: [10.5, 21], c: 90, tags: ['music', 'art', 'local'], desc: '秦腔、老搖滾和卡帶。' },
    { id: 'fashion', n: '漢服與唐裝', k: 'fashion', near: [0, 780], h: [10, 22], c: 260, tags: ['style', 'local'], desc: '可以租一身唐裝去不夜城拍照。' },
    { id: 'stationery', n: '書院門・筆墨舖', short: '筆墨舖', k: 'stationery', near: [70, 345], h: [9, 20.5], c: 60, tags: ['art', 'local'], desc: '毛筆、宣紙、拓片和印章。' },
    { id: 'scent', n: '石榴與檀', k: 'scent', near: [140, 60], h: [10.5, 21], c: 150, tags: ['style', 'quiet'], desc: '石榴花和檀香調的香。' },
    { id: 'toy', n: '兵馬俑小舖', k: 'toy', near: [-70, 0], h: [9.5, 21.5], c: 85, tags: ['cute', 'local'], desc: '泥塑小人、皮影和布老虎。' },
    { id: 'flower', n: '轉角花店', k: 'flower', near: [280, 170], h: [9, 20.5], c: 48, tags: ['cute', 'quiet'], desc: '石榴花、月季和雛菊。' },
    { id: 'souvenir', n: '鐘樓手信', k: 'souvenir', near: [70, 0], h: [9, 22], c: 45, tags: ['local'], desc: '皮影、臨潼石榴、城牆明信片。' },
    { id: 'antique', n: '古玩與拓片', k: 'antique', near: [210, 345], h: [9.5, 19.5], c: 120, tags: ['art', 'quiet'], desc: '拓片、瓦當和舊銅錢。' },
    { id: 'dept', n: '鐘樓百貨', k: 'dept', near: [-70, 60], h: [10, 22], c: 260, tags: ['style'], desc: '鐘樓旁邊的老百貨。' },
    { id: 'mall', n: '小寨商場', k: 'mall', near: [-70, 920], h: [10, 22], c: 220, tags: ['style'], desc: '年輕人最多的商圈。' },
    { id: 'post', n: '鐘樓郵局', k: 'post', near: [-140, -60], h: [8.5, 18], desc: '可以蓋鐘樓的風景郵戳。' }
  ]).concat([
    { id: 'zhonglou', n: '鐘樓', k: 'landmark', zone: 'zhonglou', look: 'zhonglou', h: [0, 24], tags: ['history', 'view'], desc: '城正中間的高台樓閣，四條大街從這裡往四個方向出去，晚上整座是金色的。' },
    { id: 'gulou', n: '鼓樓', k: 'landmark', zone: 'gulou', look: 'zhonglou', tags: ['history', 'view'], desc: '跟鐘樓隔一個廣場，樓下的門洞穿過去就是回民街。' },
    { id: 'huimin', n: '回民街', k: 'street', lp: [-280, -230], street: [[-280, -335], [-280, -125]], tags: ['walk', 'shop', 'local'], desc: '整條街都是吃的，烤肉的煙和招牌的燈混在一起。' },
    { id: 'yongning', n: '永寧門・城牆', short: '永寧門', k: 'view', lp: [0, 460], spots: [[0, 400], [-70, 460], [70, 460], [0, 508]], look: 'zhonglou', tags: ['history', 'view', 'walk'], desc: '南門。很高的青磚城牆往兩邊一直延伸出去，城樓晚上掛滿紅燈籠。' },
    { id: 'beilin', n: '碑林', k: 'museum', zone: 'beilin', h: [8.5, 17.5], c: 50, tags: ['history', 'art', 'quiet'], desc: '一屋一屋的石碑，院子裡很安靜。' },
    { id: 'shuyuanmen', n: '書院門', k: 'street', lp: [140, 345], street: [[10, 345], [270, 345]], tags: ['walk', 'shop', 'art', 'local'], desc: '賣筆墨紙硯的老街，路邊有人擺攤寫字。' },
    { id: 'dayanta', n: '大雁塔', k: 'landmark', zone: 'dayanta', look: 'dayanta', tags: ['history', 'view', 'walk'], desc: '四方的磚塔，一層一層往上收；北邊是很大的噴泉廣場。' },
    { id: 'buyecheng', n: '大唐不夜城', k: 'street', zone: 'buyecheng', tags: ['walk', 'shop', 'view'], desc: '大雁塔南邊的步行街，兩邊是唐風的樓，晚上燈全部亮起來。' },
    { id: 'xiaoyanta', n: '小雁塔', k: 'park', zone: 'xiaoyanta', h: [9, 17.5], tags: ['history', 'quiet', 'walk'], desc: '細細高高的密簷磚塔，院子裡都是老樹。' },
    { id: 'museum', n: '陝西歷史博物館', short: '陝歷博', k: 'museum', zone: 'museum', h: [9, 17.5], tags: ['history', 'art'], desc: '唐風的大屋頂，裡面從周秦一路看到唐。' },
    { id: 'daminggong', n: '大明宮遺址', short: '大明宮', k: 'park', zone: 'daminggong', h: [8, 19], tags: ['history', 'walk', 'quiet'], desc: '一座很寬的城門樓，後面是一大片草地和宮殿的台基。' },
    { id: 'furong', n: '大唐芙蓉園', k: 'park', zone: 'furong', h: [9, 22], c: 90, tags: ['walk', 'view'], desc: '一片湖，北岸一座很高的樓，晚上倒影在水裡。' },
    { id: 'm_beidajie', n: '北大街站', k: 'metro', lp: [0, -230] }, { id: 'm_zhonglou', n: '鐘樓站', k: 'metro', lp: [0, 0] }, { id: 'm_yongningmen', n: '永寧門站', k: 'metro', lp: [0, 508] }, { id: 'm_xiaozhai', n: '小寨站', k: 'metro', lp: [0, 920] },
    { id: 'm_sajinqiao', n: '灑金橋站', k: 'metro', lp: [-560, -230] }, { id: 'm_chaoyangmen', n: '朝陽門站', k: 'metro', lp: [840, -230] }, { id: 'm_dayanta', n: '大雁塔站', k: 'metro', lp: [140, 920] }, { id: 'm_daminggong', n: '大明宮站', k: 'metro', lp: [420, -660] }, { id: 'm_heping', n: '和平門站', k: 'metro', lp: [420, 508] }, { id: 'm_furong', n: '大唐芙蓉園站', k: 'metro', lp: [420, 920] }
  ]);

  /* ───────── 成都：天府廣場、人民公園與茶社、寬窄巷子、文殊院、春熙路與太古里、大慈寺、武侯祠與錦里、杜甫草堂、九眼橋與安順廊橋、熊貓基地、電視塔、金融城 ───────── */
  var WX_BASIN = { winter: [['overcast', 34], ['cloudy', 28], ['partly', 14], ['clear', 8], ['drizzle', 12], ['fog', 4]], spring: [['cloudy', 26], ['partly', 22], ['clear', 14], ['overcast', 16], ['drizzle', 14], ['rain', 8]],
    summer: [['cloudy', 20], ['partly', 20], ['clear', 14], ['drizzle', 12], ['rain', 18], ['storm', 16]], autumn: [['overcast', 26], ['cloudy', 26], ['partly', 16], ['clear', 10], ['drizzle', 16], ['rain', 6]] };
  var chengdu = {
    id: 'chengdu', name: '成都', en: 'CHENGDU', country: '中國', lat: 30.66, lng: 104.07, tz: 8, flora: [null, 'ginkgo', 'banyan', 'banyan'], neon: [{ axis: 'x', at: 420, from: -140, to: 140, big: 1 }, { axis: 'z', at: 0, from: 140, to: 700 }],
    admin: [['錦江區', '春熙路、太古里、九眼橋', 120, ['春熙路', '太古里', '大慈寺', '九眼橋']], ['青羊區', '天府廣場、人民公園、寬窄巷子、杜甫草堂、文殊院', 130, ['天府廣場', '人民公園', '寬窄巷子', '文殊院', '杜甫草堂']], ['武侯區', '武侯祠、錦里', 100, ['武侯祠', '錦里']], ['成華區', '熊貓基地、電視塔', 90, ['熊貓基地', '電視塔']],
      ['金牛區', '城北', 50, []], ['高新區', '金融城', 70, ['金融城']], ['天府新區', '興隆湖', 40, []], ['龍泉驛區', '東郊', 30, []], ['雙流區', '機場', 30, []], ['郫都區', '', 20, []], ['溫江區', '', 20, []], ['新都區', '', 20, []]],
    note: '這一版是壓縮還原：中間是天府廣場，一圈一圈往外。錦江只做了九眼橋那一段；都江堰、青城山、三星堆都在城外，沒有建。',
    meet: '黃昏在人民公園的茶社會合', currency: '¥', seed: 20261211, hScale: 0.72, fallbackDistrict: 'north',
    bounds: { x0: -1400, x1: 1400, z0: -1120, z1: 1120 }, outer: 2400,
    warp: { rot: 0.5, a1: 8, l1: 1100, p1: 0.4, a2: 4, l2: 480, m2: 900, p2: 0.2, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 26, st: 15, lane: 8.5, ped: 14 },
    water: [], riverPath: [],
    regions: [{ id: 'city',
      xs: [L(-1400, 'st'), L(-1260, 'lane'), L(-1120, 'ave', '二環路西'), L(-980, 'lane'), L(-840, 'st', '一環路西'), L(-700, 'lane', '下同仁路'), L(-560, 'st', '長順街'), L(-420, 'lane', '小南街'), L(-280, 'st', '東城根街'), L(-140, 'lane'), L(0, 'ave', '人民路'), L(140, 'lane'), L(280, 'st', '紅星路'), L(420, 'lane', '春熙路'), L(560, 'lane', '紗帽街'), L(700, 'st', '東大街'), L(840, 'ave', '一環路東'), L(980, 'lane'), L(1120, 'st', '二環路東'), L(1260, 'lane'), L(1400, 'st')],
      zs: [L(-1120, 'st'), L(-980, 'lane'), L(-840, 'ave', '二環路北'), L(-700, 'lane'), L(-560, 'st', '一環路北'), L(-420, 'lane', '白家塘街'), L(-280, 'st', '文武路'), L(-140, 'lane', '支磯石街'), L(0, 'ave', '蜀都大道'), L(140, 'lane', '祠堂街'), L(280, 'st', '東御街'), L(420, 'lane', '武侯祠大街'), L(560, 'ave', '一環路南'), L(700, 'lane'), L(840, 'st', '二環路南'), L(980, 'lane'), L(1120, 'st')] }],
    over: [{ axis: 'x', at: 420, from: -140, to: 140, cls: 'ped', name: '春熙路' }],
    commercial: [{ axis: 'x', at: 420, from: -280, to: 280 }, { axis: 'z', at: 0, from: -280, to: 840 }, { axis: 'x', at: 280, from: -280, to: 280 }, { axis: 'x', at: 0, from: -280, to: 0 }, { axis: 'x', at: 0, from: 140, to: 840 }, { axis: 'z', at: 280, from: -560, to: 280 }, { axis: 'z', at: -140, from: -840, to: -420 }, { axis: 'z', at: 560, from: -700, to: 420 }],
    leafy: [{ axis: 'x', at: 0, from: -840, to: 1120 }, { axis: 'z', at: 0, from: -840, to: 840 }, { axis: 'z', at: 280, from: -840, to: 280 }, { axis: 'x', at: -560, from: -560, to: 560 }, { axis: 'z', at: -280, from: -840, to: 280 }, { axis: 'x', at: -840, from: -560, to: 560 }],
    links: [],
    plan: { views: ['renmin', 'kuanzhai', 'jiuyan', 'wuhou', 'panda'], rainViews: ['tea', 'wenshu'], firstView: 'renmin', night: ['chunxi', 'jiuyan', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'tvtower' },
    climate: { temp: { winter: [3, 10], spring: [12, 22], summer: [22, 31], autumn: [14, 21] }, wx: WX_BASIN },
    home: { look: [0, 0, 60], pos: [-700, 1800, 2400], fov: 30 },
    metro: [{ id: 'L1', name: '1 號線', color: '#8AA6D9', stops: ['m_wenshu', 'm_luomashi', 'm_tianfu', 'm_jinjiang', 'm_huaxiba', 'm_jrc'] }, { id: 'L2', name: '2 號線', color: '#D9A07A', stops: ['m_tonghuimen', 'm_renmin', 'm_tianfu', 'm_chunxi', 'm_dongmen'] }, { id: 'L3', name: '3 號線', color: '#D98AB0', stops: ['m_gaoshengqiao', 'm_chunxi', 'm_panda'] }],
    zones: [
      { id: 'tianfu', type: 'scene', rect: [-140, 0, 140, 140], scene: { ground: 'plaza',
        items: [
          { t: 'disc', at: [0, 70], r: 34, c: 'water' }, { t: 'lathe', at: [0, 70], prof: [[5, 0.2], [5, 1], [1.2, 1.4], [0.8, 12], [0.05, 12.4]], seg: 12, o: { c: 'marble' } }, { t: 'lathe', at: [0, 70], prof: [[0.3, 12.2], [4.4, 14.6], [4.6, 15], [0.3, 17.4]], seg: 16, o: { c: 'gold', cl: 'flood' }, keep: false }, { t: 'lmglow', at: [0, 70], r: 28, y: 0.8, n: 14, size: 2.6, c: [170, 210, 240] }, { t: 'lmglow', at: [0, 70], r: 5, y: 15, n: 6, size: 5, c: [255, 210, 120] },
          { t: 'row', a: [-112, 22], b: [-112, 120], planter: 1, gap: 14, fc: [214, 112, 120] }, { t: 'row', a: [112, 22], b: [112, 120], planter: 1, gap: 14, fc: [230, 190, 96] }, { t: 'row', a: [-96, 126], b: [96, 126], kind: 'ginkgo', gap: 14, h: 7, r: 2.3 }, { t: 'row', a: [-90, 18], b: [90, 18], lantern: 1, gap: 20 }, { t: 'row', a: [-60, 120], b: [60, 120], bench: 1, gap: 20 }
        ],
        paths: [[0, 16, -50, 30], [-50, 30, -50, 110], [-50, 110, 0, 118], [0, 16, 50, 30], [50, 30, 50, 110], [50, 110, 0, 118], [-126, 70, -50, 70], [50, 70, 126, 70]], pw: 0, hub: [0, 118], pos: [0, 70], top: 18, spots: [[0, 118], [-50, 70], [50, 70], [0, 16]], gates: [['N', 0, 0, 16], ['W', 70, -126, 70], ['E', 70, 126, 70]] } },
      { id: 'renmin', type: 'scene', rect: [-560, 0, -280, 280], scene: {
        items: [
          { t: 'lake', e: [-470, 190, 52, 44, 0.2], boats: 6, gap: 0.3, kinds: ['willow', 'banyan'] }, { t: 'lake', e: [-430, 140, 30, 24, -0.4], willow: false }, { t: 'bridge', at: [-448, 160], len: 12, w: 3, ax: 'x', arc: 1.3 },
          { t: 'hall', q: [-386, 108, -330, 122], o: { h: 4.6, gab: true, c: [150, 96, 70], rc: [90, 92, 96], open: true, noMap: true, bay: 3.8 } }, { t: 'hall', q: [-386, 176, -330, 190], o: { h: 4.6, gab: true, c: [150, 96, 70], rc: [90, 92, 96], open: true, noMap: true, bay: 3.8 } }, { t: 'tables', q: [-388, 124, -328, 174] }, { t: 'tables', q: [-388, 194, -340, 222] },
          { t: 'lathe', at: [-420, 60], prof: [[3.2, 0.15], [3.2, 1.2], [1.3, 1.6], [0.9, 20], [0.05, 23]], seg: 4, o: { c: [176, 170, 160] } }, { t: 'disc', at: [-420, 60], r: 12, c: 'cream', pave: 1 },
          { t: 'pav', at: [-520, 120], r: 3.2, n: 6 }, { t: 'pav', at: [-500, 248], r: 3, n: 4 }, { t: 'rock', at: [-530, 200], r: 3, h: 4 }, { t: 'row', a: [-540, 30], b: [-300, 30], kind: 'ginkgo', gap: 12 }, { t: 'row', a: [-304, 60], b: [-304, 250], kind: 'bamboo', gap: 5, h: 6.5, r: 1.6 }, { t: 'lotus', at: [-480, 196], r: 12 }
        ],
        paths: [[-420, 16, -420, 44], [-420, 44, -400, 60], [-400, 60, -400, 98], [-400, 98, -320, 98], [-400, 98, -400, 232], [-400, 232, -320, 232], [-320, 232, -320, 98], [-400, 232, -470, 250], [-470, 250, -540, 190], [-540, 190, -520, 136], [-520, 136, -440, 100], [-440, 100, -400, 98], [-320, 150, -296, 150]],
        pw: 2.6, hub: [-400, 98], pos: [-420, 150], top: 24, spots: [[-400, 98], [-400, 232], [-320, 232], [-470, 250], [-520, 136], [-420, 44]], gates: [['N', -420, -420, 16], ['E', 150, -296, 150]], trees: { n: 150, kinds: ['banyan', 'ginkgo', null, 'bamboo', 'willow'] } } },
      { id: 'kuanzhai', type: 'scene', rect: [-700, -280, -420, -140], scene: { ground: 'walk',
        items: [
          { t: 'houses', q: [-684, -266, -564, -244], typ: 'laozihao', sides: { S: true } }, { t: 'houses', q: [-556, -266, -436, -244], typ: 'laozihao', sides: { S: true } },
          { t: 'houses', q: [-684, -232, -564, -200], typ: 'yongqing', sides: { N: true, S: true } }, { t: 'houses', q: [-556, -232, -436, -200], typ: 'yongqing', sides: { N: true, S: true } },
          { t: 'houses', q: [-684, -188, -564, -156], typ: 'laozihao', sides: { N: true } }, { t: 'houses', q: [-556, -188, -436, -156], typ: 'laozihao', sides: { N: true } },
          { t: 'row', a: [-676, -238], b: [-444, -238], lantern: 1, gap: 26 }, { t: 'row', a: [-676, -194], b: [-444, -194], lantern: 1, gap: 26 }, { t: 'row', a: [-660, -240.5], b: [-460, -240.5], kind: 'ginkgo', gap: 40, h: 6.5, r: 2 }, { t: 'row', a: [-640, -191.5], b: [-470, -191.5], kind: 'bamboo', gap: 34, h: 6, r: 1.5 },
          { t: 'row', a: [-650, -236], b: [-470, -236], bench: 1, gap: 45 }
        ],
        paths: [[-688, -238, -560, -238], [-560, -238, -432, -238], [-688, -194, -560, -194], [-560, -194, -432, -194], [-560, -238, -560, -194], [-688, -238, -688, -194], [-432, -238, -432, -194], [-560, -194, -560, -150]],
        pw: 0, hub: [-560, -238], pos: [-560, -216], top: 8, spots: [[-560, -238], [-560, -194], [-688, -238], [-432, -194], [-432, -238], [-688, -194]], gates: [['W', -238, -688, -238], ['E', -238, -432, -238], ['S', -560, -560, -150]] } },
      { id: 'wenshu', type: 'scene', rect: [-140, -560, 140, -280], scene: {
        items: [
          { t: 'wall', q: [-110, -300, -14, -300], h: 4, c: 'red', cap: 'black' }, { t: 'wall', q: [14, -300, 110, -300], h: 4, c: 'red', cap: 'black' }, { t: 'wall', q: [-110, -530, -110, -300], h: 4, c: 'red', cap: 'black' }, { t: 'wall', q: [110, -530, 110, -300], h: 4, c: 'red', cap: 'black' },
          { t: 'hall', q: [-14, -308, 14, -294], o: { h: 5, gab: true, c: 'red', rc: [86, 88, 92], open: true, noMap: true, bay: 4.4 } }, { t: 'hall', q: [-30, -356, 30, -338], o: { h: 6.4, dbl: true, c: [150, 70, 58], rc: [86, 88, 92], base: [2, 0.9], bay: 4.6 } },
          { t: 'hall', q: [-38, -430, 38, -404], o: { h: 9.5, dbl: true, c: [150, 70, 58], rc: [86, 88, 92], base: [3, 1.3], bay: 5, porch: 's', pd: 2.6 } }, { t: 'hall', q: [-30, -500, 30, -482], o: { h: 6.8, dbl: true, c: [150, 70, 58], rc: [86, 88, 92], base: [2, 0.9], bay: 4.6 } },
          { t: 'hall', q: [-94, -420, -80, -360], o: { h: 4, gab: true, c: 'red', rc: [86, 88, 92], open: true, noMap: true, noPlq: true, bay: 3.6 } }, { t: 'hall', q: [80, -420, 94, -360], o: { h: 4, gab: true, c: 'red', rc: [86, 88, 92], open: true, noMap: true, noPlq: true, bay: 3.6 } },
          { t: 'pagoda', at: [78, -470], r: 2.4, n: 11, o: { c: [96, 92, 88], rc: [70, 70, 72], fh: 2.2, taper: 0.05, lit: false, st: 'stone' } }, { t: 'lathe', at: [0, -378], prof: [[1.2, 0.15], [0.9, 0.9], [1.5, 1.5], [1.3, 2.1], [0.4, 2.3], [1.6, 3.1], [0.05, 3.9]], seg: 8, o: { c: [120, 108, 86] } },
          { t: 'tables', q: [-96, -350, -64, -312] }, { t: 'row', a: [-60, -322], b: [-60, -520], kind: 'ginkgo', gap: 22, h: 9, r: 3 }, { t: 'row', a: [60, -322], b: [60, -520], kind: 'ginkgo', gap: 22, h: 9, r: 3 }
        ],
        paths: [[0, -288, 0, -322], [0, -322, -48, -322], [-48, -322, -48, -392], [-48, -392, 0, -392], [-48, -392, -48, -456], [-48, -456, 0, -456], [0, -322, 48, -322], [48, -322, 48, -392], [48, -392, 48, -456], [48, -456, 0, -456]],
        pw: 2.6, pc: 'stone', hub: [0, -322], pos: [0, -410], top: 18, spots: [[0, -322], [0, -392], [0, -456], [-48, -392], [48, -456]], gates: [['S', 0, 0, -288]], trees: { n: 60, kinds: ['ginkgo', 'banyan', null, 'bamboo'] } } },
      { id: 'daci', type: 'scene', rect: [560, -140, 700, 0], scene: {
        items: [{ t: 'wall', q: [580, -20, 622, -20], h: 3.6, c: 'red', cap: 'black' }, { t: 'wall', q: [638, -20, 680, -20], h: 3.6, c: 'red', cap: 'black' }, { t: 'hall', q: [622, -26, 638, -14], o: { h: 4.6, gab: true, c: 'red', rc: [86, 88, 92], open: true, noMap: true, bay: 4.2 } },
          { t: 'hall', q: [604, -76, 656, -56], o: { h: 7.5, dbl: true, c: [150, 70, 58], rc: [86, 88, 92], base: [2, 0.9], bay: 4.6, porch: 's', pd: 2.2 } }, { t: 'hall', q: [610, -122, 650, -108], o: { h: 5.6, c: [150, 70, 58], rc: [86, 88, 92], noPlq: true } },
          { t: 'row', a: [588, -36], b: [588, -120], kind: 'ginkgo', gap: 16 }, { t: 'row', a: [672, -36], b: [672, -120], kind: 'ginkgo', gap: 16 }],
        paths: [[630, -8, 630, -34], [630, -34, 630, -48]], pw: 2.4, pc: 'stone', hub: [630, -34], pos: [630, -66], top: 14, spots: [[630, -34], [630, -48]], gates: [['S', 630, 630, -8]], trees: { n: 8 } } },
      { id: 'tvtower', type: 'scene', rect: [980, -140, 1120, 0], scene: { ground: 'plaza',
        items: [{ t: 'lathe', at: [1050, -70], prof: [[16, 0.15], [9, 30], [5.4, 90], [4.4, 180], [5, 196], [14, 204], [15, 212], [11, 220], [4, 224], [2.4, 250], [0.3, 300]], seg: 16, o: { c: [226, 228, 230], map: true } },
          { t: 'lathe', at: [1050, -70], prof: [[15.4, 205], [15.6, 211]], seg: 16, o: { st: 'curtain', cl: 'office', c: [120, 150, 180] }, keep: false }, { t: 'lmglow', at: [1050, -70], r: 15, y: 208, n: 10, size: 7, c: [150, 210, 255] }, { t: 'lmglow', at: [1050, -70], r: 6, y: 120, n: 6, size: 7, c: [255, 140, 190] }, { t: 'lmglow', at: [1050, -70], r: 9, y: 40, n: 6, size: 7, c: [140, 230, 190] },
          { t: 'row', a: [1000, -124], b: [1100, -124], kind: 'ginkgo', gap: 14 }],
        paths: [[1050, -14, 1050, -36], [1050, -36, 1010, -36], [1050, -36, 1090, -36]], pw: 0, hub: [1050, -36], pos: [1050, -70], top: 300, spots: [[1050, -36], [1010, -36], [1090, -36]], gates: [['S', 1050, 1050, -14]] } },
      { id: 'wuhou', type: 'scene', rect: [-700, 420, -420, 700], scene: {
        items: [
          { t: 'wall', q: [-680, 452, -574, 452], h: 4.2, c: 'red', cap: 'black' }, { t: 'wall', q: [-546, 452, -524, 452], h: 4.2, c: 'red', cap: 'black' },
          { t: 'hall', q: [-574, 444, -546, 458], o: { h: 5.2, gab: true, c: 'red', rc: [86, 88, 92], open: true, noMap: true, bay: 4.4 } }, { t: 'hall', q: [-590, 500, -530, 518], o: { h: 6.6, dbl: true, c: [150, 70, 58], rc: [86, 88, 92], base: [2, 0.9], bay: 4.6 } }, { t: 'hall', q: [-596, 560, -524, 584], o: { h: 8.4, dbl: true, c: [150, 70, 58], rc: [86, 88, 92], base: [2.6, 1.1], bay: 5, porch: 'n', pd: 2.4 } },
          { t: 'wall', q: [-660, 620, -660, 684], h: 4.4, c: 'red', cap: 'black' }, { t: 'wall', q: [-650, 620, -650, 684], h: 4.4, c: 'red', cap: 'black' }, { t: 'row', a: [-664, 624], b: [-664, 680], kind: 'bamboo', gap: 3.2, h: 7, r: 1.4 }, { t: 'row', a: [-646, 624], b: [-646, 680], kind: 'bamboo', gap: 3.2, h: 7, r: 1.4 },
          { t: 'hill', e: [-600, 650, 40, 34, 9], trees: 30, kinds: ['pine', null] },
          { t: 'houses', q: [-500, 470, -480, 560], typ: 'laozihao', sides: { E: true } }, { t: 'houses', q: [-456, 470, -436, 560], typ: 'laozihao', sides: { W: true } }, { t: 'houses', q: [-500, 580, -480, 680], typ: 'laozihao', sides: { E: true } }, { t: 'houses', q: [-456, 580, -436, 680], typ: 'laozihao', sides: { W: true } },
          { t: 'row', a: [-468, 476], b: [-468, 676], lantern: 1, gap: 14 }, { t: 'hall', q: [-476, 440, -460, 448], o: { h: 5.4, gab: true, c: [150, 96, 70], rc: [86, 88, 92], open: true, noMap: true, bay: 6 } },
          { t: 'row', a: [-640, 470], b: [-640, 600], kind: 'pine', gap: 14, h: 8, r: 2.2 }, { t: 'row', a: [-516, 470], b: [-516, 600], kind: 'pine', gap: 14, h: 8, r: 2.2 }
        ],
        paths: [[-560, 436, -560, 478], [-560, 478, -612, 478], [-612, 478, -612, 540], [-612, 540, -560, 540], [-560, 540, -560, 552], [-612, 540, -655, 612], [-655, 612, -655, 690], [-560, 478, -510, 478], [-472, 436, -472, 470], [-472, 470, -472, 570], [-472, 570, -472, 684], [-510, 478, -510, 570], [-510, 570, -472, 570]],
        pw: 2.4, pc: 'stone', hub: [-560, 478], pos: [-560, 560], top: 16, spots: [[-560, 478], [-560, 540], [-655, 690], [-472, 570], [-472, 684], [-612, 540]], gates: [['N', -560, -560, 436], ['N', -472, -472, 436]], trees: { n: 50, kinds: ['pine', 'banyan', 'ginkgo', 'bamboo'] } } },
      gardenZone('dufu', [-1260, 0, -980, 280], { rot: 0.4, extra: [{ t: 'hall', q: [-1214, 32, -1186, 48], o: { h: 3.6, gab: true, c: [206, 190, 156], rc: [176, 150, 104], noPlq: true, bay: 3.6 } }, { t: 'row', a: [-1230, 40], b: [-1230, 240], kind: 'bamboo', gap: 3.6, h: 7, r: 1.5 }, { t: 'row', a: [-1224, 100], b: [-1150, 100], kind: 'bamboo', gap: 4, h: 6.5, r: 1.4 }, { t: 'wall', q: [-1150, 236, -1060, 236], h: 3.6, c: 'red', cap: 'black', noMap: true }] }),
      { id: 'jiuyan', type: 'scene', rect: [420, 420, 840, 560], scene: { ground: 'walk',
        items: [
          { t: 'water', q: [434, 478, 826, 508], ax: 'x' },
          { t: 'bridge', at: [520, 493], len: 40, w: 7, ax: 'z', arc: 0.8 }, { t: 'hall', q: [513, 474, 527, 512], y: 0.5, o: { h: 4.6, dbl: true, gab: true, c: [150, 96, 70], rc: [86, 88, 92], open: true, noMap: true, noPlq: true, bay: 4.2 } }, { t: 'lmglow', at: [520, 493], r: 9, y: 4, n: 8, size: 5, c: [255, 190, 110] },
          { t: 'bridge', at: [740, 493], len: 44, w: 10, ax: 'z', arc: 2.2 }, { t: 'lmglow', at: [740, 493], r: 12, y: 2, n: 8, size: 4, c: [255, 210, 150] },
          { t: 'houses', q: [540, 436, 720, 462], typ: 'laozihao', sides: { S: true } }, { t: 'houses', q: [436, 436, 500, 462], typ: 'laozihao', sides: { S: true } }, { t: 'houses', q: [760, 436, 824, 462], typ: 'laozihao', sides: { S: true } },
          { t: 'row', a: [546, 472.5], b: [716, 472.5], lantern: 1, gap: 12 }, { t: 'row', a: [440, 514], b: [500, 514], kind: 'willow', gap: 14, h: 6.5, r: 2.2 }, { t: 'row', a: [546, 514], b: [716, 514], kind: 'willow', gap: 14, h: 6.5, r: 2.2 }, { t: 'row', a: [766, 514], b: [822, 514], kind: 'willow', gap: 14, h: 6.5, r: 2.2 },
          { t: 'row', a: [550, 530], b: [712, 530], bench: 1, gap: 18 }, { t: 'row', a: [546, 536], b: [716, 536], lamp: 1, gap: 34 }, { t: 'tables', q: [556, 538, 600, 548], gap: 3.6 }, { t: 'boat', at: [620, 493], ax: 'x', big: 1, c: [196, 70, 58] }, { t: 'boat', at: [460, 490], ax: 'x', c: [86, 72, 60] }
        ],
        paths: [[436, 468, 520, 468], [520, 468, 740, 468], [740, 468, 824, 468], [520, 468, 520, 522], [740, 468, 740, 522], [436, 522, 520, 522], [520, 522, 740, 522], [740, 522, 824, 522], [630, 522, 630, 546]],
        pw: 0, hub: [520, 468], pos: [630, 493], top: 8, spots: [[520, 468], [740, 468], [520, 522], [740, 522], [630, 522], [630, 468]], gates: [['W', 468, 436, 468], ['E', 468, 824, 468], ['S', 630, 630, 546]] } },
      { id: 'panda', type: 'scene', rect: [840, -1120, 1260, -840], scene: {
        items: [
          { t: 'hill', e: [940, -1020, 40, 34, 5], trees: 6, kinds: ['bamboo'] }, { t: 'panda', at: [940, -1020], n: 4, r: 12 }, { t: 'wall', q: [900, -984, 980, -984], h: 1.3, c: [150, 170, 140], cap: [120, 140, 112], noMap: true },
          { t: 'hill', e: [1060, -1030, 44, 34, 6], trees: 6, kinds: ['bamboo'] }, { t: 'panda', at: [1060, -1030], n: 5, r: 13 }, { t: 'wall', q: [1016, -992, 1104, -992], h: 1.3, c: [150, 170, 140], cap: [120, 140, 112], noMap: true },
          { t: 'panda', at: [1170, -1010], n: 3, r: 10 }, { t: 'wall', q: [1136, -980, 1204, -980], h: 1.3, c: [150, 170, 140], cap: [120, 140, 112], noMap: true }, { t: 'beam', a: [1160, 0.2, -1016], b: [1160, 2.6, -1010], w: 0.25, c: 'wood' }, { t: 'beam', a: [1180, 0.2, -1016], b: [1180, 2.6, -1010], w: 0.25, c: 'wood' }, { t: 'beam', a: [1156, 2.6, -1010], b: [1184, 2.6, -1010], w: 0.3, c: 'wood' },
          { t: 'panda', at: [980, -920], n: 3, r: 9 }, { t: 'wall', q: [950, -896, 1010, -896], h: 1.3, c: [150, 170, 140], cap: [120, 140, 112], noMap: true },
          { t: 'hall', q: [1100, -900, 1160, -876], o: { h: 5, gab: true, c: [206, 190, 156], rc: [110, 132, 104], bay: 4.2, noPlq: true } }, { t: 'lake', e: [1200, -900, 34, 26, 0.3], kinds: ['bamboo', 'willow'], gap: 0.4 },
          { t: 'lathe', at: [1050, -860], prof: [[5.4, 0.15], [5.4, 0.7], [0.05, 0.7]], seg: 16, o: { c: 'marble' }, keep: false }
        ],
        paths: [[1050, -856, 1050, -940], [1050, -940, 1050, -972], [1050, -940, 940, -964], [940, -964, 880, -964], [1050, -940, 1170, -964], [1170, -964, 1230, -964], [1050, -940, 980, -880], [1050, -940, 1130, -910]],
        pw: 3, hub: [1050, -940], pos: [1050, -980], top: 8, spots: [[1050, -972], [940, -964], [1170, -964], [980, -880], [1130, -910], [1050, -940]], gates: [['S', 1050, 1050, -856]], trees: { n: 700, kinds: ['bamboo', 'bamboo', 'bamboo', null, 'ginkgo'], hmin: 6, hmax: 9 } } },
      { id: 'jrc', type: 'scene', rect: [-140, 840, 140, 980], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-100, 870, -56, 914], y1: 158, o: { st: 'curtain', cl: 'flood', c: [120, 150, 190], seed: 1 } }, { t: 'box', q: [56, 870, 100, 914], y1: 158, o: { st: 'curtain', cl: 'flood', c: [120, 150, 190], seed: 2 } },
          { t: 'lmglow', at: [-78, 892], r: 30, y: 150, n: 8, size: 9, c: [120, 190, 255] }, { t: 'lmglow', at: [78, 892], r: 30, y: 150, n: 8, size: 9, c: [255, 150, 200] }, { t: 'lmglow', at: [-78, 892], r: 30, y: 80, n: 8, size: 9, c: [255, 190, 120] }, { t: 'lmglow', at: [78, 892], r: 30, y: 80, n: 8, size: 9, c: [140, 230, 190] },
          { t: 'disc', at: [0, 892], r: 16, c: 'water' }, { t: 'row', a: [-120, 950], b: [120, 950], kind: 'ginkgo', gap: 14 }, { t: 'row', a: [-40, 934], b: [40, 934], planter: 1, gap: 16, fc: [214, 112, 120] }],
        paths: [[0, 966, 0, 924], [0, 924, -40, 924], [0, 924, 40, 924]], pw: 0, hub: [0, 924], pos: [0, 892], top: 158, spots: [[0, 924], [-40, 924], [40, 924]], gates: [['S', 0, 0, 966]] } }
    ],
    districts: {
      center: { name: '市中心', typo: [['perim', 0.4], ['tower', 0.35], ['mid', 0.25]], floors: [6, 10], tower: [20, 36] },
      shaocheng: { name: '少城', typo: [['hutong', 0.35], ['rows', 0.2], ['mid', 0.3], ['perim', 0.15]], floors: [3, 6], tower: [10, 14] },
      chunxi: { name: '春熙路', typo: [['tower', 0.55], ['perim', 0.45]], floors: [6, 10], tower: [24, 44], big: true },
      taikoo: { name: '太古里', typo: [['xintiandi', 0.8], ['perim', 0.2]], floors: [2, 3], tower: [8, 10] },
      wuhou: { name: '武侯', typo: [['slabs', 0.4], ['mid', 0.4], ['perim', 0.2]], floors: [5, 8], tower: [14, 22] },
      gaoxin: { name: '高新', typo: [['tower', 0.8], ['slabs', 0.2]], floors: [6, 9], tower: [26, 50], big: true },
      north: { name: '城北', typo: [['slabs', 0.5], ['mid', 0.35], ['perim', 0.15]], floors: [5, 9], tower: [16, 26] },
      east: { name: '城東', typo: [['slabs', 0.45], ['tower', 0.25], ['mid', 0.3]], floors: [5, 9], tower: [18, 30] },
      west: { name: '浣花溪', typo: [['villas', 0.45], ['slabs', 0.35], ['green', 0.2]], floors: [3, 6], tower: [10, 16] }
    },
    district: function (x, z) {
      if (z > 700) return 'gaoxin';
      if (x > 420 && x < 700 && z > -140 && z < 140) return 'taikoo';
      if (x > 140 && x < 840 && z > -280 && z < 420) return 'chunxi';
      if (x < -280 && x > -840 && z > -420 && z < 280) return 'shaocheng';
      if (x <= -840) return 'west';
      if (Math.abs(x) <= 280 && z > -280 && z < 420) return 'center';
      if (z >= 280) return 'wuhou';
      return x > 700 ? 'east' : 'north';
    },
    pois: []
  };
  chengdu.pois = shops(chengdu, [
    { id: 'inn', n: '少城・竹里客棧', short: '竹里客棧', k: 'stay', near: [-280, -70], desc: '老院子改的旅舍，天井裡種著一叢竹子。' },
    { id: 'chaoshou', n: '巷口抄手', k: 'breakfast', near: [-280, 70], h: [6.5, 14], c: 16, seats: 14, tags: ['spicy', 'local', 'cheap'], desc: '紅油抄手，另外來一碗清湯的解辣。' },
    { id: 'feichang', n: '肥腸粉與鍋盔', short: '肥腸粉', k: 'breakfast', near: [-420, -210], h: [7, 20], c: 18, seats: 16, tags: ['spicy', 'local', 'cheap'], desc: '一碗肥腸粉配一個軍屯鍋盔。' },
    { id: 'hotpot', n: '老碼頭火鍋', k: 'restaurant', near: [280, 70], h: [11, 24], c: 118, seats: 60, tags: ['spicy', 'local', 'rich'], desc: '牛油鍋底，毛肚七上八下，香油蒜泥碟。' },
    { id: 'chuancai', n: '陳記・川菜館', short: '川菜館', k: 'restaurant', near: [-280, 210], h: [11, 21.5], c: 88, seats: 50, tags: ['spicy', 'local', 'rich'], desc: '麻婆豆腐、回鍋肉、夫妻肺片、開水白菜。' },
    { id: 'chuanchuan', n: '玉林串串香', k: 'restaurant', near: [0, 700], h: [16.5, 24], c: 68, seats: 44, tags: ['spicy', 'local', 'cheap'], desc: '一把一把的竹籤，吃完數籤子算錢。' },
    { id: 'noodle', n: '擔擔麵館', k: 'noodle', near: [140, 280], h: [7, 22], c: 16, seats: 18, tags: ['spicy', 'local', 'cheap'], desc: '擔擔麵、甜水麵、鐘水餃，一樣一小碗。' },
    { id: 'cafe_lane', n: '窄巷子咖啡', k: 'cafe', near: [-420, -70], h: [9, 22], c: 44, seats: 20, tags: ['coffee', 'quiet'], desc: '青磚院子裡的咖啡館。' },
    { id: 'cafe_cat', n: '太古里書店咖啡', short: '書店咖啡', k: 'cafe', near: [560, 70], h: [10, 22], c: 46, seats: 22, tags: ['coffee', 'quiet', 'cat'], desc: '地下的大書店，店貓叫花椒。' },
    { id: 'cafe_river', n: '廊橋咖啡', k: 'cafe', near: [560, 420], h: [9, 23], c: 46, seats: 20, tags: ['coffee', 'view'], desc: '窗外就是錦江和廊橋。' },
    { id: 'cafe_cbd', n: '金融城咖啡', k: 'cafe', near: [0, 840], h: [7.5, 21], c: 48, seats: 24, tags: ['coffee', 'sweet'], desc: '雙子塔底下的玻璃盒子。' },
    { id: 'dessert', n: '冰粉與三大炮', k: 'dessert', near: [420, 210], h: [10, 23], c: 12, seats: 12, tags: ['sweet', 'cold', 'local'], desc: '紅糖冰粉、三大炮、涼糕、醪糟湯圓。' },
    { id: 'tea', n: '鶴鳴・老茶社', short: '老茶社', k: 'tea', near: [-280, 140], h: [8, 21], c: 28, seats: 60, tags: ['tea', 'quiet', 'local', 'cheap'], desc: '竹椅子、蓋碗茶，旁邊有人在掏耳朵。' },
    { id: 'snack', n: '春熙路小吃', k: 'snack', near: [420, -70], street: [[420, -130], [420, 130]], h: [11, 24], c: 30, seats: 60, tags: ['spicy', 'sweet', 'local', 'cheap'], desc: '龍抄手、鐘水餃、賴湯圓、缽缽雞、兔頭，一路吃過去。' },
    { id: 'bistro', n: '九眼橋小酒館', k: 'bistro', near: [700, 420], h: [17, 24], c: 108, seats: 28, tags: ['wine', 'music', 'rich'], desc: '河邊一整排酒吧，有人在唱民謠。' },
    { id: 'conv1', n: '日月便利・天府店', short: '日月便利', k: 'conv', near: [140, 0], c: 15, desc: '24 小時。' }, { id: 'conv2', n: '日月便利・少城店', short: '日月便利', k: 'conv', near: [-560, -70], c: 15, desc: '24 小時。' },
    { id: 'conv3', n: '日月便利・春熙店', short: '日月便利', k: 'conv', near: [280, -70], c: 15, desc: '24 小時。' }, { id: 'conv4', n: '日月便利・武侯店', short: '日月便利', k: 'conv', near: [-420, 350], c: 15, desc: '24 小時。' },
    { id: 'book', n: '散花書屋', k: 'book', near: [-560, -210], h: [10, 22], c: 58, tags: ['quiet', 'art'], desc: '巷子裡的老書店。' },
    { id: 'record', n: '小酒館唱片行', k: 'record', near: [140, 700], h: [12, 22], c: 90, tags: ['music', 'art', 'local'], desc: '民謠、搖滾和本地樂隊的 CD。' },
    { id: 'fashion', n: '太古里選物', k: 'fashion', near: [560, -70], h: [10, 22], c: 280, tags: ['style'], desc: '灰瓦小樓裡的選物店。' },
    { id: 'stationery', n: '蜀箋與竹', k: 'stationery', near: [-700, -210], h: [9.5, 21], c: 60, tags: ['art', 'local', 'cute'], desc: '薛濤箋、竹編和蜀繡書籤。' },
    { id: 'scent', n: '花椒與梔子', k: 'scent', near: [420, 70], h: [10.5, 21.5], c: 150, tags: ['style', 'quiet'], desc: '青花椒和梔子花調的香。' },
    { id: 'toy', n: '熊貓郵局小舖', short: '熊貓小舖', k: 'toy', near: [-420, -140], h: [9.5, 22], c: 85, tags: ['cute', 'local'], desc: '熊貓玩偶、熊貓帽子、熊貓明信片。' },
    { id: 'flower', n: '轉角花店', k: 'flower', near: [-140, -280], h: [9, 20.5], c: 48, tags: ['cute', 'quiet'], desc: '梔子花、黃桷蘭串成一串。' },
    { id: 'souvenir', n: '錦里手信', k: 'souvenir', near: [-420, 490], h: [9, 22], c: 45, tags: ['local'], desc: '張飛牛肉、火鍋底料、蜀錦小包、臉譜。' },
    { id: 'antique', n: '送仙橋舊物', k: 'antique', near: [-840, 70], h: [9.5, 19.5], c: 120, tags: ['art', 'quiet'], desc: '舊茶壺、老蓋碗和連環畫。' },
    { id: 'dept', n: '春熙百貨', k: 'dept', near: [280, 0], h: [10, 22], c: 260, tags: ['style'], desc: '春熙路口的老百貨。' },
    { id: 'mall', n: '國金・春熙商場', short: '春熙商場', k: 'mall', near: [350, 0], h: [10, 22], c: 220, tags: ['style'], desc: '樓頂有個大露台。' },
    { id: 'post', n: '少城郵局', k: 'post', near: [-280, -210], h: [8.5, 18], desc: '可以蓋熊貓的風景郵戳。' }
  ]).concat([
    { id: 'tianfu', n: '天府廣場', k: 'park', zone: 'tianfu', h: [0, 24], look: 'tvtower', tags: ['walk', 'view'], desc: '城正中間的廣場，中間一根柱子頂著金色的圓盤，四周是噴泉。' },
    { id: 'renmin', n: '人民公園', k: 'park', zone: 'renmin', h: [6, 22], tags: ['walk', 'quiet', 'tea', 'local'], desc: '湖邊一大片竹椅子的茶社，有人划船、有人唱歌、有人相親。' },
    { id: 'kuanzhai', n: '寬窄巷子', k: 'street', zone: 'kuanzhai', tags: ['walk', 'local', 'history', 'shop'], desc: '三條平行的老巷子，青磚院門一個挨一個。' },
    { id: 'wenshu', n: '文殊院', k: 'landmark', zone: 'wenshu', h: [8, 17.5], tags: ['history', 'quiet', 'tea'], desc: '紅牆裡的寺院，銀杏樹很高，院子裡也有茶座。' },
    { id: 'daci', n: '大慈寺', k: 'landmark', zone: 'daci', h: [8, 17.5], tags: ['history', 'quiet'], desc: '夾在商場中間的老寺，一牆之隔就是太古里。' },
    { id: 'tvtower', n: '電視塔', k: 'deck', zone: 'tvtower', h: [9, 22], c: 98, look: 'tvtower', tags: ['view'], desc: '城東很高的塔，晚上塔身會換顏色。' },
    { id: 'wuhou', n: '武侯祠・錦里', short: '武侯祠', k: 'landmark', zone: 'wuhou', h: [8, 21], c: 50, tags: ['history', 'walk', 'local', 'shop'], desc: '柏樹很深的祠堂，後面一段紅牆夾著竹林的小路；隔壁錦里掛滿紅燈籠。' },
    { id: 'dufu', n: '杜甫草堂', k: 'park', zone: 'dufu', h: [8, 18], c: 50, tags: ['history', 'quiet', 'walk'], desc: '竹林、溪水、一間茅草頂的小屋。' },
    { id: 'jiuyan', n: '九眼橋・安順廊橋', short: '九眼橋', k: 'view', zone: 'jiuyan', look: 'tvtower', tags: ['view', 'walk', 'music'], desc: '錦江上一座帶屋頂的廊橋，晚上整座亮起來，岸邊一排酒吧。' },
    { id: 'panda', n: '熊貓基地', k: 'park', zone: 'panda', h: [7.5, 18], c: 55, tags: ['cute', 'walk', 'quiet'], desc: '很密的竹林裡幾塊草坡，熊貓有的坐著啃竹子，有的趴著睡。' },
    { id: 'jrc', n: '金融城雙塔', k: 'landmark', zone: 'jrc', look: 'jrc', tags: ['view'], desc: '兩棟一樣的樓，晚上整面外牆是會動的燈。' },
    { id: 'chunxi', n: '春熙路', k: 'street', lp: [420, 0], street: [[420, -130], [420, 130]], tags: ['walk', 'shop'], desc: '最熱鬧的步行街，旁邊就是灰瓦小樓的太古里。' },
    { id: 'm_wenshu', n: '文殊院站', k: 'metro', lp: [0, -560] }, { id: 'm_luomashi', n: '騾馬市站', k: 'metro', lp: [0, -280] }, { id: 'm_tianfu', n: '天府廣場站', k: 'metro', lp: [0, 0] }, { id: 'm_jinjiang', n: '錦江賓館站', k: 'metro', lp: [0, 280] }, { id: 'm_huaxiba', n: '華西壩站', k: 'metro', lp: [0, 560] }, { id: 'm_jrc', n: '金融城站', k: 'metro', lp: [0, 840] },
    { id: 'm_tonghuimen', n: '通惠門站', k: 'metro', lp: [-840, 0] }, { id: 'm_renmin', n: '人民公園站', k: 'metro', lp: [-280, 0] }, { id: 'm_chunxi', n: '春熙路站', k: 'metro', lp: [280, 0] }, { id: 'm_dongmen', n: '東門大橋站', k: 'metro', lp: [700, 0] }, { id: 'm_gaoshengqiao', n: '高升橋站', k: 'metro', lp: [-560, 560] }, { id: 'm_panda', n: '熊貓大道站', k: 'metro', lp: [840, -840] }
  ]);

  /* ───────── 青島：紅瓦老城、棧橋、天主教堂、信號山、小魚山、第一海水浴場、八大關與花石樓、中山公園、啤酒博物館、五四廣場、奧帆中心 ───────── */
  var WX_SEA = { winter: [['clear', 40], ['partly', 26], ['cloudy', 18], ['overcast', 8], ['snow', 6], ['fog', 2]], spring: [['clear', 28], ['partly', 26], ['cloudy', 18], ['fog', 12], ['drizzle', 10], ['rain', 6]],
    summer: [['clear', 24], ['partly', 24], ['cloudy', 14], ['fog', 10], ['drizzle', 8], ['rain', 12], ['storm', 8]], autumn: [['clear', 46], ['partly', 28], ['cloudy', 14], ['overcast', 4], ['drizzle', 5], ['rain', 3]] };
  var qingdao = {
    id: 'qingdao', name: '青島', en: 'QINGDAO', country: '中國', lat: 36.07, lng: 120.38, tz: 8, flora: [null, 'plane', 'plane', 'pine'], neon: [{ axis: 'x', at: -840, from: 160, to: 600 }, { axis: 'z', at: 300, from: 700, to: 1260, big: 1 }],
    admin: [['市南區', '老城、棧橋、八大關、五四廣場、奧帆中心', 150, ['棧橋', '天主教堂', '信號山', '八大關', '五四廣場', '奧帆中心']], ['市北區', '啤酒博物館、臺東', 90, ['啤酒博物館']], ['嶗山區', '石老人、嶗山', 60, []], ['李滄區', '', 30, []],
      ['城陽區', '機場舊址', 30, []], ['西海岸新區', '金沙灘', 40, []], ['即墨區', '', 20, []], ['膠州市', '', 20, []], ['平度市', '', 20, []], ['萊西市', '', 20, []]],
    note: '這一版是壓縮還原：南邊整條都是海，從西到東是棧橋、浴場、八大關、五四廣場、奧帆中心。坡道只做了幾座小山；嶗山、金沙灘、石老人都沒有建。海裡還不能游泳、船不能搭。',
    meet: '黃昏在棧橋會合', currency: '¥', seed: 20261212, hScale: 0.72, fallbackDistrict: 'shibei',
    bounds: { x0: -1400, x1: 1400, z0: -1100, z1: 700 }, outer: 2400,
    warp: { rot: 0.04, a1: 12, l1: 1000, p1: 0.6, a2: 7, l2: 430, m2: 900, p2: 1.4, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 24, st: 14, lane: 8.5, ped: 13 },
    water: [[-9999, 700, 9999, 9999]], riverPath: [[-1700, 820], [0, 880], [1700, 820]],
    regions: [{ id: 'city',
      xs: [L(-1400, 'st'), L(-1260, 'lane'), L(-1120, 'st', '太平路西'), L(-980, 'lane', '浙江路'), L(-840, 'lane', '中山路'), L(-700, 'st', '江蘇路'), L(-560, 'lane', '龍山路'), L(-420, 'lane', '魚山路'), L(-280, 'st', '大學路'), L(-140, 'lane', '南海路'), L(0, 'st', '武勝關路'), L(140, 'lane', '韶關路'), L(280, 'lane', '居庸關路'), L(420, 'ave', '延安三路'), L(560, 'lane'), L(700, 'ave', '山東路'), L(840, 'lane'), L(980, 'st', '福州路'), L(1120, 'lane'), L(1260, 'st', '燕兒島路'), L(1400, 'st')],
      zs: [L(-1100, 'st'), L(-960, 'lane'), L(-820, 'st', '遼寧路'), L(-680, 'lane'), L(-540, 'ave', '延安路'), L(-420, 'lane', '登州路'), L(-280, 'st', '延安一路'), L(-140, 'lane'), L(0, 'ave', '熱河路'), L(160, 'st', '德縣路'), L(300, 'ave', '香港路'), L(440, 'lane', '沂水路'), L(600, 'ave', '太平路'), L(700, 'st')] }],
    over: [{ axis: 'x', at: -840, from: 300, to: 600, cls: 'ped', name: '中山路' }],
    commercial: [{ axis: 'x', at: -840, from: 0, to: 600 }, { axis: 'z', at: 300, from: -1120, to: -560 }, { axis: 'z', at: 300, from: 420, to: 1400 }, { axis: 'z', at: 160, from: -1120, to: -700 }, { axis: 'x', at: 700, from: 0, to: 460 }, { axis: 'z', at: -420, from: 280, to: 840 }, { axis: 'z', at: 0, from: 420, to: 1120 }],
    leafy: [{ axis: 'z', at: 600, from: -1120, to: 1400 }, { axis: 'x', at: 0, from: 300, to: 600 }, { axis: 'x', at: 140, from: 300, to: 600 }, { axis: 'x', at: 280, from: 300, to: 600 }, { axis: 'z', at: 440, from: -140, to: 420 }, { axis: 'x', at: -280, from: 0, to: 600 }, { axis: 'x', at: -700, from: 0, to: 600 }, { axis: 'z', at: 300, from: -560, to: 420 }, { axis: 'x', at: -420, from: 160, to: 600 }],
    links: [],
    plan: { views: ['zhanqiao', 'xinhao', 'badaguan', 'wusi', 'marina'], rainViews: ['beer', 'tea'], firstView: 'zhanqiao', night: ['zhongshanlu', 'wusi', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'wusi' },
    climate: { temp: { winter: [-2, 4], spring: [8, 17], summer: [22, 28], autumn: [12, 20] }, wx: WX_SEA },
    home: { look: [0, 0, 200], pos: [-500, 1700, 2500], fov: 30 },
    metro: [{ id: 'L3', name: '3 號線', color: '#8AA6D9', stops: ['m_station', 'm_renminhui', 'm_huiquan', 'm_zhongshanpark', 'm_taipingjiao', 'm_yanan3', 'm_wusi'] }, { id: 'L2', name: '2 號線', color: '#D98A8A', stops: ['m_taidong', 'm_wusi', 'm_fuzhoulu', 'm_yanerdao'] }],
    zones: [
      { id: 'zhanqiao', type: 'scene', rect: [-1120, 600, -700, 700], scene: { ground: 'walk',
        items: [
          { t: 'strip', pts: [[-1104, 684], [-716, 684]], w: 24, c: [226, 208, 168], y: 0.17 },
          { t: 'box', q: [-915, 670, -905, 846], y0: 0, y1: 1.4, o: { c: 'stone', st: 'stone', noMap: true } }, { t: 'lathe', at: [-910, 866], prof: [[22, 0], [22, 1.4], [0.05, 1.4]], seg: 16, o: { c: 'stone', st: 'stone' }, keep: false },
          { t: 'pav', at: [-910, 866], y: 1.4, r: 9, n: 8, tiers: 2, rc: [222, 172, 86], base: 0.6, map: false }, { t: 'lmglow', at: [-910, 866], r: 12, y: 6, n: 8, size: 6, c: [255, 200, 120] },
          { t: 'row', a: [-913.4, 690], b: [-913.4, 840], lamp: 1, gap: 30 }, { t: 'row', a: [-1100, 664], b: [-720, 664], kind: 'pine', gap: 14, h: 7, r: 2.2 }, { t: 'row', a: [-1090, 668], b: [-730, 668], bench: 1, gap: 24 },
          { t: 'sail', at: [-820, 800], ax: 'x' }, { t: 'sail', at: [-1010, 830], ax: 'z', big: 1 }, { t: 'sail', at: [-760, 900], ax: 'x', big: 1 }, { t: 'boat', at: [-980, 760], ax: 'x', big: 1, c: [236, 236, 232] }
        ],
        paths: [[-910, 614, -910, 660], [-910, 660, -910, 760], [-910, 760, -910, 850], [-1100, 660, -910, 660], [-910, 660, -720, 660]], pw: 0, hub: [-910, 660], pos: [-910, 760], top: 12, spots: [[-910, 850], [-910, 660], [-910, 760], [-1100, 660], [-720, 660]], gates: [['N', -910, -910, 614]] } },
      { id: 'cathedral', type: 'scene', rect: [-980, 300, -840, 440], scene: { ground: 'plaza',
        items: [
          { t: 'box', q: [-928, 330, -892, 386], y1: 17, o: { c: [224, 196, 128], st: 'hist', roof: 'gable', rc: [178, 88, 66], rise: 7 } },
          { t: 'box', q: [-934, 384, -916, 402], y1: 30, o: { c: [224, 196, 128], st: 'hist' } }, { t: 'box', q: [-904, 384, -886, 402], y1: 30, o: { c: [224, 196, 128], st: 'hist' } },
          { t: 'frust', at: [-925, 393], a: [9, 9], b: [0.3, 0.3], y0: 30, y1: 52, o: { c: [178, 88, 66], st: 'tile' } }, { t: 'frust', at: [-895, 393], a: [9, 9], b: [0.3, 0.3], y0: 30, y1: 52, o: { c: [178, 88, 66], st: 'tile' } },
          { t: 'box', q: [-916, 388, -904, 400], y1: 22, o: { c: [224, 196, 128], st: 'hist', noMap: true }, keep: false }, { t: 'lmglow', at: [-910, 393], r: 16, y: 20, n: 6, size: 6, c: [255, 210, 150] },
          { t: 'row', a: [-960, 420], b: [-860, 420], lantern: 1, gap: 20 }, { t: 'row', a: [-964, 320], b: [-964, 410], kind: 'plane', gap: 15 }
        ],
        paths: [[-910, 430, -910, 412], [-910, 412, -950, 412], [-910, 412, -870, 412]], pw: 0, hub: [-910, 412], pos: [-910, 370], top: 52, spots: [[-910, 412], [-950, 412], [-870, 412]], gates: [['S', -910, -910, 430]] } },
      { id: 'xinhao', type: 'scene', rect: [-700, 160, -420, 440], scene: {
        items: [
          { t: 'hill', e: [-560, 280, 126, 100, 40], top: 16, trees: 520, kinds: ['pine', null, 'pine', 'maple'], step: 6, up: [[-560, 412], [-600, 372], [-520, 344], [-580, 312], [-560, 296]], stairs: 1 },
          { t: 'dome', at: [-560, 280], y: 'g', r: 6, drum: 4.5, o: { c: [196, 70, 58], cl: 'flood' } }, { t: 'dome', at: [-574, 268], y: 'g', r: 3.4, drum: 3, o: { c: [196, 70, 58] } }, { t: 'dome', at: [-546, 268], y: 'g', r: 3.4, drum: 3, o: { c: [196, 70, 58] } },
          { t: 'box', q: [-476, 384, -440, 420], y1: 12, o: { c: [228, 204, 140], st: 'hist', roof: 'gable', rc: [178, 88, 66], rise: 5 } }, { t: 'frust', at: [-470, 414], a: [5, 5], b: [0.3, 0.3], y0: 12, y1: 24, o: { c: [120, 150, 130], st: 'tile' } }
        ],
        paths: [[-560, 426, -560, 412], [-560, 426, -490, 428], [-560, 426, -640, 426]], hub: [-560, 426], pos: [-560, 280], top: 70, spots: [[-560, 296], [-560, 426], [-490, 428], [-640, 426]], gates: [['S', -560, -560, 426]], trees: { n: 20, kinds: ['pine', 'plane'] } } },
      { id: 'xiaoyushan', type: 'scene', rect: [-420, 440, -280, 600], scene: {
        items: [{ t: 'hill', e: [-350, 516, 58, 62, 22], top: 9, trees: 150, kinds: ['pine', null], up: [[-350, 584], [-376, 556], [-336, 540], [-350, 528]], stairs: 1 }, { t: 'pav', at: [-350, 514], y: 'g', r: 5.4, n: 8, tiers: 3, rc: [120, 150, 130], base: 0.6 }],
        paths: [[-350, 590, -350, 584]], hub: [-350, 590], pos: [-350, 516], top: 44, spots: [[-350, 528], [-350, 590]], gates: [['S', -350, -350, 590]], trees: { n: 6 } } },
      { id: 'beach1', type: 'scene', rect: [-280, 600, 0, 700], scene: { ground: 'walk',
        items: [{ t: 'strip', pts: [[-266, 676], [-14, 676]], w: 44, c: [226, 208, 168], y: 0.17 }, { t: 'tables', q: [-250, 668, -30, 690], gap: 6.5 },
          { t: 'box', q: [-240, 640, -232, 646], y1: 2.6, o: { c: [226, 120, 104], roof: 'gable', rc: 'white', rise: 1, noMap: true } }, { t: 'box', q: [-228, 640, -220, 646], y1: 2.6, o: { c: [240, 196, 110], roof: 'gable', rc: 'white', rise: 1, noMap: true } }, { t: 'box', q: [-216, 640, -208, 646], y1: 2.6, o: { c: [120, 170, 210], roof: 'gable', rc: 'white', rise: 1, noMap: true } }, { t: 'box', q: [-204, 640, -196, 646], y1: 2.6, o: { c: [140, 200, 160], roof: 'gable', rc: 'white', rise: 1, noMap: true } },
          { t: 'row', a: [-266, 626], b: [-14, 626], kind: 'pine', gap: 13, h: 7, r: 2.2 }, { t: 'row', a: [-260, 634], b: [-20, 634], lamp: 1, gap: 36 }, { t: 'sail', at: [-180, 760], ax: 'x' }, { t: 'sail', at: [-70, 790], ax: 'z' }],
        paths: [[-140, 614, -140, 632], [-262, 632, -140, 632], [-140, 632, -18, 632], [-140, 632, -140, 660]], pw: 0, hub: [-140, 632], pos: [-140, 670], top: 4, spots: [[-140, 660], [-262, 632], [-18, 632], [-140, 632]], gates: [['N', -140, -140, 614]] } },
      { id: 'huashi', type: 'scene', rect: [0, 600, 420, 700], scene: {
        items: [{ t: 'strip', pts: [[14, 688], [200, 688]], w: 18, c: [226, 208, 168], y: 0.17 },
          { t: 'box', q: [296, 640, 326, 668], y1: 12, o: { c: [176, 166, 150], st: 'stone' } }, { t: 'lathe', at: [330, 666], prof: [[6, 0.15], [6, 18], [6.8, 18.4], [6.8, 20], [0.05, 20]], seg: 12, o: { c: [176, 166, 150], st: 'stone', map: true } }, { t: 'frust', at: [311, 654], a: [16, 15], b: [4, 2], y0: 12, y1: 17, o: { c: [150, 96, 80], st: 'tile' } }, { t: 'box', q: [300, 632, 322, 640], y1: 5, o: { c: [176, 166, 150], st: 'stone', noMap: true }, keep: false },
          { t: 'rock', at: [370, 684], r: 5, h: 3, n: 4 }, { t: 'rock', at: [250, 690], r: 4, h: 2.4, n: 3 }, { t: 'pav', at: [120, 650], r: 3.2, n: 6 }, { t: 'row', a: [16, 628], b: [404, 628], kind: 'pine', gap: 12, h: 8, r: 2.4 }],
        paths: [[210, 614, 210, 640], [18, 640, 210, 640], [210, 640, 280, 640], [280, 640, 400, 628]], pw: 2.6, hub: [210, 640], pos: [311, 654], top: 22, spots: [[210, 640], [280, 640], [18, 640], [400, 628]], gates: [['N', 210, 210, 614]], trees: { n: 60, kinds: ['pine', 'pine', 'maple', 'peach'] } } },
      { id: 'zspark', type: 'scene', rect: [-140, 0, 280, 300], scene: {
        items: [{ t: 'hill', e: [150, 110, 110, 90, 46], trees: 420, kinds: ['pine', null, 'peach'], step: 6 }, { t: 'lathe', at: [150, 110], prof: [[5, 0], [3, 30], [2.4, 60], [6, 66], [6.4, 72], [2, 76], [0.3, 110]], seg: 12, o: { c: [226, 228, 230] }, keep: false }, { t: 'lmglow', at: [150, 110], r: 6, y: 112, n: 6, size: 7, c: [255, 150, 120] },
          { t: 'lake', e: [-40, 200, 56, 40, 0.2], boats: 4, gap: 0.2, kinds: ['willow', 'peach'] }, { t: 'row', a: [-120, 60], b: [20, 60], kind: 'peach', gap: 8, h: 6, r: 2.2 }, { t: 'row', a: [-120, 72], b: [20, 72], kind: 'peach', gap: 8, h: 6, r: 2.2 }, { t: 'pav', at: [-100, 130], r: 3.2, n: 6 }],
        paths: [[-50, 286, -50, 256], [-50, 256, -110, 200], [-110, 200, -50, 144], [-50, 144, 30, 200], [30, 200, -50, 256], [-50, 144, -50, 66], [-50, 66, -126, 66]], pw: 2.8, hub: [-50, 256], pos: [-50, 200], top: 60, spots: [[-50, 256], [-50, 144], [-50, 66], [-110, 200], [30, 200]], gates: [['S', -50, -50, 286], ['W', 66, -126, 66]], trees: { n: 130, kinds: ['peach', 'plane', 'pine', null] } } },
      { id: 'beer', type: 'scene', rect: [420, -540, 700, -420], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [446, -520, 520, -486], y1: 14, o: { c: [170, 92, 72], st: 'lilong', roof: 'gable', rc: [150, 80, 66], rise: 4 } }, { t: 'box', q: [530, -520, 566, -490], y1: 20, o: { c: [170, 92, 72], st: 'lilong' } }, { t: 'frust', at: [548, -505], a: [10, 8], b: [2, 2], y0: 20, y1: 27, o: { c: [120, 150, 130], st: 'tile' } },
          { t: 'lathe', at: [600, -504], prof: [[7, 0.15], [7, 12], [5, 15], [1.2, 16], [1.2, 19], [0.05, 19.4]], seg: 14, o: { c: [196, 140, 90], cl: 'flood', map: true } }, { t: 'lathe', at: [636, -504], prof: [[6, 0.15], [6, 10], [4, 13], [0.05, 13.6]], seg: 14, o: { c: [196, 140, 90], cl: 'flood', map: true } },
          { t: 'tables', q: [450, -474, 560, -448] }, { t: 'row', a: [446, -444], b: [680, -444], lantern: 1, gap: 14 }, { t: 'lmglow', at: [560, -460], r: 40, y: 3, n: 10, size: 5, c: [255, 190, 110] }],
        paths: [[570, -430, 570, -480], [570, -480, 440, -480], [570, -480, 680, -480]], pw: 0, hub: [570, -480], pos: [540, -500], top: 27, spots: [[570, -480], [440, -480], [680, -480], [570, -440]], gates: [['S', 570, 570, -430]] } },
      { id: 'wusi', type: 'scene', rect: [700, 440, 980, 700], scene: { ground: 'plaza',
        items: [
          { t: 'disc', at: [840, 640], r: 30, c: 'cream', pave: 1 }, { t: 'lathe', at: [840, 640], prof: [[2.2, 0.15], [5.4, 4], [9, 8], [11.5, 13], [12.5, 18], [11.4, 22.5], [8.4, 26], [3, 28.4], [0.05, 29]], seg: 16, o: { c: [206, 62, 52], cl: 'flood' } }, { t: 'lmglow', at: [840, 640], r: 16, y: 6, n: 10, size: 7, c: [255, 120, 90] }, { t: 'lmglow', at: [840, 640], r: 13, y: 18, n: 8, size: 7, c: [255, 120, 90] },
          { t: 'strip', pts: [[840, 470], [840, 600]], w: 30, c: 'water', y: 0.2 }, { t: 'row', a: [820, 474], b: [820, 596], lantern: 1, gap: 14 }, { t: 'row', a: [860, 474], b: [860, 596], lantern: 1, gap: 14 },
          { t: 'row', a: [720, 474], b: [720, 660], kind: 'pine', gap: 13 }, { t: 'row', a: [960, 474], b: [960, 660], kind: 'pine', gap: 13 }, { t: 'row', a: [730, 686], b: [950, 686], lamp: 1, gap: 30 }, { t: 'row', a: [740, 682], b: [940, 682], bench: 1, gap: 20 },
          { t: 'row', a: [752, 480], b: [752, 600], planter: 1, gap: 16, fc: [214, 112, 120] }, { t: 'row', a: [928, 480], b: [928, 600], planter: 1, gap: 16, fc: [230, 190, 96] }, { t: 'sail', at: [780, 790], ax: 'x', big: 1 }, { t: 'sail', at: [900, 830], ax: 'z' }
        ],
        paths: [[800, 456, 800, 610], [800, 610, 800, 680], [880, 456, 880, 610], [880, 610, 880, 680], [800, 456, 880, 456], [800, 680, 880, 680], [800, 680, 716, 680], [880, 680, 964, 680], [800, 610, 880, 610]],
        pw: 0, hub: [800, 610], pos: [840, 640], top: 30, spots: [[800, 680], [880, 680], [800, 610], [880, 610], [716, 680], [964, 680]], gates: [['N', 800, 800, 456], ['W', 680, 716, 680], ['E', 680, 964, 680]] } },
      { id: 'marina', type: 'scene', rect: [980, 600, 1400, 700], scene: { ground: 'walk',
        items: [
          { t: 'box', q: [1040, 690, 1048, 800], y0: 0, y1: 0.9, o: { c: 'stone', noMap: true } }, { t: 'box', q: [1120, 690, 1128, 800], y0: 0, y1: 0.9, o: { c: 'stone', noMap: true } }, { t: 'box', q: [1200, 690, 1208, 800], y0: 0, y1: 0.9, o: { c: 'stone', noMap: true } }, { t: 'box', q: [1290, 690, 1300, 880], y0: 0, y1: 1.4, o: { c: 'stone', st: 'stone', noMap: true } },
          { t: 'lathe', at: [1295, 884], prof: [[2.6, 1.4], [1.8, 12], [2.6, 12.4], [2.6, 14], [1.2, 14.4], [0.05, 16.4]], seg: 10, o: { c: [240, 240, 236] }, keep: false }, { t: 'lmglow', at: [1295, 884], r: 1.5, y: 13.4, n: 4, size: 8, c: [255, 240, 200] },
          { t: 'sail', at: [1062, 720], ax: 'z', sail: false }, { t: 'sail', at: [1062, 750], ax: 'z', big: 1 }, { t: 'sail', at: [1062, 780], ax: 'z', sail: false }, { t: 'sail', at: [1026, 735], ax: 'z', sail: false }, { t: 'sail', at: [1026, 770], ax: 'z', big: 1, sail: false },
          { t: 'sail', at: [1142, 720], ax: 'z', big: 1, sail: false }, { t: 'sail', at: [1142, 752], ax: 'z', sail: false }, { t: 'sail', at: [1142, 784], ax: 'z' }, { t: 'sail', at: [1106, 730], ax: 'z', sail: false }, { t: 'sail', at: [1106, 768], ax: 'z', big: 1, sail: false },
          { t: 'sail', at: [1222, 724], ax: 'z', sail: false }, { t: 'sail', at: [1222, 760], ax: 'z', big: 1 }, { t: 'sail', at: [1186, 740], ax: 'z', big: 1, sail: false }, { t: 'sail', at: [1186, 780], ax: 'z', sail: false }, { t: 'sail', at: [1340, 860], ax: 'x', big: 1 }, { t: 'sail', at: [1150, 900], ax: 'x', big: 1 },
          { t: 'lathe', at: [1360, 650], prof: [[10, 0.15], [10, 5], [0.05, 9]], seg: 14, o: { st: 'curtain', cl: 'flood', c: [206, 214, 222], map: true } },
          { t: 'row', a: [1000, 626], b: [1320, 626], kind: 'pine', gap: 14, h: 7, r: 2.2 }, { t: 'row', a: [1004, 676], b: [1280, 676], lamp: 1, gap: 30 }, { t: 'row', a: [1010, 672], b: [1270, 672], bench: 1, gap: 26 }
        ],
        paths: [[1190, 614, 1190, 660], [996, 660, 1190, 660], [1190, 660, 1295, 660], [1295, 660, 1295, 780], [1295, 780, 1295, 870]], pw: 0, hub: [1190, 660], pos: [1160, 740], top: 16, spots: [[1190, 660], [1295, 870], [996, 660], [1295, 780]], gates: [['N', 1190, 1190, 614], ['W', 660, 996, 660]] } }
    ],
    districts: {
      oldtown: { name: '老城', typo: [['redroof', 0.85], ['green', 0.15]], floors: [2, 4], tower: [8, 12] },
      badaguan: { name: '八大關', typo: [['villas', 0.55], ['redroof', 0.25], ['green', 0.2]], floors: [2, 3], tower: [8, 10] },
      cbd: { name: '香港路', typo: [['tower', 0.8], ['perim', 0.2]], floors: [6, 9], tower: [26, 50], big: true },
      shibei: { name: '市北', typo: [['slabs', 0.4], ['mid', 0.35], ['redroof', 0.25]], floors: [4, 8], tower: [14, 24] },
      taidong: { name: '臺東', typo: [['perim', 0.5], ['mid', 0.5]], floors: [5, 8], tower: [14, 22] },
      laoshan: { name: '東部', typo: [['tower', 0.45], ['slabs', 0.55]], floors: [6, 10], tower: [22, 40] }
    },
    district: function (x, z) {
      if (x < -280 && z > -140) return 'oldtown';
      if (x < 420 && z > 300) return 'badaguan';
      if (x >= 420 && z > 0) return x > 1120 ? 'laoshan' : 'cbd';
      if (x >= 140 && z > -560 && z <= 0) return 'taidong';
      if (x < 420 && z > 0) return 'badaguan';
      return 'shibei';
    },
    pois: []
  };
  qingdao.pois = shops(qingdao, [
    { id: 'inn', n: '魚山・紅瓦客棧', short: '紅瓦客棧', k: 'stay', near: [-420, 370], desc: '半山坡上的老洋房，從露台看得到海。' },
    { id: 'baozi', n: '巷口鮁魚水餃', k: 'breakfast', near: [-560, 440], h: [6.5, 14], c: 22, seats: 14, tags: ['salty', 'local'], desc: '鮁魚餡的水餃，配一碗甜沫。' },
    { id: 'huoshao', n: '劈柴院火燒', k: 'breakfast', near: [-840, 230], h: [6, 13], c: 12, seats: 12, tags: ['salty', 'local', 'cheap'], desc: '剛出爐的肉火燒和一碗豆腐腦。' },
    { id: 'seafood', n: '船歌・海鮮館', short: '海鮮館', k: 'restaurant', near: [-700, 520], h: [11, 21.5], c: 138, seats: 60, tags: ['local', 'rich', 'view'], desc: '辣炒蛤蜊、蒸海腸、鮁魚水餃、一紮原漿啤酒。' },
    { id: 'bbq', n: '臺東燒烤', k: 'restaurant', near: [420, -350], h: [16, 24], c: 78, seats: 44, tags: ['local', 'spicy', 'rich'], desc: '烤魷魚、烤肉串，啤酒用塑膠袋裝。' },
    { id: 'villa', n: '八大關・小洋樓餐廳', short: '洋樓餐廳', k: 'restaurant', near: [140, 370], h: [11, 21], c: 128, seats: 40, tags: ['western', 'rich', 'quiet'], desc: '老別墅改的餐廳，院子裡一棵雪松。' },
    { id: 'noodle', n: '海鮮疙瘩湯', k: 'noodle', near: [-280, 370], h: [7, 21.5], c: 24, seats: 18, tags: ['salty', 'local', 'cheap'], desc: '蛤蜊和蝦煮的麵疙瘩。' },
    { id: 'cafe_hill', n: '大學路咖啡', k: 'cafe', near: [-280, 230], h: [9, 22], c: 44, seats: 20, tags: ['coffee', 'quiet'], desc: '轉角紅牆的小咖啡館。' },
    { id: 'cafe_cat', n: '魚山書店咖啡', short: '書店咖啡', k: 'cafe', near: [-420, 520], h: [9.5, 22], c: 42, seats: 20, tags: ['coffee', 'quiet', 'cat'], desc: '老洋房裡的書店，店貓叫蛤蜊。' },
    { id: 'cafe_sea', n: '海邊咖啡', k: 'cafe', near: [70, 600], h: [8.5, 22], c: 48, seats: 24, tags: ['coffee', 'view'], desc: '落地窗外就是海。' },
    { id: 'cafe_cbd', n: '香港路咖啡', k: 'cafe', near: [840, 300], h: [7.5, 21], c: 46, seats: 22, tags: ['coffee', 'sweet'], desc: '辦公樓底下的玻璃盒子。' },
    { id: 'dessert', n: '海涼粉與冰淇淋', k: 'dessert', near: [-840, 520], h: [9.5, 22.5], c: 12, seats: 12, tags: ['sweet', 'cold', 'local'], desc: '石花菜做的海涼粉、啤酒冰淇淋。' },
    { id: 'tea', n: '嶗山茶館', k: 'tea', near: [-560, 230], h: [9.5, 21.5], c: 58, seats: 28, tags: ['tea', 'quiet', 'local'], desc: '一壺嶗山綠茶。' },
    { id: 'snack', n: '中山路小吃', k: 'snack', near: [-840, 370], street: [[-840, 310], [-840, 590]], h: [11, 23.5], c: 30, seats: 60, tags: ['salty', 'local', 'cheap'], desc: '烤魷魚、鍋貼、海菜涼粉、蝦肉餛飩，一路吃過去。' },
    { id: 'bistro', n: '啤酒街小酒館', k: 'bistro', near: [560, -420], h: [11, 24], c: 98, seats: 30, tags: ['wine', 'local', 'rich'], desc: '剛從廠裡出來的原漿，一紮一紮地上。' },
    { id: 'conv1', n: '日月便利・棧橋店', short: '日月便利', k: 'conv', near: [-980, 520], c: 15, desc: '24 小時。' }, { id: 'conv2', n: '日月便利・大學路店', short: '日月便利', k: 'conv', near: [-280, 440], c: 15, desc: '24 小時。' },
    { id: 'conv3', n: '日月便利・香港路店', short: '日月便利', k: 'conv', near: [560, 300], c: 15, desc: '24 小時。' }, { id: 'conv4', n: '日月便利・臺東店', short: '日月便利', k: 'conv', near: [280, -280], c: 15, desc: '24 小時。' },
    { id: 'book', n: '良友書坊', k: 'book', near: [-700, 370], h: [10, 22], c: 58, tags: ['quiet', 'art'], desc: '老郵局裡的書店。' },
    { id: 'record', n: '黃縣路唱片行', k: 'record', near: [-280, 300], h: [11, 21], c: 90, tags: ['music', 'art'], desc: '可以戴耳機試聽。' },
    { id: 'fashion', n: '海軍條紋選物', k: 'fashion', near: [700, 230], h: [10, 22], c: 220, tags: ['style'], desc: '藍白條紋衫和帆布鞋。' },
    { id: 'stationery', n: '明信片與貝殼', k: 'stationery', near: [-840, 440], h: [9.5, 21], c: 50, tags: ['art', 'cute', 'local'], desc: '手繪老建築明信片、貝殼風鈴。' },
    { id: 'scent', n: '海鹽與松', k: 'scent', near: [0, 440], h: [10.5, 21], c: 150, tags: ['style', 'quiet'], desc: '海鹽和雪松調的香。' },
    { id: 'toy', n: '帆船模型店', k: 'toy', near: [1120, 520], h: [9.5, 21], c: 95, tags: ['cute', 'local'], desc: '小帆船模型和水手熊。' },
    { id: 'flower', n: '轉角花店', k: 'flower', near: [140, 440], h: [9, 20.5], c: 48, tags: ['cute', 'quiet'], desc: '耐冬、櫻花枝和雛菊。' },
    { id: 'souvenir', n: '棧橋手信', k: 'souvenir', near: [-980, 600], h: [9, 22], c: 45, tags: ['local'], desc: '魷魚絲、貝殼工藝、啤酒、明信片。' },
    { id: 'antique', n: '老洋行舊物', k: 'antique', near: [-980, 230], h: [9.5, 19.5], c: 120, tags: ['art', 'quiet'], desc: '老啤酒瓶、舊海圖和銅羅盤。' },
    { id: 'dept', n: '中山路百貨', k: 'dept', near: [-840, 160], h: [10, 22], c: 240, tags: ['style'], desc: '老街口的老百貨。' },
    { id: 'mall', n: '海信・香港路商場', short: '香港路商場', k: 'mall', near: [980, 370], h: [10, 22], c: 220, tags: ['style'], desc: '對著海的大商場。' },
    { id: 'post', n: '膠澳郵局', k: 'post', near: [-700, 440], h: [8.5, 18], desc: '可以蓋棧橋的風景郵戳。' }
  ]).concat([
    { id: 'zhanqiao', n: '棧橋', k: 'view', zone: 'zhanqiao', h: [0, 24], look: 'wusi', tags: ['view', 'walk', 'history'], desc: '一條長長的石橋伸進海裡，盡頭是一座兩層的八角亭。' },
    { id: 'cathedral', n: '天主教堂', k: 'landmark', zone: 'cathedral', tags: ['history', 'view', 'art'], desc: '兩座尖塔的黃色教堂，門前廣場常有人拍婚紗。' },
    { id: 'xinhao', n: '信號山', k: 'deck', zone: 'xinhao', h: [7, 21], c: 15, look: 'wusi', tags: ['view', 'walk'], desc: '山頂三個紅色的圓頂，往下看是一整片紅屋頂和海。' },
    { id: 'xiaoyushan', n: '小魚山', k: 'view', zone: 'xiaoyushan', h: [7, 20], tags: ['view', 'walk'], desc: '小山上一座三層的閣樓，海水浴場就在腳下。' },
    { id: 'beach1', n: '第一海水浴場', k: 'park', zone: 'beach1', h: [0, 24], tags: ['walk', 'view'], desc: '一彎沙灘，岸邊一排彩色的更衣小屋。' },
    { id: 'badaguan', n: '八大關・花石樓', short: '八大關', k: 'landmark', zone: 'huashi', h: [8, 18], tags: ['history', 'walk', 'quiet', 'view'], desc: '每條路種一種樹的別墅區，海邊一座石頭砌的小城堡。' },
    { id: 'zspark', n: '中山公園', k: 'park', zone: 'zspark', h: [6, 21], tags: ['walk', 'quiet', 'view'], desc: '一條櫻花大道、一個小湖，後面山上是電視塔。' },
    { id: 'beer', n: '啤酒博物館', k: 'museum', zone: 'beer', h: [9, 22], c: 60, tags: ['history', 'local'], desc: '紅磚的老廠房，門口幾個很大的銅釀酒罐。' },
    { id: 'wusi', n: '五四廣場', k: 'landmark', zone: 'wusi', h: [0, 24], look: 'wusi', tags: ['view', 'walk'], desc: '對著海的大廣場，中間一座很大的紅色旋風雕塑，後面是一排高樓。' },
    { id: 'marina', n: '奧帆中心', k: 'view', zone: 'marina', h: [0, 24], look: 'wusi', tags: ['view', 'walk'], desc: '一排一排的帆船桅杆，防波堤盡頭是白色的燈塔。' },
    { id: 'zhongshanlu', n: '中山路', k: 'street', lp: [-840, 440], street: [[-840, 310], [-840, 590]], tags: ['walk', 'shop', 'local'], desc: '老城的步行街，一路下坡通到棧橋。' },
    { id: 'm_station', n: '青島站', k: 'metro', lp: [-1120, 600] }, { id: 'm_renminhui', n: '人民會堂站', k: 'metro', lp: [-700, 600] }, { id: 'm_huiquan', n: '匯泉廣場站', k: 'metro', lp: [-280, 600] }, { id: 'm_zhongshanpark', n: '中山公園站', k: 'metro', lp: [0, 300] }, { id: 'm_taipingjiao', n: '太平角公園站', k: 'metro', lp: [280, 300] }, { id: 'm_yanan3', n: '延安三路站', k: 'metro', lp: [420, 300] }, { id: 'm_wusi', n: '五四廣場站', k: 'metro', lp: [700, 300] },
    { id: 'm_taidong', n: '臺東站', k: 'metro', lp: [420, -280] }, { id: 'm_fuzhoulu', n: '浮山所站', k: 'metro', lp: [980, 300] }, { id: 'm_yanerdao', n: '燕兒島路站', k: 'metro', lp: [1260, 300] }
  ]);

  /* ───────── 哈爾濱：松花江（冬天結冰）、太陽島、冰雪大世界、防洪紀念塔與斯大林公園、中央大街、聖索菲亞教堂、老道外、火車站、龍塔 ───────── */
  var hrbSleds = [], hrbBoats = [];
  (function () { var k; for (k = 0; k < 16; k++) { var x = -620 + k * 80 + (k % 3) * 9, z = -660 + (k * 37) % 60; hrbSleds.push({ t: 'box', q: [x - 0.5, z - 0.9, x + 0.5, z + 0.9], y1: 0.7, winter: 1, o: { c: [[196, 92, 84], [92, 128, 176], [222, 190, 96], [112, 160, 128]][k % 4], noMap: true }, keep: false }); if (k % 3 === 0) hrbBoats.push({ t: 'boat', at: [x, z], ax: 'x', big: k % 2 === 0, summer: 1, c: [236, 236, 232] }); } })();
  var harbin = {
    id: 'harbin', name: '哈爾濱', snowGround: 0.8, en: 'HARBIN', country: '中國', lat: 45.80, lng: 126.53, tz: 8, freeze: true, flora: [null, 'pine', null, 'pine'], neon: [{ axis: 'x', at: -280, from: -420, to: 0, minTop: 8 }, { axis: 'z', at: 0, from: -420, to: 420, big: 1 }],
    admin: [['道里區', '中央大街、索菲亞教堂、防洪紀念塔', 140, ['中央大街', '聖索菲亞教堂', '防洪紀念塔', '斯大林公園']], ['南崗區', '火車站、龍塔、果戈里大街', 100, ['火車站', '龍塔']], ['道外區', '老道外', 70, ['老道外']], ['松北區', '太陽島、冰雪大世界、大劇院', 110, ['太陽島', '冰雪大世界']],
      ['香坊區', '', 40, []], ['平房區', '', 20, []], ['呼蘭區', '', 20, []], ['阿城區', '', 20, []], ['雙城區', '', 20, []]],
    note: '這一版是壓縮還原：松花江橫在中間，南岸是老城，北岸是太陽島和冰雪大世界；過江走東西兩座橋。冬天江面結冰、冰雪大世界才開；其他季節那裡是一片草地和花壇。亞布力、雪鄉都在很遠的城外，沒有建。',
    meet: '黃昏在防洪紀念塔底下會合', currency: '¥', seed: 20261213, hScale: 0.72, evergreen: false, fallbackDistrict: 'nangang',
    bounds: { x0: -1400, x1: 1400, z0: -1100, z1: 1000 }, outer: 2400,
    warp: { rot: -0.2, a1: 8, l1: 1100, p1: 0.3, a2: 4, l2: 480, m2: 900, p2: 0.9, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 26, st: 15, lane: 8.5, ped: 15 },
    water: [], riverPath: [],
    regions: [{ id: 'city',
      xs: [L(-1400, 'st'), L(-1260, 'lane'), L(-1120, 'st', '群力大道'), L(-980, 'lane'), L(-840, 'lane'), L(-700, 'ave', '公路大橋'), L(-560, 'lane', '通江街'), L(-420, 'st', '尚志大街'), L(-280, 'lane', '中央大街'), L(-140, 'st', '兆麟街'), L(0, 'lane'), L(140, 'st', '地段街'), L(280, 'lane', '景陽街'), L(420, 'st', '靖宇街口'), L(560, 'lane'), L(700, 'ave', '濱洲橋'), L(840, 'lane'), L(980, 'st'), L(1120, 'lane'), L(1260, 'st'), L(1400, 'st')],
      zs: [L(-1100, 'st'), L(-960, 'lane'), L(-820, 'lane'), L(-700, 'st', '太陽島街'), L(-560, 'st', '友誼路'), L(-420, 'lane', '森林街'), L(-280, 'st', '西十二道街'), L(-140, 'lane', '透籠街'), L(0, 'ave', '經緯街'), L(140, 'lane'), L(280, 'st', '鐵路街'), L(420, 'ave', '西大直街'), L(560, 'lane'), L(700, 'st', '果戈里大街'), L(840, 'lane'), L(1000, 'st')] }],
    over: [{ axis: 'x', at: -280, from: -420, to: 0, cls: 'ped', name: '中央大街' }],
    commercial: [{ axis: 'x', at: -280, from: -560, to: 140 }, { axis: 'z', at: 0, from: -700, to: 700 }, { axis: 'z', at: -280, from: -560, to: 140 }, { axis: 'x', at: -140, from: -420, to: 140 }, { axis: 'z', at: 420, from: -420, to: 700 }, { axis: 'z', at: -140, from: 140, to: 700 }, { axis: 'z', at: 700, from: -140, to: 420 }],
    leafy: [{ axis: 'z', at: -560, from: -700, to: 700 }, { axis: 'z', at: 420, from: -700, to: 700 }, { axis: 'x', at: -700, from: -560, to: 1000 }, { axis: 'x', at: 700, from: -560, to: 1000 }],
    links: [],
    plan: { views: ['flood', 'sophia', 'iceworld', 'taiyang', 'longta'], rainViews: ['cafe_old', 'tea'], firstView: 'flood', night: ['central', 'sophia', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'longta' },
    climate: { temp: { winter: [-24, -12], spring: [2, 14], summer: [18, 28], autumn: [3, 14] }, wx: { winter: [['clear', 40], ['partly', 18], ['cloudy', 10], ['snow', 32]], spring: [['clear', 38], ['partly', 28], ['cloudy', 18], ['drizzle', 8], ['rain', 4], ['snow', 4]], summer: [['clear', 30], ['partly', 28], ['cloudy', 14], ['drizzle', 8], ['rain', 12], ['storm', 8]], autumn: [['clear', 44], ['partly', 28], ['cloudy', 16], ['drizzle', 6], ['rain', 3], ['snow', 3]] } },
    home: { look: [0, 0, -300], pos: [-500, 1700, 2100], fov: 30 },
    metro: [{ id: 'L2', name: '2 號線', color: '#8FBF9A', stops: ['m_iceworld', 'm_taiyang', 'm_central', 'm_shangzhi', 'm_station', 'm_museum'] }, { id: 'L1', name: '1 號線', color: '#D98A8A', stops: ['m_qunli', 'm_station', 'm_longta'] }],
    zones: [
      { id: 'river_w', type: 'scene', rect: [-1400, -700, -700, -560], scene: { ground: 'walk', items: [{ t: 'water', q: [-1386, -690, -716, -584], ax: 'x', rim: false }, { t: 'row', a: [-1380, -574], b: [-720, -574], kind: 'willow', gap: 16 }], paths: [[-1380, -570, -1050, -570], [-1050, -570, -720, -570]], pw: 3, hub: [-1050, -570], pos: [-1050, -640], top: 2, spots: [[-1050, -570], [-1380, -570], [-720, -570]], gates: [['S', -1050, -1050, -570]] } },
      { id: 'river_e', type: 'scene', rect: [700, -700, 1400, -560], scene: { ground: 'walk', items: [{ t: 'water', q: [716, -690, 1386, -584], ax: 'x', rim: false }, { t: 'row', a: [720, -574], b: [1380, -574], kind: 'willow', gap: 16 }], paths: [[720, -570, 1050, -570], [1050, -570, 1380, -570]], pw: 3, hub: [1050, -570], pos: [1050, -640], top: 2, spots: [[1050, -570], [720, -570], [1380, -570]], gates: [['S', 1050, 1050, -570]] } },
      { id: 'river', type: 'scene', rect: [-700, -700, 700, -560], scene: { ground: 'walk',
        items: [{ t: 'water', q: [-684, -690, 684, -596], ax: 'x', rim: false },
          { t: 'ramp', q: [-80, -690, -68, -600], ya: 0.3, yb: 9, c: [206, 232, 246], winter: 1 }, { t: 'box', q: [-84, -600, -64, -592], y1: 9, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', noMap: true }, keep: false }, { t: 'lmglow', at: [-74, -640], r: 10, y: 3, n: 6, size: 5, c: [140, 210, 255], winter: 1 },
          { t: 'row', a: [-660, -584], b: [-320, -584], kind: 'willow', gap: 14 }, { t: 'row', a: [-240, -584], b: [660, -584], kind: 'willow', gap: 14 }, { t: 'row', a: [-650, -580], b: [650, -580], bench: 1, gap: 30 }, { t: 'row', a: [-660, -576], b: [660, -576], lamp: 1, gap: 40 }
        ].concat(hrbSleds).concat(hrbBoats),
        paths: [[-680, -570, -280, -570], [-280, -570, 0, -570], [0, -570, 680, -570], [0, -570, 0, -620], [0, -620, -200, -640], [0, -620, 200, -640]],
        pw: 3.2, hub: [-280, -570], pos: [0, -640], top: 4, spots: [[-280, -570], [0, -570], [0, -620], [-200, -640], [200, -640], [-680, -570], [680, -570]], gates: [['S', -280, -280, -570], ['S', 0, 0, -570]] } },
      { id: 'taiyang', type: 'scene', rect: [-700, -1100, 0, -700], scene: {
        items: [
          { t: 'lake', e: [-420, -900, 110, 70, 0.2], boats: 8, gap: 0.14, kinds: ['willow', 'pine'], lamps: 0.25 }, { t: 'bridge', at: [-300, -900], len: 16, w: 3.4, ax: 'x', arc: 1.4 },
          { t: 'lathe', at: [-120, -1000], prof: [[40, 0.15], [44, 6], [40, 14], [26, 22], [0.05, 26]], seg: 22, o: { c: [240, 240, 238], st: 'curtain', cl: 'flood', seed: 3, map: true } }, { t: 'lathe', at: [-170, -960], prof: [[22, 0.15], [24, 4], [18, 10], [0.05, 13]], seg: 18, o: { c: [240, 240, 238], st: 'curtain', cl: 'flood', seed: 5, map: true } },
          { t: 'box', q: [-600, -780, -560, -756], y1: 7, o: { c: [228, 204, 140], st: 'hist', roof: 'gable', rc: [120, 150, 130], rise: 4 } }, { t: 'frust', at: [-580, -768], a: [4, 4], b: [0.3, 0.3], y0: 11, y1: 19, o: { c: [120, 150, 130], st: 'tile' } },
          { t: 'lathe', at: [-520, -770], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [-500, -790], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [-250, -780], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'rock', at: [-640, -960], r: 5, h: 5, n: 4 }, { t: 'pav', at: [-560, -1000], r: 3.4, n: 6 }, { t: 'pav', at: [-300, -820], r: 3.2, n: 8 }
        ],
        paths: [[-350, -716, -350, -770], [-350, -770, -420, -810], [-420, -810, -560, -870], [-560, -870, -560, -960], [-560, -960, -420, -990], [-420, -990, -280, -940], [-280, -940, -280, -860], [-280, -860, -350, -770], [-280, -940, -200, -920]],
        pw: 3, hub: [-350, -770], pos: [-420, -900], top: 26, spots: [[-350, -770], [-560, -870], [-420, -990], [-280, -940], [-200, -920], [-560, -960]], gates: [['S', -350, -350, -716]], trees: { n: 420, kinds: ['pine', null, 'pine', 'willow', 'maple'] } } },
      { id: 'iceworld', type: 'scene', rect: [0, -1100, 700, -700], scene: {
        items: [
          { t: 'box', q: [326.6, -975.6, 373.4, -944.4], y1: 18.2, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 1 } }, { t: 'lathe', at: [326.6, -960], prof: [[7.8, 0.15], [7.8, 28.6], [9.1, 29.9], [0.05, 44.2]], seg: 10, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 2 } }, { t: 'lathe', at: [373.4, -960], prof: [[7.8, 0.15], [7.8, 28.6], [9.1, 29.9], [0.05, 44.2]], seg: 10, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 2 } }, { t: 'dome', at: [350, -960], y: 18.2, r: 9.1, drum: 6.5, sq: 1.5, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 3 } }, { t: 'lmglow', at: [350, -960], r: 28.6, y: 10.4, n: 10, size: 8, winter: 1, c: [120, 200, 255] }, { t: 'lmglow', at: [350, -960], r: 20.8, y: 31.2, n: 8, size: 8, winter: 1, c: [160, 255, 190] }, { t: 'box', q: [165.6, -889.6, 194.4, -870.4], y1: 11.2, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 2 } }, { t: 'lathe', at: [165.6, -880], prof: [[4.8, 0.15], [4.8, 17.6], [5.6, 18.4], [0.05, 27.2]], seg: 10, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 3 } }, { t: 'lathe', at: [194.4, -880], prof: [[4.8, 0.15], [4.8, 17.6], [5.6, 18.4], [0.05, 27.2]], seg: 10, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 3 } }, { t: 'dome', at: [180, -880], y: 11.2, r: 5.6, drum: 4.0, sq: 1.5, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 4 } }, { t: 'lmglow', at: [180, -880], r: 17.6, y: 6.4, n: 10, size: 8, winter: 1, c: [160, 255, 190] }, { t: 'lmglow', at: [180, -880], r: 12.8, y: 19.2, n: 8, size: 8, winter: 1, c: [255, 210, 120] }, { t: 'box', q: [505.6, -889.6, 534.4, -870.4], y1: 11.2, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 3 } }, { t: 'lathe', at: [505.6, -880], prof: [[4.8, 0.15], [4.8, 17.6], [5.6, 18.4], [0.05, 27.2]], seg: 10, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 4 } }, { t: 'lathe', at: [534.4, -880], prof: [[4.8, 0.15], [4.8, 17.6], [5.6, 18.4], [0.05, 27.2]], seg: 10, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 4 } }, { t: 'dome', at: [520, -880], y: 11.2, r: 5.6, drum: 4.0, sq: 1.5, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 5 } }, { t: 'lmglow', at: [520, -880], r: 17.6, y: 6.4, n: 10, size: 8, winter: 1, c: [255, 210, 120] }, { t: 'lmglow', at: [520, -880], r: 12.8, y: 19.2, n: 8, size: 8, winter: 1, c: [255, 120, 170] },
          { t: 'box', q: [300, -1004, 400, -990], y1: 20, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 11 } }, { t: 'lathe', at: [300, -997], prof: [[10, 0.15], [10, 34], [11.4, 35], [0.05, 52]], seg: 10, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 12 } }, { t: 'lathe', at: [400, -997], prof: [[10, 0.15], [10, 34], [11.4, 35], [0.05, 52]], seg: 10, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 13 } },
          { t: 'dome', at: [350, -1010], y: 0.15, r: 16, drum: 30, sq: 1.6, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 14 } }, { t: 'lmglow', at: [350, -1000], r: 40, y: 14, n: 14, size: 10, winter: 1, c: [255, 120, 170] }, { t: 'lmglow', at: [350, -1000], r: 30, y: 36, n: 10, size: 10, winter: 1, c: [120, 200, 255] }, { t: 'lmglow', at: [350, -1010], r: 12, y: 56, n: 6, size: 10, winter: 1, c: [160, 255, 190] },
          { t: 'box', q: [60, -1084, 640, -1078], y1: 6, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 15, noMap: true }, keep: false }, { t: 'lathe', at: [60, -1081], prof: [[5, 0.15], [5, 12], [0.05, 20]], seg: 8, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood' }, keep: false }, { t: 'lathe', at: [640, -1081], prof: [[5, 0.15], [5, 12], [0.05, 20]], seg: 8, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood' }, keep: false },
          { t: 'lathe', at: [440, -790], prof: [[0.05, 0.15], [2.6, 1.4], [2.6, 3.6], [1, 4.8], [1.8, 5.8], [1.8, 7.4], [0.05, 8.4]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [260, -820], prof: [[0.05, 0.15], [2.6, 1.4], [2.6, 3.6], [1, 4.8], [1.8, 5.8], [1.8, 7.4], [0.05, 8.4]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [420, -850], prof: [[0.05, 0.15], [2.6, 1.4], [2.6, 3.6], [1, 4.8], [1.8, 5.8], [1.8, 7.4], [0.05, 8.4]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [560, -780], prof: [[0.05, 0.15], [2.6, 1.4], [2.6, 3.6], [1, 4.8], [1.8, 5.8], [1.8, 7.4], [0.05, 8.4]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false },
          { t: 'wheel', at: [600, -1010], r: 40, ax: 'x', winter: 1 }, { t: 'ramp', q: [90, -1060, 104, -940], ya: 16, yb: 0.3, c: [206, 232, 246], winter: 1 }, { t: 'box', q: [84, -1076, 110, -1060], y1: 16, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', seed: 9 } },
          { t: 'lathe', at: [240, -760], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [264, -770], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [470, -760], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [130, -820], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false },
          { t: 'box', q: [330, -742, 370, -734], y0: 5, y1: 9, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', noMap: true }, keep: false }, { t: 'box', q: [330, -742, 336, -734], y1: 5, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', noMap: true }, keep: false }, { t: 'box', q: [364, -742, 370, -734], y1: 5, winter: 1, o: { c: [196, 228, 246], st: 'curtain', cl: 'flood', noMap: true }, keep: false },
          { t: 'lake', e: [350, -900, 60, 40, 0.1], boats: 6, willow: false, summer: 1 }, { t: 'row', a: [60, -720], b: [640, -720], planter: 1, gap: 26, fc: [214, 112, 120], summer: 1 }, { t: 'row', a: [330, -770], b: [330, -850], lantern: 1, gap: 16 }, { t: 'row', a: [370, -770], b: [370, -850], lantern: 1, gap: 16 }
        ],
        paths: [[350, -716, 350, -760], [350, -760, 350, -860], [350, -760, 200, -800], [200, -800, 150, -900], [350, -760, 500, -800], [500, -800, 560, -920], [150, -900, 200, -1000], [560, -920, 480, -1010], [200, -1000, 340, -1050], [340, -1050, 480, -1010]],
        pw: 3.4, hub: [350, -760], pos: [350, -900], top: 40, spots: [[350, -760], [200, -800], [500, -800], [150, -900], [560, -920], [340, -1050], [350, -860]], gates: [['S', 350, 350, -716]], trees: { n: 120, kinds: ['pine', 'pine', null] } } },
      { id: 'stalin', type: 'scene', rect: [-420, -560, -140, -420], scene: {
        items: [{ t: 'lathe', at: [-254.8, -503.0], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-257.4, -507.9], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-261.5, -512.1], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-266.9, -515.3], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-273.2, -517.3], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-280.0, -518.0], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-286.8, -517.3], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-293.1, -515.3], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-298.5, -512.1], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-302.6, -507.9], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'lathe', at: [-305.2, -503.0], prof: [[0.9, 0.15], [0.7, 0.6], [0.7, 8.4], [1, 8.8], [1, 9.4]], seg: 8, o: { c: [226, 220, 206] }, keep: false }, { t: 'beam', a: [-254.8, 9.9, -503.0], b: [-257.4, 9.9, -507.9], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-257.4, 9.9, -507.9], b: [-261.5, 9.9, -512.1], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-261.5, 9.9, -512.1], b: [-266.9, 9.9, -515.3], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-266.9, 9.9, -515.3], b: [-273.2, 9.9, -517.3], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-273.2, 9.9, -517.3], b: [-280.0, 9.9, -518.0], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-280.0, 9.9, -518.0], b: [-286.8, 9.9, -517.3], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-286.8, 9.9, -517.3], b: [-293.1, 9.9, -515.3], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-293.1, 9.9, -515.3], b: [-298.5, 9.9, -512.1], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-298.5, 9.9, -512.1], b: [-302.6, 9.9, -507.9], w: 1.4, c: [226, 220, 206] }, { t: 'beam', a: [-302.6, 9.9, -507.9], b: [-305.2, 9.9, -503.0], w: 1.4, c: [226, 220, 206] }, { t: 'disc', at: [-280, -470], r: 20, c: 'cream', pave: 1 }, { t: 'lathe', at: [-280, -500], prof: [[8, 0.15], [8, 1.6], [3.4, 2.2], [2.6, 20], [3.6, 21], [3.6, 23], [0.05, 23]], seg: 12, o: { c: [226, 220, 206], cl: 'flood', map: true } }, { t: 'lathe', at: [-280, -500], prof: [[1.6, 23], [1.2, 26.4], [0.05, 28]], seg: 8, o: { c: [150, 140, 120] }, keep: false }, { t: 'lmglow', at: [-280, -500], r: 10, y: 6, n: 8, size: 6, c: [255, 210, 150] }, { t: 'row', a: [-400, -536], b: [-320, -536], kind: 'pine', gap: 11 }, { t: 'row', a: [-240, -536], b: [-160, -536], kind: 'pine', gap: 11 }, { t: 'row', a: [-320, -444], b: [-240, -444], lantern: 1, gap: 16 }, { t: 'lathe', at: [-360, -470], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }, { t: 'lathe', at: [-200, -470], prof: [[0.05, 0.15], [1.5, 0.9], [1.5, 2.1], [0.6, 2.8], [1, 3.4], [1, 4.3], [0.05, 4.9]], seg: 10, winter: 1, o: { c: [246, 248, 250] }, keep: false }],
        paths: [[-280, -434, -280, -470], [-280, -470, -316, -484], [-316, -484, -316, -544], [-316, -544, -280, -544], [-280, -470, -390, -470], [-280, -470, -170, -470]], pw: 3, hub: [-280, -470], pos: [-280, -498], top: 12, spots: [[-280, -470], [-390, -470], [-170, -470], [-280, -544]], gates: [['S', -280, -280, -434], ['N', -280, -280, -544]], trees: { n: 40, kinds: ['pine', null, 'willow'] } } },
      { id: 'sophia', type: 'scene', rect: [-140, -280, 140, -140], scene: { ground: 'plaza',
        items: [
          { t: 'box', q: [-14, -238, 14, -182], y1: 17, o: { c: [150, 84, 70], st: 'lilong', seed: 2 } }, { t: 'box', q: [-28, -224, 28, -196], y1: 17, o: { c: [150, 84, 70], st: 'lilong', seed: 3 } },
          { t: 'lathe', at: [0, -210], prof: [[9.4, 17], [9.4, 26], [10, 26.4]], seg: 12, o: { c: [150, 84, 70], st: 'lilong' }, keep: false }, { t: 'lathe', at: [0, -210], prof: [[9.6, 26.4], [11.6, 30], [11.2, 34], [7.4, 38.4], [2.6, 41.6], [0.8, 43], [0.4, 47]], seg: 14, o: { c: [86, 118, 96], cl: 'flood' }, keep: false },
          { t: 'beam', a: [0, 47, -210], b: [0, 51, -210], w: 0.3, c: 'gold' }, { t: 'beam', a: [-1.2, 49.6, -210], b: [1.2, 49.6, -210], w: 0.3, c: 'gold' },
          { t: 'frust', at: [-22, -210], a: [5.4, 5.4], b: [0.3, 0.3], y0: 17, y1: 30, o: { c: [86, 118, 96], st: 'tile' } }, { t: 'frust', at: [22, -210], a: [5.4, 5.4], b: [0.3, 0.3], y0: 17, y1: 30, o: { c: [86, 118, 96], st: 'tile' } }, { t: 'frust', at: [0, -232], a: [5.4, 5.4], b: [0.3, 0.3], y0: 17, y1: 30, o: { c: [86, 118, 96], st: 'tile' } },
          { t: 'box', q: [-6, -182, 6, -172], y1: 24, o: { c: [150, 84, 70], st: 'lilong', seed: 5 } }, { t: 'frust', at: [0, -177], a: [6, 5], b: [0.3, 0.3], y0: 24, y1: 36, o: { c: [86, 118, 96], st: 'tile' } },
          { t: 'lmglow', at: [0, -210], r: 34, y: 8, n: 12, size: 7, c: [255, 200, 130] }, { t: 'lmglow', at: [0, -210], r: 12, y: 32, n: 8, size: 6, c: [255, 220, 170] },
          { t: 'row', a: [-120, -156], b: [-30, -156], lantern: 1, gap: 18 }, { t: 'row', a: [30, -156], b: [120, -156], lantern: 1, gap: 18 }, { t: 'row', a: [-124, -264], b: [-124, -160], kind: 'pine', gap: 14 }, { t: 'row', a: [124, -264], b: [124, -160], kind: 'pine', gap: 14 }, { t: 'row', a: [-90, -164], b: [-40, -164], bench: 1, gap: 16 }, { t: 'row', a: [40, -164], b: [90, -164], bench: 1, gap: 16 }
        ],
        paths: [[0, -150, 0, -164], [0, -164, -60, -164], [-60, -164, -60, -256], [-60, -256, 60, -256], [60, -256, 60, -164], [60, -164, 0, -164], [-126, -164, -60, -164], [60, -164, 126, -164]],
        pw: 0, hub: [0, -164], pos: [0, -210], top: 50, spots: [[0, -164], [-60, -164], [60, -164], [-60, -256], [60, -256]], gates: [['S', 0, 0, -150], ['W', -164, -126, -164], ['E', -164, 126, -164]] } },
      { id: 'station', type: 'scene', rect: [140, 140, 420, 280], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [190, 160, 370, 204], y1: 15, o: { c: [222, 206, 150], st: 'hist', seed: 4 } }, { t: 'box', q: [256, 154, 304, 210], y1: 20, o: { c: [222, 206, 150], st: 'hist', seed: 6 } }, { t: 'dome', at: [280, 182], y: 20, r: 11, drum: 4, sq: 1.2, o: { c: [120, 150, 130], cl: 'flood' } },
          { t: 'frust', at: [200, 182], a: [9, 9], b: [0.3, 0.3], y0: 15, y1: 26, o: { c: [120, 150, 130], st: 'tile' } }, { t: 'frust', at: [360, 182], a: [9, 9], b: [0.3, 0.3], y0: 15, y1: 26, o: { c: [120, 150, 130], st: 'tile' } },
          { t: 'row', a: [170, 250], b: [390, 250], lantern: 1, gap: 22 }, { t: 'row', a: [164, 262], b: [396, 262], kind: 'pine', gap: 16 }, { t: 'lmglow', at: [280, 196], r: 50, y: 6, n: 12, size: 6, c: [255, 210, 150] }],
        paths: [[280, 268, 280, 232], [280, 232, 180, 232], [280, 232, 380, 232]], pw: 0, hub: [280, 232], pos: [280, 190], top: 34, spots: [[280, 232], [180, 232], [380, 232]], gates: [['S', 280, 280, 268]] } },
      { id: 'longta', type: 'scene', rect: [560, 420, 700, 560], scene: { ground: 'plaza',
        items: [{ t: 'lathe', at: [630, 490], prof: [[20, 0.15], [11, 34], [6, 90], [4.4, 170], [5, 176], [13, 186], [14, 196], [9, 204], [3.4, 210], [2, 240], [0.3, 300]], seg: 8, o: { c: [214, 204, 180], map: true } },
          { t: 'lathe', at: [630, 490], prof: [[14.2, 187], [14.4, 195]], seg: 12, o: { st: 'curtain', cl: 'office', c: [120, 150, 180] }, keep: false }, { t: 'lmglow', at: [630, 490], r: 14, y: 191, n: 10, size: 7, c: [255, 190, 120] }, { t: 'lmglow', at: [630, 490], r: 8, y: 80, n: 6, size: 7, c: [255, 170, 110] }, { t: 'lmglow', at: [630, 490], r: 3, y: 260, n: 3, size: 7, c: [255, 120, 100] }],
        paths: [[630, 546, 630, 524], [630, 524, 590, 524], [630, 524, 670, 524]], pw: 0, hub: [630, 524], pos: [630, 490], top: 300, spots: [[630, 524], [590, 524], [670, 524]], gates: [['S', 630, 630, 546]] } }
    ],
    districts: {
      daoli: { name: '道里', typo: [['bund', 0.4], ['perim', 0.6]], floors: [4, 6], tower: [10, 14] },
      daowai: { name: '道外', typo: [['perim', 0.55], ['rows', 0.25], ['mid', 0.2]], floors: [2, 4], tower: [8, 12] },
      nangang: { name: '南崗', typo: [['perim', 0.4], ['mid', 0.35], ['tower', 0.25]], floors: [5, 9], tower: [18, 30] },
      qunli: { name: '群力', typo: [['tower', 0.55], ['slabs', 0.45]], floors: [6, 10], tower: [22, 40] },
      songbei: { name: '松北', typo: [['slabs', 0.5], ['villas', 0.3], ['green', 0.2]], floors: [4, 8], tower: [14, 22] },
      south: { name: '香坊', typo: [['slabs', 0.5], ['mid', 0.5]], floors: [5, 8], tower: [14, 24] }
    },
    district: function (x, z) {
      if (z < -700) return 'songbei';
      if (x < -700) return 'qunli';
      if (z < 140 && x < 140) return 'daoli';
      if (z < 140) return 'daowai';
      if (z < 700) return 'nangang';
      return 'south';
    },
    pois: []
  };
  harbin.pois = shops(harbin, [
    { id: 'inn', n: '中央大街・老俄客棧', short: '老俄客棧', k: 'stay', near: [-140, -210], desc: '老洋樓改的旅舍，暖氣很足，窗戶是雙層的。' },
    { id: 'baozi', n: '巷口大包子', k: 'breakfast', near: [-420, -210], h: [6, 13], c: 12, seats: 14, tags: ['salty', 'local', 'cheap'], desc: '拳頭大的排骨包子，配一碗大碴粥。' },
    { id: 'lieba', n: '老鼎豐・麵包房', short: '麵包房', k: 'breakfast', near: [-280, -350], h: [7, 20], c: 18, seats: 12, tags: ['sweet', 'local'], desc: '大列巴、紅腸、一杯格瓦斯。' },
    { id: 'russian', n: '塔道斯・俄式西餐', short: '俄式西餐', k: 'restaurant', near: [-280, -140], h: [11, 21.5], c: 128, seats: 50, tags: ['western', 'rich', 'local'], desc: '紅菜湯、罐燜牛肉、奶汁烤魚，地下室裡點著蠟燭。' },
    { id: 'guobaorou', n: '老廚家・鍋包肉', short: '鍋包肉', k: 'restaurant', near: [280, -140], h: [10.5, 21], c: 78, seats: 50, tags: ['local', 'sweet', 'rich'], desc: '剛出鍋的鍋包肉，酸甜的味道嗆得人咳嗽。' },
    { id: 'tieguo', n: '鐵鍋燉', k: 'restaurant', near: [140, 350], h: [11, 22], c: 88, seats: 44, tags: ['local', 'rich', 'salty'], desc: '一口大鐵鍋燉大鵝，鍋邊貼一圈玉米餅子。' },
    { id: 'noodle', n: '冷麵與烤冷麵', k: 'noodle', near: [-140, 70], h: [8, 22], c: 18, seats: 18, tags: ['salty', 'cold', 'local', 'cheap'], desc: '酸甜的冷麵，門口現做烤冷麵。' },
    { id: 'cafe_old', n: '露西亞咖啡', k: 'cafe', near: [-420, -350], h: [9, 22], c: 46, seats: 20, tags: ['coffee', 'quiet', 'history'], desc: '滿屋子老照片和老鋼琴的小咖啡館。' },
    { id: 'cafe_cat', n: '果戈里書店咖啡', short: '書店咖啡', k: 'cafe', near: [0, 700], h: [9.5, 22], c: 42, seats: 22, tags: ['coffee', 'quiet', 'cat'], desc: '像老圖書館一樣的書店，店貓叫列巴。' },
    { id: 'cafe_river', n: '江畔咖啡', k: 'cafe', near: [-560, -490], h: [8.5, 21.5], c: 46, seats: 22, tags: ['coffee', 'view'], desc: '窗外是結冰的江面。' },
    { id: 'cafe_cbd', n: '西大直街咖啡', k: 'cafe', near: [350, 420], h: [7.5, 21], c: 44, seats: 22, tags: ['coffee', 'sweet'], desc: '學校旁邊的小咖啡館。' },
    { id: 'dessert', n: '馬迭爾冰棍', k: 'dessert', near: [-280, -280], h: [8, 23], c: 8, seats: 6, tags: ['sweet', 'cold', 'local'], desc: '零下二十度站在街上吃冰棍；還有糖葫蘆和凍梨。' },
    { id: 'tea', n: '暖爐茶館', k: 'tea', near: [-140, -350], h: [9.5, 22], c: 48, seats: 26, tags: ['tea', 'quiet'], desc: '進門先把眼鏡上的霧擦掉，要一壺熱紅茶。' },
    { id: 'snack', n: '中央大街小吃', k: 'snack', near: [-280, -210], street: [[-280, -410], [-280, -10]], h: [10, 23], c: 28, seats: 60, tags: ['salty', 'sweet', 'local', 'cheap'], desc: '紅腸、烤冷麵、糖葫蘆、冰棍、烤地瓜，一路吃過去。' },
    { id: 'bistro', n: '格瓦斯小酒館', k: 'bistro', near: [-420, -70], h: [11.5, 24], c: 108, seats: 28, tags: ['wine', 'western', 'rich'], desc: '啤酒用大玻璃杯裝，配一盤紅腸和酸黃瓜。' },
    { id: 'conv1', n: '日月便利・中央大街店', short: '日月便利', k: 'conv', near: [-280, -70], c: 15, desc: '24 小時。' }, { id: 'conv2', n: '日月便利・索菲亞店', short: '日月便利', k: 'conv', near: [140, -210], c: 15, desc: '24 小時。' },
    { id: 'conv3', n: '日月便利・火車站店', short: '日月便利', k: 'conv', near: [140, 210], c: 15, desc: '24 小時。' }, { id: 'conv4', n: '日月便利・龍塔店', short: '日月便利', k: 'conv', near: [560, 420], c: 15, desc: '24 小時。' },
    { id: 'book', n: '果戈里書店', k: 'book', near: [140, 700], h: [9.5, 22], c: 58, tags: ['quiet', 'art'], desc: '歐式的老書店，樓梯是旋轉的。' },
    { id: 'record', n: '老城唱片行', k: 'record', near: [-140, -70], h: [10.5, 21], c: 90, tags: ['music', 'art'], desc: '俄羅斯民歌、手風琴和老唱片。' },
    { id: 'fashion', n: '皮草與圍巾', k: 'fashion', near: [-210, 0], h: [10, 21.5], c: 260, tags: ['style', 'local'], desc: '毛帽子、厚圍巾和雪地靴。' },
    { id: 'stationery', n: '套娃與明信片', k: 'stationery', near: [-280, -420], h: [9.5, 21], c: 50, tags: ['art', 'cute', 'local'], desc: '手繪老建築明信片和冰雪郵戳。' },
    { id: 'scent', n: '松針與雪', k: 'scent', near: [-420, -280], h: [10.5, 21], c: 150, tags: ['style', 'quiet'], desc: '松針和冷空氣調的香。' },
    { id: 'toy', n: '俄羅斯套娃店', k: 'toy', near: [-350, 0], h: [9.5, 21.5], c: 95, tags: ['cute', 'local'], desc: '套娃、望遠鏡和錫製小兵。' },
    { id: 'flower', n: '轉角花店', k: 'flower', near: [0, -70], h: [9, 20], c: 48, tags: ['cute', 'quiet'], desc: '丁香花和乾燥花束。' },
    { id: 'souvenir', n: '秋林手信', k: 'souvenir', near: [70, 0], h: [9, 21.5], c: 45, tags: ['local'], desc: '紅腸、大列巴、格瓦斯、酒心糖。' },
    { id: 'antique', n: '老道外舊物', k: 'antique', near: [420, -140], h: [9.5, 19], c: 120, tags: ['art', 'quiet'], desc: '老懷錶、銅茶炊和舊手風琴。' },
    { id: 'dept', n: '秋林百貨', k: 'dept', near: [280, 420], h: [9.5, 21.5], c: 240, tags: ['style'], desc: '百年的老百貨，一樓賣紅腸。' },
    { id: 'mall', n: '中央商城', k: 'mall', near: [-140, 0], h: [10, 22], c: 220, tags: ['style'], desc: '步行街口的大商場。' },
    { id: 'post', n: '道里郵局', k: 'post', near: [-420, -140], h: [8.5, 17.5], desc: '可以蓋冰雪的風景郵戳。' }
  ]).concat([
    { id: 'flood', n: '防洪紀念塔・斯大林公園', short: '防洪紀念塔', k: 'view', zone: 'stalin', h: [0, 24], look: 'longta', tags: ['view', 'walk', 'history'], desc: '中央大街走到底的江邊，一座高高的塔和半圈柱廊，前面就是松花江。' },
    { id: 'songhua', n: '松花江', k: 'park', zone: 'river', h: [0, 24], tags: ['walk', 'view'], desc: '冬天整條江凍成冰面，有冰滑梯和冰爬犁；夏天是遊船。' },
    { id: 'central', n: '中央大街', k: 'street', lp: [-280, -210], street: [[-280, -410], [-280, -10]], tags: ['walk', 'shop', 'local', 'history'], desc: '鋪著麵包石的步行街，兩邊是一棟一棟的老洋樓。' },
    { id: 'sophia', n: '聖索菲亞教堂', k: 'landmark', zone: 'sophia', h: [0, 24], look: 'sophia', tags: ['history', 'view', 'art'], desc: '紅磚的教堂頂著綠色的大洋蔥頂，廣場上有一群鴿子。' },
    { id: 'taiyang', n: '太陽島', k: 'park', zone: 'taiyang', h: [7, 20], tags: ['walk', 'quiet', 'view'], desc: '江北的大公園，一個湖、一片松林，旁邊是白色的大劇院。' },
    { id: 'iceworld', n: '冰雪大世界', k: 'themepark', zone: 'iceworld', h: [11, 21.5], c: 298, look: 'iceworld', tags: ['view', 'walk', 'cute'], desc: '冬天才有：冰塊砌的城堡裡面亮著彩色的燈，還有冰滑梯和摩天輪。其他季節是草地和花壇。' },
    { id: 'station', n: '哈爾濱站', k: 'landmark', zone: 'station', tags: ['history', 'view'], desc: '米黃色的新藝術風格車站，中間一個綠色的圓頂。' },
    { id: 'longta', n: '龍塔', k: 'deck', zone: 'longta', h: [9, 21.5], c: 150, look: 'longta', tags: ['view'], desc: '很高的鐵塔，上面有觀景台。' },
    { id: 'laodaowai', n: '老道外', k: 'view', lp: [420, -140], spots: [[420, -210], [420, -140], [420, -70], [490, -140]], tags: ['walk', 'local', 'history'], desc: '中華巴洛克的老街，院子套院子，門臉上全是花飾。' },
    { id: 'm_iceworld', n: '冰雪大世界站', k: 'metro', lp: [420, -700] }, { id: 'm_taiyang', n: '太陽島站', k: 'metro', lp: [-420, -700] }, { id: 'm_central', n: '中央大街站', k: 'metro', lp: [-420, -280] }, { id: 'm_shangzhi', n: '尚志大街站', k: 'metro', lp: [-420, 0] }, { id: 'm_station', n: '哈爾濱站', k: 'metro', lp: [140, 280] }, { id: 'm_museum', n: '博物館站', k: 'metro', lp: [140, 420] },
    { id: 'm_qunli', n: '群力站', k: 'metro', lp: [-1120, 280] }, { id: 'm_longta', n: '龍塔站', k: 'metro', lp: [700, 420] }
  ]);

  /* ───────── 重慶：渝中半島夾在嘉陵江與長江之間、朝天門、洪崖洞、解放碑、李子壩穿樓輕軌、山城步道、長江索道、人民大禮堂、鵝嶺、磁器口、江北嘴、南山 ───────── */
  var chongqing = {
    id: 'chongqing', name: '重慶', en: 'CHONGQING', country: '中國', lat: 29.56, lng: 106.55, tz: 8, flora: [null, 'banyan', 'banyan'], neon: [{ axis: 'z', at: 0, from: 280, to: 840, big: 1 }, { axis: 'x', at: 420, from: -280, to: 140, big: 1 }],
    admin: [['渝中區', '解放碑、洪崖洞、朝天門、李子壩、山城步道、大禮堂', 160, ['解放碑', '洪崖洞', '朝天門', '李子壩', '山城步道', '人民大禮堂', '鵝嶺']], ['江北區', '江北嘴、觀音橋', 80, ['江北嘴']], ['南岸區', '南濱路、南山', 80, ['南山一棵樹', '長江索道']], ['沙坪壩區', '磁器口', 60, ['磁器口']],
      ['九龍坡區', '', 40, []], ['渝北區', '機場', 40, []], ['大渡口區', '', 20, []], ['巴南區', '', 20, []], ['北碚區', '縉雲山', 20, []]],
    note: '這一版是壓縮還原：中間一條半島，北邊嘉陵江、南邊長江，在東邊的朝天門匯合；每條江各有兩座橋。山城的高低差只做在幾個景點裡（洪崖洞、山城步道、鵝嶺、南山），一般的街道還是平的；輕軌只有李子壩那一段是擺著的，不能搭。武隆、大足都在很遠的城外，沒有建。',
    meet: '黃昏在洪崖洞對面的橋上會合', currency: '¥', seed: 20261214, hScale: 0.72, fallbackDistrict: 'west',
    bounds: { x0: -1400, x1: 1400, z0: -1000, z1: 1000 }, outer: 2400,
    warp: { rot: -0.08, a1: 14, l1: 1000, p1: 1.1, a2: 8, l2: 420, m2: 900, p2: 0.5, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 24, st: 14, lane: 8.5, ped: 14 },
    water: [], riverPath: [],
    regions: [{ id: 'city',
      xs: [L(-1400, 'st'), L(-1260, 'lane'), L(-1120, 'st'), L(-980, 'lane'), L(-840, 'st', '長江二路'), L(-700, 'lane'), L(-560, 'ave', '嘉華大橋'), L(-420, 'lane'), L(-280, 'ave', '長江大橋'), L(-140, 'lane', '人民路'), L(0, 'st', '中山三路'), L(140, 'lane', '較場口'), L(280, 'ave', '千廝門大橋'), L(420, 'lane', '民權路'), L(560, 'ave', '東水門大橋'), L(700, 'lane', '打銅街'), L(840, 'st', '陝西路'), L(980, 'lane'), L(1120, 'st', '朝天門'), L(1260, 'lane'), L(1400, 'st')],
      zs: [L(-1000, 'st'), L(-840, 'lane'), L(-700, 'st', '江北城大街'), L(-560, 'st', '北濱路'), L(-420, 'st', '嘉濱路'), L(-280, 'lane', '滄白路'), L(-140, 'st', '臨江路'), L(0, 'ave', '鄒容路'), L(140, 'lane', '新華路'), L(280, 'st', '長濱路'), L(420, 'st', '南濱路'), L(560, 'lane'), L(700, 'st', '南坪大道'), L(840, 'lane'), L(1000, 'st')] }],
    over: [{ axis: 'x', at: 420, from: -140, to: 140, cls: 'ped', name: '解放碑步行街' }],
    commercial: [{ axis: 'x', at: 420, from: -280, to: 280 }, { axis: 'z', at: 0, from: -280, to: 1120 }, { axis: 'z', at: -140, from: -280, to: 840 }, { axis: 'x', at: 280, from: -420, to: 280 }, { axis: 'z', at: -700, from: 0, to: 840 }, { axis: 'z', at: 420, from: -280, to: 1120 }, { axis: 'x', at: -840, from: -420, to: 280 }],
    leafy: [{ axis: 'z', at: 420, from: -1400, to: 1120 }, { axis: 'z', at: -560, from: -1400, to: 1120 }, { axis: 'x', at: -140, from: -420, to: 280 }, { axis: 'z', at: 0, from: -1120, to: 280 }],
    links: [],
    plan: { views: ['hongya', 'chaotian', 'stairs', 'liziba', 'nanshan'], rainViews: ['tea', 'dalitang'], firstView: 'hongya', night: ['jiefangbei', 'hongya', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'chaotian' },
    climate: { temp: { winter: [6, 11], spring: [14, 23], summer: [26, 36], autumn: [16, 23] }, wx: WX_BASIN },
    home: { look: [200, 0, -60], pos: [-500, 1700, 2300], fov: 30 },
    metro: [{ id: 'L2', name: '2 號線', color: '#8FBF9A', stops: ['m_jiaochangkou', 'm_linjiangmen', 'm_zengjiayan', 'm_liziba', 'm_eling'] }, { id: 'L1', name: '1 號線', color: '#D98A8A', stops: ['m_chaotianmen', 'm_xiaoshizi', 'm_jiaochangkou', 'm_lianglukou', 'm_ciqikou'] }, { id: 'L6', name: '6 號線', color: '#D98AB0', stops: ['m_jiangbeicheng', 'm_xiaoshizi', 'm_nanping'] }],
    zones: [
      { id: 'jl_w', type: 'scene', rect: [-1400, -560, -560, -420], scene: { ground: 'walk', items: [{ t: 'water', q: [-1386, -548, -576, -446], ax: 'x', rim: false, wc: [104, 142, 134] }, { t: 'row', a: [-1380, -438], b: [-580, -438], kind: 'banyan', gap: 18 }, { t: 'boat', at: [-900, -500], ax: 'x', big: 1, c: [236, 236, 232] }], paths: [[-1380, -434, -980, -434], [-980, -434, -580, -434]], pw: 3, hub: [-980, -434], pos: [-980, -500], top: 2, spots: [[-980, -434], [-1380, -434], [-580, -434]], gates: [['S', -980, -980, -434]] } },
      { id: 'jl_m', type: 'scene', rect: [-560, -560, 280, -420], scene: { ground: 'walk', items: [{ t: 'water', q: [-544, -548, 264, -446], ax: 'x', rim: false, wc: [104, 142, 134] }, { t: 'row', a: [-540, -438], b: [260, -438], kind: 'banyan', gap: 18 }, { t: 'boat', at: [-100, -500], ax: 'x', big: 1, c: [236, 236, 232] }, { t: 'boat', at: [120, -480], ax: 'x', c: [86, 72, 60] }], paths: [[-540, -434, -140, -434], [-140, -434, 260, -434]], pw: 3, hub: [-140, -434], pos: [-140, -500], top: 2, spots: [[-140, -434], [-540, -434], [260, -434]], gates: [['S', -140, -140, -434]] } },
      { id: 'jl_e', type: 'scene', rect: [280, -560, 1120, -420], scene: { ground: 'walk',
        items: [{ t: 'water', q: [296, -548, 1136, -446], ax: 'x', rim: false, wc: [104, 142, 134] },
          { t: 'box', q: [292, -500, 298, -490], y1: 70, o: { c: [214, 196, 160], noMap: true }, keep: false }, { t: 'box', q: [262, -500, 268, -490], y1: 70, o: { c: [214, 196, 160], noMap: true }, keep: false }, { t: 'box', q: [262, -499, 298, -491], y0: 54, y1: 60, o: { c: [214, 196, 160], noMap: true }, keep: false },
          { t: 'beam', a: [280, 66, -495], b: [280, 9, -436], w: 0.5, c: [226, 226, 220] }, { t: 'beam', a: [280, 60, -495], b: [280, 9, -456], w: 0.5, c: [226, 226, 220] }, { t: 'beam', a: [280, 66, -495], b: [280, 9, -552], w: 0.5, c: [226, 226, 220] }, { t: 'beam', a: [280, 60, -495], b: [280, 9, -534], w: 0.5, c: [226, 226, 220] }, { t: 'lmglow', at: [280, -495], r: 16, y: 40, n: 6, size: 6, c: [255, 190, 110] },
          { t: 'boat', at: [600, -500], ax: 'x', big: 1, c: [196, 70, 58] }, { t: 'boat', at: [820, -486], ax: 'x', big: 1, c: [236, 236, 232] }, { t: 'boat', at: [460, -476], ax: 'x', c: [86, 72, 60] }, { t: 'row', a: [320, -438], b: [1100, -438], lamp: 1, gap: 36 }],
        paths: [[300, -434, 700, -434], [700, -434, 1100, -434]], pw: 3, hub: [700, -434], pos: [700, -500], top: 2, spots: [[700, -434], [300, -434], [1100, -434]], gates: [['S', 700, 700, -434]] } },
      { id: 'yz_w', type: 'scene', rect: [-1400, 280, -280, 420], scene: { ground: 'walk', items: [{ t: 'water', q: [-1386, 304, -296, 408], ax: 'x', rim: false, wc: [150, 138, 112] }, { t: 'row', a: [-1380, 296], b: [-300, 296], kind: 'banyan', gap: 18 }, { t: 'boat', at: [-800, 350], ax: 'x', big: 1, c: [236, 236, 232] }, { t: 'boat', at: [-500, 370], ax: 'x', big: 1, c: [86, 72, 60] }], paths: [[-1380, 292, -840, 292], [-840, 292, -300, 292]], pw: 3, hub: [-840, 292], pos: [-840, 350], top: 2, spots: [[-840, 292], [-1380, 292], [-300, 292]], gates: [['N', -840, -840, 292]] } },
      { id: 'yz_m', type: 'scene', rect: [-280, 280, 560, 420], scene: { ground: 'walk',
        items: [{ t: 'water', q: [-264, 304, 544, 408], ax: 'x', rim: false, wc: [150, 138, 112] },
          { t: 'box', q: [196, 296, 204, 304], y1: 38, o: { c: [214, 214, 210], st: 'office', noMap: true }, keep: false }, { t: 'box', q: [196, 404, 204, 412], y1: 30, o: { c: [214, 214, 210], st: 'office', noMap: true }, keep: false },
          { t: 'beam', a: [199, 37, 300], b: [199, 29, 406], w: 0.25, c: [60, 62, 66] }, { t: 'beam', a: [201, 37, 300], b: [201, 29, 406], w: 0.25, c: [60, 62, 66] },
          { t: 'box', q: [197.4, 326, 200.6, 331], y0: 31.2, y1: 34, o: { c: [214, 80, 66], st: 'curtain', cl: 'res', noMap: true }, keep: false }, { t: 'box', q: [199.4, 372, 202.6, 377], y0: 27.8, y1: 30.6, o: { c: [236, 236, 230], st: 'curtain', cl: 'res', noMap: true }, keep: false },
          { t: 'boat', at: [0, 350], ax: 'x', big: 1, c: [196, 70, 58] }, { t: 'boat', at: [380, 370], ax: 'x', big: 1, c: [236, 236, 232] }, { t: 'row', a: [-260, 296], b: [180, 296], kind: 'banyan', gap: 18 }, { t: 'row', a: [220, 296], b: [540, 296], kind: 'banyan', gap: 18 }],
        paths: [[-260, 292, 140, 292], [140, 292, 190, 292], [190, 292, 540, 292]], pw: 3, hub: [140, 292], pos: [200, 350], top: 38, spots: [[190, 292], [140, 292], [-260, 292], [540, 292]], gates: [['N', 140, 140, 292]] } },
      { id: 'yz_e', type: 'scene', rect: [560, 280, 1120, 420], scene: { ground: 'walk', items: [{ t: 'water', q: [576, 304, 1136, 408], ax: 'x', rim: false, wc: [150, 138, 112] }, { t: 'boat', at: [800, 350], ax: 'x', big: 1, c: [236, 236, 232] }, { t: 'boat', at: [980, 370], ax: 'x', big: 1, c: [196, 70, 58] }, { t: 'row', a: [600, 296], b: [1100, 296], lamp: 1, gap: 36 }], paths: [[580, 292, 840, 292], [840, 292, 1100, 292]], pw: 3, hub: [840, 292], pos: [840, 350], top: 2, spots: [[840, 292], [580, 292], [1100, 292]], gates: [['N', 840, 840, 292]] } },
      { id: 'conf', type: 'scene', rect: [1120, -560, 1400, 420], scene: { ground: 'walk', items: [{ t: 'water', q: [1134, -548, 1392, -60], rim: false, wc: [104, 142, 134] }, { t: 'water', q: [1134, -60, 1392, 408], rim: false, wc: [150, 138, 112] }, { t: 'boat', at: [1240, -200], ax: 'z', big: 1, c: [236, 236, 232] }, { t: 'boat', at: [1300, 100], ax: 'z', big: 1, c: [196, 70, 58] }, { t: 'boat', at: [1220, 260], ax: 'z', big: 1, c: [236, 236, 232] }],
        paths: [], pw: 0, hub: [1130, -60], pos: [1260, -60], top: 2, spots: [[1130, -60]], gates: [['W', -60, 1130, -60]] } },
      { id: 'hongya', type: 'scene', rect: [420, -420, 700, -280], scene: { ground: 'walk',
        items: [{ t: 'box', q: [444, -404, 676, -392], y0: 0.15, y1: 10.0, o: { c: [150, 98, 70], st: 'shop', cl: 'flood', seed: 1, roof: 'gable', rc: [70, 72, 78], rise: 2.2 } }, { t: 'box', q: [450, -391, 670, -379], y0: 7.0, y1: 17.0, o: { c: [150, 98, 70], st: 'shop', cl: 'flood', seed: 2, roof: 'gable', rc: [70, 72, 78], rise: 2.2 } }, { t: 'box', q: [456, -378, 664, -366], y0: 14.0, y1: 24.0, o: { c: [150, 98, 70], st: 'shop', cl: 'flood', seed: 3, roof: 'gable', rc: [70, 72, 78], rise: 2.2 } }, { t: 'box', q: [462, -365, 658, -353], y0: 21.0, y1: 31.0, o: { c: [150, 98, 70], st: 'shop', cl: 'flood', seed: 4, roof: 'gable', rc: [70, 72, 78], rise: 2.2 } }, { t: 'box', q: [468, -352, 652, -340], y0: 28.0, y1: 38.0, o: { c: [150, 98, 70], st: 'shop', cl: 'flood', seed: 5, roof: 'gable', rc: [70, 72, 78], rise: 2.2 } }, { t: 'glow', at: [456, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [478, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [500, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [522, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [544, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [566, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [588, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [610, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [632, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [654, -404.8], y: 4.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [462, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [484, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [506, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [528, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [550, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [572, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [594, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [616, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [638, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [660, -391.8], y: 11.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [468, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [490, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [512, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [534, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [556, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [578, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [600, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [622, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [644, -378.8], y: 18.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [474, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [496, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [518, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [540, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [562, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [584, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [606, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [628, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [650, -365.8], y: 25.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [480, -352.8], y: 32.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [502, -352.8], y: 32.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [524, -352.8], y: 32.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [546, -352.8], y: 32.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [568, -352.8], y: 32.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [590, -352.8], y: 32.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [612, -352.8], y: 32.2, size: 4, c: [255, 196, 110] }, { t: 'glow', at: [634, -352.8], y: 32.2, size: 4, c: [255, 196, 110] }, { t: 'row', a: [440, -410], b: [680, -410], lantern: 1, gap: 14 }, { t: 'box', q: [540, -332, 580, -300], y0: 35, y1: 38, o: { c: [150, 98, 70], roof: 'gable', rc: [70, 72, 78], rise: 3, noMap: true }, keep: false }, { t: 'lmglow', at: [560, -316], r: 20, y: 40, n: 8, size: 6, c: [255, 196, 110] }],
        paths: [[436, -412, 560, -412], [560, -412, 684, -412], [436, -412, 436, -292], [684, -412, 684, -292], [436, -292, 684, -292]], pw: 0, hub: [560, -412], pos: [560, -370], top: 44, spots: [[560, -412], [436, -412], [684, -412], [436, -292], [684, -292]], gates: [['N', 560, 560, -412], ['S', 436, 436, -292]] } },
      { id: 'jiefangbei', type: 'scene', rect: [420, -140, 560, 0], scene: { ground: 'plaza',
        items: [{ t: 'lathe', at: [490, -70], prof: [[6, 0.15], [6, 3], [3.6, 4], [3.2, 20], [4.2, 21], [4.2, 24.4], [2, 25.6], [1.6, 28], [0.05, 30]], seg: 8, o: { c: [232, 222, 196], cl: 'flood', map: true } }, { t: 'lmglow', at: [490, -70], r: 8, y: 6, n: 8, size: 6, c: [255, 210, 150] }, { t: 'lmglow', at: [490, -70], r: 5, y: 22.6, n: 4, size: 5, c: [255, 240, 200] },
          { t: 'disc', at: [490, -70], r: 22, c: 'cream', pave: 1 }, { t: 'row', a: [440, -124], b: [540, -124], planter: 1, gap: 16, fc: [214, 112, 120] }, { t: 'row', a: [440, -16], b: [540, -16], planter: 1, gap: 16, fc: [230, 190, 96] }, { t: 'row', a: [436, -110], b: [436, -30], bench: 1, bx: 1, gap: 18 }, { t: 'row', a: [544, -110], b: [544, -30], bench: 1, bx: 1, gap: 18 }],
        paths: [[490, -12, 490, -40], [490, -40, 460, -70], [460, -70, 490, -100], [490, -40, 520, -70], [520, -70, 490, -100], [490, -100, 490, -128], [432, -70, 460, -70], [520, -70, 548, -70]], pw: 0, hub: [490, -40], pos: [490, -70], top: 30, spots: [[490, -40], [460, -70], [520, -70], [490, -100]], gates: [['S', 490, 490, -12], ['N', 490, 490, -128], ['W', -70, 432, -70], ['E', -70, 548, -70]] } },
      { id: 'chaotian', type: 'scene', rect: [840, -280, 1120, 140], scene: { ground: 'plaza',
        items: [
          { t: 'frust', at: [900, -200], a: [20, 16], b: [14, 12], y0: 0.15, y1: 250, o: { st: 'curtain', cl: 'office', c: [160, 186, 204], seed: 1 }, rot: 0.2 }, { t: 'frust', at: [900, 60], a: [20, 16], b: [14, 12], y0: 0.15, y1: 250, o: { st: 'curtain', cl: 'office', c: [160, 186, 204], seed: 2 }, rot: -0.2 },
          { t: 'frust', at: [960, -130], a: [18, 15], b: [14, 12], y0: 0.15, y1: 180, o: { st: 'curtain', cl: 'office', c: [160, 186, 204], seed: 3 } }, { t: 'frust', at: [960, -70], a: [18, 15], b: [14, 12], y0: 0.15, y1: 180, o: { st: 'curtain', cl: 'office', c: [160, 186, 204], seed: 4 } }, { t: 'frust', at: [960, -10], a: [18, 15], b: [14, 12], y0: 0.15, y1: 180, o: { st: 'curtain', cl: 'office', c: [160, 186, 204], seed: 5 } },
          { t: 'box', q: [948, -160, 972, 20], y0: 180, y1: 190, o: { st: 'curtain', cl: 'flood', c: [190, 214, 228], seed: 6, noMap: true }, keep: false }, { t: 'box', q: [880, -224, 984, 84], y1: 24, o: { st: 'curtain', cl: 'shop', c: [190, 200, 208], seed: 7 } },
          { t: 'lmglow', at: [960, -70], r: 60, y: 186, n: 10, size: 8, c: [255, 220, 170] }, { t: 'lmglow', at: [900, -70], r: 130, y: 240, n: 4, size: 9, c: [255, 190, 120] },
          { t: 'disc', at: [1070, -70], r: 40, rz: 70, c: 'cream', pave: 1 }, { t: 'row', a: [1010, -200], b: [1010, 60], lamp: 1, gap: 36 }, { t: 'row', a: [1004, -190], b: [1004, 50], bench: 1, bx: 1, gap: 24 }, { t: 'row', a: [1030, -150], b: [1100, -90], lantern: 1, gap: 18 }, { t: 'row', a: [1030, 10], b: [1100, -50], lantern: 1, gap: 18 }
        ],
        paths: [[856, -252, 1000, -252], [1000, -252, 1000, -70], [1000, -70, 1000, 112], [1000, 112, 856, 112], [1000, -70, 1100, -70]], pw: 0, hub: [1000, -70], pos: [960, -70], top: 250, spots: [[1100, -70], [1000, -70], [1000, -252], [1000, 112]], gates: [['W', -252, 856, -252], ['W', 112, 856, 112]] } },
      { id: 'liziba', type: 'scene', rect: [-560, -420, -280, -280], scene: {
        items: [
          { t: 'box', q: [-470, -382, -410, -346], y1: 21, o: { c: [214, 206, 190], st: 'res', seed: 4 } }, { t: 'box', q: [-470, -382, -410, -346], y0: 29, y1: 64, o: { c: [214, 206, 190], st: 'res', seed: 4, noMap: true }, keep: false },
          { t: 'box', q: [-470, -382, -466, -378], y0: 21, y1: 29, o: { c: [200, 192, 176], noMap: true }, keep: false }, { t: 'box', q: [-414, -382, -410, -378], y0: 21, y1: 29, o: { c: [200, 192, 176], noMap: true }, keep: false }, { t: 'box', q: [-470, -350, -466, -346], y0: 21, y1: 29, o: { c: [200, 192, 176], noMap: true }, keep: false }, { t: 'box', q: [-414, -350, -410, -346], y0: 21, y1: 29, o: { c: [200, 192, 176], noMap: true }, keep: false },
          { t: 'box', q: [-544, -367, -296, -361], y0: 21, y1: 22.4, o: { c: [176, 176, 172], noMap: true }, keep: false },
          { t: 'box', q: [-530, -366, -526, -362], y1: 21, o: { c: [176, 176, 172], noMap: true }, keep: false }, { t: 'box', q: [-496, -366, -492, -362], y1: 21, o: { c: [176, 176, 172], noMap: true }, keep: false }, { t: 'box', q: [-388, -366, -384, -362], y1: 21, o: { c: [176, 176, 172], noMap: true }, keep: false }, { t: 'box', q: [-352, -366, -348, -362], y1: 21, o: { c: [176, 176, 172], noMap: true }, keep: false }, { t: 'box', q: [-316, -366, -312, -362], y1: 21, o: { c: [176, 176, 172], noMap: true }, keep: false },
          { t: 'box', q: [-400, -366.4, -386, -361.6], y0: 22.4, y1: 26, o: { c: [222, 226, 228], st: 'curtain', cl: 'res', seed: 1, noMap: true }, keep: false }, { t: 'box', q: [-385, -366.4, -371, -361.6], y0: 22.4, y1: 26, o: { c: [222, 226, 228], st: 'curtain', cl: 'res', seed: 2, noMap: true }, keep: false }, { t: 'box', q: [-370, -366.4, -356, -361.6], y0: 22.4, y1: 26, o: { c: [222, 226, 228], st: 'curtain', cl: 'res', seed: 3, noMap: true }, keep: false }, { t: 'box', q: [-415, -366.4, -401, -361.6], y0: 22.4, y1: 26, o: { c: [222, 226, 228], st: 'curtain', cl: 'res', seed: 4, noMap: true }, keep: false },
          { t: 'disc', at: [-440, -312], r: 18, c: 'cream', pave: 1 }, { t: 'row', a: [-470, -300], b: [-410, -300], bench: 1, gap: 14 }, { t: 'row', a: [-540, -300], b: [-490, -300], kind: 'banyan', gap: 14 }, { t: 'row', a: [-390, -300], b: [-300, -300], kind: 'banyan', gap: 14 }
        ],
        paths: [[-440, -294, -440, -318], [-440, -318, -480, -326], [-440, -318, -400, -326]], pw: 2.6, hub: [-440, -318], pos: [-440, -364], top: 64, spots: [[-440, -318], [-480, -326], [-400, -326]], gates: [['S', -440, -440, -294]], trees: { n: 24, kinds: ['banyan', null] } } },
      { id: 'stairs', type: 'scene', rect: [140, 0, 420, 280], scene: {
        items: [
          { t: 'hill', e: [280, 100, 130, 124, 40], top: 12, trees: 110, kinds: ['banyan', null, 'banyan'], step: 6, up: [[280, 258], [330, 236], [240, 206], [320, 178], [250, 150], [300, 126], [280, 112]], upw: 3.4, stairs: 1 },
          { t: 'box', q: [182, 144, 198, 156], yg: 1, y0: -1.5, y1: 12.8, o: { c: [200, 190, 172], st: 'res', seed: 3, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [223, 164, 237, 176], yg: 1, y0: -1.5, y1: 6.4, o: { c: [200, 190, 172], st: 'res', seed: 4, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [321, 154, 339, 166], yg: 1, y0: -1.5, y1: 6.4, o: { c: [200, 190, 172], st: 'res', seed: 5, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [362, 123, 378, 137], yg: 1, y0: -1.5, y1: 6.4, o: { c: [176, 168, 156], st: 'res', seed: 6, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [193, 83, 207, 97], yg: 1, y0: -1.5, y1: 6.4, o: { c: [200, 190, 172], st: 'res', seed: 7, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [353, 64, 367, 76], yg: 1, y0: -1.5, y1: 12.8, o: { c: [200, 190, 172], st: 'res', seed: 8, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [173, 24, 187, 36], yg: 1, y0: -1.5, y1: 9.6, o: { c: [214, 202, 180], st: 'res', seed: 9, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [382, 24, 398, 36], yg: 1, y0: -1.5, y1: 6.4, o: { c: [214, 202, 180], st: 'res', seed: 10, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [187, 190, 205, 202], yg: 1, y0: -1.5, y1: 6.4, o: { c: [176, 168, 156], st: 'res', seed: 11, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [364, 232, 380, 244], yg: 1, y0: -1.5, y1: 6.4, o: { c: [200, 190, 172], st: 'res', seed: 12, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [206, 229, 224, 241], yg: 1, y0: -1.5, y1: 12.8, o: { c: [160, 150, 140], st: 'res', seed: 13, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'box', q: [352, 193, 368, 207], yg: 1, y0: -1.5, y1: 12.8, o: { c: [214, 202, 180], st: 'res', seed: 14, roof: 'gable', rc: [84, 86, 92], rise: 1.8 } }, { t: 'pav', at: [280, 100], y: 'g', r: 4, n: 6, tiers: 2 }, { t: 'row', a: [330, 240], b: [240, 210], lantern: 1, gap: 18 }, { t: 'row', a: [320, 182], b: [250, 154], lantern: 1, gap: 18 }
        ],
        paths: [[280, 266, 280, 258], [160, 266, 280, 266], [280, 266, 400, 266]], pw: 2.6, hub: [280, 266], pos: [280, 120], top: 60, spots: [[280, 112], [280, 266], [160, 266], [400, 266]], gates: [['S', 280, 280, 266]], trees: { n: 8, kinds: ['banyan'] } } },
      { id: 'dalitang', type: 'scene', rect: [-280, -280, 0, -140], scene: { ground: 'plaza',
        items: [
          { t: 'lathe', at: [-140, -224], prof: [[30, 0.15], [30, 16], [34, 17], [30, 22], [30, 26], [24, 31], [24, 35], [15, 42], [3, 46], [1, 50], [0.05, 52]], seg: 20, o: { c: [196, 70, 58], st: 'palace', cl: 'flood', map: true } },
          { t: 'lathe', at: [-140, -224], prof: [[34.2, 17], [30.4, 22.2]], seg: 20, o: { c: [86, 132, 110], st: 'glaze' }, keep: false }, { t: 'lathe', at: [-140, -224], prof: [[30.2, 26], [24.2, 31.2]], seg: 20, o: { c: [86, 132, 110], st: 'glaze' }, keep: false }, { t: 'lathe', at: [-140, -224], prof: [[24.2, 35], [15.2, 42.2], [3, 46.2]], seg: 20, o: { c: [86, 132, 110], st: 'glaze' }, keep: false }, { t: 'lathe', at: [-140, -224], prof: [[1.2, 46], [1.6, 49], [0.05, 53]], seg: 8, o: { c: 'gold' }, keep: false },
          { t: 'hall', q: [-196, -244, -174, -204], o: { h: 9, c: 'red', rc: [86, 132, 110], noPlq: true } }, { t: 'hall', q: [-106, -244, -84, -204], o: { h: 9, c: 'red', rc: [86, 132, 110], noPlq: true } },
          { t: 'lmglow', at: [-140, -224], r: 34, y: 8, n: 12, size: 7, c: [255, 200, 130] }, { t: 'row', a: [-250, -160], b: [-30, -160], lantern: 1, gap: 22 }, { t: 'row', a: [-262, -260], b: [-262, -160], kind: 'banyan', gap: 16 }, { t: 'row', a: [-18, -260], b: [-18, -160], kind: 'banyan', gap: 16 }
        ],
        paths: [[-140, -152, -140, -176], [-140, -176, -240, -176], [-140, -176, -40, -176]], pw: 0, hub: [-140, -176], pos: [-140, -224], top: 52, spots: [[-140, -176], [-240, -176], [-40, -176]], gates: [['S', -140, -140, -152]] } },
      { id: 'eling', type: 'scene', rect: [-840, -140, -560, 140], scene: {
        items: [{ t: 'hill', e: [-700, 0, 126, 124, 52], top: 12, trees: 520, kinds: ['banyan', null, 'pine', 'bamboo'], step: 6, up: [[-700, 122], [-740, 86], [-664, 60], [-724, 34], [-700, 14]], stairs: 1 }, { t: 'pagoda', at: [-700, 0], y: 'g', r: 4.4, n: 7, o: { c: [232, 226, 210], rc: [86, 132, 110], fh: 3.8, taper: 0.06 } }],
        paths: [[-700, 128, -700, 122], [-780, 128, -700, 128], [-700, 128, -620, 128]], pw: 2.6, hub: [-700, 128], pos: [-700, 0], top: 90, spots: [[-700, 14], [-700, 128], [-780, 128], [-620, 128]], gates: [['S', -700, -700, 128]], trees: { n: 10 } } },
      { id: 'ciqikou', type: 'scene', rect: [-1260, -420, -980, -280], scene: { ground: 'walk',
        items: [
          { t: 'houses', q: [-1244, -406, -1126, -384], typ: 'laozihao', sides: { S: true } }, { t: 'houses', q: [-1114, -406, -996, -384], typ: 'laozihao', sides: { S: true } }, { t: 'houses', q: [-1244, -372, -1126, -340], typ: 'laozihao', sides: { N: true, S: true } }, { t: 'houses', q: [-1114, -372, -996, -340], typ: 'laozihao', sides: { N: true, S: true } },
          { t: 'houses', q: [-1244, -328, -1126, -296], typ: 'yongqing', sides: { N: true } }, { t: 'houses', q: [-1114, -328, -996, -296], typ: 'yongqing', sides: { N: true } },
          { t: 'row', a: [-1236, -378], b: [-1004, -378], lantern: 1, gap: 18 }, { t: 'row', a: [-1236, -334], b: [-1004, -334], lantern: 1, gap: 22 }, { t: 'row', a: [-1220, -380.5], b: [-1020, -380.5], kind: 'banyan', gap: 50, h: 7, r: 2.4 }
        ],
        paths: [[-1248, -378, -1120, -378], [-1120, -378, -992, -378], [-1248, -334, -1120, -334], [-1120, -334, -992, -334], [-1120, -378, -1120, -334], [-1248, -378, -1248, -334], [-992, -378, -992, -334], [-1120, -334, -1120, -290]],
        pw: 0, hub: [-1120, -378], pos: [-1120, -356], top: 8, spots: [[-1120, -378], [-1120, -334], [-1248, -378], [-992, -334], [-992, -378], [-1248, -334]], gates: [['W', -378, -1248, -378], ['E', -378, -992, -378], ['S', -1120, -1120, -290]] } },
      { id: 'theatre', type: 'scene', rect: [560, -840, 840, -700], scene: { ground: 'plaza',
        items: [{ t: 'frust', at: [700, -780], a: [60, 30], b: [36, 14], y0: 0.15, y1: 34, o: { st: 'curtain', cl: 'flood', c: [150, 196, 176], seed: 3 }, rot: 0.12 }, { t: 'frust', at: [660, -770], a: [26, 22], b: [10, 8], y0: 0.15, y1: 46, o: { st: 'curtain', cl: 'flood', c: [150, 196, 176], seed: 5 }, rot: -0.3 }, { t: 'map', q: [640, -810, 760, -750], top: 34 },
          { t: 'lmglow', at: [700, -780], r: 50, y: 12, n: 10, size: 8, c: [150, 240, 200] }, { t: 'row', a: [580, -716], b: [820, -716], kind: 'banyan', gap: 16 }],
        paths: [[700, -712, 700, -730], [700, -730, 600, -730], [700, -730, 800, -730]], pw: 0, hub: [700, -730], pos: [700, -780], top: 46, spots: [[700, -730], [600, -730], [800, -730]], gates: [['S', 700, 700, -712]] } },
      { id: 'nanshan', type: 'scene', rect: [280, 560, 840, 1000], scene: {
        items: [{ t: 'hill', e: [560, 800, 262, 204, 110], top: 14, trees: 1500, kinds: ['banyan', null, 'pine', 'bamboo', 'pine'], step: 6, up: [[560, 600], [620, 640], [500, 680], [610, 720], [530, 760], [560, 786]], stairs: 1 },
          { t: 'pav', at: [560, 800], y: 'g', r: 6, n: 8, tiers: 2, rc: [86, 132, 110] }, { t: 'lmglow', at: [560, 800], r: 8, y: 108, n: 6, size: 6, c: [255, 210, 150] }],
        paths: [[560, 578, 560, 600], [560, 578, 440, 578], [560, 578, 680, 578]], pw: 2.8, hub: [560, 578], pos: [560, 800], top: 130, spots: [[560, 786], [560, 578], [440, 578], [680, 578]], gates: [['N', 560, 560, 578]], trees: { n: 12, kinds: ['banyan'] } } }
    ],
    districts: {
      yuzhong: { name: '渝中', typo: [['tower', 0.6], ['perim', 0.25], ['mid', 0.15]], floors: [6, 10], tower: [26, 52], big: true },
      shangqing: { name: '上清寺', typo: [['slabs', 0.4], ['tower', 0.3], ['mid', 0.3]], floors: [6, 10], tower: [20, 36] },
      jiangbei: { name: '江北嘴', typo: [['tower', 0.75], ['slabs', 0.25]], floors: [6, 10], tower: [30, 60], big: true },
      nanan: { name: '南岸', typo: [['tower', 0.45], ['slabs', 0.4], ['mid', 0.15]], floors: [6, 10], tower: [24, 44] },
      west: { name: '沙坪壩', typo: [['slabs', 0.5], ['mid', 0.3], ['tower', 0.2]], floors: [5, 9], tower: [18, 30] }
    },
    district: function (x, z) {
      if (z < -560) return x > -280 ? 'jiangbei' : 'west';
      if (z > 420) return x > -560 ? 'nanan' : 'west';
      if (x > 0) return 'yuzhong';
      if (x > -840) return 'shangqing';
      return 'west';
    },
    pois: []
  };
  chongqing.pois = shops(chongqing, [
    { id: 'inn', n: '較場口・半山客棧', short: '半山客棧', k: 'stay', near: [140, -70], desc: '電梯上到八樓，推門出去卻是另一條街的一樓。' },
    { id: 'xiaomian', n: '巷口小麵', k: 'breakfast', near: [280, -70], h: [6, 14], c: 10, seats: 14, tags: ['spicy', 'local', 'cheap'], desc: '二兩小麵，多加青菜，坐在塑膠凳上吃。' },
    { id: 'douhua', n: '豆花飯', k: 'breakfast', near: [0, -210], h: [6.5, 14], c: 12, seats: 16, tags: ['spicy', 'local', 'cheap'], desc: '一碗嫩豆花、一碗米飯、一碟油辣子。' },
    { id: 'hotpot', n: '防空洞老火鍋', k: 'restaurant', near: [140, -140], h: [11, 24], c: 108, seats: 60, tags: ['spicy', 'local', 'rich'], desc: '開在防空洞裡的九宮格火鍋，牛油厚厚一層。' },
    { id: 'kaoyu', n: '江邊烤魚', k: 'restaurant', near: [700, 420], h: [16, 24], c: 98, seats: 50, tags: ['spicy', 'local', 'view'], desc: '南濱路上的烤魚，隔著江看對岸一整片燈。' },
    { id: 'jianghu', n: '江湖菜館', k: 'restaurant', near: [-140, 0], h: [11, 21.5], c: 88, seats: 50, tags: ['spicy', 'local', 'rich'], desc: '辣子雞、毛血旺、泉水雞，辣椒比雞多。' },
    { id: 'noodle', n: '豌雜麵館', k: 'noodle', near: [420, 70], h: [6.5, 22], c: 14, seats: 18, tags: ['spicy', 'local', 'cheap'], desc: '豌豆燉得很爛，蓋一勺雜醬。' },
    { id: 'cafe_cliff', n: '崖邊咖啡', k: 'cafe', near: [420, -280], h: [9, 23], c: 46, seats: 20, tags: ['coffee', 'view'], desc: '露台底下就是嘉陵江。' },
    { id: 'cafe_cat', n: '山城巷書店咖啡', short: '書店咖啡', k: 'cafe', near: [140, 140], h: [9.5, 22], c: 42, seats: 20, tags: ['coffee', 'quiet', 'cat'], desc: '爬一段石階才到的書店，店貓叫小麵。' },
    { id: 'cafe_river', n: '南濱路咖啡', k: 'cafe', near: [140, 420], h: [9, 23], c: 46, seats: 22, tags: ['coffee', 'view'], desc: '窗外是長江和對岸的半島。' },
    { id: 'cafe_cbd', n: '江北嘴咖啡', k: 'cafe', near: [420, -700], h: [7.5, 21], c: 48, seats: 24, tags: ['coffee', 'sweet'], desc: '高樓底下的玻璃盒子。' },
    { id: 'dessert', n: '涼糕與冰粉', k: 'dessert', near: [560, 70], h: [10, 23.5], c: 10, seats: 12, tags: ['sweet', 'cold', 'local'], desc: '紅糖涼糕、玫瑰冰粉、山城小湯圓。' },
    { id: 'tea', n: '交通茶館', k: 'tea', near: [-140, -140], h: [7, 21], c: 18, seats: 50, tags: ['tea', 'quiet', 'local', 'cheap'], desc: '老木頭桌椅，一碗沱茶坐一下午，旁邊有人下棋。' },
    { id: 'snack', n: '八一好吃街', k: 'snack', near: [420, -70], street: [[420, -130], [420, 130]], h: [10, 24], c: 28, seats: 60, tags: ['spicy', 'sweet', 'local', 'cheap'], desc: '酸辣粉、山城小湯圓、麻辣串串、冰粉，一路吃過去。' },
    { id: 'bistro', n: '九街小酒館', k: 'bistro', near: [280, -700], h: [18, 24], c: 108, seats: 28, tags: ['wine', 'music', 'rich'], desc: '一整條街的酒吧，凌晨還在排隊。' },
    { id: 'conv1', n: '日月便利・解放碑店', short: '日月便利', k: 'conv', near: [560, -70], c: 15, desc: '24 小時。' }, { id: 'conv2', n: '日月便利・較場口店', short: '日月便利', k: 'conv', near: [140, 0], c: 15, desc: '24 小時。' },
    { id: 'conv3', n: '日月便利・上清寺店', short: '日月便利', k: 'conv', near: [-280, -70], c: 15, desc: '24 小時。' }, { id: 'conv4', n: '日月便利・南濱路店', short: '日月便利', k: 'conv', near: [420, 420], c: 15, desc: '24 小時。' },
    { id: 'book', n: '刀鋒書酒館', k: 'book', near: [0, 70], h: [10, 23], c: 58, tags: ['quiet', 'art'], desc: '白天賣書，晚上賣酒。' },
    { id: 'record', n: '黃桷坪唱片行', k: 'record', near: [-560, 70], h: [11, 21], c: 90, tags: ['music', 'art'], desc: '塗鴉街上的小店，搖滾和說唱。' },
    { id: 'fashion', n: '解放碑選物', k: 'fashion', near: [420, 0], h: [10, 22], c: 240, tags: ['style'], desc: '步行街上的選物店。' },
    { id: 'stationery', n: '山城明信片', k: 'stationery', near: [280, 70], h: [9.5, 21.5], c: 50, tags: ['art', 'cute', 'local'], desc: '手繪的立體地圖和輕軌穿樓明信片。' },
    { id: 'scent', n: '黃桷蘭', k: 'scent', near: [560, -140], h: [10.5, 21.5], c: 150, tags: ['style', 'quiet'], desc: '黃桷蘭和梔子花調的香。' },
    { id: 'toy', n: '輕軌模型店', k: 'toy', near: [-280, -210], h: [9.5, 21], c: 95, tags: ['cute', 'local'], desc: '會穿過小樓房的單軌列車模型。' },
    { id: 'flower', n: '轉角花店', k: 'flower', near: [0, -70], h: [9, 20.5], c: 48, tags: ['cute', 'quiet'], desc: '黃桷蘭用鐵絲串成一串。' },
    { id: 'souvenir', n: '洪崖洞手信', k: 'souvenir', near: [700, -280], h: [9, 23], c: 45, tags: ['local'], desc: '火鍋底料、怪味胡豆、合川桃片、夜景明信片。' },
    { id: 'antique', n: '中興路舊物', k: 'antique', near: [140, 70], h: [9.5, 19.5], c: 120, tags: ['art', 'quiet'], desc: '舊貨市場，老碼頭的銅鈴和搪瓷缸。' },
    { id: 'dept', n: '重百大樓', k: 'dept', near: [490, 0], h: [10, 22], c: 240, tags: ['style'], desc: '解放碑旁邊的老百貨。' },
    { id: 'mall', n: '來福・朝天門商場', short: '朝天門商場', k: 'mall', near: [840, -70], h: [10, 22], c: 220, tags: ['style'], desc: '兩江交匯處的大商場。' },
    { id: 'post', n: '解放碑郵局', k: 'post', near: [350, -140], h: [8.5, 18], desc: '可以蓋山城的風景郵戳。' }
  ]).concat([
    { id: 'hongya', n: '洪崖洞', k: 'view', zone: 'hongya', h: [0, 24], look: 'chaotian', tags: ['view', 'walk', 'shop', 'local'], desc: '沿著崖壁一層一層疊上去的吊腳樓，晚上整片是金色的，倒映在嘉陵江裡。' },
    { id: 'jiefangbei', n: '解放碑', k: 'landmark', zone: 'jiefangbei', h: [0, 24], tags: ['history', 'shop', 'walk'], desc: '步行街正中間的鐘塔，四周被高樓圍著。' },
    { id: 'chaotian', n: '朝天門', k: 'view', zone: 'chaotian', h: [0, 24], look: 'chaotian', tags: ['view', 'walk'], desc: '半島的最尖端，兩條江在這裡匯成一條，一邊綠一邊黃；背後是一排像帆的高樓。' },
    { id: 'liziba', n: '李子壩・穿樓輕軌', short: '李子壩', k: 'view', zone: 'liziba', tags: ['view', 'cute'], desc: '單軌列車從一棟居民樓的中間穿過去，樓下有個觀景平台。' },
    { id: 'stairs', n: '山城步道', k: 'deck', zone: 'stairs', h: [6, 22], look: 'chaotian', tags: ['walk', 'view', 'history', 'local'], desc: '很長的石階在坡上折來折去，兩邊是老房子和黃葛樹，往下看是長江。' },
    { id: 'cable', n: '長江索道', k: 'view', zone: 'yz_m', tags: ['view'], desc: '纜車從江面上慢慢滑過去。現在只能看，還不能搭。' },
    { id: 'dalitang', n: '人民大禮堂', k: 'landmark', zone: 'dalitang', h: [8.5, 21], tags: ['history', 'view', 'art'], desc: '綠色琉璃瓦的三層圓頂，底下是紅柱子。' },
    { id: 'eling', n: '鵝嶺公園', k: 'deck', zone: 'eling', h: [6, 22], look: 'chaotian', tags: ['view', 'walk', 'quiet'], desc: '半島最高的山脊，塔上兩邊的江都看得到。' },
    { id: 'ciqikou', n: '磁器口', k: 'street', zone: 'ciqikou', tags: ['walk', 'local', 'history', 'shop'], desc: '嘉陵江邊的老鎮，石板路兩邊賣麻花和毛血旺。' },
    { id: 'theatre', n: '江北嘴・大劇院', short: '大劇院', k: 'landmark', zone: 'theatre', look: 'chaotian', tags: ['art', 'view'], desc: '江對岸一座綠色玻璃的大劇院，像一艘船。' },
    { id: 'nanshan', n: '南山一棵樹', k: 'deck', zone: 'nanshan', h: [9, 23], c: 30, look: 'chaotian', tags: ['view', 'walk'], desc: '長江南岸的山頂，整個半島的夜景攤在腳下。' },
    { id: 'm_jiaochangkou', n: '較場口站', k: 'metro', lp: [140, 0] }, { id: 'm_linjiangmen', n: '臨江門站', k: 'metro', lp: [280, -140] }, { id: 'm_zengjiayan', n: '曾家岩站', k: 'metro', lp: [-140, -280] }, { id: 'm_liziba', n: '李子壩站', k: 'metro', lp: [-420, -280] }, { id: 'm_eling', n: '鵝嶺站', k: 'metro', lp: [-560, 0] },
    { id: 'm_chaotianmen', n: '朝天門站', k: 'metro', lp: [840, 0] }, { id: 'm_xiaoshizi', n: '小什字站', k: 'metro', lp: [560, 0] }, { id: 'm_lianglukou', n: '兩路口站', k: 'metro', lp: [-280, 0] }, { id: 'm_ciqikou', n: '磁器口站', k: 'metro', lp: [-980, -280] }, { id: 'm_jiangbeicheng', n: '江北城站', k: 'metro', lp: [560, -700] }, { id: 'm_nanping', n: '南坪站', k: 'metro', lp: [560, 700] }
  ]);

  /* ── 深圳補三個景區（用資料拼）：世界之窗、歡樂港灣摩天輪、深圳灣體育中心 ── */
  shenzhen.zones.push(
    { id: 'window', type: 'scene', rect: [-660, 60, -380, 320], scene: {
      items: [
        { t: 'frust', at: [-520, 170], a: [16, 16], b: [7, 7], y0: 0.15, y1: 28, o: { c: [150, 132, 110], st: 'stone' } }, { t: 'box', q: [-530, 160, -510, 180], y0: 28, y1: 31, o: { c: [150, 132, 110], noMap: true }, keep: false }, { t: 'frust', at: [-520, 170], a: [6.4, 6.4], b: [2.4, 2.4], y0: 31, y1: 62, o: { c: [150, 132, 110], st: 'stone', noMap: true } }, { t: 'box', q: [-524, 166, -516, 174], y0: 62, y1: 64.4, o: { c: [150, 132, 110], noMap: true }, keep: false }, { t: 'frust', at: [-520, 170], a: [2.2, 2.2], b: [0.3, 0.3], y0: 64.4, y1: 108, o: { c: [150, 132, 110], noMap: true } },
        { t: 'lmglow', at: [-520, 170], r: 14, y: 14, n: 8, size: 7, c: [255, 200, 120] }, { t: 'lmglow', at: [-520, 170], r: 6, y: 46, n: 6, size: 7, c: [255, 200, 120] }, { t: 'lmglow', at: [-520, 170], r: 2, y: 86, n: 4, size: 7, c: [255, 220, 170] },
        { t: 'frust', at: [-520, 290], a: [16, 16], b: [0.3, 0.3], y0: 0.15, y1: 15, o: { st: 'curtain', cl: 'flood', c: [176, 206, 226] }, rot: 0.785 }, { t: 'lake', e: [-600, 230, 40, 30, 0.2], boats: 3, gap: 0.3, kinds: ['palm', 'banyan'] },
        { t: 'hall', q: [-450, 100, -410, 116], o: { h: 6, dbl: true, c: [226, 220, 208], rc: [72, 74, 80], noPlq: true } }, { t: 'lathe', at: [-430, 220], prof: [[10, 0.15], [9, 8], [6, 12], [0.05, 18]], seg: 4, o: { c: [214, 190, 140], st: 'stone' } }, { t: 'pav', at: [-600, 110], r: 3.4, n: 8, tiers: 2 },
        { t: 'row', a: [-520, 200], b: [-520, 262], lantern: 1, gap: 12 }, { t: 'row', a: [-560, 300], b: [-480, 300], kind: 'palm', gap: 10 }
      ],
      paths: [[-520, 306, -548, 290], [-548, 290, -548, 200], [-548, 200, -492, 200], [-492, 200, -492, 290], [-492, 290, -520, 306], [-548, 200, -548, 136], [-548, 136, -470, 136], [-470, 136, -470, 200], [-470, 200, -492, 200]],
      pw: 3, hub: [-520, 306], pos: [-520, 170], top: 108, spots: [[-520, 306], [-548, 200], [-492, 200], [-548, 136], [-470, 136]], gates: [['S', -520, -520, 306]], trees: { n: 90, kinds: ['palm', 'banyan', null, 'banyan'] } } },
    { id: 'harbour', type: 'scene', rect: [-1500, 60, -1220, 320], scene: {
      items: [{ t: 'wheel', at: [-1360, 150], r: 46, ax: 'x' }, { t: 'lake', e: [-1360, 250, 90, 40, 0], boats: 6, gap: 0.2, kinds: ['palm', 'banyan'], lamps: 0.3 }, { t: 'bridge', at: [-1360, 250], len: 84, w: 4, ax: 'z', arc: 1.6 },
        { t: 'lathe', at: [-1260, 100], prof: [[12, 0.15], [14, 5], [10, 9], [0.05, 11]], seg: 16, o: { st: 'curtain', cl: 'flood', c: [226, 230, 232], seed: 3, map: true } }, { t: 'row', a: [-1470, 200], b: [-1250, 200], kind: 'palm', gap: 14 }, { t: 'row', a: [-1460, 196], b: [-1260, 196], bench: 1, gap: 24 }],
      paths: [[-1360, 306, -1360, 296], [-1360, 296, -1460, 296], [-1360, 296, -1260, 296], [-1360, 204, -1460, 204], [-1360, 204, -1260, 204], [-1460, 296, -1460, 204], [-1260, 296, -1260, 204]],
      pw: 3, hub: [-1360, 296], pos: [-1360, 150], top: 100, spots: [[-1360, 296], [-1360, 204], [-1460, 204], [-1260, 204]], gates: [['S', -1360, -1360, 306]], trees: { n: 60, kinds: ['palm', 'banyan', null] } } },
    { id: 'cocoon', type: 'scene', rect: [-940, 320, -660, 450], scene: { ground: 'plaza',
      items: [{ t: 'dome', at: [-800, 384], r: 44, drum: 6, sq: 0.5, seg: 22, o: { st: 'curtain', cl: 'flood', c: [236, 238, 240], seed: 8, map: true } }, { t: 'dome', at: [-716, 392], r: 20, drum: 4, sq: 0.6, seg: 16, o: { st: 'curtain', cl: 'flood', c: [236, 238, 240], seed: 9, map: true } }, { t: 'lmglow', at: [-800, 384], r: 46, y: 6, n: 14, size: 7, c: [170, 220, 255] },
        { t: 'row', a: [-920, 438], b: [-680, 438], kind: 'palm', gap: 13 }, { t: 'row', a: [-900, 434], b: [-700, 434], lantern: 1, gap: 22 }],
      paths: [[-870, 436, -870, 442], [-930, 442, -870, 442], [-870, 442, -690, 442]], pw: 0, hub: [-870, 442], pos: [-800, 384], top: 32, spots: [[-870, 442], [-930, 442], [-690, 442]], gates: [['S', -870, -870, 442]] } }
  );
  shenzhen.pois.push(
    { id: 'window', n: '世界之窗', k: 'themepark', zone: 'window', h: [9, 22], c: 220, tags: ['view', 'walk', 'cute'], desc: '縮小版的世界景點擠在一個園子裡，中間一座鐵塔，入口是一座玻璃金字塔。' },
    { id: 'harbour', n: '歡樂港灣', k: 'park', zone: 'harbour', h: [0, 24], tags: ['view', 'walk'], desc: '海邊的公園，一座很大的摩天輪，晚上整圈亮著。' },
    { id: 'cocoon', n: '深圳灣體育中心', short: '春繭', k: 'landmark', zone: 'cocoon', tags: ['view', 'art'], desc: '一整片白色網格罩住的體育場，像一顆很大的繭。' }
  );

  /* ═════════ 日本 ═════════ */
  /* 日本城市共用的店：只要給每座城市一份「改名／指定位置」的清單，其餘的店沿著商店街自動排開 */
  var JP_SHOPS = [
    { id: 'inn', k: 'stay', n: '巷子裡的小旅館', short: '小旅館', desc: '玄關要脫鞋，房間是榻榻米，窗外是一片矮屋頂。' },
    { id: 'teishoku', k: 'breakfast', n: '巷口定食屋', h: [6.5, 14], c: 36, seats: 16, tags: ['salty', 'local', 'cheap'], desc: '烤魚、味噌湯、白飯和醃菜的早定食。' },
    { id: 'bakery', k: 'breakfast', n: '街角麵包店', h: [7, 18], c: 20, seats: 8, tags: ['sweet', 'light'], desc: '剛出爐的咖哩麵包和菠蘿麵包。' },
    { id: 'sushi', k: 'restaurant', n: '板前壽司', h: [11.5, 21.5], c: 148, seats: 18, tags: ['local', 'light', 'rich'], desc: '只有一排吧台，師傅一貫一貫捏好放在你面前。' },
    { id: 'izakaya', k: 'restaurant', n: '赤提燈居酒屋', h: [17, 24], c: 88, seats: 36, tags: ['local', 'rich', 'wine'], desc: '門口掛著紅燈籠，牆上貼滿手寫的菜單。' },
    { id: 'yoshoku', k: 'restaurant', n: '老派洋食屋', h: [11, 21], c: 68, seats: 28, tags: ['western', 'rich'], desc: '蛋包飯、漢堡排、拿坡里義大利麵。' },
    { id: 'noodle', k: 'noodle', n: '拉麵店', h: [11, 23.5], c: 36, seats: 12, tags: ['salty', 'rich', 'cheap'], desc: '門口的食券機先買票，吧台座位。' },
    { id: 'cafe_kissa', k: 'cafe', n: '純喫茶', h: [8, 21], c: 34, seats: 20, tags: ['coffee', 'quiet', 'history'], desc: '紅絲絨的椅子、虹吸壺，時間停在昭和。' },
    { id: 'cafe_cat', k: 'cafe', n: '貓咖啡', h: [10, 21], c: 46, seats: 16, tags: ['coffee', 'cat', 'cute'], desc: '七八隻貓各自睡在各自的位置上。' },
    { id: 'cafe_view', k: 'cafe', n: '屋上咖啡', h: [9, 22], c: 42, seats: 22, tags: ['coffee', 'view'], desc: '頂樓的露台座，看得到遠處的塔。' },
    { id: 'cafe_book', k: 'cafe', n: '書店咖啡', h: [9.5, 22], c: 40, seats: 20, tags: ['coffee', 'quiet'], desc: '書架之間擺了幾張桌子。' },
    { id: 'dessert', k: 'dessert', n: '和菓子屋', h: [9, 19.5], c: 16, seats: 10, tags: ['sweet', 'local'], desc: '大福、糰子、銅鑼燒，櫃子裡照季節換。' },
    { id: 'tea', k: 'tea', n: '日本茶房', h: [10, 20], c: 46, seats: 22, tags: ['tea', 'quiet', 'local'], desc: '一壺煎茶配一塊上生菓子。' },
    { id: 'snack', k: 'snack', n: '商店街小吃', h: [10.5, 21.5], c: 26, seats: 50, tags: ['salty', 'sweet', 'local', 'cheap'], desc: '可樂餅、鯛魚燒、烤糰子，邊走邊吃。' },
    { id: 'bistro', k: 'bistro', n: '高架下立飲', h: [17, 24], c: 68, seats: 24, tags: ['wine', 'local', 'cheap'], desc: '電車從頭頂轟隆隆開過去，大家站著喝。' },
    { id: 'conv1', k: 'conv', n: '日月便利・一號店', short: '日月便利', c: 15, desc: '24 小時。' }, { id: 'conv2', k: 'conv', n: '日月便利・二號店', short: '日月便利', c: 15, desc: '24 小時。' },
    { id: 'conv3', k: 'conv', n: '日月便利・三號店', short: '日月便利', c: 15, desc: '24 小時。' }, { id: 'conv4', k: 'conv', n: '日月便利・四號店', short: '日月便利', c: 15, desc: '24 小時。' },
    { id: 'book', k: 'book', n: '古書店', h: [10, 20], c: 48, tags: ['quiet', 'art'], desc: '門口的花車堆著一本一百的文庫本。' },
    { id: 'record', k: 'record', n: '中古唱片行', h: [11, 21], c: 90, tags: ['music', 'art'], desc: '城市流行樂的黑膠，可以試聽。' },
    { id: 'fashion', k: 'fashion', n: '古著與選物', h: [11, 21], c: 220, tags: ['style'], desc: '二手的工作外套和藍染襯衫。' },
    { id: 'stationery', k: 'stationery', n: '文具店', h: [10, 20], c: 58, tags: ['art', 'cute'], desc: '整面牆的筆，試寫紙上畫滿了圈圈。' },
    { id: 'scent', k: 'scent', n: '線香舖', h: [10, 19], c: 120, tags: ['style', 'quiet'], desc: '白檀、沉香和柚子的線香。' },
    { id: 'toy', k: 'toy', n: '扭蛋與玩具店', h: [10, 21], c: 60, tags: ['cute'], desc: '一整排扭蛋機，還有昭和的鐵皮玩具。' },
    { id: 'flower', k: 'flower', n: '轉角花店', h: [9, 19.5], c: 48, tags: ['cute', 'quiet'], desc: '門口的水桶裡插著當季的枝條。' },
    { id: 'souvenir', k: 'souvenir', n: '土產店', h: [9, 21], c: 45, tags: ['local'], desc: '一盒一盒包好的銘菓和手拭巾。' },
    { id: 'antique', k: 'antique', n: '骨董店', h: [11, 18.5], c: 120, tags: ['art', 'quiet'], desc: '豬口杯、舊時鐘和不知道年代的木箱。' },
    { id: 'dept', k: 'dept', n: '老牌百貨', h: [10, 20], c: 260, tags: ['style'], desc: '地下是食品街，頂樓有小神社。' },
    { id: 'mall', k: 'mall', n: '站前商場', h: [10, 21], c: 200, tags: ['style'], desc: '跟車站連在一起的商場。' },
    { id: 'post', k: 'post', n: '郵便局', h: [9, 17], desc: '可以蓋風景印。' }
  ];
  function jpPois(def, over) {
    var pts = [], i; def.commercial.forEach(function (c) { for (var t = c.from + 70; t < c.to; t += 140) pts.push(c.axis === 'z' ? [t, c.at] : [c.at, t]); });
    return shops(def, JP_SHOPS.map(function (sp, k) { var o = {}, ov = (over || {})[sp.id] || {}, q; for (q in sp) o[q] = sp[q]; for (q in ov) o[q] = ov[q]; if (!o.near) o.near = pts[(k * 7 + 3) % pts.length]; return o; }));
  }
  var WX_JP = WX_JIANGNAN;

  /* ───────── 東京：皇居、東京站、銀座、秋葉原、上野、淺草寺、隅田川與晴空塔、新宿（都廳、歌舞伎町、御苑）、明治神宮與原宿、澀谷十字路口、東京鐵塔與增上寺、台場 ───────── */
  var tokyoRiv = [];
  [[-1100, -540, 'n'], [-540, 20, 'm'], [20, 580, 's'], [580, 1100, 'b']].forEach(function (q, i) {
    var z0 = q[0], z1 = q[1], zm = (z0 + z1) / 2;
    tokyoRiv.push({ id: 'sumida_' + q[2], type: 'scene', rect: [980, z0, 1120, z1], scene: { ground: 'walk',
      items: [{ t: 'water', q: [1006, z0 + 16, 1104, z1 - 16], rim: false, wc: [96, 128, 140] }, { t: 'row', a: [1000, z0 + 22], b: [1000, z1 - 22], kind: 'sakura', gap: 13, h: 6.5, r: 2.6 }, { t: 'row', a: [996, z0 + 30], b: [996, z1 - 30], lamp: 1, gap: 40 }, { t: 'row', a: [997.5, z0 + 40], b: [997.5, z1 - 40], bench: 1, bx: 1, gap: 46 },
        { t: 'boat', at: [1050, zm - 60], ax: 'z', big: 1, c: [196, 70, 58] }, { t: 'boat', at: [1070, zm + 80], ax: 'z', big: 1, c: [236, 236, 232] }, { t: 'boat', at: [1040, zm + 150], ax: 'z', c: [86, 72, 60] }],
      paths: [[994, z0 + 18, 994, zm], [994, zm, 994, z1 - 18]], pw: 2.6, hub: [994, zm], pos: [1055, zm], top: 3, spots: [[994, zm], [994, z0 + 18], [994, z1 - 18]], gates: [['W', zm, 994, zm]] } });
  });
  var tokyo = {
    id: 'tokyo', name: '東京', en: 'TOKYO', country: '日本', lat: 35.68, lng: 139.76, tz: 9, poles: true, flora: [null, 'ginkgo', 'sakura', null],
    neon: [{ axis: 'z', at: -540, from: -980, to: -700, big: 1 }, { axis: 'x', at: -840, from: -680, to: -260, big: 1 }, { axis: 'x', at: 560, from: -540, to: -120, big: 1 }, { axis: 'z', at: 440, from: -1400, to: -840, big: 1 }, { axis: 'x', at: -980, from: 580, to: 860 }, { axis: 'x', at: 420, from: 160, to: 580 }, { axis: 'z', at: 160, from: -1120, to: -840, minTop: 7 }],
    admin: [['千代田區', '皇居、東京站、秋葉原', 120, ['皇居', '東京站', '秋葉原']], ['中央區', '銀座', 80, ['銀座']], ['台東區', '上野、淺草', 110, ['上野公園', '淺草寺']], ['墨田區', '晴空塔、隅田川', 80, ['晴空塔', '隅田川']], ['新宿區', '都廳、歌舞伎町、御苑', 110, ['都廳', '歌舞伎町', '新宿御苑']],
      ['澀谷區', '澀谷、原宿、明治神宮', 120, ['澀谷十字路口', '竹下通', '明治神宮']], ['港區', '東京鐵塔、增上寺、台場', 100, ['東京鐵塔', '增上寺', '台場']], ['文京區', '', 40, []], ['品川區', '', 40, []], ['目黑區', '', 40, []], ['世田谷區', '', 40, []], ['豐島區', '池袋', 40, []], ['江東區', '', 40, []]],
    note: '這一版是壓縮還原：皇居在中間，西邊是新宿、原宿、澀谷，東邊是東京站、銀座、秋葉原、上野、淺草，再過隅田川是晴空塔，南邊是東京鐵塔和台場的海。電車只有幾段是擺著的，不能搭；富士山、迪士尼、吉卜力都沒有建。價錢是虛擬貨幣，不是日圓。',
    meet: '黃昏在雷門底下會合', currency: '¥', seed: 20261220, hScale: 0.72, fallbackDistrict: 'yamanote',
    bounds: { x0: -1400, x1: 1400, z0: -1100, z1: 1100 }, outer: 2400,
    warp: { rot: 0.06, a1: 10, l1: 1050, p1: 0.7, a2: 6, l2: 440, m2: 900, p2: 0.2, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 24, st: 13, lane: 7, ped: 12 },
    water: [[-9999, 1100, 9999, 9999]], riverPath: [[-1700, 1220], [0, 1280], [1700, 1220]],
    regions: [{ id: 'city',
      xs: [L(-1400, 'st'), L(-1260, 'lane'), L(-1120, 'ave', '明治通'), L(-980, 'lane'), L(-840, 'st', '外苑西通'), L(-700, 'lane'), L(-560, 'ave', '青山通'), L(-420, 'lane'), L(-280, 'st', '內堀通'), L(-140, 'lane'), L(0, 'lane'), L(140, 'st', '日比谷通'), L(280, 'ave', '外堀通'), L(420, 'st', '中央通'), L(560, 'lane'), L(700, 'ave', '昭和通'), L(840, 'st', '國際通'), L(980, 'st', '江戶通'), L(1120, 'st', '墨堤通'), L(1260, 'lane'), L(1400, 'st')],
      zs: [L(-1100, 'st'), L(-960, 'lane'), L(-820, 'st', '言問通'), L(-680, 'lane'), L(-540, 'ave', '靖國通'), L(-400, 'lane'), L(-260, 'st', '新宿通北'), L(-120, 'st', '外堀北'), L(20, 'ave', '永代通'), L(160, 'lane', '竹下通'), L(300, 'st', '表參道'), L(440, 'ave', '晴海通'), L(580, 'st', '六本木通'), L(720, 'lane'), L(860, 'st', '芝大門'), L(1000, 'ave', '灣岸通'), L(1100, 'st')] }],
    over: [{ axis: 'z', at: 160, from: -1120, to: -840, cls: 'ped', name: '竹下通' }, { axis: 'x', at: 560, from: -400, to: -120, cls: 'ped', name: '電器街' }],
    commercial: [{ axis: 'z', at: -540, from: -1260, to: -700 }, { axis: 'x', at: -840, from: -680, to: -260 }, { axis: 'z', at: 160, from: -1120, to: -840 }, { axis: 'z', at: 300, from: -1120, to: -560 }, { axis: 'z', at: 440, from: -1400, to: -840 }, { axis: 'x', at: -980, from: 580, to: 860 }, { axis: 'x', at: 420, from: 160, to: 580 }, { axis: 'z', at: 300, from: 280, to: 840 },
      { axis: 'x', at: 560, from: -540, to: -120 }, { axis: 'z', at: -260, from: 420, to: 840 }, { axis: 'x', at: 700, from: -540, to: 20 }, { axis: 'z', at: -540, from: 420, to: 840 }, { axis: 'x', at: 840, from: -540, to: -260 }, { axis: 'z', at: 580, from: -560, to: 280 }, { axis: 'z', at: 20, from: 420, to: 840 }],
    leafy: [{ axis: 'z', at: 300, from: -1120, to: -560 }, { axis: 'x', at: -280, from: -260, to: 440 }, { axis: 'x', at: 140, from: -260, to: 440 }, { axis: 'z', at: -120, from: -560, to: 280 }, { axis: 'x', at: -560, from: 20, to: 580 }, { axis: 'z', at: 860, from: -280, to: 280 }],
    links: [],
    plan: { views: ['sensoji', 'kokyo', 'scramble', 'tokyotower', 'skytree'], rainViews: ['cafe_kissa', 'tea'], firstView: 'sensoji', night: ['kabukicho', 'scramble', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'tokyotower' },
    climate: { temp: { winter: [2, 11], spring: [10, 20], summer: [24, 32], autumn: [14, 22] }, wx: WX_JP },
    home: { look: [0, 0, 0], pos: [-700, 1800, 2500], fov: 30 },
    metro: [{ id: 'JY', name: '山手線', color: '#8FBF7A', stops: ['m_ueno', 'm_akiba', 'm_tokyo', 'm_shimbashi', 'm_shibuya', 'm_harajuku', 'm_shinjuku'] }, { id: 'G', name: '銀座線', color: '#E0A060', stops: ['m_asakusa', 'm_ueno', 'm_ginza', 'm_omotesando', 'm_shibuya'] }, { id: 'E', name: '大江戶線', color: '#C87AA6', stops: ['m_tocho', 'm_shinjuku', 'm_roppongi', 'm_daimon'] }],
    zones: tokyoRiv.concat([
      { id: 'kokyo', type: 'scene', rect: [-280, -120, 140, 300], scene: {
        items: [
          { t: 'water', q: [-254, -94, 114, -78], ax: 'x', rim: false }, { t: 'water', q: [-254, 258, 114, 274], ax: 'x', rim: false }, { t: 'water', q: [-254, -78, -238, 258], rim: false }, { t: 'water', q: [98, -78, 114, 258], rim: false },
          { t: 'box', q: [-238, -78, 98, -73], y1: 5.5, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [-238, -73, -233, 253], y1: 5.5, o: { c: [150, 146, 138], st: 'stone' } },
          { t: 'box', q: [93, -73, 98, 30], y1: 5.5, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [93, 50, 98, 253], y1: 5.5, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [-238, 253, -30, 258], y1: 5.5, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [-10, 253, 98, 258], y1: 5.5, o: { c: [150, 146, 138], st: 'stone' } },
          { t: 'bridge', at: [-20, 266], len: 24, w: 6, ax: 'z', arc: 2.4 }, { t: 'bridge', at: [106, 40], len: 24, w: 6, ax: 'x', arc: 0.7 }, { t: 'hall', q: [84, 32, 92, 48], o: { h: 5, gab: true, c: [236, 234, 228], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 4 } },
          { t: 'tenshu', at: [-64, 238], s: 13, n: 2, base: 6, y: 0.15 }, { t: 'frust', at: [40, -36], a: [20, 16], b: [16, 12], y0: 0.15, y1: 8, o: { c: [152, 148, 140], st: 'stone' } }, { t: 'map', q: [22, -52, 58, -20], top: 8 },
          { t: 'hall', q: [-130, 56, -40, 92], o: { h: 6, c: [236, 232, 220], rc: [110, 132, 120], base: [1.2, 0.5], bay: 5, noPlq: true } }, { t: 'hall', q: [-150, 110, -90, 130], o: { h: 4.6, c: [236, 232, 220], rc: [110, 132, 120], noPlq: true } },
          { t: 'row', a: [-20, 246], b: [-20, 150], kind: 'pine', gap: 12, h: 7, r: 2.4 }, { t: 'row', a: [60, 20], b: [60, 240], kind: 'sakura', gap: 14 }, { t: 'disc', at: [40, 90], r: 34, rz: 50, c: [150, 176, 132] }
        ],
        paths: [[-262, -102, -70, -102], [-70, -102, 122, -102], [122, -102, 122, 40], [122, 40, 122, 282], [122, 282, -20, 282], [-20, 282, -262, 282], [-262, 282, -262, 100], [-262, 100, -262, -102], [122, 40, 76, 40], [76, 40, 40, 40], [40, 40, 40, -14]],
        pw: 2.8, hub: [-20, 282], pos: [-70, 90], top: 12, spots: [[-20, 282], [40, -14], [122, 40], [-262, 100], [-70, -102], [40, 40]], gates: [['S', -20, -20, 282], ['E', 40, 122, 40], ['W', 100, -262, 100], ['N', -70, -70, -102]],
        trees: { n: 900, kinds: ['pine', 'pine', null, 'sakura', 'cedar'] } } },
      { id: 'tokyoeki', type: 'scene', rect: [280, 20, 420, 160], scene: { ground: 'plaza',
        items: [
          { t: 'box', q: [322, 40, 346, 140], y1: 12, o: { c: [170, 92, 72], st: 'lilong', seed: 3 } }, { t: 'box', q: [318, 80, 350, 100], y1: 15, o: { c: [170, 92, 72], st: 'lilong', seed: 5, roof: 'gable', rc: [70, 74, 82], rise: 3, noMap: true }, keep: false },
          { t: 'dome', at: [334, 52], y: 12, r: 8, drum: 2.5, sq: 0.7, seg: 8, o: { c: [96, 106, 122] } }, { t: 'dome', at: [334, 128], y: 12, r: 8, drum: 2.5, sq: 0.7, seg: 8, o: { c: [96, 106, 122] } },
          { t: 'rail', a: [396, 34], b: [396, 146], y: 7.5, cars: 5, c: [150, 196, 110], off: 0 }, { t: 'box', q: [352, 44, 386, 136], y0: 5.5, y1: 6.1, o: { c: [206, 210, 212], noMap: true }, keep: false }, { t: 'box', q: [354, 46, 356, 134], y1: 5.5, o: { c: [176, 176, 172], noMap: true }, keep: false }, { t: 'box', q: [382, 46, 384, 134], y1: 5.5, o: { c: [176, 176, 172], noMap: true }, keep: false },
          { t: 'lmglow', at: [334, 90], r: 40, y: 6, n: 10, size: 6, c: [255, 210, 150] }, { t: 'row', a: [300, 44], b: [300, 136], lantern: 1, gap: 23 }, { t: 'row', a: [306, 40], b: [306, 140], kind: 'ginkgo', gap: 25, h: 7, r: 2.2 }
        ],
        paths: [[296, 90, 312, 90], [312, 90, 312, 50], [312, 90, 312, 130]], pw: 0, hub: [312, 90], pos: [334, 90], top: 22, spots: [[312, 90], [312, 50], [312, 130]], gates: [['W', 90, 296, 90]] } },
      { id: 'sensoji', type: 'scene', rect: [840, -960, 980, -540], scene: { ground: 'walk',
        items: [
          { t: 'hall', q: [886, -934, 934, -904], o: { h: 10, c: [196, 70, 58], rc: [84, 92, 98], base: [2.4, 1], bay: 4.8, porch: 's', pd: 3, dbl: true } },
          { t: 'pagoda', at: [868, -884], r: 4.6, n: 5, o: { seg: 4, c: [196, 70, 58], rc: [84, 92, 98], fh: 5, taper: 0.07, eave: 2.1, st: 'palace', sc: [206, 170, 90] } },
          { t: 'hall', q: [892, -862, 928, -848], o: { h: 7, dbl: true, c: [196, 70, 58], rc: [84, 92, 98], open: true, noMap: true, bay: 6 } }, { t: 'lathe', at: [910, -855], prof: [[0.3, 2.4], [1.5, 2.8], [1.7, 4.2], [1.5, 5.6], [0.3, 6]], seg: 10, o: { c: [206, 70, 52], cl: 'flood' }, keep: false },
          { t: 'box', q: [896, -828, 903, -798], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 1, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'box', q: [917, -828, 924, -798], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 2, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'glow', at: [910, -813], y: 3.4, size: 4, c: [255, 190, 120] }, { t: 'box', q: [896, -796, 903, -766], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 3, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'box', q: [917, -796, 924, -766], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 4, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'glow', at: [910, -781], y: 3.4, size: 4, c: [255, 190, 120] }, { t: 'box', q: [896, -764, 903, -734], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 5, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'box', q: [917, -764, 924, -734], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 6, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'glow', at: [910, -749], y: 3.4, size: 4, c: [255, 190, 120] }, { t: 'box', q: [896, -732, 903, -702], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 7, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'box', q: [917, -732, 924, -702], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 8, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'glow', at: [910, -717], y: 3.4, size: 4, c: [255, 190, 120] }, { t: 'box', q: [896, -700, 903, -670], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 9, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'box', q: [917, -700, 924, -670], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 10, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'glow', at: [910, -685], y: 3.4, size: 4, c: [255, 190, 120] }, { t: 'box', q: [896, -668, 903, -638], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 11, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'box', q: [917, -668, 924, -638], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 12, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'glow', at: [910, -653], y: 3.4, size: 4, c: [255, 190, 120] }, { t: 'box', q: [896, -636, 903, -606], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 13, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'box', q: [917, -636, 924, -606], y1: 3.6, o: { c: [196, 70, 58], st: 'shop', cl: 'shop', seed: 14, roof: 'gable', rc: [84, 92, 98], rise: 1.1 } }, { t: 'glow', at: [910, -621], y: 3.4, size: 4, c: [255, 190, 120] },
          { t: 'hall', q: [899, -594, 921, -582], o: { h: 9.4, c: [196, 70, 58], rc: [84, 92, 98], open: true, noMap: true, bay: 7.3 } }, { t: 'lathe', at: [910, -588], prof: [[0.5, 3.4], [0.7, 3.7], [1.8, 4.1], [2.15, 5.6], [1.8, 7.1], [0.7, 7.5], [0.5, 7.8]], seg: 12, o: { c: [206, 58, 44], cl: 'flood' }, keep: false }, { t: 'lathe', at: [910, -588], prof: [[0.72, 3.4], [0.72, 3.75]], seg: 12, o: { c: [40, 40, 44] }, keep: false }, { t: 'lathe', at: [910, -588], prof: [[0.72, 7.45], [0.72, 7.8]], seg: 12, o: { c: [40, 40, 44] }, keep: false }, { t: 'box', q: [900.5, -592, 905.5, -584], y0: 0.15, y1: 6.4, o: { c: [176, 62, 52], noMap: true }, keep: false }, { t: 'box', q: [914.5, -592, 919.5, -584], y0: 0.15, y1: 6.4, o: { c: [176, 62, 52], noMap: true }, keep: false }, { t: 'lmglow', at: [910, -588], r: 4, y: 5.4, n: 6, size: 5, c: [255, 120, 80] },
          { t: 'torii', at: [950, -880], s: 0.8, c: [150, 146, 138] }, { t: 'hall', q: [940, -920, 960, -904], o: { h: 4.6, c: [196, 70, 58], rc: [84, 92, 98], noPlq: true } }, { t: 'pav', at: [884, -872], r: 2.6, n: 4, rc: [84, 92, 98] },
          { t: 'lathe', at: [910, -880], prof: [[1.6, 0.15], [1.2, 0.9], [1.8, 1.3], [1.8, 2.2], [2.6, 2.6], [0.05, 3.6]], seg: 8, o: { c: [120, 108, 86] } },
          { t: 'houses', q: [846, -828, 884, -614], typ: 'machiya', d: 'shitamachi', sides: { E: true, W: true } }, { t: 'houses', q: [936, -828, 974, -614], typ: 'machiya', d: 'shitamachi', sides: { W: true, E: true } }, { t: 'row', a: [890, -826], b: [890, -606], lantern: 1, gap: 22 }, { t: 'row', a: [930, -826], b: [930, -606], lantern: 1, gap: 22 }, { t: 'row', a: [870, -600], b: [870, -560], kind: 'sakura', gap: 12 }, { t: 'row', a: [950, -600], b: [950, -560], kind: 'sakura', gap: 12 }
        ],
        paths: [[910, -566, 910, -600], [910, -600, 910, -716], [910, -716, 910, -838], [910, -838, 910, -870], [910, -870, 894, -880], [894, -880, 910, -892], [910, -870, 926, -880], [926, -880, 910, -892], [910, -892, 910, -898], [926, -880, 950, -880], [950, -880, 950, -898]],
        pw: 0, hub: [910, -838], pos: [910, -900], top: 30, spots: [[910, -898], [910, -838], [910, -716], [910, -600], [950, -898]], gates: [['S', 910, 910, -566]], trees: { n: 30, kinds: ['ginkgo', 'sakura', 'pine'] } } },
      { id: 'skytree', type: 'scene', rect: [1120, -820, 1400, -540], scene: { ground: 'plaza',
        items: [
          { t: 'lathe', at: [1270, -680], prof: [[24, 0.15], [19, 60], [14, 150], [10.5, 280], [11.5, 292], [16, 302], [16, 318], [12, 324], [9.5, 334], [11, 340], [13, 346], [13, 356], [8, 362], [4.4, 372], [2.6, 420], [0.4, 458]], seg: 12, o: { c: [224, 232, 240], st: 'office', cl: 'flood', seed: 2, map: true } },
          { t: 'lmglow', at: [1270, -680], r: 16, y: 310, n: 12, size: 10, c: [170, 150, 255] }, { t: 'lmglow', at: [1270, -680], r: 13, y: 350, n: 10, size: 10, c: [120, 200, 255] }, { t: 'lmglow', at: [1270, -680], r: 14, y: 160, n: 6, size: 12, c: [170, 150, 255] }, { t: 'lmglow', at: [1270, -680], r: 19, y: 60, n: 6, size: 12, c: [120, 200, 255] }, { t: 'glow', at: [1270, -680], y: 460, size: -9, c: [255, 90, 80], cl: 5 },
          { t: 'box', q: [1300, -760, 1380, -620], y1: 22, o: { st: 'curtain', cl: 'shop', c: [206, 212, 218], seed: 4 } }, { t: 'box', q: [1200, -610, 1380, -566], y1: 14, o: { st: 'shop', cl: 'shop', c: [226, 222, 214], seed: 6 } },
          { t: 'row', a: [1140, -800], b: [1140, -560], kind: 'sakura', gap: 13 }, { t: 'row', a: [1160, -640], b: [1160, -740], lantern: 1, gap: 20 }, { t: 'disc', at: [1200, -690], r: 22, c: 'cream', pave: 1 }
        ],
        paths: [[1136, -690, 1180, -690], [1180, -690, 1180, -770], [1180, -690, 1180, -630], [1180, -690, 1236, -690]], pw: 0, hub: [1180, -690], pos: [1270, -680], top: 458, spots: [[1236, -690], [1180, -690], [1180, -770], [1180, -630]], gates: [['W', -690, 1136, -690]] } },
      { id: 'ueno', type: 'scene', rect: [420, -820, 840, -540], scene: {
        items: [
          { t: 'lake', e: [520, -640, 72, 62, 0.1], boats: 8, gap: 0.16, kinds: ['sakura', 'willow'], lamps: 0.3 }, { t: 'isle', at: [520, -640], r: 15, pav: 6, pr: 4.2, tiers: 2, rc: [110, 150, 130], trees: 3, kind: 'sakura' }, { t: 'causeway', pts: [[592, -640], [535, -640]], w: 5, gap: 9 },
          { t: 'lotus', at: [480, -610], r: 20 }, { t: 'lotus', at: [540, -690], r: 18 }, { t: 'lotus', at: [470, -670], r: 14 },
          { t: 'hall', q: [600, -806, 700, -776], o: { h: 9, c: [214, 206, 190], rc: [96, 108, 104], base: [1.6, 0.7], bay: 5.2, porch: 's', pd: 2.6 } }, { t: 'disc', at: [650, -716], r: 22, c: 'water' }, { t: 'lmglow', at: [650, -716], r: 16, y: 0.8, n: 10, size: 2.4, c: [170, 210, 240] },
          { t: 'hill', e: [780, -760, 36, 30, 4], trees: 5, kinds: ['bamboo'] }, { t: 'panda', at: [780, -760], n: 3, r: 10 }, { t: 'wall', q: [748, -726, 812, -726], h: 1.3, c: [150, 170, 140], cap: [120, 140, 112], noMap: true }, { t: 'hall', q: [740, -800, 800, -790], o: { h: 4, gab: true, c: [214, 206, 190], rc: [110, 132, 104], open: true, noMap: true, noPlq: true } },
          { t: 'torii', at: [720, -620], s: 0.7 }, { t: 'pagoda', at: [760, -640], r: 2.6, n: 5, o: { seg: 4, c: [120, 92, 74], rc: [74, 80, 86], fh: 3, taper: 0.07, eave: 2, lit: false } },
          { t: 'row', a: [642, -570], b: [642, -690], kind: 'sakura', gap: 9, h: 7, r: 3 }, { t: 'row', a: [658, -570], b: [658, -690], kind: 'sakura', gap: 9, h: 7, r: 3 }, { t: 'row', a: [640, -580], b: [640, -680], lantern: 1, gap: 25 }
        ],
        paths: [[650, -556, 650, -640], [650, -640, 650, -690], [650, -690, 620, -716], [620, -716, 650, -744], [650, -690, 680, -716], [680, -716, 650, -744], [650, -744, 650, -766], [650, -640, 600, -640], [680, -716, 780, -718], [650, -640, 720, -632], [720, -632, 720, -606]],
        pw: 3, hub: [650, -640], pos: [650, -700], top: 14, spots: [[650, -640], [600, -640], [650, -766], [780, -718], [720, -606], [650, -744]], gates: [['S', 650, 650, -556]], trees: { n: 190, kinds: ['sakura', 'sakura', null, 'ginkgo', 'pine'] } } },
      { id: 'gyoen', type: 'park', rect: [-980, -260, -700, 20], pond: 1, dense: 1.1 },
      { id: 'tocho', type: 'scene', rect: [-1260, -540, -1120, -400], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-1238, -506, -1142, -468], y1: 110, o: { st: 'curtain', cl: 'office', c: [176, 180, 188], seed: 3 } }, { t: 'box', q: [-1238, -506, -1208, -468], y0: 110, y1: 172, o: { st: 'curtain', cl: 'office', c: [176, 180, 188], seed: 4, noMap: true }, keep: false }, { t: 'box', q: [-1172, -506, -1142, -468], y0: 110, y1: 172, o: { st: 'curtain', cl: 'office', c: [176, 180, 188], seed: 5, noMap: true }, keep: false },
          { t: 'box', q: [-1232, -500, -1214, -474], y0: 172, y1: 180, o: { st: 'curtain', cl: 'flood', c: [196, 200, 206], noMap: true }, keep: false }, { t: 'box', q: [-1166, -500, -1148, -474], y0: 172, y1: 180, o: { st: 'curtain', cl: 'flood', c: [196, 200, 206], noMap: true }, keep: false },
          { t: 'glow', at: [-1223, -487], y: 182, size: -7, c: [255, 90, 80], cl: 5 }, { t: 'glow', at: [-1157, -487], y: 182, size: -7, c: [255, 90, 80], cl: 5 }, { t: 'disc', at: [-1190, -440], r: 30, rz: 16, c: 'cream', pave: 1 }, { t: 'row', a: [-1240, -420], b: [-1140, -420], kind: 'ginkgo', gap: 14, h: 7, r: 2.2 }],
        paths: [[-1190, -416, -1190, -440], [-1190, -440, -1230, -444], [-1190, -440, -1150, -444]], pw: 0, hub: [-1190, -440], pos: [-1190, -487], top: 180, spots: [[-1190, -440], [-1230, -444], [-1150, -444]], gates: [['S', -1190, -1190, -416]] } },
      { id: 'meiji', type: 'scene', rect: [-1400, -120, -1120, 300], scene: {
        items: [
          { t: 'strip', pts: [[-1260, 284], [-1260, -6]], w: 10, c: [206, 200, 188] }, { t: 'strip', pts: [[-1136, 180], [-1260, 180]], w: 8, c: [206, 200, 188] },
          { t: 'torii', at: [-1260, 236], s: 1.7, c: [150, 118, 88] }, { t: 'torii', at: [-1260, 96], s: 1.7, c: [150, 118, 88] }, { t: 'torii', at: [-1170, 180], s: 1.4, ax: 'x', c: [150, 118, 88] },
          { t: 'wall', q: [-1310, -10, -1278, -10], h: 3, c: [150, 118, 88], cap: [110, 150, 130] }, { t: 'wall', q: [-1242, -10, -1210, -10], h: 3, c: [150, 118, 88], cap: [110, 150, 130] }, { t: 'wall', q: [-1310, -96, -1310, -10], h: 3, c: [150, 118, 88], cap: [110, 150, 130] }, { t: 'wall', q: [-1210, -96, -1210, -10], h: 3, c: [150, 118, 88], cap: [110, 150, 130] },
          { t: 'hall', q: [-1278, -18, -1242, -4], o: { h: 5, gab: true, c: [150, 118, 88], rc: [110, 150, 130], open: true, noMap: true, noPlq: true, bay: 5 } }, { t: 'hall', q: [-1288, -92, -1232, -64], o: { h: 7, c: [150, 118, 88], rc: [110, 150, 130], base: [1.4, 0.6], bay: 4.6, porch: 's', pd: 2.6, noPlq: true } },
          { t: 'box', q: [-1250, 140, -1247, 168], y1: 2.6, o: { c: [236, 232, 220], noMap: true }, keep: false }
        ],
        paths: [[-1260, 284, -1260, 180], [-1260, 180, -1260, 60], [-1260, 60, -1260, -26], [-1260, -26, -1260, -52], [-1136, 180, -1260, 180]], pw: 0, hub: [-1260, 180], pos: [-1260, -60], top: 16, spots: [[-1260, -52], [-1260, 60], [-1260, 180], [-1260, -26]], gates: [['S', -1260, -1260, 284], ['E', 180, -1136, 180]],
        trees: { n: 1100, kinds: ['cedar', null, 'cedar', 'pine', null], hmin: 8, hmax: 13 } } },
      { id: 'scramble', type: 'scene', rect: [-1120, 440, -980, 580], scene: { ground: 'walk',
        items: [
          { t: 'box', q: [-1118, 500, -982, 526], y0: 0.15, y1: 0.172, o: { c: [92, 94, 100], cr: [92, 94, 100], noMap: true }, keep: false }, { t: 'box', q: [-1064, 442, -1038, 578], y0: 0.15, y1: 0.172, o: { c: [92, 94, 100], cr: [92, 94, 100], noMap: true }, keep: false },
          { t: 'zebra', a: [-1064, 496], b: [-1038, 496], w: 6, y: 0.182 }, { t: 'zebra', a: [-1064, 530], b: [-1038, 530], w: 6, y: 0.182 }, { t: 'zebra', a: [-1068, 500], b: [-1068, 526], w: 6, y: 0.182 }, { t: 'zebra', a: [-1034, 500], b: [-1034, 526], w: 6, y: 0.182 }, { t: 'zebra', a: [-1064, 500], b: [-1038, 526], w: 5, y: 0.182 }, { t: 'zebra', a: [-1064, 526], b: [-1038, 500], w: 5, y: 0.182 },
          { t: 'box', q: [-1102, 458, -1074, 490], y1: 44, o: { st: 'curtain', cl: 'shop', c: [196, 204, 212], seed: 3 } }, { t: 'box', q: [-1028, 458, -1006, 490], y1: 32, o: { st: 'office', cl: 'shop', c: [226, 222, 214], seed: 5 } },
          { t: 'box', q: [-1102, 536, -1074, 568], y1: 52, o: { st: 'office', cl: 'shop', c: [214, 210, 204], seed: 7 } }, { t: 'box', q: [-1028, 536, -1006, 568], y1: 128, o: { st: 'curtain', cl: 'office', c: [176, 190, 204], seed: 9 } },
          { t: 'sign', scr: 1, at: [-1088, 490.4], y: 18, w: 24, h: 16, ax: 'x', c: [120, 200, 240] }, { t: 'sign', scr: 1, at: [-1073.6, 474], y: 22, w: 26, h: 14, ax: 'z', c: [240, 120, 190] }, { t: 'sign', at: [-1073.6, 474], y: 8, w: 20, h: 7, ax: 'z', c: [250, 240, 220] },
          { t: 'sign', scr: 1, at: [-1017, 490.4], y: 12, w: 18, h: 12, ax: 'x', c: [250, 190, 80] }, { t: 'sign', scr: 1, at: [-1028.4, 474], y: 10, w: 24, h: 9, ax: 'z', c: [120, 220, 150] },
          { t: 'sign', scr: 1, at: [-1088, 535.6], y: 20, w: 24, h: 15, ax: 'x', c: [236, 84, 84] }, { t: 'sign', scr: 1, at: [-1073.6, 552], y: 14, w: 22, h: 18, ax: 'z', c: [90, 200, 230] }, { t: 'sign', at: [-1088, 535.6], y: 6, w: 22, h: 6, ax: 'x', c: [250, 240, 220] },
          { t: 'sign', scr: 1, at: [-1017, 535.6], y: 14, w: 18, h: 22, ax: 'x', c: [240, 120, 190] }, { t: 'sign', scr: 1, at: [-1028.4, 552], y: 18, w: 26, h: 12, ax: 'z', c: [250, 160, 70] },
          { t: 'rail', a: [-997, 446], b: [-997, 574], y: 8.5, cars: 5, c: [150, 196, 110] },
          { t: 'lathe', at: [-1070, 540], prof: [[0.9, 0.15], [0.9, 0.9], [0.05, 0.9]], seg: 8, o: { c: 'stone' }, keep: false }, { t: 'lathe', at: [-1070, 540], prof: [[0.05, 0.9], [0.42, 1.0], [0.46, 1.5], [0.2, 1.75], [0.3, 2.0], [0.05, 2.2]], seg: 6, o: { c: [124, 100, 76] }, keep: false },
          { t: 'tree', at: [-1071, 546], kind: 'sakura', h: 6, r: 2.4 }, { t: 'tree', at: [-1031, 494], kind: 'ginkgo', h: 6.5, r: 2 }, { t: 'tree', at: [-1071, 493], kind: 'ginkgo', h: 6.5, r: 2 }, { t: 'tree', at: [-1031, 533], kind: 'ginkgo', h: 6.5, r: 2 }
        ],
        paths: [[-1068, 496, -1034, 496], [-1034, 496, -1034, 530], [-1034, 530, -1068, 530], [-1068, 530, -1068, 496], [-1068, 496, -1051, 513], [-1051, 513, -1034, 530], [-1068, 530, -1051, 513], [-1051, 513, -1034, 496]],
        pw: 0, hub: [-1051, 513], pos: [-1051, 513], top: 20, spots: [[-1051, 513], [-1068, 496], [-1034, 530], [-1068, 530], [-1034, 496]], gates: [['N', -1068, -1068, 496], ['S', -1034, -1034, 530], ['W', 530, -1068, 530], ['E', 496, -1034, 496]] } },
      { id: 'tokyotower', type: 'scene', rect: [-140, 580, 140, 860], scene: {
        items: [
          { t: 'lattice', at: [0, 690], h: 240, w: 64, c: [228, 96, 56], c2: [240, 238, 232], levels: 10, frac: 0.84, tk: 1.3, decks: [[0.42, 7, 4], [0.74, 4, 2]], gc: [255, 150, 80] },
          { t: 'hall', q: [62, 792, 98, 806], o: { h: 8, dbl: true, c: [196, 70, 58], rc: [74, 80, 86], open: true, noMap: true, bay: 6 } }, { t: 'hall', q: [54, 716, 106, 746], o: { h: 9, c: [226, 220, 208], rc: [74, 80, 86], base: [2, 0.8], bay: 5, porch: 's', pd: 2.6, dbl: true } },
          { t: 'hall', q: [112, 760, 126, 786], o: { h: 4.4, gab: true, c: [226, 220, 208], rc: [74, 80, 86], noPlq: true } }, { t: 'lathe', at: [80, 770], prof: [[1.4, 0.15], [1.0, 0.9], [1.6, 1.3], [1.6, 2.2], [2.2, 2.6], [0.05, 3.4]], seg: 8, o: { c: [120, 108, 86] } },
          { t: 'row', a: [40, 800], b: [40, 730], kind: 'sakura', gap: 10 }, { t: 'row', a: [-100, 610], b: [-100, 830], kind: 'sakura', gap: 14 }, { t: 'row', a: [70, 812], b: [90, 812], lantern: 1, gap: 20 }
        ],
        paths: [[80, 844, 80, 818], [80, 818, 80, 780], [80, 818, 44, 780], [44, 780, 44, 760], [44, 760, 12, 716], [0, 596, 0, 640], [0, 640, 12, 716]], pw: 2.8, hub: [80, 818], pos: [0, 690], top: 240, spots: [[12, 716], [80, 780], [80, 818], [0, 640]], gates: [['S', 80, 80, 844], ['N', 0, 0, 596]],
        trees: { n: 120, kinds: ['sakura', null, 'pine', 'ginkgo'] } } },
      { id: 'odaiba', type: 'scene', rect: [420, 1000, 980, 1100], scene: { ground: 'walk',
        items: [
          { t: 'strip', pts: [[440, 1082], [700, 1082]], w: 24, c: [226, 208, 168], y: 0.17 },
          { t: 'box', q: [500, 1175, 510, 1187], y0: 0, y1: 92, o: { c: [236, 236, 232], cr: [236, 236, 232], noMap: true }, keep: false }, { t: 'box', q: [680, 1175, 690, 1187], y0: 0, y1: 92, o: { c: [236, 236, 232], cr: [236, 236, 232], noMap: true }, keep: false }, { t: 'box', q: [380, 1176, 810, 1186], y0: 34, y1: 37.5, o: { c: [168, 174, 182], cr: [120, 124, 130], noMap: true }, keep: false }, { t: 'beam', a: [505, 90.0, 1177], b: [528, 68.1, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [505, 90.0, 1185], b: [528, 68.1, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [528, 68.1, 1177], b: [550, 52.5, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [528, 68.1, 1185], b: [550, 52.5, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [528, 68.1, 1177], b: [528, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [550, 52.5, 1177], b: [572, 43.1, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [550, 52.5, 1185], b: [572, 43.1, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [550, 52.5, 1177], b: [550, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [572, 43.1, 1177], b: [595, 40.0, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [572, 43.1, 1185], b: [595, 40.0, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [572, 43.1, 1177], b: [572, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [685, 90.0, 1177], b: [662, 68.1, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [685, 90.0, 1185], b: [662, 68.1, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [662, 68.1, 1177], b: [640, 52.5, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [662, 68.1, 1185], b: [640, 52.5, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [662, 68.1, 1177], b: [662, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [640, 52.5, 1177], b: [618, 43.1, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [640, 52.5, 1185], b: [618, 43.1, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [640, 52.5, 1177], b: [640, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [618, 43.1, 1177], b: [595, 40.0, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [618, 43.1, 1185], b: [595, 40.0, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [618, 43.1, 1177], b: [618, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [505, 90.0, 1177], b: [479, 67.7, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [505, 90.0, 1185], b: [479, 67.7, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [479, 67.7, 1177], b: [452, 51.8, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [479, 67.7, 1185], b: [452, 51.8, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [479, 67.7, 1177], b: [479, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [452, 51.8, 1177], b: [426, 42.2, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [452, 51.8, 1185], b: [426, 42.2, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [452, 51.8, 1177], b: [452, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [426, 42.2, 1177], b: [400, 39.0, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [426, 42.2, 1185], b: [400, 39.0, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [426, 42.2, 1177], b: [426, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [685, 90.0, 1177], b: [711, 67.7, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [685, 90.0, 1185], b: [711, 67.7, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [711, 67.7, 1177], b: [738, 51.8, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [711, 67.7, 1185], b: [738, 51.8, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [711, 67.7, 1177], b: [711, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [738, 51.8, 1177], b: [764, 42.2, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [738, 51.8, 1185], b: [764, 42.2, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [738, 51.8, 1177], b: [738, 37.5, 1177], w: 0.3, c: [236, 236, 232] }, { t: 'beam', a: [764, 42.2, 1177], b: [790, 39.0, 1177], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [764, 42.2, 1185], b: [790, 39.0, 1185], w: 0.8, c: [236, 236, 232] }, { t: 'beam', a: [764, 42.2, 1177], b: [764, 37.5, 1177], w: 0.3, c: [236, 236, 232] },
          { t: 'lmglow', at: [595, 1181], r: 90, y: 40, n: 2, size: 10, c: [180, 220, 255] }, { t: 'glow', at: [505, 1181], y: 93, size: 8, c: [255, 240, 220] }, { t: 'glow', at: [685, 1181], y: 93, size: 8, c: [255, 240, 220] },
          { t: 'box', q: [800, 1018, 900, 1046], y1: 62, o: { st: 'office', cl: 'office', c: [206, 210, 214], seed: 4 } }, { t: 'lathe', at: [870, 1032], prof: [[0.3, 34], [9, 37], [14, 44], [14, 50], [9, 57], [0.3, 60]], seg: 14, o: { c: [214, 218, 224], cl: 'flood' }, keep: false },
          { t: 'row', a: [440, 1034], b: [780, 1034], kind: 'pine', gap: 16, h: 7, r: 2.2 }, { t: 'row', a: [446, 1042], b: [776, 1042], lamp: 1, gap: 36 }, { t: 'row', a: [450, 1046], b: [770, 1046], bench: 1, gap: 30 }, { t: 'sail', at: [560, 1140], ax: 'x' }, { t: 'boat', at: [460, 1150], ax: 'x', big: 1, c: [196, 70, 58] }, { t: 'boat', at: [720, 1130], ax: 'x', big: 1, c: [236, 236, 232] }
        ],
        paths: [[700, 1014, 700, 1052], [436, 1052, 700, 1052], [700, 1052, 790, 1052]], pw: 0, hub: [700, 1052], pos: [600, 1100], top: 60, spots: [[700, 1052], [436, 1052], [790, 1052], [560, 1052]], gates: [['N', 700, 700, 1014]] } }
    ]),
    districts: {
      shinjuku: { name: '西新宿', typo: [['tower', 0.8], ['mid', 0.2]], floors: [6, 9], tower: [28, 52], big: true },
      kabuki: { name: '歌舞伎町', typo: [['zakkyo', 0.85], ['mid', 0.15]], floors: [5, 9], tower: [12, 16] },
      harajuku: { name: '原宿・表參道', typo: [['zakkyo', 0.35], ['perim', 0.3], ['jphouse', 0.35]], floors: [3, 6], tower: [10, 14] },
      shibuya: { name: '澀谷', typo: [['zakkyo', 0.55], ['tower', 0.25], ['mid', 0.2]], floors: [6, 10], tower: [20, 40] },
      roppongi: { name: '六本木・芝', typo: [['mid', 0.4], ['tower', 0.3], ['perim', 0.3]], floors: [5, 9], tower: [20, 38] },
      marunouchi: { name: '丸之內', typo: [['tower', 0.85], ['perim', 0.15]], floors: [7, 9], tower: [26, 40], big: true },
      ginza: { name: '銀座', typo: [['zakkyo', 0.6], ['perim', 0.4]], floors: [7, 10], tower: [14, 18] },
      akiba: { name: '秋葉原', typo: [['zakkyo', 0.75], ['mid', 0.25]], floors: [6, 9], tower: [12, 16] },
      shitamachi: { name: '下町', typo: [['jphouse', 0.5], ['machiya', 0.25], ['mid', 0.25]], floors: [2, 5], tower: [8, 12] },
      bay: { name: '灣岸', typo: [['tower', 0.5], ['slabs', 0.5]], floors: [6, 10], tower: [26, 44] },
      bunkyo: { name: '文京', typo: [['jphouse', 0.5], ['mid', 0.3], ['slabs', 0.2]], floors: [3, 7], tower: [10, 16] },
      yamanote: { name: '山手住宅區', typo: [['jphouse', 0.6], ['mid', 0.25], ['perim', 0.15]], floors: [2, 5], tower: [10, 14] }
    },
    district: function (x, z) {
      if (z >= 860) return 'bay';
      if (x < -840 && z < -260) return (x > -980 && z > -680) ? 'kabuki' : 'shinjuku';
      if (x >= -980 && x < -700 && z >= -680 && z < -260) return 'kabuki';
      if (x < -560 && z >= 440) return 'shibuya';
      if (x < -560 && z >= 20) return 'harajuku';
      if (x >= 140 && x < 560 && z >= -120 && z < 160) return 'marunouchi';
      if (x >= 280 && x < 840 && z >= 160 && z < 580) return 'ginza';
      if (x >= 420 && x < 840 && z >= -540 && z < -120) return 'akiba';
      if (x >= 420 && z < -120) return 'shitamachi';
      if (x >= 1120) return 'shitamachi';
      if (x >= -560 && x < 280 && z >= 300) return 'roppongi';
      if (z < -120 && x >= -700) return 'bunkyo';
      return 'yamanote';
    },
    pois: []
  };
  tokyo.pois = jpPois(tokyo, {
    inn: { n: '谷中・町家民宿', short: '町家民宿', near: [420, -470], desc: '下町巷子裡的木造老屋，玄關要脫鞋，走路三分鐘有澡堂。' },
    teishoku: { n: '築地・早定食', near: [560, 370] }, sushi: { n: '銀座・板前壽司', near: [420, 230] }, izakaya: { n: '新橋・高架下居酒屋', near: [280, 510] }, yoshoku: { n: '淺草・老派洋食屋', near: [840, -470] },
    noodle: { n: '新宿・醬油拉麵', near: [-840, -470] }, cafe_kissa: { n: '神保町・純喫茶', near: [140, -190] }, cafe_cat: { n: '原宿・貓咖啡', near: [-980, 230] }, cafe_view: { n: '澀谷・屋上咖啡', near: [-1260, 440] }, cafe_book: { n: '代官山・書店咖啡', near: [-840, 510] },
    dessert: { n: '淺草・和菓子屋', near: [840, -400], desc: '人形燒、雷門米香、紅豆餡蜜。' }, tea: { n: '表參道・日本茶房', near: [-700, 300] },
    snack: { n: '竹下通小吃', near: [-980, 160], street: [[-1110, 160], [-850, 160]], desc: '可麗餅、棉花糖、炸肉餅，整條街都是學生。' }, bistro: { n: '有樂町・高架下立飲', near: [280, 300] },
    conv1: { n: '日月便利・新宿店', near: [-1120, -470] }, conv2: { n: '日月便利・澀谷店', near: [-980, 440] }, conv3: { n: '日月便利・上野店', near: [700, -470] }, conv4: { n: '日月便利・銀座店', near: [560, 300] },
    book: { n: '神保町・古書店', near: [140, -260] }, record: { n: '澀谷・中古唱片行', near: [-1190, 440] }, fashion: { n: '裏原宿・古著店', near: [-910, 300] }, toy: { n: '秋葉原・扭蛋會館', near: [560, -330], desc: '好幾層樓的扭蛋機和模型。' },
    souvenir: { n: '仲見世・土產店', near: [840, -540] }, dept: { n: '銀座・老牌百貨', near: [420, 370] }, mall: { n: '澀谷・站前商場', near: [-1050, 440] }, antique: { n: '淺草・骨董店', near: [700, -610] }, post: { n: '東京中央郵便局', near: [280, 90] }
  }).concat([
    { id: 'sensoji', n: '淺草寺', k: 'landmark', zone: 'sensoji', h: [6, 22], look: 'skytree', tags: ['history', 'walk', 'shop', 'local'], desc: '大紅燈籠的雷門進去是兩排小店，走到底是本堂和五重塔。' },
    { id: 'kokyo', n: '皇居・二重橋', short: '皇居', k: 'park', zone: 'kokyo', h: [0, 24], tags: ['walk', 'history', 'quiet', 'view'], desc: '一圈護城河和石垣，河邊是跑步的人；從大手門可以進東御苑。' },
    { id: 'tokyoeki', n: '東京站', k: 'landmark', zone: 'tokyoeki', look: 'tokyotower', tags: ['history', 'view'], desc: '紅磚的站舍兩頭各一個圓頂，後面的高架上停著電車。' },
    { id: 'ueno', n: '上野公園', k: 'park', zone: 'ueno', h: [5, 23], tags: ['walk', 'quiet', 'cute', 'art'], desc: '一條櫻花大道、不忍池的荷葉，動物園裡有熊貓。' },
    { id: 'skytree', n: '晴空塔', k: 'deck', zone: 'skytree', h: [9, 22], c: 180, look: 'skytree', tags: ['view'], desc: '隅田川對岸很高的白色鐵塔，晚上是紫色或藍色的。' },
    { id: 'sumida', n: '隅田川', k: 'view', zone: 'sumida_m', h: [0, 24], look: 'skytree', tags: ['view', 'walk', 'quiet'], desc: '河邊一整排櫻花，屋形船掛著燈籠慢慢開過去。' },
    { id: 'tocho', n: '都廳展望室', short: '都廳', k: 'deck', zone: 'tocho', h: [9.5, 22], look: 'tokyotower', tags: ['view'], desc: '兩座塔並排的市政廳，上面的展望室不用錢。' },
    { id: 'gyoen', n: '新宿御苑', k: 'park', zone: 'gyoen', h: [9, 17.5], c: 25, tags: ['walk', 'quiet'], desc: '高樓中間的一大片草地和池子。' },
    { id: 'meiji', n: '明治神宮', k: 'landmark', zone: 'meiji', h: [6, 17.5], tags: ['history', 'quiet', 'walk'], desc: '很深的森林裡一條碎石路，穿過兩座很大的木鳥居才到社殿。' },
    { id: 'scramble', n: '澀谷十字路口', k: 'view', zone: 'scramble', h: [0, 24], look: 'tokyotower', tags: ['view', 'walk'], desc: '綠燈一亮，人從四面八方一起走過去；四周是大螢幕，高架上有電車。' },
    { id: 'tokyotower', n: '東京鐵塔・增上寺', short: '東京鐵塔', k: 'deck', zone: 'tokyotower', h: [9, 22.5], c: 90, look: 'tokyotower', tags: ['view', 'history'], desc: '紅白相間的鐵塔，腳邊是增上寺的紅色山門。' },
    { id: 'odaiba', n: '台場', k: 'view', zone: 'odaiba', h: [0, 24], look: 'tokyotower', tags: ['view', 'walk'], desc: '海邊的沙灘和步道，對面是一座白色的大吊橋。' },
    { id: 'kabukicho', n: '歌舞伎町', k: 'street', lp: [-840, -470], street: [[-840, -670], [-840, -270]], tags: ['walk', 'shop', 'view'], desc: '整條街的直招牌疊在一起，晚上比白天還亮。' },
    { id: 'takeshita', n: '竹下通', k: 'street', lp: [-980, 160], street: [[-1110, 160], [-850, 160]], tags: ['walk', 'shop', 'cute'], desc: '很窄的步行街，可麗餅店和扭蛋店一家挨一家。' },
    { id: 'ginza', n: '銀座中央通', k: 'street', lp: [420, 300], street: [[420, 170], [420, 570]], tags: ['walk', 'shop', 'style'], desc: '老牌百貨和鐘樓的大街。' },
    { id: 'akiba', n: '秋葉原電器街', k: 'street', lp: [560, -260], street: [[560, -390], [560, -130]], tags: ['walk', 'shop', 'cute'], desc: '滿街的招牌和扭蛋機。' },
    { id: 'm_ueno', n: '上野站', k: 'metro', lp: [700, -540] }, { id: 'm_akiba', n: '秋葉原站', k: 'metro', lp: [420, -260] }, { id: 'm_tokyo', n: '東京站', k: 'metro', lp: [280, 20] }, { id: 'm_shimbashi', n: '新橋站', k: 'metro', lp: [280, 440] }, { id: 'm_shibuya', n: '澀谷站', k: 'metro', lp: [-1120, 440] }, { id: 'm_harajuku', n: '原宿站', k: 'metro', lp: [-1120, 160] }, { id: 'm_shinjuku', n: '新宿站', k: 'metro', lp: [-1120, -540] },
    { id: 'm_asakusa', n: '淺草站', k: 'metro', lp: [840, -540] }, { id: 'm_ginza', n: '銀座站', k: 'metro', lp: [420, 300] }, { id: 'm_omotesando', n: '表參道站', k: 'metro', lp: [-840, 300] }, { id: 'm_tocho', n: '都廳前站', k: 'metro', lp: [-1120, -400] }, { id: 'm_roppongi', n: '六本木站', k: 'metro', lp: [-280, 580] }, { id: 'm_daimon', n: '大門站', k: 'metro', lp: [140, 860] }
  ]);

  /* 山坡上某一點的高度（跟產生器裡 hill 的公式一樣），用來把殿、平台、筆畫放在坡面上 */
  function hillY(e, x, z) { var dx = (x - e[0]) / (e[2] * 0.4), dz = (z - e[1]) / (e[3] * 0.4); return Math.max(0, e[4] * Math.exp(-(dx * dx + dz * dz) / 2) * (0.87 + 0.13 * Math.sin(x * 0.067 + e[1] * 0.3) * Math.cos(z * 0.058 + e[0] * 0.3)) - e[4] * 0.045); }
  function slopeLine(e, a, b, n, w, c, lift) { var out = [], k; for (k = 0; k < n; k++) { var x0 = a[0] + (b[0] - a[0]) * k / n, z0 = a[1] + (b[1] - a[1]) * k / n, x1 = a[0] + (b[0] - a[0]) * (k + 1) / n, z1 = a[1] + (b[1] - a[1]) * (k + 1) / n; out.push({ t: 'beam', a: [x0, 0.15 + hillY(e, x0, z0) + (lift || 0.5), z0], b: [x1, 0.15 + hillY(e, x1, z1) + (lift || 0.5), z1], w: w, c: c }); } return out; }

  /* ───────── 京都：鴨川與川床、御所、二條城、金閣寺、銀閣寺與哲學之道、平安神宮、南禪寺水路閣、八坂神社與圓山公園、知恩院、清水寺舞台、八坂塔、祇園花見小路、錦市場、伏見稻荷千本鳥居、東寺、京都站與京都塔、嵐山渡月橋與竹林、大文字山 ───────── */
  var kyotoRiv = [], KZ = [-1100, -820, -540, -260, 20, 300, 580, 860, 1000, 1100];
  KZ.slice(0, -1).forEach(function (z0, i) {
    var z1 = KZ[i + 1], zm = (z0 + z1) / 2, z, x, it = [{ t: 'water', q: [36, z0 + 14, 104, z1 - 14], rim: false, wc: [128, 160, 158] }, { t: 'row', a: [116, z0 + 20], b: [116, z1 - 20], kind: 'sakura', gap: 13, h: 6.5, r: 2.6 }, { t: 'row', a: [121, z0 + 30], b: [121, z1 - 30], lamp: 1, gap: 44 }];
    if (i === 3 || i === 4) for (z = z0 + 24; z + 11 < z1 - 20; z += 14) {   // 納涼床：一格一格架在河岸上的木平台，掛著燈籠
      it.push({ t: 'box', q: [20, z, 33, z + 11], y0: 2.4, y1: 2.7, o: { c: [150, 116, 84], cr: [176, 140, 100], noMap: true }, keep: false }, { t: 'box', q: [32.4, z + 0.4, 32.8, z + 0.8], y1: 2.4, o: { c: [110, 86, 66], noMap: true }, keep: false }, { t: 'box', q: [32.4, z + 10.2, 32.8, z + 10.6], y1: 2.4, o: { c: [110, 86, 66], noMap: true }, keep: false },
        { t: 'beam', a: [33, 3.5, z], b: [33, 3.5, z + 11], w: 0.14, c: [110, 86, 66] }, { t: 'glow', at: [27, z + 5.5], y: 4.4, size: 3.2, c: [255, 190, 120] });
    } else it.push({ t: 'row', a: [24, z0 + 20], b: [24, z1 - 20], kind: i % 2 ? 'sakura' : 'willow', gap: 13, h: 6.5, r: 2.6 });
    if (i === 1) for (x = 40; x < 100; x += 5) it.push({ t: 'box', q: [x, zm - 1.2, x + 2.6, zm + 1.2], y1: 0.55, o: { c: [176, 172, 164], cr: [186, 182, 174], noMap: true }, keep: false });   // 飛石
    kyotoRiv.push({ id: 'kamo_' + i, type: 'scene', rect: [0, z0, 140, z1], scene: { items: it, paths: [[14, z0 + 18, 14, zm], [14, zm, 14, z1 - 18], [126, z0 + 18, 126, zm], [126, zm, 126, z1 - 18]], pw: 2.6, hub: [14, zm], pos: [70, zm], top: 3, spots: [[14, zm], [14, z0 + 18], [14, z1 - 18], [126, zm]], gates: [['W', zm, 14, zm], ['E', zm, 126, zm]] } });
  });
  var KYM = [1080, 450, 160, 90, 34], KYY = 0.15 + hillY(KYM, 1080, 450) + 0.25, KDM = [1120, -540, 130, 260, 66], kyStage = [], kyAq = [];
  [1066, 1076, 1085, 1094].forEach(function (x) { [464, 473, 482].forEach(function (z) { kyStage.push({ t: 'box', q: [x - 0.45, z - 0.45, x + 0.45, z + 0.45], y0: KYY - 17, y1: KYY - 0.5, o: { c: [110, 86, 66], noMap: true }, keep: false }); }); });
  [KYY - 4, KYY - 8.5].forEach(function (y) { [464, 473, 482].forEach(function (z) { kyStage.push({ t: 'beam', a: [1066, y, z], b: [1094, y, z], w: 0.5, c: [110, 86, 66] }); }); [1066, 1076, 1085, 1094].forEach(function (x) { kyStage.push({ t: 'beam', a: [x, y, 464], b: [x, y, 482], w: 0.5, c: [110, 86, 66] }); }); });
  for (var kq = 0; kq < 14; kq++) kyAq.push({ t: 'box', q: [958, -196 + kq * 10, 962, -193.6 + kq * 10], y1: 8.2, o: { c: [176, 120, 96], st: 'brick', noMap: true }, keep: false });
  var kyoto = {
    id: 'kyoto', name: '京都', en: 'KYOTO', country: '日本', lat: 35.01, lng: 135.77, tz: 9, poles: true, flora: [null, 'sakura', 'momiji', 'ginkgo'],
    neon: [{ axis: 'z', at: 300, from: -420, to: 0 }, { axis: 'x', at: -140, from: 20, to: 440 }],
    arcades: [{ a: [-412, 160], b: [-148, 160], w: 9.4 }, { a: [-280, 30], b: [-280, 290], w: 9.4 }],
    admin: [['中京區', '二條城、錦市場、先斗町', 110, ['二條城', '錦市場']], ['上京區', '御所、西陣', 80, ['京都御所']], ['東山區', '清水寺、祇園、八坂神社、知恩院', 150, ['清水寺', '花見小路', '八坂神社', '八坂塔']], ['左京區', '銀閣寺、平安神宮、南禪寺、大文字山', 130, ['銀閣寺', '平安神宮', '南禪寺', '大文字山']],
      ['北區', '金閣寺', 70, ['金閣寺']], ['右京區', '嵐山', 90, ['嵐山']], ['下京區', '京都站、京都塔', 80, ['京都站', '京都塔']], ['南區', '東寺', 60, ['東寺']], ['伏見區', '伏見稻荷', 90, ['伏見稻荷']], ['山科區', '', 30, []], ['西京區', '', 30, []]],
    note: '這一版是壓縮還原：鴨川從北到南穿過中間，西邊是御所、二條城，再往西是金閣寺和嵐山；東邊沿著東山一路是銀閣寺、平安神宮、南禪寺、知恩院、八坂神社、清水寺、伏見稻荷；南邊是京都站和東寺。市區沒有高樓。貴船、鞍馬、宇治都在城外，沒有建。價錢是虛擬貨幣，不是日圓。',
    meet: '黃昏在四條大橋的鴨川邊會合', currency: '¥', seed: 20261221, hScale: 0.7, outerLow: true, outerHills: [[0, -1800, 1700, 540, 150, 520], [1960, -150, 560, 1650, 170, 620], [-1960, -150, 560, 1650, 160, 620]], fallbackDistrict: 'machi',
    bounds: { x0: -1260, x1: 1260, z0: -1100, z1: 1100 }, outer: 2300,
    warp: { rot: 0.0, a1: 5, l1: 1300, p1: 0.4, a2: 3, l2: 520, m2: 900, p2: 0.2, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 22, st: 13, lane: 6.5, ped: 11 },
    water: [], riverPath: [[70, -1700], [70, 0], [70, 1700]],
    regions: [{ id: 'city',
      xs: [L(-1260, 'st'), L(-1120, 'lane'), L(-980, 'st', '西大路通'), L(-840, 'lane'), L(-700, 'ave', '堀川通'), L(-560, 'lane'), L(-420, 'st', '烏丸通'), L(-280, 'lane', '寺町通'), L(-140, 'st', '河原町通'), L(0, 'lane', '先斗町'), L(140, 'st', '川端通'), L(280, 'lane', '花見小路'), L(420, 'st', '東大路通'), L(560, 'lane'), L(700, 'st', '白川通'), L(840, 'lane'), L(980, 'lane'), L(1120, 'lane'), L(1260, 'st')],
      zs: [L(-1100, 'st'), L(-960, 'lane'), L(-820, 'st', '北大路通'), L(-680, 'lane'), L(-540, 'st', '今出川通'), L(-400, 'lane'), L(-260, 'ave', '丸太町通'), L(-120, 'lane'), L(20, 'st', '御池通'), L(160, 'lane', '錦小路'), L(300, 'ave', '四條通'), L(440, 'lane'), L(580, 'st', '五條通'), L(720, 'lane'), L(860, 'ave', '七條通'), L(1000, 'st', '八條通'), L(1100, 'st')] }],
    over: [{ axis: 'z', at: 160, from: -420, to: -140, cls: 'ped', name: '錦市場' }, { axis: 'x', at: -280, from: 20, to: 300, cls: 'ped', name: '寺町通' }, { axis: 'x', at: 280, from: 300, to: 580, cls: 'ped', name: '花見小路' }],
    commercial: [{ axis: 'z', at: 300, from: -700, to: 0 }, { axis: 'z', at: 300, from: 140, to: 420 }, { axis: 'x', at: -140, from: -260, to: 580 }, { axis: 'x', at: -420, from: 20, to: 860 }, { axis: 'z', at: 160, from: -420, to: -140 }, { axis: 'x', at: -280, from: 20, to: 300 }, { axis: 'x', at: 280, from: 300, to: 580 },
      { axis: 'x', at: 0, from: 20, to: 300 }, { axis: 'z', at: 860, from: -700, to: 0 }, { axis: 'z', at: -540, from: -700, to: 0 }, { axis: 'x', at: 420, from: 20, to: 580 }, { axis: 'z', at: 20, from: -420, to: 0 }],
    leafy: [{ axis: 'z', at: 20, from: -700, to: 0 }, { axis: 'x', at: -700, from: -540, to: 860 }, { axis: 'z', at: -260, from: -700, to: 0 }],
    links: [],
    plan: { views: ['fushimi', 'kiyomizu', 'kinkaku', 'arashi', 'kamogawa'], rainViews: ['cafe_kissa', 'tea'], firstView: 'kiyomizu', night: ['hanami', 'kamogawa', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'kyototower' },
    climate: { temp: { winter: [1, 9], spring: [9, 20], summer: [24, 34], autumn: [12, 22] }, wx: WX_JP },
    home: { look: [100, 0, 0], pos: [-500, 1700, 2400], fov: 30 },
    metro: [{ id: 'K', name: '烏丸線', color: '#7FB894', stops: ['m_kitaoji', 'm_imadegawa', 'm_oike', 'm_shijo', 'm_kyoto'] }, { id: 'T', name: '東西線', color: '#E08A6A', stops: ['m_nijojo', 'm_oike', 'm_sanjo', 'm_higashiyama', 'm_keage'] }, { id: 'KH', name: '京阪線', color: '#6F9FD0', stops: ['m_demachi', 'm_sanjo', 'm_gion', 'm_kiyomizu5', 'm_fushimi'] }],
    zones: kyotoRiv.concat([
      { id: 'kinkaku', type: 'scene', rect: [-1260, -1100, -980, -820], scene: {
        items: [{ t: 'hill', e: [-1120, -1052, 140, 50, 34], trees: 280, kinds: ['cedar', 'pine', 'momiji'] }, { t: 'lake', e: [-1110, -930, 60, 44, 0], kinds: ['pine', 'momiji'], gap: 0.22 }, { t: 'isle', at: [-1096, -922], r: 8, trees: 3, kind: 'pine' }, { t: 'isle', at: [-1140, -940], r: 4, trees: 1, kind: 'pine' }, { t: 'rock', at: [-1070, -950], r: 1.6, h: 1.6, n: 2 },
          { t: 'pagoda', at: [-1110, -984], r: 5.2, n: 3, o: { seg: 4, c: [226, 186, 74], rc: [96, 86, 72], fh: 3.6, taper: 0.1, eave: 2.3, sc: [236, 196, 84], st: 'plain' } }, { t: 'lmglow', at: [-1110, -984], r: 7, y: 5, n: 6, size: 5, c: [255, 210, 120] },
          { t: 'hall', q: [-1000, -900, -992, -876], o: { h: 4, gab: true, c: [124, 100, 80], rc: [86, 90, 96], noPlq: true } }],
        paths: [[-1036, -850, -1036, -900], [-1036, -900, -1036, -942], [-1036, -942, -1050, -994], [-1050, -994, -1110, -1000]], pw: 2.6, hub: [-1036, -900], pos: [-1110, -960], top: 16, spots: [[-1036, -900], [-1110, -1000], [-1050, -994]], gates: [['S', -1036, -1036, -850]], trees: { n: 100, kinds: ['pine', 'momiji', null, 'pine'] } } },
      { id: 'arashi', type: 'scene', rect: [-1260, -260, -980, 300], scene: {
        items: [{ t: 'water', q: [-1246, 60, -994, 130], ax: 'x', rim: false, wc: [112, 150, 150] }, { t: 'bridge', at: [-1100, 95], len: 84, w: 7, ax: 'z', arc: 0.5 }, { t: 'boat', at: [-1180, 100], ax: 'x', c: [86, 72, 60] }, { t: 'boat', at: [-1040, 84], ax: 'x', c: [86, 72, 60] },
          { t: 'hill', e: [-1120, 216, 130, 64, 40], trees: 440, kinds: ['sakura', 'momiji', 'cedar', null] },
          { t: 'hill', e: [-1164, -170, 80, 66, 3], trees: 300, kinds: ['bamboo'], up: [[-1100, -104], [-1130, -124], [-1160, -170], [-1164, -226]], upw: 2.6 },
          { t: 'hall', q: [-1236, -82, -1190, -52], o: { h: 6, gab: true, c: [236, 230, 216], rc: [86, 90, 96], bay: 5 } }, { t: 'lake', e: [-1212, -22, 18, 12, 0], kinds: ['momiji', 'pine'], gap: 0.3 },
          { t: 'houses', q: [-1090, -96, -1056, 8], typ: 'machiya', d: 'higashi', sides: { W: true } }, { t: 'houses', q: [-1146, -36, -1110, 44], typ: 'machiya', d: 'higashi', sides: { E: true } },
          { t: 'row', a: [-1240, 52], b: [-1116, 52], kind: 'sakura', gap: 12 }, { t: 'row', a: [-1084, 52], b: [-1000, 52], kind: 'sakura', gap: 12 }, { t: 'row', a: [-1104, -90], b: [-1104, 30], lantern: 1, gap: 24 }],
        paths: [[-1004, 20, -1100, 20], [-1100, 20, -1100, 46], [-1100, 46, -1100, 144], [-1100, 144, -1180, 146], [-1100, 20, -1100, -60], [-1100, -60, -1100, -104], [-1100, -60, -1172, -66]],
        pw: 2.8, hub: [-1100, 20], pos: [-1100, 95], top: 10, spots: [[-1100, 46], [-1180, 146], [-1164, -226], [-1172, -66], [-1100, 144]], gates: [['E', 20, -1004, 20]], trees: { n: 110, kinds: ['sakura', 'momiji', 'pine', null] } } },
      { id: 'nijo', type: 'scene', rect: [-700, -260, -420, 20], scene: {
        items: [{ t: 'water', q: [-676, -236, -438, -222], ax: 'x', rim: false }, { t: 'water', q: [-676, -12, -438, 2], ax: 'x', rim: false }, { t: 'water', q: [-676, -222, -662, -12], rim: false }, { t: 'water', q: [-452, -222, -438, -12], rim: false },
          { t: 'box', q: [-662, -222, -452, -218], y1: 5, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [-662, -16, -452, -12], y1: 5, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [-662, -218, -658, -16], y1: 5, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [-456, -218, -452, -130], y1: 5, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [-456, -110, -452, -16], y1: 5, o: { c: [150, 146, 138], st: 'stone' } },
          { t: 'bridge', at: [-445, -120], len: 18, w: 6, ax: 'x', arc: 0.3 }, { t: 'hall', q: [-464, -129, -452, -111], o: { h: 6, gab: true, c: [236, 232, 222], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 6 } }, { t: 'tenshu', at: [-474, -34], s: 9, n: 2, base: 5 }, { t: 'tenshu', at: [-640, -200], s: 9, n: 2, base: 5 },
          { t: 'hall', q: [-526, -128, -516, -112], o: { h: 5, gab: true, c: [150, 120, 90], rc: [110, 84, 64], open: true, noMap: true, noPlq: true, bay: 5 } },
          { t: 'hall', q: [-600, -152, -542, -112], o: { h: 7.4, gab: true, c: [150, 122, 94], rc: [86, 90, 96], base: [0.9, 0.5], bay: 4.6 } }, { t: 'hall', q: [-640, -112, -586, -82], o: { h: 6.6, gab: true, c: [150, 122, 94], rc: [86, 90, 96], base: [0.9, 0.5], bay: 4.6, noPlq: true } },
          { t: 'lake', e: [-600, -44, 26, 15, 0], kinds: ['pine', 'momiji'], gap: 0.3 }, { t: 'rock', at: [-596, -46], r: 1.6, h: 1.8, n: 2 }],
        paths: [[-432, -120, -470, -120], [-470, -120, -506, -120], [-506, -120, -534, -124], [-506, -120, -506, -62], [-506, -62, -556, -18]], pw: 2.8, hub: [-506, -120], pos: [-570, -130], top: 12, spots: [[-534, -124], [-556, -18], [-506, -62], [-470, -120]], gates: [['E', -120, -432, -120]], trees: { n: 170, kinds: ['pine', 'sakura', null, 'pine'] } } },
      { id: 'gosho', type: 'scene', rect: [-420, -540, -140, -260], scene: {
        items: [{ t: 'strip', pts: [[-404, -300], [-156, -300]], w: 12, c: [222, 216, 202] }, { t: 'strip', pts: [[-280, -276], [-280, -330]], w: 12, c: [222, 216, 202] }, { t: 'strip', pts: [[-380, -300], [-380, -510]], w: 9, c: [222, 216, 202] },
          { t: 'wall', q: [-340, -340, -292, -340], h: 3.4, c: [226, 214, 190], cap: [86, 90, 96] }, { t: 'wall', q: [-268, -340, -220, -340], h: 3.4, c: [226, 214, 190], cap: [86, 90, 96] }, { t: 'wall', q: [-340, -500, -340, -340], h: 3.4, c: [226, 214, 190], cap: [86, 90, 96] }, { t: 'wall', q: [-220, -500, -220, -340], h: 3.4, c: [226, 214, 190], cap: [86, 90, 96] }, { t: 'wall', q: [-340, -500, -220, -500], h: 3.4, c: [226, 214, 190], cap: [86, 90, 96] },
          { t: 'hall', q: [-292, -346, -268, -334], o: { h: 5.4, gab: true, c: [150, 118, 88], rc: [110, 84, 64], noPlq: true, noMap: true } },
          { t: 'box', q: [-336, -496, -224, -348], y0: 0.15, y1: 0.18, o: { c: [232, 228, 216], cr: [232, 228, 216], noMap: true }, keep: false },
          { t: 'hall', q: [-314, -446, -246, -414], o: { h: 9, c: [236, 232, 222], rc: [110, 84, 64], base: [1.6, 0.8], bay: 5.2, porch: 's', pd: 3, noPlq: true } }, { t: 'hall', q: [-330, -486, -290, -462], o: { h: 6, c: [236, 232, 222], rc: [110, 84, 64], noPlq: true, bay: 5 } }, { t: 'hall', q: [-270, -486, -234, -462], o: { h: 5.6, gab: true, c: [236, 232, 222], rc: [110, 84, 64], noPlq: true, bay: 5 } },
          { t: 'tree', at: [-304, -400], kind: 'sakura', h: 6, r: 2.6 }, { t: 'tree', at: [-256, -400], kind: 'pine', h: 6, r: 2.4 }],
        paths: [[-280, -276, -280, -300], [-280, -300, -280, -324], [-404, -300, -380, -300], [-380, -300, -280, -300], [-280, -300, -156, -300], [-380, -300, -380, -506]], pw: 0, hub: [-280, -300], pos: [-280, -420], top: 12, spots: [[-280, -324], [-380, -506], [-380, -300], [-156, -300]], gates: [['S', -280, -280, -276], ['W', -300, -404, -300], ['E', -300, -156, -300]],
        trees: { n: 380, kinds: ['pine', 'pine', null, 'sakura', 'momiji', 'ginkgo'] } } },
      { id: 'heian', type: 'scene', rect: [420, -540, 700, -260], scene: { ground: 'walk',
        items: [{ t: 'torii', at: [560, -292], s: 2.6 }, { t: 'hall', q: [540, -338, 580, -322], o: { h: 8, dbl: true, c: [206, 76, 58], rc: [72, 128, 116], open: true, noMap: true, bay: 6.6 } },
          { t: 'box', q: [470, -470, 650, -344], y0: 0.15, y1: 0.18, o: { c: [234, 230, 218], cr: [234, 230, 218], noMap: true }, keep: false },
          { t: 'hall', q: [516, -506, 604, -476], o: { h: 9, c: [206, 76, 58], rc: [72, 128, 116], base: [1.6, 0.8], bay: 5.5, porch: 's', pd: 3 } }, { t: 'pagoda', at: [492, -470], r: 3.4, n: 2, o: { seg: 4, c: [206, 76, 58], rc: [72, 128, 116], fh: 4, eave: 2, taper: 0.08 } }, { t: 'pagoda', at: [628, -470], r: 3.4, n: 2, o: { seg: 4, c: [206, 76, 58], rc: [72, 128, 116], fh: 4, eave: 2, taper: 0.08 } },
          { t: 'wall', q: [470, -330, 536, -330], h: 3.2, c: [206, 76, 58], cap: [72, 128, 116] }, { t: 'wall', q: [584, -330, 650, -330], h: 3.2, c: [206, 76, 58], cap: [72, 128, 116] }, { t: 'wall', q: [470, -470, 470, -330], h: 3.2, c: [206, 76, 58], cap: [72, 128, 116] },
          { t: 'row', a: [520, -276], b: [520, -316], kind: 'pine', gap: 10 }, { t: 'row', a: [600, -276], b: [600, -316], kind: 'pine', gap: 10 }, { t: 'row', a: [546, -360], b: [546, -450], lantern: 1, gap: 30 }, { t: 'row', a: [574, -360], b: [574, -450], lantern: 1, gap: 30 },
          { t: 'tree', at: [500, -380], kind: 'sakura', h: 7, r: 3.2 }, { t: 'tree', at: [620, -380], kind: 'sakura', h: 7, r: 3.2 }, { t: 'tree', at: [500, -420], kind: 'momiji', h: 6, r: 2.6 }, { t: 'tree', at: [620, -420], kind: 'sakura', h: 7, r: 3.2 }],
        paths: [[560, -276, 560, -316], [560, -316, 560, -344], [560, -344, 560, -400], [560, -400, 560, -466], [560, -400, 610, -400], [560, -400, 510, -400]], pw: 0, hub: [560, -400], pos: [560, -490], top: 14, spots: [[560, -466], [610, -400], [510, -400], [560, -316]], gates: [['S', 560, 560, -276]] } },
      { id: 'ginkaku', type: 'scene', rect: [700, -1100, 1260, -820], scene: {
        items: [{ t: 'hill', e: [1080, -960, 170, 130, 44], trees: 540, kinds: ['cedar', null, 'momiji', 'pine'] },
          { t: 'water', q: [730, -1080, 737, -906], rim: true }, { t: 'water', q: [730, -894, 737, -842], rim: true }, { t: 'row', a: [725, -1078], b: [725, -846], kind: 'sakura', gap: 9, h: 6, r: 2.6 }, { t: 'row', a: [743, -1078], b: [743, -910], kind: 'sakura', gap: 9, h: 6, r: 2.6 },
          { t: 'lake', e: [800, -942, 24, 17, 0], kinds: ['pine', 'momiji'], gap: 0.3 }, { t: 'pagoda', at: [842, -942], r: 4.2, n: 2, o: { seg: 4, c: [104, 90, 76], rc: [88, 88, 90], fh: 3.4, taper: 0.1, eave: 2.2, lit: false } },
          { t: 'disc', at: [796, -884], r: 16, rz: 8, c: [228, 224, 212] }, { t: 'lathe', at: [822, -896], prof: [[3.2, 0.15], [1.6, 1.8], [0.05, 1.8]], seg: 16, o: { c: [228, 224, 212] } },
          { t: 'hall', q: [860, -900, 890, -880], o: { h: 5, gab: true, c: [236, 230, 216], rc: [88, 88, 90], noPlq: true } }],
        paths: [[716, -846, 716, -900], [716, -900, 716, -1076], [716, -900, 760, -900], [760, -900, 800, -912], [800, -912, 842, -918]], pw: 2.4, hub: [716, -900], pos: [842, -942], top: 12, spots: [[842, -918], [716, -1076], [800, -912], [716, -900]], gates: [['S', 716, 716, -846]], trees: { n: 70, kinds: ['momiji', 'pine', null] } } },
      { id: 'daimonji', type: 'scene', rect: [980, -820, 1260, -260], scene: {
        items: [{ t: 'hill', e: KDM, top: 7, trees: 900, kinds: ['cedar', null, 'cedar', 'momiji', 'pine'], up: [[1000, -540], [1046, -552], [1088, -534], [1120, -540]], upw: 2.4, stairs: 1 }]
          .concat(slopeLine(KDM, [1066, -604], [1066, -476], 6, 3.4, [220, 206, 168]), slopeLine(KDM, [1084, -542], [1036, -596], 5, 3.4, [220, 206, 168]), slopeLine(KDM, [1070, -538], [1036, -484], 5, 3.4, [220, 206, 168])),
        paths: [[996, -540, 1000, -540]], pw: 0, hub: [1000, -540], pos: [1120, -540], top: 70, spots: [[1120, -540], [1000, -540]], gates: [['W', -540, 996, -540]] } },
      { id: 'nanzen', type: 'scene', rect: [700, -260, 1260, 20], scene: {
        items: [{ t: 'hill', e: [1100, -120, 150, 120, 46], trees: 500, kinds: ['momiji', 'cedar', null, 'momiji'] },
          { t: 'hall', q: [800, -142, 820, -98], o: { h: 12, dbl: true, c: [110, 90, 72], rc: [86, 90, 96], open: true, noMap: true, bay: 7.3 } }, { t: 'hall', q: [880, -138, 922, -104], o: { h: 9, dbl: true, c: [110, 90, 72], rc: [86, 90, 96], base: [1.2, 0.6], bay: 5.2 } },
          { t: 'box', q: [957, -198, 963, -58], y0: 8.2, y1: 10, o: { c: [176, 120, 96], cr: [150, 104, 84], st: 'brick', noMap: true }, keep: false }].concat(kyAq, [
          { t: 'row', a: [740, -106], b: [790, -106], kind: 'momiji', gap: 10 }, { t: 'row', a: [740, -134], b: [790, -134], kind: 'momiji', gap: 10 }, { t: 'row', a: [836, -148], b: [870, -148], kind: 'pine', gap: 11 }]),
        paths: [[716, -120, 796, -120], [796, -120, 824, -120], [824, -120, 870, -120], [870, -120, 870, -90], [870, -90, 940, -90], [940, -90, 940, -120], [940, -120, 976, -120]], pw: 2.8, hub: [824, -120], pos: [900, -120], top: 16, spots: [[870, -120], [976, -120], [824, -120], [940, -90]], gates: [['W', -120, 716, -120]], trees: { n: 90, kinds: ['momiji', 'pine', null, 'momiji'] } } },
      { id: 'yasaka', type: 'scene', rect: [420, 20, 700, 300], scene: {
        items: [{ t: 'hall', q: [446, 258, 458, 282], o: { h: 8, dbl: true, c: [206, 76, 58], rc: [110, 84, 64], open: true, noMap: true, bay: 7.6 } },
          { t: 'hall', q: [508, 240, 532, 260], o: { h: 6, c: [150, 118, 88], rc: [110, 84, 64], open: true, noMap: true, noPlq: true, bay: 6 } }, { t: 'lmglow', at: [520, 250], r: 11, y: 3.4, n: 16, size: 3, c: [255, 226, 180] }, { t: 'lmglow', at: [520, 250], r: 9, y: 4.4, n: 12, size: 3, c: [255, 226, 180] },
          { t: 'hall', q: [560, 232, 602, 262], o: { h: 8, dbl: true, c: [206, 76, 58], rc: [110, 84, 64], base: [1.2, 0.6], bay: 5.2 } },
          { t: 'lake', e: [560, 140, 30, 18, 0.2], kinds: ['sakura', 'momiji', 'willow'], gap: 0.25 }, { t: 'bridge', at: [560, 140], len: 40, w: 3.2, ax: 'z', arc: 1.4 },
          { t: 'tree', at: [612, 176], kind: 'sakura', h: 11, r: 6.2 }, { t: 'row', a: [470, 286], b: [640, 286], lantern: 1, gap: 24 }, { t: 'row', a: [536, 196], b: [600, 196], lantern: 1, gap: 16 },
          { t: 'houses', q: [436, 40, 500, 96], typ: 'machiya', d: 'higashi', sides: { W: true, S: true } }],
        paths: [[436, 270, 500, 270], [500, 270, 546, 270], [546, 270, 546, 200], [546, 200, 584, 190], [584, 190, 640, 186], [640, 186, 640, 60]], pw: 2.8, hub: [500, 270], pos: [580, 246], top: 12, spots: [[546, 270], [584, 190], [640, 60], [640, 186]], gates: [['W', 270, 436, 270]], trees: { n: 130, kinds: ['sakura', 'sakura', null, 'momiji', 'pine'] } } },
      { id: 'chionin', type: 'scene', rect: [700, 20, 1260, 300], scene: {
        items: [{ t: 'hill', e: [1090, 160, 160, 120, 50], trees: 560, kinds: ['cedar', null, 'momiji', 'sakura'] },
          { t: 'hall', q: [740, 140, 760, 180], o: { h: 13, dbl: true, c: [110, 90, 72], rc: [86, 90, 96], open: true, noMap: true, bay: 6.6 } }, { t: 'hall', q: [824, 132, 886, 188], o: { h: 11, dbl: true, c: [110, 90, 72], rc: [86, 90, 96], base: [1.6, 0.8], bay: 5.6, porch: 'w', pd: 3 } },
          { t: 'hall', q: [840, 220, 870, 244], o: { h: 6, c: [110, 90, 72], rc: [86, 90, 96], noPlq: true } }, { t: 'pagoda', at: [860, 80], r: 3, n: 2, o: { seg: 4, c: [110, 90, 72], rc: [86, 90, 96], fh: 3.6, eave: 2, lit: false } },
          { t: 'row', a: [770, 148], b: [812, 148], lantern: 1, gap: 14 }, { t: 'row', a: [770, 172], b: [812, 172], lantern: 1, gap: 14 }],
        paths: [[716, 160, 736, 160], [736, 160, 764, 160], [764, 160, 810, 160]], pw: 3, hub: [764, 160], pos: [850, 160], top: 18, spots: [[810, 160], [764, 160], [736, 160]], gates: [['W', 160, 716, 160]], trees: { n: 90, kinds: ['sakura', 'momiji', 'pine', null] } } },
      { id: 'kiyomizu', type: 'scene', rect: [700, 300, 1260, 580], scene: {
        items: [{ t: 'hill', e: KYM, top: 26, trees: 480, kinds: ['momiji', 'sakura', 'cedar', null], up: [[890, 440], [930, 444], [980, 448], [1030, 448], [1056, 448]], upw: 3.2, stairs: 1 },
          { t: 'lathe', at: [1080, 450], prof: [[28, KYY - 17], [26.3, KYY - 0.3]], seg: 26, o: { c: [150, 146, 138], st: 'stone' }, keep: false },
          { t: 'hall', q: [1064, 434, 1100, 458], y: KYY, o: { h: 9, c: [124, 98, 76], rc: [110, 84, 64], bay: 5.2, noPlq: true } },
          { t: 'box', q: [1062, 458, 1098, 486], y0: KYY - 0.5, y1: KYY, o: { c: [150, 116, 84], cr: [176, 140, 100], noMap: true } }, { t: 'beam', a: [1062, KYY + 1.1, 486], b: [1098, KYY + 1.1, 486], w: 0.22, c: [110, 86, 66] }, { t: 'beam', a: [1062, KYY + 1.1, 460], b: [1062, KYY + 1.1, 486], w: 0.22, c: [110, 86, 66] }, { t: 'beam', a: [1098, KYY + 1.1, 460], b: [1098, KYY + 1.1, 486], w: 0.22, c: [110, 86, 66] }]
          .concat(kyStage, [
          { t: 'hall', q: [872, 430, 886, 450], o: { h: 8, dbl: true, c: [206, 76, 58], rc: [110, 84, 64], open: true, noMap: true, bay: 6.6 } }, { t: 'pagoda', at: [906, 410], r: 3.4, n: 3, o: { seg: 4, c: [206, 76, 58], rc: [110, 84, 64], fh: 4.4, taper: 0.08, eave: 2.1 } },
          { t: 'strip', pts: [[716, 440], [868, 440]], w: 7, c: [186, 180, 170] }, { t: 'houses', q: [716, 396, 860, 432], typ: 'machiya', d: 'higashi', sides: { S: true } }, { t: 'houses', q: [716, 448, 860, 484], typ: 'machiya', d: 'higashi', sides: { N: true } },
          { t: 'strip', pts: [[716, 340], [758, 340]], w: 6, c: [186, 180, 170] }, { t: 'houses', q: [714, 318, 754, 334], typ: 'machiya', d: 'higashi', sides: { S: true } }, { t: 'houses', q: [714, 346, 754, 384], typ: 'machiya', d: 'higashi', sides: { N: true } },
          { t: 'pagoda', at: [776, 340], r: 3.8, n: 5, o: { seg: 4, c: [104, 86, 70], rc: [84, 88, 94], fh: 4.8, taper: 0.07, eave: 2.1, lit: false } }, { t: 'row', a: [730, 437], b: [856, 437], lantern: 1, gap: 26 }]),
        paths: [[716, 440, 800, 440], [800, 440, 868, 440], [868, 440, 890, 440], [1056, 448, 1060, 465], [1060, 465, 1074, 470], [716, 340, 760, 340]], pw: 0, hub: [800, 440], pos: [1080, 462], top: KYY + 12, spots: [[1074, 470], [868, 440], [760, 340], [1056, 448]], gates: [['W', 440, 716, 440], ['W', 340, 716, 340]], trees: { n: 60, kinds: ['momiji', 'sakura', 'pine'] } } },
      { id: 'fushimi', type: 'scene', rect: [700, 580, 1260, 1100], scene: {
        items: [{ t: 'hill', e: [1060, 840, 190, 250, 62], top: 7, trees: 900, kinds: ['cedar', null, 'cedar', 'momiji'], up: [[850, 840], [900, 836], [960, 816], [1010, 800], [1046, 826], [1060, 840]], upw: 2.6, stairs: 1 },
          { t: 'torii', at: [738, 840], ax: 'x', s: 2.2 }, { t: 'hall', q: [770, 826, 786, 854], o: { h: 8.4, dbl: true, c: [206, 76, 58], rc: [110, 84, 64], open: true, noMap: true, bay: 7 } }, { t: 'hall', q: [810, 822, 842, 858], o: { h: 8, c: [206, 76, 58], rc: [110, 84, 64], base: [1.2, 0.6], bay: 5.2, porch: 'w', pd: 2.6 } },
          { t: 'lathe', at: [764, 832], prof: [[0.7, 0.15], [0.7, 1.2], [0.25, 1.3], [0.4, 2.0], [0.15, 2.4], [0.05, 2.6]], seg: 6, o: { c: [200, 198, 190] }, keep: false }, { t: 'lathe', at: [764, 848], prof: [[0.7, 0.15], [0.7, 1.2], [0.25, 1.3], [0.4, 2.0], [0.15, 2.4], [0.05, 2.6]], seg: 6, o: { c: [200, 198, 190] }, keep: false },
          { t: 'toriirow', a: [856, 840], b: [898, 836] }, { t: 'toriirow', a: [902, 835], b: [958, 817] }, { t: 'toriirow', a: [962, 815], b: [1008, 801] }, { t: 'toriirow', a: [1013, 803], b: [1044, 825], gap: 3 },
          { t: 'hall', q: [730, 620, 772, 650], o: { h: 11, dbl: true, c: [110, 90, 72], rc: [86, 90, 96], base: [1, 0.5], bay: 5.6 } }, { t: 'row', a: [716, 664], b: [800, 664], kind: 'momiji', gap: 8, h: 6.5, r: 2.8 }, { t: 'row', a: [790, 610], b: [790, 656], kind: 'momiji', gap: 8, h: 6.5, r: 2.8 },
          { t: 'row', a: [716, 834], b: [766, 834], lantern: 1, gap: 12 }, { t: 'row', a: [716, 846], b: [766, 846], lantern: 1, gap: 12 }, { t: 'houses', q: [716, 870, 800, 906], typ: 'machiya', d: 'higashi', sides: { N: true } }],
        paths: [[716, 840, 762, 840], [762, 840, 800, 840], [800, 840, 800, 812], [800, 812, 850, 812], [850, 812, 850, 840], [716, 672, 760, 672], [760, 672, 782, 664]], pw: 0, hub: [800, 840], pos: [900, 836], top: 24, spots: [[800, 840], [850, 840], [1060, 840], [760, 672], [960, 816]], gates: [['W', 840, 716, 840], ['W', 672, 716, 672]], trees: { n: 70, kinds: ['momiji', 'cedar', null] } } },
      { id: 'toji', type: 'scene', rect: [-700, 860, -420, 1100], scene: {
        items: [{ t: 'pagoda', at: [-476, 1046], r: 5.2, n: 5, o: { seg: 4, c: [98, 82, 68], rc: [80, 84, 90], fh: 7.2, taper: 0.06, eave: 2.4 } }, { t: 'lake', e: [-476, 984, 22, 17, 0], kinds: ['sakura', 'willow'], gap: 0.3 },
          { t: 'hall', q: [-594, 962, -534, 998], o: { h: 10, dbl: true, c: [110, 90, 72], rc: [86, 90, 96], base: [1.2, 0.6], bay: 5.4 } }, { t: 'hall', q: [-594, 906, -534, 934], o: { h: 8, c: [206, 76, 58], rc: [86, 90, 96], base: [1, 0.5], bay: 5.4, noPlq: true } }, { t: 'hall', q: [-580, 1040, -548, 1062], o: { h: 7, c: [110, 90, 72], rc: [86, 90, 96], noPlq: true } },
          { t: 'tree', at: [-512, 1040], kind: 'sakura', h: 10, r: 5.4 }, { t: 'row', a: [-520, 900], b: [-520, 1000], lantern: 1, gap: 26 }],
        paths: [[-512, 894, -512, 950], [-512, 950, -512, 1014], [-512, 1014, -492, 1018]], pw: 2.8, hub: [-512, 950], pos: [-476, 1040], top: 50, spots: [[-492, 1018], [-512, 950], [-512, 1014]], gates: [['N', -512, -512, 894]], trees: { n: 100, kinds: ['sakura', 'pine', null, 'momiji'] } } },
      { id: 'kyotoeki', type: 'scene', rect: [-420, 860, -140, 1000], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-402, 922, -300, 984], y1: 44, o: { st: 'curtain', cl: 'office', c: [128, 138, 152], seed: 3 } }, { t: 'box', q: [-270, 922, -168, 984], y1: 44, o: { st: 'curtain', cl: 'office', c: [128, 138, 152], seed: 5 } }, { t: 'box', q: [-300, 932, -270, 984], y1: 31, o: { st: 'curtain', cl: 'flood', c: [176, 190, 204], seed: 7, noMap: true }, keep: false },
          { t: 'beam', a: [-300, 44, 926], b: [-270, 44, 926], w: 1.2, c: [200, 206, 212] }, { t: 'beam', a: [-300, 44, 980], b: [-270, 44, 980], w: 1.2, c: [200, 206, 212] }, { t: 'rail', a: [-404, 992], b: [-164, 992], y: 6, cars: 6, c: [236, 236, 232], pos: 0.4 },
          { t: 'row', a: [-396, 902], b: [-174, 902], kind: 'ginkgo', gap: 22, h: 7, r: 2.2 }, { t: 'row', a: [-390, 912], b: [-180, 912], lamp: 1, gap: 42 }],
        paths: [[-285, 894, -285, 910], [-285, 910, -360, 910], [-285, 910, -210, 910]], pw: 0, hub: [-285, 910], pos: [-285, 950], top: 46, spots: [[-285, 910], [-360, 910], [-210, 910]], gates: [['N', -285, -285, 894]] } },
      { id: 'kyototower', type: 'scene', rect: [-280, 720, -140, 860], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-252, 762, -178, 824], y1: 30, o: { st: 'office', cl: 'shop', c: [232, 228, 220], seed: 4 } },
          { t: 'lathe', at: [-215, 793], prof: [[4.8, 30], [3.5, 60], [2.9, 92], [3.3, 97], [6.9, 101], [7.7, 104], [7.7, 110], [5.2, 114], [2.2, 117], [1.0, 121], [0.4, 131]], seg: 14, o: { c: [242, 242, 238], cl: 'flood' }, keep: false },
          { t: 'lathe', at: [-215, 793], prof: [[7.85, 103.4], [7.85, 105.4]], seg: 14, o: { c: [230, 98, 58] }, keep: false }, { t: 'lmglow', at: [-215, 793], r: 8.2, y: 107, n: 10, size: 6, c: [255, 220, 170] }, { t: 'glow', at: [-215, 793], y: 132, size: -7, c: [255, 90, 80], cl: 5 }, { t: 'glow', at: [-215, 793], y: 70, size: 12, c: [255, 240, 220] }],
        paths: [[-215, 844, -215, 836], [-215, 836, -262, 836]], pw: 0, hub: [-215, 836], pos: [-215, 793], top: 131, spots: [[-215, 836], [-262, 836]], gates: [['S', -215, -215, 844]] } }
    ]),
    districts: {
      machi: { name: '中京的町家', typo: [['machiya', 0.6], ['mid', 0.25], ['jphouse', 0.15]], floors: [2, 5], tower: [8, 10] },
      kawaramachi: { name: '四條河原町', typo: [['zakkyo', 0.55], ['perim', 0.3], ['machiya', 0.15]], floors: [4, 8], tower: [9, 11] },
      gion: { name: '祇園', typo: [['machiya', 1]], floors: [2, 2], tower: [8, 9] },
      eki: { name: '京都站前', typo: [['mid', 0.55], ['zakkyo', 0.45]], floors: [6, 10], tower: [10, 12] },
      rakuhoku: { name: '洛北', typo: [['jphouse', 0.7], ['machiya', 0.3]], floors: [2, 3], tower: [8, 9] },
      nishijin: { name: '西陣', typo: [['machiya', 0.65], ['jphouse', 0.35]], floors: [2, 3], tower: [8, 9] },
      higashi: { name: '東山', typo: [['machiya', 0.55], ['jphouse', 0.45]], floors: [2, 3], tower: [8, 9] },
      minami: { name: '洛南', typo: [['jphouse', 0.5], ['mid', 0.3], ['slabs', 0.2]], floors: [2, 6], tower: [9, 11] }
    },
    district: function (x, z) {
      if (z >= 860) return 'minami';
      if (z >= 580 && x < 140) return 'eki';
      if (x >= 420) return 'higashi';
      if (x >= 140) return z >= 160 && z < 720 ? 'gion' : 'higashi';
      if (z < -540) return 'rakuhoku';
      if (x < -700) return 'nishijin';
      if (x >= -420 && z >= 20) return 'kawaramachi';
      return 'machi';
    },
    pois: []
  };
  kyoto.pois = jpPois(kyoto, {
    inn: { n: '祇園・町家旅館', short: '町家旅館', near: [280, 510], desc: '木格子門的老町家，玄關要脫鞋，中庭有一小塊青苔。' },
    teishoku: { n: '錦・京都家常菜', near: [-420, 230], desc: '一碗白飯配幾碟家常小菜和白味噌湯。' }, sushi: { n: '京壽司老舖', near: [-140, 230], desc: '鯖魚棒壽司和箱壽司，用竹葉包起來。' }, izakaya: { n: '先斗町・小料理屋', near: [0, 160], desc: '很窄的巷子裡，夏天可以坐到川床上。' },
    yoshoku: { n: '河原町・老派洋食屋', near: [-140, 440] }, noodle: { n: '南座旁・蕎麥麵', near: [140, 300], desc: '一整條甘露煮的鯡魚臥在麵上。' }, cafe_kissa: { n: '三條・純喫茶', near: [-140, 90] }, cafe_cat: { n: '烏丸・貓咖啡', near: [-420, 370] },
    cafe_view: { n: '鴨川邊咖啡', near: [0, 230], desc: '窗外就是鴨川和一排川床。' }, cafe_book: { n: '御所南・書店咖啡', near: [-280, -190] }, dessert: { n: '祇園・甘味處', near: [420, 230], desc: '蕨餅、葛切、抹茶聖代。' }, tea: { n: '花見小路・茶房', near: [280, 370] },
    snack: { n: '錦市場', near: [-280, 160], street: [[-410, 160], [-150, 160]], desc: '拱廊底下一整條的漬物、豆腐、玉子燒和烤串，邊走邊吃。' }, bistro: { n: '木屋町・立飲', near: [0, 90] },
    conv1: { n: '日月便利・四條店', near: [-420, 300] }, conv2: { n: '日月便利・京都站店', near: [-420, 790] }, conv3: { n: '日月便利・今出川店', near: [-420, -540] }, conv4: { n: '日月便利・東山店', near: [420, 370] },
    book: { n: '寺町・古書店', near: [-280, 90] }, scent: { n: '寺町・香老舖', near: [-280, 230], desc: '線香、匂袋和練香。' }, souvenir: { n: '清水坂・土產店', near: [700, 440] }, antique: { n: '新門前・骨董店', near: [280, 160] }, dept: { n: '四條・老牌百貨', near: [-140, 300] }, mall: { n: '京都站前商場', near: [-285, 860] }, post: { n: '中京郵便局', near: [-420, 90] },
    stationery: { n: '和紙與文具店', near: [-280, 300] }, fashion: { n: '三條・古著與選物', near: [-140, 160] }
  }).concat([
    { id: 'kiyomizu', n: '清水寺', k: 'landmark', zone: 'kiyomizu', h: [6, 18], c: 40, look: 'kyototower', tags: ['history', 'view', 'walk'], desc: '沿著兩排町家的坡道走上去，本堂前面是一座架在山坡上的木舞台。' },
    { id: 'yasakato', n: '八坂塔', k: 'view', lp: [760, 340], zone: 'kiyomizu', h: [0, 24], tags: ['history', 'view', 'walk'], desc: '石板路的盡頭，町家屋頂上面冒出一座五重塔。' },
    { id: 'fushimi', n: '伏見稻荷・千本鳥居', short: '伏見稻荷', k: 'landmark', zone: 'fushimi', h: [0, 24], tags: ['history', 'walk', 'view'], desc: '朱紅色的鳥居一座接一座，一路排上山。' },
    { id: 'kinkaku', n: '金閣寺', k: 'landmark', zone: 'kinkaku', h: [9, 17], c: 40, tags: ['history', 'view', 'quiet'], desc: '池子對面一座金色的樓閣，倒映在水裡。' },
    { id: 'ginkaku', n: '銀閣寺・哲學之道', short: '銀閣寺', k: 'landmark', zone: 'ginkaku', h: [8.5, 17], c: 40, tags: ['history', 'quiet', 'walk'], desc: '一條小水道兩邊都是櫻花，走到底是木色的樓閣和一堆白砂。' },
    { id: 'arashi', n: '嵐山・渡月橋', short: '嵐山', k: 'view', zone: 'arashi', h: [0, 24], tags: ['view', 'walk', 'quiet'], desc: '一座很長的木橋橫過河面，對岸整座山是櫻花或紅葉；往北走是竹林。' },
    { id: 'nijo', n: '二條城', k: 'landmark', zone: 'nijo', h: [8.75, 17], c: 80, tags: ['history', 'walk'], desc: '護城河和石垣裡面是雁行排開的御殿。' },
    { id: 'gosho', n: '京都御所', k: 'park', zone: 'gosho', h: [0, 24], tags: ['walk', 'quiet', 'history'], desc: '很寬的碎石路、松樹，中間是一圈土牆圍起來的宮殿。' },
    { id: 'heian', n: '平安神宮', k: 'landmark', zone: 'heian', h: [6, 17.5], tags: ['history', 'walk'], desc: '一座很大的朱紅鳥居，進去是白砂的廣場和綠瓦的大殿。' },
    { id: 'nanzen', n: '南禪寺・水路閣', short: '南禪寺', k: 'landmark', zone: 'nanzen', h: [0, 24], tags: ['history', 'quiet', 'walk'], desc: '很高的木造三門，後面的紅葉裡藏著一道紅磚拱橋。' },
    { id: 'yasaka', n: '八坂神社・圓山公園', short: '八坂神社', k: 'park', zone: 'yasaka', h: [0, 24], tags: ['history', 'walk', 'view'], desc: '朱紅的樓門、掛滿燈籠的舞殿，後面的公園裡有一棵很大的枝垂櫻。' },
    { id: 'chionin', n: '知恩院', k: 'landmark', zone: 'chionin', h: [9, 16.5], tags: ['history', 'quiet'], desc: '一座大得不像話的木造三門。' },
    { id: 'toji', n: '東寺', k: 'landmark', zone: 'toji', h: [8, 17], c: 50, tags: ['history', 'quiet', 'view'], desc: '池子邊的五重塔，春天旁邊有一棵枝垂櫻。' },
    { id: 'kyototower', n: '京都塔', k: 'deck', zone: 'kyototower', h: [10, 21], c: 80, look: 'kiyomizu', tags: ['view'], desc: '車站對面一支白色的蠟燭。' },
    { id: 'kyotoeki', n: '京都站', k: 'landmark', zone: 'kyotoeki', tags: ['view'], desc: '很長的玻璃車站，中間是挑高的大階梯。' },
    { id: 'daimonji', n: '大文字山', k: 'view', zone: 'daimonji', h: [5, 19], look: 'kyototower', tags: ['view', 'walk', 'quiet'], desc: '山坡上有一個「大」字，爬上去看得到整個盆地。' },
    { id: 'kamogawa', n: '鴨川・納涼床', short: '鴨川', k: 'view', zone: 'kamo_4', h: [0, 24], tags: ['view', 'walk', 'quiet'], desc: '河邊一排架高的木平台掛著燈籠，大家隔著一樣的距離坐在岸邊。' },
    { id: 'hanami', n: '花見小路', k: 'street', lp: [280, 440], street: [[280, 310], [280, 570]], tags: ['walk', 'history', 'local'], desc: '石板路兩邊都是木格子的町家，傍晚掛出燈籠。' },
    { id: 'pontocho', n: '先斗町', k: 'street', lp: [0, 160], street: [[0, 30], [0, 290]], tags: ['walk', 'local', 'shop'], desc: '只夠兩個人錯身的小巷，兩邊都是小料理屋。' },
    { id: 'teramachi', n: '寺町通', k: 'street', lp: [-280, 160], street: [[-280, 30], [-280, 290]], tags: ['walk', 'shop'], desc: '有拱廊的商店街，古書、線香、文具。' },
    { id: 'm_kitaoji', n: '北大路站', k: 'metro', lp: [-420, -820] }, { id: 'm_imadegawa', n: '今出川站', k: 'metro', lp: [-420, -540] }, { id: 'm_oike', n: '烏丸御池站', k: 'metro', lp: [-420, 20] }, { id: 'm_shijo', n: '四條站', k: 'metro', lp: [-420, 300] }, { id: 'm_kyoto', n: '京都站', k: 'metro', lp: [-420, 860] },
    { id: 'm_nijojo', n: '二條城前站', k: 'metro', lp: [-700, 20] }, { id: 'm_sanjo', n: '三條站', k: 'metro', lp: [140, 20] }, { id: 'm_higashiyama', n: '東山站', k: 'metro', lp: [420, 20] }, { id: 'm_keage', n: '蹴上站', k: 'metro', lp: [700, 20] },
    { id: 'm_demachi', n: '出町柳站', k: 'metro', lp: [140, -540] }, { id: 'm_gion', n: '祇園四條站', k: 'metro', lp: [140, 300] }, { id: 'm_kiyomizu5', n: '清水五條站', k: 'metro', lp: [140, 580] }, { id: 'm_fushimi', n: '伏見稻荷站', k: 'metro', lp: [700, 860] }
  ]);

  /* ───────── 大阪：大阪城、中之島、梅田（藍天大廈、車站、紅色摩天輪）、心齋橋筋、道頓堀、黑門市場、新世界與通天閣、阿倍野的高樓、四天王寺、住吉大社、天保山 ───────── */
  var osakaZ = [], OSX = [-1260, -980, -700, -420, -280, 0, 280, 560], OHM = [850, -250, 105, 100, 11], OHY = 0.15 + hillY(OHM, 850, -250) + 0.25;
  OSX.slice(0, -1).forEach(function (x0, i) {   // 堂島川・土佐堀川：中間幾段夾著中之島
    var x1 = OSX[i + 1], xm = (x0 + x1) / 2, isl = i >= 2 && i <= 5, it;
    if (!isl) it = [{ t: 'water', q: [x0 + 14, -388, x1 - 14, -286], ax: 'x', rim: false, wc: [104, 132, 140] }, { t: 'boat', at: [xm - 30, -340], ax: 'x', big: 1, c: [236, 236, 232] }, { t: 'row', a: [x0 + 20, -281], b: [x1 - 20, -281], lamp: 1, gap: 40 }];
    else {
      it = [{ t: 'water', q: [x0 + 14, -388, x1 - 14, -354], ax: 'x', rim: false, wc: [104, 132, 140] }, { t: 'water', q: [x0 + 14, -306, x1 - 14, -272], ax: 'x', rim: false, wc: [104, 132, 140] }, { t: 'row', a: [x0 + 24, -309.5], b: [x1 - 24, -309.5], lamp: 1, gap: 38 }];
      if (i === 2) it.push({ t: 'box', q: [-650, -350, -570, -320], y1: 128, o: { st: 'curtain', cl: 'office', c: [150, 166, 184], seed: 3 } }, { t: 'box', q: [-540, -350, -470, -320], y1: 96, o: { st: 'curtain', cl: 'office', c: [176, 186, 198], seed: 5 } });
      if (i === 3) it.push({ t: 'hall', q: [-392, -350, -328, -322], o: { h: 9, c: [206, 200, 188], rc: [120, 128, 134], porch: 's', pd: 2.6, bay: 5, noPlq: true } }, { t: 'dome', at: [-360, -336], y: 10.5, r: 6, drum: 1.5, sq: 0.8, o: { c: [104, 144, 132] } });
      if (i === 4) it.push({ t: 'box', q: [-214, -351, -150, -321], y1: 14, o: { st: 'lilong', c: [176, 92, 72], seed: 4 } }, { t: 'box', q: [-218, -346, -210, -326], y1: 18, o: { st: 'lilong', c: [176, 92, 72], seed: 6, roof: 'gable', rc: [96, 110, 128], rise: 3, noMap: true }, keep: false }, { t: 'dome', at: [-182, -336], y: 14, r: 8, drum: 2, sq: 0.6, seg: 10, o: { c: [96, 110, 128] } },
        { t: 'disc', at: [-90, -332], r: 26, rz: 14, c: [150, 180, 120] }, { t: 'disc', at: [-104, -334], r: 6, rz: 4, c: [226, 120, 140] }, { t: 'disc', at: [-84, -330], r: 6, rz: 4, c: [240, 200, 96] }, { t: 'disc', at: [-66, -335], r: 6, rz: 4, c: [226, 96, 96] });
      if (i === 5) it.push({ t: 'disc', at: [140, -332], r: 100, rz: 15, c: [150, 180, 120] }, { t: 'disc', at: [60, -334], r: 7, rz: 4, c: [226, 120, 140] }, { t: 'disc', at: [100, -330], r: 7, rz: 4, c: [240, 200, 96] }, { t: 'disc', at: [140, -335], r: 7, rz: 4, c: [226, 96, 96] }, { t: 'disc', at: [180, -330], r: 7, rz: 4, c: [240, 236, 226] }, { t: 'row', a: [30, -346], b: [250, -346], kind: 'sakura', gap: 16 }, { t: 'disc', at: [236, -330], r: 9, c: 'water' });
    }
    var pz = isl ? -313 : -278;
    osakaZ.push({ id: 'naka_' + i, type: 'scene', rect: [x0, -400, x1, -260], scene: { ground: 'walk', items: it, paths: [[x0 + 18, pz, xm, pz], [xm, pz, x1 - 18, pz]], pw: 0, hub: [xm, pz], pos: [xm, -336], top: i === 2 ? 60 : 14, spots: [[xm, pz], [x0 + 18, pz], [x1 - 18, pz]], gates: isl ? [['W', pz, x0 + 18, pz], ['E', pz, x1 - 18, pz]] : [['S', xm, xm, pz]] } });
  });
  [[-420, -280, 10, 18], [-280, -140, 18, 8], [-140, 0, 8, 12]].forEach(function (q, i) {   // 道頓堀：運河兩岸是掛滿招牌的樓，樓前各一條河邊步道
    var x0 = q[0] + q[2], x1 = q[1] - q[3], xm = (x0 + x1) / 2, NC = [[236, 84, 84], [250, 190, 80], [90, 200, 230], [240, 120, 190], [120, 220, 150], [250, 160, 70]], HN = [[26, 34, 22, 30], [32, 24, 36, 28], [28, 38, 24, 32]][i], HS = [[30, 22, 34, 26], [24, 36, 28, 32], [34, 26, 30, 22]][i], n = 4, w = (x1 - x0 - 4) / n, k,
      it = [{ t: 'water', q: [x0, 498, x1, 522], ax: 'x', rim: true, wc: [70, 96, 112] }, { t: 'row', a: [x0 + 4, 496.4], b: [x1 - 4, 496.4], lantern: 1, gap: 13 }, { t: 'row', a: [x0 + 4, 523.6], b: [x1 - 4, 523.6], lantern: 1, gap: 13 }];
    for (k = 0; k < n; k++) { var a = x0 + 2 + k * w, b = a + w - 1.2, c = (a + b) / 2;
      it.push({ t: 'box', q: [a, 456, b, 488], y1: HN[k], o: { st: k % 2 ? 'office' : 'curtain', cl: 'shop', c: [214 - k * 8, 212 - k * 6, 208], seed: i * 7 + k } }, { t: 'box', q: [a, 532, b, 562], y1: HS[k], o: { st: k % 2 ? 'curtain' : 'office', cl: 'shop', c: [206, 204 + k * 4, 200 + k * 6], seed: i * 5 + k + 9 } },
        { t: 'sign', scr: (k + i) % 2 === 0 ? 1 : 0, at: [c, 488.4], y: 7, w: w - 4, h: Math.min(13, HN[k] - 10), ax: 'x', c: NC[(k + i * 2) % 6] }, { t: 'sign', at: [c, 488.4], y: 3.4, w: w - 6, h: 2.6, ax: 'x', c: NC[(k + i * 2 + 3) % 6] },
        { t: 'sign', scr: (k + i) % 2 === 1 ? 1 : 0, at: [c, 531.6], y: 7, w: w - 4, h: Math.min(13, HS[k] - 10), ax: 'x', c: NC[(k + i * 2 + 1) % 6] }, { t: 'sign', at: [c, 531.6], y: 3.4, w: w - 6, h: 2.6, ax: 'x', c: NC[(k + i * 2 + 4) % 6] }); }
    if (i === 1) it.push({ t: 'boat', at: [xm, 510], ax: 'x', big: 1, c: [240, 200, 80] }, { t: 'lathe', at: [x0 + 2 + w * 1.5, 530.2], prof: [[0.05, 22], [1.6, 22.6], [2.5, 24.4], [2.3, 26.2], [1.2, 27.4], [0.05, 27.6]], seg: 10, o: { c: [226, 72, 62], cl: 'flood' }, keep: false }, { t: 'beam', a: [x0 + w * 1.5, 22.8, 530.4], b: [x0 - 1 + w * 1.5, 19.6, 531], w: 0.5, c: [226, 72, 62] }, { t: 'beam', a: [x0 + 4 + w * 1.5, 22.8, 530.4], b: [x0 + 5 + w * 1.5, 19.6, 531], w: 0.5, c: [226, 72, 62] }, { t: 'beam', a: [x0 + 2 + w * 1.5, 22.6, 530.4], b: [x0 + 2 + w * 1.5, 19.2, 531], w: 0.5, c: [226, 72, 62] });
    if (i === 2) it.push({ t: 'wheel', at: [x0 + 2 + w * 2.5 - 0.6, 472], r: 13, ax: 'x', y0: 17, n: 14, c: [240, 200, 80] });
    osakaZ.push({ id: 'doton_' + i, type: 'scene', rect: [q[0], 440, q[1], 580], scene: { ground: 'walk', items: it, paths: [[x0 + 2, 493, xm, 493], [xm, 493, x1 - 2, 493], [x0 + 2, 527, xm, 527], [xm, 527, x1 - 2, 527]], pw: 0, hub: [xm, 493], pos: [xm, 510], top: 30, spots: [[xm, 493], [xm, 527], [x0 + 2, 493], [x1 - 2, 527]], gates: [['W', 493, x0 + 2, 493], ['E', 493, x1 - 2, 493], ['W', 527, x0 + 2, 527], ['E', 527, x1 - 2, 527]] } });
  });
  var osaka = {
    id: 'osaka', name: '大阪', en: 'OSAKA', country: '日本', lat: 34.69, lng: 135.50, tz: 9, poles: true, flora: [null, 'ginkgo', 'ginkgo', 'sakura'],
    neon: [{ axis: 'z', at: 580, from: -420, to: 0, big: 1 }, { axis: 'x', at: -280, from: 300, to: 720, big: 1 }, { axis: 'x', at: 0, from: 440, to: 720, big: 1 }, { axis: 'z', at: 300, from: -420, to: 0 }, { axis: 'z', at: -540, from: -700, to: 0, big: 1 }, { axis: 'z', at: 720, from: -140, to: 280, big: 1 }, { axis: 'z', at: 440, from: -420, to: 0, big: 1 }],
    arcades: [{ a: [-140, 30], b: [-140, 430], w: 9.6 }, { a: [-140, 590], b: [-140, 710], w: 9.6 }, { a: [140, 310], b: [140, 570], w: 9.6 }, { a: [140, -810], b: [140, -410], w: 9.6 }],
    admin: [['中央區', '大阪城、心齋橋、道頓堀、難波', 150, ['大阪城', '心齋橋筋', '道頓堀', '黑門市場']], ['北區', '梅田、中之島、天神橋筋', 120, ['梅田藍天大廈', '大阪站', '中之島', '天神橋筋']], ['浪速區', '新世界、通天閣', 80, ['通天閣']], ['天王寺區', '四天王寺', 70, ['四天王寺']], ['阿倍野區', '阿倍野的高樓', 60, ['阿倍野']],
      ['港區', '天保山', 70, ['天保山']], ['住吉區', '住吉大社', 60, ['住吉大社']], ['西區', '', 40, []], ['福島區', '', 30, []], ['城東區', '', 30, []], ['此花區', '', 30, []]],
    note: '這一版是壓縮還原：北邊是梅田，往南過了中之島是本町，再往南是心齋橋、道頓堀、難波，最南邊是新世界、四天王寺和住吉大社；大阪城在東邊，西邊是海和天保山。河上的觀光船只是擺著的，不能搭；環球影城、萬博公園都沒有建；招牌上沒有真的品牌。價錢是虛擬貨幣，不是日圓。',
    meet: '黃昏在戎橋上會合', currency: '¥', seed: 20261222, hScale: 0.72, fallbackDistrict: 'uemachi',
    bounds: { x0: -1260, x1: 1260, z0: -1100, z1: 1100 }, outer: 2300,
    warp: { rot: 0.02, a1: 6, l1: 1200, p1: 0.5, a2: 3, l2: 480, m2: 900, p2: 0.2, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 24, st: 13, lane: 7, ped: 11 },
    water: [[-9999, -9999, -1260, 9999]], riverPath: [[-1400, -1500], [-1440, 0], [-1400, 1400]],
    regions: [{ id: 'city',
      xs: [L(-1260, 'st'), L(-1120, 'lane'), L(-980, 'st', '港通'), L(-840, 'lane'), L(-700, 'ave', '浪速筋'), L(-560, 'lane'), L(-420, 'st', '四橋筋'), L(-280, 'ave', '御堂筋'), L(-140, 'lane', '心齋橋筋'), L(0, 'st', '堺筋'), L(140, 'lane', '黑門市場'), L(280, 'ave', '谷町筋'), L(420, 'lane'), L(560, 'st', '上町筋'), L(700, 'lane'), L(840, 'lane'), L(980, 'lane'), L(1120, 'st', '玉造筋'), L(1260, 'st')],
      zs: [L(-1100, 'st'), L(-960, 'lane'), L(-820, 'ave', '新御堂筋'), L(-680, 'lane'), L(-540, 'st', '曾根崎通'), L(-400, 'st', '堂島'), L(-260, 'st', '土佐堀通'), L(-120, 'lane'), L(20, 'ave', '本町通'), L(160, 'lane'), L(300, 'st', '長堀通'), L(440, 'st', '宗右衛門町'), L(580, 'ave', '千日前通'), L(720, 'st', '難波南'), L(860, 'ave', '阿倍野筋'), L(1000, 'st'), L(1100, 'st')] }],
    over: [{ axis: 'x', at: -140, from: 20, to: 720, cls: 'ped', name: '心齋橋筋' }, { axis: 'x', at: 140, from: 300, to: 580, cls: 'ped', name: '黑門市場' }, { axis: 'x', at: 140, from: -820, to: -400, cls: 'ped', name: '天神橋筋' }],
    commercial: [{ axis: 'x', at: -140, from: 20, to: 720 }, { axis: 'x', at: 140, from: 300, to: 580 }, { axis: 'x', at: 140, from: -820, to: -400 }, { axis: 'x', at: -280, from: -540, to: 720 }, { axis: 'z', at: 580, from: -560, to: 280 }, { axis: 'z', at: 300, from: -560, to: 280 }, { axis: 'z', at: 440, from: -420, to: 0 },
      { axis: 'x', at: 0, from: 300, to: 860 }, { axis: 'z', at: -540, from: -700, to: 140 }, { axis: 'z', at: 720, from: -280, to: 280 }, { axis: 'x', at: -420, from: 20, to: 580 }, { axis: 'z', at: 20, from: -420, to: 280 }, { axis: 'z', at: 860, from: 0, to: 560 }],
    leafy: [{ axis: 'x', at: 560, from: -540, to: 580 }, { axis: 'z', at: 20, from: 280, to: 560 }],
    links: [],
    plan: { views: ['osakajo', 'dotonbori', 'tsutenkaku', 'tempozan', 'umedasky'], rainViews: ['cafe_kissa', 'tea'], firstView: 'osakajo', night: ['dotonbori', 'tsutenkaku', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'harukas' },
    climate: { temp: { winter: [3, 10], spring: [10, 20], summer: [25, 34], autumn: [14, 23] }, wx: WX_JP },
    home: { look: [-100, 0, 0], pos: [-800, 1800, 2500], fov: 30 },
    metro: [{ id: 'M', name: '御堂筋線', color: '#E06A6A', stops: ['m_umeda', 'm_yodoyabashi', 'm_honmachi', 'm_shinsaibashi', 'm_namba', 'm_tennoji'] }, { id: 'T', name: '谷町線', color: '#B08AD0', stops: ['m_temma', 'm_tanimachi4', 'm_shitennoji', 'm_tennoji'] }, { id: 'C', name: '中央線', color: '#7FB894', stops: ['m_osakako', 'm_bentencho', 'm_honmachi', 'm_tanimachi4', 'm_morinomiya'] }],
    zones: osakaZ.concat([
      { id: 'osakajo', type: 'scene', rect: [560, -540, 1120, 20], scene: {
        items: [{ t: 'water', q: [590, -510, 1090, -482], ax: 'x', rim: false }, { t: 'water', q: [590, -42, 1090, -14], ax: 'x', rim: false }, { t: 'water', q: [590, -482, 618, -42], rim: false }, { t: 'water', q: [1062, -482, 1090, -42], rim: false },
          { t: 'box', q: [618, -482, 840, -477], y1: 7, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [860, -482, 1062, -477], y1: 7, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [618, -47, 1062, -42], y1: 7, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [618, -477, 623, -272], y1: 7, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [618, -248, 623, -47], y1: 7, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [1057, -477, 1062, -47], y1: 7, o: { c: [150, 146, 138], st: 'stone' } },
          { t: 'bridge', at: [604, -260], len: 32, w: 7, ax: 'x', arc: 0.3 }, { t: 'bridge', at: [850, -496], len: 32, w: 6, ax: 'z', arc: 0.5 }, { t: 'hall', q: [616, -271, 630, -249], o: { h: 7, gab: true, c: [236, 232, 222], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 7 } },
          { t: 'tenshu', at: [640, -456], s: 10, n: 2, base: 7 }, { t: 'tenshu', at: [1040, -62], s: 10, n: 2, base: 7 },
          { t: 'hill', e: OHM, top: 44, up: [[640, -260], [700, -260], [750, -256], [806, -252]], upw: 4, stairs: 1 }, { t: 'lathe', at: [850, -250], prof: [[52, OHY - 11.4], [44.4, OHY - 0.2]], seg: 28, o: { c: [150, 146, 138], st: 'stone' }, keep: false }, { t: 'water', q: [750, -366, 954, -350], ax: 'x', rim: false }, { t: 'water', q: [750, -150, 954, -134], ax: 'x', rim: false }, { t: 'water', q: [954, -366, 970, -134], rim: false }, { t: 'water', q: [734, -366, 750, -284], rim: false }, { t: 'water', q: [734, -226, 750, -134], rim: false }, { t: 'disc', at: [850, -250], r: 43.6, y: OHY + 0.05, c: [208, 202, 188] },
          { t: 'tenshu', at: [850, -250], s: 28, n: 5, y: OHY, base: 11, c: [240, 240, 236], rc: [104, 144, 130] }, { t: 'lmglow', at: [850, -250], r: 30, y: OHY + 3, n: 10, size: 5, c: [255, 236, 200] },
          { t: 'dome', at: [1000, -90], r: 26, drum: 5, sq: 0.36, seg: 18, o: { c: [200, 206, 212] } },
          { t: 'row', a: [652, -440], b: [652, -300], kind: 'sakura', gap: 12, h: 7, r: 3 }, { t: 'row', a: [672, -200], b: [672, -70], kind: 'sakura', gap: 12, h: 7, r: 3 }, { t: 'row', a: [700, -440], b: [820, -456], kind: 'sakura', gap: 12, h: 7, r: 3 }],
        paths: [[640, -260, 700, -400], [700, -400, 850, -460], [806, -252, 820, -224]], pw: 3.4, hub: [640, -260], pos: [850, -250], top: OHY + 56, spots: [[820, -224], [850, -460], [640, -260], [700, -400]], gates: [['W', -260, 640, -260], ['N', 850, 850, -460]],
        trees: { n: 900, kinds: ['sakura', 'pine', null, 'sakura', 'ginkgo'] } } },
      { id: 'umedasky', type: 'scene', rect: [-700, -1100, -420, -820], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-610, -1010, -578, -966], y1: 150, o: { st: 'curtain', cl: 'office', c: [150, 170, 190], seed: 3 } }, { t: 'box', q: [-542, -1010, -510, -966], y1: 150, o: { st: 'curtain', cl: 'office', c: [150, 170, 190], seed: 5 } },
          { t: 'box', q: [-614, -1014, -506, -962], y0: 150, y1: 166, o: { st: 'curtain', cl: 'flood', c: [176, 192, 208], seed: 7, noMap: true }, keep: false }, { t: 'lathe', at: [-560, -988], prof: [[15, 166], [17.5, 167.5], [17.5, 169.6], [15, 169.6]], seg: 20, o: { c: [236, 238, 240], cl: 'flood' }, keep: false }, { t: 'lathe', at: [-560, -988], prof: [[0.05, 166.3], [14.6, 166.3]], seg: 20, o: { c: [44, 50, 60] }, keep: false },
          { t: 'beam', a: [-578, 108, -978], b: [-542, 150, -996], w: 2.2, c: [206, 218, 230] }, { t: 'beam', a: [-578, 150, -980], b: [-542, 108, -998], w: 2.2, c: [206, 218, 230] }, { t: 'lmglow', at: [-560, -988], r: 17, y: 170, n: 12, size: 7, c: [200, 230, 255] },
          { t: 'row', a: [-660, -870], b: [-460, -870], kind: 'ginkgo', gap: 16, h: 7, r: 2.2 }, { t: 'disc', at: [-560, -910], r: 30, rz: 14, c: [150, 180, 120] }, { t: 'row', a: [-640, -930], b: [-640, -1060], kind: 'sakura', gap: 14 }, { t: 'row', a: [-480, -930], b: [-480, -1060], kind: 'sakura', gap: 14 }],
        paths: [[-560, -842, -560, -884], [-560, -884, -560, -948]], pw: 0, hub: [-560, -884], pos: [-560, -988], top: 170, spots: [[-560, -948], [-560, -884]], gates: [['S', -560, -560, -842]] } },
      { id: 'osakaeki', type: 'scene', rect: [-420, -820, -140, -540], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-392, -724, -172, -644], y1: 34, o: { st: 'office', cl: 'shop', c: [214, 212, 206], seed: 3 } }, { t: 'box', q: [-400, -732, -164, -636], y0: 46, y1: 48, o: { c: [206, 214, 222], cr: [176, 190, 204], noMap: true }, keep: false },
          { t: 'box', q: [-392, -794, -300, -744], y1: 124, o: { st: 'curtain', cl: 'office', c: [150, 170, 190], seed: 5 } }, { t: 'box', q: [-262, -622, -172, -572], y1: 72, o: { st: 'curtain', cl: 'shop', c: [176, 186, 198], seed: 7 } },
          { t: 'box', q: [-256, -794, -172, -744], y1: 40, o: { st: 'office', cl: 'shop', c: [226, 80, 70], seed: 9 } }, { t: 'wheel', at: [-214, -769], r: 24, ax: 'x', y0: 34, n: 18, c: [214, 60, 60] },
          { t: 'sign', scr: 1, at: [-217, -571.6], y: 14, w: 50, h: 20, ax: 'x', c: [120, 200, 240] }, { t: 'row', a: [-380, -566], b: [-290, -566], kind: 'ginkgo', gap: 15, h: 7, r: 2.2 }],
        paths: [[-285, -556, -285, -600], [-285, -600, -285, -634]], pw: 0, hub: [-285, -600], pos: [-282, -684], top: 50, spots: [[-285, -634], [-285, -600]], gates: [['S', -285, -285, -556]] } },
      { id: 'tempozan', type: 'scene', rect: [-1260, 20, -980, 300], scene: { ground: 'walk',
        items: [{ t: 'wheel', at: [-1150, 110], r: 50, ax: 'z', n: 30 }, { t: 'box', q: [-1232, 196, -1172, 262], y1: 38, o: { c: [206, 80, 70], cr: [176, 70, 62], seed: 3 } }, { t: 'box', q: [-1232, 196, -1172, 226], y0: 38, y1: 52, o: { c: [70, 110, 180], cr: [60, 96, 160], noMap: true }, keep: false }, { t: 'box', q: [-1124, 204, -1040, 252], y1: 15, o: { st: 'shop', cl: 'shop', c: [236, 230, 216], seed: 5 } },
          { t: 'box', q: [-1340, 150, -1250, 162], y0: 0, y1: 1.3, o: { c: [176, 176, 172], cr: [186, 186, 182], noMap: true }, keep: false }, { t: 'sail', at: [-1320, 110], ax: 'z' }, { t: 'boat', at: [-1310, 210], ax: 'z', big: 1, c: [236, 236, 232] },
          { t: 'row', a: [-1240, 50], b: [-1240, 180], lamp: 1, gap: 30 }, { t: 'row', a: [-1236, 60], b: [-1236, 170], bench: 1, gap: 22 }, { t: 'row', a: [-1090, 174], b: [-1000, 174], kind: 'pine', gap: 14, h: 6.5, r: 2.2 }],
        paths: [[-996, 160, -1090, 160], [-1090, 160, -1150, 178], [-1150, 178, -1210, 178]], pw: 0, hub: [-1090, 160], pos: [-1150, 110], top: 110, spots: [[-1210, 178], [-1090, 160], [-1150, 178]], gates: [['E', 160, -996, 160]], trees: { n: 20, kinds: ['pine', null] } } },
      { id: 'shinsekai', type: 'scene', rect: [0, 720, 280, 1000], scene: { ground: 'walk',
        items: [{ t: 'houses', q: [14, 738, 126, 896], typ: 'zakkyo', d: 'shinsekai', sides: { E: true, N: true } }, { t: 'houses', q: [154, 738, 258, 896], typ: 'zakkyo', d: 'shinsekai', sides: { W: true, N: true } },
          { t: 'row', a: [131, 746], b: [131, 892], lantern: 1, gap: 12 }, { t: 'row', a: [149, 746], b: [149, 892], lantern: 1, gap: 12 },
          { t: 'sign', at: [126.5, 770], y: 6, w: 12, h: 5, ax: 'z', c: [236, 84, 84] }, { t: 'sign', at: [153.5, 800], y: 7, w: 14, h: 6, ax: 'z', c: [250, 190, 80] }, { t: 'sign', at: [126.5, 850], y: 6, w: 12, h: 6, ax: 'z', c: [90, 200, 230] }, { t: 'sign', at: [153.5, 870], y: 6, w: 10, h: 5, ax: 'z', c: [240, 120, 190] },
          { t: 'lattice', at: [140, 944], h: 103, w: 30, c: [160, 166, 174], levels: 6, frac: 0.8, tk: 1.2, top: 4.6, curve: 1.3, decks: [[0.7, 5, 3], [0.8, 7, 4.5]], gc: [120, 200, 255] }, { t: 'lmglow', at: [140, 944], r: 9, y: 86, n: 10, size: 8, c: [255, 200, 120] },
          { t: 'row', a: [30, 980], b: [250, 980], kind: 'ginkgo', gap: 16 }],
        paths: [[140, 744, 140, 820], [140, 820, 140, 904], [140, 904, 114, 918], [114, 918, 114, 966]], pw: 0, hub: [140, 820], pos: [140, 944], top: 103, spots: [[140, 904], [114, 966], [140, 820]], gates: [['N', 140, 140, 744]] } },
      { id: 'shitennoji', type: 'scene', rect: [280, 580, 560, 860], scene: {
        items: [{ t: 'hall', q: [404, 806, 436, 818], o: { h: 7, c: [206, 76, 58], rc: [86, 90, 96], open: true, noMap: true, bay: 6.4 } }, { t: 'hall', q: [404, 760, 436, 772], o: { h: 7, c: [206, 76, 58], rc: [86, 90, 96], open: true, noMap: true, bay: 6.4, noPlq: true } },
          { t: 'pagoda', at: [420, 728], r: 4.4, n: 5, o: { seg: 4, c: [206, 76, 58], rc: [86, 90, 96], fh: 6, taper: 0.07, eave: 2.2 } }, { t: 'hall', q: [396, 676, 444, 704], o: { h: 9, dbl: true, c: [206, 76, 58], rc: [86, 90, 96], base: [1.2, 0.6], bay: 5.2 } }, { t: 'hall', q: [390, 626, 450, 650], o: { h: 8, c: [206, 76, 58], rc: [86, 90, 96], base: [1, 0.5], bay: 5.2, noPlq: true } },
          { t: 'wall', q: [372, 640, 372, 766], h: 3.4, c: [206, 76, 58], cap: [86, 90, 96] }, { t: 'wall', q: [468, 640, 468, 766], h: 3.4, c: [206, 76, 58], cap: [86, 90, 96] }, { t: 'wall', q: [372, 766, 400, 766], h: 3.4, c: [206, 76, 58], cap: [86, 90, 96] }, { t: 'wall', q: [440, 766, 468, 766], h: 3.4, c: [206, 76, 58], cap: [86, 90, 96] },
          { t: 'torii', at: [318, 716], ax: 'x', s: 1.4, c: [176, 172, 164] }, { t: 'lake', e: [512, 700, 20, 28, 0], kinds: ['sakura', 'willow'], gap: 0.3 }, { t: 'row', a: [330, 708], b: [364, 708], lantern: 1, gap: 12 }],
        paths: [[420, 838, 420, 800], [420, 800, 420, 786], [420, 786, 350, 786], [350, 786, 350, 716], [350, 716, 350, 640], [350, 716, 304, 716]], pw: 2.8, hub: [420, 786], pos: [420, 728], top: 40, spots: [[420, 786], [350, 640], [350, 716], [420, 800]], gates: [['S', 420, 420, 838], ['W', 716, 304, 716]], trees: { n: 90, kinds: ['sakura', 'pine', null, 'ginkgo'] } } },
      { id: 'harukas', type: 'scene', rect: [280, 860, 560, 1000], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [330, 900, 410, 980], y1: 100, o: { st: 'curtain', cl: 'office', c: [150, 176, 200], seed: 3 } }, { t: 'box', q: [330, 900, 396, 972], y0: 100, y1: 200, o: { st: 'curtain', cl: 'office', c: [150, 176, 200], seed: 5, noMap: true }, keep: false }, { t: 'box', q: [338, 906, 388, 962], y0: 200, y1: 300, o: { st: 'curtain', cl: 'office', c: [160, 186, 210], seed: 7, noMap: true }, keep: false },
          { t: 'glow', at: [363, 934], y: 302, size: -8, c: [255, 90, 80], cl: 5 }, { t: 'lmglow', at: [363, 934], r: 30, y: 296, n: 4, size: 10, c: [200, 230, 255] }, { t: 'disc', at: [480, 940], r: 44, rz: 32, c: [150, 180, 120] }, { t: 'row', a: [430, 900], b: [530, 900], kind: 'ginkgo', gap: 14 }, { t: 'row', a: [436, 978], b: [536, 978], kind: 'sakura', gap: 14 }],
        paths: [[470, 882, 470, 916], [470, 916, 426, 940]], pw: 0, hub: [470, 916], pos: [363, 934], top: 300, spots: [[426, 940], [470, 916]], gates: [['N', 470, 470, 882]] } },
      { id: 'sumiyoshi', type: 'scene', rect: [-700, 860, -420, 1100], scene: {
        items: [{ t: 'torii', at: [-662, 980], ax: 'x', s: 1.7, c: [176, 172, 164] }, { t: 'water', q: [-642, 926, -614, 1034], rim: true }, { t: 'bridge', at: [-628, 980], len: 34, w: 5, ax: 'x', arc: 4.4 }, { t: 'torii', at: [-598, 980], ax: 'x', s: 1.2, c: [176, 172, 164] },
          { t: 'hall', q: [-588, 969, -578, 991], o: { h: 5.4, gab: true, c: [206, 76, 58], rc: [110, 84, 64], open: true, noMap: true, noPlq: true, bay: 7 } },
          { t: 'hall', q: [-560, 971, -534, 989], o: { h: 6.4, gab: true, c: [206, 76, 58], rc: [110, 84, 64], base: [0.9, 0.5], bay: 4.4 } }, { t: 'hall', q: [-524, 971, -498, 989], o: { h: 6.4, gab: true, c: [206, 76, 58], rc: [110, 84, 64], base: [0.9, 0.5], bay: 4.4, noPlq: true } }, { t: 'hall', q: [-488, 971, -462, 989], o: { h: 6.4, gab: true, c: [206, 76, 58], rc: [110, 84, 64], base: [0.9, 0.5], bay: 4.4, noPlq: true } }, { t: 'hall', q: [-560, 999, -534, 1017], o: { h: 6.4, gab: true, c: [206, 76, 58], rc: [110, 84, 64], base: [0.9, 0.5], bay: 4.4, noPlq: true } },
          { t: 'wall', q: [-590, 940, -590, 966], h: 2.6, c: [206, 76, 58], cap: [110, 84, 64] }, { t: 'wall', q: [-590, 994, -590, 1030], h: 2.6, c: [206, 76, 58], cap: [110, 84, 64] }, { t: 'row', a: [-676, 972], b: [-648, 972], lantern: 1, gap: 9 }, { t: 'row', a: [-676, 988], b: [-648, 988], lantern: 1, gap: 9 }],
        paths: [[-672, 980, -646, 980], [-646, 980, -610, 980], [-610, 980, -592, 980], [-592, 980, -568, 980]], pw: 0, hub: [-610, 980], pos: [-540, 980], top: 12, spots: [[-568, 980], [-610, 980], [-646, 980]], gates: [['W', 980, -672, 980]], trees: { n: 120, kinds: ['pine', 'sakura', null, 'pine'] } } }
    ]),
    districts: {
      umeda: { name: '梅田', typo: [['tower', 0.7], ['zakkyo', 0.3]], floors: [8, 12], tower: [28, 50], big: true },
      kitaku: { name: '天滿', typo: [['jphouse', 0.45], ['mid', 0.35], ['slabs', 0.2]], floors: [3, 8], tower: [10, 16] },
      honmachi: { name: '本町・船場', typo: [['tower', 0.35], ['mid', 0.4], ['perim', 0.25]], floors: [7, 11], tower: [20, 36] },
      minami: { name: '南', typo: [['zakkyo', 0.8], ['mid', 0.2]], floors: [5, 9], tower: [12, 16] },
      shinsekai: { name: '新世界', typo: [['zakkyo', 0.5], ['jphouse', 0.3], ['mid', 0.2]], floors: [3, 6], tower: [9, 12] },
      bay: { name: '港區', typo: [['slabs', 0.45], ['jphouse', 0.35], ['tower', 0.2]], floors: [4, 9], tower: [20, 34] },
      joto: { name: '城東', typo: [['tower', 0.45], ['slabs', 0.3], ['jphouse', 0.25]], floors: [5, 10], tower: [22, 38] },
      uemachi: { name: '上町', typo: [['jphouse', 0.5], ['mid', 0.35], ['machiya', 0.15]], floors: [2, 6], tower: [9, 12] }
    },
    district: function (x, z) {
      if (z < -400) return x >= -700 && x < 280 ? 'umeda' : 'kitaku';
      if (x < -700) return 'bay';
      if (z >= -260 && z < 300 && x < 560) return 'honmachi';
      if (z >= 300 && z < 720 && x >= -560 && x < 280) return 'minami';
      if (z >= 720 && x >= -280 && x < 560) return 'shinsekai';
      if (x >= 1120) return 'joto';
      return 'uemachi';
    },
    pois: []
  };
  osaka.pois = jpPois(osaka, {
    inn: { n: '難波・商店街裡的旅館', short: '小旅館', near: [140, 650], desc: '樓下就是拱廊商店街，早上被鐵捲門的聲音叫醒。' },
    teishoku: { n: '黑門・早定食', near: [140, 440] }, sushi: { n: '黑門・箱壽司', near: [140, 370], desc: '壓在木盒裡的箱壽司，一塊一塊切開。' }, izakaya: { n: '新世界・串炸店', near: [0, 790], desc: '醬汁只能沾一次，高麗菜免費續。' },
    yoshoku: { n: '難波・老派洋食屋', near: [-140, 650], desc: '咖哩和飯事先拌好，中間打一顆生蛋。' }, noodle: { n: '船場・烏龍麵', near: [-140, 230], desc: '一大片甜甜的豆皮蓋在麵上。' }, cafe_kissa: { n: '北濱・純喫茶', near: [-280, -190] }, cafe_cat: { n: '美國村・貓咖啡', near: [-420, 370] },
    cafe_view: { n: '梅田・屋上咖啡', near: [-280, -470] }, cafe_book: { n: '堀江・書店咖啡', near: [-420, 230] }, dessert: { n: '心齋橋・甘味處', near: [-140, 370] }, tea: { n: '谷町・日本茶房', near: [280, 160] },
    snack: { n: '道頓堀・小吃', near: [-140, 400], street: [[-140, 310], [-140, 430]], desc: '章魚燒、大阪燒、串炸，拱廊底下邊走邊吃。' }, bistro: { n: '裏難波・立飲', near: [0, 650] },
    conv1: { n: '日月便利・梅田店', near: [-280, -540] }, conv2: { n: '日月便利・難波店', near: [-280, 650] }, conv3: { n: '日月便利・本町店', near: [-280, 20] }, conv4: { n: '日月便利・天王寺店', near: [280, 860] },
    record: { n: '美國村・中古唱片行', near: [-420, 440] }, fashion: { n: '美國村・古著店', near: [-420, 300] }, toy: { n: '日本橋・扭蛋與模型', near: [0, 720] }, souvenir: { n: '新世界・土產店', near: [140, 720] }, dept: { n: '梅田・老牌百貨', near: [-140, -540] }, mall: { n: '難波・站前商場', near: [-280, 580] }, antique: { n: '老松町・骨董店', near: [140, -540] }, post: { n: '大阪中央郵便局', near: [-420, -540] }
  }).concat([
    { id: 'osakajo', n: '大阪城', k: 'landmark', zone: 'osakajo', h: [0, 24], look: 'harukas', tags: ['history', 'view', 'walk'], desc: '護城河和很高的石垣，裡面一座白牆綠瓦的天守；春天西邊整排是櫻花。' },
    { id: 'dotonbori', n: '道頓堀', k: 'view', zone: 'doton_1', h: [0, 24], tags: ['view', 'walk', 'shop', 'local'], desc: '運河兩岸的樓掛滿招牌和大螢幕，晚上整條河是彩色的。' },
    { id: 'tsutenkaku', n: '新世界・通天閣', short: '通天閣', k: 'deck', zone: 'shinsekai', h: [10, 20], c: 60, look: 'harukas', tags: ['view', 'local', 'walk'], desc: '滿街招牌的盡頭立著一座鐵塔，塔頂的燈會換顏色。' },
    { id: 'umedasky', n: '梅田藍天大廈', k: 'deck', zone: 'umedasky', h: [9.5, 22.5], c: 150, look: 'osakajo', tags: ['view'], desc: '兩棟樓在頂上連起來，中間是一個圓形的露天展望台。' },
    { id: 'osakaeki', n: '大阪站', k: 'landmark', zone: 'osakaeki', tags: ['view', 'shop'], desc: '很大的屋頂蓋住整個車站，旁邊的樓頂有一座紅色的摩天輪。' },
    { id: 'nakanoshima', n: '中之島', k: 'park', zone: 'naka_4', h: [0, 24], tags: ['walk', 'quiet', 'history', 'view'], desc: '兩條河中間的小島，有紅磚的公會堂和一片玫瑰園。' },
    { id: 'tempozan', n: '天保山', k: 'view', zone: 'tempozan', h: [0, 24], tags: ['view', 'walk'], desc: '海邊一座很大的摩天輪，旁邊是紅藍相間的水族館。' },
    { id: 'harukas', n: '阿倍野的高樓', k: 'deck', zone: 'harukas', h: [9, 22], c: 180, look: 'tsutenkaku', tags: ['view'], desc: '三段往上收的玻璃高樓，是這座城市最高的地方。' },
    { id: 'shitennoji', n: '四天王寺', k: 'landmark', zone: 'shitennoji', h: [8.5, 16.5], tags: ['history', 'quiet'], desc: '中門、五重塔、金堂、講堂從南到北排成一直線。' },
    { id: 'sumiyoshi', n: '住吉大社', k: 'landmark', zone: 'sumiyoshi', h: [6, 17], tags: ['history', 'quiet', 'walk'], desc: '一座拱得很高的橋，過了橋是一間接一間的朱紅社殿。' },
    { id: 'shinsaibashi', n: '心齋橋筋', k: 'street', lp: [-140, 230], street: [[-140, 30], [-140, 430]], tags: ['walk', 'shop'], desc: '很長的拱廊商店街，一路走到戎橋。' },
    { id: 'kuromon', n: '黑門市場', k: 'street', lp: [140, 440], street: [[140, 310], [140, 570]], tags: ['walk', 'shop', 'local'], desc: '拱廊底下賣魚、賣水果、賣烤扇貝。' },
    { id: 'tenjinbashi', n: '天神橋筋', k: 'street', lp: [140, -610], street: [[140, -810], [140, -410]], tags: ['walk', 'shop', 'local'], desc: '號稱最長的商店街。' },
    { id: 'm_umeda', n: '梅田站', k: 'metro', lp: [-280, -540] }, { id: 'm_yodoyabashi', n: '淀屋橋站', k: 'metro', lp: [-280, -260] }, { id: 'm_honmachi', n: '本町站', k: 'metro', lp: [-280, 20] }, { id: 'm_shinsaibashi', n: '心齋橋站', k: 'metro', lp: [-280, 300] }, { id: 'm_namba', n: '難波站', k: 'metro', lp: [-280, 580] }, { id: 'm_tennoji', n: '天王寺站', k: 'metro', lp: [280, 860] },
    { id: 'm_temma', n: '天滿橋站', k: 'metro', lp: [280, -260] }, { id: 'm_tanimachi4', n: '谷町四丁目站', k: 'metro', lp: [280, 20] }, { id: 'm_shitennoji', n: '四天王寺前站', k: 'metro', lp: [280, 580] },
    { id: 'm_osakako', n: '大阪港站', k: 'metro', lp: [-980, 20] }, { id: 'm_bentencho', n: '弁天町站', k: 'metro', lp: [-700, 20] }, { id: 'm_morinomiya', n: '森之宮站', k: 'metro', lp: [1120, 20] }
  ]);

  /* ───────── 奈良：東大寺（南大門、大佛殿、二月堂）、若草山、興福寺五重塔與猿澤池、春日大社的石燈籠參道、飛火野與浮見堂、平城宮跡、藥師寺雙塔、奈良町、到處都是鹿 ───────── */
  var NGM = [770, -430, 56, 96, 20], NGY = 0.15 + hillY(NGM, 770, -430) + 0.25, naraLn = [];
  [[752.6, -439.4], [752.6, -420.6], [757, -439.4], [757, -420.6]].forEach(function (q) { naraLn.push({ t: 'box', q: [q[0] - 0.4, q[1] - 0.4, q[0] + 0.4, q[1] + 0.4], y0: NGY - 14, y1: NGY - 0.4, o: { c: [110, 86, 66], noMap: true }, keep: false }); });
  var nara = {
    id: 'nara', name: '奈良', en: 'NARA', country: '日本', lat: 34.69, lng: 135.83, tz: 9, poles: true, flora: [null, 'sakura', 'pine', 'momiji'],
    neon: [{ axis: 'x', at: -420, from: -120, to: 440 }], arcades: [{ a: [-420, -110], b: [-420, 150], w: 9.4 }, { a: [-420, 170], b: [-420, 430], w: 9.4 }],
    admin: [['奈良公園', '東大寺、興福寺、春日大社、若草山', 200, ['東大寺', '二月堂', '興福寺', '猿澤池', '春日大社', '飛火野', '浮見堂', '若草山']], ['奈良町', '町家、格子門', 90, ['奈良町']], ['車站前', '東向商店街、餅飯殿', 80, ['東向商店街']], ['西之京', '藥師寺', 60, ['藥師寺']], ['佐紀', '平城宮跡', 70, ['平城宮跡']], ['高畑', '', 30, []], ['北町', '', 30, []]],
    note: '這一版是壓縮還原：西邊是車站和商店街，往東走進奈良公園，依序是興福寺和猿澤池、東大寺、若草山和春日大社；南邊是奈良町，最西邊是平城宮跡和藥師寺。鹿只是站在草地上，不會走、也不能餵；大佛在殿裡，沒有做出來。法隆寺、吉野都在城外，沒有建。價錢是虛擬貨幣，不是日圓。',
    meet: '黃昏在猿澤池邊會合', currency: '¥', seed: 20261223, hScale: 0.7, fallbackDistrict: 'jutaku', outerLow: true, outerHills: [[1800, -100, 560, 1500, 190, 620], [-1900, 0, 520, 1500, 150, 480], [0, -1750, 1400, 520, 80, 360]],
    bounds: { x0: -1120, x1: 1120, z0: -960, z1: 960 }, outer: 2200,
    warp: { rot: 0.0, a1: 6, l1: 1200, p1: 0.3, a2: 3, l2: 500, m2: 900, p2: 0.4, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 },
    roadW: { ave: 20, st: 12, lane: 6.5, ped: 11 },
    water: [], riverPath: [],
    regions: [{ id: 'city',
      xs: [L(-1120, 'st'), L(-980, 'lane'), L(-840, 'st'), L(-700, 'lane'), L(-560, 'ave', '安良木之道'), L(-420, 'lane', '東向商店街'), L(-280, 'st', '小西通'), L(-140, 'lane'), L(0, 'st', '縣廳東'), L(140, 'lane'), L(280, 'lane'), L(420, 'lane'), L(560, 'st'), L(700, 'lane'), L(840, 'st'), L(980, 'lane'), L(1120, 'st')],
      zs: [L(-960, 'st'), L(-820, 'lane'), L(-680, 'st'), L(-540, 'lane'), L(-400, 'st', '一條通'), L(-260, 'lane'), L(-120, 'ave', '登大路'), L(20, 'lane'), L(160, 'st', '三條通'), L(300, 'lane'), L(440, 'st'), L(580, 'lane', '奈良町'), L(720, 'st'), L(860, 'lane'), L(960, 'st')] }],
    over: [{ axis: 'x', at: -420, from: -120, to: 440, cls: 'ped', name: '東向商店街' }],
    commercial: [{ axis: 'x', at: -420, from: -120, to: 440 }, { axis: 'z', at: 160, from: -700, to: 0 }, { axis: 'z', at: -120, from: -700, to: 0 }, { axis: 'x', at: -560, from: -120, to: 440 }, { axis: 'z', at: 580, from: -280, to: 280 }, { axis: 'z', at: 440, from: -420, to: 280 }, { axis: 'x', at: 0, from: 300, to: 720 }],
    leafy: [{ axis: 'z', at: -120, from: 0, to: 560 }],
    links: [],
    plan: { views: ['todaiji', 'kofukuji', 'kasuga', 'wakakusa', 'sarusawa'], rainViews: ['cafe_kissa', 'tea'], firstView: 'todaiji', night: ['sarusawa', 'naramachi', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'kofukuji' },
    climate: { temp: { winter: [0, 9], spring: [8, 19], summer: [23, 33], autumn: [11, 21] }, wx: WX_JP },
    home: { look: [200, 0, -100], pos: [-500, 1500, 2100], fov: 30 },
    metro: [{ id: 'K', name: '近鐵奈良線', color: '#C86A6A', stops: ['m_saidaiji', 'm_shinomiya', 'm_kintetsu'] }, { id: 'J', name: 'JR 線', color: '#7FB894', stops: ['m_jr', 'm_kyobate'] }],
    zones: [
      { id: 'todaiji', type: 'scene', rect: [280, -680, 840, -120], scene: {
        items: [{ t: 'strip', pts: [[560, -142], [560, -340]], w: 9, c: [200, 194, 182] }, { t: 'hall', q: [540, -206, 580, -178], o: { h: 15, dbl: true, c: [124, 98, 76], rc: [86, 90, 96], open: true, noMap: true, bay: 6.6 } },
          { t: 'lake', e: [650, -300, 24, 16, 0], kinds: ['pine', 'sakura', 'momiji'], gap: 0.3 }, { t: 'hall', q: [532, -354, 588, -342], o: { h: 8, c: [206, 76, 58], rc: [86, 90, 96], open: true, noMap: true, bay: 7, noPlq: true } },
          { t: 'wall', q: [470, -348, 528, -348], h: 3.8, c: [236, 230, 216], cap: [86, 90, 96] }, { t: 'wall', q: [592, -348, 650, -348], h: 3.8, c: [236, 230, 216], cap: [86, 90, 96] }, { t: 'wall', q: [470, -474, 470, -348], h: 3.8, c: [236, 230, 216], cap: [86, 90, 96] }, { t: 'wall', q: [650, -474, 650, -348], h: 3.8, c: [236, 230, 216], cap: [86, 90, 96] },
          { t: 'box', q: [474, -470, 646, -352], y0: 0.15, y1: 0.18, o: { c: [226, 222, 208], cr: [226, 222, 208], noMap: true }, keep: false },
          { t: 'hall', q: [510, -476, 610, -420], o: { h: 24, dbl: true, c: [236, 230, 216], rc: [84, 88, 96], base: [2.4, 1.2], bay: 7.2, porch: 's', pd: 3.4 } },
          { t: 'lathe', at: [560, -398], prof: [[0.9, 0.15], [0.9, 0.8], [0.4, 0.9], [0.4, 2.2], [1.3, 2.5], [1.3, 3.8], [1.6, 4.1], [0.05, 4.9]], seg: 8, o: { c: [96, 120, 110] }, keep: false },
          { t: 'hill', e: NGM, top: 13, trees: 110, kinds: ['cedar', 'momiji', null, 'sakura'], up: [[690, -400], [715, -410], [740, -424], [758, -428]], upw: 3, stairs: 1 }, { t: 'lathe', at: [770, -430], prof: [[16.5, NGY - 12], [13.3, NGY - 0.2]], seg: 20, o: { c: [150, 146, 138], st: 'stone' }, keep: false },
          { t: 'hall', q: [762, -438, 778, -422], y: NGY, o: { h: 7, dbl: true, c: [124, 98, 76], rc: [86, 90, 96], noPlq: true, bay: 5 } }, { t: 'box', q: [751.6, -440.4, 762, -419.6], y0: NGY - 0.4, y1: NGY, o: { c: [150, 116, 84], cr: [176, 140, 100], noMap: true } }, { t: 'beam', a: [751.8, NGY + 1, -440.2], b: [751.8, NGY + 1, -419.8], w: 0.2, c: [110, 86, 66] }, { t: 'lmglow', at: [770, -430], r: 10.5, y: NGY + 2.6, n: 12, size: 2.6, c: [255, 210, 150] }]
          .concat(naraLn, [{ t: 'row', a: [694, -396], b: [736, -418], lantern: 1, gap: 7 }, { t: 'row', a: [548, -150], b: [548, -330], lantern: 1, gap: 30 }, { t: 'row', a: [572, -150], b: [572, -330], lantern: 1, gap: 30 },
          { t: 'deer', at: [440, -240], n: 18, r: 64 }, { t: 'deer', at: [660, -210], n: 12, r: 40, seed: 1 }, { t: 'deer', at: [600, -280], n: 8, r: 26, seed: 2 }, { t: 'deer', at: [520, -160], n: 6, r: 18, seed: 3 }]),
        paths: [[560, -142, 560, -172], [560, -172, 560, -212], [560, -212, 560, -336], [560, -336, 560, -360], [560, -360, 560, -382], [560, -382, 540, -410], [560, -212, 690, -250], [690, -250, 690, -400]],
        pw: 0, hub: [560, -212], pos: [560, -446], top: 40, spots: [[560, -382], [540, -410], [758, -428], [690, -250], [560, -212]], gates: [['S', 560, 560, -142]], trees: { n: 280, kinds: ['pine', null, 'sakura', 'momiji', 'cedar'] } } },
      { id: 'wakakusa', type: 'scene', rect: [840, -680, 1120, -120], scene: {
        items: [{ t: 'hill', e: [985, -400, 128, 255, 60], top: 8, c: [150, 170, 120], trees: 16, kinds: ['pine', 'sakura'], up: [[866, -400], [900, -404], [940, -396], [985, -400]], upw: 2.6 },
          { t: 'row', a: [860, -620], b: [860, -430], kind: 'sakura', gap: 13 }, { t: 'row', a: [860, -370], b: [860, -180], kind: 'sakura', gap: 13 }, { t: 'deer', at: [912, -400], n: 16, r: 44 }, { t: 'deer', at: [940, -290], n: 10, r: 36, seed: 1 }, { t: 'deer', at: [930, -520], n: 8, r: 30, seed: 2 }],
        paths: [[856, -400, 866, -400]], pw: 0, hub: [866, -400], pos: [985, -400], top: 66, spots: [[985, -400], [866, -400]], gates: [['W', -400, 856, -400]] } },
      { id: 'kofukuji', type: 'scene', rect: [0, -120, 280, 160], scene: {
        items: [{ t: 'pagoda', at: [222, 40], r: 4.8, n: 5, o: { seg: 4, c: [110, 90, 72], rc: [84, 88, 94], fh: 6.6, taper: 0.06, eave: 2.3 } }, { t: 'hall', q: [198, -34, 246, -6], o: { h: 8, c: [236, 230, 216], rc: [84, 88, 94], base: [1, 0.5], bay: 5.2 } },
          { t: 'hall', q: [88, -72, 152, -36], o: { h: 11, dbl: true, c: [196, 70, 58], rc: [84, 88, 94], base: [1.6, 0.8], bay: 5.6, porch: 's', pd: 3 } }, { t: 'pav', at: [50, 62], r: 7, n: 8, rc: [110, 84, 64] }, { t: 'pav', at: [40, -60], r: 6, n: 8, rc: [110, 84, 64] },
          { t: 'row', a: [110, 100], b: [110, 140], kind: 'pine', gap: 12 }, { t: 'row', a: [170, 100], b: [170, 140], kind: 'pine', gap: 12 }, { t: 'deer', at: [150, 96], n: 14, r: 44 }, { t: 'deer', at: [70, 10], n: 8, r: 24, seed: 1 }],
        paths: [[140, 146, 140, 60], [140, 60, 200, 60], [140, 60, 140, -20], [140, 60, 72, 62], [170, -98, 170, -20], [170, -20, 140, -20]], pw: 3, hub: [140, 60], pos: [222, 40], top: 50, spots: [[200, 60], [140, -20], [72, 62], [140, 60]], gates: [['S', 140, 140, 146], ['N', 170, 170, -98]], trees: { n: 70, kinds: ['pine', 'pine', null, 'sakura'] } } },
      { id: 'sarusawa', type: 'scene', rect: [0, 160, 280, 300], scene: {
        items: [{ t: 'lake', e: [140, 240, 60, 34, 0], kinds: ['willow', 'willow', 'sakura'], gap: 0.2 }, { t: 'row', a: [60, 189], b: [220, 189], bench: 1, gap: 20 }, { t: 'row', a: [40, 180], b: [240, 180], lamp: 1, gap: 40 }, { t: 'deer', at: [50, 196], n: 5, r: 12 }, { t: 'rock', at: [150, 236], r: 1.3, h: 0.7, n: 2 }],
        paths: [[20, 184, 140, 184], [140, 184, 260, 184]], pw: 3, hub: [140, 184], pos: [140, 240], top: 3, spots: [[140, 184], [20, 184], [260, 184]], gates: [['W', 184, 20, 184], ['E', 184, 260, 184]] } },
      { id: 'kasuga', type: 'scene', rect: [560, 160, 1120, 580], scene: {
        items: [{ t: 'hill', e: [990, 370, 112, 196, 52], trees: 640, kinds: ['cedar', null, 'cedar', null] }, { t: 'torii', at: [600, 370], ax: 'x', s: 1.9 }, { t: 'torii', at: [764, 370], ax: 'x', s: 1.3 },
          { t: 'row', a: [614, 363.5], b: [756, 363.5], lantern: 1, gap: 6.5 }, { t: 'row', a: [614, 376.5], b: [756, 376.5], lantern: 1, gap: 6.5 }, { t: 'row', a: [772, 364], b: [800, 364], lantern: 1, gap: 4.5 }, { t: 'row', a: [772, 376], b: [800, 376], lantern: 1, gap: 4.5 },
          { t: 'hall', q: [806, 358, 820, 382], o: { h: 8, dbl: true, c: [206, 76, 58], rc: [110, 84, 64], open: true, noMap: true, bay: 7.6 } }, { t: 'wall', q: [820, 340, 820, 356], h: 3.4, c: [206, 76, 58], cap: [110, 84, 64] }, { t: 'wall', q: [820, 384, 820, 400], h: 3.4, c: [206, 76, 58], cap: [110, 84, 64] }, { t: 'wall', q: [820, 340, 876, 340], h: 3.4, c: [206, 76, 58], cap: [110, 84, 64] }, { t: 'wall', q: [820, 400, 876, 400], h: 3.4, c: [206, 76, 58], cap: [110, 84, 64] },
          { t: 'hall', q: [842, 354, 872, 386], o: { h: 7, gab: true, c: [206, 76, 58], rc: [110, 84, 64], base: [1, 0.5], bay: 4.6 } }, { t: 'lmglow', at: [832, 370], r: 8, y: 3, n: 12, size: 2.4, c: [255, 210, 130] },
          { t: 'deer', at: [690, 340], n: 12, r: 22 }, { t: 'deer', at: [700, 404], n: 10, r: 22, seed: 1 }, { t: 'deer', at: [620, 300], n: 8, r: 30, seed: 2 }],
        paths: [[576, 370, 640, 370], [640, 370, 800, 370], [800, 370, 830, 370]], pw: 3.4, hub: [640, 370], pos: [856, 370], top: 16, spots: [[830, 370], [640, 370], [800, 370]], gates: [['W', 370, 576, 370]], trees: { n: 560, kinds: ['cedar', null, 'pine', null, 'momiji'] } } },
      { id: 'tobihino', type: 'scene', rect: [280, 160, 560, 580], scene: {
        items: [{ t: 'tree', at: [440, 300], h: 13, r: 7 }, { t: 'deer', at: [420, 300], n: 64, r: 92 }, { t: 'deer', at: [330, 420], n: 8, r: 24, seed: 1 },
          { t: 'lake', e: [420, 490, 56, 36, 0], kinds: ['sakura', 'willow', 'momiji'], gap: 0.22 }, { t: 'isle', at: [420, 488], r: 6.4, pav: 6, pr: 4.4, trees: 0, rc: [110, 84, 64] }, { t: 'bridge', at: [420, 512], len: 30, w: 3, ax: 'z', arc: 0.5 }],
        paths: [[420, 176, 400, 260], [400, 260, 400, 400], [400, 400, 350, 470], [350, 470, 350, 540], [350, 540, 420, 540], [420, 540, 420, 500]], pw: 2.6, hub: [400, 260], pos: [420, 488], top: 8, spots: [[400, 260], [400, 400], [420, 500], [420, 540]], gates: [['N', 420, 420, 176], ['S', 350, 350, 540]], trees: { n: 60, kinds: [null, 'pine', 'sakura', null] } } },
      { id: 'heijo', type: 'scene', rect: [-1120, -680, -560, -120], scene: {
        items: [{ t: 'strip', pts: [[-840, -190], [-840, -576]], w: 14, c: [222, 216, 202] }, { t: 'hall', q: [-866, -178, -814, -156], o: { h: 10, dbl: true, c: [206, 76, 58], rc: [86, 90, 96], open: true, noMap: true, bay: 7.4 } },
          { t: 'wall', q: [-960, -167, -870, -167], h: 4, c: [236, 230, 216], cap: [86, 90, 96] }, { t: 'wall', q: [-810, -167, -720, -167], h: 4, c: [236, 230, 216], cap: [86, 90, 96] },
          { t: 'hall', q: [-872, -626, -808, -584], o: { h: 13, dbl: true, c: [206, 76, 58], rc: [86, 90, 96], base: [2.4, 1.2], bay: 6.4, porch: 's', pd: 3 } }, { t: 'lake', e: [-650, -290, 26, 18, 0.3], kinds: ['pine', 'sakura'], gap: 0.3 },
          { t: 'rail', a: [-1104, -360], b: [-584, -360], y: 5, cars: 4, c: [150, 60, 60], pos: 0.3 }],
        paths: [[-840, -142, -840, -150], [-840, -150, -840, -190], [-840, -190, -840, -400], [-840, -400, -840, -572], [-840, -400, -700, -320]], pw: 0, hub: [-840, -190], pos: [-840, -600], top: 24, spots: [[-840, -572], [-700, -320], [-840, -190], [-840, -400]], gates: [['S', -840, -840, -142]], trees: { n: 80, kinds: ['pine', null, 'sakura'] } } },
      { id: 'yakushiji', type: 'scene', rect: [-1120, 440, -840, 720], scene: {
        items: [{ t: 'hall', q: [-1012, 520, -948, 552], o: { h: 9, dbl: true, c: [206, 76, 58], rc: [86, 90, 96], base: [1.4, 0.7], bay: 5.4 } }, { t: 'hall', q: [-1024, 470, -936, 496], o: { h: 9, c: [206, 76, 58], rc: [86, 90, 96], base: [1, 0.5], bay: 5.4, noPlq: true } },
          { t: 'pagoda', at: [-938, 604], r: 3.8, n: 6, o: { seg: 4, c: [110, 90, 72], rc: [84, 88, 94], fh: 3.4, taper: 0.05, eave: 2.2, lit: false } }, { t: 'pagoda', at: [-1022, 604], r: 3.8, n: 6, o: { seg: 4, c: [206, 76, 58], rc: [84, 88, 94], fh: 3.4, taper: 0.05, eave: 2.2 } },
          { t: 'hall', q: [-996, 650, -964, 662], o: { h: 7, c: [206, 76, 58], rc: [86, 90, 96], open: true, noMap: true, bay: 6.4, noPlq: true } }, { t: 'wall', q: [-1050, 656, -1000, 656], h: 3.4, c: [206, 76, 58], cap: [86, 90, 96] }, { t: 'wall', q: [-960, 656, -910, 656], h: 3.4, c: [206, 76, 58], cap: [86, 90, 96] }],
        paths: [[-980, 704, -980, 670], [-980, 670, -980, 640], [-980, 640, -980, 604], [-980, 604, -980, 562]], pw: 2.8, hub: [-980, 640], pos: [-980, 600], top: 30, spots: [[-980, 604], [-980, 562], [-980, 640]], gates: [['S', -980, -980, 704]], trees: { n: 70, kinds: ['pine', 'sakura', null] } } }
    ],
    districts: {
      ekimae: { name: '車站前', typo: [['mid', 0.45], ['zakkyo', 0.3], ['machiya', 0.25]], floors: [3, 6], tower: [8, 10] },
      naramachi: { name: '奈良町', typo: [['machiya', 0.8], ['jphouse', 0.2]], floors: [2, 2], tower: [8, 9] },
      kitamachi: { name: '北町', typo: [['machiya', 0.4], ['jphouse', 0.6]], floors: [2, 3], tower: [8, 9] },
      jutaku: { name: '住宅區', typo: [['jphouse', 0.7], ['machiya', 0.15], ['mid', 0.15]], floors: [2, 4], tower: [8, 9] }
    },
    district: function (x, z) {
      if (x >= -700 && x < 0 && z >= -260 && z < 300) return 'ekimae';
      if (x >= -420 && x < 420 && z >= 300 && z < 860) return 'naramachi';
      if (z < -260 && x >= -560 && x < 280) return 'kitamachi';
      return 'jutaku';
    },
    pois: []
  };
  nara.pois = jpPois(nara, {
    inn: { n: '奈良町・町家民宿', short: '町家民宿', near: [140, 440], desc: '格子門的老町家，早上聽得到鹿叫。' }, teishoku: { n: '茶粥的早餐', near: [0, 440], desc: '用焙茶煮的粥，配奈良漬。' }, sushi: { n: '柿葉壽司老舖', near: [-420, 90], desc: '一塊一塊用柿子葉包起來的壽司。' },
    izakaya: { n: '奈良町・小料理屋', near: [-140, 580] }, yoshoku: { n: '車站前・洋食屋', near: [-560, 90] }, noodle: { n: '三條通・素麵', near: [-280, 160], desc: '很細的三輪素麵，冬天吃熱的。' }, cafe_kissa: { n: '東向・純喫茶', near: [-420, -50] }, cafe_cat: { n: '奈良町・貓咖啡', near: [-140, 440] },
    cafe_view: { n: '猿澤池畔咖啡', near: [0, 230], desc: '窗外是池子和五重塔。' }, cafe_book: { n: '奈良町・書店咖啡', near: [140, 580] }, dessert: { n: '現搗麻糬舖', near: [-420, 160], desc: '兩個人一邊吆喝一邊搗，搗好的艾草麻糬還是熱的。' }, tea: { n: '奈良町・茶房', near: [0, 580] },
    snack: { n: '餅飯殿商店街', near: [-420, 300], street: [[-420, 170], [-420, 430]], desc: '拱廊底下的麻糬、可樂餅、醬油糰子。' }, bistro: { n: '車站前・立飲', near: [-560, 230] },
    conv1: { n: '日月便利・車站前店', near: [-560, -120] }, conv2: { n: '日月便利・三條通店', near: [-560, 160] }, conv3: { n: '日月便利・奈良町店', near: [0, 650] }, conv4: { n: '日月便利・登大路店', near: [-140, -120] },
    souvenir: { n: '東向・土產店', near: [-420, 20] }, stationery: { n: '奈良墨與毛筆', near: [-140, 160], desc: '墨、毛筆和朱印帳。' }, post: { n: '奈良郵便局', near: [-560, 160] }, dept: { n: '車站前・老牌百貨', near: [-700, 160] }, mall: { n: '車站前商場', near: [-560, 20] }, antique: { n: '奈良町・骨董店', near: [280, 580] }
  }).concat([
    { id: 'todaiji', n: '東大寺', k: 'landmark', zone: 'todaiji', h: [7.5, 17.5], c: 60, tags: ['history', 'walk', 'view'], desc: '穿過很高的南大門，回廊裡面是一座大得不像話的木造大殿；路上到處是鹿。' },
    { id: 'nigatsudo', n: '二月堂', k: 'view', lp: [758, -428], zone: 'todaiji', h: [0, 24], look: 'kofukuji', tags: ['view', 'quiet', 'history'], desc: '沿著掛燈籠的石階走上去，架在山坡上的舞台看得到整個盆地。' },
    { id: 'wakakusa', n: '若草山', k: 'view', zone: 'wakakusa', h: [9, 17], c: 15, look: 'kofukuji', tags: ['view', 'walk', 'quiet'], desc: '一整座只長草的山，鹿在坡上吃草。' },
    { id: 'kofukuji', n: '興福寺・五重塔', short: '興福寺', k: 'landmark', zone: 'kofukuji', h: [0, 24], tags: ['history', 'walk'], desc: '五重塔、東金堂和朱紅的中金堂，草地上都是鹿。' },
    { id: 'sarusawa', n: '猿澤池', k: 'view', zone: 'sarusawa', h: [0, 24], look: 'kofukuji', tags: ['view', 'quiet', 'walk'], desc: '柳樹圍著的池子，池面映著五重塔。' },
    { id: 'kasuga', n: '春日大社', k: 'landmark', zone: 'kasuga', h: [6.5, 17], tags: ['history', 'quiet', 'walk'], desc: '很深的森林裡，參道兩邊排滿了石燈籠，走到底是朱紅的迴廊。' },
    { id: 'tobihino', n: '飛火野・浮見堂', short: '飛火野', k: 'park', zone: 'tobihino', h: [0, 24], tags: ['walk', 'quiet', 'cute', 'view'], desc: '一大片草地上都是鹿；南邊的池子中間有一座六角的亭子。' },
    { id: 'heijo', n: '平城宮跡', k: 'park', zone: 'heijo', h: [0, 24], tags: ['history', 'walk', 'quiet'], desc: '很空曠的草原上立著朱雀門和大極殿，電車從中間穿過去。' },
    { id: 'yakushiji', n: '藥師寺', k: 'landmark', zone: 'yakushiji', h: [8.5, 17], c: 80, tags: ['history', 'quiet'], desc: '金堂前面一左一右兩座塔，一座是木頭的顏色，一座是朱紅的。' },
    { id: 'naramachi', n: '奈良町', k: 'street', lp: [0, 580], street: [[-270, 580], [270, 580]], tags: ['walk', 'history', 'local'], desc: '格子門的町家，門口掛著一串紅色的身代猿。' },
    { id: 'higashimuki', n: '東向商店街', k: 'street', lp: [-420, 20], street: [[-420, -110], [-420, 150]], tags: ['walk', 'shop'], desc: '有拱廊的商店街，一路走到三條通。' },
    { id: 'm_saidaiji', n: '大和西大寺站', k: 'metro', lp: [-1120, -120] }, { id: 'm_shinomiya', n: '新大宮站', k: 'metro', lp: [-840, -120] }, { id: 'm_kintetsu', n: '近鐵奈良站', k: 'metro', lp: [-420, -120] }, { id: 'm_jr', n: 'JR 奈良站', k: 'metro', lp: [-700, 160] }, { id: 'm_kyobate', n: '京終站', k: 'metro', lp: [-420, 720] }
  ]);

  /* ── 日本其餘城市共用：格線、幾種街區、城市底稿、停在岸邊的船 ── */
  var JP_DIST = {
    center: { name: '市中心', typo: [['tower', 0.45], ['zakkyo', 0.35], ['mid', 0.2]], floors: [7, 11], tower: [18, 34], big: true },
    sakariba: { name: '繁華街', typo: [['zakkyo', 0.8], ['mid', 0.2]], floors: [5, 9], tower: [12, 16] },
    machi: { name: '老街', typo: [['machiya', 0.6], ['jphouse', 0.4]], floors: [2, 3], tower: [8, 9] },
    jutaku: { name: '住宅區', typo: [['jphouse', 0.65], ['mid', 0.2], ['slabs', 0.15]], floors: [2, 5], tower: [9, 12] },
    yamate: { name: '山手', typo: [['jphouse', 0.7], ['perim', 0.3]], floors: [2, 4], tower: [8, 10] },
    bay: { name: '港邊', typo: [['slabs', 0.4], ['tower', 0.3], ['mid', 0.3]], floors: [5, 10], tower: [20, 36] }
  };
  function jpGrid(a, b, named) { var out = [], v, i = 0; for (v = a; v <= b; v += 140, i++) { var q = (named || {})[v]; out.push(q ? [v, q[0], q[1]] : [v, v === a || v === b ? 'st' : i % 2 ? 'lane' : 'st']); } return out; }
  function jpCity(o) {
    var d = { country: '日本', tz: 9, poles: true, currency: '¥', hScale: 0.72, fallbackDistrict: 'jutaku', outer: 2300, roadW: { ave: 24, st: 13, lane: 7, ped: 11 }, water: [], riverPath: [], links: [], leafy: [], over: [], neon: [], flora: [null, 'ginkgo', 'sakura', null],
      warp: { rot: 0, a1: 6, l1: 1200, p1: 0.5, a2: 3, l2: 480, m2: 900, p2: 0.2, b1: 0, n1: 860, q1: 0, b2: 0, n2: 370, o2: 720, q2: 0 }, climate: { temp: { winter: [2, 10], spring: [9, 19], summer: [24, 32], autumn: [13, 22] }, wx: WX_JP }, districts: {}, pois: [] }, k, R2 = o.rects || [];
    for (k in JP_DIST) d.districts[k] = JP_DIST[k];
    for (k in o) if (k !== 'districts' && k !== 'rects' && k !== 'xs' && k !== 'zs') d[k] = o[k];
    for (k in (o.districts || {})) d.districts[k] = o.districts[k];
    d.district = o.district || function (x, z) { for (var i = 0; i < R2.length; i++) if (x >= R2[i][0] && z >= R2[i][1] && x < R2[i][2] && z < R2[i][3]) return R2[i][4]; return d.fallbackDistrict; };
    d.regions = [{ id: 'city', xs: o.xs.map(function (q) { return L(q[0], q[1], q[2]); }), zs: o.zs.map(function (q) { return L(q[0], q[1], q[2]); }) }];
    d.bounds = { x0: o.xs[0][0], x1: o.xs[o.xs.length - 1][0], z0: o.zs[0][0], z1: o.zs[o.zs.length - 1][0] };
    return d;
  }
  function jpShip(x0, z0, x1, z1, hull, funnel) { var ax = (x1 - x0) > (z1 - z0), m = ax ? (z1 - z0) : (x1 - x0), ix = ax ? (x1 - x0) * 0.16 : m * 0.16, iz = ax ? m * 0.16 : (z1 - z0) * 0.16, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    return [{ t: 'box', q: [x0, z0, x1, z1], y0: 0.1, y1: 7, o: { c: hull || [236, 236, 232], cr: [200, 190, 170], noMap: true }, keep: false }, { t: 'box', q: [x0 + ix, z0 + iz, x1 - ix, z1 - iz], y0: 7, y1: 13, o: { c: [240, 240, 236], st: 'res', cl: 'res', seed: 3, noMap: true }, keep: false }, { t: 'lathe', at: [cx, cz], prof: [[m * 0.14, 13], [m * 0.12, 19]], seg: 8, o: { c: funnel || [206, 70, 56] }, keep: false }]; }
  /* 城外的山某一點的高度（跟產生器 outerHills 的公式一樣） */
  function outerY(e, x, z) { var dx = (x - e[0]) / (e[2] * 0.4), dz = (z - e[1]) / (e[3] * 0.4); return Math.max(0, e[4] * Math.exp(-(dx * dx + dz * dz) / 2) * (0.85 + 0.15 * Math.sin(x * 0.011 + e[1] * 0.3) * Math.cos(z * 0.013 + e[0] * 0.3)) - e[4] * 0.045); }
  function jpRBox(x, z, hl, hw, y0, y1, rot, o) { return { t: 'frust', at: [x, z], a: [hl, hw], b: [hl, hw], y0: y0, y1: y1, rot: rot, o: o }; }
  /* 沿著一串點放的矮牆（每一段是一個轉了角度的方塊） */
  function jpWallPts(pts, h, w, o) { var out = [], k; for (k = 0; k + 1 < pts.length; k++) { var a = pts[k], b = pts[k + 1]; out.push(jpRBox((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + w * 0.3, w / 2, 0.15, 0.15 + h, Math.atan2(b[1] - a[1], b[0] - a[0]), o)); } return out; }
  function zoneOf(def, id) { return def.zones.filter(function (z) { return z.id === id; })[0]; }
  /* 斜張橋（遠景）：兩座 H 形的塔、橋面、扇形的鋼索 */
  function jpCableBridge(x0, x1, z, yd, ht, c) { var out = [], L = x1 - x0, W = 14, C = c || [236, 236, 232];
    out.push({ t: 'box', q: [x0, z - W, x1, z + W], y0: yd, y1: yd + 3.5, o: { c: [176, 182, 190], cr: [120, 124, 130], noMap: true }, keep: false });
    [x0 + L * 0.3, x0 + L * 0.7].forEach(function (tx) { [-W - 2, W + 2].forEach(function (dz) { out.push({ t: 'box', q: [tx - 3, z + dz - 3, tx + 3, z + dz + 3], y0: 0, y1: ht, o: { c: C, cr: C, noMap: true }, keep: false }); });
      out.push({ t: 'box', q: [tx - 2.4, z - W - 2, tx + 2.4, z + W + 2], y0: ht - 8, y1: ht - 3, o: { c: C, cr: C, noMap: true }, keep: false }, { t: 'box', q: [tx - 2.4, z - W - 2, tx + 2.4, z + W + 2], y0: yd - 6, y1: yd - 1, o: { c: C, cr: C, noMap: true }, keep: false }, { t: 'glow', at: [tx, z], y: ht + 2, size: -8, c: [255, 90, 80], cl: 5 });
      for (var k = 1; k <= 5; k++) [-1, 1].forEach(function (sd) { [-W, W].forEach(function (dz) { out.push({ t: 'beam', a: [tx, ht - 6 - k * 10, z + dz], b: [tx + sd * L * 0.052 * k, yd + 3.5, z + dz], w: 0.5, c: C }); }); }); });
    [x0 + 6, x1 - 6].forEach(function (px) { out.push({ t: 'box', q: [px - 4, z - W, px + 4, z + W], y0: 0, y1: yd, o: { c: [186, 186, 182], noMap: true }, keep: false }); });
    return out; }
  /* 貨櫃碼頭的門式吊車（遠景）：四條腿、伸到海上的長臂 */
  function jpCrane(x, z, ax, c) { var C = c || [206, 70, 56], out = [], L = [[-9, -7], [9, -7], [-9, 7], [9, 7]], S = { c: C, cr: C, noMap: true };
    L.forEach(function (q) { var px = ax === 'x' ? x + q[1] : x + q[0], pz = ax === 'x' ? z + q[0] : z + q[1]; out.push({ t: 'box', q: [px - 0.8, pz - 0.8, px + 0.8, pz + 0.8], y0: 0.1, y1: 38, o: S, keep: false }); });
    out.push({ t: 'box', q: ax === 'x' ? [x - 34, z - 2, x + 22, z + 2] : [x - 2, z - 34, x + 2, z + 22], y0: 38, y1: 41, o: S, keep: false }, { t: 'box', q: [x - 2.4, z - 2.4, x + 2.4, z + 2.4], y0: 41, y1: 52, o: S, keep: false },
      { t: 'beam', a: [x, 52, z], b: ax === 'x' ? [x - 32, 41, z] : [x, 41, z - 32], w: 0.5, c: C }, { t: 'beam', a: [x, 52, z], b: ax === 'x' ? [x + 20, 41, z] : [x, 41, z + 20], w: 0.5, c: C }, { t: 'glow', at: [x, z], y: 53, size: -6, c: [255, 90, 80], cl: 5 });
    return out; }
  function jpMetro(list) { return list.map(function (q) { return { id: q[0], n: q[1], k: 'metro', lp: [q[2], q[3]] }; }); }

  /* ───────── 橫濱：港未來的高樓、摩天輪與紅磚倉庫、大棧橋、山下公園與老郵輪、海洋塔、中華街牌樓與關帝廟、元町、三溪園 ───────── */
  var YSK = [1000, 560, 90, 90, 24], YSY = 0.15 + hillY(YSK, 1000, 560) + 0.25;
  var yokohama = jpCity({
    id: 'yokohama', name: '橫濱', en: 'YOKOHAMA', lat: 35.44, lng: 139.64, seed: 20261224, meet: '黃昏在紅磚倉庫前會合',
    xs: jpGrid(-1120, 1120, { '-280': ['ave', '櫻木町通'], '280': ['ave', '馬車道'] }), zs: jpGrid(-820, 860, { '-540': ['ave', '國際大通'], '-260': ['ave', '關內大通'], '20': ['st', '伊勢佐木'] }),
    water: [[-9999, -9999, 9999, -820]], riverPath: [[-1700, -960], [0, -1000], [1700, -960]],
    neon: [{ axis: 'z', at: -400, from: 700, to: 1120, big: 1 }, { axis: 'z', at: 20, from: -140, to: 560 }, { axis: 'x', at: 840, from: -680, to: -260, big: 1 }],
    over: [{ axis: 'z', at: -400, from: 700, to: 1120, cls: 'ped', name: '中華街大通' }, { axis: 'z', at: -120, from: 560, to: 1120, cls: 'ped', name: '元町' }, { axis: 'z', at: 20, from: -140, to: 560, cls: 'ped', name: '伊勢佐木' }],
    commercial: [{ axis: 'z', at: -400, from: 700, to: 1120 }, { axis: 'z', at: -120, from: 560, to: 1120 }, { axis: 'z', at: 20, from: -140, to: 560 }, { axis: 'x', at: 280, from: -540, to: 300 }, { axis: 'z', at: -260, from: -700, to: 560 }, { axis: 'x', at: -280, from: -540, to: 160 }, { axis: 'x', at: 840, from: -680, to: -260 }],
    admin: [['西區', '港未來', 110, ['港未來', '地標大廈']], ['中區', '紅磚倉庫、山下公園、中華街、元町、三溪園', 220, ['紅磚倉庫', '摩天輪', '山下公園', '海洋塔', '中華街', '關帝廟', '元町', '三溪園']], ['神奈川區', '', 40, []], ['南區', '', 40, []], ['磯子區', '', 30, []]],
    note: '這一版是壓縮還原：北邊是海，沿著海從西到東是港未來的高樓、摩天輪和紅磚倉庫、山下公園；往裡走是中華街和元町，東南角是三溪園。船只是停著的，不能搭；拉麵博物館、八景島都沒有建。價錢是虛擬貨幣，不是日圓。',
    rects: [[-700, -540, 280, -260, 'center'], [-1120, -680, -700, -260, 'center'], [-700, -260, -280, 20, 'sakariba'], [-140, -260, 560, 160, 'sakariba'], [560, -680, 1120, -260, 'chuka'], [560, -260, 1120, 300, 'yamate']],
    gates: [{ t: 'pailou', at: [716, -400], ax: 'x', w: 9.8, h: 8 }, { t: 'pailou', at: [908, -400], ax: 'x', w: 9.8, h: 8, c: [206, 60, 50], pc: [40, 110, 90] }, { t: 'pailou', at: [1104, -400], ax: 'x', w: 9.8, h: 8 }, { t: 'torii', at: [578, -120], ax: 'x', w: 9.8, h: 7, c: [236, 236, 232] }, { t: 'torii', at: [1102, -120], ax: 'x', w: 9.8, h: 7, c: [236, 236, 232] }, { t: 'torii', at: [-128, 20], ax: 'x', w: 9.8, h: 7, c: [110, 150, 130] }, { t: 'torii', at: [548, 20], ax: 'x', w: 9.8, h: 7, c: [110, 150, 130] }],
    districts: { chuka: { name: '中華街', typo: [['zakkyo', 0.85], ['mid', 0.15]], floors: [3, 6], tower: [9, 12] } },
    plan: { views: ['mm21', 'akarenga', 'yamashita', 'sankeien', 'kanteibyo'], rainViews: ['cafe_kissa', 'tea'], firstView: 'akarenga', night: ['cosmo', 'chukagai', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'mm21' },
    home: { look: [0, 0, -200], pos: [-600, 1700, 2300], fov: 30 },
    metro: [{ id: 'M', name: '港未來線', color: '#6F9FD0', stops: ['m_yokohama', 'm_mm', 'm_bashamichi', 'm_nihonodori', 'm_motomachi'] }],
    zones: [
      { id: 'mm21', type: 'scene', rect: [-420, -820, 280, -540], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-384, -684, -320, -620], y1: 120, o: { st: 'curtain', cl: 'office', c: [176, 186, 200], seed: 3 } }, { t: 'box', q: [-378, -678, -326, -626], y0: 120, y1: 220, o: { st: 'curtain', cl: 'office', c: [176, 186, 200], seed: 5, noMap: true }, keep: false }, { t: 'box', q: [-370, -670, -334, -634], y0: 220, y1: 296, o: { st: 'curtain', cl: 'office', c: [186, 196, 208], seed: 7, noMap: true }, keep: false }, { t: 'glow', at: [-352, -652], y: 298, size: -8, c: [255, 90, 80], cl: 5 },
          { t: 'box', q: [-284, -694, -242, -640], y1: 172, o: { st: 'curtain', cl: 'office', c: [204, 210, 216], seed: 2 } }, { t: 'box', q: [-222, -704, -184, -652], y1: 138, o: { st: 'curtain', cl: 'office', c: [204, 210, 216], seed: 4 } }, { t: 'box', q: [-164, -712, -130, -664], y1: 106, o: { st: 'curtain', cl: 'office', c: [204, 210, 216], seed: 6 } },
          { t: 'frust', at: [-60, -760], a: [26, 9], b: [3, 9], y0: 0.15, y1: 140, o: { st: 'curtain', cl: 'res', c: [238, 240, 242], seed: 8 } }, { t: 'box', q: [-86, -769, -34, -751], y0: 0.15, y1: 0.4, o: { noMap: true } }, { t: 'box', q: [20, -782, 120, -732], y1: 18, o: { st: 'shop', cl: 'shop', c: [226, 224, 216], seed: 9 } },
          { t: 'disc', at: [180, -772], r: 60, rz: 28, c: [150, 180, 120] }, { t: 'sail', at: [-240, -856], ax: 'x' }, { t: 'row', a: [-400, -802], b: [250, -802], lamp: 1, gap: 38 }, { t: 'row', a: [-90, -640], b: [-90, -580], kind: 'ginkgo', gap: 14 }, { t: 'row', a: [130, -800], b: [250, -800], bench: 1, gap: 20 }],
        paths: [[-100, -562, -100, -600], [-100, -600, -100, -720], [-100, -720, -100, -796], [-100, -796, 100, -796]], pw: 0, hub: [-100, -600], pos: [-352, -652], top: 296, spots: [[-100, -796], [100, -796], [-100, -600]], gates: [['S', -100, -100, -562]] } },
      { id: 'shinko', type: 'scene', rect: [280, -820, 700, -540], scene: { ground: 'walk',
        items: [{ t: 'wheel', at: [372, -690], r: 52, ax: 'x', n: 30 }, { t: 'box', q: [500, -772, 650, -746], y1: 15, o: { st: 'lilong', c: [176, 92, 72], seed: 3, roof: 'gable', rc: [96, 100, 108], rise: 4 } }, { t: 'box', q: [500, -716, 624, -692], y1: 15, o: { st: 'lilong', c: [176, 92, 72], seed: 5, roof: 'gable', rc: [96, 100, 108], rise: 4 } },
          { t: 'box', q: [600, -960, 650, -812], y0: 0, y1: 5, o: { c: [176, 140, 100], cr: [190, 154, 112], noMap: true }, keep: false }, { t: 'lmglow', at: [570, -732], r: 60, y: 6, n: 10, size: 6, c: [255, 200, 140] }, { t: 'row', a: [300, -802], b: [590, -802], lamp: 1, gap: 36 }, { t: 'row', a: [470, -640], b: [470, -580], kind: 'ginkgo', gap: 14 }]
          .concat(jpShip(656, -950, 682, -830)),
        paths: [[470, -562, 470, -730], [470, -730, 575, -730], [470, -730, 470, -796]], pw: 0, hub: [470, -730], pos: [372, -690], top: 112, spots: [[575, -730], [470, -796], [470, -730]], gates: [['S', 470, 470, -562]] } },
      { id: 'yamashita', type: 'scene', rect: [700, -820, 1120, -680], scene: {
        items: [{ t: 'lattice', at: [800, -720], h: 106, w: 14, c: [226, 228, 232], levels: 8, frac: 0.88, tk: 0.7, decks: [[0.84, 6, 3]], gc: [200, 230, 255] }, { t: 'disc', at: [960, -740], r: 16, c: [226, 120, 140] }, { t: 'disc', at: [1010, -744], r: 12, c: [240, 200, 96] }, { t: 'disc', at: [1056, -738], r: 12, c: [226, 96, 96] },
          { t: 'row', a: [720, -800], b: [1100, -800], lamp: 1, gap: 38 }, { t: 'row', a: [730, -796], b: [1090, -796], bench: 1, gap: 26 }, { t: 'row', a: [850, -700], b: [1100, -700], kind: 'ginkgo', gap: 16 }]
          .concat(jpShip(850, -856, 1010, -830, [44, 44, 48], [40, 40, 44])),
        paths: [[712, -790, 900, -790], [900, -790, 1100, -790]], pw: 3, hub: [900, -790], pos: [930, -843], top: 20, spots: [[900, -790], [712, -790], [1100, -790]], gates: [['S', 900, 900, -790]], trees: { n: 60, kinds: ['ginkgo', null, 'sakura'] } } },
      { id: 'chuka', type: 'scene', rect: [560, -540, 700, -400], scene: { ground: 'walk',
        items: [{ t: 'hall', q: [604, -500, 656, -490], o: { h: 9, dbl: true, c: [206, 60, 50], rc: [222, 170, 60], open: true, noMap: true, bay: 13 } }, { t: 'hall', q: [598, -446, 662, -420], o: { h: 8, dbl: true, c: [206, 60, 50], rc: [222, 170, 60], base: [1.6, 0.8], bay: 5.4 } },
          { t: 'row', a: [622, -486], b: [622, -456], lantern: 1, gap: 7 }, { t: 'row', a: [638, -486], b: [638, -456], lantern: 1, gap: 7 }, { t: 'lmglow', at: [630, -495], r: 14, y: 5, n: 10, size: 3, c: [255, 120, 90] }],
        paths: [[630, -520, 630, -484], [630, -484, 630, -458]], pw: 0, hub: [630, -484], pos: [630, -434], top: 16, spots: [[630, -458], [630, -484]], gates: [['N', 630, 630, -520]] } },
      { id: 'sankeien', type: 'scene', rect: [700, 440, 1120, 860], scene: {
        items: [{ t: 'lake', e: [860, 620, 80, 56, 0], kinds: ['sakura', 'pine', 'willow'], gap: 0.2 }, { t: 'lotus', at: [822, 604], r: 11 }, { t: 'lotus', at: [846, 640], r: 8 }, { t: 'hill', e: YSK, top: 9, trees: 170, kinds: ['pine', 'momiji', 'sakura'], up: [[960, 650], [975, 600], [992.5, 563.5]], upw: 2.6, stairs: 1 },
          { t: 'pagoda', at: [1000, 560], y: YSY, r: 3, n: 3, o: { seg: 4, c: [110, 90, 72], rc: [84, 88, 94], fh: 4.4, taper: 0.07, eave: 2.1, lit: false } }, { t: 'hall', q: [760, 702, 800, 726], o: { h: 5, gab: true, c: [124, 100, 80], rc: [120, 104, 84], noPlq: true } }, { t: 'hall', q: [780, 500, 824, 522], o: { h: 5, gab: true, c: [124, 100, 80], rc: [86, 90, 96] } }, { t: 'pav', at: [944, 700], r: 3.4, n: 6 }],
        paths: [[712, 650, 760, 650], [760, 650, 790, 690], [790, 690, 870, 700], [870, 700, 960, 650]], pw: 2.6, hub: [760, 650], pos: [1000, 560], top: 40, spots: [[870, 700], [992.5, 563.5], [760, 650]], gates: [['W', 650, 712, 650]], trees: { n: 130, kinds: ['sakura', 'pine', 'momiji', null] } } }
    ]
  });
  yokohama.pois = jpPois(yokohama, {
    inn: { n: '元町・坡道上的旅館', short: '小旅館', near: [840, -120], desc: '窗外看得到港口的燈。' }, noodle: { n: '中華街・麵與燒賣', near: [840, -470] }, yoshoku: { n: '馬車道・老派洋食屋', near: [280, -190], desc: '拿坡里義大利麵據說是從這一帶開始的。' },
    snack: { n: '中華街小吃', near: [900, -400], street: [[710, -400], [1110, -400]], desc: '大肉包、小籠包、芝麻球，邊走邊吃。' }, cafe_view: { n: '港邊咖啡', near: [280, -470] }, dessert: { n: '元町・洋菓子與和菓子', near: [700, -120] }, souvenir: { n: '中華街・土產店', near: [980, -400] }, fashion: { n: '元町・選物店', near: [840, -120] }
  }).concat([
    { id: 'mm21', n: '港未來・地標大廈', short: '港未來', k: 'deck', zone: 'mm21', h: [10, 21], c: 100, look: 'cosmo', tags: ['view'], desc: '三段往上收的高樓，旁邊三棟一棟比一棟矮，海邊還有一棟像帆的白樓。' },
    { id: 'cosmo', n: '港邊的大摩天輪', short: '摩天輪', k: 'view', zone: 'shinko', h: [0, 24], look: 'mm21', tags: ['view', 'cute'], desc: '晚上一圈一圈換顏色，倒映在海面上。' },
    { id: 'akarenga', n: '紅磚倉庫', k: 'landmark', lp: [575, -730], zone: 'shinko', h: [0, 24], look: 'mm21', tags: ['history', 'shop', 'walk', 'view'], desc: '兩棟很長的紅磚倉庫，中間是廣場，再過去是伸進海裡的木棧橋。' },
    { id: 'yamashita', n: '山下公園・海洋塔', short: '山下公園', k: 'park', zone: 'yamashita', h: [0, 24], tags: ['walk', 'view', 'quiet'], desc: '沿著海的一長條草地和花圃，岸邊停著一艘黑色的老郵輪。' },
    { id: 'kanteibyo', n: '中華街・關帝廟', short: '關帝廟', k: 'landmark', zone: 'chuka', h: [9, 19], tags: ['history', 'local'], desc: '穿過紅金色的牌樓，是一座雕得很細的廟。' },
    { id: 'sankeien', n: '三溪園', k: 'park', zone: 'sankeien', h: [9, 17], c: 70, tags: ['quiet', 'walk', 'history'], desc: '大池子、老屋子，小山上有一座三重塔。' },
    { id: 'chukagai', n: '中華街大通', k: 'street', lp: [900, -400], street: [[710, -400], [1110, -400]], tags: ['walk', 'shop', 'local'], desc: '滿街的紅燈籠和招牌。' },
    { id: 'motomachi', n: '元町', k: 'street', lp: [840, -120], street: [[570, -120], [1110, -120]], tags: ['walk', 'shop', 'style'], desc: '老牌的洋貨店和麵包店。' }
  ], jpMetro([['m_yokohama', '橫濱站', -980, -540], ['m_mm', '港未來站', -280, -540], ['m_bashamichi', '馬車道站', 280, -260], ['m_nihonodori', '日本大通站', 560, -260], ['m_motomachi', '元町・中華街站', 980, -120]]));

  /* ── 橫濱補細（12/07）：開港三塔與日本大通、山手的洋館與玫瑰園、球場、空中纜車、遠處的大橋、紅磚倉庫的冬天市集，三溪園和山下公園加細 ── */
  (function () {
    var YMT = [990, 30, 120, 110, 16], YY = 0.15 + hillY(YMT, 990, 30) + 0.25, mm = zoneOf(yokohama, 'mm21').scene, sk = zoneOf(yokohama, 'shinko').scene, ys = zoneOf(yokohama, 'yamashita').scene, sn = zoneOf(yokohama, 'sankeien').scene, k, x;
    // 港未來：空中纜車（櫻木町→運河公園）、兩頭的站、噴水、冬天的藍色燈飾
    mm.items.push({ t: 'ropeway', a: [-384, 30, -595], b: [332, 30, -600], n: 12, lit: 1, pylons: 4, cs: 1.5, tk: 0.24, c: [236, 238, 240] }, { t: 'box', q: [-398, -606, -372, -586], y1: 9, o: { st: 'curtain', cl: 'shop', c: [214, 222, 230], seed: 4 } }, { t: 'box', q: [-398, -606, -372, -586], y0: 26, y1: 33, o: { c: [226, 228, 232], cr: [200, 204, 210], noMap: true }, keep: false },
      { t: 'disc', at: [-40, -640], r: 12, c: 'water' }, { t: 'lmglow', at: [-40, -640], r: 9, y: 0.8, n: 8, size: 2.4, c: [170, 210, 240] }, { t: 'row', a: [-110, -612], b: [-110, -720], kind: 'ginkgo', gap: 13, h: 7.5, r: 2.4 }, { t: 'row', a: [-96, -720], b: [-96, -790], bench: 1, gap: 18 },
      { t: 'row', a: [-300, -590], b: [-140, -590], kind: 'sakura', gap: 14 }, { t: 'box', q: [140, -700, 250, -660], y1: 22, o: { st: 'curtain', cl: 'shop', c: [200, 210, 220], seed: 11 } });
    for (x = -90; x <= 240; x += 22) mm.items.push({ t: 'glow', at: [x, -806], y: 3.4, size: 4.5, c: [120, 170, 255], season: 'winter' });
    mm.items.push({ t: 'disc', at: [30, -686], r: 46, rz: 20, c: [150, 180, 120] }, { t: 'row', a: [-20, -622], b: [250, -622], kind: 'ginkgo', gap: 16, h: 7.5, r: 2.4 }, { t: 'row', a: [-14, -664], b: [74, -664], kind: 'sakura', gap: 15 }, { t: 'row', a: [-10, -708], b: [70, -708], bench: 1, gap: 20 }, { t: 'row', a: [-200, -570], b: [260, -570], lamp: 1, gap: 40 });
    // 新港：運河公園的纜車站、錘頭形的老吊車、冬天的市集小屋和大聖誕樹、溜冰場
    sk.items.push({ t: 'box', q: [322, -612, 344, -590], y1: 9, o: { st: 'curtain', cl: 'shop', c: [214, 222, 230], seed: 6 } }, { t: 'box', q: [322, -612, 344, -590], y0: 26, y1: 33, o: { c: [226, 228, 232], cr: [200, 204, 210], noMap: true }, keep: false },
      { t: 'box', q: [684, -818, 692, -810], y1: 30, o: { c: [150, 156, 164], cr: [150, 156, 164], noMap: true } }, { t: 'beam', a: [656, 31.4, -814], b: [724, 31.4, -814], w: 2.6, c: [150, 156, 164] }, { t: 'box', q: [684, -818, 692, -810], y0: 32.6, y1: 37, o: { c: [176, 182, 190], noMap: true }, keep: false },
      { t: 'lathe', at: [604, -664], prof: [[3.6, 0.15], [2.5, 4], [3.0, 4], [1.7, 8], [2.1, 8], [0.1, 12.5]], seg: 10, season: 'winter', o: { c: [60, 112, 84] } }, { t: 'lmglow', at: [604, -664], r: 2.6, y: 3, n: 8, size: 2.4, c: [255, 214, 120], season: 'winter' }, { t: 'lmglow', at: [604, -664], r: 1.6, y: 7.4, n: 6, size: 2.4, c: [255, 120, 110], season: 'winter' }, { t: 'glow', at: [604, -664], y: 13, size: 5, c: [255, 240, 180], season: 'winter' },
      { t: 'box', q: [512, -672, 576, -650], y0: 0.15, y1: 0.24, season: 'winter', o: { c: [222, 238, 248], cr: [222, 238, 248], noMap: true }, keep: false }, { t: 'disc', at: [544, -662], r: 30, rz: 9, c: [226, 120, 140], season: 'spring summer' }, { t: 'disc', at: [544, -662], r: 16, rz: 4, c: [240, 200, 96], season: 'spring summer' });
    for (k = 0; k < 7; k++) sk.items.push({ t: 'box', q: [500 + k * 17, -688, 511 + k * 17, -680], y1: 3, season: 'winter', o: { c: [150, 116, 84], seed: k, roof: 'gable', rc: [176, 60, 56], rise: 1.6, noMap: true } }, { t: 'glow', at: [505.5 + k * 17, -678], y: 2.2, size: 2.8, c: [255, 200, 130], season: 'winter' });
    // 山下公園：噴水池、遠處的大橋
    ys.items.push({ t: 'disc', at: [764, -742], r: 9, c: 'water' }, { t: 'lathe', at: [764, -742], prof: [[1.4, 0.2], [0.8, 1.6], [1.6, 2], [0.1, 3.4]], seg: 10, o: { c: [150, 146, 138] }, keep: false }, { t: 'row', a: [716, -770], b: [1100, -770], kind: 'sakura', gap: 22 });
    Array.prototype.push.apply(ys.items, jpCableBridge(1000, 1960, -1210, 55, 172));
    // 三溪園：池中的小島和亭子、池邊的長屋、梅林、小船
    sn.items.push({ t: 'isle', at: [884, 606], r: 7, pav: 6, pr: 4, trees: 1, kind: 'pine' }, { t: 'boat', at: [830, 640], ax: 'x', c: [86, 72, 60] }, { t: 'hall', q: [724, 560, 764, 578], o: { h: 5, gab: true, c: [124, 100, 80], rc: [120, 104, 84], noPlq: true } }, { t: 'hall', q: [736, 584, 772, 600], o: { h: 4.6, gab: true, c: [124, 100, 80], rc: [120, 104, 84], noPlq: true } },
      { t: 'row', a: [730, 760], b: [860, 760], kind: 'peach', gap: 10 }, { t: 'row', a: [730, 780], b: [860, 780], kind: 'peach', gap: 10 }, { t: 'row', a: [720, 636], b: [770, 636], lantern: 1, gap: 12 });
    // 球場（再細一輪）：兩層藍色座位和走道、紅土與草地的棒球場（壘包、界線、外野圍牆、休息區）、計分板、六座燈架、入口
    var SC = [632, -336], stad = [], roses = [], i, a;
    function sP(R, an) { return [SC[0] + Math.cos(an) * R, SC[1] + Math.sin(an) * R]; }
    stad.push({ t: 'lathe', at: SC, prof: [[43, 0.15], [45, 17], [41, 17], [31, 2.4], [31, 0.15]], seg: 28, o: { c: [222, 224, 228], cl: 'flood' } }, { t: 'lathe', at: SC, prof: [[43.3, 0.15], [43.6, 3.4]], seg: 28, o: { c: [120, 130, 146] }, keep: false }, { t: 'lathe', at: SC, prof: [[44.4, 11.6], [44.6, 12.6]], seg: 28, o: { c: [60, 100, 170] }, keep: false },
      { t: 'lathe', at: SC, prof: [[40.8, 16.9], [36.2, 10.2]], seg: 28, o: { c: [50, 96, 176] }, keep: false }, { t: 'lathe', at: SC, prof: [[35.4, 9.0], [31.2, 2.9]], seg: 28, o: { c: [64, 112, 190] }, keep: false },
      { t: 'lathe', at: SC, prof: [[30.6, 0.3], [0.05, 0.31]], seg: 28, o: { c: [150, 116, 84], cl: 'flood' }, keep: false }, { t: 'lathe', at: SC, prof: [[28.4, 0.32], [0.05, 0.33]], seg: 28, o: { c: [104, 158, 98], cl: 'flood' }, keep: false }, { t: 'lathe', at: [632, -321], prof: [[11.5, 0.34], [0.05, 0.35]], seg: 20, o: { c: [176, 140, 100], cl: 'flood' }, keep: false }, { t: 'lathe', at: [632, -320.5], prof: [[6, 0.36], [0.05, 0.37]], seg: 16, o: { c: [104, 158, 98], cl: 'flood' }, keep: false }, { t: 'disc', at: [632, -320.5], r: 1.5, y: 0.38, c: [176, 140, 100] }, { t: 'disc', at: [632, -311], r: 3.4, y: 0.36, c: [176, 140, 100] },
      { t: 'beam', a: [632, 0.44, -312], b: [661.5, 0.44, -341.5], w: 0.24, c: [246, 246, 244] }, { t: 'beam', a: [632, 0.44, -312], b: [602.5, 0.44, -341.5], w: 0.24, c: [246, 246, 244] },
      { t: 'box', q: [618, -381.6, 646, -380.5], y0: 17, y1: 28.6, o: { c: [44, 48, 56], cr: [44, 48, 56], noMap: true }, keep: false }, { t: 'sign', scr: 1, at: [632, -380.1], y: 18.6, w: 25, h: 8.6, ax: 'x', c: [120, 200, 240], seed: 3 });
    [[640.5, -320.5], [632, -329], [623.5, -320.5], [632, -312]].forEach(function (b) { stad.push({ t: 'box', q: [b[0] - 0.3, b[1] - 0.3, b[0] + 0.3, b[1] + 0.3], y0: 0.3, y1: 0.48, o: { c: [248, 248, 246], cr: [248, 248, 246], noMap: true }, keep: false }); });
    for (i = 0; i < 14; i++) { a = i * Math.PI / 7 + 0.22; stad.push({ t: 'beam', a: [sP(40.9, a)[0], 17.15, sP(40.9, a)[1]], b: [sP(31.1, a)[0], 2.75, sP(31.1, a)[1]], w: 0.7, c: [228, 230, 234] }); }   // 座位區的走道
    for (i = 0; i < 12; i++) { a = Math.PI * (1.1 + 0.8 * (i + 0.5) / 12); stad.push(jpRBox(sP(28.5, a)[0], sP(28.5, a)[1], 0.15, 3.1, 0.3, 2.0, a, { c: [40, 80, 150], cr: [40, 80, 150], noMap: true })); }   // 外野圍牆
    [0.22, 0.78].forEach(function (f) { a = f * Math.PI; stad.push(jpRBox(sP(27, a)[0], sP(27, a)[1], 1.2, 6, 0.3, 2.3, a, { c: [70, 76, 90], cr: [200, 204, 208], noMap: true })); });   // 兩邊的休息區
    for (i = 0; i < 6; i++) { a = i * Math.PI / 3 + 0.5; stad.push({ t: 'box', q: [sP(41, a)[0] - 0.7, sP(41, a)[1] - 0.7, sP(41, a)[0] + 0.7, sP(41, a)[1] + 0.7], y0: 17, y1: 34, o: { c: [200, 204, 208], noMap: true }, keep: false },
      jpRBox(sP(40.6, a)[0], sP(40.6, a)[1], 0.4, 3.4, 33.4, 37.2, a, { c: [236, 238, 240], cr: [236, 238, 240], noMap: true }), { t: 'glow', at: sP(39.6, a), y: 35.4, size: 9, c: [255, 250, 236] }); }
    for (i = 0; i < 8; i++) { a = i * Math.PI / 4 + 0.2; stad.push(jpRBox(sP(43.5, a)[0], sP(43.5, a)[1], 0.5, 2.3, 0.15, 3.0, a, { c: [50, 54, 62], cr: [50, 54, 62], noMap: true })); }   // 入口
    [[575, -385], [689, -385], [575, -287], [689, -287]].forEach(function (c2, j) { stad.push({ t: 'tree', at: [c2[0], c2[1]], kind: 'ginkgo', h: 9, r: 3 }, { t: 'tree', at: [c2[0] + (j % 2 ? -8 : 8), c2[1]], kind: 'sakura', h: 7, r: 2.8 }, { t: 'tree', at: [c2[0], c2[1] + (j < 2 ? 8 : -8)], h: 8, r: 3 }); });
    // 山手的玫瑰園（再細一輪）：四塊矮綠籬圍起來的花圃、每塊幾叢玫瑰，白色的八角涼亭、小禮拜堂、台地邊一圈白欄杆
    [[972, 12], [984, 12], [972, 21], [984, 21]].forEach(function (b, j) { roses.push({ t: 'box', q: [b[0] - 4.6, b[1] - 3, b[0] + 4.6, b[1] + 3], y0: YY, y1: YY + 0.35, o: { c: [96, 140, 92], cr: [96, 140, 92], noMap: true }, keep: false });
      for (i = 0; i < 6; i++) roses.push({ t: 'lathe', at: [b[0] - 3.3 + (i % 3) * 3.3, b[1] - 1.3 + Math.floor(i / 3) * 2.6], prof: [[0.7, YY + 0.3], [1.0, YY + 0.9], [0.6, YY + 1.4], [0.05, YY + 1.5]], seg: 7, o: { c: [[214, 70, 90], [240, 170, 190], [246, 214, 130], [244, 240, 232]][(i + j) % 4] }, keep: false }); });
    roses.push({ t: 'pav', at: [962, 22], y: YY, r: 3.2, n: 8, rc: [236, 236, 232], base: 0.3 }, { t: 'box', q: [988, 54, 1000, 62], y0: YY, y1: YY + 5, o: { st: 'res', c: [244, 242, 236], seed: 9, roof: 'gable', rc: [96, 100, 108], rise: 3, noMap: true } },
      { t: 'lathe', at: [990, 58], prof: [[1.3, YY + 5], [1.3, YY + 9], [1.6, YY + 9.2], [0.05, YY + 14]], seg: 4, o: { c: [244, 242, 236] }, keep: false }, { t: 'lathe', at: [996, 24], prof: [[0.9, YY + 0.1], [0.5, YY + 1.2], [1.2, YY + 1.5], [0.05, YY + 2.4]], seg: 8, o: { c: [200, 196, 186] }, keep: false },
      { t: 'box', q: [971, 33.4, 981, 36], y0: YY + 3.2, y1: YY + 3.4, o: { c: [240, 240, 236], cr: [240, 240, 236], noMap: true }, keep: false }, { t: 'box', q: [972, 33.6, 972.4, 34], y0: YY, y1: YY + 3.2, o: { c: [240, 240, 236], noMap: true }, keep: false }, { t: 'box', q: [979.6, 33.6, 980, 34], y0: YY, y1: YY + 3.2, o: { c: [240, 240, 236], noMap: true }, keep: false },   // 洋館門口的白色露台
      { t: 'box', q: [969, 40, 970.4, 41.4], y0: YY + 7.4, y1: YY + 11.6, o: { c: [176, 92, 72], st: 'brick', noMap: true }, keep: false }, { t: 'box', q: [1012, 38, 1013.4, 39.4], y0: YY + 7, y1: YY + 11.2, o: { c: [176, 92, 72], st: 'brick', noMap: true }, keep: false }, { t: 'box', q: [1006, 12, 1007.2, 13.2], y0: YY + 6.4, y1: YY + 10.4, o: { c: [120, 110, 100], noMap: true }, keep: false });   // 煙囪
    for (i = 0; i < 26; i++) { var a0 = i * Math.PI / 13, a1 = (i + 1) * Math.PI / 13; if (Math.abs(a0 + Math.PI / 26 - Math.PI * 1.5) < 0.2) continue;   // 石階上來的缺口
      roses.push({ t: 'beam', a: [990 + Math.cos(a0) * 35, YY + 1.0, 30 + Math.sin(a0) * 35], b: [990 + Math.cos(a1) * 35, YY + 1.0, 30 + Math.sin(a1) * 35], w: 0.18, c: [244, 244, 240] }, { t: 'beam', a: [990 + Math.cos(a0) * 35, YY + 0.5, 30 + Math.sin(a0) * 35], b: [990 + Math.cos(a1) * 35, YY + 0.5, 30 + Math.sin(a1) * 35], w: 0.12, c: [244, 244, 240] },
        { t: 'box', q: [990 + Math.cos(a0) * 35 - 0.14, 30 + Math.sin(a0) * 35 - 0.14, 990 + Math.cos(a0) * 35 + 0.14, 30 + Math.sin(a0) * 35 + 0.14], y0: YY, y1: YY + 1.1, o: { c: [244, 244, 240], noMap: true }, keep: false }); }
    yokohama.zones.push(
      { id: 'kaiko', type: 'scene', rect: [280, -540, 560, -260], scene: { ground: 'walk',
        items: [{ t: 'box', q: [310, -362, 372, -312], y1: 14, o: { st: 'lilong', c: [176, 84, 66], seed: 3, roof: 'hip', rc: [96, 100, 108], rise: 3 } }, { t: 'box', q: [310, -324, 322, -312], y1: 36, o: { st: 'lilong', c: [176, 84, 66], seed: 5, noMap: true }, keep: false }, { t: 'lathe', at: [316, -318], prof: [[8.6, 36], [6, 39], [0.1, 45]], seg: 4, o: { c: [84, 110, 100] }, keep: false }, { t: 'glow', at: [316, -311.4], y: 31, size: 3.4, c: [255, 240, 200] }, { t: 'glow', at: [309.4, -318], y: 31, size: 3.4, c: [255, 240, 200] },
          { t: 'box', q: [402, -502, 502, -442], y1: 22, o: { st: 'hist', c: [196, 178, 150], seed: 7 } }, { t: 'box', q: [442, -480, 462, -464], y0: 22, y1: 44, o: { st: 'hist', c: [196, 178, 150], seed: 9, noMap: true }, keep: false }, { t: 'lathe', at: [452, -472], prof: [[14, 44], [10, 47], [10.6, 47.4], [6, 50], [6.4, 50.4], [0.1, 55]], seg: 4, o: { c: [120, 104, 84] }, keep: false },
          { t: 'box', q: [432, -362, 522, -312], y1: 20, o: { st: 'hist', c: [226, 220, 206], seed: 11 } }, { t: 'box', q: [469, -344, 483, -330], y0: 20, y1: 42, o: { st: 'hist', c: [226, 220, 206], seed: 13, noMap: true }, keep: false }, { t: 'dome', at: [476, -337], y: 42, r: 6.4, drum: 2, sq: 1.2, seg: 10, o: { c: [104, 144, 132] } },
          { t: 'lmglow', at: [452, -472], r: 12, y: 30, n: 4, size: 8, c: [255, 220, 170] }, { t: 'lmglow', at: [476, -337], r: 9, y: 30, n: 4, size: 7, c: [255, 220, 170] }, { t: 'lmglow', at: [316, -318], r: 8, y: 24, n: 4, size: 7, c: [255, 210, 160] },
          { t: 'row', a: [376, -512], b: [376, -290], kind: 'ginkgo', gap: 12, h: 9, r: 3 }, { t: 'row', a: [394, -512], b: [394, -290], kind: 'ginkgo', gap: 12, h: 9, r: 3 }, { t: 'row', a: [372, -500], b: [372, -300], lamp: 1, gap: 40 }, { t: 'row', a: [397.5, -480], b: [397.5, -300], bench: 1, bx: 1, gap: 30 },
          { t: 'box', q: [296, -516, 364, -384], y0: 0.15, y1: 0.27, o: { c: [150, 172, 138], cr: [150, 172, 138], noMap: true }, keep: false }, { t: 'disc', at: [330, -450], r: 9, y: 0.3, c: 'water' }, { t: 'lathe', at: [330, -450], prof: [[1.6, 0.2], [0.9, 1.8], [2.0, 2.2], [0.1, 3.8]], seg: 10, o: { c: [176, 170, 158] }, keep: false }, { t: 'lmglow', at: [330, -450], r: 7, y: 0.9, n: 6, size: 2.4, c: [200, 226, 250] },
          { t: 'pav', at: [330, -500], r: 3.6, n: 8, rc: [84, 110, 100] }, { t: 'row', a: [302, -510], b: [302, -390], kind: 'sakura', gap: 15 }, { t: 'row', a: [358, -510], b: [358, -390], kind: 'ginkgo', gap: 15, h: 8, r: 2.6 }, { t: 'row', a: [316, -428], b: [344, -428], bench: 1, gap: 14 }, { t: 'row', a: [316, -472], b: [344, -472], bench: 1, gap: 14 },
          { t: 'box', q: [410, -424, 466, -382], y1: 15, o: { st: 'hist', c: [214, 204, 186], seed: 15 } }, { t: 'box', q: [407.6, -422, 410, -384], y0: 9.2, y1: 10.6, o: { c: [226, 218, 200], cr: [226, 218, 200], noMap: true }, keep: false }, { t: 'box', q: [488, -426, 540, -384], y1: 11, o: { st: 'lilong', c: [176, 84, 66], seed: 17, roof: 'gable', rc: [96, 100, 108], rise: 3.4 } },
          { t: 'row', a: [477, -428], b: [477, -380], kind: 'ginkgo', gap: 12, h: 8, r: 2.6 }, { t: 'row', a: [420, -372], b: [540, -372], lamp: 1, gap: 40 },
          { t: 'box', q: [309.5, -324.5, 322.5, -311.5], y0: 14, y1: 14.7, o: { c: [236, 230, 216], cr: [236, 230, 216], noMap: true }, keep: false }, { t: 'box', q: [309.5, -324.5, 322.5, -311.5], y0: 24, y1: 24.7, o: { c: [236, 230, 216], cr: [236, 230, 216], noMap: true }, keep: false }, { t: 'box', q: [309.3, -324.7, 322.7, -311.3], y0: 34.6, y1: 36, o: { c: [236, 230, 216], cr: [236, 230, 216], noMap: true }, keep: false },
          { t: 'dome', at: [369, -315], y: 14, r: 2.6, drum: 1.4, seg: 8, o: { c: [84, 110, 100] } }, { t: 'dome', at: [369, -359], y: 14, r: 2.6, drum: 1.4, seg: 8, o: { c: [84, 110, 100] } }]
          .concat([0, 1, 2, 3, 4, 5, 6].map(function (i) { return { t: 'box', q: [408.2, -420.6 + i * 5.7, 409.2, -419.6 + i * 5.7], y1: 9.2, o: { c: [232, 226, 210], noMap: true }, keep: false }; }),
            [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { var an = i * Math.PI / 4; return { t: 'lathe', at: [330 + Math.cos(an) * 13.5, -450 + Math.sin(an) * 13.5], prof: [[0.8, 0.25], [1.1, 0.9], [0.6, 1.4], [0.05, 1.5]], seg: 7, o: { c: [[214, 70, 90], [246, 214, 130], [244, 240, 232]][i % 3] }, keep: false }; })),
        paths: [[385, -518, 385, -400], [385, -400, 385, -282]], pw: 0, hub: [385, -400], pos: [452, -400], top: 55, spots: [[385, -400], [385, -518], [385, -282]], gates: [['N', 385, 385, -518], ['S', 385, 385, -282]] } },
      { id: 'yamate', type: 'scene', rect: [840, -120, 1120, 160], scene: {
        items: [{ t: 'hill', e: YMT, top: 36, trees: 110, kinds: ['sakura', null, 'ginkgo', 'pine'], up: [[990, -104], [990, -70], [990, -40], [990, -4]], upw: 3.4, stairs: 1 }, { t: 'lathe', at: [990, 30], prof: [[40, YY - 9], [36.4, YY - 0.2]], seg: 22, o: { c: [176, 170, 158], st: 'stone' }, keep: false },
          { t: 'box', q: [966, 36, 986, 52], y0: YY, y1: YY + 7.4, o: { st: 'res', c: [240, 238, 232], seed: 3, roof: 'hip', rc: [176, 84, 60], rise: 3.2 } }, { t: 'box', q: [998, 34, 1018, 48], y0: YY, y1: YY + 7, o: { st: 'res', c: [226, 214, 180], seed: 5, roof: 'hip', rc: [84, 110, 100], rise: 3.2 } }, { t: 'box', q: [1004, 8, 1018, 20], y0: YY, y1: YY + 6.4, o: { st: 'lilong', c: [176, 92, 72], seed: 7, roof: 'gable', rc: [96, 100, 108], rise: 3 } },
          { t: 'disc', at: [996, 24], r: 3.4, y: YY + 0.05, c: 'water' },
          { t: 'beam', a: [968, YY + 2.6, 4], b: [988, YY + 2.6, 4], w: 0.2, c: [240, 240, 236] }, { t: 'beam', a: [968, YY + 2.6, 4], b: [968, YY, 4], w: 0.2, c: [240, 240, 236] }, { t: 'beam', a: [988, YY + 2.6, 4], b: [988, YY, 4], w: 0.2, c: [240, 240, 236] }, { t: 'beam', a: [978, YY + 2.6, 4], b: [978, YY, 4], w: 0.2, c: [240, 240, 236] },
          { t: 'tree', at: [1022, 30], y: YY - 0.15, kind: 'sakura', h: 7, r: 3 }, { t: 'tree', at: [960, 44], y: YY - 0.15, kind: 'ginkgo', h: 8, r: 2.6 }, { t: 'tree', at: [1010, 58], y: YY - 0.15, h: 8, r: 3.4 }, { t: 'lmglow', at: [990, 30], r: 34, y: YY + 2.4, n: 12, size: 3, c: [255, 226, 180] }].concat(roses),
        paths: [[990, -112, 990, -104], [990, -4, 990, 24], [990, 24, 974, 30], [990, 24, 1006, 28]], pw: 0, hub: [990, 24], pos: [990, 30], top: YY + 12, spots: [[990, -4], [974, 30], [1006, 28], [990, 24]], gates: [['N', 990, 990, -104]], trees: { n: 110, kinds: ['sakura', null, 'ginkgo'] } } },
      { id: 'stadium', type: 'scene', rect: [560, -400, 700, -260], scene: { ground: 'walk',
        items: stad,
        paths: [[572, -336, 584, -336]], pw: 0, hub: [584, -336], pos: [632, -336], top: 38, spots: [[584, -336]], gates: [['W', -336, 584, -336]] } });
    yokohama.pois.push(
      { id: 'santo', n: '開港三塔・日本大通', short: '開港三塔', k: 'landmark', zone: 'kaiko', h: [0, 24], tags: ['history', 'walk', 'view'], desc: '銀杏大道兩邊三棟老建築各頂著一座塔：紅磚的鐘樓、層層疊上去的方塔、綠色圓頂。' },
      { id: 'yamate', n: '港見丘公園・山手洋館', short: '山手', k: 'park', zone: 'yamate', h: [0, 24], look: 'mm21', tags: ['view', 'walk', 'quiet', 'history'], desc: '從元町爬一段石階上去，台地上有一格一格的玫瑰花圃、白色涼亭、小禮拜堂和幾棟老洋房，靠著白欄杆往北看得到整個港口。' },
      { id: 'stadium', n: '公園裡的球場', k: 'landmark', zone: 'stadium', tags: ['view', 'local'], desc: '中華街旁邊的圓形球場：兩層藍色的座位圍著紅土和草地，外野一塊大計分板，晚上六座燈架把場內照得很亮。' },
      { id: 'aircabin', n: '空中纜車', k: 'view', lp: [-100, -600], zone: 'mm21', h: [10, 22], c: 30, look: 'cosmo', tags: ['view', 'cute'], desc: '一串小小的吊廂從車站前越過運河，飄到摩天輪那一頭。' },
      { id: 'isezaki', n: '伊勢佐木', k: 'street', lp: [210, 20], street: [[-130, 20], [550, 20]], tags: ['walk', 'shop', 'local'], desc: '兩頭各有一座拱門的步行街，老書店和洋食屋。' });
    yokohama.plan.views = ['mm21', 'akarenga', 'yamate', 'santo', 'sankeien'];
    yokohama.admin[1] = ['中區', '紅磚倉庫、山下公園、中華街、元町、山手、開港三塔、三溪園', 260, ['紅磚倉庫', '摩天輪', '山下公園', '海洋塔', '中華街', '關帝廟', '元町', '山手', '開港三塔', '球場', '伊勢佐木', '三溪園']];
  })();

  /* ───────── 鎌倉：鶴岡八幡宮、小町通、大佛、長谷寺、竹寺、海邊的電車與平交道、遠處的小島 ───────── */
  var KHM = [0, -884, 100, 60, 16], KHY = 0.15 + hillY(KHM, 0, -884) + 0.25, KHS = [-720, 260, 90, 70, 18], KHSY = 0.15 + hillY(KHS, -720, 260) + 0.25;
  var kamakura = jpCity({
    id: 'kamakura', name: '鎌倉', en: 'KAMAKURA', lat: 35.32, lng: 139.55, seed: 20261225, meet: '黃昏在海邊的平交道會合', hScale: 0.7, fallbackDistrict: 'kama', outerLow: true, outerHills: [[0, -1700, 1300, 480, 120, 420], [1650, -200, 480, 1200, 110, 360], [-1650, -200, 480, 1200, 110, 360]],
    xs: jpGrid(-980, 980, { '0': ['ave', '若宮大路'], '-140': ['lane', '小町通'] }), zs: jpGrid(-960, 720, { '580': ['st', '海岸道路'] }),
    water: [[-9999, 720, 9999, 9999]], riverPath: [[-1700, 860], [0, 900], [1700, 860]], flora: [null, 'sakura', 'sakura', 'pine'],
    over: [{ axis: 'x', at: -140, from: -540, to: -120, cls: 'ped', name: '小町通' }], leafy: [],
    commercial: [{ axis: 'x', at: -140, from: -540, to: -120 }, { axis: 'x', at: 0, from: -540, to: 580 }, { axis: 'z', at: -120, from: -420, to: 280 }, { axis: 'z', at: 300, from: -840, to: -280 }, { axis: 'z', at: 580, from: -560, to: 140 }],
    admin: [['雪之下', '鶴岡八幡宮、小町通', 110, ['鶴岡八幡宮', '小町通']], ['長谷', '大佛、長谷寺', 110, ['大佛', '長谷寺']], ['淨明寺', '竹寺', 60, ['竹寺']], ['由比濱', '海邊、電車、平交道', 90, ['由比濱']], ['材木座', '', 30, []], ['扇谷', '', 30, []]],
    note: '這一版是壓縮還原：三面是山、南邊是海。北邊是八幡宮，一條大路直直通到海邊；西邊是大佛和長谷寺，東邊是竹寺。海邊的電車只是停著的，不能搭；江之島只是遠處的一個影子，上不去。價錢是虛擬貨幣，不是日圓。',
    rects: [[-420, -540, 280, 20, 'machi'], [-560, 160, -280, 440, 'machi']],
    gates: [{ t: 'torii', at: [0, -384], ax: 'z', w: 25, h: 9.6 }, { t: 'torii', at: [0, 236], ax: 'z', w: 25, h: 9.6, c: [176, 172, 164] }, { t: 'torii', at: [-140, -130], ax: 'z', w: 9.4, h: 6.6 }], districts: { kama: { name: '鎌倉的巷子', typo: [['jphouse', 0.7], ['machiya', 0.3]], floors: [2, 3], tower: [8, 9] } },
    plan: { views: ['hachimangu', 'daibutsu', 'hase', 'yuigahama', 'hokokuji'], rainViews: ['cafe_kissa', 'tea'], firstView: 'hachimangu', night: ['yuigahama', 'komachi', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'hachimangu' },
    home: { look: [0, 0, -100], pos: [-500, 1500, 2100], fov: 30 }, metro: [{ id: 'E', name: '海邊的電車', color: '#5E9A78', stops: ['m_kamakura', 'm_hase', 'm_shichiri'] }],
    zones: [
      { id: 'hachimangu', type: 'scene', rect: [-140, -960, 140, -540], scene: {
        items: [{ t: 'hill', e: KHM, top: 22, trees: 90, kinds: ['cedar', null, 'momiji'], up: [[0, -800], [0, -830], [0, -862]], upw: 8, stairs: 1 }, { t: 'hall', q: [-16, -896, 16, -876], y: KHY, o: { h: 8, dbl: true, c: [206, 76, 58], rc: [110, 84, 64], bay: 5.2 } },
          { t: 'hall', q: [-9, -790, 9, -774], o: { h: 5, c: [206, 76, 58], rc: [110, 84, 64], open: true, noMap: true, noPlq: true, bay: 6 } }, { t: 'lake', e: [-80, -620, 40, 36, 0], kinds: ['sakura', 'willow'], gap: 0.25 }, { t: 'lake', e: [80, -620, 40, 36, 0], kinds: ['sakura', 'willow'], gap: 0.25 }, { t: 'lotus', at: [-92, -628], r: 9 }, { t: 'lotus', at: [-66, -606], r: 7 }, { t: 'lotus', at: [90, -630], r: 9 }, { t: 'lotus', at: [68, -604], r: 7 },
          { t: 'torii', at: [0, -558], s: 2.0 }, { t: 'tree', at: [-16, -838], kind: 'ginkgo', h: 12, r: 5 }, { t: 'row', a: [-8, -680], b: [-8, -764], lantern: 1, gap: 14 }, { t: 'row', a: [8, -680], b: [8, -764], lantern: 1, gap: 14 }],
        paths: [[0, -548, 0, -700], [0, -700, 0, -770], [0, -770, 0, -800]], pw: 5, hub: [0, -700], pos: [0, -884], top: 30, spots: [[0, -700], [0, -862], [0, -800]], gates: [['S', 0, 0, -548]], trees: { n: 150, kinds: ['sakura', 'pine', null, 'ginkgo', 'momiji'] } } },
      { id: 'daibutsu', type: 'scene', rect: [-840, -120, -560, 160], scene: {
        items: [{ t: 'frust', at: [-700, -10], a: [8, 7.5], b: [7.2, 6.8], y0: 0.15, y1: 1.4, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'lathe', at: [-700, -10.4], prof: [[3.3, 1.4], [3.5, 3.6], [3.9, 5.4], [3.7, 6.5], [2.6, 7.2], [1.2, 7.7]], seg: 14, o: { c: [112, 142, 128] } }, { t: 'lathe', at: [-703.3, -9.2], prof: [[3.5, 1.4], [3.8, 2.2], [3.1, 3.0], [1.4, 3.5], [0.05, 3.6]], seg: 12, o: { c: [112, 142, 128] }, keep: false }, { t: 'lathe', at: [-696.7, -9.2], prof: [[3.5, 1.4], [3.8, 2.2], [3.1, 3.0], [1.4, 3.5], [0.05, 3.6]], seg: 12, o: { c: [112, 142, 128] }, keep: false },   // 身體、盤著的兩條腿
          { t: 'lathe', at: [-703.7, -9.9], prof: [[1.2, 3.2], [1.5, 5.0], [1.5, 6.3], [0.7, 6.9], [0.05, 7.0]], seg: 10, o: { c: [112, 142, 128] }, keep: false }, { t: 'lathe', at: [-696.3, -9.9], prof: [[1.2, 3.2], [1.5, 5.0], [1.5, 6.3], [0.7, 6.9], [0.05, 7.0]], seg: 10, o: { c: [112, 142, 128] }, keep: false },   // 兩條手臂
          { t: 'lathe', at: [-700, -10.2], prof: [[1.0, 7.5], [1.7, 8.2], [1.95, 9.2], [1.8, 10.1], [1.2, 10.7], [1.0, 11.3], [0.3, 11.6], [0.05, 11.6]], seg: 12, o: { c: [112, 142, 128] }, keep: false }, { t: 'box', q: [-702.3, -10.7, -701.9, -9.9], y0: 8.2, y1: 9.8, o: { c: [112, 142, 128], cr: [112, 142, 128], noMap: true }, keep: false }, { t: 'box', q: [-698.1, -10.7, -697.7, -9.9], y0: 8.2, y1: 9.8, o: { c: [112, 142, 128], cr: [112, 142, 128], noMap: true }, keep: false },   // 頭、肉髻、兩隻長耳朵 { t: 'box', q: [-701.8, -6.7, -698.2, -4.3], y0: 3.0, y1: 3.9, o: { c: [112, 142, 128], cr: [112, 142, 128], noMap: true }, keep: false },
          { t: 'hall', q: [-712, 96, -688, 106], o: { h: 6, c: [206, 76, 58], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 7 } }, { t: 'lathe', at: [-710, 18], prof: [[0.6, 0.15], [0.3, 1.2], [0.8, 1.6], [0.8, 2.4], [0.05, 3]], seg: 8, o: { c: [96, 120, 110] }, keep: false }, { t: 'lathe', at: [-690, 18], prof: [[0.6, 0.15], [0.3, 1.2], [0.8, 1.6], [0.8, 2.4], [0.05, 3]], seg: 8, o: { c: [96, 120, 110] }, keep: false }],
        paths: [[-700, 146, -700, 110], [-700, 110, -700, 90], [-700, 90, -700, 30]], pw: 4, hub: [-700, 90], pos: [-700, -10], top: 14, spots: [[-700, 30], [-700, 90]], gates: [['S', -700, -700, 146]], trees: { n: 90, kinds: ['pine', 'sakura', null, 'momiji'] } } },
      { id: 'hase', type: 'scene', rect: [-840, 160, -560, 440], scene: {
        items: [{ t: 'hill', e: KHS, top: 22, trees: 120, kinds: ['momiji', 'sakura', 'cedar'], up: [[-640, 330], [-670, 310], [-700, 284], [-708, 277]], upw: 3, stairs: 1 }, { t: 'hall', q: [-734, 250, -706, 268], y: KHSY, o: { h: 8, dbl: true, c: [124, 98, 76], rc: [86, 90, 96], bay: 5 } },
          { t: 'lake', e: [-600, 376, 22, 16, 0], kinds: ['momiji', 'sakura'], gap: 0.3 }, { t: 'hall', q: [-650, 410, -630, 420], o: { h: 5.4, c: [124, 98, 76], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 6 } },
          { t: 'disc', at: [-664, 362], r: 7, rz: 5, c: [150, 150, 220], season: 'summer' }, { t: 'disc', at: [-616, 340], r: 7, rz: 5, c: [190, 150, 220], season: 'summer' }, { t: 'disc', at: [-660, 392], r: 6, rz: 4, c: [170, 190, 230], season: 'summer' }],
        paths: [[-640, 426, -640, 404], [-640, 404, -640, 330]], pw: 3, hub: [-640, 404], pos: [-720, 260], top: 30, spots: [[-708, 277], [-640, 404], [-640, 330]], gates: [['S', -640, -640, 426]], trees: { n: 110, kinds: ['momiji', 'sakura', 'pine', null] } } },
      { id: 'hokokuji', type: 'scene', rect: [420, -540, 700, -260], scene: {
        items: [{ t: 'hall', q: [540, -474, 584, -448], o: { h: 6, gab: true, c: [124, 98, 76], rc: [120, 104, 84] } }, { t: 'pav', at: [604, -338], r: 3.6, n: 4 }, { t: 'rock', at: [560, -380], r: 1.4, h: 1.2, n: 2 }],
        paths: [[432, -400, 520, -400], [520, -400, 560, -432], [520, -400, 590, -362]], pw: 2.4, hub: [520, -400], pos: [560, -400], top: 12, spots: [[560, -432], [590, -362], [520, -400]], gates: [['W', -400, 432, -400]], trees: { n: 560, kinds: ['bamboo', 'bamboo', 'bamboo', 'momiji'] } } },
      { id: 'yuigahama', type: 'scene', rect: [-980, 580, 140, 720], scene: { ground: 'walk',
        items: [{ t: 'strip', pts: [[-966, 688], [126, 688]], w: 40, c: [226, 208, 168], y: 0.17 }, { t: 'rail', a: [-966, 612], b: [-308, 612], y: 1.3, cars: 2, c: [60, 110, 80], pos: 0.86 }, { t: 'rail', a: [-292, 612], b: [126, 612], y: 1.3, cars: 0, c: [60, 110, 80] },
          { t: 'box', q: [-290.6, 604, -290, 604.6], y1: 3.4, o: { c: [240, 200, 60], noMap: true }, keep: false }, { t: 'box', q: [-310, 619.4, -309.4, 620], y1: 3.4, o: { c: [240, 200, 60], noMap: true }, keep: false }, { t: 'glow', at: [-290.3, 604.3], y: 3, size: -3, c: [255, 60, 50], cl: 5 }, { t: 'glow', at: [-309.7, 619.7], y: 3, size: -3, c: [255, 60, 50], cl: 5 },
          { t: 'lathe', at: [-760, 960], prof: [[110, 0.2], [86, 16], [44, 30], [0.05, 36]], seg: 16, o: { c: [112, 150, 110], noMap: true }, keep: false }, { t: 'lathe', at: [-760, 960], prof: [[3, 36], [2, 60], [4.4, 62], [4.4, 67], [0.05, 71]], seg: 10, o: { c: [240, 240, 236], cl: 'flood', noMap: true }, keep: false }, { t: 'glow', at: [-760, 960], y: 65, size: 9, c: [255, 240, 200] },
          { t: 'box', q: [-764, 712, -756, 852], y0: 0.6, y1: 1.6, o: { c: [186, 186, 182], noMap: true }, keep: false }, { t: 'row', a: [-950, 664], b: [110, 664], lamp: 1, gap: 44 }, { t: 'sail', at: [-200, 800], ax: 'x' }, { t: 'sail', at: [-420, 840], ax: 'x' }],
        paths: [[-300, 594, -300, 640], [-300, 640, -300, 680], [-300, 680, -700, 684], [-300, 680, 60, 684]], pw: 0, hub: [-300, 640], pos: [-300, 700], top: 6, spots: [[-300, 680], [-700, 684], [60, 684], [-300, 640]], gates: [['N', -300, -300, 594]] } }
    ]
  });
  kamakura.pois = jpPois(kamakura, {
    inn: { n: '巷子裡的小旅館', short: '小旅館', near: [-280, -120], desc: '走路十分鐘到海邊，早上聽得到平交道的聲音。' }, noodle: { n: '吻仔魚丼的店', near: [0, 370], desc: '一整碗的吻仔魚，生的或燙過的。' }, snack: { n: '小町通小吃', near: [-140, -330], street: [[-140, -530], [-140, -130]], desc: '紫芋霜淇淋、烤糰子、吻仔魚可樂餅。' },
    cafe_view: { n: '海邊咖啡', near: [-280, 580], desc: '窗外是海，電車從旁邊開過去。' }, dessert: { n: '小町通・甘味處', near: [-140, -470] }, souvenir: { n: '小町通・土產店', near: [-140, -190] }, tea: { n: '竹寺旁・茶房', near: [280, -120] }
  }).concat([
    { id: 'hachimangu', n: '鶴岡八幡宮', k: 'landmark', zone: 'hachimangu', h: [6, 20], tags: ['history', 'walk', 'view'], desc: '兩個荷花池中間一條參道，穿過舞殿，爬上很長的石階才到朱紅的本宮。' },
    { id: 'daibutsu', n: '大佛', k: 'landmark', zone: 'daibutsu', h: [8, 17], c: 30, tags: ['history', 'quiet'], desc: '露天盤腿坐著的一尊青銅大佛；前面是石板廣場和香爐，三面一圈白牆，背後是山。' },
    { id: 'hase', n: '長谷寺', k: 'landmark', zone: 'hase', h: [8, 17], c: 40, look: 'yuigahama', tags: ['history', 'view', 'quiet'], desc: '石階上去是觀音堂，旁邊的平台看得到海；夏天坡上開滿繡球花。' },
    { id: 'hokokuji', n: '竹寺', k: 'landmark', zone: 'hokokuji', h: [9, 16], c: 40, tags: ['quiet', 'walk'], desc: '一整片很密的竹林，裡面有一間喝抹茶的小亭子。' },
    { id: 'yuigahama', n: '由比濱・海邊的平交道', short: '由比濱', k: 'view', zone: 'yuigahama', h: [0, 24], tags: ['view', 'walk', 'quiet'], desc: '電車貼著海邊開，過了平交道就是沙灘，遠處有一座小島和燈塔。' },
    { id: 'komachi', n: '小町通', k: 'street', lp: [-140, -330], street: [[-140, -530], [-140, -130]], tags: ['walk', 'shop', 'cute'], desc: '很窄的步行街，兩邊都是小吃和雜貨。' }
  ], jpMetro([['m_kamakura', '鎌倉站', -140, -120], ['m_hase', '長谷站', -560, 300], ['m_shichiri', '七里濱站', -840, 580]]));

  /* ── 鎌倉補細（12/07）：若宮大路上的大鳥居、建長寺、繡球花寺、洗錢的弁天、海之家；八幡宮、大佛、長谷寺、竹寺、海邊加細 ── */
  (function () {
    var hc = zoneOf(kamakura, 'hachimangu').scene, db = zoneOf(kamakura, 'daibutsu').scene, hs = zoneOf(kamakura, 'hase').scene, hk = zoneOf(kamakura, 'hokokuji').scene, yu = zoneOf(kamakura, 'yuigahama').scene, k, z, hyd = [];
    // 八幡宮：兩池之間的水道和太鼓橋、池中小島的弁天社和白旗、流鏑馬道、若宮
    hc.items.push({ t: 'water', q: [-42, -627, 42, -613], ax: 'x', rim: false }, { t: 'bridge', at: [0, -620], len: 18, w: 5.4, ax: 'z', arc: 2.4 }, { t: 'isle', at: [-84, -616], r: 8, pav: 6, pr: 3.4, trees: 1, kind: 'pine', rc: [206, 76, 58] },
      { t: 'strip', pts: [[-126, -690], [124, -690]], w: 6, c: [214, 200, 170] }, { t: 'hall', q: [40, -762, 72, -742], o: { h: 5.4, c: [206, 76, 58], rc: [110, 84, 64], noPlq: true, bay: 5 } }, { t: 'pav', at: [-30, -746], r: 3, n: 4, rc: [110, 84, 64] },
      { t: 'row', a: [-12, -572], b: [-12, -606], kind: 'sakura', gap: 11 }, { t: 'row', a: [12, -572], b: [12, -606], kind: 'sakura', gap: 11 }, { t: 'lmglow', at: [0, -884], r: 20, y: KHY + 2.4, n: 10, size: 3, c: [255, 220, 170] });
    [-92, -88, -80, -76].forEach(function (x, i) { hc.items.push({ t: 'box', q: [x - 0.14, -606.3, x + 0.14, -605.7], y0: 0.3, y1: 4.2, o: { c: [244, 244, 240], noMap: true }, keep: false }); });
    // 大佛：參道兩邊的土產店、後面的觀月堂
    db.items.push({ t: 'houses', q: [-750, 112, -716, 148], typ: 'machiya', d: 'kama', sides: { E: true } }, { t: 'houses', q: [-684, 112, -650, 148], typ: 'machiya', d: 'kama', sides: { W: true } }, { t: 'hall', q: [-724, -84, -676, -64], o: { h: 5.4, gab: true, c: [124, 100, 80], rc: [86, 90, 96], noPlq: true } },
      { t: 'row', a: [-708, 86], b: [-708, 36], lantern: 1, gap: 12 }, { t: 'row', a: [-692, 86], b: [-692, 36], lantern: 1, gap: 12 }, { t: 'lmglow', at: [-700, -10], r: 9, y: 2.2, n: 6, size: 4, c: [255, 226, 180] });
    // 長谷寺：鐘樓、三尊小地藏、平台上的燈籠
    hs.items.push({ t: 'pav', at: [-668, 350], r: 3, n: 4, rc: [86, 90, 96] }, { t: 'row', a: [-646, 400], b: [-646, 336], lantern: 1, gap: 10 }, { t: 'lmglow', at: [-720, 260], r: 19, y: KHSY + 2.4, n: 10, size: 3, c: [255, 220, 170] });
    [-632, -630.6, -629.2].forEach(function (x) { hs.items.push({ t: 'lathe', at: [x, 352], prof: [[0.42, 0.15], [0.46, 0.7], [0.3, 0.9], [0.42, 1.25], [0.05, 1.5]], seg: 8, o: { c: [186, 186, 180] }, keep: false }); });
    // 竹寺：枯山水、石燈籠、往竹林深處多一段小徑
    hk.items.push({ t: 'disc', at: [520, -452], r: 12, rz: 8, c: [228, 224, 212] }, { t: 'rock', at: [516, -454], r: 1.2, h: 1.1, n: 2 }, { t: 'rock', at: [526, -448], r: 0.9, h: 0.8, n: 1 }, { t: 'row', a: [440, -396], b: [510, -396], lantern: 1, gap: 14 });
    hk.paths.push([590, -362, 640, -330], [640, -330, 660, -400]); hk.spots.push([660, -400]);
    // 海邊：夏天的海之家和陽傘、立著的衝浪板、救生台；遠處小島上的樹
    for (k = 0; k < 9; k++) yu.items.push({ t: 'box', q: [-880 + k * 96, 668, -866 + k * 96, 677], y1: 3, season: 'summer', o: { c: [[236, 230, 216], [150, 190, 210], [236, 200, 150]][k % 3], seed: k, roof: 'gable', rc: [[90, 150, 190], [226, 110, 90], [240, 200, 96]][k % 3], rise: 1.4, noMap: true }, keep: false },
      { t: 'lathe', at: [-856 + k * 96, 694], prof: [[1.7, 2.1], [0.05, 2.7]], seg: 8, season: 'summer', o: { c: [[226, 96, 96], [240, 236, 226], [90, 160, 200]][k % 3] }, keep: false }, { t: 'box', q: [-856.1 + k * 96, 693.9, -855.9 + k * 96, 694.1], y1: 2.2, season: 'summer', o: { c: [200, 200, 196], noMap: true }, keep: false },
      { t: 'box', q: [-838 + k * 96, 670.6, -837.4 + k * 96, 671], y1: 2.2, o: { c: [[240, 236, 226], [240, 200, 96], [110, 190, 200]][k % 3], noMap: true }, keep: false });
    yu.items.push({ t: 'box', q: [-420, 700, -417, 703], y0: 2.4, y1: 4.6, season: 'summer', o: { c: [240, 236, 226], cr: [226, 96, 96], noMap: true }, keep: false }, { t: 'box', q: [-419.9, 700.1, -419.6, 700.4], y1: 2.4, season: 'summer', o: { c: [200, 200, 196], noMap: true }, keep: false }, { t: 'rock', at: [118, 706], r: 5, h: 5, n: 3 }, { t: 'rock', at: [104, 712], r: 3, h: 3, n: 2 });
    [[-800, 936, 26], [-760, 990, 22], [-720, 950, 26], [-776, 960, 32], [-742, 928, 26], [-790, 984, 20]].forEach(function (q) { yu.items.push({ t: 'tree', at: [q[0], q[1]], y: q[2], h: 12, r: 6, kind: null }); });
    for (z = -698, k = 0; z >= -840; z -= 4.6, k++) { if (z < -748 && z > -770) continue; [-217.4, -214, -206, -202.6].forEach(function (x, i) {   // 繡球花：一叢一叢的圓球，夏天是藍紫色，其餘季節是綠的
      var P = [[1.5, 0.15], [1.7, 0.7], [1.2, 1.3], [0.05, 1.55]], HC = [[124, 150, 224], [170, 150, 226], [140, 180, 232], [196, 160, 220]][(k + i) % 4], xx = x + ((k * 7 + i * 3) % 5 - 2) * 0.12;
      hyd.push({ t: 'lathe', at: [xx, z], prof: P, seg: 7, season: 'summer', o: { c: HC }, keep: false }, { t: 'lathe', at: [xx, z], prof: P, seg: 7, season: 'spring autumn winter', o: { c: [112, 150, 104] }, keep: false }); }); }
    kamakura.zones.push(
      { id: 'kenchoji', type: 'scene', rect: [-560, -960, -280, -680], scene: {
        items: [{ t: 'strip', pts: [[-420, -694], [-420, -806]], w: 7, c: [214, 208, 194] }, { t: 'hall', q: [-432, -712, -408, -704], o: { h: 5, gab: true, c: [124, 100, 80], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 6 } },
          { t: 'hall', q: [-438, -770, -402, -752], o: { h: 12, dbl: true, c: [116, 96, 76], rc: [104, 124, 112], open: true, noMap: true, bay: 7 } }, { t: 'hall', q: [-442, -848, -398, -816], o: { h: 9, dbl: true, c: [116, 96, 76], rc: [86, 90, 96], base: [1.2, 0.6], bay: 5.2 } }, { t: 'hall', q: [-450, -918, -390, -882], o: { h: 10, dbl: true, c: [116, 96, 76], rc: [104, 124, 112], base: [1.2, 0.6], bay: 5.4, noPlq: true } },
          { t: 'pav', at: [-354, -770], r: 3.2, n: 4, rc: [120, 104, 84] }, { t: 'lathe', at: [-354, -770], prof: [[0.9, 1.4], [1.0, 2.2], [0.7, 2.9], [0.2, 3.1]], seg: 10, o: { c: [96, 120, 110] }, keep: false },
          { t: 'tree', at: [-432, -796], kind: 'pine', h: 11, r: 4.6 }, { t: 'tree', at: [-408, -796], kind: 'pine', h: 11, r: 4.6 }, { t: 'tree', at: [-434, -784], kind: 'pine', h: 10, r: 4 }, { t: 'tree', at: [-406, -784], kind: 'pine', h: 10, r: 4 },
          { t: 'lake', e: [-500, -900, 22, 14, 0], kinds: ['momiji', 'pine'], gap: 0.3 }, { t: 'row', a: [-428, -716], b: [-428, -746], kind: 'sakura', gap: 10 }, { t: 'row', a: [-412, -716], b: [-412, -746], kind: 'sakura', gap: 10 }],
        paths: [[-420, -694, -420, -730], [-420, -730, -420, -748], [-420, -748, -420, -776], [-420, -776, -420, -802], [-420, -802, -380, -802], [-380, -802, -380, -900]], pw: 0, hub: [-420, -776], pos: [-420, -832], top: 22, spots: [[-420, -802], [-380, -900], [-420, -730]], gates: [['S', -420, -420, -694]], trees: { n: 140, kinds: ['pine', 'cedar', 'momiji', 'sakura'] } } },
      { id: 'meigetsu', type: 'scene', rect: [-280, -960, -140, -680], scene: {
        items: hyd.concat([{ t: 'hall', q: [-222, -764, -198, -754], o: { h: 5, gab: true, c: [124, 100, 80], rc: [120, 104, 84], open: true, noMap: true, noPlq: true, bay: 6 } }, { t: 'hall', q: [-242, -884, -178, -854], o: { h: 6, gab: true, c: [236, 230, 216], rc: [120, 104, 84], base: [0.8, 0.4], bay: 5 } },
          { t: 'box', q: [-213, -853.9, -207, -853.5], y0: 1.2, y1: 4.2, o: { c: [246, 244, 236], noMap: true }, keep: false }, { t: 'glow', at: [-210, -853.2], y: 2.7, size: 3.6, c: [255, 236, 190] },
          { t: 'disc', at: [-176, -800], r: 14, rz: 10, c: [228, 224, 212] }, { t: 'rock', at: [-180, -802], r: 1.3, h: 1.2, n: 2 }, { t: 'rock', at: [-170, -796], r: 0.9, h: 0.9, n: 1 }, { t: 'row', a: [-216, -842], b: [-216, -846], lantern: 1, gap: 4 }]),
        paths: [[-210, -694, -210, -748], [-210, -748, -210, -770], [-210, -770, -210, -840]], pw: 2.4, hub: [-210, -748], pos: [-210, -868], top: 12, spots: [[-210, -840], [-210, -748]], gates: [['S', -210, -210, -694]], trees: { n: 120, kinds: ['momiji', 'bamboo', null, 'cedar'] } } },
      { id: 'zeniarai', type: 'scene', rect: [-840, -540, -560, -260], scene: {
        items: [{ t: 'hill', e: [-782, -400, 56, 110, 20], trees: 130, kinds: ['cedar', null, 'momiji'] }, { t: 'toriirow', a: [-592, -400], b: [-646, -400] }, { t: 'torii', at: [-584, -400], ax: 'x', s: 1.2 },
          { t: 'disc', at: [-692, -424], r: 9, rz: 7, c: 'water' }, { t: 'hall', q: [-720, -398, -700, -382], o: { h: 4.6, c: [206, 76, 58], rc: [110, 84, 64], noPlq: true, bay: 5 } }, { t: 'rock', at: [-724, -426], r: 4, h: 6, n: 3 }, { t: 'rock', at: [-712, -448], r: 4, h: 5, n: 3 }, { t: 'rock', at: [-686, -452], r: 3.4, h: 4, n: 3 }, { t: 'rock', at: [-662, -444], r: 3, h: 3.4, n: 2 },
          { t: 'lmglow', at: [-692, -424], r: 7, y: 1.4, n: 8, size: 2.4, c: [255, 214, 150] }, { t: 'row', a: [-668, -392], b: [-696, -376], lantern: 1, gap: 8 }],
        paths: [[-574, -400, -590, -400], [-590, -400, -650, -400], [-650, -400, -678, -408], [-650, -400, -690, -374]], pw: 0, hub: [-650, -400], pos: [-700, -410], top: 10, spots: [[-678, -408], [-690, -374], [-650, -400]], gates: [['E', -400, -574, -400]], trees: { n: 120, kinds: ['cedar', null, 'momiji'] } } });
    kamakura.pois.push(
      { id: 'kenchoji', n: '建長寺', k: 'landmark', zone: 'kenchoji', h: [8.5, 16.5], c: 50, tags: ['history', 'quiet', 'walk'], desc: '總門、很高的三門、佛殿、法堂排成一直線，兩邊是幾棵很老的柏樹。' },
      { id: 'meigetsu', n: '繡球花寺', k: 'landmark', zone: 'meigetsu', h: [9, 16], c: 50, tags: ['quiet', 'walk', 'cute'], desc: '石階兩邊種滿繡球花，夏天整條路是藍色的；本堂牆上開著一扇圓窗，後面還有一片夏天開紫花的菖蒲田。' },
      { id: 'zeniarai', n: '洗錢的弁天', k: 'landmark', zone: 'zeniarai', h: [8, 16.5], tags: ['history', 'local', 'quiet'], desc: '穿過一串小鳥居，三面岩壁圍著一池泉水，岩壁上有洞口和一道細細的瀑布；架子上放著洗硬幣用的竹籃。' });
    kamakura.plan.views = ['hachimangu', 'daibutsu', 'hase', 'yuigahama', 'kenchoji'];
    kamakura.admin.push(['山之內', '建長寺、繡球花寺', 90, ['建長寺', '繡球花寺']], ['佐助', '洗錢的弁天', 50, ['洗錢的弁天']]);
  })();

  /* ── 鎌倉再細一輪（12/07）：大佛前的石板廣場和迴廊牆、洗錢弁天的岩壁和洞口、繡球花寺的圓窗和後庭、建長寺的唐門和圍牆 ── */
  (function () {
    var db = zoneOf(kamakura, 'daibutsu').scene, zn = zoneOf(kamakura, 'zeniarai').scene, mg = zoneOf(kamakura, 'meigetsu').scene, kc = zoneOf(kamakura, 'kenchoji').scene, k, a, BZ = [96, 120, 110], WW = [236, 230, 216], CAP = [86, 90, 96];
    // 大佛：石板鋪的廣場和參道、三面的迴廊牆、香爐、四角的松樹
    db.items.unshift({ t: 'box', q: [-734, -40, -666, 48], y0: 0.15, y1: 0.3, o: { c: [206, 202, 192], cr: [206, 202, 192], noMap: true }, keep: false }, { t: 'strip', pts: [[-700, 146], [-700, 48]], w: 7, c: [206, 202, 192] });
    db.items.push({ t: 'wall', q: [-738, -46, -738, 44], h: 2.6, c: WW, cap: CAP, noMap: true }, { t: 'wall', q: [-662, -46, -662, 44], h: 2.6, c: WW, cap: CAP, noMap: true }, { t: 'wall', q: [-738, -46, -662, -46], h: 2.6, c: WW, cap: CAP, noMap: true }, { t: 'wall', q: [-738, 50, -710, 50], h: 2.6, c: WW, cap: CAP, noMap: true }, { t: 'wall', q: [-690, 50, -662, 50], h: 2.6, c: WW, cap: CAP, noMap: true },
      { t: 'lathe', at: [-700, 12], prof: [[1.1, 0.3], [0.6, 0.9], [1.4, 1.3], [1.3, 1.9], [0.9, 2.0], [0.05, 2.0]], seg: 10, o: { c: BZ }, keep: false }, { t: 'glow', at: [-700, 12], y: 2.3, size: 2.4, c: [255, 190, 120] },
      { t: 'box', q: [-702.4, 20, -697.6, 22.4], y0: 0.3, y1: 1.2, o: { c: [124, 100, 80], cr: [110, 84, 64], noMap: true }, keep: false },   // 賽錢箱
      { t: 'tree', at: [-726, -32], kind: 'pine', h: 10, r: 4.2 }, { t: 'tree', at: [-674, -32], kind: 'pine', h: 10, r: 4.2 }, { t: 'tree', at: [-728, 38], kind: 'pine', h: 9, r: 3.8 }, { t: 'tree', at: [-672, 38], kind: 'pine', h: 9, r: 3.8 },
      { t: 'row', a: [-722, -20], b: [-722, 30], lantern: 1, gap: 12 }, { t: 'row', a: [-678, -20], b: [-678, 30], lantern: 1, gap: 12 },
      { t: 'keep', q: [-740, -48, -660, 52] }, { t: 'box', q: [-760, -6, -748, 4], y1: 3, o: { c: [124, 100, 80], seed: 3, roof: 'gable', rc: CAP, rise: 1.6, noMap: true } }, { t: 'disc', at: [-640, 0], r: 8, rz: 6, c: 'water' }, { t: 'rock', at: [-634, -6], r: 1.4, h: 1.2, n: 2 }, { t: 'lotus', at: [-642, 2], r: 4 });
    // 洗錢的弁天：泉水三面的岩壁（北邊補上、加高）、岩壁上的洞口和小瀑布、兩座小祠、放竹籃和勺子的架子、洞口前的一串小鳥居
    [[-730, -410, 4.4, 7], [-736, -396, 4, 6], [-700, -456, 4, 6.4], [-674, -452, 3.6, 5], [-652, -432, 3, 4], [-734, -440, 4.6, 7.4]].forEach(function (q) { zn.items.push({ t: 'rock', at: [q[0], q[1]], r: q[2], h: q[3], n: 3 }); });
    zn.items.push({ t: 'box', q: [-730.2, -443, -729.4, -437], y1: 3.2, o: { c: [34, 30, 28], noMap: true }, keep: false }, { t: 'beam', a: [-700, 6.0, -455], b: [-700, 0.3, -451.4], w: 0.9, c: [214, 232, 240] }, { t: 'glow', at: [-728, -440], y: 1.6, size: 2.6, c: [255, 190, 120] },
      { t: 'pav', at: [-676, -428], r: 2, n: 4, rc: [206, 76, 58] }, { t: 'pav', at: [-704, -402], r: 2, n: 4, rc: [206, 76, 58] }, { t: 'toriirow', a: [-710, -440], b: [-727, -440] },
      { t: 'box', q: [-686, -412.6, -678, -411.6], y0: 0.9, y1: 1.1, o: { c: [150, 124, 90], noMap: true }, keep: false }, { t: 'box', q: [-685.8, -412.3, -685.4, -411.9], y1: 0.9, o: { c: [150, 124, 90], noMap: true }, keep: false }, { t: 'box', q: [-678.6, -412.3, -678.2, -411.9], y1: 0.9, o: { c: [150, 124, 90], noMap: true }, keep: false },
      { t: 'rock', at: [-600, -390], r: 3.4, h: 5, n: 2 }, { t: 'rock', at: [-600, -410], r: 3.4, h: 5, n: 2 }, { t: 'row', a: [-660, -396], b: [-690, -396], lantern: 1, gap: 10 });
    for (k = 0; k < 5; k++) zn.items.push({ t: 'lathe', at: [-684.6 + k * 1.3, -412.1], prof: [[0.36, 1.1], [0.44, 1.3], [0.05, 1.32]], seg: 8, o: { c: [196, 170, 120] }, keep: false });   // 竹籃
    // 繡球花寺：本堂牆上的圓窗（八段木框圍成一圈）、後面的菖蒲田、枯山水後面的白牆、小茶屋、兩尊小地藏
    for (k = 0; k < 10; k++) { a = k * Math.PI / 5; mg.items.push({ t: 'beam', a: [-210 + Math.cos(a) * 1.8, 2.9 + Math.sin(a) * 1.8, -853.6], b: [-210 + Math.cos(a + Math.PI / 5) * 1.8, 2.9 + Math.sin(a + Math.PI / 5) * 1.8, -853.6], w: 0.3, c: [96, 76, 60] }); }
    mg.items.push({ t: 'wall', q: [-194, -812, -158, -812], h: 2, c: WW, cap: CAP, noMap: true }, { t: 'box', q: [-172, -842, -156, -830], y1: 3.2, o: { c: [124, 100, 80], seed: 5, roof: 'gable', rc: [120, 104, 84], rise: 2, noMap: true } },
      { t: 'lathe', at: [-204.6, -772], prof: [[0.42, 0.15], [0.46, 0.7], [0.3, 0.9], [0.42, 1.25], [0.05, 1.5]], seg: 8, o: { c: [186, 186, 180] }, keep: false }, { t: 'lathe', at: [-215.4, -772], prof: [[0.42, 0.15], [0.46, 0.7], [0.3, 0.9], [0.42, 1.25], [0.05, 1.5]], seg: 8, o: { c: [186, 186, 180] }, keep: false },
      { t: 'keep', q: [-238, -930, -182, -902] }, { t: 'disc', at: [-210, -916], r: 26, rz: 12, c: [150, 172, 138] }, { t: 'disc', at: [-232, -924], r: 5, rz: 3, c: 'water' });
    for (k = 0; k < 56; k++) mg.items.push({ t: 'lathe', at: [-231 + (k % 14) * 3.2, -923 + Math.floor(k / 14) * 4.4 + (k % 2) * 1.4], prof: [[0.7, 0.15], [1.1, 0.8], [0.5, 1.4], [0.05, 1.5]], seg: 6, season: 'summer', o: { c: [[150, 110, 200], [120, 110, 210], [236, 230, 240]][k % 3] }, keep: false },
      { t: 'lathe', at: [-231 + (k % 14) * 3.2, -923 + Math.floor(k / 14) * 4.4 + (k % 2) * 1.4], prof: [[0.5, 0.15], [0.8, 0.7], [0.05, 1.2]], seg: 6, season: 'spring autumn winter', o: { c: [112, 150, 104] }, keep: false });
    // 建長寺：法堂和方丈之間的唐門（黑漆金飾）、兩側的白牆、中軸上的石燈籠
    kc.items.push({ t: 'hall', q: [-428, -870, -412, -862], o: { h: 4.4, gab: true, c: [56, 48, 44], rc: [104, 124, 112], open: true, noMap: true, noPlq: true, bay: 5 } }, { t: 'glow', at: [-420, -861], y: 3.6, size: 2.6, c: [255, 214, 120] },
      { t: 'wall', q: [-462, -866, -430, -866], h: 2.4, c: WW, cap: CAP, noMap: true }, { t: 'wall', q: [-410, -866, -392, -866], h: 2.4, c: WW, cap: CAP, noMap: true }, { t: 'wall', q: [-468, -700, -468, -940], h: 2.4, c: WW, cap: CAP, noMap: true },
      { t: 'row', a: [-428, -806], b: [-428, -812], lantern: 1, gap: 6 }, { t: 'row', a: [-412, -806], b: [-412, -812], lantern: 1, gap: 6 }, { t: 'row', a: [-430, -852], b: [-410, -852], lantern: 1, gap: 20 });
  })();

  /* ───────── 神戶：港邊的紅色高塔、白色骨架的博物館、摩天輪、北野的洋館、南京町、生田神社、元町拱廊、背後一整排山 ───────── */
  var kobeArc = [];
  [632, 652, 672].forEach(function (z) { kobeArc.push({ t: 'beam', a: [34, 0.3, z], b: [56, 30, z], w: 1, c: [240, 240, 236] }, { t: 'beam', a: [56, 30, z], b: [84, 30, z], w: 1, c: [240, 240, 236] }, { t: 'beam', a: [84, 30, z], b: [106, 0.3, z], w: 1, c: [240, 240, 236] }); });
  var kobe = jpCity({
    id: 'kobe', name: '神戶', en: 'KOBE', lat: 34.69, lng: 135.19, seed: 20261226, meet: '黃昏在港邊的紅塔底下會合', outerHills: [[0, -1500, 1900, 560, 230, 760]],
    xs: jpGrid(-1120, 1120, { '0': ['ave', '花之路'] }), zs: jpGrid(-820, 720, { '-120': ['ave', '中央幹線'], '440': ['st', '海岸通'] }),
    water: [[-9999, 720, 9999, 9999]], riverPath: [[-1700, 860], [0, 900], [1700, 860]],
    neon: [{ axis: 'x', at: 140, from: 20, to: 300, big: 1 }, { axis: 'z', at: 160, from: -700, to: -140 }, { axis: 'z', at: 20, from: -280, to: 560, big: 1 }], arcades: [{ a: [-690, 160], b: [-150, 160], w: 9.6 }, { a: [140, 30], b: [140, 290], w: 9.6 }],
    over: [{ axis: 'z', at: 160, from: -700, to: -140, cls: 'ped', name: '元町商店街' }, { axis: 'x', at: 140, from: 20, to: 300, cls: 'ped', name: '中央街' }],
    commercial: [{ axis: 'z', at: 160, from: -700, to: -140 }, { axis: 'x', at: 140, from: 20, to: 300 }, { axis: 'z', at: 20, from: -280, to: 560 }, { axis: 'x', at: 0, from: -540, to: 440 }, { axis: 'z', at: -540, from: -280, to: 280 }, { axis: 'z', at: 440, from: -560, to: 560 }],
    admin: [['中央區', '港邊、元町、南京町、三宮、北野', 220, ['港邊的紅塔', '美利堅公園', '南京町', '生田神社', '北野的洋館', '元町商店街']], ['兵庫區', '', 40, []], ['灘區', '', 40, []], ['長田區', '', 30, []], ['東灘區', '', 30, []]],
    note: '這一版是壓縮還原：北邊一整排山，南邊是海，城市夾在中間。山腳是北野的洋館，往下是三宮和元町，最南邊是港邊的紅塔。山上的夜景台、有馬溫泉都在城外，沒有建；船只是停著的。價錢是虛擬貨幣，不是日圓。',
    rects: [[-280, 300, 0, 440, 'kyoryuchi'], [140, 160, 280, 440, 'kyoryuchi'], [-280, -260, 560, 160, 'center'], [-700, 20, -140, 440, 'sakariba'], [-560, -820, 560, -260, 'yamate'], [-1120, 440, 1120, 720, 'bay']],
    districts: { kyoryuchi: { name: '舊居留地', typo: [['perim', 0.75], ['mid', 0.25]], floors: [5, 8], tower: [12, 16] } },
    gates: [{ t: 'torii', at: [-692, 160], ax: 'x', w: 9.6, h: 7, c: [236, 236, 232] }, { t: 'torii', at: [-148, 160], ax: 'x', w: 9.6, h: 7, c: [236, 236, 232] }, { t: 'torii', at: [140, 28], ax: 'z', w: 9.6, h: 7, c: [110, 150, 190] }],
    plan: { views: ['porttower', 'kitano', 'meriken', 'ikuta', 'nankin'], rainViews: ['cafe_kissa', 'tea'], firstView: 'kitano', night: ['porttower', 'nankin', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'porttower' },
    home: { look: [0, 0, 0], pos: [-600, 1600, 2300], fov: 30 }, metro: [{ id: 'S', name: '地下鐵', color: '#7FB894', stops: ['m_shinkobe', 'm_sannomiya', 'm_kmotomachi', 'm_harbor'] }],
    zones: [
      { id: 'meriken', type: 'scene', rect: [-280, 440, 280, 720], scene: {
        items: [{ t: 'lathe', at: [-120, 624], prof: [[9, 0.15], [5.6, 36], [4.4, 58], [5.4, 80], [7.6, 90], [7.6, 98], [3.2, 102], [0.6, 108]], seg: 16, o: { c: [214, 60, 50], cl: 'flood' } }, { t: 'lathe', at: [-120, 624], prof: [[7.8, 90.2], [7.8, 97.8]], seg: 16, o: { c: [240, 240, 236], st: 'curtain', cl: 'office' }, keep: false }, { t: 'lmglow', at: [-120, 624], r: 8, y: 94, n: 10, size: 6, c: [255, 200, 160] }, { t: 'glow', at: [-120, 624], y: 110, size: -7, c: [255, 90, 80], cl: 5 },
          { t: 'box', q: [30, 626, 110, 678], y1: 8, o: { st: 'curtain', cl: 'shop', c: [236, 238, 240], seed: 3 } }, { t: 'box', q: [150, 640, 252, 682], y1: 46, o: { st: 'res', cl: 'res', c: [240, 240, 236], seed: 5 } }, { t: 'box', q: [160, 646, 242, 676], y0: 46, y1: 58, o: { st: 'res', cl: 'res', c: [240, 240, 236], seed: 7, noMap: true }, keep: false },
          { t: 'wheel', at: [-230, 566], r: 24, ax: 'z', n: 16 }, { t: 'disc', at: [0, 600], r: 22, c: 'cream', pave: 1 }, { t: 'row', a: [-260, 706], b: [260, 706], lamp: 1, gap: 36 }, { t: 'row', a: [-80, 520], b: [80, 520], kind: 'ginkgo', gap: 16 }]
          .concat(kobeArc, jpShip(-60, 728, 60, 752)),
        paths: [[0, 450, 0, 560], [0, 560, 0, 700], [0, 560, -90, 600], [0, 560, 60, 604]], pw: 3, hub: [0, 560], pos: [-120, 624], top: 108, spots: [[0, 700], [-90, 600], [60, 604], [0, 560]], gates: [['N', 0, 0, 450]], trees: { n: 40, kinds: [null, 'pine', 'ginkgo'] } } },
      { id: 'kitano', type: 'scene', rect: [-280, -820, 280, -540], scene: {
        items: [{ t: 'hill', e: [0, -772, 250, 36, 14], trees: 170, kinds: ['cedar', null, 'sakura'] },
          { t: 'box', q: [-60, -702, -30, -678], y1: 9, o: { st: 'lilong', c: [176, 92, 72], seed: 3, roof: 'hip', rc: [96, 100, 108], rise: 4 } }, { t: 'lathe', at: [-36, -684], prof: [[2.4, 9], [2.4, 14], [0.1, 20]], seg: 4, o: { c: [96, 100, 108] }, keep: false },
          { t: 'box', q: [10, -706, 40, -682], y1: 8, o: { st: 'res', c: [176, 206, 170], seed: 5, roof: 'hip', rc: [120, 96, 84], rise: 3.4 } }, { t: 'box', q: [80, -694, 112, -668], y1: 8, o: { st: 'res', c: [176, 166, 156], seed: 7, roof: 'hip', rc: [96, 100, 108], rise: 3.4 } }, { t: 'lathe', at: [112, -668], prof: [[3, 0.15], [3, 9], [0.1, 13]], seg: 8, o: { c: [176, 166, 156] }, keep: false },
          { t: 'box', q: [-142, -698, -112, -674], y1: 8, o: { st: 'res', c: [240, 238, 232], seed: 9, roof: 'hip', rc: [150, 84, 70], rise: 3.4 } }, { t: 'box', q: [150, -640, 184, -616], y1: 8, o: { st: 'res', c: [226, 206, 170], seed: 2, roof: 'hip', rc: [96, 100, 108], rise: 3.4 } }, { t: 'box', q: [-200, -640, -168, -616], y1: 8, o: { st: 'res', c: [196, 210, 226], seed: 4, roof: 'hip', rc: [120, 96, 84], rise: 3.4 } },
          { t: 'disc', at: [0, -646], r: 22, c: 'cream', pave: 1 }, { t: 'row', a: [-8, -560], b: [-8, -620], kind: 'ginkgo', gap: 12 }, { t: 'row', a: [8, -560], b: [8, -620], lamp: 1, gap: 30 }],
        paths: [[0, -552, 0, -646], [0, -646, -22, -664], [0, -646, 60, -654], [0, -646, -100, -654]], pw: 3, hub: [0, -646], pos: [-45, -690], top: 20, spots: [[0, -646], [-22, -664], [60, -654], [-100, -654]], gates: [['S', 0, 0, -552]], trees: { n: 80, kinds: ['sakura', 'ginkgo', null] } } },
      { id: 'nankin', type: 'scene', rect: [-140, 160, 0, 300], scene: { ground: 'walk',
        items: [{ t: 'hall', q: [-122, 220, -114, 240], o: { h: 7, dbl: true, c: [206, 60, 50], rc: [222, 170, 60], open: true, noMap: true, noPlq: true, bay: 10 } }, { t: 'pav', at: [-70, 204], r: 4, n: 6, rc: [206, 60, 50] }, { t: 'row', a: [-108, 224], b: [-16, 224], lantern: 1, gap: 9 }, { t: 'row', a: [-108, 236], b: [-16, 236], lantern: 1, gap: 9 }, { t: 'lmglow', at: [-70, 230], r: 20, y: 5, n: 12, size: 3, c: [255, 120, 90] }],
        paths: [[-130, 230, -70, 230], [-70, 230, -10, 230]], pw: 0, hub: [-70, 230], pos: [-70, 216], top: 10, spots: [[-70, 230]], gates: [['W', 230, -130, 230], ['E', 230, -10, 230]] } },
      { id: 'ikuta', type: 'scene', rect: [0, -260, 140, -120], scene: {
        items: [{ t: 'torii', at: [70, -140], s: 1.5 }, { t: 'hall', q: [56, -190, 84, -182], o: { h: 6.4, c: [206, 76, 58], rc: [110, 84, 64], open: true, noMap: true, noPlq: true, bay: 7 } }, { t: 'hall', q: [50, -242, 90, -216], o: { h: 7, c: [206, 76, 58], rc: [110, 84, 64], base: [1, 0.5], bay: 5 } }],
        paths: [[70, -130, 70, -176], [70, -176, 70, -206]], pw: 3, hub: [70, -176], pos: [70, -228], top: 12, spots: [[70, -206], [70, -176]], gates: [['S', 70, 70, -130]], trees: { n: 60, kinds: [null, 'cedar', 'pine'] } } }
    ]
  });
  kobe.pois = jpPois(kobe, {
    inn: { n: '北野坂・小旅館', short: '小旅館', near: [0, -400], desc: '坡道上的老洋房，窗外是一路往下的燈。' }, yoshoku: { n: '三宮・老派洋食屋', near: [140, 90], desc: '炸牛排、牛肉燴飯。' }, snack: { n: '南京町小吃', near: [-280, 160], street: [[-690, 160], [-150, 160]], desc: '豬肉包、煎餃、烤鴨捲。' },
    dessert: { n: '北野・洋菓子店', near: [0, -540], desc: '起司蛋糕和卡士達布丁。' }, bakery: { n: '坡道上的麵包店', near: [0, -260] }, cafe_view: { n: '港邊咖啡', near: [0, 440] }, souvenir: { n: '元町・土產店', near: [-420, 160] }
  }).concat([
    { id: 'porttower', n: '港邊的紅塔', k: 'deck', zone: 'meriken', h: [9, 22], c: 70, look: 'kitano', tags: ['view'], desc: '中間收腰的紅色高塔，旁邊是白色骨架的博物館和摩天輪。' },
    { id: 'meriken', n: '美利堅公園', k: 'park', lp: [0, 700], zone: 'meriken', h: [0, 24], tags: ['walk', 'view', 'quiet'], desc: '伸進海裡的一塊草地，岸邊停著白色的遊覽船。' },
    { id: 'kitano', n: '北野的洋館', k: 'landmark', zone: 'kitano', h: [9, 18], c: 50, look: 'porttower', tags: ['history', 'walk', 'view'], desc: '山腳的小廣場四周是幾棟老洋房：紅磚尖塔的、淺綠色的、貼魚鱗板的。' },
    { id: 'nankin', n: '南京町', k: 'landmark', zone: 'nankin', h: [0, 24], tags: ['local', 'shop', 'walk'], desc: '穿過牌樓，中間是一座小亭子，滿街紅燈籠。' },
    { id: 'ikuta', n: '生田神社', k: 'landmark', zone: 'ikuta', h: [6, 18], tags: ['history', 'quiet'], desc: '鬧區裡的一片樹林和朱紅社殿。' },
    { id: 'kmotomachi', n: '元町商店街', k: 'street', lp: [-420, 160], street: [[-690, 160], [-150, 160]], tags: ['walk', 'shop'], desc: '很長的拱廊，老牌的洋菓子店和書店。' }
  ], jpMetro([['m_shinkobe', '新神戶站', 0, -540], ['m_sannomiya', '三宮站', 140, -120], ['m_kmotomachi', '元町站', -280, 160], ['m_harbor', '港灣站', -280, 440]]));

  /* ── 神戶補細（12/07）：香草園的纜車與瀑布、東遊園地冬天的燈廊、酒藏、海邊的商場與紅磚倉庫、港口吊車與紅色拱橋；北野、南京町、港邊加細 ── */
  (function () {
    var NB = [420, -700, 120, 100, 30], NY = 0.15 + hillY(NB, 420, -700) + 0.25, OH = kobe.outerHills[0], mk = zoneOf(kobe, 'meriken').scene, kt = zoneOf(kobe, 'kitano').scene, nk = zoneOf(kobe, 'nankin').scene, k, z, lum = [], arch = [], mos = [], kura = [];
    function oy(x, zz) { return outerY(OH, x, zz); }
    // 北野：坡上的天滿神社（鳥居、石階）、多幾棟洋館、尖塔上的風見雞
    kt.items[0].up = [[60, -700], [60, -730], [60, -756]]; kt.items[0].upw = 2.4; kt.items[0].stairs = 1;
    var KTE = [0, -772, 250, 36, 14], ky = 0.15 + hillY(KTE, 60, -772);
    kt.items.push({ t: 'torii', at: [60, -706], s: 1.0, c: [176, 172, 164] }, { t: 'hall', q: [52, -780, 68, -766], y: ky - 0.4, o: { h: 4.4, gab: true, c: [150, 118, 88], rc: [110, 84, 64], noPlq: true, noMap: true, bay: 5 } }, { t: 'lathe', at: [60, -773], prof: [[13, ky - 5], [11.4, ky - 0.4]], seg: 4, o: { c: [150, 146, 138], st: 'stone' }, keep: false },
      { t: 'beam', a: [-36, 20, -684], b: [-36, 22.4, -684], w: 0.1, c: [60, 60, 64] }, { t: 'box', q: [-36.5, -684.2, -35.5, -683.8], y0: 22.2, y1: 23, o: { c: [206, 170, 80], noMap: true }, keep: false },
      { t: 'box', q: [-210, -696, -178, -672], y1: 8, o: { st: 'res', c: [236, 196, 190], seed: 12, roof: 'hip', rc: [96, 100, 108], rise: 3.4 } }, { t: 'box', q: [150, -700, 180, -676], y1: 8.6, o: { st: 'res', c: [240, 238, 232], seed: 14, roof: 'gable', rc: [70, 110, 100], rise: 3.6 } }, { t: 'lathe', at: [180, -676], prof: [[3, 0.15], [3, 10], [0.1, 15]], seg: 8, o: { c: [240, 238, 232] }, keep: false },
      { t: 'box', q: [-110, -640, -80, -616], y1: 7.6, o: { st: 'res', c: [206, 214, 196], seed: 16, roof: 'hip', rc: [150, 84, 70], rise: 3.2 } }, { t: 'box', q: [90, -636, 122, -612], y1: 7.6, o: { st: 'lilong', c: [176, 100, 80], seed: 18, roof: 'hip', rc: [96, 100, 108], rise: 3.2 } },
      { t: 'row', a: [-16, -560], b: [-16, -620], lamp: 1, gap: 30 }, { t: 'lmglow', at: [0, -646], r: 20, y: 2.6, n: 10, size: 3, c: [255, 226, 180] });
    kt.paths.push([60, -654, 60, -700]); kt.spots.push([60, -756]);
    // 南京町：東口的牌樓、兩排掛紅棚的小吃攤
    nk.items.push({ t: 'gate', kind: 'pailou', at: [-20, 230], ax: 'x', w: 9, h: 7.4 });
    for (k = 0; k < 6; k++) nk.items.push({ t: 'box', q: [-106 + k * 15, 208, -97 + k * 15, 214], y1: 2.6, o: { c: [236, 230, 216], cr: [206, 60, 50], seed: k, noMap: true }, keep: false }, { t: 'box', q: [-106 + k * 15, 246, -97 + k * 15, 252], y1: 2.6, o: { c: [236, 230, 216], cr: [206, 60, 50], seed: k + 7, noMap: true }, keep: false }, { t: 'glow', at: [-101.5 + k * 15, 216], y: 2, size: 2.6, c: [255, 200, 130] }, { t: 'glow', at: [-101.5 + k * 15, 244], y: 2, size: 2.6, c: [255, 200, 130] });
    // 港邊：海上的紅色拱橋、人工島、貨櫃碼頭的吊車、棕櫚
    for (k = 0; k < 8; k++) { var z0 = 760 + k * 25, z1 = z0 + 25, y0 = 20 + 46 * (1 - Math.pow((k - 4) / 4, 2)), y1 = 20 + 46 * (1 - Math.pow((k - 3) / 4, 2)); [394, 406].forEach(function (x) { arch.push({ t: 'beam', a: [x, y0, z0], b: [x, y1, z1], w: 1.6, c: [206, 60, 50] }); if (k > 0) arch.push({ t: 'beam', a: [x, y0, z0], b: [x, 20, z0], w: 0.3, c: [206, 60, 50] }); }); }
    arch.push({ t: 'box', q: [392, 722, 408, 1010], y0: 18, y1: 20, o: { c: [176, 182, 190], cr: [120, 124, 130], noMap: true }, keep: false }, { t: 'box', q: [396, 752, 404, 760], y0: 0, y1: 18, o: { c: [186, 186, 182], noMap: true }, keep: false }, { t: 'box', q: [396, 960, 404, 968], y0: 0, y1: 18, o: { c: [186, 186, 182], noMap: true }, keep: false },
      { t: 'box', q: [240, 1010, 980, 1400], y0: 0, y1: 1.4, o: { c: [176, 176, 172], cr: [186, 186, 182], noMap: true }, keep: false }, { t: 'box', q: [300, 1060, 360, 1110], y0: 1.4, y1: 60, o: { st: 'curtain', cl: 'office', c: [176, 190, 206], seed: 3, noMap: true }, keep: false }, { t: 'box', q: [440, 1080, 520, 1130], y0: 1.4, y1: 38, o: { st: 'office', cl: 'office', c: [214, 212, 206], seed: 5, noMap: true }, keep: false });
    [[640, 1030], [720, 1030], [800, 1030], [880, 1030]].forEach(function (q) { Array.prototype.push.apply(arch, jpCrane(q[0], q[1], 'z')); });
    for (k = 0; k < 14; k++) arch.push({ t: 'box', q: [620 + (k % 7) * 40, 1070 + Math.floor(k / 7) * 22, 652 + (k % 7) * 40, 1084 + Math.floor(k / 7) * 22], y0: 1.4, y1: 1.4 + 2.6 * (1 + k % 3), o: { c: [[206, 96, 80], [90, 130, 180], [226, 180, 90], [110, 150, 120]][k % 4], noMap: true }, keep: false });
    Array.prototype.push.apply(mk.items, arch);
    mk.items.push({ t: 'row', a: [-260, 470], b: [260, 470], kind: 'ginkgo', gap: 18 }, { t: 'row', a: [-40, 690], b: [40, 690], bench: 1, gap: 14 }, { t: 'lmglow', at: [70, 652], r: 30, y: 14, n: 8, size: 6, c: [236, 244, 255] });
    // 東遊園地：冬天的燈廊（一道一道拱形的燈）
    for (z = 330; z <= 420; z += 9) [[64, 3, 0], [65.5, 7, 1], [75, 9.6, 2], [84.5, 7, 3], [86, 3, 0]].forEach(function (q, i) { lum.push({ t: 'glow', at: [q[0], z], y: q[1], size: 3.6, c: [[255, 214, 120], [255, 120, 110], [150, 220, 160], [150, 190, 255]][(q[2] + (z / 9 | 0)) % 4], season: 'winter' }); });
    for (z = 330; z <= 420; z += 9) lum.push({ t: 'beam', a: [64, 0.2, z], b: [66, 8, z], w: 0.16, c: [240, 240, 236], season: 'winter' }, { t: 'beam', a: [66, 8, z], b: [75, 10, z], w: 0.16, c: [240, 240, 236], season: 'winter' }, { t: 'beam', a: [75, 10, z], b: [84, 8, z], w: 0.16, c: [240, 240, 236], season: 'winter' }, { t: 'beam', a: [84, 8, z], b: [86, 0.2, z], w: 0.16, c: [240, 240, 236], season: 'winter' });
    for (k = 0; k < 5; k++) mos.push({ t: 'box', q: [-546 + k * 42, 620, -512 + k * 42, 660], y1: 9 + (k % 3) * 2, o: { st: 'shop', cl: 'shop', c: [[226, 150, 96], [206, 96, 90], [240, 204, 124], [150, 170, 200], [236, 190, 170]][k], seed: k + 2, roof: 'gable', rc: [[96, 110, 130], [150, 84, 70], [96, 110, 130], [150, 84, 70], [84, 110, 100]][k], rise: 4 } },
      { t: 'box', q: [-546 + k * 42, 660, -512 + k * 42, 666], y0: 3.4, y1: 3.7, o: { c: [[240, 236, 226], [70, 110, 150], [206, 96, 90], [240, 236, 226], [70, 110, 150]][k], cr: [[240, 236, 226], [70, 110, 150], [206, 96, 90], [240, 236, 226], [70, 110, 150]][k], noMap: true }, keep: false });   // 面海的遮陽棚
    mos.push({ t: 'wheel', at: [-318, 640], r: 20, ax: 'z', n: 16, c: [226, 60, 60] }, { t: 'strip', pts: [[-548, 676], [-296, 676]], w: 9, c: [196, 170, 130] }, { t: 'row', a: [-534, 556], b: [-294, 556], kind: 'ginkgo', gap: 20, h: 8, r: 2.6 }, { t: 'row', a: [-520, 572], b: [-320, 572], bench: 1, gap: 40 });
    for (k = 0; k < 9; k++) mos.push({ t: 'lathe', at: [-536 + k * 26, 676], prof: [[1.7, 2.1], [0.05, 2.7]], seg: 8, o: { c: [[240, 236, 226], [226, 96, 96], [90, 160, 200]][k % 3] }, keep: false }, { t: 'box', q: [-536.1 + k * 26, 675.9, -535.9 + k * 26, 676.1], y1: 2.2, o: { c: [200, 200, 196], noMap: true }, keep: false },
      { t: 'lathe', at: [-536 + k * 26, 676], prof: [[0.9, 0.7], [0.9, 0.8], [0.1, 0.8]], seg: 8, o: { c: [236, 232, 222] }, keep: false }, { t: 'glow', at: [-523 + k * 26, 668], y: 3, size: 2.6, c: [255, 214, 150] });
    [[870, 190, 950, 214], [870, 236, 950, 260], [980, 190, 1090, 220], [990, 300, 1080, 330], [870, 340, 940, 368]].forEach(function (q, i) { kura.push({ t: 'box', q: q, y1: 3, o: { c: [70, 60, 54], noMap: false, seed: i } }, { t: 'box', q: q, y0: 3, y1: 8, o: { c: [240, 238, 232], seed: i + 5, roof: 'gable', rc: [84, 88, 96], rise: 3.4, noMap: true }, keep: false }); });
    [[1000, 350, 1090, 378], [884, 314, 930, 330]].forEach(function (q, i) { kura.push({ t: 'box', q: q, y1: 3, o: { c: [70, 60, 54], seed: i + 20 } }, { t: 'box', q: q, y0: 3, y1: 8, o: { c: [240, 238, 232], seed: i + 25, roof: 'gable', rc: [84, 88, 96], rise: 3.4, noMap: true }, keep: false }); });
    [[910, 202], [910, 248], [1035, 205], [1035, 315], [905, 354], [1045, 364]].forEach(function (c2, i) { kura.push({ t: 'box', q: [c2[0] - 4, c2[1] - 1.3, c2[0] + 4, c2[1] + 1.3], y0: 10.2, y1: 11.6, o: { c: [240, 238, 232], seed: i, roof: 'gable', rc: [84, 88, 96], rise: 0.9, noMap: true }, keep: false }); });   // 屋脊上的小氣樓
    for (k = 0; k < 6; k++) kura.push({ t: 'lathe', at: [966 + (k < 3 ? k * 1.5 : k < 5 ? 0.75 + (k - 3) * 1.5 : 1.5), 262], prof: [[0.5, 0.15 + (k < 3 ? 0 : k < 5 ? 0.92 : 1.84)], [0.66, 0.6 + (k < 3 ? 0 : k < 5 ? 0.92 : 1.84)], [0.5, 1.05 + (k < 3 ? 0 : k < 5 ? 0.92 : 1.84)], [0.05, 1.05 + (k < 3 ? 0 : k < 5 ? 0.92 : 1.84)]], seg: 8, o: { c: k % 2 ? [226, 214, 180] : [240, 236, 226] }, keep: false });   // 門口堆成三層的酒桶
    [[946, 284], [949.6, 284], [946, 287.6], [1068, 340], [1071.6, 340]].forEach(function (c2) { kura.push({ t: 'lathe', at: c2, prof: [[1.4, 0.15], [1.7, 1.2], [1.6, 2.4], [1.45, 2.4], [1.45, 2.2], [0.05, 2.2]], seg: 12, o: { c: [150, 112, 78] }, keep: false }, { t: 'lathe', at: c2, prof: [[1.66, 0.8], [1.74, 1.0]], seg: 12, o: { c: [70, 60, 54] }, keep: false }, { t: 'lathe', at: c2, prof: [[1.7, 1.7], [1.68, 1.9]], seg: 12, o: { c: [70, 60, 54] }, keep: false }); });   // 釀酒的大木桶
    kura.push({ t: 'strip', pts: [[854, 300], [960, 300], [960, 240]], w: 5, c: [206, 202, 192] }, { t: 'wall', q: [950, 214, 950, 236], h: 2.4, c: [70, 60, 54], cap: [84, 88, 96], noMap: true }, { t: 'wall', q: [870, 260, 870, 290], h: 2.4, c: [70, 60, 54], cap: [84, 88, 96], noMap: true }, { t: 'wall', q: [870, 276, 944, 276], h: 2.4, c: [70, 60, 54], cap: [84, 88, 96], noMap: true }, { t: 'wall', q: [980, 220, 980, 300], h: 2.4, c: [70, 60, 54], cap: [84, 88, 96], noMap: true },
      { t: 'pav', at: [1010, 250], r: 2.2, n: 4, rc: [84, 88, 96] }, { t: 'lathe', at: [1010, 250], prof: [[1.0, 0.15], [1.0, 0.9], [0.8, 0.9], [0.8, 0.3]], seg: 10, o: { c: [176, 170, 158], st: 'stone' }, keep: false },   // 井
      { t: 'tree', at: [1000, 270], kind: 'pine', h: 8, r: 3.4 }, { t: 'tree', at: [1060, 250], kind: 'pine', h: 9, r: 3.8 }, { t: 'tree', at: [900, 226], kind: 'pine', h: 7, r: 3 }, { t: 'tree', at: [1100, 340], kind: 'pine', h: 8, r: 3.4 }, { t: 'row', a: [866, 306], b: [950, 306], lantern: 1, gap: 14 },
      { t: 'box', q: [986, 228, 1080, 296], y0: 0.15, y1: 0.24, o: { c: [214, 206, 188], cr: [214, 206, 188], noMap: true }, keep: false }, { t: 'box', q: [874, 280, 944, 296], y0: 0.15, y1: 0.24, o: { c: [214, 206, 188], cr: [214, 206, 188], noMap: true }, keep: false },   // 院子裡的碎石地
      { t: 'tree', at: [1070, 284], kind: 'pine', h: 8, r: 3.4 }, { t: 'tree', at: [992, 236], kind: 'pine', h: 7, r: 3 }, { t: 'tree', at: [880, 288], kind: 'pine', h: 7, r: 3 }, { t: 'tree', at: [1104, 250], kind: 'pine', h: 9, r: 3.6 }, { t: 'tree', at: [1104, 200], kind: 'pine', h: 8, r: 3.2 }, { t: 'tree', at: [960, 360], kind: 'pine', h: 8, r: 3.4 }, { t: 'tree', at: [972, 384], kind: 'pine', h: 7, r: 3 },
      { t: 'row', a: [1086, 232], b: [1086, 292], lantern: 1, gap: 20 }, { t: 'rock', at: [1024, 280], r: 1.4, h: 1.1, n: 2 }, { t: 'rock', at: [1050, 236], r: 1.1, h: 0.9, n: 2 },
      { t: 'box', q: [951.7, 225.7, 952.3, 226.3], y1: 6.4, o: { c: [70, 60, 54], noMap: true }, keep: false }, { t: 'box', q: [967.7, 225.7, 968.3, 226.3], y1: 6.4, o: { c: [70, 60, 54], noMap: true }, keep: false },
      { t: 'box', q: [952.6, 225.8, 958.6, 226.2], y0: 4.6, y1: 6.2, o: { c: [246, 244, 236], cr: [246, 244, 236], noMap: true }, keep: false }, { t: 'box', q: [961.4, 225.8, 967.4, 226.2], y0: 4.6, y1: 6.2, o: { c: [246, 244, 236], cr: [246, 244, 236], noMap: true }, keep: false }, { t: 'glow', at: [960, 228], y: 3, size: 2.6, c: [255, 214, 150] });   // 門柱和白暖簾
    // 香草園（再細一輪）：平台上一畦一畦的薰衣草和花、坡上一道一道的花帶（春夏秋有顏色，冬天是綠的）、溫室的白骨架、小塔樓、白欄杆、朝南伸出去的觀景台
    var herb = [], HC = [[170, 150, 220], [240, 200, 96], [226, 120, 140], [244, 240, 232]], hi, hj, ha, hx, hz, hg;
    for (hi = 0; hi < 3; hi++) for (hj = 0; hj < 6; hj++) { hx = 437 + hi * 2.6; hz = -716 + hj * 2.4; herb.push({ t: 'lathe', at: [hx, hz], prof: [[0.9, NY], [1.1, NY + 0.6], [0.5, NY + 1.1], [0.05, NY + 1.2]], seg: 6, season: 'spring summer autumn', o: { c: HC[0] }, keep: false }, { t: 'lathe', at: [hx, hz], prof: [[0.8, NY], [0.9, NY + 0.5], [0.05, NY + 0.9]], seg: 6, season: 'winter', o: { c: [112, 150, 104] }, keep: false }); }
    for (hi = 0; hi < 8; hi++) { hx = 436 + (hi % 4) * 2.6; hz = -694 + Math.floor(hi / 4) * 2.6; herb.push({ t: 'lathe', at: [hx, hz], prof: [[0.8, NY], [1.0, NY + 0.6], [0.5, NY + 1.0], [0.05, NY + 1.1]], seg: 6, o: { c: HC[1 + hi % 3] }, keep: false }); }
    for (hi = 0; hi < 4; hi++) for (hj = 0; hj < 13 + hi * 2; hj++) { ha = Math.PI * (0.12 + 0.50 * hj / (12 + hi * 2)); hx = 420 + Math.cos(ha) * (36 + hi * 6); hz = -700 + Math.sin(ha) * (36 + hi * 6); hg = 0.15 + hillY(NB, hx, hz);
      herb.push({ t: 'lathe', at: [hx, hz], prof: [[1.2, hg - 0.2], [1.5, hg + 0.6], [0.9, hg + 1.2], [0.05, hg + 1.3]], seg: 6, season: 'spring summer autumn', o: { c: HC[hi] }, keep: false }, { t: 'lathe', at: [hx, hz], prof: [[1.1, hg - 0.2], [1.2, hg + 0.5], [0.05, hg + 1.0]], seg: 6, season: 'winter', o: { c: [112, 150, 104] }, keep: false }); }
    herb.push({ t: 'keep', q: [396, -692, 478, -642] });
    for (hi = 0; hi <= 5; hi++) herb.push({ t: 'beam', a: [400 + hi * 4, NY + 6.5, -718], b: [400 + hi * 4, NY + 9.1, -709], w: 0.22, c: [244, 244, 240] }, { t: 'beam', a: [400 + hi * 4, NY + 6.5, -700], b: [400 + hi * 4, NY + 9.1, -709], w: 0.22, c: [244, 244, 240] });
    herb.push({ t: 'beam', a: [400, NY + 9.15, -709], b: [420, NY + 9.15, -709], w: 0.3, c: [244, 244, 240] }, { t: 'lathe', at: [432, -680], prof: [[2.2, NY], [2.2, NY + 9], [2.6, NY + 9.2], [0.05, NY + 13.4]], seg: 8, o: { c: [240, 236, 226] }, keep: false }, { t: 'glow', at: [432, -680], y: NY + 8, size: 3, c: [255, 226, 180] },
      { t: 'box', q: [410, -676, 430, -664], y0: NY - 0.4, y1: NY, o: { c: [176, 150, 116], cr: [176, 150, 116], noMap: true }, keep: false }, { t: 'box', q: [411, -665.4, 411.6, -664.8], y0: NY - 9, y1: NY - 0.4, o: { c: [120, 96, 72], noMap: true }, keep: false }, { t: 'box', q: [428.4, -665.4, 429, -664.8], y0: NY - 9, y1: NY - 0.4, o: { c: [120, 96, 72], noMap: true }, keep: false },
      { t: 'beam', a: [410, NY + 1, -664], b: [430, NY + 1, -664], w: 0.18, c: [244, 244, 240] }, { t: 'beam', a: [410, NY + 1, -676], b: [410, NY + 1, -664], w: 0.18, c: [244, 244, 240] }, { t: 'beam', a: [430, NY + 1, -676], b: [430, NY + 1, -664], w: 0.18, c: [244, 244, 240] });
    for (hi = 0; hi < 24; hi++) { var b0 = hi * Math.PI / 12, b1 = (hi + 1) * Math.PI / 12, bm = (b0 + b1) / 2; if (Math.abs(bm - Math.PI * 0.75) < 0.2 || (bm > 0.33 * Math.PI && bm < 0.67 * Math.PI)) continue;   // 石階上來的地方和觀景台前面不圍
      herb.push({ t: 'beam', a: [420 + Math.cos(b0) * 29.4, NY + 1, -700 + Math.sin(b0) * 29.4], b: [420 + Math.cos(b1) * 29.4, NY + 1, -700 + Math.sin(b1) * 29.4], w: 0.18, c: [244, 244, 240] }, { t: 'box', q: [420 + Math.cos(b0) * 29.4 - 0.14, -700 + Math.sin(b0) * 29.4 - 0.14, 420 + Math.cos(b0) * 29.4 + 0.14, -700 + Math.sin(b0) * 29.4 + 0.14], y0: NY, y1: NY + 1.1, o: { c: [244, 244, 240], noMap: true }, keep: false }); }
    kobe.zones.push(
      { id: 'nunobiki', type: 'scene', rect: [280, -820, 560, -540], scene: {
        items: [{ t: 'hill', e: NB, top: 30, trees: 170, kinds: ['cedar', null, 'sakura', 'momiji'], up: [[330, -600], [356, -632], [384, -664], [402, -682]], upw: 2.6, stairs: 1 }, { t: 'lathe', at: [420, -700], prof: [[35, NY - 12], [30.4, NY - 0.2]], seg: 22, o: { c: [176, 170, 158], st: 'stone' }, keep: false },
          { t: 'box', q: [400, -718, 420, -700], y0: NY, y1: NY + 6.4, o: { st: 'curtain', cl: 'flood', c: [214, 230, 226], seed: 3, roof: 'gable', rc: [200, 220, 216], rise: 2.6 } }, { t: 'box', q: [420, -690, 432, -680], y0: NY, y1: NY + 6, o: { st: 'res', c: [240, 236, 226], seed: 5, roof: 'hip', rc: [150, 84, 70], rise: 2 } },
          { t: 'box', q: [306, -586, 324, -568], y1: 9, o: { st: 'curtain', cl: 'shop', c: [214, 222, 230], seed: 7 } }, { t: 'box', q: [344, -576, 404, -558], y1: 12, o: { st: 'office', cl: 'shop', c: [236, 236, 232], seed: 9 } },
          { t: 'ropeway', a: [315, 9.4, -577], b: [426, NY + 6.4, -685], n: 5, cs: 1.3, tk: 0.2, c: [206, 70, 56], pylons: 1 }, { t: 'ropeway', a: [426, NY + 6.4, -685], b: [520, oy(520, -1190) + 4, -1190], n: 9, cs: 1.3, tk: 0.2, c: [206, 70, 56], pylons: 4, gy: oy },
          { t: 'box', q: [508, -1202, 532, -1182], y0: oy(520, -1190) - 3, y1: oy(520, -1190) + 6, o: { st: 'res', c: [240, 236, 226], seed: 11, roof: 'hip', rc: [150, 84, 70], rise: 2.4, noMap: true }, keep: false }, { t: 'glow', at: [520, -1190], y: oy(520, -1190) + 8, size: 8, c: [255, 236, 200] },
          { t: 'disc', at: [322, -768], r: 9, rz: 7, c: 'water' }, { t: 'lmglow', at: [420, -700], r: 28, y: NY + 2.4, n: 10, size: 3, c: [255, 226, 180] }].concat(slopeLine(NB, [392, -724], [334, -764], 6, 3.6, [228, 240, 248], 0.4), herb),
        paths: [[330, -552, 330, -600], [402, -682, 410, -694]], pw: 0, hub: [330, -600], pos: [420, -700], top: NY + 14, spots: [[410, -694], [402, -682], [330, -600]], gates: [['S', 330, 330, -600]], trees: { n: 80, kinds: ['sakura', 'cedar', null] } } },
      { id: 'higashi', type: 'scene', rect: [0, 160, 140, 440], scene: {
        items: lum.concat([{ t: 'box', q: [24, 176, 58, 214], y1: 112, o: { st: 'curtain', cl: 'office', c: [176, 190, 206], seed: 3 } }, { t: 'disc', at: [75, 300], r: 10, c: 'water' }, { t: 'lmglow', at: [75, 300], r: 7, y: 0.8, n: 8, size: 2.4, c: [170, 210, 240] },
          { t: 'disc', at: [104, 204], r: 8, y: 0.2, c: [240, 200, 96] }, { t: 'disc', at: [104, 204], r: 5.4, y: 0.21, c: [226, 110, 120] }, { t: 'beam', a: [104, 0.5, 204], b: [108, 0.5, 200], w: 0.3, c: [240, 240, 236] }, { t: 'beam', a: [104, 0.5, 204], b: [104, 0.5, 210], w: 0.3, c: [240, 240, 236] },
          { t: 'row', a: [28, 240], b: [28, 420], gap: 15, h: 9, r: 3.4 }, { t: 'row', a: [122, 240], b: [122, 420], kind: 'ginkgo', gap: 15, h: 8, r: 2.6 }, { t: 'row', a: [60, 336], b: [60, 414], bench: 1, bx: 1, gap: 26, season: 'spring summer autumn' },
          { t: 'lathe', at: [104, 204], prof: [[8.8, 0.15], [8.6, 0.6], [8.0, 0.6], [8.0, 0.22]], seg: 20, o: { c: [200, 196, 186], st: 'stone' }, keep: false }, { t: 'lathe', at: [75, 300], prof: [[1.6, 0.2], [0.9, 1.6], [2.2, 2.0], [0.1, 3.6]], seg: 10, o: { c: [176, 170, 158] }, keep: false },
          { t: 'box', q: [103, 329, 105, 331], y1: 1.2, o: { c: [176, 170, 158], st: 'stone', noMap: true }, keep: false }, { t: 'box', q: [103.3, 329.3, 104.7, 330.7], y0: 1.2, y1: 2.6, o: { st: 'curtain', c: [214, 230, 236], noMap: true }, keep: false }, { t: 'glow', at: [104, 330], y: 1.9, size: 3, c: [255, 190, 110] },   // 玻璃罩裡一直點著的一盞燈
          { t: 'row', a: [92, 232], b: [92, 322], lamp: 1, gap: 30 }, { t: 'row', a: [46, 232], b: [46, 322], lamp: 1, gap: 30 }, { t: 'row', a: [96, 350], b: [96, 410], bench: 1, bx: 1, gap: 20 }]
          .concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (i) { var an = i * Math.PI / 6; return { t: 'lathe', at: [104 + Math.cos(an) * 6.8, 204 + Math.sin(an) * 6.8], prof: [[0.6, 0.2], [0.8, 0.6], [0.4, 1.0], [0.05, 1.05]], seg: 6, o: { c: i % 3 === 0 ? [244, 240, 232] : [[226, 110, 120], [240, 200, 96]][i % 2] }, keep: false }; }))),
        paths: [[75, 170, 75, 286], [75, 286, 58, 300], [58, 300, 75, 316], [75, 316, 75, 360], [75, 360, 75, 426]], pw: 3, hub: [75, 286], pos: [75, 300], top: 12, spots: [[75, 286], [75, 360], [75, 316]], gates: [['N', 75, 75, 170], ['S', 75, 75, 426]], trees: { n: 30, kinds: [null, 'ginkgo', 'sakura'] } } },
      { id: 'nada', type: 'scene', rect: [840, 160, 1120, 440], scene: { ground: 'walk',
        items: kura.concat([{ t: 'lathe', at: [1040, 262], prof: [[2.6, 0.15], [1.7, 30], [2, 30.6], [0.05, 30.6]], seg: 10, o: { c: [170, 96, 78], st: 'brick' } }, { t: 'lathe', at: [960, 226], prof: [[0.05, 3.4], [1.0, 3.8], [1.2, 4.6], [1.0, 5.4], [0.05, 5.8]], seg: 10, o: { c: [120, 110, 70] }, keep: false }, { t: 'beam', a: [952, 6.4, 226], b: [968, 6.4, 226], w: 0.3, c: [70, 60, 54] }, { t: 'beam', a: [960, 6.4, 226], b: [960, 5.8, 226], w: 0.08, c: [70, 60, 54] },
          { t: 'water', q: [856, 404, 1100, 410], ax: 'x', rim: true }, { t: 'row', a: [860, 396], b: [1096, 396], kind: 'pine', gap: 18, h: 7, r: 2.4 }, { t: 'row', a: [956, 290], b: [956, 250], lantern: 1, gap: 10 }]),
        paths: [[854, 300, 960, 300], [960, 300, 960, 240], [960, 300, 976, 316]], pw: 0, hub: [960, 300], pos: [980, 250], top: 30, spots: [[960, 240], [976, 316], [960, 300]], gates: [['W', 300, 854, 300]] } },
      { id: 'harbor', type: 'scene', rect: [-560, 440, -280, 720], scene: { ground: 'walk',
        items: mos.concat([{ t: 'box', q: [-524, 500, -442, 526], y1: 12, o: { st: 'lilong', c: [176, 92, 72], seed: 3, roof: 'gable', rc: [96, 100, 108], rise: 3.6 } }, { t: 'box', q: [-418, 500, -336, 526], y1: 12, o: { st: 'lilong', c: [176, 92, 72], seed: 5, roof: 'gable', rc: [96, 100, 108], rise: 3.6 } },
          { t: 'row', a: [-540, 706], b: [-300, 706], lamp: 1, gap: 34 }, { t: 'row', a: [-540, 690], b: [-440, 690], kind: 'palm', gap: 16, h: 8, r: 2.4 }, { t: 'row', a: [-400, 690], b: [-300, 690], kind: 'palm', gap: 16, h: 8, r: 2.4 }, { t: 'lmglow', at: [-430, 640], r: 100, y: 8, n: 2, size: 8, c: [255, 220, 170] }]).concat(jpShip(-540, 728, -420, 752, [240, 240, 236], [70, 110, 180])),
        paths: [[-424, 454, -424, 600], [-424, 600, -424, 700]], pw: 0, hub: [-424, 600], pos: [-424, 640], top: 14, spots: [[-424, 600], [-424, 700]], gates: [['N', -424, -424, 454]] } });
    kobe.pois.push(
      { id: 'nunobiki', n: '香草園・纜車', short: '香草園', k: 'deck', zone: 'nunobiki', h: [9.5, 20.5], c: 90, look: 'porttower', tags: ['view', 'quiet', 'walk'], desc: '紅色的小吊廂從車站旁邊一路飄上山；半山腰的平台上有玻璃溫室、小塔樓和一畦一畦的薰衣草，朝南的坡上是一道一道的花帶，旁邊的山壁掛著一道瀑布。' },
      { id: 'higashi', n: '東遊園地', k: 'park', zone: 'higashi', h: [0, 24], tags: ['walk', 'quiet', 'view'], desc: '市政廳旁邊的公園，有花做的大鐘；冬天夜裡會架起一道一道拱形的燈廊。' },
      { id: 'nada', n: '酒藏', k: 'landmark', zone: 'nada', h: [10, 17], tags: ['history', 'local', 'quiet'], desc: '下半截黑木板、上半截白牆的老酒藏，屋簷下吊著一顆杉葉球，門口堆著酒桶、院子裡擺著釀酒的大木桶，後面立著紅磚煙囪。' },
      { id: 'harbor', n: '海邊的商場', k: 'landmark', zone: 'harbor', h: [10, 22], tags: ['shop', 'view', 'walk'], desc: '兩棟紅磚倉庫後面是一排山牆朝海的彩色矮樓和一座紅色摩天輪，木棧道上撐著陽傘，面對停遊覽船的碼頭。' },
      { id: 'tenman', n: '北野的天滿神社', k: 'view', lp: [60, -756], zone: 'kitano', h: [6, 18], look: 'porttower', tags: ['view', 'quiet', 'history'], desc: '洋館後面一段陡陡的石階，上去是小神社，回頭看得到尖塔上的風見雞和整個港口。' });
    kobe.plan.views = ['porttower', 'kitano', 'nunobiki', 'meriken', 'nada'];
    kobe.admin[0] = ['中央區', '港邊、元町、南京町、三宮、北野、香草園、東遊園地', 260, ['港邊的紅塔', '美利堅公園', '海邊的商場', '南京町', '生田神社', '北野的洋館', '北野的天滿神社', '香草園', '東遊園地', '元町商店街']];
    kobe.admin[2] = ['灘區', '酒藏', 70, ['酒藏']];
  })();

  /* 方形的護城河：四條水、裡面一圈石垣，南面留一個缺口、一座橋 */
  function jpMoat(x0, z0, x1, z1, w, gx) { var S = { c: [150, 146, 138], st: 'stone' };
    return [{ t: 'water', q: [x0, z0, x1, z0 + w], ax: 'x', rim: false }, { t: 'water', q: [x0, z1 - w, x1, z1], ax: 'x', rim: false }, { t: 'water', q: [x0, z0 + w, x0 + w, z1 - w], rim: false }, { t: 'water', q: [x1 - w, z0 + w, x1, z1 - w], rim: false },
      { t: 'box', q: [x0 + w, z0 + w, x1 - w, z0 + w + 4], y1: 7, o: S }, { t: 'box', q: [x0 + w, z0 + w + 4, x0 + w + 4, z1 - w], y1: 7, o: S }, { t: 'box', q: [x1 - w - 4, z0 + w + 4, x1 - w, z1 - w], y1: 7, o: S }, { t: 'box', q: [x0 + w + 4, z1 - w - 4, gx - 10, z1 - w], y1: 7, o: S }, { t: 'box', q: [gx + 10, z1 - w - 4, x1 - w - 4, z1 - w], y1: 7, o: S },
      { t: 'bridge', at: [gx, z1 - w / 2], len: w + 6, w: 7, ax: 'z', arc: 0.3 }, { t: 'hall', q: [gx - 9, z1 - w - 10, gx + 9, z1 - w - 2], o: { h: 6.4, gab: true, c: [236, 232, 222], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 6 } }]; }

  /* ───────── 名古屋：城（金色屋脊飾的天守、本丸御殿）、電視塔與玻璃大屋頂、大須觀音與商店街、熱田神宮的森林、車站的雙圓塔 ───────── */
  var nagoya = jpCity({
    id: 'nagoya', name: '名古屋', en: 'NAGOYA', lat: 35.18, lng: 136.91, seed: 20261227, meet: '黃昏在電視塔底下會合',
    xs: jpGrid(-1120, 1120, { '-700': ['ave', '名站通'], '280': ['ave', '久屋大通'] }), zs: jpGrid(-960, 960, { '20': ['ave', '廣小路通'], '-400': ['st', '外堀通'] }),
    neon: [{ axis: 'z', at: 20, from: -140, to: 560, big: 1 }, { axis: 'x', at: 280, from: -400, to: 300, big: 1 }, { axis: 'z', at: 440, from: -140, to: 420 }], arcades: [{ a: [-130, 440], b: [410, 440], w: 9.6 }, { a: [140, 450], b: [140, 570], w: 9.6 }],
    over: [{ axis: 'z', at: 440, from: -140, to: 420, cls: 'ped', name: '大須商店街' }, { axis: 'x', at: 140, from: 440, to: 580, cls: 'ped', name: '大須仁王門通' }],
    commercial: [{ axis: 'z', at: 440, from: -140, to: 420 }, { axis: 'x', at: 140, from: 440, to: 580 }, { axis: 'z', at: 20, from: -700, to: 560 }, { axis: 'x', at: 280, from: -400, to: 300 }, { axis: 'x', at: -700, from: -260, to: 300 }, { axis: 'z', at: 160, from: -140, to: 560 }, { axis: 'x', at: 420, from: -260, to: 300 }],
    admin: [['中區', '城、榮、電視塔、大須', 200, ['名古屋城', '電視塔', '玻璃大屋頂', '大須觀音', '大須商店街']], ['中村區', '車站', 80, ['車站的雙圓塔']], ['熱田區', '熱田神宮', 80, ['熱田神宮']], ['東區', '', 40, []], ['千種區', '', 40, []], ['港區', '', 30, []]],
    note: '這一版是壓縮還原：北邊是城，中間是榮和電視塔，西邊是車站，南邊是大須和熱田神宮。港邊、樂高樂園、磁浮鐵道館都沒有建。價錢是虛擬貨幣，不是日圓。',
    rects: [[-560, -540, -420, -400, 'machi'], [-700, -260, -140, 300, 'center'], [-140, -400, 560, 300, 'sakariba'], [-140, 300, 420, 580, 'sakariba']],
    gates: [{ t: 'torii', at: [-132, 440], ax: 'x', w: 9.6, h: 7, c: [206, 70, 52] }, { t: 'torii', at: [412, 440], ax: 'x', w: 9.6, h: 7, c: [206, 70, 52] }],
    plan: { views: ['nagoyajo', 'tvtower', 'atsuta', 'osukannon', 'meieki'], rainViews: ['cafe_kissa', 'tea'], firstView: 'nagoyajo', night: ['tvtower', 'osu', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'tvtower' },
    home: { look: [0, 0, -100], pos: [-600, 1700, 2400], fov: 30 }, metro: [{ id: 'H', name: '東山線', color: '#E0B050', stops: ['m_meieki', 'm_fushimi', 'm_sakae'] }, { id: 'M', name: '名城線', color: '#B08AD0', stops: ['m_shiyakusho', 'm_sakae', 'm_kamimaezu', 'm_jingu'] }],
    zones: [
      { id: 'nagoyajo', type: 'scene', rect: [-420, -960, 140, -540], scene: {
        items: jpMoat(-392, -932, 112, -568, 26, -140).concat([{ t: 'tenshu', at: [-200, -800], s: 30, n: 5, base: 12, c: [240, 240, 236], rc: [104, 144, 130] }, { t: 'tenshu', at: [-150, -770], s: 13, n: 2, base: 9, c: [240, 240, 236], rc: [104, 144, 130] }, { t: 'box', q: [-176, -790, -160, -774], y1: 9, o: { c: [152, 148, 140], st: 'stone', noMap: true }, keep: false },
          { t: 'hall', q: [-110, -730, -40, -690], o: { h: 7, gab: true, c: [176, 150, 110], rc: [150, 120, 90], base: [0.9, 0.5], bay: 4.8 } }, { t: 'tenshu', at: [70, -630], s: 10, n: 2, base: 7 }, { t: 'tenshu', at: [-350, -890], s: 10, n: 2, base: 7 },
          { t: 'row', a: [-330, -640], b: [-180, -640], kind: 'sakura', gap: 12, h: 7, r: 3 }, { t: 'row', a: [-100, -640], b: [40, -640], kind: 'sakura', gap: 12, h: 7, r: 3 }, { t: 'lmglow', at: [-200, -800], r: 28, y: 6, n: 10, size: 5, c: [255, 236, 200] }]),
        paths: [[-140, -556, -140, -612], [-140, -612, -140, -676], [-140, -676, -240, -700], [-240, -700, -252, -784]], pw: 3.2, hub: [-140, -676], pos: [-200, -800], top: 60, spots: [[-140, -676], [-252, -784], [-240, -700]], gates: [['S', -140, -140, -556]], trees: { n: 420, kinds: ['sakura', 'pine', null, 'sakura'] } } },
      { id: 'hisaya', type: 'scene', rect: [140, -400, 280, 160], scene: { ground: 'walk',
        items: [{ t: 'lattice', at: [212, -300], h: 180, w: 30, c: [200, 206, 212], levels: 9, frac: 0.82, tk: 1, decks: [[0.5, 6, 3], [0.56, 4, 2.5]], gc: [255, 236, 200] }, { t: 'disc', at: [212, -130], r: 16, c: 'water' }, { t: 'lmglow', at: [212, -130], r: 12, y: 0.8, n: 8, size: 2.4, c: [170, 210, 240] },
          { t: 'lathe', at: [212, 60], prof: [[0.05, 14.2], [34, 14.2], [36, 15], [34, 15.7], [0.05, 15.7]], seg: 22, o: { c: [176, 206, 226], cl: 'flood' }, keep: false }, { t: 'lathe', at: [212, 60], prof: [[0.05, 15.74], [31, 15.74]], seg: 22, o: { c: [120, 170, 200] }, keep: false },
          { t: 'box', q: [186, 34, 188, 36], y1: 14.2, o: { c: [226, 228, 230], noMap: true }, keep: false }, { t: 'box', q: [236, 34, 238, 36], y1: 14.2, o: { c: [226, 228, 230], noMap: true }, keep: false }, { t: 'box', q: [186, 84, 188, 86], y1: 14.2, o: { c: [226, 228, 230], noMap: true }, keep: false }, { t: 'box', q: [236, 84, 238, 86], y1: 14.2, o: { c: [226, 228, 230], noMap: true }, keep: false },
          { t: 'lmglow', at: [212, 60], r: 30, y: 13, n: 12, size: 6, c: [140, 200, 255] }, { t: 'row', a: [250, -380], b: [250, 140], kind: 'ginkgo', gap: 15, h: 8, r: 2.6 }, { t: 'row', a: [160, -230], b: [160, 10], kind: 'sakura', gap: 15 }],
        paths: [[178, -386, 178, -200], [178, -200, 178, -60], [178, -60, 178, 100]], pw: 0, hub: [178, -200], pos: [212, -300], top: 180, spots: [[178, -200], [178, -60], [178, 100]], gates: [['N', 178, 178, -386], ['S', 178, 178, 146]] } },
      { id: 'osukannon', type: 'scene', rect: [-140, 300, 140, 440], scene: { ground: 'walk',
        items: [{ t: 'hall', q: [-64, 326, 24, 364], o: { h: 10, dbl: true, c: [206, 76, 58], rc: [86, 90, 96], base: [3, 1.5], bay: 5.6, porch: 's', pd: 3 } }, { t: 'lathe', at: [-20, 372], prof: [[0.5, 5.0], [1.6, 5.5], [1.9, 7], [1.6, 8.5], [0.5, 9]], seg: 10, o: { c: [206, 62, 48], cl: 'flood' }, keep: false },
          { t: 'hall', q: [60, 340, 84, 356], o: { h: 5, c: [206, 76, 58], rc: [86, 90, 96], noPlq: true } }, { t: 'row', a: [-100, 400], b: [-40, 400], kind: 'ginkgo', gap: 14 }, { t: 'row', a: [0, 400], b: [100, 400], lantern: 1, gap: 12 }],
        paths: [[-20, 426, -20, 386]], pw: 0, hub: [-20, 386], pos: [-20, 345], top: 20, spots: [[-20, 386]], gates: [['S', -20, -20, 426]] } },
      { id: 'atsuta', type: 'scene', rect: [-140, 580, 280, 960], scene: {
        items: [{ t: 'torii', at: [70, 926], s: 2.0, c: [150, 118, 88] }, { t: 'torii', at: [70, 780], s: 1.6, c: [150, 118, 88] }, { t: 'wall', q: [20, 690, 60, 690], h: 2.6, c: [176, 150, 110], cap: [120, 104, 84] }, { t: 'wall', q: [80, 690, 120, 690], h: 2.6, c: [176, 150, 110], cap: [120, 104, 84] },
          { t: 'hall', q: [40, 636, 100, 668], o: { h: 7, gab: true, c: [176, 150, 110], rc: [120, 104, 84], base: [1, 0.5], bay: 5 } }, { t: 'row', a: [62, 800], b: [62, 910], lantern: 1, gap: 22 }, { t: 'row', a: [78, 800], b: [78, 910], lantern: 1, gap: 22 }, { t: 'tree', at: [110, 760], h: 15, r: 7 }],
        paths: [[70, 946, 70, 800], [70, 800, 70, 700]], pw: 5, hub: [70, 800], pos: [70, 652], top: 14, spots: [[70, 700], [70, 800]], gates: [['S', 70, 70, 946]], trees: { n: 900, kinds: [null, 'cedar', null, 'pine'], hmin: 8, hmax: 14 } } },
      { id: 'meieki', type: 'scene', rect: [-980, -120, -700, 160], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-940, -84, -762, 56], y1: 60, o: { st: 'curtain', cl: 'shop', c: [200, 206, 214], seed: 3 } }, { t: 'lathe', at: [-892, -14], prof: [[22, 60], [22, 245], [0.05, 245]], seg: 18, o: { st: 'curtain', cl: 'office', c: [176, 190, 206], seed: 5 }, keep: false }, { t: 'lathe', at: [-812, -14], prof: [[22, 60], [22, 226], [0.05, 226]], seg: 18, o: { st: 'curtain', cl: 'office', c: [176, 190, 206], seed: 7 }, keep: false },
          { t: 'glow', at: [-892, -14], y: 247, size: -8, c: [255, 90, 80], cl: 5 }, { t: 'glow', at: [-812, -14], y: 228, size: -8, c: [255, 90, 80], cl: 5 }, { t: 'box', q: [-934, 92, -886, 140], y1: 240, o: { st: 'curtain', cl: 'office', c: [150, 166, 184], seed: 9 } }, { t: 'row', a: [-860, 110], b: [-730, 110], kind: 'ginkgo', gap: 16 }],
        paths: [[-712, 100, -750, 100], [-750, 100, -750, -14]], pw: 0, hub: [-750, 100], pos: [-852, -14], top: 245, spots: [[-750, -14], [-750, 100]], gates: [['E', 100, -712, 100]] } }
    ]
  });
  nagoya.pois = jpPois(nagoya, {
    inn: { n: '大須・商店街裡的旅館', short: '小旅館', near: [140, 510] }, teishoku: { n: '喫茶店的早餐', near: [140, 160], desc: '點一杯咖啡，就附厚片吐司、紅豆泥和水煮蛋。' }, noodle: { n: '味噌煮烏龍麵', near: [420, 20] }, yoshoku: { n: '味噌豬排的店', near: [280, 370] }, izakaya: { n: '炸雞翅居酒屋', near: [420, 160] },
    snack: { n: '大須商店街小吃', near: [140, 440], street: [[-130, 440], [410, 440]], desc: '炸蝦飯糰、鬼饅頭、炸雞塊。' }, toy: { n: '大須・扭蛋與模型', near: [280, 440] }, dept: { n: '榮・老牌百貨', near: [280, 20] }, mall: { n: '車站前商場', near: [-700, 20] }
  }).concat([
    { id: 'nagoyajo', n: '名古屋城', k: 'landmark', zone: 'nagoyajo', h: [9, 16.5], c: 50, look: 'tvtower', tags: ['history', 'walk', 'view'], desc: '護城河和石垣裡面，白牆綠瓦的大天守旁邊接著一座小天守，屋脊兩端各一點金色。' },
    { id: 'tvtower', n: '電視塔・久屋大通', short: '電視塔', k: 'deck', zone: 'hisaya', h: [10, 21], c: 90, look: 'nagoyajo', tags: ['view', 'walk'], desc: '長條公園中間立著銀色的鐵塔，南邊有一片架在半空中的玻璃大屋頂，屋頂上是一層水。' },
    { id: 'osukannon', n: '大須觀音', k: 'landmark', zone: 'osukannon', h: [6, 19], tags: ['history', 'local'], desc: '高台上的朱紅大殿，門口掛著一顆大紅燈籠；旁邊就是商店街。' },
    { id: 'atsuta', n: '熱田神宮', k: 'landmark', zone: 'atsuta', h: [0, 24], tags: ['history', 'quiet', 'walk'], desc: '很深的森林，碎石路穿過兩座木鳥居，盡頭是素木的社殿。' },
    { id: 'meieki', n: '車站的雙圓塔', k: 'deck', zone: 'meieki', h: [10, 22], c: 80, look: 'tvtower', tags: ['view', 'shop'], desc: '車站上面立著兩根圓柱形的玻璃高樓。' },
    { id: 'osu', n: '大須商店街', k: 'street', lp: [140, 440], street: [[-130, 440], [410, 440]], tags: ['walk', 'shop', 'local'], desc: '有拱廊的商店街，古著、扭蛋、小吃什麼都有。' }
  ], jpMetro([['m_meieki', '名古屋站', -700, 20], ['m_fushimi', '伏見站', -280, 20], ['m_sakae', '榮站', 280, 20], ['m_shiyakusho', '市役所站', 140, -540], ['m_kamimaezu', '上前津站', 280, 440], ['m_jingu', '神宮西站', -140, 720]]));

  /* ── 名古屋補細（12/07）：科學館的大銀球、紅磚陶瓷工廠與煙囪、港邊（水族館、橘色的觀測船、摩天輪）、大名庭園、榮的樓面摩天輪；城、電視塔、大須、熱田、車站加細 ── */
  (function () {
    var jo = zoneOf(nagoya, 'nagoyajo').scene, hi = zoneOf(nagoya, 'hisaya').scene, os2 = zoneOf(nagoya, 'osukannon').scene, at = zoneOf(nagoya, 'atsuta').scene, me = zoneOf(nagoya, 'meieki').scene, k, x, chim = [];
    // 城：二之丸的小池和亭子、大石頭、城牆裡的松樹
    jo.items.push({ t: 'lake', e: [30, -700, 28, 18, 0], kinds: ['pine', 'momiji'], gap: 0.3 }, { t: 'pav', at: [66, -690], r: 3.2, n: 4, rc: [86, 90, 96] }, { t: 'rock', at: [-150, -640], r: 2.6, h: 2.6, n: 1 }, { t: 'row', a: [-350, -880], b: [-350, -620], kind: 'pine', gap: 16, h: 8, r: 2.6 }, { t: 'row', a: [90, -880], b: [90, -740], kind: 'pine', gap: 16, h: 8, r: 2.6 },
      { t: 'hall', q: [-300, -760, -270, -740], o: { h: 4.6, gab: true, c: [176, 150, 110], rc: [86, 90, 96], noPlq: true } }, { t: 'row', a: [-132, -604], b: [-132, -660], lantern: 1, gap: 14 });
    // 電視塔：腳下的長水池、冬天的燈飾
    hi.items.push({ t: 'water', q: [200, -276, 224, -176], rim: true }, { t: 'lmglow', at: [212, -226], r: 10, y: 0.8, n: 6, size: 2.4, c: [200, 230, 255] });
    for (x = -380; x <= 140; x += 15) hi.items.push({ t: 'glow', at: [250, x], y: 4.4, size: 5, c: [255, 214, 140], season: 'winter' });
    // 大須觀音：廣場上的大招財貓
    os2.items.push({ t: 'box', q: [98, 404, 104, 410], y1: 0.9, o: { c: [150, 146, 138], noMap: true } }, { t: 'lathe', at: [101, 407], prof: [[1.5, 0.9], [2.0, 2.2], [1.7, 3.6], [1.1, 4.2]], seg: 12, o: { c: [246, 244, 238] }, keep: false }, { t: 'lathe', at: [101, 407], prof: [[1.1, 4.0], [1.7, 4.8], [1.6, 5.8], [0.6, 6.5], [0.05, 6.6]], seg: 12, o: { c: [246, 244, 238] }, keep: false },
      { t: 'lathe', at: [101, 407], prof: [[1.75, 3.7], [1.75, 4.1]], seg: 12, o: { c: [206, 60, 50] }, keep: false }, { t: 'lathe', at: [100, 407], prof: [[0.5, 6.2], [0.05, 7.1]], seg: 4, o: { c: [246, 244, 238] }, keep: false }, { t: 'lathe', at: [102, 407], prof: [[0.5, 6.2], [0.05, 7.1]], seg: 4, o: { c: [246, 244, 238] }, keep: false },
      { t: 'beam', a: [102.5, 4.2, 407.6], b: [103, 6.8, 408], w: 0.6, c: [246, 244, 238] }, { t: 'lathe', at: [101, 408.6], prof: [[0.05, 2.2], [0.5, 2.5], [0.5, 3.1], [0.05, 3.4]], seg: 8, o: { c: [222, 180, 80] }, keep: false });
    // 熱田神宮：土牆、很大的石燈籠、池子和石橋、別宮
    at.items.push({ t: 'wall', q: [-100, 740, 30, 740], h: 3, c: [176, 150, 110], cap: [86, 90, 96] }, { t: 'lathe', at: [112, 800], prof: [[1.4, 0.15], [0.9, 1.2], [0.6, 4.6], [1.6, 5], [1.6, 6.6], [2.2, 7], [0.05, 8.2]], seg: 8, o: { c: [176, 172, 164] } }, { t: 'lake', e: [180, 880, 34, 24, 0], kinds: ['cedar', null], gap: 0.3 }, { t: 'bridge', at: [180, 880], len: 52, w: 3.4, ax: 'z', arc: 1.6 },
      { t: 'hall', q: [-90, 660, -60, 680], o: { h: 5, gab: true, c: [176, 150, 110], rc: [120, 104, 84], noPlq: true } }, { t: 'hall', q: [150, 700, 200, 724], o: { h: 6, c: [226, 220, 206], rc: [86, 90, 96], noPlq: true } });
    // 車站：再多兩棟高樓
    me.items.push({ t: 'box', q: [-880, 92, -836, 140], y1: 174, o: { st: 'curtain', cl: 'office', c: [186, 196, 208], seed: 11 } }, { t: 'box', q: [-800, -110, -764, -92], y1: 220, o: { st: 'curtain', cl: 'office', c: [160, 176, 196], seed: 13 } }, { t: 'glow', at: [-782, -101], y: 222, size: -7, c: [255, 90, 80], cl: 5 });
    for (k = 0; k < 6; k++) chim.push({ t: 'lathe', at: [-524 + k * 14, -362], prof: [[2.4, 0.15], [1.8, 13 - (k % 3)], [0.05, 13 - (k % 3)]], seg: 8, o: { c: [170, 96, 78], st: 'brick' } });
    nagoya.zones.push(
      { id: 'kagaku', type: 'scene', rect: [-140, 160, 140, 300], scene: {
        items: [{ t: 'box', q: [-92, 178, -40, 232], y1: 34, o: { st: 'office', cl: 'office', c: [160, 180, 170], seed: 3 } }, { t: 'box', q: [40, 178, 92, 232], y1: 34, o: { st: 'office', cl: 'office', c: [160, 180, 170], seed: 5 } },
          { t: 'lathe', at: [0, 205], prof: [[0.05, 4.5], [9, 7], [15, 13.5], [17.5, 22], [15, 30.5], [9, 37], [0.05, 39.5]], seg: 18, o: { c: [204, 210, 216], cl: 'flood' } }, { t: 'box', q: [-40, 200, 40, 210], y0: 20, y1: 24, o: { c: [176, 182, 190], noMap: true }, keep: false },
          { t: 'lathe', at: [-112, 254], prof: [[2, 0.15], [2, 34], [1.4, 40], [0.1, 46]], seg: 10, o: { c: [240, 240, 236], cl: 'flood' } }, { t: 'lathe', at: [-112, 254], prof: [[2.06, 20], [2.06, 26]], seg: 10, o: { c: [226, 120, 60] }, keep: false },
          { t: 'disc', at: [60, 262], r: 9, c: 'water' }, { t: 'row', a: [-80, 284], b: [120, 284], gap: 15, h: 9, r: 3.4 }, { t: 'row', a: [-60, 246], b: [-24, 246], bench: 1, gap: 12 }, { t: 'lmglow', at: [0, 205], r: 20, y: 6, n: 8, size: 6, c: [220, 236, 255] }],
        paths: [[0, 290, 0, 250]], pw: 3, hub: [0, 250], pos: [0, 205], top: 40, spots: [[0, 250]], gates: [['S', 0, 0, 250]], trees: { n: 30, kinds: [null, 'ginkgo', 'sakura'] } } },
      { id: 'noritake', type: 'scene', rect: [-700, -400, -420, -120], scene: {
        items: chim.concat([{ t: 'box', q: [-664, -372, -560, -342], y1: 12, o: { st: 'lilong', c: [176, 92, 72], seed: 3, roof: 'gable', rc: [96, 100, 108], rise: 3.6 } }, { t: 'box', q: [-664, -322, -604, -272], y1: 10, o: { st: 'lilong', c: [176, 92, 72], seed: 5, roof: 'gable', rc: [96, 100, 108], rise: 3.4 } }, { t: 'box', q: [-470, -200, -436, -150], y1: 9, o: { st: 'shop', cl: 'shop', c: [240, 238, 232], seed: 7 } },
          { t: 'lathe', at: [-470, -300], prof: [[3, 0.15], [1.9, 44], [2.3, 45], [0.05, 45]], seg: 10, o: { c: [170, 96, 78], st: 'brick' } }, { t: 'disc', at: [-540, -232], r: 12, c: 'water' }, { t: 'lmglow', at: [-540, -232], r: 9, y: 0.8, n: 8, size: 2.4, c: [170, 210, 240] },
          { t: 'row', a: [-640, -150], b: [-640, -250], kind: 'ginkgo', gap: 14, h: 8, r: 2.6 }, { t: 'row', a: [-600, -180], b: [-560, -180], bench: 1, gap: 14 }]),
        paths: [[-540, -134, -540, -200], [-540, -200, -500, -244], [-500, -244, -500, -332]], pw: 3, hub: [-540, -200], pos: [-500, -350], top: 45, spots: [[-500, -332], [-540, -200], [-500, -244]], gates: [['S', -540, -540, -200]], trees: { n: 90, kinds: ['momiji', null, 'ginkgo', 'sakura'] } } },
      { id: 'port', type: 'scene', rect: [-980, 580, -560, 960], scene: { ground: 'walk',
        items: [{ t: 'water', q: [-962, 760, -584, 944], rim: true, wc: [96, 128, 150] }, { t: 'box', q: [-944, 618, -862, 702], y1: 22, o: { st: 'curtain', cl: 'shop', c: [236, 238, 240], seed: 3 } }, { t: 'dome', at: [-828, 662], r: 23, drum: 5, sq: 0.6, seg: 18, o: { c: [240, 240, 236] } },
          { t: 'frust', at: [-766, 690], a: [14, 7], b: [2.4, 7], y0: 0.15, y1: 63, o: { st: 'curtain', cl: 'office', c: [238, 240, 242], seed: 5 } }, { t: 'wheel', at: [-642, 662], r: 42, ax: 'x', n: 28 },
          { t: 'row', a: [-950, 752], b: [-600, 752], lamp: 1, gap: 34 }, { t: 'row', a: [-940, 738], b: [-610, 738], kind: 'palm', gap: 22, h: 8, r: 2.4 }, { t: 'row', a: [-900, 748], b: [-640, 748], bench: 1, gap: 30 }, { t: 'sail', at: [-880, 880], ax: 'x' }, { t: 'boat', at: [-640, 900], ax: 'x', big: 1, c: [236, 236, 232] }]
          .concat(jpShip(-800, 772, -700, 794, [226, 120, 60], [226, 120, 60])),
        paths: [[-720, 592, -720, 744], [-720, 744, -860, 744], [-720, 744, -600, 744]], pw: 0, hub: [-720, 744], pos: [-750, 782], top: 63, spots: [[-720, 744], [-860, 744], [-600, 744]], gates: [['N', -720, -720, 592]] } },
      { id: 'tokugawaen', type: 'scene', rect: [560, -540, 840, -260], scene: {
        items: [{ t: 'lake', e: [700, -396, 70, 48, 0], kinds: ['momiji', 'pine', 'sakura'], gap: 0.2, boats: 0 }, { t: 'isle', at: [716, -392], r: 8, trees: 2, kind: 'pine' }, { t: 'hall', q: [600, -522, 684, -492], o: { h: 9, c: [226, 220, 206], rc: [84, 120, 108], base: [1.2, 0.6], bay: 5.6 } }, { t: 'hall', q: [578, -412, 590, -388], o: { h: 6, gab: true, c: [52, 48, 46], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 7 } },
          { t: 'hall', q: [740, -470, 780, -452], o: { h: 5.4, gab: true, c: [150, 118, 88], rc: [86, 90, 96], noPlq: true } }, { t: 'rock', at: [790, -360], r: 3, h: 4.6, n: 3 }, { t: 'rock', at: [800, -350], r: 2.4, h: 3, n: 2 }, { t: 'disc', at: [640, -320], r: 10, rz: 6, c: [170, 150, 220], season: 'summer' }, { t: 'disc', at: [660, -310], r: 8, rz: 5, c: [226, 120, 140], season: 'spring' },
          { t: 'row', a: [610, -430], b: [610, -470], lantern: 1, gap: 10 }],
        paths: [[574, -400, 604, -400], [604, -400, 612, -462], [612, -462, 700, -470], [700, -470, 802, -404]], pw: 2.6, hub: [604, -400], pos: [700, -396], top: 12, spots: [[700, -470], [802, -404], [604, -400]], gates: [['W', -400, 574, -400]], trees: { n: 130, kinds: ['momiji', 'pine', 'sakura', null] } } },
      { id: 'sakae', type: 'scene', rect: [280, 20, 420, 160], scene: { ground: 'walk',
        items: [{ t: 'box', q: [324, 44, 408, 128], y1: 40, o: { st: 'curtain', cl: 'shop', c: [214, 220, 228], seed: 3 } }, { t: 'wheel', at: [317, 86], r: 20, ax: 'z', n: 14, c: [236, 238, 240] }, { t: 'sign', scr: 1, at: [366, 128.4], y: 10, w: 60, h: 20, ax: 'x', c: [240, 120, 190] }, { t: 'row', a: [310, 140], b: [404, 140], kind: 'ginkgo', gap: 16 }],
        paths: [[366, 146, 366, 136]], pw: 0, hub: [366, 136], pos: [330, 86], top: 50, spots: [[366, 136]], gates: [['S', 366, 366, 136]] } });
    nagoya.pois.push(
      { id: 'kagaku', n: '科學館的大銀球', short: '科學館', k: 'landmark', zone: 'kagaku', h: [9.5, 17], c: 80, tags: ['view', 'cute'], desc: '兩棟樓中間夾著一顆很大的銀色球，球底下是玻璃入口；廣場上有噴水、一輛退役的老電車，旁邊立著一支白色的火箭。' },
      { id: 'noritake', n: '紅磚的陶瓷工廠', short: '陶瓷工廠', k: 'landmark', zone: 'noritake', h: [10, 18], tags: ['history', 'walk', 'quiet'], desc: '老廠房改成的公園：紅磚的廠房、一排截短的老煙囪和底下爬著藤的殘牆、噴水廣場、一條小溪。' },
      { id: 'port', n: '港邊', k: 'view', zone: 'port', h: [0, 24], tags: ['view', 'walk'], desc: '碼頭邊停著一艘橘色的南極觀測船，旁邊是水族館的白色圓頂、帆形的白樓和摩天輪。' },
      { id: 'tokugawaen', n: '大名庭園', k: 'park', zone: 'tokugawaen', h: [9.5, 17.5], c: 30, tags: ['quiet', 'walk', 'history'], desc: '黑色的大門進去是一座繞著池子走的庭園：木橋通到池中小島，岩壁掛著瀑布，池裡有錦鯉；春天牡丹、夏天菖蒲。北邊是綠瓦的美術館。' },
      { id: 'sunshine', n: '榮・樓面上的摩天輪', short: '樓面摩天輪', k: 'view', zone: 'sakae', h: [12, 22], c: 60, look: 'tvtower', tags: ['view', 'shop'], desc: '商場的外牆上掛著一座白色的摩天輪，正面是很大的螢幕。' });
    nagoya.plan.views = ['nagoyajo', 'tvtower', 'kagaku', 'atsuta', 'port'];
    nagoya.admin[0] = ['中區', '城、榮、電視塔、科學館、大須', 240, ['名古屋城', '電視塔', '玻璃大屋頂', '樓面摩天輪', '科學館', '大須觀音', '大須商店街']];
    nagoya.admin[1] = ['中村區・西區', '車站、陶瓷工廠', 110, ['車站的雙圓塔', '陶瓷工廠']];
    nagoya.admin[3] = ['東區', '大名庭園', 70, ['大名庭園']]; nagoya.admin[5] = ['港區', '港邊', 70, ['港邊']];
  })();

  /* ── 名古屋再細一輪（12/07）：陶瓷工廠的老窯牆、噴水廣場、小溪和磚門；科學館銀球的環線、廣場、老電車；大名庭園的小橋、瀑布、花田、錦鯉；港邊的小攤和繫船柱 ── */
  (function () {
    var nt = zoneOf(nagoya, 'noritake').scene, kg = zoneOf(nagoya, 'kagaku').scene, tk = zoneOf(nagoya, 'tokugawaen').scene, pt = zoneOf(nagoya, 'port').scene, k, a, BR = [170, 96, 78], IVY = [84, 116, 84];
    function bush(x, z, c, sc, season) { sc = sc || 1; var o = { t: 'lathe', at: [x, z], prof: [[0.7 * sc, 0.2], [1.0 * sc, 0.8 * sc], [0.5 * sc, 1.3 * sc], [0.05, 1.4 * sc]], seg: 6, o: { c: c }, keep: false }; if (season) o.season = season; return o; }
    // 陶瓷工廠：老煙囪底下一圈殘留的磚牆（爬著藤）、廠房屋脊上的氣樓、牆上的藤、噴水廣場、一條小溪、南口的磚門柱、花壇、路燈
    nt.items.push({ t: 'wall', q: [-534, -374, -444, -374], h: 3.2, c: BR, cap: [150, 84, 66], noMap: true }, { t: 'wall', q: [-534, -374, -534, -352], h: 3.2, c: BR, cap: [150, 84, 66], noMap: true }, { t: 'wall', q: [-444, -374, -444, -352], h: 2.2, c: BR, cap: [150, 84, 66], noMap: true },
      { t: 'box', q: [-530, -373.4, -512, -373], y1: 2.6, o: { c: IVY, noMap: true }, keep: false }, { t: 'box', q: [-476, -373.4, -458, -373], y1: 2.2, o: { c: IVY, noMap: true }, keep: false },
      { t: 'box', q: [-660, -341.8, -636, -341.4], y1: 8.6, o: { c: IVY, noMap: true }, keep: false }, { t: 'box', q: [-600, -341.8, -584, -341.4], y1: 6, o: { c: IVY, noMap: true }, keep: false }, { t: 'box', q: [-603.8, -316, -603.4, -296], y1: 7, o: { c: IVY, noMap: true }, keep: false },
      { t: 'disc', at: [-540, -232], r: 19, y: 0.18, c: [226, 220, 206] }, { t: 'lathe', at: [-540, -232], prof: [[12.8, 0.15], [12.6, 0.7], [12.0, 0.7], [12.0, 0.22]], seg: 20, o: { c: [200, 196, 186], st: 'stone' }, keep: false }, { t: 'lathe', at: [-540, -232], prof: [[1.8, 0.2], [1.0, 1.8], [2.6, 2.3], [0.1, 4.2]], seg: 10, o: { c: [176, 170, 158] }, keep: false },
      { t: 'strip', pts: [[-553, -234], [-580, -242], [-604, -236], [-624, -244]], w: 2.6, c: 'water' }, { t: 'disc', at: [-628, -246], r: 5.4, rz: 4, c: 'water' }, { t: 'rock', at: [-590, -244], r: 1.1, h: 0.9, n: 2 }, { t: 'rock', at: [-612, -233], r: 0.9, h: 0.8, n: 1 }, { t: 'bridge', at: [-596, -239], len: 7, w: 2.4, ax: 'z', arc: 0.7 },
      { t: 'box', q: [-547.4, -141, -545.6, -139.2], y1: 5.4, o: { c: BR, st: 'brick', cr: [226, 220, 206], noMap: true }, keep: false }, { t: 'box', q: [-534.4, -141, -532.6, -139.2], y1: 5.4, o: { c: BR, st: 'brick', cr: [226, 220, 206], noMap: true }, keep: false }, { t: 'beam', a: [-548, 5.7, -140.1], b: [-532, 5.7, -140.1], w: 0.5, c: [60, 60, 64] },
      { t: 'row', a: [-548, -150], b: [-548, -196], lamp: 1, gap: 22 }, { t: 'row', a: [-508, -252], b: [-508, -326], lamp: 1, gap: 36 }, { t: 'box', q: [-516, -196, -488, -160], y1: 7, o: { st: 'curtain', cl: 'shop', c: [214, 226, 232], seed: 9 } }, { t: 'box', q: [-518, -198, -486, -158], y0: 7, y1: 7.5, o: { c: [236, 236, 232], cr: [236, 236, 232], noMap: true }, keep: false });
    [[-640, -357], [-612, -357], [-584, -357], [-634, -297]].forEach(function (c2, i) { nt.items.push({ t: 'box', q: [c2[0] - 3.4, c2[1] - 1.3, c2[0] + 3.4, c2[1] + 1.3], y0: i < 3 ? 14.6 : 12.5, y1: i < 3 ? 15.9 : 13.8, o: { c: BR, st: 'brick', seed: i, roof: 'gable', rc: [96, 100, 108], rise: 0.9, noMap: true }, keep: false }); });
    for (k = 0; k < 10; k++) nt.items.push(bush(-532 + (k % 5) * 2.6, -214 + Math.floor(k / 5) * 2.6 + (k % 5) * 0, [[214, 70, 90], [246, 214, 130], [244, 240, 232]][k % 3]), bush(-556 + (k % 5) * 2.6, -262 + Math.floor(k / 5) * 2.6, [[226, 120, 140], [170, 150, 220], [246, 214, 130]][k % 3]));
    // 科學館：銀球上的一圈一圈環線、球底下的玻璃入口、鋪石廣場、噴水、退役的老電車、花壇
    [[13.4, 11.4], [17.0, 18.6], [17.0, 25.4], [13.4, 32.6]].forEach(function (q) { kg.items.push({ t: 'lathe', at: [0, 205], prof: [[q[0] + 0.25, q[1] - 0.25], [q[0] + 0.25, q[1] + 0.25]], seg: 18, o: { c: [150, 158, 168] }, keep: false }); });
    kg.items.push({ t: 'lathe', at: [0, 205], prof: [[17.75, 21.4], [17.75, 22.6]], seg: 18, o: { c: [120, 130, 146] }, keep: false }, { t: 'box', q: [-9, 198, 9, 212], y1: 5.4, o: { st: 'curtain', cl: 'shop', c: [190, 206, 216], seed: 3, noMap: true }, keep: false },
      { t: 'box', q: [-64, 238, 46, 278], y0: 0.15, y1: 0.24, o: { c: [222, 218, 208], cr: [222, 218, 208], noMap: true }, keep: false }, { t: 'lathe', at: [60, 262], prof: [[1.6, 0.2], [0.9, 1.6], [2.2, 2.0], [0.1, 3.6]], seg: 10, o: { c: [176, 170, 158] }, keep: false }, { t: 'lmglow', at: [60, 262], r: 7, y: 0.8, n: 6, size: 2.4, c: [200, 226, 250] },
      { t: 'box', q: [-30, 258, -16, 261], y0: 0.5, y1: 3.2, o: { c: [84, 130, 100], cr: [236, 230, 210], noMap: true }, keep: false }, { t: 'box', q: [-30.2, 257.8, -15.8, 261.2], y0: 2.2, y1: 3.2, o: { c: [236, 230, 210], cr: [236, 230, 210], noMap: true }, keep: false }, { t: 'beam', a: [-34, 0.3, 258.6], b: [-12, 0.3, 258.6], w: 0.14, c: [96, 92, 88] }, { t: 'beam', a: [-34, 0.3, 260.4], b: [-12, 0.3, 260.4], w: 0.14, c: [96, 92, 88] },   // 退役的老電車停在一小段軌道上
      { t: 'row', a: [-58, 276], b: [-10, 276], lamp: 1, gap: 24 }, { t: 'row', a: [14, 276], b: [90, 276], lamp: 1, gap: 26 }, { t: 'row', a: [20, 246], b: [44, 246], bench: 1, gap: 12 });
    for (k = 0; k < 8; k++) kg.items.push(bush(8 + (k % 4) * 2.6, 266 + Math.floor(k / 4) * 2.6, [[246, 214, 130], [226, 120, 140], [244, 240, 232]][k % 3], 0.9), bush(-10 - (k % 4) * 2.6, 240 + Math.floor(k / 4) * 2.6, [[214, 70, 90], [246, 214, 130], [170, 150, 220]][k % 3], 0.9));
    // 大名庭園：通到池中小島的木橋、岩壁上的瀑布、池邊的石燈籠、春天的牡丹和夏天的菖蒲（原本是平面色塊）、池裡的錦鯉
    tk.items = tk.items.filter(function (it) { return !(it.t === 'disc' && it.season); });
    tk.items.push({ t: 'bridge', at: [716, -366.5], len: 36, w: 2.4, ax: 'z', arc: 1.6 }, { t: 'rock', at: [796, -372], r: 3.4, h: 6, n: 3 }, { t: 'rock', at: [806, -362], r: 2.6, h: 4, n: 2 }, { t: 'beam', a: [793, 5.4, -370], b: [788, 0.3, -366], w: 1.0, c: [214, 232, 240] }, { t: 'strip', pts: [[787, -366], [776, -372], [768, -380], [763, -387]], w: 2, c: 'water' },
      { t: 'row', a: [621, -372], b: [621, -420], lantern: 1, gap: 16 }, { t: 'row', a: [680, -340], b: [740, -340], lantern: 1, gap: 20 }, { t: 'pav', at: [654, -350], r: 3, n: 6, rc: [86, 90, 96] }, { t: 'keep', q: [620, -334, 690, -296] });
    for (k = 0; k < 40; k++) { var bx = 624 + (k % 10) * 3.2 + (Math.floor(k / 10) % 2) * 1.4, bz = -326 + Math.floor(k / 10) * 3.4;
      tk.items.push(bush(bx, bz, [[170, 150, 220], [130, 110, 210], [236, 230, 240]][k % 3], 0.9, 'summer'), bush(bx, bz, [[226, 120, 140], [214, 70, 90], [244, 220, 226]][k % 3], 0.9, 'spring'), bush(bx, bz, [112, 150, 104], 0.7, 'autumn winter')); }
    [[690, -400], [704, -412], [676, -384], [730, -380], [740, -408], [662, -402], [712, -424], [748, -392]].forEach(function (q, i) { tk.items.push({ t: 'disc', at: q, r: 0.9, rz: 0.4, y: 0.23, c: [[240, 130, 60], [246, 240, 232], [226, 80, 50]][i % 3] }); });
    // 港邊：水族館圓頂的藍色腰線、碼頭的繫船柱、三間小攤、小船
    pt.items.push({ t: 'lathe', at: [-828, 662], prof: [[23.2, 2], [23.2, 3.4]], seg: 18, o: { c: [70, 130, 190] }, keep: false }, { t: 'box', q: [-944, 702, -862, 702.4], y0: 11, y1: 12.6, o: { c: [70, 130, 190], noMap: true }, keep: false }, { t: 'boat', at: [-930, 800], ax: 'x', c: [236, 236, 232] }, { t: 'sail', at: [-760, 900], ax: 'x' });
    for (k = 0; k < 24; k++) pt.items.push({ t: 'lathe', at: [-950 + k * 15, 757.4], prof: [[0.3, 0.15], [0.3, 0.6], [0.45, 0.7], [0.05, 0.8]], seg: 8, o: { c: [60, 62, 68] }, keep: false });
    for (k = 0; k < 3; k++) pt.items.push({ t: 'box', q: [-820 + k * 14, 720, -812 + k * 14, 726], y1: 2.8, o: { c: [240, 236, 226], cr: [[226, 96, 96], [90, 160, 200], [240, 200, 96]][k], seed: k, noMap: true }, keep: false }, { t: 'box', q: [-821 + k * 14, 726, -811 + k * 14, 728.4], y0: 2.3, y1: 2.5, o: { c: [[226, 96, 96], [90, 160, 200], [240, 200, 96]][k], cr: [[226, 96, 96], [90, 160, 200], [240, 200, 96]][k], noMap: true }, keep: false }, { t: 'glow', at: [-816 + k * 14, 728], y: 2, size: 2.6, c: [255, 214, 150] });
  })();

  /* ───────── 札幌：大通公園（冬天的雪雕、夏天的啤酒座）、電視塔、紅磚廳舍、時計台、薄野、啤酒園的煙囪、大學的銀杏道 ───────── */
  var sapZ = [];
  [-840, -560, -280, 0].forEach(function (x0, i) { var x1 = x0 + 280, xm = x0 + 140, W0 = [244, 246, 250];
    sapZ.push({ id: 'odori_' + i, type: 'scene', rect: [x0, -120, x1, 20], scene: {
      items: [{ t: 'disc', at: [xm, -74], r: 12, c: 'water', summer: 1 }, { t: 'disc', at: [xm - 70, -70], r: 10, rz: 6, c: [226, 120, 140], summer: 1 }, { t: 'disc', at: [xm + 70, -70], r: 10, rz: 6, c: [240, 200, 96], summer: 1 }, { t: 'tables', q: [xm - 110, -98, xm - 40, -86], gap: 5, summer: 1 },
        { t: 'box', q: [xm - 20, -92, xm + 20, -56], y1: 8, winter: 1, o: { c: W0, cr: W0, cl: 'flood', noMap: true } }, { t: 'box', q: [xm - 13, -86, xm + 13, -62], y0: 8, y1: 14, winter: 1, o: { c: W0, cr: W0, cl: 'flood', noMap: true }, keep: false }, { t: 'lathe', at: [xm - 16, -60], prof: [[2.4, 8], [2.4, 15], [0.1, 19]], seg: 8, winter: 1, o: { c: W0, cl: 'flood' }, keep: false }, { t: 'lathe', at: [xm + 16, -60], prof: [[2.4, 8], [2.4, 15], [0.1, 19]], seg: 8, winter: 1, o: { c: W0, cl: 'flood' }, keep: false },
        { t: 'lathe', at: [xm - 76, -66], prof: [[0.05, 0.15], [1.7, 0.6], [1.9, 1.8], [1.2, 2.8], [1.4, 3.6], [1.0, 4.6], [0.05, 4.9]], seg: 10, winter: 1, o: { c: W0 } }, { t: 'lathe', at: [xm + 76, -66], prof: [[0.05, 0.15], [1.7, 0.6], [1.9, 1.8], [1.2, 2.8], [1.4, 3.6], [1.0, 4.6], [0.05, 4.9]], seg: 10, winter: 1, o: { c: W0 } },
        { t: 'lmglow', at: [xm, -74], r: 26, y: 5, n: 10, size: 6, c: [150, 200, 255], winter: 1 }, { t: 'row', a: [x0 + 20, -104], b: [x1 - 20, -104], gap: 15, h: 9, r: 3.4 }, { t: 'row', a: [x0 + 24, -24], b: [x1 - 24, -24], bench: 1, gap: 26 }, { t: 'row', a: [x0 + 30, -6], b: [x1 - 30, -6], lamp: 1, gap: 40 }],
      paths: [[x0 + 14, -14, xm, -14], [xm, -14, x1 - 14, -14], [xm, -14, xm, -44]], pw: 3, hub: [xm, -14], pos: [xm, -74], top: 14, spots: [[xm, -44], [xm, -14], [x0 + 14, -14]], gates: [['W', -14, x0 + 14, -14], ['E', -14, x1 - 14, -14]] } }); });
  var sapporo = jpCity({
    id: 'sapporo', name: '札幌', en: 'SAPPORO', lat: 43.06, lng: 141.35, seed: 20261228, meet: '黃昏在電視塔的時鐘底下會合', freeze: true, snowGround: 0.8, flora: [null, 'ginkgo', null, 'cedar'], outerHills: [[-1950, 400, 560, 1400, 210, 600]],
    xs: jpGrid(-1120, 1120, { '0': ['ave', '站前通'] }), zs: jpGrid(-960, 960, { '300': ['ave', '薄野通'] }),
    climate: { temp: { winter: [-7, 0], spring: [3, 14], summer: [18, 26], autumn: [6, 16] }, wx: harbin.climate.wx },
    neon: [{ axis: 'z', at: 300, from: -280, to: 280, big: 1 }, { axis: 'x', at: 0, from: 160, to: 580, big: 1 }, { axis: 'z', at: 160, from: -560, to: 280 }], arcades: [{ a: [-550, 160], b: [270, 160], w: 9.6 }, { a: [280, 30], b: [280, 150], w: 9.6 }],
    over: [{ axis: 'z', at: 160, from: -560, to: 280, cls: 'ped', name: '狸小路' }, { axis: 'x', at: 280, from: 20, to: 160, cls: 'ped', name: '二條市場' }],
    commercial: [{ axis: 'z', at: 160, from: -560, to: 280 }, { axis: 'z', at: 300, from: -420, to: 420 }, { axis: 'x', at: 0, from: -540, to: 580 }, { axis: 'x', at: -280, from: 20, to: 440 }, { axis: 'x', at: 280, from: 20, to: 440 }, { axis: 'z', at: -260, from: -140, to: 560 }],
    admin: [['中央區', '大通公園、電視塔、紅磚廳舍、時計台、狸小路、薄野', 220, ['大通公園', '電視塔', '紅磚廳舍', '時計台', '狸小路', '薄野']], ['北區', '大學的銀杏道', 80, ['大學的銀杏道']], ['東區', '啤酒園', 70, ['啤酒園']], ['豐平區', '', 40, []], ['白石區', '', 40, []], ['西區', '', 30, []]],
    note: '這一版是壓縮還原：棋盤一樣的街道，中間橫著一條長長的大通公園，東頭是電視塔；北邊是紅磚廳舍、時計台和大學，南邊是狸小路和薄野。冬天公園裡有雪雕，夏天換成花圃和啤酒座。滑雪跳台、白色戀人工廠、小樽都沒有建。價錢是虛擬貨幣，不是日圓。',
    rects: [[-560, -260, 420, 160, 'center'], [-420, 160, 420, 580, 'sakariba']],
    districts: { jutaku: { name: '住宅區', typo: [['jphouse', 0.6], ['mid', 0.25], ['slabs', 0.15]], floors: [2, 5], tower: [9, 12], rc: [[150, 70, 60], [70, 100, 130], [90, 120, 96], [110, 110, 116], [60, 64, 70]] } },
    plan: { views: ['odori', 'tvtower', 'akarenga', 'tokeidai', 'hokudai'], rainViews: ['cafe_kissa', 'tea'], firstView: 'odori', night: ['tvtower', 'susukino', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'tvtower' },
    home: { look: [0, 0, 0], pos: [-600, 1700, 2400], fov: 30 }, metro: [{ id: 'N', name: '南北線', color: '#7FB894', stops: ['m_kita12', 'm_sapporo', 'm_odori', 'm_susukino', 'm_nakajima'] }, { id: 'T', name: '東西線', color: '#E0A060', stops: ['m_nishi11', 'm_odori', 'm_bus'] }],
    zones: sapZ.concat([
      { id: 'tvtower', type: 'scene', rect: [280, -120, 420, 20], scene: { ground: 'walk',
        items: [{ t: 'lattice', at: [350, -56], h: 147, w: 28, c: [206, 70, 56], levels: 8, frac: 0.8, tk: 1, decks: [[0.6, 7, 3]], gc: [255, 170, 90] }, { t: 'sign', scr: 1, at: [350, -39.6], y: 60, w: 12, h: 6, ax: 'x', c: [250, 190, 80] }],
        paths: [[294, -14, 350, -14], [350, -14, 406, -14]], pw: 0, hub: [350, -14], pos: [350, -56], top: 147, spots: [[350, -14]], gates: [['W', -14, 294, -14], ['E', -14, 406, -14]] } },
      { id: 'akarenga', type: 'scene', rect: [-420, -400, -140, -120], scene: {
        items: [{ t: 'box', q: [-340, -334, -220, -292], y1: 16, o: { st: 'lilong', c: [176, 92, 72], seed: 3, roof: 'hip', rc: [84, 110, 100], rise: 4 } }, { t: 'dome', at: [-280, -313], y: 19, r: 7, drum: 5, sq: 1.1, seg: 8, o: { c: [84, 110, 100] } }, { t: 'lake', e: [-200, -200, 24, 16, 0], kinds: ['ginkgo', null], gap: 0.3 }, { t: 'lake', e: [-360, -200, 24, 16, 0], kinds: ['ginkgo', null], gap: 0.3 },
          { t: 'row', a: [-290, -140], b: [-290, -270], kind: 'ginkgo', gap: 12, h: 8, r: 2.6 }, { t: 'row', a: [-270, -140], b: [-270, -270], kind: 'ginkgo', gap: 12, h: 8, r: 2.6 }],
        paths: [[-280, -134, -280, -274]], pw: 4, hub: [-280, -274], pos: [-280, -313], top: 30, spots: [[-280, -274]], gates: [['S', -280, -280, -134]], trees: { n: 90, kinds: ['ginkgo', null, 'cedar'] } } },
      { id: 'tokeidai', type: 'scene', rect: [140, -260, 280, -120], scene: { ground: 'walk',
        items: [{ t: 'box', q: [190, -218, 232, -182], y1: 7, o: { st: 'res', c: [240, 240, 236], seed: 3, roof: 'gable', rc: [176, 70, 60], rise: 3 } }, { t: 'box', q: [205, -188, 217, -176], y1: 15, o: { c: [240, 240, 236], noMap: true }, keep: false }, { t: 'lathe', at: [211, -182], prof: [[7.4, 15], [0.1, 20]], seg: 4, o: { c: [176, 70, 60] }, keep: false }, { t: 'glow', at: [211, -175.6], y: 12.4, size: 3.4, c: [255, 240, 200] },
          { t: 'row', a: [170, -160], b: [170, -200], gap: 14, h: 8, r: 3 }, { t: 'row', a: [252, -160], b: [252, -200], gap: 14, h: 8, r: 3 }],
        paths: [[211, -134, 211, -162]], pw: 0, hub: [211, -162], pos: [211, -196], top: 20, spots: [[211, -162]], gates: [['S', 211, 211, -134]] } },
      { id: 'beer', type: 'scene', rect: [700, -540, 980, -260], scene: {
        items: [{ t: 'box', q: [770, -480, 870, -440], y1: 16, o: { st: 'lilong', c: [176, 92, 72], seed: 3, roof: 'gable', rc: [96, 100, 108], rise: 4 } }, { t: 'box', q: [890, -470, 950, -410], y1: 14, o: { st: 'lilong', c: [176, 92, 72], seed: 5, roof: 'gable', rc: [96, 100, 108], rise: 4 } }, { t: 'lathe', at: [806, -404], prof: [[3, 0.15], [2, 46], [2.4, 47], [0.05, 47]], seg: 10, o: { c: [170, 96, 78], st: 'brick' } },
          { t: 'tables', q: [830, -400, 880, -380], gap: 5, summer: 1 }, { t: 'row', a: [730, -300], b: [950, -300], gap: 16, h: 9, r: 3.2 }],
        paths: [[712, -400, 772, -400], [772, -400, 772, -424]], pw: 3, hub: [772, -400], pos: [806, -404], top: 47, spots: [[772, -424], [772, -400]], gates: [['W', -400, 712, -400]], trees: { n: 70, kinds: [null, 'cedar', 'ginkgo'] } } },
      { id: 'hokudai', type: 'scene', rect: [-420, -960, -140, -540], scene: {
        items: [{ t: 'row', a: [-400, -757], b: [-160, -757], kind: 'ginkgo', gap: 9, h: 9, r: 3 }, { t: 'row', a: [-400, -743], b: [-160, -743], kind: 'ginkgo', gap: 9, h: 9, r: 3 }, { t: 'row', a: [-384, -940], b: [-384, -800], kind: 'cedar', gap: 7, h: 11, r: 1.6 },
          { t: 'box', q: [-304, -904, -220, -862], y1: 14, o: { st: 'lilong', c: [176, 92, 72], seed: 3, roof: 'hip', rc: [96, 100, 108], rise: 4 } }, { t: 'box', q: [-284, -684, -200, -642], y1: 10, o: { st: 'res', c: [240, 238, 232], seed: 5, roof: 'gable', rc: [84, 110, 100], rise: 3.4 } }, { t: 'lake', e: [-340, -620, 26, 14, 0.2], kinds: [null, 'ginkgo'], gap: 0.3 }],
        paths: [[-154, -750, -280, -750], [-280, -750, -400, -750], [-280, -750, -280, -842]], pw: 4, hub: [-280, -750], pos: [-280, -750], top: 16, spots: [[-280, -842], [-400, -750], [-280, -750]], gates: [['E', -750, -154, -750]], trees: { n: 160, kinds: [null, 'ginkgo', 'cedar', null] } } },
      { id: 'nakajima', type: 'park', rect: [-140, 580, 140, 860], pond: 1, dense: 1.0 }
    ])
  });
  sapporo.pois = jpPois(sapporo, {
    inn: { n: '狸小路旁的小旅館', short: '小旅館', near: [-280, 230], desc: '玄關有烘鞋機，房間的暖氣很強。' }, noodle: { n: '拉麵橫丁・味噌拉麵', near: [0, 370] }, izakaya: { n: '成吉思汗烤肉', near: [280, 370] }, sushi: { n: '市場的海鮮丼', near: [280, 90] },
    dessert: { n: '深夜的聖代店', near: [0, 440], desc: '喝完酒再來吃一杯聖代。' }, snack: { n: '狸小路小吃', near: [-140, 160], street: [[-550, 160], [270, 160]], desc: '烤玉米、馬鈴薯奶油、牛奶霜淇淋。' }, cafe_view: { n: '電視塔旁咖啡', near: [280, -260] }, souvenir: { n: '狸小路・土產店', near: [140, 160] }
  }).concat([
    { id: 'odori', n: '大通公園', k: 'park', zone: 'odori_2', h: [0, 24], look: 'tvtower', tags: ['walk', 'view', 'quiet'], desc: '橫在市中心的一條長公園；冬天是一座一座雪雕，夏天是噴水池、花圃和啤酒座。' },
    { id: 'tvtower', n: '電視塔', k: 'deck', zone: 'tvtower', h: [9, 22], c: 80, look: 'odori', tags: ['view'], desc: '公園東頭的紅色鐵塔，腰上有一個很大的電子鐘。' },
    { id: 'akarenga', n: '紅磚廳舍', k: 'landmark', zone: 'akarenga', h: [8.75, 18], tags: ['history', 'walk'], desc: '銀杏道走到底，紅磚的老廳舍頂著一個八角的綠色圓頂。' },
    { id: 'tokeidai', n: '時計台', k: 'landmark', zone: 'tokeidai', h: [8.75, 17], c: 20, tags: ['history'], desc: '白色木板牆、紅屋頂的小鐘樓，夾在高樓中間。' },
    { id: 'beer', n: '啤酒園', k: 'landmark', zone: 'beer', h: [11, 21], tags: ['history', 'local'], desc: '紅磚的老廠房和一根很高的煙囪。' },
    { id: 'hokudai', n: '大學的銀杏道', k: 'park', zone: 'hokudai', h: [0, 24], tags: ['walk', 'quiet'], desc: '兩排銀杏夾著一條筆直的路，秋天整條是金色的；旁邊有一排很高的白楊。' },
    { id: 'nakajima', n: '中島公園', k: 'park', zone: 'nakajima', h: [0, 24], tags: ['walk', 'quiet'], desc: '薄野南邊的池子和樹林。' },
    { id: 'susukino', n: '薄野', k: 'street', lp: [0, 300], street: [[-270, 300], [270, 300]], tags: ['walk', 'shop', 'view'], desc: '路口四面都是招牌，雪地把燈光映得更亮。' },
    { id: 'tanuki', n: '狸小路', k: 'street', lp: [-140, 160], street: [[-550, 160], [270, 160]], tags: ['walk', 'shop', 'local'], desc: '有拱廊的商店街，下雪天也走得很舒服。' }
  ], jpMetro([['m_kita12', '北 12 條站', 0, -680], ['m_sapporo', '札幌站', 0, -400], ['m_odori', '大通站', 0, 20], ['m_susukino', '薄野站', 0, 300], ['m_nakajima', '中島公園站', 0, 580], ['m_nishi11', '西 11 丁目站', -560, 20], ['m_bus', '巴士中心前站', 420, 20]]));

  /* ── 札幌補細（12/07）：車站的高塔、神宮與圓山的森林、滑雪跳台、薄野路口的大螢幕與冬天的冰雕、二條市場；大通公園各段、大學農場、啤酒園加細 ── */
  (function () {
    var hk = zoneOf(sapporo, 'hokudai').scene, br = zoneOf(sapporo, 'beer').scene, k, z, W0 = [244, 246, 250], ICE0 = { st: 'curtain', cl: 'flood', c: [206, 232, 246], noMap: true }, jump = [], ice = [];
    // 大通公園：每一段不一樣——西頭的石造老建築和玫瑰園、冰滑梯；玉米攤；發光的樹；冬天的市集小屋
    [0, 1, 2, 3].forEach(function (i) { var sc = zoneOf(sapporo, 'odori_' + i).scene, x0 = -840 + i * 280, xm = x0 + 140, it = sc.items;
      it.push({ t: 'box', q: [xm - 44, -40, xm - 41, -37.6], y1: 2.4, season: 'spring summer autumn', o: { c: [236, 230, 216], cr: [240, 200, 80], noMap: true }, keep: false }, { t: 'glow', at: [xm - 42.5, -36.6], y: 1.8, size: 2.4, c: [255, 210, 130], season: 'spring summer autumn' },
        { t: 'box', q: [xm + 41, -40, xm + 44, -37.6], y1: 2.4, season: 'spring summer autumn', o: { c: [236, 230, 216], cr: [226, 110, 90], noMap: true }, keep: false }, { t: 'glow', at: [xm + 42.5, -36.6], y: 1.8, size: 2.4, c: [255, 210, 130], season: 'spring summer autumn' });
      [-52, 52].forEach(function (dx) { [[3.4, 1.2], [2.4, 4], [1.3, 6.6]].forEach(function (q, j) { it.push({ t: 'lmglow', at: [xm + dx, -84], r: q[0], y: q[1], n: 7 - j * 2, size: 2.6, c: j === 1 ? [200, 230, 255] : [255, 250, 236], season: 'winter' }); }); it.push({ t: 'glow', at: [xm + dx, -84], y: 8.6, size: 4, c: [255, 240, 190], season: 'winter' }); });
      if (i === 0) it.push({ t: 'box', q: [x0 + 24, -96, x0 + 66, -66], y1: 12, o: { st: 'hist', c: [206, 200, 188], seed: 3, roof: 'hip', rc: [110, 118, 124], rise: 3 } }, { t: 'disc', at: [xm + 96, -74], r: 12, rz: 8, c: [226, 110, 130], season: 'summer' }, { t: 'disc', at: [xm + 96, -74], r: 6, rz: 4, y: 0.2, c: [246, 220, 140], season: 'summer' },
        { t: 'ramp', q: [xm + 50, -100, xm + 57, -72], ya: 6, yb: 0.3, c: [206, 232, 246], winter: 1 }, { t: 'box', q: [xm + 50, -104, xm + 57, -100], y1: 6, winter: 1, o: { c: W0, cr: W0, noMap: true }, keep: false });
      if (i === 3) for (k = 0; k < 5; k++) it.push({ t: 'box', q: [xm - 104 + k * 18, -42, xm - 95 + k * 18, -35], y1: 3, season: 'winter', o: { c: [150, 116, 84], seed: k, roof: 'gable', rc: [176, 60, 56], rise: 1.6, noMap: true }, keep: false }, { t: 'glow', at: [xm - 99.5 + k * 18, -33.6], y: 2.2, size: 2.8, c: [255, 200, 130], season: 'winter' });
    });
    // 大學：農場的白牆紅頂牛舍和筒倉、小河
    hk.items.push({ t: 'box', q: [-242, -944, -200, -914], y1: 7, o: { st: 'res', c: [240, 240, 236], seed: 7, roof: 'gable', rc: [176, 70, 60], rise: 5 } }, { t: 'lathe', at: [-190, -930], prof: [[3, 0.15], [3, 12], [0.1, 15]], seg: 10, o: { c: [236, 232, 222] } }, { t: 'box', q: [-180, -900, -158, -880], y1: 5, o: { st: 'res', c: [240, 240, 236], seed: 9, roof: 'gable', rc: [176, 70, 60], rise: 3.6 } },
      { t: 'water', q: [-400, -706, -164, -700], ax: 'x', rim: true }, { t: 'row', a: [-396, -712], b: [-170, -712], gap: 18, h: 9, r: 3.4 });
    // 啤酒園：戶外的大銅釜、冬天的燈樹
    br.items.push({ t: 'lathe', at: [840, -330], prof: [[0.05, 0.15], [2.6, 0.6], [3.2, 2.6], [2.4, 4.6], [1.0, 5.4], [1.0, 6.6], [0.05, 6.8]], seg: 12, o: { c: [186, 116, 74] } }, { t: 'lmglow', at: [800, -340], r: 3, y: 2, n: 7, size: 2.6, c: [255, 250, 236], season: 'winter' }, { t: 'lmglow', at: [800, -340], r: 1.6, y: 5, n: 5, size: 2.6, c: [255, 214, 140], season: 'winter' });
    // 跳台：塔、助滑道、落地的大斜坡（冬天是白的）、兩側的桁架、吊椅
    [352, 372, 392, 412].forEach(function (zz) { var yy = 86 - (zz - 334) * (42 / 90); [-1005, -995].forEach(function (x) { jump.push({ t: 'beam', a: [x, 0.2, zz], b: [x, yy, zz], w: 0.5, c: [226, 228, 232] }); }); jump.push({ t: 'beam', a: [-1005, 0.2, zz], b: [-995, yy, zz], w: 0.3, c: [226, 228, 232] }, { t: 'beam', a: [-1005, yy - 1, zz], b: [-1005, yy + 8, zz - 20], w: 0.3, c: [226, 228, 232] }); });
    for (k = 0; k < 6; k++) ice.push({ t: 'lathe', at: [30 + k * 18 + (k > 1 ? 14 : 0), 408], prof: [[[1.6, 0.15], [1.6, 2.4], [0.9, 3.2], [1.3, 4.4], [0.05, 5.4]], [[1.4, 0.15], [0.5, 2.2], [1.7, 3], [0.05, 4.6]], [[1.8, 0.15], [1.8, 1], [0.8, 1.6], [0.8, 4.6], [0.05, 5.2]]][k % 3], seg: 6, season: 'winter', o: ICE0, keep: false }, { t: 'glow', at: [30 + k * 18 + (k > 1 ? 14 : 0), 406], y: 1.6, size: 3.4, c: [[150, 200, 255], [255, 170, 220], [170, 255, 220]][k % 3], season: 'winter' });
    sapporo.zones.push(
      { id: 'sapporoeki', type: 'scene', rect: [-140, -540, 140, -400], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-120, -502, 120, -452], y1: 30, o: { st: 'office', cl: 'shop', c: [214, 200, 180], seed: 3 } }, { t: 'box', q: [60, -532, 112, -490], y1: 173, o: { st: 'curtain', cl: 'office', c: [176, 190, 206], seed: 5 } }, { t: 'box', q: [-122, -532, -60, -474], y1: 52, o: { st: 'curtain', cl: 'shop', c: [200, 206, 214], seed: 7 } },
          { t: 'glow', at: [86, -511], y: 175, size: -8, c: [255, 90, 80], cl: 5 }, { t: 'glow', at: [0, -451.4], y: 20, size: 5, c: [150, 200, 255] }, { t: 'row', a: [-110, -432], b: [-30, -432], gap: 14, h: 8, r: 3 }, { t: 'row', a: [30, -432], b: [110, -432], gap: 14, h: 8, r: 3 }, { t: 'row', a: [-100, -420], b: [100, -420], lamp: 1, gap: 40 }],
        paths: [[0, -414, 0, -442]], pw: 0, hub: [0, -442], pos: [0, -477], top: 173, spots: [[0, -442]], gates: [['S', 0, 0, -442]] } },
      { id: 'jingu', type: 'scene', rect: [-1120, -120, -840, 300], scene: {
        items: [{ t: 'strip', pts: [[-856, 90], [-1000, 90]], w: 9, c: [214, 208, 194] }, { t: 'torii', at: [-872, 90], ax: 'x', s: 2.2, c: [150, 118, 88] }, { t: 'torii', at: [-950, 90], ax: 'x', s: 1.5, c: [150, 118, 88] },
          { t: 'hall', q: [-1012, 78, -1002, 102], o: { h: 6, gab: true, c: [176, 150, 110], rc: [120, 104, 84], open: true, noMap: true, noPlq: true, bay: 8 } }, { t: 'hall', q: [-1064, 72, -1032, 108], o: { h: 7, gab: true, c: [176, 150, 110], rc: [120, 104, 84], base: [1, 0.5], bay: 5 } }, { t: 'pav', at: [-980, 110], r: 3, n: 4, rc: [120, 104, 84] },
          { t: 'wall', q: [-1012, 50, -1012, 76], h: 2.6, c: [176, 150, 110], cap: [120, 104, 84] }, { t: 'wall', q: [-1012, 104, -1012, 130], h: 2.6, c: [176, 150, 110], cap: [120, 104, 84] },
          { t: 'row', a: [-880, 84], b: [-996, 84], lantern: 1, gap: 16 }, { t: 'row', a: [-880, 96], b: [-996, 96], lantern: 1, gap: 16 }, { t: 'row', a: [-1090, 230], b: [-870, 230], kind: 'sakura', gap: 11, h: 7, r: 3.2 }, { t: 'row', a: [-1090, 252], b: [-870, 252], kind: 'sakura', gap: 11, h: 7, r: 3.2 }],
        paths: [[-854, 90, -940, 90], [-940, 90, -996, 90], [-996, 90, -1022, 90], [-940, 90, -940, 240]], pw: 0, hub: [-940, 90], pos: [-1048, 90], top: 14, spots: [[-1022, 90], [-940, 240], [-940, 90]], gates: [['E', 90, -854, 90]], trees: { n: 900, kinds: ['cedar', null, 'cedar', null], hmin: 9, hmax: 15 } } },
      { id: 'okurayama', type: 'scene', rect: [-1120, 300, -840, 580], scene: {
        items: jump.concat([{ t: 'box', q: [-1012, 320, -988, 334], y1: 92, o: { st: 'office', cl: 'office', c: [236, 238, 240], seed: 3 } }, { t: 'ramp', q: [-1005, 334, -995, 424], ya: 86, yb: 44, c: [236, 240, 244] },
          { t: 'box', q: [-1016, 424, -984, 428], y1: 44, o: { c: [226, 228, 232], noMap: true } },
          { t: 'disc', at: [-1000, 560], r: 22, rz: 10, c: [226, 228, 232] }, { t: 'box', q: [-960, 500, -940, 540], y1: 7, o: { st: 'res', c: [226, 222, 214], seed: 5 } },
          { t: 'ropeway', a: [-966, 3, 548], b: [-966, 88, 334], n: 10, cs: 0.5, tk: 0.14, c: [226, 80, 62], pylons: 4 }, { t: 'glow', at: [-1000, 327], y: 94, size: 8, c: [255, 240, 200] }]),
        paths: [[-854, 556, -930, 556], [-930, 556, -966, 556]], pw: 0, hub: [-930, 556], pos: [-1000, 440], top: 92, spots: [[-966, 556], [-930, 556]], gates: [['E', 556, -854, 556]], trees: { n: 420, kinds: ['cedar', null, 'cedar'], hmin: 8, hmax: 13 } } },
      { id: 'susukino', type: 'scene', rect: [0, 300, 140, 440], scene: { ground: 'walk',
        items: ice.concat([{ t: 'box', q: [22, 322, 82, 382], y1: 46, o: { st: 'office', cl: 'shop', c: [214, 212, 206], seed: 3 } }, { t: 'box', q: [92, 322, 128, 396], y1: 34, o: { st: 'curtain', cl: 'shop', c: [200, 206, 214], seed: 5 } },
          { t: 'sign', scr: 1, at: [52, 321.6], y: 14, w: 52, h: 26, ax: 'x', c: [250, 190, 80] }, { t: 'sign', scr: 1, at: [21.6, 352], y: 14, w: 52, h: 26, ax: 'z', c: [120, 200, 240] }, { t: 'sign', at: [52, 321.6], y: 6, w: 50, h: 5, ax: 'x', c: [236, 84, 84] }, { t: 'sign', at: [21.6, 352], y: 6, w: 50, h: 5, ax: 'z', c: [240, 120, 190] },
          { t: 'sign', scr: 1, at: [110, 321.6], y: 12, w: 30, h: 18, ax: 'x', c: [240, 120, 190] }, { t: 'sign', at: [110, 396.4], y: 8, w: 28, h: 10, ax: 'x', c: [250, 190, 80] }]),
        paths: [[70, 426, 70, 400]], pw: 0, hub: [70, 400], pos: [52, 352], top: 46, spots: [[70, 400]], gates: [['S', 70, 70, 400]] } });
    sapporo.pois.push(
      { id: 'sapporoeki', n: '車站的高塔', k: 'deck', zone: 'sapporoeki', h: [10, 22], c: 70, look: 'tvtower', tags: ['view', 'shop'], desc: '站前大街走到底就是車站：正面一座玻璃門廳，牆上掛著大鐘；旁邊一棟很高的玻璃樓，頂上看得到棋盤一樣的街道。' },
      { id: 'jingu', n: '神宮・圓山的森林', short: '神宮', k: 'landmark', zone: 'jingu', h: [6, 17], tags: ['history', 'quiet', 'walk'], desc: '很深的森林裡，碎石路穿過兩座木鳥居到素木的社殿；南邊兩排櫻花，春天大家在樹下鋪墊子。' },
      { id: 'okurayama', n: '滑雪跳台', k: 'view', zone: 'okurayama', h: [9, 18], c: 50, look: 'tvtower', tags: ['view'], desc: '很陡的助滑道接一道有弧度的大斜坡，坡上畫著紅色的 K 點線，旁邊有裁判塔和照明柱，吊椅一路上到塔頂的展望室；站在底下抬頭看會腿軟。' },
      { id: 'sukicross', n: '薄野路口', k: 'view', zone: 'susukino', h: [0, 24], tags: ['view', 'walk', 'local'], desc: '街角整面樓都是大螢幕和招牌；冬天路邊擺著一排打了彩色燈的冰雕。' },
      { id: 'nijo', n: '二條市場', k: 'street', lp: [280, 90], street: [[280, 30], [280, 150]], tags: ['walk', 'shop', 'local'], desc: '拱廊底下賣螃蟹、扇貝和海膽，可以當場做成海鮮丼。' });
    sapporo.plan.views = ['odori', 'tvtower', 'jingu', 'okurayama', 'hokudai'];
    sapporo.admin[0] = ['中央區', '大通公園、電視塔、紅磚廳舍、時計台、狸小路、薄野、神宮、跳台', 280, ['大通公園', '電視塔', '紅磚廳舍', '時計台', '狸小路', '二條市場', '薄野', '薄野路口', '神宮', '滑雪跳台', '中島公園']];
    sapporo.admin[1] = ['北區', '車站、大學的銀杏道', 110, ['車站的高塔', '大學的銀杏道']];
  })();

  /* ── 札幌再細一輪（12/07）：跳台有弧度的落地坡、邊板、K 點線、助滑道的軌道、裁判塔、照明柱、看台、塔頂的展望室；大通公園的花圃和噴水；車站的玻璃門廳、大鐘、雨庇 ── */
  (function () {
    var ok = zoneOf(sapporo, 'okurayama').scene, st = zoneOf(sapporo, 'sapporoeki').scene, k, a, LP = [[428, 40], [446, 36.4], [464, 28.6], [482, 19.6], [500, 11.4], [516, 5.6], [532, 2.4], [548, 1.2]], WALL = { c: [200, 204, 208], cr: [200, 204, 208], noMap: true };
    function ly(z) { for (var i = 0; i + 1 < LP.length; i++) if (z <= LP[i + 1][0]) return LP[i][1] + (LP[i + 1][1] - LP[i][1]) * (z - LP[i][0]) / (LP[i + 1][0] - LP[i][0]); return LP[LP.length - 1][1]; }
    for (k = 0; k + 1 < LP.length; k++) { var z0 = LP[k][0], z1 = LP[k + 1][0], y0 = LP[k][1], y1 = LP[k + 1][1];
      ok.items.push({ t: 'ramp', q: [-1016, z0, -984, z1], ya: y0, yb: y1, c: [244, 246, 250], cl: 'flood', winter: 1 }, { t: 'ramp', q: [-1016, z0, -984, z1], ya: y0, yb: y1, c: [84, 146, 96], cl: 'flood', summer: 1 },
        { t: 'box', q: [-1016.4, z0, -1015.8, z1], y1: y1, o: WALL, keep: false }, { t: 'box', q: [-984.2, z0, -983.6, z1], y1: y1, o: WALL, keep: false },
        { t: 'beam', a: [-1016, y0 + 0.5, z0], b: [-1016, y1 + 0.5, z1], w: 0.4, c: [40, 90, 170] }, { t: 'beam', a: [-984, y0 + 0.5, z0], b: [-984, y1 + 0.5, z1], w: 0.4, c: [40, 90, 170] },   // 兩邊的藍色邊板
        { t: 'ramp', q: [-1021, z0, -1017.4, z1], ya: y0 - 0.4, yb: y1 - 0.4, c: [176, 180, 186] }, { t: 'box', q: [-1021.3, z0, -1020.7, z1], y1: Math.max(0.2, y1 - 0.4), o: WALL, keep: false }); }   // 旁邊一道階梯
    [[482, [40, 90, 170]], [500, [214, 60, 56]], [516, [40, 90, 170]]].forEach(function (q) { ok.items.push({ t: 'beam', a: [-1015.6, ly(q[0]) + 0.12, q[0]], b: [-984.4, ly(q[0]) + 0.12, q[0]], w: 0.34, c: q[1] }); });   // 紅色的 K 點線、上下兩條藍線
    ok.items.push({ t: 'keep', q: [-1034, 312, -968, 574] },
      { t: 'beam', a: [-1001.2, 86.12, 334], b: [-1001.2, 44.12, 424], w: 0.18, c: [90, 110, 140] }, { t: 'beam', a: [-998.8, 86.12, 334], b: [-998.8, 44.12, 424], w: 0.18, c: [90, 110, 140] }, { t: 'beam', a: [-1005, 87, 334], b: [-1005, 45, 424], w: 0.22, c: [226, 228, 232] }, { t: 'beam', a: [-995, 87, 334], b: [-995, 45, 424], w: 0.22, c: [226, 228, 232] }, { t: 'beam', a: [-1005, 85, 339], b: [-995, 85, 339], w: 0.3, c: [214, 60, 56] },   // 助滑道的兩條軌道、扶手、起跳的橫桿
      { t: 'box', q: [-1017, 314, -983, 340], y0: 92, y1: 98.4, o: { st: 'curtain', cl: 'office', c: [190, 206, 220], seed: 9, noMap: true }, keep: false }, { t: 'box', q: [-1018, 313, -982, 341], y0: 98.4, y1: 99.2, o: { c: [236, 238, 240], cr: [236, 238, 240], noMap: true }, keep: false }, { t: 'beam', a: [-1000, 99, 327], b: [-1000, 112, 327], w: 0.3, c: [226, 228, 232] }, { t: 'glow', at: [-1000, 327], y: 112.6, size: -4, c: [255, 90, 80], cl: 5 },   // 塔頂的展望室和天線
      { t: 'box', q: [-1032, 462, -1024, 474], y1: 34, o: { st: 'office', cl: 'office', c: [236, 238, 240], seed: 11 } }, { t: 'box', q: [-1033.4, 460.6, -1022.6, 475.4], y0: 34, y1: 38.4, o: { st: 'curtain', cl: 'office', c: [190, 206, 220], seed: 13, noMap: true }, keep: false },   // 裁判塔
      { t: 'ramp', q: [-1024, 556, -976, 568], ya: 0.3, yb: 4.8, c: [70, 100, 150] }, { t: 'box', q: [-1024, 568, -976, 568.6], y1: 5.6, o: WALL, keep: false },   // 山腳的看台
      { t: 'box', q: [-934, 474, -900, 498], y1: 9, o: { st: 'curtain', cl: 'shop', c: [200, 214, 226], seed: 15 } }, { t: 'box', q: [-936, 472, -898, 500], y0: 9, y1: 9.6, o: { c: [236, 238, 240], cr: [236, 238, 240], noMap: true }, keep: false },
      { t: 'row', a: [-950, 548], b: [-870, 548], lamp: 1, gap: 26 });
    [[-1026, 440], [-1026, 500], [-974, 452], [-974, 512]].forEach(function (q) { var h = ly(q[1]) + 15; ok.items.push({ t: 'box', q: [q[0] - 0.3, q[1] - 0.3, q[0] + 0.3, q[1] + 0.3], y1: h, o: { c: [200, 204, 208], noMap: true }, keep: false }, { t: 'box', q: [q[0] - 1.6, q[1] - 0.3, q[0] + 1.6, q[1] + 0.3], y0: h, y1: h + 1.4, o: { c: [236, 238, 240], cr: [236, 238, 240], noMap: true }, keep: false }, { t: 'glow', at: q, y: h + 0.4, size: 7, c: [255, 250, 236] }); });
    // 大通公園：兩塊平面色塊改成石邊圍起來的花圃（不結冰的季節才有花），噴水池加石邊和三層水柱
    [0, 1, 2, 3].forEach(function (i) { var sc = zoneOf(sapporo, 'odori_' + i).scene, xm = -840 + i * 280 + 140, j;
      sc.items = sc.items.filter(function (it) { return !(it.t === 'disc' && (it.summer || it.season) && it.c !== 'water'); });
      [[-70, [[226, 120, 140], [214, 70, 90], [244, 240, 232]]], [70, [[240, 200, 96], [246, 160, 70], [244, 240, 232]]]].forEach(function (q, s2) {
        sc.items.push({ t: 'disc', at: [xm + q[0], -70], r: 10.6, rz: 6.6, c: [200, 196, 186], summer: 1 }, { t: 'disc', at: [xm + q[0], -70], r: 10, rz: 6, y: 0.21, c: [118, 150, 110], summer: 1 });
        for (j = 0; j < 14; j++) { var an = j * Math.PI / 7, rr = j % 2 ? 0.78 : 0.42; sc.items.push({ t: 'lathe', at: [xm + q[0] + Math.cos(an) * 10 * rr, -70 + Math.sin(an) * 6 * rr], prof: [[0.7, 0.2], [1.0, 0.8], [0.5, 1.3], [0.05, 1.4]], seg: 6, summer: 1, o: { c: q[1][(j + i) % 3] }, keep: false }); }
        sc.items.push({ t: 'lathe', at: [xm + q[0], -70], prof: [[0.8, 0.2], [1.2, 1.0], [0.6, 1.7], [0.05, 1.8]], seg: 6, summer: 1, o: { c: q[1][(i + s2) % 3] }, keep: false }); });
      sc.items.push({ t: 'lathe', at: [xm, -74], prof: [[12.8, 0.15], [12.6, 0.7], [12.0, 0.7], [12.0, 0.22]], seg: 20, summer: 1, o: { c: [200, 196, 186], st: 'stone' }, keep: false }, { t: 'lathe', at: [xm, -74], prof: [[2.2, 0.2], [1.2, 1.4], [3.2, 1.9], [0.8, 3.0], [1.8, 3.4], [0.1, 5.2]], seg: 10, summer: 1, o: { c: [176, 170, 158] }, keep: false },
        { t: 'lmglow', at: [xm, -74], r: 8, y: 0.9, n: 8, size: 2.4, c: [200, 226, 250], summer: 1 }); });
    // 車站：正面突出來的玻璃門廳、牆上的大鐘、門口的雨庇、站前的花箱和候車亭
    st.items.push({ t: 'box', q: [-24, -452, 24, -446], y1: 24, o: { st: 'curtain', cl: 'shop', c: [190, 206, 220], seed: 9, noMap: true }, keep: false }, { t: 'box', q: [-25, -452, 25, -445.4], y0: 24, y1: 25, o: { c: [236, 238, 240], cr: [236, 238, 240], noMap: true }, keep: false },
      { t: 'box', q: [-44, -446, 44, -438], y0: 6.2, y1: 6.7, o: { c: [236, 238, 240], cr: [236, 238, 240], noMap: true }, keep: false }, { t: 'box', q: [-3.4, -451.9, 3.4, -451.5], y0: 26.4, y1: 33.2, o: { c: [246, 246, 242], noMap: true }, keep: false }, { t: 'glow', at: [0, -451], y: 29.8, size: 6, c: [236, 244, 255] },
      { t: 'row', a: [-96, -438], b: [-52, -438], planter: 1, gap: 11 }, { t: 'row', a: [52, -438], b: [96, -438], planter: 1, gap: 11 },
      { t: 'box', q: [-112, -412, -52, -408.6], y0: 3.0, y1: 3.3, o: { c: [214, 222, 230], cr: [214, 222, 230], noMap: true }, keep: false }, { t: 'box', q: [52, -412, 112, -408.6], y0: 3.0, y1: 3.3, o: { c: [214, 222, 230], cr: [214, 222, 230], noMap: true }, keep: false },
      { t: 'beam', a: [-120, 30.6, -451.6], b: [120, 30.6, -451.6], w: 0.5, c: [176, 150, 120] }, { t: 'beam', a: [-120, 15, -451.7], b: [-24, 15, -451.7], w: 0.4, c: [176, 150, 120] }, { t: 'beam', a: [24, 15, -451.7], b: [120, 15, -451.7], w: 0.4, c: [176, 150, 120] });
    [-40, -20, 20, 40].forEach(function (x) { st.items.push({ t: 'box', q: [x - 0.3, -438.8, x + 0.3, -438.2], y1: 6.2, o: { c: [200, 204, 208], noMap: true }, keep: false }); });
    [-108, -82, -56, 56, 82, 108].forEach(function (x) { st.items.push({ t: 'box', q: [x - 0.2, -410.5, x + 0.2, -410.1], y1: 3.0, o: { c: [200, 204, 208], noMap: true }, keep: false }); });
    for (k = 0; k < 12; k++) { a = k * Math.PI / 6; st.items.push({ t: 'beam', a: [Math.cos(a) * 3.3, 29.8 + Math.sin(a) * 3.3, -451.4], b: [Math.cos(a + Math.PI / 6) * 3.3, 29.8 + Math.sin(a + Math.PI / 6) * 3.3, -451.4], w: 0.34, c: [60, 62, 68] }); }
    st.items.push({ t: 'beam', a: [0, 29.8, -451.3], b: [0, 32.2, -451.3], w: 0.22, c: [60, 62, 68] }, { t: 'beam', a: [0, 29.8, -451.3], b: [1.8, 28.8, -451.3], w: 0.22, c: [60, 62, 68] });   // 鐘的兩根指針
  })();

  /* ───────── 福岡：那珂川與屋台、運河邊的商場、櫛田神社、大濠公園與城跡、海邊的三角高塔與巨蛋、川端商店街 ───────── */
  var fukZ = [], FKZ = [-820, -540, -260, 20, 300, 580, 860];
  FKZ.slice(0, -1).forEach(function (z0, i) { var z1 = FKZ[i + 1], zm = (z0 + z1) / 2, z, it = [{ t: 'water', q: [30, z0 + 14, 110, z1 - 14], rim: false, wc: [96, 124, 136] }, { t: 'row', a: [118, z0 + 24], b: [118, z1 - 24], lamp: 1, gap: 36 }];
    if (i === 2 || i === 3) for (z = z0 + 26; z + 6 < z1 - 22; z += 9) it.push({ t: 'box', q: [19.5, z, 25, z + 5.4], y1: 2.3, o: { c: [236, 230, 216], cr: [200, 60, 50], noMap: true }, keep: false }, { t: 'box', q: [19.2, z + 0.2, 19.5, z + 5.2], y0: 1.5, y1: 2.2, o: { c: [200, 60, 50], noMap: true }, keep: false }, { t: 'glow', at: [18.4, z + 2.7], y: 2, size: 3.2, c: [255, 190, 120] });
    else it.push({ t: 'row', a: [22, z0 + 24], b: [22, z1 - 24], kind: i % 2 ? 'sakura' : 'willow', gap: 14 });
    fukZ.push({ id: 'naka_' + i, type: 'scene', rect: [0, z0, 140, z1], scene: { ground: 'walk', items: it, paths: [[13, z0 + 18, 13, zm], [13, zm, 13, z1 - 18], [126, z0 + 18, 126, zm], [126, zm, 126, z1 - 18]], pw: 0, hub: [13, zm], pos: [70, zm], top: 3, spots: [[13, zm], [13, z0 + 18], [13, z1 - 18], [126, zm]], gates: [['W', zm, 13, zm], ['E', zm, 126, zm]] } }); });
  var fukuoka = jpCity({
    id: 'fukuoka', name: '福岡', en: 'FUKUOKA', lat: 33.59, lng: 130.40, seed: 20261229, meet: '黃昏在河邊的屋台前會合',
    xs: jpGrid(-1120, 1120, { '-140': ['ave', '渡邊通'], '560': ['ave', '大博通'] }), zs: jpGrid(-820, 860, { '20': ['ave', '明治通'], '-540': ['st', '那之津通'] }),
    water: [[-9999, -9999, 9999, -820]], riverPath: [[-1700, -960], [0, -1000], [1700, -960]],
    neon: [{ axis: 'x', at: 140, from: -260, to: 300, big: 1 }, { axis: 'z', at: 20, from: -280, to: 560, big: 1 }, { axis: 'x', at: -140, from: -260, to: 300, big: 1 }], arcades: [{ a: [280, -250], b: [280, 10], w: 9.6 }],
    over: [{ axis: 'x', at: 280, from: -260, to: 20, cls: 'ped', name: '川端商店街' }],
    commercial: [{ axis: 'x', at: 280, from: -260, to: 20 }, { axis: 'x', at: 140, from: -260, to: 300 }, { axis: 'z', at: 20, from: -280, to: 560 }, { axis: 'x', at: -140, from: -260, to: 300 }, { axis: 'z', at: 160, from: -280, to: 0 }, { axis: 'x', at: 560, from: -260, to: 300 }, { axis: 'z', at: -260, from: -280, to: 560 }],
    admin: [['博多區', '中洲、屋台、運河邊的商場、櫛田神社、川端商店街', 200, ['河邊的屋台', '運河邊的商場', '櫛田神社', '川端商店街']], ['中央區', '天神、大濠公園、城跡', 150, ['大濠公園']], ['早良區', '海邊的高塔', 80, ['海邊的高塔', '巨蛋']], ['東區', '', 40, []], ['南區', '', 40, []]],
    note: '這一版是壓縮還原：北邊是海，一條河從南到北穿過中間，河邊晚上是一整排屋台；西邊是天神和大濠公園，再往西的海邊是高塔和巨蛋，東邊是博多的老街。屋台只是擺著的攤子，不能坐下來點菜；太宰府、能古島都在城外，沒有建。價錢是虛擬貨幣，不是日圓。',
    rects: [[420, -260, 560, 20, 'machi'], [560, 440, 1120, 860, 'machi'], [-280, -260, 0, 300, 'center'], [140, -260, 560, 160, 'sakariba'], [560, -260, 1120, 300, 'center'], [-1120, -820, 1120, -540, 'bay']],
    gates: [{ t: 'torii', at: [280, -252], ax: 'z', w: 9.6, h: 7 }, { t: 'torii', at: [280, 12], ax: 'z', w: 9.6, h: 7 }],
    plan: { views: ['yatai', 'ohori', 'ftower', 'kushida', 'canal'], rainViews: ['cafe_kissa', 'tea'], firstView: 'kushida', night: ['yatai', 'canal', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'ftower' },
    home: { look: [0, 0, -100], pos: [-600, 1700, 2300], fov: 30 }, metro: [{ id: 'K', name: '機場線', color: '#E0A060', stops: ['m_ohori', 'm_tenjin', 'm_nakasu', 'm_hakata'] }],
    zones: fukZ.concat([
      { id: 'momochi', type: 'scene', rect: [-980, -820, -700, -540], scene: { ground: 'walk',
        items: [{ t: 'lathe', at: [-840, -690], prof: [[15, 0.15], [14, 100], [13.5, 123], [4, 128], [1.2, 234]], seg: 3, o: { st: 'curtain', cl: 'office', c: [176, 200, 220], seed: 3 } }, { t: 'glow', at: [-840, -690], y: 236, size: -8, c: [255, 90, 80], cl: 5 }, { t: 'lmglow', at: [-840, -690], r: 15, y: 120, n: 3, size: 12, c: [200, 230, 255] },
          { t: 'strip', pts: [[-966, -796], [-714, -796]], w: 30, c: [226, 208, 168], y: 0.17 }, { t: 'box', q: [-844, -856, -836, -812], y0: 0.4, y1: 1.2, o: { c: [186, 186, 182], noMap: true }, keep: false }, { t: 'box', q: [-858, -884, -822, -856], y0: 1, y1: 9, o: { st: 'res', c: [240, 240, 236], seed: 5, roof: 'gable', rc: [206, 120, 70], rise: 3, noMap: true }, keep: false },
          { t: 'row', a: [-960, -776], b: [-720, -776], kind: 'palm', gap: 16, h: 8, r: 2.4 }],
        paths: [[-770, -554, -770, -700], [-770, -700, -770, -788], [-770, -700, -806, -700]], pw: 0, hub: [-770, -700], pos: [-840, -690], top: 234, spots: [[-770, -788], [-806, -700], [-770, -700]], gates: [['S', -770, -770, -554]] } },
      { id: 'fdome', type: 'scene', rect: [-700, -820, -420, -540], scene: { ground: 'plaza',
        items: [{ t: 'dome', at: [-570, -692], r: 62, drum: 16, sq: 0.35, seg: 22, o: { c: [196, 200, 206] } }, { t: 'box', q: [-474, -764, -444, -646], y1: 140, o: { st: 'curtain', cl: 'res', c: [226, 230, 234], seed: 3 } }, { t: 'row', a: [-680, -560], b: [-440, -560], kind: 'palm', gap: 18, h: 8, r: 2.4 }],
        paths: [[-459, -554, -459, -612]], pw: 0, hub: [-459, -612], pos: [-570, -692], top: 60, spots: [[-459, -612]], gates: [['S', -459, -459, -554]] } },
      { id: 'ohori', type: 'scene', rect: [-700, -260, -280, 160], scene: {
        items: [{ t: 'lake', e: [-540, -50, 130, 96, 0], kinds: ['willow', 'pine', 'sakura'], gap: 0.14, boats: 6 }, { t: 'causeway', pts: [[-540, -150], [-540, 50]], w: 5, gap: 14 }, { t: 'isle', at: [-470, -70], r: 10, trees: 4, kind: 'pine' }, { t: 'isle', at: [-610, -30], r: 8, pav: 6, pr: 4, trees: 2, kind: 'pine', rc: [206, 76, 58] },
          { t: 'box', q: [-372, -206, -300, -200], y1: 6, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'box', q: [-372, -200, -366, -90], y1: 6, o: { c: [150, 146, 138], st: 'stone' } }, { t: 'tenshu', at: [-330, -150], s: 9, n: 2, base: 6 }, { t: 'row', a: [-350, -60], b: [-350, 120], kind: 'sakura', gap: 12, h: 7, r: 3 }, { t: 'row', a: [-320, -60], b: [-320, 120], kind: 'sakura', gap: 12, h: 7, r: 3 }],
        paths: [[-680, -166, -540, -166], [-540, -166, -396, -166], [-396, -166, -396, -50], [-396, -50, -396, 66], [-396, 66, -540, 66], [-540, 66, -680, 66], [-680, 66, -680, -50], [-680, -50, -680, -166], [-540, -166, -540, -150], [-540, 50, -540, 66]],
        pw: 3, hub: [-540, -166], pos: [-540, -50], top: 8, spots: [[-540, -166], [-396, -50], [-540, 66], [-680, -50]], gates: [['N', -540, -540, -166], ['E', -50, -396, -50]], trees: { n: 70, kinds: ['pine', 'sakura', null] } } },
      { id: 'canal', type: 'scene', rect: [140, 160, 420, 440], scene: { ground: 'walk',
        items: [{ t: 'box', q: [170, 186, 392, 228], y1: 36, o: { st: 'office', cl: 'shop', c: [206, 96, 90], seed: 3 } }, { t: 'box', q: [170, 372, 392, 414], y1: 30, o: { st: 'office', cl: 'shop', c: [226, 150, 96], seed: 5 } }, { t: 'box', q: [164, 236, 200, 364], y1: 28, o: { st: 'office', cl: 'shop', c: [150, 110, 150], seed: 7 } },
          { t: 'disc', at: [296, 300], r: 40, rz: 24, c: 'water' }, { t: 'lmglow', at: [296, 300], r: 14, y: 1.2, n: 8, size: 3, c: [170, 210, 255] }, { t: 'sign', scr: 1, at: [281, 228.4], y: 8, w: 60, h: 16, ax: 'x', c: [240, 120, 190] }, { t: 'sign', scr: 1, at: [281, 371.6], y: 8, w: 50, h: 12, ax: 'x', c: [120, 200, 240] },
          { t: 'row', a: [220, 240], b: [380, 240], kind: 'palm', gap: 16, h: 7, r: 2.2 }, { t: 'row', a: [220, 360], b: [380, 360], kind: 'palm', gap: 16, h: 7, r: 2.2 }],
        paths: [[406, 300, 350, 300]], pw: 0, hub: [350, 300], pos: [296, 300], top: 36, spots: [[350, 300]], gates: [['E', 300, 406, 300]] } },
      { id: 'kushida', type: 'scene', rect: [280, 20, 420, 160], scene: { ground: 'walk',
        items: [{ t: 'torii', at: [350, 138], s: 1.4, c: [176, 172, 164] }, { t: 'hall', q: [336, 86, 364, 94], o: { h: 6.4, c: [150, 118, 88], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 7 } }, { t: 'hall', q: [326, 36, 374, 62], o: { h: 7, c: [150, 118, 88], rc: [86, 90, 96], base: [1, 0.5], bay: 5 } },
          { t: 'box', q: [390, 84, 400, 94], y1: 3, o: { c: [150, 116, 84], noMap: true } }, { t: 'frust', at: [395, 89], a: [4.4, 4.4], b: [1.2, 1.2], y0: 3, y1: 11, o: { c: [206, 60, 50] } }, { t: 'box', q: [392.6, 86.6, 397.4, 91.4], y0: 5, y1: 6, o: { c: [240, 200, 80], noMap: true }, keep: false }, { t: 'box', q: [393.6, 87.6, 396.4, 90.4], y0: 8, y1: 8.8, o: { c: [90, 160, 200], noMap: true }, keep: false },
          { t: 'tree', at: [306, 60], kind: 'ginkgo', h: 12, r: 5 }, { t: 'row', a: [340, 104], b: [340, 130], lantern: 1, gap: 9 }, { t: 'row', a: [360, 104], b: [360, 130], lantern: 1, gap: 9 }],
        paths: [[350, 146, 350, 100], [350, 100, 350, 74]], pw: 0, hub: [350, 100], pos: [350, 50], top: 12, spots: [[350, 74], [350, 100]], gates: [['S', 350, 350, 146]] } }
    ])
  });
  fukuoka.pois = jpPois(fukuoka, {
    inn: { n: '中洲・河邊的小旅館', short: '小旅館', near: [140, 90], desc: '窗外是河，晚上看得到一整排屋台的燈。' }, noodle: { n: '豬骨拉麵的店', near: [140, -190], desc: '湯很白很濃，麵吃完可以再加一球。' }, izakaya: { n: '牛腸鍋的店', near: [280, 20] },
    snack: { n: '河邊的屋台', near: [140, 160], street: [[140, -250], [140, 290]], desc: '拉麵、關東煮、烤雞串、一口煎餃，一攤只有七八個位子。' }, cafe_view: { n: '大濠公園咖啡', near: [-280, -120] }, dessert: { n: '天神・甘味處', near: [-140, 90] }, souvenir: { n: '川端・土產店', near: [280, -120] }, dept: { n: '天神・老牌百貨', near: [-140, 20] }
  }).concat([
    { id: 'yatai', n: '那珂川・屋台', short: '屋台', k: 'view', zone: 'naka_3', h: [0, 24], tags: ['view', 'local', 'walk'], desc: '河邊一整排掛著紅暖簾的小攤，燈映在河面上。' },
    { id: 'ohori', n: '大濠公園・城跡', short: '大濠公園', k: 'park', zone: 'ohori', h: [0, 24], tags: ['walk', 'quiet', 'view'], desc: '很大的池子，一條堤穿過中間，小島上有紅色的亭子；東邊是城的石垣和櫻花。' },
    { id: 'ftower', n: '海邊的高塔', k: 'deck', zone: 'momochi', h: [9.5, 22], c: 80, look: 'ohori', tags: ['view'], desc: '三角形的鏡面高塔，底下是人工的沙灘和伸進海裡的小白屋。' },
    { id: 'fdome', n: '巨蛋', k: 'landmark', zone: 'fdome', tags: ['view'], desc: '海邊一顆很大的銀色圓頂，旁邊是一棟很高的旅館。' },
    { id: 'canal', n: '運河邊的商場', k: 'landmark', zone: 'canal', h: [10, 21], tags: ['shop', 'view'], desc: '紅色、橘色、紫色的樓圍著一池水，整點有噴水表演。' },
    { id: 'kushida', n: '櫛田神社', k: 'landmark', zone: 'kushida', h: [4, 22], tags: ['history', 'local'], desc: '老街裡的神社，院子裡擺著一座很高的祭典花車。' },
    { id: 'kawabata', n: '川端商店街', k: 'street', lp: [280, -120], street: [[280, -250], [280, 10]], tags: ['walk', 'shop', 'local'], desc: '有拱廊的老商店街。' }
  ], jpMetro([['m_ohori', '大濠公園站', -280, -260], ['m_tenjin', '天神站', -140, 20], ['m_nakasu', '中洲川端站', 280, 20], ['m_hakata', '博多站', 560, 160]]));

  /* ── 福岡補細（12/07）：天滿宮（參道、太鼓橋、樓門、本殿、梅樹）、紅色港塔與渡輪碼頭、階梯花園大樓、五重塔的老寺、車站、河邊的霓虹招牌架；大濠公園、海邊、運河商場加細 ── */
  (function () {
    var oh = zoneOf(fukuoka, 'ohori').scene, mo = zoneOf(fukuoka, 'momochi').scene, cn = zoneOf(fukuoka, 'canal').scene, k, z, steps = [], stn = [];
    // 中洲：河東岸立在水邊的霓虹招牌架（面向屋台那一側）
    ['naka_2', 'naka_3'].forEach(function (id, zi) { var sc = zoneOf(fukuoka, id).scene, z0 = zi ? 20 : -260, NC = [[236, 84, 84], [250, 190, 80], [90, 200, 230], [240, 120, 190], [120, 220, 150]];
      for (k = 0; k < 8; k++) { var zz = z0 + 34 + k * 30; sc.items.push({ t: 'box', q: [113.4, zz - 6.6, 114, zz - 6], y1: 14, o: { c: [70, 72, 78], noMap: true }, keep: false }, { t: 'box', q: [113.4, zz + 6, 114, zz + 6.6], y1: 14, o: { c: [70, 72, 78], noMap: true }, keep: false }, { t: 'sign', scr: k % 3 === 0 ? 1 : 0, at: [113.2, zz], y: 6, w: 12, h: 8, ax: 'z', c: NC[(k + zi * 2) % 5] }); } });
    // 大濠公園：東岸的白色船屋、南邊的美術館、多幾盞燈
    oh.items.push({ t: 'box', q: [-408, -110, -398, -80], y1: 5, o: { st: 'res', c: [240, 240, 236], seed: 3, roof: 'gable', rc: [176, 70, 60], rise: 2.4 } }, { t: 'box', q: [-380, 96, -316, 140], y1: 10, o: { st: 'office', cl: 'office', c: [176, 120, 96], seed: 5 } }, { t: 'row', a: [-676, -160], b: [-404, -160], lamp: 1, gap: 44 }, { t: 'row', a: [-676, 60], b: [-404, 60], lamp: 1, gap: 44 }, { t: 'row', a: [-600, -172], b: [-480, -172], bench: 1, gap: 30 });
    // 海邊：博物館、遠處的兩座島
    mo.items.push({ t: 'box', q: [-962, -640, -880, -592], y1: 22, o: { st: 'curtain', cl: 'office', c: [176, 200, 220], seed: 7 } }, { t: 'lathe', at: [-560, -1560], prof: [[280, 0.2], [220, 26], [120, 54], [0.05, 66]], seg: 16, o: { c: [112, 150, 110], noMap: true }, keep: false }, { t: 'lathe', at: [520, -1760], prof: [[330, 0.2], [240, 30], [110, 50], [0.05, 58]], seg: 16, o: { c: [112, 150, 110], noMap: true }, keep: false });
    // 運河商場：池子中間的舞台、會閃的噴水
    cn.items.push({ t: 'disc', at: [296, 300], r: 10, y: 0.26, c: [226, 222, 214] }, { t: 'glow', at: [272, 292], y: 2, size: -3.4, c: [170, 220, 255], cl: 5 }, { t: 'glow', at: [320, 308], y: 2, size: -3.4, c: [255, 200, 240], cl: 5 }, { t: 'glow', at: [296, 284], y: 3, size: -3.4, c: [200, 255, 220], cl: 5 });
    for (k = 0; k < 7; k++) { steps.push({ t: 'box', q: [-262, -108, -166, -52 - k * 7], y0: k === 0 ? 0.15 : k * 6, y1: (k + 1) * 6, o: { st: 'curtain', cl: 'office', c: [200, 210, 214], cr: [112, 150, 104], seed: k + 2, noMap: k > 0 }, keep: k === 0 }); if (k < 6) for (var x = -252; x <= -176; x += 19) steps.push({ t: 'tree', at: [x + (k % 2) * 6, -55.5 - k * 7], y: (k + 1) * 6 - 0.15, h: 4.4, r: 1.9, kind: k % 3 === 1 ? 'sakura' : null }); }
    [[640, 60], [640, 100], [700, 60], [700, 100], [760, 60], [760, 100]].forEach(function (q, i) { stn.push({ t: 'tree', at: q, y: 49.85, h: 5, r: 2.2, kind: i % 2 ? 'sakura' : null }); });
    for (k = 0; k < 9; k++) for (z = 0; z < 2; z++) stn.push({ t: 'glow', at: [610 + k * 25, 122 + z * 14], y: 2.4, size: 3.6, c: [130, 180, 255], season: 'winter' });
    fukuoka.zones.push(
      { id: 'dazaifu', type: 'scene', rect: [700, 440, 1120, 860], scene: {
        items: [{ t: 'strip', pts: [[714, 760], [900, 760]], w: 8, c: [200, 194, 182] }, { t: 'houses', q: [716, 720, 888, 750], typ: 'machiya', d: 'machi', sides: { S: true } }, { t: 'houses', q: [716, 770, 888, 800], typ: 'machiya', d: 'machi', sides: { N: true } },
          { t: 'torii', at: [732, 760], ax: 'x', s: 1.5, c: [176, 172, 164] }, { t: 'torii', at: [880, 760], ax: 'x', s: 1.2, c: [176, 172, 164] }, { t: 'lake', e: [900, 660, 54, 30, 0], kinds: ['peach', 'pine', 'momiji'], gap: 0.24 }, { t: 'bridge', at: [900, 660], len: 66, w: 5, ax: 'z', arc: 3.8 },
          { t: 'hall', q: [884, 596, 916, 606], o: { h: 8, dbl: true, c: [206, 76, 58], rc: [110, 84, 64], open: true, noMap: true, bay: 7.4 } }, { t: 'hall', q: [874, 520, 926, 556], o: { h: 9, c: [206, 76, 58], rc: [110, 84, 64], base: [1.4, 0.7], bay: 5.2, porch: 's', pd: 3.4 } },
          { t: 'wall', q: [840, 602, 882, 602], h: 3, c: [206, 76, 58], cap: [110, 84, 64] }, { t: 'wall', q: [918, 602, 960, 602], h: 3, c: [206, 76, 58], cap: [110, 84, 64] }, { t: 'wall', q: [840, 510, 840, 602], h: 3, c: [206, 76, 58], cap: [110, 84, 64] }, { t: 'wall', q: [960, 510, 960, 602], h: 3, c: [206, 76, 58], cap: [110, 84, 64] },
          { t: 'tree', at: [936, 570], kind: 'peach', h: 6.4, r: 3.2 }, { t: 'tree', at: [864, 570], kind: 'peach', h: 6, r: 3 }, { t: 'tree', at: [806, 566], h: 16, r: 8.4 },
          { t: 'box', q: [876, 706, 879.4, 708], y1: 0.5, o: { c: [150, 146, 138], noMap: true }, keep: false }, { t: 'box', q: [876.3, 706.3, 879, 707.7], y0: 0.5, y1: 1.5, o: { c: [70, 64, 58], cr: [70, 64, 58], noMap: true }, keep: false }, { t: 'box', q: [878.8, 706.6, 879.8, 707.4], y0: 1.1, y1: 1.9, o: { c: [70, 64, 58], cr: [70, 64, 58], noMap: true }, keep: false },
          { t: 'row', a: [980, 540], b: [1090, 540], kind: 'peach', gap: 11 }, { t: 'row', a: [980, 566], b: [1090, 566], kind: 'peach', gap: 11 }, { t: 'row', a: [980, 592], b: [1090, 592], kind: 'peach', gap: 11 }, { t: 'row', a: [892, 714], b: [892, 746], lantern: 1, gap: 10 }, { t: 'row', a: [908, 714], b: [908, 746], lantern: 1, gap: 10 }, { t: 'lmglow', at: [900, 538], r: 22, y: 3, n: 10, size: 3, c: [255, 220, 170] }],
        paths: [[714, 760, 820, 760], [820, 760, 900, 760], [900, 760, 900, 700], [900, 700, 900, 620], [900, 620, 900, 612], [900, 612, 900, 590], [900, 590, 900, 568]], pw: 0, hub: [900, 760], pos: [900, 538], top: 16, spots: [[900, 568], [900, 700], [820, 760], [900, 612]], gates: [['W', 760, 714, 760]], trees: { n: 220, kinds: ['peach', null, 'cedar', 'peach', 'momiji'] } } },
      { id: 'bayside', type: 'scene', rect: [140, -820, 420, -540], scene: { ground: 'walk',
        items: [{ t: 'lattice', at: [300, -680], h: 100, w: 22, c: [206, 60, 50], levels: 7, frac: 0.84, tk: 0.9, decks: [[0.72, 6, 3]], gc: [255, 170, 90] }, { t: 'box', q: [176, -772, 262, -722], y1: 14, o: { st: 'curtain', cl: 'shop', c: [170, 200, 220], seed: 3 } }, { t: 'box', q: [320, -640, 400, -600], y1: 10, o: { st: 'shop', cl: 'shop', c: [236, 230, 216], seed: 5 } },
          { t: 'box', q: [300, -870, 312, -812], y0: 0, y1: 1.4, o: { c: [186, 186, 182], noMap: true }, keep: false }, { t: 'row', a: [160, -802], b: [404, -802], lamp: 1, gap: 34 }, { t: 'row', a: [160, -790], b: [280, -790], kind: 'palm', gap: 18, h: 8, r: 2.4 }, { t: 'row', a: [320, -790], b: [404, -790], kind: 'palm', gap: 18, h: 8, r: 2.4 }, { t: 'sail', at: [200, -880], ax: 'x' }]
          .concat(jpShip(322, -856, 404, -830, [240, 240, 236], [70, 110, 180])),
        paths: [[220, -554, 220, -704], [220, -704, 270, -704], [270, -704, 270, -796]], pw: 0, hub: [220, -704], pos: [300, -680], top: 100, spots: [[270, -796], [270, -704], [220, -704]], gates: [['S', 220, 220, -704]] } },
      { id: 'across', type: 'scene', rect: [-280, -120, -140, 20], scene: {
        items: steps.concat([{ t: 'row', a: [-260, -36], b: [-168, -36], kind: 'sakura', gap: 14 }, { t: 'row', a: [-256, -12], b: [-172, -12], bench: 1, gap: 20 }, { t: 'disc', at: [-190, -24], r: 7, c: 'water' }]),
        paths: [[-214, -2, -214, -30]], pw: 3, hub: [-214, -30], pos: [-214, -80], top: 42, spots: [[-214, -30]], gates: [['S', -214, -214, -30]] } },
      { id: 'tochoji', type: 'scene', rect: [420, -260, 560, -120], scene: {
        items: [{ t: 'pagoda', at: [502, -200], r: 3.6, n: 5, o: { seg: 4, c: [206, 76, 58], rc: [86, 90, 96], fh: 5, taper: 0.07, eave: 2.1 } }, { t: 'hall', q: [438, -234, 480, -204], o: { h: 8, c: [236, 230, 216], rc: [86, 90, 96], base: [1, 0.5], bay: 5 } }, { t: 'pav', at: [522, -158], r: 3.4, n: 6, rc: [86, 90, 96] },
          { t: 'hall', q: [460, -140, 484, -132], o: { h: 5.4, gab: true, c: [124, 100, 80], rc: [86, 90, 96], open: true, noMap: true, noPlq: true, bay: 6 } }, { t: 'row', a: [464, -150], b: [464, -186], lantern: 1, gap: 12 }, { t: 'row', a: [480, -150], b: [480, -186], lantern: 1, gap: 12 }],
        paths: [[472, -128, 472, -146], [472, -146, 472, -192], [472, -192, 488, -192]], pw: 2.6, hub: [472, -146], pos: [502, -200], top: 30, spots: [[472, -192], [488, -192]], gates: [['S', 472, 472, -128]], trees: { n: 30, kinds: ['pine', 'sakura', null] } } },
      { id: 'hakataeki', type: 'scene', rect: [560, 20, 840, 160], scene: { ground: 'plaza',
        items: stn.concat([{ t: 'box', q: [600, 46, 820, 112], y1: 50, o: { st: 'curtain', cl: 'shop', c: [200, 206, 214], seed: 3 } }, { t: 'glow', at: [710, 112.6], y: 36, size: 6, c: [255, 240, 200] }, { t: 'box', q: [596, 108, 824, 116], y0: 10, y1: 11, o: { c: [226, 228, 232], noMap: true }, keep: false }, { t: 'sign', scr: 1, at: [640, 112.4], y: 16, w: 40, h: 16, ax: 'x', c: [120, 200, 240] }, { t: 'row', a: [600, 146], b: [820, 146], kind: 'ginkgo', gap: 20 }]),
        paths: [[700, 150, 700, 126]], pw: 0, hub: [700, 126], pos: [710, 80], top: 56, spots: [[700, 126]], gates: [['S', 700, 700, 126]] } });
    fukuoka.pois.push(
      { id: 'dazaifu', n: '天滿宮', k: 'landmark', zone: 'dazaifu', h: [6, 19], look: 'ftower', tags: ['history', 'walk', 'local'], desc: '兩排賣烤梅枝餅的老店夾著參道，走到底左轉，過一座拱得很高的紅橋（池裡有小島和紅色小社），樓門後面是鋪碎石的院子、本殿和一棵梅樹；東邊的梅林裡擺著紅傘茶席，夏天菖蒲池開花。' },
      { id: 'bayside', n: '紅色的港塔', k: 'deck', zone: 'bayside', h: [10, 20], look: 'ftower', tags: ['view', 'walk'], desc: '渡輪碼頭旁邊一座紅色的鐵塔，免費上去，看得到海上的島；塔下有草地、一座圓柱形的大水槽和幾間小攤。' },
      { id: 'across', n: '階梯花園大樓', k: 'landmark', zone: 'across', h: [9, 18], tags: ['view', 'walk', 'quiet'], desc: '面對公園的那一面做成一階一階的平台，每一階都種滿了樹，像一座小山。' },
      { id: 'tochoji', n: '五重塔的老寺', k: 'landmark', zone: 'tochoji', h: [9, 16.5], tags: ['history', 'quiet'], desc: '老街裡一座朱紅的五重塔，旁邊的殿裡坐著很大的木佛；白牆圍著院子，有香爐、鐘樓和一排繫紅圍兜的小地藏。' },
      { id: 'hakataeki', n: '車站', k: 'landmark', zone: 'hakataeki', tags: ['view', 'shop'], desc: '很大的玻璃車站，樓頂種著樹；冬天站前廣場鋪滿藍色的燈。' });
    fukuoka.plan.views = ['yatai', 'ohori', 'dazaifu', 'ftower', 'kushida'];
    fukuoka.admin[0] = ['博多區', '中洲、屋台、運河邊的商場、櫛田神社、老寺、車站、港塔', 240, ['河邊的屋台', '運河邊的商場', '櫛田神社', '五重塔的老寺', '川端商店街', '車站', '紅色的港塔']];
    fukuoka.admin[1] = ['中央區', '天神、階梯花園大樓、大濠公園、城跡', 170, ['大濠公園', '階梯花園大樓']];
    fukuoka.admin[3] = ['太宰府', '天滿宮', 90, ['天滿宮']];
  })();

  /* ── 福岡再細一輪（12/07）：天滿宮的院子、池中小島、梅林裡的茶席、菖蒲池；港塔下的草地、圓柱水槽、小攤、繫船柱；車站牆上的大鐘和屋頂上的小神社；老寺的白牆、鐘樓、香爐 ── */
  (function () {
    var dz = zoneOf(fukuoka, 'dazaifu').scene, bs = zoneOf(fukuoka, 'bayside').scene, hs = zoneOf(fukuoka, 'hakataeki').scene, tc = zoneOf(fukuoka, 'tochoji').scene, k, a, RED = [206, 76, 58], WW = [236, 230, 216], CAP = [86, 90, 96];
    function bush(x, z, c, sc, season) { sc = sc || 1; var o = { t: 'lathe', at: [x, z], prof: [[0.7 * sc, 0.2], [1.0 * sc, 0.8 * sc], [0.5 * sc, 1.3 * sc], [0.05, 1.4 * sc]], seg: 6, o: { c: c }, keep: false }; if (season) o.season = season; return o; }
    function parasol(x, z, c, y) { y = y || 0; return [{ t: 'lathe', at: [x, z], prof: [[1.7, y + 2.1], [0.05, y + 2.7]], seg: 8, o: { c: c }, keep: false }, { t: 'box', q: [x - 0.1, z - 0.1, x + 0.1, z + 0.1], y0: y + 0.15, y1: y + 2.2, o: { c: [120, 96, 72], noMap: true }, keep: false }]; }
    // 天滿宮：樓門裡鋪碎石的院子、手水舍、繪馬架、石燈籠；池中兩座小島（一座有紅色小社）；梅林裡的紅傘茶席；東邊夏天開花的菖蒲池；兩棵大樟樹
    dz.items.unshift({ t: 'box', q: [842, 512, 958, 600], y0: 0.15, y1: 0.24, o: { c: [222, 216, 202], cr: [222, 216, 202], noMap: true }, keep: false });
    dz.items.push({ t: 'pav', at: [866, 584], r: 2.6, n: 4, rc: [110, 84, 64] }, { t: 'lathe', at: [866, 584], prof: [[1.0, 0.25], [1.0, 0.9], [0.8, 0.9], [0.8, 0.4]], seg: 8, o: { c: [150, 146, 138], st: 'stone' }, keep: false },
      { t: 'box', q: [930, 584.7, 942, 585.3], y0: 0.9, y1: 2.3, o: { c: [176, 150, 110], noMap: true }, keep: false }, { t: 'box', q: [929.6, 584.4, 942.4, 585.6], y0: 2.3, y1: 2.6, o: { c: [110, 84, 64], cr: [110, 84, 64], noMap: true }, keep: false }, { t: 'box', q: [930.2, 584.8, 930.6, 585.2], y1: 0.9, o: { c: [110, 84, 64], noMap: true }, keep: false }, { t: 'box', q: [941.4, 584.8, 941.8, 585.2], y1: 0.9, o: { c: [110, 84, 64], noMap: true }, keep: false },
      { t: 'row', a: [890, 564], b: [890, 592], lantern: 1, gap: 14 }, { t: 'row', a: [910, 564], b: [910, 592], lantern: 1, gap: 14 }, { t: 'keep', q: [840, 508, 960, 604] },
      { t: 'isle', at: [872, 664], r: 6, pav: 4, pr: 2.6, trees: 0, rc: RED }, { t: 'isle', at: [930, 654], r: 5, trees: 1, kind: 'pine' }, { t: 'tree', at: [846, 628], h: 14, r: 7 }, { t: 'tree', at: [962, 632], h: 15, r: 7.6 },
      { t: 'disc', at: [1024, 668], r: 22, rz: 12, c: 'water' }, { t: 'bridge', at: [1024, 668], len: 26, w: 2, ax: 'z', arc: 0.5 }, { t: 'keep', q: [996, 650, 1052, 686] },
      { t: 'box', q: [1000, 552, 1006, 554.4], y0: 0.15, y1: 0.6, o: { c: [196, 60, 50], cr: [196, 60, 50], noMap: true }, keep: false }, { t: 'box', q: [1040, 578, 1046, 580.4], y0: 0.15, y1: 0.6, o: { c: [196, 60, 50], cr: [196, 60, 50], noMap: true }, keep: false }, { t: 'box', q: [1066, 552, 1072, 554.4], y0: 0.15, y1: 0.6, o: { c: [196, 60, 50], cr: [196, 60, 50], noMap: true }, keep: false });
    [[1003, 550], [1043, 576], [1069, 550]].forEach(function (q) { Array.prototype.push.apply(dz.items, parasol(q[0], q[1], [206, 50, 44])); });
    for (k = 0; k < 30; k++) { a = k * 2.399; var rr = 0.3 + 0.66 * ((k * 7) % 10) / 10, ix = 1024 + Math.cos(a) * 22 * rr, iz = 668 + Math.sin(a) * 12 * rr; if (Math.abs(ix - 1024) < 2.4) continue;
      dz.items.push({ t: 'lathe', at: [ix, iz], prof: [[0.5, 0.2], [0.8, 0.9], [0.3, 1.4], [0.05, 1.5]], seg: 6, season: 'summer', o: { c: [[150, 110, 200], [120, 110, 210], [236, 230, 240]][k % 3] }, keep: false }, { t: 'lathe', at: [ix, iz], prof: [[0.4, 0.2], [0.5, 0.8], [0.05, 1.2]], seg: 6, season: 'spring autumn', o: { c: [112, 150, 104] }, keep: false }); }
    // 港塔：塔下的草地和樹、圓柱形的大水槽、彩色屋頂的小攤、碼頭邊的繫船柱和小船、長椅
    bs.items.push({ t: 'box', q: [160, -694, 206, -584], y0: 0.15, y1: 0.26, o: { c: [150, 172, 138], cr: [150, 172, 138], noMap: true }, keep: false }, { t: 'box', q: [234, -664, 282, -596], y0: 0.15, y1: 0.26, o: { c: [150, 172, 138], cr: [150, 172, 138], noMap: true }, keep: false },
      { t: 'tree', at: [172, -676], kind: 'palm', h: 9, r: 2.6 }, { t: 'tree', at: [192, -640], h: 8, r: 3.2 }, { t: 'tree', at: [174, -604], kind: 'sakura', h: 7, r: 3 }, { t: 'tree', at: [248, -650], kind: 'palm', h: 9, r: 2.6 }, { t: 'tree', at: [268, -612], h: 8, r: 3.2 },
      { t: 'lathe', at: [352, -702], prof: [[5, 0.15], [5, 8.4]], seg: 16, o: { c: [150, 200, 230], st: 'curtain', cl: 'shop' } }, { t: 'lathe', at: [352, -702], prof: [[5.6, 8.4], [5.6, 9.4], [0.05, 10.6]], seg: 16, o: { c: [236, 238, 240] }, keep: false }, { t: 'lathe', at: [352, -702], prof: [[5.5, 0.15], [5.5, 1.1], [5.0, 1.1]], seg: 16, o: { c: [236, 238, 240] }, keep: false }, { t: 'lmglow', at: [352, -702], r: 5.6, y: 4, n: 6, size: 3.4, c: [150, 210, 255] },
      { t: 'row', a: [226, -610], b: [226, -690], bench: 1, bx: 1, gap: 20 }, { t: 'row', a: [330, -660], b: [396, -660], lamp: 1, gap: 22 }, { t: 'boat', at: [244, -846], ax: 'x', c: [236, 236, 232] }, { t: 'boat', at: [176, -840], ax: 'x', c: [86, 110, 140] });
    for (k = 0; k < 16; k++) bs.items.push({ t: 'lathe', at: [164 + k * 16, -809], prof: [[0.3, 0.15], [0.3, 0.6], [0.45, 0.7], [0.05, 0.8]], seg: 8, o: { c: [60, 62, 68] }, keep: false });
    for (k = 0; k < 4; k++) bs.items.push({ t: 'box', q: [322 + k * 16, -770, 331 + k * 16, -764], y1: 2.8, o: { c: [240, 236, 226], cr: [[226, 96, 96], [90, 160, 200], [240, 200, 96], [120, 190, 170]][k], seed: k, noMap: true }, keep: false }, { t: 'box', q: [321 + k * 16, -764, 332 + k * 16, -761.6], y0: 2.3, y1: 2.5, o: { c: [[226, 96, 96], [90, 160, 200], [240, 200, 96], [120, 190, 170]][k], cr: [[226, 96, 96], [90, 160, 200], [240, 200, 96], [120, 190, 170]][k], noMap: true }, keep: false }, { t: 'glow', at: [326.5 + k * 16, -761], y: 2, size: 2.6, c: [255, 214, 150] });
    [[336, -748], [352, -748], [368, -748]].forEach(function (q, i) { Array.prototype.push.apply(bs.items, parasol(q[0], q[1], [[240, 236, 226], [226, 96, 96], [90, 160, 200]][i])); });
    // 車站：正面牆上的大鐘、屋頂花園（草地、木棧道、紅色小鳥居和小社、涼棚、欄杆）、站前的候車亭和花箱
    for (k = 0; k < 12; k++) { a = k * Math.PI / 6; hs.items.push({ t: 'beam', a: [710 + Math.cos(a) * 4.4, 36 + Math.sin(a) * 4.4, 112.5], b: [710 + Math.cos(a + Math.PI / 6) * 4.4, 36 + Math.sin(a + Math.PI / 6) * 4.4, 112.5], w: 0.4, c: [60, 62, 68] }); }
    hs.items.push({ t: 'box', q: [705.4, 112.1, 714.6, 112.4], y0: 31.4, y1: 40.6, o: { c: [246, 246, 242], noMap: true }, keep: false }, { t: 'beam', a: [710, 36, 112.6], b: [710, 39.2, 112.6], w: 0.26, c: [60, 62, 68] }, { t: 'beam', a: [710, 36, 112.6], b: [712.4, 34.6, 112.6], w: 0.26, c: [60, 62, 68] },
      { t: 'box', q: [640, 56, 780, 100], y0: 50, y1: 50.3, o: { c: [150, 172, 138], cr: [150, 172, 138], noMap: true }, keep: false }, { t: 'box', q: [700, 56, 704, 100], y0: 50.3, y1: 50.4, o: { c: [196, 170, 130], cr: [196, 170, 130], noMap: true }, keep: false },
      { t: 'box', q: [745, 70, 750, 75], y0: 50.3, y1: 52.6, o: { c: [150, 118, 88], seed: 3, roof: 'gable', rc: [110, 84, 64], rise: 1.4, noMap: true }, keep: false }, { t: 'beam', a: [744, 50.3, 82], b: [744, 53.6, 82], w: 0.3, c: RED }, { t: 'beam', a: [751, 50.3, 82], b: [751, 53.6, 82], w: 0.3, c: RED }, { t: 'beam', a: [743, 53.5, 82], b: [752, 53.5, 82], w: 0.34, c: RED }, { t: 'beam', a: [743.6, 52.6, 82], b: [751.4, 52.6, 82], w: 0.22, c: RED },
      { t: 'box', q: [660, 62, 676, 72], y0: 53, y1: 53.3, o: { c: [236, 238, 240], cr: [236, 238, 240], noMap: true }, keep: false }, { t: 'glow', at: [747.5, 80], y: 52, size: 2.4, c: [255, 200, 130] },
      { t: 'beam', a: [600, 51, 112], b: [820, 51, 112], w: 0.2, c: [226, 228, 232] }, { t: 'beam', a: [600, 51, 46], b: [820, 51, 46], w: 0.2, c: [226, 228, 232] }, { t: 'beam', a: [600, 51, 46], b: [600, 51, 112], w: 0.2, c: [226, 228, 232] }, { t: 'beam', a: [820, 51, 46], b: [820, 51, 112], w: 0.2, c: [226, 228, 232] },
      { t: 'box', q: [590, 132, 660, 135.4], y0: 3.0, y1: 3.3, o: { c: [214, 222, 230], cr: [214, 222, 230], noMap: true }, keep: false }, { t: 'box', q: [740, 132, 810, 135.4], y0: 3.0, y1: 3.3, o: { c: [214, 222, 230], cr: [214, 222, 230], noMap: true }, keep: false }, { t: 'row', a: [612, 124], b: [676, 124], planter: 1, gap: 16 }, { t: 'row', a: [724, 124], b: [788, 124], planter: 1, gap: 16 });
    [[661, 63], [675, 63], [661, 71], [675, 71]].forEach(function (q) { hs.items.push({ t: 'box', q: [q[0] - 0.2, q[1] - 0.2, q[0] + 0.2, q[1] + 0.2], y0: 50.3, y1: 53, o: { c: [200, 204, 208], noMap: true }, keep: false }); });
    [594, 624, 656, 744, 776, 806].forEach(function (x) { hs.items.push({ t: 'box', q: [x - 0.2, 133.5, x + 0.2, 133.9], y1: 3.0, o: { c: [200, 204, 208], noMap: true }, keep: false }); });
    // 老寺：山門兩側的白牆、鋪石的參道、香爐、鐘樓、一排小地藏、松樹
    tc.items.push({ t: 'wall', q: [430, -136, 458, -136], h: 2.4, c: WW, cap: CAP, noMap: true }, { t: 'wall', q: [486, -136, 550, -136], h: 2.4, c: WW, cap: CAP, noMap: true }, { t: 'wall', q: [430, -250, 430, -136], h: 2.4, c: WW, cap: CAP, noMap: true },
      { t: 'lathe', at: [466, -198], prof: [[1.0, 0.3], [0.6, 0.9], [1.3, 1.2], [1.2, 1.8], [0.9, 1.9], [0.05, 1.9]], seg: 10, o: { c: [96, 120, 110] }, keep: false }, { t: 'glow', at: [466, -198], y: 2.2, size: 2.2, c: [255, 190, 120] },
      { t: 'pav', at: [532, -228], r: 3, n: 4, rc: CAP }, { t: 'lathe', at: [532, -228], prof: [[0.9, 1.4], [1.0, 2.2], [0.7, 2.9], [0.2, 3.1]], seg: 10, o: { c: [96, 120, 110] }, keep: false },
      { t: 'tree', at: [448, -160], kind: 'pine', h: 8, r: 3.4 }, { t: 'tree', at: [540, -190], kind: 'pine', h: 9, r: 3.6 }, { t: 'tree', at: [506, -150], kind: 'sakura', h: 7, r: 3 }, { t: 'keep', q: [432, -252, 552, -134] });
    for (k = 0; k < 6; k++) tc.items.push({ t: 'lathe', at: [492 + k * 1.5, -146], prof: [[0.42, 0.15], [0.46, 0.7], [0.3, 0.9], [0.42, 1.25], [0.05, 1.5]], seg: 8, o: { c: [186, 186, 180] }, keep: false }, { t: 'box', q: [491.6 + k * 1.5, -146.5, 492.4 + k * 1.5, -146.1], y0: 0.8, y1: 1.0, o: { c: [206, 60, 50], noMap: true }, keep: false });
  })();

  /* ───────── 仙台：四排櫸樹的大道（冬天掛燈）、山上的城跡、杉林裡的靈廟、車站前的空中步道、拱廊商店街 ───────── */
  var senZ = [], SAB = [-920, 90, 170, 180, 40], SABY = 0.15 + hillY(SAB, -920, 90) + 0.25;
  [-700, -420, -140].forEach(function (x0, i) { var x1 = x0 + 280, xm = x0 + 140, x, it = [{ t: 'row', a: [x0 + 24, -330], b: [x1 - 24, -330], bench: 1, gap: 28 }];
    [-381, -353, -307, -279].forEach(function (z) { it.push({ t: 'row', a: [x0 + 20, z], b: [x1 - 20, z], gap: 14, h: 13, r: 5.4 }); for (x = x0 + 20; x <= x1 - 20; x += 14) it.push({ t: 'glow', at: [x, z + 1.2], y: 4.6, size: 6, c: [255, 200, 120], season: 'winter' }, { t: 'glow', at: [x + 3.6, z - 2.4], y: 6.2, size: 4, c: [255, 214, 150], season: 'winter' }, { t: 'glow', at: [x - 3.4, z + 2.8], y: 6.6, size: 4, c: [255, 214, 150], season: 'winter' }); });
    senZ.push({ id: 'jozenji_' + i, type: 'scene', rect: [x0, -400, x1, -260], scene: { ground: 'walk', items: it, paths: [[x0 + 14, -330, xm, -330], [xm, -330, x1 - 14, -330]], pw: 0, hub: [xm, -330], pos: [xm, -330], top: 14, spots: [[xm, -330], [x0 + 14, -330]], gates: [['W', -330, x0 + 14, -330], ['E', -330, x1 - 14, -330]] } }); });
  var sendai = jpCity({
    id: 'sendai', name: '仙台', en: 'SENDAI', lat: 38.27, lng: 140.87, seed: 20261230, meet: '黃昏在櫸樹大道的長椅會合', flora: [null, null, 'ginkgo', null], outerHills: [[-1950, 100, 560, 1400, 180, 560]],
    xs: jpGrid(-1120, 1120, { '280': ['ave', '東二番丁通'] }), zs: jpGrid(-960, 960, { '160': ['ave', '青葉通'] }),
    climate: { temp: { winter: [-2, 6], spring: [6, 17], summer: [21, 29], autumn: [10, 19] }, wx: WX_SEA },
    neon: [{ axis: 'x', at: -140, from: -260, to: 300 }, { axis: 'z', at: 20, from: -140, to: 280 }, { axis: 'z', at: -540, from: -420, to: 140, big: 1 }], arcades: [{ a: [-130, 20], b: [270, 20], w: 9.6, fest: 'summer' }, { a: [-140, -250], b: [-140, 290], w: 9.6, fest: 'summer' }],
    gates: [{ t: 'torii', at: [-140, -252], ax: 'z', w: 9.6, h: 7, c: [236, 236, 232] }, { t: 'torii', at: [-140, 292], ax: 'z', w: 9.6, h: 7, c: [236, 236, 232] }, { t: 'torii', at: [272, 20], ax: 'x', w: 9.6, h: 7, c: [236, 236, 232] }],
    over: [{ axis: 'z', at: 20, from: -140, to: 280, cls: 'ped', name: '中央通拱廊' }, { axis: 'x', at: -140, from: -260, to: 300, cls: 'ped', name: '一番町' }], leafy: [{ axis: 'z', at: 160, from: -700, to: 560 }],
    commercial: [{ axis: 'z', at: 20, from: -140, to: 280 }, { axis: 'x', at: -140, from: -260, to: 300 }, { axis: 'z', at: 160, from: -420, to: 560 }, { axis: 'z', at: -540, from: -420, to: 140 }, { axis: 'x', at: 280, from: -260, to: 440 }, { axis: 'x', at: 0, from: -260, to: 300 }],
    admin: [['青葉區', '櫸樹大道、一番町、城跡', 220, ['櫸樹大道', '城跡', '一番町', '中央通拱廊']], ['宮城野區', '車站東口', 60, ['車站']], ['若林區', '', 40, []], ['太白區', '杉林裡的靈廟', 70, ['杉林裡的靈廟']], ['泉區', '', 30, []]],
    note: '這一版是壓縮還原：車站在東邊，拱廊商店街一路往西接到一番町，北邊是四排櫸樹的大道，西邊的山上是城跡，南邊的杉林裡是靈廟。城跡上的騎馬像沒有做；河、松島、藏王都沒有建。價錢是虛擬貨幣，不是日圓。',
    rects: [[-420, -260, 560, 300, 'center'], [-420, -680, 140, -400, 'sakariba']],
    plan: { views: ['jozenji', 'aobajo', 'zuihoden', 'sendaieki', 'ichibancho'], rainViews: ['cafe_kissa', 'tea'], firstView: 'jozenji', night: ['jozenji', 'ichibancho', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'aobajo' },
    home: { look: [0, 0, 0], pos: [-600, 1700, 2400], fov: 30 }, metro: [{ id: 'N', name: '南北線', color: '#7FB894', stops: ['m_kotodai', 'm_hirose', 'm_sendai', 'm_itsutsu'] }, { id: 'T', name: '東西線', color: '#6F9FD0', stops: ['m_aobayama', 'm_omachi', 'm_sendai'] }],
    zones: senZ.concat([
      { id: 'aobajo', type: 'scene', rect: [-1120, -120, -700, 300], scene: {
        items: [{ t: 'hill', e: SAB, top: 30, trees: 560, kinds: ['cedar', null, 'sakura', 'momiji'], up: [[-760, 90], [-800, 96], [-850, 88], [-896, 92]], upw: 3, stairs: 1 }, { t: 'lathe', at: [-920, 90], prof: [[35, SABY - 13], [30.4, SABY - 0.2]], seg: 20, o: { c: [150, 146, 138], st: 'stone' }, keep: false },
          { t: 'hall', q: [-940, 74, -916, 92], y: SABY, o: { h: 6.4, c: [150, 118, 88], rc: [86, 90, 96], bay: 5, noPlq: true } }, { t: 'lathe', at: [-906, 108], prof: [[0.6, SABY], [0.3, SABY + 1.2], [0.8, SABY + 1.6], [0.8, SABY + 2.4], [0.05, SABY + 3]], seg: 8, o: { c: [150, 146, 138] }, keep: false }],
        paths: [[-712, 90, -760, 90]], pw: 0, hub: [-760, 90], pos: [-920, 90], top: SABY + 12, spots: [[-896, 92], [-760, 90]], gates: [['E', 90, -712, 90]] } },
      { id: 'zuihoden', type: 'scene', rect: [-420, 440, -140, 720], scene: {
        items: [{ t: 'hall', q: [-292, 566, -268, 574], o: { h: 6.4, c: [52, 48, 46], rc: [84, 88, 96], open: true, noMap: true, noPlq: true, bay: 7 } }, { t: 'hall', q: [-302, 630, -258, 658], o: { h: 7.4, dbl: true, c: [52, 48, 46], rc: [84, 88, 96], base: [1.2, 0.6], bay: 4.4 } },
          { t: 'box', q: [-302.2, 629.8, -257.8, 630.1], y0: 4.6, y1: 5.2, o: { c: [222, 180, 80], noMap: true }, keep: false }, { t: 'box', q: [-302.2, 629.8, -257.8, 630.1], y0: 2.6, y1: 2.9, o: { c: [206, 76, 58], noMap: true }, keep: false },
          { t: 'row', a: [-288, 470], b: [-288, 550], lantern: 1, gap: 12 }, { t: 'row', a: [-272, 470], b: [-272, 550], lantern: 1, gap: 12 }, { t: 'wall', q: [-330, 608, -292, 608], h: 2.4, c: [52, 48, 46], cap: [84, 88, 96] }, { t: 'wall', q: [-268, 608, -230, 608], h: 2.4, c: [52, 48, 46], cap: [84, 88, 96] }],
        paths: [[-280, 454, -280, 560], [-280, 560, -280, 600], [-280, 600, -280, 620]], pw: 3, hub: [-280, 560], pos: [-280, 644], top: 12, spots: [[-280, 620], [-280, 560]], gates: [['N', -280, -280, 454]], trees: { n: 640, kinds: ['cedar', 'cedar', null], hmin: 9, hmax: 15 } } },
      { id: 'sendaieki', type: 'scene', rect: [280, -120, 560, 160], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [472, -84, 542, 124], y1: 26, o: { st: 'office', cl: 'shop', c: [226, 222, 214], seed: 3 } }, { t: 'box', q: [306, -60, 472, 100], y0: 6, y1: 6.6, o: { c: [206, 206, 200], cr: [196, 190, 180], noMap: true }, keep: false }, { t: 'box', q: [472, 124, 542, 146], y1: 90, o: { st: 'curtain', cl: 'office', c: [176, 190, 206], seed: 5 } }]
          .concat([[320, -46], [320, 86], [390, -46], [390, 86], [456, -46], [456, 86], [320, 20], [456, 20]].map(function (q) { return { t: 'box', q: [q[0] - 0.7, q[1] - 0.7, q[0] + 0.7, q[1] + 0.7], y1: 6, o: { c: [186, 186, 182], noMap: true }, keep: false }; })),
        paths: [[294, 20, 380, 20], [380, 20, 440, 20]], pw: 0, hub: [380, 20], pos: [507, 20], top: 30, spots: [[440, 20], [380, 20]], gates: [['W', 20, 294, 20]] } }
    ])
  });
  sendai.pois = jpPois(sendai, {
    inn: { n: '一番町・小旅館', short: '小旅館', near: [-140, 230] }, teishoku: { n: '牛舌定食的店', near: [140, 20], desc: '厚切的炭烤牛舌，配麥飯、山藥泥和牛尾湯。' }, izakaya: { n: '國分町・炭烤牛舌', near: [-280, -540] }, noodle: { n: '中華涼麵的店', near: [0, 90] },
    dessert: { n: '毛豆泥麻糬舖', near: [280, 20], desc: '淺綠色的毛豆泥裹著麻糬。' }, snack: { n: '拱廊裡的小吃', near: [70, 20], street: [[-130, 20], [270, 20]], desc: '現烤魚板、毛豆泥奶昔、可樂餅。' }, souvenir: { n: '車站前・土產店', near: [280, 90] }, dept: { n: '一番町・老牌百貨', near: [-140, 90] }
  }).concat([
    { id: 'jozenji', n: '櫸樹大道', k: 'park', zone: 'jozenji_1', h: [0, 24], tags: ['walk', 'quiet', 'view'], desc: '四排很高的櫸樹蓋成一條綠色的隧道；冬天樹上掛滿了燈。' },
    { id: 'aobajo', n: '山上的城跡', k: 'view', zone: 'aobajo', h: [0, 24], look: 'jozenji', tags: ['view', 'history', 'walk'], desc: '石階一路爬上去，石垣上面的平台看得到整座城市。' },
    { id: 'zuihoden', n: '杉林裡的靈廟', k: 'landmark', zone: 'zuihoden', h: [9, 16.5], c: 50, tags: ['history', 'quiet'], desc: '很高的杉樹夾著石階，盡頭是一座黑漆貼金的殿。' },
    { id: 'sendaieki', n: '車站・空中步道', short: '車站', k: 'landmark', zone: 'sendaieki', tags: ['view', 'shop'], desc: '車站前面一大片架在半空中的步道。' },
    { id: 'ichibancho', n: '一番町', k: 'street', lp: [-140, 20], street: [[-140, -250], [-140, 290]], tags: ['walk', 'shop'], desc: '很寬的拱廊商店街。' },
    { id: 'chuodori', n: '中央通拱廊', k: 'street', lp: [70, 20], street: [[-130, 20], [270, 20]], tags: ['walk', 'shop', 'local'], desc: '從車站一路通到一番町的拱廊。' }
  ], jpMetro([['m_kotodai', '勾當台公園站', 0, -400], ['m_hirose', '廣瀨通站', 0, -120], ['m_sendai', '仙台站', 280, 160], ['m_itsutsu', '五橋站', 280, 440], ['m_aobayama', '青葉山站', -700, 160], ['m_omachi', '大町西公園站', -420, 160]]));

  /* ── 仙台補細（12/07）：遠處的白色大觀音、黑漆貼金的八幡宮（石階上去）、廣瀨川、榴岡公園的櫻花、市民廣場；拱廊夏天掛七夕的彩球和紙穗；城跡、靈廟、車站加細 ── */
  (function () {
    var OSH = [-700, -560, 90, 80, 14], OY2 = 0.15 + hillY(OSH, -700, -560) + 0.25, ab = zoneOf(sendai, 'aobajo').scene, zh = zoneOf(sendai, 'zuihoden').scene, ek = zoneOf(sendai, 'sendaieki').scene, k, z, x, kt = [], ts = [];
    // 城跡：山腳的白色角樓、石階旁的石垣
    ab.items.push({ t: 'tenshu', at: [-744, 150], s: 9, n: 2, base: 5 }, { t: 'box', q: [-800, 104, -770, 108], y1: 5, o: { c: [150, 146, 138], st: 'stone', noMap: true }, keep: false }, { t: 'lmglow', at: [-920, 90], r: 28, y: SABY + 2.4, n: 10, size: 3.4, c: [255, 226, 180] });
    // 靈廟：左右再各一座殿、更多石燈籠
    zh.items.push({ t: 'hall', q: [-364, 640, -332, 662], o: { h: 6, c: [52, 48, 46], rc: [84, 88, 96], base: [1, 0.5], bay: 4.4, noPlq: true } }, { t: 'hall', q: [-228, 640, -196, 662], o: { h: 6, c: [52, 48, 46], rc: [84, 88, 96], base: [1, 0.5], bay: 4.4, noPlq: true } },
      { t: 'box', q: [-364.2, 639.8, -331.8, 640.1], y0: 4, y1: 4.5, o: { c: [222, 180, 80], noMap: true }, keep: false }, { t: 'box', q: [-228.2, 639.8, -195.8, 640.1], y0: 4, y1: 4.5, o: { c: [222, 180, 80], noMap: true }, keep: false }, { t: 'row', a: [-288, 580], b: [-288, 620], lantern: 1, gap: 8 }, { t: 'row', a: [-272, 580], b: [-272, 620], lantern: 1, gap: 8 }, { t: 'lmglow', at: [-280, 644], r: 26, y: 3, n: 10, size: 3, c: [255, 214, 150] });
    // 車站：空中步道上的樹和冬天的燈
    [[340, -30], [340, 60], [420, -30], [420, 60]].forEach(function (q) { ek.items.push({ t: 'tree', at: q, y: 6.45, h: 5, r: 2.2 }); });
    for (x = 316; x <= 462; x += 16) ek.items.push({ t: 'glow', at: [x, -58], y: 8.4, size: 3.6, c: [255, 214, 140], season: 'winter' }, { t: 'glow', at: [x, 98], y: 8.4, size: 3.6, c: [255, 214, 140], season: 'winter' });
    // 廣瀨川：城跡和市區中間的河，東岸是步道
    [[-260, -120], [-120, 160], [160, 440], [440, 720], [720, 960]].forEach(function (q, i) { var z0 = q[0], z1 = q[1], zm = (z0 + z1) / 2;
      sendai.zones.push({ id: 'hirose_' + i, type: 'scene', rect: [-700, z0, -560, z1], scene: {
        items: [{ t: 'water', q: [-662, z0 + 14, -606, z1 - 14], rim: false, wc: [128, 160, 158] }, { t: 'disc', at: [-672, zm - 50], r: 8, rz: 34, c: [214, 208, 194] }, { t: 'disc', at: [-598, zm + 40], r: 6, rz: 30, c: [214, 208, 194] }, { t: 'row', a: [-584, z0 + 22], b: [-584, z1 - 22], kind: i % 2 ? 'sakura' : 'willow', gap: 14 }, { t: 'row', a: [-580, z0 + 30], b: [-580, z1 - 30], lamp: 1, gap: 44 },
          { t: 'rock', at: [-684, zm - 30], r: 3, h: 3.6, n: 3 }, { t: 'rock', at: [-686, zm + 24], r: 2.6, h: 3, n: 2 }, { t: 'rock', at: [-640, zm + 8], r: 1.6, h: 0.8, n: 2 }, { t: 'rock', at: [-620, zm - 40], r: 1.4, h: 0.7, n: 2 }],
        paths: [[-575, z0 + 18, -575, zm], [-575, zm, -575, z1 - 18]], pw: 2.6, hub: [-575, zm], pos: [-634, zm], top: 3, spots: [[-575, zm], [-575, z0 + 18], [-575, z1 - 18]], gates: [['E', zm, -575, zm]] } }); });
    for (x = -110; x <= 110; x += 20) kt.push({ t: 'glow', at: [x, -424], y: 4.4, size: 5, c: [255, 210, 130], season: 'winter' }, { t: 'glow', at: [x, -520], y: 4.4, size: 5, c: [255, 210, 130], season: 'winter' });
    [[760, 90], [790, 110], [860, 96], [900, 70], [880, -60], [930, 20]].forEach(function (q) { ts.push({ t: 'disc', at: q, r: 2.6, rz: 2, y: 0.2, c: [90, 130, 200], season: 'spring' }); });
    sendai.zones.push(
      { id: 'daikannon', type: 'scene', rect: [-1120, -960, -840, -680], scene: {
        items: [{ t: 'box', q: [-1010, -852, -950, -792], y1: 8, o: { st: 'office', cl: 'office', c: [240, 240, 236], seed: 3 } }, { t: 'lathe', at: [-980, -822], prof: [[9, 8], [10.6, 12], [8.4, 30], [7.2, 50], [6.2, 62], [7.6, 72], [7.8, 77], [3, 82]], seg: 16, o: { c: [246, 246, 242], cl: 'flood' }, keep: false }, { t: 'beam', a: [-986.4, 76, -821], b: [-983.6, 67, -814.6], w: 2, c: [246, 246, 242] }, { t: 'beam', a: [-973.6, 76, -821], b: [-976.4, 67, -814.6], w: 2, c: [246, 246, 242] },
          { t: 'lathe', at: [-980, -822], prof: [[2.6, 81], [4.2, 85], [4.4, 90], [3.2, 94], [2, 96]], seg: 14, o: { c: [246, 246, 242], cl: 'flood' }, keep: false }, { t: 'lathe', at: [-980, -822], prof: [[2.4, 95], [2.9, 99], [1.3, 103], [0.3, 106]], seg: 8, o: { c: [240, 236, 220], cl: 'flood' }, keep: false },
          { t: 'glow', at: [-980, -816], y: 66, size: 7, c: [255, 240, 200] }, { t: 'glow', at: [-980, -822], y: 108, size: -7, c: [255, 90, 80], cl: 5 }, { t: 'lmglow', at: [-980, -822], r: 16, y: 10, n: 8, size: 9, c: [255, 250, 236] },
          { t: 'row', a: [-990, -700], b: [-990, -780], lantern: 1, gap: 14 }, { t: 'row', a: [-970, -700], b: [-970, -780], lantern: 1, gap: 14 }],
        paths: [[-980, -694, -980, -770]], pw: 4, hub: [-980, -770], pos: [-980, -822], top: 102, spots: [[-980, -770]], gates: [['S', -980, -980, -770]], trees: { n: 80, kinds: ['sakura', null, 'cedar'] } } },
      { id: 'osaki', type: 'scene', rect: [-840, -680, -560, -400], scene: {
        items: [{ t: 'hill', e: OSH, top: 32, trees: 150, kinds: ['cedar', 'cedar', null], up: [[-700, -450], [-700, -490], [-700, -524], [-700, -532]], upw: 4.4, stairs: 1 }, { t: 'lathe', at: [-700, -560], prof: [[36, OY2 - 9], [32.4, OY2 - 0.2]], seg: 22, o: { c: [150, 146, 138], st: 'stone' }, keep: false },
          { t: 'torii', at: [-700, -430], s: 2.0, c: [176, 172, 164] }, { t: 'hall', q: [-716, -548, -684, -540], y: OY2, o: { h: 5, c: [124, 100, 80], rc: [110, 84, 64], open: true, noMap: true, noPlq: true, bay: 6.4 } },
          { t: 'hall', q: [-720, -582, -680, -560], y: OY2, o: { h: 7.4, dbl: true, c: [52, 48, 46], rc: [110, 84, 64], base: [1, 0.5], bay: 4.4 } }, { t: 'box', q: [-720.2, -560.1, -679.8, -559.8], y0: OY2 + 4.4, y1: OY2 + 5, o: { c: [222, 180, 80], noMap: true }, keep: false }, { t: 'box', q: [-720.2, -560.1, -679.8, -559.8], y0: OY2 + 2.6, y1: OY2 + 2.9, o: { c: [206, 76, 58], noMap: true }, keep: false },
          { t: 'row', a: [-706, -444], b: [-706, -456], lantern: 1, gap: 6 }, { t: 'row', a: [-694, -444], b: [-694, -456], lantern: 1, gap: 6 }, { t: 'lmglow', at: [-700, -560], r: 28, y: OY2 + 2.6, n: 10, size: 3, c: [255, 214, 150] }],
        paths: [[-700, -414, -700, -450], [-700, -532, -700, -554]], pw: 0, hub: [-700, -450], pos: [-700, -570], top: OY2 + 12, spots: [[-700, -554], [-700, -450]], gates: [['S', -700, -700, -450]], trees: { n: 240, kinds: ['cedar', 'cedar', null], hmin: 9, hmax: 14 } } },
      { id: 'tsutsuji', type: 'scene', rect: [700, -120, 980, 160], scene: {
        items: ts.concat([{ t: 'disc', at: [840, 20], r: 16, c: 'water' }, { t: 'lmglow', at: [840, 20], r: 12, y: 0.8, n: 8, size: 2.4, c: [170, 210, 240] }, { t: 'box', q: [760, -92, 842, -62], y1: 8, o: { st: 'res', c: [240, 240, 236], seed: 3, roof: 'hip', rc: [84, 110, 100], rise: 3.4 } },
          { t: 'row', a: [730, -30], b: [950, -30], kind: 'sakura', gap: 12, h: 7.4, r: 3.4 }, { t: 'row', a: [730, 70], b: [950, 70], kind: 'sakura', gap: 12, h: 7.4, r: 3.4 }, { t: 'row', a: [740, 14], b: [800, 14], lantern: 1, gap: 12, season: 'spring' }, { t: 'row', a: [870, 14], b: [950, 14], lantern: 1, gap: 12, season: 'spring' }, { t: 'row', a: [740, 28], b: [790, 28], bench: 1, gap: 16 }]),
        paths: [[712, 20, 800, 20], [800, 20, 814, -44], [800, 20, 800, 104]], pw: 3, hub: [800, 20], pos: [840, 20], top: 10, spots: [[800, 20], [814, -44], [800, 104]], gates: [['W', 20, 712, 20]], trees: { n: 240, kinds: ['sakura', 'sakura', null, 'sakura'] } } },
      { id: 'kotodai', type: 'scene', rect: [-140, -540, 140, -400], scene: { ground: 'walk',
        items: kt.concat([{ t: 'disc', at: [40, -470], r: 12, c: 'water' }, { t: 'lmglow', at: [40, -470], r: 9, y: 0.8, n: 8, size: 2.4, c: [170, 210, 240] }, { t: 'dome', at: [-84, -478], r: 11, drum: 0, sq: 0.8, seg: 14, o: { c: [240, 240, 236] } },
          { t: 'row', a: [-120, -424], b: [120, -424], gap: 20, h: 11, r: 4.6 }, { t: 'row', a: [-120, -520], b: [120, -520], gap: 20, h: 11, r: 4.6 }, { t: 'row', a: [-20, -446], b: [100, -446], bench: 1, gap: 20 }]),
        paths: [[0, -414, 0, -470], [0, -470, 0, -526]], pw: 0, hub: [0, -470], pos: [0, -470], top: 12, spots: [[0, -470]], gates: [['S', 0, 0, -414], ['N', 0, 0, -526]] } });
    sendai.pois.push(
      { id: 'daikannon', n: '白色的大觀音', k: 'view', zone: 'daikannon', h: [0, 24], tags: ['view', 'quiet'], desc: '住宅區裡突然冒出來一尊一百公尺高的白色觀音，從城裡很多地方都看得到。' },
      { id: 'osaki', n: '黑漆的八幡宮', k: 'landmark', zone: 'osaki', h: [6, 18], tags: ['history', 'quiet', 'walk'], desc: '大鳥居後面一段很長的石階，杉林裡的社殿整座是黑漆貼金。' },
      { id: 'hirose', n: '廣瀨川', k: 'view', zone: 'hirose_1', h: [0, 24], look: 'aobajo', tags: ['view', 'walk', 'quiet'], desc: '城跡山腳下的河，水很淺、看得到石頭，東岸是一條櫻花和柳樹的步道。' },
      { id: 'tsutsuji', n: '榴岡公園', k: 'park', zone: 'tsutsuji', h: [0, 24], tags: ['walk', 'quiet', 'cute'], desc: '滿園的櫻花；春天樹下掛著燈籠，草地上鋪著一塊一塊藍色的墊子。' },
      { id: 'kotodai', n: '市民廣場', k: 'park', zone: 'kotodai', h: [0, 24], tags: ['walk', 'quiet'], desc: '櫸樹圍著的廣場，有噴水池和白色的小舞台；冬天樹下也掛燈。' });
    sendai.plan.views = ['jozenji', 'aobajo', 'daikannon', 'osaki', 'zuihoden'];
    sendai.admin[0] = ['青葉區', '櫸樹大道、一番町、城跡、八幡宮、大觀音、廣瀨川', 280, ['櫸樹大道', '市民廣場', '城跡', '廣瀨川', '八幡宮', '大觀音', '一番町', '中央通拱廊']];
    sendai.admin[1] = ['宮城野區', '車站東口、榴岡公園', 90, ['車站', '榴岡公園']];
  })();

  /* ───────── 那霸：山上的紅色王城、守禮門、國際通的椰子樹、市場的拱廊、紅瓦屋頂的巷子、崖上的神社與海灘、中式庭園 ───────── */
  var NSH = [720, -330, 200, 150, 26], NSY = 0.15 + hillY(NSH, 720, -330) + 0.25, NNM = [-1040, -150, 50, 50, 14], NNY = 0.15 + hillY(NNM, -1040, -150) + 0.25, nahaStripes = [];
  for (var ns = 0; ns < 6; ns++) nahaStripes.push({ t: 'box', q: [700 + ns * 6, -350, 703 + ns * 6, -310], y0: NSY, y1: NSY + 0.03, o: { c: [196, 90, 80], cr: [196, 90, 80], noMap: true }, keep: false });
  var naha = jpCity({
    id: 'naha', name: '那霸', en: 'NAHA', lat: 26.21, lng: 127.68, seed: 20261231, meet: '黃昏在守禮門前會合', hScale: 0.7, fallbackDistrict: 'ryukyu', outerLow: true, flora: ['palm', 'banyan', 'palm', null],
    xs: jpGrid(-1120, 980, { '-560': ['ave', '國道'] }), zs: jpGrid(-820, 860, { '20': ['st', '國際通'] }),
    water: [[-9999, -9999, -1120, 9999]], riverPath: [[-1260, -1500], [-1300, 0], [-1260, 1400]],
    climate: { temp: { winter: [15, 20], spring: [19, 25], summer: [26, 32], autumn: [22, 28] }, wx: { winter: [['clear', 30], ['partly', 30], ['cloudy', 24], ['drizzle', 10], ['rain', 6]], spring: [['clear', 30], ['partly', 28], ['cloudy', 20], ['drizzle', 10], ['rain', 12]], summer: [['clear', 40], ['partly', 28], ['cloudy', 12], ['rain', 12], ['drizzle', 8]], autumn: [['clear', 36], ['partly', 30], ['cloudy', 18], ['rain', 8], ['drizzle', 8]] } },
    neon: [{ axis: 'z', at: 20, from: -560, to: 420, big: 1 }, { axis: 'x', at: 140, from: 20, to: 300 }], arcades: [{ a: [140, 30], b: [140, 290], w: 9.4 }],
    over: [{ axis: 'x', at: 140, from: 20, to: 300, cls: 'ped', name: '市場本通' }],
    commercial: [{ axis: 'z', at: 20, from: -560, to: 420 }, { axis: 'x', at: 140, from: 20, to: 300 }, { axis: 'z', at: 300, from: -140, to: 420 }, { axis: 'x', at: -560, from: -260, to: 300 }, { axis: 'z', at: -120, from: -560, to: 420 }, { axis: 'x', at: 280, from: 20, to: 440 }],
    admin: [['首里', '紅色王城、守禮門', 150, ['紅色王城', '守禮門']], ['牧志', '國際通、市場', 130, ['國際通', '市場本通']], ['壺屋', '紅瓦屋頂、陶器街', 70, ['紅瓦的巷子']], ['若狹', '崖上的神社、海灘', 80, ['崖上的神社']], ['久米', '中式庭園', 60, ['中式庭園']], ['小祿', '', 30, []]],
    note: '這一版是壓縮還原：西邊是海，中間一條種滿椰子樹的大街，旁邊是市場的拱廊和紅瓦屋頂的巷子，東邊的山上是紅色的王城。單軌電車只有縣廳前那一小段、不能搭；美麗海水族館、離島都沒有建；王城畫的是修好的樣子。價錢是虛擬貨幣，不是日圓。',
    rects: [[-560, -120, 420, 160, 'sakariba']],
    districts: { ryukyu: { name: '紅瓦的巷子', typo: [['jphouse', 0.6], ['mid', 0.4]], floors: [2, 4], tower: [8, 10], rc: [[176, 84, 60], [190, 100, 70], [160, 76, 56], [206, 200, 190]], wc: [[240, 236, 226], [226, 220, 206], [236, 226, 210]] } },
    plan: { views: ['shuri', 'naminoue', 'fukushuen', 'kokusai', 'makishi'], rainViews: ['cafe_kissa', 'tea'], firstView: 'shuri', night: ['kokusai', 'makishi', 'dessert'], lunch: 'noodle', dinner: 'snack', skyline: 'shuri' },
    home: { look: [0, 0, 0], pos: [-600, 1600, 2300], fov: 30 }, metro: [{ id: 'Y', name: '巴士幹線', color: '#E06A6A', stops: ['m_asahi', 'm_kencho', 'm_makishi', 'm_shuri'] }],
    zones: [
      { id: 'shuri', type: 'scene', rect: [420, -540, 980, -120], scene: {
        items: [{ t: 'hill', e: NSH, top: 60, trees: 300, kinds: ['banyan', 'palm', null], up: [[540, -330], [590, -330], [640, -330], [676, -330]], upw: 5, stairs: 1 }, { t: 'lathe', at: [720, -330], prof: [[68, NSY - 13], [60.5, NSY - 0.2]], seg: 26, o: { c: [214, 206, 188], st: 'stone' }, keep: false }, { t: 'lathe', at: [720, -330], prof: [[60.5, NSY - 0.2], [60.5, NSY + 1.6], [59.5, NSY + 1.6], [59.5, NSY + 0.1]], seg: 26, o: { c: [214, 206, 188], st: 'stone' }, keep: false },
          { t: 'hall', q: [736, -352, 770, -308], y: NSY, o: { h: 9, dbl: true, c: [196, 60, 50], rc: [176, 84, 60], base: [1.4, 0.7], bay: 4.6, porch: 'w', pd: 3 } }, { t: 'hall', q: [700, -374, 730, -360], y: NSY, o: { h: 5.4, c: [196, 60, 50], rc: [176, 84, 60], noPlq: true } }, { t: 'hall', q: [700, -300, 730, -286], y: NSY, o: { h: 5.4, c: [176, 150, 110], rc: [176, 84, 60], noPlq: true } },
          { t: 'hall', q: [686, -346, 694, -314], y: NSY, o: { h: 5.4, c: [196, 60, 50], rc: [176, 84, 60], open: true, noMap: true, noPlq: true, bay: 10 } }, { t: 'hall', q: [500, -341, 508, -319], o: { h: 6.4, dbl: true, c: [196, 60, 50], rc: [176, 84, 60], open: true, noMap: true, bay: 7.3 } },
          { t: 'lmglow', at: [720, -330], r: 58, y: NSY + 2, n: 16, size: 5, c: [255, 220, 170] }].concat(nahaStripes),
        paths: [[436, -330, 496, -330], [496, -330, 540, -330], [676, -330, 684, -330], [684, -330, 698, -330]], pw: 0, hub: [496, -330], pos: [750, -330], top: NSY + 16, spots: [[698, -330], [496, -330], [676, -330]], gates: [['W', -330, 436, -330]], trees: { n: 90, kinds: ['banyan', 'palm', null] } } },
      { id: 'naminoue', type: 'scene', rect: [-1120, -260, -840, 20], scene: {
        items: [{ t: 'hill', e: NNM, top: 16, c: [176, 170, 150], trees: 20, kinds: ['banyan', 'palm'], up: [[-960, -150], [-990, -150], [-1026, -150]], upw: 3, stairs: 1 }, { t: 'hall', q: [-1050, -160, -1032, -140], y: NNY, o: { h: 6, c: [196, 60, 50], rc: [176, 84, 60], noPlq: true, bay: 5 } },
          { t: 'strip', pts: [[-1104, -40], [-860, -40]], w: 50, c: [232, 218, 180], y: 0.17 }, { t: 'torii', at: [-940, -150], ax: 'x', s: 1.4 }, { t: 'row', a: [-1090, -4], b: [-870, -4], kind: 'palm', gap: 16, h: 8, r: 2.4 }],
        paths: [[-854, -150, -900, -150], [-900, -150, -960, -150], [-900, -150, -900, -46]], pw: 0, hub: [-900, -150], pos: [-1040, -150], top: NNY + 8, spots: [[-1026, -150], [-900, -46], [-900, -150]], gates: [['E', -150, -854, -150]], trees: { n: 30, kinds: ['palm', 'banyan'] } } },
      { id: 'fukushuen', type: 'scene', rect: [-560, -260, -280, 20], scene: {
        items: [{ t: 'lake', e: [-420, -120, 50, 36, 0.2], kinds: ['willow', 'banyan'], gap: 0.24 }, { t: 'pav', at: [-506, -228], r: 3.6, n: 6, rc: [206, 96, 60] }, { t: 'pav', at: [-340, -60], r: 3.6, n: 4, rc: [206, 96, 60] }, { t: 'pagoda', at: [-338, -206], r: 2.6, n: 3, o: { seg: 6, c: [240, 236, 226], rc: [206, 96, 60], fh: 3.4, taper: 0.1, eave: 1.8 } },
          { t: 'rock', at: [-386, -168], r: 3, h: 5, n: 3 }, { t: 'wall', q: [-540, 4, -500, 4], h: 2.8, c: [240, 236, 226], cap: [206, 96, 60] }, { t: 'wall', q: [-460, 4, -300, 4], h: 2.8, c: [240, 236, 226], cap: [206, 96, 60] }],
        paths: [[-480, 6, -480, -60], [-480, -60, -490, -120], [-490, -120, -490, -200]], pw: 2.6, hub: [-480, -60], pos: [-420, -120], top: 10, spots: [[-490, -200], [-490, -120], [-480, -60]], gates: [['S', -480, -480, 6]], trees: { n: 70, kinds: ['banyan', 'willow', 'palm', null] } } }
    ]
  });
  naha.pois = jpPois(naha, {
    inn: { n: '市場旁的小旅館', short: '小旅館', near: [140, 230], desc: '樓下就是市場，早上被叫賣聲叫醒；冷氣很強。' }, teishoku: { n: '市場二樓的食堂', near: [140, 160], desc: '苦瓜炒蛋、島豆腐，配一大碗飯。' }, noodle: { n: '沖繩麵的店', near: [280, 230], desc: '柴魚豬骨湯，上面臥著一大片三層肉。' }, izakaya: { n: '有三線的居酒屋', near: [0, 20], desc: '老闆彈著三線，大家跟著打拍子。' },
    snack: { n: '市場本通小吃', near: [140, 90], street: [[140, 30], [140, 290]], desc: '開口笑、紅芋塔、天婦羅、豬肉蛋飯糰。' }, dessert: { n: '紅芋霜淇淋與冰', near: [-140, 20] }, tea: { n: '泡泡茶的茶房', near: [280, 370] }, souvenir: { n: '國際通・土產店', near: [-280, 20] }, stationery: { n: '紅型染與陶器', near: [280, 300], desc: '紅型染的布和陶器街的碗。' }
  }).concat([
    { id: 'shuri', n: '山上的紅色王城', short: '王城', k: 'landmark', zone: 'shuri', h: [8.5, 18], c: 40, look: 'naminoue', tags: ['history', 'view', 'walk'], desc: '穿過紅色的守禮門，石階爬上去，米白色的城牆裡是紅白條紋的院子和朱紅的正殿。' },
    { id: 'naminoue', n: '崖上的神社與海灘', short: '波之上', k: 'view', zone: 'naminoue', h: [0, 24], tags: ['view', 'walk', 'quiet'], desc: '一塊突出來的石崖上蓋著紅色的社殿，崖下就是沙灘。' },
    { id: 'fukushuen', n: '中式庭園', k: 'park', zone: 'fukushuen', h: [9, 21], c: 20, tags: ['quiet', 'walk'], desc: '白牆紅瓦圍起來的池子、假山和亭子。' },
    { id: 'kokusai', n: '國際通', k: 'street', lp: [-70, 20], street: [[-550, 20], [410, 20]], tags: ['walk', 'shop', 'view'], desc: '種滿椰子樹的大街，兩邊都是土產店和牛排館的招牌。' },
    { id: 'makishi', n: '市場本通', k: 'street', lp: [140, 160], street: [[140, 30], [140, 290]], tags: ['walk', 'shop', 'local'], desc: '拱廊底下賣彩色的魚、島辣韭和黑糖。' }
  ], jpMetro([['m_asahi', '旭橋', -560, 160], ['m_kencho', '縣廳前', -280, 20], ['m_makishi', '牧志', 280, 20], ['m_shuri', '首里', 420, -260]]));

  /* ── 那霸補細（12/07）：池子邊的王家庭園、陶器街的登窯、海邊一階一階的白色露台、縣廳前的一段單軌電車、白色的博物館、王城山腳的龍潭和石疊道；海灘、中式庭園加細 ── */
  (function () {
    var UM = [-960, 720, 110, 110, 22], sh = zoneOf(naha, 'shuri').scene, nm = zoneOf(naha, 'naminoue').scene, fk = zoneOf(naha, 'fukushuen').scene, k, r, a2, tr = [], kiln = [];
    function shisa(x, z) { return { t: 'lathe', at: [x, z], prof: [[0.5, 0.15], [0.5, 0.8], [0.34, 0.9], [0.5, 1.3], [0.42, 1.7], [0.05, 1.9]], seg: 6, o: { c: [176, 96, 70] }, keep: false }; }
    // 王城：西北山腳的龍潭、石階口的石門和一對風獅爺、南邊山腳的石疊道和紅瓦屋
    sh.items.push({ t: 'lake', e: [520, -462, 40, 26, 0], kinds: ['banyan', 'palm', null], gap: 0.26 }, { t: 'box', q: [552, -343, 556, -340], y1: 5, o: { c: [214, 206, 188], st: 'stone', noMap: true }, keep: false }, { t: 'box', q: [552, -320, 556, -317], y1: 5, o: { c: [214, 206, 188], st: 'stone', noMap: true }, keep: false }, { t: 'box', q: [551.4, -343.6, 556.6, -316.4], y0: 5, y1: 6.2, o: { c: [214, 206, 188], st: 'stone', noMap: true }, keep: false },
      shisa(549, -344), shisa(549, -316), { t: 'strip', pts: [[436, -178], [612, -178]], w: 4.4, c: [200, 192, 170] }, { t: 'houses', q: [440, -170, 604, -136], typ: 'jphouse', d: 'ryukyu', sides: { N: true } }, { t: 'row', a: [450, -183], b: [600, -183], kind: 'banyan', gap: 30, h: 8, r: 3.4 });
    sh.paths.push([436, -178, 520, -178], [520, -178, 606, -178]); sh.spots.push([520, -178]); sh.gates.push(['W', -178, 436, -178]);
    // 海灘：陽傘、海上的浮球線、港邊的大郵輪
    for (k = 0; k < 7; k++) nm.items.push({ t: 'lathe', at: [-1080 + k * 30, -34 + (k % 2) * 10], prof: [[1.8, 2.1], [0.05, 2.7]], seg: 8, season: 'spring summer autumn', o: { c: [[240, 236, 226], [90, 160, 200], [240, 200, 96]][k % 3] }, keep: false }, { t: 'box', q: [-1080.1 + k * 30, -34.1 + (k % 2) * 10, -1079.9 + k * 30, -33.9 + (k % 2) * 10], y1: 2.2, season: 'spring summer autumn', o: { c: [200, 200, 196], noMap: true }, keep: false });
    for (k = 0; k < 12; k++) nm.items.push({ t: 'box', q: [-1150, -70 + k * 5, -1149.4, -69.4 + k * 5], y0: 0.1, y1: 0.5, o: { c: [240, 120, 60], noMap: true }, keep: false });
    Array.prototype.push.apply(nm.items, jpShip(-1236, -560, -1202, -400, [240, 240, 236], [70, 110, 180]));
    // 中式庭園：跨過池子的石橋、荷葉
    fk.items.push({ t: 'bridge', at: [-420, -120], len: 84, w: 2.8, ax: 'x', arc: 1.4 }, { t: 'lotus', at: [-436, -138], r: 9 }, { t: 'lotus', at: [-400, -104], r: 7 }, shisa(-486, 0), shisa(-474, 0));
    // 白色露台：小山面海的那一側五階白色小店。每一階是沿著等高線排的一排（轉了角度的方塊），前面一條貼著坡面的步道和矮牆，三道階梯從山腳通到山頂
    var RT = [176, 84, 60], LS = [214, 206, 188], AW = [[70, 150, 190], [240, 196, 90], [226, 110, 100], [120, 190, 170], [250, 250, 246]], WH = [[248, 247, 243], [244, 242, 236], [250, 248, 240]];
    function gU(x, z) { return 0.15 + hillY(UM, x, z); }
    function uP(R, a) { return [-960 + Math.cos(a) * R, 720 + Math.sin(a) * R]; }
    var STA = [0.86, 1, 1.14], SEG = [[0.70, 0.86], [0.86, 1], [1, 1.14], [1.14, 1.30]];
    [34, 48, 62, 76, 90].forEach(function (R, ti) {
      SEG.forEach(function (sg, si) {
        var L = R * (sg[1] - sg[0]) * Math.PI - 4.4, m = Math.max(1, Math.round(L / 6.6)), wd = L / m - 0.5, j;
        for (j = 0; j < m; j++) {
          var a = sg[0] * Math.PI + (2.2 + (j + 0.5) * L / m) / R, c = uP(R, a), f = uP(R + 3.2, a), g = gU(c[0], c[1]), top = g + 3.2 + [0, 0.5, 0.2][(j + si + ti) % 3], sd = ti * 31 + si * 7 + j;
          tr.push(jpRBox(c[0], c[1], 3, wd / 2, gU(f[0], f[1]) - 0.9, top, a, { c: WH[sd % 3], cr: [244, 244, 240], st: 'plain', seed: sd }));
          var fr = uP(R + 3.06, a), fg = gU(f[0], f[1]); tr.push(jpRBox(fr[0], fr[1], 0.14, wd / 2 - 0.7, fg + 0.1, top - 1.1, a, { c: [236, 232, 222], st: 'shop', fh: top - 1.2 - fg, bay: 2.6, seed: sd, noMap: true }));   // 面海那一面的店面
          var aw = uP(R + 3.7, a); tr.push(jpRBox(aw[0], aw[1], 0.8, wd / 2 - 0.5, top - 1.05, top - 0.9, a, { c: AW[sd % 5], cr: AW[sd % 5], noMap: true }));   // 面海那一側的遮陽棚
          if (sd % 2 === 0) { var ps = uP(R + 6.4, a + 1.6 / R), pg = gU(ps[0], ps[1]);   // 步道上的陽傘
            tr.push({ t: 'lathe', at: ps, prof: [[1.5, pg + 2.0], [0.05, pg + 2.6]], seg: 8, o: { c: AW[(sd + 2) % 5] }, keep: false }, { t: 'box', q: [ps[0] - 0.12, ps[1] - 0.12, ps[0] + 0.12, ps[1] + 0.12], y0: 0, y1: 2.1, yg: 1, o: { c: [210, 210, 206], noMap: true }, keep: false }); }
          if (sd % 2 === 1) tr.push({ t: 'glow', at: aw, y: top - 0.4, size: 2.6, c: [255, 214, 150] });
        }
      });
      // 步道和靠海那一側的白色矮牆
      var pts = [], q0, q1, n2 = Math.round(R * 0.6 * Math.PI / 5), k2;
      for (k2 = 0; k2 <= n2; k2++) pts.push(uP(R + 6.2, Math.PI * (0.70 + 0.60 * k2 / n2)));
      tr.push({ t: 'strip', pts: pts, w: 4.4, c: [234, 228, 214], yg: 1, step: 3 });
      for (k2 = 0; k2 < n2; k2++) { q0 = uP(R + 8.6, Math.PI * (0.70 + 0.60 * k2 / n2)); q1 = uP(R + 8.6, Math.PI * (0.70 + 0.60 * (k2 + 1) / n2)); tr.push({ t: 'beam', a: [q0[0], gU(q0[0], q0[1]) + 0.4, q0[1]], b: [q1[0], gU(q1[0], q1[1]) + 0.4, q1[1]], w: 0.5, c: [246, 246, 242] }); }
    });
    STA.forEach(function (sa) { tr.push({ t: 'strip', pts: [uP(10, sa * Math.PI), uP(104, sa * Math.PI)], w: 3, c: [240, 236, 226], yg: 1, step: 3, y: 0.3 }); });
    tr.push({ t: 'keep', q: [-1066, 612, -984, 828] });   // 露台這半邊不隨機種樹，改在每一階的兩頭各種一棵椰子
    [34, 48, 62, 76, 90].forEach(function (R) { [0.665, 1.335].forEach(function (f) { tr.push({ t: 'tree', at: uP(R + 3, f * Math.PI), kind: 'palm', h: 8, r: 2.4, y: 'g' }); }); });
    // 山頂：白色小亭、兩把陽傘
    var UT = gU(-960, 720) + 0.25;
    tr.push(jpRBox(-964, 715, 2.6, 2.2, UT, UT + 3, 0.5, { c: [250, 248, 242], cr: [238, 238, 232], st: 'shop', fh: 3, noMap: true }), jpRBox(-961.1, 716.6, 0.7, 2.4, UT + 2.1, UT + 2.25, 0.5, { c: AW[0], cr: AW[0], noMap: true }),
      { t: 'lathe', at: [-955, 726], prof: [[1.6, UT + 2.0], [0.05, UT + 2.7]], seg: 8, o: { c: AW[1] }, keep: false }, { t: 'lathe', at: [-962, 727], prof: [[1.6, UT + 2.0], [0.05, UT + 2.7]], seg: 8, o: { c: AW[2] }, keep: false },
      { t: 'box', q: [-955.12, 725.88, -954.88, 726.12], y0: UT, y1: UT + 2.1, o: { c: [210, 210, 206], noMap: true }, keep: false }, { t: 'box', q: [-962.12, 726.88, -961.88, 727.12], y0: UT, y1: UT + 2.1, o: { c: [210, 210, 206], noMap: true }, keep: false });
    // 山腳靠海的木棧道
    tr.push({ t: 'strip', pts: [[-1090, 604], [-1090, 836]], w: 3.6, c: [196, 170, 130] }, { t: 'row', a: [-1086, 614], b: [-1086, 826], lamp: 1, gap: 26 }, { t: 'row', a: [-1093, 624], b: [-1093, 816], bench: 1, bx: 1, gap: 32 });
    // 登窯：五個一格比一格高的窯室（紅磚、拱背、兩側的投柴口），上面是一段一段跟著升高的紅瓦棚頂
    for (k = 0; k < 5; k++) { var kx = 168 + k * 13, ch = 1.6 + k, ev = ch + 3;
      kiln.push({ t: 'box', q: [kx, 342, kx + 13, 360], y1: ch, o: { c: [170, 96, 78], st: 'brick', cr: [150, 84, 66], seed: k, noMap: k > 0 }, keep: k === 0 },
        { t: 'frust', at: [kx + 6.5, 351], a: [6.1, 8.6], b: [3.4, 7], y0: ch, y1: ch + 1.2, o: { c: [164, 92, 74], st: 'brick', cr: [150, 84, 66], seed: k + 9, noMap: true } },
        { t: 'box', q: [kx + 4.6, 359.9, kx + 8.4, 360.4], y1: Math.min(1.5, ch - 0.3), o: { c: [38, 30, 28], noMap: true }, keep: false }, { t: 'box', q: [kx + 4.6, 341.6, kx + 8.4, 342.1], y1: Math.min(1.5, ch - 0.3), o: { c: [38, 30, 28], noMap: true }, keep: false },
        { t: 'box', q: [kx - 1.2, 338, kx + 13.4, 364], y0: ev - 0.25, y1: ev, o: { c: [120, 96, 72], cr: RT, noMap: true }, keep: false },
        { t: 'ramp', q: [kx - 1.2, 338, kx + 13.4, 351], ya: ev, yb: ev + 2.4, c: RT }, { t: 'ramp', q: [kx - 1.2, 351, kx + 13.4, 364], ya: ev + 2.4, yb: ev, c: RT },
        { t: 'beam', a: [kx - 1.2, ev + 2.45, 351], b: [kx + 13.4, ev + 2.45, 351], w: 0.5, c: [236, 230, 218] }, { t: 'beam', a: [kx - 1.1, ev + 0.06, 338.1], b: [kx - 1.1, ev + 2.46, 351], w: 0.34, c: [236, 230, 218] }, { t: 'beam', a: [kx - 1.1, ev + 0.06, 363.9], b: [kx - 1.1, ev + 2.46, 351], w: 0.34, c: [236, 230, 218] }, { t: 'beam', a: [kx - 1.2, ev + 0.05, 338.1], b: [kx + 13.4, ev + 0.05, 338.1], w: 0.3, c: [236, 230, 218] }, { t: 'beam', a: [kx - 1.2, ev + 0.05, 363.9], b: [kx + 13.4, ev + 0.05, 363.9], w: 0.3, c: [236, 230, 218] },
        { t: 'box', q: [kx - 1, 338.2, kx - 0.4, 338.8], y1: ev - 0.25, o: { c: [120, 96, 72], noMap: true }, keep: false }, { t: 'box', q: [kx - 1, 363.2, kx - 0.4, 363.8], y1: ev - 0.25, o: { c: [120, 96, 72], noMap: true }, keep: false });
      for (var kj = 1; kj < 6; kj++) kiln.push({ t: 'beam', a: [kx - 1.2 + kj * 2.43, ev + 0.08, 338.2], b: [kx - 1.2 + kj * 2.43, ev + 2.44, 350.9], w: 0.2, c: [214, 150, 128] }, { t: 'beam', a: [kx - 1.2 + kj * 2.43, ev + 0.08, 363.8], b: [kx - 1.2 + kj * 2.43, ev + 2.44, 351.1], w: 0.2, c: [214, 150, 128] });
      if (k === 4) kiln.push({ t: 'beam', a: [kx + 13.3, ev + 0.06, 338.1], b: [kx + 13.3, ev + 2.46, 351], w: 0.34, c: [236, 230, 218] }, { t: 'beam', a: [kx + 13.3, ev + 0.06, 363.9], b: [kx + 13.3, ev + 2.46, 351], w: 0.34, c: [236, 230, 218] }, { t: 'box', q: [kx + 12.6, 338.2, kx + 13.2, 338.8], y1: ev - 0.25, o: { c: [120, 96, 72], noMap: true }, keep: false }, { t: 'box', q: [kx + 12.6, 363.2, kx + 13.2, 363.8], y1: ev - 0.25, o: { c: [120, 96, 72], noMap: true }, keep: false }); }
    kiln.push({ t: 'box', q: [160, 345, 168, 357], y1: 1.4, o: { c: [164, 92, 74], st: 'brick', cr: [150, 84, 66], noMap: true }, keep: false }, { t: 'box', q: [159.6, 348.6, 160.1, 353.4], y1: 1.0, o: { c: [38, 30, 28], noMap: true }, keep: false },   // 最低處的火口
      { t: 'box', q: [171, 366, 180, 367.4], y1: 1.2, o: { c: [150, 112, 78], noMap: true }, keep: false }, { t: 'box', q: [186, 366, 196, 367.4], y1: 1.4, o: { c: [142, 104, 72], noMap: true }, keep: false }, { t: 'box', q: [200, 366, 206, 367.4], y1: 1.0, o: { c: [150, 112, 78], noMap: true }, keep: false });   // 堆著的柴
    [[222, 369], [225.4, 369.4], [228.6, 368.8]].forEach(function (pp, i) { kiln.push({ t: 'lathe', at: pp, prof: [[0.5, 0.15], [0.95, 0.9], [0.8, 1.7], [0.45, 1.9], [0.05, 1.9]], seg: 8, o: { c: [[96, 70, 56], [120, 84, 62], [70, 84, 96]][i] }, keep: false }); });   // 大甕
    naha.zones.push(
      { id: 'shikinaen', type: 'scene', rect: [420, 300, 700, 580], scene: {
        items: [{ t: 'lake', e: [560, 444, 70, 50, 0.2], kinds: ['banyan', 'palm', null], gap: 0.22 }, { t: 'isle', at: [598, 432], r: 6.4, pav: 6, pr: 3.6, trees: 0, rc: [60, 56, 54] }, { t: 'bridge', at: [621, 432], len: 30, w: 2.6, ax: 'x', arc: 1.8 }, { t: 'isle', at: [536, 458], r: 8, trees: 2, kind: 'palm' },
          { t: 'hall', q: [468, 356, 522, 390], o: { h: 5, gab: true, c: [150, 118, 88], rc: [176, 84, 60], base: [0.8, 0.4], bay: 4.6 } }, { t: 'disc', at: [450, 420], r: 4, c: 'water' }, { t: 'rock', at: [446, 416], r: 1.6, h: 1.4, n: 2 }, { t: 'pav', at: [656, 520], r: 3.4, n: 4, rc: [176, 84, 60] },
          { t: 'wall', q: [432, 320, 500, 320], h: 2.4, c: [214, 206, 188], cap: [176, 84, 60] }, { t: 'wall', q: [520, 320, 688, 320], h: 2.4, c: [214, 206, 188], cap: [176, 84, 60] }, shisa(504, 322), shisa(516, 322)],
        paths: [[432, 440, 472, 440], [472, 440, 482, 402], [482, 402, 525, 397], [525, 397, 560, 378], [560, 378, 652, 402], [652, 402, 656, 500]], pw: 2.6, hub: [472, 440], pos: [560, 444], top: 10, spots: [[482, 402], [652, 402], [656, 500], [472, 440]], gates: [['W', 440, 432, 440]], trees: { n: 130, kinds: ['banyan', 'palm', null, 'banyan'] } } },
      { id: 'tsuboya', type: 'scene', rect: [140, 300, 280, 440], scene: { ground: 'walk',
        items: [{ t: 'strip', pts: [[146, 382], [274, 382]], w: 5, c: LS }].concat(kiln, [{ t: 'lathe', at: [240, 351], prof: [[1.5, 0.15], [1.0, 13], [0.05, 13]], seg: 8, o: { c: [170, 96, 78], st: 'brick' } },
          { t: 'houses', q: [150, 312, 204, 332], typ: 'jphouse', d: 'ryukyu', sides: { S: true } }, { t: 'houses', q: [152, 398, 196, 424], typ: 'jphouse', d: 'ryukyu', sides: { N: true } }, { t: 'tree', at: [236, 404], kind: 'banyan', h: 10, r: 6.4 }, shisa(204, 426), shisa(216, 426),
          { t: 'row', a: [156, 376], b: [196, 376], lantern: 1, gap: 10 }, { t: 'box', q: [157, 391.2, 173, 392.8], y1: 0.55, o: { c: [132, 104, 78], noMap: true }, keep: false }, { t: 'box', q: [178, 391.2, 194, 392.8], y1: 0.55, o: { c: [132, 104, 78], noMap: true }, keep: false },
          { t: 'tree', at: [262, 366], kind: 'banyan', h: 8, r: 4.6 }, shisa(246, 386), shisa(246, 378)],
          jpWallPts([[150, 371], [206, 371]], 1.1, 0.9, { c: LS, cr: [200, 192, 172], st: 'stone', noMap: true }), jpWallPts([[216, 371], [234, 371], [248, 366], [256, 356]], 1.1, 0.9, { c: LS, cr: [200, 192, 172], st: 'stone', noMap: true }),
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (i) { return { t: 'lathe', at: [(i < 6 ? 159 : 180) + (i % 6) * 2.4, 392], prof: [[0.36, 0.55], [0.62, 1.1], [0.5, 1.7], [0.3, 1.9], [0.05, 1.9]], seg: 8, o: { c: [[150, 96, 70], [70, 110, 150], [200, 180, 140], [96, 70, 56]][i % 4] }, keep: false }; })),
        paths: [[210, 430, 210, 382], [210, 382, 232, 378]], pw: 0, hub: [210, 382], pos: [200, 351], top: 10, spots: [[210, 382], [232, 378]], gates: [['S', 210, 210, 382]] } },
      { id: 'umikaji', type: 'scene', rect: [-1120, 580, -840, 860], scene: {
        items: [{ t: 'hill', e: UM, top: 10, c: [170, 176, 140], trees: 14, kinds: ['palm', 'banyan'], up: [[-856, 720], [-890, 720], [-930, 720], [-952, 720]], upw: 3, stairs: 1 }].concat(tr, [{ t: 'row', a: [-1100, 600], b: [-1100, 840], kind: 'palm', gap: 24, h: 8, r: 2.4 }, { t: 'lmglow', at: [-960, 720], r: 8, y: 0.15 + hillY(UM, -960, 720) + 2.6, n: 8, size: 3, c: [255, 214, 150] }, { t: 'sail', at: [-1200, 700], ax: 'z' }, { t: 'sail', at: [-1240, 800], ax: 'z' }]),
        paths: [[-852, 720, -856, 720]], pw: 0, hub: [-856, 720], pos: [-960, 720], top: 30, spots: [[-952, 720], [-856, 720]], gates: [['E', 720, -856, 720]] } },
      { id: 'kencho', type: 'scene', rect: [-420, 20, -280, 160], scene: { ground: 'plaza',
        items: [{ t: 'box', q: [-402, 72, -332, 142], y1: 60, o: { st: 'office', cl: 'office', c: [206, 204, 198], seed: 3 } }, { t: 'box', q: [-390, 84, -344, 130], y0: 60, y1: 68, o: { st: 'office', cl: 'office', c: [206, 204, 198], seed: 5, noMap: true }, keep: false }, { t: 'rail', a: [-408, 46], b: [-292, 46], y: 12, cars: 2, c: [226, 80, 62], pos: 0.5 },
          { t: 'box', q: [-372, 40, -330, 52], y0: 12.4, y1: 17, o: { c: [236, 236, 232], cr: [200, 204, 208], noMap: true }, keep: false }, shisa(-316, 64), shisa(-304, 64), { t: 'row', a: [-320, 80], b: [-320, 140], kind: 'palm', gap: 14, h: 8, r: 2.4 }, { t: 'row', a: [-300, 80], b: [-300, 140], bench: 1, bx: 1, gap: 20 }],
        paths: [[-310, 34, -310, 62]], pw: 0, hub: [-310, 62], pos: [-350, 46], top: 60, spots: [[-310, 62]], gates: [['N', -310, -310, 62]] } },
      { id: 'museum', type: 'scene', rect: [-140, -680, 140, -400], scene: {
        items: [{ t: 'box', q: [-60, -604, 80, -510], y0: 0.15, y1: 0.9, o: { c: LS, cr: [226, 220, 204], noMap: true }, keep: false }, { t: 'ramp', q: [-30, -510, 14, -503], ya: 0.9, yb: 0.15, c: [226, 220, 204] },
          { t: 'frust', at: [10, -556], a: [62, 40], b: [55, 33], y0: 0.9, y1: 18, o: { c: [238, 235, 226], st: 'plain', cr: [240, 237, 228] } }, { t: 'frust', at: [34, -566], a: [30, 20], b: [27, 17], y0: 18, y1: 25, o: { c: [246, 243, 234], st: 'plain', cr: [236, 232, 222], noMap: true } },
          { t: 'frust', at: [-28, -548], a: [14, 14], b: [12.5, 12.5], y0: 18, y1: 21.5, o: { c: [246, 243, 234], st: 'plain', cr: [236, 232, 222], noMap: true } },
          { t: 'box', q: [-28, -520, 12, -511], y0: 0.9, y1: 9.4, o: { c: [246, 243, 234], cr: [236, 232, 222], noMap: true }, keep: false }, { t: 'box', q: [-25, -511.1, 9, -510.8], y0: 0.9, y1: 8.2, o: { c: [52, 58, 66], st: 'curtain', noMap: true }, keep: false },
          { t: 'beam', a: [-49.6, 6.5, -517.7], b: [69.6, 6.5, -517.7], w: 0.5, c: [250, 248, 242] }, { t: 'beam', a: [-47.4, 12, -520], b: [67.4, 12, -520], w: 0.5, c: [250, 248, 242] },
          { t: 'row', a: [-120, -478], b: [120, -478], kind: 'palm', gap: 20, h: 8.4, r: 2.6 }, shisa(-36, -505), shisa(20, -505),
          { t: 'hall', q: [86, -470, 112, -452], o: { h: 3.2, c: [150, 118, 88], rc: RT, base: [0.4, 0.3], bay: 4 } }, { t: 'box', q: [90, -446.5, 108, -445.5], y1: 1.7, o: { c: LS, st: 'stone', noMap: true }, keep: false },
          { t: 'box', q: [58.2, -463.8, 61.8, -460.2], y0: 2.4, y1: 3.5, o: { c: [140, 112, 84], noMap: true } }, { t: 'lathe', at: [60, -462], prof: [[3.6, 3.3], [0.05, 6.6]], seg: 4, o: { c: [156, 134, 96] } },
          { t: 'disc', at: [70, -434], r: 12, rz: 6, c: [124, 164, 108] }, { t: 'lmglow', at: [10, -556], r: 66, y: 3, n: 10, size: 6, c: [255, 236, 200] }]
          .concat([[58.5, -463.5], [61.5, -463.5], [58.5, -460.5], [61.5, -460.5]].map(function (pp) { return { t: 'box', q: [pp[0] - 0.2, pp[1] - 0.2, pp[0] + 0.2, pp[1] + 0.2], y1: 2.4, o: { c: [120, 96, 72], noMap: true }, keep: false }; }),
            [0, 1, 2, 3, 4, 5, 6].map(function (i) { return { t: 'lathe', at: [62 + i * 2.8, -434 + (i % 2) * 2.4 - 1.2], prof: [[0.9, 0.2], [1.1, 0.8], [0.6, 1.3], [0.05, 1.4]], seg: 7, o: { c: [[214, 70, 80], [240, 196, 90], [226, 110, 120]][i % 3] }, keep: false }; }),
            (function () { var o = [], x, z; for (x = -48; x <= 68; x += 4) if (x < -30 || x > 14) o.push({ t: 'beam', a: [x, 1, -515.4], b: [10 + (x - 10) * 0.89, 17.7, -522.2], w: 0.9, c: [250, 248, 242] });   // 南面的直條格柵（跟著牆往裡斜）
              for (z = -592; z <= -520; z += 4) o.push({ t: 'beam', a: [72.6, 1, z], b: [65.6, 17.7, -556 + (z + 556) * 0.83], w: 0.9, c: [250, 248, 242] }, { t: 'beam', a: [-52.6, 1, z], b: [-45.6, 17.7, -556 + (z + 556) * 0.83], w: 0.9, c: [250, 248, 242] });
              for (x = -40; x <= 60; x += 20) o.push({ t: 'glow', at: [x, -512], y: 2, size: 5, c: [255, 236, 200] }); return o; })(),
            jpWallPts([[24, -498], [44, -492], [62, -490], [80, -494], [96, -502], [110, -512]], 2.6, 1.6, { c: LS, cr: [200, 192, 172], st: 'stone', noMap: true }), jpWallPts([[-36, -506], [-52, -498], [-70, -496], [-90, -502], [-104, -512]], 2.6, 1.6, { c: LS, cr: [200, 192, 172], st: 'stone', noMap: true })),
        paths: [[-80, -414, -80, -460], [-80, -460, -10, -500]], pw: 3, hub: [-80, -460], pos: [10, -556], top: 18, spots: [[-10, -500], [-80, -460]], gates: [['S', -80, -80, -460]], trees: { n: 60, kinds: ['banyan', 'palm', null] } } });
    naha.pois.push(
      { id: 'shikinaen', n: '池邊的王家庭園', short: '王家庭園', k: 'park', zone: 'shikinaen', h: [9, 17.5], c: 30, tags: ['quiet', 'walk', 'history'], desc: '繞著池子走的庭園：紅瓦的御殿、池中黑瓦的六角堂，一座小石橋通過去。' },
      { id: 'tsuboya', n: '陶器街的登窯', short: '陶器街', k: 'landmark', zone: 'tsuboya', h: [10, 18], tags: ['history', 'local', 'shop'], desc: '一格比一格高的紅磚老窯，上面的紅瓦棚頂也跟著一段一段升高；石板路邊是矮石牆、陶器店和擺滿陶壺的架子。' },
      { id: 'umikaji', n: '海邊的白色露台', short: '白色露台', k: 'view', zone: 'umikaji', h: [0, 24], tags: ['view', 'walk', 'cute'], desc: '小山面海的那一側排著五階白色小店，每一階前面一條步道、幾把陽傘，三道階梯通到山頂；傍晚整片被夕陽染成橘色。' },
      { id: 'kencho', n: '縣廳前・單軌電車', short: '縣廳前', k: 'landmark', zone: 'kencho', tags: ['view'], desc: '大街的西頭，電車在頭頂的單軌上開過去。' },
      { id: 'museum', n: '白色的博物館', k: 'landmark', zone: 'museum', h: [9, 18], c: 40, tags: ['art', 'quiet'], desc: '像一座白色城塞的博物館，牆面往裡收、外面一排直條的白色格柵；草地上有一棟紅瓦老屋和一座高腳穀倉。' },
      { id: 'ishidatami', n: '王城下的石疊道', short: '石疊道', k: 'view', lp: [520, -178], zone: 'shuri', h: [0, 24], tags: ['walk', 'history', 'quiet'], desc: '石板鋪的老路，一邊是紅瓦白牆的屋子，抬頭就是城牆。' });
    naha.plan.views = ['shuri', 'naminoue', 'shikinaen', 'umikaji', 'fukushuen'];
    naha.admin[0] = ['首里', '紅色王城、守禮門、龍潭、石疊道', 190, ['紅色王城', '守禮門', '石疊道']];
    naha.admin[2] = ['壺屋', '紅瓦屋頂、陶器街的登窯', 90, ['紅瓦的巷子', '陶器街']];
    naha.admin.push(['真地', '王家庭園', 60, ['王家庭園']], ['新都心', '白色的博物館', 50, ['博物館']], ['瀨長', '海邊的白色露台', 60, ['白色露台']]);
  })();

  var WORLD = [
    { id: 'china', name: '中國', en: 'CHINA',
      /* ll＝經緯度（區域地圖上的落點）、lb＝名字放在點的哪一邊（r 右、l 左、t 上、b 下）、tag＝企劃裡寫的場景特色。ready＝城市已經建好（cities 裡要有同名的定義） */
      cities: [
        { id: 'shanghai', name: '上海', ready: true, ll: [121.47, 31.23], lb: 'r', tag: '外灘、弄堂、梧桐街道、陸家嘴高樓' },
        { id: 'beijing', name: '北京', ready: true, ll: [116.40, 39.90], lb: 'l', tag: '中軸線、宮殿、胡同、現代商業街區' },
        { id: 'guangzhou', name: '廣州', ready: true, ll: [113.26, 23.13], lb: 't', tag: '騎樓老街、珠江、花市、現代高塔' },
        { id: 'shenzhen', name: '深圳', ready: true, ll: [114.06, 22.54], lb: 'b', tag: '科技園區、玻璃高樓、海濱公園' },
        { id: 'hangzhou', name: '杭州', ready: true, ll: [120.15, 30.27], lb: 'b', tag: '西湖、石橋、柳樹、茶山、遊船' },
        { id: 'suzhou', name: '蘇州', ready: true, ll: [120.58, 31.30], lb: 't', tag: '白牆黛瓦、水巷、古典園林' },
        { id: 'chengdu', name: '成都', ready: true, ll: [104.07, 30.57], lb: 't', tag: '茶館、竹林、寬窄巷子、熊貓園區' },
        { id: 'chongqing', name: '重慶', ready: true, ll: [106.55, 29.56], lb: 'b', tag: '多層道路、山城階梯、穿樓列車、江岸夜景' },
        { id: 'xian', name: '西安', ready: true, ll: [108.94, 34.34], lb: 't', tag: '古城牆、鐘鼓樓、唐風街道' },
        { id: 'nanjing', name: '南京', ready: true, ll: [118.80, 32.06], lb: 'l', tag: '梧桐大道、古城門、秦淮河' },
        { id: 'qingdao', name: '青島', ready: true, ll: [120.38, 36.07], lb: 'r', tag: '紅瓦屋頂、海岸坡道、歐式建築' },
        { id: 'harbin', name: '哈爾濱', ready: true, ll: [126.53, 45.80], lb: 'l', tag: '俄式建築、冰雕廣場、雪地街道' }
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
    { id: 'japan', name: '日本', en: 'JAPAN',
      cities: [
        { id: 'tokyo', name: '東京', ready: true, ll: [139.76, 35.68], lb: 'r', tag: '皇居、雷門、十字路口、鐵塔、電線桿小巷' },
        { id: 'kyoto', name: '京都', ready: true, ll: [135.77, 35.01], lb: 'tl', tag: '鳥居、町家、寺院、竹林、鴨川' },
        { id: 'osaka', name: '大阪', ready: true, ll: [135.50, 34.69], lb: 'b', tag: '道頓堀、城、通天閣、商店街' },
        { id: 'nara', name: '奈良', ready: true, ll: [135.83, 34.69], lb: 'r', tag: '鹿、大佛殿、五重塔、草山' },
        { id: 'nagoya', name: '名古屋', ready: true, ll: [136.91, 35.18], lb: 't', tag: '城、電視塔、大須商店街' },
        { id: 'sapporo', name: '札幌', ready: true, ll: [141.35, 43.06], lb: 'r', tag: '大通公園、鐘樓、雪祭、啤酒園' },
        { id: 'fukuoka', name: '福岡', ready: true, ll: [130.40, 33.59], lb: 'l', tag: '屋台、運河、塔、海邊' },
        { id: 'kamakura', name: '鎌倉', ready: true, ll: [139.55, 35.32], lb: 'b', tag: '大佛、海邊電車、小町通、竹寺' },
        { id: 'yokohama', name: '橫濱', ready: true, ll: [139.64, 35.44], lb: 'l', tag: '港未來、摩天輪、紅磚倉庫、中華街' },
        { id: 'kobe', name: '神戶', ready: true, ll: [135.19, 34.69], lb: 'l', tag: '港塔、異人館、坡道、中華街' },
        { id: 'sendai', name: '仙台', ready: true, ll: [140.87, 38.27], lb: 'r', tag: '櫸樹大道、城跡、商店街' },
        { id: 'naha', name: '那霸', ready: true, ll: [127.68, 26.21], lb: 'r', tag: '紅瓦、石牆、國際通、海' }
      ],
      /* 底圖：四個大島和沖繩本島的輪廓，手描的簡化折線 */
      map: { view: [126.5, 146.5, 25.2, 46.2],
        land: [[140.9, 41.5], [141.45, 41.4], [141.6, 40.5], [142.0, 39.6], [141.8, 39.0], [141.5, 38.3], [141.0, 38.2], [141.0, 37.0], [140.7, 36.4], [140.85, 35.7], [140.4, 35.2], [139.9, 34.9], [139.8, 35.3], [140.1, 35.6], [139.8, 35.6], [139.65, 35.15], [139.15, 35.25], [138.85, 34.6], [138.75, 35.1], [138.3, 34.75], [137.7, 34.65], [137.0, 34.6], [136.9, 35.05], [136.55, 34.7], [136.9, 34.25], [136.2, 34.0], [135.75, 33.45], [135.3, 33.75], [135.15, 34.2], [135.4, 34.65], [134.7, 34.75], [133.95, 34.5], [133.3, 34.4], [132.45, 34.3], [132.1, 33.95], [130.95, 33.95], [131.2, 34.4], [132.1, 34.9], [132.65, 35.45], [133.3, 35.55], [134.2, 35.55], [135.2, 35.75], [136.05, 35.65], [136.1, 36.2], [136.65, 36.65], [136.75, 37.3], [137.35, 37.5], [137.0, 37.0], [137.3, 36.75], [138.2, 37.15], [139.05, 37.95], [139.75, 38.8], [140.05, 39.75], [139.75, 39.95], [140.0, 40.3], [139.9, 40.7], [140.35, 41.25], [140.75, 40.85], [141.15, 41.15]],
        isles: [
          [[140.1, 41.45], [140.75, 41.75], [141.2, 41.8], [141.0, 42.3], [141.6, 42.6], [143.25, 41.95], [144.4, 42.95], [145.6, 43.35], [145.3, 44.3], [144.3, 44.0], [143.35, 44.35], [141.95, 45.5], [141.65, 45.3], [141.65, 43.95], [141.3, 43.2], [140.5, 43.35], [140.2, 42.8], [139.85, 42.45], [140.1, 41.9]],
          [[130.9, 33.9], [131.7, 33.65], [131.65, 33.25], [131.95, 32.95], [131.7, 32.6], [131.45, 31.9], [131.35, 31.35], [130.65, 31.0], [130.55, 31.6], [130.25, 31.25], [130.2, 32.0], [130.6, 32.75], [129.85, 32.75], [129.6, 33.3], [129.95, 33.5], [130.4, 33.6]],
          [[133.0, 34.1], [132.7, 33.85], [132.0, 33.35], [132.5, 33.15], [133.0, 32.75], [133.55, 33.5], [134.2, 33.25], [134.75, 33.85], [134.6, 34.25], [134.05, 34.35]],
          [[127.65, 26.1], [127.85, 26.45], [128.3, 26.85], [128.2, 26.6], [127.85, 26.2]]
        ], rivers: [] } },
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

  var api = { PALETTE: PALETTE, SEASONS: SEASONS, cities: { shanghai: shanghai, beijing: beijing, guangzhou: guangzhou, shenzhen: shenzhen, hangzhou: hangzhou, suzhou: suzhou, nanjing: nanjing, xian: xian, chengdu: chengdu, qingdao: qingdao, harbin: harbin, chongqing: chongqing, tokyo: tokyo, kyoto: kyoto, osaka: osaka, nara: nara, yokohama: yokohama, kamakura: kamakura, kobe: kobe, nagoya: nagoya, sapporo: sapporo, fukuoka: fukuoka, sendai: sendai, naha: naha }, WORLD: WORLD, sun: sun, dayOfYear: dayOfYear, seasonOf: seasonOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WanderData = api;
})(typeof window !== 'undefined' ? window : globalThis);
