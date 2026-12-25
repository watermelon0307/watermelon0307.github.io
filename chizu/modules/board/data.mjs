// 參考板與素材。
//   refboard  一塊板子：nodes、edges 是畫布文件（canvas/surface.mjs），bg 底色 'canvas'|'light'|'dark'
//   asset     一個素材：type image（blobId、ratio、colors）｜color（hex）｜link（url）；tags 用共用的標籤
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { colorsOf } from '../../core/color.mjs';
import { blobs } from '../../core/blobs.mjs';
import { saveImage } from '../../core/image.mjs';
import { newId } from '../../canvas/model.mjs';

export const BG = [['canvas', '跟著主題'], ['light', '純白'], ['dark', '深灰']];
export const boardsAll = () => store.all('refboard').sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt.localeCompare(a.updatedAt));
export const picsOf = (b) => (b?.nodes || []).filter((n) => n.type === 'image' && n.data?.blobId);
export const docOf = (b) => ({ nodes: b.nodes || [], edges: b.edges || [], view: settings.peek('board.cam', {})[b.id] || null });
export const saveDoc = (id, next, label) => store.update(id, { nodes: next.nodes, edges: next.edges }, { label: label || '改參考板' });
export const saveView = (id, v) => settings.set('board.cam', (o = {}) => Object.fromEntries([...Object.entries(o).filter(([k]) => k !== id), [id, v]].slice(-30)));
export const addBoard = (title = '', more = {}) => store.create('refboard', { title, ...more }, { label: '新增參考板' });

// ── 圖片 ──
const ROW = 300, GAP = 20, phone = typeof matchMedia === 'function' && matchMedia('(max-width: 699px)').matches;
/** 好幾張圖排成等高的幾列，貼在 at 附近；沒給 at 就接在板子最下面 */
export function lay(pics, at, near = []) {
  const wide = Math.max(phone ? 560 : 900, Math.sqrt(pics.reduce((s, p) => s + p.ratio, 0)) * ROW * (phone ? 1 : 1.4)), out = []; let x = 0, y = 0;
  for (const p of pics) { const w = Math.round(ROW * p.ratio); if (x && x + w > wide) { x = 0; y += ROW + GAP; } out.push({ type: 'image', x, y, w, h: ROW, data: { blobId: p.blobId, alt: p.name || '' }, style: {} }); x += w + GAP; }
  const W = Math.max(...out.map((n) => n.x + n.w)), H = y + ROW, low = near.length ? Math.max(...near.map((n) => n.y + n.h)) + GAP * 2 : 0, dx = at ? at.x - W / 2 : near.length ? Math.min(...near.map((n) => n.x)) : 0, dy = at ? at.y - H / 2 : low;
  return out.map((n) => ({ ...n, x: Math.round(n.x + dx), y: Math.round(n.y + dy) }));
}
export async function saveAll(files) { const out = []; for (const f of files.slice(0, 60)) out.push(await saveImage(f, 2400)); return out; }
export function putPics(id, pics, at) { const b = store.peek(id); let z = Math.max(0, ...(b.nodes || []).map((n) => n.z || 0)); const add = lay(pics, at, b.nodes || []).map((n) => ({ ...n, id: newId('n'), rot: 0, z: ++z })); store.update(id, { nodes: [...(b.nodes || []), ...add] }, { label: pics.length > 1 ? `放進 ${pics.length} 張圖` : '放進一張圖' }); return add.map((n) => n.id); }
/** 一排色塊，放在 at 的位置 */
export const swatches = (list, at, size = 84) => list.map((hex, i) => ({ type: 'swatch', x: Math.round(at.x + i * (size + 8)), y: Math.round(at.y), w: size, h: size + 26, data: { hex }, style: {} }));

const seen = new Map();
/** 一張圖的代表色；算過就記住 */
export async function palette(blobId, n = 6) { const k = blobId + n; if (!seen.has(k)) seen.set(k, (async () => { const b = await blobs.blob(blobId); if (!b) throw new Error('這張圖的檔案不在這台裝置上'); return (await colorsOf(b, n)).map((c) => c.hex); })()); try { return await seen.get(k); } catch (e) { seen.delete(k); throw e; } }

// ── 素材 ──
export const assets = () => store.all('asset').sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt.localeCompare(a.createdAt));
export const tagsIn = (l) => [...l.reduce((m, a) => { for (const t of a.tags || []) m.set(t, (m.get(t) || 0) + 1); return m; }, new Map())].sort((a, b) => b[1] - a[1]).map(([t]) => t);
export async function addAssets(files, more = {}) {
  const pics = await saveAll(files); const l = store.tx(pics.length > 1 ? `收進 ${pics.length} 個素材` : '收進素材', () => pics.map((p) => store.create('asset', { type: 'image', title: (p.name || '').replace(/\.[a-z0-9]{2,5}$/i, ''), blobId: p.blobId, ratio: p.ratio, ...more })));
  for (const a of l) palette(a.blobId, 5).then((colors) => store.update(a.id, { colors }, { keepTime: true, merge: 'pal' + a.id }), () => {}); return l;
}
export function keepNodes(nodes) {
  const have = new Set(store.all('asset').map((a) => a.blobId || a.hex)), list = nodes.filter((n) => (n.type === 'image' && n.data.blobId && !have.has(n.data.blobId)) || (n.type === 'swatch' && !have.has(n.data.hex)));
  return store.tx('收進素材', () => list.map((n) => store.create('asset', n.type === 'swatch' ? { type: 'color', hex: n.data.hex, title: n.data.name || n.data.hex } : { type: 'image', blobId: n.data.blobId, ratio: n.data.crop ? 1 : n.w / n.h, title: n.data.alt || '' })));
}
export const addColor = (hex, title) => store.create('asset', { type: 'color', hex: hex.toLowerCase(), title: title || hex }, { label: '收進顏色' });
export const addLink = (url, title) => store.create('asset', { type: 'link', url, title: title || url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') }, { label: '收進連結' });
export const nameOf = (a) => titleOf(a);
/** 素材 → 畫布上的東西 */
export function nodesOf(list, at, near) { const pics = list.filter((a) => a.type === 'image').map((a) => ({ blobId: a.blobId, ratio: a.ratio || 1, name: a.title })), cols = list.filter((a) => a.type === 'color').map((a) => a.hex), links = list.filter((a) => a.type === 'link'), out = pics.length ? lay(pics, at, near) : []; const low = out.length ? Math.max(...out.map((n) => n.y + n.h)) + 20 : at.y; return [...out, ...swatches(cols, { x: at.x, y: low }), ...links.map((a, i) => ({ type: 'text', x: at.x, y: low + (cols.length ? 130 : 0) + i * 40, w: 260, h: 32, data: { text: a.url, autoW: true }, style: { fontSize: 18 } }))]; }
