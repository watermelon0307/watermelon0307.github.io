// 每一種工具按下去要做什麼。回傳「按下」{ tap(ev, 連點次數), drag(按下時, 現在) → 手勢, hold(ev) }，或直接回傳手勢（一按就開始，例如筆）。
import { pan, move, resize, rotate, marquee, lasso } from './moves.mjs';
import { pen, eraser, textPress, shapePress } from './draw.mjs';
import { PathPen } from './modes.mjs';
import { dropEnd } from './edges.mjs';
import { HANDLES } from './select.mjs';
import { inflate, aabb, inBox } from './geom.mjs';

export const TOOL_NAMES = ['select', 'hand', 'marquee', 'pen', 'eraser', 'lasso', 'connect', 'text', 'shape', 'path'];
const DRAWS = new Set(['pen', 'eraser', 'lasso']);       // 用筆畫的工具：觸控筆在用的時候，手指改成平移
const CURSOR = { hand: 'grab', pen: 'crosshair', eraser: 'none', lasso: 'crosshair', connect: 'crosshair', text: 'text', shape: 'crosshair', path: 'crosshair', marquee: 'crosshair' };
export const toolCursor = (name) => CURSOR[name] || '';

export class Tools {
  constructor(s) { this.s = s; }

  pan(ev, trail) { return pan(this.s, ev, trail); }

  down(ev) {
    const { s } = this, { name } = s.tool;
    // 點到別的地方：等使用者挑選單的那條線就不要了
    if (s.links.dropPending()) return { tap: () => {}, drag: () => pan(s, ev) };
    if (DRAWS.has(name) && ev.type === 'touch' && this.penOnly()) return { tap: () => {}, drag: () => pan(s, ev) };
    if (s.locked && name !== 'lasso') return name === 'hand' ? pan(s, ev) : this.view(ev);
    const grip = ['select', 'marquee', 'connect'].includes(name) && ev.target.closest?.('[data-grip]');
    if (grip) return this.grip(ev, grip.dataset);
    // 觸控筆反過來的那一頭
    if (ev.button === 5) return eraser(s, ev);
    switch (name) {
      case 'hand': return pan(s, ev);
      case 'pen': return pen(s, ev);
      case 'eraser': return eraser(s, ev);
      case 'lasso': return lasso(s, ev);
      case 'text': return textPress(s, ev);
      case 'shape': return shapePress(s, ev);
      case 'connect': return this.connect(ev);
      case 'path': s.mode = s.mode?.kind === 'path-new' ? s.mode : new PathPen(s); return s.mode.down(ev);
      default: return this.select(ev);
    }
  }
  penOnly() { const o = this.s.tool.penOnly ?? this.s.opts.penOnly; return o === true || (o !== false && this.s.input.sawPen); }

  // ——— 唯讀：點選、打開、平移 ———
  view(ev) {
    const { s } = this, hit = s.pick(ev.p, { pointer: ev.type });
    return {
      tap: (e, count) => {
        if (!hit) return s.clear();
        if (hit.edge) return s.select([], { edges: [hit.edge.id] });
        s.select([s.model.unitOf(hit.node.id, s.scope)]);
        if (count === 2) s.activate(hit.node.id);
      },
      drag: () => pan(s, ev), hold: (e) => { this.menu(e, hit); }
    };
  }

  // ——— 選取 ———
  select(ev) {
    const { s } = this, port = ev.target.closest?.('.cv-port');
    if (port) return s.links.press(ev, { node: port.closest('.cv-node').dataset.id, port: port.dataset.port });
    if (s.mode) { const got = s.mode.down(ev); if (got) return got; s.endMode(true); }
    const hit = s.pick(ev.p, { pointer: ev.type });
    return !hit ? this.blank(ev) : hit.edge ? this.edge(ev, hit.edge) : this.node(ev, hit);
  }

  grip(ev, { grip, side }) {
    const { s } = this;
    if (HANDLES[grip]) return { tap: () => {}, drag: () => resize(s, ev, grip) };
    if (grip === 'rotate') return { tap: () => {}, drag: () => rotate(s, ev) };
    if (grip === 'dot') return s.links.press(ev, { node: s.dotsFor(), side }, side);
    if (grip === 'from' || grip === 'to') { const id = [...s.edgeSel][0], e = s.model.edge(id); return { tap: () => {}, drag: () => s.links.drag(ev, grip === 'from' ? e.to : e.from, { edgeId: id, which: grip }) }; }
    return null;
  }

  node(ev, { node, part }) {
    const { s } = this, unit = s.model.unitOf(node.id, s.scopeFor(node.id)), picked = s.sel.has(unit), multi = ev.shift || ev.mod || s.tool.name === 'marquee', many = s.sel.size + s.edgeSel.size;
    // 沒填色的中間、容器的空白處，選到之前先當成空白：才能在上面框選、平移
    const through = !picked && (part === 'hollow' || part === 'body'), fixed = s.model.isLocked(node.id);
    if (ev.type === 'mouse' && !through && !picked) s.select([unit], { add: multi, quiet: true });
    return {
      tap: (e, count) => {
        if (count === 2 && !multi) return s.activate(node.id);
        if (multi) { if (picked) s.select([unit], { toggle: true }); else s.select([unit], { add: true }); return; }
        // 有選東西時點容器的空白，是想取消選取
        if (part === 'body' && !picked && many) return s.clear();
        s.select([unit]);
      },
      drag: () => {
        if (through || fixed) return this.sweep(ev);
        if (!picked) s.select([unit], { add: multi, quiet: true });
        return move(s, ev);
      },
      hold: (e) => { if (!picked) s.select([unit]); this.menu(e, { node, part }); }
    };
  }

