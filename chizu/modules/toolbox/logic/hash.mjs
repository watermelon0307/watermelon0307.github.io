// 雜湊：MD5 自己算（瀏覽器沒有），SHA 用瀏覽器的 crypto，CRC32 用 fmt/zip。bytes 進、十六進位字串出。
import { crc32 } from '../../../fmt/zip.mjs';
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);
export function md5(bytes) {
  const n = bytes.length, size = ((n + 8) >> 6 << 6) + 64, buf = new Uint8Array(size), view = new DataView(buf.buffer); buf.set(bytes); buf[n] = 128; view.setUint32(size - 8, (n * 8) >>> 0, true); view.setUint32(size - 4, Math.floor(n / 2 ** 29), true);
  let a = 0x67452301, b = 0xefcdab89 | 0, c = 0x98badcfe | 0, d = 0x10325476; const w = new Int32Array(16);
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(at + i * 4, true);
    let A = a, B = b, C = c, D = d;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4, f = r === 0 ? (B & C) | (~B & D) : r === 1 ? (D & B) | (~D & C) : r === 2 ? B ^ C ^ D : C ^ (B | ~D), g = r === 0 ? i : r === 1 ? (5 * i + 1) & 15 : r === 2 ? (3 * i + 5) & 15 : (7 * i) & 15;
      const x = (A + f + K[i] + w[g]) | 0, s = S[r * 4 + (i & 3)]; A = D; D = C; C = B; B = (B + ((x << s) | (x >>> (32 - s)))) | 0;
    }
    a = (a + A) | 0; b = (b + B) | 0; c = (c + C) | 0; d = (d + D) | 0;
  }
  const out = new DataView(new ArrayBuffer(16)); [a, b, c, d].forEach((v, i) => out.setInt32(i * 4, v, true)); return hex(out.buffer);
}
export const HASHES = ['MD5', 'SHA-1', 'SHA-256', 'SHA-512', 'CRC32'];
export async function hashOf(name, bytes) {
  if (name === 'MD5') return md5(bytes); if (name === 'CRC32') return (crc32(bytes) >>> 0).toString(16).padStart(8, '0');
  if (!globalThis.crypto?.subtle) throw new Error('這個網址不是 https，瀏覽器不讓算 SHA。'); return hex(await crypto.subtle.digest(name, bytes));
}
export const sameHash = (a, b) => { const clean = (s) => String(s).toLowerCase().replace(/[^0-9a-f]/g, ''); return clean(a) !== '' && clean(a) === clean(b); };
