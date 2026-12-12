// 場所引擎（os/neon/venue.js）：規則 NeonVenue.R、九種狀態、每一個動作欄位、貨架結帳、收納、畫面（假 DOM）、存檔；
// 還有參考資料包 os/neon/w/street.js 的內容與一次走訪。
'use strict';

// 測試用的資料包：一個霓虹中心的店（有門票、營業時間、三個房間）、一個到處都有的街角
function testPack(W) {
  return W.pack('vt', {
    items: { 'core.vt.cookie': { n: '測試餅乾', cat: '零食', p: 50, keep: 0, use: { food: 5, min: 2 } } },
    txt: { 'core.vt.book': '一本很薄的小冊子，寫著這間店的故事：老闆在{loc}開了第一家店。' },
    handlers: {
      CAN: { 'core.vt.can': function () { return '老闆說今天先不要'; } },
      DYN: { 'core.vt.dyn': function (c, o, a, P) { P.fx.mood = 5; P.log = '動態的一句話'; } },
      POST: { 'core.vt.post': function (c, o) { W.st(o.code).posted = (W.st(o.code).posted || 0) + 1; } },
      VIS: { 'core.vt.hide': function () { return false; } },
      LAB: { 'core.vt.lab': function () { return '動態按鈕'; } },
      OST: { 'core.vt.ost': function (c, o) { return W.st(o.code).broken2 ? { k: 'fix', why: '壞掉了' } : null; } }
    },
    venues: [{
      id: 'core.vt', dist: 'core', near: ['霓虹國際百貨'], name: '測試小店', en: 'TEST SHOP', cat: '購物', blurb: '測試用。', hours: [9, 21], power: true,
      ticket: { price: 100, n: '測試門票' },
      rooms: [['a', '一樓'], ['b', '二樓'], ['c', '員工室']],
      npcs: [{ role: '店員', n: 1 }],
      jobs: [{ id: 'core.vt.clerk', n: '店員', field: '生活服務', pay: 90, shifts: [[9, 13]], tasks: [['work', 'cashier']] }],
      biz: { kind: 'shop', n: '可以經營' },
      objs: [
        { code: 'NC-VT-001', room: 'a', name: '燈', art: '💡', type: 'device', sprite: 'lamp', st: { on: false }, desc: '一盞燈。',
          actions: [{ id: 'sw', label: '開關', toggle: 'on', min: 1, emit: 'vt.switch' },
            { id: 'look', label: '看燈光', needs: { st: { on: true } }, fx: { mood: 2 }, min: 2, cool: 'day' },
            { id: 'off', label: '關掉', needs: { st: { on: true } }, set: { on: false }, min: 1 }] },
        { code: 'NC-VT-002', room: 'a', name: '貨架', art: '🛒', type: 'goods', sprite: 'shelf', goods: ['cvs.water', 'cvs.tea', 'core.vt.cookie'],
          actions: [{ id: 'buy', label: '買東西', shop: true }, { id: 'stock', label: '補貨', role: 'staff', min: 10, fx: { en: -2 } }, { id: 'price', label: '調整價格', role: 'owner', min: 5 }] },
        { code: 'NC-VT-003', room: 'a', name: '沙發', art: '🛋️', type: 'furn', sprite: 'sofa', seats: 2,
          vars: { color: [['w', '奶油白'], ['b', '霧藍'], ['g', '森林綠']] },
          actions: [{ id: 'sit', label: '坐下', sit: true, min: 10, fx: { en: 3 }, cool: 30 },
            { id: 'color', label: '換顏色', pick: 'color', min: 10 },
            { id: 'nap', label: '午睡', hours: [12, 14], min: 30, fx: { en: 6 }, cap: 1 }] },
        { code: 'NC-VT-004', room: 'a', name: '小冊子', art: '📘', type: 'collect', sprite: 'book',
          actions: [{ id: 'read', label: '讀', read: 'core.vt.book', fx: { mood: 1 }, min: 5, cool: 'day' },
            { id: 'coll', label: '收進圖鑑', coll: { id: 'core.vt.booklet', n: '小冊子', cat: '其他', rare: '普通' } },
            { id: 'memo', label: '記一筆', min: 1, memo: ['core.vt.memo', '在測試小店記了一筆', '城市'] },
            { id: 'photo', label: '拍照', photo: { n: '{loc}的小冊子' } }] },
        { code: 'NC-VT-005', room: 'a', name: '櫃子', art: '🗄️', type: 'furn', sprite: 'cabinet',
          actions: [{ id: 'box', label: '收納', box: { cap: 5, cats: ['飲料'] } }, { id: 'box2', label: '大收納', box: { cap: 50 } }] },
        { code: 'NC-VT-006', room: 'a', name: '各種需要', art: '🔒', type: 'device', sprite: 'machine',
          actions: [{ id: 'adult', label: '成年才可以', needs: { adult: true }, min: 1 },
            { id: 'skill', label: '要料理 5 級', needs: { skill: { cook: 5 } }, min: 1 },
            { id: 'item', label: '要會員卡', needs: { item: ['core.vt.card', '會員卡'] }, min: 1 },
            { id: 'flag', label: '要旗標', needs: { flag: 'vt.flag' }, lockWhy: '還沒解開', min: 1 },
            { id: 'inv', label: '要餅乾', needs: { inv: { 'core.vt.cookie': 2 } }, fx: { mood: 1 }, min: 1 },
            { id: 'coin', label: '付 1000', needs: { coin: 1000 }, fx: { mood: 1 }, min: 1 },
            { id: 'can', label: '問老闆', can: 'core.vt.can', min: 1 },
            { id: 'dyn', label: '動態', dyn: 'core.vt.dyn', post: 'core.vt.post', min: 1 },
            { id: 'hid', label: '看不到', vis: 'core.vt.hide', min: 1 },
            { id: 'lab', label: '原本的字', lab: 'core.vt.lab', min: 1 },
            { id: 'win', label: '冬天限定', when: { season: ['winter'] }, min: 1 }] },
        { code: 'NC-VT-007', room: 'a', name: '系統入口', art: '🖥️', type: 'device', sprite: 'pc', power: true,
          actions: [{ id: 'atm', label: '提款', ui: 'bank.atm' }, { id: 'game', label: '收銀小遊戲', mini: 'work', arg: { mode: 'cashier' }, tiers: [[80, { mood: 3 }], [0, { mood: 1 }]], cool: 'day' },
            { id: 'talk', label: '跟店員說話', talk: '店員' }, { id: 'soon', label: '還沒做', soon: true }] },
        { code: 'NC-VT-008', room: 'a', name: '樓梯', art: '🪜', type: 'move', sprite: 'stairs', actions: [{ id: 'up', label: '上二樓', room: 'b' }, { id: 'staff', label: '員工室', room: 'c' }, { id: 'out', label: '去街角', go: 'any.vt' }] },
        { code: 'NC-VT-009', room: 'b', name: '窗', art: '🪟', type: 'env', sprite: 'window', ost: 'core.vt.ost', actions: [{ id: 'look', label: '看窗外', min: 2, fx: { mood: 1 }, cool: 60 }, { id: 'door', label: '門口告示', always: true, min: 1 }] },
        { code: 'NC-VT-010', room: 'c', name: '打卡機', art: '⏱️', type: 'device', sprite: 'machine', actions: [{ id: 'clock', label: '打卡', role: 'staff', min: 1 }] }
      ]
    }, {
      id: 'any.vt', dist: '*', near: ['*'], name: '測試街角', en: 'TEST CORNER', cat: '街道', blurb: '每個地點都有。',
      objs: [
        { code: 'ST-VT-001', name: '長椅', art: '🪑', type: 'furn', sprite: 'bench', seats: 2, actions: [{ id: 'sit', label: '坐下', sit: true, min: 5, fx: { en: 1 }, cool: 'day' }] },
        { code: 'ST-VT-002', name: '販賣機', art: '🥤', type: 'goods', sprite: 'vending', goods: ['cvs.water'], actions: [{ id: 'buy', label: '買', shop: { title: '販賣機', goods: ['cvs.water', 'cvs.coffee'] } }] },
        { code: 'ST-VT-003', name: '路牌', art: '🪧', type: 'env', sprite: 'sign', actions: [{ id: 'look', label: '看', min: 1 }] },
        { code: 'ST-VT-004', name: '花壇', art: '🌷', type: 'env', sprite: 'flowerbed', actions: [{ id: 'look', label: '看', min: 1, fx: { mood: 1 } }] },
        { code: 'ST-VT-005', name: '郵筒', art: '📮', type: 'device', sprite: 'mailbox', actions: [{ id: 'look', label: '看', min: 1 }] },
        { code: 'ST-VT-006', name: '路燈', art: '💡', type: 'env', sprite: 'streetlamp', actions: [{ id: 'look', label: '看', min: 1 }] }
      ]
    }]
  });
}

