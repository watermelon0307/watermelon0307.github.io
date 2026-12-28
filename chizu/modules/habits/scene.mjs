// 島的畫面：把 pixel/ 畫好的格子放進 canvas，整數倍、不模糊。島民自己走來走去，照時間做自己的事；你完成習慣，牠們會開心。
// 佈置時可以拖每一樣東西和每一株植物；選中以後方向鍵也能移。關掉動態效果時停在一格。
import { html, useRef, useEffect, useLayoutEffect, useState } from '../../core/lib.mjs';
import { paint, Pix, rand } from '../../pixel/grid.mjs';
import { drawDeco, drawPlant, drawSite, DECO } from '../../pixel/deco.mjs';
import { drawFolk, ACTS, FW, FH, FEET } from '../../pixel/folk.mjs';
import { drawIsle, drawCloud, drawMini, spot, unspot, inside, tint, TIMES, IH } from '../../pixel/isle.mjs';
import { fx } from '../../pixel/room.mjs';
import { hm } from '../../core/time.mjs';
import { reduced, cx } from '../../core/ui.mjs';
import { playVisible } from '../../pixel/frames.mjs';
import { season, sky, timeNow, land, sizeOf } from './world.mjs';

export const dpr = () => Math.min(3, window.devicePixelRatio || 1);
/** Pix → canvas；night 是夜裡的深淺 */
export function bake(g, night = 0, flip) { const c = document.createElement('canvas'); c.width = g.w; c.height = g.h; const x = c.getContext('2d'); paint(x, night ? { w: g.w, h: g.h, color: (a, b) => { const v = g.color(a, b); return v && tint(v, night); } } : g, 0, 0, 1, flip); return c; }
const kept = new Map(), keep = (k, make) => { let v = kept.get(k); if (!v) { if (kept.size > 1200) kept.clear(); kept.set(k, v = make()); } return v; };
const folkPic = (f, pose, i, n) => keep(`f${f.who}${f.hat || ''}${pose}${i}/${n}`, () => bake(drawFolk({ kind: f.who, hat: f.hat }, pose, i), n));
const decoPic = (x, o, k) => keep(`d${x.id}${o.season}${o.time === 'night'}${o.n}${k}${x.f || 0}`, () => bake(drawDeco(x.id, { season: o.season, night: o.time === 'night', k }), o.n, x.f));
const sitePic = (x, o, k) => keep(`s${x.of}${Math.round(x.p * 40)}${o.season}${o.time === 'night'}${o.n}${k}`, () => bake(drawSite(x.of, x.p, { season: o.season, night: o.time === 'night', k }), o.n));
const plantPic = (kind, stage, color, n, pot) => keep(`p${kind}${stage}${color}${n}${pot || ''}`, () => bake(drawPlant(kind, stage, { color, pot }), n));

// ---------- 小圖 ----------
/** 任何一張 Pix 放成 css 尺寸；size 是高度 */
export function Pic({ make, k, size, scale, class: c, label }) {
  const r = useRef(), d = dpr();
  useEffect(() => { const g = make(), s = scale ? Math.max(1, Math.round(scale * d)) : Math.max(1, Math.floor((size * d) / g.h)), e = r.current; e.width = g.w * s; e.height = g.h * s; e.style.width = e.width / d + 'px'; e.style.height = e.height / d + 'px'; paint(e.getContext('2d'), g, 0, 0, s); }, [k, size, scale, d]);
  return html`<canvas ref=${r} class=${cx('hi-pic', c)} role=${label ? 'img' : undefined} aria-label=${label} aria-hidden=${label ? undefined : 'true'} />`;
}
const crop = (g) => { let a = g.w, b = g.h, c = 0, d = 0; for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.m[y * g.w + x]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } const p = new Pix(c - a + 1, d - b + 1); for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) { const i = y * g.w + x; if (g.m[i]) p.px(x - a, y - b, p.mat(g.mats[g.m[i]]), g.t[i]); } return p; };
export const PlantPic = ({ kind, stage, color, size = 44, pot = true, scale, label }) => html`<${Pic} k=${`${kind}${stage}${color}${pot}`} make=${() => drawPlant(kind, stage, { color, pot })} size=${size} scale=${scale} label=${label} />`;
// 佈置都用同一個倍率，樹和蘑菇的大小才對得起來
export const DecoPic = ({ id, scale = 1.5 }) => html`<${Pic} k=${id + season()} make=${() => crop(drawDeco(id, { season: season() }))} scale=${scale} />`;
export const MiniPic = ({ isle, size = 48, big }) => html`<${Pic} k=${isle + big + season() + land()} make=${() => drawMini(isle, { size: big ?? 0, season: season(), theme: land() })} size=${size} />`;
export function FolkPic({ who, hat, pose = 'idle', scale = 2, size, still, label }) {
  const r = useRef(), d = dpr(), s = size ? Math.max(1, Math.floor((size * d) / FH)) : Math.max(1, Math.round(scale * d));
  useEffect(() => { const x = r.current.getContext('2d'), P = ACTS[pose] || ACTS.idle; let i = 0; const step = () => { x.imageSmoothingEnabled = false; x.clearRect(0, 0, FW * s, FH * s); x.drawImage(folkPic({ who, hat }, pose, i, 0), 0, 0, FW * s, FH * s); i = (i + 1) % P.n; };
    step();
    if (!still && !reduced.peek() && P.n > 1) return playVisible(r.current, P.ms, step);
  }, [who, hat, pose, s, still, reduced.value]);
  return html`<canvas ref=${r} class="hi-pic" width=${FW * s} height=${FH * s} style=${{ width: (FW * s) / d + 'px', height: (FH * s) / d + 'px' }} role=${label ? 'img' : undefined} aria-label=${label} aria-hidden=${label ? undefined : 'true'} />`;
}
/** 夜裡有燈會亮的東西，才留兩張 */
const ANIM = { site: [2, 620], windmill: [4, 260], campfire: [3, 180], swing: [4, 420] };

