// 一個試算表畫面的狀態：看哪一張、選了哪裡、正在打什麼。內容在 doc.mjs，畫面在 grid/。
import { signal, batch, effect } from '../../core/lib.mjs';
import { toast } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { inputText } from '../../calc/input.mjs';
import { rangeName } from '../../calc/sheet.mjs';
import { MAX_ROWS, MAX_COLS, colName, overlaps } from '../../calc/refs.mjs';
import { openDoc, closeDoc } from './doc.mjs';
import { boxText, mend, putRef, canPick, isFormula, readPlace } from './fx.mjs';

export const one = (r, c) => ({ r1: r, c1: c, r2: r, c2: c });
export const wholeCols = (b) => b.r1 === 0 && b.r2 >= MAX_ROWS - 1, wholeRows = (b) => b.c1 === 0 && b.c2 >= MAX_COLS - 1;
/** 給引擎用的寫法：整欄 'B:D'、整列 '3:5'、其他 'B2:D9'。 */
export const nameOf = (b) => (wholeCols(b) ? `${colName(b.c1)}:${colName(b.c2)}` : wholeRows(b) ? `${b.r1 + 1}:${b.r2 + 1}` : rangeName({ r1: b.r1, c1: b.c1, r2: b.r2, c2: b.c2 }));
const start = () => ({ boxes: [one(0, 0)], row: 0, col: 0, fr: 0, fc: 0 });

export class Session {
  constructor(id, { readOnly = false, at = '' } = {}) {
    this.doc = openDoc(id); this.id = id; this.readOnly = readOnly; this.places = new Map(); this.tabCol = null;
    this.cur = signal(this.firstSheet()); this.sel = signal(this.first()); this.edit = signal(null); this.panel = signal(null); this.copied = signal(null); this.finding = signal(null); this.zoom = signal(Math.min(2, Math.max(0.5, settings.peek('sheet.zoom', 1)))); this.filling = signal(false); this.quick = signal(null); this.grid = null;
    this.stop = effect(() => { this.doc.turn.value; this.doc.geo.value; this.keepSheet(); }); if (at) this.goTo(at);
  }
  destroy() { if (this.edit.peek()) this.commit(); this.stop(); this.grid = null; closeDoc(this.doc); }
  get book() { return this.doc.book; }
  get sheet() { return this.cur.peek(); }
  get obj() { return this.doc.obj; }
  get locked() { return this.readOnly || !!this.obj?.locked; }
  firstSheet() { return this.doc.book.sheets.find((s) => !s.hidden) || this.doc.book.sheets[0]; }
  // 換了一整份內容、或復原把這張表拿掉了：找同名的，沒有就回第一張
  keepSheet() { const s = this.cur.peek(); if (this.book.sheets.includes(s) && !s.hidden) return; const next = this.book.find(s.name); this.cur.value = next && !next.hidden ? next : this.firstSheet(); const v = this.sel.peek(); if (v.row >= this.cur.peek().rows || v.col >= this.cur.peek().cols) this.sel.value = start(); }

  // ── 做事 ──
  /** 一步可以復原的動作。失敗時說明原因，回 undefined；成功回 fn 的結果（沒有就 true）。 */
  do(label, fn, opts) {
    if (this.readOnly) return undefined; const from = this.spot();
    try { const out = this.doc.run(label, () => fn(this.sheet, this.book), opts), e = this.doc.hist.past.at(-1); if (e && !e.from) e.from = from; if (e) e.to = this.spot(); this.copiedGone(); return out === undefined ? true : out; } catch (e) { this.fail(e); return undefined; }
  }
  fail(e) { const own = e?.plain || ['SheetError', 'FormulaError', 'ImportError'].includes(e?.name); if (!own) console.error(e); toast(own ? e.message : '這個動作沒有成功，再試一次。', { tone: own ? 'warn' : 'bad' }); }
  spot() { return { sheet: this.sheet, sel: this.sel.peek() }; }
  back(e, at) { if (!e) return; const p = at || e.from; batch(() => { if (p && this.book.sheets.includes(p.sheet) && !p.sheet.hidden) { if (p.sheet !== this.sheet) this.show(p.sheet); this.sel.value = this.fitted(p.sel); } this.keepSheet(); }); this.reveal(); }
  undo() { if (this.edit.peek()) this.cancel(); const e = this.doc.undo(); this.back(e); return !!e; }
  redo() { const e = this.doc.redo(); if (e) this.back(e, e.to || e.from); return !!e; }
  copiedGone() { const c = this.copied.peek(); if (c?.cut) this.copied.value = null; }

