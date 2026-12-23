// 讀 XLSX：多張工作表、共用字串、算式（含共用算式、動態陣列）、日期、合併、樣式、凍結、篩選、驗證、條件格式、連結、註記。
import * as umd from '../../vendor/fflate/fflate.umd.js';
import { dict } from './dict.mjs';
import { CalcError, DateValue } from './values.mjs';
import { cellName, colName, parseRange, rangeName, readName } from './refs.mjs';
import { daysInMonth } from './dates.mjs';
import { CLOSE, END, OPEN, TEXT, XmlReader, child, childrenOf, no, parseXml, yes } from './xml.mjs';
import { readColor, readStyles, readTheme } from './xlsx-style.mjs';
import { StyleTable, styleBlocks } from './styles.mjs';
import { packSpans, packList } from './spans.mjs';
import { isDateFormat, dateForFormat } from './numfmt.mjs';
import { rawOf, textRaw } from './input.mjs';
import { compile } from './parser.mjs';
import { findFunction } from './functions/registry.mjs';
import { shiftFormula } from './sheet-edit.mjs';

export const fflate = umd.default ?? globalThis.fflate; // Node 拿到的是模組，瀏覽器會掛在全域
const MAX_BYTES = 400 * 1024 * 1024; // 解壓縮後的上限，避免惡意的壓縮檔把記憶體吃光

/** 檔案打不開的原因，message 可以直接給使用者看。 */
export class ImportError extends Error { constructor(message) { super(message); this.name = 'ImportError'; } }

function openZip(bytes) {
  if (bytes[0] === 0xD0 && bytes[1] === 0xCF) throw new ImportError('這是有密碼保護的檔案，或舊版的 .xls。先用 Excel 打開，另存成沒有密碼的 .xlsx 再匯入。');
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) throw new ImportError('這不是 Excel 檔（.xlsx）。如果是 CSV，請改用 CSV 匯入。');
  let total = 0;
  try {
    return fflate.unzipSync(bytes, { filter: ({ name, originalSize }) => { if (!/\.(xml|rels)$/i.test(name)) return false; total += originalSize; if (total > MAX_BYTES) throw new ImportError('這個檔案解開之後太大了，沒辦法在這裡打開。'); return true; } });
  } catch (e) { throw e instanceof ImportError ? e : new ImportError('檔案不完整或已經損壞，打不開。'); }
}

/** 壓縮檔裡的零件：名稱不分大小寫，也處理 / 開頭與 ../ 的相對路徑。 */
class Package {
  constructor(files) { this.files = new Map(Object.entries(files).map(([k, v]) => [k.toLowerCase(), v])); this.decoder = new TextDecoder(); }
  text(path) { const b = this.files.get(path.toLowerCase()); if (!b) return null; return (b[0] === 0xFF || b[0] === 0xFE ? new TextDecoder(b[0] === 0xFF ? 'utf-16le' : 'utf-16be') : this.decoder).decode(b); }
  xml(path) { const t = path && this.text(path); return t ? parseXml(t) : null; }
  /** 某個零件連到哪些別的零件 → Map(id → { type, target, external })。 */
  rels(path) {
    const i = path.lastIndexOf('/'), dir = path.slice(0, i + 1), out = new Map();
    for (const r of childrenOf(this.xml(`${dir}_rels/${path.slice(i + 1)}.rels`), 'Relationship')) {
      const { Id, Type = '', Target = '', TargetMode } = r.attrs;
      out.set(Id, { type: Type.slice(Type.lastIndexOf('/') + 1), target: TargetMode === 'External' ? Target : resolve(dir, Target), external: TargetMode === 'External' });
    }
    return out;
  }
}
function resolve(dir, target) {
  if (target[0] === '/') return target.slice(1);
  const parts = dir.split('/').filter(Boolean);
  for (const p of target.split('/')) if (p === '..') parts.pop(); else if (p !== '.') parts.push(p);
  return parts.join('/');
}
const linkOf = (rels, type) => [...rels.values()].find((r) => r.type === type)?.target;

