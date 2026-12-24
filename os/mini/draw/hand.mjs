// 手：哪一根是在畫、哪兩根是在縮放、哪一片是手掌。
//   一根手指畫；兩根縮放、轉紙；兩根輕點＝復原，三根輕點＝重做；按住不動＝吸顏色。
//   用過觸控筆之後，手指就只負責移動紙，手掌放上去也不會畫到。
import { h } from '../../social/kit.mjs';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Hand {
  /** table＝桌面（接手勢的那一塊），sheet＝紙；on＝{ start(點, 事件), move(點們), end(), cancel(), hold(點, 走完沒), undo(), redo(), view(), may() } */
  constructor(table, sheet, win, on) {
    Object.assign(this, { table, sheet, win, on }); this.p = new Map(); this.t = { x: 0, y: 0, z: 1, r: 0 }; this.pen = false; this.k = 1;
    const opt = { passive: false }, L = [['pointerdown', (e) => this.#down(e)], ['pointermove', (e) => this.#move(e)], ['pointerup', (e) => this.#up(e)], ['pointercancel', (e) => this.#up(e, true)], ['wheel', (e) => this.#wheel(e)], ['touchstart', (e) => { if (!e.target.closest('button,input')) e.preventDefault(); }], ['contextmenu', (e) => e.preventDefault()], ['pointerleave', () => this.#hover(null)]];
    for (const [n, f] of L) table.addEventListener(n, f, opt); this.off = () => { for (const [n, f] of L) table.removeEventListener(n, f, opt); clearTimeout(this.holdT); this.ro?.disconnect(); };
    this.ring = h('div.draw-ring', { hidden: true, 'aria-hidden': 'true' }); table.append(this.ring);
    if ('ResizeObserver' in window) { this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(table); }
  }
  // ---------- 位置 ----------
  /** 紙剛好放得進桌面；pad＝四邊留多少 */
  fit(reset) {
    const W = this.table.offsetWidth, H = this.table.offsetHeight, { t = 14, r = 12, b = 14, l = 12 } = this.pad || {}; if (!W || !H) return; const s = Math.min((W - l - r) / this.win.w, (H - t - b) / this.win.h), same = this.s === s && this.W === W && this.H === H; if (same && !reset) return;
    this.s = s; this.W = W; this.H = H; this.w = this.win.w * s; this.h = this.win.h * s; this.sheet.style.width = this.w + 'px'; this.sheet.style.height = this.h + 'px'; this.sheet.style.setProperty('--u', String(s)); this.home = { x: l + (W - l - r - this.w) / 2, y: t + (H - t - b - this.h) * .5, z: 1, r: 0 }; this.set(this.home);
  }
  set(t) { this.t = { ...t }; this.sheet.style.transform = `translate3d(${t.x}px,${t.y}px,0) rotate(${t.r}rad) scale(${t.z})`; this.on.view?.(this.t); }
  /** 回到剛好放得下的樣子 */
  rest() {
    const a = this.t, b = this.home, t0 = performance.now(); cancelAnimationFrame(this.ease); if (still()) { this.set(b); return; } let r = a.r % (Math.PI * 2); if (r > Math.PI) r -= Math.PI * 2; if (r < -Math.PI) r += Math.PI * 2;
    const go = (now) => { const p = clamp((now - t0) / 220, 0, 1), e = 1 - (1 - p) ** 3; this.set({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, z: a.z + (b.z - a.z) * e, r: r * (1 - e) }); if (p < 1) this.ease = requestAnimationFrame(go); }; this.ease = requestAnimationFrame(go);
  }
  get moved() { const a = this.t, b = this.home; return !!b && (Math.abs(a.z - 1) > .01 || Math.abs(a.r) > .01 || Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 2); }
  /** 螢幕上的點 → 桌面上的點（外殼可能把整頁縮放過） */
  #at(e) { const r = this.table.getBoundingClientRect(), k = r.width / this.table.offsetWidth || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; }
  /** 桌面上的點 → 紙上的位置（單位） */
  toPaper([x, y]) { const { x: tx, y: ty, z, r } = this.t, dx = x - tx, dy = y - ty, c = Math.cos(-r), s = Math.sin(-r); return [(dx * c - dy * s) / z / this.s + this.win.x, (dx * s + dy * c) / z / this.s + this.win.y]; }
  toTable([X, Y]) { const { x, y, z, r } = this.t, a = (X - this.win.x) * this.s * z, b = (Y - this.win.y) * this.s * z; return [x + a * Math.cos(r) - b * Math.sin(r), y + a * Math.sin(r) + b * Math.cos(r)]; }

  // ---------- 一根手指：畫 ----------
  #point(e, q) {
    const at = this.#at(e), t = e.timeStamp || performance.now(); let p; if (e.pointerType === 'pen') p = clamp((e.pressure || .3) ** .85, .06, 1);
    else { const d = q.seen ? Math.hypot(at[0] - q.seen[0], at[1] - q.seen[1]) : 0, v = d / Math.max(4, t - (q.when || t - 16)); p = clamp(.74 - v * .2, .26, .74); }
    q.seen = at; q.when = t; q.p = q.p == null ? (e.pointerType === 'pen' ? p : .42) : q.p + (p - q.p) * (e.pointerType === 'pen' ? .6 : .22); return [at[0], at[1], q.p];
  }
  #ink(e, q) {
    const list = e.getCoalescedEvents?.() || [], out = [], ease = e.pointerType === 'pen' ? .78 : this.steady ?? .5, min = clamp(1.05 / this.s / this.t.z, .7, 4.5);
    for (const c of list.length ? list : [e]) { const [x, y, p] = this.#point(c, q); q.x += (x - q.x) * ease; q.y += (y - q.y) * ease; const u = this.toPaper([q.x, q.y]); if (!q.last || Math.hypot(u[0] - q.last[0], u[1] - q.last[1]) >= min) { q.last = u; out.push([u[0], u[1], p]); } } return out;
  }
  #down(e) {
    if (e.target.closest('button,input') || (e.button && e.button !== 1)) return; e.preventDefault(); cancelAnimationFrame(this.ease); const pen = e.pointerType === 'pen', at = this.#at(e);
    if (pen && !this.pen) { this.pen = true; this.on.pen?.(); } if (e.pointerType === 'touch' && this.pen && (this.draw?.type === 'pen' || Date.now() - (this.penAt || 0) < 700)) return;   // 手掌
    try { this.table.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
    const q = { id: e.pointerId, type: e.pointerType, at, from: at, t0: performance.now(), x: at[0], y: at[1], go: 0 }; this.p.set(e.pointerId, q); this.#hover(null);
    if (this.draw) {   // 正在畫又放上一根：剛開始的話是要縮放，畫一陣子了就是不小心碰到
      if (this.draw.type === 'touch' && this.draw.go < 14 && performance.now() - this.draw.t0 < 240) { this.on.cancel?.(); this.draw = null; clearTimeout(this.holdT); this.#pinch(); } else this.p.delete(e.pointerId); return;
    }
    if (this.p.size > 1) { this.#pinch(); return; }
    const pan = e.button === 1 || this.space || (e.pointerType === 'touch' && (this.pen || this.penOnly)); if (pan || this.on.may?.(true) === false) { q.pan = pan || this.moved ? { ...this.t } : null; return; }   // 還沒輪到我：整張都看得到的時候，紙不跟著手指跑
    q.last = null; this.#point(e, q); const u = this.toPaper(at); if (this.on.start?.([u[0], u[1], q.p], e) === false) return; q.last = u; this.draw = q;
    if (e.pointerType !== 'mouse') this.holdT = setTimeout(() => { if (this.draw === q && q.go < 7 && this.on.hold) { this.on.cancel?.(); this.draw = null; this.drop = q; this.on.hold(this.toPaper(q.at), q.at, false); } }, 480);
  }
  #move(e) {
    const q = this.p.get(e.pointerId); if (!q) { if (e.pointerType !== 'touch') this.#hover(this.#at(e)); return; } e.preventDefault(); const at = this.#at(e); q.go = Math.max(q.go, Math.hypot(at[0] - q.from[0], at[1] - q.from[1])); q.at = at;
    if (this.drop === q) { this.on.hold(this.toPaper(at), at, false); return; }
    if (this.draw === q) { const pts = this.#ink(e, q); if (pts.length) this.on.move?.(pts); return; }
    if (this.two) this.#spread(); else if (q.pan && this.p.size === 1) this.set({ ...q.pan, x: q.pan.x + at[0] - q.from[0], y: q.pan.y + at[1] - q.from[1] });
  }
  #up(e, lost) {
    const q = this.p.get(e.pointerId); if (!q) return; this.p.delete(e.pointerId); if (e.pointerType === 'pen') this.penAt = Date.now();
    if (this.drop === q) { this.drop = null; this.on.hold(this.toPaper(q.at), q.at, true); return; }
    if (this.draw === q) { clearTimeout(this.holdT); this.draw = null; if (lost && q.go < 14) { this.on.cancel?.(); return; } if (q.go > 3) { const u = this.toPaper(q.at); if (Math.hypot(u[0] - q.last[0], u[1] - q.last[1]) > .5) this.on.move?.([[u[0], u[1], q.p]]); } this.on.end?.(); return; }
    if (this.two) { const g = this.two; g.n = Math.max(g.n, this.p.size + 1); if (this.p.size) { if (this.p.size === 1) { const o = [...this.p.values()][0]; o.pan = null; } return; } this.two = null; if (performance.now() - g.t0 < 300 && g.go < 12) { this.set(g.was); if (g.n === 2) this.on.undo?.(); else if (g.n === 3) this.on.redo?.(); return; } if (this.t.z < 1 || (Math.abs(this.t.z - 1) < .06 && Math.abs(this.t.r) < .09)) this.rest(); }
  }

  // ---------- 兩根手指：縮放、轉紙 ----------
  #pair() { const [a, b] = [...this.p.values()]; return { x: (a.at[0] + b.at[0]) / 2, y: (a.at[1] + b.at[1]) / 2, d: Math.max(20, Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])), r: Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0]) }; }
  #pinch() { const c = this.#pair(), old = this.two; this.two = { c, was: old?.was || { ...this.t }, from: { ...this.t }, t0: old?.t0 || performance.now(), n: Math.max(this.p.size, old?.n || 0), go: old?.go || 0, turn: false }; }
  #spread() {
    if (this.p.size < 2) return; const g = this.two, c = this.#pair(), T = g.from; g.go = Math.max(g.go, Math.hypot(c.x - g.c.x, c.y - g.c.y), Math.abs(c.d - g.c.d)); let dr = c.r - g.c.r; if (dr > Math.PI) dr -= Math.PI * 2; if (dr < -Math.PI) dr += Math.PI * 2; if (!g.turn && Math.abs(dr) > .16) { g.turn = true; g.skip = dr; } dr = g.turn ? dr - g.skip : 0;
    const z = clamp(T.z * c.d / g.c.d, .5, 12); let r = T.r + dr; const q = Math.round(r / (Math.PI / 2)) * (Math.PI / 2); if (g.turn && Math.abs(r - q) < .05) r = q; const k = z / T.z, a = r - T.r, vx = T.x - g.c.x, vy = T.y - g.c.y; this.set({ x: c.x + (vx * Math.cos(a) - vy * Math.sin(a)) * k, y: c.y + (vx * Math.sin(a) + vy * Math.cos(a)) * k, z, r });
  }
  #wheel(e) { e.preventDefault(); const [x, y] = this.#at(e), T = this.t; if (e.ctrlKey || e.metaKey || !e.deltaX && Math.abs(e.deltaY) >= 50 && !e.shiftKey) { const z = clamp(T.z * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), .5, 12), k = z / T.z; this.set({ ...T, x: x + (T.x - x) * k, y: y + (T.y - y) * k, z }); } else this.set({ ...T, x: T.x - e.deltaX, y: T.y - e.deltaY }); }
  /** 滑鼠、觸控筆還沒碰到紙：畫一個圈表示筆有多粗 */
  #hover(at) { const w = at && this.on.nib?.(); if (!w) { this.ring.hidden = true; return; } const d = Math.max(4, w * this.s * this.t.z); this.ring.hidden = false; this.ring.style.width = this.ring.style.height = d + 'px'; this.ring.style.transform = `translate3d(${at[0] - d / 2}px,${at[1] - d / 2}px,0)`; }
  /** 調粗細的時候，在紙中間比給你看 */
  show(w) { clearTimeout(this.showT); if (!w) { this.ring.hidden = true; return; } const d = Math.max(3, w * this.s * this.t.z); this.ring.hidden = false; this.ring.style.width = this.ring.style.height = d + 'px'; this.ring.style.transform = `translate3d(${this.W / 2 - d / 2}px,${this.H / 2 - d / 2}px,0)`; this.showT = setTimeout(() => { this.ring.hidden = true; }, 700); }
}
