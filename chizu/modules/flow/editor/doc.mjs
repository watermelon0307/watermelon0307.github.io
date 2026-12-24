// 編輯中的流程：改動先留在這裡（有復原、會自動留底），按儲存才寫回去；已經啟用的流程不會跑到改一半的樣子。
import { signal, computed, batch } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { db } from '../../../core/db.mjs';
import { normalize, layout, needsLayout, addNode, removeNodes, duplicateNodes, connect, disconnect, whyNot, setNode, boxOf, parseDep, order, edgesOf, validate, diffFlows, saveVersion, neededPermissions, isContainer, NODE_W, NODE_H, GAP_X, GAP_Y, TRIGGER } from '../../../flow/index.mjs';

const KEYS = ['title', 'desc', 'icon', 'tags', 'executionMode', 'timezone', 'trigger', 'nodes', 'variables', 'limits', 'errorPolicy', 'errorFlowId', 'logging', 'notes', 'view', 'onlyDevice'];
const body = (f) => Object.fromEntries(KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])), key = (id) => 'flow.draft.' + id;
const hit = (a, b, gap = 12) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;

export class Doc {
  constructor(flow) {
    this.id = flow.id; const f = normalize(structuredClone(flow)), g = needsLayout(f) ? layout(f) : f;
    this.flow = signal(g); this.sel = signal([]); this.edge = signal(null); this.saved = signal(JSON.stringify(body(g)));
    this.past = signal([]); this.next = signal([]); this.fresh = signal(new Set());
    this.dirty = computed(() => JSON.stringify(body(this.flow.value)) !== this.saved.value);
    this.issues = computed(() => { try { return validate({ ...this.flow.value, granted: store.get(this.id)?.granted || [] }); } catch (e) { console.warn(e); return []; } });
  }
  get f() { return this.flow.peek(); }
  // merge：同一格連續打字只算一步
  set(next, { merge, sel, fresh } = {}) {
    const old = this.f; if (typeof next === 'function') next = next(old); if (!next || next === old) return;
    batch(() => {
      const now = Date.now(), same = merge && this.last?.merge === merge && now - this.last.at < 1500; this.last = { merge, at: now };
      if (!same) this.past.value = [...this.past.peek().slice(-79), { flow: old, sel: this.sel.peek() }];
      this.next.value = []; this.flow.value = next; if (sel) this.sel.value = sel; if (fresh) this.fresh.value = new Set(fresh);
      const has = new Set([TRIGGER, ...next.nodes.map((n) => n.id)]); if (this.sel.peek().some((x) => !has.has(x))) this.sel.value = this.sel.peek().filter((x) => has.has(x)); this.edge.value = null;
    }); this.keep();
  }
  step(from, to) { const last = from.peek().at(-1); if (!last) return false; batch(() => { to.value = [...to.peek(), { flow: this.f, sel: this.sel.peek() }]; from.value = from.peek().slice(0, -1); this.flow.value = last.flow; this.sel.value = last.sel.filter((x) => x === TRIGGER || last.flow.nodes.some((n) => n.id === x)); this.edge.value = null; this.last = null; }); this.keep(); return true; }
  undo() { return this.step(this.past, this.next); }
  redo() { return this.step(this.next, this.past); }
  // 沒存就離開也不會不見：留一份在這台裝置，下次打開接著改
  keep() { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 700); }
  flush() { clearTimeout(this.timer); return this.dirty.peek() ? db.kvSet(key(this.id), { at: Date.now(), base: store.peek(this.id)?.updatedAt, body: body(this.f) }) : db.kvDel(key(this.id)); }
  async save(note = '') {
    const f = this.f, need = neededPermissions(f); store.update(this.id, { ...body(f), permissions: need, granted: (store.peek(this.id)?.granted || []).filter((p) => need.includes(p)) }, { label: `儲存「${f.title}」` });
    this.saved.value = JSON.stringify(body(f)); await saveVersion(this.id, note).catch((e) => console.warn('版本沒有留下來', e)); await this.flush();
  }
  // ---------- 改步驟 ----------
  get free() { return !!this.f.view?.free; }                                       // 自己排過位置就不再自動重排
  tidy(f) { return { ...layout(f), view: { ...f.view, free: false } }; }
  add(type, { after, port, before, parent, x, y, insert = true, params, name } = {}) {
    const old = this.f; let r;
    if (before) { r = addNode(old, type, { after: after === TRIGGER ? undefined : after, port, before, params, name, insert: false }); r.flow = this.splice(old, r, after, port, before); } else r = addNode(old, type, { after, port, parent, params, name, insert });
    let f = r.flow; if (x != null) f = { ...setNode(f, r.id, { x: Math.round(x), y: Math.round(y) }), view: { ...f.view, free: true } }; else f = this.free ? this.place(f, r.id) : layout(f);
    this.set(f, { sel: [r.id], fresh: [r.id] }); return r.id;
  }
  // 插在一條線中間：只換那一條線，其他接到同一步的不動
  splice(old, r, from, port, to) {
    const main = r.flow.nodes.find((n) => n.id === r.id), base = { ...old, nodes: [...old.nodes, { ...main, dependsOn: [] , parent: old.nodes.find((n) => n.id === to).parent || null }] }; let f = base;
    if (from !== TRIGGER && port !== 'body') { f = disconnect(f, from, port, to); f = connect(f, from, port, r.id); }
    const out = edgesOf(r.flow).find((e) => e.from === r.id)?.port || 'out'; return connect(f, r.id, out, to);
  }
  // 手動排過位置時：放在前一步右邊，撞到就往下；插在中間時後面的往右讓
  place(f, id) {
    const n = f.nodes.find((x) => x.id === id), prev = n.dependsOn.map((d) => parseDep(d).id)[0] || (n.parent ? null : TRIGGER), p = prev ? boxOf(f, prev === TRIGGER ? TRIGGER : f.nodes.find((x) => x.id === prev)) : boxOf(f, f.nodes.find((x) => x.id === n.parent)), at = prev ? { x: p.x + p.w + GAP_X, y: p.y + (p.h - NODE_H) / 2 } : { x: p.x + 20, y: p.y + 52 }, me = { ...at, w: NODE_W, h: NODE_H }, peers = f.nodes.filter((x) => x.id !== id && (x.parent || null) === (n.parent || null));
    const after = edgesOf(f).filter((e) => e.from === id).map((e) => e.to); let nodes = f.nodes;
    if (after.length) { const min = Math.min(...after.map((a) => f.nodes.find((x) => x.id === a).x)), gap = me.x + NODE_W + GAP_X - min; if (gap > 0) { const move = new Set(peers.filter((x) => x.x >= min).map((x) => x.id)); for (let more = true; more;) { more = false; for (const x of f.nodes) if (x.parent && move.has(x.parent) && !move.has(x.id)) { move.add(x.id); more = true; } } nodes = nodes.map((x) => (move.has(x.id) ? { ...x, x: x.x + gap } : x)); } }
    else for (let i = 0; i < 60 && peers.some((x) => hit(me, boxOf(f, x))); i++) me.y += NODE_H + GAP_Y;
    return { ...f, nodes: nodes.map((x) => (x.id === id ? { ...x, x: Math.round(me.x), y: Math.round(me.y) } : x)) };
  }
  remove(ids = this.sel.peek()) { const list = ids.filter((x) => x !== TRIGGER); if (!list.length) return 0; const f = removeNodes(this.f, list); this.set(this.free ? f : layout(f), { sel: [] }); return this.f.nodes ? list.length : 0; }
  copy(ids = this.sel.peek()) { const list = ids.filter((x) => x !== TRIGGER); if (!list.length) return; const r = duplicateNodes(this.f, list), first = r.flow.nodes.find((n) => n.id === list[0]); let f = r.flow; for (const id of r.ids) { const n = f.nodes.find((x) => x.id === id); if (!n.dependsOn.length && !n.parent) f = setNode(f, id, { dependsOn: first.dependsOn.slice() }); } this.set(this.free ? f : layout(f), { sel: r.ids, fresh: r.ids }); }
  link(from, port, to) { const why = whyNot(this.f, from, port, to); if (why) return why; const f = connect(this.f, from, port, to); this.set(this.free ? f : layout(f)); return ''; }
  unlink(e) { if (e.from === TRIGGER || e.port === 'body') return '每一步都要接在某個東西後面。想拿掉就刪掉這一步，或改接到別的步驟。'; const f = disconnect(this.f, e.from, e.port, e.to); this.set(this.free ? f : layout(f)); return ''; }
  // 搬進迴圈（parent 是迴圈代號）或搬出來（null，接在迴圈後面）
  home(id, parent) {
    const n = this.f.nodes.find((x) => x.id === id); if (!n || (n.parent || null) === (parent || null) || id === parent) return; if (parent && isContainer(n) && this.f.nodes.some((x) => x.id === parent && x.parent === id)) return;
    const kids = this.f.nodes.filter((x) => x.parent === id), base = removeNodes(this.f, [id]), last = parent ? order(base, parent).at(-1) : null, r = addNode(base, n.type, { id, parent, after: parent ? last || undefined : n.parent, params: n.params, name: n.name }), f = { ...r.flow, nodes: [...r.flow.nodes.map((x) => (x.id === id ? { ...n, dependsOn: x.dependsOn, parent: x.parent } : x)), ...kids] };
    this.set(this.free ? this.place(f, id) : layout(f), { sel: [id] });
  }
  patch(id, patch, merge) { this.set(setNode(this.f, id, patch), { merge: merge && `${id}.${merge}` }); }
  param(id, k, v) { if (id === TRIGGER) return this.patch(TRIGGER, { [k]: v }, k); const n = this.f.nodes.find((x) => x.id === id); this.patch(id, { params: { ...n.params, [k]: v } }, 'p.' + k); }
}
/** 上次沒存的：{ at, body } 或 null */
export const draftOf = (id) => db.kvGet(key(id)).then((d) => d || null, () => null);
export const dropDraft = (id) => db.kvDel(key(id));
export const changesOf = (a, b) => diffFlows(normalize(a), normalize(b));
