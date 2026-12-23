// 拉連線、改接、標籤。從節點邊上的小圓點（或接點）拉出去：放在節點上就接起來，放在空白處問使用端要接什麼。
import { dist, inBox, inflate, aabb, polylineNearest, round2 } from './geom.mjs';
import { anchorAt, dropEnd, routeEdge, labelPoint, labelBox } from './edges.mjs';
import { newId } from './model.mjs';

const REACH = { mouse: 16, pen: 18, touch: 30 };         // 離節點多近就算要接上去（畫面像素）
const OUT = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
const OPPOSITE = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };

export class Links {
  constructor(s) { this.s = s; this.pending = null; }

  // ——— 規則 ———
  portKind(end) { return end.node && end.port ? this.s.portsOf(this.s.model.get(end.node))?.find((p) => p.id === end.port)?.kind || null : null; }
  /** 整理方向：從「輸入」接點往回拉到別人的「輸出」，存成輸出 → 輸入 */
  orient(from, to) { return this.portKind(from) === 'in' && this.portKind(to) !== 'in' ? { from: to, to: from } : { from, to }; }
  /** 可以接就回 null，不行就回一句原因 */
  refuse(from, to, edgeId = null) {
    const { s } = this;
    for (const end of [from, to]) if (end.node) { const n = s.model.get(end.node); if (!n) return '節點不見了'; if (!s.typeOf(n).connect) return '這種節點不能連線'; }
    if (from.node && from.node === to.node && !s.opts.loops) return '不能接回自己';
    const kinds = [this.portKind(from), this.portKind(to)];
    if (kinds[0] && kinds[0] === kinds[1]) return kinds[0] === 'in' ? '兩個都是輸入，接不起來' : '兩個都是輸出，接不起來';
    const pair = this.orient(from, to), own = s.opts.canConnect ? s.call('canConnect', { ...pair, edge: edgeId && s.model.edge(edgeId) }) : true;
    return own === false ? '這兩個不能接' : typeof own === 'string' && own ? own : null;
  }
  twin(from, to, skip) {
    const key = (e) => `${e.node || e.x + ',' + e.y}|${e.port || ''}`;
    if (!from.node || !to.node) return null;
    for (const id of this.s.model.edgesOf(from.node)) { const e = this.s.model.edge(id); if (id !== skip && key(e.from) === key(from) && key(e.to) === key(to)) return id; }
    return null;
  }

  // 游標附近可以接的節點：剛好在上面的優先，沒有就找邊緣附近最近的
  target(ev, fixed, edgeId) {
    const { s } = this, p = ev.p, reach = (REACH[ev.type] || REACH.mouse) / s.cam.zoom, hit = s.pick(p, { edges: false, pointer: ev.type });
    let node = hit && hit.part !== 'body' ? hit.node : null;
    if (!node) {
      let low = Infinity;
      for (const id of s.model.index.query({ x: p.x - reach, y: p.y - reach, w: reach * 2, h: reach * 2 })) {
        const n = s.model.get(id), b = aabb(n);
        if (s.model.isHidden(id) || s.isContainer(n) || !s.typeOf(n).connect || !inBox(p, inflate(b, reach))) continue;
        const d = Math.max(b.x - p.x, p.x - b.x - b.w, b.y - p.y, p.y - b.y - b.h);
        if (d < low) { low = d; node = n; }
      }
    }
    if (!node || !s.typeOf(node).connect) return null;
    const info = s.infoOf(node.id), want = this.portKind(fixed), open = info.ports?.filter((q) => !want || !q.kind || q.kind !== want), end = dropEnd(node.id, open ? { ...info, ports: open } : info, p, { reach: reach * 1.6 });
    return { id: node.id, end, why: open && !open.length ? '沒有可以接的位置' : this.refuse(fixed, end, edgeId) };
  }

