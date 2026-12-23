// 篩選、排序、分組：純函式，Node 可測。視圖元件、匯出、芝芝查資料庫都用同一份，結果才會一樣。
//
//   applyView(source, view, { query, today }) → { items, groups, total }　沒有分組時 groups 是 []
//   source 只需要 { items, fields, get(item, 欄位id), nameOf?(id), familyOf?(欄位) }
//   view.filter = { op:'and'|'or', rules:[{ field, op, value } 或巢狀的 filter] }；view.sort = [{ field, dir:'asc'|'desc' }]；view.group = 欄位id
//   日期分組的單位放 view.opts.by：'near'（過期、今天、明天…，預設）day week month year
import { typeInfo, toText, sortKey, compareKeys, isEmpty, isErr, optionOf, compareText, TONES } from './fields.mjs';
import { addDays, addMonths, startOfWeek, startOfMonth, endOfMonth, dateOf, today as todayOf, fmtRelDay } from '../core/time.mjs';

// ---------- 條件 ----------
// input：要填什麼；沒有 input 的條件（空白、今天…）選了就生效
const O = (id, name, input) => ({ id, name, input });
const EMPTY = [O('empty', '沒有填'), O('filled', '有填')];
const TEXT = [O('has', '包含', 'text'), O('lacks', '不包含', 'text'), O('eq', '就是', 'text'), O('ne', '不是', 'text'), O('starts', '開頭是', 'text'), O('ends', '結尾是', 'text'), ...EMPTY];
const NUMBER = [O('eq', '等於', 'number'), O('ne', '不等於', 'number'), O('gt', '大於', 'number'), O('gte', '大於等於', 'number'), O('lt', '小於', 'number'), O('lte', '小於等於', 'number'), O('between', '介於', 'numbers'), ...EMPTY];
const PERIODS = [O('today', '是今天'), O('tomorrow', '是明天'), O('yesterday', '是昨天'), O('thisWeek', '在這週'), O('nextWeek', '在下週'), O('lastWeek', '在上週'), O('thisMonth', '在這個月'), O('nextMonth', '在下個月'), O('lastMonth', '在上個月'), O('thisYear', '在今年')];
const DATE = [O('next', '在接下來幾天', 'days'), O('last', '在過去幾天', 'days'), ...PERIODS, O('eq', '就是', 'date'), O('before', '早於', 'date'), O('after', '晚於', 'date'), O('lte', '不晚於', 'date'), O('gte', '不早於', 'date'), O('between', '介於', 'dates'), O('past', '已經過了'), O('future', '還沒到'), ...EMPTY];
export const OPS = {
  text: TEXT, number: NUMBER, date: DATE, range: DATE.filter((o) => !['lte', 'gte'].includes(o.id)),
  check: [O('eq', '已勾選'), O('ne', '沒勾選')], time: [O('eq', '就是', 'time'), O('before', '早於', 'time'), O('after', '晚於', 'time'), ...EMPTY],
  option: [O('in', '是', 'options'), O('nin', '不是', 'options'), ...EMPTY], options: [O('has', '包含', 'options'), O('lacks', '不包含', 'options'), O('all', '全部都有', 'options'), ...EMPTY],
  tags: [O('has', '包含', 'tags'), O('lacks', '不包含', 'tags'), ...EMPTY], refs: [O('has', '包含', 'refs'), O('lacks', '不包含', 'refs'), ...EMPTY], file: [O('filled', '有檔案'), O('empty', '沒有檔案'), O('has', '檔名包含', 'text')]
};
export const familyOf = (field, source) => { const f = typeInfo(field.type).family; return f === 'any' ? source?.familyOf?.(field) || 'text' : f; };
export const opsFor = (field, source) => OPS[familyOf(field, source)] || TEXT;
export const opInfo = (field, op, source) => opsFor(field, source).find((o) => o.id === op) || Object.values(OPS).flat().find((o) => o.id === op);

