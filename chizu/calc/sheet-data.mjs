// 整理資料用的：資料驗證、篩選、找取代、選取範圍的統計、移除重複。掛在 Sheet 上。
import { CalcError, Grid, isBlank, isDate, isError, isNumeric, tidy, toBool, toGrid, toPlain } from './values.mjs';
import { colName, inRange, rangeName } from './refs.mjs';
import { compile } from './parser.mjs';
import { formatText } from './numfmt.mjs';
import { compareForSort } from './functions/array.mjs';
import { wildcard } from './functions/criteria.mjs';
import { describeCondition, meets } from './conditions.mjs';
import { inputText, parseInput, rawOf, readRaw } from './input.mjs';
import { inheritedFormat } from './inherit.mjs';
import { evaluate } from './formula.mjs';
import { SheetError, boxesName, boxesOf, lineIndex } from './spans.mjs';

const isCode = (v) => typeof v === 'string' && v[0] === '=' && v.length > 1;
const TYPE_NAMES = { number: '數字', integer: '整數', date: '日期', time: '時間', length: '字數' };

export const dataMethods = {
  // ── 資料驗證 ──
  /**
   * 設定一塊範圍可以填什麼（蓋掉原本的）；rule 給 null 就取消。
   *   { type:'list', values:['待辦','完成'] } 或 { type:'list', source:'=選項!$A$2:$A$20' }
   *   { type:'number'|'integer'|'date'|'time'|'length', op:'between', value:1, value2:10 }（op 見 CONDITIONS；不給 op 就只檢查種類）
   *   { type:'formula', formula:'=COUNTIF($A:$A,A2)=1' }　相對參照以範圍左上角為準
   *   { type:'checkbox', on:true, off:false }
   * 共用選項：message 自訂提醒、soft:true 只提醒不擋、blank:false 不能留空、arrow:false 不顯示下拉。
   */
  setRule(range, rule) {
    const boxes = this.zoneBoxes(range);
    if (rule) {
      if (!['list', 'number', 'integer', 'date', 'time', 'length', 'formula', 'checkbox', 'any'].includes(rule.type)) throw new SheetError(`不認得「${rule.type}」這種驗證。`);
      if (rule.type === 'list' && !rule.source && !(Array.isArray(rule.values) && rule.values.length)) throw new SheetError('清單裡至少要有一個選項。');
      for (const key of ['formula', 'value', 'value2', 'source']) if (isCode(rule[key]) || (key === 'source' && rule.source)) compile(rule[key]); // 寫錯就讓 FormulaError 丟出去
    }
    this.cutZones('rules', boxes);
    if (rule) this.rules.push({ boxes, rule: { ...rule, ...(rule.source && !isCode(rule.source) && { source: '=' + rule.source }) }, codes: {}, facts: null });
    if (rule?.type === 'checkbox') for (const b of boxes) { const { r2, c2 } = this.target(b); for (let r = b.r1; r <= r2; r++) for (let c = b.c1; c <= c2; c++) if (!this.peek(r, c) || this.peek(r, c).raw === null) this.write(r, c, rule.off ?? false); }
    return this;
  },
  /** 目前的驗證規則：[{ range, type, … }]。 */
  ruleList() { return this.rules.map((z) => ({ range: boxesName(z.boxes), ...z.rule })); },
  ruleAt(row, col) { for (let i = this.rules.length - 1; i >= 0; i--) if (this.rules[i].boxes.some((b) => inRange(b, row, col))) return this.rules[i]; return null; },
  /** 這格的下拉選項 → [{ value, text }]；沒有清單回 null。value 直接傳給 set 就好。 */
  options(ref) {
    const { row, col } = this.at(ref), zone = this.ruleAt(row, col);
    if (zone?.rule.type === 'checkbox') return [zone.rule.on ?? true, zone.rule.off ?? false].map((value) => ({ value, text: String(value) }));
    return zone?.rule.type === 'list' ? this.listOf(zone, row, col).map((v) => ({ value: typeof v === 'string' ? v : isDate(v) ? v.toString() : v, text: formatText(v) })) : null;
  },
  listOf(zone, row, col) {
    const { values, source } = zone.rule;
    if (!source) return values.map((v) => (typeof v === 'string' ? readRaw(parseInput(v).raw) : v));
    this.book.recalc();
    const v = this.ruleResult(zone, 'source', row, col), out = [], seen = new Set();
    toGrid(v).each((x) => { if (isBlank(x) || isError(x)) return; const key = typeof x === 'string' ? x : +x; if (!seen.has(key)) { seen.add(key); out.push(x); } });
    return out;
  },
  /** 打進去的內容合不合規則 → { ok, message, soft }。soft 是只提醒、仍然可以存。 */
  validate(ref, input) {
    const { row, col } = this.at(ref), zone = this.ruleAt(row, col);
    if (!zone) return { ok: true, message: '', soft: false };
    const { raw } = parseInput(input, { year: this.book.year, asText: this.styleAt(row, col).num === '@' });
    let value = readRaw(raw);
    if (isCode(raw)) { try { value = this.tryFormula(row, col, raw); } catch { return { ok: true, message: '', soft: false }; } if (isError(value)) return { ok: true, message: '', soft: false }; }
    return this.judge(zone, row, col, value);
  },
  judge(zone, row, col, value) {
    const { rule } = zone, no = (why) => ({ ok: false, message: rule.message || why, soft: !!rule.soft });
    if (isBlank(value)) return rule.blank === false ? no('這一格不能留空。') : { ok: true, message: '', soft: false };
    const why = this.complaint(zone, row, col, value);
    return why ? no(why) : { ok: true, message: '', soft: false };
  },
  complaint(zone, row, col, value) {
    const { rule } = zone, { type } = rule;
    if (isError(value)) return value.message;
    if (type === 'any') return '';
    if (type === 'checkbox') return [rule.on ?? true, rule.off ?? false].some((v) => v === toPlain(value)) ? '' : '這一格只能打勾或不打勾。';
    if (type === 'list') {
      const list = this.listOf(zone, row, col), hit = list.some((v) => (typeof v === 'string' || typeof value === 'string' ? formatText(v).trim() === formatText(value).trim() : +v === +value));
      return hit ? '' : list.length ? `只能從清單裡選：${list.slice(0, 6).map((v) => formatText(v)).join('、')}${list.length > 6 ? `…（共 ${list.length} 個）` : ''}。` : '清單目前是空的，先到來源範圍加上選項。';
    }
    if (type === 'formula') { const v = this.withValue(row, col, value, () => this.ruleValue(zone, 'formula', row, col)); let ok = false; try { ok = !isError(v) && toBool(v, true); } catch { ok = false; } return ok ? '' : '這個內容不符合這一格設定的條件。'; }
    const subject = type === 'length' ? [...formatText(value)].length : value;
    if (type === 'number' && typeof value !== 'number') return '這一格要填數字。';
    if (type === 'integer' && !Number.isInteger(value)) return '這一格要填整數。';
    if (type === 'date' && !(isDate(value) && value.kind !== 'time' && value.kind !== 'duration')) return '這一格要填日期，例如 2026/12/24。';
    if (type === 'time' && !(isDate(value) && value.kind !== 'date')) return '這一格要填時間，例如 15:30。';
    if (!rule.op) return '';
    const args = [this.ruleValue(zone, 'value', row, col), rule.value2 === undefined ? null : this.ruleValue(zone, 'value2', row, col)];
    if (meets(rule, subject, formatText(subject), { today: rule.op === 'date' ? this.today() : 0, args })) return '';
    return `${TYPE_NAMES[type]}要${describeCondition({ ...rule, value: formatText(args[0]), value2: formatText(args[1]) })}。`;
  },
  /** 檢查還沒存進去的內容時，先假裝它已經在格子裡，自訂公式才算得對；算完馬上放回去。 */
  withValue(row, col, value, fn) {
    this.book.recalc();
    const { lookups } = this.book.graph, had = !!this.peek(row, col), cell = this.reach(row, col), old = cell.value;
    cell.value = value; lookups.clear();
    try { return fn(); } finally { cell.value = old; lookups.clear(); if (!had) this.drop(row, col); }
  },
  /** 不存檔，直接算一個算式：驗證、下拉來源、畫面上的即時預覽都用這個。回傳引擎的值。 */
  tryFormula(row, col, raw) {
    this.book.recalc();
    const code = compile(raw), ctx = this.book.graph.contextAt(this, row, col);
    for (const r of code.refs) r.at = r.sheet === null ? this : this.book.find(r.sheet);
    return evaluate(code, ctx);
  },
  /** 打字時的即時預覽：preview('B2', '=SUM(A1:A9)') → { ok, value, text, error }。寫法有錯也不會丟出來。 */
  preview(ref, raw) {
    const { row, col } = this.at(ref);
    let v, num = this.styleAt(row, col).num;
    try { v = this.tryFormula(row, col, raw); num ||= inheritedFormat(this, compile(raw)); } catch (e) { if (!e.code) throw e; return { ok: false, value: null, text: e.code, error: { code: e.code, message: e.message, pos: e.pos, end: e.end } }; }
    if (v instanceof CalcError) return { ok: false, value: null, text: v.code, error: { code: v.code, message: v.message } };
    return { ok: true, value: toPlain(v), text: formatText(v instanceof Grid ? v.at(0, 0) : v, num), error: null };
  },
  /** 不合規則的格子（規則是後來才加的，或算式算出來的結果不合）。 */
  invalid(limit = 1000) {
    this.book.recalc();
    const out = [];
    this.eachCell((cell) => { if (out.length >= limit || isBlank(cell.value)) return; const zone = this.ruleAt(cell.row, cell.col), r = zone && this.judge(zone, cell.row, cell.col, cell.value); if (r && !r.ok) out.push({ ref: cell.name, message: r.message }); });
    return out;
  },
  isChecked(rule, value) { const on = rule.on ?? true; return typeof on === 'boolean' ? value === true : formatText(value) === String(on); },
  /** 核取方塊按一下。 */
  toggle(ref) { const { row, col } = this.at(ref), { on = true, off = false } = this.ruleAt(row, col)?.rule || {}; this.write(row, col, rawOf(this.isChecked({ on }, this.typed(row, col)) ? off : on)); return this; },

  // ── 篩選 ──
  /** 對一塊範圍開啟篩選，第一列是標題。cols：{ B:{ show:['完成',''] }, C:{ op:'>', value:100 } }。範圍寫 'A1:D' 就包含之後新增的列。 */
  setFilter(range, cols = {}) {
    const b = this.box(range);
    if (this.merges.some((m) => m.r2 > m.r1 && m.r1 > b.r1 && m.r1 <= b.r2 && m.c1 <= b.c2 && m.c2 >= b.c1)) throw new SheetError('範圍裡有跨列的合併儲存格，沒辦法篩選。先取消合併再試。');
    this.filtering = { box: { r1: b.r1, c1: b.c1, r2: b.r2, c2: b.c2 }, cols: new Map(Object.entries(cols).map(([c, how]) => [lineIndex(c, 'col'), how])) };
    return this.refilter();
  },
  /**
   * 設定一欄的條件；how 給 null 就取消這一欄。
   *   { show:['完成', ''] } 只看這些字（'' 是空白）　{ hide:['取消'] }　{ op:'>', value:100 }（op 見 CONDITIONS）
   *   { all:[條件, 條件] } 都要符合　{ any:[條件, 條件] } 符合一個就好　{ top:10 }／{ bottom:10, percent:true }
   */
  filterBy(col, how) {
    if (!this.filtering) throw new SheetError('先選一塊範圍開啟篩選。');
    const c = lineIndex(col, 'col');
    if (c < this.filtering.box.c1 || c > this.filtering.box.c2) throw new SheetError('這一欄不在篩選範圍裡。');
    if (how) this.filtering.cols.set(c, how); else this.filtering.cols.delete(c);
    return this.refilter();
  },
  clearFilter() { this.filtering = null; return this.refilter(); },
  /** 內容改過之後重新套用；打字時不會自動套用，免得正在改的那一列突然消失。 */
  refilter() { this.filterStale = false; this.book.recalc(); if (this.applyFilter()) this.book.refreshHidden(); return this; },
  /** 目前的篩選 → { range, cols, shown, total }，沒有開回 null。 */
  filterInfo() {
    if (!this.filtering) return null;
    this.book.recalc();
    const { r1, r2 } = this.filterRows();
    return { ...this.filterJSON(), shown: r2 - r1 + 1 - this.filtered.size, total: r2 - r1 + 1 };
  },
  filterJSON() { return this.filtering && { range: rangeName(this.filtering.box), ...(this.filtering.cols.size && { cols: Object.fromEntries([...this.filtering.cols].sort((a, b) => a[0] - b[0]).map(([c, how]) => [colName(c), how])) }) }; },
  filterRows() { const { box } = this.filtering; return { r1: box.r1 + 1, r2: Math.max(box.r1, Math.min(box.r2, this.lines.length - 1)) }; },
  /** 重新決定哪些列要藏起來；有改變回 true。 */
  applyFilter() {
    const next = new Set();
    if (this.filtering) {
      const { r1, r2 } = this.filterRows(), tests = [...this.filtering.cols].map(([c, how]) => this.filterTest(c, how, r1, r2));
      for (let r = r1; r <= r2; r++) if (tests.some((t) => !t(r))) next.add(r);
    }
    const changed = next.size !== this.filtered.size || [...next].some((r) => !this.filtered.has(r));
    this.filtered = next;
    return changed;
  },
  filterTest(c, how, r1, r2) {
    const value = (r) => this.peek(r, c)?.value ?? null, text = (r) => this.textAt(r, c);
    if (how.show || how.hide) { const set = new Set((how.show || how.hide).map((t) => String(t).trim().toLowerCase())), keep = !!how.show; return (r) => set.has(text(r).trim().toLowerCase()) === keep; }
    if (how.all || how.any) { const tests = (how.all || how.any).map((x) => this.filterTest(c, x, r1, r2)); return how.all ? (r) => tests.every((t) => t(r)) : (r) => tests.some((t) => t(r)); }
    if (how.top || how.bottom) {
      const list = []; for (let r = r1; r <= r2; r++) if (isNumeric(value(r))) list.push(+value(r));
      list.sort((a, b) => (how.top ? b - a : a - b));
      const n = how.top || how.bottom, cut = list[Math.max(1, Math.min(list.length, how.percent ? Math.floor(list.length * n / 100) : n)) - 1];
      return (r) => isNumeric(value(r)) && (how.top ? +value(r) >= cut : +value(r) <= cut);
    }
    const today = how.op === 'date' ? this.today() : 0;
    return (r) => meets(how, value(r), text(r), { today });
  },
  /** 篩選選單的清單：這一欄有哪些內容（別欄篩掉的不列）→ [{ text, count, shown }]，照大小排好，空白在最後。 */
  filterOptions(col) {
    if (!this.filtering) throw new SheetError('先選一塊範圍開啟篩選。');
    this.book.recalc();
    const c = lineIndex(col, 'col'), { r1, r2 } = this.filterRows(), others = [...this.filtering.cols].filter(([k]) => k !== c).map(([k, how]) => this.filterTest(k, how, r1, r2));
    const mine = this.filtering.cols.get(c), pass = mine ? this.filterTest(c, mine, r1, r2) : () => true, seen = new Map();
    for (let r = r1; r <= r2; r++) {
      if (others.some((t) => !t(r))) continue;
      const text = this.textAt(r, c).trim(), key = text.toLowerCase(), hit = seen.get(key);
      if (hit) { hit.count++; hit.shown ||= pass(r); } else seen.set(key, { text, count: 1, shown: pass(r), value: this.peek(r, c)?.value ?? null });
    }
    return [...seen.values()].sort((a, b) => (a.text === '') - (b.text === '') || compareForSort(a.value, b.value, 1)).map(({ text, count, shown }) => ({ text, count, shown }));
  },

  // ── 選取範圍 ──
  /**
   * 狀態列用的統計，只算看得到的格子：{ cells, count, numbers, sum, average, min, max, text }。
   * ranges 可以是一個範圍或陣列。text 是照第一個數字的格式排好的字。
   */
  stats(ranges) {
    this.book.recalc();
    const boxes = (Array.isArray(ranges) ? ranges : [ranges]).flatMap((r) => (boxesOf(r).length ? boxesOf(r) : [this.box(r)])), seen = boxes.length > 1 ? new Set() : null;
    const out = { cells: 0, count: 0, numbers: 0, sum: 0, average: null, min: null, max: null };
    let num = null, comp = 0, dates = false, first = null;
    for (const box of boxes) {
      const b = this.clip(box);
      out.cells += (b.r2 - b.r1 + 1) * (b.c2 - b.c1 + 1);
      for (let r = b.r1; r <= Math.min(b.r2, this.lines.length - 1); r++) {
        const line = this.lines[r];
        if (!line || this.isHidden(r)) continue;
        for (let c = b.c1; c <= Math.min(b.c2, line.length - 1); c++) {
          const cell = line[c], v = cell ? cell.value : null;
          if (v === null || v === '' || this.hiddenCols.has(c) || (seen && (seen.has(cell) || !seen.add(cell)))) continue;
          out.count++;
          if (!isNumeric(v)) continue;
          if (num === null) { num = this.styleAt(r, c).num ?? ''; first = v; }
          if (isDate(v)) dates = true;
          const n = +v, y = n - comp, t = out.sum + y;
          comp = t - out.sum - y; out.sum = t; out.numbers++; // 補償誤差，一萬個 0.1 加起來才會剛好
          if (out.min === null || n < out.min) out.min = n;
          if (out.max === null || n > out.max) out.max = n;
        }
      }
    }
    out.sum = tidy(out.sum);
    if (out.numbers) out.average = tidy(out.sum / out.numbers);
    const show = (n) => (n === null ? '' : formatText(dates && isDate(first) ? new first.constructor(n, first.kind, first.offset) : n, num || ''));
    const days = dates && isDate(first) && (first.kind === 'date' || first.kind === 'datetime'); // 日期加起來沒有意義
    out.text = { sum: days ? '' : dates ? formatText(new first.constructor(out.sum, 'duration'), '') : show(out.sum), average: show(out.average), min: show(out.min), max: show(out.max) };
    return out;
  },
  /** 這一格四周連在一起的資料範圍，沒選範圍就按篩選或排序時用。空白的格子回它自己。 */
  region(ref) {
    this.book.recalc();
    const { row, col } = this.at(ref), full = (r, c) => { const v = this.peek(r, c)?.value ?? null; return v !== null && v !== ''; };
    const b = { r1: row, c1: col, r2: row, c2: col }, any = (r1, c1, r2, c2) => { for (let r = Math.max(0, r1); r <= r2; r++) for (let c = Math.max(0, c1); c <= c2; c++) if (full(r, c)) return true; return false; };
    for (let grew = true; grew;) {
      grew = false;
      if (b.r1 > 0 && any(b.r1 - 1, b.c1 - 1, b.r1 - 1, b.c2 + 1)) { b.r1--; grew = true; }
      if (any(b.r2 + 1, b.c1 - 1, b.r2 + 1, b.c2 + 1)) { b.r2++; grew = true; }
      if (b.c1 > 0 && any(b.r1 - 1, b.c1 - 1, b.r2 + 1, b.c1 - 1)) { b.c1--; grew = true; }
      if (any(b.r1 - 1, b.c2 + 1, b.r2 + 1, b.c2 + 1)) { b.c2++; grew = true; }
    }
    return rangeName(b);
  },
  /** 移除重複的列，留第一次出現的。cols 是用來比對的欄（預設整列都比）。下面的列會往上補。回傳移掉幾列。 */
  removeDuplicates(range, { cols = null, header = false } = {}) {
    this.book.recalc();
    const b = this.clip(range), keys = cols ? cols.map((c) => lineIndex(c, 'col')) : Array.from({ length: b.c2 - b.c1 + 1 }, (_, i) => b.c1 + i), seen = new Set(), keep = [];
    if (header) b.r1++;
    if (this.mergedIn(b.r1, b.c1, b.r2, b.c2)) throw new SheetError('範圍裡有合併儲存格。先取消合併再移除重複。');
    const last = Math.min(b.r2, this.lines.length - 1);
    for (let r = b.r1; r <= last; r++) {
      const key = JSON.stringify(keys.map((c) => { const v = this.peek(r, c)?.value ?? null; return typeof v === 'string' ? v.trim().toLowerCase() : toPlain(v); }));
      if (seen.has(key)) continue;
      seen.add(key); keep.push(r);
    }
    const removed = last - b.r1 + 1 - keep.length;
    if (removed) this.restructure(() => {
      const taken = keep.map((r) => Array.from({ length: b.c2 - b.c1 + 1 }, (_, i) => this.peek(r, b.c1 + i)));
      for (let r = b.r1; r <= last; r++) for (let c = b.c1; c <= b.c2; c++) this.drop(r, c);
      taken.forEach((line, i) => line.forEach((cell, k) => this.place(cell, b.r1 + i, b.c1 + k, keep[i])));
    });
    return removed;
  },

  // ── 找與取代 ──
  /**
   * 找文字 → [{ ref, text, start, end }]。選項：range 只找一塊、regex 正規表示式、matchCase 分大小寫、whole 整格都要一樣、
   * formulas 找算式本身（預設找畫面上的結果）、notes 找註記。
   */
  find(query, options = {}) {
    if (query === '' || query === null || query === undefined) return [];
    this.book.recalc();
    const re = finder(query, options), b = options.range ? this.clip(options.range) : null, out = [];
    this.eachCell((cell) => {
      if (b && !inRange(b, cell.row, cell.col)) return;
      const text = options.notes ? cell.note || '' : options.formulas ? inputText(cell.raw) : this.textAt(cell.row, cell.col);
      if (!text) return;
      re.lastIndex = 0;
      const m = re.exec(text);
      if (m && (m[0] || options.whole)) out.push({ ref: cell.name, text, start: m.index, end: m.index + m[0].length });
    });
    return out;
  },
  /**
   * 取代 → { cells: 改了幾格, count: 換了幾處, skipped: 因為是算式而跳過的位置 }。算式預設不動，formulas:true 才連算式一起改。
   * regex 時可以用 $1 帶入括號裡的內容。
   */
  replace(query, replacement, options = {}) {
    if (query === '' || query === null || query === undefined) return { cells: 0, count: 0, skipped: [] };
    this.book.recalc();
    const re = finder(query, options), b = options.range ? this.clip(options.range) : null, todo = [], skipped = [], put = String(replacement ?? '');
    let count = 0;
    this.eachCell((cell) => {
      if (cell.raw === null || (b && !inRange(b, cell.row, cell.col))) return;
      const code = isCode(cell.raw), text = code && !options.formulas ? this.textAt(cell.row, cell.col) : inputText(cell.raw, code ? '' : this.styleAt(cell.row, cell.col).num);
      let hits = 0;
      const next = text.replace(re, (...m) => { if (!m[0] && !options.whole) return ''; hits++; return options.regex ? expand(put, m) : put; });
      if (!hits) return;
      if (code && !options.formulas) { skipped.push(cell.name); return; }
      count += hits;
      if (next !== text) todo.push([cell.row, cell.col, next]);
    });
    for (const [row, col, next] of todo) this.set({ row, col }, next);
    return { cells: todo.length, count, skipped };
  }
};

function finder(query, { regex = false, matchCase = false, whole = false, wildcards = false } = {}) {
  let source = regex ? String(query) : wildcards ? wildcard(String(query), false).source : String(query).replace(/[\\^$.|?*+()[\]{}/]/g, '\\$&');
  if (whole) source = `^(?:${source})$`;
  try { return new RegExp(source, matchCase ? 'gu' : 'giu'); } catch { throw new SheetError('這個正規表示式的寫法有誤，檢查一下括號有沒有成對。'); }
}
/** 自己代換 $1、$&，因為上面用函式取代，瀏覽器不會幫忙。 */
const expand = (put, m) => { const groups = m.slice(1, m.findIndex((x, i) => i > 0 && typeof x === 'number')); return put.replace(/\$(\$|&|\d{1,2})/g, (all, k) => (k === '$' ? '$' : k === '&' ? m[0] : +k >= 1 && +k <= groups.length ? groups[k - 1] ?? '' : all)); };
