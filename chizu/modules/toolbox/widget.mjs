// 今日頁的小工具：釘選的和最近用的工具。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Icon } from '../../core/ui.mjs';
import { ITEMS, itemOf, toneOf } from './list.mjs';
export default function Pins({ size = 's' }) {
  const ids = [...new Set([...settings.get('toolbox.pins', []), ...settings.get('toolbox.recent', []), 'color', 'timer', 'qr', 'unit', 'image', 'text', 'draw', 'calc'])], list = ids.map(itemOf).filter(Boolean).slice(0, size === 's' ? 4 : 8);
  return html`<div class="tb-w-pins">${list.map((t) => html`<a key=${t.id} href=${t.go || '#/toolbox/' + t.id}><span class=${'t-' + toneOf(t)}><${Icon} n=${t.icon} /></span><small>${t.name}</small></a>`)}</div>`;
}
