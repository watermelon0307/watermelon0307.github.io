/* 餘溫・世界大富翁 — 三個世界的資料（os/tycoon-data.js）
 *
 * 純資料＋棋盤排列，沒有任何畫面或規則判斷。瀏覽器是 window.TycoonData；Node 可以 require（tools/tycoon-test 用）。
 * 棋盤排列 layout() 與改版前 os/Tycoon.html 完全相同（同樣的種子、同樣的演算法），所以舊存檔裡的格子編號照樣對得上。
 *
 *   TycoonData.LIST / byKey          三個世界：rose 薔薇夜宴 88 格、ocean 深海夢遊 96 格、neon 新霓市 168 格（共 16 個行政區）
 *   每個世界：{ key, name, n, districts[], board[]（layout 的結果）, levels[], trans, transFee, items[], landmarks[], ... }
 *   TYPE / LV / ITEMS / ANTIQUES / CREATURES / JOBS / IND / DECKS / MYSTERY / TIDE_EVENTS / BIZ_EVENTS / TIDES
 *   GOODS（三界連動的跨界商品）、GOALS（各世界可選的勝利條件）、HIDDEN（條件觸發的隱藏事件）、CITY（新霓市七項城市指數）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TycoonData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const seeded = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const TYPE = {
    land: { name: '土地' }, go: { name: '起點', icon: 'g-go' }, rest: { name: '休息', icon: 'g-rest' }, trans: { name: '交通', icon: 'g-trans' },
    shop: { name: '商店', icon: 'g-shop' }, fate: { name: '命運卡', icon: 'g-fate' }, func: { name: '功能卡', icon: 'g-card' },
    antique: { name: '古董收藏', icon: 'g-antique' }, mystery: { name: '神秘事件', icon: 'g-mystery' }, auction: { name: '拍賣', icon: 'g-auction' }, puzzle: { name: '解謎', icon: 'g-puzzle' },
    explore: { name: '海洋探索', icon: 'g-explore' }, tide: { name: '潮汐事件', icon: 'g-tide' }, eco: { name: '生態任務', icon: 'g-eco' },
    job: { name: '職業工作', icon: 'g-job' }, biz: { name: '商業事件', icon: 'g-biz' }, public: { name: '公共建設', icon: 'g-public' }, xplore: { name: '特殊探索', icon: 'g-xplore' }, gate: { name: '區域入口', icon: 'g-gate' },
  };
  // lay out a loop: corners first, then each district's lands with its share of special tiles spread between them
  function layout(def) {
    const N = def.n, D = def.districts.length, R = seeded(def.seed), per = N / D;
    const slots = Array(N).fill(null);
    const corners = [0, N / 4, N / 2, 3 * N / 4];
    slots[0] = { t: 'go' }; corners.slice(1).forEach((c) => { slots[c] = { t: 'rest' }; });
    const distOf = (i) => Math.min(D - 1, Math.floor(i / per));
    if (def.gates) for (let d = 1; d < D && d <= def.gates; d++) { let i = Math.round(d * per); while (slots[i]) i++; slots[i] = { t: 'gate' }; }
    const free = Array.from({ length: D }, () => []);
    slots.forEach((s, i) => { if (!s) free[distOf(i)].push(i); });
    const need = free.map((f, d) => f.length - def.districts[d].lands.length);
    const pool = [];
    for (const [t, c] of def.specials) for (let k = 0; k < c; k++) pool.push(t);
    // deal specials round-robin so every district gets a mix
    const bins = Array.from({ length: D }, () => []);
    let d = 0;
    for (const t of pool) { let tries = 0; while (bins[d].length >= need[d] && tries++ < D) d = (d + 1) % D; bins[d].push(t); d = (d + 1) % D; }
    for (let k = 0; k < D; k++) {
      const f = free[k], lands = def.districts[k].lands.slice(), sp = bins[k].sort(() => R() - 0.5);
      const T = f.length, marks = new Set();
      sp.forEach((_, j) => { let at = Math.min(T - 1, Math.floor((j + 0.5) * T / sp.length)); while (marks.has(at)) at = (at + 1) % T; marks.add(at); });
      let li = 0, si = 0;
      f.forEach((slot, j) => {
        if (marks.has(j) && si < sp.length) slots[slot] = { t: sp[si++] };
        else if (li < lands.length) { const k2 = li++; slots[slot] = { t: 'land', name: lands[k2], k: k2 }; }
        else slots[slot] = { t: sp[si++] || 'rest' };
      });
    }
    return slots.map((s, i) => {
      const dd = distOf(i), dist = def.districts[dd];
      const o = Object.assign({ i, d: dd }, s);
      if (s.t === 'land') { o.price = Math.round((dist.price + s.k * dist.step) / 100) * 100; o.base = Math.round(o.price * 0.12 / 10) * 10; o.ind = dist.ind || null; }
      else o.name = s.t === 'go' ? '起點' : TYPE[s.t].name;
      return o;
    });
  }
  const LV = [1, 3, 8, 16, 24, 32];

  const ROSE = {
    key: 'rose', name: '薔薇夜宴', en: 'ROSE NOCTURNE', n: 88, tag: '古董收藏・神秘解謎', line: '當古老的鐘聲響起，整座城市將揭開另一副面孔。',
    colors: ['#171218', '#591F35', '#A66A80', '#B49A69', '#EBE0D0'], cash: 50000, go: 6000, seed: 1188, deck: 'fate',
    levels: ['空地', '小屋', '洋房', '宅邸', '莊園', '藝術地標'],
    districts: [
      { name: '薔薇劇院區', color: '#A33B5C', price: 3200, step: 180, icon: 'g-mask', lands: ['皇家歌劇院', '古典音樂廳', '戲服工作室', '面具商店', '芭蕾舞學院', '劇院咖啡館', '音樂盒工坊', '絲絨布料店'] },
      { name: '古董鐘樓區', color: '#B49A69', price: 4600, step: 200, icon: 'g-clock', lands: ['古董家具店', '鐘錶工坊', '珍本書店', '古董拍賣行', '瓷器收藏館', '珠寶工坊', '留聲機商店', '舊貨市場'] },
      { name: '永夜玫瑰莊園', color: '#7A3E66', price: 6200, step: 240, icon: 'g-rose', lands: ['薔薇溫室', '貴族莊園', '玫瑰迷宮', '白色百合花房', '香水工坊', '古堡旅館', '玻璃茶室', '中央噴泉'] },
      { name: '午夜美術館區', color: '#5B4A7A', price: 8200, step: 300, icon: 'g-frame', lands: ['神秘美術館', '雕塑展館', '畫室', '肖像修復室', '私人收藏室', '藝術圖書館', '地下展覽館', '藝術品交易所'] },
    ],
    specials: [['antique', 12], ['mystery', 12], ['fate', 8], ['shop', 4], ['auction', 4], ['puzzle', 8], ['trans', 4]],
    trans: '馬車', transFee: 800,
    items: ['watch', 'appraise', 'key', 'invite', 'contract', 'masque', 'free'],
  };
  const OCEAN = {
    key: 'ocean', name: '深海夢遊', en: 'OCEAN DREAM', n: 96, tag: '海洋探索・觀光經營', line: '沉入海面以下，在流動的光影中建立一座海底城市。',
    colors: ['#102333', '#235B83', '#75C9CE', '#B6B9EB', '#E6F5F6'], cash: 50000, go: 6000, seed: 9696, deck: 'func',
    levels: ['海域', '觀景艙', '水晶艙', '珍珠館', '穹頂館', '海底地標'],
    districts: [
      { name: '潮汐中央站', color: '#3E8FC4', price: 3000, step: 160, icon: 'g-train', lands: ['海底列車總站', '旅客中心', '觀光商店', '水下交通公司', '透明隧道', '潛水觀光中心'] },
      { name: '水母花園', color: '#8E8BE0', price: 4200, step: 180, icon: 'g-jelly', lands: ['水母觀察館', '生態展示中心', '發光植物園', '海洋藝術館', '氣泡咖啡館', '水下攝影館'] },
      { name: '水晶宮殿', color: '#75C9CE', price: 5600, step: 220, icon: 'g-crystal', lands: ['水晶皇宮', '珍珠酒店', '海底歌劇院', '水晶珠寶店', '夢幻展覽館', '海洋音樂廳'] },
      { name: '珊瑚商業街', color: '#F08A9B', price: 7000, step: 260, icon: 'g-coral', lands: ['貝殼飾品店', '海洋甜品店', '珍珠精品店', '珊瑚商場', '水晶工作室', '海底紀念品商店'] },
      { name: '深藍探索區', color: '#2F5FA8', price: 8600, step: 300, icon: 'g-explore', lands: ['海洋研究所', '深海觀察站', '古代遺跡', '水下探測中心', '海洋標本館', '探索者基地'] },
      { name: '珍珠度假灣', color: '#E8C98A', price: 10500, step: 360, icon: 'g-pearl', lands: ['海景旅館', '水下餐廳', '珍珠度假村', '海洋主題樂園', '觀光郵輪港', '海底療癒花園'] },
    ],
    specials: [['explore', 18], ['tide', 12], ['func', 8], ['trans', 8], ['shop', 4], ['eco', 6]],
    trans: '海底列車', transFee: 700,
    items: ['forecast', 'permit', 'amulet', 'compass', 'free', 'ticket'],
  };
  const NEON = {
    key: 'neon', name: '新霓市', en: 'NEON CITY', n: 168, tag: '企業經營・城市競爭', line: '從一間小店開始，建立橫跨整座城市的商業帝國。',
    colors: ['#101522', '#202D49', '#497BD8', '#8B72DA', '#DE83BC'], cash: 50000, go: 10000, seed: 1680, deck: 'func', gates: 5,
    levels: ['LV.1 路邊攤位', 'LV.2 獨立店鋪', 'LV.3 旗艦店', 'LV.4 生產工廠', 'LV.5 品牌總部', 'LV.6 商業集團'],
    districts: [
      { name: '霓虹中心區', color: '#497BD8', price: 11000, step: 300, ind: 'biz', icon: 'g-tower', lands: ['金融中心', '百貨商城', '市政府', '企業總部', '商務中心', '高級酒店', '設計品牌', '智慧辦公大樓', '國際會展中心', '商業交易所'] },
      { name: '舊巷市集區', color: '#E9A23B', price: 4000, step: 150, ind: 'food', icon: 'g-cup', lands: ['星月公寓', '便利商店', '奶茶店', '家庭餐廳', '同人周邊店', '二手商店', '甜品工坊', '花店', '夜市', '寵物用品店'] },
      { name: '星港娛樂區', color: '#DE83BC', price: 7000, step: 220, ind: 'ent', icon: 'g-star', lands: ['經紀公司', '練習生學院', '錄音室', '演唱會場', '霓虹影城', '時尚設計中心', '攝影棚', '直播基地', '遊戲中心', '同人文化街'] },
      { name: '瀾核科技區', color: '#5BC8E8', price: 9000, step: 260, ind: 'tech', icon: 'g-chip', lands: ['AI 研究所', '機器人工坊', '遊戲工作室', '智慧科技公司', '虛擬現實中心', '電子產品商城', '資料中心', '創客空間', '科技博物館', '研發基地'] },
      { name: '地下灰線區', color: '#8B72DA', price: 5200, step: 180, ind: 'art', icon: 'g-note', lands: ['地下商業街', '復古電玩館', '二手電子市場', '地下藝術展', '獨立音樂工作室', '特殊收藏店', '修理工坊', '解謎俱樂部', '地下劇院', '隱藏咖啡館'] },
      { name: '海堤濱海區', color: '#4FD1A6', price: 7800, step: 240, ind: 'tour', icon: 'g-wheel', lands: ['濱海公寓', '海景酒店', '觀光港口', '海岸遊樂園', '摩天輪', '水族館', '海邊咖啡館', '露天音樂廣場', '海景餐廳', '郵輪碼頭'] },
    ],
    specials: [['job', 18], ['biz', 18], ['func', 18], ['trans', 12], ['shop', 12], ['public', 12], ['xplore', 6], ['rest', 3]],
    trans: '電車', transFee: 1000,
    items: ['franchise', 'ad', 'metro', 'taxfree', 'remote', 'headhunt', 'free'],
  };
  const LIST = [ROSE, OCEAN, NEON];
  LIST.forEach((w) => { w.board = layout(w); });

  // item cards (held in hand, max 4)
  const ITEMS = {
    free: { name: '免租卡', kind: 'free', price: 3000, text: '下一次要付過路費時自動抵銷。' },
    watch: { name: '鐘樓懷錶', kind: 'ctrl', price: 4000, text: '擲骰前使用：指定這次要走的步數（2–12）。' },
    remote: { name: '遙控晶片', kind: 'ctrl', price: 4000, text: '擲骰前使用：指定這次要走的步數（2–12）。' },
    compass: { name: '水晶羅盤', kind: 'ctrl', price: 4000, text: '擲骰前使用：指定這次要走的步數（2–12）。' },
    appraise: { name: '古董鑑定書', kind: 'appraise', price: 2500, text: '免費鑑定一件未鑑定的古董。' },
    key: { name: '黃銅鑰匙', kind: 'antique', price: 5000, text: '開啟神秘房間，得到一件古董。' },
    invite: { name: '午夜邀請函', kind: 'antique', rare: true, price: 7000, text: '進入隱藏展覽館，得到一件稀有古董。' },
    contract: { name: '薔薇契約', kind: 'boost', d: 2, mult: 1.5, rounds: 5, price: 5000, text: '你在永夜玫瑰莊園的地，過路費 ×1.5，持續 5 輪。' },
    masque: { name: '假面舞會', kind: 'steal', pct: 0.03, price: 5000, text: '每位對手交給你 3% 現金。' },
    forecast: { name: '潮汐預報', kind: 'tide', price: 3000, text: '指定下一輪的潮汐。' },
    permit: { name: '潛水許可證', kind: 'rare', price: 3500, text: '下一次海洋探索必定遇到稀有生物。' },
    amulet: { name: '珍珠護符', kind: 'free', price: 3000, text: '下一次要付過路費時自動抵銷。' },
    ticket: { name: '海底列車票', kind: 'pass', rounds: 4, price: 2500, text: '4 輪內搭乘海底列車免費。' },
    franchise: { name: '加盟合約', kind: 'upgrade', price: 6000, text: '選一間你的企業，免費升一級。' },
    ad: { name: '廣告投放', kind: 'boost', d: 'own', mult: 1.6, rounds: 3, price: 5000, text: '你投資最多的行政區，過路費 ×1.6，持續 3 輪。' },
    metro: { name: '地鐵月票', kind: 'pass', rounds: 5, price: 2500, text: '5 輪內搭電車免費。' },
    taxfree: { name: '稅務減免', kind: 'free', price: 3000, text: '下一次要付過路費時自動抵銷。' },
    headhunt: { name: '獵頭邀約', kind: 'jobup', price: 3500, text: '職業等級 +1（沒有職業時直接得到一份）。' },
  };

  // 薔薇夜宴 antiques: six series of four
  const ANTIQUES = [];
  [['瓷偶', ['牧羊少女瓷偶', '芭蕾舞者瓷偶', '天使瓷偶', '玫瑰淑女瓷偶'], 2600],
    ['懷錶', ['黃銅懷錶', '琺瑯懷錶', '月相懷錶', '皇家懷錶'], 3200],
    ['音樂盒', ['薔薇音樂盒', '旋轉木馬音樂盒', '天鵝湖音樂盒', '星空音樂盒'], 3000],
    ['香水瓶', ['水晶香水瓶', '鳶尾香水瓶', '黑玫瑰香水瓶', '月光香水瓶'], 2800],
    ['珠寶', ['浮雕胸針', '珍珠項鍊', '石榴石戒指', '哥德十字墜'], 4200],
    ['古籍', ['手抄樂譜', '珍本童話', '煉金術手稿', '劇院節目冊'], 3600]].forEach(([s, names, v], si) => names.forEach((n, k) => ANTIQUES.push({ id: si * 4 + k, s: si, series: s, name: n, val: Math.round(v * (1 + k * 0.35) / 100) * 100, r: k < 2 ? 1 : k < 3 ? 2 : 3 })));
  // 深海夢遊 creatures: six habitats of four
  const CREATURES = [];
  [['水母', ['燈籠水母', '月光水母', '彩虹櫛水母', '水晶水母']], ['珊瑚礁', ['小丑魚', '海葵蝦', '鸚鵡魚', '夢幻珊瑚']], ['深海', ['燈籠魚', '幽靈章魚', '吞噬鰻', '深海水晶']],
    ['珍珠灣', ['海馬', '珍珠貝', '綠蠵龜', '虹彩珍珠']], ['遺跡', ['石碑海星', '遺跡守護蟹', '沉船鸚鵡螺', '黃金海蛞蝓']], ['冰晶海', ['雪花海星', '白鯨寶寶', '冰晶海天使', '極光魟魚']]]
    .forEach(([h, names], hi) => names.forEach((n, k) => CREATURES.push({ id: hi * 4 + k, h: hi, hab: h, name: n, r: k < 2 ? 1 : k < 3 ? 2 : 3 })));
  // 新霓市 jobs
  const JOBS = [
    { name: '練習生', ind: 'ent', field: '韓娛產業' }, { name: '經紀人', ind: 'ent', field: '韓娛產業' }, { name: '插畫師', ind: 'biz', field: '設計產業' }, { name: '服裝設計師', ind: 'biz', field: '設計產業' },
    { name: '程式設計師', ind: 'tech', field: '科技產業' }, { name: 'AI 開發者', ind: 'tech', field: '科技產業' }, { name: '遊戲製作人', ind: 'tech', field: '科技產業' }, { name: '甜品師', ind: 'food', field: '餐飲產業' },
    { name: '咖啡師', ind: 'food', field: '餐飲產業' }, { name: '攝影師', ind: 'ent', field: '媒體產業' }, { name: '直播主', ind: 'ent', field: '媒體產業' }, { name: '品牌經理', ind: 'biz', field: '商業產業' },
    { name: '音樂家', ind: 'art', field: '藝術產業' }, { name: '藝術策展人', ind: 'art', field: '藝術產業' }, { name: '導遊', ind: 'tour', field: '服務產業' }, { name: '旅館管理員', ind: 'tour', field: '服務產業' },
  ];
  const IND = { biz: '商業', food: '餐飲', ent: '娛樂', tech: '科技', art: '地下文化', tour: '觀光' };
  // event cards: e = effect id + params, interpreted by the engine
  const DECKS = {
    rose: [
      { t: '劇院首演大成功，分紅', e: 'cash', n: 3000 }, { t: '在舊貨市場撿到寶，賣了', e: 'cash', n: 2000 }, { t: '燭台打翻，賠償絲絨布料', e: 'cash', n: -1500 },
      { t: '古堡旅館邀你住一晚，前進到古堡旅館', e: 'goto', name: '古堡旅館' }, { t: '鐘聲指引，前進到最近的馬車站', e: 'trans' }, { t: '迷路在玫瑰迷宮，後退 3 格', e: 'back', n: 3 },
      { t: '獲得黃銅鑰匙一把', e: 'item', id: 'key' }, { t: '獲得古董鑑定書', e: 'item', id: 'appraise' }, { t: '獲得鐘樓懷錶', e: 'item', id: 'watch' },
      { t: '舉辦沙龍，每位玩家付你 800', e: 'each', n: 800 }, { t: '捐助歌劇院修繕，付每位玩家 600', e: 'each', n: -600 }, { t: '莊園修繕：每級建築付 400', e: 'repair', n: 400 },
      { t: '神秘人送你一件古董', e: 'antique' }, { t: '回到起點，領取薪水', e: 'goto', i: 0 }, { t: '受邀參加假面舞會', e: 'item', id: 'masque' }, { t: '收到一封沒有署名的邀請函', e: 'item', id: 'invite' },
    ],
    ocean: [
      { t: '觀光季門票分紅', e: 'cash', n: 3000 }, { t: '撿到漂流的珍珠', e: 'cash', n: 1800 }, { t: '潛水裝備維修', e: 'cash', n: -1500 },
      { t: '搭上順流，前進到珍珠度假村', e: 'goto', name: '珍珠度假村' }, { t: '前進到最近的海底列車站', e: 'trans' }, { t: '逆流而上，後退 3 格', e: 'back', n: 3 },
      { t: '獲得潛水許可證', e: 'item', id: 'permit' }, { t: '獲得潮汐預報', e: 'item', id: 'forecast' }, { t: '獲得珍珠護符', e: 'item', id: 'amulet' },
      { t: '海洋音樂祭門票，每位玩家付你 800', e: 'each', n: 800 }, { t: '請大家吃海洋甜點，付每位玩家 600', e: 'each', n: -600 }, { t: '穹頂保養：每級建築付 400', e: 'repair', n: 400 },
      { t: '拍到一張珍貴的生物照片', e: 'creature' }, { t: '回到起點，領取薪水', e: 'goto', i: 0 }, { t: '海底列車故障，下一回合休息', e: 'skip' }, { t: '獲得水晶羅盤', e: 'item', id: 'compass' },
    ],
    neon: [
      { t: '投資的新創被收購', e: 'cash', n: 5000 }, { t: '直播意外爆紅，斗內進帳', e: 'cash', n: 2500 }, { t: '雨夜叫車加價', e: 'cash', n: -1500 },
      { t: '前進到摩天輪約會', e: 'goto', name: '摩天輪' }, { t: '前進到最近的電車站', e: 'trans' }, { t: '捷運坐過站，後退 3 格', e: 'back', n: 3 },
      { t: '獲得加盟合約', e: 'item', id: 'franchise' }, { t: '獲得廣告投放', e: 'item', id: 'ad' }, { t: '獲得遙控晶片', e: 'item', id: 'remote' },
      { t: '開幕派對，每位玩家付你 1000', e: 'each', n: 1000 }, { t: '請全辦公室喝奶茶，付每位玩家 800', e: 'each', n: -800 }, { t: '消防檢查：每級企業付 500', e: 'repair', n: 500 },
      { t: '獵頭打電話給你', e: 'item', id: 'headhunt' }, { t: '回到起點，領取薪水', e: 'goto', i: 0 }, { t: '加班到天亮，下一回合休息', e: 'skip' }, { t: '獲得地鐵月票', e: 'item', id: 'metro' },
    ],
  };
  const MYSTERY = [
    { t: '消失的肖像', d: '你找到一塊畫作碎片，交給美術館', e: 'portrait' }, { t: '第十三聲鐘響', d: '鐘樓機關打開，掉出一袋金幣', e: 'cash', n: 2500 },
    { t: '無名的邀請函', d: '有人在你口袋塞了一封邀請函', e: 'item', id: 'invite' }, { t: '玫瑰迷宮', d: '你在迷宮裡迷路了，下一回合休息', e: 'skip' },
    { t: '閉館後的美術館', d: '你在展間角落發現一件古董', e: 'antique' }, { t: '音樂盒的秘密', d: '持有音樂盒的人得到 5000', e: 'musicbox' },
    { t: '古董贗品事件', d: '你的一件未鑑定古董被揭開真面目', e: 'reveal' }, { t: '遺失的劇本', d: '每位玩家交給你一頁劇本費 600', e: 'each', n: 600 },
    { t: '神秘收藏家', d: '收藏家以 1.6 倍價格收購你最貴的古董', e: 'collector' }, { t: '薔薇夜宴', d: '盛大的夜宴開始，所有玩家各得 2000', e: 'all', n: 2000 },
  ];
  const TIDE_EVENTS = [
    { t: '水母遷徙季', d: '水母花園過路費 ×2，持續 3 輪', e: 'mod', tag: 'd:1', mult: 2, rounds: 3 }, { t: '珍珠慶典', d: '限定飾品熱賣，你得到 3000', e: 'cash', n: 3000 },
    { t: '海底遺跡發現', d: '你被帶往古代遺跡', e: 'goto', name: '古代遺跡' }, { t: '螢光珊瑚之夜', d: '本輪海洋探索的獎勵加倍', e: 'glow' },
    { t: '海洋音樂祭', d: '你辦了一場水下音樂會，每位玩家付你 700', e: 'each', n: 700 }, { t: '夢幻魚群', d: '所有玩家都拍到一種海洋生物', e: 'allcreature' },
    { t: '深海研究計畫', d: '你出資 2000 加入研究，生態指數 +15', e: 'eco', n: 2000, pts: 15 }, { t: '海底列車故障', d: '接下來 2 輪海底列車停駛', e: 'mod', tag: 'trans', mult: 0, rounds: 2 },
    { t: '海洋保育日', d: '全城一起保育，生態指數 +20', e: 'ecoall', pts: 20 }, { t: '水晶宮殿開放日', d: '水晶宮殿過路費 ×1.5，持續 3 輪', e: 'mod', tag: 'd:2', mult: 1.5, rounds: 3 },
  ];
  const BIZ_EVENTS = [
    { t: '年度偶像選秀', d: '娛樂產業過路費 ×1.5，持續 3 輪', e: 'mod', tag: 'ind:ent', mult: 1.5, rounds: 3 }, { t: '新品牌發布會', d: '商業產業過路費 ×1.4，持續 3 輪', e: 'mod', tag: 'ind:biz', mult: 1.4, rounds: 3 },
    { t: 'AI 科技博覽會', d: '科技產業過路費 ×1.5，持續 3 輪', e: 'mod', tag: 'ind:tech', mult: 1.5, rounds: 3 }, { t: '同人文化祭', d: '地下文化與娛樂過路費 ×1.3，持續 3 輪', e: 'mods', tags: ['ind:art', 'ind:ent'], mult: 1.3, rounds: 3 },
    { t: '全城甜品季', d: '餐飲產業過路費 ×1.6，持續 3 輪', e: 'mod', tag: 'ind:food', mult: 1.6, rounds: 3 }, { t: '地鐵新線開通', d: '接下來 3 輪搭電車免費', e: 'mod', tag: 'freetrans', mult: 1, rounds: 3 },
    { t: '濱海音樂節', d: '觀光產業過路費 ×1.5，持續 3 輪', e: 'mod', tag: 'ind:tour', mult: 1.5, rounds: 3 }, { t: '商業淡季', d: '全城過路費 ×0.8，持續 2 輪', e: 'mod', tag: 'all', mult: 0.8, rounds: 2 },
    { t: '城市更新計畫', d: '接下來 3 輪企業升級費用打七折', e: 'mod', tag: 'upcost', mult: 0.7, rounds: 3 }, { t: '獨立遊戲大展', d: '你的作品得獎，獲得 4000', e: 'cash', n: 4000 },
  ];
  const TIDES = [{ k: 'mid', name: '平潮', rent: 1 }, { k: 'high', name: '漲潮', rent: 1.25 }, { k: 'mid', name: '平潮', rent: 1 }, { k: 'low', name: '退潮', rent: 0.9 }];
  const byKey = { rose: ROSE, ocean: OCEAN, neon: NEON };
  // ── 這一版新增 ──────────────────────────────────────────────
  // 深海夢遊的三層海底：0 淺海（潮汐中央站、珍珠度假灣）、1 中層（水母花園、珊瑚商業街）、2 深海（水晶宮殿、深藍探索區）
  OCEAN.depth = [0, 1, 2, 1, 2, 0];
  OCEAN.layers = ['淺海層', '中層海域', '深海層'];
  // 新霓市的一天：每輪輪替（白天商業與科技好賺，夜晚娛樂、餐飲與地下文化好賺）
  NEON.dayParts = [
    { k: 'day', name: '白天', text: '商業與科技產業過路費 +10%', mods: { biz: 1.1, tech: 1.1 } },
    { k: 'dusk', name: '黃昏', text: '觀光產業過路費 +15%', mods: { tour: 1.15 } },
    { k: 'night', name: '夜晚', text: '娛樂 +20%、餐飲 +10%、地下文化 +15%', mods: { ent: 1.2, food: 1.1, art: 1.15 } },
    { k: 'dawn', name: '清晨', text: '城市慢慢醒來', mods: {} },
  ];
  // 七項城市指數：公共建設出資時選一項，3D 城市依指數從「起步」長到「繁榮」
  const CITY = [
    { k: 'traffic', name: '交通' }, { k: 'commerce', name: '商業' }, { k: 'culture', name: '文化' }, { k: 'tech', name: '科技' },
    { k: 'tourism', name: '觀光' }, { k: 'green', name: '綠化' }, { k: 'safety', name: '治安' },
  ];
  // 三界連動：每個世界的特產，帶到別的世界的商店賣，價格約 1.8 倍
  const GOODS = [
    { id: 'art', name: '古董藝術品', w: 'rose', price: 2400 }, { id: 'perfume', name: '薔薇香水', w: 'rose', price: 1600 },
    { id: 'pearl', name: '珍珠工藝品', w: 'ocean', price: 2000 }, { id: 'souvenir', name: '海洋觀光商品', w: 'ocean', price: 1400 },
    { id: 'gear', name: '智慧科技設備', w: 'neon', price: 2600 }, { id: 'media', name: '娛樂內容', w: 'neon', price: 1800 }, { id: 'brand', name: '品牌設計', w: 'neon', price: 2200 },
  ];
  // 勝利條件：時間到時依 metric 排名（同分比總資產）；有 instant 的，達成就直接獲勝
  const GOALS = {
    rose: [
      { k: 'wealth', name: '財富之王', text: '時間到時總資產最高；或只剩你沒破產。' },
      { k: 'collect', name: '古董收藏家', text: '最先集滿 3 套古董系列（展出中的真品也算），直接獲勝。', instant: 3 },
      { k: 'landmark', name: '藝術地標', text: '最先擁有 3 座最高級建築「藝術地標」，直接獲勝。', instant: 3 },
      { k: 'secret', name: '午夜的秘密', text: '解謎和午夜的神秘事件會留下線索，最先湊齊 6 條線索就揭開最終秘密。', instant: 6 },
    ],
    ocean: [
      { k: 'wealth', name: '觀光大亨', text: '時間到時總資產最高；或只剩你沒破產。' },
      { k: 'explore', name: '海洋探索家', text: '圖鑑最先記錄 16 種海洋生物，直接獲勝。', instant: 16 },
      { k: 'crystal', name: '水晶收藏家', text: '在深海層探索會找到水晶碎片，最先集滿 8 片直接獲勝。', instant: 8 },
      { k: 'eco', name: '生態城市建設者', text: '生態任務累計出資最先達到 $14,000，直接獲勝。', instant: 14000 },
    ],
    neon: [
      { k: 'wealth', name: '商業大亨', text: '時間到時總資產最高；或只剩你沒破產。' },
      { k: 'empire', name: '企業帝國', text: '旗下企業等級合計最先達到 18（LV.1 算 1 級），直接獲勝。', instant: 18 },
      { k: 'builder', name: '城市建設者', text: '最先出資 5 次公共建設、而且城市繁榮度到 4 級，直接獲勝。', instant: 5 },
    ],
    linked: [
      { k: 'wealth', name: '三界首富', text: '時間到時三個世界加起來的總資產最高。' },
      { k: 'tri', name: '三界地標', text: '最先在三個世界各擁有一座最高級建築，直接獲勝。', instant: 3 },
    ],
  };
  // 隱藏事件：條件成立才會出現（once：每局一次或每人一次）
  const HIDDEN = {
    roseBell: { w: 'rose', title: '第十三聲鐘響', text: '午夜的鐘樓多敲了一聲，暗門裡有一件稀有古董，還有一條線索。', once: 'player' },
    rosePortrait: { w: 'rose', title: '肖像歸位', text: '你展出的收藏讓失蹤的肖像回到美術館牆上，館方致贈 $8,000。', once: 'game' },
    roseFeast: { w: 'rose', title: '永夜薔薇宴', text: '整個行政區都是你的了。午夜的宴會為你而開：你得到 $10,000，其他人各得 $1,000。', once: 'game' },
    oceanGlow: { w: 'ocean', title: '螢光珊瑚之夜', text: '生態指數夠高又遇上漲潮，整片珊瑚亮了起來：這一輪海洋探索的獎勵加倍。', once: 'game' },
    oceanWhale: { w: 'ocean', title: '水晶鯨的歌', text: '退潮時的深海傳來低低的歌聲，水晶鯨留下兩片水晶碎片和 $5,000。', once: 'player' },
    oceanRuins: { w: 'ocean', title: '遺跡之門', text: '古代遺跡的石門為主人打開，一條祕密水道直通水晶宮殿，還找到一片水晶碎片。', once: 'player' },
    neonHeart: { w: 'neon', title: '城市之心', text: '繁榮度滿級，整座城市亮了起來。每一筆公共建設出資，市府回饋 $3,000。', once: 'game' },
    neonLegend: { w: 'neon', title: '傳奇企業', text: '全城第一間「商業集團」誕生，媒體搶著報導：品牌價值 +$10,000。', once: 'game' },
    neonGig: { w: 'neon', title: '深夜地下演出', text: '夜晚的灰線區，同行朋友拉你上台救場，演出大成功：$5,000。', once: 'player' },
  };
  // 3D 城市裡的大型地標：放在哪個行政區
  ROSE.landmarks = [{ k: 'theatre', d: 0, name: '皇家歌劇院' }, { k: 'clock', d: 1, name: '古董鐘樓' }, { k: 'manor', d: 2, name: '永夜玫瑰莊園' }, { k: 'gallery', d: 3, name: '神秘美術館' }, { k: 'fountain', d: 2, name: '中央噴泉' }];
  OCEAN.landmarks = [{ k: 'station', d: 0, name: '海底列車總站' }, { k: 'jelly', d: 1, name: '水母花園' }, { k: 'palace', d: 2, name: '水晶宮殿' }, { k: 'coral', d: 3, name: '珊瑚商業街' }, { k: 'lab', d: 4, name: '深海觀察站' }, { k: 'resort', d: 5, name: '珍珠度假村' }];
  NEON.landmarks = [{ k: 'tower', d: 0, name: '金融中心' }, { k: 'alley', d: 1, name: '星月公寓' }, { k: 'stage', d: 2, name: '演唱會場' }, { k: 'lab', d: 3, name: 'AI 研究所' }, { k: 'under', d: 4, name: '地下劇院' }, { k: 'wheel', d: 5, name: '摩天輪' }];
  ROSE.goodsShop = ['art', 'perfume']; OCEAN.goodsShop = ['pearl', 'souvenir']; NEON.goodsShop = ['gear', 'media', 'brand'];
  ROSE.hub = '薔薇轉運站'; OCEAN.hub = '潮汐轉運站'; NEON.hub = '霓虹轉運站';

  return { LIST, byKey, TYPE, LV, ITEMS, ANTIQUES, CREATURES, JOBS, IND, DECKS, MYSTERY, TIDE_EVENTS, BIZ_EVENTS, TIDES, layout, CITY, GOODS, GOALS, HIDDEN, seeded };
});
