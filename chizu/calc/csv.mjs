// CSV／TSV 的讀寫：引號、欄位裡的換行、BOM、舊的 Big5 檔、自動認分隔符號。
import { parseInput } from './input.mjs';
import { compile } from './parser.mjs';
import { StyleTable, mergeStyle, styleBlocks } from './styles.mjs';
import { cellName, rangeName } from './refs.mjs';
import { toText } from './values.mjs';
import { codeColumns } from './records.mjs';

const DELIMITERS = [',', '\t', ';', '|'];
const LF = 10, CR = 13, QUOTE = 34;

/** 位元組 → { text, encoding }。有 BOM 照 BOM；不是合法的 UTF-8 就當 Big5（台灣舊系統常見）。 */
export function decodeText(bytes) {
  if (typeof bytes === 'string') return { text: bytes.charCodeAt(0) === 0xFEFF ? bytes.slice(1) : bytes, encoding: 'utf-8' };
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0xFF && b[1] === 0xFE) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
  if (b[0] === 0xFE && b[1] === 0xFF) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), encoding: 'utf-8' }; } catch { return { text: new TextDecoder('big5').decode(b), encoding: 'big5' }; }
}

/** 一列一列讀，直到 limit 列為止。從 start 開始，回傳 { rows, end, broken }。 */
function scan(src, delimiter, start = 0, limit = Infinity) {
  const rows = [], n = src.length, D = delimiter.charCodeAt(0);
  let i = start, row = [], broken = 0, hasQuotes = src.indexOf('"', start) >= 0;
  while (i < n) {
    if (hasQuotes && src.charCodeAt(i) === QUOTE) {
      const field = quoted(src, i, D);
      if (field) { row.push(field.text); i = field.end; } else { broken++; hasQuotes = src.indexOf('"', i + 1) >= 0; const e = plainEnd(src, i, D); row.push(src.slice(i, e)); i = e; }
    } else { const e = plainEnd(src, i, D); row.push(src.slice(i, e)); i = e; }
    const c = src.charCodeAt(i);
    if (c === D) { i++; if (i >= n) row.push(''); continue; }
    if (c === CR && src.charCodeAt(i + 1) === LF) i++;
    i++;
    rows.push(row); row = [];
    if (rows.length >= limit) return { rows, end: i, broken };
  }
  if (row.length) rows.push(row);
  return { rows, end: i, broken };
}
function plainEnd(src, i, D) {
  for (; i < src.length; i++) { const c = src.charCodeAt(i); if (c === D || c === LF || c === CR) return i; }
  return i;
}
/** 引號包起來的欄位。沒有結尾的引號就回 null，當成一般文字，免得把後面整個檔案吞掉。 */
function quoted(src, i, D) {
  let text = '', from = i + 1;
  for (;;) {
    const q = src.indexOf('"', from);
    if (q < 0) return null;
    text += src.slice(from, q);
    const next = src.charCodeAt(q + 1);
    if (next === QUOTE) { text += '"'; from = q + 2; continue; }
    if (q + 1 >= src.length || next === D || next === LF || next === CR) return { text, end: q + 1 };
    // 結尾引號後面還有字（不標準的寫法）：到下一個分隔為止都算同一欄
    const e = plainEnd(src, q + 1, D);
    return { text: text + src.slice(q + 1, e), end: e };
  }
}

/** 猜分隔符號：前 40 列裡，哪一個切出來的欄數最一致、而且不只一欄。 */
export function detectDelimiter(text) {
  const head = text.length > 200000 ? text.slice(0, 200000) : text;
  let best = { score: 0, d: ',' };
  for (const d of DELIMITERS) {
    const { rows } = scan(head, d, 0, 40), counts = rows.filter((r) => r.length > 1 || r[0].trim() !== '').map((r) => r.length);
    if (!counts.length) continue;
    const tally = new Map();
    for (const c of counts) tally.set(c, (tally.get(c) || 0) + 1);
    const [width, times] = [...tally].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    if (width < 2) continue;
    const score = times / counts.length * 100 + Math.min(width, 20) * 0.5 + (d === '\t' ? 3 : 0);
    if (score > best.score) best = { score, d };
  }
  return best.d;
}

/**
 * 分隔文字 → { rows: 字串的二維陣列, delimiter, broken }。broken 是引號沒關好的欄位數。
 * 第一列是 sep=; 時照它的（Excel 的寫法）。最後的空白列會去掉。
 */
export function parseDelimited(input, { delimiter = null } = {}) {
  let text = decodeText(input).text, d = delimiter;
  const hint = /^sep=(.)\r?\n/i.exec(text);
  if (hint) { d ??= hint[1]; text = text.slice(hint[0].length); }
  d ??= detectDelimiter(text);
  const { rows, broken } = scan(text, d);
  while (rows.length && rows[rows.length - 1].every((c) => c === '')) rows.pop();
  return { rows, delimiter: d, broken };
}

