// {{…}} 看得到的東西，以及資料表的查詢與統計。純函式：來源（source）可以是真的資料庫，也可以是記憶體裡的假資料。
//   rowView(source, item)   一筆資料變成好寫的樣子：選項是名稱、關聯可以再往下拿
//   tableView(source)       {{movies.count}} {{movies.by.status.已看完}} {{movies.sum.score}}
//   queryRows(source, data, 解析) → { items, total }　calcOf(…) 一個數字　groupRows(…) 圖表要的 [{ name, value }]
//   toField(source, 欄位, 值)  把表單、步驟給的值變成欄位存的樣子；看不懂就丟白話的錯
import { normalize, isErr, isEmpty, optionOf, fromText, toText as fieldText, typeInfo } from '../views/fields.mjs';
import { applyView, familyOf, opInfo } from '../views/filter.mjs';
import { startOfWeek, dateOf, today } from '../core/time.mjs';
import { list } from './spec.mjs';

const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
const views = new WeakMap(), rows = new WeakMap(), info = new WeakMap();
/** 這個值是不是某一筆資料的樣子；是的話回 { source, item } */
export const rowInfo = (v) => (v && typeof v === 'object' ? info.get(v) || null : null);
export const fieldOf = (source, id) => (id === 'title' ? source.fields.find((f) => f.main) : source.field(id) || source.fields.find((f) => f.name === id)) || null;

export function rowView(source, item) {
  if (!item || !source) return item || null; let m = rows.get(source); if (!m) rows.set(source, m = new WeakMap()); let v = m.get(item); if (v) return v;
  v = {}; const get = (k, fn) => Object.defineProperty(v, k, { get: fn, enumerable: true, configurable: true });
  get('id', () => item.id); get('createdAt', () => item.createdAt || null); get('updatedAt', () => item.updatedAt || null); for (const f of source.fields) get(f.main ? 'title' : f.id, () => shown(source, item, f));
  for (const f of source.fields) if (!f.main && !Object.prototype.hasOwnProperty.call(v, f.name) && !/[\s.[\]]/.test(f.name)) Object.defineProperty(v, f.name, { get: () => shown(source, item, f), enumerable: false });   // 用欄位的名字也拿得到
  m.set(item, v); info.set(v, { source, item }); return v;
}
function shown(source, item, f) {
  const v = source.get(item, f.id); if (isErr(v) || v === undefined) return null;
  switch (f.type) {
    case 'select': case 'status': return v ? optionOf(f, v)?.name ?? null : null; case 'multi': return list(v).map((x) => optionOf(f, x)?.name).filter(Boolean);
    case 'relation': case 'person': { const other = f.type === 'relation' ? source.related?.(f) : null, all = list(v).map((id) => { const o = other?.item(id); return o ? rowView(other, o) : { id, title: source.nameOf?.(id) || String(id) }; }); return f.relation?.many === false ? all[0] || null : all; }
    default: return v;
  }
}
const numbers = (source, items, f) => items.map((it) => { const v = source.get(it, f.id); return f.type === 'check' ? +!!v : typeof v === 'number' ? v : null; }).filter((v) => v !== null);
const STAT = { sum: (l) => l.reduce((a, b) => a + b, 0), avg: (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null), min: (l) => (l.length ? l.reduce((a, b) => Math.min(a, b)) : null), max: (l) => (l.length ? l.reduce((a, b) => Math.max(a, b)) : null), median: (l) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; } };
const tidy = (n) => (typeof n === 'number' ? +n.toFixed(6) : n);
const isNumeric = (f) => ['number', 'check'].includes(typeInfo(f.type).family) || ['formula', 'rollup'].includes(f.type);

