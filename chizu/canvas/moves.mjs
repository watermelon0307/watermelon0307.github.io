// 對選取的拖曳：平移畫面、搬動、縮放、旋轉、框選、套索。
// 每個都回傳 { move, up, cancel }：拖曳中只給預覽，放手才送出一次改動，中途取消就像沒發生過。
import { aabb, unionBoxes, containsBox, inflate, boxFrom, centerOf, inRotBox, inPolygon, fromLocal, dist, polylineHitsBox, sizeFromTop } from './geom.mjs';
import { HANDLES, handlePoint, handleCursor, resizeBox, scaleBoxes, groupLimits, needsRatio, rotateBoxes, snapAngle, angleFrom, marqueeHits } from './select.mjs';
import { buildSnap, snapMove, snapResize, nearestBoxes } from './snap.mjs';
import { boxPatches, pack, unpack } from './ops.mjs';
import { inkPoints, lassoStroke, lassoBox } from './ink.mjs';
import { newId } from './model.mjs';

export const plain = (b) => ({ x: b.x, y: b.y, w: b.w, h: b.h, rot: b.rot || 0 });
const px = (v) => String(Math.round(v)).replace('-', '−');

/** 平移畫面。trail：從捏合接手時，前面的移動也要算進慣性 */
export function pan(s, ev0, trail = []) {
  let last = ev0, at = trail[trail.length - 1] || { x: 0, y: 0, t: ev0.t };
  return {
    kind: 'pan', cursor: 'grabbing',
    move(ev) {
      s.cam.panBy(ev.x - last.x, ev.y - last.y);
      at = { x: at.x + ev.x - last.x, y: at.y + ev.y - last.y, t: ev.t };
      trail.push(at); last = ev;
      if (trail.length > 16) trail.shift();
    },
    up(ev) { if (ev0.type === 'touch') s.input.glide(trail, ev.t); },
    cancel() {}
  };
}

// ——— 吸附的對象 ———
export const snapOptions = (s) => {
  const { px: reach, objects, gaps, grid } = s.opts.snap;
  return { tol: reach / s.cam.zoom, lines: !!objects, gaps: !!objects && !!gaps, grid: grid ? (typeof grid === 'number' ? grid : s.opts.grid?.size || 24) : 0 };
};
/** 看得到、不會跟著動的節點。東西拖遠了、畫面捲走了才重挑一次，不必每幀都找 */
export function snapper(s, moving) {
  let area = null, near = null, source = null;
  return (box) => {
    const view = s.cam.visible(), c = centerOf(box), reach = Math.max(view.w, view.h) / 3;
    if (area && containsBox(area, view) && dist(c, near) < reach) return source;
    area = inflate(view, view.w / 2, view.h / 2); near = c;
    const boxes = [];
    for (const id of s.model.index.query(area)) {
      const n = s.model.get(id);
      if (!moving.has(id) && !s.model.isHidden(id) && !s.typeOf(n).ink && n.type !== 'path') boxes.push(aabb(n));
    }
    source = buildSnap(nearestBoxes(boxes, box));
    return source;
  };
}

// ——— 搬動 ———
// 沒有接在節點上的線頭，選到這條線時也要跟著搬
function looseEnds(s) {
  const out = [];
  for (const id of s.edgeSel) {
    const e = s.model.edge(id), ends = {};
    if (!e || e.locked) continue;
    for (const key of ['from', 'to']) if (!e[key].node) ends[key] = e[key];
    if (Object.keys(ends).length) out.push([id, ends]);
  }
  return out;
}
const shiftEnds = (list, dx, dy) => new Map(list.map(([id, ends]) => [id, Object.fromEntries(Object.entries(ends).map(([k, p]) => [k, { x: p.x + dx, y: p.y + dy }]))]));
export const endPatches = (map) => [...map].map(([id, ends]) => ({ op: 'set', kind: 'edge', id, value: ends }));

/** 游標底下最裡層、願意收這些節點的容器；undefined＝這次不該動到從屬關係 */
export function dropTarget(s, p, units, moving) {
  if (!units.length || units.some((u) => s.model.get(u).groupId)) return undefined;
  const ranks = s.model.ranks();
  let best = null;
  for (const id of s.model.index.query({ x: p.x, y: p.y, w: 0, h: 0 })) {
    const c = s.model.get(id);
    if (moving.has(id) || !s.isContainer(c) || s.model.isHidden(id) || s.model.isLocked(id) || !inRotBox(p, c)) continue;
    if (units.every((u) => s.accepts(c, s.model.get(u))) && (!best || ranks.get(id) > ranks.get(best))) best = id;
  }
  return best;
}
export const parentPatches = (s, units, target) => (target === undefined ? [] : units.filter((u) => (s.model.get(u).parentId || null) !== target).map((id) => ({ op: 'set', kind: 'node', id, value: { parentId: target } })));

