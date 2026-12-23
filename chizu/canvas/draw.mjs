// 手繪與新增：筆、橡皮擦、文字、形狀（或任何節點）。都是「畫的時候畫在最上層，放手才變成文件裡的東西」。
import { BRUSHES, smoothInput, simplify, strokeOutline, outlinePath, inkFrom, inkPoints, inkRadius, inkLook, strokeTouched, cutStroke } from './ink.mjs';
import { recognize } from './recognize.mjs';
import { pathFrom } from './bezier.mjs';
import { shapeCommands, toPath } from './shapes.mjs';
import { inkOpacity } from './paint.mjs';
import { removePatches } from './ops.mjs';
import { resizeBox } from './select.mjs';
import { snapper, snapOptions } from './moves.mjs';
import { snapResize } from './snap.mjs';
import { stickyFill } from './nodes.mjs';
import { newId } from './model.mjs';
import { dist, boxFrom, inflate, toLocal, fromLocal, inBox, containsBox, aabb, round2 } from './geom.mjs';

const STILL = 420;               // 畫完停住這麼久，就修成標準形狀
const JITTER = 5;                // 停住時手的抖動（畫面像素）

// ——— 筆 ———
export const brushOf = (tool) => (BRUSHES[tool.brush] ? tool.brush : 'pen');

export function pen(s, ev0) {
  const { tool } = s, name = brushOf(tool), brush = BRUSHES[name];
  // 預設筆的粗細看畫面：縮小時照樣畫得出看得見的線。要固定用紙張尺寸就設 scale:'world'
  const size = (tool.size || brush.size) / (tool.scale === 'world' ? 1 : s.cam.zoom), color = tool.color || (name === 'highlighter' ? 'cheese' : 'ink'), look = { size, thinning: brush.thinning, taper: name === 'pen' ? size * 1.2 : 0 };
  const raw = [], parent = s.containerAt(ev0.p);
  let real = false, fixed = null, timer = 0, rest = ev0;
  const line = () => smoothInput(raw, { size, streamline: tool.streamline ?? 0.5, simulate: !real });
  const settle = () => { if (name === 'highlighter' || raw.length > 5) fixed = fixShape(raw, name); if (fixed) { globalThis.navigator?.vibrate?.(8); s.invalidate(); } };
  const push = (ev) => {
    const p = ev.p, last = raw[raw.length - 1];
    // 有些裝置一直回報 0.5 或 0，那不是真的筆壓
    if (ev.type === 'pen' && ev.pressure > 0 && ev.pressure !== 0.5) real = true;
    if (!last || dist(p, last) > 0.15 / s.cam.zoom) raw.push({ x: p.x, y: p.y, p: ev.pressure || 0.5 });
    if (tool.fix === false || fixed || dist(ev, rest) <= JITTER) return;
    rest = ev; clearTimeout(timer); timer = setTimeout(settle, STILL);
  };
  push(ev0);
  s.livePaint = (ctx) => {
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = s.theme.color(color, 'var(--ink)');
    ctx.globalAlpha = tool.opacity ?? brush.opacity;
    if (fixed) strokeFixed(ctx, fixed, size); else ctx.fill(new Path2D(outlinePath(strokeOutline(line(), look))));
    ctx.restore();
  };
  const finish = () => { clearTimeout(timer); s.livePaint = null; };
  return {
    kind: 'draw', cursor: 'crosshair', sample: push, move() {},
    up() {
      finish();
      const got = fixed || (tool.fix === true ? fixShape(raw, name) : null), style = { size, color, opacity: tool.opacity, brush: name, parent };
      if (got) return addFixed(s, got, style);
      addStroke(s, simplify(line(), 0.28 / s.cam.zoom), style);
    },
    cancel: finish
  };
}
function addStroke(s, pts, { parent, ...style }) {
  const id = newId('k'), node = inkFrom(pts, style);
  s.commit([{ op: 'add', kind: 'node', id, value: { ...node, id, z: s.model.topZ() + 1, parentId: keepParent(s, parent, node) } }], style.brush === 'highlighter' ? '畫重點' : '手繪');
}
// 筆畫整個在外框裡才算外框的東西，只碰到一角的不算
const keepParent = (s, parent, node) => (parent && containsBox(s.model.box(parent), aabb(node)) ? parent : null);

