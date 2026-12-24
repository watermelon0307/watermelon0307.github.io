// 封面。有圖就用圖；沒有圖時用書名和兩個顏色排一張，同一件每次都長一樣。
import { html } from '../../core/lib.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { lum } from '../../core/color.mjs';
import { Thumb } from '../album/thumb.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { platformColor } from './kinds.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// [底, 字與圖形, 第三個顏色]
const PAIRS = [['#2f4858', '#f6e3c0', '#e58f65'], ['#f3e6cf', '#7a2f35', '#d9a441'], ['#3f5d4c', '#f3ecd3', '#e2b04a'], ['#e7b657', '#3b2b25', '#fff6df'], ['#5a4a86', '#f3e9fb', '#f1b5a5'], ['#1f2a44', '#f4c987', '#7fa3a1'], ['#d9694c', '#fff1de', '#3d2b2a'], ['#dfe8e2', '#27474a', '#e07a5f'], ['#e9c9c4', '#4a2b36', '#a14d57'], ['#37322e', '#f1e8d8', '#c9a15a'], ['#a9c3cf', '#22384a', '#fdf3da'], ['#8a3f3a', '#f8e4cd', '#e9b35f']];
const seedOf = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
export const colorsFor = (x) => PAIRS[seedOf(x.title) % PAIRS.length];
/** 書背與光暈用的主色：封面圖有算過顏色就用圖的 */
export const toneFor = (x) => (x.pal?.length ? [x.pal[0], lum(x.pal[0]) > 0.42 ? '#33291f' : '#fffaf0'] : colorsFor(x));
const LOOKS = ['upright', 'bands', 'big', 'disc', 'frame', 'split'], len = (t) => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.55), 0);
function Drawn({ x, ratio }) {
  const h = seedOf(x.title), [a, b, c] = colorsFor(x), n = len(x.title), tall = ratio < 0.9, look = n > 11 ? ['bands', 'frame', 'split'][h % 3] : LOOKS[(h >> 5) % LOOKS.length], size = n <= 3 ? 25 : n <= 5 ? 18 : n <= 8 ? 14.5 : n <= 14 ? 11.5 : 9.4, first = [...x.title][0];
  return html`<span class=${cx('cl-dr is-' + look, !tall && 'is-sq')} style=${{ '--a': a, '--b': b, '--c': c, '--z': size + 'cqw' }}>${look === 'big' && html`<i>${first}</i>`}${look === 'disc' && html`<i />`}<b>${x.title}</b>${x.creator && html`<small>${x.creator}</small>`}<u aria-hidden="true">${first}</u></span>`;
}
/** 歌單沒有自己的圖時，借第一首有封面的歌 */
const songFace = (x) => { for (const s of x.songs || []) { const o = s.mediaId && store.peek(s.mediaId); if (o?.cover && !o.deletedAt) return o.cover; } return null; };
/** shelf 決定比例和外殼：遊戲盒上面有平台色條，其他就是一張圖 */
export function Cover({ x, shelf, class: c }) {
  const id = photoOf(x) || songFace(x), art = id ? html`<${Thumb} id=${id} o=${x} />` : html`<${Drawn} x=${x} ratio=${shelf.ratio} />`;
  return html`<span class=${cx('cl-cv is-' + shelf.shape, c)} style=${{ '--r': shelf.ratio, '--tone': toneFor(x)[0] }}>${shelf.shape === 'case' ? html`<em style=${{ background: platformColor(x.platform) }}>${x.platform || '遊戲'}</em><span>${art}</span>` : art}</span>`;
}
