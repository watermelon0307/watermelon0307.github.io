// 房間那塊畫布：畫、搬、點。底（牆、地板、家具、燈）只有改了才重算；平常只重疊寵物那一小塊，二十秒沒人碰就停下來省電。
//
//   nestScene({ get: () => ({ data, season, pet, steps, edit, sel, drag 對方正在搬的 }), now, onpick(key), onput(key, piece), onpet, onphoto(key), onfloor([x, y]) })
import { Pix, hex, mix, show } from './pix.mjs';
import { CX, GY, petFrame } from './pet-draw.mjs';
import { GOODS } from './nest-goods.mjs';
import { OX, OY, PH, PW, S, WIN, area, blocked, compose, fit, isWall, lift, pieces, settle, toneOf, winOf } from './nest-room.mjs';
import { thumb } from './album-photos.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
/** 世界座標 → 畫布上第幾格 */
export const cell = (x, y, z = 0) => [OX + x - y, OY + (x + y) / 2 - z];
const BEDS = ['petbed', 'cabbagebed', 'cattree', 'berrypouf', 'zabuton', 'sofa', 'bed', 'canopybed', 'futon'];
/** 照片：拿原圖，等比例裁進相框 */
const shots = new Map();
const shotOf = (id, done) => { let s = shots.get(id); if (!s) { s = { im: null }; shots.set(id, s); thumb(id).then((u) => { const im = new Image(); im.onload = () => { s.im = im; for (const f of s.wait) f(); s.wait.clear(); }; im.src = u; }, () => { s.bad = true; }); s.wait = new Set(); } if (!s.im && !s.bad) s.wait.add(done); return s.im; };
/** 把照片畫進牆上的相框：照著牆的斜度，再用有深度的圖裁掉被擋住的地方 */
function hang(cv, r, d, k, done) {
  const list = pieces(d).filter(([, p]) => GOODS[p.k].photo && p.b); cv.width = PW * k; cv.height = PH * k; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
  for (const [key, p] of list) {
    const im = shotOf(p.b, done); if (!im) continue; const [w, , h] = GOODS[p.k].size, iw = w - 3.2, ih = h - 3.2, at = (u, z) => (p.r ? cell(1.6, p.x + w - u, p.y + z) : cell(p.x + u, 1.6, p.y + z)), a = at(1.6, h - 1.6), b = at(w - 1.6, h - 1.6), c = at(1.6, 1.6);
    const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const q = o.getContext('2d'), n = r.keys.indexOf(key), m = document.createElement('canvas'); m.width = PW; m.height = PH; const id = new ImageData(PW, PH), u = new Uint32Array(id.data.buffer); for (let i = 0; i < u.length; i++) if (r.L.id[i] === n && r.L.e[i] === 2) u[i] = 0xFF000000; m.getContext('2d').putImageData(id, 0, 0);
    q.setTransform((b[0] - a[0]) / iw * k, (b[1] - a[1]) / iw * k, 0, k, a[0] * k, a[1] * k); q.imageSmoothingQuality = 'high'; const f = Math.max(iw / im.width, ih / im.height), sw = iw / f, sh = ih / f; q.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, -.3, -.3, iw + .6, ih + .6); void c;
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-in'; q.imageSmoothingEnabled = false; q.drawImage(m, 0, 0, cv.width, cv.height);
    if (r.tone !== 'day') { q.globalCompositeOperation = 'source-atop'; q.fillStyle = r.tone === 'night' ? 'rgba(27,42,99,.34)' : 'rgba(240,144,92,.1)'; q.fillRect(0, 0, o.width, o.height); } g.drawImage(o, 0, 0);
  }
}

