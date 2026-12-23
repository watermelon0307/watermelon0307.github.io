// 寵物住的那一角：牆、窗、地板、地毯，跟著真的時間和季節變；寵物在裡面走動、睡覺、做動作。
//
//   const s = petScene({ get: () => ({ spec, mood, asleep, shelf }), label: '麻糬', onpat: (n) => … });
//   box.append(s.el); s.act('eat', { food: 'carrot' }); s.stop();
//
// 省電：一秒畫 12 格就夠（像素畫），看不到、切到背景、關掉動態就停；停下來時仍然是一張完整的圖。
import { Pix, hex, mix, show, sprite, step } from './pix.mjs';
import { thing } from './things.mjs';
import { ACTS, CX, GY, petFrame } from './pet-draw.mjs';

const TONES = {
  dawn: { wall: '#E5E4EC', low: '#D8D5E0', floor: '#D8C2A8', line: '#C8AE91', rug: '#F3ECE6', ring: '#B9AFC6', frame: '#FFFFFF', cloth: '#F6EEEC', sky: ['#A9BEDB', '#C9CDE2', '#EBD3D3', '#F7DFC8'], hill: '#A9B8C2' },
  day: { wall: '#E2EAF1', low: '#D3DEE9', floor: '#DCC7A9', line: '#CBB391', rug: '#F6F1EA', ring: '#A9BFD5', frame: '#FFFFFF', cloth: '#F8F4EE', sky: ['#A9CDE6', '#BEDAEC', '#D3E6F1', '#E6F0F3'], hill: '#9FC0A2' },
  dusk: { wall: '#D8CDD4', low: '#C9BBC6', floor: '#CBAA8E', line: '#B99579', rug: '#EFE3DC', ring: '#A894AE', frame: '#F8F0EC', cloth: '#EBDAD5', sky: ['#7E92BF', '#B79CB9', '#E3A9A3', '#F4CB9E'], hill: '#8C8AA0' },
  night: { wall: '#475570', low: '#3D4A63', floor: '#6E5E5A', line: '#5E504D', rug: '#8695AE', ring: '#617190', frame: '#8D9AB2', cloth: '#5C6A87', sky: ['#1A2440', '#223052', '#2D3D61', '#3B4C70'], hill: '#25324C' }
};
/** 幾點是什麼天色 */
export const toneAt = (now) => { const d = new Date(now), h = d.getHours() + d.getMinutes() / 60; return h < 5 || h >= 18.6 ? 'night' : h < 7.2 ? 'dawn' : h < 16.8 ? 'day' : 'dusk'; };
const GROUND = [[0, '#EAF0E0', '#C7D6B2'], [1, '#CFE3C0', '#8DB57C'], [2, '#E8D6B4', '#C99A63'], [3, '#F4F7FA', '#D6E0EA']];   // 春夏秋冬的山坡

