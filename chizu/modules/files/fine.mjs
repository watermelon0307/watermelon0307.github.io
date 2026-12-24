// 很像的圖再細看一次。縮到 9×9 的時候，收據、課表、白底的截圖幾乎都長得一樣，只靠那個會把兩張不同的收據湊成一組。
// 照片：縮成 32×32 比明暗起伏，連拍、裁一點、換大小都認得出來。
// 文件（大片同色的底，上面是字）：一小塊一小塊比筆畫對不對得上，有一塊對不上就是不同的內容；底是白紙的再用大圖確認一次。寧可漏掉，也不要把兩張收據當成同一張。
export const SIDE = 256;
const N = SIDE, WAVE = 32, INK = 15, BLOCK = 16, GRID = N / BLOCK;
// 門檻是拿現做的收據、課表、海報、連拍量出來的（files-like.test.mjs）：同一份文件換大小、換格式在 0.87 以上，每個月只差日期和金額的房租收據是 0.83
const SAME_DOC = 0.86, SAME_TINY = 0.93, TINY = 500, SAME_PAPER = 0.82, SAME_PHOTO = 0.6, SAME_LOOSE = 0.5, SAME_PLAIN = 0.8;

/** 每一格換成附近（左右上下 r 格）最亮或最暗的。一段一段累積，範圍多大都一樣快 */
function spread(g, r, best, W = N, H = N) {
  const w = r * 2 + 1, L = Math.max(W, H) + r * 2, line = new Uint8Array(L), fore = new Uint8Array(L), back = new Uint8Array(L), side = new Uint8Array(W * H), out = new Uint8Array(W * H), none = best(0, 255) ? 0 : 255;
  const slide = (from, to, count, len, step, jump) => {
    const M = len + r * 2; for (let k = 0; k < count; k++) {
      line.fill(none); for (let i = 0; i < len; i++) line[i + r] = from[k * jump + i * step];
      for (let i = 0; i < M; i++) fore[i] = i % w ? best(fore[i - 1], line[i]) : line[i]; for (let i = M - 1; i >= 0; i--) back[i] = (i + 1) % w && i < M - 1 ? best(back[i + 1], line[i]) : line[i];
      for (let i = 0; i < len; i++) to[k * jump + i * step] = best(back[i], fore[i + r * 2]);
    }
  };
  slide(g, side, H, W, 1, W); slide(side, out, W, H, W, 1); return out;
}
/** 附近最亮的當成紙（深色畫面反過來），光線不均勻的照片也分得出字和底 → 這一格的墨有多深（0～1） */
function inker(g, r, dark, W, H) { const base = spread(g, r, dark ? Math.min : Math.max, W, H); return (i) => (dark ? (g[i] - base[i]) / (256 - base[i]) : (base[i] - g[i]) / (base[i] + 1)); }
const isDark = (g) => { let sum = 0; for (const v of g) sum += v; return sum / g.length < 90; };
/** 32×32，每一格減掉附近的平均：整張變亮變暗不影響 */
function waveOf(g) {
  const k = N / WAVE, s = new Float64Array(WAVE * WAVE), out = new Int8Array(WAVE * WAVE); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) s[Math.floor(y / k) * WAVE + Math.floor(x / k)] += g[y * N + x] / (k * k);
  for (let y = 0; y < WAVE; y++) for (let x = 0; x < WAVE; x++) { let sum = 0, n = 0; for (let j = Math.max(0, y - 2); j <= Math.min(WAVE - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(WAVE - 1, x + 2); i++) { sum += s[j * WAVE + i]; n++; } out[y * WAVE + x] = Math.max(-127, Math.min(127, Math.round(s[y * WAVE + x] - sum / n))); }
  return out;
}
/** 最常見的那個亮度佔多少：白紙、單色底很高，漸層的天空很低 */
function toneOf(g) { const h = new Uint32Array(256 + 13); for (const v of g) h[v]++; let sum = 0, best = 0; for (let i = 0; i < h.length; i++) { sum += h[i] - (i >= 13 ? h[i - 13] : 0); best = Math.max(best, sum); } return best / g.length; }

