// 今日頁的倒數
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Select, loadCSS } from '../../core/ui.mjs';
import { look, isOver } from './days.mjs';
import { Days, dateText, tint } from './view.mjs';
import { openEdit } from './edit.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

const near = () => { const T = today(); return store.all('countdown', { archived: false }).map((c) => ({ c, l: look(c, T) })).filter((x) => !isOver(x.c, x.l)).sort((a, b) => (b.c.pinned ? 1 : 0) - (a.c.pinned ? 1 : 0) || (a.c.mode === 'since' ? 1 : 0) - (b.c.mode === 'since' ? 1 : 0) || a.l.days - b.l.days); };
export function Big({ size, cfg, setCfg, edit }) {
  const list = near(), one = list.find((x) => x.c.id === cfg?.id) || list[0], rest = size === 's' ? [] : list.filter((x) => x !== one).slice(0, size === 'l' ? 5 : 3);
  if (edit && list.length > 1) return html`<div class="cd-w"><p class="cz-dim">最大的那個</p><${Select} label="最大的那個" value=${one.c.id} options=${list.map((x) => ({ v: x.c.id, label: titleOf(x.c) }))} onChange=${(id) => setCfg({ ...cfg, id })} /></div>`;
  if (!one) return html`<div class="cd-w is-none"><p>有在等的日子嗎？</p><button type="button" class="cz-link" onClick=${() => openEdit()}>加一個倒數</button></div>`;
  return html`<div class="cd-w"><a href=${'#/countdown/' + one.c.id} class="cd-w1" style=${tint(one.c)}><b>${titleOf(one.c)}</b><${Days} ...${one} /><small>${dateText(one.l.target)}</small></a>${rest.length > 0 && html`<div class="cd-w2">${rest.map(({ c, l }) => html`<a key=${c.id} href=${'#/countdown/' + c.id}><i style=${tint(c)} /><span>${titleOf(c)}</span><b>${l.dir === 'today' ? '今天' : `${l.dir === 'past' ? '+' : ''}${l.days.toLocaleString('en-US')} 天`}</b></a>`)}</div>`}</div>`;
}
