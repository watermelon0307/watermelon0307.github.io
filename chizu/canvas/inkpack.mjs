// 筆畫的點壓成一小段字（純函式）：存檔、同步、復原都快很多，大小約是陣列寫法的四分之一。
// 第一個字是格式（1＝x、y、筆壓；2＝再加傾斜），後面每一點只寫「和前一點差多少」，用 base64 的變長整數（和 source map 同一種）。
// 座標精準到 0.1（紙寬 1000，約 0.02 公釐），筆壓與傾斜精準到 0.01。
const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', AT = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) AT[CH.charCodeAt(i)] = i;

function put(n) {
  let v = n < 0 ? (-n << 1) | 1 : n << 1, out = '';
  do { let d = v & 31; v >>>= 5; if (v) d |= 32; out += CH[d]; } while (v);
  return out;
}

/** [{ x, y, p, k? }] → 字串。k 是筆的傾斜（0 直立、1 躺平），只有鉛筆、毛筆會用到 */
export function packPoints(pts) {
  const tilted = pts.some((q) => q.k > 0.02), last = [0, 0, 0, 0];
  let out = tilted ? '2' : '1';
  for (const q of pts) {
    const now = [Math.round(q.x * 10), Math.round(q.y * 10), Math.round((q.p ?? 0.5) * 100)];
    if (tilted) now.push(Math.round((q.k || 0) * 100));
    now.forEach((v, i) => { out += put(v - last[i]); last[i] = v; });
  }
  return out;
}

/** 字串 → [{ x, y, p, k? }]。壞掉的地方之後就不讀，前面讀到的照樣給 */
export function unpackPoints(str) {
  const tilted = str[0] === '2', step = tilted ? 4 : 3, at = [0, 0, 0, 0], out = [];
  let i = 1, field = 0;
  while (i < str.length) {
    let v = 0, shift = 0, d;
    do { d = AT[str.charCodeAt(i++)]; if (!(d >= 0)) return out; v |= (d & 31) << shift; shift += 5; } while (d & 32);
    at[field] += v & 1 ? -(v >>> 1) : v >>> 1;
    if (++field < step) continue;
    field = 0;
    out.push(tilted ? { x: at[0] / 10, y: at[1] / 10, p: at[2] / 100, k: at[3] / 100 } : { x: at[0] / 10, y: at[1] / 10, p: at[2] / 100 });
  }
  return out;
}
