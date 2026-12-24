// 一張海報放進畫面：有照片用照片，沒有就照片名畫一張。重畫清單時不會重做，換了片名或照片才換。
import { h, pic } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { poster, tint } from './poster.mjs';

export const look = (x) => ({ title: x.title, y: x.data.y, by: x.data.by, art: x.data.art });
/** 這部片子的顏色，直接給 style 用 */
export const paper = (x) => tint(look(x)).css;
/** o：{ class, small 縮圖, bare 只要圖不要字 } */
export function bill(x, o = {}) {
  const d = x.data, key = 'bill' + (o.bare ? 'b' : o.small ? 's' : '') + (d.pic || [x.title, d.art || 0, d.by, d.y].join('|'));
  return h('span.shelf-bill', { key, class: o.class, keep: true, ref: (el) => { if (!el.firstChild) el.append(d.pic ? pic(() => blobURL(d.pic), { alt: '' }) : poster(look(x), o)); } });
}
