// 小鳥：虎皮鸚鵡、文鳥、玄鳳、金絲雀。羽毛是一片一片疊上去的，翅膀收著和張開是兩套骨架。
// 原點在腳抓著棲木的地方，x 往前、y 往上。
import { add, sub, mul, dot, cross, unit, lerp, noise, paint, rgb, step } from './math.mjs';
import { bead, face } from './face.mjs';

export const PARTS = ['rear', 'body', 'breast', 'neck', 'skull', 'cheekL', 'cheekR', 'bill', 'under', 'crest', 'wingL', 'wingR', 'tipL', 'tipR', 'armL', 'armR', 'handL', 'handR', 'tail', 'tail2', 'thighL', 'thighR', 'shankL', 'shankR', 'toeL1', 'toeL2', 'toeL3', 'toeR1', 'toeR2', 'toeR3'];
const NO = Object.fromEntries(PARTS.map((n, i) => [n, i]));
const KNOTS = [['rear', 'body'], ['body', 'breast'], ['breast', 'neck'], ['rear', 'breast'], ['body', 'neck'], ['neck', 'skull'], ['skull', 'cheekL'], ['skull', 'cheekR'], ['neck', 'cheekL'], ['neck', 'cheekR'], ['skull', 'crest'], ['tail', 'rear'], ['tail', 'tail2'], ['thighL', 'body'], ['thighR', 'body'], ['thighL', 'rear'], ['thighR', 'rear'], ['armL', 'breast'], ['armR', 'breast'], ['armL', 'handL'], ['armR', 'handR'], ['wingL', 'tipL'], ['wingR', 'tipR'], ['thighL', 'shankL'], ['thighR', 'shankR'], ...['L', 'R'].flatMap((s) => [1, 2, 3].map((n) => ['shank' + s, 'toe' + s + n]))];
export const MASKS = (() => { const w = new Uint32Array(PARTS.length * 2), put = (a, b) => { const i = NO[a], j = NO[b]; w[i * 2 + (j >> 5)] |= 1 << (j & 31); w[j * 2 + (i >> 5)] |= 1 << (i & 31); }; PARTS.forEach((n) => put(n, n)); KNOTS.forEach(([a, b]) => put(a, b)); return w; })();

