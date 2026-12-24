// 畫面上的那一塊房間：只重畫真的變了的東西；兩指放大、拖著看；手指點下去找得到最想點的那一件。
import { compose, frameOf, boxOf, outline } from './scene.mjs';
import { GOODS } from './goods.mjs';
import { toDOM, iso, flat } from './iso.mjs';

const NS = 'http://www.w3.org/2000/svg'; let made = 0;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 點在不在這個形狀裡（m：外面多少距離也算） */
export const inside = (ps, [x, y], m = 0) => { let ok = false, near = Infinity; for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) { const [a, b] = ps[i], [c, d] = ps[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) ok = !ok; const l = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)); near = Math.min(near, Math.hypot(x - a - t * (c - a), y - b - t * (d - b))); } return ok || near <= m; };
const area = (ps) => Math.abs(ps.reduce((s, [x, y], i) => { const [a, b] = ps[(i + 1) % ps.length]; return s + x * b - a * y; }, 0)) / 2;
/** 樹 → 節點，漸層的編號加上這塊畫面自己的尾巴（兩塊畫面同時在的時候才不會互相借用） */
const own = (t, tail) => (Array.isArray(t) ? (typeof t[0] === 'string' ? [t[0], t[1] && Object.fromEntries(Object.entries(t[1]).map(([k, v]) => [k, k === 'id' ? v + tail : typeof v === 'string' && v.startsWith('url(#') ? v.slice(0, -1) + tail + ')' : v])), own(t[2], tail)] : t.map((x) => own(x, tail))) : t);

