// 圖片的主色對到平常說的顏色名字。
import { toLch } from '../color.mjs';
import { COLORS } from './sense.mjs';

/** 圖片的主色叫什麼：[[hex, 佔幾 %], …] 或 [hex, …] → 顏色 id 的集合 */
export function tintsOf(list) {
  const out = new Set();
  (list || []).forEach((x, i) => { const [hex, share] = Array.isArray(x) ? x : [x, 40 - i * 8]; if (!/^#[0-9a-f]{6}/i.test(hex || '')) return; const [L, C, H] = toLch(hex); if (share < (C > 0.08 ? 5 : 14)) return; for (const c of COLORS) if (!c.plain || share >= 34) if (c.test(L, C, H)) out.add(c.id); });
  return out;
}
