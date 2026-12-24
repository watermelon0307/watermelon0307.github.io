// 變數與運算式：把 {{…}} 換成真的值、判斷條件、把條件說成人話。純函式，Node 也能跑。
//
//   resolve('今天有 {{calendar.events | count}} 件事', scope)   → '今天有 3 件事'
//   resolve('{{calendar.events}}', scope)                       → 整個欄位只有一個變數時，保留原本的型別（這裡是清單）
//   evaluate('length(tasks.pending) > 3', scope)                → true（算式用 calc/formula.mjs 的 expr 模式）
//   testConditions({ op:'and', rules:[{ left:'{{tasks.count}}', op:'gt', right:3 }] }, scope)
//
// scope 就是一個物件：{ trigger, vars, item, index, user, current_date, …, <節點代號>: 那一步的輸出 }。
//   scope.$main＝{ 節點代號: 第一個輸出的名稱 }，讓 {{summary}} 等於 {{summary.text}}；scope.$names＝{ 節點代號: 顯示名稱 }，錯誤訊息用。
// {{secret:名稱}} 不在這裡換：原樣留著，真的送出請求的那一刻才由 Secret Manager 換成值。
import { compile, evaluate as calc, FormulaError, isError, toPlain } from '../calc/formula.mjs';
import { nodeType, triggerType } from './registry.mjs';

/** 變數或算式的錯誤。ref 是出問題的那個變數，expr 是整段算式，field 是哪個欄位。 */
export class ExprError extends Error {
  constructor(message, { ref = null, expr = null, field = null } = {}) { super(message); this.name = 'ExprError'; this.code = 'expr'; this.ref = ref; this.expr = expr; this.field = field; }
}

