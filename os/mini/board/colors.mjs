// 從照片挑顏色：把點分成幾群，一群一個代表色。在 OKLab 裡算距離，跟眼睛看到的差別比較像。
const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const lab = (r, g, b) => { const R = lin(r), G = lin(g), B = lin(b), l = Math.cbrt(.4122 * R + .5363 * G + .0515 * B), m = Math.cbrt(.2119 * R + .6807 * G + .1074 * B), s = Math.cbrt(.0883 * R + .2817 * G + .63 * B); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; };
export const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 * 1.6 + (a[2] - b[2]) ** 2 * 1.6;
/** 幾個代表色，佔最多的在前面。d：getImageData().data */
export function palette(d, n = 6) {
  const pts = [], skip = Math.max(1, Math.floor(d.length / 4 / 3600)); for (let i = 0; i < d.length; i += 4 * skip) if (d[i + 3] > 128) pts.push([lab(d[i], d[i + 1], d[i + 2]), d[i], d[i + 1], d[i + 2]]); if (!pts.length) return [];
  const mid = [pts[pts.length >> 1][0]]; while (mid.length < n) { let best = pts[0][0], w = -1; for (const p of pts) { const k = Math.min(...mid.map((m) => far(p[0], m))); if (k > w) { w = k; best = p[0]; } } if (w < .0006) break; mid.push(best); }   // 起點挑離大家最遠的，小塊的亮色才不會被吃掉
  let sets = []; for (let round = 0; round < 7; round++) { sets = mid.map(() => ({ n: 0, l: [0, 0, 0], c: [0, 0, 0] })); for (const p of pts) { let k = 0, w = 9; mid.forEach((m, i) => { const q = far(p[0], m); if (q < w) { w = q; k = i; } }); const s = sets[k]; s.n++; for (let i = 0; i < 3; i++) { s.l[i] += p[0][i]; s.c[i] += p[i + 1]; } } sets.forEach((s, i) => { if (s.n) mid[i] = s.l.map((v) => v / s.n); }); }
  return sets.filter((s) => s.n > pts.length * .004).sort((a, b) => b.n - a.n).map((s) => hex(...s.c.map((v) => v / s.n)));
}
export const clean = (t) => { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(t).trim()); return !m ? null : '#' + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]).toUpperCase(); };
