/* 時光番茄鐘共用核心（yw-timelab.js，window.YWTimeLab）
 * App 頁 os/TimeLab.html 和主畫面的「時光番茄鐘」組件讀寫同一份資料（localStorage warmth.timelab.v1），
 * 所以在桌面按開始、進 App 看到的是同一個計時器。
 *
 * 計時只記時間戳（acc＝暫停前已經跑了幾毫秒、from＝這一段從什麼時候開始跑），不靠 setInterval 累加：
 * 關掉頁面、切到別的 App 也照算，回來時用 settle() 補結算。
 * 自動循環只在「剛好看著」的時候接下一段（結束後 90 秒內有頁面開著）；離開好幾個小時回來，不會替你連跑好幾輪。
 *
 * 遊戲規則（EXP、時光露珠、時光花園、每月挑戰）都在這裡。時光露珠是遊戲內貨幣，不能跟虹幣互換
 * （資料欄位沿用 me.gem：2026-12 從「專注寶石」改名時沒有改欄位，舊存檔不用轉）；
 * 休息、漏打卡、暫停都不會扣分，花不會枯萎，寵物不會離開，拿到的獎勵不會消失。
 * 2026-12：拿掉像素 RPG 的一切（像素寵物、像素風格），改成手繪治癒的「時光花園」。
 * 雲端存檔（yw-cloud-save.js）會把這個 key 一起帶走，不用另外接。 */