export function move(s, ev0) {
  const units = s.movable(), ids = s.model.expand(units), moving = new Set(ids), loose = looseEnds(s);
  if (!ids.length && !loose.length) return pan(s, ev0);
  const from = new Map(ids.map((id) => [id, plain(s.model.box(id))])), ends = loose.flatMap(([, e]) => Object.values(e)).map((p) => ({ x: p.x, y: p.y, w: 0, h: 0 }));
  const frame = unionBoxes([...units.map((id) => s.model.box(id)), ...ends]), p0 = ev0.p, near = snapper(s, moving);
  let d = { x: 0, y: 0 }, boxes = from, target;
  const reset = () => { s.liveEnds = null; s.endLive(); };
  s.startLive(ids); for (const [id] of loose) s.liveEdges.add(id);
  return {
    kind: 'move', auto: true, cursor: ev0.type === 'mouse' ? 'move' : null,
    move(ev) {
      const p = ev.p, lock = ev.shift ? (Math.abs(p.x - p0.x) >= Math.abs(p.y - p0.y) ? 'x' : 'y') : null;
      d = { x: lock === 'y' ? 0 : p.x - p0.x, y: lock === 'x' ? 0 : p.y - p0.y };
      s.guides = [];
      if (!ev.mod) {
        const box = { ...frame, x: frame.x + d.x, y: frame.y + d.y }, r = snapMove(near(box), box, snapOptions(s));
        if (lock !== 'y') d.x += r.dx;
        if (lock !== 'x') d.y += r.dy;
        s.guides = lock ? r.guides.filter((g) => g.axis === lock) : r.guides;
      }
      s.setCopying(ev.alt && !!ids.length);
      target = dropTarget(s, p, units, moving);
      s.dropId = target && units.some((u) => s.model.get(u).parentId !== target) ? target : null;
      boxes = new Map([...from].map(([id, b]) => [id, { ...b, x: b.x + d.x, y: b.y + d.y }]));
      if (loose.length) s.liveEnds = shiftEnds(loose, d.x, d.y);
      s.shift = d;
      s.preview(boxes);
    },
    up() {
      const copying = s.copying, moved = d.x || d.y, tied = loose.length ? endPatches(shiftEnds(loose, d.x, d.y)) : [];
      reset();
      if (copying && moved) dropCopy(s, units, d, target);
      else if (moved) s.commit([...boxPatches(s.model, boxes), ...tied, ...parentPatches(s, units, target)], '移動');
      s.flushSelect();
    },
    cancel() { reset(); s.flushSelect(); }
  };
}
function dropCopy(s, units, d, target) {
  const r = unpack(s.model, pack(s.model, units, [...s.edgeSel]), { dx: d.x, dy: d.y, newId });
  if (target !== undefined) for (const p of r.patches) if (r.ids.includes(p.id)) p.value.parentId = target;
  s.commit(r.patches, '複製');
  s.select(r.ids, { edges: r.edgeIds });
}

// ——— 縮放 ———
export function resize(s, ev0, name) {
  const units = s.movable();
  if (!units.length) return pan(s, ev0);
  return units.length > 1 || s.model.get(units[0]).type === 'group' ? resizeMany(s, ev0, name, units) : resizeOne(s, ev0, name, units[0]);
}

// 想要的寬高 → 手把該在的位置（對邊或中心不動）
function gripFor(from, name, w, h, center) {
  const [hx, hy] = HANDLES[name], at = (dir, size, want) => (!dir ? size / 2 : center ? size / 2 + (dir * want) / 2 : dir > 0 ? want : size - want);
  return fromLocal(from, { x: at(hx, from.w, w), y: at(hy, from.h, h) });
}
export function snapGrip(s, from, name, p, opts, near) {
  const [hx, hy] = HANDLES[name], b = resizeBox(from, name, p, opts), { tol, lines, grid } = snapOptions(s), r = snapResize(near(b), b, hx, hy, { tol, lines, grid });
  let box = b;
  if (!opts.ratio) box = resizeBox(from, name, { x: p.x + (r.dx || 0), y: p.y + (r.dy || 0) }, opts);
  else {
    // 鎖比例時只顧得了一個方向：挑比較近的那條線
    const useX = r.dx !== null && (r.dy === null || Math.abs(r.dx) <= Math.abs(r.dy)), side = useX ? r.dx : r.dy;
    if (side === null) return { box, guides: [] };
    const twice = opts.fromCenter ? 2 : 1, k = useX ? (b.w + hx * side * twice) / from.w : (b.h + hy * side * twice) / from.h;
    if (k > 0) box = resizeBox(from, name, gripFor(from, name, from.w * k, from.h * k, opts.fromCenter), opts);
  }
  return { box, guides: r.guides(box) };
}

