// 試算表模型。Book 是一本，裡面有好幾張 Sheet；只要一張表時直接 new Sheet(data) 就好。
// 編輯、格式、條件格式、驗證、篩選分在 sheet-*.mjs，最後都掛到 Sheet 上。
import { CalcError, DateValue, isError, toPlain } from './values.mjs';
import { MAX_COLS, MAX_ROWS, cellName, inRange, needRange, overlaps, parseRange, parseRef, quoteSheet, rangeName, readName } from './refs.mjs';
import { SheetError, axisOf, boxOf, lineIndex, lineSpan, packList, packSpans, unpackList, unpackSpans } from './spans.mjs';
import { FormulaError } from './lexer.mjs';
import { compile, columnCompiler, refName, retarget, rewriteRefs } from './parser.mjs';
import { Cell, Graph, Links } from './graph.mjs';
import { formatValue } from './numfmt.mjs';
import { inputText, parseInput, readRaw } from './input.mjs';
import { inheritedFormat } from './inherit.mjs';
import { StyleTable, mergeStyle, styleBlocks } from './styles.mjs';
import { editMethods } from './sheet-edit.mjs';
import { lookMethods, readZones, writeZones } from './sheet-look.mjs';
import { dataMethods } from './sheet-data.mjs';

export const DEFAULTS = { rows: 100, cols: 26, width: 96, height: 28 };

let nextId = 1;

export class Book {
  /** data：Book 的存檔、[工作表, …]、一張工作表，或二維陣列。options：{ now:'ISO', tz, random } */
  constructor(data = {}, { now = null, tz = null, random = Math.random } = {}) {
    this.now = now; this.tz = tz; this.random = random;
    this.sheets = []; this.byName = new Map(); this.names = new Map(); this.extra = {};
    this.graph = new Graph(this);
    const { sheets, names, v, ...extra } = asBook(data);
    this.extra = extra;
    for (const s of sheets) this.attach(new Sheet(s, { book: this }));
    if (!this.sheets.length) this.attach(new Sheet({}, { book: this }));
    for (const [name, raw] of Object.entries(names || {})) this.names.set(name.toLowerCase(), { name, raw });
    this.graph.rebuild();
    for (const s of this.sheets) if (s.filtering) s.filterStale = true;
  }

