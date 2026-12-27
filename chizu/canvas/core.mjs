// 畫布的核心：狀態、每一幀的排程、選取、改動、編輯。
// 畫面在 stage／overlay，輸入在 input／tools／keys，對選取的操作在 actions，對外的介面在 surface。
import { Model, invert } from './model.mjs';
import { Camera, ease } from './camera.mjs';
import { Theme, watchTheme, cssColor, fontVar } from './theme.mjs';
import { createImages } from './images.mjs';
import { createTypes, isContainer, isObstacle } from './types.mjs';
import { createHistory } from './history.mjs';
import { Wires } from './wires.mjs';
import { Stage } from './stage.mjs';
import { Overlay } from './overlay.mjs';
import { editField, stickyNeedsHeight } from './nodes.mjs';
import { boxPatches } from './ops.mjs';
import { selectionBox } from './select.mjs';
import { readingOrder } from './arrange.mjs';
import { makeMeasure, forgetWidths } from './text.mjs';
import { shapeHit } from './shapes.mjs';
import { inkPoints, inkRadius } from './ink.mjs';
import { flattenPath } from './bezier.mjs';
import { aabb, unionBoxes, toLocal, inRotBox, polylineDist, inPolygon, lerp, clamp, normDeg, sizeFromTop } from './geom.mjs';

const TOL = { mouse: 5, pen: 7, touch: 14 };       // 點選連線、細線的容許距離（畫面像素）
const GLIDE_MAX = 300;

function cleanOptions(o) {
  const grid = !o.grid ? null : typeof o.grid === 'string' ? { type: o.grid } : o.grid === true ? { type: 'dots' } : o.grid;
  const snap = o.snap === false ? {} : { objects: true, gaps: true, ...(o.snap && typeof o.snap === 'object' ? o.snap : {}) };
  return { minZoom: 0.01, maxZoom: 8, readOnly: false, hotkeys: true, wheel: 'pan', label: '畫布', freeEdges: !o.ports, edgeDefaults: {}, ...o, grid: grid && { type: 'dots', size: 24, ...grid }, snap: { px: 7, ...snap } };
}

export class Core {
  constructor(host, options) {
    this.host = host; this.given = { ...options }; this.opts = cleanOptions(this.given);
    this.listeners = new Map(); this.off = []; this.frames = [];
    this.root = document.createElement('div');
    this.root.className = 'cv-surface' + (this.opts.readOnly ? ' is-readonly' : '') + (this.opts.className ? ' ' + this.opts.className : '');
    Object.assign(this.root, { tabIndex: 0 });
    for (const [k, v] of Object.entries({ role: 'application', 'aria-roledescription': '畫布', 'aria-label': this.opts.label })) this.root.setAttribute(k, v);
    host.append(this.root);

    this.typeByName = createTypes(this.opts.nodeTypes);
    this.model = new Model(this.opts.doc, { isContainer: (n) => this.isContainer(n) });
    this.cam = new Camera(this.opts);
    Object.assign(this.cam.insets, this.opts.insets); this.cam.limit = this.opts.limit || null;
    this.history = this.opts.history ? createHistory() : null;
    this.sel = new Set(); this.edgeSel = new Set(); this.selTick = 0; this.scope = null; this.edit = null; this.draft = null; this.focusId = null; this.labelEdit = null;
    this.moving = new Set(); this.liveEdges = new Set(); this.shift = null; this.hiddenInk = new Set(); this.drafts = new Map(); this.liveEnds = null; this.labelAt = null;
    this.copying = false; this.livePaint = null; this.gesture = null; this.anim = null; this.freshEdge = null;
    this.marks = new Map(); this.dimOthers = false;
    this.guides = []; this.marquee = null; this.lasso = null; this.badge = null; this.dropId = null; this.hover = null; this.link = null; this.eraser = null;
    this.tool = { name: 'select' }; this.mode = null;

    this.dress(this.opts.theme);
    this.theme = new Theme(this.root);
    this.pen = document.createElement('canvas').getContext('2d');
    this.images = createImages({ load: this.opts.loadImage, onChange: (key) => this.imageReady(key) });
    this.wires = new Wires(this);
    this.stage = new Stage(this);
    this.overlay = new Overlay(this);
    this.live = document.createElement('div');
    this.live.className = 'cv-live'; this.live.setAttribute('aria-live', 'polite');
    this.root.append(this.live);
    this.watch();
  }

