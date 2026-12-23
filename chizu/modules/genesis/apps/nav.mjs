// 側欄裡的應用捷徑：在應用資訊打開「放在側欄」的才會出現。
import { html } from '../../../core/lib.mjs';
import { route, go } from '../../../core/router.mjs';
import { Icon, cx } from '../../../core/ui.mjs';
import { pinned } from './list.mjs';

export default function Pinned({ full }) {
  const list = pinned(); if (!list.length) return null; const now = route.value.hash || '';
  return html`${list.map((a) => { const to = '#/genesis/app/' + a.id, tone = /^[a-z]+$/.test(a.color || '') ? a.color : 'cheese'; return html`<a key=${a.id} href=${to} class=${cx('sh-it', now.startsWith(to) && 'is-on')} title=${full ? undefined : a.title} style=${{ '--mt': `var(--${tone})`, '--mts': `var(--${tone}-soft)` }} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(to); }}><${Icon} n=${/^[a-z0-9-]+$/.test(a.icon || '') ? a.icon : 'app-window'} />${full && html`<span>${a.title}</span>`}</a>`; })}`;
}