export class Plate {
  /** o：{ label 給讀屏的一句, tap(id, 事件), hold } */
  constructor(o = {}) {
    this.o = o; this.tail = 'p' + (++made); this.nodes = new Map(); this.zoom = { k: 1, x: 0, y: 0 }; this.box = [0, 0, 1, 1];
    this.svg = document.createElementNS(NS, 'svg'); for (const [k, v] of Object.entries({ class: 'nest-svg', role: 'img', 'aria-label': o.label || '房間', preserveAspectRatio: 'xMidYMid meet', 'data-so': '' })) this.svg.setAttribute(k, v);
    this.top = document.createElementNS(NS, 'g'); this.svg.append(this.top); if (o.zoom !== false) this.#gestures();
  }
  /** 畫（或只更新變了的部分）。fade：新出現的東西慢慢浮上來 */
  show(room, opt = {}, fade = true) {
    this.room = room; const s = compose(room, opt), first = !this.nodes.size, seen = new Set(); this.scene = s;
    this.top.remove(); let at = this.svg.firstChild;
    for (const l of s.layers) {
      seen.add(l.key); let n = this.nodes.get(l.key);
      if (!n || n.sig !== l.sig) { const el = toDOM(own(l.tree(), this.tail)), fresh = !n; if (n) { if (n.el === at) at = at.nextSibling; n.el.remove(); } n = { el, sig: l.sig, move: l.move }; this.nodes.set(l.key, n); if (fresh && !first && fade && l.id && !calm()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); }
      if (l.move && n.move !== l.move) { n.el.setAttribute('transform', l.move); n.move = l.move; }
      if (n.el === at) at = at.nextSibling; else this.svg.insertBefore(n.el, at);
    }
    for (const [k, n] of this.nodes) if (!seen.has(k)) { n.el.remove(); this.nodes.delete(k); }
    this.svg.append(this.top); if (s.box.join() !== this.box.join()) { this.box = s.box; this.svg.style.aspectRatio = s.box[2].toFixed(1) + ' / ' + s.box[3].toFixed(1); this.zoom = { k: 1, x: 0, y: 0 }; this.#view(); }
    return s;
  }
  /** 選取框。o＝東西的資料或 null */
  /** 站在地上的墊在它腳下，掛牆上的畫在最上面 */
  mark(o, color, more) { this.top.replaceChildren(...(o ? [toDOM(outline(this.room, o, color, more))] : [])); const under = o && !o.s && !o.on && !GOODS.get(o.k).hang ? this.nodes.get('o:' + o.id)?.el : null; if (under) this.svg.insertBefore(this.top, under); else this.svg.append(this.top); }
  /** 某一件閃一下：對方剛動過 */
  flash(id) { if (calm()) return; for (const [k, n] of this.nodes) if (k === 'o:' + id || k.startsWith('o:' + id + '/')) n.el.animate([{ opacity: 1 }, { opacity: .35 }, { opacity: 1 }], { duration: 380, easing: 'ease-in-out' }); }

  // ---------- 座標 ----------
  at(cx, cy) { const m = this.svg.getScreenCTM(); if (!m) return [0, 0]; const p = new DOMPoint(cx, cy).matrixTransform(m.inverse()); return [p.x, p.y]; }
  /** 一格在螢幕上有幾個像素 */
  get scale() { return this.svg.getScreenCTM()?.a || 1; }
  /** 房間裡的一點在螢幕上的哪裡 */
  spot(x, y, z) { const m = this.svg.getScreenCTM(), [a, b] = iso(x, y, z), p = new DOMPoint(a, b).matrixTransform(m); return [p.x, p.y]; }
  /** 手指點的是哪一件：小東西讓它好點一點，不會老是點到底下的桌子 */
  pick(cx, cy) {
    const p = this.at(cx, cy), px = 1 / this.scale, list = this.scene.list, hit = document.elementFromPoint(cx, cy)?.closest?.('[data-o]'), direct = hit && this.svg.contains(hit) ? hit.getAttribute('data-o') : null, size = (o) => area(frameOf(o)), d = direct && list.find((o) => o.id === direct);
    let best = d ? d.id : null, small = d ? size(d) : Infinity; if (d && Math.sqrt(small) / px < 34) return best;
    let near = Infinity; for (const o of list) { if (o.id === best) continue; const f = frameOf(o), a = area(f), side = Math.sqrt(a) / px; if (side > 40 || a > small * .7) continue; const c = f.reduce((s, q) => [s[0] + q[0] / f.length, s[1] + q[1] / f.length], [0, 0]), far = Math.hypot(c[0] - p[0], c[1] - p[1]) / px; if (far < 24 && far < near) { near = far; best = o.id; } }
    if (!best) for (const o of [...list].reverse()) if (!GOODS.get(o.k).flat && inside(frameOf(o), p, 10 * px)) return o.id;
    return best;
  }

  // ---------- 放大與平移 ----------
  #view() { const [x, y, w, h] = this.box, { k, x: a, y: b } = this.zoom; this.svg.setAttribute('viewBox', [x + a, y + b, w / k, h / k].map((n) => n.toFixed(3)).join(' ')); }
  set(k, cx, cy) {   // 放大到 k 倍，讓畫面上 (cx, cy) 那一點留在原地
    const [x, y, w, h] = this.box, z = this.zoom, p = cx == null ? [x + z.x + w / z.k / 2, y + z.y + h / z.k / 2] : this.at(cx, cy); k = Math.max(1, Math.min(6, k)); const f = z.k / k, nx = p[0] - (p[0] - x - z.x) * f - x, ny = p[1] - (p[1] - y - z.y) * f - y;
    this.zoom = { k, x: Math.max(0, Math.min(w - w / k, nx)), y: Math.max(0, Math.min(h - h / k, ny)) }; this.#view(); this.o.onzoom?.(k);
  }
  pan(dx, dy) { const [, , w, h] = this.box, z = this.zoom; z.x = Math.max(0, Math.min(w - w / z.k, z.x + dx)); z.y = Math.max(0, Math.min(h - h / z.k, z.y + dy)); this.#view(); }
  /** 把鏡頭移到某一件旁邊 */
  focus(o, k = 2.4) { const b = boxOf(o), [sx, sy] = iso((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), [x, y, w, h] = this.box; this.zoom = { k, x: Math.max(0, Math.min(w - w / k, sx - x - w / k / 2)), y: Math.max(0, Math.min(h - h / k, sy - y - h / k / 2)) }; this.#view(); this.o.onzoom?.(k); }
  #gestures() {
    const el = this.svg, on = new Map(); let start = null, moved = false, drag = null, last = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.button) return; on.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture?.(e.pointerId);
      if (on.size === 1) { moved = false; start = [e.clientX, e.clientY]; drag = this.o.grab?.(e) || null; }
      if (on.size === 2) { drag?.cancel?.(); drag = null; moved = true; const [a, b] = [...on.values()]; start = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, k: this.zoom.k, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
    });
    el.addEventListener('pointermove', (e) => {
      const p = on.get(e.pointerId); if (!p) return; const old = [...p]; on.set(e.pointerId, [e.clientX, e.clientY]);
      if (on.size === 2 && start.d) { const [a, b] = [...on.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = this.scale; this.pan((start.m[0] - m[0]) / s, (start.m[1] - m[1]) / s); start.m = m; this.set(start.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / start.d, ...m); return; }
      if (on.size !== 1 || !Array.isArray(start)) return; if (!moved && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 6) return; moved = true;
      if (drag) drag.move(e.clientX, e.clientY, start); else if (this.zoom.k > 1) { const s = this.scale; this.pan((old[0] - e.clientX) / s, (old[1] - e.clientY) / s); }
    });
    const up = (e, off) => { if (!on.delete(e.pointerId)) return; if (on.size) { start = null; return; } if (drag) { const d = drag; drag = null; if (moved && !off) { d.end(); return; } if (moved) { d.cancel?.(); return; } } if (!moved && !off) { const now = Date.now(); if (now - last < 300 && this.o.twice !== false) { last = 0; this.set(this.zoom.k > 1 ? 1 : 2.4, e.clientX, e.clientY); return; } last = now; this.o.tap?.(this.pick(e.clientX, e.clientY), e); } };
    el.addEventListener('pointerup', (e) => up(e)); el.addEventListener('pointercancel', (e) => up(e, true));
    el.addEventListener('wheel', (e) => { if (!e.ctrlKey && this.zoom.k === 1 && !this.o.wheel) return; e.preventDefault(); if (e.ctrlKey || this.o.wheel) this.set(this.zoom.k * Math.exp(-e.deltaY / 260), e.clientX, e.clientY); else { const s = this.scale; this.pan(e.deltaX / s, e.deltaY / s); } }, { passive: false });
  }
}
/** 畫面上的一點，落在地上（或某個高度）的哪裡；落在牆上的哪裡 */
export const onFloor = (p, z = 0) => flat(p[0], p[1], z);
export const onWall = ([sx, sy]) => (sx < 0 ? { s: 1, u: -sx / .7071, z: (-sx / .7071 * .4082 - sy) / .8165 } : { s: 2, u: sx / .7071, z: (sx / .7071 * .4082 - sy) / .8165 });
