// 跟錢有關的算法：專案成本、分期與利息、大寫金額。純函式，畫面、列印與工具共用。
import { chineseNumeral } from '../../calc/chinese.mjs';
import { addDays } from '../../core/time.mjs';

const NO_CENTS = new Set(['TWD', 'JPY', 'KRW', 'VND', 'IDR']);
export const digitsOf = (code) => (NO_CENTS.has(code) ? 0 : 2);
export const roundMoney = (n, code = 'TWD') => { const k = 10 ** digitsOf(code); return Math.round((Number(n) || 0) * k + 1e-9) / k; };
const SIGN = { TWD: 'NT$', USD: 'US$', JPY: '¥', CNY: '¥', HKD: 'HK$', EUR: '€', GBP: '£', KRW: '₩' };
export const signOf = (code) => SIGN[code] || code + ' ';
export const plainMoney = (n, code = 'TWD') => roundMoney(n, code).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(roundMoney(n, code)) ? 0 : digitsOf(code), maximumFractionDigits: digitsOf(code) }).replace('-', '−');
export const money = (n, code = 'TWD') => { const s = plainMoney(n, code); return s[0] === '−' ? '−' + signOf(code) + s.slice(1) : signOf(code) + s; };

// ── 專案成本 ──
export const UNITS = [{ v: 'day', label: '天' }, { v: 'hour', label: '小時' }, { v: 'month', label: '個月' }, { v: 'fixed', label: '一次' }];
const amount = (v) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
/** { people:[{ role, rate, qty, unit }], costs:[{ name, amount }], reserve, profit, tax } → 各段金額與報價 */
export function costTotals({ people = [], costs = [], reserve = 0, profit = 0, tax = 0, currency = 'TWD' } = {}) {
  const r = (n) => roundMoney(n, currency);
  const labor = r(people.reduce((s, p) => s + amount(p.rate) * (p.unit === 'fixed' ? 1 : amount(p.qty)), 0)), other = r(costs.reduce((s, c) => s + amount(c.amount), 0));
  const base = labor + other, spare = r((base * amount(reserve)) / 100), cost = r(base + spare), earn = r((cost * amount(profit)) / 100), before = r(cost + earn), taxed = r((before * amount(tax)) / 100);
  return { labor, other, spare, cost, earn, before, tax: taxed, total: r(before + taxed) };
}

// ── 報價單 ──
/** → { lines:[每一項金額], subtotal, discount, net, tax, total, until } */
export function quoteTotals(q) {
  const r = (n) => roundMoney(n, q.currency), lines = (q.items || []).map((i) => r(amount(i.qty) * amount(i.price))), subtotal = r(lines.reduce((s, n) => s + n, 0));
  const off = amount(q.discount?.value), discount = r(Math.min(subtotal, q.discount?.kind === 'amount' ? off : (subtotal * Math.min(100, off)) / 100)), net = r(subtotal - discount), rate = amount(q.tax?.rate) / 100;
  const tax = q.tax?.mode === 'add' ? r(net * rate) : q.tax?.mode === 'included' ? r(net - net / (1 + rate)) : 0;
  return { lines, subtotal, discount, net, tax, total: q.tax?.mode === 'add' ? r(net + tax) : net, until: q.date && amount(q.validDays) > 0 ? addDays(q.date, amount(q.validDays)) : null };
}

// ── 貸款與分期 ──
/**
 * 每個月還多少。way：'equal' 每月一樣多（本息平均攤還）｜'principal' 本金一樣多（越還越少）；grace 只還利息的月數。
 * → { rows:[{ n, pay, interest, principal, left }], first, last, interest, total }
 */
