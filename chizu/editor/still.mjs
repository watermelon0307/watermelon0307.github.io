// 有些區塊是活的（試算表、簡報、自己做的小應用）：它們連到別的東西，離開芝芝就看不到了。
// 匯出、分享、列印、留快照之前，先換成當下的樣子。區塊自己在 defineBlock 寫 still(block, 整則的區塊) → 一般區塊的陣列（或 null 表示不用換）。
import { moreBlocks } from '../core/registry.mjs';
import { isBlockType } from '../fmt/blocks.mjs';
import { blockType } from './registry.mjs';

const live = (blocks) => blocks.some((b) => (b.type === 'columns' ? (b.cols || []).some((c) => live(c.blocks || [])) : !isBlockType(b.type)));
export async function stillBlocks(blocks, all = blocks) {
  if (!live(blocks || [])) return blocks || []; await moreBlocks(); const out = [];
  for (const b of blocks) {
    if (b.type === 'columns') { const cols = []; for (const c of b.cols || []) cols.push({ ...c, blocks: await stillBlocks(c.blocks || [], all) }); out.push({ ...b, cols }); continue; }
    const now = await Promise.resolve(blockType(b.type)?.still?.(b, all)).catch((e) => { console.warn('區塊換不成一般內容', e?.message); return null; });
    if (now) now.forEach((x, i) => out.push({ indent: b.indent || 0, ...x, id: i ? `${b.id}_${i}` : b.id })); else out.push(b);
  }
  return out;
}
