// 文字 ↔ 圖 ↔ 畫布的總出口。
import { parseArrows, writeArrows, sentenceToArrows, hasArrow } from './arrows.mjs';
import { parseMermaid, isMermaid } from './mermaid.mjs';
import { writeMermaid } from './mermaid-write.mjs';
import { toDoc } from './place.mjs';
import { readDoc, kindOf } from './read.mjs';
export { parseArrows, writeArrows, sentenceToArrows, hasArrow, parseMermaid, isMermaid, writeMermaid, toDoc, readDoc, kindOf };
export { arrange, arrangeMind, sizeFor, mindDoc, lookFor } from './place.mjs';
export { toOutline, mindRootOf } from './read.mjs';
export { grow, relayout, refit } from './grow.mjs';
export { aim } from './aim.mjs';

/** 不管貼什麼都試著變成圖：Mermaid、箭頭文字、一行一步的清單、一般的句子 */
export function readText(text) {
  if (isMermaid(text)) return parseMermaid(text);
  const body = String(text || '').trim();
  if (!hasArrow(body) && !/\n/.test(body)) { const s = sentenceToArrows(body); if (s) return parseArrows(s); }
  return parseArrows(body);
}
/** 圖 → 文字；箭頭寫法只畫得出流程圖，其他種類一律用 Mermaid */
export const writeText = (d, style = 'arrows') => (style === 'arrows' && d.type === 'flow' && !d.groups.length ? writeArrows(d) : writeMermaid(d));
export const isEmptyDiagram = (d) => !d || (d.type === 'sequence' ? !d.actors.length : d.type === 'mind' ? false : !d.nodes.length);
