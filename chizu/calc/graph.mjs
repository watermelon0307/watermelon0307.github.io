// 試算表的計算核心：記住誰用到誰、改了哪些要重算、照什麼順序算、循環參照，以及動態陣列的展開。
//
// 改內容時只標記「要重算」，等到有人要看結果才一次算完，所以連續改一千格也只算一次。
// 計算順序：先把看得到的參照排進堆疊；OFFSET、INDIRECT 這種算到一半才知道要用哪一格的，會先停下來去算那一格再回來。
import { CalcError, Grid, Lambda } from './values.mjs';
import { MAX_COLS, MAX_ROWS, cellName, quoteSheet } from './refs.mjs';
import { evaluate, readNow, zoneOf } from './formula.mjs';

const CLEAN = 0, DIRTY = 1, BUSY = 2;
const MAX_TURNS = 30;       // 展開的結果又影響自己時，同一格最多重算幾次就當成循環
const WIDE = 64;            // 比這更寬的範圍不逐欄登記

/** 一格。from 有值代表內容是別格展開過來的；area 是自己展開的大小。 */
export class Cell {
  constructor(sheet, row, col) {
    this.sheet = sheet; this.row = row; this.col = col;
    this.raw = null; this.value = null; this.code = null; this.style = null;
    this.state = CLEAN; this.lazy = false; this.strict = false;
    this.from = null; this.area = null; this.link = null; this.note = null;
    this.run = 0; this.turns = 0;
  }
  get name() { return cellName(this.row, this.col); }
  /** 沒有任何要留著的東西，可以整格拿掉。 */
  get idle() { return this.raw === null && this.style === null && this.from === null && !this.link && !this.note; }
}

/** 直接讀工作表的範圍，不複製資料。整欄、整列只看到有資料的地方為止。 */
export class RangeGrid extends Grid {
  constructor(sheet, r1, c1, r2, c2, extent) {
    super([]);
    this.lines = sheet.lines; this.r1 = r1; this.c1 = c1;
    const openRows = r2 === MAX_ROWS - 1, openCols = c2 === MAX_COLS - 1;
    this.rows = openRows ? Math.max(1, extent.rows - r1) : r2 - r1 + 1;
    this.cols = openCols ? Math.max(1, extent.cols - c1) : c2 - c1 + 1;
    this.hiddenBlank = (r2 - r1 + 1) * (c2 - c1 + 1) - this.rows * this.cols;
    this.ref = { sheet, r1, c1, r2, c2 };
  }
  at(r, c) {
    if (r >= this.rows || c >= this.cols) return null;
    const line = this.lines[this.r1 + r], cell = line && line[this.c1 + c];
    return cell ? cell.value : null;
  }
  eachNumber(fn, from = 0) {
    const { lines, r1, c1 } = this, lastRow = Math.min(r1 + this.rows, lines.length), lastCol = c1 + this.cols;
    for (let r = r1 + from; r < lastRow; r++) {
      const line = lines[r];
      if (!line) continue;
      for (let c = c1, end = Math.min(lastCol, line.length); c < end; c++) {
        const cell = line[c];
        if (!cell) continue;
        const v = cell.value;
        if (typeof v === 'number') fn(v);
        else if (v !== null && typeof v === 'object') { if (v instanceof CalcError) throw v; fn(v); }
      }
    }
  }

  /**
   * SUM(A$1:A9) 這種往下拉的累計：上一列已經加過的不用重加，一萬列才不會加五千萬次。
   * 只有一欄、而且這一輪算過同樣開頭的才接著算，其他情況回 null。
   */
  resume(kind, start, step) {
    const { sheet, r1, c1, c2 } = this.ref;
    if (c1 !== c2) return null;
    const { lookups } = sheet.book.graph, key = `${kind}|${sheet.id}|${c1}|${r1}`;
    let hit = lookups.get(key);
    if (!hit) lookups.set(key, (hit = { rows: 0, state: start }));
    if (hit.rows > this.rows) return null;
    hit.state = step(hit.state, (fn) => this.eachNumber(fn, hit.rows));
    hit.rows = this.rows;
    return hit.state;
  }
}

