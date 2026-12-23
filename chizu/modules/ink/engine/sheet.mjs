// 紙面：一疊頁面、切成方塊的畫布（只畫看得到的）、復原紀錄、縮放。不依賴畫面框架，InkPad 和手寫本共用。
// 頁面＝{ id, strokes, h, paper, tone, bg }，物件不可變；座標一律是「紙寬 1000」的單位。
// 從下到上四層：紙（底色、PDF）→ 方塊（線與字）→ 正在寫的那一筆 → 選取框、直尺。螢光筆寫的時候那一筆會先鑽到方塊下面。
import { overlaps, unionBoxes, clamp } from '../../../canvas/geom.mjs';
import { watchTheme } from '../../../canvas/theme.mjs';
import { Look, drawStroke, orderOf, shadeOf } from './paint.mjs';
import { paintPaper, rowsOf, hOf, MAX_H } from './paper.mjs';
import { brushOf } from './pens.mjs';
import { boxOf, boxOfAll, lowest } from './strokes.mjs';
import { Wet } from './wet.mjs';
import { Hand } from './hand.mjs';
import { Selection } from './select.mjs';
import { Ruler } from './ruler.mjs';

const TILE = 1024, SPARE = 6, BUDGET = 9;
export const el = (cls, tag = 'div') => { const n = document.createElement(tag); n.className = cls; return n; };
const grow = (b, by) => ({ x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 });

export class Sheet {
  /** opt：scroller 會捲動的外框（沒有就跟著內容高）、width() 紙要多寬、margin { x, top, bottom }、gap 頁與頁的距離、clear 透明不畫紙、
   *  readOnly、grow 寫到底自動變長、minRows、zoomable、finger 'auto'|'draw'|'scroll'、penSeen、feel、steady、shapes、
   *  onChange(pages, { label })、onState()、onSelect(選取|null)、onTap(筆畫, 頁)、onPen()、onView()、paintBg(page, 寬) → Promise<canvas|img> */
  constructor(host, opt = {}) {
    this.host = host; this.opt = opt; this.pages = []; this.spot = new Map(); this.tiles = new Map(); this.spare = []; this.papers = new Map(); this.looks = new Map(); this.hidden = new Set();
    this.past = []; this.next = []; this.zoom = 1; this.pw = 0; this.dpr = 1; this.clock = null; this.tool = { kind: 'draw', b: 'pen', c: 'ink', s: 4.5 }; this.off = [];
    host.classList.add('ik-host'); this.floor = el('ik-floor'); this.wall = el('ik-wall'); this.over = el('ik-over'); this.wet = new Wet(); host.append(this.floor, this.wall, this.wet.el, this.over);
    this.hand = new Hand(this); this.ruler = null; this.selection = null;
    const room = opt.scroller || opt.box || host.parentElement; this.ro = new ResizeObserver(() => this.resized()); this.ro.observe(room);
    this.listen(opt.scroller || window, 'scroll', () => { this.wet.stale = true; this.need(); this.ruler?.keepIn(); opt.onView?.(); }, { passive: true });
    // 從畫面外滑進來的（手機底部面板、收合的區塊）：沒有捲動也沒有改大小，要自己看有沒有露出來
    if (typeof IntersectionObserver === 'function') { const io = new IntersectionObserver(() => { this.wet.stale = true; this.need(); }, { threshold: [0, 0.25, 0.5, 0.75, 1] }); io.observe(host); this.off.push(() => io.disconnect()); }
    this.off.push(watchTheme(() => { clearTimeout(this.themeWait); this.themeWait = setTimeout(() => this.recolor(), 40); }));
  }
  listen(target, type, fn, o) { target.addEventListener(type, fn, o); this.off.push(() => target.removeEventListener(type, fn, o)); }
  destroy() { this.selection?.close(); this.ro.disconnect(); this.hand.destroy(); clearTimeout(this.themeWait); cancelAnimationFrame(this.frame); for (const f of this.off) f(); for (const t of [...this.tiles.values(), ...this.spare]) t.canvas.width = t.canvas.height = 0; this.wet.destroy(); this.host.replaceChildren(); this.dead = true; }

