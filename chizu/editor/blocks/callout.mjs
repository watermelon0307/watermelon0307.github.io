// 提示框的圖示。提示框本身是文字區塊（blocks-text.mjs），這裡加上「換成別的圖示」；底色在區塊選單的「顏色」。
import { pickIcon } from '../../core/ui/pickers.mjs';
import { defineBlock, blockType } from '../registry.mjs';

const anchorOf = (id) => document.querySelector(`.ed-b[data-id="${id}"] .ed-mk`) || document.querySelector(`.ed-b[data-id="${id}"]`);
/** 兩個地方共用：點提示框左邊的圖示、區塊選單 */
export const looks = (block, api) => [
  { label: '其他圖示', icon: 'smile', run: () => setTimeout(async () => { const v = await pickIcon(anchorOf(block.id), block.icon); if (v) api.update(block.id, { icon: v }, { label: '換圖示' }); }, 0) },      // 選單先收起來，圖示面板才不會跟著被關掉
  block.icon && { label: '用原本的圖示', icon: 'rotate-ccw', run: () => api.update(block.id, { icon: undefined }, { label: '換圖示' }) }
].filter(Boolean);
const base = blockType('callout');
if (base) defineBlock({ ...base, looks, menu: (block, api) => [...(base.menu?.(block, api) || []), ...looks(block, api)] });