/** 用到的格子還沒算好：帶著清單丟出去，算完那幾格再重來。 */
class Pending { constructor(cells) { this.pending = cells; } }

/** 誰用到「包含某一格的範圍」。依高度分層，每層切成等高的區塊，一個範圍最多佔兩塊，查詢時只看自己那一塊。 */
class RangeIndex {
  constructor() { this.nodes = new Map(); this.columns = []; this.wide = new Set(); }
  static key(r) { return `${r.r1},${r.c1},${r.r2},${r.c2}`; }
  static level(r) { const h = r.r2 - r.r1 + 1; let k = 0; while (4 ** k < h) k++; return k; }
  add(r, cell) {
    const key = RangeIndex.key(r);
    let node = this.nodes.get(key);
    if (!node) { node = { r1: r.r1, c1: r.c1, r2: r.r2, c2: r.c2, users: new Set(), epoch: -1 }; this.nodes.set(key, node); this.place(node, true); }
    node.users.add(cell);
  }
  remove(r, cell) {
    const key = RangeIndex.key(r), node = this.nodes.get(key);
    if (!node) return;
    node.users.delete(cell);
    if (!node.users.size) { this.nodes.delete(key); this.place(node, false); }
  }
  place(node, on) {
    if (node.c2 - node.c1 >= WIDE) { if (on) this.wide.add(node); else this.wide.delete(node); return; }
    const k = RangeIndex.level(node), size = 4 ** k, a = Math.floor(node.r1 / size), b = Math.floor(node.r2 / size);
    for (let c = node.c1; c <= node.c2; c++) {
      const levels = (this.columns[c] ??= []), blocks = (levels[k] ??= new Map());
      for (let i = a; i <= b; i++) {
        if (on) { const set = blocks.get(i); if (set) set.add(node); else blocks.set(i, new Set([node])); } else blocks.get(i)?.delete(node);
      }
    }
  }
  hit(row, col, fn) {
    const levels = this.columns[col];
    if (levels) for (let k = 0; k < levels.length; k++) {
      const set = levels[k]?.get(Math.floor(row / 4 ** k));
      if (set) for (const node of set) if (row >= node.r1 && row <= node.r2) fn(node);
    }
    for (const node of this.wide) if (row >= node.r1 && row <= node.r2 && col >= node.c1 && col <= node.c2) fn(node);
  }
}

/** 每張工作表各有一份：單格的使用者、範圍的使用者，以及「這一欄從上面算到哪裡都乾淨」。 */
export class Links {
  constructor() { this.reset(); }
  reset() { this.cells = new Map(); this.ranges = new RangeIndex(); this.dirty = []; this.cleanTo = []; this.ghosts = 0; }
}
const slot = (row, col) => row * MAX_COLS + col;

export class Graph {
  constructor(book) {
    this.book = book; this.queue = []; this.volatile = new Set(); this.anchors = new Set();
    this.epoch = 0; this.version = 0; this.run = 0; this.stale = false; this.changes = new Set(); this.lookups = new Map(); this.extent = null;
    this.ctx = new SheetContext(this);
  }

  // ── 建立關係 ──
  /** 這格的算式用到哪些參照；用了名稱就連名稱背後的一起算。 */
  refsOf(code, seen = null) {
    if (!code.names.length) return code.refs;
    const out = [...code.refs];
    for (const name of code.names) {
      const named = this.book.nameCode(name);
      if (!named || seen?.has(named)) continue;
      out.push(...this.refsOf(named, (seen || new Set()).add(named)));
    }
    return out;
  }
  link(cell) {
    for (const ref of this.refsOf(cell.code)) {
      const sheet = (ref.at = ref.sheet === null ? cell.sheet : this.book.find(ref.sheet));
      if (!sheet) continue;
      if (ref.kind !== 'cell') { sheet.links.ranges.add(ref, cell); continue; }
      const key = slot(ref.r1, ref.c1), old = sheet.links.cells.get(key);
      if (!old) sheet.links.cells.set(key, cell); else if (old instanceof Set) old.add(cell); else if (old !== cell) sheet.links.cells.set(key, new Set([old, cell]));
    }
    if (cell.code.volatile) this.volatile.add(cell);
  }
  unlink(cell) {
    for (const ref of this.refsOf(cell.code)) {
      const sheet = ref.at;
      if (!sheet) continue;
      if (ref.kind !== 'cell') { sheet.links.ranges.remove(ref, cell); continue; }
      const key = slot(ref.r1, ref.c1), old = sheet.links.cells.get(key);
      if (old instanceof Set) old.delete(cell); else if (old === cell) sheet.links.cells.delete(key);
    }
    this.volatile.delete(cell);
  }

