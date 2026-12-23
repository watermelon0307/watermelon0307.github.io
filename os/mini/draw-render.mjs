// 把一張畫板的紙畫成圖片（不打開桌面）：漫畫的閱讀與匯出、OC 的設定圖、發動態都用這一支。
//   const cv = await render(item);            // 原尺寸的畫布，用完 cv.width = 1
//   const url = await photoOf(item);          // blob 網址，同一張沒有新筆畫就不重畫
import { rpc, pid } from '../social/net.mjs';
import { Sheet } from './draw-model.mjs';
import { Easel } from './draw-paint.mjs';

export async function render(item, { side, clear = false } = {}) {
  const s = new Sheet(); let r; do { r = await rpc('draw', { p_canvas: item.id, p_since: s.n, p_here: null }); s.take(r.rows, pid()); s.n = Math.max(s.n, r.n); } while (r.n < r.top);
  const e = new Easel(+item.data.w, +item.data.h); try { for (const l of [0, 1, 2]) if (s.shown(l).length) await e.rebuild(l, () => s.shown(l)); return e.flat({ paper: clear ? null : /^#[0-9a-f]{6}$/.test(item.data.paper) ? item.data.paper : '#ffffff', side, frame: item.data.frame }); } finally { e.free(); }
}
export const blobOf = (cv, type = 'image/png', q) => new Promise((ok, no) => cv.toBlob((b) => { cv.width = 1; if (b) ok(b); else no(new Error('這張圖太大，畫不出來')); }, type, q));
const kept = new Map(); let line = Promise.resolve();
export function photoOf(item, side = 1300) {
  const k = item.id + ':' + side, n = [item.data.n, item.data.frame, item.data.paper].join(), old = kept.get(k); if (old?.n === n) return old.p;
  const p = (line = line.catch(() => {}).then(() => render(item, { side }))).then((cv) => blobOf(cv, 'image/jpeg', .9)).then((b) => URL.createObjectURL(b));
  kept.set(k, { n, p }); old?.p.then((u) => setTimeout(() => URL.revokeObjectURL(u), 60000), () => {}); p.catch(() => { if (kept.get(k)?.p === p) kept.delete(k); });
  if (kept.size > 40) { const [a, x] = kept.entries().next().value; kept.delete(a); x.p.then((u) => setTimeout(() => URL.revokeObjectURL(u), 60000), () => {}); } return p;
}
