// 選單、按鈕、快捷鍵共用的動作。每個都是 (s, …)，s 是 session；一個動作就是一步復原。
import { toast, dialog, prompt, confirm } from '../../core/ui.mjs';
import { NUMBER_FORMATS, colName } from '../../calc/sheet.mjs';
import { colNeeds, rowNeeds, fitRow, colW } from './text.mjs';
import { nameOf, one, wholeCols, wholeRows } from './session.mjs';

export const numCode = (id) => NUMBER_FORMATS.find((f) => f.id === id)?.code ?? null;
const boxes = (s) => s.sel.peek().boxes;
const each = (s, fn) => { for (const b of boxes(s)) fn(nameOf(b), b); };
const said = (s, text) => toast(text, { action: { label: '復原', run: () => s.undo() } });
const styleNow = (s) => { const { row, col } = s.sel.peek(); return s.sheet.styleAt(row, col); };

// ── 內容與格式 ──
export const clear = (s, what = 'values') => s.do({ values: '清空', formats: '清除格式', all: '全部清除' }[what], (x) => each(s, (r) => x.clear(r, what)));
export const format = (s, patch, label = '改格式') => s.do(label, (x) => x.format(s.ranges, patch), { merge: 'fmt' + Object.keys(patch) });
export const toggle = (s, key) => format(s, { [key]: styleNow(s)[key] ? null : true });
export const setNum = (s, code) => format(s, { num: code || null }, '改數字格式');
export const border = (s, which, line) => s.do('框線', (x) => each(s, (r) => x.border(r, which, line)));
export const decimals = (s, by) => s.do('小數位數', (x) => each(s, (r) => x.decimals(r, by)), { merge: 'dec' });
export function merge(s) {
  const has = boxes(s).some((b) => s.sheet.mergedIn(b.r1, b.c1, b.r2, b.c2)); if (has) return s.do('取消合併', (x) => each(s, (r) => x.unmerge(r)));
  if (s.single || boxes(s).some((b) => wholeCols(b) || wholeRows(b))) return void toast('先選一塊範圍再合併。', { tone: 'warn' }); let lost = 0; const ok = s.do('合併', (x) => each(s, (r) => { lost += x.merge(r) || 0; })); if (ok && lost) said(s, `合併後只留左上角，另外 ${lost} 格的內容拿掉了`); if (ok) s.pick(s.box.r1, s.box.c1); return ok;
}

