// 創作工坊各頁共用的小零件：封面、區段標題、分頁、最近改過的清單。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { iconOf, kindInfo, routeOf, titleOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Icon, IconBtn, Img, Seg, cx } from '../../core/ui.mjs';
import { castOf, loreType, typeOf, workUrl } from './data.mjs';
import { Portrait } from './portrait.mjs';

export const toneOf = (x, fallback = '#D9B48F') => x?.color || fallback;
/** 沒有封面圖的作品，用書名做一張素淨的封面 */
export function Cover({ w, class: c }) {
  const t = typeOf(w);
  return html`<span class=${cx('cr-cover', !w.cover && 'is-plain', c)} style=${{ '--wc': toneOf(w) }}>${w.cover ? html`<${Img} id=${w.cover} alt="" />` : html`<b>${w.title}</b><small><${Icon} n=${t.icon} />${t.name}</small>`}</span>`;
}
/** 一個區段：標題、右邊的小動作、內容。不包卡片，用細線和留白分開 */
export const Part = ({ title, note, action, href, children, class: c, ...p }) => html`<section class=${cx('cr-part', c)} ...${p}><header><h2>${href ? html`<a href=${href}>${title}<${Icon} n="chevron-right" /></a>` : title}</h2>${note !== undefined && note !== null && note !== '' && html`<span class="cz-side">${note}</span>`}<span class="sp" />${action}</header>${children}</section>`;
export const EditBtn = ({ label, onClick, n = 'pencil-line' }) => html`<${IconBtn} n=${n} size="s" label=${label} onClick=${onClick} />`;

const TABS = [['', '總覽'], ['who', '角色'], ['world', '世界'], ['story', '劇情與分鏡'], ['design', '企劃書'], ['assets', '素材'], ['rights', '著作權']];
export function WorkTabs({ w, value = '' }) {
  const pane = usePane(), list = TABS.filter(([id]) => id !== 'design' || w.work.type === 'game' || value === 'design');
  return html`<${Seg} label="作品" value=${value} onChange=${(v) => pane.go(workUrl(w.id, v), { replace: true })} options=${list.map(([v, label]) => ({ v, label }))} />`;
}
/** 角色一排：大頭與名字 */
export function CastRow({ list, end }) {
  return html`<div class="cr-cast">${list.map((p) => html`<a key=${p.id} href=${'#/creator/who/' + p.id}><${Portrait} p=${p} crop="bust" /><b>${p.title}</b></a>`)}${end}</div>`;
}
const nameOfKind = (o) => (o.kind === 'record' ? (o.props?.type && o.collectionId && loreType(o.props.type).id === o.props.type ? loreType(o.props.type).name : store.peek(o.collectionId)?.title) : kindInfo(o.kind).name) || '';
/** 最近改過的東西：什麼、哪一種、多久以前 */
// 角色、素材都是 record：圖示看它在哪個集合，世界設定再分地點、組織、歷史
const recentIcon = (o) => { const set = o.kind === 'record' && store.peek(o.collectionId); return (set && (set.part === 'lore' ? loreType(o.props?.type).icon : set.icon)) || iconOf(o) || 'file'; };
export const Recent = ({ list }) => html`<ul class="cr-recent">${list.map((o) => html`<li key=${o.id}><a href=${routeOf(o)}><${Icon} n=${recentIcon(o)} /><span>${titleOf(o)}</span><small>${nameOfKind(o)}・${fmtAgo(o.updatedAt)}</small></a></li>`)}</ul>`;
export const countText = (w) => { const n = castOf(w.id).length; return n ? `${n} 位角色` : typeOf(w).name; };
