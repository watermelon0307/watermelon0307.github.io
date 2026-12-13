// 新霓市・商城與隨身裝備（NeonMall）
// 掛點：mall.open 線上商城（NEON SHOP）· mall.sell 二手出售與回收 · gift.wrap 禮物包裝 · fit.room 試衣間 · gear.open 隨身裝備
// 給別的系統用：NeonMall.gear() 身上的裝備（場景會畫出來）· NeonMall.deliver({ items, day, memo, src, key, to }) 統一的包裹配送（隔天到）
//               NeonMall.has(tag) 身上有沒有帶某樣東西 · NeonMall.giftInfo(id) 包裝好的禮物的資料（送禮加成）
// 規則：
//   - 改數值只走 NeonWorld.apply／pay／earn，一次結算一次呼叫；自己的進度放 W.store('mall')、W.store('mall.gear')。
//   - 網購今天下單、明天早上到（只在遊戲的 day 事件處理；背包放不下就留在取貨櫃待領）。
//   - 二手：賣給店家當場拿錢（價錢低）、上架寄賣等一到三天（結果用種子決定，重新整理不會重骰）。
//     賣價一定低於城裡買得到的最低價，買來轉賣不會賺。
//   - 隨身裝備：穿戴的一個欄位一樣；放包裡的看容量（口袋 4 樣＋包包）。效果用 W.mods（技能經驗、店裡的價格、薪水、粉絲）
//     或每天第一次抵達的小加成，或可以主動使用的動作；用久了會磨損，可以修理、換新、回收。
//   - 純規則都在 NeonMall.R（Node 測試直接呼叫）；檔案最上層不碰 document。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld;
  if (!W || (G.NeonMall && G.NeonMall.v)) return;
  var SOON = W.SOON || '開發中';
  var APP = 'shop';                 // 手機 App 的 id（NEON SHOP）
  var SHOP = 'carry.shop';          // 隨身小舖（w/carry.js）
  var ONLINE_VENUE = 'mall.online';

  // ================= 數字 =================
  var ONLINE = 1.25;                // 線上價＝基準價 × 1.25（比霓虹中心便宜、比舊巷貴一點）
  var SHIP = 40, FREE = 1000;       // 運費；商品小計滿 1,000 免運
  var CP_RATE = 0.1, CP_MAX = 300;  // 九折券：商品小計打九折，最多折 300
  var CP_EVERY = 1000, CP_HOLD = 5; // 線上每累積消費 1,000 送一張，最多留 5 張
  var LINE_MAX = 12, QTY_MAX = 30;  // 一張訂單最多 12 種、每種 30 個（剛好一次結算放得進背包）
  var PAID_MAX = 150;              // 記住每樣東西買過的最低單價（最多 150 樣）：二手價不會高過它的六成
  var PAR_MAX = 40, ORD_MAX = 20, LST_MAX = 5, LST_QTY = 5, HIST_MAX = 20, KEY_MAX = 120, WR_MAX = 30, GV_MAX = 40, LOOK_MAX = 8;
  var INSTANT = 0.16;               // 賣給店家：基準價的 16%
  var TIERS = { fast: { n: '快賣價', r: 0.2, c: [0.85, 1, 1], d: '大多隔天就賣掉' }, fair: { n: '一般價', r: 0.26, c: [0.5, 0.75, 0.9], d: '通常一到兩天' }, high: { n: '開高一點', r: 0.32, c: [0.25, 0.4, 0.55], d: '可能要等三天，也可能賣不掉' } };
  var LIST_DAYS = 3, FEE = 0.05;    // 寄賣最多三天；成交手續費 5%
  var SELL_DAY = 12, REC_DAY = 20;  // 店家每天最多收 12 件；回收每天 20 件
  var RECYCLE = 0.05;               // 回收金：基準價的 5%
  var POCKET = 4;                   // 沒有包包也能帶 4 樣
  var XP_CAP = 1.25, PRICE_CAP = 0.95, WAGE_CAP = 1.03, FANS_CAP = 1.1;   // 裝備效果加起來的上限
  var ARR_EN = 4, ARR_MOOD = 5;     // 出門小加成每天最多 精力 +4、心情 +5
  var REPAIR = 0.3;                 // 修到全新最多收基準價的 30%
  var WRAP_MIN = 10, FIT_MIN = 10, SELL_MIN = 5, REPAIR_MIN = 15, GIFT_GAP = 3;
  var SIZE_SOFT = 30000, SIZE_HARD = 36000;   // 存檔大小的護欄（引擎上限 58,000；目標 40,000 以下）
  var DIST = ['core', 'alley', 'port', 'academy', 'green', 'sea'];

  var SLOTS = [['head', '頭上', '👒'], ['hair', '髮飾', '🎀'], ['face', '臉上', '👓'], ['ears', '耳機', '🎧'], ['top', '上身', '👚'], ['bottom', '下身', '👖'], ['outer', '外套', '🧥'], ['shoes', '腳上', '👟'], ['jewel', '首飾', '💍'], ['watch', '手錶', '⌚'], ['bag', '包包', '🎒'], ['hand', '手上', '☂️'], ['inst', '背上', '🎸']];
  var SLOTN = { carry: '隨身' }, SLOTI = { carry: '👜' };
  SLOTS.forEach(function (s) { SLOTN[s[0]] = s[1]; SLOTI[s[0]] = s[2]; });
  var SKN = { cook: '料理', paint: '繪畫', music: '音樂', dance: '舞蹈', act: '演技', code: '程式', biz: '商業', photo: '攝影', lang: '語言', garden: '園藝', design: '設計', craft: '手作' };
  var WHEN = { any: '出門到別的地方', rain: '在雨天出門', cold: '在冬天出門', sun: '在晴朗的白天出門', far: '到別的區', home: '回到家', port: '到星港' };
  // 別的資料包賣的東西：照分類也能裝備（效果比隨身小舖的基本一點）
  var CATDEF = [
    [/包袋|背包|包包/, { slot: 'bag', cap: 3, dur: 180, draw: 'bag' }],
    [/帽/, { slot: 'head', arr: { when: 'sun', mood: 1, t: '帽子遮住了太陽' }, dur: 150, draw: 'hat' }],
    [/髮飾|髮夾|髮帶/, { slot: 'hair', fans: 1.01, dur: 200 }],
    [/眼鏡/, { slot: 'face', xp: { code: 1.02 }, dur: 240, draw: 'glass' }],
    [/鞋/, { slot: 'shoes', arr: { when: 'any', en: 1, t: '鞋子很合腳' }, dur: 120 }],
    [/手錶|鐘錶/, { slot: 'watch', wage: 1.01, dur: 365 }],
    [/首飾|飾品|珠寶/, { slot: 'jewel', fans: 1.01, dur: 300 }],
    [/雨具/, { slot: 'hand', arr: { when: 'rain', mood: 2, t: '沒有淋到雨' }, dur: 90, draw: 'umb', tag: 'rain' }],
    [/外套/, { slot: 'outer', arr: { when: 'cold', mood: 1, t: '外套很保暖' }, dur: 180 }],
    [/服飾|服裝|上衣|洋裝/, { slot: 'top', arr: { when: 'any', mood: 1, t: '穿著喜歡的衣服出門' }, dur: 150 }],
    [/樂器/, { slot: 'inst', xp: { music: 1.05 }, dur: 365, draw: 'inst', tag: 'instrument' }],
    [/耳機/, { slot: 'ears', xp: { music: 1.04 }, dur: 240, tag: 'headphones' }],
    [/相機/, { slot: 'carry', xp: { photo: 1.08 }, dur: 300, tag: 'camera' }]
  ];
  // 禮物包裝：[鍵, 名稱, 價錢, 底色, 花色, 花樣]
  var PAPERS = [['kraft', '牛皮紙', 12, '#C9A77A', '#A88455', 'plain'], ['star', '星空藍', 20, '#2C3E73', '#FFE38A', 'star'], ['sakura', '櫻花粉', 20, '#F7C6D4', '#FFFFFF', 'dot'], ['mint', '薄荷格紋', 18, '#BFE6D6', '#7FC4AC', 'check'], ['washi', '素白和紙', 24, '#F4F1EA', '#D9D2C2', 'line'], ['neon', '霓虹漸層', 28, '#FF4FD8', '#41E8FF', 'grad']];
  var RIBBONS = [['cream', '奶油白', 8, '#FFF6E0'], ['red', '緋紅', 8, '#D9434E'], ['gold', '金色', 12, '#E8C15A'], ['mint', '薄荷綠', 8, '#6FCFB0'], ['violet', '霧紫', 10, '#A58BE0']];
  var CARDS = [['', '不放卡片', 0], ['plain', '素面小卡', 10], ['star', '星星小卡', 10], ['leaf', '葉子小卡', 10]];
  var MSGS = ['生日快樂！新的一歲也要好好吃飯、好好睡覺。', '謝謝你上次幫忙，這個小東西送你。', '辛苦了，這陣子記得休息一下。', '恭喜你！這是一點小小的心意。', '搬新家快樂，祝你住得舒服。', '考試加油，我在旁邊幫你打氣。', '逛街看到這個，覺得很適合你。', '節日快樂！希望你今天過得開心。'];
  var GROUPS = [['carry', '隨身用品'], ['daily', '日用與禮物'], ['food', '食材與沖泡'], ['city', '各區商品'], ['furn', '家具']];
  var ART = { '日常用品': '📱', '服飾': '👚', '鞋履': '👟', '頭部配件': '👒', '首飾': '💍', '包袋': '🎒', '雨具': '☂️', '數位設備': '📷', '學習用品': '📓', '收藏品': '🧸', '飲食用品': '🥤', '旅行用品': '🧳', '創作用品': '✏️', '活動用品': '🌟', '禮物': '🎁', '日用品': '🧴', '食材': '🥬', '飲料': '🥤', '零食': '🍪', '麵包': '🍞', '醬料': '🍯', '配料': '🍓', '茶飲材料': '🍵' };
  // 本體的外觀色票（跟場景畫的角色同一組）
  var AV_SKIN = ['#FCE6D6', '#F6D4BC', '#EBC2A0', '#D8A680', '#B8825C', '#8E5C3E'];
  var AV_HAIR = ['#2a2430', '#5a3a2a', '#c0935f', '#e6e0ee', '#7A4FD8', '#E8509E', '#2EB8D8', '#C8463E'];
  var AV_TOP = [['#2a3350', '#41E8FF'], ['#4a4a6a', '#FF9CCB'], ['#2a3142', '#E8ECF4'], ['#2c4272', '#FFD86B'], ['#EDE8E0', '#FF5F6D'], ['#C9A88A', '#FFF4E4'], ['#E6ECF4', '#5E9C8C']];
  var AV_BOT = ['#3a4060', '#5a6788', '#2a3142', '#3a4a78', '#4a5670', '#7a6a5c', '#5a6a7c'];
  var AV_LONG = { 1: 'long', 19: 'long', 20: 'pony', 2: 'mid', 4: 'mid', 13: 'mid', 14: 'mid', 18: 'mid', 5: 'mid', 3: 'pony', 16: 'bun', 10: 'buzz' };

  // ================= 小工具 =================
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.round(v) === v; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clamp(v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; }
  function bad(err) { return { ok: false, err: err || '沒有成功' }; }
  function good(o) { o = o || {}; o.ok = true; o.err = ''; return o; }
  function N() { return G.NeonUI || null; }
  function CATA() { return G.NeonCatalog || null; }
  function item(id) { var c = CATA(); return c ? c.get(id) : null; }
  function nameOf(id) { var it = item(id); return it ? it.n : String(id); }
  function nc(n) { return W.nc(n); }
  function snapNow() { var s = W.snap(); return s && s.scr === 'city' ? s : null; }
  function lib() { return G.NeonLib || null; }
  function emit(evt, data) { try { W.emit(evt, data); } catch (e) {} }
  function toast(t) { if (W.H && t) try { W.H.toast(t); } catch (e) {} }
  function logLine(t, k) { if (W.H && t) try { W.H.log(t, k || 'act'); } catch (e) {} }
  function notify(text) { var P = G.NeonPhone; if (P && typeof P.notify === 'function') try { P.notify({ app: APP, text: String(text) }); } catch (e) {} }
  function statInc(k, n) { var L = lib(); if (L && L.stat) try { L.stat.inc(k, n || 1); } catch (e) {} }
  function lifeMemo(text, key) { var L = lib(); if (L && L.life) try { L.life.add('城市', text, key); } catch (e) {} }
  function dateText(day) { var c = W.cal(day); return c.m + '月' + c.d + '日 ' + c.wdName; }
  function venueId(ctx) { var v = ctx && ctx.venue; return v ? String(isObj(v) ? (v.id || '') : v) : ''; }
  function done(ctx, changed) { if (ctx && typeof ctx.done === 'function') try { ctx.done(!!changed); } catch (e) {} }
  function pctText(m) { var p = Math.round((m - 1) * 100); return (p >= 0 ? '+' : '−') + Math.abs(p) + '%'; }
  function offText(m) { return Math.round(m * 100) + ' 折'; }
  // 結算一律先問本體行不行（W.can），不行就不送出去；回傳 { ok, err }
  function canDo(sign, amount, fx) { var f = cp(isObj(fx) ? fx : {}); if (sign && amount) f.coin = (isInt(f.coin) ? f.coin : 0) + sign * amount; return W.can(f); }
  function doApply(fx, memo, src) { var c = W.can(fx); return c.ok ? W.apply(fx, memo, src) : c; }
  function doPay(amount, memo, fx, src) { var c = canDo(-1, amount, fx); return c.ok ? W.pay(amount, memo, fx, src) : c; }
  function doEarn(amount, memo, fx, src) { var c = canDo(1, amount, fx); return c.ok ? W.earn(amount, memo, fx, src) : c; }
  function fxText(fx) {
    var a = [];
    if (!isObj(fx)) return '';
    if (fx.en) a.push('精力 ' + (fx.en > 0 ? '+' : '−') + Math.abs(fx.en));
    if (fx.food) a.push('飽食 ' + (fx.food > 0 ? '+' : '−') + Math.abs(fx.food));
    if (fx.mood) a.push('心情 ' + (fx.mood > 0 ? '+' : '−') + Math.abs(fx.mood));
    if (isObj(fx.skill)) Object.keys(fx.skill).forEach(function (k) { a.push((SKN[k] || k) + '經驗 +' + fx.skill[k]); });
    return a.join('、');
  }

  // ================= 純規則 =================
  var R = {};
  R.ONLINE = ONLINE; R.SHIP = SHIP; R.FREE = FREE; R.POCKET = POCKET; R.TIERS = TIERS; R.LIST_DAYS = LIST_DAYS;
  R.LIM = { size: SIZE_HARD, line: LINE_MAX, qty: QTY_MAX, par: PAR_MAX, ord: ORD_MAX, lst: LST_MAX, lstQty: LST_QTY, hist: HIST_MAX, key: KEY_MAX, wr: WR_MAX, gv: GV_MAX, look: LOOK_MAX, sellDay: SELL_DAY, recDay: REC_DAY, cpHold: CP_HOLD };

  // —— 線上商城 ——
  R.onlinePrice = function (p, mod) { return Math.max(1, Math.round((Number(p) || 0) * ONLINE * (typeof mod === 'number' && mod > 0 ? mod : 1))); };
  var BASE = /^(bread|spread|top|food|tea|milk|add|cvs|daily|gift)\./;
  var MEAL = /便當|熟食|料理|餐(?!具)|小吃|飲品|甜點|冰品/;
  var FOODCAT = /食材|麵包|醬料|配料|茶飲|飲料|零食|便當|熟食|料理|餐(?!具)|小吃|飲品|甜點|冰品|調味|食品/;
  // 線上賣不賣：回傳 ''（可以）或原因。set＝城裡貨架上有的東西
  R.onlineWhy = function (id, it, def, set) {
    id = String(id || '');
    if (!it) return '目錄裡沒有這樣東西';
    if (!(it.p > 0)) return '這樣東西不是商品';
    if (id.indexOf('wrap.') === 0) return '包裝好的禮物不上架';
    if (def && def.basic) return '市民基本配備不用買';
    if (!(BASE.test(id) || id.indexOf('carry.') === 0 || (set && set[id]))) return '城裡的店沒有賣這樣東西';
    if (MEAL.test(it.cat || '') || (!BASE.test(id) && it.use && it.use.food >= 20)) return '現做的餐點不寄送';
    if (it.keep > 0 && it.keep <= 2) return '放不到兩天的東西不寄送';
    return '';
  };
  R.group = function (id, it, def) {
    if (String(id).indexOf('carry.') === 0 || def) return 'carry';
    var c = (it && it.cat) || '';
    if (/日用|禮物|文具|清潔|生活/.test(c)) return 'daily';
    if (FOODCAT.test(c) || (it && it.use)) return 'food';
    return 'city';
  };
  // 購物車的數量：只留整數、1–30
  R.cleanCart = function (cart) {
    var o = {}, n = 0;
    Object.keys(isObj(cart) ? cart : {}).forEach(function (id) { var v = cart[id]; if (isInt(v) && v > 0 && n < LINE_MAX) { o[id] = Math.min(QTY_MAX, v); n++; } });
    return o;
  };
  R.count = function (cart) { var n = 0; Object.keys(isObj(cart) ? cart : {}).forEach(function (k) { n += cart[k] > 0 ? cart[k] : 0; }); return n; };
  // 報價：lines＝[{ id, n, price }]；o.coupon＝用不用九折券
  R.quote = function (lines, o) {
    var sub = 0, n = 0;
    (lines || []).forEach(function (l) { if (l && isInt(l.n) && l.n > 0 && isInt(l.price) && l.price > 0) { sub += l.n * l.price; n += l.n; } });
    var off = o && o.coupon && sub > 0 ? Math.min(CP_MAX, Math.floor(sub * CP_RATE)) : 0;
    var ship = sub > 0 && sub < FREE ? SHIP : 0;
    return { sub: sub, off: off, ship: ship, total: sub - off + ship, n: n };
  };
  // 累積消費從 a 變成 b，拿到幾張九折券（手上最多 CP_HOLD 張）
  R.couponsEarned = function (a, b, hold) { var e = Math.max(0, Math.floor(b / CP_EVERY) - Math.floor(a / CP_EVERY)); return Math.max(0, Math.min(e, CP_HOLD - (hold || 0))); };

  // —— 包裹 ——
  R.cleanItems = function (items) {
    var m = {}, out = [];
    (Array.isArray(items) ? items : []).forEach(function (e) {
      if (!Array.isArray(e)) return;
      var id = String(e[0] || ''), n = e[1];
      if (!/^[a-z0-9][a-z0-9_.:-]{0,47}$/i.test(id) || !isInt(n) || n <= 0) return;
      m[id] = Math.min(999, (m[id] || 0) + n);
    });
    Object.keys(m).forEach(function (id) { out.push([id, m[id]]); });
    return out;
  };
  // 一包最多 12 種、每種 30 個（一次結算放得進背包）；超過就拆成好幾包
  R.splitParcels = function (items) {
    var flat = [], packs = [];
    R.cleanItems(items).forEach(function (e) { var n = e[1]; while (n > 0) { flat.push([e[0], Math.min(QTY_MAX, n)]); n -= QTY_MAX; } });
    flat.forEach(function (e) {
      var i, p = null;
      for (i = 0; i < packs.length && !p; i++) if (packs[i].length < LINE_MAX && !packs[i].some(function (x) { return x[0] === e[0]; })) p = packs[i];
      if (!p) { p = []; packs.push(p); }
      p.push(e);
    });
    return packs;
  };

  // —— 二手與回收 ——
  // 賣不賣得掉：回傳 ''（可以）或原因
  R.sellWhy = function (id, it, def, set) {
    id = String(id || '');
    if (!it) return '目錄裡沒有這樣東西';
    if (id.indexOf('wrap.') === 0) return '包裝好的禮物不收，要先拆開';
    if (def && def.basic) return '市民基本配備不能賣';
    if (it.use || FOODCAT.test(it.cat || '')) return '吃的、喝的不收';
    if (it.keep > 0) return '放久會壞的東西不收';
    if (!(BASE.test(id) || id.indexOf('carry.') === 0 || (set && set[id]))) return '只收店裡買得到的東西';
    if (!(it.p >= 20)) return '太便宜了，店家不收';
    return '';
  };
  function sellUnit(p, rate, mod, cond, minBuy) {
    var m = clamp(typeof mod === 'number' && mod > 0 ? mod : 1, 0.5, 1.2), c = cond == null ? 1 : clamp(cond, 0, 1);
    var u = Math.floor((Number(p) || 0) * rate * m * (0.5 + 0.5 * c));
    if (minBuy > 0) u = Math.min(u, Math.floor(minBuy * 0.6));   // 一定比城裡現在買得到的最低價便宜
    return Math.max(0, u);
  }
  // 買過的最低單價表太長時：先丟「買得最貴」（單價／基準價最高）的，最划算的那幾筆一定留著
  R.trimPaid = function (paid, pOf, max) {
    var ks = Object.keys(paid || {});
    if (ks.length <= max) return 0;
    function ratio(id) { var p = pOf(id); return p > 0 ? paid[id] / p : Infinity; }
    ks.sort(function (a, b) { return ratio(b) - ratio(a); });
    ks.slice(0, ks.length - max).forEach(function (id) { delete paid[id]; });
    return ks.length - max;
  };
  R.instantUnit = function (p, mod, cond, minBuy) { return sellUnit(p, INSTANT, mod, cond, minBuy); };
  R.listUnit = function (p, tier, mod, cond, minBuy) { var t = TIERS[tier] || TIERS.fair; return sellUnit(p, t.r, mod, cond, minBuy); };
  R.fee = function (amount) { return amount > 0 ? Math.max(1, Math.round(amount * FEE)) : 0; };
  R.listChance = function (tier, idx) { var t = TIERS[tier] || TIERS.fair; return idx >= 1 && idx <= LIST_DAYS ? t.c[idx - 1] : 0; };
  // 上架第 idx 天賣掉了沒（rnd＝0–1 的亂數函式；同一個種子結果固定）
  R.listSold = function (tier, idx, rnd) { return rnd() < R.listChance(tier, idx); };
  R.recycleUnit = function (p) { return p > 0 ? Math.max(1, Math.floor(p * RECYCLE)) : 0; };
  R.recycleWhy = function (id, it, def) {
    if (!it) return '目錄裡沒有這樣東西';
    if (String(id).indexOf('wrap.') === 0) return '包裝好的禮物要先拆開';
    if (def && def.basic) return '市民基本配備不能回收';
    if (!(it.p > 0)) return '這樣東西沒有回收金';
    if (it.use || FOODCAT.test(it.cat || '')) return '吃的、喝的不能回收';
    if (it.keep > 0) return '放久會壞的東西不能回收';
    return '';
  };
  // 今天還能賣／回收幾件：rec＝[第幾天, 今天幾件]
  R.dayLeft = function (rec, day, max) { return Math.max(0, max - (Array.isArray(rec) && rec[0] === day ? (rec[1] || 0) : 0)); };

  // —— 禮物包裝 ——
  function byKey(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return list[i]; return null; }
  // 包好的禮物的代號＝wrap.＋原本的代號（太長的代號包不起來：目錄與背包的代號長度有上限）
  R.wrapId = function (inner) { inner = String(inner || ''); return /^[a-z0-9]+\.[a-z0-9_.-]{1,40}$/i.test(inner) && inner.length <= 40 && inner.indexOf('wrap.') !== 0 ? 'wrap.' + inner : ''; };
  R.innerOf = function (id) { id = String(id || ''); return id.indexOf('wrap.') === 0 ? id.slice(5) : ''; };
  R.wrapCost = function (paper, ribbon, card) { var p = byKey(PAPERS, paper), r = byKey(RIBBONS, ribbon), c = byKey(CARDS, card || ''); return p && r && c ? p[2] + r[2] + c[2] : -1; };
  R.wrapWhy = function (id, it, def) {
    if (!it) return '目錄裡沒有這樣東西';
    if (String(id).indexOf('wrap.') === 0) return '已經包好了';
    if (def && def.basic) return '市民基本配備不能送人';
    if (!(it.p >= 10)) return '這樣東西不適合當禮物';
    if (!R.wrapId(id)) return '這樣東西包不起來';
    return '';
  };
  // 送禮加成：基本 1.15；講究的包裝紙 +0.05；有卡片 +0.1；自己寫的話再 +0.05（最多 1.35）
  R.giftBonus = function (rec) {
    var b = 1.15, p = rec && byKey(PAPERS, rec[0]);
    if (p && p[2] >= 24) b += 0.05;
    if (rec && rec[2]) { b += 0.1; if (rec[3] && MSGS.indexOf(rec[3]) < 0) b += 0.05; }
    return Math.round(b * 100) / 100;
  };
  // 收到禮物的人，熟悉與親近各加多少（看禮物的價值與包裝）
  R.giftBump = function (p, bonus) { var c = clamp(Math.round(Math.sqrt(Math.max(0, p)) / 6), 1, 4); return { fam: 2, close: clamp(Math.round(c * (bonus || 1)), 1, 6) }; };
  R.cleanMsg = function (t) { return String(t == null ? '' : t).replace(/[\u0000-\u001f]/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); };

  // —— 隨身裝備 ——
  function listIds(g) { var a = []; Object.keys(g.on || {}).forEach(function (s) { if (g.on[s]) a.push(g.on[s]); }); return a.concat(g.bag || []); }
  R.durOf = function (g, d, id) { if (!d || !(d.dur > 0)) return null; var v = g && g.dur ? g.dur[id] : undefined; return isInt(v) ? clamp(v, 0, d.dur) : d.dur; };
  R.alive = function (g, d, id) { var v = R.durOf(g, d, id); return v == null || v > 0; };
  R.dk = function (d) { return d && d.dur > 0 ? (d.dk || 'day') : ''; };
  // 能帶幾樣：口袋 4 ＋包包（磨損的包只剩一半）＋手上的行李箱
  R.capOf = function (g, D) {
    var cap = POCKET;
    ['bag', 'hand'].forEach(function (s) { var id = g.on && g.on[s], d = id ? D(id) : null; if (d && d.cap > 0) cap += R.alive(g, d, id) ? d.cap : Math.floor(d.cap / 2); });
    return cap;
  };
  R.equip = function (g, id, D, inv) {
    var d = D(id), on = cp(g.on || {}), bag = (g.bag || []).slice(), off = [], k, dk;
    if (!d) return bad('這樣東西不能裝備');
    if (d.basic) return bad('基本配備本來就帶在身上');
    if (!(inv && inv[id] > 0)) return bad('背包裡沒有這樣東西');
    if (d.slot === 'carry') {
      if (bag.indexOf(id) >= 0) return bad('已經帶在身上了');
      if (bag.length >= R.capOf(g, D)) return bad('放不下了（' + bag.length + '／' + R.capOf(g, D) + '），換大一點的包，或先拿出一樣');
      bag.push(id);
    } else {
      if (!has(SLOTN, d.slot)) return bad('這樣東西不能裝備');
      if (on[d.slot] === id) return bad('已經裝備了');
      for (k in on) if (has(on, k) && k !== d.slot) { dk = D(on[k]); if (dk && Array.isArray(dk.blocks) && dk.blocks.indexOf(d.slot) >= 0) return bad(SLOTN[k] + '那一件已經包含' + SLOTN[d.slot] + '，要先換掉它'); }
      if (on[d.slot]) off.push(on[d.slot]);
      on[d.slot] = id;
      (Array.isArray(d.blocks) ? d.blocks : []).forEach(function (b) { if (on[b]) { off.push(on[b]); delete on[b]; } });
      var cap = R.capOf({ on: on, dur: g.dur }, D);
      if (bag.length > cap) return bad('換成這個之後帶不了這麼多，先從隨身的東西拿出 ' + (bag.length - cap) + ' 樣');
    }
    g.on = on; g.bag = bag;
    return good({ off: off, slot: d.slot });
  };
  R.unequip = function (g, id, D) {
    var on = cp(g.on || {}), bag = (g.bag || []).slice(), i = bag.indexOf(id), slot = '', k;
    if (i >= 0) { bag.splice(i, 1); slot = 'carry'; }
    else {
      for (k in on) if (has(on, k) && on[k] === id) slot = k;
      if (!slot) return bad('現在沒有帶這樣東西');
      delete on[slot];
      var cap = R.capOf({ on: on, dur: g.dur }, D);
      if (bag.length > cap) return bad('拿下來之後帶不了這麼多，先從隨身的東西拿出 ' + (bag.length - cap) + ' 樣');
    }
    g.on = on; g.bag = bag;
    return good({ slot: slot });
  };
  // 把已經不在背包裡的裝備拿掉、超過容量的收起來。known(id)＝目錄認不認得（還沒載到的資料包先不動）
  R.sync = function (g, inv, D, known) {
    var ch = false, drop = [];
    inv = inv || {};
    function gone(id, slot) {
      if (!id || !(inv[id] > 0)) return true;
      var d = D(id);
      if (!d) return typeof known === 'function' ? !!known(id) : false;
      return d.slot !== slot || !!d.basic;
    }
    if (!isObj(g.on)) { g.on = {}; ch = true; }
    if (!Array.isArray(g.bag)) { g.bag = []; ch = true; }
    Object.keys(g.on).forEach(function (s) { if (!has(SLOTN, s) || s === 'carry' || gone(g.on[s], s)) { if (g.on[s]) drop.push(g.on[s]); delete g.on[s]; ch = true; } });
    var seen = {};
    g.bag = g.bag.filter(function (id) { var ok = !seen[id] && !gone(id, 'carry'); seen[id] = 1; if (!ok) { ch = true; drop.push(id); } return ok; });
    var cap = R.capOf(g, D);
    while (g.bag.length > cap) { drop.push(g.bag.pop()); ch = true; }
    return { ch: ch, drop: drop };
  };
  // 裝備加起來的修正值（W.mods 用）
  R.mod = function (g, D, key, ctx) {
    var m = 1, cols = 0, ita = false;
    ctx = ctx || {};
    if (key !== 'xp' && key !== 'price' && key !== 'wage' && key !== 'fans') return 1;
    if (key === 'price' && ctx.venue === ONLINE_VENUE) return 1;   // 購物袋、集點卡只有在店裡才用得上
    listIds(g).forEach(function (id) {
      var d = D(id);
      if (!d || !R.alive(g, d, id)) return;
      if (key === 'xp' && isObj(d.xp) && d.xp[ctx.skill] > 0) m *= d.xp[ctx.skill];
      else if (key === 'price' && d.price > 0) m *= d.price;
      else if (key === 'wage' && d.wage > 0) m *= d.wage;
      else if (key === 'fans') { if (d.fans > 0) m *= d.fans; if (d.ita) ita = true; if (d.col) cols++; }
    });
    if (key === 'fans' && ita) m *= 1 + 0.01 * Math.min(3, cols);
    if (key === 'xp') return Math.min(XP_CAP, m);
    if (key === 'price') return Math.max(PRICE_CAP, m);
    if (key === 'wage') return Math.min(WAGE_CAP, m);
    return Math.min(FANS_CAP, m);
  };
  // 抵達時的條件
  R.cond = function (s) {
    s = s || {};
    var out = !s.atHome && !s.virt, rain = s.wx === 'rain' || s.wx === 'storm';
    return { any: out, rain: out && rain, cold: out && s.season === 'winter', sun: out && s.wx === 'clear' && !s.night, far: out && !!s.homeDist && s.dist !== s.homeDist, home: !!s.atHome, port: out && s.dist === 'port' };
  };
  // 每天第一次符合條件的抵達：算出這次的小加成（不改資料）
  R.arrive = function (g, D, cond, day) {
    var ad = Array.isArray(g.ad) && g.ad[0] === day ? g.ad : [day, [], 0, 0], plan = { ids: [], en: 0, mood: 0, lines: [], burn: [] };
    listIds(g).forEach(function (id) {
      var d = D(id), a = d && d.arr;
      if (!a || !cond[a.when] || ad[1].indexOf(id) >= 0 || plan.ids.indexOf(id) >= 0 || !R.alive(g, d, id)) return;
      var en = Math.max(0, Math.min(a.en || 0, ARR_EN - ad[2] - plan.en)), mood = Math.max(0, Math.min(a.mood || 0, ARR_MOOD - ad[3] - plan.mood));
      if (en <= 0 && mood <= 0) return;
      plan.ids.push(id); plan.en += en; plan.mood += mood; if (a.t) plan.lines.push(a.t);
      if (R.dk(d) === 'arr') plan.burn.push(id);
    });
    return plan;
  };
  R.arriveCommit = function (g, D, plan, day) {
    var ad = Array.isArray(g.ad) && g.ad[0] === day ? g.ad : [day, [], 0, 0], out = [];
    g.ad = [day, ad[1].concat(plan.ids), ad[2] + plan.en, ad[3] + plan.mood];
    plan.burn.forEach(function (id) { var d = D(id), v = R.durOf(g, d, id); if (v > 0) { g.dur[id] = v - 1; if (v - 1 === 0) out.push(id); } });
    return out;
  };
  // 過了 days 天：裝備著、照天數磨損的東西掉耐用度；回傳剛好磨到 0 的
  R.wear = function (g, D, days) {
    var out = [];
    if (!(days > 0)) return out;
    if (!isObj(g.dur)) g.dur = {};
    listIds(g).forEach(function (id) {
      var d = D(id), v;
      if (R.dk(d) !== 'day') return;
      v = R.durOf(g, d, id);
      if (v > 0) { g.dur[id] = Math.max(0, v - days); if (g.dur[id] === 0) out.push(id); }
    });
    return out;
  };
  R.usedToday = function (g, id, day) { return Array.isArray(g.us) && g.us[0] === day && isObj(g.us[1]) ? (g.us[1][id] || 0) : 0; };
  R.useCheck = function (g, D, id, day, inv) {
    var d = D(id), u = d && d.use;
    if (!u) return bad('這樣東西不能這樣用');
    if (!(inv && inv[id] > 0)) return bad('背包裡沒有這樣東西');
    if (!d.basic && listIds(g).indexOf(id) < 0) return bad('要先帶在身上');
    if (!R.alive(g, d, id)) return bad(d.cons ? '已經用完了' : '磨損了，要先修理');
    if (u.day > 0 && R.usedToday(g, id, day) >= u.day) return bad('今天用過 ' + u.day + ' 次了，明天再用');
    return good({ left: u.day > 0 ? u.day - R.usedToday(g, id, day) : -1 });
  };
  R.useCommit = function (g, D, id, day) {
    var d = D(id), v;
    if (!Array.isArray(g.us) || g.us[0] !== day || !isObj(g.us[1])) g.us = [day, {}];
    g.us[1][id] = (g.us[1][id] || 0) + 1;
    if (R.dk(d) === 'use') { v = R.durOf(g, d, id); if (v > 0) g.dur[id] = v - 1; }
    return R.durOf(g, d, id);
  };
  R.repairCost = function (p, left, max) { if (!(max > 0) || left >= max) return 0; return Math.max(5, Math.round((Number(p) || 0) * REPAIR * (1 - Math.max(0, left) / max))); };
  // 這樣東西有什麼用（畫面上的說明直接照資料產生，數字不會寫錯）
  R.effText = function (d) {
    var a = [], u;
    if (!d) return a;
    if (d.basic) a.push('市民基本配備，不占空間');
    if (d.cap > 0) a.push('可以多帶 ' + d.cap + ' 樣隨身物品');
    if (isObj(d.xp)) a.push(Object.keys(d.xp).map(function (k) { return (SKN[k] || k) + '經驗 ' + pctText(d.xp[k]); }).join('、'));
    if (d.price > 0 && d.price !== 1) a.push('在店裡買東西 ' + offText(d.price));
    if (d.wage > 0 && d.wage !== 1) a.push('薪水 ' + pctText(d.wage));
    if (d.fans > 0 && d.fans !== 1) a.push('粉絲成長 ' + pctText(d.fans));
    if (d.ita) a.push('身上每帶一件收藏品，粉絲成長再 +1%（最多 3 件）');
    if (d.arr) a.push('每天第一次' + (WHEN[d.arr.when] || '出門') + '：' + fxText({ en: d.arr.en, mood: d.arr.mood }));
    u = d.use;
    if (u) {
      if (u.kind === 'phone') a.push('可以直接打開手機');
      else if (u.kind === 'idcard') a.push('可以拿出來看');
      else if (u.kind === 'coll') a.push('可以登錄到城市物品圖鑑');
      else if (u.kind === 'stamp') a.push('每到一個地點可以蓋一枚到此一遊章');
      else if (u.kind === 'photo') a.push('可以拍照存進相簿（每天 ' + u.day + ' 張、每張 ' + u.min + ' 分鐘）');
      else a.push('可以「' + u.n + '」：' + fxText(u.fx) + '（每天 ' + u.day + ' 次、每次 ' + u.min + ' 分鐘）');
    }
    if (Array.isArray(d.blocks) && d.blocks.length) a.push('已經包含' + d.blocks.map(function (b) { return SLOTN[b] || b; }).join('、'));
    if (d.dur > 0) a.push('耐用 ' + d.dur + (R.dk(d) === 'day' ? ' 天（裝備著的日子才算）' : ' 次') + (d.cons ? '，用完就沒有了' : '，磨損了可以修'));
    return a;
  };
  // 身上裝備的效果摘要
  R.summary = function (g, D) {
    var a = [], xp = {}, cap = R.capOf(g, D), v;
    listIds(g).forEach(function (id) { var d = D(id); if (d && isObj(d.xp) && R.alive(g, d, id)) Object.keys(d.xp).forEach(function (k) { xp[k] = 1; }); });
    v = Object.keys(xp).map(function (k) { return (SKN[k] || k) + ' ' + pctText(R.mod(g, D, 'xp', { skill: k })); });
    if (v.length) a.push('技能經驗：' + v.join('、'));
    v = R.mod(g, D, 'price', {}); if (v !== 1) a.push('在店裡買東西 ' + offText(v));
    v = R.mod(g, D, 'wage', {}); if (v !== 1) a.push('薪水 ' + pctText(v));
    v = R.mod(g, D, 'fans', {}); if (v !== 1) a.push('粉絲成長 ' + pctText(v));
    if (cap !== POCKET) a.push('可以帶 ' + cap + ' 樣（口袋 ' + POCKET + '＋包 ' + (cap - POCKET) + '）');
    return a;
  };

  // —— 程式畫的角色（試衣間、隨身裝備的預覽）——
  // av＝本體的外觀；gear＝[{ slot, c, kind, draw }]
  R.doll = function (av, gear) {
    av = isObj(av) ? av : {};
    var sk = AV_SKIN[clamp(av.skin | 0, 0, 5)], hr = AV_HAIR[clamp(av.hc | 0, 0, 7)], of = clamp(av.outfit | 0, 0, 6), acc = av.acc | 0;
    var top = AV_TOP[of][0], trim = AV_TOP[of][1], bot = AV_BOT[of], shoe = '#3d3a4c', style = AV_LONG[av.hb | 0] || 'short', by = {}, s = [], dress = false, skirt = false;
    (Array.isArray(gear) ? gear : []).forEach(function (x) { if (x && x.slot && x.slot !== 'carry') by[x.slot] = x; });
    function c(slot, def) { return by[slot] && /^#[0-9a-f]{6}$/i.test(by[slot].c || '') ? by[slot].c : def; }
    if (by.top) { top = c('top', top); trim = '#ffffff'; dress = by.top.kind === '連身裝'; }
    if (by.bottom) { bot = c('bottom', bot); skirt = by.bottom.kind === '裙子'; }
    if (by.shoes) shoe = c('shoes', shoe);
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160" width="120" height="160" role="img" aria-label="角色預覽">');
    s.push('<ellipse cx="60" cy="150" rx="30" ry="5" fill="rgba(0,0,0,.28)"/>');
    if (by.inst) s.push('<g><rect x="80" y="22" width="6" height="64" rx="2" transform="rotate(18 83 54)" fill="' + c('inst', '#8A5A3C') + '"/><rect x="88" y="16" width="10" height="9" rx="2" transform="rotate(18 93 20)" fill="#3a2a1c"/></g>');
    if (by.bag && by.bag.kind === '背包') s.push('<rect x="36" y="70" width="48" height="36" rx="10" fill="' + c('bag', '#5C7FA8') + '"/>');
    if (style === 'long') s.push('<path d="M36 44 C34 70 38 92 44 96 L76 96 C82 92 86 70 84 44 Z" fill="' + hr + '"/>');
    else if (style === 'mid') s.push('<path d="M36 44 C35 60 38 74 44 76 L76 76 C82 74 85 60 84 44 Z" fill="' + hr + '"/>');
    else if (style === 'pony') s.push('<path d="M80 34 C96 36 98 58 90 72 C90 58 86 48 78 44 Z" fill="' + hr + '"/>');
    else if (style === 'bun') s.push('<circle cx="60" cy="17" r="9" fill="' + hr + '"/>');
    // 腿與鞋
    s.push('<rect x="45" y="108" width="13" height="34" rx="5" fill="' + (skirt || dress ? sk : bot) + '"/><rect x="62" y="108" width="13" height="34" rx="5" fill="' + (skirt || dress ? sk : bot) + '"/>');
    s.push('<ellipse cx="50" cy="144" rx="9" ry="5" fill="' + shoe + '"/><ellipse cx="70" cy="144" rx="9" ry="5" fill="' + shoe + '"/>');
    if (skirt || dress) s.push('<path d="M42 104 L78 104 L84 126 L36 126 Z" fill="' + (dress ? top : bot) + '"/>');
    // 手、身體
    s.push('<rect x="29" y="70" width="12" height="38" rx="6" fill="' + top + '"/><rect x="79" y="70" width="12" height="38" rx="6" fill="' + top + '"/>');
    s.push('<circle cx="35" cy="110" r="5.5" fill="' + sk + '"/><circle cx="85" cy="110" r="5.5" fill="' + sk + '"/>');
    s.push('<rect x="40" y="66" width="40" height="44" rx="12" fill="' + top + '"/>');
    s.push('<path d="M52 67 L60 80 L68 67" fill="none" stroke="' + trim + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>');
    if (by.outer) s.push('<path d="M40 76 Q40 66 50 66 L56 66 L52 110 L40 110 Z M80 76 Q80 66 70 66 L64 66 L68 110 L80 110 Z" fill="' + c('outer', '#2B2B33') + '"/><rect x="29" y="70" width="12" height="30" rx="6" fill="' + c('outer', '#2B2B33') + '"/><rect x="79" y="70" width="12" height="30" rx="6" fill="' + c('outer', '#2B2B33') + '"/>');
    if (by.watch) s.push('<rect x="29" y="100" width="12" height="5" rx="2" fill="' + c('watch', '#C9A86B') + '"/>');
    if (by.jewel) {
      if (by.jewel.kind === '耳飾') s.push('<circle cx="38" cy="52" r="2.6" fill="' + c('jewel', '#E8ECF4') + '"/><circle cx="82" cy="52" r="2.6" fill="' + c('jewel', '#E8ECF4') + '"/>');
      else if (by.jewel.kind === '手鏈') s.push('<rect x="79" y="101" width="12" height="3.5" rx="1.5" fill="' + c('jewel', '#7BC4B2') + '"/>');
      else if (by.jewel.kind === '戒指') s.push('<circle cx="88" cy="112" r="2" fill="' + c('jewel', '#D8DCE6') + '"/>');
      else s.push('<path d="M52 68 Q60 80 68 68" fill="none" stroke="' + c('jewel', '#F6F1E6') + '" stroke-width="1.6"/><circle cx="60" cy="76" r="2.6" fill="' + c('jewel', '#F6F1E6') + '"/>');
    }
    if (by.bag) {
      if (by.bag.kind === '背包') s.push('<path d="M46 67 L44 100 M74 67 L76 100" stroke="' + c('bag', '#5C7FA8') + '" stroke-width="4" stroke-linecap="round"/>');
      else s.push('<path d="M46 67 L82 104" stroke="' + c('bag', '#EFE6D2') + '" stroke-width="3" stroke-linecap="round"/><rect x="74" y="98" width="24" height="20" rx="5" fill="' + c('bag', '#EFE6D2') + '" stroke="rgba(0,0,0,.25)" stroke-width="1"/>');
    }
    // 頭、頭髮、臉
    s.push('<circle cx="60" cy="44" r="23" fill="' + sk + '"/>');
    if (style === 'buzz') s.push('<path d="M38 40 C40 22 80 22 82 40 C74 32 46 32 38 40 Z" fill="' + hr + '"/>');
    else s.push('<path d="M36 46 C34 14 86 14 84 46 C80 36 72 30 60 30 C48 30 40 36 36 46 Z" fill="' + hr + '"/>');
    s.push('<circle cx="52" cy="48" r="2.6" fill="#3a2a3c"/><circle cx="68" cy="48" r="2.6" fill="#3a2a3c"/><path d="M55 57 Q60 61 65 57" fill="none" stroke="#b0503a" stroke-width="1.8" stroke-linecap="round"/>');
    if (acc === 5) s.push('<path d="M44 54 l6 1 M44 57 l6 0 M76 54 l-6 1 M76 57 l-6 0" stroke="#41E8FF" stroke-width="1.4" stroke-linecap="round"/>');
    if (acc === 4) s.push('<circle cx="38" cy="54" r="3" fill="#8FF6FF"/>');
    if (acc === 2) s.push('<rect x="42" y="43" width="36" height="9" rx="4" fill="rgba(65,232,255,.55)" stroke="#41E8FF" stroke-width="1"/>');
    if (acc === 1 || by.face) s.push('<g fill="none" stroke="' + c('face', '#E6E9FF') + '" stroke-width="1.6"><circle cx="52" cy="48" r="6"/><circle cx="68" cy="48" r="6"/><path d="M58 48 h4"/></g>');
    if (acc === 3 || by.ears) s.push('<path d="M37 46 C36 16 84 16 83 46" fill="none" stroke="' + c('ears', '#C9CFEE') + '" stroke-width="3.4"/><rect x="32" y="42" width="8" height="14" rx="4" fill="' + c('ears', '#C9CFEE') + '"/><rect x="80" y="42" width="8" height="14" rx="4" fill="' + c('ears', '#C9CFEE') + '"/>');
    if (acc === 6 && !by.head) s.push('<path d="M38 36 C40 16 80 16 82 36 Z" fill="' + trim + '"/><rect x="34" y="34" width="34" height="5" rx="2.5" fill="' + trim + '"/>');
    if (by.head) {
      var hc = c('head', '#D9B58A');
      s.push('<path d="M40 32 C42 12 78 12 80 32 Z" fill="' + hc + '"/><ellipse cx="60" cy="32" rx="30" ry="6" fill="' + hc + '"/><rect x="40" y="27" width="40" height="3" fill="rgba(0,0,0,.18)"/>');
    }
    if (by.hair) {
      var ac = c('hair', '#FFD86B'), ay = by.head ? 14 : 0;   // 戴著帽子時髮飾別在耳朵旁邊
      if (by.hair.kind === '蝴蝶結') s.push('<g transform="translate(0 ' + ay + ')"><path d="M78 26 L67 19 L67 33 Z M78 26 L89 19 L89 33 Z" fill="' + ac + '"/><circle cx="78" cy="26" r="3.4" fill="' + ac + '" stroke="rgba(0,0,0,.2)" stroke-width="1"/></g>');
      else if (by.hair.kind === '緞帶') s.push('<g transform="translate(0 ' + ay + ')"><path d="M74 30 Q80 24 86 30" fill="none" stroke="' + ac + '" stroke-width="4" stroke-linecap="round"/><path d="M84 30 l5 10 M82 31 l0 11" stroke="' + ac + '" stroke-width="3" stroke-linecap="round"/></g>');
      else s.push('<path transform="translate(0 ' + ay + ')" d="M78 26 l2.2 4.4 4.8 .7 -3.5 3.4 .8 4.8 -4.3 -2.3 -4.3 2.3 .8 -4.8 -3.5 -3.4 4.8 -.7 Z" fill="' + ac + '" stroke="rgba(0,0,0,.2)" stroke-width="1"/>');
    }
    if (by.hand) {
      var gc = c('hand', '#6F9FD8');
      if (by.hand.draw === 'umb' || by.hand.kind === '雨傘') s.push('<path d="M35 112 L35 146" stroke="#5a5f78" stroke-width="2.4" stroke-linecap="round"/><path d="M31 116 L39 116 L37 142 L33 142 Z" fill="' + gc + '"/>');
      else if (by.hand.kind === '行李箱') s.push('<path d="M26 108 L26 120" stroke="#9aa3c6" stroke-width="2"/><rect x="14" y="120" width="24" height="28" rx="4" fill="' + gc + '"/><path d="M20 124 v20 M26 124 v20 M32 124 v20" stroke="rgba(0,0,0,.2)" stroke-width="1.4"/>');
      else if (by.hand.kind === '應援棒') s.push('<rect x="33" y="92" width="4" height="20" rx="2" fill="#E6E9FF"/><circle cx="35" cy="88" r="7" fill="' + gc + '" opacity=".9"/><circle cx="35" cy="88" r="11" fill="' + gc + '" opacity=".25"/>');
      else s.push('<rect x="28" y="112" width="14" height="14" rx="3" fill="' + gc + '"/>');
    }
    s.push('</svg>');
    return s.join('');
  };
  // 禮物盒的預覽
  R.giftSvg = function (paper, ribbon, card) {
    var p = byKey(PAPERS, paper) || PAPERS[0], r = byKey(RIBBONS, ribbon) || RIBBONS[0], s = [], i, j;
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 120" width="140" height="120" role="img" aria-label="禮物預覽">');
    s.push('<defs><clipPath id="nmg"><rect x="20" y="42" width="100" height="66" rx="8"/></clipPath><linearGradient id="nmgg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="' + p[3] + '"/><stop offset="1" stop-color="' + p[4] + '"/></linearGradient></defs>');
    s.push('<ellipse cx="70" cy="110" rx="54" ry="6" fill="rgba(0,0,0,.3)"/>');
    s.push('<rect x="20" y="42" width="100" height="66" rx="8" fill="' + (p[5] === 'grad' ? 'url(#nmgg)' : p[3]) + '"/><g clip-path="url(#nmg)">');
    if (p[5] === 'star') for (i = 0; i < 9; i++) s.push('<circle cx="' + (28 + (i * 37) % 92) + '" cy="' + (50 + (i * 23) % 54) + '" r="' + (1.2 + (i % 3) * 0.7) + '" fill="' + p[4] + '"/>');
    if (p[5] === 'dot') for (i = 0; i < 5; i++) for (j = 0; j < 4; j++) s.push('<circle cx="' + (30 + i * 20 + (j % 2) * 10) + '" cy="' + (50 + j * 16) + '" r="3" fill="' + p[4] + '" opacity=".8"/>');
    if (p[5] === 'check') { for (i = 0; i < 6; i++) s.push('<rect x="' + (20 + i * 18) + '" y="42" width="9" height="66" fill="' + p[4] + '" opacity=".45"/>'); for (j = 0; j < 4; j++) s.push('<rect x="20" y="' + (44 + j * 18) + '" width="100" height="9" fill="' + p[4] + '" opacity=".45"/>'); }
    if (p[5] === 'line') for (j = 0; j < 8; j++) s.push('<path d="M20 ' + (48 + j * 8) + ' h100" stroke="' + p[4] + '" stroke-width="1.2"/>');
    s.push('</g><rect x="63" y="42" width="14" height="66" fill="' + r[3] + '"/><rect x="20" y="66" width="100" height="12" fill="' + r[3] + '"/>');
    s.push('<path d="M70 42 C52 14 34 26 50 40 Z M70 42 C88 14 106 26 90 40 Z" fill="' + r[3] + '" stroke="rgba(0,0,0,.18)" stroke-width="1"/><circle cx="70" cy="41" r="6" fill="' + r[3] + '" stroke="rgba(0,0,0,.18)" stroke-width="1"/>');
    if (card) {
      s.push('<g transform="rotate(-8 98 92)"><rect x="84" y="80" width="30" height="22" rx="3" fill="#FFFDF6" stroke="rgba(0,0,0,.2)" stroke-width="1"/>');
      if (card === 'star') s.push('<path d="M99 84 l1.8 3.6 4 .6 -2.9 2.8 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.8 4 -.6 Z" fill="#F2C14E"/>');
      else if (card === 'leaf') s.push('<path d="M92 97 C92 88 100 84 107 85 C107 93 101 98 92 97 Z" fill="#7FC4AC"/>');
      else s.push('<path d="M88 87 h22 M88 92 h22 M88 97 h14" stroke="#B9BED3" stroke-width="1.4"/>');
      s.push('</g>');
    }
    s.push('</svg>');
    return s.join('');
  };

  // ================= 資料：目錄、裝備定義、存檔 =================
  function gearTable() { return (G.NeonCarry && G.NeonCarry.GEAR) || {}; }
  var DEFC = {};
  // 這樣東西的裝備資料：隨身小舖的照表；別處買的照分類給基本的
  function defOf(id) {
    var t = gearTable()[id], it, i;
    if (t) return t;
    if (has(DEFC, id)) return DEFC[id];
    it = item(id);
    if (!it) return null;
    t = null;
    if (it.cat && !it.use && !(it.keep > 0) && String(id).indexOf('wrap.') !== 0 && String(id).indexOf('carry.') !== 0) for (i = 0; i < CATDEF.length && !t; i++) if (CATDEF[i][0].test(it.cat)) t = CATDEF[i][1];
    DEFC[id] = t;
    return t;
  }
  function known(id) { return !!item(id) && (String(id).indexOf('carry.') !== 0 || !!(G.NeonCarry && G.NeonCarry.v)); }
  function mblank() { return { v: 1, day: 0, seq: 0, cart: {}, ord: [], par: [], keys: [], lst: [], hist: [], sp: 0, cp: 0, sold: [0, 0], rec: [0, 0], wr: {}, gv: {}, paid: {} }; }
  function gblank() { return { v: 1, on: {}, bag: [], dur: {}, us: [0, {}], ad: [0, [], 0, 0], wd: 0, ps: {}, looks: [] }; }
  function mst() { return W.store('mall', mblank); }
  function gst() { return W.store('mall.gear', gblank); }

  // 城裡貨架上有的東西（資料包登記的 goods；資料包變多了就重算）
  var SHOPSET = null;
  W.on('pack', function () { SHOPSET = null; DEFC = {}; });
  function shopSet() {
    if (SHOPSET) return SHOPSET;
    var s = {};
    W.venues().forEach(function (v) {
      (v.objs || []).forEach(function (o) {
        (Array.isArray(o.goods) ? o.goods : []).forEach(function (id) { s[id] = 1; });
        (o.actions || []).forEach(function (a) { if (a && isObj(a.shop) && Array.isArray(a.shop.goods)) a.shop.goods.forEach(function (id) { s[id] = 1; }); });
      });
    });
    SHOPSET = s;
    return s;
  }
  function priceMod(dist, venue, id, it) { return W.mod('price', { dist: dist, venue: venue, item: id, cat: it ? it.cat : '' }); }
  function onlinePrice(id) { var it = item(id); return it ? R.onlinePrice(it.p, priceMod('online', ONLINE_VENUE, id, it)) : 0; }
  // 城裡現在買得到的最低價（二手價不會高過它）
  function minBuy(id) {
    var it = item(id), C = CATA(), m = 0;
    if (!it || !C) return 0;
    DIST.forEach(function (d) { var v = Math.max(1, Math.round(it.p * (C.MULT[d] || 1) * priceMod(d, '', id, it))); if (!m || v < m) m = v; });
    return Math.min(m, onlinePrice(id) || m);
  }
  // 二手價的上限依據：城裡現在的最低價，和自己買過的最低單價（打折那天買的、換世界模式前買的…都算），取低的
  function lowBuy(id) {
    var m = minBuy(id), s = snapNow(), x, v;
    if (!s) return m;
    x = mst().get(); v = isObj(x.paid) ? x.paid[id] : undefined;
    return isInt(v) && v >= 0 && (!m || v < m) ? v : m;
  }
  // 買東西的時候（城裡的店、節慶攤位、線上商城都會發 buy）記下單價
  function notePaid(data) {
    var s = snapNow(), lines = data && data.lines, st, x, ch = false;
    if (!s || !Array.isArray(lines)) return;
    st = mst(); x = st.get();
    if (!isObj(x.paid)) x.paid = {};
    lines.forEach(function (l) {
      var it = l && typeof l.id === 'string' ? item(l.id) : null, u = l ? Math.round(Number(l.price)) : NaN;
      if (!it || !(it.p > 0) || !isFinite(u) || u < 0) return;
      u = Math.max(1, u);   // 免費拿到的也記成 1：二手價就是 0
      if (!isInt(x.paid[l.id]) || u < x.paid[l.id]) { x.paid[l.id] = u; ch = true; }
    });
    if (!ch) return;
    R.trimPaid(x.paid, function (id) { var it = item(id); return it ? it.p : 0; }, PAID_MAX);
    st.save();
  }
  W.on('buy', function (data) { try { notePaid(data); } catch (e) {} });
  function sellMod(it) { return W.mod('sell', { cat: it ? it.cat : '' }); }
  // 手上最後一個、而且是用過的裝備：照耐用度打折
  // 用過的裝備：這次連手上最後一個也賣（剩 0 個）的時候，照耐用度打折
  function condFor(id, have, qty) { var d = defOf(id), g, v; if (!d || !(d.dur > 0) || have - (qty || 1) >= 1) return 1; g = gst().get(); v = R.durOf(g, d, id); return v == null ? 1 : v / d.dur; }
  // 耐用度的紀錄：東西已經不在手上（背包、包裝好的、寄賣中、待領的包裹都沒有）就不用留
  function pruneDur(g, inv, x) {
    var ch = false;
    Object.keys(g.dur || {}).forEach(function (id) {
      if ((inv && (inv[id] > 0 || inv['wrap.' + id] > 0)) || x.lst.some(function (l) { return l.it === id; }) || x.par.some(function (q) { return q.it.some(function (e) { return e[0] === id; }); })) return;
      delete g.dur[id]; ch = true;
    });
    return ch;
  }
  function onlineList() {
    var C = CATA(), set = shopSet(), out = [];
    if (!C) return out;
    Object.keys(C.items).forEach(function (id) {
      var it = C.items[id], d = defOf(id);
      if (R.onlineWhy(id, it, d, set)) return;
      out.push({ id: id, it: it, def: d, grp: R.group(id, it, d), price: onlinePrice(id) });
    });
    out.sort(function (a, b) { return a.it.cat === b.it.cat ? a.price - b.price : (a.it.cat < b.it.cat ? -1 : 1); });
    return out;
  }
  // 包裝好的禮物是背包裡的東西（代號 wrap.＋原本的代號）；名字要登記進目錄，重新整理後也要補登記
  function regWrap(inner) {
    var C = CATA(), id = R.wrapId(inner), it;
    if (!C || !id) return false;
    if (C.get(id)) return true;
    it = C.get(inner);
    if (!it) return false;
    return C.add(id, { n: ('包裝好的' + it.n).slice(0, 24), cat: '禮物', p: it.p, keep: it.keep, use: null, desc: '包裝紙、緞帶都繫好了，裡面是「' + it.n + '」。送人之前都可以在包裝台拆開。' });
  }
  function regWraps(snap) {
    var need = {};
    Object.keys((snap && snap.inv) || {}).forEach(function (id) {
      var inner = R.innerOf(id), p;
      if (!inner || regWrap(inner)) return;
      p = inner.split('.')[0];
      if (DIST.indexOf(p) >= 0) need[p] = 1; else need['*'] = 1;
    });
    Object.keys(need).forEach(function (d) { W.loadDist(d).then(function () { var s = snapNow(); if (s) Object.keys(s.inv || {}).forEach(function (id) { var inner = R.innerOf(id); if (inner) regWrap(inner); }); }, function () {}); });
  }

  // ================= 包裹 =================
  function trimMall(x) {
    if (x.ord.length > ORD_MAX) x.ord.splice(ORD_MAX);
    if (x.hist.length > HIST_MAX) x.hist.splice(HIST_MAX);
    if (x.keys.length > KEY_MAX) x.keys.splice(0, x.keys.length - KEY_MAX);
    var gk = Object.keys(x.gv);
    if (gk.length > GV_MAX) gk.sort(function (a, b) { return x.gv[a] - x.gv[b]; }).slice(0, gk.length - GV_MAX).forEach(function (k) { delete x.gv[k]; });
    var n = 0, ks = Object.keys(x.wr);
    ks.forEach(function (k) { if (!Array.isArray(x.wr[k]) || !x.wr[k].length) delete x.wr[k]; else n += x.wr[k].length; });
    while (n > WR_MAX) { ks = Object.keys(x.wr); if (!ks.length) break; x.wr[ks[0]].shift(); if (!x.wr[ks[0]].length) delete x.wr[ks[0]]; n--; }
    // 還是太大：先丟最舊的訂單紀錄、再丟買賣紀錄（包裹與寄賣是真的東西，不會丟）
    var guard = 0;
    while (guard++ < 80 && jsonLen(x) > SIZE_SOFT) { if (x.ord.length > 3) x.ord.pop(); else if (x.hist.length) x.hist.pop(); else if (x.keys.length) x.keys.shift(); else break; }
  }
  function jsonLen(x) { try { return JSON.stringify(x).length; } catch (e) { return Infinity; } }
  function addParcels(x, o, today) {
    var packs = R.splitParcels(o.items), ids = [], key = o.key ? String(o.key).slice(0, 32) : '', due, i;
    if (!packs.length) return bad('沒有東西可以寄');
    if (key) {
      for (i = 0; i < x.par.length; i++) if (x.par[i].k === key) ids.push(x.par[i].id);
      if (ids.length || x.keys.indexOf(key) >= 0) return good({ ids: ids, dup: true });
    }
    if (x.par.length + packs.length > PAR_MAX) return bad('取貨櫃滿了，先把待領的包裹領走');
    due = Math.max(today + 1, isInt(o.day) ? o.day : 0);
    packs.forEach(function (it) {
      x.seq++;
      var p = { id: 'P' + x.seq, d: due, it: it, m: String(o.memo || '包裹').slice(0, 24), s: String(o.src || '').slice(0, 16), st: 0 };
      if (key) p.k = key;
      if (o.to === 'event') p.ev = 1;
      if (o.order) p.o = String(o.order);
      x.par.push(p); ids.push(p.id);
    });
    if (jsonLen(x) > SIZE_HARD) {
      trimMall(x);
      if (jsonLen(x) > SIZE_HARD) { x.par = x.par.filter(function (q) { return ids.indexOf(q.id) < 0; }); return bad('取貨櫃滿了，先把待領的包裹領走'); }
    }
    return good({ ids: ids });
  }
  function orderOf(x, id) { for (var i = 0; i < x.ord.length; i++) if (x.ord[i].id === id) return x.ord[i]; return null; }
  // 把一包送到：放進背包（或只通知擁有它的系統）。放不下就留在取貨櫃
  function deliverParcel(x, p) {
    var fx, r, o, i;
    if (!p.ev) {
      fx = { inv: {} };
      p.it.forEach(function (e) { fx.inv[e[0]] = e[1]; });
      r = doApply(fx, '', 'mall:deliver');
      if (!r.ok) { p.st = 1; p.w = String(r.err || '放不下').slice(0, 24); o = p.o ? orderOf(x, p.o) : null; if (o) o.st = 2; return bad(r.err); }
    }
    i = x.par.indexOf(p); if (i >= 0) x.par.splice(i, 1);
    if (p.k) x.keys.push(p.k);
    o = p.o ? orderOf(x, p.o) : null;
    if (o && !x.par.some(function (q) { return q.o === p.o; })) o.st = 1;
    emit('mall.delivered', { id: p.id, items: cp(p.it), memo: p.m, src: p.s, key: p.k || '', order: p.o || '', to: p.ev ? 'event' : 'inv' });
    return good();
  }
  function itemsText(it, max) {
    var a = it.slice(0, max || 3).map(function (e) { return nameOf(e[0]) + (e[1] > 1 ? ' ×' + e[1] : ''); });
    return a.join('、') + (it.length > (max || 3) ? '…等 ' + it.length + ' 種' : '');
  }

  // ================= 每天早上（day 事件；讀檔時補做，做過的不會重做） =================
  function daily(snap) {
    if (!snap || snap.scr !== 'city') return;
    var st = mst(), x = st.get(), msgs = [], dirty = false;
    // 1) 到貨
    x.par.slice().forEach(function (p) {
      if (p.st !== 0 || p.d > snap.day) return;
      dirty = true;
      var r = deliverParcel(x, p);
      if (r.ok) st.save();   // 東西已經進背包：馬上記下這包送過了（後面出了什麼事，重新整理也不會再送一次）
      msgs.push(r.ok ? '包裹到了：' + itemsText(p.it) : '包裹到了，但是背包放不下（' + itemsText(p.it, 2) + '），先放在取貨櫃');
    });
    // 2) 寄賣：每過一天看一次有沒有賣掉；三天沒賣掉就退回
    x.lst.slice().forEach(function (l) {
      var d, idx, sold = 0, r, amt, net, i;
      for (d = Math.max(l.ld || l.d, l.d) + 1; d <= snap.day && !sold; d++) {
        idx = d - l.d; l.ld = d; dirty = true;
        if (idx > LIST_DAYS) break;
        if (R.listSold(l.t, idx, W.rng('mall.l:' + l.id + ':' + l.it + ':' + l.d + ':' + idx))) sold = d;
      }
      if (sold) {
        amt = l.u * l.n; net = amt - R.fee(amt);
        r = doEarn(net, '二手成交：' + nameOf(l.it) + ' ×' + l.n, null, 'mall:sold');
        if (!r.ok) { l.ld = sold - 1; return; }   // 入帳沒成功：明天再結一次（同一個種子，結果一樣）
        i = x.lst.indexOf(l); if (i >= 0) x.lst.splice(i, 1);
        x.hist.unshift({ k: 's', it: l.it, n: l.n, a: net, d: snap.day });
        st.save();   // 錢已經入帳：馬上記下成交，不會重複入帳
        msgs.push('寄賣的' + nameOf(l.it) + '賣掉了，入帳 ' + nc(net));
        emit('mall.sold', { id: l.it, n: l.n, amt: net, how: 'list' }); statInc('mall.sold', l.n);
      } else if (l.ld - l.d >= LIST_DAYS) {
        i = x.lst.indexOf(l); if (i >= 0) x.lst.splice(i, 1);
        r = doApply({ inv: (function () { var o = {}; o[l.it] = l.n; return o; })() }, '', 'mall:return');
        if (!r.ok) { x.seq++; x.par.push({ id: 'P' + x.seq, d: snap.day, it: [[l.it, l.n]], m: '寄賣退回', s: 'mall', st: 1, w: String(r.err || '放不下').slice(0, 24) }); }
        x.hist.unshift({ k: 'r', it: l.it, n: l.n, a: 0, d: snap.day });
        st.save();
        msgs.push('寄賣的' + nameOf(l.it) + '三天沒賣掉，退回給你了' + (r.ok ? '' : '（在取貨櫃）'));
      }
    });
    if (x.day !== snap.day) { x.day = snap.day; dirty = true; }
    // 包裝紀錄只留背包裡還有的份
    Object.keys(x.wr).forEach(function (inner) { var have = (snap.inv || {})['wrap.' + inner] || 0, a = x.wr[inner]; if (Array.isArray(a) && a.length > have) { a.splice(0, a.length - have); dirty = true; } });
    if (dirty) { trimMall(x); st.save(); }
    // 3) 裝備磨損
    var gs = gst(), g = gs.get(), days, out;
    if (g.wd !== snap.day) {
      days = g.wd > 0 ? Math.max(0, snap.day - g.wd) : 0;
      g.wd = snap.day;
      R.sync(g, (W.snap() || snap).inv, defOf, known);
      out = R.wear(g, defOf, Math.min(days, 7));
      out.forEach(function (id) { var d = defOf(id); msgs.push(nameOf(id) + (d && d.cons ? '用完了。' : '磨損了，效果先停下來；拿去修理台修一修就好。')); });
      R.sync(g, (W.snap() || snap).inv, defOf, known);
      pruneDur(g, (W.snap() || snap).inv, x);
      gs.save();
    }
    if (msgs.length) {
      msgs.slice(0, 4).forEach(function (m) { notify(m); logLine(m, 'sys'); });
      toast(msgs.length === 1 ? msgs[0] : 'NEON SHOP：有 ' + msgs.length + ' 則通知');
    }
  }
  function syncGear(snap) {
    var s = snap || snapNow(); if (!s) return;
    var gs = gst(), g = gs.get();
    if (!listIds(g).length) return;
    if (R.sync(g, s.inv, defOf, known).ch) gs.save();
  }
  // 抵達：帶對了東西的小加成（每樣每天一次）
  function arrive(snap) {
    if (!snap || snap.scr !== 'city') return;
    var gs = gst(), g = gs.get(), plan, fx = {}, r, out;
    if (!listIds(g).length) return;
    if (R.sync(g, snap.inv, defOf, known).ch) gs.save();
    plan = R.arrive(g, defOf, R.cond(snap), snap.day);
    if (!plan.ids.length) return;
    if (plan.en) fx.en = plan.en;
    if (plan.mood) fx.mood = plan.mood;
    r = doApply(fx, '', 'mall:carry');
    if (!r.ok) return;
    out = R.arriveCommit(g, defOf, plan, snap.day);
    gs.save();
    logLine(plan.lines.join('；') + '。（' + fxText(fx) + '）', 'sys');
    out.forEach(function (id) { var m = nameOf(id) + '用完了。'; notify(m); logLine(m, 'sys'); });
    emit('mall.carry', { ids: plan.ids, fx: fx });
  }

  // ================= 給別的系統用 =================
  var M = { v: 1, R: R, err: '' };
  // 身上的裝備（場景會照 k、c 畫出來：bag 包、hat 帽、umb 傘、inst 樂器、glass 眼鏡；其餘的 k 是 'x:欄位'）
  M.gear = function () {
    var s = snapNow(), out = [], g;
    if (!s) return out;
    g = gst().get();
    if (R.sync(g, s.inv, defOf, known).ch) gst().save();
    SLOTS.forEach(function (sl) {
      var id = g.on[sl[0]], d = id ? defOf(id) : null;
      if (d) out.push({ slot: sl[0], id: id, n: nameOf(id), k: d.draw || 'x:' + sl[0], c: d.c || '', kind: d.kind || '', draw: d.draw || '' });
    });
    g.bag.forEach(function (id) { var d = defOf(id); if (d) out.push({ slot: 'carry', id: id, n: nameOf(id), k: 'x:carry', c: d.c || '', kind: d.kind || '', draw: '' }); });
    return out;
  };
  // 身上有沒有帶（裝備中、沒磨壞；基本配備只要背包裡有就算）。what＝標籤（camera、rain、passport…）、物品代號或欄位
  M.has = function (what) {
    var s = snapNow(), g, ids, t = gearTable(), hit = false;
    if (!s || !what) return false;
    g = gst().get();
    ids = listIds(g);
    Object.keys(t).forEach(function (id) { if (t[id].basic && s.inv[id] > 0) ids.push(id); });
    ids.forEach(function (id) {
      var d = defOf(id);
      if (hit || !d || !(s.inv[id] > 0) || !R.alive(g, d, id)) return;
      if (id === what || d.tag === what || d.slot === what) hit = true;
    });
    return hit;
  };
  // 統一的包裹配送：隔天（或指定的那一天）早上送到背包；to:'event' 的只發 mall.delivered 事件，不放背包
  // 回傳包裹代號（同一個 key 重複呼叫回傳原本那一包，不會多寄）；失敗回傳 null，原因在 NeonMall.err
  M.deliver = function (o) {
    var s = snapNow(), st, x, r;
    M.err = '';
    if (!s) { M.err = '還沒進城'; return null; }
    if (!isObj(o)) { M.err = '包裹資料不對'; return null; }
    st = mst(); x = st.get();
    r = addParcels(x, o, s.day);
    if (!r.ok) { M.err = r.err; return null; }
    if (r.dup) return r.ids[0] || 'done';
    if (!st.save()) { st.drop(); M.err = '存檔空間不夠'; return null; }
    return r.ids[0];
  };
  M.parcels = function () { return snapNow() ? cp(mst().get().par) : []; };
  M.claim = function (id) {
    var s = snapNow(), st, x, p = null, r;
    if (!s) return bad('還沒進城');
    st = mst(); x = st.get();
    x.par.forEach(function (q) { if (q.id === id) p = q; });
    if (!p) return bad('找不到這個包裹');
    if (p.d > s.day) return bad('還在路上，' + dateText(p.d) + '會到');
    r = deliverParcel(x, p);
    trimMall(x); st.save();
    return r;
  };
  // 包裝好的禮物：{ wrapped, inner, n, paper, ribbon, card, msg, bonus }；不是的話回傳 null
  M.giftInfo = function (id) {
    var inner = R.innerOf(id), a, rec;
    if (!inner) return null;
    a = snapNow() ? mst().get().wr[inner] : null;
    rec = Array.isArray(a) && a.length ? a[a.length - 1] : ['kraft', 'cream', '', ''];
    return { wrapped: true, inner: inner, n: nameOf(inner), paper: rec[0], ribbon: rec[1], card: rec[2] || '', msg: rec[3] || '', bonus: R.giftBonus(rec) };
  };
  M.price = function (id) { return onlinePrice(id); };
  // 城裡現在買得到的最低價（六個區的店、線上商城裡最便宜的）
  M.minBuy = function (id) { return minBuy(id); };
  // 二手價（一個、全新的狀態）：how＝'shop' 賣給店家｜'fast'｜'fair'｜'high' 寄賣的三種定價；不收的東西回傳 0
  M.sellPrice = function (id, how) {
    var it = item(id);
    if (!it || R.sellWhy(id, it, defOf(id), shopSet())) return 0;
    return how && has(TIERS, how) ? R.listUnit(it.p, how, sellMod(it), 1, lowBuy(id)) : R.instantUnit(it.p, sellMod(it), 1, lowBuy(id));
  };
  M.defOf = function (id) { return defOf(id); };
  M.D = { SLOTS: SLOTS, PAPERS: PAPERS, RIBBONS: RIBBONS, CARDS: CARDS, MSGS: MSGS, TIERS: TIERS, GROUPS: GROUPS, WHEN: WHEN, CATDEF: CATDEF, APP: APP, SHOP: SHOP };

  // ================= 畫面共用 =================
  var CSS = [
    '.nmall .nui-chip{min-height:44px;min-width:44px;justify-content:center}',
    '.nm-sec{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:18px 2px 6px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:.12em;color:#8FF6FF}',
    '.nm-sec span{font-weight:500;letter-spacing:0;color:#9AA3C6;text-align:right}',
    '.nm-err,.nm-ok{margin:8px 0;padding:10px 12px;border-radius:14px;font-size:13px;line-height:20px}',
    '.nm-err{background:rgba(255,120,120,.12);box-shadow:inset 0 0 0 1px rgba(255,140,140,.35);color:#FFC9C9}',
    '.nm-ok{background:rgba(120,255,200,.1);box-shadow:inset 0 0 0 1px rgba(140,255,210,.3);color:#C9FFE6}',
    '.nm-step{display:flex;align-items:center;justify-content:center;gap:14px;margin:12px 0}',
    '.nm-step button,.nm-line button{flex:none;width:48px;height:48px;border-radius:16px;border:0;font:inherit;font-size:22px;font-weight:700;color:#F2F4FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:pointer}',
    '.nm-step button[disabled],.nm-line button[disabled]{opacity:.4;cursor:default}',
    '.nm-step b{min-width:64px;text-align:center;font-size:22px;font-weight:900}',
    '.nm-line{display:flex;align-items:center;gap:8px;padding:10px 10px 10px 14px;border-radius:16px;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12);margin:8px 0}',
    '.nm-line .t{flex:1;min-width:0}.nm-line .t b{display:block;font-size:15px;font-weight:700;word-break:break-word}.nm-line .t span{display:block;font-size:12px;color:#9AA3C6;margin-top:2px}',
    '.nm-line .q{min-width:26px;text-align:center;font-size:16px;font-weight:900}',
    '.nm-line button{width:44px;height:44px;border-radius:14px;font-size:20px}',
    '.nm-tot{display:flex;justify-content:space-between;align-items:baseline;margin:10px 2px 4px;font-size:17px;font-weight:900}',
    '.nm-tot span{font-size:13px;font-weight:500;color:#A9B3D8}',
    '.nm-doll{display:flex;gap:14px;align-items:center;margin:8px 0}',
    '.nm-fig{flex:none;width:132px;height:172px;border-radius:20px;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 30%,rgba(155,107,255,.42),rgba(65,232,255,.12) 72%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}',
    '.nm-fig.gift{height:136px}',
    '.nm-doll .info{flex:1;min-width:0;font-size:13px;line-height:20px;color:#DDE2FF}',
    '.nm-doll .info b{display:block;font-size:15px;margin-bottom:4px;color:#F2F4FF}',
    '.nm-doll .info p{margin:2px 0;color:#B7BEDA}',
    '.nm-in{display:block;width:100%;min-height:46px;border-radius:14px;border:0;padding:0 14px;margin:8px 0;font:inherit;font-size:15px;color:#F2F4FF;background:rgba(0,0,0,.35);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);box-sizing:border-box}',
    '.nm-btns{display:flex;flex-direction:column;gap:8px;margin:12px 0 4px}',
    '.nm-card{margin:8px 0;padding:12px 14px;border-radius:16px;background:rgba(255,253,246,.94);color:#3a3550;font-size:14px;line-height:22px}',
    '@media (prefers-reduced-motion:reduce){.nmall *{transition:none!important;animation:none!important}}'
  ].join('\n');
  function css() { if (typeof document === 'undefined' || document.getElementById('nmall-css')) return; var s = document.createElement('style'); s.id = 'nmall-css'; s.textContent = CSS; document.head.appendChild(s); }
  function el(tag, a, kids) { return N().el(tag, a, kids); }
  function openSheet(o) {
    css();
    var h = N().open({ kick: o.kick, title: o.title, sub: o.sub, onClose: o.onClose });
    h.el.className = (h.el.className || '') + ' nmall';
    h.el.setAttribute('data-nm', o.k || '');
    return h;
  }
  function sec(t, right) { return el('div', { class: 'nm-sec' }, [t, right ? el('span', { text: right }) : null]); }
  function row(o) { var r = N().row(o); if (o.k) r.setAttribute('data-k', o.k); return r; }
  function btn(n, run, o) { o = o || {}; var b = N().btn(n, run, o); if (o.k) b.setAttribute('data-k', o.k); return b; }
  function msgBox(S) { var a = []; if (S.bad) a.push(el('div', { class: 'nm-err', role: 'alert', 'data-k': 'err', text: S.bad })); if (S.msg) a.push(el('div', { class: 'nm-ok', role: 'status', 'data-k': 'ok', text: S.msg })); return a; }
  function figure(svg, cls) { return el('div', { class: 'nm-fig' + (cls ? ' ' + cls : ''), html: svg }); }
  function stepper(val, min, max, on) {
    var b = el('b', { text: String(val), 'data-k': 'qty' }), minus, plus;
    function set(v) { val = clamp(v, min, max); b.textContent = String(val); minus.disabled = val <= min; plus.disabled = val >= max; on(val); }
    minus = el('button', { type: 'button', 'aria-label': '少一個', text: '−', 'data-k': 'minus', onClick: function () { if (!minus.disabled) set(val - 1); } });
    plus = el('button', { type: 'button', 'aria-label': '多一個', text: '＋', 'data-k': 'plus', onClick: function () { if (!plus.disabled) set(val + 1); } });
    minus.disabled = val <= min; plus.disabled = val >= max;
    return el('div', { class: 'nm-step', role: 'group', 'aria-label': '數量' }, [minus, b, plus]);
  }
  function artOf(id, it) { var d = defOf(id); if (d && d.slot && d.slot !== 'carry' && !it) return SLOTI[d.slot]; return (it && ART[it.cat]) || (String(id).indexOf('wrap.') === 0 ? '🎁' : '🛍️'); }
  function short(t, n) { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function cityOnly(title) {
    var s = snapNow(), n = N(), h;
    if (s) return s;
    if (n) { h = n.open({ kick: 'NEON CITY', title: title }); h.body.appendChild(n.p('進到城裡之後才能使用。')); }
    return null;
  }
  function gearOfSnap(over) { var g = M.gear(); return over ? g.concat(over) : g; }

  // ================= mall.open 線上商城 =================
  function openMall(ctx) {
    ctx = isObj(ctx) ? ctx : {};
    if (!N() || !cityOnly('線上商城')) return;
    var arg = isObj(ctx.arg) ? ctx.arg : {};
    var S = { tab: /^(shop|cart|parcel|orders)$/.test(arg.tab) ? arg.tab : 'shop', grp: /^(carry|daily|food|city|furn)$/.test(arg.grp) ? arg.grp : 'carry', cat: '', more: 1, coupon: false, msg: '', bad: '' };
    var changed = false, n = N();
    var h = openSheet({ k: 'mall', kick: 'NEON SHOP', title: '線上商城', sub: '今天下單，明天早上到貨・只收霓幣', onClose: function () { done(ctx, changed); } });

    function tabs(x) {
      var cn = R.count(x.cart), pn = x.par.length;
      return n.chips([['shop', '逛商品'], ['cart', '購物車' + (cn ? '（' + cn + '）' : '')], ['parcel', '包裹' + (pn ? '（' + pn + '）' : '')], ['orders', '訂單']], S.tab, function (v) { S.tab = v; S.msg = ''; S.bad = ''; draw(); });
    }
    function cartLines(x) {
      var lines = [];
      Object.keys(R.cleanCart(x.cart)).forEach(function (id) { var it = item(id); if (it && !R.onlineWhy(id, it, defOf(id), shopSet())) lines.push({ id: id, n: x.cart[id], price: onlinePrice(id) }); });
      return lines;
    }
    function setCart(id, v) {
      var st = mst(), x = st.get();
      if (v > 0) x.cart[id] = Math.min(QTY_MAX, v); else delete x.cart[id];
      st.save(); changed = true;
    }
    function drawShop(x) {
      var all = onlineList(), cnt = {}, list, cats = [], shown;
      all.forEach(function (e) { cnt[e.grp] = (cnt[e.grp] || 0) + 1; });
      if (S.grp !== 'furn' && !cnt[S.grp]) S.grp = GROUPS.filter(function (g) { return cnt[g[0]]; }).map(function (g) { return g[0]; })[0] || 'furn';
      h.body.appendChild(sec('分類', '全城 ' + all.length + ' 樣商品'));
      h.body.appendChild(n.chips(GROUPS.filter(function (g) { return g[0] === 'furn' || cnt[g[0]]; }).map(function (g) { return [g[0], g[1]]; }), S.grp, function (v) { S.grp = v; S.cat = ''; S.more = 1; draw(); }));
      if (S.grp === 'furn') {
        h.body.appendChild(n.p('家具體積大，由住宅中心的家具目錄接單，一樣是隔天配送到家。'));
        h.body.appendChild(row({ k: 'furn', icon: '🛋️', title: '家具訂購目錄', sub: '沙發、床、書桌、燈具…', dis: !W.ui.has('furn.order'), why: SOON, run: function () { W.ui.open('furn.order', { arg: { from: 'mall' } }); } }));
        return;
      }
      list = all.filter(function (e) { return e.grp === S.grp; });
      list.forEach(function (e) { if (cats.indexOf(e.it.cat) < 0) cats.push(e.it.cat); });
      if (cats.length > 1) h.body.appendChild(n.chips([['', '全部']].concat(cats.map(function (c) { return [c, c]; })), S.cat, function (v) { S.cat = v; S.more = 1; draw(); }));
      if (S.cat) list = list.filter(function (e) { return e.it.cat === S.cat; });
      shown = list.slice(0, S.more * 30);
      shown.forEach(function (e) {
        var eff = e.def ? R.effText(e.def)[0] : '', inCart = x.cart[e.id] || 0;
        h.body.appendChild(row({ k: 'item', title: e.it.n + (inCart ? '（車裡 ' + inCart + '）' : ''), sub: e.it.cat + '・' + short(eff || e.it.desc || (e.it.use ? fxText(e.it.use) : '') || '城裡的店也買得到', 24), right: nc(e.price), run: function () { buySheet(e.id); } }));
      });
      if (!shown.length) h.body.appendChild(n.note('這一類現在沒有商品。'));
      if (list.length > shown.length) h.body.appendChild(row({ k: 'more', title: '再看 30 樣', sub: '還有 ' + (list.length - shown.length) + ' 樣', right: '⌄', run: function () { S.more++; draw(); } }));
      h.body.appendChild(n.note('線上價是基準價的 ' + ONLINE + ' 倍：比霓虹中心的店便宜，比舊巷、灰線貴一點。運費 ' + nc(SHIP) + '，商品滿 ' + nc(FREE) + ' 免運。現做的餐點不寄送。'));
    }
    function buySheet(id) {
      var it = item(id); if (!it) return;
      var s = snapNow(), x = mst().get(), d = defOf(id), price = onlinePrice(id), inCart = x.cart[id] || 0, kinds = Object.keys(R.cleanCart(x.cart)).length, qty = 1, room = QTY_MAX - inCart, kv = [], tot, why = '';
      var h2 = openSheet({ k: 'mall-item', kick: 'NEON SHOP', title: it.n, sub: it.cat });
      h2.body.appendChild(n.card({ art: artOf(id, it), title: it.n, state: '線上價 ' + nc(price), desc: it.desc || '' }));
      kv.push(['到貨', '明天早上（' + dateText(s.day + 1) + '）']);
      kv.push(['背包裡', '現在有 ' + (s.inv[id] || 0) + ' 個']);
      if (d) kv.push(['裝備', (SLOTN[d.slot] || '隨身') + '：' + R.effText(d).join('；')]);
      if (it.use) kv.push(['使用', fxText(it.use) || '可以使用']);
      kv.push(['保存', it.keep > 0 ? '到貨後可以放 ' + it.keep + ' 天' : '不會過期']);
      h2.body.appendChild(n.kv(kv));
      if (room <= 0) why = '這樣東西一張訂單最多 ' + QTY_MAX + ' 個';
      else if (!inCart && kinds >= LINE_MAX) why = '購物車最多放 ' + LINE_MAX + ' 種';
      tot = el('div', { class: 'nm-tot', 'data-k': 'sub' }, [el('span', { text: '小計' }), nc(price)]);
      if (!why) h2.body.appendChild(stepper(1, 1, room, function (v) { qty = v; tot.lastChild.textContent = nc(price * v); }));
      h2.body.appendChild(tot);
      h2.foot([btn('放進購物車', function () {
        setCart(id, inCart + qty);
        h2.close(); S.msg = '放進購物車了：' + it.n + ' ×' + qty; S.bad = ''; draw();
      }, { primary: true, dis: !!why, why: why, k: 'add' })]);
    }
    function drawCart(x) {
      var s = snapNow(), lines = cartLines(x), q, why = '', box;
      if (!lines.length) { h.body.appendChild(n.p('購物車是空的。到「逛商品」挑幾樣吧。')); return; }
      h.body.appendChild(sec('我的購物袋', lines.length + ' 種・共 ' + R.count(x.cart) + ' 件'));
      lines.forEach(function (l) {
        var it = item(l.id);
        h.body.appendChild(el('div', { class: 'nm-line', 'data-k': 'line' }, [
          el('div', { class: 't' }, [el('b', { text: it.n }), el('span', { text: nc(l.price) + ' × ' + l.n + '＝' + nc(l.price * l.n) })]),
          el('button', { type: 'button', 'aria-label': it.n + '少一個', text: '−', 'data-k': 'dec', onClick: function () { setCart(l.id, l.n - 1); S.msg = ''; S.bad = ''; draw(); } }),
          el('span', { class: 'q', text: String(l.n) }),
          el('button', { type: 'button', 'aria-label': it.n + '多一個', text: '＋', 'data-k': 'inc', disabled: l.n >= QTY_MAX, onClick: function () { if (l.n < QTY_MAX) { setCart(l.id, l.n + 1); S.msg = ''; S.bad = ''; draw(); } } })
        ]));
      });
      if (x.cp > 0) h.body.appendChild(n.chips([[false, '不用優惠券'], [true, '使用商城九折優惠券（有 ' + x.cp + ' 張）']], !!S.coupon, function (v) { S.coupon = v; draw(); }));
      else S.coupon = false;
      q = R.quote(lines, { coupon: S.coupon });
      h.body.appendChild(n.kv([['商品小計', nc(q.sub)], ['優惠折扣', '−' + nc(q.off)], ['運費', q.ship ? nc(q.ship) + '（滿 ' + nc(FREE) + ' 免運）' : '免運'], ['付款方式', '霓幣錢包（你有 ' + nc(s.coin) + '）'], ['到貨', '明天早上（' + dateText(s.day + 1) + '）送到背包；放不下會留在取貨櫃']]));
      h.body.appendChild(el('div', { class: 'nm-tot', 'data-k': 'total' }, [el('span', { text: '應付金額' }), nc(q.total)]));
      if (s.coin < q.total) why = '霓幣不夠，還差 ' + nc(q.total - s.coin);
      else if (x.par.length >= PAR_MAX) why = '取貨櫃滿了，先把包裹領走';
      box = el('div', { class: 'nm-btns' }, [
        btn('結帳付款 ' + nc(q.total), function () { checkout(); }, { primary: true, dis: !!why, why: why, k: 'pay' }),
        btn('清空購物車', function () { var st = mst(); st.get().cart = {}; st.save(); S.msg = '購物車清空了。'; S.bad = ''; draw(); }, { k: 'clear' })
      ]);
      h.body.appendChild(box);
      h.body.appendChild(n.note('每在線上累積消費 ' + nc(CP_EVERY) + ' 會送一張九折券（最多留 ' + CP_HOLD + ' 張，一次最多折 ' + nc(CP_MAX) + '）。目前累積 ' + nc(x.sp) + '。'));
    }
    function checkout() {
      var s = snapNow(), st = mst(), x = st.get(), lines = cartLines(x), q = R.quote(lines, { coupon: S.coupon && x.cp > 0 }), r, o, pr, got, L = lib();
      S.msg = ''; S.bad = '';
      if (!s || !lines.length) { S.bad = '購物車是空的。'; draw(); return; }
      if (x.par.length >= PAR_MAX) { S.bad = '取貨櫃滿了，先把待領的包裹領走。'; draw(); return; }
      // 先把訂單和包裹排好（還沒存檔），付款成功才存；付款沒過就整筆不算
      x.seq++;
      o = { id: 'N' + ('000' + x.seq).slice(-4), d: s.day, due: s.day + 1, l: lines.map(function (l) { return [l.id, l.n, l.price]; }), s: q.sub, o: q.off, f: q.ship, t: q.total, st: 0 };
      x.ord.unshift(o);
      pr = addParcels(x, { items: lines.map(function (l) { return [l.id, l.n]; }), day: s.day + 1, memo: 'NEON SHOP 訂單', src: 'mall', order: o.id }, s.day);
      if (!pr.ok) { st.drop(); S.bad = pr.err + '。'; draw(); return; }
      r = doPay(q.total, '網購 ' + q.n + ' 件', null, 'mall:order');
      if (!r.ok) { st.drop(); S.bad = '沒有結帳成功：' + r.err; draw(); return; }
      if (q.off > 0) x.cp = Math.max(0, x.cp - 1);
      got = R.couponsEarned(x.sp, x.sp + q.sub - q.off, x.cp);
      x.sp += q.sub - q.off; x.cp += got;
      x.cart = {}; S.coupon = false;
      trimMall(x); st.save(); changed = true;
      emit('buy', { venue: ONLINE_VENUE, lines: lines, total: q.total });
      emit('mall.order', { id: o.id, total: q.total, n: q.n, due: o.due });
      statInc('mall.orders'); statInc('mall.spent', q.total);
      lifeMemo('第一次在 NEON SHOP 網購，東西隔天早上送到。', 'mall.first.order');
      if (L && L.stat) try { L.stat.max('mall.order.max', q.total); } catch (e) {}
      S.tab = 'orders'; S.msg = '付款完成，' + dateText(o.due) + '早上到貨。' + (got ? '另外送你 ' + got + ' 張九折券。' : '');
      draw();
      receipt(o, pr.ok);
    }
    function statusText(o) { return o.st === 1 ? '已送達' : o.st === 2 ? '在取貨櫃待領' : '配送中，' + dateText(o.due) + '到'; }
    function receipt(o) {
      var h2 = openSheet({ k: 'mall-receipt', kick: 'NEON SHOP・電子收據', title: '訂單 ' + o.id, sub: dateText(o.d) + '下單' });
      o.l.forEach(function (l) { h2.body.appendChild(n.row({ title: nameOf(l[0]), sub: nc(l[2]) + ' × ' + l[1], right: nc(l[2] * l[1]), dis: true })); });
      h2.body.appendChild(n.kv([['商品小計', nc(o.s)], ['優惠折扣', '−' + nc(o.o)], ['運費', o.f ? nc(o.f) : '免運'], ['實付金額', nc(o.t)], ['狀態', statusText(o)]]));
      h2.body.appendChild(n.note('這筆支出已經記在錢包的帳本裡（網購）。'));
      h2.foot([btn('再買一次', function () {
        var st = mst(), x = st.get(), add = 0;
        o.l.forEach(function (l) { var it = item(l[0]); if (it && !R.onlineWhy(l[0], it, defOf(l[0]), shopSet()) && (has(x.cart, l[0]) || Object.keys(x.cart).length < LINE_MAX)) { x.cart[l[0]] = Math.min(QTY_MAX, (x.cart[l[0]] || 0) + l[1]); add++; } });
        st.save(); changed = true; h2.close(); S.tab = 'cart'; S.bad = ''; S.msg = add ? '同樣的東西放進購物車了。' : '這些東西現在買不到了。'; draw();
      }, { k: 'again' })]);
    }
    function drawParcels(x) {
      var s = snapNow(), way = x.par.filter(function (p) { return p.st === 0 && p.d > s.day; }), here = x.par.filter(function (p) { return p.st !== 0 || p.d <= s.day; });
      if (!x.par.length) { h.body.appendChild(n.p('現在沒有包裹。下單之後，東西會在隔天早上送到。')); return; }
      if (here.length) {
        h.body.appendChild(sec('在取貨櫃等你', here.length + ' 包'));
        here.forEach(function (p) {
          h.body.appendChild(row({ k: 'claim', icon: '📦', title: p.m + '・' + itemsText(p.it, 2), sub: p.w ? '上次放不下：' + p.w : '可以領了', right: '領取', once: true, run: function () {
            var r = M.claim(p.id);
            S.bad = r.ok ? '' : '還是放不下：' + r.err + '。先把背包裡同樣的東西用掉一些。'; S.msg = r.ok ? '領到了：' + itemsText(p.it) : ''; changed = true; draw();
          } }));
        });
      }
      if (way.length) {
        h.body.appendChild(sec('配送中', way.length + ' 包'));
        way.forEach(function (p) { h.body.appendChild(n.row({ icon: '🚚', title: p.m + '・' + itemsText(p.it, 2), sub: dateText(p.d) + '早上到', right: '', dis: true })); });
      }
      h.body.appendChild(n.note('包裹在你睡醒的那個早上送到背包。背包裡同一樣東西最多 999 個，放不下的會留在取貨櫃，隨時可以回來領。'));
    }
    function drawOrders(x) {
      if (!x.ord.length) { h.body.appendChild(n.p('還沒有訂單。')); return; }
      h.body.appendChild(sec('訂單紀錄', '最近 ' + x.ord.length + ' 筆'));
      x.ord.forEach(function (o) {
        h.body.appendChild(row({ k: 'order', title: '訂單 ' + o.id + '・' + nc(o.t), sub: dateText(o.d) + '・' + itemsText(o.l, 2), right: o.st === 1 ? '已送達' : o.st === 2 ? '待領' : '配送中', run: function () { receipt(o); } }));
      });
      h.body.appendChild(n.note('只留最近 ' + ORD_MAX + ' 筆訂單；每一筆付款都記在錢包的帳本。'));
    }
    function draw() {
      if (h.closed) return;
      var x = mst().get();
      h.clear();
      h.body.appendChild(tabs(x));
      msgBox(S).forEach(function (e) { h.body.appendChild(e); });
      if (S.tab === 'shop') drawShop(x); else if (S.tab === 'cart') drawCart(x); else if (S.tab === 'parcel') drawParcels(x); else drawOrders(x);
    }
    draw();
    // 全城的商品要把各區的資料包載進來才齊（載過的不會重載）
    var before = CATA() ? Object.keys(CATA().items).length : 0;
    W.loadAll().then(function () { SHOPSET = null; if (!h.closed && CATA() && Object.keys(CATA().items).length !== before && S.tab === 'shop') draw(); }, function () {});
  }

  // ================= mall.sell 二手出售與回收 =================
  function openSell(ctx) {
    ctx = isObj(ctx) ? ctx : {};
    if (!N() || !cityOnly('二手出售')) return;
    var arg = isObj(ctx.arg) ? ctx.arg : {}, vid = venueId(ctx), n = N(), changed = false;
    var S = { tab: arg.mode === 'recycle' ? 'recycle' : arg.mode === 'list' ? 'list' : arg.mode === 'mine' ? 'mine' : vid ? 'now' : 'list', msg: '', bad: '' };
    var h = openSheet({ k: 'sell', kick: 'SECOND HAND', title: '二手出售', sub: vid ? '賣給店家、上架寄賣，或拿去回收' : '用手機上架寄賣；要當場賣掉請到二手店', onClose: function () { done(ctx, changed); } });

    function ownedList(whyFn) {
      var s = snapNow(), set = shopSet(), okList = [], noList = [];
      Object.keys(s.inv || {}).forEach(function (id) {
        var have = s.inv[id], it = item(id), d = defOf(id), why;
        if (!(have > 0)) return;
        why = whyFn(id, it, d, set);
        (why ? noList : okList).push({ id: id, it: it, def: d, have: have, why: why });
      });
      okList.sort(function (a, b) { return b.it.p - a.it.p; });
      return { ok: okList, no: noList };
    }
    function equippedMark(id) { return listIds(gst().get()).indexOf(id) >= 0 ? '・裝備中' : ''; }
    function refused(no) {
      if (!no.length) return;
      h.body.appendChild(sec('這些不收', no.length + ' 樣'));
      no.slice(0, 6).forEach(function (e) { h.body.appendChild(n.row({ title: (e.it ? e.it.n : e.id) + ' ×' + e.have, dis: true, why: e.why, right: '' })); });
      if (no.length > 6) h.body.appendChild(n.note('…還有 ' + (no.length - 6) + ' 樣也不收（吃的喝的、太便宜的、不是店裡買得到的）。'));
    }
    function drawNow() {
      var s = snapNow(), x = mst().get(), L, left = R.dayLeft(x.sold, s.day, SELL_DAY);
      if (!vid) {
        h.body.appendChild(n.p('要當場賣掉、馬上拿到錢，得把東西帶到店裡：舊巷的二手商店，或任何一間「隨身小舖」服務角的二手寄賣櫃。'));
        h.body.appendChild(n.note('用手機可以先「上架寄賣」，價錢比較好，只是要等一到三天。'));
        return;
      }
      L = ownedList(R.sellWhy);
      h.body.appendChild(sec('賣給店家', '今天還收 ' + left + ' 件'));
      if (!L.ok.length) h.body.appendChild(n.p('背包裡沒有店家會收的東西。'));
      L.ok.forEach(function (e) {
        var u = unitOf(e, 'now', '', 1);
        h.body.appendChild(row({ k: 'sell-now', title: e.it.n + ' ×' + e.have, sub: '店家出價 ' + nc(u) + '／個' + equippedMark(e.id), right: '›', dis: left <= 0 || u <= 0, why: u <= 0 ? '店家出不了價' : '店家今天收滿了，明天再來', run: function () { sellSheet(e, 'now'); } }));
      });
      refused(L.no);
      h.body.appendChild(n.note('店家當場付錢，出價大約是基準價的 ' + Math.round(INSTANT * 100) + '%；用過的東西再打折。每天最多收 ' + SELL_DAY + ' 件。'));
    }
    function drawList() {
      var x = mst().get(), L = ownedList(R.sellWhy), full = x.lst.length >= LST_MAX;
      h.body.appendChild(sec('上架寄賣', '架上 ' + x.lst.length + '／' + LST_MAX + ' 格'));
      if (!L.ok.length) h.body.appendChild(n.p('背包裡沒有可以寄賣的東西。'));
      L.ok.forEach(function (e) {
        var u = unitOf(e, 'list', 'fair', 1);
        h.body.appendChild(row({ k: 'sell-list', title: e.it.n + ' ×' + e.have, sub: '一般價 ' + nc(u) + '／個' + equippedMark(e.id), right: '›', dis: full || u <= 0, why: u <= 0 ? '定不出價錢' : '寄賣格滿了，等賣掉或先下架一格', run: function () { sellSheet(e, 'list'); } }));
      });
      refused(L.no);
      h.body.appendChild(n.note('上架之後東西先交給寄賣櫃。每過一天看一次有沒有人買；賣掉收 ' + Math.round(FEE * 100) + '% 手續費，' + LIST_DAYS + ' 天沒賣掉會退回給你。'));
    }
    function unitOf(e, mode, tier, qty) {
      var c = condFor(e.id, e.have, qty), m = sellMod(e.it), mb = lowBuy(e.id);
      return mode === 'now' ? R.instantUnit(e.it.p, m, c, mb) : R.listUnit(e.it.p, tier, m, c, mb);
    }
    function sellSheet(e, mode) {
      var s = snapNow(), x = mst().get(), tier = 'fair', qty = 1, max, h2;
      max = mode === 'now' ? Math.min(e.have, QTY_MAX, R.dayLeft(x.sold, s.day, SELL_DAY)) : Math.min(e.have, LST_QTY);
      h2 = openSheet({ k: 'sell-item', kick: 'SECOND HAND', title: e.it.n, sub: mode === 'now' ? '賣給店家' : '上架寄賣' });
      function body() {
        var u = unitOf(e, mode, tier, qty), amt = u * qty, fee = mode === 'now' ? 0 : R.fee(amt), worn = condFor(e.id, e.have, qty) < 1, kv;
        h2.clear();
        h2.body.appendChild(n.card({ art: artOf(e.id, e.it), title: e.it.n, state: '背包裡有 ' + e.have + ' 個', desc: e.it.desc || '' }));
        if (mode === 'list') {
          h2.body.appendChild(sec('定價'));
          h2.body.appendChild(n.chips(Object.keys(TIERS).map(function (k) { return [k, TIERS[k].n + ' ' + nc(unitOf(e, 'list', k, qty))]; }), tier, function (v) { tier = v; body(); }));
          h2.body.appendChild(n.note(TIERS[tier].d + '。'));
        }
        h2.body.appendChild(sec('數量', '最多 ' + max + ' 個'));
        h2.body.appendChild(stepper(qty, 1, Math.max(1, max), function (v) { qty = v; body(); }));
        kv = n.kv(mode === 'now'
          ? [['交出去', e.it.n + ' ×' + qty], ['店家出價', nc(u) + '／個' + (worn ? '（含用過的，打折）' : '')], ['拿到', nc(amt) + '（當場入帳）'], ['花時間', SELL_MIN + ' 分鐘']]
          : [['交出去', e.it.n + ' ×' + qty + '（先放寄賣櫃）'], ['定價', nc(u) + '／個' + (worn ? '（含用過的，打折）' : '')], ['賣掉會拿到', nc(amt - fee) + '（已扣手續費 ' + nc(fee) + '）'], ['等多久', '一到 ' + LIST_DAYS + ' 天；沒賣掉會退回'], ['花時間', SELL_MIN + ' 分鐘']]);
        kv.setAttribute('data-k', 'sell-info');
        h2.body.appendChild(kv);
        h2.foot([btn(mode === 'now' ? '賣掉，拿 ' + nc(amt) : '上架 ' + qty + ' 個', function () { if (mode === 'now') sellNow(e, qty, h2); else listNow(e, qty, tier, h2); }, { primary: true, dis: max < 1 || u <= 0, why: '現在賣不了', k: 'confirm' })]);
      }
      body();
    }
    function invFx(id, d) { var o = {}; o[id] = d; return o; }
    function fresh(e) { var s = snapNow(); e.have = (s && s.inv[e.id]) || 0; return e.have; }
    function sellNow(e, qty, h2) {
      var s = snapNow(), st = mst(), x = st.get(), u, amt, r;
      S.msg = ''; S.bad = '';
      h2.close();
      if (!vid) { S.bad = '要到店裡才能當場賣。'; draw(); return; }
      if (fresh(e) < qty || qty < 1 || R.sellWhy(e.id, e.it, e.def, shopSet())) { S.bad = '背包裡沒有這麼多。'; draw(); return; }
      if (qty > R.dayLeft(x.sold, s.day, SELL_DAY)) { S.bad = '店家今天收不了這麼多。'; draw(); return; }
      u = unitOf(e, 'now', '', qty); amt = u * qty;
      if (u <= 0) { S.bad = '店家出不了價。'; draw(); return; }
      r = doEarn(amt, '二手賣出：' + e.it.n + ' ×' + qty, { inv: invFx(e.id, -qty), min: SELL_MIN }, 'mall:sell');
      if (!r.ok) { S.bad = '沒有賣成：' + r.err; draw(); return; }
      x.sold = [s.day, (x.sold[0] === s.day ? x.sold[1] : 0) + qty];
      x.hist.unshift({ k: 'n', it: e.id, n: qty, a: amt, d: s.day });
      trimMall(x); st.save(); changed = true;
      afterGone();
      emit('mall.sold', { id: e.id, n: qty, amt: amt, how: 'shop' }); statInc('mall.sold', qty);
      logLine('你把' + e.it.n + '交給店家，收下 ' + nc(amt) + '。', 'act');
      S.msg = '賣掉了：' + e.it.n + ' ×' + qty + '，入帳 ' + nc(amt) + '。'; draw();
    }
    function listNow(e, qty, tier, h2) {
      var s = snapNow(), st = mst(), x = st.get(), u, r;
      S.msg = ''; S.bad = '';
      h2.close();
      if (!has(TIERS, tier)) tier = 'fair';
      if (x.lst.length >= LST_MAX) { S.bad = '寄賣格滿了。'; draw(); return; }
      if (fresh(e) < qty || qty < 1 || qty > LST_QTY || R.sellWhy(e.id, e.it, e.def, shopSet())) { S.bad = '這樣沒辦法上架。'; draw(); return; }
      u = unitOf(e, 'list', tier, qty);
      if (u <= 0) { S.bad = '定不出價錢。'; draw(); return; }
      r = doApply({ inv: invFx(e.id, -qty), min: SELL_MIN }, '', 'mall:list');
      if (!r.ok) { S.bad = '沒有上架成功：' + r.err; draw(); return; }
      x.seq++;
      x.lst.push({ id: 'L' + x.seq, it: e.id, n: qty, u: u, t: tier, d: s.day, ld: s.day });
      st.save(); changed = true;
      syncGear();
      emit('mall.listed', { id: e.id, n: qty, unit: u, tier: tier });
      S.tab = 'mine'; S.msg = '上架了：' + e.it.n + ' ×' + qty + '，每個 ' + nc(u) + '。睡一覺之後看看有沒有人買。'; draw();
    }
    // 東西離開背包之後：身上的裝備同步、不在手上的耐用度紀錄清掉
    function afterGone() { var s = snapNow(), gs = gst(), g = gs.get(), a, b2; if (!s) return; a = R.sync(g, s.inv, defOf, known).ch; b2 = pruneDur(g, s.inv, mst().get()); if (a || b2) gs.save(); }
    function drawMine() {
      var s = snapNow(), x = mst().get();
      h.body.appendChild(sec('寄賣中', x.lst.length + '／' + LST_MAX + ' 格'));
      if (!x.lst.length) h.body.appendChild(n.p('現在沒有寄賣中的東西。'));
      x.lst.forEach(function (l) {
        var amt = l.u * l.n;
        h.body.appendChild(row({ k: 'listing', icon: '🏷️', title: nameOf(l.it) + ' ×' + l.n, sub: TIERS[l.t].n + ' ' + nc(l.u) + '／個・第 ' + Math.max(0, s.day - l.d) + ' 天・賣掉拿 ' + nc(amt - R.fee(amt)), right: '下架', run: function () { unlist(l); } }));
      });
      h.body.appendChild(sec('最近的紀錄', x.hist.length ? '' : '還沒有'));
      x.hist.forEach(function (r) {
        h.body.appendChild(n.row({ title: nameOf(r.it) + ' ×' + r.n, sub: dateText(r.d) + '・' + (r.k === 's' ? '寄賣成交' : r.k === 'n' ? '賣給店家' : r.k === 'c' ? '回收' : '沒賣掉，退回'), right: r.a ? '+' + nc(r.a) : '—', dis: true }));
      });
    }
    function unlist(l) {
      var st = mst(), x = st.get(), i = x.lst.indexOf(l), r;
      S.msg = ''; S.bad = '';
      if (i < 0) { draw(); return; }
      r = doApply({ inv: invFx(l.it, l.n) }, '', 'mall:unlist');
      if (!r.ok) { S.bad = '拿不回來：' + r.err; draw(); return; }
      x.lst.splice(i, 1); st.save(); changed = true;
      S.msg = '下架了，' + nameOf(l.it) + ' ×' + l.n + ' 回到背包。'; draw();
    }
    function drawRecycle() {
      var s = snapNow(), x = mst().get(), L = ownedList(R.recycleWhy), left = R.dayLeft(x.rec, s.day, REC_DAY);
      h.body.appendChild(sec('回收', '今天還能回收 ' + left + ' 件'));
      if (!L.ok.length) h.body.appendChild(n.p('背包裡沒有可以回收的東西。'));
      L.ok.forEach(function (e) {
        var u = R.recycleUnit(e.it.p);
        h.body.appendChild(row({ k: 'recycle', icon: '♻️', title: e.it.n + ' ×' + e.have, sub: '回收金 ' + nc(u) + '／個' + equippedMark(e.id), right: '回收 1 個', dis: left <= 0, why: '今天回收滿了，明天再來', run: function () { recycle(e); } }));
      });
      h.body.appendChild(n.note('回收金是基準價的 ' + Math.round(RECYCLE * 100) + '%，磨損、用完的東西也收。想賣好一點的價錢，用「賣給店家」或「上架寄賣」。'));
    }
    function recycle(e) {
      var s = snapNow(), st = mst(), x = st.get(), u = R.recycleUnit(e.it.p), r;
      S.msg = ''; S.bad = '';
      if (R.dayLeft(x.rec, s.day, REC_DAY) < 1 || R.recycleWhy(e.id, e.it, e.def) || !(s.inv[e.id] > 0)) { draw(); return; }
      r = doEarn(u, '回收：' + e.it.n, { inv: invFx(e.id, -1) }, 'mall:recycle');
      if (!r.ok) { S.bad = '沒有回收成功：' + r.err; draw(); return; }
      x.rec = [s.day, (x.rec[0] === s.day ? x.rec[1] : 0) + 1];
      x.hist.unshift({ k: 'c', it: e.id, n: 1, a: u, d: s.day });
      trimMall(x); st.save(); changed = true;
      afterGone();
      emit('mall.recycle', { id: e.id, n: 1, amt: u }); statInc('mall.recycled', 1);
      S.msg = '回收了一個' + e.it.n + '，拿到 ' + nc(u) + '。'; draw();
    }
    function draw() {
      if (h.closed) return;
      var x = mst().get();
      h.clear();
      h.body.appendChild(n.chips([['now', '賣給店家'], ['list', '上架寄賣'], ['mine', '我的寄賣' + (x.lst.length ? '（' + x.lst.length + '）' : '')], ['recycle', '回收']], S.tab, function (v) { S.tab = v; S.msg = ''; S.bad = ''; draw(); }));
      msgBox(S).forEach(function (e) { h.body.appendChild(e); });
      if (S.tab === 'now') drawNow(); else if (S.tab === 'list') drawList(); else if (S.tab === 'mine') drawMine(); else drawRecycle();
    }
    draw();
  }

  // ================= gift.wrap 禮物包裝 =================
  function openWrap(ctx) {
    ctx = isObj(ctx) ? ctx : {};
    if (!N() || !cityOnly('禮物包裝')) return;
    var vid = venueId(ctx), n = N(), changed = false;
    var S = { id: '', paper: 'kraft', ribbon: 'cream', card: '', msg: MSGS[0], own: '', bad: '', ok: '' };
    var h = openSheet({ k: 'wrap', kick: 'GIFT WRAP', title: '禮物包裝', sub: '選包裝紙、緞帶和卡片，把心意包起來', onClose: function () { done(ctx, changed); } });

    function wrappable() {
      var s = snapNow(), a = [];
      Object.keys(s.inv || {}).forEach(function (id) { var it = item(id), d = defOf(id); if (s.inv[id] > 0 && !R.wrapWhy(id, it, d)) a.push({ id: id, it: it, have: s.inv[id] }); });
      a.sort(function (x, y) { var gx = x.it.cat === '禮物' ? 0 : 1, gy = y.it.cat === '禮物' ? 0 : 1; return gx - gy || y.it.p - x.it.p; });
      return a;
    }
    function wrapped() { var s = snapNow(), a = []; Object.keys(s.inv || {}).forEach(function (id) { if (s.inv[id] > 0 && R.innerOf(id)) a.push({ id: id, have: s.inv[id] }); }); return a; }
    function msgText() { return S.card ? (R.cleanMsg(S.own) || S.msg) : ''; }
    function bonusText() { return '送禮加成：×' + R.giftBonus([S.paper, S.ribbon, S.card, msgText()]) + (S.card ? '' : '（放卡片會更高）'); }
    function draw() {
      if (h.closed) return;
      var s = snapNow(), list = wrappable(), done2 = wrapped(), it = S.id ? item(S.id) : null, cost, why = '', inp, prev, bonus, chk;
      function live() { S.own = inp.value; prev.textContent = msgText(); if (bonus) bonus.textContent = bonusText(); }
      if (S.id && !(s.inv[S.id] > 0)) { S.id = ''; it = null; }
      h.clear();
      msgBox({ bad: S.bad, msg: S.ok }).forEach(function (e) { h.body.appendChild(e); });
      if (done2.length) {
        h.body.appendChild(sec('包好的禮物', done2.length + ' 種'));
        done2.forEach(function (e) { h.body.appendChild(row({ k: 'gift', icon: '🎁', title: nameOf(e.id) + ' ×' + e.have, sub: '看卡片、當面送出去，或拆開', run: function () { giftSheet(e.id); } })); });
      }
      h.body.appendChild(sec('1 要包哪一樣', it ? '' : '背包裡有 ' + list.length + ' 樣可以包'));
      if (it) {
        h.body.appendChild(row({ k: 'picked', icon: artOf(S.id, it), title: it.n, sub: '背包裡有 ' + s.inv[S.id] + ' 個・點一下換別樣', right: '換', run: function () { S.id = ''; S.bad = ''; S.ok = ''; draw(); } }));
      } else {
        if (!list.length) h.body.appendChild(n.p('背包裡沒有適合包起來的東西。先去買一樣想送的禮物吧。'));
        list.slice(0, 30).forEach(function (e) { h.body.appendChild(row({ k: 'pick', icon: artOf(e.id, e.it), title: e.it.n + ' ×' + e.have, sub: e.it.cat, right: '選這個', run: function () { S.id = e.id; S.bad = ''; S.ok = ''; draw(); } })); });
        return;
      }
      h.body.appendChild(sec('2 包裝紙'));
      h.body.appendChild(n.chips(PAPERS.map(function (p) { return [p[0], p[1] + ' ' + p[2]]; }), S.paper, function (v) { S.paper = v; draw(); }));
      h.body.appendChild(sec('3 緞帶'));
      h.body.appendChild(n.chips(RIBBONS.map(function (p) { return [p[0], p[1] + ' ' + p[2]]; }), S.ribbon, function (v) { S.ribbon = v; draw(); }));
      h.body.appendChild(sec('4 卡片'));
      h.body.appendChild(n.chips(CARDS.map(function (p) { return [p[0], p[1] + (p[2] ? ' ' + p[2] : '')]; }), S.card, function (v) { S.card = v; draw(); }));
      if (S.card) {
        h.body.appendChild(n.chips(MSGS.map(function (m, i) { return [m, '留言 ' + (i + 1)]; }), S.msg, function (v) { S.msg = v; S.own = ''; draw(); }));
        inp = el('input', { class: 'nm-in', type: 'text', maxlength: '40', placeholder: '或自己寫一句（40 字以內）', 'aria-label': '自己寫卡片留言', 'data-k': 'own', value: S.own });
        inp.value = S.own;
        inp.addEventListener('input', live);
        inp.addEventListener('change', live);
        h.body.appendChild(inp);
        prev = el('div', { class: 'nm-card', 'data-k': 'card-text', text: msgText() });
        h.body.appendChild(prev);
      }
      cost = R.wrapCost(S.paper, S.ribbon, S.card);
      h.body.appendChild(sec('5 確認'));
      h.body.appendChild(el('div', { class: 'nm-doll' }, [figure(R.giftSvg(S.paper, S.ribbon, S.card), 'gift'), el('div', { class: 'info' }, [
        el('b', { text: '包裝好的' + it.n }),
        el('p', { text: '交出去：' + it.n + ' ×1' }),
        el('p', { text: '花費：' + nc(cost) + '、' + WRAP_MIN + ' 分鐘' }),
        (bonus = el('p', { 'data-k': 'bonus', text: bonusText() }))
      ])]));
      if (s.coin < cost) why = '霓幣不夠，還差 ' + nc(cost - s.coin);
      else if (!R.wrapId(S.id)) why = '這樣東西包不起來';
      else { chk = W.can({ min: WRAP_MIN }); if (!chk.ok) why = chk.err; }
      h.foot([btn('包起來（' + nc(cost) + '）', function () { wrapNow(); }, { primary: true, dis: !!why, why: why, k: 'wrap' })]);
    }
    function wrapNow() {
      var s = snapNow(), it = item(S.id), wid = R.wrapId(S.id), cost = R.wrapCost(S.paper, S.ribbon, S.card), fx = { inv: {}, min: WRAP_MIN }, r, st, x, rec;
      S.bad = ''; S.ok = '';
      if (!s || !it || !wid || cost < 0 || R.wrapWhy(S.id, it, defOf(S.id))) { S.bad = '這樣東西現在包不了。'; draw(); return; }
      if (!regWrap(S.id)) { S.bad = '這樣東西現在包不了。'; draw(); return; }
      fx.inv[S.id] = -1; fx.inv[wid] = 1;
      r = doPay(cost, '禮物包裝：' + it.n, fx, 'mall:wrap');
      if (!r.ok) { S.bad = '沒有包成：' + r.err; draw(); return; }
      st = mst(); x = st.get();
      rec = [S.paper, S.ribbon, S.card, msgText()];
      if (!Array.isArray(x.wr[S.id])) x.wr[S.id] = [];
      x.wr[S.id].push(rec);
      trimMall(x); st.save(); changed = true;
      syncGear();
      emit('mall.wrap', { id: wid, inner: S.id, bonus: R.giftBonus(rec) }); statInc('mall.wraps');
      logLine('你把' + it.n + '包好，繫上緞帶' + (S.card ? '，在卡片上寫了一句話' : '') + '。', 'act');
      S.ok = '包好了：' + nameOf(wid) + '。'; S.id = ''; S.own = '';
      draw();
    }
    function giftSheet(wid) {
      var info = M.giftInfo(wid), s = snapNow(), NP = G.NeonNPC, people = [], h2, x = mst().get();
      if (!info || !s) return;
      h2 = openSheet({ k: 'gift', kick: 'GIFT', title: nameOf(wid), sub: '送禮加成 ×' + info.bonus });
      h2.body.appendChild(el('div', { class: 'nm-doll' }, [figure(R.giftSvg(info.paper, info.ribbon, info.card), 'gift'), el('div', { class: 'info' }, [
        el('b', { text: '裡面是：' + info.n }),
        el('p', { text: '包裝紙：' + (byKey(PAPERS, info.paper) || PAPERS[0])[1] }),
        el('p', { text: '緞帶：' + (byKey(RIBBONS, info.ribbon) || RIBBONS[0])[1] }),
        el('p', { text: info.card ? '附了一張' + (byKey(CARDS, info.card) || CARDS[1])[1] : '沒有放卡片' })
      ])]));
      if (info.msg) h2.body.appendChild(el('div', { class: 'nm-card', text: info.msg }));
      h2.body.appendChild(sec('當面送出去'));
      if (!NP || typeof NP.at !== 'function' || typeof NP.bump !== 'function') h2.body.appendChild(n.row({ title: '送給在場的人', dis: true, why: SOON, right: '' }));
      else if (!vid) h2.body.appendChild(n.note('禮物要當面送：走進對方在的場所，在那裡的包裝台或對方的名片上送出去。'));
      else {
        try { people = (NP.at(vid, s) || []).filter(function (p) { var rel = typeof NP.rel === 'function' ? NP.rel(p.id) : null; return p && p.id && p.adult !== false && (!rel || rel.met); }); } catch (e) { people = []; }
        if (!people.length) h2.body.appendChild(n.note('這裡現在沒有你認識的人。先打個招呼認識一下，或換個時間再來。'));
        people.slice(0, 8).forEach(function (p) {
          var last = x.gv[p.id] || 0, wait = last > 0 && s.day - last < GIFT_GAP;
          h2.body.appendChild(row({ k: 'give', icon: '🤝', title: '送給' + p.n, sub: p.job || '', right: '送出', once: true, dis: wait, why: '前幾天才送過禮物，過幾天再送比較自然', run: function () { give(wid, p, h2); } }));
        });
      }
      h2.body.appendChild(sec('不送了'));
      h2.body.appendChild(row({ k: 'unwrap', icon: '📦', title: '拆開包裝', sub: '拿回裡面的' + info.n + '；包裝費不退', right: '拆開', once: true, run: function () { unwrap(wid, h2); } }));
    }
    function give(wid, p, h2) {
      var s = snapNow(), NP = G.NeonNPC, info = M.giftInfo(wid), it = item(info.inner), fx = { inv: {}, min: 5, mood: 3 }, r, st, x, b;
      S.bad = ''; S.ok = '';
      fx.inv[wid] = -1;
      r = doApply(fx, '', 'mall:gift');
      if (!r.ok) { S.bad = '沒有送成：' + r.err; h2.close(); draw(); return; }
      b = R.giftBump(it ? it.p : 0, info.bonus);
      try { NP.bump(p.id, b, '收到包裝好的禮物'); if (typeof NP.remember === 'function') NP.remember(p.id, '收到你包裝好的' + info.n); } catch (e) {}
      st = mst(); x = st.get();
      x.gv[p.id] = s.day;
      if (Array.isArray(x.wr[info.inner])) x.wr[info.inner].pop();
      trimMall(x); st.save(); changed = true;
      emit('mall.gift', { npc: p.id, id: wid, inner: info.inner, bonus: info.bonus }); statInc('mall.gifts');
      logLine(p.n + '收下了你包裝好的' + info.n + (info.msg ? '，看了卡片笑了一下。' : '，說了聲謝謝。'), 'npc');
      h2.close(); S.ok = p.n + '收下了禮物' + (info.msg ? '，讀了卡片，笑得很開心。' : '，跟你說了謝謝。'); draw();
    }
    function unwrap(wid, h2) {
      var inner = R.innerOf(wid), fx = { inv: {}, min: 2 }, r, st, x;
      S.bad = ''; S.ok = '';
      fx.inv[wid] = -1; fx.inv[inner] = 1;
      r = doApply(fx, '', 'mall:unwrap');
      if (!r.ok) { S.bad = '沒有拆成：' + r.err; h2.close(); draw(); return; }
      st = mst(); x = st.get();
      if (Array.isArray(x.wr[inner])) x.wr[inner].pop();
      trimMall(x); st.save(); changed = true;
      h2.close(); S.ok = '拆開了，' + nameOf(inner) + '回到背包。'; draw();
    }
    draw();
  }

  // ================= fit.room 試衣間 =================
  function openFit(ctx) {
    ctx = isObj(ctx) ? ctx : {};
    if (!N()) return;
    var s0 = cityOnly('試衣間'); if (!s0) return;
    var vid = venueId(ctx), n = N(), changed = false, H = W.H;
    var S = { o: s0.av.outfit | 0, a: s0.av.acc | 0, msg: '', bad: '' };
    var h = openSheet({ k: 'fit', kick: 'FITTING ROOM', title: '試衣間', sub: '試穿、搭配，喜歡就換上；也可以先存成穿搭方案', onClose: function () { done(ctx, changed); } });
    function opts() { var o = null; try { o = H.avOpts(); } catch (e) { o = null; } return isObj(o) && Array.isArray(o.outfit) && Array.isArray(o.acc) ? o : { outfit: [], acc: [] }; }
    function draw() {
      if (h.closed) return;
      var s = snapNow(), O = opts(), gs = gst(), g = gs.get(), av = cp(s.av), same, canWear = !!vid || !!s.atHome, why = '', gear = M.gear(), chk;
      S.o = clamp(S.o, 0, Math.max(0, O.outfit.length - 1)); S.a = clamp(S.a, 0, Math.max(0, O.acc.length - 1));
      av.outfit = S.o; av.acc = S.a;
      same = s.av.outfit === S.o && s.av.acc === S.a;
      h.clear();
      msgBox(S).forEach(function (e) { h.body.appendChild(e); });
      h.body.appendChild(el('div', { class: 'nm-doll' }, [figure(R.doll(av, gear)), el('div', { class: 'info', 'data-k': 'fit-info' }, [
        el('b', { text: same ? '現在穿的' : '試穿中' }),
        el('p', { text: '服裝：' + (O.outfit[S.o] || '—') }),
        el('p', { text: '配件：' + (O.acc[S.a] || '—') }),
        el('p', { text: '隨身裝備：' + (gear.filter(function (x) { return x.slot !== 'carry'; }).map(function (x) { return x.n; }).join('、') || '沒有') })
      ])]));
      h.body.appendChild(sec('服裝', '現在：' + (O.outfit[s.av.outfit] || '—')));
      h.body.appendChild(n.chips(O.outfit.map(function (t, i) { return [i, t]; }), S.o, function (v) { S.o = v; S.msg = ''; S.bad = ''; draw(); }));
      h.body.appendChild(sec('配件', '現在：' + (O.acc[s.av.acc] || '—')));
      h.body.appendChild(n.chips(O.acc.map(function (t, i) { return [i, t]; }), S.a, function (v) { S.a = v; S.msg = ''; S.bad = ''; draw(); }));
      if (same) why = '已經穿在身上了';
      else if (!canWear) why = '要到試衣間或回家才能換';
      else { chk = W.can({ min: FIT_MIN }); if (!chk.ok) why = chk.err; }
      h.body.appendChild(el('div', { class: 'nm-btns' }, [
        btn('換上這一套（' + FIT_MIN + ' 分鐘）', function () { wear(); }, { primary: true, dis: !!why, why: why, k: 'wear' }),
        btn('存成穿搭方案', function () { saveLook(); }, { dis: g.looks.length >= LOOK_MAX, why: '最多存 ' + LOOK_MAX + ' 套，先刪掉一套', k: 'save-look' }),
        btn('整理隨身裝備', function () { openGear({ venue: ctx.venue, done: function (ch) { if (ch) changed = true; draw(); } }); }, { once: false, k: 'to-gear' })
      ]));
      h.body.appendChild(sec('穿搭方案', g.looks.length + '／' + LOOK_MAX));
      if (!g.looks.length) h.body.appendChild(n.note('還沒有存過。試到喜歡的搭配可以先存起來，之後一點就能叫出來。'));
      g.looks.forEach(function (L, i) {
        h.body.appendChild(el('div', { class: 'nm-line', 'data-k': 'look' }, [
          el('div', { class: 't' }, [el('b', { text: L.n }), el('span', { text: (O.outfit[L.o] || '—') + '＋' + (O.acc[L.a] || '—') })]),
          el('button', { type: 'button', 'aria-label': '試穿' + L.n, text: '👁', 'data-k': 'look-try', onClick: function () { S.o = L.o; S.a = L.a; S.msg = '叫出「' + L.n + '」了，喜歡就按「換上這一套」。'; S.bad = ''; draw(); } }),
          el('button', { type: 'button', 'aria-label': '刪掉' + L.n, text: '×', 'data-k': 'look-del', onClick: function () { var st = gst(), gg = st.get(); gg.looks.splice(i, 1); st.save(); changed = true; S.msg = '刪掉了「' + L.n + '」。'; S.bad = ''; draw(); } })
        ]));
      });
      if (!canWear) h.body.appendChild(n.note('現在不在試衣間：可以看、可以存方案；要真的換裝，請到服飾店或隨身小舖的試衣間，或回家再換。'));
    }
    function wear() {
      var s = snapNow(), O = opts(), r, a;
      S.msg = ''; S.bad = '';
      if (!s || !(vid || s.atHome) || S.o < 0 || S.o >= O.outfit.length || S.a < 0 || S.a >= O.acc.length) { S.bad = '現在不能換。'; draw(); return; }
      r = doApply({ min: FIT_MIN }, '', 'mall:fit');
      if (!r.ok) { S.bad = '沒有換成：' + r.err; draw(); return; }
      a = H.setAvatar({ outfit: S.o, acc: S.a });
      if (!a || !a.ok) { S.bad = '沒有換成：' + ((a && a.err) || ''); draw(); return; }
      changed = true;
      emit('mall.fit', { outfit: S.o, acc: S.a }); statInc('mall.fits');
      logLine('你在試衣間換上了' + (O.outfit[S.o] || '新衣服') + '，照了照鏡子。', 'act');
      S.msg = '換好了：' + (O.outfit[S.o] || '') + '＋' + (O.acc[S.a] || '') + '。'; draw();
    }
    function saveLook() {
      var st = gst(), g = st.get(), O = opts();
      S.msg = ''; S.bad = '';
      if (g.looks.length >= LOOK_MAX) { S.bad = '最多存 ' + LOOK_MAX + ' 套。'; draw(); return; }
      if (g.looks.some(function (L) { return L.o === S.o && L.a === S.a; })) { S.bad = '這一套已經存過了。'; draw(); return; }
      g.looks.push({ n: short((O.outfit[S.o] || '穿搭') + '・' + (O.acc[S.a] || ''), 14), o: S.o, a: S.a });
      st.save(); changed = true;
      S.msg = '存好了。'; draw();
    }
    draw();
  }

  // ================= gear.open 隨身裝備 =================
  function openGear(ctx) {
    ctx = isObj(ctx) ? ctx : {};
    if (!N() || !cityOnly('隨身裝備')) return;
    var arg = isObj(ctx.arg) ? ctx.arg : {}, vid = venueId(ctx), n = N(), changed = false;
    var repairHere = !!vid && (arg.mode === 'repair' || vid === SHOP);
    var S = { msg: '', bad: '' };
    var h = openSheet({ k: 'gear', kick: 'NEON CARRY', title: arg.mode === 'repair' ? '修理台' : '隨身裝備', sub: arg.mode === 'repair' ? '磨損的東西拿來這裡修' : '穿戴的、放包裡的，都會跟著你出門', onClose: function () { done(ctx, changed); } });

    function owned(slot) { var s = snapNow(); return Object.keys(s.inv || {}).filter(function (id) { var d = defOf(id); return s.inv[id] > 0 && d && d.slot === slot && !d.basic; }); }
    function durText(g, id) { var d = defOf(id), v = R.durOf(g, d, id); return v == null ? '' : v <= 0 ? (d.cons ? '用完了' : '磨損了') : '耐用 ' + v + '／' + d.dur; }
    function effShort(id) { var d = defOf(id), a = R.effText(d); return short(a[0] || '', 26); }
    function save(g) { gst().save(); changed = true; }
    function kitRow(s) {
      var t = gearTable(), ids = Object.keys(t).filter(function (id) { return t[id].basic; }), fx = { inv: {}, flags: { 'mall.kit': true } }, ready = ids.length > 0 && ids.every(function (id) { return !!item(id); });
      if (s.flags && s.flags['mall.kit']) return null;
      ids.forEach(function (id) { fx.inv[id] = 1; });
      return row({ k: 'kit', icon: '🪪', title: '領取市民基本配備', sub: '手機、鑰匙、市民證，每位市民一份', right: '領取', once: true, dis: !ready, why: '準備中…', run: function () {
        var r = doApply(fx, '', 'mall:kit');
        S.bad = r.ok ? '' : '沒有領到：' + r.err; S.msg = r.ok ? '領到了市民基本配備：手機、鑰匙、市民證。' : ''; if (r.ok) { changed = true; emit('mall.kit', {}); } draw();
      } });
    }
    function draw() {
      if (h.closed) return;
      var s = snapNow(), gs = gst(), g = gs.get(), t = gearTable(), cap, sum, empty = [], basics, fixes = [], kr;
      if (R.sync(g, s.inv, defOf, known).ch) gs.save();
      cap = R.capOf(g, defOf); sum = R.summary(g, defOf);
      h.clear();
      msgBox(S).forEach(function (e) { h.body.appendChild(e); });
      h.body.appendChild(el('div', { class: 'nm-doll' }, [figure(R.doll(s.av, M.gear())), el('div', { class: 'info', 'data-k': 'gear-sum' }, [el('b', { text: '現在的效果' })].concat(sum.length ? sum.map(function (x) { return el('p', { text: x }); }) : [el('p', { text: '身上還沒有帶會起作用的東西。到隨身小舖或各區的店裡看看。' })]))]));
      // 穿戴
      h.body.appendChild(sec('穿戴', '一個位置一樣'));
      SLOTS.forEach(function (sl) {
        var id = g.on[sl[0]], cands = owned(sl[0]).filter(function (x) { return x !== id; });
        if (!id && !cands.length) { empty.push(sl[1]); return; }
        h.body.appendChild(row({ k: 'slot-' + sl[0], icon: sl[2], title: sl[1] + '：' + (id ? nameOf(id) : '空著'), sub: id ? (effShort(id) + (durText(g, id) ? '・' + durText(g, id) : '')) : '背包裡有 ' + cands.length + ' 樣可以用', run: function () { slotSheet(sl[0]); } }));
      });
      if (empty.length) h.body.appendChild(n.note('還沒有東西可以放的位置：' + empty.join('、') + '。'));
      // 隨身
      h.body.appendChild(sec('隨身（口袋和包裡）', g.bag.length + '／' + cap + ' 樣'));
      h.body.appendChild(n.bar(cap ? g.bag.length / cap * 100 : 0));
      g.bag.forEach(function (id) {
        h.body.appendChild(row({ k: 'carried', icon: artOf(id, item(id)), title: nameOf(id), sub: effShort(id) + (durText(g, id) ? '・' + durText(g, id) : ''), run: function () { itemSheet(id); } }));
      });
      h.body.appendChild(row({ k: 'add-carry', icon: '＋', title: '從背包拿一樣帶在身上', sub: g.bag.length >= cap ? '' : '還能帶 ' + (cap - g.bag.length) + ' 樣', dis: g.bag.length >= cap, why: '放不下了，換大一點的包或先拿出一樣', run: function () { slotSheet('carry'); } }));
      // 基本配備
      basics = Object.keys(t).filter(function (id) { return t[id].basic && s.inv[id] > 0; });
      h.body.appendChild(sec('市民基本配備', basics.length ? '不占空間' : ''));
      basics.forEach(function (id) { h.body.appendChild(row({ k: 'basic', icon: artOf(id, item(id)), title: nameOf(id), sub: effShort(id), run: function () { itemSheet(id); } })); });
      kr = kitRow(s); if (kr) h.body.appendChild(kr);
      // 耐用與修理
      Object.keys(g.dur).forEach(function (id) { var d = defOf(id), v = R.durOf(g, d, id); if (d && v != null && v < d.dur && s.inv[id] > 0) fixes.push(id); });
      if (fixes.length || arg.mode === 'repair') {
        h.body.appendChild(sec('耐用與修理', repairHere ? '這裡可以修' : '修理要到隨身小舖的修理台'));
        if (!fixes.length) h.body.appendChild(n.p('現在沒有需要修理的東西。'));
        fixes.forEach(function (id) {
          var d = defOf(id), it = item(id), v = R.durOf(g, d, id), cost = R.repairCost(it ? it.p : 0, v, d.dur), why = '';
          if (d.cons) why = '用完就沒有了，修不了（可以回收）';
          else if (!repairHere) why = '到隨身小舖的修理台才能修（' + nc(cost) + '）';
          else if (s.coin < cost) why = '霓幣不夠，要 ' + nc(cost);
          h.body.appendChild(row({ k: 'repair', icon: '🧵', title: nameOf(id), sub: durText(g, id) + '・修到全新 ' + nc(cost) + '、' + REPAIR_MIN + ' 分鐘', right: '修理', once: true, dis: !!why, why: why, run: function () { repair(id); } }));
        });
      }
      h.body.appendChild(n.note('口袋放得下 ' + POCKET + ' 樣，包包越大帶得越多。有些東西每天第一次出門才有加成（每天最多 精力 +' + ARR_EN + '、心情 +' + ARR_MOOD + '）。'));
    }
    function slotSheet(slot) {
      var s = snapNow(), g = gst().get(), cur = slot === 'carry' ? '' : g.on[slot], cands = owned(slot).filter(function (id) { return id !== cur && g.bag.indexOf(id) < 0; });
      var h2 = openSheet({ k: 'gear-slot', kick: 'NEON CARRY', title: slot === 'carry' ? '帶一樣東西在身上' : SLOTN[slot], sub: slot === 'carry' ? '放進口袋或包裡' : '換上背包裡的東西，或拿下來' });
      if (cur) h2.body.appendChild(row({ k: 'slot-cur', icon: SLOTI[slot], title: '現在：' + nameOf(cur), sub: effShort(cur), right: '看看', run: function () { h2.close(); itemSheet(cur); } }));
      if (!cands.length) h2.body.appendChild(n.p(slot === 'carry' ? '背包裡沒有別的可以帶的東西。相機、水壺、筆記本這些，隨身小舖都有賣。' : '背包裡沒有能放在這裡的東西。隨身小舖和各區的店裡買得到。'));
      cands.forEach(function (id) {
        var d = defOf(id);
        h2.body.appendChild(row({ k: 'equip', icon: artOf(id, item(id)), title: nameOf(id) + (s.inv[id] > 1 ? ' ×' + s.inv[id] : ''), sub: short(R.effText(d).slice(0, 2).join('；'), 40), right: slot === 'carry' ? '帶上' : '換上', run: function () { h2.close(); equip(id); } }));
      });
    }
    function equip(id) {
      var s = snapNow(), gs = gst(), g = gs.get(), r = R.equip(g, id, defOf, s.inv);
      S.msg = ''; S.bad = '';
      if (!r.ok) { S.bad = r.err; draw(); return; }
      save(g);
      emit('mall.gear', { slot: r.slot, id: id, on: true });
      S.msg = (r.slot === 'carry' ? '帶上了：' : '換上了：') + nameOf(id) + (r.off.length ? '（收起來：' + r.off.map(nameOf).join('、') + '）' : '') + '。';
      draw();
    }
    function unequip(id) {
      var gs = gst(), g = gs.get(), r = R.unequip(g, id, defOf);
      S.msg = ''; S.bad = '';
      if (!r.ok) { S.bad = r.err; draw(); return; }
      save(g);
      emit('mall.gear', { slot: r.slot, id: id, on: false });
      S.msg = '收起來了：' + nameOf(id) + '。'; draw();
    }
    function itemSheet(id) {
      var d = defOf(id), it = item(id); if (!d) return;
      var h2 = openSheet({ k: 'gear-item', kick: SLOTN[d.slot] || '隨身', title: nameOf(id) });
      function body() {
        var s = snapNow(), g = gst().get(), on = listIds(g).indexOf(id) >= 0, v = R.durOf(g, d, id), u = d.use, chk, why, box = el('div', { class: 'nm-btns' }), L = lib(), have = s.inv[id] || 0;
        h2.clear();
        h2.body.appendChild(n.card({ art: artOf(id, it), title: nameOf(id), state: d.basic ? '基本配備' : on ? '帶在身上' : '收在背包', tone: on || d.basic ? 'ok' : 'off', desc: (it && it.desc) || '' }));
        h2.body.appendChild(n.kv([['位置', SLOTN[d.slot] || '隨身'], ['效果', R.effText(d).join('；') || '—'], ['背包裡', have + ' 個']]));
        if (v != null) { h2.body.appendChild(n.bar(v / d.dur * 100)); h2.body.appendChild(n.note(durText(g, id) + (v <= 0 && !d.cons ? '：效果先停下來，修好就恢復。' : ''))); }
        if (u) {
          chk = R.useCheck(g, defOf, id, s.day, s.inv); why = chk.ok ? '' : chk.err;
          if (u.kind === 'phone') box.appendChild(btn(u.n, function () { h2.close(); var P = G.NeonPhone; if (P && typeof P.open === 'function') P.open(); else W.ui.open('phone.open', {}); }, { once: false, dis: !!why || !((G.NeonPhone && typeof G.NeonPhone.open === 'function') || W.ui.has('phone.open')), why: why || SOON, k: 'use' }));
          else if (u.kind === 'idcard') box.appendChild(btn(u.n, function () { W.ui.open('id.card', {}); }, { once: false, dis: !!why || !W.ui.has('id.card'), why: why || SOON, k: 'use' }));
          else if (u.kind === 'coll') {
            if (!why && !(L && L.coll)) why = SOON; else if (!why && L.coll.has(id)) why = '已經登錄過了';
            box.appendChild(btn(u.n, function () { useColl(id, body); }, { dis: !!why, why: why, k: 'use' }));
          } else if (u.kind === 'stamp') {
            if (!why) { if (s.virt) why = '在靈網裡蓋不了章'; else if (g.ps[s.dist + ':' + s.loc]) why = '這個地點蓋過了'; else { chk = W.can({ min: u.min, mood: 1 }); if (!chk.ok) why = chk.err; } }
            box.appendChild(btn(u.n + '（' + s.locName + '）', function () { useStamp(id, body); }, { dis: !!why, why: why, k: 'use' }));
            h2.body.appendChild(n.note('已經蓋了 ' + Object.keys(g.ps).length + ' 枚到此一遊章。每 6 枚會多一則圖鑑紀錄。'));
          } else if (u.kind === 'photo') {
            if (!why && !W.ui.has('camera.shoot') && !(L && L.album)) why = SOON;
            if (!why && !W.ui.has('camera.shoot')) { chk = W.can({ min: u.min, skill: u.fx.skill }); if (!chk.ok) why = chk.err; else if (L.album.full()) why = '相簿滿了，先刪幾張'; }
            box.appendChild(btn(u.n + '（今天還能拍 ' + Math.max(0, u.day - R.usedToday(g, id, s.day)) + ' 張）', function () { usePhoto(id, body, h2); }, { dis: !!why, why: why, k: 'use' }));
          } else {
            if (!why) { chk = W.can(useFx(u)); if (!chk.ok) why = chk.err; }
            box.appendChild(btn(u.n + '（' + fxText(u.fx) + '、' + u.min + ' 分鐘）', function () { useItem(id, body); }, { dis: !!why, why: why, k: 'use' }));
            if (u.day > 0) h2.body.appendChild(n.note('今天用了 ' + R.usedToday(g, id, s.day) + '／' + u.day + ' 次。'));
          }
        }
        if (!d.basic) {
          if (on) box.appendChild(btn('收回背包', function () { h2.close(); unequip(id); }, { k: 'off' }));
          else box.appendChild(btn(d.slot === 'carry' ? '帶在身上' : '換上', function () { h2.close(); equip(id); }, { primary: true, k: 'on', dis: have < 1, why: '背包裡沒有' }));
          if (v != null && v < d.dur && have > 1) box.appendChild(btn('換一個新的（舊的丟掉）', function () { swapNew(id, body); }, { k: 'swap' }));
          if (W.ui.has('mall.sell')) box.appendChild(btn('拿去賣或回收', function () { h2.close(); h.close(); W.ui.open('mall.sell', { venue: ctx.venue, arg: { mode: vid ? '' : 'list' } }); }, { once: false, k: 'to-sell' }));
        }
        h2.body.appendChild(box);
      }
      body();
    }
    function useFx(u) { var fx = cp(u.fx || {}); fx.min = u.min || 0; return fx; }
    function useItem(id, redraw) {
      var s = snapNow(), gs = gst(), g = gs.get(), d = defOf(id), u = d.use, chk = R.useCheck(g, defOf, id, s.day, s.inv), r, left;
      S.msg = ''; S.bad = '';
      if (!chk.ok) { S.bad = chk.err; redraw(); draw(); return; }
      r = doApply(useFx(u), '', 'mall:use');
      if (!r.ok) { S.bad = '現在不行：' + r.err; toast(S.bad); redraw(); draw(); return; }
      left = R.useCommit(g, defOf, id, s.day);
      save(g);
      logLine(u.t || ('你用了' + nameOf(id) + '。'), 'act');
      emit('mall.use', { id: id }); statInc('mall.uses');
      if (left === 0) { notify(nameOf(id) + '用完了。'); R.sync(g, snapNow().inv, defOf, known); gst().save(); }
      S.msg = (u.t || '用好了。') + '（' + fxText(u.fx) + '）';
      redraw(); draw();
    }
    function useColl(id, redraw) {
      var d = defOf(id), u = d.use, L = lib(), ok;
      S.msg = ''; S.bad = '';
      ok = L && L.coll && L.coll.add(id, { n: nameOf(id), cat: u.cat, rare: u.rare, from: '隨身小舖', story: u.story || '' });
      if (ok) { changed = true; S.msg = '登錄到圖鑑了：' + nameOf(id) + '。'; emit('mall.use', { id: id }); } else S.bad = '沒有登錄成功' + (L && L.coll && L.coll.err ? '：' + L.coll.err : '') + '。';
      redraw(); draw();
    }
    function useStamp(id, redraw) {
      var s = snapNow(), gs = gst(), g = gs.get(), key = s.dist + ':' + s.loc, r, cnt, L = lib();
      S.msg = ''; S.bad = '';
      if (s.virt || g.ps[key] || !(s.inv[id] > 0)) { redraw(); return; }
      r = doApply({ min: defOf(id).use.min, mood: 1 }, '', 'mall:stamp');
      if (!r.ok) { S.bad = '現在不行：' + r.err; redraw(); draw(); return; }
      g.ps[key] = s.day; save(g);
      cnt = Object.keys(g.ps).length;
      if (L && L.stat) try { L.stat.max('mall.stamps', cnt); } catch (e) {}
      if (cnt % 6 === 0 && L && L.coll) try { L.coll.add('carry.stamp.' + cnt, { n: '到此一遊章・' + cnt + ' 枚', cat: '印章', rare: cnt >= 36 ? '稀有' : cnt >= 18 ? '精緻' : '普通', from: '旅行護照', story: '護照上蓋滿 ' + cnt + ' 枚章的那一頁。最後一枚是在' + s.locName + '蓋的。' }); } catch (e2) {}
      logLine('你在護照上蓋了一枚「' + s.locName + '」的到此一遊章。', 'act');
      emit('mall.stamp', { dist: s.dist, loc: s.loc, n: cnt });
      S.msg = '蓋好了：' + s.locName + '。護照上現在有 ' + cnt + ' 枚章。';
      redraw(); draw();
    }
    function usePhoto(id, redraw, h2) {
      var s = snapNow(), gs = gst(), g = gs.get(), d = defOf(id), u = d.use, chk = R.useCheck(g, defOf, id, s.day, s.inv), L = lib(), fx, pid, r;
      S.msg = ''; S.bad = '';
      if (!chk.ok) { S.bad = chk.err; redraw(); draw(); return; }
      if (W.ui.has('camera.shoot')) { h2.close(); h.close(); W.ui.open('camera.shoot', { venue: ctx.venue, arg: { from: 'gear' } }); return; }
      fx = useFx(u);
      if (!W.can(fx).ok || !L || !L.album) { redraw(); return; }
      pid = L.album.add({ n: short(s.virt ? '靈網一角' : s.locName, 20), where: s.distName, tone: s.night ? 'night' : s.wx === 'rain' || s.wx === 'storm' ? 'rain' : 'day' });
      if (!pid) { S.bad = '沒有拍成：' + (L.album.err || '相簿放不下了') + '。'; redraw(); draw(); return; }
      r = doApply(fx, '', 'mall:photo');
      R.useCommit(g, defOf, id, s.day); save(g);
      logLine('你拿出相機，拍下了' + (s.locName || '眼前的畫面') + '。', 'act');
      emit('mall.use', { id: id, photo: pid });
      S.msg = '拍好了，照片在相簿裡。' + (r.ok ? '（' + fxText(u.fx) + '）' : '');
      redraw(); draw();
    }
    function swapNew(id, redraw) {
      var gs = gst(), g = gs.get(), fx = { inv: {} }, r;
      S.msg = ''; S.bad = '';
      fx.inv[id] = -1;
      r = doApply(fx, '', 'mall:swap');
      if (!r.ok) { S.bad = '沒有換成：' + r.err; redraw(); draw(); return; }
      delete g.dur[id]; save(g);
      S.msg = '換上新的' + nameOf(id) + '了。'; redraw(); draw();
    }
    function repair(id) {
      var s = snapNow(), gs = gst(), g = gs.get(), d = defOf(id), it = item(id), v = R.durOf(g, d, id), cost = R.repairCost(it ? it.p : 0, v, d ? d.dur : 0), r;
      S.msg = ''; S.bad = '';
      if (!repairHere || !d || d.cons || !(cost > 0) || !(s.inv[id] > 0)) { draw(); return; }
      r = doPay(cost, '修理：' + nameOf(id), { min: REPAIR_MIN }, 'mall:repair');
      if (!r.ok) { S.bad = '沒有修成：' + r.err; draw(); return; }
      delete g.dur[id]; save(g);
      emit('mall.repair', { id: id, cost: cost }); statInc('mall.repairs');
      logLine('修理台把' + nameOf(id) + '修好了，看起來跟新的一樣。', 'act');
      S.msg = '修好了：' + nameOf(id) + '，花了 ' + nc(cost) + '。'; draw();
    }
    draw();
    if (arg.slot && has(SLOTN, arg.slot)) slotSheet(arg.slot);
  }

  // ================= 修正值（裝備的效果） =================
  function modFn(key, ctx) {
    if (key !== 'xp' && key !== 'price' && key !== 'wage' && key !== 'fans') return null;
    if (!W.H) return null;
    var g = gst().get(), m;
    if (!isObj(g.on) || !Array.isArray(g.bag) || !listIds(g).length) return null;
    m = R.mod(g, defOf, key, ctx);
    return m === 1 ? null : m;
  }
  function badge() { var s = snapNow(); if (!s) return 0; return mst().get().par.filter(function (p) { return p.st !== 0 || p.d <= s.day; }).length; }

  // ================= 登記 =================
  M.open = function (tab) { openMall({ arg: { tab: tab || 'shop' } }); };
  G.NeonMall = M;
  W.sys({
    id: 'mall',
    init: function () {},
    on: function (type, snap, data) {
      if (!snap || snap.scr !== 'city') return;
      if (type === 'life' || type === 'load') { DEFC = {}; regWraps(snap); daily(snap); syncGear(snap); }
      else if (type === 'day') { regWraps(snap); daily(snap); }
      else if (type === 'arrive') arrive(snap);
      else if (type === 'apply') { var fx = data && data.fx; if (fx && isObj(fx.inv)) { if (Object.keys(fx.inv).some(function (k) { return fx.inv[k] < 0; })) syncGear(snap); } }
    },
    ui: {
      'mall.open': function (ctx) { openMall(ctx); },
      'mall.sell': function (ctx) { openSell(ctx); },
      'gift.wrap': function (ctx) { openWrap(ctx); },
      'fit.room': function (ctx) { openFit(ctx); },
      'gear.open': function (ctx) { openGear(ctx); }
    }
  });
  W.on('packs', function () { var s = snapNow(); DEFC = {}; if (s) Object.keys(s.inv || {}).forEach(function (id) { var inner = R.innerOf(id); if (inner) regWrap(inner); }); });
  W.ready(function () {
    W.mods.push(modFn);
    // 隨身物品的資料包（裝備定義在裡面）：不等玩家走到街上，先載好
    W.load('w/carry.js').then(function () { DEFC = {}; var s = snapNow(); if (s) regWraps(s); }, function () {});
    var P = G.NeonPhone;
    if (P && typeof P.app === 'function') {
      try { P.app({ id: APP, n: 'NEON SHOP', icon: '🛍️', sub: '線上商城・隔天到貨', open: function () { openMall({}); }, badge: badge, order: 30 }); } catch (e) {}
    }
  });
})();
