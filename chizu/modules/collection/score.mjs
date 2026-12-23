// 評分：存的一律是 0–100，畫面上看你習慣哪一種。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Icon, Slider, cx } from '../../core/ui.mjs';

export const STYLES = [{ v: 'stars', label: '五顆星' }, { v: 'ten', label: '十分' }, { v: 'heart', label: '愛心' }, { v: 'words', label: '一句話' }, { v: 'none', label: '不評分' }];
export const WORDS = [[100, '神作'], [80, '很喜歡'], [60, '還不錯'], [40, '普通'], [20, '不合胃口']];
export const styleOf = (shelf) => settings.get('collection.score.' + shelf.id) || shelf.style || 'stars';
const has = (n) => n !== null && n !== undefined && n !== '';
export const wordOf = (n) => WORDS.reduce((a, b) => (Math.abs(b[0] - n) < Math.abs(a[0] - n) ? b : a))[1];
/** 清單上的短寫法；純文字，報讀和匯出也用這個 */
export function scoreText(n, style) { if (!has(n) || style === 'none') return ''; return style === 'ten' ? String(Math.round(n) / 10) : style === 'heart' ? (n >= 50 ? '喜歡' : '') : style === 'words' ? wordOf(n) : `${Math.round(n / 10) / 2} 星`; }
export function Score({ n, style }) {
  if (!has(n) || style === 'none') return null; if (style === 'heart') return n >= 50 ? html`<span class="cl-heart" aria-label="喜歡"><${Icon} n="heart" fill /></span>` : null; if (style !== 'stars') return html`<span class="cl-sc">${scoreText(n, style)}</span>`;
  return html`<span class="cl-stars" role="img" aria-label=${scoreText(n, style)}><i style=${{ width: `${n}%` }}>★★★★★</i><b>★★★★★</b></span>`;
}
/** 可以改的：星星再點一次是半顆，第三次清掉 */
export function ScoreInput({ value, style, onChange }) {
  const [hover, set] = useState(0), v = has(value) ? value : 0; if (style === 'none') return null;
  if (style === 'heart') return html`<button type="button" class=${cx('cl-love', v >= 50 && 'is-on')} aria-pressed=${v >= 50} onClick=${() => onChange(v >= 50 ? null : 100)}><${Icon} n="heart" fill=${v >= 50} size=${26} /><span>${v >= 50 ? '喜歡' : '點一下，記得你喜歡'}</span></button>`;
  if (style === 'words') return html`<div class="cl-words" role="radiogroup" aria-label="評分">${WORDS.map(([n, w]) => html`<button type="button" key=${n} role="radio" aria-checked=${has(value) && wordOf(v) === w} class=${cx(has(value) && wordOf(v) === w && 'is-on')} onClick=${() => onChange(has(value) && wordOf(v) === w ? null : n)}>${w}</button>`)}</div>`;
  if (style === 'ten') return html`<div class="cl-ten"><b>${has(value) ? Math.round(v) / 10 : '–'}</b><${Slider} label="幾分" value=${Math.round(v) / 10} min=${0} max=${10} step=${0.5} onChange=${(x) => onChange(Math.round(x * 10))} format=${() => ''} /></div>`;
  return html`<div class="cl-star" role="radiogroup" aria-label="評分" onPointerLeave=${() => set(0)}>${[1, 2, 3, 4, 5].map((k) => { const n = hover ? hover * 20 : v, part = Math.max(0, Math.min(1, (n - (k - 1) * 20) / 20)); return html`<button type="button" key=${k} role="radio" aria-checked=${Math.ceil(v / 20) === k} aria-label=${`${k} 顆星`} onPointerEnter=${(e) => e.pointerType === 'mouse' && set(k)} onClick=${() => { set(0); onChange(v === k * 20 ? k * 20 - 10 : v === k * 20 - 10 ? null : k * 20); }}><i>★</i><b style=${{ width: `${part * 100}%` }}>★</b></button>`; })}<span>${has(value) ? `${Math.round(v / 10) / 2}` : ''}</span></div>`;
}