const many = (v) => (v === null || v === undefined || v === '' ? [] : Array.isArray(v) ? v : [v]);
const noValue = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.some((x) => x !== null && x !== undefined && x !== ''));
/** 「接下來 7 天」這類條件 → [從, 到]（含頭尾）。 */
export function periodOf(op, value, t, first = 1) {
  const n = Math.max(1, Math.round(+value || 7)), w = startOfWeek(t, first), m = startOfMonth(t);
  return { today: [t, t], tomorrow: [addDays(t, 1), addDays(t, 1)], yesterday: [addDays(t, -1), addDays(t, -1)], thisWeek: [w, addDays(w, 6)], nextWeek: [addDays(w, 7), addDays(w, 13)], lastWeek: [addDays(w, -7), addDays(w, -1)], thisMonth: [m, endOfMonth(t)], nextMonth: [addMonths(m, 1), endOfMonth(addMonths(m, 1))], lastMonth: [addMonths(m, -1), endOfMonth(addMonths(m, -1))], thisYear: [t.slice(0, 4) + '-01-01', t.slice(0, 4) + '-12-31'],
    next: [t, addDays(t, n - 1)], last: [addDays(t, 1 - n), t], past: ['0000', addDays(t, -1)], future: [addDays(t, 1), '9999'], eq: [value, value], before: ['0000', value && addDays(value, -1)], after: [value && addDays(value, 1), '9999'], lte: ['0000', value], gte: [value, '9999'], between: Array.isArray(value) ? [value[0] || '0000', value[1] || '9999'] : null }[op] || null;
}
const T = {
  number: (v, op, w) => { if (typeof v !== 'number') return op === 'ne'; const a = +many(w)[0], b = +many(w)[1]; return { eq: v === a, ne: v !== a, gt: v > a, gte: v >= a, lt: v < a, lte: v <= a, between: (noValue(many(w)[0]) || v >= a) && (noValue(many(w)[1]) || v <= b) }[op]; },
  time: (v, op, w) => ({ eq: v === w, before: v < w, after: v > w })[op],
  check: (v, op, w) => { const want = op === 'ne' ? w === false : w !== false; return !!v === want; },
  option: (v, op, w) => { const has = many(w).includes(v); return op === 'nin' || op === 'ne' ? !has : has; },
  list: (v, op, w) => { const want = many(w), l = many(v); return op === 'lacks' || op === 'ne' ? !want.some((x) => l.includes(x)) : op === 'all' ? want.every((x) => l.includes(x)) : want.some((x) => l.includes(x)); },
  text: (v, op, w) => { const s = String(w).trim().toLowerCase(), t = v.toLowerCase(); return { has: t.includes(s), lacks: !t.includes(s), eq: t === s, ne: t !== s, starts: t.startsWith(s), ends: t.endsWith(s) }[op]; }
};
/** 一條條件 → 檢查函式；還沒填完的條件回 null（當作沒有這條）。 */
function ruleTest(rule, source, ctx) {
  const f = source.fields.find((x) => x.id === rule.field); if (!f) return null;
  const fam = familyOf(f, source), info = opInfo(f, rule.op, source), op = rule.op, w = rule.value, get = (it) => source.get(it, f.id); if (!info) return null;
  if (op === 'empty') return (it) => isEmpty(get(it)); if (op === 'filled') return (it) => !isEmpty(get(it)); if (info.input && info.input !== 'days' && noValue(w)) return null;
  if (fam === 'date' || fam === 'range') {
    const p = periodOf(op, w, ctx.today, ctx.weekStart); if (!p) return null; const [a, b] = p;
    return (it) => { const v = get(it); if (isEmpty(v)) return false; if (typeof v === 'object') { const s = dateOf(v.start || v.end), e = dateOf(v.end || v.start); return op === 'before' || op === 'past' ? e <= b : op === 'after' || op === 'future' ? s >= a : s <= b && e >= a; } const d = dateOf(v); return d >= a && d <= b; };
  }
  if (fam === 'number') return (it) => T.number(get(it), op, w); if (fam === 'check') return (it) => T.check(get(it), op, w); if (fam === 'option') return (it) => T.option(get(it), op === 'eq' ? 'in' : op, w);
  if (fam === 'options' || fam === 'tags' || fam === 'refs') return (it) => T.list(get(it), op, w); if (fam === 'time') return (it) => { const v = get(it); return !!v && T.time(v, op, w); };
  return (it) => { const s = toText(f, get(it), source); return s || op === 'lacks' || op === 'ne' ? T.text(s, op, w) : false; };
}
export function filterTest(filter, source, ctx) {
  if (!filter?.rules?.length) return null; const tests = filter.rules.map((r) => (r.rules ? filterTest(r, source, ctx) : ruleTest(r, source, ctx))).filter(Boolean); if (!tests.length) return null;
  return filter.op === 'or' ? (it) => tests.some((t) => t(it)) : (it) => tests.every((t) => t(it));
}
/** 這條條件填完了沒。還空著的不算數，也不顯示成膠囊。 */
export const ruleReady = (r, source) => { if (r.rules) return r.rules.some((x) => ruleReady(x, source)); const f = source.fields.find((x) => x.id === r.field), info = f && opInfo(f, r.op, source); return !!info && (!info.input || info.input === 'days' || !noValue(r.value)); };
export const countRules = (filter, source) => (filter?.rules || []).reduce((n, r) => n + (r.rules ? countRules(r, source) : !source || ruleReady(r, source) ? 1 : 0), 0);
/** 拿掉沒填完的條件 */
export const pruneRules = (filter, source) => ({ ...filter, rules: (filter?.rules || []).filter((r) => ruleReady(r, source)).map((r) => (r.rules ? pruneRules(r, source) : r)) });
export const fieldsIn = (filter) => (filter?.rules || []).flatMap((r) => (r.rules ? fieldsIn(r) : [r.field]));

