// 像素寵物：48×48、腳底固定在第 45 列。look 決定長相，pose 決定動作，第 i 格。
//   look { species, fur, fur2, fur3, belly, pattern, ears, tail, eyes, eye, collar, collarColor, wear, wearColor, hat, seed }
//   drawPet(look, 'idle', 0) → Pix；POSES[pose] = { n 幾格, ms 每格多久 }
// 長相每一項都有預設（kinds.mjs 的 SPECIES），沒給的就用那種動物的樣子。
import { Pix, rows, spans, pad, oval, path, shift, flip, noise } from './grid.mjs';
import { SPECIES } from './kinds.mjs';
import { hat, wearOn, collarOn, props } from './wear.mjs';

export const FOOT = 45, SIZE = 48;
export const POSES = {
  idle: { n: 8, ms: 260 }, walk: { n: 4, ms: 150 }, sleep: { n: 4, ms: 620 }, eat: { n: 4, ms: 240 }, drink: { n: 4, ms: 260 }, happy: { n: 6, ms: 130 },
  play: { n: 6, ms: 150 }, groom: { n: 4, ms: 260 }, curious: { n: 4, ms: 380 }, greet: { n: 4, ms: 200 }
};
export const full = (look = {}) => { const d = SPECIES[look.species] || SPECIES.cat; return { ...d.look, ...Object.fromEntries(Object.entries(look).filter(([, v]) => v != null && v !== '')), plan: d.plan, species: SPECIES[look.species] ? look.species : 'cat' }; };

// ---------- 花紋：座標相對於頭或身體的錨點，動起來不會在身上滑 ----------
function dress(g, L, m, part, ids, ax, ay) {
  const P = L.pattern, only = Array.isArray(ids) ? ids : [ids], on = (mm, fn) => g.dye(mm, (x, y) => fn(x - ax, y - ay), only);
  if (!P || P === 'solid') return;
  if (P === 'tabby') {
    if (part === 'head') on(m.b, (x, y) => (y >= -8 && y <= -4 && [-4, -3, -1, 0, 2, 3].includes(x) && (x === -1 || x === 0 ? y <= -4 : y <= -5)) || (Math.abs(x + 0.5) >= 9 && (y === 1 || y === 3)));
    else if (part === 'side') on(m.b, (x, y) => y <= 0 && ((x + 40) % 5 < 2) && (x + 40) % 10 < 9 && y <= 2 - ((x + 40) % 3)); else if (part === 'sit') on(m.b, (x, y) => Math.abs(x + 0.5) >= 6 && (y % 4 === 1)); else if (part === 'tail') on(m.b, (x, y) => ((x + y + 80) % 6) < 2);
  } else if (P === 'bicolor') {
    if (part === 'head') on(m.w, (x, y) => Math.abs(x + 0.5) < (y < -3 ? 1.6 : y < 1 ? 1.6 + (y + 3) * 0.8 : 5.5 + y * 0.6)); else if (part === 'sit') on(m.w, (x, y) => Math.abs(x + 0.5) < 5.6); else if (part === 'side') on(m.w, (x, y) => y > 3 - (x < -6 ? 3 : 0)); else if (part === 'paw') on(m.w, () => true); else if (part === 'egg') on(m.w, (x, y) => y > -1 && Math.abs(x + 0.5) < 5 + (y + 1) * 0.9);
  } else if (P === 'calico' || P === 'patch') {
    const n1 = noise((L.seed || 'a') + part, part === 'head' ? 7 : 6), n2 = noise((L.seed || 'a') + 'x' + part, 6);
    on(m.b, (x, y) => n1(x + 30, y + 30) > 0.58); if (P === 'calico') on(m.c, (x, y) => n1(x + 30, y + 30) <= 0.58 && n2(x + 30, y + 30) > 0.62);
  } else if (P === 'points') {
    if (part === 'head') on(m.b, (x, y) => { const d = ((x + 0.5) / 6.2) ** 2 + ((y - 3.5) / 5) ** 2; return d < 0.75 || (d < 1.1 && (x + y) % 2 === 0); }); else if (['tail', 'ear', 'paw'].includes(part)) on(m.b, () => true);
  } else if (P === 'mask') {      // 柴犬、柯基：臉頰、眉毛、胸口是淺色
    if (part === 'head' || part === 'egg') { on(m.w, (x, y) => (y >= 1 && Math.abs(x + 0.5) > 3.2 - y * 0.4 && Math.abs(x + 0.5) < 10.6 + (y < 4 ? y * 0.3 : 0)) || y >= 4 || (y >= -5 && y <= -4 && Math.abs(Math.abs(x + 0.5) - 4.5) < 1.1)); } else if (part === 'sit') on(m.w, (x, y) => Math.abs(x + 0.5) < 5.6); else if (part === 'side') on(m.w, (x, y) => y > 3); else if (part === 'paw') on(m.w, () => true);
  } else if (P === 'spots') { const n = noise((L.seed || 's') + part, 3.4); on(m.b, (x, y) => n(x + 40, y + 40) > 0.7); }
  else if (P === 'blaze') { if (part === 'head' || part === 'egg') on(m.w, (x, y) => Math.abs(x + 0.5) < (y < 2 ? 1.6 : 4.6)); else if (part === 'sit') on(m.w, (x) => Math.abs(x + 0.5) < 4.6); else if (part === 'paw') on(m.w, () => true); }
  else if (P === 'stripe') { if (part === 'head' || part === 'egg') on(m.b, (x, y) => y < -3 && Math.abs(x + 0.5) < 1.6); if (part === 'side') on(m.b, (x, y) => y < -3 && y > -6); }
  else if (P === 'band') { if (part === 'head') on(m.b, (x, y) => Math.abs(x + 0.5) > 3 && Math.abs(x + 0.5) < 9 && y > -3 && y < 3); else if (part === 'sit' || part === 'paw' || part === 'tail') on(m.b, () => true); else if (part === 'side') on(m.b, (x) => x < -4 || x > 7); }
  else if (P === 'half') { if (part === 'egg' || part === 'head') on(m.b, (x, y) => x + y * 0.3 < -4 || x > 5); else if (part === 'side') on(m.b, (x) => x > 2); }
}