  // ── 工作表 ──
  attach(sheet, index = this.sheets.length) {
    sheet.name = this.freeName(sheet.name);
    this.sheets.splice(index, 0, sheet);
    this.index();
  }
  index() { this.byName = new Map(this.sheets.map((s) => [s.name.toLowerCase(), s])); }
  find(name) { return this.byName.get(String(name).toLowerCase()) || null; }
  /** 用名稱、順序（從 0 開始）或 Sheet 本身拿工作表。 */
  sheet(which = 0) {
    const s = which instanceof Sheet ? which : typeof which === 'number' ? this.sheets[which] : this.find(which);
    if (!s) throw new SheetError(`沒有「${which}」這張工作表。`);
    return s;
  }
  /** 名稱重複或空白時，換成下一個可以用的。 */
  freeName(name) {
    const base = String(name || '').trim();
    if (!base) { let n = this.sheets.length + 1; while (this.find(`工作表${n}`)) n++; return `工作表${n}`; }
    const clean = base.replace(/[[\]:*?/\\]/g, ' ').replace(/^'+|'+$/g, '').slice(0, 31) || '工作表';
    if (!this.find(clean)) return clean;
    let n = 2;
    while (this.find(`${clean.slice(0, 26)} (${n})`)) n++;
    return `${clean.slice(0, 26)} (${n})`;
  }
  addSheet(name = '', index = this.sheets.length, data = {}) {
    const sheet = new Sheet({ ...data, name }, { book: this });
    this.attach(sheet, index);
    this.graph.fold();
    this.graph.rebuild(); // 以前指向這個名字的 #REF! 可能因此接回來
    return sheet;
  }
  removeSheet(which) {
    if (this.sheets.length === 1) throw new SheetError('至少要留一張工作表。');
    const sheet = this.sheet(which);
    this.graph.fold();
    this.rewrite((r) => (r.at === sheet && r.sheet !== null ? null : r), (s) => s !== sheet);
    this.sheets.splice(this.sheets.indexOf(sheet), 1);
    this.index();
    this.graph.rebuild();
  }
  renameSheet(which, name) {
    const sheet = this.sheet(which), next = String(name).trim(), old = this.find(next);
    if (next === sheet.name) return;
    if (!next) throw new SheetError('工作表名稱不能是空白。');
    if (next.length > 31) throw new SheetError('工作表名稱最多 31 個字。');
    if (/[[\]:*?/\\]/.test(next) || /^'|'$/.test(next)) throw new SheetError('工作表名稱不能有 [ ] : * ? / \\ 這些符號，前後也不能是單引號。');
    if (old && old !== sheet) throw new SheetError(`已經有一張叫「${old.name}」的工作表了。`);
    this.graph.fold();
    this.rewrite((r) => (r.at === sheet && r.sheet !== null ? { ...r, sheet: next } : r));
    sheet.name = next;
    this.index();
    this.graph.rebuild();
  }
  moveSheet(which, index) {
    const sheet = this.sheet(which);
    this.sheets.splice(this.sheets.indexOf(sheet), 1);
    this.sheets.splice(Math.max(0, Math.min(index, this.sheets.length)), 0, sheet);
  }
  copySheet(which) {
    const sheet = this.sheet(which);
    return this.addSheet(sheet.name, this.sheets.indexOf(sheet) + 1, sheet.toJSON());
  }

  // ── 名稱 ──
  /** 幫一個格子或算式取名字：setName('稅率', '=設定!$B$1')。raw 給 null 就是刪掉。 */
  setName(name, raw, home = this.sheets[0]) {
    const key = String(name).trim();
    if (!/^[\p{L}_][\p{L}\p{N}_.]*$/u.test(key) || parseRef(key) || /^(true|false|r|c)$/i.test(key)) throw new SheetError(`「${name}」不能當名稱。要用文字開頭，不能有空白，也不能像 A1 這樣的儲存格寫法。`);
    if (raw === null) this.names.delete(key.toLowerCase());
    else {
      const text = typeof raw === 'string' ? raw : String(raw), code = compile(text); // 寫法有錯就讓 FormulaError 丟出去
      const full = rewriteRefs(code, (r) => (r.sheet === null ? { ...r, sheet: home.name } : r));
      this.names.set(key.toLowerCase(), { name: key, raw: full[0] === '=' ? full : '=' + full });
    }
    this.graph.fold();
    this.graph.rebuild();
  }
  nameCode(name) {
    const hit = this.names.get(name.toLowerCase());
    if (!hit) return null;
    if (hit.code === undefined) {
      try { hit.code = compile(hit.raw); for (const r of hit.code.refs) r.at = r.sheet === null ? this.sheets[0] : this.find(r.sheet); } catch { hit.code = null; }
    }
    return hit.code;
  }

