// 新霓市・新人生設定／身分證／存檔管理（os/neon/sys/start.js）的規則測試
//   node tools/neon-test/rules.js start
'use strict';

const FILE = 'os/neon/sys/start.js';
const KEY_SAVE = 'warmth.neon.save', KEY_SLOT = 'warmth.neon.slot.', KEY_SEEN = 'warmth.neon.seen', KEY_LEGACY = 'warmth.neon.legacy';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 假的 localStorage（假本體沒有）
function fakeLS(init) {
  const m = new Map(Object.entries(init || {}));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, keys: () => [...m.keys()], _m: m };
}
// 照本體 saveNow 的樣子，從假本體的狀態做一份存檔
function saveOf(w) { return Object.assign({ v: 1, nst: {}, taMet: {}, course: '', courses: {}, hob: {}, hobF: '', goals: {}, log: [], feed: [], hub: null }, w.saveData()); }

module.exports = async function (t) {
  const mk = (o) => t.world(Object.assign({ files: [FILE] }, o || {}));
  // 開新人生（born）的世界
  const born = (o, over) => { const w = mk(o); w.newLife(over); return w; };
  // 用畫面把設定流程走到確認頁（不按確認）。o：{ mode, story, path, fam, self, redraw, pick（第幾張，預設 0）, alloc: true 平均分配 }
  function walk(w, o) {
    o = o || {};
    const NS = w.window.NeonStart, ui = w.ui;
    NS.setup(o.ctx || {});
    const step = () => ui.top().getAttribute('data-step');
    if (step() !== 'mode') throw new Error('設定流程沒有從世界模式開始：' + step());
    ui.click(o.mode || '自由人生'); if (o.story) ui.click(o.story);
    ui.click('下一步'); ui.click(o.path || '初入社會');
    ui.click('下一步'); ui.click(o.fam || '科技家庭');
    ui.click('下一步');
    if (o.self) { ui.click('自己選一個普通天賦'); ui.click(o.self); }
    else {
      ui.click('抽三張天賦卡'); if (o.redraw) ui.click('重抽一次');
      ui.top().querySelectorAll('.ns-tc')[o.pick || 0].click();
    }
    ui.click('下一步');
    if (o.alloc !== false) ui.click('幫我平均分配');
    ui.click('下一步');
    return step();
  }
  const finish = (w, o) => { const s = walk(w, o); if (s !== 'ok') throw new Error('沒有走到確認頁：' + s); return w.ui.click('確認，開始這段人生'); };

  // ============================================================
  t.section('原始碼與載入');
  t.lint(FILE);
  const src = t.read(FILE);
  t.ok(!/=>|\blet\s|\bconst\s|\bclass\s+\w|\basync\s|\bawait\s|\?\.[A-Za-z_(\[]/.test(src), '沒有箭頭函式、let／const、class、async／await、?.');
  const w0 = mk();
  t.ok(typeof w0.window.document === 'undefined', '沒有 document 的環境也載得起來（檔案最上層沒有碰 document）');
  const NS0 = w0.window.NeonStart, R = NS0.R;
  t.ok(NS0 && NS0.v === 1, 'window.NeonStart 存在');
  t.eq(['id.card', 'start.modes', 'start.gov', 'start.saves'].map((k) => w0.W.ui.has(k)), [true, true, true, true], '四個掛點都登記了');
  t.ok(w0.W.sysList().indexOf('start') >= 0, 'W.sys 登記了 start');
  t.eq(w0.W.problems.length, 0, '登記時沒有問題');
  t.eq(w0.warns, [], '載入時沒有警告');
  t.ok(w0.W.mods.length === 1, 'W.mods 放了一個修正值函式');

  // ============================================================
  t.section('資料表');
  const hostSkills = t.fake.SKILLS.map((x) => x[0]), hostAttr = t.fake.ATTRS.map((x) => x[0]), hostDist = t.fake.DIST.map((d) => d.k);
  t.eq(R.SKILLS.map((x) => x[0]), hostSkills, '技能代號跟本體一樣');
  t.eq(R.MODES.map((m) => m.id), ['free', 'immer', 'easy', 'campus', 'idol', 'biz', 'tech', 'sandbox', 'story', 'observer'], '規格的十種世界模式都在');
  t.eq(R.MODES.map((m) => m.n), ['自由人生', '沉浸人生', '輕鬆人生', '校園人生', '偶像人生', '創業人生', '科技人生', '自訂沙盒', '故事人生', '觀察者模式'], '世界模式的名稱照規格');
  t.eq(R.MODES.filter((m) => m.soon).map((m) => m.id), ['observer'], '只有觀察者模式標示開發中');
  // 每個可以選的模式都有真的效果：倍率不是全部 1、或可以自訂規則、或有起始條件（自由人生是基準）
  R.MODES.filter((m) => !m.soon && m.id !== 'free').forEach((m) => {
    const f = R.modeFx(m.id, { price: 1, wage: 1, rent: 1, xp: 1 });
    const real = ['price', 'sell', 'wage', 'rent', 'xp', 'fans'].some((k) => f[k] !== 1) || Object.keys(f.xs).length > 0 || Object.keys(f.wd).length > 0 || m.custom || m.story;
    t.ok(real, m.n + ' 有真的效果');
    t.ok(m.custom || m.story || R.modeLines(m.id).length > 0, m.n + ' 的效果說明列得出來');
  });
  t.eq(R.modeLines('free'), [], '自由人生沒有加減（基準）');
  t.eq(R.PATHS.length, 9, '九種人生起點'); t.eq(R.FAMS.length, 8, '八種家庭背景'); t.eq(R.STORIES.length, 3, '三段來歷');
  t.eq(R.PATHS.map((p) => p.n), ['新生入學', '初入社會', '外地移居者', '自由工作者', '藝術創作者', '偶像練習生', '科技人才', '富裕家庭子女', '自訂人生'], '人生起點照規格');
  t.eq(R.FAMS.map((p) => p.n), ['普通家庭', '學生家庭', '獨立生活', '藝術家庭', '商業家庭', '科技家庭', '演藝家庭', '自訂背景'], '家庭背景照規格');
  const ids = (list) => list.map((x) => x.id);
  [R.MODES, R.PATHS, R.FAMS, R.TALENTS, R.STORIES].forEach((list, i) => t.eq(new Set(ids(list)).size, list.length, '第 ' + (i + 1) + ' 張表的 id 不重複'));
  t.ok(R.TALENTS.length >= 20, '天賦至少 20 種（' + R.TALENTS.length + '）');
  ['SSR', 'SR', 'R', 'N'].forEach((r) => t.ok(R.TALENTS.filter((x) => x.r === r).length >= 3, r + ' 天賦至少 3 種'));
  t.ok(Math.abs(R.ODDS.SSR + R.ODDS.SR + R.ODDS.R + R.ODDS.N - 1) < 1e-9, '稀有度機率加起來是 1');
  const C = w0.window.NeonCatalog, IK = /^[a-z0-9][a-z0-9_.:-]{0,47}$/i;
  let tableBad = [];
  const itemIds = [];
  R.MODES.concat(R.PATHS, R.FAMS).forEach((x) => {
    Object.keys(x.pts || {}).forEach((k) => { if (hostSkills.indexOf(k) < 0 || !(x.pts[k] >= 1 && x.pts[k] <= R.PT_CAP)) tableBad.push(x.id + ' pts ' + k); });
    Object.keys(x.attr || {}).forEach((k) => { if (hostAttr.indexOf(k) < 0 || Math.abs(x.attr[k]) > 3) tableBad.push(x.id + ' attr ' + k); });
    Object.keys(x.rep || {}).forEach((k) => { if (hostDist.indexOf(k) < 0 || !(x.rep[k] >= 1 && x.rep[k] <= 10)) tableBad.push(x.id + ' rep ' + k); });
    Object.keys(x.inv || {}).forEach((k) => { if (!C.name(k) || !(x.inv[k] >= 1 && x.inv[k] <= 30)) tableBad.push(x.id + ' inv ' + k); });
    if (x.item) { itemIds.push(x.item.id); if (!IK.test(x.item.id) || !x.item.n || x.item.n.length > 24 || (x.item.note || '').length > 140) tableBad.push(x.id + ' item'); }
  });
  R.STORIES.forEach((x) => { itemIds.push(x.item.id); if (hostDist.indexOf(x.dist) < 0 || !IK.test(x.item.id) || x.item.n.length > 24 || x.item.note.length > 140) tableBad.push(x.id + ' story'); });
  t.eq(tableBad, [], '起始條件的代號都存在、數字都在本體的單次上限內');
  t.eq(new Set(itemIds).size, itemIds.length, '起始物品的 id 不重複');
  t.ok(itemIds.every((x) => x.indexOf('start.') === 0), '起始物品的 id 都用 start. 開頭');
  let talBad = [];
  R.TALENTS.forEach((x) => {
    if (!x.n || !x.d || !x.t || !x.fx.length) talBad.push(x.id);
    x.fx.forEach((e) => {
      if (['xp', 'xpt', 'price', 'sell', 'wage', 'rent', 'fans'].indexOf(e[0]) < 0) talBad.push(x.id + ' kind');
      if (e[0] === 'xp' && e[1] !== '*' && hostSkills.indexOf(e[1]) < 0) talBad.push(x.id + ' skill');
      if (e[0] === 'xpt' && !(e[1][0] >= 0 && e[1][1] > e[1][0])) talBad.push(x.id + ' time');
      if (!(e[2] > 0.5 && e[2] < 1.5) || Math.abs(e[3]) > 0.06) talBad.push(x.id + ' num');
    });
    if (x.grow !== '*' && !(Array.isArray(x.grow) && x.grow.every((k) => hostSkills.indexOf(k) >= 0))) talBad.push(x.id + ' grow');
  });
  t.eq(talBad, [], '天賦表的格式都對');
  t.eq(R.STEPS.map((x) => x[0]), ['mode', 'path', 'fam', 'tal', 'skill', 'ok'], '設定流程的六個步驟');

  // ============================================================
  t.section('公式：等級、倍率、天賦成長');
  t.eq([0, 11, 12, 47, 48, 4332, 28812, 9e9].map(R.lv), [1, 1, 2, 2, 3, 20, 50, 100], '技能等級 lv = 1 + floor(sqrt(xp/12))，最高 100');
  t.eq([R.lv(60), t.fake.skillLv(60), R.lv(1200), t.fake.skillLv(1200)], [3, 3, 11, 11], '等級公式跟本體一樣');
  t.eq([undefined, 0, 0.44, 0.5, 0.97, 1.04, 1.26, 9].map(R.rule), [1, 0.5, 0.5, 0.5, 1, 1, 1.3, 1.5], '沙盒倍率：0.5–1.5，一格 0.1');
  t.eq(R.rules({ price: 3, wage: 'x', rent: 0.8 }), { price: 1.5, wage: 0.5, rent: 0.8, xp: 1 }, 'R.rules 補齊並夾值');
  t.eq(R.modeFx('easy'), { price: 0.85, sell: 1, wage: 1.1, rent: 0.8, xp: 1.2, fans: 1, xs: {}, wd: {} }, '輕鬆人生的倍率');
  t.eq(R.modeFx('nope'), R.modeFx('free'), '不認得的模式當成自由人生');
  const sand = R.modeFx('sandbox', { price: 0.5, wage: 1.5, rent: 0.7, xp: 1.3 });
  t.eq([sand.price, sand.wage, sand.rent, sand.xp, sand.sell], [0.5, 1.5, 0.7, 1.3, 0.5], '沙盒照自訂規則；物價調低時賣出價跟著低（不能低買高賣）');
  t.eq(R.modeFx('sandbox', { price: 1.5 }).sell, 1, '沙盒物價調高時賣出價不跟著漲');
  const env = (lv, min) => ({ min: min == null ? 600 : min, lv: (k) => (typeof lv === 'number' ? lv : (lv && lv[k]) || 1), venueDist: (id) => ({ 'academy.lab': 'academy', 'core.office': 'core' }[id] || '') });
  const mod = (mode, tal, key, ctx, e, rules) => R.mod({ mode, rules, tal: tal || '' }, key, ctx || {}, e || env(1));
  t.eq(['price', 'sell', 'wage', 'rent', 'xp', 'fans'].map((k) => mod('free', '', k)), [null, null, null, null, null, null], '自由人生、沒有天賦：全部沒有修正（null）');
  t.eq(['price', 'sell', 'wage', 'rent', 'xp', 'fans'].map((k) => mod('immer', '', k)), [1.1, null, 1.05, 1.15, 1.1, null], '沉浸人生');
  t.eq(['price', 'wage', 'rent', 'xp'].map((k) => mod('easy', '', k)), [0.85, 1.1, 0.8, 1.2], '輕鬆人生');
  t.eq(['price', 'wage', 'xp'].map((k) => mod('campus', '', k)), [0.95, 0.9, 1.2], '校園人生');
  t.eq([mod('idol', '', 'fans'), mod('idol', '', 'wage'), mod('idol', '', 'xp', { skill: 'dance' }), mod('idol', '', 'xp', { skill: 'code' })], [1.25, 0.9, 1.2, null], '偶像人生：粉絲、薪水、表演類技能');
  t.eq([mod('biz', '', 'sell'), mod('biz', '', 'rent'), mod('biz', '', 'xp', { skill: 'biz' }), mod('biz', '', 'xp', { skill: 'craft' })], [1.1, 1.1, 1.25, 1.1], '創業人生');
  t.eq([mod('tech', '', 'price'), mod('tech', '', 'xp', { skill: 'code' }), mod('tech', '', 'wage', { dist: 'academy' }), mod('tech', '', 'wage', { venue: 'academy.lab' }), mod('tech', '', 'wage', { venue: 'core.office' }), mod('tech', '', 'wage', {})], [1.05, 1.25, 1.1, 1.1, null, null], '科技人生：在瀾核工作才有薪水加成（ctx.dist 或場所所在的區）');
  t.eq(['price', 'wage', 'rent', 'xp'].map((k) => mod('sandbox', '', k, {}, env(1), { price: 0.7, wage: 1.2, rent: 1.4, xp: 0.9 })), [0.7, 1.2, 1.4, 0.9], '自訂沙盒照規則');
  t.eq(['crowd', 'sector', 'nope'].map((k) => mod('easy', 'citykid', k)), [null, null, null], '不歸這裡管的修正值回傳 null');
  const tal = (id) => R.TALENTS.find((x) => x.id === id);
  t.eq([R.stage(tal('pitch'), () => 19), R.stage(tal('pitch'), () => 20), R.stage(tal('pitch'), () => 49), R.stage(tal('pitch'), () => 50)], [0, 1, 1, 2], '天賦成長：相關技能 LV.20 進第一階、LV.50 進第二階');
  t.eq(R.stage(tal('pitch'), (k) => (k === 'code' ? 80 : 1)), 0, '不相關的技能不算成長');
  t.eq(R.stage(tal('memory'), (k) => (k === 'garden' ? 55 : 1)), 2, "grow:'*' 看全部技能的最高等級");
  t.eq([0, 1, 2].map((s) => R.talVal(tal('pitch').fx[0], s)), [1.25, 1.28, 1.31], '絕對音感：1.25 → 1.28 → 1.31');
  t.eq([0, 1, 2].map((s) => R.talVal(tal('thrift').fx[0], s)), [0.95, 0.93, 0.91], '精打細算：0.95 → 0.93 → 0.91');
  t.eq([mod('free', 'pitch', 'xp', { skill: 'music' }), mod('free', 'pitch', 'xp', { skill: 'code' }), mod('free', 'pitch', 'xp', { skill: 'music' }, env({ music: 50 }))], [1.25, null, 1.31], '天賦只影響對應的技能，成長後變強');
  t.eq([mod('free', 'early', 'xp', { skill: 'cook' }, env(1, 360)), mod('free', 'early', 'xp', { skill: 'cook' }, env(1, 599)), mod('free', 'early', 'xp', { skill: 'cook' }, env(1, 600)), mod('free', 'early', 'xp', { skill: 'cook' }, env(1, 359))], [1.15, 1.15, null, null], '早起的鳥：06:00–10:00 才有效');
  t.eq([mod('free', 'night', 'xp', {}, env(1, 1260)), mod('free', 'night', 'xp', {}, env(1, 1440)), mod('free', 'night', 'xp', {}, env(1, 1259))], [1.15, 1.15, null], '深夜專注：21:00 以後才有效');
  t.eq(mod('easy', 'memory', 'xp', { skill: 'code' }), 1.344, '模式和天賦相乘（1.2 × 1.12）');
  t.eq(mod('idol', 'stage', 'fans'), 1.5, '偶像人生 × 舞台魅力（1.25 × 1.2）');
  t.eq(mod('easy', 'citykid', 'rent'), 0.768, '輕鬆人生 × 城市之子（0.8 × 0.96）');
  t.ok(R.talLines('pitch', 0)[0].indexOf('音樂經驗 ×1.25') === 0 && R.talLines('early', 0)[0].indexOf('06:00–10:00') === 0, '天賦效果說明');
  // 所有組合都在合理範圍；同一時間「賣出價÷物價」不會太高（賣東西的系統回收價低於這個倒數就沒有低買高賣）
  let lo = 9, hi = 0, ratio = 0, ratioSand = 0, cross = 0;
  const cheap = {}, dear = {};
  R.MODES.filter((m) => !m.soon).forEach((m) => R.TALENTS.concat([{ id: '' }]).forEach((x) => [1, 20, 50].forEach((lv) => {
    const e = env(lv, 400), rules = { price: 0.5, wage: 1.5, rent: 0.5, xp: 1.5 };
    ['price', 'sell', 'wage', 'rent', 'fans'].forEach((k) => { const v = mod(m.id, x.id, k, { dist: 'academy' }, e, rules) || 1; lo = Math.min(lo, v); hi = Math.max(hi, v); });
    hostSkills.forEach((k) => { const v = mod(m.id, x.id, 'xp', { skill: k }, e, rules) || 1; lo = Math.min(lo, v); hi = Math.max(hi, v); });
    const p = mod(m.id, x.id, 'price', {}, e, rules) || 1, s = mod(m.id, x.id, 'sell', {}, e, rules) || 1;
    if (m.custom) ratioSand = Math.max(ratioSand, s / p); else { ratio = Math.max(ratio, s / p); cheap[x.id] = Math.min(cheap[x.id] || 9, p); dear[x.id] = Math.max(dear[x.id] || 0, s); }
  })));
  Object.keys(cheap).forEach((id) => { cross = Math.max(cross, dear[id] / cheap[id]); });
  t.ok(lo >= 0.4 && hi <= 2.2, '全部模式 × 天賦 × 成長階段的倍率都在 0.4–2.2 之間（實際 ' + lo + '–' + hi + '）');
  t.ok(ratio <= 1.45, '同一時間賣出價÷物價最高 ' + ratio.toFixed(3) + '（不超過 1.45）');
  t.ok(ratioSand <= 1.25, '沙盒裡賣出價÷物價最高 ' + ratioSand.toFixed(3) + '（不超過 1.25）');
  t.ok(cross > 1 && cross <= 1.6, '同一個天賦、換模式前後「最貴的賣價÷最便宜的買價」最高 ' + cross.toFixed(3) + '（不超過 1.6；換一次模式要隔 7 天）');

  // ============================================================
  t.section('天賦抽卡：固定種子、機率、保底');
  t.eq(R.draw(12345, 0), R.draw(12345, 0), '同一個種子抽到的一樣');
  t.ok(JSON.stringify(R.draw(12345, 0)) !== JSON.stringify(R.draw(12345, 1)), '重抽會換一組');
  let dup = 0, badId = 0, noPity = 0, cnt = { SSR: 0, SR: 0, R: 0, N: 0 }, diff = 0;
  const NDRAW = 6000;
  for (let s = 1; s <= NDRAW; s++) {
    const a = R.draw(s * 7919, 0), b = R.draw(s * 7919, 1);
    if (new Set(a).size !== 3 || new Set(b).size !== 3) dup++;
    a.concat(b).forEach((id) => { if (!tal(id)) badId++; });
    cnt[tal(a[0]).r]++;
    if (!b.some((id) => tal(id).r === 'SR' || tal(id).r === 'SSR')) noPity++;
    if (JSON.stringify(a) !== JSON.stringify(R.draw(s * 7919 + 1, 0))) diff++;
  }
  t.eq([dup, badId], [0, 0], NDRAW + ' 次抽卡：三張都不重複、都是表上的天賦');
  t.eq(noPity, 0, '重抽的那一次一定至少有一張 SR 以上');
  t.ok(diff > NDRAW * 0.9, '不同種子抽到的大多不一樣');
  ['SSR', 'SR', 'R', 'N'].forEach((r) => t.ok(Math.abs(cnt[r] / NDRAW - R.ODDS[r]) < 0.025, '第一張是 ' + r + ' 的比例 ' + (cnt[r] / NDRAW).toFixed(3) + ' 接近公布的 ' + R.ODDS[r]));
  t.eq([R.cards({ rolls: 0 }, 5), R.cards({ rolls: 1 }, 5), R.cards({ rolls: 2 }, 5), R.cards({ rolls: 9 }, 5)], [[], R.draw(5, 0), R.draw(5, 1), R.draw(5, 1)], 'R.cards：沒抽是空的；抽過看第一組；重抽後看第二組（最多重抽一次）');

  // ============================================================
  t.section('草稿：技能點、資金、每一步的檢查');
  const D = (o) => Object.assign(R.newDraft({}), o || {});
  t.eq(R.newDraft({ mode: 'observer' }).mode, 'free', '開發中的模式不會變成草稿的預設');
  t.eq([R.points(D()), R.points(D({ fam: 'student' })), R.points(D({ fam: 'bizfam' })), R.points(D({ fam: 'student', path: 'custom' }))], [8, 14, 8, 17], '自由技能點：基本 8 ＋家庭 ＋起點');
  t.eq(R.fixed(D({ mode: 'tech', path: 'techie', fam: 'techfam' })), { code: 5, design: 2 }, '固定技能點相加，每項最多 5');
  t.eq([R.funds(D({ fam: 'normal' })), R.funds(D({ fam: 'bizfam' })), R.funds(D({ fam: 'normal', path: 'wealthy' })), R.funds(D({ fam: 'customf', funds: 33400 })), R.funds(D({ fam: 'customf', funds: 999999 })), R.funds(D({ fam: 'customf', funds: 999999, mode: 'sandbox' })), R.funds(D({ fam: 'customf', funds: -5 }))], [8000, 80000, 28000, 33000, 80000, 200000, 0], '起始資金：家庭＋起點；自訂有上限（沙盒 200,000，其他 80,000）');
  const dA = D({ mode: 'tech', path: 'techie', fam: 'techfam' });
  t.eq([R.canAdd(dA, 'code'), R.canAdd(dA, 'design'), R.canAdd(dA, 'nope'), R.canSub(dA, 'design')], [false, true, false, false], '已經到 5 點的技能不能再加；沒分配的不能減');
  dA.alloc = { design: 3, cook: 5, paint: 2 };
  t.eq([R.used(dA), R.points(dA), R.canAdd(dA, 'paint'), R.canAdd(dA, 'design'), R.canSub(dA, 'cook')], [10, 10, false, false, true], '點數用完就不能再加');
  t.eq(R.skillXp(dA), { cook: 60, paint: 24, code: 60, design: 60 }, '技能經驗＝點數 × 12，每項最多 60（本體單次上限）');
  t.eq(R.stepErr(D(), 0), '', '預設的自由人生可以往下');
  t.ok(R.stepErr(D({ mode: 'observer' }), 0).indexOf('開發中') >= 0, '觀察者模式不能選');
  t.ok(!!R.stepErr(D({ mode: 'story' }), 0) && R.stepErr(D({ mode: 'story', story: 'letter' }), 0) === '', '故事人生要先選來歷');
  t.ok(!!R.stepErr(D(), 1) && R.stepErr(D({ path: 'worker' }), 1) === '', '要選人生起點');
  t.ok(!!R.stepErr(D(), 2) && R.stepErr(D({ fam: 'solo' }), 2) === '', '要選家庭背景');
  const c5 = R.draw(5, 0), other = R.TALENTS.find((x) => c5.indexOf(x.id) < 0 && R.draw(5, 1).indexOf(x.id) < 0).id;
  t.ok(!!R.stepErr(D(), 3, 5), '還沒抽卡不能往下');
  t.ok(!!R.stepErr(D({ rolls: 1 }), 3, 5), '抽了還沒選不能往下');
  t.eq(R.stepErr(D({ rolls: 1, pick: c5[1] }), 3, 5), '', '選抽到的卡可以');
  t.ok(!!R.stepErr(D({ rolls: 1, pick: other }), 3, 5), '不能選沒抽到的卡（改存檔也沒用）');
  t.ok(!!R.stepErr(D({ rolls: 2, pick: c5.find((x) => R.draw(5, 1).indexOf(x) < 0) || other }), 3, 5), '重抽之後不能回頭選第一組');
  t.ok(!!R.stepErr(D({ rolls: 0, pick: c5[0] }), 3, 5), '沒抽就不能選');
  t.eq(R.stepErr(D({ self: 1, pick: 'thrift' }), 3, 5), '', '自己選：普通天賦可以');
  t.ok(!!R.stepErr(D({ self: 1, pick: 'memory' }), 3, 5), '自己選不能選 SSR');
  t.ok(!!R.stepErr(D({ alloc: { cook: 9 } }), 4), '單項超過 5 點不行');
  t.ok(!!R.stepErr(D({ alloc: { cook: 5, paint: 5 } }), 4), '超過總點數不行');
  t.ok(!!R.stepErr(D({ alloc: { cook: -3, paint: 5, music: 5 } }), 4), '負的點數不行');
  t.ok(!!R.stepErr(null), '沒有草稿不行');

  // ============================================================
  t.section('結算計畫（R.plan）');
  const full = (o) => D(Object.assign({ mode: 'free', path: 'worker', fam: 'normal', self: 1, pick: 'thrift' }, o || {}));
  const card = { id: 'start.idcard', n: '新霓市市民身分證', note: '測試' };
  const p1 = R.plan(full(), { born: 1, coin: 30000, day: 1, card }, 9);
  t.ok(p1.ok, '完整的草稿算得出計畫');
  t.eq([p1.delta, p1.target], [-22000, 8000], '普通家庭：30,000 調整成 8,000');
  t.eq(p1.fx.flags, { 'start.done': 1, 'start.mode': 'free', 'start.path': 'worker', 'start.fam': 'normal', 'start.tal': 'thrift' }, '旗標記下模式、起點、家庭、天賦');
  t.eq(p1.fx.items.map((x) => x.id), ['start.idcard', 'start.fam.normal', 'start.kit.worker'], '收藏：身分證、家庭的東西、起點的東西');
  t.eq([p1.fx.attr, p1.fx.rep, p1.fx.inv], [{ eq: 1 }, { core: 6 }, { 'cvs.noodle': 2, 'cvs.water': 2, 'daily.tissue': 1 }], '能力、聲望、背包');
  t.eq(R.plan(full({ fam: 'bizfam', path: 'wealthy' }), { born: 1, coin: 30000, day: 3, card }, 9).delta, 70000, '商業家庭＋富裕家庭子女：+70,000');
  t.eq(R.plan(full({ fam: 'bizfam' }), { born: 0, coin: 123, day: 40, card }, 9).delta, 0, '不是這個系統開的人生（舊存檔）：霓幣不動');
  const pPoor = R.plan(full(), { born: 1, coin: 5000, day: 1, card }, 9);
  t.ok(!pPoor.ok && /花掉/.test(pPoor.err), '已經把起始資金花掉的人不能選資金比較少的家庭（不會變成負的，也不會白賺差額）');
  t.ok(R.plan(full(), { born: 1, coin: 22000, day: 1, card }, 9).ok, '剛好付得起差額就可以');
  const pS = R.plan(full({ mode: 'story', story: 'ticket' }), { born: 1, coin: 30000, day: 1, card }, 9);
  t.eq([pS.fx.clues, pS.fx.rep.green, pS.fx.items.map((x) => x.id).indexOf('start.keep.ticket') >= 0], [1, 8, true], '故事人生：線索 +1、那一區聲望 +8、一件信物');
  const lg = R.legacy({ coin: 999999, items: [{ id: 'old.ring', n: '舊戒指', note: 'x' }, { id: 'old.ring', n: '重複' }, { id: 'bad id', n: 'x' }, { id: 'old.b', n: '第二件' }, { id: 'old.c', n: '第三件' }], from: { name: '前一位' } });
  t.eq([lg.coin, lg.items.map((x) => x.id), lg.from], [50000, ['old.ring', 'old.b'], '前一位'], '上一段人生留下的東西：霓幣最多 50,000、物品最多 2 件、格式不對的不收');
  t.eq([R.legacy(null), R.legacy({ used: 1, coin: 500 }), R.legacy({ coin: 0 }), R.legacy([1])], [null, null, null, null], '用過的、空的、格式不對的都不算');
  const pL = R.plan(full({ mode: 'story', story: 'shop' }), { born: 1, coin: 30000, day: 1, card, legacy: lg }, 9);
  t.eq([pL.delta, pL.fx.items.length, pL.fx.items[4].id], [28000, 5, 'old.ring'], '有遺產：霓幣加進起始資金；收藏一次最多 5 件');
  t.eq(R.plan(full(), { born: 0, coin: 30000, day: 1, card, legacy: lg }, 9).legacy, null, '舊存檔補做設定不套用遺產');
  t.ok(!R.plan(full({ pick: 'memory' }), { born: 1, coin: 30000, day: 1, card }, 9).ok, '草稿不合格就沒有計畫');
  // 全部組合的結算內容都在本體的單次上限內（霓幣由 W.earn／W.pay 另外拆）
  let combos = 0, comboBad = [];
  R.MODES.filter((m) => !m.soon).forEach((m) => R.PATHS.forEach((p) => R.FAMS.forEach((f) => {
    const d = full({ mode: m.id, story: m.story ? 'letter' : '', path: p.id, fam: f.id, funds: 80000 });
    hostSkills.forEach((k) => { while (R.canAdd(d, k)) d.alloc[k] = (d.alloc[k] || 0) + 1; });
    const pl = R.plan(d, { born: 1, coin: 30000, day: 1, card, legacy: lg }, 9), e = pl.ok ? t.fake.fxErr(pl.fx) : pl.err;
    combos++;
    if (e) comboBad.push(m.id + '/' + p.id + '/' + f.id + '：' + e);
    else if (R.used(d) !== R.points(d) && Object.keys(pl.fx.skill).some((k) => pl.fx.skill[k] < 60)) comboBad.push(m.id + '/' + p.id + '/' + f.id + '：點數沒用完');
    else if (Math.abs(pl.delta) > 300000) comboBad.push(m.id + '/' + p.id + '/' + f.id + '：金額太大');
  })));
  t.eq(comboBad, [], combos + ' 種模式 × 起點 × 家庭的組合，結算內容都合本體的規則');

  // ============================================================
  t.section('新人生：走完設定流程（畫面）');
  const w1 = born();
  const NS1 = w1.window.NeonStart, ev1 = [];
  ['start.done', 'start.id', 'start.mode', 'earn', 'spend'].forEach((k) => w1.W.on(k, (d) => ev1.push([k, d])));
  t.eq(NS1.status().pending, true, '開新人生之後還沒設定（pending）');
  t.eq(w1.ui.count(), 0, '開新人生不會自動跳出面板（不擋住別的畫面）');
  t.eq([NS1.mode(), NS1.talent()], [{ id: 'free', n: '自由人生' }, null], '設定前：自由人生、沒有天賦');
  t.eq(w1.state.coin, 30000, '設定前霓幣是本體給的 30,000');
  NS1.setup({});
  t.eq([w1.ui.title(), w1.ui.top().getAttribute('data-step')], ['世界模式', 'mode'], '第一步是世界模式');
  t.eq(w1.ui.rows().filter((r) => r.dis).map((r) => r.title), ['觀察者模式'], '觀察者模式按不下去');
  t.ok(/開發中/.test(w1.ui.rows().find((r) => r.title === '觀察者模式').sub), '觀察者模式標示開發中');
  t.eq(w1.ui.click('觀察者模式'), false, '點觀察者模式沒有反應');
  w1.ui.click('自訂沙盒');
  t.ok(w1.ui.top().querySelectorAll('.ns-step').length === 4, '沙盒可以調四個倍率');
  w1.ui.top().querySelector('[data-k="rule-price-"]').click(); w1.ui.top().querySelector('[data-k="rule-price-"]').click();
  t.eq(w1.W.store('start').get().draft.rules.price, 0.8, '按兩次減少：物價 ×0.8（存在草稿裡）');
  w1.ui.click('故事人生');
  t.ok(w1.ui.rows().some((r) => r.title === '一封沒寄出的信'), '故事人生要選來歷');
  t.ok(w1.ui.buttons().find((b) => b.textContent.indexOf('下一步') >= 0).disabled, '還沒選來歷，下一步按不下去');
  w1.ui.click('舊巷的鐵捲門');
  t.ok(!w1.ui.buttons().find((b) => b.textContent.indexOf('下一步') >= 0).disabled, '選了來歷就可以往下');
  w1.ui.click('下一步');
  t.eq(w1.ui.title(), '人生起點', '第二步');
  w1.ui.click('上一步'); t.eq(w1.ui.title(), '世界模式', '可以回上一步'); t.ok(w1.ui.rows().find((r) => r.title === '故事人生').right.indexOf('已選') >= 0, '回上一步選擇還在');
  w1.ui.click('下一步'); w1.ui.click('藝術創作者'); w1.ui.click('下一步');
  t.eq(w1.ui.title(), '家庭背景', '第三步');
  t.eq(w1.ui.rows().map((r) => r.right), ['8,000 NC', '5,000 NC', '12,000 NC', '15,000 NC', '80,000 NC', '30,000 NC', '25,000 NC', '自由設定'], '每個家庭的起始資金都列出來');
  w1.ui.click('自訂背景');
  w1.ui.top().querySelector('[data-k="funds+"]').click();
  t.eq(w1.W.store('start').get().draft.funds, 25000, '自訂背景的資金一格 5,000');
  w1.ui.click('藝術家庭'); w1.ui.click('下一步');
  t.eq(w1.ui.title(), '天賦抽卡', '第四步');
  t.ok(/免費/.test(w1.ui.text()) && /SSR 5%、SR 15%、R 35%、N 45%/.test(w1.ui.text()), '抽卡免費，機率公布在畫面上');
  t.eq(w1.state.coin, 30000, '走到這裡什麼都還沒寫入');
  const seed1 = w1.W.store('start').get().seed;
  w1.ui.click('抽三張天賦卡');
  let cards1 = w1.ui.top().querySelectorAll('.ns-tc');
  t.eq(cards1.map((c) => c.getAttribute('data-k').slice(4)), R.draw(seed1, 0), '抽出來的三張照這段人生的種子');
  t.eq(w1.ui.click('抽三張天賦卡'), false, '抽過之後沒有再抽一次的按鈕');
  // 重新整理不能重骰
  const w1b = w1.reload();
  w1b.window.NeonStart.setup({});
  t.eq([w1b.ui.title(), w1b.ui.top().querySelectorAll('.ns-tc').map((c) => c.getAttribute('data-k').slice(4))], ['天賦抽卡', R.draw(seed1, 0)], '重新整理之後回到同一步、同樣三張（不能重骰）');
  w1b.ui.click('重抽一次');
  t.eq(w1b.ui.top().querySelectorAll('.ns-tc').map((c) => c.getAttribute('data-k').slice(4)), R.draw(seed1, 1), '重抽一次換成第二組');
  t.ok(w1b.ui.buttons().find((b) => b.textContent.indexOf('已經重抽過了') >= 0).disabled, '重抽只有一次');
  const w1c = w1b.reload();
  const NS1c = w1c.window.NeonStart, ev1c = [];
  ['start.done', 'start.id', 'earn', 'spend'].forEach((k) => w1c.W.on(k, (d) => ev1c.push([k, d])));
  NS1c.setup({});
  t.eq(w1c.ui.top().querySelectorAll('.ns-tc').map((c) => c.getAttribute('data-k').slice(4)), R.draw(seed1, 1), '再重新整理還是第二組');
  t.ok(w1c.ui.buttons().find((b) => b.textContent.indexOf('已經重抽過了') >= 0).disabled, '再重新整理也不能多抽');
  t.ok(w1c.ui.buttons().find((b) => b.textContent.indexOf('下一步') >= 0).disabled, '還沒選卡不能往下');
  w1c.ui.top().querySelectorAll('.ns-tc')[2].click();
  const picked = R.draw(seed1, 1)[2];
  t.ok(['SR', 'SSR'].indexOf(tal(picked).r) >= 0 || R.draw(seed1, 1).slice(0, 2).some((id) => ['SR', 'SSR'].indexOf(tal(id).r) >= 0), '重抽的那組至少一張 SR 以上');
  w1c.ui.click('下一步');
  t.eq(w1c.ui.title(), '初始技能', '第五步');
  t.ok(/你有 10 點可以自由分配，已經用了 0 點/.test(w1c.ui.text()), '藝術家庭＋藝術創作者：10 點自由技能點');
  w1c.ui.top().querySelector('[data-k="sk-cook+"]').click(); w1c.ui.top().querySelector('[data-k="sk-cook+"]').click(); w1c.ui.top().querySelector('[data-k="sk-cook-"]').click();
  t.eq(w1c.W.store('start').get().draft.alloc, { cook: 1 }, '加兩點、減一點');
  t.ok(w1c.ui.top().querySelector('[data-k="sk-paint+"]').disabled === false, '繪畫（背景 3 點）還能加');
  w1c.ui.top().querySelector('[data-k="sk-paint+"]').click(); w1c.ui.top().querySelector('[data-k="sk-paint+"]').click();
  t.ok(w1c.ui.top().querySelector('[data-k="sk-paint+"]').disabled, '繪畫到 5 點就不能再加');
  w1c.ui.click('幫我平均分配');
  t.eq(R.used(w1c.W.store('start').get().draft), 10, '平均分配把點數用完');
  w1c.ui.click('下一步');
  t.eq(w1c.ui.title(), '確認人生檔案', '第六步');
  t.ok(/30,000 NC → 15,000 NC/.test(w1c.ui.text()) && /舊巷的鐵捲門/.test(w1c.ui.text()), '確認頁列出霓幣變化與來歷');
  t.eq([w1c.state.coin, w1c.state.items.length, Object.keys(w1c.state.skill).length, w1c.applied.length], [30000, 0, 0, 0], '確認之前什麼都沒寫入');
  const draftBefore = JSON.parse(JSON.stringify(w1c.W.store('start').get().draft));
  t.eq(w1c.ui.click('確認，開始這段人生'), true, '按確認');
  t.eq(w1c.state.coin, 15000, '霓幣變成藝術家庭的 15,000');
  t.eq(w1c.applied.length, 1, '只結算一次（一筆 H.apply）');
  t.eq(w1c.W.ledger()[0], { day: 1, hm: '08:00', amt: -15000, memo: '起始資金調整（藝術家庭）', src: 'start', bal: 15000 }, '帳本記了一筆');
  t.eq(w1c.state.skill, R.skillXp(draftBefore), '技能經驗照分配的給（自己的經驗倍率不算在起始經驗上）');
  t.eq(w1c.state.skill.paint, 60, '繪畫 5 點＝60 經驗');
  t.eq(w1c.state.items.map((x) => x.id), ['start.idcard', 'start.fam.art', 'start.kit.artist', 'start.keep.key'], '收藏：身分證、家傳畫具、速寫本、信物');
  t.eq([w1c.state.clues, w1c.state.rep, w1c.state.attr.cre], [1, { green: 4, alley: 8 }, 11], '線索、聲望、能力');
  t.eq(w1c.state.flags, { 'start.done': 1, 'start.mode': 'story', 'start.path': 'artist', 'start.fam': 'art', 'start.tal': picked }, '旗標');
  const st1 = w1c.W.store('start').get();
  t.eq([st1.done, st1.mode, st1.path, st1.fam, st1.tal, st1.story, st1.draft, st1.hide], [1, 'story', 'artist', 'art', picked, 'shop', null, 1], '設定寫進 store，草稿清掉');
  t.ok(/^NC-\d{8}$/.test(st1.id.no) && st1.id.name === '測試市民' && st1.id.dist === 'alley' && st1.id.day === 1 && st1.id.n === 1, '身分證資料：編號、姓名、區、發證日');
  t.eq(ev1c.map((e) => e[0]), ['spend', 'start.done', 'start.id'], '事件：spend、start.done、start.id');
  t.eq(ev1c[1][1], { mode: 'story', path: 'artist', fam: 'art', talent: picked, born: true }, 'start.done 的資料');
  t.eq(ev1c[2][1], { no: st1.id.no, n: 1 }, 'start.id 的資料');
  t.eq([w1c.ui.title(), w1c.ui.top().getAttribute('data-step')], ['人生檔案建立完成', 'done'], '完成頁');
  t.ok(/新霓市市民身分證/.test(w1c.ui.text()) && /僅供新霓市遊戲世界使用/.test(w1c.ui.text()) && w1c.ui.text().indexOf(st1.id.no) >= 0, '完成頁有身分證');
  t.ok(w1c.ui.buttons().some((b) => b.textContent === '搭列車進城'), '完成頁可以看入城演出');
  let introEnd = 0; NS1c.intro(() => { introEnd++; });
  t.eq(introEnd, 1, '沒有畫布的環境：入城演出直接結束（不會卡住）');
  w1c.ui.click('搭列車進城');
  t.eq(w1c.ui.count(), 0, '演出結束後面板關掉');
  t.eq([NS1c.mode(), NS1c.talent().id, NS1c.status().done, NS1c.id().no], [{ id: 'story', n: '故事人生' }, picked, true, st1.id.no], 'NeonStart.mode()／talent()／status()／id()');
  // 不能再做一次
  const before = JSON.stringify(w1c.state);
  NS1c.setup({});
  t.eq(w1c.ui.top().getAttribute('data-ns'), 'gov', '設定做完之後再開，變成市政府的資料頁（不能重做）');
  w1c.ui.closeAll();
  t.eq(JSON.stringify(w1c.state), before, '再開一次不會改任何東西');
  const w1d = w1c.reload();
  t.eq([w1d.window.NeonStart.status().done, w1d.window.NeonStart.talent().id, w1d.state.coin, w1d.state.items.length], [true, picked, 15000, 4], '重新整理之後設定都還在');
  t.eq(w1d.warns.concat(w1c.warns, w1b.warns, w1.warns), [], '整個流程沒有警告');

  // ============================================================
  t.section('結算是全有或全無；不能重複領');
  const w2 = born();
  w2.state.items = Array.from({ length: 299 }, (x, i) => ({ id: 'junk.' + i, n: '東西' + i, cat: '收藏', from: '', note: '', rare: '', day: 1, back: 0 }));   // 收藏快滿了：這筆結算會被本體拒絕
  t.eq(walk(w2, { fam: '商業家庭', self: '精打細算' }), 'ok', '走到確認頁');
  const s2 = JSON.stringify(w2.state);
  w2.ui.click('確認，開始這段人生');
  t.ok(JSON.stringify(w2.state) === s2, '結算被拒絕：整個狀態一個字都沒變');
  t.eq([w2.state.coin, w2.state.items.length, Object.keys(w2.state.skill).length, Object.keys(w2.state.flags).length], [30000, 299, 0, 0], '結算被拒絕：霓幣、收藏、技能、旗標都沒變（連拆開的霓幣也退回去）');
  t.eq([w2.W.store('start').get().done, !!w2.W.store('start').get().draft, w2.W.ledger().filter((e) => e.src === 'start').length], [0, true, 0], '設定沒有寫入、草稿還在、帳本沒有記');
  t.ok(/沒有成功/.test(w2.ui.text()) && /收藏已經滿了/.test(w2.ui.text()), '畫面上說明為什麼沒成功');
  w2.state.items = [];
  t.eq(w2.ui.click('確認，開始這段人生'), true, '清出空間之後可以再按一次');
  t.eq([w2.state.coin, w2.W.store('start').get().done], [80000, 1], '這次成功：商業家庭 80,000');
  t.eq(w2.applied.filter((a) => a.src === 'start').map((a) => a.fx.coin), [20000, 20000, 10000], '+50,000 拆成三次，同一筆結算');
  t.eq(w2.W.ledger().filter((e) => e.src === 'start').length, 1, '帳本只有一筆');
  // 連點：完成頁沒有確認鈕；直接再叫一次確認也沒用
  t.eq(w2.ui.click('確認，開始這段人生'), false, '完成之後沒有確認鈕可以再按');
  w2.ui.closeAll();
  const coin2 = w2.state.coin;
  w2.window.NeonStart.setup({}); w2.ui.closeAll();
  t.eq(w2.state.coin, coin2, '不能再領一次起始資金');
  // 草稿被改成已完成的樣子也不能再領：done 之後 setup 不再開流程
  w2.W.store('start').get().draft = R.newDraft({}); w2.W.store('start').save();
  w2.window.NeonStart.setup({});
  t.eq(w2.ui.top().getAttribute('data-ns'), 'gov', '已經完成的人生，就算草稿又出現也不會再跑流程');
  w2.ui.closeAll();

  // 把起始資金花掉再選窮家庭
  const w3 = born();
  w3.W.pay(26000, '先花掉', {}, 'test');
  t.eq(walk(w3, { fam: '學生家庭', self: '愛動手' }), 'ok', '走到確認頁');
  t.ok(/還不能確認/.test(w3.ui.text()) && /花掉/.test(w3.ui.text()), '花掉起始資金的人選資金少的家庭：確認頁擋下來');
  t.eq(w3.ui.click('確認，開始這段人生'), false, '沒有確認鈕可以按');
  t.eq([w3.state.coin, w3.W.store('start').get().done], [4000, 0], '什麼都沒變');
  w3.ui.click('上一步'); w3.ui.click('上一步'); w3.ui.click('上一步');
  t.eq(w3.ui.title(), '家庭背景', '可以回去換家庭');
  w3.ui.click('科技家庭'); w3.ui.click('下一步'); w3.ui.click('下一步'); w3.ui.click('下一步');
  t.eq(w3.ui.click('確認，開始這段人生'), true, '換成資金不用往下調的家庭就可以');
  t.eq(w3.state.coin, 4000, '科技家庭 30,000：差額 0，霓幣不變');

  // ============================================================
  t.section('舊存檔：不強迫、補做人生設定');
  const w4 = mk({ coin: 4321, day: 37 });
  w4.fire('load');
  const NS4 = w4.window.NeonStart;
  t.eq([NS4.status().born, NS4.status().pending, NS4.status().done], [false, false, false], '舊存檔（沒收到 life）：不算待設定');
  t.eq(w4.ui.count(), 0, '讀檔不會跳出任何面板');
  t.eq(w4.logs.length, 0, '讀檔不會多出紀錄');
  w4.W.ui.open('start.saves', {});
  t.ok(w4.ui.rows().some((r) => r.title === '補做人生設定'), '存檔與世界設定裡有「補做人生設定」');
  w4.ui.click('補做人生設定');
  t.eq(w4.ui.title(), '世界模式', '點了就開始流程');
  w4.ui.closeAll();
  t.eq(walk(w4, { mode: '輕鬆人生', fam: '商業家庭', path: '富裕家庭子女', self: '好鄰居' }), 'ok', '走到確認頁');
  t.ok(/霓幣不變（4,321 NC）/.test(w4.ui.text()) || /不變（4,321 NC）/.test(w4.ui.text()), '確認頁說明霓幣不變');
  w4.ui.click('確認，開始這段人生');
  t.eq(w4.state.coin, 4321, '舊存檔補做設定：霓幣不變（不會多拿 80,000）');
  t.eq(w4.W.ledger().filter((e) => e.src === 'start').length, 0, '沒有金額就不記帳');
  t.eq([NS4.status().done, NS4.mode().id, NS4.talent().id, w4.state.skill.biz > 0, w4.state.items[0].id], [true, 'easy', 'neighbor', true, 'start.idcard'], '模式、天賦、技能、身分證都有套用');
  t.ok(!w4.ui.buttons().some((b) => b.textContent === '搭列車進城') && w4.ui.buttons().some((b) => b.textContent === '完成'), '補做的不播入城演出');
  w4.ui.closeAll();
  w4.W.ui.open('start.saves', {});
  t.ok(!w4.ui.rows().some((r) => /人生設定/.test(r.title)), '做完之後入口就不見了（只有一次）');
  w4.ui.closeAll();

  // ============================================================
  t.section('上一段人生的遺產只套用一次');
  const w5 = mk();
  const ls5 = fakeLS({ [KEY_LEGACY]: JSON.stringify({ v: 1, coin: 12000, items: [{ id: 'legacy.watch', n: '舊懷錶', note: '上一段人生留下的。' }], from: '前世' }) });
  w5.window.localStorage = ls5;
  w5.newLife();
  t.eq(walk(w5, { fam: '獨立生活', self: '綠手指' }), 'ok', '走到確認頁');
  t.ok(/上一段人生（前世）/.test(w5.ui.text()) && /舊懷錶/.test(w5.ui.text()), '確認頁說明遺產');
  w5.ui.click('確認，開始這段人生');
  t.eq([w5.state.coin, w5.state.items.some((x) => x.id === 'legacy.watch')], [24000, true], '獨立生活 12,000 ＋遺產 12,000；懷錶進收藏');
  t.eq(JSON.parse(ls5.getItem(KEY_LEGACY)).used, 1, '遺產標成用過了');
  w5.ui.closeAll();
  w5.newLife();
  t.eq(w5.window.NeonStart.status().pending, true, '再開一段新人生');
  t.eq(walk(w5, { fam: '獨立生活', self: '綠手指' }), 'ok', '走到確認頁');
  t.ok(!/上一段人生（/.test(w5.ui.text()), '第二段人生沒有遺產可以領');
  w5.ui.click('確認，開始這段人生');
  t.eq(w5.state.coin, 12000, '只有家庭的 12,000');
  w5.ui.closeAll();

  // ============================================================
  t.section('修正值接上 W.mod；技能經驗真的有變');
  const w6 = born();
  finish(w6, { mode: '科技人生', path: '科技人才', fam: '科技家庭', self: '早起的鳥' });
  w6.ui.closeAll();
  t.eq([w6.W.mod('price', {}), w6.W.mod('xp', { skill: 'code' }), w6.W.mod('xp', { skill: 'cook' }), w6.W.mod('wage', { dist: 'academy' }), w6.W.mod('wage', { dist: 'core' }), w6.W.mod('crowd', {})], [1.05, 1.438, 1.15, 1.1, 1, 1], '08:00 的科技人生＋早起的鳥：W.mod 拿得到（程式 1.25 × 1.15，取到小數三位）');
  const code0 = w6.state.skill.code, cook0 = w6.state.skill.cook || 0;
  w6.W.apply({ skill: { code: 20, cook: 20 } }, '', 'test');
  t.eq([w6.state.skill.code - code0, w6.state.skill.cook - cook0], [29, 23], 'W.apply 的技能經驗乘上倍率（程式 20 × 1.438 ≈ 29、料理 20 × 1.15 = 23）');
  w6.setMin(700); await wait(1600);
  t.eq(w6.W.mod('xp', { skill: 'cook' }), 1, '過了 10:00 早起的鳥就沒有加成（快取 1.5 秒內會更新）');
  w6.setMin(480);
  w6.fire('tick');
  t.eq(w6.W.mod('xp', { skill: 'cook' }), 1.15, '收到本體事件會立刻重算');
  w6.state.scr = 'title';
  t.eq([w6.window.NeonStart.mode(), w6.window.NeonStart.talent(), w6.window.NeonStart.status(), w6.window.NeonStart.id()], [{ id: 'free', n: '自由人生' }, null, null, null], '回到標題畫面：mode() 回預設、talent()／status()／id() 是 null');
  await wait(1600);
  t.eq(w6.W.mod('price', {}), 1, '回到標題畫面（快取過期後）沒有修正');
  w6.state.scr = 'city';

  // ============================================================
  t.section('世界模式（start.modes）：切換、冷卻、不重發');
  const w7 = born({ coin: 30000 });
  finish(w7, { mode: '自由人生', path: '初入社會', fam: '科技家庭', self: '精打細算' });
  w7.ui.closeAll();
  const NS7 = w7.window.NeonStart, ev7 = []; w7.W.on('start.mode', (d) => ev7.push(d));
  const snap7 = () => JSON.stringify([w7.state.coin, w7.state.skill, w7.state.inv, w7.state.items.length, w7.state.rep, w7.state.attr]);
  const keep7 = snap7();
  w7.W.ui.open('start.modes', {});
  t.eq([w7.ui.title(), w7.ui.top().getAttribute('data-ns')], ['世界模式', 'modes'], 'start.modes 開得起來');
  t.ok(w7.ui.rows().find((r) => r.title === '自由人生').right.indexOf('目前') >= 0, '標出目前的模式');
  t.eq(w7.ui.rows().filter((r) => r.dis).map((r) => r.title), ['故事人生', '觀察者模式'], '故事人生（只能開局選）與觀察者模式（開發中）按不下去');
  t.ok(/物價×0.95/.test(w7.ui.text().replace(/\s/g, '')), '列出現在實際的倍率（精打細算讓物價 ×0.95）');
  w7.ui.click('輕鬆人生');
  t.eq(w7.ui.top().getAttribute('data-ns'), 'mode-ask', '先問一次');
  t.ok(/不會重新發放/.test(w7.ui.text()), '說明不會重新發放起始條件');
  w7.ui.click('先不要');
  t.eq([NS7.mode().id, w7.ui.top().getAttribute('data-ns')], ['free', 'modes'], '取消就不換');
  w7.ui.click('輕鬆人生'); w7.ui.click('確認更換');
  t.eq([NS7.mode(), w7.state.flags['start.mode'], w7.W.store('start').get().modeDay, ev7], [{ id: 'easy', n: '輕鬆人生' }, 'easy', 1, [{ id: 'easy', n: '輕鬆人生' }]], '換成輕鬆人生：store、旗標、事件');
  t.eq(snap7(), keep7, '換模式不會重發霓幣、技能、物品、聲望');
  t.eq(w7.W.mod('price', {}), 0.808, '倍率立刻生效（0.85 × 0.95，取到小數三位）');
  t.ok(w7.ui.top().getAttribute('data-ns') === 'modes' && /再過 7 天才能換/.test(w7.ui.text()), '畫面回到清單，寫明冷卻');
  t.eq(w7.ui.rows().filter((r) => !r.dis).map((r) => r.title), ['輕鬆人生'], '冷卻中其他模式都按不下去');
  w7.ui.closeAll();
  t.eq(NS7.switchMode('biz').ok, false, '冷卻中直接呼叫也換不了');
  t.eq([NS7.switchMode('observer').err.indexOf('開發中') >= 0, NS7.switchMode('nope').ok, NS7.switchMode('easy').ok], [true, false, false], '開發中的、不存在的、跟現在一樣的都不行');
  w7.nextDay(6);
  t.eq([w7.state.day, R.canSwitch(w7.W.store('start').get(), w7.state.day).left, NS7.switchMode('biz').ok], [7, 1, false], '第 7 天還差 1 天');
  w7.nextDay(1);
  t.eq(NS7.switchMode('story').ok, false, '故事人生不能中途換進去');
  t.eq([NS7.switchMode('sandbox', { price: 0.6, wage: 1.4, rent: 2, xp: 0.1 }).ok, w7.W.store('start').get().rules, w7.W.store('start').get().modeDay], [true, { price: 0.6, wage: 1.4, rent: 1.5, xp: 0.5 }, 8], '第 8 天可以換；沙盒規則會夾在 0.5–1.5');
  t.eq([w7.W.mod('price', {}), w7.W.mod('sell', {}), w7.W.mod('wage', {}), w7.W.mod('rent', {}), w7.W.mod('xp', { skill: 'cook' })], [0.57, 0.6, 1.4, 1.5, 0.5], '沙盒規則生效');
  t.eq(NS7.switchMode('sandbox', { price: 1 }).ok, false, '調整沙盒規則也算一次（冷卻中）');
  w7.nextDay(7);
  t.eq(NS7.switchMode('sandbox', { price: 0.6, wage: 1.4, rent: 1.5, xp: 0.5 }).ok, false, '規則沒變不算換');
  w7.W.ui.open('start.modes', {});
  w7.ui.click('調整沙盒規則');
  t.eq(w7.ui.title(), '調整沙盒規則', '目前是沙盒：可以調規則');
  w7.ui.top().querySelector('[data-k="rule-xp+"]').click();
  w7.ui.click('套用規則');
  t.eq(w7.W.store('start').get().rules.xp, 0.6, '套用之後規則更新');
  w7.ui.closeAll();
  t.eq(snap7(), keep7, '換了這麼多次，起始條件一次都沒重發');
  // 還沒做設定的舊存檔也能換模式
  const w7b = mk();
  t.eq([w7b.window.NeonStart.switchMode('immer').ok, w7b.W.mod('rent', {}), w7b.window.NeonStart.talent()], [true, 1.15, null], '舊存檔沒做設定也能換世界模式');
  w7b.state.scr = 'title';
  t.eq(w7b.window.NeonStart.switchMode('easy').ok, false, '標題畫面不能換');

  // ============================================================
  t.section('市民身分證（id.card）與市政府櫃台（start.gov）');
  t.eq([R.cardNo(0), R.cardNo(123456789), /^NC-\d{8}$/.test(R.cardNo(4294967295))], ['NC-00002817', 'NC-23469606', true], '市民編號：NC- 加八位數');
  const svg = R.cardSvg({ no: 'NC-12345678', name: '王<小>明', dist: 'sea', issued: '市民元年 4 月 7 日', level: 3, n: 2, av: { face: 9, skin: -1, hb: 20, hf: 11, acc: 3 } });
  t.ok(svg.indexOf('<svg') === 0 && /新霓市市民身分證/.test(svg) && /僅供新霓市遊戲世界使用 · 虛構遊戲證件示意/.test(svg) && /NC-12345678/.test(svg) && /海堤濱海區/.test(svg) && /LEVEL 03/.test(svg) && /第 2 次發證/.test(svg), '證件上有規格要求的欄位與標示');
  t.ok(svg.indexOf('王&lt;小&gt;明') > 0 && svg.indexOf('王<小>') < 0, '名字裡的特殊字元會跳脫');
  t.eq(R.cardSvg({ no: 'NC-1', name: 'a', dist: 'core', av: {} }), R.cardSvg({ no: 'NC-1', name: 'a', dist: 'core', av: {} }), '同樣的資料畫出來一樣');
  t.ok(R.avatarSvg({ hb: 999, skin: 'x' }).indexOf('<svg') === 0, '頭像資料不對也畫得出來');
  t.eq([R.level({}), R.level({ core: 59 }), R.level({ core: 30, sea: 30 }), R.level({ core: 100, sea: 100, port: 100, alley: 100, green: 100, academy: 100 })], [1, 1, 2, 9], '城市權限：六區聲望合計每 60 升一級，最高 9');
  const w8 = born();
  finish(w8, { fam: '科技家庭', self: '精打細算' }); w8.ui.closeAll();
  const NS8 = w8.window.NeonStart, ev8 = []; w8.W.on('start.id', (d) => ev8.push(d));
  const no8 = NS8.id().no;
  w8.W.ui.open('id.card', {});
  t.eq([w8.ui.title(), w8.ui.top().getAttribute('data-ns')], ['市民身分證', 'card'], 'id.card 開得起來');
  t.ok(w8.ui.text().indexOf(no8) >= 0 && /發證日期/.test(w8.ui.text()) && /市民元年 4 月 7 日/.test(w8.ui.text()) && /舊巷市集區/.test(w8.ui.text()), '看得到編號、發證日（遊戲日曆）、行政區');
  const rowRe = () => w8.ui.rows().find((r) => /補發／換發身分證/.test(r.title));
  t.ok(rowRe().dis && /市政府櫃台/.test(rowRe().sub), '不在櫃台：補發按不下去，寫明要去市政府');
  w8.ui.closeAll();
  t.eq(R.reissue(NS8.id(), w8.H.snap()).ok, false, '發證當天不能再辦');
  w8.nextDay(1);
  w8.W.ui.open('start.gov', { venue: { id: 'core.cityhall', name: '新霓市市政府' } });
  t.eq([w8.ui.title(), w8.ui.top().getAttribute('data-ns')], ['新霓市市政府', 'gov'], 'start.gov 開得起來');
  t.ok(/市民服務櫃台/.test(w8.ui.text()) && /世界設定/.test(w8.ui.text()) && /自由人生/.test(w8.ui.text()) && /精打細算/.test(w8.ui.text()) && /物價 ×0.95/.test(w8.ui.text()), '櫃台看得到世界設定、天賦與效果');
  const coin8 = w8.state.coin, min8 = w8.state.min;
  w8.state.av.hc = 5; w8.state.home = 'core';
  t.eq(w8.ui.click('補發／換發身分證'), true, '在櫃台可以辦換發');
  t.eq([w8.state.coin, w8.state.min, NS8.id().n, NS8.id().no, NS8.id().day, NS8.id().dist, NS8.id().av.hc], [coin8 - 60, min8 + 15, 2, no8, 2, 'core', 5], '工本費 60、15 分鐘；編號不變、發證日與住處、造型更新');
  t.eq(w8.W.ledger()[0].memo, '身分證換發工本費', '帳本記了工本費');
  t.eq(w8.state.items.filter((x) => x.id === 'start.idcard').length, 1, '收藏裡還是只有一張身分證');
  t.eq(ev8, [{ no: no8, n: 2 }], 'start.id 事件');
  t.eq(w8.ui.top().getAttribute('data-ns'), 'card', '辦完直接看新的證');
  t.ok(/第 2 次發證/.test(w8.ui.text()), '證上寫第 2 次發證');
  t.ok(rowRe().dis && /今天已經辦過了/.test(rowRe().sub), '同一天不能再辦第二次');
  w8.ui.closeAll();
  t.eq(NS8.reissue().ok, false, '直接呼叫也一樣：一天一次');
  w8.nextDay(1); w8.state.coin = 59;
  t.ok(/霓幣不夠/.test(NS8.reissue().err), '錢不夠不能辦');
  w8.state.coin = 500; w8.setMin(1430);
  t.ok(/太晚/.test(NS8.reissue().err), '太晚了不能辦（不會跨過 24:00）');
  t.eq([w8.state.coin, NS8.id().n], [500, 2], '辦不成就什麼都沒變');
  // 沒有身分證的舊存檔：櫃台可以申辦
  const w8b = mk({ day: 12 });
  w8b.W.ui.open('id.card', {});
  t.ok(/還沒有核發/.test(w8b.ui.text()) && w8b.ui.rows().find((r) => /在櫃台申辦身分證/.test(r.title)).dis, '舊存檔沒有身分證；不在櫃台不能申辦');
  w8b.ui.closeAll();
  w8b.W.ui.open('id.card', { venue: 'core.cityhall' });
  w8b.ui.click('在櫃台申辦身分證');
  t.eq([w8b.state.coin, w8b.window.NeonStart.id().n, /^NC-\d{8}$/.test(w8b.window.NeonStart.id().no), w8b.state.items.map((x) => x.id)], [29940, 1, true, ['start.idcard']], '在櫃台申辦：60 NC，拿到身分證');
  t.ok(w8b.window.NeonStart.id().no !== 'NC-00002817', '舊存檔申辦時才產生自己的編號');
  w8b.ui.closeAll();

  // ============================================================
  t.section('標題畫面：掛點不碰存檔');
  const w9 = mk({ scr: 'title' });
  const ext9 = JSON.stringify(w9.state.ext);
  ['id.card', 'start.modes', 'start.gov'].forEach((k) => { t.eq(w9.W.ui.open(k, {}), true, k + ' 在標題畫面開得起來'); t.ok(/進城後才能使用/.test(w9.ui.text()), k + ' 在標題畫面只顯示說明'); w9.ui.closeAll(); });
  w9.window.localStorage = fakeLS();
  t.eq(w9.W.ui.open('start.saves', {}), true, 'start.saves 在標題畫面開得起來');
  t.eq(w9.ui.title(), '存檔與設定', '標題畫面的標題');
  t.ok(/還沒有存檔/.test(w9.ui.text()) && w9.ui.top().querySelectorAll('[data-ns="slot"]').length === 3, '沒有存檔時：三個空欄位');
  t.ok(!w9.ui.rows().some((r) => r.title === '世界模式'), '標題畫面沒有世界模式那幾列');
  w9.ui.closeAll();
  t.eq([JSON.stringify(w9.state.ext), w9.warns], [ext9, []], '標題畫面沒有寫任何存檔資料');

  // ============================================================
  t.section('存檔格式：驗證、摘要、匯出、匯入');
  const wS = born({ name: '阿霓', coin: 30000 });
  finish(wS, { fam: '科技家庭', self: '精打細算' }); wS.ui.closeAll();
  wS.nextDay(4);
  const sv = saveOf(wS);
  const chk = R.checkSave(sv);
  t.ok(chk.ok, '本體格式的存檔通過檢查');
  t.eq(R.sum(sv), { name: '阿霓', day: 5, date: '市民元年 4月11日 星期五', hm: '07:30', coin: sv.coin, dist: 'alley', age: 24 }, '摘要：名字、天數、日期、時間、霓幣');
  t.eq(R.sumText(R.sum(sv)), '阿霓 · 第 5 天', '摘要文字');
  const evil = Object.assign({}, sv, { scr: 'city', evil: 1, __proto__x: 1, toast: 'x' });
  t.eq(Object.keys(R.checkSave(evil).save).filter((k) => ['scr', 'evil', '__proto__x', 'toast'].indexOf(k) >= 0), [], '不認得的欄位不會帶進去');
  const badSaves = [null, [], 'x', {}, Object.assign({}, sv, { v: 2 }), Object.assign({}, sv, { me: null }), Object.assign({}, sv, { me: { name: 5 } }), Object.assign({}, sv, { day: 0 }), Object.assign({}, sv, { day: 1.5 }), Object.assign({}, sv, { min: 2000 }), Object.assign({}, sv, { coin: -1 }), Object.assign({}, sv, { coin: 'many' }), Object.assign({}, sv, { dist: 'moon' }), Object.assign({}, sv, { loc: 9 }), Object.assign({}, sv, { attr: [] }), Object.assign({}, sv, { en: null }), Object.assign({}, sv, { ext: [] }), Object.assign({}, sv, { items: {} }), Object.assign({}, sv, { ta: null }), Object.assign({}, sv, { today: 3 })];
  t.eq(badSaves.map((x) => R.checkSave(x).ok), badSaves.map(() => false), badSaves.length + ' 種壞掉的存檔都被擋下來');
  t.ok(badSaves.every((x) => typeof R.checkSave(x).err === 'string' && R.checkSave(x).err.length > 0), '每一種都有說明');
  const pk = R.slotPack(sv, 1765500000000);
  t.ok(pk.ok && pk.text.length < 200000, '包成一格');
  const rd = R.slotRead(pk.text);
  t.eq([rd.ok, rd.at, rd.sum.name, rd.sum.day, JSON.stringify(rd.save) === JSON.stringify(chk.save)], [true, 1765500000000, '阿霓', 5, true], '讀回來一樣：存檔時間、天數、名字');
  t.eq([R.slotRead(''), R.slotRead(null)], [null, null], '空的欄位是 null');
  t.eq([R.slotRead('{bad').ok, R.slotRead('{"v":9}').ok, R.slotRead(JSON.stringify({ v: 1, at: 1, save: { v: 1 } })).ok], [false, false, false], '壞掉的欄位讀得出來是壞的');
  t.eq(R.slotPack({ v: 1 }, 1).ok, false, '不合格的存檔不能存進欄位');
  const ex = R.exportDoc(sv, 1765500000000);
  t.ok(ex.ok && /^neoncity-[A-Za-z0-9_-]+-day5\.json$/.test(ex.name), '匯出檔名只用英數字（中文檔名在某些瀏覽器會變成 download）：' + ex.name);
  t.eq(R.exportDoc(Object.assign({}, sv, { me: Object.assign({}, sv.me, { name: 'Neo_01' }) }), 1).name, 'neoncity-Neo_01-day5.json', '英文名字照原樣放進檔名');
  const exo = JSON.parse(ex.text);
  t.eq([exo.app, exo.kind, exo.v, exo.at, exo.sum.day, exo.save.coin], ['neon-city', 'save', 1, 1765500000000, 5, sv.coin], '匯出檔的內容');
  const im = R.importDoc(ex.text);
  t.eq([im.ok, im.sum.name, im.at, JSON.stringify(im.save) === JSON.stringify(chk.save)], [true, '阿霓', 1765500000000, true], '匯出再匯入：一模一樣');
  t.ok(R.importDoc(JSON.stringify(sv)).ok, '本體原本的存檔格式也能匯入');
  const badFiles = ['', '   ', 'not json', '[1,2]', '"str"', '{}', JSON.stringify({ app: 'other', kind: 'save', v: 1, save: sv }), JSON.stringify({ app: 'neon-city', kind: 'photo', save: sv }), JSON.stringify({ app: 'neon-city', kind: 'save', v: 1, save: { v: 1 } }), JSON.stringify({ app: 'neon-city', kind: 'save', v: 1, save: Object.assign({}, sv, { coin: -5 }) }), JSON.stringify({ save: null }), new Array(R.MAXFILE + 10).join('x')];
  t.eq(badFiles.map((x) => R.importDoc(x).ok), badFiles.map(() => false), badFiles.length + ' 種不對的檔案都匯不進來');
  t.eq([R.importDoc(123).ok, R.importDoc(null).ok, R.importDoc({}).ok], [false, false, false], '不是文字的也不行');
  t.ok(/太大/.test(R.importDoc(new Array(R.MAXFILE + 10).join('x')).err) && /JSON/.test(R.importDoc('not json').err), '錯誤說明看得懂');
  t.eq(R.exportDoc({}, 1).ok, false, '壞掉的存檔不能匯出');

  // ============================================================
  t.section('三個存檔欄位：存入、讀取、刪除、匯入（畫面）');
  const lsS = fakeLS({ [KEY_SAVE]: JSON.stringify(sv) });
  let reloads = 0;
  wS.window.localStorage = lsS; wS.window.location = { reload: () => { reloads++; } };
  const NSs = wS.window.NeonStart;
  t.eq([NSs.slot(1), NSs.slot(2), NSs.slot(3), NSs.slot(4)], [null, null, null, null], '一開始三格都是空的');
  wS.W.ui.open('start.saves', {});
  t.eq([wS.ui.title(), wS.ui.top().getAttribute('data-ns')], ['存檔與世界設定', 'saves'], 'start.saves 開得起來');
  t.ok(/阿霓/.test(wS.ui.text()) && /第 5 天/.test(wS.ui.text()), '顯示目前的進度');
  t.eq(wS.ui.top().querySelectorAll('[data-ns="slot"]').length, 3, '三個欄位');
  t.ok(['世界模式', '市民身分證', '市民資料與世界設定', '離線時的城市'].every((k) => wS.ui.rows().some((r) => r.title === k)), '城裡還有世界模式、身分證、市政府、離線設定');
  const slotEl = (n) => wS.ui.top().querySelector('[data-slot="' + n + '"]');
  wS.ui.click('把目前進度存到這裡', slotEl(2));
  t.ok(/存檔中/.test(wS.ui.text()), '存檔時按鈕鎖住（等自動存檔寫完）');
  t.eq(wS.ui.click('把目前進度存到這裡', slotEl(1)), false, '存檔中不能連點別格');
  await wait(900);
  t.ok(NSs.slot(2) && NSs.slot(2).ok, '欄位 2 存好了');
  t.eq([NSs.slot(2).sum.name, NSs.slot(2).sum.day, NSs.slot(1)], ['阿霓', 5, null], '摘要：名字、天數；其他欄位沒動');
  t.ok(Math.abs(NSs.slot(2).at - Date.now()) < 60000, '記下存檔時間');
  t.ok(/已經存到欄位 2/.test(wS.ui.text()) && /欄位 2：阿霓 · 第 5 天/.test(wS.ui.text()) && /存檔時間/.test(wS.ui.text()), '畫面更新');
  t.eq(lsS.getItem(KEY_SLOT + '2').length < 100000, true, '一格的大小合理（' + lsS.getItem(KEY_SLOT + '2').length + ' 字元）');
  // 進度往前走，再蓋掉（要先確認）
  wS.nextDay(2); lsS.setItem(KEY_SAVE, JSON.stringify(saveOf(wS)));
  wS.ui.closeAll(); wS.W.ui.open('start.saves', {});
  wS.ui.click('存入（蓋掉）', slotEl(2));
  t.eq(wS.ui.top().getAttribute('data-ns'), 'confirm', '蓋掉之前先問');
  wS.ui.click('取消');
  await wait(60);
  t.eq(NSs.slot(2).sum.day, 5, '取消就不蓋');
  wS.ui.click('存入（蓋掉）', slotEl(2)); wS.ui.click('蓋掉並存檔');
  await wait(900);
  t.eq(NSs.slot(2).sum.day, 7, '確認之後換成新的進度');
  // 匯入到欄位 3
  const imr = NSs.importText('garbage');
  t.eq([imr.ok, wS.ui.top().getAttribute('data-ns')], [false, 'import-bad'], '匯入壞檔案：說明原因，不動任何東西');
  t.eq(NSs.slot(3), null, '欄位沒變');
  wS.ui.close();
  NSs.importText(ex.text);
  t.eq([wS.ui.top().getAttribute('data-ns'), wS.ui.title()], ['import', '匯入存檔'], '匯入好的檔案：選要放哪一格');
  t.ok(/會蓋掉：阿霓 · 第 7 天/.test(wS.ui.text()), '有資料的欄位寫明會蓋掉');
  wS.ui.click('放進欄位 3');
  t.eq([NSs.slot(3).ok, NSs.slot(3).sum.day, NSs.slot(3).at], [true, 5, 1765500000000], '匯入的存檔放進欄位 3（保留原本的匯出時間）');
  t.eq(JSON.parse(lsS.getItem(KEY_SAVE)).day, 7, '匯入不會直接蓋掉目前的進度');
  // 讀取欄位 3
  wS.ui.closeAll(); wS.W.ui.open('start.saves', {});
  wS.ui.click('讀取', slotEl(3));
  t.eq(wS.ui.top().getAttribute('data-ns'), 'confirm', '讀取之前先問');
  t.ok(/目前的進度（阿霓 · 第 7 天）會換成這一格/.test(wS.ui.text()), '說明會換掉目前的進度');
  wS.ui.click('取消'); await wait(900);
  t.eq([reloads, JSON.parse(lsS.getItem(KEY_SAVE)).day], [0, 7], '取消就不讀');
  wS.ui.click('讀取', slotEl(3)); wS.ui.click('讀取並重新載入');
  t.eq(reloads, 0, '先等自動存檔寫完');
  await wait(900);
  t.eq([reloads, JSON.parse(lsS.getItem(KEY_SAVE)).day, JSON.parse(lsS.getItem(KEY_SAVE)).coin], [1, 5, sv.coin], '把欄位寫回自動存檔，然後重新載入頁面');
  t.ok(R.checkSave(JSON.parse(lsS.getItem(KEY_SAVE))).ok, '寫回去的是合格的本體存檔');
  // 刪除
  wS.ui.closeAll(); wS.W.ui.open('start.saves', {});
  wS.ui.click('刪除', slotEl(2));
  t.eq(wS.ui.top().getAttribute('data-ns'), 'confirm', '刪除之前先問');
  wS.ui.click('刪除');
  t.eq([NSs.slot(2), NSs.slot(3).ok, wS.ui.top().getAttribute('data-ns')], [null, true, 'saves'], '欄位 2 清空，其他不受影響');
  // 壞掉的欄位
  lsS.setItem(KEY_SLOT + '1', '{broken');
  wS.ui.closeAll(); wS.W.ui.open('start.saves', {});
  t.ok(/欄位 1：資料壞了/.test(wS.ui.text()), '壞掉的欄位標出來');
  t.ok(wS.ui.buttons(slotEl(1)).find((b) => b.textContent.indexOf('讀取') === 0).disabled, '壞掉的欄位不能讀取');
  t.eq(NSs.loadSlot(1).ok, false, '直接呼叫也讀不了');
  t.eq([NSs.loadSlot(2).ok, NSs.delSlot(9).ok], [false, false], '空的欄位讀不了；沒有的欄位刪不了');
  // 匯出（這個環境不能下載）：把內容列出來
  wS.ui.click('匯出', slotEl(3));
  t.eq(wS.ui.top().getAttribute('data-ns'), 'export-text', '不能下載的裝置：列出內容讓玩家自己存');
  t.ok(R.importDoc(wS.ui.top().querySelector('textarea').textContent).ok, '列出來的內容可以再匯入');
  wS.ui.closeAll();
  t.eq(lsS.keys().filter((k) => k.indexOf('warmth.neon.') !== 0), [], '只用 warmth.neon. 開頭的 key');
  t.eq(wS.warns.filter((x) => !/不能下載檔案/.test(x)), [], '存檔流程沒有其他警告');

  // ============================================================
  t.section('離線：只有說明，不給任何東西');
  t.eq([R.away(0), R.away(59000), R.away(60000 * 45), R.away(3600000 * 3 + 60000 * 5), R.away(3600000 * 5), R.away(86400000 * 2 + 3600000 * 7), R.away(-5)], ['0 分鐘', '0 分鐘', '45 分鐘', '3 小時 5 分', '5 小時', '2 天 7 小時', '0 分鐘'], '離開多久的寫法');
  const al = R.awayLines({ day: 3, min: 600 }, 7200000);
  t.eq([al.length, al.every((x) => R.AMBIENT.day.indexOf(x) >= 0), JSON.stringify(al) === JSON.stringify(R.awayLines({ day: 3, min: 600 }, 7200000)), new Set(al).size], [2, true, true, 2], '城市點滴：照時段挑兩句，同樣的情況每次一樣');
  t.ok(R.awayLines({ day: 3, min: 1300 }, 1).every((x) => R.AMBIENT.night.indexOf(x) >= 0), '晚上挑晚上的句子');
  const wA = born({ coin: 30000 });
  finish(wA, { fam: '科技家庭', self: '精打細算' }); wA.ui.closeAll();
  const lsA = fakeLS({ [KEY_SEEN]: String(Date.now() - 3 * 3600000 - 12 * 60000) });
  wA.window.localStorage = lsA;
  const keepA = JSON.stringify([wA.state.coin, wA.state.day, wA.state.min, wA.state.items, wA.state.inv, wA.state.skill, wA.state.en, wA.state.food, wA.state.fans, wA.state.ap]);
  const logsA = wA.logs.length;
  wA.fire('load');
  t.eq(wA.logs.length, logsA + 1, '離開 3 小時回來：紀錄裡多一句');
  t.ok(/你離開了 3 小時 1[12] 分/.test(wA.logs[wA.logs.length - 1].t) && /城市照常運轉/.test(wA.logs[wA.logs.length - 1].t), '寫明離開了多久、城市照常運轉');
  t.eq(JSON.stringify([wA.state.coin, wA.state.day, wA.state.min, wA.state.items, wA.state.inv, wA.state.skill, wA.state.en, wA.state.food, wA.state.fans, wA.state.ap]), keepA, '離線期間沒有任何收入、道具或數值變化');
  t.eq(wA.ui.count(), 0, '不會自動跳出面板');
  t.ok(Math.abs(Number(lsA.getItem(KEY_SEEN)) - Date.now()) < 5000, '回來之後更新「最後出現的時間」');
  wA.fire('load');
  t.eq(wA.logs.length, logsA + 1, '剛剛才來過：不再說一次');
  wA.window.NeonStart.away(3 * 3600000);
  t.eq([wA.ui.title(), wA.ui.top().getAttribute('data-ns')], ['歡迎回來', 'away'], '歡迎回來的摘要面板');
  t.ok(/你離開了 3 小時/.test(wA.ui.text()) && /城市照常運轉/.test(wA.ui.text()) && /沒有任何收入、道具或進度變化/.test(wA.ui.text()), '摘要：離開多久、城市照常運轉、沒有收入');
  wA.ui.click('離線時的城市');
  t.eq(wA.ui.top().getAttribute('data-ns'), 'offline', '離線模式說明');
  t.eq(wA.ui.rows().map((r) => [r.title, r.dis]), [['完全暫停', false], ['輕度模擬', true], ['持續世界', true], ['自訂模式', true]], '規格的四種離線模式：只有完全暫停能用，其他標示開發中');
  t.ok(wA.ui.rows().filter((r) => r.dis).every((r) => /開發中/.test(r.sub)), '不能選的都寫開發中');
  wA.ui.closeAll();
  t.eq(JSON.stringify([wA.state.coin, wA.state.day, wA.state.min, wA.state.items, wA.state.inv, wA.state.skill, wA.state.en, wA.state.food, wA.state.fans, wA.state.ap]), keepA, '看完摘要還是什麼都沒變');
  // 掛著不動（一直收到 tick）也沒有收入
  for (let i = 0; i < 300; i++) wA.fire('tick');
  t.eq(JSON.stringify([wA.state.coin, wA.state.day, wA.state.min, wA.state.items, wA.state.inv, wA.state.skill, wA.state.en, wA.state.food, wA.state.fans, wA.state.ap]), keepA, '時間經過（300 次 tick）不會多出任何東西');

  // ============================================================
  t.section('換日不重複處理；400 天後存檔大小');
  const wD = born();
  finish(wD, { mode: '自訂沙盒', path: '自訂人生', fam: '自訂背景', self: '早起的鳥' }); wD.ui.closeAll();
  const NSd = wD.window.NeonStart;
  const sD = JSON.stringify(wD.W.store('start').get()), cD = wD.state.coin;
  wD.fire('day'); wD.fire('day'); wD.fire('day');
  t.eq([JSON.stringify(wD.W.store('start').get()), wD.state.coin], [sD, cD], '同一天收到三次 day：store 與霓幣都不變');
  let maxSize = 0, switched = 0, issued = 0;
  const cycle = ['easy', 'immer', 'campus', 'idol', 'biz', 'tech', 'sandbox', 'free'];
  for (let d = 0; d < 400; d++) {
    wD.nextDay(1);
    wD.state.coin = Math.max(wD.state.coin, 5000);
    if (NSd.switchMode(cycle[switched % cycle.length], { price: 0.5 + (d % 10) / 10, wage: 1.5, rent: 0.5, xp: 1.5 }).ok) switched++;
    if (NSd.reissue().ok) issued++;
    if (d % 50 === 0) { NSd.setup({}); NSd.card({}); NSd.modes({}); NSd.saves({}); wD.ui.closeAll(); wD.fire('load'); }
    maxSize = Math.max(maxSize, wD.W.store('start').size());
  }
  t.eq([wD.state.day, switched, issued], [401, 58, 400], '400 天：每 7 天換一次模式（58 次）、每天換發一次身分證（400 次）');
  t.ok(maxSize < 40000, '400 天後 start 的存檔 ' + maxSize + ' 字元（上限 40,000）');
  t.ok(maxSize < 2000, 'start 的存檔不會越來越大（最大 ' + maxSize + ' 字元）');
  t.eq(Object.keys(wD.state.ext).filter((k) => k.indexOf('start') === 0), ['start'], '只用一個 store：start');
  t.eq(wD.state.items.filter((x) => x.id === 'start.idcard').length, 1, '換發 400 次，收藏裡還是一張');
  t.eq(Object.keys(wD.state.flags).filter((k) => k.indexOf('start.') === 0).sort(), ['start.done', 'start.fam', 'start.mode', 'start.path', 'start.tal'], '旗標固定五個');
  t.eq(wD.warns, [], '400 天沒有警告');

  // ============================================================
  t.section('入城演出的時間軸');
  t.eq([R.INTRO_SEC, R.SCENES[0][1], R.SCENES[R.SCENES.length - 1][2]], [20, 0, 20], '約 20 秒');
  t.ok(R.SCENES.every((s, i) => s[2] > s[1] && (i === 0 || s[1] === R.SCENES[i - 1][2])), '五幕首尾相接');
  t.eq([0, 3.99, 4, 7.99, 8, 15.19, 15.2, 17.99, 18, 20, 99, -3].map((x) => R.scene(x).k), ['out', 'out', 'win', 'win', 'dist', 'dist', 'sta', 'sta', 'end', 'end', 'end', 'out'], '每一幕的時間');
  t.eq([8, 9.21, 10.41, 11.61, 12.81, 14.01, 15.19].map((x) => R.TOUR[R.scene(x).i]), ['sea', 'academy', 'port', 'green', 'alley', 'core', 'core'], '六區掠影：每一區 1.2 秒');
  t.eq(R.TOUR.slice().sort(), hostDist.slice().sort(), '六區都有');
  t.eq([R.caption(R.scene(1)), R.caption(R.scene(5)), R.caption(R.scene(8.1)), R.caption(R.scene(16)), R.caption(R.scene(19))], ['列車穿過城市外圍的長橋', '車窗外，新霓市的天際線亮了起來', '海堤濱海區 · 摩天輪與海風', '列車進站：新霓市中央車站', '歡迎來到新霓市'], '字幕');
  t.ok(R.scene(10).p > 0 && R.scene(10).p < 1 && R.scene(9.8).pi > 0.4 && R.scene(9.8).pi < 0.6, '進度在 0–1 之間');

  // ============================================================
  t.section('文字');
  const texts = R.texts();
  t.ok(texts.length > 150, '文字表有 ' + texts.length + ' 句');
  t.eq(R.BAN, ['曖昧', '戀人', '約會', '告白', '親吻', '情侶', '心動', '牽手', '擁抱', '同床'], '禁用詞清單');
  t.eq(texts.filter((x) => R.BAN.some((b) => x.indexOf(b) >= 0)), [], '文字表沒有禁用的詞');
  const body = src.split('\n').filter((l) => l.indexOf('var BAN = ') < 0).join('\n');
  t.eq(R.BAN.filter((b) => body.indexOf(b) >= 0), [], '整個檔案（畫面文字、註解）都沒有禁用的詞');
  t.eq(t.simp(texts.join('')), [], '文字表沒有簡體字');
  t.ok(!/\bAI\b|人工智慧|模型生成|自動生成/.test(body), '沒有提到文字是怎麼產生的');
  t.ok(!/台幣|新台幣|美金|USD|TWD|儲值|課金|現金/.test(body), '沒有真實貨幣或儲值的字眼');
  t.ok(/NC/.test(w0.W.nc(5)) && !/\$|元/.test(w0.W.nc(5)), '金額一律寫成 NC');

  // ============================================================
  t.section('加固：鑽漏洞與壞資料（複查時補的）');
  {
    // 1) 太大的匯入檔：說「太大了」，不是「檔案是空的」（畫面上傳入的是一長串空白）
    t.eq(R.importDoc(new Array(R.MAXFILE + 3).join(' ')).err, R.TOO_BIG, '太大的檔案（內容是空白）也說太大了');
    // 2) 內容型別壞掉的存檔：擋下來，不讓城市讀到壞資料
    const wB = born({ name: '阿霓' }); finish(wB, { fam: '科技家庭', self: '精打細算' }); wB.ui.closeAll();
    const ok0 = saveOf(wB);
    t.ok(R.checkSave(ok0).ok, '正常的存檔照樣通過');
    const deep = [{ inv: { 'cvs.water': 'x' } }, { inv: { 'cvs.water': -3 } }, { skill: { cook: -5 } }, { skill: { cook: 'a' } }, { attr: { cha: 'x' } }, { rep: { core: null } }, { items: [5] }, { items: [{ n: '沒有代號' }] }, { hub: 3 }, { me: { name: new Array(60).join('長') } }, { coin: 1e15 }];
    t.eq(deep.map((o) => R.checkSave(Object.assign({}, ok0, o)).ok), deep.map(() => false), deep.length + ' 種內容型別壞掉的存檔都擋下來');
    t.eq(deep.map((o) => R.importDoc(JSON.stringify(Object.assign({}, ok0, o))).ok), deep.map(() => false), '匯入時一樣擋下來');
    // 3) 旗標寫著做過設定、自己的紀錄卻不見了：不能再跑一次流程多領起始資金
    const wR = mk({ coin: 30000, flags: { 'start.done': 1, 'start.mode': 'tech', 'start.path': 'techie', 'start.fam': 'techfam', 'start.tal': 'logic' }, ext: { start: { v: 1, born: 1, done: 0, seed: 7 } } });
    wR.fire('load');
    const NSR = wR.window.NeonStart;
    t.eq([NSR.status().done, NSR.status().pending, NSR.mode().id, NSR.talent() && NSR.talent().id], [true, false, 'tech', 'logic'], '照旗標補回設定紀錄：已完成、科技人生、邏輯腦');
    NSR.setup({});
    t.eq(wR.ui.top().getAttribute('data-ns'), 'gov', '再叫設定流程只會開市政府櫃台');
    wR.ui.closeAll();
    t.eq([wR.state.coin, wR.applied.length], [30000, 0], '沒有多拿任何東西');
    // 4) 遺產：先存一份還沒設定的進度，用掉遺產之後再讀回來，不能再領一次
    const ls7 = fakeLS({ [KEY_LEGACY]: JSON.stringify({ v: 1, coin: 9000, from: '前世' }) });
    const w7 = mk(); w7.window.localStorage = ls7; w7.newLife();
    const before7 = JSON.stringify(w7.state);
    t.eq(walk(w7, { fam: '獨立生活', self: '綠手指' }), 'ok', '走到確認頁');
    w7.ui.click('確認，開始這段人生'); w7.ui.closeAll();
    t.eq(w7.state.coin, 21000, '第一次：家庭 12,000＋遺產 9,000');
    Object.assign(w7.state, JSON.parse(before7)); w7.fire('load');
    t.eq([w7.window.NeonStart.status().pending, w7.state.coin], [true, 30000], '讀回設定前的進度');
    t.eq(walk(w7, { fam: '獨立生活', self: '綠手指' }), 'ok', '再走到確認頁');
    t.ok(!/上一段人生（/.test(w7.ui.text()), '遺產已經用過：確認頁不再出現');
    w7.ui.click('確認，開始這段人生'); w7.ui.closeAll();
    t.eq(w7.state.coin, 12000, '讀回舊進度也只拿到家庭的 12,000');
    // 5) 起始技能經驗照畫面上寫的給：別的系統有經驗倍率（例如今天的新聞）也一樣
    t.eq([R.xpPre(12, 1), R.xpPre(12, 1.08), R.xpPre(60, 1.25), R.xpPre(24, 0.8), R.xpPre(60, 0.8)], [12, 11, 48, 30, 60], '換算回去的經驗');
    // 倍率太粗（×1.25 只湊得出 11、13）或要超過單次上限 60 的，給最接近的
    t.eq([1.08, 1.25, 0.9, 1.5, 0.75].map((m) => [12, 24, 36, 48, 60].map((v) => { const got = Math.min(60, Math.round(R.xpPre(v, m) * m)); return v > Math.round(60 * m) ? got === Math.round(60 * m) : Math.abs(got - v) <= (m > 1 ? Math.floor(m / 2 + 0.5) : 0); })), [1.08, 1.25, 0.9, 1.5, 0.75].map(() => [true, true, true, true, true]), '各種倍率下結算結果都最接近畫面上的數字');
    const wX = born();
    wX.W.mods.push((k, c) => (k === 'xp' && c && c.skill === 'photo' ? 1.08 : null));
    t.eq(walk(wX, { path: '外地移居者', fam: '普通家庭', self: '精打細算' }), 'ok', '走到確認頁');
    const want = R.skillXp(wX.W.store('start').get().draft);
    t.ok(new RegExp('攝影 \\+' + want.photo + '[、 ]').test(wX.ui.text()), '確認頁寫的攝影經驗就是分配的 ' + want.photo);
    wX.ui.click('確認，開始這段人生');
    t.ok(wX.W.store('start').get().done > 0, '設定完成');
    t.eq(wX.state.skill, want, '每項技能拿到的經驗跟畫面上寫的一樣（攝影沒有因為別的系統的 ×1.08 多出來）');
    wX.ui.closeAll();
    // 6) 同一段人生多收到一次 life 事件：抽卡的種子不重骰、做完的設定不重來
    const wL = born();
    const seedL = wL.W.store('start').get().seed;
    wL.fire('life');
    t.eq(wL.W.store('start').get().seed, seedL, '多一次 life：種子不變（不能靠它重抽天賦）');
    finish(wL, { self: '精打細算' }); wL.ui.closeAll();
    const coinL = wL.state.coin;
    wL.fire('life');
    t.eq([wL.window.NeonStart.status().done, wL.window.NeonStart.status().pending, wL.state.coin], [true, false, coinL], '做完之後再收到 life：設定還是完成的，不會變回待設定');
    // 真的開新人生（本體會清空存檔的系統資料）：重新開始
    wL.newLife();
    t.eq([wL.window.NeonStart.status().pending, wL.W.store('start').get().seed !== seedL], [true, true], '真的開新人生：重新待設定、新的種子');
  }
};
