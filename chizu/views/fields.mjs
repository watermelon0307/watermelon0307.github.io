// 欄位型別：名稱、圖示、怎麼顯示成文字、怎麼比大小、怎麼從文字讀回來。純函式，不碰畫面與儲存。
import { fmtDate, fmtDuration, fmtShort, today, hm, toDate, ymd } from '../core/time.mjs';
import { parseDate } from '../calc/dates.mjs';
import { readNumber } from '../calc/values.mjs';
import { chineseNumber } from '../nl/number.mjs';

const T = (type, name, icon, group, desc = '', more = {}) => ({ type, name, icon, group, desc, ...more });
export const FIELD_TYPES = [
  T('text', '文字', 'type', '常用'), T('longtext', '長文字', 'align-left', '常用'), T('number', '數字', 'hash', '常用'), T('select', '單選', 'circle-check', '常用'), T('multi', '多選', 'list-checks', '常用'), T('status', '狀態', 'loader', '常用', '像單選，會用在看板與進度'),
  T('date', '日期', 'calendar', '常用', '可以加上時刻'), T('check', '勾選', 'square-check', '常用'), T('tags', '標籤', 'tag', '常用', '和整個工作室共用同一組標籤'),
  T('currency', '金額', 'banknote', '數字'), T('percent', '百分比', 'percent', '數字'), T('rating', '評分', 'star', '數字'), T('progress', '進度', 'gauge', '數字'), T('duration', '時長', 'timer', '數字'), T('vote', '投票', 'thumbs-up', '數字', '點一下加一票'), T('autonumber', '編號', 'list-ordered', '數字', '新增時自動往下編', { auto: true }),
  T('daterange', '日期區間', 'calendar-range', '時間'), T('time', '時刻', 'clock', '時間'), T('created', '建立時間', 'calendar-plus', '時間', '', { auto: true }), T('updated', '修改時間', 'history', '時間', '', { auto: true }),
  T('image', '圖片', 'image', '附件'), T('file', '檔案', 'paperclip', '附件'), T('url', '網址', 'link', '附件'), T('email', 'Email', 'mail', '附件'), T('phone', '電話', 'phone', '附件'), T('color', '顏色', 'palette', '附件'), T('location', '地點', 'map-pin', '附件'),
  T('relation', '關聯', 'link-2', '連起來', '連到另一個資料庫或任何物件'), T('person', '人物', 'user', '連起來'), T('rollup', '彙總', 'sigma', '連起來', '把關聯到的資料加總、計數', { auto: true }), T('formula', '公式', 'square-function', '連起來', '用其他欄位算出來', { auto: true }), T('json', 'JSON', 'braces', '連起來')
];
const INFO = new Map(FIELD_TYPES.map((t) => [t.type, t]));
export const typeInfo = (type) => INFO.get(type) || INFO.get('text');
export const fieldIcon = (f) => f.icon || typeInfo(f.type).icon;
// 公式與彙總的結果是哪一種，篩選、排序、對齊就照那一種
export const baseType = (f) => (f.type === 'formula' ? f.result || 'text' : f.type === 'rollup' ? (/^(list|show)$/.test(f.rollup?.fn) ? 'text' : /^(earliest|latest)$/.test(f.rollup?.fn) ? 'date' : 'number') : f.type);
const NUM = new Set(['number', 'currency', 'percent', 'rating', 'progress', 'duration', 'vote', 'autonumber']), DAY = new Set(['date', 'created', 'updated', 'daterange']), OPT = new Set(['select', 'status']), MANY = new Set(['multi', 'tags']), LINK = new Set(['relation', 'person']);
export const isNumber = (f) => NUM.has(baseType(f)), isDate = (f) => DAY.has(baseType(f)), isOption = (f) => OPT.has(f.type), isMany = (f) => MANY.has(f.type) || (f.type === 'relation' && f.relation?.many !== false) || (f.type === 'person' && !!f.many), isLink = (f) => LINK.has(f.type), hasOptions = (f) => OPT.has(f.type) || f.type === 'multi';
export const editable = (f) => !f.readonly && !typeInfo(f.type).auto;
export const kindOf = (f) => (isNumber(f) ? 'number' : isDate(f) ? 'date' : f.type === 'check' || (f.type === 'formula' && f.result === 'check') ? 'check' : OPT.has(f.type) ? 'option' : MANY.has(f.type) ? 'many' : LINK.has(f.type) ? 'link' : f.type === 'image' || f.type === 'file' ? 'file' : 'text');

