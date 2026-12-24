// 欄位型別：名稱、圖示、怎麼變成文字、怎麼從文字讀回來、怎麼比大小、怎麼算底部的統計。
// 純函式，Node 與瀏覽器都能跑；要知道「這個代號是誰」時從 ctx.nameOf(id)、ctx.idOf(名字, 欄位) 拿（來源 source 就有這兩個）。
//
// 存在 props[欄位id] 的值：
//   text longtext url email phone → 文字　number currency → 數字　percent progress → 0–100　rating vote autonumber → 整數　duration → 分鐘
//   check → true／false　select status → 選項 id　multi → [選項 id]　tags → [字]　time → 'HH:mm'　color → '#RRGGBB'　json → 任何 JSON
//   date → 'YYYY-MM-DD'，有時刻就是帶時差的 ISO　daterange → { start, end }　person → [人物 id 或名字]　relation → [物件 id]
//   file image → [{ blobId 或 url, name, size, mime }]　location → { name, lat?, lng? }　formula rollup created updated 是算出來的，不存
import { readNumber } from '../calc/values.mjs';
import { parseDate } from '../calc/dates.mjs';
import { shortId } from '../core/id.mjs';
import { toDate, toISO, dateOf, timeOf, hasTime, addDays, today as todayOf, fmtRelDay, fmtDuration } from '../core/time.mjs';

// family 決定篩選條件、排序與統計用哪一套
const T = (name, icon, family, width, more) => ({ name, icon, family, width, ...more });
export const TYPES = {
  text: T('文字', 'type', 'text', 180), longtext: T('長文字', 'align-left', 'text', 240),
  number: T('數字', 'hash', 'number', 110), currency: T('金額', 'circle-dollar-sign', 'number', 120), percent: T('百分比', 'percent', 'number', 100),
  progress: T('進度', 'gauge', 'number', 150), rating: T('評分', 'star', 'number', 130), vote: T('投票', 'thumbs-up', 'number', 90), duration: T('時長', 'timer', 'number', 110),
  select: T('單選', 'circle-dot', 'option', 130), status: T('狀態', 'circle-dashed', 'option', 130), multi: T('多選', 'list-checks', 'options', 180), tags: T('標籤', 'tags', 'tags', 180), check: T('核取方塊', 'square-check', 'check', 90),
  date: T('日期', 'calendar', 'date', 140), daterange: T('日期區間', 'calendar-range', 'range', 200), time: T('時刻', 'clock', 'time', 90),
  person: T('人物', 'user', 'refs', 140), relation: T('關聯', 'link-2', 'refs', 180),
  file: T('附件', 'paperclip', 'file', 180), image: T('圖片', 'image', 'file', 120), url: T('網址', 'link', 'text', 180), email: T('信箱', 'mail', 'text', 190), phone: T('電話', 'phone', 'text', 140), location: T('地點', 'map-pin', 'text', 160), color: T('顏色', 'palette', 'text', 110),
  formula: T('公式', 'square-function', 'any', 130, { computed: true }), rollup: T('彙總', 'sigma', 'any', 130, { computed: true }),
  autonumber: T('自動編號', 'list-ordered', 'number', 100, { computed: true }), created: T('建立時間', 'calendar-plus', 'date', 140, { computed: true }), updated: T('修改時間', 'history', 'date', 140, { computed: true }), json: T('JSON', 'braces', 'text', 180)
};
// 選型別時的分組
export const TYPE_GROUPS = [['常用', ['text', 'longtext', 'number', 'select', 'status', 'multi', 'check', 'date']], ['數字', ['currency', 'percent', 'progress', 'rating', 'vote', 'duration']], ['時間', ['daterange', 'time', 'created', 'updated']], ['連結', ['relation', 'rollup', 'person', 'tags', 'url', 'email', 'phone', 'location']], ['檔案', ['image', 'file']], ['其他', ['formula', 'autonumber', 'color', 'json']]];
export const typeInfo = (type) => TYPES[type] || TYPES.text;
export const iconFor = (f) => f?.icon || typeInfo(f?.type).icon;
export const isComputed = (f) => !!typeInfo(f?.type).computed || !!f?.computed;
export const isReadonly = (f) => !!f?.readonly || isComputed(f);

