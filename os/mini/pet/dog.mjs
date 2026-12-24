// 狗：柴犬、柯基、台灣犬、黃金獵犬。身材各自不同，姿勢共用一套再照腿長身長縮放。
import { lerp, noise, paint, rgb, clamp, step, RAD } from './math.mjs';
import { tail } from './bones.mjs';
import { eye, face, toes } from './face.mjs';

const SHAPE = {   // leg 腿長、long 身長、fat 粗細、snout 口鼻長、tail [長, 粗, 翹到幾度]
  shiba: { leg: 1.12, long: .98, fat: 1.04, snout: .86, head: 1.02, ears: 'up', tail: [64, 7.4, 1.6, 40, 330], fur: 1.05 },
  corgi: { leg: .62, long: 1.08, fat: 1.12, snout: .95, head: 1.04, ears: 'big', tail: [14, 6.4, .6, 20, 30], fur: 1.05 },
  formosan: { leg: 1.24, long: 1, fat: .9, snout: 1.06, head: .96, ears: 'up', tail: [84, 5.2, .2, 35, 150], fur: .74 },
  golden: { leg: 1.2, long: 1.1, fat: 1.1, snout: 1.06, head: 1.06, ears: 'down', tail: [92, 5.6, .5, -46, 8], fur: 1.9 },
};
export function build(g, id = 'shiba') {
  const q = SHAPE[id], L = q.leg * lerp(.72, 1, g), B = q.long * lerp(.76, 1, g), F = q.fat * lerp(.86, 1, g), S = q.snout * lerp(.72, 1, g), up = q.ears !== 'down', big = q.ears === 'big' ? 1.3 : 1;
  return {
    blend: 3.6, droop: q.fur > 1.5 ? .55 : .24, dense: { skull: 1.6, muzzle: 2, cheek: 1.6, chin: 1.6, ear: 1.7, fore: 1.1, paw: 1.4, toe: 1.4 }, id, fur: q.fur, tailTo: q.tail,
    r: { rump: [18 * F, 18 * F, .84], belly: [18 * F, 21 * F, .8], chest: [22 * F, 16.5 * F, .8], neck: [16 * F, 13.5 * F, .96], blade: [13 * F, 12 * F, .6], arm: [10.5 * F, 7.8 * F, .8], fore: [6.8 * F, 5.2 * F], paw: [5.3 * F, 6 * F, 1.12], thigh: [17 * F, 9.4 * F, .66], shin: [8.2 * F, 4.9 * F, .85], meta: [4.8 * F, 4.9 * F], toe: [5 * F, 5.8 * F, 1.12] },
    head: { k: q.head * lerp(.84, 1, g), nape: [-9, -3, 0], skull: [[-4, 2, 0], [3.5, 2, 0]], skullR: [15.4, 13.6, 1.05], muzzle: [[9, -4.4, 0], [9 + 14.5 * S, -6, 0]], muzzleR: [8.6, 5.6, 1.04], chin: [[7, -9.4, 0], [7 + 12.6 * S, -10.6, 0]], chinR: [5.2, 3.5, 1], nose: [[11 + 17.4 * S, -4, 0], [12.2 + 17.4 * S, -4.2, 0]], noseR: [2.3, 2.1, 1.3], tongue: 7, cheek: [[-1, -4, 7.6], [8, -5, 5.2]], cheekR: [8.8, 7] },
    ear: up ? { at: [-3, 11.5, 7.8], len: [8.4 * big, 7.4 * big], r: [7.2 * Math.sqrt(big), 5 * big, .4], r2: [5 * big, 1.8 * big, .42], out: q.ears === 'big' ? .36 : .28, fwd: .12, open: .42, bend: -.04, drop: 0 } : { at: [-3, 9.6, 10], len: [13, 11], r: [6, 7.6, .36], r2: [7.6, 5, .34], out: 2.05, fwd: -.3, open: 1.25, bend: .72, drop: -.1 },
    fore: { blade: [0, 6, 7], shoulder: [9, -13, 10.5], arm: 25 * L, fore: 35 * L, paw: [9.5 * Math.max(.8, L), 1], z: 9.5 },
    hind: { hip: [2, -7, 9], thigh: 31 * L, shin: 36 * L, meta: [22 * L, 1.2], toe: 9, z: 10.5 },
    tail: { at: [-14 * B, 9], len: q.tail[0] * lerp(.7, 1, g), r: [q.tail[1], q.tail[1] * .62], fat: q.tail[2] * .35 }, B, L, F, high: lerp(22, 80, Math.min(1.24, L) / 1) + (F - 1) * 10,
  };
}
const ears = (a = 0, b = 0) => ({ L: [a, b], R: [a, b] });
export function poses(k) {
  const { B, L, tailTo: [, , , t0, t1] } = k, H = k.high, x = (v) => v * B, sway = t1 > 200 ? 14 : 0, hold = tail(t0, t1, sway), low = tail(-40, -4, 30, 70), h = k.head.k;
  const sit = { hip: [x(-28), 24], mid: [x(-14), 25 + 26 * L], chest: [x(6), 26 + 52 * L], neck: [x(16), 30 + 66 * L], head: [x(16) + 14 * h, 38 + 82 * L], face: [0, -.1, 0], ears: ears(), fore: { L: [x(24), 6, -8], R: [x(23), 6, 8] }, hind: { L: [x(12), 5.8, -19, .1, .5, .9], R: [x(12), 5.8, 19, .1, .5, .9] }, tail: t1 > 200 ? hold : low };
  return {
    stand: { hip: [x(-46), H], mid: [x(-6), H], chest: [x(34), H + 1], neck: [x(52), H + 13], head: [x(52) + 22 * h, H + 32], face: [0, -.1, 0], ears: ears(), fore: { L: [x(47), 6], R: [x(41), 6] }, hind: { L: [x(-46), 5.8], R: [x(-54), 5.8] }, tail: hold },
    sit,
    lie: { hip: [x(-36), 20], mid: [x(-4), 23], chest: [x(26), 30], neck: [x(42), 44], head: [x(42) + 17 * h, 62], face: [0, -.06, 0], ears: ears(), fore: { L: [x(28) + 40 * L, 5.4, -10, -.85, -.5, .2], R: [x(24) + 40 * L, 5.4, 10, -.85, -.5, .2] }, hind: { L: [x(2), 5.4, -20, .05, .6, .9], R: [x(2), 5.4, 20, .05, .6, .9] }, tail: t1 > 200 ? hold : low },
    // 側躺著睡：下巴貼地
    sleep: { hip: [x(-36), 19], mid: [x(-4), 20], chest: [x(26), 21], neck: [x(46), 20, 3], head: [x(48) + 18 * h, 15.5 * h, 8], face: [.32, -.02, .06], ears: ears(.12, -.15), fore: { L: [x(28) + 40 * L, 5.4, -12, -.85, -.5, .2], R: [x(20) + 40 * L, 5.4, 18, -.85, -.5, .2] }, hind: { L: [x(-2), 5.4, -18, .05, .6, .9], R: [x(2), 5.4, 24, .05, .6, 1.2] }, tail: t1 > 200 ? tail(20, 250, 14) : low },
    eat: { hip: [x(-42), H - 6], mid: [x(-4), H - 12 * L], chest: [x(33), H - 24 * L], neck: [x(54), H - 34 * L], head: [x(56) + 16 * h, Math.max(26, H - 52 * L)], face: [0, -.74, 0], ears: ears(.05, 0), fore: { L: [x(52), 6, -12], R: [x(44), 6, 12] }, hind: { L: [x(-42), 5.8], R: [x(-52), 5.8] }, tail: hold },
    // 邀玩：前半身壓低、屁股翹高
    bow: { hip: [x(-40), H - 2], mid: [x(-4), H - 18 * L], chest: [x(30), 27 + 10 * L], neck: [x(47), 36 + 14 * L], head: [x(47) + 18 * h, 48 + 16 * L], face: [0, .06, 0], ears: ears(-.05, .05), jaw: .7, lick: .6, fore: { L: [x(34) + 34 * L, 5.6, -13, -.7, -.4, .3], R: [x(30) + 34 * L, 5.6, 13, -.7, -.4, .3] }, hind: { L: [x(-40), 5.8], R: [x(-48), 5.8] }, tail: hold },
    // 坐著把一隻前腳搭過來
    bat: { ...sit, head: [x(16) + 18 * h, 36 + 82 * L], face: [0, -.2, 0], fore: { L: [x(24), 6, -8], R: [x(26) + 30 * L, 30 + 34 * L, 9, -.5, -.6] } },
  };
}
const DARK = rgb('#2B2524'), TONGUE = rgb('#DB8A86'), PINK = rgb('#CFA198');
export const COATS = {
  shiba: { name: '柴犬', base: '#C68C57', back: '#A96E3C', pale: '#F5E9D6' },
  corgi: { name: '柯基', base: '#C99661', back: '#AD7540', pale: '#FAF5EA' },
  formosan: { name: '台灣犬', base: '#35302F', back: '#292524', pale: '#5A4F49' },
  golden: { name: '黃金獵犬', base: '#D8AE72', back: '#C48F4E', pale: '#F0DBB6' },
};
export function coat(id, seed, g = 1) {
  const snout = lerp(.72, 1, g);
  const c = COATS[id], base = rgb(c.base), back = rgb(c.back), pale = rgb(c.pale), fur = SHAPE[id].fur;
  return (q, r) => {
    const { base: at, p, n, h, hn } = q; if (at === 'nose') return { c: DARK, bare: .7 }; if (at === 'tongue') return { c: TONGUE, bare: .35 };
    const headed = /skull|cheek|muzzle|chin/.test(at), under = step(.1, -.7, n[1]), rough = noise([p[0] * .07, p[1] * .07, p[2] * .07], seed); let pale1 = 0, col = paint(base, back, step(.2, .95, n[1]) * .7 + (rough - .5) * .5), len = 7.2 * fur, lift = .27, wide = .54, droop, mess = .5, flow;
    if (id === 'shiba') pale1 = headed ? Math.max(step(3, -4, h[1] + Math.abs(h[2]) * -.35 + 2) * step(-6, 3, h[0]), step(12, 15, h[0]) * step(1.5, -2.5, h[1]), step(1.6, .6, Math.hypot((Math.abs(h[2]) - 4.6) / 2.2, (h[1] - 6.6) / 1.5))) : /neck|chest/.test(at) ? step(.1, .75, n[0]) + under : /belly|rump/.test(at) ? under : /fore|paw|toe|meta/.test(at) ? (at === 'paw' || at === 'toe' ? .95 : step(-.2, -.8, n[2] * q.side) * .8 + .1) : at === 'tail' ? step(-.1, -.7, q.way[1]) * .95 : /thigh|shin/.test(at) ? step(-.3, -.85, n[0]) * .7 : 0;
    if (id === 'corgi') { const w = noise([p[0] * .08, 2, p[2] * .08], seed) * 8; pale1 = headed ? Math.max(step(2.6, 1.4, Math.abs(h[2]) - Math.max(0, -h[1] - 1) * 1.3) * step(-1, 5, h[0]), step(9, 13, h[0]) * step(4, 1, h[1]), step(-5, -9, h[1])) : /neck/.test(at) ? step(74 + w, 64 + w, p[1] - n[0] * 14) : /chest/.test(at) ? step(.1, .6, n[0]) + step(.1, -.5, n[1]) : /belly|rump/.test(at) ? under : /fore|arm|paw|toe|meta|shin/.test(at) ? .98 : 0; }
    if (id === 'formosan') { pale1 = headed ? step(10, 16, h[0]) * step(-6, -9, h[1]) * .5 : /chest/.test(at) ? step(.75, .95, n[0]) * step(9, 4, Math.abs(p[2])) : 0; }
    if (id === 'golden') pale1 = headed ? step(-2, -9, h[1]) * .6 + step(9, 16, h[0]) * .35 : /chest|neck/.test(at) ? step(.1, .8, n[0]) * .8 + under * .7 : at === 'tail' ? step(.1, -.7, q.way[1]) * .9 : /thigh|arm/.test(at) ? step(-.1, -.8, n[0]) * .9 : under * .7;
    col = paint(col, pale, clamp(pale1));
    if (at === 'skull') { len = 4 * Math.min(1.3, fur); lift = .15; wide = .42; } else if (at === 'cheek') { len = (4.4 + step(4, -4, h[0]) * 4) * Math.min(1.3, fur); lift = .24; wide = .44; } else if (at === 'muzzle' || at === 'chin') { len = 2.3; lift = .14; wide = .38; mess = .3; } else if (at === 'neck') { len = 8.4 * fur; lift = .32; } else if (at === 'chest') { len = (8 + step(.2, .8, n[0]) * 2) * fur; lift = .32; } else if (at === 'tail') { len = (id === 'golden' ? 11 : 8) * fur; lift = id === 'formosan' ? .3 : .55; if (id === 'golden' && q.way[1] < 0) { len *= 1.3; droop = .9; } } else if (/fore|meta|shin/.test(at)) { len = 3.8 * (id === 'golden' && n[0] < -.35 && at === 'fore' ? 3.4 : 1); lift = len > 6 ? .4 : .14; wide = .46; } else if (/paw|toe/.test(at)) { len = 2.6; lift = .12; wide = .42; } else if (at === 'ear') { len = id === 'golden' ? 7 : 2.6 * (q.part.endsWith('2') ? 1 - q.t * .5 : 1); lift = id === 'golden' ? .2 : .1; wide = .4; droop = 0; mess = .25; }
    if (/thigh|arm/.test(at)) { len = 6.6 * fur; if (n[0] < -.3) { len *= 1.3; lift = .4; } } if (at === 'belly' && n[1] < -.4) len *= 1.15;
    const o = { c: toes(q, col), len, lift, wide, droop, mess, flow };
    if (at === 'ear' && SHAPE[id].ears !== 'down' && q.way[2] > .1) { const edge = 1 - Math.abs(q.way[1]), inside = step(.1, .5, q.way[2]) * step(.03, .3, edge), skin = id === 'formosan' ? paint(PINK, '#4A3C3A', .55) : PINK; o.c = paint(col, skin, inside * .85); if (inside > .5) { if (!r || r() > .22) o.len = 0; else { o.c = id === 'formosan' ? pale : paint(pale, PINK, .15); o.len = 6; o.lift = .4; o.wide = .32; o.mess = .8; } } }
    if (headed) { const [f, u, v] = h; if (hn[0] > .1) { const e = Math.hypot((Math.abs(v) - 6.1) / 3.9, (u - 2.6) / 3.1); if (e < 1) o.len = 0; else if (e < 1.5) o.c = paint(o.c, DARK, .3); } if (f > 9 + 17.6 * SHAPE[id].snout * snout && Math.hypot(v / 3.4, (u + 4.2) / 3) < 1.15) o.len = 0; if (r && at === 'muzzle' && f > 12 && u < -5 && u > -9 && r() < .012) o.also = [{ len: 13 + r() * 6, wide: .16, lift: .9, skew: (r() - .5) * 1.2, droop: .1, c: id === 'formosan' ? [.75, .72, .7] : [.35, .3, .28] }]; }
    return o;
  };
}
/** 正面一張（眼睛、鼻子），兩側各一張（嘴角的線） */
export const FACES = ['front', 'left', 'right'];
export function drawFace(id, o) {
  const c = COATS[id], tip = 12 + 17.6 * SHAPE[id].snout * (o.snout ?? 1);
  const front = face('dog' + id, 17, [0, -2.5], (g) => {
    for (const s of [-1, 1]) eye(g, { x: s * 6.1, y: 2.6, w: 3.05, h: 2.4, tilt: s * .1, iris: id === 'formosan' ? ['#8A5A32', '#4B2E1B'] : ['#7A4E2E', '#3A241A'], pupil: [lerp(.9, 1.35, o.dark ?? .4), lerp(.95, 1.35, o.dark ?? .4)], look: o.look, open: o.open ?? 1, rim: '#1F1918', lid: c.back, side: s, round: .5 });
    g.fillStyle = 'rgba(12,8,10,.9)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 1.7, -4.2, .85, .55, s * -.4, 0, 7); g.fill(); g.beginPath(); g.moveTo(s * 2.3, -4.6); g.quadraticCurveTo(s * 3.2, -5.2, s * 3, -6); g.lineWidth = .3; g.strokeStyle = 'rgba(12,8,10,.7)'; g.stroke(); }
    g.strokeStyle = 'rgba(20,14,14,.8)'; g.lineWidth = .4; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -5.2); g.lineTo(0, -8.4); g.moveTo(-3.6, -10.4); g.quadraticCurveTo(-1.2, -9.7, 0, -8.4); g.quadraticCurveTo(1.2, -9.7, 3.6, -10.4); g.stroke();
  });
  const sideOf = (s) => face('dog' + id + s, 17, [12, -2.5], (g) => { g.strokeStyle = 'rgba(24,16,16,.75)'; g.lineWidth = .5; g.lineCap = 'round'; g.beginPath(); g.moveTo(tip - 4, -9.4); g.quadraticCurveTo(tip - 9, -10.4, 12.4, -9.4); g.quadraticCurveTo(9.6, -8.9, 8, -8.2); g.stroke(); });
  return [front, sideOf(-1), sideOf(1)];
}
