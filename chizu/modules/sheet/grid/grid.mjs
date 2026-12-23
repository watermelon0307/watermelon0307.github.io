// 格子畫面：捲動、縮放、滑鼠、手指。捲動用瀏覽器自己的（手機才有慣性），畫布黏在捲動框裡，捲到哪裡就重畫哪裡。
import { effect, signal } from '../../../core/lib.mjs';
import { isDark, themeNow } from '../../../core/theme.mjs';
import { isTouch } from '../../../core/ui.mjs';
import { isNumeric } from '../../../calc/values.mjs';
import { DEFAULTS } from '../../../calc/sheet.mjs';
import { MAX_ROWS, MAX_COLS } from '../../../calc/refs.mjs';
import { Axis } from './axis.mjs';
import { paint, Colors } from './paint.mjs';
import { uiFont, forgetFont } from '../text.mjs';
import { one, wholeCols, wholeRows } from '../session.mjs';
import { resize, fillTo, fillAuto, moveTo } from '../ops.mjs';

const PAINTS = { bg: '--bg', surface: '--surface', head: '--surface-2', line: '--line-2', edge: '--line', ink: '--ink', ink2: '--ink-2', ink3: '--ink-3', accent: '--accent', onAccent: '--accent-ink', soft: '--accent-soft', focus: '--focus', ok: '--matcha-ink', warn: '--caramel-ink', bad: '--bad', link: '--sea-ink', note: '--caramel-ink', star: '--accent-2', chip: '--fill' }, TONES = ['sea', 'taro', 'matcha', 'strawberry', 'caramel', 'cocoa'];
const hexOf = (n) => '#' + n.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** 'rgb(…)'、'color(srgb …)' → [r, g, b, a]（0–255） */
function readRGB(css) { const n = (css.match(/-?[\d.]+(?:e-?\d+)?%?/g) || []).map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : +v)), k = /^color\(/.test(css) ? 255 : 1; return [(n[0] || 0) * k, (n[1] || 0) * k, (n[2] || 0) * k, n[3] ?? 1]; }
const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));

export class Grid {
  /** el：{ host, scroll, space, canvas }；bare：只看不選（嵌在筆記裡）；on：{ menu, filter, options, open } */
  constructor(el, s, { bare = false, on = {} } = {}) {
    Object.assign(this, { el, s, bare, on, pins: new Set(), cache: new Map(), sx: 0, sy: 0, w: 0, h: 0, dpr: 1, raf: 0, stale: true, preview: null, zones: [], offs: [], hover: signal(null), last: 'mouse' });
    this.touch = isTouch.peek?.() ?? !!isTouch; this.ctx = el.canvas.getContext('2d'); s.grid = bare ? s.grid : this; this.font = uiFont(); this.readTheme();
    const listen = (t, n, f, o) => { t.addEventListener(n, f, o); this.offs.push(() => t.removeEventListener(n, f, o)); }, sc = el.scroll, onCells = (f) => (e) => { if (!e.target.closest?.('.ss-over')) f(e); };   // 浮在格子上的東西（輸入框、圖表、按鈕）自己處理
    listen(sc, 'scroll', () => { this.hover.value = null; this.dirty(); }, { passive: true }); listen(sc, 'pointerdown', onCells((e) => this.down(e))); listen(sc, 'pointermove', onCells((e) => this.over(e))); listen(sc, 'pointerleave', () => this.tip(null)); listen(sc, 'pointercancel', () => this.dropPress()); listen(sc, 'pointerup', () => this.dropPress());
    listen(sc, 'mousedown', onCells((e) => e.preventDefault())); listen(sc, 'click', onCells((e) => this.click(e)));   // 點格子不要把焦點從輸入框搶走
    listen(sc, 'dblclick', onCells((e) => this.dbl(e))); listen(sc, 'contextmenu', onCells((e) => this.context(e))); listen(sc, 'wheel', (e) => this.wheel(e), { passive: false });
    listen(sc, 'touchstart', (e) => this.pinchStart(e), { passive: true }); listen(sc, 'touchmove', (e) => this.pinchMove(e), { passive: false }); listen(sc, 'touchend', () => this.pinchEnd(), { passive: true }); listen(sc, 'gesturestart', (e) => e.preventDefault(), { passive: false });
    const ro = new ResizeObserver(() => this.size()); ro.observe(el.host); this.offs.push(() => ro.disconnect()); if (document.fonts?.addEventListener) listen(document.fonts, 'loadingdone', () => { forgetFont(); this.font = uiFont(); this.cache.clear(); this.dirty(); });
    this.offs.push(effect(() => { isDark.value; themeNow.value; const t = setTimeout(() => { this.readTheme(); this.dirty(); }, 30), u = setTimeout(() => { this.readTheme(); this.dirty(); }, 400); return () => { clearTimeout(t); clearTimeout(u); }; }));
    this.offs.push(effect(() => { s.cur.value; s.doc.geo.value; s.zoom.value; this.stale = true; this.cache.clear(); this.dirty(); })); this.offs.push(effect(() => { s.doc.rev.value; this.cache.clear(); this.dirty(); })); if (!bare) this.offs.push(effect(() => { s.sel.value; s.edit.value; s.copied.value; s.finding.value; s.panel.value; this.dirty(); }));
    this.size();
  }
  destroy() { cancelAnimationFrame(this.raf); this.offs.forEach((f) => f()); this.dropPress(); if (this.s.grid === this) this.s.grid = null; }
  get sheet() { return this.s.cur.peek(); }