/** 條件說成一句話：「狀態 是 進行中」。 */
export function describeRule(rule, source) {
  if (rule.rules) return rule.rules.map((r) => describeRule(r, source)).filter(Boolean).join(rule.op === 'or' ? ' 或 ' : '，且 ');
  const f = source.fields.find((x) => x.id === rule.field); if (!f) return ''; const info = opInfo(f, rule.op, source), v = rule.value; if (!info) return f.name;
  if (rule.op === 'next') return `${f.name} 在接下來 ${v || 7} 天`; if (rule.op === 'last') return `${f.name} 在過去 ${v || 7} 天`; if (!info.input) return `${f.name} ${info.name}`; if (noValue(v)) return `${f.name} ${info.name}…`;
  const one = (x) => (info.input === 'options' ? optionOf(f, x)?.name : info.input === 'refs' ? source.nameOf?.(x) ?? x : info.input === 'date' || info.input === 'dates' ? fmtRelDay(x) : info.input === 'number' || info.input === 'numbers' ? toText(f.type === 'formula' || f.type === 'rollup' ? { ...f, type: 'number' } : f, +x, source) : x);
  return `${f.name} ${info.name} ${many(v).map(one).filter(Boolean).join(info.input === 'numbers' || info.input === 'dates' ? ' 到 ' : '、')}`;
}

// ---------- 搜尋 ----------
const texts = new WeakMap();                                                        // 每筆的搜尋文字，物件不可變，所以可以跟著物件存
function searchText(source, item) {
  let m = texts.get(source.textKey || source.fields); if (!m) texts.set(source.textKey || source.fields, m = new WeakMap()); let s = m.get(item);
  if (s === undefined) m.set(item, s = source.fields.map((f) => toText(f, source.get(item, f.id), source)).filter(Boolean).join('\n').toLowerCase()); return s;
}
export const matchQuery = (source, item, q) => { const s = searchText(source, item); return q.every((w) => s.includes(w)); };

