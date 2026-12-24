// 一樣的檔案、很像的圖。一樣：內容算出來的雜湊相同；很像：把圖縮成 9×9 的灰階，看每一格比旁邊亮還是暗。
const CHUNK = 8 << 20, hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const digest = (b) => crypto.subtle.digest('SHA-256', b);
const stopped = (signal) => { if (signal?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError' }); };

/** 大檔一段一段算再合起來，幾 GB 的影片也不會一次讀進記憶體 */
export async function hashBlob(blob, { signal, onProgress } = {}) {
  if (blob.size <= CHUNK) return hex(await digest(await blob.arrayBuffer()));
  const parts = []; for (let at = 0; at < blob.size; at += CHUNK) { stopped(signal); parts.push(new Uint8Array(await digest(await blob.slice(at, at + CHUNK).arrayBuffer()))); onProgress?.(Math.min(1, (at + CHUNK) / blob.size)); }
  const all = new Uint8Array(parts.length * 32); parts.forEach((p, i) => all.set(p, i * 32)); return hex(await digest(all));
}

export const LOOK = 2;                                                       // 算法改過就加一，舊的會重算
/** 9×9 的亮度 → { look: 32 個十六進位字, flat: 幾乎一片同色, light: 平均亮度 }。橫的比 64 次、直的比 64 次；差不到 1 的當一樣，同色的地方才不會因為存檔的雜訊變來變去 */
export function lookOf(gray) {
  let bits = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += gray[y * 9 + x] > gray[y * 9 + x + 1] + 1 ? 1 : 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += gray[y * 9 + x] > gray[(y + 1) * 9 + x] + 1 ? 1 : 0;
  const mean = gray.reduce((s, v) => s + v, 0) / gray.length, spread = Math.sqrt(gray.reduce((s, v) => s + (v - mean) ** 2, 0) / gray.length); let look = ''; for (let i = 0; i < 128; i += 4) look += parseInt(bits.slice(i, i + 4), 2).toString(16); return { look, flat: spread < 5, light: Math.round(mean) };
}
const ONES = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
/** 差幾格（0～128） */
export function distance(a, b) { let n = 0; for (let i = 0; i < 32; i++) n += ONES[parseInt(a[i], 16) ^ parseInt(b[i], 16)]; return n; }

/** 把圖畫小，回 { look, flat, w, h }。瀏覽器打不開的圖回 null */
export async function lookAt(blob) {
  let img; try { img = await createImageBitmap(blob); } catch { return null; } const w = img.width, h = img.height, S = 288, K = S / 9;                   // 先畫大一點再平均，大圖小圖算出來才會一樣
  const c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, S, S); img.close?.();
  const d = g.getImageData(0, 0, S, S).data, gray = new Float64Array(81); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; gray[Math.floor(y / K) * 9 + Math.floor(x / K)] += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / (K * K); }
  return { ...lookOf(gray), w, h };
}

/** 完全一樣的：[{ id, hash, … }] → 兩個以上的才算一組 */
export function sameGroups(list) { const by = new Map(); for (const r of list) if (r.hash) (by.get(r.hash) || by.set(r.hash, []).get(r.hash)).push(r); return [...by.values()].filter((g) => g.length > 1); }
const ones = (n) => { n -= (n >>> 1) & 0x55555555; n = (n & 0x33333333) + ((n >>> 2) & 0x33333333); return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const packed = (look) => [0, 8, 16, 24].map((i) => parseInt(look.slice(i, i + 8), 16) | 0);
/** 粗看像的 → [[第幾張, 第幾張]…]。limit 是可以差幾格；flat 為真時，幾乎同一個顏色的圖要更像才算 */
export function likePairs(list, limit = 12, { flat = false } = {}) {
  const bits = list.map((r) => packed(r.look)), out = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (flat && (!!a.flat !== !!b.flat || (a.flat && Math.abs(a.light - b.light) > 10))) continue;
    const x = bits[i], y = bits[j], gap = ones(x[0] ^ y[0]) + ones(x[1] ^ y[1]) + ones(x[2] ^ y[2]) + ones(x[3] ^ y[3]); if (gap <= (flat && a.flat ? 2 : limit)) out.push([i, j]);
  }
  return out;
}
/** 一對一對湊成組：每一組都有一張，其他的全部像它。不會甲像乙、乙像丙，就把甲和丙、丁一路串成一組 */
export function groupPairs(list, pairs) {
  const near = list.map(() => new Set()), left = new Set(list.keys()), out = []; for (const [i, j] of pairs) { near[i].add(j); near[j].add(i); }
  for (const i of [...left].filter((k) => near[k].size).sort((a, b) => near[b].size - near[a].size || a - b)) { if (!left.has(i)) continue; const g = [i, ...near[i]].filter((k) => left.has(k)).sort((a, b) => a - b); if (g.length < 2) continue; g.forEach((k) => left.delete(k)); out.push(g); }
  return out.sort((a, b) => a[0] - b[0]).map((g) => g.map((k) => list[k]));
}
/** 只有粗看的時候用：白底的截圖粗看都一樣，所以同色的要更像才算 */
export const likeGroups = (list, limit = 12) => groupPairs(list, likePairs(list, limit, { flat: true }));
/** 一組裡建議留哪一個：在用的優先，再來是比較大張的，最後是比較早加的 */
export const bestOf = (group) => [...group].sort((a, b) => (b.owners?.length || 0) - (a.owners?.length || 0) || (b.w || 0) * (b.h || 0) - (a.w || 0) * (a.h || 0) || b.size - a.size || (a.at < b.at ? -1 : 1))[0];