  // ---------- 頁面與版面 ----------
  page(id) { return this.pages.find((p) => p.id === id); }
  get unit() { return this.pw / 1000; }   // 一單位幾個 CSS 像素
  get k() { return (this.pw * this.dpr) / 1000; }
  snap(v) { return Math.round(v * this.dpr) / this.dpr; }
  rows(page) { return Math.max(rowsOf(page), this.opt.minRows?.() || 0); }
  /** 換一疊頁面（從外面來的，不記復原） */
  setPages(pages) { this.selection?.close(); this.past = []; this.next = []; this.show(pages); this.state(); }
  layout() {
    const { scroller, margin = {}, gap = 0 } = this.opt; this.dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const base = this.opt.width ? this.opt.width() : this.host.parentElement.clientWidth; if (!base) return;
    this.pw = this.snap(base * this.zoom); const x = margin.x || 0, W = scroller ? Math.max(scroller.clientWidth, this.pw + x * 2) : this.pw, left = this.snap((W - this.pw) / 2); let top = this.snap(margin.top || 0);
    this.spot.clear();
    for (const p of this.pages) { const rows = this.rows(p), h = this.snap(rows * this.unit); this.spot.set(p.id, { left, top, w: this.pw, h, rows }); top += h + (p.endless ? 0 : gap); }
    const last = this.pages.at(-1); if (last && !last.endless) top -= gap;
    this.host.style.width = W + 'px'; this.host.style.height = top + (margin.bottom || 0) + 'px'; this.wet.stale = true; this.layPapers();
  }
  layPapers() {
    const keep = new Set();
    this.pages.forEach((p, i) => {
      const s = this.spot.get(p.id); if (!s) return; keep.add(p.id); let n = this.papers.get(p.id); if (!n) { n = el('ik-paper'); this.papers.set(p.id, n); this.floor.append(n); }
      n.className = `ik-paper is-${this.toneOf(p)}${p.endless ? ' is-endless' : ''}${this.opt.clear ? ' is-clear' : ''}`; this.setMode(n, this.toneOf(p)); n.setAttribute('aria-label', `第 ${i + 1} 頁`);
      Object.assign(n.style, { left: s.left + 'px', top: s.top + 'px', width: s.w + 'px', height: s.h + 'px' });
    });
    for (const [id, n] of this.papers) if (!keep.has(id)) { n.remove(); this.papers.delete(id); }
  }
  toneOf(p) { return p.tone && p.tone !== 'auto' ? p.tone : p.bg ? 'white' : 'auto'; }
  setMode(node, tone) { const root = document.documentElement.dataset; if (tone === 'auto') { delete node.dataset.mode; delete node.dataset.theme; } else { node.dataset.mode = tone === 'dark' ? 'dark' : 'light'; node.dataset.theme = root.theme || ''; } }
  /** 這一頁的顏色表。日夜不同的紙各有一份 */
  lookOf(p) {
    const tone = this.toneOf(p), key = tone === 'cream' ? 'white' : tone; let l = this.looks.get(key);
    if (!l) { const n = el('ik-probe'); this.setMode(n, key); this.host.append(n); l = new Look(n); l.node = n; l.tone = key; this.looks.set(key, l); }
    return l;
  }
  recolor() { if (this.dead) return; for (const l of this.looks.values()) { this.setMode(l.node, l.tone); l.refresh(); } this.layPapers(); this.repaintAll(); this.selection?.redraw(); }
  resized() { if (this.dead) return; const at = this.anchor(); const before = this.pw; this.layout(); if (this.pw !== before) { this.agePrevious(); this.keep(at); } this.need(); this.selection?.place(); this.ruler?.keepIn(); this.opt.onView?.(); }

  /** 換成新的一疊；只重畫真的不一樣的地方 */
  show(next) {
    const prev = new Map(this.pages.map((p) => [p.id, p])), old = new Map(this.spot); this.pages = next; this.layout();
    for (const p of next) {
      const was = prev.get(p.id), a = old.get(p.id), b = this.spot.get(p.id); if (!was || !b) continue;
      const moved = !a || a.top !== b.top || a.left !== b.left || a.w !== b.w; if (moved) this.moveTiles(p.id, b);
      if (was.paper !== p.paper || this.toneOf(was) !== this.toneOf(p) || was.bg !== p.bg || a?.h !== b.h) { this.repaint(p.id); if (was.bg !== p.bg) this.dropBg(p.id); } else if (was.strokes !== p.strokes) this.repaintDiff(p.id, was.strokes, p.strokes);
    }
    for (const id of prev.keys()) if (!this.page(id)) { this.clearTiles(id); this.dropBg(id); }
    this.need();
  }
  repaintDiff(id, a, b) {
    const A = new Set(a), B = new Set(b), changed = [...a.filter((s) => !B.has(s)), ...b.filter((s) => !A.has(s))];
    if (changed.length > 60) this.repaint(id); else if (changed.length) this.repaint(id, boxOfAll(changed)); else this.repaint(id);
  }