// ---------- 臉 ----------
// 眼睛 mood：open 看著你、shut 閉著、smile 彎彎的、wide 睜大、down 往下看
function eyesAt(g, L, m, cx, y, gap, mood) {
  for (const s of [-1, 1]) {
    const x = s < 0 ? cx - gap - 3 : cx + gap;
    if (mood === 'shut') { g.px(x, y + 2, m.k, 0); g.px(x + 1, y + 3, m.k, 0); g.px(x + 2, y + 2, m.k, 0); if (L.eyes === 'lash') g.px(s < 0 ? x - 1 : x + 3, y + 3, m.k, 0); continue; }
    if (mood === 'smile') { g.px(x, y + 2, m.k, 0); g.px(x + 1, y + 1, m.k, 0); g.px(x + 2, y + 2, m.k, 0); continue; }
    const map = L.eyes === 'dot' ? ['.sk', '.kk', '.kk', '...'] : L.eyes === 'half' ? ['kkk', 'kik', 'kik', '.k.'] : L.eyes === 'star' ? ['.k.', 'sks', 'kik', '.s.'] : mood === 'wide' ? ['kkk', 'ssk', 'kik', 'kik', '.k.'] : ['kkk', 'skk', 'kkk', 'kik', '.i.'].slice(0, 4);
    const f = L.eyes === 'dot' && s > 0 ? ['sk.', 'kk.', 'kk.', '...'] : map;
    g.stamp(x, y - (mood === 'wide' ? 1 : 0) + (mood === 'down' ? 1 : 0), f, { k: [m.k, 0], i: [m.i, 2], s: [m.s, 2] });
    if (L.eyes === 'lash') { g.px(s < 0 ? x - 1 : x + 3, y, m.k, 0); }
  }
}
function mouthAt(g, L, m, cx, y, kind, open) {
  if (kind === 'cat' || kind === 'small') { g.px(cx - 1, y, m.n, 2); g.px(cx, y, m.n, 2); if (kind === 'cat') { g.px(cx - 1, y + 1, m.n, 1); g.px(cx, y + 1, m.n, 1); } const b = kind === 'cat' ? y + 2 : y + 1; if (open) { g.px(cx - 1, b, m.t, 1); g.px(cx, b, m.t, 1); g.px(cx - 1, b + 1, m.t, 2); g.px(cx, b + 1, m.t, 2); } else for (const [x, yy] of [[cx - 3, b], [cx + 2, b], [cx - 2, b + 1], [cx + 1, b + 1], [cx - 1, b], [cx, b]]) g.px(x, yy, m.f, 0); }
  if (kind === 'dog') { for (const [x, yy, t] of [[-2, 0, 1], [-1, 0, 3], [0, 0, 1], [1, 0, 1], [-1, 1, 1], [0, 1, 1]]) g.px(cx + x, y + yy, m.d, t); const b = y + 2; g.px(cx - 1, b, m.f, 0); g.px(cx, b, m.f, 0); for (const x of [-3, 2]) g.px(cx + x, b, m.f, 0); for (const x of [-2, 1]) g.px(cx + x, b + 1, m.f, 0); if (open) { g.px(cx - 1, b + 1, m.t, 2); g.px(cx, b + 1, m.t, 2); g.px(cx - 1, b + 2, m.t, 2); g.px(cx, b + 2, m.t, 3); g.px(cx - 1, b + 3, m.t, 1); g.px(cx, b + 3, m.t, 1); } }
}
const blush = (g, m, cx, y, gap) => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.px(s < 0 ? cx - gap - i : cx + gap - 1 + i, y, m.p, 2); };

