// 試算表物件裡存什麼：整本的內容、清單上的縮圖、給搜尋用的字。純函式，不碰畫面。
import { Book, Sheet, cellName, rangeName } from '../../calc/sheet.mjs';
import { nowISO } from '../../core/time.mjs';
import { isBlank, colW } from './text.mjs';

export const BIG = 40000, CHUNK = 1000;                                              // 超過 BIG 格就改存成一段文字：存檔時要複製整個物件，複製一長串字幾乎不花時間
export const blankBook = (name = '工作表 1') => ({ v: 1, sheets: [{ name }] });
export const bookData = (o) => { if (o?.bookText) { try { return JSON.parse(o.bookText); } catch { return blankBook(); } } return o?.book?.sheets?.length ? o.book : blankBook(); };
/** 引擎自己不看時鐘，現在幾點要由打開的人給；少了它，TODAY() 和 NOW() 會變成錯誤。 */
export const newBook = (json) => new Book(json, { now: nowISO() });
export const openBook = (o) => newBook(bookData(o));
export const cellCount = (book) => book.sheets.reduce((n, s) => { let k = 0; s.eachCell((c) => { if (c.raw !== null) k++; }); return n + k; }, 0);

/** 清單上的小縮圖：左上角幾格的字和底色。 */
export function thumbOf(book, rows = 7, cols = 5) {
  const s = book.sheets.find((x) => !x.hidden && x.bounds()) || book.sheets.find((x) => !x.hidden) || book.sheets[0], b = s.bounds(); if (!b) return null;
  const pick = (from, to, hidden, max) => { const out = []; for (let i = from; i <= to && out.length < max; i++) if (!hidden(i)) out.push(i); return out; };
  const cs = pick(b.c1, b.c2, (c) => s.hiddenCols.has(c), cols), rs = pick(b.r1, b.r2, (r) => s.isHidden(r), rows);
  return { w: cs.map((c) => Math.min(220, Math.max(44, colW(s, c)))), rows: rs.map((r) => cs.map((c) => { const l = s.lookAt(r, c), t = String(l.checked === undefined ? l.text : l.checked ? '✓' : '').slice(0, 24); return { t, ...(l.b && { b: 1 }), ...(l.bg && { bg: l.bg }), ...(l.color && { c: l.color }), ...(l.align !== 'left' && t && { a: l.align }) }; })) };
}
/** 搜尋看得到的字：文字內容、工作表名稱、註解，不含算式和數字。 */
export function excerptOf(book, max = 4000) {
  const seen = new Set(), out = book.sheets.map((s) => s.name); let n = 0;
  for (const s of book.sheets) for (let r = 0; r < Math.min(s.lines.length, 3000) && n < max; r++) for (const c of s.lines[r] || []) { if (!c) continue; for (const t of [typeof c.raw === 'string' && c.raw[0] !== '=' ? c.raw.replace(/^'/, '') : '', c.note]) if (t && !/^[\d\s:/.-]+$/.test(t) && !seen.has(t)) { seen.add(t); out.push(t); n += t.length; } }
  return out.join(' ').slice(0, max);
}
const sizeOf = (book, cells) => { const s = book.sheets[0], b = s.bounds(); return { sheets: book.sheets.filter((x) => !x.hidden).length, rows: b ? b.r2 - b.r1 + 1 : 0, cells }; };
/** Book → 要存進物件的欄位 */
export function pack(book) {
  const cells = cellCount(book), json = book.toJSON(), big = cells > BIG;
  return { book: big ? null : json, bookText: big ? JSON.stringify(json) : null, look: thumbOf(book), excerpt: excerptOf(book), size: sizeOf(book, cells) };
}

/** 很大的表分段寫：每一千列一段，只重寫動過的那幾段；兩段之間可以先讓畫面動。 */
export class Packer {
  constructor(book) { this.book = book; this.parts = new Map(); }
  touch(sheet, row) { if (!sheet) { this.parts.clear(); return; } const p = this.parts.get(sheet); if (p) { p.cells[Math.floor(row / CHUNK)] = null; p.look = null; } }
  *steps() {
    for (const s of this.book.sheets) {
      let p = this.parts.get(s); if (!p) this.parts.set(s, (p = { cells: [], look: null }));
      const n = Math.ceil(s.lines.length / CHUNK); p.cells.length = n;
      for (let i = 0; i < n; i++) if (p.cells[i] === null || p.cells[i] === undefined) { p.cells[i] = cellsText(s, i * CHUNK, (i + 1) * CHUNK); yield; }
      if (p.look === null) { p.look = lookText(s); yield; }
    }
  }
  /** 給 null 表示又有新的修改，等下一輪。 */
  text() {
    const out = []; for (const s of this.book.sheets) { const p = this.parts.get(s); if (!p || p.look === null || p.cells.some((x) => x === null)) return null; out.push(`${p.look.slice(0, -1)},"cells":{${p.cells.filter(Boolean).join(',')}}}`); }
    const { sheets, ...rest } = { v: 1, sheets: 0, ...(this.book.names.size ? { names: Object.fromEntries([...this.book.names.values()].map((n) => [n.name, n.raw])) } : {}), ...this.book.extra };
    return `${JSON.stringify(rest).slice(0, -1)},"sheets":[${out.join(',')}]}`;
  }
  patch(cells) { const t = this.text(); return t && { book: null, bookText: t, look: thumbOf(this.book), excerpt: excerptOf(this.book), size: sizeOf(this.book, cells) }; }
}
function cellsText(s, from, to) { const out = []; for (let r = from; r < Math.min(to, s.lines.length); r++) { const line = s.lines[r]; if (line) for (let c = 0; c < line.length; c++) { const x = line[c]; if (x && x.raw !== null) out.push(`"${cellName(r, c)}":${JSON.stringify(x.raw)}`); } } return out.join(','); }
// 除了內容以外的部分交給引擎自己寫，格子換成只剩樣式、連結、註解的替身
function lookText(s) {
  const bare = Object.create(s, { lines: { value: s.lines.map((line) => line && line.map((x) => (x && (x.style !== null || x.link || x.note) ? { raw: null, style: x.style, link: x.link, note: x.note } : undefined))) } });
  const { cells, ...rest } = Sheet.prototype.toJSON.call(bare); return JSON.stringify(rest);
}

/** 同一張表在兩個地方改了：以上次存的為準，我改過的格子留我的，其他用對方的。 */
export function mergeBooks(base, mine, theirs) {
  const by = (b) => new Map(b.sheets.map((s) => [s.name, s])), B = by(base), M = by(mine), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), out = { ...theirs, sheets: [] };
  for (const t of theirs.sheets) {
    const m = M.get(t.name), b = B.get(t.name); if (!m) { if (!b || !same(b, t)) out.sheets.push(t); continue; }
    if (!b || same(b, m)) { out.sheets.push(t); continue; } if (same(b, t)) { out.sheets.push(m); continue; }
    const s = { ...t };
    for (const k of ['cells', 'links', 'notes']) { const x = { ...t[k] }; for (const ref of new Set([...Object.keys(b[k] || {}), ...Object.keys(m[k] || {})])) { const v = m[k]?.[ref]; if (!Object.is(v, b[k]?.[ref])) { if (v === undefined) delete x[ref]; else x[ref] = v; } } if (Object.keys(x).length || k === 'cells') s[k] = x; else delete s[k]; }
    if (!same([b.styles, b.fmt], [m.styles, m.fmt])) { s.styles = m.styles; s.fmt = m.fmt; if (!m.styles) { delete s.styles; delete s.fmt; } }
    for (const k of new Set([...Object.keys(b), ...Object.keys(m)])) if (!['name', 'cells', 'links', 'notes', 'styles', 'fmt'].includes(k) && !same(b[k], m[k])) { if (m[k] === undefined) delete s[k]; else s[k] = m[k]; }
    out.sheets.push(s);
  }
  for (const m of mine.sheets) if (!B.has(m.name) && !out.sheets.some((s) => s.name === m.name)) out.sheets.push(m);
  if (!same(base.names, mine.names)) out.names = mine.names; if (!out.sheets.length) out.sheets = mine.sheets; return out;
}

/** 猜一個範圍的第一列是不是標題，並切成 { head:[字], rows:[[值]] }，給圖表和樞紐分析用。 */
export function tableIn(sheet, box, { header } = {}) {
  const b = sheet.clip(rangeName(box)), all = sheet.values(b), head = header ?? sheet.guessHeader(rangeName(b)); const top = head ? all[0] : null;
  const names = [], cols = all[0]?.length || 0; for (let i = 0; i < cols; i++) { const base = (top && !isBlank(top[i]) ? sheet.textAt(b.r1, b.c1 + i).trim() : '') || `欄 ${String.fromCharCode(65 + ((b.c1 + i) % 26))}`; let n = base, k = 2; while (names.includes(n)) n = `${base} ${k++}`; names.push(n); }
  return { head: names, header: !!head, rows: head ? all.slice(1) : all, box: b };
}
