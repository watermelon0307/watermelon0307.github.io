// 關係分組：人、地點、書…每一種物件頁都用同一塊。名片夾的聯絡人頁也用。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, iconOf, routeOf } from '../../core/registry.mjs';
import { usePane, openSplit } from '../../core/router.mjs';
import { today, fmtShort, fmtDate, dateOf, timeOf, hasTime } from '../../core/time.mjs';
import { Icon, IconBtn, Btn, Avatar, Img, Seg, Empty, Skeleton, menu, toast, prompt, cx, usePress, useAsync, loadCSS } from '../../core/ui.mjs';
import { useRelations, disconnect, connect, src } from './data.mjs';
import { timelineOf, graphOf } from './relate.mjs';
import { isPlainRel, inverseOf } from './names.mjs';
import { typeKey, typeInfo, picOf } from './types.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const money = (n) => 'NT$' + Math.round(n).toLocaleString('zh-TW');
const near = (d) => { const s = String(d).slice(0, 10); return s.slice(0, 4) === today().slice(0, 4) ? fmtShort(s) : fmtDate(s, { week: false }); }, dayText = (v) => (v ? near(dateOf(v)) + (hasTime(v) && String(v).length > 10 ? ' ' + timeOf(v) : '') : '');
/** 小圖：有照片放照片，人放頭像，其他放圖示 */
export function Pic({ o, size = 40, class: c }) { const pic = picOf(o), t = typeInfo(typeKey(o)); if (o.kind === 'person') return html`<${Avatar} name=${titleOf(o)} src=${pic} size=${size} color=${o.color || undefined} />`; return html`<span class=${cx('ob-pic', c, 't-' + (t?.tint || 'taro'))} style=${{ '--sz': size + 'px' }}>${pic ? html`<${Img} id=${pic} />` : html`<${Icon} n=${iconOf(o)} size=${Math.round(size * 0.48)} />`}</span>`; }

const unlink = (id, it) => { disconnect(id, it.id, it.rel || '相關'); toast('已拿掉關聯', { undo: true }); };
async function rename(id, it) { const rel = (await prompt({ title: `「${titleOf(it.o)}」是什麼`, text: '例如 導師、作者、借給', value: it.rel, ok: '好' }))?.trim(); if (!rel || rel === it.rel) return; store.tx('改關係的名稱', () => { disconnect(id, it.id, it.rel || '相關'); connect(id, it.id, rel, inverseOf(rel)); }); }
const itemMenu = (id, it, at) => menu(at, [routeOf(it.o) && { label: '在右邊並排打開', icon: 'square-split-horizontal', run: () => openSplit(routeOf(it.o)) }, it.how === 'link' && { label: '改關係的名稱', icon: 'pencil-simple', run: () => rename(id, it) }, it.how === 'link' && { label: '拿掉關聯', icon: 'link-break', danger: true, run: () => unlink(id, it) }], { title: titleOf(it.o) });

