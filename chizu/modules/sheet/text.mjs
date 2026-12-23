// 量字寬、斷行。畫布、自動欄寬、自動列高用同一套，看到的和算出來的才會一致。
import { DEFAULTS } from '../../calc/book.mjs';
let ctx = null, now = '';
const canvas = () => { if (ctx || typeof document === 'undefined') return ctx; ctx = document.createElement('canvas').getContext('2d'); return ctx; };
const widths = new Map();
export const clearWidths = () => widths.clear();                                       // 字型載入後要重量
export function widthOf(text, font) {
  const key = font + '\n' + text, hit = widths.get(key); if (hit !== undefined) return hit;
  const c = canvas(); let w;
  if (c) { if (now !== font) { c.font = font; now = font; } w = c.measureText(text).width; } else { const px = +/(\d+(?:\.\d+)?)px/.exec(font)?.[1] || 13; w = 0; for (const ch of text) w += ch.codePointAt(0) > 0x2e80 ? px : px * 0.56; }
  if (widths.size > 20000) widths.clear(); widths.set(key, w); return w;
}
export const PT = 4 / 3, BASE = 13;
export const pxOf = (style) => (style.size ? style.size * PT : BASE);
export function fontOf(style, family, zoom = 1) { const px = Math.round(pxOf(style) * zoom * 100) / 100; return `${style.i ? 'italic ' : ''}${style.b ? 650 : 400} ${px}px ${style.font ? `"${String(style.font).replace(/["\\]/g, '')}", ` : ''}${family}`; }
export const lineHeight = (style) => Math.round(pxOf(style) * 1.42);
// 中文每個字都能斷，英文數字以整個字為單位；一個字就超過整格時硬切
export function wrapLines(text, width, font) {
  const out = [];
  for (const para of String(text).split(/\r?\n/)) {
    let line = ''; const units = para.match(/[A-Za-z0-9_.,'’\-/%$]+\s*|\s+|[^\s]/gu) || [];
    for (let u of units) {
      if (widthOf(line + u.trimEnd(), font) <= width || !line) { while (widthOf((line + u).trimEnd(), font) > width && (line + u).length > 1) { const all = line + u; let n = all.length - 1; while (n > 1 && widthOf(all.slice(0, n), font) > width) n--; out.push(all.slice(0, n)); line = ''; u = all.slice(n); } line += u; } else { out.push(line.trimEnd()); line = u.trimStart(); while (widthOf(line.trimEnd(), font) > width && line.length > 1) { let n = line.length - 1; while (n > 1 && widthOf(line.slice(0, n), font) > width) n--; out.push(line.slice(0, n)); line = line.slice(n); } }
    }
    out.push(line.trimEnd());
  }
  return out;
}
export const colW = (sheet, c) => sheet.widths.get(c) ?? DEFAULTS.width, rowH = (sheet, r) => sheet.heights.get(r) ?? DEFAULTS.height;   // 從 0 開始算的；引擎的 width()、height() 從 1 開始
export const isBlank = (v) => v === null || v === undefined || v === '';
let family = null;
export const uiFont = () => { if (family) return family; if (typeof document === 'undefined') return 'sans-serif'; family = getComputedStyle(document.documentElement).getPropertyValue('--f-ui').trim() || 'sans-serif'; return family; };
export const forgetFont = () => { family = null; clearWidths(); };
/** 這一列放得下全部內容要多高；沒有要換行的就回 null（用預設高度）。 */
export function rowNeeds(sheet, r) {
  const line = sheet.lines[r]; let need = 0; if (!line) return null;
  for (let c = 0; c < line.length; c++) {
    const cell = line[c]; if (!cell || cell.value === null || sheet.hiddenCols.has(c) || sheet.merges.some((m) => r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2)) continue;
    const st = sheet.styleAt(r, c), big = st.size > 13, wrap = st.wrap; if (!wrap && !big && !(typeof cell.value === 'string' && cell.value.includes('\n'))) continue;
    const text = sheet.textAt(r, c), lines = wrap ? wrapLines(text, colW(sheet, c) - 12, fontOf(st, uiFont())).length : text.split('\n').length; need = Math.max(need, lines * lineHeight(st) + 9);
  }
  return need > 28 ? Math.min(600, need) : null;
}
/** 自動算的高度尾數是 .5，和使用者拉的整數高度分得開；插入、排序、存檔都會跟著走，不用另外記一份。 */
export function fitRow(sheet, r) { const had = sheet.heights.get(r); if (had !== undefined && had % 1 !== 0.5) return; const h = rowNeeds(sheet, r); if (h === null) sheet.heights.delete(r); else sheet.heights.set(r, Math.floor(h) + 0.5); }
/** 剛好放得下這一欄的寬度。 */
export function colNeeds(sheet, c, { from = 0, to = Math.min(sheet.lines.length, from + 5000) } = {}) {
  let w = 0; sheet.book.recalc();
  for (let r = from; r < to; r++) { const cell = sheet.peek(r, c); if (!cell || cell.value === null || sheet.merges.some((m) => r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2 && m.c1 !== m.c2)) continue; const st = sheet.styleAt(r, c); if (st.wrap) continue; const t = sheet.textAt(r, c); w = Math.max(w, Math.max(...t.slice(0, 400).split('\n').map((x) => widthOf(x, fontOf(st, uiFont())))) + (sheet.filtering && sheet.filtering.box.r1 === r ? 20 : 0)); }
  return w ? Math.min(480, Math.max(40, Math.ceil(w) + 16)) : null;
}