function resizeOne(s, ev0, name, id) {
  const node = s.model.get(id), type = s.typeOf(node), from = plain(s.model.box(id)), [hx, hy] = HANDLES[name];
  // 文字：拉角是整個放大縮小，拉左右是改寬度重新換行
  const flow = type.resize === 'x', zooming = flow && !!hx && !!hy, g = handlePoint(from, name), off = { x: g.x - ev0.p.x, y: g.y - ev0.p.y }, near = snapper(s, new Set(s.model.expand([id])));
  const limits = { minW: Math.min(type.minW, from.w), minH: flow ? 1 : Math.min(type.minH, from.h), maxW: type.maxW, maxH: type.maxH };
  let box = from;
  s.startLive([id]);
  return {
    kind: 'resize', auto: true, cursor: handleCursor(name, from.rot),
    move(ev) {
      const p = { x: ev.p.x + off.x, y: ev.p.y + off.y }, opts = { ...limits, ratio: zooming || ev.shift !== !!type.ratio, fromCenter: ev.alt };
      const got = ev.mod || from.rot ? { box: resizeBox(from, name, p, opts), guides: [] } : snapGrip(s, from, name, p, opts, near);
      box = got.box; s.guides = got.guides;
      if (zooming) box.k = box.w / from.w;
      else if (flow) { s.preview(new Map([[id, { ...box, wrap: true }]])); box = { ...sizeFromTop(box, box.w, s.stage.textSize(id)?.h || box.h), wrap: true }; }
      s.preview(new Map([[id, box]]));
      s.badge = `${px(box.w)} × ${px(box.h)}`;
    },
    up() {
      const patches = scalePatches(s, new Map([[id, box]]));
      s.endLive(); s.commit(patches, '調整大小'); s.flushSelect();
    },
    cancel() { s.endLive(); }
  };
}

function resizeMany(s, ev0, name, units) {
  const items = s.model.expand(units).map((id) => { const type = s.typeOf(s.model.get(id)); return { id, type, box: plain(s.model.box(id)), fixed: type.resize === 'none', minW: type.minW, minH: type.minH }; });
  const from = { ...s.selectionBox(), rot: 0 }, tied = needsRatio(items.map((i) => i.box)) || items.some((i) => i.type.ratio || i.type.textLike), limits = groupLimits(items, from), near = snapper(s, new Set(items.map((i) => i.id)));
  const g = handlePoint(from, name), off = { x: g.x - ev0.p.x, y: g.y - ev0.p.y };
  let boxes = new Map();
  s.startLive(items.map((i) => i.id));
  return {
    kind: 'resize', auto: true, cursor: handleCursor(name),
    move(ev) {
      const p = { x: ev.p.x + off.x, y: ev.p.y + off.y }, ratio = tied || ev.shift, opts = { ...limits, ratio, fromCenter: ev.alt }, got = ev.mod ? { box: resizeBox(from, name, p, opts), guides: [] } : snapGrip(s, from, name, p, opts, near);
      s.guides = got.guides;
      boxes = scaleBoxes(items, from, got.box);
      if (ratio) for (const i of items) if (!i.fixed) boxes.get(i.id).k = got.box.w / from.w;
      s.preview(boxes);
      s.badge = `${px(got.box.w)} × ${px(got.box.h)}`;
    },
    up() { const patches = scalePatches(s, boxes); s.endLive(); s.commit(patches, '調整大小'); s.flushSelect(); },
    cancel() { s.endLive(); }
  };
}

/** 新的框 → patches，連同要跟著變的欄位（字級、自動寬度）。文字的高度以真正排出來的為準 */
export function scalePatches(s, boxes) {
  const extra = new Map(), fixed = new Map();
  for (const [id, b] of boxes) {
    const node = s.model.get(id), type = s.typeOf(node), value = {};
    if (b.k && Math.abs(b.k - 1) > 1e-4) Object.assign(value, type.scale?.(node, b.k));
    if (b.wrap && node.data.autoW) value['data.autoW'] = null;
    const h = type.textLike && b.k ? s.stage.textSize(id)?.h : 0;
    fixed.set(id, h ? sizeFromTop(b, b.w, h) : b);
    if (Object.keys(value).length) extra.set(id, value);
  }
  const patches = boxPatches(s.model, fixed);
  for (const [id, value] of extra) { const p = patches.find((q) => q.id === id); if (p) Object.assign(p.value, value); else patches.push({ op: 'set', kind: 'node', id, value }); }
  return patches;
}

