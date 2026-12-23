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

/** 9×9 的亮度 → { look: 32 個十六進位字, flat: 幾乎一片同色, light: 平均亮度 }。橫的比 64 次、直的比 64 次 */
export function lookOf(gray) {
  let bits = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += gray[y * 9 + x] > gray[y * 9 + x + 1] ? 1 : 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += gray[y * 9 + x] > gray[(y + 1) * 9 + x] ? 1 : 0;
  const mean = gray.reduce((s, v) => s + v, 0) / gray.length, spread = Math.sqrt(gray.reduce((s, v) => s + (v - mean) ** 2, 0) / gray.length); let look = ''; for (let i = 0; i < 128; i += 4) look += parseInt(bits.slice(i, i + 4), 2).toString(16); return { look, flat: spread < 5, light: Math.round(mean) };
}
const ONES = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
/** 差幾格（0～128） */
export function distance(a, b) { let n = 0; for (let i = 0; i < 32; i++) n += ONES[parseInt(a[i], 16) ^ parseInt(b[i], 16)]; return n; }

/** 把圖畫小，回 { look, flat, w, h }。瀏覽器打不開的圖回 null */
export async function lookAt(blob) {
  let img; try { img = await createImageBitmap(blob); } catch { return null; } const w = img.width, h = img.height, S = 36;
  const c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, S, S); img.close?.();
  const d = g.getImageData(0, 0, S, S).data, gray = new Float64Array(81); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; gray[(y >> 2) * 9 + (x >> 2)] += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 16; }
  return { ...lookOf(gray), w, h };
}

/** 完全一樣的：[{ id, hash, … }] → 兩個以上的才算一組 */
export function sameGroups(list) { const by = new Map(); for (const r of list) if (r.hash) (by.get(r.hash) || by.set(r.hash, []).get(r.hash)).push(r); return [...by.values()].filter((g) => g.length > 1); }
/** 很像的：limit 是可以差幾格。幾乎同一個顏色的圖要更像才算，不然白底的截圖全部會湊成一組 */
export function likeGroups(list, limit = 12) {
  const up = list.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (root(i) === root(j)) continue; if (!!a.flat !== !!b.flat || (a.flat && Math.abs(a.light - b.light) > 10)) continue; if (distance(a.look, b.look) <= (a.flat ? 2 : limit)) up[root(j)] = root(i); }
  const by = new Map(); list.forEach((r, i) => { const k = root(i); (by.get(k) || by.set(k, []).get(k)).push(r); }); return [...by.values()].filter((g) => g.length > 1);
}
/** 一組裡建議留哪一個：在用的優先，再來是比較大張的，最後是比較早加的 */
export const bestOf = (group) => [...group].sort((a, b) => (b.owners?.length || 0) - (a.owners?.length || 0) || (b.w || 0) * (b.h || 0) - (a.w || 0) * (a.h || 0) || b.size - a.size || (a.at < b.at ? -1 : 1))[0];
