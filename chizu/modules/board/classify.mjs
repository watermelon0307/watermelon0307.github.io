// 素材分類（離線）：看顏色、明暗、比例、長得像不像。特徵從一張 32×32 的小圖算，幾百張也很快。
import { labOf } from '../../core/color.mjs';

export const HOWS = [{ v: 'color', label: '主色' }, { v: 'light', label: '明暗' }, { v: 'ratio', label: '比例' }, { v: 'alike', label: '相似' }];
const N = 32;
/** rgba：N×N 的像素（Uint8ClampedArray）；ratio：原圖寬 ÷ 高 */
export function featuresOf(rgba, ratio) {
  const lab = [0, 0, 0], small = Array.from({ length: 16 }, () => [0, 0, 0]), hues = Array(12).fill(0), gray = new Float32Array(N * N); let sat = 0, n = 0;
  for (let i = 0; i < N * N; i++) {
    const a = rgba[i * 4 + 3] / 255; if (a < 0.3) { gray[i] = 1; continue; } const rgb = [rgba[i * 4] / 255, rgba[i * 4 + 1] / 255, rgba[i * 4 + 2] / 255], [L, A, B] = labOf(rgb), c = Math.hypot(A, B), cell = small[Math.floor((i % N) / 8) + Math.floor(i / N / 8) * 4];
    n++; lab[0] += L; lab[1] += A; lab[2] += B; cell[0] += L; cell[1] += A; cell[2] += B; gray[i] = L; sat += c; if (c > 0.035) { const h = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360; hues[Math.floor(h / 30)] += c; }
  }
  n = n || 1; const at = (x, y) => { let s = 0; for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) s += gray[Math.min(N - 1, Math.floor(x * N / 9) + k) + Math.min(N - 1, y * 4 + j) * N]; return s; }, hash = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) hash.push(at(x, y) > at(x + 1, y) + 0.05 ? 1 : 0);
  return { lab: lab.map((v) => v / n), sat: sat / n, hue: Math.max(...hues) > 0 ? hues.indexOf(Math.max(...hues)) : -1, share: Math.max(...hues) / (hues.reduce((a, b) => a + b, 0) || 1), small: small.map((c) => c.map((v) => v / 64)), hash, ratio };
}
// OKLab 的色相每 30 度一格，對到平常講的顏色
const HUE = ['粉紅', '紅', '橘', '黃', '黃綠', '綠', '青綠', '青', '藍', '藍紫', '紫', '桃紅'];
const colorOf = (f) => (f.sat < 0.028 ? (f.lab[0] < 0.35 ? '黑' : f.lab[0] > 0.86 ? '白' : '灰階') : f.sat < 0.05 && f.share < 0.45 ? '多種顏色' : HUE[f.hue] || '多種顏色');
// 圖不多、又各有各的顏色時改分冷暖，才不會一張一堆
const TONE = { 粉紅: '暖色', 紅: '暖色', 橘: '暖色', 黃: '暖色', 桃紅: '暖色', 黑: '黑白灰', 白: '黑白灰', 灰階: '黑白灰', 多種顏色: '多種顏色' };
function byColor(list) { const fine = byName(list, colorOf); return fine.length <= Math.max(3, list.length / 2) ? fine : byName(list, (f) => TONE[colorOf(f)] || '冷色'); }
const lightOf = (f) => (f.lab[0] < 0.42 ? '暗的' : f.lab[0] > 0.72 ? '亮的' : '中間調'), ratioOf = (f) => (f.ratio < 0.5 ? '長條直的' : f.ratio < 0.9 ? '直的' : f.ratio <= 1.12 ? '方的' : f.ratio <= 2 ? '橫的' : '長條橫的');
export function apart(a, b) { let c = 0; for (let i = 0; i < 16; i++) c += Math.hypot(a.small[i][0] - b.small[i][0], (a.small[i][1] - b.small[i][1]) * 2, (a.small[i][2] - b.small[i][2]) * 2); let h = 0; for (let i = 0; i < 64; i++) h += a.hash[i] !== b.hash[i]; return (c / 16) * 1.6 + (h / 64) * 0.75; }
function byName(list, name, order) { const m = new Map(); for (const [id, f] of list) { const t = name(f); m.set(t, [...(m.get(t) || []), id]); } const g = [...m].map(([title, ids]) => ({ title, ids })); return order ? g.sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title)) : g.sort((a, b) => b.ids.length - a.ids.length); }
/** 從最像的兩張開始併，直到都不夠像；落單的放在一起 */
function alike(list) {
  let sets = list.map(([id]) => [id]); const f = new Map(list), memo = new Map(), dist = (a, b) => { const k = a < b ? a + '|' + b : b + '|' + a; if (!memo.has(k)) memo.set(k, apart(f.get(a), f.get(b))); return memo.get(k); }, far = (x, y) => { let s = 0; for (const a of x) for (const b of y) s += dist(a, b); return s / (x.length * y.length); };
  if (list.length > 260) return byName(list, (x) => colorOf(x) + '・' + lightOf(x));     // 太多張時兩兩比會很久
  for (;;) { let best = null; for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) { const d = far(sets[i], sets[j]); if (d < 0.34 && (!best || d < best.d)) best = { d, i, j }; } if (!best) break; sets[best.i] = [...sets[best.i], ...sets[best.j]]; sets.splice(best.j, 1); }
  const many = sets.filter((s) => s.length > 1).sort((a, b) => b.length - a.length), solo = sets.filter((s) => s.length === 1).flat(); return [...many.map((ids, i) => ({ title: `相似 ${i + 1}`, ids })), ...(solo.length ? [{ title: '其他', ids: solo }] : [])];
}
/** list：[[id, features]] → [{ title, ids }] */
export function classify(list, how) { return how === 'light' ? byName(list, lightOf, ['亮的', '中間調', '暗的']) : how === 'ratio' ? byName(list, ratioOf, ['直的', '長條直的', '方的', '橫的', '長條橫的']) : how === 'alike' ? alike(list) : byColor(list); }
/** 圖片（Blob）→ 特徵 */
export async function readFeatures(blob) { const bmp = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: N, height: N }), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, N, N); const r = bmp.width / bmp.height; bmp.close?.(); return featuresOf(g.getImageData(0, 0, N, N).data, r); }
