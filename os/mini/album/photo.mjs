// 一張照片放進共享空間之前，在這台裝置上做完的事：讀拍攝時間、認出是不是同一張、縮成大圖和頁面用的小圖。
// 送出去的是重新畫過的圖，原檔裡的拍攝地點、相機型號不會離開這台裝置；只留拍攝時間，用來排順序。
import { shrink, vault } from '../../social/media.mjs';
import { rpc } from '../../social/net.mjs';

export const FULL = { side: 1600, bytes: 440000 }, THUMB = { side: 560, bytes: 56000 };
const two = (n) => String(n).padStart(2, '0'), DAY = 864e5;
/** 毫秒 → '2026-12-14T15:20'：照片用「當地牆上的時間」，不換算時區，兩個人看到的是同一天 */
export const wall = (t) => { const d = new Date(t); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes()); };

// ---------- 拍攝時間 ----------
// JPEG、HEIC、WebP、PNG 都把 EXIF 寫成同一種 TIFF 表，只是放的位置不一樣：找到表頭再往下查。
function tiff(v, o) {
  const mark = v.getUint16(o), le = mark === 0x4949; if ((!le && mark !== 0x4d4d) || v.getUint16(o + 2, le) !== 42) return '';
  const dir = (at) => { const out = new Map(), n = Math.min(v.getUint16(at, le), 200); for (let i = 0; i < n; i++) out.set(v.getUint16(at + 2 + i * 12, le), at + 2 + i * 12); return out; };
  const text = (e) => { if (!e) return ''; const n = v.getUint32(e + 4, le), p = n > 4 ? o + v.getUint32(e + 8, le) : e + 8; let s = ''; for (let i = 0; i < Math.min(n, 19); i++) s += String.fromCharCode(v.getUint8(p + i)); return s; };
  const root = dir(o + v.getUint32(o + 4, le)), sub = root.get(0x8769), exif = sub ? dir(o + v.getUint32(sub + 8, le)) : new Map();
  return [exif.get(0x9003), exif.get(0x9004), root.get(0x0132)].map(text).map(clean).find(Boolean) || '';
}
function clean(s) {
  const m = /^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d)/.exec(s); if (!m) return '';
  const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]); return +m[1] >= 1990 && t.getMonth() === +m[2] - 1 && t.getTime() < Date.now() + DAY ? wall(t) : '';
}
const SIGNS = [[[0x45, 0x78, 0x69, 0x66, 0, 0], 6], [[0x65, 0x58, 0x49, 0x66], 4], [[0x45, 0x58, 0x49, 0x46], 8]];   // 「Exif」＋兩個 0、PNG 的 eXIf、WebP 的 EXIF
/** 檔案裡寫的拍攝時間，沒有就是空字串 */
export function shotAt(buf) {
  const u = new Uint8Array(buf), v = new DataView(buf), spans = u.length > 7e5 ? [[0, 524288], [u.length - 131072, u.length]] : [[0, u.length]];
  for (const [sign, skip] of SIGNS) for (const [a, z] of spans) for (let i = u.indexOf(sign[0], a); i >= 0 && i < z; i = u.indexOf(sign[0], i + 1)) {
    if (!sign.every((b, k) => u[i + k] === b)) continue;
    try { const s = tiff(v, i + skip); if (s) return s; } catch { /* 剛好長得像，不是真的表頭 */ }
  }
  return '';
}

// ---------- 是不是同一張 ----------
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const digest = async (buf) => (crypto.subtle ? hex(await crypto.subtle.digest('SHA-256', buf)) : '');
/** 縮到 9×8 看明暗走向：重新存過檔的同一張照片，指紋不同、長相一樣。順便算平均色，圖還沒到時先墊著 */
async function look(data) {
  const im = new Image(); im.src = data; await im.decode();
  const c = document.createElement('canvas'); c.width = 9; c.height = 8; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 9, 8);
  const d = g.getImageData(0, 0, 9, 8).data, lum = (i) => d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]; let bits = '', sum = [0, 0, 0];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) { const i = y * 9 + x; if (x < 8) bits += lum(i) > lum(i + 1) ? '1' : '0'; for (const k of [0, 1, 2]) sum[k] += d[i * 4 + k]; }
  return { look: bits.replace(/.{4}/g, (b) => parseInt(b, 2).toString(16)), c: '#' + sum.map((n) => Math.round(n / 72).toString(16).padStart(2, '0')).join('') };
}
const apart = (a, b) => { let n = 0; for (let i = 0; i < 16; i++) for (let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); x; x &= x - 1) n++; return n; };
/** 兩張照片的資料是不是同一張：檔案一樣；或同一分鐘拍的、看起來也一樣 */
export const twin = (a, b) => !!(a.hash && a.hash === b.hash) || !!(a.exif && b.exif && a.taken === b.taken && a.look && b.look && apart(a.look, b.look) <= 3);
/** 同一個聊天室、同一本、同一個檔案 → 同一個編號：兩個人同時放同一張也只會有一張 */
export async function stableId(...parts) { if (!crypto.subtle) return null; const s = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('|')))); return s.slice(0, 8) + '-' + s.slice(8, 12) + '-4' + s.slice(13, 16) + '-a' + s.slice(17, 20) + '-' + s.slice(20, 32); }

// ---------- 準備好一張 ----------
const HEIC = (f) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name || '');
/** File → { data, thumb, w, h, c, look, hash, taken, exif }。thumb 是 null＝大圖本來就夠小，不用另外一張 */
export async function prepare(file) {
  if (file.size > 80e6) throw new Error('檔案太大了，先縮小再放。');
  const buf = await file.arrayBuffer(), exif = shotAt(buf), hash = (await digest(buf)).slice(0, 32); let big;
  try { big = await shrink(file, FULL); } catch { throw new Error(HEIC(file) ? '這台裝置打不開 HEIC。用拍照的手機放，或先轉成 JPEG。' : '這張圖讀不出來。'); }
  const thumb = big.data.length <= THUMB.bytes ? null : (await shrink(big.data, THUMB)).data;
  // 沒寫拍攝時間就用檔案的時間；瀏覽器不知道時會給「現在」，那也合理
  return { data: big.data, thumb, w: big.w, h: big.h, ...(await look(thumb || big.data)), hash, taken: exif || wall(file.lastModified > 6e11 ? Math.min(file.lastModified, Date.now()) : Date.now()), exif: !!exif };
}

// ---------- 送出去 ----------
export const toBlob = (data) => { const bin = atob(data.slice(data.indexOf(',') + 1)), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: /^data:([^;,]+)/.exec(data)[1] }); };
/** 先放在這台裝置：還沒送完就看得到。at 給未來的時間，清快取時才不會先被清掉 */
export const stash = (id, data, wait = false) => vault.set('blob', id, { b: toBlob(data), at: Date.now() + (wait ? 60 * DAY : 0) });
/** 用事先決定好的編號送出，斷線重送不會佔兩份空間 */
export async function sendBlob(room, id, data, name = '') { await rpc('mini_blob_put', { p_room: room, p_id: id, p_data: data, p_name: name.slice(0, 120) }); await stash(id, data); return id; }
