// 特殊區塊：匯入全部，每個檔案自己登記。樣式 blocks.css 也在這裡載入。
import { loadCSS } from '../../core/ui/hooks.mjs';
import './callout.mjs';
import './image.mjs';
import './media.mjs';
import './file.mjs';
import './embed.mjs';
import './code.mjs';
import './math.mjs';
import './calc.mjs';
import './table.mjs';
import './dataview.mjs';
import './chart.mjs';
import './mindmap.mjs';
import './diagram.mjs';
import './ink.mjs';
import './model3d.mjs';
import './button.mjs';
import './interact.mjs';
import './relate.mjs';
import './ai.mjs';
import './columns.mjs';
import './raw.mjs';

export const ready = loadCSS(new URL('../blocks.css', import.meta.url).href);
