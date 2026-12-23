// 畫面上的樣子：套樣式、條件格式（比較、重複、前幾名、色階、資料橫條、圖示、自訂公式）。掛在 Sheet 上。
import { CalcError, DateValue, isError, isNumeric, single, toBool } from './values.mjs';
import { MAX_COLS, MAX_ROWS, inRange, overlaps } from './refs.mjs';
import { compile, offsetRef, rewriteRefs } from './parser.mjs';
import { evaluate } from './formula.mjs';
import { formatValue } from './numfmt.mjs';
import { conditionValue, meets } from './conditions.mjs';
import { hex, mergeStyle } from './styles.mjs';
import { SheetContext } from './graph.mjs';
import { SheetError, boxesName, boxesOf } from './spans.mjs';

// ── 帶範圍的規則（條件格式與資料驗證共用）────────────────────
/** 規則裡以 = 開頭的欄位都是算式，相對參照以範圍的左上角為準。 */
const FORMULA_KEYS = ['formula', 'value', 'value2', 'source'];
const zoneOf = (boxes, rule) => ({ boxes, rule: rule.style ? { ...rule, style: mergeStyle({}, rule.style) } : { ...rule }, codes: {}, facts: null }); // 樣式跟儲存格用同一種寫法，存檔才會穩定
export const readZones = (list) => (list || []).map(({ range, ...rule }) => zoneOf(boxesOf(range), rule)).filter((z) => z.boxes.length);
export const writeZones = (zones) => zones.map((z) => ({ range: boxesName(z.boxes), ...z.rule }));
const isCode = (v) => typeof v === 'string' && v[0] === '=' && v.length > 1;

function zoneCode(book, sheet, zone, key) {
  if (zone.codes[key] === undefined) {
    let code = null;
    try { code = compile(zone.rule[key]); for (const r of code.refs) r.at = r.sheet === null ? sheet : book.find(r.sheet); } catch { code = null; }
    zone.codes[key] = code;
  }
  return zone.codes[key];
}
/** 挖掉一塊之後剩下的（最多四塊）。 */
function subtract(b, hole) {
  if (!overlaps(b, hole)) return [b];
  const out = [], r1 = Math.max(b.r1, hole.r1), r2 = Math.min(b.r2, hole.r2);
  if (b.r1 < hole.r1) out.push({ ...b, r2: hole.r1 - 1 });
  if (b.c1 < hole.c1) out.push({ r1, r2, c1: b.c1, c2: hole.c1 - 1 });
  if (b.c2 > hole.c2) out.push({ r1, r2, c1: hole.c2 + 1, c2: b.c2 });
  if (b.r2 > hole.r2) out.push({ ...b, r1: hole.r2 + 1 });
  return out;
}
/** 左上角換了位置，算式裡的相對參照要跟著換，每一格算出來的才會一樣。 */
function anchorAt(zone, boxes) {
  const [a] = zone.boxes, [b] = boxes;
  if (b && (a.r1 !== b.r1 || a.c1 !== b.c1)) {
    for (const key of FORMULA_KEYS) if (isCode(zone.rule[key])) { try { zone.rule = { ...zone.rule, [key]: rewriteRefs(compile(zone.rule[key]), (r) => offsetRef(r, b.r1 - a.r1, b.c1 - a.c1)) }; } catch { /* 寫法本來就有錯，留著原樣 */ } }
  }
  return Object.assign(zone, { boxes, codes: {}, facts: null });
}
const cutZones = (zones, holes) => zones.map((z) => { const boxes = z.boxes.flatMap((b) => holes.reduce((list, h) => list.flatMap((x) => subtract(x, h)), [b])); return boxes.length ? (boxes.length === z.boxes.length && boxes.every((b, i) => b === z.boxes[i]) ? z : anchorAt(z, boxes)) : null; }).filter(Boolean);

