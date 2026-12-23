// 會搬動儲存格的操作：插入刪除、排序、複製貼上、搬移、填滿、合併、清除。掛在 Sheet 上，this 是那張表。
import { CalcError } from './values.mjs';
import { MAX_COLS, MAX_ROWS, contains, inRange, overlaps, rangeName, shiftRange } from './refs.mjs';
import { compile, offsetRef, rewriteRefs } from './parser.mjs';
import { compareForSort } from './functions/array.mjs';
import { rawOf } from './input.mjs';
import { detectSeries } from './series.mjs';
import { SheetError, lineIndex } from './spans.mjs';
import { toDelimited } from './csv.mjs';

/** 插入刪除之後，照列（欄）記的東西跟著移位；被刪掉的拿掉。 */
function shiftMap(map, at, count) {
  const out = new Map();
  for (const [k, v] of map) if (k < at) out.set(k, v); else if (count > 0 || k >= at - count) out.set(k + count, v);
  return out;
}
const shiftSet = (set, at, count) => new Set(shiftMap(new Map([...set].map((k) => [k, 1])), at, count).keys());
const isFormula = (raw) => typeof raw === 'string' && raw[0] === '=' && raw.length > 1;

/** 複製算式到別的位置：相對參照跟著移動。寫法有錯的算式原樣複製。 */
export function shiftFormula(raw, dr, dc) {
  try { return rewriteRefs(compile(raw), (r) => offsetRef(r, dr, dc)); } catch { return raw; }
}
/** 列欄對調時，相對參照的方向也要對調：往左兩格變成往上兩格。 */
function turnFormula(raw, from, to) {
  try {
    return rewriteRefs(compile(raw), (r) => {
      if (r.kind !== 'cell' && r.kind !== 'range') return r;
      const [ar, ac] = r.abs, turn = (row, col) => [ar ? row : to.row + col - from.col, ac ? col : to.col + row - from.row], [ra, ca] = turn(r.r1, r.c1), [rb, cb] = turn(r.r2, r.c2);
      const next = { ...r, r1: Math.min(ra, rb), c1: Math.min(ca, cb), r2: Math.max(ra, rb), c2: Math.max(ca, cb) };
      return next.r1 < 0 || next.c1 < 0 ? null : next;
    });
  } catch { return raw; }
}