/** 256×256 的灰階 → { doc, wave, ink }。ink 是筆畫的深淺（0～15，兩格收在一個位元組），看起來不像文件的沒有 */
export function signOf(g) {
  const dark = isDark(g), near = inker(g, 6, dark), far = inker(g, 10, dark);
  let blank = 0, strokes = 0; for (let y = 0; y < N; y++) for (let x = 0, run = 0; x <= N; x++) { const v = x < N ? near(y * N + x) : 0; if (x < N && v < 0.06) blank++; if (v > 0.22) run++; else { if (run && run <= 9) strokes++; run = 0; } }
  blank /= g.length; strokes /= N; const tone = toneOf(g), wave = waveOf(g), doc = blank >= 0.5 && (strokes >= 1.5 || (!dark && tone >= 0.5));      // 夜景也是一大片同色，沒有字就當照片
  if (!doc && !(blank >= 0.45 && strokes >= 0.8)) return { doc, wave };
  const ink = new Uint8Array(N * N / 2); for (let i = 0; i < g.length; i++) ink[i >> 1] |= Math.min(INK, Math.max(0, Math.round((far(i) - 0.04) * INK))) << (i & 1 ? 4 : 0); return { doc, wave, ink };
}
const unpack = (ink) => { const out = new Uint8Array(N * N); for (let i = 0; i < ink.length; i++) { out[i * 2] = ink[i] & 15; out[i * 2 + 1] = ink[i] >> 4; } return out; };
const sumsOf = (ink) => { const s = new Uint32Array(GRID * GRID); for (let i = 0; i < ink.length; i++) s[Math.floor(i / N / BLOCK) * GRID + Math.floor((i % N) / BLOCK)] += ink[i]; return s; };

