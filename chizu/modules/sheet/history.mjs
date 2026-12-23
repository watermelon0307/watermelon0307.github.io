// 復原與重做。引擎裡每一種修改最後都會經過 write、setStyleId、setExtra 三個門，結構改變（插入、排序、搬移）走 restructure。
// 在門口記下「改之前長什麼樣」，就不用替每個動作各寫一份反向操作；復原時和現在的樣子互換，換回來就是重做。
import { Sheet } from '../../calc/sheet.mjs';
import { writeZones, readZones } from '../../calc/sheet-look.mjs';

const P = Sheet.prototype, MAX_STEPS = 200, MAX_CELLS = 3e6, SPAN = 4e6;
const slot = (r, c) => r * 16384 + c;
const cellOf = (c) => (c ? { raw: c.from ? null : c.raw, style: c.style, link: c.link, note: c.note } : null);

/** 格子以外的設定。內容很小，每次都整份比對。 */
export function metaOf(s) {
  return {
    name: s.name, hidden: s.hidden, color: s.color, rows: s.rows, cols: s.cols, frozen: { ...s.frozen }, widths: new Map(s.widths), heights: new Map(s.heights), rowStyles: new Map(s.rowStyles), colStyles: new Map(s.colStyles),
    hiddenRows: new Set(s.hiddenRows), hiddenCols: new Set(s.hiddenCols), merges: s.merges.map((m) => ({ ...m })), cond: writeZones(s.cond), rules: writeZones(s.rules), filter: s.filterJSON() || null, extra: { ...s.extra }
  };
}
const signOf = (m) => JSON.stringify(m, (k, v) => (v instanceof Map || v instanceof Set ? [...v] : v));
function putMeta(s, m) {
  Object.assign(s, { name: m.name, hidden: m.hidden, color: m.color, rows: m.rows, cols: m.cols, frozen: { ...m.frozen }, widths: new Map(m.widths), heights: new Map(m.heights), rowStyles: new Map(m.rowStyles), colStyles: new Map(m.colStyles), hiddenRows: new Set(m.hiddenRows), hiddenCols: new Set(m.hiddenCols), merges: m.merges.map((x) => ({ ...x })), cond: readZones(m.cond), rules: readZones(m.rules), extra: { ...m.extra } });
  if (m.filter) s.setFilter(m.filter.range, m.filter.cols || {}); else { s.filtering = null; s.filtered = new Set(); s.filterStale = false; }
}

