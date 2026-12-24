// 打開一面牆：畫布引擎 ⇄ 資料。每張便利貼都是一筆獨立的資料（今日、日曆、待辦看得到），牆只記區域、連線、手繪。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { newId } from '../../core/id.mjs';
import { has } from '../../core/find.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { toast, reduced } from '../../core/ui.mjs';
import { createSurface, imageSize } from '../../canvas/surface.mjs';
import { toLocal, inBox, unionBoxes, centerOf } from '../../canvas/geom.mjs';
import { inkPath } from '../../canvas/ink.mjs';
import { diffDocs, fitPatches } from '../canvas/doc.mjs';
import { lookFor, lookOf, tiltFor, PAPERS } from './look.mjs';
import { editText, fromEdit, fitText, linesOf, toggleLine, toggleChecks, enterIn } from './text.mjs';
import { notesOn, hangLoose, freeSpot, moveTo, homeWall, toEvent } from './data.mjs';
import { layoutGroups, tidyZone, respread, byDate, byColor, byContent, byPerson } from './organize.mjs';
import { paintPaper, paperLod, drawPaper, planOf, measureFor, isNight, resetFonts, nameOf } from './paper.mjs';
import { paintZone, drawZone, zoneLod, rulePatch, sayRule } from './zone.mjs';

const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const GEO = { x: 'x', y: 'y', w: 'w', h: 'h', rot: 'r', z: 'z', parentId: 'zoneId', groupId: 'groupId', locked: 'locked' };
const blank = { nodes: [], edges: [] };

export class WallSession {
  constructor(id) {
    Object.assign(this, { id, drafts: new Map(), n: 0, stops: [], typing: null, pending: new Set(), saved: blank });
    this.sel = signal({ ids: [], edges: [] }); this.tool = signal({ name: 'select' }); this.zoom = signal(1); this.rect = signal(null); this.editing = signal(null); this.panel = signal(null); this.hits = signal(null); this.trial = signal(null); this.over = signal(null); this.night = signal(isNight()); this.rev = signal(0);
  }
  get wall() { return store.peek(this.id); }
  note(id) { return this.drafts.get(id) || store.peek(id); }
  isNote(id) { return this.surface.node(id)?.type === 'note'; }
  get notes() { return notesOn(this.wall); }
  /** 選到的便利貼（群組、區域裡的也算） */
  picked() { const s = this.surface, out = new Set(), doc = s.getDoc().nodes; const walk = (id) => { const n = s.node(id); if (!n) return; if (n.type === 'note') out.add(id); else if (n.type === 'group') doc.filter((k) => k.groupId === id).forEach((k) => walk(k.id)); }; s.selection.ids.forEach(walk); return [...out]; }

  toNode(o) { const zone = o.zoneId && this.saved.nodes.some((n) => n.id === o.zoneId) ? o.zoneId : null; return { id: o.id, type: 'note', x: o.x, y: o.y, w: o.w || 200, h: o.h || 200, rot: o.r || 0, z: o.z || 0, parentId: zone, groupId: o.groupId || null, locked: !!o.locked, hidden: false, style: {}, data: { of: o.id, v: ++this.n } }; }

