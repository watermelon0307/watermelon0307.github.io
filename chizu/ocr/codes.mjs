// 讀 QR 與條碼：瀏覽器內建的先用，沒有的（iPhone、iPad、多數電腦）用自己放的解碼器。都在這台裝置上做。
//
//   readCodes(圖) → Promise<[{ text, format, box? }]>　format 跟瀏覽器一樣的寫法（qr_code、ean_13…）；讀不到回 []
//     圖：Blob／File、blob_ 檔案編號、canvas、video、img、ImageBitmap、ImageData
import { pixelsOf } from './image.mjs';
import { toGray } from './pixels.mjs';

const KINDS = [
  'qr_code',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'itf',
  'data_matrix',
  'pdf417',
  'aztec',
];
let native;
const builtIn = () =>
  (native ||= (async () => {
    try {
      if (typeof BarcodeDetector !== 'function') return null;
      const has = await BarcodeDetector.getSupportedFormats(),
        formats = KINDS.filter((k) => has.includes(k));
      return has.includes('qr_code') ? new BarcodeDetector({ formats }) : null;
    } catch {
      return null;
    }
  })());
const byBrowser = (d, el) =>
  d.detect(el).then(
    (l) =>
      l
        .filter((c) => c.rawValue)
        .map((c) => ({
          text: c.rawValue,
          format: c.format,
          box: { x: c.boundingBox.x, y: c.boundingBox.y, w: c.boundingBox.width, h: c.boundingBox.height },
        })),
    () => null,
  );

let kit;
const tools = () =>
  (kit ||= Promise.all([
    import('../vendor/jsqr.mjs').then((m) => m.default),
    import('../modules/home/life/ean.mjs').then(
      (m) => m.readEan,
      () => null,
    ),
  ]));
const boxOf = (l, k) => {
  const p = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner],
    xs = p.map((q) => q.x),
    ys = p.map((q) => q.y),
    x = Math.min(...xs),
    y = Math.min(...ys);
  return {
    x: Math.round(x / k),
    y: Math.round(y / k),
    w: Math.round((Math.max(...xs) - x) / k),
    h: Math.round((Math.max(...ys) - y) / k),
  };
};
function cover(p, b, k) {
  const x0 = Math.max(0, Math.floor(b.x * k)),
    x1 = Math.min(p.width, Math.ceil((b.x + b.w) * k)),
    y1 = Math.min(p.height, Math.ceil((b.y + b.h) * k));
  for (let y = Math.max(0, Math.floor(b.y * k)); y < y1; y++)
    p.data.fill(255, (y * p.width + x0) * 4, (y * p.width + x1) * 4);
}
// 一張圖裡可能有好幾個 QR：找到一個就塗白，再找下一個
function qrs(jsQR, p, attempts, most) {
  const out = [];
  while (out.length < most) {
    const r = jsQR(p.data, p.width, p.height, { inversionAttempts: attempts });
    if (!r) break;
    const box = boxOf(r.location, p.k);
    if (r.data) out.push({ text: r.data, format: 'qr_code', box });
    cover(p, box, p.k);
  }
  return out;
}

export async function readCodes(source) {
  const live = source instanceof HTMLVideoElement;
  if (live && source.readyState < 2) return [];
  const d = await builtIn();
  if (d && !(typeof source === 'string') && (!(source instanceof Blob) || typeof createImageBitmap === 'function')) {
    const el = source instanceof Blob ? await createImageBitmap(source).catch(() => null) : source,
      r = el && (await byBrowser(d, el));
    if (r?.length || (r && live)) return r;
  }
  let first;
  const [jsQR, readEan] = await tools();
  for (const max of live ? [720] : [1000, 2000, 500]) {
    // 太大反而找不到，太小看不清楚：換幾種大小
    const p = await pixelsOf(source, { max });
    if (first && p.width === first) continue;
    first ||= p.width;
    for (let i = 3; i < p.data.length; i += 4)
      if (p.data[i] < 255) {
        const a = p.data[i];
        for (let c = 1; c < 4; c++) p.data[i - c] = (p.data[i - c] * a + 255 * (255 - a)) / 255;
        p.data[i] = 255;
      }
    const found = qrs(jsQR, p, live ? 'dontInvert' : 'attemptBoth', live ? 1 : 6);
    if (found.length) return found;
    if (readEan) {
      const g = toGray(p),
        text = readEan(g.data, g.w, g.h) || (live ? null : upright(g, readEan));
      if (text) return [{ text, format: text.length === 8 ? 'ean_8' : 'ean_13' }];
    }
  }
  return [];
}
// 條碼可能是直著拍的：把圖轉 90 度再看一次
function upright(g, readEan) {
  const t = new Uint8Array(g.data.length);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) t[x * g.h + y] = g.data[y * g.w + x];
  return readEan(t, g.h, g.w);
}