// ---------- 讀 {{…}} ----------
const SECRET = /^\s*secret:/;
/** 把樣板切成 [{ text } | { expr, raw }]。引號裡的 }} 不算結尾。 */
export function split(template) {
  const s = String(template), out = []; let i = 0;
  while (i < s.length) {
    const open = s.indexOf('{{', i); if (open < 0) break;
    const close = endOf(s, open + 2); if (close < 0) break;
    if (open > i) out.push({ text: s.slice(i, open) });
    out.push({ expr: s.slice(open + 2, close), raw: s.slice(open, close + 2) }); i = close + 2;
  }
  if (i < s.length || !out.length) out.push({ text: s.slice(i) });
  return out;
}
function endOf(s, from) {
  let quote = '';
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") { if (s.indexOf(c, i + 1) > 0) quote = c; } else if (c === '}' && s[i + 1] === '}') return i;
  }
  return s.indexOf('}}', from);                                                     // 引號沒收尾：退回最單純的找法
}
/** 'a.b | join:"、" | limit:5' → { body, pipes:[{ name, args }] }。|| 是「或」，不是處理。 */
function parsePipes(expr) {
  const parts = cut(expr, '|'), body = parts.shift().trim();
  return { body, pipes: parts.map((p) => { const [name, ...rest] = cut(p, ':'); return { name: name.trim().toLowerCase(), args: rest.length ? cut(rest.join(':'), ',').map(literal) : [] }; }) };
}
// 照分隔字切開，略過引號與括號裡面的
function cut(s, sep) {
  const out = []; let quote = '', depth = 0, last = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c; else if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--;
    else if (c === sep && depth <= 0) { if (sep === '|' && s[i + 1] === '|') { i++; continue; } out.push(s.slice(last, i)); last = i + 1; }
  }
  out.push(s.slice(last)); return out;
}
function literal(s) {
  const t = s.trim(), q = /^(["'])([\s\S]*)\1$/.exec(t);
  if (q) return q[2].replace(/\\(.)/g, (_, c) => ({ n: '\n', t: '\t' }[c] ?? c));
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t === 'true' ? true : t === 'false' ? false : t === 'null' ? null : t;
}

// ---------- 找變數 ----------
const PATH = /^[A-Za-z_][\w]*(?:\s*(?:\.\s*[\p{L}_$][\p{L}\p{N}_$-]*|\.\s*\d+|\[\s*(?:-?\d+|"[^"]*"|'[^']*')\s*\]))*$/u;
const STEP = /\[\s*(?:(-?\d+)|"([^"]*)"|'([^']*)')\s*\]|[^.[\]\s]+/g;
const partsOf = (path) => [...path.matchAll(STEP)].map((m) => (m[1] !== undefined ? +m[1] : m[2] ?? m[3] ?? (/^\d+$/.test(m[0]) ? +m[0] : m[0])));
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** 照路徑取值。第一段認不得就丟 ExprError（多半是打錯字）；後面的段落沒有值就回 null。 */
export function lookup(scope, path) {
  const parts = Array.isArray(path) ? path : partsOf(path), root = String(parts[0]);
  if (!own(scope, root) || root.startsWith('$')) throw new ExprError(unknownText(scope, root), { ref: Array.isArray(path) ? path.join('.') : path });
  let v = scope[root]; const main = scope.$main?.[root];
  if (main !== undefined && parts.length === 1) return v == null ? null : own(Object(v), main) ? v[main] ?? null : v;
  for (const key of parts.slice(1)) { v = step(v, key); if (v === undefined || v === null) return null; }
  return v;
}
function step(v, key) {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) {
    if (typeof key === 'number') return v[key < 0 ? v.length + key : key];
    if (key === 'length' || key === 'count') return v.length;
    if (key === 'first') return v[0];
    if (key === 'last') return v[v.length - 1];
    return v.map((x) => step(x, key)).filter((x) => x !== undefined && x !== null);  // 清單.欄位＝每一項的那個欄位
  }
  if (typeof v === 'string') return key === 'length' ? [...v].length : undefined;
  if (typeof v !== 'object' || !own(v, key) || typeof v[key] === 'function') return undefined;
  return v[key];
}
function unknownText(scope, name) {
  const names = Object.keys(scope).filter((k) => !k.startsWith('$')), near = closest(name, names);
  return `找不到「${name}」這個變數${near ? `，是不是「${near}」？` : '。它可能已經改名或被刪掉了，請重新選一次。'}`;
}
function closest(name, list) { let best = null, min = 3; for (const x of list) { const d = distance(name.toLowerCase(), x.toLowerCase()); if (d < min) { min = d; best = x; } } return best; }
function distance(a, b) { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]; }

// ---------- 計算 ----------
const compiled = new Map();
function formula(src) {
  let f = compiled.get(src); if (f) return f;
  try { f = compile(src, { mode: 'expr' }); } catch (e) { if (!(e instanceof FormulaError)) throw e; throw new ExprError(`「${src.trim()}」${e.message}`, { expr: src }); }
  if (compiled.size > 500) compiled.clear(); compiled.set(src, f); return f;
}
const NAMED = { true: true, false: false, null: null };
/** 算一段算式（不含大括號，可以接 | 處理）。算不出來丟 ExprError，會指出是哪個變數。 */
export function evaluate(expr, scope = {}) {
  const { body, pipes } = parsePipes(String(expr)); if (!body) throw new ExprError('大括號裡面是空的，請選一個變數。', { expr });
  let v = own(NAMED, body) ? NAMED[body] : PATH.test(body) ? softPath(body, scope, pipes) : compute(body, scope);
  for (const p of pipes) v = applyPipe(p, v, scope, expr);
  return v === undefined ? null : v;
}
// 後面有接 default 時，找不到變數也算沒有值
function softPath(path, scope, pipes) { try { return lookup(scope, path); } catch (e) { if (e instanceof ExprError && pipes.some((p) => p.name === 'default')) return null; throw e; } }
function compute(src, scope) {
  let bad = null;
  const f = formula(src), v = calc(f, { now: scope.$now || new Date().toISOString(), tz: scope.user_timezone || undefined, path: (text, parts) => { try { return lookup(scope, parts || text); } catch (e) { bad ||= e; return null; } } });
  if (bad) throw new ExprError(bad.message, { ref: bad.ref, expr: src });
  if (isError(v)) { const paths = f.paths || []; throw new ExprError(`「${src.trim()}」算不出來：${v.message}${paths.length ? `（用到：${paths.join('、')}）` : ''}`, { ref: paths[0] || null, expr: src }); }
  return toPlain(v);
}

// ---------- 變成文字 ----------
const clock = (iso) => (typeof iso === 'string' ? /T(\d{2}:\d{2})/.exec(iso)?.[1] : null);
/** 清單裡的一項變成一行字：日程帶時間、待辦帶期限，其他用標題。 */
export function itemText(o) {
  if (o === null || o === undefined) return ''; if (typeof o !== 'object') return toText(o); if (Array.isArray(o)) return o.map(itemText).join('、');
  const ev = o.event && typeof o.event === 'object' ? o.event : o, title = [ev.title, ev.name, ev.label, ev.text, ev.message, ev.content].find((t) => typeof t === 'string' && t.trim());
  if (!title) return JSON.stringify(o);
  const start = clock(o.startAt), allDay = ev.allDay || o.allDay;
  if (o.startAt || ev.startAt) return `${allDay ? '整天' : start || ''} ${title}`.trim();
  if (o.due) return `${title}（${dateText(o.due, 'M月D日')}${o.dueTime ? ' ' + o.dueTime : ''}）`;
  return title;
}
export function toText(v) {
  if (v === null || v === undefined) return ''; if (typeof v === 'string') return v; if (typeof v === 'boolean') return v ? '是' : '否'; if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toPrecision(12));
  if (Array.isArray(v)) return v.map(itemText).join('\n');
  return itemText(v);
}
/** 'YYYY-MM-DD'、ISO 或 'HH:mm' → 照格式寫出來；YYYY MM M DD D HH H mm ddd（週四）dddd（星期四） */
export function dateText(v, format = 'M月D日') {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(typeof v === 'number' ? new Date(v).toISOString() : v instanceof Date ? v.toISOString() : String(v ?? '')); if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00'] = m, w = '日一二三四五六'[new Date(Date.UTC(+y, mo - 1, +d)).getUTCDay()];
  return format.replace(/YYYY|MM|M|DD|D|HH|H|mm|dddd|ddd/g, (k) => ({ YYYY: y, MM: mo, M: String(+mo), DD: d, D: String(+d), HH: h, H: String(+h), mm: mi, ddd: '週' + w, dddd: '星期' + w }[k]));
}

// ---------- | 處理 ----------
const toList = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : typeof v === 'string' ? v.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : [v]);
const blank = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
const keyOf = (v, k) => (k ? step(v, k) : typeof v === 'object' ? itemText(v) : v);
const PIPES = {
  list: (v, [mark = '- ']) => toList(v).map((x) => mark + itemText(x)).join('\n'),
  count: (v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : toList(v).length),
  // where:"狀態","看完","讀完"＝這一欄是其中一個；where:"日期",""＝這一欄空著
  where: (v, [k, ...want]) => toList(v).filter((x) => { const got = keyOf(x, k); return want.some((w) => (blank(w) ? blank(got) : [].concat(got).some((g) => toText(g) === toText(w)))); }),
  first: (v) => toList(v)[0] ?? null, last: (v) => toList(v).at(-1) ?? null,
  join: (v, [sep = '、']) => toList(v).map(itemText).join(String(sep)),
  date: (v, [f]) => (blank(v) ? '' : dateText(v, f || undefined)), time: (v) => (blank(v) ? '' : clock(v) || (/^\d{2}:\d{2}/.test(v) ? String(v).slice(0, 5) : dateText(v, 'HH:mm'))),
  json: (v) => JSON.stringify(v ?? null, null, 2), limit: (v, [n = 10]) => (typeof v === 'string' ? ([...v].length > n ? [...v].slice(0, n).join('') + '…' : v) : toList(v).slice(0, n)),
  default: (v, [d = '']) => (blank(v) ? d : v), text: (v) => toText(v), number: (v) => { const n = Number(String(toText(v)).replace(/[,\s]/g, '')); return Number.isFinite(n) && toText(v) !== '' ? n : null; },
  upper: (v) => toText(v).toUpperCase(), lower: (v) => toText(v).toLowerCase(), trim: (v) => toText(v).trim(),
  sum: (v, [k]) => toList(v).reduce((s, x) => s + (Number(keyOf(x, k)) || 0), 0), sort: (v, [k]) => [...toList(v)].sort((a, b) => compare(keyOf(a, k), keyOf(b, k))), unique: (v, [k]) => { const seen = new Set(); return toList(v).filter((x) => { const id = JSON.stringify(keyOf(x, k)); return !seen.has(id) && seen.add(id); }); }, reverse: (v) => (typeof v === 'string' ? [...v].reverse().join('') : [...toList(v)].reverse())
};
export const PIPE_NAMES = Object.keys(PIPES);
function applyPipe({ name, args }, v, scope, expr) {
  if (!own(PIPES, name)) { const near = closest(name, PIPE_NAMES); throw new ExprError(`「| ${name}」不是認得的處理方式${near ? `，是不是「${near}」？` : `。可以用：${PIPE_NAMES.join('、')}。`}`, { expr }); }
  const r = PIPES[name](v, args.map((a, i) => (typeof a === 'string' && own(scope, a) && !(name === 'where' && !i) ? scope[a] : a)));
  if (r === null && name === 'date' && !blank(v)) throw new ExprError(`「${expr.trim()}」：「${toText(v).slice(0, 20)}」不是日期，不能用 | date。`, { expr, ref: expr.split('|')[0].trim() });
  return r;
}

// ---------- 樣板 ----------
export function resolve(template, scope = {}) {
  if (typeof template !== 'string' || !template.includes('{{')) return template;
  const parts = split(template).filter((p) => p.expr !== undefined || p.text !== '');
  if (parts.length === 1 && parts[0].expr !== undefined) return SECRET.test(parts[0].expr) ? template : evaluate(parts[0].expr, scope);
  return parts.map((p) => (p.expr === undefined ? p.text : SECRET.test(p.expr) ? p.raw : toText(evaluate(p.expr, scope)))).join('');
}
const deep = (v, scope) => (typeof v === 'string' ? resolve(v, scope) : Array.isArray(v) ? v.map((x) => deep(x, scope)) : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, scope)])) : v);