/** 規則的算式：從左上角那格的寫法，換算到現在這一格。 */
class RuleContext extends SheetContext {
  constructor(graph, sheet) { super(graph); this.sheet = sheet; this.dr = this.dc = 0; }
  aim(zone, row, col) { this.here = { sheet: this.sheet, row, col, strict: false }; this.dr = row - zone.boxes[0].r1; this.dc = col - zone.boxes[0].c1; return this; }
  cell(ref) { const r = offsetRef(ref, this.dr, this.dc); return r ? super.cell(r) : new CalcError('#REF!'); }
  range(ref) { const r = offsetRef(ref, this.dr, this.dc); if (!r) throw new CalcError('#REF!'); return super.range(r); }
  name(text) { const { dr, dc } = this; this.dr = this.dc = 0; try { return super.name(text); } finally { this.dr = dr; this.dc = dc; } }
}

const keyOf = (v) => (typeof v === 'string' ? 's' + v.trim().toLowerCase() : isNumeric(v) ? 'n' + +v : typeof v === 'boolean' ? 'b' + v : null);
/** 整塊範圍才看得出來的事：平均、名次、重複、最大最小。 */
function factsOf(sheet, zone) {
  const numbers = [], counts = new Map();
  for (const b of zone.boxes) for (let r = b.r1; r <= Math.min(b.r2, sheet.lines.length - 1); r++) for (let c = b.c1; c <= Math.min(b.c2, sheet.wide - 1); c++) {
    const v = sheet.peek(r, c)?.value ?? null;
    if (isNumeric(v)) numbers.push(+v);
    const key = v === null || v === '' ? null : keyOf(v);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  numbers.sort((a, b) => a - b);
  return { numbers, counts, mean: numbers.reduce((a, b) => a + b, 0) / (numbers.length || 1), version: sheet.book.graph.version };
}
const percentile = (sorted, p) => { const k = (sorted.length - 1) * Math.min(1, Math.max(0, p)), i = Math.floor(k); return sorted[i] + (sorted[Math.min(i + 1, sorted.length - 1)] - sorted[i]) * (k - i); };
/** 'min'、'max'、60、'50%'（最小到最大之間的一半）、'p50'（第 50 百分位）→ 數字。 */
function levelOf(at, { numbers }) {
  const low = numbers[0], high = numbers[numbers.length - 1];
  if (at === 'min' || at === undefined) return low;
  if (at === 'max') return high;
  const m = /^(p)?(-?[\d.]+)(%)?$/.exec(String(at));
  if (!m) return low;
  return m[1] ? percentile(numbers, m[2] / 100) : m[3] ? low + (high - low) * m[2] / 100 : +m[2];
}
const rgb = (c) => [1, 3, 5].map((i) => parseInt(hex(c).slice(i, i + 2), 16) || 0);
function mix(a, b, t) { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase(); }
function scaleColor(points, n, facts) {
  const list = points.map((p, i) => ({ v: levelOf(p.at ?? (i === 0 ? 'min' : i === points.length - 1 ? 'max' : 'p50'), facts), color: p.color }));
  if (n <= list[0].v) return hex(list[0].color);
  for (let i = 1; i < list.length; i++) if (n <= list[i].v) return list[i].v === list[i - 1].v ? hex(list[i].color) : mix(list[i - 1].color, list[i].color, (n - list[i - 1].v) / (list[i].v - list[i - 1].v));
  return hex(list[list.length - 1].color);
}
/** 橫條的起點終點（0 到 1）；有負數時從 0 那條線往左右長。 */
function barOf(rule, n, facts) {
  const low = rule.min === undefined ? Math.min(0, facts.numbers[0]) : levelOf(rule.min, facts), high = rule.max === undefined ? Math.max(0, facts.numbers[facts.numbers.length - 1]) : levelOf(rule.max, facts);
  if (!(high > low)) return { from: 0, to: n > low ? 1 : 0, color: hex(rule.color || '#7AA7F0'), negative: false };
  const at = (v) => Math.min(1, Math.max(0, (v - low) / (high - low))), zero = at(Math.min(high, Math.max(low, 0)));
  return { from: Math.min(zero, at(n)), to: Math.max(zero, at(n)), color: hex(n < 0 ? rule.negative || '#E57373' : rule.color || '#7AA7F0'), negative: n < 0 };
}
/** 圖示組合的名稱都以數量開頭：3arrows、3lights、4bars、5stars… index 0 是最低的那一個。 */
function iconOf(rule, n, facts) {
  const count = +String(rule.set || '3arrows')[0] || 3, cuts = rule.at || Array.from({ length: count - 1 }, (_, i) => `${Math.round((i + 1) * 100 / count)}%`);
  const index = cuts.filter((c) => n >= levelOf(c, facts)).length;
  return { set: rule.set || '3arrows', index: rule.reverse ? count - 1 - index : index, count };
}

export const lookMethods = {
  // ── 條件格式 ──
  /**
   * 加一條條件格式，後加的優先。rule：
   *   { op, value, value2, style }　op 見 CONDITIONS（> between contains blank date…），value 可以寫 '=$B$1'
   *   { op:'formula', formula:'=$C2>100', style }　相對參照以範圍左上角為準
   *   { op:'duplicate'|'unique', style }　{ op:'top'|'bottom', value:10, percent:true, style }　{ op:'above'|'below', style }
   *   { op:'scale', points:[{ at:'min', color }, { at:'p50', color }, { at:'max', color }] }
   *   { op:'bar', color, min, max }　{ op:'icons', set:'3arrows', at:['33%','67%'], reverse }　後兩種加 only:true 就不顯示數字
   */
  addCondition(range, rule, index = 0) {
    const boxes = this.zoneBoxes(range);
    for (const key of FORMULA_KEYS) if (isCode(rule[key])) compile(rule[key]); // 寫錯就讓 FormulaError 丟出去，畫面可以標出位置
    this.cond.splice(index, 0, zoneOf(boxes, rule));
    return this;
  },
  /** 目前的條件格式，照優先順序：[{ range, op, … }]。 */
  conditions() { return writeZones(this.cond); },
  removeCondition(index) { this.cond.splice(index, 1); return this; },
  clearConditions(range = null) { this.cond = range ? cutZones(this.cond, this.zoneBoxes(range)) : []; return this; },
  zoneBoxes(range) { const boxes = boxesOf(range); if (!boxes.length) throw new SheetError(`看不懂範圍「${range}」，要像 A1:C5。`); return boxes; },

  /** 規則裡某個欄位在這一格的值；寫算式的可能是一整塊。 */
  ruleResult(zone, key, row, col) {
    const text = zone.rule[key];
    if (key !== 'source' && !isCode(text)) return conditionValue(text);
    const code = zoneCode(this.book, this, zone, key);
    return code ? evaluate(code, (this.ruleContext ??= new RuleContext(this.book.graph, this)).aim(zone, row, col)) : new CalcError('#ERROR!');
  },
  ruleValue(zone, key, row, col) { return single(this.ruleResult(zone, key, row, col)); },
  today() { this.ruleContext ??= new RuleContext(this.book.graph, this); return Math.floor(this.ruleContext.now().serial); },
  factsFor(zone) { return zone.facts?.version === this.book.graph.version ? zone.facts : (zone.facts = factsOf(this, zone)); },

  /** 一條規則對這一格的結果：null 不符合，或 { style, bar, icon, only }。 */
  applyCondition(zone, row, col, value) {
    const { rule } = zone, { op } = rule, hit = (ok) => (ok ? { style: rule.style || {} } : null);
    if (op === 'formula') { const v = this.ruleValue(zone, 'formula', row, col); try { return hit(!isError(v) && toBool(v, true)); } catch { return null; } }
    if (['duplicate', 'unique', 'top', 'bottom', 'above', 'below', 'scale', 'bar', 'icons'].includes(op)) {
      const facts = this.factsFor(zone), { numbers } = facts;
      if (op === 'duplicate' || op === 'unique') { const key = value === null || value === '' ? null : keyOf(value); return hit(!!key && (facts.counts.get(key) > 1) === (op === 'duplicate')); }
      if (!isNumeric(value) || !numbers.length) return null;
      const n = +value;
      if (op === 'above' || op === 'below') return hit(op === 'above' ? n > facts.mean : n < facts.mean);
      if (op === 'scale') return { style: { bg: scaleColor(rule.points, n, facts) } };
      if (op === 'bar') return { style: {}, bar: barOf(rule, n, facts), only: rule.only };
      if (op === 'icons') return { style: {}, icon: iconOf(rule, n, facts), only: rule.only };
      const want = Math.max(1, Math.min(numbers.length, rule.percent ? Math.floor(numbers.length * (rule.value ?? 10) / 100) : rule.value ?? 10));
      return hit(op === 'top' ? n >= numbers[numbers.length - want] : n <= numbers[want - 1]);
    }
    const args = [this.ruleValue(zone, 'value', row, col), rule.value2 === undefined ? null : this.ruleValue(zone, 'value2', row, col)];
    return hit(meets(rule, value, this.plainText(row, col, value), { today: op === 'date' ? this.today() : 0, args }));
  },
  plainText(row, col, value) { return typeof value === 'string' ? value : formatValue(value, this.styleAt(row, col).num).text; },
  /** 這一格套到的條件格式；同一個屬性前面的規則優先。 */
  conditionAt(row, col, value) {
    let out = null;
    for (const zone of this.cond) {
      if (!zone.boxes.some((b) => inRange(b, row, col))) continue;
      const hit = this.applyCondition(zone, row, col, value);
      if (!hit) continue;
      out = { ...hit, ...out, style: { ...mergeStyle({}, hit.style), ...out?.style } };
      if (zone.rule.stop) break;
    }
    return out;
  },

  // ── 一格的樣子 ──
  /**
   * 畫一格需要的全部：{ text, align, num, b, i, u, s, size, font, color, bg, valign, wrap, indent, border,
   *   bar, icon, link, note, error, checked, options, spilled }。沒有的欄位不會出現。
   */
  look(ref) { const { row, col } = this.at(ref); return this.lookAt(row, col); },
  /** 用從 0 開始的列欄；畫整個畫面時用這個比較快。 */
  lookAt(row, col) {
    const value = this.typed(row, col), cell = this.peek(row, col), over = this.cond.length ? this.conditionAt(row, col, value) : null;
    const style = over ? { ...this.styleAt(row, col), ...over.style } : this.styleAt(row, col), { text, color } = formatValue(value, style.num);
    const out = { text: over?.only ? '' : text, align: value === null || typeof value === 'string' ? 'left' : isNumeric(value) ? 'right' : 'center', ...style };
    if (color) out.color = color;
    if (over?.bar) out.bar = over.bar;
    if (over?.icon) out.icon = over.icon;
    if (value instanceof CalcError) out.error = value.message;
    if (cell) { if (cell.link) out.link = cell.link; if (cell.note) out.note = cell.note; if (cell.from) out.spilled = cell.from.name; }
    if (this.rules.length) {
      const rule = this.ruleAt(row, col)?.rule;
      if (rule?.type === 'checkbox') Object.assign(out, { checked: this.isChecked(rule, value), text: '', align: style.align || 'center' });
      else if (rule?.type === 'list' && rule.arrow !== false) out.options = true;
    }
    return out;
  },

  // ── 樣式 ──
  /**
   * 套格式：format('B2:B9', { num:'#,##0', b:true, bg:'#FFF4CC' })。給 null 拿掉某一項；replace 先清掉原本的。
   * 整欄（B:B）、整列（3:3）記在欄列上，之後新增的格子也會有。欄位說明見 styles.mjs。
   */
  format(range, patch, { replace = false } = {}) {
    for (const b of boxesOf(range).length ? boxesOf(range) : [this.box(range)]) {
      if (b.r1 === 0 && b.r2 === MAX_ROWS - 1) this.formatLines(this.colStyles, b.c1, Math.min(b.c2, this.cols - 1), 'col', patch, replace);
      else if (b.c1 === 0 && b.c2 === MAX_COLS - 1) this.formatLines(this.rowStyles, b.r1, Math.min(b.r2, this.rows - 1), 'row', patch, replace);
      else { const { r2, c2 } = this.target(b); for (let r = b.r1; r <= r2; r++) for (let c = b.c1; c <= c2; c++) this.restyle(r, c, patch, replace); }
    }
    return this;
  },
  formatLines(map, from, to, axis, patch, replace) {
    // 整列加格式時，經過的欄如果自己有格式，交叉的那一格兩種都要有
    if (axis === 'row') for (let r = from; r <= to; r++) if (!map.has(r)) for (const [c, id] of this.colStyles) if ((this.peek(r, c)?.style ?? null) === null) this.setStyleId(r, c, id);
    for (let i = from; i <= to; i++) {
      const next = mergeStyle(replace ? {} : this.styles.get(map.get(i)), patch);
      if (Object.keys(next).length) map.set(i, this.styles.add(next)); else map.delete(i);
    }
    // 已經有自己樣式的格子，還有欄列交叉的格子，都要一起改
    this.eachCell((cell) => { const i = axis === 'col' ? cell.col : cell.row; if (cell.style !== null && i >= from && i <= to) this.restyle(cell.row, cell.col, patch, replace); });
    if (axis === 'col') { for (const r of this.rowStyles.keys()) for (let c = from; c <= to; c++) if ((this.peek(r, c)?.style ?? null) === null) this.setStyleId(r, c, this.styles.add(mergeStyle(replace ? {} : this.styles.get(this.rowStyles.get(r)), patch))); }
  },
  /** 外框、全部框線、清除：border(range, 'all'|'outer'|'inner'|'top'|'bottom'|'left'|'right'|'none', 'thin #999999')。 */
  border(range, which = 'all', line = 'thin #9A9A9A') {
    const b = this.target(range), all = which === 'all', outer = all || which === 'outer', inner = all || which === 'inner';
    for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) {
      if (which === 'none') { this.restyle(r, c, { border: null }); continue; }
      const e = {};
      if (r === b.r1 ? outer || which === 'top' : inner) e.t = line;
      if (r === b.r2 ? outer || which === 'bottom' : inner) e.b = line;
      if (c === b.c1 ? outer || which === 'left' : inner) e.l = line;
      if (c === b.c2 ? outer || which === 'right' : inner) e.r = line;
      if (Object.keys(e).length) this.restyle(r, c, { border: e });
    }
    return this;
  },
  /** 小數位數加減：decimals('B2:B9', 1) 多一位、-1 少一位。 */
  decimals(range, by) {
    const b = this.clip(range);
    for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) {
      const v = this.typed(r, c), code = this.styleAt(r, c).num;
      if (v instanceof DateValue || (code && !/[0#]/.test(code))) continue;
      const shown = code || (isNumeric(v) ? formatValue(v, '').text.replace(/E.*/, '').replace(/[^.0-9]/g, '').replace(/\d*(\.\d*)?/, (_, d) => '0' + (d ? d.replace(/\d/g, '0') : '')) : '0');
      this.restyle(r, c, { num: shown.split(';').map((part) => shiftDecimals(part, by)).join(';') });
    }
    return this;
  },

  // ── 給 Book 用 ──
  /** 參照改了（插入刪除、改名），規則裡的算式也要跟著改。 */
  rewriteZones(change) {
    for (const zone of [...this.cond, ...this.rules]) {
      for (const key of FORMULA_KEYS) if (isCode(zone.rule[key])) { const code = zoneCode(this.book, this, zone, key); if (code) zone.rule = { ...zone.rule, [key]: rewriteRefs(code, change) }; }
      zone.codes = {};
    }
  },
  shiftZones(move) {
    const shift = (zones) => zones.map((z) => Object.assign(z, { boxes: z.boxes.map(move).filter(Boolean), codes: {}, facts: null })).filter((z) => z.boxes.length);
    this.cond = shift(this.cond); this.rules = shift(this.rules);
  },
  /** 刪掉的列剛好包含左上角：先把算式改成以留下來的第一格為準，再刪。 */
  anchorZones(axis, at, count) {
    for (const zone of [...this.cond, ...this.rules]) {
      const [b] = zone.boxes, start = axis === 'row' ? b.r1 : b.c1, end = axis === 'row' ? b.r2 : b.c2;
      if (start < at || start >= at + count || end < at + count) continue;
      const rest = zone.boxes.slice(1);
      anchorAt(zone, [{ ...b, ...(axis === 'row' ? { r1: at + count } : { c1: at + count }) }, ...rest]);
    }
  },
  cutZones(kind, holes) { this[kind] = cutZones(this[kind], holes); }
};

function shiftDecimals(code, by) {
  const m = /^((?:"[^"]*"|\\.|\[[^\]]*\]|[^0#?"\\[])*)([#0?,]*)(\.[0#?]*)?(.*)$/s.exec(code);
  if (!m || (!m[2] && !m[3])) return code;
  const n = Math.max(0, Math.min(15, (m[3] ? m[3].length - 1 : 0) + by));
  return m[1] + m[2] + (n ? '.' + '0'.repeat(n) : '') + m[4];
}
