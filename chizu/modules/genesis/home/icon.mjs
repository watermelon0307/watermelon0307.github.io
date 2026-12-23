// 應用的圖示。今日頁的小工具也用，所以單獨一個檔，不把執行環境一起載進來。
import { html } from '../../../core/lib.mjs';
import { Icon, cx, loadCSS } from '../../../core/ui.mjs';
import { bgOf, inkOf } from '../../../genesis/theme.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
/** icon 可以是圖示名稱或表情符號；color 是色名或 #RRGGBB */
export function AppIcon({ icon, color, size = 60, class: c }) {
  const name = icon || 'app-window', plain = /^[a-z0-9-]+$/.test(name); return html`<span class=${cx('ge-ic', c)} style=${{ '--sz': size + 'px', '--ib': bgOf(color || 'cheese'), '--ii': inkOf(color || 'cheese') }} aria-hidden="true">${plain ? html`<${Icon} n=${name} />` : html`<b>${name}</b>`}</span>`;
}