  // ── 工作表 ──
  // 剛打開停在 A1；A1 是合併的標題就整塊選起來
  first() { const v = start(), m = this.mergeOf(0, 0); return m ? { ...v, boxes: [{ ...m }] } : v; }
  show(sheet) { if (typeof sheet === 'string') sheet = this.book.find(sheet); if (!sheet || sheet === this.sheet) return; const g = this.grid; this.places.set(this.sheet, { sel: this.sel.peek(), ...(g ? g.where() : null) }); const p = this.places.get(sheet); batch(() => { this.cur.value = sheet; this.sel.value = p ? this.fitted(p.sel) : this.first(); this.finding.value = null; }); g?.goBack(p); }
  fitted(v) { const s = this.sheet; return v.row < s.rows && v.col < s.cols && v.boxes.every((b) => wholeCols(b) || b.r2 < s.rows) ? v : start(); }

  // ── 選取 ──
  get box() { return this.sel.peek().boxes.at(-1); }
  get range() { return nameOf(this.box); }
  get ranges() { return this.sel.peek().boxes.map(nameOf).join(','); }
  get single() { const v = this.sel.peek(), b = v.boxes[0]; return v.boxes.length === 1 && (one(v.row, v.col).r2 === b.r2 && v.col === b.c2 && v.row === b.r1 && v.col === b.c1 || this.sheet.merges.some((m) => m.r1 === b.r1 && m.c1 === b.c1 && m.r2 === b.r2 && m.c2 === b.c2)); }
  mergeOf(r, c) { return this.sheet.merges.find((m) => r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2) || null; }
  // 選到合併儲存格的一角，就把整塊都框進來
  grow(b) { if (wholeCols(b) || wholeRows(b)) return b; let out = { ...b }, more = true; while (more) { more = false; for (const m of this.sheet.merges) if (overlaps(m, out) && (m.r1 < out.r1 || m.c1 < out.c1 || m.r2 > out.r2 || m.c2 > out.c2)) { out = { r1: Math.min(m.r1, out.r1), c1: Math.min(m.c1, out.c1), r2: Math.max(m.r2, out.r2), c2: Math.max(m.c2, out.c2) }; more = true; } } return out; }
  put(v, { reveal = true } = {}) { this.sel.value = v; if (reveal) this.reveal(); }
  reveal() { const v = this.sel.peek(); this.grid?.reveal(v.fr, v.fc); }
  pick(r, c, { extend = false, add = false, reveal = true } = {}) {
    const s = this.sheet, v = this.sel.peek(); r = Math.max(0, Math.min(s.rows - 1, r)); c = Math.max(0, Math.min(s.cols - 1, c)); this.quick.value = null;
    if (extend) { const b = this.grow({ r1: Math.min(v.row, r), c1: Math.min(v.col, c), r2: Math.max(v.row, r), c2: Math.max(v.col, c) }); this.put({ ...v, boxes: [...v.boxes.slice(0, -1), b], fr: r, fc: c }, { reveal }); return; }
    const m = this.mergeOf(r, c); if (m) { r = m.r1; c = m.c1; } const b = m ? { ...m } : one(r, c); this.put({ boxes: add ? [...v.boxes, b] : [b], row: r, col: c, fr: r, fc: c }, { reveal });
  }
  pickBox(b, { reveal = true, active = null } = {}) { const s = this.sheet, r = active ? active.row : Math.min(b.r1, s.rows - 1), c = active ? active.col : Math.min(b.c1, s.cols - 1); this.put({ boxes: [this.grow(b)], row: r, col: c, fr: Math.min(b.r2, s.rows - 1), fc: Math.min(b.c2, s.cols - 1) }, { reveal: false }); if (reveal) this.grid?.reveal(r, c); }
  pickLines(axis, i, { extend = false, add = false } = {}) {
    const v = this.sel.peek(), row = axis === 'row', a = extend ? (row ? v.row : v.col) : i, lo = Math.min(a, i), hi = Math.max(a, i), b = row ? { r1: lo, c1: 0, r2: hi, c2: MAX_COLS - 1 } : { r1: 0, c1: lo, r2: MAX_ROWS - 1, c2: hi }, top = this.grid?.firstSeen() || { row: 0, col: 0 }; this.quick.value = null;
    this.put({ boxes: add ? [...v.boxes, b] : extend ? [...v.boxes.slice(0, -1), b] : [b], row: extend ? v.row : row ? i : top.row, col: extend ? v.col : row ? top.col : i, fr: row ? i : v.fr, fc: row ? v.fc : i }, { reveal: false });
  }
  /** 先選目前這塊有資料的範圍，再按一次選整張。 */
  pickAll() { const v = this.sel.peek(), s = this.sheet, r = s.region({ row: v.row, col: v.col }), box = r && s.clip(r), all = { r1: 0, c1: 0, r2: MAX_ROWS - 1, c2: MAX_COLS - 1 }, b = v.boxes.at(-1); const same = box && b.r1 === box.r1 && b.c1 === box.c1 && b.r2 === box.r2 && b.c2 === box.c2, big = box && (box.r2 > box.r1 || box.c2 > box.c1); this.put({ ...v, boxes: [big && !same ? { r1: box.r1, c1: box.c1, r2: box.r2, c2: box.c2 } : all] }, { reveal: false }); }
  seen(axis, i, step) { const s = this.sheet, n = axis === 'row' ? s.rows : s.cols, off = axis === 'row' ? (x) => s.isHidden(x) : (x) => s.hiddenCols.has(x); let k = i; while (k >= 0 && k < n && off(k)) k += step; return k >= 0 && k < n ? k : null; }
  move(dr, dc, { extend = false } = {}) {
    const v = this.sel.peek(); let r = extend ? v.fr : v.row, c = extend ? v.fc : v.col; const m = !extend && this.mergeOf(r, c); if (m) { if (dr > 0) r = m.r2; if (dc > 0) c = m.c2; }
    const nr = dr ? this.seen('row', r + dr, Math.sign(dr)) : r, nc = dc ? this.seen('col', c + dc, Math.sign(dc)) : c; if (nr === null && dr > 0 && !extend && !this.locked) { this.more(1); return this.move(dr, dc); } if (nr === null || nc === null) return; const b = v.boxes.at(-1);
    if (extend && (wholeCols(b) || wholeRows(b))) { if (dc && wholeCols(b)) this.pickLines('col', nc, { extend: true }); if (dr && wholeRows(b)) this.pickLines('row', nr, { extend: true }); this.grid?.reveal(wholeCols(b) ? null : nr, wholeRows(b) ? null : nc); this.sel.value = { ...this.sel.peek(), fr: nr, fc: nc }; return; } this.pick(nr, nc, { extend });
  }
  /** Ctrl＋方向：跳到這一段資料的盡頭，或下一段的開頭。 */
  jump(dr, dc, { extend = false } = {}) {
    const v = this.sel.peek(), s = this.sheet, axis = dr ? 'row' : 'col', step = dr || dc, n = dr ? s.rows : s.cols, r = extend ? v.fr : v.row, c = extend ? v.fc : v.col, full = (i) => { const x = dr ? s.peek(i, c) : s.peek(r, i); return !!x && x.value !== null && x.value !== ''; }; this.book.recalc();
    let i = dr ? r : c, k = this.seen(axis, i + step, step); if (k === null) return; if (full(i) && full(k)) { while (k !== null && full(k)) { i = k; k = this.seen(axis, k + step, step); } } else { while (k !== null && !full(k)) k = this.seen(axis, k + step, step); i = k ?? this.seen(axis, step > 0 ? n - 1 : 0, -step); } this.pick(dr ? i : r, dr ? c : i, { extend });
  }
  /** Tab、Enter：選了一塊就在裡面輪流走，只選一格就往旁邊走；連按 Tab 之後 Enter 回到那一列的開頭。 */
  walk(dr, dc) {
    const v = this.sel.peek(), b = v.boxes.at(-1); if (!this.single && !wholeCols(b) && !wholeRows(b)) { let { row: r, col: c } = v; const next = () => { if (dc) { c += dc; if (c > b.c2) { c = b.c1; r = r >= b.r2 ? b.r1 : r + 1; } else if (c < b.c1) { c = b.c2; r = r <= b.r1 ? b.r2 : r - 1; } } else { r += dr; if (r > b.r2) { r = b.r1; c = c >= b.c2 ? b.c1 : c + 1; } else if (r < b.r1) { r = b.r2; c = c <= b.c1 ? b.c2 : c - 1; } } }, skip = () => { const m = this.mergeOf(r, c); return this.sheet.isHidden(r) || this.sheet.hiddenCols.has(c) || (m && (m.r1 !== r || m.c1 !== c)); }; let n = 0; do next(); while (skip() && n++ < 20000); this.put({ ...v, row: r, col: c, fr: r, fc: c }); return; }
    if (dc) { this.tabCol ??= v.col; const keep = this.tabCol; this.move(0, dc); this.tabCol = keep; } else { const col = this.tabCol; this.tabCol = null; if (col !== null && dr > 0) this.sel.value = { ...v, col, fc: col }; this.move(dr, 0); }
  }
  /** 'B12'、'A1:C9'、'工作表2!B3'、名稱 → 選過去。回傳有沒有成功。 */
  goTo(text) { const p = readPlace(this.book, this.sheet, text); if (!p || p.box.r1 >= MAX_ROWS) return false; if (p.sheet.hidden) return false; this.show(p.sheet); const s = this.sheet, b = p.box; if (!wholeCols(b) && !wholeRows(b) && (b.r2 >= s.rows || b.c2 >= s.cols)) { if (b.r1 >= s.rows + 5000) return false; if (!this.locked) { s.fit(b.r2 + 1, b.c2 + 1); this.doc.geo.value++; } } this.pickBox(b); return true; }
  more(rows = 100, cols = 0) { this.do('加列', (s) => { s.rows = Math.min(MAX_ROWS, s.rows + rows); s.cols = Math.min(MAX_COLS, s.cols + cols); }, { merge: 'more' }); }

