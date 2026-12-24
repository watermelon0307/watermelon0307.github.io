// 推角自己的顏色 → 紙、線、字用的顏色。不管選了多亮或多深的色，字一定讀得到（≥ 4.5:1）。
import { mix, contrast, lum, hex, rgb, canvas, photo } from './ink.mjs';

export const HUES = ['#7FC4B0', '#8EA5BF', '#C78FA0', '#9C93C9', '#C9A96B', '#C98F73', '#82AE95', '#6FA8AE'];
const okHex = (c) => (/^#[0-9A-Fa-f]{6}$/.test(c || '') ? c.toUpperCase() : null);
const memo = new Map();
/** 放在節點上的變數：--h 原色、--hd 亮底上的字、--hp 暗底上的字、--ho 壓在上面的字、--hf 壓字的那一大塊（白字不夠清楚就把原色調深一點） */
export function tint(hue) {
  const h = okHex(hue) || '#8EA5BF'; if (memo.has(h)) return memo.get(h); const find = (paper, to) => { for (let k = 0; k <= 1; k += .05) { const c = mix(h, to, k); if (contrast(c, paper) >= 4.7) return c; } return to; };
  const t = { '--h': h, '--hd': find(mix(h, '#FBFAF7', .9), '#1A2230'), '--hp': find(mix(h, '#2C3442', .86), '#F6F7F9'), '--ho': lum(h) > .36 ? '#1C2430' : '#FFFFFF', '--hf': h }; if (lum(h) <= .36) for (let k = .99; k > .5 && contrast(t['--hf'], '#FFFFFF') < 4.6; k -= .01) t['--hf'] = hex(rgb(h).map((x) => x * k)); memo.set(h, t); return t;
}
/** 從照片挑幾個顏色：分格統計，挑鮮明又彼此不像的 */
export async function swatches(id, n = 5) {
  const im = await photo(id); if (!im) return []; const c = canvas(48, 48), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data, m = new Map();
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const [r, q, b] = [d[i], d[i + 1], d[i + 2]], hi = Math.max(r, q, b), lo = Math.min(r, q, b), sat = hi ? (hi - lo) / hi : 0, k = (r >> 5) << 6 | (q >> 5) << 3 | b >> 5, x = m.get(k) || [0, 0, 0, 0, 0]; const w = .15 + sat * (hi > 50 ? 1 : .2); x[0] += r * w; x[1] += q * w; x[2] += b * w; x[3] += w; x[4]++; m.set(k, x); }
  const all = [...m.values()].map((x) => ({ c: hex([x[0] / x[3], x[1] / x[3], x[2] / x[3]]), w: x[3] })).sort((a, b) => b.w - a.w), out = [];
  for (const { c: x } of all) { const p = rgb(x); if (out.every((y) => { const q = rgb(y); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 62; })) out.push(x); if (out.length >= n) break; } return out;
}
