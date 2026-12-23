// 進到節點裡面的細部編輯：貝茲路徑的錨點與把手、圖片裁切，以及一點一點畫出新路徑的筆。
// 每個模式都有：down(按下) hover(滑過) key(按鍵，處理了回 true) draw(畫在最上層，畫面座標) end(結束)。
import { dist, toLocal, fromLocal, clamp, round2 } from './geom.mjs';
import { movePoint, moveHandle, toggleSmooth, insertPoint, removePoint, nearestOnPath, refit, pathFrom, pathCommands } from './bezier.mjs';
import { HANDLES, handleCursor } from './select.mjs';
import { cropOf } from './nodes.mjs';
import { toPath } from './shapes.mjs';
import { newId } from './model.mjs';
import { comfy } from './draw.mjs';

const NEAR = { mouse: 8, pen: 11, touch: 22 };
const nearOf = (ev) => NEAR[ev.type] || NEAR.mouse;
const NUDGE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function dot(ctx, p, { r = 4, square = false, fill, stroke }) {
  ctx.beginPath();
  if (square) ctx.rect(p.x - r, p.y - r, r * 2, r * 2); else ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = stroke; ctx.stroke();
}
function stroke(ctx, pts, { color, width = 1.25, dash = [] }) {
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.setLineDash(dash); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]);
}
const inks = (s) => ({ line: s.theme.color('var(--accent-2)'), paper: s.theme.color('var(--raised)', 'var(--surface)') });

// ——— 改既有的路徑 ———
export class PathEdit {
  constructor(s, id) { this.s = s; this.id = id; this.kind = 'path'; this.point = null; this.ghost = null; s.say('正在編輯路徑：拖曳圓點改形狀，按 Esc 結束'); }
  get node() { return this.s.model.get(this.id); }
  get data() { return this.live || this.node.data; }

  // 路徑自己的座標 ↔ 世界座標（拖曳途中以按下當時的框為準，框一直變也不會越拖越偏）
  toWorld(p) { const n = this.base || this.node, d = n.data; return fromLocal(n, { x: (p.x * n.w) / d.bw, y: (p.y * n.h) / d.bh }); }
  toData(p) { const n = this.base || this.node, d = n.data, l = toLocal(n, p); return { x: (l.x * d.bw) / n.w, y: (l.y * d.bh) / n.h }; }
  screen(p) { const w = this.toWorld(p); return this.s.cam.toScreen(w.x, w.y); }

  at(ev) {
    const near = nearOf(ev), pts = this.data.points, hit = (p) => p && dist(this.screen(p), ev) <= near;
    if (this.point !== null) for (const which of ['out', 'in']) if (hit(pts[this.point]?.[which])) return { handle: which, i: this.point };
    for (let i = pts.length - 1; i >= 0; i--) if (hit(pts[i])) return { i };
    const n = nearestOnPath(this.data, this.toData(ev.p));
    return n && dist(this.screen(n), ev) <= near ? { seg: n } : null;
  }
  hover(ev) { const got = this.at(ev); this.ghost = got?.seg || null; this.s.setCursor(got ? (got.seg ? 'copy' : 'move') : 'default'); }