  /** 插入刪除列、改名稱這種大改動之後：重新登記所有關係，全部重算。 */
  rebuild() {
    this.queue = []; this.volatile.clear(); this.anchors.clear(); this.epoch++; this.version++;
    for (const sheet of this.book.sheets) sheet.links.reset();
    for (const sheet of this.book.sheets) sheet.eachCell((cell) => { cell.state = CLEAN; cell.lazy = false; if (cell.code) this.link(cell); });
    for (const sheet of this.book.sheets) sheet.eachCell((cell) => { if (cell.code) this.soil(cell); });
    this.stale = true;
  }

  // ── 標記要重算的格子 ──
  soil(cell) {
    if (cell.state === BUSY) cell.strict = true; // 排隊時才變的，等一下讀範圍要再確認一次
    if (cell.state !== CLEAN || (cell.run === this.run && cell.turns > MAX_TURNS)) return false;
    cell.state = DIRTY;
    this.queue.push(cell); this.stale = true;
    this.count(cell.sheet.links, cell.row, cell.col, 1);
    return true;
  }
  count(links, row, col, by) {
    links.dirty[col] = (links.dirty[col] || 0) + by;
    if (by > 0 && !(links.cleanTo[col] <= row)) links.cleanTo[col] = row;
  }
  clean(cell) {
    if (cell.state !== CLEAN) this.count(cell.sheet.links, cell.row, cell.col, -1);
    cell.state = CLEAN;
  }
  /** 這一格的內容變了：直接、間接用到它的算式都要重算。 */
  touch(sheet, row, col) {
    const todo = [sheet, row, col];
    const mark = (cell) => {
      if (!this.soil(cell)) return;
      todo.push(cell.sheet, cell.row, cell.col);
      if (cell.area) this.eachGhost(cell, (g) => todo.push(g.sheet, g.row, g.col));
    };
    while (todo.length) {
      const c = todo.pop(), r = todo.pop(), { links } = todo.pop(), users = links.cells.get(slot(r, c));
      if (users) { if (users instanceof Set) users.forEach(mark); else mark(users); }
      links.ranges.hit(r, c, (node) => { if (node.epoch === this.epoch) return; node.epoch = this.epoch; node.users.forEach(mark); });
    }
  }
  /** 把一格算式標成要重算，連同用到它的。 */
  refresh(cell) {
    if (cell.state === CLEAN) { this.soil(cell); this.touch(cell.sheet, cell.row, cell.col); if (cell.area) this.eachGhost(cell, (g) => this.touch(g.sheet, g.row, g.col)); }
  }
  refreshVolatile() { for (const cell of this.volatile) this.refresh(cell); }

  /** 一格換了內容（raw、code 已經改好）。 */
  put(cell) {
    this.epoch++; this.version++;
    this.extent = null;
    if (cell.code) { this.link(cell); this.soil(cell); } else this.clean(cell);
    this.touch(cell.sheet, cell.row, cell.col);
    // 展開被擋住的算式，等擋住的東西拿掉就要再試一次
    for (const a of this.anchors) if (a !== cell && a.sheet === cell.sheet && inArea(a, cell.row, cell.col)) this.refresh(a);
    this.stale = true;
  }