// ---------- 排序 ----------
const lastOrder = new Map();                                                       // 上次排好的順序。幾千筆只改了一筆時，從那個順序開始排，不用從頭比
const fromLast = (rows, at) => { const seat = new Array(at.size), late = []; for (const r of rows) { const i = at.get(r.it.id); if (i === undefined) late.push(r); else seat[i] = r; } return seat.filter(Boolean).concat(late); };
export function sortItems(source, items, sort) {
  const keys = (sort || []).map((s) => ({ f: source.fields.find((x) => x.id === s.field), dir: s.dir === 'desc' ? -1 : 1 })).filter((k) => k.f); if (!keys.length) return items;
  let rows = items.map((it, i) => ({ it, i, k: keys.map(({ f }) => sortKey(f, source.get(it, f.id), source)) })); const mark = items.length > 800 && source.id ? `${source.id}|${keys.map((k) => k.f.id + k.dir)}` : '', last = mark && lastOrder.get(mark); if (last) rows = fromLast(rows, last);
  // 空白不管正排倒排都在最後面
  rows.sort((a, b) => { for (let j = 0; j < keys.length; j++) { const x = a.k[j], y = b.k[j], c = compareKeys(x, y); if (c) return x === null || y === null ? c : c * keys[j].dir; } return a.i - b.i; });
  if (mark) { lastOrder.delete(mark); lastOrder.set(mark, new Map(rows.map((r, i) => [r.it.id, i]))); if (lastOrder.size > 12) lastOrder.delete(lastOrder.keys().next().value); }
  return rows.map((r) => r.it);
}

// ---------- 分組 ----------
const NEAR = (t, first) => { const w = startOfWeek(t, first), end = addDays(w, 6); return [{ id: 'late', name: '已經過了', test: (d) => d < t, tone: 'red', fixed: true }, { id: 'today', name: '今天', test: (d) => d === t, value: t, tone: 'cheese' }, { id: 'tomorrow', name: '明天', test: (d) => d === addDays(t, 1), value: addDays(t, 1), tone: 'caramel' }, { id: 'week', name: '這週', test: (d) => d <= end, value: end > addDays(t, 1) ? end : null, tone: 'matcha' }, { id: 'next', name: '下週', test: (d) => d <= addDays(end, 7), value: addDays(end, 1), tone: 'sea' }, { id: 'later', name: '更晚', test: () => true, value: addDays(end, 8), tone: 'taro' }]; };
const dateBucket = (d, by, first) => (by === 'day' ? { id: d, name: fmtRelDay(d), value: d } : by === 'week' ? ((w) => ({ id: 'w' + w, name: `${fmtRelDay(w)} 那一週`, value: w }))(startOfWeek(d, first)) : by === 'year' ? { id: d.slice(0, 4), name: d.slice(0, 4) + ' 年', value: d.slice(0, 4) + '-01-01' } : { id: d.slice(0, 7), name: `${+d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月`, value: d.slice(0, 7) + '-01' });
/**
 * 依欄位分組 → [{ id, name, color, value, items, none?, fixed? }]。value 是拖進這一組時要寫的值；none 是沒有填的那一組；fixed 的不能拖進去。
 * all：沒有資料的選項也列出來（看板要）。多選與標籤，一筆會出現在好幾組。
 */
