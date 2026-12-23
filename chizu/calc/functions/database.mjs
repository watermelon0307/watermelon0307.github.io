// 資料庫函式：資料範圍第一列是欄位名，條件也寫在格子裡（同一列都要符合，不同列符合一列就算）。
import { define } from './registry.mjs';
import { CalcError, Grid, isBlank, isNumeric, toText } from '../values.mjs';
import { criterion } from './criteria.mjs';
import { deviation } from './stats.mjs';
import { fail, likeDate, mean, need, sum } from './shared.mjs';

const label = (v) => toText(v ?? '').trim().toLowerCase();
function columnOf(data, field) {
  if (isNumeric(field)) { const c = Math.trunc(+field) - 1; need(c >= 0 && c < data.cols, `資料只有 ${data.cols} 欄。`, '#VALUE!'); return c; }
  const want = label(field);
  for (let c = 0; c < data.cols; c++) if (label(data.at(0, c)) === want) return c;
  return fail('#VALUE!', `資料的第一列沒有「${toText(field)}」這個欄位。`);
}
/** 條件格只寫文字時是「開頭是」，要完全一樣就寫成 ="=文字"，跟 Excel 的進階篩選一樣。 */
const testOf = (v) => (typeof v === 'string' && v && !/^[<>=≤≥≠]/.test(v) ? criterion(/[*?~]$/.test(v) ? v : `${v}*`) : criterion(v));
const matcher = (v) => { const plain = criterion(v), starts = testOf(v); return typeof v === 'string' ? (x) => plain(x) || starts(x) : plain; };

function matchedRows(data, criteria) {
  need(criteria.rows >= 2, '條件至少要兩列：第一列是欄位名，下面是條件。', '#VALUE!');
  const rules = [];
  for (let r = 1; r < criteria.rows; r++) {
    const line = [];
    for (let c = 0; c < criteria.cols; c++) { const v = criteria.at(r, c); if (v instanceof CalcError) throw v; if (!isBlank(v)) line.push([columnOf(data, criteria.at(0, c)), matcher(v)]); }
    rules.push(line);
  }
  const out = [];
  for (let r = 1; r < data.rows; r++) if (rules.some((line) => line.every(([c, test]) => test(data.at(r, c))))) out.push(r);
  return out;
}
/** 符合條件的那幾列，指定欄位的內容（錯誤值會往外丟）。 */
function picked(data, field, criteria) {
  const rows = matchedRows(data, criteria), c = columnOf(data, field);
  return rows.map((r) => { const v = data.at(r, c); if (v instanceof CalcError) throw v; return v; }).filter((v) => !isBlank(v));
}
const numbers = (...args) => picked(...args).filter(isNumeric);
const values = (...args) => numbers(...args).map(Number);
const nonEmpty = (list) => { need(list.length, '沒有符合條件的數字。', '#DIV/0!'); return list; };
function extreme(list, better) { let best = null; for (const v of list) if (best === null || better(+v, +best)) best = v; return best ?? 0; }

const DATA = '{"品項","金額";"米",300;"麵",60;"米粉",80}', WANT = '{"品項";"米"}', ARGS = '資料範圍, 欄位, 條件範圍';
const entry = (name, desc, example, result, fn) => [name, ARGS, desc, `${name}(${example})`, result, 'gvg', fn];
define('條件彙總', [
  entry('DSUM', '符合條件範圍的才加總；資料和條件的第一列都是欄位名', `${DATA}, "金額", ${WANT}`, '380', (...a) => sum(values(...a))),
  entry('DAVERAGE', '符合條件範圍的平均', `${DATA}, "金額", ${WANT}`, '190', (...a) => { const l = nonEmpty(numbers(...a)); return likeDate(mean(l.map(Number)), l[0]); }),
  ['DCOUNT', '資料範圍, [欄位], 條件範圍', '符合條件範圍的有幾個數字', `DCOUNT(${DATA}, "金額", ${WANT})`, '2', 'gvg', (d, f, c) => (isBlank(f) ? matchedRows(d, c).length : numbers(d, f, c).length)],
  ['DCOUNTA', '資料範圍, [欄位], 條件範圍', '符合條件範圍的有幾格不是空白', `DCOUNTA(${DATA}, "品項", ${WANT})`, '2', 'gvg', (d, f, c) => (isBlank(f) ? matchedRows(d, c).length : picked(d, f, c).length)],
  entry('DMAX', '符合條件範圍裡最大的', `${DATA}, "金額", ${WANT}`, '300', (...a) => extreme(numbers(...a), (x, y) => x > y)),
  entry('DMIN', '符合條件範圍裡最小的', `${DATA}, "金額", ${WANT}`, '80', (...a) => extreme(numbers(...a), (x, y) => x < y)),
  entry('DGET', '符合條件範圍的那一筆；剛好一筆才有結果', `${DATA}, "金額", {"品項";"麵"}`, '60', (d, f, c) => { const rows = matchedRows(d, c); need(rows.length, '沒有符合條件的資料。', '#VALUE!'); need(rows.length === 1, `有 ${rows.length} 筆符合條件，DGET 只能剛好一筆。`); return d.at(rows[0], columnOf(d, f)); }),
  entry('DPRODUCT', '符合條件範圍的全部乘起來', `${DATA}, "金額", ${WANT}`, '24000', (...a) => { const l = values(...a); return l.length ? l.reduce((x, y) => x * y, 1) : 0; }),
  entry('DSTDEV', '符合條件範圍的樣本標準差', `${DATA}, "金額", ${WANT}`, '155.5634919', (...a) => Math.sqrt(deviation(values(...a), 1))),
  entry('DSTDEVP', '符合條件範圍的母體標準差', `${DATA}, "金額", ${WANT}`, '110', (...a) => Math.sqrt(deviation(values(...a), 0))),
  entry('DVAR', '符合條件範圍的樣本變異數', `${DATA}, "金額", ${WANT}`, '24200', (...a) => deviation(values(...a), 1)),
  entry('DVARP', '符合條件範圍的母體變異數', `${DATA}, "金額", ${WANT}`, '12100', (...a) => deviation(values(...a), 0))
]);