  // ── 計算 ──
  setNow(now) { this.now = now; for (const cell of this.graph.volatile) this.graph.refresh(cell); this.graph.stale = true; }
  /** 把要重算的算完，回傳算了幾格。看結果的方法都會自動先呼叫，平常不用自己叫。 */
  recalc() {
    let done = this.graph.recalc();
    for (const s of this.sheets) if (s.filterStale) { s.filterStale = false; if (s.applyFilter()) { this.refreshHidden(); done += this.graph.recalc(); } }
    return done;
  }
  /** 上次問過之後，值有變的格子 → [{ sheet, ref }]。畫面可以只重畫這些。 */
  takeChanges() {
    this.recalc();
    const list = [...this.graph.changes].map((c) => ({ sheet: c.sheet.name, ref: c.name }));
    this.graph.changes.clear();
    return list;
  }
  /** 隱藏或篩選的列變了：小計類的算式要重算。 */
  refreshHidden() {
    for (const s of this.sheets) s.eachCell((cell) => { if (cell.code && cell.code.functions.some((f) => f === 'SUBTOTAL' || f === 'AGGREGATE')) this.graph.refresh(cell); });
    this.graph.stale = true;
  }
  /** 整本的參照一起改（插入刪除列、改名稱）。change(ref) 回新的參照、原本的或 null（變成 #REF!）。 */
  rewrite(change, only = () => true) {
    for (const s of this.sheets) {
      if (!only(s)) continue;
      s.eachCell((cell) => {
        if (!cell.code) return;
        const code = retarget(cell.code, change);
        if (code.src !== cell.raw) { cell.code = code; cell.raw = code.src; }
      });
      s.rewriteZones(change);
    }
    for (const n of this.names.values()) { const code = this.nameCode(n.name); if (code) { n.raw = rewriteRefs(code, change); n.code = undefined; } }
  }

  /** 存檔：{ v:1, sheets:[…], names:{…} }，可以直接 JSON.stringify。 */
  toJSON() {
    const names = Object.fromEntries([...this.names.values()].map((n) => [n.name, n.raw]));
    return { v: 1, sheets: this.sheets.map((s) => s.toJSON()), ...(this.names.size ? { names } : {}), ...this.extra };
  }
}

function asBook(data) {
  if (Array.isArray(data)) return { sheets: data.length && Array.isArray(data[0]) ? [{ cells: data }] : data };
  if (!data || typeof data !== 'object') return { sheets: [] };
  return Array.isArray(data.sheets) ? data : { sheets: [data] };
}

export class Sheet {
  /** data 見 toJSON()；cells 也可以是二維陣列。單獨建立時會自己開一本 Book（在 .book）。 */
  constructor(data = {}, options = {}) {
    if (!options.book) return new Book(Array.isArray(data) && Array.isArray(data[0]) ? { cells: data } : data, options).sheets[0];
    this.book = options.book; this.id = nextId++;
    this.lines = []; this.links = new Links(); this.wide = 0;
    this.load(Array.isArray(data) ? { cells: data } : data);
  }

  load({ name = '', hidden = false, color = null, rows = 0, cols = 0, cells = {}, styles, fmt, widths, heights, merges, freeze, hide, cond, rules, filter, links, notes, ...extra }) {
    this.name = name; this.hidden = !!hidden; this.color = color; this.extra = extra; // hidden、color 是工作表分頁的
    this.rows = rows || DEFAULTS.rows; this.cols = cols || DEFAULTS.cols;
    this.styles = new StyleTable(styles || []);
    this.rowStyles = new Map(); this.colStyles = new Map();
    this.widths = unpackSpans(widths); this.heights = unpackSpans(heights);
    this.hiddenRows = new Set(unpackList(hide?.rows)); this.hiddenCols = new Set(unpackList(hide?.cols));
    this.merges = (merges || []).map(boxOf).filter(Boolean);
    this.frozen = { rows: freeze?.rows || 0, cols: freeze?.cols || 0 };
    this.cond = readZones(cond); this.rules = readZones(rules);
    this.filtering = filter ? readFilter(filter) : null; this.filtered = new Set(); this.filterStale = false;
    this.fillCells(cells);
    if (fmt) this.fillStyles(fmt);
    for (const [key, map] of [['link', links], ['note', notes]]) for (const [ref, v] of Object.entries(map || {})) { const p = readName(ref); if (p && v) this.reach(...p)[key] = String(v); }
    this.fit(this.lines.length, this.wide);
  }
  fillCells(cells) {
    const readFormula = columnCompiler();
    const put = (row, col, raw) => { if (raw !== null && raw !== undefined && raw !== '') this.setContent(this.reach(row, col), raw, readFormula); };
    if (Array.isArray(cells)) { cells.forEach((line, r) => line.forEach((v, c) => put(r, c, typeof v === 'string' ? parseInput(v).raw : v))); return; }
    for (const key in cells) { const p = readName(key); if (p) put(p[0], p[1], cells[key]); }
  }
  fillStyles(fmt) {
    for (const [key, id] of Object.entries(fmt)) {
      const box = parseRange(key), style = this.styles.list[id] ? id : null;
      if (!box || style === null) continue;
      if (box.r1 === 0 && box.r2 === MAX_ROWS - 1) for (let c = box.c1; c <= box.c2; c++) this.colStyles.set(c, style);
      else if (box.c1 === 0 && box.c2 === MAX_COLS - 1) for (let r = box.r1; r <= box.r2; r++) this.rowStyles.set(r, style);
      else for (let r = box.r1; r <= box.r2; r++) for (let c = box.c1; c <= box.c2; c++) this.reach(r, c).style = style;
    }
  }

