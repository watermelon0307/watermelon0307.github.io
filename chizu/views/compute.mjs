// 算出來的欄位：公式與彙總。純函式：資料都從 source 拿（source.get、source.field、source.related）。
// 公式裡用 {欄位名稱} 拿同一筆的值；日期區間可以寫 {期間.開始}、{期間.結束}。百分比與進度在公式裡是 0–1。
import { compile, evaluate, toPlain, isError, CalcError, FormulaError } from '../calc/formula.mjs';
import { FieldError, isErr, isEmpty, isDone, optionOf, placeText, toText } from './fields.mjs';
import { nowISO, toDate } from '../core/time.mjs';

const cache = new Map();
/** 編譯過的公式會記著：{ f } 或 { error, pos, end }（白話）。 */
export function compileFormula(src) {
  let c = cache.get(src); if (c) return c;
  try { c = { f: compile(src, { mode: 'field' }) }; } catch (e) { if (!(e instanceof FormulaError)) throw e; c = { error: e.message, pos: e.pos, end: e.end }; }
  if (cache.size > 500) cache.clear(); cache.set(src, c); return c;
}

// 畫面上的值 → 公式看得懂的值
function toFormula(field, v, source) {
  if (isErr(v)) return new CalcError('#VALUE!', v.cycle ? v.message : `用到的「${field.name}」算不出來：${v.message}`);
  switch (field.type) {
    case 'percent': case 'progress': return v === null ? null : v / 100;
    case 'select': case 'status': return v ? optionOf(field, v).name : null;
    case 'multi': return v.map((x) => optionOf(field, x).name);
    case 'person': case 'relation': { const n = v.map((x) => source.nameOf?.(x) ?? (field.type === 'person' ? x : null)).filter(Boolean); return n.length > 1 ? n : n[0] ?? null; }
    case 'file': case 'image': return v.map((x) => x.name || x.url || '檔案');
    case 'daterange': return v?.start || null; case 'location': return placeText(v) || null;
    default: return v;
  }
}
const running = [];                                                                // 正在算的欄位：又繞回來就是循環
const loop = (field) => Object.assign(new FieldError(`「${field.name}」繞了一圈又用到自己，改掉其中一個公式就好。`), { cycle: true });

export function computeField(source, item, field) {
  const key = item.id + '|' + field.id; if (running.includes(key) || running.length > 60) return loop(field);
  running.push(key);
  try { return field.type === 'rollup' ? rollup(source, item, field) : formula(source, item, field); } finally { running.pop(); }
}
function formula(source, item, field) {
  if (!field.formula?.trim()) return null; const c = compileFormula(field.formula); if (c.error) return new FieldError(c.error);
  const v = evaluate(c.f, { now: nowISO(), field: (name) => { const [f, part] = findField(source.fields, name); if (!f) return undefined; const raw = source.get(item, f.id); return part && raw && typeof raw === 'object' ? raw[part] || null : toFormula(f, raw, source); } });
  if (isError(v)) return Object.assign(new FieldError(v.message), { cycle: v.message.includes('繞了一圈') }); const out = toPlain(v); return out === '' ? null : out;
}
const PARTS = { 開始: 'start', 結束: 'end', start: 'start', end: 'end' };
function findField(fields, name) { const f = fields.find((x) => x.name === name); if (f) return [f]; const m = /^(.*)\.(開始|結束|start|end)$/.exec(name), g = m && fields.find((x) => x.name === m[1] && x.type === 'daterange'); return g ? [g, PARTS[m[2]]] : []; }