/**
 * .xlsx → 可以給 new Book() 的資料：{ sheets, names, warnings }。bytes 是 Uint8Array 或 ArrayBuffer。
 * 讀不了的東西（圖表、圖片、不支援的函式）會寫在 warnings，資料本身不會少。
 */
export function fromXLSX(bytes) {
  const pkg = new Package(openZip(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)));
  const main = linkOf(pkg.rels(''), 'officeDocument') || 'xl/workbook.xml', book = pkg.xml(main);
  if (!book || book.name !== 'workbook') throw new ImportError(pkg.files.has('word/document.xml') ? '這是 Word 檔，不是 Excel 檔。' : pkg.files.has('ppt/presentation.xml') ? '這是簡報檔，不是 Excel 檔。' : '這個檔案裡沒有工作表。');
  const rels = pkg.rels(main), theme = readTheme(pkg.xml(linkOf(rels, 'theme'))), { styles, dxfs } = readStyles(pkg.xml(linkOf(rels, 'styles')), theme);
  const job = { pkg, styles, dxfs, theme, strings: readStrings(pkg.text(linkOf(rels, 'sharedStrings') || '') || ''), shift: yes(child(book, 'workbookPr')?.attrs.date1904) ? 1462 : 0, warnings: [], lost: new Map() };
  job.dates = styles.map((s) => isDateFormat(s.num || ''));
  const list = childrenOf(child(book, 'sheets'), 'sheet'), sheets = [], names = {};
  for (const s of list) {
    const part = rels.get(s.attrs['r:id'] ?? Object.entries(s.attrs).find(([k]) => k.endsWith(':id'))?.[1]);
    if (part?.type === 'worksheet') sheets.push(readSheet(job, s.attrs.name, part.target, /hidden/i.test(s.attrs.state || '')));
    else job.warnings.push(`「${s.attrs.name}」是圖表工作表，沒有匯入。`);
  }
  if (!sheets.length) throw new ImportError('這個檔案裡沒有工作表。');
  for (const n of childrenOf(child(book, 'definedNames'), 'definedName')) {
    const { name } = n.attrs;
    if (/^_xlnm|^_xleta/i.test(name) || yes(n.attrs.hidden) || !n.text || /#REF!|\[\d+\]/.test(n.text)) continue;
    try { compile(cleanFormula(n.text)); names[name] ??= '=' + cleanFormula(n.text); } catch { job.warnings.push(`名稱「${name}」看不懂，沒有匯入。`); }
  }
  for (const [why, cells] of job.lost) job.warnings.push(`有 ${cells.length} 格${why}（${cells.slice(0, 3).join('、')}${cells.length > 3 ? '…' : ''}）。`);
  if ([...pkg.files.keys()].some((k) => k.includes('/pivottables/'))) job.warnings.push('樞紐分析表只保留目前的數字，不能再展開調整。');
  if ([...pkg.files.keys()].some((k) => k.includes('/drawings/drawing') && pkg.text(k).includes('Anchor'))) job.warnings.push('圖片和圖表沒有匯入。');
  return { sheets, ...(Object.keys(names).length ? { names } : {}), warnings: job.warnings };
}

const RE_ESCAPED = /_x([0-9a-f]{4})_/gi;
const plain = (s) => (s.includes('_x') ? s.replace(RE_ESCAPED, (_, h) => String.fromCharCode(parseInt(h, 16))) : s).replace(/\r\n?/g, '\n');
function readStrings(src) {
  const out = [], r = new XmlReader(src);
  let text = '', inside = false, ruby = 0;
  for (;;) {
    const t = r.next();
    if (t === END) return out;
    if (t === OPEN) { if (r.name === 'si') text = ''; else if (r.name === 'rPh') ruby++; else if (r.name === 't') inside = !ruby; } else if (t === TEXT) { if (inside) text += r.text; } else if (r.name === 't') inside = false; else if (r.name === 'rPh') ruby--; else if (r.name === 'si') out.push(plain(text));
  }
}

