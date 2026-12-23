// 設定頁共用的一行：左邊名稱（下面最多一行說明）、右邊控制項。id 是搜尋跳過來要找的那一行。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Section, Toggle, Icon, cx, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const Group = ({ title, note, action, children }) => html`<${Section} title=${title} note=${note} action=${action} class="st-grp"><div class="st-lines">${children}</div></${Section}>`;
// wide：手機上控制項放不下時換到下一行；lead：最左邊放圖示或頭像
export const Line = ({ id, title, sub, wide, lead, bad, children }) => html`<div class=${cx('st-line', wide && 'is-wide', lead && 'has-lead', bad && 'is-bad')} data-set=${id}>${lead && html`<span class="st-lead">${lead}</span>`}<div class="st-t"><b>${title}</b>${sub && html`<small>${sub}</small>`}</div>${children ? html`<div class="st-c">${children}</div>` : null}</div>`;
// 點了會去別的頁或打開面板
export function Jump({ id, icon, title, sub, meta, href, onClick, danger }) {
  const T = href ? 'a' : 'button';
  return html`<${T} type=${href ? undefined : 'button'} href=${href} onClick=${onClick} class=${cx('st-line is-tap', icon && 'has-lead', danger && 'is-danger')} data-set=${id}>${icon && html`<span class="st-lead"><${Icon} n=${icon} /></span>`}<span class="st-t"><b>${title}</b>${sub && html`<small>${sub}</small>`}</span><span class="st-c">${meta && html`<em>${meta}</em>`}<${Icon} n="caret-right" size=${18} /></span></${T}>`;
}
export const Switch = ({ id, k, def = false, title, sub, disabled }) => html`<${Line} id=${id} title=${title} sub=${sub}><${Toggle} on=${settings.get(k, def)} label=${title} disabled=${disabled} onChange=${(v) => settings.set(k, v)} /></${Line}>`;
// 狀態字：打勾、驚嘆、關著，不只靠顏色分
const LOOK = { ok: 'circle-check', warn: 'triangle-alert', off: 'circle-minus', bad: 'circle-x' };
export const State = ({ tone = 'ok', children }) => html`<span class=${cx('st-state', 'is-' + tone)}><${Icon} n=${LOOK[tone]} size=${17} />${children}</span>`;
export const sizeText = (n) => (n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' MB' : n >= 1000 ? Math.round(n / 1000) + ' KB' : n + ' B');