const needsQuotes = (s, d) => s.includes(d) || s.includes('"') || s.includes('\n') || s.includes('\r') || /^\s|\s$/.test(s);
/** 二維陣列 → 分隔文字。guard：= + - @ 開頭的文字前面加單引號，避免別的軟體打開時當成算式執行。show：不是文字的值怎麼寫。 */
export function toDelimited(rows, delimiter = ',', { newline = '\r\n', guard = false, show = toText } = {}) {
  const cell = (v) => {
    let s = typeof v === 'string' ? v : show(v);
    if (guard && typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return needsQuotes(s, delimiter) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(delimiter)).join(newline);
}

const RE_SIMPLE = /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,15})?$/, RE_EXCEL_TEXT = /^="([^"]*)"$/;
/** 檔案裡的一格 → { raw, num }。="00123" 是保留開頭零的常見寫法，直接當文字。 */
function readField(s, options) {
  if (RE_SIMPLE.test(s)) return { raw: Number(s) };
  if (s[0] === '=') {
    const text = RE_EXCEL_TEXT.exec(s);
    if (text) return parseInput("'" + text[1]);
    try { compile(s); } catch { return parseInput("'" + s); }
  }
  if (s[0] === "'" || s[0] === '+' || s[0] === '-') { const r = parseInput(s, options); return typeof r.raw === 'string' && r.raw[0] === '=' ? parseInput("'" + s) : r; }
  return parseInput(s, options);
}

/**
 * CSV／TSV → 可以給 new Book() 的資料。input 是字串或 Uint8Array。
 * 選項：name 工作表名稱、delimiter 指定分隔符號（不給就自動認）、text:true 全部當文字、year 補「12/24」這種日期的年份、maxRows。
 */
export function fromCSV(input, { name = '', delimiter = null, text = false, year = null, maxRows = 1048576 } = {}) {
  const { encoding } = decodeText(input instanceof Uint8Array ? input : ''), { rows, delimiter: used, broken } = parseDelimited(input, { delimiter }), warnings = [];
  if (broken) warnings.push(`有 ${broken} 個欄位的引號沒有關好，已經當成一般文字讀進來。`);
  if (rows.length > maxRows) { warnings.push(`檔案有 ${rows.length} 列，超過上限，只讀了前 ${maxRows} 列。`); rows.length = maxRows; }
  // 同一欄有 001 這種編號時，裡面的 100 也留成文字，才不會有的是字、有的是數字
  const cells = {}, styles = new StyleTable(), lines = [], ids = new Map(), codes = codeColumns(rows);
  let wide = 0;
  rows.forEach((row, r) => {
    wide = Math.max(wide, row.length);
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '') continue;
      const code = codes.has(c) && /^\s*\d+\s*$/.test(row[c]);
      const { raw, num } = text || code ? parseInput(code ? row[c].trim() : row[c], { asText: true }) : readField(row[c], { year });
      if (raw === null) continue;
      cells[cellName(r, c)] = raw;
      if (!num) continue;
      if (!ids.has(num)) ids.set(num, styles.add(mergeStyle({}, { num })));
      (lines[r] ??= [])[c] = { style: ids.get(num) };
    }
  });
  const fmt = Object.fromEntries(styleBlocks(Array.from(lines)).map((b) => [rangeName(b), b.id]));
  const sheet = { name, rows: Math.max(100, rows.length), cols: Math.max(26, wide), cells, ...(styles.list.length && { styles: styles.list, fmt }) };
  return { sheets: [sheet], warnings, delimiter: used, encoding };
}

/**
 * 工作表 → CSV 文字。選項：delimiter、range（預設有內容的範圍）、as:'text'（畫面上的字）或 'value'（沒有格式的值）、
 * bom（加在最前面，Excel 才會認得中文，預設加）、guard、newline、visible:true 只匯出沒被篩掉的列。
 */
export function toCSV(sheet, { delimiter = ',', range = null, as = 'text', bom = true, guard = false, newline = '\r\n', visible = false } = {}) {
  const box = range ? sheet.clip(range) : sheet.bounds();
  if (!box) return bom ? '\uFEFF' : '';
  const from = range ? box : { ...box, r1: 0, c1: 0 };
  let rows = as === 'value' ? sheet.values(from) : sheet.texts(from);
  if (visible) rows = rows.filter((_, i) => !sheet.isHidden(from.r1 + i));
  return (bom ? '\uFEFF' : '') + toDelimited(rows, delimiter, { newline, guard }) + newline;
}