  edge(ev, edge) {
    const { s } = this, picked = s.edgeSel.has(edge.id), multi = ev.shift || ev.mod, loose = !edge.from.node || !edge.to.node;
    if (ev.type === 'mouse' && !picked) s.select([], { edges: [edge.id], add: multi, quiet: true });
    return {
      tap: (e, count) => { if (count === 2 && !multi) return s.links.editLabel(edge.id); s.select([], { edges: [edge.id], add: multi && !picked, toggle: multi && picked }); },
      drag: () => {
        if (s.links.onLabel(edge.id, ev.p)) return s.links.slide(edge.id);
        if (!loose || edge.locked) return this.sweep(ev);
        if (!picked) s.select([], { edges: [edge.id], add: multi, quiet: true });
        return move(s, ev);
      },
      hold: (e) => { s.select([], { edges: [edge.id] }); this.menu(e, { edge }); }
    };
  }

  blank(ev) {
    const { s } = this;
    return {
      tap: (e, count) => { if (count === 2) { const p = e.p; return s.call('onBlank', { x: p.x, y: p.y, clientX: e.clientX, clientY: e.clientY }); } if (!ev.shift && !ev.mod) s.clear(); },
      drag: () => this.sweep(ev),
      // 手指長按空白處：放開是選單，繼續拖就是框選
      hold: (e) => ({ tap: () => this.menu(e, null), drag: (a) => marquee(s, a) })
    };
  }
  // 在空白處拖：手指平移，滑鼠和筆框選（使用端可以改成一律平移）
  sweep(ev) {
    const { s } = this, asPan = ev.type === 'touch' ? s.tool.name !== 'marquee' : s.opts.blankDrag === 'pan' && !ev.shift && s.tool.name !== 'marquee';
    return asPan ? pan(s, ev) : marquee(s, ev);
  }

  // ——— 連線工具：拖過去，或點一個再點另一個 ———
  connect(ev) {
    const { s } = this, port = ev.target.closest?.('.cv-port'), hit = s.pick(ev.p, { pointer: ev.type, edges: false }), node = port ? s.model.get(port.closest('.cv-node').dataset.id) : hit && hit.part !== 'body' ? hit.node : null;
    if (!node || !s.typeOf(node).connect) return { tap: () => { s.linkFrom = null; s.invalidate(); }, drag: () => (s.opts.freeEdges ? s.links.drag(ev, { x: ev.p.x, y: ev.p.y }) : pan(s, ev)) };
    const end = port ? { node: node.id, port: port.dataset.port } : dropEnd(node.id, s.infoOf(node.id), ev.p, { reach: 22 / s.cam.zoom });
    return { tap: () => s.pickLink(end), drag: () => { s.linkFrom = null; return s.links.drag(ev, end); } };
  }

  // ——— 右鍵：點一下是選單，按住拖是平移 ———
  right(ev) {
    const { s } = this, hit = s.pick(ev.p, { pointer: ev.type });
    s.input.rightAt = performance.now();
    return { tap: (e) => { s.input.rightAt = performance.now(); this.menu(e, hit); }, drag: () => pan(s, ev) };
  }
  menu(ev, hit) {
    const { s } = this;
    if (!s.opts.onContext) return;
    if (hit?.node && hit.part !== 'body') { const unit = s.model.unitOf(hit.node.id, s.scopeFor(hit.node.id)); if (!s.sel.has(unit)) s.select([unit]); } else if (hit?.edge) { if (!s.edgeSel.has(hit.edge.id)) s.select([], { edges: [hit.edge.id] }); }
    const p = ev.p;
    s.call('onContext', { node: hit?.node || null, edge: hit?.edge || null, ids: [...s.sel], edges: [...s.edgeSel], x: p.x, y: p.y, clientX: ev.clientX, clientY: ev.clientY });
  }

  // ——— 滑鼠滑過 ———
  hover(ev) {
    const { s } = this, { name } = s.tool;
    if (name === 'eraser') { s.eraser = { x: ev.x, y: ev.y, r: (s.tool.size || 22) / 2 }; return s.overlay.touch(); }
    if (s.mode) return s.mode.hover(ev);
    if (name !== 'select' && name !== 'connect') return this.unhover();
    if (ev.target.closest?.('[data-grip]')) return;
    const hit = s.pick(ev.p, { edges: name === 'select' }), id = hit?.node && hit.part !== 'body' ? hit.node.id : null, near = !id && s.hover?.node && this.stillNear(ev, s.hover.node);
    this.setHover(near ? s.hover : id ? { node: id } : hit?.edge ? { edge: hit.edge.id } : null);
  }
  // 游標往圓點移動時會先離開節點，別讓圓點跟著消失
  stillNear(ev, id) { const b = this.s.model.get(id) && this.s.model.box(id); return !!b && inBox(ev.p, inflate(aabb(b), 30 / this.s.cam.zoom)); }
  setHover(h) { const { s } = this; if (h?.node === s.hover?.node && h?.edge === s.hover?.edge) return; s.hover = h; s.call('onHover', h?.node || null); s.overlay.touch(); }
  unhover() { const { s } = this; if (s.eraser) { s.eraser = null; s.overlay.touch(); } this.setHover(null); }
}