  mount(host, opts = {}) {
    hangLoose(this.wall); const w = this.wall; this.saved = w.doc || blank;
    const s = this.surface = createSurface(host, {
      doc: { nodes: [...this.saved.nodes, ...this.notes.map((o) => this.toNode(o))], edges: this.saved.edges || [], ...(w.view && { view: w.view }) }, nodeTypes: this.types(), history: false, hotkeys: false, wheel: 'zoom', grid: this.gridOf(), minZoom: 0.04, maxZoom: 5, freeEdges: false, penOnly: 'auto',
      snap: settings.peek('sticky.snap', true) ? { objects: true, gaps: true, grid: false } : false, edgeDefaults: { kind: 'curve', arrow: 'none', color: 'ink-3', width: 1.75 }, label: `便利貼牆：${titleOf(w)}`, loadImage: (n) => (n.data.blobId ? blobs.blob(n.data.blobId) : null),
      onChange: (p, info) => this.changed(p, info), onUndo: () => store.undo(), onRedo: () => store.redo(), onEdit: (n, start) => { if (!start) this.typed(); }, onOpen: () => {},
      onBlank: (p) => this.write(p), onDropExternal: (dt, at, info) => this.dropped(dt, at, info), ...opts
    });
    if (!w.view) this.firstView();
    const on = (name, fn) => this.stops.push(s.on(name, fn)), listen = (t, name, fn, o) => { t.addEventListener(name, fn, o); this.stops.push(() => t.removeEventListener(name, fn, o)); };
    on('select', () => { const v = s.selection; this.sel.value = { ids: v.ids, edges: v.edges }; }); on('tool', () => { this.tool.value = s.tool; }); on('view', () => { const z = s.view.zoom; if (Math.abs(z - this.zoom.peek()) > 0.004) this.zoom.value = z; }); on('selbox', (r) => { this.rect.value = r; }); on('rest', () => this.keepView()); on('theme', () => this.relight());
    this.zoom.value = s.view.zoom; this.stops.push(store.on((e) => this.heard(e)));
    const fonts = () => { resetFonts(); this.repaint(); }; if (document.fonts) listen(document.fonts, 'loadingdone', fonts);
    const hide = () => { if (document.visibilityState === 'hidden') this.saveTyping(); }; listen(document, 'visibilitychange', hide); listen(window, 'pagehide', () => this.saveTyping());
    listen(host, 'keydown', (e) => this.key(e), true); listen(host, 'wheel', (e) => this.feelWheel(e), { capture: true, passive: true }); this.watchDays(listen); return s;
  }
  // 手機第一次打開：整面牆塞進來字就看不到了，先看左上角、讀得到字的大小
  firstView() {
    const s = this.surface, notes = s.getDoc().nodes.filter((n) => n.type === 'note'), small = s.el.clientWidth < 700 && notes.length > 4, one = small && notes.reduce((a, b) => (b.y + b.x * 0.4 < a.y + a.x * 0.4 ? b : a));
    s.fit(small ? notes.filter((n) => n.x < one.x + 300 && n.x > one.x - 60 && n.y < one.y + 500 && n.y > one.y - 60).map((n) => n.id) : undefined, { animate: false, ms: 0, maxZoom: 1 });
  }
  gridOf() { return (this.wall?.look || 'cream') === 'cream' ? { type: 'dots', size: 24 } : null; }
  destroy() { this.surface?.endEdit(true); this.endTrial(); clearTimeout(this.viewTimer); this.stops.splice(0).forEach((f) => f()); this.surface?.destroy(); this.surface = null; }
  // 觸控板兩指滑是移動，滑鼠滾輪是縮放：看滾動的樣子分得出來
  feelWheel(e) { if (e.ctrlKey || e.metaKey) return; const pad = e.deltaMode === 0 && (Math.abs(e.deltaX) > 0 || !Number.isInteger(e.deltaY) || Math.abs(e.deltaY) < 40), want = pad ? 'pan' : 'zoom'; if (this.wheel !== want) { this.wheel = want; this.surface.setOptions({ wheel: want }); } }
  relight() { const n = isNight(); resetFonts(); if (n !== this.night.peek()) this.night.value = n; }
  repaint(ids) { const s = this.surface; if (!s) return; s.refresh(ids || s.getDoc().nodes.map((n) => n.id)); }
  keepView() { clearTimeout(this.viewTimer); this.viewTimer = setTimeout(() => { if (this.surface && this.wall) store.update(this.id, { view: this.surface.view }, { undo: false, keepTime: true }); }, 900); }

