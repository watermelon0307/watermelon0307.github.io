// 篩選、排序、分組、統計。純函式：Node 裡測得到，一萬筆在 50 毫秒內。
//   applyView(source, view, { query }) → { items, total, groups:[{ id, name, color, items, put }] }　put(item)＝把這筆放進這一組要寫入的值
import { today, addDays, startOfWeek, startOfMonth, endOfMonth, weekday, diffDays, toDate, ymd, toISO, fmtDate } from '../core/time.mjs';
import { kindOf, isEmpty, dayOf, textOf, sortKey, compareKeys, optionOf, isMany, numText, digitsOf } from './fields.mjs';
import { DAY } from '../core/lang.mjs';

const O = (op, name, args = 1, input) => ({ op, name, args, input });
const DATE = [O('eq', '是', 1, 'date'), O('before', '早於', 1, 'date'), O('after', '晚於', 1, 'date'), O('between', '介於', 2, 'date'), O('today', '今天', 0), O('thisWeek', '這週', 0), O('thisMonth', '這個月', 0), O('past', '過去幾天', 1, 'days'), O('next', '接下來幾天', 1, 'days'), O('overdue', '已經過了', 0)];
const TEXT = [O('has', '包含'), O('lacks', '不包含'), O('eq', '是'), O('ne', '不是'), O('starts', '開頭是'), O('ends', '結尾是')], END = [O('filled', '有填', 0), O('empty', '沒填', 0)];
const SETS = {
  text: TEXT, number: [O('eq', '＝'), O('ne', '≠'), O('gt', '＞'), O('gte', '≥'), O('lt', '＜'), O('lte', '≤'), O('between', '介於', 2)], date: DATE, check: [O('checked', '有勾', 0), O('unchecked', '沒勾', 0)],
  option: [O('in', '是', 1, 'options'), O('notIn', '不是', 1, 'options')], many: [O('in', '有', 1, 'options'), O('all', '全都有', 1, 'options'), O('notIn', '沒有', 1, 'options')], link: [O('in', '是', 1, 'objects'), O('notIn', '不是', 1, 'objects')], file: []
};
export const opsOf = (f) => { const k = kindOf(f); return k === 'check' ? SETS.check : [...SETS[k], ...END]; };
export const opInfo = (f, op) => opsOf(f).find((o) => o.op === op) || opsOf(f)[0];
export const newRule = (f) => { const o = opsOf(f)[0]; return { field: f.id, op: o.op, value: o.input === 'options' || o.input === 'objects' ? [] : '' }; };
export const ruleReady = (f, r) => { const o = opInfo(f, r.op); if (!o.args) return true; if (Array.isArray(r.value)) return o.args === 2 ? r.value[0] !== '' && r.value[1] !== '' && r.value[0] != null && r.value[1] != null : r.value.length > 0; return r.value !== '' && r.value != null; };

// 一條規則 → (值) => 要不要。填到一半的規則當作沒有
function rule(f, r, ctx) {
  const k = kindOf(f), op = r.op, v = r.value; if (!ruleReady(f, r)) return null;
  if (op === 'empty') return isEmpty; if (op === 'filled') return (x) => !isEmpty(x); if (op === 'checked') return (x) => !!x; if (op === 'unchecked') return (x) => !x;
  if (k === 'number') { const n = Number(Array.isArray(v) ? v[0] : v), m = Number(v?.[1]), g = { eq: (x) => x === n, ne: (x) => x !== n, gt: (x) => x > n, gte: (x) => x >= n, lt: (x) => x < n, lte: (x) => x <= n, between: (x) => x >= Math.min(n, m) && x <= Math.max(n, m) }[op] || ((x) => x === n); return op === 'ne' ? (x) => x !== n : (x) => typeof x === 'number' && g(x); }
  if (k === 'date') {
    const t = ctx.today, w = startOfWeek(t, ctx.weekStart), days = Math.max(0, +v || 0), make = { eq: () => [v, v], before: () => [null, addDays(v, -1)], after: () => [addDays(v, 1), null], between: () => [v[0], v[1]], today: () => [t, t], thisWeek: () => [w, addDays(w, 6)], thisMonth: () => [startOfMonth(t), endOfMonth(t)], past: () => [addDays(t, -days), t], next: () => [t, addDays(t, days)], overdue: () => [null, addDays(t, -1)] }[op]; if (!make) return null; let [a, b] = make(); if (a && b && a > b) [a, b] = [b, a];
    return (x) => { if (!x) return false; const s = dayOf(x), e = (typeof x === 'object' && x.end && dayOf(x.end)) || s; return !!s && (!a || e >= a) && (!b || s <= b); };
  }
  if (k === 'option' || k === 'many' || k === 'link') {
    const want = [].concat(v).map((x) => (k === 'link' ? x : optionOf(f, x)?.id ?? x)), set = new Set(want), hit = (x) => (Array.isArray(x) ? x.some((y) => set.has(y)) : set.has(x) || (f.options && set.has(optionOf(f, x)?.id)));
    if (op === 'notIn' || op === 'ne' || op === 'lacks') return (x) => !hit(x); if (op === 'all') return (x) => want.every((y) => [].concat(x ?? []).includes(y)); return hit;
  }
  const q = String(v).toLowerCase(), str = (x) => textOf(f, x, ctx.name).toLowerCase();
  return { has: (x) => str(x).includes(q), lacks: (x) => !str(x).includes(q), eq: (x) => str(x) === q, ne: (x) => str(x) !== q, starts: (x) => str(x).startsWith(q), ends: (x) => str(x).endsWith(q) }[op] || null;
}
export function compileFilter(source, filter, ctx) {
  if (!filter?.rules?.length) return null; const tests = filter.rules.map((r) => { if (r.rules) return compileFilter(source, r, ctx); const f = source.fields.find((x) => x.id === r.field), t = f && rule(f, r, ctx); return t ? (o) => t(source.get(o, f.id)) : null; }).filter(Boolean);
  if (!tests.length) return null; if (tests.length === 1) return tests[0]; return filter.op === 'or' ? (o) => { for (const t of tests) if (t(o)) return true; return false; } : (o) => { for (const t of tests) if (!t(o)) return false; return true; };
}
export const countRules = (f) => (f?.rules || []).reduce((n, r) => n + (r.rules ? countRules(r) : 1), 0);

