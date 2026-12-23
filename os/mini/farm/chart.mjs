// 一格田的成長圖：切下來的一長條土，上面站著四個階段。長到哪裡就畫到哪裡，還沒到的只有影子。
import { Px, col, mix } from './px.mjs';
import { plant } from './plants.mjs';
import { soil, PLOT } from './land.mjs';

const N = 7, W = N * PLOT.w, COLUMN = W / 4, SOIL = 14, ROOT = 34 - 9;   // 七塊土那麼寬、十四點厚；作物的根在土面下 9 點
export function chart(crop, stage, { wet = false, fed = false, snow = false } = {}) {
  const all = [1, 2, 3, 4].map((s) => plant(crop, s)), top = 1 + Math.max(0, ...all.map((p) => ROOT - p.bounds()[1])), b = new Px(W, top + SOIL), d = b.d;
  for (let i = 0; i < N; i++) soil(b, i * PLOT.w, top, { wet, fed, seed: 7 + i, snow });
  for (let x = PLOT.w - 1; x < W - 2; x += PLOT.w) for (let y = top; y < b.h; y++) { d[y * W + x] = d[y * W + x - 1]; d[y * W + x + 1] = d[y * W + x + 2]; }   // 一格一格之間的線在這裡不需要
  // 邊緣咬得不整齊，看起來是一塊土，不是一條色塊
  const edge = (y) => (y * 7 % 5 < 2 ? 1 : 0) + (y === top || y > b.h - 3 ? 1 : 0); for (let y = top; y < b.h; y++) for (let k = 0; k <= edge(y); k++) d[y * W + k] = d[y * W + W - 1 - k] = 0; for (let x = 0; x < W; x++) if (x * 5 % 7 < 3) d[(b.h - 1) * W + x] = 0;
  all.forEach((p, i) => { const x0 = i * COLUMN + (COLUMN - p.w) / 2, y0 = top - ROOT; if (i < stage) { b.put(p, x0, y0); return; } for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.get(x, y) >>> 24 > 80) { const at = (y + y0) * W + x + x0; if (y + y0 >= 0 && y + y0 < b.h) d[at] = d[at] ? mix(d[at], col('#FFFFFF'), .2) : col('#8C98A3', 92); } });
  return b;
}
