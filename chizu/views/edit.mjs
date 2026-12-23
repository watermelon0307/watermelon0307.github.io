// 用文字改資料：打字、貼上、往下填滿、清除都走這裡。讀不懂的格子保留原本的值，並回報有幾格。
import { store } from '../core/store.mjs';
import { parseDelimited } from '../calc/csv.mjs';
import { detectSeries } from '../calc/series.mjs';
import { parseDate } from '../calc/dates.mjs';
import { fromText, toExport, newOption, isReadonly, isEmpty, normalize, typeInfo } from './fields.mjs';
import { dateOf, hasTime } from '../core/time.mjs';

const OPTIONY = ['select', 'status', 'multi'];
export const canEdit = (source, field) => !source.readonly && !isReadonly(field);
/** 選項裡沒有的就加進去；內建欄位（例如待辦的狀態）不能加，回 null。 */
/** 選項能不能加、改名、換色。專案的欄位自己管選項，但不開放改型別和刪除 */
export const canOptions = (source, f) => !!f?.options && !!(source.editable?.(f) || source.optionable?.(f));
export function addOption(source, field, name) {
  const cur = source.field(field.id) || field, hit = cur.options?.find((o) => o.name.toLowerCase() === String(name).trim().toLowerCase()); if (hit) return hit; if (!canOptions(source, cur)) return null;
  const now = (store.peek(source.id)?.fields || source.fields).find((f) => f.id === field.id) || cur, o = newOption(name, now.options || []); source.updateField(field.id, { options: [...(now.options || []), o] }, { label: '新增選項' }); return o;
}
const WHY = { number: '這一格要填數字', currency: '這一格要填金額，例如 1,200', percent: '這一格要填百分比，例如 25', progress: '進度是 0 到 100', rating: '評分要填數字', vote: '這一格要填數字', duration: '看不懂這個時長，例如 90 或 1 小時 30 分', date: '看不懂這個日期，例如 3/15 或 2027-03-15', daterange: '看不懂這段日期，例如 3/1 ~ 3/5', time: '看不懂這個時刻，例如 14:30', check: '填「是」或「否」', color: '顏色要像 #FFD66B', json: '這不是正確的 JSON，看看有沒有少引號或括號', relation: '找不到同名的那一筆', select: '沒有這個選項', status: '沒有這個選項', multi: '沒有這個選項', image: '圖片要放檔案或 https 開頭的網址', file: '要放檔案或 https 開頭的網址' };
export const whyBad = (field) => (WHY[field.type] || '這一格填不進去') + '。';
/** 一格文字 → { value } 或 { bad }；需要時順便長出新選項。要在 store.tx 裡呼叫。 */
export function resolveText(source, field, text) {
  const cur = source.field(field.id) || field, r = fromText(cur, text, source); if (r.bad) return { bad: true };
  if (r.add?.length) { const ids = new Map(); for (const name of r.add) { const o = addOption(source, cur, name); if (!o) return { bad: true }; ids.set(name, o.id); } return { value: Array.isArray(r.value) ? r.value.map((x) => ids.get(x) ?? x) : ids.get(r.value) ?? r.value }; }
  return { value: r.value };
}
/** 就地編輯存檔：成功回 null，不行回白話原因。 */
export function saveText(source, ids, field, text) {
  let why = null;
  try { store.tx(`修改「${field.name}」`, () => { const r = resolveText(source, field, text); if (r.bad) why = whyBad(field); else source.set(ids, field.id, r.value); }); } catch (e) { why = e.message; }
  return why;
}
export const clearCells = (source, items, fields) => { const list = items.flatMap((it) => fields.filter((f) => canEdit(source, f) && !isEmpty(source.get(it, f.id))).map((f) => ({ id: it.id, field: f.id, value: f.main ? '' : normalize(f, null) }))); if (list.length) source.setMany(list, { label: list.length > 1 ? `清除 ${list.length} 格` : '清除一格' }); return list.length; };

