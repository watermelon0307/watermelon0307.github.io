// 各種來源的圖（檔案、存在芝芝裡的檔、網址、畫布、影片畫面…）→ 畫布或像素。照片會照拍攝方向轉正。
import { blobs } from '../core/blobs.mjs';
import { toGray } from './pixels.mjs';

const oops = (message, code = 'image') => Object.assign(new Error(message), { code });
export const isImage = (f) =>
  /^image\//.test(f?.type || '') || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|svg|tiff?)$/i.test(f?.name || '');
export function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const picture = async (src, name = '') => {
  const img = new Image();
  if (/^https?:/.test(src) && !src.startsWith(location.origin)) img.crossOrigin = 'anonymous';
  img.src = src;
  try {
    await img.decode();
  } catch {
    throw oops(
      /heic|heif/i.test(name)
        ? '這個瀏覽器打不開 HEIC 照片。在 iPhone 的「設定 → 相機 → 格式」改成「最相容」，或先轉成 JPG。'
        : '這張圖打不開，檔案可能壞了，或是這個瀏覽器不支援的格式。',
    );
  }
  return img;
};
/** → { el（可以直接 drawImage）, w, h, free() } */
export async function openImage(source) {
  if (!source) throw oops('沒有圖片。');
  let s = source;
  if (typeof s === 'string' && s.startsWith('blob_')) {
    s = await blobs.blob(s);
    if (!s) throw oops('找不到這張圖，可能已經刪掉了。', 'missing');
  }
  const make = (el, w, h, free = () => {}) => {
    if (!w || !h) throw oops('這張圖是空的。');
    return { el, w, h, free };
  };
  if (typeof s === 'string') {
    const i = await picture(s);
    return make(i, i.naturalWidth || 1024, i.naturalHeight || 1024);
  }
  if (s instanceof Blob) {
    if (/^(application\/pdf|video|audio|text)/.test(s.type)) throw oops('這個檔案不是圖片。');
    const url = URL.createObjectURL(s);
    try {
      const i = await picture(url, `${s.name || ''} ${s.type}`);
      return make(i, i.naturalWidth || 1024, i.naturalHeight || 1024, () => URL.revokeObjectURL(url));
    } catch (e) {
      URL.revokeObjectURL(url);
      throw e;
    }
  }
  if (typeof ImageData !== 'undefined' && s instanceof ImageData) {
    const c = newCanvas(s.width, s.height);
    c.getContext('2d').putImageData(s, 0, 0);
    return make(c, s.width, s.height);
  }
  if (s instanceof HTMLVideoElement) return make(s, s.videoWidth, s.videoHeight);
  if (s instanceof HTMLImageElement) {
    if (!s.complete || !s.naturalWidth) await s.decode().catch(() => {});
    return make(s, s.naturalWidth, s.naturalHeight);
  }
  return make(s, s.width, s.height);
}
/** 畫到畫布。max：長邊最多幾點；area：最多幾點（iPhone 的畫布太大會變空白）。→ { canvas, w, h（原圖）, k（畫布÷原圖） } */
export async function toCanvas(source, { max = 8000, area = 16e6, ground } = {}) {
  const im = await openImage(source);
  try {
    const k = Math.min(1, max / Math.max(im.w, im.h), Math.sqrt(area / (im.w * im.h))),
      canvas = newCanvas(im.w * k, im.h * k),
      g = canvas.getContext('2d', { willReadFrequently: true });
    if (ground) {
      g.fillStyle = ground;
      g.fillRect(0, 0, canvas.width, canvas.height);
    }
    g.imageSmoothingQuality = 'high';
    g.drawImage(im.el, 0, 0, canvas.width, canvas.height);
    return { canvas, w: im.w, h: im.h, k };
  } finally {
    im.free();
  }
}
/** 彩色像素 → { data, width, height, w, h, k } */
export async function pixelsOf(source, opts) {
  const { canvas, w, h, k } = await toCanvas(source, opts);
  let d;
  try {
    d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    throw oops('這張圖的網站不讓別人讀取內容。先把圖存下來，再選檔案。');
  }
  return { data: d.data, width: d.width, height: d.height, w, h, k };
}
// 去背的白字疊在白底上會看不見：看有顏色的地方是亮是暗，亮的就當成黑底
function backing(p) {
  const { data } = p;
  let see = 0,
    sum = 0,
    clear = 0;
  for (let i = 0; i < data.length; i += 4 * 37) {
    const a = data[i + 3];
    if (a < 128) clear++;
    else {
      see++;
      sum += (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    }
  }
  return clear > see * 0.05 && see && sum / see > 170 ? 0 : 255;
}
/** 灰階（讀圖用）→ { gray, w, h, k } */
export async function grayOf(source, { max = 3600, area = 9e6 } = {}) {
  const p = await pixelsOf(source, { max, area });
  if (backing(p) === 0)
    for (let i = 0; i < p.data.length; i += 4) {
      const a = p.data[i + 3] / 255;
      p.data[i] *= a;
      p.data[i + 1] *= a;
      p.data[i + 2] *= a;
      p.data[i + 3] = 255;
    }
  return { gray: toGray(p), w: p.w, h: p.h, k: p.k };
}
export const canvasBlob = (canvas, type = 'image/png', quality) =>
  new Promise((ok, no) =>
    canvas.toBlob((b) => (b ? ok(b) : no(oops('這張圖太大，瀏覽器存不起來。裁小一點再試一次。'))), type, quality),
  );