/** 靜態的底。w、h 是格數；gy 是寵物踩的那條線；shelf 架上放的小東西。高出來的部分是牆，東西都靠地板那一邊 */
export function roomBack(w, h, { tone = 'day', season = 3, gy = h - 11, shelf = [], clear = 0 } = {}) {
  const T = Object.fromEntries(Object.entries(TONES[tone]).map(([k, v]) => [k, Array.isArray(v) ? v.map(hex) : hex(v)])), p = new Pix(w, h), mid = Math.floor(w / 2), line = gy - 15, up = line - 50;
  p.rect(0, 0, w, line, T.wall); p.rect(0, line - 11, w, 11, T.low); p.rect(0, line - 12, w, 1, step(T.wall, .04)); for (let x = mid % 9; x < w; x += 9) p.rect(x, line - 10, 1, 8, step(T.low, -.025)); p.rect(0, line - 2, w, 2, step(T.low, -.05));
  p.rect(0, line, w, h - line, T.floor); for (let y = line + 4, k = 0; y < h; y += 4 + k, k++) { p.rect(0, y, w, 1, T.line); for (let x = (k * 17 + 5) % 23; x < w; x += 23) p.rect(x, y - 3 - (k ? k - 1 : 0), 1, 3 + (k ? k - 1 : 0), T.line); }
  // 窗：外面的天空、山坡
  const wy = Math.max(up + 7, clear), W = { x: Math.max(5, mid - 34), y: wy, w: 28, h: up + 39 - wy }; glass(p, W, T, tone, season);
  p.rect(W.x - 2, W.y - 2, W.w + 4, 2, T.frame); p.rect(W.x - 2, W.y, 2, W.h, T.frame); p.rect(W.x + W.w, W.y, 2, W.h, step(T.frame, -.05)); p.rect(W.x - 3, W.y + W.h, W.w + 6, 2, T.frame); p.rect(W.x - 3, W.y + W.h + 2, W.w + 6, 1, step(T.wall, -.08));
  p.rect(W.x + W.w / 2 - 1, W.y, 2, W.h, T.frame); p.rect(W.x, W.y + 13, W.w, 1, T.frame);
  for (let i = 0; i < 6; i++) { const len = W.h - 1 - (i > 3 ? (i - 3) * 6 : 0); p.rect(W.x + i, W.y, 1, len, i % 2 ? T.cloth : step(T.cloth, -.05)); p.rect(W.x + W.w - 1 - i, W.y, 1, len, i % 2 ? step(T.cloth, -.03) : step(T.cloth, -.07)); }
  // 照進來的光
  if (tone !== 'night') for (let y = line + 1; y < h; y++) for (let x = 0; x < w; x++) { const a = x - W.x - 7 - (y - line) * .9; if (a > 0 && a < 24 && Math.abs(a - 12) > 1) p.set(x, y, mix(p.get(x, y), hex(tone === 'dusk' ? '#FFD9A8' : '#FFFFFF'), .22)); }
  // 地毯
  for (let y = -6; y < 7; y++) for (let x = -31; x < 31; x++) { const r = ((x + .5) / 30) ** 2 + ((y + .5) / 6) ** 2; if (r < 1) p.set(mid + x, gy + 2 + y, r > .84 ? step(T.rug, -.06) : r > .56 && r < .68 ? T.ring : T.rug); else if (r < 1.12 && y > 0) p.set(mid + x, gy + 2 + y, T.line); }
  // 架子：放牠最近找到的兩樣
  const dim = (q) => (tone === 'night' ? q.tint((c) => mix(c, hex('#33405C'), .28)) : q), wood = step(T.floor, -.06), dark = step(T.floor, -.16);
  const sx = Math.min(w - 31, mid + 8), sy = up + 31; p.rect(sx, sy, 26, 2, wood); p.rect(sx, sy + 2, 26, 1, dark); p.rect(sx + 3, sy + 3, 2, 3, dark); p.rect(sx + 21, sy + 3, 2, 3, dark);
  if (!shelf.length) plant(p, sx + 17, sy, 5, dim); else { let at = sx + 25; for (const k of shelf.slice(0, 2)) { const q = thing(k); if (!q || at - q.w < sx - 1) break; at -= q.w; p.blit(dim(q), at, sy - q.h); at -= 1; } }
  if (w > 124) { plant(p, mid + 45, gy - 6, 11, dim); }   // 平板：兩邊空得下
  return { pix: p, win: W, T };
}
const LEAF = [0x5F9A6B, 0x4C7F5A, 0x7FB886].map((n) => hex('#' + n.toString(16)));
function plant(p, x, base, r, dim) {
  const q = new Pix(r * 4 + 2, r * 4 + 4), cx = r * 2 + 1, by = q.h - 1, pot = hex('#C98D6B');
  for (let i = -3; i <= 3; i++) { const ang = i * .42, n = Math.round(r * (1.9 - Math.abs(i) * .22)); for (let s = 0; s < n; s++) { const f = s / n, X = Math.round(cx + Math.sin(ang) * s * (1 + f * .3)), Y = Math.round(by - r * .9 - Math.cos(ang) * s + f * f * Math.abs(i) * 1.2), wd = f > .25 && f < .85 ? 1 : 0; q.rect(X - wd, Y, 1 + wd * 2, 1, LEAF[(i + 9) % 3]); } }
  const pw = Math.max(3, Math.round(r * .62)), ph = Math.max(3, Math.round(r * .9)); for (let y = 0; y < ph; y++) { const n = pw - Math.floor(y / 3); q.rect(cx - n, by - ph + 1 + y, n * 2, 1, y === 0 ? step(pot, .05) : pot); q.rect(cx + n - 1, by - ph + 1 + y, 1, 1, step(pot, -.08)); }
  p.blit(dim(q), x - cx, base - q.h);
}
function glass(p, W, T, tone, season) {
  const n = T.sky.length; for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) { const f = y / W.h * n, i = Math.min(n - 1, Math.floor(f)), up = f - i > .72 && i < n - 1 && (x + y) % 2; p.set(W.x + x, W.y + y, T.sky[up ? i + 1 : i]); }
  const g = GROUND[season], night = tone === 'night', far = night ? T.hill : mix(hex(g[2]), T.sky[2], .45), hill = night ? step(T.hill, .05) : hex(g[1]);
  for (let x = 0; x < W.w; x++) { const a = Math.round(9 + 3 * Math.sin(x * .22 + 1)), b = Math.round(5 + 2 * Math.sin(x * .17 + 3.6)); for (let y = 0; y < a; y++) p.set(W.x + x, W.y + W.h - 1 - y, far); for (let y = 0; y < b; y++) p.set(W.x + x, W.y + W.h - 1 - y, hill); }
  if (night) { for (const [x, y] of [[8, 5], [13, 9], [19, 4], [23, 16], [9, 18], [17, 20]]) p.set(W.x + x, W.y + y, hex('#E9EEF8')); const m = hex('#F6EBC4'); for (let y = -3; y < 4; y++) for (let x = -3; x < 4; x++) if (x * x + y * y < 12 && (x - 2) ** 2 + (y + 1) ** 2 > 6) p.set(W.x + 18 + x, W.y + 8 + y, m); }
  else { const c = tone === 'day' ? 0xFFFFFFFF : hex(tone === 'dusk' ? '#F8DCC6' : '#FBF0EE'); for (const [x, y, w] of [[9, 8, 8], [11, 7, 4], [17, 17, 6], [18, 16, 3]]) p.rect(W.x + x, W.y + y, w, 1, c); }
}
const SPECK = [['#F6BFCB', 5, .5], null, ['#D98A4E', 5, .8], ['#FFFFFF', 11, .35]];
/** 窗外飄的東西：春天花瓣、秋天葉子、冬天的雪；夏天沒有 */
export function drift(p, win, season, t, tone) {
  const s = SPECK[season]; if (!s) return; const c = tone === 'night' ? mix(hex(s[0]), hex('#8FA0C0'), .35) : hex(s[0]);
  for (let i = 0; i < s[1]; i++) { const f = (t / (5200 + i * 530) + i * .37) % 1, x = Math.round((i * 7.3 + f * 9 * s[2] + Math.sin(t / 900 + i) * 1.4) % win.w), y = Math.round(f * win.h), X = win.x + x, Y = win.y + y; if (x < 6 || x > win.w - 7 || Math.abs(x - win.w / 2) < 1.5 || y === 13 || y >= win.h) continue; p.set(X, Y, c); }
}
/** 想什麼的泡泡：白底、一個小圖 */
const INK = { o: hex('#8C9BB0'), W: 0xFFFFFFFF, B: hex('#7FA5C9'), b: hex('#5E84A8'), F: hex('#B98655'), f: hex('#D4A878'), R: hex('#E07B6E'), r: hex('#F6B0A5'), w: hex('#9CC7E4'), H: hex('#E48A9C') };
const WANT = {
  feed: ['..FfFFfF..', '.FFfFFfFF.', 'BBBBBBBBBB', '.BBBBBBBb.', '..bbbbbb..'], play: ['..RRRR..', '.RrRRWW.', 'RrRRWWWR', 'RRWWWWRR', '.WWWWRR.', '..WRRR..'],
  wash: ['.www......', 'w...w.ww..', 'w...ww..w.', 'w...ww..w.', '.www..ww..'], pat: ['.HH..HH.', 'HHHHHHHH', 'HHHHHHHH', '.HHHHHH.', '..HHHH..', '...HH...']
}, bubbles = new Map();
function bubble(want) {
  if (bubbles.has(want)) return bubbles.get(want); const q = sprite(WANT[want], INK), p = new Pix(20, 19);
  p.rect(3, 1, 14, 12, INK.W); p.rect(2, 2, 16, 10, INK.W); p.rect(1, 3, 18, 8, INK.W); p.rect(5, 13, 3, 1, INK.W); p.rect(4, 14, 2, 1, INK.W); p.outline(INK.o); p.rect(2, 16, 2, 2, INK.o);
  p.blit(q, 10 - (q.w >> 1), 7 - (q.h >> 1)); bubbles.set(want, p); return p;
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
/** 活的那一角。get() → { spec, mood（face）, want, asleep, shelf, season }；沒有寵物時 spec 給 null（空的墊子） */
export function petScene({ get, now = Date.now, label = '寵物', onpat, onwant, tall = 88, clear = 82 }) {
  const cv = document.createElement('canvas'), el = document.createElement('div'); el.className = 'mpt-scene'; cv.setAttribute('role', 'img'); el.append(cv);
  let css = 5, w = 0, h = 0, back = null, key = '', act = 'idle', since = 0, opt = {}, dead = false, seen = true, timer = 0, frame = null, x = 0, from = 0, to = 0, go = 0, rest = performance.now() + 5000, flip = false, spot = null;
  const size = () => {
    const W = el.clientWidth; if (!W) return false; const dpr = devicePixelRatio || 1, k = Math.max(1, Math.round((W > 560 ? 6 : W < 340 ? 4 : 5) * dpr)); css = k / dpr;
    const a = Math.ceil(W / css), b = Math.round((el.clientHeight || tall * css) / css); if (a !== w || b !== h) { w = a; h = b; key = ''; frame = new Pix(w, h); } return true;
  };
  const run = (a, o = {}) => { act = a; since = performance.now(); opt = o; if (still()) draw(); };
  function draw() {
    if (!w && !size()) return; const s = get(), tone = toneAt(now()), nk = [w, h, tone, s.season, (s.shelf || []).join()].join('|'), t = performance.now();
    if (nk !== key) { key = nk; back = roomBack(w, h, { tone, season: s.season, shelf: s.shelf, clear: el.closest('html.wos-wide') ? 0 : Math.round(clear / css) }); el.dataset.tone = tone; }
    frame.d.set(back.pix.d); drift(frame, back.win, s.season, t, tone);
    const base = Math.floor(w / 2), gy = h - 11;
    if (s.spec) {
      let a = act; const long = ACTS[a]; if (long && t - since > long) { if (a !== 'pat' && a !== 'no' && a !== 'happy') run('happy'); else run('idle'); a = act; }
      if (a === 'idle') a = s.asleep ? 'sleep' : s.mood === 'sad' ? 'sad' : 'idle';
      const lively = a === 'idle' && !still();   // 偶爾走兩步，換個位置坐
      if (lively && !go && t > rest) { from = x; to = Math.round((((t / 97) % 1) * 2 - 1) * 13); if (Math.abs(to - from) < 5) to = from > 0 ? from - 9 : from + 9; go = t; flip = to < from; }
      if (go) { const f = (t - go) / (Math.abs(to - from) * 105); if (f >= 1 || !lively) { x = f >= 1 ? to : x; go = 0; flip = false; rest = t + 6000 + (t % 5000); } else { x = Math.round(from + (to - from) * f); a = 'walk'; } }
      const q = petFrame(s.spec, a, t, { since, mood: s.mood, food: opt.food || 'meal' }); frame.blit(q, base - CX + x, gy - GY, { flip: flip && a === 'walk' }); spot = { x: base + x, a };
      if (s.want && (act === 'idle') && a !== 'walk') { const b = bubble(s.want), bx = Math.min(w - b.w - 1, base + x + 13), by = gy - 45 - 5 + (Math.floor(t / 900) % 2); frame.blit(b, bx, by); spot.b = [bx, by, b.w, b.h]; }
    }
    show(cv, frame, { css });
  }
  const tick = () => { timer = 0; if (dead) return; if (seen && !document.hidden && el.isConnected) draw(); if (!still()) timer = setTimeout(() => requestAnimationFrame(tick), 80); };
  const wake = () => { if (!timer && !dead) tick(); };
  const io = new IntersectionObserver((l) => { seen = l[l.length - 1].isIntersecting; }); io.observe(el); const ro = new ResizeObserver(() => { if (size()) draw(); wake(); }); ro.observe(el);
  // 摸：碰到牠就算一下，停手之後一起送出
  let n = 0, wait = 0; const flush = () => { clearTimeout(wait); wait = 0; if (n) { const k = n; n = 0; onpat?.(k); } };
  const pat = () => { n++; if (act !== 'pat') run('pat'); else since = Math.max(since, performance.now() - 900); if (still()) draw(); clearTimeout(wait); wait = setTimeout(flush, 900); };
  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect(), k = r.width / w, X = (e.clientX - r.left) / k, Y = (e.clientY - r.top) / k, b = spot?.b; if (!spot) return;
    if (b && X >= b[0] && X <= b[0] + b[2] && Y >= b[1] && Y <= b[1] + b[3]) { onwant?.(); return; }
    if (Math.abs(X - spot.x) < 20 && Y > h - 11 - 46) pat();
  });
  return { el, act: run, pat, draw: () => { if (still() || !timer) draw(); }, label: (t) => cv.setAttribute('aria-label', t || label), stop() { flush(); dead = true; clearTimeout(timer); io.disconnect(); ro.disconnect(); } };
}
