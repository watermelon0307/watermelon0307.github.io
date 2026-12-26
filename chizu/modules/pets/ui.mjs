// Mofutopia 共用的外框：自己的導航、寵物切換、紀錄圖示、體重單位。
import { html } from '../../core/lib.mjs';
import { unit as unitOf } from '../../core/lang.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtRelDay, diffDays } from '../../core/time.mjs';
import { fmtDate } from './day.mjs';
import { Page, Icon, IconBtn, Btn, Empty, menu, cx } from '../../core/ui.mjs';
import { useStudio, StudioBack } from '../../shell/studio.mjs';
import { usePlace } from '../../ai/context.mjs';
import { PetFace } from './scene.mjs';
import * as D from './data.mjs';

const at = (...l) => (r) => r.id === 'pets' && l.includes(r.path[0] || '');
export const WORLD = {
  id: 'pets', name: 'Mofutopia', sub: '毛茸茸的理想鄉', icon: 'paw-print', home: '#/pets', bar: ['home', 'care', 'log', 'diary', 'manage'],
  action: { label: '記一筆', icon: 'plus', run: () => import('./forms.mjs').then((m) => m.openRecord()) },
  items: [
    { id: 'home', label: '寵物屋', icon: 'house', href: '#/pets', on: at('', 'look', 'shop') }, { id: 'care', label: '健康', icon: 'heart-pulse', href: '#/pets/care', on: at('care', 'meds', 'reports', 'report') }, { id: 'log', label: '記錄', icon: 'clipboard-list', href: '#/pets/log', on: at('log', 'food', 'walk') }, { id: 'diary', label: '手帳', icon: 'book-heart', href: '#/pets/diary', on: at('diary', 'weekly', 'moment') }, '-',
    { id: 'plan', label: '照護計畫', icon: 'calendar-heart', href: '#/pets/plan', on: at('plan') }, { id: 'wallet', label: '寵物帳本', icon: 'wallet', href: '#/pets/wallet', on: at('wallet') }, { id: 'connect', label: '智慧設備', icon: 'plug', href: '#/pets/connect', on: at('connect') }, { id: 'family', label: '共同飼養', icon: 'users', href: '#/pets/family', on: at('family') }, '-',
    { id: 'manage', label: '管理', icon: 'settings-2', href: '#/pets/manage', on: (r) => r.id === 'pets' && (r.path[0] === 'manage' || r.path[0] === 'pet' || (innerWidth < 760 && ['plan', 'wallet', 'connect', 'family'].includes(r.path[0]))) }
  ]
};
export const MOTTO = [['A little paradise for every paw.', '每個小爪印，都有自己的理想鄉。'], ['Little paws, endless love.', '小小爪印，無盡的愛。'], ['Every little moment matters.', '每一件小事，都值得珍藏。'], ['Where little lives bloom.', '讓小小的生命幸福綻放。']];
export const motto = () => MOTTO[Math.floor(Date.now() / 864e5) % MOTTO.length];

/** 每一頁的外框。top：底部分頁那幾頁（左上角是回芝芝），其他頁是返回 */
export function Frame({ title, en, top, back, actions, more, tabs, children, class: c, flush, foot, pick = true, wide = true }) {
  const pane = usePane(), p = D.current(), main = useStudio(WORLD), many = D.pets().length > 1; usePlace({ title: 'Mofutopia', ids: p ? [p.id] : [] });
  return html`<${Page} class=${cx('mf', c)} wide=${wide} flush=${flush} foot=${foot} title=${title} hub=${false} start=${false} back=${top ? undefined : back || (() => pane.back())} tabs=${tabs} more=${more} sub=${en && html`<span class="mf-en">${en}</span>`}
    actions=${html`${top && main && pane.size === 'narrow' && html`<span class="mf-out"><${StudioBack} /></span>`}${actions}${pick && p && many && html`<button type="button" class="mf-pick" aria-label=${`現在是${D.nameOf(p)}，換一隻`} onClick=${(e) => choose(e.currentTarget)}><${PetFace} pet=${p} size=${28} /><${Icon} n="caret-down" size=${14} /></button>`}`}>${children}</${Page}>`;
}
export function choose(el) { const now = D.current(); return menu(el, D.pets().map((p) => ({ label: D.nameOf(p), icon: D.KIND_ICON[p.species] || 'paw-print', on: p.id === now?.id, run: () => D.setCurrent(p.id) })), { title: '換一隻' }); }
export const NoPet = () => { const pane = usePane(); return html`<${Empty} small icon="paw-print" title="還沒有寵物" text="先幫毛孩建一份檔案。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => pane.go('#/pets/new')}>新增寵物</${Btn}>`} />`; };
/** 需要一隻寵物的頁面 */
export const withPet = (View) => (props) => { const p = D.current(); return p ? html`<${View} key=${p.id} ...${props} pet=${p} />` : html`<${Frame} title="Mofutopia"><${NoPet} /></${Frame}>`; };

export const TypeIc = ({ type, size }) => { const t = D.TYPE[type] || D.TYPE.other; return html`<span class=${cx('mf-ic', 't-' + t.tint)} style=${size ? { '--s': size + 'px' } : undefined} aria-hidden="true"><${Icon} n=${t.icon} /></span>`; };

// ── 體重：一律存公斤，小型動物用公克顯示 ──
const TINY = ['hamster', 'hedgehog', 'glider', 'bird', 'gecko', 'fish'];
export const inGram = (p) => (p?.unit ? p.unit === 'g' : TINY.includes(p?.species));
export const wText = (p, kg) => (kg == null ? '' : inGram(p) ? `${Math.round(kg * 1000)} g` : `${+(+kg).toFixed(2)} kg`);
export const wNum = (p, kg) => (inGram(p) ? Math.round(kg * 1000) : +(+kg).toFixed(2));
export const wKg = (p, v) => (inGram(p) ? +(v / 1000).toFixed(4) : +(+v).toFixed(3));

export const leftText = (d) => { const n = diffDays(today(), d); return n < 0 ? `晚了 ${-n} 天` : n === 0 ? '今天' : n === 1 ? '明天' : `還有 ${n} 天`; };
export const dayText = (d) => (d === today() ? '今天' : Math.abs(diffDays(d, today())) < 7 ? fmtRelDay(d) : fmtDate(d));
export const showLeaf = () => settings.get('leaf.on', true);
/** 一小塊數字 */
export const Stat = ({ icon, label, value, unit, note, onClick, tint = 'sea' }) => html`<button type="button" class=${cx('mf-stat', 't-' + tint)} onClick=${onClick}><span><${Icon} n=${icon} />${label}</span><b class=${value == null ? 'is-none' : ''}>${value == null ? '未記錄' : value}${value != null && unit && html`<small>${unitOf(value, unit)}</small>`}</b>${note && html`<i>${note}</i>`}</button>`;
export { IconBtn };
