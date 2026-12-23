// 把圖放進投影片：先縮到合適的大小存好，記住長寬比，再看版型有沒有空位。沒有空位就變成可以自己擺的物件。
import { pickFiles, toast } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { norm, slim, layoutOf, pic, elId, ratioOf } from './model.mjs';

const MOST = 2560;
/** 檔案 → { src, ar }。太大的照片縮到投影夠用的大小，不然一份就好幾百 MB */
export async function storePicture(file) {
  if (/svg/.test(file.type)) return { src: await blobs.put(file, { name: file.name }), ar: 1.4 };
  let img; try { img = await createImageBitmap(file); } catch { throw new Error(`「${file.name || '這張圖'}」打不開，換成 JPG 或 PNG 再試`); }
  const ar = img.width / img.height, k = Math.min(1, MOST / Math.max(img.width, img.height)); if (k === 1 && file.size < 3e6 && !/hei[cf]/.test(file.type)) return { src: await blobs.put(file, { name: file.name }), ar };
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const type = /png|webp|gif/.test(file.type) && file.size < 8e6 ? 'image/png' : 'image/jpeg', out = await new Promise((ok) => c.toBlob(ok, type, 0.88)); return { src: await blobs.put(out || file, { name: file.name || '圖' }), ar };
}
const boxFor = (deck, ar, n) => { const R = ratioOf(deck.ratio), w = Math.min(R.w * 0.42, R.h * 0.6 * ar), h = w / ar; return { x: Math.round((R.w - w) / 2 + n * 24), y: Math.round((R.h - h) / 2 + n * 24), w: Math.round(w), h: Math.round(h) }; };
export async function addPictures(ed, files, { slot = true } = {}) {
  const list = [...files].filter((f) => f.type.startsWith('image/')); if (!list.length) { if (files.length) toast('只能放圖片', { tone: 'warn' }); return; }
  try {
    const got = []; for (const f of list) got.push(await storePicture(f));
    const s = norm(ed.slide), room = slot ? (layoutOf(s.lay).pics || 0) - s.pics.length : 0, fill = got.slice(0, Math.max(0, room)), rest = got.slice(fill.length), els = rest.map((g, n) => ({ id: elId(), k: 'img', src: g.src, ...boxFor(ed.deck, g.ar, n) }));
    ed.change((q) => slim({ ...norm(q), pics: [...norm(q).pics, ...fill.map((g) => pic(g.src, { ar: Math.round(g.ar * 1000) / 1000 }))], els: [...norm(q).els, ...els] }), { label: '放圖' }); if (els.length) ed.setSel?.(els.map((e) => e.id));
  } catch (e) { toast(e.message, { tone: 'bad' }); }
}
export const pickPictures = async (ed, opts) => { const files = await pickFiles({ accept: 'image/*', multiple: true }); if (files.length) return addPictures(ed, files, opts); };
export async function replacePicture(ed, p) { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; try { const g = await storePicture(f); ed.change((s) => slim({ ...s, pics: s.pics.map((x) => (x.id === p.id ? { ...x, src: g.src, ar: g.ar, fx: 50, fy: 50 } : x)) }), { label: '換圖' }); } catch (e) { toast(e.message, { tone: 'bad' }); } }