function Line({ id, it, onGift }) {
  const pane = usePane(), press = usePress(it.o && ((at) => itemMenu(id, it, at)));
  if (it.gift) return html`<button type="button" class="ob-it" onClick=${() => onGift?.(it.gift)}><span class="ob-pic t-strawberry" style="--sz:36px"><${Icon} n="gift" size=${17} /></span><span class="ob-it-t"><b>${it.gift.what}</b><small>${[it.rel, dayText(it.when), it.sum > 0 && money(it.sum), it.note].filter(Boolean).join('・')}</small></span></button>`;
  const o = it.o, k = kindInfo(o.kind), tag = !isPlainRel(it.rel) && it.rel, sub = [tag, dayText(it.when) || (it.how === 'text' ? '內文提到' : ''), it.sum > 0 && o.kind === 'expense' ? money(it.sum) : '', !it.when && !tag && it.how !== 'text' ? k.sub?.(o) || k.name : ''].filter(Boolean).join('・'), href = routeOf(o);
  return html`<a class="ob-it" href=${href || undefined} ...${press} onClick=${(e) => { if (e.metaKey || e.ctrlKey || !href) return; e.preventDefault(); if (e.altKey) openSplit(href); else pane.go(href); }}><${Pic} o=${o} size=${36} /><span class="ob-it-t"><b>${titleOf(o)}</b>${sub && html`<small>${sub}</small>`}</span></a>`;
}
function Group({ id, g, max, onGift }) {
  const [all, set] = useState(false), pane = usePane(), sum = g.key === 'expense' ? g.items.reduce((n, i) => n + (i.o.type === 'in' ? 0 : i.sum), 0) : 0, photos = g.key === 'photo', cap = photos ? max * 2 : max, list = all ? g.items : g.items.slice(0, cap);
  return html`<section class=${cx('ob-g', 'is-' + g.key)}><header><${Icon} n=${g.icon} /><h3>${g.name}</h3><span>${sum ? money(sum) : g.items.length}</span></header>
    ${photos ? html`<div class="ob-photos">${list.map((i) => html`<a key=${i.id} href=${routeOf(i.o) || undefined} aria-label=${titleOf(i.o)} onClick=${(e) => { e.preventDefault(); routeOf(i.o) && pane.go(routeOf(i.o)); }}><${Img} id=${picOf(i.o)} alt=${titleOf(i.o)} /></a>`)}</div>` : html`<div class="ob-list">${list.map((i) => html`<${Line} key=${i.id} id=${id} it=${i} onGift=${onGift} />`)}</div>`}
    ${g.items.length > cap && html`<button type="button" class="ob-all" onClick=${() => set(!all)}>${all ? '收起來' : `全部 ${g.items.length} 個`}</button>`}</section>`;
}
export function Timeline({ o, groups }) {
  const months = useMemo(() => timelineOf(o, groups), [o, groups]), [n, more] = useState(8), pane = usePane();
  return html`<div class="ob-tl">${months.slice(0, n).map((m) => html`<section key=${m.month}><h4>${+m.month.slice(5)} 月<small>${m.month.slice(0, 4)}</small></h4><ol>${m.items.map((i) => { const href = i.o && routeOf(i.o), text = i.gift ? `${i.rel} ${i.gift.what}` : i.log ? [i.log.how, i.log.note].filter(Boolean).join('：') : i.text || titleOf(i.o); return html`<li key=${i.id + i.group}><time>${+String(i.when).slice(8, 10)}</time><${Icon} n=${i.icon} />${href ? html`<a href=${href} onClick=${(e) => { e.preventDefault(); pane.go(href); }}>${text}</a>` : html`<span>${text}</span>`}</li>`; })}</ol></section>`)}${months.length > n && html`<button type="button" class="ob-all" onClick=${() => more(n + 12)}>更早以前</button>`}</div>`;
}
export function LocalGraph({ o, groups }) {
  const pane = usePane(), [m] = useAsync(() => import('../../graph/view.mjs'), []), { nodes, edges } = useMemo(() => graphOf(o, groups, { get: src.get }), [o, groups]);
  const shown = useMemo(() => nodes.map((n) => ({ id: n.id, title: titleOf(n), kind: n.kind === 'record' ? typeKey(n) : n.kind, tags: n.tags || [], time: n.updatedAt })), [nodes]);
  return html`<div class="ob-graph">${m ? html`<${m.GraphView} nodes=${shown} edges=${edges} options=${{ colorBy: 'auto', layout: 'force', focus: o.id, depth: 2, embed: true, tools: false }} onOpen=${(x) => { const t = store.peek(x.id); if (t && routeOf(t) && x.id !== o.id) pane.go(routeOf(t)); }} label="附近的關係" />` : html`<${Skeleton} lines=${5} />`}</div>`;
}
/** 關係、時間線、圖譜三種看法。id：哪個物件；onLink：按「連一個」 */
export function RelPanel({ id, o = store.get(id), groups = useRelations(id), onLink, onGift, max = 4, skip = [], head = true }) {
  const [tab, set] = useState('rel'), shown = groups.filter((g) => !skip.includes(g.key)); if (!o) return null;
  return html`<div class="ob-rel">${head && html`<header class="ob-rh"><${Seg} value=${tab} label="怎麼看" options=${[{ v: 'rel', label: '關係' }, { v: 'time', label: '時間線' }, { v: 'map', label: '圖譜' }]} onChange=${set} /><${Btn} kind="soft" size="s" icon="link" onClick=${onLink}>連一個</${Btn}></header>`}
    ${tab === 'rel' ? shown.length ? html`<div class="ob-gs">${shown.map((g) => html`<${Group} key=${g.key} id=${id} g=${g} max=${max} onGift=${onGift} />`)}</div>` : html`<${Empty} small icon="link" title="還沒有連到別的東西" text="把相關的人、地方、筆記連起來，之後從哪一邊都找得到。" action=${onLink && html`<${Btn} onClick=${onLink}>連一個</${Btn}>`} />` : tab === 'time' ? html`<${Timeline} o=${o} groups=${shown} />` : shown.some((g) => g.items.some((i) => i.o)) ? html`<${LocalGraph} o=${o} groups=${shown} />` : html`<${Empty} small icon="graph" title="連起來之後，這裡會畫成圖" />`}</div>`;
}
export { dayText };
