// 牠住的房間，活的。兩層畫布：後面是水彩的房間，前面是牠和屋裡的東西。
// 平常一秒畫二十張就夠呼吸了；看不到的時候、收到口袋裡的時候完全停下來。
import { h } from '../../social/kit.mjs';
import { Beat, calm } from '../farm/beat.mjs';
import { density } from '../farm/pix.mjs';
import { Fur, Camera, touch } from './fur.mjs';
import { actor, frame, into, skinAt } from './actor.mjs';
import { between } from './bones.mjs';
import { paintRoom, lightAt } from './room.mjs';
import { SET, LAST, STILL, act, idle, mood, dish, aim, heading } from './motion.mjs';
import { M, RAD, add, clamp, lerp, mul, soft, step, sub } from './math.mjs';
import * as X from './props.mjs';

const pets4 = (k) => k !== 'bird' && k !== 'fish' && k !== 'plant', sheet = (w, h0, d) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * d)); c.height = Math.max(1, Math.round(h0 * d)); return c; };
const turned = (a, b, t) => { let q = (b - a) % 360; if (q > 180) q -= 360; if (q < -180) q += 360; return a + q * t; };
/** 兩格中間：從這個動作換到下一個動作的時候慢慢接過去 */
function blend(a, b, t) { if (!a || t >= 1) return b; return { ...b, pose: between(a.pose, b.pose, t), at: (a.at || [0, 0, 0]).map((v, i) => lerp(v, (b.at || [0, 0, 0])[i], t)), yaw: turned(a.yaw || 0, b.yaw || 0, t), floor: lerp(a.floor || 0, b.floor || 0, t), eyes: { ...b.eyes, open: lerp(a.eyes?.open ?? 1, b.eyes?.open ?? 1, t) }, fate: [0, 1].map((i) => lerp(a.fate?.[i] || 0, b.fate?.[i] || 0, t)), doze: lerp(a.doze || 0, b.doze || 0, t), glow: lerp(a.glow || 0, b.glow || 0, t), out: lerp(a.out || 0, b.out || 0, t), far: b.out ? b.far : a.far }; }

