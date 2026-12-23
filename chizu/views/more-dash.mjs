// 儀表板的資料：一張卡片設定 → 要畫的數字、圖或清單。純函式，圖怎麼畫交給 charts/。
// 卡片：{ id, w:1|2|4, title?, kind:'stat', agg, field? }｜{ kind:'chart', x, by?, y?, agg?, split?, type }｜{ kind:'auto', chart }｜{ kind:'list', pick }
import { addDays, addMonths, dateOf, diffDays, startOfWeek, fmtShort } from '../core/time.mjs';
import { groupsOf, familyOf } from './filter.mjs';
import { isDue } from './more-dates.mjs';
import { iconFor, isEmpty, isErr } from './fields.mjs';

const NUM = ['number', 'currency', 'percent', 'progress', 'rating', 'vote', 'duration'], GROUP = ['status', 'select', 'multi', 'tags', 'person', 'relation', 'check'], DATE = ['date', 'daterange', 'created', 'updated'];
const shown = (source, types) => source.fields.filter((f) => types.includes(f.type) && !f.hidden);
export const numbers = (source) => source.fields.filter((f) => !f.hidden && (NUM.includes(f.type) || familyOf(f, source) === 'number'));
export const groupables = (source) => shown(source, GROUP), dates = (source) => shown(source, DATE);
export const dueOf = (source) => source.fields.find((f) => f.due) || source.fields.find(isDue) || source.fields.find((f) => f.type === 'date' && !f.readonly) || null;

export const AGGS = { sum: '加總', avg: '平均', max: '最大', min: '最小' }, SIMPLE = { count: '全部', open: '還沒完成', done: '完成比例', late: '過期' };
export const LISTS = { soon: '快到的', late: '過期的', recent: '最近改的' };
export const TYPES = { hbar: ['橫條', 'chart-bar'], bar: ['長條', 'chart-column'], donut: ['圓環', 'chart-pie'], line: ['折線', 'chart-line'], stacked: ['堆疊', 'layers'] };

/** 沒設定過時先放什麼：先給總數與完成多少，再看分布、走勢、快到的 */
export function defaultCards(source) {
  const out = [{ kind: 'stat', agg: 'count' }], due = dueOf(source), num = numbers(source)[0], groups = groupables(source), state = source.stateField, when = due || dates(source)[0];
  if (state) out.push({ kind: 'stat', agg: 'done' }, { kind: 'stat', agg: 'open' }); if (state && due) out.push({ kind: 'stat', agg: 'late' }); if (num && out.length < 4) out.push({ kind: 'stat', agg: num.type === 'rating' || num.type === 'progress' ? 'avg' : 'sum', field: num.id });
  const first = state || groups[0], second = groups.find((f) => f !== first && f.type !== 'check'); if (first) out.push({ kind: 'chart', x: first.id, type: 'hbar', w: 2 }); if (when) out.push({ kind: 'chart', x: when.id, type: 'bar', w: 2 }); if (second) out.push({ kind: 'chart', x: second.id, type: 'hbar', w: 2 });
  if (due) out.push({ kind: 'list', pick: 'soon', w: 2 }); return out.map((c, i) => ({ id: 'c' + i, w: 1, ...c }));
}

// ---------- 數字 ----------
export const valuesOf = (source, items, field) => items.map((o) => source.get(o, field.id)).filter((v) => typeof v === 'number' && Number.isFinite(v));
export function combine(nums, agg) { if (!nums.length) return null; const sum = nums.reduce((a, b) => a + b, 0); return agg === 'avg' ? sum / nums.length : agg === 'max' ? Math.max(...nums) : agg === 'min' ? Math.min(...nums) : sum; }
/** 圖表用的數字格式。百分比和進度存 0–100，圖表要 0–1 */
export function shape(field) {
  if (!field) return { unit: '筆' }; const t = field.type;
  if (t === 'percent' || t === 'progress') return { format: 'percent', scale: 0.01 }; if (t === 'duration') return { format: 'duration' }; if (t === 'currency') return { format: { type: 'money', currency: field.currency || 'TWD' } };
  return { unit: field.unit || '' };
}
const dateOn = (source, field, item) => { const v = source.get(item, field.id), d = field.type === 'daterange' ? v?.end || v?.start : v; return d ? dateOf(d) : null; };
export const isPast = (source, field, item, today) => { const d = field && dateOn(source, field, item); return !!d && d < today && !source.done(item); };

/** → { label, value, format, unit, hint, list, alert } */
export function statCard(source, items, card, today) {
  const f = card.field && source.field(card.field), due = dueOf(source), put = (label, list, more) => ({ label: card.title || label, value: list.length, unit: '', list, ...more });
  if (card.agg === 'open') return put('還沒完成', items.filter((o) => !source.done(o))); if (card.agg === 'late') { const list = items.filter((o) => isPast(source, due, o, today)); return put('過期', list, { alert: list.length > 0 }); }
  if (card.agg === 'done') { const list = items.filter(source.done); return put('完成', list, { value: items.length ? list.length / items.length : null, format: { type: 'percent', digits: 0 }, hint: `${list.length}／${items.length}` }); }
  if (!f) return put('全部', items); const s = shape(f), v = combine(valuesOf(source, items, f), card.agg);
  return { label: card.title || `${f.name}${AGGS[card.agg] || ''}`, value: v === null ? null : v * (s.scale || 1), format: s.format, unit: s.unit, list: items.filter((o) => typeof source.get(o, f.id) === 'number') };
}

