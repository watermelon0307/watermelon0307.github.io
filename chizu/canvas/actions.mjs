// 對畫布能做的事（按鈕、快捷鍵、助理都走這裡）：新增、修改、群組、對齊、整理、複製貼上、鏡頭、工具切換。
import { Core } from './core.mjs';
import { newId, invert } from './model.mjs';
import { removePatches, groupPatches, ungroupPatches, flagPatches, orderPatches, pack, unpack, boxPatches } from './ops.mjs';
import { align, distribute, tidy, matchSize, neighbor } from './arrange.mjs';
import { scaleBoxes } from './select.mjs';
import { plain, scalePatches } from './moves.mjs';
import { PathEdit, Crop } from './modes.mjs';
import { fixInk } from './draw.mjs';
import { Links } from './links.mjs';
import { Input } from './input.mjs';
import { Tools, TOOL_NAMES, toolCursor } from './tools.mjs';
import { Keys } from './keys.mjs';
import { aabb, unionBoxes, centerOf, containsBox, inRotBox, overlaps, round2, clamp } from './geom.mjs';

const ZOOMS = [0.01, 0.02, 0.05, 0.1, 0.15, 0.25, 0.33, 0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
const NAMES = { left: '靠左對齊', center: '水平置中', right: '靠右對齊', top: '靠上對齊', middle: '垂直置中', bottom: '靠下對齊' };
const ORDER = { front: '移到最上層', back: '移到最底層', forward: '往上一層', backward: '往下一層' };
const TIDY = { grid: '整理成格狀', masonry: '瀑布排列', rows: '等高排列', type: '依類型整理' };
const PASTE_STEP = 24;

// 同一頁的每張畫布共用，才能從這張複製、到另一張貼上
const board = { payload: null, text: '' };

export class Board extends Core {
  constructor(host, options) {
    super(host, options);
    this.links = new Links(this); this.tools = new Tools(this); this.input = new Input(this); this.keys = new Keys(this);
    this.linkFrom = null; this.setCursor(null);
  }

  // ——— 新增與修改 ———
  shaped(raw) {
    const type = this.typeByName(raw.type || 'text'), size = type.size?.({ ...raw, data: raw.data || {}, style: raw.style || {} }) || { w: type.w || 200, h: type.h || 120 };
    return { ...raw, type: raw.type || 'text', w: raw.w || size.w, h: raw.h || size.h, style: raw.style || {}, data: raw.data || {} };
  }
  portsFor(node) { return this.guard(() => this.typeOf(node).own?.ports?.(node) ?? this.opts.ports?.(node)) || null; }
  accepts(container, node) { const { accept } = this.typeOf(container); return !accept || this.guard(() => accept(container, node)) !== false; }
  containerAt(p, node = null) {
    const ranks = this.model.ranks();
    let best = null;
    for (const id of this.model.index.query({ x: p.x, y: p.y, w: 0, h: 0 })) {
      const c = this.model.get(id);
      if (this.isContainer(c) && !this.model.isHidden(id) && !this.model.isLocked(id) && inRotBox(p, c) && (!node || this.accepts(c, node)) && (!best || ranks.get(id) > ranks.get(best))) best = id;
    }
    return best;
  }
  // 沒指定位置就放在畫面中間；那裡剛放過一個的話往右下錯開，不會疊到看不出多了一個
  freeSpot(w, h) {
    const { insets } = this.cam, c = this.cam.toWorld((this.cam.w + insets.left - insets.right) / 2, (this.cam.h + insets.top - insets.bottom) / 2), step = 28 / Math.min(1, this.cam.zoom);
    let x = c.x - w / 2, y = c.y - h / 2;
    for (let i = 0; i < 40; i++) {
      const taken = this.model.index.query({ x: x - 6, y: y - 6, w: 12, h: 12 }).some((id) => { const n = this.model.get(id); return Math.abs(n.x - x) < 6 && Math.abs(n.y - y) < 6; });
      if (!taken) break;
      x += step; y += step;
    }
    return { x, y };
  }

  /** 新增節點，算同一次操作 → 新的 id。
   *  edit：接著打字（打完才算完成新增）　select：選起來　adopt：新容器把整個在它裡面的東西收進來 */
  addNodes(list, { label, edit = false, select = true, adopt = false } = {}) {
    if (this.locked || !list.length) return [];
    this.finishEdit(true); this.keys.settle();
    let z = this.model.topZ();
    const patches = [], ids = [];
    for (const raw of list) {
      const n = this.shaped(raw), id = raw.id && !this.model.get(raw.id) ? raw.id : newId('n'), at = Number.isFinite(raw.x) && Number.isFinite(raw.y) ? raw : this.freeSpot(n.w, n.h);
      const value = { ...n, id, x: round2(at.x), y: round2(at.y), w: round2(n.w), h: round2(n.h), z: raw.z ?? ++z };
      delete value.edit;
      if (raw.parentId === undefined) value.parentId = this.containerAt(centerOf(value), value);
      patches.push({ op: 'add', kind: 'node', id, value }); ids.push(id);
      if (adopt && this.isContainer(value)) patches.push(...this.adoptPatches(value));
    }
    const type = this.typeOf(patches[0].value), draft = edit && patches.length === 1 && type.editable ? ids[0] : null;
    if (draft) this.draft = draft;
    this.commit(patches, label || '新增' + (ids.length > 1 ? ` ${ids.length} 個節點` : type.label));
    if (select) this.select(ids, { exact: ids.length === 1 && !!this.scope });
    if (draft && !this.startEdit(draft, { draft: true })) this.flushDraft();
    return ids;
  }
  adoptPatches(box) {
    const inside = this.model.index.query(box).filter((id) => { const n = this.model.get(id); return !this.model.isLocked(id) && containsBox(box, aabb(n)) && this.accepts(box, n); });
    return this.model.units(inside.map((id) => this.model.unitOf(id))).filter((id) => { const n = this.model.get(id); return (n.parentId || null) === (box.parentId || null) && containsBox(box, aabb(this.model.box(id))); }).map((id) => ({ op: 'set', kind: 'node', id, value: { parentId: box.id } }));
  }

  /** 改欄位：fields 可以用「點」指到裡層（{ 'data.text':'新' }），null 是清掉；也可以給 (節點) => fields */
  update(ids, fields, label = '修改') {
    const list = [].concat(ids).map((id) => this.model.get(id)).filter(Boolean);
    return this.commit(list.map((n) => ({ op: 'set', kind: 'node', id: n.id, value: typeof fields === 'function' ? fields(n) : fields })).filter((p) => p.value), label);
  }
  updateEdges(ids, fields, label = '連線樣式') { return this.commit([].concat(ids).filter((id) => this.model.edge(id)).map((id) => ({ op: 'set', kind: 'edge', id, value: typeof fields === 'function' ? fields(this.model.edge(id)) : fields })), label); }
  /** 改選取的外觀：{ fill, stroke, color, fontSize… }；連線會套用同名的 color、width、dash */
  style(fields, label = '樣式') {
    const value = Object.fromEntries(Object.entries(fields).map(([k, v]) => ['style.' + k, v])), nodes = this.model.expand(this.movable()), patches = nodes.map((id) => ({ op: 'set', kind: 'node', id, value }));
    const edge = {};
    if ('stroke' in fields || 'color' in fields) edge.color = fields.stroke ?? fields.color;
    if ('strokeWidth' in fields) edge.width = fields.strokeWidth;
    if ('dash' in fields) edge.dash = fields.dash;
    if (Object.keys(edge).length) for (const id of this.edgeSel) patches.push({ op: 'set', kind: 'edge', id, value: edge });
    return this.together(label, () => { const done = this.commit(patches, label); this.refitText(nodes); return done; });
  }
  // 換字級、字體之後，文字節點的框要跟著內容
  refitText(ids) {
    const boxes = new Map();
    for (const id of ids) { const n = this.model.get(id); if (n?.type !== 'text' || !this.stage.views.has(id)) continue; this.stage.update(this.stage.views.get(id)); const size = this.stage.textSize(id), b = plain(n); boxes.set(id, { ...b, w: n.data.autoW ? size.w : b.w, h: size.h }); }
    const patches = boxPatches(this.model, boxes);
    if (patches.length) this.commit(patches, '調整文字框');
  }
  addEdge(from, to, extra = {}) { const end = (e) => (typeof e === 'string' ? { node: e } : e), why = this.links.refuse(end(from), end(to)); if (why) { this.say(why); return null; } return this.links.add(end(from), end(to), extra); }
  reverseEdges(ids = [...this.edgeSel]) { return this.updateEdges(ids, (e) => ({ from: e.to, to: e.from, labelAt: Number.isFinite(e.labelAt) ? 1 - e.labelAt : null }), '反轉連線'); }

  remove(ids = [...this.sel], edges = [...this.edgeSel]) {
    const units = this.movable(ids), kept = this.model.units(ids).length - units.length, list = edges.filter((id) => !this.model.edge(id)?.locked), next = this.afterRemove(units);
    if (kept && !units.length && !list.length) { this.say('鎖住的東西不能刪除，請先解鎖'); return false; }
    const done = this.commit(removePatches(this.model, units, list), '刪除');
    if (!done.length) return false;
    const n = done.filter((p) => p.kind === 'node' && p.op === 'del' && p.prev.type !== 'group').length, e = done.filter((p) => p.kind === 'edge' && p.op === 'del').length;
    this.say(`已刪除${n ? ` ${n} 個節點` : ''}${n && e ? '、' : ''}${e ? ` ${e} 條連線` : ''}${kept ? '，鎖住的留著' : ''}`);
    if (next && this.keys.walking) this.focusNode(next, { select: false });
    return true;
  }
  // 用鍵盤走訪時刪掉一個，焦點落在旁邊那個，不必從頭找起
  afterRemove(units) { const order = this.tabOrder(), i = order.indexOf(units[0]), gone = new Set(this.model.expand(units)); return [...order.slice(i + 1), ...order.slice(0, Math.max(i, 0)).reverse()].find((id) => !gone.has(id)) || null; }

  // ——— 選取 ———
  clear() { this.select([]); }
  selectAll() {
    const inScope = this.scope && this.model.get(this.scope) ? [...this.model.membersOf(this.scope)] : [...this.model.nodes.values()].filter((n) => !n.groupId && !n.parentId).map((n) => n.id);
    this.select(inScope.filter((id) => !this.model.isLocked(id)), { edges: this.scope ? [] : [...this.model.edges.values()].filter((e) => !e.from.node && !e.to.node).map((e) => e.id) });
  }
  flushSelect() { if (this.selDirty) this.tellSelect(); }

  /** 雙擊、Enter：群組就走進去，能打字的開始編輯，其他交給使用端 */
  activate(id) {
    const node = this.model.get(id), unit = this.model.unitOf(id, this.scopeFor(id));
    if (!node) return;
    if (node.type === 'group') { const first = [...this.model.membersOf(id)][0]; this.scope = id; this.select([first]); return; }
    const can = !this.locked && !this.model.isLocked(id) && this.typeOf(node).editable;
    if (unit !== id && !can) { this.scope = unit; this.select([id]); return; }
    if (can) this.startEdit(id); else this.call('onOpen', node);
  }

  // ——— 群組、鎖定、上下 ———
  group() {
    const id = newId('g'), patches = groupPatches(this.model, this.movable(), id);
    if (!patches) { this.say('要選兩個以上才能群組'); return null; }
    this.commit(patches, '群組'); this.select([id]);
    return id;
  }
  ungroup() {
    const { patches, ids } = ungroupPatches(this.model, this.movable());
    if (!patches.length) return [];
    this.commit(patches, '解散群組'); this.select(ids);
    return ids;
  }
  /** on 不給就是切換：只要有一個沒鎖，就全部鎖起來 */
  lock(on, ids = [...this.sel]) { const want = on ?? ids.some((id) => !this.model.get(id)?.locked); this.commit(flagPatches(this.model, ids, 'locked', want), want ? '鎖定' : '解除鎖定'); this.say(want ? '已鎖定' : '已解除鎖定'); return want; }
  hide(on = true, ids = [...this.sel]) { return this.commit(flagPatches(this.model, ids, 'hidden', on), on ? '隱藏' : '顯示'); }
  showAll() { return this.hide(false, [...this.model.nodes.values()].filter((n) => n.hidden).map((n) => n.id)); }
  order(how) { return this.commit(orderPatches(this.model, this.movable(), how), ORDER[how] || '調整順序'); }

  // ——— 對齊、分布、整理 ———
  items(units) { return units.map((id) => { const n = this.model.get(id); return { id, box: aabb(this.model.box(id)), key: n.type === 'shape' ? 'shape:' + n.data.shape : n.type }; }); }
  /** Map<id, { dx, dy, scale? }> → 套用，並讓節點滑過去，看得出誰去了哪裡 */
  applyMoves(moves, label, extra = []) {
    const boxes = new Map(), before = new Map();
    for (const [id, m] of moves) {
      const all = this.model.expand([id]).map((i) => ({ id: i, box: plain(this.model.box(i)) })), from = aabb(this.model.box(id)), k = m.scale || 1;
      const to = { x: from.x + m.dx, y: from.y + m.dy, w: from.w * k, h: from.h * k };
      for (const [i, b] of scaleBoxes(all, from, to)) { before.set(i, plain(this.model.box(i))); boxes.set(i, Math.abs(k - 1) > 1e-4 ? { ...b, k } : b); }
    }
    const done = this.commit([...scalePatches(this, boxes), ...extra], label);
    if (done.length) this.glide(before);
    return done;
  }
  align(how) {
    const units = this.movable();
    if (!units.length) return [];
    const up = units.length === 1 && this.model.parentOf(units[0]), within = up ? aabb(this.model.box(up)) : null;
    return units.length < 2 && !within ? [] : this.applyMoves(align(this.items(units), how, within), NAMES[how]);
  }
  distribute(axis = 'x', opts) { return this.applyMoves(distribute(this.items(this.movable()), axis, opts), axis === 'x' ? '水平等距' : '垂直等距'); }
  matchSize(how = 'width') { const items = this.items(this.movable()), k = matchSize(items, how); return this.applyMoves(new Map(items.map((i) => { const s = k.get(i.id); return [i.id, { dx: (i.box.w * (1 - s)) / 2, dy: (i.box.h * (1 - s)) / 2, scale: s }]; })), '統一尺寸'); }
  /** 自動整理。沒選東西就整理全部；只選一個容器就整理它裡面，裝不下時容器會跟著變大 */
  tidy(how = 'grid', opts = {}) {
    const only = this.sel.size === 1 && this.model.get([...this.sel][0]), box = only && this.isContainer(only) && this.model.childrenOf(only.id).size ? only : null;
    const units = box ? this.movable([...this.model.childrenOf(box.id)]) : this.sel.size ? this.movable() : this.movable([...this.model.nodes.values()].filter((n) => !n.parentId && !n.groupId && !n.hidden).map((n) => n.id));
    const items = this.items(units);
    if (items.length < (box ? 1 : 2)) return [];
    const moves = tidy(items, how, { ratio: box ? box.w / box.h : 1.5, ...opts });
    return this.applyMoves(box ? this.intoBox(items, moves, box) : moves, TIDY[how] || '自動整理', box ? this.growBox(items, moves, box) : []);
  }
  intoBox(items, moves, box) { const pad = 24, head = 40, u = unionBoxes(items.map((i) => i.box)), dx = box.x + pad - u.x, dy = box.y + pad + head - u.y; return new Map([...moves].map(([id, m]) => [id, { ...m, dx: m.dx + dx, dy: m.dy + dy }])); }
  growBox(items, moves, box) {
    const u = unionBoxes(items.map((i) => { const m = moves.get(i.id), k = m.scale || 1; return { x: i.box.x + m.dx, y: i.box.y + m.dy, w: i.box.w * k, h: i.box.h * k }; })), w = Math.max(box.w, u.w + 48), h = Math.max(box.h, u.h + 88);
    return w > box.w || h > box.h ? [{ op: 'set', kind: 'node', id: box.id, value: { w: round2(w), h: round2(h) } }] : [];
  }
  /** 左右（'x'）或上下（'y'）翻轉：圖片翻面，其他的互換位置 */
  flip(axis = 'x') {
    const units = this.movable(), ids = this.model.expand(units), frame = this.selectionBox(), key = axis === 'x' ? 'flipX' : 'flipY', boxes = new Map(), patches = [];
    if (!frame) return [];
    for (const id of ids) {
      const n = this.model.get(id), b = plain(this.model.box(id));
      if (ids.length > 1) boxes.set(id, axis === 'x' ? { ...b, x: 2 * frame.x + frame.w - b.x - b.w, rot: -b.rot } : { ...b, y: 2 * frame.y + frame.h - b.y - b.h, rot: -b.rot });
      if (n.type === 'image') patches.push({ op: 'set', kind: 'node', id, value: { ['data.' + key]: n.data[key] ? null : true } });
    }
    return this.commit([...boxPatches(this.model, boxes), ...patches], axis === 'x' ? '左右翻轉' : '上下翻轉');
  }

  // ——— 複製、貼上 ———
  payload(ids = [...this.sel], edges = [...this.edgeSel]) { const p = pack(this.model, ids, edges); return p.nodes.length || p.edges.length ? p : null; }
  textOf(p) { return p.nodes.filter((n) => n.type !== 'group').map((n) => n.data.text || this.titleOf(n)).join('\n'); }
  copy(ids, edges) {
    const p = this.payload(ids, edges);
    if (!p) return null;
    board.payload = p; board.text = this.textOf(p); this.pasted = 0;
    this.say(`已複製 ${p.nodes.filter((n) => n.type !== 'group').length} 個節點`);
    return p;
  }
  cut() { const p = this.copy(); if (p) this.remove(); return p; }
  get clipboard() { return board; }
  /** 貼上。at：放在哪（世界座標，內容的中心）；沒給就貼在滑鼠的位置，沒有滑鼠就貼在看得到的地方 */
  paste(payload = board.payload, at = null) {
    if (this.locked || payload?.kind !== 'chizu/canvas' || !Array.isArray(payload.nodes)) return [];
    const b = unionBoxes([...payload.nodes.filter((n) => n.type !== 'group'), ...(payload.edges || []).flatMap((e) => [e.from, e.to]).filter((p) => !p.node).map((p) => ({ x: p.x, y: p.y, w: 0, h: 0 }))]);
    if (!b) return [];
    const to = at || this.pasteSpot(b), r = unpack(this.model, payload, { dx: to.x - b.x - b.w / 2, dy: to.y - b.y - b.h / 2, newId, keepParent: false }), inside = this.containerAt(to);
    if (inside) for (const p of r.patches) if (r.ids.includes(p.id) && this.accepts(this.model.get(inside), p.value)) p.value.parentId = inside;
    this.commit(r.patches, '貼上'); this.select(r.ids, { edges: r.edgeIds });
    return r.ids;
  }
  pasteSpot(b) {
    const n = (this.pasted = (this.pasted || 0) + 1), off = PASTE_STEP * n, c = centerOf(b), ev = this.input.last;
    if (ev?.type === 'mouse' && ev.x > 0 && ev.y > 0 && ev.x < this.cam.w && ev.y < this.cam.h && !this.keys.walking) { const same = this.pasteAt && Math.hypot(ev.x - this.pasteAt.x, ev.y - this.pasteAt.y) < 4; this.pasteCount = same ? this.pasteCount + 1 : 0; this.pasteAt = { x: ev.x, y: ev.y }; const p = ev.p; return { x: p.x + this.pasteCount * PASTE_STEP, y: p.y + this.pasteCount * PASTE_STEP }; }
    if (overlaps(b, this.cam.visible(-40))) return { x: c.x + off, y: c.y + off };
    const v = this.cam.toWorld(this.cam.w / 2, this.cam.h / 2);
    return { x: v.x + off - PASTE_STEP, y: v.y + off - PASTE_STEP };
  }
  /** 原地再來一份。連續複製時，沿用上一次搬開的距離，排出等距的一排 */
  duplicate() {
    const units = this.movable(), edges = [...this.edgeSel];
    if (!units.length && !edges.length) return [];
    const last = this.dupe, repeat = last && units.length === 1 && last.id === units[0] && this.model.get(last.id), b = repeat && this.model.box(last.id), step = PASTE_STEP / Math.min(1, this.cam.zoom);
    const d = repeat ? { dx: b.x - last.x, dy: b.y - last.y } : { dx: step, dy: step }, r = unpack(this.model, pack(this.model, units, edges), { ...d, newId }), from = units.length === 1 && this.model.box(units[0]);
    this.commit(r.patches, '複製'); this.select(r.ids, { edges: r.edgeIds });
    this.dupe = from && r.ids.length === 1 ? { id: r.ids[0], x: from.x, y: from.y } : null;
    return r.ids;
  }

  // ——— 拖曳與細部編輯的支援 ———
  scaled(boxes) { return scalePatches(this, boxes); }
  setCopying(on) { if (this.copying === on) return; this.copying = on; this.stage.ghost(on ? [...this.moving] : null); this.stage.dirty(); }
  hideInk(ids) { this.hiddenInk = new Set(ids); this.stage.hideInk(); this.invalidate(); }
  previewNode(id, box, data) { this.drafts.set(id, { ...this.model.get(id), ...box, data }); if (!this.moving.has(id)) this.startLive([id]); this.preview(new Map([[id, box]])); const v = this.stage.views.get(id); if (v) this.stage.update(v); }
  endPreviewNode(id) { if (!this.drafts.delete(id)) return; this.endLive(); const v = this.stage.views.get(id); if (v) this.stage.update(v); }
  setMode(mode) { this.endMode(true); this.mode = mode; this.finishAnim(); this.setCursor(null); this.fire('mode', mode.kind); this.invalidate(); }
  endMode(save = true) { const m = this.mode; if (!m) return; this.mode = null; m.end(save); this.setCursor(null); this.fire('mode', null); this.invalidate(); }
  editPath(id) { const n = this.model.get(id); if (this.locked || n?.type !== 'path' || this.model.isLocked(id)) return false; this.select([id], { exact: true }); this.setMode(new PathEdit(this, id)); return true; }
  crop(id = [...this.sel][0], opts) { const n = this.model.get(id); if (this.locked || n?.type !== 'image' || this.model.isLocked(id)) return false; this.finishEdit(true); this.select([id], { exact: true }); this.setMode(new Crop(this, id, opts)); return true; }
  fixInk(ids = [...this.sel]) { return fixInk(this, this.model.expand(ids)); }

  // ——— 工具 ———
  setTool(name, opts = {}) {
    if (!TOOL_NAMES.includes(name)) throw new Error('沒有這種工具：' + name);
    this.input.cancel(); this.finishEdit(true); this.endMode(true); this.links.dropPending(); this.linkFrom = null;
    this.tool = { ...opts, name }; this.eraser = null;
    if (name !== 'select' && name !== 'hand') this.setHoverNone();
    for (const n of TOOL_NAMES) this.root.classList.toggle('is-tool-' + n, n === name);
    this.setCursor(null); this.fire('tool', this.tool); this.call('onTool', name, this.tool); this.invalidate();
  }
  setHoverNone() { this.hover = null; }
  toolDone() { if (!this.tool.keep && this.tool.name !== 'select') this.setTool('select'); }
  setCursor(name) { this.root.style.cursor = name || (this.input?.space ? 'grab' : toolCursor(this.tool.name)); }

  // 哪個節點旁邊要出現拉線的圓點：滑鼠停在上面的，或只選了一個的
  dotsFor() {
    if (this.locked || this.gesture || this.mode || this.edit || this.opts.connect === false || !['select', 'connect'].includes(this.tool.name)) return null;
    const one = this.sel.size === 1 && !this.edgeSel.size ? [...this.sel][0] : null, id = this.hover?.node && !this.sel.size ? this.hover.node : one || this.hover?.node, n = id && this.model.get(id);
    return n && this.typeOf(n).connect && !this.isContainer(n) && !this.model.isLocked(id) && !this.model.isHidden(id) && !this.portsOf(n)?.length ? id : null;
  }
  // 連線工具（和鍵盤）：先點一個，再點另一個
  pickLink(end) {
    if (!this.linkFrom) { this.linkFrom = end; this.say(`從「${this.titleOf(this.model.get(end.node))}」開始，再選要連到哪裡`); this.invalidate(); return; }
    const from = this.linkFrom, why = this.links.refuse(from, end);
    this.linkFrom = null; this.link = null;
    if (why) { this.say(why); this.invalidate(); } else this.links.add(from, end);
  }
  startConnect(from = null) {
    const id = typeof from === 'string' ? from : from?.node || [...this.sel][0];
    if (!this.tools || this.locked) return false;
    if (this.tool.name !== 'connect') this.setTool('connect');
    if (id && this.model.get(id)?.type !== 'group' && this.model.get(id)) { this.linkFrom = typeof from === 'object' && from ? from : { node: id }; this.say(`從「${this.titleOf(this.model.get(id))}」開始，再選要連到哪裡`); }
    this.invalidate();
    return true;
  }
  openContextByKey() {
    const ids = [...this.sel], edge = !ids.length && [...this.edgeSel][0], r = edge && this.wires.route(edge), b = ids.length ? this.selectionBox() : null, p = b ? centerOf(aabb(b)) : r ? r.poly[r.poly.length >> 1] : this.cam.toWorld(this.cam.w / 2, this.cam.h / 2), at = this.cam.toScreen(p.x, p.y);
    this.input.measure();
    this.call('onContext', { node: ids.length === 1 ? this.model.get(ids[0]) : null, edge: edge ? this.model.edge(edge) : null, ids, edges: [...this.edgeSel], x: p.x, y: p.y, clientX: this.input.rect.left + clamp(at.x, 8, this.cam.w - 8), clientY: this.input.rect.top + clamp(at.y, 8, this.cam.h - 8), byKeyboard: true });
  }

  // ——— 鏡頭 ———
  zoomTo(zoom, { at = null, ms = 220 } = {}) {
    const z = this.cam.clampZoom(zoom), s = at || { x: this.cam.w / 2, y: this.cam.h / 2 }, p = this.cam.toWorld(s.x, s.y);
    this.fly({ x: p.x - (s.x - this.cam.w / 2) / z, y: p.y - (s.y - this.cam.h / 2) / z, zoom: z }, ms);
  }
  zoomStep(dir) { const z = this.cam.anim ? this.cam.anim.to.zoom : this.cam.zoom, next = dir > 0 ? ZOOMS.find((v) => v > z * 1.02) : [...ZOOMS].reverse().find((v) => v < z * 0.98); if (next) this.zoomTo(next); }
  fit(ids = null, opts) { this.fitContent(280, ids?.length ? ids : null, opts); }
  center(target, { zoom, ms } = {}) {
    const list = typeof target === 'string' ? [target] : Array.isArray(target) ? target : null, b = list ? this.contentBox(list) : null, p = b ? centerOf(b) : target;
    if (p && Number.isFinite(p.x)) this.fly(this.cam.centerView(p.x, p.y, zoom || this.cam.zoom), ms);
  }
  /** 畫面裡還看得到東西嗎；看不到就該給使用者一顆「回到內容」 */
  seesContent() { const v = this.cam.visible(-12); return !this.contentBox() || this.model.index.query(v).some((id) => !this.model.isHidden(id)) || this.wires.index.query(v).length > 0; }

  // ——— 復原 ———
  step(which) {
    this.finishEdit(true); this.keys.settle(); this.endMode(true); this.flushDraft();
    if (!this.history) { const fn = this.opts[which === 'undo' ? 'onUndo' : 'onRedo']; if (!fn) return false; this.guard(fn); return true; }
    const got = this.history[which]();
    if (!got) { this.say(which === 'undo' ? '沒有可以復原的了' : '沒有可以重做的了'); return true; }
    const back = this.applyQuiet(got.patches);
    this.call('onChange', invert(back), { label: (which === 'undo' ? '復原' : '重做') + (got.label ? '：' + got.label : ''), inverse: back, undo: which === 'undo', redo: which === 'redo' });
    this.fire('change', { patches: invert(back), label: got.label });
    this.say((which === 'undo' ? '已復原' : '已重做') + (got.label ? '：' + got.label : ''));
    return true;
  }

  // ——— 鍵盤走訪 ———
  focusToward(dir) {
    const from = this.focusId || [...this.sel][0], order = this.tabOrder();
    if (!from || !this.model.get(from)) { if (order[0]) this.focusNode(order[0]); return !!order.length; }
    const items = order.filter((id) => id !== from).map((id) => ({ id, box: aabb(this.model.box(id)) })), next = neighbor(items, aabb(this.model.box(from)), dir);
    if (next) this.focusNode(next, { select: !this.linkFrom });
    return true;
  }
}
