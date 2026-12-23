// 今日頁的小工具「家事」：可以做的幾件，點圈圈就是做好了。
import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { today } from '../../core/time.mjs';
import { Box } from '../today/widgets.mjs';
import { choreList, chores } from './data.mjs';
import { turnOf } from './facts.mjs';
import { Ring, done, whenText } from './view.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function ChoreBox({ size }) {
  const list = choreList(), due = list.filter((x) => x.next <= today()), n = size === 's' ? 2 : size === 'l' ? 8 : 4, show = (due.length ? due : list).slice(0, n);
  return html`<${Box} title="家事" to="#/home" note=${due.length > n ? `還有 ${due.length - n} 件` : ''}>${chores.all().length ? html`<div class="hm-wg">${show.map(({ c, next, part }) => html`<button type="button" key=${c.id} aria-label=${`${c.title}，點一下就是做好了`} onClick=${() => done(c)}><${Ring} part=${part} icon=${c.icon} size=${50} ripe=${next <= today()} /><b>${c.title}</b><small>${next <= today() ? turnOf(c) || '可以做了' : whenText(next)}</small></button>`)}</div>` : html`<p class="td-quiet">寫下多久做一次，做完點一下就好</p>`}</${Box}>`;
}
