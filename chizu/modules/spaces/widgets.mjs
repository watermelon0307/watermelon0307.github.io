// 今日頁的小工具：按一下就進到某一間房。
import { html } from '../../core/lib.mjs';
import { Btn, cx } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { Box } from '../today/widgets.mjs';
import { rooms, here, enter, leave } from './data.mjs';
import { Room } from './art.mjs';

export function doors({ size }) {
  const pane = usePane(), l = rooms().slice(0, size === 's' ? 2 : size === 'm' ? 4 : 6), now = here();
  return html`<${Box} title="空間" to="#/spaces">${l.length ? html`<div class="sp-doors">${l.map((r) => { const on = now?.id === r.id; return html`<button type="button" key=${r.id} class=${cx(on && 'is-on')} aria-label=${on ? `離開${r.title}` : `進到${r.title}`} onClick=${() => (on ? leave() : enter(r.id))}><${Room} art=${r.art} color=${r.color} cat=${on} /><span>${r.title}</span></button>`; })}</div>` : html`<p class="td-quiet">還沒有房間。</p><${Btn} size="s" onClick=${() => pane.go('#/spaces')}>開一間</${Btn}>`}</${Box}>`;
}