  // ---------- 改動與復原 ----------
  state() { this.opt.onState?.(); }
  remember(pages, label) { this.past.push({ pages, label }); if (this.past.length > 300) this.past.shift(); this.next = []; }
  commit(next, label = '手寫') { if (next === this.pages) return; this.remember(this.pages, label); this.show(next); this.opt.onChange?.(next, { label }); this.state(); }
  /** 畫面已經改好了（擦、拖），只要記下「之前長怎樣」 */
  record(before, label) { if (before === this.pages) return; this.remember(before, label); this.opt.onChange?.(this.pages, { label }); this.state(); }
  swap(id, patch) { this.pages = this.pages.map((p) => (p.id === id ? { ...p, ...patch } : p)); }
  add(id, stroke, label = '寫字') {
    const before = this.pages; this.swap(id, { strokes: [...(this.page(id).strokes || []), stroke] });
    if (stroke.b === 'highlighter') this.repaint(id, boxOf(stroke)); else this.drawOnTop(id, stroke);
    this.growPage(id, stroke); this.record(before, label);
  }
  // 快寫到底了就先把紙接長，不用停下來找「加一頁」
  growPage(id, stroke) {
    const p = this.page(id); if (!(this.opt.grow || p.endless) || p.bg) return; const rows = rowsOf(p), b = boxOf(stroke), low = b.y + b.h; if (rows - low > 240) return;
    const to = Math.min(MAX_H, hOf(low + 700)); if (to > p.h) { this.swap(id, { h: to }); this.layout(); this.stretch(id); return; }
    if (p.endless && this.pages.at(-1).id === id && this.opt.newPage) { this.pages = [...this.pages, this.opt.newPage(p)]; this.layout(); this.need(); }
  }
  // 紙變長：原本最下面那排方塊的高度可能不夠，重畫那一排
  stretch(id) { const s = this.spot.get(id), H = Math.round(s.h * this.dpr); for (const [key, t] of this.tiles) if (t.id === id && t.y + t.h < Math.min(H, t.y + TILE)) { this.give(t); this.tiles.delete(key); } this.need(); }
  undo() { return this.step(this.past, this.next); }
  redo() { return this.step(this.next, this.past); }
  step(from, to) {
    this.selection?.close(); const s = from.pop(); if (!s) return null;
    to.push({ pages: this.pages, label: s.label }); this.show(s.pages); this.opt.onChange?.(s.pages, { label: s.label, undo: true }); this.state(); return s.label;
  }
  tidy() { const p = this.pages; return p.reduce((n, x) => n + (x.strokes?.length || 0), 0); }