export function nestScene({ get, now, onpick, onput, onpet, onphoto, onfloor, onhold, label = '房間' }) {
  const el = document.createElement('div'), base = document.createElement('canvas'), pics = document.createElement('canvas'), live = document.createElement('canvas'); el.className = 'mnt-scene'; base.setAttribute('role', 'img'); base.setAttribute('aria-label', label); const box = document.createElement('div'); box.className = 'mnt-box'; box.append(base, pics, live); el.append(box);
  let css = 2, w = 0, dead = false, seen = true, timer = 0, r = null, key = '', drag = null, awake = performance.now(), px = 46, py = 70, path = null, rest = 0, face = false, petPix = null, ping = null; const top = new Pix(PW, PH);
  const size = () => { const W = el.clientWidth; if (!W) return false; w = W; const dpr = devicePixelRatio || 1; css = Math.max(1, Math.floor(Math.min(4.5, Math.min(W / (PW - 2), (innerHeight * .56) / PH)) * dpr)) / dpr; box.style.width = PW * css + 'px'; box.style.height = PH * css + 'px'; return true; };
  const others = (s) => (s.drag && s.data[s.drag.k] ? { ...s.data, [s.drag.k]: { ...s.data[s.drag.k], ...s.drag.p } } : s.data);
  function room(s) {
    const d = drag?.moved ? s.data : others(s), t = now(), tone = toneOf(d, t), k = JSON.stringify([d, tone, s.season, drag?.moved && [drag.key, drag.p], s.steps?.map((x) => [x.id, Math.round(x.k * 5)]), css]);
    if (k === key && r) return; key = k; const extra = drag?.moved ? [drag.key, drag.p] : null, dd = drag?.moved && drag.key === 'win' ? { ...d, win: drag.p } : d;
    r = compose(dd, { now: t, tone, season: s.season, steps: s.steps, skip: extra && drag.key !== 'win' ? drag.key : null, extra: extra && drag.key !== 'win' ? extra : null }); const p = new Pix(PW, PH); p.d = r.L.c; show(base, p, { css });
    const all = drag?.moved && drag.key !== 'win' ? { ...dd, [drag.key]: drag.p } : dd; hang(pics, r, all, Math.max(1, Math.round(css * (devicePixelRatio || 1))), () => { if (!dead) { key = ''; kick(); } }); pics.style.width = PW * css + 'px'; el.dataset.tone = tone;
  }
  // ---------- 寵物 ----------
  const open = (d, x, y) => { const a = [x - 7, y - 7, x + 7, y + 7]; return x > 9 && y > 9 && x < S - 7 && y < S - 7 && !pieces(d).some(([k, p]) => { const g = GOODS[p.k]; if (g.wall || g.rug || (g.small && lift(d, p, k))) return false; const b = area(p); return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; }); };
  const reach = (d, a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let i = 1; i <= n; i++) if (!open(d, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
  const nook = (d) => { for (const k of BEDS) { const hit = pieces(d).find(([, p]) => p.k === k); if (hit) { const a = area(hit[1]), z = { petbed: 5, cabbagebed: 6, cattree: 45, berrypouf: 9, zabuton: 3, sofa: 12, bed: 12, canopybed: 11, futon: 6 }[k]; return k === 'cattree' ? [a[0] + 6, a[1] + 6, z] : [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2 + (k.includes('bed') && k !== 'petbed' && k !== 'cabbagebed' ? 4 : 0), z]; } } return null; };
  const home = (d) => { if (open(d, px, py)) return; let best = null, bd = 1e9; for (let y = 10; y < S; y += 4) for (let x = 10; x < S; x += 4) { const D = (x - 50) ** 2 + (y - 72) ** 2; if (D < bd && open(d, x, y)) { bd = D; best = [x, y]; } } if (best) [px, py] = best; };
  function petting(s, t) {
    if (!s.pet) return null; let z = 0, act = 'idle'; const d = s.data;
    if (s.pet.asleep) { act = 'sleep'; path = null; const n = nook(d); if (n) { [px, py, z] = n; } else home(d); }
    else { if (path) { const f = (t - path.t) / path.ms; if (f >= 1) { [px, py] = path.b; path = null; rest = t + 4000 + (t * 7) % 6000; } else { px = path.a[0] + (path.b[0] - path.a[0]) * f; py = path.a[1] + (path.b[1] - path.a[1]) * f; act = 'walk'; } } else { home(d); if (t > rest && !still() && !s.edit) { rest = t + 5000; for (let i = 0; i < 8; i++) { const a = (t * .013 + i * 2.4) % 6.28, q = 16 + (t * .37 + i * 11) % 26; if (walk([px + Math.cos(a) * q, py + Math.sin(a) * q], t)) break; } } } }
    return { pix: petFrame(s.pet.spec, act, t, { mood: s.pet.mood }), x: px, y: py, z, flip: act === 'walk' && face };
  }
  const walk = (b, t = performance.now()) => { const d = get().data, a = [px, py]; if (!open(d, ...b) || !reach(d, a, b)) return false; face = b[0] - b[1] < a[0] - a[1]; path = { a, b, t, ms: Math.hypot(b[0] - a[0], b[1] - a[1]) * 90 }; return true; };
  function draw() {
    if (!w && !size()) return; const s = get(), t = performance.now(); room(s); top.d.fill(0); const L = r.L, q = petting(s, t), night = r.tone === 'night'; petPix = null;
    if (q && !drag?.moved) {
      const [X, Y] = cell(q.x, q.y, q.z).map(Math.round), T0 = (q.x + q.y) / 2, p = q.pix, j0 = Math.min(PH - 1, Math.max(0, Y - 3)) * PW + clampX(X), lit = night ? luma(L.c[j0]) : 1; petPix = new Set();
      if (!q.z) for (let y = -2; y <= 1; y++) for (let x = -9; x < 9; x++) if ((x / 9) ** 2 + (y / 2) ** 2 < 1) { const i = (Y + y) * PW + X + x; if (L.c[i] && L.t[i] <= T0 + 2) top.d[i] = 0x38281A20; }
      for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const c = p.d[j * p.w + (q.flip ? p.w - 1 - i : i)]; if (c >>> 24 < 255) continue; const x = X + i - CX, y = Y + j - GY; if (x < 0 || y < 0 || x >= PW || y >= PH) continue; const at = y * PW + x; if (T0 + (GY - j) * .5 + 5 < L.t[at]) continue; top.d[at] = night ? mix(c, NIGHT, .16 + .34 * (1 - lit)) : c; petPix.add(at); }
    }
    if (s.edit) { const k = drag?.key || s.sel, p = drag?.moved ? drag.p : k === 'win' ? winOf(s.data) : s.data[k]; if (p) mark(p, k, drag?.moved && drag.bad); }
    if (s.drag && s.data[s.drag.k]) ring(s.drag.k, hex('#E9A15B'));
    if (ping) { const f = (t - ping.t) / 900; if (f > 1) ping = null; else { const R = 3 + f * 9; for (let a = 0; a < 40; a++) { const [x, y] = cell(ping.x + Math.cos(a / 40 * 6.283) * R, ping.y + Math.sin(a / 40 * 6.283) * R).map(Math.round), i = y * PW + x; if (L.c[i] && L.id[i] === 0) top.d[i] = f < .6 ? 0xFFFFFFFF : 0x90FFFFFF; } } }
    show(live, top, { css });
  }
  const NIGHT = hex('#1B2A63'), luma = (c) => Math.min(1, ((c & 255) + (c >> 8 & 255) + (c >> 16 & 255)) / 520), clampX = (x) => Math.max(0, Math.min(PW - 1, x));
  const ring = (k, c) => { const n = r.keys.indexOf(k), I = r.L.id; if (n < 1) return; for (let y = 1; y < PH - 1; y++) for (let x = 1; x < PW - 1; x++) { const i = y * PW + x; if (I[i] !== n && !petPix?.has(i) && (I[i - 1] === n || I[i + 1] === n || I[i - PW] === n || I[i + PW] === n)) top.d[i] = c; } };
  /** 選到的那一件：外圈一條線，腳下畫出佔多大 */
  function mark(p, k, bad) {
    const c = bad ? hex('#D8604F') : 0xFFFFFFFF, g = k === 'win' ? { size: [WIN[0], 0, WIN[1]], wall: true } : GOODS[p.k]; if (!g) return; const line = (a, b) => { const A = cell(...a), B = cell(...b), n = Math.ceil(Math.max(Math.abs(B[0] - A[0]), Math.abs(B[1] - A[1]), 1)); for (let i = 0; i <= n; i++) { const x = Math.round(A[0] + (B[0] - A[0]) * i / n), y = Math.round(A[1] + (B[1] - A[1]) * i / n), j = y * PW + x; if (!petPix?.has(j) && x >= 0 && y >= 0 && x < PW && y < PH && (g.wall || r.L.id[j] === 0 || GOODS[(k !== 'win' && r.keys[r.L.id[j]] && (get().data[r.keys[r.L.id[j]]] || p).k) || 'sofa']?.rug)) top.d[j] = c; } };
    if (g.wall) { const a = p.x - 1, b = p.x + g.size[0] + 1, l = p.y - 1, h = p.y + g.size[2] + 1, at = (u, z) => (p.r ? [0, u, z] : [u, 0, z]); line(at(a, l), at(b, l)); line(at(b, l), at(b, h)); line(at(b, h), at(a, h)); line(at(a, h), at(a, l)); return; }
    if (!g.small || !lift(get().data, p, k)) { const [a, b, x, y] = area(p), q = 1.5; line([a - q, b - q], [x + q, b - q]); line([x + q, b - q], [x + q, y + q]); line([x + q, y + q], [a - q, y + q]); line([a - q, y + q], [a - q, b - q]); } ring(k, c);
  }
  // ---------- 時鐘 ----------
  const tick = () => { timer = 0; if (dead) return; const busy = drag || path || ping; if (seen && !document.hidden && el.isConnected) draw(); if (!still() && (busy || performance.now() - awake < 20000)) timer = setTimeout(() => requestAnimationFrame(tick), busy ? 60 : 140); };
  const kick = () => { awake = performance.now(); if (!timer && !dead) timer = requestAnimationFrame(tick); };
  const io = new IntersectionObserver((l) => { seen = l[l.length - 1].isIntersecting; if (seen) kick(); }); io.observe(el); const ro = new ResizeObserver(() => { if (size()) { key = ''; kick(); } }); ro.observe(el);
  // ---------- 手指 ----------
  const spot = (e) => { const b = box.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * PW, (e.clientY - b.top) / b.height * PH]; };
  const hit = (X, Y) => { const at = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= PW || y >= PH ? null : petPix?.has(y * PW + x) ? 'pet' : r.keys[r.L.id[y * PW + x]]; }; for (const q of [0, 2, 4]) for (let a = 0; a < (q ? 8 : 1); a++) { const k = at(X + Math.cos(a * .785) * q, Y + Math.sin(a * .785) * q); if (k) return k; } return null; };
  const floorAt = (X, Y) => { const sx = X - OX, sy = Y - OY; return [sy + sx / 2, sy - sx / 2]; };
  const winHit = (X, Y) => { const n = winOf(get().data), u = n.r ? OX - X : X - OX, z = u / 2 - (Y - OY); return u > n.x - 1 && u < n.x + WIN[0] + 1 && z > n.y - 1 && z < n.y + WIN[1] + 1; };
  /** 手指在牆上的哪裡：過了牆角就換到另一面 */
  const wallAt = (X, Y) => { const sx = X - OX, rr = sx < 0 ? 3 : 0, u = Math.abs(sx); return { r: rr, u, z: u / 2 - (Y - OY) }; };
  live.addEventListener('pointerdown', (e) => {
    if (e.button || !r) return; kick(); const s = get(); if (!s.edit) return; const [X, Y] = spot(e); let k = hit(X, Y); if (k === 'pet') k = null; if (!k && winHit(X, Y) && r.L.id[Math.round(Y) * PW + Math.round(X)] === 0) k = 'win'; if (!k) { drag = { none: true, x: e.clientX, y: e.clientY }; return; }
    const p = k === 'win' ? winOf(s.data) : s.data[k]; if (!p) return; const wall = k === 'win' || isWall(p), a = wall ? wallAt(X, Y) : floorAt(X, Y);
    drag = { key: k, p, wall, off: wall ? [a.u - p.x, a.z - p.y, a.r === (p.r ? 3 : 0)] : [a[0] - p.x, a[1] - p.y], x: e.clientX, y: e.clientY, id: e.pointerId }; try { live.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
  });
  live.addEventListener('pointermove', (e) => {
    if (!drag || drag.none || e.pointerId !== drag.id) return; if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return; if (!drag.moved) { drag.moved = true; onhold?.(true); } const [X, Y] = spot(e), d = get().data;
    if (drag.wall) { const a = wallAt(X, Y); let p = { ...drag.p, r: a.r, x: a.u - (drag.off[2] ? drag.off[0] : 0), y: a.z - drag.off[1] }; if (drag.key === 'win') p = { r: a.r, x: Math.round(Math.max(2, Math.min(S - WIN[0] - 2, p.x))), y: Math.round(Math.max(12, Math.min(27, p.y))) }; else p = fit(p); drag.p = p; }
    else { const [x, y] = floorAt(X, Y); drag.p = fit({ ...drag.p, x: x - drag.off[0], y: y - drag.off[1] }); drag.bad = blocked(d, drag.p, drag.key); }
    onhold?.(drag.key, drag.p); kick();
  });
  const up = (e) => {
    const g = drag; drag = null; if (!g) return; if (g.none) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) onpick(null); live.__did = performance.now(); return; }
    live.__did = performance.now(); if (g.moved) { onhold?.(false); if (e.type === 'pointercancel') { key = ''; kick(); return; } onput(g.key, g.key === 'win' ? g.p : settle(get().data, g.p, g.key)); } else onpick(g.key); key = ''; kick();
  };
  live.addEventListener('pointerup', up); live.addEventListener('pointercancel', up);
  live.addEventListener('click', (e) => { if (!r || performance.now() - (live.__did || -999) < 60) return; kick(); const s = get(); if (s.edit) return; const [X, Y] = spot(e), k = hit(X, Y); if (k === 'pet') { onpet?.(); return; } if (k && s.data[k]?.b) { onphoto?.(k); return; } const f = floorAt(X, Y); if (f[0] > 0 && f[1] > 0 && f[0] < S && f[1] < S) { ping = { x: f[0], y: f[1], t: performance.now() }; if (s.pet && !s.pet.asleep) walk(f); onfloor?.(f); } });
  return { el, box, draw: () => { kick(); }, reset: () => { key = ''; kick(); }, css: () => css, ping(x, y) { ping = { x, y, t: performance.now() }; kick(); }, stop() { dead = true; clearTimeout(timer); cancelAnimationFrame(timer); io.disconnect(); ro.disconnect(); } };
}