export function tableView(source) {
  if (!source) return null; let v = views.get(source); if (v) return v; v = {}; views.set(source, v);
  const lazy = (o, k, fn) => { let done = false, val; Object.defineProperty(o, k, { enumerable: true, configurable: true, get: () => { if (!done) { val = fn(); done = true; } return val; } }); }, box = (names, fn) => { const o = {}; for (const f of names) { lazy(o, f.id, () => fn(f)); if (!(f.name in o) && !/[\s.[\]]/.test(f.name)) lazy(o, f.name, () => fn(f)); } return o; };
  lazy(v, 'count', () => source.items.length); lazy(v, 'rows', () => source.items.map((it) => rowView(source, it))); lazy(v, 'first', () => (source.items.length ? rowView(source, source.items[0]) : null)); lazy(v, 'last', () => (source.items.length ? rowView(source, source.items.at(-1)) : null)); lazy(v, 'name', () => source.name);
  for (const k of Object.keys(STAT)) lazy(v, k, () => box(source.fields.filter(isNumeric), (f) => tidy(STAT[k](numbers(source, source.items, f)))));
  lazy(v, 'by', () => box(source.fields.filter((f) => ['select', 'status', 'multi', 'tags', 'check'].includes(f.type)), (f) => { const o = {}; for (const x of f.options || []) o[x.name] = 0; for (const it of source.items) for (const k of f.type === 'check' ? [source.get(it, f.id) ? 'true' : 'false'] : list(f.type === 'tags' ? source.get(it, f.id) : shown(source, it, f))) o[k] = (o[k] || 0) + 1; for (const x of f.options || []) if (!(x.id in o)) o[x.id] = o[x.name]; return o; }));
  lazy(v, 'done', () => source.items.filter((it) => source.done?.(it)).length); return v;
}

// ---------- 篩選 ----------
const DEFAULT_OP = { text: 'eq', number: 'eq', date: 'eq', range: 'eq', check: 'eq', time: 'eq', option: 'in', options: 'has', tags: 'has', refs: 'has', file: 'filled' };
const OP_ALIAS = { '=': 'eq', '==': 'eq', '!=': 'ne', '>': 'gt', '>=': 'gte', '<': 'lt', '<=': 'lte', contains: 'has', includes: 'has', not: 'ne', is: 'eq', like: 'has' };
const fits = { option: { eq: 'in', has: 'in', ne: 'nin', lacks: 'nin' }, options: { eq: 'has', in: 'has', ne: 'lacks', nin: 'lacks' }, tags: { eq: 'has', in: 'has', ne: 'lacks', nin: 'lacks' }, refs: { eq: 'has', in: 'has', ne: 'lacks', nin: 'lacks' }, date: { gt: 'after', lt: 'before' }, range: { gt: 'after', lt: 'before', gte: 'after', lte: 'before' }, time: { gt: 'after', lt: 'before', gte: 'after', lte: 'before' }, text: {}, number: { in: 'eq' }, check: {}, file: { eq: 'has' } };
/** 簡寫或完整的條件 → views/ 的條件。值是空的那一條會被略過 */
export function toFilter(source, filter, resolve = (v) => v) {
  if (typeof filter === 'string') filter = resolve(filter); if (!plain(filter)) return null;
  const rules = filter.rules ? filter.rules.map((r) => (r.rules ? toFilter(source, r, resolve) : rule(source, r.field, r.op, resolve(r.value)))) : Object.entries(filter).flatMap(([k, v]) => { const x = resolve(v); return plain(x) && !rowInfo(x) && Object.keys(x).length ? Object.entries(x).map(([op, y]) => rule(source, k, op, y)) : [rule(source, k, null, x)]; });
  const good = rules.filter(Boolean); return good.length ? { op: filter.op === 'or' ? 'or' : 'and', rules: good } : null;
}
function rule(source, id, op, value) {
  const f = fieldOf(source, id); if (!f) throw new Error(`「${source.name}」沒有「${id}」這個欄位。`); const fam = familyOf(f, source); if (op) op = OP_ALIAS[op] || op;
  if (fam === 'date' && !op && typeof value === 'string' && value && opInfo(f, value, source)?.id === value) return { field: f.id, op: value };
  op = op ? fits[fam]?.[op] || op : DEFAULT_OP[fam] || 'eq'; const need = opInfo(f, op, source); if (!need) throw new Error(`「${f.name}」不能用「${op}」這種條件。`); if (!need.input) return fam === 'check' ? (value === '' || value === null || value === undefined ? null : { field: f.id, op, value: value !== false && value !== 'false' }) : value === false ? null : { field: f.id, op };
  const asValue = (x) => { const r = rowInfo(x); return r ? r.item.id : x; }; let v = Array.isArray(value) ? value.map(asValue) : asValue(value); const none = (x) => x === null || x === undefined || x === ''; if (none(v) || (Array.isArray(v) && !v.some((x) => !none(x)))) return null;
  if (fam === 'option' || fam === 'options') v = list(v).map((x) => f.options?.find((o) => o.id === x || o.name === x)?.id ?? x); else if (fam === 'refs') v = list(v).map((x) => source.idOf?.(x, f) || x); else if (fam === 'number') v = Array.isArray(v) ? v.map(Number) : Number(v); else if (fam === 'text' && Array.isArray(v)) return { op: 'or', rules: v.map((x) => ({ field: f.id, op, value: x })) };
  return { field: f.id, op, value: v };
}
// 畫面上打一個字，每個清單都會重問一次；資料沒變（同一個來源物件）就用剛剛算好的
const asked = new WeakMap();
function ask(source, view, query) { let m = asked.get(source); if (!m) asked.set(source, m = new Map()); const key = JSON.stringify([view, query, today()]); let r = m.get(key); if (!r) { r = applyView(source, view, { query }); if (m.size > 60) m.clear(); m.set(key, r); } return r; }
/** 照節點的 data 查：filter、search、sort、limit */
export function queryRows(source, data = {}, resolve = (v) => v) {
  const want = list(resolve(data.sort)).map((s) => (typeof s === 'string' ? (s.startsWith('-') ? { field: s.slice(1), dir: 'desc' } : { field: s, dir: 'asc' }) : s)), stamp = /^(created|updated)(At)?$/.exec(want[0]?.field || ''), sort = want.map((s) => ({ ...s, field: fieldOf(source, s.field)?.id })).filter((s) => s.field), search = data.search === undefined ? '' : resolve(data.search), limit = +resolve(data.limit) || 0;
  const r = ask(source, { filter: toFilter(source, data.filter, resolve), sort: stamp ? [] : sort, limit: stamp ? 0 : limit }, search === null || search === undefined ? '' : String(search)); if (!stamp || fieldOf(source, want[0].field)) return { items: r.items, total: r.total };
  // 加入、修改的時間不是欄位，自己排；同一刻加的照原本的先後
  const key = stamp[1] + 'At', sign = want[0].dir === 'desc' ? -1 : 1, l = r.items.map((it, i) => [it, i]).sort(([a, i], [b, j]) => (a[key] === b[key] ? i - j : (a[key] || '') < (b[key] || '') ? -sign : sign)).map(([it]) => it); return { items: limit ? l.slice(0, limit) : l, total: r.total };
}

