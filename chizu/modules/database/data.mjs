// 資料庫：collection（欄位、視圖）＋ record（一筆一筆）。讀寫都走共用的視圖引擎（views/source.mjs），這裡只多了清單、匯入、從文字填值。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { collectionSource, newRecord, writeRecord } from '../../views/source.mjs';
import { parseValue, newOption, optionOf, textOf, editable } from '../../views/fields.mjs';
import { shape, createDB, guessViews } from './design.mjs';

/** 自己開的資料庫；給應用（Genesis、收藏館）用的另外列 */
export const all = () => store.all('collection').filter((c) => !c.system).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || seenAt(b).localeCompare(seenAt(a)));
const seenAt = (c) => settings.get('db.seen', {})[c.id] || c.updatedAt;
export const see = (id) => settings.set('db.seen', (o = {}) => Object.fromEntries([...Object.entries(o).filter(([k]) => k !== id), [id, new Date().toISOString()]].slice(-60)));
export const rows = (cid) => store.all('record').filter((r) => r.collectionId === cid);
export const viewOf = (id) => settings.get('db.view', {})[id], setView = (id, v) => settings.set('db.view', (o = {}) => Object.fromEntries([...Object.entries(o).filter(([k]) => k !== id), [id, v]].slice(-80)));
/** 一筆 → { 欄位名稱: 看得懂的字 } */
export function plain(cid,r,permitted){
  const s=collectionSource(cid),out=Object.create(null);
  // 彙總或其下游公式可能讀取另一份表格的資料。工具只顯示能逐筆核對權限的直接關聯。
  const linked=permitted&&s.fields.some(f=>['relation','person','rollup'].includes(f.type));
  for(const f of s.fields){
    if(linked&&['formula','rollup'].includes(f.type))continue;
    const text=textOf(f,s.get(r,f.id),id=>{
      const o=store.peek(id);
      return !o||permitted&&!permitted(o)?'':titleOf(o);
    });
    if(text!==''&&text!=null)out[f.name]=String(text).slice(0,400);
  }
  return out;
}

/** { 欄位名稱: 文字 } → 填進去。沒有的選項自己加，看不懂的收在 bad 裡，不硬塞 */
export function fill(cid, id, values,permitted) {
  const bad = []; for (const [name, v] of Object.entries(values || {})) { const s = collectionSource(cid), f = s.fields.find((x) => x.name === name || x.id === name) || s.fields.find((x) => x.name.toLowerCase() === String(name).toLowerCase()); if (!f || !editable(f)) { bad.push(name); continue; } // 雙向關聯也會回寫對方，交由使用者在資料頁直接操作。
    if(permitted&&(f.relation?.back||(['relation','person'].includes(f.type)&&[].concat(store.peek(id)?.props?.[f.id]||[]).some(key=>!permitted(store.peek(key)))))){
      bad.push(name);continue;
    }
    const val = read(cid, f, v,permitted); if (val === undefined) bad.push(name); else writeRecord(id, f, val); } return bad;
}
export function read(cid, f, v,permitted) {
  if (v == null || v === '') return null; if (typeof v === 'boolean' && f.type === 'check') return v;
  if (f.type === 'relation' || f.type === 'person') { const names = [].concat(v).flatMap((x) => String(x).split(/[,，、]/)).map((x) => x.trim()).filter(Boolean), pool = f.relation?.collectionId ? rows(f.relation.collectionId) : store.all(f.type === 'person' ? 'person' : f.relation?.kind && f.relation.kind !== 'any' ? f.relation.kind : 'record'), allowed=permitted?pool.filter(permitted):pool,
    ids=names.map(n=>!permitted&&store.has(n)?n:allowed.find(o=>o.id===n||o.title===n)?.id).filter(Boolean);
    if(permitted&&ids.length!==names.length)return undefined; return !ids.length ? undefined : f.type === 'person' && !f.many ? ids[0] : f.relation?.many === false ? ids[0] : ids; }
  return parseValue(f, Array.isArray(v) ? v.join('、') : String(v), { create: (name) => { const c = store.peek(cid), now = c.fields.find((x) => x.id === f.id), old = optionOf(now, name); if (old) return old; const o = newOption(name, now.options); store.update(cid, { fields: c.fields.map((x) => (x.id === f.id ? { ...x, options: [...(x.options || []), o] } : x)) }); return o; } });
}
/** 加好幾筆；records 的欄位用名稱 */
export function addMany(cid, records,permitted) {
  const bad = new Set(), main = (store.peek(cid).fields.find((f) => f.id === 'title') || { name: '名稱' }).name;
  const ids = store.tx(records.length > 1 ? `新增 ${records.length} 筆` : '新增一筆', () => records.map((r) => { const { [main]: t, 名稱: t2, title: t3, ...rest } = r, o = newRecord(store.peek(cid), {}, { title: String(t ?? t2 ?? t3 ?? '').trim() }); for (const b of fill(cid, o.id, rest,permitted)) bad.add(b); return o.id; })); return { ids, bad: [...bad] };
}

