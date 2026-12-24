// 貓：身材、姿勢、毛色、臉。長度的單位：成貓的肩高大約 100。
import { lerp, noise, paint, rgb, clamp, step, RAD } from './math.mjs';
import { tail } from './bones.mjs';
import { eye, face, toes } from './face.mjs';

/** g 0–1：小貓到成貓。小貓頭大、腿短、身體短 */
export function build(g) {
  const L = lerp(.74, 1, g), B = lerp(.8, 1, g), F = lerp(.86, 1, g);
  return {
    blend: 3.4, droop: .22, dense: { skull: 1.7, muzzle: 2, cheek: 1.7, chin: 1.5, ear: 2, fore: 1.1, paw: 1.3, toe: 1.3 },
    r: { rump: [17.5 * F, 18 * F, .84], belly: [18 * F, 19 * F, .82], chest: [19 * F, 14.5 * F, .84], neck: [14 * F, 12.5 * F, .96], blade: [12.5 * F, 11 * F, .62], arm: [10 * F, 7.4 * F, .8], fore: [6.6 * F, 4.9 * F], paw: [4.7 * F, 5.3 * F, 1.12], thigh: [16.5 * F, 9 * F, .68], shin: [7.8 * F, 4.6 * F, .85], meta: [4.3 * F, 4.5 * F], toe: [4.4 * F, 5.2 * F, 1.12] },
    head: { k: lerp(.86, 1, g), nape: [-9, -3, 0], skull: [[-3.5, 1.5, 0], [3.5, 1, 0]], skullR: [15.6, 14.4, 1.06], muzzle: [[9, -5.5, 0], [15.5, -6.6, 0]], muzzleR: [8, 6.3, 1.18], chin: [[8, -10, 0], [14.2, -10.6, 0]], chinR: [5, 3.9, 1.1], nose: [[19.4, -5.3, 0], [20.2, -5.6, 0]], noseR: [2, 1.9, 1.25], cheek: [[-1, -5, 8], [7, -5.8, 6.4]], cheekR: [8.6, 7.4] },
    ear: { at: [-2, 11, 8.4], len: [lerp(8, 9.5, g), lerp(6, 7.5, g)], r: [8, 4.6, .4], r2: [4.6, 1.3, .42], out: .42, fwd: -.02, open: .5, bend: -.08, drop: 0 },
    fore: { blade: [0, 5, 6.5], shoulder: [9, -14, 10], arm: 24 * L, fore: 36 * L, paw: [9.5 * L, .95], z: 8.5 },
    hind: { hip: [2, -7, 8], thigh: 31 * L, shin: 35 * L, meta: [20 * L, 1.18], toe: 9, z: 9.5 },
    tail: { at: [-15 * B, 5], len: lerp(84, 108, g), r: [6.6, 4.4], fat: .1 },
    B, L, high: 80 * L + (1 - L) * 14,
  };
}
const still = { L: [0, 0], R: [0, 0] };
/** 姿勢表。數字照成貓寫，小貓用身長 B、腿長 L 縮 */
export function poses(k) {
  const { B, high: H } = k, x = (v) => v * B, body = (hip, mid, chest, neck, head) => ({ hip: [x(hip[0]), hip[1]], mid: [x(mid[0]), mid[1]], chest: [x(chest[0]), chest[1]], neck: [x(neck[0]), neck[1]], head: [x(chest[0]) + (head[0] - chest[0]) * lerp(.92, 1, B), head[1]] });
  const ring = (deg, r, y) => [x(Math.cos(deg * RAD) * r), y, x(Math.sin(deg * RAD) * r)], low = (v) => v * lerp(.86, 1, (B - .8) / .2);
  return {
    stand: { ...body([-46, H], [-6, H - 2], [34, H], [53, H + 11], [74, H + 28]), face: [0, -.12, 0], ears: still, fore: { L: [x(46), 5.6], R: [x(40), 5.6] }, hind: { L: [x(-44), 5.4], R: [x(-52), 5.4] }, tail: tail(-48, 62, 0) },
    sit: { hip: [x(-28), 23], mid: [x(-15), 46], chest: [x(4), 68 * k.L + 6], neck: [x(12), 84 * k.L + 7], head: [x(20), 104 * k.L + 8], face: [0, -.1, 0], ears: still, fore: { L: [x(24), 5.6, -6], R: [x(23), 5.6, 6] }, hind: { L: [x(8), 5.4, -17, .12, .5, .9], R: [x(8), 5.4, 17, .12, .5, .9] }, tail: tail(-22, 0, 40, 110) },
    // 趴著：手肘貼地，前腳往前伸
    lie: { hip: [x(-34), low(20)], mid: [x(-4), low(23)], chest: [x(24), low(29)], neck: [x(38), low(43)], head: [x(52), low(61)], face: [0, -.08, 0], ears: still, fore: { L: [x(63), 5, -8, -.85, -.5, .2], R: [x(58), 5, 8, -.85, -.5, .2] }, hind: { L: [x(2), 5, -18, .05, .6, .9], R: [x(2), 5, 18, .05, .6, .9] }, tail: tail(-26, 0, 60, 120) },
    // 母雞蹲：腳全部收在身體下面
    loaf: { hip: [x(-25), low(20)], mid: [x(-3), low(25)], chest: [x(17), low(24)], neck: [x(27), low(36)], head: [x(38), low(52)], face: [0, -.1, 0], ears: still, fore: { L: [x(35), 5, -7, -.95, -.6, .1], R: [x(33), 5, 7, -.95, -.6, .1] }, hind: { L: [x(4), 5, -16, .05, .5, .8], R: [x(4), 5, 16, .05, .5, .8] }, tail: tail(-26, 0, 60, 150) },
    // 捲成一圈睡：背在後面，臉埋在腳邊，尾巴繞到前面
    sleep: { hip: ring(160, 28, low(17.5)), mid: ring(236, 26, low(18)), chest: ring(306, 27, low(18)), neck: ring(348, 29, low(17)), head: ring(24, 31, low(14.5)), turn: [-1.9, .65], face: [2.05, -.06, .1], ears: { L: [.12, -.2], R: [.12, -.2] }, fore: { L: [x(4), 5, x(12), -.6, 0, .1, 2.6], R: [x(2), 5, x(24), -.6, 0, .1, 2.6] }, hind: { L: [x(-4), 6, x(8), .05, .15, -3, .2], R: [x(-2), 5.5, x(26), .05, .15, 3, .2] }, tail: [[-38, 246], [-22, 222], [-4, 200], [0, 180], [0, 164], [0, 148]].map(([a, b]) => [a * RAD, b * RAD]) },
    // 蹲低吃飯
    eat: { hip: [x(-38), 42 * k.L], mid: [x(-6), 48 * k.L], chest: [x(26), 41 * k.L], neck: [x(44), 37 * k.L], head: [x(61), 27 * k.L + 2], face: [0, -.72, 0], ears: { L: [.1, -.15], R: [.1, -.15] }, fore: { L: [x(38), 5.6], R: [x(31), 5.6] }, hind: { L: [x(-16), 5.4, -12, .5], R: [x(-20), 5.4, 12, .5] }, tail: tail(-52, 4, 22, 30) },
    // 坐著伸出一隻腳去撥
    bat: { hip: [x(-28), 23], mid: [x(-14), 47], chest: [x(8), 68 * k.L + 7], neck: [x(18), 84 * k.L + 7], head: [x(30), 100 * k.L + 8], face: [0, -.28, 0], ears: { L: [-.05, .12], R: [-.05, .12] }, fore: { L: [x(26), 5.6, -6], R: [x(56), 58, 8, -.5, -.6] }, hind: { L: [x(8), 5.4, -17, .12, .5, .9], R: [x(8), 5.4, 17, .12, .5, .9] }, tail: tail(-22, 10, 30, 90) },
    // 舔腳：坐著，把前腳抬到嘴邊
    wash: { hip: [x(-28), 23], mid: [x(-15), 46], chest: [x(3), 67 * k.L + 6], neck: [x(12), 82 * k.L + 7], head: [x(24), 96 * k.L + 6], face: [.12, -.62, .1], ears: still, fore: { L: [x(24), 5.6, -6], R: [x(40), 82 * k.L, 5, -1.1, -.8, .5] }, hind: { L: [x(8), 5.4, -17, .12, .5, .9], R: [x(8), 5.4, 17, .12, .5, .9] }, tail: tail(-22, 0, 40, 110) },
  };
}
const STRIPE = (q, s) => {   // 鯖魚紋：身體是一條一條往下，腿和尾巴是圈，額頭是往前的直線
  const [x, y, z] = q.p, w = noise([x * .05, y * .045, 3], s) * 9 + noise([x * .16, y * .12, 9], s) * 2.4;
  if (q.base === 'tail') return Math.sin((+q.part[4] + q.t) * 6.6 + 1) * .9 + (q.part === 'tail6' ? 1.2 : 0);
  if (q.base === 'fore' || q.base === 'meta') return Math.sin(q.t * 13 + w * .2) * .8 - .1; if (q.base === 'paw' || q.base === 'toe') return -1;
  if (q.base === 'ear') return -.6; const [f, u, v] = q.h;
  if (/skull|cheek|muzzle|chin/.test(q.base)) { if (u > 4 && f < 13) return Math.cos(v * 1.25 + noise([f * .2, v * .2, 5], s) * .7) * .95 - .02; if (Math.abs(v) > 8) return Math.sin(u * .95 - f * .12 + 2.2) * .85 - .1; return -1; }
  if (q.n[1] > .86 && Math.abs(z) < 4) return .9; const leg = /shin|thigh|arm|blade/.test(q.base) ? .25 : 0; return Math.sin(x * .4 + w * .62 + (q.p[1] - 80) * .035) * (1 + leg) - .12 - step(64, 48, y) * .5;
};
const PINK = rgb('#D9A49A'), TONGUE = rgb('#D5807C');
/** 毛色 */
export const COATS = {
  tabby: { name: '虎斑', base: '#A68862', dark: '#40332A', pale: '#E3D2B7', nose: '#B4705F', eye: ['#C2A95E', '#7A7C40'], marks: STRIPE },
  ginger: { name: '橘貓', base: '#D49C64', dark: '#AD6636', pale: '#F6E8D3', nose: '#D98F7F', eye: ['#DDA94A', '#A5702A'], marks: STRIPE },
  tuxedo: { name: '黑白', base: '#33302F', dark: '#262324', pale: '#F2EEE6', nose: '#5A4644', eye: ['#BDB065', '#74793F'], white: true },
  calico: { name: '三花', base: '#F1EADD', dark: '#3A3230', pale: '#FAF6EE', nose: '#D99C90', eye: ['#BCAA62', '#767542'], patch: ['#D98F4E', '#3B3332'] },
  blue: { name: '灰藍', base: '#8A909B', dark: '#747A86', pale: '#A2A7B0', nose: '#5F636D', eye: ['#D7A847', '#A06F24'] },
  white: { name: '白貓', base: '#F3EFE7', dark: '#E4DED2', pale: '#FCFAF5', nose: '#E0A79E', eye: ['#93B4C2', '#56798C'] },
  siamese: { name: '暹羅', base: '#E6D8C2', dark: '#57443B', pale: '#F1E8D8', nose: '#5D4740', eye: ['#86A9C6', '#48708F'], points: true },
};
export function coat(id, seed) {
  const c = COATS[id], base = rgb(c.base), dark = rgb(c.dark), pale = rgb(c.pale);
  return (q, r) => {
    const { base: at, p, n, h, hn } = q, headed = /skull|cheek|muzzle|chin/.test(at), under = step(.05, -.75, n[1]); let col = base, len = 6.8, lift = .22, wide = .56, droop, skew = 0, mess = .5;
    // 白底、圍兜和襪子
    const bib = headed ? step(-2, -8, h[1] + noise([h[2] * .4, h[0] * .3, 1], seed) * 2) * step(-6, 4, h[0]) : /neck|chest/.test(at) ? step(.15, .75, n[0]) * step(100, 84, p[1]) + step(-.2, -.7, n[1]) * step(18, 40, p[0]) : 0, sock = /paw|toe/.test(at) ? 1 : 0;
    if (c.marks) { const m = c.marks(q, seed), k = step(-.12, .42, m) * (1 - under * .55); col = paint(paint(base, pale, .12 * noise([p[0] * .4, p[1] * .4, p[2] * .4], seed)), dark, k * (id === 'ginger' ? .78 : .86)); col = paint(col, pale, clamp(under * .85 + bib + sock * (id === 'ginger' ? .9 : .35))); }
    else if (c.white) { const w = noise([p[0] * .07, p[1] * .08, p[2] * .07], seed) * 9, belly = step(62 + w * .8, 50 + w * .8, p[1]) * (/fore|meta|shin/.test(at) ? step(34, 22, p[1] + w * .4) : 1) * (/rump|thigh|tail/.test(at) ? .2 : 1), blaze = headed ? step(3.4, 1.8, Math.abs(h[2]) - Math.max(0, -h[1] - 1) * 1.1) * step(-2, 5, h[0]) : 0; col = paint(paint(base, dark, noise([p[0] * .1, p[1] * .1, 1], seed)), pale, clamp(Math.max(headed ? 0 : belly, blaze, bib > .4 ? 1 : 0, sock))); if (at === 'tail' && q.part === 'tail6') col = paint(col, pale, step(.2, .5, q.t)); }
    else if (c.patch) { const a = headed ? noise([h[0] * .07 + 9, h[1] * .09, h[2] * .11 + 4], seed) : noise([p[0] * .034, p[1] * .03, p[2] * .05 + 7], seed), b = headed ? (h[2] > 0 ? .8 : .2) : noise([p[0] * .03 + 20, p[1] * .04, p[2] * .04], seed + 3), top = headed ? step(-3, 2, h[1]) : step(50, 66, p[1]); const k = step(.47, .51, a + (at === 'tail' ? .2 : 0)) * (at === 'tail' ? 1 : top); col = paint(base, b > .5 ? c.patch[0] : c.patch[1], k * .95); if (sock || (bib > .3 && Math.abs(h[2]) < 5)) col = pale; }
    else if (c.points) { const k = at === 'tail' ? step(0, 1.6, +q.part[4] - 1 + q.t) : at === 'ear' ? 1 : headed ? step(-1, 9, h[0]) * step(9, 3, h[1]) * step(13, 8, Math.abs(h[2])) : /paw|toe|meta/.test(at) ? 1 : /fore|shin/.test(at) ? step(.1, 1, q.t) : 0; col = paint(paint(base, pale, under * .7), dark, k * .92); }
    else col = paint(paint(base, dark, .6 * noise([p[0] * .06, p[1] * .06, p[2] * .06], seed)), pale, under * .6 + (sock ? .2 : 0));
    // 毛長：臉短、胸口和肚子長
    if (at === 'skull') { len = 4; lift = .15; wide = .42; } else if (at === 'cheek') { len = 5 + step(4, -4, h[0]) * 4.5; lift = .2; wide = .44; } else if (at === 'muzzle' || at === 'chin') { len = 2.5; lift = .18; wide = .38; } else if (at === 'neck') { len = 7.8; lift = .27; } else if (/chest/.test(at)) { len = 8 + step(.2, .8, n[0]) * 3; lift = .3; } else if (at === 'tail') { len = 7.4; lift = .4; } else if (/fore|meta|shin/.test(at)) { len = 4; lift = .15; wide = .46; } else if (/paw|toe/.test(at)) { len = 2.6; lift = .13; wide = .42; } else if (at === 'ear') { len = 2.6 * (q.part.endsWith('2') ? 1 - q.t * .6 : 1); lift = .1; wide = .4; droop = 0; mess = .25; }
    if (at === 'belly' && n[1] < -.3) { len = 9.5; droop = .1; }
    if (at === 'nose') return { c: rgb(c.nose), bare: .25 }; if (at === 'tongue') return { c: TONGUE, bare: .3 };
    const o = { c: toes(q, col), len, lift, wide, droop, skew, mess };
    if (at === 'ear') { if (q.way[2] > .1) { const edge = 1 - Math.abs(q.way[1]), inside = step(.1, .5, q.way[2]) * step(.03, .3, edge); o.c = paint(paint(col, PINK, inside * .85), [1, .95, .9], inside * .1); if (inside > .5) { if (!r || r() > .16) o.len = 0; else { o.c = paint(pale, PINK, .1); o.len = 7; o.lift = .42; o.wide = .3; o.skew = -Math.sign(q.way[1] || 1) * .5; } if (!r) o.bare = .004; } } }
    if (headed) {
      const [f, u, v] = h; if (hn[0] > .1) { const e = Math.hypot((Math.abs(v) - 7.3) / 5.2, (u - 1.4 - (Math.abs(v) - 7.3) * .2) / 4.1); if (e < 1) o.len = 0; else if (e < 1.5) { o.len *= .7; if (c.marks || c.points) o.c = paint(o.c, v * v > 60 ? dark : pale, .35); } }
      if (f > 14 && Math.hypot(v / 3.2, (u + 6.2) / 2.6) < 1) o.len = 0; if (at === 'muzzle' && f > 8) o.flow = -1;
      // 鬍鬚
      if (r && at === 'muzzle' && f > 9.5 && Math.abs(v) > 4.6 && u > -9.2 && u < -4.6 && r() < .05) o.also = [{ len: 24 + r() * 14, wide: .2, lift: .98 + r() * .2, skew: (r() - .5) * 1.3, droop: .1, c: [1, .99, .96] }];
    }
    return o;
  };
}
export const FACES = ['front'];
/** 臉：眼睛、鼻子、嘴。o：{ open 眼睛張開, dark 瞳孔放大, look 看哪裡 } */
export function drawFace(id, o) {
  const c = COATS[id]; return [face('cat' + id, 17, [0, -2.5], (g) => {
    for (const s of [-1, 1]) eye(g, { x: s * 7.3, y: 1.3, w: 4.1, h: 3.05, tilt: s * .2, iris: c.eye, pupil: [lerp(.55, 2.1, o.dark ?? .4), 2.5], look: o.look, open: o.open ?? 1, rim: '#2B2220', lid: c.dark, side: s });
    // 鼻頭：圓角的倒三角，兩個鼻孔，人中，嘴角
    const n = c.nose; g.fillStyle = n; g.beginPath(); g.moveTo(-2.5, -4.9); g.quadraticCurveTo(0, -4.2, 2.5, -4.9); g.quadraticCurveTo(2.7, -5.9, .7, -7.2); g.quadraticCurveTo(0, -7.6, -.7, -7.2); g.quadraticCurveTo(-2.7, -5.9, -2.5, -4.9); g.fill(); g.strokeStyle = 'rgba(60,34,30,.55)'; g.lineWidth = .32; g.stroke();
    g.fillStyle = 'rgba(50,26,24,.75)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 1.35, -6.05, .62, .34, s * -.5, 0, 7); g.fill(); } g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(-.5, -5.05, 1.2, .3, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(58,38,34,.8)'; g.lineWidth = .42; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -7.4); g.lineTo(0, -8.9); g.moveTo(-4.3, -10.6); g.quadraticCurveTo(-1.6, -10.7, 0, -8.9); g.quadraticCurveTo(1.6, -10.7, 4.3, -10.6); g.stroke();
    g.fillStyle = 'rgba(70,50,44,.35)'; for (const s of [-1, 1]) for (const [a, b] of [[3.4, -7], [4.6, -7.4], [5.8, -7.2], [3.9, -8.3], [5.2, -8.6]]) { g.beginPath(); g.arc(s * a, b, .2, 0, 7); g.fill(); }
  })];
}
