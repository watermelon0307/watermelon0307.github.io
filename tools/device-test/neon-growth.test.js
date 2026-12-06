/* 新霓市・成長模組（os/neon/growth.js）的資料與規則測試——不用瀏覽器（Node vm）
   資料完整：12 種技能都有 3～4 個練習、兩個專精方向都有對應的練習、七個里程碑都有稱號、每個練習的效果都在 modules.md 的單次上限內、材料都在物品目錄。
   規則：等級（剛好升級）、專精加成與 60 上限、每天 3 次（第 3 次與第 4 次）、連續練習提醒、精力太低、里程碑不能重複領、專精只能重選一次、
         穿搭存檔上限與驗證、新鮮度批次先進先出（吃掉一半）、過期判斷、跨很多天才讀檔、冰箱壞掉、空的舊存檔與壞掉的資料。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');

function boot(files) {
  const win = { console, Math, JSON, Object, Array, String, Number, Date, RegExp, Error, setTimeout, clearTimeout };
  win.window = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  for (const f of files || ['os/neon/catalog.js', 'os/neon/place.js', 'os/neon/growth.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return win;
}
const SK = ['cook', 'paint', 'music', 'dance', 'act', 'code', 'biz', 'photo', 'lang', 'garden', 'design', 'craft'];
const TYPES = ['生活', '工作', '學習', '約會', '娛樂', '隱藏'];
const IK = /^[a-z0-9][a-z0-9_.:-]{0,47}$/i;
const lvOf = (xp) => Math.max(1, Math.min(100, 1 + Math.floor(Math.sqrt(Math.max(0, xp || 0) / 12))));

// 假的新霓市：規則跟 NeonCity.dc.html 的 hostCheck 一樣嚴格（只做這個模組用得到的鍵）
function fakeHost(win, o) {
  const st = Object.assign({ scr: 'city', day: 1, min: 480, coin: 500, en: 80, food: 70, mood: 60, flags: {}, items: [], inv: {}, skill: {}, av: { hb: 0, hf: 0, hc: 0, outfit: 0, acc: 0, face: 1 }, atHome: true, locType: '生活', virt: '', dist: 'alley' }, o || {});
  let ext = {};
  const OPTS = { hair: ['短髮', '長直髮', '鮑伯頭'], hairColor: ['#1E1A22', '#4A2E22'], outfit: ['光纖夾克', '連帽衫', '西裝'], acc: ['無', '細框眼鏡'] };
  const int = (v) => typeof v === 'number' && isFinite(v) && Math.round(v) === v;
  function err(fx) {
    for (const k of Object.keys(fx)) if (['coin', 'en', 'food', 'mood', 'min', 'flags', 'items', 'inv', 'skill'].indexOf(k) < 0) return '不認得的變化：' + k;
    if (fx.coin != null) { if (!int(fx.coin) || Math.abs(fx.coin) > 20000) return '霓幣變化超出範圍'; if (st.coin + fx.coin < 0) return '霓幣不夠'; }
    for (const k of ['en', 'food', 'mood']) if (fx[k] != null && (typeof fx[k] !== 'number' || Math.abs(fx[k]) > 40)) return '數值變化超出範圍：' + k;
    if (fx.min != null) { if (!int(fx.min) || fx.min < 0 || fx.min > 240) return '時間超出範圍'; if (st.min + fx.min > 1440) return '太晚了，今天來不及'; }
    if (fx.items) { if (!Array.isArray(fx.items) || fx.items.length > 5) return '物品格式不對'; for (const it of fx.items) if (!it || !IK.test(String(it.id || '')) || !it.n || String(it.n).length > 24) return '物品資料不對'; }
    if (fx.skill) for (const k of Object.keys(fx.skill)) { if (SK.indexOf(k) < 0) return '不認得的技能：' + k; if (!int(fx.skill[k]) || fx.skill[k] < 0 || fx.skill[k] > 60) return '技能經驗超出範圍'; }
    if (fx.inv) for (const k of Object.keys(fx.inv)) { if (!IK.test(k) || !int(fx.inv[k]) || Math.abs(fx.inv[k]) > 30) return '物品數量超出範圍'; if ((st.inv[k] || 0) + fx.inv[k] < 0) return '缺少材料：' + (win.NeonCatalog.name(k) || k); }
    return '';
  }
  const H = {
    st, logs: [], toasts: [], applied: [], avCalls: 0, slept: 0,
    snap: () => Object.assign(JSON.parse(JSON.stringify(st)), { hhmm: String(Math.floor(st.min / 60)).padStart(2, '0') + ':' + String(st.min % 60).padStart(2, '0') }),
    check: (fx) => ({ ok: !err(fx), err: err(fx) }),
    apply: (fx) => {
      const e = err(fx); if (e) return { ok: false, err: e };
      if (fx.coin) st.coin += fx.coin; if (fx.min) st.min += fx.min;
      for (const k of ['en', 'food', 'mood']) if (fx[k]) st[k] = Math.max(0, Math.min(100, st[k] + fx[k]));
      if (fx.inv) for (const k of Object.keys(fx.inv)) { const v = (st.inv[k] || 0) + fx.inv[k]; if (v > 0) st.inv[k] = v; else delete st.inv[k]; }
      if (fx.skill) for (const k of Object.keys(fx.skill)) st.skill[k] = (st.skill[k] || 0) + fx.skill[k];
      if (fx.items) for (const it of fx.items) if (!st.items.some((y) => y.id === it.id)) st.items.push(Object.assign({ day: st.day }, it));
      H.applied.push(JSON.parse(JSON.stringify(fx)));
      return { ok: true };
    },
    skills: () => win.NeonGrowth.D.SKILLS.map((x) => { const xp = st.skill[x[0]] || 0, lv = lvOf(xp); return { k: x[0], n: x[1], xp, lv, next: lv >= 100 ? 0 : 12 * lv * lv - xp }; }),
    avOpts: () => JSON.parse(JSON.stringify(OPTS)),
    setAvatar: (p) => { H.avCalls++; const LIM = { outfit: OPTS.outfit.length, acc: OPTS.acc.length, hb: OPTS.hair.length, hf: OPTS.hair.length, hc: OPTS.hairColor.length }; for (const k of Object.keys(p)) { if (!(k in LIM)) return { ok: false, err: '不能改這個：' + k }; if (!int(p[k]) || p[k] < 0 || p[k] >= LIM[k]) return { ok: false, err: '沒有這個選項：' + k }; } Object.assign(st.av, p); return { ok: true }; },
    sleep: () => { H.slept++; return true; },
    ext: (id) => (ext[id] == null ? ext[id] : JSON.parse(JSON.stringify(ext[id]))),
    setExt: (id, v) => { ext[id] = JSON.parse(JSON.stringify(v)); },
    log: (t) => H.logs.push(t), toast: (t) => H.toasts.push(t), feed: () => {}, refresh: () => {}, busy: () => false
  };
  return H;
}

module.exports = async function (t) {
  const win = boot();
  const G = win.NeonGrowth, C = win.NeonCatalog;
  t.ok(!!G && !!C, '載入 growth.js 與物品目錄');
  if (!G) return;
  const D = G.D, R = G.R, M = G.M;

  t.section('資料完整');
  t.eq(D.SKILLS.map((s) => s[0]), SK, '12 種技能，代號跟新霓市本體一樣');
  t.eq(Object.keys(D.PRACTICE).sort(), SK.slice().sort(), '每種技能都有練習');
  t.ok(SK.every((k) => D.PRACTICE[k].length >= 3 && D.PRACTICE[k].length <= 4), '每種技能 3～4 個練習');
  const all = []; SK.forEach((k) => D.PRACTICE[k].forEach((p) => all.push([k, p])));
  t.ok(SK.every((k) => new Set(D.PRACTICE[k].map((p) => p.k)).size === D.PRACTICE[k].length), '同一種技能的練習代號不重複');
  t.ok(all.every(([, p]) => p.n && p.d && p.n.length <= 12), '每個練習都有名稱（≤12 字）和說明');
  t.ok(all.every(([, p]) => Number.isInteger(p.min) && p.min >= 30 && p.min <= 240), '每個練習都要花時間（30–240 分）');
  t.ok(all.every(([, p]) => Number.isInteger(p.en) && p.en >= 1 && p.en <= 40), '每個練習都要花精力（1–40）');
  t.ok(all.every(([, p]) => Number.isInteger(p.xp) && p.xp >= 1 && p.xp <= 50), '基本經驗 1–50（加成後仍不超過 60）');
  t.ok(all.every(([, p]) => p.xp / p.min <= 0.45), '經驗跟花的時間成比例（每分鐘不超過 0.45）');
  t.ok(all.every(([, p]) => !p.coin || (Number.isInteger(p.coin) && p.coin > 0 && p.coin <= 100)), '材料費是小額霓幣');
  t.ok(all.every(([, p]) => p.where === 'home' || p.where === 'any' || (Array.isArray(p.where.t) && p.where.t.length && p.where.t.every((x) => TYPES.includes(x)) && p.where.hint)), '地點條件：在家／哪裡都可以／地點類型（六種之一）＋說明');
  t.ok(all.every(([, p]) => Object.keys(p.inv || {}).every((id) => C.get(id) && Number.isInteger(p.inv[id]) && p.inv[id] > 0)), '用到的材料都在物品目錄');
  t.ok(SK.every((k) => D.SPEC[k].length === 2 && D.SPEC[k][0][0] === 'a' && D.SPEC[k][1][0] === 'b' && D.SPEC[k].every((s) => s[1] && s[2])), '每種技能 2 個專精方向，有名稱和說明');
  const baseCat = boot(['os/neon/catalog.js']).NeonCatalog;
  t.ok(SK.every((k) => ['a', 'b'].every((d) => D.PRACTICE[k].some((p) => p.tag === d && Object.keys(p.inv || {}).every((id) => baseCat.get(id))))), '每個專精方向至少對應一個一定列得出來的練習（材料在共用目錄裡；不會選了沒效果）');
  t.ok(all.every(([, p]) => p.tag === 'a' || p.tag === 'b' || p.tag === ''), '練習的方向只有 a、b 或沒有');
  t.eq(D.MILE, [5, 10, 20, 35, 50, 70, 100], '里程碑等級');
  t.ok(SK.every((k) => D.TITLES[k].length === D.MILE.length && new Set(D.TITLES[k]).size === D.MILE.length), '每種技能七個不重複的稱號');
  const names = new Set(); SK.forEach((k) => D.SPEC[k].forEach((s) => names.add(s[1])));
  t.eq(names.size, 24, '24 個專精名稱都不一樣');
  {
    const H = fakeHost(win, { coin: 99999, en: 100 }); const x = R.blank(); let bad = '';
    all.forEach(([k, p]) => { H.st.inv = {}; Object.keys(p.inv || {}).forEach((id) => { H.st.inv[id] = 5; }); H.st.min = 480; const fx = R.practiceFx(x, k, p); const c = H.check(fx); if (!c.ok) bad += k + '.' + p.k + ':' + c.err + ' '; });
    t.eq(bad, '', '每個練習的效果都通過規則檢查（有材料、有錢時）');
    let bad2 = '';
    SK.forEach((k) => D.MILE.forEach((m) => { const fx = R.mileFx(k, m); const c = H.check(fx); if (!c.ok || fx.items[0].id !== 'growth.cert.' + k + '.' + m) bad2 += k + m + ' '; }));
    t.eq(bad2, '', '每個里程碑獎勵都通過規則檢查，證書代號是 growth.cert.<技能>.<等級>');
  }

  t.section('等級');
  t.eq([R.lv(0), R.lv(11), R.lv(12), R.lv(47), R.lv(48)], [1, 1, 2, 2, 3], '剛好 12 經驗升 LV.2、48 升 LV.3');
  t.eq([R.lv(191), R.lv(192), R.lv(971), R.lv(972)], [4, 5, 9, 10], '191 還是 LV.4、192 剛好 LV.5；972 剛好 LV.10');
  t.eq([R.lv(117611), R.lv(117612), R.lv(9e9), R.lv(-5), R.lv(undefined)], [99, 100, 100, 1, 1], '最高 LV.100，負數與沒有值都是 LV.1');
  t.ok([0, 5, 12, 100, 500, 4332, 30000, 117612].every((xp) => R.lv(xp) === lvOf(xp)), '等級算法跟新霓市本體一樣');
  t.eq([R.xpFor(1), R.xpFor(2), R.xpFor(5), R.xpFor(10), R.xpFor(20)], [0, 12, 192, 972, 4332], '到各級需要的總經驗');
  t.eq(R.progress(0), { lv: 1, next: 12, cur: 0, span: 12, pct: 0 }, 'LV.1 起點：還差 12');
  t.eq([R.progress(11).next, R.progress(12).next, R.progress(12).pct], [1, 36, 0], '差 1 經驗升級；剛升級時進度條歸零');
  t.eq(R.progress(30).pct, 50, 'LV.2 的一半');
  t.eq(R.progress(117612), { lv: 100, next: 0, pct: 100, cur: 0, span: 0 }, '滿級');

  t.section('專精加成與 60 上限');
  t.eq([R.gain(10, false), R.gain(10, true), R.gain(18, true), R.gain(22, true), R.gain(9, true)], [10, 12, 22, 26, 11], '專精 +20%（四捨五入）');
  t.eq([R.gain(50, true), R.gain(51, true), R.gain(60, true), R.gain(60, false), R.gain(99, false)], [60, 60, 60, 60, 60], '加成後最多 60');
  t.ok(all.every(([, p]) => R.gain(p.xp, true) <= 60 && R.gain(p.xp, true) > p.xp), '每個練習加成後都真的變多、而且不超過 60');
  {
    const x = R.blank();
    t.eq(R.canSpec(x, 'cook', 9), { ok: false, why: '到 LV.10 才能選專精' }, 'LV.9 不能選');
    t.eq(R.canSpec(x, 'cook', 10), { ok: true, mode: 'first' }, 'LV.10 可以選');
    t.eq(R.pickSpec(x, 'cook', 9, 'a').ok, false, 'LV.9 硬選也不行');
    t.eq(R.pickSpec(x, 'cook', 10, 'z').ok, false, '沒有的方向不行');
    t.eq([R.pickSpec(x, 'cook', 10, 'a').ok, x.sp.cook], [true, { d: 'a', re: 0 }], '選了 a');
    const knife = D.PRACTICE.cook.find((p) => p.k === 'knife'), bake = D.PRACTICE.cook.find((p) => p.k === 'bake');
    t.eq([R.practiceFx(x, 'cook', knife).skill.cook, R.practiceFx(x, 'cook', bake).skill.cook], [22, 26], '同方向的練習 18→22，另一個方向不變');
    t.eq(R.practiceFx(x, 'paint', D.PRACTICE.paint[0]).skill.paint, 10, '別的技能不受影響');
    t.eq(R.canSpec(x, 'cook', 19).ok, false, 'LV.19 還不能重選');
    t.eq(R.pickSpec(x, 'cook', 20, 'a').ok, false, '重選不能選同一個');
    t.eq([R.pickSpec(x, 'cook', 20, 'b').ok, x.sp.cook], [true, { d: 'b', re: 1 }], 'LV.20 重選成 b');
    t.eq([R.canSpec(x, 'cook', 100).ok, R.pickSpec(x, 'cook', 100, 'a').ok], [false, false], '重選過一次就固定了');
    t.eq(R.practiceFx(x, 'cook', bake).skill.cook, 31, '重選後換成另一個方向有加成（26→31）');
  }

  t.section('每天次數、連續練習、精力');
  {
    const H = fakeHost(win, { inv: { 'food.veg': 9 } }); const x = R.blank(); const p = D.PRACTICE.cook.find((q) => q.k === 'knife');
    const go = () => { const pl = R.plan(x, 'cook', p, H.snap(), H.check); if (!pl.ok) return pl.why; const r = H.apply(pl.fx); if (!r.ok) return r.err; R.record(x, 'cook', H.st.day); return 'ok'; };
    t.eq([go(), go()], ['ok', 'ok'], '第 1、2 次可以練');
    t.eq([R.left(x, 'cook', 1), R.needRest(x, 1)], [1, false], '還剩 1 次，還不用提醒休息');
    t.eq(go(), 'ok', '第 3 次可以練');
    t.eq([R.left(x, 'cook', 1), R.needRest(x, 1), R.streak(x, 1)], [0, true, 3], '練滿 3 次；連續 3 次提醒休息');
    t.eq(go(), '今天已經練 3 次了，明天再來', '第 4 次不能練');
    t.eq([H.st.skill.cook, H.st.inv['food.veg'], H.st.min, H.applied.length], [54, 6, 480 + 135, 3], '只結算 3 次：經驗 54、青菜用 3 把、過 135 分');
    t.eq(R.plan(x, 'paint', D.PRACTICE.paint[0], H.snap(), H.check).ok, true, '別的技能今天還能練');
    H.st.day = 2; H.st.min = 480;
    t.eq([R.left(x, 'cook', 2), R.needRest(x, 2), go()], [3, false, 'ok'], '隔天次數重算、連續次數歸零');
    t.eq(x.pr, { d: 2, c: { cook: 1 }, st: 1 }, '只留今天的紀錄（舊的不累積）');
    H.st.en = 14; t.eq([go(), R.plan(x, 'cook', p, H.snap(), H.check).tired], ['太累了，先休息', true], '精力 14 不能練');
    H.st.en = 15; t.eq(go(), 'ok', '精力剛好 15 可以練');
    H.st.en = 80; H.st.inv = {}; t.eq(go(), '缺少材料：青菜', '沒有材料：寫出缺什麼');
    H.st.inv = { 'food.veg': 1 }; H.st.min = 1400; t.eq(go(), '太晚了，今天來不及', '半夜來不及');
    H.st.min = 480; H.st.atHome = false; t.eq(go(), '回家才能練', '不在家');
    H.st.atHome = true; H.st.virt = 'circle'; t.eq(go(), '先離開靈網', '在靈網裡');
    H.st.virt = ''; H.st.coin = 10; t.eq(R.plan(x, 'paint', D.PRACTICE.paint.find((q) => q.k === 'color'), H.snap(), H.check).why, '霓幣不夠', '霓幣不夠買材料');
    t.eq(H.applied.length, 5, '被擋下的都沒有結算');
  }
  {
    const s = { atHome: false, locType: '學習', virt: '' };
    t.eq(R.whereOk({ t: ['學習'], hint: 'x' }, s).ok, true, '地點類型符合');
    t.eq(R.whereOk({ t: ['娛樂'], hint: '到娛樂類的地點' }, s), { ok: false, why: '要到娛樂類的地點' }, '地點類型不符合：寫要去哪');
    t.eq(R.whereOk({ t: ['生活'], out: true, hint: '到街上' }, { atHome: true, locType: '生活', virt: '' }).ok, false, '要出門的練習在家不能做');
    t.eq(R.whereOk({ t: ['生活'], hint: 'x' }, { atHome: true, locType: '生活', virt: '' }).ok, true, '沒規定要出門的，在家（生活類）可以');
    t.eq(R.whereOk('any', s).ok, true, '哪裡都可以');
  }

  t.section('里程碑');
  {
    const x = R.blank();
    t.eq(R.miles(x, 'cook', 4, []).map((m) => m.st), ['lock', 'lock', 'lock', 'lock', 'lock', 'lock', 'lock'], 'LV.4：都還沒到');
    t.eq(R.miles(x, 'cook', 5, []).map((m) => m.st).slice(0, 2), ['ready', 'lock'], '剛好 LV.5：第一個可以領');
    t.eq([R.title('cook', 4), R.title('cook', 5), R.title('cook', 9), R.title('cook', 10), R.title('cook', 100)], ['', '廚房新手', '廚房新手', '家常好手', '新霓料理傳奇'], '稱號跟著最高里程碑');
    x.ms.cook = [5];
    t.eq(R.miles(x, 'cook', 12, []).map((m) => m.st).slice(0, 3), ['got', 'ready', 'lock'], '領過的標「已領」');
    t.eq(R.miles(R.blank(), 'cook', 12, [{ id: 'growth.cert.cook.5' }])[0].st, 'got', '進度不見但證書還在收藏裡：也算領過（不能再領）');
    t.eq(R.readyCount(x, [{ k: 'cook', lv: 12 }, { k: 'paint', lv: 20 }, { k: 'code', lv: 1 }], []), 4, '可以領的數量（料理 1＋繪畫 3）');
    t.eq([R.mileFx('cook', 5).coin, R.mileFx('cook', 10).coin, R.mileFx('cook', 100).coin], [undefined, 100, 2000], 'LV.5 只有證書，之後加少量霓幣');
  }

  t.section('模組：練習、領獎、休息、睡覺（透過 H.apply）');
  {
    const H = fakeHost(win, { skill: { lang: 190 } }); M.init(H);
    const menu = M.menu(H.snap());
    t.eq(menu.map((a) => a.n), ['技能樹', '衣櫃', '冰箱與保存'], '城市選單三個面板');
    t.ok(menu.every((a) => a.n.length <= 14 && a.sub.length <= 40 && typeof a.run === 'function'), '選單名稱 ≤14 字、副標 ≤40 字');
    t.eq(M.acts(H.snap()).map((a) => a.n), ['衣櫃'], '在家：行動列多一個衣櫃');
    t.eq(M.acts(Object.assign(H.snap(), { atHome: false })), [], '不在家：行動列不放東西');
    t.eq(M.acts(Object.assign(H.snap(), { virt: 'circle' })), [], '在靈網裡沒有入口');
    t.eq(G.title('lang'), '', 'LV.4 還沒有稱號');
    t.eq(G.ext().pr, { d: 0, c: {}, st: 0 }, '空的舊存檔：用預設');
    t.eq(G.addSource('cook', '家庭餐廳打工：每班料理經驗 +20'), true, '別的模組可以登記經驗來源');
    t.eq([G.addSource('nope', 'x'), M.sources.cook.length], [false, 1], '不認得的技能不能登記');
  }

  t.section('衣櫃');
  {
    const H = fakeHost(win), opts = H.avOpts(), x = R.blank();
    t.eq(R.avPick({ hb: 1, hf: 2, hc: 1, outfit: 2, acc: 1, face: 3, skin: 2 }), { hb: 1, hf: 2, hc: 1, outfit: 2, acc: 1 }, '只拿能換的五項');
    t.eq(R.avPick(null), { hb: 0, hf: 0, hc: 0, outfit: 0, acc: 0 }, '沒有外觀資料也不會當掉');
    t.eq(R.avValid({ hb: 2, hf: 0, hc: 1, outfit: 2, acc: 1 }, opts).ok, true, '都在範圍內');
    t.eq(R.avValid({ hb: 3, hf: 0, hc: 1, outfit: 2, acc: 1 }, opts), { ok: false, err: '「後髮」這個款式現在沒有了' }, '超出範圍（剛好等於數量）');
    t.eq(R.avValid({ hb: 0, hf: 0, hc: 0, outfit: -1, acc: 0 }, opts).ok, false, '負數');
    t.eq(R.avValid({ hb: 0, hf: 0, hc: 0, outfit: 1.5, acc: 0 }, opts).ok, false, '不是整數');
    t.eq(R.avValid({ hb: 0, hf: 0, hc: 0, outfit: 0 }, opts).ok, false, '少一項');
    t.eq(R.avDiff({ hb: 0, hf: 0, hc: 0, outfit: 0, acc: 0 }, { hb: 0, hf: 1, hc: 0, outfit: 2, acc: 0 }), ['hf', 'outfit'], '找出換了哪些');
    for (let i = 0; i < 6; i++) t.eq(R.addSet(x, i ? '' : '  上班<b>穿  ', { hb: i % 3, hf: 0, hc: 0, outfit: 0, acc: 0 }).ok, true, '存第 ' + (i + 1) + ' 套');
    t.eq(R.addSet(x, '第七套', { hb: 0, hf: 0, hc: 0, outfit: 0, acc: 0 }), { ok: false, err: '最多存 6 套，先刪掉一套' }, '第 7 套存不進去');
    t.eq([x.w.sets[0].n, x.w.sets[1].n, x.w.sets.length], ['上班b穿', '穿搭 2', 6], '名稱會清掉奇怪的符號；沒取名用預設');
    t.eq(R.setName('一二三四五六七八九十十一', 0).length, 10, '名稱最多 10 個字');
    t.eq([R.delSet(x, 9), R.delSet(x, 0), x.w.sets.length, x.w.sets[0].n], [false, true, 5, '穿搭 2'], '刪掉一套');
    t.eq(R.norm({ w: { sets: [{ n: 'a', o: { hb: 0, hf: 0, hc: 0, outfit: 0, acc: 0 } }, { n: '壞的', o: { hb: 'x' } }, null, 5] } }).w.sets.length, 1, '壞掉的穿搭存檔會被丟掉');
  }

  t.section('保存期限：先進先出的批次');
  {
    const keep = (id) => { const it = C.get(id); return it ? it.keep : null; };
    const f = R.blank().f, inv = {};
    inv['bread.white'] = 4; inv['cvs.water'] = 2; inv['food.rice'] = 1;
    t.eq(R.sync(f, inv, 1, keep, false), true, '第一次看到：記下來');
    t.eq(f.b, { 'bread.white': [[1, 4]] }, '只追蹤會壞的（白吐司保存 4 天；水和白米不會壞）');
    t.eq(R.sync(f, inv, 1, keep, false), false, '沒變就不用存');
    inv['bread.white'] = 6; R.sync(f, inv, 1, keep, false);
    t.eq(f.b['bread.white'], [[1, 6]], '同一天再買：併在同一批');
    inv['bread.white'] = 9; R.sync(f, inv, 3, keep, false);
    t.eq(f.b['bread.white'], [[1, 6], [3, 3]], '另一天買的：另外一批');
    inv['bread.white'] = 6; R.sync(f, inv, 3, keep, false);
    t.eq(f.b['bread.white'], [[1, 3], [3, 3]], '吃掉 3 個：先扣舊的那批（批次吃掉一半）');
    inv['bread.white'] = 2; R.sync(f, inv, 3, keep, false);
    t.eq(f.b['bread.white'], [[3, 2]], '再吃 4 個：舊的吃完、新的扣 1');
    t.eq(R.fresh(f, 'bread.white', 2, 3, 4), { total: 2, ok: 2, soon: 0, bad: 0, due: 7 }, '第 3 天：都新鮮，第 7 天到期');
    t.eq(R.fresh(f, 'bread.white', 2, 6, 4), { total: 2, ok: 0, soon: 2, bad: 0, due: 7 }, '第 6 天：剩 1 天，快過期');
    t.eq(R.fresh(f, 'bread.white', 2, 7, 4), { total: 2, ok: 0, soon: 2, bad: 0, due: 7 }, '第 7 天：今天到期，還能吃');
    t.eq(R.fresh(f, 'bread.white', 2, 8, 4), { total: 2, ok: 0, soon: 0, bad: 2, due: 7 }, '第 8 天：過期');
    t.eq(R.fresh(f, 'cvs.water', 2, 99, 0), { total: 2, ok: 2, soon: 0, bad: 0, due: 0 }, '不會壞的東西永遠新鮮');
    t.eq(R.fresh(f, 'top.egg', 0, 5, 10), { total: 0, ok: 0, soon: 0, bad: 0, due: 0 }, '背包裡沒有');
    t.eq(R.fresh(R.blank().f, 'top.egg', 3, 5, 10), { total: 3, ok: 3, soon: 0, bad: 0, due: 15 }, '還沒記到的：當作今天才拿到');
    delete inv['bread.white']; R.sync(f, inv, 8, keep, false);
    t.eq(f.b, {}, '吃完了：紀錄清掉');
    t.eq([R.daysLeft(1, 4, 5), R.daysLeft(1, 4, 6), R.daysLeft(5, 1, 5)], [0, -1, 1], '剩幾天的算法');
  }
  {
    const keep = (id) => { const it = C.get(id); return it ? it.keep : null; };
    const f = R.blank().f, inv = { 'cvs.bento': 2, 'bread.white': 3, 'top.egg': 6, 'spread.honey': 1 };
    R.sync(f, inv, 1, keep, false);
    inv['bread.white'] = 5; R.sync(f, inv, 4, keep, false);
    let rp = R.report(f, inv, 5, keep);
    t.eq(rp.bad.map((b) => [b.id, b.n, b.due, b.late]), [['cvs.bento', 2, 2, 3]], '第 5 天：便當（保存 1 天，第 2 天到期）過期 3 天');
    t.eq(rp.soon.map((b) => [b.id, b.n, b.due, b.left]), [['bread.white', 3, 5, 0]], '第 1 天買的 3 片吐司今天到期；第 4 天買的 2 片還新鮮');
    t.eq([rp.okN, rp.today], [2 + 6 + 1, 5], '新鮮的 9 個；今天到期或已過期共 5 個');
    // 跨很多天才讀檔
    R.sync(f, inv, 40, keep, false);
    rp = R.report(f, inv, 40, keep);
    t.eq(rp.bad.map((b) => b.id).sort(), ['bread.white', 'cvs.bento', 'top.egg'], '隔了 35 天才回來：便當、吐司、雞蛋都過期，蜂蜜（60 天）還好');
    t.eq(rp.bad.find((b) => b.id === 'bread.white').n, 5, '兩批吐司都算進去');
    t.eq(R.fresh(f, 'spread.honey', 1, 40, 60), { total: 1, ok: 1, soon: 0, bad: 0, due: 61 }, '蜂蜜第 61 天才到期');
    // 丟掉過期的：先扣舊的
    inv['bread.white'] = 2; R.sync(f, inv, 40, keep, false);
    t.eq(f.b['bread.white'], [[4, 2]], '丟 3 片：丟的是最舊的那批');
  }
  {
    const keep = (id) => (id === 'x.a' ? 3 : id === 'x.gone' ? null : 0);
    const f = R.blank().f, inv = { 'x.a': 1 };
    for (let d = 1; d <= 12; d++) { inv['x.a'] = d; R.sync(f, inv, d, keep, false); }
    t.eq([f.b['x.a'].length, f.b['x.a'].reduce((a, b) => a + b[1], 0), f.b['x.a'][0][0]], [8, 12, 1], '批次最多 8 批，數量不會少，併起來的算比較舊的那天');
    f.b['x.gone'] = [[1, 2]]; inv['x.gone'] = 2; R.sync(f, inv, 12, keep, false);
    t.eq(f.b['x.gone'], [[1, 2]], '物品目錄還沒載到的東西：先不動它的紀錄');
    delete inv['x.gone']; R.sync(f, inv, 12, keep, false);
    t.eq(f.b['x.gone'], undefined, '背包裡沒有了才清掉');
    const big = {}; for (let i = 0; i < 300; i++) big['y.' + i] = 2;
    const f2 = R.blank().f; R.sync(f2, big, 1, () => 5, false);
    t.eq(Object.keys(f2.b).length, 150, '最多追蹤 150 樣（超過的當作今天才拿到）');
    const x = R.blank(); x.f = f2; t.ok(R.size(x) < 8000, '追蹤到上限時進度還是很小（' + R.size(x) + ' 字元，上限 60000）');
  }

  t.section('保存期限：冰箱壞掉');
  {
    const keep = () => 4, inv = { a: 2 };
    let f = R.blank().f; R.sync(f, inv, 1, keep, false); R.sync(f, inv, 2, keep, false); R.sync(f, inv, 3, keep, false);
    t.eq(f.b.a, [[1, 2]], '冰箱正常：照目錄的天數');
    f = R.blank().f; R.sync(f, inv, 1, keep, true); R.sync(f, inv, 2, keep, true); R.sync(f, inv, 3, keep, true);
    t.eq([f.b.a, R.fresh(f, 'a', 2, 3, 4).due], [[[-1, 2]], 3], '冰箱連壞兩晚：多老 2 天（第 5 天到期變第 3 天）');
    f = R.blank().f; R.sync(f, inv, 1, keep, false); R.sync(f, inv, 2, keep, true);
    t.eq(f.b.a, [[1, 2]], '早上才發現壞掉：昨晚不算');
    R.sync(f, inv, 2, keep, false); R.sync(f, inv, 3, keep, false);
    t.eq(f.b.a, [[1, 2]], '當天修好：不會多老');
    f = R.blank().f; R.sync(f, inv, 1, keep, true); R.sync(f, inv, 1, keep, true);
    t.eq(f.b.a, [[1, 2]], '同一天看幾次都不會重複算');
  }

  t.section('模組：新的一天提醒、丟掉、對外的 fresh()');
  {
    const H = fakeHost(win, { inv: { 'cvs.bento': 2, 'top.egg': 3 } }); M.init(H);
    M.on('load', H.snap());
    t.eq(H.ext('growth').f.b, { 'cvs.bento': [[1, 2]], 'top.egg': [[1, 3]] }, '讀檔時記下背包裡會壞的東西');
    t.eq(G.fresh('cvs.bento'), { total: 2, ok: 0, soon: 2, bad: 0, due: 2 }, 'fresh()：便當保存 1 天，明天到期');
    t.eq(G.fresh('top.egg'), { total: 3, ok: 3, soon: 0, bad: 0, due: 11 }, 'fresh()：雞蛋');
    t.eq(G.fresh('cvs.water'), { total: 0, ok: 0, soon: 0, bad: 0, due: 0 }, 'fresh()：沒有的東西');
    M.on('day', H.snap()); t.eq(H.toasts.length, 0, '第 1 天早上：沒有東西到期，不提醒');
    H.st.day = 2; M.on('day', H.snap());
    t.eq(H.toasts.length, 1, '第 2 天早上：便當今天到期，提醒一次');
    t.ok(/今天到期：番茄蛋包飯便當/.test(H.toasts[0]), '提醒寫出是什麼');
    M.on('day', H.snap()); M.on('load', H.snap()); M.on('tick', H.snap());
    t.eq(H.toasts.length, 1, '同一天不會重複提醒');
    H.st.day = 3; M.on('day', H.snap());
    t.ok(H.toasts.length === 2 && /有東西過期了：番茄蛋包飯便當/.test(H.toasts[1]), '第 3 天：過期了，再提醒一次');
    t.eq([H.st.inv['cvs.bento'], G.fresh('cvs.bento').bad], [2, 2], '過期的東西不會被自動刪掉');
    H.st.inv['cvs.bento'] = 1; M.on('tick', H.snap());
    t.eq(H.ext('growth').f.b['cvs.bento'], [[1, 1]], '別的模組吃掉一個：下一拍就跟上');
    H.st.flags['home.broken'] = 'fridge'; M.on('tick', H.snap()); H.st.day = 4; M.on('day', H.snap());
    t.eq(G.fresh('top.egg').due, 10, '冰箱壞了一晚：雞蛋早一天到期');
    H.st.flags['home.broken'] = 'tv'; M.on('tick', H.snap()); H.st.day = 5; M.on('day', H.snap());
    t.eq(G.fresh('top.egg').due, 10, '壞的是電視：不影響');
    // 練習用掉材料後，批次也跟著扣
    H.st.inv['food.veg'] = 2; M.on('tick', H.snap());
    M.on('life', H.snap());
    t.eq([H.ext('growth').ms, H.ext('growth').pr.st, Object.keys(H.ext('growth').f.b).length > 0], [{}, 0, true], '開新人生：進度清空，背包重新記');
  }

  t.section('壞掉的存檔資料');
  {
    t.eq(R.norm(null), R.blank(), '沒有進度');
    t.eq(R.norm('壞掉'), R.blank(), '不是物件');
    t.eq(R.norm([1, 2]), R.blank(), '是陣列');
    const n = R.norm({ pr: { d: 'x', c: { cook: 99, nope: 2, paint: -1 }, st: 1e9 }, ms: { cook: [5, 6, '10', 10], nope: [5] }, sp: { cook: { d: 'q' }, paint: { d: 'b', re: 5 } }, w: 'x', f: { b: { a: [[1, 2], [1, 0], 'x', [1.5, 2]], b: 'x' }, d: -3, wd: 'q' } });
    t.eq(n.pr, { d: 0, c: { cook: 3 }, st: 99 }, '次數夾在合理範圍、不認得的技能丟掉');
    t.eq([n.ms, n.sp], [{ cook: [5, 10] }, { paint: { d: 'b', re: 1 } }], '里程碑只留認得的等級；專精只留 a／b');
    t.eq([n.w.sets, n.f], [[], { b: { a: [[1, 2]] }, d: 0, fb: 0, wd: 0 }], '穿搭與批次：壞的丟掉、好的留著');
  }

  t.section('沒有場所模組時（花種子不在目錄）');
  {
    const w2 = boot(['os/neon/catalog.js', 'os/neon/growth.js']);
    t.ok(!w2.NeonCatalog.get('place.seed'), '沒載入 place.js：目錄裡沒有花種子');
    t.ok(!!w2.NeonGrowth, '模組照常載入');
  }

  t.section('文字：沒有簡體字、沒有程式用語');
  {
    const src = fs.readFileSync(path.join(ROOT, 'os/neon/growth.js'), 'utf8');
    const SIMP = '这们来时说对过还没为发后会经么样点进现开关买卖门问间东车话让给从电视厅创边写见觉读认识选择单钱币价账务员体动态应该吗亲爱师无报纸级丢弃练习库节约饭团鸡蛋过期鲜东西冰箱坏维修换装饰发型颜色层专长绘画乐舞蹈语言园艺设计手';
    const TRAD = new Set('後會經過發現開關買賣門問間東車話讓給從電視廳創邊寫見覺讀認識選擇單錢幣價帳務員體動態應該嗎親愛師無報紙級丟棄練習庫節約飯糰雞蛋期鮮西冰箱壞維修換裝飾型顏色層專長繪畫樂舞蹈語言園藝設計手對還沒為樣點進時說來們這麼');
    const hits = [...new Set(SIMP)].filter((ch) => !TRAD.has(ch) && src.indexOf(ch) >= 0);
    t.eq(hits, [], '原始碼裡沒有常見的簡體字');
    const ui = []; SK.forEach((k) => { D.PRACTICE[k].forEach((p) => ui.push(p.n, p.d, typeof p.where === 'object' ? p.where.hint : '')); D.SPEC[k].forEach((s) => ui.push(s[1], s[2])); D.TITLES[k].forEach((x) => ui.push(x)); });
    t.ok(ui.every((s) => !/[A-Za-z_]{3,}|undefined|null|NaN/.test(s)), '練習、專精、稱號的文字裡沒有英文代號');
    t.ok(!/體重|節食|減肥|瘦/.test(src), '不拿體重、節食當條件');
  }
};
