// 信封、郵票、郵戳、信紙。全部是 SVG 與 CSS，顏色跟著主題。
import { html } from '../../core/lib.mjs';
import { cx } from '../../core/ui.mjs';
import { addressOf, dayText } from './letters.mjs';

// 郵票是 34×42 的小畫：--ts 淡底、--tc 本色、--ti 深色
export const STAMPS = [
  { id: 'moon', name: '月亮', tone: 'taro', art: '<path d="M21 8a9 9 0 1 0 6.6 15A10 10 0 0 1 21 8z" fill="var(--ti)"/><path d="M0 33c6-4 12-4 17 0s11 4 17 0v9H0z" fill="var(--tc)"/><path d="M27 9v4M25 11h4M8 14v3M6.5 15.5h3" stroke="var(--ti)" stroke-linecap="round"/>' },
  { id: 'sun', name: '早晨', tone: 'cheese', art: '<circle cx="17" cy="23" r="8" fill="var(--tc)"/><path d="M17 8v4M6 12l2.8 2.8M28 12l-2.8 2.8" stroke="var(--ti)" stroke-width="1.3" stroke-linecap="round"/><path d="M0 26h34v16H0z" fill="var(--ts)"/><path d="M4 26h26M8 30.5h18M12 35h10" stroke="var(--ti)" stroke-width="1.3" stroke-linecap="round"/>' },
  { id: 'wave', name: '海', tone: 'sea', art: '<path d="M0 25c3-3 5.5-3 8.5 0s5.5 3 8.5 0 5.5-3 8.5 0 5.5 3 8.5 0v17H0z" fill="var(--tc)"/><path d="M4 33c2-1.6 4-1.6 6 0s4 1.6 6 0M17 38c2-1.6 4-1.6 6 0s4 1.6 6 0" fill="none" stroke="var(--ts)" stroke-width="1.3" stroke-linecap="round"/><path d="M17 7v13M17 8l7 10h-7M12 20h11l-1.5 3h-8z" fill="var(--ts)" stroke="var(--ti)" stroke-width="1.2" stroke-linejoin="round"/>' },
  { id: 'leaf', name: '葉子', tone: 'matcha', art: '<path d="M9 34C6 20 14 9 28 8c1 15-6 25-19 26z" fill="var(--tc)"/><path d="M6 38C11 28 17 20 24 13M13.5 27l-.5-7M18 21.5l7-.5" fill="none" stroke="var(--ti)" stroke-width="1.2" stroke-linecap="round"/>' },
  { id: 'house', name: '家', tone: 'caramel', art: '<path d="M0 34h34v8H0z" fill="var(--tc)"/><path d="M8 19h18v15H8z" fill="var(--ts)" stroke="var(--ti)" stroke-width="1.2"/><path d="M5 20 17 9l12 11z" fill="var(--tc)" stroke="var(--ti)" stroke-width="1.2" stroke-linejoin="round"/><path d="M14.5 34v-8h5v8" fill="none" stroke="var(--ti)" stroke-width="1.2"/>' },
  { id: 'flower', name: '花', tone: 'strawberry', art: '<path d="M17 21v17M17 33c-4 0-6-2-7-5M17 30c3 0 5-2 6-4" fill="none" stroke="var(--ti)" stroke-width="1.2" stroke-linecap="round"/><g fill="var(--tc)"><circle cx="17" cy="10.5" r="4"/><circle cx="22.3" cy="14.3" r="4"/><circle cx="20.3" cy="20.5" r="4"/><circle cx="13.7" cy="20.5" r="4"/><circle cx="11.7" cy="14.3" r="4"/></g><circle cx="17" cy="16" r="2.8" fill="var(--ts)"/>' },
  { id: 'peak', name: '山', tone: 'gray', art: '<circle cx="25" cy="12" r="3.5" fill="var(--tc)"/><path d="M-2 36 12 14l9 14 4-6 11 14v8H-2z" fill="var(--tc)"/><path d="m12 14 4.5 7-2.5 1.5-2-1.5-2 1.8-2.3-1.4z" fill="var(--ts)"/><path d="M0 36h34" stroke="var(--ti)" stroke-width="1.2"/>' },
  { id: 'cat', name: '芝芝', tone: 'cocoa', art: '<path d="M8 38c0-13 0-21 1.5-24l5 4h5l5-4C26 17 26 25 26 38z" fill="var(--tc)"/><path d="M13.5 24.5v1.5M20.5 24.5v1.5M15.5 29c1 .9 2 .9 3 0" fill="none" stroke="var(--ts)" stroke-width="1.4" stroke-linecap="round"/><path d="M12 12.5 17 6l6.5 6z" fill="var(--cheese)"/>' }
];
export const stampOf = (id) => STAMPS.find((s) => s.id === id) || STAMPS[0];
// 齒孔：用信封的顏色在白邊上點一圈，不用真的挖洞
export const stampSVG = (id) => `<rect x="1" y="1" width="42" height="50" fill="var(--stamp, #fffdf8)"/><rect x="1" y="1" width="42" height="50" fill="none" stroke="var(--env)" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0 4.62"/><svg x="5" y="5" width="34" height="42" viewBox="0 0 34 42"><rect width="34" height="42" fill="var(--ts)"/>${stampOf(id).art}</svg>`;
export const Stamp = ({ id, class: c, label }) => html`<svg class=${cx('po-stamp', 't-' + stampOf(id).tone, c)} viewBox="0 0 44 52" role=${label ? 'img' : undefined} aria-label=${label ? stampOf(id).name + '郵票' : undefined} aria-hidden=${label ? undefined : 'true'} dangerouslySetInnerHTML=${{ __html: stampSVG(id) }} />`;
export const markSVG = (iso) => `<g fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="70" cy="28" r="25"/><circle cx="70" cy="28" r="20.5" stroke-width=".8"/><path d="M2 17c6-4 10-4 16 0s10 4 16 0 6-3 10-1M2 25c6-4 10-4 16 0s10 4 16 0 5-3 9-1.5M2 33c6-4 10-4 16 0s10 4 16 0 5-3 9-1M2 41c6-4 10-4 16 0s10 4 16 0 6-3 11-1"/><path d="M52 21.5h36M52 34.5h36" stroke-width=".8"/></g><g fill="currentColor" text-anchor="middle" font-family="inherit"><text x="70" y="17.5" font-size="7.5">芝芝郵局</text><text x="70" y="31" font-size="9.5" font-weight="600">${iso ? iso.slice(2, 10).replaceAll('-', '.') : ''}</text><text x="70" y="44.5" font-size="7">寄出</text></g>`;
export const Postmark = ({ iso, fresh }) => html`<svg class=${cx('po-mark', fresh && 'is-fresh')} viewBox="0 0 98 56" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: markSVG(iso) }} />`;

