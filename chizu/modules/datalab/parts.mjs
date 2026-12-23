// 好幾個畫面都用到的小零件：種類圖示、小分布圖、把每一欄說成一句話。
import { html } from '../../core/lib.mjs';
import { Icon, cx, loadCSS } from '../../core/ui.mjs';
import { show, TYPES } from './engine/frame.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const TYPE_ICON = { number: 'hash', date: 'calendar', text: 'type', bool: 'square-check' };
export const TypeIcon = ({ type, size = 16 }) => html`<${Icon} n=${TYPE_ICON[type] || 'type'} size=${size} title=${TYPES[type]} />`;
export const num = (n) => (n ?? 0).toLocaleString('en-US');
export const pct = (a, b) => { const p = b ? (a / b) * 100 : 0; return p > 0 && p < 1 ? '不到 1%' : `${Math.round(p)}%`; };
const day = (s) => s?.slice(0, 10).split('-').map(Number).join('/');

/** 前後多出來的空格看不見，畫出來才知道兩個字差在哪 */
export const seen = (t) => (typeof t === 'string' && /^\s|\s$|\s\s/.test(t) ? t.split(/(^\s+|\s+$|\s{2,})/).map((x, i) => (i % 2 ? [...x].slice(0, 3).map(() => html`<mark class="dl-sp" title="空格" />`) : x)) : t);

/** 一句話說這一欄 */
export function gist(c) {
  if (!c.have) return '整欄都是空的';
  if (c.type === 'number') return `${show(c.min, c)} 到 ${show(c.max, c)}，平均 ${show(c.mean, c)}`;
  if (c.type === 'date') return day(c.min) === day(c.max) ? `都是 ${day(c.min)}` : `${day(c.min)} 到 ${day(c.max)}`;
  if (c.distinct === 1) return `全部都是「${show(c.top[0].v, c)}」`;
  if (c.unique) return `每一筆都不一樣，例如 ${show(c.top[0].v, c)}`;
  return `${num(c.distinct)} 種，最多的是「${show(c.top[0].v, c)}」`;
}
/** 分布：數字和日期畫直方，文字畫各佔多少 */
export function Spread({ c, tall }) {
  if (c.hist?.length > 1) { const max = Math.max(...c.hist.map((h) => h.n)); return html`<span class=${cx('dl-bars', tall && 'is-tall')} aria-hidden="true">${c.hist.map((h, i) => html`<i key=${i} style=${{ height: h.n ? `max(2px, ${(h.n / max) * 100}%)` : '0' }} title=${`${show(h.from, c)}${h.to !== h.from ? ` 到 ${show(h.to, c)}` : ''}：${num(h.n)} 筆`} />`)}</span>`; }
  if (!c.have || c.unique || !c.top.length) return html`<span class="dl-none" aria-hidden="true" />`;
  const list = c.top.slice(0, 4), rest = c.have - list.reduce((a, x) => a + x.n, 0);
  return html`<span class="dl-share" aria-hidden="true">${list.map((x, i) => html`<i key=${i} class=${'n' + i} style=${{ flexGrow: x.n }} title=${`${show(x.v, c)}：${num(x.n)} 筆`} />`)}${rest > 0 && html`<i class="n-r" style=${{ flexGrow: rest }} title=${`其他：${num(rest)} 筆`} />`}</span>`;
}
