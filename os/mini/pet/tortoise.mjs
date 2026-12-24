// 陸龜：殼是一整片拱起來的面，甲片一塊一塊畫上去，每塊都有年輪；腳和頭是一片一片的鱗。
import { M, lerp, noise, paint, rgb, step, tint, css, dice, RAD } from './math.mjs';
import { tail } from './bones.mjs';
import { bead, face } from './face.mjs';
import { surface } from './shape.mjs';

export function build(g) {
  const h = lerp(.86, 1, g), s = lerp(.8, 1, g);
  return {
    blend: 2.4, blunt: 1, droop: 0, s, dense: { rump: .2, belly: .2, chest: .5, fore: 1.6, arm: 1.3, paw: 1.4, skull: 1.6, muzzle: 1.4, cheek: 1.3, neck: 1.3 },
    r: { rump: [13 * s, 15 * s, 1.9], belly: [15 * s, 15 * s, 1.95], chest: [12 * s, 8.4 * s, 1.35], neck: [8.6 * h, 7.2 * h, 1], blade: [5 * s, 6 * s, .8], arm: [6.8 * s, 6.4 * s, .9], fore: [6.2 * s, 5.6 * s, .9], paw: [5.4 * s, 4.8 * s, 1.25], thigh: [8.4 * s, 7.2 * s], shin: [6.8 * s, 6 * s], meta: [5.6 * s, 5.4 * s], toe: [5.2 * s, 4.8 * s, 1.1] },
    head: { k: h, nape: [-7, -2, 0], skull: [[-4.5, .6, 0], [4, .4, 0]], skullR: [8.8, 7.8, 1.02], muzzle: [[6, -1, 0], [11.6, -2, 0]], muzzleR: [6.2, 4.3, .92], chin: [[2, -4.4, 0], [10, -4.8, 0]], chinR: [4.8, 3.2], nose: [[15, -1.2, 0], [15.3, -1.4, 0]], noseR: [1.3, 1.2, 1.2], tongue: 5, cheek: [[-3, -1.6, 4], [4, -2, 3.2]], cheekR: [6, 5] },
    ear: { at: [-2, 2, 4], len: [1, 1], r: [.1, .1, 1], r2: [.1, .1, 1], out: 1.5, fwd: 0, open: 0, bend: 0 },
    fore: { blade: [0, -5 * s, 13 * s], shoulder: [7 * s, -5 * s, 21 * s], arm: 14 * s, fore: 15 * s, paw: [6 * s, 1.15], z: 26 * s }, hind: { hip: [-3 * s, -5 * s, 18 * s], thigh: 14 * s, shin: 13 * s, meta: [7 * s, 1.25], toe: 5 * s, z: 25 * s }, tail: { at: [-25 * s, -6 * s], len: 13 * s, r: [3.2 * s, .9 * s] },
  };
}
export function poses(k) {
  const s = k.s, v = (a) => a * s, ears = { L: [0, 0], R: [0, 0] }, tuck = tail(-30, -60, 8);
  const base = { hip: [v(-24), v(24)], mid: [0, v(25)], chest: [v(24), v(24)], neck: [v(37), v(21)], head: [v(48) + 9 * k.head.k, v(31)], face: [0, -.04, 0], ears, fore: { L: [v(41), 5 * s, v(-27)], R: [v(36), 5 * s, v(27)] }, hind: { L: [v(-24), 4.8 * s, v(-26)], R: [v(-30), 4.8 * s, v(26)] }, tail: tuck, sink: 0 };
  const down = { ...base, hip: [v(-24), v(17)], mid: [0, v(18)], chest: [v(24), v(17)], sink: 1 };
  return {
    stand: base, sit: { ...down, neck: [v(36), v(16)], head: [v(48) + 6 * k.head.k, v(23)] },
    lie: { ...down, neck: [v(38), v(12)], head: [v(52) + 9 * k.head.k, v(9)], face: [0, 0, 0], fore: { L: [v(54), 4.6 * s, v(-24), -.9], R: [v(50), 4.6 * s, v(26), -.9] }, hind: { L: [v(-46), 4.8 * s, v(-24), .5, 0, .3, Math.PI], R: [v(-50), 4.8 * s, v(25), .5, 0, .3, Math.PI] } },
    sleep: { ...down, neck: [v(28), v(15)], head: [v(35), v(15)], face: [0, -.1, 0], fore: { L: [v(47), 6 * s, v(-15), -.3, 0, 1], R: [v(47), 6 * s, v(15), -.3, 0, 1] }, hind: { L: [v(-30), 4.8 * s, v(-20)], R: [v(-32), 4.8 * s, v(20)] } },
    eat: { ...base, chest: [v(24), v(21)], neck: [v(38), v(17)], head: [v(54) + 9 * k.head.k, v(12)], face: [0, -.3, 0] },
    bat: { ...base, neck: [v(39), v(22)], head: [v(56) + 9 * k.head.k, v(27)], face: [0, -.12, 0] }, wash: { ...down, neck: [v(37), v(20)], head: [v(48) + 9 * k.head.k, v(33)], face: [0, .16, 0] },
  };
}
export const COATS = {
  hermann: { name: '赫曼陸龜', shell: '#C9A152', dark: '#33291F', skin: '#8E8055', scale: '#B7A368', spot: null },
  redfoot: { name: '紅腿陸龜', shell: '#5E4634', dark: '#2A2120', skin: '#3A3230', scale: '#4E4440', spot: '#C9502F', heart: '#D8A85A' },
  sulcata: { name: '蘇卡達象龜', shell: '#C2A06C', dark: '#7D5F3C', skin: '#C0A67C', scale: '#D8C29A', spot: null },
};
export function coat(id, seed) {
  const c = COATS[id], skin = rgb(c.skin), scale = rgb(c.scale), dark = rgb(c.dark);
  return (q, r) => {
    const { base: at, p, h, n } = q, wob = r ? r() : .5; if (/rump|belly/.test(at)) return { c: paint(c.shell, dark, .35 + .3 * noise([p[0] * .06, 1, p[2] * .06], seed)), bare: .05 }; if (at === 'chest') return { c: paint(skin, dark, .25), bare: .02 }; if (at === 'nose') return { c: paint(skin, dark, .5), bare: .08 }; if (at === 'tongue') return { c: rgb('#C98079'), bare: .2 };
    const headed = /skull|cheek|muzzle|chin/.test(at), front = /fore|paw|arm/.test(at) && q.way[1] > -.1, mottle = noise([p[0] * .16, p[1] * .16, p[2] * .16], seed); let col = paint(skin, scale, headed ? .55 : .15 + mottle * .5), len = 0, wide = .8, lift = 0;
    if (front && !(r && wob > .62)) { len = r ? 1.55 : 0; wide = 1.15; col = paint(col, scale, .35 + wob * .5); }
    if (c.spot && r && front && wob < .34) col = paint(c.spot, '#D9934B', wob * .6); if (c.spot && headed) col = paint(col, c.spot, step(.52, .6, noise([h[0] * .22, h[1] * .22, h[2] * .22 + 4], seed)) * .9);
    if (at === 'neck') col = paint(paint(skin, dark, .22), scale, mottle * .2); if (/toe|paw/.test(at) && q.way[0] > .5) { col = paint('#D8CBB2', skin, .2); if (r) { len = 3; wide = .8; lift = .06; } }   // 爪子
    return { c: tint(col, (n[1] - .3) * .1), len, wide, lift, mess: .16, vary: .3, bare: r && len ? 0 : .035 };
  };
}
const SCUTES = [[[13, 2], [9.4, 3.4], [8.8, 5.4]], [[9.4, 3.4], [6.6, 4.2], [3, 4]], [[6.6, 4.2], [5.8, 7]], [[3, 4], [1, 5.6], [1.4, 8]], [[1, 5.6], [-3, 5.4], [-4, 7.6]], [[3, 4], [1.6, 1.2], [2.4, -1.6], [6, -2.2]], [[1.6, 1.2], [-2.2, 1.6], [-3, 5.4]], [[-2.2, 1.6], [-3, -2], [1, -3.4], [2.4, -1.6]], [[-2.2, 1.6], [-6.4, 2.4], [-7, 5]], [[-3, -2], [-7, -1.6], [-6.4, 2.4]], [[9.8, .6], [9.4, 3.4]], [[9.8, .6], [8.6, -2.6], [6, -2.2]], [[9.8, .6], [13, .4]], [[1, -3.4], [1.4, -6]], [[-3, -2], [-3.6, -5]]];
export const FACES = ['left', 'right'];
export function drawFace(id, o) {
  const c = COATS[id]; return [-1, 1].map((s) => face('tortoise' + id + s, 14, [3, 0], (g) => {   // 頭上一片一片的鱗、眼睛、嘴角
    g.strokeStyle = css(paint(c.skin, c.dark, .7), .34); g.lineWidth = .24; g.lineJoin = 'round'; for (const pts of SCUTES) { g.beginPath(); pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.stroke(); }
    bead(g, { x: 4.6, y: 1.2, r: 1.85, color: '#16110F', glow: '#4A3322', open: o.open ?? 1, ring: css(paint(c.skin, c.dark, .45)), side: s, wide: 1.1 }); g.strokeStyle = 'rgba(38,26,20,.75)'; g.lineWidth = .42; g.lineCap = 'round'; g.beginPath(); g.moveTo(15, -4); g.quadraticCurveTo(12, -4.6, 9.4, -3.9); g.quadraticCurveTo(6.6, -3.1, 4, -3.6); g.stroke(); g.fillStyle = 'rgba(30,20,16,.8)'; g.beginPath(); g.ellipse(14.4, -.7, .35, .28, 0, 0, 7); g.fill();
  }));
}

