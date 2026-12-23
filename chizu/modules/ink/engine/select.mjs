// 套索圈起來之後：浮起來可以拖、拉角落縮放、改色、複製、刪除。還有直接在紙上打字。
import { boxOfAll, boxOf, moved, isText, LEAD, measure } from './strokes.mjs';
import { drawStroke, orderOf } from './paint.mjs';
import { el } from './sheet.mjs';
import { clamp } from '../../../canvas/geom.mjs';

/** 之後的移動都送到 node。有些瀏覽器在筆剛離開時會丟錯，那一下沒抓到也沒關係 */
export const capture = (node, e) => { try { node.setPointerCapture(e.pointerId); } catch { /* 筆已經離開 */ } };
const CORNERS = [['nw', 0, 0], ['ne', 1, 0], ['sw', 0, 1], ['se', 1, 1]];
export class Selection {
  constructor(sheet, id, items) {
    this.sheet = sheet; this.id = id; this.items = items; this.box = boxOfAll(items); this.m = { dx: 0, dy: 0, k: 1, ox: 0, oy: 0 };
    const n = this.el = el('ik-sel'); this.pic = el('ik-sel-pic', 'canvas'); n.append(this.pic); n.setAttribute('role', 'group'); n.setAttribute('aria-label', `選了 ${items.length} 筆，拖著可以搬`);
    for (const [c] of CORNERS) { const k = el(`ik-sel-k is-${c}`, 'i'); k.dataset.c = c; n.append(k); }
    n.addEventListener('pointerdown', (e) => this.down(e)); n.addEventListener('pointermove', (e) => this.move(e)); n.addEventListener('pointerup', (e) => this.up(e)); n.addEventListener('pointercancel', (e) => this.up(e));
    this.lift(); sheet.over.append(n); this.redraw(); this.place();
  }
  // 選到的先從紙上拿起來，拖的時候底下才不會有殘影
  lift() { for (const s of this.items) this.sheet.hidden.add(s); this.sheet.repaint(this.id, this.box); }
  lower() { for (const s of this.items) this.sheet.hidden.delete(s); }
  redraw() {
    const b = this.box, page = this.sheet.page(this.id); if (!page) return; const k = Math.min(this.sheet.k, 2600 / Math.max(b.w, b.h, 1)), g = this.pic.getContext('2d'); this.pic.width = Math.max(1, Math.ceil(b.w * k)); this.pic.height = Math.max(1, Math.ceil(b.h * k));
    g.setTransform(k, 0, 0, k, -b.x * k, -b.y * k); for (const s of orderOf(this.items)) drawStroke(g, s, this.sheet.lookOf(page), { k });
  }
  get rect() { const { x, y, w, h } = this.box, { dx, dy, k, ox, oy } = this.m, s = this.sheet.spot.get(this.id), u = this.sheet.unit; return s ? { x: s.left + (ox + (x - ox) * k + dx) * u, y: s.top + (oy + (y - oy) * k + dy) * u, w: w * k * u, h: h * k * u } : { x: 0, y: 0, w: 0, h: 0 }; }
  place() { const r = this.rect; Object.assign(this.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); }
  down(e) {
    if (e.pointerType === 'mouse' && e.button) return; e.ikTaken = true; e.preventDefault(); capture(this.el, e); const p = this.sheet.toPage(this.id, e.clientX, e.clientY), c = CORNERS.find((x) => x[0] === e.target.dataset?.c), b = this.box;
    this.drag = { pid: e.pointerId, p, corner: c && { ox: b.x + (c[1] ? 0 : b.w), oy: b.y + (c[2] ? 0 : b.h) } }; this.el.classList.add('is-drag');
  }
  move(e) {
    const d = this.drag; if (!d || e.pointerId !== d.pid) return; const p = this.sheet.toPage(this.id, e.clientX, e.clientY), c = d.corner; d.moved = true;
    if (c) { const far = (q) => Math.hypot(q.x - c.ox, q.y - c.oy); this.m = { dx: 0, dy: 0, k: clamp(far(p) / (far(d.p) || 1), 0.12, 10), ox: c.ox, oy: c.oy }; } else this.m = { dx: p.x - d.p.x, dy: p.y - d.p.y, k: 1, ox: 0, oy: 0 };
    this.place(); this.sheet.opt.onSelect?.(this, true);
  }
  up() { const d = this.drag; this.drag = null; this.el.classList.remove('is-drag'); if (!d?.moved) return; const m = this.m; if (d.corner) this.change((s) => moved(s, m), '縮放'); else if (!this.toOther(m)) this.change((s) => moved(s, m), '移動'); }
  // 拖到別頁去了：從這一頁拿走，放進那一頁
  toOther(m) {
    const { sheet } = this, r = this.rect, cy = r.y + r.h / 2, here = sheet.spot.get(this.id); let to = null; for (const p of sheet.pages) { const s = sheet.spot.get(p.id); if (s && cy >= s.top && cy <= s.top + s.h) to = p.id; }
    if (!to || to === this.id) return false; const before = sheet.pages, shift = (here.top - sheet.spot.get(to).top) / sheet.unit, items = this.items.map((s) => moved(s, { ...m, dy: m.dy + shift })), mine = new Set(this.items); this.lower();
    sheet.swap(this.id, { strokes: sheet.page(this.id).strokes.filter((s) => !mine.has(s)) }); sheet.swap(to, { strokes: [...(sheet.page(to).strokes || []), ...items] }); sheet.record(before, '移動'); this.id = to; this.set(items); return true;
  }
  set(items) { this.items = items; this.m = { dx: 0, dy: 0, k: 1, ox: 0, oy: 0 }; this.box = boxOfAll(items); this.lift(); this.redraw(); this.place(); this.sheet.opt.onSelect?.(this); }
  /** 每一筆換成新的一筆（回傳 null 就是拿掉） */
  change(fn, label) {
    const { sheet } = this, before = sheet.pages, map = new Map(this.items.map((s) => [s, fn(s)])); this.lower();
    sheet.swap(this.id, { strokes: sheet.page(this.id).strokes.flatMap((s) => (map.has(s) ? [map.get(s)].filter(Boolean) : [s])) }); sheet.record(before, label);
    const items = [...map.values()].filter(Boolean); if (items.length) this.set(items); else { this.items = []; this.close(); }
  }
  recolor(c) { this.change((s) => ({ ...s, c }), '改顏色'); }
  remove() { this.change(() => null, '刪除選取'); }
  duplicate() { const copies = this.items.map((s) => moved(s, { dx: 26, dy: 26 })); this.drop(copies, '複製'); }
  /** 在這一頁放進新的幾筆，並且選到它們 */
  drop(items, label) { const { sheet, id } = this, before = sheet.pages; this.lower(); sheet.repaint(id, this.box); sheet.swap(id, { strokes: [...sheet.page(id).strokes, ...items] }); sheet.record(before, label); this.set(items); }
  close() { this.lower(); if (this.items.length) this.sheet.repaint(this.id, this.box); this.el.remove(); if (this.sheet.selection === this) { this.sheet.selection = null; this.sheet.opt.onSelect?.(null); } }
}

