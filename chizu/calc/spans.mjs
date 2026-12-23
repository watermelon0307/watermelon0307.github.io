// 列與欄的寫法（'B'、'3'、'B:D'）、好幾塊的範圍（'A1:A9,C1:C9'），以及操作錯誤的類別。
import { MAX_COLS, MAX_ROWS, colIndex, colName, parseRange, rangeName } from './refs.mjs';

/** 使用者看得懂的操作錯誤（名稱重複、範圍裡有合併儲存格…），message 可以直接顯示。 */
export class SheetError extends Error { constructor(message) { super(message); this.name = 'SheetError'; } }

/** 'B'、2（第 2 欄）、'3'（第 3 列）→ 從 0 開始的索引。 */
export function lineIndex(which, axis) {
  const s = String(which).trim().replace(/\$/g, ''), i = axis === 'col' && /^[A-Za-z]{1,3}$/.test(s) ? colIndex(s) : /^\d+$/.test(s) ? +s - 1 : -1;
  if (i < 0 || i >= (axis === 'col' ? MAX_COLS : MAX_ROWS)) throw new SheetError(axis === 'col' ? `看不懂「${which}」是哪一欄，要像 B。` : `看不懂「${which}」是哪一列，要像 3。`);
  return i;
}
/** 'B:D' → [1, 2, 3] */
export function lineSpan(which, axis) {
  const [a, b = a] = String(which).split(':'), i = lineIndex(a, axis), j = lineIndex(b, axis);
  return Array.from({ length: Math.abs(j - i) + 1 }, (_, k) => Math.min(i, j) + k);
}
export const axisOf = (which) => (/^\s*\$?\d/.test(String(which)) ? 'row' : 'col');

/** Map(索引 → 值) → { 'A:C': 值 }，相鄰而且一樣的合在一起。 */
export function packSpans(map, axis) {
  const name = (i) => (axis === 'col' ? colName(i) : String(i + 1)), out = {};
  const keys = [...map.keys()].sort((a, b) => a - b);
  for (let i = 0; i < keys.length; i++) {
    let j = i;
    while (keys[j + 1] === keys[j] + 1 && map.get(keys[j + 1]) === map.get(keys[i])) j++;
    out[i === j ? name(keys[i]) : `${name(keys[i])}:${name(keys[j])}`] = map.get(keys[i]);
    i = j;
  }
  return out;
}
export function unpackSpans(map) {
  const out = new Map();
  for (const [key, v] of Object.entries(map || {})) for (const i of lineSpan(key, axisOf(key))) out.set(i, +v);
  return out;
}
export const packList = (set, axis) => Object.keys(packSpans(new Map([...set].map((i) => [i, 1])), axis));
export const unpackList = (list) => (list || []).flatMap((key) => lineSpan(key, axisOf(key)));

export const boxOf = (text) => { const b = parseRange(text); return b && { r1: b.r1, c1: b.c1, r2: b.r2, c2: b.c2 }; };
/** 'A1:A9,C1:C9' → 好幾塊；一塊都看不懂回空陣列。 */
export const boxesOf = (text) => (typeof text === 'string' ? text.split(/[,\s]+/) : [text]).filter(Boolean).map(boxOf).filter(Boolean);
export const boxesName = (boxes) => boxes.map(rangeName).join(',');