// ---------- 殼 ----------
const arts = new Map();
function carapace(id, seed) {
  const key = id + seed; let cv = arts.get(key); if (cv) return cv; const c = COATS[id], N = 768; cv = document.createElement('canvas'); cv.width = cv.height = N; cv.ver = 1; arts.set(key, cv); const g = cv.getContext('2d'), r = dice(seed + 5), R = N / 2 * .985; g.translate(N / 2, N / 2); g.fillStyle = css(tint(c.dark, -.1)); g.fillRect(-N, -N, N * 2, N * 2);
  const plate = (pts, wide = 1) => {   // 一塊甲片：中間是出生時的小塊，外面一圈一圈長大
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length, ring = (t, dx = 0, dy = 0) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((cx + dx + (p[0] - cx) * t) * R, (cy + dy + (p[1] - cy) * t) * R)); g.closePath(); };
    g.lineJoin = 'round'; const steps = 11; for (let i = 0; i < steps; i++) { const t = .965 - i / steps * .72, k = i / (steps - 1); let col; if (id === 'hermann') col = k < .28 ? paint(c.dark, c.shell, .25 + (i % 2) * .2) : paint(c.shell, '#DDBB6E', (i % 2) * .35 + k * .2); else if (id === 'redfoot') col = paint(paint(c.dark, c.shell, .35 + (i % 2) * .35 + k * .3), c.heart, step(.66, .84, k)); else col = paint(paint(c.shell, c.dark, .55 - k * .5), '#E0C592', (i % 2) * .22 * (1 - k) + step(.6, 1, k) * .25); ring(t); g.fillStyle = css(tint(col, (r() - .5) * .06)); g.fill(); g.strokeStyle = css(tint(col, -.24), .55); g.lineWidth = R * .0045; g.stroke(); }
    if (id === 'hermann' && wide) { g.save(); ring(.95); g.clip(); g.fillStyle = css(c.dark, .9); for (let i = 0; i < 3; i++) { const a = r() * 6.28, d = .05 + r() * .06; g.beginPath(); g.ellipse((cx + Math.cos(a) * d) * R, (cy + Math.sin(a) * d) * R, R * (.03 + r() * .04), R * (.02 + r() * .035), a, 0, 7); g.fill(); } g.restore(); }
    ring(.97); g.strokeStyle = 'rgba(255,238,205,.16)'; g.lineWidth = R * .008; g.stroke();
  };
  const X = [-.77, -.47, -.15, .18, .5, .78], mid = X.slice(1).map((x, i) => (x + X[i]) / 2), A = [152, 119, 90, 61, 29], on = (deg, q) => [Math.cos(deg * RAD) * q, Math.sin(deg * RAD) * q];
  for (const s of [-1, 1]) { const f = (p) => [p[0], p[1] * s]; for (let i = 0; i < 4; i++) { const arc = []; for (let t = 0; t <= 5; t++) arc.push(on(lerp(A[i + 1], A[i], t / 5), .805)); plate([[mid[i], .255], [X[i + 1], .165], [mid[i + 1], .255], ...arc].map(f)); } for (let i = 0; i < 12; i++) { const a = i * 15, b = a + 15; plate([on(a, .82), on((a + b) / 2, .82), on(b, .82), on(b, .995), on((a + b) / 2, .998), on(a, .995)].map(f), 0); } }
  for (let i = 0; i < 5; i++) plate([[X[i], -.16], [mid[i], -.25], [X[i + 1], -.16], [X[i + 1], .16], [mid[i], .25], [X[i], .16]]); return cv;
}
let dome = null;
const domeMesh = () => (dome ||= surface(72, 30, (u, v) => { const a = -u * Math.PI * 2, t = v * Math.PI / 2, rim = step(.86, 1, v), r = Math.pow(Math.sin(t), .86) + rim * .07, y = Math.pow(Math.max(0, Math.cos(t)), .8), x = Math.cos(a), z = Math.sin(a); return { p: [x * r * 49, y * 36 + 13 - rim * 1.5, z * r * (35 + x * -2)], c: '#FFFFFF', g: .12, uv: [.5 + .5 * v * x * .985, .5 - .5 * v * z * .985] }; }));
/** 跟著身體的東西：殼 */
export function extras(id, k, body, seed) { const J = body.J, tilt = Math.atan2(J.chest[1] - J.hip[1], J.chest[0] - J.hip[0]); return [{ mesh: domeMesh(), tex: carapace(id, seed), at: M.mul(M.mul(M.move(J.mid[0], J.mid[1] - 25 * k.s, 0), M.rotZ(tilt)), M.scale(k.s)) }]; }
