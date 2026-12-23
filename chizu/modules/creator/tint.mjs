// 顏色的小計算：色票的邊、從立繪抓顏色。
import { colorsOf, isHex, mix, nameOf } from '../../core/color.mjs';
import { artImage, artOf } from './portrait.mjs';

export const shade = (c, t = 0.18) => (isHex(c) ? mix(c, '#2a2320', t) : 'var(--line)');
/** 立繪的代表色。替身的顏色是設定好的，直接拿，不用猜 */
export async function paletteOf(p, look = {}) {
  const art = artOf(p, { crop: 'full', ...look }); if (!art) throw new Error('先放一張立繪，才抓得到顏色。');
  if (art.svg) { const f = p.figure; return [['頭髮', f.hairColor], ['眼睛', f.eye], ['皮膚', f.skin], ['衣服', f.color], ['襯衣', f.shirt]].filter(([, c]) => isHex(c)).map(([name, hex]) => ({ hex, name })); }
  const img = await artImage(p, look); if (!img) throw new Error('這張圖打不開，換一張試試。');
  try { return (await colorsOf(img, 6)).map((c) => ({ hex: c.hex, name: nameOf(c.hex) })); } catch { throw new Error('這張圖是從別的網站連過來的，瀏覽器不讓讀顏色。把圖存下來再放進來就可以。'); }
}
