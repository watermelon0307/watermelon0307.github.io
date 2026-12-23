// 做出整個網站的檔案：Map(路徑 → 文字或位元組)。下載 zip 與放上 GitHub 用同一份
import { blobs } from '../../core/blobs.mjs';
import { inkOn } from '../../core/color.mjs';
import { canvasOf, toBlob } from '../countdown/photo.mjs';
import { cover, wrap } from '../countdown/share.mjs';
import { colorsFor, textFiles } from './build.mjs';
import { designOf, FONTS } from './design/index.mjs';
import { bitmapOf, exportMedia } from './media.mjs';
import { assetsOf, resolve } from './resolve.mjs';

const png = async (c) => new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer());
/** 貼連結時跳出來的那張圖：左邊字、右邊第一張作品 */
async function shareImage(site, items) {
  const p = colorsFor(site), f = FONTS.find((x) => x.v === (site.font || designOf(site.design).font)) || FONTS[0], c = canvasOf(1200, 630), x = c.getContext('2d'), first = items.find((i) => i.cover)?.cover; let right = 1200;
  x.fillStyle = p.bg; x.fillRect(0, 0, 1200, 630);
  if (first) try { const b = await bitmapOf(await blobs.get(first.id)); right = 660; cover(x, b, right, 0, 540, 630); b.close?.(); } catch { right = 1200; }
  const w = right - 144; x.fillStyle = p.ink; x.textBaseline = 'top'; x.font = `700 ${first ? 68 : 92}px ${f.h}`;
  const lh = first ? 88 : 116, lines = wrap(x, site.title || site.author || '我的網站', w, 3); lines.forEach((l, i) => x.fillText(l, 72, 84 + i * lh));
  x.fillStyle = p.sub; x.font = `400 32px ${f.b}`; wrap(x, site.tagline || '', w, 3).forEach((l, i) => x.fillText(l, 74, 84 + lines.length * lh + 26 + i * 48));
  x.fillStyle = p.acc; x.fillRect(74, 528, 44, 6); x.fillStyle = p.ink; x.font = `500 28px ${f.b}`; x.textBaseline = 'alphabetic'; x.fillText(site.author || '', 74, 580);
  return png(c);
}
function icon(site) { const p = colorsFor(site), c = canvasOf(180, 180), x = c.getContext('2d'); x.fillStyle = p.acc; x.fillRect(0, 0, 180, 180); x.fillStyle = inkOn(p.acc); x.font = '700 96px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText([...(site.author || site.title || '我')][0], 90, 97); return png(c); }

export async function buildFiles(site, { base = site.baseUrl, onProgress = () => {}, signal } = {}) {
  const { media, files, skipped } = await exportMedia(assetsOf(site), { signal, onProgress: (v) => onProgress(v * 0.8) });
  const full = { ...site, baseUrl: base, avatar: media.get(site.avatar) ? { ...media.get(site.avatar), alt: site.author || '' } : null }, items = resolve(site, media), { files: text, pages } = textFiles(full, items);
  onProgress(0.88); text.set('og.png', await shareImage(site, items)); text.set('icon-180.png', await icon(site)); onProgress(1);
  const all = new Map([...text, ...files]), size = [...all.values()].reduce((n, v) => n + v.length, 0);
  return { files: all, pages, skipped, size, images: [...media.values()].filter((m) => m.image).length };
}