  readTheme() {
    const p = document.createElement('i'); p.style.display = 'none'; this.el.host.append(p); const read = (name) => { p.style.color = `var(${name})`; return readRGB(getComputedStyle(p).color); }, t = {}, paper = over(read('--surface'), over(read('--bg'), [255, 255, 255]));
    for (const [k, name] of Object.entries(PAINTS)) t[k] = hexOf(over(read(name), paper)); t.tones = Object.fromEntries(TONES.map((n) => [n, hexOf(over(read(`--${n}-ink`), paper))])); p.remove(); const [r, g, b] = readRGB(`rgb(${parseInt(t.focus.slice(1, 3), 16)} ${parseInt(t.focus.slice(3, 5), 16)} ${parseInt(t.focus.slice(5), 16)})`); t.pick = `rgba(${r},${g},${b},.13)`;
    t.dark = (parseInt(t.surface.slice(1, 3), 16) + parseInt(t.surface.slice(3, 5), 16) + parseInt(t.surface.slice(5), 16)) / 3 < 128; this.t = t; this.colors = new Colors(t);
  }
  size() { const r = this.el.scroll, w = r.clientWidth, h = r.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1); if (!w || !h) return; if (w === this.w && h === this.h && dpr === this.dpr) return; Object.assign(this, { w, h, dpr }); const c = this.el.canvas; if (this.el.over) { this.el.over.style.width = w + 'px'; this.el.over.style.height = h + 'px'; } c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; this.stale = true; this.draw(); }
  dirty() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  px(v) { return Math.round(v * this.z); }

  // ── 排版與重畫 ──
  layout() {
    const x = this.sheet; this.z = this.s.zoom.peek(); this.s.book.recalc(); const off = x.filtered.size ? new Set([...x.hiddenRows, ...x.filtered]) : x.hiddenRows; this.rows = new Axis(x.rows, DEFAULTS.height, x.heights, off); this.cols = new Axis(x.cols, DEFAULTS.width, x.widths, x.hiddenCols);
    this.hw = this.bare ? 0 : Math.max(this.touch ? 38 : 40, 15 + String(x.rows).length * 7.5) | 0; this.hh = this.bare ? 0 : this.touch ? 30 : 26; let fr = Math.min(x.frozen.rows, x.rows), fc = Math.min(x.frozen.cols, x.cols); while (fr > 0 && this.px(this.rows.start(fr)) > (this.h - this.hh) * 0.6) fr--; while (fc > 0 && this.px(this.cols.start(fc)) > (this.w - this.hw) * 0.66) fc--;
    Object.assign(this, { fr, fc, fx: this.px(this.cols.start(fc)), fy: this.px(this.rows.start(fr)), stale: false }); let right = this.cols.total, low = this.rows.total; for (const c of x.extra.charts || []) { const q = this.chartBox(c); right = Math.max(right, q.x + q.w + 12); low = Math.max(low, q.y + q.h + 12); } const sp = this.el.space; sp.style.width = this.hw + this.px(right) + (this.bare ? 0 : 48) + 'px'; sp.style.height = this.hh + this.px(low) + (this.bare ? 0 : 84) + 'px'; const f = this.el.floats; if (f) Object.assign(f.style, { left: this.hw + this.fx + 'px', top: this.hh + this.fy + 'px', width: Math.max(0, this.w - this.hw - this.fx) + 'px', height: Math.max(0, this.h - this.hh - this.fy) + 'px' });
  }
  /** 圖表在表上的位置（沒有縮放的尺寸）。 */
  chartBox(c) { const at = c.at || { row: 0, col: 0 }; return { x: this.cols.start(Math.min(at.col, this.cols.count)) + (c.dx || 0), y: this.rows.start(Math.min(at.row, this.rows.count)) + (c.dy || 0), w: c.w || 420, h: c.h || 280 }; }
  get endX() { return this.hw + this.px(this.cols.total) - this.sx; }
  get endY() { return this.hh + this.px(this.rows.total) - this.sy; }
  draw() { if (!this.w) return; if (this.stale) this.layout(); this.sx = this.el.scroll.scrollLeft; this.sy = this.el.scroll.scrollTop; this.cache.size > 30000 && this.cache.clear(); const t0 = performance.now(); paint(this); this.ms = performance.now() - t0; for (const p of this.pins) this.place(p); }
  look(r, c) { const k = r * 16384 + c, hit = this.cache.get(k); if (hit !== undefined) return hit; const x = this.sheet, cell = x.peek(r, c); let l = null; if (cell || x.rules.length || x.cond.length || x.rowStyles.size || x.colStyles.size) { l = x.lookAt(r, c); l.num_ = !!cell && isNumeric(cell.value); } this.cache.set(k, l); return l; }
  isButton(r, c) { const f = this.sheet.filtering; return !!f && r === f.box.r1 && c >= f.box.c1 && c <= f.box.c2; }

  // ── 位置 ──
  left(c) { return this.hw + this.px(this.cols.start(c)) - (c < this.fc ? 0 : this.sx); }
  top(r) { return this.hh + this.px(this.rows.start(r)) - (r < this.fr ? 0 : this.sy); }
  rect(b) { const r2 = Math.min(b.r2, this.rows.count - 1), c2 = Math.min(b.c2, this.cols.count - 1), x = this.left(b.c1), y = this.top(b.r1), x2 = this.left(c2) + this.px(this.cols.start(c2 + 1)) - this.px(this.cols.start(c2)), y2 = this.top(r2) + this.px(this.rows.start(r2 + 1)) - this.px(this.rows.start(r2)); return { x, y, w: x2 - x, h: y2 - y }; }
  cellRect(r, c) { return this.rect(this.s.mergeOf(r, c) || one(r, c)); }
  /** 讓一個 DOM 元素跟著格子走：at(grid) 回傳 { x, y, w?, h? }，回 null 就藏起來。 */
  pin(el, at) { const p = { el, at }; this.pins.add(p); if (this.w) this.place(p); return () => this.pins.delete(p); }
  place(p) { const q = p.at(this), st = p.el.style; if (!q) { st.visibility = 'hidden'; return; } st.visibility = ''; st.transform = `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px)`; if (q.w !== undefined) st.width = q.w + 'px'; if (q.h !== undefined) st.height = q.h + 'px'; if (q.clip !== undefined) st.clipPath = q.clip; }
  reveal(r, c) {
    if (this.stale) this.layout(); const el = this.el.scroll, vw = this.w - this.hw - this.fx, vh = this.h - this.hh - this.fy; let x = el.scrollLeft, y = el.scrollTop;
    if (c !== null && c >= this.fc) { const a = this.px(this.cols.start(c)) - this.fx, b = a + this.px(this.cols.width(c)); if (a < x || b - a > vw) x = a; else if (b > x + vw - 12) x = b - vw + 12; } if (r !== null && r >= this.fr) { const a = this.px(this.rows.start(r)) - this.fy, b = a + this.px(this.rows.width(r)); if (a < y || b - a > vh) y = a; else if (b > y + vh - 12) y = b - vh + 12; }
    if (x !== el.scrollLeft || y !== el.scrollTop) { el.scrollLeft = x; el.scrollTop = y; this.dirty(); }
  }
  firstSeen() { if (this.stale) this.layout(); return { row: this.fr ? 0 : this.rows.find(this.el.scroll.scrollTop / this.z), col: this.fc ? 0 : this.cols.find(this.el.scroll.scrollLeft / this.z) }; }
  pageRows() { return Math.max(1, Math.floor((this.h - this.hh - this.fy) / (DEFAULTS.height * this.z)) - 1); }
  where() { return { x: this.el.scroll.scrollLeft, y: this.el.scroll.scrollTop }; }
  goBack(p) { this.stale = true; this.layout(); this.el.scroll.scrollLeft = p?.x || 0; this.el.scroll.scrollTop = p?.y || 0; this.dirty(); }
  focus() { if (this.bare) return; const t = this.el.host.querySelector('.ss-type'); if (this.touch || !t) this.el.scroll.focus({ preventScroll: true }); else t.focus({ preventScroll: true }); }

  // ── 這個點是什麼 ──
  spotOf(e) { const r = this.el.scroll.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  hit(x, y) {
    const { z, hw, hh, fx, fy, rows, cols, s } = this, c = x < hw ? null : cols.find((x < hw + fx ? x - hw : x - hw + this.sx) / z), r = y < hh ? null : rows.find((y < hh + fy ? y - hh : y - hh + this.sy) / z), out = x >= this.endX || y >= this.endY; if (r === null && c === null) return { zone: 'corner' };
    if (r === null) { if (x >= this.endX + 5) return { zone: 'none' }; const a = this.left(c), b = a + this.px(cols.width(c)), p = b - x < 6 ? c : x - a < 6 && c > 0 ? cols.next(c, -1) : null; return { zone: p !== null && !this.touch ? 'wide' : 'col', col: c, line: p }; } if (c === null) { if (y >= this.endY + 5) return { zone: 'none' }; const a = this.top(r), b = a + this.px(rows.width(r)), p = b - y < 5 ? r : y - a < 5 && r > 0 ? rows.next(r, -1) : null; return { zone: p !== null && !this.touch ? 'tall' : 'row', row: r, line: p }; }
    const at = { row: r, col: c, out }; if (out && !this.drag) return { ...at, zone: 'none' }; if (this.bare) return { ...at, zone: 'cell' }; const q = this.cellRect(r, c); if (this.isButton(r, c) && x > q.x + q.w - 26) return { ...at, zone: 'filter' }; const v = s.sel.peek(), l = this.look(r, c), active = v.row === r && v.col === c;
    if (l?.options && active && (this.touch || x > q.x + q.w - 22)) return { ...at, zone: 'options' }; if (l?.checked !== undefined && Math.abs(x - (q.x + (l.align === 'left' ? 15 : l.align === 'right' ? q.w - 15 : q.w / 2))) < 13) return { ...at, zone: 'check' };
    if (!this.touch && !s.locked && !s.edit.peek() && v.boxes.length === 1) { const b = v.boxes[0], k = this.rect(b); if (!wholeCols(b) && !wholeRows(b)) { if (Math.abs(x - k.x - k.w) < 6 && Math.abs(y - k.y - k.h) < 6) return { ...at, zone: 'fill' }; const nx = x > k.x - 4 && x < k.x + k.w + 3, ny = y > k.y - 4 && y < k.y + k.h + 3; if (nx && ny && (x < k.x + 3 || x > k.x + k.w - 4 || y < k.y + 3 || y > k.y + k.h - 4)) return { ...at, zone: 'edge' }; } } return { ...at, zone: 'cell' };
  }
  over(e) {
    if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > 10) this.dropPress(); if (e.pointerType !== 'mouse' || this.drag) return; const { x, y } = this.spotOf(e), h = this.hit(x, y), l = h.zone === 'cell' && this.look(h.row, h.col);
    this.el.scroll.style.cursor = { wide: 'col-resize', tall: 'row-resize', fill: 'crosshair', edge: 'move', filter: 'pointer', options: 'pointer', check: 'pointer', col: 'default', row: 'default', corner: 'default', none: 'default' }[h.zone] || (l?.link && e.ctrlKey ? 'pointer' : 'cell'); this.tip(l && (l.note || l.error) ? h : null);
  }
  tip(h) { const now = this.hover.peek(); if (!h) { clearTimeout(this.tipT); if (now) this.tipT = setTimeout(() => { this.hover.value = null; }, 120); return; } if (now?.row === h.row && now?.col === h.col) { clearTimeout(this.tipT); return; } clearTimeout(this.tipT); this.tipT = setTimeout(() => { this.hover.value = { row: h.row, col: h.col }; }, 320); }

  // ── 滑鼠 ──
  down(e) {
    this.last = e.pointerType; if (this.bare) return; const { x, y } = this.spotOf(e); if (x >= this.w || y >= this.h) return; const h = this.hit(x, y), s = this.s; this.hover.value = null;
    if (e.pointerType !== 'mouse') { if (e.isPrimary) this.press = { x: e.clientX, y: e.clientY, h, t: setTimeout(() => { this.press = null; this.hold(e, h); }, 480) }; return; } if (e.button) return; e.preventDefault(); const edit = s.edit.peek();
    if (edit && s.canPoint() && (h.zone === 'cell' || h.zone === 'col' || h.zone === 'row')) return this.pointAt(e, h); if (edit && !s.commit()) return; this.focus(); const more = e.ctrlKey || e.metaKey;
    if (h.zone === 'corner') { s.sel.value = { ...s.sel.peek(), boxes: [{ r1: 0, c1: 0, r2: MAX_ROWS - 1, c2: MAX_COLS - 1 }] }; return; } if (h.zone === 'filter') return this.on.filter?.(h.col, this.under(h.row, h.col)); if (h.zone === 'options') { s.pick(h.row, h.col); return this.on.options?.(h.row, h.col, this.under(h.row, h.col)); } if (h.zone === 'check') { s.pick(h.row, h.col); if (!s.locked) s.tick(); return; }
    if (h.zone === 'wide' || h.zone === 'tall') return s.locked ? undefined : this.sizing(e, h.zone === 'wide' ? 'col' : 'row', h.line); if (h.zone === 'col' || h.zone === 'row') { const axis = h.zone; s.pickLines(axis, h[axis], { extend: e.shiftKey, add: more }); return this.track(e, { move: (k) => { const i = axis === 'col' ? k.col : k.row; if (i !== null && i !== undefined) s.pickLines(axis, i, { extend: true }); } }); }
    if (h.zone === 'fill') return this.filling(e); if (h.zone === 'edge') return this.moving(e, h); if (h.zone !== 'cell') return; const l = this.look(h.row, h.col); if (l?.link && more) return void this.on.link?.(l.link);
    s.pick(h.row, h.col, { extend: e.shiftKey, add: more, reveal: false }); this.track(e, { move: (k) => k.row !== null && k.col !== null && s.pick(k.row, k.col, { extend: true, reveal: false }) });
  }
  /** 拖曳：跟著指標，靠近邊邊自動捲；按 Esc 取消。 */
  track(e, { move, end }) {
    const el = this.el.scroll, id = e.pointerId; let at = e, raf = 0, last = ''; try { el.setPointerCapture(id); } catch { /* 指標已經放開 */ } this.drag = true;
    const run = () => { const { x, y } = this.spotOf(at), k = this.hit(Math.max(at.x0 ?? this.hw, x), Math.max(this.hh, y)), key = `${k.row},${k.col}`; if (key !== last || move.length > 1) { last = key; move({ ...k, row: k.row ?? this.rows.find(this.sy / this.z), col: k.col ?? this.cols.find(this.sx / this.z) }, at); } }, loop = () => { const { x, y } = this.spotOf(at), k = 26, dx = x > this.w - k ? x - this.w + k : x < this.hw + this.fx ? x - this.hw - this.fx : 0, dy = y > this.h - k ? y - this.h + k : y < this.hh + this.fy ? y - this.hh - this.fy : 0; if ((dx || dy) && at.moved) { el.scrollLeft += Math.max(-40, Math.min(40, dx * 0.5)); el.scrollTop += Math.max(-40, Math.min(40, dy * 0.5)); this.sx = el.scrollLeft; this.sy = el.scrollTop; run(); this.dirty(); } raf = requestAnimationFrame(loop); };
    const go = (ev) => { if (ev.pointerId !== id) return; at = ev; at.moved = true; ev.preventDefault(); run(); }, stop = (ok) => (ev) => { if (ev?.pointerId !== undefined && ev.pointerId !== id) return; cancelAnimationFrame(raf); el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', no); removeEventListener('keydown', esc, true); this.drag = false; this.cancelDrag = null; end?.(ok); this.dirty(); }, up = stop(true), no = stop(false), esc = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); no(); } };
    el.addEventListener('pointermove', go); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', no); addEventListener('keydown', esc, true); this.cancelDrag = no; raf = requestAnimationFrame(loop);
  }
  pointAt(e, h) { const s = this.s, from = h.zone === 'cell' ? this.s.mergeOf(h.row, h.col) || one(h.row, h.col) : h.zone === 'col' ? { r1: 0, c1: h.col, r2: MAX_ROWS - 1, c2: h.col } : { r1: h.row, c1: 0, r2: h.row, c2: MAX_COLS - 1 }; s.point(from); if (e.pointerType !== 'mouse') return; this.track(e, { move: (k) => { if (k.row === null || k.col === null) return; s.point(h.zone === 'col' ? { ...from, c1: Math.min(h.col, k.col), c2: Math.max(h.col, k.col) } : h.zone === 'row' ? { ...from, r1: Math.min(h.row, k.row), r2: Math.max(h.row, k.row) } : { r1: Math.min(from.r1, k.row), c1: Math.min(from.c1, k.col), r2: Math.max(from.r2, k.row), c2: Math.max(from.c2, k.col) }); } }); }
  sizing(e, axis, i) { const s = this.s, col = axis === 'col', b = s.box, all = col ? wholeCols(b) && i >= b.c1 && i <= b.c2 : wholeRows(b) && i >= b.r1 && i <= b.r2, from = all ? (col ? b.c1 : b.r1) : i, to = all ? (col ? b.c2 : b.r2) : i, start = col ? e.clientX : e.clientY, was = (col ? this.cols : this.rows).width(i); let now = was; this.track(e, { move: (_, ev) => { now = Math.max(col ? 24 : 18, was + ((col ? ev.clientX : ev.clientY) - start) / this.z); resize(s, axis, i, i, now, { live: true }); }, end: (ok) => { if (!ok) { resize(s, axis, i, i, was, { live: true }); return; } if (now !== was) resize(s, axis, from, to, now); } }); }
  filling(e) { const s = this.s, b = { ...s.box }; this.track(e, { move: (k) => { if (k.row === null || k.col === null) return; const down = Math.max(k.row - b.r2, b.r1 - k.row, 0), side = Math.max(k.col - b.c2, b.c1 - k.col, 0); let to = null; if (down && down >= side) to = k.row > b.r2 ? { ...b, r2: k.row } : { ...b, r1: k.row }; else if (side) to = k.col > b.c2 ? { ...b, c2: k.col } : { ...b, c1: k.col }; this.preview = to ? { box: to, from: b } : null; this.dirty(); }, end: (ok) => { const p = this.preview; this.preview = null; if (ok && p) fillTo(s, b, p.box); } }); }
  moving(e, h) { const s = this.s, b = { ...s.box }, dr = Math.max(0, Math.min(b.r2, h.row) - b.r1), dc = Math.max(0, Math.min(b.c2, h.col) - b.c1); let to = null, copy = e.ctrlKey || e.metaKey; this.track(e, { move: (k, ev) => { if (k.row === null || k.col === null) return; copy = ev.ctrlKey || ev.metaKey; to = { row: Math.max(0, k.row - dr), col: Math.max(0, k.col - dc) }; this.preview = { box: { r1: to.row, c1: to.col, r2: to.row + b.r2 - b.r1, c2: to.col + b.c2 - b.c1 }, from: b }; this.dirty(); }, end: (ok) => { this.preview = null; if (ok && to && (to.row !== b.r1 || to.col !== b.c1)) moveTo(s, b, to.row, to.col, copy); } }); }
  dbl(e) { if (this.last !== 'mouse' || this.bare) return; const { x, y } = this.spotOf(e), h = this.hit(x, y), s = this.s; if (h.zone === 'wide' || h.zone === 'tall') { if (!s.locked) { const col = h.zone === 'wide', b = s.box, all = col ? wholeCols(b) && h.line >= b.c1 && h.line <= b.c2 : wholeRows(b) && h.line >= b.r1 && h.line <= b.r2; resize(s, col ? 'col' : 'row', all ? (col ? b.c1 : b.r1) : h.line, all ? (col ? b.c2 : b.r2) : h.line, null); } } else if (h.zone === 'fill') fillAuto(s); else if (h.zone === 'cell' || h.zone === 'edge') s.startEdit(); }
  context(e) { if (this.bare) return; e.preventDefault(); if (this.last !== 'mouse') return; const { x, y } = this.spotOf(e), h = this.hit(x, y); this.aim(h); this.on.menu?.({ x: e.clientX, y: e.clientY }, h); }
  // 右鍵、長按點在選取範圍外面時，先選那裡
  aim(h) { const s = this.s; if (s.edit.peek()) s.commit(); if (h.zone === 'col' || h.zone === 'wide') { if (!s.sel.peek().boxes.some((b) => wholeCols(b) && h.col >= b.c1 && h.col <= b.c2)) s.pickLines('col', h.col); } else if (h.zone === 'row' || h.zone === 'tall') { if (!s.sel.peek().boxes.some((b) => wholeRows(b) && h.row >= b.r1 && h.row <= b.r2)) s.pickLines('row', h.row); } else if (h.row != null && h.col != null && !s.sel.peek().boxes.some((b) => h.row >= b.r1 && h.row <= b.r2 && h.col >= b.c1 && h.col <= b.c2)) s.pick(h.row, h.col); }
  under(r, c) { const q = this.cellRect(r, c), o = this.el.scroll.getBoundingClientRect(), y = o.top + q.y + q.h; return { getBoundingClientRect: () => ({ left: o.left + q.x, right: o.left + q.x + q.w, top: o.top + q.y, bottom: y, width: q.w, height: q.h }) }; }
  wheel(e) { if (!(e.ctrlKey || e.metaKey) || this.bare) return; e.preventDefault(); this.zoomTo(this.s.zoom.peek() * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.004)), this.spotOf(e)); clearTimeout(this.zt); this.zt = setTimeout(() => this.s.setZoom(this.s.zoom.peek()), 250); }
  zoomTo(z, p) { const s = this.s, old = s.zoom.peek(); z = Math.min(2.5, Math.max(0.4, z)); if (Math.abs(z - old) < 0.002) return; const el = this.el.scroll, kx = Math.max(0, p.x - this.hw), ky = Math.max(0, p.y - this.hh), ux = (el.scrollLeft + kx) / old, uy = (el.scrollTop + ky) / old; s.zoom.value = z; this.layout(); el.scrollLeft = ux * z - kx; el.scrollTop = uy * z - ky; this.draw(); }

  // ── 手指 ──
  dropPress() { if (this.press) { clearTimeout(this.press.t); this.press = null; } }
  hold(e, h) { if (h.zone === 'none') return; navigator.vibrate?.(10); this.held = Date.now(); this.aim(h); this.on.menu?.({ x: e.clientX, y: e.clientY }, h); }
  // 瀏覽器自己會分辨點和捲：有捲動就不會有 click
  click(e) {
    if (this.last === 'mouse' || this.bare || Date.now() - (this.held || 0) < 700) return; const { x, y } = this.spotOf(e), h = this.hit(x, y), s = this.s, edit = s.edit.peek(); if (h.zone === 'none') { if (edit) s.commit(); return; } if (edit && s.canPoint() && ['cell', 'col', 'row', 'options', 'check'].includes(h.zone)) { this.pointAt({ pointerType: 'touch' }, { ...h, zone: h.zone === 'col' || h.zone === 'row' ? h.zone : 'cell' }); return; }
    if (edit && !s.commit()) return; if (h.zone === 'corner') return s.pickAll(); if (h.zone === 'filter') return this.on.filter?.(h.col, this.under(h.row, h.col)); if (h.zone === 'col' || h.zone === 'row') return s.pickLines(h.zone, h[h.zone], { extend: !!s.stretch }); const v = s.sel.peek(), same = v.row === h.row && v.col === h.col && s.single; if (!same) s.pick(h.row, h.col, { extend: !!s.stretch }); if (s.locked) return;
    if (h.zone === 'check') return s.tick(); if (h.zone === 'options' && same) return this.on.options?.(h.row, h.col, this.under(h.row, h.col)); if (same) this.on.type?.();
  }
  /** 選取範圍兩角的圓點：手指拖這裡來選一塊。 */
  knob(e, end) { e.preventDefault(); e.stopPropagation(); const s = this.s, b = s.box, fixed = end ? { row: b.r1, col: b.c1 } : { row: Math.min(b.r2, this.rows.count - 1), col: Math.min(b.c2, this.cols.count - 1) }, lines = wholeCols(b) ? 'col' : wholeRows(b) ? 'row' : null; if (s.filling.peek()) return this.filling(e); s.sel.value = { ...s.sel.peek(), ...fixed }; this.track(e, { move: (k) => { if (k.row === null || k.col === null) return; if (lines) s.pickLines(lines, lines === 'col' ? k.col : k.row, { extend: true }); else s.pick(k.row, k.col, { extend: true, reveal: false }); }, end: () => { const n = s.box; if (!lines) s.sel.value = { ...s.sel.peek(), row: n.r1, col: n.c1, fr: Math.min(n.r2, this.rows.count - 1), fc: Math.min(n.c2, this.cols.count - 1) }; } }); }
  pinchStart(e) { if (e.touches.length !== 2) return; this.dropPress(); const [a, b] = e.touches, o = this.el.scroll.getBoundingClientRect(); this.pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: this.s.zoom.peek(), p: { x: (a.clientX + b.clientX) / 2 - o.left, y: (a.clientY + b.clientY) / 2 - o.top } }; }
  pinchMove(e) { if (!this.pinch || e.touches.length !== 2) return; if (e.cancelable) e.preventDefault(); const [a, b] = e.touches; this.zoomTo((this.pinch.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) / Math.max(20, this.pinch.d), this.pinch.p); }
  pinchEnd() { if (!this.pinch) return; this.pinch = null; this.held = Date.now(); this.s.setZoom(this.s.zoom.peek()); }
}