  // ── 打字 ──
  startEdit({ text = null, where = 'cell', typing = false } = {}) {
    if (this.edit.peek() || this.locked) { if (this.obj?.locked) toast('這張表鎖住了，先解鎖再改。', { tone: 'warn' }); return false; } const { row, col } = this.sel.peek(), s = this.sheet, cell = s.peek(row, col), rule = s.ruleAt(row, col)?.rule; if (rule?.type === 'checkbox' && text === null) { this.tick(); return false; }
    const was = cell?.from ? '' : inputText(cell?.raw ?? null, s.styleAt(row, col).num); this.quick.value = null; this.grid?.reveal(row, col); const t = text ?? was; this.edit.value = { sheet: s, row, col, was, text: t, caret: t.length, where, typing, pick: null, bad: '' }; return true;
  }
  type(text, caret, more) { const e = this.edit.peek(); if (e) this.edit.value = { ...e, text, caret, pick: null, bad: '', ...more }; }
  cancel() { const e = this.edit.peek(); if (!e) return; this.edit.value = null; if (e.sheet !== this.sheet) this.show(e.sheet); this.grid?.focus(); }
  /** 放進格子。不合規則就留在原地說明原因，回 false。fill：選到的每一格都放一樣的（算式會跟著位置改）。 */
  commit({ fill = false } = {}) {
    const e = this.edit.peek(); if (!e) return true; const at = { row: e.row, col: e.col }, text = mend(e.text); if (text === e.was && !fill) { this.cancel(); return true; }
    if (!this.book.sheets.includes(e.sheet)) { this.edit.value = null; return true; } const v = text === '' ? { ok: true } : e.sheet.validate(at, text); if (!v.ok && !v.soft) { this.edit.value = { ...e, bad: v.message || '這一格不能填這個。' }; return false; }
    this.edit.value = null; if (e.sheet !== this.sheet) this.show(e.sheet); const boxes = this.sel.peek().boxes;
    this.do(text === '' ? '清空' : '輸入', (s) => { s.set(at, text); if (fill) for (const b of boxes) { const t = s.target(nameOf(b)); s.fill(`${nameOf(one(e.row, e.col))}`, nameOf(t), { mode: 'copy' }); } }); if (!v.ok && v.soft) toast(v.message || '這個不在規則裡，還是先放進去了。', { tone: 'warn' }); this.grid?.focus(); return true;
  }
  tick() { const { row, col } = this.sel.peek(); this.do('打勾', (s) => { if (this.single) s.toggle({ row, col }); else { const on = !s.lookAt(row, col).checked; for (const b of this.sel.peek().boxes) { const t = s.clip(nameOf(b)); for (let r = t.r1; r <= t.r2; r++) for (let c = t.c1; c <= t.c2; c++) if (s.lookAt(r, c).checked === !on) s.toggle({ row: r, col: c }); } } }); }
  // 打算式時點到別格：不是換選取，是把那一格寫進算式
  canPoint() { const e = this.edit.peek(); return !!e && isFormula(e.text) && (!!e.pick || canPick(e.text, e.caret)); }
  point(b) { const e = this.edit.peek(), ref = boxText(b, { sheet: this.sheet === e.sheet ? null : this.sheet.name }), next = putRef(e.text, e.caret, e.pick, ref); this.edit.value = { ...e, ...next, pickBox: b, bad: '' }; this.grid?.reveal(b.r2 >= MAX_ROWS - 1 ? null : b.r2, b.c2 >= MAX_COLS - 1 ? null : b.c2); }
  pointMove(dr, dc, extend) { const e = this.edit.peek(), s = this.sheet, b = e.pickBox && e.pick ? e.pickBox : one(e.row, e.col), a = extend ? { r: b.r1, c: b.c1 } : null, r = this.seen('row', (extend ? b.r2 : b.r1) + dr, dr || 1), c = this.seen('col', (extend ? b.c2 : b.c1) + dc, dc || 1); if (r === null || c === null || r >= s.rows) return; this.point(a ? { r1: Math.min(a.r, r), c1: Math.min(a.c, c), r2: Math.max(a.r, r), c2: Math.max(a.c, c) } : one(r, c)); }

  openPanel(name, args = {}) { if (this.edit.peek() && !this.commit()) return; this.panel.value = { name, ...args }; }
  closePanel() { this.panel.value = null; this.grid?.focus(); }
  setZoom(z) { z = Math.min(2.5, Math.max(0.4, Math.round(z * 100) / 100)); if (z !== this.zoom.peek()) { this.zoom.value = z; settings.set('sheet.zoom', z); } }
}