// 搜尋：每個詞都要找得到（順序不拘）。文字會先算好留著，打字時不用重算
const words = new WeakMap();
function haystack(source, o, name) { const old = words.get(o); if (old && old.f === source.fields) return old.t; const t = source.fields.map((f) => (f.type === 'formula' || f.type === 'rollup' || f.type === 'image' ? '' : textOf(f, source.get(o, f.id), name))).join('\n').toLowerCase(); words.set(o, { f: source.fields, t }); return t; }

const ctxOf = (source, ctx) => ({ today: today(), weekStart: 1, name: source.name_ || source.label || String, ...ctx });
export function applyView(source, view, { query = '', group = true, ...more } = {}) {
  const ctx = ctxOf(source, more), test = compileFilter(source, view.filter, ctx), q = query.trim().toLowerCase().split(/\s+/).filter(Boolean); let items = source.items;
  if (test) items = items.filter(test); if (q.length) items = items.filter((o) => { const t = haystack(source, o, ctx.name); return q.every((w) => t.includes(w)); });
  items = sortItems(source, items, view.sort, ctx); const total = items.length; if (view.limit) items = items.slice(0, view.limit);
  return { items, total, groups: group && view.group ? groupItems(source, items, view.group, view.opts, ctx) : null };
}
export function sortItems(source, items, sort, ctx = ctxOf(source)) {
  const by = (sort || []).map((s) => ({ f: source.fields.find((x) => x.id === s.field), dir: s.dir === 'desc' ? -1 : 1 })).filter((s) => s.f); if (!by.length) return items;
  const rows = items.map((o, i) => ({ o, i, k: by.map((s) => sortKey(s.f, source.get(o, s.f.id), ctx.name)) }));
  return rows.sort((a, b) => { for (let i = 0; i < by.length; i++) { const c = compareKeys(a.k[i], b.k[i], by[i].dir); if (c) return c; } return a.i - b.i; }).map((r) => r.o);
}

