// 小屋的畫面：把 pixel/ 畫好的格子放進 canvas，整數倍、不模糊。寵物自己決定要坐、走、睡；你記了餵食牠就去吃，點牠會開心。
// 這裡的樣子只反映已經記下的事，漏記不會讓牠生病或難過。關掉動態效果時停在一格。
import { html, useRef, useEffect, useState } from '../../core/lib.mjs';
import { paint } from '../../pixel/grid.mjs';
import { drawPet, POSES, SIZE, full } from '../../pixel/pet.mjs';
import { drawRoom, fx, shadow, H, FLOOR, FREE, FURNITURE, THEMES } from '../../pixel/room.mjs';
import { today, hm } from '../../core/time.mjs';
import { reduced } from '../../core/ui.mjs';
import * as D from './data.mjs';

const dpr = () => Math.min(3, window.devicePixelRatio || 1), bake = (g) => { const c = document.createElement('canvas'); c.width = g.w; c.height = g.h; paint(c.getContext('2d'), g); return c; };
const frames = new Map(), keyOf = (l) => JSON.stringify(l);
/** 一格寵物，畫過就留著 */
export function frame(look, pose, i) { const k = keyOf(look) + pose + i; let c = frames.get(k); if (!c) { if (frames.size > 900) frames.clear(); frames.set(k, c = bake(drawPet(look, pose, i))); } return c; }
/** 節日與生日的小打扮：只有沒戴別的時候才加 */
export function dressed(p, on = today()) { const l = { ...p.look, species: p.species }; if (D.isBirthday(p, on)) l.hat = 'party'; else if (/-12-2[3-6]$/.test(on)) { l.hat ||= 'santa'; if (!l.collar) { l.collar = 'scarf'; l.collarColor = '#D9605B'; } } return l; }

const CROP = { mammal: [8, 7, 32], egg: [6, 17, 36], bird: [7, 14, 34], lizard: [2, 20, 26], turtle: [2, 18, 30], fish: [4, 12, 34] };
/** 大頭 */
export function PetFace({ pet, look = pet && dressed(pet), size = 44, class: c, whole }) {
  const r = useRef(), k = keyOf(look), px = Math.round(size * dpr());
  useEffect(() => { const x = r.current.getContext('2d'), L = full(look), [a, b, n] = whole ? [0, 0, SIZE] : CROP[L.plan] || CROP.mammal, s = Math.max(1, Math.round(px / n)), off = Math.round((n * s - px) / 2); x.imageSmoothingEnabled = false; x.clearRect(0, 0, px, px); x.drawImage(frame(look, 'idle', 0), -a * s - off, -b * s - off, SIZE * s, SIZE * s); }, [k, px, whole]);
  return html`<canvas ref=${r} class=${c} width=${px} height=${px} style=${{ width: size + 'px', height: size + 'px' }} aria-hidden="true" />`;
}
/** 全身，會動 */
export function PetBody({ look, pose = 'idle', scale = 3, class: c, label }) {
  const r = useRef(), k = keyOf(look), css = SIZE * scale, d = dpr(), s = Math.max(1, Math.round(scale * d));
  useEffect(() => { const x = r.current.getContext('2d'), P = POSES[pose] || POSES.idle; let i = 0, t; const step = () => { x.imageSmoothingEnabled = false; x.clearRect(0, 0, SIZE * s, SIZE * s); x.drawImage(frame(look, pose, i), 0, 0, SIZE * s, SIZE * s); i = (i + 1) % P.n; if (!reduced.peek()) t = setTimeout(step, P.ms); }; step(); return () => clearTimeout(t); }, [k, pose, s]);
  return html`<canvas ref=${r} class=${c} width=${SIZE * s} height=${SIZE * s} style=${{ width: css + 'px', height: css + 'px' }} role=${label ? 'img' : undefined} aria-label=${label} aria-hidden=${label ? undefined : 'true'} />`;
}
/** 一間房間的縮圖 */
export function RoomThumb({ theme, items = FREE, w = 120 }) { const r = useRef(), k = theme + items.join(); useEffect(() => { const c = r.current, g = drawRoom({ theme, items, w }); c.width = w; c.height = H; paint(c.getContext('2d'), g); }, [k, w]); return html`<canvas ref=${r} class="mf-thumb" aria-hidden="true" />`; }

