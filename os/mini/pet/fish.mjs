// 魚：金魚和鬥魚。身體側扁，游的時候從頭到尾一道一道擺；鰭是一根一根的鰭條撐開的。
import { add, sub, mul, dot, unit, lerp, noise, paint, rgb, step, clamp } from './math.mjs';
import { bead, face } from './face.mjs';

export const PARTS = ['skull', 'gill', 'body', 'loin', 'root', 'mouth', 'tailU', 'tailD', 'tailM', 'back', 'back2', 'bellyL', 'bellyR', 'finL', 'finR', 'anal'];
const NO = Object.fromEntries(PARTS.map((n, i) => [n, i])), KNOTS = [['skull', 'gill'], ['gill', 'body'], ['body', 'loin'], ['loin', 'root'], ['skull', 'mouth'], ['skull', 'body'], ['gill', 'loin'], ['body', 'root'], ['root', 'tailU'], ['root', 'tailD'], ['root', 'tailM'], ['back', 'back2']];
export const MASKS = (() => { const w = new Uint32Array(PARTS.length * 2), put = (a, b) => { const i = NO[a], j = NO[b]; w[i * 2 + (j >> 5)] |= 1 << (j & 31); w[j * 2 + (i >> 5)] |= 1 << (i & 31); }; PARTS.forEach((n) => put(n, n)); KNOTS.forEach(([a, b]) => put(a, b)); return w; })();
const SHAPE = { red: { deep: 1, fin: 1 }, sakura: { deep: 1.06, fin: 1.12 }, black: { deep: 1.1, fin: 1.2 }, betta: { deep: .62, fin: 1.45, sail: 1 }, bettared: { deep: .62, fin: 1.45, sail: 1 } };
export function build(g, id = 'red') { const q = SHAPE[id], F = lerp(.7, 1, g); return { blend: 3, blunt: .55, droop: 0, solve, id, F, deep: q.deep * lerp(.88, 1, g), fin: q.fin * lerp(.7, 1, g), sail: q.sail || 0, head: { k: 1 }, dense: { tailU: 3, tailD: 3, tailM: 3, back: 3.4, back2: 3.4, belly: 3, fin: 3.4, anal: 3.6, skull: .9, gill: .9 } }; }
/** p：at 位置、yaw 游的方向、pitch 頭上頭下、beat 擺尾的相位、sway 擺多大、turn 身體彎、open 嘴、flare 鰭張多開 */
export function solve(k, p) {
  const F = k.F, N = PARTS.length, out = { A: new Float32Array(N * 4), B: new Float32Array(N * 4), S: new Float32Array(N * 4) }, J = (out.J = {}), O = p.at || [0, 0, 0], cy = Math.cos(p.yaw || 0), sy = Math.sin(p.yaw || 0), cp = Math.cos(p.pitch || 0), sp = Math.sin(p.pitch || 0), f = [cy * cp, sp, sy * cp], u = [-cy * sp, cp, -sy * sp], s = [-sy, 0, cy], D = k.deep;
  const bend = (x) => { const w = clamp((18 - x) / 62); return Math.sin((p.beat || 0) - (18 - x) * .052) * (p.sway ?? .6) * 15 * w * w + (p.turn || 0) * w * w * 26; }, at = (x, y = 0, z = 0) => add(add(add(O, f, x * F), u, y * F), s, (z + bend(x)) * F);
  const put = (n, a, b, ra, rb, flat = 1, side = s) => { const i = NO[n] * 4; out.A.set([...a, ra * F], i); out.B.set([...b, rb * F], i); out.S.set([...unit(side), 1 / flat], i); }, away = (x) => { const a = at(x + 1), b = at(x - 1), d = unit(sub(a, b)); return unit(sub(s, mul(d, dot(s, d)))); };
  J.f = f; J.u = u; J.s = s; J.head = at(22, -.6); J.at = (x, y, z) => add(add(add(J.head, f, x * F), u, y * F), s, z * F); J.mouth = at(35, -2);
  put('skull', at(27, -1.4), at(18, .2), 6.6 * Math.sqrt(D), 11 * D, .66); put('gill', at(18, .2), at(6, .8), 11 * D, 15 * D, .62); put('body', at(6, .8), at(-8, .6), 15 * D, 14 * D, .58, away(0)); put('loin', at(-8, .6), at(-22, .8), 14 * D, 7.6 * D, .54, away(-14)); put('root', at(-22, .8), at(-31, 1.2), 7.6 * D, 5 * Math.sqrt(D), .5, away(-26)); const gape = p.open || 0; put('mouth', at(31, -1.8), at(34 + gape * 1.6, -2 - gape), 3.4, 2.1 + gape * .5, .9);
  // 鰭：薄薄一片，張開的角度跟著水流擺
  const fl = p.flare ?? .7, w = k.fin, tl = 26 * w, e = p.beat || 0, r0 = at(-31, 1.2), dir = (up, lag, out2 = 0) => { const a = at(-34), b = at(-46 - lag * 10), v = unit(sub(b, a)); return unit(add(add(v, u, up), s, out2 + Math.sin(e - 3.4 - lag) * .26 * (p.sway ?? .6))); };
  put('tailU', r0, add(r0, dir(.62 * fl + .1, .4, k.sail ? 0 : -.2), tl), 2.4, 7 * w * fl + 1, .16, away(-34)); put('tailD', r0, add(r0, dir(-.72 * fl - .1 - k.sail * .1, .7, k.sail ? 0 : .22), tl), 2.4, 7 * w * fl + 1, .16, away(-34)); put('tailM', r0, add(r0, dir(-.04, 1), tl * (k.sail ? 1.04 : .72)), 2.2, 7.4 * w * fl, .14, away(-34));
  const h = 12 * w * (.5 + fl * .5) * (k.sail ? .8 : 1); put('back', at(9, 13.6 * D), at(-3, 13.4 * D + h * .72), 2.6, 5.2 * w * .8, .16); put('back2', at(-3, 12.6 * D), at(-16 - k.sail * 10, 8 * D + h * .72), 3.2, 4.8 * w * .8, .16, away(-8));
  for (const [n, z] of [['L', -1], ['R', 1]]) { const fan = Math.sin(e * .8 + z) * .35, b = at(11, -5.4 * D, 7.2 * D * z), t = add(add(add(b, f, -9 * Math.sqrt(w)), u, -4.6 + fan * 5), s, z * (7 + fan * 3)); put('fin' + n, b, t, 1.7, 4.2 * Math.sqrt(w), .18, unit(add(u, s, -z * .7))); const c = at(3, -12.6 * D, 3.4 * z); put('belly' + n, c, add(add(add(c, f, -8 * w), u, -9.4 * w), s, z * 3), 1.9, k.sail ? 1.6 : 3.8 * w, .2); }
  put('anal', at(-12, -10.6 * D), at(-24 - k.sail * 6, -13 * D - 8 * w * (.6 + fl * .4)), 2.6, 4.8 * w, .16, away(-16)); J.mid = at(0); return out;
}
export function poses() { const stand = { at: [0, 0, 0], beat: 0, sway: .3, flare: .75 }; return { stand, sit: stand, lie: stand, sleep: { ...stand, sway: .08, flare: .4 }, eat: { ...stand, pitch: .5, open: 1 }, bat: { ...stand, flare: 1 }, wash: stand }; }
export const COATS = {
  red: { name: '金魚', kind: '紅', top: '#D5552F', side: '#E98A45', belly: '#F6D9A9', fin: '#E67A48', tip: '#F9DDBB', scale: '#F3B26A' },
  sakura: { name: '金魚', kind: '紅白', top: '#D9583B', side: '#F2EADF', belly: '#FBF6EE', fin: '#F1D9CB', tip: '#FDF7F0', scale: '#FFFFFF', patch: true },
  black: { name: '金魚', kind: '墨黑', top: '#2B2A30', side: '#403E45', belly: '#6E6560', fin: '#38363E', tip: '#5B5862', scale: '#6B6974' },
  betta: { name: '鬥魚', kind: '藍', top: '#1F3264', side: '#2C5EA0', belly: '#3B7BB0', fin: '#2D5FB2', tip: '#7FB2D8', scale: '#6FC0D4' },
  bettared: { name: '鬥魚', kind: '紅', top: '#5C1C28', side: '#A02C35', belly: '#B94A42', fin: '#B52F3B', tip: '#DE7866', scale: '#D9785E' },
};
export function coat(id, seed) {
  const c = Object.fromEntries(Object.entries(COATS[id]).map(([k, v]) => [k, typeof v === 'string' && v[0] === '#' ? rgb(v) : v]));
  return (q, r) => {
    const { base: at, p, n } = q, wob = r ? r() : .5; if (q.part === 'mouth') return { c: paint(c.belly, c.side, .6), bare: .25 };
    const patch = c.patch ? step(.5, .54, noise([p[0] * .055 + 3, p[1] * .05, p[2] * .04], seed)) : 0;
    if (/^(tail|back|belly|fin|anal)/.test(q.part)) {   // 鰭條：從根部往外散
      const fan = q.way[1], long = /tail/.test(q.part) ? 17 : /anal|back/.test(q.part) ? 11 : 8, k = q.t; return { c: paint(paint(c.fin, c.patch ? c.top : c.fin, patch * .7), c.tip, clamp(k * .75 + (wob - .5) * .35)), len: long * lerp(.55, 1, k), wide: .5, lift: .01, mess: .1, flow: 1, lean: fan * .62 };
    }
    const up = step(-.1, .85, n[1]), low = step(.1, -.7, n[1]); let col = paint(paint(c.side, c.top, c.patch ? patch : up), c.belly, low * (c.patch ? 1 - patch : 1)); col = paint(col, c.scale, (wob > .6 ? .35 : .05) * (c.patch ? .4 : 1));
    if (at === 'skull') { const f = (p[0] - 22), v = p[1] + .6; if (Math.hypot(f - 3, v - 2.6) < 3 && Math.abs(n[2]) > .4) return { c: col, len: 0 }; return { c: col, len: 2.4, wide: 1.1, lift: 0, mess: .1, flow: -1 }; }
    return { c: col, len: 3.6, wide: 1.75, lift: .03, mess: .08, flow: 1 };
  };
}
export const FLOW = { skull: -1 };
export const FACES = ['left', 'right'];
export function drawFace(id, o) {
  const dark = id === 'black' || id === 'betta' || id === 'bettared'; return [-1, 1].map((s) => face('fish' + id + s, 16, [0, 0], (g) => {
    bead(g, { x: 3, y: 2.6, r: 2.3, color: '#0F0D10', glow: '#1C1A20', open: 1, ring: dark ? '#8E8468' : '#E6CC8A', side: s, wide: 1 }); g.strokeStyle = 'rgba(60,24,20,.42)'; g.lineWidth = .7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-3.4, 8); g.quadraticCurveTo(-7.4, 1, -3.8, -7); g.stroke(); void o;
  }));
}