  // ── 儲存格 ──
  peek(row, col) { const line = this.lines[row]; return line && line[col]; }
  reach(row, col) {
    const line = (this.lines[row] ??= []);
    if (col >= this.wide) this.wide = col + 1;
    return (line[col] ??= new Cell(this, row, col));
  }
  drop(row, col) { if (this.lines[row]) this.lines[row][col] = undefined; }
  eachCell(fn) { for (const line of this.lines) if (line) for (const cell of line) if (cell) fn(cell); }
  get used() { return { rows: this.lines.length, cols: this.wide }; }
  /** 有內容的範圍（含展開的結果），整張空白回 null。 */
  bounds() {
    this.book.recalc();
    let box = null;
    this.eachCell((c) => {
      if (c.raw === null && c.value === null) return;
      if (!box) box = { r1: c.row, c1: c.col, r2: c.row, c2: c.col };
      else { box.r2 = Math.max(box.r2, c.row); box.r1 = Math.min(box.r1, c.row); box.c1 = Math.min(box.c1, c.col); box.c2 = Math.max(box.c2, c.col); }
    });
    return box;
  }
  /** 表格不夠大就長大。 */
  fit(rows, cols) { this.rows = Math.min(MAX_ROWS, Math.max(this.rows, rows)); this.cols = Math.min(MAX_COLS, Math.max(this.cols, cols)); }

  /** 位置：'B2'、{ row, col }（從 0 開始）都可以。 */
  at(ref) {
    if (typeof ref === 'object' && ref) return ref;
    const p = readName(String(ref).trim()) || (() => { const r = parseRef(ref); return r && [r.row, r.col]; })();
    if (!p) throw new SheetError(`看不懂位置「${ref}」，要像 A1 或 B12。`);
    return { row: p[0], col: p[1] };
  }
  box(range) {
    if (typeof range === 'object' && range && 'row' in range) return { r1: range.row, c1: range.col, r2: range.row, c2: range.col };
    try { return needRange(range); } catch (e) { throw new SheetError(e.message + '。'); }
  }
  /** 讀取用的範圍：最多到目前表格的邊界。 */
  clip(range) { const b = this.box(range); return { ...b, r2: Math.max(b.r1, Math.min(b.r2, this.rows - 1)), c2: Math.max(b.c1, Math.min(b.c2, this.cols - 1)) }; }
  /** 要寫進去的範圍：整欄整列縮到表格的大小，明寫出來的照它寫的，不夠大就把表格變大。 */
  target(range) {
    const b = this.box(range), out = { ...b, r2: b.r2 === MAX_ROWS - 1 ? Math.max(b.r1, this.rows - 1) : b.r2, c2: b.c2 === MAX_COLS - 1 ? Math.max(b.c1, this.cols - 1) : b.c2 };
    this.fit(out.r2 + 1, out.c2 + 1);
    return out;
  }