// ---------- 會動的小屋 ----------
const night = () => { const h = +hm().slice(0, 2); return h >= 19 || h < 6; }, sleepy = () => { const h = +hm().slice(0, 2); return h >= 23 || h < 6; }, R = Math.random, pick = (l) => l[Math.floor(R() * l.length)];
class Actor {
  constructor(p, x) { this.id = p.id; this.look = dressed(p); this.k = keyOf(this.look); this.plan = full(this.look).plan; this.x = x; this.home = x; this.pose = 'idle'; this.t = 0; this.left = 1500 + R() * 2500; this.dir = 1; this.fx = []; this.queue = []; }
  set(pose, ms) { this.pose = pose; this.t = 0; this.left = ms; }
  /** 走到某處再做某件事 */
  to(x, then, ms = 4200) { this.goal = x; this.then = [then, ms]; if (Math.abs(x - this.x) < 2) { this.goal = null; this.set(then, ms); } else this.set('walk', 1e9); }
  pop(kind, color) { this.fx.push({ kind, color, t: 0, dx: 10 + R() * 8 - (R() < 0.5 ? 34 : 0) }); }
  next(w, all) {
    if (this.queue.length) { const q = this.queue.shift(); return q.at ? this.to(q.at(w), q.pose, q.ms) : this.set(q.pose, q.ms); }
    if (sleepy()) return this.set('sleep', 20000); const others = all.filter((a) => a !== this), z = R();
    if (others.length && z < 0.12) { const o = pick(others); if (o.pose === 'sleep') { this.to(clampX(o.x + (this.x < o.x ? -30 : 30), w), 'sleep', 9000); } else { o.set('play', 1600); this.to(clampX(o.x + (this.x < o.x ? -34 : 34), w), 'play', 2600); } return; }
    if (z < 0.42) return this.set('idle', 3000 + R() * 5000); if (z < 0.62) return this.to(clampX(w * (0.2 + R() * 0.6), w), 'idle', 3500); if (z < 0.74) return this.set('groom', 3200); if (z < 0.86) return this.set('curious', 2600); if (z < 0.93) return this.set('play', 2000); return this.set('sleep', 9000 + R() * 6000);
  }
  step(dt, w, all) {
    this.t += dt; this.left -= dt; if (this.pose === 'walk' && this.goal != null) { this.dir = this.goal < this.x ? 1 : -1; const v = dt * 0.024; if (Math.abs(this.goal - this.x) <= v) { this.x = this.goal; this.goal = null; this.set(...this.then); } else this.x -= this.dir * v; }
    if (this.pose === 'sleep' && Math.floor(this.t / 1500) !== Math.floor((this.t - dt) / 1500)) this.pop('zz', '#9FB4E0'); if (this.pose === 'happy' && Math.floor(this.t / 420) !== Math.floor((this.t - dt) / 420)) this.pop('heart', '#F29CA8');
    for (const f of this.fx) f.t += dt / 1600; this.fx = this.fx.filter((f) => f.t < 1); if (this.left <= 0) this.next(w, all);
  }
  get i() { const P = POSES[this.pose]; return Math.floor(this.t / P.ms) % P.n; }
}
const clampX = (x, w) => Math.max(26, Math.min(w - 26, x));
/** pets：住在一起的；focus：主角。onPet 點到誰 */
export function Stage({ pets, focus, room = {}, height, onPet, still, label }) {
  const r = useRef(), box = useRef(), S = useRef({ actors: [] }), [w, setW] = useState(0), ids = pets.map((p) => p.id + keyOf(dressed(p))).join('|'), items = room.items || FREE, rk = `${room.theme}|${items.join()}|${night()}`;
  useEffect(() => { const el = box.current, ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  const d = dpr(), want = height || (w < 560 ? 216 : Math.min(330, Math.round(w * 0.42))), k = Math.max(1, Math.round((want * d) / H)), LW = Math.max(150, Math.ceil((w * d) / k));
  useEffect(() => { S.current.bg = w ? bake(drawRoom({ theme: room.theme || 'warm', items, w: LW, night: night() })) : null; S.current.dark = THEMES[room.theme]?.floor2 || THEMES.warm.floor2; S.current.draw?.(); }, [rk, LW, w > 0]);
  useEffect(() => {
    const had = S.current.actors, order = focus ? [...pets].sort((a, b) => (a.id === focus) - (b.id === focus)) : pets, n = order.length;
    S.current.actors = order.map((p, i) => { const mid = p.id === focus || n === 1, x = mid ? LW / 2 : clampX(LW / 2 + (i % 2 ? 1 : -1) * (34 + 16 * (i >> 1)), LW), o = had.find((a) => a.id === p.id), a = new Actor(p, o ? o.x : x); if (sleepy()) a.set('sleep', 20000); else if (!o) a.set('greet', 1800); return a; });
    S.current.draw?.();
  }, [ids, focus, LW]);
  useEffect(() => {
    if (!w) return; const x = r.current.getContext('2d'), s = S.current; let raf = 0, was = 0, seen = true, acc = 0; const FXC = new Map(), look = (f) => { const q = f.t < 0.5 ? 0 : f.t < 0.75 ? 0.6 : 0.9, key = f.kind + f.color + q; if (!FXC.has(key)) FXC.set(key, bake(fx(f.kind, f.color, q))); return FXC.get(key); };
    s.draw = () => { if (!s.bg) return; x.imageSmoothingEnabled = false; x.setTransform(k, 0, 0, k, 0, 0); x.drawImage(s.bg, 0, 0); if (!s.sh || s.shc !== s.dark) { s.sh = bake(shadow(28, s.dark)); s.shc = s.dark; }
      for (const a of s.actors) { const c = frame(a.look, a.pose, a.i), X = Math.round(a.x - SIZE / 2), Y = a.plan === 'fish' ? FLOOR - 52 : FLOOR - 45; if (a.plan !== 'fish') x.drawImage(s.sh, Math.round(a.x) - 14, FLOOR - 1); if (a.dir < 0 && a.pose === 'walk') { x.save(); x.translate(X + SIZE, Y); x.scale(-1, 1); x.drawImage(c, 0, 0); x.restore(); } else x.drawImage(c, X, Y); for (const f of a.fx) x.drawImage(look(f), Math.round(a.x + f.dx), Math.round(FLOOR - 40 - f.t * 16)); } };
    s.draw(); if (still || reduced.peek()) return; const loop = (t) => { raf = requestAnimationFrame(loop); const dt = Math.min(120, t - (was || t)); was = t; acc += dt; if (!seen || acc < 48) return; for (const a of s.actors) a.step(acc, LW, s.actors); acc = 0; s.draw(); };
    raf = requestAnimationFrame(loop); const io = new IntersectionObserver((e) => { seen = e[0].isIntersecting; }); io.observe(r.current); return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [w, k, LW, still]);
  // 剛記了吃飯、喝水、玩：牠也去做一次
  useEffect(() => { const h = (e) => { const a = S.current.actors.find((o) => o.id === e.detail.id); if (!a) return; const bowl = LW / 2 + FURNITURE.bowl.at; const m = { feed: ['eat', bowl + 12], water: ['drink', bowl + 26], play: ['play'], walk: ['play'], sleep: ['sleep'], brush: ['groom'], bath: ['groom'] }[e.detail.type]; a.queue = [{ pose: 'happy', ms: 1300 }]; if (m?.[1]) a.to(clampX(m[1], LW), m[0], 3600); else a.set(m?.[0] || 'happy', 2400); if (reduced.peek() || still) S.current.draw?.(); }; window.addEventListener('mofu:did', h); return () => window.removeEventListener('mofu:did', h); }, [LW, still]);
  const tap = (e) => { const b = r.current.getBoundingClientRect(), X = ((e.clientX - b.left) / b.width) * LW, a = S.current.actors.slice().reverse().find((o) => Math.abs(o.x - X) < 20) || S.current.actors.at(-1); if (!a) return; a.goal = null; a.queue = []; a.set('happy', 1700); a.pop('heart', '#F29CA8'); onPet?.(a.id); };
  return html`<div class="mf-stage" ref=${box} style=${{ height: Math.round((H * k) / d) + 'px' }}><canvas ref=${r} width=${LW * k} height=${H * k} style=${{ width: (LW * k) / d + 'px', height: (H * k) / d + 'px' }} role="img" aria-label=${label} onClick=${tap} /></div>`;
}
export const did = (id, type) => window.dispatchEvent(new CustomEvent('mofu:did', { detail: { id, type } }));
