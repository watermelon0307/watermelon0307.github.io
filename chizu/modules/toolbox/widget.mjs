// 今日頁的小工具：釘選的和最近用的工具。
import { settings } from '../../core/settings.mjs';
import { html } from '../../core/lib.mjs';
import { Icon, loadCSS } from '../../core/ui.mjs';
import { itemOf, toneOf } from './list.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);                                       // 小工具出現在別的頁面，樣式要自己帶
export default function Pins({ size = 's' }) {
  const ids = [...new Set([...settings.get('toolbox.pins', []), ...settings.get('toolbox.recent', []), 'color', 'timer', 'qr', 'unit', 'image', 'text', 'draw', 'calc'])], list = ids.map(itemOf).filter(Boolean).slice(0, size === 's' ? 4 : 8);
  return html`<div class="tb-w-pins">${list.map((t) => html`<a key=${t.id} href=${t.go || '#/toolbox/' + t.id}><span class=${'t-' + toneOf(t)}><${Icon} n=${t.icon} /></span><small>${t.name}</small></a>`)}</div>`;
}
