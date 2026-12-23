// 芝芝：戴著一小塊三角起司的奶油小貓。臉和全身是同一份畫法（parts.mjs），全部是 SVG，不載圖片。
//   <ChizuFace mood size wear coat />                 只有頭，26px 起都看得清楚
//   <Chizu pose mood size wear coat flip still />     全身。pose 見 POSES；wear＝{ hat, eyes, neck }；still 不動
//   <Stamp text />                                    「存好了」的印章：一個乾淨的三角起司輪廓
//   MOODS POSES HATS NECKS EYEWEAR COATS              名單（桌寵的房間、設定頁用）
//   look()／setLook()                                 使用者幫芝芝換的樣子，全站的芝芝都一起換
import { html } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { loadCSS, cx } from '../core/ui/hooks.mjs';
import { Head, EXPR, POSE, HATS, NECKS, EYEWEAR, COATS } from './parts.mjs';
loadCSS(new URL('./mascot.css', import.meta.url).href);

export { HATS, NECKS, EYEWEAR, COATS };
export const MOODS = Object.keys(EXPR), POSES = Object.entries(POSE).map(([id, p]) => ({ id, name: p.name }));
export const look = () => settings.get('mascot.look', {});
export const setLook = (patch) => settings.set('mascot.look', (v) => ({ ...v, ...patch }));
const coatOf = (id) => COATS[id] || COATS.cream;

export function ChizuFace({ mood = 'idle', size = 40, wear, coat, still, class: c }) {
  const mine = look(), k = coatOf(coat || mine.coat);
  return html`<svg class=${cx('mz mz-face', 'm-' + mood, still && 'is-still', size < 30 && 'is-small', c)} viewBox="2 1 44 43.5" style=${{ width: size + 'px', height: size + 'px', ...k.vars }} aria-hidden="true"><${Head} mood=${mood} wear=${wear || { hat: mine.hat, eyes: mine.eyes }} mark=${k.mark} /></svg>`;
}
export function Chizu({ pose = 'sit', mood = 'idle', size = 120, wear, coat, flip, still, label, class: c }) {
  const mine = look(), k = coatOf(coat || mine.coat), p = POSE[pose] || POSE.sit;
  return html`<svg class=${cx('mz mz-body', 'p-' + pose, 'm-' + mood, flip && 'is-flip', still && 'is-still', c)} viewBox="6 0 108 116" style=${{ width: size + 'px', height: size * 1.074 + 'px', ...k.vars }} role=${label ? 'img' : undefined} aria-label=${label} aria-hidden=${label ? undefined : 'true'}>${pose !== 'peek' && html`<ellipse class="mz-shade" cx="60" cy="112" rx="36" ry="3" />`}<g class="mz-all">${p.draw({ mood, wear: wear || mine, mark: k.mark })}</g></svg>`;
}
// 存檔成功的印章。只有輪廓和一個勾，蓋下來 240ms
export const Stamp = ({ text = '存好了', size = 72 }) => html`<span class="mz-stamp" role="status"><svg viewBox="0 0 48 48" style=${{ width: size + 'px', height: size + 'px' }} aria-hidden="true"><path d="M21.4 8.6C22.6 6.7 25.4 6.7 26.6 8.6L42 33.4C43.4 35.6 41.8 38.4 39.2 38.4H8.8C6.2 38.4 4.6 35.6 6 33.4Z" /><path d="M17.6 28.4l4.4 4.2 8.4-9" /></svg><b>${text}</b></span>`;