// ---------- 耳朵：畫在頭的後面；up 是豎起來（好奇）、down 是壓低（睡覺） ----------
function ears(g, L, m, cx, top, w, mode, side) {
  const E = L.ears, lift = mode === 'up' ? -1 : mode === 'down' ? 1 : 0, ids = [], add = (s, mm = m.f, o) => { for (const k of side ? [side] : [-1, 1]) ids.push(g.part(k < 0 ? s : flip(s, cx), mm, o)); }, y = top + lift;
  if (E === 'point' || E === 'prick' || E === 'fold') {
    const hi = E === 'prick' ? 8 : E === 'fold' ? 4 : 7, x = cx - w + 1, s = []; for (let i = 0; i < hi + 4; i++) { const t = Math.min(1, i / hi); s.push([y - hi + 3 + i, x + (E === 'prick' ? 1 : 0), x + 1 + Math.round(t * (E === 'prick' ? 6 : 7))]); }
    add(s); const inn = []; for (let i = 3; i < hi + 1; i++) inn.push([y - hi + 3 + i, x + 2 + (E === 'prick' ? 0 : 0), x + Math.round((i / hi) * (E === 'prick' ? 5 : 5.4))]); if (E !== 'fold') { const keep = ids.slice(); add(inn, m.e, { flat: true }); dress(g, L, m, 'ear', keep, cx, top); return ids; }
  } else if (E === 'round' || E === 'big') { const r = E === 'big' ? 6 : 3.6, ox = E === 'big' ? w - 2 : w - 3; add(oval(cx - ox, y + (E === 'big' ? -1 : 1), r, r)); add(oval(cx - ox, y + (E === 'big' ? 0 : 1.4), r - 2.2, r - 2), m.e, { flat: true }); }
  else if (E === 'up') { const s = mode === 'down' ? path([[cx - 6, y + 4, 6], [cx - 11, y, 6], [cx - 14, y - 2, 4]]) : [[-12, -7, -5], [-11, -8, -4], [-10, -8, -4], [-9, -9, -4], [-8, -9, -3], [-7, -9, -3], [-6, -9, -3], [-5, -9, -3], [-4, -9, -3], [-3, -9, -3], [-2, -8, -3], [-1, -8, -3], [0, -8, -3], [1, -8, -3], [2, -8, -3], [3, -8, -3]].map(([j, a, b]) => [y + j, cx + a, cx + b]); add(s); if (mode !== 'down') add([[-9, -7, -6], [-8, -7, -5], [-7, -7, -5], [-6, -7, -5], [-5, -7, -5], [-4, -7, -5], [-3, -7, -5], [-2, -6, -5], [-1, -6, -5]].map(([j, a, b]) => [y + j, cx + a, cx + b]), m.e, { flat: true }); }
  dress(g, L, m, 'ear', ids, cx, top); return ids;
}
// 蓋在頭前面的耳朵：垂耳
function earsFront(g, L, m, cx, top, w, mode) {
  const E = L.ears, ids = [], d = mode === 'up' ? -1 : 0, mm = L.pattern === 'mask' ? m.f : L.earDark ? m.b : m.f; let s;
  if (E === 'flop') s = [[1, -w + 1, -w + 4], [2, -w - 1, -w + 5], [3, -w - 2, -w + 5], [4, -w - 2, -w + 5], [5, -w - 3, -w + 4], [6, -w - 3, -w + 4], [7, -w - 3, -w + 3], [8, -w - 3, -w + 3], [9, -w - 3, -w + 3], [10, -w - 3, -w + 2], [11, -w - 2, -w + 2], [12, -w - 1, -w + 1]];
  else if (E === 'button') s = [[-1, -w + 2, -w + 5], [0, -w, -w + 6], [1, -w - 1, -w + 6], [2, -w - 1, -w + 5], [3, -w - 1, -w + 4], [4, -w, -w + 3], [5, -w, -w + 2]];
  else if (E === 'lop') s = [[-1, -w + 2, -w + 6], [0, -w, -w + 7], [1, -w - 1, -w + 7], [2, -w - 2, -w + 5], [3, -w - 3, -w + 3], [4, -w - 3, -w + 3], [5, -w - 4, -w + 2], [6, -w - 4, -w + 2], [7, -w - 4, -w + 2], [8, -w - 4, -w + 2], [9, -w - 4, -w + 2], [10, -w - 4, -w + 2], [11, -w - 4, -w + 1], [12, -w - 3, -w + 1], [13, -w - 2, -w]];
  else if (E === 'leaf') s = [[3, -w - 1, -w + 3], [4, -w - 2, -w + 3], [5, -w - 2, -w + 3], [6, -w - 1, -w + 2], [7, -w, -w + 1]];
  else return ids;
  s = s.map(([j, a, b]) => [top + j + d, cx + a, cx + b]); ids.push(g.part(s, mm, { rim: true }), g.part(flip(s, cx), mm, { rim: true })); if (mm === m.f) dress(g, L, m, 'ear', ids, cx, top); return ids;
}

// ---------- 尾巴：從 (x, y) 長出來，dir 是往哪一邊 ----------
function tail(g, L, m, x, y, dir, sway, low) {
  const T = L.tail, k = (pts) => path(pts.map(([a, b, r]) => [x + a * dir, y + b, r])); let s;
  if (T === 'long') s = low ? k([[0, 0, 4], [5, 1, 4], [9 + sway, -2, 3]]) : k([[0, 0, 4], [5, -1, 4], [8 + sway, -5, 4], [7 + sway * 1.5, -11, 4], [9 + sway * 2, -14, 3]]);
  else if (T === 'fluffy') s = low ? k([[0, 0, 6], [6, 0, 8], [11 + sway, -2, 5]]) : k([[0, 0, 5], [5, -2, 7], [8 + sway, -7, 9], [8 + sway * 1.5, -12, 7], [6 + sway * 2, -15, 4]]);
  else if (T === 'curl') s = low ? k([[0, 0, 4], [5, -2, 5]]) : k([[0, 0, 5], [5, -3, 6], [5 + sway, -8, 6], [1 + sway, -9, 5], [0 + sway, -6, 4]]);
  else if (T === 'short') s = k([[0, 0, 4], [3 + sway, -2, 4], [5 + sway, -4, 3]]); else if (T === 'puff') s = oval(x + 2 * dir, y - 1, 4, 3.6); else if (T === 'nub') s = oval(x + dir, y, 2, 1.8);
  else if (T === 'brush') s = k([[0, 0, 4], [4, -2, 6], [7 + sway, -6, 7], [6 + sway, -10, 6], [4 + sway, -12, 4]]); else return;
  const id = g.part(s, m.f); if (L.pattern === 'bicolor' && T !== 'puff' && T !== 'nub') g.dye(m.w, (a, b) => b < y - 11, [id]); dress(g, L, m, 'tail', id, x, y); return id;
}