(function () {
  'use strict';
  var KEY = 'warmth.timelab.v1';
  var MIN = 60000;

  // [id, 名稱, 分鐘, 用途]
  var MODES = [
    ['micro', '微型專注', 5, '快速開始任務'],
    ['light', '輕量專注', 15, '背單字、整理資料'],
    ['classic', '經典番茄鐘', 25, '日常學習'],
    ['deep', '深度專注', 45, '閱讀、創作'],
    ['long', '長時間專注', 60, '專案開發'],
    ['free', '自由計時', 0, '正計時或自訂倒數']
  ];
  // [id, 名稱, 顏色]
  var CATS = [['study', '學習', '#7FA37A'], ['lang', '語言', '#E39AAC'], ['read', '閱讀', '#9C8BD6'], ['art', '創作', '#E3A35F'],
    ['write', '寫作', '#6FA6CF'], ['dev', '開發', '#5E8C9E'], ['life', '生活', '#D98D74'], ['hobby', '興趣', '#B58ACB']];
  // [id, 職業, 對應的現實任務, 加成分類]
  var JOBS = [['scholar', '星夜學者', '閱讀、複習、考試', ['study', 'read']], ['lingo', '語言魔法師', '背單字、外語學習', ['lang']],
    ['artist', '幻想畫師', '繪畫、立繪設計', ['art']], ['engineer', '機械工程師', '程式設計、開發', ['dev']],
    ['writer', '夢境作家', '寫作、劇本創作', ['write']], ['gardener', '森林園丁', '生活整理、植物照顧', ['life']],
    ['traveler', '時光旅人', '綜合任務，每種都有一點加成', []], ['alchemist', '星辰鍊金師', '自訂技能與興趣', ['hobby']]];
  var TIERS = ['見習', '初階', '熟練', '資深', '精英', '大師', '傳說', '神話', '星辰', '永恆'];
  // 每月挑戰（二次元幻想生物；也可以切成不戰鬥的季節養成）：[名字, 主題, 主色, 季節養成的活動名]
  var BOSSES = [['雪之精靈', '新年目標與學習計畫', '#8FBEE0', '初雪的庭院'], ['巧克力兔兔', '知識與語言學習', '#B4826A', '甜甜的巧克力工坊'],
    ['沉睡的花園魔女', '生活習慣與創作', '#94BE86', '喚醒春天的花園'], ['櫻花守護者', '時間管理與專注', '#EFA3B8', '櫻花季'],
    ['森林小鹿', '閱讀', '#C49A68', '森林散步'], ['星空圖書館管理員', '考試複習', '#8790D2', '星空讀書會'],
    ['海洋水母精靈', '興趣探索', '#76C2D4', '水母之海'], ['夏日煙火祭', '技能學習', '#EE957A', '煙火大會'],
    ['魔法學院', '開學計畫', '#A487CE', '入學典禮'], ['黑貓魔女', '創意挑戰', '#6C5A80', '魔女之夜'],
    ['紅茶與楓葉', '專注管理', '#D4845A', '楓葉茶會'], ['聖誕雪兔', '年度回顧', '#E39AA6', '雪夜的禮物']];
  // 專注場景：[id, 名稱, 時光露珠, 需要等級, 專屬環境音配方]
  var SCENES = [['rain', '雨夜書房', 0, 1, { rain: 60, page: 25, clock: 20 }], ['cafe', '草莓奶油咖啡廳', 0, 1, { cafe: 55, keys: 20 }],
    ['class', '放學後的教室', 60, 2, { clock: 35, birds: 25, page: 20 }], ['jelly', '深海水母館', 90, 3, { waves: 50, wind: 15 }],
    ['goth', '黑粉哥德房間', 120, 5, { fire: 40, rain: 35, cat: 20 }], ['neon', '新霓市公寓', 120, 5, { rain: 45, keys: 35, thunder: 20 }],
    ['rabbit', '白兔森林小屋', 160, 8, { wind: 45, birds: 45, fire: 20 }], ['star', '星空魔法圖書館', 220, 12, { library: 45, page: 30, clock: 25 }]];
  // 寵物：8 種動物 × 5 種毛色＝40 隻（手繪 Q 版，畫法在 os/timelab-art.js 的 pet()）
  var SPECIES = [['cat', '貓咪', [['cream', '奶油貓'], ['calico', '三花貓'], ['black', '黑貓'], ['gray', '灰藍貓'], ['ginger', '橘貓']]],
    ['bunny', '兔兔', [['white', '白兔'], ['milk', '奶茶兔'], ['gray', '灰兔'], ['dutch', '黑白兔'], ['sakura', '櫻花兔']]],
    ['puppy', '小狗', [['shiba', '柴犬'], ['samoyed', '薩摩耶'], ['choco', '巧克力狗'], ['beagle', '米格魯'], ['poodle', '杏色貴賓']]],
    ['hamster', '倉鼠', [['gold', '金倉鼠'], ['pearl', '珍珠倉鼠'], ['gray', '灰倉鼠'], ['pudding', '布丁倉鼠'], ['choco', '可可倉鼠']]],
    ['chick', '小雞', [['yellow', '小黃雞'], ['white', '小白雞'], ['brown', '栗子雞'], ['pink', '草莓雞'], ['mint', '薄荷雞']]],
    ['fox', '狐狸', [['red', '赤狐'], ['snow', '雪狐'], ['silver', '銀狐'], ['fennec', '耳廓狐'], ['star', '星光狐']]],
    ['owl', '貓頭鷹', [['brown', '褐林鴞'], ['snowy', '雪鴞'], ['barn', '倉鴞'], ['gray', '灰林鴞'], ['night', '藍夜鴞']]],
    ['hedgehog', '刺蝟', [['chestnut', '栗子刺蝟'], ['cream', '奶油刺蝟'], ['choco', '巧克力刺蝟'], ['white', '白刺蝟'], ['berry', '莓果刺蝟']]]];
  var PETS = [];   // [id, 名稱, 時光露珠, 需要等級, 種類]
  SPECIES.forEach(function (sp, i) { sp[2].forEach(function (c, j) { PETS.push([sp[0] + '-' + c[0], c[1], i || j ? 20 + i * 12 + j * 15 : 0, 1 + i * 2 + j, sp[0]]); }); });
  // 花卉：20 種花 × 4 種顏色＝80 種。越後面的花越晚解鎖；第三、四種顏色比較稀有，長得比較久
  var FLW = [['daisy', '雛菊', [['white', '白雛菊'], ['pink', '粉紅雛菊'], ['yellow', '鵝黃雛菊'], ['blue', '水藍雛菊']]],
    ['sakura', '櫻花', [['pink', '染井吉野'], ['white', '白櫻'], ['peach', '河津櫻'], ['red', '八重紅櫻']]],
    ['tulip', '鬱金香', [['red', '紅鬱金香'], ['yellow', '黃鬱金香'], ['pink', '粉鬱金香'], ['violet', '夜皇后鬱金香']]],
    ['forget', '勿忘我', [['blue', '勿忘我'], ['pink', '粉色勿忘我'], ['white', '白色勿忘我'], ['lilac', '薰紫勿忘我']]],
    ['cosmos', '波斯菊', [['pink', '粉波斯菊'], ['white', '白波斯菊'], ['coral', '珊瑚波斯菊'], ['wine', '巧克力波斯菊']]],
    ['lily', '鈴蘭', [['white', '鈴蘭'], ['pink', '粉鈴蘭'], ['cream', '奶油鈴蘭'], ['blue', '月光鈴蘭']]],
    ['lavender', '薰衣草', [['lilac', '薰衣草'], ['violet', '深紫薰衣草'], ['pink', '粉薰衣草'], ['white', '白薰衣草']]],
    ['sun', '向日葵', [['yellow', '向日葵'], ['cream', '檸檬向日葵'], ['wine', '酒紅向日葵'], ['peach', '蜜桃向日葵']]],
    ['bell', '桔梗', [['violet', '紫桔梗'], ['white', '白桔梗'], ['pink', '粉桔梗'], ['blue', '藍桔梗']]],
    ['poppy', '罌粟花', [['red', '虞美人'], ['coral', '珊瑚罌粟'], ['white', '白罌粟'], ['yellow', '冰島罌粟']]],
    ['camellia', '山茶花', [['red', '紅山茶'], ['pink', '粉山茶'], ['white', '白山茶'], ['coral', '珊瑚山茶']]],
    ['morning', '牽牛花', [['blue', '藍牽牛'], ['violet', '紫牽牛'], ['pink', '粉牽牛'], ['white', '白牽牛']]],
    ['hydra', '繡球花', [['blue', '藍繡球'], ['pink', '粉繡球'], ['lilac', '紫繡球'], ['white', '白繡球']]],
    ['jasmine', '茉莉', [['white', '茉莉'], ['cream', '奶油茉莉'], ['yellow', '黃素馨'], ['pink', '粉茉莉']]],
    ['dandelion', '蒲公英', [['yellow', '蒲公英'], ['white', '蒲公英絨球'], ['peach', '橘色蒲公英'], ['lilac', '夢幻蒲公英']]],
    ['carnation', '康乃馨', [['pink', '粉康乃馨'], ['red', '紅康乃馨'], ['white', '白康乃馨'], ['peach', '蜜桃康乃馨']]],
    ['iris', '鳶尾', [['violet', '紫鳶尾'], ['blue', '藍鳶尾'], ['yellow', '黃菖蒲'], ['white', '白鳶尾']]],
    ['dahlia', '大理花', [['coral', '珊瑚大理花'], ['pink', '粉大理花'], ['red', '緋紅大理花'], ['cream', '奶油大理花']]],
    ['gardenia', '梔子花', [['white', '梔子花'], ['cream', '奶油梔子'], ['pink', '粉梔子'], ['mint', '薄荷梔子']]],
    ['rose', '玫瑰', [['red', '紅玫瑰'], ['pink', '粉玫瑰'], ['white', '白玫瑰'], ['navy', '星夜藍玫瑰']]]];
  var FLOWERS = [];   // [id, 名稱, 花種, 顏色, 稀有度 0 常見／1 稀有／2 夢幻, 長成要的專注分鐘, 種子價格（時光露珠）, 需要等級]
  FLW.forEach(function (f, t) { f[2].forEach(function (c, j) { FLOWERS.push([f[0] + '-' + c[0], c[1], f[0], c[0], j < 2 ? 0 : j - 1, [25, 40, 60, 90][j], 5 + t + [0, 0, 5, 15][j], 1 + Math.floor(t * 2.4) + [0, 0, 2, 4][j]]); }); });
  var RARITY = ['常見', '稀有', '夢幻'];
  // 手繪家具：[id, 名稱, 時光露珠, 需要等級, 位置（desk 桌上／wall 牆上）]
  var DECOR = [['mug', '熱可可馬克杯', 0, 1, 'desk'], ['books', '書堆', 15, 1, 'desk'], ['succulent', '多肉盆栽', 20, 2, 'desk'], ['lamp', '小檯燈', 25, 2, 'desk'],
    ['vase', '花瓶', 30, 3, 'desk'], ['cake', '草莓蛋糕', 25, 3, 'desk'], ['candle', '香氛蠟燭', 30, 4, 'desk'], ['teapot', '花茶壺', 35, 5, 'desk'],
    ['clock', '小座鐘', 35, 6, 'desk'], ['fishbowl', '金魚缸', 45, 8, 'desk'], ['globe', '地球儀', 45, 9, 'desk'], ['radio', '木頭收音機', 55, 11, 'desk'],
    ['garland', '星星燈串', 0, 1, 'wall'], ['frame', '小幅水彩畫', 25, 2, 'wall'], ['wreath', '乾燥花圈', 30, 4, 'wall'], ['calendar', '手繪月曆', 30, 5, 'wall'],
    ['bow', '蝴蝶結吊飾', 35, 6, 'wall'], ['moon', '月亮夜燈', 40, 7, 'wall'], ['wclock', '木質掛鐘', 45, 9, 'wall'], ['ivy', '吊掛綠蘿', 40, 10, 'wall']];
  // 番茄鐘造型：[id, 名稱, 時光露珠, 需要等級]（畫法與動畫在 os/timelab-art.js 的 face()）
  var FACES = [['flower', '花朵時鐘', 0, 1], ['cake', '草莓蛋糕', 0, 1], ['hourglass', '玻璃沙漏', 0, 1], ['ring', '經典圓環', 0, 1],
    ['soda', '薄荷汽水', 30, 2], ['moon', '星空月亮', 40, 3], ['cat', '貓咪時鐘', 50, 4], ['bunny', '兔兔懷錶', 60, 5],
    ['jelly', '水母玻璃瓶', 80, 6], ['perfume', '魔法香水瓶', 90, 8], ['ribbon', '黑色蝴蝶結', 100, 10], ['crystal', '水晶球', 120, 12], ['vinyl', '唱片播放器', 140, 15]];
  var STARTER = { rain: 1, cafe: 1, 'cat-cream': 1, flower: 1, cake: 1, hourglass: 1, ring: 1, mug: 1, garland: 1 };
  // 徽章：[id, 名稱, 說明]
  var BADGES = [['first', '第一顆番茄', '完成第一次專注'], ['s10', '十顆番茄', '完成 10 次專注'], ['s100', '番茄農場主', '完成 100 次專注'],
    ['deep', '心流潛水員', '一次專注 45 分鐘以上'], ['early', '晨光研究員', '早上 8 點前完成專注'], ['night', '星夜守望者', '晚上 11 點後完成專注'],
    ['streak7', '七日連續', '連續 7 天都有專注'], ['streak30', '三十日連續', '連續 30 天都有專注'], ['goal10', '說到做到', '有 10 天達成每日專注目標'],
    ['task50', '任務達人', '完成 50 個任務'], ['h10', '十小時', '累計專注 10 小時'], ['h100', '百小時', '累計專注 100 小時'],
    ['mixer', '調音師', '存一組自己的環境音配方'], ['f1', '第一朵花', '在時光花園收成第一朵花'], ['f10', '小小花圃', '收集 10 種花'],
    ['f40', '花之研究員', '收集 40 種花'], ['f80', '時光花園主人', '收集全部 80 種花'], ['p5', '動物朋友', '和 5 隻寵物成為朋友'],
    ['p20', '毛茸茸樂園', '和 20 隻寵物成為朋友'], ['p40', '全員到齊', '和全部 40 隻寵物成為朋友'], ['d5', '布置達人', '擁有 5 件家具'],
    ['d20', '夢想小屋', '擁有全部 20 件家具'], ['face6', '造型收藏家', '擁有 6 種番茄鐘造型'], ['face13', '時間的形狀', '擁有全部番茄鐘造型'],
    ['sc8', '旅行者', '解鎖全部 8 個專注場景'], ['boss', '月之約定', '完成一次每月挑戰'], ['m3', '季節之友', '完成 3 個月的挑戰'],
    ['m12', '一年四季', '完成 12 個月的挑戰'], ['lv10', '小有所成', '升到 Lv.10'], ['lv30', '時光研究家', '升到 Lv.30'], ['lv50', '時光大師', '升到 Lv.50']];

  var listeners = [];
  function now() { return Date.now(); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { d = d instanceof Date ? d : new Date(d == null ? now() : d); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function monKey(d) { d = d instanceof Date ? d : new Date(d == null ? now() : d); return d.getFullYear() + '-' + p2(d.getMonth() + 1); }
  // 週一開始的那一天當這週的代號
  function weekKey(d) { d = new Date(d instanceof Date ? d.getTime() : d == null ? now() : d); var w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return dayKey(d); }
  function addDays(k, n) { var p = k.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); d.setDate(d.getDate() + n); return dayKey(d); }
  function uid() { return Math.random().toString(36).slice(2, 8) + now().toString(36).slice(-4); }
  function find(L, id) { for (var i = 0; i < L.length; i++) if (L[i][0] === id) return L[i]; return null; }
  function clamp(v, a, b) { v = +v; if (!isFinite(v)) v = a; return Math.max(a, Math.min(b, v)); }

  function blank() {
    var t = now();
    var task = function (n, cat, min, rep) { return { id: uid(), t: n, cat: cat, min: min, rep: rep, pri: 1, sub: [], done: {}, doneAt: 0, at: t, arch: false }; };
    var hab = function (n) { return { id: uid(), n: n, m: {}, rest: {} }; };
    return {
      v: 1, born: t,
      me: { name: '研究員', job: 'scholar', exp: 0, gem: 0, badges: {}, tasks: 0, pet: 'cat-cream', scene: 'rain', owned: Object.assign({}, STARTER),
        garden: { plots: [], col: {} }, decor: { wall: 'garland', d1: 'mug', d2: '' } },
      cfg: { mode: 'classic', free: 30, freeUp: true, sb: 5, lb: 15, every: 4, auto: true, autoFocus: false, goal: 50, cat: 'study',
        guard: 'light', theme: 'forest', face: 'flower', bossMode: 'battle', sfx: true, chime: true, vib: true, notify: false, stamp: 'stamp', comp: '', cmode: 'quiet' },
      t: null,
      tasks: [task('背日文單字', 'lang', 15, 'daily'), task('JLPT 閱讀練習', 'study', 25, 'daily'), task('完成角色立繪草稿', 'art', 25, 'once'),
        task('開發餘溫新功能', 'dev', 25, 'once'), task('寫一篇日記', 'write', 0, 'daily'), task('補充水分', 'life', 0, 'daily'), task('準備休息', 'life', 0, 'daily')],
      habits: [hab('背單字'), hab('閱讀'), hab('整理桌面'), hab('休息放鬆')],
      log: [], days: {}, goals: {}, weeks: {},
      boss: null, bossWon: {},
      mix: { tr: {}, pan: {}, master: 80, presets: [] },
      seen: 0
    };
  }

  function norm(s) {
    var b = blank();
    if (!s || typeof s !== 'object' || s.v !== 1) return b;
    var c0 = s.cfg && typeof s.cfg === 'object' ? s.cfg : {};
    ['me', 'cfg', 'mix'].forEach(function (k) { s[k] = Object.assign({}, b[k], s[k] && typeof s[k] === 'object' ? s[k] : {}); });
    // 舊存檔（像素版）：像素風格 → 雨夜書房主題；像素印章 → 櫻花；像素寵物 → 手繪寵物
    if (!c0.theme && c0.style === 'pixel') s.cfg.theme = 'rainy';
    delete s.cfg.style;
    if (s.cfg.stamp === 'pixel') s.cfg.stamp = 'sakura';
    if (s.cfg.cmode === 'sync') s.cfg.cmode = 'cheer';
    var OLDPET = { cat: 'cat-cream', bunny: 'bunny-white', owl: 'owl-brown', fox: 'fox-red', slime: 'hamster-pudding', dragon: 'hedgehog-chestnut' };
    s.me.badges = s.me.badges || {}; s.me.owned = Object.assign({}, STARTER, s.me.owned || {});
    Object.keys(OLDPET).forEach(function (k) { if (s.me.owned[k] && !find(SCENES, k)) { delete s.me.owned[k]; s.me.owned[OLDPET[k]] = 1; } });
    if (OLDPET[s.me.pet]) s.me.pet = OLDPET[s.me.pet];
    if (!find(PETS, s.me.pet)) s.me.pet = 'cat-cream';
    if (s.me.name === '冒險者') s.me.name = '研究員';
    var g = s.me.garden && typeof s.me.garden === 'object' ? s.me.garden : {};
    s.me.garden = { plots: Array.isArray(g.plots) ? g.plots.filter(function (p) { return p && typeof p === 'object'; }).slice(0, 12) : [], col: g.col && typeof g.col === 'object' ? g.col : {} };
    s.me.decor = Object.assign({ wall: '', d1: '', d2: '' }, s.me.decor && typeof s.me.decor === 'object' ? s.me.decor : {});
    if (!find(FACES, s.cfg.face) || !s.me.owned[s.cfg.face]) s.cfg.face = 'flower';
    ['tasks', 'habits', 'log'].forEach(function (k) { if (!Array.isArray(s[k])) s[k] = []; });
    ['days', 'goals', 'weeks', 'bossWon'].forEach(function (k) { if (!s[k] || typeof s[k] !== 'object') s[k] = {}; });
    if (!Array.isArray(s.mix.presets)) s.mix.presets = [];
    s.mix.tr = s.mix.tr || {}; s.mix.pan = s.mix.pan || {};
    return s;
  }
  function load() { var s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; } return norm(s); }
  function save(s) {
    if (s.log.length > 1500) s.log = s.log.slice(-1500);
    try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
  }

  // ---------- 等級 ----------
  function need(lv) { return Math.round((50 + 37.5 * lv) / 10) * 10; }
  function level(exp) {
    var lv = 1, left = Math.max(0, Math.floor(+exp || 0));
    while (lv < 100 && left >= need(lv)) { left -= need(lv); lv++; }
    return { lv: lv, cur: lv >= 100 ? need(99) : left, need: lv >= 100 ? need(99) : need(lv), tier: TIERS[Math.min(9, Math.floor((lv - 1) / 10))], max: lv >= 100 };
  }
  function title(s) { var j = find(JOBS, s.me.job) || JOBS[0], L = level(s.me.exp); return { lv: L.lv, name: j[1], tier: L.tier, text: 'Lv.' + L.lv + ' ' + j[1] }; }

  // ---------- 計時 ----------
  function phaseMin(s, ph, mode) {
    if (ph === 'short') return s.cfg.sb;
    if (ph === 'long') return s.cfg.lb;
    if (mode === 'free') return s.cfg.free;
    var m = find(MODES, mode || s.cfg.mode); return m ? m[2] : 25;
  }
  function elapsed(t, at) { if (!t) return 0; return (t.acc || 0) + (t.from ? Math.max(0, (at || now()) - t.from) : 0); }
  function remain(t, at) { if (!t) return 0; return t.up ? 0 : Math.max(0, t.dur - elapsed(t, at)); }
  function running(t) { return !!(t && t.from); }
  function fresh(s, ph, mode) {
    mode = mode || s.cfg.mode;
    var up = ph === 'focus' && mode === 'free' && s.cfg.freeUp;
    return { ph: ph, mode: mode, up: up, dur: up ? 0 : phaseMin(s, ph, mode) * MIN, acc: 0, from: 0, s: 0, task: s.t ? s.t.task : '', cat: s.t ? s.t.cat : s.cfg.cat, cyc: s.t ? s.t.cyc || 0 : 0, away: 0, awayMs: 0, last: s.t ? s.t.last : null };
  }

  function jobMatch(s, cat) { var j = find(JOBS, s.me.job); if (!j) return 1; if (j[0] === 'traveler') return 1.1; return j[3].indexOf(cat) >= 0 ? 1.2 : 1; }
  function gain(s, exp, gem, ev, why) {
    exp = Math.round(exp); gem = Math.round(gem);
    var before = level(s.me.exp).lv;
    s.me.exp = Math.max(0, s.me.exp + exp); s.me.gem = Math.max(0, s.me.gem + gem);
    var after = level(s.me.exp).lv;
    if (ev && (exp || gem)) ev.push({ k: 'gain', exp: exp, gem: gem, why: why });
    if (after > before) {
      var seeds = FLOWERS.filter(function (f) { return f[7] > before && f[7] <= after; }).length;
      if (ev) ev.push({ k: 'lv', lv: after, seeds: seeds });
      if (after >= 10) badge(s, 'lv10', ev); if (after >= 30) badge(s, 'lv30', ev); if (after >= 50) badge(s, 'lv50', ev);
      garden(s);
    }
  }
  function badge(s, id, ev) { if (s.me.badges[id]) return; s.me.badges[id] = now(); var b = find(BADGES, id); if (ev && b) ev.push({ k: 'badge', id: id, n: b[1] }); }
  function streak(s, k) { var n = 0; k = k || dayKey(); if (!(s.days[k] && s.days[k].m)) k = addDays(k, -1); while (s.days[k] && s.days[k].m > 0) { n++; k = addDays(k, -1); } return n; }
  function totalMin(s) { var t = 0; for (var k in s.days) t += s.days[k].m || 0; return t; }
  function sessions(s) { var t = 0; for (var k in s.days) t += s.days[k].n || 0; return t; }

  // 記一筆專注；min 用實際跑了幾分鐘（可以有小數，存一位）
  function record(s, t, endAt, ok, ev) {
    var ms = t.up ? elapsed(t, endAt) : Math.min(t.dur, elapsed(t, endAt)), min = Math.round(ms / MIN * 10) / 10;
    if (min < 1) return null;
    var cat = t.cat || s.cfg.cat, task = t.task ? s.tasks.filter(function (x) { return x.id === t.task; })[0] : null;
    if (task) cat = task.cat;
    var k = dayKey(endAt), d = s.days[k] || (s.days[k] = { m: 0, n: 0, c: {} });
    d.m = Math.round((d.m + min) * 10) / 10; d.n++; d.c[cat] = Math.round(((d.c[cat] || 0) + min) * 10) / 10;
    s.log.push({ s: endAt - ms, e: endAt, m: min, mode: t.mode, cat: cat, task: task ? task.t : '', ok: !!ok, away: t.away || 0 });
    var fm = Math.floor(min);
    gain(s, fm * jobMatch(s, cat), Math.floor(fm / 5), ev, '專注 ' + fm + ' 分鐘');
    hitBoss(s, fm, ev, '專注 ' + fm + ' 分鐘');
    grow(s, fm, ev);
    // 徽章
    var h = new Date(endAt).getHours(), n = sessions(s), tm = totalMin(s);
    badge(s, 'first', ev); if (n >= 10) badge(s, 's10', ev); if (n >= 100) badge(s, 's100', ev);
    if (min >= 45) badge(s, 'deep', ev); if (h < 8 && h >= 4) badge(s, 'early', ev); if (h >= 23 || h < 4) badge(s, 'night', ev);
    var sk = streak(s, k); if (sk >= 7) badge(s, 'streak7', ev); if (sk >= 30) badge(s, 'streak30', ev); if (tm >= 600) badge(s, 'h10', ev); if (tm >= 6000) badge(s, 'h100', ev);
    // 每日目標、每週挑戰（一天／一週只給一次）
    if (d.m >= s.cfg.goal && !s.goals[k]) { s.goals[k] = 1; gain(s, 30, 10, ev, '達成今天的專注目標'); if (ev) ev.push({ k: 'goal' }); if (Object.keys(s.goals).length >= 10) badge(s, 'goal10', ev); }
    var wk = weekKey(endAt), days = 0;
    for (var i = 0; i < 7; i++) { var dd = s.days[addDays(wk, i)]; if (dd && dd.m > 0) days++; }
    if (days >= 5 && !s.weeks[wk]) { s.weeks[wk] = 1; gain(s, 100, 30, ev, '每週挑戰：這週專注滿 5 天'); }
    return min;
  }

  // 把已經到點的段落結算掉（可能一次結算好幾段：例如開著頁面，休息自動接專注）
  function settle(s, at, ev) {
    at = at || now(); var guard = 0;
    while (s.t && !s.t.up && s.t.from && elapsed(s.t, at) >= s.t.dur && guard++ < 6) {
      var t = s.t, endAt = t.from + (t.dur - (t.acc || 0)), min = Math.round(t.dur / MIN);
      var watching = at - endAt < 90000, next, info = { ph: t.ph, at: endAt, min: min, exp0: s.me.exp, gem0: s.me.gem };
      if (t.ph === 'focus') {
        record(s, t, endAt, true, ev);
        var cyc = (t.cyc || 0) + 1;
        next = cyc % Math.max(1, s.cfg.every) === 0 ? 'long' : 'short';
        s.t = fresh(s, next, t.mode); s.t.cyc = cyc;
        if (s.cfg.auto && watching) { s.t.from = endAt; s.t.s = endAt; }
      } else {
        s.t = fresh(s, 'focus', t.mode); s.t.cyc = t.ph === 'long' ? 0 : t.cyc || 0;
        if (s.cfg.auto && s.cfg.autoFocus && watching) { s.t.from = endAt; s.t.s = endAt; }
      }
      info.exp = s.me.exp - info.exp0; info.gem = s.me.gem - info.gem0;
      s.t.last = info;
      if (ev) ev.push({ k: 'done', ph: t.ph, min: min, next: s.t.ph, auto: !!s.t.from, late: !watching });
    }
    // 換月了：上個月的挑戰收起來（沒打完也不會怎樣）
    if (s.boss && s.boss.m !== monKey(at) && !s.boss.won) { s.boss.ended = true; }
    return s;
  }

  // ---------- 任務 ----------
  function occKey(task, at) { return task.rep === 'weekly' ? weekKey(at) : dayKey(at); }
  function taskDone(task, at) { return task.rep === 'once' ? !!task.doneAt : !!(task.done && task.done[occKey(task, at)]); }
  function todayTasks(s, at) {
    var k = dayKey(at);
    return s.tasks.filter(function (x) { return !x.arch && (x.rep !== 'once' || !x.doneAt || dayKey(x.doneAt) === k); });
  }
  function toggleTask(s, id, ev) {
    var x = s.tasks.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var on = !taskDone(x, now());
    if (x.rep === 'once') x.doneAt = on ? now() : 0; else { x.done = x.done || {}; var k = occKey(x, now()); if (on) x.done[k] = 1; else delete x.done[k]; trimDone(x); }
    s.me.tasks = Math.max(0, (s.me.tasks || 0) + (on ? 1 : -1));
    gain(s, on ? 10 : -10, on ? 2 : -2, ev, on ? '完成任務「' + x.t + '」' : '');
    if (on) { hitBoss(s, 10, ev, '完成任務'); if (s.me.tasks >= 50) badge(s, 'task50', ev); if (ev) ev.push({ k: 'task', t: x.t }); }
    else if (s.boss && !s.boss.won && !s.boss.ended) s.boss.hp = Math.min(s.boss.max, s.boss.hp + 10);
  }
  function trimDone(x) { var ks = Object.keys(x.done).sort(); while (ks.length > 120) delete x.done[ks.shift()]; }

  // ---------- 每月挑戰 ----------
  function bossOf(at) { return BOSSES[new Date(at || now()).getMonth()]; }
  function startBoss(s, len) {
    len = [7, 14, 21, 30].indexOf(+len) >= 0 ? +len : 14;
    var b = bossOf(), max = len * 50;
    s.boss = { m: monKey(), len: len, max: max, hp: max, start: dayKey(), n: b[0], won: false, ended: false, hits: 0 };
  }
  function hitBoss(s, dmg, ev, why) {
    var b = s.boss; if (!b || b.won || b.ended || !dmg) return;
    if (b.m !== monKey()) { b.ended = true; return; }
    b.hp = Math.max(0, b.hp - dmg); b.hits++;
    if (ev) ev.push({ k: 'hit', dmg: dmg, why: why });
    if (b.hp <= 0) {
      b.won = true; s.bossWon[b.m] = b.n; gain(s, 500, 100, ev, '完成「' + b.n + '」的挑戰'); badge(s, 'boss', ev);
      var nw = Object.keys(s.bossWon).length; if (nw >= 3) badge(s, 'm3', ev); if (nw >= 12) badge(s, 'm12', ev);
      if (ev) ev.push({ k: 'boss', n: b.n });
    }
  }
  function bossDay(s, at) { var b = s.boss; if (!b) return 0; var p = b.start.split('-'), d0 = new Date(+p[0], +p[1] - 1, +p[2]).getTime(); return Math.floor(((at || now()) - d0) / 86400000) + 1; }

  // ---------- 時光花園 ----------
  // 地塊：Lv.1 有 3 塊，每 5 級多 1 塊，最多 12 塊。種下去之後，每一次專注的分鐘都會讓所有的花一起長（像澆水）
  function plotsFor(lv) { return Math.min(12, 3 + Math.floor(lv / 5)); }
  function garden(s) { var g = s.me.garden, n = plotsFor(level(s.me.exp).lv); while (g.plots.length < n) g.plots.push({ f: '', at: 0, m: 0 }); return g; }
  // 0 種子、1 發芽、2 長葉、3 花苞、4 開花
  function stage(p) { if (!p || !p.f) return -1; var F = find(FLOWERS, p.f); if (!F) return -1; var r = p.m / F[5]; return r >= 1 ? 4 : r >= 0.66 ? 3 : r >= 0.33 ? 2 : r > 0 ? 1 : 0; }
  function grow(s, min, ev) {
    garden(s).plots.forEach(function (p) {
      var F = p.f && find(FLOWERS, p.f); if (!F || p.m >= F[5]) return;
      p.m = Math.round((p.m + min) * 10) / 10;
      if (p.m >= F[5] && ev) ev.push({ k: 'bloom', f: F[0], n: F[1] });
    });
  }
  function owns(s, id) { return !!s.me.owned[id]; }
  function colCheck(s, ev) {
    var o = s.me.owned, cnt = function (L) { return L.filter(function (x) { return o[x[0]]; }).length; }, nf = Object.keys(s.me.garden.col).length;
    if (nf >= 1) badge(s, 'f1', ev); if (nf >= 10) badge(s, 'f10', ev); if (nf >= 40) badge(s, 'f40', ev); if (nf >= 80) badge(s, 'f80', ev);
    var np = cnt(PETS); if (np >= 5) badge(s, 'p5', ev); if (np >= 20) badge(s, 'p20', ev); if (np >= 40) badge(s, 'p40', ev);
    var nd = cnt(DECOR); if (nd >= 5) badge(s, 'd5', ev); if (nd >= 20) badge(s, 'd20', ev);
    var nc = cnt(FACES); if (nc >= 6) badge(s, 'face6', ev); if (nc >= FACES.length) badge(s, 'face13', ev);
    if (cnt(SCENES) >= SCENES.length) badge(s, 'sc8', ev);
  }
  function err(ev, m) { if (ev) ev.push({ k: 'err', m: m }); }
  function plant(s, i, fid, ev) {
    var g = garden(s), p = g.plots[i], F = find(FLOWERS, fid), lv = level(s.me.exp).lv;
    if (!p) return err(ev, '這塊地還沒開墾');
    if (p.f) return err(ev, '這塊地已經種了花');
    if (!F) return;
    if (lv < F[7]) return err(ev, '要 Lv.' + F[7] + ' 才能種「' + F[1] + '」');
    if (s.me.gem < F[6]) return err(ev, '時光露珠還差 ' + (F[6] - s.me.gem) + ' 滴');
    s.me.gem -= F[6]; g.plots[i] = { f: F[0], at: now(), m: 0 };
    if (ev) ev.push({ k: 'plant', f: F[0], n: F[1] });
  }
  function harvest(s, i, ev) {
    var g = garden(s), p = g.plots[i]; if (stage(p) !== 4) return;
    var F = find(FLOWERS, p.f), first = !g.col[F[0]];
    g.col[F[0]] = (g.col[F[0]] || 0) + 1; g.plots[i] = { f: '', at: 0, m: 0 };
    if (ev) ev.push({ k: 'harvest', f: F[0], n: F[1], first: first });
    colCheck(s, ev);
  }
  var SHOP = { pet: PETS, decor: DECOR, face: FACES, scene: SCENES };
  function buy(s, kind, id, ev) {
    var L = SHOP[kind], x = L && find(L, id), lv = level(s.me.exp).lv; if (!x) return;
    if (!owns(s, id)) {
      if (lv < x[3]) return err(ev, '要 Lv.' + x[3] + ' 才能解鎖');
      if (s.me.gem < x[2]) return err(ev, '時光露珠還差 ' + (x[2] - s.me.gem) + ' 滴，再專注一下吧');
      s.me.gem -= x[2]; s.me.owned[id] = 1;
      if (ev) ev.push({ k: 'unlock', kind: kind, id: id, n: x[1] });
      colCheck(s, ev);
    }
    if (kind === 'pet') s.me.pet = id; else if (kind === 'scene') s.me.scene = id; else if (kind === 'face') s.cfg.face = id;
    else if (kind === 'decor') { var D = s.me.decor; if (x[4] === 'wall') D.wall = D.wall === id ? '' : id; else if (D.d1 === id) D.d1 = ''; else if (D.d2 === id) D.d2 = ''; else if (!D.d1) D.d1 = id; else if (!D.d2) D.d2 = id; else { D.d1 = D.d2; D.d2 = id; } }
  }

  // ---------- 動作（頁面和組件都走這裡） ----------
  function act(name, arg) {
    var s = load(), ev = [], at = now();
    settle(s, at, ev);
    var t = s.t;
    switch (name) {
      case 'start': {   // arg: {mode, task, cat, ph}
        arg = arg || {};
        if (running(t)) break;
        if (t && (t.acc || 0) > 0 && !arg.mode) { t.from = at; break; }   // 暫停中：繼續
        var mode = arg.mode || (t && t.ph === 'focus' ? t.mode : null) || s.cfg.mode;
        if (arg.mode) s.cfg.mode = arg.mode;
        var ph = arg.ph || (t && !arg.mode ? t.ph : 'focus');
        s.t = fresh(s, ph, mode); if (t) { s.t.cyc = t.cyc || 0; s.t.last = t.last; }
        if (arg.task !== undefined) s.t.task = arg.task; if (arg.cat) s.t.cat = arg.cat;
        s.t.from = at; s.t.s = at;
        break;
      }
      case 'pause': if (running(t)) { t.acc = elapsed(t, at); t.from = 0; } break;
      case 'resume': if (t && !running(t)) t.from = at; break;
      case 'toggle': return act(running(t) ? 'pause' : 'start', arg);
      case 'skip': {    // 跳過這一段：專注跑過的時間照樣記（滿 1 分鐘），直接進下一段
        if (!t) break;
        if (t.ph === 'focus') {
          record(s, t, at, t.up, ev);
          var cyc = (t.cyc || 0) + 1, nx = cyc % Math.max(1, s.cfg.every) === 0 ? 'long' : 'short';
          s.t = fresh(s, nx, t.mode); s.t.cyc = cyc;
        } else { s.t = fresh(s, 'focus', t.mode); s.t.cyc = t.ph === 'long' ? 0 : t.cyc || 0; }
        s.t.last = t.last;
        if (s.cfg.auto && (s.t.ph !== 'focus' || s.cfg.autoFocus)) { s.t.from = at; s.t.s = at; }
        break;
      }
      case 'stop': {    // 結束：專注跑過的時間照樣記，回到待機
        if (!t) break;
        if (t.ph === 'focus') { var m = record(s, t, at, t.up, ev); if (m) ev.push({ k: 'done', ph: 'focus', min: Math.floor(m), next: 'focus', stop: true }); }
        s.t = fresh(s, 'focus', t.mode); s.t.cyc = t.ph === 'focus' ? t.cyc || 0 : t.cyc || 0; s.t.last = t.last;
        break;
      }
      case 'mode': if (!running(t) && find(MODES, arg)) { s.cfg.mode = arg; if (!t || t.ph === 'focus') { s.t = fresh(s, 'focus', arg); if (t) s.t.cyc = t.cyc || 0; } } break;
      case 'bind': if (s.t) { s.t.task = arg || ''; } else { s.t = fresh(s, 'focus'); s.t.task = arg || ''; } break;
      case 'cat': s.cfg.cat = arg; if (s.t) s.t.cat = arg; break;
      case 'away': if (running(t) && t.ph === 'focus') { t.away = (t.away || 0) + 1; t.awayMs = (t.awayMs || 0) + (+arg || 0); } break;
      case 'task': toggleTask(s, arg, ev); break;
      case 'boss': startBoss(s, arg); break;
      case 'plant': plant(s, arg && arg.i, arg && arg.f, ev); break;   // arg: {i: 第幾塊地, f: 花}
      case 'harvest': harvest(s, +arg, ev); break;
      case 'buy': buy(s, arg && arg.k, arg && arg.id, ev); break;     // arg: {k: pet／decor／face／scene, id}
      case 'seen': if (s.t && s.t.last) s.t.last.seen = 1; break;
      default: break;
    }
    save(s); emit(s, ev);
    return { s: s, ev: ev };
  }
  // 自由改資料（設定、任務清單、習慣、混音……）：fn(s, ev)
  function update(fn) { var s = load(), ev = []; settle(s, now(), ev); fn(s, ev); save(s); emit(s, ev); return { s: s, ev: ev }; }
  function get() { var s = load(), ev = []; settle(s, now(), ev); if (ev.length) { save(s); emit(s, ev); } return s; }
  function emit(s, ev) { listeners.slice().forEach(function (f) { try { f(s, ev || []); } catch (e) { console.warn('[timelab]', e); } }); }
  function on(fn) {
    listeners.push(fn);
    return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }
  // 別的畫面（桌面組件／App）改了：重新讀
  window.addEventListener('storage', function (e) { if (e.key === null || /(^|:)warmth\.timelab\.v1$/.test(String(e.key))) emit(load(), []); });

  window.YWTimeLab = {
    KEY: KEY, MODES: MODES, CATS: CATS, JOBS: JOBS, TIERS: TIERS, BOSSES: BOSSES, SCENES: SCENES, PETS: PETS, SPECIES: SPECIES, BADGES: BADGES,
    FLOWERS: FLOWERS, FTYPES: FLW, RARITY: RARITY, DECOR: DECOR, FACES: FACES, plotsFor: plotsFor, garden: garden, stage: stage, owns: owns,
    load: load, save: save, get: get, act: act, update: update, on: on, norm: norm, blank: blank,
    elapsed: elapsed, remain: remain, running: running, phaseMin: phaseMin, level: level, need: need, title: title,
    dayKey: dayKey, weekKey: weekKey, monKey: monKey, addDays: addDays, uid: uid, find: find, clamp: clamp,
    taskDone: taskDone, todayTasks: todayTasks, streak: streak, totalMin: totalMin, sessions: sessions, bossOf: bossOf, bossDay: bossDay,
    installed: function () { try { var a = JSON.parse(localStorage.getItem('warmth.market.builtin') || '[]'); return Array.isArray(a) && a.indexOf('timelab') >= 0; } catch (e) { return false; } }
  };
})();