// ---------- 統計 ----------
export function calcOf(source, items, { calc = 'count', field, where } = {}, resolve = (v) => v) {
  if (calc === 'count') return items.length; if (calc === 'percent') { if (!items.length) return 0; const hit = where ? queryRows({ ...source, items }, { filter: where }, resolve).items.length : items.filter((it) => source.done?.(it)).length; return Math.round((hit / items.length) * 100); }
  const f = fieldOf(source, field); if (!f) return null; if (calc === 'unique') return new Set(items.flatMap((it) => list(source.get(it, f.id))).map((x) => String(x))).size; if (calc === 'filled') return items.filter((it) => !isEmpty(source.get(it, f.id))).length; return tidy(STAT[calc]?.(numbers(source, items, f)) ?? null);
}
export function groupRows(source, items, { group, bucket, calc = 'count', field, where } = {}, resolve = (v) => v) {
  const f = fieldOf(source, group); if (!f) { const by = new Map(); for (const it of items) { const n = it.title || '沒有名稱', k = fieldOf(source, field); by.set(it.id, { name: n, value: k ? numbers(source, [it], k)[0] ?? null : 1, items: [it] }); } return [...by.values()]; }
  const fam = familyOf(f, source), dated = fam === 'date' || fam === 'range', m = new Map(), add = (k, name, it, extra) => { if (!m.has(k)) m.set(k, { name, ...extra, items: [] }); if (it) m.get(k).items.push(it); };
  if (f.options) for (const o of f.options) add(o.id, o.name, null, { tone: o.color });
  for (const it of items) { const v = source.get(it, f.id), all = f.options ? list(v) : dated ? [bucketOf(v, bucket)] : Array.isArray(v) ? v : [v]; for (const x of all.length ? all : [null]) { if (x === null || x === undefined || x === '') { if (!dated) add('', '沒有填', it, { tone: 'gray' }); continue; } const o = f.options && optionOf(f, x); add(String(x), o ? o.name : fam === 'refs' ? source.nameOf?.(x) || String(x) : fam === 'check' ? (x ? '是' : '否') : String(x), it, o ? { tone: o.color } : dated ? { date: String(x) } : null); } }
  const out = [...m.values()].map((g) => ({ ...g, value: calcOf(source, g.items, { calc, field, where }, resolve) ?? 0 })); return dated ? out.sort((a, b) => (a.date < b.date ? -1 : 1)) : out;
}
const bucketOf = (v, by = 'day') => { const d = v && typeof v === 'object' ? v.start || v.end : v; if (!d) return null; const day = dateOf(d); return by === 'week' ? startOfWeek(day) : by === 'month' ? day.slice(0, 7) : by === 'year' ? day.slice(0, 4) : day; };

