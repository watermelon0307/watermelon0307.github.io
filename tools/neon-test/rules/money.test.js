// 新霓市・金融系統（os/neon/sys/money.js）的規則測試：錢包彙總、銀行、貸款與信用、帳單中心、證券（公平性）、郵局、每天的處理
module.exports = async function (t) {
  const SRC = 'os/neon/sys/money.js';
  const HOOKS = ['wallet.open', 'bank.atm', 'bank.counter', 'bank.loan', 'bank.bill', 'bank.biz', 'stock.board', 'stock.trade', 'stock.report', 'post.send', 'post.stamp'];
  const cp = (v) => JSON.parse(JSON.stringify(v));
  // 做一個世界：world.js＋lib.js＋（先放好替身）＋money.js
  async function mk(o, stubs) {
    const w = t.fake.makeWorld(Object.assign({ coin: 50000, age: 24, dist: 'core' }, o || {}, { files: null }));
    w.load('os/neon/world.js'); w.load('os/neon/lib.js');
    if (stubs) stubs(w);
    w.load(SRC);
    await w.flush(); await w.flush();
    return w;
  }
  const M = (w) => w.window.NeonMoney;
  const st = (w, id) => w.W.store(id).get();
  function phoneStub(w) { const rec = { apps: [], notes: [] }; w.window.NeonPhone = { app: (o) => { rec.apps.push(o); }, notify: (o) => { rec.notes.push(cp(o)); }, open: () => {} }; return rec; }
  function npcStub(w, list) {
    const rec = { bump: [], remember: [] };
    w.window.NeonNPC = { get: (id) => list.find((p) => p.id === id) || null, known: () => list.filter((p) => p.known !== false).map((p) => p.id), bump: (id, fx, why) => { rec.bump.push({ id, fx: cp(fx), why }); return true; }, remember: (id, text) => { rec.remember.push({ id, text }); } };
    return rec;
  }
  const listen = (w, evt) => { const a = []; w.W.on(evt, (d) => a.push(cp(d))); return a; };
  const k = (w, key) => { const top = w.ui.top(); return top ? top.querySelector('[data-k="' + key + '"]') : null; };
  const type = (w, v) => { const inp = k(w, 'amt'); inp.value = String(v); inp.dispatchEvent({ type: 'input', target: inp }); };
  const foot = (w, text) => w.ui.buttons().find((b) => b.matches('.nui-b') && b.textContent.indexOf(text) >= 0);

  // ------------------------------------------------------------------
  t.section('原始碼');
  t.lint(SRC);
  const src = t.read(SRC);
  const code = src.split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join('\n');
  t.ok(!/=>/.test(code) && !/\b(let|const|class|async|await)\s/.test(code) && !/\?\./.test(code) && !/`/.test(code), 'ES5 寫法：沒有箭頭函式、let／const、class、async、?.、樣板字串');
  ['曖昧', '戀人', '約會', '告白', '親吻', '情侶', '心動', '牽手', '擁抱', '同床'].forEach((bad) => t.ok(src.indexOf(bad) < 0, '文字裡沒有「' + bad + '」'));
  t.ok(!/催收|討債|恐嚇|賭/.test(code.replace(/不會有人來催討/g, '')), '沒有催收恐嚇或賭博的內容');
  t.ok(/虛構市場/.test(src) && /不能兌現/.test(src) && /只用霓幣 NC/.test(src), '標示：虛構市場、只用 NC、不能兌現');

  // ------------------------------------------------------------------
  t.section('接口與掛點');
  const w0 = await mk();
  const R = M(w0).R;
  t.eq(Object.keys(M(w0)).sort(), ['R', 'acct', 'bank', 'bill', 'credit', 'day', 'loan', 'open', 'post', 'stock', 'v', 'wallet'], 'NeonMoney 對外的名字');
  HOOKS.forEach((h) => t.ok(w0.W.ui.has(h), '掛點 ' + h + ' 有登記'));
  t.eq(M(w0).bank(), { open: false, save: 0, cur: 0, td: 0, loan: 0, credit: 600, no: '' }, 'bank()：還沒開戶');
  t.eq([M(w0).bill.list(), M(w0).stock.holdings(), M(w0).post.queue()], [[], [], []], '一開始什麼都沒有');
  t.eq(w0.state.ext.money === undefined || true, true, '（讀取不會壞）');
  t.eq(w0.warns, [], '載入與讀取沒有警告');

  // ------------------------------------------------------------------
  t.section('錢包規則：分類');
  const cat = (amt, memo, s) => R.cat({ amt, memo, src: s || '' });
  t.eq([cat(-50, '珍珠奶茶', 'mall'), cat(-300, '地鐵車資', 'transit'), cat(-8000, '房租', 'housing'), cat(-120, '買了一本筆記', 'mall:x')], ['food', 'tran', 'rent', 'shop'], '支出：飲食、交通、房租、購物');
  t.eq([cat(-100, '其他收支'), cat(-100, '神秘小物'), cat(-900, '家具：木頭書桌', 'housing'), cat(-200, '電影票', '')], ['oout', 'shop', 'shop', 'fun'], '支出：其他、預設購物、家具不算房租、娛樂');
  t.eq([cat(500, '薪資', 'career:pay'), cat(500, '表演', 'idol'), cat(300, '賣出吐司', 'biz:shop1'), cat(-300, '進貨', 'biz:x'), cat(100, '撿到零錢')], ['sal', 'gig', 'biz', 'bizc', 'oin'], '收入：薪資、接案、營業；營業成本');
  t.eq([cat(-900, '繳 學費', 'bill:edu'), cat(-900, '繳 奇怪的東西', 'bill:x'), cat(-900, '註冊費', 'school')], ['edu', 'shop', 'edu'], 'bill: 開頭照帳單的分類（x 不算）；學校的支出是教育');
  t.eq(R.split({ amt: -1105, src: 'money:x.f5' }), [['fin', -5], ['x', -1100]], '買股票：手續費算支出，本金是搬動');
  t.eq(R.split({ amt: 1095, src: 'money:x.f5' }), [['fin', -5], ['x', 1100]], '賣股票：手續費算支出，本金是搬動');
  t.eq(R.split({ amt: -2034, src: 'money:x.i34' }), [['fin', -34], ['x', -2000]], '貸款還款：利息算支出，本金是搬動');
  t.eq([R.split({ amt: 12, src: 'money:div' }), R.split({ amt: -10, src: 'money:post' }), R.split({ amt: -12, src: 'money:stamp' }), R.split({ amt: -20000, src: 'money:x' }), R.split({ amt: 0, src: 'money:x' })], [[['inv', 12]], [['oout', -10]], [['fun', -12]], [['x', -20000]], []], '股利、郵資、郵票、存款');
  Object.keys(R.CATS).forEach((c) => t.ok(R.CAT_ORDER.indexOf(c) >= 0, '分類 ' + c + ' 有排序'));

  t.section('錢包規則：彙總');
  const led = [{ day: 3, hm: '10:00', amt: -5, bal: 95 }, { day: 3, hm: '09:00', amt: -10, bal: 100 }, { day: 2, hm: '09:00', amt: 110, bal: 110 }];
  t.eq([R.fresh(led, []), R.fresh(led, led.map(R.sig)), R.fresh(led, led.slice(1).map(R.sig)), R.fresh(led, ['9|x|1|1'])], [3, 0, 1, 3], 'fresh：全新、沒有新的、一筆新的、對不上就全部重算');
  t.eq([R.mi({ y: 1, m: 1 }), R.mi({ y: 2, m: 3 }), R.miText(1), R.miText(15)], [1, 15, '市民元年 1月', '市民2年 3月'], '月份序號');
  const agg = { d: {}, m: {} };
  R.aggAdd(agg, 5, 1, 'food', -50); R.aggAdd(agg, 5, 1, 'sal', 500); R.aggAdd(agg, 5, 1, 'x', -1000); R.aggAdd(agg, 6, 1, 'rent', -300); R.aggAdd(agg, 6, 1, 'nope', -300); R.aggAdd(agg, 6, 1, 'food', 0);
  t.eq(R.panel(agg.m['1']), { income: 500, rent: 300, food: 50, tran: 0, other: 0, out: 350, net: 150, move: -1000 }, '月度面板：收入、房租、飲食、交通、其他、總支出、結餘；搬動不算');
  t.eq(R.panel(agg.d['6']), { income: 0, rent: 300, food: 0, tran: 0, other: 0, out: 300, net: -300, move: 0 }, '每日面板');
  t.eq(R.panel(undefined).out, 0, '空的月份');
  R.aggAdd(agg, 5, 1, 'gig', 200); R.aggAdd(agg, 5, 1, 'biz', 900); R.aggAdd(agg, 5, 1, 'bizc', -1000);
  t.eq(R.income(agg, 30, 30), { work: 700, biz: 0, all: 700 }, '貸款看的入帳：薪資＋接案＋（營業收入−成本，不低於 0）');
  t.eq(R.income(agg, 40, 30).all, 0, '超過 30 天的不算');
  R.aggPrune(agg, 46, 16);
  t.eq([Object.keys(agg.d), Object.keys(agg.m)], [[], []], '修剪：太舊的天與月會丟掉');
  t.eq([R.budgetLevel(79, 100), R.budgetLevel(80, 100), R.budgetLevel(100, 100), R.budgetLevel(50, 0)], [0, 1, 2, 0], '預算提醒的級距');

  // ------------------------------------------------------------------
  t.section('錢包：帳本 → 收支');
  let ph;
  const wa = await mk({ coin: 10000 }, (w) => { ph = phoneStub(w); });
  t.eq(ph.apps.map((a) => a.id), ['wallet', 'bank', 'stock'], '登記三個手機 App');
  t.eq(ph.apps.map((a) => a.n), ['NEON WALLET', 'NEON BANK', 'NEON STOCK'], 'App 名稱');
  t.ok(ph.apps.every((a) => typeof a.open === 'function' && typeof a.badge === 'function' && a.icon && a.sub), 'App 有 open、badge、icon、sub');
  wa.W.pay(120, '珍珠奶茶', null, 'mall'); wa.W.pay(300, '地鐵月票', null, 'transit'); wa.W.earn(2000, '薪資', null, 'career:pay'); wa.W.pay(3000, '房租', null, 'housing');
  let mo = M(wa).wallet.month();
  t.eq(mo.panel, { income: 2000, rent: 3000, food: 120, tran: 300, other: 0, out: 3420, net: -1420, move: 0 }, '別的系統的結算會被分類');
  t.eq(M(wa).wallet.day().out, 3420, '今天的支出');
  const walBefore = JSON.stringify(st(wa, 'money.wal'));
  M(wa).wallet.sync(); M(wa).wallet.sync();
  t.eq(JSON.stringify(st(wa, 'money.wal')), walBefore, '重複整理不會重複計算');
  wa.H.apply({ coin: -77 }, '外面的系統');   // 不經過 NeonWorld 的變動：帳本會補一筆「其他收支」
  await wa.flush();
  mo = M(wa).wallet.month();
  t.eq(mo.panel.out, 3497, '本體直接扣的錢也算得到');
  t.eq(M(wa).wallet.budget(4000), 4000, '設定預算');
  t.eq(ph.notes.length, 1, '已經用了八成：提醒一次');
  t.ok(/八成/.test(ph.notes[0].text) && ph.notes[0].app === 'wallet', '提醒的內容與 App');
  wa.W.pay(100, '便當', null, 'mall'); wa.W.pay(100, '便當', null, 'mall');
  t.eq(ph.notes.length, 1, '同一級不會重複提醒');
  wa.W.pay(400, '晚餐', null, 'mall');
  t.eq([ph.notes.length, /超過/.test(ph.notes[1].text)], [2, true], '超過預算：再提醒一次');
  wa.W.pay(50, '飲料', null, 'mall');
  t.eq(ph.notes.length, 2, '超過之後不再一直提醒');
  // 重新載入之後數字還在，也不會重算
  const wa2 = wa.reload(); await wa2.flush();
  t.eq(M(wa2).wallet.month().panel, M(wa).wallet.month().panel, '重新載入：彙總一樣');
  t.eq(M(wa2).wallet.budget(), 4000, '重新載入：預算還在');
  // 一次很多筆（超過帳本長度）也不會壞
  for (let i = 0; i < 230; i++) wa2.W.pay(1, '零食', null, 'mall');
  t.eq(M(wa2).wallet.month().panel.food, 120 + 200 + 400 + 50 + 230, '很多筆小額支出都算得到');
  t.eq(M(wa2).wallet.worth(), wa2.state.coin, '淨資產（沒有帳戶時＝身上的霓幣）');
  t.eq(wa2.warns, [], '沒有警告');

  // ------------------------------------------------------------------
  t.section('銀行規則');
  t.eq([R.dayInt(100000, 0), R.dayInt(1000000, 0), R.dayInt(0, 999), R.dayInt(100000, 900), R.dayInt(-5, 0)], [{ pay: 3, acc: 287 }, { pay: 9, acc: 863 }, { pay: 0, acc: 999 }, { pay: 4, acc: 187 }, { pay: 0, acc: 0 }], '活期每天的利息（零頭累計、有上限）');
  t.eq([R.tdInt({ p: 10000, r: 240, n: 30 }), R.tdInt({ p: 10000, r: 360, n: 180 }), R.tdEarly({ p: 10000, d0: 1, n: 30 }, 16), R.tdEarly({ p: 10000, d0: 1, n: 30 }, 1)], [19, 177, 4, 0], '定存利息與提前解約');
  t.eq([R.tdRate(30), R.tdRate(90), R.tdRate(180), R.tdRate(45)], [240, 300, 360, 0], '定存利率（萬分之幾）');
  const tdRates = R.BANK.TD.map((x) => x[1]);
  t.ok(R.BANK.RATE < tdRates[0] && tdRates[0] < tdRates[1] && tdRates[1] < tdRates[2], '活期 < 定存 30 < 90 < 180');
  t.ok(R.LOAN_KINDS.every((kd) => (R.loanRate(kd, 850) / 10000) > tdRates[2] + 0.005), '最低的貸款利率也比最高的存款利率高（借錢來存一定虧）');
  t.ok(R.BANK.RATE <= 0.02 && R.BANK.CAP <= 300000, '活期利率低、有計息上限');
  // 一年的利息上限
  let accI = 0, tot = 0; for (let d = 0; d < 365; d++) { const r = R.dayInt(5000000, accI); accI = r.acc; tot += r.pay; }
  t.ok(tot <= 3600 && tot >= 3590, '存再多，一年的活期利息最多 3,600 左右（實際 ' + tot + '）');

  t.section('銀行：開戶、存提款');
  const wb = await mk({ coin: 50000 });
  const lg = { dep: listen(wb, 'money.deposit'), open: listen(wb, 'money.open') };
  t.eq(M(wb).acct.deposit(1000, 'counter'), { ok: false, err: '要先在中央銀行櫃台開戶' }, '沒開戶不能存');
  t.eq(M(wb).acct.open('atm').ok, false, '開戶只能在櫃台');
  t.eq(M(wb).acct.open('phone').ok, false, '手機不能開戶');
  let min0 = wb.state.min;
  t.eq(M(wb).acct.open('counter'), { ok: true, err: '' }, '櫃台開戶');
  t.eq([wb.state.min - min0, wb.state.coin, lg.open.length], [10, 50000, 1], '開戶花 10 分鐘、不用錢、送出 money.open');
  t.ok(/^NCB-\d{6}$/.test(M(wb).bank().no), '有帳號');
  t.eq(M(wb).acct.open('counter').ok, false, '不能開第二次');
  min0 = wb.state.min;
  t.eq(M(wb).acct.deposit(20000, 'counter').ok, true, '櫃台存款');
  t.eq([wb.state.coin, M(wb).bank().cur, wb.state.min - min0], [30000, 20000, 5], '錢從身上搬到帳戶、花 5 分鐘');
  t.eq(cp(wb.W.ledger()[0]).src, 'money:x', '帳本記成帳戶之間搬動');
  t.eq(M(wb).wallet.month().panel.out, 0, '存款不算支出');
  t.eq([M(wb).acct.deposit(0, 'counter').ok, M(wb).acct.deposit(1.5, 'counter').ok, M(wb).acct.deposit(-5, 'counter').ok, M(wb).acct.deposit(30001, 'counter').err, M(wb).acct.deposit(100, 'door').ok], [false, false, false, '身上的霓幣不夠', false], '金額與管道的檢查');
  t.eq(M(wb).acct.withdraw(20001, 'counter').err, '活期餘額不夠', '不能領超過餘額');
  min0 = wb.state.min;
  t.eq(M(wb).acct.withdraw(5000, 'atm').ok, true, 'ATM 提款');
  t.eq([wb.state.coin, M(wb).bank().cur, wb.state.min - min0], [35000, 15000, 2], 'ATM 花 2 分鐘');
  t.eq(M(wb).acct.deposit(R.BANK.ATM + 1, 'atm').ok, false, 'ATM 單筆上限');
  min0 = wb.state.min;
  t.eq(M(wb).acct.deposit(15000, 'phone').ok, true, '手機轉入');
  t.eq(wb.state.min - min0, 0, '手機不花時間');
  t.eq(M(wb).acct.withdraw(5001, 'phone').ok, false, '手機每天合計 20,000');
  t.eq(M(wb).acct.withdraw(5000, 'phone').ok, true, '剛好到上限可以');
  t.eq(M(wb).acct.deposit(1, 'phone').ok, false, '今天的額度用完了');
  t.eq(wb.state.coin + M(wb).bank().cur, 50000, '搬來搬去，總數不變');
  // 太晚了：本體拒絕（時間不能過午夜），帳戶不會變
  const wb2 = await mk({ coin: 5000, min: 1436 });
  t.eq(M(wb2).acct.open('counter').ok, false, '快午夜了：開戶失敗');
  t.eq(M(wb2).bank().open, false, '失敗就什麼都沒變');
  wb2.setMin(600); M(wb2).acct.open('counter'); wb2.setMin(1437);
  t.eq([M(wb2).acct.deposit(1000, 'counter').ok, wb2.state.coin, M(wb2).bank().cur], [false, 5000, 0], '快午夜了：存款失敗，錢沒有不見');
  t.eq([M(wb2).acct.deposit(1000, 'phone').ok, wb2.state.coin, M(wb2).bank().cur], [true, 4000, 1000], '手機不花時間所以可以');

  t.section('銀行：利息與定存');
  wb.nextDay();
  t.eq(M(wb).acct.deposit(1, 'phone').ok, true, '隔天手機額度恢復');
  M(wb).acct.withdraw(1, 'phone');
  const cur1 = M(wb).bank().cur;   // 25000
  t.eq(cur1, 25000, '餘額');
  for (let i = 0; i < 9; i++) wb.nextDay();
  // 每天 floor(25000×0.012×1000÷365)＝821 毫；10 天 8210 毫 → 8 NC
  t.eq(M(wb).bank().cur, 25008, '10 天的活期利息＝8');
  t.eq(M(wb).wallet.month().cats.inv, [8, 0], '利息記在「利息與股利」');
  const dayNow = wb.state.day;
  wb.fire('day'); wb.fire('day'); wb.fire('load');
  t.eq([M(wb).bank().cur, wb.state.day], [25008, dayNow], '同一天重複送 day／load 不會重複計息');
  t.eq(M(wb).day(), 0, 'NeonMoney.day() 再叫一次也是 0 天');
  t.eq(M(wb).acct.tdOpen(5000, 30, 'phone').ok, false, '定存只能在櫃台辦');
  t.eq(M(wb).acct.tdOpen(999, 30, 'counter').ok, false, '定存最少 1,000');
  t.eq(M(wb).acct.tdOpen(5000, 45, 'counter').ok, false, '沒有 45 天這種期別');
  t.eq(M(wb).acct.tdOpen(26000, 30, 'counter').ok, false, '活期不夠');
  t.eq(M(wb).acct.tdOpen(10000, 30, 'counter').ok, true, '辦一筆 30 天定存');
  t.eq(M(wb).acct.tdOpen(10000, 180, 'counter').ok, true, '再一筆 180 天');
  t.eq(M(wb).bank(), { open: true, save: 25008, cur: 5008, td: 20000, loan: 0, credit: 600, no: M(wb).bank().no }, '定存是從活期轉進去的，總存款不變');
  t.eq(M(wb).acct.tdBreak(0, 'phone').ok, false, '解約要到櫃台');
  for (let i = 0; i < 15; i++) wb.nextDay();
  const curB = M(wb).bank().cur;
  const br = M(wb).acct.tdBreak(1, 'counter');
  t.eq([br.ok, br.int, M(wb).bank().cur - curB], [true, 4, 10004], '提前解約：只有活期利息（10000×1.2%×15÷365＝4）');
  for (let i = 0; i < 15; i++) wb.nextDay();
  t.eq([M(wb).bank().td, st(wb, 'money').td.length], [0, 0], '30 天到期自動回到活期');
  t.ok(st(wb, 'money').log.some((e) => /定存到期（利息 19）/.test(e[2])), '到期利息 19（10000×2.4%×30÷365）');
  for (let i = 0; i < 5; i++) t.eq(M(wb).acct.tdOpen(1000, 30, 'counter').ok, true, '第 ' + (i + 1) + ' 筆定存');
  t.eq(M(wb).acct.tdOpen(1000, 30, 'counter').ok, false, '最多同時 5 筆');

  // ------------------------------------------------------------------
  t.section('信用與貸款規則');
  t.eq([R.cf(300), R.cf(399), R.cf(600), R.cf(850)], [0, 0, 1, 1.8], '額度係數');
  t.ok(Math.abs(R.cf(400) - 1 / 3) < 1e-9, '400 分的係數');
  t.eq([0, 1, 7, 8, 15, 22, 29, 60].map(R.lateSteps), [0, 1, 1, 2, 3, 4, 5, 5], '逾期第 1、8、15、22、29 天各扣一次');
  t.eq([R.lateDelta(0, 1), R.lateDelta(1, 2), R.lateDelta(0, 5), R.lateDelta(3, 3)], [-12, -6, -36, 0], '逾期扣分');
  t.eq([R.loanRate('life', 600), R.loanRate('life', 750), R.loanRate('life', 499), R.loanRate('home', 600), R.loanRate('biz', 600), R.loanRate('nope', 600)], [900, 800, 1100, 550, 700, 0], '貸款年利率');
  const LC = { open: true, adult: true, late: false, credit: 600, income: 0, job: false, rent: 0, biz: false, bizInc: 0 };
  const lim = (kd, o) => R.loanLimit(kd, Object.assign({}, LC, o));
  t.eq([lim('life', {}).max, lim('life', { income: 10000, job: true }).max, lim('life', { income: 10000, job: true, credit: 750 }).max, lim('life', { income: 30000 }).max], [3000, 36000, 54000, 60000], '生活貸款額度：看入帳、工作、信用，有上限');
  t.eq([lim('life', { open: false }).max, lim('life', { adult: false }).max, lim('life', { late: true }).max, lim('life', { credit: 399 }).max], [0, 0, 0, 0], '沒開戶、未成年、有逾期、信用太低都不核貸');
  t.ok(/成年/.test(lim('life', { adult: false }).why) && /逾期/.test(lim('life', { late: true }).why), '有說明原因');
  t.eq([lim('home', {}).max, lim('home', { rent: 6000 }).max, lim('biz', {}).max, lim('biz', { biz: true }).max], [0, 36000, 0, 20000], '安家貸款要有租約、創業貸款要有登記的店');
  t.eq(R.loanPlan(6000, 3, 900), { per: 2000, firstInt: 44, totalInt: 87, first: 2044 }, '試算');
  const ln0 = R.loanNew('life', 6000, 3, 900, 1, 1);
  R.loanAccrue(ln0);
  t.eq([ln0.acc, ln0.nx, ln0.per], [1479, 31, 2000], '每天的利息（毫）＝本金×年利率÷365');
  ln0.acc = 34017;
  t.eq(R.loanBill(ln0), { prin: 2000, int: 34, amt: 2034 }, '一期的帳單＝每期本金＋累計利息');
  ln0.paid = 2; ln0.p = 1999;
  t.eq(R.loanBill(ln0).prin, 1999, '最後一期把剩下的本金收完');

  t.section('貸款：申請、分期、還清');
  let hPh;
  const wl = await mk({ coin: 20000, job: 0 }, (w) => { hPh = phoneStub(w); });
  const lev = { paid: listen(wl, 'bill.paid'), late: listen(wl, 'bill.late'), loan: listen(wl, 'money.loan'), done: listen(wl, 'money.loan.done') };
  t.eq(M(wl).loan.apply('life', 3000, 3, 'desk').ok, false, '沒開戶不能借');
  M(wl).acct.open('counter');
  t.eq(M(wl).loan.offers().map((o) => [o.kind, o.max]), [['life', 3000], ['home', 0], ['biz', 0]], '沒有收入時只有最低額度');
  wl.W.earn(2000, '薪資', null, 'career:pay');
  t.eq(M(wl).loan.offers()[0].max, 6000, '有工作入帳之後額度變高（2000×3）');
  t.eq([M(wl).loan.apply('life', 6000, 3, 'phone').ok, M(wl).loan.apply('life', 6100, 3, 'desk').ok, M(wl).loan.apply('life', 1050, 3, 'desk').ok, M(wl).loan.apply('life', 900, 3, 'desk').ok, M(wl).loan.apply('life', 3000, 5, 'desk').ok, M(wl).loan.apply('home', 10000, 12, 'desk').ok], [false, false, false, false, false, false], '管道、額度、金額、期數、資格的檢查');
  const coinL = wl.state.coin; min0 = wl.state.min;
  t.eq(M(wl).loan.apply('life', 6000, 3, 'desk').ok, true, '申請 6,000／3 期');
  t.eq([wl.state.coin - coinL, wl.state.min - min0, M(wl).bank().loan, lev.loan.length], [6000, 20, 6000, 1], '撥款到身上、花 20 分鐘');
  t.eq(M(wl).wallet.month().panel.income, 2000, '借來的錢不算收入');
  t.eq(M(wl).loan.apply('life', 3000, 3, 'desk').ok, false, '同一種貸款一次一筆');
  for (let i = 0; i < 22; i++) wl.nextDay();   // 第 23 天
  t.eq(M(wl).bill.list().length, 0, '到期前 8 天還沒出帳');
  wl.nextDay();                                 // 第 24 天
  let lb = M(wl).bill.list();
  t.eq([lb.length, lb[0].key, lb[0].amt, lb[0].due, lb[0].auto, lb[0].loan], [1, 'loan.life.1.1', 2034, 31, true, true], '到期前 7 天出帳：本金 2000＋23 天的利息 34');
  t.eq(M(wl).bill.add({ key: 'loan.life.1.1', n: '假的', amt: 1 }), false, '別的系統不能登記 loan. 開頭的帳單');
  for (let i = 0; i < 7; i++) wl.nextDay();     // 第 31 天：自動扣款（帳戶沒錢 → 扣身上的）
  t.eq([M(wl).bill.list().length, M(wl).bank().loan, M(wl).credit()], [0, 4000, 604], '第一期自動扣款：本金剩 4000、信用 +4');
  t.eq(cp(wl.W.ledger()[0]), { day: 31, hm: cp(wl.W.ledger()[0]).hm, amt: -2034, memo: '繳 生活小額貸款 1/3 期', src: 'money:x.i34', bal: wl.state.coin }, '帳本：利息的部分記在 src 裡');
  t.eq(lev.paid.map((p) => [p.key, p.late, p.from]), [['loan.life.1.1', 0, 'wallet']], 'bill.paid');
  // 提前多還一部分
  t.eq(M(wl).loan.repay('life', 50, 'phone').ok, false, '一次至少多還 100');
  const iw = Math.floor(st(wl, 'money').loans[0].acc / 1000), coinR = wl.state.coin;
  const rp = M(wl).loan.repay('life', 1000, 'phone');
  t.eq([rp.ok, rp.paid, coinR - wl.state.coin, M(wl).bank().loan], [true, 1000 + iw, 1000 + iw, 3000], '提前還 1,000 本金（另外收已經累計的利息 ' + iw + '）');
  t.eq(st(wl, 'money').loans[0].per, 1500, '之後每期本金重新平均');
  const accBefore = st(wl, 'money').loans[0].acc;
  wl.nextDay();
  t.eq(st(wl, 'money').loans[0].acc - accBefore, Math.floor(3000 * 900 / 10000 * 1000 / 365), '本金變少，每天的利息跟著變少');
  for (let i = 0; i < 29; i++) wl.nextDay();    // 第 61 天：第二期
  t.eq([M(wl).bank().loan, M(wl).credit()], [1500, 608], '第二期扣款');
  const payoff = M(wl).loan.payoff('life'), coinP = wl.state.coin;
  const ra = M(wl).loan.repay('life', 'all', 'desk');
  t.eq([ra.ok, ra.done, coinP - wl.state.coin, M(wl).bank().loan, M(wl).loan.list().length, lev.done.length], [true, true, payoff, 0, 0, 1], '全部還清：付本金＋累計利息');
  t.eq(M(wl).credit(), 618, '還清（借滿 30 天、沒有逾期）信用 +10');
  t.ok(payoff >= 1500 && payoff <= 1500 + 6, '還清金額合理（' + payoff + '）');
  // 借了馬上還：沒有信用獎勵（不能靠反覆借還刷分數）
  const crA = M(wl).credit();
  wl.W.earn(3000, '薪資', null, 'career:pay');
  for (let i = 0; i < 6; i++) { t.eq(M(wl).loan.apply('life', 3000, 3, 'desk').ok, true, '再借一次'); t.eq(M(wl).loan.repay('life', 'all', 'phone').ok, true, '馬上還清'); }
  t.eq(M(wl).credit(), crA, '借了馬上還不會加信用分數');

  t.section('貸款：三期走完、利息總額');
  const wl2 = await mk({ coin: 20000 });
  M(wl2).acct.open('counter'); wl2.W.earn(2000, '薪資', null, 'career:pay'); M(wl2).acct.deposit(15000, 'counter');
  M(wl2).loan.apply('life', 6000, 3, 'desk');
  const paid2 = listen(wl2, 'bill.paid');
  for (let i = 0; i < 95; i++) wl2.nextDay();
  t.eq([paid2.length, M(wl2).bank().loan, M(wl2).loan.list().length], [3, 0, 0], '三期都從活期帳戶自動扣繳，貸款結束');
  t.ok(paid2.every((p) => p.from === 'acct' && p.late === 0), '都是準時、從帳戶扣');
  const intPaid = paid2.reduce((a, p) => a + p.amt, 0) - 6000;
  t.ok(intPaid >= 70 && intPaid <= 100, '利息總額接近試算的 87（實際 ' + intPaid + '）');
  t.eq(M(wl2).credit(), 600 + 4 * 3 + 10, '三期準時＋還清的信用分數');
  t.eq(M(wl2).wallet.month(R.mi(wl2.W.cal(31))).cats.fin[1] > 0, true, '利息記在「利息與手續費」');

  t.section('貸款：不還會怎樣（只影響信用與額度）');
  const wd = await mk({ coin: 500 });
  M(wd).acct.open('counter');
  t.eq(M(wd).loan.apply('life', 3000, 3, 'desk').ok, true, '借 3,000');
  wd.W.pay(3400, '花掉', null, 'mall');
  t.eq(wd.state.coin, 100, '把錢花到付不出來');
  const dLate = listen(wd, 'bill.late');
  for (let i = 0; i < 30; i++) wd.nextDay();   // 第 31 天到期，付不出來
  t.eq([M(wd).bill.list()[0].late, M(wd).credit(), dLate.length], [0, 600, 0], '到期當天還不算逾期');
  wd.nextDay();
  t.eq([M(wd).bill.list()[0].late, M(wd).credit()], [1, 588], '逾期第 1 天：信用 −12');
  t.eq(dLate.map((d) => [d.key, d.days]), [['loan.life.1.1', 1]], '送出 bill.late { key, days }');
  wd.fire('day');
  t.eq([dLate.length, M(wd).credit()], [1, 588], '同一天不會重複扣分、重複送');
  t.eq(M(wd).loan.offers()[0].max, 0, '有逾期時不能再借');
  t.ok(/還有一筆沒還完/.test(M(wd).loan.offers()[0].why) && /逾期/.test(M(wd).loan.offers()[1].why), '原因寫清楚');
  t.eq(M(wd).acct.tdOpen(1000, 30, 'counter').ok, false, '有逾期時不能辦定存');
  for (let i = 0; i < 28; i++) wd.nextDay();   // 逾期第 29 天
  t.eq(M(wd).credit(), 600 - 12 - 6 * 4, '第 8、15、22、29 天各 −6');
  wd.nextDay();                                 // 逾期第 30 天
  t.eq(M(wd).credit(), 600 - 36 - 60, '逾期 30 天：再 −60');
  for (let i = 0; i < 60; i++) wd.nextDay();
  t.eq([M(wd).credit(), wd.state.coin, M(wd).bill.list().length], [504, 100, 1], '之後不會再扣分，也不會有人把錢拿走');
  t.eq(dLate.length, 90, '每一天都有 bill.late');
  t.ok(M(wd).credit() >= R.CR.MIN, '信用分數不會低於下限');
  t.eq(M(wd).bank().loan, 3000, '本金還在（不會越滾越大到失控：只累計利息、不另外出新帳單）');
  // 有錢之後自動扣款會把這一期扣掉
  wd.W.earn(5000, '薪資', null, 'career:pay');
  wd.nextDay();
  t.eq([M(wd).bill.list().length, M(wd).bank().loan], [0, 2000], '有錢之後，開著自動扣款的那一期會被扣掉');
  t.eq(M(wd).credit(), 504, '晚繳沒有加分');
  t.ok(!/逾期/.test(M(wd).loan.offers()[1].why), '繳清逾期的那一期之後，「有逾期」的限制就解除');

  // ------------------------------------------------------------------
  t.section('帳單規則');
  t.eq(R.billNorm({ key: 'rent.1', n: '房租', amt: 3000, due: 5, src: 'housing', auto: true }, 1), { key: 'rent.1', n: '房租', amt: 3000, due: 5, src: 'housing', auto: true, cat: 'rent', lc: 0, rm: 0 }, '整理帳單資料');
  t.eq(R.billNorm({ key: 'a', n: 'x', amt: 10 }, 4).due, 11, '沒給到期日＝7 天後');
  [{ key: '', n: 'x', amt: 1 }, { key: 'a b', n: 'x', amt: 1 }, { key: 'a', n: '', amt: 1 }, { key: 'a', n: 'x', amt: 0 }, { key: 'a', n: 'x', amt: 1.5 }, { key: 'a', n: 'x', amt: 5000001 }, { key: 'a', n: 'x', amt: 5, due: 0 }, null, 'x'].forEach((bad, i) => t.eq(R.billNorm(bad, 1), null, '不合格的帳單 ' + i));
  t.eq([R.billNorm({ key: 'a', n: '水電費', amt: 5 }, 1).cat, R.billNorm({ key: 'a', n: '學費（上學期）', amt: 5 }, 1).cat, R.billNorm({ key: 'a', n: '雜項', amt: 5, src: 'school' }, 1).cat, R.billNorm({ key: 'a', n: '雜項', amt: 5, src: 'zzz' }, 1).cat, R.billNorm({ key: 'a', n: '雜項', amt: 5, cat: 'food' }, 1).cat, R.billNorm({ key: 'a', n: '雜項', amt: 5, cat: 'sal' }, 1).cat, R.billNorm({ key: 'a', n: '雜項', amt: 5, cat: 'x' }, 1).cat], ['util', 'edu', 'edu', 'oout', 'food', 'oout', 'oout'], '帳單分類');
  t.eq([R.billLate({ due: 5 }, 5), R.billLate({ due: 5 }, 8), R.dueText({ due: 5 }, 2), R.dueText({ due: 5 }, 4), R.dueText({ due: 5 }, 5), R.dueText({ due: 5 }, 7)], [0, 3, '3 天後到期', '明天到期', '今天到期', '逾期 2 天'], '逾期天數與說明');

  t.section('帳單中心');
  let bPh;
  const wbl = await mk({ coin: 20000 }, (w) => { bPh = phoneStub(w); });
  const bev = { neu: listen(wbl, 'bill.new'), paid: listen(wbl, 'bill.paid'), late: listen(wbl, 'bill.late') };
  t.eq(M(wbl).bill.add({ key: 'rent.m1', n: '房租', amt: 3000, due: 5, src: 'housing' }), true, '登記房租');
  t.eq(M(wbl).bill.add({ key: 'rent.m1', n: '房租（調整）', amt: 3200, due: 5, src: 'housing' }), true, '同一個 key 再登記＝更新');
  t.eq([M(wbl).bill.list().length, M(wbl).bill.get('rent.m1').amt, M(wbl).bill.get('rent.m1').n, bev.neu.length], [1, 3200, '房租（調整）', 1], '不會變成兩筆');
  t.eq(M(wbl).bill.add({ key: 'bad key', n: 'x', amt: 1 }), false, '不合格的不登記');
  t.eq(M(wbl).bill.get('nope'), null, '沒有的帳單');
  t.eq(M(wbl).bill.pay('nope').ok, false, '繳不存在的帳單');
  t.eq(M(wbl).bill.pay('rent.m1', { from: 'acct' }).err, '還沒有銀行帳戶', '沒帳戶不能用帳戶繳');
  min0 = wbl.state.min;
  t.eq(M(wbl).bill.pay('rent.m1', { from: 'wallet', via: 'machine' }).ok, true, '在帳單機用身上的霓幣繳');
  t.eq([wbl.state.coin, wbl.state.min - min0, cp(wbl.W.ledger()[0]).src, M(wbl).wallet.month().panel.rent], [16800, 2, 'bill:rent', 3200], '扣款、花 2 分鐘、記成房租');
  t.eq(bev.paid, [{ key: 'rent.m1', amt: 3200, src: 'housing', late: 0, from: 'wallet' }], 'bill.paid');
  t.eq([M(wbl).bill.paid('rent.m1'), M(wbl).bill.list().length, M(wbl).bill.list('paid')[0].key], [true, 0, 'rent.m1'], '繳過的紀錄');
  t.eq(M(wbl).bill.add({ key: 'rent.m1', n: '房租', amt: 3000, due: 9, src: 'housing' }), false, '繳過的 key 不會再被登記（不會重複收費）');
  t.eq(M(wbl).bill.pay('rent.m1').ok, false, '不能繳第二次');
  t.eq(M(wbl).credit(), 602, '準時繳款信用 +2（還沒開戶也會累積紀錄）');
  // 開戶之後：自動扣款、提醒、逾期
  M(wbl).acct.open('counter'); M(wbl).acct.deposit(5000, 'counter');
  M(wbl).bill.add({ key: 'util.m1', n: '水電費', amt: 800, due: 4, src: 'housing', auto: true });
  M(wbl).bill.add({ key: 'edu.m1', n: '學費', amt: 6000, due: 4, src: 'school', auto: true });
  M(wbl).bill.add({ key: 'net.m1', n: '網路費', amt: 300, due: 6, src: 'housing' });
  bPh.notes.length = 0;
  wbl.nextDay(); wbl.nextDay();                 // 第 3 天
  t.ok(bPh.notes.some((n) => n.app === 'bank' && /網路費 還有 3 天到期/.test(n.text)), '到期前 3 天提醒');
  wbl.nextDay();                                // 第 4 天：水電從帳戶扣（夠）、學費帳戶不夠 → 扣身上的
  t.eq(bev.paid.slice(1).map((p) => [p.key, p.from]), [['util.m1', 'acct'], ['edu.m1', 'wallet']], '到期當天自動扣款：先扣帳戶，不夠扣身上的');
  t.eq([M(wbl).bank().cur, wbl.state.coin], [4200, 16800 - 5000 - 6000], '金額對');
  t.eq([M(wbl).wallet.month().panel.out, M(wbl).wallet.month().cats.util, M(wbl).wallet.month().cats.edu], [3200 + 800 + 6000, [0, 800], [0, 6000]], '從帳戶扣的也算進收支');
  wbl.nextDay(); wbl.nextDay();                 // 第 6 天：網路費今天到期（沒開自動）
  t.ok(bPh.notes.some((n) => /網路費 今天到期/.test(n.text)), '到期當天提醒');
  t.eq(bev.late.length, 0, '到期當天不算逾期');
  wbl.nextDay();                                // 第 7 天：逾期 1 天
  t.eq(bev.late, [{ key: 'net.m1', days: 1, src: 'housing', amt: 300 }], 'bill.late { key, days }');
  const crLate = M(wbl).credit();
  t.eq(M(wbl).bill.pay('net.m1', { from: 'acct', via: 'phone' }).ok, true, '晚了一天才繳（用帳戶）');
  t.eq([bev.paid[bev.paid.length - 1].late, M(wbl).credit()], [1, crLate], '晚繳沒有「準時」的加分');
  wbl.nextDay();
  t.eq(bev.late.length, 1, '繳清之後不再送 bill.late');
  // 準時繳款的加分每個月有上限
  const wc = await mk({ coin: 90000 });
  M(wc).acct.open('counter');
  for (let i = 0; i < 8; i++) { M(wc).bill.add({ key: 'b' + i, n: '帳單 ' + i, amt: 10, due: 3 }); M(wc).bill.pay('b' + i); }
  t.eq(M(wc).credit(), 600 + R.CR.MONTHCAP, '準時繳款每筆 +2，一個月最多 +8（不能靠一堆小帳單刷分數）');
  // 上限、刪除、自動扣款開關
  for (let i = 0; i < 40; i++) M(wc).bill.add({ key: 'm' + i, n: '帳單', amt: 10, due: 30 });
  t.eq(M(wc).bill.list().length, R.BILL_MAX, '待繳最多 30 筆');
  t.eq([M(wc).bill.del('m0'), M(wc).bill.del('m0'), M(wc).bill.list().length], [true, false, 29], '登記的系統可以取消還沒繳的帳單');
  t.eq([M(wc).bill.get('m1').auto, M(wc).bill.auto('m1', true), M(wc).bill.get('m1').auto, M(wc).bill.auto('zz', true)], [false, true, true, false], '單筆自動扣款開關');
  M(wc).acct.setAutoAll(true);
  M(wc).bill.del('m2'); M(wc).bill.add({ key: 'n1', n: '新帳單', amt: 10, due: 30 });
  t.eq(M(wc).bill.get('n1').auto, true, '開了「新帳單預設自動扣款」之後，新帳單預設會自動扣');
  M(wc).bill.del('m3'); M(wc).bill.add({ key: 'n2', n: '新帳單', amt: 10, due: 30, auto: false });
  t.eq(M(wc).bill.get('n2').auto, false, '登記時明講 auto:false 就照它的');
  t.ok(wc.W.store('money').size() < 6000, '30 筆帳單的存檔大小（' + wc.W.store('money').size() + '）');

  // ------------------------------------------------------------------
  t.section('證券規則');
  t.eq([R.STOCKS.length, new Set(R.STOCKS.map((s) => s.id)).size, R.SECTORS.length], [14, 14, 8], '14 檔、8 個類股');
  t.ok(R.STOCKS.every((s) => R.SECTORS.some((sc) => sc[0] === s.sec) && s.base >= 20 && s.vol >= 0.005 && s.vol <= 0.02 && s.y >= 0 && s.y <= 0.015 && s.blurb && s.n), '每一檔的資料都在合理範圍');
  t.ok(R.SECTORS.every((sc) => R.STOCKS.some((s) => s.sec === sc[0])), '每個類股至少一檔');
  t.eq([R.fee(100), R.fee(1000), R.fee(1105), R.fee(250000), R.fee(1)], [2, 4, 5, 1000, 2], '手續費 0.4%、最少 2');
  t.eq(R.buy(null, 10, 110), { gross: 1100, fee: 5, cost: 1105, hold: [10, 1105] }, '買進');
  t.eq(R.buy([10, 1105], 10, 130), { gross: 1300, fee: 6, cost: 1306, hold: [20, 2411] }, '加碼：總成本累加（均價 120.55）');
  t.eq(R.sell([10, 1105], 4, 120), { gross: 480, fee: 2, net: 478, real: 36, hold: [6, 663] }, '賣一部分：成本照比例');
  t.eq(R.sell([10, 1105], 10, 110), { gross: 1100, fee: 5, net: 1095, real: -10, hold: [0, 0] }, '同價全部賣掉：虧兩次手續費');
  t.eq([R.px(0.2), R.px(1.49), R.px(109.5), R.px(110.49)], [1, 1, 110, 110], '價格是整數、最低 1');
  // 種子：同一天同一檔永遠一樣
  const w1 = await mk(), w2 = await mk({ coin: 1, age: 70, dist: 'sea' });
  t.eq(R.STOCKS.map((s) => M(w1).R.walk(s.id, 200)), R.STOCKS.map((s) => M(w2).R.walk(s.id, 200)), '不同存檔、不同的人，同一天的價格一樣（只看代號與天數）');
  t.eq(R.STOCKS.map((s) => R.walk(s.id, 1)), R.STOCKS.map((s) => s.base), '第 1 天是基準價');
  t.eq(R.walk('NOPE', 5), 0, '沒有這檔');
  // 每天的漲跌：平均 0、標準差 1、前後兩天沒有關聯
  const N = 6000;
  let worst = 0, worstAc = 0, pooled = 0, minF = 9, maxF = 0;
  R.STOCKS.forEach((s) => {
    let sum = 0, sq = 0, ac = 0, prev = 0;
    for (let d = 2; d <= N + 1; d++) { const z = R.z(s.id, d); sum += z; sq += z * z; ac += z * prev; prev = z; minF = Math.min(minF, 1 + s.vol * z); maxF = Math.max(maxF, 1 + s.vol * z); }
    const mean = sum / N, sd = Math.sqrt(sq / N - mean * mean);
    worst = Math.max(worst, Math.abs(mean)); worstAc = Math.max(worstAc, Math.abs(ac / N)); pooled += sum;
    t.ok(Math.abs(sd - 1) < 0.05, s.id + ' 每日漲跌的標準差約 1（' + sd.toFixed(3) + '）');
  });
  t.ok(worst < 4 / Math.sqrt(N), '每一檔每日漲跌的平均都接近 0（最大 ' + worst.toFixed(4) + '）');
  t.ok(Math.abs(pooled / (N * 14)) < 3.5 / Math.sqrt(N * 14), '14 檔合起來的平均接近 0（' + (pooled / (N * 14)).toFixed(5) + '）');
  t.ok(worstAc < 4 / Math.sqrt(N), '今天漲跌跟明天漲跌沒有關聯（最大 ' + worstAc.toFixed(4) + '）：追漲、撿便宜都沒有優勢');
  t.ok(minF > 0.9 && maxF < 1.1, '單日漲跌幅在 ±10% 以內');
  // 除息
  R.STOCKS.forEach((s) => {
    let n = 0; for (let d = 2; d <= 301; d++) if (R.exDiv(s, d)) n++;
    t.eq(n, s.y > 0 ? 10 : 0, s.id + ' 每 30 天除息一次（不配息的沒有）');
  });
  const ncb = R.stock('NCB');
  t.eq([R.exDiv(ncb, 28), R.exDiv(ncb, 29), R.nextDiv(ncb, 1), R.nextDiv(ncb, 28), R.nextDiv(R.stock('ZERO'), 1)], [true, false, 28, 58, 0], '除息日');
  // 含股利的總報酬＝隨機漫步那一步（除息日股價扣掉的剛好是股利）
  let maxErr = 0;
  R.STOCKS.forEach((s) => { for (let d = 2; d <= 3000; d++) { const p0 = R.priceF(s.id, d - 1, 0), p1 = R.priceF(s.id, d, 0), dv = R.divPer(s.id, d, 0); maxErr = Math.max(maxErr, Math.abs((p1 + dv) * R.splitOn(s.id, d) / p0 - (1 + s.vol * R.z(s.id, d)))); } });
  t.ok(maxErr < 1e-9, '除息日：股價扣掉的＝發出去的股利（搶股利沒有好處）；分割、合併當天總價值也不變');
  t.ok(R.divPer('NCB', 28, 0) > 0 && R.divPer('NCB', 27, 0) === 0 && R.divPer('ZERO', 30, 0) === 0, '只有除息日有股利');
  // 分割與合併
  t.eq([R.splitHold([10, 1000], 2, 300), R.splitHold([11, 1100], 0.5, 300), R.splitHold([1, 100], 0.5, 301), R.splitHold([10, 1000], 1, 300), R.splitHold(null, 2, 300), R.splitHold([0, 0], 2, 300)],
    [{ hold: [20, 1000], cash: 0, real: 0, rem: 0 }, { hold: [5, 1000], cash: 150, real: 50, rem: 1 }, { hold: [0, 0], cash: 150, real: 50, rem: 1 }, null, null, null], '分割：股數加倍、成本不變；合併：股數減半，零股照當天價格折現');
  let nSplit = 0, lo = 9, hi = 0, badRatio = 0;
  R.STOCKS.forEach((s) => { for (let d = 2; d <= 12000; d++) { const r = R.splitOn(s.id, d), q = R.walk(s.id, d) / s.base; if (r !== 1) { nSplit++; if (r !== 2 && r !== 0.5) badRatio++; } lo = Math.min(lo, q); hi = Math.max(hi, q); } });
  t.ok(nSplit > 10 && badRatio === 0, '12000 天裡有分割與合併（' + nSplit + ' 次），都是 1 拆 2 或 2 併 1');
  t.ok(lo >= 0.45 && hi <= 2.2, '每股價格永遠在基準價的一半到兩倍附近（' + lo.toFixed(2) + '–' + hi.toFixed(2) + '），不會跌到剩 1 NC');
  t.eq([R.splitOn('NMT', 1), R.splitF('NMT', 1), R.splitOn('NOPE', 5), R.splitF('NOPE', 5)], [1, 1, 1, 1], '第 1 天與沒有的代號');
  // 類股水位
  t.ok(Math.abs(R.jump(1, 1.03) - Math.log(1.03)) < 1e-12 && Math.abs(R.jump(1.03, 1) + Math.log(1.03)) < 1e-12 && R.jump(1, 1) === 0, '水位變動（取對數），上去下來對稱');
  t.eq([R.jump(1, 4), R.jump(1, 0.25), R.jump(0, 1), R.jump(1, -1)], [R.JUMPMAX, -R.JUMPMAX, 0, 0], '一天最多反應 ±20%，奇怪的值當成 1');
  t.ok(Math.abs(R.off({ jb: { tech: 1000 }, jl: [[5, 3, 2000], [9, 3, -500], [9, 0, 7000]] }, 'tech', 8) - 0.03) < 1e-12 && Math.abs(R.off({ jb: {}, jl: [[5, 3, 2000]] }, 'tech', 4)) < 1e-12 && R.off(null, 'tech', 9) === 0, '某一天為止的累計水位');
  // 公司簡報
  const rep = R.report('NMT', 100), rep2 = R.report('NMT', 170), rep3 = R.report('NMT', 181);
  t.eq([rep.q, JSON.stringify(rep) === JSON.stringify(rep2), rep3.q, rep.notes.length, R.report('NOPE', 1)], [1, true, 2, 2, null], '公司簡報每一季（90 天）更新一次');
  t.ok(rep.rev > 0 && Math.abs(rep.growth) <= 0.12 && rep.margin > 0 && rep.staff > 0, '簡報的數字在合理範圍');

  t.section('證券：長期期望值（公平性）');
  // 用整數價格、手續費、股利實際算：在很多個起點買進、抱 N 天賣出的平均報酬
  function holdStats(days, step, last) {
    let sum = 0, n = 0;
    R.STOCKS.forEach((s) => {
      for (let d0 = 2; d0 + days <= last; d0 += step) {
        const sh = 100, b = R.buy(null, sh, R.px(R.walk(s.id, d0)));
        let hold = b.hold, cash = 0;
        for (let d = d0 + 1; d <= d0 + days && hold[0] > 0; d++) {
          const sp = R.splitHold(hold, R.splitOn(s.id, d), R.px(R.walk(s.id, d))); if (sp) { hold = sp.hold; cash += sp.cash; }
          const per = R.divPer(s.id, d, 0); if (per) cash += Math.floor(hold[0] * per);
        }
        if (hold[0] > 0) cash += R.sell(hold, hold[0], R.px(R.walk(s.id, d0 + days))).net;
        sum += (cash - b.cost) / b.cost; n++;
      }
    });
    return { mean: sum / n, n };
  }
  const h30 = holdStats(30, 30, 9000), h180 = holdStats(180, 180, 9000), h1 = holdStats(1, 1, 3000);
  t.ok(h30.mean < 0.004 && h30.mean > -0.02, '抱 30 天的平均報酬 ≈ 0 減手續費（' + (h30.mean * 100).toFixed(2) + '%，' + h30.n + ' 次）');
  t.ok(h180.mean < 0.02 && h180.mean > -0.04, '抱 180 天的平均報酬 ≈ 0 減手續費（' + (h180.mean * 100).toFixed(2) + '%，' + h180.n + ' 次）');
  t.ok(h1.mean < -0.006 && h1.mean > -0.012, '隔天就賣的平均報酬 ≈ −0.8%（兩次手續費；' + (h1.mean * 100).toFixed(3) + '%）');
  // 搶股利：除息前一天買、除息日賣
  let cs = 0, cn = 0;
  R.STOCKS.forEach((s) => { if (!(s.y > 0)) return; for (let d = 2; d <= 9000; d++) { if (!R.exDiv(s, d)) continue; if (R.splitOn(s.id, d) !== 1) continue; const sh = 100, b = R.buy(null, sh, R.px(R.walk(s.id, d - 1))), q = R.sell(b.hold, sh, R.px(R.walk(s.id, d))); cs += (q.net + Math.floor(sh * R.divPer(s.id, d, 0)) - b.cost) / b.cost; cn++; } });
  t.ok(cs / cn < -0.004 && cs / cn > -0.013, '搶股利的平均報酬 ≈ −0.8%（' + (cs / cn * 100).toFixed(3) + '%，' + cn + ' 次）');
  // 「跌多了就買」「漲多了就買」：看前 5 天的漲跌決定要不要買，抱 5 天
  let dipS = 0, dipN = 0, momS = 0, momN = 0;
  const val = (id, d) => R.walk(id, d) * R.splitF(id, d);   // 第 1 天的 1 股現在值多少（不受分割影響）
  R.STOCKS.forEach((s) => { for (let d = 8; d + 5 <= 9000; d += 5) { const past = val(s.id, d) / val(s.id, d - 5) - 1, fut = (val(s.id, d + 5) + [1, 2, 3, 4, 5].reduce((a, i) => a + R.divPer(s.id, d + i, 0) * R.splitF(s.id, d + i), 0)) / val(s.id, d) - 1; if (past < -0.03) { dipS += fut; dipN++; } if (past > 0.03) { momS += fut; momN++; } } });
  t.ok(Math.abs(dipS / dipN) < 0.004 && Math.abs(momS / momN) < 0.004, '跌多了買（' + (dipS / dipN * 100).toFixed(3) + '%，' + dipN + ' 次）、漲多了買（' + (momS / momN * 100).toFixed(3) + '%，' + momN + ' 次）：扣手續費前都沒有超過 0.4% 的優勢，付完 0.8% 手續費一定是負的');

  t.section('證券：開戶與買賣');
  const ws = await mk({ coin: 100000 });
  const tev = listen(ws, 'money.trade');
  t.eq(M(ws).stock.list().length, 14, 'stock.list()');
  t.eq(M(ws).stock.sectors().map((x) => x.id), ['finance', 'retail', 'food', 'tech', 'ent', 'media', 'travel', 'transit'], '類股代號');
  t.eq(M(ws).stock.price('NMT'), 440, '第 1 天的價格');
  t.eq([M(ws).stock.price('NOPE'), M(ws).stock.price('NMT', 99), M(ws).stock.price('NMT', 0), M(ws).stock.change('NMT')], [0, 440, 440, 0], '沒有的代號是 0；未來的日子回今天的價格；第 1 天沒有漲跌');
  t.eq(M(ws).stock.buy('NMT', 10, 'desk').ok, false, '沒有證券戶不能買');
  t.eq(M(ws).stock.openAcct('desk').err, '要先到中央銀行櫃台開一個銀行帳戶', '要先有銀行帳戶');
  M(ws).acct.open('counter');
  t.eq(M(ws).stock.openAcct('phone').ok, false, '開證券戶要到交易所');
  min0 = ws.state.min;
  t.eq(M(ws).stock.openAcct('desk').ok, true, '開證券戶');
  t.eq([ws.state.min - min0, M(ws).stock.acct().open, M(ws).stock.openAcct('desk').ok], [10, true, false], '花 10 分鐘；不能開兩次');
  t.eq([M(ws).stock.buy('NMT', 0, 'desk').ok, M(ws).stock.buy('NMT', 1.5, 'desk').ok, M(ws).stock.buy('NOPE', 1, 'desk').ok, M(ws).stock.buy('NMT', 1000, 'desk').ok, M(ws).stock.sell('NMT', 1, 'desk').ok], [false, false, false, false, false], '股數、代號、錢不夠、沒有持股的檢查');
  const c0 = ws.state.coin; min0 = ws.state.min;
  const b1 = M(ws).stock.buy('NMT', 100, 'desk');
  t.eq([b1.ok, b1.px, b1.fee, b1.total, c0 - ws.state.coin, ws.state.min - min0], [true, 440, 176, 44176, 44176, 3], '買 100 股：44000＋手續費 176，交易電腦花 3 分鐘');
  t.eq(M(ws).stock.holdings(), [{ id: 'NMT', n: '新霓捷運', shares: 100, cost: 44176, avg: 441.76, px: 440, value: 44000, pl: -176 }], '持股、均價、損益');
  const s1 = M(ws).stock.sell('NMT', 100, 'phone');
  t.eq([s1.ok, s1.total, s1.real, ws.state.coin - c0, M(ws).stock.holdings().length], [true, 43824, -352, -352, 0], '同一天賣掉：同一個價格，剛好虧兩次手續費（無法當沖套利）');
  t.eq(tev.map((e) => [e.side, e.n, e.px, e.fee]), [['buy', 100, 440, 176], ['sell', 100, 440, 176]], 'money.trade');
  t.eq(M(ws).wallet.month().panel, { income: 0, rent: 0, food: 0, tran: 0, other: 352, out: 352, net: -352, move: 0 }, '收支：只有手續費算支出，本金是搬動');
  t.eq(M(ws).stock.acct().real, -352, '已實現損益');
  // 當天價格不變：不管做了什麼、類股水位有沒有變
  const pxAll = () => R.STOCKS.map((s) => M(ws).stock.price(s.id));
  ws.nextDay();
  const pA = pxAll();
  let lvl = 1;
  ws.W.mods.push((key, ctx) => (key === 'sector' && ctx.id === 'transit' ? lvl : null));
  lvl = 1.1; M(ws).stock.buy('NMT', 10, 'phone'); M(ws).stock.read('NMT'); ws.fire('day'); ws.fire('load'); ws.fire('apply');
  t.eq(pxAll(), pA, '同一天裡水位變了、重複送事件，價格都不變');
  const wsr = ws.reload(); await wsr.flush();
  t.eq(R.STOCKS.map((s) => M(wsr).stock.price(s.id)), pA, '重新載入之後今天的價格也一樣');
  t.eq(M(wsr).stock.holdings()[0].shares, 10, '重新載入之後持股還在');
  ws.nextDay();
  t.eq(M(ws).stock.price('NMT'), R.px(R.walk('NMT', 3) * 1.1), '隔天才反映類股水位（×1.1）');
  t.eq(M(ws).stock.price('NCB'), R.px(R.walk('NCB', 3)), '別的類股不受影響');
  t.eq(M(ws).stock.price('NMT', 2), pA[13], '昨天的價格不會被改寫');
  lvl = 1; ws.nextDay();
  t.eq(M(ws).stock.price('NMT'), R.px(R.walk('NMT', 4)), '水位回到 1，價格跟著回來');
  t.eq(M(ws).stock.hist('NMT', 3), [M(ws).stock.price('NMT', 2), M(ws).stock.price('NMT', 3), M(ws).stock.price('NMT', 4)], 'hist()');
  t.ok(M(ws).stock.index() > 700 && M(ws).stock.index() < 1300 && M(ws).stock.index(1) === 1000, '綜合指數：第 1 天 1000');
  t.eq([M(ws).stock.watch('NMT', true), M(ws).stock.watch('NOPE', true), st(ws, 'money.stk').watch], [true, false, ['NMT']], '自選');
  // 公司簡報
  const xp0 = ws.state.skill.biz || 0; min0 = ws.state.min;
  const rd = M(ws).stock.read('NCB');
  t.eq([rd.ok, rd.xp, (ws.state.skill.biz || 0) - xp0, ws.state.min - min0], [true, 3, 3, 5], '讀簡報：5 分鐘、商業經驗 +3');
  t.eq(M(ws).stock.read('NCB').ok, false, '同一份一天只算一次');
  M(ws).stock.read('HGM'); M(ws).stock.read('OLM');
  const xp3 = ws.state.skill.biz || 0;
  t.eq([M(ws).stock.read('SKY').xp, (ws.state.skill.biz || 0) - xp3], [0, 0], '一天只有前 3 份有經驗（不能靠狂讀刷經驗）');
  // 未成年不能開證券戶、不能借錢
  const wm = await mk({ coin: 5000, age: 15 });
  M(wm).acct.open('counter');
  t.eq([M(wm).stock.openAcct('desk').err, M(wm).loan.offers()[0].why], ['成年市民才能開證券戶', '成年市民才能申請貸款'], '未成年');
  const wn = await mk({ coin: 5000, age: null });
  M(wn).acct.open('counter');
  t.eq(M(wn).stock.openAcct('desk').ok, false, '沒有年齡資料一律當成未成年');

  t.section('證券：股利');
  const wv = await mk({ coin: 300000 });
  M(wv).acct.open('counter'); M(wv).stock.openAcct('desk');
  M(wv).stock.buy('NCB', 100, 'desk'); M(wv).stock.buy('ZERO', 10, 'desk');
  const dv = listen(wv, 'money.div');
  for (let i = 0; i < 26; i++) wv.nextDay();    // 第 27 天
  t.eq(dv.length, 0, '除息日之前沒有股利');
  const c27 = wv.state.coin;
  wv.nextDay();                                 // 第 28 天：NCB 除息
  const expDiv = Math.floor(100 * R.divPer('NCB', 28, 0));
  t.eq([dv.length, dv[0].amt, wv.state.coin - c27], [1, expDiv, expDiv], '除息日股利入帳（' + expDiv + '）');
  t.ok(expDiv > 0 && Math.abs(expDiv - 100 * R.walk('NCB', 28) * ncb.y / (1 - ncb.y)) < 1, '股利＝股價扣掉的那一塊');
  t.eq(cp(wv.W.ledger()[0]).src, 'money:div', '帳本');
  wv.fire('day'); wv.fire('load'); M(wv).day();
  t.eq([dv.length, wv.state.coin - c27], [1, expDiv], '同一天不會發兩次');
  t.eq(M(wv).stock.acct().divs, expDiv, '累計股利');
  t.eq(M(wv).wallet.month(R.mi(wv.W.cal(28))).cats.inv[0] >= expDiv, true, '記在「利息與股利」');
  const wvr = wv.reload(); await wvr.flush();
  t.eq([M(wvr).stock.acct().divs, wvr.state.coin], [expDiv, wv.state.coin], '重新載入不會再發一次');

  t.section('證券：分割與合併（總價值不變）');
  const firstSplit = (ratio) => { let best = null; R.STOCKS.forEach((s) => { for (let d = 2; d <= 1500; d++) if (R.splitOn(s.id, d) === ratio) { if (!best || d < best.d) best = { id: s.id, d }; break; } }); return best; };
  const dn = firstSplit(0.5), up = firstSplit(2);
  t.ok(dn && up, '1500 天內找得到一次合併（' + (dn && dn.id + ' 第 ' + dn.d + ' 天') + '）與一次分割（' + (up && up.id + ' 第 ' + up.d + ' 天') + '）');
  const wsp = await mk({ coin: 900000 });
  M(wsp).acct.open('counter'); M(wsp).stock.openAcct('desk');
  M(wsp).stock.buy(dn.id, 11, 'desk'); if (up.id !== dn.id) M(wsp).stock.buy(up.id, 7, 'desk');
  const sev = listen(wsp, 'money.split'); let divSum = 0; wsp.W.on('money.div', (e) => { divSum += e.amt; });
  const sharesOf = (w, id) => { const h = M(w).stock.holdings().filter((x) => x.id === id)[0]; return h ? h.shares : 0; };
  const evs = [dn, up].sort((a, b) => a.d - b.d);
  evs.forEach((ev) => {
    while (wsp.state.day < ev.d - 1) wsp.nextDay();
    const before = sharesOf(wsp, ev.id), pxBefore = M(wsp).stock.price(ev.id), idxBefore = M(wsp).stock.index(), coinB = wsp.state.coin, divB = divSum, ratio = R.splitOn(ev.id, ev.d);
    wsp.nextDay();
    const after = sharesOf(wsp, ev.id), px = M(wsp).stock.price(ev.id), e = sev[sev.length - 1], cash = wsp.state.coin - coinB - (divSum - divB);
    t.eq([e.id, e.ratio, e.shares], [ev.id, ratio, after], ev.id + ' 第 ' + ev.d + ' 天：money.split');
    if (ratio > 1) t.eq([after, cash], [before * 2, 0], '分割：' + before + ' 股變 ' + after + ' 股，沒有現金進出');
    else t.eq([after, cash], [Math.floor(before / 2), (before % 2) * Math.floor(px / 2)], '合併：' + before + ' 股變 ' + after + ' 股，零股折現 ' + cash);
    t.ok(Math.abs(M(wsp).stock.price(ev.id, ev.d - 1) - pxBefore / ratio) <= 1, '昨天的價格換算成現在的股數（' + pxBefore + ' → ' + M(wsp).stock.price(ev.id, ev.d - 1) + '）');
    t.ok(Math.abs(M(wsp).stock.change(ev.id)) < 0.08, '當天的漲跌幅是正常的（' + (M(wsp).stock.change(ev.id) * 100).toFixed(2) + '%），不會顯示成暴漲暴跌');
    t.ok(Math.abs((after * px + cash) / (before * pxBefore) - 1) < 0.08, '持股總價值前後差不多（只有當天正常的漲跌）');
    t.ok(Math.abs(M(wsp).stock.index() / idxBefore - 1) < 0.02, '綜合指數不受影響');
    const hs5 = M(wsp).stock.hist(ev.id, 6);
    t.ok(hs5.every((v, i) => !i || Math.abs(v / hs5[i - 1] - 1) < 0.08), '走勢接得起來');
    wsp.fire('day'); wsp.fire('load'); M(wsp).day();
    t.eq(sharesOf(wsp, ev.id), after, '同一天不會換兩次');
  });
  t.eq(sev.length, 2, '只有這兩次');
  wsp.W.ui.open('stock.trade', {}); wsp.ui.click('成交與股利');
  t.ok(/股票合併：2 股變 1 股/.test(wsp.ui.text()) && /股票分割：1 股變 2 股/.test(wsp.ui.text()), '成交紀錄看得到分割與合併');
  wsp.ui.closeAll();
  const wsp2 = wsp.reload(); await wsp2.flush();
  t.eq(M(wsp2).stock.holdings(), M(wsp).stock.holdings(), '重新載入：持股一樣');

  t.section('證券：類股水位照實反映（新聞系統的世界事件）');
  // 模擬新聞系統：水位是累乘的，往上乘 u、往下除 u，往上的機率 1÷(1+u)（期望值不變）
  const wq = await mk({ coin: 1000 });
  const rngT = wq.W.rng('test-sector'), LV = {}, DAYS = 420;
  R.SECTORS.forEach((sc) => { LV[sc[0]] = [1, 1]; });
  for (let d = 2; d <= DAYS + 1; d++) R.SECTORS.forEach((sc) => { let v = LV[sc[0]][d - 1]; if (rngT() < 0.06) { const u = 1.02 + rngT() * 0.02; v = rngT() < 1 / (1 + u) ? v * u : v / u; } LV[sc[0]][d] = Math.round(v * 10000) / 10000; });
  wq.W.mods.push((key, ctx) => (key === 'sector' && LV[ctx.id] ? LV[ctx.id][wq.state.day] : null));
  const seen = {}; let off1 = 0, exact = 0, cnt = 0, nJump = 0;
  for (let d = 2; d <= DAYS; d++) {
    wq.nextDay();
    R.STOCKS.forEach((s) => {
      const p = M(wq).stock.price(s.id), want = R.px(R.walk(s.id, d) * LV[s.sec][d] / LV[s.sec][1]);
      seen[s.id + d] = p; cnt++; if (p === want) exact++; else if (Math.abs(p - want) <= 1) off1++;
    });
  }
  nJump = st(wq, 'money.stk').jl.length + Object.keys(st(wq, 'money.stk').jb).length;
  t.ok(nJump > 20, '有發生類股事件（' + nJump + '）');
  t.ok(exact + off1 === cnt && exact / cnt > 0.97, '每天的價格＝隨機漫步 × 類股水位（' + exact + '／' + cnt + ' 完全一樣，其餘差 1）');
  let stable = true; for (let d = DAYS - 150; d <= DAYS; d++) R.STOCKS.forEach((s) => { if (Math.abs(M(wq).stock.price(s.id, d) - seen[s.id + d] * R.splitF(s.id, d) / R.splitF(s.id, DAYS)) > 1) stable = false; });
  t.ok(stable, '過去 150 天的價格查幾次都一樣（只有分割、合併時會換算成現在的股數）');
  t.ok(wq.W.store('money.stk').size() < 6000, '證券存檔大小（' + wq.W.store('money.stk').size() + '）');

  // ------------------------------------------------------------------
  t.section('郵局規則');
  t.eq([R.postage('card'), R.postage('letter'), R.postage('self'), R.postage('parcel', 0), R.postage('parcel', 250), R.postage('parcel', 5000), R.postage('nope')], [10, 16, 10, 24, 36, 160, 0], '郵資');
  const wts = ['bread.white', 'milk', 'x1', 'x2', 'x3'].map((id) => R.weight(id, { cat: '食材' }));
  t.ok(wts.every((g) => g >= 50 && g <= 3000 && g % 10 === 0) && R.weight('bread.white', { cat: '食材' }) === wts[0], '重量：同一樣東西每次一樣、範圍合理');
  t.eq([R.mailFx('letter', { gap: 99, nToday: 0 }), R.mailFx('letter', { gap: 1, nToday: 0 }), R.mailFx('card', { gap: 1, nToday: 0 }), R.mailFx('letter', { gap: 99, nToday: 3 }), R.mailFx('parcel', { gap: 99, liked: true, value: 300, nToday: 0 }), R.mailFx('self', { gap: 99, nToday: 0 })], [{ fam: 2, trust: 1 }, { fam: 1 }, null, null, { fam: 2, trust: 2, close: 2 }, null], '收到之後的關係變化：三天內重複寄效果減半、一天最多 3 封有效果');
  const sc0 = { cal: { m: 4, season: 'spring' }, owned: {}, open: false, mailed: false };
  t.eq([R.stampWhy('d.core', sc0), R.stampWhy('s.spring', sc0), R.stampWhy('s.winter', sc0), R.stampWhy('m.04', sc0), R.stampWhy('m.05', sc0), R.stampWhy('x.bank', sc0), R.stampWhy('x.mail', sc0), R.stampWhy('x.city', sc0), R.stampWhy('zz', sc0)], ['', '', '只在冬天發行', '', '只在 5 月發行', '開了銀行帳戶才買得到', '寄出過信或包裹才買得到', '先集滿六區風景', '沒有這張郵票'], '郵票什麼時候買得到');
  t.eq(R.stampWhy('d.core', Object.assign({}, sc0, { owned: { 'd.core': 1 } })), '已經收藏了', '不能重複買');
  t.eq(R.stampWhy('x.city', Object.assign({}, sc0, { owned: { 'd.core': 1, 'd.alley': 1, 'd.academy': 1, 'd.port': 1, 'd.green': 1, 'd.sea': 1 } })), '', '集滿六區就可以買全景票');
  t.eq([R.STAMPS.length, new Set(R.STAMPS.map((s) => s.id)).size, R.STAMPS.every((s) => R.STAMP_SETS.indexOf(s.set) >= 0 && s.p >= 10 && s.p <= 60 && w0.L.RARES.indexOf(s.rare) >= 0)], [33, 33, true], '33 張郵票、資料完整、稀有度是圖鑑認得的');
  t.ok(w0.L.CATS.indexOf('郵票') >= 0, '圖鑑有「郵票」這個分類');

  t.section('郵局：寄件');
  let nrec, pPh;
  const PEOPLE = [{ id: 'n1', n: '阿澄', job: '咖啡師', adult: true, likes: ['麵包'] }, { id: 'n2', n: '小葵', job: '學生', adult: false }, { id: 'n3', n: '林先生', job: '司機', adult: true }, { id: 'n4', n: '不認識的人', adult: true, known: false }];
  const wp = await mk({ coin: 3000, inv: { 'bread.white': 2 } }, (w) => { nrec = npcStub(w, PEOPLE); pPh = phoneStub(w); });
  const pev = { sent: listen(wp, 'post.sent'), arr: listen(wp, 'post.arrived'), msg: listen(wp, 'npc.msg') };
  t.eq(M(wp).post.people().map((p) => p.id), ['n1', 'n3'], '可以收信的人：認識的成年市民');
  t.eq([M(wp).post.send({ kind: 'letter', to: 'n1', text: 'near', via: 'phone' }).ok, M(wp).post.send({ kind: 'letter', to: 'n4', text: 'near', via: 'desk' }).ok, M(wp).post.send({ kind: 'letter', to: 'n2', text: 'near', via: 'desk' }).err, M(wp).post.send({ kind: 'letter', to: 'n1', text: 'zzz', via: 'desk' }).ok, M(wp).post.send({ kind: 'boat', to: 'n1', via: 'desk' }).ok, M(wp).post.send({ kind: 'parcel', to: 'n1', item: 'gold', via: 'desk' }).err], [false, false, '郵局不代收寄給未成年市民的私人郵件', false, false, '背包裡沒有這樣東西'], '寄件的檢查');
  t.eq([wp.state.coin, M(wp).post.queue().length], [3000, 0], '失敗都不會扣錢');
  min0 = wp.state.min;
  const sd1 = M(wp).post.send({ kind: 'letter', to: 'n1', text: 'thanks', via: 'desk' });
  t.eq([sd1.ok, sd1.fee, wp.state.coin, wp.state.min - min0, cp(wp.W.ledger()[0]).src], [true, 16, 2984, 5, 'money:post'], '寄信：16 NC、5 分鐘');
  const q = M(wp).post.quote('parcel', 'bread.white');
  const sd2 = M(wp).post.send({ kind: 'parcel', to: 'n1', item: 'bread.white', via: 'desk' });
  t.eq([sd2.ok, sd2.fee, wp.state.inv['bread.white'], wp.state.coin], [true, q.fee, 1, 2984 - q.fee], '寄包裹：運費照重量、背包少一個（同一筆結算）');
  t.ok(q.fee >= 24 && q.fee <= 160 && q.grams >= 50, '運費在範圍內（' + q.fee + '，' + q.grams + ' 公克）');
  t.eq([nrec.bump.length, pev.sent.length, M(wp).post.queue().length], [0, 2, 2], '當天還沒送到');
  wp.nextDay();
  t.eq(nrec.bump, [{ id: 'n1', fx: { fam: 2, trust: 1 }, why: '收到你寄的信件' }, { id: 'n1', fx: { fam: 1, close: 1 }, why: '收到你寄的包裹' }], '隔天送達：NeonNPC.bump（同一個人連續收到，第二件效果減半；喜歡的東西親近 +1）');
  t.eq([nrec.remember.length, pev.msg.length, pev.msg[0].npc, pev.msg[0].kind, pev.arr.length, M(wp).post.queue().length], [2, 2, 'n1', 'mail', 2, 0], '對方記得、回了訊息（npc.msg）');
  t.ok(pPh.notes.some((n) => /送到了/.test(n.text)), '手機通知');
  t.eq(M(wp).post.sent().map((m) => [m[1], m[2], m[3]]), [['parcel', '阿澄', 2], ['letter', '阿澄', 2]], '寄件紀錄有送達日');
  wp.fire('day'); wp.fire('load'); M(wp).day();
  t.eq([nrec.bump.length, pev.msg.length], [2, 2], '同一天不會送達兩次');
  // 一天最多 3 件有效果
  nrec.bump.length = 0;
  for (let i = 0; i < 5; i++) M(wp).post.send({ kind: 'letter', to: 'n3', text: 'near', via: 'desk' });
  wp.nextDay();
  t.eq(nrec.bump.map((b) => b.fx), [{ fam: 2, trust: 1 }, { fam: 1 }, { fam: 1 }], '同一天寄 5 封：只有 3 封有效果，而且後面的減半（不能靠狂寄信刷關係）');
  // 寄給自己
  const selfDist = wp.state.dist;
  const sf = M(wp).post.send({ kind: 'self', via: 'desk' });
  t.eq([sf.ok, sf.fee], [true, 10], '寄明信片給自己');
  const mood0 = wp.state.mood;
  wp.nextDay();
  t.ok(wp.L.coll.has('postcard.' + selfDist), '隔天收到：進圖鑑');
  t.ok(wp.state.mood >= mood0 - 40, '（心情照本體的規則走）');
  // 在路上的上限
  for (let i = 0; i < 14; i++) M(wp).post.send({ kind: 'card', to: 'n3', text: 'near', via: 'desk' });
  t.eq(M(wp).post.queue().length, R.MAIL_MAX, '在路上的郵件最多 12 件');
  const wpr = wp.reload(); await wpr.flush();
  t.eq(M(wpr).post.queue().length, R.MAIL_MAX, '重新載入：郵件還在路上');
  // 沒有 NeonNPC：不會壞
  const wp0 = await mk({ coin: 1000 });
  t.eq([M(wp0).post.people(), M(wp0).post.send({ kind: 'letter', to: 'n1', text: 'near', via: 'desk' }).ok], [[], false], '沒有市民名冊時沒有收件人');
  // 寄出之後名冊不見了（別的系統壞掉）：送達時不會出錯
  delete wp.window.NeonNPC;
  wp.nextDay();
  t.eq([M(wp).post.queue().length, wp.warns.length], [0, 0], '送達時名冊不在也不會出錯');

  t.section('郵局：紀念郵票');
  const wst = await mk({ coin: 500 });
  const cal1 = wst.W.cal(1);
  t.eq(M(wst).post.buyStamp('d.core', 'phone').ok, false, '買郵票要到郵局');
  min0 = wst.state.min;
  t.eq(M(wst).post.buyStamp('d.core', 'desk').ok, true, '買一張');
  t.eq([wst.state.coin, wst.state.min - min0, M(wst).post.stamps()['d.core'], cp(wst.W.ledger()[0]).src], [488, 2, 1, 'money:stamp'], '12 NC、2 分鐘');
  const item = wst.L.coll.list('郵票');
  t.eq([wst.L.coll.has('stamp.d.core'), item.length], [true, 1], '進圖鑑（分類：郵票）');
  t.eq([M(wst).post.buyStamp('d.core', 'desk').err, wst.state.coin], ['已經收藏了', 488], '不能重複買');
  t.eq(M(wst).post.buyStamp('x.bank', 'desk').ok, false, '開戶紀念票：還沒開戶');
  M(wst).acct.open('counter');
  t.eq(M(wst).post.buyStamp('x.bank', 'desk').ok, true, '開戶之後可以買');
  const offSeason = ['spring', 'summer', 'autumn', 'winter'].filter((s) => s !== cal1.season)[0];
  t.eq([M(wst).post.buyStamp('s.' + offSeason, 'desk').ok, M(wst).post.buyStamp('s.' + cal1.season, 'desk').ok], [false, true], '季節票只在當季賣');
  const mm = (n) => 'm.' + (n < 10 ? '0' : '') + n;
  t.eq([M(wst).post.buyStamp(mm(cal1.m % 12 + 1), 'desk').ok, M(wst).post.buyStamp(mm(cal1.m), 'desk').ok], [false, true], '月份票只在當月賣');
  const wst2 = wst.reload(); await wst2.flush();
  t.eq([Object.keys(M(wst2).post.stamps()).length, wst2.L.coll.list('郵票').length], [4, 4], '重新載入：郵票還在');

  // ------------------------------------------------------------------
  t.section('每天的處理：只做一次、可以補做');
  const wx = await mk({ coin: 60000 });
  M(wx).acct.open('counter'); M(wx).acct.deposit(50000, 'counter');
  wx.nextDay();
  const curX = M(wx).bank().cur;
  // 模擬「有幾天沒有處理」：把記號往回調 5 天
  const bx = wx.W.store('money'); bx.get().day = wx.state.day - 5; bx.save();
  t.eq(M(wx).day(), 5, '補做 5 天');
  t.ok(M(wx).bank().cur - curX >= 5 && M(wx).bank().cur - curX <= 9, '補上那幾天的利息（' + (M(wx).bank().cur - curX) + '）');
  t.eq(M(wx).day(), 0, '補完就不會再做');
  // 記號比今天還後面（讀到別段人生的資料之類）：直接對齊，不處理
  bx.get().day = wx.state.day + 50; bx.save();
  const curY = M(wx).bank().cur;
  t.eq([M(wx).day(), bx.get().day, M(wx).bank().cur], [0, wx.state.day, curY], '記號在未來：對齊今天，不會倒著算');
  // 新的人生：全部重來
  wx.newLife({ coin: 30000, age: 24 }); await wx.flush();
  t.eq([M(wx).bank().open, M(wx).bill.list().length, M(wx).stock.holdings().length, M(wx).wallet.month().panel.out], [false, 0, 0, 0], '開始新人生：資料是空的');
  // 標題畫面：不碰存檔
  const wt = await mk({ scr: 'title' });
  HOOKS.forEach((h) => { let ok = true; try { wt.W.ui.open(h, {}); } catch (e) { ok = false; } t.ok(ok && /進城之後才能使用/.test(wt.ui.text()), '標題畫面打開 ' + h + '：只有說明'); wt.ui.closeAll(); });
  t.eq([M(wt).acct.open('counter').ok, M(wt).bill.add({ key: 'a', n: 'x', amt: 5 }), M(wt).stock.buy('NMT', 1, 'desk').ok, M(wt).post.send({ kind: 'self', via: 'desk' }).ok, M(wt).day()], [false, false, false, false, 0], '還沒進城：什麼都不會做');
  t.eq(Object.keys(wt.state.ext || {}).filter((x) => /^money/.test(x)), [], '標題畫面不會寫存檔');

  t.section('什麼都不做不會有收入');
  const wi = await mk({ coin: 12345 });
  for (let i = 0; i < 120; i++) wi.nextDay();
  t.eq([wi.state.coin, M(wi).bank().save], [12345, 0], '沒開戶、沒持股：120 天後錢一毛都沒變');
  t.eq(wi.W.ledger().length, 0, '帳本沒有任何紀錄');
  const wj = await mk({ coin: 1000000 });
  M(wj).acct.open('counter'); M(wj).acct.deposit(1000000, 'counter');
  for (let i = 0; i < 365; i++) wj.nextDay();
  const gain = M(wj).bank().save - 1000000;
  t.ok(gain > 3000 && gain <= 3600, '存 100 萬一年：利息只有 ' + gain + '（有上限）');

  // ------------------------------------------------------------------
  t.section('400 天模擬');
  let srec;
  const wS = await mk({ coin: 80000, inv: { 'bread.white': 30, 'spread.butter': 30 } }, (w) => { srec = npcStub(w, PEOPLE); phoneStub(w); w.window.NeonBiz = { list: () => [{ id: 'b1', n: '轉角吐司店', kind: '餐飲', stage: '營業中' }] }; w.window.NeonHousing = { home: () => ({ n: '灰線小套房', rent: 6000 }) }; });
  const rnd = wS.W.rng('sim-400');
  const LV2 = {}; R.SECTORS.forEach((sc) => { LV2[sc[0]] = 1; });
  wS.W.mods.push((key, ctx) => (key === 'sector' && LV2[ctx.id] ? LV2[ctx.id] : null));
  const SM = M(wS); let maxSize = [0, 0, 0], bad = '', lateSeen = 0, ops = 0;
  wS.W.on('bill.late', () => { lateSeen++; });
  SM.acct.open('counter'); SM.stock.openAcct('desk'); SM.wallet.budget(30000);
  const ids = R.STOCKS.map((s) => s.id);
  for (let d = 2; d <= 401 && !bad; d++) {
    R.SECTORS.forEach((sc) => { if (rnd() < 0.05) { const u = 1.02 + rnd() * 0.02; LV2[sc[0]] = Math.round((rnd() < 1 / (1 + u) ? LV2[sc[0]] * u : LV2[sc[0]] / u) * 10000) / 10000; } });
    wS.nextDay();
    const day = wS.state.day, cal = wS.W.cal(day);
    // 別的系統：薪水、花費、營業、帳單
    if (day % 7 === 0) wS.W.earn(6000 + Math.floor(rnd() * 2000), '薪資', null, 'career:pay');
    for (let i = 0; i < 6; i++) if (wS.state.coin > 400) wS.W.pay(20 + Math.floor(rnd() * 200), ['午餐便當', '地鐵車資', '買衣服', '電影票', '日用品', '咖啡'][Math.floor(rnd() * 6)], null, ['mall', 'transit', 'mall', 'travel', 'mall', 'mini'][Math.floor(rnd() * 6)]);
    wS.W.earn(300 + Math.floor(rnd() * 600), '營業收入：吐司', null, 'biz:b1'); if (wS.state.coin > 600) wS.W.pay(200 + Math.floor(rnd() * 300), '進貨', null, 'biz:b1');
    if (cal.d === 1) { SM.bill.add({ key: 'rent.' + R.mi(cal), n: '房租', amt: 6000, due: day + 5, src: 'housing', auto: rnd() < 0.7 }); SM.bill.add({ key: 'util.' + R.mi(cal), n: '水電費', amt: 700 + Math.floor(rnd() * 400), due: day + 9, src: 'housing' }); SM.bill.add({ key: 'biz.rent.' + R.mi(cal), n: '店面租金', amt: 4000, due: day + 12, src: 'biz', auto: true }); }
    if (cal.d === 10 && cal.m % 6 === 2) SM.bill.add({ key: 'edu.' + R.mi(cal), n: '學費', amt: 12000, due: day + 14, src: 'school' });
    // 自己：存提款、定存、貸款、帳單、股票、郵件、郵票、簡報
    const r = rnd();
    if (r < 0.3 && wS.state.coin > 20000) SM.acct.deposit(Math.floor(wS.state.coin / 2), rnd() < 0.5 ? 'counter' : 'atm');
    else if (r < 0.4 && SM.bank().cur > 3000) SM.acct.withdraw(Math.floor(SM.bank().cur / 3), 'atm');
    if (rnd() < 0.05 && SM.bank().cur > 6000) SM.acct.tdOpen(5000, [30, 90, 180][Math.floor(rnd() * 3)], 'counter');
    if (rnd() < 0.02 && st(wS, 'money').td.length) SM.acct.tdBreak(0, 'counter');
    if (rnd() < 0.04) { const of = SM.loan.offers()[Math.floor(rnd() * 3)]; if (of.max >= of.min) SM.loan.apply(of.kind, Math.max(of.min, Math.floor(of.max / 200) * 100), of.terms[Math.floor(rnd() * of.terms.length)], 'desk'); }
    if (rnd() < 0.03 && SM.loan.list().length) SM.loan.repay(SM.loan.list()[0].k, rnd() < 0.5 ? 'all' : 300, 'phone');
    if (rnd() < 0.25) { const due = SM.bill.list(); if (due.length) SM.bill.pay(due[0].key, { from: rnd() < 0.5 ? 'acct' : 'wallet', via: 'phone' }); }
    for (let i = 0; i < 2; i++) { const id = ids[Math.floor(rnd() * 14)]; if (rnd() < 0.6) SM.stock.buy(id, 1 + Math.floor(rnd() * 30), 'phone'); else { const hd = st(wS, 'money.stk').hold[id]; if (hd) SM.stock.sell(id, Math.max(1, Math.floor(hd[0] * rnd())), 'phone'); } }
    if (rnd() < 0.3) SM.post.send({ kind: ['card', 'letter', 'parcel', 'self'][Math.floor(rnd() * 4)], to: rnd() < 0.5 ? 'n1' : 'n3', text: 'near', item: rnd() < 0.5 ? 'bread.white' : 'spread.butter', via: 'desk' });
    if (rnd() < 0.1) { const sp = R.STAMPS[Math.floor(rnd() * R.STAMPS.length)]; SM.post.buyStamp(sp.id, 'desk'); }
    if (rnd() < 0.2) SM.stock.read(ids[Math.floor(rnd() * 14)]);
    if (rnd() < 0.05) { wS.W.ui.open(HOOKS[Math.floor(rnd() * HOOKS.length)], rnd() < 0.5 ? {} : { venue: { id: 'v' } }); wS.ui.closeAll(); }
    ops++;
    // 每天檢查
    const b = st(wS, 'money'), sk = st(wS, 'money.stk'), sizes = [wS.W.store('money').size(), wS.W.store('money.stk').size(), wS.W.store('money.wal').size()];
    sizes.forEach((v, i) => { maxSize[i] = Math.max(maxSize[i], v); });
    if (wS.state.coin < 0 || b.cur < 0) bad = '第 ' + day + ' 天：錢變成負的';
    else if (b.bills.length > R.BILL_MAX || b.mail.length > R.MAIL_MAX || b.td.length > R.BANK.TDMAXN || b.loans.length > 3) bad = '第 ' + day + ' 天：清單超過上限';
    else if (b.cr < R.CR.MIN || b.cr > R.CR.MAX) bad = '第 ' + day + ' 天：信用分數出界';
    else if (b.day !== day) bad = '第 ' + day + ' 天：每天的處理沒有做';
    else if (Object.keys(sk.hold).some((id) => !(sk.hold[id][0] > 0) || sk.hold[id][1] < 0)) bad = '第 ' + day + ' 天：持股資料不對';
    else if (wS.W.ledger().length && cp(wS.W.ledger()[0]).bal !== wS.state.coin) bad = '第 ' + day + ' 天：帳本餘額跟身上的錢對不上';
  }
  t.eq(bad, '', '400 天每天的檢查都通過');
  t.eq(wS.state.day, 401, '走完 400 天（' + ops + ' 天有操作）');
  t.ok(maxSize.every((v) => v < 40000), '三個存檔的大小都小於 40,000 字元（最大：money ' + maxSize[0] + '、money.stk ' + maxSize[1] + '、money.wal ' + maxSize[2] + '）');
  t.eq(wS.errors, [], '沒有錯誤');
  t.eq(wS.warns.filter((x) => !/待繳帳單太多了/.test(x)), [], '沒有預期以外的警告');
  t.ok(srec.bump.length > 10, '郵件有送達（' + srec.bump.length + ' 次）');
  const wal = st(wS, 'money.wal');
  t.ok(Object.keys(wal.d).length <= R.KEEP_D && Object.keys(wal.m).length <= R.KEEP_M, '錢包只留最近 ' + R.KEEP_D + ' 天與 ' + R.KEEP_M + ' 個月');
  const pn = SM.wallet.month().panel;
  t.ok(pn.income > 0 && pn.out > 0 && pn.rent >= 0 && pn.food > 0 && pn.tran > 0 && pn.other > 0, '本月收支每一類都有數字');
  t.eq(pn.out, pn.rent + pn.food + pn.tran + pn.other, '總支出＝房租＋飲食＋交通＋購物及其他');
  // 重新載入之後完全一樣
  const wS2 = wS.reload(); await wS2.flush();
  t.eq([M(wS2).bank(), M(wS2).stock.holdings(), M(wS2).bill.list(), M(wS2).wallet.month().panel, wS2.state.coin], [SM.bank(), SM.stock.holdings(), SM.bill.list(), SM.wallet.month().panel, wS.state.coin], '重新載入：銀行、持股、帳單、收支都一樣');

  // ------------------------------------------------------------------
  t.section('畫面（假 DOM）：每個掛點都開得起來');
  let uPh;
  const wu = await mk({ coin: 60000, inv: { 'bread.white': 2 } }, (w) => { npcStub(w, PEOPLE); uPh = phoneStub(w); });
  const V = { venue: { id: 'core.bank' } };
  HOOKS.forEach((h) => {
    [{}, V].forEach((ctx) => { let err = ''; try { wu.W.ui.open(h, ctx); } catch (e) { err = String(e && e.stack); } t.ok(!err && wu.ui.count() === 1 && wu.ui.title().length > 0, h + (ctx.venue ? '（在現場）' : '（手機）') + ' 打得開' + err); wu.ui.closeAll(); });
  });
  // 不在現場：說明要去哪裡，沒有可以辦事的按鈕
  wu.W.ui.open('bank.counter', {});
  t.ok(/要到現場才能辦/.test(wu.ui.text()) && /去哪裡/.test(wu.ui.text()), '不在現場的櫃台：說明去哪裡');
  wu.ui.closeAll();
  // 櫃台：開戶 → 存款
  let doneArg = null;
  wu.W.ui.open('bank.counter', { venue: { id: 'core.bank' }, done: (c) => { doneArg = c; } });
  t.ok(foot(wu, '開戶'), '櫃台：有開戶按鈕');
  foot(wu, '開戶').click();
  t.eq([M(wu).bank().open, /開戶完成/.test(wu.ui.text())], [true, true], '按了開戶：真的開了');
  k(wu, 'in').click();
  t.eq(wu.ui.title(), '存款', '進到存款');
  t.eq(foot(wu, '確認存入').disabled, true, '還沒輸入金額：按鈕不能按');
  k(wu, 'add1000').click(); k(wu, 'add1000').click(); k(wu, 'add5000').click();
  t.eq([k(wu, 'amt').value, foot(wu, '確認存入').disabled], ['7000', false], '快速鍵累加金額');
  type(wu, '999999');
  t.eq(k(wu, 'amt').value, '60000', '輸入超過上限會被壓到最多能存的');
  type(wu, '12000');
  foot(wu, '確認存入').click();
  t.eq([M(wu).bank().cur, wu.state.coin, wu.ui.title()], [12000, 48000, '中央銀行 · 櫃台'], '確認存入：錢搬過去、回到櫃台');
  k(wu, 'td').click(); k(wu, 'add5000').click(); foot(wu, '確認存入定存').click();
  t.eq([M(wu).bank().td, /定存辦好了/.test(wu.ui.text())], [5000, true], '櫃台辦定存');
  wu.ui.closeAll();
  t.eq(doneArg, true, '關掉時呼叫 ctx.done(true)');
  // ATM、帳單機、貸款
  wu.W.ui.open('bank.atm', V); k(wu, 'out').click(); k(wu, 'add1000').click(); foot(wu, '確認提款').click();
  t.eq(M(wu).bank().cur, 6000, 'ATM 提款 1,000');
  wu.ui.closeAll();
  M(wu).bill.add({ key: 'rent.t', n: '房租', amt: 2500, due: 9, src: 'housing' });
  wu.W.ui.open('bank.bill', V); k(wu, 'bill-rent.t').click();
  t.ok(/應繳金額/.test(wu.ui.text()) && /NC 2,500|2,500/.test(wu.ui.text()), '帳單明細');
  k(wu, 'pay-acct').click();
  t.eq([M(wu).bill.paid('rent.t'), M(wu).bank().cur, /已從活期帳戶繳清/.test(wu.ui.text())], [true, 3500, true], '用活期帳戶繳帳單');
  wu.ui.closeAll();
  wu.W.ui.open('bank.loan', V); k(wu, 'apply-life').click(); k(wu, 'all').click(); foot(wu, '確認簽約').click();
  t.eq([M(wu).bank().loan, /核准了/.test(wu.ui.text())], [3000, true], '貸款專區：申請最高額度');
  k(wu, 'repay-life').click(); k(wu, 'all').click();
  t.eq(M(wu).bank().loan, 0, '提前還款：全部還清');
  wu.ui.closeAll();
  wu.W.ui.open('bank.loan', {});
  t.eq(k(wu, 'apply-life').disabled, true, '用手機看貸款：申請的列不能按（要到現場）');
  wu.ui.closeAll();
  wu.W.ui.open('bank.biz', V);
  t.ok(/開發中/.test(wu.ui.text()), '企業服務：企業系統還沒有時標示「開發中」');
  wu.ui.closeAll();
  // 交易所
  wu.W.ui.open('stock.trade', {});
  t.ok(/要到現場才能辦/.test(wu.ui.text()), '還沒開證券戶時用手機下單：說明要去交易所');
  wu.ui.closeAll();
  wu.W.ui.open('stock.trade', V); foot(wu, '開立證券戶').click();
  t.eq(M(wu).stock.acct().open, true, '交易電腦：開證券戶');
  wu.ui.click('全部股票'); k(wu, 'stk-NMT').click(); k(wu, 'buy').click(); k(wu, 'add10').click();
  t.ok(/總共付出/.test(wu.ui.text()), '下單前看得到試算');
  foot(wu, '確認買進').click();
  t.eq(M(wu).stock.holdings().map((x) => [x.id, x.shares]), [['NMT', 10]], '買進 10 股');
  k(wu, 'sell').click(); k(wu, 'all').click(); foot(wu, '確認賣出').click();
  t.eq(M(wu).stock.holdings().length, 0, '全部賣出');
  wu.ui.closeAll();
  wu.W.ui.open('stock.board', V);
  t.ok(/虛構市場/.test(wu.ui.text()) && /不能兌現/.test(wu.ui.text()) && wu.ui.rows().length >= 16, '行情大屏：14 檔＋標示');
  wu.ui.closeAll();
  wu.W.ui.open('stock.report', V); k(wu, 'rep-NCB').click(); foot(wu, '讀完這份簡報').click();
  t.ok(/商業經驗 \+3/.test(wu.ui.text()) && st(wu, 'money.stk').rd[1].indexOf('NCB') >= 0, '財報終端：讀完一份');
  wu.ui.closeAll();
  // 郵局
  wu.W.ui.open('post.send', V); k(wu, 'kind-letter').click(); k(wu, 'to-n1').click(); k(wu, 'text-thanks').click();
  t.ok(/確認寄出/.test(wu.ui.text()) && /阿澄/.test(wu.ui.text()), '寄信：選人、選信紙、確認');
  foot(wu, '付運費寄出').click();
  t.eq([M(wu).post.queue().length, /寄出了/.test(wu.ui.text())], [1, true], '寄出');
  k(wu, 'kind-parcel').click(); k(wu, 'to-n3').click(); k(wu, 'item-bread.white').click(); foot(wu, '付運費寄出').click();
  t.eq([M(wu).post.queue().length, wu.state.inv['bread.white']], [2, 1], '寄包裹');
  wu.ui.closeAll();
  wu.W.ui.open('post.send', { venue: { id: 'core.post' }, arg: 'scale' });
  t.ok(/包裹秤/.test(wu.ui.title() + wu.ui.text()), '包裹秤');
  wu.ui.closeAll();
  wu.W.ui.open('post.stamp', V); k(wu, 'stamp-d.sea').click(); foot(wu, '買這張郵票').click();
  t.eq([!!M(wu).post.stamps()['d.sea'], /收藏了/.test(wu.ui.text())], [true, true], '郵票櫃：買一張');
  wu.ui.closeAll();
  wu.W.ui.open('post.stamp', {}); k(wu, 'stamp-d.core').click();
  t.eq(foot(wu, '買這張郵票').disabled, true, '不在郵局：只能看，不能買');
  wu.ui.closeAll();
  // 錢包與手機 App
  wu.W.ui.open('wallet.open', {});
  t.ok(/月度財務/.test(wu.ui.text()) && /每月收入/.test(wu.ui.text()) && /總支出/.test(wu.ui.text()) && /本月預算/.test(wu.ui.text()), '錢包：月度財務面板與預算');
  k(wu, 'budget').click(); k(wu, 'add5000').click(); foot(wu, '把預算設成').click();
  t.eq(M(wu).wallet.budget(), 5000, '在錢包設定預算');
  ['days', 'cats', 'led', 'assets'].forEach((key) => { k(wu, key).click(); t.ok(wu.ui.count() === 2 && wu.ui.text().length > 20, '錢包的「' + key + '」打得開'); wu.ui.close(); });
  wu.ui.closeAll();
  uPh.apps.forEach((a) => { a.open(); t.ok(wu.ui.count() === 1, '手機 App「' + a.n + '」打得開'); wu.ui.closeAll(); });
  t.eq(typeof uPh.apps[1].badge(), 'number', 'NEON BANK 的徽章是數字');
  t.eq(wu.warns, [], '畫面操作沒有警告');
  t.eq(wu.errors, [], '畫面操作沒有錯誤');

  // ------------------------------------------------------------------
  // 審查時找到的問題：每一項先寫成會失敗的測試，再修程式
  t.section('審查：企業的帳單算營業成本');
  t.eq([R.billNorm({ key: 'b1', n: '店面租金', amt: 900, src: 'biz' }, 1).cat, R.billNorm({ key: 'b2', n: '進貨款', amt: 900, src: 'biz:shop1' }, 1).cat, R.billNorm({ key: 'b3', n: '店面租金', amt: 900, src: 'housing' }, 1).cat, R.billNorm({ key: 'b4', n: '水電', amt: 900, src: 'biz', cat: 'util' }, 1).cat], ['bizc', 'bizc', 'rent', 'util'], '企業登記的帳單（就算名稱有「租金」）記成營業成本；明確給了分類就照給的');
  const wbz = await mk({ coin: 5000 });
  M(wbz).bill.add({ key: 'shop.rent.1', n: '店面租金', amt: 900, due: 5, src: 'biz' });
  M(wbz).bill.pay('shop.rent.1', {});
  t.eq([cp(wbz.W.ledger()[0]).src, M(wbz).wallet.month().cats.bizc, M(wbz).wallet.month().panel.rent], ['bill:bizc', [0, 900], 0], '繳了之後帳本與錢包都記成營業成本，不算個人房租');

  t.section('審查：貸款分期不能關自動扣款、逾期時不能把錢藏進股票');
  const wh = await mk({ coin: 500 });
  M(wh).acct.open('counter');
  M(wh).stock.openAcct('desk');
  t.eq(M(wh).loan.apply('life', 3000, 3, 'desk').ok, true, '借 3,000');
  for (let i = 0; i < 23; i++) wh.nextDay();
  const lk = M(wh).bill.list()[0].key;
  t.eq([lk.indexOf('loan.') === 0, M(wh).bill.auto(lk, false), M(wh).bill.get(lk).auto], [true, false, true], '貸款分期的自動扣款關不掉');
  t.eq(M(wh).bill.auto(lk, true), true, '（打開本來就是開的：沒問題）');
  wh.W.ui.open('bank.bill', {}); k(wh, 'bill-' + lk).click();
  t.eq([k(wh, 'auto').disabled, /固定自動扣款/.test(wh.ui.text())], [true, true], '帳單畫面：貸款分期的自動扣款那一列不能按、寫明原因');
  wh.ui.closeAll();
  // 到期前把錢全部換成股票，自動扣款就扣不到 → 逾期之後不能再買股票
  const pxN = M(wh).stock.price('NMT');
  t.eq(M(wh).stock.buy('NMT', Math.floor((wh.state.coin - 10) / pxN) - 1, 'phone').ok, true, '還沒逾期時可以買股票');
  for (let i = 0; i < 8; i++) wh.nextDay();
  t.ok(M(wh).bill.list()[0].late > 0, '扣不到 → 逾期');
  wh.W.earn(4000, '薪資', null, 'career:pay');
  const coinH = wh.state.coin;
  const bh = M(wh).stock.buy('NMT', 5, 'phone');
  t.eq([bh.ok, /逾期的貸款/.test(bh.err), wh.state.coin], [false, true, coinH], '逾期的時候買股票被擋下（錢沒動）');
  wh.W.ui.open('stock.board', { venue: { id: 'core.stock' } }); k(wh, 'stk-NMT').click();
  t.eq(k(wh, 'buy').disabled, true, '個股畫面：「買進」不能按');
  wh.ui.closeAll();
  wh.nextDay();
  t.eq([M(wh).bill.list().length, M(wh).bank().loan], [0, 2000], '有錢之後隔天自動扣款把那一期扣掉');
  t.eq(M(wh).stock.buy('NMT', 1, 'phone').ok, true, '繳清之後又可以買');

  t.section('審查：每日收支圖永遠是 14 根');
  const ag14 = { d: { '1': { food: [0, 50] }, '3': { sal: [300, 0] } }, m: {} };
  t.eq(R.series(ag14, 1, 14, (b) => R.panel(b).out), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50], '第 1 天：前面補 0，只有最後一根有值');
  t.eq(R.series(ag14, 3, 3, (b) => R.panel(b).income), [0, 0, 300], '照日期對齊');

  t.section('審查：包裹秤 → 選東西 → 選人 → 直接到確認');
  const wsc = await mk({ coin: 3000, inv: { 'bread.white': 2 } }, (w) => { npcStub(w, PEOPLE); });
  wsc.W.ui.open('post.send', { venue: { id: 'core.post' }, arg: 'scale' });
  k(wsc, 'item-bread.white').click();
  t.ok(!!k(wsc, 'to-n1'), '秤完選了東西：接著選收件人');
  k(wsc, 'to-n1').click();
  t.ok(/確認寄出/.test(wsc.ui.text()) && !k(wsc, 'item-bread.white'), '選了收件人：直接到確認，不會又回到挑東西（之前會繞圈）');
  foot(wsc, '付運費寄出').click();
  t.eq([M(wsc).post.queue().length, wsc.state.inv['bread.white']], [1, 1], '寄出了');
  wsc.ui.closeAll();

  t.section('審查：寄一疊明信片給自己，心情一天只加一次');
  const wself = await mk({ coin: 3000, mood: 30 });
  for (let i = 0; i < 6; i++) M(wself).post.send({ kind: 'self', via: 'desk' });
  const mdS = wself.state.mood, moodApplies = () => wself.applied.filter((a) => a.src === 'money' && a.fx.mood).length;
  const ma0 = moodApplies();
  wself.nextDay();
  t.eq(moodApplies() - ma0, 1, '6 張明信片同一天送到：心情 +2 只結算一次（之前是 6 次）');
  t.ok(wself.state.mood <= mdS + 2 + 40, '（心情照本體的規則走）');
  t.section('審查：郵票冊每張郵票靠上對齊');
  const srcM = require('fs').readFileSync(require('path').join(__dirname, '../../../os/neon/sys/money.js'), 'utf8');
  t.ok(/\.nm-stamp\{[^}]*align-self:start/.test(srcM), '郵票按鈕不被格子撐高後置中（之前同一列名字一行的那張會往下掉）');
  t.section('審查：信紙內容不重複標題');
  t.eq(R.LETTERS.filter((l) => l[2].indexOf(l[1]) >= 0).map((l) => l[0]), [], '確認畫面是「標題：內容」，內容不要再說一次標題（之前是「謝謝你：上次謝謝你的幫忙」）');
};