/** 起伏像不像（-1～1），容許差一格 */
export function waveLike(a, b) {
  let best = -1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { let aa = 0, bb = 0, ab = 0; for (let y = Math.max(0, -dy); y < Math.min(WAVE, WAVE - dy); y++) for (let x = Math.max(0, -dx); x < Math.min(WAVE, WAVE - dx); x++) { const p = a[y * WAVE + x], q = b[(y + dy) * WAVE + x + dx]; ab += p * q; aa += p * p; bb += q * q; } best = Math.max(best, ab / (Math.sqrt(aa * bb) || 1)); }
  return best;
}
// 每一塊有多少墨在另一張的同一個位置也有。加了浮水印的只會多、不會少，所以兩個方向取比較好的那個
const NEED = BLOCK * BLOCK * INK * 0.03, low = (l) => l.sort((x, y) => x - y)[Math.floor(l.length * 0.01)];
function shiftOf(A, B) {
  let best = Infinity, at = [0, 0]; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { let d = 0; for (let y = 2; y < N - 2 && d < best; y += 3) for (let x = 2; x < N - 2; x++) d += Math.abs(A[y * N + x] - B[(y + dy) * N + x + dx]); if (d < best) { best = d; at = [dx, dy]; } } return at;
}
/** 筆畫對上多少 → { part: 0～1, blocks: 有墨的塊數 } */
export function inkLike(a, b) {
  const A = unpack(a), B = unpack(b), sa = sumsOf(A), sb = sumsOf(B); let onlyA = 0, onlyB = 0; for (let i = 0; i < sa.length; i++) { if (sa[i] > NEED && sb[i] < sa[i] * 0.5) onlyA++; if (sb[i] > NEED && sa[i] < sb[i] * 0.5) onlyB++; } if (onlyA > 3 && onlyB > 3) return { part: 0, blocks: onlyA + onlyB };   // 兩邊都有對方沒有的東西：不用細比
  const [dx, dy] = shiftOf(A, B), ab = [], ba = [];
  for (let by = 0; by + BLOCK <= N; by += BLOCK / 2) for (let bx = 0; bx + BLOCK <= N; bx += BLOCK / 2) { let p = 0, q = 0, both = 0; for (let y = by; y < by + BLOCK; y++) for (let x = bx; x < bx + BLOCK; x++) { const Y = y + dy, X = x + dx; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const u = A[y * N + x], v = B[Y * N + X]; p += u; q += v; both += Math.min(u, v); } if (p > NEED) ab.push(both / p); if (q > NEED) ba.push(both / q); }
  return { part: Math.max(ab.length ? low(ab) : 0, ba.length ? low(ba) : 0), blocks: Math.max(ab.length, ba.length) };
}
/** 兩張算不算很像。shape：{ w, h }；長寬比差太多的文件不可能是同一張 */
export function fineLike(a, b, { loose = false } = {}) {
  if (!a?.wave || !b?.wave) return false; if (!a.doc && !b.doc) return waveLike(a.wave, b.wave) >= (loose ? SAME_LOOSE : SAME_PHOTO); if (!a.ink || !b.ink) return false;
  if (a.w && b.w && Math.abs(Math.log((a.w * b.h) / (a.h * b.w))) > 0.06) return false; const { part, blocks } = inkLike(a.ink, b.ink); if (blocks < 3) return waveLike(a.wave, b.wave) >= SAME_PLAIN;
  return part >= (a.plain && b.plain && Math.min(a.w, a.h, b.w, b.h) < TINY ? SAME_TINY : SAME_DOC);           // 白紙黑字又很小張的，字都糊在一起，要更像才算
}
/** 要不要再用大圖確認：白紙黑字的，只差一兩個數字（3 和 8）縮小以後看不出來 */
export const needsPaper = (s) => !!s?.doc && !!s.plain;
/** 兩張白紙黑字用大圖一塊一塊比。太小張、字都糊了的分不出來，當成不同。圖解不開（記憶體不夠、檔案拿不到）回 null：這一次沒辦法比，不是比過了不一樣 */
export async function samePaper(one, two) {
  const [a, b] = await Promise.all([one, two].map((x) => createImageBitmap(x).catch(() => null))); if (!a || !b) { a?.close?.(); b?.close?.(); return null; }
  const W = Math.min(a.width, b.width, 1000), H = Math.round((W * (a.height / a.width + b.height / b.width)) / 2), B = Math.round(W / 40), half = B >> 1; if (W < 450) return false;
  const strokes = (img) => {
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H); img.close?.();
    const d = g.getImageData(0, 0, W, H).data, l = new Uint8Array(W * H); for (let i = 0; i < l.length; i++) l[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
    const at = inker(l, Math.round(W / 25), isDark(l), W, H); return Uint8Array.from(l, (_, i) => Math.max(0, Math.min(1, (at(i) - 0.15) * 4)) * 255);                                 // 雜訊歸零、筆畫補滿：存檔品質不同的也對得起來
  }, A = strokes(a), C = strokes(b), wideA = spread(A, 1, Math.max, W, H), wideC = spread(C, 1, Math.max, W, H), need = B * B * 255 * 0.06; let off = 0;                              // 放寬一點，縮放造成的小位移不算
  for (let by = 0; by + B <= H; by += half) for (let bx = 0; bx + B <= W; bx += half) {
    let p = 0, q = 0, mp = 1, mq = 1; for (let y = by; y < by + B; y++) for (let i = y * W + bx, end = i + B; i < end; i++) { p += A[i]; q += C[i]; if (A[i] > mp) mp = A[i]; if (C[i] > mq) mq = C[i]; } if (p <= need && q <= need) continue;
    const da = Math.max(0.7, Math.min(1, mq / mp)), dc = Math.max(0.7, Math.min(1, mp / mq)); let pc = 0, qa = 0;                                                                    // 淺灰的地方，兩份存出來深淺會差一點
    for (let y = by; y < by + B; y++) for (let i = y * W + bx, end = i + B; i < end; i++) { pc += Math.min(A[i] * da, wideC[i] * dc); qa += Math.min(C[i] * dc, wideA[i] * da); }
    if (((p > need && pc < p * da * SAME_PAPER) || (q > need && qa < q * dc * SAME_PAPER)) && ++off > 1) return false;
  }
  return true;
}
/** 兩張都讀過字、裡面的號碼和金額對不起來：是不同的單據 */
export function otherNumbers(a, b) { const of = (t) => new Set(String(t || '').match(/\d[\d,.\-/]{2,}\d/g) || []), x = of(a), y = of(b); if (x.size < 2 || y.size < 2) return false; const hit = [...x].filter((n) => y.has(n)).length; return hit / Math.min(x.size, y.size) < 0.6; }

/** 把圖畫小、算出細看用的資料。打不開的回 null */
export async function signAt(blob) {
  let img; try { img = await createImageBitmap(blob); } catch { return null; } const { width: w, height: h } = img, K = 4, S = N * K, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d', { willReadFrequently: true });
  // 先畫大一點再自己平均：直接縮到很小，細線會因為原圖大小不同而有深有淺
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, S, S); img.close?.(); const d = g.getImageData(0, 0, S, S).data, sum = new Float32Array(N * N);
  let plain = 0; for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) { sum[(y >> 2) * N + (x >> 2)] += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / (K * K); if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 28) plain++; }
  return { ...signOf(Uint8Array.from(sum, Math.round)), plain: plain > S * S / 2, w, h };
}
