// 打開一塊參考板：畫布引擎 ⇄ 資料。空白的板子要放了東西才真的存成一筆，不會留下一堆空的。
import { signal, effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { snapshot } from '../../core/versions.mjs';
import { nowISO } from '../../core/time.mjs';
import { toast, copyText, reduced } from '../../core/ui.mjs';
import { inkOn } from '../../core/color.mjs';
import { createSurface, newId } from '../../canvas/surface.mjs';
import { toLocal, inBox, centerOf, unionBoxes, overlaps, aabb } from '../../canvas/geom.mjs';
import { diffDocs, fitPatches, readingOrder } from '../canvas/doc.mjs';
import { kids, picsOf, placeNew, freshTitle, swatchNode } from './data.mjs';
import { pack, packGroups, sizeOf } from './pack.mjs';
import { classify, readFeatures } from './classify.mjs';
import { gridOf, adjOf, plain, bake } from './adjust.mjs';
import { screenFilter, paintSoft, farThumb } from './soft.mjs';
import { useMark, fair } from './marking.mjs';
import { inkMark, arrowMark, paintMarks, drawMarks, hitMarks } from './marks.mjs';
import { readData, take } from './io.mjs';

// 這一頁不管外觀怎麼設都是深灰：看圖的時候，周圍的顏色會影響眼睛判斷。只作用在這塊畫布和它的工具列
export const DARK = { '--ink': '#f1f1ef', '--ink-2': '#c3c3c1', '--ink-3': '#8f8f8d', '--surface': '#323234', '--surface-2': '#3a3a3c', '--raised': '#313133', '--field': '#2a2a2c', '--fill': 'rgba(255, 255, 255, .07)', '--fill-2': 'rgba(255, 255, 255, .13)', '--line': 'rgba(255, 255, 255, .17)', '--line-2': 'rgba(255, 255, 255, .1)', '--accent': '#ffd35c', '--accent-ink': '#3a2c08', '--accent-soft': 'rgba(255, 211, 92, .16)', '--accent-line': '#e9b949', '--focus': '#e9b949', '--sh-2': '0 10px 30px rgba(0, 0, 0, .38)' };
export const BACKS = [{ v: '#262627', label: '深灰' }, { v: '#111112', label: '黑' }, { v: '#777775', label: '中灰' }];
const WAIT = 350, LONGEST = 2500, SNAP = 10 * 60000, GEO = ['x', 'y', 'w', 'h', 'rot'], features = new Map();
export const isPic = (n) => n?.type === 'image';

/** 看內容分類做不成的原因 */
const WHY = { none: '還沒有能看圖的模型，先用顏色或相似度分', shut: '參考板設成不給模型看，先用顏色或相似度分' };

export class BoardSession {
  constructor(id) {
    Object.assign(this, { saved: kids(store.peek(id)?.doc), stops: [], geo: new Map(), timer: 0, since: 0, snapAt: 0 }); this.id = signal(id || null);
    for (const [k, v] of Object.entries({ sel: { ids: [], edges: [] }, tool: { name: 'select' }, mode: null, zoom: 1, rev: 0, panel: null, busy: '', trial: null, count: this.saved.nodes.length, tray: [], lines: [], quiet: false })) this[k] = signal(v);
  }
  get obj() { const id = this.id.peek(); return id ? store.peek(id) : null; }
  get pictures() { return picsOf(this.surface.getDoc()); }
  /** 選到的圖。群組、外框裡的也算 */
  picked() { const s = this.surface, all = s.getDoc().nodes, out = new Set(), walk = (id) => { const n = s.node(id); if (isPic(n)) out.add(id); else if (n) all.filter((k) => k.groupId === id || k.parentId === id).forEach((k) => walk(k.id)); }; s.selection.ids.forEach(walk); return [...out]; }
  get back() { return this.obj?.back || settings.peek('board.back', BACKS[0].v); }

  mount(host, opts = {}) {
    const doc = this.obj?.doc, s = this.surface = createSurface(host, {
      doc: doc?.view ? doc : { ...this.saved }, nodeTypes: this.types(), history: true, freeEdges: true, wheel: 'zoom', grid: false, penOnly: 'auto', minZoom: 0.02, maxZoom: 40, snap: settings.peek('board.snap', true) ? { objects: true, gaps: true, grid: false } : false, theme: { ...DARK, '--cv-paper': this.back },
      edgeDefaults: { kind: 'straight', arrow: 'end', color: '#ff5a47', width: 3 }, label: `參考板：${this.obj?.title || '新的'}`, loadImage: (n) => (n.data.blobId ? blobs.blob(n.data.blobId) : null), onChange: (p, info) => this.changed(p, info), onDropExternal: (dt, at, info) => take(this, readData(dt), info?.from === 'paste' ? null : at), onOpen: (n) => this.open(n), onBlank: () => s.fit(undefined, { maxZoom: 2 }), ...opts
    });
    if (!doc?.view) s.fit(undefined, { animate: false, ms: 0, maxZoom: 1.5 }); this.remember();
    const on = (k, f) => this.stops.push(s.on(k, f)), listen = (t, k, f, o) => { t.addEventListener(k, f, o); this.stops.push(() => t.removeEventListener(k, f, o)); };
    on('select', () => { const v = s.selection; this.sel.value = { ids: v.ids, edges: v.edges }; if (this.panel.peek() === 'adjust' && !this.picked().length) this.panel.value = null; }); on('tool', () => { this.tool.value = s.tool; }); on('mode', () => { this.mode.value = s.mode; }); on('view', () => { const z = s.view.zoom; if (Math.abs(z / this.zoom.peek() - 1) > 0.004) this.zoom.value = z; }); on('doc', () => { this.rev.value++; this.count.value = s.getDoc().nodes.length; }); on('rest', () => this.keepView());
    this.zoom.value = s.view.zoom; this.stops.push(effect(() => this.outside(this.id.value && store.get(this.id.value)))); listen(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') this.flush(); }); listen(window, 'pagehide', () => this.flush()); listen(host, 'keydown', (e) => this.key(e), true); listen(host, 'pointermove', (e) => this.rub(e), true); listen(host, 'pointerup', () => this.rubbed(), true); return s;
  }
  destroy() { this.surface?.endEdit(true); this.endTrial(); this.flush(); clearTimeout(this.viewTimer); this.stops.splice(0).forEach((f) => f()); this.surface?.destroy(); this.surface = null; }

  types() {
    return {
      image: { label: '圖片', title: (n) => n.data.alt || '圖片', w: 320, h: 240, minW: 20, minH: 20, ratio: true, zoomAware: true, connect: false, render: (n, el) => { dress(n, el); paintSoft(n, el, !!this.before); paintMarks(n, el); return false; }, lod: (n) => farThumb(n, () => this.surface?.refresh(n.id)), draw: async (n, p, ctx) => { if (plain(n) && !n.data.marks?.length) return false; const blob = await blobs.blob(n.data.blobId), pic = blob && await ctx.load(blob); if (!pic) return false; const b = bake(pic.img, n, ctx.scale); drawMarks(b.img.getContext('2d'), n, b.w); p.image({ ...b, blob: null }, 0, 0, n.w, n.h, { crop: n.data.crop, gray: n.data.gray, flipX: n.data.flipX, flipY: n.data.flipY, opacity: n.style.opacity ?? 1, radius: 0 }); return undefined; } },
      frame: { draw: (n, p, { w, h }) => { p.rect(0, 0, w, h, { stroke: 'rgba(255, 255, 255, .16)', width: 1.5, radius: 6 }); p.text(n.data.title || '', 18, 30, { size: 28, weight: 600, color: DARK['--ink-2'] }); } },
      swatch: { label: '色卡', title: (n) => n.data.title || '色卡', w: 460, h: 116, minW: 90, minH: 50, connect: false, render: paintSwatch, lod: (n) => ({ fill: n.data.colors[0] }), draw: (n, p, { w, h }) => { const k = w / n.data.colors.length; n.data.colors.forEach((c, i) => { p.rect(i * k, 0, k, h, { fill: c }); p.text(c.toUpperCase(), i * k + k / 2, h - 16, { size: Math.min(13, k / 5.4), font: 'mono', color: inkOn(c, '#1b1b1b', '#ffffff'), align: 'center' }); }); } }
    };
  }

  // ── 存檔 ──
  remember() { this.geo = new Map(this.pictures.map((n) => [n.id, { ...n }])); }
  changed(patches, info) {
    const s = this.surface; if (!this.id.peek()) { const o = store.create('board', { title: freshTitle(), group: '', gray: false, doc: s.getDoc(), count: 0 }, { label: '新的參考板' }); this.saved = store.peek(o.id).doc; this.id.value = o.id; settings.set('board.last', o.id); }
    if (!info.undo && !info.redo) for (const p of patches) { if (p.op === 'add' && p.kind === 'node' && p.value.type === 'ink') this.absorb(p.id); else if (p.op === 'add' && p.kind === 'edge') this.absorb(p.id, true); else if (p.op === 'add' && p.value.type === 'text') { const on = this.pictureAt(centerOf(p.value)); if (on) queueMicrotask(() => this.surface?.apply([{ op: 'set', kind: 'node', id: p.id, value: { 'data.on': on.id } }])); } }
    this.follow(patches); this.remember(); this.later();
  }
  /** 畫在圖上的，收進那張圖裡。先退掉引擎剛記的那一步，復原才只要按一次 */
  absorb(id, edge = false) {
    const s = this.surface, n = edge ? s.edge(id) : s.node(id); if (!n) return; const free = (p) => p && !p.node, a = edge && free(n.from) && free(n.to) && this.pictureAt(n.from), pic = edge ? (a && inBox(toLocal(a, n.to), { x: 0, y: 0, w: a.w, h: a.h }) ? a : null) : this.pictureAt(centerOf(n)); if (!pic) return; const mark = edge ? arrowMark(n.from, n.to, pic, n.color || '#ff5a47', ((n.width || 3) * 1.5 * fair(s.view.zoom)) / s.view.zoom) : inkMark(n, pic);
    queueMicrotask(() => { if (!this.surface) return; s.undo(); const now = s.node(pic.id); if (now) s.commit([{ op: 'set', kind: 'node', id: pic.id, value: { 'data.marks': [...(now.data.marks || []), mark] } }], edge ? '畫箭頭' : '畫記號'); });
  }
  // 寫在圖上的字跟著圖走
  follow(patches) {
    const own = new Set(patches.map((p) => p.id)), moved = patches.filter((p) => p.kind === 'node' && p.op === 'set' && GEO.some((k) => k in p.value)).map((p) => [this.geo.get(p.id), this.surface.node(p.id)]);
    const out = this.riders(moved.filter(([was, now]) => was && now)).filter((p) => !own.has(p.id));
    if (out.length) queueMicrotask(() => { if (this.surface) { this.surface.apply(out); this.later(); } });
  }
  /** 圖從 was 變成 now，寫在上面的字要去哪裡 */
  riders(moved) {
    const texts = this.surface.getDoc().nodes.filter((k) => k.data.on), out = [];
    for (const [was, now] of moved) {
      const kx = now.w / was.w, ky = now.h / was.h, turn = (now.rot || 0) - (was.rot || 0), t = (turn * Math.PI) / 180, a = centerOf(was), b = centerOf(now);
      for (const k of texts.filter((x) => x.data.on === was.id)) {
        const c = centerOf(k), dx = (c.x - a.x) * kx, dy = (c.y - a.y) * ky, x = b.x + dx * Math.cos(t) - dy * Math.sin(t), y = b.y + dx * Math.sin(t) + dy * Math.cos(t);
        out.push({ op: 'set', kind: 'node', id: k.id, value: { x: x - k.w / 2, y: y - k.h / 2, rot: (k.rot || 0) + turn } });
      }
    }
    return out;
  }
  /** 圖重新排過之後，色卡和字要是被壓到，就整排移到下面 */
  makeWay(area, moving) {
    const rest = this.surface.getDoc().nodes.filter((n) => !moving.has(n.id) && !n.data.on && !n.groupId && !n.parentId && !n.locked && !['image', 'frame'].includes(n.type));
    if (!rest.some((n) => overlaps(aabb(n), area))) return [];
    const box = unionBoxes(rest), dx = area.x - box.x, dy = area.y + area.h + 24 - box.y;
    return rest.map((n) => ({ op: 'set', kind: 'node', id: n.id, value: { x: n.x + dx, y: n.y + dy } }));
  }
  later() { const now = performance.now(); this.since ||= now; clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), Math.max(0, Math.min(WAIT, this.since + LONGEST - now))); }
  flush() {
    clearTimeout(this.timer); const id = this.id.peek(); if (!this.since || !this.surface || !id || !store.peek(id) || this.trial.peek()) return; this.since = 0; if (Date.now() - this.snapAt > SNAP) { this.snapAt = Date.now(); Promise.resolve(snapshot(id, '編輯前')).catch((e) => console.warn('版本沒有留下來', e)); }
    const doc = this.surface.getDoc(); this.saved = doc; store.update(id, { doc, count: doc.nodes.length }, { label: '編輯參考板', undo: false }); this.saved = store.peek(id).doc;
  }
  keepView() { clearTimeout(this.viewTimer); this.viewTimer = setTimeout(() => { const o = this.obj; if (!this.surface || !o || this.since || this.trial.peek()) return; store.update(o.id, { doc: { ...o.doc, view: this.surface.view }, seenAt: nowISO() }, { undo: false, keepTime: true }); this.saved = store.peek(o.id).doc; }, 900); }
  outside(o) { const doc = o?.doc; if (!doc || doc === this.saved || !this.surface) return; const patches = diffDocs(this.saved, doc); this.saved = doc; if (patches.length) queueMicrotask(() => { const s = this.surface; if (!s) return; s.apply(fitPatches(patches, { node: s.node, edge: s.edge })); this.remember(); this.rev.value++; }); }

  // ── 看 ──
  pictureAt(p) { const l = this.pictures; let best = null; for (const n of l) if (inBox(toLocal(n, p), { x: 0, y: 0, w: n.w, h: n.h }) && (!best || (n.z || 0) >= (best.z || 0))) best = n; return best; }
  /** 點兩下：放大看這一張，再點兩下回到剛剛的樣子。動圖和影片打開逐格 */
  open(n) { if (!isPic(n)) return; if (n.data.media) { import('./frames.mjs').then((m) => m.openFrames(this, n.id)); return; } this.focus(n.id); }
  focus(id) { const s = this.surface; if (this.close && this.closeId === id) { s.setView(this.close); this.close = null; return; } this.close = s.view; this.closeId = id; s.fit([id], { maxZoom: 40, padding: 24, ms: reduced.peek() ? 0 : 220 }); }
  key(e) {
    const s = this.surface; if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || s.editing || s.mode || e.target.closest('.cv-ui, input, textarea, [contenteditable]')) return; if (this.trial.peek()) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); this.endTrial(e.key === 'Enter'); } return; }
    if (e.shiftKey) return; const run = this.keys()[e.key.toLowerCase()]; if (!run) return; e.preventDefault(); e.stopImmediatePropagation(); run();
  }

  // 單鍵快捷鍵。引擎內建的形狀、便利貼、連線在這裡用不到，按了不要跑出來
  keys() {
    const s = this.surface, ids = this.picked(), nothing = () => {}, toggle = (name) => { this.panel.value = this.panel.peek() === name ? null : name; };
    return {
      f: () => (ids.length ? s.fit(ids, { maxZoom: 40 }) : s.fit(undefined, { maxZoom: 2 })), g: () => this.toggleGray(), m: () => ids.length && this.flip('x'), k: () => this.arrange(), i: () => toggle('loupe'), r: () => toggle('measure'),
      p: () => useMark(this, 'pen'), a: () => useMark(this, 'arrow'), t: () => useMark(this, 'text'), e: () => useMark(this, 'eraser'), l: nothing, c: nothing, n: nothing, o: nothing
    };
  }

  // ── 放東西 ──
  view() { const s = this.surface, r = s.el.getBoundingClientRect(); return { centre: s.toWorld(r.width / 2, r.height / 2), ratio: Math.max(0.6, Math.min(2.2, r.width / Math.max(1, r.height))) }; }
  putPictures(nodes, at = null) { const s = this.surface, doc = s.getDoc(), made = placeNew(doc, nodes, { at, ...this.view() }); s.commit(made.map((n) => ({ op: 'add', kind: 'node', id: n.id, value: n })), made.length > 1 ? `放 ${made.length} 張圖` : '放一張圖'); s.select(made.map((n) => n.id)); if (!at || made.length > 1) s.fit(doc.nodes.length ? undefined : made.map((n) => n.id), { maxZoom: 1.5 }); return made; }
  putText(text, at) { const c = at || this.view().centre; this.surface.add({ type: 'text', x: c.x, y: c.y, data: { text, autoW: text.length < 24 }, style: { fontSize: 20 } }, { select: true, label: '放一段字' }); }
  putSwatch(colors, near = null, title = '') { const s = this.surface, n = swatchNode(colors, title), box = near && unionBoxes([near]), c = this.view().centre, p = box ? { x: box.x, y: box.y + box.h + 16 } : { x: c.x - n.w / 2, y: c.y - n.h / 2 }; if (box) { const k = Math.min(1.4, Math.max(0.6, box.w / n.w)); n.w *= k; n.h *= k; } const made = s.add({ ...n, ...p }, { select: true, label: '放一張色卡' }); return made; }

  // ── 改圖 ──
  set(ids, value, label) { this.surface.update(ids, value, label); }
  flip(axis) { this.surface.update(this.picked(), (n) => ({ [axis === 'x' ? 'data.flipX' : 'data.flipY']: !(axis === 'x' ? n.data.flipX : n.data.flipY) || null }), axis === 'x' ? '左右翻轉' : '上下翻轉'); }
  grayPics() { const ids = this.picked(), on = ids.every((id) => this.surface.node(id).data.gray); this.set(ids, { 'data.gray': on ? null : true }, on ? '變回彩色' : '灰階'); }
  toggleGray() { const o = this.obj; if (!o) return; store.update(o.id, { gray: !o.gray }, { undo: false, keepTime: true }); }
  /** 調整：滑的時候先動畫面，放開才記一步 */
  adjust(ids, key, value, done) { const s = this.surface, up = (n) => (key === 'opacity' ? { 'style.opacity': value >= 100 ? null : value / 100 } : { 'data.adj': (() => { const a = { ...adjOf(n), [key]: value }; for (const k of Object.keys(a)) if (!a[k]) delete a[k]; return Object.keys(a).length ? a : null; })() }), patches = ids.map((id) => ({ op: 'set', kind: 'node', id, value: up(s.node(id)) })); if (!done) { const back = s.apply(patches); this.before ||= back; this.rev.value++; return; } if (this.before) { s.apply(this.before); this.before = null; } s.commit(patches, '調整圖片'); }
  arrange(mode = settings.peek('board.pack', 'rows')) {
    const s = this.surface, ids = this.picked(), all = this.pictures.filter((n) => !n.locked), some = ids.length > 1, list = readingOrder(some ? all.filter((n) => ids.includes(n.id)) : all.filter((n) => !n.parentId)); settings.set('board.pack', mode); if (list.length < 2) { toast('要有兩張以上才需要排', { icon: 'layout-grid' }); return; } const was = unionBoxes(list), at = pack(list, { mode, gap: settings.peek('board.gap', 12), ratio: some ? Math.max(0.5, Math.min(2.4, was.w / was.h)) : this.view().ratio }), size = sizeOf(at), o = { x: was.x + was.w / 2 - size.w / 2, y: was.y + was.h / 2 - size.h / 2 };
    const moves = list.map((n) => { const p = at.get(n.id); return { op: 'set', kind: 'node', id: n.id, value: { x: o.x + p.x, y: o.y + p.y, w: p.w, h: p.h, rot: 0 } }; });
    this.glide(); s.commit([...moves, ...(some ? [] : this.makeWay({ ...o, ...size }, new Set(list.map((n) => n.id))))], '排緊'); if (!some) s.fit(undefined, { maxZoom: 1.5 });
  }
  glide() { if (reduced.peek()) return; const el = this.surface.el; el.classList.add('is-gliding'); clearTimeout(this.glideT); this.glideT = setTimeout(() => el.classList.remove('is-gliding'), 460); }

  // ── 分類：先擺給人看，按了才存 ──
  /** 看每一張圖，分成幾堆。看不成就說為什麼，回 null */
  async groupsFor(list, how) {
    try {
      if (how === 'see') return await (await import('./see.mjs')).seeGroups(this, list);
      const got = [];
      for (const [i, n] of list.entries()) {
        const id = n.data.blobId;
        if (!features.has(id)) {
          if (i % 6 === 0) this.busy.value = `正在看圖 ${i + 1}／${list.length}`;
          try { features.set(id, await readFeatures(await blobs.blob(id))); } catch { continue; }     // 原檔讀不到的就不分它
        }
        got.push([n.id, features.get(id)]);
      }
      return classify(got, how);
    } catch (e) {
      console.warn(e);
      toast(WHY[e?.code] || '這次沒看成，再試一次，或改用顏色分', { tone: 'warn' });
      return null;
    } finally { this.busy.value = ''; }
  }
  async sort(how) {
    this.endTrial();
    const some = this.picked(), list = (some.length > 2 ? this.pictures.filter((n) => some.includes(n.id)) : this.pictures).filter((n) => !n.locked);
    if (list.length < 3) { toast('有三張以上的圖再來分類', { icon: 'images' }); return; }
    const groups = await this.groupsFor(list, how);
    const s = this.surface; if (!s || !groups?.length) return; const size = (id) => { const n = s.node(id); return { w: n.w, h: n.h }; }, was = unionBoxes(list), plan = packGroups(groups, size, { ratio: this.view().ratio, gap: settings.peek('board.gap', 12) }), all = sizeOf(new Map(plan.frames.map((f, i) => [i, f]))), o = { x: was.x + was.w / 2 - all.w / 2, y: was.y + was.h / 2 - all.h / 2 }, old = s.getDoc().nodes.filter((n) => n.type === 'frame' && n.data.auto && list.some((k) => k.parentId === n.id)), frameOf = new Map(), low = Math.min(0, ...s.getDoc().nodes.map((n) => n.z || 0)) - 1;
    const born = plan.frames.map((f) => { const id = newId(); f.ids.forEach((k) => frameOf.set(k, id)); return { op: 'add', kind: 'node', id, value: { id, type: 'frame', x: o.x + f.x, y: o.y + f.y, w: f.w, h: f.h, rot: 0, z: low, style: {}, data: { title: f.title, auto: true } } }; });
    this.plan = [...list.map((n) => ({ op: 'set', kind: 'node', id: n.id, value: { parentId: null, groupId: null } })), ...old.map((n) => ({ op: 'del', kind: 'node', id: n.id })), ...born, ...[...plan.spots].map(([id, p]) => ({ op: 'set', kind: 'node', id, value: { x: o.x + p.x, y: o.y + p.y, w: p.w, h: p.h, rot: 0, parentId: frameOf.get(id) } }))];
    this.plan.push(...this.riders([...plan.spots].map(([id, p]) => [s.node(id), { x: o.x + p.x, y: o.y + p.y, w: p.w, h: p.h, rot: 0 }])), ...this.makeWay({ ...o, ...all }, new Set(list.map((n) => n.id))));
    s.clear(); this.glide(); this.undoTrial = s.apply(this.plan); s.setOptions({ readOnly: true }); s.fit(undefined, { maxZoom: 1.5 }); this.trial.value = { how, groups: groups.length, count: list.length };
  }
  endTrial(keep = false) { if (!this.trial.peek()) return; const s = this.surface; s.setOptions({ readOnly: false }); if (!keep) this.glide(); s.apply(this.undoTrial); this.trial.value = null; if (keep) { s.commit(this.plan, '自動分類'); toast('分好了', { icon: 'check' }); } else s.fit(undefined, { maxZoom: 1.5 }); this.plan = this.undoTrial = null; }

  // ── 橡皮擦也擦得到圖上的記號 ──
  rub(e) { if (this.tool.peek().name !== 'eraser' || !e.buttons) return; const p = this.surface.clientToWorld(e.clientX, e.clientY), n = this.pictureAt(p); if (!n?.data.marks?.length) return; const hit = hitMarks(n, p, 14 / this.surface.view.zoom); if (!hit.length) return; const m = (this.rubs ||= new Map()); if (!m.has(n.id)) m.set(n.id, n.data.marks); this.surface.apply([{ op: 'set', kind: 'node', id: n.id, value: { 'data.marks': n.data.marks.filter((_, i) => !hit.includes(i)) } }]); }
  rubbed() { const m = this.rubs; if (!m) return; this.rubs = null; const s = this.surface, after = [...m].map(([id]) => [id, s.node(id)?.data.marks || []]); s.apply([...m].map(([id, was]) => ({ op: 'set', kind: 'node', id, value: { 'data.marks': was } }))); s.commit(after.map(([id, v]) => ({ op: 'set', kind: 'node', id, value: { 'data.marks': v.length ? v : null } })), '擦掉記號'); }
}

