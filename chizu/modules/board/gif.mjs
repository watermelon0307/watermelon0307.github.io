// 動圖拆成一格一格（純函式）：不是每個瀏覽器都有內建的拆法，所以自己讀。
export const isGif = (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46;
function lzw(min, data, size) {
  const clear = 1 << min, end = clear + 1, out = new Uint8Array(size), prev = new Uint16Array(4097), tail = new Uint8Array(4097), stack = new Uint8Array(4097); let width = min + 1, next = end + 1, old = -1, first = 0, bits = 0, have = 0, at = 0, pos = 0; for (let i = 0; i < clear; i++) tail[i] = i;
  while (at < size) {
    while (have < width) { if (pos >= data.length) return out; bits |= data[pos++] << have; have += 8; } let code = bits & ((1 << width) - 1); bits >>>= width; have -= width;
    if (code === clear) { width = min + 1; next = end + 1; old = -1; continue; } if (code === end) break; if (old === -1) { out[at++] = tail[code]; first = tail[code]; old = code; continue; }
    const now = code; let n = 0; if (code >= next) { stack[n++] = first; code = old; } while (code > end) { stack[n++] = tail[code]; code = prev[code]; } first = tail[code]; stack[n++] = first; while (n && at < size) out[at++] = stack[--n];
    if (next < 4096) { prev[next] = old; tail[next] = first; next++; if (next === 1 << width && width < 12) width++; } old = now;
  }
  return out;
}
/** 只讀結構，像素等要看那一格再解。回傳 { w, h, frames:[{ ms, x, y, w, h, … }] } */
export function readGif(b) {
  if (!isGif(b)) throw new Error('這不是 GIF'); const u16 = (i) => b[i] | (b[i + 1] << 8), w = u16(6), h = u16(8), frames = []; let p = 13, global = null, ctl = { ms: 100, dispose: 0, clear: -1 }; if (b[10] & 0x80) { const n = 3 * (2 << (b[10] & 7)); global = b.subarray(p, p + n); p += n; }
  const blocks = () => { const parts = []; let all = 0; while (p < b.length && b[p]) { parts.push(b.subarray(p + 1, p + 1 + b[p])); all += b[p]; p += b[p] + 1; } p++; const out = new Uint8Array(all); let i = 0; for (const x of parts) { out.set(x, i); i += x.length; } return out; };
  while (p < b.length) {
    const kind = b[p++]; if (kind === 0x3b) break;
    if (kind === 0x21) { const label = b[p++]; if (label === 0xf9) { const f = b[p + 1], ms = u16(p + 2) * 10; ctl = { ms: ms < 20 ? 100 : ms, dispose: (f >> 2) & 7, clear: f & 1 ? b[p + 4] : -1 }; } blocks(); continue; }
    if (kind !== 0x2c) break; const f = { ...ctl, x: u16(p), y: u16(p + 2), w: u16(p + 4), h: u16(p + 6), lace: !!(b[p + 8] & 0x40), table: global }, flags = b[p + 8]; p += 9; if (flags & 0x80) { const n = 3 * (2 << (flags & 7)); f.table = b.subarray(p, p + n); p += n; } f.min = b[p++]; f.data = blocks(); if (f.w && f.h && f.table) frames.push(f); ctl = { ms: 100, dispose: 0, clear: -1 };
  }
  if (!frames.length) throw new Error('這個 GIF 裡沒有畫面'); return { w, h, frames };
}
/** 依序疊出第 n 格。往回看時從頭疊，往前看接著疊 */
export function gifPlayer(gif) {
  const px = new Uint8ClampedArray(gif.w * gif.h * 4); let at = -1, saved = null;
  const wipe = (f) => { for (let y = f.y; y < Math.min(gif.h, f.y + f.h); y++) px.fill(0, (y * gif.w + f.x) * 4, (y * gif.w + Math.min(gif.w, f.x + f.w)) * 4); };
  const draw = (i) => {
    const last = gif.frames[i - 1], f = gif.frames[i]; if (last?.dispose === 2) wipe(last); else if (last?.dispose === 3 && saved) px.set(saved); if (f.dispose === 3) saved = px.slice();
    const idx = lzw(f.min, f.data, f.w * f.h), order = []; if (f.lace) for (const [s, d] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let y = s; y < f.h; y += d) order.push(y);
    for (let y = 0; y < f.h; y++) { const to = f.y + (f.lace ? order[y] : y); if (to >= gif.h) continue; for (let x = 0; x < f.w; x++) { const c = idx[y * f.w + x]; if (c === f.clear || f.x + x >= gif.w) continue; const o = (to * gif.w + f.x + x) * 4; px[o] = f.table[c * 3]; px[o + 1] = f.table[c * 3 + 1]; px[o + 2] = f.table[c * 3 + 2]; px[o + 3] = 255; } } at = i;
  };
  return { count: gif.frames.length, ms: (i) => gif.frames[i].ms, frame(i) { if (i < at) { px.fill(0); at = -1; saved = null; } while (at < i) draw(at + 1); return px; } };
}
