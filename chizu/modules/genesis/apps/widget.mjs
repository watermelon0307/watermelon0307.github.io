// 今日頁的小工具：把自己做的應用放上來，點一下就打開。整理模式可以選要放哪幾個。
import { html } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { Chip, loadCSS } from '../../../core/ui.mjs';
import { Box, Go } from '../../today/widgets.mjs';
import { AppIcon } from '../home/icon.mjs';
import { myApps } from './list.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
const FITS = { s: 2, m: 4, l: 8 };
export default function Apps({ size, cfg, setCfg, edit }) {
  const all = myApps(), picked = (cfg?.ids || []).map((id) => store.get(id)).filter((a) => a && !a.deletedAt), list = (picked.length ? picked : all).slice(0, FITS[size]), flip = (id) => setCfg({ ...cfg, ids: (cfg?.ids || []).includes(id) ? cfg.ids.filter((x) => x !== id) : [...(cfg?.ids || []), id] });
  if (!all.length) return html`<${Box} title="我的應用" to="#/genesis"><p class="td-quiet">還沒有自己的應用。說出想法，芝芝幫你做一個。</p></${Box}>`;
  if (edit) return html`<${Box} title="要放哪幾個"><div class="cz-chips">${all.slice(0, 16).map((a) => html`<${Chip} key=${a.id} on=${(cfg?.ids || []).includes(a.id)} onClick=${() => flip(a.id)}>${a.title}</${Chip}>`)}</div></${Box}>`;
  if (size === 's' && list.length === 1) { const [a] = list; return html`<${Box} title=${a.title} to=${'#/genesis/app/' + a.id}><${Go} to=${'#/genesis/app/' + a.id} class="ge-w-one"><${AppIcon} icon=${a.icon} color=${a.color} size=${56} /></${Go}></${Box}>`; }
  return html`<${Box} title="我的應用" to="#/genesis/apps"><div class="ge-w">${list.map((a) => html`<${Go} key=${a.id} to=${'#/genesis/app/' + a.id}><${AppIcon} icon=${a.icon} color=${a.color} size=${48} /><span>${a.title}</span></${Go}>`)}</div></${Box}>`;
}
