// 字數。含標點和 Word 的算法一樣（中日文與全形標點一個算一，英數一串算一）；不含標點另外給。
import { inlineText, blocksToText, RICH_TYPES } from '../../fmt/blocks.mjs';

const UNIT = /[\u3005-\u3007\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]|[\ud840-\ud88d][\udc00-\udfff]|[A-Za-z0-9\u00c0-\u024f]+(?:['’.,:/-][A-Za-z0-9\u00c0-\u024f]+)*|[\u2014\u2018-\u201d\u2026\u22ef\u3001-\u3003\u3008-\u3011\u3014-\u301f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]/g;
const MARK = /^[\u2014\u2018-\u201d\u2026\u22ef\u3001-\u3003\u3008-\u3011\u3014-\u301f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]/;

export function countText(text) {
  let all = 0, marks = 0;
  for (const m of String(text || '').matchAll(UNIT)) { all++; if (MARK.test(m[0])) marks++; }
  return { all, bare: all - marks };
}
export const plainOf = (b) => (!b ? '' : RICH_TYPES.has(b.type) || /^s-/.test(b.type) ? inlineText(b.content || '') : blocksToText([b]));
// 打字時只有改到的那一塊會是新的物件，其他的用上次算好的
const seen = new WeakMap();
const countBlock = (b) => { let c = seen.get(b); if (!c) seen.set(b, c = countText(plainOf(b))); return c; };
export function countBlocks(blocks) {
  let all = 0, bare = 0;
  for (const b of blocks || []) if (b && typeof b === 'object') { const c = countBlock(b); all += c.all; bare += c.bare; }
  return { all, bare };
}
export const textOf = (blocks) => (blocks || []).map(plainOf).join('\n');
/** 1280 → 1,280；三萬以上寫成 3.2 萬 */
export const fmtCount = (n) => (n >= 30000 ? (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 萬' : Math.round(n || 0).toLocaleString('en-US'));