  watch() {
    const ro = new ResizeObserver(() => this.measureHost());
    ro.observe(this.root);
    const fonts = () => { forgetWidths(); this.theme.refresh(); this.stage.refreshAll(); this.invalidate(); };
    document.fonts?.addEventListener?.('loadingdone', fonts);
    // 切到別的 App 時手機可能直接把分頁關掉，打到一半的字先存下來
    const hide = () => { if (document.visibilityState === 'hidden') { this.finishEdit(true); this.keys?.settle(); } };
    document.addEventListener('visibilitychange', hide);
    this.root.addEventListener('focusout', () => setTimeout(() => this.blurred(), 0));
    this.off.push(() => ro.disconnect(), () => document.removeEventListener('visibilitychange', hide), () => document.fonts?.removeEventListener?.('loadingdone', fonts), watchTheme(() => { this.theme.refresh(); this.stage.refreshAll(); this.fire('theme'); this.invalidate(); }));
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (this.model.view) this.cam.set(this.model.view);
    this.measureHost();
    this.invalidate();
  }

  measureHost() {
    const w = this.root.clientWidth, h = this.root.clientHeight;
    if (!w || !h) return;
    const fresh = !this.measured;
    this.measured = true;
    this.cam.resize(w, h);
    // 隱藏分頁裡的鏡頭還沒有可用尺寸，等第一個可見畫面再決定縮放。
    if (fresh && (this.pendingFit || !this.model.view)) {
      const fit = this.pendingFit;
      this.pendingFit = null;
      this.fitContent(0, fit?.ids, fit?.opts);
    }
    this.stage.worldT = ''; this.stage.region = null; this.stage.dirty();
    this.fire('resize'); this.invalidate();
  }

  // 使用端給的一組 CSS 變數（{ '--accent-2': '#…' }），只影響這張畫布
  dress(vars) { for (const [k, v] of Object.entries(vars || {})) this.root.style.setProperty(k.startsWith('--') ? k : '--' + k, v); }
  // 焦點跑到畫布外面了：把正在打的字存起來。工具列標上 data-cv-keep 就不算離開
  blurred() {
    const a = document.activeElement;
    if (!this.edit || this.dead || !document.hasFocus() || this.root.contains(a) || a?.closest?.('[data-cv-keep]')) return;
    this.finishEdit(true);
  }

  /** 換設定（唯讀、格線、吸附、工具列擋住的邊…）；沒提到的維持原樣 */
  setOptions(next = {}) {
    if (next.readOnly) { this.input?.cancel(); this.keys?.settle(); this.finishEdit(true); this.endMode?.(true); }
    this.given = { ...this.given, ...next }; this.opts = cleanOptions(this.given);
    Object.assign(this.cam.insets, this.opts.insets); Object.assign(this.cam, { limit: this.opts.limit || null, minZoom: this.opts.minZoom, maxZoom: this.opts.maxZoom });
    if (next.nodeTypes) this.typeByName = createTypes(this.opts.nodeTypes);
    if (next.theme) this.dress(next.theme);
    this.root.classList.toggle('is-readonly', this.locked);
    if (this.locked && this.tool.name !== 'hand') this.setTool?.('select');
    this.selTick++; this.model.touch(); this.theme.refresh(); this.stage.refreshAll(); this.invalidate();
  }

