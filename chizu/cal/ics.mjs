// 行事曆檔（.ics，RFC 5545）的入口：讀在 ics-read.mjs、寫在 ics-write.mjs，文字格式在 ics-text.mjs，時區在 ics-zones.mjs。
export { parseICS, CATEGORY_NAMES } from './ics-read.mjs';
export { toICS, uidOf } from './ics-write.mjs';
