// 心智圖的舞台：排版、動畫、鏡頭、手勢、拖曳換位置、直接在節點上打字。資料的改動一律交給 MindEditor。
import { Camera, clamp, lerp } from './camera.mjs';
import { attachGestures, wheelFactor } from './gesture.mjs';
import { readTheme, watchTheme, needHand } from './theme.mjs';
import { loadIcons, SvgPen, toPng } from './pen.mjs';
import { forgetWidths } from './text.mjs';
import { css, mix } from './color.mjs';
import { buildMap, paintMap, paintNode, foldSpot, newMemo, still } from './mind-draw.mjs';
import { dropSlots, pickSlot, family } from './mind-drop.mjs';
import { update } from './mind-ops.mjs';

const GLIDE = 95;                                                                 // 節點移到新位置的時間常數（毫秒）
const near = (a, b, d) => Math.abs(a - b) < d;

export class MindStage {
  // input 是一直都在的 <textarea>：iOS 要在手指放開的同一刻 focus 才會跳鍵盤；電腦上選到節點就先待命，注音打的第一個字才不會掉
  constructor(root, canvas, input, editor, on) {
    Object.assign(this, { root, canvas, input, editor, on, pen: canvas.getContext('2d'), camera: new Camera({ min: 0.12, max: 3 }), memo: newMemo(), pose: new Map(), options: {}, map: null, hover: null, editing: null, drag: null, awake: 0, last: 0, visible: true, ready: false, auto: true, touch: false });
    this.theme = readTheme(root);
    this.camera.limits = () => this.map?.bounds;
    this.offs = [watchTheme((fonts) => this.retheme(fonts)), attachGestures(canvas, this.handlers(), { embed: () => !!this.options.embed })];
    const sizes = new ResizeObserver(() => this.resize()), eyes = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.wake(); });
    sizes.observe(root); eyes.observe(root); this.offs.push(() => sizes.disconnect(), () => eyes.disconnect());
    const vv = window.visualViewport, move = () => this.keyboard(); vv?.addEventListener('resize', move); vv?.addEventListener('scroll', move); this.offs.push(() => { vv?.removeEventListener('resize', move); vv?.removeEventListener('scroll', move); });
    const listen = (type, fn) => { input.addEventListener(type, fn); this.offs.push(() => input.removeEventListener(type, fn)); };
    // 點畫布時不要讓瀏覽器把焦點搬走，不然下一個字就打不進來
    const stay = (e) => e.preventDefault(); canvas.addEventListener('mousedown', stay); this.offs.push(() => canvas.removeEventListener('mousedown', stay));
    listen('input', () => this.typed()); listen('compositionstart', () => this.typed(true)); listen('blur', () => this.left());
    loadIcons()?.then(() => this.wake());
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.awake); for (const off of this.offs) off(); }

  // ---------- 資料 → 位置 ----------
  set(options) {
    const before = this.options, first = !this.map; this.options = options;
    if (!first && (before.structure !== options.structure || before.spacing !== options.spacing || before.textScale !== options.textScale)) this.auto = true;
    if (before.tones !== options.tones) this.memo.slots.clear();
    this.refresh();
    if (options.look === 'hand' && before.look !== 'hand') needHand(this.theme).then(() => { if (!this.dead) this.retheme(true); });      // 字體換上來後寬度不同，要重排
  }
  // 正在打的字先當成已經存了來排版，框會跟著字變大
  tree() { const e = this.editing; return e ? update(this.editor.tree, e.id, { text: e.text }) : this.editor.tree; }
  refresh() {
    const { options: o, camera: c } = this, old = this.map, tree = this.tree();
    this.map = buildMap(tree, { ...o, narrow: c.w < 560 }, this.theme, this.memo);
    const calm = this.theme.calm || !old, seen = new Set();
    for (const i of this.map.items) {
      seen.add(i.id); if (this.pose.has(i.id)) continue;
      const from = this.pose.get(i.parent); this.pose.set(i.id, calm || !from ? { x: i.cx, y: i.cy, a: calm ? 1 : 0 } : { x: from.x, y: from.y, a: 0 });
    }
    for (const id of [...this.pose.keys()]) if (!seen.has(id)) this.pose.delete(id);
    if (this.hover && !seen.has(this.hover)) this.hover = null;
    this.moving = true; this.wake();
  }
  resize() {
    const w = this.root.clientWidth, h = this.root.clientHeight, k = Math.min(3, window.devicePixelRatio || 1); if (!w || !h) return;
    const narrow = this.camera.w < 560; this.k = k; this.canvas.width = Math.round(w * k); this.canvas.height = Math.round(h * k); this.camera.size(w, h);
    if (this.map && narrow !== (w < 560) && this.options.structure === 'timeline') this.refresh();
    if (!this.ready || this.auto) this.home(0); else if (this.editing) this.showEdit();
    this.ready = true; if (this.awake) cancelAnimationFrame(this.awake); this.awake = 0; this.tick(performance.now());
  }
  retheme(fonts) { if (fonts) { forgetWidths(); this.memo.stamp = ''; } const next = readTheme(this.root); if (!fonts && next.key === this.theme.key) return; this.theme = next; this.memo.tints.clear(); if (this.map) this.refresh(); this.on.theme?.(); }

  // ---------- 每一格 ----------
  wake() { if (!this.awake && !this.dead) this.awake = requestAnimationFrame((t) => this.tick(t)); }
  tick(now) {
    this.awake = 0; if (this.dead || !this.visible || !this.map || !this.k) return;
    const dt = clamp(now - this.last, 1, 50); this.last = now;
    if (Math.min(3, window.devicePixelRatio || 1) !== this.k) { this.resize(); return; }
    const flying = this.camera.step(now), edge = this.drag && this.edgePan(dt), moving = this.moving && this.glide(dt); this.moving = moving;
    this.draw(); if (this.editing || this.input === document.activeElement) this.placeInput();
    this.on.frame?.();
    if (flying || moving || edge) this.wake();
  }
  glide(dt) {
    const k = this.theme.calm ? 1 : 1 - Math.exp(-dt / GLIDE); let moving = false;
    for (const i of this.map.items) {
      const p = this.pose.get(i.id); if (p.x === i.cx && p.y === i.cy && p.a === 1) continue;
      p.x = near(p.x, i.cx, 0.2) ? i.cx : lerp(p.x, i.cx, k); p.y = near(p.y, i.cy, 0.2) ? i.cy : lerp(p.y, i.cy, k); p.a = p.a > 0.98 ? 1 : lerp(p.a, 1, k); moving = true;
    }
    return moving;
  }
  draw() {
    const { pen, k, camera: c, editor, drag, theme } = this, folds = new Set();
    pen.setTransform(k, 0, 0, k, 0, 0); pen.globalAlpha = 1; pen.clearRect(0, 0, c.w, c.h);
    pen.setTransform(k * c.z, 0, 0, k * c.z, k * (c.w / 2 - c.x * c.z), k * (c.h / 2 - c.y * c.z));
    // 收合鈕平常不出現：選到的、滑過的才有（已經收起來的一直都有）
    for (const id of [editor.select, this.hover]) { const i = this.map.at.get(id); if (i?.node.children?.length) folds.add(id); }
    const pose = (id) => this.pose.get(id);
    paintMap(pen, this.map, { theme, pose, select: editor.select, hover: drag ? null : this.hover, dim: drag?.dim, editing: this.editing?.id, box: c.visible(), folds });
    if (drag?.moved) this.drawDrag(pen);
  }
  // 拿在手上的位置：滑鼠往右下讓一點，手指往上讓一點，要放的地方才不會被自己擋住
  inHand({ p, dx, dy }) { const w = this.camera.toWorld(p.x + (p.touch ? 0 : 14), p.y + (p.touch ? -26 : 18)); return { x: w.x + dx, y: w.y + dy }; }
  drawDrag(pen) {
    const { drag, map, theme } = this, k = map.k, item = map.at.get(drag.id), s = drag.slot;
    // 手上拿著的那一塊半透明，後面要放的地方才看得到；底下還有幾個就寫個數字
    const n = drag.dim.size - 1, ghost = this.inHand(drag);
    pen.globalAlpha = 0.86; paintNode(pen, item, ghost, map, { theme });
    if (n > 0) { const r = 10 * k, x = ghost.x + item.w / 2 + 3 * k, y = ghost.y + item.h / 2 + 3 * k; pen.globalAlpha = 1; pen.fillStyle = css(theme.accent2); pen.beginPath(); pen.arc(x, y, r, 0, Math.PI * 2); pen.fill(); pen.fillStyle = css(theme.dark ? theme.bg : theme.ink); pen.font = `${theme.weight.medium} ${11 * k}px ${theme.font.num}`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(`+${n > 99 ? 99 : n}`, x, y + 0.5 * k); }
    pen.globalAlpha = 1;
    if (s) {
      const at = map.at.get(s.parent), p = this.pose.get(s.parent), mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2, flat = Math.abs(s.a.y - s.b.y) < 1;
      pen.strokeStyle = css(theme.accent2); pen.lineCap = 'round'; pen.lineWidth = 2.4 * k; pen.beginPath(); pen.roundRect(p.x - at.w / 2 - 4 * k, p.y - at.h / 2 - 4 * k, at.w + 8 * k, at.h + 8 * k, at.m.round + 4 * k); pen.stroke();
      // 提示線畫兩次：外面一圈底色，疊在別的節點上也看得清楚
      const line = () => { pen.beginPath(); if (flat) { const from = Math.abs(s.a.x - p.x) < Math.abs(s.b.x - p.x) ? s.a : s.b, dir = from === s.a ? 1 : -1, len = clamp(Math.abs(s.b.x - s.a.x), 40 * k, 90 * k); pen.moveTo(from.x, my); pen.lineTo(from.x + dir * len, my); } else { pen.moveTo(mx + (s.a.x - mx) * 0.9, my + (s.a.y - my) * 0.9); pen.lineTo(mx + (s.b.x - mx) * 0.9, my + (s.b.y - my) * 0.9); } pen.stroke(); };
      pen.strokeStyle = css(theme.bg); pen.lineWidth = 9 * k; line(); pen.strokeStyle = css(theme.dark ? theme.accent : mix(theme.accent2, theme.ink, 0.12)); pen.lineWidth = 5 * k; line();
      if (s.into) { pen.fillStyle = css(mix(theme.bg, theme.accent, 0.5)); pen.globalAlpha = 0.35; pen.beginPath(); pen.roundRect(p.x - at.w / 2, p.y - at.h / 2, at.w, at.h, at.m.round); pen.fill(); pen.globalAlpha = 1; }
    }
  }

  // ---------- 鏡頭 ----------
  box(id) { const i = this.map.at.get(id); return i && { x: i.cx - i.w / 2, y: i.cy - i.h / 2, w: i.w, h: i.h }; }
  fly(view, ms = 360) { if (!view) return; this.camera.fly(view, performance.now(), this.theme.calm ? 0 : ms); this.wake(); }
  // 看全部；太大塞不下（字會小到看不清楚）就看中心主題附近
  home(ms = 360) {
    this.auto = true; if (!this.map) return; const c = this.camera, all = c.fit(this.map.bounds, { pad: 30, max: 1.15 }), least = 0.5;
    const { structure } = this.options, b = this.map.bounds, lean = { right: 1, timeline: 1, left: -1, fishbone: -1 }[structure] || 0, z = Math.max(least, 0.72), down = { org: 1, up: -1 }[structure] || (structure === 'timeline' && this.map.dir === 'v' ? 1 : 0);
    const root = this.map.items[0], room = { x: c.w / 2 / z - root.w / 2 - 26, y: c.h / 2 / z - root.h / 2 - 26 };
    const v = all.z >= least || this.options.wholeAlways ? all : c.center(clamp(lean * room.x, b.x, b.x + b.w), clamp(down * room.y, b.y, b.y + b.h), z);
    if (ms) this.fly(v, ms); else { c.stop(); c.set(v); this.wake(); }
  }
  // 收合、打開會重排整張圖：讓那個節點留在原地，其他的自己滑過去
  fold(id = this.editor.select, want) {
    const was = this.map.at.get(id), c = this.camera; this.editor.fold(id, want); const now = this.map.at.get(id); if (!was || !now || was === now) return;
    const dx = now.cx - was.cx, dy = now.cy - was.cy; for (const p of this.pose.values()) { p.x += dx; p.y += dy; }
    this.auto = false; c.stop(); c.set({ x: c.x + dx, y: c.y + dy, z: c.z }); this.wake();
  }
  whole() { this.auto = true; this.fly(this.camera.fit(this.map.bounds, { pad: 30, max: 1.15 })); }
  zoomBy(k) { const c = this.camera; this.auto = false; this.fly({ x: c.x, y: c.y, z: c.z * k }, 200); }
  reveal(id, ms = 260) { const b = this.box(id), v = b && this.camera.reveal({ x: b.x - 14, y: b.y - 6, w: b.w + 28, h: b.h + 12 }, 14); if (v) { this.auto = false; this.fly(v, ms); } }
  // 面板蓋到選到的節點時讓開，改顏色、寫備註時才看得到是哪一個
  dodge(r) {
    const b = this.box(this.editor.select), v = b && this.camera.dodge(b, r); if (v) { this.auto = false; this.fly(v, 260); }
  }
  edgePan(dt) {
    const { p } = this.drag, c = this.camera, push = (v, size) => (v < 44 ? (44 - v) / 44 : v > size - 44 ? -(v - size + 44) / 44 : 0), dx = clamp(push(p.x, c.w), -1, 1) * dt * 0.55, dy = clamp(push(p.y, c.h), -1, 1) * dt * 0.55;
    if (!this.drag.moved || (!dx && !dy)) return false; this.auto = false; c.pan(dx, dy); this.aim(); return true;
  }
  // 螢幕鍵盤蓋住多少：工具列與鏡頭都要讓開
  keyboard() {
    const vv = window.visualViewport, r = this.root.getBoundingClientRect(), hidden = vv && this.touch && this.editing ? clamp(r.bottom - (vv.offsetTop + vv.height), 0, r.height * 0.8) : 0;
    if (Math.abs(hidden - (this.covered || 0)) < 2) return; this.covered = hidden; this.root.style.setProperty('--kb', `${Math.round(hidden)}px`); this.on.keyboard?.(hidden);
    if (this.editing) requestAnimationFrame(() => { if (this.editing) this.showEdit(); });
  }

  // ---------- 找東西 ----------
  hit(p) {
    if (!this.map) return null; const w = this.camera.toWorld(p.x, p.y), slack = (p.touch ? 9 : 3) / this.camera.z, reach = (p.touch ? 19 : 12) / Math.min(1, this.camera.z ** 0.5); let best = null, score = Infinity;
    for (const i of this.map.items) {
      const q = this.pose.get(i.id); if (!q) continue;
      if (i.depth && (i.hidden || i.id === this.editor.select || i.id === this.hover) && i.node.children?.length) { const f = foldSpot(this.map, i, q), d = Math.hypot(f.x - w.x, f.y - w.y), inside = Math.abs(w.x - q.x) < i.w / 2 && Math.abs(w.y - q.y) < i.h / 2; if (d < reach && !inside) return { id: i.id, part: 'fold' }; }
      const dx = Math.max(0, Math.abs(w.x - q.x) - i.w / 2), dy = Math.max(0, Math.abs(w.y - q.y) - i.h / 2), d = Math.hypot(dx, dy); if (d < slack && d < score) { score = d; best = i; }
    }
    if (!best) return null;
    return { id: best.id, part: markAt(best, w.x - this.pose.get(best.id).x + best.w / 2, p.touch) || 'node' };
  }
  setHover(p) {
    const at = p && !this.drag ? this.hit(p) : null, id = at?.id ?? null; this.canvas.style.cursor = at ? (at.part === 'node' && !this.editor.readOnly ? 'default' : 'pointer') : 'grab';
    if (id !== this.hover) { this.hover = id; this.wake(); }
  }

  // ---------- 手勢 ----------
  handlers() {
    const c = this.camera, free = () => { this.auto = false; };
    return {
      down: (p) => { c.stop(); this.touch = p.touch; this.root.dataset.by = 'pointer'; if (this.editing && this.hit(p)?.id !== this.editing.id) this.commit(); if (!p.touch && !this.editor.readOnly) this.ready_(); else if (!this.editing) this.root.focus({ preventScroll: true }); },
      grab: (p) => { const at = this.hit(p); return at && at.part !== 'fold' && at.id !== this.editor.tree.id && !this.editor.readOnly ? at : null; },
      // 手指：先選到或長按才拿得起來，不然那一劃是要移動畫面
      lift: (t, p) => !p.touch || t.id === this.editor.select,
      press: (p, t) => { if (!t) { this.on.menu?.(p, this.hit(p)?.id ?? null); return ''; } this.editor.pick(t.id); return 'drag'; },
      dragStart: (t, p) => this.pickUp(t.id, p), dragMove: (t, p) => this.carry(p), dragEnd: (t, p, cancelled) => this.putDown(p, cancelled),
      pan: (dx, dy) => { free(); c.pan(dx, dy); this.wake(); }, panEnd: (vx, vy) => { if (!this.theme.calm) c.throw(vx, vy, performance.now()); this.wake(); },
      pinch: (p, k, dx, dy) => { free(); c.zoomAt(p.x, p.y, c.z * k); c.pan(dx, dy); this.wake(); },
      wheel: (p, { dx, dy, zoom }) => { free(); if (zoom || this.options.wheel === 'zoom') c.zoomAt(p.x, p.y, c.z * wheelFactor(dy || dx, zoom)); else c.pan(-dx, -dy); this.wake(); },
      tap: (p, n) => this.tap(p, n), context: (p) => { const at = this.hit(p); if (at) this.editor.pick(at.id); this.on.menu?.(p, at?.id ?? null); },
      hover: (p) => this.setHover(p)
    };
  }
  tap(p, n) {
    const at = this.hit(p), was = this.editor.select;
    if (!at) { this.editor.pick(null); this.wake(); return; }
    if (at.part === 'fold') { this.fold(at.id); return; }
    this.editor.pick(at.id); this.wake();
    if (at.part === 'done') { this.editor.toggleDone(at.id); return; }
    if (at.part === 'link') { this.on.link?.(at.id); return; }
    if (at.part === 'note') { this.on.note?.(at.id); return; }
    if (this.editor.readOnly && this.editor.node?.link) { this.on.link?.(at.id); return; }              // 只能看的時候，整個節點就是一個連結
    if (!this.editor.readOnly && (p.touch ? was === at.id : n === 2)) this.edit(at.id);
  }

  // ---------- 拖曳 ----------
  pickUp(id, p) { const w = this.camera.toWorld(p.x, p.y), q = this.pose.get(id); if (!q) return; this.drag = { id, p, start: p, dx: q.x - w.x, dy: q.y - w.y, dim: family(this.map, id), slots: dropSlots(this.map, id), slot: null, moved: false }; this.editor.pick(id); this.wake(); }
  carry(p) { const d = this.drag; if (!d) return; d.p = p; if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) > (p.touch ? 8 : 4)) { d.moved = true; this.canvas.style.cursor = 'grabbing'; } if (d.moved) this.aim(); this.wake(); }
  aim() {
    const d = this.drag, w = this.camera.toWorld(d.p.x, d.p.y - (d.p.touch ? 26 : 0)), slot = pickSlot(d.slots, this.map, d.id, w, 150 / this.camera.z); d.slot = slot;
    // 停在收起來的節點上一下子就幫忙打開
    const into = slot?.into && this.map.at.get(slot.parent)?.node.collapsed ? slot.parent : null; if (into === d.wait) return;
    clearTimeout(this.opening); d.wait = into; if (into) this.opening = setTimeout(() => { if (this.drag !== d || d.wait !== into) return; this.fold(into, false); d.dim = family(this.map, d.id); d.slots = dropSlots(this.map, d.id); this.aim(); }, 700);
  }
  putDown(p, cancelled) {
    const d = this.drag; this.drag = null; clearTimeout(this.opening); this.canvas.style.cursor = ''; this.wake(); if (!d) return;
    if (!d.moved) { if (!cancelled && p.touch) this.on.menu?.(p, d.id); return; }           // 長按沒有移動：叫出選單
    if (cancelled || !d.slot) return;
    // 從手上的位置滑到新家，不是從舊家滑過去
    const at = this.inHand(d), q = this.pose.get(d.id), dx = at.x - q.x, dy = at.y - q.y; for (const id of d.dim) { const o = this.pose.get(id); if (o) { o.x += dx; o.y += dy; } }
    this.moving = true; this.editor.move(d.id, d.slot.parent, d.slot.index, { side: d.slot.side });
  }
  cancelDrag() { if (!this.drag) return false; this.drag = null; clearTimeout(this.opening); this.canvas.style.cursor = ''; this.wake(); return true; }

  // ---------- 直接在節點上打字 ----------
  ready_() { if (this.editing || this.editor.readOnly) return; this.input.value = ''; this.placeInput(); this.input.focus({ preventScroll: true }); }
  // fresh：剛新增的，沒打字就離開等於取消　　text：直接用這段字開頭（選到節點就打字）
  edit(id, { fresh = false, text, all = false } = {}) {
    if (this.editor.readOnly || !this.map.at.has(id)) return; if (this.editing) this.commit(true);
    const node = this.map.at.get(id).node, start = text ?? node.text; this.editing = { id, fresh, text: start, was: node.text }; this.editor.pick(id);
    if (text === undefined) { this.input.value = start; } this.input.classList.add('is-on'); this.showEdit(true); this.placeInput();
    if (document.activeElement !== this.input) this.input.focus({ preventScroll: true });
    if (text === undefined) { const end = this.input.value.length; this.input.setSelectionRange(all ? 0 : end, end); }
    this.refresh(); this.on.edit?.(id);
  }
  // 打字時要看得到、看得清楚：手機字太小會被瀏覽器自動放大整頁，所以先把鏡頭拉近
  showEdit(now) {
    const e = this.editing, i = e && this.map.at.get(e.id); if (!i) return; const c = this.camera, need = this.touch ? 16.2 / i.m.size : 0.62;
    // 鍵盤還沒彈出來時不知道多高，先猜一個，節點才不會被蓋住再跳上來
    c.inset.bottom = (this.covered || (this.touch ? Math.min(320, c.h * 0.42) : 0)) + (this.dock || 0);
    const target = c.z < need ? c.center(i.cx, i.cy, need) : c.reveal({ x: i.cx - i.w / 2 - 16, y: i.cy - i.h / 2 - 8, w: i.w + 32, h: i.h + 16 }, 14); if (!target) return;
    this.auto = false; if (now && this.touch) { c.stop(); c.set(target); this.wake(); } else this.fly(target, 240);
  }
  placeInput() {
    const id = this.editing?.id ?? this.editor.select, i = this.map?.at.get(id), q = i && this.pose.get(id), s = this.input.style, c = this.camera; if (!q) return;
    const m = i.m, z = c.z, x = c.sx(q.x - i.w / 2 + m.textX), y = c.sy(q.y - (m.lines.length * m.lh) / 2), size = this.touch ? Math.max(16, m.size * z) : m.size * z, w = Math.max(m.textW * z + 3, size * 1.2) + (this.editing ? 2 : 0);
    s.transform = `translate(${x}px, ${y}px)`; s.width = `${w}px`; s.height = `${Math.max(m.lines.length * m.lh * z + 2, size * 1.3)}px`; s.font = `${m.weight} ${size}px/${m.lh * z}px ${m.family}`;
    s.color = this.editing ? css(this.inkOn(i)) : 'transparent';
  }
  inkOn(i) { const t = this.theme; return i.depth ? (this.map.look === 'bubble' && i.depth === 1 ? hexed(i.tint.onSolid) : t.ink) : this.map.look === 'box' ? t.bg : this.map.look === 'line' || this.map.look === 'hand' ? t.ink : t.accentInk; }
  typed(composing) {
    if (!this.editing) { const id = this.editor.select; if (!id || this.editor.readOnly) { this.input.value = ''; return; } this.edit(id, { text: composing ? '' : this.input.value }); if (composing) return; }
    this.editing.text = this.input.value; this.refresh(); this.showEdit();
  }
  // 存起來。回傳還在不在（空的新節點會消失）。stay：馬上要改下一個，鍵盤先不要收
  commit(stay = false) {
    const e = this.editing; if (!e) return true; this.stopEdit(stay); const text = e.text.replace(/\s+$/g, '').replace(/^\s*\n/, '');
    if (e.fresh && !text) { this.editor.forget(); return false; }
    if (text !== e.was) this.editor.setText(e.id, text); else this.refresh();
    return true;
  }
  // 焦點離開就存。離開常常是畫面正在重繪時發生的（面板打開、元件被拿掉），等這一輪畫完再通知外面，外面才不會在重繪中又重繪
  left() { const e = this.editing; if (e && !this.holdBlur) queueMicrotask(() => { if (this.editing === e && document.activeElement !== this.input) this.commit(); }); }
  cancel() { const e = this.editing; if (!e) return; this.stopEdit(); if (e.fresh) this.editor.forget(); else this.refresh(); }
  stopEdit(stay) { this.editing = null; this.input.value = ''; this.input.classList.remove('is-on'); this.camera.inset.bottom = this.dock || 0; if (this.touch && !stay) { this.holdBlur = true; this.input.blur(); this.holdBlur = false; this.keyboard(); this.root.focus({ preventScroll: true }); } this.on.edit?.(null); this.wake(); }

  // ---------- 鍵盤移動 ----------
  neighbour(dx, dy) {
    const from = this.map.at.get(this.editor.select); if (!from) return this.map.items[0].id; let best = null, score = Infinity;
    for (const i of this.map.items) { const s = i === from ? Infinity : cost(this.map.structure, from, i, dx, dy); if (s < score) { score = s; best = i; } }
    return best?.id ?? null;
  }

  // ---------- 匯出：整張圖，和畫面上一樣的造型 ----------
  still() { return still(buildMap(this.editor.tree, { ...this.options, narrow: false, structure: this.options.structure }, this.theme, this.memo), this.theme); }
  async toPNG({ scale = 2, background = true } = {}) { await loadIcons(); return toPng({ ...this.still(), scale, background: background ? css(this.theme.bg) : '' }); }
  async toSVG({ title = '', background = true } = {}) { await loadIcons(); const s = this.still(), pen = new SvgPen(); s.draw(pen); return pen.toString({ w: s.w, h: s.h, title, background: background ? css(this.theme.bg) : '' }); }
}
const hexed = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);

