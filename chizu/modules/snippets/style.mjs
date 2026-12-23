// 對話框和小工具可能在還沒進過這一頁時打開，樣式自己帶。
import { loadCSS } from '../../core/ui.mjs';
export const loadStyle = () => Promise.all([loadCSS(new URL('./style.css', import.meta.url).href), loadCSS(new URL('../../editor/blocks.css', import.meta.url).href)]);