// 信封正面
/** to 換掉信封上的收件人（小工具的信封很小，只寫「給我」） */
export function Envelope({ l, mark, fresh, size, to }) {
  const from = l.from ? `${l.from}寄` : l.sentAt ? dayText(l.sentAt) + '寄' : '';
  return html`<div class=${cx('po-env', size && 'is-' + size)} data-paper=${l.paper}><span class="po-to"><small>給</small><b>${to || (size === 's' && !l.toName && !l.from && l.openAt ? `${+l.openAt.slice(0, 4)}.${+l.openAt.slice(5, 7)}.${+l.openAt.slice(8, 10)} 的我` : addressOf(l))}</b></span>${from && html`<span class="po-from">${from}</span>`}<${Stamp} id=${l.stamp} />${mark && html`<${Postmark} iso=${l.sentAt || mark} fresh=${fresh} />`}</div>`;
}
// 信封背面：蓋子會翻開，信紙滑出來
export const EnvelopeBack = ({ l, opening }) => html`<div class=${cx('po-back', opening && 'is-open')} data-paper=${l.paper} aria-hidden="true"><i class="po-in" /><i class="po-slip" /><i class="po-pocket" /><i class="po-flap" /></div>`;

export const PAPERS = [{ v: 'line', label: '橫線' }, { v: 'grid', label: '方格' }, { v: 'plain', label: '白紙' }, { v: 'vert', label: '直書' }, { v: 'air', label: '航空信' }, { v: 'leaf', label: '草葉' }, { v: 'night', label: '夜空' }];
export const FACES = [{ v: 'hand', label: '手寫' }, { v: 'serif', label: '明體' }, { v: 'ui', label: '黑體' }];
export const PaperThumb = ({ id }) => html`<i class="po-thumb" data-paper=${id} />`;
const LEAF = '<path d="M96 96C70 92 58 74 60 48M96 96c-6-20-2-42 12-58M96 96c-30 2-52-6-64-24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><g fill="currentColor"><path d="M60 48c-7 3-13-1-14-8 7-2 13 2 14 8zM64 66c-8 0-13-6-12-13 8 1 13 6 12 13zM74 80c-8 2-14-3-15-10 8 0 14 4 15 10zM108 38c1-7 7-12 13-11 0 8-6 13-13 11zM101 52c-7-3-9-10-6-16 6 4 9 10 6 16zM96 68c7-4 14-2 17 4-6 4-13 3-17-4zM32 72c-6 1-11-3-12-9 6-1 12 3 12 9zM46 85c-7 3-14 0-16-6 7-3 14 0 16 6z" opacity=".75"/></g>';
/** 一張信紙。children 是內容（輸入框或文字） */
export const Paper = ({ l, children, class: c }) => html`<div class=${cx('po-paper', 'f-' + (l.face || 'hand'), c)} data-paper=${l.paper}>${l.paper === 'leaf' && html`<svg class="po-leaf" viewBox="0 0 128 100" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: LEAF }} />`}${children}</div>`;
