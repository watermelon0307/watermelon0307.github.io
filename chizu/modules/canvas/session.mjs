// 一張打開的畫布：引擎、存檔、和別的視窗同步。編輯畫面、流程室、會議裡的白板都拿這個來用。
import { signal, effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { snapshot } from '../../core/versions.mjs';
import { settings } from '../../core/settings.mjs';
import { toast, isTouch } from '../../core/ui.mjs';
import { createSurface, imageSize, newId } from '../../canvas/surface.mjs';
import { nodeTypes, openNode, REF_SIZE } from './nodes.mjs';
import { diffDocs, fitPatches, shotNumbers } from './doc.mjs';
import { fresh } from './make.mjs';
import { grow, refit, relayout, arrangeMind, mindRootOf, aim } from './diagram/index.mjs';
import { openLive } from './live.mjs';

const WAIT = 350, LONGEST = 2500, SNAP_EVERY = 10 * 60000, EMPTY = { nodes: [], edges: [] };
// 圖片只收存在這台裝置上的：別人給的檔案裡夾著外部網址時，不會一打開就連出去
export const inside = (src) => (/^(data:image\/|blob:)/.test(src || '') ? src : null);
const kids = (doc) => ({ nodes: doc?.nodes || [], edges: doc?.edges || [] });

export class Session {
  constructor(id, { readOnly = false } = {}) {
    const o = store.peek(id);
    Object.assign(this, { id, readOnly: readOnly || !!o?.locked, saved: kids(o?.doc), growAll: o?.mode === 'flow', timer: 0, since: 0, snapAt: 0, stops: [] });
    this.sel = signal({ ids: [], edges: [] }); this.tool = signal({ name: 'select' }); this.zoom = signal(1); this.hist = signal([false, false]); this.rev = signal(0);
    this.rect = signal(null); this.mode = signal(null); this.shots = signal(shotNumbers(this.saved)); this.peers = signal(0); this.trouble = signal(false); this.panel = signal(null); this.busy = signal(''); this.cover = signal(null); this.cursors = signal(new Map());
  }
  get obj() { return store.peek(this.id); }
  get dir() { return this.obj?.dir || 'TB'; }

  mount(host, { insets, ui = {}, fit = false, ...extra } = {}) {
    const o = this.obj, doc = o?.doc || EMPTY, view = !fit && o?.doc?.view;
    const s = this.surface = createSurface(host, {
      doc: view ? doc : { ...kids(doc) }, nodeTypes: nodeTypes(this), readOnly: this.readOnly, history: true, freeEdges: true, penOnly: 'auto', grid: this.grid(), snap: { objects: true, gaps: true, grid: o?.snapGrid || false },
      wheel: settings.peek('canvas.wheel', 'pan'), insets, edgeDefaults: { kind: o?.mode === 'flow' ? 'elbow' : 'curve', arrow: 'end', color: 'ink-3' }, label: `畫布：${o?.title || '未命名'}`,
      loadImage: (n) => (n.data.blobId ? this.blob(n.data.blobId) : inside(n.data.src)),
      onChange: (patches, info) => this.changed(patches, info), onOpen: (n) => openNode(this, n), onLinkDrop: (d) => this.linkDrop(d),
      onBlank: ({ x, y }) => { if (!this.readOnly) s.add({ type: 'text', x, y: y - 12, data: { text: '' } }, { edit: true, select: true, label: '新增文字' }); },
      // 拖放的資料離開事件就讀不到了，要先拿出來才去載匯入的程式
      onDropExternal: (data, at) => { const got = { files: [...(data.files || [])], text: data.getData('text/plain'), url: data.getData('text/uri-list') }; import('./import.mjs').then((m) => m.dropInto(this, got, at)).catch((e) => this.fail(e, e.message)); },
      ...ui, ...extra
    });
    if (!view) s.fit(undefined, { animate: false, ms: 0 });
    const on = (name, fn) => this.stops.push(s.on(name, fn)), history = () => { const v = [s.canUndo, s.canRedo], w = this.hist.peek(); if (v[0] !== w[0] || v[1] !== w[1]) this.hist.value = v; };
    const selected = () => { const v = s.selection; this.sel.value = { ids: v.ids, edges: v.edges }; };
    on('select', selected); on('tool', () => { this.tool.value = s.tool; }); on('mode', () => { this.mode.value = s.mode; }); on('view', () => { const z = s.view.zoom; if (Math.abs(z - this.zoom.peek()) > 0.004) this.zoom.value = z; });
    on('doc', () => { history(); this.rev.value++; this.renumber(); if (this.sel.peek().ids.length || this.sel.peek().edges.length) selected(); }); on('change', history); on('selbox', (r) => { this.rect.value = r; }); on('edit', () => this.typed()); on('rest', () => this.keepView());
    this.zoom.value = s.view.zoom;
    this.stops.push(effect(() => this.outside(store.get(this.id))));
    if (!extra.alone) { this.live = openLive(this.id, { onPatches: (p, far) => { this.quiet(p, false); if (far) this.later(); }, onPeers: (n) => { this.peers.value = n; }, onCursor: (who, p) => { const m = new Map(this.cursors.peek()); if (p) m.set(who, p); else m.delete(who); this.cursors.value = m; }, onBlob: (b) => { const ids = s.getDoc().nodes.filter((n) => n.data.blobId === b || n.data.poster === b).map((n) => n.id); if (ids.length) s.refresh(ids); } }); this.stops.push(() => this.live.close()); }
    const hide = () => { if (document.visibilityState === 'hidden') this.flush(); }, bye = () => this.flush();
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', bye); this.stops.push(() => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', bye); });
    if (!this.readOnly) { const key = (e) => this.key(e); host.addEventListener('keydown', key, true); this.stops.push(() => host.removeEventListener('keydown', key, true)); }
    return s;
  }
  destroy() { this.surface?.endEdit(true); this.flush(); this.stops.splice(0).forEach((f) => f()); this.surface?.destroy(); this.surface = null; }
  grid() { const g = this.obj?.grid ?? 'dots'; return g === 'none' ? null : { type: g, size: 24 }; }
  blob(id) { return blobs.blob(id); }
  fail(e, text = '這個動作沒有成功，再試一次') { console.error(e); toast(e?.friendly || text, { tone: 'bad' }); }

  // ── 存檔 ──
  changed(patches, info) {
    // 每個物件記下出現的時間，時間軸才能照順序重播；重做回來的沿用原本的時間
    const born = Date.now(), extra = patches.filter((p) => p.op === 'add' && !p.value.born).map((p) => ({ op: 'set', kind: p.kind, id: p.id, value: { born } }));
    this.live?.send(patches);
    if (extra.length) queueMicrotask(() => this.quiet(extra));
    const wrote = !info.undo && !info.redo && patches.filter((p) => p.op === 'set' && p.kind === 'node' && 'data.text' in p.value).map((p) => p.id);
    if (wrote?.length) queueMicrotask(() => this.fitText(wrote));
    // 搬動節點後，自動接的線重新看要從哪一邊出去
    const moved = !info.undo && !info.redo && patches.filter((p) => p.op === 'set' && p.kind === 'node' && ('x' in p.value || 'y' in p.value)).map((p) => p.id);
    if (moved?.length && moved.length < 400) queueMicrotask(() => this.surface && this.quiet(aim(this.surface.getDoc(), { dir: this.dir, only: new Set(moved), fresh: false })));
    this.later();
  }
  /** 不進復原的改動。別人傳來的只套用，不再往外傳 */
  quiet(patches, mine = true) {
    const s = this.surface; if (!s) return;
    const list = fitPatches(patches, { node: s.node, edge: s.edge }); if (!list.length) return;
    s.apply(list); this.rev.value++; this.renumber(); if (mine) { this.live?.send(list); this.later(); }
  }
  fitText(ids) {
    const s = this.surface, nodes = ids.map((id) => s?.node(id)).filter(Boolean), sizes = nodes.map((n) => [n, refit(n)]).filter(([, v]) => v);
    if (sizes.length) this.quiet(sizes.map(([n, v]) => ({ op: 'set', kind: 'node', id: n.id, value: { ...v, x: n.x - (v.w - n.w) / 2, y: n.data.mind ? n.y - (v.h - n.h) / 2 : n.y } })));
    const minds = new Set(nodes.filter((n) => n.data.mind).map((n) => mindRootOf(s.getDoc(), n.id)));
    for (const root of minds) { const doc = s.getDoc(); this.quiet([...arrangeMind(doc, root)].map(([id, b]) => ({ op: 'set', kind: 'node', id, value: { x: b.x, y: b.y } }))); }
  }
  later() { if (this.readOnly) return; const now = performance.now(); this.since ||= now; clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), Math.max(0, Math.min(WAIT, this.since + LONGEST - now))); }
  flush() {
    clearTimeout(this.timer); if (!this.since || !this.surface || this.readOnly) return; this.since = 0;
    if (Date.now() - this.snapAt > SNAP_EVERY) { this.snapAt = Date.now(); Promise.resolve(snapshot(this.id, '編輯前')).catch((e) => console.warn('版本沒有留下來', e)); }
    const doc = this.surface.getDoc(); this.saved = doc;
    try { store.update(this.id, { doc, count: doc.nodes.length }, { label: '編輯畫布', undo: false }); this.saved = store.peek(this.id)?.doc || doc; this.trouble.value = false; } catch (e) { console.error(e); this.trouble.value = true; }
  }
  keepView() {
    clearTimeout(this.viewTimer); if (this.readOnly) return;
    this.viewTimer = setTimeout(() => { const o = this.obj; if (!this.surface || !o || this.since) return; this.saved = { ...o.doc, view: this.surface.view }; store.update(this.id, { doc: this.saved }, { undo: false, keepTime: true }); this.saved = store.peek(this.id).doc; }, 900);
  }
  // 存在別處的新內容（芝芝、另一個視窗、還原版本）：只把差異放進來
  outside(o) {
    const doc = o?.doc; if (!doc || doc === this.saved || !this.surface) return;
    const patches = diffDocs(this.saved, doc); this.saved = doc;
    if (patches.length) queueMicrotask(() => { const s = this.surface; if (!s) return; const list = fitPatches(patches, { node: s.node, edge: s.edge }); if (list.length) { s.apply(list); this.rev.value++; this.renumber(); } });
  }
  renumber() { const next = shotNumbers(this.surface.getDoc()), was = this.shots.peek(); if (next.size === was.size && [...next].every(([k, v]) => was.get(k) === v)) return; this.shots.value = next; }

  // ── 新增 ──
  /** 看得到的範圍正中間；那裡已經有東西就往旁邊讓一點，不會疊在同一個地方 */
  spot(w, h) { const s = this.surface, r = s.el.getBoundingClientRect(), c = s.toWorld(r.width / 2, r.height / 2); let x = c.x - w / 2, y = c.y - h / 2; const doc = s.getDoc(); for (let i = 0; i < 12 && doc.nodes.some((n) => Math.abs(n.x - x) < 8 && Math.abs(n.y - y) < 8); i++) { x += 24; y += 24; } return { x: Math.round(x), y: Math.round(y) }; }
  put(node, { at = null, label = '新增物件', edit = false } = {}) { const w = node.w || 200, h = node.h || 120, p = at ? { x: at.x - w / 2, y: at.y - h / 2 } : this.spot(w, h); this.surface.setTool('select'); return this.surface.add({ ...p, ...node }, { select: true, edit, adopt: true, label }); }
  putDoc(doc, { at = null, label = '放進畫布', fit = false } = {}) {
    const s = this.surface, r = s.el.getBoundingClientRect(), now = s.getDoc(), z = Math.max(0, ...now.nodes.map((n) => n.z || 0)), made = fresh(kids(doc), newId, at || s.toWorld(r.width / 2, r.height / 2)), ids = made.nodes.map((n) => n.id);
    if (!ids.length && !made.edges.length) return [];
    s.commit([...made.nodes.map((n, i) => ({ op: 'add', kind: 'node', id: n.id, value: { ...n, z: z + i + 1 } })), ...made.edges.map((e) => ({ op: 'add', kind: 'edge', id: e.id, value: e }))], label);
    s.select(made.nodes.filter((n) => !n.parentId && !n.groupId).map((n) => n.id)); if (fit || !now.nodes.length) s.fit(ids); return ids;
  }
  putRef(o, at) { const [w, h] = REF_SIZE[o.kind] || [280, 84]; this.link(o.id); return this.put({ type: 'ref', ref: o.id, w, h, data: {} }, { at, label: '放一張資料卡' }); }
  async setPicture(id, file) { try { const blobId = await blobs.put(file, { name: file.name }), n = this.surface.node(id); if (!n) return; this.surface.update([id], { 'data.blobId': blobId, 'data.alt': n.data.alt || file.name.replace(/\.\w+$/, '') }, '放圖片'); if (n.type === 'image') await this.cover(id, file); } catch (e) { this.fail(e, '這張圖讀不進來，換一張試試'); } }
  // 圖片填滿原本的格子：用裁切，不把格子拉走樣
  async cover(id, file) { const s = await imageSize(file), n = this.surface.node(id), k = Math.max(n.w / (s.w || s.width), n.h / (s.h || s.height)), w = n.w / k / (s.w || s.width), h = n.h / k / (s.h || s.height); this.surface.update([id], { 'data.crop': { x: (1 - w) / 2, y: (1 - h) / 2, w, h } }, '放圖片'); }

  // ── 連到筆記、待辦、日程 ──
  link(objId) { try { store.link(this.id, objId, '相關'); } catch (e) { console.warn(e); } }
  linkTo(ids, objId) { this.surface.update(ids, (n) => ({ 'data.links': [...new Set([...(n.data.links || []), objId])] }), '連到資料'); this.link(objId); }
  unlinkFrom(ids, objId) { this.surface.update(ids, (n) => { const v = (n.data.links || []).filter((x) => x !== objId); return { 'data.links': v.length ? v : null }; }, '取消連結'); }

  // ── 長出下一個 ──
  linkDrop({ from }) { const n = from.node && this.surface.node(from.node), like = n?.type === 'shape' && ['rect', 'round', 'pill', 'ellipse', 'hexagon', 'parallelogram', 'document', 'class'].includes(n.data.shape); return { add: n?.type === 'sticky' ? { type: 'sticky', w: n.w, h: n.h, data: { text: '' }, style: { ...n.style }, edit: true } : { type: 'shape', w: like ? n.w : 150, h: like ? n.h : 60, data: { shape: like && n.data.shape !== 'pill' ? n.data.shape : 'round', text: '' }, style: like ? { ...n.style } : { fill: 'surface', stroke: 'ink-3' }, edit: true } }; }
  key(e) {
    const s = this.surface, at = s?.selection; if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || s.mode || e.target.closest('.cv-ui, .cnv-ui')) return;
    const id = at.ids.length === 1 && !at.edges.length ? at.ids[0] : null, n = s.editing ? s.node(s.editing) : id && s.node(id);
    if (!n || !(n.data.mind || (this.growAll && n.type === 'shape' && n.data.shape !== 'lane'))) return;
    const typing = !!s.editing, tab = e.key === 'Tab' && !e.shiftKey, enter = e.key === 'Enter' && !e.shiftKey;
    if (!tab && !enter) return;
    e.preventDefault(); e.stopImmediatePropagation();
    // 打字中按 Enter＝打完了；再按一次才長同層。Tab 一路往下長不用停
    if (typing) { s.endEdit(true); if (enter) return; }
    this.grow(tab ? 'child' : 'sibling', n.id);
  }
  grow(how, id = this.sel.peek().ids[0]) {
    const s = this.surface, g = grow(s.getDoc(), id, how, { dir: this.dir, auto: this.obj?.autoLayout !== false && this.growAll, newId }); if (!g) return;
    s.commit(g.patches, how === 'child' ? '長出下一個' : '長出同層'); s.select([g.id]); this.newborn = g.id; s.edit(g.id); this.reveal(g.id);
  }
  // 新長出來的沒打字就離開：當作沒發生
  typed() { const s = this.surface, id = this.newborn; if (!id || s.editing === id) return; this.newborn = null; const n = s.node(id); if (n && !String(n.data.text || '').trim() && s.canUndo) { s.undo(); } }
  reveal(id) { const s = this.surface, n = s.node(id); if (!n) return; const r = s.el.getBoundingClientRect(), a = s.toScreen(n.x, n.y), b = s.toScreen(n.x + n.w, n.y + n.h); if (a.x < 24 || a.y < 70 || b.x > r.width - 24 || b.y > r.height - 90) s.center({ x: n.x + n.w / 2, y: n.y + n.h / 2 }, { ms: 220 }); }
  relayout(opts) { const p = relayout(this.surface.getDoc(), { dir: this.dir, ...opts }); if (p.length) this.surface.commit(p, '排整齊'); return p.length; }
  get touch() { return isTouch.peek(); }
}