// ---------- 島民 ----------
const R = Math.random, pick = (l) => l[Math.floor(R() * l.length)];
const WORK = { dawn: ['sip', 'water', 'sweep'], study: ['read', 'write', 'read'], forest: ['water', 'sit', 'picnic'], moon: ['read', 'sit', 'sip'], muse: ['paint', 'music', 'write'], fluff: ['picnic', 'sweep', 'sit'] }, BY = { pond: 'fish', campfire: 'sip', piano: 'music', bench: 'sit', books: 'read', library: 'read', telescope: 'idle', hammock: 'sleep', table: 'sip', flowers: 'water', picnic: 'picnic', cafe: 'sip', studio: 'paint' };
/** 這個時間牠會做什麼 */
export function planNow(who, isle, h = +hm().slice(0, 2)) { const owl = who === 'bat'; if (owl ? h >= 9 && h < 18 : h >= 22 || h < 6) return ['sleep']; if (h < 9) return ['sip', 'water', 'idle', 'sit']; if (h === 12) return ['picnic', 'sit']; if (h >= 19) return ['read', 'music', 'sip', 'sit']; if (h >= 17) return ['idle', 'sit', 'water']; return WORK[isle] || WORK.dawn; }
class Actor {
  constructor(f, i, n, m) { this.f = f; this.isle = m.isle; this.u = n > 1 ? -0.4 + (0.8 * i) / (n - 1) : 0.05; this.v = 0.12 + (i % 2) * 0.14; if (f.u != null) { this.u = f.u; this.v = f.v; } this.pose = f.pose || pick(planNow(f.who, m.isle)); this.fix = f.pose; this.t = R() * 2000; this.left = 3000 + R() * 6000; this.dir = 1; this.fx = []; }
  set(p, ms) { this.pose = p; this.t = 0; this.left = ms; this.goal = null; }
  to(u, v, then, ms = 8000) { [u, v] = inside(u, v, 0.8); this.goal = [u, v]; this.then = [then, ms]; this.pose = 'walk'; this.t = 0; this.left = 1e9; }
  pop(kind, color) { this.fx.push({ kind, color, t: 0, dx: 8 + R() * 6 - (R() < 0.5 ? 26 : 0) }); }
  next(m) { if (this.fix) return this.set(this.fix, 1e9); const plan = planNow(this.f.who, this.isle), z = R(); if (plan[0] === 'sleep') return this.set('sleep', 30000); if (z < 0.3) return this.set('idle', 2500 + R() * 3500); const near = m.items.filter((x) => BY[x.id]); if (z < 0.5 && near.length) { const x = pick(near); return this.to(x.u + (x.u > 0 ? -0.16 : 0.16), Math.min(0.5, x.v + 0.2), BY[x.id], 9000 + R() * 6000); } const did = plan[Math.floor(R() * plan.length)]; return z < 0.8 ? this.to(-0.62 + R() * 1.24, -0.02 + R() * 0.38, did, 8000 + R() * 7000) : this.set(did, 8000 + R() * 5000); }
  step(dt, m) { this.t += dt; this.left -= dt; if (this.goal) { const [u, v] = this.goal, du = u - this.u, dv = v - this.v, d = Math.hypot(du, dv * 0.4), s = dt * 0.00016; this.dir = du < 0 ? -1 : 1; if (d <= s) { this.u = u; this.v = v; this.set(...this.then); } else { this.u += (du / d) * s; this.v += (dv / d) * s; } } if (this.pose === 'sleep' && Math.floor(this.t / 1700) !== Math.floor((this.t - dt) / 1700)) this.pop('zz', '#9FB4E0'); if (this.pose === 'music' && Math.floor(this.t / 1400) !== Math.floor((this.t - dt) / 1400)) this.pop('note', '#E2A35E'); for (const f of this.fx) f.t += dt / 1600; this.fx = this.fx.filter((f) => f.t < 1); if (this.left <= 0) this.next(m); }
  get i() { const P = ACTS[this.pose]; return Math.floor(this.t / P.ms) % P.n; }
}

