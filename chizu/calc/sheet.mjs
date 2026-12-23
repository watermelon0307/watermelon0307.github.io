// 試算表的入口：模型、CSV、XLSX 都從這裡拿。
//
//   const book = new Book(savedJson, { now: '2026-12-24T09:00:00+08:00' });
//   const s = book.sheets[0];
//   s.set('A1', '1,200'); s.set('B1', '=A1*1.05');
//   s.display('B1')        → '1,260'
//   JSON.stringify(book)   → 存檔
export { Book, Sheet, DEFAULTS } from './book.mjs';
export { SheetError } from './spans.mjs';
export { CONDITIONS, DATE_PERIODS, describeCondition } from './conditions.mjs';
export { NUMBER_FORMATS, formatText, formatValue } from './numfmt.mjs';
export { cellName, colName, colIndex, parseRange, parseRef, rangeName } from './refs.mjs';
export { parseInput } from './input.mjs';
export { fromCSV, toCSV, parseDelimited, toDelimited, detectDelimiter, decodeText } from './csv.mjs';
export { fromXLSX, toXLSX, ImportError } from './xlsx.mjs';