// ── 匯入表格 ──
const SAY = { date: /日期?|時間|day|date|到期|生日/i, currency: /價|金額|費|元|cost|price/i };
/** 看內容猜這一欄是什麼；超過八成對得上才算 */
export function guessType(name, cells) {
  const l = cells.map((c) => String(c ?? '').trim()).filter(Boolean); if (!l.length) return ['text'];
  const most = (fn) => l.filter(fn).length >= l.length * 0.8, uniq = [...new Set(l)];
  if (l.every((c) => /^(true|false|是|否|yes|no|v|x|✓|✔|☑|☐)$/i.test(c))) return ['check'];
  if (most((c) => /^\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}/.test(c)) || (SAY.date.test(name) && most((c) => parseValue({ type: 'date' }, c)))) return ['date'];
  if (most((c) => /^https?:\/\/\S+$/.test(c))) return ['url']; if (most((c) => /^\S+@\S+\.\S+$/.test(c))) return ['email']; if (most((c) => /^(\+?886|0)[\d\s-]{7,13}$/.test(c))) return ['phone'];
  if (most((c) => /^(NT|US)?[$＄]\s*-?[\d,.]+$/.test(c))) return ['currency']; if (most((c) => /^-?[\d,]+(\.\d+)?%$/.test(c))) return ['percent'];
  if (most((c) => /^-?[\d,]+(\.\d+)?$/.test(c)) && !l.some((c) => /^0\d/.test(c))) return [SAY.currency.test(name) ? 'currency' : 'number'];
  if (l.some((c) => c.length > 60 || c.includes('\n'))) return ['longtext'];
  if (l.length > 3 && uniq.length <= Math.min(12, l.length * 0.6) && uniq.every((c) => c.length <= 16)) { const st = /狀態|進度|status/i.test(name); return [st ? 'status' : 'select', uniq.map((c) => c.replace(/!$/, '') + (st && /^(已?完成|做完|結束|結案|取消|done|closed)/i.test(c) ? '!' : ''))]; } return ['text'];
}
/** 檔案或貼上的文字 → 一列一列 */
export async function readRows(src) {
  const { parseDelimited, decodeText } = await import('../../calc/csv.mjs'); if (typeof src === 'string') return parseDelimited(src).rows;
  if (/\.xlsx$/i.test(src.name)) { const { fromXLSX, Book, toCSV } = await import('../../calc/sheet.mjs'), book = new Book(fromXLSX(new Uint8Array(await src.arrayBuffer()))); return parseDelimited(toCSV(book.sheets[0], { bom: false })).rows; }
  const t = decodeText(new Uint8Array(await src.arrayBuffer())), text = typeof t === 'string' ? t : t.text; if (/\.json$/i.test(src.name)) { const { jsonToRows } = await import('../../calc/records.mjs'), r = jsonToRows(JSON.parse(text)); return r.columns ? [r.columns, ...r.rows] : r.rows; } return parseDelimited(text).rows;
}
/** 一列一列 → 怎麼建：{ cols:[{ name, type, options, use }], body } */
export function planRows(rows) {
  const l = rows.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some(Boolean)); if (!l.length) throw new Error('裡面沒有資料'); const w = Math.max(...l.map((r) => r.length)), head = l[0], isHead = l.length > 1 && head.filter(Boolean).length >= Math.ceil(w / 2) && new Set(head.filter(Boolean)).size === head.filter(Boolean).length && !head.some((c) => /^-?[\d,.]+%?$|^\d{4}[-/]/.test(c)), body = isHead ? l.slice(1) : l;
  const cols = Array.from({ length: w }, (_, i) => { const name = (isHead && head[i]) || `欄位 ${i + 1}`, [type, options] = guessType(name, body.map((r) => r[i])); return { i, name: name.slice(0, 24), type, options, use: true }; });
  // 第一個文字欄位當標題
  const main = cols.find((c) => c.type === 'text') || cols[0]; main.main = true; return { cols, body, isHead };
}
export function importRows(title, { cols, body }) {
  const main = cols.find((c) => c.main), use = cols.filter((c) => c.use && !c.main); return store.tx('匯入表格', () => {
    const d = { title, main: main.name, fields: use.map((c) => [c.name, c.type, c.options]) }, c = createDB(d), ids = c.fields.slice(1);
    body.slice(0, 20000).forEach((r, n) => { const props = {}; let tags = []; use.forEach((x, k) => { const f = ids[k], v = read(c.id, f, r[x.i]); if (v == null) return; if (f.type === 'tags') tags = v; else props[f.id] = v; }); store.create('record', { collectionId: c.id, title: r[main.i] || '', props, tags, order: n + 1 }); });
    return c.id;
  });
}
export { shape, createDB, guessViews };
