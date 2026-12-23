// 手：筆、手指、滑鼠進來之後誰可以寫、誰只能捲動，都在這裡決定。
// 規則：看過觸控筆之後，手指只負責捲動和縮放；還沒看過筆時，一指寫字、兩指捲動縮放。筆在寫的時候，碰到紙的手掌一律不理。
import { settings } from '../../../core/settings.mjs';
import { pointsBox } from '../../../canvas/geom.mjs';
import { Trace, tiltOf, widthOf, radiusOf, brushOf, lengthOf } from './pens.mjs';
import { Live } from './paint.mjs';
import { makeStroke, rub, inLoop, strokeAt, boxOfAll } from './strokes.mjs';
import { shapeFrom } from './shapes.mjs';
import { editText, capture } from './select.mjs';

const HOLD = 460, PALM = 110, mid = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }), gap = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
const scrollerOf = (n) => { for (let p = n.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return document.scrollingElement; };
const stop = (e) => { if (e.cancelable) e.preventDefault(); };

export class Hand {
  constructor(sheet) {
    this.sheet = sheet; this.active = null; this.fingers = 0; this.off = []; const zone = sheet.opt.scroller || sheet.host;
    const on = (n, t, f, o) => { n.addEventListener(t, f, o); this.off.push(() => n.removeEventListener(t, f, o)); }, host = sheet.host;
    on(host, 'pointerdown', (e) => this.down(e)); on(host, 'pointermove', (e) => this.move(e)); on(host, 'pointerup', (e) => this.up(e)); on(host, 'pointercancel', (e) => this.up(e, true)); on(host, 'pointerleave', () => { if (!this.active) { this.ringOff(); this.mode(); } });
    this.raw = (e) => this.move(e, true);
    if (sheet.opt.readOnly) return;
    // 長按、筆的側鍵不要跳出系統選單，也不要選到字
    for (const t of ['contextmenu', 'selectstart', 'dragstart']) on(host, t, (e) => { if (!e.target.closest?.('textarea')) stop(e); });
    on(zone, 'touchstart', (e) => this.touch(e), { passive: false }); on(zone, 'touchmove', (e) => this.touchMove(e), { passive: false }); for (const t of ['touchend', 'touchcancel']) on(zone, t, (e) => this.touchEnd(e), { passive: false });
    if (sheet.opt.zoomable) on(zone, 'wheel', (e) => this.wheel(e), { passive: false });
    this.mode();
  }
  destroy() { for (const f of this.off) f(); this.drop(); }
  fingerDraws() { const f = this.sheet.opt.finger || settings.peek('ink.finger', 'auto'); return f === 'draw' || (f !== 'scroll' && !settings.peek('ink.pen')); }
  mode() { if (!this.sheet.opt.readOnly) this.sheet.host.style.touchAction = this.fingerDraws() ? 'none' : 'pan-x pan-y'; }
  sawPen() { if (settings.peek('ink.pen')) return; settings.set('ink.pen', true); this.mode(); this.sheet.opt.onPen?.(); }

  // 手指第一次寫不出字的時候才說明，只說一次
  explain() { if (settings.peek('ink.told') || settings.peek('ink.finger', 'auto') !== 'auto') return; settings.set('ink.told', true); this.sheet.opt.onFinger?.(); }

  // ---------- 一筆 ----------
  toolFor(e) {
    const { sheet } = this; if (sheet.opt.readOnly || sheet.tapOnly) return { kind: 'tap' };
    // 筆的另一頭、側鍵都當橡皮
    if (e.pointerType === 'pen' && (e.button === 5 || e.buttons & 32 || e.button === 2 || e.buttons & 2)) return { kind: 'erase', mode: 'part', size: 16, ...settings.peek('ink.box', {}).rubber };
    return sheet.tool;
  }
  down(e) {
    const { sheet } = this, pen = e.pointerType === 'pen', touch = e.pointerType === 'touch'; if (e.ikTaken || e.target.closest?.('.ik-ta')) return;
    if (pen) this.sawPen();
    if (this.active) { if (!pen || this.active.pen) return; this.drop(); }
    const tool = this.toolFor(e); if (!pen && !touch && e.button !== 0) return;
    if (touch && tool.kind === 'draw' && !this.fingerDraws()) this.explain();
    if (touch && tool.kind !== 'tap' && (!this.fingerDraws() || this.fingers > 1 || Math.max(e.width || 0, e.height || 0) > PALM)) return;
    const typing = document.activeElement; if (typing && typing !== document.body && /^(INPUT|TEXTAREA)$/.test(typing.tagName)) typing.blur();
    sheet.rect = sheet.host.getBoundingClientRect(); const at = sheet.locate(e.clientX, e.clientY); if (!at) { sheet.rect = null; sheet.selection?.close(); return; }
    if (tool.kind !== 'tap') { stop(e); sheet.host.focus?.({ preventScroll: true }); }
    capture(sheet.host, e);
    if (tool.kind !== 'lasso') sheet.selection?.close();
    this.settle(); if (sheet.wet.stale || !sheet.wet.box) sheet.wet.place(sheet.visible(), sheet.dpr);
    this.active = this[tool.kind](e, at, tool); Object.assign(this.active, { id: e.pointerId, pen, raws: 0 }); if ('onpointerrawupdate' in window) sheet.host.addEventListener('pointerrawupdate', this.raw);
  }
  move(e, raw = false) {
    const a = this.active; if (!a) return raw ? null : this.hover(e); if (e.pointerId !== a.id) return;
    // 有 pointerrawupdate 的瀏覽器會比 pointermove 早拿到點，同樣的點不要記兩次
    if (raw) a.raws++; else if (a.raws) return;
    const list = e.getCoalescedEvents?.(); for (const q of list?.length ? list : [e]) a.move(q); a.after?.(e);
  }
  up(e, cancelled = false) { const a = this.active; if (!a || e.pointerId !== a.id) return; this.release(); a.up(e, cancelled); this.sheet.rect = null; this.sheet.run(); }
  release() { this.sheet.host.removeEventListener('pointerrawupdate', this.raw); this.active = null; }
  drop() { const a = this.active; if (!a) return; this.release(); a.cancel?.(); this.sheet.wet.wipe(); this.sheet.rect = null; }
  // 上一筆剛換手，畫面還留著：新的一筆要來了就先收掉
  settle() { if (this.fading) { cancelAnimationFrame(this.fading); this.fading = 0; this.sheet.wet.wipe(); } }
  handOver() { const { wet } = this.sheet; if (!wet.fast) return wet.wipe(); this.fading = requestAnimationFrame(() => { this.fading = requestAnimationFrame(() => { this.fading = 0; wet.wipe(); }); }); }

  draw(e, at, tool) {
    const { sheet } = this, id = at.page.id, spot = sheet.spot.get(id), { unit, wet } = sheet, width = widthOf(tool), look = sheet.lookOf(at.page), born = Date.now(), t0 = e.timeStamp, wide = radiusOf(tool.b, width, 1, 1) + 2;
    const pen = e.pointerType === 'pen', lean = tool.b === 'pencil' || tool.b === 'brush', flat = brushOf(tool.b).flat, rail = sheet.ruler?.grab(sheet.onHost(e.clientX, e.clientY), (width * unit) / 2);
    // 沒有筆壓的筆一律回報剛好 0.5
    const trace = new Trace({ brush: tool.b, width, force: pen && e.pressure !== 0.5, scale: unit, feel: settings.peek('ink.feel', 'normal'), steady: settings.peek('ink.steady', 'normal') });
    let live = new Live(tool, look), ahead = [], shape = null, timer = 0, queued = 0, drawn = 0, rest = { x: e.clientX, y: e.clientY };
    const where = (q) => { if (!rail) return sheet.toPage(id, q.clientX, q.clientY); const h = rail(sheet.onHost(q.clientX, q.clientY)); return { x: (h.x - spot.left) / unit, y: (h.y - spot.top) / unit }; };
    const paint = () => {
      queued = 0; drawn = performance.now(); if (shape) live = new Live(tool, look); const pts = shape ? shape.pts : trace.live(ahead), b = pointsBox(shape ? pts : pts.slice(-220));
      wet.paint({ x: spot.left + (b.x - wide) * unit, y: spot.top + (b.y - wide) * unit, w: (b.w + wide * 2) * unit, h: (b.h + wide * 2) * unit }, (g) => { wet.at(g, spot, unit); g.beginPath(); g.rect(0, 0, 1000, spot.rows); g.clip(); live.draw(g, pts); });
    };
    const soon = () => { if (wet.fast && performance.now() - drawn > 4) paint(); else queued ||= requestAnimationFrame(paint); };
    const hold = () => {
      if (rail || settings.peek('ink.shapes') === false || lengthOf(trace.pts) * unit < 40) return; const got = shapeFrom([...trace.pts, trace.end].map((q) => ({ x: q.x, y: q.y })), { minSize: 26 / unit });
      if (!got || (flat && got.name !== 'line')) return; shape = { ...got, pts: got.make() }; navigator.vibrate?.(8); paint();
    };
    const add = (q) => {
      const p = where(q); if (shape) { shape.pts = shape.make(p); return; }
      trace.add(p.x, p.y, { pressure: q.pressure, tilt: lean ? tiltOf(q) : 0, time: q.timeStamp });
      if (Math.hypot(q.clientX - rest.x, q.clientY - rest.y) > 5) { rest = { x: q.clientX, y: q.clientY }; clearTimeout(timer); timer = setTimeout(hold, HOLD); }
    };
    const end = () => { clearTimeout(timer); cancelAnimationFrame(queued); }; add(e); soon();
    return {
      move: add, cancel: end,
      // 猜測的點只拿來畫筆尖，不會存下來
      after: (ev) => { ahead = []; if (pen && !shape && ev.getPredictedEvents) for (const q of ev.getPredictedEvents().slice(0, 3)) { if (q.timeStamp - ev.timeStamp > 22) break; ahead.push(where(q)); } soon(); },
      up: (ev, cancelled) => {
        end(); const pts = shape ? shape.pts : trace.finish(); if (cancelled && (!pen || pts.length < 4)) return wet.wipe();
        sheet.add(id, makeStroke({ b: tool.b, c: tool.c, s: tool.s, t: born, d: Math.max(1, ev.timeStamp - t0), g: shape?.name }, pts), shape ? '畫形狀' : '寫字'); this.handOver();
      }
    };
  }
  erase(e, at, tool) {
    const { sheet } = this, id = at.page.id, before = sheet.pages, r = tool.size / 2 / sheet.unit; let last = at, gone = [], any = false;
    const step = (q) => { const p = sheet.toPage(id, q.clientX, q.clientY), got = rub(sheet.page(id).strokes || [], last, p, r, tool); last = p; if (got) { any = true; sheet.swap(id, { strokes: got.list }); gone.push(...got.gone); } };
    const show = (q) => { this.ring(q, tool.size); if (gone.length) { sheet.repaint(id, boxOfAll(gone)); gone = []; } }, end = () => { show(e); this.ringOff(); if (any) sheet.record(before, '擦掉'); }; step(e); show(e);
    return { move: step, after: (q) => { e = q; show(q); }, up: end, cancel: end };
  }
  lasso(e, at) {
    const { sheet } = this, id = at.page.id, spot = sheet.spot.get(id), { wet, unit } = sheet, loop = [{ x: at.x, y: at.y }], color = sheet.lookOf(at.page).theme.color('var(--accent-2)'); sheet.selection?.close(); let queued = 0;
    const paint = () => { queued = 0; const b = pointsBox(loop); wet.paint({ x: spot.left + b.x * unit - 4, y: spot.top + b.y * unit - 4, w: b.w * unit + 8, h: b.h * unit + 8 }, (g) => { wet.at(g, spot, unit); g.strokeStyle = color; g.lineWidth = 1.8 / unit; g.setLineDash([7 / unit, 5 / unit]); g.beginPath(); loop.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.stroke(); }); };
    const end = () => { cancelAnimationFrame(queued); wet.wipe(); };
    return { move: (q) => { const p = sheet.toPage(id, q.clientX, q.clientY), z = loop.at(-1); if (Math.hypot(p.x - z.x, p.y - z.y) * unit > 2) loop.push(p); }, after: () => { queued ||= requestAnimationFrame(paint); }, cancel: end,
      up: (ev, cancelled) => { end(); if (cancelled) return; const list = sheet.page(id).strokes || [], b = pointsBox(loop); if (Math.max(b.w, b.h) * unit > 14) return sheet.select(id, inLoop(list, loop)); const s = strokeAt(list, at, 12 / unit); if (s) sheet.select(id, [s]); } };
  }
  text(e, at, tool) { const { sheet } = this, hit = strokeAt((sheet.page(at.page.id).strokes || []).filter((s) => s.b === 'text'), at, 4); return { move() {}, cancel() {}, up: (ev, cancelled) => { if (!cancelled) editText(sheet, at.page.id, at, tool, hit); } }; }
  tap(e, at) { const from = { x: e.clientX, y: e.clientY }; return { move() {}, cancel() {}, up: (ev, cancelled) => { if (cancelled || Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > 10) return; const p = this.sheet.page(at.page.id); this.sheet.opt.onTap?.(strokeAt(p.strokes || [], at, 16 / this.sheet.unit), p, at); } }; }

  // ---------- 橡皮的圈、筆懸在紙上 ----------
  hover(e) {
    if (e.pointerType === 'pen') { this.sawPen(); if (!this.sheet.opt.readOnly) this.sheet.host.style.touchAction = 'none'; }   // 筆要落下來了：先說好這一下不是捲動
    if (e.pointerType !== 'touch' && this.sheet.tool.kind === 'erase' && !this.sheet.tapOnly) this.ring(e, this.sheet.tool.size); else this.ringOff();
  }
  ring(e, size) { const h = this.sheet.onHost(e.clientX, e.clientY); if (!this.circle) { this.circle = document.createElement('i'); this.circle.className = 'ik-ring'; this.sheet.over.append(this.circle); } Object.assign(this.circle.style, { left: h.x + 'px', top: h.y + 'px', width: size + 'px', height: size + 'px' }); }
  ringOff() { this.circle?.remove(); this.circle = null; }

  // ---------- 手指 ----------
  touch(e) {
    const list = [...e.touches].filter((t) => t.touchType !== 'stylus'); this.fingers = list.length; if (e.target.closest?.('.ik-ta, .ik-ruler, .ik-sel')) return;
    // 筆碰到紙、或筆正在寫：不要讓瀏覽器拿去捲動
    if (this.active?.pen || [...e.changedTouches].some((t) => t.touchType === 'stylus')) return stop(e);
    if (list.length < 2) return; stop(e); this.drop();
    if (!this.pinch) this.pinch = { t: performance.now(), most: list.length, moved: false }; const p = this.pinch; p.most = Math.max(p.most, list.length); p.c = mid(list[0], list[1]); p.d = gap(list[0], list[1]) || 1; p.tx = p.ty = 0; p.k = 1;
  }
  touchMove(e) {
    if (this.active?.pen) return stop(e); const p = this.pinch, list = [...e.touches].filter((t) => t.touchType !== 'stylus'); if (!p || list.length < 2) return; stop(e);
    const c = mid(list[0], list[1]), k = gap(list[0], list[1]) / p.d, dx = c.x - p.c.x, dy = c.y - p.c.y; if (!p.moved && Math.abs(k - 1) < 0.04 && Math.hypot(dx, dy) < 8) return; p.moved = true;
    if (!this.sheet.opt.zoomable) { scrollerOf(this.sheet.host)?.scrollBy(p.tx - dx, p.ty - dy); p.tx = dx; p.ty = dy; return; }
    Object.assign(p, { k, tx: dx, ty: dy }); this.sheet.pinchTo(k, p.c.x, p.c.y, dx, dy);
  }
  touchEnd(e) {
    this.fingers = [...e.touches].filter((t) => t.touchType !== 'stylus').length; const p = this.pinch; if (!p || this.fingers > 1) return; this.pinch = null; stop(e);
    if (p.moved) { if (this.sheet.opt.zoomable) this.sheet.zoomTo(this.sheet.zoom * (this.sheet.pinch?.k ?? 1), p.c.x, p.c.y, p.tx, p.ty); return; }
    // 兩指點一下＝復原，三指＝重做（畫圖軟體共通的手勢）
    if (performance.now() - p.t < 320) this.sheet.opt.onStep ? this.sheet.opt.onStep(p.most > 2 ? 'redo' : 'undo') : p.most > 2 ? this.sheet.redo() : this.sheet.undo();
  }
  wheel(e) {
    if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); this.wk = (this.wk || 1) * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0085)); const { clientX: x, clientY: y } = e; this.sheet.pinchTo(this.wk, x, y, 0, 0);
    clearTimeout(this.wt); this.wt = setTimeout(() => { const k = this.sheet.pinch?.k ?? 1; this.wk = 1; this.sheet.zoomTo(this.sheet.zoom * k, x, y); }, 150);
  }
}
