/* 新霓市・地鐵＋城市導航（os/neon/transit.js）的資料與規則測試——不用瀏覽器（Node vm）
   資料：六區不增不減、每區一站、站掛在白天到得了的地點、站名不撞、三條路線、行政區表跟企劃書一致、地點與位置跟本體一致、營業時間每個地點都有。
   規則：每兩站之間都有路、轉乘時間、班距與下一班、末班車、跨午夜不能出發、車資與上限、新市民折扣、一日票、月票第 30 天與第 31 天、
         近距離走路比較快、營業時間判斷（跨夜、24 小時）、搜尋不洩漏隱藏地點、今日提示只讀旗標、收藏上限、紀錄修剪、車廂事件每天一則且效果很小。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');

function boot() {
  const win = { console, Math, JSON, Object, Array, String, Number, Date, RegExp, Error, isFinite };
  win.window = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  for (const f of ['os/neon/catalog.js', 'os/neon/transit.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return win;
}
// 從本體讀出六區的位置與地點（只讀，用來比對模組抄的那一份）
function hostData() {
  const src = fs.readFileSync(path.join(ROOT, 'os/NeonCity.dc.html'), 'utf8'), out = {};
  const re = /\{ k: '(\w+)', n: '[^']+', s: '[^']+', en: '[^']+',[^\n]*?pos: \[(\d+), (\d+)\][^\n]*\n\s*locs: (\[\[.*?\]\]) \}/g;
  let m; while ((m = re.exec(src))) out[m[1]] = { pos: [Number(m[2]), Number(m[3])], locs: JSON.parse(m[4].replace(/'/g, '"')) };
  return out;
}

module.exports = async function (t) {
  const win = boot(), T = win.NeonTransit;
  t.ok(!!T && !!T.R && !!T.D, '載入 transit.js');
  if (!T) return;
  const R = T.R, D = T.D, C = D.CFG, SIX = ['core', 'alley', 'port', 'academy', 'green', 'sea'];
  const j = (v) => JSON.parse(JSON.stringify(v));
  const HOST = hostData();

  t.section('資料：六區、車站、路線');
  t.eq(j(D.DISTS).sort(), SIX.slice().sort(), '六個行政區不增不減');
  t.eq(Object.keys(D.ST).sort(), SIX.slice().sort(), '每一區剛好一個車站');
  t.eq(Object.keys(HOST).sort(), SIX.slice().sort(), '從本體讀到六區的資料');
  SIX.forEach((k) => {
    const st = D.ST[k], row = (HOST[k].locs.find((L) => L[0] === st.at) || null);
    t.ok(!!row, k + ' 的車站掛在本體真的有的地點：' + st.at);
    t.ok(row && row[1] !== '隱藏', k + ' 的車站不掛在隱藏地點');
    t.ok(/站$/.test(st.n) && st.n.length <= 8, k + ' 站名：' + st.n);
  });
  const names = SIX.map((k) => D.ST[k].n);
  t.eq(new Set(names).size, 6, '站名不重複');
  t.ok(names.every((n) => !/舊車站|零號|記憶車站|灰線/.test(n)), '站名不跟灰線舊車站、零號記憶車站相撞');
  t.ok(D.ST.green.at !== '灰線舊車站', '灰線的車站不掛在灰線舊車站');
  t.eq(D.LINES.length, 3, '三條路線');
  t.eq(new Set(D.LINES.map((L) => L.n)).size, 3, '路線名稱不重複');
  t.ok(D.LINES.every((L) => L.seg.length === L.st.length - 1 && L.seg.every((m) => m >= 3 && m <= 10)), '每一段行車 3–10 分');
  t.ok(SIX.every((k) => D.LINES.some((L) => L.st.indexOf(k) >= 0)), '每一站至少在一條路線上');
  const xferSt = SIX.filter((k) => D.LINES.filter((L) => L.st.indexOf(k) >= 0).length >= 2);
  t.eq(xferSt.sort(), ['alley', 'core', 'green', 'port'], '轉乘站：夜市口、虹光廣場、電台街、劇院前');

  t.section('資料：行政區表、位置、地點跟本體與企劃書一致');
  const GDD = { core: ['S', 1.8, '金融、企業、商業'], alley: ['B', 0.85, '生活、打工、校園'], port: ['S', 1.5, '偶像、時尚、演藝'], academy: ['A', 1.35, '科技、研究、開發'], green: ['C', 0.65, '解謎、藝術、探索'], sea: ['A', 1.25, '旅行、休閒、度假'] };
  SIX.forEach((k) => t.eq([D.DINFO[k].rank, D.DINFO[k].mult, D.DINFO[k].play], GDD[k], k + ' 的繁華度、物價倍率、核心玩法照企劃書'));
  t.ok(SIX.every((k) => win.NeonCatalog.MULT[k] === D.DINFO[k].mult), '物價倍率跟物品目錄一樣');
  SIX.forEach((k) => t.eq(j(D.POS[k]), HOST[k].pos, k + ' 的地圖位置跟本體一樣'));
  SIX.forEach((k) => t.eq(D.LOCS[k].map((L) => [L[0], L[1]]), HOST[k].locs, k + ' 的地點名稱與類型跟本體一樣'));
  const hostWalk = (a, b) => (a === b ? 20 : 30 + Math.round(Math.hypot(HOST[a].pos[0] - HOST[b].pos[0], HOST[a].pos[1] - HOST[b].pos[1]) / 12) * 5);
  t.ok(SIX.every((a) => SIX.every((b) => R.walkMin(a, b) === hostWalk(a, b))), '走路分鐘跟本體的算法一樣（36 組）');
  t.eq([R.walkMin('alley', 'alley'), R.walkMin('alley', 'core'), R.walkMin('academy', 'sea')], [20, 90, 155], '同區 20 分、舊巷到霓虹中心 90 分、瀾核到海堤 155 分');

  t.section('路線：每兩站之間都有路');
  let pairs = 0, allOk = true, maxX = 0, maxTotal = 0;
  SIX.forEach((a) => SIX.forEach((b) => {
    if (a === b) return; pairs++;
    const r = R.ride(a, b, 600);
    if (!r.ok || !r.legs.length || r.legs[0].from !== a || r.legs[r.legs.length - 1].to !== b) allOk = false;
    else { maxX = Math.max(maxX, r.xfers); maxTotal = Math.max(maxTotal, r.arr - 600); for (let i = 1; i < r.legs.length; i++) if (r.legs[i].from !== r.legs[i - 1].to || r.legs[i].line === r.legs[i - 1].line) allOk = false; }
    if (R.hops(a, b) < 1 || R.hops(a, b) !== R.hops(b, a)) allOk = false;
  }));
  t.eq(pairs, 30, '30 組起訖');
  t.ok(allOk, '30 組都找得到路，每一段頭尾相接，來回的站數一樣');
  t.ok(maxX >= 1 && maxX <= 2, '有需要轉乘的路（最多轉 ' + maxX + ' 次）');
  t.ok(maxTotal <= 45, '白天站到站最久 ' + maxTotal + ' 分');
  t.eq([R.hops('alley', 'core'), R.hops('alley', 'port'), R.hops('academy', 'sea'), R.hops('core', 'core')], [1, 2, 3, 0], '站數：舊巷→中心 1、舊巷→星港 2、瀾核→海堤 3');
  t.eq(R.ride('core', 'core', 600), { ok: false, why: 'same' }, '同一站不用搭');

  t.section('班次：營運時間、班距、下一班');
  const TT = R.termTimes();
  t.eq([TT[0], TT[TT.length - 1]], [360, 1410], '起站首班 06:00、末班 23:30');
  t.eq([R.headway(370), R.headway(420), R.headway(539), R.headway(540), R.headway(1020), R.headway(1169), R.headway(1170), R.headway(1319), R.headway(1320)], [10, 6, 6, 10, 6, 6, 10, 10, 15], '尖峰 6 分、離峰 10 分、深夜 15 分');
  t.eq([R.band(480), R.band(720), R.band(1380)], ['尖峰', '離峰', '深夜'], '時段名稱');
  let gapsOk = true; for (let i = 1; i < TT.length; i++) if (TT[i] - TT[i - 1] !== R.headway(TT[i - 1])) gapsOk = false;
  t.ok(gapsOk, '每一班的間隔都等於當時的班距');
  t.eq(R.nextDep('L1', 'alley', 'port', 480), 480, '08:00 在起站：馬上有車');
  t.eq(R.nextDep('L1', 'alley', 'port', 481), 486, '08:01 在起站：下一班 08:06（等 5 分）');
  t.eq(R.nextDep('L1', 'core', 'port', 600), 605, '中途站的時刻＝起站發車＋行車（10:00 到月台，10:05 開）');
  t.eq(R.nextDep('L1', 'core', 'alley', 600), 605, '反方向從另一頭的起站算');
  t.eq(R.nextDep('L3', 'green', 'port', 720), 729, '3 號線比時刻表晚 4 分發車：電台街往劇院前 12:09 走了，下一班 12:09＋10');
  t.eq(D.LINES.map((L) => L.off), [0, 2, 4], '三條線錯開 0、2、4 分發車（不會同時進站）');
  t.eq([R.nextDep('L2', 'academy', 'green', 360), R.nextDep('L3', 'alley', 'port', 360), R.lastDep('L2', 'academy', 'green'), R.lastDep('L3', 'alley', 'port')], [362, 364, 1412, 1414], '2、3 號線的首班 06:02／06:04、末班 23:32／23:34');
  t.eq(R.nextDep('L1', 'alley', 'port', 300), 360, '清晨 05:00：等到 06:00 的首班');
  t.eq(R.nextDep('L1', 'alley', 'alley', 600), null, '同一站沒有班次');
  t.eq(R.nextDep('L9', 'alley', 'port', 600), null, '沒有這條線');

  t.section('轉乘時間');
  const tr = R.ride('alley', 'academy', 600);   // 1 號線到虹光廣場，轉 2 號線
  t.eq(tr.legs.map((g) => g.line), ['L1', 'L2'], '舊巷→瀾核：1 號線轉 2 號線');
  t.eq([tr.legs[0].dep, tr.legs[0].arr], [600, 605], '第一段 10:00 開、10:05 到虹光廣場');
  t.eq(tr.legs[1].dep, R.nextDep('L2', 'core', 'academy', 605 + C.xfer), '第二段搭的是「到站＋走 3 分」之後最早的一班');
  t.eq([tr.legs[1].dep, tr.legs[1].wait, tr.arr], [617, 9, 622], '10:08 走到月台、等 9 分搭 10:17、10:22 到');
  t.eq([tr.wait, tr.rideMin, tr.xferMin, tr.xfers, tr.stops], [0, 10, 12, 1, 2], '等車 0、行車 10、轉乘（走 3＋等 9）12 分');
  t.eq(tr.wait + tr.rideMin + tr.xferMin, tr.arr - 600, '等車＋行車＋轉乘＝總時間');
  const dir = R.ride('alley', 'sea', 600);
  t.eq([dir.xfers, dir.legs[0].line, dir.arr - 600], [0, 'L3', 16], '有直達就不轉乘：舊巷→海堤搭 3 號線（等 4 分＋行車 12 分）');
  SIX.forEach((a) => SIX.forEach((b) => { if (a !== b) { const r = R.ride(a, b, 733); if (r.xfers && r.legs.slice(1).some((g) => g.wait < 0 || g.dep - (r.legs[r.legs.indexOf(g) - 1].arr) < C.xfer)) allOk = false; } }));
  t.ok(allOk, '任何轉乘都至少留 3 分鐘走路');

  t.section('門到門：走到車站＋搭車＋走到目的地');
  const J1 = R.journey({ a: 'alley', aAt: true, b: 'core', bAt: true, min: 481 });
  t.eq([J1.ok, J1.access, J1.egress, J1.wait, J1.total, J1.arrive, J1.hops], [true, 0, 0, 5, 10, 491, 1], '人在車站、目的地就是車站：等 5 分＋行車 5 分');
  const J2 = R.journey({ a: 'alley', aAt: false, b: 'core', bAt: false, min: 600 });
  t.eq([J2.access, J2.egress, J2.total], [20, 20, 45], '兩頭都要走：20＋搭車 5＋20＝45 分');
  t.eq(J2.total, J2.access + J2.wait + J2.ride.rideMin + J2.ride.xferMin + J2.egress, '總時間＝走路＋等車＋行車＋轉乘＋走路');
  t.ok(J2.total < R.walkMin('alley', 'core'), '跨區搭地鐵（45 分）比走路（90 分）快');
  t.eq(R.best(R.walkMin('alley', 'core'), J2), 'metro', '標成地鐵比較快');

  t.section('近距離：走路比較快');
  const near = R.journey({ a: 'alley', aAt: false, b: 'alley', bAt: false, min: 600 });
  t.eq([near.ok, near.why], [false, 'same'], '同一區沒有地鐵可搭（同一站）');
  t.eq(R.best(R.walkMin('alley', 'alley'), near), 'walk', '同一區：走路 20 分最快');
  t.eq(R.best(20, { ok: true, total: 45 }), 'walk', '走路 20 分、地鐵 45 分：選走路');
  t.eq(R.best(45, { ok: true, total: 45 }), 'walk', '一樣快：選走路（免費）');
  t.eq(R.best(90, { ok: true, total: 45 }), 'metro', '走路 90 分、地鐵 45 分：選地鐵');
  t.eq(R.best(90, { ok: false, why: 'last', total: 10 }), 'walk', '末班車走了：只能走路');
  t.ok(/走路就到/.test(R.whyText('same')), '同一區的說明');

  t.section('末班車、跨午夜');
  t.eq(R.nextDep('L1', 'alley', 'port', 1410), 1410, '23:30 還搭得到起站的末班車');
  t.eq(R.nextDep('L1', 'alley', 'port', 1411), null, '23:31 末班車已經開走');
  t.eq([R.lastDep('L1', 'core', 'port'), R.nextDep('L1', 'core', 'port', 1415), R.nextDep('L1', 'core', 'port', 1416)], [1415, 1415, null], '中途站的末班是 23:35');
  const late1 = R.journey({ a: 'alley', aAt: true, b: 'core', bAt: true, min: 1411 });
  t.eq([late1.ok, late1.why], [false, 'last'], '末班車走了：不能出發，原因是末班車');
  t.ok(/末班車/.test(R.whyText('last')) && /走/.test(R.whyText('last')) && /明天/.test(R.whyText('last')), '末班車的說明有建議走路或明天');
  const late2 = R.journey({ a: 'alley', aAt: true, b: 'core', bAt: false, min: 1410 });
  t.eq([late2.ok, late2.why, late2.arrive], [true, '', 1435], '23:30 搭末班車、出站再走 20 分，23:55 到：還來得及');
  const late3 = R.journey({ a: 'alley', aAt: true, b: 'sea', bAt: false, min: 1410 });
  t.eq([late3.ok, late3.why], [false, 'late'], '到的時候超過午夜：不能出發');
  t.ok(late3.arrive > 1440, '跨午夜的那一趟抵達時間超過 24:00（' + late3.arrive + '）');
  const late4 = R.journey({ a: 'alley', aAt: false, b: 'core', bAt: true, min: 1395 });
  t.eq([late4.ok, late4.why], [false, 'last'], '走到車站時末班車已經開走');
  const early = R.journey({ a: 'alley', aAt: true, b: 'core', bAt: true, min: 60 });
  t.eq([early.ok, early.why], [false, 'wait'], '凌晨 01:00：離首班車太久（超過一趟 240 分的上限）不讓出發');
  const xl = R.ride('academy', 'sea', 1400);
  t.ok(!xl.ok || xl.legs.every((g) => g.dep <= R.lastDep(g.line, g.from, g.to)), '深夜轉乘不會搭到已經收班的車');
  let never = true; for (let m = 0; m <= 1440; m += 7) SIX.forEach((a) => SIX.forEach((b) => { if (a === b) return; const x = R.journey({ a, aAt: m % 2 === 0, b, bAt: m % 3 === 0, min: m }); if (x.ok && (x.arrive > 1440 || x.total > 240 || x.total < 5)) never = false; }));
  t.ok(never, '整天掃一遍：可以出發的行程都在午夜前到、一趟 5–240 分');

  t.section('車資、新市民折扣');
  t.eq([R.fare(0), R.fare(1), R.fare(2), R.fare(3), R.fare(4), R.fare(5), R.fare(9)], [0, 10, 16, 22, 28, 30, 30], '坐 1 站 10 NC、每多一站 +6、最多 30 NC');
  t.ok(SIX.every((a) => SIX.every((b) => a === b || (R.fare(R.hops(a, b)) >= 10 && R.fare(R.hops(a, b)) <= 30))), '任何兩站的車資都在企劃書的 10–30 NC');
  t.eq(R.price(2, 20, null), { base: 16, pay: 16, kind: 'cash' }, '第 20 天、沒有票：付原價');
  t.eq(R.price(2, 1, null), { base: 16, pay: 13, kind: 'new' }, '第 1 天：新市民八折（16 → 13）');
  t.eq([R.price(1, 7, null).pay, R.price(1, 8, null).pay], [8, 10], '第 7 天還有折扣、第 8 天恢復原價');

  t.section('一日票、月票');
  const dp = R.passBuy('day', null, 5);
  t.eq(dp, { ok: true, cost: 50, pass: { k: 'day', from: 5, until: 5 } }, '一日票 50 NC，只有當天');
  t.eq([R.passOn(dp.pass, 5), R.passOn(dp.pass, 6), R.price(3, 5, dp.pass).pay, R.price(3, 6, dp.pass).pay], [true, false, 0, 18], '一日票當天免付、隔天失效（第 6 天還在首週八折）');
  t.eq(R.passBuy('day', dp.pass, 5).ok, false, '同一天不能重複買一日票');
  const mp = R.passBuy('month', null, 10);
  t.eq(mp, { ok: true, cost: 600, pass: { k: 'month', from: 10, until: 39 } }, '月票 600 NC：第 10 天買，用到第 39 天');
  t.eq([R.passOn(mp.pass, 10), R.passLeft(mp.pass, 10)], [true, 30], '買的那天是第 1 天，含今天 30 天');
  t.eq([R.passOn(mp.pass, 39), R.passLeft(mp.pass, 39), R.price(3, 39, mp.pass)], [true, 1, { base: 22, pay: 0, kind: 'month' }], '第 30 天（遊戲第 39 天）還能用、免付車資');
  t.eq([R.passOn(mp.pass, 40), R.passLeft(mp.pass, 40), R.price(3, 40, mp.pass)], [false, 0, { base: 22, pay: 22, kind: 'cash' }], '第 31 天（遊戲第 40 天）到期，恢復付單程票');
  t.eq(R.passOn(mp.pass, 9), false, '生效日之前不算');
  t.ok(!R.passBuy('month', mp.pass, 20).ok && /還有 20 天/.test(R.passBuy('month', mp.pass, 20).err), '月票還很久：不能續買，並說還有幾天');
  t.eq(R.passBuy('month', mp.pass, 35).pass, { k: 'month', from: 10, until: 69 }, '剩 5 天以內可以續買：往後再加 30 天');
  t.eq(R.passBuy('month', mp.pass, 40).pass, { k: 'month', from: 40, until: 69 }, '到期之後再買：從那天重新算 30 天');
  t.eq(R.passBuy('day', mp.pass, 20).ok, false, '有月票就不用買一日票');
  t.eq(R.passBuy('month', dp.pass, 5).pass, { k: 'month', from: 5, until: 34 }, '有一日票也可以直接改買月票');
  t.eq(R.passBuy('year', null, 5).ok, false, '沒有的票種');
  t.eq([R.passOn(null, 5), R.passOn({ k: 'month' }, 5), R.passOn({ k: 'x', from: 1, until: 9 }, 5)], [false, false, false], '壞掉的票資料當作沒有票');

  t.section('營業時間');
  let hoursOk = true, n = 0;
  SIX.forEach((k) => D.LOCS[k].forEach((L) => { n++; const h = R.hours(k, L[0], L[1]); if (!h || !(h.o >= 0 && h.c > h.o && h.c <= 1440 + 360) || !h.text) hoursOk = false; if (L[1] === '隱藏' && !(h.o === 1140 && h.c === 1740)) hoursOk = false; }));
  t.eq(n, 42, '42 個地點');
  t.ok(hoursOk, '每個地點都有營業時間；隱藏地點是夜裡 19:00–05:00（跟本體入口出現的時間一樣）');
  t.eq(T.hours('core', '霓虹國際百貨').text, '10:00–22:00', '百貨 10:00–22:00');
  t.eq(T.hours('core', 1).text, '10:00–22:00', '用序號查也一樣');
  t.eq([T.isOpen('core', '霓虹國際百貨', 599), T.isOpen('core', '霓虹國際百貨', 600), T.isOpen('core', '霓虹國際百貨', 1319), T.isOpen('core', '霓虹國際百貨', 1320)], [false, true, true, false], '開門那一分鐘算營業、打烊那一分鐘不算');
  t.eq([T.hours('sea', '海月沙灘').all, T.isOpen('sea', '海月沙灘', 200), T.hours('sea', '海月沙灘').text], [true, true, '24 小時'], '24 小時的地點');
  t.eq([T.isOpen('green', '午夜古董店', 60), T.isOpen('green', '午夜古董店', 121), T.isOpen('green', '午夜古董店', 839), T.isOpen('green', '午夜古董店', 840), T.hours('green', '午夜古董店').text], [true, false, false, true, '14:00–02:00'], '開到隔天凌晨的店（14:00–02:00）');
  t.eq([T.isOpen('green', '鏡像迷宮', 720), T.isOpen('green', '鏡像迷宮', 1200), T.isOpen('green', '鏡像迷宮', 240), T.isOpen('green', '鏡像迷宮', 300)], [false, true, true, false], '只在夜裡的地點');
  t.eq(R.status(R.hours('core', '霓虹國際百貨'), 540).text, '休息中，10:00 開', '還沒開：幾點開');
  t.eq(R.status(R.hours('core', '霓虹國際百貨'), 1380).text, '休息中，明天 10:00 開', '打烊了：明天幾點開');
  t.eq(R.status(R.hours('core', '霓虹國際百貨'), 700).text, '營業中，到 22:00', '營業中：到幾點');
  t.eq(R.status(R.hours('port', '星港演唱會場'), 1000).text, '營業中，到 24:00', '開到午夜');
  t.eq(R.status(R.hours('sea', '海堤度假酒店'), 100).text, '24 小時營業', '24 小時');
  t.eq(R.status(R.hours('green', '午夜古董店'), 600).text, '休息中，14:00 開', '跨夜的店白天休息');
  t.eq(R.hours('alley', '我的家', '生活').all, true, '我的家隨時都能回');
  t.eq(R.hours('alley', '新開的店', '學習').text, '08:00–21:00', '沒列在資料裡的地點照類型給預設');
  t.eq([T.hours('alley', '不存在的地方'), T.isOpen('alley', '不存在的地方', 600), T.hours('mars', '火星站')], [null, false, null], '查不到的地點回傳沒有');
  t.eq(T.hours('alley', '薄荷咖啡館').text, '07:00–22:00', '薄荷咖啡館 07:00–22:00（跟本體城市介面寫的一樣）');
  t.ok(T.isOpen('green', '舊時光遊戲廳', 780) && T.isOpen('green', '舊時光遊戲廳', 1079) && T.isOpen('green', '灰線電台', 720) && T.isOpen('green', '灰線電台', 1379), '不跟迷霧事件簿的時段打架（遊戲廳 13–18、電台 12–23 都在營業）');

  t.section('隱藏地點、搜尋');
  t.eq([R.hiddenOpen({ night: false, clues: 0 }), R.hiddenOpen({ night: true, clues: 0 }), R.hiddenOpen({ night: false, clues: 2 }), R.hiddenOpen(null)], [false, true, true, false], '夜裡或有 2 條線索才看得到隱藏地點（跟本體地圖一樣）');
  const list = []; SIX.forEach((k) => D.LOCS[k].forEach((L, l) => list.push({ d: k, l, n: L[0], type: L[1], hid: L[1] === '隱藏', key: k + ':' + L[0] })));
  t.eq(R.search('咖啡', list).map((x) => x.n), ['空橋咖啡', '薄荷咖啡館', '謎語咖啡館'], '搜名字：咖啡');
  t.eq(R.search('學習', list).map((x) => x.n), ['新霓科技大學', '記憶檔案館', '無名書庫'], '搜類型：學習');
  t.eq(R.search(' sky ', list).map((x) => x.n), ['Sky Garden'], '英文不分大小寫、前後空白不影響');
  t.eq(R.search('夜市口', list).map((x) => x.n), ['舊巷夜市'], '搜站名找到車站所在的地點');
  t.eq(R.search('地鐵', list).length, 6, '搜「地鐵」列出六個車站');
  t.eq(R.search('海堤', list).length, 7, '搜行政區名字列出那一區');
  t.eq(R.search('天台', list).length, 0, '白天搜「天台」：找不到（不洩漏隱藏地點的名字）');
  t.eq(R.search('舊車站', list).length, 0, '白天搜「舊車站」：找不到');
  t.eq(R.search('隱藏', list).length, 5, '搜「隱藏」只告訴你有 5 個，不說名字');
  t.eq(R.search('天台', list.map((x) => Object.assign({}, x, { hid: false }))).map((x) => x.n), ['頂樓天台'], '夜裡（看得到了）就搜得到');
  t.eq([R.search('休閒', list).length, R.search('約會', list).length, R.typeText('約會'), R.typeText('生活')], [7, 7, '休閒景點', '生活'], '本體的「約會」類型在導航上寫成「休閒景點」，兩種說法都搜得到');
  t.eq(R.search('', list).length, 42, '沒輸入就是全部');
  t.eq(R.search('zzz', list).length, 0, '找不到就是空的');

  t.section('今日提示：只讀旗標');
  const FEST = [{ id: 'sakura', n: '櫻花祭', dist: 'alley', d: '賞花與攝影' }, { id: 'xmas', n: '聖誕節', dist: '', d: '全城聖誕樹' }];
  t.eq(R.tips({ day: 5, flags: {} }, FEST), [], '沒有旗標就沒有提示（不編）');
  t.eq(R.tips({ day: 5, flags: { 'city.blackout': 5 } }, FEST).length, 1, '今天停電');
  t.eq(R.tips({ day: 6, flags: { 'city.blackout': 5 } }, FEST).length, 0, '停電是昨天的：不顯示');
  t.eq(R.tips({ day: 5, flags: { 'story.fest': 'sakura' } }, FEST).map((x) => x.d), ['alley'], '節慶標在舉辦的那一區');
  t.ok(/櫻花祭/.test(R.tips({ day: 5, flags: { 'story.fest': 'sakura' } }, FEST)[0].t), '節慶的名字來自劇情模組的資料');
  t.eq(R.tips({ day: 5, flags: { 'story.fest': 'xmas' } }, FEST)[0].d, '', '全城的節慶不標區');
  t.eq(R.tips({ day: 5, flags: { 'story.fest': 'sakura' } }, null), [], '劇情模組沒載入：不知道節慶的名字就不顯示');
  t.eq(R.tips({ day: 5, flags: { 'story.fest': 'unknown' } }, FEST), [], '不認得的節慶不顯示');
  t.eq([R.tips({ day: 9, flags: { 'story.film': 7 } }, FEST).length, R.tips({ day: 10, flags: { 'story.film': 7 } }, FEST).length], [1, 0], '影展開 3 天');
  t.eq(R.tips(null, FEST), [], '沒有狀態也不會壞');

  t.section('模組進度：收藏、最近、紀錄');
  t.eq(R.norm(null), R.blank(), '空的舊存檔 → 乾淨的預設');
  t.eq(R.norm({ pass: 'x', fav: 'y', rides: 3, ev: null, n: -4 }), R.blank(), '亂掉的資料 → 乾淨的預設');
  const x = R.blank();
  for (let i = 0; i < 20; i++) R.favToggle(x, 'core:地點' + i);
  t.eq(x.fav.length, 20, '收藏 20 個');
  const over = R.favToggle(x, 'sea:第 21 個');
  t.ok(!over.ok && /最多 20/.test(over.err) && x.fav.length === 20, '第 21 個被拒絕並說原因');
  t.eq([R.favToggle(x, 'core:地點3').on, x.fav.length], [false, 19], '再點一次就移除');
  t.eq(R.norm({ fav: ['core:a', 'core:a', 'mars:b', 5, 'alley:c'] }).fav, ['core:a', 'alley:c'], '收藏去掉重複與不存在的行政區');
  for (let i = 0; i < 14; i++) R.pushRecent(x, 'alley:地點' + i);
  t.eq([x.recent.length, x.recent[0]], [10, 'alley:地點13'], '最近去過留 10 個，新的在前面');
  t.eq([R.pushRecent(x, 'alley:地點13'), R.pushRecent(x, 'alley:地點5'), x.recent[0], x.recent.length], [false, true, 'alley:地點5', 10], '同一個地方不重複記；再去一次移到最前面');
  for (let i = 0; i < 35; i++) R.pushRide(x, { d: 1 + i, t: 600, a: 'alley', b: 'core', n: '霓虹國際百貨', h: 0, ln: ['L1'], m: 10, f: 10, k: 'cash' });
  t.eq([x.rides.length, x.rides[0].d, x.n], [30, 35, 35], '乘車紀錄只留最近 30 筆，總次數照算');
  x.pass = { k: 'month', from: 3, until: 32 };
  t.eq(R.norm(j(x)), j(x), '存檔讀回來一模一樣（重新整理後月票、收藏、紀錄都在）');
  t.ok(JSON.stringify(x).length < 6000, '進度很小（' + JSON.stringify(x).length + ' 字）');

  t.section('車廂小事件');
  t.ok(D.EVENTS.length >= 6 && D.EVENTS.length <= 10, '事件 ' + D.EVENTS.length + ' 則');
  t.eq(new Set(D.EVENTS.map((e) => e.id)).size, D.EVENTS.length, '事件代號不重複');
  let small = true, hasText = true;
  D.EVENTS.forEach((e) => { if (!e.t || !e.text || !e.c.length) hasText = false; e.c.forEach((c) => { const fx = R.eventFx(c.fx, 'sea'); Object.keys(fx).forEach((k) => { if (['mood', 'en', 'coin', 'rep'].indexOf(k) < 0) small = false; }); if (Math.abs(fx.mood || 0) > 3 || Math.abs(fx.en || 0) > 2 || (fx.coin || 0) > 0 || (fx.coin || 0) < -10) small = false; if (fx.rep && (Object.keys(fx.rep).length !== 1 || fx.rep.sea !== 1)) small = false; if (!c.n || !c.hint) hasText = false; }); });
  t.ok(hasText, '每一則都有標題、內文、選項與提示');
  t.ok(small, '效果都很小：心情最多 ±3、精力最多 −2、聲望只 +1、不會給霓幣');
  t.eq(R.eventFx({ rep: '@', mood: 2 }, 'port'), { rep: { port: 1 }, mood: 2 }, '聲望加在抵達的那一區');
  t.eq(R.eventFx({ rep: '@' }, 'mars'), {}, '不認得的區不加聲望');
  const ex = R.blank(); let hit = 0;
  for (let d = 1; d <= 200; d++) { ex.n = d; if (R.eventRoll(ex, d)) hit++; }
  t.ok(hit > 50 && hit < 110, '大約四成的車程會遇到（200 次裡 ' + hit + ' 次）');
  ex.ev = { d: 9, r: [] }; let again = false; for (let k = 0; k < 50; k++) { ex.n = k; if (R.eventRoll(ex, 9)) again = true; }
  t.ok(!again, '今天出過一則就不會再出');
  ex.ev = { d: 0, r: ['seat', 'wallet', 'window', 'busker'] }; let rep = false; for (let k = 0; k < 60; k++) { ex.n = k; if (ex.ev.r.indexOf(R.eventPick(ex, 3).id) >= 0) rep = true; }
  t.ok(!rep, '最近出過的 4 則不會馬上重複');
  ex.n = 7; t.eq(R.eventPick(ex, 3).id, R.eventPick(ex, 3).id, '同一趟重算結果一樣');

  t.section('給其他模組用的函式');
  t.eq(j(T.station('green')), { n: '電台街站', at: '灰線電台', d: D.ST.green.d, loc: -1 }, 'station()：還沒進城時地點序號是 -1');
  t.eq(T.station('mars'), null, '沒有這一區');
  const pl = T.plan('academy', 'sea', 600);
  t.eq([pl.ok, pl.hops, pl.fare, pl.total], [true, 3, 22, 26], 'plan()：瀾核→海堤 3 站 22 NC、10:00 出發 26 分');
  t.eq(typeof T.open.nav + typeof T.open.metro + typeof T.open.place, 'functionfunctionfunction', '有 open.nav／metro／place');
  t.eq([T.M.id, typeof T.M.on, typeof T.M.acts, typeof T.M.menu], ['transit', 'function', 'function', 'function'], '模組接口齊全');
  t.eq([T.M.acts({ scr: 'city', dist: 'alley', locName: '舊巷夜市' }).length, T.M.menu({ scr: 'city' }).length], [0, 0], '共用介面沒載入時不放任何按鈕（不會有按了沒反應的入口）');
};