// ── 分組 ──
export const UNITS = [['rel', '遠近'], ['day', DAY], ['week', '週'], ['month', '月'], ['year', '年']];
const REL = [['past', '已經過了'], ['today', '今天'], ['tomorrow', '明天'], ['week', '這週'], ['nextweek', '下週'], ['later', '之後']];
const relOf = (d, t, ws) => { const w = startOfWeek(t, ws); return d < t ? 'past' : d === t ? 'today' : d === addDays(t, 1) ? 'tomorrow' : d <= addDays(w, 6) ? 'week' : d <= addDays(w, 13) ? 'nextweek' : 'later'; };
const relDay = (id, t, ws) => { const w = startOfWeek(t, ws); return { past: addDays(t, -1), today: t, tomorrow: addDays(t, 1), week: addDays(w, 6) > t ? addDays(w, 6) : t, nextweek: addDays(w, 7), later: addDays(w, 14) }[id]; };
function bucket(d, unit, ws) { if (unit === 'day') return [d, fmtDate(d)]; if (unit === 'week') { const w = startOfWeek(d, ws); return [w, `${+w.slice(5, 7)}/${+w.slice(8)} – ${(+addDays(w, 6).slice(5, 7))}/${+addDays(w, 6).slice(8)}`]; } if (unit === 'year') return [d.slice(0, 4), d.slice(0, 4) + ' 年']; return [d.slice(0, 7), `${d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月`]; }
// 把日期搬進另一組：同月的第幾天、同週的星期幾盡量留著
const into = (old, id, unit, t, ws) => { const d = dayOf(old), tail = typeof old === 'string' && old.length > 10 ? old.slice(10) : '', day = unit === 'rel' ? relDay(id, t, ws) : unit === 'day' ? id : unit === 'week' ? addDays(id, d ? weekday(d) - 1 : 0) : unit === 'year' ? id + (d ? d.slice(4) : '-01-01') : id + '-' + String(Math.min(d ? +d.slice(8) : 1, +endOfMonth(id + '-01').slice(8))).padStart(2, '0'); if (old && typeof old === 'object') return shift(old, diffDays(dayOf(old.start) || day, day)); return day + tail; };
export const shiftDay = (v, n) => { if (!v || !n) return v; if (v.length === 10) return addDays(v, n); const d = toDate(v); d.setDate(d.getDate() + n); return v.length > 16 ? toISO(d) : ymd(d) + v.slice(10); };       // 帶時區的 ISO（日程）整串重寫，跨夏令時間才不會差一小時
export const shift = (v, n) => ({ ...v, start: shiftDay(v.start, n), end: v.end ? shiftDay(v.end, n) : v.end });

function steps(list) { const v = list.filter((x) => typeof x === 'number'); if (new Set(v).size <= 12) return null; const lo = Math.min(...v), hi = Math.max(...v), raw = (hi - lo) / 6, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= raw); return { s, from: Math.floor(lo / s) * s }; }
export function groupItems(source, items, fieldId, opts = {}, ctx = ctxOf(source)) {
  const f = source.fields.find((x) => x.id === fieldId); if (!f) return null; const k = kindOf(f), map = new Map(), unit = opts?.groupUnit || (k === 'date' ? (f.id === 'due' || f.future ? 'rel' : 'month') : null), put = (id, g) => { if (!map.has(id)) map.set(id, { id, items: [], ...g() }); return map.get(id); };
  if (k === 'option' || (f.type === 'multi' && f.options)) for (const o of f.options || []) put(o.id, () => ({ name: o.name, color: o.color, value: f.type === 'multi' ? [o.id] : o.id, done: o.done })); if (k === 'check') { put('1', () => ({ name: f.name, value: true })); put('0', () => ({ name: '沒勾', value: false })); }
  if (k === 'date' && unit === 'rel') REL.forEach(([id, name]) => put(id, () => ({ name, value: id }))); const vals = items.map((o) => source.get(o, f.id)), st = k === 'number' ? steps(vals) : null;
  items.forEach((o, i) => {
    const v = vals[i]; if (k === 'check') { map.get(v ? '1' : '0').items.push(o); return; } if (isEmpty(v) && v !== 0) { put('', () => ({ name: `沒有${f.name}`, value: null })).items.push(o); return; }
    if (k === 'date') { const d = dayOf(v), [id, name] = unit === 'rel' ? [relOf(d, ctx.today, ctx.weekStart)] : bucket(d, unit, ctx.weekStart); put(id, () => ({ name, value: id })).items.push(o); return; }
    if (k === 'number') { if (st) { const a = Math.floor((v - st.from) / st.s) * st.s + st.from; put(a, () => ({ name: `${numText(f, a)} – ${numText(f, a + st.s)}`, value: a })).items.push(o); } else put(v, () => ({ name: numText(f, v), value: v })).items.push(o); return; }
    for (const x of [].concat(v)) { const op = f.options && optionOf(f, x), id = op?.id ?? x; put(id, () => ({ name: op?.name || textOf(f, isMany(f) ? [x] : x, ctx.name) || String(x), color: op?.color, value: isMany(f) ? [x] : x })).items.push(o); }
  });
  let out = [...map.values()]; const none = out.find((g) => g.id === ''); out = out.filter((g) => g.id !== '');
  if (k === 'date' && unit !== 'rel') out.sort((a, b) => (a.id < b.id ? -1 : 1) * (opts?.groupDir === 'desc' || (f.type === 'created' || f.type === 'updated') ? -1 : 1)); else if (k === 'number') out.sort((a, b) => a.value - b.value); else if (!f.options && k !== 'check' && k !== 'date') out.sort((a, b) => b.items.length - a.items.length || (a.name < b.name ? -1 : 1));
  if (opts?.groupOrder?.length) { const at = new Map(opts.groupOrder.map((id, i) => [id, i])); out.sort((a, b) => (at.get(a.id) ?? 999) - (at.get(b.id) ?? 999)); }
  if (none) out.push(none); if (opts?.hideEmpty || (k === 'date' && unit === 'rel' && opts?.hideEmpty !== false)) out = out.filter((g) => g.items.length);
  for (const g of out) g.put = (item) => { if (g.id === '') return isMany(f) ? [] : null; const old = item ? source.get(item, f.id) : null; if (k === 'date') return into(old, g.value, unit, ctx.today, ctx.weekStart); return g.value; };
  return out;
}