  down(ev) {
    const got = this.at(ev);
    if (!got) return null;
    if (got.seg) { const r = insertPoint(this.data, got.seg.seg, got.seg.t); this.save(r.data, '新增錨點'); this.point = r.index; this.ghost = null; return this.drag(ev, { i: r.index }); }
    this.point = got.i; this.s.invalidate();
    return { tap: (e, count) => { if (count === 2 && !got.handle) this.save(toggleSmooth(this.data, got.i), '轉換錨點'); }, drag: () => this.drag(ev, got) };
  }
  drag(ev0, { i, handle }) {
    this.base = this.node;
    const start = this.base.data, from = handle ? start.points[i][handle] : start.points[i], p0 = this.toData(ev0.p);
    let next = start;
    return {
      kind: 'path', auto: true, cursor: 'move',
      move: (ev) => {
        const p = this.toData(ev.p);
        let x = from.x + p.x - p0.x, y = from.y + p.y - p0.y;
        // Shift：錨點只走水平或垂直；把手吸在 45 度的倍數
        if (ev.shift && !handle) { if (Math.abs(p.x - p0.x) > Math.abs(p.y - p0.y)) y = from.y; else x = from.x; }
        if (ev.shift && handle) { const a = start.points[i], len = Math.hypot(x - a.x, y - a.y), deg = Math.round(Math.atan2(y - a.y, x - a.x) / (Math.PI / 4)) * (Math.PI / 4); x = a.x + Math.cos(deg) * len; y = a.y + Math.sin(deg) * len; }
        next = handle ? moveHandle(start, i, handle, x, y, { free: ev.alt }) : movePoint(start, i, x, y);
        this.live = next;
        const r = refit(this.base, next);
        this.s.previewNode(this.id, r.box, r.data);
      },
      up: () => { this.live = this.base = null; this.s.endPreviewNode(this.id); this.save(next, handle ? '調整弧度' : '移動錨點'); },
      cancel: () => { this.live = this.base = null; this.s.endPreviewNode(this.id); }
    };
  }
  save(data, label) {
    if (!data || data === this.node.data) return;
    const { box, data: fresh } = refit(this.node, data);
    this.s.commit([{ op: 'set', kind: 'node', id: this.id, value: { ...box, data: fresh } }], label);
  }

  key(e) {
    const { points } = this.data, n = points.length;
    if (e.key === 'Escape' || e.key === 'Enter') { this.s.endMode(); return true; }
    if (e.key === 'Tab') { this.point = this.point === null ? (e.shiftKey ? n - 1 : 0) : (this.point + (e.shiftKey ? n - 1 : 1)) % n; this.s.say(`第 ${this.point + 1} 個錨點，共 ${n} 個`); return true; }
    if (this.point === null) return false;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const next = removePoint(this.data, this.point);
      this.point = null;
      if (next) this.save(next, '刪除錨點'); else { const { id } = this; this.s.endMode(); this.s.commit([{ op: 'del', kind: 'node', id }], '刪除路徑'); }
      return true;
    }
    if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) { this.save(toggleSmooth(this.data, this.point), '轉換錨點'); return true; }
    if (NUDGE[e.key]) { const [x, y] = NUDGE[e.key], k = e.shiftKey ? 10 : 1, p = points[this.point]; this.save(movePoint(this.data, this.point, p.x + x * k, p.y + y * k), '移動錨點'); return true; }
    return false;
  }

  draw(ctx) {
    if (!this.node) return;
    const { line, paper } = inks(this.s), pts = this.data.points, sel = this.point !== null && pts[this.point];
    ctx.save();
    if (sel) for (const which of ['in', 'out']) if (sel[which]) { const a = this.screen(sel), b = this.screen(sel[which]); stroke(ctx, [a, b], { color: line }); dot(ctx, b, { r: 4, fill: paper, stroke: line }); }
    pts.forEach((p, i) => dot(ctx, this.screen(p), { r: 4, square: !p.smooth, fill: i === this.point ? line : paper, stroke: line }));
    if (this.ghost) { ctx.globalAlpha = 0.7; dot(ctx, this.screen(this.ghost), { r: 4, fill: line, stroke: paper }); }
    ctx.restore();
  }
  end() {}
}