export class History {
  /** onTouch(sheet, row|null)：哪一列的內容變了，null 是整張都要重看（存大表時只重寫動過的那一段） */
  constructor(book, { onTouch = () => {} } = {}) {
    Object.assign(this, { book, onTouch, past: [], next: [], open: null, kept: new Map() });
    book.sheets.forEach((s) => this.watch(s));
  }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.next.length > 0; }
  get undoLabel() { return this.past.at(-1)?.label || ''; }

  watch(sheet) {
    const rec = this; if (sheet.watched) return; sheet.watched = true;
    sheet.write = function (r, c, raw) { rec.touch(this, r, c); return P.write.call(this, r, c, raw); };
    sheet.setStyleId = function (r, c, id) { rec.touch(this, r, c); return P.setStyleId.call(this, r, c, id); };
    sheet.setExtra = function (ref, key, value) { const p = this.at(ref); rec.touch(this, p.row, p.col); return P.setExtra.call(this, ref, key, value); };
    sheet.restructure = function (fn) { rec.whole(); return P.restructure.call(this, fn); };
    // 圖表和樞紐分析用的範圍也是參照，插入、刪除列欄時要一起移
    sheet.rewriteZones = function (change) { P.rewriteZones.call(this, change); this.extra = followExtra(this, change); };
    const m = metaOf(sheet); this.kept.set(sheet, { m, sign: signOf(m) });
  }
  touch(sheet, r, c) {
    this.onTouch(sheet, r); const e = this.open; if (!e || e.full) return;
    let map = e.cells.get(sheet); if (!map) e.cells.set(sheet, (map = new Map()));
    const k = slot(r, c); if (!map.has(k)) { map.set(k, cellOf(sheet.peek(r, c))); e.size++; }
  }
  whole() { this.onTouch(null, null); if (this.open && !this.open.full) { this.open.full = this.capture(); this.open.size += this.open.full.size; } }

  // ── 整本的樣子 ──
  capture() {
    let size = 0;
    const sheets = this.book.sheets.map((s) => {
      const at = [], raw = [], style = [], more = new Map();
      s.lines.forEach((line, r) => { if (line) for (let c = 0; c < line.length; c++) { const x = line[c]; if (!x) continue; const v = x.from ? null : x.raw; if (v === null && x.style === null && !x.link && !x.note) continue; if (x.link || x.note) more.set(at.length, [x.link, x.note]); at.push(slot(r, c)); raw.push(v); style.push(x.style); } });
      size += at.length; return { s, at, raw, style, more, meta: metaOf(s) };
    });
    return { sheets, size, names: [...this.book.names.values()].map((n) => ({ name: n.name, raw: n.raw })) };
  }
  restore(full) {
    const { book } = this; book.graph.fold(); this.onTouch(null, null);
    book.sheets = full.sheets.map((x) => x.s); book.names = new Map(full.names.map((n) => [n.name.toLowerCase(), { ...n }]));
    for (const { s, meta } of full.sheets) s.name = meta.name;
    book.index();
    for (const { s, at, raw, style, more } of full.sheets) {
      s.lines = []; s.wide = 0;
      for (let i = 0; i < at.length; i++) { const cell = s.reach(Math.floor(at[i] / 16384), at[i] % 16384); cell.style = style[i]; if (raw[i] !== null) s.setContent(cell, raw[i]); const x = more.get(i); if (x) { cell.link = x[0]; cell.note = x[1]; } }
    }
    book.graph.rebuild();
    for (const { s, meta } of full.sheets) putMeta(s, meta);
    book.graph.rebuild();
  }

  // ── 記一步 ──
  /** fn 裡做的事算一步。中途丟錯就整步退回去，不留一半。merge：同一個 merge 連著來會併成一步（拖拉、連續調整）。silent：不進復原清單。 */
  run(label, fn, { merge = null, silent = false, whole = false, from = null } = {}) {
    if (this.open) return fn();
    const e = (this.open = { label, cells: new Map(), full: null, metas: null, size: 0, merge, at: Date.now(), from, to: null });
    let out, moved;
    try { if (whole) this.whole(); out = fn(); } catch (err) { this.open = null; this.settle(e); this.swap(e); this.settle({}); throw err; }
    this.open = null; this.book.sheets.forEach((s) => this.watch(s)); moved = this.settle(e);
    const changed = e.full || moved || e.cells.size; this.last = { moved: moved || !!e.full, whole: !!e.full };
    if (!changed || silent) return out;
    const prev = this.past.at(-1);
    if (merge && prev && prev.merge === merge && e.at - prev.at < 1500 && !prev.full && !e.full) {
      for (const [s, map] of e.cells) { const old = prev.cells.get(s); if (!old) prev.cells.set(s, map); else for (const [k, v] of map) if (!old.has(k)) old.set(k, v); }
      if (e.metas) { prev.metas ||= new Map(); for (const [s, m] of e.metas) if (!prev.metas.has(s)) prev.metas.set(s, m); }
      prev.at = e.at;
    } else this.past.push(e);
    this.next = []; this.trim(); return out;
  }
  /** 比對每張表的設定，有變的把舊的記進這一步。 */
  settle(e) {
    let moved = false;
    for (const s of this.book.sheets) {
      const m = metaOf(s), sign = signOf(m), old = this.kept.get(s);
      if (!old) { this.kept.set(s, { m, sign }); moved = true; continue; }
      if (old.sign === sign) continue;
      moved = true; if (!e.full) (e.metas ||= new Map()).set(s, old.m); this.kept.set(s, { m, sign });
    }
    return moved;
  }
  trim() { let n = 0, i = this.past.length; while (i > 0 && this.past.length - i < MAX_STEPS && (n += this.past[i - 1].size) < MAX_CELLS) i--; if (i > 0) this.past.splice(0, Math.min(i, this.past.length - 1)); }

  /** 把 e 記的樣子放回去，回傳一份「剛剛的樣子」。 */
  swap(e) {
    const back = { ...e, cells: new Map(), full: null, metas: null };
    if (e.full) { back.full = this.capture(); this.restore(e.full); } else for (const [s, map] of e.cells) back.cells.set(s, new Map([...map.keys()].map((k) => [k, cellOf(s.peek(Math.floor(k / 16384), k % 16384))])));
    for (const [s, map] of e.cells) for (const [k, was] of map) this.putCell(s, Math.floor(k / 16384), k % 16384, was);
    if (e.metas) { back.metas = new Map([...e.metas.keys()].map((s) => [s, metaOf(s)])); for (const [s, m] of e.metas) putMeta(s, m); this.book.index(); this.book.refreshHidden(); this.onTouch(null, null); }
    return back;
  }
  putCell(s, r, c, was) {
    this.onTouch(s, r); P.write.call(s, r, c, was ? was.raw : null);
    let cell = s.peek(r, c);
    if (was && (was.style !== null || was.link || was.note)) cell ||= s.reach(r, c);
    if (!cell) return;
    cell.style = was ? was.style : null; cell.link = was ? was.link : null; cell.note = was ? was.note : null;
    if (cell.idle) s.drop(r, c);
  }
  step(from, to) { const e = from.pop(); if (!e) return null; const back = this.swap(e); to.push(back); const m = this.settle({}); this.last = { moved: m || !!e.full, whole: !!e.full }; return e; }
  undo() { return this.step(this.past, this.next); }
  redo() { return this.step(this.next, this.past); }
}

/** 圖表、樞紐分析的來源範圍跟著列欄移動。被整塊刪掉的留著原本的字，圖會說明資料不見了。 */
function followExtra(home, change) {
  const x = home.extra; if (!x.charts?.length && !x.pivot) return x;
  const move = (o) => { const at = o.sheet ? home.book.find(o.sheet) : home; if (!at || !o.box) return o; const r = change({ kind: 'range', sheet: at.name, at, ...o.box, abs: [true, true, true, true] }); if (!r) return { ...o, lost: true }; const box = { r1: r.r1, c1: r.c1, r2: r.r2, c2: r.c2 }; return { ...o, box, ...(o.sheet ? { sheet: r.sheet || o.sheet } : null) }; };
  // 圖放在哪一格也跟著走；那一格被刪掉時留在原地
  const stay = (o) => { if (!o.at) return o; const r = change({ kind: 'cell', sheet: home.name, at: home, r1: o.at.row, c1: o.at.col, r2: o.at.row, c2: o.at.col, abs: [true, true, true, true] }); return r ? { ...o, at: { row: r.r1, col: r.c1 } } : o; };
  return { ...x, ...(x.charts ? { charts: x.charts.map((c) => stay(move(c))) } : null), ...(x.pivot ? { pivot: { ...x.pivot, source: move(x.pivot.source) } } : null) };
}