  // ── 重算 ──
  recalc() {
    if (!this.stale) return 0;
    this.run++;
    this.refreshVolatile();
    let done = 0;
    while (this.queue.length) {
      const list = this.queue.sort(inOrder); // 固定的順序，循環參照每次才會標在同樣的格子
      this.queue = []; this.epoch++; this.lookups.clear(); this.extent = null;
      this.grew = false;
      for (const cell of list) if (cell.state === DIRTY) done += this.compute(cell);
      // OFFSET、INDIRECT 指到哪裡沒有登記，有新展開的格子就全部再看一次
      if (this.grew) for (const cell of this.volatile) if (cell.code.dynamic) this.refresh(cell);
    }
    this.lookups.clear();
    this.stale = false;
    if (done) this.version++;
    return done;
  }

  /** 從一格開始，把它需要的格子先算完。用自己的堆疊，一萬格連在一起也不會爆。 */
  compute(start) {
    const stack = [start], relaxed = [];
    let done = 0;
    while (stack.length) {
      const cell = stack[stack.length - 1];
      if (cell.state === CLEAN) { stack.pop(); continue; }
      if (cell.state === DIRTY) {
        cell.state = BUSY; cell.strict = cell.lazy;
        if (!cell.lazy && this.pushNeeds(cell, stack)) continue;
      }
      let value;
      try {
        this.ctx.here = cell;
        value = evaluate(cell.code, this.ctx);
      } catch (e) {
        if (!e.pending) throw e;
        this.waitFor(cell, e.pending, stack, relaxed);
        continue;
      }
      stack.pop();
      this.finish(cell, value);
      done++;
    }
    for (const cell of relaxed) cell.lazy = false;
    return done;
  }

  /** 把還沒算的參照放到堆疊上面。正在算的（BUSY）先跳過，真的用到時才算循環。 */
  pushNeeds(cell, stack) {
    const before = stack.length;
    const add = (other) => {
      if (!other) return;
      const owner = other.from || other;
      if (owner.state === DIRTY) stack.push(owner); else if (owner.state === BUSY) cell.strict = true;
    };
    for (const ref of this.refsOf(cell.code)) {
      if (!ref.at) continue;
      if (ref.kind === 'cell') add(ref.at.peek(ref.r1, ref.c1)); else this.scan(ref.at, ref, add);
    }
    return stack.length > before;
  }
  /** 找出範圍裡還沒算好的格子；整欄都乾淨就不用一格一格看。 */
  scan(sheet, { r1, c1, r2, c2 }, fn) {
    const { lines, links } = sheet, lastRow = Math.min(r2, lines.length - 1), lastCol = Math.min(c2, this.used().cols - 1);
    for (let c = c1; c <= lastCol; c++) {
      if (!links.dirty[c] && !links.ghosts) continue;
      let r = Math.max(r1, links.ghosts ? 0 : links.cleanTo[c] ?? 0);
      if (!links.ghosts && r === links.cleanTo[c]) { while (r < lines.length && (lines[r]?.[c]?.state ?? CLEAN) === CLEAN) r++; links.cleanTo[c] = r; }
      for (; r <= lastRow; r++) { const cell = lines[r]?.[c]; if (cell && (cell.from || cell).state !== CLEAN) fn(cell); }
    }
  }

