// 旅行手帳的封面圖：自己畫的五種風景（山、海、鐵道、小鎮、森林），用紙版畫的方式一層一層疊。
// 同一個種子永遠畫出同一張；顏色全部走 travel.css 的 --a0…--a5（由手帳的色調混出來），所以六種主題都會跟著換。
// 只用平塗：匯出行程圖（snap.mjs）會拿掉 id，漸層的引用會斷。
import { svg } from '../social/kit.mjs';

export const SCENES = [['hill', '山'], ['sea', '海'], ['rail', '鐵道'], ['town', '小鎮'], ['wood', '森林']];
const W = 300, H = 400;
function dice(seed) { let a = 2166136261; for (const c of String(seed)) a = Math.imul(a ^ c.codePointAt(0), 16777619); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const f = (n) => Math.round(n * 10) / 10;
const path = (d, c) => svg('path', { d, class: c }), disc = (x, y, r, c) => svg('circle', { cx: f(x), cy: f(y), r: f(r), class: c }), box = (x, y, w, h, c, rx) => svg('rect', { x: f(x), y: f(y), width: f(w), height: f(h), rx, class: c });

/** 一條山稜線。peak：[x, 高, 寬] 加一座像富士山那樣兩側內凹的主峰 */
function ridge(r, base, amp, c, peak) {
  const a = r() * 6.3, b = r() * 6.3, e = r() * 6.3, p = .012 + r() * .008, q = .031 + r() * .014; let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 5) { let y = base + amp * (Math.sin(x * p + a) * .62 + Math.sin(x * q + b) * .28 + Math.sin(x * .083 + e) * .1); if (peak) { const t = Math.abs(x - peak[0]) / peak[2]; y = Math.min(y, base + amp - peak[1] * Math.exp(-t * 1.15) + Math.max(0, 3 - t * 40)); } d += `L${x} ${f(y)}`; }
  return path(d + `L${W} ${H}Z`, c);
}
const pine = (x, y, h, c) => { const w = h * .34; let d = ''; for (let i = 0; i < 3; i++) { const top = y - h + h * .27 * i, low = top + h * (.36 + i * .06), half = (w / 2) * (.52 + i * .24); d += `M${f(x)} ${f(top)}L${f(x + half)} ${f(low)}L${f(x - half)} ${f(low)}Z`; } return path(d + `M${f(x - 1.2)} ${f(y - h * .1)}h2.4v${f(h * .14)}h-2.4Z`, c); };