// ---------- 複製與貼上 ----------
let last = null;                                                                   // 剛剛在這裡複製的：貼回來時關聯、附件、選項都照原樣
const cellTsv = (s) => (/[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(/\n/g, '<br>');
export function copyCells(source, items, fields, { head = false } = {}) {
  const rows = items.map((it) => fields.map((f) => toExport(f, source.get(it, f.id), source))), all = head ? [fields.map((f) => f.name), ...rows] : rows, text = all.map((r) => r.map(cellTsv).join('\t')).join('\n');
  if (!head) last = { text, fields, values: items.map((it) => fields.map((f) => source.get(it, f.id))) };
  return { text, html: `<table>${all.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>` };
}
const sameKind = (a, b) => a.type === b.type && (!OPTIONY.includes(a.type) || a.id === b.id || JSON.stringify(a.options) === JSON.stringify(b.options)) && (a.type !== 'relation' || (a.relation?.collectionId || a.relation?.kind) === (b.relation?.collectionId || b.relation?.kind));
/**
 * 從某一格開始貼上。貼的比較多會往下新增；只複製一格、選了一大塊時整塊填滿。
 * 回傳 { cells, added, bad, rows, cols }，整件事一步可復原。
 */
export function pasteCells(source, { items, fields, row, col, height = 1, width = 1, text, values: extra }) {
  const clean = text.replace(/\r\n?/g, '\n').replace(/\n$/, ''), own = last && last.text === clean ? last : null, grid = own ? own.values : parseDelimited(clean, { delimiter: '\t' }).rows; if (!grid.length || !grid[0].length) return null;
  const gh = grid.length, gw = Math.max(...grid.map((r) => r.length)), h = height % gh === 0 ? Math.max(height, gh) : gh, w = width % gw === 0 ? Math.max(width, gw) : gw, out = { cells: 0, added: 0, bad: 0, rows: h, cols: Math.min(w, fields.length - col) };
  store.tx('貼上', () => {
    const more = row + h - items.length, made = more > 0 && !source.readonly ? source.createMany(Array.from({ length: more }, () => ({ ...extra })), { after: items.at(-1)?.id }) : []; out.added = made.length; const list = [...items, ...made], changes = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < out.cols; c++) {
      const it = list[row + r], f = fields[col + c], from = grid[r % gh]; if (!it || !f || !canEdit(source, f) || c % gw >= from.length) continue; const raw = from[c % gw];
      if (own && sameKind(own.fields[c % gw], f)) { changes.push({ id: it.id, field: f.id, value: raw }); continue; }
      const s = own ? toExport(own.fields[c % gw], raw, source) : raw, x = resolveText(source, f, s); if (x.bad) out.bad++; else changes.push({ id: it.id, field: f.id, value: x.value });
    }
    out.cells = changes.length; if (changes.length) source.setMany(changes, { label: '貼上' });
  });
  return out;
}

// ---------- 往下拖曳填滿 ----------
const NUMERIC = ['number', 'currency', 'percent', 'progress', 'duration', 'vote', 'rating'];
/** 照前面幾格的規律往下（或往上）接：1、2、3；3/1、3/8…；第 1 集、第 2 集。看不出規律就重複。 */
export function fillCells(source, { from, to, fields, up = false }) {
  const changes = []; for (const f of fields) {
    if (!canEdit(source, f)) continue; const seed = (up ? [...from].reverse() : from).map((it) => source.get(it, f.id)), next = seriesOf(f, seed); (up ? [...to].reverse() : to).forEach((it, i) => changes.push({ id: it.id, field: f.id, value: next(i) }));
  }
  if (changes.length) source.setMany(changes, { label: `填滿 ${changes.length} 格` }); return changes.length;
}
function seriesOf(f, seed) {
  const repeat = (i) => { const v = seed[i % seed.length]; return f.main ? v ?? '' : v; }, some = seed.every((v) => !isEmpty(v)); if (!some) return repeat;
  try {
    if (NUMERIC.includes(f.type) && seed.length > 1) { const s = detectSeries(seed), round = f.type === 'number' || f.type === 'currency' || f.type === 'percent' ? (x) => +x.toPrecision(12) : Math.round; return (i) => { const v = s(seed.length + i); return typeof v === 'number' ? round(v) : repeat(i); }; }
    if (f.type === 'date' && seed.every((v) => !hasTime(v))) { const s = detectSeries(seed.map((v) => parseDate(dateOf(v)))); return (i) => s(seed.length + i)?.toISO?.().slice(0, 10) ?? repeat(i); }
    if (typeInfo(f.type).family === 'text' && f.type !== 'longtext' && seed.every((v) => typeof v === 'string' && /\d/.test(v))) { const s = detectSeries(seed); return (i) => { const v = s(seed.length + i); return typeof v === 'string' || typeof v === 'number' ? String(v) : repeat(i); }; }
  } catch { /* 看不出規律 */ }
  return repeat;
}
