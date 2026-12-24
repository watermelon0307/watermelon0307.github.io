// 側欄最上面：人在哪一間房。換房間、離開都從這裡。
import { html } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Icon, menu, loadCSS } from '../../core/ui.mjs';
import { here, rooms, enter, leave, ICON } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function NavRoom({ full }) {
  const r = here(); if (!r) return null; const open = (e) => menu(e, [...rooms().map((x) => ({ label: x.title, icon: ICON[x.art] || 'door-open', checked: x.id === r.id, run: () => enter(x.id) })), '-', { label: '看這間房裡的東西', icon: 'eye', run: () => go('#/spaces/' + r.id) }, { label: `離開${r.title}`, icon: 'log-out', run: () => leave() }], { title: '在哪一間房' });
  return html`<button type="button" class="sp-nav" style=${{ '--c': `var(--${r.color || 'cheese'})` }} title=${r.title} aria-label=${`在${r.title}，換一間或離開`} onClick=${open}><${Icon} n=${ICON[r.art] || 'door-open'} />${full && html`<b>${r.title}</b><${Icon} n="chevrons-up-down" />`}</button>`;
}