  // ——— 事件 ———
  on(name, fn) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(fn); return () => this.listeners.get(name)?.delete(fn); }
  fire(name, value) { for (const fn of this.listeners.get(name) || []) this.guard(() => fn(value)); }
  // 使用端的回呼丟例外，不能讓拖曳停在半路
  guard(fn) { try { return fn(); } catch (e) { console.error(e); return undefined; } }
  call(name, ...args) { return this.opts[name] ? this.guard(() => this.opts[name](...args)) : undefined; }
  say(text) { this.live.textContent = this.live.textContent === text ? text + '\u200b' : text; }
  get still() { const r = this.opts.reducedMotion; return typeof r === 'function' ? !!r() : r ?? this.motion.matches; }

  // ——— 每一幀 ———
  invalidate() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.frame); }
  frame = () => {
    this.raf = 0;
    // 此時若跑到 onRest，1 × 1 的預設視野會被當成使用者已儲存的視角。
    if (this.dead || !this.measured) return;
    const t = performance.now(), c = this.cam;
    this.input?.flush();
    if (c.moving) c.step(t);
    if (this.anim) this.stepAnim(t);
    this.autoPan(t);
    const key = `${c.x}|${c.y}|${c.zoom}`, moved = key !== this.camKey;
    this.camKey = key;
    const more = this.stage.frame(t, moved);
    this.overlay.draw();
    if (moved) this.fire('view', c.view);
    if (more || c.moving || this.anim || this.panEdge) this.invalidate();
    this.frames.push(performance.now() - t);
    if (this.frames.length > 900) this.frames.splice(0, 300);
  };

  // 拖到畫面邊緣時自動捲動，拖得越靠邊越快
  autoPan(t) {
    const ev = this.input?.last, dt = Math.min(32, t - (this.panAt || t));
    this.panAt = t; this.panEdge = false;
    if (!this.gesture?.auto || !ev) return;
    const push = (v, size) => (v < 28 ? v - 28 : v > size - 28 ? v - size + 28 : 0), dx = push(ev.x, this.cam.w), dy = push(ev.y, this.cam.h);
    if (!dx && !dy) return;
    this.panEdge = true;
    this.cam.panBy(-clamp(dx, -60, 60) * dt * 0.016, -clamp(dy, -60, 60) * dt * 0.016);
    this.gesture.move(ev);
  }

  onRest() {
    this.model.view = this.cam.view;
    this.call('onView', this.cam.view);
    this.fire('rest', this.cam.view);
    this.input?.rehover();
  }

  // ——— 查詢 ———
  typeOf(node) { return this.typeByName(node.type); }
  titleOf(node) { return this.typeOf(node).title(node); }
  isContainer(node) { return isContainer(this.typeOf(node), node); }
  isObstacle(node) { return isObstacle(this.typeOf(node), node); }
  portsOf(node) { return this.model.memo('ports:' + node.id, () => this.guard(() => this.typeOf(node).own?.ports?.(node) ?? this.opts.ports?.(node)) || null); }
  /** 走線要知道的節點資訊；rest：照真正存著的位置，不看拖到一半的 */
  infoOf(id, rest = false) {
    const node = this.model.get(id);
    if (!node || this.model.isHidden(id)) return null;
    const sh = this.typeOf(node).shapeOf?.(node);
    return { id, node, box: rest ? this.model.restBox(id) : this.model.box(id), shape: sh?.shape, shapeOpts: sh?.opts, ports: this.portsOf(node) };
  }
  cssColor(v) { return cssColor(v, 'var(--ink-3)'); }
  measureFor(node) { return makeMeasure(this.pen, this.theme.font(fontVar(node.style.font)), node.style.weight || (node.style.bold ? 700 : 400)); }
  dimmed(id) { const m = this.marks.get(id); return !!m?.dim || (this.dimOthers && !m); }
  get locked() { return !!this.opts.readOnly; }
  tol(type) { return (TOL[type] || TOL.mouse) / this.cam.zoom; }

  // 點到節點的哪裡：'solid' 實心處、'hollow' 沒填色的中間、'grip' 容器的把手、'body' 容器的空白處
  touch(node, p, tol) {
    const box = this.model.box(node.id), type = this.typeOf(node);
    if (!inRotBox(p, box, tol)) return null;
    const l = toLocal(box, p), live = { ...node, w: box.w, h: box.h };
    if (type.ink) return polylineDist(l, inkPoints(live)) <= inkRadius(live) + tol ? 'solid' : null;
    if (node.type === 'path') { const pts = flattenPath(node.data, box.w, box.h); return polylineDist(l, pts) <= (node.style.strokeWidth ?? 2) / 2 + tol || (!type.hollow(node) && inPolygon(l, pts)) ? 'solid' : null; }
    if (this.isContainer(node)) { const g = type.grip?.(node, box), edge = Math.max(tol, 6 / this.cam.zoom); return !g || (l.x >= g.x && l.y >= g.y && l.x <= g.x + g.w && l.y <= g.y + g.h) || l.x < edge || l.y < edge || l.x > box.w - edge || l.y > box.h - edge ? 'grip' : 'body'; }
    const sh = type.shapeOf?.(node), hit = sh ? shapeHit(sh.shape, box.w, box.h, l, Math.max(tol, 4 / this.cam.zoom), sh.opts) : 'fill';
    return hit === 'fill' && type.hollow?.(node) ? 'hollow' : hit ? 'solid' : null;
  }

  /** 這個位置最上面是什麼 → { node, part } ｜ { edge } ｜ null。skip：要略過的節點（正在拖的） */
  pick(p, { pointer = 'mouse', skip = null, edges = true } = {}) {
    const tol = this.tol(pointer), ranks = this.model.ranks(), near = this.model.index.query({ x: p.x - tol, y: p.y - tol, w: tol * 2, h: tol * 2 }).filter((id) => !skip?.has(id) && !this.model.isHidden(id)).sort((a, b) => ranks.get(b) - ranks.get(a));
    const over = edges ? this.wires.at(p, tol) : null;
    if (over && this.wires.isOver(over)) return { edge: over };
    // 先看有沒有剛好點在上面的，手指點不準時再放寬；不然旁邊的小東西會搶走
    let soft = null;
    for (const slack of pointer === 'mouse' ? [0] : [0, tol * 0.7]) {
      for (const id of near) {
        const node = this.model.get(id), part = this.touch(node, p, this.typeOf(node).ink || node.type === 'path' ? tol : slack);
        if (part === 'solid' || part === 'grip') return { node, part };
        if (part && !soft) soft = { node, part };
      }
      if (soft) break;
    }
    return over ? { edge: over } : soft;
  }

  // ——— 選取 ———
  /** ids 可以是節點或群組；add 加選、toggle 切換、exact 直接選到成員不往外找群組、quiet 先不通知使用端 */
  select(ids, { edges = [], add = false, toggle = false, exact = false, quiet = false } = {}) {
    if (this.freshEdge) { this.freshEdge = null; this.overlay.touch(); }
    const want = [...new Set((ids || []).filter((id) => this.model.get(id) && !this.model.isHidden(id)).map((id) => (exact ? id : this.model.unitOf(id, this.scopeFor(id)))))];
    let next = add || toggle ? new Set(this.sel) : new Set(), nextEdges = add || toggle ? new Set(this.edgeSel) : new Set();
    for (const id of want) if (toggle && next.has(id)) next.delete(id); else next.add(id);
    for (const id of edges) if (this.model.edge(id)) { if (toggle && nextEdges.has(id)) nextEdges.delete(id); else nextEdges.add(id); }
    next = new Set(this.model.units(next));
    const same = next.size === this.sel.size && nextEdges.size === this.edgeSel.size && [...next].every((id) => this.sel.has(id)) && [...nextEdges].every((id) => this.edgeSel.has(id));
    if (exact && want.length) this.scope = this.model.get(want[0]).groupId;
    else if (this.scope && ![...next].some((id) => this.model.inGroup(id, this.scope))) this.scope = null;
    if (same) { if (!quiet && this.selDirty) this.tellSelect(); return; }
    this.selTick++;
    const touched = new Set([...this.sel, ...next].filter((id) => this.sel.has(id) !== next.has(id)));
    this.sel = next; this.edgeSel = nextEdges;
    this.stage.flagged(this.model.expand(touched));
    this.stage.dirty(); this.invalidate();
    if (quiet) this.selDirty = true; else this.tellSelect();
  }
  scopeFor(id) { return this.scope && this.model.inGroup(id, this.scope) ? this.scope : null; }
  tellSelect() {
    this.selDirty = false;
    const ids = [...this.sel], edges = [...this.edgeSel];
    this.call('onSelect', ids, { edges });
    this.fire('select', { ids, edges });
    this.sayCount();
  }
  sayCount() {
    const n = this.sel.size, e = this.edgeSel.size;
    if (n === 1 && !e) { const node = this.model.get([...this.sel][0]); this.say(`已選取 ${this.titleOf(node)}`); } else if (n || e) this.say(`已選取 ${n ? n + ' 個節點' : ''}${n && e ? '、' : ''}${e ? e + ' 條連線' : ''}`);
  }
  selBoxes() { return [...this.sel].map((id) => this.model.box(id)).filter(Boolean); }
  selectionBox() { return this.selBox || selectionBox(this.selBoxes()); }
  // 選取框在畫面上的位置（給使用端放浮動工具列）
  selectionRect() {
    const list = [...this.edgeSel].map((id) => this.wires.route(id, { live: this.liveEdges.has(id) })?.box), b = this.selectionBox(), u = unionBoxes([b && aabb(b), ...list].filter(Boolean));
    return u && this.cam.boxToScreen(u);
  }
  // 外框、泳道裡面裝著東西，轉了會和裡面的格線對不起來，所以不給轉
  canRotate(units = this.movable()) { return units.length > 0 && this.model.expand(units).every((id) => { const n = this.model.get(id); return this.typeOf(n).rotate !== false && !this.isContainer(n); }); }
  // 真的可以動的：鎖住的不算
  movable(ids = this.sel) { return this.locked ? [] : this.model.units(ids).filter((id) => !this.model.isLocked(id)); }

  // ——— 改動 ———
  /** 一次操作 → 套用、整理群組外框、通知使用端一次 */
  commit(patches, label) {
    this.keys?.settle();
    if (this.locked || !patches?.length) return [];
    let done = this.model.apply(patches);
    if (!done.length) return [];
    done = [...done, ...this.model.settleGroups(done)];
    this.after(done);
    // 新增後還在輸入第一次文字的節點，等輸入完再一起算成一次「新增」
    if (this.draft && done.every((p) => p.kind === 'node' && p.id === this.draft)) return done;
    this.flushDraft();
    this.report(done, label);
    return done;
  }
  /** 好幾步其實是同一次操作（換字級之後還要調整文字框）：中間先收著，最後只通知一次 */
  together(label, fn) {
    if (this.bundle) return fn();
    this.bundle = [];
    try { return fn(); } finally { const all = this.bundle; this.bundle = null; this.report(all, label); }
  }
  report(patches, label) {
    if (!patches.length) return;
    if (this.bundle) { this.bundle.push(...patches); return; }
    this.history?.push(patches, label);
    this.call('onChange', patches, { label, inverse: invert(patches) });
    this.fire('change', { patches, label });
  }
  // 復原、別台裝置同步進來的改動：套用但不再往外送。回傳反向
  applyQuiet(patches) {
    this.flushDraft();
    const done = this.model.apply(patches);
    if (done.length) this.after(done);
    return invert(done);
  }
  after(done) {
    this.wires.touch(done); this.stage.changed(done);
    const gone = done.some((p) => p.op === 'del') || done.some((p) => p.op === 'set' && 'hidden' in p.value);
    if (gone) this.dropMissing();
    this.fire('doc'); this.input?.rehover(); this.invalidate();
  }
  dropMissing() {
    const ok = (id) => this.model.get(id) && !this.model.isHidden(id);
    if (this.edit && !ok(this.edit.id)) { this.edit = null; this.draft = null; this.fire('edit', null); }
    if (this.mode?.id && !ok(this.mode.id)) this.endMode(false);
    if (this.linkFrom?.node && !ok(this.linkFrom.node)) this.linkFrom = null;
    // 正在拖的東西被別台裝置刪掉了：這次拖曳就不算
    if ([...this.moving].some((id) => !this.model.get(id))) { this.input?.cancel(); this.keys?.drop(); this.finishAnim(); this.endLive(); }
    if (this.scope && !this.model.get(this.scope)) this.scope = null;
    if (this.focusId && !ok(this.focusId)) { this.focusId = null; if (!this.root.contains(document.activeElement) || document.activeElement === document.body) this.root.focus({ preventScroll: true }); }
    const nodes = [...this.sel].filter(ok), edges = [...this.edgeSel].filter((id) => this.model.edge(id));
    if (nodes.length !== this.sel.size || edges.length !== this.edgeSel.size) { this.sel = new Set(nodes); this.edgeSel = new Set(edges); this.selTick++; this.tellSelect(); }
  }

  setDoc(doc, { keepView = true } = {}) {
    this.input?.cancel(); this.keys?.settle(); this.finishEdit(true); this.endMode?.(true); this.links?.dropPending();
    const view = this.measured ? this.cam.view : this.model.view, changed = this.model.reload(doc);
    this.wires.reset();
    for (const id of [...this.stage.views.keys()]) if (!this.model.get(id)) this.stage.unmount(id);
    this.stage.reloaded(changed);
    this.dropMissing();
    if (!keepView) {
      this.pendingFit = null;
      if (doc?.view) this.cam.set(doc.view); else this.fitContent(0);
    } else this.model.view = view;
    this.fire('doc'); this.input?.rehover(); this.invalidate();
  }

  // ——— 拖曳中的暫時位置 ———
  startLive(ids) {
    this.finishAnim();
    this.moving = new Set(ids); this.liveEdges = new Set(); this.shift = null;
    for (const id of ids) { let up = id; while (up) { for (const e of this.model.edgesOf(up)) this.liveEdges.add(e); up = this.model.get(up)?.groupId; } }
    this.stage.dirty();
  }
  preview(map) { this.model.setPreview(map); this.stage.previewed(map ? map.keys() : this.moving); this.invalidate(); }
  endLive() {
    const ids = [...this.moving];
    this.model.setPreview(null); this.moving = new Set(); this.liveEdges = new Set(); this.liveEnds = null; this.shift = null; this.guides = []; this.badge = null; this.dropId = null; this.selBox = null;
    if (this.copying) { this.copying = false; this.stage.ghost(null); }
    this.stage.previewed(ids); this.stage.dirty(); this.invalidate();
  }

  // 整理、對齊之後讓節點滑到新位置，看得出誰去了哪裡（資料已經存好，這裡只是動畫）
  glide(before, ms = 260) {
    const ids = [...before.keys()].filter((id) => this.model.get(id));
    if (this.still || !ids.length || ids.length > GLIDE_MAX) return;
    this.startLive(ids);
    this.anim = { from: before, ids, start: performance.now(), ms };
    this.stepAnim(this.anim.start);
  }
  stepAnim(t) {
    const a = this.anim, k = ease(clamp((t - a.start) / a.ms, 0, 1));
    if (k >= 1) return this.finishAnim();
    const map = new Map();
    for (const id of a.ids) {
      const f = a.from.get(id), n = this.model.get(id);
      if (n) map.set(id, { x: lerp(f.x, n.x, k), y: lerp(f.y, n.y, k), w: lerp(f.w, n.w, k), h: lerp(f.h, n.h, k), rot: (f.rot || 0) + normDeg((n.rot || 0) - (f.rot || 0)) * k });
    }
    this.preview(map);
  }
  finishAnim() { if (!this.anim) return; this.anim = null; this.endLive(); }

  // ——— 編輯 ———
  startEdit(id, { selectAll = false, draft = false } = {}) {
    const node = this.model.get(id);
    if (!node || this.locked || !this.typeOf(node).editable || this.model.isLocked(id)) return false;
    if (this.edit?.id === id) return true;
    this.finishEdit(true);
    if (draft) this.draft = id;
    const type = this.typeOf(node), built = type.built && !type.own?.render, field = built ? editField(node) : null;
    if (node.type === 'path') return this.guard(() => this.editPath?.(id));
    this.select([id], { exact: true });
    const old = field ? String(node.data[field.slice(5)] ?? '') : null;
    this.edit = { id, field, old, value: old, selectAll, box: null, input: (v, size) => this.editInput(v, size), finish: () => this.finishEdit(true), cancel: () => this.finishEdit(false) };
    this.focusId = id;
    this.showForEdit(id);
    // 立刻畫出輸入框並取得焦點，不能等下一幀（手機鍵盤只認手指動作的當下）
    this.stage.update(this.stage.mount(id));
    this.fire('edit', id); this.call('onEdit', this.model.get(id), true);
    this.invalidate();
    return true;
  }
  editInput(value, size) {
    const e = this.edit, node = e && this.model.get(e.id);
    if (!node) return;
    e.value = value;
    const box = this.roomFor(node, value, size), now = this.model.box(e.id);
    if (Math.abs(box.h - now.h) > 0.5 || Math.abs(box.w - now.w) > 0.5) { e.box = box; this.preview(new Map([[e.id, box]])); }
    this.invalidate();
  }
  // 文字節點跟著內容長高（自動寬度的也跟著變寬）；便利貼字縮到最小還放不下，才往下長，不讓字被切掉
  roomFor(node, text, size) {
    const plain = { x: node.x, y: node.y, w: node.w, h: node.h, rot: node.rot };
    if (node.type === 'text') return sizeFromTop(plain, node.data.autoW ? size.w : node.w, size.h, { center: 0.5, right: 1 }[node.style.align] || 0);
    if (node.type === 'sticky') return sizeFromTop(plain, node.w, Math.max(node.h, stickyNeedsHeight({ ...node, data: { ...node.data, text } }, node, this.measureFor(node))));
    return plain;
  }
  finishEdit(save = true) {
    const e = this.edit;
    if (!e) return;
    this.edit = null; this.model.setPreview(null);
    const node = this.model.get(e.id), hadFocus = this.root.contains(document.activeElement) && document.activeElement !== this.root;
    if (node) {
      const value = {};
      if (save && e.field && e.value !== e.old) Object.assign(value, { [e.field]: e.value }, e.box && boxPatches(this.model, new Map([[e.id, e.box]]))[0]?.value);
      const empty = this.draft === e.id && node.type === 'text' && !String(save ? e.value ?? '' : e.old ?? '').trim();
      // 點了文字工具卻沒打字：當作沒發生，不留下看不見的空節點，也不佔一次復原
      if (empty) { this.draft = null; this.after(this.model.apply([{ op: 'del', kind: 'node', id: e.id }])); } else {
        if (Object.keys(value).length) this.commit([{ op: 'set', kind: 'node', id: e.id, value }], '編輯' + this.typeOf(node).label);
        this.flushDraft();
        const v = this.stage.views.get(e.id);
        if (v) this.stage.update(v);
      }
    }
    this.call('onEdit', this.model.get(e.id), false); this.fire('edit', null);
    if (hadFocus) this.focusBack(e.id);
    if (this.editView) { const v = this.editView; this.editView = null; if (!this.still) this.cam.flyTo(v, { now: performance.now(), ms: 240 }); else this.cam.set(v); }
    this.invalidate();
  }
  focusBack(id) { const v = this.stage.views.get(id); (v ? v.el : this.root).focus({ preventScroll: true }); }
  flushDraft() {
    const id = this.draft, node = id && this.model.get(id);
    this.draft = null;
    if (node) this.report([{ op: 'add', kind: 'node', id, value: node, at: this.model.seq.get(id) }, ...[...this.model.edgesOf(id)].map((e) => ({ op: 'add', kind: 'edge', id: e, value: this.model.edge(e), at: this.model.seq.get(e) }))], '新增' + this.typeOf(node).label);
  }

  // 手機上縮得很小時根本看不清楚在打什麼：編輯期間先放大，結束再回到原本的視野
  showForEdit(id) {
    const b = aabb(this.model.box(id)), node = this.model.get(id), px = (node.style.fontSize || 15) * this.cam.zoom, small = this.cam.w < 700 && px < 11;
    if (small) { this.editView = this.cam.view; this.fly(this.cam.centerView(b.x + b.w / 2, b.y + b.h / 2, clamp(15 / (node.style.fontSize || 15), 0.5, Math.max(0.5, (this.cam.w - 40) / b.w)))); return; }
    const v = this.cam.revealView(b);
    if (v) this.fly(v);
  }

  // ——— 鏡頭 ———
  fly(view, ms = 280) {
    if (!this.measured) {
      this.pendingFit = null;
      this.cam.set(view);
      this.model.view = this.cam.view;
      return;
    }
    this.cam.flyTo(view, { now: performance.now(), ms: this.still ? 0 : ms });
    this.invalidate();
  }
  contentBox(ids = null) {
    const list = ids ? this.model.expand(ids) : [...this.model.nodes.keys()], boxes = [];
    for (const id of list) { const n = this.model.get(id); if (n && n.type !== 'group' && !this.model.isHidden(id)) boxes.push(this.model.box(id)); }
    if (!ids) for (const e of this.model.edges.values()) for (const end of [e.from, e.to]) if (!end.node) boxes.push({ x: end.x, y: end.y, w: 0, h: 0 });
    return unionBoxes(boxes);
  }
  fitContent(ms = 280, ids = null, opts) {
    if (!this.measured) { this.pendingFit = { ids, opts }; return; }
    const b = this.contentBox(ids);
    this.fly(b ? this.cam.fitView(b, opts) : { x: 0, y: 0, zoom: 1 }, ms);
  }

  // ——— 走訪順序 ———
  tabOrder() {
    return this.model.memo('tab', () => {
      const under = (parent) => {
        const items = [];
        for (const n of this.model.nodes.values()) if (n.type !== 'group' && this.model.parentOf(n.id) === parent && !this.model.isHidden(n.id) && !this.typeOf(n).ink && n.type !== 'path') items.push({ id: n.id, box: aabb(n) });
        return readingOrder(items).flatMap((i) => [i.id, ...(this.model.childrenOf(i.id).size ? under(i.id) : [])]);
      };
      return under(null);
    });
  }
  focusNode(id, { select = true } = {}) {
    if (!this.model.get(id)) return;
    this.focusId = id;
    const v = this.stage.mount(id);
    v.el.focus({ preventScroll: true });
    if (select) this.select([id], { exact: true });
    const to = this.cam.revealView(aabb(this.model.box(id)), 40);
    if (to) this.fly(to, 200);
    this.invalidate();
  }

  imageReady(key) {
    for (const [id, v] of this.stage.views) if (v.node?.type === 'image' && this.images.keyOf(v.node) === key) this.stage.stale.add(id);
    this.stage.under.dirty = true; this.invalidate();
  }

  destroy() {
    if (this.dead) return;
    this.finishEdit(true); this.flushDraft();
    this.dead = true;
    cancelAnimationFrame(this.raf);
    for (const fn of this.off) this.guard(fn);
    this.stage.destroy(); this.images.destroy(); this.listeners.clear(); this.root.remove();
  }
}
