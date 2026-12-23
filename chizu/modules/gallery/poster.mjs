// 每一場展的海報。展場不同，海報的排法就不同；大廳、小工具、匯出的圖都看得出是哪一種。
import { html } from '../../core/lib.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';
import { roomVars } from './halls.mjs';
import { Piece, hash, toneOf } from './piece.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const RANK = { xl: 0, l: 1, m: 2, s: 3 }, len = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.56), 0);
export const starsOf = (show) => show.works.filter((w) => w.kind !== 'words').sort((a, b) => RANK[a.size] - RANK[b.size]);
const Pic = ({ w, class: c, style }) => (w ? html`<span class=${cx('gy-po-p is-' + w.kind, c)} style=${{ '--k': w.ratio, ...style }}><${Piece} w=${w} small /></span>` : null), T = ({ show }) => html`<b>${show.title}</b>`, count = (show) => `${show.works.length} 件`;
const LOOK = {
  white: ({ show, top }) => html`<${Pic} w=${top[0]} /><span class="gy-po-t"><${T} show=${show} /><small>${show.sub || count(show)}</small></span>`,
  corridor: ({ show, top }) => html`<i class="is-l" /><i class="is-r" /><i class="is-f" /><i class="is-c" /><${Pic} w=${top[0]} /><span class="gy-po-t"><${T} show=${show} /><small>${show.sub || count(show)}</small></span>`,
  salon: ({ show, top }) => html`<span class="gy-po-g">${top.slice(0, 7).map((w) => html`<${Pic} key=${w.id} w=${w} />`)}</span><span class="gy-po-t"><${T} show=${show} /></span>`,
  cinema: ({ show, top }) => html`<${Pic} w=${top[0]} /><span class="gy-po-t"><${T} show=${show} /><small>${show.sub || ''}</small><em>${show.works.map((w) => w.title).filter(Boolean).slice(0, 12).join('　')}</em></span>`,
  library: ({ show, top }) => html`<span class="gy-po-t"><${T} show=${show} /><small>${show.sub || count(show)}</small></span><span class="gy-po-r">${top.slice(0, 13).map((w) => html`<i key=${w.id} style=${{ '--c': toneOf(w), '--t': 62 + (hash(w.id) % 38) + '%', '--g': 1 + (hash(w.id) % 5) / 4 }} />`)}</span>`,
  plinth: ({ show, top }) => html`<span class="gy-po-t"><${T} show=${show} /><small>${show.sub || count(show)}</small></span><${Pic} w=${top[0]} /><i />`,
  records: ({ show, top }) => html`<span class="gy-po-d" style=${{ '--tone': top[0] ? toneOf(top[0]) : '#8a6440' }}>${top[0] && html`<${Piece} w=${top[0]} small />`}</span><span class="gy-po-t"><${T} show=${show} /><small>${show.sub || count(show)}</small></span>`,
  paper: ({ show, top }) => html`<span class="gy-po-t"><${T} show=${show} /><small>${show.sub || count(show)}</small></span><${Pic} w=${top[0]} /><u>${show.works.length}</u>`
};
export function Poster({ show, class: c }) { const n = len(show.title), View = LOOK[show.hall.v] || LOOK.white; return html`<span class=${cx('gy-po is-' + show.hall.v, c)} style=${{ ...roomVars(show.ex), '--z': (n <= 4 ? 17 : n <= 6 ? 13.5 : n <= 9 ? 10.5 : n <= 14 ? 8.6 : 7) + 'cqw' }}><${View} show=${show} top=${starsOf(show)} /></span>`; }
/** 選展場用的小圖：一眼看得出走法不一樣 */
const S = { white: 'M0 62H120 M14 20h20v26H14z M46 14h30v36H46z M88 24h18v22H88z', corridor: 'M0 0L44 26V54L0 80 M120 0L76 26V54L120 80 M44 26H76V54H44z M12 24L30 32V52L12 58z M108 24L90 32V52L108 58z', salon: 'M8 8h24v18H8z M36 8h34v28H36z M74 8h16v22H74z M94 8h18v30H94z M8 30h24v30H8z M36 40h16v26H36z M56 40h34v18H56z M94 42h18v24H94z', cinema: 'M22 12H98V48H22z M10 6V56 M110 6V56 M6 74q7-14 14 0 M26 74q7-14 14 0 M46 74q7-14 14 0 M66 74q7-14 14 0 M86 74q7-14 14 0', library: 'M10 6H110V74H10z M10 40H110 M18 14V40 M26 12V40 M34 18V40 M44 16h16v24H44z M70 12V40 M78 16V40 M88 12V40 M98 18V40 M20 48V74 M30 50V74 M42 48h16v26H42z M68 50V74 M78 48V74 M90 50V74', plinth: 'M0 58H120 M48 14h24v32H48z M42 46h36v26H42z M12 28h16v20H12z M8 48h24v18H8z M92 28h16v20H92z M88 48h24v18H88z', records: 'M8 8h26v26H8z M40 8h26v26H40z M8 40h26v26H8z M40 40h26v26H40z M94 22a20 20 0 1 0 .1 0z M94 37a5 5 0 1 0 .1 0z', paper: 'M22 6H98V76H22z M30 14H70 M30 22H56 M30 32H90V54H30z M30 62H62 M30 68H54' };
export const HallMini = ({ v }) => html`<svg viewBox="0 0 120 80" aria-hidden="true" class="gy-mini"><path d=${S[v]} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" /></svg>`;
