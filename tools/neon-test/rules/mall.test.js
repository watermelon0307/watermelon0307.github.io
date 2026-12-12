// 商城與隨身裝備（os/neon/sys/mall.js）＋隨身物品資料包（os/neon/w/carry.js）
// 線上商城、包裹、二手與回收、禮物包裝、試衣間、隨身裝備；每一條公式、每一個狀態轉換、每天早上的處理、存檔大小、鑽漏洞。
module.exports = async function (t) {
  const MALL = 'os/neon/sys/mall.js', CARRY = 'os/neon/w/carry.js';
  const FILES = ['os/neon/lib.js', MALL];
  // 一個新的世界：載好紀錄模組與商城，並且像真的本體一樣先送一次 load
  const mk = (o, pre) => {
    const w = t.world(Object.assign({ coin: 5000, age: 24, dist: 'alley', loc: 0 }, o || {}, { files: [] }));
    if (pre) pre(w);
    FILES.forEach((f) => w.load(f));
    w.fire('load');
    return w;
  };
  const M = (w) => w.window.NeonMall;
  const top = (w) => w.ui.top();
  const qa = (w, k) => (top(w) ? top(w).querySelectorAll('[data-k="' + k + '"]') : []);
  const ck = (w, k, i) => { const e = qa(w, k)[i || 0]; return e ? e.click() : false; };
  const rowBy = (w, text) => w.ui.rows().find((r) => r.title.indexOf(text) >= 0);
  const clickRow = (w, text) => { const r = rowBy(w, text); return r ? r.el.click() : false; };
  const coin = (w) => w.H.snap().coin;
  const inv = (w, id) => w.H.snap().inv[id] || 0;
  const store = (w, id) => JSON.parse(JSON.stringify(w.W.store(id).get()));
  const setStore = (w, id, fn) => { const st = w.W.store(id); fn(st.get()); st.save(); };
  const led = (w) => w.W.ledger()[0] || {};
  const events = (w) => { const a = []; w.W.on('*', (d, e) => { if (/^(buy|mall\.)/.test(e)) a.push([e, JSON.parse(JSON.stringify(d || {}))]); }); return a; };
  const names = (a) => a.map((x) => x[0]);
  const noWarn = (w, msg) => t.eq(w.warns.concat(w.errors), [], msg + '：沒有警告或錯誤');

  // ------------------------------------------------------------------
  t.section('檔案與登記');
  const SRC = { mall: t.read(MALL), carry: t.read(CARRY) };
  t.lint(MALL); t.lint(CARRY);
  const BAN = ['曖昧', '戀人', '約會', '告白', '親吻', '情侶', '心動', '牽手', '擁抱', '同床'];
  t.eq(BAN.filter((b) => SRC.mall.indexOf(b) >= 0 || SRC.carry.indexOf(b) >= 0), [], '兩個檔案都沒有不該出現的字眼');
  t.eq(['mall', 'carry'].filter((k) => /claude|anthropic|openai|chatgpt|gemini|playwright|chromium|puppeteer/i.test(SRC[k])), [], '沒有模型或工具的名字');
  t.eq(['mall', 'carry'].filter((k) => /AI ?生成|人工智慧生成|真錢|現金|提領|儲值|賭/.test(SRC[k])), [], '沒有提到生成、真錢或賭博');
  // 寫法：ES5（去掉字串與註解之後檢查）
  const strip = (s) => s.replace(/\/\/[^\n]*/g, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  ['mall', 'carry'].forEach((k) => {
    const code = strip(SRC[k]);
    t.ok(!/=>/.test(code), k + '：沒有箭頭函式');
    t.ok(!/\b(let|const|class|async|await)\s+[A-Za-z_$]/.test(code), k + '：沒有 let／const／class／async');
    t.ok(code.indexOf('`') < 0, k + '：沒有樣板字串');
    t.ok(!/\?\.[A-Za-z_$(\[]/.test(code), k + '：沒有 ?.');
  });
  const w0 = mk();
  const W0 = w0.W, R = M(w0).R, C0 = w0.window.NeonCatalog, CAR = w0.window.NeonCarry;
  t.eq(W0.problems, [], '登記沒有任何問題（W.problems 是空的）');
  noWarn(w0, '載入');
  t.eq(['mall.open', 'mall.sell', 'gift.wrap', 'fit.room', 'gear.open'].map((h) => W0.ui.has(h)), [true, true, true, true, true], '五個掛點都登記了');
  t.ok(W0.sysList().indexOf('mall') >= 0, '系統 id 是 mall');
  t.eq(['gear', 'deliver', 'has', 'giftInfo', 'parcels', 'claim', 'price', 'minBuy', 'sellPrice', 'open', 'defOf'].filter((k) => typeof M(w0)[k] !== 'function'), [], 'NeonMall 對外的函式都在');
  t.ok(M(w0).v === 1 && typeof R === 'object', 'NeonMall.v、NeonMall.R');
  t.eq(w0.applied.length, 0, '載入與 load 事件不會自己改任何數值');
  t.eq(Object.keys(w0.H.snap().flags).length, 0, '也不會自己立旗標');
  // 標題畫面：掛點不會出錯、也不會動存檔
  const wt = t.world({ scr: 'title', files: FILES });
  ['mall.open', 'mall.sell', 'gift.wrap', 'fit.room', 'gear.open'].forEach((h) => { wt.W.ui.open(h, {}); });
  t.eq(wt.warns.concat(wt.errors), [], '在標題畫面開掛點不會出錯');
  t.eq(Object.keys(wt.state.ext || {}).filter((k) => /^mall/.test(k)), [], '在標題畫面不讀寫存檔');
  t.eq([wt.window.NeonMall.gear(), wt.window.NeonMall.deliver({ items: [['gift.card', 1]] }), wt.window.NeonMall.has('camera'), wt.window.NeonMall.parcels()], [[], null, false, []], '標題畫面：gear 空、deliver 不收、has false');
  wt.ui.closeAll();

  // ------------------------------------------------------------------
  t.section('隨身物品資料包');
  t.ok(CAR && CAR.v === 1 && CAR.SHOP === 'carry.shop', 'NeonCarry 有登記');
  const GEAR = CAR.GEAR, kinds = {};
  Object.keys(GEAR).forEach((id) => { kinds[GEAR[id].kind] = (kinds[GEAR[id].kind] || []).concat([id]); });
  let specN = 0; const missing = [];
  CAR.SPEC.forEach((row) => row[1].forEach((term) => {
    specN++;
    const ids = (kinds[term] || []).filter((id) => id.indexOf('carry.') === 0 && C0.get(id) && GEAR[id].cat === row[0]);
    if (!ids.length) missing.push(row[0] + '/' + term);
  }));
  t.eq(specN, 51, '規格的隨身物品共 14 類 51 種');
  t.eq(CAR.SPEC.length, 14, '14 個分類');
  t.eq(missing, [], '規格列的每一種隨身物品都登記成物品了');
  const carryIds = Object.keys(GEAR).filter((id) => id.indexOf('carry.') === 0);
  t.ok(carryIds.length >= 50, '隨身物品至少 50 樣（實際 ' + carryIds.length + '）');
  t.eq(carryIds.filter((id) => { const it = C0.get(id); return !it || it.n !== GEAR[id].n || it.p !== GEAR[id].p || !it.desc || it.n.length > 24; }), [], '每一樣都在目錄裡，名稱、價錢、說明都有');
  const SK = ['cook', 'paint', 'music', 'dance', 'act', 'code', 'biz', 'photo', 'lang', 'garden', 'design', 'craft'];
  const SLOT = ['head', 'hair', 'face', 'ears', 'top', 'bottom', 'outer', 'shoes', 'jewel', 'watch', 'bag', 'hand', 'inst', 'carry'];
  const badGear = [];
  Object.keys(GEAR).forEach((id) => {
    const g = GEAR[id], e = [];
    if (SLOT.indexOf(g.slot) < 0) e.push('slot');
    if (g.xp) Object.keys(g.xp).forEach((k) => { if (SK.indexOf(k) < 0 || !(g.xp[k] > 1 && g.xp[k] <= 1.15)) e.push('xp.' + k); });
    if (g.price != null && !(g.price >= 0.95 && g.price < 1)) e.push('price');
    if (g.wage != null && !(g.wage > 1 && g.wage <= 1.03)) e.push('wage');
    if (g.fans != null && !(g.fans > 1 && g.fans <= 1.05)) e.push('fans');
    if (g.cap != null && !(g.cap >= 1 && g.cap <= 8)) e.push('cap');
    if (g.arr && (!R.cond({})[g.arr.when] && R.cond({})[g.arr.when] !== false || !((g.arr.en || 0) >= 0 && (g.arr.en || 0) <= 3 && (g.arr.mood || 0) >= 0 && (g.arr.mood || 0) <= 3) || !g.arr.t)) e.push('arr');
    if (g.dur != null && !(g.dur >= 5 && g.dur <= 400)) e.push('dur');
    if (g.dk && ['day', 'use', 'arr'].indexOf(g.dk) < 0) e.push('dk');
    if (g.dk === 'use' && !g.use) e.push('dk-use');
    if (g.dk === 'arr' && !g.arr) e.push('dk-arr');
    if (g.use && !g.use.kind) { const fx = Object.assign({}, g.use.fx, { min: g.use.min }); if (t.fake.fxErr(fx) || !(g.use.day >= 1 && g.use.day <= 5) || !(g.use.min >= 1 && g.use.min <= 60) || !g.use.n) e.push('use'); }
    if (g.use && g.use.kind && ['phone', 'idcard', 'photo', 'coll', 'stamp'].indexOf(g.use.kind) < 0) e.push('use.kind');
    if (g.draw && ['bag', 'hat', 'umb', 'inst', 'glass'].indexOf(g.draw) < 0) e.push('draw');
    if (g.c && !/^#[0-9a-f]{6}$/i.test(g.c)) e.push('c');
    if (g.basic && g.p !== 0) e.push('basic');
    if (e.length) badGear.push(id + ':' + e.join(','));
  });
  t.eq(badGear, [], '每一樣裝備的資料都在規則範圍內（欄位、倍率、耐用度、使用效果）');
  t.ok(Object.keys(GEAR).some((id) => R.effText(GEAR[id]).length === 0) === false, '每一樣隨身物品都有實際作用（效果說明不是空的）');
  // 全城可見的販賣點
  const shop = W0.venue('carry.shop');
  t.ok(shop && shop.name === '隨身小舖' && shop.dist === '*', '隨身小舖是到處都有的場所');
  const LOCS = W0.LOCS, notSeen = [];
  Object.keys(LOCS).forEach((d) => LOCS[d].forEach((n) => { if (!W0.venues({ dist: d, near: n }).some((v) => v.id === 'carry.shop')) notSeen.push(d + '/' + n); }));
  t.eq(notSeen, [], '六個區的每一個地點都看得到隨身小舖');
  const uiHooks = {}, goods = {};
  shop.objs.forEach((o) => { (o.goods || []).forEach((g) => { goods[g] = 1; }); (o.actions || []).forEach((a) => { if (a.ui) uiHooks[a.ui] = 1; if (a.shop) (a.shop.goods || []).forEach((g) => { goods[g] = 1; }); }); });
  t.eq(['fit.room', 'gear.open', 'gift.wrap', 'mall.open', 'mall.sell'].filter((h) => !uiHooks[h]), [], '店裡的物件接上了五個掛點');
  t.eq(Object.keys(goods).filter((g) => !C0.get(g)), [], '貨架上的東西都在目錄裡');
  t.eq(carryIds.filter((id) => GEAR[id].p > 0 && !goods[id]), [], '標了價的隨身物品在店裡都買得到');
  t.ok(shop.objs.length >= 20, '店裡至少 20 個物件（實際 ' + shop.objs.length + '）');
  t.eq(shop.objs.filter((o) => !/^CR-SH-\d{3}$/.test(o.code)).length, 0, '物件代號都是 CR-SH-000');
  t.eq(t.simp(JSON.stringify(shop) + JSON.stringify(carryIds.map((id) => C0.get(id)))), [], '資料包的文字沒有簡體字');

  // ------------------------------------------------------------------
  t.section('規則：線上價格與報價');
  t.eq([R.onlinePrice(100), R.onlinePrice(2800), R.onlinePrice(650), R.onlinePrice(25), R.onlinePrice(0.2)], [125, 3500, 813, 31, 1], '線上價＝基準價 × 1.25（四捨五入、最少 1）');
  t.eq([R.onlinePrice(100, 0.8), R.onlinePrice(100, 2), R.onlinePrice(100, -1), R.onlinePrice(100, NaN)], [100, 250, 125, 125], '修正值會乘進去；壞的修正值當成 1');
  t.eq(R.quote([{ id: 'a', n: 2, price: 175 }], {}), { sub: 350, off: 0, ship: 40, total: 390, n: 2 }, '報價：小計＋運費 40');
  t.eq(R.quote([{ id: 'a', n: 2, price: 500 }], {}), { sub: 1000, off: 0, ship: 0, total: 1000, n: 2 }, '滿 1,000 免運');
  t.eq(R.quote([{ id: 'a', n: 1, price: 999 }], {}).ship, 40, '999 還要運費');
  t.eq(R.quote([{ id: 'a', n: 1, price: 813 }], { coupon: true }), { sub: 813, off: 81, ship: 40, total: 772, n: 1 }, '九折券：折 10%（無條件捨去）');
  t.eq(R.quote([{ id: 'a', n: 2, price: 3500 }], { coupon: true }), { sub: 7000, off: 300, ship: 0, total: 6700, n: 2 }, '九折券最多折 300');
  t.eq(R.quote([], { coupon: true }), { sub: 0, off: 0, ship: 0, total: 0, n: 0 }, '空的購物車是 0');
  t.eq(R.quote([{ id: 'a', n: -1, price: 10 }, { id: 'b', n: 1.5, price: 10 }, { id: 'c', n: 1, price: 0 }, null], {}).sub, 0, '壞掉的行不算');
  t.eq([R.couponsEarned(0, 999, 0), R.couponsEarned(0, 1000, 0), R.couponsEarned(900, 3100, 0), R.couponsEarned(0, 9000, 3), R.couponsEarned(0, 9000, 5), R.couponsEarned(500, 400, 0)], [0, 1, 3, 2, 0, 0], '每累積 1,000 一張九折券，手上最多 5 張');
  t.eq(R.cleanCart({ a: 2, b: 0, c: -1, d: 1.5, e: 99, f: '3' }), { a: 2, e: 30 }, '購物車只留 1–30 的整數');
  t.eq(Object.keys(R.cleanCart(Object.fromEntries(Array.from({ length: 20 }, (x, i) => ['i' + i, 1])))).length, 12, '最多 12 種');
  t.eq(R.count({ a: 2, b: 3 }), 5, '件數');
  const it = (id) => C0.get(id), def = (id) => M(w0).defOf(id);
  t.eq([
    R.onlineWhy('carry.camera', it('carry.camera'), def('carry.camera'), {}),
    R.onlineWhy('daily.tissue', it('daily.tissue'), null, {}),
    R.onlineWhy('cvs.water', it('cvs.water'), null, {})
  ], ['', '', ''], '一般商品可以線上買');
  t.ok(R.onlineWhy('carry.phone', it('carry.phone'), def('carry.phone'), {}), '基本配備不賣');
  t.ok(R.onlineWhy('cvs.bento', it('cvs.bento'), null, {}), '便當不寄送（不做外送餐點）');
  t.ok(R.onlineWhy('bread.croissant', it('bread.croissant'), null, {}), '放不到兩天的不寄送');
  t.ok(R.onlineWhy('wrap.gift.flower', { n: 'x', p: 200 }, null, {}), '包裝好的禮物不上架');
  t.ok(R.onlineWhy('zzz.thing', null, null, {}), '目錄沒有的不賣');
  t.ok(R.onlineWhy('core.hat', { n: '帽', cat: '帽子', p: 100 }, null, {}), '不在任何貨架上的不賣');
  t.eq(R.onlineWhy('core.hat', { n: '帽', cat: '帽子', p: 100 }, null, { 'core.hat': 1 }), '', '別的資料包上架的商品也買得到');
  t.ok(R.onlineWhy('core.meal', { n: '套餐', cat: '餐點', p: 100 }, null, { 'core.meal': 1 }), '別的資料包的餐點不寄送');
  t.ok(R.onlineWhy('core.ramen', { n: '拉麵', cat: '麵食', p: 100, use: { food: 40 } }, null, { 'core.ramen': 1 }), '吃了很飽的現做食物不寄送');
  t.eq(R.onlineWhy('core.fork', { n: '叉子', cat: '餐具', p: 100 }, null, { 'core.fork': 1 }), '', '餐具不是餐點');
  t.eq([R.group('carry.camera', it('carry.camera'), def('carry.camera')), R.group('daily.tissue', it('daily.tissue'), null), R.group('tea.jasmine', it('tea.jasmine'), null), R.group('core.vase', { cat: '擺飾' }, null)], ['carry', 'daily', 'food', 'city'], '分類');
  t.eq(M(w0).price('carry.camera'), 3500, 'NeonMall.price');

  // ------------------------------------------------------------------
  t.section('規則：包裹');
  t.eq(R.cleanItems([['a.b', 2], ['a.b', 3], ['c.d', 0], ['e.f', -1], ['bad id', 1], 'x', ['g.h', 1.5], ['i.j', 1]]), [['a.b', 5], ['i.j', 1]], '同一樣合併、壞的丟掉');
  t.eq(R.cleanItems(null), [], '不是陣列就是空的');
  const many = Array.from({ length: 13 }, (x, i) => ['k.i' + i, 1]);
  t.eq(R.splitParcels(many).map((p) => p.length), [12, 1], '13 種拆成兩包');
  t.eq(R.splitParcels([['a.b', 70]]), [[['a.b', 30]], [['a.b', 30]], [['a.b', 10]]], '一種 70 個拆成 30＋30＋10');
  t.eq(R.splitParcels([]), [], '空的');
  t.ok(R.splitParcels(many.concat([['a.b', 200]])).every((p) => p.length <= 12 && p.every((e) => e[1] <= 30) && new Set(p.map((e) => e[0])).size === p.length), '每一包都在一次結算的上限內');

  t.section('包裹：NeonMall.deliver');
  {
    const w = mk(), ev = events(w), d0 = w.H.snap().day;
    const id = M(w).deliver({ items: [['gift.card', 2]], memo: '印刷品', src: 'print', key: 'k1' });
    t.ok(/^P\d+$/.test(id), '回傳包裹代號');
    t.eq(M(w).deliver({ items: [['gift.card', 2]], memo: '印刷品', src: 'print', key: 'k1' }), id, '同一個 key 再呼叫：回傳原本那一包');
    t.eq(M(w).parcels().length, 1, '不會多寄');
    t.eq([M(w).parcels()[0].d, M(w).parcels()[0].m, M(w).parcels()[0].s], [d0 + 1, '印刷品', 'print'], '隔天到，備註與來源都留著');
    t.eq(inv(w, 'gift.card'), 0, '還沒到');
    w.fire('day');
    t.eq(inv(w, 'gift.card'), 0, '同一天再送 day 事件不會提早到');
    w.nextDay();
    t.eq([inv(w, 'gift.card'), M(w).parcels().length], [2, 0], '隔天早上送進背包');
    t.eq(w.applied.filter((a) => a.src === 'mall:deliver').length, 1, '一包一次結算');
    w.fire('day'); w.fire('load');
    t.eq(inv(w, 'gift.card'), 2, '同一天重複處理不會多給');
    t.eq(M(w).deliver({ items: [['gift.card', 2]], key: 'k1' }), 'done', '已經送到的 key 不會再寄');
    t.eq(M(w).parcels().length, 0, '沒有新包裹');
    t.eq(names(ev).filter((e) => e === 'mall.delivered').length, 1, '送到時發 mall.delivered 一次');
    t.eq(ev.find((e) => e[0] === 'mall.delivered')[1], { id: id, items: [['gift.card', 2]], memo: '印刷品', src: 'print', key: 'k1', order: '', to: 'inv' }, '事件內容');
    // 指定日期
    const d1 = w.H.snap().day;
    M(w).deliver({ items: [['daily.tissue', 1]], day: d1 - 5 });
    M(w).deliver({ items: [['daily.battery', 1]], day: d1 + 3 });
    t.eq(M(w).parcels().map((p) => p.d), [d1 + 1, d1 + 3], '過去的日期當成明天；未來的照指定');
    w.nextDay();
    t.eq([inv(w, 'daily.tissue'), inv(w, 'daily.battery')], [1, 0], '只有到期的那包送到');
    t.eq(M(w).claim(M(w).parcels()[0].id).ok, false, '還在路上的不能領');
    w.nextDay(); t.eq(inv(w, 'daily.battery'), 0, '第二天還沒到');
    w.nextDay(); t.eq(inv(w, 'daily.battery'), 1, '第三天到');
    // 只通知、不放背包
    const pid = M(w).deliver({ items: [['furn.sofa', 1]], memo: '家具', src: 'home', to: 'event' });
    w.nextDay();
    const e2 = ev.filter((e) => e[0] === 'mall.delivered').pop()[1];
    t.eq([e2.id, e2.to, e2.src, inv(w, 'furn.sofa'), M(w).parcels().length], [pid, 'event', 'home', 0, 0], 'to:event 只發事件，不放背包');
    // 壞資料
    t.eq([M(w).deliver({ items: [] }), M(w).deliver(null), M(w).deliver({ items: [['bad id!', 1]] }), M(w).deliver({ items: [['a.b', 0]] })], [null, null, null, null], '壞資料不收');
    t.ok(M(w).err, '原因在 NeonMall.err');
    // 很多樣：拆包
    const big = M(w).deliver({ items: Array.from({ length: 14 }, (x, i) => ['daily.tissue' + (i ? '' : ''), 1]).concat([['daily.battery', 40]]) });
    t.ok(big && M(w).parcels().length === 2, '超過一次結算上限的會拆成幾包');
    w.nextDay();
    t.eq([inv(w, 'daily.tissue'), inv(w, 'daily.battery'), M(w).parcels().length], [15, 41, 0], '拆開的包裹都送到');
    noWarn(w, '包裹');
  }
  {
    // 幾天沒處理（一次跳好幾天）也只送一次
    const w = mk();
    M(w).deliver({ items: [['gift.card', 1]] });
    w.state.day += 5; w.fire('day');
    t.eq([inv(w, 'gift.card'), M(w).parcels().length], [1, 0], '跳了五天：補送一次');
    // 重新整理之後才到
    M(w).deliver({ items: [['gift.card', 3]], key: 'r1' });
    const w2 = w.reload();
    t.eq(M(w2).parcels().length, 1, '重新整理後包裹還在');
    w2.nextDay();
    t.eq(inv(w2, 'gift.card'), 4, '重新整理後照樣送到');
    t.eq(M(w2).deliver({ items: [['gift.card', 3]], key: 'r1' }), 'done', '重新整理後 key 還記得');
  }
  {
    // 背包放不下：留在取貨櫃
    const w = mk({ inv: { 'gift.card': 990 } }), ev = events(w);
    const id = M(w).deliver({ items: [['gift.card', 20], ['daily.tissue', 1]] });
    w.nextDay();
    t.eq([inv(w, 'gift.card'), inv(w, 'daily.tissue')], [990, 0], '放不下：整包都不放（不會只放一半）');
    t.eq([M(w).parcels().length, M(w).parcels()[0].st], [1, 1], '留在取貨櫃待領');
    t.ok(w.toasts.some((x) => /放不下/.test(x)), '有告訴玩家放不下');
    t.eq(names(ev).indexOf('mall.delivered'), -1, '還沒送到就不發事件');
    w.nextDay();
    t.eq(M(w).parcels().length, 1, '隔天不會自己消失');
    t.eq(M(w).claim(id).ok, false, '還是放不下就領不了');
    w.W.apply({ inv: { 'gift.card': -30 } }, '', 'test');
    t.eq(M(w).claim(id).ok, true, '清出空間之後可以領');
    t.eq([inv(w, 'gift.card'), inv(w, 'daily.tissue'), M(w).parcels().length], [980, 1, 0], '領到了');
    t.eq(M(w).claim(id).ok, false, '不能領第二次');
    t.eq(M(w).claim('nope').ok, false, '沒有的包裹領不了');
  }
  {
    // 取貨櫃上限
    const w = mk();
    let ok = 0;
    for (let i = 0; i < 60; i++) if (M(w).deliver({ items: [['gift.card', 1]] })) ok++;
    t.eq(ok, R.LIM.par, '待領包裹最多 ' + R.LIM.par + ' 包');
    t.ok(/滿/.test(M(w).err), '滿了會說原因');
    t.ok(w.W.store('mall').size() < 40000, '放滿也不超過 40,000 字元');
  }

  // ------------------------------------------------------------------
  t.section('線上商城：下單、付款、到貨');
  {
    const w = mk({ coin: 5000 }), ev = events(w), d0 = w.H.snap().day;
    t.ok(w.W.ui.open('mall.open', {}), 'mall.open 開得起來');
    t.eq(w.ui.title(), '線上商城', '標題');
    t.ok(w.ui.rows().length >= 10, '第一頁就有商品');
    w.ui.click('飲食用品');
    t.ok(clickRow(w, '隨身水壺'), '選分類、點商品');
    t.eq(w.ui.title(), '隨身水壺', '商品頁');
    t.ok(/175 NC/.test(w.ui.text()), '線上價 175');
    ck(w, 'plus');
    t.ok(/350 NC/.test(qa(w, 'sub')[0].textContent), '兩個的小計 350');
    ck(w, 'add');
    t.eq(w.ui.title(), '線上商城', '回到商城');
    t.ok(w.ui.text().indexOf('購物車（2）') >= 0, '購物車有 2 件');
    t.eq(store(w, 'mall').cart, { 'carry.bottle': 2 }, '購物車存起來了');
    t.eq(w.applied.length, 0, '放進購物車不花錢');
    w.ui.click('購物車（2）');
    t.ok(/應付金額390NC/.test(w.ui.text().replace(/\s/g, '')), '應付 390（350＋運費 40）');
    const pay = qa(w, 'pay')[0];
    t.ok(pay && !pay.disabled, '可以結帳');
    pay.click(); pay.click();
    t.eq(coin(w), 5000 - 390, '只扣一次 390');
    t.eq(w.applied.filter((a) => a.src === 'mall:order').length, 1, '一次結算');
    t.eq([led(w).amt, led(w).memo, led(w).src], [-390, '網購 2 件', 'mall:order'], '帳本有這一筆');
    t.ok(/^訂單 N\d{4}$/.test(w.ui.title()), '跳出電子收據');
    t.ok(/實付金額390NC/.test(w.ui.text().replace(/\s/g, '')), '收據上的金額');
    w.ui.close();
    const x = store(w, 'mall');
    t.eq([x.ord.length, x.par.length, x.cart, x.sp], [1, 1, {}, 350], '訂單、包裹都記了；購物車清空；累積消費 350');
    t.eq([x.ord[0].t, x.ord[0].d, x.ord[0].due, x.ord[0].st, x.ord[0].l], [390, d0, d0 + 1, 0, [['carry.bottle', 2, 175]]], '訂單內容');
    t.eq([x.par[0].d, x.par[0].it, x.par[0].o], [d0 + 1, [['carry.bottle', 2]], x.ord[0].id], '包裹隔天到');
    t.eq(inv(w, 'carry.bottle'), 0, '今天還沒到');
    t.eq(names(ev), ['buy', 'mall.order'], '發了 buy 與 mall.order');
    t.eq(ev[0][1].venue, 'mall.online', 'buy 事件的 venue');
    t.ok(/配送中/.test(w.ui.text()), '訂單頁顯示配送中');
    w.ui.closeAll();
    w.nextDay();
    t.eq(inv(w, 'carry.bottle'), 2, '隔天到貨');
    t.eq(store(w, 'mall').ord[0].st, 1, '訂單變成已送達');
    w.fire('day'); w.fire('load');
    t.eq(inv(w, 'carry.bottle'), 2, '重複處理不會多給');
    t.ok(w.toasts.some((x2) => /包裹到了/.test(x2)), '到貨有通知');
    t.eq(w.L.stat.get('mall.orders'), 1, '計數器');
    // 再買一次
    w.W.ui.open('mall.open', { arg: { tab: 'orders' } });
    ck(w, 'order'); ck(w, 'again');
    t.eq(store(w, 'mall').cart, { 'carry.bottle': 2 }, '「再買一次」把同樣的東西放回購物車');
    w.ui.closeAll();
    noWarn(w, '下單');
  }
  {
    // 錢不夠：按鈕鎖住、寫原因
    const w = mk({ coin: 100 });
    setStore(w, 'mall', (x) => { x.cart = { 'carry.camera': 1 }; });
    w.W.ui.open('mall.open', { arg: { tab: 'cart' } });
    const pay = qa(w, 'pay')[0];
    t.ok(pay.disabled && /霓幣不夠，還差 3,400 NC/.test(pay.textContent), '錢不夠：鎖住並寫差多少');
    t.eq(pay.click(), false, '點了沒反應');
    t.eq([coin(w), store(w, 'mall').ord.length], [100, 0], '沒有扣錢、沒有訂單');
    // 加減數量、清空
    ck(w, 'inc'); t.eq(store(w, 'mall').cart['carry.camera'], 2, '＋');
    ck(w, 'dec'); ck(w, 'dec'); t.eq(store(w, 'mall').cart, {}, '減到 0 就拿掉');
    w.ui.closeAll();
  }
  {
    // 重新整理：購物車、訂單、包裹都還在
    const w = mk({ coin: 9000 });
    setStore(w, 'mall', (x) => { x.cart = { 'carry.bag.backpack': 2 }; });
    const w2 = w.reload();
    w2.W.ui.open('mall.open', { arg: { tab: 'cart' } });
    t.ok(/城市後背包/.test(w2.ui.text()) && /1,200 NC/.test(w2.ui.text()), '重新整理後購物車還在');
    t.ok(/免運/.test(w2.ui.text()), '滿 1,000 免運');
    ck(w2, 'pay'); w2.ui.close();
    t.eq(coin(w2), 9000 - 1200, '付 1,200');
    t.eq([store(w2, 'mall').sp, store(w2, 'mall').cp], [1200, 1], '累積滿 1,000：拿到一張九折券');
    const w3 = w2.reload();
    t.eq([store(w3, 'mall').ord.length, store(w3, 'mall').par.length, store(w3, 'mall').cp], [1, 1, 1], '重新整理後訂單、包裹、優惠券都在');
    // 用九折券
    setStore(w3, 'mall', (x) => { x.cart = { 'carry.watch': 1 }; });
    w3.W.ui.open('mall.open', { arg: { tab: 'cart' } });
    w3.ui.click('使用商城九折優惠券');
    t.ok(/應付金額772NC/.test(w3.ui.text().replace(/\s/g, '')), '813 打九折（−81）＋運費 40＝772');
    const c0 = coin(w3);
    ck(w3, 'pay'); w3.ui.close();
    t.eq([c0 - coin(w3), store(w3, 'mall').cp, store(w3, 'mall').sp], [772, 0, 1932], '優惠券用掉一張；累積消費算折扣後的');
    w3.ui.closeAll(); w3.nextDay();
    t.eq([inv(w3, 'carry.bag.backpack'), inv(w3, 'carry.watch')], [2, 1], '兩張訂單都到了');
  }
  {
    // 付款被本體拒絕：整筆不算
    const w = mk({ coin: 5000 });
    setStore(w, 'mall', (x) => { x.cart = { 'carry.bottle': 1 }; });
    w.W.ui.open('mall.open', { arg: { tab: 'cart' } });
    w.state.coin = 10;   // 畫面開著的時候錢被別的地方花掉了
    ck(w, 'pay');
    t.eq([coin(w), store(w, 'mall').ord.length, store(w, 'mall').par.length, store(w, 'mall').cart], [10, 0, 0, { 'carry.bottle': 1 }], '付款失敗：沒有訂單、沒有包裹、購物車還在');
    t.ok(/沒有結帳成功/.test(w.ui.text()), '畫面上有說明');
    w.ui.closeAll();
  }
  {
    // 家具：交給住宅系統；沒有就寫開發中
    const w = mk();
    w.W.ui.open('mall.open', { arg: { grp: 'furn' } });
    const r = qa(w, 'furn')[0];
    t.ok(r && r.disabled && /開發中/.test(r.textContent), '家具目錄還沒有：鎖住並寫「開發中」');
    w.ui.closeAll();
    let called = 0;
    w.W.ui.reg('furn.order', () => { called++; });
    w.W.ui.open('mall.open', { arg: { grp: 'furn' } });
    ck(w, 'furn');
    t.eq(called, 1, '有家具目錄時會開它');
    w.ui.closeAll();
    // 包裹頁
    w.W.ui.open('mall.open', { arg: { tab: 'parcel' } });
    t.ok(/現在沒有包裹/.test(w.ui.text()), 'arg.tab＝parcel 直接開包裹頁');
    w.ui.closeAll();
  }
  {
    // 全城商品：別的資料包上架的東西也會出現（用一個小小的假資料包）
    const w = mk();
    w.window.NeonCatalog.add('core.testvase', { n: '測試花瓶', cat: '擺飾', p: 400, keep: 0, use: null, desc: '測試用。' });
    w.W.pack('core-zz', { items: {}, venues: [{ id: 'core.testshop', dist: 'core', near: [w.W.LOCS.core[0]], name: '測試店', en: 'TEST', cat: '購物', blurb: '測試', hours: [8, 22], rooms: [['a', '店面']], objs: [{ code: 'TS-001', room: 'a', name: '架子', art: '🧺', type: 'goods', desc: '測試', goods: ['core.testvase'], actions: [{ id: 'shop', label: '買', shop: { title: '架子', goods: ['core.testvase'] } }] }] }] });
    w.W.ui.open('mall.open', { arg: { grp: 'city' } });
    await w.flush();
    t.ok(!!rowBy(w, '測試花瓶'), '各區商品裡看得到別的資料包的商品');
    t.eq(M(w).price('core.testvase'), 500, '照同一條公式定價');
    t.ok(M(w).sellPrice('core.testvase') > 0, '也可以拿去二手賣');
    w.ui.closeAll();
  }

  // ------------------------------------------------------------------
  t.section('手機 App 與通知（NeonPhone 用小替身）');
  {
    const phone = { apps: [], notes: [], opened: 0 };
    const w = mk({ inv: { 'gift.card': 995 } }, (w1) => { w1.window.NeonPhone = { app: (d) => { phone.apps.push(d); }, notify: (o) => { phone.notes.push(o); }, open: () => { phone.opened++; } }; });
    t.eq(phone.apps.map((a) => [a.id, a.n]), [['shop', 'NEON SHOP']], '登記了手機 App：shop／NEON SHOP');
    t.eq(typeof phone.apps[0].icon, 'string', '有圖示');
    t.eq(phone.apps[0].badge(), 0, '沒有包裹時徽章是 0');
    phone.apps[0].open();
    t.eq(w.ui.title(), '線上商城', '從手機開 App 就是線上商城');
    w.ui.closeAll();
    M(w).deliver({ items: [['gift.card', 10]] });
    t.eq(phone.apps[0].badge(), 0, '還在路上不算');
    w.nextDay();
    t.eq(phone.apps[0].badge(), 1, '待領的包裹會亮徽章');
    t.ok(phone.notes.length >= 1 && phone.notes.every((n) => n.app === 'shop' && typeof n.text === 'string' && n.text), '到貨會發手機通知');
    noWarn(w, '手機');
  }
  {
    // NeonPhone 的函式出錯也不會弄壞商城
    const w = mk({}, (w1) => { w1.window.NeonPhone = { app: () => { throw new Error('boom'); }, notify: () => { throw new Error('boom'); } }; });
    M(w).deliver({ items: [['gift.card', 1]] }); w.nextDay();
    t.eq(inv(w, 'gift.card'), 1, '通知出錯，東西照樣送到');
  }

  // ------------------------------------------------------------------
  t.section('規則：二手與回收');
  const cam = it('carry.camera');
  t.eq(R.sellWhy('carry.camera', cam, def('carry.camera'), {}), '', '相機可以賣');
  t.ok(R.sellWhy('carry.phone', it('carry.phone'), def('carry.phone'), {}), '基本配備不能賣');
  t.ok(R.sellWhy('gift.card', it('gift.card'), null, {}) === '', '20 元的卡片剛好可以賣');
  t.ok(R.sellWhy('cvs.candy', it('cvs.candy'), null, {}), '太便宜又是吃的：不收');
  t.ok(/吃的/.test(R.sellWhy('tea.coffee', it('tea.coffee'), null, {})), '吃的喝的不收');
  t.ok(/會壞/.test(R.sellWhy('gift.flower', it('gift.flower'), null, {})), '鮮花會壞，不收');
  t.ok(R.sellWhy('wrap.gift.plush', { n: 'x', p: 300 }, null, {}), '包裝好的禮物不收');
  t.ok(R.sellWhy('quest.medal', { n: '獎牌', cat: '紀念', p: 5000 }, null, {}), '不是店裡買得到的東西不收（任務獎勵換不了錢）');
  t.ok(R.sellWhy('zzz.none', null, null, {}), '目錄沒有的不收');
  t.eq([R.instantUnit(2800, 1, 1, 1820), R.instantUnit(2800, 1, 0, 1820), R.instantUnit(2800, 1, 0.5, 1820), R.instantUnit(100, 1, 1, 65)], [448, 224, 336, 16], '賣給店家：基準價 16%；用過的照耐用度打折（最少五折）');
  t.eq([R.instantUnit(2800, 4, 1, 1820), R.instantUnit(2800, 0.1, 1, 1820), R.instantUnit(2800, NaN, 1, 1820)], [537, 224, 448], '賣價修正值限制在 0.5–1.2');
  t.eq([R.instantUnit(2800, 1.2, 1, 455), R.instantUnit(100, 1, 1, 1), R.instantUnit(100, 1, 1, 2)], [273, 0, 1], '一定不超過城裡最低買價的六成');
  t.eq([R.listUnit(2800, 'fast', 1, 1, 1820), R.listUnit(2800, 'fair', 1, 1, 1820), R.listUnit(2800, 'high', 1, 1, 1820), R.listUnit(2800, 'nope', 1, 1, 1820)], [560, 728, 896, 728], '寄賣三種定價：20%／26%／32%');
  t.eq(R.listUnit(2800, 'high', 1.2, 1, 1820), 1075, '寄賣也有修正值');
  t.eq([R.fee(100), R.fee(896), R.fee(10), R.fee(0)], [5, 45, 1, 0], '手續費 5%（最少 1）');
  t.eq([R.listChance('fast', 1), R.listChance('fast', 2), R.listChance('fair', 1), R.listChance('fair', 3), R.listChance('high', 1), R.listChance('high', 3), R.listChance('high', 4), R.listChance('high', 0)], [0.85, 1, 0.5, 0.9, 0.25, 0.55, 0, 0], '每天成交的機會');
  t.eq([R.listSold('fair', 1, () => 0.49), R.listSold('fair', 1, () => 0.5), R.listSold('fast', 2, () => 0.999)], [true, false, true], '用給的亂數決定（同樣的亂數同樣的結果）');
  {
    // 機率大致符合（用種子亂數跑一千次）
    const cnt = { fast: 0, fair: 0, high: 0 };
    for (let i = 0; i < 1000; i++) Object.keys(cnt).forEach((k) => { let sold = false; for (let d = 1; d <= 3 && !sold; d++) sold = R.listSold(k, d, W0.rng('t:' + k + ':' + i + ':' + d)); if (sold) cnt[k]++; });
    t.ok(cnt.fast === 1000 && cnt.fair > 960 && cnt.fair < 1000 && cnt.high > 750 && cnt.high < 850, '三天內成交率：快賣一定賣掉、一般約 99%、開高約 80%（' + JSON.stringify(cnt) + '）');
  }
  t.eq([R.recycleUnit(2800), R.recycleUnit(100), R.recycleUnit(19), R.recycleUnit(1), R.recycleUnit(0)], [140, 5, 1, 1, 0], '回收金：基準價 5%（最少 1）');
  t.eq(R.recycleWhy('daily.tissue', it('daily.tissue'), null), '', '日用品可以回收');
  t.ok(R.recycleWhy('carry.key', it('carry.key'), def('carry.key')) && R.recycleWhy('cvs.water', it('cvs.water'), null) && R.recycleWhy('wrap.gift.plush', { p: 300 }, null) && R.recycleWhy('carry.ticket', it('carry.ticket'), def('carry.ticket')), '基本配備、吃的、包好的禮物、沒有價錢的東西不能回收');
  t.eq([R.dayLeft([3, 5], 3, 12), R.dayLeft([2, 12], 3, 12), R.dayLeft([3, 12], 3, 12), R.dayLeft(null, 3, 12), R.dayLeft([3, 99], 3, 12)], [7, 12, 0, 12, 0], '每天的上限（換日歸零）');

  t.section('鑽漏洞：買來轉賣一定賠');
  {
    const w = mk();
    await w.W.loadAll();
    const C = w.window.NeonCatalog, ids = Object.keys(C.items);
    const scan = (label) => {
      const bad = [];
      ids.forEach((id) => {
        const mb = M(w).minBuy(id), on = M(w).price(id);
        ['shop', 'fast', 'fair', 'high'].forEach((how) => { const u = M(w).sellPrice(id, how); if (u > 0 && !(u < mb && u < on)) bad.push(id + ':' + how + ':' + u + '>=' + mb); });
        const rw = R.recycleWhy(id, C.items[id], M(w).defOf(id));
        if (!rw && !(R.recycleUnit(C.items[id].p) <= mb)) bad.push(id + ':recycle');
      });
      t.eq(bad, [], label + '：所有物品（' + ids.length + ' 樣）二手價都低於城裡最低買價');
    };
    scan('平常');
    t.eq([M(w).minBuy('carry.camera'), M(w).sellPrice('carry.camera'), M(w).sellPrice('carry.camera', 'high')], [1820, 448, 896], '相機：最低買價 1,820（灰線）；店家 448；開高 896');
    w.W.mods.push((key) => (key === 'sell' ? 4 : null));
    scan('賣價修正值開到最大');
    w.W.mods.push((key) => (key === 'price' ? 0.25 : null));
    scan('再加上全城打到最低折扣');
    t.ok(M(w).sellPrice('carry.camera', 'high') < M(w).minBuy('carry.camera'), '最極端的情況也一樣');
    t.eq([M(w).sellPrice('carry.phone'), M(w).sellPrice('cvs.water'), M(w).sellPrice('zzz')], [0, 0, 0], '不收的東西價錢是 0');
  }
  {
    // 真的走一遍：線上買 → 隔天到 → 賣給店家
    const w = mk({ coin: 10000 });
    setStore(w, 'mall', (x) => { x.cart = { 'carry.camera': 1 }; });
    w.W.ui.open('mall.open', { arg: { tab: 'cart' } }); ck(w, 'pay'); w.ui.closeAll();
    w.nextDay();
    w.W.ui.open('mall.sell', { venue: 'carry.shop' });
    clickRow(w, '隨身相機'); ck(w, 'confirm');
    t.eq(inv(w, 'carry.camera'), 0, '賣掉了');
    t.eq(coin(w), 10000 - 3500 + 448, '買 3,500、賣 448：賠 3,052');
    w.ui.closeAll();
  }

  t.section('二手：賣給店家');
  {
    const w = mk({ coin: 100, inv: { 'carry.camera': 2, 'daily.shampoo': 20, 'cvs.water': 3, 'carry.phone': 1 } }), ev = events(w);
    // 從手機開：不能當場賣，告訴玩家去哪裡
    w.W.ui.open('mall.sell', {});
    w.ui.click('賣給店家');
    t.ok(/隨身小舖/.test(w.ui.text()) && /二手/.test(w.ui.text()), '不在店裡：寫清楚要去哪裡');
    t.eq(qa(w, 'sell-now').length, 0, '沒有可以按的賣出列');
    w.ui.closeAll();
    // 在店裡
    w.W.ui.open('mall.sell', { venue: 'carry.shop' });
    t.eq(qa(w, 'sell-now').length, 2, '店家收兩樣（相機、洗髮精）');
    t.ok(/這些不收/.test(w.ui.text()) && w.ui.text().indexOf(w.window.NeonCatalog.name('cvs.water')) >= 0 && /吃的、喝的不收/.test(w.ui.text()), '不收的也列出來並寫原因');
    const m0 = w.H.snap().min;
    clickRow(w, '隨身相機');
    t.ok(/448 NC/.test(w.ui.text()), '店家出價 448');
    ck(w, 'plus');
    t.ok(/896 NC/.test(w.ui.text()), '兩個 896');
    const b = qa(w, 'confirm')[0]; b.click(); b.click();
    t.eq([coin(w), inv(w, 'carry.camera')], [100 + 896, 0], '只成交一次');
    t.eq([led(w).amt, led(w).src], [896, 'mall:sell'], '帳本有收入');
    t.ok(/二手賣出/.test(led(w).memo), '帳本備註');
    t.eq(w.H.snap().min - m0, 5, '花 5 分鐘');
    t.eq(names(ev), ['mall.sold'], '發 mall.sold');
    t.eq(ev[0][1], { id: 'carry.camera', n: 2, amt: 896, how: 'shop' }, '事件內容');
    // 每天上限 12 件
    clickRow(w, '洗髮精');
    t.ok(/最多 10 個/.test(w.ui.text()), '今天只剩 10 件的額度');
    for (let i = 0; i < 20; i++) ck(w, 'plus');
    ck(w, 'confirm');
    t.eq(inv(w, 'daily.shampoo'), 10, '賣了 10 瓶');
    t.eq(store(w, 'mall').sold, [w.H.snap().day, 12], '今天 12 件');
    t.ok(qa(w, 'sell-now')[0].disabled && /收滿/.test(qa(w, 'sell-now')[0].textContent), '收滿了：鎖住並寫原因');
    w.ui.closeAll(); w.nextDay();
    w.W.ui.open('mall.sell', { venue: 'carry.shop' });
    t.ok(!qa(w, 'sell-now')[0].disabled, '隔天又可以賣');
    w.ui.closeAll();
    noWarn(w, '賣給店家');
  }

  t.section('二手：上架寄賣');
  {
    const run = (tier) => {
      const w = mk({ coin: 0, inv: { 'carry.guitar': 1 } }), ev = events(w);
      w.W.ui.open('mall.sell', {});
      t.ok(qa(w, 'sell-list').length === 1, '從手機可以上架');
      ck(w, 'sell-list');
      w.ui.click(M(w).D.TIERS[tier].n);
      ck(w, 'confirm');
      const l = store(w, 'mall').lst[0];
      t.eq([inv(w, 'carry.guitar'), l.it, l.n, l.t, l.u], [0, 'carry.guitar', 1, tier, R.listUnit(1800, tier, 1, 1, 1170)], tier + '：東西先交出去、照定價上架');
      t.eq(coin(w), 0, '上架不會先拿到錢');
      w.ui.closeAll();
      w.fire('day'); w.fire('load');
      t.eq(store(w, 'mall').lst.length, 1, '同一天不會結算');
      let days = 0;
      while (store(w, 'mall').lst.length && days < 6) { w.nextDay(); days++; w.fire('day'); }
      const sold = ev.filter((e) => e[0] === 'mall.sold');
      const net = l.u - R.fee(l.u);
      return { w, days, sold, net, coin: coin(w), inv: inv(w, 'carry.guitar'), hist: store(w, 'mall').hist };
    };
    const a = run('fast');
    t.ok(a.days <= 2 && a.sold.length === 1 && a.coin === a.net && a.inv === 0, '快賣價：兩天內賣掉，入帳＝定價扣 5%（' + a.net + '）');
    t.eq([led(a.w).amt, led(a.w).src], [a.net, 'mall:sold'], '帳本記成交');
    t.ok(/二手成交/.test(led(a.w).memo), '帳本備註');
    t.eq(a.w.applied.filter((x) => x.src === 'mall:sold').length, 1, '只入帳一次');
    const b = run('fast');
    t.eq([b.days, b.coin], [a.days, a.coin], '同樣的存檔、同樣的結果（不靠重新整理重骰）');
    const h = run('high');
    t.ok(h.days <= 3, '最多等三天');
    t.ok((h.sold.length === 1 && h.coin === h.net && h.inv === 0) || (h.sold.length === 0 && h.coin === 0 && h.inv === 1), '開高：不是賣掉入帳，就是三天後原封退回');
    t.ok(h.hist.length === 1 && (h.hist[0].k === 's' || h.hist[0].k === 'r'), '紀錄只有一筆');
    noWarn(a.w, '寄賣');
  }
  {
    // 結果固定：重新整理不會改變哪一天成交
    const w = mk({ coin: 0, inv: { 'carry.tablet': 1 } });
    w.W.ui.open('mall.sell', {}); ck(w, 'sell-list'); w.ui.click('開高一點'); ck(w, 'confirm'); w.ui.closeAll();
    const play = (wx) => { let d = 0; while (store(wx, 'mall').lst.length && d < 6) { wx.nextDay(); d++; } return [d, coin(wx), inv(wx, 'carry.tablet')]; };
    const r1 = play(w.reload()), r2 = play(w.reload()), r3 = (() => { const wx = w.reload(); wx.state.day += 6; wx.fire('day'); return [coin(wx), inv(wx, 'carry.tablet'), store(wx, 'mall').lst.length]; })();
    t.eq(r1, r2, '兩次重新整理：同一天、同樣的結果');
    t.eq(r3, [r1[1], r1[2], 0], '一次跳過好幾天：結果也一樣，而且一定結束');
  }
  {
    // 上限、下架、退回放不下
    const w = mk({ coin: 0, inv: { 'carry.ring': 9, 'carry.watch': 1, 'carry.necklace': 1, 'carry.bracelet': 1, 'carry.earring': 1, 'carry.hat.bucket': 1 } });
    w.W.ui.open('mall.sell', {});
    ['戒指', '手錶', '項鍊', '手鏈', '耳'].forEach((nm) => { w.ui.click('上架寄賣'); clickRow(w, nm); if (nm === '戒指') { for (let i = 0; i < 9; i++) ck(w, 'plus'); } ck(w, 'confirm'); });
    const x = store(w, 'mall');
    t.eq(x.lst.length, 5, '上架了 5 格');
    t.eq(x.lst[0].n, 5, '一格最多 5 個');
    w.ui.click('上架寄賣');
    t.ok(qa(w, 'sell-list').every((r) => r.disabled) && /寄賣格滿了/.test(w.ui.text()), '滿 5 格：其他的鎖住並寫原因');
    w.ui.click('我的寄賣');
    t.eq(qa(w, 'listing').length, 5, '我的寄賣列出 5 格');
    ck(w, 'listing', 0);
    t.eq([inv(w, 'carry.ring'), store(w, 'mall').lst.length], [9, 4], '下架：東西回到背包');
    t.eq(coin(w), 0, '下架不會拿到錢');
    w.ui.closeAll();
    noWarn(w, '寄賣上限');
  }
  {
    // 退回時背包放不下：改放取貨櫃，不會不見
    const w = mk({ coin: 0, inv: { 'daily.shampoo': 5 } });
    setStore(w, 'mall', (x) => { x.seq = 1; x.lst = [{ id: 'L1', it: 'daily.shampoo', n: 5, u: 999999, t: 'high', d: w.H.snap().day, ld: w.H.snap().day }]; });
    w.state.inv['daily.shampoo'] = 997;
    // 把機率壓到賣不掉：三天都用同一個世界，直接看結果
    const before = coin(w);
    w.nextDay(); w.nextDay(); w.nextDay();
    const x = store(w, 'mall');
    if (coin(w) === before) {
      t.eq([x.lst.length, x.par.length, x.par[0] && x.par[0].st, inv(w, 'daily.shampoo')], [0, 1, 1, 997], '退回放不下：留在取貨櫃');
      w.state.inv['daily.shampoo'] = 10;
      t.eq(M(w).claim(x.par[0].id).ok, true, '清出空間後領得回來');
      t.eq(inv(w, 'daily.shampoo'), 15, '東西沒有不見');
    } else {
      t.ok(coin(w) > before && x.lst.length === 0, '（這個種子賣掉了）入帳一次');
    }
  }

  t.section('回收');
  {
    const w = mk({ coin: 0, inv: { 'daily.tissue': 30, 'carry.camera': 1, 'cvs.water': 1, 'carry.key': 1 } }), ev = events(w);
    w.W.ui.open('mall.sell', { venue: 'carry.shop', arg: { mode: 'recycle' } });
    t.eq(qa(w, 'recycle').length, 2, '可以回收兩樣（面紙、相機）');
    clickRow(w, '隨身相機');
    t.eq([coin(w), inv(w, 'carry.camera')], [140, 0], '回收相機拿 140');
    t.eq([led(w).amt, led(w).src], [140, 'mall:recycle'], '帳本');
    for (let i = 0; i < 25; i++) clickRow(w, '面紙');
    t.eq([inv(w, 'daily.tissue'), coin(w)], [30 - 19, 140 + 19], '每天最多回收 20 件（相機 1＋面紙 19）');
    t.ok(qa(w, 'recycle')[0].disabled, '回收滿了：鎖住');
    t.eq(names(ev).filter((e) => e === 'mall.recycle').length, 20, '發了 20 次 mall.recycle');
    w.ui.closeAll(); w.nextDay();
    w.W.ui.open('mall.sell', { arg: { mode: 'recycle' } });
    t.ok(!qa(w, 'recycle')[0].disabled, '隔天可以再回收（回收不用在店裡）');
    w.ui.closeAll();
    noWarn(w, '回收');
  }

  // ------------------------------------------------------------------
  t.section('規則：禮物包裝');
  t.eq([R.wrapId('gift.flower'), R.wrapId('wrap.gift.flower'), R.wrapId('bad'), R.wrapId('a.' + 'x'.repeat(40)), R.wrapId('abc.' + 'x'.repeat(36))], ['wrap.gift.flower', '', '', '', 'wrap.abc.' + 'x'.repeat(36)], '包好的禮物代號；已經包好的、代號太長的不能包');
  t.eq([R.innerOf('wrap.gift.flower'), R.innerOf('gift.flower')], ['gift.flower', ''], '還原裡面的東西');
  const P = M(w0).D.PAPERS, RB = M(w0).D.RIBBONS, CD = M(w0).D.CARDS;
  t.eq([P.length, RB.length, CD.length], [6, 5, 4], '6 種包裝紙、5 種緞帶、卡片 3 種＋不放');
  t.eq([R.wrapCost('kraft', 'cream', ''), R.wrapCost('neon', 'gold', 'star'), R.wrapCost('nope', 'cream', ''), R.wrapCost('kraft', 'nope', ''), R.wrapCost('kraft', 'cream', 'nope')], [20, 50, -1, -1, -1], '包裝費＝包裝紙＋緞帶＋卡片');
  t.ok(P.every((p) => R.wrapCost(p[0], 'cream', '') >= 20) && P.every((p) => /^#[0-9A-F]{6}$/i.test(p[3])), '最便宜也要 20');
  t.eq([R.giftBonus(['kraft', 'cream', '', '']), R.giftBonus(['neon', 'cream', '', '']), R.giftBonus(['kraft', 'cream', 'plain', M(w0).D.MSGS[0]]), R.giftBonus(['neon', 'gold', 'star', '自己寫的一句話']), R.giftBonus(null)], [1.15, 1.2, 1.25, 1.35, 1.15], '送禮加成 1.15–1.35');
  t.eq([R.giftBump(180, 1.15), R.giftBump(20, 1.15), R.giftBump(3200, 1.35), R.giftBump(0, 1)], [{ fam: 2, close: 2 }, { fam: 2, close: 1 }, { fam: 2, close: 5 }, { fam: 2, close: 1 }], '收禮的人加多少（有上限）');
  t.eq([R.cleanMsg('  謝謝\n你 <b> '), R.cleanMsg('一'.repeat(60)).length, R.cleanMsg(null)], ['謝謝 你 b', 40, ''], '卡片留言：去掉換行與角括號、最多 40 字');
  t.ok(R.wrapWhy('carry.phone', it('carry.phone'), def('carry.phone')) && R.wrapWhy('top.egg', it('top.egg'), null) && R.wrapWhy('wrap.gift.plush', { p: 300 }, null) && !R.wrapWhy('gift.plush', it('gift.plush'), null), '基本配備、太便宜的、已經包好的不能包');
  t.eq(t.simp(JSON.stringify(M(w0).D)), [], '包裝與留言的文字沒有簡體字');
  t.ok(M(w0).D.MSGS.length >= 6 && M(w0).D.MSGS.every((m) => m.length <= 40), '現成的留言都在 40 字以內');
  t.ok(/^<svg[\s\S]*<\/svg>$/.test(R.giftSvg('star', 'gold', 'leaf')) && !/undefined|NaN/.test(P.map((p) => RB.map((r) => CD.map((c) => R.giftSvg(p[0], r[0], c[0])).join('')).join('')).join('')), '禮物預覽圖每一種組合都畫得出來');

  t.section('禮物包裝：包、看、拆、送');
  {
    const npc = { bumps: [], mem: [], here: [{ id: 'npc.cheng', n: '阿澄', job: '店員', adult: true }, { id: 'npc.kid', n: '小安', job: '學生', adult: false }, { id: 'npc.new', n: '陌生人', job: '路人', adult: true }] };
    const w = mk({ coin: 1000, inv: { 'gift.plush': 2, 'carry.phone': 1, 'top.egg': 3 } }), ev = events(w);
    w.W.ui.open('gift.wrap', { venue: 'carry.shop' });
    t.eq(w.ui.title(), '禮物包裝', '開得起來');
    t.eq(qa(w, 'pick').length, 1, '只有一樣可以包（基本配備、雞蛋不行）');
    ck(w, 'pick');
    w.ui.click('星空藍'); w.ui.click('金色'); w.ui.click('星星小卡'); w.ui.click('留言 2');
    t.ok(w.ui.text().indexOf(M(w).D.MSGS[1]) >= 0, '卡片預覽出現選的留言');
    const inp = qa(w, 'own')[0];
    inp.value = '  謝謝你教我修腳踏車  '; inp.dispatchEvent({ type: 'input' });
    t.eq(qa(w, 'card-text')[0].textContent, '謝謝你教我修腳踏車', '自己寫的留言會即時顯示');
    t.ok(/42 NC/.test(w.ui.text()) && /×1.3/.test(w.ui.text()), '費用 20＋12＋10＝42；加成 ×1.3');
    const m0 = w.H.snap().min, wb = qa(w, 'wrap')[0];
    wb.click(); wb.click();
    t.eq([coin(w), inv(w, 'gift.plush'), inv(w, 'wrap.gift.plush')], [958, 1, 1], '付 42、交出一個、拿到一個包好的');
    t.eq(w.H.snap().min - m0, 10, '花 10 分鐘');
    t.eq([led(w).amt, led(w).src], [-42, 'mall:wrap'], '帳本');
    t.eq(w.applied.filter((a) => a.src === 'mall:wrap').length, 1, '一次結算');
    t.eq(w.window.NeonCatalog.name('wrap.gift.plush'), '包裝好的' + it('gift.plush').n, '包好的禮物在目錄裡有名字');
    t.eq(M(w).giftInfo('wrap.gift.plush'), { wrapped: true, inner: 'gift.plush', n: it('gift.plush').n, paper: 'star', ribbon: 'gold', card: 'star', msg: '謝謝你教我修腳踏車', bonus: 1.3 }, 'NeonMall.giftInfo');
    t.eq(M(w).giftInfo('gift.plush'), null, '沒包的東西是 null');
    t.eq(names(ev), ['mall.wrap'], '發 mall.wrap');
    t.eq([M(w).sellPrice('wrap.gift.plush'), M(w).price('wrap.gift.plush') > 0 && R.onlineWhy('wrap.gift.plush', w.window.NeonCatalog.get('wrap.gift.plush'), null, {}) !== ''], [0, true], '包好的禮物不能賣、也不上架');
    // 重新整理
    const w2 = w.reload();
    t.eq(w2.window.NeonCatalog.name('wrap.gift.plush'), '包裝好的' + it('gift.plush').n, '重新整理後名字還在');
    t.eq(M(w2).giftInfo('wrap.gift.plush').msg, '謝謝你教我修腳踏車', '重新整理後卡片留言還在');
    // 沒有 NeonNPC：送禮寫開發中；拆開可以用
    w2.W.ui.open('gift.wrap', { venue: 'carry.shop' });
    t.eq(qa(w2, 'gift').length, 1, '列出包好的禮物');
    ck(w2, 'gift');
    t.ok(/謝謝你教我修腳踏車/.test(w2.ui.text()), '看得到卡片');
    t.ok(/開發中/.test(w2.ui.text()), '還沒有人物系統：送禮寫「開發中」');
    w2.ui.closeAll();
    // 有 NeonNPC（小替身）
    w2.window.NeonNPC = { at: (vid) => (vid === 'carry.shop' ? npc.here : []), rel: (id) => ({ met: id !== 'npc.new' }), bump: (id, d, why) => { npc.bumps.push([id, JSON.parse(JSON.stringify(d)), why]); }, remember: (id, tx) => { npc.mem.push([id, tx]); } };
    w2.W.ui.open('gift.wrap', {});
    ck(w2, 'gift');
    t.ok(/當面送/.test(w2.ui.text()) && qa(w2, 'give').length === 0, '不在場所裡（從手機開）：告訴玩家要當面送');
    w2.ui.closeAll();
    const ev2 = events(w2);
    w2.W.ui.open('gift.wrap', { venue: 'carry.shop' });
    ck(w2, 'gift');
    t.eq(qa(w2, 'give').map((r) => r.textContent.indexOf('阿澄') >= 0), [true], '只能送給在場、認識的成年人（未成年、不認識的不列）');
    const mood0 = w2.H.snap().mood;
    ck(w2, 'give');
    t.eq(inv(w2, 'wrap.gift.plush'), 0, '禮物送出去了');
    t.eq(npc.bumps, [['npc.cheng', R.giftBump(260, 1.3), '收到包裝好的禮物']], '對方的熟悉與親近照公式加（260 的禮物 ×1.3）');
    t.eq(npc.bumps[0][1], { fam: 2, close: 4 }, '數字');
    t.eq(npc.mem.length, 1, '對方會記得');
    t.ok(w2.H.snap().mood > mood0, '送禮自己心情也變好');
    t.eq(names(ev2), ['mall.gift'], '發 mall.gift');
    t.eq(M(w2).giftInfo('wrap.gift.plush').msg, '', '送掉之後留言紀錄清掉');
    // 三天內不能再送同一個人
    ck(w2, 'pick'); ck(w2, 'wrap');
    ck(w2, 'gift');
    t.ok(qa(w2, 'give')[0].disabled && /過幾天/.test(qa(w2, 'give')[0].textContent), '三天內再送同一個人：鎖住並寫原因');
    // 拆開
    const c1 = coin(w2);
    ck(w2, 'unwrap');
    t.eq([inv(w2, 'gift.plush'), inv(w2, 'wrap.gift.plush'), coin(w2)], [1, 0, c1], '拆開拿回原本的東西，包裝費不退');
    w2.ui.closeAll();
    w2.nextDay(); w2.nextDay(); w2.nextDay();
    w2.W.ui.open('gift.wrap', { venue: 'carry.shop' }); ck(w2, 'pick'); ck(w2, 'wrap'); ck(w2, 'gift');
    t.ok(!qa(w2, 'give')[0].disabled, '過了三天可以再送');
    w2.ui.closeAll();
    noWarn(w2, '禮物');
  }
  {
    // 錢不夠不能包；包裝不會憑空變出東西
    const w = mk({ coin: 10, inv: { 'gift.cookie': 1 } });
    w.W.ui.open('gift.wrap', {}); ck(w, 'pick');
    t.ok(qa(w, 'wrap')[0].disabled && /霓幣不夠/.test(qa(w, 'wrap')[0].textContent), '錢不夠：鎖住並寫原因');
    w.ui.closeAll();
    t.eq([inv(w, 'gift.cookie'), inv(w, 'wrap.gift.cookie'), coin(w)], [1, 0, 10], '什麼都沒變');
  }

  // ------------------------------------------------------------------
  t.section('試衣間');
  {
    const outs = [];
    for (let o = 0; o < 7; o++) for (let a = 0; a < 7; a++) outs.push(R.doll({ skin: o % 6, hc: a, hb: o * 3, outfit: o, acc: a }, []));
    t.ok(outs.every((s) => /^<svg[\s\S]*<\/svg>$/.test(s) && !/undefined|NaN/.test(s)), '每一種服裝×配件都畫得出來');
    t.ok(new Set(outs).size === 49, '49 種組合畫出來都不一樣');
    const full = R.doll({ outfit: 2 }, [{ slot: 'head', kind: '帽子', c: '#D9B58A', draw: 'hat' }, { slot: 'hair', kind: '蝴蝶結', c: '#C8463E' }, { slot: 'face', kind: '眼鏡', c: '#111111' }, { slot: 'ears', c: '#41E8FF' }, { slot: 'top', kind: '連身裝', c: '#F3E6B0' }, { slot: 'outer', c: '#2B2B33' }, { slot: 'shoes', c: '#F4F1EA' }, { slot: 'jewel', kind: '項鍊' }, { slot: 'watch' }, { slot: 'bag', kind: '背包', c: '#5C7FA8' }, { slot: 'hand', kind: '雨傘', draw: 'umb' }, { slot: 'inst', c: '#8A5A3C' }, { slot: 'carry', c: '#ff0000' }]);
    t.ok(/#F3E6B0/.test(full) && /#5C7FA8/.test(full) && /#D9B58A/.test(full) && /#C8463E/.test(full) && !/#ff0000/.test(full) && !/undefined|NaN/.test(full), '裝備會畫在角色身上（放包裡的不畫）');
    t.ok(!/undefined|NaN/.test(R.doll(null, null) + R.doll({ outfit: 99, acc: -3, skin: 'x' }, [null, {}, { slot: 'bag', c: 'red' }])), '壞資料也畫得出來');
  }
  {
    const w = mk(), ev = events(w);
    w.W.ui.open('fit.room', { venue: 'carry.shop' });
    t.eq(w.ui.title(), '試衣間', '開得起來');
    t.ok(qa(w, 'wear')[0].disabled && /已經穿在身上/.test(qa(w, 'wear')[0].textContent), '跟現在一樣：不用換');
    w.ui.click('西裝'); w.ui.click('配件 3');
    t.ok(/試穿中/.test(w.ui.text()), '預覽變成試穿中');
    t.eq(w.H.snap().av.outfit, 0, '試穿不會真的換');
    const m0 = w.H.snap().min, wb = qa(w, 'wear')[0];
    wb.click(); wb.click();
    t.eq([w.H.snap().av.outfit, w.H.snap().av.acc], [2, 3], '換上了');
    t.eq(w.H.snap().min - m0, 10, '花 10 分鐘（只算一次）');
    t.eq(names(ev), ['mall.fit'], '發 mall.fit');
    // 存穿搭
    w.ui.click('連帽衫'); ck(w, 'save-look');
    w.ui.click('白袍'); w.ui.click('配件 6'); ck(w, 'save-look');
    ck(w, 'save-look');
    t.ok(/已經存過/.test(w.ui.text()), '同一套不會存兩次');
    t.eq(store(w, 'mall.gear').looks.map((l) => [l.o, l.a]), [[1, 3], [6, 6]], '存了兩套');
    w.ui.closeAll();
    const w2 = w.reload();
    t.eq([w2.H.snap().av.outfit, store(w2, 'mall.gear').looks.length], [2, 2], '重新整理後衣服與穿搭方案都在');
    // 從手機開（不在試衣間、不在家）：可以看、可以存，不能換
    w2.W.ui.open('fit.room', {});
    ck(w2, 'look-try', 1);
    t.ok(/白袍/.test(qa(w2, 'fit-info')[0].textContent), '叫出存過的穿搭');
    t.ok(qa(w2, 'wear')[0].disabled && /試衣間或回家/.test(qa(w2, 'wear')[0].textContent), '不在試衣間：鎖住並寫要去哪裡');
    ck(w2, 'look-del', 0);
    t.eq(store(w2, 'mall.gear').looks.map((l) => [l.o, l.a]), [[6, 6]], '刪掉一套');
    w2.ui.closeAll();
    // 在家可以換
    w2.nextDay();
    t.eq(w2.H.snap().atHome, true, '（睡醒在家）');
    w2.W.ui.open('fit.room', {});
    ck(w2, 'look-try', 0); ck(w2, 'wear');
    t.eq([w2.H.snap().av.outfit, w2.H.snap().av.acc], [6, 6], '在家也可以換');
    // 太晚了
    w2.ui.click('西裝'); w2.setMin(1436); w2.ui.click('配件 1');
    t.ok(qa(w2, 'wear')[0].disabled && /太晚/.test(qa(w2, 'wear')[0].textContent), '今天來不及：鎖住並寫原因');
    w2.ui.closeAll();
    // 穿搭最多 8 套
    const w3 = mk();
    w3.W.ui.open('fit.room', { venue: 'x' });
    for (let o = 0; o < 7; o++) for (let a = 0; a < 2; a++) { w3.ui.click(w3.H.avOpts().outfit[o]); w3.ui.click(a ? '配件 1' : '無'); ck(w3, 'save-look'); }
    t.eq(store(w3, 'mall.gear').looks.length, 8, '穿搭方案最多 8 套');
    t.ok(qa(w3, 'save-look')[0].disabled, '滿了：鎖住');
    w3.ui.closeAll();
    noWarn(w2, '試衣間');
  }

  // ------------------------------------------------------------------
  t.section('規則：隨身裝備');
  const D = (id) => GEAR[id] || null;
  {
    const invAll = {}; Object.keys(GEAR).forEach((id) => { invAll[id] = 1; });
    const g = { on: {}, bag: [], dur: {} };
    t.eq(R.capOf(g, D), 4, '沒有包：口袋 4 樣');
    ['carry.camera', 'carry.bottle', 'carry.wallet', 'carry.passport'].forEach((id) => R.equip(g, id, D, invAll));
    t.eq(g.bag.length, 4, '帶了 4 樣');
    t.ok(!R.equip(g, 'carry.thermos', D, invAll).ok && /放不下/.test(R.equip(g, 'carry.thermos', D, invAll).err), '第 5 樣放不下，並說明原因');
    t.ok(!R.equip(g, 'carry.camera', D, invAll).ok, '同一樣不能帶兩次');
    t.eq(R.equip(g, 'carry.bag.shoulder', D, invAll), { off: [], slot: 'bag', ok: true, err: '' }, '背上肩背包');
    t.eq(R.capOf(g, D), 8, '肩背包＋4');
    t.eq(R.equip(g, 'carry.bag.backpack', D, invAll).off, ['carry.bag.shoulder'], '換成後背包：原本的收起來');
    t.eq(R.capOf(g, D), 10, '後背包＋6');
    R.equip(g, 'carry.suitcase', D, invAll);
    t.eq(R.capOf(g, D), 16, '手上再拉行李箱＋6');
    ['carry.thermos', 'carry.textbook', 'carry.notebook', 'carry.pencase', 'carry.plush', 'carry.badge', 'carry.standee'].forEach((id) => R.equip(g, id, D, invAll));
    t.eq(g.bag.length, 11, '帶了 11 樣');
    t.ok(!R.unequip(g, 'carry.suitcase', D).ok && /帶不了這麼多/.test(R.unequip(g, 'carry.suitcase', D).err), '東西太多時不能把行李箱放下');
    t.eq(g.on.hand, 'carry.suitcase', '失敗時什麼都不變');
    t.eq(R.equip(g, 'carry.bag.tote', D, invAll).off, ['carry.bag.backpack'], '換成手提包還裝得下（4＋3＋6＝13）');
    t.ok(!R.unequip(g, 'carry.bag.tote', D).ok, '但是不能連包都不背');
    const gKeep = JSON.stringify(g);
    R.unequip(g, 'carry.suitcase', D); R.equip(g, 'carry.phone', D, invAll);
    t.eq(JSON.stringify(g), gKeep, '失敗的操作不會動到資料');
    R.equip(g, 'carry.bag.backpack', D, invAll);
    t.eq(R.unequip(g, 'carry.standee', D), { slot: 'carry', ok: true, err: '' }, '拿出一樣');
    t.ok(R.unequip(g, 'carry.suitcase', D).ok, '現在可以放下行李箱了（後背包 10 樣剛好）');
    t.ok(!R.unequip(g, 'carry.suitcase', D).ok, '沒帶的東西不能再拿下來');
    t.ok(!R.equip(g, 'carry.phone', D, invAll).ok && !R.equip(g, 'zzz', D, invAll).ok && !R.equip(g, 'carry.ring', D, {}).ok, '基本配備、不認得的、背包沒有的都不能裝');
    // 連身裝會占掉下身
    const g2 = { on: {}, bag: [], dur: {} };
    R.equip(g2, 'carry.skirt.pleat', D, invAll);
    t.eq(R.equip(g2, 'carry.dress.daisy', D, invAll).off, ['carry.skirt.pleat'], '穿連身裝：裙子收起來');
    t.eq(g2.on, { top: 'carry.dress.daisy' }, '只剩連身裝');
    t.ok(/已經包含/.test(R.equip(g2, 'carry.pants.wide', D, invAll).err), '穿著連身裝不能再穿褲子');
    R.equip(g2, 'carry.top.knit', D, invAll);
    t.ok(R.equip(g2, 'carry.pants.wide', D, invAll).ok, '換成上衣就可以');
    // 帽子與髮飾是兩個位置（場景把「頭上」畫成帽子，髮夾不能占那一格）
    const gh = { on: {}, bag: [], dur: {} };
    R.equip(gh, 'carry.hat.bucket', D, invAll); R.equip(gh, 'carry.bow', D, invAll);
    t.eq(gh.on, { head: 'carry.hat.bucket', hair: 'carry.bow' }, '帽子在頭上、蝴蝶結在髮飾，可以一起戴');
    t.eq(R.equip(gh, 'carry.hairclip', D, invAll).off, ['carry.bow'], '髮飾一次一樣');
    t.eq(Object.keys(GEAR).filter((id) => GEAR[id].slot === 'head' && GEAR[id].draw !== 'hat'), [], '放在「頭上」的都是帽子');
    t.eq(Object.keys(GEAR).filter((id) => GEAR[id].slot === 'bag' && GEAR[id].draw !== 'bag').concat(Object.keys(GEAR).filter((id) => GEAR[id].slot === 'inst' && GEAR[id].draw !== 'inst')), [], '包包、樂器都有給場景畫的種類');
    t.eq(Object.keys(GEAR).filter((id) => GEAR[id].draw === 'umb' && !/umbrella/.test(id)), [], '雨傘的代號都含 umbrella（場景靠這個認）');
    // 同步
    const g3 = { on: { bag: 'carry.bag.backpack', head: 'carry.hat.bucket', bogus: 'x' }, bag: ['carry.camera', 'carry.camera', 'carry.bottle', 'carry.ring', 'other.pack.item'], dur: {} };
    const r3 = R.sync(g3, { 'carry.bag.backpack': 1, 'carry.camera': 1, 'carry.ring': 1, 'other.pack.item': 1 }, D, (id) => id.indexOf('carry.') === 0);
    t.eq([g3.on, g3.bag, r3.ch], [{ bag: 'carry.bag.backpack' }, ['carry.camera', 'other.pack.item'], true], '背包沒有的、放錯位置的、重複的都拿掉；還沒載到的資料包的東西先留著');
    const g4 = { on: { bag: 'carry.bag.backpack' }, bag: ['carry.camera', 'carry.bottle', 'carry.wallet', 'carry.passport', 'carry.thermos', 'carry.plush'], dur: {} };
    R.sync(g4, Object.assign({}, invAll, { 'carry.bag.backpack': 0 }), D, () => true);
    t.eq([g4.on, g4.bag.length], [{}, 4], '包包不見了：多出來的收回背包');
    t.eq(R.sync({ on: null, bag: null }, {}, D, () => true).ch, true, '壞掉的資料會修好');
  }
  {
    // 修正值
    const g = { on: { ears: 'carry.headphones', inst: 'carry.guitar', watch: 'carry.watch', bag: 'carry.bag.ita', top: 'carry.dress.daisy' }, bag: ['carry.camera', 'carry.wallet', 'carry.shopbag', 'carry.plush', 'carry.badge', 'carry.standee', 'carry.postcard'], dur: {} };
    t.eq(R.mod(g, D, 'xp', { skill: 'photo' }), 1.15, '相機：攝影經驗 ×1.15');
    t.eq(R.mod(g, D, 'xp', { skill: 'music' }), Math.min(1.25, 1.08 * 1.1), '耳機×吉他：音樂 ×1.188');
    t.eq(R.mod(g, D, 'xp', { skill: 'cook' }), 1, '沒有相關的裝備就是 1');
    t.eq(Math.round(R.mod(g, D, 'price', { dist: 'core' }) * 10000), 9604, '錢包×購物袋：店裡 0.9604');
    t.eq(R.mod(g, D, 'price', { venue: 'mall.online' }), 1, '線上商城不適用');
    t.eq(R.mod(g, D, 'wage', {}), 1.02, '手錶：薪水 ×1.02');
    t.eq(Math.round(R.mod(g, D, 'fans', {}) * 10000), Math.round(1.03 * 1.02 * 1.03 * 10000), '痛包 1.03 × 連身裝 1.02 × 收藏品 3 件 1.03（最多算 3 件）');
    t.eq([R.mod(g, D, 'rent', {}), R.mod(g, D, 'sell', {}), R.mod(g, D, 'crowd', {})], [1, 1, 1], '別的 key 不碰');
    g.dur = { 'carry.camera': 0, 'carry.watch': 0 };
    t.eq([R.mod(g, D, 'xp', { skill: 'photo' }), R.mod(g, D, 'wage', {})], [1, 1], '磨損到 0：效果停下來');
    // 上限
    const D2 = (id) => ({ a: { slot: 'carry', xp: { cook: 1.2 }, price: 0.9, wage: 1.1, fans: 1.2 }, b: { slot: 'carry', xp: { cook: 1.2 }, price: 0.9, wage: 1.1, fans: 1.2 } })[id] || null;
    const gx = { on: {}, bag: ['a', 'b'], dur: {} };
    t.eq([R.mod(gx, D2, 'xp', { skill: 'cook' }), R.mod(gx, D2, 'price', {}), R.mod(gx, D2, 'wage', {}), R.mod(gx, D2, 'fans', {})], [1.25, 0.95, 1.03, 1.1], '加起來有上限：經驗 1.25、價格 0.95、薪水 1.03、粉絲 1.1');
    t.ok(R.summary(g, D).length >= 3 && R.summary({ on: {}, bag: [], dur: {} }, D).length === 0, '效果摘要');
  }
  {
    // 出門的小加成
    t.eq(R.cond({ atHome: true }), { any: false, rain: false, cold: false, sun: false, far: false, home: true, port: false }, '在家');
    t.eq(R.cond({ wx: 'rain', season: 'winter', dist: 'port', homeDist: 'green', night: false }), { any: true, rain: true, cold: true, sun: false, far: true, home: false, port: true }, '雨天冬天到星港');
    t.eq(R.cond({ wx: 'clear', season: 'summer', dist: 'green', homeDist: 'green', night: false }).sun, true, '晴朗的白天');
    t.eq(R.cond({ wx: 'clear', night: true }).sun, false, '晚上沒有太陽');
    t.eq(R.cond({ virt: 'x', wx: 'rain' }).rain, false, '在靈網裡不算出門');
    const g = { on: { shoes: 'carry.shoes.sneaker', hand: 'carry.umbrella', ears: 'carry.headphones' }, bag: ['carry.plush', 'carry.raincoat', 'carry.eticket'], dur: {}, ad: [0, [], 0, 0] };
    const cond = R.cond({ wx: 'rain', dist: 'core', homeDist: 'green' });
    const p1 = R.arrive(g, D, cond, 5);
    t.eq([p1.en, p1.mood], [4, 5], '一天最多 精力 +4、心情 +5');
    t.ok(p1.ids.indexOf('carry.shoes.sneaker') >= 0 && p1.ids.indexOf('carry.umbrella') >= 0, '鞋子、雨傘都算到');
    R.arriveCommit(g, D, p1, 5);
    t.eq(R.arrive(g, D, cond, 5).ids, [], '同一天第二次抵達沒有加成');
    t.eq(R.arrive(g, D, cond, 6).ids.length > 0, true, '隔天又有');
    const dry = R.arrive({ on: { hand: 'carry.umbrella' }, bag: [], dur: {} }, D, R.cond({ wx: 'clear', dist: 'core', homeDist: 'green' }), 5);
    t.eq(dry.ids, [], '沒下雨，雨傘沒有加成');
    // 電子車票：跨區才用掉一回
    const g5 = { on: {}, bag: ['carry.eticket'], dur: {} };
    const p5 = R.arrive(g5, D, R.cond({ dist: 'core', homeDist: 'green' }), 9);
    t.eq([p5.en, p5.mood, p5.burn], [2, 1, ['carry.eticket']], '跨區：精力 +2、心情 +1，用掉一回');
    R.arriveCommit(g5, D, p5, 9);
    t.eq(g5.dur['carry.eticket'], 9, '十回剩九回');
    t.eq(R.arrive(g5, D, R.cond({ dist: 'green', homeDist: 'green' }), 10).ids, [], '在自己住的區不會用掉');
    g5.dur['carry.eticket'] = 1;
    t.eq(R.arriveCommit(g5, D, R.arrive(g5, D, R.cond({ dist: 'core', homeDist: 'green' }), 11), 11), ['carry.eticket'], '用完會回報');
    t.eq(R.arrive(g5, D, R.cond({ dist: 'core', homeDist: 'green' }), 12).ids, [], '用完就沒有效果');
  }
  {
    // 耐用度、使用、修理
    const g = { on: { shoes: 'carry.shoes.sneaker', bag: 'carry.bag.backpack' }, bag: ['carry.textbook', 'carry.eticket', 'carry.notebook', 'carry.passport'], dur: {} };
    t.eq([R.durOf(g, D('carry.shoes.sneaker'), 'carry.shoes.sneaker'), R.durOf(g, D('carry.passport'), 'carry.passport')], [120, null], '沒有紀錄＝全新；沒有耐用度的東西是 null');
    t.eq(R.wear(g, D, 3), [], '過三天');
    t.eq([g.dur['carry.shoes.sneaker'], g.dur['carry.bag.backpack'], g.dur['carry.notebook'], Object.keys(g.dur).length], [117, GEAR['carry.bag.backpack'].dur - 3, 57, 3], '只有照天數算的才掉（課本算次數、車票算搭車）');
    t.eq(R.wear(g, D, 0), [], '0 天不變');
    g.dur['carry.notebook'] = 2;
    t.eq(R.wear(g, D, 5), ['carry.notebook'], '磨到 0 會回報一次');
    t.eq(R.wear(g, D, 5), [], '已經是 0 的不會再報');
    t.eq(g.dur['carry.notebook'], 0, '不會變成負的');
    g.dur['carry.bag.backpack'] = 0;
    t.eq(R.capOf(g, D), 4 + 3, '磨損的包只能裝一半');
    t.eq([R.repairCost(480, 0, 180), R.repairCost(480, 90, 180), R.repairCost(480, 180, 180), R.repairCost(10, 0, 100), R.repairCost(2800, 150, 300), R.repairCost(100, 5, 0)], [144, 72, 0, 5, 420, 0], '修理費＝基準價 30% × 磨損比例（最少 5；全新不用修）');
    // 主動使用
    const inv1 = { 'carry.bottle': 1, 'carry.textbook': 1 };
    const g2 = { on: {}, bag: ['carry.bottle', 'carry.textbook'], dur: {}, us: [0, {}] };
    t.eq(R.useCheck(g2, D, 'carry.bottle', 7, inv1), { left: 3, ok: true, err: '' }, '水壺一天 3 次');
    [1, 2, 3].forEach(() => R.useCommit(g2, D, 'carry.bottle', 7));
    t.ok(/今天用過 3 次/.test(R.useCheck(g2, D, 'carry.bottle', 7, inv1).err), '用完今天的次數');
    t.eq(R.useCheck(g2, D, 'carry.bottle', 8, inv1).ok, true, '隔天又可以');
    t.eq(g2.dur['carry.bottle'], 297, '照使用次數磨損');
    g2.dur['carry.textbook'] = 1;
    t.eq(R.useCommit(g2, D, 'carry.textbook', 8), 0, '課本讀完最後一章');
    t.ok(/用完/.test(R.useCheck(g2, D, 'carry.textbook', 9, inv1).err), '讀完的課本不能再讀');
    t.ok(/帶在身上/.test(R.useCheck({ on: {}, bag: [], dur: {} }, D, 'carry.bottle', 7, inv1).err), '沒帶在身上不能用');
    t.ok(!R.useCheck(g2, D, 'carry.bottle', 9, {}).ok && !R.useCheck(g2, D, 'carry.wallet', 9, { 'carry.wallet': 1 }).ok, '背包沒有、或沒有使用方式的不能用');
    t.eq(R.useCheck({ on: {}, bag: [], dur: {} }, D, 'carry.phone', 1, { 'carry.phone': 1 }).ok, true, '基本配備不用裝備就能用');
    t.ok(R.effText(D('carry.camera')).join('').indexOf('攝影經驗 +15%') >= 0 && R.effText(D('carry.wallet')).join('').indexOf('98 折') >= 0 && R.effText(D('carry.bag.backpack')).join('').indexOf('多帶 6 樣') >= 0, '效果說明照資料產生');
  }

  t.section('隨身裝備：畫面、效果、存檔');
  {
    const w = mk({ coin: 3000, inv: { 'carry.camera': 1, 'carry.bag.backpack': 1, 'carry.bottle': 1, 'carry.wallet': 1, 'carry.umbrella': 1, 'carry.passport': 1, 'carry.guitar': 1 } }), ev = events(w);
    t.eq([w.W.mod('xp', { skill: 'photo' }), w.W.mod('price', { dist: 'core' })], [1, 1], '還沒裝備：修正值都是 1');
    t.eq(M(w).gear(), [], '還沒裝備：gear() 是空的');
    w.W.ui.open('gear.open', {});
    t.eq(w.ui.title(), '隨身裝備', '開得起來');
    // 領基本配備（只能一次）
    const kit = qa(w, 'kit')[0];
    t.ok(kit && !kit.disabled, '可以領市民基本配備');
    kit.click(); kit.click();
    t.eq([inv(w, 'carry.phone'), inv(w, 'carry.key'), inv(w, 'carry.idcard'), w.H.snap().flags['mall.kit']], [1, 1, 1, true], '領到手機、鑰匙、市民證');
    t.eq([qa(w, 'kit').length, w.applied.filter((a) => a.src === 'mall:kit').length], [0, 1], '只能領一次');
    t.eq(qa(w, 'basic').length, 3, '基本配備列出來');
    // 背包
    ck(w, 'slot-bag'); ck(w, 'equip');
    t.eq(store(w, 'mall.gear').on, { bag: 'carry.bag.backpack' }, '背上後背包');
    t.ok(/可以帶 10 樣/.test(qa(w, 'gear-sum')[0].textContent), '效果摘要寫了容量');
    // 隨身
    ck(w, 'add-carry'); clickRow(w, '隨身相機');
    ck(w, 'add-carry'); clickRow(w, '短夾錢包');
    ck(w, 'add-carry'); clickRow(w, '隨身水壺');
    ck(w, 'add-carry'); clickRow(w, '旅行護照');
    ck(w, 'slot-hand'); ck(w, 'equip');
    ck(w, 'slot-inst'); ck(w, 'equip');
    const g = store(w, 'mall.gear');
    t.eq([g.bag, g.on], [['carry.camera', 'carry.wallet', 'carry.bottle', 'carry.passport'], { bag: 'carry.bag.backpack', hand: 'carry.umbrella', inst: 'carry.guitar' }], '裝備存起來了');
    t.eq(w.applied.filter((a) => a.src !== 'mall:kit').length, 0, '換裝備不花時間、不花錢');
    t.eq([w.W.mod('xp', { skill: 'photo' }), w.W.mod('xp', { skill: 'music' }), w.W.mod('price', { dist: 'core' }), w.W.mod('price', { dist: 'online', venue: 'mall.online' })], [1.15, 1.1, 0.98, 1], 'W.mod 生效（相機、吉他、錢包；線上不適用）');
    const gear = M(w).gear();
    t.eq(gear.map((x) => [x.slot, x.id, x.k]), [['bag', 'carry.bag.backpack', 'bag'], ['hand', 'carry.umbrella', 'umb'], ['inst', 'carry.guitar', 'inst'], ['carry', 'carry.camera', 'x:carry'], ['carry', 'carry.wallet', 'x:carry'], ['carry', 'carry.bottle', 'x:carry'], ['carry', 'carry.passport', 'x:carry']], 'NeonMall.gear()：欄位、代號、給場景畫的種類');
    t.ok(gear.every((x) => x.n && typeof x.n === 'string' && x.k), '每一項都有名稱與種類');
    const SCENE = /bag|pack|包|hat|cap|帽|umb|傘|inst|guitar|吉他|樂器|琴|glass|眼鏡/;
    t.eq(gear.filter((x) => !x.draw && SCENE.test(x.k)).map((x) => x.id), [], '不該畫的東西不會被場景誤認（例如錢包不是包）');
    t.eq([M(w).has('camera'), M(w).has('rain'), M(w).has('instrument'), M(w).has('phone'), M(w).has('bag'), M(w).has('carry.wallet'), M(w).has('headphones'), M(w).has('')], [true, true, true, true, true, true, false, false], 'NeonMall.has：標籤、欄位、代號');
    t.ok(names(ev).filter((e) => e === 'mall.gear').length === 7 && names(ev).indexOf('mall.kit') >= 0, '發 mall.gear／mall.kit');
    // 技能經驗真的變多
    const xp = () => w.H.snap().skill.photo || 0, x0 = xp();
    w.W.apply({ skill: { photo: 20 } }, '', 'test');
    t.eq(xp() - x0, 23, '帶著相機：攝影經驗 20 → 23');
    // 用水壺
    clickRow(w, '隨身水壺');
    const en0 = w.H.snap().en, m0 = w.H.snap().min;
    ck(w, 'use'); ck(w, 'use'); ck(w, 'use');
    t.ok(qa(w, 'use')[0].disabled && /今天用過 3 次/.test(qa(w, 'use')[0].textContent), '一天 3 次，之後鎖住並寫原因');
    t.eq([w.H.snap().min - m0, w.applied.filter((a) => a.src === 'mall:use').length], [6, 3], '每次 2 分鐘，結算 3 次');
    t.ok(w.H.snap().en > en0 + 11, '精力 +4 ×3');
    t.eq(store(w, 'mall.gear').dur['carry.bottle'], 297, '耐用 300 → 297');
    w.ui.close();
    // 護照蓋章
    clickRow(w, '旅行護照');
    ck(w, 'use');
    t.eq(Object.keys(store(w, 'mall.gear').ps), ['alley:0'], '在這個地點蓋了章');
    t.ok(qa(w, 'use')[0].disabled && /蓋過了/.test(qa(w, 'use')[0].textContent), '同一個地點只能蓋一次');
    w.ui.close();
    // 拍照（沒有相機系統時的基本版）
    clickRow(w, '隨身相機');
    const ph0 = w.L.album.count(), xp1 = xp();
    ck(w, 'use');
    t.eq([w.L.album.count() - ph0, xp() - xp1], [1, 5], '拍一張：相簿多一張、攝影經驗 4×1.15→5');
    ck(w, 'use'); ck(w, 'use');
    t.ok(qa(w, 'use')[0].disabled, '一天 3 張');
    t.eq(w.L.album.count() - ph0, 3, '相簿多三張');
    w.ui.closeAll();
    // 重新整理
    const w2 = w.reload();
    t.eq(M(w2).gear().map((x) => x.id), gear.map((x) => x.id), '重新整理後裝備都在');
    t.eq([w2.W.mod('xp', { skill: 'photo' }), w2.W.mod('price', { dist: 'core' })], [1.15, 0.98], '重新整理後效果都在');
    t.eq(w2.applied.length, 0, '重新整理不會多做任何結算');
    // 抵達：雨天撐傘
    w2.state.wx = 'rain';
    const mood0 = w2.H.snap().mood;
    w2.travel('core', 1);
    t.eq(w2.H.snap().mood - mood0, 3, '雨天帶傘出門：心情 +3');
    t.eq(w2.applied.filter((a) => a.src === 'mall:carry').length, 1, '一次結算');
    w2.travel('core', 2); w2.travel('port', 0);
    t.eq(w2.applied.filter((a) => a.src === 'mall:carry').length, 1, '同一天不會再給');
    w2.nextDay(); w2.state.wx = 'rain'; w2.travel('core', 1);
    t.eq(w2.applied.filter((a) => a.src === 'mall:carry').length, 2, '隔天再出門又有');
    // 東西賣掉：裝備自動拿下來
    w2.W.apply({ inv: { 'carry.camera': -1 } }, '', 'test');
    t.eq([M(w2).gear().some((x) => x.id === 'carry.camera'), w2.W.mod('xp', { skill: 'photo' }), M(w2).has('camera')], [false, 1, false], '相機不在了：裝備與效果都拿掉');
    // 拿下包包：東西太多會被擋
    w2.W.apply({ inv: { 'carry.plush': 1, 'carry.badge': 1 } }, '', 'test');
    w2.W.ui.open('gear.open', {});
    ck(w2, 'add-carry'); clickRow(w2, '口袋玩偶');
    ck(w2, 'add-carry'); clickRow(w2, '徽章');
    t.eq(store(w2, 'mall.gear').bag.length, 5, '帶了 5 樣');
    ck(w2, 'slot-bag'); ck(w2, 'slot-cur'); ck(w2, 'off');
    t.ok(/帶不了這麼多/.test(w2.ui.text()), '東西比口袋多：不能把包包拿下來，並說明原因');
    t.eq(store(w2, 'mall.gear').on.bag, 'carry.bag.backpack', '包包還在');
    // 登錄圖鑑（一次）
    clickRow(w2, '口袋玩偶');
    ck(w2, 'use');
    t.eq(w2.L.coll.has('carry.plush'), true, '收藏品可以登錄到圖鑑');
    t.ok(qa(w2, 'use')[0].disabled && /已經登錄/.test(qa(w2, 'use')[0].textContent), '只能登錄一次');
    w2.ui.closeAll();
    noWarn(w2, '隨身裝備');
  }
  {
    // 磨損、修理、換新
    const w = mk({ coin: 2000, inv: { 'carry.camera': 1, 'carry.shoes.sneaker': 2, 'carry.textbook': 1 } }), ev = events(w);
    w.W.ui.open('gear.open', {});
    ck(w, 'add-carry'); clickRow(w, '隨身相機');
    ck(w, 'add-carry'); clickRow(w, '通識課本');
    ck(w, 'slot-shoes'); ck(w, 'equip');
    w.ui.closeAll();
    w.nextDay(); w.nextDay(); w.nextDay();
    t.eq([store(w, 'mall.gear').dur['carry.camera'], store(w, 'mall.gear').dur['carry.shoes.sneaker'], Object.keys(store(w, 'mall.gear').dur).length], [297, 117, 2], '裝備著過三天：耐用度各 −3（課本算次數）');
    w.fire('day'); w.fire('load');
    t.eq(store(w, 'mall.gear').dur['carry.camera'], 297, '同一天重複處理不會多扣');
    w.state.day += 30; w.fire('day');
    t.eq(store(w, 'mall.gear').dur['carry.camera'], 290, '一次跳很多天：最多補算 7 天');
    setStore(w, 'mall.gear', (g) => { g.dur['carry.camera'] = 1; g.dur['carry.shoes.sneaker'] = 60; });
    w.nextDay();
    t.eq([store(w, 'mall.gear').dur['carry.camera'], w.W.mod('xp', { skill: 'photo' })], [0, 1], '磨到 0：效果停下來');
    t.ok(w.toasts.concat(w.logs.map((l) => l.t)).some((x) => /磨損了/.test(x)), '有告訴玩家');
    t.eq(M(w).has('camera'), false, '磨壞的東西 has 是 false');
    // 從手機：不能修
    w.W.ui.open('gear.open', {});
    const rr = qa(w, 'repair');
    t.eq(rr.length, 2, '列出兩樣需要保養的');
    t.ok(rr.every((r) => r.disabled) && /修理台/.test(rr[0].textContent), '不在修理台：鎖住並寫要去哪裡');
    w.ui.closeAll();
    // 在修理台
    w.W.ui.open('gear.open', { venue: 'carry.shop', arg: { mode: 'repair' } });
    t.eq(w.ui.title(), '修理台', '修理台的標題');
    const c0 = coin(w), m0 = w.H.snap().min;
    const camRow = qa(w, 'repair').find((r) => /相機/.test(r.textContent));
    t.ok(/840 NC/.test(camRow.textContent), '相機全壞：修理費 840');
    camRow.click(); camRow.click();
    t.eq([c0 - coin(w), w.H.snap().min - m0, store(w, 'mall.gear').dur['carry.camera']], [840, 15, undefined], '付 840、花 15 分鐘、耐用度回滿');
    t.eq([led(w).amt, led(w).src, w.W.mod('xp', { skill: 'photo' })], [-840, 'mall:repair', 1.15], '帳本有一筆；效果回來了');
    t.eq(names(ev).filter((e) => e === 'mall.repair').length, 1, '發 mall.repair');
    const shoeRow = qa(w, 'repair')[0];
    t.ok(/白色休閒鞋/.test(shoeRow.textContent) && /49 NC/.test(shoeRow.textContent), '鞋子磨一半多一點：320×0.3×(61/120)＝49');
    // 換一個新的
    clickRow(w, '腳上');
    ck(w, 'slot-cur');
    ck(w, 'swap');
    t.eq([inv(w, 'carry.shoes.sneaker'), store(w, 'mall.gear').dur['carry.shoes.sneaker'], coin(w)], [1, undefined, c0 - 840], '有備品：丟掉舊的、換上新的，不花錢');
    w.ui.closeAll();
    // 課本：用完就沒有了，不能修
    setStore(w, 'mall.gear', (g) => { g.dur['carry.textbook'] = 1; });
    w.W.ui.open('gear.open', { venue: 'carry.shop' });
    clickRow(w, '通識課本');
    const lx = w.H.snap().skill.lang || 0;
    ck(w, 'use');
    t.eq((w.H.snap().skill.lang || 0) - lx, 8, '讀一章：語言經驗 +8');
    t.ok(qa(w, 'use')[0].disabled && /用完/.test(qa(w, 'use')[0].textContent), '讀完了');
    w.ui.close();
    const tb = qa(w, 'repair').find((r) => /課本/.test(r.textContent));
    t.ok(tb && tb.disabled && /修不了/.test(tb.textContent), '消耗品不能修');
    w.ui.closeAll();
    // 修理、包裝、寄賣都不能把用過的東西變回全新
    setStore(w, 'mall.gear', (g) => { g.dur['carry.camera'] = 10; });
    w.W.ui.open('mall.sell', {}); clickRow(w, '隨身相機'); ck(w, 'confirm');
    t.eq(inv(w, 'carry.camera'), 0, '（上架了）');
    w.ui.click('我的寄賣'); ck(w, 'listing');
    w.ui.closeAll(); w.nextDay();
    t.eq([inv(w, 'carry.camera'), store(w, 'mall.gear').dur['carry.camera']], [1, 10], '上架再下架：耐用度不會變回全新');
    w.W.ui.open('gift.wrap', {}); clickRow(w, '隨身相機'); ck(w, 'wrap'); w.ui.closeAll(); w.nextDay();
    w.W.ui.open('gift.wrap', {}); ck(w, 'gift'); ck(w, 'unwrap'); w.ui.closeAll();
    t.eq([inv(w, 'carry.camera'), store(w, 'mall.gear').dur['carry.camera']], [1, 10], '包起來再拆開：耐用度也不會變回全新');
    // 用過的最後一個賣比較便宜
    w.W.ui.open('mall.sell', { venue: 'carry.shop' }); clickRow(w, '隨身相機');
    t.ok(new RegExp(w.W.nc(R.instantUnit(2800, 1, 10 / 300, 1820)).replace(/[,]/g, ',')).test(w.ui.text()) && /用過/.test(w.ui.text()), '用過的相機店家出價打折（' + R.instantUnit(2800, 1, 10 / 300, 1820) + '）');
    ck(w, 'confirm'); w.ui.closeAll(); w.nextDay();
    t.eq(store(w, 'mall.gear').dur['carry.camera'], undefined, '賣掉之後耐用度紀錄清掉');
    noWarn(w, '磨損與修理');
  }
  {
    // 別的資料包的東西：照分類也能裝備
    const w = mk();
    w.window.NeonCatalog.add('core.straw', { n: '草編帽', cat: '帽子', p: 300, keep: 0, use: null, desc: '測試。' });
    w.window.NeonCatalog.add('core.violin', { n: '小提琴', cat: '樂器', p: 3000, keep: 0, use: null, desc: '測試。' });
    w.window.NeonCatalog.add('core.cake', { n: '蛋糕', cat: '甜點', p: 80, keep: 2, use: { food: 20 }, desc: '測試。' });
    w.W.emit('pack', {});
    t.eq([M(w).defOf('core.straw').slot, M(w).defOf('core.violin').slot, M(w).defOf('core.cake'), M(w).defOf('zzz')], ['head', 'inst', null, null], '帽子→頭上、樂器→背上；吃的不能裝備');
    w.W.apply({ inv: { 'core.straw': 1, 'core.violin': 1 } }, '', 'test');
    w.W.ui.open('gear.open', {}); ck(w, 'slot-head'); ck(w, 'equip'); ck(w, 'slot-inst'); ck(w, 'equip'); w.ui.closeAll();
    t.eq(M(w).gear().map((x) => [x.slot, x.k]), [['head', 'hat'], ['inst', 'inst']], '場景畫得出來');
    t.eq(w.W.mod('xp', { skill: 'music' }), 1.05, '有基本的效果');
  }
  {
    // 掛點可以直接指定欄位（場景的物件會這樣呼叫）
    const w = mk({ inv: { 'carry.bag.tote': 1 } });
    let doneArg = null;
    w.W.ui.open('gear.open', { venue: 'carry.shop', arg: { slot: 'bag' }, done: (c) => { doneArg = c; } });
    t.eq(w.ui.count(), 2, '直接開到包包那一欄');
    ck(w, 'equip');
    w.ui.closeAll();
    t.eq(doneArg, true, '有變化時 ctx.done(true)');
    w.W.ui.open('gear.open', { done: (c) => { doneArg = c; } }); w.ui.closeAll();
    t.eq(doneArg, false, '沒變化時 ctx.done(false)');
  }

  // ------------------------------------------------------------------
  t.section('新人生與讀檔');
  {
    const w = mk({ coin: 9000, inv: { 'carry.camera': 1 } });
    w.W.ui.open('gear.open', {}); ck(w, 'kit'); ck(w, 'add-carry'); clickRow(w, '隨身相機'); w.ui.closeAll();
    M(w).deliver({ items: [['gift.card', 1]] });
    w.newLife({ coin: 1000 });
    t.eq([M(w).gear(), M(w).parcels(), w.W.mod('xp', { skill: 'photo' })], [[], [], 1], '開新人生：裝備、包裹、效果都清空');
    w.W.ui.open('gear.open', {});
    t.eq(qa(w, 'kit').length, 1, '新人生可以再領一次基本配備');
    w.ui.closeAll();
    w.nextDay();
    t.eq(inv(w, 'gift.card'), 0, '上一段人生的包裹不會送過來');
    noWarn(w, '新人生');
  }

  // ------------------------------------------------------------------
  t.section('四百天模擬：存檔大小與每天處理');
  {
    const w = mk({ coin: 20000 });
    await w.W.loadAll();
    const W = w.W, rnd = W.rng('mall-sim-400'), pick = (a) => a[Math.floor(rnd() * a.length)];
    const online = Object.keys(w.window.NeonCatalog.items).filter((id) => !R.onlineWhy(id, w.window.NeonCatalog.items[id], M(w).defOf(id), {}));
    t.ok(online.length >= 90, '線上買得到的商品至少 90 樣（實際 ' + online.length + '）');
    const gearIds = carryIds.filter((id) => !GEAR[id].basic && GEAR[id].p > 0);
    w.W.ui.open('gear.open', {}); ck(w, 'kit'); w.ui.closeAll();
    let maxMall = 0, maxGear = 0, orders = 0, fails = 0; const failWhy = [];
    for (let day = 0; day < 400; day++) {
      w.state.coin = 90000;   // 模擬用：直接補錢（不經過商城）
      w.state.en = 80; w.state.mood = 60;
      // 下兩張訂單（塞滿 12 種）
      for (let k = 0; k < 2; k++) {
        setStore(w, 'mall', (x) => { x.cart = {}; for (let i = 0; i < 12; i++) x.cart[pick(i < 6 ? gearIds : online)] = 1 + Math.floor(rnd() * 2); });
        W.ui.open('mall.open', { arg: { tab: 'cart' } });
        const p = qa(w, 'pay')[0];
        if (p && !p.disabled) { p.click(); orders++; } else { fails++; if (failWhy.length < 3) failWhy.push(p ? p.textContent : w.ui.text().slice(0, 80)); }
        w.ui.closeAll();
      }
      // 別的系統寄的包裹
      M(w).deliver({ items: [[pick(online), 1]], memo: '印刷品', src: 'print', key: 'sim' + day });
      // 裝備、使用
      const have = gearIds.filter((id) => inv(w, id) > 0);
      W.ui.open('gear.open', { venue: 'carry.shop', arg: { mode: 'repair' } });
      for (let k = 0; k < 4 && have.length; k++) { const id = pick(have), g = W.store('mall.gear').get(); const r = R.equip(g, id, M(w).defOf, w.H.snap().inv); if (r.ok) W.store('mall.gear').save(); else W.store('mall.gear').drop(); }
      const rp = qa(w, 'repair').filter((r) => !r.disabled)[0]; if (rp && day % 9 === 0) rp.click();
      w.ui.closeAll();
      // 二手：賣、上架、回收
      W.ui.open('mall.sell', { venue: 'carry.shop' });
      for (let k = 0; k < 2; k++) { const r = qa(w, 'sell-now').filter((x) => !x.disabled)[0]; if (r) { r.click(); ck(w, 'confirm'); } }
      w.ui.click('上架寄賣');
      for (let k = 0; k < 2; k++) { const r = qa(w, 'sell-list').filter((x) => !x.disabled)[0]; if (r) { r.click(); w.ui.click(pick(['快賣價', '一般價', '開高一點'])); ck(w, 'confirm'); w.ui.click('上架寄賣'); } }
      w.ui.click('回收');
      for (let k = 0; k < 3; k++) { const r = qa(w, 'recycle').filter((x) => !x.disabled)[0]; if (r) r.click(); }
      w.ui.closeAll();
      // 包裝
      if (day % 3 === 0) { W.ui.open('gift.wrap', { venue: 'carry.shop' }); if (ck(w, 'pick')) { w.ui.click('星星小卡'); ck(w, 'wrap'); } w.ui.closeAll(); }
      // 試衣間
      if (day % 5 === 0) { W.ui.open('fit.room', { venue: 'carry.shop' }); w.ui.click(pick(w.H.avOpts().outfit)); ck(w, 'wear'); ck(w, 'save-look'); w.ui.closeAll(); }
      // 到處走走（抵達加成、護照）
      w.state.min = 600;
      w.travel(pick(['core', 'alley', 'port', 'academy', 'green', 'sea']), Math.floor(rnd() * 6));
      w.nextDay();
      if (day % 37 === 0) { w.fire('day'); w.fire('load'); }
      maxMall = Math.max(maxMall, W.store('mall').size()); maxGear = Math.max(maxGear, W.store('mall.gear').size());
    }
    const x = store(w, 'mall'), g = store(w, 'mall.gear');
    if (process.env.MALL_DEBUG) console.log('  [四百天] 訂單 ' + orders + '、沒成功 ' + fails + '、商城存檔最大 ' + maxMall + '、裝備存檔最大 ' + maxGear + '、寄賣紀錄 ' + x.hist.length + '、耐用度紀錄 ' + Object.keys(g.dur).length + '、到此一遊章 ' + Object.keys(g.ps).length + '、帳本來源 ' + JSON.stringify(Object.keys(w.W.ledger().reduce((o, e) => { o[e.src] = 1; return o; }, {}))) + '、結算 ' + w.applied.length);
    t.ok(orders >= 780, '四百天下了 ' + orders + ' 張訂單（沒成功 ' + fails + ' 次' + (failWhy.length ? '：' + failWhy.join('｜') : '') + '）');
    t.ok(maxMall < 40000, '商城存檔最大 ' + maxMall + ' 字元（< 40,000）');
    t.ok(maxGear < 40000, '裝備存檔最大 ' + maxGear + ' 字元（< 40,000）');
    t.ok(x.ord.length <= R.LIM.ord && x.par.length <= R.LIM.par && x.lst.length <= R.LIM.lst && x.hist.length <= R.LIM.hist && x.keys.length <= R.LIM.key && g.looks.length <= R.LIM.look, '每一種紀錄都在上限內');
    t.ok(Object.keys(x.gv).length <= R.LIM.gv && Object.keys(x.wr).reduce((n, k) => n + x.wr[k].length, 0) <= R.LIM.wr, '包裝與送禮紀錄在上限內');
    t.eq(x.day, w.H.snap().day, '每天處理到今天');
    t.ok(x.par.every((p) => p.d > w.H.snap().day || p.st === 1), '到期的包裹不是送到了，就是標成待領');
    t.eq(Object.keys(g.dur).filter((id) => !(inv(w, id) > 0 || inv(w, 'wrap.' + id) > 0 || x.lst.some((l) => l.it === id) || x.par.some((p) => p.it.some((e) => e[0] === id)))), [], '已經不在手上的東西不留耐用度紀錄');
    t.eq(w.warns.concat(w.errors).slice(0, 5), [], '四百天沒有警告或錯誤（結算之前都先問過本體，不會被拒絕）');
    t.eq(W.problems, [], '沒有登記問題');
    // 帳本：每一筆商城的錢都有來源
    const srcs = {}; W.ledger().forEach((e) => { srcs[e.src] = 1; });
    t.ok(Object.keys(srcs).filter((s) => /^mall:/.test(s)).length >= 3, '帳本裡有商城的各種收支（' + Object.keys(srcs).filter((s) => /^mall:/.test(s)).join('、') + '）');
  }
  {
    // 最壞情況：超長的代號塞滿所有紀錄，存檔也不會超過
    const w = mk({ coin: 0 });
    const long = (i) => 'core.' + ('item-with-a-very-long-identifier-' + i + '-xxxxxxxxxx').slice(0, 40);
    const st = w.W.store('mall');
    let n = 0;
    for (let i = 0; i < 60; i++) { if (M(w).deliver({ items: Array.from({ length: 12 }, (x, j) => [long(i * 12 + j), 30]), memo: '很長很長很長很長很長很長很長很長的備註', src: 'some-long-source', key: 'key-' + i + '-with-long-suffix-xxxxxx' })) n++; }
    t.ok(n >= 20 && n <= R.LIM.par, '很大的包裹最多收到存檔上限為止（收了 ' + n + ' 包）');
    t.ok(st.size() <= R.LIM.size && st.size() < 40000, '存檔 ' + st.size() + ' 字元，不超過護欄');
    t.ok(/滿/.test(M(w).err), '收不下時會說原因');
    const w2 = w.reload();
    t.eq(M(w2).parcels().length, n, '這麼大的存檔重新整理後也讀得回來');
  }

  // ------------------------------------------------------------------
  t.section('加固：鑽漏洞（複查時補的）');
  {
    // 1) 打折那天（或換世界模式前）在店裡便宜買進，之後再賣：二手價不能高過自己買價的六成
    const w = mk({ coin: 20000 });
    const unit = Math.round(2800 * 0.65 * 0.25);   // 灰線的店、價格修正值打到最低（0.25）那天買的單價
    w.W.apply({ inv: { 'carry.camera': 2 } }, '', 'test');
    w.W.emit('buy', { venue: 'green.shop', lines: [{ id: 'carry.camera', n: 2, price: unit }], total: unit * 2 });
    const hi = M(w).sellPrice('carry.camera', 'high'), sh = M(w).sellPrice('carry.camera');
    t.ok(hi <= Math.floor(unit * 0.6) && sh <= Math.floor(unit * 0.6), '開高價、賣給店家都不超過買價 ' + unit + ' 的六成（' + hi + '／' + sh + '）');
    t.eq((store(w, 'mall').paid || {})['carry.camera'], unit, '記下買過的最低單價');
    w.W.emit('buy', { venue: 'core.mall', lines: [{ id: 'carry.camera', n: 1, price: 5040 }], total: 5040 });
    t.eq((store(w, 'mall').paid || {})['carry.camera'], unit, '之後用比較貴的價錢買，紀錄還是最低的那一筆');
    const w2 = w.reload();
    t.eq(M(w2).sellPrice('carry.camera', 'high'), hi, '重新整理之後一樣');
    w2.W.ui.open('mall.sell', { venue: 'carry.shop' });
    clickRow(w2, '隨身相機'); ck(w2, 'confirm');
    t.ok(coin(w2) - 20000 <= Math.floor(unit * 0.6) && coin(w2) - 20000 < unit, '真的賣一次：拿到的錢少於當初付的');
    w2.ui.closeAll();
    // 線上商城自己的訂單也會記
    const w3 = mk({ coin: 10000 });
    setStore(w3, 'mall', (x) => { x.cart = { 'carry.wallet': 1 }; });
    w3.W.ui.open('mall.open', { arg: { tab: 'cart' } }); ck(w3, 'pay'); w3.ui.closeAll();
    t.eq((store(w3, 'mall').paid || {})['carry.wallet'], M(w3).price('carry.wallet'), '網購的單價也記下來');
    // 免費拿到的（價錢 0）記成 1：二手價是 0
    w3.W.emit('buy', { venue: 'x', lines: [{ id: 'carry.notebook', n: 1, price: 0 }], total: 0 });
    w3.W.apply({ inv: { 'carry.notebook': 1 } }, '', 'test');
    t.eq([(store(w3, 'mall').paid || {})['carry.notebook'], M(w3).sellPrice('carry.notebook', 'high')], [1, 0], '免費拿到的不能拿去賣錢');
    // 不認得的、沒有價錢的不記
    w3.W.emit('buy', { venue: 'x', lines: [{ id: 'zzz.none', n: 1, price: 5 }, { id: 'carry.phone', n: 1, price: 1 }, null, { id: 'carry.badge', price: 'x' }] });
    t.eq(['zzz.none', 'carry.phone', 'carry.badge'].map((id) => (store(w3, 'mall').paid || {})[id]), [undefined, undefined, undefined], '壞資料不記');
    // 表太長：先丟買得最貴的，最划算的留著
    const pd = { a: 10, b: 50, c: 90, d: 1 }, P = { a: 100, b: 100, c: 100, d: 100 };
    t.eq([typeof R.trimPaid === 'function' ? R.trimPaid(pd, (id) => P[id], 2) : null, Object.keys(pd).sort()], [2, ['a', 'd']], '只留兩筆時留下最划算的兩筆');
    for (let i = 0; i < 400; i++) w3.W.emit('buy', { venue: 'x', lines: [{ id: Object.keys(w3.window.NeonCatalog.items)[i % 300], n: 1, price: 1 + (i % 50) }] });
    t.ok(Object.keys(store(w3, 'mall').paid || {}).length <= 150 && w3.W.store('mall').size() < 40000, '買過的紀錄最多 150 樣，存檔不會變大');
    noWarn(w3, '買價紀錄');
  }
  {
    // 2) 包裹送進背包之後，同一天的處理中途出錯：重新整理不會再送一次
    const w = mk();
    M(w).deliver({ items: [['gift.card', 1]], memo: '測試' });
    const C = w.window.NeonCatalog, get0 = C.get;
    let armed = true;
    C.get = function (id) { if (armed && id === 'gift.card' && w.state.inv['gift.card'] > 0) { armed = false; throw new Error('測試用的錯誤'); } return get0.apply(this, arguments); };
    try { w.nextDay(); } catch (e) { /* 事件處理出錯也照樣往下 */ }
    C.get = get0;
    t.eq(inv(w, 'gift.card'), 1, '包裹已經送進背包');
    const w2 = w.reload();
    t.eq([inv(w2, 'gift.card'), M(w2).parcels().length], [1, 0], '重新整理之後不會再送一次');
    w2.fire('day'); w2.fire('load');
    t.eq(inv(w2, 'gift.card'), 1, '再收到 day／load 也一樣');
  }
  {
    // 3) 別的系統用同一個 key 重複叫配送：送過很多包之後也認得（不會因為紀錄被擠掉而重寄）
    const w = mk();
    M(w).deliver({ items: [['gift.card', 1]], key: 'furn.1' });
    w.nextDay();
    for (let b = 0; b < 3; b++) { for (let i = 0; i < 30; i++) M(w).deliver({ items: [['daily.tissue', 1]], key: 'x.' + b + '.' + i }); w.nextDay(); }
    t.eq(M(w).deliver({ items: [['gift.card', 1]], key: 'furn.1' }), 'done', '送過 90 包之後，同一個 key 還是不會再寄');
    t.eq([inv(w, 'gift.card'), M(w).parcels().length], [1, 0], '沒有多出包裹');
  }
  {
    // 4) 包裝不會讓東西變值錢（包裝好的禮物目錄價＝裡面那樣東西）
    const w = mk({ coin: 500, inv: { 'gift.plush': 1 } });
    w.W.ui.open('gift.wrap', { venue: 'carry.shop' }); ck(w, 'pick'); ck(w, 'wrap'); w.ui.closeAll();
    const C = w.window.NeonCatalog;
    t.eq([inv(w, 'wrap.gift.plush'), C.get('wrap.gift.plush') && C.get('wrap.gift.plush').p], [1, C.get('gift.plush').p], '包好了；目錄價跟裡面的東西一樣');
    t.eq([M(w).sellPrice('wrap.gift.plush'), M(w).sellPrice('wrap.gift.plush', 'high')], [0, 0], '包好的禮物不能賣');
  }
};
