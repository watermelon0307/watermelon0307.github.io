/* 小小田園 PIXEL FARM · 資料表（window.FarmData；Node 也能 require）
 *
 * 作物、魚、物品、食譜、商店、農場地形、外觀選項都在這裡。規則在 os/farm-sim.js，畫在 os/farm-art.js，畫面在 os/farm-game.js。
 * 這裡的數量就是遊戲裡真的有的數量：每一項都有圖、能拿到、能用。
 * 加內容：照下面的格式加一筆，farm-art.js 要有對應的圖（作物 crop.<id>、物品圖示 <id>），tools/farm-test 會檢查對不對得上。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FarmData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SEASONS = [
    { id: 'spring', name: '春', title: '櫻花物語' },
    { id: 'summer', name: '夏', title: '蟬鳴之夏' },
    { id: 'fall', name: '秋', title: '楓葉豐收' },
    { id: 'winter', name: '冬', title: '白雪小鎮' }
  ];
  var DAYS_PER_SEASON = 28;
  var WEATHER = { sun: '晴', rain: '雨', storm: '雷雨', snow: '雪', petal: '花吹雪', fog: '霧' };

  // 地面代碼（state.maps[*].g 裡存的數字）
  var G = { GRASS: 0, DIRT: 1, PATH: 2, SAND: 3, WATER: 4, FLOOR: 5, WALL: 6, CLIFF: 7, BRIDGE: 8, VOID: 9, SEA: 10, TATAMI: 11 };
  var GROUND_NAMES = ['grass', 'dirt', 'path', 'sand', 'water', 'floor', 'wall', 'cliff', 'bridge', 'void', 'sea', 'tatami'];

  /* 作物：days＝每一階段要幾天（4 段：種子→芽→幼苗→成株，走完就成熟）；regrow＝收成後幾天再結一次（沒有就拔掉）
     seasons＝能長的季節；seed＝種子價；sell＝普通品質賣價；xp＝收成給的農業經驗 */
  var CROPS = {
    turnip:     { name: '蕪菁',   seasons: ['spring'],          days: [1, 1, 1, 1], seed: 20,  sell: 38,  xp: 6 },
    potato:     { name: '馬鈴薯', seasons: ['spring'],          days: [1, 2, 2, 1], seed: 40,  sell: 78,  xp: 9, extra: 0.25 },
    tulip:      { name: '鬱金香', seasons: ['spring'],          days: [1, 2, 2, 1], seed: 25,  sell: 52,  xp: 8, flower: true },
    strawberry: { name: '草莓',   seasons: ['spring'],          days: [2, 2, 2, 2], seed: 90,  sell: 68,  xp: 12, regrow: 3 },
    cabbage:    { name: '高麗菜', seasons: ['spring'],          days: [2, 2, 3, 2], seed: 75,  sell: 168, xp: 16 },
    tomato:     { name: '番茄',   seasons: ['summer'],          days: [2, 2, 2, 2], seed: 55,  sell: 46,  xp: 10, regrow: 3 },
    blueberry:  { name: '藍莓',   seasons: ['summer'],          days: [2, 2, 3, 2], seed: 85,  sell: 34,  xp: 11, regrow: 3, yield: 3 },
    sunflower:  { name: '向日葵', seasons: ['summer', 'fall'],  days: [2, 2, 2, 2], seed: 60,  sell: 96,  xp: 12, flower: true },
    corn:       { name: '玉米',   seasons: ['summer', 'fall'],  days: [2, 3, 3, 2], seed: 110, sell: 58,  xp: 12, regrow: 4 },
    melon:      { name: '西瓜',   seasons: ['summer'],          days: [2, 3, 4, 3], seed: 85,  sell: 250, xp: 22 },
    eggplant:   { name: '茄子',   seasons: ['fall'],            days: [1, 2, 1, 1], seed: 30,  sell: 48,  xp: 9, regrow: 4 },
    sweetpotato:{ name: '地瓜',   seasons: ['fall'],            days: [2, 2, 2, 1], seed: 50,  sell: 115, xp: 12 },
    grape:      { name: '葡萄',   seasons: ['fall'],            days: [2, 2, 3, 2], seed: 70,  sell: 62,  xp: 12, regrow: 3 },
    pumpkin:    { name: '南瓜',   seasons: ['fall'],            days: [2, 3, 4, 3], seed: 100, sell: 300, xp: 24 },
    spinach:    { name: '冬菠菜', seasons: ['winter'],          days: [1, 1, 2, 1], seed: 35,  sell: 64,  xp: 8 },
    daikon:     { name: '白蘿蔔', seasons: ['winter'],          days: [1, 2, 2, 1], seed: 45,  sell: 92,  xp: 10 },
    snowdrop:   { name: '雪花蓮', seasons: ['winter'],          days: [2, 2, 2, 1], seed: 40,  sell: 86,  xp: 10, flower: true },
    wintermelon:{ name: '冬瓜',   seasons: ['winter'],          days: [2, 3, 3, 2], seed: 80,  sell: 210, xp: 20 }
  };
  var CROP_STAGES = 5;   // 圖：0 種子、1 芽、2 幼苗、3 成株、4 成熟；會再結的另有 5（剛採完）

  /* 魚：water＝river／pond／sea；seasons 空的＝四季；time＝[開始分鐘, 結束分鐘)（一天從 360 到 1560）；
     weather 空的＝都可以；diff 1–10（拉線難度）；w＝出現的權重 */
  var FISH = {
    crucian:   { name: '鯽魚',   water: ['river', 'pond'], seasons: [],                    time: [360, 1560], diff: 1, sell: 30,  w: 10 },
    minnow:    { name: '溪哥',   water: ['river'],         seasons: [],                    time: [360, 1140], diff: 2, sell: 35,  w: 9 },
    goldfish:  { name: '金魚',   water: ['pond'],          seasons: ['spring', 'summer'],  time: [360, 1560], diff: 2, sell: 60,  w: 6 },
    koi:       { name: '錦鯉',   water: ['pond'],          seasons: [],                    time: [480, 1200], diff: 5, sell: 180, w: 2 },
    trout:     { name: '虹鱒',   water: ['river'],         seasons: ['spring', 'fall'],    time: [360, 1140], diff: 4, sell: 95,  w: 5 },
    ayu:       { name: '香魚',   water: ['river'],         seasons: ['summer'],            time: [360, 1080], diff: 4, sell: 110, w: 5 },
    catfish:   { name: '鯰魚',   water: ['river', 'pond'], seasons: ['spring', 'summer', 'fall'], time: [1080, 1560], diff: 6, sell: 160, w: 3, weather: ['rain', 'storm'] },
    eel:       { name: '鰻魚',   water: ['river'],         seasons: ['summer', 'fall'],    time: [1140, 1560], diff: 7, sell: 220, w: 2 },
    salmon:    { name: '鮭魚',   water: ['river'],         seasons: ['fall'],              time: [360, 1140], diff: 5, sell: 140, w: 4 },
    smelt:     { name: '公魚',   water: ['river', 'pond'], seasons: ['winter'],            time: [360, 1560], diff: 2, sell: 55,  w: 8 },
    icefish:   { name: '雪見魚', water: ['pond'],          seasons: ['winter'],            time: [360, 960],  diff: 6, sell: 230, w: 2, weather: ['snow'] },
    sardine:   { name: '沙丁魚', water: ['sea'],           seasons: [],                    time: [360, 1560], diff: 2, sell: 40,  w: 10 },
    mackerel:  { name: '鯖魚',   water: ['sea'],           seasons: ['spring', 'fall', 'winter'], time: [360, 1200], diff: 3, sell: 70, w: 7 },
    seabream:  { name: '鯛魚',   water: ['sea'],           seasons: ['spring', 'summer'],  time: [360, 1140], diff: 5, sell: 150, w: 4 },
    squid:     { name: '魷魚',   water: ['sea'],           seasons: ['summer', 'winter'],  time: [1080, 1560], diff: 5, sell: 120, w: 4 },
    flounder:  { name: '比目魚', water: ['sea'],           seasons: ['fall', 'winter'],    time: [360, 1200], diff: 4, sell: 105, w: 5 },
    tuna:      { name: '鮪魚',   water: ['sea'],           seasons: ['summer', 'fall'],    time: [360, 1080], diff: 8, sell: 320, w: 1 },
    puffer:    { name: '河豚',   water: ['sea'],           seasons: ['summer'],            time: [720, 960],  diff: 7, sell: 260, w: 1, weather: ['sun'] },
    sakurafish:{ name: '櫻鱒',   water: ['river'],         seasons: ['spring'],            time: [360, 720],  diff: 6, sell: 240, w: 1, weather: ['petal', 'rain'] },
    moonkoi:   { name: '月光鯉', water: ['pond'],          seasons: [],                    time: [1260, 1560], diff: 9, sell: 520, w: 1, weather: ['sun'] }
  };

  /* 物品。kind：tool 工具、seed 種子、crop 作物、fish 魚、res 資源、fert 肥料、place 能擺的、food 料理、forage 採集物、junk 雜物
     stack 0＝不能疊。eat＝吃了回多少體力 */
  var ITEMS = {
    hoe:     { name: '鋤頭',   kind: 'tool', stack: 0, tip: '把泥土或草地翻成田' },
    can:     { name: '澆水壺', kind: 'tool', stack: 0, tip: '澆田；到水邊可以裝水', cap: 20 },
    axe:     { name: '斧頭',   kind: 'tool', stack: 0, tip: '砍樹、劈木頭' },
    pick:    { name: '十字鎬', kind: 'tool', stack: 0, tip: '敲石頭、把田填回去' },
    scythe:  { name: '鐮刀',   kind: 'tool', stack: 0, tip: '割雜草，不花體力' },
    rod:     { name: '竹釣竿', kind: 'tool', stack: 0, tip: '面向水面拋竿' },
    wood:    { name: '木材',   kind: 'res', sell: 4 },
    stone:   { name: '石頭',   kind: 'res', sell: 3 },
    fiber:   { name: '草纖維', kind: 'res', sell: 2 },
    sap:     { name: '樹液',   kind: 'res', sell: 5 },
    fert:    { name: '堆肥',     kind: 'fert', buy: 30, sell: 8,  q: 1, tip: '撒在田裡，比較容易長出銀星、金星' },
    fert2:   { name: '高級肥料', kind: 'fert', buy: 90, sell: 25, q: 2, tip: '有機會長出虹星' },
    sprinkler: { name: '灑水器', kind: 'place', sell: 60, tip: '每天早上幫上下左右四格澆水' },
    chest:   { name: '木箱',   kind: 'place', sell: 20, tip: '放在地上存東西' },
    scarecrow: { name: '稻草人', kind: 'place', sell: 30, tip: '放在田邊，烏鴉就不來吃作物' },
    bait:    { name: '魚餌',   kind: 'res', buy: 6, sell: 1, tip: '帶在身上，魚比較快上鉤（每次拋竿用掉一個）' },
    // 採集物
    wildonion: { name: '野蔥',   kind: 'forage', sell: 22, eat: 8,  seasons: ['spring'] },
    dandelion: { name: '蒲公英', kind: 'forage', sell: 26, eat: 6,  seasons: ['spring'] },
    sakura:    { name: '櫻花瓣', kind: 'forage', sell: 30,          seasons: ['spring'] },
    wildberry: { name: '野莓',   kind: 'forage', sell: 28, eat: 10, seasons: ['summer'] },
    shell:     { name: '貝殼',   kind: 'forage', sell: 32,          seasons: ['spring', 'summer', 'fall', 'winter'], beach: true },
    mushroom:  { name: '香菇',   kind: 'forage', sell: 36, eat: 10, seasons: ['fall'] },
    chestnut:  { name: '栗子',   kind: 'forage', sell: 34, eat: 9,  seasons: ['fall'] },
    mapleleaf: { name: '紅葉',   kind: 'forage', sell: 24,          seasons: ['fall'] },
    wintermint:{ name: '冬薄荷', kind: 'forage', sell: 38, eat: 8,  seasons: ['winter'] },
    snowberry: { name: '雪果',   kind: 'forage', sell: 42, eat: 10, seasons: ['winter'] },
    // 料理（食譜在 RECIPES）
    grilledfish: { name: '鹽烤魚',     kind: 'food', sell: 90,  eat: 40 },
    salad:       { name: '田園沙拉',   kind: 'food', sell: 110, eat: 45 },
    vegsoup:     { name: '蔬菜湯',     kind: 'food', sell: 150, eat: 55 },
    jam:         { name: '草莓果醬',   kind: 'food', sell: 190, eat: 35 },
    cornsoup:    { name: '玉米濃湯',   kind: 'food', sell: 170, eat: 60 },
    bakedpotato: { name: '烤地瓜',     kind: 'food', sell: 160, eat: 50 },
    pumpkinpie:  { name: '南瓜派',     kind: 'food', sell: 420, eat: 80 },
    fishsoup:    { name: '味噌魚湯',   kind: 'food', sell: 200, eat: 70 },
    berrytea:    { name: '莓果茶',     kind: 'food', sell: 120, eat: 30 },
    hotpot:      { name: '冬日小火鍋', kind: 'food', sell: 380, eat: 90 },
    mushroomrice:{ name: '香菇炊飯',   kind: 'food', sell: 180, eat: 60 },
    sashimi:     { name: '生魚片',     kind: 'food', sell: 260, eat: 55 }
  };
  // 作物與種子、魚補進物品表
  Object.keys(CROPS).forEach(function (id) {
    var c = CROPS[id];
    ITEMS[id] = { name: c.name, kind: 'crop', sell: c.sell, eat: c.flower ? 0 : Math.max(6, Math.round(c.sell / 6)), crop: id };
    ITEMS['seed_' + id] = { name: c.name + '種子', kind: 'seed', buy: c.seed, sell: Math.floor(c.seed / 2), crop: id, tip: seasonNames(c.seasons) + '季・' + sum(c.days) + ' 天成熟' + (c.regrow ? '・之後每 ' + c.regrow + ' 天再收' : '') };
  });
  Object.keys(FISH).forEach(function (id) { ITEMS[id] = { name: FISH[id].name, kind: 'fish', sell: FISH[id].sell, eat: 12, fish: id }; });
  Object.keys(ITEMS).forEach(function (id) { var it = ITEMS[id]; it.id = id; if (it.stack == null) it.stack = 999; });

  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function seasonNames(a) { return a.map(function (s) { return ({ spring: '春', summer: '夏', fall: '秋', winter: '冬' })[s]; }).join('、'); }

  /* 食譜：need＝{ 物品 id 或 '@類別': 數量 }。@fish 任何魚、@veg 任何（非花的）作物、@forage 任何採集物 */
  var RECIPES = {
    grilledfish: { need: { '@fish': 1 }, lv: 0 },
    salad:       { need: { '@veg': 2 }, lv: 0 },
    berrytea:    { need: { '@forage': 2 }, lv: 0 },
    vegsoup:     { need: { '@veg': 3 }, lv: 1 },
    jam:         { need: { strawberry: 3 }, lv: 1 },
    bakedpotato: { need: { sweetpotato: 1, wood: 2 }, lv: 1 },
    cornsoup:    { need: { corn: 2, potato: 1 }, lv: 2 },
    fishsoup:    { need: { '@fish': 2, '@veg': 1 }, lv: 2 },
    mushroomrice:{ need: { mushroom: 2, '@veg': 1 }, lv: 2 },
    sashimi:     { need: { '@fish': 3 }, lv: 3 },
    pumpkinpie:  { need: { pumpkin: 1, chestnut: 2 }, lv: 3 },
    hotpot:      { need: { daikon: 1, spinach: 1, '@fish': 1 }, lv: 3 }
  };
  /* 手工：在工作檯做 */
  var CRAFTS = {
    chest:     { need: { wood: 30 }, lv: 0 },
    scarecrow: { need: { wood: 20, fiber: 15 }, lv: 0 },
    fert:      { need: { fiber: 4, sap: 1 }, lv: 0, n: 2 },
    sprinkler: { need: { stone: 25, wood: 10 }, lv: 2 },
    fert2:     { need: { fert: 2, '@fish': 1 }, lv: 3, n: 2 }
  };

  /* 商店。stock＝function(season) 回傳賣的東西 */
  var SHOPS = {
    seed: { name: '小滿種子行', keeper: '阿滿', hours: [540, 1080], stock: function (season) {
      return Object.keys(CROPS).filter(function (id) { return CROPS[id].seasons.indexOf(season) >= 0; }).map(function (id) { return 'seed_' + id; }).concat(['fert', 'fert2']);
    } },
    tackle: { name: '川邊漁具', keeper: '老汐', hours: [480, 1140], stock: function () { return ['bait']; } }
  };

  /* 六種農場地形（farm-sim 的地圖生成照這些參數） */
  var FARM_TYPES = {
    field:  { name: '田園農場', tip: '大片耕地，適合種植', water: 'pond',  trees: 0.05, rocks: 0.03, open: 0.9 },
    river:  { name: '河畔農場', tip: '河流環繞，魚很多',   water: 'river', trees: 0.07, rocks: 0.03, open: 0.7 },
    forest: { name: '森林農場', tip: '樹多，採集物多',     water: 'pond',  trees: 0.2,  rocks: 0.03, open: 0.5 },
    beach:  { name: '海濱農場', tip: '沙灘、貝殼、海釣',   water: 'sea',   trees: 0.05, rocks: 0.02, open: 0.7 },
    valley: { name: '山谷農場', tip: '山壁環繞，石頭多',   water: 'river', trees: 0.08, rocks: 0.12, open: 0.6 },
    sakura: { name: '櫻花農場', tip: '櫻花樹與庭園水池',   water: 'pond',  trees: 0.12, rocks: 0.02, open: 0.7, sakura: true }
  };

  /* 人物外觀（分層：身體、眼睛、下身、上衣、頭髮、帽子）。每一項 farm-art.js 都有畫 */
  var LOOKS = {
    skin: ['#FBE3CF', '#F6D3B5', '#EDBE98', '#D9A074', '#B97F56', '#8C5A3C'],
    hair: ['short', 'bob', 'long', 'twin', 'pony', 'spiky', 'side', 'bun', 'wavy', 'hime', 'messy', 'buzz'],
    hairNames: ['清爽短髮', '波波頭', '長直髮', '雙馬尾', '馬尾', '刺蝟頭', '側分', '丸子頭', '長捲髮', '姬髮式', '亂翹', '平頭'],
    hairColor: ['#2B2330', '#4A3428', '#6B4A32', '#8E6239', '#B98A4E', '#E0B872', '#F3DDA4', '#E9E4DC', '#9AA2AE', '#C8524A', '#E58A6A', '#F2A7B8', '#B58BD6', '#6C8FD8', '#5DB7B0', '#7DB86A'],
    eyes: ['#3A2A22', '#5B3F2A', '#2E5E8C', '#3F8C6A', '#7A4FA0', '#B0503A', '#6B6F78', '#C8922E'],
    top: ['tee', 'shirt', 'overalls', 'hoodie', 'kimono', 'sweater'],
    topNames: ['T 恤', '襯衫', '吊帶工作服', '連帽衫', '作務衣', '毛衣'],
    topColor: ['#E8E4DA', '#D9584E', '#E79A4B', '#EBCB5A', '#7FB866', '#4FA79B', '#5C8FD6', '#6C6AC0', '#B07AC8', '#E88FB0', '#8A6A4A', '#3D4452'],
    bottom: ['pants', 'shorts', 'skirt'],
    bottomNames: ['長褲', '短褲', '裙子'],
    bottomColor: ['#4A5A7A', '#3D4452', '#8A6A4A', '#C9B58A', '#6E8B5A', '#A8504A', '#E8E4DA', '#7A5C9A'],
    hat: ['none', 'straw', 'cap', 'beanie', 'ribbon', 'flower', 'bandana'],
    hatNames: ['不戴', '草帽', '棒球帽', '毛帽', '蝴蝶結', '花飾', '頭巾'],
    hatColor: ['#E3C77A', '#D9584E', '#5C8FD6', '#7FB866', '#E88FB0', '#E8E4DA', '#3D4452', '#B07AC8']
  };
  function defaultLook(seed) {
    var n = Math.abs(seed | 0);
    function pick(a, k) { return (n >> k) % a.length; }
    return { skin: pick(LOOKS.skin, 0) % 4, hair: pick(LOOKS.hair, 2), hairColor: pick(LOOKS.hairColor, 5), eyes: pick(LOOKS.eyes, 7), top: pick(LOOKS.top, 9), topColor: pick(LOOKS.topColor, 11), bottom: pick(LOOKS.bottom, 13), bottomColor: pick(LOOKS.bottomColor, 15), hat: 0, hatColor: 0 };
  }

  var SKILLS = { farm: '農業', fish: '釣魚', forage: '採集', cook: '料理', craft: '製作' };
  var MAX_LEVEL = 10;
  function xpFor(lv) { return 40 * lv * lv + 60 * lv; }      // 升到 lv 級總共要的經驗
  function levelOf(xp) { var l = 0; while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++; return l; }

  var QUALITY = ['', '銀星', '金星', '虹星'];
  var QUALITY_MUL = [1, 1.25, 1.5, 2];

  return {
    SEASONS: SEASONS, DAYS_PER_SEASON: DAYS_PER_SEASON, WEATHER: WEATHER, G: G, GROUND_NAMES: GROUND_NAMES,
    CROPS: CROPS, CROP_STAGES: CROP_STAGES, FISH: FISH, ITEMS: ITEMS, RECIPES: RECIPES, CRAFTS: CRAFTS, SHOPS: SHOPS,
    FARM_TYPES: FARM_TYPES, LOOKS: LOOKS, defaultLook: defaultLook, SKILLS: SKILLS, MAX_LEVEL: MAX_LEVEL, xpFor: xpFor, levelOf: levelOf,
    QUALITY: QUALITY, QUALITY_MUL: QUALITY_MUL,
    DAY_START: 360, DAY_END: 1560, MAX_ENERGY: 100, INV_SIZE: 24, HOTBAR: 8, MAX_PLAYERS: 8,
    /* 地上的東西（state.maps[*].o 的 k）。block＝擋路；w,h＝佔幾格（以左上角為準） */
    OBJECTS: {
      tree:    { block: true }, sakuratree: { block: true }, pine: { block: true }, stump: { block: true },
      rock:    { block: true }, bigrock: { block: true, w: 2, h: 2 }, weed: { block: false }, log: { block: true },
      forage:  { block: false }, bin: { block: true }, chest: { block: true }, sprinkler: { block: true }, scarecrow: { block: true },
      house:   { block: true, w: 5, h: 4 }, shop_seed: { block: true, w: 5, h: 4 }, shop_tackle: { block: true, w: 4, h: 4 },
      bed:     { block: true, w: 2, h: 2 }, stove: { block: true }, bench: { block: true }, table: { block: true, w: 2, h: 1 },
      shelf:   { block: true }, plant: { block: true }, rug: { block: false, w: 3, h: 2 }, lamp: { block: true }, fence: { block: true },
      sign:    { block: true }, well: { block: true }, lantern: { block: true }, flower: { block: false }, bush: { block: true },
      door:    { block: false }, exit: { block: false }, npc_seed: { block: true }, npc_tackle: { block: true }, mailbox: { block: true }
    }
  };
});