// ---------- 頭：貓狗兔這一型 ----------
const HEAD = {
  cat: [6, 9, 10, 11, 12, 12, 12, 12, 12, 12, 12, 12, 11, 10, 8, 5], dog: [6, 9, 10, 11, 11, 11, 11, 11, 11, 11, 12, 12, 12, 11, 10, 8, 5], rabbit: [5, 7, 9, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11, 10, 9, 6], ferret: [5, 7, 9, 10, 10, 11, 11, 11, 11, 11, 10, 9, 8, 6, 4], glider: [5, 8, 9, 10, 11, 11, 11, 11, 11, 10, 10, 9, 7, 5]
};
function head(g, L, m, cx, top, mood, o = {}) {
  const shape = HEAD[L.species] || HEAD.cat, w = Math.max(...shape), mid = top + 8, em = o.ear || (mood === 'shut' && o.rest ? 'down' : ''); ears(g, L, m, cx, top, w, em);
  let sh = rows(cx, top, shape); if (o.tilt) sh = sh.map(([y, a, b], i) => { const d = i < 5 ? o.tilt : 0; return [y, a + d, b + d]; });
  const id = g.part(sh, m.f, { rim: true }); if (L.fluff) for (const s of [-1, 1]) { const t = [[top + 10, 0, 1], [top + 11, 0, 2], [top + 12, 0, 1]].map(([y, a, b]) => [y, cx - w - 1 - b + a, cx - w]); g.part(s < 0 ? t : flip(t, cx), m.f, { flat: true }); }
  dress(g, L, m, 'head', id, cx, mid);
  if (L.species === 'dog') { const mz = rows(cx, top + 9, [3, 4, 5, 5, 5, 4]); g.part(mz, L.pattern === 'mask' || L.pattern === 'bicolor' || L.pattern === 'blaze' ? m.w : L.pattern === 'points' ? m.b : m.l, { flat: true }); }
  if (L.species === 'ferret') { g.part(rows(cx, top + 8, [3, 4, 4, 4, 3, 2]), m.w, { flat: true }); }
  if (L.species === 'glider') g.part(rows(cx, top + 9, [2, 3, 3, 2]), m.w, { flat: true });
  const ey = top + (L.species === 'dog' ? 6 : L.species === 'glider' || L.species === 'ferret' ? 5 : 7), gap = L.species === 'dog' ? 3 : 4;
  eyesAt(g, L, m, cx, ey, gap, mood); mouthAt(g, L, m, cx, top + (L.species === 'dog' ? 9 : L.species === 'ferret' || L.species === 'glider' ? 9 : 10), L.species === 'dog' ? 'dog' : L.species === 'cat' ? 'cat' : 'small', o.open);
  if (L.blush !== false) blush(g, m, cx, top + (L.species === 'ferret' || L.species === 'glider' ? 10 : 12), L.species === 'dog' ? 8 : 8);
  earsFront(g, L, m, cx, top, w, em); if (L.hat && !o.bare) hat(g, L.hat, cx, top, L.hatColor);
}

