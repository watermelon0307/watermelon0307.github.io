// 在圖上做記號：筆、螢光筆、箭頭、文字、橡皮擦。顏色和粗細會記住。
import { settings } from '../../core/settings.mjs';

export const COLORS = [['#ff5a47', '紅'], ['#ffd166', '黃'], ['#49c28a', '綠'], ['#4ea4f6', '藍'], ['#ffffff', '白'], ['#141414', '黑']];
export const SIZES = [[3, '細'], [5, '中'], [10, '粗']];
export const KINDS = [['pen', 'pen', '筆'], ['light', 'highlighter', '螢光筆'], ['arrow', 'move-up-right', '箭頭'], ['text', 'type', '文字'], ['eraser', 'eraser', '擦掉']];

const FIRST = { color: COLORS[0][0], size: 5 };
export const markOf = () => ({ ...FIRST, ...settings.get('board.mark', {}) });
/** 現在拿著哪一種；沒有在做記號就回 null */
export const holding = (tool) => ({ pen: tool.brush === 'highlighter' ? 'light' : 'pen', connect: 'arrow', text: 'text', eraser: 'eraser' }[tool.name] || null);

export function useMark(session, kind, patch) {
  const now = { ...FIRST, ...settings.peek('board.mark', {}), ...patch }, f = session.surface;
  if (patch) settings.set('board.mark', now);
  session.panel.value = null;
  if (kind !== 'eraser') f.clear();
  if (kind === 'pen') f.setTool('pen', { brush: 'pen', color: now.color, size: now.size, fix: false });
  else if (kind === 'light') f.setTool('pen', { brush: 'highlighter', color: now.color, size: now.size * 4, fix: false });
  else if (kind === 'text') f.setTool('text', { color: now.color, size: 14 + now.size, style: { weight: 600 } });
  else if (kind === 'eraser') f.setTool('eraser', { size: 26 });
  else {
    f.setOptions({ edgeDefaults: { kind: 'straight', arrow: 'end', color: now.color, width: now.size * 0.7 } });
    f.setTool('connect');
  }
}
export const stopMark = (session) => session.surface.setTool('select');
