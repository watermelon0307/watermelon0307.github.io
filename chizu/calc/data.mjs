// 資料格式互轉：CSV ↔ JSON、YAML ↔ JSON、從貼上的文字認出表格。
import { parseDelimited, toDelimited } from './csv.mjs';
import { DataError, jsonToRows, rowsToJson } from './records.mjs';
import { readJson } from './json.mjs';

export { YamlError, jsonToYaml, yamlToJson } from './yaml.mjs';
export { DataError, jsonToRows, rowsToJson } from './records.mjs';
export { detectTable } from './table.mjs';
export { readJson } from './json.mjs';

/** 給的是一段 JSON 文字就先讀出來；寫錯丟 DataError，說明是第幾行。 */
function dataOf(input) {
  if (typeof input !== 'string') return input;
  const r = readJson(input);
  if (!r.ok) throw new DataError(r.error);
  return r.value;
}

/**
 * CSV／TSV → 物件陣列。input 是字串或 Uint8Array（會認 UTF-8、UTF-16、Big5），分隔符號不指定就自動認。
 * typed：數字與 true／false 換成真的值，空白是 null；001、0912… 這種編號整欄保留文字，日期也是文字。
 * header:false 沒有標題列，回傳二維陣列；nested:true 把「地址.城市」還原成一層一層。
 */
export function csvToJson(input, { header = true, typed = true, nested = false, delimiter = null } = {}) {
  return rowsToJson(parseDelimited(input, { delimiter }).rows, { header, typed, nested });
}

/**
 * 物件陣列（或 JSON 文字）→ CSV。巢狀的欄名用點接起來；arrays 是清單的寫法：'join'「a; b」、'json'、'index' 一項一欄。
 * columns 指定欄與順序（名稱或 { key, title }）；header:false 不寫標題列；bom:true 給 Excel 開的檔案用；guard:true 避免文字被別的軟體當成算式。
 */
export function jsonToCsv(data, { delimiter = ',', arrays = 'join', columns = null, header = true, bom = false, guard = false, newline = '\r\n' } = {}) {
  const table = jsonToRows(dataOf(data), { arrays, columns }), rows = header && table.columns ? [table.columns, ...table.rows] : table.rows;
  if (!rows.length || !rows.some((r) => r.length)) return '';
  return (bom ? '\ufeff' : '') + toDelimited(rows, delimiter, { newline, guard, show: (v) => (v === null ? '' : String(v)) }) + newline;
}
