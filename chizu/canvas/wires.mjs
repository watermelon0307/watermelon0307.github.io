// 連線的快取與索引：路線只在需要時算、算過就記住；節點動了才作廢碰到的那幾條。
import { SpatialIndex } from './spatial.mjs';
import { aabb, inflate, unionBoxes, inBox, overlaps, polylineDist } from './geom.mjs';
import { routeEdge, labelBox } from './edges.mjs';

export class Wires {
  constructor(s) { this.s = s; this.reset(); }

  reset() {
    this.index = new SpatialIndex(); this.routes = new Map();
    for (const e of this.s.model.edges.values()) this.place(e);
  }

  // 還沒算路線前先用兩端節點圈一個夠大的範圍，載入兩千條線時不必全部算完才看得到畫面
  place(edge) {
    const { model } = this.s, boxes = [];
    for (const end of [edge.from, edge.to]) { const b = end.node ? model.restBox(end.node) : { x: end.x, y: end.y, w: 0, h: 0 }; if (b) boxes.push(aabb(b)); }
    const u = boxes.length === 2 && unionBoxes(boxes);
    if (!u) { this.index.delete(edge.id); return; }
    this.index.set(edge.id, inflate(u, 40 + Math.min(200, Math.hypot(u.w, u.h) * 0.35)));
  }

  // 一次操作之後：動到的連線、以及被搬動的節點擋到（或讓開）的轉折線都要重算
  touch(patches) {
    const { model } = this.s, edges = new Set(), areas = [];
    for (const p of patches) {
      if (p.kind === 'edge') { edges.add(p.id); continue; }
      for (const e of model.edgesOf(p.id)) edges.add(e);
      const now = model.get(p.id), was = p.op === 'del' ? p.prev : { ...now, ...(p.prev || {}) };
      if (p.op !== 'set' || ['x', 'y', 'w', 'h', 'rot', 'hidden', 'type'].some((k) => k in p.value)) for (const b of [now, was]) if (b && b.type !== 'group') areas.push(aabb(b));
      if (p.op === 'set' && ('hidden' in p.value || 'data.ports' in p.value)) for (const id of model.expand([p.id])) for (const e of model.edgesOf(id)) edges.add(e);
    }
    for (const id of edges) { this.routes.delete(id); const e = model.edge(id); if (e) this.place(e); else this.index.delete(id); }
    // 一次動了幾百個就全部重算，逐塊去找反而慢
    if (areas.length > 200) this.routes.clear();
    else for (const a of areas) for (const id of this.index.query(inflate(a, 24))) if (model.edge(id)?.kind === 'elbow') this.routes.delete(id);
  }

  // 不是 live 的路線會存起來重複用，所以一定要照真正的位置算，不能混進拖到一半的
  around(live) {
    const { s } = this;
    return {
      info: (id) => s.infoOf(id, !live),
      others: (area, edge) => {
        const skip = new Set([edge.from.node, edge.to.node]), out = [];
        for (const id of s.model.index.query(area)) {
          const n = s.model.get(id);
          if (skip.has(id) || (live && s.moving.has(id)) || s.model.isHidden(id) || !s.isObstacle(n)) continue;
          out.push(aabb(n));
        }
        return out;
      }
    };
  }

  route(id, { live = false } = {}) {
    const edge = this.s.model.edge(id), ends = live && this.s.liveEnds?.get(id);
    if (!edge) return null;
    if (!live && this.routes.has(id)) return this.routes.get(id);
    let r = null;
    try { r = routeEdge(ends ? { ...edge, ...ends } : edge, this.around(live)); } catch { r = null; }
    if (live) return r;
    this.routes.set(id, r);
    if (r && !inside(r.box, this.index.items.get(id))) this.index.set(id, inflate(r.box, 4));
    return r;
  }

  // 固定在節點上的線畫在節點底下；有自由端點的箭頭多半是在圖上做標記，要蓋在上面
  isOver(edge) { return edge.over ?? !(edge.from.node && edge.to.node); }

  // 兩個節點靠得很近時，線中間的字會被蓋掉一半：這種字改放到節點上面。給 p 就再看有沒有點在字上
  labelRaised(edge, route = this.route(edge.id), p = null) {
    if (!edge.label || !route) return false;
    const box = labelBox(route, edge); if (p && !inBox(p, box)) return false;
    return [edge.from.node, edge.to.node].some((id) => { const n = id && this.s.model.get(id); return n && !this.s.isContainer(n) && overlaps(box, aabb(this.s.model.box(id))); });
  }

  at(p, tol) {
    let best = null, low = Infinity;
    for (const id of this.index.query({ x: p.x - tol, y: p.y - tol, w: tol * 2, h: tol * 2 })) {
      const r = this.route(id), edge = this.s.model.edge(id);
      if (!r || edge.hidden) continue;
      if (edge.label && inBox(p, labelBox(r, edge))) return edge;
      // 幾條線靠在一起時選最近的那條
      const d = inBox(p, r.box, tol) ? polylineDist(p, r.poly) : Infinity;
      if (d <= tol && d < low) { low = d; best = edge; }
    }
    return best;
  }

  inArea(area) { return this.index.query(area).filter((id) => { const r = this.route(id); return r && overlaps(r.box, area); }); }
}
const inside = (b, o) => !!o && b.x >= o.x && b.y >= o.y && b.x + b.w <= o.x + o.w && b.y + b.h <= o.y + o.h;