// ---------- 三種身體 ----------
const paw = (g, L, m, x, y, w = 4, h = 3) => { const id = g.part(pad(x, y, w, h, 1), m.f, { rim: true, light: 1, dark: 0 }); dress(g, L, m, 'paw', id, x, y); return id; };
function mammal(g, L, m, pose, i) {
  const cx = 23, F = FOOT, U = 33 - (L.ears === 'up' ? 2 : 0);
  if (pose === 'sleep') {
    const b = i === 1 || i === 2 ? 1 : 0, id = g.part(oval(26, F - 7 - b / 2, 16, 8 + b / 2), m.f); g.part([[F, 14, 38]], m.f, { flat: true }); dress(g, L, m, 'side', id, 26, F - 6);
    head(g, L, m, 16, F - 15, 'shut', { rest: true }); const t = L.tail === 'long' || L.tail === 'fluffy' || L.tail === 'brush' || L.tail === 'curl'; if (t) { const r = L.tail === 'long' ? 4 : 6, q = g.part(path([[41, F - 7, r - 1], [38, F - 3, r], [31, F - 1 - (r - 4) / 2, r], [24, F - 1 - (r - 4) / 2, r - 1]]), m.f, { rim: true }); dress(g, L, m, 'tail', q, 40, F - 4); }
    return;
  }
  if (pose === 'walk' || pose === 'eat' || pose === 'drink' || pose === 'play') {
    const st = pose === 'walk' ? [[0, 2, 1, -1], [0, 0, 0, 0], [2, 0, -1, 1], [0, 0, 0, 0]][i] : [0, 0, 0, 0], bob = pose === 'walk' && i % 2 ? -1 : 0, crouch = pose === 'play' && i < 3 ? 2 : 0, fat = L.species === 'ferret' ? -2 : 0;
    tail(g, L, m, 39, F - 13 + bob, 1, pose === 'play' ? (i % 2 ? 2 : -1) : i % 2);
    for (const [x, k] of [[21, 2], [34, 3]]) paw(g, L, m, x + st[k], F - 6 - (st[k] ? 1 : 0), 4, 6);                                                             // 遠的那兩隻腳
    const id = g.part(pad(16, F - 17 + bob + crouch - fat / 2, 25, 13 + fat, 4), m.f, { rim: true }); dress(g, L, m, 'side', id, 28, F - 11 + bob); wearOn(g, L, m, 'side', { x0: 18, x1: 34, y0: F - 17 + bob + crouch, y1: F - 7 + bob, id });
    for (const [x, k] of [[17, 0], [36, 1]]) paw(g, L, m, x + st[k], F - 6 - (st[k] ? 1 : 0), 4, 7);
    const dip = pose === 'eat' || pose === 'drink' ? [3, 5, 5, 4][i] : 0, y = F - U + 4 + bob + (dip ? dip - 1 : 0) + crouch * 2; if (dip) props(g, pose, 6, F, i, L);
    collarOn(g, L, m, 17, y + 15, 7); head(g, L, m, dip ? 14 : 16, y, pose === 'play' ? (i % 3 ? 'wide' : 'smile') : dip ? (i % 2 ? 'shut' : 'down') : 'open', { open: pose === 'play' && i % 2 }); return;
  }
  // 坐著面對你
  const hop = pose === 'happy' ? [0, -2, -4, -4, -2, 0][i] : 0, br = pose === 'idle' ? (i % 4 >= 2 ? 1 : 0) : pose === 'groom' ? i % 2 : 0, y = F - U + hop + br, sw = pose === 'happy' || pose === 'greet' ? (i % 2 ? 2 : -1) : pose === 'idle' ? [0, 0, 1, 1, 0, 0, -1, -1][i] : 0;
  tail(g, L, m, 30, F - 4 + hop, 1, sw);
  const id = g.part(rows(cx, F - 19 + hop, [6, 7, 7, 8, 8, 8, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10, 9, 9, 8]), m.f); dress(g, L, m, 'sit', id, cx, F - 12 + hop); wearOn(g, L, m, 'sit', { cx, y0: F - 18 + hop, y1: F - 5 + hop, id });
  for (const x of [cx - 11, cx + 6]) paw(g, L, m, x, F - 3 + hop, 5, 4);
  const up = pose === 'groom' || pose === 'greet'; paw(g, L, m, cx - 5, F - 8 + hop, 5, 9); if (!up) paw(g, L, m, cx, F - 8 + hop, 5, 9);
  collarOn(g, L, m, cx, F - 18 + hop + br, 8);
  const mood = pose === 'happy' ? 'smile' : pose === 'groom' ? 'shut' : pose === 'curious' ? 'wide' : pose === 'greet' ? (i % 2 ? 'smile' : 'open') : i === 6 ? 'shut' : 'open';
  head(g, L, m, cx, y, mood, { open: pose === 'happy' || (pose === 'greet' && i % 2 === 1), tilt: pose === 'curious' ? (i < 2 ? 1 : -1) : 0, ear: pose === 'curious' || pose === 'happy' ? 'up' : '' });
  if (up) { const d = pose === 'greet' ? [0, -2, -3, -2][i] : [0, 1, 2, 1][i]; paw(g, L, m, cx + 8, F - 18 + d + hop, 5, 6); }
}
// 倉鼠這一型：頭和身體是同一顆
const EGG = { hamster: [6, 9, 11, 12, 13, 13, 14, 14, 15, 15, 15, 15, 15, 15, 15, 15, 14, 14, 13, 11], guinea: [6, 9, 11, 12, 13, 13, 14, 14, 15, 15, 16, 16, 16, 16, 16, 16, 16, 15, 14, 12], chinchilla: [6, 9, 11, 12, 13, 13, 13, 13, 14, 14, 15, 15, 16, 16, 16, 16, 16, 16, 15, 15, 14, 12], hedgehog: [5, 9, 12, 14, 15, 16, 16, 17, 17, 17, 17, 17, 17, 17, 16, 16, 15, 14, 12] };
function egg(g, L, m, pose, i) {
  const F = FOOT, walk = pose === 'walk', eat = pose === 'eat' || pose === 'drink', rest = pose === 'sleep', hop = pose === 'happy' ? [0, -2, -4, -4, -2, 0][i] : pose === 'play' ? [0, -1, -3, -1, 0, 0][i] : walk && i % 2 ? -1 : 0, cx = 24 + (walk ? [-1, 0, 1, 0][i] : 0), sq = (pose === 'idle' && i % 4 >= 2) || (rest && (i === 1 || i === 2)) ? 1 : 0;
  let shape = EGG[L.species] || EGG.hamster; if (rest) shape = shape.slice(0, 3).concat(shape.slice(6)).map((n, k) => n + (k > 2 ? 1 : 0)); const h = shape.length, top = F - h + 1 + hop + sq - (rest ? 0 : 2), mid = top + 9 - (rest ? 2 : 0);
  if (L.tail && L.tail !== 'none') tail(g, L, m, cx + 13, F - 5 + hop, 1, i % 2);
  if (L.species === 'hedgehog') spines(g, m, cx, top, shape); else ears(g, L, m, cx, top + 1, 12, rest ? 'down' : pose === 'curious' ? 'up' : '');
  if (!rest) for (const x of [cx - 9, cx + 4]) g.part(pad(x + (walk ? (x < cx ? [-1, 0, 1, 0][i] : [1, 0, -1, 0][i]) : 0), F - 2 + hop, 5, 3, 1), m.e, { flat: true });
  let sh = rows(cx, top, shape); if (sq) sh = sh.slice(1).concat([[F - (rest ? 0 : 2) + hop, cx - shape[h - 1], cx + shape[h - 1] - 1]]);
  if (L.species === 'hedgehog') { g.part(sh, m.b); quills(g, m, cx, top, h); const fc = rows(cx, top + (rest ? 5 : 6), rest ? [4, 8, 10, 11, 11, 11, 10, 9] : [4, 7, 9, 10, 11, 11, 11, 11, 11, 11, 10, 9]); g.part(fc, m.f, { rim: true }); g.part(shift(oval(cx - 9, top + 5, 2.6, 2.4), 0, 0), m.f); g.part(flip(oval(cx - 9, top + 5, 2.6, 2.4), cx), m.f); }
  else { const id = g.part(sh, m.f, { rim: true }); g.part(rows(cx, mid + 5, [5, 8, 10, 11, 11, 11, 10, 8].slice(0, Math.max(0, F - (rest ? 0 : 2) - mid - 5 + hop))), m.l, { flat: true, keep: true }); dress(g, L, m, 'egg', id, cx, mid); }
  wearOn(g, L, m, 'egg', { cx, y0: mid + 4, y1: F - 3 + hop, id: g.ids, w: 15 });
  const mood = rest ? 'shut' : pose === 'happy' || pose === 'groom' ? 'smile' : eat ? (i % 2 ? 'shut' : 'down') : pose === 'curious' || pose === 'play' ? 'wide' : pose === 'idle' && i === 6 ? 'shut' : 'open', ey = mid - 3 + (eat ? 1 : 0);
  eyesAt(g, L, m, cx, ey, 4, mood); mouthAt(g, L, m, cx, ey + 3, 'small', pose === 'happy'); blush(g, m, cx, ey + 4, 9); earsFront(g, L, m, cx, top + 1, 12, '');
  if (!rest) { const d = pose === 'groom' ? [-3, -4, -3, -2][i] : eat ? -2 : pose === 'greet' ? [-1, -5, -6, -5][i] : 0; for (const s of [-1, 1]) { const x = s < 0 ? cx - 6 : cx + 2, one = pose === 'greet' && s < 0 ? 0 : d; g.part(pad(x + (pose === 'greet' && s > 0 ? 8 : 0), mid + 6 + one, 4, 3, 1), m.f, { rim: true, light: 1, dark: 0 }); } }
  collarOn(g, L, m, cx, mid + 5, 9, true); if (eat) props(g, pose, cx, F + 1, i, L); if (L.hat) hat(g, L.hat, cx, top + (rest ? 1 : 0), L.hatColor);
}
function spines(g, m, cx, top, shape) { const s = []; shape.forEach((n, k) => { if (k % 2 === 0 && k < 15) { s.push([top + k, cx - n - 2, cx - n], [top + k, cx + n - 1, cx + n + 1]); } }); for (let x = -8; x < 9; x += 3) s.push([top - 1, cx + x, cx + x], [top - 2, cx + x, cx + x]); g.part(s, m.b, { flat: true }); }
function quills(g, m, cx, top, h) { for (let y = 1; y < h - 1; y++) for (let x = -16; x < 16; x++) { const v = (x + (y % 6 < 3 ? 0 : 3) + 60) % 6; if (g.has(cx + x, top + y) && y % 3 !== 2 && v === (y % 3)) g.px(cx + x, top + y, m.f, 2); else if (g.has(cx + x, top + y) && y % 3 !== 2 && v === (y % 3) + 1) g.px(cx + x, top + y, m.b, 1); } }