// ——— 旋轉 ———
export function rotate(s, ev0) {
  const units = s.movable(), items = s.model.expand(units).map((id) => ({ id, box: plain(s.model.box(id)) })), frame = s.selectionBox(), pivot = centerOf(frame), start = angleFrom(pivot, ev0.p), rot0 = items.length === 1 ? items[0].box.rot : 0;
  let boxes = new Map();
  s.startLive(items.map((i) => i.id));
  return {
    kind: 'rotate', cursor: 'grabbing',
    move(ev) {
      const now = snapAngle(rot0 + angleFrom(pivot, ev.p) - start, { step: ev.shift ? 15 : 0, magnet: ev.mod ? 0 : 3 });
      boxes = rotateBoxes(items, pivot, now - rot0);
      if (items.length > 1) s.selBox = { ...frame, rot: now };
      s.preview(boxes);
      s.badge = `${px(now)}°`;
    },
    up() { s.endLive(); s.commit(boxPatches(s.model, boxes), '旋轉'); s.flushSelect(); },
    cancel() { s.endLive(); }
  };
}

// ——— 框選與套索 ———
const worldInk = (s, node) => inkPoints(node).map((p) => fromLocal(node, p));

function inMarquee(s, id, area, mode) {
  const node = s.model.get(id), type = s.typeOf(node);
  if (s.model.isHidden(id) || s.model.isLocked(id)) return false;
  // 群組要看整組，不能只框到一個成員就把整組拉進來
  const unit = s.model.unitOf(id, s.scopeFor(id)), box = s.model.box(unit);
  if (mode === 'contain' || s.isContainer(node)) return marqueeHits(box, area, 'contain');
  if (type.ink) return polylineHitsBox(worldInk(s, node), area);
  // 整個框選範圍都落在沒填色的大框裡面：要選的是裡面的東西，不是外面那個框
  if (type.hollow?.(node) && containsBox(inflate(aabb(node), -2 / s.cam.zoom), area)) return false;
  return marqueeHits(node, area, 'touch');
}
export function marqueeItems(s, area, mode) {
  const nodes = s.model.index.query(area).filter((id) => inMarquee(s, id, area, mode));
  const edges = s.wires.inArea(area).filter((id) => { const r = s.wires.route(id); return !s.model.edge(id).hidden && (mode === 'contain' ? containsBox(area, r.box) : polylineHitsBox(r.poly, area)); });
  return { nodes, edges };
}

export function marquee(s, ev0) {
  const a = ev0.p, add = ev0.shift || ev0.mod || s.tool.name === 'marquee', before = { nodes: [...s.sel], edges: [...s.edgeSel] }, base = add ? before : { nodes: [], edges: [] };
  return {
    kind: 'marquee', auto: true, cursor: 'crosshair',
    move(ev) {
      const b = ev.p, area = boxFrom(a, b), mode = b.x < a.x ? 'touch' : 'contain', got = marqueeItems(s, area, mode);
      s.marquee = { ...area, mode };
      s.select([...base.nodes, ...got.nodes], { edges: [...base.edges, ...got.edges], quiet: true });
    },
    up() { s.marquee = null; s.flushSelect(); },
    cancel() { s.marquee = null; s.select(before.nodes, { edges: before.edges, quiet: true }); s.flushSelect(); }
  };
}

export function lassoItems(s, poly) {
  const area = unionBoxes(poly.map((p) => ({ x: p.x, y: p.y, w: 0, h: 0 }))), nodes = [], edges = [];
  for (const id of s.model.index.query(area)) {
    const n = s.model.get(id);
    if (s.model.isHidden(id) || s.model.isLocked(id)) continue;
    const share = s.isContainer(n) ? 0.99 : 0.55;
    if (s.typeOf(n).ink ? lassoStroke(poly, worldInk(s, n)) : lassoBox(poly, (l) => fromLocal(n, l), n.w, n.h, share)) nodes.push(id);
  }
  for (const id of s.wires.inArea(area)) { const r = s.wires.route(id); if (r.poly.filter((p) => inPolygon(p, poly)).length > r.poly.length * 0.6) edges.push(id); }
  return { nodes, edges };
}
export function lasso(s, ev0) {
  const pts = [ev0.p], add = ev0.shift || ev0.mod;
  return {
    kind: 'lasso', cursor: 'crosshair',
    sample(ev) { const p = ev.p; if (dist(p, pts[pts.length - 1]) > 2.5 / s.cam.zoom) pts.push(p); },
    move() { s.lasso = pts; },
    up() {
      s.lasso = null;
      const got = pts.length > 3 ? lassoItems(s, pts) : { nodes: [], edges: [] };
      s.select(got.nodes, { edges: got.edges, add });
      // 圈好之後通常是要搬動它，手上的工具換回選取
      if (!s.tool.keep && (got.nodes.length || got.edges.length)) s.setTool('select');
    },
    cancel() { s.lasso = null; }
  };
}
