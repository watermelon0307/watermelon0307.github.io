// 自己的圖當桌寵：GIF 直接播；一次選好幾張圖就照檔名順序拼成一張連續圖，照設定的速度播。檔案只留在這台裝置。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { blobs, blobIdsIn, useBlobUrl } from '../../core/blobs.mjs';

export const PARTS = [['idle', '平常'], ['walk', '走路'], ['rest', '睡覺'], ['happy', '開心']];
const WANT = { walk: 'walk', run: 'walk', rest: 'rest', happy: 'happy', done: 'happy', wave: 'happy' }, MAX = 120, EDGE = 4096;
export const partFor = (body, state) => body.parts?.[WANT[state] || 'idle'] || body.parts?.idle || Object.values(body.parts || {})[0] || null;
export const inOrder = (files) => [...files].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }));
// 幾張圖拼成一大張：每格最多 320，整張不超過手機瀏覽器畫得出來的大小
export function sheetPlan(n, w, h, cell = 320) { const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), k = Math.min(1, cell / Math.max(w, h), EDGE / (cols * w), EDGE / (rows * h)); return { cols, rows, w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; }

const decode = (f) => createImageBitmap(f).catch(() => { throw new Error(`「${f.name}」打不開。請換成 PNG、GIF、WebP 或 JPG。`); });
export async function makePart(files) {
  const pics = inOrder(files).filter((f) => /^image\/(png|gif|webp|jpeg|avif|apng)$/.test(f.type)); if (!pics.length) throw new Error('這裡面沒有圖片。可以選一個 GIF，或一次選好幾張 PNG。');
  if (pics.length === 1) { if (pics[0].size > 20e6) throw new Error('這張圖超過 20 MB，先縮小一點再放進來。'); const b = await decode(pics[0]), part = { kind: 'img', w: b.width, h: b.height, blob: await blobs.put(pics[0]) }; b.close(); return part; }
  if (pics.length > MAX) throw new Error(`一次最多 ${MAX} 張，現在選了 ${pics.length} 張。`);
  const first = await decode(pics[0]), p = sheetPlan(pics.length, first.width, first.height), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = p.cols * p.w; c.height = p.rows * p.h;
  for (let i = 0; i < pics.length; i++) { const b = i ? await decode(pics[i]) : first, k = Math.min(p.w / b.width, p.h / b.height), w = b.width * k, h = b.height * k; x.drawImage(b, (i % p.cols) * p.w + (p.w - w) / 2, Math.floor(i / p.cols) * p.h + p.h - h, w, h); b.close(); }
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); if (!blob) throw new Error('這些圖太大，這台裝置拼不起來。先縮小一點再試。');
  return { kind: 'sheet', ...p, n: pics.length, blob: await blobs.put(blob, { name: 'pet.png' }) };
}

// 從別台裝置同步來的角色，圖檔可能不在這台：先問一聲，才不會變成看不見的桌寵
export function useHere(body) {
  const ids = body ? [...blobIdsIn(body)].join() : '', [lost, set] = useState('');
  useEffect(() => { let live = true; if (ids) blobs.keys().then((k) => { const have = new Set(k); if (live) set(ids.split(',').every((i) => have.has(i)) ? '' : ids); }, () => {}); return () => { live = false; }; }, [ids]);
  return !ids || lost !== ids;
}
export function Frames({ body, state, size, still }) {
  const part = partFor(body, state), url = useBlobUrl(part?.blob), ref = useRef(), sheet = part?.kind === 'sheet', box = { width: size + 'px', height: size + 'px' };
  useEffect(() => {
    const c = ref.current; if (!c || !url || (!sheet && !still)) return; let live = true, t = 0, i = 0; const img = new Image(), dpr = Math.min(2, devicePixelRatio || 1), x = c.getContext('2d'); c.width = c.height = Math.round(size * dpr);
    const w = part.w, h = part.h, k = Math.min(c.width / w, c.height * 0.95 / h), draw = () => { x.clearRect(0, 0, c.width, c.height); x.drawImage(img, sheet ? (i % part.cols) * w : 0, sheet ? Math.floor(i / part.cols) * h : 0, w, h, (c.width - w * k) / 2, c.height * 0.95 - h * k, w * k, h * k); };
    img.onload = () => { if (!live) return; draw(); if (sheet && !still) t = setInterval(() => { if (document.hidden) return; i = (i + 1) % part.n; draw(); }, 1000 / (body.fps || 10)); }; img.src = url;
    return () => { live = false; clearInterval(t); };
  }, [url, size, still, sheet, body.fps]);
  if (!part) return html`<span style=${box} />`;
  return sheet || still ? html`<canvas ref=${ref} class="mp-pic" style=${box} />` : html`<img class="mp-pic" style=${box} src=${url || undefined} alt="" draggable=${false} />`;
}
