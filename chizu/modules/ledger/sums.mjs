// 加總、比較、分帳、帳戶餘額。全部是純函式：帳（expense 物件）與匯率從參數進來。
//   rates = { base:'TWD', of:(幣別) => 1 單位換成 base 是多少｜null }
import { addMonths, dateOf, endOfMonth } from '../../core/time.mjs';
import { catName } from './cats.mjs';
import { round } from './money.mjs';

export const isOut = (e) => !e.type || e.type === 'out';
export const isIn = (e) => e.type === 'in';
const n = (v) => Number(v) || 0;
export const monthKey = (d) => String(d || '').slice(0, 7);
export const shiftMonth = (key, by) => addMonths(key + '-01', by).slice(0, 7);
export const daysIn = (key) => +endOfMonth(key + '-01').slice(8);
/** 換成主要幣別。這一筆自己記下的匯率優先；沒有匯率回 null，不能當 0 */
export function inBase(amount, currency, rates, own) {
  const c = currency || rates.base;
  if (c === rates.base) return n(amount);
  const r = n(own) || rates.of(c),
    v = n(amount) * r;
  return r ? (/TWD|JPY|KRW|VND|IDR/.test(rates.base) ? Math.round(v) : round(v)) : null;
}
export const costOf = (e, rates) => inBase(e.amount, e.currency, rates, e.rate);

/** 一段時間：{ out, in, count, cats:[{ name, value, count }], days:Map(日期→支出), foreign:[{ currency, amount }]（沒有匯率、沒算進去的） } */
export function sumUp(list, rates) {
  const cats = new Map(),
    days = new Map(),
    foreign = new Map(),
    r = { out: 0, in: 0, count: 0 };
  for (const e of list) {
    if (!isOut(e) && !isIn(e)) continue;
    r.count++;
    const v = costOf(e, rates);
    if (v === null) {
      foreign.set(e.currency, n(foreign.get(e.currency)) + n(e.amount) * (isIn(e) ? -1 : 1));
      continue;
    }
    if (isIn(e)) {
      r.in += v;
      continue;
    }
    r.out += v;
    const name = catName(e.category),
      c = cats.get(name) || { name, value: 0, count: 0 };
    c.value += v;
    c.count++;
    cats.set(name, c);
    days.set(dateOf(e.date), n(days.get(dateOf(e.date))) + v);
  }
  return {
    ...r,
    out: round(r.out),
    in: round(r.in),
    cats: [...cats.values()].map((c) => ({ ...c, value: round(c.value) })).sort((a, b) => b.value - a.value),
    days,
    foreign: [...foreign].map(([currency, amount]) => ({ currency, amount: round(amount) }))
  };
}
/** 和上個月同一天比：這個月到今天為止花的，減掉上個月到同一天的。過去的月份就整個月比整個月。沒有上個月的帳回 null */
export function versus(all, key, today, rates) {
  const prev = shiftMonth(key, -1),
    live = key === monthKey(today),
    day = live ? today.slice(8) : '31',
    part = (k, to) => all.filter((e) => isOut(e) && monthKey(e.date) === k && dateOf(e.date).slice(8) <= to),
    before = part(prev, day);
  if (!before.length && !part(prev, '31').length) return null;
  const now = sumUp(part(key, day), rates).out,
    was = sumUp(before, rates).out;
  return { now, was, diff: round(now - was), live, day: +day };
}
/** 預算：months 裡最近一個不晚於這個月的那份一直有效 */
export function budgetAt(months, key) {
  const k = Object.keys(months || {})
    .filter((m) => m <= key)
    .sort()
    .at(-1);
  return k ? months[k] : null;
}
/** 還剩多少、剩幾天、平均一天可以花多少 */
export function budgetState(b, sum, key, today) {
  if (!b) return null;
  const live = key === monthKey(today),
    left = live ? daysIn(key) - +today.slice(8) + 1 : 0,
    spentToday = live ? n(sum.days.get(today)) : 0,
    one = (limit, used) => ({ limit, used: round(used), left: round(limit - used), rate: limit ? used / limit : 0 });
  const cats = Object.entries(b.cats || {})
    .filter(([, v]) => v > 0)
    .map(([name, limit]) => ({ name, ...one(limit, n(sum.cats.find((c) => c.name === name)?.value)) }));
  const total = b.total > 0 ? one(b.total, sum.out) : null;
  return { total, cats, days: left, perDay: total && left && total.left > 0 ? Math.floor((total.left + spentToday) / left) : 0 };
}