export class View {
  /** on：{ pet(part, t) 摸到牠了, look() 摸到空地, ready() } */
  constructor(on = {}) {
    this.on = on; this.back = h('canvas.pet-back', { 'aria-hidden': 'true' }); this.front = h('canvas.pet-body', { 'aria-hidden': 'true' }); this.tip = h('div.pet-hand', { hidden: true }); this.el = h('div.pet-view', { key: 'view', keep: true }, this.back, this.front, this.tip);
    this.fur = new Fur(this.front); this.fur.lost = () => this.poke(); this.s = { asleep: false, sulk: false, rest: 1, happy: .5, full: 1, clean: 1, night: 0 }; this.hand = null; this.ghost = null; this.from = null; this.k = 1; this.slow = 0; this.born = performance.now();
    this.beat = new Beat((t) => this.#tick(t)); this.watch = new ResizeObserver(() => this.#size()); this.watch.observe(this.el); this.#hands();
  }
  /** 換一隻，或同一隻長大了、換了房間 */
  async show(pet) { const id = (this.want = Symbol('pet')); this.pet = pet; const a = await actor(pet.kind, pet.coat, pet.seed, pet.g, document.documentElement.classList.contains('wk-lite') ? 9000 : 20000); if (this.want !== id || this.dead) return; const swap = this.a !== a; this.a = a; this.set = SET[pet.kind]; if (swap) { this.fur.load(a.model); this.from = null; this.acting = null; this.last = null; } this.bowl = dish(a); this.room = null; this.poke(); this.on.ready?.(); }
  state(s) { const was = this.s; this.s = { ...was, ...s }; if (was.asleep !== this.s.asleep || was.sulk !== this.s.sulk) this.#from(1.1); this.poke(); }
  poke() { this.beat.poke(); }
  visible(on) { this.beat.show(on); }
  end() { this.dead = true; this.beat.stop(); this.watch.disconnect(); this.fur.end(); }
  #from(dur) { if (!this.last || calm()) return; this.from = this.last; this.since = performance.now(); this.dur = dur * 1000; }
  #size() { const w = this.el.clientWidth, h0 = this.el.clientHeight; if (!w || !h0) return; const d = Math.min(2, density()) * this.k; if (this.w === w && this.h === h0 && this.d === d) return; this.w = w; this.h = h0; this.d = d; for (const c of [this.back, this.front]) { c.width = Math.round(w * d); c.height = Math.round(h0 * d); } this.room = this.drawn = null; this.poke(); }
  /** 演一段。回傳演完了沒有（中途被換掉是 false） */
  play(name, toy, { from = 0 } = {}) { this.acting?.done(false); if (!this.a) return Promise.resolve(false); const quick = calm(); this.#from(name === 'sleep' ? .2 : this.s.asleep ? 1 : .55); return new Promise((res) => { const a = (this.acting = { name, toy, t0: performance.now() - from * 1000, still: quick, done: (ok) => { if (this.acting === a) { this.#from(.8); this.acting = null; } clearTimeout(a.timer); res(ok); this.poke(); } }); if (quick) a.timer = setTimeout(() => a.done(true), 2600); this.poke(); }); }

  // ---------- 房間 ----------
  #rooms(light) {
    const { w, h: h0, d, set, pet } = this, hour = this.hour, key = [w, h0, d, pet.room, Math.floor(hour * 6), pet.kind].join(); if (this.room?.key === key) return this.room; const x = w / 2, y = this.y, one = (o) => { const c = sheet(w, h0, d); paintRoom(c, { w, h: h0, d, room: pet.room, x, y, near: set.near * this.fit, seed: pet.seed, ...o }); return c; }; void light;
    return (this.room = { key, day: one({ light: lightAt(hour) }), dim: null, out: null, make: one });
  }
  #outside() { const r = this.room; if (!r.out) { const c = sheet(this.w * 2.6, this.h, this.d); paintRoom(c, { w: this.w * 2.6, h: this.h, d: this.d, room: this.pet.room, light: lightAt(this.hour), x: this.w / 2, y: this.y, near: this.set.near * this.fit, seed: this.pet.seed, out: 1, plain: true }); const m = sheet(this.w, this.h, this.d); paintRoom(m, { w: this.w, h: this.h, d: this.d, mask: true, seed: this.pet.seed }); const o = sheet(this.w, this.h, this.d); Object.assign(r, { out: c, mask: m, mix: o }); } return r; }
  #back(o) {
    const doze = this.s.asleep || o.doze ? Math.round((o.doze ?? 1) * 20) / 20 : 0, out = Math.round((o.out || 0) * 30) / 30, glow = Math.round((o.glow || 0) * 20) / 20, r = this.#rooms(), key = [r.key, doze, out, glow, out ? Math.round(o.far * 2) : 0].join('|'); if (key === this.drawn) return; this.drawn = key; const g = this.back.getContext('2d'), { width: W, height: H } = this.back; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    if (doze > .02 && !r.dim) r.dim = r.make({ light: lightAt(this.hour, { sleeping: 1 }) }); if (doze < 1) g.drawImage(r.day, 0, 0, W, H); if (doze > .02) { g.globalAlpha = doze; g.drawImage(r.dim, 0, 0, W, H); g.globalAlpha = 1; }
    if (glow) { const f = g.createRadialGradient(W * .3, H * .1, 0, W * .5, H * .6, W * .8); f.addColorStop(0, `rgba(255,232,176,${.5 * glow})`); f.addColorStop(1, 'rgba(255,220,150,0)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = f; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
    if (out > .01) { const q = this.#outside(), m = q.mix.getContext('2d'), wide = q.out.width, x = (o.far * this.s1 * this.d * .9) % (wide - W); m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, W, H); m.drawImage(q.out, -x, 0); m.globalCompositeOperation = 'destination-in'; m.drawImage(q.mask, 0, 0); g.globalAlpha = out; g.drawImage(q.mix, 0, 0); g.globalAlpha = 1; }
  }
  /** 屋裡一直都在的東西 */
  #things(o) {
    const { pet, set, s } = this, kind = pet.kind, list = [], spots = [], away = 1 - clamp((o.out || 0) * 1.6); if (kind === 'bird') { list.push(...X.moved(X.perch(o.cup ?? clamp(s.full * 1.2), pet.bed), M.id())); spots.push([0, -4, 52, .3]); } else if (kind === 'fish') { list.push(...X.table()); const [a, b] = X.tank({ t: calm() ? 0 : (performance.now() - this.born) / 1000, level: o.level ?? 1, murk: o.murk ?? clamp(1 - s.clean * 1.5) * .9, dark: Math.max(s.night * .35, o.doze ?? (s.asleep ? 1 : 0)), arch: o.arch || pet.toy === 'arch', ground: pet.bed }); list.push(...a, ...b); }
    else if (kind !== 'plant' && away > .02) { const bed = X.BEDS[pet.bed] || X.BEDS.pad; list.push(...X.moved(bed.list(), M.mul(M.mul(M.move(...set.bed), M.rotY(-.12)), M.scale(set.u)))); spots.push([set.bed[0] + 6, set.bed[2] + 3, 62 * set.u, .34 * away], [set.bed[0] - 30 * set.u, set.bed[2] + 6, 44 * set.u, .2 * away], [set.bed[0] + 40 * set.u, set.bed[2] + 4, 44 * set.u, .2 * away]); if (o.hide !== 'bowl' && kind !== 'tortoise') { const b = this.bowl; list.push(...X.moved(X.bowl(set.food, s.full > .55 ? clamp((s.full - .4) * 1.4) : 0), M.mul(M.move(...b), M.scale(set.u)))); } if (this.bowl) spots.push([this.bowl[0] + 3, this.bowl[2], 26 * set.u, (o.hide === 'bowl' || kind !== 'tortoise' ? .3 : 0) * away]); }
    if (kind === 'plant') spots.push([o.at[0] + 14, o.at[2] - 6, 46, .4], [o.at[0] + 34, o.at[2] - 14, 50, .24]); return [away > .98 ? list : list.map((x) => ({ ...x, fade: (x.fade ?? 1) * away })), spots];
  }

  // ---------- 一格 ----------
  #tick(now) {
    if (!this.a || !this.w) return Infinity; if (this.lower) { this.lower = false; this.k = Math.max(.5, this.k - .2); this.#size(); } const t0 = performance.now(), { a, set, s, pet } = this, quiet = calm(), t = (Date.now() / 1000) % 86400; this.hour = pet.hour(); const day = lightAt(this.hour); s.night = day.night; this.fit = Math.min(this.w / 390, (this.h - 26) / 354); this.s1 = Math.min(set.s * this.fit, (this.h * .8 - 34) / set.high); this.y = this.h * (pet.kind === 'fish' ? .8 : pet.kind === 'plant' ? .84 : pet.kind === 'bird' ? .84 : .8);
    const c = { a, set, s, bed: pet.bed, bowl: this.bowl, grime: clamp(1 - s.clean * 1.35), still: quiet, lure: this.lure, hand: this.hand }, slot = Math.floor(Date.now() / 40000); let o, busy = false;
    if (this.acting) { const q = this.acting, dt = q.still ? STILL[q.name] : (now - q.t0) / 1000; o = act(c, q.name, q.toy, Math.max(0, dt)); if (!q.still && dt >= LAST[q.name]) { q.done(true); return 0; } busy = !q.still; } else { const pose = this.hand && !s.asleep && !s.sulk ? this.held || (this.held = mood(pet.kind, pet.seed, slot, s)) : (this.held = null, mood(pet.kind, pet.seed, slot, s)); if (this.pose !== pose) { if (this.pose) this.#from(1.2); this.pose = pose; } o = idle(c, t, s, pose); o.fate = o.fate || [c.grime, 0]; if (pet.kind === 'fish') o = this.#swim(o, c, now); }
    o = this.#felt(o, now); if (this.from) { const k = (performance.now() - this.since) / this.dur; if (k >= 1) this.from = null; else { o = blend(this.from, o, soft(k)); busy = true; } } this.last = o;
    const doze = this.s.asleep ? o.doze ?? 1 : o.doze || 0, light = lightAt(this.hour, { sleeping: doze }); if (o.glow) { light.warm = light.warm.map((v, i) => v * (1 + o.glow * [.2, .12, 0][i])); light.amb = lerp(light.amb, .92, o.glow); } const cam = new Camera({ w: this.w, h: this.h, s: this.s1, at: [0, 0, 0], x: this.w / 2, y: this.y, pitch: 10 }); this.cam = cam; this.#back(o);
    if (pet.kind === 'plant') o.extra = { ...o.extra, pot: pet.bed }; const [things, spots] = this.#things(o), T = this.#hand(o), f = frame(a, cam, light, { ...o, yaw: (o.yaw || 0) * RAD, props: [...things, ...(o.props || [])], spots, touch: T }); this.f = f; this.fur.draw(f.draw); this.#tip(); this.#pace(performance.now() - t0);
    if (quiet) return 60000; return busy || this.hand || this.ghost ? 0 : s.asleep ? 80 : pet.kind === 'fish' ? 33 : 48;
  }
  /** 畫不快的手機：先少一點點數，再不行就慢一點畫 */
  #pace(ms) { this.cost = lerp(this.cost ?? ms, ms, .08); if (this.cost > 24 && this.k > .5 && performance.now() - this.born > 4000) { this.lower = true; this.cost = 12; } }
  /** 被摸的時候：眼睛瞇起來，頭湊過去 */
  #felt(o, now) {
    const on = this.hand || (this.ghost && now < this.ghost.until ? this.ghost : null), k = (this.feel = lerp(this.feel || 0, on ? 1 : 0, .08)); if (k < .01 || this.pet.kind === 'fish' || this.pet.kind === 'plant') return this.pet.kind === 'plant' && k > .01 ? { ...o, pose: { ...o.pose, wind: (o.pose.wind || 0) + k * .9 } } : o; if (this.acting) return o;
    const p = this.hand?.at || this.f?.body.J.head; let pose = o.pose; if (Array.isArray(pose.face) && p && !this.s.asleep) { pose = aim(pose, add(p, [0, 6, 0]), .22 * k); pose.face[2] = (pose.face[2] || 0) + .14 * k * Math.sign((p[2] || 0) + .1); } return { ...o, pose, eyes: { ...o.eyes, open: (o.eyes?.open ?? 1) * lerp(1, .22, k * step(.5, 1, k)) } };
  }
  #swim(o, c, now) { const L = this.lure; if (!L) return o; const p = L.at || (L.at = [...o.pose.at]), d = sub(L.to, p), dt = Math.min(.05, (now - (L.now || now)) / 1000); L.now = now; L.v = mul(d, 1.9); L.at = add(p, L.v, dt); if (L.off) { L.k = (L.k ?? 1) - dt * .8; if (L.k <= 0) { this.lure = null; return o; } } const k = L.off ? soft(L.k) : 1, yaw = Math.abs(L.v[0]) > 3 ? heading(L.v[0], 20) : L.yaw ?? .25; L.yaw = lerp(L.yaw ?? o.pose.yaw, yaw, .12); return { ...o, pose: { ...o.pose, at: o.pose.at.map((v, i) => lerp(v, L.at[i], k)), yaw: lerp(o.pose.yaw, L.yaw, k), pitch: clamp(d[1] / 60, -.4, .4) * k, sway: .7 } }; }

  // ---------- 手 ----------
  #hand(o) { const at = [0, 0, 0, 0, 0, 0, 0, 0], dir = [1, 0, 0, 1, 0, 0], set = (i, p, d, k) => { at.splice(i * 4, 4, ...p, k); dir.splice(i * 3, 3, ...d); }; if (o.touch) set(0, o.touch.at, o.touch.dir, o.touch.k); else if (this.hand?.at) { this.hand.k = lerp(this.hand.k || 0, 1, .2); set(0, this.hand.at, this.hand.dir, this.hand.k); } else if (this.rest) { this.rest.k *= .93; if (this.rest.k < .02) this.rest = null; else set(0, this.rest.at, this.rest.dir, this.rest.k); } if (this.ghost && this.f) { const g = this.ghost, left = g.until - performance.now(); if (left < -600) { this.ghost = null; this.tip.hidden = true; } else { const w = clamp((left + 600) / 600) * clamp((performance.now() - g.since) / 400), p = skinAt(this.f.body, g.part, clamp(g.t + Math.sin(performance.now() / 420) * .16), this.f.draw.view); g.at = p; set(1, p, [Math.cos(performance.now() / 420) > 0 ? -1 : -.6, -.1, 0], w); } } return { at, dir }; }
  #tip() { const g = this.ghost; if (!g?.at) return; const w = M.point(this.f.N, g.at), [x, y] = this.cam.spot(w); this.tip.hidden = false; this.tip.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; this.tip.style.opacity = clamp((g.until + 600 - performance.now()) / 600) * clamp((performance.now() - g.since) / 300); }
  /** 對方也在摸牠：part 哪一截、t 沿著它多遠 */
  other(part, t, node) { if (!this.a || part >= this.a.names.length) return; this.ghost = { part, t, since: this.ghost ? this.ghost.since : performance.now(), until: performance.now() + 5200 }; this.tip.replaceChildren(node); this.poke(); }
  #hands() {
    const el = this.front, at = (e) => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) * this.w / r.width, (e.clientY - r.top) * this.h / r.height]; }, feel = (e) => { if (!this.f || !this.cam) return null; const ray = this.cam.ray(...at(e)), hit = touch(this.f.body, into(this.f.N, ray)); if (!hit) return null; const { A, B } = this.f.body, i = hit.part * 4, a = [A[i], A[i + 1], A[i + 2]], d = sub([B[i], B[i + 1], B[i + 2]], a), t = clamp((d[0] * (hit.at[0] - a[0]) + d[1] * (hit.at[1] - a[1]) + d[2] * (hit.at[2] - a[2])) / Math.max(1e-3, d[0] ** 2 + d[1] ** 2 + d[2] ** 2)); return { ...hit, t }; };
    const move = (e, first) => { if (!this.a) return; if (this.pet.kind === 'fish') { const [x, y] = at(e), r = this.cam?.ray(x, y); if (!r) return; const k = (12 - r.from[2]) / r.dir[2], p = add(r.from, r.dir, k); if (Math.abs(p[0]) > 104 || p[1] < 4 || p[1] > 106) return; this.lure = { ...(this.lure || {}), to: [clamp(p[0], -70, 70), clamp(p[1], 26, 88), 10], off: false, k: 1 }; this.on.pet?.(0, .5); this.poke(); return true; } const q = feel(e); if (!q) { if (first) return false; this.#off(); return; } const p0 = this.hand?.at || q.at, d = sub(q.at, p0), l = Math.hypot(...d), dir = l > .4 ? mul(d, 1 / l) : this.hand?.dir || [-1, 0, 0]; this.hand = { ...(this.hand || {}), at: q.at, part: q.part, t: q.t, dir: this.hand?.dir ? this.hand.dir.map((v, i) => lerp(v, dir[i], .3)) : dir }; this.on.pet?.(q.part, q.t); this.poke(); return true; };
    el.addEventListener('pointerdown', (e) => { if (e.button) return; if (move(e, true)) { el.setPointerCapture?.(e.pointerId); this.down = e.pointerId; } else { this.down = null; this.on.look?.(); } });
    el.addEventListener('pointermove', (e) => { if (this.down === e.pointerId) move(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, (e) => { if (this.down === e.pointerId) { this.down = null; this.#off(); } });
    // 手在牠身上的時候頁面不要跟著捲
    el.addEventListener('touchmove', (e) => { if (this.down != null) e.preventDefault(); }, { passive: false });
  }
  #off() { if (this.hand) this.rest = { ...this.hand }; this.hand = null; if (this.lure) this.lure.off = true; this.on.off?.(); this.poke(); }
  /** 拍一張：房間和牠疊在一起 */
  photo() { this.#tick(performance.now()); const c = sheet(this.w, this.h, this.d), g = c.getContext('2d'); g.drawImage(this.back, 0, 0); g.drawImage(this.front, 0, 0); return c; }
}

// ---------- 小照片 ----------
let studio = null, line = Promise.resolve(), rest = 0; const album = new Map();
/** 一張不會動的照片（選動物、名牌、日記用）。一張一張拍，拍完就收起鏡頭 */
export function portrait({ kind, coat, seed = 5, g = 1, pose, yaw = -34, w = 160, h: h0 = 140, s, y = .84, hour = 10, props = [] }) {
  const d = Math.min(2, density()), key = [kind, coat, seed, g, pose, yaw, w, h0, s, y, hour, d].join(); if (album.has(key)) return album.get(key);
  const p = (line = line.catch(() => {}).then(async () => { const a = await actor(kind, coat, seed, g, 11000); clearTimeout(rest); if (!studio) { const cv = document.createElement('canvas'); studio = { cv, fur: new Fur(cv) }; } const { cv, fur } = studio, set = SET[kind], light = lightAt(hour); cv.width = Math.round(w * d); cv.height = Math.round(h0 * d); fur.load(a.model); const k = s || Math.min(w / 210, h0 / (set.high + 14)) * (kind === 'fish' ? 1.5 : 1), low = kind === 'bird' ? -4 : kind === 'fish' ? -h0 * .3 / k : 0, cam = new Camera({ w, h: h0, s: k, at: [0, low, 0], x: w / 2, y: h0 * y, pitch: kind === 'fish' ? 4 : 10 }); fur.draw(frame(a, cam, light, { pose: kind === 'fish' ? { ...a.poses.stand, beat: 1.2, yaw: .22 } : a.poses[pose] || a.poses.stand, at: [0, 0, 0], yaw: kind === 'fish' || kind === 'plant' ? 0 : yaw * RAD, props, shade: kind === 'fish' ? 0 : 1, eyes: { open: pose === 'sleep' ? .01 : 1, dark: .4 } }).draw); const c = sheet(w, h0, d); c.getContext('2d').drawImage(cv, 0, 0); rest = setTimeout(() => { studio?.fur.end(); studio = null; }, 9000); return c; }));
  album.set(key, p); p.catch(() => album.delete(key)); if (album.size > 60) album.delete(album.keys().next().value); return p;
}
/** 一樣東西的照片：按鈕上的碗、刷子、球 */
export function still(key, list, { w = 60, h: h0 = 48, s = 1, x = .5, y = .8, pitch = 16, hour = 10 } = {}) {
  const d = Math.min(2, density()), id = 'still' + [key, w, h0, s, d].join(); if (album.has(id)) return album.get(id);
  const p = (line = line.catch(() => {}).then(() => { clearTimeout(rest); if (!studio) { const cv = document.createElement('canvas'); studio = { cv, fur: new Fur(cv) }; } const { cv, fur } = studio; cv.width = Math.round(w * d); cv.height = Math.round(h0 * d); const cam = new Camera({ w, h: h0, s, at: [0, 0, 0], x: w * x, y: h0 * y, pitch }); fur.draw({ V: cam.V, view: cam.view, light: lightAt(hour), props: list(), spots: [] }); const c = sheet(w, h0, d); c.getContext('2d').drawImage(cv, 0, 0); rest = setTimeout(() => { studio?.fur.end(); studio = null; }, 9000); return c; })); album.set(id, p); p.catch(() => album.delete(id)); return p;
}
export { pets4 };