/** 檔案裡的算式 → 我們的寫法：拿掉新函式的前綴，A1# 和 @ 換回平常的樣子。 */
export function cleanFormula(src) {
  if (!src.includes('_xl')) return src;
  return src.split(/("(?:[^"]|"")*")/).map((part, i) => (i % 2 ? part : part.replace(/_xlfn\.ANCHORARRAY\(([^()]+)\)/gi, '$1#').replace(/_xlfn\.SINGLE\(([^()]+)\)/gi, '@$1').replace(/_xl(?:fn|ws|pm|udf)\./gi, ''))).join('');
}
/** 算式我們算不算得出來；算不出來就保留檔案裡存的數字。 */
function reasonAgainst(src) {
  if (/\[\d+\]/.test(src)) return '用到別的檔案，已改成目前的數值';
  if (/\[[#@]|\w\[/.test(src.replace(/"[^"]*"/g, ''))) return '用到表格的欄位名稱，已改成目前的數值';
  try { const c = compile(src); return c.functions.every(findFunction) ? '' : '用到這裡沒有的函式，已改成目前的數值'; } catch { return '的算式看不懂，已改成目前的數值'; }
}

const SECOND = 1 / 86400;
/** 日期格式的數字 → '2026-12-24' 這種寫法；帶有毫秒或太早的就保留數字。 */
function dateRaw(n, code, shift) {
  const day = !['time', 'duration'].includes(dateForFormat(n, code).kind);
  let serial = day ? n + shift : n;
  if (serial < 0 || serial > 2958466) return n;
  if (day && !shift && serial >= 1 && serial < 60) serial += 1; // Excel 誤以為 1900 年有 2 月 29 日
  const seconds = serial * 86400, near = Math.round(seconds);
  if (Math.abs(seconds - near) > 0.02) return serial;
  const d = dateForFormat(near * SECOND, code), raw = rawOf(d instanceof DateValue ? new DateValue(near / 86400, d.kind) : d);
  return /s/i.test(code) || near % 60 === 0 || typeof raw !== 'string' ? raw : serial;
}

function readSheet(job, name, path, hidden) {
  const { pkg } = job, r = new XmlReader(pkg.text(path) || ''), rels = pkg.rels(path), table = new StyleTable(), ids = new Map();
  const s = { name, cells: {}, lines: [], widths: new Map(), heights: new Map(), hideRows: new Set(), hideCols: new Set(), colStyles: new Map(), rowStyles: new Map(), merges: [], cond: [], rules: [], links: {}, notes: {}, freeze: null, filter: null, rows: 0, cols: 0 };
  const styleOf = (i) => { const st = job.styles[i]; if (!st || !Object.keys(st).length) return null; if (!ids.has(i)) ids.set(i, table.add(st)); return ids.get(i); };
  const small = { mergeCells: readMerges, dataValidations: readValidations, conditionalFormatting: readConditional, hyperlinks: readLinks, autoFilter: readAutoFilter, sheetViews: readViews, cols: readCols, extLst: readExtras };
  for (let t = r.next(); t !== END; t = r.next()) {
    if (t !== OPEN) continue;
    if (r.name === 'sheetData') readCells(job, s, r, styleOf); else if (r.name === 'worksheet') continue; else if (r.name === 'sheetPr') s.color = readColor(child(r.node(), 'tabColor'), job.theme); else if (small[r.name]) small[r.name](s, r.node(), { job, rels, styleOf }); else r.skip();
  }
  const comments = pkg.xml(linkOf(rels, 'comments') || '');
  for (const c of childrenOf(child(comments, 'commentList'), 'comment')) { const text = noteText(c); if (text && readName(c.attrs.ref || '')) s.notes[c.attrs.ref] = text; }
  if (s.filter) for (const row of s.hideRows) { const b = parseRange(s.filter.range); if (s.filter.cols && row > b.r1 && row <= b.r2) s.hideRows.delete(row); } // 篩掉的列打開後會重新計算
  return finishSheet(s, table, hidden);
}
function noteText(node) {
  const runs = []; const walk = (n) => { if (n.name === 't') runs.push(n.text); else if (n.name !== 'rPh') n.children.forEach(walk); };
  walk(node);
  return plain(runs.join('')).replace(/^\[Threaded comment\][\s\S]*?Comment:\s*/, '').trim();
}
function finishSheet(s, table, hidden) {
  const fmt = {}, full = (k) => (k.includes(':') ? k : `${k}:${k}`);
  for (const [map, axis] of [[s.colStyles, 'col'], [s.rowStyles, 'row']]) for (const [k, id] of Object.entries(packSpans(map, axis))) fmt[full(k)] = id;
  for (const b of styleBlocks(s.lines)) fmt[rangeName(b)] = b.id;
  const hide = { ...(s.hideRows.size && { rows: packList(s.hideRows, 'row') }), ...(s.hideCols.size && { cols: packList(s.hideCols, 'col') }) };
  const out = { name: s.name, hidden, color: s.color, rows: Math.max(100, s.rows + 20), cols: Math.max(26, s.cols + 4), cells: s.cells, styles: table.list, fmt, widths: packSpans(s.widths, 'col'), heights: packSpans(s.heights, 'row'), merges: s.merges, freeze: s.freeze, hide, cond: s.cond.map(({ priority, ...rule }) => rule), rules: s.rules, filter: s.filter, links: s.links, notes: s.notes };
  for (const k of Object.keys(out)) if (k !== 'cells' && (!out[k] || (typeof out[k] === 'object' && !Object.keys(out[k]).length))) delete out[k];
  return out;
}

// ── 儲存格 ──
function readCells(job, s, r, styleOf) {
  const shared = new Map();
  let row = -1, col = -1;
  for (let t = r.next(); t !== END; t = r.next()) {
    if (t === CLOSE) { if (r.name === 'sheetData') return; continue; }
    if (t !== OPEN) continue;
    if (r.name === 'row') {
      row = r.attr('r') ? +r.attr('r') - 1 : row + 1; col = -1;
      const ht = r.attr('ht'), st = r.attr('s');
      if (ht && yes(r.attr('customHeight'))) s.heights.set(row, Math.round(ht * 4 / 3));
      if (yes(r.attr('hidden'))) s.hideRows.add(row);
      if (st && yes(r.attr('customFormat'))) { const id = styleOf(+st); if (id !== null) s.rowStyles.set(row, id); }
    } else if (r.name === 'c') {
      const ref = r.attr('r'), at = ref ? readName(ref) : null;
      if (at) [row, col] = at; else col++;
      readCell(job, s, r, row, col, shared, styleOf);
    }
  }
}
function readCell(job, s, r, row, col, shared, styleOf) {
  const type = r.attr('t') || 'n', xf = +(r.attr('s') || 0);
  let v = null, inline = '', f = null, fType = '', si = null, area = '';
  for (let t = r.next(); t !== END && !(t === CLOSE && r.name === 'c'); t = r.next()) {
    if (t !== OPEN) continue;
    if (r.name === 'v') v = textOf(r); else if (r.name === 'f') { fType = r.attr('t') || ''; si = r.attr('si'); area = r.attr('ref') || ''; f = textOf(r); } else if (r.name === 'is') inline = plain(r.node().children.filter((n) => n.name !== 'rPh').map((n) => (n.name === 't' ? n.text : n.children.filter((x) => x.name === 't').map((x) => x.text).join(''))).join('')); else r.skip();
  }
  s.rows = Math.max(s.rows, row + 1); s.cols = Math.max(s.cols, col + 1);
  const id = styleOf(xf);
  if (id !== null) (s.lines[row] ??= [])[col] = { style: id };
  if (fType === 'array' && area) (s.arrays ??= []).push({ ...parseRange(area), from: `${row},${col}` });
  const value = valueRaw(job, type, v, inline, xf), raw = f === null ? value : formulaRaw(job, s, { f, fType, si, row, col, value, area });
  const covered = f === null && s.arrays?.some((a) => row >= a.r1 && row <= a.r2 && col >= a.c1 && col <= a.c2); // 展開出來的結果，讓算式自己算
  if (raw !== null && !covered) s.cells[cellName(row, col)] = raw;

  function formulaRaw(jobs, sheet, x) {
    let src = cleanFormula(x.f);
    if (x.fType === 'shared') {
      if (src) shared.set(x.si, { src, row: x.row, col: x.col });
      else { const m = shared.get(x.si); if (!m) return x.value; src = shiftFormula('=' + m.src, x.row - m.row, x.col - m.col).slice(1); }
    } else if (x.fType === 'dataTable' || !src) return x.value;
    const why = reasonAgainst('=' + src);
    if (!why) return '=' + src;
    if (!jobs.lost.has(why)) jobs.lost.set(why, []);
    jobs.lost.get(why).push(`${sheet.name}!${cellName(x.row, x.col)}`);
    if (x.fType === 'array') sheet.arrays.pop();
    return x.value ?? (why.includes('函式') ? '=' + src : textRaw('=' + src)); // 檔案裡沒存結果時，至少把算式留下來
  }
}
function textOf(r) { let out = ''; for (let t = r.next(); t !== CLOSE && t !== END; t = r.next()) if (t === TEXT) out += r.text; else if (t === OPEN) r.skip(); return out; }
function valueRaw(job, type, v, inline, xf) {
  if (type === 'inlineStr') return textRaw(inline);
  if (v === null) return null;
  if (type === 's') return textRaw(job.strings[+v] ?? '');
  if (type === 'str') return textRaw(plain(v));
  if (type === 'b') return yes(v);
  if (type === 'e') return rawOf(new CalcError(v));
  if (type === 'd') return v.replace(/(T\d\d:\d\d(?::\d\d)?).*$/, '$1');
  const n = Number(v);
  if (v === '' || !Number.isFinite(n)) return v === '' ? null : textRaw(v);
  return job.dates[xf] ? dateRaw(n, job.styles[xf].num, job.shift) : n;
}

// ── 表格以外的設定 ──
function readMerges(s, node) { for (const m of childrenOf(node, 'mergeCell')) { const b = parseRange(m.attrs.ref || ''); if (b && (b.r1 !== b.r2 || b.c1 !== b.c2)) s.merges.push(rangeName(b)); } }
function readCols(s, node, { styleOf }) {
  for (const c of childrenOf(node, 'col')) {
    const a = +c.attrs.min - 1, b = Math.min(+c.attrs.max - 1, a + 2000), id = c.attrs.style ? styleOf(+c.attrs.style) : null;
    for (let i = a; i <= b; i++) {
      if (yes(c.attrs.hidden)) s.hideCols.add(i);
      else if (c.attrs.width && yes(c.attrs.customWidth) && b - a < 200) s.widths.set(i, Math.round(+c.attrs.width * 7));
      if (id !== null && b - a < 1000) s.colStyles.set(i, id);
    }
  }
}
function readViews(s, node) {
  const p = child(child(node, 'sheetView'), 'pane');
  if (!p || !/frozen/i.test(p.attrs.state || '')) return;
  const rows = Math.trunc(+(p.attrs.ySplit || 0)), cols = Math.trunc(+(p.attrs.xSplit || 0));
  s.freeze = { ...(rows && { rows }), ...(cols && { cols }) };
}
const RE_SAFE = /^(?:https?:|mailto:|tel:)/i;
function readLinks(s, node, { rels, job }) {
  for (const h of childrenOf(node, 'hyperlink')) {
    const b = parseRange(h.attrs.ref || ''), out = rels.get(h.attrs['r:id']), url = out?.target, place = h.attrs.location;
    if (!b) continue;
    const link = url && RE_SAFE.test(url) ? url + (place ? '#' + place : '') : !url && place ? '#' + place : '';
    if (link) s.links[cellName(b.r1, b.c1)] = link; else if (url) job.warnings.push(`${s.name}!${cellName(b.r1, b.c1)} 的連結不是網址，沒有匯入。`);
  }
}
const FILTER_PERIODS = new Set(['today', 'yesterday', 'tomorrow', 'lastWeek', 'thisWeek', 'nextWeek', 'lastMonth', 'thisMonth', 'nextMonth', 'lastYear', 'thisYear', 'nextYear']);
const FILTER_OPS = dict({ equal: '=', notEqual: '<>', greaterThan: '>', greaterThanOrEqual: '>=', lessThan: '<', lessThanOrEqual: '<=' });
function readAutoFilter(s, node, { job }) {
  const b = parseRange(node.attrs.ref || ''), cols = {};
  if (!b) return;
  for (const c of childrenOf(node, 'filterColumn')) {
    const key = colName(b.c1 + +c.attrs.colId), how = c.children.length ? filterHow(c.children[0], datesIn(s, key, b.r1 + 1, b.r2) ? (n) => dateRaw(n, 'yyyy/m/d', job.shift) : (n) => n) : undefined;
    if (how) cols[key] = how; else if (how === null) job.warnings.push(`「${s.name}」${key} 欄的篩選方式這裡沒有，已經取消。`);
  }
  s.filter = { range: rangeName(b), ...(Object.keys(cols).length && { cols }) };
}
/** 這一欄放的是不是日期：看第一個有內容的格子。是的話，條件裡的序號要換回日期才看得懂。 */
function datesIn(s, col, r1, r2) {
  for (let r = r1; r <= Math.min(r2, r1 + 200); r++) { const v = s.cells[`${col}${r + 1}`]; if (v !== undefined) return /^\d{4}-\d\d-\d\d/.test(v); }
  return false;
}
/** 一欄的篩選方式換成我們的寫法；這裡沒有的回 null。 */
function filterHow({ name, attrs, children }, number) {
  if (name === 'filters') {
    const days = children.filter((n) => n.name === 'dateGroupItem').map(dateGroup), show = [...children.filter((n) => n.name === 'filter').map((f) => f.attrs.val), ...(yes(attrs.blank) ? [''] : [])];
    const any = [...days, ...(show.length ? [{ show }] : [])];
    return any.length === 1 ? any[0] : any.length ? { any } : { show };
  }
  if (name === 'customFilters') { const list = children.map((n) => customFilter(n, number)); return !list.every(Boolean) ? null : list.length === 1 ? list[0] : { [yes(attrs.and) ? 'all' : 'any']: list }; }
  if (name === 'top10') return { [no(attrs.top) ? 'bottom' : 'top']: +attrs.val, ...(yes(attrs.percent) && { percent: true }) };
  return name === 'dynamicFilter' && FILTER_PERIODS.has(attrs.type) ? { op: 'date', value: attrs.type } : null;
}
/** 勾選年、月、日的篩選 → 從哪一刻到哪一刻。沒寫到的部分，開頭補最小、結尾補最大。 */
function dateGroup({ attrs: a }) {
  const two = (k, d) => String(a[k] ?? d).padStart(2, '0'), from = `${a.year}-${two('month', 1)}-${two('day', 1)}`, to = `${a.year}-${two('month', 12)}-${two('day', daysInMonth(+a.year, +(a.month ?? 12)))}`;
  if (a.hour !== undefined) return { op: 'between', value: `${from}T${two('hour')}:${two('minute', '00')}:${two('second', '00')}`, value2: `${to}T${two('hour')}:${two('minute', 59)}:${two('second', 59)}` };
  return from === to ? { op: '=', value: from } : { op: 'between', value: from, value2: to };
}
const RE_WILD = /^(\*?)((?:~[*?~]|~(?![*?~])|[^*?~])*)(\*?)$/; // ~* 是真的星號
function customFilter({ attrs: { operator = 'equal', val = '' } }, number) {
  const op = FILTER_OPS[operator] || '=', not = op === '<>', typed = (v) => (v !== '' && Number.isFinite(+v) ? number(+v) : v);
  if (op !== '=' && !not) return { op, value: typed(val) };
  if (!val.trim()) return { op: not ? 'notBlank' : 'blank' };
  const m = RE_WILD.exec(val), value = m && m[2].replace(/~([*?~])/g, '$1');
  if (!m || (not && !m[1] !== !m[3])) return null; // 星號在中間、「開頭不是」這兩種沒有對應的條件
  if (m[1] || m[3]) return { op: m[1] && m[3] ? (not ? 'notContains' : 'contains') : m[3] ? 'starts' : 'ends', value };
  return { op, value: typed(value) };
}

const RANGE_OPS = dict({ between: 'between', notBetween: 'notBetween', equal: '=', notEqual: '<>', greaterThan: '>', greaterThanOrEqual: '>=', lessThan: '<', lessThanOrEqual: '<=' });
const TYPES = dict({ whole: 'integer', decimal: 'number', date: 'date', time: 'time', textLength: 'length', custom: 'formula', list: 'list' });
const sqref = (text) => String(text || '').trim().split(/\s+/).filter((x) => parseRange(x)).join(',');
/** 公式欄位：固定的數字或文字直接當值，其他是算式。日期的序號換回日期。 */
function operand(text, type) {
  const src = cleanFormula(text.trim());
  if (src === '') return undefined;
  if (Number.isFinite(+src)) return type === 'date' || type === 'time' ? dateRaw(+src, type === 'time' ? 'h:mm' : 'yyyy/m/d', 0) : +src;
  const str = /^"((?:[^"]|"")*)"$/.exec(src);
  return str ? str[1].replace(/""/g, '"') : '=' + src;
}
function readValidations(s, node) { for (const v of childrenOf(node, 'dataValidation')) addValidation(s, v, v.attrs.sqref ?? child(v, 'sqref')?.text); }
function addValidation(s, v, where) {
  const a = v.attrs, type = TYPES[a.type], range = sqref(where), body = (k) => { const f = child(v, k); return f ? (child(f, 'f')?.text ?? f.text) : ''; };
  if (!type || !range) return;
  const rule = { range, type };
  if (type === 'list') {
    const f = operand(body('formula1'), 'list');
    if (f === undefined) return;
    if (typeof f === 'string' && f[0] === '=') rule.source = f; else rule.values = String(f).split(',').map((x) => x.trim()).filter(Boolean);
    if (yes(a.showDropDown)) rule.arrow = false; // 名稱跟意思相反：1 是「不要」顯示下拉
    if (/^TRUE,FALSE$/i.test(rule.values?.join() || '')) { rule.type = 'checkbox'; delete rule.values; } // Excel 沒有核取方塊的驗證，存成這兩個選項
  } else if (type === 'formula') rule.formula = '=' + cleanFormula(body('formula1'));
  else { rule.op = RANGE_OPS[a.operator || 'between']; rule.value = operand(body('formula1'), type); if (/between/i.test(rule.op)) rule.value2 = operand(body('formula2'), type) ?? rule.value; }
  if (a.error) rule.message = a.error;
  if ((a.errorStyle && a.errorStyle !== 'stop') || !yes(a.showErrorMessage)) rule.soft = true;
  if (!yes(a.allowBlank) && type !== 'list') rule.blank = false;
  s.rules.push(rule);
}

