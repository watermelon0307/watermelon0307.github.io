// 分析用的算法：商家、標籤、固定與浮動、自訂分析、年度回顧、現金流。只算記下來的，不推測。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, diffDays, daysOf } from '../../core/time.mjs';
import * as L from './data.mjs';

const val = (e) => { const v = L.inBase(e); return v == null ? null : e.refundOf ? -v : v; }, spend = (e) => e.type === 'out' || !!e.refundOf;
const group = (list, keys) => { const m = new Map(); for (const e of list) { if (!spend(e)) continue; const v = val(e); if (v == null) continue; for (const k of keys(e)) { const g = m.get(k) || { name: k, amount: 0, n: 0, last: '' }; g.amount += v; if (!e.refundOf) g.n++; if (e.date > g.last) g.last = e.date; m.set(k, g); } } return [...m.values()].filter((g) => g.amount > 0).sort((a, b) => b.amount - a.amount); };
export const shops = (list) => group(list, (e) => (e.shop ? [e.shop] : []));
export const tags = (list) => group(list, (e) => e.tags || []);
/** 兩種切法：固定／浮動、必要／想要 */
export function halves(list) { const r = { fixed: 0, loose: 0, need: 0, want: 0, nFixed: 0, nLoose: 0, nNeed: 0, nWant: 0 }; for (const e of list) { if (!spend(e)) continue; const v = val(e); if (v == null) continue; const f = !!e.fixId, n = L.needOf(e); r[f ? 'fixed' : 'loose'] += v; r[n ? 'need' : 'want'] += v; if (!e.refundOf) { r[f ? 'nFixed' : 'nLoose']++; r[n ? 'nNeed' : 'nWant']++; } } return r; }

// ── 自訂分析 ── 自己圈幾個分類、標籤或字，一起看
export const views = () => settings.get('ledger.views', []);
export const saveView = (v) => settings.set('ledger.views', (l = []) => (l.some((x) => x.id === v.id) ? l.map((x) => (x.id === v.id ? v : x)) : [...l, v]));
export const dropView = (id) => settings.set('ledger.views', (l = []) => { const n = l.filter((x) => x.id !== id); return n.length ? n : undefined; });
export const inView = (v) => { const W = (v.words || '').toLowerCase().split(/[\s、,，]+/).filter(Boolean); return (e) => spend(e) && ((v.cats || []).includes(L.catOf(e.category).id) || (e.tags || []).some((t) => (v.tags || []).includes(t)) || W.some((w) => `${e.title || ''} ${e.shop || ''} ${e.note || ''}`.toLowerCase().includes(w))); };
export const sum = (list) => list.reduce((n, e) => n + (spend(e) ? val(e) || 0 : 0), 0);

// ── 一年 ──
export function year(y) {
  const from = `${y}-01-01`, end = `${y}-12-31`, T = today(), to = end < T ? end : T, list = L.pick({ from, to }), t = L.total(list), out = list.filter(spend), day = new Map(); for (const e of out) day.set(e.date, (day.get(e.date) || 0) + (val(e) || 0));
  const months = Array.from({ length: 12 }, (_, i) => { const k = `${y}-${String(i + 1).padStart(2, '0')}`, s = L.total(list.filter((e) => e.date.startsWith(k))); return { k, label: `${i + 1}月`, out: Math.round(s.out), in: Math.round(s.in), n: s.n }; }), used = months.filter((m) => m.out > 0), first = list.at(-1)?.date || null, days = first ? daysOf(first, to) : [], whole = used.filter((m) => (!first || m.k !== first.slice(0, 7) || +first.slice(8) < 4) && m.k !== T.slice(0, 7));   // 只記了半個月的不拿來比最少
  let run = 0, best = 0, at = null; for (const d of days) { if ((day.get(d) || 0) > 0) run = 0; else if (++run > best) { best = run; at = d; } }
  const titles = new Map(); for (const e of out) if (e.title && !e.refundOf && !e.fixId) { const g = titles.get(e.title) || { name: e.title, n: 0, amount: 0 }; g.n++; g.amount += val(e) || 0; titles.set(e.title, g); }
  return { y, from, to, list, t, months, heat: [...day].filter(([, v]) => v > 0).map(([date, value]) => ({ date, value: Math.round(value) })), cats: L.byCat(list), shops: shops(list), tags: tags(list), half: halves(list), top: used.length > 1 ? used.reduce((a, b) => (b.out > a.out ? b : a)) : null, low: whole.length > 1 ? whole.reduce((a, b) => (b.out < a.out ? b : a)) : null, big: out.filter((e) => !e.refundOf && L.inBase(e) != null).sort((a, b) => L.inBase(b) - L.inBase(a)).slice(0, 5), often: [...titles.values()].filter((g) => g.n > 2).sort((a, b) => b.n - a.n)[0] || null, quiet: best > 1 ? { n: best, to: at, from: addDays(at, 1 - best) } : null, days: days.length, spentDays: day.size };
}
export const yearsWith = () => { const s = new Set(L.pick({}).map((e) => +e.date.slice(0, 4))); s.add(+today().slice(0, 4)); return [...s].sort((a, b) => b - a); };

// ── 現金流 ── 手上的錢，加上已經排好的固定收支，再照平常的花費往下推
export const liquid = () => L.accounts().filter((a) => ['cash', 'bank', 'epay', 'card'].includes(a.type) && !L.isPoint(a.currency));
/** 平常一天花多少：最近 90 天、不含固定收支。記不到 14 天就不算 */
export function daily() { const T = today(), l = L.pick({ from: addDays(T, -90), to: addDays(T, -1), type: 'out', fixed: false }); if (!l.length) return null; const n = diffDays(l.at(-1).date, T); return n < 14 ? null : { v: L.total(l).out / n, n }; }
export function flow(days, { usual = true } = {}) {
  const T = today(), to = addDays(T, days), acc = liquid(), d = daily(), per = usual && d ? d.v : 0, start = acc.reduce((n, a) => n + (L.toBase({ currency: a.currency }, L.balance(a)) || 0), 0), ids = new Set(acc.map((a) => a.id)), ev = [];
  for (const { sub: s, date } of L.ahead(addDays(T, 1), to)) { const v = L.toBase(s, s.amount); if (v == null) continue; if (s.type === 'move') { const a = ids.has(s.account), b = ids.has(s.to); if (a !== b) ev.push({ date, name: L.nameOf(s), v: b ? v : -v, sub: s }); continue; } ev.push({ date, name: L.nameOf(s), v: s.type === 'in' ? v : -v, sub: s }); }
  const by = new Map(); for (const e of ev) by.set(e.date, (by.get(e.date) || 0) + e.v); let v = start, low = { date: T, v }; const line = [{ date: T, value: Math.round(v) }]; for (let i = 1; i <= days; i++) { const k = addDays(T, i); v += (by.get(k) || 0) - per; line.push({ date: k, value: Math.round(v) }); if (v < low.v) low = { date: k, v }; }
  return { start, end: v, low, line, ev, per, d, in: ev.filter((e) => e.v > 0).reduce((n, e) => n + e.v, 0), out: -ev.filter((e) => e.v < 0).reduce((n, e) => n + e.v, 0), acc, to, none: !store.count('account') };
}