  /** 換內容但不通知別人；載入與大量搬動時用。 */
  setContent(cell, raw, readFormula) {
    cell.raw = raw; cell.code = null;
    if (typeof raw === 'string' && raw[0] === '=' && raw.length > 1) {
      try { cell.code = readFormula ? readFormula(raw, cell) : compile(raw); cell.value = null; } catch (e) {
        if (!(e instanceof FormulaError)) throw e;
        cell.value = Object.assign(new CalcError('#ERROR!', e.message), { pos: e.pos, end: e.end });
      }
    } else cell.value = readRaw(raw);
  }
  /** 放進一格存檔格式的內容（數字、是非、文字、'=算式'、null），不做打字時的判斷。 */
  setRaw(ref, raw) {
    const { row, col } = this.at(ref);
    this.write(row, col, raw === undefined || raw === '' ? null : raw);
  }
  write(row, col, raw) {
    const { graph } = this.book;
    let cell = this.peek(row, col);
    if (!cell && raw === null) return;
    if (row >= MAX_ROWS || col >= MAX_COLS) throw new SheetError('超出表格的最大範圍了。');
    cell ??= this.reach(row, col);
    const host = cell.from;
    if (host) { if (raw === null) return; graph.retract(host); cell = this.reach(row, col); }
    if (cell.area) graph.retract(cell);
    if (cell.code) graph.unlink(cell);
    this.setContent(cell, raw);
    this.fit(row + 1, col + 1);
    graph.changes.add(cell);
    graph.put(cell);
    if (host) graph.refresh(host); // 展開的地方被佔住，要改顯示 #SPILL!
    if (cell.idle) this.drop(row, col);
  }

  // ── 讀寫 ──
  /** 存檔的內容：數字、是非、文字或 '=算式'。 */
  get(ref) { const { row, col } = this.at(ref); return this.peek(row, col)?.raw ?? null; }
  /** 放進使用者打的字：看得懂數字、日期、百分比、算式。寫錯的算式會存起來並顯示 #ERROR!，不會丟錯。 */
  set(ref, input) {
    const { row, col } = this.at(ref), style = this.styleAt(row, col);
    const { raw, num } = parseInput(input, { year: this.book.year, asText: style.num === '@' });
    this.write(row, col, raw);
    const code = this.peek(row, col)?.code, shown = num || (code && inheritedFormat(this, code)); // 金額乘數量也要顯示成金額
    if (shown && !style.num) this.restyle(row, col, { num: shown });
    return this;
  }
  /** 一次放很多格：{ A1: 1, B1: '=A1*2' }，或左上角加二維陣列 setMany('A1', [[1, 2], [3, 4]])。 */
  setMany(where, rows) {
    if (rows) { const { row, col } = this.at(where); rows.forEach((line, r) => line.forEach((v, c) => this.set({ row: row + r, col: col + c }, v))); } else for (const [ref, v] of Object.entries(where)) this.set(ref, v);
    return this;
  }
  typed(row, col) { this.book.recalc(); return this.peek(row, col)?.value ?? null; }
  /** 計算結果：數字、文字、是非、null；日期是 '2026-12-24' 這種字串；錯誤是 '#DIV/0!' 這種代碼。 */
  value(ref) { const { row, col } = this.at(ref); return toPlain(this.typed(row, col)); }
  /** 畫面上看到的字。 */
  display(ref) { const { row, col } = this.at(ref); return this.textAt(row, col); }
  textAt(row, col) { this.book.recalc(); return this.calculatedText(row, col); }
  /** 整批讀取前需先 book.recalc()，期間不可編輯，以免每格都檢查整份活頁簿。 */
  calculatedText(row, col) {
    const value = this.peek(row, col)?.value;
    return value == null ? '' : formatValue(value, this.styleAt(row, col).num).text;
  }
  /** 編輯框裡的字，再打一次會得到同樣的內容。 */
  editText(ref) { const { row, col } = this.at(ref); return inputText(this.peek(row, col)?.raw ?? null, this.styleAt(row, col).num); }
  /** 這格的錯誤 → { code, message, pos?, end? }，沒有錯誤回 null。 */
  error(ref) {
    const { row, col } = this.at(ref), v = this.typed(row, col);
    return isError(v) ? { code: v.code, message: v.message, ...(v.pos === undefined ? {} : { pos: v.pos, end: v.end }) } : null;
  }
  grid(range, fn) { const b = this.clip(range), out = []; this.book.recalc(); for (let r = b.r1; r <= b.r2; r++) { const line = []; for (let c = b.c1; c <= b.c2; c++) line.push(fn(r, c)); out.push(line); } return out; }
  /** 一塊範圍的結果、文字或存檔內容，都是二維陣列。 */
  values(range) { return this.grid(range, (r, c) => toPlain(this.peek(r, c)?.value ?? null)); }
  texts(range) { return this.grid(range, (r, c) => this.calculatedText(r, c)); }
  raws(range) { return this.grid(range, (r, c) => this.peek(r, c)?.raw ?? null); }
  /** 誰用到這一格、這一格用到誰，給畫面畫箭頭。 */
  trace(ref) {
    const { row, col } = this.at(ref), cell = this.peek(row, col), full = (s, name) => (s === this ? '' : quoteSheet(s.name) + '!') + name, users = [];
    for (const s of this.book.sheets) s.eachCell((c) => { if (c.code && this.book.graph.refsOf(c.code).some((r) => r.at === this && inRange(r, row, col))) users.push(full(s, c.name)); });
    return { uses: cell?.code ? cell.code.refs.map((r) => refName(r)) : [], usedBy: users };
  }

