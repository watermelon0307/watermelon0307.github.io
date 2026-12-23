// 側欄裡的自訂種類：建立時打開「放在側欄」的才會出現。
import { html } from '../../core/lib.mjs';
import { route, go } from '../../core/router.mjs';
import { Icon, cx } from '../../core/ui.mjs';
import { customTypes, itemsOf, typeInfo } from './types.mjs';

export default function Pinned({ full }) {
  const list = customTypes().filter((c) => c.inNav); if (!list.length) return null; const now = route.value.hash || '';
  return html`${list.map((c) => { const to = '#/objects/type/' + c.id, n = itemsOf(typeInfo(c.id)).length; return html`<a key=${c.id} href=${to} class=${cx('sh-it', now.startsWith(to) && 'is-on')} title=${full ? undefined : c.title} style=${{ '--mt': `var(--${c.color || 'taro'})`, '--mts': `var(--${c.color || 'taro'}-soft)` }} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(to); }}><${Icon} n=${c.icon || 'cube'} />${full && html`<span>${c.title}</span>`}${full && n > 0 && html`<b>${n}</b>`}</a>`; })}`;
}