  waitFor(cell, list, stack, relaxed) {
    const ready = list.filter((c) => c.state === DIRTY);
    if (ready.length) { stack.push(...ready.slice(0, 50000)); return; }
    const target = list[0], path = [];
    for (let i = stack.length - 1; i >= 0; i--) { if (stack[i].state === BUSY && !path.includes(stack[i])) path.push(stack[i]); if (stack[i] === target) break; }
    if (path.every((c) => c.lazy)) { this.breakCycle(path, stack); return; }
    // 照字面排的順序可能誤判（IF 沒走到的那一邊不算用到），改成真的用到才算，再試一次
    while (stack[stack.length - 1] !== target) stack.pop();
    for (const c of path) { if (!c.lazy) { c.lazy = true; relaxed.push(c); } c.state = DIRTY; }
  }
  breakCycle(path, stack) {
    const names = path.slice().reverse().map((c) => (c.sheet === path[path.length - 1].sheet ? '' : quoteSheet(c.sheet.name) + '!') + c.name);
    const shown = names.length > 6 ? [...names.slice(0, 5), '…', names[names.length - 1]] : names;
    const why = path.length === 1 ? `循環參照：${names[0]} 的算式用到自己。改成別的格子就會恢復。` : `循環參照：${shown.join(' → ')} → ${names[0]}，繞一圈又回到自己。改掉其中一格就會恢復。`;
    // 展開的結果蓋到自己要用的格子：只有展開的那一格算循環，收起來之後其他格子照樣算得出來
    const spilled = path.filter((c) => c.area && !c.area.blocked);
    const hit = spilled.length ? spilled : path, areas = hit.map((c) => c.area);
    for (const c of hit) if (c.area) this.retract(c); // 趁大家都還沒標成算好時一起收，才不會互相叫醒
    hit.forEach((c, i) => {
      this.finish(c, new CalcError('#CIRC!', why));
      if (areas[i]) { c.area = { ...areas[i], blocked: true }; this.anchors.add(c); } // 那塊地方之後有變動就再試一次
    });
    if (spilled.length) for (const c of path) if (c.state === BUSY) c.state = DIRTY;
    while (stack.length && stack[stack.length - 1].state === CLEAN) stack.pop();
  }

  /** 收下結果；好幾格的就展開。 */
  finish(cell, value) {
    if (cell.run !== this.run) { cell.run = this.run; cell.turns = 0; }
    if (++cell.turns > MAX_TURNS) value = new CalcError('#CIRC!', '展開出來的結果又影響到這個算式自己，算不完。換個位置放就好。');
    if (cell.area && !(value instanceof Grid)) this.retract(cell); // 要在標成算好之前收，不然會被自己收起來的格子又叫醒
    this.clean(cell);
    if (value instanceof Lambda) value = new CalcError('#CALC!', '這是一個 LAMBDA，後面要接括號和值才會計算，例如 LAMBDA(x, x*2)(21)。');
    if (value instanceof Grid) value = this.spread(cell, value);
    if (!same(cell.value, value)) { cell.value = value; this.changes.add(cell); }
  }

