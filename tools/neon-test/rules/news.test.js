/* 新霓市・新聞、節慶、行事曆、天氣（os/neon/sys/news.js）的規則測試
 *   node tools/neon-test/rules.js news
 * 手機（NeonPhone）、小遊戲（NeonMini）、證券（NeonMoney）、店鋪（NeonBiz）在這裡用小替身；不給替身的路徑也各測一次。
 */
'use strict';

const FILE = 'os/neon/sys/news.js';
const BANNED = ['曖昧', '戀人', '約會', '告白', '親吻', '情侶', '心動', '牽手', '擁抱', '同床'];
const STORES = ['news', 'news.cal', 'news.fest'];

module.exports = async function (t) {
  const fake = t.fake;

  // 做一個載好 world＋lib＋news 的世界。o.phone === false：不放手機替身；o.mini：小遊戲替身；o.money：證券替身；o.biz：店鋪替身
  function mk(o) {
    o = Object.assign({}, o);
    if (o.day && !o.wx) o.wx = fake.wxOf(o.day);
    const w = fake.makeWorld(Object.assign({}, o, { files: null }));
    if (o._save) {
      // 接著別的世界的存檔：另外指定的天數、位置、霓幣蓋在存檔上面
      ['day', 'wx', 'coin', 'min'].forEach((k) => { if (o[k] != null) w.state[k] = o[k]; });
      if (o.dist) { const locs = w.H.dists().find((x) => x.k === o.dist).locs; w.state.dist = o.dist; w.state.loc = typeof o.loc === 'string' ? locs.findIndex((l) => l.n === o.loc) : (o.loc || 0); if (w.state.loc < 0) throw new Error('沒有這個地點：' + o.loc); }
    }
    w.notes = []; w.apps = [];
    if (o.phone !== false) w.window.NeonPhone = { app: (a) => { w.apps.push(a); return true; }, notify: (n) => { w.notes.push({ app: n.app, text: n.text }); return true; }, open: () => true };
    if (o.mini) w.window.NeonMini = o.mini(w);
    if (o.money) w.window.NeonMoney = o.money;
    if (o.biz) w.window.NeonBiz = o.biz;
    w.load('os/neon/world.js'); w.load('os/neon/lib.js'); w.load(FILE);
    w.N = w.window.NeonNews;
    w.heard = {};
    ['fest.start', 'fest.join', 'fest.done', 'news.day', 'news.read', 'cal.add', 'cal.del', 'cal.remind', 'buy'].forEach((k) => { w.heard[k] = []; w.W.on(k, (d) => w.heard[k].push(JSON.parse(JSON.stringify(d || {})))); });
    w.opts2 = o;
    if (o.fire !== false) w.fire(o.fire || 'load');
    return w;
  }
  // 重新整理：同一份存檔放進全新的世界（替身照原樣再放一次）
  function reload(w, over) { const keep = {}; ['phone', 'mini', 'money', 'biz'].forEach((k) => { if (w.opts2[k] != null) keep[k] = w.opts2[k]; }); return mk(Object.assign(keep, over || {}, { _save: w.saveData(), scr: 'city', fire: 'load' })); }
  const J = (v) => JSON.parse(JSON.stringify(v));
  const coin = (w) => w.W.snap().coin;
  const sizes = (w) => STORES.map((id) => w.W.store(id).size());
  const row = (w, text) => w.ui.rows().find((r) => r.title.indexOf(text) >= 0);
  const kEl = (w, k) => { const top = w.ui.top(); return top ? top.querySelector('[data-k="' + k + '"]') : null; };
  const sheetName = (w) => { const top = w.ui.top(); return top ? top.getAttribute('data-nnw') : ''; };

  // ───────────────────────── 檔案 ─────────────────────────
  t.section('檔案規則');
  t.lint(FILE);
  const src = t.read(FILE);
  t.ok(!/=>/.test(src.replace(/'[^'\n]*'/g, "''")), '沒有箭頭函式');
  t.ok(!/^\s*(let|const|class)\s/m.test(src), '沒有 let／const／class');
  t.ok(!/\basync\s+function|\bawait\s/.test(src), '沒有 async／await');
  t.ok(!/`/.test(src), '沒有樣板字串');
  t.eq(BANNED.filter((x) => src.indexOf(x) >= 0), [], '原始碼沒有禁用詞');
  t.ok(!/claude|anthropic|gpt|openai|playwright/i.test(src), '原始碼沒有模型或工具的名字');
  t.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(src), '沒有外部網址（SVG 的命名空間除外）');
  t.ok(!/localStorage|sessionStorage|fetch\(|XMLHttpRequest/.test(src), '不碰 localStorage、不連網路');

  t.section('載入與登記');
  {
    const w = mk({ fire: false, scr: 'title' });
    t.ok(w.N && w.N.v === 1, 'NeonNews 有載入（標題畫面也載得起來）');
    t.eq(w.W.problems, [], 'world 沒有記到問題');
    t.eq(w.warns, [], '載入時沒有警告');
    ['news.open', 'cal.open', 'fest.info', 'fest.stall', 'wx.open'].forEach((h) => t.ok(w.W.ui.has(h), '掛點有登記：' + h));
    t.eq(w.W.sysList().indexOf('news') >= 0, true, 'W.sys 登記了 news');
    t.eq(w.apps.map((a) => a.id).sort(), ['calendar', 'news'], '手機 App 登記了 news 和 calendar');
    t.eq(w.apps.map((a) => a.n).sort(), ['NEON NEWS', '行事曆'].sort(), '手機 App 的名稱');
    t.ok(w.apps.every((a) => typeof a.open === 'function' && typeof a.badge === 'function'), '手機 App 有 open 和 badge');
    t.eq(Object.keys(w.state.ext), [], '載入時（標題畫面）沒有寫任何存檔');
    // 標題畫面打開掛點：只有說明，什麼都不改
    for (const h of ['news.open', 'cal.open', 'fest.info', 'fest.stall', 'wx.open']) {
      t.ok(w.W.ui.open(h, {}), '標題畫面打開 ' + h + ' 不會出錯');
      t.ok(/進城之後才能使用/.test(w.ui.text()), h + ' 在標題畫面只顯示說明');
      w.ui.closeAll();
    }
    t.eq(w.apps.map((a) => a.badge()), [0, 0], '標題畫面的 badge 是 0');
    t.eq(w.N.today(), [], '標題畫面 today() 是空的');
    t.eq(w.N.cal.add({ n: '測試' }), '', '標題畫面不能加行程');
    t.eq(Object.keys(w.state.ext), [], '標題畫面操作之後還是沒有寫存檔');
    t.eq(w.applied.length, 0, '標題畫面沒有任何結算');
    // 載兩次不會重複登記
    w.window.NeonNews.mark = 1;
    w.ctx && require('vm').runInContext(src, w.ctx, { filename: FILE });
    t.eq(w.window.NeonNews.mark, 1, '同一頁載第二次不會蓋掉原本的 NeonNews');
    t.eq(w.W.problems, [], '載第二次也不會重複登記掛點');
  }
  {
    // 沒有手機：通知改用 toast，不會出錯
    const w = mk({ phone: false });
    t.eq(w.warns, [], '沒有 NeonPhone 也沒有警告');
    t.ok(w.toasts.length >= 1, '沒有 NeonPhone 時通知改用 toast');
  }
  {
    // 手機有保留清單：照清單挑代號
    const w = fake.makeWorld({ files: null });
    const apps = [];
    w.window.NeonPhone = { RESERVED: ['msg', 'neonnews', 'cal', 'weather'], app: (a) => apps.push(a.id), notify: () => {} };
    w.load('os/neon/world.js'); w.load('os/neon/lib.js'); w.load(FILE);
    t.eq(apps, ['neonnews', 'cal'], '手機有保留清單時，用清單裡的代號；天氣是手機內建的 App，不去蓋掉它');
  }
  {
    // 審查：保留清單明寫天氣 App 交給 news 時才登記
    const w = fake.makeWorld({ files: null });
    const apps = [];
    w.window.NeonPhone = { APPS: [{ id: 'news', sys: 'news' }, { id: 'calendar', sys: 'news' }, { id: 'weather', sys: 'news' }], app: (a) => apps.push(a.id), notify: () => {} };
    w.load('os/neon/world.js'); w.load('os/neon/lib.js'); w.load(FILE);
    t.eq(apps, ['news', 'calendar', 'weather'], '清單寫明天氣歸 news：才登記天氣');
    const w2 = fake.makeWorld({ files: null });
    const apps2 = [];
    w2.window.NeonPhone = { APPS: { news: 'news', calendar: 'news', weather: 'phone' }, app: (a) => apps2.push(a.id), notify: () => {} };
    w2.load('os/neon/world.js'); w2.load('os/neon/lib.js'); w2.load(FILE);
    t.eq(apps2, ['news', 'calendar'], '清單寫天氣歸手機：不登記');
  }

  const w0 = mk({});
  const W = w0.W, N = w0.N, R = N.R;
  const day = (y, m, d) => W.cal.of(y, m, d);

  // ───────────────────────── 日曆與節慶 ─────────────────────────
  t.section('十二個節慶');
  t.eq(R.FEST.length, 12, '十二個節慶');
  t.eq(R.FEST.map((f) => f.id), ['newyear', 'choco', 'sakura', 'flower', 'anniv', 'summer', 'fireworks', 'fashion', 'tech', 'halloween', 'xmas', 'nye'], '節慶代號與順序');
  t.eq(R.FEST.map((f) => f.n), ['新年祭典', '巧克力節', '櫻花祭', '春日花展', '新霓市週年慶', '夏日音樂節', '海濱煙火祭', '城市時裝週', '科技博覽會', '萬聖節', '聖誕節', '跨年活動'], '節慶名稱照規格');
  t.eq(R.FEST.map((f) => f.from.join('/') + '-' + f.to.join('/')), ['1/1-1/10', '2/7-2/14', '3/20-4/10', '4/15-5/10', '6/18-6/24', '7/10-7/31', '8/1-8/20', '9/1-9/15', '9/20-10/5', '10/20-10/31', '12/1-12/26', '12/31-12/31'], '節慶日期照規格');
  {
    const story = t.read('os/neon/story.js');
    t.eq(R.FEST.filter((f) => story.indexOf("'" + f.id + "'") < 0 && story.indexOf(f.id + ':') < 0).map((f) => f.id), [], '節慶代號跟 story.js 的節慶表對得上');
  }
  R.FEST.forEach((f) => {
    const r = R.festRange(f, 2), a = W.cal(r[0]), b = W.cal(r[1]);
    t.eq([a.m, a.d, b.m, b.d], [f.from[0], f.from[1], f.to[0], f.to[1]], f.n + '：第 2 年的起訖日');
    t.eq(R.festLen(f), r[1] - r[0] + 1, f.n + '：天數');
    t.ok(R.festOn(r[0]).indexOf(f.id) >= 0 && R.festOn(r[1]).indexOf(f.id) >= 0, f.n + '：第一天和最後一天都算進行中');
    t.ok(R.festOn(r[0] - 1).indexOf(f.id) < 0 && R.festOn(r[1] + 1).indexOf(f.id) < 0, f.n + '：前一天和後一天不算');
    const st = R.festState(f.id, r[0] + Math.min(2, R.festLen(f) - 1));
    t.ok(st.on && st.start === r[0] && st.end === r[1] && st.key === f.id + '.2', f.n + '：進行中的狀態與進度鍵');
    t.eq([st.nth, st.left, st.in], [Math.min(3, R.festLen(f)), R.festLen(f) - Math.min(2, R.festLen(f) - 1), 0], f.n + '：第幾天、還剩幾天');
    const before = R.festState(f.id, r[0] - 3);
    t.ok(!before.on && before.in === 3 && before.start === r[0], f.n + '：開始前三天的倒數');
    const after = R.festState(f.id, r[1] + 1);
    t.ok(!after.on && after.start === R.festRange(f, 3)[0] && after.key === f.id + '.3', f.n + '：結束後指向明年');
    t.ok(f.stalls.length >= 4 && f.stalls[0].kind === 'shop', f.n + '：至少四個攤位，第一個是商品攤');
    t.ok(f.stalls.filter((s) => s.kind !== 'mini').length >= 3, f.n + '：不靠小遊戲也至少有三個攤位可以參加');
    t.ok(f.stalls.filter((s) => s.kind === 'mini').length >= 1, f.n + '：至少接一個限定小遊戲');
    f.stalls.filter((s) => s.kind === 'mini').forEach((s) => t.ok(W.MINIS[s.mini] && W.MINIS[s.mini].indexOf(s.mode) >= 0, f.n + '・' + s.n + '：小遊戲 ' + s.mini + '.' + s.mode + ' 在 world.js 的清單裡'));
    t.ok(f.eff.length >= 1 && f.eff.every((e) => ['price', 'crowd', 'xp', 'fans'].indexOf(e[0]) >= 0 && e[1] >= 0.9 && e[1] <= 1.5 && e[3]), f.n + '：影響的種類與幅度在範圍內，而且有文字');
    t.ok(f.dists.every((d) => R.DN[d]), f.n + '：會場的區存在');
    const goods = R.goods(f);
    t.ok(goods.length >= 4 && goods.every((g) => g.p >= 10 && g.p <= 400 && g.n && g.desc), f.n + '：限定商品有名稱、說明，價錢在 10–400');
    t.eq(goods.filter((g) => !/^nfest\.[a-z]+\.[a-z]+$/.test(g.id)).length, 0, f.n + '：商品代號格式');
    goods.filter((g) => g.type === 'b').forEach((g) => {
      const worth = Object.keys(g.x).reduce((n, id) => n + (N.T.goods[id] ? N.T.goods[id].p * g.x[id] : NaN), 0);
      t.ok(worth >= g.p && worth <= g.p * 1.5, f.n + '・' + g.n + '：福袋內容固定，價值 ' + worth + ' 不低於售價 ' + g.p);
      t.ok(Object.keys(g.x).every((id) => g.desc.indexOf(N.T.goods[id].n + ' ' + g.x[id]) >= 0), f.n + '・' + g.n + '：說明裡寫出全部內容');
    });
  });
  t.eq(R.festOn(1), ['sakura'], '第 1 天（4月7日）在櫻花祭期間');
  t.eq([R.festState('sakura', 1).nth, R.festState('sakura', 1).left, R.festState('sakura', 1).key], [19, 4, 'sakura.1'], '第 1 天是櫻花祭第 19 天，進度鍵是元年');
  t.eq(J(R.festNext(1)), { id: 'flower', day: day(1, 4, 15), in: 8 }, '第 1 天的下一個節慶是春日花展');
  t.eq(R.festOn(day(1, 12, 31)), ['nye'], '12月31日是跨年活動');
  t.eq(R.festOn(day(2, 1, 1)), ['newyear'], '隔天 1月1日接新年祭典');
  t.eq(R.festState('newyear', day(1, 12, 31)).in, 1, '跨年當天，新年祭典還有 1 天');
  t.eq(R.festState('newyear', 1).key, 'newyear.2', '元年沒有新年祭典（日曆從 4月7日 開始），第一次是第 2 年');
  t.eq(R.festOn(day(1, 4, 12)), [], '4月12日沒有節慶');
  t.eq(R.festOn(day(1, 9, 20)), ['tech'], '9月20日是科技博覽會');
  {
    let overlap = 0, any = 0;
    for (let d = 1; d <= 365; d++) { const n = R.festOn(d).length; if (n > 1) overlap++; if (n) any++; }
    t.eq(overlap, 0, '節慶彼此不重疊');
    t.ok(any > 150 && any < 250, '一年裡大約一半的日子有節慶（' + any + ' 天）');
  }
  t.eq([R.stampNeed(R.fest('nye')), R.stampNeed(R.fest('xmas')), R.stampNeed(R.fest('springfair'))], [3, 5, 4], '集章數：一天的節慶 3、一般 5、季節 4');
  t.eq([R.seasonKey(day(1, 12, 5)), R.seasonKey(day(2, 1, 15)), R.seasonKey(day(2, 3, 1))], ['winterfair.1', 'winterfair.1', 'springfair.2'], '冬季跨年算同一季');
  t.eq(R.SEASONS.map((s) => [s.id, s.sk]), [['springfair', 'spring'], ['summerfair', 'summer'], ['autumnfair', 'autumn'], ['winterfair', 'winter']], '四季的市集（代號跟節慶分開）');
  t.eq(R.SEASONS.filter((s) => R.FEST.some((f) => f.id === s.id)).length, 0, '季節市集的代號不會跟節慶撞名');
  t.ok(R.fest('summer').n === '夏日音樂節' && R.fest('summerfair').n === '夏季', 'summer 是夏日音樂節，summerfair 是夏季市集');
  t.eq([N.fest(), N.fest(day(1, 12, 3)), N.fest({ day: day(1, 10, 31) })], [['sakura'], ['xmas'], ['halloween']], 'NeonNews.fest() 可以給天數或 snapshot');
  t.eq(J(N.festNext()), { id: 'flower', n: '春日花展', day: day(1, 4, 15), in: 8 }, 'NeonNews.festNext()');
  t.eq([N.festInfo('xmas', day(1, 12, 3)).on, N.festInfo('xmas', 1).in, N.festInfo('zzz')], [true, day(1, 12, 1) - 1, null], 'NeonNews.festInfo()');
  t.eq([N.season().id, N.season().fair], ['spring', 'springfair'], 'NeonNews.season()');

  // ───────────────────────── 天氣 ─────────────────────────
  t.section('天氣');
  {
    let diff = 0; const seen = {};
    for (let d = 1; d <= 900; d++) { const k = R.wxOf(d); seen[k] = (seen[k] || 0) + 1; if (k !== fake.wxOf(d)) diff++; }
    t.eq(diff, 0, '第 1–900 天的天氣跟本體的算法完全一樣');
    t.eq(Object.keys(seen).sort(), ['clear', 'fog', 'neon', 'rain', 'storm'], '五種天氣都會出現');
    t.eq(R.wxOf(1), 'clear', '第 1 天固定是晴');
    let bad = 0;
    for (let d = 1; d <= 730; d++) { const i = R.wxInfo(d); if (!(i.lo < i.hi && i.lo > -10 && i.hi < 42 && i.rain >= 0 && i.rain <= 100 && i.n && i.tip && i.crowd >= 0.8 && i.crowd <= 1.08)) bad++; if (JSON.stringify(i) !== JSON.stringify(R.wxInfo(d))) bad++; }
    t.eq(bad, 0, '兩年的天氣資料都合理，而且同一天每次都一樣');
    t.ok(R.wxInfo(day(1, 7, 20)).hi > R.wxInfo(day(2, 1, 20)).hi + 8, '夏天比冬天熱');
    t.eq(R.wxInfo(5, 'storm').k, 'storm', 'wxInfo 可以指定今天實際的天氣');
    const w = mk({ day: 20 });
    const fc = w.N.forecast(5);
    t.eq(fc.length, 6, '預報＝今天＋未來五天');
    t.eq(fc.map((x) => x.day), [20, 21, 22, 23, 24, 25], '預報的日期');
    t.eq(fc[0].k, w.W.snap().wx, '今天用本體實際的天氣');
    const want = fc.map((x) => x.k);
    const got = [w.W.snap().wx];
    for (let i = 0; i < 5; i++) { w.nextDay(); got.push(w.W.snap().wx); }
    t.eq(got, want, '預報跟之後五天實際的天氣一致（同一個種子算法）');
    t.eq(w.N.wx().day, 25, 'NeonNews.wx() 預設是今天');
  }

  // ───────────────────────── 世界事件 ─────────────────────────
  t.section('世界事件');
  {
    const DAYS = 1200, count = [0, 0, 0, 0], types = {}; let badShape = 0, badRange = 0, badPhase = 0, clash = 0, badDur = 0, ids = {}, dup = 0;
    for (let d = 1; d <= DAYS; d++) {
      const ev = R.eventsStart(d);
      count[ev.length] = (count[ev.length] || 0) + 1;
      if (JSON.stringify(ev) !== JSON.stringify(R.eventsStart(d))) badShape++;
      ev.forEach((e) => {
        types[e.t] = (types[e.t] || 0) + 1;
        if (ids[e.id]) dup++; ids[e.id] = 1;
        if (!(e.title && e.body && e.eff && e.kind && e.key && e.day === d && /^e\d+\.\d$/.test(e.id))) badShape++;
        if (/undefined|NaN|\{|\}/.test(e.title + e.body + e.eff + R.untilText(e))) badShape++;
        const lim = { sale: [0.85, 0.92], catsale: [0.85, 0.9], rise: [1.05, 1.1], crowd: [1.25, 1.5], quiet: [0.8, 0.8], wage: [1.1, 1.2], xp: [1.1, 1.1], fans: [1.1, 1.1], sell: [1.05, 1.1], sector: [0.96, 1.04] }[e.t];
        if (!lim || e.mult < lim[0] - 1e-9 || e.mult > lim[1] + 1e-9) badRange++;
        if ((e.t === 'sale' || e.t === 'catsale') && !(d % 5 >= 1 && d % 5 <= 3)) badPhase++;
        if ((e.t === 'sale' || e.t === 'catsale') && Math.floor((e.until) / 5) !== Math.floor(d / 5)) badPhase++;   // 折扣不會延續到下一個「擴大收購」日
        if (e.t === 'sell' && (d % 5 !== 0 || e.dur !== 1)) badPhase++;
        if (e.t === 'sector' ? e.dur !== 0 || e.until !== 0 : !(e.dur >= 1 && e.dur <= 3 && e.until === d + e.dur - 1)) badDur++;
      });
      // 「擴大收購」跟任何降價不會同一天生效
      if (R.modOf(d, 'sell', {}) > 1 && R.anyDiscount(d)) clash++;
    }
    t.eq(count[0] || 0, 0, '每天至少 1 則世界事件');
    t.ok(count[1] > 0 && count[2] > 0 && count[3] > 0 && count.length === 4, '每天 1–3 則（1 則 ' + count[1] + ' 天、2 則 ' + count[2] + ' 天、3 則 ' + count[3] + ' 天）');
    t.eq(Object.keys(types).sort(), ['catsale', 'crowd', 'fans', 'quiet', 'rise', 'sale', 'sector', 'sell', 'wage', 'xp'], '十種事件都會出現');
    t.eq([badShape, dup], [0, 0], '事件資料完整、同一天每次都一樣、代號不重複');
    t.eq(badRange, 0, '每種事件的幅度都在規定的範圍內');
    t.eq(badPhase, 0, '特賣只在 day%5 是 1–3 的日子、不跨到收購日；擴大收購只在 day%5 是 0 的日子');
    t.eq(badDur, 0, '期限：類股不會自動回復，其餘 1–3 天');
    t.eq(clash, 0, '「擴大收購」跟降價（特賣、節慶優惠）不會同一天生效，不能買低賣高');
    // 修正值的上下限
    let out = 0, lowest = 9, highest = 0;
    for (let d = 1; d <= DAYS; d++) ['core', 'alley', 'academy', 'port', 'green', 'sea'].forEach((dk) => {
      ['price', 'crowd', 'wage'].forEach((k) => { const m = R.modOf(d, k, { dist: dk, cat: '零食', near: ['舊巷夜市', 'Sky Garden'] }); if (m < 0.7 || m > 1.6) out++; if (k === 'price') lowest = Math.min(lowest, m); highest = Math.max(highest, m); });
    });
    t.eq(out, 0, '自己的修正值永遠在 0.7–1.6 之間');
    t.ok(lowest >= 0.7 && lowest < 0.9, '最便宜的時候大約 ' + lowest + '（不低於 0.7）');
    // 事件只影響它寫的對象
    const find = (type, pred) => { for (let d = 1; d <= DAYS; d++) { const e = R.eventsStart(d).find((x) => x.t === type && (!pred || pred(x, d))); if (e) return e; } return null; };
    const noFest = (x, d) => { for (let i = 0; i < 4; i++) if (R.festOn(d + i).length) return false; return R.eventsOn(d).filter((y) => y.key === x.key).length === 1; };
    const sale = find('sale', noFest);
    t.ok(!!sale, '找得到一則沒有其他因素干擾的分區特賣');
    t.eq(R.modOf(sale.day, 'price', { dist: sale.dist }), sale.mult, '分區特賣：那一區的價格照新聞寫的倍率');
    t.eq(R.modOf(sale.day, 'price', { dist: sale.dist === 'core' ? 'sea' : 'core' }), 1, '分區特賣：別的區不受影響');
    t.eq(R.modOf(sale.until + 1, 'price', { dist: sale.dist }), R.eventsOn(sale.until + 1).filter((e) => e.key === 'price' && e.dist === sale.dist).reduce((m, e) => m * e.mult, 1), '分區特賣：過了期限就結束');
    t.ok(sale.eff.indexOf(R.DN[sale.dist]) >= 0 && /−\d+%/.test(sale.eff), '分區特賣：影響的文字寫出哪一區、幾 %（' + sale.eff + '）');
    const cs = find('catsale', noFest);
    t.eq([R.modOf(cs.day, 'price', { dist: 'core', cat: cs.cat }), R.modOf(cs.day, 'price', { dist: 'core', cat: '家具' })], [cs.mult, 1], '分類特價：只影響那一類商品');
    const cr = find('crowd', (x, d) => noFest(x, d) && fake.wxOf(d) === 'clear');
    t.eq([R.modOf(cr.day, 'crowd', { dist: cr.dist, near: [cr.near] }, 'clear'), R.modOf(cr.day, 'crowd', { dist: cr.dist, near: ['別的地方'] }, 'clear')], [cr.mult, 1], '人潮事件：只影響那個地點附近的場所');
    t.eq(R.modOf(cr.day, 'crowd', { dist: cr.dist, near: [cr.near] }, 'storm'), Math.round(cr.mult * 0.8 * 10000) / 10000, '人潮事件會跟天氣相乘（雷雨 ×0.8）');
    const wg = find('wage', noFest);
    t.eq([R.modOf(wg.day, 'wage', { dist: wg.dist }), R.modOf(wg.day, 'wage', { dist: wg.dist === 'core' ? 'sea' : 'core' })], [wg.mult, 1], '薪資事件：只影響那一區');
    const xp = find('xp', noFest);
    t.eq([R.modOf(xp.day, 'xp', { skill: xp.skill }), R.modOf(xp.day, 'xp', { skill: xp.skill === 'cook' ? 'code' : 'cook' })], [1.1, 1], '學習週：只影響那一種技能');
    const fa = find('fans', noFest);
    t.eq(R.modOf(fa.day, 'fans', {}), 1.1, '粉絲事件');
    const se = find('sell');
    t.eq([R.modOf(se.day, 'sell', {}), R.modOf(se.day + 1, 'sell', {})], [se.mult, 1], '擴大收購：只有那一天');
    t.eq(R.modOf(1, 'nothing', {}), 1, '不認得的修正值是 1');
    // 天氣對人潮
    t.eq(['clear', 'rain', 'fog', 'storm', 'neon'].map((k) => R.modOf(day(1, 4, 12), 'crowd', { dist: 'zzz' }, k)), [1, 0.9, 0.95, 0.8, 1.08].map((v) => Math.round(v * R.eventsOn(day(1, 4, 12)).filter((e) => e.key === 'crowd' && !e.near && e.dist === 'zzz').reduce((m, e) => m * e.mult, 1) * 10000) / 10000), '天氣對人潮：晴 1、雨 0.9、霧 0.95、雷雨 0.8、霓虹夜 1.08');
    // 節慶的影響
    t.eq(R.modOf(day(1, 6, 20), 'price', { dist: 'zzz' }), 0.9, '週年慶：全城價格 −10%');
    t.eq(R.modOf(day(1, 6, 20), 'sell', {}), 1, '週年慶期間收購價不會加成');
    t.eq(R.festDiscount(day(1, 6, 20)), true, '週年慶算降價日');
    t.eq([R.modOf(day(1, 7, 15), 'fans', {}) >= 1.1, R.modOf(day(1, 7, 15), 'xp', { skill: 'music' }) >= 1.1], [true, true], '夏日音樂節：粉絲與音樂經驗 +10%');
  }

  t.section('類股（不能靠新聞穩賺）');
  {
    t.eq(R.SECTORS.map((s) => s[0]).sort(), ['ent', 'finance', 'food', 'media', 'retail', 'tech', 'transit', 'travel'], '類股代號跟證券系統同一套');
    const money = t.read('os/neon/sys/money.js');
    R.SECTORS.forEach((s) => t.ok(money.indexOf("['" + s[0] + "', '" + s[1] + "']") >= 0, '類股 ' + s[0] + '「' + s[1] + '」跟 money.js 的名稱一致'));
    t.eq([R.sectorKey('tech'), R.sectorKey('科技'), R.sectorKey('BANK'), R.sectorKey('文創設計'), R.sectorKey('???'), R.sectorKey(null)], ['tech', 'tech', 'finance', 'media', '', ''], 'sectorKey 認得代號、名稱、別名');
    let n = 0, up = 0, sum = 0, logsum = 0;
    for (let d = 1; d <= 12000; d++) R.eventsStart(d).forEach((e) => { if (e.t !== 'sector') return; n++; sum += e.mult; logsum += Math.log(e.mult); if (e.mult > 1) up++; });
    t.ok(n > 2000, '一萬兩千天裡有 ' + n + ' 則類股事件');
    t.ok(Math.abs(sum / n - 1) < 0.0015, '類股事件的平均倍率是 1（實際 ' + (sum / n).toFixed(5) + '）：看新聞買或賣都沒有期望值');
    t.ok(up / n > 0.45 && up / n < 0.52, '上漲的機率略低於一半（' + (up / n).toFixed(3) + '），剛好抵銷漲幅比跌幅大');
    // 指數＝累乘，沒有事件的日子不變（不會自動彈回）
    let bad = 0; const acc = {};
    for (let d = 1; d <= 400; d++) {
      R.eventsStart(d).forEach((e) => { if (e.t === 'sector') acc[e.sec] = (acc[e.sec] || 1) * e.mult; });
      R.SECTORS.forEach((s) => { if (Math.abs(R.sectorIdx(s[0], d) - (acc[s[0]] || 1)) > 1e-9) bad++; });
    }
    t.eq(bad, 0, '類股指數＝從第 1 天累乘到今天；沒有新事件的日子維持原值');
    t.eq(R.sectorIdx('tech', 10), R.sectorIdx('tech', 10), '同一天問兩次一樣');
    const a = R.sectorIdx('tech', 300), b = R.sectorIdx('tech', 50), c = R.sectorIdx('tech', 300);
    t.ok(a === c && typeof b === 'number', '先問後面的日子再問前面的日子，結果不會亂掉');
    t.eq(R.modOf(300, 'sector', { id: 'tech' }), a, 'modOf(sector) 就是指數');
    t.eq(R.modOf(300, 'sector', { id: 'nope' }), 1, '不認得的類股是 1');
    // 新聞上的文字寫明不會自動回復
    const e = (() => { for (let d = 1; d < 200; d++) { const x = R.eventsStart(d).find((y) => y.t === 'sector'); if (x) return x; } })();
    t.ok(/不會自動回復/.test(R.untilText(e)) && /類股指數 [+−]\d+%/.test(e.eff), '類股新聞寫明影響與「不會自動回復」');
  }

  // ───────────────────────── 修正值真的接到 NeonWorld.mod ─────────────────────────
  t.section('W.mod 接上了');
  {
    t.ok(W.mods.length >= 1, 'W.mods 有登記');
    t.eq(W.mod('xp', { skill: 'photo' }), R.modOf(1, 'xp', { skill: 'photo' }), '第 1 天（櫻花祭）攝影經驗的修正值');
    t.ok(W.mod('xp', { skill: 'photo' }) >= 1.1, '櫻花祭：攝影經驗 +10%');
    t.eq(W.mod('crowd', { dist: 'alley' }), R.modOf(1, 'crowd', { dist: 'alley', near: null }, 'clear'), '舊巷人潮（櫻花祭 +20%）');
    t.eq(W.mod('crowd', { dist: 'core' }), R.modOf(1, 'crowd', { dist: 'core' }, 'clear'), '霓虹中心人潮');
    t.eq(W.mod('rent', { dist: 'core' }), 1, 'rent 不歸這裡管');
    const ev = R.eventsStart(1)[0];
    t.eq([ev.t, ev.cat], ['catsale', '便當熟食'], '第 1 天的事件是「便當熟食」特價');
    t.eq(W.mod('price', { dist: 'core', cat: '便當熟食' }), ev.mult, '全城便當熟食的價格照新聞打折');
    t.eq(W.mod('price', { dist: 'core', cat: '家具' }), 1, '別類的商品不打折');
    // 給 item：從目錄查分類
    w0.window.NeonCatalog.add('test.bento', { n: '測試便當', cat: '便當熟食', p: 50 });
    t.eq(W.mod('price', { dist: 'core', item: 'test.bento' }), ev.mult, '只給 item 也查得到分類');
    // 類股：每個代號都回得出數字
    R.SECTORS.forEach((s) => t.eq(W.mod('sector', { id: s[0], sector: s[0], n: s[1], day: 1 }), R.sectorIdx(s[0], 1), 'W.mod(sector) ' + s[0]));
    // 下雨天全城人潮變少
    const wr = mk({ day: 12, wx: 'storm' });
    t.eq(wr.W.mod('crowd', { dist: 'green' }), R.modOf(12, 'crowd', { dist: 'green' }, 'storm'), '雷雨天的人潮用本體實際的天氣算');
    t.ok(wr.W.mod('crowd', { dist: 'green' }) < 1, '雷雨天人潮變少');
    // 還沒進城：不提供修正
    const wt = mk({ fire: false, scr: 'title' });
    t.eq(wt.W.mod('price', { dist: 'core' }), 1, '標題畫面不提供修正值');
  }

  // ───────────────────────── 報紙 ─────────────────────────
  t.section('新霓日報');
  {
    let badLen = 0, badWx = 0, badFest = 0, badEv = 0, badTxt = 0, badOrder = 0, banned = 0, simp = {}, minLen = 99, maxLen = 0, withFx = 0;
    const kinds = {};
    for (let d = 1; d <= 400; d++) {
      const p = R.paper(d, { me: '測試市民' });
      minLen = Math.min(minLen, p.length); maxLen = Math.max(maxLen, p.length);
      if (p.length < 8 || p.length > 12) badLen++;
      if (JSON.stringify(p) !== JSON.stringify(R.paper(d, { me: '測試市民' }))) badLen++;
      const wi = R.wxInfo(d);
      if (p[0].type !== 'wx' || p[0].title.indexOf(wi.n) < 0 || p[0].title.indexOf(wi.lo + '°') < 0) badWx++;
      R.festOn(d).forEach((id) => { const it = p.find((x) => x.type === 'fest' && x.fest === id); if (!it || !it.fx || it.title.indexOf(R.fest(id).n) < 0) badFest++; });
      if (p.filter((x) => x.type === 'fest').length !== R.festOn(d).length) badFest++;
      R.eventsStart(d).forEach((e) => { const it = p.find((x) => x.ev === e.id); if (!it || !it.fx || it.fx.text !== e.eff || it.fx.until !== R.untilText(e) || it.title !== e.title) badEv++; });
      const evn = p.filter((x) => x.type === 'event').length;
      if (evn < 1 || evn > 3) badEv++;
      p.forEach((it, i) => {
        kinds[it.kind] = 1;
        if (it.fx) withFx++;
        const txt = it.title + '\n' + it.body + (it.fx ? it.fx.text + it.fx.until : '');
        if (!it.title || !it.body || /undefined|NaN|\{\w*\}|null/.test(txt) || it.id !== 'n' + d + '.' + i || it.day !== d || !/^\d\d:\d\d$/.test(it.hm)) badTxt++;
        if (i && it.min <= p[i - 1].min) badOrder++;
        if (it.min < 360 || it.min > 720) badOrder++;
        BANNED.forEach((b) => { if (txt.indexOf(b) >= 0) banned++; });
        t.simp(txt).forEach((c) => { simp[c] = 1; });
      });
      if (new Set(p.map((x) => x.title)).size !== p.length) badTxt++;
    }
    t.eq(badLen, 0, '400 天，每天 8–12 則（最少 ' + minLen + '、最多 ' + maxLen + '），同一天每次都一樣');
    t.eq([minLen, maxLen], [8, 12], '真的有 8 則的日子，也有 12 則的日子');
    t.eq(badWx, 0, '第一則永遠是當天真的天氣');
    t.eq(badFest, 0, '進行中的節慶每天都有一則，而且寫出影響與期限');
    t.eq(badEv, 0, '每天 1–3 則世界事件，報上的影響、期限跟實際生效的一樣');
    t.eq(badTxt, 0, '每則都有標題、內文、時間、穩定的代號，沒有漏填的樣板，同一天沒有重複的標題');
    t.eq(badOrder, 0, '照時間排序，都在 06:00–12:00 之間');
    t.eq(banned, 0, '400 天的報紙沒有禁用詞');
    t.eq(Object.keys(simp), [], '400 天的報紙沒有簡體字');
    t.ok(Object.keys(kinds).length >= 10, '分類夠多（' + Object.keys(kinds).join('、') + '）');
    t.ok(withFx >= 400, '有實際影響的新聞每天至少一則（共 ' + withFx + ' 則）');
    // 倒數
    const p5 = R.paper(day(1, 6, 14), {});
    t.ok(p5.some((x) => x.type === 'soon' && x.fest === 'anniv' && /倒數 4 天/.test(x.title)), '節慶開始前五天內有倒數新聞');
    t.ok(!R.paper(day(1, 6, 10), {}).some((x) => x.type === 'soon'), '還有八天的時候不倒數');
    // 仍在進行的事件
    const dd = (() => { for (let d = 2; d < 300; d++) if (R.eventsOn(d).some((e) => e.day !== d)) return d; })();
    const st = R.paper(dd, {}).find((x) => x.type === 'still');
    t.ok(st && R.eventsOn(dd).filter((e) => e.day !== dd).every((e) => st.body.indexOf(e.title) >= 0 && st.body.indexOf(e.eff) >= 0), '前幾天公布、今天還在生效的影響會再列一次');
    // 今天實際的天氣
    t.ok(R.paper(30, { wx: 'storm' })[0].title.indexOf('雷雨') >= 0 && R.paper(30, { wx: 'storm' })[0].fx.text === '全城人潮 −20%', '給了實際天氣就照實際的寫，雷雨寫出人潮 −20%');
    // 玩家自己的事
    const py = R.paper(40, { me: '小霓', facts: [{ d: 39, k: 'music', n: '夜航' }, { d: 39, k: 'biz', n: '巷口茶屋' }, { d: 39, k: 'pet', n: '麻糬' }, { d: 12, k: 'music', n: '舊歌' }] });
    t.eq(py.filter((x) => x.type === 'you').map((x) => x.title), ['市民 小霓 發行了新歌《夜航》', '新店開張：小霓 的「巷口茶屋」'], '昨天自己做過的事會上報（最多兩則），更早的不會');
    t.ok(!R.paper(41, { me: '小霓', facts: [{ d: 39, k: 'music', n: '夜航' }] }).some((x) => x.type === 'you'), '隔兩天就不再報');
    t.ok(R.paper(40, { me: '小霓', shops: ['巷口茶屋'] }).some((x) => /店鋪巡禮：「巷口茶屋」/.test(x.title)), '自己的店會出現在報上');
    t.ok(!R.paper(40, {}).some((x) => x.type === 'you'), '沒有做事就沒有「自己的新聞」');
    Object.keys(R.FACT).forEach((k) => { const it = R.paper(40, { me: '小霓', facts: [{ d: 39, k: k, n: '名字' }] }).find((x) => x.type === 'you'); t.ok(it && !/\{|undefined/.test(it.title + it.body) && (it.title + it.body).indexOf('小霓') >= 0, '「' + k + '」這種事的報導樣板填得起來'); });
    // 股市
    const pm = R.paper(40, { market: [{ n: '瀾核科技', pct: 3.2 }, { n: '海堤度假', pct: -1.5 }] });
    const mk1 = pm.find((x) => x.type === 'market');
    t.ok(mk1 && /瀾核科技 \+3\.2%、海堤度假 −1\.5%/.test(mk1.title) && /不能兌現/.test(mk1.body), '有證券系統時報出當天真的漲跌，並寫明不能兌現');
    t.ok(!R.paper(40, {}).some((x) => x.type === 'market'), '沒有證券系統就沒有行情新聞');
  }
  {
    // 接上假的證券、店鋪系統；自己真的做過的事隔天上報
    const price = (id, d) => ({ AAA: 100 + d, BBB: 200 - d * 2, CCC: 50 }[id]);
    const w = mk({ day: 10, name: '阿霓', money: { stock: { list: () => [{ id: 'AAA', n: '甲公司' }, { id: 'BBB', n: '乙公司' }, { id: 'CCC', n: '丙公司' }], price } }, biz: { list: () => [{ id: 'b1', n: '霓虹小舖' }] } });
    const p = w.N.today();
    const m = p.find((x) => x.type === 'market');
    t.ok(m && m.title.indexOf('乙公司 −' + Math.abs(Math.round((180 / 182 - 1) * 1000) / 10).toFixed(1) + '%') >= 0 && m.title.indexOf('甲公司 +' + (Math.round((110 / 109 - 1) * 1000) / 10).toFixed(1) + '%') >= 0, '行情新聞的數字就是 NeonMoney.stock.price 今天與昨天的差（' + (m && m.title) + '）');
    t.ok(p.some((x) => /店鋪巡禮：「霓虹小舖」/.test(x.title) && x.body.indexOf('阿霓') >= 0), '自己的店（NeonBiz.list）出現在今天的報紙');
    w.W.emit('music.released', { id: 's1', n: '雨夜電車' });
    w.W.emit('job.promo', { title: '店長' });
    t.ok(!w.N.today().some((x) => /雨夜電車/.test(x.title)), '今天做的事今天的報紙還沒有');
    w.nextDay();
    const p2 = w.N.today();
    t.ok(p2.some((x) => x.title === '市民 阿霓 發行了新歌《雨夜電車》') && p2.some((x) => x.title === '市民 阿霓 升任「店長」'), '隔天的報紙報了昨天的發行與升職');
    t.ok(p2.length >= 8 && p2.length <= 12, '加了自己的新聞還是 8–12 則');
    w.nextDay();
    t.ok(!w.N.today().some((x) => /雨夜電車/.test(x.title)), '再隔一天就不報了');
    t.ok(w.N.paper(11).some((x) => /雨夜電車/.test(x.title)), '翻回昨天的報紙還看得到');
    // 沒有名字的發行：去 NeonStudio 查
    w.window.NeonStudio = { releases: (kind) => (kind === 'garment' ? [{ id: 'g1', n: '霓光外套' }] : []) };
    w.W.emit('brand.released', { id: 'g1' });
    w.nextDay();
    t.ok(w.N.today().some((x) => /「霓光外套」上市/.test(x.title)), '事件沒帶名稱時會去問 NeonStudio.releases');
    t.eq(w.warns, [], '整段沒有警告');
  }

  // ───────────────────────── 每天的處理 ─────────────────────────
  t.section('每天只處理一次');
  {
    const w = mk({ fire: 'life' });
    t.eq(w.heard['news.day'].length, 1, '新人生：news.day 發一次');
    t.eq(w.heard['news.day'][0].day, 1, 'news.day 帶天數');
    t.eq(w.heard['news.day'][0].n, w.N.today().length, 'news.day 帶則數');
    t.eq(w.heard['fest.start'].map((x) => x.id), ['sakura'], '新人生開始時櫻花祭正在進行：發一次 fest.start');
    const notes0 = w.notes.length, feeds0 = w.feeds.length;
    t.ok(w.notes.some((n) => n.app === 'news' && /櫻花祭進行中/.test(n.text)), '節慶進行中有通知');
    t.ok(w.notes.some((n) => n.app === 'news' && /新霓日報：/.test(n.text)), '每天有一則頭條通知');
    t.ok(w.feeds.some((f) => f.cat === '節慶') && w.feeds.length >= 2, '節慶和世界事件進了城市動態');
    w.fire('load'); w.fire('tick'); w.fire('arrive'); w.fire('apply', { src: 'x', fx: {} }); w.fire('act');
    w.W.ui.open('news.open', {}); w.ui.closeAll(); w.W.ui.open('fest.info', {}); w.ui.closeAll();
    t.eq([w.heard['news.day'].length, w.heard['fest.start'].length, w.notes.length, w.feeds.length], [1, 1, notes0, feeds0], '同一天再收到任何事件、打開任何畫面都不會重複處理');
    const w2 = reload(w);
    t.eq([w2.heard['news.day'].length, w2.heard['fest.start'].length, w2.notes.length], [0, 0, 0], '重新整理之後同一天也不會再處理一次');
    w2.nextDay();
    t.eq([w2.heard['news.day'].length, w2.heard['fest.start'].length], [1, 0], '隔天：news.day 一次，櫻花祭不會再發 fest.start');
    // 走到春日花展第一天
    while (w2.W.snap().day < day(1, 4, 15)) w2.nextDay();
    t.eq(w2.heard['fest.start'].map((x) => x.id), ['flower'], '春日花展第一天發 fest.start');
    t.ok(w2.notes.some((n) => /春日花展今天開始/.test(n.text)), '節慶開始當天的通知寫「今天開始」');
    t.eq(w2.heard['news.day'].length, day(1, 4, 15) - 1, '每過一天 news.day 各一次');
    t.eq(w2.warns, [], '沒有警告');
  }
  {
    // day 事件之前先收到 apply（別的系統在處理新的一天時結算）：睡醒的處理還是會做
    const rainy = (() => { for (let d = 3; d < 80; d++) if (fake.wxOf(d) === 'rain' || fake.wxOf(d) === 'storm') return d; })();
    const w = mk({ day: rainy - 1 });
    w.window.NeonMods.push({ id: 'early', on: (type) => { if (type === 'day') w.H.apply({ mood: 1 }, 'early'); } });
    w.mods.unshift({ id: 'early', on: (type) => { if (type === 'day') w.H.apply({ mood: 1 }, 'early'); } });
    w.nextDay();
    t.eq(w.W.snap().day, rainy, '到了下雨的那一天');
    t.eq(w.notes.filter((n) => /出門記得帶傘/.test(n.text)).length, 1, '下雨天早上提醒帶傘（就算別的系統先結算過）');
    w.fire('day');
    t.eq(w.notes.filter((n) => /出門記得帶傘/.test(n.text)).length, 1, '同一天不會提醒第二次');
    // 關掉提醒
    const w3 = mk({ day: rainy - 1 });
    w3.W.ui.open('wx.open', {});
    t.ok(row(w3, '下雨天早上提醒我帶傘').right === '開', '下雨提醒預設開著');
    w3.ui.click('下雨天早上提醒我帶傘');
    t.ok(row(w3, '下雨天早上提醒我帶傘').right === '關', '按一下關掉');
    w3.ui.closeAll();
    w3.nextDay();
    t.eq(w3.notes.filter((n) => /出門記得帶傘/.test(n.text)).length, 0, '關掉之後下雨天不提醒');
    const w4 = reload(w3);
    w4.W.ui.open('wx.open', {});
    t.ok(row(w4, '下雨天早上提醒我帶傘').right === '關', '設定重新整理後還在');
    w4.ui.closeAll();
    // 不是睡醒（讀檔）不會提醒
    const w5 = mk({ day: rainy });
    t.eq(w5.notes.filter((n) => /出門記得帶傘/.test(n.text)).length, 0, '讀檔進來不算睡醒，不提醒帶傘');
  }

  // ───────────────────────── 行事曆 ─────────────────────────
  t.section('行事曆');
  {
    const w = mk({ day: 20, min: 480 });
    const C = w.N.cal;
    t.eq([R.parseHm('09:30'), R.parseHm('9:05'), R.parseHm(600), R.parseHm('25:00'), R.parseHm('abc'), R.parseHm(null), R.parseHm(1440), R.parseHm('7:60')], [570, 545, 600, -1, -1, -1, -1, -1], '時間的解析');
    const k1 = C.add({ day: 20, hm: '10:00', n: '銀行開戶', src: 'me', kind: '預約', dist: 'core', where: '中央車站' });
    t.ok(/^me\.\d+$/.test(k1), '加一筆自己的行程，回傳 key（' + k1 + '）');
    t.eq(w.heard['cal.add'].length, 1, '發 cal.add');
    t.eq(J(C.list(20)), [{ key: k1, src: 'me', day: 20, min: 600, hm: '10:00', n: '銀行開戶', dur: 60, where: '中央車站', dist: 'core', kind: '預約', lead: 30, repeat: false, done: false }], 'cal.list 的內容');
    t.eq(C.list(21), [], '別天沒有');
    t.ok(C.has(k1) && !C.has('nope'), 'cal.has');
    // 其他系統登記班表：指定 key，同一個 key 會蓋掉
    t.eq(C.add({ day: 20, hm: '14:00', n: '薄荷咖啡館 晚班', src: 'job', key: 'job.shift.20', dur: 240, dist: 'alley', where: '薄荷咖啡館', kind: '上班' }), 'job.shift.20', '其他系統登記（指定 key）');
    t.eq(C.add({ day: 20, hm: '15:00', n: '薄荷咖啡館 晚班', src: 'job', key: 'job.shift.20', dur: 180, kind: '上班' }), 'job.shift.20', '同一個 key 再登記一次');
    t.eq(C.list(20).filter((e) => e.src === 'job').map((e) => [e.hm, e.dur]), [['15:00', 180]], '同一個 key 是覆蓋，不會變兩筆');
    t.eq(C.count(), 2, '一共兩筆');
    // 整天、排序
    C.add({ day: 20, n: '繳房租', src: 'housing', key: 'rent.20' });
    C.add({ day: 20, hm: '08:30', n: '早餐', src: 'me' });
    t.eq(C.list(20).map((e) => e.hm || '整天'), ['整天', '08:30', '10:00', '15:00'], '整天的排最前面，其餘照時間');
    // 每週重複
    const wd = R.wd(22);
    const kr = C.add({ day: 22, hm: '09:00', n: '設計課', src: 'school', key: 'school.design', wd: [wd], until: 22 + 28, kind: '上課' });
    t.eq(kr, 'school.design', '登記每週的課表');
    t.eq([22, 23, 29, 36, 43, 50, 57].map((d) => C.list(d).filter((e) => e.key === kr).length), [1, 0, 1, 1, 1, 1, 0], '每週同一天出現，到期就停');
    t.eq(C.list(29).find((e) => e.key === kr).repeat, true, '重複的行程有標記');
    // 不合格的資料
    t.eq([C.add({ day: 20, n: '' }), C.err], ['', '行程資料不對'], '沒有名稱不能加');
    t.eq([C.add({ day: 20, n: 'x', src: 'Bad Src!' }), C.err], ['', '來源名稱不對'], '來源名稱不對不能加');
    t.eq([C.add({ day: 20, n: 'x', key: 'a b c' }), C.err], ['', '行程的 key 不對'], 'key 不對不能加');
    t.eq(C.add({ day: 'zzz', n: '沒給日期' }) !== '' && C.list(20).some((e) => e.n === '沒給日期'), true, '沒給日期就是今天');
    t.eq(C.list(20).find((e) => e.n === '沒給日期').src, 'me', '沒給來源就是 me');
    t.eq(C.add({ day: 20, n: '很長很長很長很長很長很長很長很長很長很長很長很長很長很長很長很長', hm: '23:00' }) !== '', true, '名稱太長會截短');
    t.ok(C.list(20).every((e) => e.n.length <= 24), '名稱最多 24 個字');
    const kb = C.add({ day: 20, hm: '12:00', n: '範圍', dur: 99999, lead: 9999 });
    t.eq([C.list(20).find((e) => e.key === kb).dur, C.list(20).find((e) => e.key === kb).lead], [1440, 240], '長度與提前提醒有上限');
    // 刪除
    t.eq([C.del(kb), C.del(kb), C.has(kb)], [true, false, false], '刪除一筆；再刪一次是 false');
    t.eq(w.heard['cal.del'].length, 1, '發 cal.del');
    t.eq([C.clear('job'), C.list(20).filter((e) => e.src === 'job').length, C.clear('job')], [1, 0, 0], 'cal.clear 把某個來源的全部拿掉');
    // 衝突
    const L = C.list(20);
    t.eq(R.conflicts(L, { key: '', min: 630, dur: 60 }).map((e) => e.n), ['銀行開戶'], '10:30 開始一小時，跟 10:00 的行程重疊');
    t.eq(R.conflicts(L, { key: '', min: 660, dur: 60 }).length, 0, '11:00 開始就不重疊（前一個剛好結束）');
    t.eq(R.conflicts(L, { key: k1, min: 600, dur: 60 }).length, 0, '自己不跟自己衝突');
    t.eq(R.conflicts(L, { key: '', min: -1 }).length, 0, '整天的事項不算衝突');
    // 排行程前的檢查：路程
    const s = w.W.snap();
    const chk = w.N.T.calCheck({ key: '', day: 20, min: 500, hm: '08:20', dur: 60, dist: 'sea', where: '', n: 'x' }, s);
    t.ok(chk.some((c) => c.tone === 'warn' && /可能會遲到/.test(c.text)), '現在 08:00 人在舊巷，08:20 要到海堤：提醒可能遲到');
    const chk2 = w.N.T.calCheck({ key: '', day: 20, min: 900, hm: '15:00', dur: 60, dist: 'sea', where: '', n: 'x' }, s);
    t.ok(chk2.some((c) => c.tone === 'ok' && /最晚 \d\d:\d\d 出發/.test(c.text)), '15:00 到海堤：算出最晚幾點出發');
    t.ok(w.N.T.calCheck({ key: '', day: 20, min: 300, hm: '05:00', dur: 60, dist: '', where: '', n: 'x' }, s).some((c) => /今天已經過了/.test(c.text)), '排在已經過去的時間會提醒');
    t.eq(R.travelMin('alley', 'sea'), fake.travelMin('alley', 'sea'), '沒有地鐵時，路程用本體走路的算法');
    t.eq(R.travelMin('core', 'port'), fake.travelMin('core', 'port'), '路程算法跟本體一樣');
    // cal.next
    t.ok(w.N.cal.next(3).length === 3 && w.N.cal.next(3)[0].day === 20, 'cal.next 從今天開始');
    // 沒有任何結算、沒有獎勵
    t.eq(w.applied.length, 0, '排行程不會有任何結算（沒有獎勵）');
    t.eq(w.warns, [], '沒有警告');
  }
  {
    // 上限與清理
    const w = mk({ day: 50 });
    const C = w.N.cal;
    let ok = 0;
    for (let i = 0; i < 70; i++) if (C.add({ day: 50 + (i % 20), hm: 480 + i, n: '我的行程' + i })) ok++;
    t.eq([ok, C.err], [60, '行事曆放滿了，先刪掉一些舊的行程'], '自己排的最多 60 筆');
    ok = 0;
    for (let i = 0; i < 110; i++) if (C.add({ day: 50 + (i % 20), hm: 480 + i, n: '班表' + i, src: 'job', key: 'job.' + i })) ok++;
    t.eq(ok, 100, '同一個系統最多 100 筆');
    ok = 0;
    for (let i = 0; i < 110; i++) if (C.add({ day: 50 + (i % 20), hm: 480 + i, n: '課表' + i, src: 'school', key: 'school.' + i })) ok++;
    t.eq([ok, C.count()], [80, 240], '總共最多 240 筆');
    t.ok(w.W.store('news.cal').size() < 40000, '放滿 240 筆的存檔大小 ' + w.W.store('news.cal').size() + ' < 40000');
    // 過期的清掉：單次的留 3 天
    for (let i = 0; i < 6; i++) w.nextDay();
    t.eq(C.list(50).length + C.list(51).length + C.list(52).length, 0, '過了四天以上的單次行程被清掉');
    t.ok(C.list(53).length > 0, '三天內的還留著');
    t.ok(C.count() < 240, '清掉之後有空位（剩 ' + C.count() + ' 筆）');
    t.ok(C.add({ day: 60, n: '新的' }) !== '', '清出空位後可以再加');
    for (let i = 0; i < 30; i++) w.nextDay();
    t.eq(C.count(), 0, '全部過期之後行事曆是空的');
    t.eq(JSON.stringify(w.W.store('news.cal').get().nt) + JSON.stringify(w.W.store('news.cal').get().dn), '{}{}', '提醒過、完成過的紀錄也清掉了');
  }
  t.section('行事曆提醒');
  {
    const w = mk({ day: 30, min: 480, dist: 'alley', loc: 0 });
    const C = w.N.cal;
    const k = C.add({ day: 30, hm: '10:00', n: '看牙醫', kind: '預約' });
    w.setMin(560); w.fire('tick');
    t.eq(w.notes.filter((n) => n.app === 'calendar').length, 0, '09:20 還沒到提醒時間（預設提前 30 分鐘）');
    w.setMin(570); w.fire('tick');
    t.eq(w.notes.filter((n) => n.app === 'calendar').map((n) => n.text), ['行程提醒：10:00 看牙醫'], '09:30 提醒一次');
    t.eq(w.heard['cal.remind'].map((x) => x.key), [k], '發 cal.remind');
    w.setMin(580); w.fire('tick'); w.fire('act'); w.fire('arrive');
    t.eq(w.notes.filter((n) => n.app === 'calendar').length, 1, '之後不會重複提醒');
    const w2 = reload(w);
    w2.fire('tick');
    t.eq(w2.notes.filter((n) => n.app === 'calendar').length, 0, '重新整理之後也不會再提醒一次');
    // 在別區的行程：把路程算進去，提早提醒
    const w3 = mk({ day: 30, min: 480, dist: 'alley', loc: 0 });
    w3.N.cal.add({ day: 30, hm: '12:00', n: '海邊拍照', dist: 'sea', where: '浪花文創市集', lead: 10 });
    const tm = fake.travelMin('alley', 'sea');
    w3.setMin(720 - 10 - tm - 5); w3.fire('tick');
    t.eq(w3.notes.filter((n) => n.app === 'calendar').length, 0, '還沒到「提前＋路程」的時間');
    w3.setMin(720 - 10 - tm); w3.fire('tick');
    t.ok(w3.notes.some((n) => n.app === 'calendar' && n.text.indexOf('從這裡到海堤大約 ' + tm + ' 分鐘') >= 0), '在別區的行程會把路程算進去（' + tm + ' 分鐘）並提醒該出發了');
    // 不提醒、已經開始、已經結束
    const w4 = mk({ day: 30, min: 480 });
    w4.N.cal.add({ day: 30, hm: '09:00', n: '不提醒的', lead: -1 });
    w4.N.cal.add({ day: 30, hm: '09:00', n: '開始了的', lead: 0, dur: 120 });
    w4.N.cal.add({ day: 30, hm: '08:10', n: '結束了的', lead: 0, dur: 30 });
    w4.setMin(600); w4.fire('tick');
    t.eq(w4.notes.filter((n) => n.app === 'calendar').map((n) => n.text), ['已經開始：09:00 開始了的'], 'lead −1 不提醒；已經開始的說「已經開始」；已經結束的不吵');
    // 早上的行程摘要（含整天的事項與別的系統登記的）
    const w5 = mk({ day: 30 });
    w5.N.cal.add({ day: 31, n: '繳電費', src: 'money', key: 'bill.31' });
    w5.N.cal.add({ day: 31, hm: '13:00', n: '社團', src: 'club', key: 'club.31' });
    w5.nextDay();
    t.ok(w5.notes.some((n) => n.app === 'calendar' && /今天有 2 個行程：繳電費、13:00 社團/.test(n.text)), '隔天早上有行程摘要');
    // 完成
    t.eq([w5.N.cal.done('club.31', 31), w5.N.cal.list(31).find((e) => e.key === 'club.31').done, w5.N.cal.done('nope', 31)], [true, true, false], 'cal.done 標記完成');
    t.eq(w5.apps.find((a) => a.id === 'calendar').badge(), 1, '行事曆 App 的 badge＝今天還沒完成的行程數');
    t.eq(w5.applied.length, 0, '提醒與完成都不會有任何結算');
  }
  {
    // 有地鐵導航時，路程問它
    const w = mk({ day: 30, min: 480, dist: 'alley', loc: 0 });
    w.window.NeonTransit = { plan: (a, b) => ({ ok: true, total: 17 }), hours: (d, l) => (l === '星港劇院' ? { all: false, text: '12:00–23:00' } : null), isOpen: (d, l, m) => m >= 720 && m < 1380, open: { nav: () => { w.navOpened = (w.navOpened || 0) + 1; } } };
    const s = w.W.snap();
    const c1 = w.N.T.calCheck({ key: '', day: 30, min: 600, hm: '10:00', dur: 60, dist: 'port', where: '星港劇院', n: 'x' }, s);
    t.ok(c1.some((c) => /大約 17 分鐘/.test(c.text)), '有 NeonTransit.plan 就用它的時間');
    t.ok(c1.some((c) => c.tone === 'warn' && /星港劇院那時候沒有營業（12:00–23:00）/.test(c.text)), '那個時間沒有營業會提醒');
    const c2 = w.N.T.calCheck({ key: '', day: 30, min: 780, hm: '13:00', dur: 60, dist: 'port', where: '星港劇院', n: 'x' }, s);
    t.ok(c2.some((c) => c.tone === 'ok' && /那時候有營業/.test(c.text)), '有營業就打勾');
  }

  // ───────────────────────── 節慶攤位 ─────────────────────────
  t.section('攤位：位置與商品');
  {
    // 第 1 天、人在舊巷：櫻花祭會場
    const w = mk({ coin: 1000, dist: 'alley', loc: 0 });
    const F = w.N.fair;
    t.eq(F.list().map((x) => [x.id, x.why]), [['sakura', ''], ['springfair', '']], '在舊巷：櫻花祭和春日市集都可以逛');
    const price = F.goods('sakura').find((g) => g.key === 'dango');
    t.eq(price.price, Math.max(1, Math.round(30 * w.W.mod('price', { dist: 'alley', item: 'nfest.sakura.dango', cat: '零食' }))), '商品價錢＝基準價 × 當天的物價修正');
    const c0 = coin(w), min0 = w.W.snap().min;
    let r = F.buy('sakura', 'dango', 2);
    t.eq([r.ok, r.total, r.stamp], [true, price.price * 2, true], '買兩份櫻花甜品');
    t.eq(coin(w), c0 - price.price * 2, '霓幣照價扣');
    t.eq(w.W.snap().inv['nfest.sakura.dango'], 2, '東西進背包');
    t.eq(w.W.snap().min, min0, '買東西不花時間');
    const led = w.W.ledger()[0];
    t.eq([led.amt, led.memo, led.src], [-price.price * 2, '櫻花祭・櫻花甜品 ×2', 'news.fest'], '帳本記了一筆（金額、摘要、來源）');
    t.ok(w.L.coll.has('fest.sakura.dango'), '第一次買記進圖鑑');
    t.eq(J(w.L.coll.get('fest.sakura.dango')).rare, '活動限定', '圖鑑標示活動限定');
    t.eq(w.heard.buy.length, 1, '發 buy 事件');
    t.eq(w.heard['fest.join'].map((x) => [x.id, x.stall]), [['sakura', 'shop']], '發 fest.join');
    t.eq(F.state('sakura').stamps, 1, '蓋一個章');
    r = F.buy('sakura', 'jar', 1);
    t.eq([r.ok, r.stamp, F.state('sakura').stamps], [true, false, 1], '同一天同一攤再買不會再蓋章');
    // 數量的防呆
    const cBefore = coin(w);
    r = F.buy('sakura', 'dango', 9999);
    t.eq([r.ok, cBefore - coin(w)], [true, price.price * 9], '一次最多 9 個');
    r = F.buy('sakura', 'dango', -5);
    t.eq([r.ok, w.W.snap().inv['nfest.sakura.dango']], [true, 12], '負數、亂填的數量當成 1');
    // 錢不夠
    const cc = coin(w), inv = JSON.stringify(w.W.snap().inv), st = JSON.stringify(F.state('sakura'));
    r = F.buy('sakura', 'bonsai', 9);
    t.eq([r.ok, coin(w), JSON.stringify(w.W.snap().inv), JSON.stringify(F.state('sakura'))], [false, cc, inv, st], '錢不夠：整筆不成立，什麼都沒變');
    t.ok(/霓幣|不夠/.test(r.err), '錢不夠有說原因（' + r.err + '）');
    t.eq(F.buy('sakura', 'nope').ok, false, '沒有這樣商品');
    t.eq(F.buy('xmas', 'tree').err, '聖誕節現在沒有舉辦', '不在期間的節慶不能買');
    // 不在會場
    const w2 = mk({ coin: 1000, dist: 'core', loc: 0 });
    t.eq(w2.N.fair.list().map((x) => [x.id, !!x.why]), [['sakura', true], ['springfair', false]], '在霓虹中心：櫻花祭不在這裡，季節市集全城都有');
    r = w2.N.fair.buy('sakura', 'dango', 1);
    t.ok(!r.ok && /要到舊巷或海堤才能參加/.test(r.err), '不在會場不能買（' + r.err + '）');
    t.eq(w2.applied.length, 0, '被拒絕的時候沒有任何結算');
    t.eq(w2.N.fair.buy('sakura', 'dango', 1, { venue: 'no.such.venue' }).ok, false, '亂給場所代號也不行');
    r = w2.N.fair.buy('springfair', 'sweet', 1);
    t.eq([r.ok, w2.W.snap().inv['nfest.springfair.sweet']], [true, 1], '季節市集在哪一區都能買');
    t.eq(J(w2.L.coll.get('fest.springfair.sweet')).rare, '季節限定', '季節商品標示季節限定');
    // 目錄登記
    const C = w.window.NeonCatalog;
    t.eq([C.get('nfest.sakura.dango').cat, C.get('nfest.xmas.tree').cat, C.get('nfest.xmas.gift').cat, C.get('nfest.xmas.card').cat], ['零食', '節慶裝飾', '禮物', '節慶紀念'], '商品登記到物品目錄，分類正確');
    t.eq(J(C.get('nfest.sakura.dango').use), { food: 8, mood: 5, min: 5 }, '點心登記了吃掉的效果');
    t.eq(C.get('nfest.newyear.bag'), null, '福袋本身不是物品');
    t.ok(Object.keys(w.N.T.goods).filter((id) => w.N.T.goods[id].type !== 'b').every((id) => C.get(id) && C.get(id).n === w.N.T.goods[id].n), '全部限定商品都登記了');
  }
  {
    // 福袋：固定內容。新年祭典（舊巷 −5%）
    const d = day(2, 1, 3);
    const w = mk({ day: d, coin: 2000, dist: 'alley', loc: 0 });
    const F = w.N.fair;
    const g = F.goods('newyear').find((x) => x.key === 'bag');
    t.ok(g.base === 95 && g.price <= Math.round(95 * 0.95) && g.price >= Math.round(95 * 0.7), '新年市集在舊巷有 −5% 的優惠（福袋原價 95，今天 ' + g.price + ' NC）');
    const c0 = coin(w);
    const r = F.buy('newyear', 'bag', 1);
    t.eq([r.ok, c0 - coin(w)], [true, g.price], '買福袋照標價扣款');
    t.eq(J(w.W.snap().inv), { 'nfest.newyear.card': 1, 'nfest.newyear.mochi': 2, 'nfest.newyear.lantern': 1 }, '福袋給的就是公開的固定內容');
    const r2 = F.buy('newyear', 'bag', 1);
    t.eq([r2.ok, J(w.W.snap().inv)], [true, { 'nfest.newyear.card': 2, 'nfest.newyear.mochi': 4, 'nfest.newyear.lantern': 2 }], '再買一次內容一模一樣（沒有隨機）');
    t.ok(['card', 'mochi', 'lantern'].every((k) => w.L.coll.has('fest.newyear.' + k)), '福袋裡的東西各記一筆圖鑑');
    t.ok(!w.L.coll.has('fest.newyear.bag'), '福袋本身不進圖鑑');
  }

  t.section('攤位：打卡、問答、寫卡片');
  {
    const w = mk({ coin: 500, dist: 'sea', loc: 0, min: 600 });
    const F = w.N.fair;
    const s0 = w.W.snap();
    let r = F.visit('sakura', 'view', '');
    const s1 = w.W.snap();
    t.eq([r.ok, s1.min - s0.min, s1.coin - s0.coin], [true, 30, 0], '賞花：花 30 分鐘、不花錢');
    t.ok(s1.mood > s0.mood - 3, '心情有加（扣掉時間流逝）');
    t.eq(w.applied[w.applied.length - 1].fx, { min: 30, mood: 6 }, '結算內容：時間 30、心情 +6');
    t.eq(w.L.album.list()[0].n, '櫻花樹下', '照片進相簿');
    t.eq(w.L.album.list()[0].where, '櫻花祭', '照片記了地點');
    t.ok(w.logs.some((l) => /整排櫻花像下雪一樣/.test(l.t)), '行動紀錄有一段描述');
    t.eq(F.state('sakura').photos, 1, '進度記了一張照片');
    r = F.visit('sakura', 'view', '');
    t.eq([r.ok, r.err, w.W.snap().min, w.L.album.count()], [false, '今天已經來過了，明天再來', s1.min, 1], '同一天第二次：拒絕，時間和相簿都沒變');
    t.eq(F.visit('sakura', 'shop').ok, false, '商品攤不能用打卡的方式參加');
    t.eq(F.visit('sakura', 'nope').ok, false, '沒有這個攤位');
    // 問答
    const c0 = coin(w), m0 = w.W.snap().min;
    t.eq(F.quizFinish('sakura', 'quiz', [0, 0, 0]).ok, false, '沒開始就不能交卷');
    const q = F.quizStart('sakura');
    t.eq([q.ok, q.qs.length, c0 - coin(w), w.W.snap().min - m0], [true, 3, 10, 10], '開始問答：付 10 NC、花 10 分鐘、出三題');
    t.eq(J(q.qs), J(R.quizPick(R.fest('sakura'), 1)), '題目就是當天固定的三題');
    t.ok(q.qs.every((x) => x[1].length === 3 && x[2] >= 0 && x[2] <= 2), '每題三個選項、一個正確答案');
    t.eq([F.quizStart('sakura').ok, F.quizStart('sakura').err], [false, '今天已經答過了，明天再來'], '開始之後不能重新開始（不能重開偷看答案）');
    t.eq(c0 - coin(w), 10, '被拒絕的那次沒有再扣錢');
    const wr = reload(w);
    t.eq(wr.N.fair.quizStart('sakura').ok, false, '重新整理之後也不能重來');
    const fin = F.quizFinish('sakura', 'quiz', q.qs.map((x) => x[2]));
    t.eq([fin.ok, fin.right, fin.stamp, fin.prize], [true, 3, true, true], '三題全對：蓋章＋問答滿分章');
    t.ok(w.L.coll.has('fest.sakura.quiz'), '滿分章記進圖鑑');
    t.eq(F.quizFinish('sakura', 'quiz', q.qs.map((x) => x[2])).ok, false, '不能交卷兩次');
    t.eq(coin(w), c0 - 10, '問答沒有任何霓幣獎勵');
    // 答錯
    const w2 = mk({ coin: 500, dist: 'sea', loc: 0 });
    const q2 = w2.N.fair.quizStart('sakura');
    const f2 = w2.N.fair.quizFinish('sakura', 'quiz', [(q2.qs[0][2] + 1) % 3, (q2.qs[1][2] + 1) % 3, q2.qs[2][2]]);
    t.eq([f2.right, f2.stamp, f2.prize, w2.N.fair.state('sakura').stamps], [1, false, false, 0], '只對一題：沒有章、沒有獎');
    const w3 = mk({ coin: 500, dist: 'sea', loc: 0 });
    w3.N.fair.quizStart('sakura');
    t.eq(w3.N.fair.quizFinish('sakura', 'quiz', null).right, 0, '沒有作答就交卷：0 題');
    const w4 = mk({ coin: 5, dist: 'sea', loc: 0 });
    t.eq([w4.N.fair.quizStart('sakura').ok, w4.N.fair.state('sakura').today.length, coin(w4)], [false, 0, 5], '錢不夠付報名費：不能開始，也不會用掉今天的機會');
    // 每天的題目不同、同一天固定
    const f = R.fest('sakura');
    t.eq(J(R.quizPick(f, 5)), J(R.quizPick(f, 5)), '同一天的題目固定');
    t.ok(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((d) => JSON.stringify(R.quizPick(f, d)))).size >= 6, '每天的題目會換');
    R.FEST.forEach((ff) => { for (let d = 1; d <= 40; d++) { const qs = R.quizPick(ff, d); if (qs.length !== 3 || new Set(qs.map((x) => x[0])).size !== 3) t.ok(false, ff.n + ' 第 ' + d + ' 天的題目不是三題或重複'); } });
    t.ok(true, '每個節慶四十天的題目都是三題、不重複');
  }
  {
    // 題庫的答案是真的
    const quiz = R.QUIZ;
    const ans = (re) => { const q = quiz.find((x) => re.test(x[0])); return q ? q[1][q[2]] : null; };
    t.eq(ans(/第 1 天是幾月幾日/), W.cal(1).m + '月' + W.cal(1).d + '日', '題庫：第 1 天的日期是真的');
    t.eq(ans(/一年有幾天/), (W.cal.MLEN.reduce((a, b) => a + b, 0)) + ' 天', '題庫：一年的天數是真的');
    t.eq(ans(/物價倍率最高/), R.DN[Object.keys(w0.window.NeonCatalog.MULT).sort((a, b) => w0.window.NeonCatalog.MULT[b] - w0.window.NeonCatalog.MULT[a])[0]], '題庫：物價最高的區是真的');
    t.eq(ans(/物價倍率最低/), R.DN[Object.keys(w0.window.NeonCatalog.MULT).sort((a, b) => w0.window.NeonCatalog.MULT[a] - w0.window.NeonCatalog.MULT[b])[0]], '題庫：物價最低的區是真的');
    t.eq(ans(/春季是哪幾個月/), '3 到 5 月', '題庫：春季月份');
    t.ok(W.cal(day(1, 3, 1)).season === 'spring' && W.cal(day(1, 5, 31)).season === 'spring' && W.cal(day(1, 6, 1)).season === 'summer', '日曆的春季真的是 3–5 月');
    t.eq(ans(/幾個全城節慶/), '十二個', '題庫：節慶數');
    t.eq(ans(/幾個行政區/), '六個', '題庫：行政區數');
    R.FEST.forEach((f) => (f.quiz || []).forEach((q) => {
      const a = q[1][q[2]];
      if (/到哪一天結束/.test(q[0])) t.eq(a, f.to[0] + '月' + f.to[1] + '日', f.n + '題庫：結束日');
      if (/從哪一天開始/.test(q[0])) t.eq(a, f.from[0] + '月' + f.from[1] + '日', f.n + '題庫：開始日');
      if (/哪一種技能的經驗會增加/.test(q[0])) t.ok(f.eff.some((e) => e[0] === 'xp' && e[3].indexOf(a) === 0), f.n + '題庫：加成的技能是「' + a + '」');
    }));
    t.eq(R.FEST.find((f) => f.id === 'fireworks').stalls.find((s) => s.k === 'view').hours[0], 18, '煙火觀景台 18:00 開放（跟題目一致）');
  }
  {
    // 寫卡片：一年一張
    const d = day(1, 12, 5);
    const w = mk({ day: d, coin: 300, dist: 'green', loc: 0 });
    const F = w.N.fair;
    const c0 = coin(w), m0 = w.W.snap().min;
    t.eq(F.write('xmas', 'card', 99, 0).err, '先選一句想寫的話', '沒選內容不能寫');
    let r = F.write('xmas', 'card', 2, 3);
    t.eq([r.ok, c0 - coin(w), w.W.snap().min - m0], [true, 15, 10], '寫聖誕卡：15 NC、10 分鐘');
    t.ok(/希望你每天都睡得暖暖的/.test(J(w.L.coll.get('fest.xmas.card')).story), '圖鑑裡留著寫的那句話');
    r = F.write('xmas', 'card', 1, 0);
    t.eq([r.ok, r.err, c0 - coin(w)], [false, '今年已經寫過了', 15], '同一年不能寫第二張，也不會再扣錢');
    w.nextDay();
    t.eq(F.write('xmas', 'card', 1, 0).ok, false, '隔天也還是今年');
    const w2 = reload(w);
    t.eq(w2.N.fair.write('xmas', 'card', 1, 0).ok, false, '重新整理之後也一樣');
    // 煙火觀景台的開放時間
    const wf = mk({ day: day(1, 8, 5), dist: 'sea', loc: 0, min: 600 });
    t.eq(wf.N.fair.visit('fireworks', 'view').err, '18:00 之後才開始', '煙火觀景台白天還沒開');
    wf.setMin(1100);
    t.eq(wf.N.fair.visit('fireworks', 'view').ok, true, '18:00 之後可以去');
    // 太晚：本體拒絕超過 24:00 的結算
    const wl = mk({ day: day(1, 8, 6), dist: 'sea', loc: 0, min: 1425 });
    const rl = wl.N.fair.visit('fireworks', 'view');
    t.eq([rl.ok, wl.N.fair.state('fireworks').today.length, wl.L.album.count()], [false, 0, 0], '快要午夜時時間不夠：整筆不成立，不會蓋章也不會有照片');
  }

  t.section('攤位：集章與兌換');
  {
    const w = mk({ coin: 800, dist: 'alley', loc: 0 });
    const F = w.N.fair;
    t.eq(F.redeem('sakura').err, '印章還不夠（0／5）', '沒有章不能換');
    F.buy('sakura', 'dango', 1); F.visit('sakura', 'view');
    const q = F.quizStart('sakura'); F.quizFinish('sakura', 'quiz', q.qs.map((x) => x[2]));
    t.eq(J(F.state('sakura').today).sort(), ['quiz', 'shop', 'view'], '第一天：商品、賞花、問答各蓋一個章');
    t.eq(F.state('sakura').stamps, 3, '三個章');
    t.eq(F.redeem('sakura').ok, false, '三個章還不能換');
    w.nextDay(); w.travel('alley', 0);
    F.buy('sakura', 'dango', 1); F.visit('sakura', 'view');
    t.eq(F.state('sakura').stamps, 5, '第二天再兩個章，集滿五個');
    const items0 = w.W.snap().items.length, mood0 = w.W.snap().mood, c0 = coin(w);
    const r = F.redeem('sakura');
    t.eq([r.ok, r.item], [true, '花季相框'], '集滿換到紀念品');
    const it = w.W.snap().items.find((x) => x.id === 'fest.sakura.keep.1');
    t.ok(it && it.n === '花季相框' && it.cat === '節慶' && it.from === '櫻花祭' && it.rare === '活動限定', '紀念品進了收藏（名稱、分類、來源、稀有度）');
    t.eq([w.W.snap().items.length - items0, coin(w) - c0], [1, 0], '多一件收藏、不給霓幣');
    t.ok(w.W.snap().mood >= mood0, '心情 +5');
    t.ok(w.L.coll.has('fest.sakura.keep.1'), '也記進圖鑑');
    t.eq(w.heard['fest.done'].map((x) => x.id), ['sakura'], '發 fest.done');
    t.ok(w.L.life.list().some((e) => e.kind === '節慶' && /在櫻花祭集滿印章，換到「花季相框」/.test(e.text)), '人生紀錄記一筆');
    t.ok(w.L.life.list().some((e) => /第一次參加櫻花祭/.test(e.text)), '第一次參加也有紀錄');
    t.eq(w.L.life.list().filter((e) => /第一次參加櫻花祭/.test(e.text)).length, 1, '「第一次參加」只記一次');
    const again = F.redeem('sakura');
    t.eq([again.ok, again.err, w.W.snap().items.length - items0], [false, '今年已經換過了', 1], '同一年不能換第二次');
    const w2 = reload(w);
    t.eq([w2.N.fair.redeem('sakura').ok, w2.N.fair.state('sakura').redeemed, w2.N.fair.state('sakura').stamps], [false, true, 5], '重新整理之後進度還在，也不能再換');
    // 隔天的報紙報了集滿印章
    w2.nextDay();
    t.ok(w2.N.today().some((x) => /櫻花祭：市民 測試市民 集滿了印章/.test(x.title)), '隔天的報紙報了這件事');
    // 節慶結束之後不能換、進度到明年是新的
    const w3 = mk({ day: day(1, 4, 11), coin: 500, dist: 'alley', loc: 0, _save: w.saveData() });
    t.eq(w3.N.fair.redeem('sakura').err, '櫻花祭已經結束了', '節慶結束之後不能兌換');
    t.eq(w3.N.fair.state('sakura'), null, '節慶結束之後沒有進行中的進度');
    const w4 = mk({ day: day(2, 3, 21), coin: 500, dist: 'alley', loc: 0, _save: w.saveData() });
    t.eq([w4.N.fair.state('sakura').key, w4.N.fair.state('sakura').stamps, w4.N.fair.state('sakura').redeemed], ['sakura.2', 0, false], '明年的櫻花祭是全新的集章卡');
    // 季節市集：四個章
    const ws = mk({ day: day(1, 4, 12), coin: 500, dist: 'core', loc: 0 });
    ws.N.fair.buy('springfair', 'post', 1); ws.N.fair.visit('springfair', 'walk');
    ws.nextDay();
    ws.N.fair.buy('springfair', 'post', 1); ws.N.fair.visit('springfair', 'walk');
    const rs = ws.N.fair.redeem('springfair');
    t.eq([rs.ok, rs.item, ws.W.snap().items.some((x) => x.id === 'fest.springfair.keep.1' && x.rare === '季節限定')], [true, '春日紀念印章', true], '季節市集集滿四個章換季節紀念印章');
    t.eq(J(ws.L.coll.get('fest.springfair.keep.1')).cat, '印章', '季節紀念品在圖鑑的「印章」分類');
  }

  t.section('聖誕節完整流程與倒數日曆');
  {
    const d1 = day(1, 12, 1);
    const w = mk({ day: d1, coin: 3000, dist: 'alley', loc: '我的家', mini: (ww) => ({ load: () => Promise.reject(new Error('沒有')) }) });
    const F = w.N.fair;
    t.ok(w.W.snap().atHome, '人在家裡');
    t.eq(w.heard['fest.start'].map((x) => x.id), ['xmas'], '12月1日 發 fest.start（聖誕節）');
    t.eq(F.list().map((x) => [x.id, x.why]), [['xmas', ''], ['winterfair', '']], '聖誕節是全城的，在家也能參加');
    const steps = () => F.state('xmas').steps.map((x) => (x[1] ? 1 : 0)).join('');
    t.eq(F.state('xmas').steps.map((x) => x[0]), ['節慶公告發布', '商店換上限定裝飾', '城市中心大型聖誕樹出現', '聖誕市集開放', '購買裝飾品', '布置自己的住宅', '製作甜品及禮物', '參加城市活動', '收集紀念品', '節慶相冊保存'], '聖誕節十個步驟照規格 15.2');
    t.eq(steps(), '1100000000', '一開始：公告與限定裝飾已經成立');
    // 倒數日曆
    let a = F.advent();
    t.eq([a.ok, a.win.n, a.win.gift], [true, 1, null], '打開第 1 格');
    t.eq(F.advent().err, '今天這一格開過了', '同一天不能再開');
    t.eq(F.state('xmas').stamps, 1, '開倒數日曆也蓋一個章');
    // 打開市集（畫面）才算逛過
    w.W.ui.open('fest.stall', { arg: { fest: 'xmas' } });
    t.eq(sheetName(w), 'fair', '指定節慶直接開攤位畫面');
    w.ui.closeAll();
    t.eq(steps(), '1101000000', '打開市集之後「聖誕市集開放」成立');
    t.eq(F.visit('xmas', 'tree', 'gold').ok, true, '到大聖誕樹掛一顆金色彩球');
    t.eq(w.W.store('news.fest').get().f['xmas.1'].pk.tree, 'gold', '記下選的顏色');
    t.eq(F.buy('xmas', 'tree', 1).ok && F.buy('xmas', 'ball', 3).ok && F.buy('xmas', 'lights', 1).ok, true, '買聖誕樹、彩球、燈串');
    t.eq(steps(), '1111100001', '看樹、買裝飾、拍照之後');
    // 布置
    const inv0 = J(w.W.snap().inv);
    let r = w.N.home.place('nfest.xmas.tree', 1, '');
    t.eq([r.ok, w.W.snap().inv['nfest.xmas.tree'] || 0], [true, 0], '把聖誕樹擺到客廳：從背包拿出來');
    r = w.N.home.place('nfest.xmas.ball', 2, 'gold');
    t.eq([r.ok, w.W.snap().inv['nfest.xmas.ball']], [true, 1], '擺兩顆金色彩球');
    t.eq(J(w.N.home.list()), [{ id: 'nfest.xmas.tree', n: '聖誕樹', count: 1, tone: '' }, { id: 'nfest.xmas.ball', n: '彩球', count: 2, tone: 'gold' }], '家裡擺著的清單');
    t.eq(w.N.home.place('nfest.xmas.ball', 5, '').err, '背包裡的彩球不夠', '背包不夠不能擺');
    t.eq(w.N.home.place('nfest.xmas.cocoa', 1, '').err, '這樣東西不能布置', '點心不能布置');
    t.eq(w.N.home.place('nope', 1, '').ok, false, '沒有這樣東西');
    t.eq(steps(), '1111110001', '「布置自己的住宅」成立');
    // 場景擴充：客廳多了節慶裝飾
    const deco = w.W.decorOf('home.rooms', 'living', w.W.snap());
    t.eq(deco.map((o) => [o.code, o.name, o.sprite, o.tone]), [['FS-HD-' + ('00' + (Object.keys(w.N.T.goods).filter((id) => w.N.T.goods[id].type === 'd').indexOf('nfest.xmas.tree') + 1)).slice(-3), '聖誕樹', 'tree', ''], ['FS-HD-' + ('00' + (Object.keys(w.N.T.goods).filter((id) => w.N.T.goods[id].type === 'd').indexOf('nfest.xmas.ball') + 1)).slice(-3), '彩球 ×2', 'misc', 'gold']], '客廳的場景多了聖誕樹和彩球（代號、名稱、圖樣、顏色）');
    t.ok(deco.every((o) => /^FS-HD-\d{3}$/.test(o.code) && w.W.SPRITES.indexOf(o.sprite) >= 0 && typeof o.card === 'function' && typeof o.move === 'function'), '場景物件的代號、圖樣合規，可以點、可以搬');
    t.eq(w.W.decorOf('home.rooms', 'bedroom', w.W.snap()).length, 0, '只擺在客廳');
    deco[0].move(5, 7, 1);
    t.eq(w.W.decorOf('home.rooms', 'living', w.W.snap())[0].x, 5, '搬動之後位置有記住');
    deco[0].card();
    t.eq(sheetName(w), 'homedecor', '點場景裡的裝飾會開「節慶布置」');
    w.ui.closeAll();
    // 寫卡片（製作）、問答（城市活動）
    t.eq(F.write('xmas', 'card', 0, 1).ok, true, '寫一張聖誕卡');
    const q = F.quizStart('xmas'); F.quizFinish('xmas', 'quiz', q.qs.map((x) => x[2]));
    t.eq(steps(), '1111111101', '製作、參加活動成立，只差收集紀念品');
    t.eq(F.state('xmas').stamps, 5, '今天五個章：倒數日曆、大聖誕樹、市集、卡片、問答');
    t.ok(!w.L.coll.has('fest.xmas.album.1'), '還沒全部完成，沒有相冊');
    t.eq(F.redeem('xmas').ok, true, '換紀念雪花球');
    t.eq(steps(), '1111111111', '十個步驟全部完成');
    t.ok(w.L.coll.has('fest.xmas.album.1'), '全部完成：拿到「冬季紀念相冊」');
    t.eq(J(w.L.coll.get('fest.xmas.album.1')).n, '冬季紀念相冊', '相冊的名稱照規格');
    // 睡醒：家裡有布置，心情 +2（每天一次）
    const n0 = w.applied.filter((x) => x.src === 'news.home' && x.fx.mood === 2).length;
    w.nextDay();
    t.eq(w.applied.filter((x) => x.src === 'news.home' && x.fx.mood === 2).length, n0 + 1, '睡醒：家裡有聖誕布置，心情 +2');
    w.fire('day'); w.fire('load');
    t.eq(w.applied.filter((x) => x.src === 'news.home' && x.fx.mood === 2).length, n0 + 1, '同一天不會加第二次');
    // 倒數日曆第二天
    a = F.advent();
    t.eq([a.ok, a.win.n], [true, 2], '隔天開第 2 格');
    // 第 6 格有圖鑑紀念；跳過的格子不能補開
    const w6 = mk({ day: d1 + 5, coin: 100, dist: 'core', loc: 0, _save: w.saveData() });
    const a6 = w6.N.fair.advent();
    t.eq([a6.ok, a6.win.n, a6.win.gift[0]], [true, 6, '倒數日曆・第 6 格的雪花貼紙'], '第 6 格有一件圖鑑紀念');
    t.ok(w6.L.coll.has('fest.xmas.adv6'), '第 6 格的紀念記進圖鑑');
    t.eq(w6.W.store('news.fest').get().f['xmas.1'].av, 1 | 2 | 32, '只開了第 1、2、6 格：中間跳過的沒有補開');
    for (let n = 1; n <= 26; n++) { const x = R.advent(n); if (!x || !x.text) t.ok(false, '倒數日曆第 ' + n + ' 格沒有內容'); }
    t.eq([R.advent(0), R.advent(27)], [null, null], '倒數日曆只有 26 格');
    // 收回裝飾：東西回背包，不會變多也不會不見
    const wt = mk({ day: d1 + 1, coin: 100, dist: 'alley', loc: '我的家', _save: w.saveData() });
    r = wt.N.home.take('nfest.xmas.ball');
    t.eq([r.ok, wt.W.snap().inv['nfest.xmas.ball']], [true, 3], '收回彩球：兩顆回到背包（原本買三顆）');
    r = wt.N.home.take('nfest.xmas.tree');
    t.eq(JSON.stringify(Object.keys(wt.W.snap().inv).sort().map((k) => [k, wt.W.snap().inv[k]])), JSON.stringify(Object.keys(inv0).sort().map((k) => [k, inv0[k]])), '全部收回之後，背包跟布置前一模一樣');
    t.eq(wt.N.home.take('nfest.xmas.tree').err, '家裡沒有擺這樣東西', '沒擺的不能收');
    t.eq(wt.W.decorOf('home.rooms', 'living', wt.W.snap()).length, 0, '場景裡的裝飾也不見了');
    wt.nextDay();
    t.eq(wt.applied.filter((x) => x.src === 'news.home' && x.fx.mood === 2).length, 0, '收起來之後睡醒就沒有布置的加成（只有擺著才有）');
    // 不在家不能布置
    const wo = mk({ day: d1 + 1, coin: 100, dist: 'core', loc: 0, _save: w.saveData() });
    t.eq([wo.N.home.place('nfest.xmas.ball', 1, '').err, wo.N.home.take('nfest.xmas.tree').err], ['回到家才能布置', '回到家才能收'], '不在家不能擺也不能收');
    // 聖誕節過後：家裡的聖誕裝飾不再加心情（冬季市集的裝飾才算冬季）
    const wa = mk({ day: day(1, 12, 27), dist: 'alley', loc: '我的家', _save: w.saveData() });
    wa.nextDay();
    t.eq(wa.applied.filter((x) => x.src === 'news.home' && x.fx.mood === 2).length, 0, '聖誕節結束之後，聖誕裝飾不再加心情');
    // 節慶期間，場所門口多一件節慶擺設
    w.W.venue = ((orig) => (id) => (id === 'test.cafe' ? { id: 'test.cafe', dist: 'core', near: ['Sky Garden'], rooms: [['main', '大廳']] } : orig(id)))(w.W.venue);
    const vd = w.W.decorOf('test.cafe', 'main', w.W.snap());
    t.eq(vd.map((o) => [o.code, o.name, o.sprite]), [['FS-NW-910', '聖誕花環', 'sign']], '聖誕節期間，場所的第一個房間多一件「聖誕花環」');
    t.eq(w.W.decorOf('test.cafe', 'back', w.W.snap()).length, 0, '其他房間沒有');
    vd[0].card();
    t.eq([sheetName(w), w.ui.title()], ['fest', '聖誕節'], '點節慶擺設會開節慶說明');
    w.ui.closeAll();
    t.eq(w.warns, [], '整段沒有警告');
  }

  t.section('攤位：限定小遊戲');
  {
    // 有小遊戲：替身照 kit 的約定——自己結算費用與獎勵，結束時呼叫 onDone 一次
    const opened = [];
    const mini = (ww) => ({
      load: (name) => (name === 'arcade' ? Promise.resolve({ modes: { ring: {}, capsule: {} }, open: (o) => { opened.push(o); const fx = Object.assign({ min: o.min }, o.reward(ww.score)); const r = ww.W.pay(o.cost.coin, o.memo, fx, 'mini.arcade'); o.onDone(r.ok ? { ok: true, score: ww.score } : { ok: false }); return { close() {} }; } }) : Promise.reject(new Error('沒有這個小遊戲：' + name)))
    });
    const d = day(2, 1, 2);
    const w = mk({ day: d, coin: 500, dist: 'alley', loc: 0, mini });
    w.score = 80;
    w.W.ui.open('fest.stall', { arg: { fest: 'newyear' } });
    await w.flush(); await w.flush();
    t.eq(row(w, '套圈圈攤').right, '可蓋章', '小遊戲檔案在：攤位可以參加');
    kEl(w, 'stall.ring').click();
    t.eq(sheetName(w), 'ministall', '開小遊戲攤位的說明');
    t.ok(/30 NC/.test(w.ui.text()) && /15 分鐘/.test(w.ui.text()) && /新年達摩擺飾/.test(w.ui.text()) && /60 分以上/.test(w.ui.text()), '說明寫出費用、時間、限定收藏與條件');
    const c0 = coin(w), m0 = w.W.snap().min;
    t.eq(kEl(w, 'mini.go').disabled, false, '開始按鈕可以按');
    kEl(w, 'mini.go').click();
    await w.flush(); await w.flush();
    t.eq(opened.length, 1, '小遊戲被打開一次');
    t.eq([opened[0].mode, opened[0].cost.coin, opened[0].min, opened[0].where, typeof opened[0].reward, typeof opened[0].onDone], ['ring', 30, 15, '新年祭典・套圈圈攤', 'function', 'function'], '交給小遊戲的參數：模式、費用、時間、地點、獎勵、完成回呼');
    t.eq(J(opened[0].reward(80)), { mood: 4 }, '60 分以上的獎勵是心情 +4');
    t.eq(J(opened[0].reward(20)), { mood: 2 }, '低分的獎勵是心情 +2');
    t.eq([c0 - coin(w), w.W.snap().min - m0], [30, 15], '費用與時間由小遊戲結算一次');
    t.ok(w.L.coll.has('fest.newyear.ring'), '80 分：拿到限定收藏「新年達摩擺飾」');
    t.eq(w.N.fair.state('newyear').today, ['ring'], '蓋一個章');
    t.ok(/玩完了，80 分/.test(w.ui.text()) && /新年達摩擺飾/.test(w.ui.text()), '畫面上有結果');
    // 再玩一次：照樣付費，但不會再蓋章、不會重複給收藏
    kEl(w, 'mini.go').click();
    await w.flush(); await w.flush();
    t.eq([opened.length, c0 - coin(w), w.N.fair.state('newyear').stamps], [2, 60, 1], '同一天再玩：再付一次費用，章不會多');
    // 低分沒有收藏
    const w2 = mk({ day: d, coin: 500, dist: 'alley', loc: 0, mini });
    w2.score = 40;
    t.eq(J(w2.N.T.miniDone('newyear', 'ring', 40)), { stamp: true, prize: false }, '40 分：有章、沒有限定收藏');
    t.ok(!w2.L.coll.has('fest.newyear.ring'), '低分沒有記進圖鑑');
    // 沒有那個小遊戲的檔案：開發中、不能按
    const w3 = mk({ day: day(1, 12, 3), coin: 500, dist: 'core', loc: 0, mini });
    w3.W.ui.open('fest.stall', { arg: { fest: 'xmas' } });
    await w3.flush(); await w3.flush();
    t.eq([row(w3, '薑餅屋工作台').right, row(w3, '熱可可機').right, row(w3, '雪球套圈圈').right], ['開發中', '開發中', '可蓋章'], '檔案不在的小遊戲標「開發中」，在的可以玩');
    kEl(w3, 'stall.ginger').click();
    t.ok(kEl(w3, 'mini.go').disabled && /開發中/.test(kEl(w3, 'mini.go').textContent), '開發中的小遊戲：按鈕鎖住並標示');
    const before = w3.applied.length;
    t.eq(kEl(w3, 'mini.go').click(), false, '鎖住的按鈕按了沒反應');
    t.eq(w3.applied.length, before, '沒有任何結算');
    w3.ui.closeAll();
    // 完全沒有 NeonMini
    const w4 = mk({ day: day(1, 12, 3), coin: 500, dist: 'core', loc: 0 });
    w4.W.ui.open('fest.stall', { arg: { fest: 'xmas' } });
    t.eq(w4.ui.rows().filter((r) => r.right === '開發中').length, 3, '沒有 NeonMini：三個小遊戲攤位都標「開發中」');
    kEl(w4, 'stall.ring').click();
    t.ok(kEl(w4, 'mini.go').disabled, '沒有 NeonMini：開始按鈕鎖住');
    w4.ui.closeAll();
    // 小遊戲開不起來（open 回傳 null）
    const w5 = mk({ day: d, coin: 500, dist: 'alley', loc: 0, mini: () => ({ load: () => Promise.resolve({ modes: { ring: {} }, open: () => null }) }) });
    w5.W.ui.open('fest.stall', { arg: { fest: 'newyear', stall: 'ring' } });
    await w5.flush(); await w5.flush();
    t.eq(sheetName(w5), 'ministall', 'arg.stall 可以直接開到那個攤位');
    kEl(w5, 'mini.go').click();
    await w5.flush(); await w5.flush();
    t.ok(/小遊戲現在打不開/.test(w5.ui.text()), '小遊戲打不開時有說明');
    t.eq([w5.applied.length, w5.N.fair.state('newyear').stamps], [0, 0], '打不開：沒有扣錢、沒有蓋章');
    t.eq([w.warns, w3.warns, w4.warns], [[], [], []], '沒有警告');
  }

  // ───────────────────────── 畫面（假 DOM，真的點） ─────────────────────────
  t.section('畫面：新霓日報');
  {
    const w = mk({ coin: 100, min: 480 });
    t.ok(w.W.ui.open('news.open', {}), 'news.open 打得開');
    t.eq([sheetName(w), w.ui.title()], ['news', '新霓日報'], '標題');
    const paper = w.N.today();
    t.eq(w.ui.rows().filter((r) => r.el.getAttribute('data-k') && /^news\.\d+$/.test(r.el.getAttribute('data-k'))).length, paper.length, '每一則新聞一列（' + paper.length + ' 則）');
    t.eq(w.apps.find((a) => a.id === 'news').badge(), paper.length, 'badge＝未讀則數');
    const ev = paper.find((x) => x.type === 'event');
    t.ok(row(w, ev.title).sub.indexOf('影響：' + ev.fx.text) >= 0 && row(w, ev.title).right === '有影響', '世界事件那一列寫出影響');
    w.ui.click(ev.title);
    t.eq(sheetName(w), 'article', '點進去是全文');
    t.ok(w.ui.text().indexOf(ev.body) >= 0 && w.ui.text().indexOf(ev.fx.text) >= 0 && w.ui.text().indexOf('期限：' + ev.fx.until) >= 0 && /現在生效中/.test(w.ui.text()), '全文有內文、實際影響、期限、是否生效');
    t.eq(w.apps.find((a) => a.id === 'news').badge(), paper.length - 1, '看過一則，未讀少一');
    w.ui.click('收進剪報');
    t.ok(/收進剪報了/.test(w.ui.text()) && kEl(w, 'clip').disabled, '收進剪報，按鈕鎖住');
    w.ui.close();
    t.eq(sheetName(w), 'news', '返回報紙');
    t.eq(row(w, ev.title).right, '有影響', '回到列表');
    // 分類
    w.ui.click('有影響 ');
    t.eq(w.ui.rows().filter((r) => /^news\./.test(r.el.getAttribute('data-k') || '') && r.el.getAttribute('data-k') !== 'news.read').length, paper.filter((x) => x.fx).length, '「有影響」只列出真的改數值的新聞');
    w.ui.click('全部 ');
    // 讀完整份
    const s0 = w.W.snap();
    w.ui.click('坐下來把報紙讀完');
    const s1 = w.W.snap();
    t.eq([s1.min - s0.min, w.applied[w.applied.length - 1].fx], [10, { min: 10, mood: 2 }], '讀完整份：10 分鐘、心情 +2');
    t.eq(w.heard['news.read'].length, 1, '發 news.read');
    t.ok(kEl(w, 'news.read').disabled && /今天的報紙讀完了/.test(kEl(w, 'news.read').textContent), '讀完之後按鈕鎖住');
    t.eq(w.N.T.readPaper().err, '今天的報紙已經讀完了', '同一天不能再讀一次拿心情');
    t.eq(w.apps.find((a) => a.id === 'news').badge(), 0, '全部讀完 badge 是 0');
    // 剪報
    w.ui.click('我的剪報');
    t.eq(sheetName(w), 'clips', '剪報畫面');
    t.ok(w.ui.text().indexOf(ev.title.slice(0, 40)) >= 0, '剪報裡有剛才收的那一則');
    w.ui.click('再讀一次');
    t.ok(sheetName(w) === 'article' && w.ui.text().indexOf(ev.body) >= 0, '剪報可以再讀一次');
    w.ui.close();
    w.ui.click('從剪報拿掉');
    t.ok(/還沒有剪報/.test(w.ui.text()), '可以從剪報拿掉');
    w.ui.closeAll();
    // 重新整理：已讀、讀完的紀錄還在
    const w2 = reload(w);
    t.eq(w2.apps.find((a) => a.id === 'news').badge(), 0, '重新整理後已讀的紀錄還在');
    t.eq(w2.N.T.readPaper().ok, false, '重新整理後也不能再讀一次');
    // 隔天：新的報紙、可以翻回昨天
    w2.nextDay();
    w2.W.ui.open('news.open', {});
    t.ok(w2.apps.find((a) => a.id === 'news').badge() >= 8, '隔天是新的一份，全部未讀');
    t.ok(!!w2.ui.buttons().find((b) => b.textContent === '昨天'), '有「昨天」可以翻');
    w2.ui.click('昨天');
    t.ok(/過期的報紙/.test(w2.ui.text()) && !kEl(w2, 'news.read'), '昨天的報紙不能再「讀完」拿心情');
    const old = w2.N.paper(1).find((x) => x.type === 'event' && /只有/.test(x.fx.until));
    if (old) { w2.ui.click(old.title); t.ok(/已經結束，數值回到平常/.test(w2.ui.text()), '過期的影響標示已經結束'); w2.ui.close(); }
    w2.ui.closeAll();
    // 精力耗盡之類不影響；時間太晚不能讀
    const w3 = mk({ min: 1435 });
    w3.W.ui.open('news.open', {});
    t.ok(kEl(w3, 'news.read').disabled, '快午夜了沒有 10 分鐘：讀報按鈕鎖住並說原因');
    w3.ui.closeAll();
    // 剪報上限
    const w4 = mk({});
    let added = 0;
    for (let d = 1; d <= 4; d++) { w4.W.ui.open('news.open', {}); const p = w4.N.today(); for (const it of p) { w4.ui.click(it.title); if (kEl(w4, 'clip') && !kEl(w4, 'clip').disabled) { w4.ui.click('收進剪報'); if (/收進剪報了/.test(w4.ui.text())) added++; } w4.ui.close(); } w4.ui.closeAll(); w4.nextDay(); }
    t.eq([added, w4.W.store('news').get().clip.length], [30, 30], '剪報最多 30 則');
    t.eq([w.warns, w2.warns, w4.warns], [[], [], []], '沒有警告');
  }

  t.section('畫面：天氣');
  {
    const w = mk({ day: 40 });
    t.ok(w.W.ui.open('wx.open', {}), 'wx.open 打得開');
    const top = w.ui.top(), fc = w.N.forecast(5);
    t.eq(sheetName(w), 'wx', '天氣畫面');
    t.ok(w.ui.text().indexOf('今天 · ' + fc[0].n) >= 0 && w.ui.text().indexOf(fc[0].lo + '°–' + fc[0].hi + '°') >= 0, '今天的天氣與氣溫');
    t.eq(top.querySelectorAll('[data-k="fc"]').length, 5, '未來五天各一列');
    t.ok(fc.slice(1).every((x) => w.ui.text().indexOf(R.mdw(x.day)) >= 0 && w.ui.text().indexOf(x.n + ' ' + x.lo + '°–' + x.hi + '°') >= 0), '每一列是那天的預報');
    t.ok(/未來五天預報/.test(w.ui.text()) && /是氣象預報，實際天氣以當天早上為準/.test(w.ui.text()), '有註明是預報');
    t.ok(/<svg/.test(top.querySelector('.nnw-chart').innerHTML) && /polyline/.test(top.querySelector('.nnw-chart').innerHTML), '氣溫圖是程式畫的');
    t.ok(/這一季/.test(w.ui.text()) && /櫻色都市/.test(w.ui.text()), '有這一季的說明');
    w.ui.click('逛春日市集');
    t.eq(sheetName(w), 'fair', '可以從天氣畫面去季節市集');
    w.ui.closeAll();
    t.eq(w.applied.length, 0, '看天氣不會有任何結算');
  }

  t.section('畫面：行事曆');
  {
    const w = mk({ day: 20, min: 480, bday: [4, 28] });
    t.ok(w.W.ui.open('cal.open', {}), 'cal.open 打得開');
    const top = () => w.ui.top();
    t.eq(sheetName(w), 'cal', '行事曆畫面');
    t.eq(top().querySelectorAll('.nnw-day').length, 30, '四月有 30 格');
    t.eq(top().querySelectorAll('.nnw-day[disabled]').length, 6, '4月1日–6日 在日曆開始之前，不能點');
    t.eq(top().querySelectorAll('.nnw-day.today').length, 1, '今天有標記');
    t.eq(top().querySelector('.nnw-day.today').getAttribute('data-day'), '20', '今天是第 20 天');
    t.eq(top().querySelectorAll('.nnw-day.fest').length, 4 + 16, '櫻花祭 4 天（7–10 日）＋春日花展 16 天（15–30 日）有節慶標記');
    t.ok(/你的生日/.test(top().querySelector('.nnw-day[data-day="' + day(1, 4, 28) + '"]').getAttribute('aria-label')), '生日那天有標記');
    t.eq(top().querySelectorAll('.nnw-blank').length, R.wd(day(1, 4, 1)), '月初前面的空格數＝1 日是星期幾');
    t.ok(/春日花展（第 \d+ 天，共 26 天）/.test(w.ui.text()), '今天進行中的節慶列在下面');
    // 新增行程
    w.ui.click('在這一天新增行程');
    t.eq(sheetName(w), 'caladd', '新增行程畫面');
    w.ui.click('上班');
    const inp = kEl(w, 'cal.name'); inp.value = '咖啡館早班'; inp.dispatchEvent({ type: 'input' });
    const t0 = kEl(w, 'cal.time').textContent;
    kEl(w, 'cal.h+').click(); kEl(w, 'cal.m+').click();
    t.eq(R.parseHm(kEl(w, 'cal.time').textContent) - R.parseHm(t0), 70, '時間按鈕：+1 小時、+10 分');
    w.ui.click('2 小時'); w.ui.click('舊巷'); w.ui.click('薄荷咖啡館'); w.ui.click('提前 10 分');
    t.ok(!!kEl(w, 'cal.check.ok'), '存之前有檢查（沒有衝突）');
    t.eq(kEl(w, 'cal.name').value, '咖啡館早班', '換選項之後名稱還在');
    w.ui.click('存進行事曆');
    t.eq(sheetName(w), 'cal', '存好回到月曆');
    t.ok(/已經記進行事曆/.test(w.ui.text()), '有成功的訊息');
    const e = w.N.cal.list(20)[0];
    t.eq([e.n, e.kind, e.dur, e.dist, e.where, e.lead, e.src, e.hm], ['咖啡館早班', '上班', 120, 'alley', '薄荷咖啡館', 10, 'me', kEl(w, 'cal.e') ? e.hm : ''], '存進去的內容跟選的一樣');
    t.eq(top().querySelector('.nnw-day.today em').innerHTML, '<u></u>', '月曆上今天多了一個點');
    // 再加一筆重疊的：會警告，但還是可以存
    w.ui.click('在這一天新增行程');
    kEl(w, 'cal.h+').click(); kEl(w, 'cal.m+').click();
    t.ok(!!kEl(w, 'cal.check.warn') && /時間重疊：.*咖啡館早班/.test(w.ui.text()), '跟剛才那筆重疊：有警告');
    w.ui.click('存進行事曆');
    t.eq(w.N.cal.list(20).length, 2, '有衝突也可以照樣存');
    // 看一筆、標記完成、刪除
    w.ui.click('咖啡館早班');
    t.eq(sheetName(w), 'entry', '行程內容畫面');
    t.ok(/舊巷・薄荷咖啡館/.test(w.ui.text()) && /提前 10 分鐘提醒/.test(w.ui.text()) && /自己排的/.test(w.ui.text()), '內容有地點、提醒、來源');
    t.ok(/導航 · 開發中/.test(w.ui.text()) && w.ui.buttons().find((b) => /導航/.test(b.textContent)).disabled, '沒有導航系統：導航按鈕鎖住並標「開發中」');
    w.ui.click('標記為完成');
    t.ok(/已經完成/.test(w.ui.text()) && !kEl(w, 'cal.done'), '標記完成');
    w.ui.click('刪除這筆行程');
    t.eq([sheetName(w), w.N.cal.list(20).length], ['cal', 1], '刪除後回到月曆，少一筆');
    // 其他系統登記的不能在這裡刪
    w.N.cal.add({ day: 20, hm: '20:00', n: '社團練習', src: 'club', key: 'club.20', kind: '聚會' });
    w.ui.closeAll(); w.W.ui.open('cal.open', {});
    w.ui.click('社團練習');
    t.ok(!kEl(w, 'cal.del') && /這筆是「社團」登記的/.test(w.ui.text()), '其他系統登記的行程沒有刪除鈕，並說明要去哪裡調整');
    w.ui.close();
    // 換月份
    kEl(w, 'cal.next').click();
    t.ok(/市民元年 5 月/.test(kEl(w, 'cal.month').textContent) && top().querySelectorAll('.nnw-day').length === 31, '下個月：五月 31 天');
    t.eq(top().querySelectorAll('.nnw-day.fest').length, 10, '五月 1–10 日是春日花展');
    kEl(w, 'cal.prev').click(); kEl(w, 'cal.prev').click();
    t.ok(/市民元年 4 月/.test(kEl(w, 'cal.month').textContent) && kEl(w, 'cal.prev').disabled, '日曆從四月開始，不能再往前');
    // 點別天、過去的日子不能加
    top().querySelector('.nnw-day[data-day="' + day(1, 4, 10) + '"]').click();
    t.ok(/4月10日/.test(kEl(w, 'cal.sel').textContent) && kEl(w, 'cal.add').disabled, '過去的日子不能新增行程');
    top().querySelector('.nnw-day[data-day="22"]').click();
    t.ok(/預報：/.test(w.ui.text()), '五天內的日子顯示預報');
    kEl(w, 'cal.today').click();
    t.ok(/今天/.test(kEl(w, 'cal.sel').textContent), '回到今天');
    w.ui.closeAll();
    // 節慶說明 → 記到行事曆
    w.W.ui.open('fest.info', { arg: { fest: 'anniv' } });
    w.ui.click('記到行事曆');
    t.ok(w.N.cal.has('fest.anniv.1') && /記好了/.test(w.ui.text()), '還沒開始的節慶可以記到行事曆');
    t.eq(w.N.cal.list(day(1, 6, 18)).map((x) => [x.n, x.kind, x.src]), [['新霓市週年慶開始', '節慶', 'news']], '行事曆上是節慶開始那一天');
    w.ui.click('已經記在行事曆');
    t.ok(!w.N.cal.has('fest.anniv.1'), '再按一次拿掉');
    w.ui.closeAll();
    // 重新整理：行程還在
    const w2 = reload(w);
    t.eq(w2.N.cal.list(20).map((x) => x.n).sort(), ['社團練習', w.N.cal.list(20).find((x) => x.src === 'me').n].sort(), '重新整理之後行程還在');
    // 有導航系統時
    w2.window.NeonTransit = { open: { nav: () => { w2.nav = 'nav'; }, place: (d, i) => { w2.nav = d + ':' + i; } } };
    w2.N.cal.add({ day: 20, hm: '21:00', n: '看展', dist: 'core', where: '霓光設計館' });
    w2.W.ui.open('cal.open', {});
    w2.ui.click('看展'); w2.ui.click('打開導航');
    t.eq(w2.nav, 'core:' + w2.H.dists().find((x) => x.k === 'core').locs.findIndex((l) => l.n === '霓光設計館'), '有導航系統：直接開到那個地點');
    w2.ui.closeAll();
    t.eq([w.applied.length, w.warns, w2.warns], [0, [], []], '行事曆的操作沒有任何結算，也沒有警告');
  }

  t.section('畫面：節慶說明與攤位');
  {
    const w = mk({ coin: 600, dist: 'alley', loc: 0 });
    t.ok(w.W.ui.open('fest.info', {}), 'fest.info 打得開');
    t.eq([sheetName(w), w.ui.title()], ['fest', '櫻花祭'], '沒指定：顯示進行中的節慶');
    t.ok(/進行中・第 19 天/.test(w.ui.text()) && /共 22 天，含今天還剩 4 天/.test(w.ui.text()), '倒數：第幾天、還剩幾天');
    t.ok(/攝影經驗 \+10%/.test(w.ui.text()) && /現在生效中/.test(w.ui.text()), '節慶的實際影響');
    t.eq(w.ui.top().querySelectorAll('.nnw-step').length, 5, '活動清單五項');
    t.eq(w.ui.top().querySelectorAll('.nnw-step.on').length, 0, '一開始都還沒做');
    t.ok(kEl(w, 'fest.redeem').disabled && /還差 5 個/.test(kEl(w, 'fest.redeem').textContent), '印章不夠：兌換鈕鎖住並說還差幾個');
    t.ok(/限定收藏 0／\d+/.test(w.ui.text()), '限定收藏的進度');
    // 逛攤位
    w.ui.click('逛櫻花祭的攤位');
    t.eq(sheetName(w), 'fair', '攤位畫面');
    t.eq(w.ui.rows().filter((r) => /^stall\./.test(r.el.getAttribute('data-k') || '')).map((r) => r.title), ['櫻花市集', '賞花', '櫻花攝影點', '春日風箏', '花季問答'], '五個攤位');
    t.eq(w.ui.rows().filter((r) => r.el.getAttribute('data-kind') === 'mini').map((r) => r.right), ['開發中', '開發中'], '小遊戲還沒有：標「開發中」');
    // 買東西（真的點）
    kEl(w, 'stall.shop').click();
    t.eq(sheetName(w), 'festshop', '商品攤');
    t.eq(w.ui.rows().length, 7, '七樣商品');
    kEl(w, 'goods.dango').click();
    t.eq(sheetName(w), 'festbuy', '確認購買的畫面');
    t.ok(/你有/.test(w.ui.text()) && /要付/.test(w.ui.text()) && /會得到/.test(w.ui.text()) && /飽食 \+8、心情 \+5/.test(w.ui.text()), '確認畫面寫出：你有、要付、會得到、吃掉的效果');
    w.ui.click('2 個');
    const c0 = coin(w), unit = w.N.fair.goods('sakura').find((g) => g.key === 'dango').price;
    t.ok(new RegExp('付 ' + unit * 2 + ' NC 買下').test(kEl(w, 'buy.go').textContent), '按鈕上是總價');
    kEl(w, 'buy.go').click();
    t.eq([c0 - coin(w), w.W.snap().inv['nfest.sakura.dango']], [unit * 2, 2], '按下去：扣款、進背包');
    t.ok(/買好了：櫻花甜品 ×2/.test(w.ui.text()) && /集章卡多了一個章/.test(w.ui.text()), '有結果訊息');
    w.ui.close(); w.ui.close();
    t.eq(sheetName(w), 'fair', '回到攤位');
    t.eq(row(w, '櫻花市集').right, '今天蓋過章', '商品攤標示今天蓋過章');
    t.ok(/集章卡 1／5/.test(w.ui.text()), '集章卡 1／5');
    // 賞花
    kEl(w, 'stall.view').click();
    t.eq(sheetName(w), 'visit', '打卡畫面');
    const m0 = w.W.snap().min;
    kEl(w, 'visit.go').click();
    t.eq(w.W.snap().min - m0, 30, '花 30 分鐘');
    t.ok(/<svg/.test(w.ui.top().querySelector('.nnw-photo').innerHTML) && /收進相簿了/.test(w.ui.text()), '結果有一張程式畫的照片，並收進相簿');
    w.ui.close();
    kEl(w, 'stall.view').click();
    t.ok(kEl(w, 'visit.go').disabled && /今天來過了/.test(kEl(w, 'visit.go').textContent), '今天來過：按鈕鎖住');
    w.ui.close();
    // 問答（真的點）
    kEl(w, 'stall.quiz').click();
    t.eq(sheetName(w), 'quiz', '問答畫面');
    const c1 = coin(w);
    kEl(w, 'quiz.go').click();
    t.eq(c1 - coin(w), 10, '開始：付報名費');
    for (let i = 0; i < 3; i++) {
      t.ok(new RegExp('第 ' + (i + 1) + ' 題／共 3 題').test(kEl(w, 'quiz.no').textContent), '第 ' + (i + 1) + ' 題');
      const opts = w.ui.top().querySelectorAll('[data-k="quiz.opt"]');
      t.eq(opts.length, 3, '三個選項');
      opts.find((o) => o.getAttribute('data-ok') === '1').click();
    }
    t.ok(/答對 3／3 題/.test(w.ui.text()) && /集章卡蓋了一個章/.test(w.ui.text()) && /問答滿分章/.test(w.ui.text()), '結果：三題全對、蓋章、滿分章');
    t.eq(w.ui.top().querySelectorAll('.nnw-line').length >= 4, true, '結果列出每一題與正確答案');
    w.ui.close();
    t.eq(row(w, '花季問答').right, '今天蓋過章', '問答標示今天蓋過章');
    kEl(w, 'stall.quiz').click();
    t.ok(kEl(w, 'quiz.go').disabled && /今天答過了：答對 3 題/.test(w.ui.text()), '今天答過了：不能再開始');
    w.ui.closeAll();
    // 中途離開：算已經答的
    const w2 = mk({ coin: 600, dist: 'alley', loc: 0 });
    w2.W.ui.open('fest.stall', { arg: { fest: 'sakura', stall: 'quiz' } });
    kEl(w2, 'quiz.go').click();
    w2.ui.top().querySelectorAll('[data-k="quiz.opt"]').find((o) => o.getAttribute('data-ok') === '1').click();
    w2.ui.close();
    t.eq(w2.W.store('news.fest').get().f['sakura.1'].q, [1, 1], '答了一題就離開：以答對一題結算，今天的機會用掉了');
    w2.ui.closeAll();
    // 節慶說明反映進度
    w.W.ui.open('fest.info', { arg: 'sakura' });
    t.eq(w.ui.top().querySelectorAll('.nnw-step.on').length, 4, '活動清單打勾四項（逛、買、活動、拍照）');
    t.ok(/集章卡 3／5/.test(w.ui.text()), '集章卡 3／5');
    t.ok(/限定收藏 2／\d+/.test(w.ui.text()), '限定收藏 2 件（甜品、滿分章）');
    w.ui.closeAll();
    // 不在會場
    const w3 = mk({ coin: 600, dist: 'core', loc: 0 });
    w3.W.ui.open('fest.stall', {});
    t.eq(sheetName(w3), 'fairs', '有節慶時 fest.stall 先列出可以逛的');
    t.eq(row(w3, '櫻花祭').right, '不在會場', '不在會場的節慶有標示');
    w3.ui.click('櫻花祭');
    t.ok(/你不在會場/.test(w3.ui.text()) && /要到舊巷或海堤才能參加/.test(w3.ui.text()), '攤位畫面說明要去哪裡');
    t.ok(w3.ui.rows().filter((r) => /^stall\./.test(r.el.getAttribute('data-k') || '')).every((r) => r.dis), '不在會場：每個攤位都鎖住');
    t.eq(w3.W.store('news.fest').get().f['sakura.1'].seen, undefined, '不在會場打開不算逛過');
    w3.ui.closeAll();
    // 給場所：照場所的區判斷
    w3.W.venue = ((orig) => (id) => (id === 'test.alley' ? { id: 'test.alley', dist: 'alley', near: ['舊巷夜市'], rooms: [['main', '店面']] } : orig(id)))(w3.W.venue);
    w3.W.ui.open('fest.stall', { venue: 'test.alley', arg: { fest: 'sakura' } });
    t.ok(!/你不在會場/.test(w3.ui.text()), '從舊巷的場所打開就在會場');
    w3.ui.closeAll();
    // 沒有節慶的日子：直接是季節市集
    const w4 = mk({ day: day(1, 4, 12), coin: 300 });
    w4.W.ui.open('fest.stall', {});
    t.eq([sheetName(w4), w4.ui.title()], ['fair', '春日市集'], '沒有節慶的日子，fest.stall 直接開季節市集');
    w4.ui.closeAll();
    w4.W.ui.open('fest.info', {});
    t.eq(w4.ui.title(), '春日花展', '沒有節慶的日子，fest.info 顯示下一個節慶');
    t.ok(/還有 3 天/.test(w4.ui.text()) && row(w4, '逛春日花展的攤位').dis, '顯示倒數，攤位還不能逛');
    w4.ui.closeAll();
    w4.W.ui.open('fest.info', { arg: { list: true } });
    t.eq([sheetName(w4), w4.ui.rows().filter((r) => /^fest\./.test(r.el.getAttribute('data-k') || '')).length], ['festlist', 12], '十二個節慶一覽');
    t.eq(w4.ui.rows()[0].title, '春日花展', '照「離現在多近」排序');
    w4.ui.click('聖誕節');
    t.eq(w4.ui.title(), '聖誕節', '點進去看那個節慶');
    t.eq(w4.ui.top().querySelectorAll('.nnw-step').length, 10, '聖誕節的活動清單是十步');
    w4.ui.closeAll();
    w4.W.ui.open('fest.info', { arg: 'winterfair' });
    t.ok(/冬季・雪夜霓虹/.test(w4.ui.title()) && /現在不是冬季/.test(w4.ui.text()), '也可以看季節的說明');
    w4.ui.closeAll();
    w4.W.ui.open('fest.stall', { arg: { fest: 'xmas' } });
    t.ok(sheetName(w4) === 'fairs' && /聖誕節現在沒有舉辦/.test(w4.ui.text()), '指定的節慶沒有舉辦：說明並列出現在可以逛的');
    w4.ui.closeAll();
    t.eq([w.warns, w2.warns, w3.warns, w4.warns], [[], [], [], []], '沒有警告');
  }
  {
    // 寫卡片、倒數日曆、兌換、布置（畫面）
    const d = day(1, 12, 6);
    const w = mk({ day: d, coin: 900, dist: 'alley', loc: '我的家' });
    w.W.ui.open('fest.stall', { arg: { fest: 'xmas' } });
    kEl(w, 'stall.card').click();
    t.eq(sheetName(w), 'write', '寫卡片畫面');
    t.eq(w.ui.top().querySelectorAll('[data-k="write.wish"]').length, 6, '六句可以選');
    w.ui.click('辛苦了，好好休息幾天'); w.ui.click('雪花');
    t.ok(/辛苦了，好好休息幾天/.test(kEl(w, 'write.card').textContent) && /❄️/.test(kEl(w, 'write.card').textContent), '預覽跟著選的內容變');
    const c0 = coin(w);
    kEl(w, 'write.go').click();
    t.eq(c0 - coin(w), 15, '付 15 NC');
    t.ok(/你今年的聖誕卡已經寫好了/.test(w.ui.text()) && !kEl(w, 'write.go'), '寫完之後顯示卡片，沒有再寫一次的按鈕');
    w.ui.close();
    t.eq(row(w, '寫聖誕卡').right, '今年寫過了', '攤位列標示今年寫過了');
    // 倒數日曆
    kEl(w, 'stall.advent').click();
    t.eq(sheetName(w), 'advent', '倒數日曆畫面');
    t.eq(w.ui.top().querySelectorAll('.nnw-adv i').length, 26, '26 格');
    t.ok(/打開第 6 格/.test(kEl(w, 'advent.go').textContent), '今天是第 6 格');
    kEl(w, 'advent.go').click();
    t.ok(/第 6 格打開了/.test(w.ui.text()) && /雪花貼紙/.test(w.ui.text()) && kEl(w, 'advent.go').disabled, '打開之後顯示內容，按鈕鎖住');
    t.eq(w.ui.top().querySelectorAll('.nnw-adv i.on').length, 1, '格子打勾');
    w.ui.close();
    // 買裝飾、布置
    kEl(w, 'stall.shop').click(); kEl(w, 'goods.lights').click(); kEl(w, 'buy.go').click(); w.ui.close(); w.ui.close();
    w.ui.click('布置我的家');
    t.eq(sheetName(w), 'homedecor', '節慶布置畫面');
    t.ok(/你在家裡/.test(w.ui.text()) && /背包有 1 個/.test(w.ui.text()), '背包裡有剛買的燈串');
    w.ui.click('金色');
    w.ui.top().querySelector('[data-k="decor.place"]').click();
    t.ok(/聖誕燈串擺到客廳了/.test(w.ui.text()) && /聖誕燈串 ×1/.test(w.ui.text()) && /金色/.test(w.ui.text()), '擺到客廳，顏色是金色');
    t.eq(w.W.snap().inv['nfest.xmas.lights'] || 0, 0, '背包裡的拿出來了');
    w.ui.top().querySelector('[data-k="decor.take"]').click();
    t.ok(/收回背包了/.test(w.ui.text()) && w.W.snap().inv['nfest.xmas.lights'] === 1, '收回背包');
    w.ui.closeAll();
    // 不在家：鎖住
    const w2 = mk({ day: d, coin: 100, dist: 'core', loc: 0, inv: { 'nfest.xmas.ball': 2 } });
    w2.N.open.home({});
    t.ok(/你不在家/.test(w2.ui.text()) && w2.ui.top().querySelector('[data-k="decor.place"]').disabled, '不在家：可以看，不能擺');
    w2.ui.closeAll();
    // 兌換（畫面）：補滿印章
    w.N.fair.visit('xmas', 'tree', 'red');
    const q = w.N.fair.quizStart('xmas'); w.N.fair.quizFinish('xmas', 'quiz', q.qs.map((x) => x[2]));
    w.W.ui.open('fest.stall', { arg: { fest: 'xmas' } });
    t.ok(/集章卡 5／5/.test(w.ui.text()) && !kEl(w, 'fest.redeem').disabled, '集滿五個章：兌換鈕亮起來');
    kEl(w, 'fest.redeem').click();
    t.ok(/換到了「聖誕節紀念雪花球」/.test(w.ui.text()) && kEl(w, 'fest.redeem').disabled && /今年已經換過/.test(kEl(w, 'fest.redeem').textContent), '換到紀念品，按鈕鎖住');
    t.ok(w.W.snap().items.some((x) => x.id === 'fest.xmas.keep.1'), '紀念品在收藏裡');
    w.ui.closeAll();
    t.eq([w.warns, w2.warns], [[], []], '沒有警告');
  }

  // ───────────────────────── 重新整理 ─────────────────────────
  t.section('重新整理後狀態都在');
  {
    const w = mk({ coin: 700, dist: 'alley', loc: 0 });
    w.N.fair.buy('sakura', 'lamp', 1); w.N.fair.visit('sakura', 'view');
    w.N.cal.add({ day: 3, hm: '10:00', n: '面試' });
    w.W.emit('biz.opened', { id: 'b', n: '小店' });
    const before = STORES.map((id) => JSON.stringify(w.W.store(id).get()));
    const w2 = reload(w);
    t.eq(STORES.map((id) => JSON.stringify(w2.W.store(id).get())), before, '三個存檔重新整理後一模一樣');
    t.eq([coin(w2), w2.W.snap().inv['nfest.sakura.lamp'], w2.N.fair.state('sakura').stamps, w2.N.cal.list(3).length], [coin(w), 1, 2, 1], '霓幣、背包、印章、行程都在');
    t.eq(w2.N.fair.visit('sakura', 'view').ok, false, '今天做過的攤位，重新整理後也不能再做');
    t.eq(w2.heard['fest.start'].length, 0, '不會重複發節慶開始');
    // 新人生：全部重來
    w2.newLife({ coin: 100 });
    t.eq([w2.N.cal.count(), w2.N.fair.state('sakura').stamps, w2.W.store('news').get().facts.length], [0, 0, 0], '開始新人生：行事曆、印章、紀錄都是新的');
    t.eq(w2.heard['fest.start'].length, 1, '新人生的第一天重新發節慶開始');
  }

  // ───────────────────────── 沒有漏洞 ─────────────────────────
  t.section('沒有漏洞');
  {
    // 整套操作下來，沒有任何一筆結算讓霓幣增加
    const w = mk({ coin: 3000, dist: 'alley', loc: 0 });
    const F = w.N.fair;
    for (let i = 0; i < 3; i++) {
      F.buy('sakura', 'dango', 1); F.buy('sakura', 'dango', 1); F.visit('sakura', 'view'); F.visit('sakura', 'view');
      const q = F.quizStart('sakura'); if (q.ok) F.quizFinish('sakura', 'quiz', q.qs.map((x) => x[2])); F.quizStart('sakura');
      F.buy('springfair', 'sweet', 1); F.visit('springfair', 'walk'); F.visit('springfair', 'walk');
      F.redeem('sakura'); F.redeem('sakura'); F.redeem('springfair'); F.redeem('springfair');
      w.N.T.readPaper(); w.N.T.readPaper();
      w.nextDay(); w.travel('alley', 0);
    }
    t.eq(w.applied.filter((a) => a.fx.coin > 0).length, 0, '沒有任何一筆結算讓霓幣增加');
    t.eq(w.W.ledger().filter((l) => l.amt > 0).length, 0, '帳本沒有收入');
    t.ok(w.applied.every((a) => !a.fx.skill && !a.fx.attr && !a.fx.fans && !a.fx.rep), '不給技能、屬性、粉絲、聲望');
    t.ok(w.applied.every((a) => (a.fx.mood || 0) <= 8 && (a.fx.en || 0) <= 0), '單筆心情最多 +8，不給精力');
    t.eq(w.W.snap().items.filter((x) => /^fest\./.test(x.id)).map((x) => x.id).sort(), ['fest.sakura.keep.1', 'fest.springfair.keep.1'], '紀念品各只有一件');
    // 一天裡的章：同一攤只算一次
    t.ok(F.state('springfair').stamps <= 3 * 2, '季節市集三天最多 6 個章');
    // 物價不會被壓到可以倒賣：自己的修正值下限 0.7，任何一天「收購加成」和「降價」不並存（世界事件一節已驗）
    let minMul = 9;
    for (let d = 1; d <= 800; d++) ['core', 'alley', 'academy', 'port', 'green', 'sea'].forEach((dk) => { ['零食', '節慶裝飾', '節慶紀念', '禮物'].forEach((cat) => { minMul = Math.min(minMul, R.modOf(d, 'price', { dist: dk, cat })); }); });
    t.ok(minMul >= 0.7, '限定商品最便宜也有原價的 ' + minMul + ' 倍');
    // 外面亂叫 API
    const c0 = coin(w), n0 = w.applied.length;
    t.eq([F.buy(null, null).ok, F.visit('sakura').ok, F.write('sakura', 'x', 0, 0).ok, F.redeem('zzz').ok, F.quizFinish('zzz').ok, F.quizStart('springfair').ok, w.N.T.miniDone('sakura', 'shop', 100)], [false, false, false, false, false, false, null], '亂給參數都被拒絕');
    t.eq([coin(w), w.applied.length], [c0, n0], '被拒絕時沒有任何變化');
    // 存檔被改壞也不會爆
    w.H.setExt(Object.keys(w.state.ext).find((k) => /news/.test(k) && /fest/.test(k)) || 'x', { v: 1, f: 'broken', home: null });
    t.eq(w.warns.filter((x) => /TypeError/.test(x)).length, 0, '存檔被改壞不會丟出型別錯誤');
  }

  // ───────────────────────── 400 天 ─────────────────────────
  t.section('400 天模擬：存檔大小');
  {
    const w = mk({ coin: 20000, dist: 'alley', loc: 0, phone: true });
    const F = w.N.fair;
    let maxSize = [0, 0, 0], days = 0, papers = 0, joined = {}, redeemed = 0, starts = 0;
    for (let i = 0; i < 400; i++) {
      const s = w.W.snap(), d = s.day;
      w.state.coin = 20000; w.state.mood = 60; w.state.en = 80; w.state.food = 70;
      papers += w.N.today().length;
      // 每天：逛現在有的每一個市集（人直接站到會場）、買東西、打卡、問答、寫卡片、開倒數日曆、兌換
      R.festOn(d).concat([R.seasonOf(d).id]).forEach((fid) => {
        const f = R.fest(fid);
        if (f.dists.length && f.dists.indexOf(w.W.snap().dist) < 0) w.travel(f.dists[0], 0);
        const g = R.goods(f)[d % R.goods(f).length];
        if (F.buy(fid, g.key, 1).ok) joined[fid] = 1;
        f.stalls.forEach((st) => {
          if (st.kind === 'visit') { w.setMin(st.hours ? st.hours[0] * 60 + 5 : 600); F.visit(fid, st.k, st.pick ? st.pick.opts[d % 4][0] : ''); }
          if (st.kind === 'quiz') { w.setMin(700); const q = F.quizStart(fid, st.k); if (q.ok) F.quizFinish(fid, st.k, q.qs.map((x) => x[2])); }
          if (st.kind === 'write') { w.setMin(720); F.write(fid, st.k, d % 6, d % 4); }
          if (st.kind === 'advent') F.advent();
        });
        if (F.redeem(fid).ok) redeemed++;
      });
      // 行事曆：自己排三筆、別的系統排兩筆、每週一筆課表
      w.N.cal.add({ day: d + 1, hm: 540 + (i % 8) * 30, n: '自己的行程 ' + i, dist: 'core', where: '中央車站', kind: '預約' });
      w.N.cal.add({ day: d + 2, n: '整天的事 ' + i });
      w.N.cal.add({ day: d, hm: '20:00', n: '晚上的事 ' + i, lead: 10 });
      w.N.cal.add({ day: d + 1, hm: '09:00', n: '早班 ' + i, src: 'job', key: 'job.' + d, dur: 240, kind: '上班' });
      w.N.cal.add({ day: d + 3, hm: '14:00', n: '課 ' + i, src: 'school', key: 'school.' + d, kind: '上課' });
      if (i % 30 === 0) w.N.cal.add({ day: d, hm: '19:00', n: '每週社團', src: 'club', key: 'club.w' + i, wd: [R.wd(d)], until: d + 84 });
      // 自己的事（隔天上報）、剪報、讀報、提醒
      ['music.released', 'brand.released', 'biz.opened', 'job.promo', 'pet.new'].forEach((k, j) => { if ((i + j) % 3 === 0) w.W.emit(k, { id: 'x' + i, n: '第' + i + '號作品名稱很長很長', title: '職稱' + i }); });
      w.setMin(1190); w.fire('tick');
      w.N.T.readPaper();
      const st = w.W.store('news'), x = st.get(), it = w.N.today()[i % 8];
      if (x.clip.length < 30) { x.clip.push({ d: d, i: i % 8, t: it.title.slice(0, 40), c: it.kind }); st.save(); }
      const sz = sizes(w);
      maxSize = maxSize.map((m, k) => Math.max(m, sz[k]));
      w.nextDay(); days++;
    }
    t.eq(days, 400, '跑完 400 天');
    t.ok(papers >= 3200 && papers <= 4800, '400 天共 ' + papers + ' 則新聞');
    t.eq(Object.keys(joined).length, 16, '十二個節慶＋四季的市集都參加過');
    t.ok(redeemed >= 16, '兌換過 ' + redeemed + ' 次紀念品');
    STORES.forEach((id, k) => t.ok(maxSize[k] < 40000, id + ' 最大 ' + maxSize[k] + ' 字元（上限 40000）'));
    t.ok(maxSize[0] < 12000 && maxSize[1] < 20000 && maxSize[2] < 12000, '實際大小：news ' + maxSize[0] + '、news.cal ' + maxSize[1] + '、news.fest ' + maxSize[2]);
    const x = w.W.store('news').get(), fx = w.W.store('news.fest').get(), cx = w.W.store('news.cal').get();
    t.ok(Object.keys(x.eds).length <= 8 && x.facts.length <= 24 && x.clip.length <= 30, '報紙存檔只留最近的（eds ' + Object.keys(x.eds).length + '、facts ' + x.facts.length + '、clip ' + x.clip.length + '）');
    t.ok(Object.keys(x.ann).every((k) => Number(k.split('.')[1]) >= W.cal(w.W.snap().day).y - 1), '節慶公告只留今年和去年');
    t.ok(Object.keys(fx.f).length <= 34 && Object.keys(fx.f).every((k) => Number(k.split('.')[1]) >= W.cal(w.W.snap().day).y - 1), '節慶進度只留今年和去年（' + Object.keys(fx.f).length + ' 筆）');
    t.ok(cx.e.length <= 240 && cx.e.every((e) => R.lastDay(e) >= w.W.snap().day - 3), '行事曆只留還沒過期的（' + cx.e.length + ' 筆）');
    t.eq(w.heard['news.day'].length, 401, 'news.day 每天一次（第 1 天讀檔進來一次，之後睡了 400 次）');
    starts = w.heard['fest.start'].length;
    t.eq(starts, 14, '401 天裡節慶開始 14 次（元年 10 個＋第 2 年的新年、巧克力、櫻花、花展）');
    t.eq(w.warns, [], '400 天沒有任何警告');
    t.eq(w.errors, [], '400 天沒有任何錯誤');
    t.eq(w.applied.filter((a) => a.fx.coin > 0).length, 0, '400 天裡沒有任何一筆讓霓幣增加的結算');
    // 400 天後重新整理
    const w2 = reload(w);
    t.eq(sizes(w2), sizes(w), '400 天後重新整理，存檔大小不變');
    t.ok(w2.N.today().length >= 8, '重新整理後報紙照常');
  }

  // ───────────────────────── 文字 ─────────────────────────
  t.section('文字');
  {
    const all = [];
    const walk = (v) => { if (typeof v === 'string') all.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.keys(v).forEach((k) => walk(v[k])); };
    walk(J(R.FEST)); walk(J(R.SEASONS)); walk(J(R.QUIZ)); walk(J(R.FACT)); walk(J(R.SECTORS)); walk(J(R.WX));
    for (let n = 1; n <= 26; n++) walk(J(R.advent(n)));
    for (let d = 1; d <= 400; d += 1) R.eventsStart(d).forEach((e) => all.push(e.title, e.body, e.eff));
    const text = all.join('\n');
    t.ok(all.length > 1500, '收集到 ' + all.length + ' 段文字');
    t.eq(BANNED.filter((b) => text.indexOf(b) >= 0), [], '資料表與事件文字沒有禁用詞');
    t.eq(t.simp(text), [], '資料表與事件文字沒有簡體字');
    t.ok(!/抽獎券|賭|下注|彩券|樂透|儲值|課金|真實貨幣|現金回饋/.test(text.replace(/沒有任何抽獎|沒有抽獎/g, '')), '沒有賭博或真實金錢的內容');
    t.ok(!/AI ?生成|人工智慧生成|由 AI/.test(text + src), '沒有說內容是 AI 生成的');
    // 畫面文字（幾個主要畫面）
    const w = mk({ day: day(1, 12, 10), coin: 500, dist: 'core', loc: 0 });
    const ui = [];
    [['news.open', {}], ['cal.open', {}], ['wx.open', {}], ['fest.info', {}], ['fest.info', { arg: { list: true } }], ['fest.stall', {}], ['fest.stall', { arg: { fest: 'xmas' } }], ['fest.stall', { arg: { fest: 'winterfair' } }]].forEach((h) => { w.W.ui.open(h[0], h[1]); ui.push(w.ui.text()); w.ui.closeAll(); });
    ['shop', 'tree', 'ginger', 'card', 'advent', 'quiz'].forEach((n) => { w.W.ui.open('fest.stall', { arg: { fest: 'xmas' } }); kEl(w, 'stall.' + n).click(); t.ok(w.ui.count() === 2, '聖誕節的「' + n + '」攤位打得開'); ui.push(w.ui.text()); w.ui.closeAll(); });
    w.N.open.home({}); ui.push(w.ui.text()); w.ui.closeAll();
    const uit = ui.join('\n');
    t.eq(BANNED.filter((b) => uit.indexOf(b) >= 0), [], '畫面文字沒有禁用詞');
    t.eq(t.simp(uit), [], '畫面文字沒有簡體字');
    t.ok(!/undefined|NaN|\[object/.test(uit), '畫面文字沒有 undefined／NaN');
    t.eq(w.warns, [], '沒有警告');
  }
};
