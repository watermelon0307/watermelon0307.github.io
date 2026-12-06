/* 新霓市・交互引擎（os/neon/place.js）的資料與規則測試——不用瀏覽器（Node vm）
   資料完整：代號不重複、24 種家具都在而且有真實效果、引用的物品代號都在物品目錄、每個效果都在 modules.md 的單次上限內、旗標名稱合法。
   規則：營業時間、停電、需要維護、9 種狀態、冷卻、每天次數、用量、房租、購物袋與折扣、補貨與新品輪替、班次打卡、薪資、找零、收銀客人、花盆、信箱、
         一次 H.apply 失敗時什麼都不記、進度大小。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');

function boot() {
  const win = { console, Math, JSON, Object, Array, String, Number, Date, RegExp, Error };
  win.window = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  for (const f of ['os/neon/catalog.js', 'os/neon/place.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return win;
}

// modules.md 的單次上限（跟 NeonCity.dc.html 的 hostCheck 一樣）
const FK = /^[a-z][a-z0-9_.:-]{0,47}$/i, IK = /^[a-z0-9][a-z0-9_.:-]{0,47}$/i;
const OKK = ['coin', 'en', 'food', 'mood', 'fans', 'clues', 'ap', 'min', 'attr', 'ta', 'rep', 'flags', 'items', 'itemsDel', 'inv'];
const DISTS = ['core', 'alley', 'academy', 'port', 'green', 'sea'], ATTRS = ['cha', 'int', 'phy', 'eq', 'cre', 'fin', 'hp'];
function fxErr(fx) {
  const int = (v) => typeof v === 'number' && isFinite(v) && Math.round(v) === v;
  for (const k of Object.keys(fx)) if (OKK.indexOf(k) < 0) return '不認得的鍵 ' + k;
  if (fx.coin != null && (!int(fx.coin) || Math.abs(fx.coin) > 20000)) return 'coin';
  for (const k of ['en', 'food', 'mood']) if (fx[k] != null && (typeof fx[k] !== 'number' || Math.abs(fx[k]) > 40)) return k;
  if (fx.ap != null && (!int(fx.ap) || fx.ap < 0 || fx.ap > 3)) return 'ap';
  if (fx.min != null && (!int(fx.min) || fx.min < 0 || fx.min > 240)) return 'min';
  if (fx.attr) for (const k of Object.keys(fx.attr)) if (ATTRS.indexOf(k) < 0 || !int(fx.attr[k]) || Math.abs(fx.attr[k]) > 3) return 'attr ' + k;
  if (fx.rep) for (const k of Object.keys(fx.rep)) if (DISTS.indexOf(k) < 0 || !int(fx.rep[k]) || Math.abs(fx.rep[k]) > 10) return 'rep ' + k;
  if (fx.flags) for (const k of Object.keys(fx.flags)) { const v = fx.flags[k]; if (!FK.test(k) || !(v === null || typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' && v.length <= 40))) return 'flag ' + k; }
  if (fx.items) { if (!Array.isArray(fx.items) || fx.items.length > 5) return 'items'; for (const it of fx.items) if (!IK.test(it.id) || !it.n || it.n.length > 24) return 'item ' + it.id; }
  if (fx.inv) { const ks = Object.keys(fx.inv); if (ks.length > 12) return 'inv 太多項'; for (const k of ks) if (!IK.test(k) || !int(fx.inv[k]) || Math.abs(fx.inv[k]) > 30) return 'inv ' + k; }
  return '';
}

// 假的新霓市：只做規則需要的部分（扣錢、扣材料、時間、旗標、收藏），規則跟 hostCheck 一樣嚴格
function fakeHost(win, o) {
  const st = Object.assign({ scr: 'city', day: 1, min: 480, ap: 10, coin: 30000, en: 80, food: 70, mood: 60, attr: { cha: 10, int: 12, phy: 10, eq: 12, cre: 10, fin: 10, hp: 10 }, rep: {}, flags: {}, items: [], inv: {}, home: 'green', homeDist: 'alley', homeName: '青禾公寓', wx: 'clear', season: 'winter', dist: 'alley', atHome: true, locName: '我的家' }, o || {});
  let ext = {}, opt = {};
  const H = {
    st, logs: [], applied: [],
    snap: () => Object.assign(JSON.parse(JSON.stringify(st)), { hhmm: String(Math.floor(st.min / 60)).padStart(2, '0') + ':' + String(st.min % 60).padStart(2, '0'), night: st.min >= 1140 || st.min < 300, wxName: '晴', date: { y: 2026, m: 12, d: 6 } }),
    check: (fx) => ({ ok: !fxErr(fx), err: fxErr(fx) }),
    apply: (fx) => {
      const e = fxErr(fx); if (e) return { ok: false, err: '格式不對：' + e };
      if (fx.coin != null && st.coin + fx.coin < 0) return { ok: false, err: '霓幣不夠' };
      if (fx.ap && st.ap < fx.ap) return { ok: false, err: '行動力不夠' };
      if (fx.min && st.min + fx.min > 1440) return { ok: false, err: '太晚了，今天來不及' };
      if (fx.inv) for (const k of Object.keys(fx.inv)) if ((st.inv[k] || 0) + fx.inv[k] < 0) return { ok: false, err: '缺少材料：' + win.NeonCatalog.name(k) };
      if (fx.coin) st.coin += fx.coin; if (fx.min) st.min += fx.min; if (fx.ap) st.ap -= fx.ap;
      for (const k of ['en', 'food', 'mood']) if (fx[k]) st[k] = Math.max(0, Math.min(100, st[k] + fx[k]));
      if (fx.inv) for (const k of Object.keys(fx.inv)) { const v = (st.inv[k] || 0) + fx.inv[k]; if (v > 0) st.inv[k] = v; else delete st.inv[k]; }
      if (fx.attr) for (const k of Object.keys(fx.attr)) st.attr[k] += fx.attr[k];
      if (fx.rep) for (const k of Object.keys(fx.rep)) st.rep[k] = (st.rep[k] || 0) + fx.rep[k];
      if (fx.flags) for (const k of Object.keys(fx.flags)) { if (fx.flags[k] === null) delete st.flags[k]; else st.flags[k] = fx.flags[k]; }
      if (fx.items) for (const it of fx.items) if (!st.items.some((y) => y.id === it.id)) st.items.push(Object.assign({ day: st.day }, it));
      H.applied.push(JSON.parse(JSON.stringify(fx)));
      return { ok: true };
    },
    ext: (id) => (ext[id] == null ? ext[id] : JSON.parse(JSON.stringify(ext[id]))),
    setExt: (id, v) => { ext[id] = JSON.parse(JSON.stringify(v)); },
    opt: (k) => opt[k], setOpt: (k, v) => { opt[k] = v; },
    log: (t) => H.logs.push(t), toast: () => {}, feed: () => {}, refresh: () => {}, busy: () => false
  };
  return H;
}

module.exports = async function (t) {
  const win = boot();
  const P = win.NeonPlace, C = win.NeonCatalog;
  t.ok(!!P && !!C, '載入 place.js 與物品目錄');
  if (!P) return;
  const D = P.D, R = P.R;
  const ctxOf = (H, x, extra) => Object.assign({ s: H.snap(), x: x || R.blank(), relax: false, pet: '', bag: {} }, extra || {});
  const all = D.HOME.concat(D.LOBBY, D.STORE);

  t.section('資料完整');
  const codes = all.map((o) => o.code);
  t.eq(new Set(codes).size, codes.length, '物件代號不重複');
  t.ok(all.every((o) => /^(HM|AP|OL)-\d{3}$/.test(o.code)), '物件代號格式 HM-001／AP-001／OL-001');
  t.ok(all.every((o) => D.TYPES[o.type]), '每個物件都是 12 種交互類型之一');
  t.eq(Object.keys(D.TYPES).length, 12, '交互類型 12 種');
  t.eq(Object.keys(D.TYPES).filter((k) => all.some((o) => o.type === k)).length, 12, '12 種交互類型都有物件用到');
  t.eq(Object.keys(D.STATES).sort(), ['busy', 'closed', 'cool', 'done', 'fix', 'lack', 'locked', 'ready', 'taken'], '9 種狀態');
  t.ok(all.every((o) => new Set(o.actions.map((a) => a.id)).size === o.actions.length), '每個物件的動作 id 不重複');
  t.ok(all.every((o) => o.actions.every((a) => a.label || a.lab)), '每個動作都有名稱');
  const FURN = ['床鋪', '衣櫃', '化妝台', '全身鏡', '窗戶', '書桌', '電腦', '電視', '沙發', '冰箱', '烤箱', '吐司機', '咖啡機／飲料機', '料理台', '餐桌', '洗衣機', '音響', '畫架', '花盆', '水族箱', '寵物床', '玩偶櫃', '電燈', '智慧終端'];
  FURN.forEach((n) => { const o = D.HOME.find((x) => x.name === n); t.ok(!!o, '住宅家具：' + n); if (o) t.ok(o.actions.some((a) => !a.aux && !a.soon && (a.fx || a.post || a.ui || a.mini || a.needs || a.dyn)), n + ' 有真的會改數值或進度的動作'); });
  t.eq(D.ROOMS.map((r) => r[1]), ['臥室', '客廳', '廚房', '浴室', '工作室', '陽台', '玄關', '公寓大堂'], '八個房間膠囊');
  t.ok(D.ROOMS.slice(0, 7).every((r) => D.HOME.some((o) => o.room === r[0])), '每個房間都有物件');
  ['門禁', '電梯與樓梯', '信箱', '快遞櫃', '管理處', '住戶公告欄', '大堂沙發', '自動販賣機', '公共洗衣房', '垃圾分類區'].forEach((n) => t.ok(D.LOBBY.some((o) => o.name === n), '公寓大堂：' + n));
  const cooler = D.OBJ['OL-001'];
  t.eq(cooler && cooler.name, '冷藏櫃', 'OL-001 是便利商店冷藏櫃');
  t.eq(cooler.actions.map((a) => a.label), ['查看商品', '購買飲料', '查看新品', '補充庫存（店員限定）', '清潔設備（店員限定）'], 'OL-001 的五個動作');
  ['便當與生鮮櫃', '零食貨架', '日用品架', '關東煮', '微波爐', '收銀台', '包裹櫃'].forEach((n) => t.ok(D.STORE.some((o) => o.name === n), '便利商店：' + n));
  t.eq(D.VENUES.cvs.hours, [0, 24], '便利商店 24 小時');
  t.eq(D.VENUES.cvs.near, ['舊巷夜市', '外送站'], '便利商店在舊巷夜市、外送站附近');
  Object.keys(D.FIX).forEach((k) => t.ok(D.HOME.some((o) => o.fix === k), '會壞的電器有對應物件：' + k));
  t.ok(D.HOME.filter((o) => o.fix).every((o) => o.actions.some((a) => a.id === 'repair' && a.fixAct)), '每個會壞的電器旁邊都能叫維修');

  t.section('物品代號都在目錄裡');
  const refs = new Set();
  all.forEach((o) => o.actions.forEach((a) => { Object.keys((a.needs || {}).inv || {}).forEach((k) => refs.add(k)); Object.keys((a.fx || {}).inv || {}).forEach((k) => refs.add(k)); }));
  D.RECIPES.forEach((r) => { Object.keys(r.inv).forEach((k) => refs.add(k)); refs.add(r.out); });
  D.SHELVES.forEach((s) => s.items.forEach((k) => refs.add(k)));
  D.NEWPOOL.concat(D.VEND).forEach((k) => refs.add(k));
  Object.keys(D.DOSE).forEach((k) => refs.add(D.DOSE[k].code));
  D.TXT.where.forEach((w) => refs.add(w[0]));
  D.TXT.letters.forEach((l) => Object.keys(l.gift || {}).forEach((k) => refs.add(k)));
  refs.add('gift.flower'); refs.add('gift.plush');
  const missing = [...refs].filter((k) => !C.get(k));
  t.eq(missing, [], '引用的物品代號都在 NeonCatalog（含 place.* 自己加的）');
  Object.keys(D.ITEMS).forEach((k) => { const it = C.get(k); t.ok(!!it && /^place\./.test(k), '自己加的物品用 place. 開頭並且加進目錄：' + k); if (it && it.use) t.eq(fxErr(it.use), '', k + ' 的使用效果在上限內'); });
  t.ok(D.TXT.where.every((w) => { const sh = D.SHELVES.find((s) => s.items.indexOf(w[0]) >= 0); return sh && sh.k === w[1]; }), '「問位置」的答案跟貨架一致');
  t.ok(new Set(D.SHELVES.flatMap((s) => s.items)).size === D.SHELVES.flatMap((s) => s.items).length, '每樣商品只放在一個貨架');
  t.ok(D.TXT.interview.every((q) => q.a.length === 3 && q.ok >= 0 && q.ok < 3), '面試題每題 3 個選項、答案在範圍內');
  t.ok(D.RECIPES.every((r) => C.get(r.out) && C.get(r.out).use), '每道菜做好都可以吃');

  t.section('每個動作的效果都在單次上限內（各種情況亂數跑）');
  const H0 = fakeHost(win);
  let bad = [], n = 0;
  const seeds = [{}, { min: 1200, wx: 'rain' }, { min: 600, flags: { 'pet.has': true } }, { min: 700, flags: { 'home.broken': 'washer' } }, { day: 40, min: 900, rep: { alley: 70 } }, { home: 'core', homeDist: 'core', homeName: '天際高級公寓' }];
  for (const sd of seeds) {
    const H = fakeHost(win, sd), x = R.blank();
    x.h.pl = { d: 1, w: 1, n: 3 }; x.h.wash = { e: 0, q: 2 }; x.pk = [{ id: 'p1', d: 1, inv: { 'cvs.water': 2 } }]; R.restock(x, H.st.day);
    const c = ctxOf(H, x);
    for (const o of all) for (const a of o.actions) { if (a.ui || a.nav || a.soon || a.mini) continue; const p = R.plan(c, o, a); n++; const e = fxErr(p.fx); if (e) bad.push(o.code + ':' + a.id + ' ' + e); }
  }
  t.eq(bad, [], '全部 ' + n + ' 次計畫的 fx 都合規則');
  t.ok(all.every((o) => o.actions.every((a) => !a.min || (a.min > 0 && a.min <= 240))), '每個動作花的時間 ≤ 240 分');
  t.eq(fxErr(R.tidy({ food: 44, mood: -50, en: 0, min: 300 })), '', 'tidy 會把超過的值夾回上限');
  const rp = R.plan(ctxOf(fakeHost(win, { flags: { 'home.broken': 'tv' } })), D.OBJ['AP-005'], D.OBJ['AP-005'].actions.find((a) => a.id === 'repair'));
  t.eq(rp.fx.flags, { 'home.broken': null }, '叫維修會清掉 home.broken');
  t.ok(FK.test('home.broken') && FK.test('city.blackout') && FK.test('pet.has'), '共用旗標名稱合法');

  t.section('營業時間、停電、需要維護');
  t.eq([R.isOpen([9, 21], 539), R.isOpen([9, 21], 540), R.isOpen([9, 21], 1259), R.isOpen([9, 21], 1260)], [false, true, true, false], '09:00 開、21:00 關（邊界）');
  t.eq([R.isOpen([22, 6], 1320), R.isOpen([22, 6], 100), R.isOpen([22, 6], 360), R.isOpen([0, 24], 1439)], [true, true, false, true], '跨午夜的營業時間、24 小時');
  t.eq(R.hrs([9, 21]), '09:00–21:00', '營業時間文字');
  {
    const H = fakeHost(win, { min: 480 }), c = ctxOf(H), desk = D.OBJ['AP-005'];
    const st = R.state(c, desk), ck = R.check(c, desk, desk.actions[0]);
    t.eq(st.k, 'closed', '管理處 08:00 暫停營業');
    t.eq(ck.why, '暫停營業（營業時間 09:00–21:00）', '原因寫出營業時間');
    t.ok(R.check(c, desk, desk.actions.find((a) => a.id === 'info')).ok, '房租與輕鬆模式的說明打烊也看得到');
  }
  {
    const H = fakeHost(win, { day: 5, flags: { 'city.blackout': 5 } }), c = ctxOf(H);
    t.ok(R.blackout(c.s), '停電旗標＝今天');
    t.eq(R.state(c, D.OBJ['HM-015']).label, '暫停營業（停電）', '停電：冰箱暫停');
    t.eq(R.state(c, D.OBJ['HM-001']).k, 'ready', '停電：床鋪照樣能用');
    t.eq(R.state(c, D.OBJ['OL-002']).k, 'closed', '停電：便利商店暫停營業');
    t.eq(R.check(c, D.OBJ['AP-002'], D.OBJ['AP-002'].actions[0]).why, '暫停營業（停電）', '停電：電梯不能搭');
    t.ok(R.check(c, D.OBJ['AP-002'], D.OBJ['AP-002'].actions[1]).ok, '停電：還可以走樓梯');
    const H2 = fakeHost(win, { day: 6, flags: { 'city.blackout': 5 } });
    t.ok(!R.blackout(ctxOf(H2).s), '停電只算那一天');
  }
  {
    const H = fakeHost(win, { min: 600, flags: { 'home.broken': 'washer' } }), c = ctxOf(H), w = D.OBJ['HM-022'];
    t.eq(R.broken(c.s), 'washer', '讀得到 home.broken');
    t.eq(R.state(c, w).k, 'fix', '壞掉的洗衣機：需要維護');
    const rep = w.actions.find((a) => a.id === 'repair');
    t.ok(R.visible(c, w, rep) && R.check(c, w, rep).ok, '洗衣機旁邊可以叫維修');
    t.ok(!R.visible(c, D.OBJ['HM-009'], D.OBJ['HM-009'].actions.find((a) => a.id === 'repair')), '沒壞的電視不顯示叫維修');
    const r = R.exec(H, c, w, rep, R.plan(c, w, rep));
    t.ok(r.ok && !H.st.flags['home.broken'] && H.st.coin === 30000 - 500 && H.st.min === 660, '維修成功：扣 500 NC、花 60 分、清掉旗標');
    t.eq(R.broken(fakeHost(win, { flags: { 'home.broken': 'spaceship' } }).snap()), '', '不認得的故障名稱不理');
  }

  t.section('9 種狀態都會出現');
  {
    const H = fakeHost(win, { min: 600 }), x = R.blank(); R.restock(x, 1);
    const c = ctxOf(H, x);
    t.eq(R.state(c, D.OBJ['HM-012']).k, 'locked', '未解鎖：沒有寵物的寵物床');
    t.eq(R.state(c, D.OBJ['HM-012']).label, '未解鎖（還沒有寵物）', '未解鎖的原因');
    t.eq(R.state(c, D.OBJ['HM-001']).k, 'ready', '可使用：床鋪');
    t.eq(R.state(c, D.OBJ['HM-015']).k, 'lack', '缺少材料：空冰箱');
    t.eq(R.state(c, D.OBJ['HM-022']).label, '缺少材料（洗衣精）', '缺少材料：沒有洗衣精的洗衣機');
    {
      // 只缺霓幣：所有動作都不能做時，卡片不能顯示「可使用」
      const Hc = fakeHost(win, { min: 600, day: 3, coin: 20 }), cc = ctxOf(Hc, x), lb = D.OBJ['AP-009'];
      const sc = R.state(cc, lb);
      t.ok(sc.k !== 'ready', '霓幣 20 NC：公共洗衣房不是「可使用」');
      t.eq(sc.k, 'lack', '霓幣不夠：顯示缺少材料（灰色狀態）');
      t.ok(/霓幣不夠/.test(sc.label), '狀態寫出霓幣不夠');
      t.eq(R.state(ctxOf(fakeHost(win, { min: 600, day: 3, coin: 30 }), x), lb).k, 'ready', '剛好 30 NC：可使用');
    }
    x.h.wash = { e: R.T(c.s) + 30, q: 2 };
    t.eq(R.state(c, D.OBJ['HM-022']).label, '使用中（還要 30 分）', '使用中：洗衣機在洗');
    x.h.wash.e = R.T(c.s) - 1;
    t.eq(R.state(c, D.OBJ['HM-022']).k, 'done', '完成：洗好的衣服');
    const tv = D.OBJ['HM-009'];
    tv.actions.forEach((a) => R.commit(c, tv, a, R.plan(c, tv, a)));
    t.eq(R.state(c, tv).k, 'cool', '冷卻中：電視兩個節目都看過');
    t.ok(/^冷卻中（還要 \d+ 分）$/.test(R.state(c, tv).label), '冷卻中寫出還要幾分');
    const H2 = fakeHost(win, { min: 450 });
    t.eq(R.state(ctxOf(H2, x), D.OBJ['AP-007']).k, 'taken', '已被占用：早上的大堂沙發');
    t.ok(/^已被占用/.test(R.check(ctxOf(H2, x), D.OBJ['AP-007'], D.OBJ['AP-007'].actions[0]).why), '已被占用時動作變灰');
    x.tr = 1;
    t.eq(R.state(c, D.OBJ['AP-010']).k, 'done', '完成：今天的垃圾分好了');
    t.eq(R.state(ctxOf(fakeHost(win, { min: 480 }), x), D.OBJ['AP-005']).k, 'closed', '暫停營業：管理處還沒開');
    t.eq(R.state(ctxOf(fakeHost(win, { flags: { 'home.broken': 'tv' } }), x), tv).k, 'fix', '需要維護：電視壞了');
    // 亂數跑：任何情況都只會是 9 種之一
    const ks = Object.keys(D.STATES); let odd = [];
    for (let i = 0; i < 300; i++) {
      const Hx = fakeHost(win, { day: 1 + (i % 50), min: (i * 97) % 1440, wx: ['clear', 'rain', 'fog', 'storm', 'neon'][i % 5], coin: i % 7 ? 30000 : 0, flags: i % 11 === 0 ? { 'city.blackout': 1 + (i % 50) } : i % 13 === 0 ? { 'home.broken': Object.keys(D.FIX)[i % 10], 'pet.has': true } : {}, inv: i % 3 ? { 'bread.white': 2, 'daily.detergent': 1, 'cvs.bento': 1 } : {} });
      const xx = R.blank(); R.restock(xx, Hx.st.day); if (i % 4 === 0) xx.h.pl = { d: 1, w: Hx.st.day - (i % 5), n: i % 4 }; if (i % 6 === 0) xx.job.h = 1;
      const cc = ctxOf(Hx, xx);
      for (const o of all) { const s0 = R.state(cc, o); if (ks.indexOf(s0.k) < 0 || ['ok', 'warn', 'off', 'bad'].indexOf(s0.tone) < 0) odd.push(o.code + ' ' + s0.k); }
    }
    t.eq(odd, [], '300 種情況 × 全部物件：狀態一定是 9 種之一');
  }

  t.section('冷卻、每天次數、用量');
  {
    const H = fakeHost(win, { min: 600 }), x = R.blank(), c = ctxOf(H, x), bed = D.OBJ['HM-001'], make = bed.actions.find((a) => a.id === 'make');
    t.ok(R.exec(H, c, bed, make, R.plan(c, bed, make)).ok, '整理床鋪');
    t.eq(H.st.mood, 63, '心情 +3');
    t.eq(R.check(ctxOf(H, x), bed, make).why, '今天已經做過了（明天再來）', '每天一次：今天不能再做');
    H.st.day = 2; H.st.min = 450;
    t.ok(R.check(ctxOf(H, x), bed, make).ok, '隔天又可以');
    const nap = bed.actions.find((a) => a.id === 'nap'), c2 = ctxOf(H, x);
    R.exec(H, c2, bed, nap, R.plan(c2, bed, nap));
    t.eq(R.check(ctxOf(H, x), bed, nap).why, '冷卻中（還要 180 分）', '分鐘冷卻：從做完開始算');
    const desk = D.OBJ['HM-023'], study = desk.actions.find((a) => a.id === 'study');
    for (let i = 0; i < 2; i++) { const cc = ctxOf(H, x); t.ok(R.exec(H, cc, desk, study, R.plan(cc, desk, study)).ok, '讀書第 ' + (i + 1) + ' 次'); }
    t.eq(R.check(ctxOf(H, x), desk, study).why, '今天的次數用完了（每天 2 次）', '讀書每天上限 2 次');
    t.eq(H.st.attr.int, 14, '智力 +1 兩次');
    H.st.min = 1200; x.h.lamp.on = 0;
    t.eq(R.check(ctxOf(H, x), desk, desk.actions.find((a) => a.id === 'write')).why, '太暗了，先把電燈打開', '晚上沒開燈不能寫作');
    // 洗衣精：一罐 16 份
    const w = D.OBJ['HM-022'], H3 = fakeHost(win, { min: 600 }), x3 = R.blank();
    t.eq(R.check(ctxOf(H3, x3), w, w.actions[0]).why, '缺少材料：洗衣精', '沒有洗衣精不能洗');
    H3.st.inv['daily.detergent'] = 1;
    const c3 = ctxOf(H3, x3), fake = { id: 'wash', dose: ['det', 2], min: 5 }, p3 = R.plan(c3, w, fake);
    t.eq(p3.fx.inv, { 'daily.detergent': -1 }, '用完了就開新的一罐（背包扣 1）');
    R.exec(H3, c3, w, fake, p3);
    t.eq([x3.h.dose.det, H3.st.inv['daily.detergent'] || 0], [14, 0], '新的一罐 16 份，用掉 2 份剩 14');
    const p4 = R.plan(ctxOf(H3, x3), w, fake); t.ok(!p4.fx.inv, '罐子裡還有就不再扣背包');
    // 失敗時什麼都不記
    const H5 = fakeHost(win, { min: 600, coin: 10 }), x5 = R.blank(), lw = D.OBJ['AP-009'], use = lw.actions[0];
    t.eq(R.check(ctxOf(H5, x5), lw, use).why, '霓幣不夠（要 30 NC）', '公共洗衣房：霓幣不夠');
    const r5 = R.exec(H5, ctxOf(H5, x5), lw, use, R.plan(ctxOf(H5, x5), lw, use));
    t.ok(!r5.ok && r5.err === '霓幣不夠' && !x5.lb.w && H5.st.coin === 10, 'H.apply 失敗：不扣錢、不開始洗、錯誤訊息照實回傳');
    const H6 = fakeHost(win, { min: 1430 }), x6 = R.blank(), sofa = D.OBJ['HM-008'];
    t.eq(R.check(ctxOf(H6, x6), sofa, sofa.actions[0]).why, '太晚了，今天來不及', '過午夜的動作會被擋');
  }

  t.section('房租（每 30 天一期，輕鬆模式不收，遲繳只提醒）');
  {
    const x = R.blank(), s = (day, home) => ({ day, home: home || 'green' });
    t.eq(R.rentInfo(s(25), x, false).canPay, false, '第 25 天還不能繳');
    t.eq(R.rentInfo(s(26), x, false).canPay, true, '第 26 天（到期前 5 天）可以繳');
    t.eq([R.rentInfo(s(31), x).due, R.rentInfo(s(31), x).period, R.rentInfo(s(33), x).late], [31, 2, 2], '第 2 期第 31 天到期，第 33 天遲繳 2 天');
    t.eq([R.rentInfo(s(30, 'attic'), x).amount, R.rentInfo(s(30), x).amount, R.rentInfo(s(30, 'core'), x).amount], [2500, 5000, 9000], '租金依住處');
    t.eq(R.rentInfo(s(40), x, true).canPay, false, '輕鬆模式不收房租');
    const H = fakeHost(win, { day: 31, min: 600 }), desk = D.OBJ['AP-005'], rent = desk.actions[0], c = ctxOf(H, x);
    t.ok(R.check(c, desk, rent).ok, '到期可以在管理處繳');
    t.ok(R.exec(H, c, desk, rent, R.plan(c, desk, rent)).ok && H.st.coin === 25000, '繳了 5000 NC');
    t.eq([x.rent.p, R.rentInfo(H.snap(), x).due], [2, 61], '繳完下一期第 61 天');
    t.ok(/第 61 天才要繳/.test(R.check(ctxOf(H, x), desk, rent).why), '繳過就不能再繳一次');
    const Hr = fakeHost(win, { day: 31, min: 600 }), cr = ctxOf(Hr, R.blank(), { relax: true });
    t.eq(R.check(cr, desk, rent).why, '輕鬆模式：不收房租', '輕鬆模式時房租按鈕變灰並寫原因');
    const H2 = fakeHost(win, { day: 31, min: 600, coin: 100 });
    t.eq(R.check(ctxOf(H2, R.blank()), desk, rent).why, '霓幣不夠（要 5000 NC）', '錢不夠繳房租');
    const mail = R.mail(H.snap(), R.blank(), false);
    t.ok(mail.some((m) => m.bill && /第 2 期/.test(m.t)), '到期前信箱有房租帳單');
    t.ok(!R.mail(H.snap(), R.blank(), true).some((m) => m.bill), '輕鬆模式不寄帳單');
    t.ok(!R.mail(fakeHost(win, { day: 20 }).snap(), R.blank(), false).some((m) => m.bill), '還沒到期不寄帳單');
    // 輕鬆模式開著的期間不累積房租：關掉後只從下一期開始收
    const xr = R.blank();
    for (let d = 1; d <= 91; d++) R.relaxCover(xr, d);
    t.eq(R.rentInfo(s(91), xr, false).late, 0, '開輕鬆模式 90 天後關掉，late 是 0');
    t.eq(R.rentInfo(s(91), xr, false).due, 121, '關掉後下一期第 121 天才到期');
    const xr2 = R.blank(); R.relaxCover(xr2, 100);
    t.eq([R.rentInfo(s(100), xr2, false).late, R.rentInfo(s(100), xr2, false).period], [0, 5], '第 100 天關掉輕鬆模式：不補收第 2～4 期');
    const xr3 = R.blank(); xr3.rent.p = 6; t.eq(R.relaxCover(xr3, 40), false, '已經預繳的期數不會被往回改');
    t.eq(xr3.rent.p, 6, '預繳期數保留');
  }

  t.section('購物袋、折扣、庫存、新品輪替');
  {
    const H = fakeHost(win, { coin: 30000 }), x = R.blank(); R.restock(x, 1);
    const bento = R.price('cvs.bento');
    t.eq(bento, Math.round(65 * 0.85), '便當照舊巷物價 0.85');
    let cart = R.cart({ 'cvs.bento': 2 }, H.snap(), x.sh.s, false);
    t.eq([cart.sub, cart.disc, cart.total, cart.ok], [bento * 2, 0, bento * 2, true], '一般價');
    H.st.rep.alley = 59; t.eq(R.cart({ 'cvs.bento': 2 }, H.snap(), x.sh.s, false).disc, 0, '舊巷聲望 59 沒有折扣');
    H.st.rep.alley = 60; cart = R.cart({ 'cvs.bento': 2 }, H.snap(), x.sh.s, false);
    t.eq(cart.disc, Math.round(bento * 2 * 0.05), '舊巷聲望 60：九五折');
    t.eq(R.cart({ 'cvs.bento': 1 }, H.snap(), x.sh.s, true).fee, 20, '寄到家運費 20 NC');
    t.ok(R.cart({ 'cvs.bento': 99 }, H.snap(), x.sh.s, false).errs.some((e) => /庫存只剩/.test(e)), '超過庫存要調整');
    t.ok(!R.cart({}, H.snap(), x.sh.s, false).ok, '空的購物袋不能結帳');
    const many = {}; D.SHELVES[3].items.concat(D.SHELVES[2].items).slice(0, 13).forEach((k) => { many[k] = 1; });
    t.ok(R.cart(many, H.snap(), x.sh.s, false).errs.some((e) => /最多 12 種/.test(e)), '購物袋最多 12 種');
    const Hp = fakeHost(win, { coin: 50 });
    const cp = R.cart({ 'cvs.bento': 1 }, Hp.snap(), x.sh.s, false);
    t.ok(!cp.ok && cp.errs.some((e) => /霓幣不夠，還差 \d+ NC/.test(e)), '霓幣不夠時寫出還差多少');
    t.eq(x.sh.s['cvs.bento'], 6, '每天早上便當補到 6 個');
    x.sh.s['cvs.bento'] = 1; t.ok(!R.restock(x, 1), '同一天不重補');
    t.ok(R.restock(x, 2) && x.sh.s['cvs.bento'] === 6, '隔天早上補貨');
    const w1 = R.newItems(1), w1b = R.newItems(7), w2 = R.newItems(8);
    t.eq(w1, w1b, '同一週新品一樣');
    t.ok(w1.join() !== w2.join(), '下一週換一批');
    t.ok(D.NEWPOOL.every((k) => R.onSale(k, 1) === (w1.indexOf(k) >= 0)), '不是本週新品的輪替商品不上架');
    R.restock(x, 9); t.ok(D.NEWPOOL.every((k) => (x.sh.s[k] > 0) === (R.newItems(9).indexOf(k) >= 0)), '新品的庫存跟著輪替');
    const c = ctxOf(H, x); const r0 = R.receipt(c, [['cvs.bento', 2, bento]], 6, 20, true);
    t.eq([r0.no, r0.t, r0.h], [1, bento * 2 - 6 + 20, 1], '電子收據金額＝小計−折扣＋運費');
    t.ok(/九五折 −6 NC/.test(R.receiptText(r0)) && /明天到公寓快遞櫃/.test(R.receiptText(r0)), '收據寫出折扣與寄送');
    for (let i = 0; i < 40; i++) R.receipt(c, [['cvs.water', 1, 10]], 0, 0, false);
    t.eq(x.rc.length, 30, '消費紀錄只留最近 30 筆');
  }

  t.section('店員：面試、打卡、薪資、收銀、補貨');
  {
    const qs = R.interviewQs(3, 0);
    t.eq(new Set(qs).size, 3, '面試 3 題不重複');
    t.eq(R.interviewQs(3, 0), qs, '同一天同一次面試題目一樣（重新整理不會換題）');
    const x = R.blank(); x.job.h = 1; R.restock(x, 2);
    const at = (min, en, extra) => ctxOf(fakeHost(win, Object.assign({ day: 2, min, en: en == null ? 80 : en }, extra || {})), x);
    t.ok(/還沒到上班時間/.test(R.shiftCheck(at(509), 0)), '08:29 還不能打卡');
    t.eq(R.shiftCheck(at(510), 0), '', '08:30 可以打卡');
    t.eq(R.shiftCheck(at(570), 0), '', '09:30 可以打卡');
    t.ok(/已經過了打卡時間/.test(R.shiftCheck(at(571), 0)), '09:31 不能打卡');
    t.ok(/精力太低/.test(R.shiftCheck(at(540, 10), 0)), '精力太低不能上班');
    t.ok(/停電/.test(R.shiftCheck(at(540, 80, { flags: { 'city.blackout': 2 } }), 0)), '停電不能上班');
    x.job.ld = 2; x.job.lc = 2; t.ok(/兩班/.test(R.shiftCheck(at(1080), 2)), '一天最多兩班');
    x.job.lc = 1; t.eq(R.shiftCheck(at(1080), 2), '', '第二班可以');
    const nh = R.blank(); t.ok(/應徵/.test(R.shiftCheck(ctxOf(fakeHost(win, { min: 540 }), nh), 0)), '還不是店員不能打卡');
    const full = { t: { ho: 1, ck: 1, rs: 1, cs: [[1, 1], [0, 1], [1, 1]], cl: [1, 1, 1] }, pf: 2 };
    t.eq(R.shiftPct(full), 100, '五項都做完：完成度 100%');
    t.eq(R.shiftPct({ t: { ho: 1, ck: 0, rs: 1, cs: [[1, 1]], cl: [1, 0, 0] } }), 10 + 25 + 12 + 5, '部分完成度照比重算');
    t.eq(R.shiftPay(100, 2), 340, '基礎 320 × 100% ＋ 2 個完美結帳 × 10');
    t.eq(R.shiftPay(50, 0), 160, '完成度 50%：160 NC');
    const s0 = fakeHost(win, { en: 100, attr: { cha: 25, int: 25, phy: 25, eq: 25, cre: 25, fin: 25, hp: 25 } }).snap();
    t.ok(R.quickPct(s0) <= 80 && R.shiftPay(R.quickPct(s0), 0) < R.shiftPay(100, 2), '快速完成拿得比認真做少（能力、精力再高也是）');
    t.ok(R.shiftEn(100) < 0 && R.shiftEn(100) >= -40, '下班扣精力在上限內');
    // 跨日沒結算的班：只照真的做完的部分付錢，不能快速完成、不推進時間，但精力照完成度扣
    const sHi = fakeHost(win, { day: 3, min: 450, en: 100, attr: { cha: 25, int: 25, phy: 25, eq: 25, cre: 25, fin: 25, hp: 25 } }).snap();
    for (const real of [{ t: { cs: [], cl: [0, 0, 0] } }, { t: { ho: 1, ck: 1, cs: [[1, 1]], cl: [1, 0, 0] }, pf: 1 }, full]) {
      const cur = Object.assign({ d: 2, s: 2, pf: 0 }, real);
      for (const q of [true, false]) {
        const st = R.settle(cur, sHi, q), pc = R.shiftPct(cur);
        t.eq([st.stale, st.over, st.quick, st.pay, st.fx.min, st.fx.en], [true, true, false, R.shiftPay(pc, cur.pf || 0), undefined, R.shiftEn(pc)], '跨日的班（完成度 ' + pc + '%、quick=' + q + '）薪資照實際完成度、精力照完成度扣、不推進時間');
      }
    }
    t.eq(R.settle({ d: 2, s: 2, t: { cs: [], cl: [0, 0, 0] }, pf: 0 }, sHi, true).pay, 0, '打卡後去睡覺、什麼都沒做：隔天補結算 0 NC');
    t.ok(R.settle(full, sHi, false).fx.en < 0, '跨日補結算仍然扣精力');
    // 同一天、班次已經結束（09:00 班，13:30 才來）：不能快速完成、不推進時間
    const s1330 = fakeHost(win, { day: 2, min: 810, en: 100, attr: { cha: 25, int: 25, phy: 25, eq: 25, cre: 25, fin: 25, hp: 25 } }).snap();
    const late0 = R.settle({ d: 2, s: 0, st: 540, t: { cs: [], cl: [0, 0, 0] }, pf: 0 }, s1330, true);
    t.eq([late0.over, late0.quick, late0.pay, late0.fx.min, late0.fx.en], [true, false, 0, undefined, R.shiftEn(0)], '班次結束後快速完成 → 拒絕：什麼都沒做 0 NC、不推進時間、照樣扣精力');
    t.eq(R.settle({ d: 2, s: 0, st: 540, t: { cs: [], cl: [0, 0, 0] }, pf: 0 }, fakeHost(win, { day: 2, min: 780 }).snap(), true).quick, false, '剛好 13:00（班次結束）也不能快速完成');
    t.ok(/班次時間已經結束/.test(R.workCheck({ d: 2, s: 0 }, s1330)), '班次結束後不能再做班內工作');
    t.eq(R.workCheck({ d: 2, s: 0 }, fakeHost(win, { day: 2, min: 779 }).snap()), '', '班次結束前一分鐘還能做');
    t.ok(/沒有在上班/.test(R.workCheck({ d: 1, s: 0 }, s1330)), '跨日的班不能再做工作');
    t.eq(Object.keys(R.TASK_MIN).filter((k) => !(R.TASK_MIN[k] > 0 && R.TASK_MIN[k] <= 240)), [], '每項工作的分鐘數在 1–240 內');
    const workAll = R.TASK_MIN.ho + R.TASK_MIN.ck + R.TASK_MIN.rs + 3 * R.TASK_MIN.cs + 3 * R.TASK_MIN.cl;
    t.ok(workAll >= 150 && workAll + 30 + R.TASK_MIN.br <= 240 + 45, '五項工作加起來 ' + workAll + ' 分：真的佔掉大部分班次，晚 30 分打卡也做得完');
    // 當天的班：快速完成花時間到下班、扣精力
    const sNow = fakeHost(win, { day: 2, min: 1100, en: 80 }).snap(), stq = R.settle({ d: 2, s: 2, st: 1080, wm: 20, t: { cs: [], cl: [0, 0, 0] }, pf: 0 }, sNow, true);
    t.ok(stq.quick && stq.pay > 0 && stq.fx.min === 220 && stq.fx.en < 0, '當天的班可以快速完成：花時間到下班、扣精力');
    // 打卡後跑去做別的事：快速完成照比例少算
    const cIdle = { d: 2, s: 0, st: 540, wm: 0, t: { cs: [], cl: [0, 0, 0] }, pf: 0 }, sMid = fakeHost(win, { day: 2, min: 660, en: 80 }).snap();
    t.eq(R.idleMin(cIdle, sMid), 120, '打卡 2 小時都沒工作：閒置 120 分');
    t.ok(R.quickFor(cIdle, sMid) <= Math.round(R.quickPct(sMid) / 2) && R.settle(cIdle, sMid, true).pay < R.settle(Object.assign({}, cIdle, { wm: 120 }), sMid, true).pay, '閒置一半的班：快速完成只算一半左右');
    t.eq(R.idleMin(Object.assign({}, cIdle, { wm: 120 }), sMid), 0, '一直在工作：沒有閒置');
    // 找零
    for (const amt of [0, 1, 13, 47, 99, 188, 453, 999]) { const ch = R.change(amt); t.eq(ch.reduce((a, b) => a + b, 0), amt, '找零 ' + amt + ' 的組合加起來對'); }
    t.eq(R.coinText(R.change(13)), '10 元 ×1、1 元 ×3', '找零文字');
    t.eq([R.bill(87), R.bill(100), R.bill(101), R.bill(612)], [100, 100, 200, 1000], '客人付的整數鈔票');
    // 收銀客人
    let okc = true, why = '';
    for (let d = 1; d <= 30; d++) for (let si = 0; si < 3; si++) {
      const L = R.customers(d, si);
      if (JSON.stringify(L) !== JSON.stringify(R.customers(d, si))) { okc = false; why = '不固定'; }
      if (L.length !== 3 || L[0].k !== 'buy' || L[2].k !== 'buy' || L[1].k === 'buy') { okc = false; why = '客人種類'; }
      L.forEach((cu) => {
        if (cu.k === 'buy') {
          const sum = Object.keys(cu.want).reduce((a, k) => a + R.price(k) * cu.want[k], 0);
          if (sum !== cu.total || cu.bill < cu.total || cu.chg !== cu.bill - cu.total || cu.amts.indexOf(cu.total) < 0 || new Set(cu.amts).size !== 3 || cu.amts.some((v) => v <= 0)) { okc = false; why = '金額 ' + d + '/' + si; }
          if (cu.chg && (cu.cOpts.indexOf(cu.coins) < 0 || new Set(cu.cOpts).size !== 3)) { okc = false; why = '找零選項 ' + d; }
          if (!Object.keys(cu.want).every((k) => cu.tiles.indexOf(k) >= 0)) { okc = false; why = '櫃台上少了客人的商品'; }
          if (!Object.keys(cu.want).every((k) => R.onSale(k, d))) { okc = false; why = '客人買了沒上架的東西'; }
        } else if (!(cu.ok >= 0 && cu.ok < cu.opts.length) || new Set(cu.opts).size !== cu.opts.length) { okc = false; why = '選項 ' + cu.k; }
      });
    }
    t.ok(okc, '30 天 × 3 班的客人：固定、金額正確、選項不重複、答案在選項裡 ' + why);
    t.ok(['parcel', 'where', 'new'].every((k) => [1, 2, 3].some((d) => R.customers(d, 0)[1].k === k)), '找包裹、問位置、找新品都會出現');
    const rs = R.restockSet(4, 1);
    t.eq(rs.length, 6, '補貨 6 樣商品');
    t.ok(rs.every((it) => D.SHELVES.find((s) => s.k === it.shelf).items.indexOf(it.code) >= 0), '補貨的答案是商品真正的貨架');
    t.eq(rs.filter((it) => it.shelf === 'fridge').length, 3, '補貨以飲料為主（3 樣冷藏）');
    const xs = R.blank(); R.restock(xs, 4); R.shiftOpenStock(xs, 4, 0);
    const ck = R.stockSet(xs, 4, 0);
    t.ok(ck.length === 6 && ck.filter((it) => it.n < 3).length >= 1, '檢查庫存：6 樣裡至少一樣要補');
  }

  t.section('花盆、垃圾分類、信箱、打字');
  {
    t.eq(R.plant(null, 1).st, 'empty', '空花盆');
    const pl = { d: 1, w: 1, n: 0 };
    t.eq(R.plant(pl, 1).st, 'grow', '剛種下');
    t.eq(R.plant(pl, 3).dry, true, '兩天沒澆：土很乾');
    t.eq(R.plant(pl, 4).st, 'dead', '第三天還沒澆：枯掉');
    const H = fakeHost(win, { min: 600, inv: { 'place.seed': 1 } }), x = R.blank(), pot = D.OBJ['HM-026'];
    const act = (id) => pot.actions.find((a) => a.id === id);
    const doo = (id) => { const c = ctxOf(H, x); const a = act(id); const ck = R.check(c, pot, a); if (!ck.ok) return ck.why; return R.exec(H, c, pot, a, R.plan(c, pot, a)).ok ? 'ok' : 'fail'; };
    t.eq(doo('sow'), 'ok', '種下種子（扣 1 包）');
    t.eq(H.st.inv['place.seed'] || 0, 0, '種子用掉了');
    t.eq(doo('water'), '今天澆過水了（明天再澆）', '種下當天不用再澆');
    for (let d = 2; d <= 4; d++) { H.st.day = d; t.eq(doo('water'), 'ok', '第 ' + d + ' 天澆水'); }
    t.eq(R.plant(x.h.pl, 4).st, 'bloom', '澆滿三天開花');
    t.eq(doo('harvest'), 'ok', '收成');
    t.eq(H.st.inv['gift.flower'], 1, '得到一束小花束');
    t.ok(!x.h.pl && R.visible(ctxOf(H, x), pot, act('sow')), '收成後可以重種');
    const ts = R.trashSet(5);
    t.eq(ts.map((t0) => t0[1]).sort(), ['fd', 'gn', 'rc'], '垃圾分類每天三樣、三種桶各一');
    t.eq(R.trashSet(5), ts, '同一天題目一樣');
    const L = R.mail(fakeHost(win, { day: 9 }).snap(), R.blank(), false);
    t.ok(L.length >= 3 && L.every((m) => m.id && m.t && m.b && m.from), '信箱照日期有信');
    t.ok(L.some((m) => /聖誕/.test(m.t)), '12 月（冬天）有季節信件');
    t.eq(new Set(L.map((m) => m.id)).size, L.length, '信件 id 不重複');
    const tp = R.typingSet(3, 0); t.eq(tp.length, 3, '打字 3 段');
    t.ok(R.typingPay({ attr: { int: 20 } }, 1) > R.typingPay({ attr: { int: 20 } }, 0.5), '打字稿費照正確率');
  }

  t.section('進度大小與讀取');
  {
    const x = R.blank(), H = fakeHost(win, { day: 90 }), c = ctxOf(H, x);
    for (let i = 0; i < 60; i++) R.receipt(c, D.SHELVES[1].items.slice(0, 12).map((k) => [k, 30, 99]), 5, 20, true);
    for (let i = 0; i < 20; i++) x.pk.push({ id: 'p' + i, d: 91, inv: { 'cvs.water': 30, 'cvs.bento': 30, 'daily.sheet': 3 } });
    for (let i = 0; i < 200; i++) { x.mail.r.push('m' + i); x.mail.g.push('m' + i); x.cd['HM-0' + (i % 99) + ':a' + i] = 1; }
    for (let i = 0; i < 30; i++) x.job.hist.push([i, 0, 100, 340, 0]);
    R.restock(x, 90); R.prune(x, H.snap());
    const size = JSON.stringify(x).length;
    t.ok(size < 20000, '用很久之後進度還是很小（' + size + ' 字元 < 20000，上限 60000）');
    t.eq(Object.keys(x.cd).length, 0, '過期的冷卻會清掉');
    t.eq(R.norm(null).v, 1, '沒有進度：用預設');
    t.eq(R.norm({ v: 1, h: { lamp: null } }).h.lamp.on, 1, '缺欄位會補預設');
    t.eq(R.norm('壞掉的資料').job.h, 0, '壞掉的資料不會當掉');
  }

  t.section('入口（acts 最多 2 個）');
  {
    const M = P.M; M.H = fakeHost(win);
    const home = M.acts(Object.assign(M.H.snap(), { atHome: true, inv: {} }));
    t.eq(home.map((a) => a.n), ['我的家', '背包'], '在家：我的家＋背包');
    const store = M.acts(Object.assign(M.H.snap(), { atHome: false, dist: 'alley', locName: '外送站' }));
    t.eq(store.map((a) => a.n), ['便利商店', '背包'], '外送站附近：便利商店＋背包');
    t.eq(M.acts(Object.assign(M.H.snap(), { atHome: false, dist: 'alley', locName: '舊巷夜市' }))[0].n, '便利商店', '舊巷夜市附近也有便利商店');
    t.eq(M.acts(Object.assign(M.H.snap(), { atHome: false, dist: 'core', locName: '空橋咖啡' })).map((a) => a.n), ['背包'], '其他地方只有背包');
    t.eq(M.acts(Object.assign(M.H.snap(), { virt: 'circle' })), [], '在靈網裡沒有入口');
    t.ok([home, store].every((L) => L.length <= 2 && L.every((a) => a.n.length <= 14 && String(a.sub).length <= 24 && typeof a.run === 'function')), '名稱 ≤14 字、副標 ≤24 字、都能點');
    const core = fakeHost(win, { home: 'core', homeDist: 'core', homeName: '天際高級公寓' });
    t.ok(/樓下沒有舊巷便利商店/.test(R.check(ctxOf(core), D.OBJ['HM-028'], D.OBJ['HM-028'].actions[1]).why), '住霓虹中心：玄關沒有下樓去便利商店（寫原因）');
  }

  t.section('文字：沒有簡體字');
  {
    const src = fs.readFileSync(path.join(ROOT, 'os/neon/place.js'), 'utf8');
    const SIMP = '这们来时说对过还没为发后会经么样点进现开关买卖门问间东车话们让给从电视厅创边写见觉读认识选择单钱币价账务员体动态应该吗亲爱帮条规则级练习运营产业资讯网页设计数据库类显认删编辑设时间状态记录历史图标颜调';
    const hits = [...SIMP].filter((ch) => src.indexOf(ch) >= 0);
    t.eq(hits, [], '原始碼裡沒有常見的簡體字');
  }
};
