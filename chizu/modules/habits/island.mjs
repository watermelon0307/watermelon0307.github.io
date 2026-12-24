// 一座小島。照累積的天數一層一層長：沙洲、草地、小樹、樹林、小屋、燈塔、小船；今天做到了就插上旗子。
import { html } from '../../core/lib.mjs';
import { cx } from '../../core/ui.mjs';

const seed = (s) => { let n = 7; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
// 三種樹，同一座島只長一種
const Tree = ({ x, y, k = 1, kind }) => html`<g transform=${`translate(${x} ${y}) scale(${k})`}><path class="i-trunk" d="M0 0V-13" />${kind === 0 ? html`<circle class="i-leaf" cx="0" cy="-20" r="10" /><path class="i-leaf2" d="M0-30a10 10 0 0 1 0 20 14 14 0 0 0 0-20Z" />` : kind === 1 ? html`<path class="i-leaf" d="M0-36 9-22H5l7 12H-12l7-12h-4Z" /><path class="i-leaf2" d="M0-36 9-22H5l7 12H0Z" />` : html`<ellipse class="i-leaf" cx="0" cy="-22" rx="8" ry="13" /><path class="i-leaf2" d="M0-35c4.4 0 8 5.8 8 13s-3.6 13-8 13c3-3 4-8 4-13s-1-10-4-13Z" />`}</g>`;
const SIZE = [0.6, 0.72, 0.8, 0.88, 0.94, 1, 1];

export function Island({ id, stage = 0, done, paused, color, label, class: c }) {
  const s = seed(id), kind = s % 3, flip = s & 8 ? -1 : 1, k = SIZE[stage];
  return html`<svg class=${cx('hi-isl', done && 'is-done', paused && 'is-paused', c)} viewBox="0 0 200 116" style=${{ '--c': color || 'var(--matcha)' }} role=${label ? 'img' : undefined} aria-label=${label} aria-hidden=${label ? undefined : 'true'}>
    <path class="i-wave" d="M18 98h22M158 104h24M30 108h12M150 92h14" />
    <g transform=${`translate(100 96) scale(${k * flip} ${k}) translate(-100 -96)`}>
      <ellipse class="i-deep" cx="100" cy="97" rx="76" ry="10" />
      <path class="i-sand" d="M30 95C36 84 54 80 72 78c18-6 42-6 58 0 20 2 36 7 40 17-14 8-42 10-70 10s-58-2-70-10Z" />
      ${stage > 0 && html`<path class="i-grass" d="M48 89c4-10 18-14 32-15 14-6 32-5 44 1 14 1 26 6 28 14-14 6-32 7-52 7s-40-1-52-7Z" />`}
      ${stage === 1 && html`<path class="i-sprout" d="M88 80c0-5-3-8-7-8 0 5 3 8 7 8Zm0 0c0-6 3-9 8-9 0 6-3 9-8 9Zm0 0v5M116 83c0-4-2-6-5-6 0 4 2 6 5 6Zm0 0c0-4 2-6 5-6 0 4-2 6-5 6Zm0 0v4" />`}
      ${stage >= 3 && html`<${Tree} x=${66} y=${85} k=${0.86} kind=${kind} />`}
      ${stage >= 5 && html`<g><path class="i-tower" d="M128 82l3.4-38h9.2L144 82Z" /><path class="i-band" d="M129.6 64h12.9l.8 8h-14.4Z" /><rect class="i-lamp" x="131.5" y="35" width="9" height="9" rx="1.5" /><path class="i-roof" d="M129.5 35 136 28l6.500 7Z" /></g>`}
      ${stage >= 4 && html`<g><path class="i-wall" d="M94 67h22v18H94Z" /><path class="i-roof" d="M90.500 68 105 55l14.500 13Z" /><rect class="i-win" x="108" y="72" width="5" height="5" rx="1" /><path class="i-door" d="M98 85v-9h6v9Z" /></g>`}
      ${stage >= 2 && html`<${Tree} x=${stage >= 4 ? 82 : 100} y=${87} k=${stage >= 4 ? 0.9 : 1.1} kind=${kind} />`}
      ${stage >= 3 && html`<${Tree} x=${stage >= 5 ? 153 : 134} y=${stage >= 5 ? 89 : 86} k=${stage >= 5 ? 0.6 : 0.78} kind=${kind} />`}
      ${stage >= 6 && html`<g class="i-boat"><path class="i-hull" d="M12 97h26l-4 7H17Z" /><path class="i-sail" d="M25 94V74l11 20Z" /><path class="i-sail" d="M22.500 94V80l-7 14Z" /></g>`}
      ${done && html`<g class="i-flag"><path d="M52 90V60" /><path class="i-cloth" d="M52 60h15l-4.500 5 4.500 5H52Z" /></g>`}
    </g></svg>`;
}