// 鳥、守宮、烏龜、魚
function bird(g, L, m, pose, i) {
  const F = FOOT, rest = pose === 'sleep', flap = pose === 'happy' || pose === 'play' ? [0, 1, 2, 2, 1, 0][i] : 0, hop = pose === 'happy' ? [0, -2, -5, -5, -2, 0][i] : pose === 'walk' ? [0, -2, 0, -2][i] : 0, sq = (pose === 'idle' && i % 4 >= 2) || (rest && i % 4 > 1) ? 1 : 0, dip = pose === 'eat' || pose === 'drink' ? [0, 3, 3, 1][i] : 0, cx = 24 + (pose === 'walk' ? [-1, 0, 1, 0][i] : 0);
  g.part(path([[cx + 5, F - 9 + hop, 6], [cx + 11, F - 3 + hop, 5], [cx + 15, F - 1 + hop, 3]]), m.b);
  if (!rest) for (const x of [cx - 5, cx + 2]) { g.part([[F - 3 + hop, x + 1, x + 1], [F - 2 + hop, x + 1, x + 1], [F - 1 + (hop ? hop : 0), x, x + 2]], m.o, { flat: true }); }
  const shape = [5, 7, 8, 9, 10, 10, 10, 10, 10, 11, 11, 12, 12, 13, 13, 13, 13, 13, 13, 12, 11, 9, 6], top = F - shape.length - 2 + hop + sq + (rest ? 3 : 0), id = g.part(rows(cx, top, shape), m.f), only = [id];
  g.dye(m.w, (x, y) => y > top + 11 && Math.abs(x - cx + 0.5) < 3 + (y - top - 11) * 1.2, L.pattern === 'solid' ? [] : only); if (L.pattern === 'mask' || L.pattern === 'band') g.dye(m.b, (x, y) => y < top + 5, only); if (L.pattern === 'spots') g.dye(m.b, (x, y) => y > top + 3 && y < top + 10 && y % 2 === 0 && Math.abs(x - cx + 0.5) > 6, only);
  for (const s of [-1, 1]) { const w = flap ? [[0, 9, 14], [1, 9, 17], [2, 9, 18], [3, 9, 18], [4, 10, 16], [5, 11, 14]].map(([j, a, b]) => [top + 11 - flap * 2 + j, cx + a, cx + b - (2 - flap)]) : [[0, 9, 12], [1, 9, 13], [2, 9, 14], [3, 9, 14], [4, 9, 14], [5, 9, 14], [6, 10, 14], [7, 10, 13], [8, 11, 13]].map(([j, a, b]) => [top + 10 + j, cx + a, cx + b]); g.part(s > 0 ? w : flip(w, cx), m.b, { rim: true }); }
  if (L.ears === 'crest') { const c = path([[cx - 1, top + 2, 4], [cx, top - 3, 3], [cx + 3, top - 7 - (pose === 'curious' ? 2 : 0), 2]]); g.part(c, m.c); g.part(path([[cx + 1, top + 1, 3], [cx + 4, top - 2, 2], [cx + 7, top - 3, 1]]), m.c); }
  const ey = top + 5 + dip, mood = rest ? 'shut' : pose === 'happy' || pose === 'groom' ? 'smile' : pose === 'idle' && i === 6 ? 'shut' : pose === 'curious' ? 'wide' : 'open'; eyesAt(g, { ...L, eyes: L.eyes === 'round' ? 'dot' : L.eyes }, m, cx, ey, 3, mood);
  const by = ey + 2; g.stamp(cx - 2, by, ['.oo.', 'oooo', '.dd.', '.dd.'], { o: [m.o, 2], d: [m.o, 1] }); if (L.cheek !== false) for (const s of [-1, 1]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0]]) g.px(s < 0 ? cx - 6 - dx : cx + 5 + dx, by + 1 + dy, m.p, 2);
  collarOn(g, L, m, cx, top + 11, 10, true); if (dip || pose === 'eat') props(g, pose, cx - 13, F, i, L); if (L.hat) hat(g, L.hat, cx, top, L.hatColor);
}
function lizard(g, L, m, pose, i) {
  const F = FOOT, rest = pose === 'sleep', st = pose === 'walk' ? [1, 0, -1, 0][i] : 0, bob = (pose === 'idle' && i % 4 >= 2) || pose === 'happy' && i % 2 ? 1 : 0, sw = pose === 'happy' || pose === 'play' ? (i % 2 ? 3 : -2) : [0, 1, 2, 1, 0, -1, -1, 0][i % 8];
  const t = L.tail === 'fat' ? path([[33, F - 6, 7], [38, F - 5, 9], [43, F - 7 - sw, 6], [46, F - 10 - sw, 2]]) : path([[33, F - 6, 7], [40, F - 4, 5], [44, F - 7 - sw, 4], [42, F - 12 - sw, 3], [39, F - 11 - sw, 2]]), a = g.part(t, m.f);
  for (const x of [20 + st, 32 - st]) g.part(path([[x, F - 5, 4], [x + 1, F - 2, 4], [x - 2, F - 1, 3]]), m.f, { rim: true, dark: 1 });
  const b = g.part(pad(16, F - 11 + bob, 21, 9, 4), m.f, { rim: true }); g.part([[F - 4 + bob, 20, 33], [F - 3 + bob, 21, 32]], m.l, { flat: true, keep: true });
  const hy = F - 20 + bob + (rest ? 5 : 0) + (pose === 'eat' || pose === 'drink' ? [1, 3, 4, 2][i] : 0) - (pose === 'curious' ? 2 : 0), hd = g.part(rows(14, hy, [4, 7, 9, 10, 11, 11, 11, 11, 11, 10, 9, 6]), m.f, { rim: true });
  if (L.pattern && L.pattern !== 'solid') { const n = noise(L.seed || 'g', 3); g.dye(m.b, (x, y) => (L.pattern === 'stripe' || L.pattern === 'tabby') ? (x + 2) % 8 < 3 && y < F - 5 : n(x, y) > 0.63 && y < F - 4, [a, b]); g.dye(m.b, (x, y) => n(x + 9, y + 9) > 0.66 && y < hy + 5, [hd]); }
  for (const x of [15 - st, 34 + st]) g.part(path([[x, F - 5, 4], [x, F - 2, 4], [x - 2, F - 1, 3]]), m.f, { rim: true, dark: 1 });
  const mood = rest ? 'shut' : pose === 'happy' || pose === 'groom' ? 'smile' : pose === 'idle' && i === 6 ? 'shut' : 'open'; eyesAt(g, L, m, 14, hy + 3, 5, mood); g.px(13, hy + 7, m.f, 0); g.px(15, hy + 7, m.f, 0); for (let x = 9; x < 20; x++) g.px(x, hy + 9 - (x === 9 || x === 19 ? 1 : 0), m.f, 0); blush(g, m, 14, hy + 8, 9);
  if ((pose === 'eat' || pose === 'drink') && i % 2) { g.px(13, hy + 10, m.t, 2); g.px(14, hy + 10, m.t, 2); g.px(13, hy + 11, m.t, 2); } if (pose === 'eat' || pose === 'drink') props(g, pose, 6, F, i, L); collarOn(g, L, m, 21, F - 9 + bob, 3, true); if (L.hat) hat(g, L.hat, 14, hy, L.hatColor);
}
function turtle(g, L, m, pose, i) {
  const F = FOOT, rest = pose === 'sleep', st = pose === 'walk' ? [1, 0, -1, 0][i] : 0, bob = pose === 'idle' && i % 4 >= 2 ? 1 : 0, hop = pose === 'happy' ? [0, -1, -2, -2, -1, 0][i] : 0;
  g.part(path([[40, F - 5 + hop, 4], [45, F - 3 + hop, 2]]), m.f); if (!rest) for (const x of [19 + st, 35 - st]) g.part(pad(x, F - 5 + hop, 6, 6, 1), m.f);
  const hx = rest ? 14 : 12, hy = F - (rest ? 11 : 22) + bob + hop + (pose === 'eat' || pose === 'drink' ? [2, 6, 7, 4][i] : 0); if (!rest) g.part(path([[18, F - 7 + hop, 8], [14, hy + 9, 7]]), m.f);
  const sh = [6, 9, 11, 13, 14, 15, 15, 16, 16, 16, 16, 16, 16], top = F - 18 + hop, id = g.part(rows(29, top, sh), m.b, { rim: true });
  // 龜殼的格子：六角一片一片，線用殼的暗色
  g.dye(m.c, (x, y) => { const v = y - top, u = x - 29 + 0.5; return v > 1 && v < 11 && ((v < 6 && Math.abs(u) < 5 - Math.abs(v - 4) * 0.4) || (v > 6 && Math.abs(Math.abs(u) - 6.5) < 3.4) || (v > 1 && v < 6 && Math.abs(Math.abs(u) - 10) < 2.6)); }, [id]);
  g.part(rows(29, F - 5 + hop, [17, 17, 15]), m.l, { rim: true, dark: 1 });
  if (!rest) for (const x of [15 - st, 37 + st]) g.part(pad(x, F - 4 + hop, 6, 5, 1), m.f, { rim: true, dark: 1 });
  g.part(rows(hx, hy, rest ? [4, 6, 7, 8, 8, 8, 8, 7, 5] : [4, 7, 8, 9, 9, 9, 9, 9, 8, 7, 5]), m.f, { rim: true }); const mood = rest ? 'shut' : pose === 'happy' || pose === 'groom' ? 'smile' : pose === 'idle' && i === 6 ? 'shut' : 'open';
  eyesAt(g, L, m, hx, hy + 2, 3, mood); for (const x of [-2, -1, 0, 1]) g.px(hx + x, hy + 8 - (rest ? 1 : 0), m.f, 0); blush(g, m, hx, hy + 6, 6); if (pose === 'eat' || pose === 'drink') props(g, pose, 6, F, i, L); collarOn(g, L, m, hx + 2, hy + 12, 5, true); if (L.hat) hat(g, L.hat, hx, hy, L.hatColor);
}
function fish(g, L, m, pose, i) {
  const y = 27 + (pose === 'sleep' ? 6 : [0, 1, 1, 0, -1, -1, 0, 0][i % 8]) + (pose === 'happy' ? [0, -2, -5, -5, -2, 0][i] : 0), w = [0, 1, 2, 1][i % 4], long = L.tail === 'fluffy';
  const tl = long ? [[-9, 34, 40], [-8, 33, 42 + w], [-7, 32, 44], [-6, 32, 45 - w], [-5, 31, 45], [-4, 31, 46], [-3, 30, 46], [-2, 30, 46 - w], [-1, 30, 45], [0, 30, 45], [1, 30, 46], [2, 30, 46], [3, 30, 46 - w], [4, 31, 46], [5, 31, 45], [6, 32, 45], [7, 32, 44 - w], [8, 33, 43], [9, 34, 41], [10, 35, 39]] : [[-7, 38, 42], [-6, 36, 43 - w], [-5, 35, 43], [-4, 34, 42], [-3, 33, 41], [-2, 32, 40], [-1, 32, 39], [0, 32, 39], [1, 32, 40], [2, 33, 41], [3, 34, 42], [4, 35, 43 - w], [5, 36, 43], [6, 38, 42]]; g.part(tl.map(([j, a, b]) => [y + j, a, b]), m.b);
  g.part((long ? [[-13, 22, 30], [-12, 19, 33], [-11, 18, 34], [-10, 17, 34], [-9, 17, 33], [-8, 17, 32]] : [[-11, 20, 25], [-10, 18, 28], [-9, 17, 30], [-8, 16, 31]]).map(([j, a, b]) => [y + j, a, b + (j % 2 ? w : 0)]), m.b);
  const id = g.part(oval(20, y, 14, 9), m.f, { rim: true }); dress(g, L, m, 'side', id, 20, y); g.part(oval(20, y + 6, 8, 2.4), m.l, { flat: true, keep: true });
  g.part((w % 2 ? [[1, 22, 27], [2, 22, 29], [3, 23, 29], [4, 24, 28]] : [[1, 22, 26], [2, 22, 28], [3, 22, 29], [4, 23, 29], [5, 24, 28]]).map(([j, a, b]) => [y + j, a, b]), m.b, { rim: true });
  const x = 11, k = pose === 'sleep' || (pose === 'idle' && i === 6); if (k) { g.px(x, y - 1, m.k, 0); g.px(x + 1, y, m.k, 0); g.px(x + 2, y - 1, m.k, 0); } else g.stamp(x, y - 3, ['.kk.', 'sskk', 'skkk', 'kiik', '.kk.'], { k: [m.k, 0], i: [m.i, 2], s: [m.s, 2] }); g.px(7, y + 2, m.f, 0); g.px(8, y + 3, m.f, 0); g.px(9, y + 2, m.f, 0); for (let q = 0; q < 3; q++) g.px(13 + q, y + 3, m.p, 2); if (L.hat) hat(g, L.hat, 17, y - 8, L.hatColor);
}
const PLAN = { mammal, egg, bird, lizard, turtle, fish };
/** 一格畫面。帶外框，周圍是空的 */
export function drawPet(look, pose = 'idle', i = 0) {
  const L = full(look), g = new Pix(SIZE, SIZE), P = POSES[pose] ? pose : 'idle', m = { f: g.mat(L.fur), b: g.mat(L.fur2), c: g.mat(L.fur3 || L.fur2), w: g.mat(L.belly), l: g.mat(L.light || L.belly), e: g.mat(L.pink || '#F2B5AE'), n: g.mat(L.nose || '#E58F8B'), d: g.mat('#4A3A3C'), k: g.mat('#5B4048'), i: g.mat(L.eye), s: g.mat('#FFFFFF'), t: g.mat('#EE9A98'), p: g.mat(L.cheekColor || '#F6B6AC'), o: g.mat(L.beak || '#F2B24E') };
  (PLAN[L.plan] || mammal)(g, L, m, P, i % POSES[P].n); return g.outline();
}