const PERIODS = dict({ today: 'today', yesterday: 'yesterday', tomorrow: 'tomorrow', last7Days: 'last7', lastWeek: 'lastWeek', thisWeek: 'thisWeek', nextWeek: 'nextWeek', lastMonth: 'lastMonth', thisMonth: 'thisMonth', nextMonth: 'nextMonth' });
const TEXT_OPS = dict({ containsText: 'contains', notContainsText: 'notContains', beginsWith: 'starts', endsWith: 'ends' });
const FLAT_OPS = dict({ containsBlanks: 'blank', notContainsBlanks: 'notBlank', containsErrors: 'error', notContainsErrors: 'notError', duplicateValues: 'duplicate', uniqueValues: 'unique' });
const level = (n) => { const { type, val } = n.attrs; return type === 'min' || type === 'autoMin' ? 'min' : type === 'max' || type === 'autoMax' ? 'max' : type === 'percent' ? `${val}%` : type === 'percentile' ? `p${val}` : Number.isFinite(+val) ? +val : 'min'; };
function readConditional(s, node, { job }) {
  const range = sqref(node.attrs.sqref);
  if (!range) return;
  for (const c of childrenOf(node, 'cfRule')) { const rule = conditionalRule(c, job); if (rule) s.cond.push({ priority: +c.attrs.priority || 0, range, ...rule }); else job.warnings.push(`「${s.name}」${range} 有一條條件格式這裡沒有，沒有匯入。`); }
  s.cond.sort((a, b) => a.priority - b.priority);
}
function conditionalRule(c, job) {
  const a = c.attrs, style = job.dxfs[+a.dxfId] || {}, f = childrenOf(c, 'formula').map((x) => x.text), stop = yes(a.stopIfTrue) ? { stop: true } : {};
  if (a.type === 'cellIs') return { op: RANGE_OPS[a.operator], value: operand(f[0] || ''), ...(/between/i.test(a.operator) && { value2: operand(f[1] || '') }), style, ...stop };
  if (a.type === 'expression') return { op: 'formula', formula: '=' + cleanFormula(f[0] || ''), style, ...stop };
  if (TEXT_OPS[a.type]) return { op: TEXT_OPS[a.type], value: a.text ?? '', style, ...stop };
  if (FLAT_OPS[a.type]) return { op: FLAT_OPS[a.type], style, ...stop };
  if (a.type === 'timePeriod' && PERIODS[a.timePeriod]) return { op: 'date', value: PERIODS[a.timePeriod], style, ...stop };
  if (a.type === 'top10') return { op: yes(a.bottom) ? 'bottom' : 'top', value: +(a.rank || 10), ...(yes(a.percent) && { percent: true }), style, ...stop };
  if (a.type === 'aboveAverage' && !a.stdDev) return { op: no(a.aboveAverage) ? 'below' : 'above', style, ...stop };
  const [body] = c.children, points = childrenOf(body, 'cfvo'), colors = childrenOf(body, 'color').map((x) => readScaleColor(x, job));
  if (a.type === 'colorScale') return { op: 'scale', points: points.map((p, i) => ({ at: level(p), color: colors[i] })) };
  if (a.type === 'dataBar') { const [lo, hi] = points.map(level); return { op: 'bar', color: colors[0], ...(lo !== 'min' && { min: lo }), ...(hi !== 'max' && { max: hi }), ...(no(body.attrs.showValue) && { only: true }) }; }
  if (a.type === 'iconSet') return { op: 'icons', set: ICONS[body.attrs.iconSet || '3TrafficLights1'] || `${points.length}arrows`, at: points.slice(1).map(level), ...(yes(body.attrs.reverse) && { reverse: true }), ...(no(body.attrs.showValue) && { only: true }) };
  return null;
}
const readScaleColor = (n, job) => { const { rgb, theme } = n.attrs; return '#' + (rgb ? rgb.slice(-6) : job.theme[+theme] || '000000').toUpperCase(); };
export const ICONS = dict({ '3Arrows': '3arrows', '3ArrowsGray': '3arrows', '3TrafficLights1': '3lights', '3TrafficLights2': '3lights', '3Signs': '3signs', '3Symbols': '3symbols', '3Symbols2': '3symbols', '3Flags': '3flags', '3Stars': '3stars', '3Triangles': '3arrows', '4Arrows': '4arrows', '4ArrowsGray': '4arrows', '4Rating': '4bars', '4RedToBlack': '4lights', '4TrafficLights': '4lights', '5Arrows': '5arrows', '5ArrowsGray': '5arrows', '5Rating': '5bars', '5Quarters': '5quarters', '5Boxes': '5bars' });

/** 新版 Excel 把「清單來源在別張工作表」的驗證放在擴充區。 */
function readExtras(s, node) {
  const walk = (n) => { if (n.name === 'dataValidations') readValidations(s, n); else n.children.forEach(walk); };
  walk(node);
}