// ---------- 圖 ----------
/** 沒指定時間單位時：一個月內看每天，半年內看每週，再長看每月 */
export const autoBy = (a, b) => { const n = diffDays(a, b); return n <= 31 ? 'day' : n <= 190 ? 'week' : 'month'; };
function buckets(source, items, field, by, first) {
  const on = items.map((o) => [dateOn(source, field, o), o]).filter((x) => x[0]).sort((a, b) => (a[0] < b[0] ? -1 : 1)); if (!on.length) return { list: [], by: by || 'day' };
  const unit = by || autoBy(on[0][0], on.at(-1)[0]), key = (d) => (unit === 'day' ? d : unit === 'week' ? startOfWeek(d, first) : d.slice(0, 8) + '01'), next = (d) => (unit === 'day' ? addDays(d, 1) : unit === 'week' ? addDays(d, 7) : addMonths(d, 1)), map = new Map(); let guard = 0;
  for (let d = key(on[0][0]); d <= key(on.at(-1)[0]) && guard++ < 400; d = next(d)) map.set(d, []); for (const [d, o] of on) map.get(key(d))?.push(o);
  return { by: unit, list: [...map].map(([date, its]) => ({ id: date, date, name: unit === 'month' ? `${+date.slice(5, 7)} 月` : fmtShort(date), items: its })) };
}
/** → { title, groups:[{ name, value, items, color }], series?, by? } */
export function chartCard(source, items, card, { today, weekStart = 1 } = {}) {
  const x = source.field(card.x); if (!x) return null; const y = card.y ? source.field(card.y) : null, s = shape(y), agg = card.agg || 'sum', isDate = ['date', 'range'].includes(familyOf(x, source)) || DATE.includes(x.type);
  const measure = (its) => (y ? (combine(valuesOf(source, its, y), agg) ?? 0) * (s.scale || 1) : its.length), b = isDate && buckets(source, items, x, card.by, weekStart);
  const groups = (b ? b.list : groupsOf(source, items, x.id, { today, weekStart }).filter((g) => g.items.length || (x.type === 'status' && !g.none))).map((g) => ({ id: g.id, name: g.name, date: g.date, color: g.color || null, items: g.items, value: measure(g.items) })), split = card.split && card.split !== x.id && source.field(card.split);
  const every = b && { day: '每天', week: '每週', month: '每月' }[b.by], what = y ? `${y.name}${agg === 'avg' ? '平均' : ''}` : '', title = card.title || (b ? `${every}${what ? `的${what}` : `幾筆（${x.name}）`}` : what ? `各${x.name}的${what}` : x.name);
  if (!split) return { title, groups, by: b?.by, ...s };
  const parts = groupsOf(source, items, split.id, { today, weekStart }).filter((g) => g.items.length).slice(0, 8);
  return { title: card.title || `${title}・分${split.name}`, by: b?.by, ...s, groups, series: parts.map((g) => ({ key: g.id || '-', name: g.name, color: g.color })), rows: groups.map((g) => { const row = { name: g.name, date: g.date }; for (const k of parts) { const has = new Set(k.items.map((o) => o.id)); row[k.id || '-'] = measure(g.items.filter((o) => has.has(o.id))); } return row; }) };
}
export function listCard(source, items, card, today) {
  const due = dueOf(source), at = (o) => due && dateOn(source, due, o), byDate = (a, b) => (at(a) < at(b) ? -1 : 1);
  if (card.pick === 'recent') return [...items].sort((a, b) => ((a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1)).slice(0, 30);
  return items.filter((o) => at(o) && !source.done(o) && (card.pick === 'late' ? at(o) < today : at(o) <= addDays(today, 14))).sort(byDate);
}

// ---------- 給 autoChart 的列 ----------
const KIND = { currency: 'money', progress: 'percent', percent: 'percent', duration: 'duration', rating: 'rating', vote: 'number', number: 'number', date: 'date', created: 'date', select: 'select', status: 'status', multi: 'multi', tags: 'tags', person: 'person', check: 'boolean', text: 'text' };
export function plainRows(source, items) {
  const fields = source.fields.filter((f) => KIND[f.type] && !f.hidden).slice(0, 14), optName = (f, id) => f.options?.find((o) => o.id === id)?.name ?? (f.type === 'person' ? source.nameOf(id) : null) ?? id;
  const value = (o, f) => { const v = source.get(o, f.id); if (isEmpty(v) || isErr(v)) return null; if (f.type === 'percent' || f.type === 'progress') return v / 100; if (Array.isArray(v)) return v.map((x) => optName(f, x)); if (f.options) return optName(f, v); return KIND[f.type] === 'date' ? dateOf(v) : v; };
  return { rows: items.map((o) => Object.fromEntries(fields.map((f) => [f.name, value(o, f)]))), fields: fields.map((f) => ({ key: f.name, name: f.name, type: KIND[f.type] })) };
}
export const fieldIcon = iconFor;