/** 在紙上打字：點哪裡就從哪裡開始；離開輸入框就放到紙上，清空就等於刪掉 */
export function editText(sheet, id, at, tool, old = null) {
  const n = el('ik-ta', 'textarea'), page = sheet.page(id), look = sheet.lookOf(page), size = old?.s || tool.s, c = old?.c || tool.c, x = old?.x ?? Math.min(at.x, 860), y = old?.y ?? Math.max(4, at.y - size * 0.75), max = 1000 - x - 24; let done = false;
  n.value = old?.text || ''; n.rows = 1; n.setAttribute('aria-label', '在紙上打字'); n.placeholder = '打字';
  const fit = () => { const s = sheet.spot.get(id), u = sheet.unit, w = old?.w || clamp(Math.max(...(n.value || '打字').split('\n').map((l) => measure(l, size, look.font))) + size * 0.6, size * 3, max); n.w = w; Object.assign(n.style, { left: s.left + x * u + 'px', top: s.top + y * u + 'px', width: w * u + 'px', fontSize: size * u + 'px', lineHeight: LEAD, color: look.color('pen', c) }); n.style.height = '0'; n.style.height = n.scrollHeight + 'px'; };
  const end = () => {
    if (done || sheet.dead) return; done = true; n.remove(); const text = n.value.replace(/\s+$/, ''), list = sheet.page(id).strokes || []; if (old) sheet.hidden.delete(old);
    if (text === (old?.text || '')) { if (old) sheet.repaint(id, boxOf(old)); return; }
    const made = text && { ...(old || { b: 'text', c, s: size, x: Math.round(x), y: Math.round(y), p: [], t: Date.now() }), w: Math.ceil(n.w), text }, next = old ? list.flatMap((s) => (s === old ? (made ? [made] : []) : [s])) : [...list, made];
    sheet.commit(sheet.pages.map((p) => (p.id === id ? { ...p, strokes: next } : p)), '打字');
  };
  if (old) { sheet.hidden.add(old); sheet.repaint(id, boxOf(old)); }
  n.oninput = fit; n.onblur = end; n.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); n.blur(); } }; sheet.over.append(n); fit(); n.focus({ preventScroll: true }); n.setSelectionRange(n.value.length, n.value.length);
}
export { isText };
