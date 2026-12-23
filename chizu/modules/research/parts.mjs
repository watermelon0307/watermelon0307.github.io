// 研究室各頁共用的小東西：來源的一列、支持與反對的長條、選立場、書目的樣子。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Icon, Options, Select, cx, loadCSS } from '../../core/ui.mjs';
import { STANCE, TRUST, byline } from './data.mjs';
import { STYLES, TYPES, asHtml } from './cite/cite.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const Mark = ({ stance, size = 14 }) => html`<span class=${'rs-mk t-' + STANCE[stance].tone} title=${STANCE[stance].name}><${Icon} n=${STANCE[stance].icon} size=${size} /></span>`;
/** 支持、部分、反對各佔多少。數字另外寫在旁邊，不只靠顏色 */
export function Balance({ n, words }) { const total = n.for + n.part + n.against; if (!total) return null; const said = ['for', 'part', 'against'].filter((k) => n[k]).map((k) => `${STANCE[k].name} ${n[k]}`).join('・'); return html`<span class="rs-bal" role="img" aria-label=${said}><i>${['for', 'part', 'against'].map((k) => n[k] > 0 && html`<b key=${k} class=${'t-' + STANCE[k].tone} style=${{ flex: n[k] }} />`)}</i>${words && html`<small>${said}</small>`}</span>`; }
export const StancePick = ({ value, onChange }) => html`<${Options} label="這一句怎麼看這個主張" cols=${3} value=${value} onChange=${onChange} options=${Object.entries(STANCE).map(([v, s]) => ({ v, label: s.name, icon: s.icon }))} />`;
/** 自己判斷過幾題：是就填滿，否是空心 */
export function TrustDots({ trust }) { trust ||= {}; const n = TRUST.filter(([k]) => trust[k]).length; if (!n) return null; const yes = TRUST.filter(([k]) => trust[k] === 'yes').length; return html`<span class="rs-tr" role="img" aria-label=${`自己看過 ${n} 題，${yes} 題是「是」`} title=${`自己看過 ${n} 題，${yes} 題是「是」`}>${TRUST.map(([k]) => html`<i key=${k} class=${trust[k] ? 'is-' + trust[k] : ''} />`)}</span>`; }
export function SourceRow({ s, href, n, end, on, onClick, check }) {
  const inner = html`<span class="rs-src-i"><${Icon} n=${TYPES[s.type]?.[1] || 'file'} /></span><span class="rs-src-t"><b>${s.title}</b><small>${byline(s) || TYPES[s.type]?.[0]}${n > 0 && html`<i>・</i>${n} 句摘錄`}</small></span><${TrustDots} trust=${s.trust} />`;
  return html`<div class=${cx('rs-src', on && 'is-on')}>${onClick ? html`<button type="button" class="rs-src-a" aria-pressed=${check} onClick=${onClick}>${inner}</button>` : html`<a class="rs-src-a" href=${href || '#/research/s/' + s.id}>${inner}</a>`}${end}</div>`;
}
/** 一筆書目。內容是自己組的，文字都跳脫過 */
export const Ref = ({ parts, bold, cls }) => html`<p class=${cx('rs-ref', cls)} dangerouslySetInnerHTML=${{ __html: asHtml(parts, { bold }) }} />`;
export const StyleSelect = ({ value, onChange, size }) => html`<${Select} size=${size} label="引用格式" value=${value || settings.get('research.style', 'apa')} onChange=${onChange || ((v) => settings.set('research.style', v))} options=${Object.entries(STYLES).map(([v, label]) => ({ v, label }))} />`;