// 這些欄位要原封不動交給節點：程式碼有自己的大括號、條件由 testConditions 換（換兩次會把內容裡的 {{}} 也當成變數）
const RAW = new Set(['code', 'conditions']);
const badType = (f, want, v) => { throw new ExprError(`「${f.label || f.id}」要是${want}，現在是「${toText(v).slice(0, 24) || '空的'}」。`, { field: f.id }); };
const COERCE = {
  number: (v, f) => { if (blank(v)) return null; const n = typeof v === 'number' ? v : Number(toText(v).replace(/[,\s]/g, '')); return Number.isFinite(n) ? n : badType(f, '數字', v); },
  toggle: (v) => (typeof v === 'string' ? !/^(false|0|否|no|off|)$/i.test(v.trim()) : !!v),
  text: (v) => (v === null || v === undefined ? '' : typeof v === 'string' ? v : toText(v).replace(/\n/g, '、')), longtext: (v) => (v === null || v === undefined ? '' : toText(v)),
  list: (v, f) => { if (typeof v === 'string' && /^\s*\[/.test(v)) { try { return JSON.parse(v); } catch { return badType(f, '一份清單', v); } } return toList(v); },
  tags: (v) => (Array.isArray(v) ? v.map(toText) : toText(v).split(/[,，、\n#]+/)).map((s) => s.trim().replace(/^#/, '')).filter(Boolean),
  json: (v, f) => { if (typeof v !== 'string' || !v.trim()) return v; try { return JSON.parse(v); } catch { return badType(f, ' JSON', v); } }
};
/** 把一個節點的全部參數換成真的值，並照欄位型別轉好。出錯會指出是哪個欄位、哪個變數。 */
export function resolveParams(params = {}, fields = [], scope = {}) {
  const out = {}, byId = new Map(fields.map((f) => [f.id, f]));
  for (const [k, raw] of Object.entries(params)) {
    const f = byId.get(k); if (f && (f.raw || RAW.has(f.type))) { out[k] = raw; continue; }
    try { const v = deep(raw, scope); out[k] = f && COERCE[f.type] && v !== undefined ? COERCE[f.type](v, f) : v; } catch (e) { if (e instanceof ExprError) { e.field ||= k; if (f && !e.message.startsWith('「' + (f.label || k))) e.message = `「${f.label || k}」裡面${e.message}`; } throw e; }
  }
  for (const f of fields) if (out[f.id] === undefined && f.default !== undefined) out[f.id] = structuredClone(f.default);
  return out;
}

// ---------- 條件 ----------
export const OPS = [
  { id: 'eq', name: '等於' }, { id: 'ne', name: '不等於' }, { id: 'gt', name: '大於' }, { id: 'gte', name: '大於或等於' }, { id: 'lt', name: '小於' }, { id: 'lte', name: '小於或等於' },
  { id: 'has', name: '包含' }, { id: 'lacks', name: '不包含' }, { id: 'empty', name: '是空的', unary: true }, { id: 'filled', name: '有內容', unary: true }, { id: 'before', name: '早於' }, { id: 'after', name: '晚於' }, { id: 'matches', name: '符合規則' }
];
const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^\s*[-+]?[\d,]*\.?\d+\s*%?\s*$/.test(v) ? Number(v.replace(/[,%\s]/g, '')) : typeof v === 'boolean' ? +v : NaN);
const measure = (v) => (Array.isArray(v) ? v.length : num(v));                       // 清單拿來比大小時，比的是筆數
const instant = (v) => { if (typeof v === 'number') return v; const t = toText(v).trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return Date.parse(t + 'T00:00:00'); return Date.parse(t); };
// 兩邊都是有時刻的時間：時差可能不同（+08:00、Z），要比的是同一條時間線上的先後，不是字
const moments = (a, b) => { const at = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) ? Date.parse(v) : NaN), x = at(a), y = at(b); return Number.isNaN(x) || Number.isNaN(y) ? null : x - y; };
export function compare(a, b) {
  if (blank(a) || blank(b)) return blank(a) && blank(b) ? 0 : blank(a) ? 1 : -1;      // 沒有值的排最後
  const x = num(a), y = num(b); if (!Number.isNaN(x) && !Number.isNaN(y)) return x - y; const gap = moments(a, b); if (gap !== null) return gap;
  return String(toText(a)).localeCompare(String(toText(b)), 'zh-Hant-TW', { numeric: true, sensitivity: 'base' });
}
function same(a, b) {
  if (blank(a) || blank(b)) return blank(a) && blank(b);
  if (typeof a === 'boolean' || typeof b === 'boolean') return truth(a) === truth(b);
  const x = measure(a), y = measure(b); if (!Number.isNaN(x) && !Number.isNaN(y)) return x === y; const gap = moments(a, b); if (gap !== null) return gap === 0;
  return toText(a).trim().toLowerCase() === toText(b).trim().toLowerCase();
}
const truth = (v) => (typeof v === 'string' ? /^(true|是|1|yes|on|有|會)$/i.test(v.trim()) : Array.isArray(v) ? v.length > 0 : !!v);
const contains = (a, b) => { const s = toText(b).trim().toLowerCase(); if (!s) return false; if (Array.isArray(a)) return a.some((x) => (x && typeof x === 'object' ? x.id === toText(b) || itemText(x).toLowerCase().includes(s) : toText(x).trim().toLowerCase() === s)); return toText(a).toLowerCase().includes(s); };
const TEST = {
  eq: same, ne: (a, b) => !same(a, b), gt: (a, b) => measure(a) > measure(b), gte: (a, b) => measure(a) >= measure(b), lt: (a, b) => measure(a) < measure(b), lte: (a, b) => measure(a) <= measure(b),
  has: contains, lacks: (a, b) => !contains(a, b), empty: (a) => blank(a) || (typeof a === 'string' && !a.trim()), filled: (a) => !(blank(a) || (typeof a === 'string' && !a.trim())),
  before: (a, b) => instant(a) < instant(b), after: (a, b) => instant(a) > instant(b), matches: (a, b) => { let re; try { const m = /^\/([\s\S]+)\/([a-z]*)$/.exec(b); re = m ? new RegExp(m[1], m[2].replace(/[^imsu]/g, '')) : new RegExp(b, 'i'); } catch { throw new ExprError(`「${b}」不是看得懂的規則寫法（正規表示式）。`, { expr: b }); } return re.test(toText(a).slice(0, 20000)); }
};
/** 一條規則成不成立：{ left, op, right }。left、right 可以放 {{變數}}。 */
export function testRule(rule, scope = {}) {
  if (rule.rules) return testConditions(rule, scope);
  if (!own(TEST, rule.op)) throw new ExprError(`沒有「${rule.op}」這種比較方式。`);
  return TEST[rule.op](resolve(rule.left, scope), resolve(rule.right, scope));
}
/** 沒有任何規則時視為成立。 */
export function testConditions(conditions, scope = {}) {
  const rules = Array.isArray(conditions) ? conditions : conditions?.rules || []; if (!rules.length) return true;
  return conditions.op === 'or' ? rules.some((r) => testRule(r, scope)) : rules.every((r) => testRule(r, scope));
}

// ---------- 用到哪些變數 ----------
/** 值裡面用到的變數路徑（去重）。機密會列成 'secret:名稱'。 */
export function refsIn(value) {
  const out = new Set();
  const read = (expr) => { if (SECRET.test(expr)) { out.add(expr.trim()); return; } const { body } = parsePipes(expr); if (!body || own(NAMED, body)) return; if (PATH.test(body)) { out.add(body.replace(/\s+/g, '')); return; } try { for (const p of formula(body).paths || []) out.add(p); } catch { for (const m of body.matchAll(/(^|[^\w.])([a-z][\w]*(?:\.[\w]+)+)/g)) out.add(m[2]); } };
  const walk = (v) => { if (typeof v === 'string') { if (v.includes('{{')) for (const p of split(v)) if (p.expr !== undefined) read(p.expr); } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x); };
  walk(value); return [...out];
}