const draw = {
  hill(r) { const x = 70 + r() * 150; return [disc(x > 150 ? x - 92 : x + 96, 116 + r() * 26, 30, 'sun'), ridge(r, 236, 12, 'a1', [x, 128 + r() * 26, 62 + r() * 16]), ridge(r, 262, 24, 'a2'), ridge(r, 306, 22, 'a3'), ridge(r, 350, 18, 'a4')]; },
  sea(r) {
    const sx = 90 + r() * 120, hz = 236, out = [disc(sx, hz - 26, 40, 'sun'), path(`M0 ${hz}H${W}V${H}H0Z`, 'a1')], ix = sx > 150 ? 26 + r() * 40 : 190 + r() * 40;
    out.push(path(`M${f(ix - 34)} ${hz}Q${f(ix - 14)} ${hz - 26} ${f(ix + 4)} ${hz - 22}T${f(ix + 52)} ${hz}Z`, 'a2'));
    for (let i = 0; i < 22; i++) { const y = hz + 9 + i * i * .3 + i * 2.2; if (y > 372) break; const near = i / 22, len = (10 + r() * 26) * (.6 + near), x = i % 3 ? sx + (r() - .5) * (30 + near * 70) : r() * W; out.push(path(`M${f(x - len / 2)} ${f(y)}h${f(len)}`, 'glint')); }
    const bx = sx > 150 ? 70 + r() * 30 : 200 + r() * 30, by = 282; out.push(path(`M${f(bx)} ${by - 34}L${f(bx + 17)} ${by - 5}H${f(bx)}ZM${f(bx - 2.4)} ${by - 26}V${by - 5}H${f(bx - 12)}Z`, 'sail'), path(`M${f(bx - 16)} ${by - 2}h36l-6 7h-24Z`, 'a4'));
    out.push(path(`M0 ${H}V352Q40 338 74 356T150 378T214 ${H}Z`, 'a4')); return out;
  },
  rail(r) {
    const y = 286, out = [disc(210 + r() * 30, 110 + r() * 24, 28, 'sun'), ridge(r, 222, 26, 'a1'), ridge(r, 262, 22, 'a2')], span = 50, off = r() * span; let d = `M0 ${y}H${W}V${H}H0Z`;
    for (let x = off - span; x < W + span; x += span) d += `M${f(x + 7)} ${H}V${y + 38}a${f((span - 14) / 2)} ${f((span - 14) / 2)} 0 0 1 ${span - 14} 0V${H}Z`;
    out.push(svg('path', { d, class: 'a3', 'fill-rule': 'evenodd' }), box(0, y - 4, W, 5, 'a4')); const tx = 44 + r() * 30, n = 3, cw = 58;
    for (let i = 0; i < n; i++) { const x = tx + i * (cw + 3); out.push(i === n - 1 ? path(`M${f(x)} ${y - 27}h${cw - 16}q12 2 17 17v5h-${cw + 1}Z`, 'a5') : box(x, y - 27, cw, 22, 'a5', 3)); for (let k = 0; k < (i === n - 1 ? 3 : 4); k++) out.push(box(x + 6 + k * 12.5, y - 21, 8, 7, 'lit', 1)); }
    out.push(ridge(r, 380, 8, 'a4')); return out;
  },
  town(r) {
    const out = [disc(66 + r() * 60, 112 + r() * 20, 28, 'sun'), ridge(r, 238, 22, 'a1')];
    for (const [base, lo, hi, c, w0] of [[318, 40, 74, 'a2', 30], [366, 44, 88, 'a3', 40], [H, 34, 62, 'a4', 54]]) {
      let x = -r() * 26; while (x < W) {
        const w = w0 * (.8 + r() * .7), h = lo + r() * (hi - lo), y = base - h, roof = 9 + r() * 12, flat = r() < .22; out.push(path(flat ? `M${f(x)} ${f(y)}h${f(w)}V${H}h-${f(w)}Z` : `M${f(x - 3)} ${f(y)}L${f(x + w * (.3 + r() * .4))} ${f(y - roof)}L${f(x + w + 3)} ${f(y)}H${f(x + w)}V${H}H${f(x)}V${f(y)}Z`, c));
        const cols = Math.max(1, Math.floor((w - 10) / 13)), gap = (w - cols * 6) / (cols + 1); for (let i = 0; i < cols; i++) for (let k = 0; k < 2; k++) if (r() < .55) out.push(box(x + gap + i * (6 + gap), y + 9 + k * 17, 6, 8, r() < .5 ? 'lit' : 'dim', 1)); x += w + 1.5;
      }
    }
    return out;
  },
  wood(r) {
    const out = [disc(196 + r() * 50, 104 + r() * 20, 30, 'sun'), ridge(r, 220, 24, 'a1', [90 + r() * 90, 70, 56])];
    for (const [base, h, gap, c] of [[286, 58, 15, 'a2'], [336, 86, 23, 'a3'], [404, 118, 37, 'a4']]) { const wave = r() * 6; for (let x = -10 + r() * 12; x < W + 14; x += gap * (.7 + r() * .6)) out.push(pine(x, base + Math.sin(x * .02 + wave) * 10, h * (.72 + r() * .5), c)); out.push(ridge(r, base + 2, 8, c)); }
    return out;
  }
};
/** 沒有指定的時候，從手帳的編號決定一種 */
export const pickScene = (seed) => SCENES[Math.floor(dice('s' + seed)() * SCENES.length)][0];
export const scene = (kind, seed) => svg('svg.tv-art', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true', 'data-so': '', key: 'art' + kind + seed }, box(0, 0, W, H, 'a0'), (draw[kind] || draw.hill)(dice(seed)));
