// 只讀檔案開頭就能知道的事：照片什麼時候拍的、PSD 有哪些圖層和預覽圖。大檔也不會整個讀進記憶體。
export const readAt = async (blob, at, n) => new Uint8Array(await blob.slice(at, Math.min(blob.size, at + n)).arrayBuffer());
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength), ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

// ── 拍攝時間 ──
const EXIF = [0x45, 0x78, 0x69, 0x66, 0, 0];                                 // 'Exif' 加兩個 0；JPEG、HEIC、WebP 都用這個開頭
const iso = (s) => { const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(s); return m && +m[1] > 1900 && +m[2] ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : ''; };
export function exifDate(b) {
  let at = -1; for (let i = 0; i + 14 < b.length; i++) if (b[i] === 0x45 && EXIF.every((x, k) => b[i + k] === x)) { at = i + 6; break; } if (at < 0) return '';
  const little = b[at] === 0x49, v = new DataView(b.buffer, b.byteOffset + at, b.length - at), u16 = (o) => v.getUint16(o, little), u32 = (o) => v.getUint32(o, little);
  try {
    const dir = (o) => { const out = new Map(), n = u16(o); for (let k = 0; k < Math.min(n, 200); k++) out.set(u16(o + 2 + k * 12), o + 2 + k * 12); return out; }, text = (o) => (o === undefined ? '' : ascii(b, at + (u32(o + 4) > 4 ? u32(o + 8) : o + 8), Math.min(20, u32(o + 4))));
    const first = dir(u32(4)), sub = first.has(0x8769) ? dir(u32(first.get(0x8769) + 8)) : new Map(); return iso(text(sub.get(0x9003))) || iso(text(sub.get(0x9004))) || iso(text(first.get(0x0132)));
  } catch { return ''; }
}
/** 檔名裡的日期：IMG_20260512_101112、Screenshot_2026-05-12-10-11-12、2026.05.12 */
export function nameDate(name) { const m = /(?:^|\D)(20\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[-_ T.]*([01]\d|2[0-3])[-_.:]?([0-5]\d)(?:[-_.:]?([0-5]\d))?)?(?!\d)/.exec(String(name || '')); return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4] || '00'}:${m[5] || '00'}:${m[6] || '00'}` : ''; }

// ── PSD ──
export const PSD_MODE = { 0: '黑白', 1: '灰階', 2: '索引色', 3: 'RGB', 4: 'CMYK', 7: '多色版', 8: '雙色調', 9: 'Lab' };
const LONG = new Set(['LMsk', 'Lr16', 'Lr32', 'Layr', 'Mt16', 'Mt32', 'Mtrn', 'Alph', 'FMsk', 'lnk2', 'FEid', 'FXid', 'PxSD']);
const utf16 = (b) => new TextDecoder('utf-16be').decode(b).replace(/\0+$/, '');
function thumbOf(b) {
  const v = view(b); for (let p = 0; p + 12 <= b.length && ascii(b, p, 4) === '8BIM';) { const id = v.getUint16(p + 4), nl = b[p + 6], q = p + 6 + ((nl + 2) & ~1), len = v.getUint32(q), at = q + 4; if (id === 1036 && v.getUint32(at) === 1) return new Blob([b.slice(at + 28, at + len)], { type: 'image/jpeg' }); p = at + len + (len & 1); }
  return null;
}
function layersAt(b, p, big) {
  const v = view(b), count = v.getInt16(p), out = []; p += 2;
  for (let i = 0; i < Math.abs(count) && p + 34 < b.length; i++) {
    const h = v.getInt32(p + 8) - v.getInt32(p), w = v.getInt32(p + 12) - v.getInt32(p + 4); p += 18 + v.getUint16(p + 16) * (big ? 10 : 6);
    const hidden = !!(b[p + 10] & 2), end = p + 16 + v.getUint32(p + 12); let q = p + 16; if (end > b.length) break;
    q += 4 + v.getUint32(q); q += 4 + v.getUint32(q); let name = new TextDecoder().decode(b.subarray(q + 1, q + 1 + b[q])), part = 0; q += Math.ceil((b[q] + 1) / 4) * 4;
    while (q + 12 <= end && /^8B(?:IM|64)$/.test(ascii(b, q, 4))) { const key = ascii(b, q + 4, 4), long = big && LONG.has(key), len = long ? Number(v.getBigUint64(q + 8)) : v.getUint32(q + 8), d = q + (long ? 16 : 12); if (key === 'luni') name = utf16(b.subarray(d + 4, d + 4 + v.getUint32(d) * 2)); else if (key === 'lsct' || key === 'lsdk') part = v.getUint32(d); q = d + len + (len & 1); }
    out.push({ name, hidden, w, h, part }); p = end;
  }
  // 檔案裡由下往上存；群組用一對看不見的圖層包起來（3 是底、1 和 2 是群組自己）
  const list = []; let depth = 0; for (const l of out.reverse()) { if (l.part === 3) { depth = Math.max(0, depth - 1); continue; } const group = l.part === 1 || l.part === 2; list.push({ name: l.name || '未命名', hidden: l.hidden, group, depth, w: l.w, h: l.h }); if (group) depth++; }
  return { list, clear: count < 0, cut: out.length < Math.abs(count) };
}
/** → { w, h, channels, depth, mode, big, merged, clear, layers:[{ name, group, depth, hidden, w, h }], cut, thumb } */
export async function readPsd(blob) {
  const head = await readAt(blob, 0, 30); if (head.length < 30 || ascii(head, 0, 4) !== '8BPS') throw new Error('這個檔案不是 PSD，或已經壞掉');
  const v = view(head), big = v.getUint16(4) === 2, info = { big, channels: v.getUint16(12), h: v.getUint32(14), w: v.getUint32(18), depth: v.getUint16(22), mode: v.getUint16(24), layers: [], thumb: null, clear: false, cut: false };
  const u32At = async (at) => { const b = await readAt(blob, at, 4); return b.length < 4 ? 0 : view(b).getUint32(0); }, resAt = 34 + v.getUint32(26), resLen = await u32At(resAt - 4); info.thumb = thumbOf(await readAt(blob, resAt, Math.min(resLen, 16e6)));
  const at = resAt + resLen, size = big ? 8 : 4, lead = await readAt(blob, at, 8); if (lead.length < size) return info; const total = big ? Number(view(lead).getBigUint64(0)) : view(lead).getUint32(0); info.merged = at + size + total;
  try {
    const b = await readAt(blob, at + size, Math.min(total, 24e6)), x = view(b), len = b.length < size ? 0 : big ? Number(x.getBigUint64(0)) : x.getUint32(0); let p = size;
    if (!len && b.length > size + 4) {                                      // 16 位元以上的圖層另外放在後面的區塊
      p += 4 + x.getUint32(p); for (;;) { if (p + 12 > b.length || !/^8B(?:IM|64)$/.test(ascii(b, p, 4))) { p = -1; break; } const key = ascii(b, p + 4, 4), long = big && LONG.has(key), n = long ? Number(x.getBigUint64(p + 8)) : x.getUint32(p + 8); p += long ? 16 : 12; if (/^L(?:r16|r32|ayr)$/.test(key)) break; p += (n + 3) & ~3; }
    } else if (!len) p = -1;
    if (p > 0) { const r = layersAt(b, p, big); info.layers = r.list; info.clear = r.clear; info.cut = r.cut; }
  } catch { info.cut = true; }
  return info;
}
function unpack(src, from, end, out) { let i = from, o = 0; while (i < end && o < out.length) { const n = src[i++]; if (n < 128) { for (let k = 0; k <= n && o < out.length; k++) out[o++] = src[i++]; } else if (n > 128) { const c = src[i++]; for (let k = 0; k < 257 - n && o < out.length; k++) out[o++] = c; } } return out; }
/** 合成後的整張圖，縮到最長邊 max → { w, h, data }。這種存法讀不了就回 null，改用小預覽圖 */
export async function psdPixels(blob, info, max = 1600) {
  const { w, h, channels, depth, mode, big, merged } = info, need = { 1: 1, 3: 3, 4: 4 }[mode], per = depth / 8; if (!need || !merged || ![1, 2].includes(per) || channels < need) return null; const how = await readAt(blob, merged, 2); if (how.length < 2) return null; const rle = how[1] === 1; if (how[1] > 1) return null;
  const step = Math.max(1, Math.ceil(Math.max(w, h) / max)), W = Math.floor(w / step), H = Math.floor(h / step), use = need + (info.clear && channels > need ? 1 : 0), data = new Uint8ClampedArray(W * H * 4), planes = [], cell = big ? 4 : 2; let sizes = null, base = merged + 2;
  if (rle) { const t = await readAt(blob, base, h * channels * cell), v = view(t); if (t.length < h * channels * cell) return null; sizes = Array.from({ length: h * channels }, (_, i) => (big ? v.getUint32(i * 4) : v.getUint16(i * 2))); base += t.length; }
  for (let c = 0; c < use; c++) {
    const rows = rle ? sizes.slice(c * h, (c + 1) * h) : null, size = rle ? rows.reduce((a, b) => a + b, 0) : w * h * per; if (size > 180e6) return null; const src = await readAt(blob, base, size), out = new Uint8Array(W * H), line = new Uint8Array(w * per); base += size; let at = 0;
    for (let y = 0; y < h; y++) { const len = rle ? rows[y] : w * per, oy = y / step; if (Number.isInteger(oy) && oy < H) { const from = rle ? unpack(src, at, at + len, line) : src.subarray(at, at + len); for (let x = 0; x < W; x++) out[oy * W + x] = from[x * step * per]; } at += len; } planes.push(out);
  }
  for (let i = 0; i < W * H; i++) { const [a, b, c, d] = planes, k = i * 4; if (need === 1) data[k] = data[k + 1] = data[k + 2] = a[i]; else if (need === 3) { data[k] = a[i]; data[k + 1] = b[i]; data[k + 2] = c[i]; } else { data[k] = (a[i] * d[i]) / 255; data[k + 1] = (b[i] * d[i]) / 255; data[k + 2] = (c[i] * d[i]) / 255; } data[k + 3] = use > need ? planes[need][i] : 255; }
  return { w: W, h: H, data };
}
