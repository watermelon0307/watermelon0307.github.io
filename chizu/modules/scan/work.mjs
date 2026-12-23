// 跟背景說話：把畫布交過去，拿算好的結果回來。四角一律換算成 0–1，圖換大小也能用。
import { toCanvas, newCanvas } from '../../ocr/image.mjs';
import { scaleQuad, fullQuad } from './geometry.mjs';
let worker = null,
  count = 0;
const waiting = new Map();
function boss() {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (w) data.bad ? w.no(new Error(`這張圖處理不了（${data.bad}）。換一張再試。`)) : w.ok(data.ok);
  };
  worker.onerror = (e) => {
    e.preventDefault?.();
    const all = [...waiting.values()];
    waiting.clear();
    worker?.terminate();
    worker = null;
    for (const w of all) w.no(new Error('處理圖片的程式沒有載入成功。重新整理再試一次。'));
  };
  return worker;
}
const ask = (job, canvas, more) =>
  new Promise((ok, no) => {
    const id = ++count,
      d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
    waiting.set(id, { ok, no });
    boss().postMessage({ id, job, img: { w: d.width, h: d.height, data: d.data.buffer }, ...more }, [d.data.buffer]);
  });
const small = (c, max) => {
  const k = Math.min(1, max / Math.max(c.width, c.height));
  if (k === 1) return c;
  const o = newCanvas(c.width * k, c.height * k),
    g = o.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, o.width, o.height);
  return o;
};
const paint = ({ w, h, data }) => {
  const c = newCanvas(w, h);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  return c;
};

export const WHOLE = fullQuad(1, 1);
// 往裡面收一點點，邊緣才不會留下一條桌面的黑線
const tuck = (q) => {
  const x = q.reduce((s, p) => s + p[0], 0) / 4,
    y = q.reduce((s, p) => s + p[1], 0) / 4;
  return q.map((p) => [p[0] + (x - p[0]) * 0.006, p[1] + (y - p[1]) * 0.006]);
};
/** 找紙：→ { quad（0–1）, score } 或 null。quick：即時預覽用，快但沒那麼準 */
export async function findIn(source, { quick } = {}) {
  const c = small(
      source instanceof HTMLCanvasElement ? source : (await toCanvas(source, { max: 1000, ground: '#fff' })).canvas,
      quick ? 340 : 1000,
    ),
    r = await ask('find', c, {});
  return (
    r && {
      quad: quick ? scaleQuad(r.quad, 1 / c.width, 1 / c.height) : tuck(scaleQuad(r.quad, 1 / c.width, 1 / c.height)),
      score: r.score,
    }
  );
}
/** 拉正＋增強 → { canvas, look }。look 沒給就猜一個 */
export async function makePage(canvas, { quad, look, deg, max }) {
  const r = await ask('make', canvas, { quad: scaleQuad(quad, canvas.width, canvas.height), look, deg, max });
  return { canvas: paint(r), look: r.look };
}
/** 五種樣子的小圖 → [{ look, canvas }] */
export async function lookSamples(canvas, { quad, deg }) {
  const c = small(canvas, 700);
  return (await ask('looks', c, { quad: scaleQuad(quad, c.width, c.height), deg })).map((r) => ({
    look: r.look,
    canvas: paint(r),
  }));
}
