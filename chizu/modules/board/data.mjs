// 參考板的資料：一塊板子是一筆 board，圖片的原檔放在檔案庫，板子只記位置和調整。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { today, fmtShort } from '../../core/time.mjs';
import { unionBoxes } from '../../canvas/geom.mjs';
import { imageSize } from '../../canvas/surface.mjs';
import { pack, sizeOf } from './pack.mjs';

/** 現在打開著的那一塊（BoardSession）。工具要知道使用者選了哪張圖 */
export const opened = signal(null);
export const GROUPS = ['角色', '場景', '服裝', '道具', '介面', '配色'];
export const boards = () => store.all('board', { archived: false }).sort((a, b) => (b.seenAt || b.updatedAt).localeCompare(a.seenAt || a.updatedAt));
export const lastBoard = () => { const o = store.peek(settings.peek('board.last')); return o && !o.deletedAt && o.kind === 'board' ? o : boards()[0] || null; };
export const picsOf = (doc) => (doc?.nodes || []).filter((n) => n.type === 'image');
export const kids = (doc) => ({ nodes: doc?.nodes || [], edges: doc?.edges || [] });
export const freshTitle = () => `參考板 ${fmtShort(today())}`;
export const newBoard = (data = {}) => store.create('board', { title: freshTitle(), group: '', gray: false, doc: { nodes: [], edges: [] }, count: 0, ...data }, { label: '新的參考板' });
/** 每張圖一開始佔差不多大的面積；原圖的尺寸記在 nw、nh，放大看時用原檔 */
export const boxFor = (w, h) => { const k = 420 / Math.sqrt(w * h); return { w: Math.max(40, Math.round(w * k)), h: Math.max(40, Math.round(h * k)) }; };
function pictureNode(blobId, file, size, info) {
  const title = info.title || (file.name || '').replace(/\.\w+$/, '');
  const kept = Object.fromEntries(['from', 'author', 'note', 'media'].filter((k) => info[k]).map((k) => [k, info[k]]));
  return { type: 'image', ...boxFor(size.w, size.h), data: { blobId, alt: /^(image|unnamed|圖片)?$/i.test(title) ? '' : title.slice(0, 120), nw: size.w, nh: size.h, bytes: file.size, mime: file.type, at: today(), ...kept }, style: {} };
}
export async function storePicture(file, info = {}) {
  const size = await imageSize(file), blobId = await blobs.put(file, { name: info.name || file.name || '圖片' });
  return pictureNode(blobId, file, size, info);
}
/** 已經在檔案庫裡的圖不再存一份，直接指過去 */
export async function fromBlob(blobId, info = {}) {
  const r = await blobs.get(blobId);
  if (!r || !/^image\//.test(r.mime || r.blob.type)) throw new Error('這個檔案不是圖片');
  return pictureNode(blobId, { name: r.name, size: r.size || r.blob.size, type: r.mime || r.blob.type }, await imageSize(r.blob), info);
}
/** 新的一批圖排好放在哪：有指定位置就以那裡為中心，不然接在現有內容的右邊 */
export function placeNew(doc, nodes, { at = null, ratio = 1.5, centre = { x: 0, y: 0 } } = {}) {
  const box = unionBoxes(kids(doc).nodes), z = Math.max(0, ...kids(doc).nodes.map((n) => n.z || 0)), made = nodes.map((n, i) => ({ id: 'n_' + shortId(10), rot: 0, z: z + i + 1, style: {}, ...n })), spots = made.length > 1 ? pack(made, { mode: 'rows', gap: 12, ratio }) : new Map(made.map((n) => [n.id, { x: 0, y: 0, w: n.w, h: n.h }])), size = sizeOf(spots);
  const o = at ? { x: at.x - size.w / 2, y: at.y - size.h / 2 } : box ? { x: box.x + box.w + 36, y: box.y } : { x: centre.x - size.w / 2, y: centre.y - size.h / 2 }; return made.map((n) => { const s = spots.get(n.id); return { ...n, x: Math.round(o.x + s.x), y: Math.round(o.y + s.y), w: s.w, h: s.h }; });
}
/** 板子沒打開時加東西（芝芝、自動化、分享進來）。打開著的話，畫面會自己收到 */
export function addTo(id, nodes, label = '放進參考板') { const o = store.peek(id), doc = kids(o.doc), made = placeNew(doc, nodes); store.update(id, { doc: { ...o.doc, nodes: [...doc.nodes, ...made], edges: doc.edges }, count: doc.nodes.length + made.length }, { label }); return made; }

// ── 色票：存在自己的設定裡，每塊板子都拿得到 ──
export const palettes = () => settings.get('color.palettes', []);
export const savePalette = (colors, name) => { const p = { id: shortId(8), name, colors, at: today() }; settings.set('color.palettes', [p, ...settings.peek('color.palettes', []).filter((x) => x.colors.join() !== colors.join())].slice(0, 60)); return p; };
export const dropPalette = (id) => settings.set('color.palettes', settings.peek('color.palettes', []).filter((p) => p.id !== id));
export const swatchNode = (colors, title = '') => ({ type: 'swatch', w: colors.length * 92, h: 116, data: { colors, title }, style: {} });
/** 色卡放在圖的正下方，跟圖差不多寬 */
export function swatchUnder(n, colors, title = '') {
  const card = swatchNode(colors, title), k = Math.min(1.4, Math.max(0.6, n.w / card.w));
  return { ...card, w: card.w * k, h: card.h * k, x: n.x, y: n.y + n.h + 16 };
}
