import { define } from './registry.mjs';
import { isNumeric, toDate, toNumber } from '../values.mjs';
import { eachNumber, fail, flat, need, numbersOf } from './shared.mjs';

// 正負號的規則：付出去的錢是負的，收進來的錢是正的（跟 Excel 一樣）。type＝1 代表每期一開始就付。
function pmt(rate, n, pv, fv = 0, type = 0) {
  need(n !== 0, '期數不能是 0。');
  if (rate === 0) return -(pv + fv) / n;
  const g = (1 + rate) ** n;
  return -(rate * (pv * g + fv)) / ((1 + rate * (type ? 1 : 0)) * (g - 1));
}
function futureValue(rate, n, pay = 0, pv = 0, type = 0) {
  if (rate === 0) return -(pv + pay * n);
  const g = (1 + rate) ** n;
  return -(pv * g + pay * (1 + rate * (type ? 1 : 0)) * (g - 1) / rate);
}
function presentValue(rate, n, pay = 0, fv = 0, type = 0) {
  if (rate === 0) return -(fv + pay * n);
  const g = (1 + rate) ** n;
  return -(fv + pay * (1 + rate * (type ? 1 : 0)) * (g - 1) / rate) / g;
}
function periods(rate, pay, pv, fv = 0, type = 0) {
  if (rate === 0) { need(pay !== 0, '每期金額是 0，永遠還不完。'); return -(pv + fv) / pay; }
  const p = pay * (1 + rate * (type ? 1 : 0)), top = p - fv * rate, bottom = pv * rate + p;
  need(top / bottom > 0, '每期付的錢不夠付利息，永遠還不完。');
  return Math.log(top / bottom) / Math.log(1 + rate);
}
function interestPart(rate, k, n, pv, fv = 0, type = 0) {
  need(k >= 1 && k <= n, `第幾期要在 1 到 ${n} 之間。`);
  if (type && k === 1) return 0;
  const pay = pmt(rate, n, pv, fv, type), left = futureValue(rate, k - 1, pay, pv, type);
  return left * rate / (type ? 1 + rate : 1);
}
const principalPart = (rate, k, n, pv, fv = 0, type = 0) => pmt(rate, n, pv, fv, type) - interestPart(rate, k, n, pv, fv, type);
const MOST_PERIODS = 100000, TOO_LONG = `期數太多了，最多 ${MOST_PERIODS} 期。`;
const cumulative = (part) => (rate, n, pv, from, to, type) => {
  need(rate > 0 && n > 0 && pv > 0 && from >= 1 && to >= from && to <= n, '利率、期數、本金要大於 0，期間要在總期數之內。');
  need(n <= MOST_PERIODS, TOO_LONG);
  let s = 0;
  for (let k = Math.ceil(from); k <= to; k++) s += part(rate, k, n, pv, 0, type);
  return s;
};

/** 找函數的零點：先用牛頓法，跑掉了就換二分法。答案附近不好猜時多試幾個起點。 */
function solve(f, guess, lo = -0.999999) {
  let x = guess;
  for (let i = 0; i < 60; i++) {
    const y = f(x), h = Math.max(1e-7, Math.abs(x) * 1e-7), slope = (f(x + h) - f(x - h)) / (2 * h);
    if (!Number.isFinite(y) || !Number.isFinite(slope) || slope === 0) break;
    const next = x - y / slope;
    if (!(next > lo) || next > 1e6) break;
    if (Math.abs(next - x) < 1e-13 * Math.max(1, Math.abs(next))) return next;
    x = next;
  }
  const marks = [lo, -0.99, -0.9, -0.7, -0.5, -0.3, -0.1, -0.01, 0, 0.01, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 100, 1000];
  let best = null;
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1], b = marks[i], fa = f(a), fb = f(b);
    if (!Number.isFinite(fa) || !Number.isFinite(fb) || Math.sign(fa) === Math.sign(fb)) continue;
    const root = bisect(f, a, b, fa);
    if (best === null || Math.abs(root - guess) < Math.abs(best - guess)) best = root;
  }
  return best ?? fail('#NUM!', '算不出利率。確認金流有正有負，或換一個起始猜測值。');
}
function bisect(f, a, b, fa) {
  for (let i = 0; i < 200; i++) {
    const m = (a + b) / 2, fm = f(m);
    if (fm === 0 || m === a || m === b) return m;
    if (Math.sign(fm) === Math.sign(fa)) a = m; else b = m;
  }
  return (a + b) / 2;
}
function rate(n, pay, pv, fv = 0, type = 0, guess = 0.1) {
  need(n > 0, '期數要大於 0。');
  return solve((r) => (Math.abs(r) < 1e-12 ? pv + pay * n + fv : pv * (1 + r) ** n + pay * (1 + r * (type ? 1 : 0)) * ((1 + r) ** n - 1) / r + fv), guess);
}