export const editMethods = {
  /** 會改變位置的動作都包在這裡：先收起展開的結果，改完再重新登記關係。 */
  restructure(fn) {
    const { graph } = this.book;
    graph.fold();
    const out = fn();
    graph.rebuild();
    return out;
  },

  // ── 插入、刪除 ──
  /** 在第 at 列（從 1 開始）上面插入 count 列。like：格式要跟哪一列一樣，預設跟上面那列；緊接標題列時跟下面那列。 */
  insertRows(at, count = 1, options = {}) { return this.insertLines('row', lineIndex(at, 'row'), count, options); },
  /** 在 at 欄（'C' 或 3）左邊插入 count 欄。 */
  insertCols(at, count = 1, options = {}) { return this.insertLines('col', lineIndex(at, 'col'), count, options); },
  deleteRows(at, count = 1) { return this.deleteLines('row', lineIndex(at, 'row'), count); },
  deleteCols(at, count = 1) { return this.deleteLines('col', lineIndex(at, 'col'), count); },

  insertLines(axis, at, count, { like } = {}) {
    const byRow = axis === 'row', max = byRow ? MAX_ROWS : MAX_COLS, used = byRow ? this.lines.length : this.wide;
    count = Math.trunc(count);
    if (!(count >= 1)) return this;
    if (Math.max(used, at) + count > max) throw new SheetError(`插入之後會超出表格的最大範圍（${max} ${byRow ? '列' : '欄'}）。`);
    const frozen = byRow ? this.frozen.rows : this.frozen.cols;
    const model = like !== undefined ? lineIndex(like, axis) : at > Math.max(frozen, 0) || (at > 0 && !frozen && at > 1) ? at - 1 : at;
    this.restructure(() => {
      const looks = this.lineLooks(axis, model);
      this.shiftLines(axis, at, count);
      for (const [other, id] of looks) for (let i = 0; i < count; i++) if (byRow) this.reach(at + i, other).style = id; else this.reach(other, at + i).style = id;
      const styles = byRow ? this.rowStyles : this.colStyles, sizes = byRow ? this.heights : this.widths, source = model >= at ? model + count : model;
      for (const map of [styles, sizes]) if (map.has(source)) for (let i = 0; i < count; i++) map.set(at + i, map.get(source));
      if (byRow) this.rows = Math.min(max, this.rows + count); else this.cols = Math.min(max, this.cols + count);
      if (at < frozen) { if (byRow) this.frozen.rows += count; else this.frozen.cols += count; }
    });
    return this;
  },
  /** 某一列（欄）每一格的樣式，新插入的要長一樣。 */
  lineLooks(axis, index) {
    const out = [];
    if (axis === 'row') (this.lines[index] || []).forEach((cell, c) => { if (cell && cell.style !== null) out.push([c, cell.style]); });
    else this.lines.forEach((line, r) => { const cell = line?.[index]; if (cell && cell.style !== null) out.push([r, cell.style]); });
    return out;
  },
  deleteLines(axis, at, count) {
    const byRow = axis === 'row', size = byRow ? this.rows : this.cols;
    count = Math.min(Math.trunc(count), size - at);
    if (!(count >= 1)) return this;
    if (count >= size) throw new SheetError(`至少要留一${byRow ? '列' : '欄'}。`);
    this.restructure(() => {
      this.shiftLines(axis, at, -count);
      if (byRow) this.rows = size - count; else this.cols = size - count;
      const frozen = byRow ? this.frozen.rows : this.frozen.cols, left = frozen - Math.max(0, Math.min(frozen, at + count) - at);
      if (byRow) this.frozen.rows = left; else this.frozen.cols = left;
    });
    return this;
  },
  /** count > 0 在 at 前面空出位置；count < 0 從 at 開始拿掉。儲存格、參照、合併、規則、大小全部一起移。 */
  shiftLines(axis, at, count) {
    const byRow = axis === 'row', move = (r) => shiftRange(r, axis, at, count), cut = (list) => (count > 0 ? [...list.slice(0, at), ...new Array(count).fill(undefined), ...list.slice(at)] : [...list.slice(0, at), ...list.slice(at - count)]);
    if (count < 0) this.anchorZones(axis, at, -count);
    this.book.rewrite((r) => (r.at === this ? move(r) : r));
    if (byRow) { if (this.lines.length > at) this.lines = cut(this.lines); } else { this.lines = this.lines.map((line) => (line && line.length > at ? cut(line) : line)); this.wide = Math.max(0, this.wide > at ? Math.max(at, this.wide + count) : this.wide); }
    this.lines.forEach((line, r) => { if (line) for (let c = 0; c < line.length; c++) if (line[c]) { line[c].row = r; line[c].col = c; } });
    this.merges = this.merges.map(move).filter((m) => m && (m.r1 !== m.r2 || m.c1 !== m.c2));
    this.shiftZones(move);
    if (byRow) { this.rowStyles = shiftMap(this.rowStyles, at, count); this.heights = shiftMap(this.heights, at, count); this.hiddenRows = shiftSet(this.hiddenRows, at, count); } else { this.colStyles = shiftMap(this.colStyles, at, count); this.widths = shiftMap(this.widths, at, count); this.hiddenCols = shiftSet(this.hiddenCols, at, count); }
    if (this.filtering) {
      const box = move(this.filtering.box);
      this.filtering = box && { box, cols: byRow ? this.filtering.cols : shiftMap(this.filtering.cols, at, count) };
      this.filtered = !box ? new Set() : byRow ? shiftSet(this.filtered, at, count) : this.filtered;
    }
  },

  // ── 排序 ──
  /**
   * 依照幾個欄位排序：sort('A2:D50', [{ col:'C', desc:true }, 'A'])。header 是 true 就跳過第一列。
   * 篩選中只排看得到的列。空白永遠在最後。算式的相對參照會跟著走。
   */
  sort(range, keys, { header = false } = {}) {
    const b = this.clip(range), list = (Array.isArray(keys) ? keys : [keys]).map((k) => (typeof k === 'string' || typeof k === 'number' ? { col: String(k).replace(/^-/, ''), desc: String(k)[0] === '-' } : k)).map((k) => ({ col: lineIndex(k.col, 'col'), dir: k.desc ? -1 : 1 }));
    if (!list.length) throw new SheetError('要選一個排序的欄位。');
    if (list.some((k) => k.col < b.c1 || k.col > b.c2)) throw new SheetError('排序的欄位要在選取的範圍裡。');
    if (header) b.r1++;
    const data = this.bounds();
    b.r2 = Math.min(b.r2, data ? data.r2 : 0);
    if (b.r2 <= b.r1) return this;
    if (this.mergedIn(b.r1, b.c1, b.r2, b.c2)) throw new SheetError('範圍裡有合併儲存格，沒辦法排序。先取消合併再試。');
    const rows = [];
    for (let r = b.r1; r <= b.r2; r++) if (!this.isHidden(r, 'filter')) rows.push(r);
    for (const r of rows) for (let c = b.c1; c <= b.c2; c++) { const cell = this.peek(r, c); if (cell && (cell.from || cell.area)) throw new SheetError(`範圍裡有自動展開的結果（${cell.from ? cell.from.name : cell.name}），沒辦法排序。可以在算式外面加 SORT，或先貼成值。`); }
    const value = (r, c) => this.peek(r, c)?.value ?? null;
    const order = rows.slice().sort((x, y) => { for (const k of list) { const d = compareForSort(value(x, k.col), value(y, k.col), k.dir); if (d) return d; } return x - y; });
    if (order.every((r, i) => r === rows[i])) return this;
    return this.restructure(() => {
      const taken = order.map((r) => Array.from({ length: b.c2 - b.c1 + 1 }, (_, i) => this.peek(r, b.c1 + i)));
      rows.forEach((target, i) => taken[i].forEach((cell, k) => this.place(cell, target, b.c1 + k, order[i])));
      return this;
    });
  },
  /** 把一格放到新的位置（給排序用），算式照移動的距離調整。 */
  place(cell, row, col, fromRow) {
    (this.lines[row] ??= [])[col] = cell;
    if (!cell) return;
    cell.row = row; cell.col = col;
    if (cell.code && row !== fromRow) this.setContent(cell, shiftFormula(cell.raw, row - fromRow, 0));
  },
  /** 第一列看起來像不像標題：每格都是文字，而且下面有不是文字的，或字體比較粗。 */
  guessHeader(range) {
    const b = this.clip(range);
    if (b.r2 <= b.r1) return false;
    this.book.recalc();
    let differs = false;
    for (let c = b.c1; c <= b.c2; c++) {
      const top = this.peek(b.r1, c)?.value ?? null, next = this.peek(b.r1 + 1, c)?.value ?? null;
      if (top === null) continue;
      if (typeof top !== 'string') return false;
      if ((next !== null && typeof next !== 'string') || (this.styleAt(b.r1, c).b && !this.styleAt(b.r1 + 1, c).b)) differs = true;
    }
    return differs;
  },

  // ── 複製、貼上、搬移 ──
  /** 複製一塊 → 可以存進剪貼簿的資料；text 是給其他軟體貼的 TSV。 */
  copy(range) {
    const b = this.clip(range), rows = b.r2 - b.r1 + 1, cols = b.c2 - b.c1 + 1;
    this.book.recalc();
    const cells = this.grid(b, (r, c) => {
      const cell = this.peek(r, c), style = this.styleAt(r, c), out = {};
      if (cell && cell.raw !== null) out.raw = cell.raw;
      if (cell && cell.value !== null) out.value = rawOf(cell.value);
      if (Object.keys(style).length) out.style = style;
      if (cell?.link) out.link = cell.link;
      if (cell?.note) out.note = cell.note;
      return out;
    });
    const merges = this.merges.filter((m) => contains(b, m)).map((m) => ({ r1: m.r1 - b.r1, c1: m.c1 - b.c1, r2: m.r2 - b.r1, c2: m.c2 - b.c1 }));
    return { type: 'chizu-cells', from: { sheet: this.name, row: b.r1, col: b.c1 }, rows, cols, cells, merges, text: toDelimited(this.texts(b), '\t') };
  },
  /**
   * 貼上 copy() 的結果。where 是左上角或一塊範圍（剛好是整數倍就重複貼滿）。
   * only：all 全部、values 只貼值、formulas 只貼內容、formats 只貼格式。回傳貼到的範圍。
   */
  paste(where, clip, { only = 'all', transpose = false, skipBlank = false } = {}) {
    if (!clip?.cells) throw new SheetError('剪貼簿裡沒有儲存格。');
    const b = this.target(where), rows = transpose ? clip.cols : clip.rows, cols = transpose ? clip.rows : clip.cols;
    const tall = b.r2 - b.r1 + 1, wide = b.c2 - b.c1 + 1, timesR = tall % rows === 0 ? tall / rows : 1, timesC = wide % cols === 0 ? wide / cols : 1;
    const box = { r1: b.r1, c1: b.c1, r2: b.r1 + rows * timesR - 1, c2: b.c1 + cols * timesC - 1 };
    if (box.r2 >= MAX_ROWS || box.c2 >= MAX_COLS) throw new SheetError('貼上的內容超出表格的最大範圍了。');
    const withLooks = only === 'all' || only === 'formats', withData = only !== 'formats';
    if (withData && this.merges.some((m) => overlaps(m, box) && !contains(box, m))) throw new SheetError('貼上的位置蓋到合併儲存格的一部分。先取消合併再貼。');
    if (only === 'all') this.unmerge(box);
    for (let i = 0; i < timesR; i++) for (let j = 0; j < timesC; j++) this.pasteOnce(b.r1 + i * rows, b.c1 + j * cols, clip, { only, transpose, skipBlank, withLooks, withData });
    this.fit(box.r2 + 1, box.c2 + 1);
    return rangeName(box);
  },
  pasteOnce(top, left, clip, { only, transpose, skipBlank, withLooks, withData }) {
    const local = clip.from.sheet, moved = (raw, from, to) => (transpose ? turnFormula(raw, from, to) : shiftFormula(raw, to.row - from.row, to.col - from.col));
    clip.cells.forEach((line, r) => line.forEach((cell, c) => {
      const row = top + (transpose ? c : r), col = left + (transpose ? r : c), blank = cell.raw === undefined;
      if (skipBlank && blank && !cell.style) return;
      if (withData && !(skipBlank && blank)) {
        const raw = only === 'values' || (blank && cell.value !== undefined && !isFormula(cell.raw)) ? cell.value ?? null : cell.raw ?? null;
        this.write(row, col, isFormula(raw) ? moved(raw, { row: clip.from.row + r, col: clip.from.col + c }, { row, col }) : raw);
      }
      if (withLooks) this.setStyleId(row, col, cell.style ? this.styles.add(cell.style) : this.rowStyles.has(row) || this.colStyles.has(col) ? this.styles.add({}) : null);
      if (only === 'all') { this.setLink({ row, col }, cell.link || null); this.setNote({ row, col }, cell.note || null); }
    }));
    if (only === 'all' && local !== undefined) for (const m of clip.merges || []) this.merges.push(transpose ? { r1: top + m.c1, c1: left + m.r1, r2: top + m.c2, c2: left + m.r2 } : { r1: top + m.r1, c1: left + m.c1, r2: top + m.r2, c2: left + m.c2 });
  },
  /** 貼上二維文字（從 Excel、網頁或 CSV 來的），每格照打字的規則判斷。回傳貼到的範圍。 */
  pasteTable(where, rows) {
    const { row, col } = this.at(where);
    if (!rows.length) return null;
    this.setMany({ row, col }, rows);
    return rangeName({ r1: row, c1: col, r2: row + rows.length - 1, c2: col + Math.max(1, ...rows.map((l) => l.length)) - 1 });
  },
  /** 剪下貼上：指到這幾格的算式會跟著指到新位置，指到目的地的就用搬過去的內容。to 是新的左上角，sheet 可以是同一本的另一張表。 */
  move(range, to, { sheet = this } = {}) {
    const b = this.clip(range), target = this.book.sheet(sheet), p = this.at(to), dr = p.row - b.r1, dc = p.col - b.c1;
    const dest = { r1: b.r1 + dr, c1: b.c1 + dc, r2: b.r2 + dr, c2: b.c2 + dc };
    if (target === this && !dr && !dc) return rangeName(dest);
    if (dest.r2 >= MAX_ROWS || dest.c2 >= MAX_COLS) throw new SheetError('搬過去會超出表格的最大範圍。');
    if (this.merges.some((m) => overlaps(m, b) && !contains(b, m)) || target.merges.some((m) => overlaps(m, dest) && !contains(dest, m) && !(target === this && contains(b, m)))) throw new SheetError('只搬到合併儲存格的一部分。先取消合併再試。');
    this.restructure(() => {
      const inside = (cell) => cell.sheet === this && inRange(b, cell.row, cell.col);
      this.book.sheets.forEach((s) => s.eachCell((cell) => {
        if (!cell.code) return;
        const goes = inside(cell);
        this.setContent(cell, rewriteRefs(cell.code, (r) => {
          if (r.at === this && contains(b, r)) return { ...r, r1: r.r1 + dr, r2: r.r2 + dr, c1: r.c1 + dc, c2: r.c2 + dc, sheet: r.sheet === null ? (goes || target === this ? null : target.name) : target.name };
          return goes && r.sheet === null && target !== this ? { ...r, sheet: this.name } : r;
        }));
      }));
      const cells = [], { styles } = this;
      for (let r = b.r1; r <= b.r2; r++) { const line = []; for (let c = b.c1; c <= b.c2; c++) { line.push(this.peek(r, c)); this.drop(r, c); } cells.push(line); }
      const merges = this.merges.filter((m) => contains(b, m));
      this.merges = this.merges.filter((m) => !contains(b, m));
      target.merges = target.merges.filter((m) => !contains(dest, m));
      cells.forEach((line, r) => line.forEach((cell, c) => {
        target.drop(dest.r1 + r, dest.c1 + c);
        if (!cell) return;
        const next = target.reach(dest.r1 + r, dest.c1 + c);
        Object.assign(next, { style: cell.style === null ? null : target.styles.add(styles.get(cell.style)), link: cell.link, note: cell.note });
        if (cell.raw !== null) target.setContent(next, cell.raw);
        if (next.idle) target.drop(next.row, next.col);
      }));
      target.merges.push(...merges.map((m) => ({ r1: m.r1 + dr, c1: m.c1 + dc, r2: m.r2 + dr, c2: m.c2 + dc })));
      target.fit(dest.r2 + 1, dest.c2 + 1);
    });
    return rangeName(dest);
  },

  // ── 填滿 ──
  /**
   * 往一個方向拉滿：fill('A1:A2', 'A1:A10')。to 要包含原本的範圍。
   * mode：auto 猜規律、copy 只重複、formats 只套格式、values 只填內容。
   */
  fill(from, to, { mode = 'auto' } = {}) {
    const a = this.clip(from), b = this.target(to);
    if (!contains(b, a)) throw new SheetError('填滿的範圍要包含原本選取的格子。');
    const down = b.r1 !== a.r1 || b.r2 !== a.r2, across = b.c1 !== a.c1 || b.c2 !== a.c2;
    if (down && across) { this.fill(a, { ...a, r1: b.r1, r2: b.r2 }, { mode }); return this.fill({ ...a, r1: b.r1, r2: b.r2 }, b, { mode }); }
    if (!down && !across) return rangeName(b);
    if (this.merges.some((m) => overlaps(m, b))) throw new SheetError('範圍裡有合併儲存格，沒辦法填滿。先取消合併再試。');
    this.book.recalc();
    const size = down ? a.r2 - a.r1 + 1 : a.c2 - a.c1 + 1, start = down ? a.r1 : a.c1, lines = down ? [a.c1, a.c2] : [a.r1, a.r2], ends = down ? [b.r1, b.r2] : [b.c1, b.c2];
    for (let other = lines[0]; other <= lines[1]; other++) {
      const pos = (i) => (down ? [i, other] : [other, i]);
      const source = Array.from({ length: size }, (_, k) => { const [r, c] = pos(start + k), cell = this.peek(r, c); return { raw: cell?.raw ?? null, value: cell?.code ? null : cell?.raw === null ? null : cell?.value ?? null, style: this.styleId(r, c) }; });
      const next = mode === 'auto' && source.every((s) => !isFormula(s.raw) && !(s.value instanceof CalcError)) ? detectSeries(source.map((s) => s.value)) : null;
      const step = (i) => {
        const k = i - start, src = source[((k % size) + size) % size], [r, c] = pos(i);
        if (mode !== 'formats') this.write(r, c, isFormula(src.raw) ? shiftFormula(src.raw, down ? k - (((k % size) + size) % size) : 0, down ? 0 : k - (((k % size) + size) % size)) : next ? rawOf(next(k)) : src.raw);
        if (mode !== 'values') this.setStyleId(r, c, src.style);
      };
      for (let i = start - 1; i >= ends[0]; i--) step(i);
      for (let i = start + size; i <= ends[1]; i++) step(i);
    }
    return rangeName(b);
  },

  // ── 合併、清除、連結、註記 ──
  /** 合併；只留左上角（那格是空的就留第一個有內容的）。回傳清掉了幾格有內容的。 */
  merge(range) {
    const b = this.target(range);
    if (b.r1 === b.r2 && b.c1 === b.c2) return 0;
    if (this.merges.some((m) => overlaps(m, b) && !contains(b, m))) throw new SheetError('這裡和另一個合併儲存格重疊了。先取消那一個再合併。');
    if (this.filtering && b.r2 > b.r1 && overlaps(this.filtering.box, b)) throw new SheetError('篩選範圍裡不能跨列合併，不然會篩錯。先清除篩選。');
    this.merges = this.merges.filter((m) => !contains(b, m));
    const filled = [];
    for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) { const cell = this.peek(r, c); if (cell && cell.raw !== null) filled.push(cell); }
    const [keep] = filled;
    if (keep && (keep.row !== b.r1 || keep.col !== b.c1)) this.write(b.r1, b.c1, isFormula(keep.raw) ? shiftFormula(keep.raw, b.r1 - keep.row, b.c1 - keep.col) : keep.raw);
    for (const cell of filled) if (cell.row !== b.r1 || cell.col !== b.c1) this.write(cell.row, cell.col, null);
    this.merges.push({ r1: b.r1, c1: b.c1, r2: b.r2, c2: b.c2 });
    this.merges.sort((x, y) => x.r1 - y.r1 || x.c1 - y.c1);
    this.book.graph.retrySpills(this);
    return Math.max(0, filled.length - 1);
  },
  unmerge(range) {
    const b = this.clip(range), before = this.merges.length;
    this.merges = this.merges.filter((m) => !overlaps(m, b));
    if (this.merges.length !== before) this.book.graph.retrySpills(this);
    return before - this.merges.length;
  },
  /** what：values 內容、formats 格式、all 全部（含連結與註記）。 */
  clear(range, what = 'values') {
    const b = this.box(range), looks = what !== 'values', whole = b.r2 === MAX_ROWS - 1 ? this.colStyles : b.c2 === MAX_COLS - 1 ? this.rowStyles : null;
    if (whole && looks) for (const k of [...whole.keys()]) if (whole === this.colStyles ? k >= b.c1 && k <= b.c2 : k >= b.r1 && k <= b.r2) whole.delete(k);
    // 整欄整列有格式時，空白的格子也要一格一格蓋掉
    const lined = looks && (this.rowStyles.size || this.colStyles.size), end = lined ? this.clip(b) : { r2: Math.min(b.r2, this.lines.length - 1), c2: Math.min(b.c2, this.wide - 1) };
    for (let r = b.r1; r <= end.r2; r++) for (let c = b.c1; c <= end.c2; c++) {
      const cell = this.peek(r, c);
      if (cell && what !== 'formats' && cell.raw !== null) this.write(r, c, null);
      const now = what === 'all' && this.peek(r, c);
      if (now) { now.link = null; now.note = null; }
      if (looks) this.setStyleId(r, c, this.rowStyles.has(r) || this.colStyles.has(c) ? this.styles.add({}) : null);
    }
    if (what === 'all') this.unmerge(b);
    return this;
  },
  setLink(ref, url) { return this.setExtra(ref, 'link', url); },
  setNote(ref, text) { return this.setExtra(ref, 'note', text); },
  setExtra(ref, key, value) {
    const { row, col } = this.at(ref), cell = value ? this.reach(row, col) : this.peek(row, col);
    if (cell) { cell[key] = value || null; if (cell.idle) this.drop(row, col); }
    return this;
  },
  /** 把算式換成目前的結果。 */
  freezeValues(range) {
    this.book.recalc();
    const b = this.clip(range), values = this.grid(b, (r, c) => rawOf(this.peek(r, c)?.value ?? null));
    const live = this.grid(b, (r, c) => { const cell = this.peek(r, c); return !!cell && !!(cell.code || cell.from); }); // 先記下來：蓋掉左上角時，展開的格子會跟著消失
    values.forEach((line, r) => line.forEach((raw, c) => { if (live[r][c]) this.write(b.r1 + r, b.c1 + c, raw); }));
    return this;
  }
};
