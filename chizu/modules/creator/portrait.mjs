// 角色的樣子：差分 → 立繪 → 替身 → 名字的第一個字。每個地方都用這一個，換了立繪全部一起換。
//   <Portrait p face="差分 id 或表情名" outfit="服裝 id" crop="bust|full|face" />
//   await artImage(p, { face, outfit, crop }) → 可以畫到 canvas 上的圖，沒有就 null
import { html } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Img, cx, loadCSS } from '../../core/ui.mjs';
import { figureSvg, svgUrl, MOODS } from './figure.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);                                   // 劇情、素材、今日頁也會用到頭像，樣式要跟著來
const moodId = (name) => MOODS.find(([id, n]) => id === name || n === name)?.[0];
/** 差分分兩種：表情（face）和服裝（outfit）。替身自己就會做表情，所以沒有放圖也能換 */
export function looksOf(p, type) {
  const own = (p?.looks || []).filter((l) => l.type === type); if (type !== 'face' || !p?.figure) return own;
  return [...own, ...MOODS.filter(([id, n]) => id !== 'calm' && !own.some((l) => l.name === n)).map(([id, name]) => ({ id, name, type, mood: id }))];
}
export const findLook = (p, key) => (key ? (p?.looks || []).find((l) => l.id === key || l.name === key) || null : null);
export function artOf(p, { face, outfit, crop = 'bust' } = {}) {
  const look = findLook(p, face), wear = findLook(p, outfit), pic = look?.photo?.[0] || wear?.photo?.[0] || p?.photo?.[0];
  if (pic?.blobId || pic?.url) return { id: pic.blobId || pic.url };
  return p?.figure ? { svg: figureSvg({ ...p.figure, ...wear?.figure }, { mood: moodId(look?.name || face) || 'calm', crop }) } : null;
}
export function Portrait({ p, face, outfit, crop = 'bust', class: c, alt }) {
  const art = artOf(p, { face, outfit, crop }), name = alt ?? p?.title ?? '';
  if (art?.id) return html`<span class=${cx('cr-art', 'is-' + crop, c)}><${Img} id=${art.id} alt=${name} draggable=${false} /></span>`;
  if (art?.svg) return html`<span class=${cx('cr-art is-figure', 'is-' + crop, c)}><img src=${svgUrl(art.svg)} alt=${name} draggable=${false} /></span>`;
  return html`<span class=${cx('cr-art is-blank', 'is-' + crop, c)} role="img" aria-label=${name ? `${name}，還沒有立繪` : '還沒有立繪'}><b>${[...(p?.title || '？')][0]}</b></span>`;
}
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('有一張圖打不開')); i.src = src; });
/** 圖片不見了、壞掉了就回 null，匯出時留白，不要整張失敗 */
export async function pictureOf(src) {
  if (!src) return null;
  try {
    if (src.startsWith('<svg')) { const i = await load(svgUrl(src.replace('<svg ', '<svg width="960" height="1600" '))); return i; }
    if (/^(https?|data):/.test(src)) return await load(src);
    const url = await blobs.url(src); return url ? await load(url) : null;
  } catch (e) { console.warn(e); return null; }
}
export const artImage = (p, opts) => { const a = artOf(p, { crop: 'full', ...opts }); return pictureOf(a?.id || a?.svg); };
