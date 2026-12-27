// 右側的小工具：挑幾個一直放在旁邊，換到哪一頁都看得到。和芝芝的側邊助手共用右邊那一欄，一次放一種。
import { drawers } from './drawers.mjs';
import { html, useRef,useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { widgets, modules, widgetList, moduleList, regSig } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Search, Empty, sheet, useAsync, useSort, moveIn, cx, loadCSS } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { showAI } from '../../shell/state.mjs';
import { load, ready, Body } from './board.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const KIT = ['schedule', 'tasks', 'focus'].map((k) => 'today.' + k), items = () => settings.get('kit.items', KIT).filter((id) => widgets.has(id));
const put = (l) => settings.set('kit.items', l.join() === KIT.join() ? undefined : l), flip = (id) => { const l = items(); put(l.includes(id) ? l.filter((x) => x !== id) : [...l, id]); };
export default function Side({ onClose }) {
  regSig.value; const ids = items(), on = new Set(widgetList().map((w) => w.id)), r = useRef(); useAsync(() => Promise.all(ids.map(load)), [ids.join()]); useSort(r, { hold: true, onSort: ({ id, index }) => put(moveIn(items(), id, index)) });
  return html`<section class="td-side" aria-label="小工具"><header class="ch-h"><h2>小工具</h2><span class="sp" /><${IconBtn} n="sliders-horizontal" label="選擇小工具" onClick=${pick} /><button type="button" class="cz-ib sh-cat" aria-label="換成芝芝" title="換成芝芝" onClick=${() => showAI(true)}><${Face} size=${26} /></button><${IconBtn} n="x" label="關閉" onClick=${onClose} /></header>
    <div class="td-side-b cz-scroll" ref=${r} data-list="side">${ids.filter((id) => on.has(id) && ready(id)).map((id) => html`<div class="td-c" key=${id} data-id=${id}><${Body} id=${id} /></div>`)}${!ids.length && html`<${Empty} small icon="squares-four" title="挑幾個放在這裡" action=${html`<${Btn} size="s" icon="plus" onClick=${pick}>選擇小工具</${Btn}>`} />`}</div></section>`;
}
const pick = () => sheet(() => html`<${Pick} />`, { title: '選擇小工具', icon: 'squares-four', size: 's' });
function Pick() {
  const [q,set]=useState('');
  const has = new Set(settings.get('kit.items', KIT)), order = moduleList().map((m) => m.id), l = widgetList().filter((w) => (w.sizes || ['m']).some((s) => s === 's' || s === 'm')).sort((a, b) => order.indexOf(a.module) - order.indexOf(b.module));
  const match=l.filter(w=>[w.title,w.desc,w.drawer].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
  return html`<${Search} value=${q} onInput=${set} placeholder="搜尋小工具"/><div class="cz-list">${drawers(match,has,!!q.trim(),(w) => html`<button type="button" key=${w.id} class="cz-row" role="checkbox" aria-checked=${has.has(w.id)} onClick=${() => flip(w.id)}><span class="cz-row-main"><span class=${cx('cz-row-ic', 't-' + (w.tint || modules.get(w.module)?.tint || 'cheese'))}><${Icon} n=${w.icon} /></span><span class="cz-row-tx"><b>${w.title}</b></span></span><${Icon} n=${has.has(w.id) ? 'check' : 'plus'} /></button>`)}</div>`;
}