  // ── 動態陣列 ──
  eachGhost(anchor, fn) {
    if (anchor.area.blocked) return;
    const { lines } = anchor.sheet, { rows, cols } = anchor.area;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const g = lines[anchor.row + r]?.[anchor.col + c]; if (g && g.from === anchor) fn(g); }
  }
  spread(anchor, grid) {
    const { sheet, row, col } = anchor, { rows, cols } = grid;
    if (!rows || !cols) { if (anchor.area) this.retract(anchor); return new CalcError('#CALC!'); }
    const data = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => grid.at(r, c))); // 先抄一份，來源可能就在旁邊
    const why = this.obstacle(anchor, rows, cols);
    if (!why) this.evict(anchor, rows, cols);
    if (why || !anchor.area || anchor.area.blocked || anchor.area.rows > rows || anchor.area.cols > cols) this.retract(anchor);
    anchor.area = { rows, cols, blocked: !!why };
    this.anchors.add(anchor);
    if (why) return new CalcError('#SPILL!', why);
    const fresh = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (!r && !c) continue;
      const g = sheet.reach(row + r, col + c), v = data[r][c] ?? null;
      if (g.from !== anchor) { g.from = anchor; sheet.links.ghosts++; fresh.push(g); }
      if (!same(g.value, v)) { g.value = v; this.changes.add(g); }
    }
    sheet.fit(row + rows, col + cols);
    if (fresh.length) this.afterSpread(fresh);
    return data[0][0] ?? null;
  }
  /** 新冒出來的格子，先前算過的算式可能當成空白，要再算一次。 */
  afterSpread(cells) {
    this.extent = null; this.epoch++; this.grew = true;
    for (const g of cells) this.touch(g.sheet, g.row, g.col);
  }
  /** 合併儲存格變了：展開過的、被擋住的、因為展開而循環的，都再試一次。 */
  retrySpills(sheet) { sheet.eachCell((c) => { if (c.code && (c.area || (c.value instanceof CalcError && (c.value.code === '#CIRC!' || c.value.code === '#SPILL!')))) this.refresh(c); }); this.stale = true; }
  /** 搬動儲存格之前，先把展開的結果全部收起來；搬完重算會再展開。 */
  fold() { for (const a of [...this.anchors]) this.retract(a); }
  /** 收回展開的結果。 */
  retract(anchor) {
    if (!anchor.area) return;
    const list = [];
    this.eachGhost(anchor, (g) => list.push(g));
    anchor.area = null;
    this.anchors.delete(anchor);
    for (const g of list) { g.from = null; g.value = null; g.sheet.links.ghosts--; this.changes.add(g); if (g.idle) g.sheet.drop(g.row, g.col); }
    if (!list.length) return;
    this.afterSpread(list);
    for (const a of this.anchors) if (a.area.blocked && a.sheet === anchor.sheet && list.some((g) => inArea(a, g.row, g.col))) this.refresh(a);
  }
  /** 兩個展開搶同一塊時，上面（同一列就左邊）的優先；存檔再打開才會是同樣的結果。 */
  evict(anchor, rows, cols) {
    const { sheet, row, col } = anchor, others = new Set();
    for (let r = row; r < row + rows; r++) for (let c = col; c < col + cols; c++) { const from = sheet.peek(r, c)?.from; if (from && from !== anchor) others.add(from); }
    for (const a of others) { this.retract(a); this.refresh(a); }
  }
  obstacle(anchor, rows, cols) {
    const { sheet, row, col } = anchor;
    if (row + rows > MAX_ROWS || col + cols > MAX_COLS) return `結果有 ${rows} 列 ${cols} 欄，超出表格了。`;
    if (sheet.mergedIn(row, col, row + rows - 1, col + cols - 1)) return `結果有 ${rows} 列 ${cols} 欄，但那裡有合併儲存格。取消合併就會展開。`;
    for (let r = row; r < row + rows; r++) for (let c = col; c < col + cols; c++) {
      const g = sheet.peek(r, c);
      if (g && g !== anchor && (g.raw !== null || (g.from && g.from !== anchor && (g.from.row - row || g.from.col - col) < 0))) return `結果有 ${rows} 列 ${cols} 欄，但 ${cellName(r, c)} 已經有內容了。清空那一格就會展開。`;
    }
    return '';
  }

  /** 在某一格的位置上算東西，但不影響那一格（預覽、驗證用）。 */
  contextAt(sheet, row, col) { const ctx = new SheetContext(this); ctx.here = { sheet, row, col, strict: false }; return ctx; }

  /** 整本的使用範圍：A:A 這種整欄參照在每張表都一樣長，才能放在一起算。 */
  used() {
    if (!this.extent) {
      let rows = 1, cols = 1;
      for (const s of this.book.sheets) { const u = s.used; rows = Math.max(rows, u.rows); cols = Math.max(cols, u.cols); }
      this.extent = { rows, cols };
    }
    return this.extent;
  }
}

const inOrder = (a, b) => (a.sheet === b.sheet ? a.row - b.row || a.col - b.col : a.sheet.id - b.sheet.id);
const inArea = (a, row, col) => a.area && row >= a.row && row < a.row + a.area.rows && col >= a.col && col < a.col + a.area.cols;
const same = (a, b) => a === b || (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && a.constructor === b.constructor && (a instanceof CalcError ? a.code === b.code && a.why === b.why : a.serial !== undefined && a.serial === b.serial && a.kind === b.kind));

// ── 給公式用的環境 ──────────────────────────────────────────
const NO_SHEET = (name) => new CalcError('#REF!', `沒有叫「${name}」的工作表，可能改過名字或刪掉了。`);

export class SheetContext {
  constructor(graph) { this.graph = graph; this.book = graph.book; this.here = null; this.lenient = false; this.functions = null; }
  get isContext() { return true; }
  get zone() { return this.book.tz ?? zoneOf(this.book.now); }
  now() { return readNow(this.book.now, this.zone); }
  random() { return this.book.random(); }
  get sheetCount() { return this.book.sheets.length; }
  sheetNumber(sheet) { return this.book.sheets.indexOf(this.pick(sheet)) + 1; }