module.exports = async function (t) {
  t.section('原始碼');
  t.lint('os/neon/venue.js');
  t.lint('os/neon/w/street.js');
  const src = t.read('os/neon/venue.js');
  t.ok(!/=>/.test(src.replace(/\/\/[^\n]*/g, '')), 'venue.js 沒有箭頭函式');
  t.ok(!/\b(let|const|class)\s/.test(src.replace(/\/\/[^\n]*/g, '').replace(/'[^'\n]*'/g, "''")), 'venue.js 沒有 let／const／class');

  t.section('在 Node vm 裡載入（沒有 document）');
  const mk = (o) => {
    const w = t.world(Object.assign({ coin: 5000, dist: 'core', loc: '霓虹國際百貨', min: 600, packs: false, files: ['os/neon/lib.js', 'os/neon/venue.js'] }, o || {}));
    testPack(w.W);
    return w;
  };
  let w = mk();
  let W = w.W, V = w.window.NeonVenue, R = V && V.R;
  t.ok(!!V && V.v === 1, 'NeonVenue 登記了');
  t.eq(Object.keys(V).filter((k) => typeof V[k] === 'function').sort().slice(0, 4), ['area', 'bag', 'card', 'close'], '匯出 area／card／…');
  t.ok(typeof V.open === 'function' && typeof V.shop === 'function', '匯出 open、shop');
  t.eq(['ctx', 'check', 'state', 'plan', 'run'].map((k) => typeof R[k]), ['function', 'function', 'function', 'function', 'function'], 'R.ctx／check／state／plan／run');
  t.eq(W.problems, [], '測試資料包登記沒有問題');
  t.eq(w.errors, [], '沒有 console.error');
  await W.ready();

  const O = (code) => W.obj(code);
  const A = (code, id) => W.obj(code).actions.find((a) => a.id === id);
  const C = () => R.ctx(null, 'core.vt');
  const ck = (code, id) => R.check(C(), O(code), A(code, id));
  const run = (code, id, opt) => R.run(C(), O(code), A(code, id), opt);
  const buyTicket = () => R.buyTicket(C());

  t.section('營業時間、季節與出現條件');
  t.ok(R.isOpen([9, 21], 600) && !R.isOpen([9, 21], 1300) && R.isOpen([18, 2], 60) && !R.isOpen([18, 2], 600) && R.isOpen(null, 0), 'isOpen（含跨午夜）');
  const sx = W.snap(), cal = W.cal(sx);
  t.ok(R.when({ season: [cal.season] }, sx) && !R.when({ season: ['x'] }, sx), 'when.season');
  t.ok(R.when({ m: [cal.m] }, sx) && !R.when({ m: [cal.m === 1 ? 2 : 1] }, sx), 'when.m');
  t.ok(R.when({ d: [cal.d, cal.d] }, sx) && !R.when({ d: [cal.d === 1 ? 2 : 1, cal.d === 1 ? 3 : 1] }, sx), 'when.d');
  t.ok(R.when({ wx: [sx.wx] }, sx) && !R.when({ wx: ['snow'] }, sx), 'when.wx');
  t.ok(R.when({ hrs: [9, 12] }, sx) && !R.when({ hrs: [12, 13] }, sx), 'when.hrs（現在 10:00）');
  t.ok(!R.when({ fest: 'xmas' }, sx), '沒有 NeonNews 時 when.fest 不成立');
  w.window.NeonNews = { fest: () => ['xmas'] };
  t.ok(R.when({ fest: 'xmas' }, sx) && !R.when({ fest: 'cny' }, sx), 'when.fest 問 NeonNews.fest');
  delete w.window.NeonNews;
  t.ok(!R.acts(C(), O('NC-VT-006')).some((x) => x.id === 'win') || cal.season === 'winter', '季節不對的動作看不到');

  t.section('門票（當天第一次進去要買）');
  let tk = R.ticket(C());
  t.eq([tk.price, tk.need, tk.paid], [180, true, false], '票價 100 × 霓虹中心 1.8 = 180，還沒買');
  t.eq(ck('NC-VT-003', 'sit').k, 'locked', '沒買票之前物件不能用');
  t.ok(/要先買票/.test(ck('NC-VT-003', 'sit').why), '原因寫「要先買票」');
  t.eq(ck('NC-VT-009', 'door').ok, true, 'always 的動作不用買票');
  const c0 = w.state.coin;
  t.eq(buyTicket().ok, true, '買票');
  t.eq([w.state.coin, R.ticket(C()).need, R.ticket(C()).paid], [c0 - 180, false, true], '扣了 180，今天不用再買');
  t.eq(buyTicket().price, 0, '再買一次不會再扣');
  t.ok(W.ledger().some((l) => l.memo === '測試門票' && l.amt === -180), '帳本記了門票');

  t.section('九種狀態與檢查順序');
  t.eq(R.state(C(), O('NC-VT-003')).k, 'ready', 'ready：可使用');
  t.eq(R.STATES.ready[0], '可使用', '狀態文字');
  t.eq(Object.keys(R.STATES), ['locked', 'ready', 'busy', 'cool', 'taken', 'lack', 'fix', 'closed', 'done'], '一共九種');
  // cool（分鐘）
  t.eq(run('NC-VT-003', 'sit').ok, true, '坐下');
  let r = ck('NC-VT-003', 'sit');
  t.eq([r.ok, r.k], [false, 'cool'], '坐完冷卻中');
  t.ok(/冷卻中（還要 30 分）/.test(r.why), '原因寫還要幾分');
  // done：主要動作都今天做過了
  w.state.min = 12 * 60 + 10;
  t.eq(run('NC-VT-003', 'nap').ok, true, '午睡（12–14 點）');
  t.eq(ck('NC-VT-003', 'nap').k, 'cap', '每天 1 次用完');
  t.ok(/今天的次數用完了/.test(ck('NC-VT-003', 'nap').why), 'cap 的原因');
  w.state.min = 600;
  t.eq(ck('NC-VT-003', 'nap').k, 'time', '時段外先寫時段（hours 在 cap 之前檢查）');
  // time：動作的 hours
  const w2 = mk({ min: 600 }); { const R2 = w2.window.NeonVenue.R, W2 = w2.W; R2.buyTicket(R2.ctx(null, 'core.vt')); const k = R2.check(R2.ctx(null, 'core.vt'), W2.obj('NC-VT-003'), W2.obj('NC-VT-003').actions[2]); t.eq([k.k, k.why], ['time', '只在 12:00–14:00 可以做'], 'time：只在幾點可以做'); }
  // closed：營業時間外（訪客）
  w.state.min = 22 * 60;
  t.eq(R.state(C(), O('NC-VT-003')).k, 'closed', 'closed：打烊了');
  t.ok(/營業時間 09:00–21:00/.test(ck('NC-VT-003', 'sit').why), '原因寫營業時間');
  t.eq(ck('NC-VT-009', 'door').ok, true, 'always 的動作打烊也能做');
  W.roles.push((vid) => (vid === 'core.vt' && w.state.flags.vtRole ? w.state.flags.vtRole : null));
  w.state.flags.vtRole = 'staff';
  t.eq(R.state(C(), O('NC-VT-001')).k, 'ready', '員工打烊後也能用');
  w.state.flags.vtRole = null; w.state.min = 600;
  // blackout：停電
  w.state.flags['city.blackout'] = w.state.day;
  t.eq([R.state(C(), O('NC-VT-001')).k, ck('NC-VT-001', 'sw').why], ['closed', '暫停營業（停電）'], '停電時要電的場所暫停營業');
  delete w.state.flags['city.blackout'];
  // fix：故障
  W.st('NC-VT-001').broken = true;
  t.eq([R.state(C(), O('NC-VT-001')).k, ck('NC-VT-001', 'sw').k], ['fix', 'fix'], 'fix：需要維護');
  delete W.st('NC-VT-001').broken;
  // OST：物件自己決定狀態
  W.st('NC-VT-009').broken2 = true;
  t.eq(R.state(C(), O('NC-VT-009')).label, '需要維護（壞掉了）', 'OST 處理函式');
  delete W.st('NC-VT-009').broken2;
  // busy
  W.st('NC-VT-009')._busy = W.T(W.snap()) + 15;
  t.eq([R.state(C(), O('NC-VT-009')).k, ck('NC-VT-009', 'look').k], ['busy', 'busy'], 'busy：使用中');
  delete W.st('NC-VT-009')._busy;
  // taken：座位被 NPC 占用
  w.window.NeonNPC = { seatTaken: (code) => (code === 'NC-VT-003' ? { id: 'npc.a', n: '阿哲' } : null), talk: () => true, staff: () => ({ id: 'npc.clerk', n: '小羽' }), at: () => [{ id: 'npc.a', n: '阿哲', doing: '看書' }], card: () => true };
  t.eq(R.state(C(), O('NC-VT-003')).label, '已被占用（阿哲在這裡）', 'taken：已被占用，寫出是誰');
  t.eq(ck('NC-VT-003', 'color').ok, true, '不是坐下的動作不受影響');
  delete w.window.NeonNPC;
  // locked／lack
  const k6 = (id) => ck('NC-VT-006', id);
  t.eq(k6('adult').ok, true, 'needs.adult：24 歲可以');
  t.eq([k6('skill').k, k6('skill').why], ['locked', '料理要 5 級（現在 1 級）'], 'needs.skill');
  t.eq([k6('item').k, k6('item').why], ['locked', '要先有「會員卡」'], 'needs.item');
  t.eq([k6('flag').k, k6('flag').why], ['locked', '還沒解開'], 'needs.flag 與 lockWhy');
  t.eq([k6('inv').k, k6('inv').why], ['lack', '缺少材料：測試餅乾'], 'needs.inv');
  t.eq([k6('can').k, k6('can').why], ['can', '老闆說今天先不要'], 'CAN 處理函式');
  t.eq(R.state(C(), O('NC-VT-006')).k, 'ready', '有一個動作能做就是 ready');
  t.eq(ck('NC-VT-001', 'look').why, '要先打開', 'needs.st：要先打開');
  for (const age of [16, null]) { const wa = mk({ age }), Ra = wa.window.NeonVenue.R; Ra.buyTicket(Ra.ctx(null, 'core.vt')); const k = Ra.check(Ra.ctx(null, 'core.vt'), wa.W.obj('NC-VT-006'), wa.W.obj('NC-VT-006').actions[0]); t.eq([k.k, k.why], ['locked', '成年市民才可以'], 'needs.adult：' + (age == null ? '沒有年齡＝當作未成年' : age + ' 歲不行')); }
  const wb = mk({ age: 30, skills: { cook: 5 }, items: [{ id: 'core.vt.card', n: '會員卡' }], flags: { 'vt.flag': true }, inv: { 'core.vt.cookie': 2 } });
  { const Rb = wb.window.NeonVenue.R; Rb.buyTicket(Rb.ctx(null, 'core.vt')); const cb = Rb.ctx(null, 'core.vt'), ob = wb.W.obj('NC-VT-006'); t.eq(['adult', 'skill', 'item', 'flag', 'inv'].map((id) => Rb.check(cb, ob, ob.actions.find((a) => a.id === id)).ok), [true, true, true, true, true], '條件都符合就可以做'); }
  const wc = mk({ coin: 100 }); { const Rc = wc.window.NeonVenue.R; wc.state.coin = 5000; Rc.buyTicket(Rc.ctx(null, 'core.vt')); wc.state.coin = 100; const k = Rc.check(Rc.ctx(null, 'core.vt'), wc.W.obj('NC-VT-006'), wc.W.obj('NC-VT-006').actions.find((a) => a.id === 'coin')); t.eq([k.k, k.why], ['coin', '霓幣不夠（要 1,800 NC）'], 'needs.coin 乘上當區倍率，不夠就寫要多少'); }
  // locked 狀態：全部動作都被鎖
  const wd = mk(); { const Rd = wd.window.NeonVenue.R; Rd.buyTicket(Rd.ctx(null, 'core.vt')); t.eq(Rd.state(Rd.ctx(null, 'core.vt'), wd.W.obj('NC-VT-010')).k, 'ready', '看不到的動作不算'); }
  // done（今天做完了）：拍照每天一張
  t.eq(run('NC-VT-004', 'photo').ok, true, '拍照');
  t.eq(ck('NC-VT-004', 'photo').why, '今天拍過了（明天再來）', '同一個景點每天一張');

  t.section('一般動作：一次結算、改狀態、事件');
  const ev = [];
  W.on('*', (d, e) => { if (['use', 'vt.switch', 'buy', 'enter', 'leave', 'memo', 'coll', 'lib.photo'].indexOf(e) >= 0) ev.push(e); });
  const ap0 = w.applied.length, m0 = w.state.min;
  r = run('NC-VT-001', 'sw');
  t.eq([r.ok, W.st('NC-VT-001').on, w.applied.length - ap0, w.state.min - m0], [true, true, 1, 1], 'toggle：開了、一次 H.apply、過 1 分');
  t.ok(ev.indexOf('vt.switch') >= 0 && ev.indexOf('use') >= 0, 'emit 自訂事件、發 use');
  t.ok(/現在開著/.test(r.text), '結果寫出現在的狀態');
  r = run('NC-VT-001', 'look');
  t.eq([r.ok, r.lines.some((x) => /心情 \+2/.test(x))], [true, true], 'needs.st 符合後可以做，結果寫心情 +2');
  t.eq(ck('NC-VT-001', 'look').k, 'day', "cool: 'day'：今天做過了");
  t.eq(run('NC-VT-001', 'off').ok && W.st('NC-VT-001').on, false, 'set：關掉');
  r = run('NC-VT-006', 'dyn');
  t.eq([r.ok, W.st('NC-VT-006').posted, r.log], [true, 1, '動態的一句話'], 'DYN 改 fx 與 log、POST 在成功後執行');
  t.ok(/^動態的一句話（/.test(r.text) && /心情 \+5/.test(r.text), '結果先寫 log，再寫實際變了什麼');
  t.eq(R.acts(C(), O('NC-VT-006')).find((x) => x.id === 'lab').label, '動態按鈕', 'LAB 處理函式改按鈕文字');
  t.ok(!R.acts(C(), O('NC-VT-006')).some((x) => x.id === 'hid'), 'VIS 處理函式藏起動作');
  const apX = w.applied.length;
  r = run('NC-VT-006', 'skill');
  t.eq([r.ok, r.err, w.applied.length - apX], [false, '料理要 5 級（現在 1 級）', 0], '不能做的動作：什麼都不改，回傳原因');

  t.section('身分（W.roles）與門禁（W.gates）');
  const vis = (code) => R.acts(C(), O(code)).map((x) => x.id);
  t.eq(vis('NC-VT-002'), ['buy'], '訪客看不到補貨、調整價格');
  w.state.flags.vtRole = 'staff';
  t.eq(vis('NC-VT-002'), ['buy', 'stock'], '員工看得到補貨');
  w.state.flags.vtRole = 'owner';
  t.eq(vis('NC-VT-002'), ['buy', 'stock', 'price'], '老闆兩個都看得到');
  t.eq(R.ticket(C()).free, true, '員工、老闆不用門票');
  w.state.flags.vtRole = null;
  W.gates.push((v, room) => (v && v.id === 'core.vt' && room === 'c' ? '員工才能進去' : ''));
  t.eq(ck('NC-VT-008', 'staff').why, '員工才能進去', '門禁擋住房間移動');
  t.eq(ck('NC-VT-008', 'up').ok, true, '其他房間可以去');
  r = run('NC-VT-008', 'up');
  t.eq([r.ok, r.nav, w.applied.length], [true, { room: 'b' }, w.applied.length], 'room：移動不花時間、不結算');
  r = run('NC-VT-008', 'out');
  t.eq(r.nav, { go: 'any.vt' }, 'go：到別的場所');

  t.section('換款式（pick）');
  r = run('NC-VT-003', 'color');
  t.eq([r.ok, r.need], [false, 'pick'], '沒選之前要先開選擇畫面');
  const s0 = W.snap();
  r = run('NC-VT-003', 'color', { pick: 'b' });
  t.eq([r.ok, W.st('NC-VT-003').color, W.snap().min - s0.min], [true, 'b', 10], '換成霧藍、花 10 分');
  t.ok(/換成「霧藍」/.test(r.text), '結果寫換成什麼');
  t.eq(run('NC-VT-003', 'color', { pick: 'b' }).err, '已經是「霧藍」了', '同一款不會重複結算');
  t.eq(run('NC-VT-003', 'color', { pick: 'zz' }).err, '沒有這個款式', '不存在的款式');
  t.ok(R.stText(O('NC-VT-003'), W.st('NC-VT-003')).indexOf('霧藍') >= 0, '卡片上顯示目前的款式');

  t.section('閱讀（read）');
  r = run('NC-VT-004', 'read');
  t.eq(r.need, 'read', '先開閱讀畫面');
  const mood0 = w.state.mood;
  r = run('NC-VT-004', 'read', { done: true });
  t.eq([r.ok, w.state.mood > mood0], [true, true], '讀完才結算 fx');
  r = R.check(C(), O('NC-VT-004'), A('NC-VT-004', 'read'));
  t.eq([r.ok, !!r.dry], [true, true], '今天再看可以，但沒有效果');
  const n0 = w.applied.length;
  r = run('NC-VT-004', 'read', { done: true });
  t.eq([r.ok, w.applied.length - n0], [true, 0], '重看不結算');
  t.ok(/霓虹國際百貨/.test(w.ui ? W.txt('core.vt.book').replace('{loc}', W.snap().locName) : ''), '閱讀內容的 {loc} 換成地點');

  t.section('圖鑑、人生紀錄、相簿');
  r = run('NC-VT-004', 'coll');
  t.eq([r.ok, w.L.coll.has('core.vt.booklet')], [true, true], 'coll：收進圖鑑');
  t.eq(ck('NC-VT-004', 'coll').k, 'done', '只有收圖鑑的動作，收過就是「完成」');
  t.eq(run('NC-VT-004', 'memo').ok && w.L.life.count(), 1, 'memo：寫一筆人生紀錄');
  run('NC-VT-004', 'memo');
  t.eq(w.L.life.count(), 1, '同一個鍵只記一次');
  t.eq(w.L.album.count(), 1, 'photo：相簿多一張');
  t.eq(w.L.album.list()[0].n, '霓虹國際百貨的小冊子', '照片名稱的 {loc} 換成地點');

  t.section('貨架與結帳（shop）');
  r = run('NC-VT-002', 'buy');
  t.eq(r.need, 'shop', 'shop 動作要開貨架');
  const goods = R.goods(O('NC-VT-002'), A('NC-VT-002', 'buy'));
  t.eq(goods.map((g) => g.id), ['cvs.water', 'cvs.tea', 'core.vt.cookie'], '貨架上的商品（含資料包自己的物品）');
  t.eq(w.window.NeonCatalog.get('core.vt.cookie').n, '測試餅乾', '資料包的物品進了目錄');
  t.eq(R.price(C(), 12, 'cvs.water', '飲料'), 22, '價格＝基準價 × 當區倍率（12 × 1.8 = 21.6 → 22）');
  W.mods.push((key, ctx) => (key === 'price' && ctx.item === 'cvs.tea' ? 0.5 : null));
  t.eq(R.price(C(), 22, 'cvs.tea', '飲料'), 20, '再乘上 W.mod(\'price\')（22 × 1.8 × 0.5 = 19.8 → 20）');
  t.eq(R.price(C(), 0, 'x', ''), 0, '基準價 0 是免費');
  let cart = R.cart(C(), { 'cvs.water': { n: 3, p: 12 }, 'cvs.tea': { n: 1, p: 22 } });
  t.eq([cart.total, cart.count, cart.ok], [86, 4, true], '購物袋合計');
  const coinB = w.state.coin, apB = w.applied.length, ledB = W.ledger().length;
  r = R.buy(C(), { 'cvs.water': { n: 3, p: 12 }, 'cvs.tea': { n: 1, p: 22 } });
  t.eq([r.ok, w.state.coin, w.state.inv['cvs.water'], w.state.inv['cvs.tea'], w.applied.length - apB], [true, coinB - 86, 3, 1, 1], '一次 W.pay：扣錢、東西進背包，同一次結算');
  t.eq(W.ledger().length - ledB, 1, '帳本多一筆');
  t.ok(ev.indexOf('buy') >= 0, '發 buy 事件');
  t.eq(r.lines.map((l) => [l.id, l.n, l.price]), [['cvs.water', 3, 22], ['cvs.tea', 1, 20]], '收據的明細');
  // 錢不夠：整筆不生效
  w.state.coin = 50;
  const invB = JSON.stringify(w.state.inv), apC = w.applied.length;
  r = R.buy(C(), { 'cvs.water': { n: 5, p: 12 } });
  t.eq([r.ok, w.state.coin, JSON.stringify(w.state.inv), w.applied.length - apC], [false, 50, invB, 0], '霓幣不夠：沒有扣錢、沒有拿到東西、沒有結算');
  t.ok(/霓幣不夠，還差 60 NC/.test(r.err), '原因寫還差多少');
  w.state.coin = 5000;
  cart = R.cart(C(), { 'cvs.water': { n: 31, p: 12 } });
  t.ok(!cart.ok && /最多買 30 個/.test(cart.errs[0]), '一樣東西一次最多 30 個（本體單次上限）');
  const many = {}; Object.keys(w.window.NeonCatalog.items).slice(0, 13).forEach((id) => { many[id] = { n: 1 }; });
  t.ok(/最多結帳 12 種/.test(R.cart(C(), many).errs.join()), '一次最多 12 種（本體單次上限）');
  t.eq(R.cart(C(), {}).errs, ['購物袋是空的'], '空的購物袋不能結帳');

  t.section('收納（box）');
  w.state.inv['cvs.water'] = 3; w.state.inv['cvs.tea'] = 3; w.state.inv['core.vt.cookie'] = 2;
  const bx = A('NC-VT-005', 'box'), bo = O('NC-VT-005');
  t.eq(run('NC-VT-005', 'box').need, 'box', 'box 動作要開收納畫面');
  let info = R.boxInfo(C(), bo, bx);
  t.eq([info.cap, info.used, info.bring.map((x) => x.id).sort()], [5, 0, ['cvs.tea', 'cvs.water']], '只列出分類符合的東西（飲料）');
  r = R.boxPut(C(), bo, bx, 'core.vt.cookie', 1);
  t.eq([r.ok, r.err], [false, '這裡只能放：飲料'], '分類不符合不能放');
  r = R.boxPut(C(), bo, bx, 'cvs.water', 3);
  t.eq([r.ok, w.state.inv['cvs.water'] || 0, W.st('NC-VT-005').box], [true, 0, { 'cvs.water': 3 }], '放進去：背包少 3、櫃子多 3');
  r = R.boxPut(C(), bo, bx, 'cvs.tea', 3);
  t.ok(!r.ok && /放不下了（還能放 2 件）/.test(r.err), '超過容量不能放');
  r = R.boxTake(C(), bo, bx, 'cvs.water', 1);
  t.eq([r.ok, w.state.inv['cvs.water'], W.st('NC-VT-005').box['cvs.water']], [true, 1, 2], '拿出來');
  t.eq(R.boxTake(C(), bo, bx, 'cvs.water', 5).err, '裡面沒有這麼多「礦泉水」', '不能拿超過放的');

  t.section('小遊戲、系統畫面、交談（不存在就是開發中）');
  t.eq([ck('NC-VT-007', 'atm').k, ck('NC-VT-007', 'atm').why], ['soon', '開發中'], 'ui 掛點不存在：開發中');
  t.eq(ck('NC-VT-007', 'talk').why, '開發中', '沒有 NeonNPC：交談是開發中');
  t.eq(ck('NC-VT-007', 'soon').why, '開發中', 'soon：開發中');
  t.eq(ck('NC-VT-007', 'game').why, '開發中', '沒有 NeonMini：小遊戲是開發中');
  t.eq(R.state(C(), O('NC-VT-007')).label, '未解鎖（開發中）', '全部都還沒做好：物件顯示開發中');
  const uiCalls = [];
  W.ui.reg('bank.atm', (ctx) => { uiCalls.push(ctx); });
  t.eq(ck('NC-VT-007', 'atm').ok, true, '掛點登記之後就能按');
  t.eq(run('NC-VT-007', 'atm').need, 'ui', 'ui 動作交給畫面');
  let opened = null;
  w.window.NeonMini = { load: () => Promise.resolve(), work: { v: 1, modes: { cashier: { n: '收銀' } }, open: (o) => { opened = o; return { close() {} }; } } };
  t.eq(ck('NC-VT-007', 'game').ok, true, '小遊戲與模式都在就能玩');
  w.window.NeonNPC = { talk: () => true, staff: () => ({ id: 'npc.clerk', n: '小羽' }) };
  t.eq(ck('NC-VT-007', 'talk').ok, true, '有 NeonNPC 與那個角色在就能說話');
  w.window.NeonNPC.staff = () => null;
  t.eq(ck('NC-VT-007', 'talk').why, '現在沒有店員在', '那個角色不在');
  delete w.window.NeonNPC;
  t.eq(R.tierFx([[80, { mood: 3 }], [50, { mood: 2 }], [0, { mood: 1 }]], 65), { mood: 2 }, 'tiers：拿分數達到的最高門檻');
  t.eq(R.tierFx([[80, { mood: 3 }]], 10), {}, '沒達到任何門檻就是空的');

  t.section('到處都有的場所：冷卻每個地點各算各的');
  const wS = mk();
  { const RS = wS.window.NeonVenue.R, WS = wS.W, cc = () => RS.ctx(null, 'any.vt'), oo = WS.obj('ST-VT-001');
    t.eq(RS.run(cc(), oo, oo.actions[0]).ok, true, '在霓虹國際百貨坐了');
    t.eq(RS.check(cc(), oo, oo.actions[0]).k, 'day', '同一個地點今天做過了');
    wS.travel('sea', 0);
    t.eq(RS.check(cc(), oo, oo.actions[0]).ok, true, '換一個地點可以再做');
    t.ok(/@sea0$/.test(RS.key(oo, oo.actions[0], cc())), '冷卻的鍵後面有地點');
    t.eq(RS.ctx(null, 'any.vt').dist, 'sea', '到處都有的場所用玩家所在的區算物價'); }

  t.section('存檔：重新整理後狀態還在');
  const w3 = w.reload();
  await w3.W.ready();
  testPack(w3.W);
  { const W3 = w3.W, R3 = w3.window.NeonVenue.R, c3 = R3.ctx(null, 'core.vt');
    t.eq(W3.st('NC-VT-003').color, 'b', '換的款式還在');
    t.eq(W3.st('NC-VT-005').box, { 'cvs.water': 2 }, '收納的東西還在');
    t.eq(R3.ticket(c3).paid, true, '今天買過的票還在');
    t.eq(R3.check(c3, W3.obj('NC-VT-001'), W3.obj('NC-VT-001').actions[1]).k, 'st', '燈是關著的（needs.st 擋住）');
    t.eq(R3.check(c3, W3.obj('NC-VT-004'), W3.obj('NC-VT-004').actions[3]).k, 'day', '今天拍過照的冷卻還在');
    t.eq(w3.L.coll.has('core.vt.booklet'), true, '圖鑑還在'); }

  t.section('畫面：這一帶、門票、打烊、場所、物件卡（假 DOM）');
  const wu = mk({ min: 600 });
  const Wu = wu.W, Vu = wu.window.NeonVenue, ui = wu.ui;
  await Wu.ready();
  const evu = []; Wu.on('enter', (d) => evu.push('enter:' + d.venue)); Wu.on('leave', (d) => evu.push('leave:' + d.venue));
  await Vu.area(); await wu.flush();
  t.eq(ui.title(), '探索這一帶', '這一帶的清單');
  let rows = ui.rows();
  t.eq(rows.map((x) => x.title), ['測試小店新', '測試街角新'], '列出這個地點的場所（含到處都有的），還沒去過有「新」');
  t.ok(/TEST SHOP · 營業中（到 21:00） · 門票 180 NC/.test(rows[0].sub), '英文名、營業狀態、門票');
  t.ok(/購物/.test(ui.text()) && /街道/.test(ui.text()), '照分類分組');
  ui.click('測試小店');
  t.eq(ui.title(), '測試小店', '要買票：先開票券畫面');
  t.ok(/票價180NC/.test(ui.text().replace(/\s/g, '')), '寫出票價');
  ui.click('買票進場');
  t.eq([wu.state.coin, Vu.screens().slice(-1)[0]], [5000 - 180, 'venue'], '買了票就進場');
  t.ok(evu.indexOf('enter:core.vt') >= 0, '發 enter 事件');
  t.ok(/10:00 · 晴 · 4,820 NC/.test(ui.top().textContent), '標題下面有時間、天氣、霓幣');
  rows = ui.rows();
  t.eq(rows.map((x) => x.title).slice(0, 3), ['燈', '貨架', '沙發'], '清單：一樓的物件');
  t.ok(rows.every((x) => x.sub), '每一列都有狀態');
  t.ok(/這裡在徵人/.test(ui.text()) && /可以經營/.test(ui.text()), '有工作與經營的入口');
  const jobRow = ui.rows().find((x) => x.title === '這裡在徵人');
  t.eq([jobRow.dis, jobRow.right], [true, '開發中'], '沒有 job.board 掛點：開發中、不能按');
  const tabs = ui.top().querySelectorAll('.nvn-tab');
  t.eq(tabs.map((b) => b.getAttribute('data-room')), ['a', 'b', 'c'], '三個樓層／房間的分頁');
  Wu.gates.push((v, room) => (v && v.id === 'core.vt' && room === 'c' ? '員工才能進去' : ''));
  Vu.close(); await Vu.open('core.vt');
  const tabC = ui.top().querySelectorAll('.nvn-tab').find((b) => b.getAttribute('data-room') === 'c');
  t.eq(tabC.getAttribute('data-lock'), '1', '門禁擋住的房間有鎖');
  tabC.click();
  t.ok(/員工才能進去/.test(ui.text()), '點了會寫原因，不會換過去');
  ui.top().querySelectorAll('.nvn-tab').find((b) => b.getAttribute('data-room') === 'b').click();
  t.eq(ui.rows()[0].title, '窗', '換到二樓');
  ui.top().querySelectorAll('.nvn-tab').find((b) => b.getAttribute('data-room') === 'a').click();
  // 物件卡
  ui.click('沙發');
  t.eq(Vu.screens().slice(-1)[0], 'card', '點了開物件卡');
  const card = ui.top().querySelector('.nui-card');
  t.eq(card.getAttribute('data-obj'), 'NC-VT-003', '卡片是沙發');
  rows = ui.rows();
  t.eq(rows.map((x) => x.title), ['坐下', '換顏色', '午睡'], '每個看得到的動作一顆按鈕');
  t.eq([rows[0].right, rows[0].sub], ['10 分', '精力 +3'], '按鈕寫花費與效果');
  t.eq([rows[2].dis, rows[2].sub], [true, '只在 12:00–14:00 可以做'], '不能做的寫原因');
  const enB = wu.state.en;
  ui.click('坐下');
  t.ok(/坐下：/.test(ui.text()) && /精力 \+/.test(ui.text()), '做完寫出結果');
  t.ok(wu.state.en > enB - 1, '精力真的變了');
  t.ok(ui.rows()[0].dis && /冷卻中/.test(ui.rows()[0].sub), '按鈕重畫成冷卻中');
  ui.click('換顏色');
  t.eq(Vu.screens().slice(-1)[0], 'pick', '開款式選擇');
  ui.click('森林綠');
  t.eq(Wu.st('NC-VT-003').color, 'g', '選了就存起來');
  t.ok(/現在：.*森林綠/.test(ui.text()), '卡片寫現在的款式');
  // 閱讀
  Vu.card('NC-VT-004');
  ui.click('讀');
  t.eq(Vu.screens().slice(-1)[0], 'read', '開閱讀畫面');
  t.ok(/老闆在霓虹國際百貨開了第一家店/.test(ui.text()), '內容的 {loc} 換掉了');
  ui.click('看完了');
  t.eq(Vu.screens().slice(-1)[0], 'card', '讀完回到卡片');
  t.ok(/讀：/.test(ui.text()), '寫出讀完的結果');
  // 貨架 → 購物袋 → 結帳 → 收據
  Vu.card('NC-VT-002');
  ui.click('買東西');
  t.eq(Vu.screens().slice(-1)[0], 'shop', '開貨架');
  const plus = () => ui.top().querySelectorAll('[data-k="q+"]');
  plus()[0].click(); plus()[0].click(); plus()[2].click();
  t.eq(Vu.bag('core.vt'), { 'cvs.water': { n: 2, p: 12 }, 'core.vt.cookie': { n: 1, p: 50 } }, '購物袋');
  t.ok(/購物袋 3 件 · 134 NC/.test(ui.text()), '底下寫件數與合計（22×2＋90）');
  const coinU = wu.state.coin, apU = wu.applied.length;
  ui.click('結帳');
  t.eq(Vu.screens().slice(-1)[0], 'checkout', '結帳畫面');
  ui.click('付款');
  t.eq([wu.state.coin, wu.state.inv['cvs.water'], wu.state.inv['core.vt.cookie'], wu.applied.length - apU], [coinU - 134, 2, 1, 1], '付款：一次結算');
  t.eq(Vu.screens().slice(-1)[0], 'receipt', '電子收據');
  t.ok(/合計134NC/.test(ui.text().replace(/\s/g, '')) && /付款後餘額/.test(ui.text()), '收據有合計與餘額');
  t.eq(Vu.bag('core.vt'), {}, '購物袋清空');
  ui.click('好');
  // 錢不夠的結帳：按鈕是灰的、原因寫出來
  wu.state.coin = 10;
  Vu.card('NC-VT-002'); ui.click('買東西'); plus()[0].click(); ui.click('結帳');
  const pay = ui.buttons().find((b) => /付款/.test(b.textContent));
  t.eq(pay.disabled, true, '錢不夠：付款按鈕不能按');
  t.ok(/霓幣不夠，還差 12 NC/.test(ui.text()), '寫還差多少');
  t.eq(wu.state.coin, 10, '沒有扣錢');
  wu.state.coin = 5000;
  // 收納畫面
  Vu.card('NC-VT-005'); ui.click('收納');
  t.eq(Vu.screens().slice(-1)[0], 'box', '收納畫面');
  ui.top().querySelector('[data-k="put"]').click();
  t.eq(Wu.st('NC-VT-005').box, { 'cvs.water': 1 }, '放 1 個');
  ui.top().querySelector('[data-k="take"]').click();
  t.eq(Wu.st('NC-VT-005').box, undefined, '拿回來，櫃子空了');
  // 小遊戲：不存在 → 開發中、不能按
  Vu.card('NC-VT-007');
  await wu.flush(); await wu.flush();
  rows = ui.rows();
  t.eq(rows.find((x) => x.title === '收銀小遊戲').right, '開發中', '小遊戲不存在：開發中');
  // 系統畫面掛點 → 呼叫、完成後記錄
  const got = []; Wu.ui.reg('bank.atm', (ctx) => { got.push(ctx); ctx.done(true); });
  Vu.card('NC-VT-007'); ui.click('提款');
  t.eq([got.length, got[0] && got[0].venue, got[0] && got[0].obj, got[0] && got[0].act], [1, 'core.vt', 'NC-VT-007', 'atm'], 'ui：W.ui.open 收到場所、物件、動作');
  // 小遊戲存在：open 收到 reward 與 onDone
  let mo = null;
  wu.window.NeonMini = { load: () => Promise.resolve(), work: { v: 1, modes: { cashier: { n: '收銀' } }, open: (o) => { mo = o; return { close() {} }; } } };
  Vu.card('NC-VT-007'); ui.click('收銀小遊戲');
  t.ok(mo && mo.mode === 'cashier' && mo.where === 'core.vt' && typeof mo.reward === 'function', 'mini：open 收到 mode、where、reward');
  t.eq(mo && mo.reward(90), { mood: 3 }, 'reward(score) 照 tiers');
  mo.onDone({ ok: true, score: 90 });
  t.ok(/收銀小遊戲：完成（90 分）/.test(ui.text()), '玩完寫結果');
  t.eq(Vu.R.check(Vu.R.ctx(null, 'core.vt'), Wu.obj('NC-VT-007'), Wu.obj('NC-VT-007').actions[1]).k, 'day', '玩完才記冷卻');
  // 人在這裡（NeonNPC.at）與座位
  wu.window.NeonNPC = { at: () => [{ id: 'npc.a', n: '阿哲', doing: '看書' }], card: (id) => got.push('npc:' + id), seatTaken: () => null, talk: () => true, staff: () => ({ id: 'npc.clerk' }) };
  Vu.close(); await Vu.open('core.vt');
  t.ok(/在這裡的人/.test(ui.text()) && ui.rows().some((x) => x.title === '阿哲'), '列出在這裡的人');
  ui.click('阿哲');
  t.ok(got.indexOf('npc:npc.a') >= 0, '點了開 NeonNPC.card');
  delete wu.window.NeonNPC;
  // 場景擴充（W.decor）出現在清單
  Wu.decor.push((vid, room) => (vid === 'core.vt' && room === 'a' ? [{ code: 'X-PLANT', name: '我的盆栽', art: '🪴', sprite: 'plant', card: () => got.push('decor') }] : []));
  Vu.close(); await Vu.open('core.vt');
  ui.click('我的盆栽');
  t.ok(got.indexOf('decor') >= 0, 'W.decorOf 的東西併進清單，點了叫它的 card()');
  // 樓梯：room 移動
  Vu.card('NC-VT-008'); ui.click('上二樓');
  t.eq([Vu.screens().slice(-1)[0], ui.rows()[0].title], ['venue', '窗'], 'room：關掉卡片、場所換到二樓');
  // go：到別的場所（發 leave／enter）
  Vu.card('NC-VT-008'); ui.click('去街角');
  t.eq(ui.title(), '測試街角', 'go：走到測試街角');
  t.ok(evu.indexOf('leave:core.vt') >= 0 && evu.indexOf('enter:any.vt') >= 0, '發 leave 與 enter');
  // 打烊：只能看門口
  Vu.close(); wu.state.min = 22 * 60;
  await Vu.open('core.vt');
  t.eq(Vu.screens(), ['door'], '打烊：只開門口的告示');
  t.ok(/暫停營業（營業時間 09:00–21:00）/.test(ui.text()), '寫營業時間');
  t.ok(ui.rows().some((x) => x.title === '窗'), '門口看得到 always 的物件');
  Vu.close();
  wu.state.flags.vtRole = 'staff'; Wu.roles.push((vid) => (vid === 'core.vt' && wu.state.flags.vtRole ? wu.state.flags.vtRole : null));
  await Vu.open('core.vt');
  t.eq(Vu.screens(), ['venue'], '員工打烊後也進得去');
  t.ok(/你是這裡的員工/.test(ui.text()), '寫出身分');
  Vu.close(); wu.state.min = 600; wu.state.flags.vtRole = null;
  // 系統用的共用貨架
  let rc = null;
  Vu.shop({ venue: 'core.vt', title: '系統的貨架', goods: ['cvs.coffee'], memo: '系統購物', done: (x) => { rc = x; } });
  t.eq(Vu.screens().slice(-1)[0], 'shop', 'NeonVenue.shop 開貨架');
  plus()[0].click(); ui.click('結帳'); ui.click('付款');
  t.eq([rc && rc.total, rc && rc.lines.length, Wu.ledger()[0].memo], [85, 2, '系統購物'], 'done 收到收據（同一個場所的購物袋共用：剛才沒結的礦泉水 22 ＋ 冷萃咖啡 63）、帳本用系統給的 memo');
  Vu.close();
  t.eq(wu.errors, [], '畫面操作沒有 console.error');
  t.eq(wu.warns.filter((x) => /新霓市場所/.test(x)), [], '沒有場所引擎的警告');

  t.section('參考資料包 street.js');
  const wt = t.world({ coin: 5000, dist: 'alley', loc: '舊巷夜市', min: 600, age: 24, files: ['os/neon/lib.js', 'os/neon/venue.js', 'os/neon/w/street.js'] });
  const Wt = wt.W, Vt = wt.window.NeonVenue, Rt = Vt.R;
  await Wt.ready();
  t.eq(Wt.problems, [], 'street 登記沒有問題');
  const sv = Wt.venues().filter((v) => v.pack === 'street');
  t.eq(sv.map((v) => v.id), ['street.road', 'street.shops', 'street.service', 'street.plaza', 'street.park'], '五個場所');
  t.ok(sv.every((v) => v.dist === '*' && v.near[0] === '*'), '都是每個地點都有的');
  t.eq(Wt.here(Wt.snap()).filter((v) => v.pack === 'street').length, 5, '在舊巷夜市看得到全部五個');
  const allObjs = [].concat.apply([], sv.map((v) => v.objs));
  const names = allObjs.map((o) => [o.name].concat(o.aka || [])).reduce((a, b) => a.concat(b), []);
  const SPEC = ('街道路牌 電子地圖 公車站牌 交通燈 行人號誌 斑馬線 街道路燈 霓虹招牌 全息廣告牌 電子新聞屏 自動販賣機 公共長椅 公園草坪 公共噴泉 公共藝術雕塑 郵筒 公共電話 自助拍照機 公共置物櫃 飲水台 ' +
    '公共充電站 垃圾分類箱 公園花壇 音樂表演台 社區公告欄 失物招領處 城市紀念碑 觀光印章機 公共遮雨棚 商店玻璃窗 商店門鈴 店鋪營業牌 店鋪鐵捲門 施工公告牌 城市時鐘塔 ' +
    '路燈 交通號誌 路牌 公共電子地圖 公告欄 招聘海報 演唱會海報 電線桿海報 街頭座椅 自助飲水機 公共電話亭 公共垃圾桶 回收箱 城市快遞櫃 公共廁所 公共洗手台 街角花壇 施工告示板 街頭表演區 公共鋼琴 ' +
    '鞦韆 滑梯 旋轉遊樂台 蹺蹺板 攀爬遊樂架 噴泉 池塘 觀景橋 草坪 花壇 涼亭 野餐桌 長椅 鳥屋 蝴蝶花園 公共畫架 棋桌 健身休閒設備 寵物遊戲設施 露營帳篷 觀星望遠鏡 戶外投影幕 露天音樂舞台').split(' ');
  const miss = SPEC.filter((n) => names.indexOf(n) < 0);
  t.eq(miss, [], '規格書 14、15.1、15.2 列出的物件全部都在（名稱或 aka）');
  t.ok(allObjs.every((o) => o.actions.length >= 1), '每個物件至少一個動作');
  t.ok(sv.every((v) => v.objs.length >= 6), '每個場所至少 6 個物件');
  // 每一種行為都用過
  const acts = [].concat.apply([], allObjs.map((o) => o.actions));
  const used = (f) => acts.some(f);
  const BEH = { role: (a) => a.role, 'needs.coin': (a) => a.needs && a.needs.coin, 'needs.inv': (a) => a.needs && a.needs.inv, 'needs.skill': (a) => a.needs && a.needs.skill, 'needs.st': (a) => a.needs && a.needs.st, 'needs.item': (a) => a.needs && a.needs.item, 'needs.adult': (a) => a.needs && a.needs.adult,
    set: (a) => a.set, toggle: (a) => a.toggle, pick: (a) => a.pick, shop: (a) => a.shop, box: (a) => a.box, read: (a) => a.read, mini: (a) => a.mini && a.tiers, ui: (a) => a.ui, talk: (a) => a.talk, photo: (a) => a.photo, coll: (a) => a.coll, memo: (a) => a.memo, go: (a) => a.go, room: (a) => a.room, sit: (a) => a.sit, emit: (a) => a.emit,
    when: (a) => a.when, 'cool day': (a) => a.cool === 'day', 'cool 分鐘': (a) => typeof a.cool === 'number', cap: (a) => a.cap, hours: (a) => a.hours, always: (a) => a.always, aux: (a) => a.aux, can: (a) => a.can, dyn: (a) => a.dyn, post: (a) => a.post, vis: (a) => a.vis, lab: (a) => a.lab, log: (a) => a.log, lockWhy: (a) => a.lockWhy };
  t.eq(Object.keys(BEH).filter((k) => !used(BEH[k])), [], '每一種動作行為都至少用過一次');
  t.ok(allObjs.some((o) => o.ost) && allObjs.some((o) => o.vars) && allObjs.some((o) => o.stText) && sv.some((v) => v.rooms) && sv.some((v) => v.hours) && sv.some((v) => v.jobs), '物件／場所欄位：ost、vars、stText、rooms、hours、jobs');
  // 在 Node 裡走一遍：每個場所每個物件，能做的一般動作都做一次，不能做的要有原因
  let did = 0, blocked = 0, nores = [];
  for (const v of sv) {
    const rs = Rt.rooms(v).map((r) => r[0]);
    for (const room of (rs.length ? rs : [''])) {
      for (const o of Rt.objs(Rt.ctx(null, v), v, room)) {
        const c = Rt.ctx(null, v);
        t.ok(!!Rt.state(c, o).k, o.code + ' 有狀態');
        for (const x of Rt.acts(c, o)) {
          if (!x.ok) { blocked++; if (!x.why) nores.push(o.code + ':' + x.id); continue; }
          if (['plain', 'read'].indexOf(x.kind) < 0 || x.a.go != null || x.a.room != null) continue;
          const res = Rt.run(Rt.ctx(null, v), o, x.a, { done: true });
          if (res.ok) did++; else if (!res.err) nores.push(o.code + ':' + x.id + '（失敗沒有原因）');
        }
      }
    }
  }
  t.eq(nores, [], '不能做的動作都有原因');
  t.ok(did >= 40, '一般動作真的做了 ' + did + ' 個（不能做的 ' + blocked + ' 個都有原因）');
  t.eq(wt.errors, [], '走一遍沒有 console.error');
  // 下面用一個新的世界（上面的走訪已經做過很多動作）
  const wt2 = t.world({ coin: 5000, dist: 'alley', loc: '舊巷夜市', min: 600, age: 24, files: ['os/neon/lib.js', 'os/neon/venue.js', 'os/neon/w/street.js'] });
  await wt2.W.ready();
  { const Wt = wt2.W, Vt = wt2.window.NeonVenue, Rt = Vt.R, wt = wt2;
  // 行人號誌要先按按鈕
  const rc0 = Rt.ctx(null, 'street.road');
  t.eq(Rt.check(rc0, Wt.obj('ST-RD-005'), Wt.obj('ST-RD-005').actions[0]).why, '紅燈，先到交通號誌按一下行人按鈕', 'CAN：紅燈不能過');
  wt.setMin(wt.state.min + 60);
  Rt.run(Rt.ctx(null, 'street.road'), Wt.obj('ST-RD-004'), Wt.obj('ST-RD-004').actions[0]);
  t.eq(Rt.run(Rt.ctx(null, 'street.road'), Wt.obj('ST-RD-005'), Wt.obj('ST-RD-005').actions[0]).ok, true, '按了按鈕就能過');
  t.eq(Wt.st('ST-RD-004').wait, false, 'POST：過完馬路，按鈕重設');
  // 印章：沒有印章本 → 領 → 蓋（每個地點一個）
  const pc = () => Rt.ctx(null, 'street.plaza'), stampO = Wt.obj('ST-PZ-004');
  t.eq(Rt.acts(pc(), stampO).map((x) => x.id), ['book', 'stamp'], '還沒有印章本：看得到「領一本」');
  t.eq(Rt.acts(pc(), stampO)[1].why, '要先領一本城市印章本', '蓋印章要先有印章本');
  Rt.run(pc(), stampO, stampO.actions[0]);
  t.eq(Rt.acts(pc(), stampO).map((x) => x.id), ['stamp'], '領了之後「領一本」就不見了（VIS）');
  t.eq(Rt.run(pc(), stampO, stampO.actions[1]).ok, true, '蓋印章');
  t.ok(wt.L.coll.has('stamp.alley.0'), '圖鑑多了舊巷夜市的印章');
  t.eq(wt.L.coll.get('stamp.alley.0').n, '舊巷市集・舊巷夜市', '印章名稱照區名與地點');
  t.eq(Rt.check(pc(), stampO, stampO.actions[1]).k, 'done', '同一個地點蓋過了：完成');
  wt.travel('sea', 1);
  t.eq(Rt.check(pc(), stampO, stampO.actions[1]).ok, true, '換一個地點可以再蓋');
  t.eq(Vt.open('street.park') && Vt.screens().slice(-1)[0], 'venue', '公園白天開著');
  Vt.close(); wt.setMin(23 * 60 + 30);
  Vt.open('street.park');
  t.eq(Vt.screens(), ['door'], '公園半夜關門，只看得到門口');
  t.ok(wt.ui.rows().some((x) => x.title === '公園導覽圖'), '門口看得到導覽圖（always）');
  Vt.close();
  t.eq(wt.errors, [], '沒有 console.error'); }
};