// 螢光筆只修成直線：畫重點不會想變成方塊
function fixShape(raw, brush) {
  const got = recognize(raw);
  return !got || (brush === 'highlighter' && got.kind !== 'line') ? null : got;
}
function strokeFixed(ctx, got, size) {
  ctx.lineWidth = size * 0.8; ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  if (got.kind !== 'shape') { ctx.moveTo(got.from.x, got.from.y); ctx.lineTo(got.to.x, got.to.y); ctx.stroke(); return; }
  if (got.points) { got.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke(); return; }
  const { x, y, w, h, rot } = got.box;
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate((rot * Math.PI) / 180); ctx.translate(-w / 2, -h / 2);
  ctx.stroke(new Path2D(toPath(shapeCommands(got.shape, w, h).outline)));
}
function addFixed(s, got, { size, color, opacity, brush, parent }) {
  if (brush === 'highlighter') return addStroke(s, [{ ...got.from, p: 0.5 }, { ...got.to, p: 0.5 }], { size, color, opacity, brush, parent });
  const width = round2(size * 0.8);
  if (got.kind !== 'shape') return addDrawnLine(s, got, { color, width });
  const id = newId('n'), style = { stroke: color, strokeWidth: width, fill: 'none', ...(opacity ? { opacity } : {}) };
  const made = got.points ? (({ box, data }) => ({ type: 'path', ...box, data }))(pathFrom(got.points, true)) : { type: 'shape', ...got.box, data: { shape: got.shape, text: '' } };
  s.commit([{ op: 'add', kind: 'node', id, value: { ...made, id, style, z: s.model.topZ() + 1, parentId: keepParent(s, parent, made) } }], '手繪形狀');
}
// 手畫的直線、箭頭：頭尾靠近節點就接上去，變成真的連線
function addDrawnLine(s, got, { color, width }) {
  const reach = 16 / s.cam.zoom, near = (p) => {
    for (const id of s.model.index.query(inflate({ x: p.x, y: p.y, w: 0, h: 0 }, reach))) { const n = s.model.get(id); if (!s.isContainer(n) && !s.model.isHidden(id) && s.typeOf(n).connect && inBox(p, inflate(aabb(n), reach))) return { node: id }; }
    return p;
  };
  const from = near(got.from), to = near(got.to), id = newId('e');
  if (from.node && from.node === to.node) return addStroke(s, [{ ...got.from, p: 0.5 }, { ...got.to, p: 0.5 }], { size: width, color, brush: 'pen', parent: null });
  s.commit([{ op: 'add', kind: 'edge', id, value: { id, from, to, kind: 'straight', arrow: got.kind === 'arrow' ? 'end' : 'none', color, width } }], got.kind === 'arrow' ? '手繪箭頭' : '手繪直線');
}

/** 已經畫好的筆畫事後修正成形狀。回傳認出幾筆 */
export function fixInk(s, ids) {
  let done = 0;
  const patches = [];
  for (const id of ids) {
    const n = s.model.get(id);
    if (!n || !s.typeOf(n).ink || s.model.isLocked(id)) continue;
    const got = recognize(inkPoints(n).map((p) => fromLocal(n, p)));
    if (!got) continue;
    const width = round2(inkRadius(n) * 1.6), nid = newId(got.kind === 'shape' ? 'n' : 'e'), stroke = n.style.color || 'ink';
    patches.push({ op: 'del', kind: 'node', id });
    if (got.kind !== 'shape') patches.push({ op: 'add', kind: 'edge', id: nid, value: { id: nid, from: got.from, to: got.to, kind: 'straight', arrow: got.kind === 'arrow' ? 'end' : 'none', color: stroke, width } });
    else {
      const made = got.points ? (({ box, data }) => ({ type: 'path', ...box, data }))(pathFrom(got.points, true)) : { type: 'shape', ...got.box, data: { shape: got.shape, text: '' } };
      patches.push({ op: 'add', kind: 'node', id: nid, value: { ...made, id: nid, z: n.z, parentId: n.parentId, groupId: n.groupId, style: { stroke, strokeWidth: width, fill: 'none' } } });
    }
    done++;
  }
  s.commit(patches, '修成標準形狀');
  s.say(done ? `修好 ${done} 個形狀` : '看不出是什麼形狀，沒有更動');
  return done;
}