  // ---------- 看得到的範圍、座標 ----------
  visible() {
    const r = this.host.getBoundingClientRect(), s = this.opt.scroller?.getBoundingClientRect() || { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, z = r.width / (this.host.offsetWidth || 1) || 1;
    const x = Math.max(0, (s.left - r.left) / z), y = Math.max(0, (s.top - r.top) / z), right = Math.min(this.host.offsetWidth, (s.right - r.left) / z), bottom = Math.min(this.host.offsetHeight, (s.bottom - r.top) / z);
    return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y), left: r.left, topEdge: r.top, z };
  }
  /** 畫面上的一點 → 紙面（CSS 像素） */
  onHost(cx, cy) { const r = this.rect || this.host.getBoundingClientRect(), z = r.width / (this.host.offsetWidth || 1) || 1; return { x: (cx - r.left) / z, y: (cy - r.top) / z }; }
  toPage(id, cx, cy) { const h = this.onHost(cx, cy), s = this.spot.get(id); return { x: (h.x - s.left) / this.unit, y: (h.y - s.top) / this.unit }; }
  /** 這一點在哪一頁；near 時沒點在紙上也給最近的一頁 */
  locate(cx, cy, near = false) {
    const h = this.onHost(cx, cy); let best = null, far = Infinity;
    for (const p of this.pages) { const s = this.spot.get(p.id); if (!s) continue; const d = Math.max(s.top - h.y, h.y - s.top - s.h, 0) + Math.max(s.left - h.x, h.x - s.left - s.w, 0); if (d < far) { far = d; best = p; } if (!d) break; }
    return best && (near || far < 1) ? { page: best, ...this.toPage(best.id, cx, cy) } : null;
  }
  /** 現在在看哪一頁 */
  current() { const v = this.visible(), mid = v.y + v.h * 0.4; let i = 0; this.pages.forEach((p, n) => { const s = this.spot.get(p.id); if (s && s.top <= mid) i = n; }); return i; }
  goPage(id, smooth = true) { const s = this.spot.get(id), sc = this.opt.scroller; if (s && sc) sc.scrollTo({ top: Math.max(0, s.top - (this.opt.margin?.top || 0)), behavior: smooth ? 'smooth' : 'auto' }); }
  goY(id, y) { const s = this.spot.get(id), sc = this.opt.scroller; if (!s || !sc) return; const at = s.top + y * this.unit; if (at < sc.scrollTop + 60 || at > sc.scrollTop + sc.clientHeight - 140) sc.scrollTo({ top: at - sc.clientHeight * 0.4, behavior: 'smooth' }); }

  // ---------- 縮放 ----------
  anchor(cx, cy) { const s = this.opt.scroller; if (!s || !this.pages.length || !this.pw) return null; const r = s.getBoundingClientRect(), x = cx ?? r.left + r.width / 2, y = cy ?? r.top + r.height * 0.35, at = this.locate(x, y, true); return at && { id: at.page.id, x: at.x, y: at.y, sx: x - r.left, sy: y - r.top }; }
  keep(at, tx = 0, ty = 0) { if (!at) return; const s = this.spot.get(at.id), sc = this.opt.scroller; if (!s || !sc) return; sc.scrollLeft = s.left + at.x * this.unit - at.sx - tx; sc.scrollTop = s.top + at.y * this.unit - at.sy - ty; }
  zoomTo(z, cx, cy, tx = 0, ty = 0) {
    z = clamp(z, this.opt.minZoom || 0.4, 5); if (Math.abs(z - 1) < 0.035) z = 1;
    this.host.style.transform = ''; const at = this.pinch?.at || this.anchor(cx, cy); this.pinch = null; if (z !== this.zoom) { this.zoom = z; this.layout(); this.agePrevious(); }
    this.keep(at, tx, ty); this.need(); this.selection?.place(); this.opt.onView?.();
  }
  // 兩指還沒放開時只用 CSS 放大，放開才重新畫清楚
  pinchTo(k, cx, cy, tx, ty) {
    if (!this.pinch) { const h = this.onHost(cx, cy); this.pinch = { at: this.anchor(cx, cy), x: h.x, y: h.y }; }
    const { x, y } = this.pinch; k = clamp(k * this.zoom, this.opt.minZoom || 0.4, 5) / this.zoom; this.pinch.k = k;
    this.host.style.transformOrigin = '0 0'; this.host.style.transform = `translate(${x * (1 - k) + tx}px, ${y * (1 - k) + ty}px) scale(${k})`;
  }

  // ---------- 方塊 ----------
  /** 看得到的地方要有方塊；離得遠的收回來重複用 */
  need() {
    if (this.dead || !this.pw) return; const v = this.visible(), pad = this.opt.scroller ? v.h * 0.5 : 400, wanted = new Set(), k = this.k, cy = v.y + v.h / 2; this.view = v;
    if (!v.w || !v.h) return;
    for (const p of this.pages) {
      const s = this.spot.get(p.id); if (!s || s.top > v.y + v.h + pad || s.top + s.h < v.y - pad) continue;
      const W = Math.round(s.w * this.dpr), H = Math.round(s.h * this.dpr), T = TILE / this.dpr;
      const r0 = Math.max(0, Math.floor((v.y - pad - s.top) / T)), r1 = Math.min(Math.ceil(H / TILE) - 1, Math.floor((v.y + v.h + pad - s.top) / T)), c0 = Math.max(0, Math.floor((v.x - s.left) / T)), c1 = Math.min(Math.ceil(W / TILE) - 1, Math.floor((v.x + v.w - s.left) / T));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const key = `${p.id} ${c} ${r}`; wanted.add(key); let t = this.tiles.get(key); if (t && t.k === k) { t.far = Math.abs(s.top + (r + 0.5) * T - cy); continue; }
        t = this.take(); Object.assign(t, { id: p.id, k, x: c * TILE, y: r * TILE, w: Math.min(TILE, W - c * TILE), h: Math.min(TILE, H - r * TILE), far: Math.abs(s.top + (r + 0.5) * T - cy) });
        t.canvas.width = t.w; t.canvas.height = t.h; t.canvas.style.width = t.w / this.dpr + 'px'; t.canvas.style.height = t.h / this.dpr + 'px'; t.canvas.classList.toggle('is-mul', p.bg?.kind === 'pdf'); this.put(t, s); this.wall.append(t.canvas); this.tiles.set(key, t); t.job = {};
      }
      if (p.bg) this.needBg(p, s);
    }
    for (const [key, t] of this.tiles) if (!wanted.has(key)) { this.give(t); this.tiles.delete(key); }
    this.run();
  }
  put(t, s) { t.canvas.style.left = s.left + t.x / this.dpr + 'px'; t.canvas.style.top = s.top + t.y / this.dpr + 'px'; }
  take() { return this.spare.pop() || (() => { const canvas = el('ik-tile', 'canvas'); return { canvas, ctx: canvas.getContext('2d') }; })(); }
  give(t) { t.canvas.remove(); t.job = null; if (this.spare.length < SPARE) this.spare.push(t); else t.canvas.width = t.canvas.height = 0; }
  moveTiles(id, s) { for (const t of this.tiles.values()) if (t.id === id && t.k === this.k) this.put(t, s); }
  clearTiles(id) { for (const [key, t] of this.tiles) if (t.id === id) { this.give(t); this.tiles.delete(key); } }
  // 縮放之後，舊的方塊先拉大墊著，新的畫好才拿掉，不會閃一下空白
  agePrevious() {
    this.dropAged(); const aged = []; for (const [, t] of this.tiles) { const s = this.spot.get(t.id), f = this.k / t.k; if (!s || t.job) { this.give(t); continue; } Object.assign(t.canvas.style, { left: s.left + (t.x * f) / this.dpr + 'px', top: s.top + (t.y * f) / this.dpr + 'px', width: (t.w * f) / this.dpr + 'px', height: (t.h * f) / this.dpr + 'px' }); aged.push(t); }
    this.tiles.clear(); this.aged = aged;
  }
  dropAged() { for (const t of this.aged || []) { t.canvas.remove(); t.canvas.width = t.canvas.height = 0; } this.aged = null; }

  repaintAll() { for (const t of this.tiles.values()) t.job = {}; this.run(); }
  /** 重畫一頁，或只重畫一小塊（單位）。小塊馬上畫，不等下一格 */
  repaint(id, box) {
    for (const t of this.tiles.values()) {
      if (t.id !== id) continue; if (!box || t.job) { t.job = {}; continue; }
      const k = t.k, x = Math.floor(box.x * k - t.x) - 2, y = Math.floor(box.y * k - t.y) - 2, r = Math.ceil((box.x + box.w) * k - t.x) + 2, b = Math.ceil((box.y + box.h) * k - t.y) + 2, X = Math.max(0, x), Y = Math.max(0, y), R = Math.min(t.w, r), B = Math.min(t.h, b); if (R <= X || B <= Y) continue;
      const g = t.ctx; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(X, Y, R - X, B - Y); g.clip(); const job = { area: { x: X, y: Y, w: R - X, h: B - Y } }; this.paint(t, job, Infinity); g.restore();
    }
    this.run();
  }
  drawOnTop(id, s) {
    const b = boxOf(s), page = this.page(id), look = this.lookOf(page);
    for (const t of this.tiles.values()) {
      if (t.id !== id) continue; if (t.job) { t.job = {}; continue; }
      if (!overlaps(b, { x: t.x / t.k, y: t.y / t.k, w: t.w / t.k, h: t.h / t.k })) continue;
      t.ctx.setTransform(t.k, 0, 0, t.k, -t.x, -t.y); drawStroke(t.ctx, s, look, { k: t.k, alpha: shadeOf(s, this.clock) }); t.ctx.globalAlpha = 1;
    }
    this.run();
  }
  // 畫一塊；時間到了就先停，下一格接著畫（回傳 false）
  paint(t, job, until) {
    const g = t.ctx, page = this.page(t.id); if (!page) return true; const look = this.lookOf(page), k = t.k;
    if (!job.list) {
      const a = job.area || { x: 0, y: 0, w: t.w, h: t.h }, region = grow({ x: (a.x + t.x) / k, y: (a.y + t.y) / k, w: a.w / k, h: a.h / k }, 1); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(a.x, a.y, a.w, a.h);
      if (!this.opt.clear && !page.bg) paintPaper(g, page.paper, this.spot.get(page.id).rows, { k, ox: t.x, oy: t.y, region, look, thick: Math.max(1, Math.round(this.dpr * 0.75)) });
      job.list = orderOf(page.strokes || [], region, this.hidden); job.i = 0;
    }
    g.setTransform(k, 0, 0, k, -t.x, -t.y);
    while (job.i < job.list.length) { const s = job.list[job.i++], alpha = shadeOf(s, this.clock); if (alpha) drawStroke(g, s, look, { k, alpha }); if (!(job.i & 15) && performance.now() > until) return false; }
    g.globalAlpha = 1; return true;
  }
  run() { if (!this.frame && !this.dead) this.frame = requestAnimationFrame(() => { this.frame = 0; this.pump(); }); }
  pump() {
    if (this.dead) return; const until = performance.now() + (this.hand.active ? 3 : BUDGET), list = [...this.tiles.values()].filter((t) => t.job).sort((a, b) => a.far - b.far);
    for (const t of list) { if (!this.paint(t, t.job, until)) break; t.job = null; if (performance.now() > until) break; }
    if (list.some((t) => t.job)) this.run(); else { if (this.aged) this.dropAged(); this.ready?.(); }
  }
  /** 等看得到的都畫好（匯出、測試用） */
  idle() { return new Promise((r) => { const ok = () => { this.ready = null; r(); }; if (![...this.tiles.values()].some((t) => t.job) && !this.frame) ok(); else this.ready = ok; }); }

  // ---------- 底圖（PDF、圖片） ----------
  async needBg(p, s) {
    const n = this.papers.get(p.id), W = Math.min(3000, Math.round(s.w * this.dpr)); if (!n || !this.opt.paintBg) return; const had = n.bgWidth || 0; if (n.bgBusy || (had && W <= had * 1.25)) return;
    n.bgBusy = true; try { const pic = await this.opt.paintBg(p, W); if (this.dead || !this.papers.has(p.id)) return; pic.className = 'ik-bg'; n.querySelector('.ik-bg')?.remove(); n.append(pic); n.bgWidth = W; n.classList.remove('is-broken'); delete n.dataset.note; } catch (e) { n.classList.add('is-broken'); n.dataset.note = e.message || '這一頁的底圖打不開'; n.bgWidth = Infinity; } finally { n.bgBusy = false; }
  }
  dropBg(id) { const n = this.papers.get(id); if (n) { n.querySelector('.ik-bg')?.remove(); n.bgWidth = 0; n.classList.remove('is-broken'); } }

  // ---------- 工具 ----------
  setTool(tool) { if (tool.kind !== this.tool.kind && tool.kind !== 'lasso') this.selection?.close(); this.tool = tool; this.wet.under(tool.kind === 'draw' && !!brushOf(tool.b).flat, brushOf(tool.b).alpha); this.host.dataset.tool = tool.kind; this.hand.ringOff(); }
  select(id, items) { this.selection?.close(); if (items.length) { this.selection = new Selection(this, id, items); this.opt.onSelect?.(this.selection); } }
  toggleRuler(on = !this.ruler) { if (on && !this.ruler) this.ruler = new Ruler(this); else if (!on && this.ruler) { this.ruler.close(); this.ruler = null; } this.state(); }
  /** 回放：{ at 時刻, dim 還沒寫到的濃淡 }；null 恢復平常 */
  setClock(clock) { this.clock = clock; this.repaintAll(); }
  low(id) { return lowest(this.page(id)?.strokes || []); }
}
export { unionBoxes };