// ---------- 一座島 ----------
/**
 * model：world.modelOf 或別人分享來的那一座；edit 時可以拖東西。onFolk(id)、onPlant(id)、onDrop(i, u, v)、onSel(i)
 * act：指定島民做什麼（專注小島用）；scene：另外的時間、季節、天氣；島民帶 u、v、pose 就固定在那裡做那件事
 */
export function IsleScene({ model: m, height = 260, edit, sel, onSel, onDrop, onFolk, onPlant, say, still, act, scene = {}, label, api, children }) {
  const measure = useRef(), cv = useRef(), S = useRef({ actors: [], drag: null }), [w, setW] = useState(0), [min, setMin] = useState(timeNow());
  useLayoutEffect(() => {
    // 桌面捷徑的內嵌視窗可能在首幀就改變像素倍率。觀察零高度的寬度標尺，
    // 讓小島從預設高度縮到實際高度時，不會重新觸發同一輪 ResizeObserver。
    const el = measure.current;
    let width = el.clientWidth, frame = 0;
    setW(width);
    const ro = new ResizeObserver(() => {
      if (frame || el.clientWidth === width) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        width = el.clientWidth;
        setW(width);
      });
    });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  useEffect(() => {
    const t = setInterval(() => setMin(timeNow()), 60000);
    return () => clearInterval(t);
  }, []);
  // 整座島放得進去為止：窄螢幕寧可矮一點，也不切掉兩邊
  const d = dpr(), k0 = Math.max(1, Math.round((height * d) / IH)), k1 = Math.floor((w * d) / 240), k = w && k1 < k0 && k1 >= k0 * 0.66 ? k1 : k0, W = Math.max(150, Math.ceil((w * d) / k)), o = { season: scene.season || season(), time: scene.time || min, sky: scene.sky || sky(), n: 0 }; o.n = TIMES[o.time].night;
  const s = S.current; s.m = m; s.edit = edit; s.sel = sel; s.o = o; s.W = W; s.k = k;
  const bk = `${m.isle}${m.size}${m.theme}${o.season}${o.time}${o.sky}${W}`, fk = m.folk.map((f) => f.who + (f.pose || '') + (f.u ?? '')).join() + (act || '');
  useEffect(() => { if (!w) return; s.bg = bake(drawIsle({ isle: m.isle, size: m.size, season: o.season, time: o.time, theme: m.theme, sky: o.sky, w: W })); s.cl = [1, 0].map((b) => bake(drawCloud(b, o.time, o.sky))); s.draw?.(); }, [bk, w > 0]);
  useEffect(() => { const had = s.actors; s.actors = m.folk.map((f, i) => { const g = act ? { ...f, pose: act } : f, a = had.find((x) => x.f.who === f.who && x.isle === m.isle); if (!a) return new Actor(g, i, m.folk.length, m); a.f = g; if (a.fix !== g.pose) { a.fix = g.pose; a.next(m); } if (g.pose && g.u != null) { a.u = g.u; a.v = g.v; } return a; }); s.draw?.(); }, [m.isle, fk]);
  useEffect(() => { for (const a of s.actors) a.f = { ...a.f, hat: m.folk.find((f) => f.who === a.f.who)?.hat }; s.draw?.(); });
  // 場上每一樣東西：腳踩在哪、圖是哪一張。畫和點都用這一份
  const things = () => {
    const { m: q, o: e, W: ww } = s, t = performance.now(), P = (u, v) => spot(q.size, ww, u, v), at = (x) => (s.drag?.i === x.i ? [s.drag.u, s.drag.v] : [x.u, x.v]);
    const l = q.items.filter((x) => x.id === 'seed' || x.id === 'site' || DECO[x.id]).map((x) => { const [a, b] = P(...at(x)), n = ANIM[x.id]; return { x, a, b, z: DECO[x.id]?.flat ? b - 40 : b, c: x.id === 'seed' ? plantPic(x.plant, x.stage, x.color, e.n) : (x.id === 'site' ? sitePic : decoPic)(x, e, n && !still && !reduced.peek() ? Math.floor(t / n[1]) % n[0] : 0) }; });
    for (const x of q.plants) { const [a, b] = P(...at(x)); l.push({ x, a, b, z: b, c: plantPic(x.kind, x.stage, x.color || '#F3B2B2', e.n), plant: 1 }); }
    for (const x of s.actors) { const [a, b] = P(x.u, x.v); l.push({ who: x, a, b, z: b + 0.5, c: folkPic(x.f, x.pose, x.i, e.n) }); } return l.sort((x, y) => x.z - y.z);
  };
  useEffect(() => {
    if (!w) return; const x = cv.current.getContext('2d'), r = rand('fall'), drops = Array.from({ length: 46 }, () => [r(), r(), 0.6 + r() * 0.8]); let clock = 0;
    s.draw = () => {
      if (!s.bg) return; const { o: e, W: ww, k: kk } = s, white = tint('#FFFFFF', e.n); x.imageSmoothingEnabled = false; x.setTransform(kk, 0, 0, kk, 0, 0); x.drawImage(s.bg, 0, 0);
      [[0.18, 8, 0.0032], [0.66, 20, 0.0021], [0.42, 32, 0.0014]].forEach(([a, y, v], i) => { if (i === 2 && e.sky === 'sun') return; const c = s.cl[i === 1 ? 1 : 0]; x.drawImage(c, Math.round(((a * ww + clock * v) % (ww + 30)) - 26), y); });
      for (const t of things()) { x.drawImage(t.c, t.a - (t.who ? FW >> 1 : t.c.width >> 1), t.b - (t.who ? FEET : t.c.height - 2)); if (s.edit && t.x && s.sel === t.x.i) { x.fillStyle = '#FFFFFF'; const h = t.c.width >> 1; for (let q = -h; q <= h; q += 3) { x.fillRect(t.a + q, t.b + 2, 2, 1); } const y = t.b - t.c.height - 5 - (Math.floor(clock / 400) % 2); for (let q = 0; q < 4; q++) x.fillRect(t.a - 3 + q, y + q, 7 - q * 2, 1); } }
      for (const a of s.actors) { const [ax, ay] = spot(s.m.size, ww, a.u, a.v); for (const f of a.fx) { const q = f.t < 0.5 ? 0 : f.t < 0.75 ? 0.6 : 0.9; x.drawImage(keep('x' + f.kind + f.color + q, () => bake(fx(f.kind, f.color, q))), Math.round(ax + f.dx), Math.round(ay - 24 - f.t * 14)); } }
      if (e.sky === 'rain') { x.fillStyle = tint('#C9DEEA', e.n); for (const [a, b, v] of drops) { const y = (b * IH + clock * 0.13 * v) % IH, X = (a * ww + 400 - y * 0.18) % ww; x.fillRect(Math.round(X), Math.round(y), 1, 4); } } else if (e.sky === 'snow' || (e.season === 'spring' && e.sky === 'sun' && e.time !== 'night')) { const pet = e.sky !== 'snow'; x.fillStyle = pet ? '#F6C9CF' : white; drops.slice(0, pet ? 9 : 40).forEach(([a, b, v]) => { const y = (b * IH + clock * 0.016 * v) % IH, X = (a * ww + Math.sin(clock / 900 + b * 9) * 6 + ww + (pet ? clock * 0.006 : 0)) % ww; x.fillRect(Math.round(X), Math.round(y), pet ? 2 : v > 1 ? 2 : 1, pet ? 1 : v > 1 ? 2 : 1); }); }
    };
    s.draw();
    const stop = !still && !reduced.peek() ? playVisible(cv.current, 50, elapsed => {
      const dt = Math.min(140, elapsed);
      clock += dt;
      for (const a of s.actors) a.step(dt, s.m);
      s.draw();
    }) : null;
    return () => { stop?.(); s.draw = null; };
  }, [w, k, W, still, reduced.value]);
  useEffect(() => { s.draw?.(); });
  // 做到一個習慣：大家開心一下，一個人跑去那株旁邊澆水
  useEffect(() => { const h = (e) => { const p = s.m.plants.find((x) => x.i === e.detail.id); if (!p) return; s.actors.forEach((a, i) => { if (a.fix) return; a.set('happy', 1500 + i * 150); a.pop('heart', '#F0A7A7'); }); const a = s.actors[0]; if (a && !a.fix) setTimeout(() => a.to(p.u + (p.u > 0 ? -0.17 : 0.17), p.v - 0.02, 'water', 6000), 1500); s.draw?.(); }; window.addEventListener('isle:did', h); return () => window.removeEventListener('isle:did', h); }, []);
  const at = (e) => { const b = cv.current.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * IH]; };
  const hit = (X, Y, only) => things().reverse().find((t) => (only ? only(t) : true) && Math.abs(X - t.a) <= Math.max(8, t.who ? 11 : t.c.width / 2 - 1) && Y <= t.b + 4 && Y >= t.b - Math.max(12, t.who ? 22 : t.c.height - 2));
  const down = (e) => { if (!edit) return; const [X, Y] = at(e), t = hit(X, Y, (q) => q.x); onSel?.(t?.x.i || null); if (!t) return; e.preventDefault(); cv.current.setPointerCapture(e.pointerId); s.drag = { i: t.x.i, u: t.x.u, v: t.x.v, dx: X - t.a, dy: Y - t.b, id: e.pointerId, moved: false }; };
  const drag = (e) => { const g = s.drag; if (!g || g.id !== e.pointerId) return; const [X, Y] = at(e), [u, v] = unspot(m.size, W, X - g.dx, Y - g.dy), [a, b] = inside(u, v); if (Math.hypot(a - g.u, b - g.v) > 0.01) g.moved = true; g.u = a; g.v = b; s.draw?.(); };
  const up = (e) => { const g = s.drag; if (!g || g.id !== e.pointerId) return; s.drag = null; if (g.moved) onDrop?.(g.i, +g.u.toFixed(3), +g.v.toFixed(3)); };
  const tap = (e) => { if (edit) return; const t = hit(...at(e)); if (!t) return; if (t.who) { const a = t.who; if (!a.fix && a.pose !== 'sleep') { a.set('happy', 1300); } a.pop('heart', '#F0A7A7'); onFolk?.(a.f, { x: (t.a / W) * 100, y: ((t.b - 24) / IH) * 100 }); } else if (t.plant) onPlant?.(t.x.i); };
  const key = (e) => { if (!edit || !sel) return; const v = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.07], ArrowDown: [0, 0.07] }[e.key]; if (!v) return; e.preventDefault(); const x = [...m.items, ...m.plants].find((q) => q.i === sel); if (x) onDrop?.(sel, +(x.u + v[0]).toFixed(3), +(x.v + v[1]).toFixed(3)); };
  if (api) api.current = { /** 拍照：放大 n 倍的一張乾淨畫面 */ shot(n = 4) { const c = document.createElement('canvas'); c.width = cv.current.width / k * n; c.height = IH * n; const y = c.getContext('2d'); y.imageSmoothingEnabled = false; s.draw?.(); y.drawImage(cv.current, 0, 0, c.width, c.height); return c; } };
  return html`<div class=${cx('hi-sea', edit && 'is-edit')} style=${{ height: Math.round((IH * k) / d) + 'px' }}>
    <span aria-hidden="true" ref=${measure} style="display:block;height:0"></span>
    <canvas ref=${cv} width=${W * k} height=${IH * k} style=${{ width: (W * k) / d + 'px', height: (IH * k) / d + 'px' }} tabindex=${edit ? 0 : undefined} role="img" aria-label=${label} onPointerDown=${down} onPointerMove=${drag} onPointerUp=${up} onPointerCancel=${() => { s.drag = null; s.draw?.(); }} onClick=${tap} onKeyDown=${key} />${say && html`<p class="hi-say" style=${{ left: Math.min(78, Math.max(22, say.x)) + '%', bottom: 100 - say.y + '%' }} role="status">${say.text}</p>`}${children}</div>`;
}
export { sizeOf };
