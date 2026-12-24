// 倉鼠：一團毛，手腳很小，眼睛像黑珠子。長度的單位跟貓不一樣，畫面會自己放大。
import { lerp, noise, paint, rgb, step } from './math.mjs';
import { tail } from './bones.mjs';
import { bead, face } from './face.mjs';

export function build(g) {
  const F = lerp(.76, 1, g), h = lerp(.84, 1, g);
  return {
    blend: 3.6, droop: .16, dense: { skull: 1.5, muzzle: 1.8, cheek: 1.4, chin: 1.5, ear: 1.8, paw: 1.4, toe: 1.4 },
    r: { rump: [16.5 * F, 17.5 * F, 1], belly: [18.4 * F, 16.8 * F, 1], chest: [16 * F, 14 * F, 1], neck: [13.6 * F, 12.8 * F, 1.02], blade: [8 * F, 6 * F, .8], arm: [5.2 * F, 3.6 * F], fore: [3.1 * F, 2.2 * F], paw: [1.5 * F, 1.6 * F, 1.2], thigh: [10 * F, 6.6 * F, .7], shin: [5 * F, 3 * F], meta: [2.7 * F, 2.8 * F, 1.1], toe: [2.7 * F, 2.9 * F, 1.2] },
    head: { k: h, nape: [-6, -1, 0], skull: [[-4, 0, 0], [3, 0, 0]], skullR: [12.6, 11.2, 1.04], muzzle: [[6.5, -2.6, 0], [13.2, -3.8, 0]], muzzleR: [7.8, 4.6, 1], chin: [[4, -6, 0], [10.4, -7, 0]], chinR: [5, 3], nose: [[16.6, -3.1, 0], [17, -3.3, 0]], noseR: [1.7, 1.5, 1.15], tongue: 2, cheek: [[-3, -4.6, 6.4], [4.4, -4, 5.6]], cheekR: [9.2, 7.2] },
    ear: { at: [-4.6, 8.6, 6.8], len: [4.6, 3.6], r: [3.2, 4.4, .28], r2: [4.4, 3, .28], out: .52, fwd: -.05, open: .72, bend: -.02, drop: 0 },
    fore: { blade: [0, 0, 7], shoulder: [4, -7, 8], arm: 9 * F, fore: 11 * F, paw: [3.6, .7], z: 6 }, hind: { hip: [2, -5, 8], thigh: 11 * F, shin: 12 * F, meta: [8.5 * F, .05], toe: 4.4, z: 9.5 }, tail: { at: [-15 * F, -4], len: 5, r: [1.1, .6] }, F, h,
  };
}
const ears = (a, b = 0) => ({ L: [a, b], R: [a, b] });
export function poses(k) {
  const { F, h } = k, v = (a) => a * F, stub = tail(6, 12), still = ears(0), foot = (z) => [v(3), 2.8, z];
  const crouch = { hip: [v(-15), v(16.5)], mid: [v(-1), v(19.5)], chest: [v(12), v(16.8)], neck: [v(18), v(17.2)], head: [v(18) + 9 * h, v(17.5) + 2.4 * h], face: [0, -.1, 0], ears: still, fore: { L: [v(23), 2.5], R: [v(21), 2.5] }, hind: { L: foot(-9.5), R: foot(9.5) }, tail: stub };
  const up = { hip: [v(-7), v(16)], mid: [v(-3), v(26)], chest: [v(2), v(36)], neck: [v(5), v(41)], head: [v(5) + 6 * h, v(41) + 7 * h], face: [0, -.16, 0], ears: still, fore: { L: [v(24.5), v(31), -4, -.9, -.8, .9], R: [v(24.5), v(31), 4, -.9, -.8, .9] }, hind: { L: [v(8), 2.8, -9.5], R: [v(8), 2.8, 9.5] }, tail: stub };
  return {
    stand: crouch, sit: crouch, lie: { ...crouch, hip: [v(-15), v(14)], mid: [v(-1), v(15)], chest: [v(12), v(13.6)], neck: [v(18), v(13.8)], head: [v(18) + 9 * h, v(13) + 1.4 * h] },
    sleep: { hip: [v(-13), v(16)], mid: [v(-3), v(18), v(-6)], chest: [v(9), v(16.5), v(-3)], neck: [v(14), v(15), v(3)], head: [v(13), v(8) + 5.5 * h, v(11)], turn: [-.5, .7], face: [1.1, -.42, .1], ears: ears(.2, -.4), fore: { L: [v(4), 2.6, v(14), -.4], R: [v(2), 2.6, v(18), -.4] }, hind: { L: [v(-4), 2.8, v(8)], R: [v(-5), 2.8, v(18)] }, tail: stub },
    up, eat: { ...up, head: [v(5) + 7 * h, v(41) + 6 * h], face: [0, -.2, 0], fore: { L: [v(5) + 23.5 * h, v(38), -2.6, -1.1, -.8, 1], R: [v(5) + 23.5 * h, v(38), 2.6, -1.1, -.8, 1] } },
    wash: { ...up, head: [v(5) + 6.5 * h, v(41) + 5.4 * h], face: [0, -.5, 0], fore: { L: [v(5) + 20 * h, v(43), -5.4, -1.7, -.6, 1.2], R: [v(5) + 20 * h, v(43), 5.4, -1.7, -.6, 1.2] } },
    bat: { ...crouch, head: [v(20) + 9 * h, v(17) + 1.6 * h], fore: { L: [v(27), 2.6], R: [v(25), 2.6] } },
  };
}
const PINK = rgb('#E0ABA0'), WHITE = rgb('#FBF8F1'), TONGUE = rgb('#D98C88');
export const COATS = {
  golden: { name: '黃金鼠', base: '#C1905F', back: '#9A6940', pale: '#FAF5EA', ear: '#B18D7C' },
  striped: { name: '三線鼠', base: '#8F8880', back: '#5F5954', pale: '#F5F1E9', ear: '#A0928B' },
  pudding: { name: '布丁鼠', base: '#E6C48F', back: '#D6A968', pale: '#FCF7EB', ear: '#D8AE94' },
  silver: { name: '銀狐', base: '#EDE8E0', back: '#C9C2BA', pale: '#FFFCF6', ear: '#B5A7A0' },
};
export function coat(id, seed) {
  const c = COATS[id], base = rgb(c.base), back = rgb(c.back), pale = rgb(c.pale);
  return (q, r) => {
    const { base: at, p, n, h, hn } = q; if (at === 'nose') return { c: PINK, bare: .1 }; if (at === 'tongue') return { c: TONGUE, bare: .3 }; if (/^(paw|toe|tail)$/.test(at)) return { c: PINK, bare: .06 };
    const headed = /skull|cheek|muzzle|chin/.test(at), w = noise([p[0] * .14, p[1] * .1, p[2] * .14], seed) * 5, speck = noise([p[0] * .6, p[1] * .6, p[2] * .6], seed), spine = Math.abs(p[2]) + noise([p[0] * .2, 1, 1], seed) * 1.2; let col, len = 6, lift = .4, wide = .44, mess = .7, droop;
    const low = headed ? step(-3, -6, h[1] + Math.max(0, 4 - h[0]) * .3) : step(13 + w * .7, 9 + w * .7, p[1]);
    if (id === 'golden') { col = paint(paint(base, back, step(.3, .85, speck) * .4 + step(.55, 1, n[1]) * .55), pale, low); if (headed) { col = paint(col, pale, Math.max(step(11, 14, h[0]), step(-2.4, -4, h[1]) * step(-3, 1, h[0]))); if (at === 'cheek' && h[0] < -4 && h[1] < 1) col = paint(col, back, .75); } }
    else if (id === 'striped') { col = paint(paint(base, back, step(.35, .9, speck) * .45), pale, low); if (n[1] > .4 && spine < 2.6 && !/muzzle|chin/.test(at)) col = rgb('#3E3936'); if (headed) col = paint(col, pale, step(10, 13, h[0])); }
    else col = paint(paint(base, back, step(.5, 1, n[1]) * (id === 'silver' ? .55 : .5) * (spine < 6 || id !== 'silver' ? 1 : .4) + speck * .2), pale, low);
    if (at === 'skull' || at === 'cheek') { len = 4; lift = .28; wide = .4; } else if (at === 'muzzle' || at === 'chin') { len = 2.2; lift = .22; wide = .34; } else if (at === 'neck') { len = 4; lift = .3; } else if (/fore|meta|shin/.test(at)) { len = 2.6; lift = .24; wide = .36; } else if (at === 'ear') { len = 1.2; lift = .1; wide = .3; droop = 0; col = rgb(c.ear); if (q.way[2] > .2) col = paint(col, PINK, .6); if (r && r() > .4) len = 0; }
    const o = { c: col, len, lift, wide, droop, mess }; if (at === 'ear' && !r) o.bare = .03;
    if (headed) { const [f, u, v] = h, e = Math.hypot((f - 6.8) / 4.4, (u - 2.6) / 4); if (Math.abs(hn[2]) > .3 && e < 1) o.len = 0; else if (e < 1.7 && f > 5) o.len *= .5; if (f > 15 && Math.hypot(v / 2, (u + 3.2) / 1.7) < 1) o.len = 0; if (r && at === 'muzzle' && f > 8 && Math.abs(v) > 2 && r() < .06) o.also = [{ len: 11 + r() * 7, wide: .1, lift: .85, skew: (r() - .5) * 1.5, droop: .1, c: WHITE }]; }
    return o;
  };
}
export const FACES = ['front', 'left', 'right'];
export function drawFace(id, o) {
  const front = face('hamster' + id, 11, [0, -4], (g) => { g.strokeStyle = 'rgba(104,60,54,.8)'; g.lineWidth = .32; g.lineCap = 'round'; g.beginPath(); g.moveTo(-1, -3.8); g.quadraticCurveTo(-.2, -4, 0, -4.6); g.quadraticCurveTo(.2, -4, 1, -3.8); g.moveTo(0, -4.6); g.lineTo(0, -6.3); g.moveTo(-1.4, -7); g.quadraticCurveTo(-.5, -7, 0, -6.3); g.quadraticCurveTo(.5, -7, 1.4, -7); g.stroke(); });
  const sideOf = (s) => face('hamster' + id + s, 9, [6, 2], (g) => bead(g, { x: 6, y: 2.6, r: 2.9, color: '#171112', glow: '#4A3630', open: o.open ?? 1, ring: 'rgba(60,40,34,.4)', side: s, wide: 1.06 }));
  return [front, sideOf(-1), sideOf(1)];
}