// ── 列與欄 ──
const span = (b, axis) => (axis === 'row' ? [b.r1, wholeCols(b) ? b.r1 : b.r2] : [b.c1, wholeRows(b) ? b.c1 : b.c2]);
export function insert(s, axis, after = false) {
  const [a, z] = span(s.box, axis), n = z - a + 1, at = after ? z + 1 : a, ok = s.do(axis === 'row' ? '插入列' : '插入欄', (x) => { if (axis === 'row') x.insertRows(at + 1, n, { like: (after ? z : a) + 1 }); else x.insertCols(at + 1, n, { like: (after ? z : a) + 1 }); });
  if (ok) s.pickBox(axis === 'row' ? { r1: at, c1: 0, r2: at + n - 1, c2: 16383 } : { r1: 0, c1: at, r2: 1048575, c2: at + n - 1 }); return ok;
}
export function remove(s, axis) {
  const [a, z] = span(s.box, axis), sheet = s.sheet, all = axis === 'row' ? sheet.rows : sheet.cols; if (z - a + 1 >= all) return void toast(axis === 'row' ? '至少要留一列。' : '至少要留一欄。', { tone: 'warn' });
  // 篩選中只刪看得到的列，藏起來的不要跟著不見
  const ok = s.do(axis === 'row' ? '刪除列' : '刪除欄', (x) => { if (axis === 'col') return void x.deleteCols(a + 1, z - a + 1); let end = null; for (let r = z; r >= a - 1; r--) { const live = r >= a && !x.isHidden(r, 'filter'); if (live) end ??= r; else if (end !== null) { x.deleteRows(r + 2, end - r); end = null; } } }); if (ok) s.pick(axis === 'row' ? Math.min(a, sheet.rows - 1) : s.sel.peek().row, axis === 'row' ? s.sel.peek().col : Math.min(a, sheet.cols - 1)); return ok;
}
const linesName = (axis, a, z) => (axis === 'row' ? `${a + 1}:${z + 1}` : `${colName(a)}:${colName(z)}`);
export const hide = (s, axis) => { const [a, z] = span(s.box, axis); if (s.do('隱藏', (x) => x.hide(linesName(axis, a, z)))) { const n = s.seen(axis, z + 1, 1) ?? s.seen(axis, a - 1, -1) ?? 0; s.pick(axis === 'row' ? n : s.sel.peek().row, axis === 'row' ? s.sel.peek().col : n); } };
export const show = (s, axis) => { const [a, z] = span(s.box, axis); return s.do('顯示', (x) => x.show(linesName(axis, Math.max(0, a - 1), z + 1))); };
export const anyHidden = (s, axis) => { const [a, z] = span(s.box, axis), set = axis === 'row' ? s.sheet.hiddenRows : s.sheet.hiddenCols; if (!set.size) return false; for (let i = Math.max(0, a - 1); i <= z + 1; i++) if (set.has(i)) return true; return false; };
export function freeze(s, rows, cols) { s.do(rows || cols ? '凍結' : '取消凍結', (x) => { x.freeze(rows, cols); }); }
/** 選到的欄（列）調成一樣寬（高）；px 給 null 是剛好放得下。 */
export function resize(s, axis, from, to, px, opts) {
  return s.do(axis === 'row' ? '列高' : '欄寬', (x) => {
    if (axis === 'row') { for (let r = from; r <= to; r++) if (px === null) { const h = rowNeeds(x, r); if (h === null) x.heights.delete(r); else x.heights.set(r, Math.floor(h) + 0.5); } else x.heights.set(r, Math.max(18, Math.round(px))); return; }
    for (let c = from; c <= to; c++) { const w = px === null ? colNeeds(x, c) : Math.max(24, Math.round(px)); if (w === null) x.widths.delete(c); else x.widths.set(c, w); }
    if (!opts?.live) for (let r = 0; r < Math.min(x.lines.length, 4000); r++) { const line = x.lines[r]; if (line && line.some((cell, c) => cell && c >= from && c <= to && x.styleAt(r, c).wrap)) fitRow(x, r); }
  }, { merge: 'size' });
}
export const widthNow = (s, c) => colW(s.sheet, c);

// ── 填滿、搬移 ──
/** 從 from 拉到 to：數列、日期、星期會接下去，算式照相對位置改。 */
export function fillTo(s, from, to, mode = 'auto') { const ok = s.do('填滿', (x) => { x.fit(to.r2 + 1, to.c2 + 1); x.fill(nameOf(from), nameOf(to), { mode }); }); if (ok) s.pickBox(to, { reveal: false, active: { row: from.r1, col: from.c1 } }); return ok; }
export function fillDown(s, axis = 'row') {
  const b = s.box; if (axis === 'row' ? b.r1 === b.r2 : b.c1 === b.c2) { const r = b.r1, c = b.c1; if (axis === 'row' ? !r : !c) return; const src = axis === 'row' ? { ...b, r1: r - 1, r2: r - 1 } : { ...b, c1: c - 1, c2: c - 1 }; return s.do('填滿', (x) => { x.paste(nameOf(one(r, c)), x.copy(nameOf(src)), { only: 'all' }); }); }
  const t = s.sheet.clip(nameOf(b)), box = { r1: t.r1, c1: t.c1, r2: t.r2, c2: t.c2 }; return s.do('填滿', (x) => x.fill(nameOf(axis === 'row' ? { ...box, r2: box.r1 } : { ...box, c2: box.c1 }), nameOf(box), { mode: 'copy' }));
}
/** 點兩下右下角：照旁邊那一欄有多長就填到哪裡。 */
export function fillAuto(s) { const b = s.box, x = s.sheet; if (wholeCols(b) || wholeRows(b)) return; const full = (r, c) => c >= 0 && x.peek(r, c)?.value != null; let c = full(b.r2 + 1, b.c1 - 1) ? b.c1 - 1 : full(b.r2 + 1, b.c2 + 1) ? b.c2 + 1 : null, r = b.r2; if (c === null) return; while (full(r + 1, c)) r++; return fillTo(s, b, { ...b, r2: r }); }
export async function moveTo(s, from, r, c, copy = false) {
  const h = from.r2 - from.r1, w = from.c2 - from.c1, to = { r1: r, c1: c, r2: r + h, c2: c + w }, x = s.sheet; let busy = 0; for (let y = to.r1; y <= Math.min(to.r2, x.lines.length); y++) for (let k = to.c1; k <= to.c2; k++) if (!(y >= from.r1 && y <= from.r2 && k >= from.c1 && k <= from.c2) && x.peek(y, k)?.raw != null) busy++;
  if (busy && !(await confirm({ title: `會蓋掉那裡的 ${busy} 格`, text: '搬過去之後，原本的內容會被換掉。可以復原。', ok: '蓋過去' }))) return; if (s.do(copy ? '複製過去' : '搬移', () => { x.fit(to.r2 + 1, to.c2 + 1); if (copy) x.paste(nameOf(one(r, c)), x.copy(nameOf(from))); else x.move(nameOf(from), nameOf(one(r, c))); })) s.pickBox(to);
}