// ——— 畫新的路徑 ———
export class PathPen {
  constructor(s) { this.s = s; this.kind = 'path-new'; this.points = []; this.cursor = null; }
  scr(p) { return this.s.cam.toScreen(p.x, p.y); }
  down(ev) {
    const near = nearOf(ev) + 2, first = this.points[0], last = this.points[this.points.length - 1];
    if (this.points.length > 2 && dist(this.scr(first), ev) <= near) { this.finish(true); return { tap() {}, drag: () => null }; }
    // 在最後一點上再點一下（連點兩下）就是畫完了
    if (last && this.points.length > 1 && dist(this.scr(last), ev) <= near) return { tap: () => this.finish(false), drag: () => this.pull(last) };
    const p = { x: ev.p.x, y: ev.p.y };
    if (ev.shift && last) { if (Math.abs(p.x - last.x) > Math.abs(p.y - last.y)) p.y = last.y; else p.x = last.x; }
    this.points.push(p); this.s.invalidate();
    return this.pull(p);
  }
  // 按住拖出弧度
  pull(p) {
    return {
      kind: 'path', cursor: 'crosshair',
      move: (ev) => { const q = ev.p; if (dist(this.scr(p), ev) < 5) { delete p.in; delete p.out; delete p.smooth; return; } p.out = { x: q.x, y: q.y }; p.in = { x: p.x * 2 - q.x, y: p.y * 2 - q.y }; p.smooth = true; },
      up() {}, cancel() {}
    };
  }
  hover(ev) { this.cursor = ev.p; this.s.setCursor('crosshair'); }
  key(e) {
    if (e.key === 'Enter' || e.key === 'Escape') { this.finish(false); return true; }
    if ((e.key === 'Backspace' || e.key === 'Delete') && this.points.length) { this.points.pop(); return true; }
    return false;
  }
  finish(closed) {
    const { s, points } = this;
    s.mode = null; s.invalidate();
    if (points.length < 2) { s.toolDone(); return; }
    const { box, data } = pathFrom(points, closed), id = newId('n'), { tool } = s, k = comfy(s);
    s.commit([{ op: 'add', kind: 'node', id, value: { id, type: 'path', ...box, data, z: s.model.topZ() + 1, parentId: s.containerAt(points[0]), style: { stroke: tool.color || 'ink', strokeWidth: round2((tool.size || 2) * k), fill: tool.fill || 'none' } } }], '畫路徑');
    s.select([id]); s.toolDone();
  }
  end(save) { if (save) this.finish(false); }
  draw(ctx) {
    if (!this.points.length) return;
    const { line, paper } = inks(this.s), { cam } = this.s, first = this.points[0], last = this.points[this.points.length - 1];
    ctx.save();
    ctx.save();
    ctx.translate(cam.w / 2 - cam.x * cam.zoom, cam.h / 2 - cam.y * cam.zoom); ctx.scale(cam.zoom, cam.zoom);
    ctx.lineWidth = Math.max((this.s.tool.size || 2) * comfy(this.s), 1 / cam.zoom); ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = this.s.theme.color(this.s.tool.color, 'var(--ink)');
    ctx.stroke(new Path2D(toPath(pathCommands({ points: this.points, closed: false, bw: 1, bh: 1 }, 1, 1))));
    ctx.restore();
    if (this.cursor && !this.s.gesture) stroke(ctx, [this.scr(last), this.scr(this.cursor)], { color: line, dash: [4, 4] });
    for (const which of ['in', 'out']) if (last[which]) { stroke(ctx, [this.scr(last), this.scr(last[which])], { color: line }); dot(ctx, this.scr(last[which]), { r: 3.5, fill: paper, stroke: line }); }
    for (const p of this.points) dot(ctx, this.scr(p), { r: 4, square: !p.smooth, fill: p === first && this.points.length > 2 ? line : paper, stroke: line });
    ctx.restore();
  }
}