// 新增一筆的時候，照目前的篩選與所在的那一組先填好，不然一加進去就看不見了
export function seedValues(source, view, group) {
  const out = {}, walk = (f) => { if (!f || (f.op === 'or' && f.rules.length > 1)) return; for (const r of f.rules) { if (r.rules) { walk(r); continue; } const x = source.fields.find((y) => y.id === r.field); if (!x || x.type === 'formula' || x.type === 'rollup' || !ruleReady(x, r)) continue; const v = r.value;
    if (r.op === 'in' || r.op === 'all') out[x.id] = isMany(x) ? (r.op === 'all' ? [...v] : [v[0]]) : [].concat(v)[0]; else if (r.op === 'eq') out[x.id] = kindOf(x) === 'number' ? Number(v) : v; else if (r.op === 'checked') out[x.id] = true; else if (r.op === 'today' || r.op === 'thisWeek' || r.op === 'next' || r.op === 'thisMonth') out[x.id] = today(); } };
  walk(view.filter); if (group && view.group) out[view.group] = group.put(null); return out;
}

// ── 一欄的統計 ──
const C = (fn, name, kinds) => ({ fn, name, kinds });
export const CALCS = [C('count', '總數'), C('filled', '有填的'), C('empty', '沒填的'), C('filledPct', '有填的比例'), C('unique', '不重複的'), C('sum', '加總', ['number']), C('avg', '平均', ['number']), C('median', '中位數', ['number']), C('min', '最小', ['number']), C('max', '最大', ['number']), C('range', '範圍', ['number']), C('checked', '有勾的', ['check']), C('checkedPct', '有勾的比例', ['check']), C('earliest', '最早', ['date']), C('latest', '最晚', ['date'])];
export const calcsOf = (f) => CALCS.filter((c) => !c.kinds || c.kinds.includes(kindOf(f)));
export function calc(source, f, items, fn) {
  if (fn === 'count') return items.length; const all = items.map((o) => source.get(o, f.id)), v = all.filter((x) => !isEmpty(x) || x === 0);
  if (fn === 'filled' || fn === 'checked') return v.length; if (fn === 'empty') return all.length - v.length; if (fn === 'filledPct' || fn === 'checkedPct') return all.length ? Math.round((v.length / all.length) * 1000) / 10 : 0; if (fn === 'unique') return new Set(v.flat().map((x) => (typeof x === 'object' ? JSON.stringify(x) : x))).size;
  if (fn === 'earliest' || fn === 'latest') { const d = v.map(dayOf).filter(Boolean).sort(); return d[fn === 'earliest' ? 0 : d.length - 1] || null; } const n = v.filter((x) => typeof x === 'number'); if (!n.length) return null; const s = n.reduce((a, b) => a + b, 0), r = (x) => +x.toFixed(10);
  if (fn === 'sum') return r(s); if (fn === 'avg') return r(s / n.length); if (fn === 'min') return n.reduce((a, b) => (b < a ? b : a)); if (fn === 'max') return n.reduce((a, b) => (b > a ? b : a)); if (fn === 'range') return r(n.reduce((a, b) => (b > a ? b : a)) - n.reduce((a, b) => (b < a ? b : a)));
  if (fn === 'median') { const o = n.slice().sort((a, b) => a - b), i = o.length >> 1; return o.length % 2 ? o[i] : r((o[i - 1] + o[i]) / 2); } return null;
}
export function calcText(f, fn, v) { if (v == null) return '—'; if (/Pct$/.test(fn)) return v + '%'; if (['sum', 'avg', 'median', 'min', 'max', 'range'].includes(fn)) return numText(fn === 'avg' && f.format?.digits == null ? { ...f, format: { ...f.format, digits: Math.abs(v) >= 10 ? 1 : Math.max(1, Math.min(2, digitsOf(f, v))) } } : f, v); if (fn === 'earliest' || fn === 'latest') return fmtDate(v); return v.toLocaleString('zh-TW'); }