const discounted = (r, list) => list.reduce((s, v, i) => s + v / (1 + r) ** i, 0);
function npv(r, ...args) {
  if (r === -1) fail('#DIV/0!', '折現率不能是 -100%。');
  let s = 0, i = 0;
  eachNumber(args, (v) => { i++; s += +v / (1 + r) ** i; });
  return s;
}
const mixed = (list) => need(list.some((v) => v > 0) && list.some((v) => v < 0), '金流要同時有付出（負的）和收入（正的）。');
function irr(g, guess = 0.1) {
  const list = numbersOf([g]);
  mixed(list);
  return solve((r) => discounted(r, list), guess);
}
function mirr(g, borrow, invest) {
  const list = numbersOf([g]), n = list.length;
  mixed(list);
  const gain = discounted(invest, list.map((v) => Math.max(v, 0))), cost = discounted(borrow, list.map((v) => Math.min(v, 0)));
  return (-gain * (1 + invest) ** (n - 1) / cost) ** (1 / (n - 1)) - 1;
}
/** 日期不固定的金流，一年以 365 天計。 */
function dated(values, dates) {
  const v = flat(values), d = flat(dates);
  need(v.length === d.length && v.length > 0, '金額和日期的個數要一樣。');
  const list = v.map((x, i) => ({ v: toNumber(x), t: Math.floor(toDate(d[i]).serial) }));
  need(list.every((x) => x.t >= list[0].t), '第一個日期要是最早的。');
  return list.map((x) => ({ v: x.v, years: (x.t - list[0].t) / 365 }));
}
const xnpvOf = (r, list) => list.reduce((s, x) => s + x.v / (1 + r) ** x.years, 0);
function xirr(values, dates, guess = 0.1) {
  const list = dated(values, dates);
  mixed(list.map((x) => x.v));
  return solve((r) => xnpvOf(r, list), guess);
}

// ── 折舊 ──
function fixedDeclining(cost, salvage, life, period, months = 12) {
  need(cost >= 0 && salvage >= 0 && life > 0 && period >= 1 && months >= 1 && months <= 12, '成本、殘值不能是負的，月數要在 1 到 12。');
  need(life <= MOST_PERIODS, TOO_LONG);
  if (cost === 0) return 0;
  const r = Math.round((1 - (salvage / cost) ** (1 / life)) * 1000) / 1000;
  let total = cost * r * months / 12;
  if (period === 1) return total;
  for (let i = 2; i < period && i <= life; i++) total += (cost - total) * r;
  if (period > life) return (cost - total) * r * (12 - months) / 12;
  return (cost - total) * r;
}
function doubleDeclining(cost, salvage, life, period, factor = 2) {
  need(cost >= 0 && salvage >= 0 && life > 0 && period > 0 && period <= life && factor > 0, '期數要在使用年限之內，數字不能是負的。');
  need(life <= MOST_PERIODS, TOO_LONG);
  const r = Math.min(factor / life, 1);
  let left = cost, last = 0;
  for (let i = 1; i <= Math.ceil(period); i++) { last = Math.max(0, Math.min(left * r, left - salvage)); left -= last; }
  return last;
}