  // ── 樣式 ──
  styleId(row, col) { return this.peek(row, col)?.style ?? this.rowStyles.get(row) ?? this.colStyles.get(col) ?? null; }
  styleAt(row, col) { return this.styles.get(this.styleId(row, col)); }
  /** 這格自己的樣式（不含條件格式）。 */
  style(ref) { const { row, col } = this.at(ref); return this.styleAt(row, col); }
  restyle(row, col, patch, replace = false) {
    const next = mergeStyle(replace ? {} : this.styleAt(row, col), patch), base = this.rowStyles.get(row) ?? this.colStyles.get(col) ?? null;
    this.setStyleId(row, col, Object.keys(next).length || base !== null ? this.styles.add(next) : null);
  }
  setStyleId(row, col, id) {
    const cell = id === null ? this.peek(row, col) : this.reach(row, col);
    if (!cell) return;
    cell.style = id;
    if (cell.idle) this.drop(row, col);
  }

  // ── 合併、凍結、大小、隱藏 ──
  mergedIn(r1, c1, r2, c2) { return this.merges.some((m) => overlaps(m, { r1, c1, r2, c2 })); }
  /** 這格所在的合併範圍 → 'A1:C1' 或 null。 */
  mergeAt(ref) { const { row, col } = this.at(ref), m = this.merges.find((x) => inRange(x, row, col)); return m ? rangeName(m) : null; }
  /** 凍結前幾列、前幾欄；不給就是取消。 */
  freeze(rows = 0, cols = 0) { this.frozen = { rows: Math.max(0, Math.trunc(rows)), cols: Math.max(0, Math.trunc(cols)) }; return this; }
  width(col) { return this.widths.get(lineIndex(col, 'col')) ?? DEFAULTS.width; }
  height(row) { return this.heights.get(lineIndex(row, 'row')) ?? DEFAULTS.height; }
  /** setWidth('B', 120)、setWidth('B:D', 120)；給 null 就回到預設。高度同理：setHeight('1:3', 40)。 */
  setWidth(cols, px) { for (const i of lineSpan(cols, 'col')) setOrDrop(this.widths, i, px === null ? null : Math.max(8, Math.round(px))); return this; }
  setHeight(rows, px) { for (const i of lineSpan(rows, 'row')) setOrDrop(this.heights, i, px === null ? null : Math.max(8, Math.round(px))); return this; }
  /** 隱藏 '3:5' 這幾列或 'B:C' 這幾欄。 */
  hide(lines) { return this.setHidden(lines, true); }
  show(lines) { return this.setHidden(lines, false); }
  setHidden(lines, on) {
    const byRow = axisOf(lines) === 'row', set = byRow ? this.hiddenRows : this.hiddenCols;
    for (const i of lineSpan(lines, byRow ? 'row' : 'col')) if (on) set.add(i); else set.delete(i);
    if (byRow) this.book.refreshHidden();
    return this;
  }
  /** row 從 0 開始。why：any 任何原因、filter 只看篩選、manual 只看手動隱藏。 */
  isHidden(row, why = 'any') { if (this.filterStale) this.book.recalc(); return this.hiddenNow(row, why); } // 剛打開的檔案，篩選要先算過才知道
  hiddenNow(row, why) { return (why !== 'manual' && this.filtered.has(row)) || (why !== 'filter' && this.hiddenRows.has(row)); }