// ---------- 帳戶 ----------
/** 這一筆對某個帳戶是加多少、減多少（用那一筆的幣別） */
export function flowOf(e, id) {
  if (e.type === 'transfer') return (e.account === id ? -n(e.amount) - n(e.fee) : 0) + (e.toAccount === id ? n(e.toAmount ?? e.amount) : 0);
  if (e.account !== id) return 0;
  if (e.type === 'settle') return e.dir === 'in' ? n(e.amount) : -n(e.amount);
  if (isIn(e)) return n(e.amount);
  return -(e.split ? (e.split.by ? 0 : n(e.split.total)) : n(e.amount)); // 分帳：自己先付的是全額，別人先付的沒有從帳戶出去
}
/** 換成帳戶自己的幣別 */
function flowIn(e, a, rates) {
  const v = flowOf(e, a.id),
    cur = a.currency || rates.base,
    from = e.type === 'transfer' && e.toAccount === a.id && e.toAmount != null ? cur : e.currency || rates.base;
  if (!v || from === cur) return v;
  const base = inBase(v, from, rates, e.rate),
    r = cur === rates.base ? 1 : rates.of(cur);
  return base === null || !r ? 0 : base / r;
}
export const flowSum = (a, list, rates, upTo = '9999') => round(list.reduce((s, e) => s + (dateOf(e.date) <= upTo ? flowIn(e, a, rates) : 0), 0));
/** 有填過「目前餘額」的帳戶才算得出餘額，其餘回 null */
export const balanceOf = (a, list, rates, upTo) => (a.opening == null ? null : round(n(a.opening) + flowSum(a, list, rates, upTo)));

// ---------- 分帳：net 大於 0 是對方要給我 ----------
export function balances(list) {
  const map = new Map(),
    key = (p) => p?.personId || p?.name || '',
    add = (p, currency, v, e) => {
      const k = key(p);
      if (!k || !v) return;
      const o = map.get(k) || { key: k, name: p.name || k, personId: p.personId || null, net: {}, list: [] };
      o.net[currency] = round(n(o.net[currency]) + v);
      if (!o.list.includes(e)) o.list.push(e);
      if (p.name) o.name = p.name;
      map.set(k, o);
    };
  for (const e of list) {
    const c = e.currency || 'TWD';
    if (e.type === 'settle') add({ name: e.person, personId: e.personId }, c, (e.dir === 'in' ? -1 : 1) * n(e.amount), e);
    else if (e.split?.by) add(e.split.by, c, -n(e.amount), e);
    else for (const p of e.split?.parts || []) add(p, c, n(p.amount), e);
  }
  return [...map.values()]
    .map((o) => ({
      ...o,
      open: Object.entries(o.net)
        .filter(([, v]) => Math.abs(v) >= 0.01)
        .map(([currency, amount]) => ({ currency, amount }))
    }))
    .sort((a, b) => b.open.length - a.open.length || a.name.localeCompare(b.name, 'zh-Hant'));
}

/** 以前怎麼分類的：一模一樣的名稱優先，再來是互相包含的。回傳 (文字, 收支) => 分類｜null */
export function learnFrom(list) {
  const exact = new Map(),
    names = new Map(),
    norm = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/[\s\d]+/g, ''),
    put = (m, k, c) => {
      const o = m.get(k) || {};
      o[c] = (o[c] || 0) + 1;
      m.set(k, o);
    },
    top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
  for (const e of list) {
    if (!e.category || (!isOut(e) && !isIn(e)) || /^其他/.test(catName(e.category))) continue;
    const t = isIn(e) ? 'in:' : 'out:';
    for (const w of new Set([norm(e.title), norm(e.shop)]))
      if (w.length > 1) {
        put(exact, t + w, catName(e.category));
        if (w.length > 1 && w.length < 12) names.set(t + w, true);
      }
  }
  return (text, type = 'out') => {
    const t = type === 'in' ? 'in:' : 'out:',
      w = norm(text);
    if (w.length < 2) return null;
    const hit = exact.get(t + w);
    if (hit) return top(hit);
    let best = null;
    for (const k of names.keys())
      if (k.startsWith(t)) {
        const x = k.slice(t.length);
        if (w.includes(x) && (!best || x.length > best.length)) best = x;
      }
    return best ? top(exact.get(t + best)) : null;
  };
}
/** 分類常用的排前面：最近 90 天用過幾次，同樣次數照原本的順序 */
export function byHabit(cats, list, type, today) {
  const from = addMonths(today, -3),
    count = {};
  for (const e of list)
    if ((type === 'in' ? isIn(e) : isOut(e)) && e.date >= from) {
      const c = catName(e.category);
      count[c] = (count[c] || 0) + 1;
    }
  const known = cats.filter((c) => !/^其他/.test(c.name));
  return [
    ...known
      .map((c, i) => [c, i])
      .sort((a, b) => (count[b[0].name] || 0) - (count[a[0].name] || 0) || a[1] - b[1])
      .map(([c]) => c),
    ...cats.filter((c) => /^其他/.test(c.name))
  ];
}
