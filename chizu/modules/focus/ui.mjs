// 專注小島共用的外框：自己的導航、葉幣、盒子。
import { html, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { leaves } from '../../core/leaf.mjs';
import { Page, Icon, cx } from '../../core/ui.mjs';
import { useStudio, StudioBack } from '../../shell/studio.mjs';
import { usePlace } from '../../ai/context.mjs';
import { tick } from './clock.mjs';

const at = (...l) => (r) => r.id === 'focus' && l.includes(r.path[0] || '');
export const WORLD = {
  id: 'focus', name: '專注小島', sub: 'Focus Island', icon: 'timer', home: '#/focus', bar: ['now', 'scene', 'sound', 'log', 'hall'],
  items: [
    { id: 'now', label: '專注', icon: 'timer', href: '#/focus', on: at('', 'plan') }, { id: 'scene', label: '場景', icon: 'image', href: '#/focus/scene', on: at('scene') }, { id: 'sound', label: '音景', icon: 'headphones', href: '#/focus/sound', on: at('sound') },
    { id: 'log', label: '紀錄', icon: 'chart-column', href: '#/focus/log', on: at('log') }, { id: 'hall', label: '自習室', icon: 'users', href: '#/focus/hall', on: at('hall') }, '-', { id: 'site', label: '工地', icon: 'hammer', href: '#/focus/site', on: at('site') }
  ]
};
/** 沒有在計時（暫停、還沒坐下）時，畫面上的時間也要走 */
export function useTicking(on = true) { useEffect(() => { if (!on) return; const t = setInterval(() => { tick.value = Date.now(); }, 1000); return () => clearInterval(t); }, [on]); return tick.value; }
export const Leaf = ({ onClick }) => html`<button type="button" class="fo-leaf" title="葉幣" aria-label=${`葉幣 ${leaves()}`} onClick=${onClick}><${Icon} n="leaf" /><b>${leaves()}</b></button>`;
/** top：底部分頁那幾頁，左上角是回芝芝；其他頁是返回 */
export function Frame({ title, sub, top, back, actions, more, tabs, foot, children, class: c, place = '專注小島', ids = [], text, wide }) {
  const pane = usePane(), main = useStudio(WORLD); usePlace({ title: place, ids, text });
  return html`<${Page} class=${cx('fo', c)} wide=${wide} title=${title} sub=${sub} hub=${false} start=${false} back=${top ? undefined : back || (() => pane.back())} tabs=${tabs} more=${more} foot=${foot}
    actions=${html`${top && main && pane.size === 'narrow' && html`<span class="fo-out"><${StudioBack} /></span>`}${actions}`}>${children}</${Page}>`;
}
export const Box = ({ title, side, action, children, class: c, ...p }) => html`<section class=${cx('fo-box', c)} ...${p}>${(title || action) && html`<header><h3>${title}</h3>${side != null && html`<span class="cz-side">${side}</span>`}${action}</header>`}${children}</section>`;
export const Round = ({ n, color }) => html`<span class="fo-ic" style=${{ '--c': color }}><${Icon} n=${n} /></span>`;