export function loanPlan({ amount: sum, rate = 0, months = 12, way = 'equal', grace = 0, currency = 'TWD' }) {
  const total = amount(sum), i = amount(rate) / 1200, n = Math.round(amount(months)), free = Math.min(Math.max(0, Math.round(amount(grace))), n - 1), k = n - free;
  if (!(total > 0) || !(n > 0) || n > 1200) return null;
  const r = (v) => roundMoney(v, currency), level = i ? (total * i) / (1 - (1 + i) ** -k) : total / k, rows = [];
  let left = total;
  for (let m = 1; m <= n; m++) {
    const interest = r(left * i);
    let principal = m <= free ? 0 : way === 'principal' ? r(total / k) : r(level) - interest;
    if (m === n || principal > left) principal = left;                              // 每期四捨五入的零頭，最後一期補齊
    left = r(left - principal);
    rows.push({ n: m, pay: r(principal + interest), interest, principal: r(principal), left });
  }
  const paid = rows.reduce((s, x) => s + x.interest, 0);
  return { rows, first: rows[free].pay, last: rows.at(-1).pay, interest: r(paid), total: r(total + paid) };
}
/** 「零利率但收手續費」這類分期，真正的年利率是多少（用現金流反推）。price 現在付清的價錢、monthly 每期、months 幾期、fee 先收的手續費 */
export function trueRate({ price, monthly, months, fee = 0 }) {
  const got = amount(price) - amount(fee), pay = amount(monthly), n = Math.round(amount(months));
  if (!(got > 0) || !(pay > 0) || !(n > 0)) return null;
  if (pay * n <= got) return 0;
  const worth = (i) => (pay * (1 - (1 + i) ** -n)) / i;
  let lo = 1e-9, hi = 1;
  if (worth(hi) > got) return null;
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (worth(mid) > got) lo = mid; else hi = mid; }
  return lo * 1200;
}
/** 存錢：一開始放多少、每月再放多少、年利率、幾年 → 每年底的本金與本利和 */
export function savePlan({ start = 0, monthly = 0, rate = 0, years = 1 }) {
  const n = Math.min(80, Math.max(0, Math.round(amount(years)))), i = amount(rate) / 1200, rows = [];
  let have = amount(start), put = have;
  for (let y = 1; y <= n; y++) { for (let m = 0; m < 12; m++) { have = have * (1 + i) + amount(monthly); put += amount(monthly); } rows.push({ year: y, put: Math.round(put), have: Math.round(have) }); }
  return rows.length ? { rows, put: rows.at(-1).put, have: rows.at(-1).have, gain: rows.at(-1).have - rows.at(-1).put } : null;
}

// ── BMI ──  國健署的成人分界
export const BMI_LEVELS = [{ to: 18.5, name: '過輕' }, { to: 24, name: '一般範圍' }, { to: 27, name: '過重' }, { to: Infinity, name: '肥胖' }];
export function bmiOf(cm, kg) {
  const h = amount(cm) / 100, w = amount(kg); if (!(h > 0.5 && h < 2.6 && w > 5 && w < 500)) return null;
  const bmi = Math.round((w / h ** 2) * 10) / 10;
  return { bmi, level: BMI_LEVELS.find((l) => bmi < l.to).name, from: Math.round(18.5 * h ** 2 * 10) / 10, to: Math.round(23.9 * h ** 2 * 10) / 10 };
}

// ── 大寫金額 ──  支票、收據、合約上寫的那一種
/** 12345.67 → 壹萬貳仟參佰肆拾伍元陸角柒分；整數結尾加「整」 */
export function capitalMoney(n) {
  const cents = Math.round(Math.abs(Number(n) || 0) * 100), yuan = Math.floor(cents / 100), jiao = Math.floor(cents / 10) % 10, fen = cents % 10, word = (d) => chineseNumeral(d, 2);
  const head = yuan || !cents ? word(yuan) + '元' : '', tail = (jiao ? word(jiao) + '角' : fen && head ? '零' : '') + (fen ? word(fen) + '分' : '');
  return (n < 0 ? '負' : '') + head + tail + (fen ? '' : '整');
}
