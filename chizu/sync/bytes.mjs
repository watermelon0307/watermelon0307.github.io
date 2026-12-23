// 位元組的小工具：雜湊、壓縮、文字互轉。Node 與瀏覽器都能跑。
import * as umd from '../../vendor/fflate/fflate.umd.js';

const flate = umd.default || globalThis.fflate, enc = new TextEncoder(), dec = new TextDecoder();
export const utf8 = (s) => enc.encode(s);
export const text = (b) => dec.decode(b);
export async function bytesOf(data) {
  if (typeof data === 'string') return utf8(data);
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return new Uint8Array(await data.arrayBuffer());
}
export const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (data) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', await bytesOf(data))));
export const gzip = (b) => flate.gzipSync(b, { level: 6, mtime: 0 });
export const gunzip = (b) => flate.gunzipSync(b);
export function b64(b) { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function join(...list) { const out = new Uint8Array(list.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of list) { out.set(b, at); at += b.length; } return out; }

// 認人看的字元（沒有 I L O U），復原碼和編號都用這一組
const A32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function base32(b, len = Infinity) { let out = '', v = 0, n = 0; for (const x of b) { v = (v << 8) | x; n += 8; while (n >= 5 && out.length < len) { n -= 5; out += A32[(v >>> n) & 31]; } v &= 255; } return out; }
/** 同一個來源永遠得到同一個編號：重複匯入、兩台各自算出同一個衝突，都不會變成兩份 */
export function steadyId(kind, key) {
  const seeds = [0x9E3779B1, 0x85EBCA77, 0xC2B2AE3D, 0x27D4EB2F, 0x165667B1], b = new Uint8Array(20);
  seeds.forEach((seed, i) => { let h = seed ^ key.length; for (let j = 0; j < key.length; j++) { h = Math.imul(h ^ key.charCodeAt(j), 0x5BD1E995); h ^= h >>> 13; h = (h << 7) | (h >>> 25); } h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; for (let k = 0; k < 4; k++) b[i * 4 + k] = h >>> (k * 8); });
  return `${kind}_${base32(b, 26)}`;
}
export const sizeText = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' MB' : n >= 1e3 ? Math.round(n / 1e3) + ' KB' : `${Math.max(0, Math.round(n || 0))} B`);
/** 內容裡用到哪些附件。夾在一段文字中間的也算，寧可多帶 */
export const blobsIn = (value) => new Set((JSON.stringify(value) || '').match(/blob_[0-9A-Z]{26}/g) || []);
