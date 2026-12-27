// 試算表與 CSV／TSV 的轉換。保留分隔文字的共用入口。
import { parseInput } from './input.mjs';
import { compile } from './parser.mjs';
import { StyleTable, mergeStyle, styleBlocks } from './styles.mjs';
import { cellName, rangeName } from './refs.mjs';
import { decodeText, parseDelimited, toDelimited } from './delimited.mjs';
import { codeColumns } from './records.mjs';

export { decodeText, detectDelimiter, parseDelimited, toDelimited } from './delimited.mjs';

const RE_SIMPLE = /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,15})?$/, RE_EXCEL_TEXT = /^="([^"]*)"$/;
/** 檔案裡的一格 → { raw, num }。="00123" 是保留開頭零的常見寫法，直接當文字。 */
function readField(s, options) {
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
  // 帳單常重複同一天、同一家商店或同一分類。只在本次匯入重用短欄位的判讀，
  // 編號欄與指定純文字的欄位仍各自處理。一般金額直接轉換，不佔用快取。
  const common = new Map(), options = { year };
  function field(s) {
    if (RE_SIMPLE.test(s)) return { raw: Number(s) };
    if (s.length > 128) return readField(s, options);
    const known = common.get(s);
    if (known) return known;
    const value = readField(s, options);
    if (common.size < 2048) common.set(s, value);
    return value;
  }
  let wide = 0;
  rows.forEach((row, r) => {
    wide = Math.max(wide, row.length);
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '') continue;
      const code = codes.has(c) && /^\s*\d+\s*$/.test(row[c]);
      const { raw, num } = text || code ? parseInput(code ? row[c].trim() : row[c], { asText: true }) : field(row[c]);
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
