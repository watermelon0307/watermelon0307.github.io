// 紙和上面的東西：畫、選、拖、捏、轉、裁。每樣東西是一塊自己的畫布（paint.mjs 畫的，跟存出來的圖同一套），拖的時候只動位置、不重畫。
//   const b = new Board(desk, { onpick(id), onedit(id), readonly });  b.el 放進畫面；b.select(id)；b.crop(id)；b.close()
// 座標：紙寬 1000 單位；k＝一單位幾個 CSS px；K＝一單位畫幾個像素。畫面整個會被外框縮放（.wos-fit），手指的位移要除回去。
import { h, icon, tone } from '../../social/kit.mjs';
import { paintEl, paintBack, sizeOf, bleed, photoPad, windowOf, ratio, toned, canon } from './paint.mjs';
import { fontsReady } from './type.mjs';
import { photoImg } from './photos.mjs';
import { artOf } from './art.mjs';

const MARGIN = 20, NEAR = 7, RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (v) => Math.round(v * 10) / 10;
const turn = (x, y, deg) => { const a = deg * RAD, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
const level = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

export class Board {
  constructor(desk, o = {}) {
    Object.assign(this, { desk, o, sel: null, cropping: null, live: null, nodes: new Map(), look: { z: 1, x: 0, y: 0 }, pts: new Map(), jobs: new Set(), tones: new Map(), tags: new Map() });
    this.back = h('canvas.cl-back', { 'aria-hidden': 'true' }); this.sheet = h('div.cl-sheet', this.back); this.frame = h('div.cl-frame', { hidden: true }); this.lines = h('div.cl-lines', { 'aria-hidden': 'true' }); this.peers = h('div.cl-peers', { 'aria-hidden': 'true' });
    this.el = h('div.cl-stage', { tabindex: 0, role: 'group', 'aria-roledescription': '拼貼', 'data-no-press': '' }, this.sheet, h('div.cl-over', this.lines, this.peers, this.frame));
    const on = (t, f, n = this.el) => { n.addEventListener(t, f); };
    on('pointerdown', (e) => this.#down(e)); on('pointermove', (e) => this.#move(e)); on('pointerup', (e) => this.#up(e)); on('pointercancel', (e) => this.#up(e, true)); on('keydown', (e) => this.#key(e)); on('keyup', (e) => { if (e.key === 'Tab') this.el.classList.add('keys'); });
    this.el.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey && this.look.z === 1) return; e.preventDefault(); if (e.ctrlKey || e.metaKey) this.zoom(this.look.z * Math.exp(-e.deltaY / 240), this.#at(e)); else { this.look.x -= e.deltaX; this.look.y -= e.deltaY; this.#place(); } }, { passive: false });
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(this.el); this.off = desk.on(() => this.draw());
  }
  close() { this.closed = true; this.ro.disconnect(); this.off(); cancelAnimationFrame(this.raf); clearTimeout(this.sharpT); for (const n of this.nodes.values()) n.c.width = n.c.height = 0; this.back.width = this.back.height = 0; this.nodes.clear(); }

  // ---------- 大小與位置 ----------
  get r() { return ratio(this.desk.data); }
  /** 外框把整個畫面縮放了多少 */
  get shrink() { const b = this.el.getBoundingClientRect(); return this.el.offsetWidth ? b.width / this.el.offsetWidth : 1; }
  fit(reset) {
    const W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !H) return; this.W = W; this.H = H;
    const all = Math.min((W - MARGIN * 2) / 1000, (H - MARGIN * 2) / (1000 * this.r)); if (reset || !this.k0) { this.look = { z: Math.max(1, Math.min(2.6, this.r > 2 ? (W - MARGIN * 2) / 1000 / all : 1)), x: 0, y: 0, top: this.r > 2 }; } this.k0 = all; this.base = this.look.z; this.#sharp(true); this.draw();
  }
  get k() { return this.k0 * this.look.z; }
  #origin() { const w = 1000 * this.k, hh = w * this.r, W = this.W, H = this.H, l = this.look; if (l.top) { l.y = Math.max(0, (hh + MARGIN * 2 - H) / 2); l.top = false; } const mx = Math.max(0, (w - W) / 2 + MARGIN), my = Math.max(0, (hh - H) / 2 + MARGIN); l.x = clamp(l.x, -mx, mx); l.y = clamp(l.y, -my, my); return [(W - w) / 2 + l.x, (H - hh) / 2 + l.y]; }
  zoom(z, at = [this.W / 2, this.H / 2]) { z = clamp(z, 1, 5); const [ox, oy] = this.#origin(), ux = (at[0] - ox) / this.k, uy = (at[1] - oy) / this.k; this.look.z = z; const w = 1000 * this.k, hh = w * this.r; this.look.x = at[0] - ux * this.k - (this.W - w) / 2; this.look.y = at[1] - uy * this.k - (this.H - hh) / 2; this.#place(); this.o.onzoom?.(z); clearTimeout(this.sharpT); this.sharpT = setTimeout(() => this.#sharp(), 220); }
  get zoomed() { return this.look.z > 1.01; }
  /** 定下現在的倍率：版面照 kr 排，畫布照 K 畫 */
  #sharp(force) {
    if (this.closed || !this.k0) return; const kr = this.k, dpr = Math.min(3, window.devicePixelRatio || 1) * this.shrink; let area = 0; for (const e of this.desk.list()) { const { w, h: hh } = sizeOf(e), p = bleed(e); area += (w + p * 2) * (hh + p * 2); }
    let K = kr * dpr; const most = 22e6; if (area * K * K > most) K = Math.sqrt(most / area); if (!force && this.kr === kr && Math.abs(this.K - K) / K < .08) return; this.kr = kr; this.K = K; this.#place(); this.draw();
  }
  #place() { if (!this.kr) return; const [ox, oy] = this.#origin(), s = this.k / this.kr; this.sheet.style.width = 1000 * this.kr + 'px'; this.sheet.style.height = 1000 * this.kr * this.r + 'px'; this.sheet.style.transform = `translate3d(${ox}px,${oy}px,0) scale(${s})`; this.#overlay(); }
  /** 手指 → 舞台上的 px */
  #at(e) { const b = this.el.getBoundingClientRect(), s = this.shrink; return [(e.clientX - b.left) / s, (e.clientY - b.top) / s]; }
  #unit(p) { const [ox, oy] = this.#origin(); return [(p[0] - ox) / this.k, (p[1] - oy) / this.k]; }
  /** 看得到的範圍的中間（新加的東西放這裡） */
  center() { const [x, y] = this.#unit([this.W / 2, this.H / 2]); return [clamp(x, 120, 880), clamp(y, 120, 1000 * this.r - 120)]; }

  // ---------- 畫 ----------
  now(id) { return this.live?.id === id ? this.live : this.desk.el(id); }
  draw() {
    if (this.closed || !this.kr) return; const d = this.desk.data; if (!d) return; const list = this.desk.list(), seen = new Set();
    const bs = canon(d.bg) + (d.f || '') + this.K.toFixed(3); if (bs !== this.bs) { this.bs = bs; this.#back(); if (this.f && this.f !== d.f) { this.f = d.f; this.fit(true); return; } this.f = d.f; }
    list.forEach((e, i) => { seen.add(e.id); const el = this.live?.id === e.id ? this.live : e; let n = this.nodes.get(e.id); if (!n) { const c = h('canvas'); n = { c, box: h('div.cl-el', c) }; this.nodes.set(e.id, n); this.sheet.append(n.box); } n.box.style.zIndex = i + 1; if (n.at && !this.live && (n.at[0] !== el.x || n.at[1] !== el.y || n.at[2] !== el.r) && !this.mineNow) { n.box.classList.add('glide'); clearTimeout(n.gt); n.gt = setTimeout(() => n.box.classList.remove('glide'), 320); } this.#pose(n, el); this.#want(n, el); });
    for (const [id, n] of this.nodes) if (!seen.has(id)) { n.box.remove(); n.c.width = n.c.height = 0; this.nodes.delete(id); }
    if (this.sel && !seen.has(this.sel)) { const mine = this.mineNow; this.sel = null; this.cropping = null; if (!mine && this.mode) this.#stop(); this.o.onpick?.(null); }
    this.el.setAttribute('aria-label', '拼貼，' + list.length + ' 樣東西。方向鍵移動選到的那一樣，圖層清單可以一樣一樣選。'); this.mineNow = false; this.#overlay();
  }
  #pose(n, el, s = 1) { const { w, h: hh } = sizeOf(el), p = bleed(el), k = this.kr, W = (w + p * 2) * k, H = (hh + p * 2) * k; n.w = w; n.h = hh; n.p = p; n.at = [el.x, el.y, el.r]; n.box.style.width = W + 'px'; n.box.style.height = H + 'px'; n.box.style.transform = `translate3d(${el.x * k - W / 2}px,${el.y * k - H / 2}px,0) rotate(${el.r || 0}deg)${s === 1 ? '' : ` scale(${s})`}`; }
  /** 要重畫的排隊，一格畫面只畫一小段時間，拖動不會卡 */
  #want(n, el) { const { x, y, z, o, pw, ph, ...rest } = el, img = el.t === 'p' ? n.img : null, sig = canon(rest) + this.K.toFixed(3) + (img ? 1 : 0); if (n.sig === sig) { n.next = null; return; } n.next = { sig, el }; this.jobs.add(n); this.raf ||= requestAnimationFrame(() => this.#work()); if (el.t === 'p' && n.blob !== el.b) { n.blob = el.b; n.img = null; photoImg(el.b).then((im) => { if (this.closed || n.blob !== el.b) return; n.img = im; n.sig = ''; const now = this.now(el.id); if (now) this.#want(n, now); }, () => { n.lost = true; this.o.onlost?.(el.id); }); } }
  #work() { this.raf = 0; if (this.closed) return; const t = performance.now(); for (const n of this.jobs) { this.jobs.delete(n); if (!n.next || !n.box.isConnected) continue; const { sig, el } = n.next; n.next = null; this.#paint(n, el); n.sig = sig; if (performance.now() - t > 14) break; } if (this.jobs.size) this.raf = requestAnimationFrame(() => this.#work()); else this.o.onsettled?.(); }
  #paint(n, el) {
    if (!this.fontsOk) { this.fontsOk = true; fontsReady(['lite', 'dido']).then(() => { for (const m of this.nodes.values()) m.sig = ''; this.draw(); }); }
    let img = n.img; if (img && el.k) { const key = el.b + el.k; img = this.tones.get(key); if (!img) { img = toned(n.img, el.k, 1200); this.tones.set(key, img); if (this.tones.size > 14) this.tones.delete(this.tones.keys().next().value); } }
    paintEl(el, this.K, img, n.c); n.mask = null; if (!n.box.classList.contains('ok')) requestAnimationFrame(() => n.box.classList.add('ok'));
  }
  #back() { const d = this.desk.data, W = Math.round(1000 * this.K), H = Math.round(W * this.r); this.back.width = W; this.back.height = H; const g = this.back.getContext('2d'); g.scale(this.K, this.K); paintBack(g, 1000 * this.r, d.bg); }

  // ---------- 選取框、對齊線、對方的框 ----------
  #boxOf(el) { const { w, h: hh } = sizeOf(el), [ox, oy] = this.#origin(), k = this.k; return { x: ox + el.x * k, y: oy + el.y * k, w: w * k, h: hh * k, r: el.r || 0 }; }
  #overlay() {
    if (!this.kr) return; const el = this.sel && this.now(this.sel), f = this.frame;
    if (!el || this.o.readonly) f.hidden = true; else {
      const b = this.#boxOf(el), crop = this.cropping === this.sel, long = el.t === 'a' && artOf(el.i)?.long, side = el.t === 't' || el.t === 'p' || long, low = el.t === 'p', sig = [el.t, side, low, crop].join(); f.hidden = false;
      if (f.dataset.sig !== sig) { f.dataset.sig = sig; f.className = 'cl-frame' + (crop ? ' crop' : ''); f.replaceChildren(...(crop ? [] : [h('span.cl-h.turn', { 'data-h': 'turn' }, icon('rotate')), side && h('span.cl-h.side', { 'data-h': 'side' }, h('i')), low && h('span.cl-h.low', { 'data-h': 'low' }, h('i'))].filter(Boolean))); }
      f.style.width = b.w + 'px'; f.style.height = b.h + 'px'; f.style.transform = `translate3d(${b.x - b.w / 2}px,${b.y - b.h / 2}px,0) rotate(${b.r}deg)`; f.classList.toggle('tiny', Math.min(b.w, b.h) < 46);
    }
    const here = this.o.readonly ? [] : this.desk.here().filter((p) => p.e && this.nodes.has(p.e)), used = new Set();
    for (const p of here) { const e = this.desk.el(p.e); if (!e) continue; used.add(p.p); let t = this.tags.get(p.p); if (!t) { t = h('div.cl-peer', { class: tone(p.p) }, h('span', { 'data-no-hans': '' }, this.desk.app.room.nameOf(p.p))); this.tags.set(p.p, t); this.peers.append(t); } const b = this.#boxOf(e); t.style.width = b.w + 'px'; t.style.height = b.h + 'px'; t.style.transform = `translate3d(${b.x - b.w / 2}px,${b.y - b.h / 2}px,0) rotate(${b.r}deg)`; t.firstChild.style.transform = `rotate(${-b.r}deg)`; }
    for (const [p, t] of this.tags) if (!used.has(p)) { t.remove(); this.tags.delete(p); }
  }
  #guides(list) { this.lines.replaceChildren(...list.map(([axis, v]) => { const [ox, oy] = this.#origin(), k = this.k; return h('i', { class: axis, style: axis === 'x' ? { transform: `translate3d(${ox + v * k}px,${oy}px,0)`, height: 1000 * this.r * k + 'px' } : { transform: `translate3d(${ox}px,${oy + v * k}px,0)`, width: 1000 * k + 'px' } }); })); }

  // ---------- 選 ----------
  select(id) { if (id === this.sel) return; if (this.cropping) this.crop(null); if (id && this.desk.held(id)) { this.desk.app.toast(this.desk.app.room.nameOf(this.desk.held(id)) + '正在動這一樣，等一下'); return; } this.sel = id; this.desk.hold(id); this.#overlay(); this.o.onpick?.(id); }
  /** 點到哪一樣：從最上面往下找；素材和字看有沒有顏色，透明的地方點得穿 */
  #hit(p, keep) {
    const [x, y] = this.#unit(p), slop = 10 / this.k, inside = (el, m) => { const { w, h: hh } = sizeOf(el), [dx, dy] = turn(x - el.x, y - el.y, -(el.r || 0)), mx = Math.max(m, 22 / this.k - w / 2), my = Math.max(m, 22 / this.k - hh / 2); return Math.abs(dx) <= w / 2 + mx && Math.abs(dy) <= hh / 2 + my ? [dx + w / 2, dy + hh / 2, w, hh] : null; };
    const s = keep && this.sel && this.desk.el(this.sel); if (s && inside(s, slop)) return s.id;
    for (const el of this.desk.list().reverse()) { const i = inside(el, el.t === 'p' ? 0 : slop); if (!i) continue; if (el.t === 'a' && !this.#solid(el, i, slop)) continue; return el.id; }
    return null;
  }
  #solid(el, [x, y], slop) { const n = this.nodes.get(el.id); if (!n?.c.width) return true; const N = 48; if (!n.mask) { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(n.c, 0, 0, N, N); n.mask = g.getImageData(0, 0, N, N).data; } const W = n.w + n.p * 2, H = n.h + n.p * 2, cx = (x + n.p) / W * N, cy = (y + n.p) / H * N, rx = Math.max(1, slop / W * N), ry = Math.max(1, slop / H * N); for (let j = Math.floor(cy - ry); j <= cy + ry; j++) for (let i = Math.floor(cx - rx); i <= cx + rx; i++) if (i >= 0 && j >= 0 && i < N && j < N && n.mask[(j * N + i) * 4 + 3] > 40) return true; return false; }

  // ---------- 手勢 ----------
  #down(e) {
    if (e.button > 0 || this.pts.size >= 2) return; const p = this.#at(e); this.pts.set(e.pointerId, p); try { this.el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } this.el.classList.remove('keys'); if (document.activeElement !== this.el) this.el.focus({ preventScroll: true });
    if (this.pts.size === 2) { this.#two(); return; }
    this.p0 = p; this.moved = false; const g = e.target.closest?.('[data-h]')?.dataset.h; this.live = null;
    if (this.cropping) { this.mode = 'crop'; this.live = { ...this.desk.el(this.cropping) }; this.e0 = { ...this.live }; return; }
    if (g && this.sel) { this.mode = g; this.live = { ...this.desk.el(this.sel) }; this.e0 = { ...this.live, box: sizeOf(this.live) }; return; }
    this.at0 = this.#hit(p, true); this.mode = this.at0 ? 'maybe' : this.zoomed ? 'pan' : 'none'; this.l0 = { ...this.look };
  }
  #two() {
    const [a, b] = [...this.pts.values()]; this.moved = true; this.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; this.a0 = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD; this.c0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; this.#guides([]);
    if (this.cropping) { this.mode = 'cropzoom'; this.live = { ...(this.live || this.desk.el(this.cropping)) }; this.e0 = { ...this.live }; return; }
    if (this.sel && !this.o.readonly) { this.mode = 'pinch'; this.live = { ...(this.live || this.desk.el(this.sel)) }; this.e0 = { ...this.live }; return; }
    this.mode = 'zoom'; this.l0 = { ...this.look }; this.o0 = this.#origin(); this.k1 = this.k;
  }
  #move(e) {
    if (!this.pts.has(e.pointerId)) return; const p = this.#at(e); this.pts.set(e.pointerId, p); const dx = p[0] - this.p0[0], dy = p[1] - this.p0[1], k = this.k;
    if (!this.moved && Math.hypot(dx, dy) < 5) return;
    if (this.mode === 'maybe') {
      if (this.o.readonly || (this.zoomed && this.at0 !== this.sel)) this.mode = this.zoomed ? 'pan' : 'none';
      else { if (this.at0 !== this.sel) this.select(this.at0); if (this.sel !== this.at0) { this.mode = 'none'; return; } this.mode = 'drag'; this.live = { ...this.desk.el(this.sel) }; this.e0 = { ...this.live }; this.#ready(); }
    }
    this.moved = true; const el = this.live, s = this.e0;
    if (this.mode === 'pan') { this.look.x = this.l0.x + dx; this.look.y = this.l0.y + dy; this.#place(); return; }
    if (this.mode === 'zoom') { const [a, b] = [...this.pts.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], z = clamp(this.l0.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / this.d0, 1, 5), ux = (this.c0[0] - this.o0[0]) / this.k1, uy = (this.c0[1] - this.o0[1]) / this.k1; this.look.z = z; const w = 1000 * this.k, hh = w * this.r; this.look.x = c[0] - ux * this.k - (this.W - w) / 2; this.look.y = c[1] - uy * this.k - (this.H - hh) / 2; this.#place(); this.o.onzoom?.(z); return; }
    if (!el) return;
    if (this.mode === 'drag') { el.x = s.x + dx / k; el.y = s.y + dy / k; this.#guides(this.#snap(el)); this.#show(el); return; }
    if (this.mode === 'pinch') { const [a, b] = [...this.pts.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = Math.hypot(a[0] - b[0], a[1] - b[1]) / this.d0; this.#scale(el, s, f); el.r = this.#upright(level((s.r || 0) + Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD - this.a0)); el.x = s.x + (c[0] - this.c0[0]) / k; el.y = s.y + (c[1] - this.c0[1]) / k; this.#show(el, true); return; }
    if (this.mode === 'turn') { const [ox, oy] = this.#origin(), cx = ox + s.x * k, cy = oy + s.y * k, a0 = Math.atan2(this.p0[1] - cy, this.p0[0] - cx), a1 = Math.atan2(p[1] - cy, p[0] - cx); this.#scale(el, s, Math.hypot(p[0] - cx, p[1] - cy) / Math.max(12, Math.hypot(this.p0[0] - cx, this.p0[1] - cy))); el.r = this.#upright(level((s.r || 0) + (a1 - a0) / RAD)); this.#show(el, true); return; }
    if (this.mode === 'side' || this.mode === 'low') this.#stretch(el, s, turn(dx / k, dy / k, -(s.r || 0)));
    else if (this.mode === 'crop') this.#slide(el, s, dx, dy);
    else if (this.mode === 'cropzoom') { const [a, b] = [...this.pts.values()]; this.#slide(el, { ...s, c: [...(s.c || [.5, .5, 1]).slice(0, 2), clamp((s.c?.[2] || 1) * Math.hypot(a[0] - b[0], a[1] - b[1]) / this.d0, 1, 6)] }, (a[0] + b[0]) / 2 - this.c0[0], (a[1] + b[1]) / 2 - this.c0[1]); }
  }
  #ready() { this.el.classList.add('busy'); }
  #upright(r) { const near = Math.round(r / 45) * 45; return r1(Math.abs(r - near) < 2.4 ? level(near) : r); }
  /** 放大縮小：照片動長寬，字動字級，素材動寬 */
  #scale(el, s, f) { const { w, h: hh } = sizeOf(s), big = Math.max(w, hh), g = clamp(f, 24 / big, 2600 / big); if (el.t === 't') { const z = clamp(s.size * g, 10, 420); el.size = r1(z); if (s.w) el.w = r1(s.w * z / s.size); } else { el.w = r1(s.w * g); if (s.h) el.h = r1(s.h * g); } }
  /** 拉旁邊的把手：另一邊不動 */
  #stretch(el, s, [ux, uy]) {
    const low = this.mode === 'low', b = s.box; if (el.t === 'p') { if (low) el.h = r1(Math.max(40, s.h + uy)); else el.w = r1(Math.max(40, s.w + ux)); } else if (el.t === 't') { const least = s.size * 1.6; if (s.v) el.w = r1(Math.max(least, b.h + uy)); else el.w = r1(Math.max(least, b.w + ux)); } else el.w = r1(Math.max(40, s.w + ux));
    const n = sizeOf(el), [mx, my] = turn((n.w - b.w) / 2, (n.h - b.h) / 2, s.r || 0); el.x = s.x + mx; el.y = s.y + my; this.#show(el, true);
  }
  /** 裁切：窗戶不動，照片在後面滑 */
  #slide(el, s, dx, dy) { const im = this.nodes.get(el.id)?.img; if (!im) return; const iw = im.naturalWidth, ih = im.naturalHeight, c = s.c || [.5, .5, 1], [, , sw, sh] = windowOf(iw, ih, el.w, el.h, c), [ux, uy] = turn(dx / this.k, dy / this.k, -(s.r || 0)); el.c = tidyCrop(iw, ih, el.w, el.h, [c[0] - ux / el.w * sw / iw, c[1] - uy / el.h * sh / ih, c[2]]); this.#show(el, true); this.#ghost(); this.o.oncrop?.(el.c[2]); }
  #show(el, paint) { const n = this.nodes.get(el.id); if (!n) return; this.#pose(n, el); if (paint) this.#want(n, el); this.#overlay(); }
  #snap(el) {
    const { w, h: hh } = sizeOf(el), t = NEAR / this.k, flat = !((el.r || 0) % 90), side = Math.abs(el.r || 0) % 180 === 90, bw = side ? hh : w, bh = side ? w : hh, H = 1000 * this.r, X = [500, 0, 1000, 60, 940], Y = [H / 2, 0, H, 60, H - 60], out = [];
    for (const o of this.desk.list()) { if (o.id === el.id) continue; const z = sizeOf(o); X.push(o.x); Y.push(o.y); if (!((o.r || 0) % 180)) { X.push(o.x - z.w / 2, o.x + z.w / 2); Y.push(o.y - z.h / 2, o.y + z.h / 2); } }
    const best = (v, half, L) => { let b = null; for (const a of flat ? [0, -half, half] : [0]) for (const q of L) { const d = q - (v + a); if (Math.abs(d) < t && (!b || Math.abs(d) < Math.abs(b.d))) b = { d, q }; } return b; };
    const x = best(el.x, bw / 2, X), y = best(el.y, bh / 2, Y); if (x) { el.x += x.d; out.push(['x', x.q]); } if (y) { el.y += y.d; out.push(['y', y.q]); } return out;
  }
  #up(e, cancel) {
    if (!this.pts.has(e.pointerId)) return; const p = this.pts.get(e.pointerId); this.pts.delete(e.pointerId); if (this.el.hasPointerCapture?.(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
    if (this.pts.size === 1) {   // 兩指放開一指：剩下那指接著拖
      if (this.mode === 'zoom') { this.mode = 'pan'; this.p0 = [...this.pts.values()][0]; this.l0 = { ...this.look }; clearTimeout(this.sharpT); this.sharpT = setTimeout(() => this.#sharp(), 160); } else if (this.live) { this.p0 = [...this.pts.values()][0]; this.e0 = { ...this.live }; this.mode = this.cropping ? 'crop' : 'drag'; } return;
    }
    const m = this.mode, el = this.live; this.mode = null; this.el.classList.remove('busy'); this.#guides([]);
    if (m === 'pan' || m === 'zoom') { if (this.look.z < this.base * 1.04 && this.r <= 2) { this.look = { z: 1, x: 0, y: 0 }; this.o.onzoom?.(1); this.#place(); } this.#sharp(); }
    if (this.moved && el && !cancel) { const { id, box, ...rest } = el; void box; rest.x = r1(rest.x); rest.y = r1(rest.y); if (!rest.r) delete rest.r; this.live = null; this.mineNow = true; if (!this.desk.commit({ ['e:' + id]: rest })) this.draw(); return; }
    this.live = null; if (this.moved || cancel) { this.draw(); return; }
    if (m === 'crop') { const c = this.desk.el(this.cropping), z = c && sizeOf(c), [x, y] = this.#unit(p); if (c) { const [dx, dy] = turn(x - c.x, y - c.y, -(c.r || 0)); if (Math.abs(dx) > z.w / 2 || Math.abs(dy) > z.h / 2) this.crop(null); } return; }   // 點到照片外面＝裁好了
    const now = performance.now(), id = m === 'maybe' ? this.#hit(p) : null;
    if (id && id === this.last?.id && now - this.last.t < 340 && !this.o.readonly) { this.last = null; this.o.onedit?.(id); return; }
    this.last = { id, t: now }; if (!this.o.readonly) this.select(id);
  }
  #stop() { this.mode = null; this.live = null; this.moved = true; this.#guides([]); }

  // ---------- 裁切 ----------
  crop(id) { const was = this.cropping; if (id && !this.nodes.get(id)?.img) { this.desk.app.toast('照片還沒讀完，等一下'); return; } this.cropping = id; this.el.classList.toggle('cropping', !!id); if (was) { const n = this.nodes.get(was); n?.ghost?.remove(); if (n) { n.ghost = null; n.box.classList.remove('top'); } } if (id) { this.nodes.get(id).box.classList.add('top'); this.#ghost(); } this.#overlay(); this.o.onmode?.(id); }
  /** 裁切時把整張照片淡淡地露出來 */
  #ghost() { const id = this.cropping, n = this.nodes.get(id), el = this.now(id); if (!n?.img || !el) return; const im = n.img, iw = im.naturalWidth, ih = im.naturalHeight, [sx, sy, sw] = windowOf(iw, ih, el.w, el.h, el.c), f = el.w / sw * this.kr, pad = photoPad(el), p = bleed(el); if (!n.ghost) { n.ghost = h('img.cl-ghost', { src: im.src, alt: '' }); n.box.prepend(n.ghost); } Object.assign(n.ghost.style, { width: iw * f + 'px', height: ih * f + 'px', left: (p + pad[3]) * this.kr - sx * f + 'px', top: (p + pad[0]) * this.kr - sy * f + 'px' }); }
  cropZoom(z, final) { const el = { ...this.desk.el(this.cropping), ...(this.live || {}) }, im = this.nodes.get(this.cropping)?.img; if (!im) return; const c = el.c || [.5, .5, 1]; el.c = tidyCrop(im.naturalWidth, im.naturalHeight, el.w, el.h, [c[0], c[1], z]); if (final) { this.live = null; this.mineNow = true; this.desk.commit({ ['e:' + el.id]: el }); } else { this.live = el; this.#show(el, true); } this.#ghost(); }

  // ---------- 鍵盤 ----------
  #key(e) {
    if (e.isComposing || this.o.readonly) return; const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), el = this.sel && this.desk.el(this.sel), stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (mod && k === 'z') { stop(); if (e.shiftKey) this.desk.redo(); else this.desk.undo(); return; } if (k === 'escape' && (this.sel || this.cropping)) { stop(); if (this.cropping) this.crop(null); else this.select(null); return; } if (!el) return;
    if (k === 'backspace' || k === 'delete') { stop(); this.o.onkey?.('drop'); return; } if (mod && k === 'd') { stop(); this.o.onkey?.('copy'); return; }
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]; if (d) { stop(); this.nudge(d[0] * (e.shiftKey ? 10 : 2), d[1] * (e.shiftKey ? 10 : 2)); }
  }
  nudge(dx, dy, dr = 0, f = 1) { const el = this.sel && this.desk.el(this.sel); if (!el) return; const n = { ...el, x: r1(el.x + dx), y: r1(el.y + dy) }; if (dr) { n.r = r1(level((el.r || 0) + dr)); if (!n.r) delete n.r; } if (f !== 1) this.#scale(n, el, f); this.mineNow = true; this.desk.commit({ ['e:' + el.id]: n }, { join: 'nudge' + el.id }); }
}
/** 對準的地方不能超出照片，存起來的就是看得到那一塊的正中間 */
export function tidyCrop(iw, ih, w, h2, c) { const [x, y, sw, sh] = windowOf(iw, ih, w, h2, c), r4 = (v) => Math.round(v * 1e4) / 1e4; return [r4((x + sw / 2) / iw), r4((y + sh / 2) / ih), Math.round(c[2] * 100) / 100]; }
