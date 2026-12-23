// 牆上的照片：遠遠看的時候用小張的，靠近了才換大張。一面牆幾百張照片也不會把手機塞滿。
import { blobURL } from '../../social/media.mjs';
const STEPS = [240, 640], got = new Map(), line = []; let busy = 0;
const run = (job) => new Promise((ok, no) => { line.push([job, ok, no]); next(); });
function next() { if (busy >= 3 || !line.length) return; const [job, ok, no] = line.pop(); busy++; job().then(ok, no).finally(() => { busy--; next(); }); }   // 後要的先做：剛捲到的比較急
const load = async (src) => { const m = new Image(); m.decoding = 'async'; m.src = src; await m.decode(); return m; };
/** 寬 px 個點要用的那一張：0、1 是縮好的，2 是原圖 */
export const step = (px) => { const i = STEPS.findIndex((s) => px <= s * 1.15); return i < 0 ? 2 : i; };
/** 照片的網址。k 是 step() 的結果 */
export function shot(id, k = 2) {
  if (k === 2) return blobURL(id); const key = id + k; if (got.has(key)) return got.get(key);
  const p = run(async () => {
    const m = await load(await blobURL(id)), r = STEPS[k] / Math.max(m.naturalWidth, m.naturalHeight); if (r >= 1) return blobURL(id);
    const c = document.createElement('canvas'); c.width = Math.round(m.naturalWidth * r); c.height = Math.round(m.naturalHeight * r); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, c.width, c.height);
    const b = await new Promise((f) => c.toBlob(f, 'image/jpeg', .84)); return b ? URL.createObjectURL(b) : blobURL(id);
  }); p.catch(() => got.delete(key)); got.set(key, p); return p;
}
/** 整張照片讀成點，拿來挑顏色 */
export async function pixels(id, side = 480) { const m = await load(await blobURL(id)), r = Math.min(1, side / Math.max(m.naturalWidth, m.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(m.naturalWidth * r)); c.height = Math.max(1, Math.round(m.naturalHeight * r)); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0, c.width, c.height); return { c, g, w: c.width, h: c.height }; }