/** 餘額遞減到一半，發現改用平均攤提比較多就換過去；期間可以有小數。 */
function variableDeclining(cost, salvage, life, from, to, factor = 2, noSwitch = false) {
  need(cost >= 0 && salvage >= 0 && life > 0 && from >= 0 && to >= from && to <= life && factor > 0, '期間要在使用年限之內，數字不能是負的。');
  need(life <= MOST_PERIODS, TOO_LONG);
  let left = cost, total = 0, even = null;
  for (let i = 0; i < Math.ceil(to); i++) {
    const room = Math.max(0, left - salvage), fast = Math.min(room, left * Math.min(factor / life, 1));
    if (!noSwitch && even === null && room / (life - i) > fast) even = room / (life - i);
    const amount = even ?? fast;
    total += amount * Math.max(0, Math.min(to, i + 1) - Math.max(from, i));
    left -= amount;
  }
  return total;
}

define('財務', [
  ['PMT', '每期利率, 期數, 本金, [期末餘額], [期初付款]', '貸款每期要還多少；年利率要除以 12', 'ROUND(PMT(2.1%/12, 360, -8000000), 0)', '29971', 'nnnn?n?', pmt],
  ['IPMT', '每期利率, 第幾期, 期數, 本金, [期末餘額], [期初付款]', '某一期還的錢裡有多少是利息', 'ROUND(IPMT(2.1%/12, 1, 360, -8000000), 0)', '14000', 'nnnnn?n?', interestPart],
  ['PPMT', '每期利率, 第幾期, 期數, 本金, [期末餘額], [期初付款]', '某一期還的錢裡有多少是本金', 'ROUND(PPMT(2.1%/12, 1, 360, -8000000), 0)', '15971', 'nnnnn?n?', principalPart],
  ['FV', '每期利率, 期數, 每期金額, [現有金額], [期初付款]', '定期存錢，最後會有多少', 'ROUND(FV(6%/12, 240, -10000), 0)', '4620409', 'nnnn?n?', futureValue],
  ['PV', '每期利率, 期數, 每期金額, [期末金額], [期初付款]', '未來的錢換算成現在值多少', 'ROUND(PV(3%/12, 240, -10000), 0)', '1803109', 'nnnn?n?', presentValue],
  ['NPER', '每期利率, 每期金額, 本金, [期末餘額], [期初付款]', '要幾期才還得完', 'ROUND(NPER(2%/12, -20000, 1000000), 1)', '52.3', 'nnnn?n?', periods],
  ['RATE', '期數, 每期金額, 本金, [期末餘額], [期初付款], [猜測值]', '反推每期利率', 'ROUND(RATE(12, -8885, 100000)*12, 4)', '0.12', 'nnnn?n?n?', rate],
  ['NPV', '折現率, 金流1, [金流2], …', '一連串未來金流的現值，第一筆算一期後', 'ROUND(NPV(10%, -10000, 3000, 4200, 6800), 2)', '1188.44', 'na+', npv],
  ['XNPV', '折現率, 金額範圍, 日期範圍', '日期不固定的金流現值', 'ROUND(XNPV(10%, {-1000,1100}, {"2026/1/1","2027/1/1"}), 2)', '0', 'ngg', (r, v, d) => { need(r > -1, '折現率要大於 -100%。'); return xnpvOf(r, dated(v, d)); }],
  ['IRR', '金流範圍, [猜測值]', '投資的內部報酬率', 'ROUND(IRR({-70000,12000,15000,18000,21000,26000}), 4)', '0.0866', 'gn?', irr],
  ['XIRR', '金額範圍, 日期範圍, [猜測值]', '日期不固定的年化報酬率', 'ROUND(XIRR({-1000,1100}, {"2026/1/1","2027/1/1"}), 4)', '0.1', 'ggn?', xirr],
  ['MIRR', '金流範圍, 借款利率, 再投資利率', '考慮借款和再投資利率的報酬率', 'ROUND(MIRR({-120000,39000,30000,21000,37000,46000}, 10%, 12%), 4)', '0.1261', 'gnn', mirr],
  ['ISPMT', '每期利率, 第幾期（從 0 起）, 期數, 本金', '每期還一樣多本金時，某一期的利息', 'ROUND(ISPMT(1%, 1, 10, -10000), 2)', '90', 'nnnn', (r, k, n, pv) => { if (n === 0) fail('#DIV/0!', '期數不能是 0。'); return pv * r * (k / n - 1); }],
  ['CUMIPMT', '每期利率, 期數, 本金, 開始期, 結束期, 付款時機', '一段期間總共付了多少利息', 'ROUND(CUMIPMT(9%/12, 360, 125000, 13, 24, 0), 2)', '-11135.23', 'nnnnnn', cumulative(interestPart)],
  ['CUMPRINC', '每期利率, 期數, 本金, 開始期, 結束期, 付款時機', '一段期間總共還了多少本金', 'ROUND(CUMPRINC(9%/12, 360, 125000, 13, 24, 0), 2)', '-934.11', 'nnnnnn', cumulative(principalPart)],
  ['EFFECT', '名目年利率, 每年複利幾次', '實際的年利率', 'ROUND(EFFECT(12%, 12), 6)', '0.126825', 'nn', (r, n) => { n = Math.trunc(n); need(r > 0 && n >= 1, '利率要大於 0，次數至少 1。'); return (1 + r / n) ** n - 1; }],
  ['NOMINAL', '實際年利率, 每年複利幾次', '名目年利率', 'ROUND(NOMINAL(12.6825%, 12), 4)', '0.12', 'nn', (r, n) => { n = Math.trunc(n); need(r > 0 && n >= 1, '利率要大於 0，次數至少 1。'); return ((1 + r) ** (1 / n) - 1) * n; }],
  ['RRI', '期數, 現在金額, 未來金額', '平均每期成長多少', 'RRI(2, 100, 121)', '0.1', 'nnn', (n, a, b) => { need(n > 0 && a !== 0, '期數要大於 0，現在金額不能是 0。'); return (b / a) ** (1 / n) - 1; }],
  ['PDURATION', '每期利率, 現在金額, 目標金額', '要幾期才會長到目標', 'ROUND(PDURATION(5%, 100, 200), 2)', '14.21', 'nnn', (r, a, b) => { need(r > 0 && a > 0 && b > 0, '都要大於 0。'); return Math.log(b / a) / Math.log(1 + r); }],
  ['FVSCHEDULE', '本金, 利率範圍', '每期利率不同時的本利和', 'ROUND(FVSCHEDULE(1000, {0.05,0.1}), 2)', '1155', 'ng', (p, g) => flat(g).reduce((s, r) => s * (1 + (isNumeric(r) ? +r : toNumber(r))), p)],
  ['SLN', '成本, 殘值, 使用年限', '每年平均折舊', 'SLN(30000, 6000, 4)', '6000', 'nnn', (c, s, n) => (n === 0 ? fail('#DIV/0!', '年限不能是 0。') : (c - s) / n)],
  ['SYD', '成本, 殘值, 使用年限, 第幾年', '前面多後面少的折舊', 'SYD(30000, 6000, 4, 1)', '9600', 'nnnn', (c, s, n, k) => { need(n > 0 && k >= 1 && k <= n, '第幾年要在使用年限之內。'); return (c - s) * (n - k + 1) * 2 / (n * (n + 1)); }],
  ['DB', '成本, 殘值, 使用年限, 第幾年, [第一年月數]', '固定比率遞減的折舊', 'ROUND(DB(1000000, 100000, 6, 1, 7), 2)', '186083.33', 'nnnnn?', fixedDeclining],
  ['DDB', '成本, 殘值, 使用年限, 第幾年, [倍數]', '雙倍餘額遞減的折舊', 'DDB(2400, 300, 10, 1)', '480', 'nnnnn?', doubleDeclining],
  ['VDB', '成本, 殘值, 使用年限, 從第幾年, 到第幾年, [倍數], [不換算法]', '一段期間的折舊，會自動換成比較划算的平均攤提', 'ROUND(VDB(2400, 300, 10, 0, 1), 2)', '480', 'nnnnnn?b?', variableDeclining]
]);