function dress(n, el) {
  const f = screenFilter(n), g = gridOf(n), st = el.style; f ? st.setProperty('--rb-f', f) : st.removeProperty('--rb-f'); if (g) { el.dataset.grid = g.main ? 'fine' : 'on'; st.setProperty('--rb-c', g.cols); st.setProperty('--rb-r', g.rows); } else delete el.dataset.grid; if (n.data.media) el.dataset.media = n.data.media.type; else delete el.dataset.media; if (n.data.note) el.dataset.note = ''; else delete el.dataset.note;
}
function paintSwatch(n, el) {
  el.className = 'cv-body rb-sw'; const sig = n.data.colors.join() + Math.round(n.w); if (el.rbSig === sig) return; el.rbSig = sig; const size = Math.min(13, n.w / n.data.colors.length / 5.4);
  el.replaceChildren(...n.data.colors.map((c) => { const b = document.createElement('button'); b.type = 'button'; b.style.cssText = `background:${c};color:${inkOn(c, '#1b1b1b', '#ffffff')};font-size:${size}px`; b.textContent = c.toUpperCase(); b.setAttribute('aria-label', '複製 ' + c.toUpperCase()); b.addEventListener('click', async () => { await copyText(c.toUpperCase()); toast(`複製了 ${c.toUpperCase()}`, { icon: 'check' }); }); return b; }));
}