const SHAPE = {
  budgie: { fat: 1, tail: 46, thin: .8, head: 1, bill: 'hook' }, sky: { fat: 1, tail: 46, thin: .8, head: 1, bill: 'hook' },
  java: { fat: 1.12, tail: 24, thin: 1, head: 1.06, bill: 'cone' }, cockatiel: { fat: 1.04, tail: 52, thin: .84, head: 1, bill: 'hook', crest: 1 }, canary: { fat: .98, tail: 28, thin: .95, head: .94, bill: 'seed' },
};
export function build(g, id = 'budgie') {
  const q = SHAPE[id], F = q.fat * lerp(.84, 1, g);
  return { blend: 2.6, blunt: 1, droop: .05, solve, id, F, dense: { skull: 1.5, cheek: 1.4, wing: 1.2, tip: 1.6, tail: 1.6, arm: 1.4, hand: 2, crest: 2.5, bill: .1 }, head: { k: q.head * lerp(.9, 1, g) }, tailLen: q.tail * lerp(.6, 1, g), thin: q.thin, bill: q.bill, crest: q.crest ? lerp(.5, 1, g) : 0 };
}
const turn = (v, y) => [v[0] * Math.cos(y) - v[2] * Math.sin(y), v[1], v[0] * Math.sin(y) + v[2] * Math.cos(y)];
/** 姿勢：lean 身體跟水平的夾角，up 腳到身體中心多高，head [往前, 往上]（從脖子算），face 頭轉的角度，open 0–1 翅膀張開，flap 往上抬的角度 */
export function solve(k, p) {
  const F = k.F, a = p.lean, f = [Math.cos(a), Math.sin(a), 0], n = [-Math.sin(a), Math.cos(a), 0], z = [0, 0, 1], o0 = add(p.at || [0, 0, 0], [0, 1, 0], p.up * F), at = (x, y, w = 0) => add(add(add(o0, f, x * F), n, y * F), z, w * F), N = PARTS.length, out = { A: new Float32Array(N * 4), B: new Float32Array(N * 4), S: new Float32Array(N * 4) }, J = (out.J = {}), puff = 1 + (p.puff || 0) + (p.breath || 0) * .6;
  const put = (name, q, r, ra, rb, flat = 1, s = z) => { const i = NO[name] * 4; out.A.set([...q, ra * F], i); out.B.set([...r, rb * F], i); out.S.set([...unit(s), 1 / flat], i); };
  put('rear', at(-20, 0), at(-6, -1), 4.6 * puff, 10.4 * puff, .92); put('body', at(-6, -1), at(6, 0), 11 * puff, 11.6 * puff, .94); put('breast', at(6, 0), at(17, 3), 11.4 * puff, 8.4 * puff, .94);
  const nk = at(17, 3), H = add(add(nk, [1, 0, 0], p.head[0] * F), [0, 1, 0], p.head[1] * F), hk = k.head.k * F, [yaw, nod, tilt = 0] = p.face, hf = turn([Math.cos(nod), Math.sin(nod), 0], yaw), s0 = turn(z, yaw), u0 = cross(s0, hf), hs = add(mul(s0, Math.cos(tilt)), u0, Math.sin(tilt)), hu = cross(hs, hf), hat = (x, y, w = 0) => add(add(add(H, hf, x * hk), hu, y * hk), hs, w * hk); if (p.head[2]) H[2] += p.head[2] * F;
  J.f = hf; J.u = hu; J.s = hs; J.head = H; J.at = hat; put('neck', nk, hat(-2, -2), 8.4 * puff, 7.6, 1); put('skull', hat(-2, 0), hat(1.6, .6), 8.6, 7.8, 1, hs); for (const [s, w] of [['L', -1], ['R', 1]]) put('cheek' + s, hat(1, -2.2, 3.4 * w), hat(3.4, -1.8, 2.8 * w), 5, 4, 1, hs);
  if (k.bill === 'cone') { put('bill', hat(7, .4), hat(14.6, -1.8), 3.7, .7, .86, hs); put('under', hat(6.4, -2.6 - (p.gape || 0)), hat(12.6, -3 - (p.gape || 0) * 2), 2.6, .5, .9, hs); } else if (k.bill === 'seed') { put('bill', hat(7, 0), hat(12, -.9), 2.4, .5, .9, hs); put('under', hat(6.4, -1.8), hat(10.6, -1.9 - (p.gape || 0) * 2), 1.7, .4, .9, hs); } else { put('bill', hat(7.8, -.6), hat(10.6, -5), 3, .8, .9, hs); put('under', hat(6.4, -3.6), hat(8.4, -4.8 - (p.gape || 0) * 1.6), 2, .8, .9, hs); }
  const cr = k.crest * (p.crest ?? .8); put('crest', hat(3, 6), hat(-3 - 4 * (1 - cr), 9 + 9 * cr), k.crest ? 2 : 0, k.crest ? .5 : 0, .5, hs);
  const open = p.open || 0, shut = open < .5;
  for (const [s, w] of [['L', -1], ['R', 1]]) {
    put('wing' + s, at(13, 4, 8.6 * w), at(-8, 3.6, 9.6 * w), shut ? 6.4 : 0, shut ? 6.6 : 0, .34, [0, .12 * w, w]); put('tip' + s, at(-7, 3.6, 9.4 * w), at(-31, -.6, 2.8 * w), shut ? 5.4 : 0, shut ? 1.3 : 0, .3, [0, .1 * w, w]);
    const e = (p.flap || 0), d1 = unit(add(add(mul(z, w * Math.cos(e)), n, Math.sin(e)), f, .24)), d2 = unit(add(add(mul(z, w * Math.cos(e * 1.25 - .1)), n, Math.sin(e * 1.25 - .1)), f, -.5)), sh = at(12, 4, 7 * w), wr = add(sh, d1, 20 * F), tp = add(wr, d2, 32 * F), thick = (d) => unit(sub(n, mul(d, dot(n, d))));
    put('arm' + s, sh, wr, shut ? 0 : 3.6, shut ? 0 : 3, .4, thick(d1)); put('hand' + s, wr, tp, shut ? 0 : 2.8, shut ? 0 : .9, .4, thick(d2));
    // 腳：大腿藏在羽毛裡，露出細細的腳脛和三根腳趾
    const foot = add(p.at || [0, 0, 0], [p.feet?.[s]?.[0] ?? 0, p.feet?.[s]?.[1] ?? 0, (p.feet?.[s]?.[2] ?? 4.4 * w)]), hip = at(-3, -7, 4.6 * w), kn = add(mul(add(hip, foot), .5), [1, 0, 0], -2.4), hidden = p.tuck === s; put('thigh' + s, hip, kn, 4.2, 2, 1); put('shank' + s, kn, hidden ? hip : foot, .95, .85); [[4.6, 0, 1.6], [4.8, 0, -1.4], [-4, 0, 0]].forEach((t, i) => put('toe' + s + (i + 1), hidden ? hip : foot, hidden ? hip : add(foot, [t[0], -.8 + (p.at ? .4 : 0), t[2]]), .9, .55));
  }
  const ta = a + (p.tail || 0), td = [Math.cos(ta), Math.sin(ta), 0], r0 = at(-20, 0), fan = p.fan || 0; put('tail', r0, add(r0, td, -k.tailLen * .5 * F), 3.6 * k.thin + fan * 3, 3 * k.thin + fan * 5, .9 + fan * 1.2, z); put('tail2', add(r0, td, -k.tailLen * .5 * F), add(r0, td, -k.tailLen * F), 3 * k.thin + fan * 5, 1.5 * k.thin + fan * 6, .9 + fan * 1.2, z); J.tip = add(r0, td, -k.tailLen * F); J.mid = o0; return out;
}
export function poses() {
  const stand = { lean: .92, up: 21, head: [2.4, 10], face: [0, 0, 0], tail: .12 };
  return { stand, sit: stand, lie: { ...stand, lean: .8, up: 17, puff: .1, head: [2, 8] }, sleep: { ...stand, lean: .86, up: 17.5, puff: .16, head: [-2, 8, 2], face: [2.5, -.3, .25], tuck: 'L' }, eat: { ...stand, lean: .2, up: 17, head: [5, 1], face: [0, -.62, 0], tail: .05 }, wash: { ...stand, lean: .84, up: 20, puff: .12, head: [3, 7, 5], face: [1.9, -.72, .2] }, bat: { ...stand, lean: .55, up: 19, head: [5, 7], face: [0, -.2, 0] }, fly: { lean: .32, up: 6, head: [5, 5], face: [0, .02, 0], tail: -.1, open: 1, flap: .3, fan: .5, feet: { L: [-10, -2, -4], R: [-10, -2, 4] } } };
}
const LEG = rgb('#C9A79B');
export const COATS = {
  budgie: { name: '虎皮鸚鵡', kind: '綠色', face: '#F0D45C', body: '#7DAE4E', wing: '#E3CC66', bar: '#2F2B2A', tail: '#33527E', cheek: '#5B6FB4', bill: '#C6BE7C', cere: '#5F7FB6', leg: '#A9A6B0' },
  sky: { name: '虎皮鸚鵡', kind: '藍色', face: '#F4F2EC', body: '#7FB4D8', wing: '#E4E7EA', bar: '#34343C', tail: '#2F4F86', cheek: '#6A62B0', bill: '#C9C39A', cere: '#5F7FB6', leg: '#A9A6B0' },
  java: { name: '文鳥', kind: '灰色', face: '#2C2A2D', body: '#8B93A3', wing: '#848C9D', bar: '#6E7687', tail: '#29272B', cheek: '#F5F1EA', bill: '#D05A5C', cere: null, leg: '#D99A90', belly: '#C9A9A2' },
  cockatiel: { name: '玄鳳鸚鵡', kind: '灰色', face: '#EBD173', body: '#8E9094', wing: '#808288', bar: '#6C6E74', tail: '#7A7C82', cheek: '#DD8148', bill: '#8E8A88', cere: '#9A9794', leg: '#8E8683', edge: '#F2EEE4' },
  canary: { name: '金絲雀', kind: '黃色', face: '#EFC84C', body: '#F0CF5E', wing: '#E3BC48', bar: '#C99C35', tail: '#DDB848', cheek: '#F1CF5C', bill: '#DDB6A0', cere: null, leg: '#D3A698' },
};
export function coat(id, seed) {
  const c = Object.fromEntries(Object.entries(COATS[id]).map(([k, v]) => [k, typeof v === 'string' && v[0] === '#' ? rgb(v) : v])), parrot = id === 'budgie' || id === 'sky';
  return (q, r) => {
    const { base: at, p, n, h, side } = q; if (at === 'bill') return { c: paint(c.bill, '#FFFFFF', q.way[1] > .4 && id === 'java' ? .12 : 0), bare: .3 }; if (at === 'under') return { c: paint(c.bill, '#3A2A28', .15), bare: .2 }; if (/shank|toe/.test(at)) return { c: c.leg || LEG, bare: .12 };
    const wob = (r ? r() : .5) - .5, bx = Math.cos(.92) * p[0] + Math.sin(.92) * (p[1] - 21), by = Math.cos(.92) * (p[1] - 21) - Math.sin(.92) * p[0], broad = noise([p[0] * .1, p[1] * .1, p[2] * .1], seed); let col = paint(c.body, [1, 1, 1], (broad - .5) * .12), len = 5.4, wide = 1.25, lift = .1, mess = .25, lean = 0, flow = -1, droop;
    if (/skull|cheek|neck/.test(at)) {
      const [f, u, v] = h, back = step(-1, -6, f - Math.max(0, -u) * .3); len = at === 'neck' ? 4.6 : 3.2; wide = at === 'neck' ? 1.1 : .8; col = c.face;
      if (parrot) { const bar = Math.sin(u * 2.4 + f * .9 + Math.abs(v) * .5); if (back > .3 && bar > .15) col = c.bar; if (Math.hypot((f - 3.4) / 2.9, (u + 4.6) / 2.4) < 1 && Math.abs(v) > 3.4) col = c.cheek; if (at === 'neck' && u < -6 && f > 0) { const spot = Math.hypot(Math.abs(v) - 2.6, u + 9.6); col = spot < 1.2 ? c.bar : c.face; } if (at === 'neck' && u < -11) col = c.body; }
      else if (id === 'java') { if (Math.hypot((f + .4) / 6.2, (u + 3.2) / 5) < 1 && Math.abs(v) > 2) col = c.cheek; if (at === 'neck' && u < -9) col = c.body; }
      else if (id === 'cockatiel') { if (Math.hypot((f - 1.2) / 3.1, (u + 2.4) / 2.9) < 1 && Math.abs(v) > 3) col = c.cheek; else if (u < -6 || f < -5) col = paint(c.face, c.body, step(-5, -9, u) + step(-4, -8, f)); }
      if (Math.abs(v) > 3 && Math.hypot(f - 3.2, u - 1.6) < 2.5) len = 0; if (f > 6 && Math.abs(v) < 2.6 && u < 2.6 && u > -4) len = 0;
    } else if (at === 'crest') { col = paint(c.face, c.body, q.t * .35); len = 9; wide = .7; lift = .2; flow = 1; }
    else if (at === 'wing') { flow = 1; len = 5; wide = 1.6; lift = .08; const row = (q.t * 5.2 + q.way[1] * .5) % 1; col = parrot ? (row > .45 ? c.bar : paint(c.wing, c.face, .2)) : paint(c.wing, c.bar, step(.35, .9, row) * .7); if (id === 'cockatiel' && q.way[1] < -.2 && q.t < .85) col = c.edge; }
    else if (at === 'tip') { flow = 1; len = 13; wide = 1.3; lift = .04; mess = .1; const k = Math.sin(q.way[1] * 9 + 1); col = parrot ? (k > .2 ? c.bar : paint(c.tail, c.body, .5)) : paint(c.wing, c.bar, k > 0 ? 1 : .3); }
    else if (at === 'arm' || at === 'hand') { flow = .15; lean = q.part.endsWith('L') ? 1 : -1; const back = q.way[1] * lean, trail = back > -.1 && back < .72; len = back >= .72 ? 0 : trail ? (at === 'hand' ? lerp(24, 20, q.t) : 19) : 6; wide = trail ? 1.7 : 1.4; lift = trail ? .02 : .1; mess = .06; flow = at === 'hand' ? lerp(.25, 1.5, q.t) : .05; const k = (q.t * 7) % 1; col = trail ? (parrot ? (k > .55 ? c.bar : paint(c.tail, c.body, .55)) : paint(c.wing, c.bar, k > .5 ? .9 : .2)) : parrot ? (k > .5 ? c.bar : c.wing) : c.wing; }
    else if (at === 'tail') { flow = 1; len = q.part === 'tail2' ? 12 : 10; wide = 1.4; lift = .03; mess = .08; col = paint(c.tail, c.body, q.way[1] > .5 ? .25 : 0); }
    else { if (id === 'java') col = paint(col, c.belly, .85 * step(1, -5, by - (bx - 4) * .5 + (broad - .5) * 5)); if (id === 'java' && at === 'rear') col = paint(col, '#F1ECE4', step(.3, .9, q.t < .3 ? 1 : 0) * .6); if (parrot && n[1] > .55) { const k = Math.sin(p[0] * .9 + p[1] * .5); if (k > .1 && at === 'breast') col = c.bar; } if (at === 'thigh') len = 5; }
    if (/tail2|tip|hand/.test(q.part) && q.way[0] > .3) len = Math.min(len, 1.6);
    return { c: paint(col, wob > 0 ? [1, 1, 1] : [.2, .18, .24], Math.abs(wob) * .12), len, wide, lift, mess, lean, flow, droop, side };
  };
}
export const FACES = ['front', 'left', 'right'];
export function drawFace(id, o) {
  const c = COATS[id], front = face('bird' + id, 9, [0, 0], (g) => {   // 鸚鵡嘴上面的蠟膜和鼻孔
    if (!c.cere) return; g.fillStyle = c.cere; g.beginPath(); g.ellipse(-1.5, 2.3, 1.9, 1.35, .3, 0, 7); g.ellipse(1.5, 2.3, 1.9, 1.35, -.3, 0, 7); g.fill(); g.fillStyle = 'rgba(30,24,40,.75)'; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 1.5, 2.4, .42, 0, 7); g.fill(); }
  });
  return [front, ...[-1, 1].map((s) => face('bird' + id + s, 9, [4, 0], (g) => {
    if (id === 'java') { g.fillStyle = '#D9766F'; g.beginPath(); g.arc(3.2, 1.6, 2.4, 0, 7); g.fill(); }
    bead(g, { x: 3.2, y: 1.6, r: 1.75, color: '#15100F', glow: '#34251F', open: o.open ?? 1, ring: id === 'java' ? null : id === 'canary' ? 'rgba(200,150,60,.5)' : 'rgba(250,250,245,.75)', side: s, wide: 1.02 });
  }))];
}