  // ——— 拉線 ———
  /** 從 end 拉一條新的線。side：從哪一邊的圓點拉出來（點一下圓點時，新節點要放在那一邊） */
  press(ev0, end, side) {
    return {
      tap: () => (side ? this.quickAdd(end, side, ev0) : this.s.select([this.s.model.unitOf(end.node)])),
      drag: () => this.drag(ev0, end),
      hold: null
    };
  }
  drag(ev0, fixed, { edgeId = null, which = 'to' } = {}) {
    const { s } = this, base = edgeId ? s.model.edge(edgeId) : { id: 'new', kind: 'curve', arrow: 'end', label: '', ...s.opts.edgeDefaults, ...this.toolStyle() }, other = which === 'to' ? 'from' : 'to';
    let spot = null;
    const show = (ev) => {
      spot = this.target(ev, fixed, edgeId);
      const p = ev.p, loose = spot && !spot.why ? spot.end : { x: p.x, y: p.y };
      s.link = { edge: { ...base, [other]: fixed, [which]: loose }, id: edgeId, target: spot?.id || null, bad: spot?.why || null };
      s.badge = spot?.why || null;
    };
    if (edgeId) { s.liveEdges = new Set([edgeId]); s.stage.dirty(); }
    const clean = () => { s.badge = null; s.liveEdges = new Set(); s.link = null; s.stage.dirty(); };
    return {
      kind: 'link', auto: true, cursor: 'crosshair',
      move: show,
      up: (ev) => {
        show(ev); clean();
        const p = { x: round2(ev.p.x), y: round2(ev.p.y) }, far = dist(ev, ev0) > 12;
        if (spot && !spot.why) return edgeId ? this.reconnect(edgeId, which, spot.end) : this.add(fixed, spot.end);
        if (spot) { s.say(spot.why); return; }
        if (!edgeId) { if (far) this.offer(fixed, p, ev); } else if (s.opts.freeEdges) this.reconnect(edgeId, which, p);
      },
      cancel: clean
    };
  }
  toolStyle() { const { kind, arrow, color, dash, width, headStart, headEnd } = this.s.tool.edge || {}, out = { kind, arrow, color, dash, width, headStart, headEnd }; for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k]; return out; }

  add(a, b, extra = {}, label = '連線') {
    const { s } = this, { from, to } = this.orient(a, b), same = this.twin(from, to);
    if (same) { s.select([], { edges: [same] }); return same; }
    const id = newId('e'), value = { kind: 'curve', arrow: 'end', ...s.opts.edgeDefaults, ...this.toolStyle(), ...extra, id, from, to };
    s.commit([{ op: 'add', kind: 'edge', id, value }], label);
    s.select([], { edges: [id] });
    // 剛接好的線先不亮兩端的把手：通常會接著從同一個點再拉一條，把手會擋在那裡
    s.freshEdge = id;
    s.toolDone();
    return id;
  }
  reconnect(id, which, end) {
    const { s } = this, e = s.model.edge(id), next = { ...e, [which]: end }, pair = this.orient(next.from, next.to);
    if (JSON.stringify(pair.from) !== JSON.stringify(e.from) || JSON.stringify(pair.to) !== JSON.stringify(e.to)) s.commit([{ op: 'set', kind: 'edge', id, value: pair }], '改接連線');
    s.select([], { edges: [id] });
  }

  /** 線拉到空白處：交給使用端決定。它可以回傳
   *   節點 id 或 { node, port } → 接上去　｜　{ add:{ type, w, h, data… } } → 引擎在放手的位置新增並接上，算同一次操作
   *   Promise 也行（跳選單讓人挑）：等的時候線先留在畫面上　｜　什麼都不回 → 收掉 */
  async offer(from, p, ev, side = null) {
    const { s } = this;
    if (!s.opts.onLinkDrop) { if (s.opts.freeEdges && !side) this.add(from, p); return; }
    const mine = this.pending = { edge: { id: 'new', kind: 'curve', arrow: 'end', label: '', ...s.opts.edgeDefaults, ...this.toolStyle(), from, to: p } };
    s.link = { edge: mine.edge, target: null, bad: null };
    s.invalidate();
    let got = s.call('onLinkDrop', { from, x: p.x, y: p.y, side, clientX: ev?.clientX, clientY: ev?.clientY });
    if (got && typeof got.then === 'function') { try { got = await got; } catch (e) { console.error(e); got = null; } }
    if (this.pending !== mine) return;
    this.dropPending();
    if (s.dead || !got) return;
    if (got.add) return this.addNode(from, p, got.add, side, got.edge);
    const end = typeof got === 'string' ? { node: got } : got.node ? got : null;
    if (end && s.model.get(end.node) && !this.refuse(from, end)) this.add(from, end, got.edge);
  }
  dropPending() { if (!this.pending) return false; this.pending = null; this.s.link = null; this.s.invalidate(); return true; }

  // 新節點擺在線頭的位置：面向來源的那一邊對齊放手的點
  addNode(from, p, raw, side, extra = {}) {
    const { s } = this, info = s.infoOf(from.node), node = s.shaped(raw), c = info ? { x: info.box.x + info.box.w / 2, y: info.box.y + info.box.h / 2 } : p, dx = p.x - c.x, dy = p.y - c.y;
    const way = side || (Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'top' : 'bottom'), [ox, oy] = OUT[way], id = newId('n'), eid = newId('e');
    const value = { ...node, id, x: round2(p.x - node.w / 2 + (ox * node.w) / 2), y: round2(p.y - node.h / 2 + (oy * node.h) / 2), z: s.model.topZ() + 1, parentId: info ? s.model.parentOf(from.node) : null };
    const add = (end) => ({ op: 'add', kind: 'edge', id: eid, value: { kind: 'curve', arrow: 'end', ...s.opts.edgeDefaults, ...extra, id: eid, ...end } });
    const ports = s.portsFor(value), kind = this.portKind(from), port = ports?.find((q) => (kind ? q.kind && q.kind !== kind : q.kind !== 'out') && (q.side || 'right') === OPPOSITE[way]) || ports?.find((q) => !kind || q.kind !== kind);
    const end = { node: id, ...(port ? { port: port.id } : {}) }, flipped = kind === 'in';
    s.commit([{ op: 'add', kind: 'node', id, value }, add(flipped ? { from: end, to: from } : { from, to: end })], '新增' + s.typeOf(value).label);
    s.select([id]);
    if (raw.edit) s.startEdit(id);
    return id;
  }
  // 點一下圓點：在那一邊隔一段距離長出下一個節點
  quickAdd(end, side, ev) {
    const { s } = this, info = s.infoOf(end.node);
    if (!info) return;
    const a = anchorAt(info, side, 0.5, 90), at = s.cam.toScreen(a.x, a.y), r = s.input.rect;
    this.offer(end, { x: round2(a.x), y: round2(a.y) }, { clientX: r.left + at.x, clientY: r.top + at.y, type: ev.type }, side);
  }

  // 正在拉的線（還不在文件裡）怎麼走
  draw(link) { return routeEdge(link.edge, this.s.wires.around(true)); }

  // ——— 標籤 ———
  editLabel(id) {
    const { s } = this, edge = s.model.edge(id);
    if (!edge || s.locked) return false;
    this.endLabel(true);
    s.finishEdit(true);
    s.select([], { edges: [id] });
    const area = document.createElement('textarea'), box = document.createElement('div');
    box.className = 'cv-label-edit'; area.rows = 1; area.value = edge.label; area.setAttribute('aria-label', '連線上的文字'); area.placeholder = '輸入文字';
    box.append(area);
    s.labelEdit = id; this.label = { id, box, area };
    const grow = () => { box.dataset.text = (area.value || area.placeholder) + '\u200b'; };
    area.addEventListener('input', grow);
    area.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') { e.preventDefault(); this.endLabel(true); s.root.focus({ preventScroll: true }); }
      e.stopPropagation();
    });
    area.addEventListener('blur', () => this.endLabel(true));
    grow(); s.overlay.el.append(box); this.placeLabel();
    area.focus({ preventScroll: true }); area.select();
    s.stage.dirty(); s.invalidate();
    return true;
  }
  placeLabel() {
    if (!this.label) return;
    const { s } = this, edge = s.model.edge(this.label.id), route = edge && s.wires.route(edge.id);
    if (!route) return this.endLabel(false);
    const p = labelPoint(route, edge), at = s.cam.toScreen(p.x, p.y);
    this.label.box.style.transform = `translate(${at.x}px,${at.y}px) translate(-50%,-50%)`;
  }
  endLabel(save) {
    const l = this.label;
    if (!l) return;
    this.label = null; this.s.labelEdit = null;
    const value = l.area.value.trim(), edge = this.s.model.edge(l.id);
    l.box.remove();
    if (save && edge && value !== edge.label) this.s.commit([{ op: 'set', kind: 'edge', id: l.id, value: { label: value } }], '連線文字');
    this.s.stage.dirty(); this.s.invalidate();
  }
  // 標籤沿著線滑動
  slide(id) {
    const { s } = this, edge = s.model.edge(id), route = s.wires.route(id), was = edge.labelAt;
    let t = was ?? 0.5;
    return {
      kind: 'label', cursor: 'grabbing',
      move(ev) { t = round2(polylineNearest(ev.p, route.poly).t); if (Math.abs(t - 0.5) < 0.04) t = 0.5; s.labelAt = { id, t }; s.stage.dirty(); },
      up() { s.labelAt = null; s.stage.dirty(); s.commit([{ op: 'set', kind: 'edge', id, value: { labelAt: t === 0.5 ? null : t } }], '移動連線文字'); },
      cancel() { s.labelAt = null; s.stage.dirty(); }
    };
  }
  onLabel(id, p) {
    const { s } = this, edge = s.model.edge(id), route = edge?.label && s.wires.route(id);
    if (!route) return false;
    return inBox(p, labelBox(route, edge));
  }
}