// 點到節點裡的哪個小記號（x 從節點左緣算起）。最靠邊的那個，外側的留白也算它的
function markAt({ m, w }, x, touch) {
  const slack = touch ? 15 : 10, list = m.marks.filter((k) => k.kind !== 'icon');
  return list.find((k, n) => x > (n === 0 && k.kind === 'done' ? -Infinity : k.x - slack) && x < (n === list.length - 1 && k.kind !== 'done' ? Infinity : k.x + slack) && x > -slack && x < w + slack)?.kind;
}
// 往 (dx, dy) 走到 to 有多遠；走不到就是 Infinity。
// 左右長的圖，左右是父子、上下是同一層；上下長的反過來。放射、魚骨、時間軸沒有固定方向，找那個方向上最近的，親戚優先
const FLOW = { both: 'x', right: 'x', left: 'x', org: 'y', up: 'y' }, WAY = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] };
function cost(structure, from, to, dx, dy) {
  const ax = to.cx - from.cx, ay = to.cy - from.cy, along = ax * dx + ay * dy, side = Math.abs(ax * dy) + Math.abs(ay * dx), far = along + side * 1.6; if (along < 4) return Infinity;
  const child = to.parent === from.id ? to : from.parent === to.id ? from : null, kin = to.parent === from.parent, same = to.depth === from.depth, flow = FLOW[structure];
  if (!flow) return along < side * (child || same ? 0.45 : 1) ? Infinity : far * (child ? 0.35 : kin ? 0.5 : 1);
  if (child) { const [wx, wy] = WAY[child.side]; return (wx * dx + wy * dy) * (child === to ? 1 : -1) > 0 ? far * 0.35 : Infinity; }
  if (!same || to.side !== from.side) return Infinity;
  const stacked = Math.abs(ax) < (from.w + to.w) / 2;                             // 組織圖裡往下掛成一串的，也是上下走
  if (flow === 'x') return dy ? along : Infinity;
  return dy ? (kin && stacked ? along : Infinity) : stacked ? Infinity : along + side * 0.4;
}