// ——— 裁切圖片 ———
export class Crop {
  constructor(s, id, { ratio = null } = {}) {
    const n = s.model.get(id), c = cropOf(n), fx = !!n.data.flipX, fy = !!n.data.flipY;
    Object.assign(this, { s, id, kind: 'crop', base: { x: n.x, y: n.y, w: n.w, h: n.h, rot: n.rot }, ratio, fx, fy });
    // full：整張圖在節點自己座標裡的位置；win：要留下來的窗口
    const w = n.w / c.w, h = n.h / c.h;
    this.full = { x: -(fx ? 1 - c.x - c.w : c.x) * w, y: -(fy ? 1 - c.y - c.h : c.y) * h, w, h };
    this.win = { x: 0, y: 0, w: n.w, h: n.h };
    this.img = document.createElement('img');
    this.img.className = 'cv-crop-full'; this.img.alt = ''; this.img.draggable = false;
    const got = s.images.use(n, Math.max(w, h) * s.cam.zoom);
    if (got.url) this.img.src = got.url;
    if (n.data.gray) this.img.style.filter = 'grayscale(1)';
    s.overlay.el.prepend(this.img);
    if (ratio) this.setRatio(ratio);
    s.say('正在裁切圖片：拖曳邊角，按 Enter 完成、Esc 取消');
  }
  setRatio(ratio) {
    this.ratio = ratio;
    if (ratio) {
      const { win, full } = this, cx = win.x + win.w / 2, cy = win.y + win.h / 2;
      let w = Math.min(win.w, win.h * ratio), h = w / ratio;
      if (w > full.w) { w = full.w; h = w / ratio; }
      if (h > full.h) { h = full.h; w = h * ratio; }
      this.win = { x: clamp(cx - w / 2, full.x, full.x + full.w - w), y: clamp(cy - h / 2, full.y, full.y + full.h - h), w, h };
    }
    this.show();
  }
  screen(p) { const w = fromLocal(this.base, p); return this.s.cam.toScreen(w.x, w.y); }
  grips() { const { x, y, w, h } = this.win; return Object.entries(HANDLES).map(([name, [hx, hy]]) => ({ name, p: { x: x + (w * (hx + 1)) / 2, y: y + (h * (hy + 1)) / 2 } })); }
  at(ev) {
    const near = nearOf(ev) + 4, all = this.grips().map((g) => ({ ...g, d: dist(this.screen(g.p), ev) })).filter((g) => g.d <= near).sort((a, b) => a.d - b.d || b.name.length - a.name.length);
    if (all.length) return all[0].name;
    const l = toLocal(this.base, ev.p), { win } = this;
    return l.x >= win.x && l.y >= win.y && l.x <= win.x + win.w && l.y <= win.y + win.h ? 'inside' : null;
  }
  hover(ev) { const g = this.at(ev); this.s.setCursor(!g ? 'default' : g === 'inside' ? 'grab' : handleCursor(g, this.base.rot)); }