// ——— 橡皮擦 ———
export function eraser(s, ev0) {
  const { tool } = s, r = (tool.size || 22) / 2 / s.cam.zoom, part = tool.mode === 'part', gone = new Set(), left = new Map();
  let last = null;
  const wipe = (n, a, b) => {
    if (!part) { if (strokeTouched(inkPoints(n), a, b, r + inkRadius(n))) gone.add(n.id); return; }
    let hit = false;
    const rest = (left.get(n.id) || [inkPoints(n)]).flatMap((st) => { const c = cutStroke(st, a, b, r + inkRadius(n), Math.max(1, inkRadius(n))); if (!c) return [st]; hit = true; return c; });
    if (hit) left.set(n.id, rest);
  };
  const sweep = (ev) => {
    const b = ev.p, a = last || b;
    last = b;
    for (const id of s.model.index.query(inflate(boxFrom(a, b), r))) {
      const n = s.model.get(id);
      if (s.typeOf(n).ink && !gone.has(id) && !s.model.isLocked(id) && !s.model.isHidden(id)) wipe(n, toLocal(n, a), toLocal(n, b));
    }
    if (gone.size + left.size !== s.hiddenInk.size) s.hideInk([...gone, ...left.keys()]);
  };
  s.livePaint = (ctx) => {
    for (const [id, strokes] of left) {
      const n = s.model.get(id), look = inkLook(n);
      ctx.save();
      ctx.translate(n.x + n.w / 2, n.y + n.h / 2); ctx.rotate(((n.rot || 0) * Math.PI) / 180); ctx.translate(-n.w / 2, -n.h / 2);
      ctx.fillStyle = s.theme.color(n.style.color, 'var(--ink)'); ctx.globalAlpha = inkOpacity(n);
      for (const st of strokes) ctx.fill(new Path2D(outlinePath(strokeOutline(st, look))));
      ctx.restore();
    }
  };
  const finish = () => { s.livePaint = null; s.hideInk([]); };
  sweep(ev0);
  return {
    kind: 'erase', cursor: 'none', sample: sweep, move() {},
    up() {
      const patches = removePatches(s.model, [...gone, ...left.keys()]);
      for (const [id, strokes] of left) for (const st of strokes) patches.push(leftover(s.model.get(id), st));
      finish();
      s.commit(patches, '擦掉筆畫');
    },
    cancel: finish
  };
}
function leftover(n, st) {
  const id = newId('k'), pts = st.map((p) => ({ ...fromLocal(n, p), p: p.p }));
  return { op: 'add', kind: 'node', id, value: { ...inkFrom(pts, { brush: n.data.brush, size: inkRadius(n) * 2, color: n.style.color, opacity: n.style.opacity }), id, z: n.z, parentId: n.parentId, groupId: n.groupId } };
}

// ——— 新增節點 ———
// 縮得很小時照 100% 的尺寸新增會小到看不見，所以依畫面放大
export const comfy = (s) => Math.max(1, 1 / s.cam.zoom);

export function textPress(s, ev0) {
  const hit = s.pick(ev0.p, { pointer: ev0.type, edges: false }), k = comfy(s), size = Math.round((s.tool.size || 16) * k), style = { fontSize: size, ...(s.tool.color ? { color: s.tool.color } : {}), ...s.tool.style };
  const start = (p, w) => s.addNodes([{ type: 'text', x: p.x, y: p.y, w: w || size * 2, h: size * 1.4, style, data: { text: '', ...(w ? {} : { autoW: true }) } }], { edit: true });
  return {
    // 點在有文字的節點上，是要改那個節點的字，不是在上面疊一個新的
    // （先換回選取工具再開始編輯：換工具會結束編輯）
    tap: (ev) => { const old = hit && s.typeOf(hit.node).editable && hit.part !== 'body' && !s.model.isLocked(hit.node.id) ? hit.node.id : null; s.toolDone(); if (old) s.startEdit(old); else start({ x: ev.p.x, y: ev.p.y - size * 0.7 }); },
    drag: () => boxDrag(s, ev0, { ghost: true, done: (b) => { s.toolDone(); start({ x: b.x, y: b.y }, Math.max(b.w, size * 2)); } })
  };
}