export const TONES = ['cheese', 'sea', 'matcha', 'strawberry', 'taro', 'caramel', 'cocoa', 'red', 'gray'];
export const TONE_NAMES = { cheese: '起司黃', caramel: '焦糖橘', taro: '芋泥紫', matcha: '抹茶綠', strawberry: '草莓粉', sea: '海鹽藍', cocoa: '可可', red: '紅', gray: '灰' };
export const nextTone = (options = []) => { const n = (t) => options.filter((o) => o.color === t).length, pool = TONES.slice(0, 7); return pool.reduce((a, b) => (n(b) < n(a) ? b : a), pool[0]); };
export const newOption = (name, options = [], color) => ({ id: 'o_' + shortId(6), name: String(name).trim(), color: color || nextTone(options) });
export const statusOptions = () => [{ id: 'todo', name: '待處理', color: 'gray' }, { id: 'doing', name: '進行中', color: 'cheese' }, { id: 'done', name: '已完成', color: 'matcha', done: true }];
/** 新欄位：補好這個型別需要的設定。 */
export function newField(type, patch = {}) {
  const f = { id: 'f_' + shortId(7), name: typeInfo(type).name, type, ...patch };
  if (type === 'status') f.options ||= statusOptions(); else if (type === 'select' || type === 'multi') f.options ||= [];
  if (type === 'rating') f.max ||= 5; if (type === 'currency') f.currency ||= 'TWD'; if (type === 'relation') f.relation = { many: true, ...f.relation }; if (type === 'formula') f.formula ??= '';
  return f;
}
export const uniqueName = (name, taken) => { let n = name, i = 2; while (taken.includes(n)) n = `${name} ${i++}`; return n; };

/** 公式或彙總算不出來時的值：畫面顯示白話原因，不會當成資料。 */
export class FieldError { constructor(message) { this.message = message; } toString() { return ''; } }
export const isErr = (v) => v instanceof FieldError;