// ── 整理資料 ──
/** 沒有特別選範圍時，抓目前這塊有資料的地方。 */
export function dataBox(s) { const v = s.sel.peek(), b = v.boxes.at(-1); if (s.sheet.filtering && s.single) return s.sheet.filtering.box; const src = s.single ? s.sheet.region({ row: v.row, col: v.col }) : nameOf(b), t = s.sheet.clip(src), u = s.sheet.bounds(); return u ? { r1: t.r1, c1: t.c1, r2: Math.max(t.r1, Math.min(t.r2, u.r2)), c2: Math.max(t.c1, Math.min(t.c2, u.c2)) } : { r1: t.r1, c1: t.c1, r2: t.r1, c2: t.c1 }; }
export function sortBy(s, desc, col = s.sel.peek().col, box = dataBox(s)) { if (box.r1 === box.r2) return void toast('這裡沒有可以排序的資料。', { tone: 'warn' }); const f = s.sheet.filtering, header = (f && f.box.r1 === box.r1) || s.sheet.guessHeader(nameOf(box)); const ok = s.do('排序', (x) => x.sort(nameOf(box), [{ col: colName(col), desc }], { header })); if (ok) said(s, `已照「${header ? s.sheet.textAt(box.r1, col) || colName(col) : colName(col) + ' 欄'}」${desc ? '由大到小' : '由小到大'}`); return ok; }
export function toggleFilter(s) { if (s.sheet.filtering) return s.do('關掉篩選', (x) => x.clearFilter()); const box = dataBox(s); if (box.r1 === box.r2 && box.c1 === box.c2 && s.sheet.peek(box.r1, box.c1)?.value == null) return void toast('先點在有資料的地方，再打開篩選。', { tone: 'warn' }); return s.do('篩選', (x) => x.setFilter(nameOf(box))); }
export const refilter = (s) => s.do('重新篩選', (x) => x.refilter());
export function dedupe(s, cols, header) { const box = dataBox(s); let n = 0; const ok = s.do('刪除重複的列', (x) => { n = x.removeDuplicates(nameOf(box), { cols, header }); }); if (ok) n ? said(s, `刪掉 ${n} 列重複的`) : toast('沒有重複的列。'); return n; }
/** 自動加總：選一格就找上面或左邊那串數字，選一塊就放在它的下面。 */
export function autosum(s, fn = 'SUM') {
  const { row, col } = s.sel.peek(), x = s.sheet, num = (r, c) => r >= 0 && c >= 0 && typeof x.value({ row: r, col: c }) === 'number'; if (s.locked) return;
  if (s.single) { let a = row - 1; while (num(a, col)) a--; let box = a < row - 1 ? { r1: a + 1, c1: col, r2: row - 1, c2: col } : null; if (!box) { a = col - 1; while (num(row, a)) a--; if (a < col - 1) box = { r1: row, c1: a + 1, r2: row, c2: col - 1 }; } const t = `=${fn}(`; s.edit.value = null; s.startEdit({ text: t + ')', typing: true }); s.type(t + ')', t.length); if (box) s.point(box); return; }
  const b = s.sheet.clip(s.range), tall = b.r2 > b.r1; if (tall) { const at = b.r2 + 1; s.do('加總', () => { x.fit(at + 1, b.c2 + 1); for (let c = b.c1; c <= b.c2; c++) if ([...Array(b.r2 - b.r1 + 1).keys()].some((i) => num(b.r1 + i, c))) x.set({ row: at, col: c }, `=${fn}(${nameOf({ r1: b.r1, c1: c, r2: b.r2, c2: c })})`); }); s.pickBox({ r1: at, c1: b.c1, r2: at, c2: b.c2 }); } else s.do('加總', () => { x.fit(b.r1 + 1, b.c2 + 2); x.set({ row: b.r1, col: b.c2 + 1 }, `=${fn}(${nameOf(b)})`); });
}