  down(ev) {
    const name = this.at(ev);
    if (!name) return null;
    return { tap: (e, count) => { if (count === 2) this.s.endMode(true); }, drag: () => this.drag(ev, name) };
  }
  drag(ev0, name) {
    const p0 = toLocal(this.base, ev0.p), win = { ...this.win }, full = { ...this.full };
    const back = () => { this.win = win; this.full = full; this.show(); };
    return {
      kind: 'crop', cursor: name === 'inside' ? 'grabbing' : handleCursor(name, this.base.rot),
      move: (ev) => {
        const l = toLocal(this.base, ev.p), dx = l.x - p0.x, dy = l.y - p0.y;
        // 拖裡面是搬動圖片、窗口不動；圖片永遠要蓋滿窗口
        if (name === 'inside') this.full = { ...full, x: clamp(full.x + dx, win.x + win.w - full.w, win.x), y: clamp(full.y + dy, win.y + win.h - full.h, win.y) };
        else this.win = this.pull(win, name, dx, dy, ev.shift ? win.w / win.h : this.ratio);
        this.busy = true; this.show();
      },
      up: () => { this.busy = false; this.show(); }, cancel: () => { this.busy = false; back(); }
    };
  }
  pull(win, name, dx, dy, ratio) {
    const [hx, hy] = HANDLES[name], { full } = this, min = Math.min(16 / this.s.cam.zoom, full.w, full.h), right = win.x + win.w, bottom = win.y + win.h;
    let x0 = hx < 0 ? clamp(win.x + dx, full.x, right - min) : win.x, x1 = hx > 0 ? clamp(right + dx, win.x + min, full.x + full.w) : right;
    let y0 = hy < 0 ? clamp(win.y + dy, full.y, bottom - min) : win.y, y1 = hy > 0 ? clamp(bottom + dy, win.y + min, full.y + full.h) : bottom;
    if (ratio) {
      let w = x1 - x0, h = y1 - y0;
      if (hx && hy ? w / h > ratio : !hx) w = h * ratio; else h = w / ratio;
      const maxW = hx < 0 ? right - full.x : hx > 0 ? full.x + full.w - win.x : full.w, maxH = hy < 0 ? bottom - full.y : hy > 0 ? full.y + full.h - win.y : full.h, k = Math.min(1, maxW / w, maxH / h);
      w *= k; h *= k;
      const cx = clamp(win.x + win.w / 2 - w / 2, full.x, full.x + full.w - w), cy = clamp(win.y + win.h / 2 - h / 2, full.y, full.y + full.h - h);
      x0 = hx < 0 ? right - w : hx > 0 ? win.x : cx; x1 = x0 + w;
      y0 = hy < 0 ? bottom - h : hy > 0 ? win.y : cy; y1 = y0 + h;
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  result() {
    const { win, full, base } = this, c = fromLocal(base, { x: win.x + win.w / 2, y: win.y + win.h / 2 }), f = (v) => Math.round(clamp(v, 0, 1) * 1e5) / 1e5;
    const w = f(win.w / full.w), h = f(win.h / full.h), x = f((win.x - full.x) / full.w), y = f((win.y - full.y) / full.h);
    const crop = { x: f(this.fx ? 1 - x - w : x), y: f(this.fy ? 1 - y - h : y), w, h };
    return { box: { x: c.x - win.w / 2, y: c.y - win.h / 2, w: win.w, h: win.h, rot: base.rot || 0 }, crop };
  }
  show() { const { box, crop } = this.result(), n = this.s.model.get(this.id); if (n) this.s.previewNode(this.id, box, { ...n.data, crop }); }

  key(e) {
    if (e.key === 'Enter') { this.s.endMode(true); return true; }
    if (e.key === 'Escape') { this.s.endMode(false); return true; }
    if (!NUDGE[e.key]) return false;
    const [x, y] = NUDGE[e.key], k = (e.shiftKey ? 10 : 1) / this.s.cam.zoom, { full, win } = this;
    this.full = { ...full, x: clamp(full.x + x * k, win.x + win.w - full.w, win.x), y: clamp(full.y + y * k, win.y + win.h - full.h, win.y) };
    this.show();
    return true;
  }
  end(save) {
    const { s, id } = this, n = s.model.get(id), { box, crop } = this.result();
    this.img.remove(); s.endPreviewNode(id);
    if (!save || !n) return;
    const whole = crop.x < 1e-4 && crop.y < 1e-4 && crop.w > 0.9999 && crop.h > 0.9999, old = cropOf(n);
    if (['x', 'y', 'w', 'h'].every((k) => Math.abs(old[k] - crop[k]) < 1e-4)) return;
    s.commit([{ op: 'set', kind: 'node', id, value: { x: round2(box.x), y: round2(box.y), w: round2(box.w), h: round2(box.h), 'data.crop': whole ? null : crop } }], '裁切');
  }

  draw(ctx, cam) {
    const { line } = inks(this.s), { win, full, base, img } = this, z = cam.zoom, c = this.screen({ x: full.x + full.w / 2, y: full.y + full.h / 2 });
    Object.assign(img.style, { width: full.w * z + 'px', height: full.h * z + 'px', transform: `translate(${c.x}px,${c.y}px) translate(-50%,-50%) rotate(${base.rot || 0}deg) scale(${this.fx ? -1 : 1},${this.fy ? -1 : 1})` });
    const at = (x, y) => this.screen({ x: win.x + win.w * x, y: win.y + win.h * y }), box = [at(0, 0), at(1, 0), at(1, 1), at(0, 1), at(0, 0)];
    ctx.save();
    stroke(ctx, box, { color: line, width: 1.5 });
    if (this.busy) { ctx.globalAlpha = 0.5; for (const t of [1 / 3, 2 / 3]) { stroke(ctx, [at(t, 0), at(t, 1)], { color: line, width: 1 }); stroke(ctx, [at(0, t), at(1, t)], { color: line, width: 1 }); } ctx.globalAlpha = 1; }
    // 四個角畫成直角、四邊畫短線：一看就知道是裁切，不是縮放
    const u = 14 / z, ux = Math.min(u, win.w / 3) / win.w, uy = Math.min(u, win.h / 3) / win.h;
    ctx.lineCap = 'round';
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) stroke(ctx, [at(x ? 1 - ux : ux, y), at(x, y), at(x, y ? 1 - uy : uy)], { color: line, width: 3.5 });
    for (const [a, b] of [[[0.5 - ux / 2, 0], [0.5 + ux / 2, 0]], [[0.5 - ux / 2, 1], [0.5 + ux / 2, 1]], [[0, 0.5 - uy / 2], [0, 0.5 + uy / 2]], [[1, 0.5 - uy / 2], [1, 0.5 + uy / 2]]]) stroke(ctx, [at(...a), at(...b)], { color: line, width: 3.5 });
    ctx.restore();
  }
}
