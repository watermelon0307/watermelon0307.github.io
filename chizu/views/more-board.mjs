// 畫布視圖存什麼、卡片一開始放哪裡。純函式。
// view.opts.canvas = { at:{ 筆的 id:{ x, y, w?, z?, parentId?, groupId? } }, nodes:[便利貼、文字、外框], edges:[線] }；卡片內容不存，永遠看資料
import { textWidth } from './more-scale.mjs';

export const CARD_W = 240;
const GAP = 24, KEEP = ['x', 'y', 'w', 'z', 'parentId', 'groupId', 'locked'];
export const cardHeight = (title, metas, w = CARD_W) => 24 + Math.min(3, Math.max(1, Math.ceil(textWidth(title, 15) / (w - 30)))) * 22 + (metas ? 30 : 0);

/** 照分組一欄一欄排；沒分組就排成接近正方形 */
export function arrange(groups, sizeOf) {
  const at = {}; let x = 0; const list = groups.length > 1 ? groups.filter((g) => g.items.length) : squares(groups[0]?.items || [], sizeOf);
  for (const g of list) { let y = 0; for (const o of g.items) { at[o.id] = { x, y }; y += sizeOf(o) + GAP; } x += CARD_W + GAP * 2; } return at;
}
function squares(items, sizeOf) {
  const cols = Math.max(1, Math.round(Math.sqrt(items.length * 0.7))), out = Array.from({ length: cols }, () => ({ items: [], h: 0 }));
  for (const o of items) { const c = out.reduce((a, b) => (b.h < a.h ? b : a)); c.items.push(o); c.h += sizeOf(o) + GAP; } return out;
}
/** 還沒擺過的放哪裡：整張都沒擺過就全部排好，不然接在現有內容下面 */
export function placeAll(items, groups, saved, sizeOf) {
  const at = { ...saved }, fresh = items.filter((o) => !at[o.id]); if (!fresh.length) return at;
  if (fresh.length === items.length) return { ...at, ...arrange(groups.length ? groups : [{ items }], sizeOf) };
  const old = items.filter((o) => at[o.id]), left = Math.min(...old.map((o) => at[o.id].x)), low = Math.max(...old.map((o) => at[o.id].y + sizeOf(o)));
  fresh.forEach((o, i) => { at[o.id] = { x: left + (i % 4) * (CARD_W + GAP), y: low + GAP * 2 + Math.floor(i / 4) * 140 }; }); return at;
}
/** 畫布上的一個節點 → 要存的位置 */
export const keepOf = (node) => Object.fromEntries(KEEP.filter((k) => node[k] !== undefined && node[k] !== null && !(k === 'w' && node.w === CARD_W)).map((k) => [k, typeof node[k] === 'number' ? Math.round(node[k]) : node[k]]));