  pick(sheet) {
    if (sheet === null || sheet === undefined) return this.here.sheet;
    if (typeof sheet === 'object') return sheet;
    const s = this.book.find(sheet);
    if (!s) throw NO_SHEET(sheet);
    return s;
  }
  cell(ref) {
    const sheet = ref.at;
    if (!sheet) return NO_SHEET(ref.sheet);
    const line = sheet.lines[ref.r1], cell = line && line[ref.c1];
    if (!cell) return null;
    const owner = cell.from || cell;
    if (owner.state !== CLEAN) throw new Pending([owner]);
    return cell.value;
  }
  range(ref) {
    if (!ref.at) throw NO_SHEET(ref.sheet);
    if (this.here.strict) this.require(ref.at, ref);
    return new RangeGrid(ref.at, ref.r1, ref.c1, ref.r2, ref.c2, this.graph.used());
  }
  /** 算到一半才知道位置的範圍，要先確認裡面都算好了。 */
  area(where, r1, c1, r2, c2) {
    const sheet = this.pick(where), box = { r1, c1, r2, c2 };
    this.require(sheet, box);
    return new RangeGrid(sheet, r1, c1, r2, c2, this.graph.used());
  }
  require(sheet, box) {
    const wait = new Set();
    this.graph.scan(sheet, box, (cell) => wait.add(cell.from || cell));
    if (wait.size) throw new Pending([...wait]);
  }
  spill(ref) {
    const sheet = ref.at, anchor = sheet?.peek(ref.r1, ref.c1);
    if (anchor && anchor.state !== CLEAN) throw new Pending([anchor]);
    if (anchor?.value instanceof CalcError) throw anchor.value;
    if (!anchor?.area) throw new CalcError('#REF!', `${cellName(ref.r1, ref.c1)} 沒有展開的結果，不用加 #。`);
    return this.area(sheet, ref.r1, ref.c1, ref.r1 + anchor.area.rows - 1, ref.c1 + anchor.area.cols - 1);
  }
  /** 名稱（=單價*稅率）：名稱本身也是一個算式。 */
  name(text) {
    const code = this.book.nameCode(text);
    if (!code) return undefined;
    const v = evaluate(code, this);
    return v === null ? null : v;
  }
  formulaAt(ref) { const cell = this.pick(ref?.sheet).peek(ref.r1, ref.c1); return cell?.code ? cell.raw : null; }
  skipRow(ref, r, manual) { return this.pick(ref.sheet).hiddenNow(ref.r1 + r, manual ? 'any' : 'filter'); }
  isSubtotal(ref, r, c) { const fns = this.pick(ref.sheet).peek(ref.r1 + r, ref.c1 + c)?.code?.functions; return !!fns && (fns.includes('SUBTOTAL') || fns.includes('AGGREGATE')); }

  /** 同一欄被查第二次才建對照表；一萬個 VLOOKUP 才不會每次都從頭找。 */
  lookupIndex(grid, col = 0) {
    if (!(grid instanceof RangeGrid) || grid.rows < 16) return null;
    const { ref } = grid, key = `${ref.sheet.id}|${ref.c1 + col}|${ref.r1}|${grid.rows}`, hit = this.graph.lookups.get(key);
    if (hit) return hit.index ??= new LookupIndex(grid, col);
    this.graph.lookups.set(key, { index: null });
    return null;
  }
}

const numberKey = (n) => (Number.isInteger(n) ? n : Number(n.toPrecision(15)));
class LookupIndex {
  constructor(grid, col) {
    this.map = new Map();
    for (let r = 0; r < grid.rows; r++) {
      const v = grid.at(r, col), key = typeof v === 'string' ? v.toLowerCase() : typeof v === 'number' || (v !== null && v.serial !== undefined) ? numberKey(+v) : null;
      if (key === null) continue;
      const old = this.map.get(key);
      if (old) old.push(r); else this.map.set(key, [r]);
    }
  }
  all(v) { return this.map.get(typeof v === 'string' ? v.toLowerCase() : numberKey(v)) || []; }
  first(v) { const list = this.all(v); return list.length ? list[0] : -1; }
}
