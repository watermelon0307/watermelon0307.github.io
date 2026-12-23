// 最上層的操作提示：選取框、手把、對齊線、框選、正在拉的線。全部用畫面像素畫，縮放時粗細不變。
// 線條畫在一張 canvas 上；手把是 DOM，才有游標樣式和夠大的觸控範圍。
import { HANDLES, handlePoint, handleCursor, needsRatio } from './select.mjs';
import { SIDES, anchorAt } from './edges.mjs';
import { paintEdges, traceLine, edgeWidth, dashOf } from './paint.mjs';
import { shapeCommands, toPath } from './shapes.mjs';
import { aabb, unionBoxes, overlaps, DEG } from './geom.mjs';

const GAP = 3;                   // 選取框和節點之間留的空
const MANY = 400;                // 選太多時不再一個一個描邊
const SPRITE = new URL('../icons/sprite.svg', import.meta.url).href;

const div = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
/** 圖示：<svg><use/></svg>，圖檔和全站共用 */
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
  s.setAttribute('class', 'cv-ic'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', SPRITE + '#' + name); s.append(u);
  return s;
}

// 一個框往外放大 gap 之後的外圈（可以是斜的）
function traceFrame(ctx, cam, b, gap = 0) {
  const c = cam.toScreen(b.x + b.w / 2, b.y + b.h / 2), w = (b.w * cam.zoom) / 2 + gap, h = (b.h * cam.zoom) / 2 + gap, a = (b.rot || 0) * DEG, cos = Math.cos(a), sin = Math.sin(a);
  [[-w, -h], [w, -h], [w, h], [-w, h]].forEach(([x, y], i) => { const px = c.x + x * cos - y * sin, py = c.y + x * sin + y * cos; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
  ctx.closePath();
}

export class Overlay {
  constructor(s) {
    this.s = s; this.dirty = true; this.empty = true; this.grips = new Map(); this.badgeText = null; this.rectKey = '';
    this.el = div('cv-overlay');
    this.canvas = document.createElement('canvas'); this.canvas.className = 'cv-lines'; this.canvas.setAttribute('aria-hidden', 'true'); this.ctx = this.canvas.getContext('2d');
    this.box = div('cv-grips'); this.box.setAttribute('aria-hidden', 'true');
    for (const name of Object.keys(HANDLES)) this.addGrip(name, `cv-grip is-${name}${name.length === 1 ? ' is-side' : ''}`);
    this.addGrip('rotate', 'cv-grip is-rotate').append(icon('arrow-clockwise'));
    for (const side of SIDES) this.addGrip('dot', 'cv-grip is-dot is-' + side, side);
    this.addGrip('from', 'cv-grip is-end'); this.addGrip('to', 'cv-grip is-end');
    this.lock = div('cv-lock'); this.lock.append(icon('lock-simple'));
    this.badge = div('cv-badge');
    this.el.append(this.canvas, this.box, this.lock, this.badge);
    s.root.append(this.el);
  }
  addGrip(grip, cls, side) {
    const el = div(cls), key = side ? 'dot-' + side : grip;
    el.dataset.grip = grip; if (side) el.dataset.side = side;
    this.grips.set(key, { el, at: '', on: false }); this.box.append(el);
    return el;
  }
  touch() { this.dirty = true; this.s.invalidate(); }

  draw() {
    const { s, ctx } = this, { cam } = s, dpr = Math.min(devicePixelRatio || 1, 3), w = Math.ceil(cam.w * dpr), h = Math.ceil(cam.h * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.canvas.style.width = cam.w + 'px'; this.canvas.style.height = cam.h + 'px'; this.empty = true; }
    if (!this.empty) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = ctx.lineCap = 'round';
    this.ink = s.theme.color('var(--cv-line)', 'var(--accent-2)'); this.empty = true;
    this.scopeFrame(ctx, cam); this.dropFrame(ctx, cam); this.edgeGlow(ctx, cam); this.hoverFrame(ctx, cam); this.selection(ctx, cam); this.guides(ctx, cam); this.linking(ctx, cam); this.areas(ctx, cam);
    if (s.mode) { this.empty = false; s.mode.draw(ctx, cam); }
    this.eraser(ctx);
    this.placeGrips(cam); this.placeBadge(cam);
    s.links?.placeLabel();
    this.tellRect(cam);
    this.dirty = false;
  }
  line(ctx, { width = 1.5, alpha = 1, dash = [], color = this.ink } = {}) { this.empty = false; ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
  wash(ctx, alpha, color = this.ink) { this.empty = false; ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = 1; }

  // ——— 選取 ———
  // 縮放手把要不要出現、能不能轉，只在選取或文件變動時重算
  info() {
    const { s } = this, { model } = s, key = `${model.version}|${s.selTick}|${s.locked}`;
    if (this.infoKey === key) return this.infoNow;
    const units = s.movable(), ids = model.expand(units), nodes = ids.map((id) => model.get(id)), one = units.length === 1 && model.get(units[0]).type !== 'group' ? model.get(units[0]) : null, type = one && s.typeOf(one);
    const tied = one ? type.ratio : needsRatio(nodes) || nodes.some((n) => s.typeOf(n).ratio || s.typeOf(n).textLike);
    let names = Object.keys(HANDLES);
    if (!units.length || (one ? type.resize === 'none' : nodes.every((n) => s.typeOf(n).resize === 'none'))) names = [];
    else if (one && type.resize === 'x') names = names.filter((n) => n !== 'n' && n !== 's');
    else if (tied) names = names.filter((n) => n.length === 2);
    this.infoKey = key;
    this.infoNow = { names, rotate: s.canRotate(units), fixed: !!s.sel.size && !units.length };
    return this.infoNow;
  }
  selection(ctx, cam) {
    const { s } = this, n = s.sel.size;
    if (!n || s.mode) return;
    const view = cam.visible(20), { fixed } = this.info(), dash = fixed && !s.locked ? [4, 4] : [];
    if (n > 1 && n <= MANY) { ctx.beginPath(); for (const id of s.sel) { const b = s.model.box(id); if (b && overlaps(aabb(b), view)) traceFrame(ctx, cam, b, 1.5); } this.line(ctx, { width: 1, alpha: 0.75, dash }); }
    const b = s.selectionBox();
    if (!b) return;
    ctx.beginPath(); traceFrame(ctx, cam, b, s.edit ? GAP + 2 : GAP);
    this.line(ctx, { width: s.edit ? 1.25 : 1.5, alpha: s.edit ? 0.6 : 1, dash: n === 1 && s.model.get([...s.sel][0])?.type === 'group' ? [5, 4] : dash });
  }
  scopeFrame(ctx, cam) { const { s } = this, b = s.scope && s.model.box(s.scope); if (b) { ctx.beginPath(); traceFrame(ctx, cam, b, 8); this.line(ctx, { width: 1, alpha: 0.55, dash: [2, 5] }); } }
  // 滑過時描出真正的外形：圓就描圓，不是描外框
  outline(ctx, cam, node, look) {
    const { s } = this, b = s.model.box(node.id), sh = s.typeOf(node).shapeOf?.(node);
    ctx.beginPath();
    if (!sh) { traceFrame(ctx, cam, b, 1.5); this.line(ctx, look); return; }
    const c = cam.toScreen(b.x + b.w / 2, b.y + b.h / 2), z = cam.zoom, path = new Path2D(toPath(shapeCommands(sh.shape, b.w * z, b.h * z, sh.opts).outline));
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate((b.rot || 0) * DEG); ctx.translate((-b.w * z) / 2, (-b.h * z) / 2);
    this.empty = false; ctx.globalAlpha = look.alpha ?? 1; ctx.lineWidth = look.width; ctx.strokeStyle = look.color || this.ink; ctx.stroke(path);
    ctx.restore();
  }
  hoverFrame(ctx, cam) {
    const { s } = this, id = s.hover?.node, n = id && !s.gesture && !s.edit && !s.sel.has(s.model.unitOf(id, s.scope)) && !s.model.isLocked(id) && s.model.get(id);
    if (n) this.outline(ctx, cam, n, { width: 1.5, alpha: 0.55 });
  }
  dropFrame(ctx, cam) { const { s } = this, b = s.dropId && s.model.box(s.dropId); if (!b) return; ctx.beginPath(); traceFrame(ctx, cam, b, 1); this.wash(ctx, 0.08); this.line(ctx, { width: 2 }); }
  // 選到的連線在底下墊一圈淡淡的光，線本身的顏色不變
  edgeGlow(ctx, cam) {
    const { s } = this, hover = s.hover?.edge && !s.gesture ? s.hover.edge : null, dpr = Math.min(devicePixelRatio || 1, 3), k = cam.zoom * dpr;
    if (!s.edgeSel.size && !hover) return;
    ctx.save();
    ctx.setTransform(k, 0, 0, k, (cam.w / 2 - cam.x * cam.zoom) * dpr, (cam.h / 2 - cam.y * cam.zoom) * dpr);
    for (const id of new Set([...s.edgeSel, hover].filter(Boolean))) {
      const edge = s.model.edge(id), r = edge && s.wires.route(id, { live: s.liveEdges.has(id) });
      if (!r) continue;
      ctx.beginPath(); traceLine(ctx, r);
      this.line(ctx, { width: Math.max(edgeWidth(edge), 1 / cam.zoom) + 7 / cam.zoom, alpha: s.edgeSel.has(id) ? 0.34 : 0.18 });
    }
    ctx.restore();
  }

  // ——— 拖曳中的提示 ———
  guides(ctx, cam) {
    const { s } = this, color = s.theme.color('var(--cv-guide)', 'var(--bad)');
    if (!s.guides.length) return;
    ctx.beginPath();
    for (const g of s.guides) {
      if (g.kind === 'line') { const [a, b] = g.axis === 'x' ? [cam.toScreen(g.at, g.from), cam.toScreen(g.at, g.to)] : [cam.toScreen(g.from, g.at), cam.toScreen(g.to, g.at)]; this.hair(ctx, a, b, g.axis === 'x'); continue; }
      // 等距：每一段畫一條兩端有短橫的線
      for (const sp of g.spans) {
        const flat = g.axis === 'x', a = flat ? cam.toScreen(sp.from, sp.at) : cam.toScreen(sp.at, sp.from), b = flat ? cam.toScreen(sp.to, sp.at) : cam.toScreen(sp.at, sp.to), c = 4;
        this.hair(ctx, a, b, !flat);
        for (const p of [a, b]) this.hair(ctx, flat ? { x: p.x, y: p.y - c } : { x: p.x - c, y: p.y }, flat ? { x: p.x, y: p.y + c } : { x: p.x + c, y: p.y }, flat);
      }
    }
    this.line(ctx, { width: 1, color });
  }
  // 對齊到實體像素，一像素的線才不會糊成兩像素
  hair(ctx, a, b, vertical) { const f = (v) => Math.round(v - 0.5) + 0.5; if (vertical) { ctx.moveTo(f(a.x), a.y); ctx.lineTo(f(b.x), b.y); } else { ctx.moveTo(a.x, f(a.y)); ctx.lineTo(b.x, f(b.y)); } }

  linking(ctx, cam) {
    const { s } = this, bad = s.theme.color('var(--bad)'), from = s.linkFrom;
    let link = s.link;
    if (!link && from) {
      // 點選式連線：起點亮著，線先指向游標或鍵盤停著的節點
      const n = s.model.get(from.node), to = s.hover?.node || (s.keys.walking && s.focusId !== from.node && s.focusId) || null, last = s.input.last;
      if (n) this.outline(ctx, cam, n, { width: 2.5 });
      if (to && to !== from.node) link = { edge: { id: 'new', kind: 'curve', arrow: 'end', ...s.opts.edgeDefaults, from, to: { node: to } }, target: to }; else if (last?.type === 'mouse' && !s.keys.walking) { const p = last.p; link = { edge: { id: 'new', kind: 'curve', arrow: 'end', ...s.opts.edgeDefaults, from, to: { x: p.x, y: p.y } } }; }
    }
    if (!link) return;
    const target = link.target && s.model.get(link.target), route = s.links.draw(link);
    if (target) this.outline(ctx, cam, target, { width: 2.5, color: link.bad ? bad : this.ink });
    if (!route) return;
    const dpr = Math.min(devicePixelRatio || 1, 3), k = cam.zoom * dpr, width = Math.max(edgeWidth(link.edge), 1.75 / cam.zoom);
    ctx.save();
    ctx.setTransform(k, 0, 0, k, (cam.w / 2 - cam.x * cam.zoom) * dpr, (cam.h / 2 - cam.y * cam.zoom) * dpr);
    this.empty = false;
    paintEdges(ctx, [{ edge: link.edge, route, width, dash: dashOf(link.edge, width), color: link.bad ? bad : s.theme.color(link.edge.color, 'var(--cv-line)') }], { zoom: cam.zoom, paperAt: (p) => s.stage.paperAt(p), heads: true });
    ctx.restore();
  }

  areas(ctx, cam) {
    const { marquee: m, lasso } = this.s;
    if (m) { const a = cam.toScreen(m.x, m.y); ctx.beginPath(); ctx.rect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(m.w * cam.zoom), Math.round(m.h * cam.zoom)); this.wash(ctx, 0.1); this.line(ctx, { width: 1, dash: m.mode === 'touch' ? [5, 4] : [] }); }
    if (lasso?.length > 1) { ctx.beginPath(); lasso.forEach((p, i) => { const a = cam.toScreen(p.x, p.y); if (i) ctx.lineTo(a.x, a.y); else ctx.moveTo(a.x, a.y); }); this.wash(ctx, 0.08); this.line(ctx, { width: 1.5, dash: [5, 5] }); }
  }
  eraser(ctx) {
    const { s } = this, e = s.eraser, on = s.tool.name === 'eraser' && (s.input?.gesture?.kind === 'erase' ? { x: s.input.last.x, y: s.input.last.y, r: (s.tool.size || 22) / 2 } : e);
    if (!on) return;
    ctx.beginPath(); ctx.arc(on.x, on.y, on.r, 0, Math.PI * 2);
    this.wash(ctx, 0.5, s.theme.color('var(--raised)', 'var(--surface)')); this.line(ctx, { width: 1.25, color: s.theme.color('var(--ink-3)') });
  }

  // ——— 手把 ———
  placeGrips(cam) {
    const { s } = this, shown = new Set(), coarse = this.coarse ||= matchMedia('(pointer: coarse)');
    const show = (key, p, { rot = 0, cursor = '' } = {}) => {
      const g = this.grips.get(key), at = `translate(${Math.round(p.x * 10) / 10}px,${Math.round(p.y * 10) / 10}px)${rot ? ` rotate(${rot}deg)` : ''}`;
      if (g.at !== at) g.el.style.transform = g.at = at;
      if (g.cursor !== cursor) g.el.style.cursor = g.cursor = cursor;
      shown.add(key);
    };
    if (!s.locked && !s.gesture && !s.mode && !s.edit && !s.anim && !s.labelEdit) { if (s.tool.name === 'select' || s.tool.name === 'marquee') { this.resizers(cam, show, coarse.matches); this.ends(cam, show); } this.dots(cam, show, coarse.matches); }
    for (const [key, g] of this.grips) { const on = shown.has(key); if (on !== g.on) { g.on = on; g.el.classList.toggle('is-on', on); } }
    this.placeLock(cam);
  }
  resizers(cam, show, coarse) {
    const { s } = this, { names, rotate } = this.info(), b = s.sel.size && s.selectionBox();
    if (!b || (!names.length && !rotate)) return;
    const z = cam.zoom, w = b.w * z, h = b.h * z, small = coarse ? 56 : 30, box = { x: 0, y: 0, w: w + GAP * 2, h: h + GAP * 2 }, c = cam.toScreen(b.x + b.w / 2, b.y + b.h / 2), frame = { ...box, x: c.x - box.w / 2, y: c.y - box.h / 2, rot: b.rot || 0 };
    // 節點在畫面上很小時手把會把它整個蓋住，只留右下角那顆
    const tiny = Math.min(w, h) < small && names.length > 1;
    for (const name of names) {
      if (tiny && name !== 'se') { if (!(name === 'e' || name === 'w') || h < 12 || w < small) continue; }
      if (name.length === 1 && (name === 'n' || name === 's' ? w : h) < (coarse ? 72 : 44) && !(h < 44 && w >= small && (name === 'e' || name === 'w'))) continue;
      show(name, handlePoint(frame, name), { rot: b.rot || 0, cursor: handleCursor(name, b.rot) });
      // 整條邊都可以抓，不必對準中間那一小塊
      if (name.length === 1) this.reach(name, Math.max(24, (name === 'n' || name === 's' ? frame.w : frame.h) - (coarse ? 56 : 26)));
    }
    this.box.classList.toggle('is-plain', names.includes('n'));
    if (rotate) { const off = coarse ? 26 : 17, p = handlePoint({ ...frame, x: frame.x - off, y: frame.y - off, w: frame.w + off * 2, h: frame.h + off * 2 }, 'sw'); show('rotate', p, { cursor: 'grab' }); }
  }
  reach(name, size) { const g = this.grips.get(name), v = Math.round(size) + 'px'; if (g.size !== v) { g.size = v; g.el.style.setProperty('--len', v); } }
  dots(cam, show, coarse) {
    const { s } = this, id = s.dotsFor(), info = id && s.infoOf(id);
    if (!info || Math.min(info.box.w, info.box.h) * cam.zoom < (coarse ? 34 : 18)) return;
    for (const side of SIDES) { const a = anchorAt(info, side, 0.5, (coarse ? 30 : 17) / cam.zoom), p = cam.toScreen(a.x, a.y); show('dot-' + side, p, { cursor: 'crosshair' }); }
  }
  ends(cam, show) {
    const { s } = this, id = s.edgeSel.size === 1 && !s.sel.size ? [...s.edgeSel][0] : null, edge = id && s.model.edge(id), r = edge && !edge.locked && s.freshEdge !== id && s.wires.route(id);
    if (!r) return;
    const at = (p) => cam.toScreen(p.x, p.y);
    show('from', at(r.pts[0]), { cursor: 'move' }); show('to', at(r.pts[r.pts.length - 1]), { cursor: 'move' });
  }
  placeLock(cam) {
    const { s } = this, on = this.info().fixed && !s.locked && !s.gesture, b = on && s.selectionBox();
    if (b) { const p = cam.toScreen(b.x + b.w, b.y); this.lock.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; }
    if (this.lockOn !== !!b) { this.lockOn = !!b; this.lock.classList.toggle('is-on', !!b); }
  }

  placeBadge(cam) {
    const { s } = this, text = s.badge;
    if (text !== this.badgeText) { this.badgeText = text; if (text) this.badge.textContent = text; this.badge.classList.toggle('is-on', !!text); }
    if (!text) return;
    // 縮放、旋轉時跟著選取框；拉線、畫形狀時跟著游標
    const kind = s.gesture?.kind, b = kind === 'resize' || kind === 'rotate' ? unionBoxes([s.selectionBox()].filter(Boolean)) : null, last = s.input.last;
    const p = b ? cam.toScreen(b.x + b.w / 2, b.y + b.h) : { x: last?.x || 0, y: (last?.y || 0) + 10 }, y = Math.min(p.y + 14, cam.h - 34);
    this.badge.style.transform = `translate(${Math.max(40, Math.min(cam.w - 40, p.x))}px,${y}px) translate(-50%,0)`;
  }
  // 使用端的浮動工具列要跟著選取框走：位置有變才通知
  tellRect(cam) {
    const { s } = this;
    if (!s.listeners.get('selbox')?.size) return;
    const r = s.selectionRect(), key = r ? `${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0},${!!s.gesture},${!!s.edit},${!!s.mode}` : '';
    if (key === this.rectKey) return;
    this.rectKey = key;
    s.fire('selbox', r && { ...r, busy: !!s.gesture || cam.moving, editing: !!(s.edit || s.mode) });
  }
}