export const ROLLUPS = { count: '有幾筆', filled: '有填的幾筆', sum: '加總', avg: '平均', min: '最小', max: '最大', all: '全部列出來', unique: '不重複的列出來', done: '完成比例', first: '最早', last: '最晚' };
export function rollupsFor(field) { const n = ['number', 'currency', 'percent', 'progress', 'rating', 'vote', 'duration', 'formula', 'rollup', 'autonumber'].includes(field?.type), d = ['date', 'daterange', 'created', 'updated'].includes(field?.type), c = ['check', 'select', 'status', 'progress'].includes(field?.type); return ['count', ...(field ? ['filled'] : []), ...(n ? ['sum', 'avg', 'min', 'max'] : []), ...(d ? ['first', 'last'] : []), ...(c ? ['done'] : []), ...(field ? ['all', 'unique'] : [])]; }
function rollup(source, item, field) {
  const r = field.rollup || {}, rel = source.fields.find((f) => f.id === r.relation && f.type === 'relation'); if (!rel) return new FieldError('還沒選要看哪一個關聯。');
  const target = source.related(rel); if (!target) return new FieldError('關聯的資料庫不見了。'); const items = source.get(item, rel.id).map((id) => target.item(id)).filter(Boolean); if (!r.fn || r.fn === 'count') return items.length;
  const f = target.fields.find((x) => x.id === (r.field || 'title')); if (!f) return new FieldError('要彙總的欄位不見了，可能被刪掉了。');
  const values = items.map((it) => target.get(it, f.id)), bad = values.find(isErr); if (bad) return bad.cycle ? bad : new FieldError(`「${f.name}」裡有算不出來的：${bad.message}`);
  const some = values.filter((v) => !isEmpty(v)), nums = some.map((v) => (typeof v === 'number' ? v : NaN)).filter(Number.isFinite), days = () => some.map((v) => (typeof v === 'object' ? (r.fn === 'last' ? v.end || v.start : v.start || v.end) : v)).sort((a, b) => toDate(a) - toDate(b));
  switch (r.fn) {
    case 'filled': return some.length; case 'sum': return +nums.reduce((a, b) => a + b, 0).toPrecision(15); case 'avg': return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
    case 'min': return nums.length ? nums.reduce((a, b) => Math.min(a, b)) : null; case 'max': return nums.length ? nums.reduce((a, b) => Math.max(a, b)) : null;
    case 'first': return days()[0] || null; case 'last': return days().at(-1) || null;
    case 'done': return values.length ? Math.round((values.filter((v) => isDone(f, v)).length / values.length) * 100) : null;
    default: { const t = some.map((v) => toText(f, v, target)).filter(Boolean); return r.fn === 'unique' ? [...new Set(t)] : t; }
  }
}
/** 彙總出來的數字要照原本欄位的樣子顯示（金額、時長、百分比）。 */
export function rollupLook(field, target) { if (field.rollup?.fn === 'done') return { as: 'percent' }; if (!['sum', 'avg', 'min', 'max'].includes(field.rollup?.fn)) return null; const f = target?.fields.find((x) => x.id === field.rollup.field); return !f ? null : f.type === 'currency' || f.as === 'currency' ? { as: 'currency', currency: f.currency || 'TWD' } : f.type === 'duration' ? { as: 'duration' } : f.type === 'percent' || f.type === 'progress' ? { as: 'percent' } : { unit: f.unit, format: f.format }; }

/** 存公式前先看會不會繞回自己；會的話回傳經過的欄位名稱。 */
export function formulaLoop(fields, id, src) {
  const deps = (f, s = f.formula) => { const c = f.type === 'formula' || f.id === id ? compileFormula(s || '0') : null; return (c?.f?.deps.fields || []).map((n) => findField(fields, n)[0]).filter(Boolean); };
  const me = fields.find((f) => f.id === id) || { id, name: '這個欄位', type: 'formula' };
  const walk = (f, path) => { for (const d of deps(f, f.id === id ? src : f.formula)) { if (d.id === id) return [...path, d.name]; if (path.length < 40 && !path.includes(d.name)) { const r = walk(d, [...path, d.name]); if (r) return r; } } return null; };
  return walk(me, [me.name]);
}
/** 欄位改名時，公式裡用到它的地方一起改。 */
export const renameInFormula = (src, from, to) => String(src || '').split(`{${from}}`).join(`{${to}}`).split(`{${from}.`).join(`{${to}.`).split(`prop("${from}")`).join(`prop("${to}")`);
/** 不靠其他筆、不看時間的公式，算過一次就能一直用（物件不可變）。 */
export function isStable(field, fields, seen = new Set()) {
  if (field.type === 'rollup') return false; if (field.type !== 'formula') return !['person', 'relation'].includes(field.type) && !field.read; if (seen.has(field.id)) return false; seen.add(field.id);
  const c = compileFormula(field.formula || '0'); if (!c.f) return true; return !c.f.volatile && !/\b(now|today)\b/i.test(field.formula) && c.f.deps.fields.every((n) => { const f = findField(fields, n)[0]; return !f || isStable(f, fields, seen); });
}
