// 壓縮檔：先看目錄、只取出要的那一個；打包也是一段一段寫。幾 GB 的檔案都不會整個讀進記憶體。
import * as umd from '../../../vendor/fflate/fflate.umd.js';
import { listZip } from '../../fmt/zip.mjs';
import { mimeOf, extOf } from '../../fmt/media.mjs';
import { readAt } from './bits.mjs';

const lib = umd.default || globalThis.fflate, MAX = 1.5e9, view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const stopped = (signal) => { if (signal?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError' }); };

/** 只讀最後面的目錄 → [{ name, size, packed, method, flag, at, dir, mtime }] */
export async function openZip(blob) {
  const from = Math.max(0, blob.size - 66000), tail = await readAt(blob, from, 66000), v = view(tail); let end = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && v.getUint32(i, true) === 0x06054b50) { end = i; break; } if (end < 0) return listZip(await readAt(blob, 0, 1e5));   // 交給它說清楚哪裡不對
  let at = v.getUint32(end + 16, true), size = v.getUint32(end + 12, true), far = 0;
  if ((at === 0xffffffff || v.getUint16(end + 10, true) === 0xffff) && end >= 20 && v.getUint32(end - 20, true) === 0x07064b50) { far = Number(v.getBigUint64(end - 12, true)); const e = view(await readAt(blob, far, 56)); size = Number(e.getBigUint64(40, true)); at = Number(e.getBigUint64(48, true)); }
  // 前面被加了東西（自解壓程式）時，目錄真正的位置要往後移
  const real = (far || from + end) - size, shift = real > at && real >= 0 ? real - at : 0; if (blob.size - at - shift > 200e6) throw new Error('這個壓縮檔裡的檔案太多，這裡列不完。請用電腦的解壓縮程式打開。');
  const dir = await readAt(blob, at + shift, blob.size), d = view(dir), last = blob.size - at - shift - (tail.length - end);
  if (far) { const e = far - at - shift; d.setBigUint64(e + 48, 0n, true); d.setBigUint64(last - 12, BigInt(e), true); } else d.setUint32(last + 16, 0, true);
  return listZip(dir).map((x) => ({ ...x, at: x.at + shift }));
}
/** 取出一個檔案 → File */
export async function takeOut(blob, e) {
  const name = e.name.split('/').filter(Boolean).pop() || '檔案'; if (e.flag & 1) throw new Error('這個壓縮檔有密碼，這裡解不開。請用電腦的解壓縮程式打開。'); if (e.size > MAX) throw new Error(`「${name}」解開有 ${Math.round(e.size / 1e8) / 10} GB，太大了，請用電腦的解壓縮程式。`);
  const h = await readAt(blob, e.at, 30); if (h.length < 30 || view(h).getUint32(0, true) !== 0x04034b50) throw new Error('這個壓縮檔不完整，找不到裡面的檔案'); const from = e.at + 30 + view(h).getUint16(26, true) + view(h).getUint16(28, true), part = blob.slice(from, from + e.packed), type = mimeOf(name);
  if (e.method === 0) return new File([part], name, { type }); if (e.method !== 8) throw new Error('這個檔案用了少見的壓縮方式，這裡解不開。');
  let out; try { if (typeof DecompressionStream === 'undefined') throw 0; out = await new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); } catch { try { out = new Blob([lib.inflateSync(new Uint8Array(await part.arrayBuffer()), { out: e.size ? new Uint8Array(e.size) : undefined })]); } catch { throw new Error('這個檔案壞了，解不開。'); } }
  return new File([out], name, { type, lastModified: e.mtime || Date.now() });
}

const DENSE = new Set('jpg jpeg png gif webp avif heic mp4 mov m4v webm mkv mp3 m4a aac ogg opus flac zip 7z rar gz docx xlsx pptx epub woff2 pdf'.split(' '));
/** 打包成一個 zip。files：[{ name, blob, at }] → Blob */
export async function packZip(files, { signal, onProgress } = {}) {
  const total = files.reduce((n, f) => n + f.blob.size, 0) || 1; if (total > 3.9e9) throw new Error('加起來超過 4 GB，zip 放不下。分成幾次打包。'); const parts = []; let bad = null, done = 0;
  const z = new lib.Zip((e, chunk) => { if (e) bad = e; else parts.push(new Blob([chunk])); }), used = new Set();
  for (const f of files) {
    let name = f.name.replace(/^\/+/, ''), n = 2; const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : ''; while (used.has(name.toLowerCase())) name = `${stem} ${n++}${ext}`; used.add(name.toLowerCase());
    const item = DENSE.has(extOf(name)) ? new lib.ZipPassThrough(name) : new lib.ZipDeflate(name, { level: 6 }), d = new Date(f.at || Date.now()); if (d.getFullYear() >= 1980) item.mtime = d; z.add(item);
    for (let at = 0; at === 0 || at < f.blob.size; at += 4 << 20) { stopped(signal); const chunk = await readAt(f.blob, at, 4 << 20), end = at + (4 << 20) >= f.blob.size; item.push(chunk, end); done += chunk.length; onProgress?.(Math.min(1, done / total)); if (bad) throw bad; if (end) break; }
  }
  z.end(); if (bad) throw bad; return new Blob(parts, { type: 'application/zip' });
}
