// 兔子：背拱、後腿有力、腳掌很長。平常就是蹲著，毛色照蹲著的樣子排。
import { lerp, noise, paint, rgb, clamp, step, RAD } from './math.mjs';
import { tail } from './bones.mjs';
import { bead, face, toes } from './face.mjs';

export function build(g, id) {
  const B = lerp(.72, 1, g), F = lerp(.76, 1, g), h = lerp(.82, 1, g), e = lerp(.62, 1, g), lop = id === 'lop';
  return {
    blend: 4, droop: .2, dense: { skull: 1.7, muzzle: 2, cheek: 1.7, chin: 1.6, ear: 1.9, fore: 1.3, paw: 1.6, toe: 1.5, meta: 1.4 },
    r: { rump: [23 * F, 22 * F, .9], belly: [21.5 * F, 18 * F, .88], chest: [17.5 * F, 13.8 * F, .9], neck: [13.6 * F, 12.8 * F, 1], blade: [11 * F, 9 * F, .7], arm: [8.4 * F, 6 * F, .85], fore: [5.4 * F, 4.2 * F], paw: [4.2 * F, 4.6 * F, 1.05], thigh: [18 * F, 11 * F, .62], shin: [9 * F, 5.6 * F, .8], meta: [4.7 * F, 4.9 * F, 1.05], toe: [4.8 * F, 5 * F, 1.05] },
    head: { k: h, nape: [-7, -3, 0], skull: [[-4, 1, 0], [4, 0, 0]], skullR: [13.2, 12, .96], muzzle: [[8, -3.4, 0], [14.4, -4.8, 0]], muzzleR: [8.6, 6.3, .98], chin: [[6, -8, 0], [12, -9, 0]], chinR: [5, 3.6], nose: [[18.6, -3, 0], [19.2, -3.3, 0]], noseR: [2, 1.8, 1.25], tongue: 3, cheek: [[-2, -4, 5.4], [6, -4.6, 5]], cheekR: [8.8, 7.8] },
    ear: lop ? { at: [-4.5, 9.4, 8.4], len: [13 * e, 19 * e], r: [5.6, 7.2, .4], r2: [7.2, 5, .34], out: 1.86, fwd: -.05, open: -1.35, bend: 1.05, drop: 0 } : { at: [-5.5, 9.6, 4.4], len: [17 * e, 15 * e], r: [4.8, 6, .44], r2: [6, 2.3, .42], out: .14, fwd: -.3, open: .62, bend: .02, drop: -.06 },
    fore: { blade: [0, 3, 6], shoulder: [6, -8, 7.6], arm: 14 * B, fore: 16 * B, paw: [6, .95], z: 5.6 },
    hind: { hip: [4, -4, 10], thigh: 22 * B, shin: 25 * B, meta: [20 * B, .05], toe: 8, z: 12.5 },
    tail: { at: [-19 * F, 5], len: 8.4, r: [5.6, 4.8], fat: .4 }, B, F, h, lop,
  };
}
const ears = (a, b = 0) => ({ L: [a, b], R: [a, b] });
export function poses(k) {
  const { B, F, h, lop } = k, x = (v) => v * B, y = (v) => v * F, scut = tail(38, 62), flat = (z) => [x(14), 4.8, z], back = lop ? ears(0, -.1) : ears(.02, -.78), still = ears(0);
  const crouch = { hip: [x(-22), y(25)], mid: [x(-2), y(30)], chest: [x(19), y(25)], neck: [x(29), y(31)], head: [x(29) + 13 * h, y(31) + 13 * h], face: [0, -.14, 0], ears: still, fore: { L: [x(31), 4.6], R: [x(29), 4.6] }, hind: { L: flat(-12.5), R: flat(12.5) }, tail: scut };
  const up = { hip: [x(-14), y(24)], mid: [x(-8), y(44)], chest: [x(-1), y(63)], neck: [x(3), y(75)], head: [x(3) + 9 * h, y(75) + 14 * h], face: [0, -.02, 0], ears: ears(0, .12), fore: { L: [x(20), y(50), -5.5, -1.7, -.6], R: [x(20), y(51), 5.5, -1.7, -.6] }, hind: { L: flat(-13), R: flat(13) }, tail: scut };
  return {
    stand: crouch, sit: crouch,
    // 肚子貼地，後腿往後伸直
    lie: { hip: [x(-24), y(17.5)], mid: [x(0), y(18.5)], chest: [x(22), y(19)], neck: [x(33), y(27)], head: [x(33) + 13 * h, y(27) + 12 * h], face: [0, -.1, 0], ears: ears(.08, -.2), fore: { L: [x(44), 4.6, -7, -.8, -.4], R: [x(41), 4.6, 7, -.8, -.4] }, hind: { L: [x(-52), 5, -13, .05, -.2, .6, Math.PI * .96], R: [x(-55), 5, 14, .05, -.2, .6, Math.PI * 1.04] }, tail: tail(20, 50) },
    sleep: { ...crouch, hip: [x(-21), y(24)], mid: [x(-1), y(27)], chest: [x(18), y(21)], neck: [x(27), y(22)], head: [x(27) + 12 * h, y(16) + 5 * h], face: [0, -.2, 0], ears: back, fore: { L: [x(33), 4.6, -5, -.8], R: [x(33), 4.6, 5, -.8] } },
    eat: { ...crouch, mid: [x(-2), y(30)], chest: [x(20), y(22)], neck: [x(31), y(22)], head: [x(31) + 13 * h, y(20) + 3 * h], face: [0, -.42, 0], ears: ears(.04, -.18) },
    up, wash: { ...up, head: [x(3) + 9 * h, y(75) + 12 * h], face: [0, -.42, 0], ears: ears(.06, -.1), fore: { L: [x(4) + 23 * h, y(75) + 3 * h, -5.2, -2, -.7, .7], R: [x(4) + 23 * h, y(75) + 3 * h, 5.2, -2, -.7, .7] } },
    // 用鼻子去頂球
    bat: { ...crouch, chest: [x(21), y(23)], neck: [x(33), y(25)], head: [x(33) + 14 * h, y(25) + 6 * h], face: [0, -.24, 0], ears: ears(.02, .1), fore: { L: [x(36), 4.6], R: [x(33), 4.6] } },
  };
}
/** 跳一步：後腳一起蹬、前腳先著地。t 0–1 */
export function hop(k, t, base) {
  const p = structuredClone(base), up = Math.sin(Math.PI * clamp((t - .18) / .62)), push = step(0, .22, t) * step(.5, .3, t), land = step(.55, .8, t) * step(1, .86, t), h = 13 * k.F; for (const n of ['hip', 'mid', 'chest', 'neck', 'head']) p[n][1] += up * h; p.hip[1] += push * 5; p.chest[1] -= land * 6; p.neck[1] -= land * 6; p.head[1] -= land * 5; p.chest[1] += push * 7; p.neck[1] += push * 8; p.head[1] += push * 8;
  for (const n of ['L', 'R']) { const f = p.fore[n], r = p.hind[n]; f[0] += 13 * k.B * land + 5 * push; f[1] += up * (h + 5); f[3] = -.7 * up; r[0] += lerp(0, -26 * k.B, push) + 9 * k.B * land * up; r[1] += up * (h * .8); r[3] = .05 + push * .75; } return p;
}
const PINK = rgb('#DBA59C'), WHITE = rgb('#FAF7F0'), TONGUE = rgb('#D98C88');
export const COATS = {
  wild: { name: '野兔色', base: '#A5896A', back: '#6F5A45', pale: '#EADDC7', eye: '#2A1914', glow: '#4E3222' },
  dutch: { name: '荷蘭兔', base: '#3B3533', back: '#2C2827', pale: '#FAF7F0', eye: '#241612', glow: '#462E22' },
  white: { name: '白兔', base: '#F6F2EA', back: '#ECE5D9', pale: '#FFFDF8', eye: '#33201B', glow: '#6A4532' },
  lop: { name: '垂耳兔', base: '#B9A591', back: '#9C8874', pale: '#EEE4D6', eye: '#2A1A15', glow: '#4F3424' },
};
export function coat(id, seed) {
  const c = COATS[id], base = rgb(c.base), back = rgb(c.back), pale = rgb(c.pale);
  return (q, r) => {
    const { base: at, p, n, h, hn } = q; if (at === 'nose') return { c: id === 'dutch' ? rgb('#B98A82') : PINK, bare: .12 }; if (at === 'tongue') return { c: TONGUE, bare: .3 };
    const headed = /skull|cheek|muzzle|chin/.test(at), under = step(.05, -.7, n[1]), speck = noise([p[0] * .5, p[1] * .5, p[2] * .5], seed), broad = noise([p[0] * .07, p[1] * .07, p[2] * .07], seed); let len = 7.6, lift = .32, wide = .5, mess = .6, droop, col;
    if (id === 'wild') { col = paint(paint(base, back, step(.3, .8, speck) * .7 + step(.4, 1, n[1]) * .3), pale, under * .9); if (at === 'neck' && q.way[1] > .3) col = paint(col, '#B98352', .6); if (headed) col = paint(col, pale, Math.max(step(-7, -10, h[1]), step(1.5, 1, Math.abs(Math.hypot((h[0] - 5) / 5, (h[1] - 2.4) / 4.4) * 4 - 4.4)) * .6)); if (/paw|toe/.test(at)) col = paint(col, pale, .3); }
    else if (id === 'dutch') { const w = noise([p[0] * .1, p[1] * .1, p[2] * .1], seed) * 6; let white = headed ? Math.max(step(3.6, 2.2, Math.abs(h[2]) - Math.max(0, h[0] - 6) * .9 + Math.max(0, h[1]) * .16) * step(-6, 0, h[0]), step(9, 13, h[0])) : /neck|chest|blade|arm|fore|paw/.test(at) ? 1 : /belly/.test(at) ? step(-2 + w, 3 + w, p[0]) : /toe|meta/.test(at) ? 1 : 0; if (at === 'neck') white = 1; col = paint(paint(base, back, broad), pale, white); }
    else { col = paint(paint(base, back, broad * .7 + step(.3, 1, n[1]) * .25), pale, under * .75); if (id === 'lop' && headed) col = paint(col, pale, step(-6, -10, h[1]) * .8); }
    if (at === 'skull') { len = 4.4; lift = .2; wide = .42; } else if (at === 'cheek') { len = 5.2; lift = .28; wide = .44; } else if (at === 'muzzle' || at === 'chin') { len = 2.9; lift = .24; wide = .4; } else if (/fore|meta/.test(at)) { len = 3.8; lift = .2; wide = .46; } else if (/paw|toe/.test(at)) { len = 3; lift = .16; wide = .44; } else if (at === 'tail') { len = 7.5; lift = .85; col = paint(col, WHITE, q.way[1] < .2 ? .95 : .2); } else if (at === 'ear') { len = 2.6; lift = .12; wide = .4; droop = 0; mess = .3; if (id === 'wild') col = paint(col, back, q.part.endsWith('2') ? step(.5, .95, q.t) * .8 : 0); }
    if (/rump|thigh|belly/.test(at)) len = 8.6;
    const o = { c: toes(q, col), len, lift, wide, droop, mess };
    if (at === 'ear' && q.way[2] > .1) { const edge = 1 - Math.abs(q.way[1]), inside = step(.15, .55, q.way[2]) * step(.03, .3, edge); o.c = paint(col, PINK, inside * .8); if (inside > .5) o.len = !r || r() > .3 ? 0 : 2.4; }
    if (headed) { const [f, u, v] = h, e = Math.hypot((f - 5.2) / 4.4, (u - 2.6) / 4); if (Math.abs(hn[2]) > .4 && e < 1) o.len = 0; else if (e < 1.35 && Math.abs(hn[2]) > .3) { o.len *= .7; o.c = paint(o.c, id === 'dutch' ? base : pale, .5); } if (f > 16.6 && Math.hypot(v / 2.6, (u + 3.4) / 2.2) < 1) o.len = 0; if (r && at === 'muzzle' && f > 9 && u < -2 && u > -8 && Math.abs(v) > 3 && r() < .045) o.also = [{ len: 19 + r() * 11, wide: .15, lift: .9, skew: (r() - .5) * 1.4, droop: .1, c: id === 'dutch' ? WHITE : [.98, .96, .92] }]; }
    return o;
  };
}
export const FACES = ['front', 'left', 'right'];
export function drawFace(id, o) {
  const c = COATS[id], front = face('rabbit' + id, 14, [0, -4], (g) => { g.strokeStyle = 'rgba(96,56,52,.75)'; g.lineWidth = .42; g.lineCap = 'round'; g.beginPath(); g.moveTo(-1.9, -2.1); g.quadraticCurveTo(0, -3.4, 1.9, -2.1); g.moveTo(-1.5, -4.1); g.quadraticCurveTo(-.4, -4.4, 0, -5); g.quadraticCurveTo(.4, -4.4, 1.5, -4.1); g.moveTo(0, -5); g.lineTo(0, -8.1); g.moveTo(-1.8, -9); g.quadraticCurveTo(-.7, -8.9, 0, -8.1); g.quadraticCurveTo(.7, -8.9, 1.8, -9); g.stroke(); });
  const sideOf = (s) => face('rabbit' + id + s, 10, [5, 2], (g) => bead(g, { x: 5.2, y: 2.6, r: 3.1, color: c.eye, glow: c.glow, open: o.open ?? 1, ring: id === 'wild' || id === 'lop' ? 'rgba(238,226,206,.55)' : 'rgba(40,26,22,.5)', side: s, wide: 1.1 }));
  return [front, sideOf(-1), sideOf(1)];
}