// ---------- 說成人話 ----------
const SAY = { eq: '等於', ne: '不是', gt: '超過', gte: '至少有', lt: '不到', lte: '最多', has: '包含', lacks: '沒有包含', before: '早於', after: '晚於', matches: '符合規則' };
const GLOBAL_NAMES = { current_date: '今天的日期', current_time: '現在的時間', item: '這一筆', index: '第幾筆', user_timezone: '時區' };
/** 變數路徑 → 人看得懂的名稱：'tasks.pending' → '還沒做完的待辦' */
export function nameOf(path, flow) {
  const parts = partsOf(path), [root, key, ...rest] = parts, tail = rest.filter((x) => typeof x === 'string').join(' 的 ');
  if (root === 'vars') { const v = flow?.variables?.find((x) => x.name === key); return v?.note || String(key ?? '變數'); }
  if (root === 'item') return key === undefined ? '這一筆' : `這一筆的${FIELD_NAMES[key] || key}`;
  if (own(GLOBAL_NAMES, root)) return GLOBAL_NAMES[root];
  const def = root === 'trigger' ? triggerType(flow?.trigger?.type) : nodeType(flow?.nodes?.find((n) => n.id === root)?.type), node = flow?.nodes?.find((n) => n.id === root);
  const outs = typeof def?.outputs === 'function' ? def.outputs(node?.params || {}) : def?.outputs || [], o = key === undefined ? outs[0] : outs.find((x) => x.id === key);
  const said = o?.name || (key === undefined ? node?.name || String(root) : FIELD_NAMES[key] || String(key)), base = node && VAGUE.has(said) ? `「${node.name}」的${said}` : said; return tail ? `${base}的${FIELD_NAMES[tail] || tail}` : base;
}
const VAGUE = new Set(['數量', '筆數', '文字', '內容', '結果', '值', '標題', '名稱', '狀態', '清單']);   // 光說「數量」看不出是誰的，要加上步驟名稱
const FIELD_NAMES = { title: '標題', name: '名稱', status: '狀態', due: '期限', count: '數量', length: '數量', text: '內容', tags: '標籤', message: '訊息', priority: '重要度' };
function sideText(side, flow) {
  if (typeof side !== 'string' || !side.includes('{{')) return { text: Array.isArray(side) ? side.join('、') : toText(side) };
  const parts = split(side).filter((p) => p.expr !== undefined || p.text.trim()); if (parts.length > 1 || parts[0].expr === undefined) return { text: '「' + parts.map((p) => p.text ?? sideText(p.raw, flow).text).join('') + '」' };
  const { body, pipes } = parsePipes(parts[0].expr), len = /^(?:length|count|counta|len)\(\s*([^()]+)\s*\)$/i.exec(body), path = len ? len[1] : body, counted = !!len || pipes.some((p) => p.name === 'count') || /\.(count|length)$/.test(path);
  return PATH.test(path) ? { text: nameOf(path.replace(/\.(length)$/, ''), flow), counted } : { text: body };
}
const isTrue = (v) => v === true || v === 'true', isFalse = (v) => v === false || v === 'false';
function ruleText(rule, flow) {
  if (rule.rules) return `（${describeConditions(rule, flow)}）`;
  const l = sideText(rule.left, flow), r = sideText(rule.right, flow), n = l.counted ? ' 個' : '';
  if (rule.op === 'empty') return `沒有${l.text}`; if (rule.op === 'filled') return `有${l.text}`;
  if ((rule.op === 'eq' && isTrue(rule.right)) || (rule.op === 'ne' && isFalse(rule.right))) return l.text; if ((rule.op === 'eq' && isFalse(rule.right)) || (rule.op === 'ne' && isTrue(rule.right))) return `不是「${l.text}」`;
  const number = !Number.isNaN(num(rule.right)), value = number ? ` ${r.text}${n}` : typeof rule.right === 'string' && rule.right.includes('{{') ? r.text : `「${r.text}」`;
  return `${l.text}${rule.op === 'eq' && !number ? '是' : SAY[rule.op] || rule.op}${value}`;
}
/** 條件 → 一句白話：「剩下的待辦超過 3 個，而且明天會下雨」。沒有條件回「任何情況」。 */
export function describeConditions(conditions, flow) {
  const rules = (Array.isArray(conditions) ? conditions : conditions?.rules || []).filter(Boolean); if (!rules.length) return '任何情況';
  return rules.map((r) => ruleText(r, flow)).join(conditions.op === 'or' ? '，或是' : '，而且');
}
