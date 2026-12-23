// 樹。一片葉子一個願望：存到多少就長滿多少，還在考慮的是淡淡的芽，實現的變成金色。
import { html } from '../../core/lib.mjs';
import { cx } from '../../core/ui.mjs';
import { part, stateOf } from './data.mjs';

// 前面的葉子長在枝頭，多了以後才填滿樹冠
const TIPS = [[206, 92], [120, 208], [286, 200], [134, 138], [266, 132], [160, 232], [246, 224], [170, 172], [236, 166], [96, 176], [310, 170], [176, 104], [236, 100], [108, 118], [292, 108], [204, 146], [146, 188], [262, 190]];
const spots = (n) => Array.from({ length: n }, (_, i) => { if (TIPS[i]) return TIPS[i]; const k = i - TIPS.length + 0.6, r = Math.sqrt(k / Math.max(1, n - TIPS.length)), a = k * 2.39996; return [200 + Math.cos(a) * r * 146, 152 + Math.sin(a) * r * 98]; });
const LEAF = 'M0 0C-12-7-13-23 0-34 13-23 12-7 0 0z';
export const MOST = 80;
export function Tree({ list, fresh, onOpen, focus }) {
  const show = list.slice(-MOST), k = show.length <= 14 ? 1.16 : show.length <= 34 ? 0.94 : 0.74, at = spots(show.length);
  return html`<svg class="wi-tree" viewBox="40 34 320 324" role="group" aria-label=${`願望樹，${list.length} 片葉子`}>
    <g class="wi-wood"><path d="M200 350c-3-50 4-90 0-138" stroke-width="13" /><path d="M200 268c-20-26-48-36-80-58M200 250c22-24 50-30 86-48" stroke-width="7.5" /><path d="M200 216c-12-32-38-52-64-76M200 216c14-34 40-56 66-82M200 218c-2-40 4-82 6-122" stroke-width="6" /><path d="M168 172c2-24 6-46 10-66M236 168c0-24 0-44 0-66M112 206c-6-10-12-20-16-28M296 196c6-8 10-16 14-24" stroke-width="3.2" /><path class="wi-ground" d="M122 352c46-8 110-8 158 0" stroke-width="3" /></g>
    ${show.map((w, i) => { const [x, y] = at[i], s = stateOf(w), a = (Math.atan2(y - 190, x - 200) * 180) / Math.PI + 90 + ((i * 47) % 36) - 18, full = part(w), id = 'wi' + w.id; return html`<g key=${w.id} class=${cx('wi-leaf', 'is-' + s, focus === w.id && 'is-on')} transform=${`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)}) scale(${k})`} tabindex="0" role="button" aria-label=${w.title + { want: '', wait: '，先放著', ask: '，該決定了', done: '，實現了' }[s]} onClick=${() => onOpen(w)} onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(w); } }}>
      <title>${w.title}</title><circle cy="-17" r="21" fill="transparent" /><g class=${fresh === w.id ? 'is-new' : ''}><path class="wi-l" d=${LEAF} />${full > 0 && s !== 'done' && html`<clipPath id=${id}><rect x="-14" y=${-34 * full} width="28" height=${34 * full} /></clipPath><path class="wi-f" d=${LEAF} clip-path=${`url(#${id})`} />`}<path class="wi-v" d="M0 6V-25M0-10l5-5M0-10l-5-5" /></g></g>`; })}</svg>`;
}
export const LeafIcon = ({ w }) => html`<svg class=${cx('wi-ic', 'is-' + stateOf(w))} viewBox="-16 -37 32 46" aria-hidden="true"><path class="wi-l" d=${LEAF} />${part(w) > 0 && !w.props.done && html`<clipPath id=${'wl' + w.id}><rect x="-14" y=${-34 * part(w)} width="28" height=${34 * part(w)} /></clipPath><path class="wi-f" d=${LEAF} clip-path=${`url(#wl${w.id})`} />`}<path class="wi-v" d="M0 6V-25" /></svg>`;
