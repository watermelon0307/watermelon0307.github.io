/* 新霓市・烤吐司／飲品調製小遊戲（os/neon/mini-toast.js、mini-drink.js）的資料與規則測試——不用瀏覽器、不碰網路
   資料完整（代號不重複、引用的材料都在 NeonCatalog）、每一筆交給 H.apply 的變化都在 modules.md 的單次上限內（照新霓市 hostCheck 的規則檢查）、
   自動命名、分數邊界、對單比對、物價、存檔資料（上限 40 份、淘汰順序、大小）、重新整理後重新註冊名字、存檔被改過也不會變成加錢。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '../..');
const FILES = ['os/neon/catalog.js', 'os/neon/ui.js', 'os/neon/mini-toast.js', 'os/neon/mini-drink.js'];

// 一個沒有畫面的假 window：只載入資料和規則（小遊戲的畫面要 document，這裡不開）
function boot(host) {
  const win = { console: { log() {}, warn() {}, error() {} }, Math, JSON, Date, Object, Array, String, Number, RegExp, Error, isFinite, parseInt, parseFloat };
  win.window = win; win.globalThis = win;
  if (host) win.NeonHost = host;
  const ctx = vm.createContext(win);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return win;
}
// 照 NeonCity.dc.html 的 hostCheck 寫的檢查（modules.md「fx：可以改的東西與每次上限」）
const FK = /^[a-z][a-z0-9_.:-]{0,47}$/i, IK = /^[a-z0-9][a-z0-9_.:-]{0,47}$/i;
function check(fx, inv, coin) {
  const OK = ['coin', 'en', 'food', 'mood', 'fans', 'clues', 'ap', 'min', 'attr', 'ta', 'rep', 'flags', 'items', 'itemsDel', 'inv'];
  const isInt = (v) => typeof v === 'number' && isFinite(v) && Math.round(v) === v;
  for (const k of Object.keys(fx)) if (!OK.includes(k)) return '不認得的變化：' + k;
  if (fx.coin != null) { if (!isInt(fx.coin) || Math.abs(fx.coin) > 20000) return '霓幣變化超出範圍'; if (coin != null && coin + fx.coin < 0) return '霓幣不夠'; }
  for (const k of ['en', 'food', 'mood']) if (fx[k] != null && (typeof fx[k] !== 'number' || !isFinite(fx[k]) || Math.abs(fx[k]) > 40)) return '數值變化超出範圍：' + k;
  if (fx.min != null && (!isInt(fx.min) || fx.min < 0 || fx.min > 240)) return '時間超出範圍';
  if (fx.flags != null) for (const k of Object.keys(fx.flags)) if (!FK.test(k)) return '旗標名稱不對：' + k;
  if (fx.items != null) { if (!Array.isArray(fx.items) || fx.items.length > 5) return '物品格式不對'; for (const it of fx.items) if (!it || !IK.test(String(it.id || '')) || !it.n || String(it.n).length > 24) return '物品資料不對：' + JSON.stringify(it); }
  if (fx.inv != null) {
    const ks = Object.keys(fx.inv); if (ks.length > 12) return '一次改太多樣東西：' + ks.length;
    for (const k of ks) { const d = fx.inv[k]; if (!IK.test(k)) return '物品代號不對：' + k; if (!isInt(d) || Math.abs(d) > 30) return '物品數量超出範圍'; if (inv && (inv[k] || 0) + d < 0) return '缺少材料：' + k; }
  }
  return '';
}
const uniq = (a) => new Set(a).size === a.length;

module.exports = async function (t) {
  const w = boot();
  const C = w.NeonCatalog, NM = w.NeonMini, K = NM._kit, T = NM.toast.R, D = NM.drink.R;

  t.section('載入');
  t.ok(typeof NM.toast.open === 'function', 'NeonMini.toast.open 存在');
  t.ok(typeof NM.drink.open === 'function', 'NeonMini.drink.open 存在');
  t.ok(Array.isArray(w.NeonMods) && w.NeonMods.some((m) => m.id === 'mini'), '註冊了「mini」模組（NeonHost 還沒出現時先放進 NeonMods）');
  t.eq(w.NeonMods.filter((m) => m.id === 'mini').length, 1, 'mini 模組只註冊一次（兩個檔案共用）');
  t.eq(NM.toast.open({}), null, '沒有 NeonHost 時不會開（呼叫端自己顯示「尚未開放」）');

  t.section('資料完整：代號不重複、材料都在物品目錄');
  t.ok(uniq(T.BREAD_ORDER) && T.BREAD_ORDER.length === 5 && T.BREAD_ORDER.every((k) => T.BREADS[k]), '五種麵包、不重複');
  t.ok(uniq(T.SPREAD_ORDER) && T.SPREAD_ORDER.length === Object.keys(T.SPREADS).length, '醬料不重複');
  t.ok(uniq(T.TOP_ORDER) && T.TOP_ORDER.length === 7 && T.TOP_ORDER.length === Object.keys(T.TOPS).length, '七種配料、不重複');
  t.ok(uniq(D.BASE_ORDER) && D.BASE_ORDER.length === 6, '六種茶底');
  t.ok(uniq(D.ADD_ORDER) && D.ADD_ORDER.length === 4, '四種配料');
  t.ok(uniq(D.SUGARS.map((x) => x[1])) && D.SUGARS.length === 5, '五種甜度');
  t.ok(uniq(D.ICES.map((x) => x[0])) && D.ICES.length === 4, '四種冰塊');
  const refs = [].concat(T.BREAD_ORDER.map((k) => 'bread.' + k), T.SPREAD_ORDER.map((k) => 'spread.' + k), T.TOP_ORDER.map((k) => 'top.' + k),
    D.BASE_ORDER.map((k) => 'tea.' + k), Object.keys(D.MILKS).map((k) => 'milk.' + k), D.ADD_ORDER.map((k) => 'add.' + k));
  const missing = refs.filter((id) => !C.get(id));
  t.eq(missing, [], '用到的材料代號都在 NeonCatalog（' + refs.length + ' 種）');
  t.ok(uniq(T.PLATES.map((p) => p[0])) && uniq(T.DECOS.map((p) => p[0])), '盤子、裝飾不重複');

  t.section('烤吐司：烘烤程度與分數邊界');
  t.eq(T.tierOf(0), 'raw', '0 是生的'); t.eq(T.tierOf(0.249), 'raw', '0.249 還是生的'); t.eq(T.tierOf(0.25), 'light', '0.25 淺烤');
  t.eq(T.tierOf(0.45), 'golden', '0.45 金黃'); t.eq(T.tierOf(0.699), 'golden', '0.699 金黃'); t.eq(T.tierOf(0.7), 'dark', '0.7 深烤');
  t.eq(T.tierOf(0.9), 'burnt', '0.9 烤焦'); t.eq(T.tierOf(5), 'burnt', '很大也是烤焦');
  ['light', 'golden', 'dark'].forEach((k) => t.eq(T.tierOf(T.TARGET[k]), k, '目標「' + k + '」本身落在同一個程度'));
  const base = { b: 'thick', t: 0.57, tg: 'golden', ab: 0, s: '', cv: 0, as: 0, tp: [], pl: 'white', dc: '', dr: '' };
  const tc = (o) => Object.assign({}, base, o);
  t.eq(T.score(tc({})).bake, 40, '剛好烤到目標：烘烤 40');
  t.eq(T.score(tc({ ab: 1 })).bake, 34, '自動烤到剛好：烘烤 34（略低）');
  t.eq(T.score(tc({ t: 0 })).bake, 0, '沒烤：烘烤 0');
  t.eq(T.score(tc({ t: 0.87 })).bake, 0, '差 0.3 以上：烘烤 0');
  t.ok(T.score(tc({ t: 0.62 })).bake < 40 && T.score(tc({ t: 0.62 })).bake > 30, '差一點：分數在中間');
  t.eq(T.score(tc({ s: 'strawberry', cv: 0 })).spread, 16, '選了醬但沒抹 = 不抹醬：16');
  t.eq(T.score(tc({ s: 'strawberry', cv: 0.75 })).spread, 25, '抹到 75%：25');
  t.eq(T.score(tc({ s: 'strawberry', cv: 1 })).spread, 25, '抹滿：25（上限）');
  t.eq(T.score(tc({ s: 'strawberry', cv: 0.1 })).spread, 0, '只抹 10%：0');
  t.eq(T.score(tc({ s: 'strawberry', cv: 1, as: 1 })).spread, 21, '均勻抹開：21（略低）');
  t.eq(T.score(tc({})).top, 10, '沒配料：10');
  const tp = (ks) => ks.map((k, i) => ({ k, x: 180, y: 120, r: i }));
  t.eq(T.score(tc({ tp: tp(['strawberry', 'strawberry', 'banana']) })).top, 18, '兩種 3 個：18');
  t.eq(T.score(tc({ tp: tp(['strawberry', 'blueberry', 'banana', 'egg']) })).top, 20, '四種 4 個：20（上限）');
  t.eq(T.score(tc({ tp: tp(Array(10).fill('blueberry')) })).top, 13, '10 個同一種（太擠）：13');
  t.eq(T.score(tc({ pl: '', dc: '', dr: '' })).plate, 0, '沒盤子：0');
  t.eq(T.score(tc({ dc: 'sugar', dr: 'cvs.coffee' })).plate, 15, '盤子＋裝飾＋飲品：15');
  const full = T.score(tc({ s: 'strawberry', cv: 0.9, tp: tp(['strawberry', 'banana', 'blueberry']), dc: 'mint', dr: 'cvs.tea' }));
  t.eq(full.total, 100, '每一項都做好：100 分'); t.ok(full.star, '100 分是招牌等級');
  t.ok(!T.score(tc({ t: 1.0, s: 'strawberry', cv: 0.9, tp: tp(['strawberry', 'banana', 'blueberry']), dc: 'mint', dr: 'cvs.tea' })).star, '烤焦不會是招牌');
  t.ok(T.score(tc({ t: 0.2, s: 'strawberry', cv: 1, tp: tp(['egg']) })).total <= 100, '分數不超過 100');

  t.section('烤吐司：自動取名');
  t.eq(T.name(tc({ s: 'strawberry', cv: 0.8 }), false), '草莓果醬厚切吐司', '企劃書的例子：草莓果醬厚切吐司');
  t.eq(T.name(tc({ s: 'strawberry', cv: 0.8, tp: tp(['strawberry', 'banana']) }), false), '香蕉鮮草莓果醬厚切吐司', '草莓配草莓果醬 → 「鮮草莓果醬」，不會重複「草莓草莓」');
  t.eq(T.name(tc({ s: 'choco', cv: 0.8, tp: tp(['choco']) }), false), '雙倍巧克力醬厚切吐司', '巧克力碎配巧克力醬 → 雙倍');
  t.eq(T.name(tc({ b: 'white' }), false), '烤白吐司', '什麼都沒加：烤白吐司');
  t.eq(T.name(tc({ b: 'white' }), true), '招牌烤白吐司', '招牌：前面加「招牌」');
  t.eq(T.name(tc({ b: 'white', t: 1.1 }), true), '烤焦的白吐司', '烤焦了不會叫招牌');
  t.eq(T.name(tc({ b: 'wheat', t: 0.3, s: 'savory', cv: 0.5, tp: tp(['egg', 'cheese']) }), false), '淺烤芝士太陽蛋鹹醬全麥吐司', '淺烤＋鹹醬＋芝士＋蛋（一樣多時照固定順序）');
  t.eq(T.name(tc({ b: 'croissant', s: 'honey', cv: 0.5, tp: tp(['strawberry', 'blueberry', 'banana']) }), false), '綜合水果蜂蜜可頌', '三種水果：綜合水果');
  t.eq(T.name(tc({ tp: tp(['egg', 'tomato', 'cheese']) }), false), '豐盛厚切吐司', '三種以上不全是水果：豐盛');
  // 全部組合：名字 ≤ 22 字、代號合法、不同做法代號不撞
  const ids = new Map(); let longest = '', bad = [], fxBad = [], combos = 0;
  const sets = [[], ['strawberry'], ['egg', 'cheese'], ['strawberry', 'blueberry', 'banana'], ['tomato', 'egg', 'cheese', 'choco'], Array(10).fill('egg'), Array(10).fill('strawberry')];
  for (const b of T.BREAD_ORDER) for (const tt of [0, 0.3, 0.57, 0.8, 1.12]) for (const s of [''].concat(T.SPREAD_ORDER)) for (const ks of sets) for (const star of [false, true]) {
    const c = tc({ b, t: tt, s, cv: s ? 0.8 : 0, tp: tp(ks) }); combos++;
    const n = T.name(c, star), id = T.id(c, star);
    if (n.length > longest.length) longest = n;
    if (!/^toast\.[a-z0-9]{7}$/.test(id) || n.length > 22 || !n) bad.push(id + ' ' + n);
    const key = JSON.stringify([b, T.tierOf(tt), s, ks.slice().sort(), star]);
    if (ids.has(id) && ids.get(id) !== key) bad.push('代號撞了：' + id);
    ids.set(id, key);
    const u = T.use(c, star);
    if (!(u.food >= 1 && u.food <= 40 && Math.abs(u.mood) <= 40 && u.min === 5)) fxBad.push('效果超出範圍 ' + JSON.stringify(u));
    for (const supply of ['self', 'pay', 'shop']) for (const act of ['eat', 'bag', 'deliver']) {
      const fx = T.fx(c, { supply, act, min: 15, dist: 'core', fav: true, from: '自己的料理台', dr: { id: 'cvs.coffee', use: C.get('cvs.coffee').use } });
      const e = check(fx); if (e) fxBad.push(supply + '/' + act + '：' + e + ' ' + JSON.stringify(fx));
    }
  }
  t.eq(bad, [], '全部 ' + combos + ' 種做法：名字 ≤ 22 字、代號是 toast.七碼、不同做法代號不撞（最長「' + longest + '」）');
  t.eq(fxBad.slice(0, 3), [], '全部做法 × 三種材料來源 × 三種完成方式：交給 H.apply 的變化都在單次上限內');

  t.section('烤吐司：扣材料、付錢、成品');
  const c1 = tc({ s: 'strawberry', cv: 0.8, tp: tp(['strawberry', 'strawberry', 'banana']), dr: 'cvs.coffee' });
  const st1 = T.score(c1).star, id1 = T.id(c1, st1);
  t.eq(T.mats(c1), [['bread.thick', 1], ['spread.strawberry', 1], ['top.strawberry', 2], ['top.banana', 1]], '材料：每片麵包 1、每種醬 1、每個配料 1');
  const fxBag = T.fx(c1, { supply: 'self', act: 'bag', min: 15 });
  t.eq(fxBag.inv, { 'bread.thick': -1, 'spread.strawberry': -1, 'top.strawberry': -2, 'top.banana': -1, [id1]: 1 }, '在家放進背包：扣材料、成品 +1');
  t.eq(fxBag.min, 15, '花 15 分鐘'); t.ok(fxBag.coin == null && fxBag.food == null, '放背包不加飽食、不花錢');
  t.eq(check(fxBag, { 'bread.thick': 1, 'spread.strawberry': 1, 'top.strawberry': 2, 'top.banana': 1 }), '', '材料剛好夠：通過');
  t.eq(check(fxBag, { 'bread.thick': 1, 'spread.strawberry': 1, 'top.strawberry': 1, 'top.banana': 1 }), '缺少材料：top.strawberry', '草莓不夠：整筆拒絕（缺少材料）');
  const fxEat = T.fx(c1, { supply: 'self', act: 'eat', min: 15, dr: { id: 'cvs.coffee', use: C.get('cvs.coffee').use } });
  const u1 = T.use(c1, st1);
  t.eq(fxEat.food, u1.food, '立刻吃：飽食照成品'); t.eq(fxEat.en, 8, '配的冷萃咖啡也喝掉：精力 +8');
  t.eq(fxEat.inv['cvs.coffee'], -1, '搭配的飲品扣 1'); t.eq(fxEat.min, 15 + 5 + 3, '做 15＋吃 5＋喝 3 分鐘');
  t.ok(!(id1 in fxEat.inv), '吃掉的不會進背包');
  const cost = T.cost(T.mats(c1), 'alley');
  t.eq(cost, C.price('bread.thick', 'alley') + C.price('spread.strawberry', 'alley') + 2 * C.price('top.strawberry', 'alley') + C.price('top.banana', 'alley'), '在店裡：照當區物價算材料費');
  t.eq(T.fx(c1, { supply: 'pay', act: 'deliver', min: 15, dist: 'alley' }), { min: 15, coin: -cost }, '在店裡交給客人：只付錢、花時間');
  t.ok(T.cost(T.mats(c1), 'core') > T.cost(T.mats(c1), 'green'), '霓虹中心比灰線貴');
  t.eq(T.fx(c1, { supply: 'shop', act: 'deliver', min: 0 }), {}, '店家提供材料、交給客人、不花時間：什麼都不改');
  const fav = T.fx(c1, { supply: 'self', act: 'bag', fav: true }).items[0];
  t.eq(fav.id, 'recipe.' + id1, '收藏食譜的代號是 recipe.＋成品代號'); t.ok(fav.n === T.name(c1, st1) && fav.cat === '食譜' && fav.note.length <= 140, '收藏食譜的名字、分類、說明');
  t.ok(T.price(c1, st1) > 0, '成品有價格');

  t.section('烤吐司：對單');
  t.eq(T.match(c1, null), null, '沒有單：null');
  t.eq(T.match(c1, {}).match, null, '單上沒寫規格：null');
  let m = T.match(c1, { bread: 'thick', done: 'golden', spread: 'strawberry', tops: ['strawberry'] });
  t.ok(m.match === true && m.ratio === 1 && m.rows.length === 4, '全部符合（代號可以不寫前綴）');
  m = T.match(c1, { bread: 'bread.white', done: 'golden' });
  t.ok(m.match === false && m.ratio === 0.5, '麵包不一樣：不符合、一半');
  t.eq(T.match(c1, { spread: '' }).match, false, '客人不要醬，你抹了：不符合');
  t.eq(T.match(tc({}), { spread: '' }).match, true, '客人不要醬，你沒抹：符合');
  t.eq(T.match(c1, { tops: ['top.egg'] }).match, false, '少了客人要的配料：不符合');

  t.section('飲品：分數、命名、價錢');
  const dc = (o) => Object.assign({ cup: 'takeaway', base: 'oolong', milk: 'oat', sugar: 5, ice: 'less', adds: ['coconut'], f: 0.8, ap: 0, sh: 1, as: 0, sl: 1, st: 1 }, o);
  t.eq(D.name(dc()), '蜜桃烏龍燕麥拿鐵・半糖少冰・椰果', '企劃書的例子：蜜桃烏龍燕麥拿鐵・半糖少冰・椰果');
  t.eq(D.name(dc({ base: 'coffee', milk: '', sugar: 0, ice: 'none', adds: [] })), '黑咖啡・無糖去冰', '咖啡不加奶：黑咖啡');
  t.eq(D.name(dc({ base: 'coffee', milk: 'fresh', adds: [] })), '拿鐵・半糖少冰', '咖啡加鮮奶：拿鐵');
  t.eq(D.name(dc({ base: 'black', milk: 'fresh', sugar: 10, ice: 'normal', adds: ['pearl', 'coconut'] })), '紅茶拿鐵・全糖正常冰・椰果＋珍珠', '配料照固定順序');
  t.eq(D.score(dc()).total, 100, '倒準、搖勻、封膜插吸管：100');
  t.eq(D.score(dc({ ap: 1, as: 1 })).total, 42 + 25 + 20, '自動倒好＋自動搖勻：分數略低');
  t.eq(D.score(dc({ f: 0 })).pour, 0, '沒倒：0');
  t.eq(D.score(dc({ f: 0.58 })).pour, 0, '差 0.22 以上：0');
  t.ok(D.score(dc({ f: 1.05 })).pour === 0, '溢出來：0');
  t.ok(D.score(dc({ f: 0.98 })).pour > 0 && D.score(dc({ f: 0.98 })).pour < 15, '快滿：分數很低');
  t.eq(D.score(dc({ sh: 0.5 })).shake, 15, '搖一半：15');
  t.eq(D.score(dc({ cup: 'glass', sl: 0 })).finish, 20, '玻璃杯不用封膜');
  t.eq(D.score(dc({ sl: 0 })).finish, 10, '外帶杯沒封膜：扣 10');
  t.eq(D.price(dc()), 53, '典型一杯 53 NC（蜜桃烏龍＋燕麥奶＋椰果）');
  t.eq(D.shopPrice(dc(), 'alley'), Math.round(53 * 0.85), '舊巷物價 ×0.85');
  t.eq(D.shopPrice(dc(), 'core'), Math.round(53 * 1.8), '霓虹中心物價 ×1.8');
  t.eq(D.mats(dc({ adds: ['coconut', 'pearl', 'agar'] })), [['tea.oolong', 1], ['milk.oat', 1], ['add.coconut', 1], ['add.pearl', 1], ['add.agar', 1]], '在家：茶底、奶、每種配料各 1');
  t.eq(D.mats(dc({ adds: ['coconut', 'pearl', 'agar', 'berry'] })).length, 5, '配料最多 3 種');
  t.eq(D.id(dc({ cup: 'glass' })), D.id(dc()), '杯子不影響成品代號');
  t.ok(D.id(dc({ sugar: 3 })) !== D.id(dc()), '甜度不同：不同成品');
  t.eq(D.sugarIdx('半糖'), 2, '「半糖」→ 第 3 種'); t.eq(D.sugarIdx(5), 2, '5 → 半糖'); t.eq(D.sugarIdx('5'), 2, '"5" → 半糖'); t.eq(D.sugarIdx('超甜'), -1, '不認得的甜度');
  t.eq(D.iceKey('正常'), 'normal', '「正常」→ 正常冰'); t.eq(D.iceKey('少冰'), 'less', '「少冰」'); t.eq(D.iceKey('less'), 'less', 'less'); t.eq(D.iceKey('冰沙'), '', '不認得的冰塊');
  let dbad = [], dfx = [], dn = 0; const dids = new Map();
  const addSets = [[], ['coconut'], ['pearl', 'agar'], ['coconut', 'pearl', 'berry']];
  for (const b of D.BASE_ORDER) for (const mk of D.MILK_ORDER) for (const s of D.SUGARS) for (const ic of D.ICES) for (const ad of addSets) {
    const c = dc({ base: b, milk: mk, sugar: s[0], ice: ic[0], adds: ad }); dn++;
    const n = D.name(c), id = D.id(c), key = JSON.stringify([b, mk, s[0], ic[0], ad]);
    if (n.length > 24 || !/^drink\.[a-z0-9]{7}$/.test(id)) dbad.push(id + ' ' + n);
    if (dids.has(id) && dids.get(id) !== key) dbad.push('代號撞了 ' + id); dids.set(id, key);
    if (!/^#[0-9a-f]{6}$/i.test(D.color(c))) dbad.push('顏色不對 ' + D.color(c));
    for (const supply of ['self', 'pay', 'shop']) for (const act of ['eat', 'bag', 'deliver']) { const e = check(D.fx(c, { supply, act, min: 8, dist: 'core', fav: true, from: '海景咖啡館' })); if (e) dfx.push(e); }
  }
  t.eq(dbad, [], '全部 ' + dn + ' 種配方：名字 ≤ 24 字（收藏的上限）、代號合法不撞、顏色是色碼');
  t.eq(dfx.slice(0, 3), [], '全部配方 × 三種材料來源 × 三種完成方式：都在單次上限內');
  const dEat = D.fx(dc(), { supply: 'pay', act: 'eat', min: 8, dist: 'sea' });
  t.eq(dEat.coin, -D.shopPrice(dc(), 'sea'), '在海堤喝掉：付當區價'); t.ok(dEat.en > 0 && dEat.mood > 0, '喝掉：精力、心情增加'); t.eq(dEat.min, 8 + 3, '做 8＋喝 3 分鐘');

  t.section('飲品：對單');
  const spec = { base: 'tea.oolong', milk: 'milk.oat', sugar: '半糖', ice: '少冰', adds: ['add.coconut'] };
  t.eq(D.match(dc(), spec).match, true, '全部符合');
  t.eq(D.match(dc(), { base: 'oolong', milk: 'oat', sugar: 5, ice: 'less', adds: ['coconut'] }).match, true, '代號沒有前綴、甜度用數字也可以');
  t.eq(D.match(dc({ ice: 'normal' }), spec).match, false, '冰塊不一樣：不符合');
  t.eq(D.match(dc({ ice: 'normal' }), spec).ratio, 0.8, '五項對四項：0.8');
  t.eq(D.match(dc({ adds: ['coconut', 'pearl'] }), spec).match, false, '多加了珍珠：不符合');
  t.eq(D.match(dc({ adds: [] }), { adds: [] }).match, true, '客人說不加料，你也沒加：符合');
  t.eq(D.match(dc({ milk: '' }), { milk: 'none' }).match, true, '不加奶（none）');
  t.eq(D.match(dc(), { milk: '' }).match, false, '客人不要奶，你加了：不符合');
  t.eq(D.match(dc(), { want: '只寫文字' }).match, null, '單上只有文字：null');
  t.eq(D.match(dc(), { sugar: '超甜' }).match, false, '看不懂的甜度：不符合');

  t.section('存檔與重新註冊（H.ext("mini")）');
  t.eq(K.cleanUse({ food: 99, mood: -99, en: 3, coin: 5000, min: 999, fans: 9 }), { food: 40, mood: -40, en: 3, min: 60 }, '吃喝效果只留飽食、心情、精力、時間，並夾在上限內');
  t.eq(K.hash('abc'), K.hash('abc'), '雜湊固定'); t.ok(K.hash('abc') !== K.hash('abd'), '雜湊會變');
  // 假的 NeonHost：只有 ext／setExt／snap
  const store = {}; let saves = 0;
  // 共用收藏裡已經收藏的食譜（收藏的做法不淘汰）
  const favIt = ['recipe.toast.fav0001'];
  const H = { ext: (id) => (store[id] == null ? undefined : JSON.parse(JSON.stringify(store[id]))), setExt: (id, v) => { const s = JSON.stringify(v); if (s.length > 60000) throw new Error('太大'); store[id] = JSON.parse(s); saves++; }, snap: () => ({ inv: { 'toast.keep001': 1 }, items: favIt.map((id) => ({ id, n: id })) }), register: () => {} };
  const def = (i, n, a, f) => ({ i, n, p: 40, u: { food: 20, mood: 5, min: 5 }, c: { b: 'white', tg: 'golden', s: 'butter', tp: { egg: 1 }, pl: 'white', dc: '', nm: n }, a, f: f ? 1 : 0 });
  K.remember(H, 't', def('toast.fav0001', '收藏的', 1, true));
  K.remember(H, 't', def('toast.keep001', '背包裡有的', 1, false));
  for (let i = 0; i < 45; i++) K.remember(H, 't', def('toast.x' + String(i).padStart(6, '0'), '吐司' + i, 2 + i, false));
  const L = K.load(H).t;
  t.eq(L.length, 40, '最多存 40 份');
  t.ok(L.some((d) => d.i === 'toast.fav0001'), '收藏的不會被淘汰');
  t.ok(L.some((d) => d.i === 'toast.keep001'), '背包裡還有的不會被淘汰');
  t.ok(!L.some((d) => d.i === 'toast.x000000') && L.some((d) => d.i === 'toast.x000044'), '淘汰最舊的、留下最新的');
  K.remember(H, 't', def('toast.fav0001', '收藏的', 50, false));
  t.eq(K.load(H).t.find((d) => d.i === 'toast.fav0001').f, 1, '再做一次同樣的成品：收藏標記保留');
  K.setFav(H, 't', 'toast.x000044'); t.eq(K.find(H, 't', 'toast.x000044').f, 1, '收藏食譜會記在存檔');
  K.unFav(H, 't', 'toast.x000044'); t.eq(K.find(H, 't', 'toast.x000044').f, 0, '刪掉收藏：存檔裡的收藏標記也拿掉');
  K.setFav(H, 't', 'toast.x000044');

  t.section('收藏上限（共用收藏全部最多 300 筆，吐司、飲品各最多 ' + K.FAVCAP + ' 份）');
  t.ok(K.FAVCAP > 0 && K.FAVCAP < K.CAP && K.FAVCAP * 2 <= 100, '收藏上限 ' + K.FAVCAP + ' 份，比存檔上限 ' + K.CAP + ' 少（淘汰時一定有沒收藏的可淘汰），兩種加起來只占共用收藏 300 筆的一小部分');
  const mkItems = (pre, n) => Array.from({ length: n }, (_, i) => ({ id: pre + 'f' + String(i).padStart(5, '0'), n: '收藏' + i }));
  t.eq(K.favFull({ items: mkItems('recipe.toast.', K.FAVCAP - 1) }, 't'), false, '收藏 ' + (K.FAVCAP - 1) + ' 份：還能收藏');
  t.eq(K.favFull({ items: mkItems('recipe.toast.', K.FAVCAP) }, 't'), true, '收藏 ' + K.FAVCAP + ' 份：滿了');
  t.eq(K.favFull({ items: mkItems('recipe.drink.', K.FAVCAP) }, 't'), false, '飲品配方不算在吐司的收藏數');
  t.eq(K.favFull({ items: mkItems('recipe.drink.', K.FAVCAP).concat([{ id: 'mist.x' }, null]) }, 'd'), true, '飲品配方滿了；別的模組的收藏不算');
  t.eq(K.favFull({}, 't'), false, '沒有收藏資料：不算滿');
  // 吐司全部收藏到上限，再做 60 份新的：收藏的做法一份都不會被淘汰
  const st3 = {}; const fav3 = mkItems('recipe.toast.', K.FAVCAP);
  const H3 = { ext: (id) => (st3[id] == null ? undefined : JSON.parse(JSON.stringify(st3[id]))), setExt: (id, v) => { st3[id] = JSON.parse(JSON.stringify(v)); }, snap: () => ({ inv: {}, items: fav3 }) };
  fav3.forEach((x, i) => K.remember(H3, 't', def(x.id.slice(7), x.n, i, true)));
  for (let i = 0; i < 60; i++) K.remember(H3, 't', def('toast.n' + String(i).padStart(6, '0'), '新的' + i, 100 + i, false));
  const L3 = K.load(H3).t;
  t.eq(L3.length, K.CAP, '存檔仍然最多 ' + K.CAP + ' 份');
  t.eq(fav3.filter((x) => L3.some((d) => d.i === x.id.slice(7))).length, K.FAVCAP, '收藏的 ' + K.FAVCAP + ' 份做法全部留著（可以一直照著再做）');
  t.ok(L3.some((d) => d.i === 'toast.n000059'), '剛做的那份一定留著');
  // 收藏已經從共用收藏刪掉（只剩存檔裡舊的 f 標記）：可以被淘汰
  const st4 = {}; const H4 = { ext: (id) => st4[id], setExt: (id, v) => { st4[id] = JSON.parse(JSON.stringify(v)); }, snap: () => ({ inv: {}, items: [] }) };
  K.remember(H4, 't', def('toast.old0001', '舊收藏', 0, true));
  for (let i = 0; i < K.CAP; i++) K.remember(H4, 't', def('toast.m' + String(i).padStart(6, '0'), 'm' + i, 1 + i, false));
  t.ok(!K.load(H4).t.some((d) => d.i === 'toast.old0001'), '收藏已經刪掉的舊做法照一般規則淘汰');
  // 存檔被改成全部都「收藏」（超過上限）：仍然維持在 ' + K.CAP + ' 份內，不會無限長
  const st5 = {}; const fav5 = mkItems('recipe.toast.', K.CAP + 5);
  const H5 = { ext: (id) => st5[id], setExt: (id, v) => { st5[id] = JSON.parse(JSON.stringify(v)); }, snap: () => ({ inv: {}, items: fav5 }) };
  fav5.forEach((x, i) => K.remember(H5, 't', def(x.id.slice(7), x.n, i, true)));
  t.eq(st5.mini.t.length, K.CAP, '收藏資料被竄改到超過上限：存檔仍然最多 ' + K.CAP + ' 份');
  for (let i = 0; i < 45; i++) K.remember(H, 'd', { i: 'drink.y' + String(i).padStart(6, '0'), n: '蜜桃烏龍燕麥拿鐵・半糖少冰・椰果＋珍珠', p: 58, u: { en: 3, mood: 6, food: 8, min: 3 }, c: { cup: 'takeaway', base: 'oolong', milk: 'oat', sugar: 5, ice: 'less', adds: ['coconut', 'pearl'] }, a: i, f: 0 });
  const size = JSON.stringify(store.mini).length;
  t.ok(size < 20000, '40 份吐司＋40 杯飲品的存檔只有 ' + size + ' 字（上限 60000）');
  t.eq(K.load(H).d.length, 40, '飲品也最多 40 份');
  // 存檔被改過：怪代號、蓋掉目錄裡原本的東西、加錢的效果
  store.mini.t.push({ i: 'bread.white', n: '假的白吐司', u: { food: 1 } }, { i: 'toast.<script>', n: 'x' }, { i: 'toast.evil001', n: '加錢吐司', u: { coin: 99999, food: 3 } }, null, 7);
  // 模擬重新整理：新的頁面（新的物品目錄），NeonHost 比模組晚出現
  const w2 = boot();
  const mod = w2.NeonMods.find((x) => x.id === 'mini');
  t.eq(w2.NeonCatalog.get('toast.x000044'), null, '新頁面還沒註冊前目錄裡沒有');
  mod.init(H);
  t.eq(w2.NeonCatalog.name('toast.x000044'), '吐司44', 'init 時重新註冊：名字回來了');
  t.eq(w2.NeonCatalog.get('toast.x000044').cat, '料理', '吐司是「料理」');
  t.eq(w2.NeonCatalog.get('drink.y000044').cat, '飲料', '飲品是「飲料」（可以拿來搭配吐司）');
  t.eq(w2.NeonCatalog.name('bread.white'), '白吐司', '存檔裡的假資料蓋不掉原本的白吐司');
  t.eq(w2.NeonCatalog.get('toast.<script>'), null, '怪代號不會註冊');
  t.eq(JSON.stringify(w2.NeonCatalog.get('toast.evil001').use), JSON.stringify({ food: 3 }), '被改過的效果只留合法的（不會加錢）');
  // 讀檔（load）事件也會重新註冊
  const w3 = boot(); const mod3 = w3.NeonMods.find((x) => x.id === 'mini');
  const store2 = {}; const H2 = { ext: (id) => store2[id], setExt: (id, v) => { store2[id] = v; }, snap: () => ({ inv: {} }) };
  mod3.init(H2);
  t.eq(w3.NeonCatalog.get('toast.fav0001'), null, '剛啟動時（標題畫面）沒有存檔資料');
  store2.mini = JSON.parse(JSON.stringify(store.mini));
  t.eq(mod3.on('load', {}, {}), false, 'load 事件不接手（回傳 false）');
  t.eq(w3.NeonCatalog.name('toast.fav0001'), '收藏的', '讀檔後重新註冊');
  t.eq(mod3.on('tick', {}, {}), false, 'tick 不做事');
  // NeonHost 先出現、模組後載入：會自己 register
  let reg = 0; boot({ register: (m) => { if (m.id === 'mini') reg++; }, ext: () => null, snap: () => ({ inv: {} }) });
  t.eq(reg, 1, 'NeonHost 先出現時，模組載入就自己註冊');
};