// ---------- 整理成固定的樣子 ----------
const list = (v) => (v === null || v === undefined || v === '' ? [] : Array.isArray(v) ? v : [v]);
const fileOf = (x) => (typeof x === 'string' ? (x.startsWith('blob_') ? { blobId: x, name: '' } : { url: x, name: decodeURI(x.split(/[?#]/)[0].split('/').pop() || x) }) : x);
/** 別的地方（自動化、匯入）寫進來的值可能長得不太一樣，讀的時候統一。 */
export function normalize(field, v) {
  if (v === undefined || v === null) return ['multi', 'tags', 'person', 'relation', 'file', 'image'].includes(field.type) ? [] : field.type === 'check' ? false : null;
  switch (field.type) {
    case 'multi': case 'tags': case 'person': case 'relation': return list(v);
    case 'file': case 'image': return list(v).map(fileOf);
    case 'check': return v === true || v === 'true';
    case 'location': return typeof v === 'string' ? (v ? { name: v } : null) : v.name || v.lat != null ? v : v.title ? { ...v, name: v.title } : null;
    case 'daterange': return typeof v === 'string' ? { start: v, end: v } : v.start || v.end ? v : null;
    case 'number': case 'currency': case 'percent': case 'progress': case 'rating': case 'vote': case 'duration': case 'autonumber': return typeof v === 'number' ? v : v === '' ? null : Number.isFinite(+v) ? +v : null;
    default: return v === '' ? null : v;
  }
}
export const isEmpty = (v) => v === null || v === undefined || v === '' || v === false || isErr(v) || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && 'start' in v && !v.start && !v.end);
export const optionOf = (field, id) => field.options?.find((o) => o.id === id) || (id ? { id, name: String(id), color: 'gray' } : null);
export const isDone = (field, v) => (field.type === 'check' ? v === true : ['select', 'status'].includes(field.type) ? !!optionOf(field, v)?.done : field.type === 'progress' ? v >= 100 : !isEmpty(v));

// ---------- 顯示 ----------
const SIGNS = { TWD: 'NT$', USD: 'US$', JPY: '¥', CNY: 'CN¥', EUR: '€', KRW: '₩', HKD: 'HK$', GBP: '£', SGD: 'S$', AUD: 'A$', THB: '฿', VND: '₫' };
export const CURRENCIES = Object.entries({ TWD: '新台幣', USD: '美元', JPY: '日圓', EUR: '歐元', CNY: '人民幣', HKD: '港幣', KRW: '韓元', GBP: '英鎊', SGD: '新加坡幣', AUD: '澳幣', THB: '泰銖', VND: '越南盾' }).map(([v, label]) => ({ v, label, sub: `${v} ${SIGNS[v]}` }));
const group = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** format：'plain' 不加逗號（預設）、'comma' 千分位；decimals 固定幾位小數，不設就照原本的。 */
export function numberText(n, { format, decimals } = {}) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  const s = decimals != null ? n.toFixed(decimals) : String(+n.toPrecision(12)), [a, b] = s.split('.');
  return (format === 'comma' ? group(a) : a) + (b ? '.' + b : '');
}
export const moneyText = (n, field) => (n < 0 ? '-' : '') + (SIGNS[field.currency || 'TWD'] || `${field.currency} `) + numberText(Math.abs(n), { format: 'comma', decimals: field.decimals ?? (Number.isInteger(n) ? 0 : 2) });
export function dateText(v, field = {}) { if (!v) return ''; const d = field.format === 'abs' ? dateOf(v).replace(/-/g, '/') : fmtRelDay(dateOf(v)); return hasTime(v) ? `${d} ${timeOf(v)}` : d; }
const rangeText = (v, field) => { if (!v) return ''; const a = dateText(v.start, field), b = v.end && v.end !== v.start ? dateText(v.end, field) : ''; return b ? `${a} – ${b}` : a; };
export const autoText = (n, f) => (n == null ? '' : (f.prefix || '') + String(n).padStart(f.digits || 0, '0'));
export const placeText = (v) => v?.name || (v?.lat != null ? `${(+v.lat).toFixed(4)}, ${(+v.lng).toFixed(4)}` : '');
const names = (v, ctx) => v.map((id) => ctx?.nameOf?.(id) ?? (/^[a-z]+_[0-9A-Z]{26}$/.test(id) ? null : String(id))).filter(Boolean);
const plainText = (v) => (v === null || v === undefined ? '' : Array.isArray(v) ? v.map(plainText).filter(Boolean).join('、') : typeof v === 'object' ? v.name || v.title || JSON.stringify(v) : typeof v === 'boolean' ? (v ? '是' : '否') : String(v));

/** 值 → 畫面上的字。搜尋、分組、「包含」條件看的也是這個。 */
/** 沒有寫名稱的那一筆，用第一個有內容的欄位當稱呼；圖片、打勾這種看了也認不出是哪一筆的跳過 */
export function standIn(source, item) { for (const f of source.fields) { if (f.main || WORDLESS.has(f.type)) continue; const s = String(toText(f, source.get(item, f.id), source) || '').split('\n')[0].trim(); if (s) return s.slice(0, 60); } return ''; }
const WORDLESS = new Set(['check', 'image', 'file', 'color', 'rating', 'vote', 'progress', 'json', 'autonumber', 'created', 'updated']);
export function toText(field, v, ctx) {
  if (isErr(v)) return ''; if (v === null || v === undefined || v === '') return '';
  switch (field.type) {
    case 'number': return numberText(v, field) + (field.unit ? ' ' + field.unit : '');
    case 'currency': return moneyText(v, field);
    case 'percent': case 'progress': return numberText(v, field) + '%';
    case 'rating': case 'vote': return String(v);
    case 'duration': return fmtDuration(v);
    case 'autonumber': return autoText(v, field);
    case 'check': return v ? '是' : '';
    case 'select': case 'status': return optionOf(field, v)?.name || '';
    case 'multi': return list(v).map((x) => optionOf(field, x)?.name).filter(Boolean).join('、');
    case 'tags': return list(v).join('、');
    case 'person': case 'relation': return names(list(v), ctx).join('、');
    case 'date': case 'created': case 'updated': return dateText(v, field);
    case 'daterange': return rangeText(v, field);
    case 'file': case 'image': return list(v).map((x) => x.name || x.url || '檔案').join('、');
    case 'location': return placeText(v);
    case 'json': return typeof v === 'string' ? v : JSON.stringify(v);
    case 'formula': case 'rollup': return computedText(field, v);
    default: return plainText(v);
  }
}
const RE_DAY = /^\d{4}-\d{2}-\d{2}(T|$)/;
export function computedText(field, v) {
  // 沒指定小數位數時留短一點：算出來的 36.153846% 沒有人想看
  const short = (n, digits) => (field.decimals != null || !Number.isFinite(n) ? n : Math.abs(n) >= 1 || n === 0 ? +n.toFixed(digits) : +n.toPrecision(2));
  if (typeof v === 'number') return field.as === 'currency' || field.currency ? moneyText(v, field) : field.as === 'percent' ? numberText(short(v * (field.type === 'rollup' ? 1 : 100), 1), { decimals: field.decimals ?? undefined }) + '%' : field.as === 'duration' ? fmtDuration(v) : numberText(short(v, 2), { format: field.format, decimals: field.decimals }) + (field.unit ? ' ' + field.unit : '');
  if (typeof v === 'string' && RE_DAY.test(v)) return dateText(v, field);
  return Array.isArray(v) ? v.map((x) => computedText(field, x)).filter(Boolean).join('、') : plainText(v);
}
/** 匯出、複製到別的軟體用的字：日期是 ISO、數字不加符號，貼回來讀得懂。 */
export function toExport(field, v, ctx) {
  if (isErr(v) || v === null || v === undefined) return '';
  switch (field.type) {
    case 'number': case 'currency': case 'rating': case 'vote': return String(v);
    case 'percent': case 'progress': return v + '%';
    case 'check': return v ? '是' : '否';
    case 'date': case 'created': case 'updated': return dayStamp(v);
    case 'daterange': return [v.start, v.end].filter(Boolean).map(dayStamp).join(' ~ ');
    case 'file': case 'image': return list(v).map((x) => x.url || x.name).filter(Boolean).join('、');
    case 'location': return v.lat != null ? `${v.name ? v.name + ' ' : ''}(${v.lat}, ${v.lng})` : v.name || '';
    case 'formula': case 'rollup': return typeof v === 'number' ? String(+v.toPrecision(12)) : typeof v === 'string' && RE_DAY.test(v) ? dayStamp(v) : plainText(v);
    default: return toText(field, v, ctx);
  }
}
const dayStamp = (v) => (hasTime(v) ? `${dateOf(v)} ${timeOf(v)}` : v);

// ---------- 從文字讀回來 ----------
const DAYS = { 今天: 0, 今日: 0, 明天: 1, 明日: 1, 後天: 2, 大後天: 3, 昨天: -1, 昨日: -1, 前天: -2, today: 0, tomorrow: 1, yesterday: -1 };
export function readDate(text, { today = todayOf() } = {}) {
  const s = String(text).trim(), w = DAYS[s.toLowerCase()]; if (w !== undefined) return addDays(today, w);
  const d = parseDate(s.replace(/\s*\((?:週|星期)?[一二三四五六日天]\)\s*/, ' ').trim(), { year: +today.slice(0, 4) }); if (!d || d.kind === 'time' || d.kind === 'duration') return null;
  return d.kind === 'date' ? d.toISO() : toISO(toDate(d.toISO()));
}
const DIGIT = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
export function readDuration(text) {
  const s = String(text).trim().replace(/[一二兩三四五六七八九十](?=\s*(?:個|小時|分|時))/g, (c) => DIGIT[c]).replace(/(\d+)\s*個半(?:小時|鐘頭)?/, '$1小時30分'); let m; if ((m = /^(\d+):(\d{2})$/.exec(s))) return +m[1] * 60 + +m[2]; if (/^\d+(\.\d+)?$/.test(s)) return Math.round(+s);
  const h = /(\d+(?:\.\d+)?)\s*(?:個)?\s*(?:小時|時|hours?|hrs?|h)(半)?/i.exec(s), n = /(\d+(?:\.\d+)?)\s*(?:分鐘|分|minutes?|mins?|m(?!o))/i.exec(s), half = /半(?:個)?小時/.test(s) && !h;
  return h || n || half ? Math.round((h ? +h[1] * 60 + (h[2] ? 30 : 0) : 0) + (n ? +n[1] : 0) + (half ? 30 : 0)) : null;
}
const YES = /^(true|yes|y|是|有|對|1|v|x|✓|✔|☑|✅|on|完成|已完成|done|打勾)$/i, NO = /^(false|no|n|否|沒有|無|不|0|✗|✘|☐|off|未完成|-)$/i;
const splitList = (s) => String(s).split(/\s*[、,，;；|\n]\s*/).map((x) => x.trim()).filter(Boolean);
export const RE_URL = /^(https?:\/\/|www\.)[^\s]+$/i, RE_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, RE_PHONE = /^\+?[\d\s()#-]{7,20}$/, RE_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i, RE_IMAGE = /^https?:\/\/\S+\.(?:png|jpe?g|gif|webp|avif|svg)(?:[?#]\S*)?$/i;
const NUMERIC = ['number', 'currency', 'percent', 'progress', 'rating', 'vote', 'duration'];
/**
 * 文字 → 這個欄位的值：{ value, add }；讀不懂是 { value:null, bad:true }。
 * add 是選項裡還沒有的名稱（要不要新增由呼叫的人決定，value 裡先放名稱）。
 */
export function fromText(field, text, ctx = {}) {
  const s = String(text ?? '').trim(); if (!s) return { value: field.type === 'check' ? false : normalize(field, null) };
  const bad = { value: normalize(field, null), bad: true };
  switch (field.type) {
    case 'number': case 'currency': { const n = readNumber(s.replace(/\s*(?:元|円|塊)$/, '')); return n ? { value: n.n } : field.unit && s.endsWith(field.unit) ? fromText({ ...field, unit: null }, s.slice(0, -field.unit.length), ctx) : bad; }
    case 'percent': case 'progress': { const n = readNumber(s); if (!n) return bad; const v = +(n.percent ? n.n * 100 : n.n).toPrecision(12); return { value: field.type === 'progress' ? Math.max(0, Math.min(100, v)) : v }; }
    case 'rating': { const stars = (s.match(/[★⭐]/gu) || []).length, n = stars || parseFloat(s); return Number.isFinite(n) ? { value: Math.max(0, Math.min(field.max || 5, Math.round(n))) } : bad; }
    case 'vote': { const n = readNumber(s); return n ? { value: Math.round(n.n) } : bad; }
    case 'duration': { const n = readDuration(s); return n === null ? bad : { value: n }; }
    case 'check': return YES.test(s) ? { value: true } : NO.test(s) ? { value: false } : bad;
    case 'select': case 'status': { const o = findOption(field, s); return o ? { value: o.id } : { value: s, add: [s] }; }
    case 'multi': { const parts = splitList(s), add = []; return { value: parts.map((p) => findOption(field, p)?.id ?? (add.push(p), p)), add }; }
    case 'tags': return { value: [...new Set(splitList(s).map((x) => x.replace(/^#/, '')))] };
    case 'date': { const d = readDate(s, ctx); return d ? { value: d } : bad; }
    case 'daterange': { const p = s.split(/\s*(?:~|～|–|—|→|至|到|\s-\s)\s*/).map((x) => readDate(x, ctx)); return p[0] ? { value: { start: p[0], end: p[1] || p[0] } } : bad; }
    case 'time': { const m = /(\d{1,2}):(\d{2})/.exec(s) || /(\d{1,2})\s*點(?:\s*(\d{1,2})\s*分)?/.exec(s); if (!m || +m[1] > 24) return bad; const pm = /下午|晚上|pm/i.test(s) && +m[1] < 12 ? 12 : 0; return { value: `${String((+m[1] + pm) % 24).padStart(2, '0')}:${String(+(m[2] || 0)).padStart(2, '0')}` }; }
    case 'person': return { value: splitList(s).map((x) => ctx.idOf?.(x.replace(/^@/, ''), field) || x.replace(/^@/, '')) };
    case 'relation': { const lost = [], value = splitList(s).map((x) => ctx.idOf?.(x, field) || (lost.push(x), null)).filter(Boolean); return { value: [...new Set(value)], bad: !value.length, lost }; }
    case 'file': case 'image': { const u = s.split(/[\s、,]+/).filter((x) => /^https?:\/\//.test(x)); return u.length ? { value: u.map(fileOf) } : bad; }
    case 'url': return { value: /^www\./i.test(s) ? 'https://' + s : s };
    case 'color': return RE_COLOR.test(s) ? { value: s.length === 4 ? '#' + [...s.slice(1)].map((c) => c + c).join('').toUpperCase() : s.toUpperCase() } : bad;
    case 'location': { const m = /\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,，]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/.exec(s); return { value: m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? { name: s.slice(0, m.index).trim(), lat: +m[1], lng: +m[2] } : { name: s } }; }
    case 'json': try { return { value: JSON.parse(s) }; } catch { return bad; }
    case 'text': case 'email': case 'phone': return { value: s };                    // 從別的表格貼過來常帶前後空白
    default: return { value: String(text) };
  }
}
const findOption = (field, s) => { const k = s.toLowerCase(); return field.options?.find((o) => o.id === s || o.name.toLowerCase() === k); };

// ---------- 換型別 ----------
/**
 * 一整欄換成另一種型別 → { field, values, lost }。field 帶著新長出來的選項；lost 是換過去會不見的筆數。
 * 匯入檔案時，來源當成文字欄位，走同一條路。
 */
export function convertColumn(from, to, values, ctx = {}) {
  const field = { ...to, options: to.options ? [...to.options] : undefined }, listy = ['multi', 'select', 'status'].includes(to.type); if (listy) field.options ||= [];
  if (listy && !field.options.length && from.options?.length) field.options = from.options.map((o) => ({ ...o }));
  let lost = 0, cut = 0;                                                          // lost：看不懂變空白；cut：好幾個只留第一個
  const out = values.map((v) => {
    if (isEmpty(v) && v !== false) return normalize(field, null);
    const r = convertValue(from, field, v, ctx); if (r.add?.length) { const ids = r.add.map((name) => { let o = findOption(field, name); if (!o) field.options.push(o = newOption(name, field.options)); return [name, o.id]; }); const m = new Map(ids); r.value = Array.isArray(r.value) ? [...new Set(r.value.map((x) => m.get(x) ?? x))] : m.get(r.value) ?? r.value; }
    if (r.bad) lost++; else if (r.cut) cut++; return r.value;
  });
  return { field, values: out, lost, cut };
}
function convertValue(from, to, v, ctx) {
  if (from.type === to.type) return { value: v };
  if (NUMERIC.includes(from.type) && NUMERIC.includes(to.type)) return { value: to.type === 'rating' ? Math.max(0, Math.min(to.max || 5, Math.round(v))) : to.type === 'progress' ? Math.max(0, Math.min(100, v)) : v };
  if (from.type === 'date' && to.type === 'daterange') return { value: { start: v, end: v } }; if (from.type === 'daterange' && to.type === 'date') return { value: v.start || v.end };
  if (['select', 'status'].includes(from.type) && to.type === 'check') return { value: !!optionOf(from, v)?.done || YES.test(optionOf(from, v)?.name || '') };
  if (from.type === 'multi' && ['select', 'status'].includes(to.type)) return { ...fromText(to, optionOf(from, list(v)[0])?.name || '', ctx), cut: list(v).length > 1 };
  if (['file', 'image'].includes(from.type) && ['file', 'image'].includes(to.type)) return { value: v };
  if (from.type === 'check' && ['select', 'status'].includes(to.type)) return fromText(to, v ? '是' : '否', ctx);
  return fromText(to, toExport(from, v, ctx), ctx);
}
const HINTS = [[/(標籤|tags?|關鍵字|類型標記)$/i, 'tags'], [/(圖片|照片|封面|立繪|頭像|海報|插圖|截圖|image|photo|avatar|cover)/i, 'image'], [/(備註|說明|描述|簡介|內容|心得|筆記|性格|設定|步驟|作法|note|desc)/i, 'longtext']];
/** 看名稱與內容猜欄位型別：{ type, …設定 }。沒有內容時只看名稱（見 guessType）。 */
export function inferType(values, name = '') {
  const vs = values.map((v) => String(v ?? '').trim()).filter(Boolean).slice(0, 400), all = (fn) => vs.every(fn), n = vs.length; if (!n) return guessType(name);
  if (all((v) => YES.test(v) || NO.test(v)) && !all((v) => /^\d+$/.test(v))) return { type: 'check' };
  if (all((v) => RE_IMAGE.test(v))) return { type: 'image' }; if (all((v) => RE_URL.test(v))) return { type: 'url' }; if (all((v) => RE_MAIL.test(v))) return { type: 'email' }; if (all((v) => RE_COLOR.test(v))) return { type: 'color' };
  if (all((v) => /^[★☆⭐]+$/u.test(v))) return { type: 'rating', max: 5 };
  const nums = vs.map((v) => (/^0\d+$/.test(v) || /^\d{12,}$/.test(v) ? null : readNumber(v)));
  if (nums.every(Boolean)) {
    if (nums.every((x) => x.percent)) return { type: /進度|完成|progress/i.test(name) ? 'progress' : 'percent' };
    if (nums.some((x) => x.currency) || /(金額|價格|單價|費用|預算|花費|總價|售價|price|cost|amount)/i.test(name)) return { type: 'currency', currency: nums.some((x) => /US/.test(x.currency)) ? 'USD' : 'TWD' };
    if (/(評分|評價|星等|rating|stars?)/i.test(name) && nums.every((x) => x.n >= 0 && x.n <= 5)) return { type: 'rating', max: 5 };
    if (/(進度|progress)/i.test(name) && nums.every((x) => x.n >= 0 && x.n <= 100)) return { type: 'progress' };
    return nums.some((x) => x.grouped) ? { type: 'number', format: 'comma' } : { type: 'number' };
  }
  if (all((v) => /^\d{1,2}:\d{2}$/.test(v))) return { type: 'time' };
  if (all((v) => readDate(v))) return { type: 'date', ...(vs.some((v) => /\d{1,2}:\d{2}/.test(v)) ? { time: true } : null) };
  if (all((v) => /(~|～|–|→|至|到)/.test(v) && fromText({ type: 'daterange' }, v).value)) return { type: 'daterange' };
  if (all((v) => RE_PHONE.test(v)) && /電話|手機|phone|tel|mobile/i.test(name)) return { type: 'phone' };
  if (vs.some((v) => v.includes('\n')) || vs.reduce((a, v) => a + v.length, 0) / n > 48) return { type: 'longtext' };
  const uniq = new Set(vs), parts = vs.flatMap(splitList), words = new Set(parts), hint = HINTS.find(([re, t]) => t === 'tags' && re.test(name));
  if (hint || (parts.length > n * 1.25 && words.size <= Math.max(8, parts.length * 0.5) && Math.max(...parts.map((p) => p.length)) <= 14)) return hint ? { type: 'tags' } : { type: 'multi' };
  if (Math.max(...vs.map((v) => v.length)) <= 14 && (uniq.size <= Math.min(12, n * 0.6) || (uniq.size <= 6 && n >= 3 && /(狀態|類別|分類|種類|類型|階段|優先|等級|status|type|category|stage)/i.test(name)))) return { type: /(狀態|階段|進度|status|stage)/i.test(name) ? 'status' : 'select' };
  if (/(姓名|負責人|作者|導演|assignee|owner)/i.test(name) && /(負責人|assignee|owner)/i.test(name)) return { type: 'person' };
  return { type: 'text' };
}
const NAMES = [[/(是否|已|有沒有|完成了|打勾)/, 'check'], [/(狀態|階段|status)/i, 'status'], [/(進度|progress|%)/i, 'progress'], [/(評分|評價|星等|喜歡程度|rating)/i, 'rating'], [/(金額|價格|單價|費用|預算|花費|售價|票價|月費|年費|薪水|price|cost)/i, 'currency'], [/(百分比|折扣|比例)/, 'percent'], [/(期間|起訖|檔期)/, 'daterange'], [/(時長|長度（分）|片長|花多久)/, 'duration'], [/(日期|生日|時間|期限|截止|到期|日$|date|birthday|deadline)/i, 'date'], [/(數量|庫存|頁數|集數|人數|年份|年齡|身高|體重|次數|count|qty)/i, 'number'], [/(關係|所屬|世界觀|系列|relation)/i, 'relation'], [/(負責人|參與者|assignee)/i, 'person'], [/(圖片|照片|封面|立繪|頭像|海報|插圖|截圖|差分|image|photo|avatar|cover)/i, 'image'], [/(附件|檔案|語音|音檔|模型|文件|file|voice)/i, 'file'], [/(標籤|關鍵字|tags?)/i, 'tags'], [/(分類|類別|類型|種類|平台|等級|優先|季節|陣營|職業|type|category)/i, 'select'], [/(網址|連結|官網|url|link)/i, 'url'], [/(信箱|email|mail)/i, 'email'], [/(電話|手機|phone)/i, 'phone'], [/(地點|地址|位置|店家|address|location)/i, 'location'], [/(顏色|色號|color)/i, 'color'], [/(編號|序號)/, 'autonumber'], [/(備註|說明|描述|簡介|內容|心得|筆記|性格|個性|設定|步驟|作法|背景|故事|note|desc)/i, 'longtext']];
/** 只有名稱時猜型別（「一句話建立」的離線規則、匯入時整欄空白）。 */
export const guessType = (name) => { const t = NAMES.find(([re]) => re.test(name))?.[1]; return { type: t || 'text' }; };

// ---------- 排序 ----------
export const collator = typeof Intl === 'undefined' ? null : new Intl.Collator('zh-Hant-TW', { numeric: true, sensitivity: 'base' });
export const compareText = (a, b) => (collator ? collator.compare(a, b) : a < b ? -1 : a > b ? 1 : 0);
/** 排序用的鍵：數字、文字，或 null（空白一律排最後）。選項照選項的順序，不照筆畫。 */
export function sortKey(field, v, ctx) {
  if (field.type === 'check') return v ? 1 : 0; if (isEmpty(v)) return null;
  switch (field.type) {
    case 'select': case 'status': { const i = (field.options || []).findIndex((o) => o.id === v); return i < 0 ? 1e6 : i; }
    case 'multi': { const i = (field.options || []).findIndex((o) => o.id === v[0]); return i < 0 ? 1e6 : i; }
    case 'date': case 'created': case 'updated': return +toDate(v); case 'daterange': return +toDate(v.start || v.end);
    case 'file': case 'image': return v.length;
    case 'formula': case 'rollup': return typeof v === 'number' ? v : typeof v === 'boolean' ? +v : typeof v === 'string' && RE_DAY.test(v) ? +toDate(v) : computedText(field, v).toLowerCase();
    default: return typeof v === 'number' ? v : toText(field, v, ctx).toLowerCase();
  }
}
export const compareKeys = (a, b) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : typeof a === 'number' && typeof b === 'number' ? a - b : compareText(String(a), String(b)));

// ---------- 統計 ----------
export const STATS = { none: '不計算', count: '全部幾筆', filled: '有填的', empty: '沒填的', filledPct: '填寫比例', unique: '不重複的', sum: '加總', avg: '平均', median: '中位數', min: '最小', max: '最大', range: '相差', checked: '已勾選', unchecked: '沒勾選', checkedPct: '勾選比例', done: '完成比例', first: '最早', last: '最晚' };
export function statsFor(field, family = typeInfo(field.type).family) {
  const base = ['none', 'count', 'filled', 'empty', 'filledPct', 'unique'];
  if (family === 'number') return [...base, 'sum', 'avg', 'median', 'min', 'max', 'range']; if (family === 'check') return ['none', 'count', 'checked', 'unchecked', 'checkedPct'];
  if (family === 'date' || family === 'range') return [...base, 'first', 'last']; if (field.options?.some((o) => o.done)) return [...base, 'done']; return base;
}
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
/** 一欄的統計 → { value, text }。values 是整理過的值。 */
export function statOf(field, fn, values, ctx) {
  const some = values.filter((v) => !isEmpty(v)), nums = some.map((v) => (typeof v === 'number' ? v : NaN)).filter(Number.isFinite), n = values.length, num = (value) => ({ value, text: value === null ? '—' : field.type === 'formula' || field.type === 'rollup' ? computedText(field, value) : toText(field, field.type === 'rating' || field.type === 'number' || field.type === 'currency' ? +value.toFixed(2) : +value.toFixed(1), ctx) });
  switch (fn) {
    case 'count': return { value: n, text: String(n) }; case 'filled': return { value: some.length, text: String(some.length) }; case 'empty': return { value: n - some.length, text: String(n - some.length) }; case 'filledPct': return { value: pct(some.length, n), text: pct(some.length, n) + '%' };
    case 'unique': { const u = new Set(some.flatMap((v) => (Array.isArray(v) ? v : [v])).map((v) => (typeof v === 'object' ? JSON.stringify(v) : v))).size; return { value: u, text: String(u) }; }
    case 'checked': { const c = values.filter(Boolean).length; return { value: c, text: String(c) }; } case 'unchecked': { const c = values.filter((v) => !v).length; return { value: c, text: String(c) }; } case 'checkedPct': { const p = pct(values.filter(Boolean).length, n); return { value: p, text: p + '%' }; }
    case 'done': { const p = pct(values.filter((v) => isDone(field, v)).length, n); return { value: p, text: p + '%' }; }
    case 'sum': return num(nums.reduce((a, b) => a + b, 0)); case 'avg': return num(nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null);
    case 'median': { const s = nums.slice().sort((a, b) => a - b), k = s.length >> 1; return num(s.length ? (s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2) : null); }
    case 'min': return num(nums.length ? nums.reduce((a, b) => Math.min(a, b)) : null); case 'max': return num(nums.length ? nums.reduce((a, b) => Math.max(a, b)) : null); case 'range': return num(nums.length ? nums.reduce((a, b) => Math.max(a, b)) - nums.reduce((a, b) => Math.min(a, b)) : null);
    case 'first': case 'last': { const ds = some.map((v) => (typeof v === 'object' ? (fn === 'first' ? v.start : v.end) || v.start : v)).filter(Boolean).sort((a, b) => toDate(a) - toDate(b)), d = fn === 'first' ? ds[0] : ds.at(-1); return { value: d || null, text: d ? dateText(d, field) : '—' }; }
    default: return { value: null, text: '' };
  }
}
