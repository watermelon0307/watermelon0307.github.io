// 首頁的「我的應用」：自己做的，點了直接打開。
import { html } from '../../core/lib.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { Icon, loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { apps } from './lookups.mjs';

loadCSS(new URL('./style.css', import.meta.url).href); const href = (a) => '#/genesis/' + a.id;
export function mine({ size }) { const l = apps().slice(0, size === 's' ? 4 : 8); return html`<${Box} title="我的應用" to="#/genesis">${l.length ? html`<div class="gn-w">${l.map((a) => html`<a key=${a.id} class=${'t-' + (a.color || 'cheese')} href=${href(a)} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(href(a)); }}><i><${Icon} n=${iconOf(a)} /></i><span>${titleOf(a)}</span></a>`)}</div>` : html`<p class="td-quiet">說出想法，做一個自己的應用。</p>`}</${Box}>`; }
mine.line = () => { const l = apps(); return { text: l.length ? l.slice(0, 3).map(titleOf).join('、') : '還沒有自己做的應用', to: '#/genesis', blank: !l.length, act: { label: '做一個', run: () => go('#/genesis') } }; };
