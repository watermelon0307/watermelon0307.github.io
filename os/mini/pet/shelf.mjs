// 牠的東西和牠的照片，放進頁面裡用。照片一張一張拍，拍好了自己浮出來；這台裝置畫不出來就留白，文字都還在。
import { h } from '../../social/kit.mjs';
import { density } from '../farm/pix.mjs';
import { portrait, still } from './view.mjs';
import { rack, toyShape, nook as nookShape } from './props.mjs';
import { paintRoom, lightAt } from './room.mjs';

const mine = new Map();
/** 一張照片。key 一樣就沿用畫面上那一張，不會閃 */
export function shot(key, make, w, h0, label) {
  return h('span.pet-shot', { key: 'shot' + key, keep: true, style: { width: w + 'px', height: h0 + 'px' }, role: label ? 'img' : undefined, 'aria-label': label, 'aria-hidden': label ? undefined : 'true', ref: (el) => { if (el.__shot !== key) { el.__shot = key; hang(el, key, make); } } });
}
/** 重畫的時候會先做一份新的節點、通常用不到就丟掉：等它真的在畫面上才去拍 */
async function hang(el, key, make) {
  if (!el.isConnected) await new Promise(requestAnimationFrame); if (!el.isConnected) { el.__shot = null; return; }
  try { const c = await make(); if (el.__shot !== key) return; const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); el.replaceChildren(o); el.classList.add('on'); } catch { el.classList.add('off'); }
}
const thing = (key, [list, s, pitch], w, h0) => shot(key + w, () => still(key, () => list, { w, h: h0, s: s * Math.min(h0 / 66, w / 84), pitch, y: .82 }), w, h0);
/** 架子上做那件事要用的東西 */
export const object = (kind, act, o, w = 84, h0 = 66) => thing(['rack', kind, act, act === 'play' ? o.toy : act === 'sleep' ? o.bed : ''].join(), rack(kind, act, o), w, h0);
export const toy = (id, w = 84, h0 = 66) => thing('toy' + id, toyShape(id), w, h0);
export function nook(kind, id, w = 84, h0 = 66) {
  if (kind !== 'plant') return thing('nook' + kind + id, nookShape(kind, id), w, h0);
  return shot('pot' + id + w, async () => { const { pot } = await import('./plant.mjs'); return still('pot' + id, () => pot(id), { w, h: h0, s: 1.05 * Math.min(h0 / 66, w / 84), pitch: 14, y: .84 }); }, w, h0);
}
/** 牠的照片：g 長大了多少（0–1） */
export const figure = (o, w, h0, label) => shot(['figure', o.kind, o.coat, o.seed ?? 5, o.g ?? 1, o.pose, o.yaw, w, h0].join(), () => portrait({ ...o, w, h: h0 }), w, h0, label);
/** 房間的小圖 */
export function room(id, w, h0, hour = 9) {
  return shot(['room', id, w, h0].join(), async () => { const k = id + w + h0, d = Math.min(2, density()); if (!mine.has(k)) { const c = document.createElement('canvas'); c.width = Math.round(w * d); c.height = Math.round(h0 * d); paintRoom(c, { w, h: h0, d, room: id, light: lightAt(hour), x: w / 2, y: h0 * .82, near: w / 390, seed: 7 }); mine.set(k, c); } return mine.get(k); }, w, h0);
}
