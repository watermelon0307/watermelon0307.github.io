// 新霓市・交互引擎（模組 id：place）——住宅家具、公寓大堂、舊巷便利商店（購物、打工）、背包
// 規格與資料格式：docs/neon-city/place.md；模組接口：docs/neon-city/modules.md。
//   場所 Venue → 物件 Obj（12 種交互類型之一）→ 動作 Action。物件狀態一律由規則函式 R.state() 算，必定是 9 種之一。
//   改數值一律「一次」H.apply(fx, 'place')：時間＋扣款＋扣材料＋效果一起；成功才寫故事面板、記冷卻；失敗把 err 顯示給玩家、流程不前進。
//   模組進度只放 H.ext('place')（跟著存檔），裝置設定（輕鬆模式）放 H.opt('place.relax')。
//   規則（R）和資料（D）不碰畫面，Node 測試直接呼叫：tools/device-test/neon-place.test.js。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  var CAT = function () { return W.NeonCatalog; };

  // ================= 小工具 =================
  function cp(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hash(str) { var h = 2166136261 >>> 0; str = String(str); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(arr, r) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function nm(code) { var C = CAT(); return (C && C.name(code)) || code; }
  function each(o, f) { Object.keys(o || {}).forEach(function (k) { f(k, o[k]); }); }

  // ================= 1. 物品（place.*，加進共用物品目錄） =================
  var ITEMS = {
    'place.seed': { n: '花種子', cat: '園藝', p: 40, keep: 0, desc: '一小包混色花種子。種在陽台的花盆，每天澆一次水，澆滿三天就會開花。' },
    'place.fishfood': { n: '魚飼料', cat: '日用品', p: 35, keep: 0, desc: '一罐可以餵 10 次。水族箱的飼料用完時會自動開新的一罐。' },
    'place.dish.tomatoegg': { n: '番茄炒蛋', cat: '家常菜', p: 60, keep: 2, use: { food: 26, mood: 4, min: 10 }, desc: '在家用料理台做的，酸酸甜甜很下飯。' },
    'place.dish.soup': { n: '青菜豆腐湯', cat: '家常菜', p: 50, keep: 1, use: { food: 18, mood: 4, en: 2, min: 10 }, desc: '清淡的熱湯，冬天喝很暖。' },
    'place.dish.chicken': { n: '照燒雞腿飯', cat: '家常菜', p: 90, keep: 2, use: { food: 36, mood: 5, min: 15 }, desc: '醬汁收得剛好，飯會多吃一碗。' },
    'place.dish.udon': { n: '烏龍湯麵', cat: '家常菜', p: 70, keep: 1, use: { food: 30, mood: 4, min: 12 }, desc: '加了一顆半熟蛋的湯麵。' },
    'place.dish.pancake': { n: '香蕉鬆餅', cat: '家常菜', p: 60, keep: 2, use: { food: 20, mood: 6, min: 10 }, desc: '鬆鬆軟軟，香蕉烤過更甜。' },
    'place.dish.cookie': { n: '奶油餅乾', cat: '家常菜', p: 60, keep: 7, use: { food: 8, mood: 6, min: 5 }, desc: '烤箱剛出爐的餅乾，整間屋子都是奶油香。' },
    'place.dish.gratin': { n: '番茄起司烤吐司', cat: '家常菜', p: 60, keep: 1, use: { food: 22, mood: 5, min: 8 }, desc: '起司烤到牽絲，番茄的酸剛好解膩。' },
    'place.cvs.melonbun': { n: '哈密瓜麵包', cat: '零食', p: 35, keep: 2, use: { food: 14, mood: 3, min: 5 }, desc: '本週新品輪替的商品之一。外皮酥酥的。' },
    'place.cvs.yogurt': { n: '草莓優格', cat: '零食', p: 30, keep: 4, use: { food: 8, mood: 3, min: 3 }, desc: '本週新品輪替的商品之一。' },
    'place.cvs.sweetpotato': { n: '烤地瓜', cat: '便當熟食', p: 40, keep: 1, use: { food: 18, mood: 3, min: 8 }, desc: '本週新品輪替的商品之一。熱熱的，捧在手上很暖。' },
    'place.cvs.lemontea': { n: '檸檬紅茶', cat: '飲料', p: 25, keep: 0, use: { en: 2, mood: 2, min: 3 }, desc: '本週新品輪替的商品之一。' },
    'place.cvs.mochi': { n: '花生麻糬', cat: '零食', p: 30, keep: 3, use: { food: 10, mood: 3, min: 3 }, desc: '本週新品輪替的商品之一。' },
    'place.cvs.soymilk': { n: '無糖豆漿', cat: '飲料', p: 22, keep: 2, use: { food: 6, en: 3, min: 3 }, desc: '本週新品輪替的商品之一。' }
  };
  function addItems() { var C = CAT(); if (!C) return; each(ITEMS, function (k, v) { if (!C.get(k)) C.add(k, v); }); }

  // ================= 2. 交互類型、9 種狀態、共用表 =================
  var TYPES = { move: '移動', scene: '場景', furn: '家具', device: '設備', goods: '商品', npc: '人物', collect: '收藏', env: '環境', create: '創作', event: '事件', biz: '經營', puzzle: '謎題' };
  var STATES = { locked: ['未解鎖', 'off'], ready: ['可使用', 'ok'], busy: ['使用中', 'warn'], cool: ['冷卻中', 'warn'], taken: ['已被占用', 'warn'], lack: ['缺少材料', 'warn'], fix: ['需要維護', 'bad'], closed: ['暫停營業', 'off'], done: ['完成', 'ok'] };
  var ROOMS = [['bed', '臥室'], ['living', '客廳'], ['kitchen', '廚房'], ['bath', '浴室'], ['studio', '工作室'], ['balcony', '陽台'], ['entry', '玄關'], ['lobby', '公寓大堂']];
  var RENT = { attic: 2500, green: 5000, core: 9000 };
  var LOBBY_NAME = { attic: '舊巷閣樓・一樓門廳', green: '青禾公寓大堂', core: '天際高級公寓大廳' };
  // 會壞的電器（flags['home.broken'] 的值）：[名稱, 叫維修的費用 NC]
  var FIX = { fridge: ['冰箱', 600], washer: ['洗衣機', 500], tv: ['電視', 400], pc: ['電腦', 700], aircon: ['冷暖氣', 650], light: ['電燈', 120], coffee: ['咖啡機', 300], toaster: ['吐司機', 200], oven: ['烤箱', 450], stove: ['爐台', 400] };
  // 一罐用很多次的東西：用完時從背包開新的一罐（扣 1），用量記在 ext.h.dose
  var DOSE = { det: { code: 'daily.detergent', per: 16 }, sh: { code: 'daily.shampoo', per: 10 }, ff: { code: 'place.fishfood', per: 10 } };
  var SHIFTS = [[540, 780], [780, 1020], [1080, 1320]];
  var SHIFT_PAY = 320, PERFECT_BONUS = 10, SHIP_FEE = 20;
  var FOOD_CATS = ['食材', '麵包', '配料', '醬料', '飲料', '茶飲材料', '便當熟食', '零食', '家常菜'];

  // 食譜：at＝在哪裡做（stove 料理台／oven 烤箱）
  var RECIPES = [
    { id: 'tomatoegg', at: 'stove', n: '番茄炒蛋', out: 'place.dish.tomatoegg', min: 20, inv: { 'top.tomato': 1, 'top.egg': 2 } },
    { id: 'soup', at: 'stove', n: '青菜豆腐湯', out: 'place.dish.soup', min: 20, inv: { 'food.veg': 1, 'food.tofu': 1 } },
    { id: 'chicken', at: 'stove', n: '照燒雞腿飯', out: 'place.dish.chicken', min: 35, inv: { 'food.meat': 1, 'food.rice': 1 } },
    { id: 'udon', at: 'stove', n: '烏龍湯麵', out: 'place.dish.udon', min: 20, inv: { 'food.noodle': 1, 'food.veg': 1, 'top.egg': 1 } },
    { id: 'pancake', at: 'stove', n: '香蕉鬆餅', out: 'place.dish.pancake', min: 25, inv: { 'top.banana': 1, 'top.egg': 1, 'milk.fresh': 1 } },
    { id: 'cookie', at: 'oven', n: '奶油餅乾', out: 'place.dish.cookie', min: 40, inv: { 'spread.butter': 1, 'top.egg': 1 } },
    { id: 'gratin', at: 'oven', n: '番茄起司烤吐司', out: 'place.dish.gratin', min: 15, inv: { 'bread.white': 1, 'top.tomato': 1, 'top.cheese': 1 } }
  ];

  // ================= 3. 場所與物件 =================
  // 動作欄位：id label sub min ap needs{coin,inv,role,flag,home} fx cool('day'|分鐘) cap(每天幾次) dose[種類,份量]
  //           can（自訂條件）dyn（算效果）post（成功後改進度）ui（打開畫面）mini（NeonMini 小遊戲）nav（換房間）aux（輔助，不算進狀態）vis（顯示條件）hours（動作自己的時段）log
  var HOME = [
    { code: 'HM-001', k: 'bed', room: 'bed', name: '床鋪', art: '🛏️', type: 'furn', desc: '軟硬剛好的單人床。要一覺睡到明天，用底下選單的「睡覺」。', actions: [
      { id: 'nap', label: '小睡 30 分鐘', min: 30, fx: { en: 10 }, cool: 180, dyn: 'nap', log: '你拉好被子，小睡了半小時。' },
      { id: 'make', label: '整理床鋪', min: 10, fx: { mood: 3 }, cool: 'day', log: '你把棉被摺好、枕頭拍鬆，房間一下子清爽很多。' },
      { id: 'sheet', label: '換上新床單', min: 15, needs: { inv: { 'daily.sheet': 1 } }, fx: { mood: 6, en: 2 }, cool: 'day', post: 'sheet', log: '你換上新床單，聞起來有陽光的味道。' }
    ] },
    { code: 'HM-002', k: 'ward', room: 'bed', name: '衣櫃', art: '🧥', type: 'furn', desc: '掛滿了常穿的衣服。新霓市角色的外觀還不能在這裡換。', actions: [
      { id: 'tidy', label: '整理衣服', min: 20, fx: { mood: 3, en: -2 }, cool: 'day', log: '你把衣服照季節分好、掛整齊，之後找衣服快多了。' },
      { id: 'pick', label: '看天氣挑今天的衣服', min: 5, fx: { mood: 2 }, cool: 'day', dyn: 'dress', post: 'dress' },
      { id: 'closet', label: '打開餘溫衣間', aux: true, ui: 'closet', vis: 'wos', sub: '離開新霓市，去餘溫 App 的衣間看你的衣服' }
    ] },
    { code: 'HM-003', k: 'vanity', room: 'bed', name: '化妝台', art: '🪞', type: 'furn', desc: '鏡子旁邊擺著保養品和梳子。', actions: [
      { id: 'hair', label: '整理頭髮', min: 10, fx: { mood: 2 }, cool: 240, log: '你把頭髮梳順，心情跟著順了一點。' },
      { id: 'care', label: '保養、放鬆一下', min: 15, fx: { mood: 4, en: 2 }, cool: 'day', log: '你慢慢擦完保養品，給自己十五分鐘什麼都不想。' }
    ] },
    { code: 'HM-004', k: 'mirror', room: 'bed', name: '全身鏡', art: '🖼️', type: 'collect', desc: '穿搭攝影拍的照片會存進「收藏」。', actions: [
      { id: 'look', label: '看看今天的自己', min: 2, fx: { mood: 1 }, cool: 'day', dyn: 'mirror' },
      { id: 'photo', label: '穿搭攝影', min: 10, fx: { mood: 2 }, cool: 'day', dyn: 'photo', log: '你對著鏡子拍了一張今天的穿搭。' }
    ] },
    { code: 'HM-005', k: 'win', room: 'bed', name: '窗戶', art: '🪟', type: 'env', desc: '窗外的樣子跟著天氣、時間和住的地方變。', actions: [
      { id: 'view', label: '看看窗外', min: 5, fx: { mood: 2 }, cool: 120, can: 'curtainOpen', dyn: 'view' },
      { id: 'air', lab: 'win', min: 2, can: 'airOk', dyn: 'air', post: 'winToggle' },
      { id: 'curtain', lab: 'cur', min: 1, post: 'curToggle', log: '' }
    ] },
    { code: 'HM-006', k: 'plush', room: 'bed', name: '玩偶櫃', art: '🧸', type: 'collect', desc: '擺上去的玩偶會存成收藏。', actions: [
      { id: 'put', label: '擺上一隻小熊玩偶', min: 5, needs: { inv: { 'gift.plush': 1 } }, fx: { mood: 3 }, dyn: 'plush', post: 'plush', log: '你把小熊玩偶擺上櫃子，它好像在對你笑。' },
      { id: 'dust', label: '整理玩偶櫃', min: 10, fx: { mood: 2 }, cool: 'day', can: 'hasPlush', log: '你把玩偶一隻隻擦乾淨、重新排好。' },
      { id: 'see', label: '看看收藏的玩偶和禮物', aux: true, ui: 'plushList' }
    ] },
    { code: 'HM-007', k: 'lamp', room: 'bed', name: '電燈', art: '💡', type: 'env', fix: 'light', power: true, desc: '', actions: [
      { id: 'toggle', lab: 'lamp', post: 'lampToggle' },
      { id: 'set', label: '調整亮度與色溫', aux: true, ui: 'lamp' }
    ] },
    { code: 'HM-008', k: 'sofa', room: 'living', name: '沙發', art: '🛋️', type: 'furn', desc: '坐下去就不太想起來。', actions: [
      { id: 'sit', label: '坐下來休息', min: 30, fx: { en: 6 }, cool: 90, log: '你窩在沙發上，腿終於不痠了。' },
      { id: 'lie', label: '躺著放空', min: 60, fx: { en: 10, mood: 3 }, cool: 240, dyn: 'cozy', log: '你躺在沙發上放空了一小時。' }
    ] },
    { code: 'HM-009', k: 'tv', room: 'living', name: '電視', art: '📺', type: 'device', fix: 'tv', power: true, desc: '新聞、綜藝、紀錄片都有。', actions: [
      { id: 'news', label: '看新聞', min: 20, fx: { mood: 1 }, cool: 120, dyn: 'news' },
      { id: 'show', label: '看綜藝節目', min: 60, fx: { mood: 6, en: 2 }, cool: 180, log: '你看了一集綜藝，笑到肚子痛。' }
    ] },
    { code: 'HM-010', k: 'audio', room: 'living', name: '音響', art: '🔊', type: 'device', power: true, desc: '', actions: [
      { id: 'play', label: '聽歌放鬆', min: 30, fx: { mood: 5 }, cool: 120, can: 'volOk', dyn: 'music', post: 'audOn' },
      { id: 'stop', label: '關掉音樂', vis: 'audOn', post: 'audOff', log: '' },
      { id: 'set', label: '選歌單與音量', aux: true, ui: 'audio' }
    ] },
    { code: 'HM-011', k: 'aqua', room: 'living', name: '水族箱', art: '🐠', type: 'collect', desc: '', actions: [
      { id: 'feed', label: '餵魚', min: 3, fx: { mood: 2 }, cool: 'day', dose: ['ff', 1], post: 'fed', log: '你撒了一小撮飼料，魚一下子全游上來。' },
      { id: 'watch', label: '看魚游來游去', min: 20, fx: { mood: 4 }, cool: 120, dyn: 'fishWatch' },
      { id: 'dex', label: '魚類圖鑑', aux: true, ui: 'fishDex' }
    ] },
    { code: 'HM-012', k: 'pet', room: 'living', name: '寵物床', art: '🐾', type: 'collect', lock: 'pet.has', lockWhy: '還沒有寵物', desc: '', actions: [
      { id: 'pat', label: '摸摸牠', min: 5, fx: { mood: 4 }, cool: 120, needs: { flag: 'pet.has' }, dyn: 'pet', lockWhy: '還沒有寵物' },
      { id: 'play', label: '陪牠玩', min: 30, fx: { mood: 6, en: -3 }, cool: 240, needs: { flag: 'pet.has' }, dyn: 'pet', lockWhy: '還沒有寵物' }
    ] },
    { code: 'HM-013', k: 'ac', room: 'living', name: '冷暖氣', art: '🌡️', type: 'device', fix: 'aircon', power: true, desc: '', actions: [
      { id: 'toggle', lab: 'ac', post: 'acToggle' },
      { id: 'relax', label: '開著空調休息一下', min: 30, fx: { en: 4, mood: 3 }, cool: 240, can: 'acOn', log: '溫度剛剛好，你舒服地伸了個懶腰。' }
    ] },
    { code: 'HM-014', k: 'hub', room: 'living', name: '智慧終端', art: '📟', type: 'device', power: true, desc: '一頁看全屋設備狀態。', actions: [
      { id: 'status', label: '全屋設備狀態', aux: true, ui: 'hub' },
      { id: 'off', label: '一鍵關燈', can: 'anyOn', post: 'allOff', log: '智慧終端：已關掉全屋的燈、音響和冷暖氣。' }
    ] },
    { code: 'HM-015', k: 'fridge', room: 'kitchen', name: '冰箱', art: '🧊', type: 'goods', fix: 'fridge', power: true, desc: '背包裡吃的喝的都收在這裡。', actions: [
      { id: 'open', label: '打開冰箱拿東西吃', can: 'hasFood', ui: 'fridge' }
    ] },
    { code: 'HM-016', k: 'cook', room: 'kitchen', name: '料理台', art: '🍳', type: 'create', fix: 'stove', power: true, desc: '照食譜做家常菜，做好的菜放進背包，之後再吃。', actions: [
      { id: 'cook', label: '做家常菜', can: 'canStove', ui: 'recipes', arg: 'stove' }
    ] },
    { code: 'HM-017', k: 'oven', room: 'kitchen', name: '烤箱', art: '🥧', type: 'create', fix: 'oven', power: true, desc: '烤點心、烤吐司。', actions: [
      { id: 'bake', label: '烤點心', can: 'canOven', ui: 'recipes', arg: 'oven' }
    ] },
    { code: 'HM-018', k: 'toaster', room: 'kitchen', name: '吐司機', art: '🍞', type: 'create', fix: 'toaster', power: true, desc: '', actions: [
      { id: 'mini', label: '烤吐司工作台', sub: '選麵包、烤色、塗醬、放配料', mini: 'toast' },
      { id: 'quick', label: '烤一片白吐司直接吃', min: 8, needs: { inv: { 'bread.white': 1 } }, fx: { food: 16, mood: 2 }, log: '你烤了一片白吐司，邊緣酥酥的。' }
    ] },
    { code: 'HM-019', k: 'coffee', room: 'kitchen', name: '咖啡機／飲料機', art: '☕', type: 'create', fix: 'coffee', power: true, desc: '', actions: [
      { id: 'brew', label: '手沖一杯咖啡', min: 10, needs: { inv: { 'tea.coffee': 1 } }, fx: { en: 10, mood: 2 }, cool: 180, log: '熱咖啡的香氣把你叫醒了。' },
      { id: 'mini', label: '調一杯飲料', sub: '茶底、加料、甜度冰塊', mini: 'drink' }
    ] },
    { code: 'HM-020', k: 'table', room: 'kitchen', name: '餐桌', art: '🍽️', type: 'furn', desc: '', actions: [
      { id: 'eat', label: '坐下來好好吃一頓', can: 'tableFood', ui: 'tableEat', sub: '比站著吃更有飽足感' },
      { id: 'deco', label: '擺上小花束布置餐桌', min: 10, needs: { inv: { 'gift.flower': 1 } }, fx: { mood: 5 }, post: 'deco', log: '你把小花束插進玻璃瓶，餐桌亮起來了。接下來三天在這裡吃飯心情更好。' },
      { id: 'party', label: '邀朋友來聚餐', soon: true }
    ] },
    { code: 'HM-021', k: 'bath', room: 'bath', name: '淋浴間', art: '🚿', type: 'furn', desc: '', actions: [
      { id: 'shower', label: '洗個熱水澡', min: 20, fx: { en: 4, mood: 4 }, cool: 240, log: '熱水沖下來，整天的累好像都流掉了。' },
      { id: 'hair', label: '用洗髮精好好洗頭', min: 25, fx: { mood: 6, en: 3 }, cool: 'day', dose: ['sh', 1], log: '你把頭髮好好洗了一遍，整個人香香的。' }
    ] },
    { code: 'HM-022', k: 'wash', room: 'bath', name: '洗衣機', art: '🫧', type: 'device', fix: 'washer', power: true, desc: '', actions: [
      { id: 'wash', label: '放衣服下去洗', can: 'washIdle', ui: 'wash', sub: '選洗衣精用量，洗 45 分鐘' },
      { id: 'take', label: '取出衣服晾乾', min: 10, can: 'washDone', dyn: 'washTake', post: 'washTake' }
    ] },
    { code: 'HM-023', k: 'desk', room: 'studio', name: '書桌', art: '📚', type: 'device', desc: '', actions: [
      { id: 'study', label: '讀書', min: 60, fx: { en: -6, attr: { int: 1 } }, cap: 2, can: 'lightOk', dyn: 'study', log: '你讀完了一章，重點畫得滿滿的。' },
      { id: 'write', label: '練習寫作', min: 45, fx: { en: -4, attr: { cre: 1 } }, cap: 1, can: 'lightOk', log: '你寫了一篇短文，最後一句改了好幾次。' },
      { id: 'diary', label: '寫日記', min: 20, fx: { mood: 4 }, cool: 'day', log: '你把今天發生的事寫進日記。' }
    ] },
    { code: 'HM-024', k: 'pc', room: 'studio', name: '電腦', art: '💻', type: 'device', fix: 'pc', power: true, desc: '', actions: [
      { id: 'forum', label: '逛城市論壇', ui: 'forum', min: 15, fx: { mood: 1 }, cool: 120, sub: '看看今天大家在聊什麼' },
      { id: 'gig', label: '接案打字', ui: 'typing', min: 60, fx: { en: -8 }, cap: 2, sub: '把句子排對，照正確率拿稿費' }
    ] },
    { code: 'HM-025', k: 'easel', room: 'studio', name: '畫架', art: '🎨', type: 'create', desc: '畫好的作品會存進「收藏」。', actions: [
      { id: 'paint', label: '畫一幅畫', ui: 'paint', min: 90, fx: { en: -8, attr: { cre: 1 } }, cap: 1, sub: '選題材和色調，花 90 分' },
      { id: 'gallery', label: '看看自己的作品', aux: true, ui: 'artList' }
    ] },
    { code: 'HM-026', k: 'plant', room: 'balcony', name: '花盆', art: '🪴', type: 'env', desc: '', actions: [
      { id: 'sow', label: '種下花種子', min: 10, needs: { inv: { 'place.seed': 1 } }, vis: 'potEmpty', post: 'sow', log: '你把種子埋進土裡，澆了一點水。' },
      { id: 'water', label: '澆水', min: 5, fx: { mood: 1 }, vis: 'growing', can: 'needWater', post: 'water', log: '你替花盆澆了水，土的顏色變深了。' },
      { id: 'harvest', label: '剪下花朵做成小花束', min: 10, fx: { mood: 6, inv: { 'gift.flower': 1 } }, vis: 'bloom', post: 'potClear', log: '你剪下開好的花，綁成一束小花束。' },
      { id: 'clear', label: '清掉枯掉的花', min: 5, vis: 'dead', post: 'potClear', log: '你把枯掉的花清掉，花盆可以重新種了。' }
    ] },
    { code: 'HM-027', k: 'chair', room: 'balcony', name: '陽台躺椅', art: '🌤️', type: 'furn', desc: '', actions: [
      { id: 'sun', label: '曬太陽', min: 30, fx: { mood: 5, en: 3 }, cool: 240, can: 'sunny', log: '陽光曬在身上暖暖的。' },
      { id: 'night', label: '看夜景', min: 30, fx: { mood: 5 }, cool: 240, can: 'nightOnly', dyn: 'nightView' }
    ] },
    { code: 'HM-028', k: 'door', room: 'entry', name: '大門', art: '🚪', type: 'scene', desc: '鞋櫃上放著鑰匙和一把透明雨傘。', actions: [
      { id: 'lobby', label: '下樓到公寓大堂', nav: 'lobby', aux: true },
      { id: 'cvs', label: '下樓去便利商店', nav: 'store', aux: true, can: 'alleyHome' }
    ] }
  ];
  var LOBBY = [
    { code: 'AP-001', k: 'gate', name: '門禁', art: '🔐', type: 'scene', desc: '刷卡進出。警衛伯伯每天都坐在這裡。', actions: [
      { id: 'home', label: '刷卡回家（玄關）', nav: 'entry', aux: true },
      { id: 'cvs', label: '出門去便利商店', nav: 'store', aux: true, can: 'alleyHome' },
      { id: 'hi', label: '跟警衛伯伯打招呼', min: 3, fx: { mood: 1 }, cool: 'day', log: '警衛伯伯：「今天也辛苦啦，出門小心。」' }
    ] },
    { code: 'AP-002', k: 'lift', name: '電梯與樓梯', art: '🛗', type: 'move', desc: '', actions: [
      { id: 'up', label: '搭電梯回家', nav: 'entry', aux: true, needPower: true },
      { id: 'stairs', label: '走樓梯回家（動一動）', min: 3, fx: { en: -2, mood: 1 }, nav: 'entry', log: '你一階一階爬上樓，有點喘但很清醒。' }
    ] },
    { code: 'AP-003', k: 'mail', name: '信箱', art: '📮', type: 'event', desc: '', actions: [
      { id: 'open', label: '打開信箱', aux: true, ui: 'mail' }
    ] },
    { code: 'AP-004', k: 'locker', name: '快遞櫃', art: '📦', type: 'event', desc: '便利商店「寄到家」的訂單，隔天會送到這裡。', actions: [
      { id: 'pick', label: '領取包裹', min: 2, can: 'parcelHere', dyn: 'parcel', post: 'parcel' }
    ] },
    { code: 'AP-005', k: 'desk', name: '管理處', art: '🧑‍💼', type: 'npc', hours: [9, 21], desc: '管理員陳姐負責房租、報修、住戶的大小事。', actions: [
      { id: 'rent', lab: 'rent', can: 'rentDue', dyn: 'rent', post: 'rent', min: 5 },
      { id: 'repair', lab: 'repair', can: 'isBroken', dyn: 'repair', min: 60, hours: [8, 21], fixAct: true },
      { id: 'info', label: '房租與輕鬆模式', aux: true, always: true, ui: 'deskInfo', sub: '看帳單、設定輕鬆模式（不收房租）' }
    ] },
    { code: 'AP-006', k: 'board', name: '住戶公告欄', art: '📌', type: 'event', desc: '', actions: [
      { id: 'read', label: '看公告', aux: true, ui: 'board' },
      { id: 'join', lab: 'board', min: 60, fx: { mood: 4, en: -4 }, can: 'weekly', hours: [9, 20], dyn: 'boardJoin', post: 'boardJoin' }
    ] },
    { code: 'AP-007', k: 'lsofa', name: '大堂沙發', art: '🛋️', type: 'furn', desc: '', actions: [
      { id: 'sit', label: '坐一下', min: 20, fx: { en: 4 }, cool: 90, log: '你在大堂的沙發坐了一會兒，看住戶進進出出。' },
      { id: 'chat', label: '跟鄰居聊聊天', min: 20, fx: { mood: 3 }, cool: 'day', hours: [9, 21], dyn: 'neighbor' }
    ] },
    { code: 'AP-008', k: 'vend', name: '自動販賣機', art: '🥤', type: 'goods', needPower: true, desc: '投幣就有飲料，照住的那一區物價。', actions: [
      { id: 'buy', label: '買飲料', aux: true, ui: 'vend' }
    ] },
    { code: 'AP-009', k: 'laundry', name: '公共洗衣房', art: '🧺', type: 'device', needPower: true, hours: [6, 23], desc: '投 30 NC 洗一籃，洗衣精店裡提供。', actions: [
      { id: 'use', label: '投 30 NC 洗一籃', min: 5, needs: { coin: 30 }, can: 'lwIdle', post: 'lwStart', log: '你把衣服丟進公共洗衣機，投了 30 NC。大約 60 分鐘洗好。' },
      { id: 'take', label: '取回洗好的衣服', min: 5, fx: { mood: 3 }, can: 'lwDone', post: 'lwTake', log: '你抱回一籃暖暖的乾淨衣服。' }
    ] },
    { code: 'AP-010', k: 'trash', name: '垃圾分類區', art: '♻️', type: 'puzzle', desc: '一般垃圾、資源回收、廚餘三個桶。', actions: [
      { id: 'sort', label: '分類今天的垃圾', ui: 'trash', can: 'trashTodo', sub: '每天第一次分對：社區聲望 +1' }
    ] }
  ];
  var STORE = [
    { code: 'OL-001', k: 'cooler', name: '冷藏櫃', art: '🧃', type: 'goods', desc: '飲料、鮮奶、甜點都在這裡。', actions: [
      { id: 'browse', label: '查看商品', sub: '商品清單、價格和庫存', aux: true, ui: 'shelf', arg: 'fridge' },
      { id: 'drink', label: '購買飲料', sub: '挑一瓶，直接結帳', aux: true, ui: 'quickDrink' },
      { id: 'new', label: '查看新品', sub: '每週輪替', aux: true, ui: 'newItems' },
      { id: 'restock', label: '補充庫存（店員限定）', needs: { role: 'shift' }, can: 'restockTodo', ui: 'restock' },
      { id: 'clean', label: '清潔設備（店員限定）', min: 10, needs: { role: 'shift' }, can: 'cleanTodo', post: 'cleanCooler', log: '你把冷藏櫃的玻璃擦得亮晶晶。' }
    ] },
    { code: 'OL-002', k: 'bento', name: '便當與生鮮櫃', art: '🍱', type: 'goods', desc: '便當、飯糰、三明治，還有雞蛋、青菜這些做飯用的。', actions: [
      { id: 'browse', label: '看看便當和生鮮', aux: true, ui: 'shelf', arg: 'bento' }
    ] },
    { code: 'OL-003', k: 'snack', name: '零食貨架', art: '🍪', type: 'goods', desc: '', actions: [
      { id: 'browse', label: '看看零食', aux: true, ui: 'shelf', arg: 'snack' }
    ] },
    { code: 'OL-004', k: 'daily', name: '日用品架', art: '🧴', type: 'goods', desc: '洗衣精、床單、花種子、魚飼料都在這排。', actions: [
      { id: 'browse', label: '看看日用品', aux: true, ui: 'shelf', arg: 'daily' }
    ] },
    { code: 'OL-005', k: 'oden', name: '關東煮', art: '🍢', type: 'goods', desc: '', actions: [
      { id: 'bag', label: '夾一份放進購物袋（帶走）', aux: true, ui: 'shelf', arg: 'oden' },
      { id: 'eat', label: '現在就在店裡吃', min: 10, can: 'odenOk', dyn: 'odenEat', post: 'odenEat' }
    ] },
    { code: 'OL-006', k: 'micro', name: '微波爐', art: '♨️', type: 'device', desc: '背包裡的便當、飯糰可以在這裡加熱，當場吃效果更好。', actions: [
      { id: 'heat', label: '加熱便當當場吃', can: 'heatFood', ui: 'heat' }
    ] },
    { code: 'OL-007', k: 'till', name: '收銀台', art: '🧾', type: 'biz', desc: '', actions: [
      { id: 'pay', lab: 'pay', aux: true, ui: 'checkout' },
      { id: 'job', label: '應徵店員', vis: 'notHired', can: 'ivOk', hours: [9, 21], ui: 'interview', sub: '面試 3 題，答對 2 題就錄取' },
      { id: 'work', lab: 'work', vis: 'hired', aux: true, ui: 'shift' },
      { id: 'rc', label: '消費紀錄', aux: true, ui: 'receipts' }
    ] },
    { code: 'OL-008', k: 'parcel', name: '包裹櫃', art: '📬', type: 'event', desc: '寄到家的包裹到了，也可以在這裡領。', actions: [
      { id: 'pick', label: '在這裡領我的包裹', min: 2, can: 'parcelHere', dyn: 'parcel', post: 'parcel' },
      { id: 'send', label: '寄包裹給朋友', soon: true }
    ] }
  ];
  var VENUES = {
    home: { id: 'home', dist: '*', near: ['我的家'], name: '我的家', en: 'MY HOME', kind: 'home', hours: [0, 24], rooms: ROOMS.slice(0, 7), objects: HOME },
    lobby: { id: 'lobby', dist: '*', near: ['我的家'], name: '公寓大堂', en: 'LOBBY', kind: 'lobby', hours: [0, 24], objects: LOBBY },
    cvs: { id: 'cvs', dist: 'alley', near: ['舊巷夜市', '外送站'], name: '舊巷便利商店', en: 'OLD LANE · CONVENIENCE STORE', kind: 'store', hours: [0, 24], power: true, objects: STORE }
  };
  // 會壞的家電：壞掉時在旁邊直接「叫維修」（扣 NC、花 60 分，成功後清掉 home.broken）
  HOME.forEach(function (o) { if (o.fix) o.actions.push({ id: 'repair', lab: 'repair', vis: 'brokenHere', can: 'isBroken', dyn: 'repair', min: 60, hours: [8, 21], fixAct: true }); });
  var OBJ = {};
  each(VENUES, function (vk, v) { v.objects.forEach(function (o) { o.v = vk; OBJ[o.code] = o; }); });
  function objByK(v, k) { return VENUES[v].objects.filter(function (o) { return o.k === k; })[0]; }
  function actById(o, id) { return o.actions.filter(function (a) { return a.id === id; })[0]; }

  // ---------- 便利商店的貨架與庫存 ----------
  var SHELVES = [
    { k: 'fridge', n: '冷藏櫃', obj: 'OL-001', items: ['cvs.water', 'cvs.tea', 'cvs.coffee', 'cvs.milktea', 'cvs.juice', 'place.cvs.lemontea', 'place.cvs.soymilk', 'milk.fresh', 'milk.oat', 'cvs.pudding', 'cvs.icecream', 'place.cvs.yogurt'] },
    { k: 'bento', n: '便當與生鮮櫃', obj: 'OL-002', items: ['cvs.bento', 'cvs.onigiri', 'cvs.sandwich', 'place.cvs.sweetpotato', 'bread.white', 'bread.wheat', 'top.egg', 'top.tomato', 'top.banana', 'top.cheese', 'food.veg', 'food.tofu', 'food.meat', 'food.rice', 'food.noodle'] },
    { k: 'snack', n: '零食貨架', obj: 'OL-003', items: ['cvs.chips', 'cvs.candy', 'cvs.noodle', 'place.cvs.melonbun', 'place.cvs.mochi', 'bread.croissant', 'spread.butter', 'spread.strawberry', 'spread.choco', 'spread.honey', 'tea.coffee'] },
    { k: 'daily', n: '日用品架', obj: 'OL-004', items: ['daily.detergent', 'daily.shampoo', 'daily.tissue', 'daily.toothbrush', 'daily.trashbag', 'daily.battery', 'daily.umbrella', 'daily.sheet', 'place.seed', 'place.fishfood', 'gift.card', 'gift.cookie'] },
    { k: 'oden', n: '關東煮', obj: 'OL-005', items: ['cvs.oden'] }
  ];
  var NEWPOOL = ['place.cvs.melonbun', 'place.cvs.yogurt', 'place.cvs.sweetpotato', 'place.cvs.lemontea', 'place.cvs.mochi', 'place.cvs.soymilk'];
  var VEND = ['cvs.water', 'cvs.tea', 'cvs.coffee', 'cvs.milktea', 'cvs.juice'];
  function shelfOf(code) { for (var i = 0; i < SHELVES.length; i++) if (SHELVES[i].items.indexOf(code) >= 0) return SHELVES[i]; return null; }
  function baseStock(code) {
    if (code === 'cvs.oden') return 30; if (code === 'daily.sheet') return 3; if (code === 'cvs.bento') return 6;
    var it = CAT() && CAT().get(code), c = it ? it.cat : '';
    return { '飲料': 12, '便當熟食': 8, '零食': 10, '日用品': 5, '園藝': 6, '禮物': 4, '麵包': 6, '食材': 8, '配料': 8, '醬料': 5, '茶飲材料': 6 }[c] || 5;
  }

  // ---------- 寫死的文字資料（全部原創） ----------
  var TXT = {
    view: {
      alley: { morning: '巷口的早餐店冒著白煙，騎車上班的人一台接一台。', day: '對面陽台晒著棉被，樓下夜市的攤子還收著。', evening: '夕陽把舊巷的屋簷染成橘色，夜市開始一攤攤點燈。', night: '夜市的燈籠一盞盞亮著，遠處傳來收攤的聲音。' },
      core: { morning: '整片玻璃帷幕反著晨光，空橋上已經有人在趕路。', day: '高樓之間的全息廣告換了一輪，雲影從大廈上滑過。', evening: '天際線慢慢轉成粉紫色，空中花園的燈亮起來了。', night: '窗外是一整片霓虹夜景，懸浮車的尾燈拉成光線。' },
      other: { morning: '城市剛醒，街上的燈一盞盞熄掉。', day: '街上人來人往。', evening: '天色慢慢暗下來。', night: '城市的燈都亮了。' }
    },
    wx: { clear: '天空很乾淨。', rain: '雨絲斜斜打在玻璃上。', fog: '霧把遠處的樓都藏起來了。', storm: '雷聲一陣一陣，雨下得很大。', neon: '雲層被霓虹燈照成淡紫色。' },
    season: { winter: '空氣冷冷的，有人在陽台掛起聖誕小燈。', spring: '風裡有一點花香。', summer: '蟬聲很吵，熱氣從地面冒上來。', autumn: '風涼涼的，行道樹開始落葉。' },
    dress: { clear: '天氣很好，你挑了輕便的上衣配球鞋。', rain: '外面在下雨，你挑了防水外套，順手把雨傘放在門口。', fog: '霧有點重，你挑了亮一點顏色的外套。', storm: '雷雨天，你挑了耐髒的長褲和防水鞋。', neon: '今晚霓虹很亮，你挑了一件喜歡的外套。' },
    news: ['城市新聞：舊巷夜市這週末延長營業到凌晨一點。', '城市新聞：海堤濱海步道完成整修，晚上有燈光秀。', '城市新聞：瀾核科技區的公共圖書館延長開放時間。', '城市新聞：星港娛樂區的新劇院下個月開幕。', '城市新聞：地下灰線的老車站開放預約導覽。', '城市新聞：輕軌系統今天全線準點，通勤族鬆了一口氣。', '城市新聞：霓虹中心的空中花園換上冬季植栽。', '城市新聞：舊巷社區志工隊招募新成員，每週六上午集合。', '城市新聞：氣象台提醒今晚溫差大，出門記得帶外套。', '城市新聞：新霓水族館推出夜間導覽，名額有限。'],
    neighbor: ['住三樓的阿姨分享了她醃的蘿蔔乾做法。', '剛搬來的學生問你附近哪裡有便宜的影印店。', '樓上的大叔說他最近在學做麵包，烤焦了三次。', '帶著小狗散步的鄰居跟你聊了半天天氣。', '隔壁的上班族說夜市新開了一家很好吃的鹹酥雞。'],
    music: { lofi: '低傳真讀書歌單', citypop: '城市流行老歌', rain: '雨聲白噪音', piano: '安靜的鋼琴小品' },
    fish: [['霓虹燈魚', '藍紅色的細線在燈光下會發亮，喜歡成群游。'], ['孔雀魚', '尾巴像扇子，很好養。'], ['鬥魚', '鰭很長，會在水面吐泡泡築巢。'], ['小鼠魚', '在底砂上找吃的，偶爾會眨眼睛。']],
    forum: [['舊巷', '夜市那攤蔥油餅今天有開！排了十分鐘但值得。'], ['舊巷', '有人知道轉角冰室冬天還賣芒果冰嗎？'], ['生活', '求推薦洗衣精，我的衣服洗完總是有點悶。'], ['生活', '陽台種花新手，第一盆開花了好感動。'], ['星港', '選秀館下週有公開試鏡，想去看熱鬧的可以排隊。'], ['瀾核', '新霓科技大學的圖書館期末延長開放，記得帶外套。'], ['灰線', '灰線電台昨晚又播了那首沒有歌名的歌。'], ['海堤', '月光摩天輪今晚看得到很清楚的星星。'], ['霓虹中心', '空橋咖啡的新品拿鐵有點太甜，但杯子很好看。'], ['生活', '便利商店這週的新品你們吃過了嗎？'], ['舊巷', '外送站門口的貓今天又在曬太陽。'], ['生活', '分享一個省電小技巧：出門前用智慧終端一鍵關燈。'], ['海堤', '水族館的水母區晚上好夢幻。'], ['生活', '記得把垃圾分類好，資源回收的車星期二和五來。'], ['舊巷', '生活診所提醒大家天冷注意保暖，有不舒服就去看醫生。'], ['星港', 'Aurora 錄音室在徵合唱的臨時演出人員。']],
    typing: [['舊巷的燈籠', '一盞一盞', '在雨裡', '亮了起來'], ['請在下午三點前', '把報告', '寄到', '設計部信箱'], ['本店冬季限定', '烤地瓜拿鐵', '每天', '限量三十杯'], ['輕軌今天', '全線準點', '請乘客', '依序上車'], ['水族館', '夜間導覽', '需要', '事先預約'], ['謝謝您的訂購', '商品將在', '明天中午前', '送達'], ['社區大掃除', '星期六上午九點', '在一樓大堂', '集合'], ['新霓科技大學', '期末考週', '圖書館', '延長開放']],
    paint: { subj: ['窗外的天氣', '舊巷的夜晚', '桌上的靜物', '城市天際線', '海邊的黃昏'], pal: ['霓虹粉紫', '溫暖橘黃', '冷靜藍綠', '黑白素描'] },
    board: [['社區大掃除', '大家一起把樓梯間和信箱區打掃乾淨。'], ['舊物交換日', '把用不到的東西帶來，跟鄰居換點新鮮的。'], ['植栽分享會', '交換插枝和種花心得。'], ['巷口說故事時間', '陪社區的小朋友念繪本。'], ['夜市志工', '幫攤商指引人潮、整理桌椅。'], ['長輩陪伴下午茶', '陪住戶阿公阿嬤喝茶聊天。']],
    notices: ['垃圾車每天晚上 19:30 到巷口，資源回收星期二、五收。', '電梯每月第一個星期一上午保養，請改走樓梯。', '公共洗衣房 06:00–23:00 開放，洗好請盡快取走。', '包裹寄到家會放在一樓快遞櫃，憑手機取件。'],
    handover: ['冷藏櫃的礦泉水上一班賣很快，記得補。', '關東煮的湯頭下午加過一次，晚班再看看。', '包裹櫃 A 排有兩件明天到期，客人來領要核對取件碼。', '日用品架的洗衣精剛到貨，放在最下層。', '收銀機零錢 1 元有點少，已經換了一卷放抽屜。', '店門口地板剛拖過，記得放小心地滑的立牌。'],
    trash: [['寶特瓶', 'rc'], ['鋁罐', 'rc'], ['洗乾淨的紙盒', 'rc'], ['玻璃瓶', 'rc'], ['舊報紙', 'rc'], ['果皮', 'fd'], ['剩飯', 'fd'], ['菜葉', 'fd'], ['茶葉渣', 'fd'], ['用過的衛生紙', 'gn'], ['斷掉的原子筆', 'gn'], ['口香糖', 'gn'], ['沾了油的餐巾紙', 'gn']],
    bins: [['gn', '一般垃圾', '🗑️'], ['rc', '資源回收', '♻️'], ['fd', '廚餘', '🥬']],
    letters: [
      { from: '新霓市環保局', t: '垃圾分類小提醒', b: '寶特瓶、鋁罐、紙盒請洗乾淨再回收；果皮菜葉放廚餘桶。謝謝大家一起讓城市更乾淨。' },
      { from: '舊巷夜市自治會', t: '夜市冬季活動傳單', b: '這個月每週五晚上有街頭表演。傳單附了一顆水果糖。', gift: { 'cvs.candy': 1 } },
      { from: '舊巷社區活動中心', t: '社區圖書角募書', b: '家裡有看完的書，歡迎放到一樓的圖書角，讓下一個人接著看。' },
      { from: '毛茸茸寵物屋', t: '寵物領養日通知', b: '週末有領養日，有興趣可以來認識等家的毛孩。領養前請想清楚能不能照顧牠一輩子。' },
      { from: '新霓電力公司', t: '節約用電小撇步', b: '出門前把燈和冷暖氣關掉，冬天暖氣開 20 度就很舒服。' },
      { from: '生活診所', t: '健康講座通知', b: '本月講座主題是「好好睡覺」。有不舒服請直接到診所掛號，讓醫師看。' },
      { from: '浪花文創市集', t: '海堤手作市集邀請', b: '週日下午在海堤有手作市集，歡迎來逛。' },
      { from: '舊巷里辦公室', t: '鄰里關懷問卷', b: '想知道大家對巷口路燈的意見，可以填好放回管理處。' },
      { from: '新霓輕軌', t: '輕軌時刻調整', b: '下週起末班車延後十分鐘。' },
      { from: '一位不具名的鄰居', t: '一張便條', b: '「謝謝你上次幫我按住電梯。」便條上畫了一個笑臉。' },
      { from: '舊巷便利商店', t: '新品試吃小卡', b: '本週新品上架，歡迎來店看看。小卡背面黏了一包面紙。', gift: { 'daily.tissue': 1 } },
      { from: '新霓水族館', t: '夜間導覽開放報名', b: '水母區晚上有特別的燈光。' }
    ],
    seasonLetters: {
      winter: { from: '舊巷社區活動中心', t: '聖誕市集與跨年活動', b: '社區聖誕市集這個月每個週末舉行，跨年夜大堂有熱可可。' },
      spring: { from: '舊巷社區活動中心', t: '春日花市', b: '公園的花開了，週末有花市。' },
      summer: { from: '舊巷社區活動中心', t: '夏日夜市祭', b: '夜市祭典開跑，記得多喝水。' },
      autumn: { from: '舊巷社區活動中心', t: '秋季藝術週', b: '社區活動中心有住戶作品展。' }
    },
    interview: [
      { q: '客人說剛買的便當太冷，你會？', a: ['幫客人用微波爐加熱', '請他回家自己熱', '假裝沒聽到'], ok: 0 },
      { q: '結帳後發現少找客人 5 NC，你會？', a: ['下次他來再說', '馬上追上去補給他並道歉', '算了，沒人發現'], ok: 1 },
      { q: '冷藏櫃的鮮奶今天到期，你會？', a: ['放到最前面先賣', '自己帶回家喝', '照規定下架並登記'], ok: 2 },
      { q: '客人問洗髮精放哪裡，你會？', a: ['帶他到日用品架', '說「自己找」', '叫他去別家買'], ok: 0 },
      { q: '交班時發現庫存數字對不上，你會？', a: ['當作沒看到', '寫進交班紀錄並告訴店長', '自己補錢'], ok: 1 },
      { q: '店門口地板濕了，你會？', a: ['等它自己乾', '叫客人小心就好', '擦乾並放「小心地滑」立牌'], ok: 2 },
      { q: '一位長輩看不清楚價錢，你會？', a: ['念出價格、慢慢幫他找零', '請他戴眼鏡再來', '叫下一位客人先結'], ok: 0 },
      { q: '排隊的人很多，你已經很累了，你會？', a: ['硬撐到下班', '請同事支援，忙完輪流休息', '直接離開收銀台'], ok: 1 }
    ],
    customers: ['戴毛帽的大學生', '剛下班的護理師', '提著公事包的上班族', '推娃娃車的爸爸', '穿運動服的阿姨', '外送站的騎手', '背著吉他的街頭歌手', '剛放學的高中生'],
    where: [['daily.shampoo', 'daily'], ['cvs.bento', 'bento'], ['cvs.chips', 'snack'], ['cvs.water', 'fridge'], ['daily.battery', 'daily'], ['top.egg', 'bento'], ['spread.honey', 'snack'], ['milk.fresh', 'fridge']]
  };

  // ================= 4. 規則（純函式；不碰畫面） =================
  var R = {};
  R.T = function (s) { return s.day * 1440 + s.min; };
  R.hm = function (m) { m = Math.round(m); if (m >= 1440) return '24:00'; m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  R.hrs = function (h) { return R.hm(h[0] * 60) + '–' + R.hm(h[1] * 60); };
  R.isOpen = function (h, min) { if (!h) return true; var o = h[0] * 60, c = h[1] * 60; if (o <= 0 && c >= 1440) return true; return o < c ? (min >= o && min < c) : (min >= o || min < c); };
  R.blackout = function (s) { var f = s.flags && s.flags['city.blackout']; return f != null && f !== false && Number(f) === s.day; };
  R.broken = function (s) { var b = s.flags && s.flags['home.broken']; return typeof b === 'string' && FIX[b] ? b : ''; };
  R.week = function (day) { return Math.floor((day - 1) / 7); };
  R.tod = function (min) { var h = min / 60; return h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 17 ? 'day' : h >= 17 && h < 19 ? 'evening' : 'night'; };
  R.price = function (code) { var C = CAT(); return C ? C.price(code, 'alley') : 0; };
  R.hasDisc = function (s) { return ((s.rep && s.rep.alley) || 0) >= 60; };
  R.newItems = function (day) { var w = R.week(day), n = NEWPOOL.length; return [NEWPOOL[(2 * w) % n], NEWPOOL[(2 * w + 1) % n]]; };
  // 某一天賣不賣這樣東西（本週新品以外的輪替商品不上架）
  R.onSale = function (code, day) { return NEWPOOL.indexOf(code) < 0 || R.newItems(day).indexOf(code) >= 0; };

  // 進度的預設值（新人生、讀到壞掉的資料時用）
  R.blank = function () {
    return { v: 1, cd: {}, cap: {}, no: 0, tr: 0, bd: -1,
      h: { sheet: 1, win: 0, cur: 0, airD: 0, lamp: { on: 1, b: 'soft', k: 'warm' }, aud: { on: 0, pl: 'lofi', vol: 'mid' }, ac: 0, dose: { det: 0, sh: 0, ff: 6 }, wash: null, pl: null, fish: 1, plush: 0, art: 0, deco: 0, dress: 0, gig: 0 },
      lb: { w: null }, sh: { d: 0, s: {} }, rc: [], pk: [], rent: { p: 1, log: [] },
      job: { h: 0, iv: [0, 0], ld: 0, lc: 0, cur: null, hist: [] }, mail: { r: [], g: [] } };
  };
  R.norm = function (x) {
    var b = R.blank(); if (!x || typeof x !== 'object' || x.v !== 1) return b;
    (function fill(t, d) { Object.keys(d).forEach(function (k) { if (t[k] === undefined || (t[k] === null && d[k] !== null && typeof d[k] === 'object')) t[k] = cp(d[k]); else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && t[k] && typeof t[k] === 'object' && !Array.isArray(t[k])) fill(t[k], d[k]); }); })(x, b);
    if (!Array.isArray(x.rc)) x.rc = []; if (!Array.isArray(x.pk)) x.pk = []; if (!Array.isArray(x.job.hist)) x.job.hist = [];
    return x;
  };
  // 存檔前清掉過期的冷卻、舊紀錄（控制大小）
  R.prune = function (x, s) {
    var T = R.T(s);
    each(x.cd, function (k, v) { if (!(v > T)) delete x.cd[k]; });
    each(x.cap, function (k, v) { if (!v || v[0] !== s.day) delete x.cap[k]; });
    x.rc = x.rc.slice(-30); x.pk = x.pk.slice(-10); x.job.hist = x.job.hist.slice(-10);
    x.mail.r = x.mail.r.slice(-40); x.mail.g = x.mail.g.slice(-40); x.rent.log = x.rent.log.slice(-6);
    return x;
  };

  // ---------- 冷卻、每天次數、用量 ----------
  R.key = function (o, a) { return o.code + ':' + a.id; };
  R.coolLeft = function (c, o, a) { var v = c.x.cd[R.key(o, a)]; return v ? Math.max(0, v - R.T(c.s)) : 0; };
  R.capUsed = function (c, o, a) { var v = c.x.cap[R.key(o, a)]; return v && v[0] === c.s.day ? v[1] : 0; };
  R.doseLack = function (c, d) { var D = DOSE[d[0]], left = c.x.h.dose[d[0]] || 0; return left >= d[1] || ((c.s.inv || {})[D.code] || 0) >= 1 ? '' : '缺少材料：' + nm(D.code); };
  R.doseText = function (c, k) { var D = DOSE[k], left = c.x.h.dose[k] || 0, have = (c.s.inv || {})[D.code] || 0; return '開著的這罐還能用 ' + left + ' 次' + (have ? '，背包還有 ' + have + ' 罐' : '，背包裡沒有備用的'); };

  // ---------- 房租（每 30 天一期；第 1 期含在入住裡） ----------
  R.rentInfo = function (s, x, relax) {
    var paid = (x.rent && x.rent.p) || 1, amount = RENT[s.home] || RENT.green, due = 1 + 30 * paid, period = paid + 1;
    var late = Math.max(0, s.day - due), canPay = !relax && s.day >= due - 5;
    return { amount: amount, due: due, period: period, paid: paid, late: late, canPay: canPay, relax: !!relax, opens: due - 5 };
  };
  // 輕鬆模式開著的期間不收房租：把「已繳到」推到目前這一期，關掉後只從下一期開始收（不補收）
  R.relaxCover = function (x, day) {
    if (!x.rent) x.rent = { p: 1 };
    var p = Math.max(x.rent.p || 1, Math.ceil(Math.max(1, day) / 30));
    if (p === (x.rent.p || 1)) return false; x.rent.p = p; return true;
  };

  // ---------- 花盆 ----------
  R.plant = function (pl, day) {
    if (!pl) return { st: 'empty' };
    if (pl.n >= 3) return { st: 'bloom', stage: '開花了' };
    if (day - pl.w >= 3) return { st: 'dead', stage: '枯掉了' };
    return { st: 'grow', stage: ['剛種下的種子', '冒出小芽', '長出葉子', '結了花苞'][pl.n] || '長大中', today: pl.w === day, dry: day - pl.w >= 2 };
  };

  // ---------- 購物袋與結帳 ----------
  // bag：{ 代號: 數量 }；stock：店的庫存；回傳金額、折扣、錯誤（不足就讓玩家調整購物袋）
  R.cart = function (bag, s, stock, ship) {
    var lines = [], sub = 0, errs = [];
    each(bag, function (k, n) { if (!(n > 0)) return; var p = R.price(k), st = stock && stock[k] != null ? stock[k] : 0; lines.push({ code: k, n: n, p: p, sum: p * n, st: st }); sub += p * n; if (n > st) errs.push(nm(k) + ' 庫存只剩 ' + st); if (n > 30) errs.push(nm(k) + ' 一次最多買 30 個'); });
    if (lines.length > 12) errs.push('購物袋最多 12 種商品，請拿掉幾樣');
    var disc = R.hasDisc(s) ? Math.round(sub * 0.05) : 0, fee = ship && lines.length ? SHIP_FEE : 0, total = sub - disc + fee;
    if (!lines.length) errs.push('購物袋是空的');
    if (s.coin < total) errs.push('霓幣不夠，還差 ' + (total - s.coin) + ' NC，請拿掉一些商品');
    return { lines: lines, sub: sub, disc: disc, fee: fee, total: total, errs: errs, ok: !errs.length };
  };
  R.restock = function (x, day) {
    if (x.sh && x.sh.d === day && x.sh.s) return false;
    var s = {}; SHELVES.forEach(function (sh) { sh.items.forEach(function (k) { s[k] = R.onSale(k, day) ? baseStock(k) : 0; }); });
    x.sh = { d: day, s: s }; return true;
  };

  // ---------- 店員 ----------
  R.onShift = function (c) { var cur = c.x.job.cur; return !!(cur && cur.d === c.s.day); };
  R.shiftCheck = function (c, i) {
    var s = c.s, j = c.x.job, sh = SHIFTS[i];
    if (!j.h) return '要先成為店員（到收銀台應徵）';
    if (j.cur && j.cur.d === s.day) return '你正在上班';
    if (j.cur) return '上一班還沒結算，先結算';
    if (j.ld === s.day && j.lc >= 2) return '今天已經上兩班了，休息一下吧';
    if (R.blackout(s)) return '停電，店裡暫停營業';
    if (s.min < sh[0] - 30) return '還沒到上班時間（' + R.hm(sh[0] - 30) + ' 起可以打卡）';
    if (s.min > sh[0] + 30) return '已經過了打卡時間（最晚 ' + R.hm(sh[0] + 30) + '）';
    if (s.en < 15) return '精力太低了，先休息再來上班';
    return '';
  };
  R.shiftPct = function (cur) {
    if (!cur) return 0; var t = cur.t || {};
    var cl = (t.cl || []).reduce(function (a, b) { return a + (b ? 1 : 0); }, 0);
    return Math.min(100, (t.ho ? 10 : 0) + (t.ck ? 15 : 0) + (t.rs ? 25 : 0) + Math.round(35 * Math.min(3, (t.cs || []).length) / 3) + Math.round(15 * cl / 3));
  };
  R.shiftPay = function (pct, pf) { return Math.round(SHIFT_PAY * cl(pct, 0, 100) / 100) + PERFECT_BONUS * Math.max(0, pf | 0); };
  R.quickPct = function (s) { var a = s.attr || {}; return cl(Math.round(45 + ((a.eq || 10) + (a.phy || 10)) / 4 + ((s.en || 0) - 50) / 5), 35, 80); };
  R.shiftEn = function (pct) { return -Math.round(6 + 8 * cl(pct, 0, 100) / 100); };
  // 每項工作真的花時間（分鐘）：交班 15、檢查庫存 25、補貨 45、每位客人 30、每個清潔點 10，加起來 205 分
  R.TASK_MIN = { ho: 15, ck: 25, rs: 45, cs: 30, cl: 10, br: 10 };
  // 現在還能做班內的工作嗎（回傳原因；空字串＝可以）
  R.workCheck = function (cur, s) {
    if (!cur || cur.d !== s.day) return '現在沒有在上班';
    var end = SHIFTS[cur.s][1];
    if (s.min >= end) return '班次時間已經結束（' + R.hm(end) + '），去下班結算';
    return '';
  };
  // 班次是不是已經過了（跨日，或同一天已經過了下班時間）
  R.shiftOver = function (cur, s) { return cur.d !== s.day || s.min >= SHIFTS[cur.s][1]; };
  // 打卡後沒在工作的分鐘（跑去做別的事）
  R.idleMin = function (cur, s) {
    if (cur.d !== s.day) return 0;
    var sh = SHIFTS[cur.s], st = Math.max(cur.st != null ? cur.st : sh[0], sh[0]);
    return Math.max(0, Math.min(s.min, sh[1]) - st - (cur.wm || 0));
  };
  // 快速完成的完成度：照能力和精力，再扣掉打卡後跑去做別的事的時間比例
  R.quickFor = function (cur, s) {
    var sh = SHIFTS[cur.s], st = Math.max(cur.st != null ? cur.st : sh[0], sh[0]), span = Math.max(1, sh[1] - st);
    return Math.round(R.quickPct(s) * Math.max(0, 1 - R.idleMin(cur, s) / span));
  };
  // 下班結算（純函式）：班次還沒結束才能快速完成、才推進時間到班次結束；
  // 班次已經過了（同一天過了下班時間，或跨日沒結算）只照真的做完的部分付錢，精力照完成度扣
  R.settle = function (cur, s, quick) {
    var stale = cur.d !== s.day, over = R.shiftOver(cur, s), sh = SHIFTS[cur.s], real = R.shiftPct(cur);
    var q = !over && !!quick, pct = q ? Math.max(real, R.quickFor(cur, s)) : real, pf = q ? 0 : cur.pf || 0;
    var pay = R.shiftPay(pct, pf), fx = { coin: pay, en: R.shiftEn(pct) };
    var left = over ? 0 : Math.max(0, sh[1] - s.min); if (left > 240) left = 240; if (left) fx.min = left; R.tidy(fx);
    return { stale: stale, over: over, quick: q, real: real, pct: pct, pf: pf, pay: pay, fx: fx };
  };
  // 找零：用 500／100／50／10／5／1 湊（最少張數）
  R.coins = [500, 100, 50, 10, 5, 1];
  R.change = function (amt) { var out = [], a = Math.max(0, Math.round(amt)); R.coins.forEach(function (c0) { while (a >= c0) { out.push(c0); a -= c0; } }); return out; };
  R.coinText = function (list) { if (!list.length) return '不用找'; var m = {}, order = []; list.forEach(function (c0) { if (!m[c0]) { m[c0] = 0; order.push(c0); } m[c0]++; }); return order.map(function (c0) { return c0 + ' 元 ×' + m[c0]; }).join('、'); };
  R.bill = function (total) { var b = [100, 200, 500, 1000].filter(function (v) { return v >= total; })[0]; return b || Math.ceil(total / 1000) * 1000; };
  // 一班 3 位客人：第 1、3 位買東西，第 2 位找包裹／問位置／找新品（照日期輪）
  R.customers = function (day, si) {
    var r = rng(hash('cust:' + day + ':' + si)), out = [], pool = [];
    SHELVES.forEach(function (sh) { if (sh.k === 'oden') return; sh.items.forEach(function (k) { if (R.onSale(k, day) && R.price(k) <= 120) pool.push(k); }); });
    for (var i = 0; i < 3; i++) {
      var who = TXT.customers[Math.floor(r() * TXT.customers.length)];
      if (i === 1) {
        var kind = ['parcel', 'where', 'new'][(day + si) % 3];
        if (kind === 'parcel') { var d0 = 1 + Math.floor(r() * 9), d1 = (d0 + 1 + Math.floor(r() * 8)) % 10, d2 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(function (v) { return v !== d0 && v !== d1; })[Math.floor(r() * 8)], d = [d0, d1, d2], code = d.join(''), alt = shuffle(['A-' + code, 'A-' + d[0] + d[2] + d[1], 'B-' + d[2] + d[0] + d[1], 'C-' + d[1] + d[2] + d[0]], r); out.push({ k: 'parcel', who: who, ask: '我來領包裹，取件碼 ' + d.join(' '), opts: alt, ok: alt.indexOf('A-' + code) }); }
        else if (kind === 'where') { var wq = TXT.where[Math.floor(r() * TXT.where.length)], so = shuffle(['fridge', 'bento', 'snack', 'daily'], r); out.push({ k: 'where', who: who, ask: '請問' + nm(wq[0]) + '放在哪裡？', opts: so.map(function (z) { return SHELVES.filter(function (x0) { return x0.k === z; })[0].n; }), ok: so.indexOf(wq[1]) }); }
        else { var nw = R.newItems(day)[Math.floor(r() * 2)], others = shuffle(pool.filter(function (k) { return NEWPOOL.indexOf(k) < 0; }), r).slice(0, 2), no = shuffle([nw].concat(others), r); out.push({ k: 'new', who: who, ask: '這週有什麼新品？我想試試看。', opts: no.map(nm), codes: no, ok: no.indexOf(nw) }); }
        continue;
      }
      var picks = shuffle(pool, r), n = 1 + Math.floor(r() * (i === 0 ? 2 : 3)), want = {};
      for (var j = 0; j < n; j++) want[picks[j]] = 1 + (r() < 0.3 ? 1 : 0);
      var stray = r() < 0.6 ? picks[n] : null, total = 0;
      each(want, function (k, q) { total += R.price(k) * q; });
      var b = R.bill(total), chg = b - total, cplist = R.change(chg);
      var dA = Math.max(1, Math.min.apply(null, Object.keys(want).map(R.price))), alt = [total, total + dA, total - dA > 0 ? total - dA : total + 2 * dA].filter(function (v, ix, arr) { return arr.indexOf(v) === ix; });
      while (alt.length < 3) alt.push(total + 10 * alt.length + 1);
      var amts = shuffle(alt, r);
      var cOpts = shuffle([R.coinText(cplist), R.coinText(R.change(chg + 5)), R.coinText(R.change(chg > 0 ? chg - 1 : chg + 1))].filter(function (v, ix, arr) { return arr.indexOf(v) === ix; }), r);
      var tiles = shuffle(Object.keys(want).concat(stray ? [stray] : []), r);
      var ask = '我要' + Object.keys(want).map(function (k) { return nm(k) + (want[k] > 1 ? ' ' + want[k] + ' 個' : ''); }).join('、') + (stray ? '。旁邊那個' + nm(stray) + '不是我的。' : '。');
      out.push({ k: 'buy', who: who, ask: ask, want: want, tiles: tiles, total: total, bill: b, chg: chg, coins: R.coinText(cplist), amts: amts, cOpts: cOpts });
    }
    return out;
  };
  // 補貨小遊戲：6 樣商品，放到對的貨架
  R.restockSet = function (day, si) {
    var r = rng(hash('rs:' + day + ':' + si)), pick = function (k, n) { return shuffle(SHELVES.filter(function (x0) { return x0.k === k; })[0].items.filter(function (c0) { return R.onSale(c0, day); }), r).slice(0, n).map(function (c0) { return { code: c0, shelf: k }; }); };
    return shuffle(pick('fridge', 3).concat(pick('bento', 1), pick('snack', 1), pick('daily', 1)), r);
  };
  // 檢查庫存：6 樣，少於 3 個的要補
  R.stockSet = function (x, day, si) {
    var r = rng(hash('ck:' + day + ':' + si)), low = SHELVES[0].items.filter(function (k) { return (x.sh.s[k] || 0) < 3 && R.onSale(k, day); });
    var rest = shuffle(Object.keys(x.sh.s).filter(function (k) { return low.indexOf(k) < 0 && x.sh.s[k] >= 3; }), r);
    return shuffle(low.slice(0, 3).concat(rest.slice(0, 6 - Math.min(3, low.length))), r).map(function (k) { return { code: k, n: x.sh.s[k] || 0 }; });
  };
  // 開班：冷藏櫃的飲料上一班賣掉不少（這班要補）
  R.shiftOpenStock = function (x, day, si) {
    var r = rng(hash('op:' + day + ':' + si)), drinks = SHELVES[0].items.filter(function (k) { return R.onSale(k, day); });
    shuffle(drinks, r).slice(0, 3).forEach(function (k, i) { x.sh.s[k] = Math.min(x.sh.s[k] || 0, i); });
  };
  R.interviewQs = function (day, n) { var r = rng(hash('iv:' + day + ':' + n)); return shuffle(TXT.interview.map(function (q, i) { return i; }), r).slice(0, 3); };
  R.trashSet = function (day) { var r = rng(hash('tr:' + day)), rc = TXT.trash.filter(function (t) { return t[1] === 'rc'; }), fd = TXT.trash.filter(function (t) { return t[1] === 'fd'; }), gn = TXT.trash.filter(function (t) { return t[1] === 'gn'; }); return shuffle([shuffle(rc, r)[0], shuffle(fd, r)[0], shuffle(gn, r)[0]], r); };
  R.typingSet = function (day, n) { var r = rng(hash('ty:' + day + ':' + n)); return shuffle(TXT.typing, r).slice(0, 3); };
  R.typingPay = function (s, acc) { return Math.round((120 + ((s.attr && s.attr.int) || 10) * 4) * cl(acc, 0, 1)); };

  // ---------- 信箱：照遊戲天數與真實季節產生 ----------
  R.mail = function (s, x, relax) {
    var out = [], L = TXT.letters;
    out.push({ id: 'm1', d: 1, from: '公寓管理處', t: '歡迎入住', b: '鑰匙、門禁卡都放在玄關。房租每 30 天一期，帳單會寄到信箱，在一樓管理處繳就可以。' });
    for (var d = Math.max(2, s.day - 13); d <= s.day; d++) if (d % 2 === 1) { var tp = L[(d * 7 + 3) % L.length]; out.push({ id: 'm' + d, d: d, from: tp.from, t: tp.t, b: tp.b, gift: tp.gift || null }); }
    var w = R.week(s.day), sl = TXT.seasonLetters[s.season]; if (sl) out.push({ id: 's' + s.season + w, d: Math.max(1, w * 7 + 1), from: sl.from, t: sl.t, b: sl.b });
    var ri = R.rentInfo(s, x, relax);
    if (!relax && ri.canPay) out.push({ id: 'r' + ri.period, d: Math.min(s.day, ri.opens), bill: 1, from: '公寓管理處', t: '房租帳單：第 ' + ri.period + ' 期', b: '這一期房租 ' + ri.amount + ' NC，繳費日是第 ' + ri.due + ' 天。' + (ri.late ? '已經遲繳 ' + ri.late + ' 天了，有空到一樓管理處繳就好（不會被趕出去）。' : '請到一樓管理處繳。') });
    return out.sort(function (a, b) { return b.d - a.d; });
  };
  R.unread = function (list, x) { return list.filter(function (m) { return x.mail.r.indexOf(m.id) < 0 || (m.gift && x.mail.g.indexOf(m.id) < 0); }).length; };

  // ---------- 動作的條件（回傳 '' 表示可以；字串是原因；[種類, 原因] 指定原因種類） ----------
  function plushCount(s) { return (s.items || []).filter(function (it) { return /^place\.plush\./.test(it.id) || it.cat === '玩偶'; }).length; }
  function edible(s) { var C = CAT(); return Object.keys(s.inv || {}).filter(function (k) { var it = C && C.get(k); return s.inv[k] > 0 && it && it.use && (FOOD_CATS.indexOf(it.cat) >= 0 || /^(toast|drink)\./.test(k)); }); }
  function dishes(s) { var C = CAT(); return Object.keys(s.inv || {}).filter(function (k) { var it = C && C.get(k); return s.inv[k] > 0 && it && it.use && (it.cat === '家常菜' || it.cat === '便當熟食' || /^toast\./.test(k)); }); }
  function heatable(s) { return ['cvs.bento', 'cvs.onigiri', 'cvs.sandwich', 'place.cvs.sweetpotato'].concat(Object.keys(s.inv || {}).filter(function (k) { return /^place\.dish\./.test(k); })).filter(function (k) { return (s.inv || {})[k] > 0; }); }
  R.missing = function (s, inv) { var k = Object.keys(inv || {}).filter(function (k0) { return ((s.inv || {})[k0] || 0) < inv[k0]; })[0]; return k ? nm(k) : ''; };
  function recipesAt(at) { return RECIPES.filter(function (r) { return r.at === at; }); }
  function canRecipe(c, at) { var rs = recipesAt(at); if (rs.some(function (r) { return !R.missing(c.s, r.inv); })) return ''; return ['lack', '缺少材料：' + R.missing(c.s, rs[0].inv) + '（看看食譜）']; }
  var CAN = {
    curtainOpen: function (c) { return c.x.h.cur ? '窗簾拉著，先拉開' : ''; },
    airOk: function (c) { return !c.x.h.win && (c.s.wx === 'rain' || c.s.wx === 'storm') ? '外面在下雨，開窗雨會潑進來' : ''; },
    lightOk: function (c) { var m = c.s.min; return (m < 360 || m >= 1080) && !(c.x.h.lamp.on && !R.blackout(c.s) && R.broken(c.s) !== 'light') ? '太暗了，先把電燈打開' : ''; },
    hasPlush: function (c) { return plushCount(c.s) ? '' : '櫃子還是空的，先擺一隻玩偶上去'; },
    volOk: function (c) { return c.s.night && c.x.h.aud.vol === 'loud' ? '晚上音量太大會吵到鄰居，先調小聲' : ''; },
    acOn: function (c) { return c.x.h.ac ? '' : '冷暖氣還沒開'; },
    anyOn: function (c) { var h = c.x.h; return h.lamp.on || h.ac || h.aud.on ? '' : '燈和電器都已經關了'; },
    hasFood: function (c) { return edible(c.s).length ? '' : ['lack', '缺少材料：冰箱是空的（可以去便利商店買）']; },
    canStove: function (c) { return canRecipe(c, 'stove'); },
    canOven: function (c) { return canRecipe(c, 'oven'); },
    tableFood: function (c) { return dishes(c.s).length ? '' : ['lack', '缺少材料：沒有現成的飯菜（先做菜或買便當）']; },
    washIdle: function (c) { var w = c.x.h.wash; return w ? (w.e > R.T(c.s) ? '洗衣機正在洗' : '洗好的衣服還沒取出') : (R.doseLack(c, ['det', 1]) ? ['lack', '缺少材料：洗衣精'] : ''); },
    washDone: function (c) { var w = c.x.h.wash; return !w ? '洗衣機裡沒有衣服' : w.e > R.T(c.s) ? '還在洗（還要 ' + (w.e - R.T(c.s)) + ' 分）' : ''; },
    needWater: function (c) { var p = R.plant(c.x.h.pl, c.s.day); return p.st !== 'grow' ? '現在不用澆水' : p.today ? '今天澆過水了（明天再澆）' : ''; },
    sunny: function (c) { return c.s.min < 420 || c.s.min >= 1020 ? '要白天（07:00–17:00）才曬得到太陽' : (c.s.wx === 'rain' || c.s.wx === 'storm' || c.s.wx === 'fog') ? '今天沒有太陽' : ''; },
    nightOnly: function (c) { return c.s.night ? '' : '晚上 19:00 以後才看得到夜景'; },
    alleyHome: function (c) { return c.s.homeDist === 'alley' ? '' : '你住在' + (c.s.homeName || '霓虹中心') + '，樓下沒有舊巷便利商店'; },
    parcelHere: function (c) { return c.x.pk.some(function (p) { return p.d <= c.s.day; }) ? '' : (c.x.pk.length ? '包裹還在路上（第 ' + c.x.pk[0].d + ' 天到）' : '沒有可以領的包裹'); },
    rentDue: function (c) { var ri = R.rentInfo(c.s, c.x, c.relax); if (ri.relax) return '輕鬆模式：不收房租'; if (!ri.canPay) return '第 ' + ri.period + ' 期第 ' + ri.due + ' 天才要繳（第 ' + ri.opens + ' 天起可以繳）'; return c.s.coin < ri.amount ? ['coin', '霓幣不夠（要 ' + ri.amount + ' NC）'] : ''; },
    isBroken: function (c) { var b = R.broken(c.s); if (!b) return '家裡的設備都正常'; return c.s.coin < FIX[b][1] ? ['coin', '霓幣不夠（修' + FIX[b][0] + '要 ' + FIX[b][1] + ' NC）'] : ''; },
    weekly: function (c) { return c.x.bd === R.week(c.s.day) ? '這週的活動已經參加過了' : ''; },
    lwIdle: function (c) { return c.x.lb.w ? '你的衣服還在洗衣房' : ''; },
    lwDone: function (c) { var w = c.x.lb.w; return !w ? '洗衣房裡沒有你的衣服' : w.e > R.T(c.s) ? '還在洗（還要 ' + (w.e - R.T(c.s)) + ' 分）' : ''; },
    trashTodo: function (c) { return c.x.tr === c.s.day ? '今天的垃圾已經分好了' : ''; },
    odenOk: function (c) { var p = R.price('cvs.oden'); if (!((c.x.sh.s || {})['cvs.oden'] > 0)) return ['lack', '缺少材料：關東煮賣完了']; return c.s.coin < p ? ['coin', '霓幣不夠（要 ' + p + ' NC）'] : ''; },
    heatFood: function (c) { return heatable(c.s).length ? '' : ['lack', '缺少材料：背包裡沒有便當或飯糰']; },
    ivOk: function (c) { return c.x.job.iv[0] === c.s.day ? '今天面試過了，明天再來' : ''; },
    restockTodo: function (c) { return c.x.job.cur && c.x.job.cur.t.rs ? '這班已經補好貨了' : c.x.job.cur ? R.workCheck(c.x.job.cur, c.s) : ''; },
    cleanTodo: function (c) { var t = c.x.job.cur && c.x.job.cur.t; return t && t.cl && t.cl[0] ? '這班已經擦過了' : c.x.job.cur ? R.workCheck(c.x.job.cur, c.s) : ''; }
  };
  var VIS = {
    brokenHere: function (c, o) { return !!o.fix && R.broken(c.s) === o.fix; },
    wos: function () { return !!(W.WOS && typeof W.WOS.go === 'function'); },
    audOn: function (c) { return !!c.x.h.aud.on; },
    potEmpty: function (c) { return !c.x.h.pl; },
    growing: function (c) { return R.plant(c.x.h.pl, c.s.day).st === 'grow'; },
    bloom: function (c) { return R.plant(c.x.h.pl, c.s.day).st === 'bloom'; },
    dead: function (c) { return R.plant(c.x.h.pl, c.s.day).st === 'dead'; },
    notHired: function (c) { return !c.x.job.h; },
    hired: function (c) { return !!c.x.job.h; }
  };
  var LAB = {
    win: function (c) { return c.x.h.win ? '關上窗戶' : '開窗通風'; },
    cur: function (c) { return c.x.h.cur ? '拉開窗簾' : '拉上窗簾'; },
    lamp: function (c) { return c.x.h.lamp.on ? '關燈' : '開燈'; },
    ac: function (c) { return (c.x.h.ac ? '關掉' : '打開') + R.acName(c.s); },
    rent: function (c) { var ri = R.rentInfo(c.s, c.x, c.relax); return ri.relax ? '繳房租（輕鬆模式：不收）' : '繳第 ' + ri.period + ' 期房租 ' + ri.amount + ' NC'; },
    repair: function (c) { var b = R.broken(c.s); return b ? '叫師傅修' + FIX[b][0] + '（' + FIX[b][1] + ' NC）' : '報修'; },
    board: function (c) { return '參加這週的「' + TXT.board[R.week(c.s.day) % TXT.board.length][0] + '」'; },
    pay: function (c) { var n = 0; each(c.bag || {}, function (k, v) { n += v; }); return '結帳（購物袋 ' + n + ' 件）'; },
    work: function (c) { return R.onShift(c) ? '回到店員工作面板（上班中）' : c.x.job.cur ? '結算上一班' : '上班打卡'; }
  };
  R.acName = function (s) { return s.season === 'winter' ? '暖氣' : s.season === 'summer' ? '冷氣' : '空調'; };

  // ---------- 動作的效果（照現況調整 fx、故事文字） ----------
  var DYN = {
    nap: function (c, o, a, P) { var h = c.x.h, b = 0, why = []; if (h.cur) { b += 2; why.push('窗簾拉上了'); } if (c.s.day - h.sheet <= 7) { b += 2; why.push('床單是乾淨的'); } if (!h.lamp.on || h.lamp.b === 'dim') { b += 1; why.push('燈光很暗'); } if (h.ac && (c.s.season === 'winter' || c.s.season === 'summer') && !R.blackout(c.s)) { b += 2; why.push(R.acName(c.s) + '開著'); } P.fx.en += b; if (why.length) P.log += '（' + why.join('、') + '，睡得特別好）'; },
    cozy: function (c, o, a, P) { var h = c.x.h; if (h.lamp.on && h.lamp.k === 'warm' && h.lamp.b !== 'bright') { P.fx.mood += 2; P.log += '暖黃的燈光讓人很放鬆。'; } },
    dress: function (c, o, a, P) { P.log = (TXT.dress[c.s.wx] || TXT.dress.clear) + (c.s.season === 'winter' ? '天冷，多加了一條圍巾。' : ''); },
    mirror: function (c, o, a, P) { var s = c.s; P.log = '你看了看鏡子裡的自己——' + (s.en < 30 ? '有點累，今天早點休息吧。' : s.food < 30 ? '肚子好像餓了，先吃點東西。' : s.mood < 35 ? '心情有點低，沒關係，慢慢來。' : '精神不錯，今天也加油。'); },
    photo: function (c, o, a, P) { var s = c.s, bonus = c.x.h.dress === s.day; if (bonus) P.fx.mood += 1; P.fx.items = [{ id: 'place.photo.' + s.day, n: '穿搭照・第 ' + s.day + ' 天', cat: '照片', from: '全身鏡', note: (s.wxName || '') + '天的' + ({ winter: '冬日', spring: '春日', summer: '夏日', autumn: '秋日' }[s.season] || '') + '穿搭' + (bonus ? '，照天氣挑的衣服' : '') + '。' }]; },
    view: function (c, o, a, P) { var s = c.s, V = TXT.view[s.homeDist] || TXT.view.other; P.log = '你望向窗外。' + V[R.tod(s.min)] + (TXT.wx[s.wx] || '') + (TXT.season[s.season] || ''); },
    air: function (c, o, a, P) { if (c.x.h.win) { P.log = '你把窗戶關上了。'; return; } if (c.x.h.airD !== c.s.day) { P.fx.mood = 3; P.fx.en = 2; P.log = '你打開窗，冷冷的新鮮空氣灌進來，腦袋清醒多了。'; } else P.log = '你又把窗戶打開了。'; },
    news: function (c, o, a, P) { var s = c.s, L = TXT.news.slice(); if (R.blackout(s)) L.unshift('城市新聞：部分地區今天停電，電力公司正在搶修。'); P.log = '你打開電視——' + L[(s.day * 3 + Math.floor(s.min / 120)) % L.length]; },
    music: function (c, o, a, P) { var au = c.x.h.aud; P.log = '你放了「' + (TXT.music[au.pl] || '歌單') + '」，音量' + ({ soft: '小小聲', mid: '剛剛好', loud: '開得很大' }[au.vol] || '') + '。'; if (au.vol === 'mid') P.fx.mood += 1; },
    fishWatch: function (c, o, a, P) { var gap = c.s.day - c.x.h.fish; if (gap >= 3) { P.fx.mood = 1; P.log = '魚游得有點慢，好像餓了，記得餵牠們。'; } else P.log = '霓虹燈魚在水草間繞圈，看著看著心就靜下來了。'; },
    pet: function (c, o, a, P) { var n = c.pet || '寵物'; P.log = a.id === 'pat' ? '你摸摸' + n + '的頭，牠瞇起眼睛蹭了蹭你的手。' : '你陪' + n + '玩了半小時，牠開心得在屋裡跑來跑去。'; },
    study: function (c, o, a, P) { var l = c.x.h.lamp; if (l.on && l.b === 'bright' && l.k !== 'warm') { P.fx.en = -4; P.log += '燈光明亮，讀起來不太累。'; } },
    washTake: function (c, o, a, P) { var q = (c.x.h.wash || {}).q || 2; P.fx.mood = q === 2 ? 4 : q === 3 ? 2 : 1; P.log = q === 2 ? '衣服洗得乾乾淨淨，你把它們晾在陽台。' : q === 3 ? '洗衣精放太多，多沖了一次，衣服有點硬。' : '洗衣精放太少，有幾件好像沒洗乾淨。'; },
    nightView: function (c, o, a, P) { P.log = '你在陽台看夜景。' + (TXT.view[c.s.homeDist] || TXT.view.other).night; },
    parcel: function (c, o, a, P) { var p = c.x.pk.filter(function (q) { return q.d <= c.s.day; })[0]; if (!p) return; P.parcel = p.id; P.fx.inv = cp(p.inv); P.log = '你領到了包裹：' + Object.keys(p.inv).map(function (k) { return nm(k) + ' ×' + p.inv[k]; }).join('、') + '。'; },
    rent: function (c, o, a, P) { var ri = R.rentInfo(c.s, c.x, c.relax); P.fx.coin = -ri.amount; P.amount = ri.amount; P.log = '你在管理處繳了第 ' + ri.period + ' 期房租 ' + ri.amount + ' NC。陳姐：「收到囉，收據放你信箱。」'; },
    repair: function (c, o, a, P) { var b = R.broken(c.s); if (!b) return; P.fx.coin = -FIX[b][1]; P.fx.flags = { 'home.broken': null }; P.log = '維修師傅來了一小時，把' + FIX[b][0] + '修好了（' + FIX[b][1] + ' NC）。'; },
    boardJoin: function (c, o, a, P) { var e = TXT.board[R.week(c.s.day) % TXT.board.length], r0 = {}; r0[c.s.homeDist || 'alley'] = 2; P.fx.rep = r0; P.log = '你參加了社區的「' + e[0] + '」。' + e[1] + '鄰居們都記住你了。'; },
    neighbor: function (c, o, a, P) { P.log = '你在大堂跟鄰居聊了一下：' + TXT.neighbor[(c.s.day + Math.floor(c.s.min / 60)) % TXT.neighbor.length]; },
    plush: function (c, o, a, P) { var n = (c.x.h.plush || 0) + 1; P.fx.items = [{ id: 'place.plush.' + n, n: '小熊玩偶・第 ' + n + ' 隻', cat: '玩偶', from: '玩偶櫃', note: '第 ' + c.s.day + ' 天擺上玩偶櫃。' }]; },
    odenEat: function (c, o, a, P) { var p = R.price('cvs.oden'); P.fx.coin = -p; P.fx.food = 24; P.fx.mood = 5; P.log = '你在店裡吃了一份熱騰騰的關東煮（' + p + ' NC），湯頭很暖。'; P.rc = [['cvs.oden', 1, p]]; }
  };
  var POST = {
    sheet: function (c) { c.x.h.sheet = c.s.day; },
    dress: function (c) { c.x.h.dress = c.s.day; },
    winToggle: function (c) { c.x.h.win = c.x.h.win ? 0 : 1; if (c.x.h.win) c.x.h.airD = c.s.day; },
    curToggle: function (c) { c.x.h.cur = c.x.h.cur ? 0 : 1; },
    lampToggle: function (c) { c.x.h.lamp.on = c.x.h.lamp.on ? 0 : 1; },
    acToggle: function (c) { c.x.h.ac = c.x.h.ac ? 0 : 1; },
    audOn: function (c) { c.x.h.aud.on = 1; },
    audOff: function (c) { c.x.h.aud.on = 0; },
    allOff: function (c) { c.x.h.lamp.on = 0; c.x.h.ac = 0; c.x.h.aud.on = 0; },
    fed: function (c) { c.x.h.fish = c.s.day; },
    plush: function (c) { c.x.h.plush = (c.x.h.plush || 0) + 1; },
    deco: function (c) { c.x.h.deco = c.s.day + 2; },
    washTake: function (c) { c.x.h.wash = null; },
    sow: function (c) { c.x.h.pl = { d: c.s.day, w: c.s.day, n: 0 }; },
    water: function (c) { var p = c.x.h.pl; if (p) { p.w = c.s.day; p.n += 1; } },
    potClear: function (c) { c.x.h.pl = null; },
    parcel: function (c, o, a, P) { c.x.pk = c.x.pk.filter(function (p) { return p.id !== P.parcel; }); },
    rent: function (c, o, a, P) { c.x.rent.p += 1; c.x.rent.log.push([c.s.day, P.amount || 0]); },
    boardJoin: function (c) { c.x.bd = R.week(c.s.day); },
    lwStart: function (c) { c.x.lb.w = { e: R.T(c.s) + 5 + 60 }; },
    lwTake: function (c) { c.x.lb.w = null; },
    odenEat: function (c, o, a, P) { c.x.sh.s['cvs.oden'] = Math.max(0, (c.x.sh.s['cvs.oden'] || 0) - 1); R.receipt(c, P.rc, 0, 0, false); },
    cleanCooler: function (c) { var cur = c.x.job.cur, t = cur && cur.t; if (t) { t.cl = t.cl || [0, 0, 0]; t.cl[0] = 1; cur.wm = (cur.wm || 0) + R.TASK_MIN.cl; } }
  };
  // 物件自己的狀態（使用中、已被占用、完成…）；沒有就交給動作推算
  var OST = {
    'HM-008': function (c) { if (c.s.flags && c.s.flags['pet.has'] && (c.s.day * 7 + Math.floor(c.s.min / 60)) % 4 === 0) return { k: 'taken', why: (c.pet || '寵物') + '睡在沙發上，捨不得叫醒牠' }; },
    'HM-022': function (c) { var w = c.x.h.wash, T = R.T(c.s); if (w && w.e > T) return { k: 'busy', why: '還要 ' + (w.e - T) + ' 分' }; if (w) return { k: 'done', why: '洗好了，記得取出晾乾' }; },
    'HM-026': function (c) { var p = R.plant(c.x.h.pl, c.s.day); if (p.st === 'dead') return { k: 'fix', why: '花枯掉了，清掉可以重種' }; if (p.st === 'bloom') return { k: 'done', why: '開花了，可以剪下來' }; if (p.st === 'grow' && p.today) return { k: 'cool', why: '今天澆過水了' }; },
    'AP-003': function (c) { var L = R.mail(c.s, c.x, c.relax); if (!R.unread(L, c.x)) return { k: 'done', why: '信都看過了' }; },
    'AP-004': function (c) { if (!c.x.pk.length) return { k: 'done', why: '沒有待領的包裹' }; if (!c.x.pk.some(function (p) { return p.d <= c.s.day; })) return { k: 'busy', why: '配送中，第 ' + c.x.pk[0].d + ' 天到' }; },
    'AP-007': function (c) { if (c.s.min >= 420 && c.s.min < 510) return { k: 'taken', why: '等車的住戶坐滿了（08:30 後空出來）' }; },
    'AP-009': function (c) { var w = c.x.lb.w, T = R.T(c.s); if (w && w.e > T) return { k: 'busy', why: '你的衣服還要 ' + (w.e - T) + ' 分' }; if (w) return { k: 'done', why: '洗好了，記得取回' }; if (c.s.day % 2 === 0 && c.s.min >= 1140 && c.s.min < 1260) return { k: 'taken', why: '其他住戶正在用（21:00 後空出來）' }; },
    'AP-010': function (c) { if (c.x.tr === c.s.day) return { k: 'done', why: '今天的垃圾分好了' }; },
    'OL-006': function (c) { var m = c.s.min; if ((m >= 720 && m < 750) || (m >= 1080 && m < 1110)) return { k: 'taken', why: '吃飯時間客人在排隊（' + R.hm(m < 750 ? 750 : 1110) + ' 後空出來）' }; },
    'OL-007': function (c) { if (R.onShift(c)) return { k: 'busy', why: '你正在上班（班次 ' + R.hm(SHIFTS[c.x.job.cur.s][0]) + '–' + R.hm(SHIFTS[c.x.job.cur.s][1]) + '）' }; }
  };

  // ---------- 檢查一個動作能不能做 ----------
  function venueOf(o) { return VENUES[o.v]; }
  function powerOff(c, o) { return (venueOf(o).power || o.power || o.needPower) && R.blackout(c.s); }
  R.visible = function (c, o, a) { return !a.vis || !VIS[a.vis] || VIS[a.vis](c, o, a); };
  R.label = function (c, o, a) { return a.lab && LAB[a.lab] ? LAB[a.lab](c, o, a) : a.label; };
  R.check = function (c, o, a) {
    var s = c.s, x = c.x, n = a.needs || {}, bad = function (k, why, left) { return { ok: false, k: k, why: why, left: left || 0 }; };
    if (a.soon) return bad('soon', '尚未開放');
    if (a.mini && !(W.NeonMini && W.NeonMini[a.mini] && typeof W.NeonMini[a.mini].open === 'function')) return bad('soon', '尚未開放');
    if (powerOff(c, o) || (a.needPower && R.blackout(s))) return bad('closed', '暫停營業（停電）');
    var hrs = o.hours || venueOf(o).hours; if (!a.always && !R.isOpen(hrs, s.min)) return bad('closed', '暫停營業（營業時間 ' + R.hrs(hrs) + '）');
    if (o.fix && R.broken(s) === o.fix && !a.fixAct) return bad('fix', '需要維護（' + FIX[o.fix][0] + '壞了，到管理處叫維修）');
    if (n.flag && !(s.flags && s.flags[n.flag])) return bad('locked', a.lockWhy || '還沒解鎖');
    if (n.role === 'clerk' && !x.job.h) return bad('role', '要先成為店員（到收銀台應徵）');
    if (n.role === 'shift' && !R.onShift(c)) return bad('role', '店員上班時才能做（先到收銀台上班）');
    var ost = OST[o.code] && OST[o.code](c, o); if (ost && ost.k === 'taken' && !a.aux) return bad('taken', '已被占用（' + ost.why + '）');
    if (a.hours && !R.isOpen(a.hours, s.min)) return bad('time', '只在 ' + R.hrs(a.hours) + ' 可以做');
    if (a.can && CAN[a.can]) { var w = CAN[a.can](c, o, a); if (w) return Array.isArray(w) ? bad(w[0], w[1]) : bad('can', w); }
    var left = R.coolLeft(c, o, a); if (left > 0) return a.cool === 'day' ? bad('day', '今天已經做過了（明天再來）', left) : bad('cool', '冷卻中（還要 ' + left + ' 分）', left);
    if (a.cap && R.capUsed(c, o, a) >= a.cap) return bad('cap', '今天的次數用完了（每天 ' + a.cap + ' 次）');
    if (n.coin && s.coin < n.coin) return bad('coin', '霓幣不夠（要 ' + n.coin + ' NC）');
    if (n.inv) { var miss = R.missing(s, n.inv); if (miss) return bad('lack', '缺少材料：' + miss); }
    if (a.dose) { var dl = R.doseLack(c, a.dose); if (dl) return bad('lack', dl); }
    if (a.min && s.min + a.min > 1440) return bad('late', '太晚了，今天來不及');
    if (a.ap && s.ap < a.ap) return bad('ap', '行動力不夠');
    return { ok: true, k: '', why: '' };
  };
  // ---------- 物件狀態：必定是 9 種之一 ----------
  R.state = function (c, o) {
    var mk = function (k, why) { var S = STATES[k]; return { k: k, label: S[0] + (why ? '（' + why + '）' : ''), tone: S[1], why: why || '' }; };
    var s = c.s;
    if (powerOff(c, o)) return mk('closed', '停電');
    var hrs = o.hours || venueOf(o).hours; if (!R.isOpen(hrs, s.min)) return mk('closed', '營業時間 ' + R.hrs(hrs));
    if (o.fix && R.broken(s) === o.fix) return mk('fix', FIX[o.fix][0] + '壞了');
    if (o.lock && !(s.flags && s.flags[o.lock])) return mk('locked', o.lockWhy || '還沒解鎖');
    var ost = OST[o.code] && OST[o.code](c, o); if (ost) return mk(ost.k, ost.why);
    var acts = o.actions.filter(function (a) { return R.visible(c, o, a) && !a.soon; }), ck = acts.map(function (a) { return R.check(c, o, a); });
    if (ck.some(function (r) { return r.ok; })) return mk('ready');
    var main = ck.filter(function (r, i) { return !acts[i].aux; });
    if (main.length && main.every(function (r) { return r.k === 'day' || r.k === 'cap'; })) return mk('done', '今天的份做完了');
    var cool = main.filter(function (r) { return r.k === 'cool' || r.k === 'day'; });
    if (cool.length && main.every(function (r) { return r.k === 'cool' || r.k === 'day' || r.k === 'cap'; })) return mk('cool', '還要 ' + Math.min.apply(null, cool.map(function (r) { return r.left; })) + ' 分');
    var lack = main.filter(function (r) { return r.k === 'lack'; })[0]; if (lack) return mk('lack', lack.why.replace(/^缺少材料：?/, ''));
    var role = main.filter(function (r) { return r.k === 'role' || r.k === 'locked'; })[0]; if (role) return mk('locked', role.why);
    // 霓幣／行動力不夠：九種狀態裡最接近的是「缺少材料」
    var coin = main.filter(function (r) { return r.k === 'coin' || r.k === 'ap'; })[0]; if (coin) return mk('lack', coin.why);
    // 只要有可見的主要動作而且全部不能做，就不能顯示「可使用」
    if (main.length) { var w0 = main[0]; return mk(w0.k === 'closed' || w0.k === 'time' || w0.k === 'late' ? 'closed' : w0.k === 'taken' ? 'taken' : w0.k === 'fix' ? 'fix' : 'cool', w0.why); }
    if (ck.length) return mk('cool', ck[0].why);
    return mk('ready');
  };
  // 動作的副標：花多久、要多少錢／材料、會怎樣
  R.fxText = function (fx) {
    var p = [], L = { en: '精力', food: '飽食', mood: '心情' };
    ['en', 'food', 'mood'].forEach(function (k) { if (fx[k]) p.push(L[k] + ' ' + (fx[k] > 0 ? '+' : '') + fx[k]); });
    if (fx.coin) p.push((fx.coin > 0 ? '+' : '−') + Math.abs(fx.coin) + ' NC');
    each(fx.attr, function (k, v) { p.push({ cha: '魅力', int: '智力', phy: '體能', eq: '情商', cre: '創意', fin: '財商', hp: '健康' }[k] + ' +' + v); });
    each(fx.rep, function (k, v) { p.push('聲望 +' + v); });
    each(fx.inv, function (k, v) { p.push((v > 0 ? '得到 ' : '用掉 ') + nm(k) + ' ×' + Math.abs(v)); });
    (fx.items || []).forEach(function (it) { p.push('收藏：' + it.n); });
    if (fx.min) p.push('花 ' + fx.min + ' 分');
    return p.join('、');
  };
  R.sub = function (c, o, a) { if (a.sub) return a.sub; if (a.ui || a.nav) return ''; var P = R.plan(c, o, a); return R.fxText(P.fx); };
  R.tidy = function (fx) {
    ['en', 'food', 'mood'].forEach(function (k) { if (fx[k] != null) { fx[k] = cl(Math.round(fx[k]), -40, 40); if (!fx[k]) delete fx[k]; } });
    ['coin', 'min', 'ap'].forEach(function (k) { if (fx[k] != null) { fx[k] = Math.round(fx[k]); if (!fx[k]) delete fx[k]; } });
    if (fx.min) fx.min = cl(fx.min, 0, 240);
    ['inv', 'attr', 'rep'].forEach(function (k) { if (fx[k]) { each(fx[k], function (kk, v) { if (!v) delete fx[k][kk]; }); if (!Object.keys(fx[k]).length) delete fx[k]; } });
    return fx;
  };
  R.plan = function (c, o, a) {
    var fx = cp(a.fx || {}), n = a.needs || {}, P = { fx: fx, log: a.log || '' };
    ['en', 'food', 'mood'].forEach(function (k) { fx[k] = fx[k] || 0; });
    if (a.min) fx.min = (fx.min || 0) + a.min;
    if (a.ap) fx.ap = a.ap;
    if (n.coin) fx.coin = (fx.coin || 0) - n.coin;
    if (n.inv) { fx.inv = fx.inv || {}; each(n.inv, function (k, v) { fx.inv[k] = (fx.inv[k] || 0) - v; }); }
    if (a.dose && (c.x.h.dose[a.dose[0]] || 0) < a.dose[1]) { var dc = DOSE[a.dose[0]].code; fx.inv = fx.inv || {}; fx.inv[dc] = (fx.inv[dc] || 0) - 1; P.openNew = 1; }
    if (a.dyn && DYN[a.dyn]) DYN[a.dyn](c, o, a, P);
    R.tidy(fx);
    return P;
  };
  // 套用成功後：記冷卻、每天次數、用量、自己的進度
  R.commit = function (c, o, a, P) {
    var x = c.x, key = R.key(o, a), T1 = R.T(c.s) + (P.fx.min || 0);
    if (a.cool === 'day') x.cd[key] = (c.s.day + 1) * 1440; else if (a.cool) x.cd[key] = T1 + a.cool;
    if (a.cap) { var u = x.cap[key]; x.cap[key] = [c.s.day, (u && u[0] === c.s.day ? u[1] : 0) + 1]; }
    if (a.dose) { var dk = a.dose[0]; x.h.dose[dk] = (P.openNew ? DOSE[dk].per : 0) + (x.h.dose[dk] || 0) - a.dose[1]; }
    if (a.post && POST[a.post]) POST[a.post](c, o, a, P);
  };
  // 一次 H.apply；失敗什麼都不記
  R.exec = function (H, c, o, a, P) {
    if (Object.keys(P.fx).length) { var r = H.apply(P.fx, 'place'); if (!r || !r.ok) return { ok: false, err: (r && r.err) || '沒有成功' }; }
    R.commit(c, o, a, P);
    return { ok: true };
  };
  // 電子收據（最近 30 筆）
  R.receipt = function (c, lines, disc, fee, ship) {
    var x = c.x; x.no = (x.no || 0) + 1;
    var tot = lines.reduce(function (t, l) { return t + l[1] * l[2]; }, 0) - (disc || 0) + (fee || 0);
    var r0 = { no: x.no, d: c.s.day, m: c.s.min, l: lines, c: disc || 0, f: fee || 0, t: tot, h: ship ? 1 : 0 };
    x.rc.push(r0); x.rc = x.rc.slice(-30); return r0;
  };
  R.receiptText = function (r0) { return '電子收據 No.' + pad(r0.no) + '｜' + r0.l.map(function (l) { return nm(l[0]) + ' ×' + l[1] + ' ' + l[1] * l[2] + ' NC'; }).join('、') + (r0.c ? '｜舊巷熟客九五折 −' + r0.c + ' NC' : '') + (r0.f ? '｜寄到家運費 ' + r0.f + ' NC' : '') + '｜合計 ' + r0.t + ' NC' + (r0.h ? '｜明天到公寓快遞櫃' : ''); };
  R.useText = function (use) { if (!use) return ''; var u = cp(use), m = u.min; delete u.min; var t = R.fxText(u); return (t ? t : '') + (m ? (t ? '、' : '') + '花 ' + m + ' 分' : ''); };

  // ================= 5. 畫面 =================
  var M = { id: 'place', H: null, x: null, bag: {}, room: 'bed', mg: null, flashT: 0 };
  function H() { return M.H; }
  function X() { if (!M.x) M.x = R.norm(M.H ? M.H.ext('place') : null); return M.x; }
  function reload() { M.x = R.norm(M.H ? M.H.ext('place') : null); }
  function save() { if (!M.H) return; var s = M.H.snap(); R.prune(X(), s); M.H.setExt('place', X()); }
  function petName() { try { var st = M.H.ext('story'), p = st && (st.pet || (st.ext && st.ext.pet)); if (p && typeof p === 'object') return String(p.name || p.n || '').slice(0, 10); if (typeof p === 'string') return p.slice(0, 10); } catch (e) {} return ''; }
  function ctx() { var s = M.H.snap(); return { s: s, x: X(), relax: !!M.H.opt('place.relax'), pet: petName(), bag: M.bag }; }
  var UI = function () { return W.NeonUI; };
  function E(t, a, k) { return W.NeonUI.el(t, a, k); }

  var CSS = [
    '.npl .nui-chip{min-height:44px}',
    '.npl .nui-chips{gap:6px}',
    '.npl-flash{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 14px);transform:translateX(-50%);z-index:9600;width:max-content;max-width:min(92vw,520px);padding:12px 16px;border-radius:16px;background:rgba(14,10,38,.97);box-shadow:inset 0 0 0 1px rgba(143,246,255,.45),0 12px 30px rgba(0,0,0,.5);color:#F2F4FF;font:600 14px/20px "Noto Sans TC",system-ui,sans-serif;text-align:center;pointer-events:none;transition:opacity .25s;word-break:break-word}',
    '.npl-flash.bad{box-shadow:inset 0 0 0 1px rgba(255,140,140,.7),0 12px 30px rgba(0,0,0,.5);color:#FFD6D6}',
    '.npl-err{margin:8px 2px;padding:10px 12px;border-radius:14px;background:rgba(255,120,140,.12);box-shadow:inset 0 0 0 1px rgba(255,140,160,.35);color:#FFD6DC;font-size:13px;line-height:20px}',
    '.npl-ok{margin:8px 2px;padding:10px 12px;border-radius:14px;background:rgba(143,246,255,.08);box-shadow:inset 0 0 0 1px rgba(143,246,255,.3);color:#DDFBFF;font-size:13px;line-height:20px}',
    '.npl-sec{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:10.5px;letter-spacing:.22em;color:#8FF6FF;margin:16px 2px 4px;font-weight:700}',
    '.npl-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}',
    '.npl-grid.g3{grid-template-columns:repeat(3,minmax(0,1fr))}',
    '.npl-tile{min-height:56px;border-radius:16px;border:0;padding:8px 10px;font:inherit;font-size:14px;font-weight:700;line-height:19px;color:#F2F4FF;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(190,200,255,.18);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-align:center;word-break:break-word;min-width:0}',
    '.npl-tile small{font-size:11.5px;font-weight:500;color:#A9B3D8}',
    '.npl-tile[aria-pressed="true"]{background:linear-gradient(110deg,rgba(255,79,216,.42),rgba(65,232,255,.32));box-shadow:inset 0 0 0 1px rgba(255,255,255,.45)}',
    '.npl-tile[disabled]{opacity:.38;cursor:default}',
    '.npl-tile:not([disabled]):active{transform:scale(.97)}',
    '.npl-line{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:16px;background:rgba(0,0,0,.25);box-shadow:inset 0 0 0 1px rgba(190,200,255,.1);margin:8px 0}',
    '.npl-line .t{flex:1;min-width:0}.npl-line .t b{display:block;font-size:14.5px;line-height:20px;word-break:break-word}.npl-line .t span{display:block;font-size:12px;color:#9AA3C6;line-height:17px}',
    '.npl-step{display:flex;align-items:center;gap:4px;flex:none}',
    '.npl-step button{width:44px;height:44px;border-radius:14px;border:0;font:inherit;font-size:20px;line-height:44px;color:#F2F4FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:pointer;padding:0}',
    '.npl-step button[disabled]{opacity:.35;cursor:default}',
    '.npl-step b{min-width:26px;text-align:center;font-size:16px}',
    '.npl-rc{margin:10px 0;padding:14px;border-radius:16px;background:#F4F1EA;color:#2A2438;font-size:13px;line-height:21px;box-shadow:0 10px 30px rgba(0,0,0,.35)}',
    '.npl-rc h4{margin:0 0 4px;font-size:15px;text-align:center;letter-spacing:.12em}.npl-rc .r{display:flex;justify-content:space-between;gap:10px}.npl-rc .r span:first-child{min-width:0;word-break:break-word}.npl-rc hr{border:0;border-top:1px dashed #9C93AE;margin:8px 0}',
    '.npl-ask{margin:8px 0;padding:12px 14px;border-radius:16px;background:linear-gradient(110deg,rgba(155,107,255,.18),rgba(65,232,255,.1));box-shadow:inset 0 0 0 1px rgba(190,200,255,.18);font-size:14.5px;line-height:23px}',
    '.npl-ask b{color:#8FF6FF}',
    '.npl-task{display:flex;align-items:center;gap:10px}.npl-task i{flex:none;width:22px;height:22px;border-radius:11px;box-shadow:inset 0 0 0 2px rgba(190,200,255,.35);font-style:normal;font-size:13px;line-height:22px;text-align:center}.npl-task i.ok{background:#41E8FF;color:#0B0A24;box-shadow:none}',
    '.npl-big{font-size:26px;font-weight:900;letter-spacing:.02em}',
    '.npl-foot2{display:flex;gap:8px}.npl-foot2>*{flex:1}'
  ].join('\n');
  function css() { if (!W.document || W.document.getElementById('nui-place')) return; var st = W.document.createElement('style'); st.id = 'nui-place'; st.textContent = CSS; W.document.head.appendChild(st); }
  function flash(msg, bad) {
    if (!W.document || !msg) return; css();
    var f = W.document.querySelector('.npl-flash'); if (!f) { f = E('div', { class: 'npl-flash', role: 'status', 'aria-live': 'polite' }); W.document.body.appendChild(f); }
    f.className = 'npl-flash' + (bad ? ' bad' : ''); f.textContent = msg; f.style.opacity = '1';
    clearTimeout(M.flashT); M.flashT = setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, bad ? 3200 : 2200);
  }
  // 畫面管理：每個開著的畫面都記住自己的 draw，數值變了就全部重畫（底下那層也會更新狀態）
  var SC = [];
  function openScreen(o, draw) {
    css();
    var sc = { draw: draw, o: o };
    sc.h = UI().open({ kick: o.kick, title: o.title, sub: o.sub, back: !!o.back, onClose: function () { var i = SC.indexOf(sc); if (i >= 0) SC.splice(i, 1); if (!SC.length && M.holdT) { clearTimeout(M.holdT); M.holdT = 0; M.holdUntil = 0; } if (o.onClose) try { o.onClose(); } catch (e) {} redrawAll(); } });
    sc.h.el.classList.add('npl'); if (o.id) sc.h.el.setAttribute('data-npl', o.id);
    SC.push(sc); redraw(sc); return sc;
  }
  // 重要動作後短暫鎖住畫面內容，避免連點打到重畫後同位置的新按鈕
  function hold(ms) {
    M.holdUntil = Date.now() + (ms || 450); clearTimeout(M.holdT);
    M.holdT = setTimeout(function () { M.holdT = 0; M.holdUntil = 0; SC.forEach(function (sc) { if (!sc.h.closed) sc.h.body.style.pointerEvents = ''; }); }, ms || 450);
  }
  function redraw(sc) {
    if (sc.h.closed) return; var top = sc.h.body.scrollTop; sc.h.clear();
    sc.h.body.style.pointerEvents = M.holdUntil && Date.now() < M.holdUntil ? 'none' : '';
    try { sc.draw(sc.h, sc); } catch (e) { console.warn('[新霓市・場所]', e); sc.h.body.appendChild(UI().note('畫面出了點問題：' + (e && e.message))); }
    sc.h.body.scrollTop = top;
  }
  function redrawAll() { SC.slice().forEach(redraw); }
  function closeTop() { var sc = SC[SC.length - 1]; if (sc) sc.h.close(); }
  function sec(h, t) { h.body.appendChild(E('div', { class: 'npl-sec', text: t })); }
  function errBox(h, list) { if (list && list.length) h.body.appendChild(E('div', { class: 'npl-err', role: 'alert' }, [list.join('\n')])); }
  function stepper(v, min, max, on) {
    var dec = E('button', { type: 'button', 'aria-label': '減少', text: '−' }), inc = E('button', { type: 'button', 'aria-label': '增加', text: '+' });
    if (v <= min) dec.disabled = true; if (v >= max) inc.disabled = true;
    dec.addEventListener('click', function () { if (!dec.disabled) on(v - 1); }); inc.addEventListener('click', function () { if (!inc.disabled) on(v + 1); });
    return E('div', { class: 'npl-step' }, [dec, E('b', { text: String(v) }), inc]);
  }
  function tile(label, small, run, o) { o = o || {}; var b = E('button', { class: 'npl-tile', type: 'button', 'aria-pressed': o.on == null ? null : String(!!o.on) }, [E('span', { text: label }), small ? E('small', { text: small }) : null]); if (o.dis) b.disabled = true; b.addEventListener('click', function () { if (!b.disabled) run(b); }); if (o.data) b.setAttribute('data-k', o.data); return b; }
  function grid(kids, g3) { return E('div', { class: 'npl-grid' + (g3 ? ' g3' : '') }, kids); }
  // 做一個動作：檢查 → 一次 H.apply → 成功才記冷卻、寫故事面板
  function doPlan(o, a, P, okMsg) {
    var c = ctx(), lab = R.label(c, o, a) || '完成', r = R.exec(M.H, c, o, a, P);
    if (!r.ok) { flash(r.err, true); redrawAll(); return false; }
    save(); if (P.log) M.H.log(P.log, 'act');
    flash(okMsg || (lab + (R.fxText(P.fx) ? '：' + R.fxText(P.fx) : ' ✓')));
    if (a.nav) goNav(a.nav);
    redrawAll(); M.H.refresh(); return true;
  }
  function run(o, a) {
    var c = ctx(), ck = R.check(c, o, a);
    if (!ck.ok) { flash(ck.why, true); redrawAll(); return; }
    if (a.ui) { (SCREENS[a.ui] || function () { flash('尚未開放', true); })(o, a); return; }
    if (a.mini) { startMini(o, a); return; }
    var P = R.plan(c, o, a);
    if (!Object.keys(P.fx).length && !a.post && a.nav) { goNav(a.nav); return; }
    doPlan(o, a, P);
  }
  // 子畫面最後按下去之前再檢查一次（停電、打烊、壞掉、冷卻都可能剛好變了）
  function guard(o, a) { var ck = R.check(ctx(), o, a); if (!ck.ok) { flash(ck.why, true); redrawAll(); return false; } return true; }
  function goNav(to) {
    if (to === 'store') { openStore(); return; }
    M.room = to === 'lobby' ? 'lobby' : 'entry'; redrawAll();
  }
  function card(c, o) {
    var st = R.state(c, o), acts = [];
    o.actions.forEach(function (a) {
      if (!R.visible(c, o, a)) return;
      var ck = R.check(c, o, a), lab = R.label(c, o, a);
      acts.push({ n: lab, sub: ck.ok ? R.sub(c, o, a) : '', dis: !ck.ok, why: ck.why, once: true, run: function () { run(o, a); } });
    });
    var el = UI().card({ code: o.code + ' · ' + TYPES[o.type], title: o.name, state: st.label, tone: st.tone, art: o.art, desc: descOf(c, o), actions: acts });
    el.setAttribute('data-obj', o.code); el.setAttribute('data-state', st.k);
    return el;
  }
  function descOf(c, o) {
    var h = c.x.h, s = c.s, T = R.T(s);
    switch (o.code) {
      case 'HM-001': var age = s.day - h.sheet; return o.desc + (age > 7 ? '床單已經 ' + age + ' 天沒換了。' : '');
      case 'HM-005': return o.desc + '現在' + (h.win ? '開著' : '關著') + '，窗簾' + (h.cur ? '拉上' : '拉開') + '。';
      case 'HM-006': return o.desc + '目前擺了 ' + plushCount(s) + ' 隻。';
      case 'HM-007': return '現在' + (h.lamp.on ? '開著' : '關著') + '・亮度' + ({ dim: '暗', soft: '柔和', bright: '明亮' }[h.lamp.b]) + '・' + ({ warm: '暖黃', natural: '自然', cool: '冷白' }[h.lamp.k]) + '。晚上讀書要開燈。';
      case 'HM-010': return '歌單：' + TXT.music[h.aud.pl] + '・音量' + ({ soft: '小', mid: '中', loud: '大' }[h.aud.vol]) + (h.aud.on ? '・正在播放' : '');
      case 'HM-011': var g = s.day - h.fish; return '養了四種魚。上次餵是' + (g === 0 ? '今天' : g + ' 天前') + (g >= 3 ? '，魚有點沒精神。' : '。') + R.doseText(c, 'ff') + '。';
      case 'HM-012': return s.flags && s.flags['pet.has'] ? (c.pet || '你的寵物') + '的小窩，墊子上都是毛。' : '還沒有寵物。';
      case 'HM-013': return R.acName(s) + '現在' + (h.ac ? '開著' : '關著') + '。';
      case 'HM-015': var ed = edible(s); return o.desc + (ed.length ? '現在有 ' + ed.length + ' 樣可以吃。' : '現在是空的。');
      case 'HM-016': case 'HM-017': return o.desc + '食譜：' + recipesAt(o.code === 'HM-016' ? 'stove' : 'oven').map(function (r) { return r.n; }).join('、') + '。';
      case 'HM-018': return W.NeonMini && W.NeonMini.toast && W.NeonMini.toast.open ? '要做複雜的吐司用烤吐司工作台。' : '烤吐司工作台尚未開放；可以先烤一片白吐司。';
      case 'HM-019': return W.NeonMini && W.NeonMini.drink && W.NeonMini.drink.open ? '咖啡豆、茶葉都可以用。' : '調飲料的功能尚未開放；可以先手沖咖啡。';
      case 'HM-020': return h.deco >= s.day ? '桌上插著小花束（到第 ' + h.deco + ' 天），在這裡吃飯心情更好。' : '在餐桌吃飯，心情比站著吃好。';
      case 'HM-021': return '洗髮精：' + R.doseText(c, 'sh') + '。';
      case 'HM-022': var w = h.wash; return (w ? (w.e > T ? '正在洗，還要 ' + (w.e - T) + ' 分。' : '洗好了，記得取出晾乾。') : '') + '洗衣精：' + R.doseText(c, 'det') + '。';
      case 'HM-023': return '讀書每天最多 2 次、練習寫作每天 1 次。' + (CAN.lightOk(c) ? '現在太暗了，要先開燈。' : '');
      case 'HM-024': return '接案打字每天最多 2 次，照正確率拿稿費。';
      case 'HM-025': return o.desc + '已經畫了 ' + (h.art || 0) + ' 幅。';
      case 'HM-026': var p = R.plant(h.pl, s.day); return p.st === 'empty' ? '空的花盆。種子在便利商店的日用品架買得到。' : p.st === 'grow' ? '種的花：' + p.stage + '（澆了 ' + h.pl.n + '／3 次）。' + (p.today ? '今天澆過了。' : p.dry ? '土很乾了，今天再不澆會枯掉！' : '今天還沒澆水。') : p.st === 'bloom' ? '花開了！可以剪下來做成小花束。' : '花枯掉了。兩天沒澆水就會枯，清掉可以重種。';
      case 'HM-027': return s.night ? '晚上可以看夜景。' : '白天天氣好可以曬太陽。';
      case 'AP-002': return R.blackout(s) ? '停電，電梯暫停；可以走樓梯。' : '電梯直達你住的樓層。';
      case 'AP-003': var L = R.mail(s, c.x, c.relax), u = R.unread(L, c.x); return u ? '有 ' + u + ' 封新信。' : '信都看過了。';
      case 'AP-004': return o.desc + (c.x.pk.length ? '待領：' + c.x.pk.map(function (q) { return '第 ' + q.d + ' 天到的包裹'; }).join('、') + '。' : '');
      case 'AP-005': var ri = R.rentInfo(s, c.x, c.relax); return o.desc + (ri.relax ? '輕鬆模式開著：不收房租。' : '每期 ' + ri.amount + ' NC，下一期（第 ' + ri.period + ' 期）繳費日第 ' + ri.due + ' 天' + (ri.late ? '，已經遲繳 ' + ri.late + ' 天（只會提醒，不會被趕出去）' : '') + '。');
      case 'AP-006': var e = TXT.board[R.week(s.day) % TXT.board.length]; return '這週活動：' + e[0] + '——' + e[1];
      case 'OL-001': return o.desc + '本週新品：' + R.newItems(s.day).map(nm).join('、') + '。';
      case 'OL-005': return '一份 ' + R.price('cvs.oden') + ' NC，今天還有 ' + ((c.x.sh.s || {})['cvs.oden'] || 0) + ' 份。';
      case 'OL-007': return c.x.job.h ? '你是這裡的店員。班次 09:00–13:00、13:00–17:00、18:00–22:00，開始前後 30 分鐘內可以打卡。' : '缺店員中！面試 3 題情境題，答對 2 題就錄取。';
      default: return o.desc || '';
    }
  }
  function head(c) { return c.s.hhmm + ' · ' + (c.s.wxName || '') + ' · ' + c.s.coin.toLocaleString('en-US') + ' NC'; }
  function notes(h, c, inStore) {
    if (R.blackout(c.s)) h.body.appendChild(E('div', { class: 'npl-err', role: 'alert', text: inStore ? '今天停電，店裡暫停營業。' : '今天停電：用電的家具、電梯、販賣機暫停使用。' }));
    var b = R.broken(c.s); if (b && !inStore) h.body.appendChild(E('div', { class: 'npl-err', role: 'alert', text: FIX[b][0] + '壞了，需要維護：可以在' + FIX[b][0] + '旁邊或一樓管理處叫維修。' }));
  }

  // ---------- 我的家 ----------
  function openHome() {
    reload();
    return openScreen({ id: 'home', kick: 'HOME · ' + (M.H.snap().homeName || '我的家'), title: '我的家' }, function (h) {
      var c = ctx(); h.setTitle(M.room === 'lobby' ? (LOBBY_NAME[c.s.home] || '公寓大堂') : '我的家', head(c));
      h.body.appendChild(UI().chips(ROOMS, M.room, function (k) { M.room = k; redrawAll(); }));
      notes(h, c);
      var list = M.room === 'lobby' ? LOBBY : HOME.filter(function (o) { return o.room === M.room; });
      list.forEach(function (o) { var el = card(c, o); h.body.appendChild(el); if (o.code === 'HM-001' || o.code === 'HM-007') { /* 小提醒放在卡片內文 */ } });
      if (M.room === 'lobby') h.body.appendChild(UI().note('輕鬆模式（不收房租）在管理處的「房租與輕鬆模式」設定。'));
    });
  }
  // ---------- 便利商店 ----------
  function openStore() {
    reload(); var c0 = ctx(); if (R.restock(c0.x, c0.s.day)) save();
    if (SC.some(function (sc) { return sc.o.id === 'store'; })) { SC.filter(function (sc) { return sc.o.id === 'store'; })[0].h.close(); }
    return openScreen({ id: 'store', kick: 'OLD LANE · CONVENIENCE STORE', title: '舊巷便利商店', back: SC.length > 0 }, function (h) {
      var c = ctx(); if (R.restock(c.x, c.s.day)) save();
      h.setTitle('舊巷便利商店', '24 小時營業 · ' + head(c) + (R.hasDisc(c.s) ? ' · 熟客九五折' : ''));
      notes(h, c, true);
      var j = c.x.job;
      if (j.cur) h.body.appendChild(UI().row({ icon: '🧑‍💼', title: R.onShift(c) ? '上班中：打開店員工作面板' : '上一班還沒結算', sub: '完成度 ' + R.shiftPct(j.cur) + '%', run: function () { SCREENS.shift(); } }));
      STORE.forEach(function (o) { h.body.appendChild(card(c, o)); });
      var n = 0; each(M.bag, function (k, v) { n += v; }); var cart = R.cart(M.bag, c.s, c.x.sh.s, false);
      h.foot([UI().btn(n ? '購物袋 ' + n + ' 件 · ' + cart.total + ' NC → 結帳' : '購物袋是空的', function () { SCREENS.checkout(); }, { primary: !!n, dis: !n })]);
    });
  }
  // ---------- 背包 ----------
  var CAT_ICON = { '食材': '🥬', '麵包': '🍞', '醬料': '🍯', '配料': '🍓', '飲料': '🥤', '茶飲材料': '🍵', '便當熟食': '🍱', '零食': '🍬', '日用品': '🧴', '禮物': '🎁', '家常菜': '🍲', '園藝': '🌱' };
  function itemOf(k) { var C = CAT(); return (C && C.get(k)) || { id: k, n: k, cat: '其他', p: 0, keep: 0, use: null }; }
  function openBag() {
    reload(); M.bagTab = M.bagTab || 'inv'; M.bagCat = '';
    return openScreen({ id: 'bag', kick: 'BACKPACK', title: '背包' }, function (h) {
      var c = ctx(), inv = c.s.inv || {}, keys = Object.keys(inv).filter(function (k) { return inv[k] > 0; });
      h.setTitle('背包', keys.length + ' 樣東西 · 收藏 ' + (c.s.items || []).length + ' 件');
      h.body.appendChild(UI().chips([['inv', '背包'], ['items', '收藏']], M.bagTab, function (k) { M.bagTab = k; M.bagCat = ''; redrawAll(); }));
      if (M.bagTab === 'inv') {
        var cats = []; keys.forEach(function (k) { var ct = itemOf(k).cat; if (cats.indexOf(ct) < 0) cats.push(ct); });
        if (cats.length > 1) h.body.appendChild(UI().chips([['', '全部']].concat(cats.map(function (ct) { return [ct, ct]; })), M.bagCat, function (k) { M.bagCat = k; redrawAll(); }));
        var shown = keys.filter(function (k) { return !M.bagCat || itemOf(k).cat === M.bagCat; }).sort(function (a, b) { return itemOf(a).cat.localeCompare(itemOf(b).cat) || a.localeCompare(b); });
        if (!shown.length) h.body.appendChild(UI().p('背包是空的。可以去便利商店買東西，或在家做菜。'));
        shown.forEach(function (k) { var it = itemOf(k); h.body.appendChild(UI().row({ icon: CAT_ICON[it.cat] || '📦', title: it.n, sub: it.cat + (it.use ? ' · 可以' + useVerb(it) : ''), right: '×' + inv[k], run: function () { itemDetail(k); } })); });
      } else {
        var items = (c.s.items || []).slice().reverse();
        if (!items.length) h.body.appendChild(UI().p('收藏還是空的。穿搭照、畫作、玩偶、紀念品都會放在這裡。'));
        items.forEach(function (it) { h.body.appendChild(UI().row({ icon: '✦', title: it.n, sub: (it.cat || '收藏') + (it.from ? ' · ' + it.from : '') + (it.day ? ' · 第 ' + it.day + ' 天' : ''), run: function () { collDetail(it); } })); });
      }
    });
  }
  function useVerb(it) { return it.cat === '飲料' || /^drink\./.test(it.id) ? '喝' : FOOD_CATS.indexOf(it.cat) >= 0 || /^toast\./.test(it.id) ? '吃' : '使用'; }
  function itemDetail(k) {
    openScreen({ id: 'item', kick: 'ITEM', title: itemOf(k).n, back: true }, function (h) {
      var c = ctx(), it = itemOf(k), have = (c.s.inv || {})[k] || 0;
      if (!have) { h.body.appendChild(UI().p('背包裡已經沒有了。')); h.foot([UI().btn('回到背包', function () { h.close(); })]); return; }
      h.body.appendChild(UI().kv([['分類', it.cat], ['數量', '×' + have], ['效果', it.use ? R.useText(it.use) : '不能直接吃或用'], ['保存', it.keep ? '大約 ' + it.keep + ' 天內用完比較好' : '放著不會壞'], ['舊巷售價', it.p ? R.price(k) + ' NC' : '—']]));
      if (it.desc) h.body.appendChild(UI().p(it.desc));
      var acts = [];
      if (it.use) acts.push(UI().btn(useVerb(it) + '一個', function () { useItem(k); }, { primary: true }));
      acts.push(UI().btn('丟掉 1 個', function () { UI().choice({ kick: 'DISCARD', title: '確定要丟掉一個' + it.n + '？', text: '丟掉就拿不回來了。', choices: [{ n: '確定丟掉', run: function () { var r = M.H.apply({ inv: (function () { var o = {}; o[k] = -1; return o; })() }, 'place'); if (!r.ok) flash(r.err, true); else { flash('丟掉了 1 個' + it.n); M.H.refresh(); } redrawAll(); } }, { n: '算了，留著', run: function () { redrawAll(); } }] }); }));
      h.foot(acts);
    });
  }
  function useItem(k, bonus, logTxt) {
    var it = itemOf(k), fx = cp(it.use || {}); fx.inv = {}; fx.inv[k] = -1;
    each(bonus || {}, function (bk, bv) { fx[bk] = (fx[bk] || 0) + bv; }); R.tidy(fx);
    var r = M.H.apply(fx, 'place');
    if (!r.ok) { flash(r.err, true); redrawAll(); return false; }
    M.H.log(logTxt || ('你' + useVerb(it) + '了' + it.n + '。'), 'act'); flash(useVerb(it) + '了' + it.n + '：' + R.fxText(fx)); M.H.refresh(); redrawAll(); return true;
  }
  function collDetail(it) {
    openScreen({ id: 'coll', kick: 'COLLECTION', title: it.n, back: true }, function (h) {
      h.body.appendChild(UI().kv([['分類', it.cat || '收藏'], ['來源', it.from || '—'], ['取得', it.day ? '第 ' + it.day + ' 天' : '—']].concat(it.rare ? [['稀有度', it.rare]] : [])));
      if (it.note) h.body.appendChild(UI().p(it.note));
      h.body.appendChild(UI().note('收藏是唯讀的，不能吃、不能丟。'));
    });
  }

  // ---------- 各種子畫面 ----------
  var SCREENS = {};
  SCREENS.closet = function () {
    UI().choice({ kick: 'WARMTH CLOSET', title: '要打開餘溫衣間嗎？', text: '會離開新霓市，到餘溫 App 的衣間看你自己的衣服。\n新霓市的進度已經自動存好；新霓市角色的外觀還不能在衣間換。', choices: [{ n: '打開餘溫衣間', run: function () { try { W.WOS.go('Closet'); } catch (e) { flash('打不開衣間', true); } } }, { n: '留在新霓市', run: function () {} }] });
  };
  SCREENS.plushList = function () {
    openScreen({ id: 'plush', kick: 'COLLECTION', title: '玩偶與禮物', back: true }, function (h) {
      var c = ctx(), list = (c.s.items || []).filter(function (it) { return /^place\.plush\./.test(it.id) || ['玩偶', '禮物', '紀念品'].indexOf(it.cat) >= 0; });
      var inv = (c.s.inv || {})['gift.plush'] || 0;
      if (!list.length) h.body.appendChild(UI().p('櫃子裡還沒有東西。' + (inv ? '背包裡有 ' + inv + ' 隻小熊玩偶，可以擺上去。' : '小熊玩偶可以在禮品店買。')));
      list.forEach(function (it) { h.body.appendChild(UI().row({ icon: '🧸', title: it.n, sub: (it.cat || '') + (it.day ? ' · 第 ' + it.day + ' 天' : ''), run: function () { collDetail(it); } })); });
    });
  };
  SCREENS.artList = function () {
    openScreen({ id: 'art', kick: 'GALLERY', title: '我的作品', back: true }, function (h) {
      var c = ctx(), list = (c.s.items || []).filter(function (it) { return /^place\.(art|photo)\./.test(it.id); });
      if (!list.length) h.body.appendChild(UI().p('還沒有作品。在畫架畫一幅、在全身鏡拍一張穿搭照，就會出現在這裡。'));
      list.slice().reverse().forEach(function (it) { h.body.appendChild(UI().row({ icon: /photo/.test(it.id) ? '📷' : '🖼️', title: it.n, sub: it.note || '', run: function () { collDetail(it); } })); });
    });
  };
  SCREENS.fishDex = function () {
    openScreen({ id: 'fish', kick: 'AQUARIUM', title: '魚類圖鑑', back: true }, function (h) {
      TXT.fish.forEach(function (f) { h.body.appendChild(UI().card({ title: f[0], art: '🐟', desc: f[1] })); });
    });
  };
  SCREENS.lamp = function () {
    openScreen({ id: 'lamp', kick: 'LIGHTING', title: '亮度與色溫', back: true }, function (h) {
      var c = ctx(), L = c.x.h.lamp, set = function (k, v) { c.x.h.lamp[k] = v; save(); redrawAll(); flash('已調整燈光'); };
      sec(h, '亮度'); h.body.appendChild(UI().chips([['dim', '暗'], ['soft', '柔和'], ['bright', '明亮']], L.b, function (v) { set('b', v); }));
      sec(h, '色溫'); h.body.appendChild(UI().chips([['warm', '暖黃'], ['natural', '自然'], ['cool', '冷白']], L.k, function (v) { set('k', v); }));
      h.body.appendChild(UI().note('明亮＋自然或冷白：讀書比較不累。暖黃＋柔和：躺沙發更放鬆。關燈或調暗：小睡睡得更好。'));
    });
  };
  SCREENS.audio = function () {
    openScreen({ id: 'audio', kick: 'AUDIO', title: '歌單與音量', back: true }, function (h) {
      var c = ctx(), A = c.x.h.aud, set = function (k, v) { c.x.h.aud[k] = v; save(); redrawAll(); flash('已設定'); };
      sec(h, '歌單'); h.body.appendChild(UI().chips(Object.keys(TXT.music).map(function (k) { return [k, TXT.music[k]]; }), A.pl, function (v) { set('pl', v); }));
      sec(h, '音量'); h.body.appendChild(UI().chips([['soft', '小'], ['mid', '中'], ['loud', '大']], A.vol, function (v) { set('vol', v); }));
      h.body.appendChild(UI().note('音量「中」聽起來最舒服（心情多 +1）；晚上開「大」會吵到鄰居，不能播放。'));
    });
  };
  SCREENS.hub = function () {
    openScreen({ id: 'hub', kick: 'SMART HOME', title: '全屋設備狀態', back: true }, function (h) {
      var c = ctx();
      ROOMS.slice(0, 7).forEach(function (r) {
        sec(h, r[1]);
        HOME.filter(function (o) { return o.room === r[0]; }).forEach(function (o) { var st = R.state(c, o); h.body.appendChild(E('div', { class: 'npl-line', 'data-obj': o.code }, [E('span', { text: o.art, 'aria-hidden': 'true', style: { fontSize: '20px' } }), E('div', { class: 't' }, [E('b', { text: o.name }), E('span', { text: st.label })])])); });
      });
      var o = objByK('home', 'hub'), a = actById(o, 'off'), ck = R.check(c, o, a);
      h.foot([UI().btn('一鍵關燈（燈、音響、冷暖氣）', function () { run(o, a); }, { primary: ck.ok, dis: !ck.ok, why: ck.why })]);
    });
  };
  SCREENS.fridge = function (o, a) {
    openScreen({ id: 'fridge', kick: 'FRIDGE', title: '冰箱', back: true }, function (h) {
      var c = ctx(), list = edible(c.s);
      if (!list.length) { h.body.appendChild(UI().p('冰箱是空的。可以去便利商店買便當、飲料，或買食材回來做菜。')); return; }
      list.forEach(function (k) { var it = itemOf(k); h.body.appendChild(UI().row({ icon: CAT_ICON[it.cat] || '🍽️', title: it.n + ' ×' + c.s.inv[k], sub: '拿出來' + useVerb(it) + '：' + R.useText(it.use), right: useVerb(it), once: true, run: function () { useItem(k, null, '你從冰箱拿出' + it.n + '，' + useVerb(it) + '掉了。'); } })); });
      var raw = Object.keys(c.s.inv || {}).filter(function (k) { var it = itemOf(k); return list.indexOf(k) < 0 && FOOD_CATS.indexOf(it.cat) >= 0; });
      if (raw.length) h.body.appendChild(UI().note('生食材（要用料理台或烤箱做成菜）：' + raw.map(function (k) { return nm(k) + ' ×' + c.s.inv[k]; }).join('、')));
    });
  };
  SCREENS.recipes = function (o, a) {
    var at = a.arg;
    openScreen({ id: 'recipes', kick: at === 'oven' ? 'OVEN' : 'KITCHEN', title: at === 'oven' ? '烤箱食譜' : '家常菜食譜', back: true }, function (h) {
      var c = ctx();
      recipesAt(at).forEach(function (rp) {
        var miss = R.missing(c.s, rp.inv), late = c.s.min + rp.min > 1440, need = Object.keys(rp.inv).map(function (k) { return nm(k) + ' ' + ((c.s.inv || {})[k] || 0) + '/' + rp.inv[k]; }).join('、');
        var fake = { id: 'r-' + rp.id, min: rp.min }, why = miss ? '缺少材料：' + miss : late ? '太晚了，今天來不及' : '';
        h.body.appendChild(UI().card({ title: rp.n, art: '🍲', state: why ? why : '材料齊了', tone: why ? 'warn' : 'ok', desc: '材料：' + need + '。做好放進背包：' + R.useText(itemOf(rp.out).use) + '。', actions: [{ n: '開始做（' + rp.min + ' 分）', dis: !!why, why: why, once: true, run: function () { if (!guard(o, a)) return; var P = { fx: { min: rp.min, en: -2, inv: {} }, log: '你在' + (at === 'oven' ? '烤箱' : '料理台') + '做了一份' + rp.n + '，放進背包了。' }; each(rp.inv, function (k, v) { P.fx.inv[k] = -v; }); P.fx.inv[rp.out] = 1; R.tidy(P.fx); doPlan(o, fake, P, '做好了' + rp.n + '，放進背包'); } }] }));
      });
    });
  };
  SCREENS.tableEat = function (o, a) {
    openScreen({ id: 'table', kick: 'DINING', title: '坐下來吃飯', back: true }, function (h) {
      var c = ctx(), list = dishes(c.s), deco = c.x.h.deco >= c.s.day, bonus = { mood: 3 + (deco ? 2 : 0) };
      h.body.appendChild(UI().note('在餐桌吃：心情 +' + bonus.mood + (deco ? '（有花束布置）' : '') + '。'));
      if (!list.length) h.body.appendChild(UI().p('沒有現成的飯菜。可以用料理台做菜，或去便利商店買便當。'));
      list.forEach(function (k) { var it = itemOf(k); h.body.appendChild(UI().row({ icon: '🍽️', title: it.n + ' ×' + c.s.inv[k], sub: R.useText(it.use) + '、心情再 +' + bonus.mood, right: '吃', once: true, run: function () { useItem(k, bonus, '你在餐桌前坐好，慢慢吃完了' + it.n + '。'); } })); });
    });
  };
  SCREENS.wash = function (o, a) {
    var q = 2;
    openScreen({ id: 'wash', kick: 'WASHER', title: '洗衣服', back: true }, function (h) {
      var c = ctx();
      h.body.appendChild(UI().p('洗衣精要放多少？'));
      h.body.appendChild(UI().chips([[1, '少（1 份）'], [2, '適量（2 份）'], [3, '多（3 份）']], q, function (v) { q = v; redrawAll(); }));
      h.body.appendChild(UI().note(R.doseText(c, 'det') + '。一罐可以用 16 份。適量洗得最乾淨；太少洗不乾淨、太多要多沖一次。'));
      var fake = { id: 'wash', dose: ['det', q], min: 5 }, lack = R.doseLack(c, ['det', q]), late = c.s.min + 5 > 1440;
      h.foot([UI().btn('開始洗（5 分，洗好要 45 分）', function () { if (!guard(o, a)) return; var cc = ctx(), P = R.plan(cc, o, fake); P.log = '你把衣服丟進洗衣機，放了' + ['', '少少的', '適量的', '很多'][q] + '洗衣精。45 分鐘後洗好。'; if (doPlan(o, fake, P, '洗衣機開始洗了（45 分）')) { var x = X(); x.h.wash = { e: R.T(M.H.snap()) + 45, q: q }; save(); redrawAll(); closeTop(); } }, { primary: !lack && !late, dis: !!lack || late, why: lack || (late ? '太晚了' : '') })]);
    });
  };
  SCREENS.forum = function (o, a) {
    openScreen({ id: 'forum', kick: 'NEON FORUM', title: '城市論壇', back: true }, function (h) {
      var c = ctx(), s = c.s, r = rng(hash('fo:' + s.day)), posts = shuffle(TXT.forum, r).slice(0, 4);
      if (R.blackout(s)) posts.unshift(['舊巷', '今天停電了，大家家裡還好嗎？冰箱的東西記得先吃掉。']);
      var b = R.broken(s); if (b) posts.unshift(['生活', '我家的' + FIX[b][0] + '也壞了，管理處說叫師傅來修大概一小時。']);
      ['mist.gl001', 'mist.gl002', 'mist.gl003', 'mist.gl004'].forEach(function (f, i) { if (s.flags && s.flags[f]) posts.unshift(['灰線', '聽說灰線的第 ' + (i + 1) + ' 件懸案有人解開了，討論串爆了。']); });
      if (s.flags && s.flags['hidden.zero_station']) posts.unshift(['灰線', '有人說在灰線舊車站深處看到一個沒有在地圖上的月台……']);
      if (s.ent) posts.unshift(['星港', '最近星港有新面孔在跑通告，大家注意到了嗎？']);
      posts.slice(0, 7).forEach(function (p) { h.body.appendChild(E('div', { class: 'npl-line' }, [E('div', { class: 't' }, [E('span', { text: '#' + p[0] }), E('b', { text: p[1] })])])); });
      var ck = R.check(c, o, a);
      h.foot([UI().btn(ck.ok ? '看完了（花 15 分，心情 +1）' : '剛剛看過了', function () { if (!guard(o, a)) return; var cc = ctx(), P = R.plan(cc, o, a); P.log = '你逛了城市論壇：「' + posts[0][1] + '」'; if (doPlan(o, a, P)) closeTop(); }, { primary: ck.ok, dis: !ck.ok, why: ck.why })]);
    });
  };
  SCREENS.typing = function (o, a) {
    var c0 = ctx(), set = R.typingSet(c0.s.day, R.capUsed(c0, o, a)), i = 0, ans = [], scores = [], order = null;
    openScreen({ id: 'typing', kick: 'FREELANCE', title: '接案打字', back: true }, function (h) {
      if (i >= set.length) {
        var acc = scores.reduce(function (t, v) { return t + v; }, 0) / scores.length, c = ctx(), pay = R.typingPay(c.s, acc);
        h.body.appendChild(E('div', { class: 'npl-ok', text: '三段都打完了，正確率 ' + Math.round(acc * 100) + '%。稿費 ' + pay + ' NC。' }));
        h.foot([UI().btn('交稿（花 60 分，拿 ' + pay + ' NC）', function () { if (!guard(o, a)) return; var cc = ctx(), P = R.plan(cc, o, a); P.fx.coin = pay; R.tidy(P.fx); P.log = '你接了一份打字案，正確率 ' + Math.round(acc * 100) + '%，拿到 ' + pay + ' NC 稿費。'; if (doPlan(o, a, P)) closeTop(); }, { primary: true })]);
        return;
      }
      var seg = set[i]; if (!order) order = shuffle(seg.map(function (t, k) { return k; }), rng(hash('to' + i + seg[0])));
      h.body.appendChild(UI().p('第 ' + (i + 1) + '／3 段：照順序點，把句子排回來。'));
      h.body.appendChild(E('div', { class: 'npl-ask' }, [E('b', { text: '原稿：' }), seg.join('')]));
      h.body.appendChild(E('div', { class: 'npl-ok', text: '你打的：' + (ans.map(function (k) { return seg[k]; }).join('') || '（還沒開始）') }));
      h.body.appendChild(grid(order.map(function (k) { return tile(seg[k], '', function () { ans.push(k); if (ans.length === seg.length) { var ok = ans.filter(function (v, p) { return v === p; }).length; scores.push(ok / seg.length); i++; ans = []; order = null; } redrawAll(); }, { dis: ans.indexOf(k) >= 0 }); })));
      h.foot([UI().btn('清掉重打', function () { ans = []; redrawAll(); }, { once: false })]);
    });
  };
  SCREENS.paint = function (o, a) {
    var subj = 0, pal = 0;
    openScreen({ id: 'paint', kick: 'EASEL', title: '畫一幅畫', back: true }, function (h) {
      var c = ctx(), ck = R.check(c, o, a);
      sec(h, '題材'); h.body.appendChild(UI().chips(TXT.paint.subj.map(function (t, k) { return [k, t]; }), subj, function (v) { subj = v; }));
      sec(h, '色調'); h.body.appendChild(UI().chips(TXT.paint.pal.map(function (t, k) { return [k, t]; }), pal, function (v) { pal = v; }));
      h.body.appendChild(UI().note('畫好會存進收藏，創意 +1。每天最多畫一幅。'));
      h.foot([UI().btn('開始畫（90 分）', function () { if (!guard(o, a)) return; var cc = ctx(), P = R.plan(cc, o, a), n = (cc.x.h.art || 0) + 1; P.fx.items = [{ id: 'place.art.' + n, n: '畫作・' + TXT.paint.subj[subj], cat: '作品', from: '畫架', note: TXT.paint.pal[pal] + '色調，第 ' + cc.s.day + ' 天在家畫的。' }]; P.log = '你花了一個半小時，畫完一幅「' + TXT.paint.subj[subj] + '」（' + TXT.paint.pal[pal] + '）。'; if (doPlan(o, a, P, '畫好了，存進收藏')) { X().h.art = n; save(); closeTop(); } }, { primary: ck.ok, dis: !ck.ok, why: ck.why })]);
    });
  };
  SCREENS.mail = function () {
    openScreen({ id: 'mail', kick: 'MAILBOX', title: '信箱', back: true }, function (h) {
      var c = ctx(), L = R.mail(c.s, c.x, c.relax);
      L.forEach(function (m) { var unread = c.x.mail.r.indexOf(m.id) < 0, gift = m.gift && c.x.mail.g.indexOf(m.id) < 0; h.body.appendChild(UI().row({ icon: m.bill ? '🧾' : unread ? '✉️' : '📄', title: (unread ? '● ' : '') + m.t, sub: m.from + ' · 第 ' + m.d + ' 天' + (gift ? ' · 附贈品' : ''), run: function () { letter(m); } })); });
    });
  };
  function letter(m) {
    var x = X(); if (x.mail.r.indexOf(m.id) < 0) { x.mail.r.push(m.id); save(); redrawAll(); }
    openScreen({ id: 'letter', kick: m.bill ? 'BILL' : 'LETTER', title: m.t, back: true }, function (h) {
      var c = ctx(); h.body.appendChild(UI().kv([['寄件人', m.from], ['日期', '第 ' + m.d + ' 天']]));
      h.body.appendChild(UI().p(m.b));
      if (m.bill) h.body.appendChild(UI().note('房租在一樓管理處繳（09:00–21:00）。'));
      if (m.gift) {
        var got = c.x.mail.g.indexOf(m.id) >= 0, gtxt = Object.keys(m.gift).map(function (k) { return nm(k) + ' ×' + m.gift[k]; }).join('、');
        h.foot([UI().btn(got ? '已經收下了' : '收下附贈的' + gtxt, function () { var cc = ctx(); if (cc.x.mail.g.indexOf(m.id) >= 0) return; var r = M.H.apply({ inv: cp(m.gift) }, 'place'); if (!r.ok) { flash(r.err, true); redrawAll(); return; } cc.x.mail.g.push(m.id); save(); flash('收下了' + gtxt); M.H.refresh(); redrawAll(); }, { primary: !got, dis: got })]);
      }
    });
  }
  SCREENS.board = function () {
    openScreen({ id: 'board', kick: 'NOTICE BOARD', title: '住戶公告欄', back: true }, function (h) {
      var c = ctx(), s = c.s, e = TXT.board[R.week(s.day) % TXT.board.length];
      sec(h, '這週的社區活動'); h.body.appendChild(UI().p(e[0] + '：' + e[1] + '（09:00–20:00 可以參加，每週一次，花 60 分）'));
      sec(h, '公告');
      var list = TXT.notices.slice(); if (R.blackout(s)) list.unshift('今天停電：電梯、自動販賣機、公共洗衣房暫停，請走樓梯。');
      if (s.season === 'winter') list.unshift('大堂的聖誕樹這週末布置，歡迎一起掛裝飾。');
      list.forEach(function (t) { h.body.appendChild(E('div', { class: 'npl-line' }, [E('span', { text: '📌', 'aria-hidden': 'true' }), E('div', { class: 't' }, [E('b', { text: t })])])); });
    });
  };
  SCREENS.deskInfo = function () {
    openScreen({ id: 'deskinfo', kick: 'MANAGEMENT', title: '房租與輕鬆模式', back: true }, function (h) {
      var c = ctx(), ri = R.rentInfo(c.s, c.x, c.relax);
      h.body.appendChild(UI().kv([['住處', c.s.homeName], ['每期房租', ri.amount + ' NC（每 30 天一期）'], ['已繳到', '第 ' + ri.paid + ' 期（到第 ' + (30 * ri.paid) + ' 天）'], ['下一期', ri.relax ? '輕鬆模式：不收' : '第 ' + ri.period + ' 期・繳費日第 ' + ri.due + ' 天（第 ' + ri.opens + ' 天起可以繳）'], ['狀態', ri.relax ? '不用繳' : ri.late ? '遲繳 ' + ri.late + ' 天（只會提醒，不會被趕出去）' : ri.canPay ? '可以繳了' : '還沒到期']]));
      if (c.x.rent.log.length) h.body.appendChild(UI().note('繳費紀錄：' + c.x.rent.log.map(function (l) { return '第 ' + l[0] + ' 天 ' + l[1] + ' NC'; }).join('、')));
      sec(h, '輕鬆模式');
      h.body.appendChild(UI().p('打開後不收房租（這台裝置上的新霓市都適用），適合只想輕鬆過生活的時候。'));
      h.body.appendChild(UI().chips([['off', '關（照常收房租）'], ['on', '開（不收房租）']], c.relax ? 'on' : 'off', function (v) { R.relaxCover(X(), M.H.snap().day); save(); M.H.setOpt('place.relax', v === 'on'); flash(v === 'on' ? '輕鬆模式開了：不收房租' : '輕鬆模式關了'); redrawAll(); }));
    });
  };
  SCREENS.vend = function () {
    openScreen({ id: 'vend', kick: 'VENDING', title: '自動販賣機', back: true }, function (h) {
      var c = ctx(), o = objByK('lobby', 'vend'), dist = c.s.homeDist || 'alley', off = R.blackout(c.s);
      if (off) h.body.appendChild(E('div', { class: 'npl-err', role: 'alert', text: '停電，販賣機暫停使用。' }));
      VEND.forEach(function (k) { var C = CAT(), p = C ? C.price(k, dist) : 0, it = itemOf(k), why = off ? '暫停營業（停電）' : c.s.coin < p ? '霓幣不夠（要 ' + p + ' NC）' : c.s.min + 1 > 1440 ? '太晚了' : ''; h.body.appendChild(UI().row({ icon: '🥤', title: it.n + ' · ' + p + ' NC', sub: R.useText(it.use), dis: !!why, why: why, right: '買', once: true, run: function () { var fake = { id: 'v-' + k }, P = { fx: { coin: -p, min: 1, inv: {} }, log: '你在販賣機買了一瓶' + it.n + '（' + p + ' NC）。' }; P.fx.inv[k] = 1; doPlan(o, fake, P, '買了' + it.n + '，放進背包'); } })); });
    });
  };
  SCREENS.trash = function (o, a) {
    var c0 = ctx(), set = R.trashSet(c0.s.day), done = [], sel = -1, mis = 0;
    openScreen({ id: 'trash', kick: 'RECYCLING', title: '垃圾分類', back: true }, function (h) {
      if (done.length === set.length) {
        var c = ctx(), first = c.x.tr !== c.s.day, dk = c.s.homeDist || 'alley';
        h.body.appendChild(E('div', { class: 'npl-ok', text: '三樣都分對了！' + (mis ? '（中途放錯 ' + mis + ' 次）' : '') }));
        h.foot([UI().btn(first ? '完成（社區聲望 +1）' : '完成', function () { if (!first) { closeTop(); return; } if (!guard(o, a)) return; var rp = {}; rp[dk] = 1; var P = { fx: { min: 5, rep: rp }, log: '你把垃圾分好類丟進對的桶子，管理員陳姐對你比了個讚。' }; if (doPlan(o, a, P, '分類完成：社區聲望 +1')) { X().tr = ctx().s.day; save(); redrawAll(); closeTop(); } }, { primary: true })]);
        return;
      }
      h.body.appendChild(UI().p('先點一樣垃圾，再點它該去的桶子。'));
      h.body.appendChild(grid(set.map(function (t, i) { return tile(t[0], done.indexOf(i) >= 0 ? '已分好' : '', function () { sel = i; redrawAll(); }, { on: sel === i, dis: done.indexOf(i) >= 0, data: 'item-' + i }); }), true));
      sec(h, '桶子');
      h.body.appendChild(grid(TXT.bins.map(function (b) { return tile(b[2] + ' ' + b[1], '', function () { if (sel < 0) { flash('先點一樣垃圾', true); return; } if (set[sel][1] === b[0]) { done.push(sel); sel = -1; flash('分對了！'); } else { mis++; flash('不是這一桶喔，再想想', true); } redrawAll(); }, { data: 'bin-' + b[0] }); }), true));
    });
  };
  // ---------- 便利商店的子畫面 ----------
  function stockOf(k) { var x = X(); return (x.sh.s || {})[k] || 0; }
  SCREENS.shelf = function (o, a) {
    var sh = SHELVES.filter(function (z) { return z.k === a.arg; })[0];
    openScreen({ id: 'shelf', kick: 'SHELF', title: sh.n, back: true }, function (h) {
      var c = ctx(), nw = R.newItems(c.s.day);
      h.body.appendChild(UI().note('價格是舊巷價' + (R.hasDisc(c.s) ? '，結帳時熟客再打九五折' : '') + '。點商品看詳情。'));
      sh.items.filter(function (k) { return R.onSale(k, c.s.day); }).forEach(function (k) { var it = itemOf(k), st = stockOf(k), inBag = M.bag[k] || 0; h.body.appendChild(UI().row({ icon: CAT_ICON[it.cat] || '📦', title: it.n + (nw.indexOf(k) >= 0 ? '（本週新品）' : ''), sub: R.price(k) + ' NC · 庫存 ' + st + (inBag ? ' · 購物袋 ' + inBag : ''), right: st ? '›' : '售完', run: function () { goodsDetail(k); } })); });
      footBag(h);
    });
  };
  function footBag(h) { var n = 0; each(M.bag, function (k, v) { n += v; }); if (n) h.foot([UI().btn('購物袋 ' + n + ' 件 → 結帳', function () { SCREENS.checkout(); }, { primary: true })]); }
  function goodsDetail(k) {
    var q = 1;
    openScreen({ id: 'goods', kick: 'PRODUCT', title: itemOf(k).n, back: true }, function (h) {
      var c = ctx(), it = itemOf(k), st = stockOf(k), inBag = M.bag[k] || 0, max = Math.min(30 - inBag, st - inBag);
      if (q > max) q = Math.max(1, max);
      h.body.appendChild(UI().kv([['價格', R.price(k) + ' NC'], ['庫存', st + (inBag ? '（購物袋已經有 ' + inBag + '）' : '')], ['分類', it.cat], ['效果', it.use ? R.useText(it.use) : '材料／用品'], ['保存', it.keep ? '大約 ' + it.keep + ' 天' : '不會壞']]));
      if (it.desc) h.body.appendChild(UI().p(it.desc));
      if (max <= 0) { h.body.appendChild(E('div', { class: 'npl-err', role: 'alert', text: st ? '購物袋裡已經放了全部的庫存。' : '這樣賣完了，明天早上會補貨。' })); return; }
      h.body.appendChild(E('div', { class: 'npl-line' }, [E('div', { class: 't' }, [E('b', { text: '數量' }), E('span', { text: '小計 ' + R.price(k) * q + ' NC' })]), stepper(q, 1, max, function (v) { q = v; redrawAll(); })]));
      h.foot([UI().btn('放進購物袋', function () { M.bag[k] = (M.bag[k] || 0) + q; flash('放進購物袋：' + it.n + ' ×' + q); redrawAll(); closeTop(); }, { primary: true })]);
    });
  }
  SCREENS.quickDrink = function () {
    openScreen({ id: 'qdrink', kick: 'DRINKS', title: '購買飲料', back: true }, function (h) {
      var c = ctx(), disc = R.hasDisc(c.s), o = OBJ['OL-001'];
      h.body.appendChild(UI().note('挑一瓶直接結帳' + (disc ? '（熟客九五折）' : '') + '。'));
      SHELVES[0].items.filter(function (k) { return R.onSale(k, c.s.day) && itemOf(k).cat === '飲料'; }).forEach(function (k) {
        var it = itemOf(k), p = R.price(k), d = disc ? Math.round(p * 0.05) : 0, st = stockOf(k), why = !st ? '缺少材料：賣完了' : c.s.coin < p - d ? '霓幣不夠（要 ' + (p - d) + ' NC）' : c.s.min + 2 > 1440 ? '太晚了' : '';
        h.body.appendChild(UI().row({ icon: '🥤', title: it.n + ' · ' + (p - d) + ' NC', sub: '庫存 ' + st + ' · ' + R.useText(it.use), dis: !!why, why: why, right: '買', once: true, run: function () { var fake = { id: 'q-' + k }, P = { fx: { coin: -(p - d), min: 2, inv: {} }, log: '' }; P.fx.inv[k] = 1; if (doPlan(o, fake, P, '買了' + it.n)) { var cc = ctx(); cc.x.sh.s[k] = Math.max(0, (cc.x.sh.s[k] || 0) - 1); var r0 = R.receipt(cc, [[k, 1, p]], d, 0, false); save(); M.H.log(R.receiptText(r0), 'act'); redrawAll(); } } }));
      });
    });
  };
  SCREENS.newItems = function () {
    openScreen({ id: 'new', kick: 'NEW ARRIVALS', title: '本週新品', back: true }, function (h) {
      var c = ctx(), w = R.week(c.s.day);
      h.body.appendChild(UI().p('第 ' + (w + 1) + ' 週的新品（每 7 天換一批）：'));
      R.newItems(c.s.day).forEach(function (k) { var it = itemOf(k); h.body.appendChild(UI().card({ title: it.n, art: CAT_ICON[it.cat] || '✨', state: R.price(k) + ' NC · 庫存 ' + stockOf(k), tone: stockOf(k) ? 'ok' : 'off', desc: R.useText(it.use) + '。' + (it.desc || ''), actions: [{ n: '看詳情、放進購物袋', run: function () { goodsDetail(k); } }] })); });
      h.body.appendChild(UI().note('下週的新品：' + R.newItems(c.s.day + 7).map(nm).join('、') + '。'));
      footBag(h);
    });
  };
  SCREENS.heat = function () {
    openScreen({ id: 'heat', kick: 'MICROWAVE', title: '加熱當場吃', back: true }, function (h) {
      var c = ctx(), list = heatable(c.s), o = OBJ['OL-006'], st = R.state(c, o);
      if (st.k === 'taken' || st.k === 'closed') h.body.appendChild(E('div', { class: 'npl-err', role: 'alert', text: st.label }));
      if (!list.length) h.body.appendChild(UI().p('背包裡沒有可以加熱的便當或飯糰。'));
      list.forEach(function (k) { var it = itemOf(k), why = st.k === 'taken' || st.k === 'closed' ? st.label : ''; h.body.appendChild(UI().row({ icon: '♨️', title: it.n + ' ×' + c.s.inv[k], sub: R.useText(it.use) + '，熱的再加飽食 +6、心情 +3', dis: !!why, why: why, right: '加熱', once: true, run: function () { useItem(k, { food: 6, mood: 3, min: 3 }, '你用店裡的微波爐把' + it.n + '熱好，坐在窗邊吃完了。熱的果然比較好吃。'); } })); });
    });
  };
  SCREENS.checkout = function () {
    var ship = false;
    openScreen({ id: 'checkout', kick: 'CHECKOUT', title: '收銀台・結帳', back: true }, function (h) {
      var c = ctx(), cart = R.cart(M.bag, c.s, c.x.sh.s, ship);
      if (!cart.lines.length) { h.body.appendChild(UI().p('購物袋是空的。先去貨架挑商品。')); return; }
      cart.lines.forEach(function (l) { h.body.appendChild(E('div', { class: 'npl-line', 'data-code': l.code }, [E('div', { class: 't' }, [E('b', { text: nm(l.code) }), E('span', { text: l.p + ' NC × ' + l.n + ' = ' + l.sum + ' NC · 庫存 ' + l.st })]), stepper(l.n, 0, Math.min(30, Math.max(l.n, l.st)), function (v) { if (v <= 0) delete M.bag[l.code]; else M.bag[l.code] = v; redrawAll(); })])); });
      h.body.appendChild(UI().chips([['take', '自己帶走'], ['ship', '寄到家（+' + SHIP_FEE + ' NC，明天到公寓快遞櫃）']], ship ? 'ship' : 'take', function (v) { ship = v === 'ship'; redrawAll(); }));
      h.body.appendChild(UI().kv([['小計', cart.sub + ' NC']].concat(cart.disc ? [['舊巷熟客九五折', '−' + cart.disc + ' NC']] : []).concat(cart.fee ? [['寄到家運費', cart.fee + ' NC']] : []).concat([['合計', cart.total + ' NC'], ['你的霓幣', c.s.coin + ' NC']])));
      errBox(h, cart.errs);
      h.foot([UI().btn('付款 ' + cart.total + ' NC', function () { pay(ship); }, { primary: cart.ok, dis: !cart.ok, why: cart.ok ? '' : '先調整購物袋' })]);
    });
  };
  function pay(ship) {
    var c = ctx(); if (R.restock(c.x, c.s.day)) save();
    var cart = R.cart(M.bag, c.s, c.x.sh.s, ship);
    if (!cart.ok) { flash(cart.errs[0], true); redrawAll(); return; }
    if (R.blackout(c.s)) { flash('暫停營業（停電）', true); return; }
    var fx = { coin: -cart.total, min: 3 };
    if (!ship) { fx.inv = {}; cart.lines.forEach(function (l) { fx.inv[l.code] = l.n; }); }
    var r = M.H.apply(fx, 'place');
    if (!r.ok) { flash(r.err, true); redrawAll(); return; }
    var c2 = ctx();
    cart.lines.forEach(function (l) { c2.x.sh.s[l.code] = Math.max(0, (c2.x.sh.s[l.code] || 0) - l.n); });
    var r0 = R.receipt(c, cart.lines.map(function (l) { return [l.code, l.n, l.p]; }), cart.disc, cart.fee, ship);
    if (ship) { var inv = {}; cart.lines.forEach(function (l) { inv[l.code] = l.n; }); c2.x.pk.push({ id: 'p' + r0.no, d: c.s.day + 1, inv: inv }); }
    M.bag = {}; save(); M.H.log(R.receiptText(r0), 'act'); M.H.refresh();
    flash('付款成功：' + cart.total + ' NC');
    closeTop(); redrawAll(); receiptScreen(r0);
  }
  function receiptScreen(r0) {
    openScreen({ id: 'receipt', kick: 'RECEIPT', title: '電子收據', back: true }, function (h) {
      var rows = [E('h4', { text: '舊巷便利商店' }), E('div', { class: 'r' }, [E('span', { text: 'No.' + pad(r0.no) }), E('span', { text: '第 ' + r0.d + ' 天 ' + R.hm(r0.m) })]), E('hr')];
      r0.l.forEach(function (l) { rows.push(E('div', { class: 'r' }, [E('span', { text: nm(l[0]) + ' ×' + l[1] }), E('span', { text: l[1] * l[2] + ' NC' })])); });
      rows.push(E('hr')); if (r0.c) rows.push(E('div', { class: 'r' }, [E('span', { text: '舊巷熟客九五折' }), E('span', { text: '−' + r0.c + ' NC' })])); if (r0.f) rows.push(E('div', { class: 'r' }, [E('span', { text: '寄到家運費' }), E('span', { text: r0.f + ' NC' })]));
      rows.push(E('div', { class: 'r' }, [E('b', { text: '合計' }), E('b', { text: r0.t + ' NC' })]), E('div', { class: 'r' }, [E('span', { text: '付款' }), E('span', { text: '霓幣（虛擬貨幣）' })]), E('div', { class: 'r' }, [E('span', { text: '取貨' }), E('span', { text: r0.h ? '明天到公寓快遞櫃' : '已放進背包' })]));
      h.body.appendChild(E('div', { class: 'npl-rc', role: 'group', 'aria-label': '電子收據' }, rows));
      h.foot([UI().btn('完成', function () { h.close(); }, { primary: true })]);
    });
  }
  SCREENS.receipts = function () {
    openScreen({ id: 'receipts', kick: 'HISTORY', title: '消費紀錄', back: true }, function (h) {
      var c = ctx(); if (!c.x.rc.length) h.body.appendChild(UI().p('還沒有消費紀錄。'));
      c.x.rc.slice().reverse().forEach(function (r0) { h.body.appendChild(UI().row({ icon: '🧾', title: 'No.' + pad(r0.no) + ' · ' + r0.t + ' NC', sub: '第 ' + r0.d + ' 天 ' + R.hm(r0.m) + ' · ' + r0.l.map(function (l) { return nm(l[0]) + '×' + l[1]; }).join('、'), run: function () { receiptScreen(r0); } })); });
    });
  };
  SCREENS.interview = function (o, a) {
    var c0 = ctx(), qs = R.interviewQs(c0.s.day, c0.x.job.iv[1] || 0), pick = [-1, -1, -1];
    openScreen({ id: 'interview', kick: 'JOB INTERVIEW', title: '店員面試', back: true }, function (h) {
      h.body.appendChild(UI().p('店長：「我問你三個情況，照你平常會怎麼做回答就好。答對兩題就錄取。」'));
      qs.forEach(function (qi, n) { var Q = TXT.interview[qi]; sec(h, '第 ' + (n + 1) + ' 題'); h.body.appendChild(UI().p(Q.q)); h.body.appendChild(E('div', { class: 'nui-acts' }, Q.a.map(function (t, k) { return tile(t, '', function () { pick[n] = k; redrawAll(); }, { on: pick[n] === k, data: 'q' + n + '-' + k }); }))); });
      var all = pick.every(function (v) { return v >= 0; });
      h.foot([UI().btn(all ? '交出答案（面試花 20 分）' : '三題都要選', function () {
        var c = ctx(), ok = qs.filter(function (qi, n) { return TXT.interview[qi].ok === pick[n]; }).length, pass = ok >= 2;
        var P = { fx: { min: 20 }, log: pass ? '面試結束，店長笑著說：「明天就可以排班了。」你成為舊巷便利商店的店員！（答對 ' + ok + '／3）' : '面試結束，店長說：「再多想想客人的感受，明天可以再來試一次。」（答對 ' + ok + '／3）' };
        if (!doPlan(o, { id: 'iv' }, P, pass ? '錄取了！答對 ' + ok + '／3' : '沒有錄取（答對 ' + ok + '／3），明天可以再試')) return;
        var x = X(); x.job.iv = [c.s.day, (x.job.iv[1] || 0) + 1]; if (pass) x.job.h = c.s.day; save(); redrawAll(); closeTop();
      }, { primary: all, dis: !all })]);
    });
  };
  // ---------- 店員工作面板 ----------
  var TASKS = [['ho', '確認交班紀錄', 10], ['ck', '檢查商品庫存', 15], ['rs', '補充飲料貨架', 25], ['cs', '接待顧客＋完成收銀結算', 35], ['cl', '整理店內環境', 15]];
  function taskDone(cur, k) { var t = cur.t; if (k === 'cs') return (t.cs || []).length >= 3; if (k === 'cl') return (t.cl || []).every(function (v) { return v; }); return !!t[k]; }
  SCREENS.shift = function () {
    openScreen({ id: 'shift', kick: 'OLD LANE · CONVENIENCE STORE', title: '店員工作面板', back: true }, function (h) {
      var c = ctx(), j = c.x.job, cur = j.cur;
      if (!j.h) { h.body.appendChild(UI().p('你還不是店員。先在收銀台應徵。')); return; }
      if (!cur) {
        h.setTitle('店員工作面板', '現在 ' + c.s.hhmm + ' · 精力 ' + Math.round(c.s.en));
        h.body.appendChild(UI().p('選一個班次打卡（班次開始前後 30 分鐘內）。一天最多上兩班。'));
        if (c.s.en < 35) h.body.appendChild(E('div', { class: 'npl-err', role: 'alert', text: '精力偏低（' + Math.round(c.s.en) + '），記得中途休息；低於 15 就不能上班。' }));
        SHIFTS.forEach(function (sh, i) { var why = R.shiftCheck(c, i); h.body.appendChild(UI().row({ icon: '🕘', title: '班次 ' + R.hm(sh[0]) + '–' + R.hm(sh[1]), sub: why ? '' : '可以打卡・基本薪資 ' + SHIFT_PAY + ' NC × 完成度＋每個完美結帳 ' + PERFECT_BONUS + ' NC', dis: !!why, why: why, once: true, run: function () { clockIn(i); } })); });
        if (j.hist.length) { sec(h, '最近的班'); j.hist.slice().reverse().forEach(function (r0) { h.body.appendChild(UI().note('第 ' + r0[0] + ' 天 ' + R.hm(SHIFTS[r0[1]][0]) + ' 班・完成度 ' + r0[2] + '%・薪資 ' + r0[3] + ' NC' + (r0[4] ? '（快速完成）' : ''))); }); }
        return;
      }
      var sh = SHIFTS[cur.s], pct = R.shiftPct(cur), stale = cur.d !== c.s.day, over = R.shiftOver(cur, c.s), wwhy = R.workCheck(cur, c.s);
      h.setTitle('店員工作面板', '班次 ' + R.hm(sh[0]) + '–' + R.hm(sh[1]) + ' · 現在 ' + c.s.hhmm);
      h.body.appendChild(UI().kv([['班次', R.hm(sh[0]) + '–' + R.hm(sh[1]) + (stale ? '（第 ' + cur.d + ' 天，還沒結算）' : '')], ['精力', Math.round(c.s.en) + (c.s.en < 35 ? '（偏低，休息一下）' : '')], ['完美結帳', (cur.pf || 0) + ' 位']]));
      h.body.appendChild(E('div', { class: 'npl-line' }, [E('div', { class: 't' }, [E('b', { text: '工作完成度 ' + pct + '%' }), E('span', { text: '預計薪資 ' + R.shiftPay(pct, cur.pf) + ' NC' })])]));
      h.body.appendChild(UI().bar(pct));
      if (!stale) TASKS.forEach(function (t) { var ok = taskDone(cur, t[0]), extra = t[0] === 'cs' ? '（' + (cur.t.cs || []).length + '／3 位）' : t[0] === 'cl' ? '（' + (cur.t.cl || []).filter(Boolean).length + '／3）' : '', tm = t[0] === 'cs' ? '每位 ' + R.TASK_MIN.cs + ' 分' : t[0] === 'cl' ? '每處 ' + R.TASK_MIN.cl + ' 分' : R.TASK_MIN[t[0]] + ' 分'; h.body.appendChild(UI().row({ icon: ok ? '✅' : '⬜', title: t[1] + extra, sub: ok ? '完成' : '占完成度 ' + t[2] + '%・' + tm, dis: ok || !!wwhy, why: ok ? '完成' : wwhy, run: function () { TASK_UI[t[0]](); } })); });
      if (!over && !cur.br) h.body.appendChild(UI().row({ icon: '☕', title: '休息一下（10 分，精力 +4）', sub: '累了就休息，不會影響薪資', once: true, run: function () { var P = { fx: { min: R.TASK_MIN.br, en: 4 }, log: '你在後場喝了杯水、伸展一下。' }; if (doPlan(OBJ['OL-007'], { id: 'break' }, P, '休息了一下')) { var x = X(); if (x.job.cur) { x.job.cur.br = 1; x.job.cur.wm = (x.job.cur.wm || 0) + R.TASK_MIN.br; } save(); redrawAll(); } } }));
      var q = over ? 0 : R.quickFor(cur, c.s), endMin = over ? 0 : Math.max(0, Math.min(240, sh[1] - c.s.min)), idle = R.idleMin(cur, c.s);
      h.foot([
        UI().btn(over ? '快速完成' : '快速完成 ' + Math.max(pct, q) + '%', function () { clockOut(true); }, { dis: over }),
        UI().btn('下班結算 ' + R.shiftPay(pct, cur.pf) + ' NC', function () { clockOut(false); }, { primary: true })
      ]);
      if (over) h.body.appendChild(E('div', { class: 'npl-err', role: 'alert', text: (stale ? '班次已經過了' : '班次時間已經結束（' + R.hm(sh[1]) + '）') + '，只能照做完的部分結算（完成度 ' + pct + '%），不能快速完成。' }));
      else if (idle >= 30) h.body.appendChild(UI().note('打卡後有 ' + idle + ' 分鐘沒在店裡工作，快速完成會照比例少算。'));
      h.body.appendChild(UI().note(over ? '結算不會再推進時間，精力照完成度扣。' : '每項工作都要花時間；下班結算會把時間推到 ' + R.hm(c.s.min + endMin) + '。快速完成照能力和精力自動做完剩下的時間，拿得比認真做少、沒有完美結帳獎金。'));
    });
  };
  function clockIn(i) {
    var c = ctx(), why = R.shiftCheck(c, i); if (why) { flash(why, true); redrawAll(); return; }
    var sh = SHIFTS[i], wait = Math.max(0, sh[0] - c.s.min), fx = wait ? { min: wait } : {};
    if (wait) { var r = M.H.apply(fx, 'place'); if (!r.ok) { flash(r.err, true); redrawAll(); return; } }
    var x = X(), s = M.H.snap(); R.restock(x, s.day);
    x.job.cur = { d: s.day, s: i, st: s.min, t: { ho: 0, ck: 0, rs: 0, cs: [], cl: [0, 0, 0] }, pf: 0, mis: 0 };
    x.job.lc = x.job.ld === s.day ? x.job.lc + 1 : 1; x.job.ld = s.day;
    R.shiftOpenStock(x, s.day, i); save();
    M.H.log('你換上店員背心，打卡上班（' + R.hm(sh[0]) + '–' + R.hm(sh[1]) + ' 班）。', 'act'); flash('打卡上班了');
    hold(450); redrawAll(); M.H.refresh();
  }
  function clockOut(quick) {
    var c = ctx(), cur = c.x.job.cur; if (!cur) return;
    if (quick && R.shiftOver(cur, c.s)) { flash('班次已經過了，只能照做完的部分結算', true); redrawAll(); return; }
    var st = R.settle(cur, c.s, quick), pct = st.pct, pf = st.pf, pay = st.pay; quick = st.quick;
    var r = M.H.apply(st.fx, 'place'); if (!r.ok) { flash(r.err, true); redrawAll(); return; }
    var x = X(); x.job.hist.push([cur.d, cur.s, pct, pay, quick ? 1 : 0]); x.job.cur = null; M.mg = null; save();
    M.H.log('下班了。完成度 ' + pct + '%' + (pf ? '、完美結帳 ' + pf + ' 位' : '') + '，拿到薪資 ' + pay + ' NC。' + (c.s.en < 35 ? '今天辛苦了，回家好好休息。' : ''), 'act');
    flash('下班結算：+' + pay + ' NC'); hold(450); redrawAll(); M.H.refresh();
  }
  // 做完一項班內工作：先確認還在班次時間內，再「一次」H.apply 推進這項工作的分鐘；失敗就不算完成
  function work(k) {
    var c = ctx(), why = R.workCheck(c.x.job.cur, c.s); if (why) { flash(why, true); redrawAll(); return false; }
    var r = M.H.apply({ min: R.TASK_MIN[k] }, 'place'); if (!r || !r.ok) { flash((r && r.err) || '沒有成功', true); redrawAll(); return false; }
    var x = X(); if (x.job.cur) x.job.cur.wm = (x.job.cur.wm || 0) + R.TASK_MIN[k]; save(); M.H.refresh(); return true;
  }
  function curShift() { var c = ctx(); return R.onShift(c) ? c.x.job.cur : null; }
  var TASK_UI = {
    ho: function () {
      openScreen({ id: 'handover', kick: 'HANDOVER', title: '交班紀錄', back: true }, function (h) {
        var cur = curShift(); if (!cur) { h.body.appendChild(UI().p('現在沒有在上班。')); return; }
        var r = rng(hash('ho:' + cur.d + ':' + cur.s)), notes0 = shuffle(TXT.handover, r).slice(0, 3);
        notes0.forEach(function (t) { h.body.appendChild(E('div', { class: 'npl-line' }, [E('span', { text: '📝', 'aria-hidden': 'true' }), E('div', { class: 't' }, [E('b', { text: t })])])); });
        h.foot([UI().btn(cur.t.ho ? '已經確認過了' : '我看完了，確認交班', function () { if (!work('ho')) return; var x = X(); if (x.job.cur) x.job.cur.t.ho = 1; save(); flash('交班紀錄確認完成'); redrawAll(); closeTop(); }, { primary: !cur.t.ho, dis: !!cur.t.ho })]);
      });
    },
    ck: function () {
      var c0 = ctx(); if (!R.onShift(c0)) { flash('店員上班時才能做', true); return; }
      var list = R.stockSet(c0.x, c0.s.day, c0.x.job.cur.s), sel = {};
      openScreen({ id: 'stockcheck', kick: 'STOCK CHECK', title: '檢查商品庫存', back: true }, function (h) {
        var cur = curShift(); if (!cur) { h.body.appendChild(UI().p('現在沒有在上班。')); return; }
        h.body.appendChild(UI().p('點出庫存少於 3 個、需要補貨的商品。'));
        h.body.appendChild(grid(list.map(function (it) { return tile(nm(it.code), '庫存 ' + it.n, function () { sel[it.code] = !sel[it.code]; redrawAll(); }, { on: !!sel[it.code], data: it.code }); })));
        h.foot([UI().btn('確認（選了 ' + Object.keys(sel).filter(function (k) { return sel[k]; }).length + ' 樣）', function () {
          var want = list.filter(function (it) { return it.n < 3; }).map(function (it) { return it.code; }).sort().join(), got = Object.keys(sel).filter(function (k) { return sel[k]; }).sort().join();
          var x = X(); if (!x.job.cur) return;
          if (want === got) { if (!work('ck')) return; x = X(); if (!x.job.cur) return; x.job.cur.t.ck = 1; save(); flash('庫存檢查完成'); redrawAll(); closeTop(); }
          else { x.job.cur.mis = (x.job.cur.mis || 0) + 1; save(); flash('不太對，再數一次（少於 3 個的才要補）', true); redrawAll(); }
        }, { primary: true, once: false })]);
      });
    },
    rs: function () { SCREENS.restock(); },
    cs: function () { cashier(); },
    cl: function () {
      var spots = ['擦冷藏櫃玻璃', '整理收銀台', '拖地、放「小心地滑」立牌'];
      openScreen({ id: 'clean', kick: 'CLEANING', title: '整理店內環境', back: true }, function (h) {
        var cur = curShift(); if (!cur) { h.body.appendChild(UI().p('現在沒有在上班。')); return; }
        h.body.appendChild(UI().p('三個地方都整理好就完成。'));
        h.body.appendChild(grid(spots.map(function (t, i) { return tile(t, cur.t.cl[i] ? '整理好了' : '', function () { var x = X(); if (!x.job.cur || x.job.cur.t.cl[i]) return; if (!work('cl')) return; x = X(); if (!x.job.cur) return; x.job.cur.t.cl[i] = 1; save(); flash(t + '：完成'); redrawAll(); if (x.job.cur.t.cl.every(Boolean)) closeTop(); }, { dis: !!cur.t.cl[i], data: 'spot-' + i }); }), true));
      });
    }
  };
  SCREENS.restock = function () {
    var c0 = ctx(); if (!R.onShift(c0)) { flash('店員上班時才能補貨', true); return; }
    var set = R.restockSet(c0.s.day, c0.x.job.cur.s), placed = [], sel = -1, mis = 0;
    M.mg = { kind: 'restock', set: set, placed: placed };
    openScreen({ id: 'restock', kick: 'RESTOCK', title: '補充貨架', back: true, onClose: function () { if (M.mg && M.mg.kind === 'restock') M.mg = null; } }, function (h) {
      var cur = curShift(); if (!cur) { h.body.appendChild(UI().p('現在沒有在上班。')); return; }
      if (cur.t.rs) { h.body.appendChild(E('div', { class: 'npl-ok', text: '這班的貨已經補好了。' })); return; }
      h.body.appendChild(UI().p('點一樣商品，再點它該放的貨架。'));
      h.body.appendChild(grid(set.map(function (it, i) { return tile(nm(it.code), placed.indexOf(i) >= 0 ? '上架了' : '', function () { sel = i; redrawAll(); }, { on: sel === i, dis: placed.indexOf(i) >= 0, data: it.code }); }), true));
      sec(h, '貨架');
      h.body.appendChild(grid(SHELVES.slice(0, 4).map(function (z) { return tile(z.n, '', function () {
        if (sel < 0) { flash('先點一樣商品', true); return; }
        if (set[sel].shelf !== z.k) { mis++; var x0 = X(); if (x0.job.cur) x0.job.cur.mis = (x0.job.cur.mis || 0) + 1; save(); flash('放錯貨架了，再想想', true); redrawAll(); return; }
        placed.push(sel); var x = X(); x.sh.s[set[sel].code] = Math.max(x.sh.s[set[sel].code] || 0, baseStock(set[sel].code)); sel = -1;
        if (placed.length === set.length && x.job.cur) { if (!work('rs')) { placed.pop(); save(); return; } x = X(); if (!x.job.cur) return; x.job.cur.t.rs = 1; save(); flash('補貨完成' + (mis ? '' : '，一次都沒放錯！')); redrawAll(); closeTop(); return; }
        save(); flash('上架了'); redrawAll();
      }, { data: 'shelf-' + z.k }); })));
    });
  };
  // 收銀小遊戲
  function cashier() {
    var c0 = ctx(); if (!R.onShift(c0)) { flash('店員上班時才能接待客人', true); return; }
    var list = R.customers(c0.s.day, c0.x.job.cur.s);
    var st = { kind: 'cashier', list: list, i: (c0.x.job.cur.t.cs || []).length, step: 'scan', scan: {}, mis: 0 };
    M.mg = st;
    openScreen({ id: 'cashier', kick: 'CASHIER', title: '收銀台', back: true, onClose: function () { if (M.mg === st) M.mg = null; } }, function (h) {
      var cur = curShift(); if (!cur) { h.body.appendChild(UI().p('現在沒有在上班。')); return; }
      st.i = (cur.t.cs || []).length;
      if (st.i >= list.length) { h.body.appendChild(E('div', { class: 'npl-ok', text: '這班的客人都接待完了。完美結帳 ' + (cur.pf || 0) + ' 位。' })); h.foot([UI().btn('回到工作面板', function () { h.close(); }, { primary: true })]); return; }
      var cu = list[st.i];
      h.setTitle('收銀台', '客人 ' + (st.i + 1) + '／3 · ' + cu.who);
      h.body.appendChild(E('div', { class: 'npl-ask' }, [E('b', { text: cu.who + '：' }), '「' + cu.ask + '」']));
      var wrong = function (msg) { st.mis++; var x = X(); if (x.job.cur) x.job.cur.mis = (x.job.cur.mis || 0) + 1; save(); flash(msg || '不對喔，再想想', true); redrawAll(); };
      var finish = function () {
        if (!X().job.cur || !work('cs')) return; var x = X(); if (!x.job.cur) return; var perfect = st.mis === 0;
        x.job.cur.t.cs.push([cu.k === 'buy' ? 1 : 0, perfect ? 1 : 0]);
        if (cu.k === 'buy') { if (perfect) x.job.cur.pf = (x.job.cur.pf || 0) + 1; each(cu.want, function (k, q) { x.sh.s[k] = Math.max(0, (x.sh.s[k] || 0) - q); }); }
        save(); flash(perfect ? (cu.k === 'buy' ? '完美結帳！+' + PERFECT_BONUS + ' NC 獎金' : '處理得很好！') : '完成了（中途出錯 ' + st.mis + ' 次）');
        st.step = 'scan'; st.scan = {}; st.mis = 0; redrawAll();
      };
      if (cu.k !== 'buy') {
        h.body.appendChild(UI().p(cu.k === 'parcel' ? '找出取件碼對得上的包裹：' : cu.k === 'where' ? '告訴客人放在哪個貨架：' : '哪一樣是這週的新品？'));
        h.body.appendChild(grid(cu.opts.map(function (t, k) { return tile(t, '', function () { if (k === cu.ok) finish(); else wrong(cu.k === 'parcel' ? '取件碼對不上，再看一次' : null); }, { data: 'opt-' + k }); })));
        return;
      }
      if (st.step === 'scan') {
        h.body.appendChild(UI().p('第 1 步：只掃客人要的商品，一次點一下掃一個。'));
        h.body.appendChild(grid(cu.tiles.map(function (k) { return tile(nm(k), R.price(k) + ' NC' + (st.scan[k] ? ' · 已掃 ' + st.scan[k] : ''), function () { st.scan[k] = (st.scan[k] || 0) + 1; redrawAll(); }, { on: !!st.scan[k], data: k }); })));
        var lines = Object.keys(st.scan).filter(function (k) { return st.scan[k] > 0; });
        sec(h, '已掃描');
        if (!lines.length) h.body.appendChild(UI().note('還沒掃描。'));
        lines.forEach(function (k) { h.body.appendChild(E('div', { class: 'npl-line' }, [E('div', { class: 't' }, [E('b', { text: nm(k) }), E('span', { text: R.price(k) + ' NC × ' + st.scan[k] })]), stepper(st.scan[k], 0, 5, function (v) { st.scan[k] = v; redrawAll(); })])); });
        h.foot([UI().btn('第 2 步：確認數量', function () { var okk = Object.keys(cu.want).every(function (k) { return st.scan[k] === cu.want[k]; }) && Object.keys(st.scan).every(function (k) { return !st.scan[k] || cu.want[k]; }); if (!okk) { wrong('數量不對：再看一次客人要什麼'); return; } st.step = 'amt'; redrawAll(); }, { primary: true, once: false })]);
        return;
      }
      if (st.step === 'amt') {
        h.body.appendChild(UI().p('第 3 步：應付金額是多少？'));
        h.body.appendChild(UI().note(Object.keys(cu.want).map(function (k) { return nm(k) + ' ' + R.price(k) + ' NC × ' + cu.want[k]; }).join('、')));
        h.body.appendChild(grid(cu.amts.map(function (v) { return tile(v + ' NC', '', function () { if (v === cu.total) { st.step = cu.chg ? 'chg' : 'end'; if (!cu.chg) finish(); else redrawAll(); } else wrong('金額算錯了，再算一次'); }, { data: 'amt-' + v }); }), true));
        return;
      }
      if (st.step === 'chg') {
        h.body.appendChild(UI().p('第 4 步：應付 ' + cu.total + ' NC，客人給你 ' + cu.bill + ' NC。要怎麼找零？'));
        h.body.appendChild(E('div', { class: 'nui-acts' }, cu.cOpts.map(function (t, k) { return tile(t, '', function () { if (t === cu.coins) finish(); else wrong('找錯錢了，再算一次'); }, { data: 'chg-' + k }); })));
      }
    });
  }

  // ---------- 小遊戲（NeonMini.toast／drink） ----------
  function startMini(o, a) {
    var mini = W.NeonMini && W.NeonMini[a.mini];
    if (!mini || typeof mini.open !== 'function') { flash('尚未開放', true); return; }
    try {
      mini.open({ H: M.H, where: 'home', order: null, onDone: function (res) {
        if (res && res.ok) { M.H.log('你在家' + (a.mini === 'toast' ? '烤好了' : '調好了') + (res.name || '一份成品') + '。', 'act'); }
        M.H.refresh(); redrawAll();
      } });
    } catch (e) { console.warn('[新霓市・場所]', e); flash('小遊戲打不開', true); }
  }

  // ================= 6. 模組 =================
  M.init = function (H0) { M.H = H0; addItems(); reload(); };
  M.on = function (type, snap) {
    if (type === 'life') { M.bag = {}; M.mg = null; M.room = 'bed'; M.x = R.blank(); return false; }
    if (type === 'load') { M.bag = {}; M.mg = null; reload(); return false; }
    if (type === 'day') {
      reload(); var x = X(), c = { s: snap, x: x, relax: !!M.H.opt('place.relax') };
      R.restock(x, snap.day); if (c.relax) R.relaxCover(x, snap.day);
      var ri = R.rentInfo(snap, x, c.relax), msgs = [];
      if (!ri.relax && ri.late > 0) msgs.push('管理處提醒：第 ' + ri.period + ' 期房租已經遲繳 ' + ri.late + ' 天，有空到一樓管理處繳就好（不會被趕出去）。');
      else if (!ri.relax && snap.day === ri.opens) msgs.push('信箱裡有一張房租帳單：第 ' + ri.period + ' 期 ' + ri.amount + ' NC，第 ' + ri.due + ' 天前繳。');
      var arrived = x.pk.filter(function (p) { return p.d === snap.day; }).length; if (arrived) msgs.push('快遞櫃通知：你有 ' + arrived + ' 件包裹到了，在公寓大堂領取。');
      var p = R.plant(x.h.pl, snap.day); if (p.st === 'grow' && p.dry) msgs.push('陽台的花盆土很乾了，今天記得澆水。');
      if (x.job.cur && x.job.cur.d < snap.day) msgs.push('便利商店：你上一班還沒結算，到收銀台補結算。');
      save(); msgs.forEach(function (t) { M.H.log(t, 'sys'); });
      return false;
    }
    if (type === 'tick') {
      var w = M.x && M.x.h.wash; if (w && !w.n && R.T(snap) >= w.e) { w.n = 1; M.H.toast('洗衣機洗好了，記得取出晾乾'); save(); }
      return false;
    }
    return false;
  };
  M.acts = function (snap) {
    if (!snap || snap.virt || snap.scr !== 'city') return [];
    var out = [], n = Object.keys(snap.inv || {}).length;
    if (snap.atHome) out.push({ k: 'home', n: '我的家', sub: '房間、家具、公寓大堂', run: function () { openHome(); } });
    else if (snap.dist === 'alley' && VENUES.cvs.near.indexOf(snap.locName) >= 0) { var on = M.x && M.x.job.cur && M.x.job.cur.d === snap.day; out.push({ k: 'cvs', n: '便利商店', sub: on ? '上班中・回到工作面板' : '24 小時・購物、打工', run: function () { openStore(); } }); }
    out.push({ k: 'bag', n: '背包', sub: n ? n + ' 樣東西' : '還是空的', run: function () { openBag(); } });
    return out;
  };

  W.NeonPlace = {
    v: 1, D: { TYPES: TYPES, STATES: STATES, ROOMS: ROOMS, VENUES: VENUES, OBJ: OBJ, HOME: HOME, LOBBY: LOBBY, STORE: STORE, SHELVES: SHELVES, NEWPOOL: NEWPOOL, VEND: VEND, RECIPES: RECIPES, ITEMS: ITEMS, FIX: FIX, DOSE: DOSE, RENT: RENT, SHIFTS: SHIFTS, TXT: TXT, baseStock: baseStock, CAN: CAN, DYN: DYN, POST: POST, OST: OST, VIS: VIS, LAB: LAB },
    R: R, M: M,
    // 給測試看目前的小遊戲（唯讀副本）
    peek: function () { return cp(M.mg); },
    ext: function () { return cp(M.x); },
    open: { home: function () { return openHome(); }, store: function () { return openStore(); }, bag: function () { return openBag(); } }
  };
  addItems();
  (W.NeonMods = W.NeonMods || []).push(M);
  if (W.NeonHost) W.NeonHost.register(M);
})();