// ---------- 寫進欄位 ----------
const LOOSE = new Set(['text', 'longtext', 'email', 'phone', 'url', 'color', 'json', 'formula', 'rollup']);
export function toField(source, f, value) {
  const one = (x) => { const r = rowInfo(x); return r ? r.item.id : x; }; let v = Array.isArray(value) ? value.map(one) : one(value); if (v === undefined || v === null || v === '') return normalize(f, null);
  if (['select', 'status', 'multi'].includes(f.type)) { const ids = list(typeof v === 'string' && f.type === 'multi' ? v.split(/[、,，\n]+/).map((s) => s.trim()).filter(Boolean) : v).map((x) => { const o = f.options?.find((y) => y.id === x || y.name === String(x).trim()); if (!o) throw new Error(`「${f.name}」沒有「${x}」這個選項，可以選：${(f.options || []).map((y) => y.name).join('、') || '（還沒有選項）'}。`); return o.id; }); return f.type === 'multi' ? ids : ids[0]; }
  if (['relation', 'person'].includes(f.type)) return list(v).map((x) => source.idOf?.(plain(x) ? x.id : x, f) || (() => { throw new Error(`「${f.name}」找不到「${plain(x) ? x.title || x.id : x}」。`); })());
  if (f.type === 'tags' && typeof v !== 'string') return list(v).map(String); if (f.type === 'image' || f.type === 'file') return normalize(f, typeof v === 'string' ? list(v) : v);
  if (f.type === 'date' && v === 'now') return new Date().toISOString(); if (typeof v === 'string' && !LOOSE.has(f.type)) { const r = fromText(f, v, { idOf: source.idOf }); if (r.bad) throw new Error(`「${f.name}」看不懂「${v.slice(0, 20)}」。`); return r.value; }
  if (typeof v === 'object' && LOOSE.has(f.type) && f.type !== 'json') v = Array.isArray(v) ? v.join('、') : JSON.stringify(v); return LOOSE.has(f.type) && f.type !== 'json' ? String(v) : normalize(f, v);
}
export function toValues(source, values = {}, resolve = (v) => v) { const out = {}; for (const [k, raw] of Object.entries(values)) { const f = fieldOf(source, k); if (!f) throw new Error(`「${source.name}」沒有「${k}」這個欄位。`); const v = resolve(raw); out[f.main ? 'title' : f.id] = f.main ? String(v ?? '') : toField(source, f, v); } return out; }

/** 送到外面（網址、程式、除錯）前變成單純的 JSON；一筆資料只留看得懂的欄位，不會繞圈 */
export function toPlain(v, depth = 0) {
  if (v === undefined || typeof v === 'function') return null; if (v === null || typeof v !== 'object') return v; if (depth > 6) return null; const r = rowInfo(v);
  if (r) return depth > 1 ? { id: r.item.id, title: r.item.title } : Object.fromEntries(Object.keys(v).map((k) => { const x = v[k]; return [k, plain(x) && rowInfo(x) ? x.title : Array.isArray(x) && x.some(rowInfo) ? x.map((y) => y.title) : toPlain(x, depth + 1)]; }));
  if (Array.isArray(v)) return v.slice(0, 2000).map((x) => toPlain(x, depth + 1)); return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toPlain(x, depth + 1)]));
}
/** 欄位裡的值變成給人看的字 */
export const textOf = (source, item, id) => { const f = fieldOf(source, id); return f ? fieldText(f, source.get(item, f.id), source) : ''; };