// ── 工作表 ──
export function addSheet(s) { let made; if (s.do('新增工作表', (_, book) => { made = book.addSheet(`工作表 ${book.sheets.length + 1}`, book.sheets.indexOf(s.sheet) + 1); }, { whole: true })) s.show(made); }
export async function renameSheet(s, sheet) { const name = await prompt({ title: '工作表名稱', value: sheet.name, ok: '改名' }); if (name === null || name === undefined || !name.trim()) return; s.do('改工作表名稱', (_, book) => book.renameSheet(sheet, name.trim()), { whole: true }); }
export function copySheet(s, sheet) { let made; if (s.do('複製工作表', (_, book) => { made = book.copySheet(sheet); }, { whole: true })) s.show(made); }
export async function removeSheet(s, sheet) { const left = s.book.sheets.filter((x) => x !== sheet && !x.hidden); if (!left.length) return void toast('至少要留一張看得到的工作表。', { tone: 'warn' }); if (s.sheet === sheet) s.show(left[Math.max(0, Math.min(s.book.sheets.indexOf(sheet), left.length - 1))]); if (s.do('刪除工作表', (_, book) => book.removeSheet(sheet), { whole: true })) said(s, `已刪除「${sheet.name}」`); }
export function hideSheet(s, sheet, on = true) { const left = s.book.sheets.filter((x) => x !== sheet && !x.hidden); if (on && !left.length) return void toast('至少要留一張看得到的工作表。', { tone: 'warn' }); if (on && s.sheet === sheet) s.show(left[0]); s.do(on ? '隱藏工作表' : '顯示工作表', () => { sheet.hidden = on; }); if (!on) s.show(sheet); }
export const paintSheet = (s, sheet, color) => s.do('工作表顏色', () => { sheet.color = color; });
export const moveSheet = (s, sheet, by) => s.do('移動工作表', (_, book) => { book.moveSheet(sheet, book.sheets.indexOf(sheet) + by); }, { whole: true });

// ── 註解與連結 ──
export async function editNote(s) { const { row, col } = s.sel.peek(), had = s.sheet.peek(row, col)?.note || '', text = await prompt({ title: `${nameOf(one(row, col))} 的註解`, value: had, multiline: true, ok: '存好', placeholder: '寫給自己或別人看的說明' }); if (text === null || text === undefined || text === had) return; s.do(text.trim() ? '註解' : '刪除註解', (x) => { x.setNote({ row, col }, text.trim() || null); }); }
export async function editLink(s) { const { row, col } = s.sel.peek(), had = s.sheet.peek(row, col)?.link || '', text = await prompt({ title: '連結', value: had, ok: '存好', placeholder: 'https://' }); if (text === null || text === undefined || text === had) return; const url = text.trim() && !/^[a-z][\w+.-]*:|^#/i.test(text.trim()) ? 'https://' + text.trim() : text.trim(); if (url && !/^(https?:|mailto:|tel:|#\/)/i.test(url)) return void toast('只能放網址、電子郵件或電話。', { tone: 'warn' }); s.do(url ? '連結' : '拿掉連結', (x) => { const cell = x.peek(row, col); if (url && (!cell || cell.raw === null)) x.set({ row, col }, url); x.setLink({ row, col }, url || null); }); }
export { dialog };