  // ── 種類 ──
  types() {
    const look = (n) => lookFor(this.note(n.id), this.wall);
    return {
      note: { label: '便利貼', title: (n) => nameOf(this.note(n.id) || { kind: 'sticky' }), w: 200, h: 200, minW: 96, minH: 72, editable: true, liveResize: true, render: (n, el, ctx) => this.renderNote(n, el, ctx), lod: (n) => { const o = this.note(n.id); return o ? paperLod(o, look(n), this.night.peek()) : { fill: null }; }, draw: (n, p, ctx) => { const o = this.note(n.id); return o ? drawPaper(o, look(n), this.night.peek(), p, ctx) : undefined; } },
      zone: { label: '區域', title: (n) => n.data.title || '區域', w: 520, h: 420, minW: 160, minH: 120, container: (n) => true, accept: (zone, node) => node.type === 'note' || node.type === 'group', connect: false, obstacle: false, rotate: false, editable: true, liveResize: true, grip: (n, b) => ({ x: 0, y: 0, w: b.w, h: 46 }), render: (n, el, ctx) => paintZone(this, n, el, ctx), lod: (n) => zoneLod(n, this.night.peek()), draw: (n, p, ctx) => drawZone(n, p, ctx) }
    };
  }
  renderNote(n, el, ctx) {
    let o = this.note(n.id); if (!o) return;
    // 打完字的那一刻，引擎先重畫這一張、才通知我們存（onEdit）：這時資料還是打字前的，直接拿剛打的字來畫，
    // 不然新的一張會空白一下、改舊的會閃回舊字，要等存好之後的下一幀才對
    if (!ctx.editing && this.typing?.id === n.id && !this.typing.zone) o = { ...o, ...fromEdit(o, this.typing.text) };
    const look = lookFor(o, this.wall), night = this.night.peek(), plan = paintPaper(el, o, look, { w: n.w, h: n.h, night });
    if (!el.swOn) { el.swOn = true; el.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) { e.stopPropagation(); this.act(n.id, b.dataset.act, b.dataset); } }); }
    el.classList.toggle('is-typing', ctx.editing); if (ctx.editing) this.editor(o, el, look, ctx, plan); else if (el.swEd) { el.swEd.remove(); el.swEd = null; }
  }
  /** 直接在紙上打字：字一樣跟著大小變 */
  editor(o, el, look, ctx, plan) {
    let ed = el.swEd; const box = plan.text, size = () => { const got = ed.value ? fitText({ lines: linesOf(ed.value) }, box.w, box.h, measureFor(look), { min: look.min, max: plan.pics ? Math.min(look.max, 20) : look.max, lh: look.lh }) : { size: Math.min(look.max, 20) }, k = isIOS && got.size < 16 ? got.size / 16 : 1; Object.assign(ed.style, { left: box.x + 'px', top: box.y + 'px', width: box.w / k + 'px', height: (box.h + 4) / k + 'px', fontSize: got.size / k + 'px', transform: k < 1 ? `scale(${k})` : '' }); };
    if (ed) return size();
    ed = el.swEd = document.createElement('textarea'); Object.assign(ed, { className: 'sw-ed', value: editText(o), placeholder: '寫點什麼', spellcheck: false }); ed.setAttribute('aria-label', '便利貼的字'); this.typing = { id: o.id, text: ed.value, el: ed };
    const put = (text, at) => { ed.value = text; ed.setSelectionRange(at, at); ed.dispatchEvent(new Event('input')); };
    ed.addEventListener('input', () => { if (this.typing) this.typing.text = ed.value; ctx.edit.input(ed.value); size(); }); ed.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing || e.metaKey || e.ctrlKey || e.shiftKey) return; const next = enterIn(ed.value, ed.selectionStart); if (next) { e.preventDefault(); put(next.text, next.at); } });
    ed.swPut = put; el.append(ed); size(); ed.focus({ preventScroll: true }); ed.setSelectionRange(ed.value.length, ed.value.length); queueMicrotask(() => { this.editing.value = o.id; });
  }
  /** 編輯列的按鈕：游標那幾行變成可以勾的 */
  listHere() { const ed = this.typing?.el; if (!ed) return; const r = toggleChecks(ed.value, ed.selectionStart, ed.selectionEnd); ed.swPut(r.text, r.at); ed.focus({ preventScroll: true }); }
  insertText(text) { const ed = this.typing?.el; if (!ed) return; const a = ed.selectionStart, v = ed.value; ed.swPut(v.slice(0, a) + text + v.slice(ed.selectionEnd), a + text.length); }
  typed() { this.saveTyping(); this.typing = null; this.editing.value = null; }
  /** 打完、離開頁面、切到別的 App 都會存。一次編輯只占一步復原 */
  saveTyping() {
    const t = this.typing; if (!t) return; if (t.zone) { const n = this.surface.node(t.id), title = t.text.trim(); if (n && title !== (n.data.title || '')) this.surface.update([t.id], { 'data.title': title }, '改區域名稱'); return; }
    const draft = this.drafts.get(t.id);
    if (draft) {
      if (!t.text.trim() && !draft.images?.length) { this.drafts.delete(t.id); queueMicrotask(() => this.surface?.apply([{ op: 'del', kind: 'node', id: t.id }])); return; }
      this.drafts.delete(t.id); store.create('sticky', { ...draft, ...fromEdit(draft, t.text) }, { label: '新增便利貼' }); return;
    }
    const o = store.peek(t.id), next = o && fromEdit(o, t.text); if (next && (next.title !== o.title || next.content !== o.content)) store.update(o.id, next, { label: '改便利貼' });
  }
  act(id, what, data) {
    const o = store.peek(id); if (!o) return;
    if (what === 'tick') store.update(id, { content: toggleLine(o.content, +data.i) }, { label: '勾選' });
    else if (what === 'fold') { const plan = planOf(o, lookFor(o, this.wall)); store.update(id, o.fold ? { h: o.fold, fold: null } : { h: Math.max(o.h, plan.need), fold: o.h, z: this.top() + 1 }, { undo: false, keepTime: true }); } else if (what === 'play') import('./voice.mjs').then((m) => m.play(o));
  }

  // ── 引擎改了 → 存 ──
  changed(patches, info) {
    const s = this.surface, rest = [], inks = [], rules = [];
    store.tx(info.label || '改便利貼牆', () => {
      for (const p of patches) {
        const note = p.kind === 'node' && (p.op === 'set' ? s.node(p.id)?.type === 'note' : (p.value || p.prev)?.type === 'note');
        if (note && p.op === 'set') { const up = {}; for (const [k, v] of Object.entries(p.value)) if (GEO[k]) up[GEO[k]] = v ?? (k === 'locked' ? false : null); if ('h' in up) up.fold = null; const zone = up.zoneId && s.node(up.zoneId); if (zone) { const o = store.peek(p.id), r = rulePatch(zone, o); if (r) { Object.assign(up, r); rules.push([zone, r]); } } if (Object.keys(up).length) store.update(p.id, up, { keepTime: !('zoneId' in up) }); }
        else if (note && p.op === 'add') this.copied(p); else if (note) store.remove(p.id);
        else if (p.op === 'add' && p.value.type === 'ink' && this.inkOwner(p.value)) inks.push(p.value); else rest.push(p);
      }
      if (rest.length) { const d = s.getDoc(), skip = new Set(inks.map((n) => n.id)); this.saved = { nodes: d.nodes.filter((n) => n.type !== 'note' && !skip.has(n.id)), edges: d.edges }; store.update(this.id, { doc: this.saved }); this.saved = this.wall.doc; }
      for (const n of inks) this.inkOnto(n);
    });
    if (inks.length) queueMicrotask(() => this.surface?.apply(inks.map((n) => ({ op: 'del', kind: 'node', id: n.id })))); if (rest.length) this.rev.value++;
    if (rules.length) toast(sayRule(rules[0][0], rules[0][1], rules.length), { undo: true, icon: 'square-dashed' });
  }
  // 複製、貼上、按著 Alt 拖出來的：引擎先給了新的 id，這裡補成一筆真的資料。關聯和提醒不跟著複製
  copied(p) { const from = store.peek(p.value.data?.of); const v = p.value, { id: _, createdAt, updatedAt, version, taskId, eventId, noteId, links, deletedAt, goneWith, edits, _edits, ...data } = from || { content: '' }; store.create('sticky', { ...data, id: p.id, links: [], taskId: null, eventId: null, wallId: this.id, x: v.x, y: v.y, w: v.w, h: v.h, r: v.rot || 0, z: v.z || 0, zoneId: v.parentId || null, groupId: v.groupId || null, pinned: false, sample: undefined }); }
  // 筆畫的中心落在哪張紙上，就寫在那張紙上，之後跟著紙一起走
  inkOwner(n) { const c = centerOf(n), doc = this.surface.getDoc().nodes; for (let i = doc.length - 1; i >= 0; i--) if (doc[i].type === 'note' && inBox(toLocal(doc[i], c), { x: 0, y: 0, w: doc[i].w, h: doc[i].h })) return doc[i]; return null; }
  inkOnto(n) { const host = this.inkOwner(n), o = host && store.peek(host.id); if (!o) return; const c = toLocal(host, centerOf(n)), r = (v) => Math.round(v * 10) / 10; store.update(o.id, { ink: [...(o.ink || []), { d: inkPath(n), x: r(c.x - n.w / 2), y: r(c.y - n.h / 2), cx: r(n.w / 2), cy: r(n.h / 2), rot: r((n.rot || 0) - (host.rot || 0)), w: host.w, color: n.style.color || 'ink', opacity: n.style.opacity ?? (n.data.brush === 'highlighter' ? 0.45 : 1) }] }); }

  // ── 別處改了 → 畫面跟上（復原、待辦那邊改的、另一個分頁、芝芝） ──
  heard(e) {
    if (e.type === 'import') return void this.reload(); const ids = e.type === 'change' ? e.changes.map((c) => c.id || (c.after || c.before)?.id) : e.ids || []; if (!ids.length) return;
    for (const id of ids) this.pending.add(id); if (!this.queued) { this.queued = true; queueMicrotask(() => { this.queued = false; this.catchUp(); }); }
  }
  reload() { const w = this.wall; if (!w || !this.surface) return; this.saved = w.doc || blank; this.surface.setDoc({ nodes: [...this.saved.nodes, ...this.notes.map((o) => this.toNode(o))], edges: this.saved.edges || [], view: this.surface.view }); }
  catchUp() {
    const s = this.surface, ids = [...this.pending]; this.pending.clear(); if (!s || !this.wall) return; const patches = [], zones = new Set();
    if (ids.includes(this.id)) { const doc = this.wall.doc || blank; if (doc !== this.saved) { patches.push(...diffDocs(this.saved, doc)); this.saved = doc; } if (this.wall.look !== this.lookNow) { this.lookNow = this.wall.look; this.surface.setOptions({ grid: this.gridOf() }); this.repaint(); this.rev.value++; } }
    const home = homeWall()?.id === this.id, linked = new Map();
    for (const id of ids) {
      const o = store.peek(id); if (o && (o.kind === 'task' || o.kind === 'event')) { if (o.source?.kind === 'sticky') linked.set(o.source.id, 1); continue; } const node = s.node(id); if (!node && o?.kind !== 'sticky') continue; if (node && node.type !== 'note') continue;
      const here = o && !o.deletedAt && !o.archived && (o.wallId === this.id || (home && !store.peek(o.wallId))); if (node?.parentId) zones.add(node.parentId);
      if (!here) { if (node && !this.drafts.has(id)) patches.push({ op: 'del', kind: 'node', id }); continue; } const next = this.toNode(o); if (next.parentId) zones.add(next.parentId);
      if (!node) { patches.push({ op: 'add', kind: 'node', id, value: next }); continue; } const value = { 'data.v': next.data.v }; for (const k of Object.keys(GEO)) if ((node[k] ?? null) !== (next[k] ?? null)) value[k] = next[k]; patches.push({ op: 'set', kind: 'node', id, value });
    }
    if (patches.length) s.apply(fitPatches(patches, { node: s.node, edge: s.edge })); const again = [...zones, ...[...linked.keys()].filter((id) => s.node(id))]; if (again.length) s.refresh(again); this.rev.value++; if (this.hits.peek()) this.find(this.asked);
  }

  // ── 寫、放圖、貼上 ──
  top() { return this.surface.getDoc().nodes.reduce((z, n) => Math.max(z, n.z || 0), 0); }
  centre() { const r = this.surface.el.getBoundingClientRect(), i = this.insets || {}; return this.surface.toWorld(((i.left || 0) + r.width - (i.right || 0)) / 2, ((i.top || 0) + r.height - (i.bottom || 0)) / 2); }
  zoneAt(p) { return this.surface.getDoc().nodes.filter((n) => n.type === 'zone' && inBox(p, n)).pop() || null; }
  /** 開一張新的，馬上可以打字。at 是牆上的位置；沒給就貼在畫面中間沒有東西的地方 */
  write(at = null, extra = {}) {
    const s = this.surface; s.endEdit(true); this.endTrial(); const look = lookOf(this.wall.look), id = newId('sticky'), w = extra.w || look.w, h = extra.h || look.h, boxes = s.getDoc().nodes.filter((n) => n.type === 'note'), pos = at ? { x: at.x - w / 2, y: at.y - h / 2 } : freeSpot(boxes, w, h, this.centre(), look.air), zone = this.zoneAt({ x: pos.x + w / 2, y: pos.y + h / 2 });
    const draft = { id, kind: 'sticky', title: '', content: '', tags: [], links: [], color: settings.peek('sticky.color', PAPERS[0][0]), style: 'cream', look: null, wallId: this.id, start: null, due: null, assignee: null, taskId: null, ...pos, w, h, r: tiltFor(id, look.id), z: this.top() + 1, zoneId: zone?.id || null, ...extra }; Object.assign(draft, zone && rulePatch(zone, draft));
    if (zone?.data.tint && !extra.color) draft.color = zone.data.tint; this.drafts.set(id, draft); s.setTool('select'); s.apply([{ op: 'add', kind: 'node', id, value: this.toNode(draft) }]); s.edit(id); return id;
  }
  put(data, at, label = '新增便利貼') { const look = lookOf(this.wall.look), w = data.w || look.w, h = data.h || look.h, boxes = this.surface.getDoc().nodes.filter((n) => n.type === 'note'), p = at ? { x: at.x - w / 2, y: at.y - h / 2 } : freeSpot(boxes, w, h, this.centre(), look.air), id = newId('sticky'), zone = this.zoneAt({ x: p.x + w / 2, y: p.y + h / 2 }), base = { content: '', color: settings.peek('sticky.color', PAPERS[0][0]), ...data, id, wallId: this.id, ...p, w, h, r: tiltFor(id, look.id), z: this.top() + 1, zoneId: zone?.id || null }; const o = store.create('sticky', { ...base, ...(zone && rulePatch(zone, base)) }, { label }); return o.id; }
  async addPictures(files, at, onto = null) {
    const pics = [...files].filter((f) => f.type.startsWith('image/')); if (!pics.length) return 0; const ids = [];
    for (const f of pics) { try { const [blobId, size] = await Promise.all([blobs.put(f, { name: f.name }), imageSize(f)]); ids.push([blobId, size]); } catch (e) { console.warn(e); toast(`「${f.name || '圖片'}」讀不進來，換一張試試`, { tone: 'bad' }); } }
    if (!this.surface || !ids.length) return 0; const o = onto && this.note(onto);
    if (o) { const up = { images: [...(o.images || []), ...ids.map(([b]) => b)] }; if (this.drafts.has(onto)) { this.drafts.set(onto, { ...o, ...up }); this.surface.refresh([onto]); } else store.update(onto, up, { label: '放圖片' }); return ids.length; }
    const polaroid = this.wall.look === 'polaroid'; store.tx(`放 ${ids.length} 張圖`, () => ids.forEach(([b, size], i) => { const k = Math.max(0.6, Math.min(1.6, size.h / size.w)), w = 230, h = Math.round(polaroid ? (w - 24) * k + 60 : w * k); this.put({ images: [b], w, h }, at && { x: at.x + (i % 4) * 250, y: at.y + Math.floor(i / 4) * 270 }); })); return ids.length;
  }
  async dropped(dt, at, { node, from } = {}) {
    const files = [...(dt.files || [])], text = (dt.getData('text/uri-list') || dt.getData('text/plain') || '').trim(), onto = node && this.isNote(node) ? node : null, spot = from === 'paste' ? null : at;
    if (files.length) { if (!(await this.addPictures(files, spot, onto))) toast('牆上只放得了圖片，其他檔案放到筆記裡比較好找', { tone: 'warn' }); return; } if (text) { const id = this.put({ content: text.slice(0, 4000) }, spot, '貼上'); this.surface.select([id]); }
  }

  // ── 選到的東西 ──
  patch(ids, up, label) { store.tx(label, () => ids.forEach((id) => { const o = store.peek(id); if (o) store.update(id, typeof up === 'function' ? up(o) : up); })); }
  paint(ids, color) { settings.set('sticky.color', color); const zones = ids.filter((id) => this.surface.node(id)?.type === 'zone'), notes = ids.filter((id) => this.isNote(id)), draft = notes.filter((id) => this.drafts.has(id)); draft.forEach((id) => this.drafts.set(id, { ...this.drafts.get(id), color })); if (draft.length) this.surface.refresh(draft); store.tx('換顏色', () => { if (zones.length) this.surface.update(zones, { 'data.tint': color }, '換顏色'); this.patch(notes.filter((id) => !this.drafts.has(id)), { color }, '換顏色'); }); }
  /** 刪除。只刪區域時，裡面的便利貼留在牆上 */
  removeSelected() {
    const s = this.surface, { ids, edges } = s.selection, zones = ids.filter((id) => s.node(id)?.type === 'zone'), others = ids.filter((id) => !zones.includes(id)), n = this.picked().length; if (!ids.length && !edges.length) return;
    store.tx(n ? `刪除 ${n} 張便利貼` : zones.length ? '拿掉區域' : '刪除', () => { if (zones.length) { const kids = s.getDoc().nodes.filter((k) => zones.includes(k.parentId)); s.commit([...kids.map((k) => ({ op: 'set', kind: 'node', id: k.id, value: { parentId: null } })), ...zones.map((id) => ({ op: 'del', kind: 'node', id }))], '拿掉區域'); } if (others.length || edges.length) s.remove(others, edges); });
    toast(n ? (n > 1 ? `刪掉 ${n} 張` : '刪掉一張便利貼') : zones.length ? '拿掉區域了，便利貼還在' : '刪掉了', { undo: true, icon: 'trash' });
  }
  key(e) {
    const s = this.surface; if (e.isComposing || e.target.closest('.sw-ed, .cv-ui, input, textarea') || s.editing) return; const mod = e.metaKey || e.ctrlKey;
    if (this.trial.peek()) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); this.endTrial(e.key === 'Enter'); } return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && (s.selection.ids.length || s.selection.edges.length)) { e.preventDefault(); e.stopImmediatePropagation(); this.removeSelected(); } else if (!mod && !e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); e.stopImmediatePropagation(); this.write(); }
  }
  tidyZone(id) { const s = this.surface, zone = s.node(id), kids = s.getDoc().nodes.filter((n) => n.parentId === id && n.type === 'note').sort((a, b) => a.y - b.y || a.x - b.x); if (!kids.length) return; const r = tidyZone(zone, kids, 20); this.glide(); s.commit([...(r.h > zone.h ? [{ op: 'set', kind: 'node', id, value: { h: r.h } }] : []), ...[...r.spots].map(([k, p]) => ({ op: 'set', kind: 'node', id: k, value: { ...p, rot: 0 } }))], '把區域排整齊'); }
  glide() { if (reduced.peek()) return; const el = this.surface.el; el.classList.add('is-gliding'); clearTimeout(this.glideT); this.glideT = setTimeout(() => el.classList.remove('is-gliding'), 460); }

  // ── 整面換風格 ──
  setLook(id) {
    const from = this.wall.look || 'cream'; if (from === id) return; const notes = this.notes, plan = respread(notes, this.wall.doc?.nodes || [], lookOf(from), lookOf(id), this.centre()); this.glide();
    store.tx(`換成${lookOf(id).name}`, () => { for (const o of notes) store.update(o.id, { ...(!o.look && Math.abs(o.r || 0) <= 3 && { r: tiltFor(o.id, id) }), ...plan.spots.get(o.id) }, { keepTime: true }); store.update(this.id, { look: id, doc: { ...blank, ...this.wall.doc, nodes: plan.nodes } }); });
  }

  // ── 自動整理：先在牆上排給人看，套用才存 ──
  organize(how, given = null) {
    this.endTrial(); const s = this.surface, doc = s.getDoc().nodes, manual = new Set(doc.filter((n) => n.type === 'zone' && !n.data.auto).map((n) => n.id)), some = this.picked(), pool = some.length > 1 ? some : this.notes.filter((o) => !o.locked && !(o.zoneId && manual.has(o.zoneId))).map((o) => o.id), notes = pool.map((id) => store.peek(id)).filter(Boolean); if (notes.length < 2) { toast('牆上要有兩張以上才需要整理', { icon: 'sparkles' }); return false; }
    const groups = given || (how === 'color' ? byColor(notes) : how === 'person' ? byPerson(notes, (id) => titleOf(store.peek(id) || { title: String(id) })) : how === 'content' ? byContent(notes) : byDate(notes)), r = s.el.getBoundingClientRect(), box = unionBoxes(notes.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }))), air = lookOf(this.wall.look).air, others = unionBoxes(doc.filter((n) => manual.has(n.id)));
    const at = others && some.length < 2 ? { x: others.x + others.w / 2, y: others.y + others.h + 120 } : { x: box.x + box.w / 2, y: box.y + box.h / 2 }, plan = layoutGroups(groups, (id) => { const o = store.peek(id); return { w: o.w, h: o.h }; }, { air, ratio: Math.max(0.5, Math.min(2, r.width / Math.max(1, r.height - 160))), at }); if (others && some.length < 2) { const top = Math.min(...plan.zones.map((z) => z.y)), dy = others.y + others.h + 80 - top; plan.zones.forEach((z) => { z.y += dy; }); for (const [k, p] of plan.spots) plan.spots.set(k, { x: p.x, y: p.y + dy }); }
    const zoneOf = new Map(), old = doc.filter((n) => n.type === 'zone' && n.data.auto && !doc.some((k) => k.parentId === n.id && !pool.includes(k.id))), look = lookOf(this.wall.look), patches = old.map((n) => ({ op: 'del', kind: 'node', id: n.id })), born = plan.zones.map((z) => { const id = newId('z'); z.ids.forEach((k) => zoneOf.set(k, id)); return { op: 'add', kind: 'node', id, value: { id, type: 'zone', x: z.x, y: z.y, w: z.w, h: z.h, rot: 0, z: 0, style: {}, data: { title: z.title, tint: z.color || '', auto: true } } }; });
    this.plan = [...[...plan.spots].map(([id]) => ({ op: 'set', kind: 'node', id, value: { parentId: null, groupId: null } })), ...patches, ...born, ...[...plan.spots].map(([id, p]) => ({ op: 'set', kind: 'node', id, value: { ...p, rot: tiltFor(id, look.id), parentId: zoneOf.get(id) } }))];
    s.clear(); this.glide(); this.back = s.apply(this.plan); s.setOptions({ readOnly: true, insets: { ...this.insets, bottom: r.width < 700 ? 196 : 104 } }); s.fit(undefined, { maxZoom: 1 }); this.trial.value = { how, groups: groups.length, notes: notes.length }; return true;
  }
  endTrial(keep = false) { if (!this.trial.peek()) return; const s = this.surface; s.setOptions({ readOnly: false, insets: this.insets }); if (!keep) this.glide(); s.apply(this.back); if (keep) { s.commit(this.plan, '自動整理'); toast('整理好了', { undo: true, icon: 'check' }); } this.trial.value = null; this.plan = this.back = null; if (!keep) s.fit(undefined, { maxZoom: 1 }); }

  // ── 搜尋：不相符的變淡 ──
  find(q) { this.asked = q; const s = this.surface; if (!q?.trim()) { this.hits.value = null; s.mark(null); return; } const hit = this.notes.filter((o) => has([o.title, o.content, ...(o.tags || []), o.assignee && store.peek(o.assignee)?.title], q)).map((o) => o.id); this.hits.value = hit; s.mark(new Map(hit.map((id) => [id, {}])), { dimOthers: true }); }
  show(id, zoom = 1.1) { const s = this.surface; if (!s.node(id)) return; s.fit([id], { maxZoom: zoom }); s.select([id]); }

  // ── 拖到日曆：手指移到日期上會亮，放開就排進去，紙自己回到牆上原本的位置 ──
  watchDays(listen) {
    const s = this.surface, root = s.el, cell = (e) => { if (!root.classList.contains('is-busy') || s.mode || !this.picked().length) return null; for (const el of document.elementsFromPoint(e.clientX, e.clientY)) { const d = el.closest?.('[data-sw-day]'); if (d) return d; } return null; };
    listen(window, 'pointermove', (e) => { if (this.panel.peek() !== 'days') return; const d = cell(e)?.dataset.swDay || null; if (d !== this.over.peek()) this.over.value = d; }, true);
    listen(window, 'pointerup', (e) => { if (this.panel.peek() !== 'days') return; const d = cell(e); this.over.value = null; if (!d) return; const ids = this.picked(); root.dispatchEvent(new PointerEvent('pointercancel', { pointerId: e.pointerId, bubbles: true })); this.schedule(ids, d.dataset.swDay); }, true);
  }
  async schedule(ids, date, as = settings.peek('sticky.as', 'task')) {
    const { taskFrom } = await import('../tasks/logic.mjs'), list = ids.map((id) => store.peek(id)).filter(Boolean), gone = (id) => !id || !store.peek(id) || store.peek(id).deletedAt; if (!list.length) return; let made = 0;
    store.tx(`排到 ${fmtRelDay(date)}`, () => list.forEach((o) => {
      const dates = moveTo(o, date); store.update(o.id, dates); if (as === 'event') { if (gone(o.eventId)) made++; toEvent(o.id, dates); } else if (gone(o.taskId)) { made++; taskFrom(o.id, { reminders: o.reminders || [], dueTime: o.dueTime || null }); }
    }));
    toast(`${list.length > 1 ? list.length + ' 張' : `「${titleOf(list[0]).slice(0, 14)}」`}排在 ${fmtRelDay(date)}${made ? (as === 'event' ? '，日曆上有了' : '，待辦裡也有了') : ''}`, { undo: true, icon: 'calendar-check' });
  }
}