export function groupsOf(source, items, fieldId, { by = 'near', all = false, order, today = todayOf(), weekStart = 1 } = {}) {
  const f = source.fields.find((x) => x.id === fieldId); if (!f) return []; const fam = familyOf(f, source), map = new Map(), none = { id: '', name: `沒有${f.name}`, color: null, value: null, none: true, items: [] };
  const put = (g, it) => { let x = map.get(g.id); if (!x) map.set(g.id, x = { color: null, ...g, items: [] }); x.items.push(it); };
  if (fam === 'option' || fam === 'options') (f.options || []).forEach((o) => map.set(o.id, { id: o.id, name: o.name, color: o.color || 'gray', value: fam === 'options' ? [o.id] : o.id, done: o.done, items: [] }));
  if (fam === 'check') { map.set('no', { id: 'no', name: f.off || `還沒${f.name}`, color: 'gray', value: false, items: [] }); map.set('yes', { id: 'yes', name: f.on || f.name, color: 'matcha', value: true, done: true, items: [] }); }
  const near = by === 'near' && (fam === 'date' || fam === 'range') ? NEAR(today, weekStart) : null; if (near) near.forEach((n) => map.set(n.id, { id: n.id, name: n.name, color: n.tone, value: n.value ?? null, fixed: n.fixed || !n.value, items: [] }));
  if (all && fam === 'refs' && f.type === 'person') source.people?.().forEach((p) => map.set(p.id, { id: p.id, name: p.name, value: [p.id], color: null, items: [] }));
  for (const it of items) {
    const v = source.get(it, f.id);
    if (fam === 'check') { map.get(v ? 'yes' : 'no').items.push(it); continue; } if (isEmpty(v)) { none.items.push(it); continue; }
    if (fam === 'option') { const o = optionOf(f, v); put({ id: o.id, name: o.name, color: o.color, value: o.id }, it); } else if (fam === 'options') [].concat(v).forEach((x) => { const o = optionOf(f, x); put({ id: o.id, name: o.name, color: o.color, value: [o.id] }, it); });
    else if (fam === 'tags') v.forEach((x) => put({ id: x, name: '#' + x, value: [x] }, it)); else if (fam === 'refs') { const ok = v.map((x) => [x, source.nameOf?.(x) ?? (f.type === 'person' ? x : null)]).filter((x) => x[1]); if (!ok.length) none.items.push(it); ok.forEach(([x, name]) => put({ id: x, name, value: [x] }, it)); }
    else if (fam === 'date' || fam === 'range') { const d = dateOf(typeof v === 'object' ? v.start || v.end : v); if (near) map.get(near.find((n) => n.test(d)).id).items.push(it); else put(dateBucket(d, by, weekStart), it); }
    else if (fam === 'number') { const s = toText(f, v, source); put({ id: String(v), name: f.type === 'rating' ? '★'.repeat(v) || '0' : s, value: v, n: v }, it); } else { const s = toText(f, v, source); put({ id: s.toLowerCase(), name: s, value: f.type === 'formula' || f.type === 'rollup' ? null : v, fixed: f.type === 'formula' || f.type === 'rollup' }, it); }
  }
  let list = [...map.values()]; const kept = fam === 'option' || fam === 'options' || fam === 'check' || near;
  if (!kept) list.sort((a, b) => (fam === 'number' ? b.n - a.n : fam === 'date' || fam === 'range' ? (a.id < b.id ? -1 : 1) : b.items.length - a.items.length || compareText(a.name, b.name)));
  if (order?.length) { const at = (g) => { const i = order.indexOf(g.id); return i < 0 ? 1e6 : i; }; list = list.map((g, i) => [g, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map((x) => x[0]); }
  if (!all) list = list.filter((g) => g.items.length); if (near && all) list = list.filter((g) => g.items.length || !g.fixed);
  if (none.items.length) list.push(none); return list;
}
/** 拖到另一組時這一筆要寫的值：多選與標籤只換掉原本那一組，其他的留著。 */
export function regroupValue(source, item, fieldId, from, to) {
  const f = source.fields.find((x) => x.id === fieldId), fam = familyOf(f, source), v = source.get(item, fieldId);
  if (['options', 'tags', 'refs'].includes(fam)) { const rest = many(v).filter((x) => x !== from?.id && !many(to.value).includes(x)); return to.none ? rest : [...many(to.value), ...(f.relation?.many === false || f.many === false ? [] : rest)]; }
  if (fam === 'range' && to.value) { const span = v?.start && v?.end ? Math.max(0, Math.round((Date.parse(dateOf(v.end)) - Date.parse(dateOf(v.start))) / 864e5)) : 0; return { start: to.value, end: addDays(to.value, span) }; }
  if (fam === 'date' && to.value && typeof v === 'string' && v.length > 10) return to.value + v.slice(10);
  return to.none ? (fam === 'check' ? false : null) : to.value;
}

// ---------- 一次做完 ----------
export function applyView(source, view = {}, { query = '', today = todayOf(), weekStart = 1, all = false } = {}) {
  let items = source.items; const ctx = { today, weekStart }, q = query.trim().toLowerCase().split(/\s+/).filter(Boolean), test = filterTest(view.filter, source, ctx);
  if (test) items = items.filter(test); if (q.length) items = items.filter((it) => matchQuery(source, it, q));
  items = sortItems(source, items, view.sort); if (view.limit) items = items.slice(0, view.limit);
  return { items, total: source.items.length, groups: view.group ? groupsOf(source, items, view.group, { ...ctx, by: view.opts?.by, order: view.opts?.groupOrder, all }) : [] };
}
export { TONES, isErr };