export const PALETTE = ['cocoa', 'cheese', 'caramel', 'strawberry', 'taro', 'sea', 'matcha'];
export const newId = (p = 'f') => p + '_' + Math.random().toString(36).slice(2, 9);
export const newOption = (name, list = []) => ({ id: newId('o'), name: name.trim(), color: PALETTE[(list.length + 1) % PALETTE.length] });
export const optionOf = (f, v) => f.options?.find((o) => o.id === v) || f.options?.find((o) => o.name === v) || null;
export function newField(type, name) {
  const t = typeInfo(type), f = { id: newId(), name: name || t.name, type };
  if (type === 'select' || type === 'multi') f.options = []; if (type === 'status') f.options = [{ id: 'todo', name: '還沒開始', color: 'cocoa' }, { id: 'doing', name: '進行中', color: 'cheese' }, { id: 'done', name: '完成', color: 'matcha', done: true }];
  if (type === 'rating') f.max = 5; if (type === 'currency') f.currency = 'TWD'; if (type === 'formula') f.formula = ''; if (type === 'relation') f.relation = { kind: 'any', many: true }; if (type === 'rollup') f.rollup = { relation: null, field: 'title', fn: 'count' };
  return f;
}

// ── 值 ──
export const isEmpty = (v) => v == null || v === '' || v === false || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && ('start' in v ? !v.start : 'lat' in v || 'address' in v ? v.lat == null && !v.address : !Object.keys(v).length));
const nf = new Map(), numberOf = (d, min = 0) => { const k = d + '/' + min; if (!nf.has(k)) nf.set(k, new Intl.NumberFormat('zh-TW', { maximumFractionDigits: d, minimumFractionDigits: min })); return nf.get(k); };
const money = new Map(), moneyOf = (c, d) => { const k = c + d; if (!money.has(k)) { let f; try { f = new Intl.NumberFormat('zh-TW', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', maximumFractionDigits: d, minimumFractionDigits: d }); } catch { f = numberOf(d); } money.set(k, f); } return money.get(k); };
export const digitsOf = (f, v) => f.format?.digits ?? (Number.isInteger(v) ? 0 : 2);
export function numText(f, v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return v == null ? '' : String(v); const t = baseType(f), d = digitsOf(f, v);
  if (t === 'currency') return moneyOf(f.currency || 'TWD', d).format(v).replace(/^TW\$|^NT\$/, '$'); if (t === 'percent' || t === 'progress') return numberOf(f.format?.digits ?? 1).format(v) + '%'; if (t === 'duration') return fmtDuration(v);
  return numberOf(f.format?.digits ?? 6, f.format?.digits ?? 0).format(v) + (f.format?.unit ? ' ' + f.format.unit : '');
}
export const dayOf = (v) => (v == null || v === '' ? null : typeof v === 'object' ? dayOf(v.start) : /^\d{4}-\d\d-\d\d$/.test(v) ? v : /^\d{4}-\d\d-\d\dT/.test(v) ? ymd(toDate(v)) : null);
export const timeIn = (v) => (typeof v === 'string' && v.length > 10 ? hm(toDate(v)) : typeof v === 'object' && v ? timeIn(v.start) : null);
// 今年的、前後半年內的不寫年份；一段期間的後半，年份一樣就不再寫一次
const dayText = (d, bare) => (bare || d.slice(0, 4) === today().slice(0, 4) || Math.abs(toDate(d) - Date.now()) < 180 * 864e5 ? fmtShort(d) : `${d.slice(0, 4)}/${fmtShort(d)}`);
export const dateText = (v, { long, bare } = {}) => { if (!v) return ''; if (typeof v === 'object') { const a = dayOf(v.start), b = dayOf(v.end); return a && b === a && !timeIn(v.end) ? dateText(v.start, { long }) : [dateText(v.start, { long }), dateText(v.end, { long, bare: !!a && !!b && a.slice(0, 4) === b.slice(0, 4) })].filter(Boolean).join(' – '); } const d = dayOf(v), t = timeIn(v); if (!d) return String(v); return (long ? fmtDate(d) : dayText(d, bare)) + (t ? ' ' + t : ''); };
// 顯示成文字：匯出、搜尋、排序、沒有特別畫法的格子都用它。name(id) 把關聯的代號換成名稱
export function textOf(f, v, name = String) {
  if (v == null || v === '') return ''; if (v?.error) return v.error; const t = baseType(f);
  if (NUM.has(t)) return numText(f, v); if (DAY.has(t)) return dateText(v); if (OPT.has(f.type)) return optionOf(f, v)?.name || String(v); if (f.type === 'multi') return [].concat(v).map((x) => optionOf(f, x)?.name || x).join('、');
  if (LINK.has(f.type)) return [].concat(v).map((x) => name(x)).filter(Boolean).join('、'); if (f.type === 'check' || typeof v === 'boolean') return v ? '是' : '否'; if (f.type === 'location') return v.address || (v.lat != null ? `${(+v.lat).toFixed(5)}, ${(+v.lng).toFixed(5)}` : '');
  if (f.type === 'image' || f.type === 'file') return [].concat(v).map((x) => x?.name || (typeof x === 'string' && /^https?:/.test(x) ? x : '檔案')).join('、'); if (f.type === 'json') return typeof v === 'string' ? v : JSON.stringify(v); return Array.isArray(v) ? v.join('、') : typeof v === 'object' ? JSON.stringify(v) : String(v);
}

// ── 比大小 ── 空的一律排最後，正著排、反著排都一樣
const zh = new Intl.Collator('zh-Hant-TW', { numeric: true, sensitivity: 'base' });
export function sortKey(f, v, name) {
  if (v == null || v === '' || v?.error || (Array.isArray(v) && !v.length)) return null; const t = baseType(f);
  if (NUM.has(t)) return typeof v === 'number' ? v : Number(v) || 0; if (DAY.has(t)) { const s = typeof v === 'object' ? v.start : v; return s ? (s.length > 10 ? toDate(s).getTime() : new Date(s + 'T00:00').getTime()) : null; }
  if (OPT.has(f.type)) { const i = f.options?.findIndex((o) => o.id === v || o.name === v); return i < 0 ? 999 : i; } if (typeof v === 'boolean') return v ? 0 : 1; return textOf(f, v, name);
}
export const compareKeys = (a, b, dir) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : (typeof a === 'number' && typeof b === 'number' ? a - b : zh.compare(a, b)) * dir);

// ── 從文字讀回來 ── 貼上、匯入、直接在格子裡打字。回 undefined 是看不懂
const amount = (s) => { const r = readNumber(s); if (r) return r; const t = s.replace(/^(?:NT|US)?[$＄]\s*/i, '').replace(/\s*[元塊]$/, '').replace(/^(\d+(?:\.\d+)?)\s*[kＫ]$/i, '$1千'), m = /^(\d+)([千萬])(\d)$/.exec(t), n = m ? (+m[1] + m[3] / 10) * (m[2] === '千' ? 1e3 : 1e4) : chineseNumber(t); return n == null || !Number.isFinite(n) ? null : { n }; };   // 1.5萬、3千5、兩萬五、12k
export function parseValue(f, text, { create } = {}) {
  const s = String(text ?? '').trim(); if (!s) return f.type === 'check' ? false : isMany(f) ? [] : null; const y = +today().slice(0, 4);
  switch (f.type) {
    case 'number': case 'currency': case 'rating': case 'vote': { const n = amount(s); if (!n) return undefined; return f.type === 'rating' ? Math.max(0, Math.min(f.max || 5, Math.round(n.n))) : n.n; }
    case 'percent': case 'progress': { const n = amount(s); if (!n) return undefined; const v = n.percent ? Math.round(n.n * 1e6) / 1e4 : n.n; return f.type === 'progress' ? Math.max(0, Math.min(100, v)) : v; }
    case 'duration': { let m = /^(\d+):(\d\d)$/.exec(s); if (m) return +m[1] * 60 + +m[2]; m = /^(?:([\d.]+)\s*(?:小時|h(?:r|ours?)?))?\s*(?:([\d.]+)\s*(?:分鐘?|m(?:in(?:ute)?s?)?))?$/i.exec(s); if (m && (m[1] || m[2])) return Math.round((+m[1] || 0) * 60 + (+m[2] || 0)); const n = readNumber(s); return n ? n.n : undefined; }
    case 'date': { const d = parseDate(s, { year: y }); if (!d) return undefined; const p = String(d.toISO?.() ?? d.iso ?? d); return dayFrom(d, p, f); }
    case 'daterange': { const [a, b] = s.split(/\s*(?:–|—|~|～|至|到)\s*/), x = parseValue({ type: 'date' }, a), e = b ? parseValue({ type: 'date' }, b) : null; return x ? { start: x, end: e || null } : undefined; }
    case 'time': { const m = /^(上午|下午|am|pm)?\s*(\d{1,2})[:：.點](\d\d)?/i.exec(s); if (!m) return undefined; let h = +m[2]; if (/下午|pm/i.test(m[1] || '') && h < 12) h += 12; return h < 24 ? String(h).padStart(2, '0') + ':' + (m[3] || '00') : undefined; }
    case 'check': return /^(true|1|是|yes|y|v|x|✓|✔|☑|完成|done|on)$/i.test(s);
    case 'select': case 'status': { const o = optionOf(f, s); return o ? o.id : create ? create(s).id : undefined; }
    case 'multi': return s.split(/\s*[,，、;；\n]\s*/).filter(Boolean).map((x) => optionOf(f, x)?.id || create?.(x).id).filter(Boolean);
    case 'tags': return [...new Set(s.split(/\s*[,，、;；\n#]\s*|\s+/).filter(Boolean))];
    case 'location': { const m = /^(-?\d{1,2}(?:\.\d+)?)\s*[,，]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(s); return m ? { lat: +m[1], lng: +m[2], address: '' } : { address: s, lat: null, lng: null }; }
    case 'json': try { return JSON.parse(s); } catch { return undefined; }
    case 'image': case 'file': return /^https?:/.test(s) ? [{ url: s, name: s.split('/').pop() }] : undefined;
    default: return s;
  }
}
const pad = (n) => String(n).padStart(2, '0');
function dayFrom(d, p, f) { const iso = /^\d{4}-\d\d-\d\d/.test(p) ? p : d.y ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : null; if (!iso) return undefined; return f.time && /T\d\d:\d\d/.test(iso) ? iso.slice(0, 16) : iso.slice(0, 10); }

// ── 做完了沒 ── 有「算完成」選項的狀態，或叫做「完成」的勾選
const DONE = new WeakMap();
export function doneField(source) { const l = source.fields; if (DONE.has(l)) return DONE.get(l); const f = l.find((x) => x.type === 'status' && x.options?.some((o) => o.done)) || l.find((x) => x.type === 'check' && editable(x) && /完成|做完|done/i.test(x.name)); DONE.set(l, f); return f; }
export const isDone = (source, o, f = doneField(source)) => { if (!f || !o) return false; const v = source.get(o, f.id); return f.type === 'check' ? !!v : !!optionOf(f, v)?.done; };
