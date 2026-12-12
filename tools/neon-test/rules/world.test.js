/* NeonWorld（os/neon/world.js）的規則測試：node tools/neon-test/rules.js world
   範圍：模組登記、載入器與 ready、事件、存檔與大小上限、系統與 UI 掛點、錢（拆筆、全有或全無、帳本）、
   遊戲日曆（跨月、跨年）、亂數、資料包登記與警告、物件狀態、身分與門禁、行動列與城市選單；
   順便核對假本體（fakehost.js）的資料表跟真的 os/NeonCity.dc.html 一樣。 */
'use strict';

module.exports = async function (t) {
  const fake = t.fake;
  const mk = (o) => t.world(Object.assign({ packs: false }, o));   // 不載 os/neon/w/ 裡真的資料包，只測測試自己登記的
  const j = (v) => JSON.parse(JSON.stringify(v));
  const flush = (w) => w.flush();

  // ---------------------------------------------------------------- 原始碼
  t.section('原始碼的共同規則');
  ['os/neon/world.js', 'tools/neon-test/fakehost.js', 'tools/neon-test/rules.js', 'tools/neon-test/rules/world.test.js'].forEach((f) => t.lint(f));
  {
    const src = t.read('os/neon/world.js');
    t.ok(!/=>/.test(src.replace(/\/\/.*$/gm, '')), 'world.js 不用箭頭函式（ES5 風格）');
    t.ok(!/\b(let|const)\s/.test(src.replace(/\/\/.*$/gm, '').replace(/'[^'\n]*'/g, "''")), 'world.js 只用 var');
    t.ok(!/claude|gpt|openai|anthropic|playwright/i.test(src), 'world.js 裡沒有模型或工具的名字');
  }

  // ---------------------------------------------------------------- 假本體跟真的本體一樣
  t.section('假本體的資料表跟 os/NeonCity.dc.html 一樣');
  {
    const html = t.read('os/NeonCity.dc.html');
    const re = /\{ k: '([a-z]+)', n: '([^']+)', s: '([^']+)', en: '([^']+)'[^\n]*\n\s*locs: (\[\[[^\n]*\]\]) \}/g;
    const real = []; let m;
    while ((m = re.exec(html))) real.push({ k: m[1], n: m[2], s: m[3], en: m[4], locs: JSON.parse(m[5].replace(/'/g, '"')) });
    t.eq(real.length, 6, '本體有六個區');
    t.eq(real.map((d) => ({ k: d.k, n: d.n, s: d.s, en: d.en, locs: d.locs })), fake.DIST.map((d) => ({ k: d.k, n: d.n, s: d.s, en: d.en, locs: d.locs })), '區與地點（名稱、類型、順序）一樣');
    const w = mk();
    real.forEach((d) => t.eq(j(w.W.LOCS[d.k]), d.locs.map((L) => L[0]), 'W.LOCS.' + d.k + ' 跟本體的地點名稱一樣'));
    t.eq(j(w.W.DIST).slice().sort(), real.map((d) => d.k).sort(), 'W.DIST 就是本體的六個區');
    const ok = /const OK = (\[[^\]]*\]);/.exec(html);
    t.eq(JSON.parse(ok[1].replace(/'/g, '"')), fake.FX_KEYS, 'H.apply 認得的變化種類一樣');
    const sk = /\n  SKILLS = (\[\[.*\]\]);/.exec(html);
    t.eq(JSON.parse(sk[1].replace(/'/g, '"')), fake.SKILLS, '技能表一樣');
    t.ok(/if \(fx\.coin != null\) \{ if \(!int\(fx\.coin\) \|\| Math\.abs\(fx\.coin\) > 20000\)/.test(html), '本體單次霓幣上限還是 20000');
    t.ok(/if \(s0\.length > 60000\)/.test(html), '本體 setExt 上限還是 60000');
    t.ok(/this\.modEmit\('apply', \{ src: String\(src \|\| ''\)\.slice\(0, 80\), fx: c \}\)/.test(html), "本體每筆結算會送 'apply' 事件");
    t.ok(/out\.length < 8\)/.test(html), '本體行動列的模組行動上限是 8');
    t.eq(fake.fxErr({ coin: 20001 }), '霓幣變化超出範圍', 'fxErr：超過單次上限');
    t.eq(fake.fxErr({ coin: -20000, food: 40, min: 240 }), '', 'fxErr：剛好在上限內');
    t.eq(fake.fxErr({ nope: 1 }), '不認得的變化：nope', 'fxErr：不認得的鍵');
  }

  // ---------------------------------------------------------------- 模組登記
  t.section('登記成本體模組 world');
  {
    const w = mk({ coin: 500 });
    const W = w.W;
    t.ok(W && W.v === 1, 'window.NeonWorld 存在');
    t.eq(W.SOON, '開發中', 'W.SOON');
    t.eq(w.mods.map((m) => m.id), ['world'], '本體收到 world 模組');
    t.ok(W.H === w.H, 'init 之後 W.H 就是本體工具');
    t.ok(W.isReady(), 'boot 清單是空的時候立刻就緒');
    t.eq(typeof w.window.document, 'undefined', '假 window 沒有 document（檔案頂層不能碰 document）');
    t.eq(w.warns, [], '載入沒有警告');
    t.eq(w.errors, [], '載入沒有錯誤');
    w.load('os/neon/world.js');
    t.eq(w.mods.length, 1, '同一個檔案不會登記兩次');
  }
  {
    const w = fake.makeWorld({ host: 'late' });
    w.load('os/neon/world.js');
    const W = w.W; let got = null, inits = 0;
    t.ok(!W.H, '本體還沒出現時 W.H 是空的');
    t.eq(W.sys({ id: 'early', init: function (W2, H) { inits++; got = H; }, ui: { 'wiki.open': function () { return 'w'; } } }), true, '本體出現前就可以登記系統');
    t.eq(inits, 0, '本體還沒出現：init 先不跑');
    t.ok(W.ui.has('wiki.open'), 'UI 掛點立刻登記好（不等本體）');
    t.eq(j(W.apply({ coin: 1 }, 'x')), { ok: false, err: '還沒進城' }, '本體還沒出現：W.apply 失敗但不丟錯');
    t.eq(W.store('early.x', function () { return { a: 1 }; }).save(), false, '本體還沒出現：save 回傳 false');
    w.mount();
    t.eq(inits, 1, '本體出現（register）時 init 跑一次');
    t.ok(got === w.H, 'init 收到本體工具');
    t.eq(w.mods.map((m) => m.id), ['world'], '晚出現的本體也收得到 NeonMods 裡的 world');
    w.fire('tick');
    t.eq(inits, 1, 'init 不會再跑第二次');
  }

  // ---------------------------------------------------------------- 小工具
  t.section('小工具：hash、rng、hm、nc、T、pick');
  {
    const W = mk().W;
    t.eq(W.hash(''), 2166136261, 'hash 空字串是 FNV 起始值');
    t.eq(W.hash('neon'), W.hash('neon'), 'hash 同樣的字得到同樣的數');
    t.ok(W.hash('a') !== W.hash('b'), 'hash 不同的字不一樣');
    t.ok(W.hash('新霓市') >= 0 && W.hash('新霓市') <= 4294967295 && Math.floor(W.hash('新霓市')) === W.hash('新霓市'), 'hash 是 32 位元的非負整數');
    const a = W.rng('seed-1'), b = W.rng('seed-1'), c = W.rng('seed-2');
    const A = [a(), a(), a(), a(), a()], B = [b(), b(), b(), b(), b()], C = [c(), c(), c(), c(), c()];
    t.eq(A, B, 'rng：同一個種子每次都是同一串');
    t.ok(JSON.stringify(A) !== JSON.stringify(C), 'rng：不同種子不一樣');
    t.ok(A.every((x) => x >= 0 && x < 1), 'rng：都在 0（含）到 1（不含）之間');
    t.eq(W.rng(12345)(), W.rng(12345)(), 'rng：也可以給數字當種子');
    t.eq(W.rng('7')() === W.rng(7)(), false, 'rng：字串 7 跟數字 7 是不同的種子');
    const r = W.rng('spread'); let lo = 0, n = 4000; for (let i = 0; i < n; i++) if (r() < 0.5) lo++;
    t.ok(lo > n * 0.45 && lo < n * 0.55, 'rng：分佈大致平均（' + lo + '/' + n + '）');
    t.eq([W.hm(0), W.hm(480), W.hm(605), W.hm(1439), W.hm(1440), W.hm(1500), W.hm(-30)], ['00:00', '08:00', '10:05', '23:59', '24:00', '01:00', '23:30'], 'hm');
    t.eq([W.nc(0), W.nc(5), W.nc(1280), W.nc(1234567), W.nc(-5), W.nc(-20000), W.nc(12.6)], ['0 NC', '5 NC', '1,280 NC', '1,234,567 NC', '−5 NC', '−20,000 NC', '13 NC'], 'nc（負數用 U+2212）');
    t.eq(W.T({ day: 1, min: 480 }), 1920, 'T：第 1 天 08:00 是絕對分鐘 1920');
    t.eq(W.T({ day: 3, min: 0 }) - W.T({ day: 2, min: 1439 }), 1, 'T：跨日連續');
    t.eq(W.T(null), 0, 'T：沒有快照是 0');
    t.eq([W.pick(['a', 'b', 'c'], function () { return 0; }), W.pick(['a', 'b', 'c'], function () { return 0.5; }), W.pick(['a', 'b', 'c'], function () { return 0.9999; }), W.pick(['a', 'b', 'c'], function () { return 1; })], ['a', 'b', 'c', 'c'], 'pick 照給的亂數函式選');
    t.eq(W.pick([], W.rng('x')), undefined, 'pick 空陣列是 undefined');
    t.ok(['a', 'b'].indexOf(W.pick(['a', 'b'])) >= 0, 'pick 不給亂數函式也可以');
  }

  // ---------------------------------------------------------------- 事件
  t.section('事件：on／off／emit、本體事件原樣轉送');
  {
    const w = mk({ coin: 1000 }), W = w.W;
    const got = [];
    const f1 = function (d) { got.push(['a', d]); }, f2 = function () { throw new Error('壞掉的聽眾'); }, f3 = function (d) { got.push(['c', d]); };
    t.ok(W.on('x.test', f1) === W, 'on 回傳 W（可以串）');
    W.on('x.test', f2); W.on('x.test', f3);
    t.eq(W.emit('x.test', { n: 1 }), 3, 'emit 回傳叫到幾個聽眾');
    t.eq(got, [['a', { n: 1 }], ['c', { n: 1 }]], '一個聽眾出錯不影響別人，順序照登記的先後');
    t.ok(w.warns.some((x) => /事件處理出錯/.test(x)), '出錯會印警告');
    W.off('x.test', f1); W.off('x.test', function () {});
    got.length = 0; W.emit('x.test', { n: 2 });
    t.eq(got, [['c', { n: 2 }]], 'off 之後不再收到');
    t.eq(W.emit('x.nobody', {}), 0, '沒有人聽：0');
    const all = []; W.on('*', function (d, evt) { all.push(evt); });
    W.emit('x.one', {}); W.emit('x.two', {});
    t.eq(all, ['x.one', 'x.two'], "'*' 的聽眾收到全部事件與事件名稱");

    const seen = []; ['tick', 'arrive', 'act', 'day', 'life', 'load', 'apply'].forEach((k) => W.on(k, function (d) { seen.push([k, !!(d && d.snap && d.snap.scr === 'city'), j(d.data)]); }));
    t.eq(w.fire('tick'), false, 'world 不搶 tick（回傳 false）');
    t.eq(w.fire('arrive'), false, 'world 不搶 arrive');
    t.eq(w.fire('act', { k: 'rest', n: '休息' }), false, 'world 不搶 act');
    w.fire('day'); w.fire('load'); w.fire('life');
    w.H.apply({ coin: -10 }, 'other');
    t.eq(seen, [['tick', true, {}], ['arrive', true, {}], ['act', true, { k: 'rest', n: '休息' }], ['day', true, {}], ['load', true, {}], ['life', true, {}], ['apply', true, { src: 'other', fx: { coin: -10 } }]], '七種本體事件都轉成 { snap, data }');
    const M = w.mods[0]; let always = true;
    ['tick', 'arrive', 'act', 'day', 'life', 'load', 'apply', 'whatever'].forEach((k) => { if (M.on(k, w.H.snap(), {}) !== false) always = false; });
    t.ok(always, 'M.on 永遠回傳 false');
    t.eq(M.on('tick', null, null), false, '快照是空的也不會丟錯');
  }

  // ---------------------------------------------------------------- 存檔
  t.section('存檔：W.store 來回、補欄位、大小上限、開新人生／讀檔清快取');
  {
    const w = mk({ coin: 800 }), W = w.W;
    t.throws(() => W.store('X', null), 'id 不合規則會丟錯（大寫）');
    t.throws(() => W.store('a', null), 'id 太短會丟錯');
    t.throws(() => W.store('abcdefghijklmnopqrstuvwxyz', null), 'id 超過 24 個字會丟錯');
    t.throws(() => W.store('a_b', null), 'id 不能有底線');
    const st = W.store('t.demo', function () { return { v: 1, n: 0, list: [], map: {} }; });
    t.ok(W.store('t.demo') === st, '同一個 id 拿到同一個 store');
    t.eq(st.id, 't.demo', 'store.id');
    const x = st.get();
    t.eq(j(x), { v: 1, n: 0, list: [], map: {} }, '第一次是空白資料');
    t.ok(st.get() === x, 'get() 回傳同一個物件（記憶體快取）');
    t.eq(w.H.ext('t.demo'), undefined, '還沒 save 之前不寫進存檔');
    x.n = 7; x.list.push('a'); x.map.k = { deep: [1, 2] };
    t.eq(st.save(), true, 'save 成功回傳 true');
    t.eq(j(w.H.ext('t.demo')), { v: 1, n: 7, list: ['a'], map: { k: { deep: [1, 2] } } }, '寫進 H.ext');
    t.eq(st.size(), JSON.stringify(j(x)).length, 'size() 是 JSON 長度');

    const w2 = w.reload(), st2 = w2.W.store('t.demo', function () { return { v: 1, n: 0, list: [], map: {}, extra: 'new' }; });
    t.eq(j(st2.get()), { v: 1, n: 7, list: ['a'], map: { k: { deep: [1, 2] } }, extra: 'new' }, '重新整理後資料還在；新版多出來的欄位用空白值補上');
    w2.state.ext['t.bad'] = { v: 1, list: 'oops', map: null, n: '7' };
    const bad = w2.W.store('t.bad', function () { return { v: 1, n: 0, list: [], map: {} }; }).get();
    t.eq(j(bad), { v: 1, list: [], map: {}, n: 0 }, '型別不對的欄位換成空白值（壞資料不會讓程式出錯）');
    w2.state.ext['t.arr'] = [1, 2, 3];
    t.eq(j(w2.W.store('t.arr', function () { return { a: 1 }; }).get()), { a: 1 }, '整份資料不是物件：用空白資料');
    t.eq(j(w2.W.store('t.noblank').get()), {}, '沒給空白函式：空物件');

    // 大小上限
    const big = W.store('t.big', function () { return { s: '' }; }), bx = big.get();
    bx.s = 'x'.repeat(1000); t.eq(big.save(), true, '小資料存得進去');
    const before = w.warns.length;
    bx.s = 'y'.repeat(58000);
    t.eq(big.save(), false, 'JSON 超過 58,000 字元：save 回傳 false');
    t.ok(w.warns.length === before + 1 && /太大/.test(w.warns[before]) && /t\.big/.test(w.warns[before]), '印出警告（含 id）');
    t.eq(w.H.ext('t.big').s.length, 1000, '存檔裡還是上一次成功的內容（沒有被蓋掉也沒有被清空）');
    t.eq(big.get().s.length, 58000, '記憶體裡的資料還在（不會默默丟掉）');
    bx.s = 'z'.repeat(58000 - 8); t.eq(JSON.stringify(j(bx)).length, 58000, '（剛好 58,000 字元）');
    t.eq(big.save(), true, '剛好 58,000 字元可以存');
    t.eq(W.MAXLEN, 58000, 'W.MAXLEN');
    const cyc = W.store('t.cyc', function () { return {}; }); cyc.get().self = cyc.get();
    t.eq(cyc.save(), false, '不能序列化的資料：save 回傳 false、不丟錯');

    // reset / drop
    const r = st.reset();
    t.eq(j(r), { v: 1, n: 0, list: [], map: {} }, 'reset 回到空白');
    t.eq(j(w.H.ext('t.demo')), { v: 1, n: 0, list: [], map: {} }, 'reset 也寫進存檔');
    r.n = 99; st.drop();
    t.eq(st.get().n, 0, 'drop：丟掉沒存的修改，重新從存檔讀');

    // 開新人生、讀檔
    const ws = mk({ coin: 500 }), S = ws.W.store('t.life', function () { return { n: 0 }; });
    S.get().n = 5; S.save();
    let seenInLife = null, seenInSys = null;
    ws.W.on('life', function () { seenInLife = ws.W.store('t.life').get().n; });
    ws.W.sys({ id: 't.lifesys', on: function (type) { if (type === 'life') seenInSys = ws.W.store('t.life').get().n; } });
    ws.newLife();
    t.eq(seenInLife, 0, "開新人生：W.on('life') 的聽眾讀到的已經是新的空白資料（快取在轉送之前就清掉）");
    t.eq(seenInSys, 0, '開新人生：系統的 on 讀到的也是新的');
    t.eq(S.get().n, 0, '開新人生之後 store 是空白的');
    S.get().n = 3; S.save(); S.get().n = 44;   // 44 沒有存
    let seenInLoad = null; ws.W.on('load', function () { seenInLoad = ws.W.store('t.life').get().n; });
    ws.fire('load');
    t.eq(seenInLoad, 3, '讀檔：快取清掉、重新從存檔讀（沒存的修改不見）');
  }

  // ---------------------------------------------------------------- 系統與 UI 掛點
  t.section('系統登記與 UI 掛點');
  {
    const w = mk({ coin: 300 }), W = w.W;
    const log = [];
    const def = { id: 't.bank', init: function (W2, H) { log.push(['init', W2 === W, H === w.H]); }, on: function (type, snap, data) { log.push([type, snap.coin, j(data)]); }, ui: { 'bank.atm': function (ctx) { log.push(['atm', !!ctx.snap, typeof ctx.done, ctx.venue || null]); ctx.done(true); return 42; }, 'bank.counter': 'not a function' } };
    t.eq(W.sys(def), true, '登記成功');
    t.eq(log, [['init', true, true]], 'init(W, H) 立刻執行（本體已經在）');
    t.eq(j(W.sysList()), ['t.bank'], 'sysList');
    t.eq(W.sys({ id: 't.bank', init: function () { log.push('dup'); } }), false, '同一個 id 再登記：忽略');
    t.ok(W.problems.some((p) => /重複登記/.test(p) && /t\.bank/.test(p)), '重複登記有記在 W.problems');
    t.eq(W.sys({}), false, '沒有 id：不登記');
    t.eq(W.sys(null), false, 'null：不登記');
    W.sys({ id: 't.broken', init: function () { throw new Error('init 壞了'); }, on: function () { throw new Error('on 壞了'); } });
    W.sys({ id: 't.after', on: function (type) { log.push('after:' + type); } });
    log.length = 0;
    w.fire('tick'); w.fire('day');
    t.eq(log, [['tick', 300, {}], 'after:tick', ['day', 300, {}], 'after:day'], '系統的 on 收到本體事件；前一個系統出錯不影響下一個');
    t.ok(w.warns.some((x) => /系統啟動失敗/.test(x)) && w.warns.some((x) => /系統出錯/.test(x)), '系統出錯會印警告');

    t.ok(W.ui.has('bank.atm'), 'sys.ui 裡的函式登記成掛點');
    t.ok(!W.ui.has('bank.counter'), '不是函式的不登記');
    log.length = 0;
    t.eq(W.ui.open('bank.atm', { venue: 'core.bank' }), true, 'open 成功回傳 true');
    t.eq(log, [['atm', true, 'function', 'core.bank']], '掛點收到 ctx（自動補上 snap 與 done）');
    t.eq(W.ui.open('bank.atm'), true, '不給 ctx 也可以');
    t.eq(W.ui.call('bank.atm', {}), 42, 'call 拿到回傳值');
    t.eq(W.ui.open('nope.x', {}), false, '沒有這個掛點：false');
    t.eq(W.ui.call('nope.x', {}), undefined, '沒有這個掛點：call 是 undefined');
    t.eq(W.ui.reg('bank.atm', function () {}), false, '掛點重複登記：保留先登記的');
    t.eq(W.ui.reg('', function () {}), false, '空名稱不登記');
    t.eq(W.ui.reg('x.y', 'nope'), false, '不是函式不登記');
    t.eq(W.ui.reg('t.boom', function () { throw new Error('掛點壞了'); }), true, '一般登記');
    t.eq(W.ui.open('t.boom', {}), false, '掛點丟錯：open 回傳 false（呼叫端顯示開發中）');
    t.eq(W.ui.call('t.boom', {}), undefined, '掛點丟錯：call 回傳 undefined');
    t.eq(j(W.ui.list()).sort(), ['bank.atm', 't.boom'], 'list');
    W.ui.unreg('t.boom');
    t.ok(!W.ui.has('t.boom'), 'unreg');
    t.ok(W.HOOKS.indexOf('bank.atm') >= 0 && W.HOOKS.indexOf('wiki.open') >= 0 && W.HOOKS.indexOf('start.saves') >= 0 && W.HOOKS.indexOf('phone.open') >= 0, 'W.HOOKS 有合約表上的掛點');
    t.eq(W.HOOKS.length, new Set(j(W.HOOKS)).size, 'W.HOOKS 沒有重複');
  }

  // ---------------------------------------------------------------- 錢與帳本
  t.section('錢：apply／pay／earn／can、帳本');
  {
    const w = mk({ coin: 500, food: 50, min: 600, day: 3 }), W = w.W;
    const ev = []; W.on('spend', function (d) { ev.push(['spend', j(d)]); }); W.on('earn', function (d) { ev.push(['earn', j(d)]); });
    t.eq(j(W.ledger()), [], '一開始帳本是空的');
    t.eq(j(W.pay(120, '午餐', { food: 30, min: 20 })), { ok: true, err: '' }, 'pay 成功');
    t.eq([w.state.coin, w.state.min], [380, 620], '霓幣、時間照變');
    t.ok(w.state.food > 78 && w.state.food <= 80, '飽食 +30（扣掉 20 分鐘的消耗）');
    t.eq(w.applied.length, 1, '一次結算只呼叫一次 H.apply');
    t.eq(w.applied[0], { fx: { food: 30, min: 20, coin: -120 }, src: 'world' }, 'H.apply 收到合併後的變化；沒給 src 是 world');
    t.eq(j(W.ledger()), [{ day: 3, hm: '10:20', amt: -120, memo: '午餐', src: 'world', bal: 380 }], '帳本記一筆（時間是結算完的時間）');
    t.eq(ev, [['spend', { amount: 120, memo: '午餐', src: 'world', bal: 380 }]], "發 'spend' 事件");
    t.eq(j(W.earn(75, '打工薪水', null, 'job')), { ok: true, err: '' }, 'earn 成功');
    t.eq(w.state.coin, 455, '收入進帳');
    t.eq(ev[1], ['earn', { amount: 75, memo: '打工薪水', src: 'job', bal: 455 }], "發 'earn' 事件");
    t.eq(j(W.ledger()).map((e) => [e.amt, e.memo, e.src, e.bal]), [[75, '打工薪水', 'job', 455], [-120, '午餐', 'world', 380]], '帳本新的在前');
    t.eq(j(W.apply({ coin: -55, mood: 5 }, '電影票', 'cinema')), { ok: true, err: '' }, 'apply 也記帳');
    t.eq(j(W.ledger())[0], { day: 3, hm: '10:20', amt: -55, memo: '電影票', src: 'cinema', bal: 400 }, 'apply 的帳本紀錄');
    const n0 = w.applied.length, led0 = W.ledger().length;
    t.eq(j(W.apply({ mood: 3 }, '散步')), { ok: true, err: '' }, '沒有動到霓幣的 apply');
    t.eq(W.ledger().length, led0, '沒有動到霓幣：不記帳');
    t.eq(w.applied.length, n0 + 1, '（有呼叫 H.apply）');

    // 失敗：整筆不生效
    const snap0 = JSON.stringify(w.saveData());
    t.eq(j(W.pay(401, '太貴')), { ok: false, err: '霓幣不夠' }, '錢不夠：失敗並回傳本體的原因');
    t.eq(j(W.pay(10, '壞資料', { en: 999 })), { ok: false, err: '數值變化超出範圍：en' }, '附帶的變化不合規則：整筆失敗');
    t.eq(j(W.pay(10, '壞資料', { nope: 1 })), { ok: false, err: '不認得的變化：nope' }, '不認得的鍵：整筆失敗');
    t.eq(j(W.pay(10, '缺材料', { inv: { 'x.none': -1 } })).ok, false, '缺材料：整筆失敗');
    t.eq(j(W.pay(-5, '負數')), { ok: false, err: '金額不對' }, 'pay 負數');
    t.eq(j(W.pay(1.5, '小數')), { ok: false, err: '金額不對' }, 'pay 小數');
    t.eq(j(W.pay(NaN, 'NaN')), { ok: false, err: '金額不對' }, 'pay NaN');
    t.eq(j(W.pay('100', '字串')), { ok: false, err: '金額不對' }, 'pay 字串');
    t.eq(j(W.earn(-1, '負數')), { ok: false, err: '金額不對' }, 'earn 負數');
    t.eq(j(W.earn(5000001, '太大')), { ok: false, err: '金額太大了' }, '單筆超過 5,000,000');
    t.eq(JSON.stringify(w.saveData()), snap0, '失敗的結算完全沒有改到存檔');
    t.eq(W.ledger().length, led0, '失敗的結算不記帳');
    t.eq(ev.length, 3, '失敗的結算不發事件');
    t.eq(j(W.pay(0, '免費', { mood: 2 })), { ok: true, err: '' }, 'pay 0 元可以（只有其他變化）');
    t.eq(W.ledger().length, led0, '0 元不記帳');

    // can
    t.eq(j(W.can({ coin: -400 })), { ok: true, err: '' }, 'can：付得起');
    t.eq(j(W.can({ coin: -401 })), { ok: false, err: '霓幣不夠' }, 'can：付不起');
    t.eq(j(W.can({ coin: -30000 })), { ok: false, err: '霓幣不夠' }, 'can：超過單次上限的金額照總額看付不付得起');
    t.eq(j(W.can({ coin: 30000 })), { ok: true, err: '' }, 'can：超過單次上限的收入可以（會拆筆）');
    t.eq(j(W.can({ min: 900 })).ok, false, 'can：其他不合規則的變化');
    t.eq(w.state.coin, 400, 'can 不會改任何東西');
  }
  {
    // 拆筆
    const w = mk({ coin: 60000, min: 480 }), W = w.W;
    const ev = []; W.on('spend', function (d) { ev.push(j(d)); }); W.on('earn', function (d) { ev.push(j(d)); });
    t.eq(j(W.pay(50000, '買車頭期款', { mood: 10, flags: { 'car.own': true } }, 'dealer')), { ok: true, err: '' }, '付 50,000（超過單次上限）成功');
    t.eq(w.applied.map((a) => a.fx), [{ coin: -20000 }, { coin: -20000 }, { mood: 10, flags: { 'car.own': true }, coin: -10000 }], '拆成三次 H.apply，其他變化跟最後一筆一起');
    t.ok(w.applied.every((a) => a.src === 'dealer'), '每一筆的 src 都一樣');
    t.eq([w.state.coin, w.state.flags['car.own']], [10000, true], '總共扣 50,000，旗標也設好');
    t.eq(j(W.ledger()), [{ day: 1, hm: '08:00', amt: -50000, memo: '買車頭期款', src: 'dealer', bal: 10000 }], '帳本只記一筆 50,000');
    t.eq(ev, [{ amount: 50000, memo: '買車頭期款', src: 'dealer', bal: 10000 }], "只發一次 'spend'");
    const n = w.applied.length;
    t.eq(j(W.pay(20001, '付不起')), { ok: false, err: '霓幣不夠' }, '總額付不起：直接失敗');
    t.eq(w.applied.length, n, '總額付不起：一次 H.apply 都沒有呼叫');
    t.eq(j(W.earn(45000, '賣畫', { en: 999 })).ok, false, '拆筆時其他變化不合規則：失敗');
    t.eq(j(W.earn(45000, '賣畫', { min: 2000 })).ok, false, '拆筆時時間不合規則：失敗');
    t.eq(w.applied.length, n, '不合規則：一次 H.apply 都沒有呼叫（先檢查完才動）');
    t.eq(w.state.coin, 10000, '霓幣沒有變');
    t.eq(j(W.earn(45000, '賣畫', { fans: 10 })), { ok: true, err: '' }, '收 45,000 成功');
    t.eq(w.applied.slice(n).map((a) => a.fx), [{ coin: 20000 }, { coin: 20000 }, { fans: 10, coin: 5000 }], '收入也拆成三筆');
    t.eq(w.state.coin, 55000, '進帳 45,000');
    t.eq(j(W.ledger())[0], { day: 1, hm: '08:00', amt: 45000, memo: '賣畫', src: 'world', bal: 55000 }, '帳本一筆 +45,000');
    t.eq(j(W.pay(20000, '剛好上限')), { ok: true, err: '' }, '剛好 20,000 不拆');
    t.eq(w.applied[w.applied.length - 1].fx, { coin: -20000 }, '剛好 20,000：一次 H.apply');
    t.eq(j(W.apply({ coin: -35000 }, '大筆 apply')), { ok: true, err: '' }, 'W.apply 的大金額也會拆');
    t.eq(w.state.coin, 0, '（55,000 − 20,000 − 35,000 = 0）');
    t.eq(j(W.pay(1, '沒錢了')), { ok: false, err: '霓幣不夠' }, '沒錢了');

    // 中途失敗要退回
    const w3 = mk({ coin: 90000 }), W3 = w3.W;
    const orig = w3.H.apply; let k = 0;
    w3.H.apply = function (fx, src) { k++; if (k === 3) return { ok: false, err: '模擬第三筆失敗' }; return orig(fx, src); };
    const ev3 = []; W3.on('spend', function (d) { ev3.push(d); });
    t.eq(j(W3.pay(70000, '會失敗的大筆', { mood: 5 })), { ok: false, err: '模擬第三筆失敗' }, '拆筆中途失敗：回傳原因');
    w3.H.apply = orig;
    t.eq(w3.state.coin, 90000, '已經扣的兩筆退回來了（整筆不生效）');
    t.eq(w3.applied.map((a) => [a.fx.coin, a.src]), [[-20000, 'world'], [-20000, 'world'], [20000, 'world:undo'], [20000, 'world:undo']], '退回的兩筆標成 :undo');
    t.eq(j(W3.ledger()), [], '失敗的整筆不記帳');
    t.eq(ev3.length, 0, "失敗不發 'spend'");
    w3.fire('tick');
    t.eq(j(W3.ledger()), [], '之後的事件也不會補一筆「其他收支」（餘額沒有變）');
  }
  {
    // 帳本：別人改的霓幣、'apply' 通知、上限、重新整理
    const w = mk({ coin: 1000 }), W = w.W;
    w.fire('tick');
    t.eq(j(W.ledger()), [], '基準值設好之後沒有多餘的紀錄');
    w.state.coin += 500; w.fire('tick'); w.fire('tick'); w.fire('arrive');
    t.eq(j(W.ledger()), [{ day: 1, hm: '08:00', amt: 500, memo: '其他收支', src: 'host', bal: 1500 }], '本體自己改的霓幣：補記一筆「其他收支」，只記一次');
    w.H.apply({ coin: -30, food: 5 }, 'place');
    t.eq(j(W.ledger())[0], { day: 1, hm: '08:00', amt: -30, memo: '其他收支', src: 'place', bal: 1470 }, "別的模組直接 H.apply：照 'apply' 通知補記，src 是那個模組");
    w.fire('tick');
    t.eq(W.ledger().length, 2, '同一筆不會記兩次');
    w.H.apply({ mood: 1 }, 'place');
    t.eq(W.ledger().length, 2, '沒動到霓幣的結算不記');
    w.state.coin -= 70;
    t.eq(j(W.ledger())[0], { day: 1, hm: '08:00', amt: -70, memo: '其他收支', src: 'host', bal: 1400 }, 'W.ledger() 被呼叫時也會先對一次帳');

    // 自己結算時：系統收到 'apply' 的時候帳本已經記好；不會多一筆「其他收支」
    const seen = [];
    W.sys({ id: 't.watch', on: function (type, snap, data) { if (type === 'apply') seen.push([data.src, j(data.fx), j(W.ledger())[0].memo, snap.coin]); } });
    W.pay(100, '門票', null, 'park');
    t.eq(seen, [['park', { coin: -100 }, '門票', 1300]], "W.pay 之後系統收到一次 'apply'，那時帳本最新一筆已經是這筆");
    t.eq(j(W.ledger()).map((e) => e.memo), ['門票', '其他收支', '其他收支', '其他收支'], '自己的結算只記自己那一筆');
    seen.length = 0;
    w.state.coin = 70000; w.fire('tick');
    W.pay(45000, '大筆', null, 'big');
    t.eq(seen.map((s) => [s[0], s[1].coin, s[2]]), [['big', -20000, '大筆'], ['big', -20000, '大筆'], ['big', -5000, '大筆']], "拆筆：每一次 H.apply 各通知一次，而且都在整筆記完帳之後");
    t.eq(j(W.ledger())[0], { day: 1, hm: '08:00', amt: -45000, memo: '大筆', src: 'big', bal: 25000 }, '拆筆的帳本還是一筆');

    // 系統在 'apply' 裡又結算：不會繞圈
    const w2 = mk({ coin: 1000 }), W2 = w2.W; let fee = 0;
    W2.sys({ id: 't.fee', on: function (type, snap, data) { if (type === 'apply' && data.fx.coin < 0) { fee++; W2.pay(1, '手續費', null, 'fee'); } } });
    W2.pay(100, '買東西', null, 'shop');
    t.eq([fee, w2.applied.length, w2.state.coin], [1, 2, 899], "系統在 'apply' 裡再付一筆：只多一次，不會無限繞圈");
    t.eq(j(W2.ledger()).map((e) => [e.amt, e.memo, e.bal]), [[-1, '手續費', 899], [-100, '買東西', 900]], '兩筆都有記，餘額正確');
    w2.H.apply({ coin: -10 }, 'other');
    t.eq([fee, w2.applied.length, w2.state.coin], [2, 4, 888], "別的模組的結算：系統一樣收到 'apply'，再付的那筆不會再通知");
    t.eq(j(W2.ledger()).map((e) => [e.amt, e.memo, e.src]).slice(0, 2), [[-1, '手續費', 'fee'], [-10, '其他收支', 'other']], '帳本順序與內容正確');

    // 帳本上限 200
    const w4 = mk({ coin: 5000 }), W4 = w4.W;
    for (let i = 1; i <= 205; i++) W4.pay(1, '第' + i + '筆');
    const L = j(W4.ledger());
    t.eq(L.length, 200, '帳本只留最近 200 筆');
    t.eq([L[0].memo, L[0].bal, L[199].memo, L[199].bal], ['第205筆', 4795, '第6筆', 4994], '新的在前、最舊的被擠掉');
    t.ok(JSON.stringify(w4.H.ext('world')).length < 20000, 'world 這個 store 不大（' + JSON.stringify(w4.H.ext('world')).length + ' 字元）');
    W4.pay(1, '很長的備註'.repeat(20));
    t.eq(j(W4.ledger())[0].memo.length, 40, '備註最多 40 個字');
    W4.earn(3, '', null, 'x'.repeat(60));
    t.eq([j(W4.ledger())[0].memo, j(W4.ledger())[0].src.length], ['收入', 24], '沒寫備註用「收入／支出」；src 最多 24 個字');
    const w5 = w4.reload();
    t.eq(j(w5.W.ledger()).slice(0, 3), j(W4.ledger()).slice(0, 3), '重新整理後帳本還在');
    t.eq(w5.W.ledger().length, 200, '重新整理後沒有多出「其他收支」');
    w5.newLife({ coin: 30000 });
    t.eq(j(w5.W.ledger()), [], '開新人生：帳本清空，也不會把起始資金記成收入');
    w5.W.pay(10, '新人生第一筆');
    t.eq(j(w5.W.ledger()), [{ day: 1, hm: '08:00', amt: -10, memo: '新人生第一筆', src: 'world', bal: 29990 }], '新人生的帳本從頭記');

    const wt = mk({ scr: 'title', coin: 100 });
    t.eq(j(wt.W.pay(10, '標題畫面')), { ok: false, err: '還沒進城' }, '還沒進城：pay 失敗');
    t.eq(j(wt.W.earn(30000, '標題畫面')), { ok: false, err: '還沒進城' }, '還沒進城：大筆也失敗、不會拆到一半');
    t.eq(wt.state.coin, 100, '還沒進城：霓幣沒變');
    t.eq(j(wt.W.ledger()), [], '還沒進城：帳本是空的');
  }

  // ---------------------------------------------------------------- 日曆
  t.section('遊戲日曆：W.cal');
  {
    const W = mk().W, C = (d) => j(W.cal(d));
    t.eq(C(1), { day: 1, y: 1, m: 4, d: 7, wd: 1, wdName: '星期一', season: 'spring', doy: 97, text: '市民元年 4月7日 星期一' }, '第 1 天＝市民元年 4 月 7 日星期一');
    t.eq([C(2).text, C(7).text, C(8).text], ['市民元年 4月8日 星期二', '市民元年 4月13日 星期日', '市民元年 4月14日 星期一'], '星期往下排');
    t.eq([C(7).wd, C(8).wd, C(6).wdName], [0, 1, '星期六'], 'wd 0＝星期日');
    const md = (d) => { const c = C(d); return [c.y, c.m, c.d]; };
    t.eq([md(24), md(25)], [[1, 4, 30], [1, 5, 1]], '4 月有 30 天');
    t.eq([md(55), md(56)], [[1, 5, 31], [1, 6, 1]], '5 月有 31 天');
    t.eq([md(85), md(86)], [[1, 6, 30], [1, 7, 1]], '6 月有 30 天');
    t.eq([md(269), md(270)], [[1, 12, 31], [2, 1, 1]], '跨年：12 月 31 日的隔天是市民 2 年 1 月 1 日');
    t.eq(C(270).text, '市民2年 1月1日 星期四', '市民 2 年元旦的文字');
    t.eq([md(300), md(301)], [[2, 1, 31], [2, 2, 1]], '1 月有 31 天');
    t.eq([md(328), md(329)], [[2, 2, 28], [2, 3, 1]], '2 月固定 28 天');
    t.eq([md(365), md(366)], [[2, 4, 6], [2, 4, 7]], '滿一年回到 4 月 7 日（年份在元旦才換）');
    t.eq([md(634), md(635)], [[2, 12, 31], [3, 1, 1]], '第二次跨年');
    t.eq(md(693), [3, 2, 28], '市民 3 年的 2 月也是 28 天');
    t.eq(md(694), [3, 3, 1], '沒有閏年');
    t.eq([C(55).season, C(56).season, C(147).season, C(148).season, C(238).season, C(239).season, C(328).season, C(329).season], ['spring', 'summer', 'summer', 'autumn', 'autumn', 'winter', 'winter', 'spring'], '季節：3–5 春、6–8 夏、9–11 秋、12–2 冬');
    t.eq([md(147), md(148), md(238), md(239)], [[1, 8, 31], [1, 9, 1], [1, 11, 30], [1, 12, 1]], '（季節交界的日期）');
    t.eq([C(1).doy, C(269).doy, C(270).doy, C(365).doy], [97, 365, 1, 96], 'doy：一年裡的第幾天');
    t.eq(j(W.cal({ day: 270, min: 600 })).text, '市民2年 1月1日 星期四', '可以直接給快照');
    t.eq([C(0).day, C(-9).day, C('x').day, C(null).day, C(2.9).day], [1, 1, 1, 1, 2], '不合理的天數當成第 1 天；小數無條件捨去');
    let okAll = true, why = '';
    let prev = C(1);
    for (let d = 2; d <= 1200 && okAll; d++) {
      const c = C(d), ML = j(W.cal.MLEN);
      const sameMonth = c.y === prev.y && c.m === prev.m && c.d === prev.d + 1;
      const nextMonth = c.d === 1 && prev.d === ML[prev.m - 1] && ((c.m === prev.m + 1 && c.y === prev.y) || (c.m === 1 && prev.m === 12 && c.y === prev.y + 1));
      if (!(sameMonth || nextMonth) || c.wd !== (prev.wd + 1) % 7 || c.m < 1 || c.m > 12 || c.d < 1 || c.d > ML[c.m - 1] || W.cal.of(c.y, c.m, c.d) !== d) { okAll = false; why = '第 ' + d + ' 天：' + JSON.stringify(c); }
      prev = c;
    }
    t.ok(okAll, '第 1–1200 天：每天剛好往後一天、星期連續、cal.of 反查得到同一天 ' + why);
    t.eq([W.cal.of(1, 4, 7), W.cal.of(2, 1, 1), W.cal.of(1, 12, 25), W.cal.of(3, 2, 28), W.cal.of(1, 4, 6)], [1, 270, 263, 693, 0], 'cal.of(年, 月, 日)');
    t.eq(j(W.cal.MLEN), [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], 'cal.MLEN');
    t.eq(j(W.cal.WD)[0], '星期日', 'cal.WD');
    const w = mk({ day: 270 });
    t.eq([j(w.H.snap().date), w.H.snap().season], [{ y: 2050, m: 1, d: 1 }, 'winter'], '本體的 snap.date／season 跟著 W.cal 走（市民元年＝2049）');
  }

  // ---------------------------------------------------------------- 資料包
  t.section('資料包：W.pack、W.venues、W.obj、警告');
  const PACK = () => ({
    items: { 'core.t.tea': { n: '測試紅茶', cat: '飲料', p: 45, keep: 3, use: { food: 6 }, desc: '測試用的茶。' } },
    txt: { 'core.t.sign': '歡迎光臨測試館。' },
    handlers: { CAN: { 'core.t.can': function () { return ''; } }, DYN: {}, POST: { 'core.t.post': function () {} } },
    venues: [
      { id: 'core.t.hall', dist: 'core', near: ['霓虹國際百貨'], name: '測試館', cat: '購物', blurb: '測試用。', hours: [10, 22], rooms: [['1f', '一樓'], ['2f', '二樓']],
        objs: [
          { code: 'NC-TS-001', k: 'lamp', room: '1f', name: '測試檯燈', art: '💡', type: 'device', sprite: 'lamp', st: { on: false, n: 0 }, vars: { color: [['w', '奶油白'], ['b', '霧藍']] }, actions: [{ id: 'toggle', label: '開關', kind: 'toggle', key: 'on' }, { id: 'look', label: '看看', kind: 'read', txt: 'core.t.sign' }] },
          { code: 'NC-TS-002', k: 'atm', room: '2f', name: '測試提款機', type: 'device', sprite: 'machine', actions: [{ id: 'atm', label: '使用', ui: 'bank.atm' }, { id: 'game', label: '玩', mini: 'arcade', arg: { mode: 'claw' } }] }
        ],
        jobs: [{ id: 'core.t.clerk', n: '店員', pay: 90, shifts: [[10, 14]], tasks: [['work', 'shelf'], ['work', 'cashier']] }] },
      { id: 'core.t.cafe', dist: 'core', near: ['霓虹國際百貨', '空橋咖啡'], name: '測試咖啡', cat: '餐飲', objs: [{ code: 'NC-TC-001', name: '吧台', type: 'furn', sprite: 'counter', actions: [{ id: 'sit', label: '坐下' }] }] }
    ]
  });
  {
    const w = mk({ dist: 'core', loc: '霓虹國際百貨', coin: 100 }), W = w.W;
    const got = []; W.on('pack', function (d) { got.push(j(d)); });
    const P = PACK();
    t.eq(W.pack('t-core', P), true, '登記成功');
    t.eq(got, [{ id: 't-core', venues: ['core.t.hall', 'core.t.cafe'] }], "發 'pack' 事件");
    t.eq(w.warns, [], '合規則的資料包沒有警告');
    t.eq(j(W.problems), [], 'W.problems 是空的');
    t.eq(j(W.packs()), ['t-core'], 'W.packs()');
    t.eq(w.window.NeonCatalog.name('core.t.tea'), '測試紅茶', '物品進了 NeonCatalog');
    t.eq(w.window.NeonCatalog.price('core.t.tea'), 45, '物品價格');
    t.eq(W.txt('core.t.sign'), '歡迎光臨測試館。', 'W.txt');
    t.eq(W.txt('none'), '', 'W.txt 沒有的鍵是空字串');
    t.eq(typeof W.handler('CAN', 'core.t.can'), 'function', 'W.handler');
    t.eq(W.handler('CAN', 'nope'), null, 'W.handler 沒有的是 null');
    t.eq(W.handler('XXX', 'core.t.can'), null, 'W.handler 種類不對是 null');
    t.eq(W.venue('core.t.hall').name, '測試館', 'W.venue');
    t.eq(W.venue('core.t.hall').pack, 't-core', '場所記得是哪一包');
    t.eq(W.venue('nope'), null, 'W.venue 沒有的是 null');
    t.eq([W.obj('NC-TS-001').name, W.obj('NC-TS-001').v], ['測試檯燈', 'core.t.hall'], 'W.obj：照代號找物件，物件記得所屬場所');
    t.eq(W.obj('NC-XX-999'), null, 'W.obj 沒有的是 null');
    const ids = (f) => j(W.venues(f)).map((v) => v.id);
    t.eq(ids(), ['core.t.hall', 'core.t.cafe'], 'W.venues() 全部');
    t.eq(ids({ dist: 'core' }), ['core.t.hall', 'core.t.cafe'], 'W.venues({ dist })');
    t.eq(ids({ dist: 'alley' }), [], '別區沒有');
    t.eq(ids({ near: '空橋咖啡' }), ['core.t.cafe'], 'W.venues({ near })');
    t.eq(ids({ dist: 'core', near: '霓虹國際百貨', cat: '購物' }), ['core.t.hall'], 'W.venues({ dist, near, cat })');
    t.eq(ids({ cat: '住宿' }), [], '沒有的分類');
    t.eq(j(W.here()).map((v) => v.id), ['core.t.hall', 'core.t.cafe'], 'W.here()：玩家現在的地點看得到的場所');
    t.eq(j(W.census()), { packs: 1, venues: 2, objs: 3, acts: 5, variants: 2 }, 'W.census()');
    t.eq(w.acts()[0].sub, '開發中', '還沒有場所畫面（NeonVenue）時，行動的副標是「開發中」');
    w.window.NeonVenue = { area: function () { return 'area'; }, open: function (id, opt) { return ['open', id, opt]; } };
    t.eq(w.acts()[0].sub, '2 個地方', '有場所畫面時副標顯示這裡有幾個地方');
    w.travel('core', '空橋咖啡');
    t.eq(w.acts()[0].sub, '1 個地方', '換個地點數字跟著變');
    w.travel('core', '雲端餐廳');
    t.eq(w.acts()[0].sub, '附近還沒有場所', '這個地點沒有場所');

    // 到處都有的包
    W.pack('t-any', { venues: [
      { id: 'any.t.street', dist: '*', near: ['*'], name: '測試街道', cat: '街道', objs: [{ code: 'ST-TS-001', name: '路燈', sprite: 'streetlamp', type: 'env', actions: [{ id: 'look', label: '看看' }] }] },
      { id: 'any.t.home', dist: '*', near: ['我的家'], name: '測試住宅', cat: '住宅', objs: [{ code: 'HM-101', name: '床', sprite: 'bed', type: 'furn', actions: [{ id: 'sleep', label: '睡覺' }] }] },
      { id: 'any.t.sea', dist: '*', only: ['sea', 'port'], near: ['*'], name: '測試海風', cat: '街道', objs: [{ code: 'ST-TS-002', name: '長椅', sprite: 'bench', actions: [{ id: 'sit', label: '坐下' }] }] }
    ] });
    t.eq(w.warns, [], "dist '*'、near '*'、near 我的家、only 都合規則");
    t.eq(ids({ dist: 'alley', near: '舊巷夜市' }), ['any.t.street'], "dist '*' 的場所每一區都有；near '*' 每個地點都看得到");
    t.eq(ids({ dist: 'sea', near: '海月沙灘' }), ['any.t.street', 'any.t.sea'], 'only 限定的區才有');
    t.eq(ids({ dist: 'alley', near: '我的家' }), ['any.t.street', 'any.t.home'], '在家看得到 near 我的家 的場所');
    t.eq(ids({ near: '*' }), ['any.t.street', 'any.t.sea'], "near '*' 只找到寫 '*' 的");
  }
  {
    // 警告：寫錯的資料
    const w = mk(), W = w.W;
    W.pack('t-core', PACK());
    const n0 = W.problems.length;
    const has = (re) => W.problems.slice(n0).some((p) => re.test(p)) && w.warns.some((x) => re.test(x) && /\[新霓市世界\]/.test(x));
    t.eq(W.pack('t-core', PACK()), false, '同一個資料包名稱再登記：忽略');
    t.ok(has(/資料包重複登記/), '重複的資料包有警告');
    t.eq(W.pack('', {}), false, '沒有名稱：不登記');
    t.eq(W.pack('x', null), false, '沒有內容：不登記');
    W.pack('t-bad', {
      items: { 'core.t.tea': { n: '重複的茶', p: 1 }, 'badid': { n: '代號不對' }, 'core.t.noname': {} },
      txt: { 'core.t.sign': '重複的鍵' },
      handlers: { CAN: { 'core.t.can': function () {} }, NOPE: { x: function () {} } },
      venues: [
        { id: 'core.t.hall', dist: 'core', near: ['霓虹國際百貨'], name: '重複的場所', objs: [] },
        { id: 'core.t.b1', dist: 'mars', near: ['火星'], name: '區不對', objs: [] },
        { id: 'core.t.b2', dist: 'core', near: ['不存在的地點', '舊巷夜市'], name: '地點不對', hours: [10], rooms: [['1f', '一樓']], only: ['mars'],
          objs: [
            { code: 'NC-TS-001', name: '代號重複', actions: [{ id: 'a', label: 'A' }] },
            { code: 'NC-TB-001', name: '很多問題', type: 'robot', sprite: 'spaceship', room: '9f', actions: [{ id: 'a', label: 'A', ui: 'nope.hook' }, { id: 'a', label: '重複', mini: 'nope' }, { id: 'c', label: 'C', mini: 'cook', arg: { mode: 'pizza' } }, { label: '沒有 id' }, { id: 'e' }] },
            { code: 'XX-TB-001', name: '區碼不對', actions: [{ id: 'a', label: 'A' }] },
            { code: 'nc-1', name: '格式不對', actions: [{ id: 'a', label: 'A' }] },
            { code: 'NC-TB-002', name: '沒有動作' },
            { name: '沒有代號', actions: [] }
          ],
          jobs: [{ id: 'core.t.j', tasks: [['work', 'nope'], ['nope', 'x'], ['work', 'shelf']] }] },
        { id: 'core.t.b3', dist: 'core', name: '沒有 near', objs: 'x' },
        { name: '沒有 id' }
      ]
    });
    t.ok(has(/物品代號重複.*core\.t\.tea/), '物品代號重複有警告');
    t.eq(w.window.NeonCatalog.name('core.t.tea'), '測試紅茶', '重複的物品保留原本的');
    t.ok(has(/物品登記失敗.*badid/), '物品代號格式不對有警告');
    t.ok(has(/物品登記失敗.*core\.t\.noname/), '物品沒有名稱有警告');
    t.ok(has(/閱讀內容的鍵重複/), '閱讀內容的鍵重複有警告');
    t.eq(W.txt('core.t.sign'), '歡迎光臨測試館。', '重複的閱讀內容保留原本的');
    t.ok(has(/處理函式重複.*CAN\.core\.t\.can/), '處理函式重複有警告');
    t.ok(has(/不認得的處理函式種類：NOPE/), '處理函式種類不對有警告');
    t.ok(has(/core\.t\.hall 場所 id 重複/), '場所 id 重複有警告');
    t.eq(W.venue('core.t.hall').name, '測試館', '重複的場所保留原本的');
    t.ok(has(/不認得的 dist：mars/) && W.venue('core.t.b1') === null, '不認得的區有警告、不登記');
    t.ok(has(/near 不是本體地點：不存在的地點/), 'near 寫了不存在的地點有警告');
    t.ok(has(/near「舊巷夜市」不在 core 區/), 'near 寫了別區的地點有警告');
    t.ok(has(/hours 要寫成/), 'hours 格式不對有警告');
    t.ok(has(/only 不認得的區：mars/), 'only 寫錯有警告');
    t.ok(has(/NC-TS-001 代號重複/), '物件代號重複有警告');
    t.eq(W.obj('NC-TS-001').name, '測試檯燈', '重複代號的物件不登記（保留原本的）');
    t.ok(has(/不認得的 type：robot/), '不認得的 type 有警告');
    t.ok(has(/不認得的 sprite：spaceship/), '不認得的 sprite 有警告');
    t.ok(has(/room 不在場所的 rooms 裡：9f/), 'room 不在 rooms 裡有警告');
    t.ok(has(/表上沒有的 UI 掛點：nope\.hook/), '表上沒有的 UI 掛點有警告');
    t.ok(has(/表上沒有的小遊戲：nope/), '表上沒有的小遊戲有警告');
    t.ok(has(/小遊戲 cook 沒有這個模式：pizza/), '小遊戲沒有這個模式有警告');
    t.ok(has(/動作 id 重複：a/), '動作 id 重複有警告');
    t.ok(has(/有動作缺少 id/), '動作沒有 id 有警告');
    t.ok(has(/:e 缺少 label/), '動作沒有 label 有警告');
    t.ok(has(/XX-TB-001 用了不認得的區碼/), '不認得的區碼有警告');
    t.ok(has(/nc-1 代號格式不對/), '代號格式不對有警告');
    t.ok(has(/NC-TB-002 沒有任何動作/), '沒有動作的物件有警告');
    t.ok(has(/有物件缺少 code 或 name/), '沒有代號的物件有警告、不登記');
    t.ok(has(/工作 core\.t\.j 用了表上沒有的小遊戲／模式：work,nope/) && has(/模式：nope,x/), '工作的小遊戲／模式寫錯有警告');
    t.ok(has(/core\.t\.b3 缺少 near/) && has(/core\.t\.b3 沒有 objs/), '沒有 near、沒有 objs 有警告');
    t.ok(has(/有場所缺少 id 或 name/), '沒有 id 的場所有警告、不登記');
    t.eq(j(W.venue('core.t.b2').objs).map((o) => o.code), ['NC-TB-001', 'XX-TB-001', 'nc-1', 'NC-TB-002'], '有問題但還能用的物件照樣登記（只擋重複與缺代號的）');
    t.ok(W.venue('core.t.b3') && j(W.venue('core.t.b3').objs).length === 0, '沒有 objs 的場所補成空陣列');
    t.eq(j(W.TYPES).length, 12, 'W.TYPES 有 12 種');
    t.ok(W.SPRITES.indexOf('lamp') >= 0 && W.SPRITES.indexOf('misc') >= 0, 'W.SPRITES');
    t.ok(W.MINIS.cook.indexOf('bento') >= 0 && W.MINIS.work.indexOf('cashier') >= 0 && Array.isArray(j(W.MINIS.toast)), 'W.MINIS');
  }

  // ---------------------------------------------------------------- 載入器
  t.section('載入器：W.load、W.ready、boot 清單、缺檔、事件補送');
  {
    const w = mk(), W = w.W;
    let err = null;
    try { await W.load('../secret.js'); } catch (e) { err = e; }
    t.ok(err && /檔名不對/.test(err.message), '路徑裡有 .. ：拒絕');
    err = null; try { await W.load('http://x/y.js'); } catch (e) { err = e; }
    t.ok(err, '不是 os/neon/ 底下的相對路徑：拒絕');
    err = null; try { await W.load('sys/definitely-not-here.js'); } catch (e) { err = e; }
    t.ok(err && /載不到檔案/.test(err.message), '檔案不存在：Promise 被拒絕（不是全域錯誤）');
    t.ok(W.load('sys/definitely-not-here.js') === W.load('sys/definitely-not-here.js'), '同一個路徑拿到同一個 Promise（失敗也只試一次）');
    let calls = 0; const cfg = w.window.NeonWorldCfg, real = cfg.load;
    cfg.load = function (p) { calls++; return real(p); };
    t.eq(await W.load('lib.js'), true, '載到 lib.js');
    await W.load('lib.js'); await W.load('lib.js');
    t.eq(calls, 1, '同一個檔案只載一次');
    t.ok(w.L && w.L.v === 1, '載進來的檔案真的執行了（NeonLib 出現）');
    cfg.load = function () { throw new Error('讀檔爆炸'); };
    err = null; try { await W.load('w/boom.js'); } catch (e) { err = e; }
    t.ok(err && /讀檔爆炸/.test(err.message), '載入函式丟錯：Promise 被拒絕');
    cfg.load = function () { return Promise.resolve(false); };
    err = null; try { await W.load('w/async-missing.js'); } catch (e) { err = e; }
    t.ok(err, '載入函式回傳 Promise<false>：當成缺檔');
    await flush(w);
  }
  {
    // 預設（測試）沒有 boot 清單：立刻就緒
    const w = mk(), W = w.W; const order = [];
    const p = W.ready(function (W2) { order.push(W2 === W ? 'cb' : 'bad'); });
    t.eq(order, ['cb'], '已經就緒：ready(fn) 立刻呼叫');
    t.ok((await p) === W, 'ready() 也回傳 Promise<W>');
    W.ready(function () { throw new Error('ready 壞了'); });
    t.ok(w.warns.some((x) => /ready 的函式出錯/.test(x)), 'ready 的函式出錯只印警告');
  }
  {
    // 有 boot 清單、其中有缺檔：照樣就緒；載入期間收到的 life／load／day 會補送
    const w = fake.makeWorld({ coin: 700, boot: ['lib.js', 'sys/not-written-yet.js', 'mini/also-missing.js'] });
    w.load('os/neon/world.js');
    const W = w.W, log = [];
    t.eq(W.isReady(), false, '還在載：還沒就緒');
    W.sys({ id: 't.q', on: function (type) { log.push('sys:' + type); } });
    ['tick', 'arrive', 'act', 'day', 'life', 'load'].forEach((k) => W.on(k, function () { log.push('on:' + k); }));
    W.ready(function () { log.push('ready1'); }); W.ready(function () { log.push('ready2'); });
    t.eq(w.acts().slice(0, 2).map((a) => a.sub), ['準備中…', '準備中…'], '還沒就緒時行動的副標是「準備中…」');
    w.fire('tick'); w.fire('load'); w.fire('day'); w.fire('arrive');
    t.eq(log, [], '還沒就緒：事件先不轉送');
    await flush(w);
    t.eq(W.isReady(), true, '缺檔不影響就緒');
    t.eq(j(W.bootInfo), { ok: ['lib.js'], missing: ['sys/not-written-yet.js', 'mini/also-missing.js'] }, 'W.bootInfo 記下載到與缺少的檔案');
    t.eq(log, ['ready1', 'ready2', 'sys:load', 'on:load', 'sys:day', 'on:day'], 'ready 的函式先跑（照登記順序），再補送 load、day；tick／arrive 不補');
    t.ok(w.L, 'boot 清單裡的 lib.js 載好了');
    t.eq(w.errors, [], '缺檔沒有變成錯誤');
    log.length = 0; w.fire('tick');
    t.eq(log, ['sys:tick', 'on:tick'], '就緒之後事件照常轉送');
    t.ok(w.refreshed >= 1, '就緒後請本體重畫一次（行動列的副標才會更新）');

    const w2 = fake.makeWorld({ boot: ['sys/x-missing.js'] }); w2.load('os/neon/world.js');
    const log2 = []; ['day', 'life', 'load'].forEach((k) => w2.W.on(k, function () { log2.push(k); }));
    w2.fire('load'); w2.fire('day'); w2.fire('life'); w2.fire('day');
    await flush(w2);
    t.eq(log2, ['life', 'day'], '載入期間又開了新人生：之前排隊的 load／day 作廢，只補送新人生之後的');

    const w3 = fake.makeWorld({ scr: 'title', boot: ['lib.js'] }); w3.load('os/neon/world.js');
    t.eq(w3.W.isReady(), false, '標題畫面也會開始載（標題的「存檔與設定」要用到系統的掛點）');
    await flush(w3);
    t.eq(w3.W.isReady(), true, '標題畫面載完就緒');
    t.eq(w3.mods[0].acts(w3.H.snap()), [], '標題畫面沒有行動');
    t.eq(w3.menu(), [], '標題畫面沒有選單列');
    t.eq(j(w3.W.BOOT).slice(0, 3), ['lib.js', 'venue.js', 'mini/kit.js'], 'W.BOOT 前三個是 lib、venue、kit');
    t.eq(j(w3.W.BOOT).slice(3), j(w3.W.SYS), '後面接 W.SYS');
    t.ok(j(w3.W.SYS).length >= 6 && j(w3.W.SYS).every((f) => require('fs').existsSync(require('path').join(t.root, 'os/neon', f))), 'W.SYS 只列真的存在的系統檔（至少六個）');
    t.ok(j(w3.W.SYS).every((f) => /^sys\/[a-z]+\.js$/.test(f)), 'W.SYS 都在 sys/ 底下');
  }
  {
    // 各區資料包：進城／抵達時才載、只載一次、缺檔略過
    const w = fake.makeWorld({ dist: 'alley', loc: 0, coin: 100, inv: { 'sea.t.shell': 2, 'cvs.water': 1 } });
    const asked = [];
    w.window.NeonWorldCfg.load = function (p) {
      asked.push(p);
      if (p === 'w/core-a.js') { w.W.pack('core-a', { items: { 'core.t.x': { n: '甲', p: 1 } }, venues: [{ id: 'core.t.v', dist: 'core', near: ['雲端餐廳'], name: '測試餐廳', objs: [{ code: 'NC-TV-001', name: '桌子', sprite: 'table', actions: [{ id: 'sit', label: '坐下' }] }] }] }); return true; }
      if (p === 'w/street.js') { w.W.pack('street', { venues: [{ id: 'any.t.st', dist: '*', near: ['*'], name: '街道', objs: [{ code: 'ST-TT-001', name: '路燈', actions: [{ id: 'look', label: '看看' }] }] }] }); return true; }
      return false;
    };
    w.load('os/neon/world.js');
    const W = w.W, ev = []; W.on('packs', function (d) { ev.push(j(d)); });
    await flush(w);
    const P = j(W.PACKS);
    t.eq(asked.slice().sort(), P['*'].concat(P.alley, P.sea).sort(), "進城後載：到處都有的包（'*'）、這一區的包、背包裡東西所屬那一區的包");
    t.eq(ev.map((e) => [e.dist, e.files]).sort(), [['*', ['w/street.js']], ['alley', []], ['sea', []]], "每一區載完發一次 'packs'（缺的檔案略過）");
    t.eq(w.errors, [], '缺檔不算錯誤');
    t.eq(j(W.venues({ dist: 'alley', near: '舊巷夜市' })).map((v) => v.id), ['any.t.st'], '載到的包已經登記');
    if (W.PACKS.core.indexOf('w/core-a.js') < 0) W.PACKS.core.push('w/core-a.js');   // 測試用：假裝霓虹中心有一個資料包
    asked.length = 0;
    w.fire('tick'); w.travel('alley', 1); w.fire('load');
    await flush(w);
    t.eq(asked, [], '同一區不會再載第二次');
    w.travel('core', '雲端餐廳');
    await flush(w);
    t.eq(asked.slice().sort(), ['w/core-a.js'], '到了別區才載那一區的包');
    t.eq(j(W.here()).map((v) => v.id), ['any.t.st', 'core.t.v'], '到了就看得到那一區的場所（照登記的先後）');
    t.eq(await W.loadDist('core'), await W.loadDist('core'), 'loadDist 同一區回傳同一個結果');
    t.eq(j(await W.loadDist('core')), ['w/core-a.js'], 'loadDist 回傳實際載到的檔名');
    t.eq(j(await W.loadDist('mars')), [], '不認得的區：空陣列');
    asked.length = 0;
    const all = j(await W.loadAll());
    t.eq(all.slice().sort(), ['w/core-a.js', 'w/street.js'], 'loadAll 回傳全部載到的檔名');
    t.eq(asked.slice().sort(), P.port.concat(P.academy, P.green).sort(), 'loadAll 只補還沒載過的區');
    t.eq(Object.keys(P).sort(), ['*', 'academy', 'alley', 'core', 'green', 'port', 'sea'], 'W.PACKS 有六區加上到處都有的');
    t.ok(Object.keys(P).every((k) => P[k].every((f) => require('fs').existsSync(require('path').join(t.root, 'os/neon', f)))), 'W.PACKS 只列真的存在的資料包');
  }

  // ---------------------------------------------------------------- 物件狀態
  t.section('物件狀態：W.st／W.stSave／W.wst');
  {
    const w = mk({ dist: 'core', loc: 1, day: 2, min: 600 }), W = w.W;
    W.pack('t-core', PACK());
    t.eq(['core', 'alley', 'port', 'academy', 'green', 'sea', 'any', '*', ''].map((k) => W.wst(k).id), ['w.core', 'w.alley', 'w.port', 'w.academy', 'w.green', 'w.sea', 'w.any', 'w.any', 'w.any'], 'W.wst(區)');
    t.eq(['NC-TS-001', 'OL-CV-001', 'SP-TH-010', 'BC-LB-003', 'GL-ST-001', 'SS-BE-002', 'HM-101', 'ST-RD-001', 'TR-MT-001', 'PT-SH-001', 'FS-NY-001', 'MO-LB-001', 'CR-BG-001', 'ZZ-XX-001'].map((c) => W.wst(c).id),
      ['w.core', 'w.alley', 'w.port', 'w.academy', 'w.green', 'w.sea', 'w.any', 'w.any', 'w.any', 'w.any', 'w.any', 'w.any', 'w.any', 'w.any'], 'W.wst(物件代號)：照區碼分到各區的 store');
    t.eq([W.wst('core.t.hall').id, W.wst('sea.x.y').id, W.wst('home.room').id], ['w.core', 'w.sea', 'w.any'], 'W.wst(場所 id)');
    t.ok(W.wst('NC-TS-001') === W.wst('core'), '同一區是同一個 store');
    t.eq(j(W.wst('core').get()), { v: 1, st: {}, cd: {}, cap: {}, seen: {}, tk: {} }, '地區 store 的空白形狀');

    const s = W.st('NC-TS-001');
    t.eq(j(s), { on: false, n: 0, color: 'w' }, '第一次：物件的 st 初始值＋每個 vars 的第一個選項');
    t.ok(W.st('NC-TS-001') === s, 'W.st 回傳同一個物件');
    t.ok(W.wst('core').get().st['NC-TS-001'] === s, '就是地區 store 裡的那一個（W.wst(code).save() 也存得到）');
    t.eq(W.stSave('NC-TS-001'), true, '還是初始值時 stSave 成功');
    t.eq(j(w.H.ext('w.core')).st, {}, '跟初始值一樣的狀態不寫進存檔（省空間）');
    s.on = true; s.n = 3; s.color = 'b';
    t.eq(W.stSave('NC-TS-001'), true, 'stSave');
    t.eq(j(w.H.ext('w.core')).st, { 'NC-TS-001': { on: true, n: 3, color: 'b' } }, '改過的狀態寫進 w.core');
    t.eq(w.H.ext('w.any'), undefined, '別區的 store 沒有被動到');
    t.eq(j(W.st('NC-TS-002')), {}, '沒有 st／vars 的物件是空物件');
    t.eq(j(W.st('NC-ZZ-404')), {}, '沒登記的代號也給一個空物件（不丟錯）');

    // cd／cap／seen／tk 與修剪
    const x = W.wst('core').get(), T = W.T(w.H.snap());
    x.cd['NC-TS-001:toggle'] = T + 30; x.cd['NC-TS-001:old'] = T - 1; x.cd['NC-TS-001:now'] = T;
    x.cap['NC-TS-001:look'] = [2, 1]; x.cap['NC-TS-001:yesterday'] = [1, 5];
    x.seen['core.t.hall'] = 1; x.tk['core.t.hall'] = 2; x.extra = { keep: true };
    t.eq(W.wst('core').save(), true, '存地區 store');
    const saved = j(w.H.ext('w.core'));
    t.eq(saved.cd, { 'NC-TS-001:toggle': T + 30 }, '存檔時：已經過期（含剛好到期）的冷卻不存');
    t.eq(saved.cap, { 'NC-TS-001:look': [2, 1] }, '存檔時：不是今天的次數不存');
    t.eq([saved.seen, saved.tk, saved.extra, saved.v], [{ 'core.t.hall': 1 }, { 'core.t.hall': 2 }, { keep: true }, 1], 'seen／tk／其他鍵照存');
    t.eq(Object.keys(x.cd).length, 3, '記憶體裡的物件不會被修剪動到');
    t.ok(W.wst('core').size() < 400, 'size() 算的是修剪後的大小');

    const w2 = w.reload(); w2.W.pack('t-core', PACK());
    t.eq(j(w2.W.st('NC-TS-001')), { on: true, n: 3, color: 'b' }, '重新整理後物件狀態還在');
    t.eq(j(w2.W.wst('core').get().cd), { 'NC-TS-001:toggle': T + 30 }, '冷卻還在');
    w2.state.ext['w.core'].st['NC-TS-001'] = { on: true };
    w2.fire('load');
    t.eq(j(w2.W.st('NC-TS-001')), { on: true, n: 0, color: 'w' }, '舊存檔缺的鍵用初始值補上');
    w2.nextDay();
    w2.W.wst('core').save();
    t.eq([j(w2.H.ext('w.core')).cd, j(w2.H.ext('w.core')).cap], [{}, {}], '隔天存檔：昨天的冷卻與次數都清掉');
    w2.newLife();
    t.eq(j(w2.W.st('NC-TS-001')), { on: false, n: 0, color: 'w' }, '開新人生：物件狀態回到初始值');
  }

  // ---------------------------------------------------------------- 身分與門禁
  t.section('身分與門禁：W.roles／W.role／W.gates／W.gate');
  {
    const w = mk(), W = w.W;
    W.pack('t-core', PACK());
    t.eq(W.role('core.t.hall'), 'visitor', '沒有人登記：visitor');
    const seen = [];
    W.roles.push(function (id, snap) { seen.push([id, snap.scr]); return id === 'core.t.hall' ? 'staff' : null; });
    t.eq([W.role('core.t.hall'), W.role('core.t.cafe')], ['staff', 'visitor'], 'staff');
    t.eq(seen[0], ['core.t.hall', 'city'], '判斷函式收到 (venueId, snap)');
    W.roles.push(function () { throw new Error('壞掉的判斷'); });
    W.roles.push(function (id) { return id === 'core.t.hall' ? 'owner' : 'nonsense'; });
    t.eq([W.role('core.t.hall'), W.role('core.t.cafe')], ['owner', 'visitor'], '取最高的身分；出錯或亂回傳的不算');
    W.roles.push(function () { return 'staff'; });
    t.eq(W.role('core.t.hall'), 'owner', '後面的 staff 不會蓋掉 owner');
    t.eq(W.role('core.t.cafe', { scr: 'city' }), 'staff', '可以自己給快照');

    t.eq(W.gate('core.t.hall', '2f'), '', '沒有門禁：空字串');
    const got = [];
    W.gates.push(function () { throw new Error('壞掉的門禁'); });
    W.gates.push(function (v, room, snap) { got.push([v && v.id, room, !!snap]); return room === '2f' ? '二樓只開放給會員' : ''; });
    W.gates.push(function () { return '後面的理由'; });
    t.eq(W.gate('core.t.hall', '2f'), '二樓只開放給會員', '回傳第一個不能進的原因');
    t.eq(got[0], ['core.t.hall', '2f', true], '門禁函式收到 (場所物件, 房間, snap)');
    t.eq(W.gate(W.venue('core.t.hall'), '1f'), '後面的理由', '也可以直接給場所物件；前一個回傳空字串就問下一個');
    t.ok(w.warns.some((x) => /身分判斷出錯/.test(x)) && w.warns.some((x) => /門禁判斷出錯/.test(x)), '判斷函式出錯會印警告');
  }

  // ---------------------------------------------------------------- 行動列與城市選單
  t.section('本體模組：行動列、城市選單、開發中');
  {
    const w = mk({ coin: 900 }), W = w.W;
    const a = w.acts();
    t.eq(a.map((x) => x.n), ['探索這一帶', '手機', '城市選單'], '在城裡有兩個行動（加上本體的城市選單）');
    t.eq(a.slice(0, 2).map((x) => x.k), ['m:world:area', 'm:world:phone'], '行動的鍵');
    t.eq(a.slice(0, 2).map((x) => x.sub), ['開發中', '開發中'], '場所畫面與手機都還沒有：副標是「開發中」');
    const raw = w.mods[0].acts(w.H.snap());
    t.ok(raw.length === 2 && raw.every((x) => x.n.length <= 14 && String(x.sub).length <= 24 && typeof x.run === 'function'), '行動的名稱 ≤14 字、副標 ≤24 字');
    const before = JSON.stringify(w.saveData()), ap0 = w.applied.length, rf0 = w.refreshed;
    const t0 = Date.now(); for (let i = 0; i < 2000; i++) w.mods[0].acts(w.H.snap());
    t.ok(Date.now() - t0 < 1500, 'acts() 很便宜（2000 次 ' + (Date.now() - t0) + ' 毫秒）');
    t.eq([JSON.stringify(w.saveData()) === before, w.applied.length - ap0, w.refreshed - rf0, w.ui.count()], [true, 0, 0, 0], 'acts() 沒有副作用（不存檔、不結算、不重畫、不開畫面）');
    w.state.virt = 'plaza';
    t.eq(w.mods[0].acts(w.H.snap()), [], '在靈網裡沒有行動');
    w.state.virt = '';
    t.eq(w.mods[0].acts(null), [], '沒有快照：空陣列');
    t.eq(w.mods[0].acts({ scr: 'title' }), [], '不在城裡：空陣列');

    // 探索這一帶 → 開發中
    a[0].run(); await flush(w);
    t.eq([w.ui.count(), w.ui.title()], [1, '探索這一帶'], '還沒有場所畫面：開一張說明');
    t.ok(/開發中/.test(w.ui.text()), '說明寫明「開發中」');
    t.eq(w.ui.rows().length, 0, '說明裡沒有可以按的列（不是假按鈕）');
    t.eq(JSON.stringify(w.saveData()), before, '什麼都沒有改變');
    w.ui.closeAll();
    a[1].run(); await flush(w);
    t.eq([w.ui.count(), w.ui.title()], [1, '手機'], '還沒有手機：開一張「開發中」說明');
    t.ok(/開發中/.test(w.ui.text()), '手機說明寫明「開發中」');
    w.ui.closeAll();

    // 有了 NeonVenue／NeonPhone
    const calls = [];
    w.window.NeonVenue = { area: function () { calls.push('area'); return 'A'; }, open: function (id, opt) { calls.push(['open', id, j(opt)]); return 'V'; } };
    w.window.NeonPhone = { open: function () { calls.push('phone'); return 'P'; } };
    const a2 = w.acts();
    t.eq(a2.slice(0, 2).map((x) => x.sub), ['附近還沒有場所', '桌面、通知、設定'], '有場所畫面與手機之後的副標');
    a2[0].run(); a2[1].run(); await flush(w);
    t.eq(calls.slice().sort(), ['area', 'phone'], '行動交給 NeonVenue.area() 與 NeonPhone.open()');
    t.eq(w.ui.count(), 0, '不再開「開發中」');
    t.eq(await W.openArea(), 'A', 'W.openArea() 回傳 Promise（NeonVenue.area 的回傳值）');
    const p1 = W.openArea(), p2 = W.openArea();
    t.ok(p1 === p2, '連點兩下：同一個 Promise（不會開兩層）');
    await p1;
    t.eq(await W.open('core.t.hall', { room: '2f' }), 'V', 'W.open(venueId, opt) 交給 NeonVenue.open');
    t.eq(calls[calls.length - 1], ['open', 'core.t.hall', { room: '2f' }], 'NeonVenue.open 收到 id 與 opt');
    delete w.window.NeonVenue;
    await W.open('core.t.none');
    t.eq(w.ui.title(), '場所', '沒有場所畫面時 W.open 開「開發中」說明');
    w.ui.closeAll();
    delete w.window.NeonPhone;
    W.ui.reg('phone.open', function () { calls.push('phone.hook'); });
    t.eq(w.acts()[1].sub, '桌面、通知、設定', '手機也可以由 phone.open 掛點提供');
    w.acts()[1].run(); await flush(w);
    t.eq(calls[calls.length - 1], 'phone.hook', '沒有 NeonPhone 時用 phone.open 掛點');

    // 城市選單
    const m = w.menu();
    t.eq(m.map((r) => [r.mod, r.n, r.sub]), [['world', '城市百科', '開發中'], ['world', '存檔與世界設定', '開發中'], ['world', '收藏與紀錄', '開發中']], '選單列：百科、存檔與世界設定（還有收藏與紀錄），掛點不存在時副標是「開發中」');
    t.ok(m.every((r) => r.n.length <= 14 && r.sub.length <= 40 && r.icon.length <= 4), '選單列的長度在本體的上限內');
    m[0].run(); await flush(w);
    t.eq(w.ui.title(), '城市百科', '百科還沒有：開「開發中」說明');
    t.ok(/開發中/.test(w.ui.text()) && w.ui.rows().length === 0, '只告訴玩家還在開發中');
    w.ui.closeAll();
    m[1].run(); await flush(w);
    t.ok(/開發中/.test(w.ui.text()) && /自動存/.test(w.ui.text()), '存檔與世界設定還沒有：說明進度仍然會自動存');
    w.ui.closeAll();
    t.eq(JSON.stringify(w.saveData()), before, '開發中的列按了不會改任何東西');
    const opened = [];
    W.sys({ id: 't.guide', ui: { 'wiki.open': function (ctx) { opened.push(['wiki', !!ctx.snap]); }, 'start.saves': function () { opened.push(['saves']); } } });
    const m2 = w.menu();
    t.eq(m2.slice(0, 2).map((r) => r.sub), ['地區、場所和玩法說明', '存檔、匯出和世界模式'], '掛點登記之後副標換成說明');
    m2[0].run(); m2[1].run(); await flush(w);
    t.eq(opened, [['wiki', true], ['saves']], '選單列開的是系統登記的畫面');
    t.eq(w.ui.count(), 0, '不再開「開發中」');
    w.load('os/neon/lib.js');
    t.eq(w.menu()[2].sub, '圖鑑、作品、人生紀錄、相簿', 'lib.js 載入後「收藏與紀錄」可以開');
    w.menu()[2].run(); await flush(w);
    t.eq(w.ui.title(), '收藏與紀錄', '開的是 NeonLib 的入口');
    w.ui.closeAll();
    t.eq(w.mods[0].menu({ scr: 'title' }), [], '不在城裡沒有選單列');
    t.eq(w.errors, [], '整段沒有錯誤');
  }
};