export function shapePress(s, ev0) {
  const raw = s.shaped(s.tool.node || { type: 'shape', data: { shape: s.tool.shape || 'rect', text: '' }, style: s.tool.style || {} }), k = comfy(s), edit = s.tool.edit ?? !!raw.edit;
  const put = (b) => { s.toolDone(); s.addNodes([{ ...raw, ...b }], { edit, adopt: true }); };
  return {
    tap: (ev) => put({ x: ev.p.x - (raw.w * k) / 2, y: ev.p.y - (raw.h * k) / 2, w: raw.w * k, h: raw.h * k }),
    drag: () => boxDrag(s, ev0, { node: raw, done: put })
  };
}

/** 拉出一個框。Shift 正方、Alt 從中心、⌘／Ctrl 不吸附 */
function boxDrag(s, ev0, { node = null, ghost = false, done }) {
  const p0 = ev0.p, type = node && s.typeOf(node), near = snapper(s, new Set()), seed = { x: p0.x, y: p0.y, w: 0.001, h: 0.001, rot: 0 };
  let box = null;
  const paint = (ctx, cam) => box && paintDraft(ctx, s, cam, node && { ...node, ...box }, box, ghost);
  s.livePaint = paint;
  const finish = () => { s.livePaint = null; s.guides = []; s.badge = null; };
  return {
    kind: 'place', auto: true, cursor: 'crosshair',
    move(ev) {
      let p = ev.p;
      const name = (p.y < p0.y ? 'n' : 's') + (p.x < p0.x ? 'w' : 'e'), square = ev.shift || !!type?.ratio, b = boxFrom(p0, p), snap = snapOptions(s);
      const r = ev.mod || square ? null : snapResize(near(b), b, name[1] === 'w' ? -1 : 1, name[0] === 'n' ? -1 : 1, snap);
      if (r) p = { x: p.x + (r.dx || 0), y: p.y + (r.dy || 0) };
      const unit = type?.ratio ? { ...seed, h: (seed.w * node.h) / node.w } : seed;
      box = resizeBox(unit, name, p, { ratio: square, fromCenter: ev.alt, minW: 0.001, minH: 0.001 });
      s.guides = r ? r.guides(box) : [];
      s.badge = `${Math.round(box.w)} × ${Math.round(box.h)}`;
    },
    up() {
      finish();
      if (!box) return;
      const minW = type ? type.minW : 1, minH = type ? type.minH : 1;
      done({ x: box.x, y: box.y, w: Math.max(box.w, minW), h: Math.max(box.h, minH) });
    },
    cancel: finish
  };
}
function paintDraft(ctx, s, cam, node, box, ghost) {
  const line = 1.5 / cam.zoom, type = node && s.typeOf(node), sh = type?.shapeOf?.(node);
  ctx.save(); ctx.translate(box.x, box.y);
  const path = new Path2D(toPath(shapeCommands(sh?.shape || (node?.type === 'sticky' ? 'rect' : 'round'), box.w, box.h, sh?.opts).outline));
  const fill = node?.type === 'sticky' ? stickyFill(node) : sh ? node.style.fill || 'surface' : 'accent-soft';
  if (!ghost && fill !== 'none') { ctx.globalAlpha = sh || node?.type === 'sticky' ? 1 : 0.4; ctx.fillStyle = s.theme.color(fill, 'var(--surface)') || 'transparent'; ctx.fill(path); ctx.globalAlpha = 1; }
  ctx.strokeStyle = s.theme.color(ghost || !sh ? 'accent-2' : node.style.stroke, 'var(--ink-3)') || s.theme.color('var(--ink-3)'); ctx.lineWidth = line;
  ctx.stroke(path);
  ctx.restore();
}
