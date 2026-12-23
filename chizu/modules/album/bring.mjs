// 把照片放進來：一張一張處理，邊放邊看得到；重複的不放第二次，打不開的說清楚是哪一張。
import { store } from '../../core/store.mjs';
import { signal } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { toISO } from '../../core/time.mjs';
import { colorsOf } from '../../core/color.mjs';
import { aboutOf, keepThumb, loadAbout, setAbout } from '../files/about.mjs';
import { nameDate, readAt } from '../files/bits.mjs';
import { hashBlob } from '../files/hash.mjs';
import { readExif, shotAt } from './exif.mjs';
import { shrinkTo } from './thumb.mjs';
import { nearCity } from './places.mjs';

/** 正在放：{ done, total, name, stop } */
export const job = signal(null);
const LIMIT = 80e6, IMAGE = /^image\/|\.(jpe?g|png|webp|gif|avif|heic|heif|bmp)$/i;
const say = (list) => (list.length > 2 ? `${list.slice(0, 2).join('、')} 等 ${list.length} 張` : list.join('、'));

/** 檔案本身寫的拍攝時間 → 檔名裡的日期 → 檔案的修改時間 */
export function whenOf(file, exif) {
  const a = shotAt(exif); if (a) return { at: a, sure: true };
  const n = nameDate(file.name); if (n) return { at: toISO(new Date(n)), sure: false };
  return { at: toISO(new Date(file.lastModified || Date.now())), sure: false };
}
/** 太大的可以先縮（設定裡選「適中」才會），預設原檔照收 */
async function asKept(file) {
  if (settings.peek('album.size', 'full') !== 'mid' || /gif|svg/.test(file.type)) return file;
  const s = await shrinkTo(file, 1920, 0.88); return s && s.blob.size < file.size ? new File([s.blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
}
async function one(file, more, seen) {
  if (file.size > LIMIT) throw new Error('超過 80 MB'); const hash = await hashBlob(file), had = seen.get(hash); if (had) return { had };
  const exif = readExif(await readAt(file, 0, 262144)), small = await shrinkTo(file); if (!small) throw new Error(/hei[cf]/i.test(file.type + file.name) ? '這台裝置打不開 HEIC，先轉成 JPG' : '打不開');
  const pal = (await colorsOf(small.canvas, 4).catch(() => [])).map((c) => c.hex), city = exif.lat !== undefined ? await nearCity(exif.lat, exif.lng).catch(() => null) : null;
  const kept = await asKept(file), blobId = await blobs.put(kept, { name: file.name }); await keepThumb(blobId, small.blob); setAbout(blobId, { hash, w: small.w, h: small.h });
  const when = whenOf(file, exif), cam = Object.fromEntries(['make', 'model', 'f', 'shutter', 'iso', 'mm', 'mm35'].filter((k) => exif[k]).map((k) => [k, exif[k]]));
  const o = store.create('media', { title: file.name.replace(/\.[^.]+$/, ''), mediaType: 'image', blobId, mime: kept.type, size: kept.size, fileName: file.name, icon: 'image', w: small.w, h: small.h, takenAt: when.at, pal, ...(Object.keys(cam).length && { cam }), ...(exif.lat !== undefined && { spot: { lat: exif.lat, lng: exif.lng, name: city || '' } }), ...more }, { undo: false });
  seen.set(hash, o.id); return { id: o.id };
}
/** files → { ids:新放的, had:本來就有的, bad:[說明] } */
export async function bringIn(files, more = {}) {
  const list = [...files].filter((f) => IMAGE.test(f.type) || IMAGE.test(f.name)), skip = files.length - list.length, out = { ids: [], had: [], bad: [] }; let stop = false;
  if (!list.length) { if (files.length) throw new Error('這些不是照片，選 JPG、PNG、WebP 或 HEIC。'); return out; }
  await loadAbout(); const seen = new Map(); for (const o of store.all('media', { archived: false })) { const h = o.blobId && aboutOf(o.blobId).hash; if (h) seen.set(h, o.id); }
  try {
    for (const [i, f] of list.entries()) {
      if (stop) break; job.value = { done: i, total: list.length, name: f.name, stop: () => { stop = true; } };
      try { const r = await one(f, more, seen); if (r.id) out.ids.push(r.id); else out.had.push(r.had); } catch (e) { out.bad.push(`${f.name}（${e.name === 'QuotaExceededError' ? '這台裝置的空間不夠了' : e.message}）`); if (e.name === 'QuotaExceededError') break; }
      await new Promise((ok) => setTimeout(ok));
    }
  } finally { job.value = null; }
  if (skip) out.bad.push(`${skip} 個不是照片的檔案`); return out;
}
export function resultText({ ids, had, bad }) { return [ids.length && `放好 ${ids.length} 張`, had.length && `${had.length} 張本來就有`, bad.length && `沒放成：${say(bad)}`].filter(Boolean).join('，') || '沒有選照片'; }
