// 一筆怎麼變成一小段字：座標量化到半個單位、只記差值，再加六個位元的筆壓，一個點大約三個位元組。
// 這裡沒有任何畫面或網路，可以直接用 node 測。
//
// 一筆 = { t 工具, c 顏色, w 粗細, o 濃度 1–100, l 圖層, a 畫完的時間（離這張紙做好幾毫秒）, s 亂數種子, p 路徑, z 1＝還在畫 }
// 特別的兩種：t:'fill' 的 p 是一圈一圈的輪廓；t:'wipe' 沒有路徑，把整個圖層清乾淨。
const Q = 2;
const zig = (n) => ((n << 1) ^ (n >> 31)) >>> 0, zag = (n) => (n >>> 1) ^ -(n & 1);
const put = (out, n) => { let v = zig(n); while (v > 127) { out.push((v & 127) | 128); v >>>= 7; } out.push(v); };
const read = (u, at) => { let v = 0, s = 0, b; do { b = u[at.i++]; v |= (b & 127) << s; s += 7; } while (b > 127 && at.i < u.length); return zag(v >>> 0); };
function text(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.slice(i, i + 4096)); return btoa(s).replace(/=+$/, ''); }
function bytes(s) { let b; try { b = atob(String(s || '')); } catch { return new Uint8Array(0); } const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

/** 路徑 [[x, y, 筆壓 0–1], …] → 字串 */
export function pack(pts) {
  const out = []; let x = 0, y = 0, p = 0;
  for (const a of pts) { const nx = Math.round(a[0] * Q), ny = Math.round(a[1] * Q), np = Math.max(0, Math.min(63, Math.round((a[2] ?? .5) * 63))); put(out, nx - x); put(out, ny - y); put(out, np - p); x = nx; y = ny; p = np; }
  return text(out);
}
export function unpack(s) {
  const u = bytes(s), at = { i: 0 }, out = []; let x = 0, y = 0, p = 0;
  while (at.i < u.length) { x += read(u, at); y += read(u, at); p += read(u, at); out.push([x / Q, y / Q, Math.max(0, Math.min(1, p / 63))]); }
  return out;
}
/** 好幾圈輪廓 [[[x, y], …], …] → 字串（填色用） */
export function packRings(rings) {
  const out = []; let x = 0, y = 0;
  for (const r of rings) { put(out, r.length); for (const a of r) { const nx = Math.round(a[0] * Q), ny = Math.round(a[1] * Q); put(out, nx - x); put(out, ny - y); x = nx; y = ny; } }
  return text(out);
}
export function unpackRings(s) {
  const u = bytes(s), at = { i: 0 }, out = []; let x = 0, y = 0;
  while (at.i < u.length) { const n = Math.min(60000, Math.max(0, read(u, at))), r = []; for (let i = 0; i < n && at.i < u.length; i++) { x += read(u, at); y += read(u, at); r.push([x / Q, y / Q]); } if (r.length > 2) out.push(r); }
  return out;
}

const TOOL = /^[a-z]{2,8}$/, HEX = /^#[0-9a-f]{6}$/i, LAYER = /^[a-z0-9]{1,3}$/;
const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : d);
/** 別人送來的一筆：格式不對就丟掉，數字都夾在合理範圍（壞掉的版本不能把整張紙弄壞） */
export function clean(s) {
  if (!s || typeof s !== 'object' || !TOOL.test(s.t) || !LAYER.test(s.l || '')) return null;
  return { t: s.t, c: HEX.test(s.c) ? s.c : '#2B2B2B', w: num(s.w, .5, 400, 6), o: num(s.o, 1, 100, 100), l: s.l, a: num(s.a, 0, 1e13, 0), s: num(s.s, 0, 65535, 1) | 0, p: typeof s.p === 'string' ? s.p.slice(0, 24000) : '', ...(s.z ? { z: 1 } : {}) };
}
/** 兩筆誰先誰後：先畫完的在下面；同一毫秒就比編號，兩台裝置排出來一樣 */
export const byTime = (a, b) => a.a - b.a || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** 由一張紙算出它的快照那一列的編號：兩個人同時要做第一張快照，也只會有一列 */
export const twin = (id) => (parseInt(id[0], 16) ^ 8).toString(16) + id.slice(1);

/** 舊的筆畫收成一份文字檔：第一行是畫的人，之後一行一筆 */
export function roll(strokes) { const who = [...new Set(strokes.map((s) => s.by || ''))]; return [JSON.stringify(who), ...strokes.map((s) => JSON.stringify([who.indexOf(s.by || ''), s.t, s.c, s.w, s.o, s.l, s.a, s.s, s.p]))].join('\n'); }
export function unroll(txt, name = 'r') {
  const out = [], lines = String(txt || '').split('\n'); let who = []; try { who = JSON.parse(lines[0]); } catch { return out; }
  lines.slice(1).forEach((line, n) => { try { const [by, t, c, w, o, l, a, s, p] = JSON.parse(line), x = clean({ t, c, w, o, l, a, s, p }); if (x) out.push({ ...x, by: who[by] || '', id: name + ':' + n }); } catch { /* 壞掉的一行就跳過 */ } });
  return out;
}