  // ── 存檔 ──
  /** 內容照位置排好、預設值不寫，同樣的表格一定得到同樣的 JSON。 */
  toJSON() {
    const cells = {}, links = {}, notes = {}, ids = new Map(), use = (id) => { if (!ids.has(id)) ids.set(id, ids.size); return ids.get(id); }, fmt = {};
    this.lines.forEach((line, r) => {
      if (line) for (let c = 0; c < line.length; c++) {
        const cell = line[c];
        if (!cell) continue;
        if (cell.raw !== null) cells[cellName(r, c)] = cell.raw;
        if (cell.link) links[cellName(r, c)] = cell.link;
        if (cell.note) notes[cellName(r, c)] = cell.note;
      }
    });
    for (const [map, axis] of [[this.colStyles, 'col'], [this.rowStyles, 'row']]) for (const [key, id] of Object.entries(packSpans(map, axis))) fmt[key.includes(':') ? key : `${key}:${key}`] = use(id);
    for (const b of styleBlocks(this.lines)) fmt[rangeName(b)] = use(b.id);
    const out = {
      name: this.name, ...(this.hidden && { hidden: true }), ...(this.color && { color: this.color }), rows: this.rows, cols: this.cols, cells,
      styles: [...ids.keys()].map((id) => this.styles.get(id)), fmt,
      widths: packSpans(this.widths, 'col'), heights: packSpans(this.heights, 'row'), merges: this.merges.map((m) => rangeName(m)),
      freeze: { ...(this.frozen.rows && { rows: this.frozen.rows }), ...(this.frozen.cols && { cols: this.frozen.cols }) },
      hide: { ...(this.hiddenRows.size && { rows: packList(this.hiddenRows, 'row') }), ...(this.hiddenCols.size && { cols: packList(this.hiddenCols, 'col') }) },
      cond: writeZones(this.cond), rules: writeZones(this.rules), filter: this.filterJSON() || {}, links, notes, ...this.extra
    };
    for (const k of ['styles', 'fmt', 'widths', 'heights', 'merges', 'freeze', 'hide', 'cond', 'rules', 'filter', 'links', 'notes']) if (!Object.keys(out[k]).length) delete out[k];
    return out;
  }
}
Object.defineProperty(Book.prototype, 'year', { get() { return this.now ? +String(this.now instanceof DateValue ? this.now.toISO() : this.now).slice(0, 4) || null : null; } });
Object.assign(Sheet.prototype, editMethods, lookMethods, dataMethods);

function readFilter({ range, cols = {} }) {
  const box = boxOf(range);
  return box && { box, cols: new Map(Object.entries(cols).map(([c, how]) => [lineIndex(c, 'col'), how])) };
}
const setOrDrop = (map, key, value) => { if (value === null || value === undefined) map.delete(key); else map.set(key, value); };
