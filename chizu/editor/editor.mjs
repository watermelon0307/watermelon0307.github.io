// 區塊編輯器本體：狀態、復原、鍵盤、整塊選取、拖曳。
// 計算在 model.mjs，打字在 surface.mjs，每種區塊的畫面在 blocks/，選單與工具列在 layer.mjs。
//
// 打字時不重畫（畫面已經是瀏覽器改好的），只有結構變了才重畫；所以一千個區塊打字也不會卡。
import { html, Component, useContext, useRef, useMemo, useLayoutEffect, useEffect, signal } from '../core/lib.mjs';
import { cx, isMac } from '../core/ui/hooks.mjs';
import { useDrop, useFileDrop } from '../core/ui/sort.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { listNumbers, hiddenIds, toBlocks, newBlock, blocksToText } from '../fmt/blocks.mjs';
import { blocksToHtml } from '../fmt/html-write.mjs';
import * as M from './model.mjs';
import { fromText, textRuns, plainOf, sizeOfContent, replace, slice } from './inline.mjs';
import { Surface, active, isFlat, caret } from './surface.mjs';
import { atEdge, boxSize, readContent } from './dom.mjs';
import { lookFor } from './links.mjs';
import { mountLayer } from './layer.mjs';
import { Handle, dropSpot } from './handle.mjs';
import { RowView, warm } from './rows.mjs';
import { BlockView } from './view.mjs';
import { EdCtx, opened } from './ctx.mjs';
import { store } from '../core/store.mjs';

const NOBODY = new Set();

export class Editor {
  constructor(props, parent) {
    Object.assign(this, { props, parent, rev: signal(0), picked: signal(NOBODY), Nested: BlockEditor, past: [], future: [], want: null, epoch: 0, blocks: null, seen: null, hover: null });
    this.look = lookFor(() => this.top.blocks); this.features = { slash: true, wiki: true, tag: true, at: true, marks: true };
    this.adopt(props.blocks, true);
  }
  get top() { return this.parent ? this.parent.top : this; }

  // ── 內容 ──
  adopt(blocks, first) {
    this.seen = blocks; if (blocks === this.blocks) return;
    const ok = Array.isArray(blocks) && blocks.every((b) => b && b.id && b.type), list = ok ? blocks : toBlocks(blocks);
    if (!first && !this.parent) { this.past.push({ blocks: this.blocks, sel: this.lastSel(), t: 0 }); const s = this.surface?.focused() && this.surface.last; if (s) this.want = { sel: s, quiet: true }; }
    this.blocks = list.length ? list : [M.paragraph()]; this.idx = null;
    if (this.picked.peek().size) this.picked.value = NOBODY;
  }
  at(id) { if (!this.idx) this.idx = new Map(this.blocks.map((b, i) => [b.id, i])); return this.idx.get(id) ?? -1; }
  get(id) { return this.blocks[this.at(id)] || null; }
  content(id) { return this.get(id)?.content ?? ''; }
  visible() { return M.visible(this.blocks); }
  lastSel() { return active.peek()?.surface.last || this.surface?.last || null; }

  commit(blocks, sel, { merge, label, out, silent } = {}) {
    if (blocks !== this.blocks) { this.record(merge); this.blocks = blocks; this.idx = null; this.emit(merge, label); }
    if (sel?.ids) this.pick(sel.ids, sel.edit); else if (sel?.a) { if (this.picked.peek().size) this.picked.value = NOBODY; if (!silent) this.want = { sel, out }; }
    if (!silent) this.rev.value++;
  }
  emit(merge, label) { this.seen = this.blocks; this.props.onChange?.(this.blocks, { merge: merge ? 'ed' : undefined, label: label || '編輯內容' }); }
  record(merge) {
    if (this.parent || this.holding) return;                                       // 分欄、表格裡面的改動由最外層記
    const now = Date.now(), t = this.past[this.past.length - 1]; this.future = []; if (this.group) this.holding = true;
    if (merge && t?.merge === merge && now - t.t < 900 && now - t.from < 6000) { t.t = now; return; }
    this.past.push({ blocks: this.blocks, sel: this.picked.peek().size ? { ids: [...this.picked.peek()] } : this.lastSel(), merge, t: now, from: now }); if (this.past.length > 300) this.past.shift();
  }
  // 好幾個動作算成一步
  together(fn) { const t = this.top; t.group = true; try { return fn(); } finally { t.group = t.holding = false; } }
  undo() { if (this.parent) return this.top.undo(); return this.travel(this.past, this.future); }
  redo() { if (this.parent) return this.top.redo(); return this.travel(this.future, this.past); }
  travel(from, to) {
    const x = from.pop(); if (!x) return false;
    to.push({ blocks: this.blocks, sel: this.lastSel() }); this.blocks = x.blocks; this.idx = null; this.emit(undefined, '復原');
    if (x.sel?.ids) this.pick(x.sel.ids.filter((id) => this.at(id) >= 0)); else { this.picked.value = NOBODY; if (x.sel) this.want = { sel: x.sel }; }
    this.rev.value++; return true;
  }
  run(r, opt) { if (!r) return false; this.commit(r.blocks, r.sel, opt); return true; }
  update(id, patch, { merge, label } = {}) {
    const i = this.at(id); if (i < 0) return; const b = this.blocks[i], p = typeof patch === 'function' ? patch(b) : patch; if (!p) return;
    const next = this.blocks.slice(), n = { ...b, ...p }; for (const k in p) if (p[k] === undefined) delete n[k]; next[i] = n; this.commit(next, null, { merge: merge && merge + id, label });
  }

  // ── 游標與焦點 ──
  mount(wrap, root) { this.wrap = wrap; this.root = root; this.surface = new Surface(root, this); root.__surface = this.surface; mountLayer(); if (this.props.autoFocus) this.focus(this.props.autoFocus === true ? undefined : this.props.autoFocus, 'end'); }
  unmount() { this.surface?.destroy(); this.surface = null; }
  // 畫完之後才放得了游標
  settle() {
    const w = this.want; this.want = null; const cur = this.root && this.surface; if (!cur) return;
    if (w) { this.place(w.sel, w); if (!w.quiet) cur.reveal(); }
  }
  // 這個位置可能在分欄、表格裡面的另一塊
  place(sel, opt) { const b = this.wrap?.querySelector(`[data-tid="${sel.f.id}"]`), s = b?.closest('[contenteditable=true]')?.__surface; return s ? s.place(sel, opt) : false; }
  focus(id, where = 'end') {
    const see = this.visible(), b = id ? this.get(id) : where === 'start' ? see[0] : see[see.length - 1]; if (!b) return;
    if (!M.isText(b)) { this.into(b.id, where === 'start' ? 1 : -1); return; }
    const sel = caret(b.id, where === 'start' ? 0 : sizeOfContent(b.content)); if (!this.place(sel)) { this.want = { sel }; this.rev.value++; }
  }
  // 進到程式碼、表格這種有自己輸入區的區塊；沒有的就整塊選起來。d：從上面來 1、從下面來 -1
  into(id, d = 1) {
    const row = this.wrap?.querySelector(`[data-id="${id}"]`); if (!row) return;
    const t = row.querySelector('textarea[data-ed]'); if (t) { t.focus({ preventScroll: true }); const o = d > 0 ? 0 : t.value.length; t.setSelectionRange(o, o); return; }
    const boxes = row.querySelectorAll('[data-tid]'), b = d > 0 ? boxes[0] : boxes[boxes.length - 1], s = b?.closest('[contenteditable=true]')?.__surface;
    if (s && s !== this.surface && this.get(id).type !== 'image') { s.place(caret(b.dataset.tid, d > 0 ? 0 : boxSize(b))); return; }
    this.pick([id]);
  }
  // 打開一塊：新加進來的會自己接手，已經在畫面上的由這裡放游標
  open(id, d = 1) { opened.set(id, true); requestAnimationFrame(() => requestAnimationFrame(() => { if (opened.has(id)) this.into(id, d); })); setTimeout(() => opened.delete(id), 3000); }
  // 從區塊裡面往外走（程式碼最後一行按下鍵）
  leave(id, d) {
    const see = this.visible(), n = see[see.findIndex((b) => b.id === id) + d];
    if (n) { if (M.isText(n)) this.focus(n.id, d > 0 ? 'start' : 'end'); else this.into(n.id, d); return; }
    if (d < 0) { if (this.parent) return; this.props.onExit?.(); return; }
    this.run(M.insertAfter(this.blocks, id, [M.paragraph()]));
  }
  pick(ids, edit) {
    if (edit) { this.picked.value = NOBODY; this.open(ids[0], -1); return; }
    this.picked.value = ids?.length ? new Set(ids) : NOBODY; if (!ids?.length) return;
    this.anchor = this.picked.peek().has(this.anchor) ? this.anchor : ids[0]; getSelection().removeAllRanges(); active.value = null;
    queueMicrotask(() => { const c = this.wrap?.querySelector(':scope > .ed-catch'); if (c) { c.value = ' '; c.focus({ preventScroll: true }); c.select(); } this.wrap?.querySelector(`[data-id="${ids[ids.length - 1]}"]`)?.scrollIntoView({ block: 'nearest' }); });
  }
  order(ids) { const s = new Set(ids); return this.blocks.filter((b) => s.has(b.id)).map((b) => b.id); }
  // 目前動作要用在哪些區塊：整塊選取的，或游標碰到的
  targets() { const p = this.picked.peek(); if (p.size) return this.order(p); const s = this.surface?.sel() || this.surface?.last; return s ? M.spans(this.blocks, s).map((x) => x.b.id) : []; }

  // ── surface 的 host ──
  readOnly() { return !!this.props.readOnly; }
  locked(id) { return !!this.get(id)?.locked; }
  refuse() { toast('這一塊鎖起來了，先從左邊的把手解鎖', { icon: 'lock' }); }
  typed(id, content) {
    const i = this.at(id); if (i < 0 || this.blocks[i].content === content) return;
    const next = this.blocks.slice(); next[i] = { ...this.blocks[i], content }; this.commit(next, null, { merge: 'type' + id, silent: true }); if (next[i].taskId) this.rename(id, next[i].taskId);
  }
  // 連著待辦的那一行：停下來之後把標題寫回待辦
  rename(id, task) { clearTimeout(this.naming); this.naming = setTimeout(() => { const b = this.get(id), o = store.peek(task), t = b && plainOf(b.content).trim(); if (o && t && b.taskId === task && t !== o.title) { this.named = t; store.update(task, { title: t }, { merge: 'title' + task }); } }, 700); }
  edit(list, sel, { out, label, merge } = {}) { const m = new Map(list); this.commit(this.blocks.map((b) => (m.has(b.id) && m.get(b.id) !== b.content ? { ...b, content: m.get(b.id) } : b)), sel, { out, label, merge }); }
  enter(sel) { let blocks = this.blocks, p = sel.f; if (!isFlat(sel)) { const r = M.removeRange(blocks, sel); if (!r) return; blocks = r.blocks; p = r.sel.f; } this.run(M.enter(blocks, p) || { blocks, sel: caret(p.id, p.o) }); }
  backStart(id) { if (!this.run(M.backAtStart(this.blocks, id)) && this.parent == null && this.at(id) === 0) this.props.onExit?.('back'); }
  deleteEnd(id) { this.run(M.deleteAtEnd(this.blocks, id)); }
  removeRange(sel) { this.run(M.removeRange(this.blocks, sel), { label: '刪除一段內容' }); }
  insert(sel, text) { const r = isFlat(sel) ? { blocks: this.blocks, sel } : M.removeRange(this.blocks, sel); if (!r) return; const p = r.sel.f, i = r.blocks.findIndex((b) => b.id === p.id), x = replace(r.blocks[i].content, p.o, p.o, textRuns(text)), out = r.blocks.slice(); out[i] = { ...out[i], content: x.content }; this.commit(out, caret(p.id, x.end)); }
  insertBlocks(list, afterId) {
    if (!list?.length) return; const body = toBlocks(list);
    if (afterId) { this.run(M.insertAfter(this.blocks, afterId, body)); return; }
    const p = this.picked.peek(), s = this.surface?.last && this.at(this.surface.last.f.id) >= 0 ? this.surface.last : null;
    this.run(p.size ? M.insertAt(this.blocks, { ids: [...p] }, body) : s ? M.insertAt(this.blocks, s, body) : M.insertAfter(this.blocks, null, body));
  }
  blockRule(id, rule, content) {
    const b = this.get(id); if (!b || b.locked) return false; const { type, drop, ...fields } = rule;
    if (b.type === type && type !== 'heading') return false;
    if (b.type !== 'paragraph' && !(type === 'heading' && b.type === 'heading') && !(type === 'checkbox' && b.type === 'bullet')) return false;
    this.typed(id, content); const rest = slice(content, drop), base = this.blocks.map((x) => (x.id === id ? { ...x, content: rest } : x)), r = M.convert(base, [id], type, fields); if (!r) return false;
    // 分隔線、程式碼、數學：後面要有一行可以接著打
    if (type === 'divider') { const i = r.blocks.findIndex((x) => x.id === id), n = r.blocks[i + 1]; if (M.isText(n) && !n.content) r.sel = caret(n.id, 0); else { const p = M.paragraph({ indent: b.indent }); r.blocks = [...r.blocks.slice(0, i + 1), p, ...r.blocks.slice(i + 1)]; r.sel = caret(p.id, 0); } }
    else if (type === 'code' || type === 'math') r.sel = { ids: [id], edit: true }; else r.sel = caret(id, 0);
    this.commit(r.blocks, r.sel, { label: '換成另一種區塊' }); return true;
  }
  all(sel) { const b = this.surface.find(sel.f.id), size = boxSize(b), full = sel.a.id !== sel.f.id || Math.abs(sel.a.o - sel.f.o) >= size; if (!full) { this.surface.place({ a: { id: sel.f.id, o: 0 }, f: { id: sel.f.id, o: size } }); return; } this.pick(this.visible().map((x) => x.id)); }
  select(sel) { if (!this.warmed) { this.warmed = true; warm(); } if (this.picked.peek().size) this.picked.value = NOBODY; const r = this.surface.find(sel.f.id)?.closest('.ed-b'); if (r !== this.cur) { this.cur?.classList.remove('is-cur'); r?.classList.add('is-cur'); this.cur = r; this.grip?.(); } this.props.onSelect?.(sel); }
  blur() { this.cur?.classList.remove('is-cur'); this.cur = null; this.grip?.(); }
  link(sel) { import('./layer.mjs').then((m) => m.editLink(this.surface, sel)); }

  key(e, sel) {
    const k = e.key.toLowerCase(), mod = isMac ? e.metaKey : e.ctrlKey, ids = () => this.targets();
    if (k === 'escape') { if (!sel) return false; this.pick(this.targets()); e.stopPropagation(); return true; }
    if (k === 'tab' && !mod && !e.altKey) { if (sel) this.run(M.shift(this.blocks, ids(), e.shiftKey ? -1 : 1, sel), { label: '縮排' }); return true; }
    if (mod && e.shiftKey && (k === 'arrowup' || k === 'arrowdown')) { this.nudge(k === 'arrowup' ? -1 : 1, sel); return true; }
    if (mod && k === 'enter' && sel) { const b = this.get(sel.f.id); if (b?.type === 'checkbox') { this.check(b.id); return true; } if (b?.type === 'toggle') { this.update(b.id, { open: b.open === false }); return true; } return false; }
    if (mod && !e.shiftKey && !e.altKey && k === 'd') { this.dupe(ids()); return true; }
    if (mod && e.altKey && /^Digit[0-8]$/.test(e.code)) { const [type, fields] = [['paragraph'], ['heading', { level: 1 }], ['heading', { level: 2 }], ['heading', { level: 3 }], ['checkbox'], ['bullet'], ['numbered'], ['toggle'], ['quote']][+e.code[5]]; this.turn(type, fields); return true; }
    if ((k === 'arrowup' || k === 'arrowdown') && !mod && !e.altKey && sel && isFlat(sel)) {
      const d = k === 'arrowup' ? -1 : 1, b = this.surface.find(sel.f.id); if (!b || !atEdge(b, d)) return false;
      const see = this.visible(), i = see.findIndex((x) => x.id === sel.f.id), n = see[i + d];
      if (!n) { if (d < 0 && !this.parent && this.props.onExit) { this.props.onExit(); return true; } return false; }
      if (M.isText(n)) return false;
      if (e.shiftKey) this.pick([sel.f.id, n.id]); else this.into(n.id, d); return true;
    }
    return !!this.props.onKey?.(e, sel);
  }
  // 整塊選取時的鍵盤（焦點在看不見的輸入框裡）
  pickKey(e) {
    if (e.isComposing) return; const ids = this.order(this.picked.peek()), k = e.key.toLowerCase(), mod = isMac ? e.metaKey : e.ctrlKey; if (!ids.length) return;
    const go = (f) => { e.preventDefault(); e.stopPropagation(); f(); }, see = this.visible();
    if (k === 'escape') return go(() => { const b = this.get(ids[ids.length - 1]); this.pick(null); if (M.isText(b)) this.focus(b.id, 'end'); });
    if (k === 'backspace' || k === 'delete') return go(() => this.remove(ids));
    if (k === 'enter') return go(() => { const b = this.get(ids[ids.length - 1]); if (M.isText(b)) this.focus(b.id, 'end'); else { this.picked.value = NOBODY; this.into(b.id, 1); if (this.picked.peek().size) this.run(M.insertAfter(this.blocks, b.id, [M.paragraph()])); } });
    if (k === 'tab') return go(() => this.run(M.shift(this.blocks, ids, e.shiftKey ? -1 : 1, { ids })));
    if (mod && k === 'a') return go(() => this.pick(see.map((b) => b.id)));
    if (mod && k === 'd') return go(() => this.dupe(ids));
    if (mod && k === 'z') return go(() => (e.shiftKey ? this.redo() : this.undo()));
    if (mod && k === '/') return go(() => this.openMenu(ids[0]));
    if (k === 'arrowup' || k === 'arrowdown') return go(() => {
      const d = k === 'arrowup' ? -1 : 1; if (mod && e.shiftKey) return this.nudge(d);
      const a = see.findIndex((b) => b.id === this.anchor), list = ids.map((id) => see.findIndex((b) => b.id === id)), lo = Math.min(...list), hi = Math.max(...list);
      if (!e.shiftKey) { const t = see[Math.max(0, Math.min(see.length - 1, (d < 0 ? lo : hi) + d))]; this.anchor = t.id; return this.pick([t.id]); }
      let f = a === lo ? hi : lo; f = Math.max(0, Math.min(see.length - 1, f + d)); this.pick(see.slice(Math.min(a, f), Math.max(a, f) + 1).map((b) => b.id));
    });
    if (k === ' ' || (k.length === 1 && !mod && !e.altKey)) e.preventDefault();
  }

  // ── 給選單、工具列用的動作 ──
  turn(type, fields, ids = this.targets()) { const sel = this.surface?.last, one = ids.length === 1 && sel?.f.id === ids[0]; const r = M.convert(this.blocks, ids, type, fields); if (!r) return; if (one && r.sel.a && r.blocks.some((b) => b.id === sel.f.id && M.isText(b))) r.sel = sel; this.commit(r.blocks, r.sel, { label: '換成另一種區塊' }); }
  remove(ids) { const r = M.removeBlocks(this.blocks, ids); if (!r) { this.refuse(); return; } this.commit(r.blocks, r.sel, { label: `刪除 ${ids.length} 個區塊` }); }
  nudge(d, sel, ids = this.targets()) { const r = M.nudge(this.blocks, ids, d); if (r) this.commit(r.blocks, this.picked.peek().size ? { ids } : sel || this.surface?.last, { label: '搬動區塊' }); }
  check(id, on) { const b = this.get(id); if (!b) return; const v = on ?? !b.checked; this.update(id, { checked: v }); if (b.taskId) import('../core/agenda.mjs').then((m) => m.setTaskDone(b.taskId, v)); }
  openMenu(id, anchor) { import('./blockmenu.mjs').then((m) => m.blockMenu(this, id, anchor)); }
  dupe(ids) { this.run(M.duplicate(this.blocks, ids), { label: '再做一份' }); }
  dragIds() { const id = this.hover || this.cur?.dataset.id, p = this.picked.peek(); return p.has(id) ? this.order(p) : id ? [id] : []; }

  // ── 剪貼簿 ──
  copy(sel) { return this.pack(M.fragment(this.blocks, sel), sel.a.id === sel.f.id); }
  pack(list, inline) { const data = encodeURIComponent(JSON.stringify(list)); return { text: inline && list.length === 1 ? plainOf(list[0].content).replace(/\uFFFC/g, () => blocksToText(list)) : blocksToText(list, { markers: true }), html: `<meta charset="utf-8"><div data-chizu="${data}">${blocksToHtml(list)}</div>` }; }
  copyPicked(e, cut) { const ids = this.order(this.picked.peek()); if (!ids.length) return; e.preventDefault(); const set = new Set(M.whole(this.blocks, ids)), d = this.pack(this.blocks.filter((b) => set.has(b.id))); e.clipboardData.setData('text/plain', d.text); e.clipboardData.setData('text/html', d.html); if (cut) this.remove(ids); }
  async paste(data, sel, opt = {}) {
    const clip = { html: data.getData('text/html'), text: data.getData('text/plain'), files: [...(data.files || [])] }, { readClipboard } = await import('./paste.mjs'), got = await readClipboard(clip, opt); if (!got) return;   // 事件結束後剪貼簿就讀不到了，要先抄下來
    const target = sel || { ids: this.order(this.picked.peek()) };
    if (got.link && sel && !isFlat(sel) && sel.a.id === sel.f.id) { this.surface.setLink(sel, got.link); return; }
    if (got.blocks?.length) this.run(M.insertAt(this.blocks, target, got.blocks), { label: '貼上' });
    if (got.link) import('./layer.mjs').then((m) => m.afterLink(this, got));
  }
  async addFiles(files, at) { const { filesToBlocks } = await import('./paste.mjs'), list = await filesToBlocks(files); if (!list.length) return; if (at) this.run(at.where === 'before' ? M.insertAfter(this.blocks, at.id, list, { before: true }) : M.insertAfter(this.blocks, at.id, list)); else this.insertBlocks(list); }

  // ── 瀏覽器（多半是手機鍵盤）直接改掉了不該動的節點 ──
  broken() { return this.root && this.root.querySelectorAll(':scope > .ed-b').length !== this.shown; }
  recover() {
    const rows = new Map([...this.root.children].filter((n) => n.dataset?.id).map((n) => [n.dataset.id, n])), sel = this.surface.sel(), hid = hiddenIds(this.blocks), out = [];
    for (const b of this.blocks) { const n = rows.get(b.id); if (hid.has(b.id)) out.push(b); else if (n) { const t = M.isText(b) && n.querySelector(`[data-tid="${b.id}"]`); out.push(t ? { ...b, content: readContent(t).content } : b); } }
    const stray = [...this.root.childNodes].filter((n) => !(n.nodeType === 1 && n.dataset.id)), text = stray.map((n) => n.textContent).join('').replace(/\u200B/g, ''); stray.forEach((n) => n.remove());
    if (text.trim() || !out.length) out.push(M.paragraph({ content: fromText(text) }));
    this.epoch++; this.commit(out, sel && out.some((b) => b.id === sel.f.id) ? caret(sel.f.id, sel.f.o) : caret(out[out.length - 1].id, sizeOfContent(out[out.length - 1].content)));
  }

  // ── 拖放 ──
  drop(data, spot) {
    if (!spot) return;
    if (data.type === 'blocks' && data.from === this) { const ids = data.ids; this.run(spot.side ? M.beside(this.blocks, ids, spot.id, spot.side) : M.moveTo(this.blocks, ids, spot.id, spot.where, spot.indent), { label: '搬動區塊' }); return; }
    let list = data.type === 'blocks' ? data.blocks : (data.ids || []).map((id) => newBlock('ref', { to: id, view: 'card' })); if (!list.length) return;
    const put = () => { const low = Math.min(...list.map((b) => b.indent || 0)); list = list.map((b) => ({ ...b, indent: b.indent - low })); this.run(M.insertAfter(this.blocks, spot.id, list, { before: spot.where === 'before' }), { label: '放進內容' }); };
    if (data.type === 'blocks' && data.from) { const same = data.from.top === this.top; const act = () => { if (data.from.parent === this || this.parent !== data.from) { data.from.remove(data.ids); } put(); }; if (same) this.together(act); else { put(); data.from.remove(data.ids); } } else put();
  }
  api() {
    return {
      focus: (id, w) => this.focus(id, w), insert: (list, after) => this.insertBlocks(list, after), undo: () => this.undo(), redo: () => this.redo(), canUndo: () => this.past.length > 0, blocks: () => this.blocks, editor: this,
      getSelection: () => { const p = this.picked.peek(); if (p.size) { const ids = this.order(p), s = new Set(M.whole(this.blocks, ids)); return { ids, text: blocksToText(this.blocks.filter((b) => s.has(b.id))) }; } const s = this.surface?.sel() || this.surface?.last; if (!s || isFlat(s)) return { ids: s ? [s.f.id] : [], text: '' }; const f = M.fragment(this.blocks, s); return { ids: M.spans(this.blocks, s).map((x) => x.b.id), text: blocksToText(f), blocks: f, sel: s }; },
      replace: (ids, list) => { const set = new Set(ids), i = this.blocks.findIndex((b) => set.has(b.id)); if (i < 0) return; const out = this.blocks.filter((b) => !set.has(b.id)); out.splice(i, 0, ...toBlocks(list)); this.commit(out.length ? out : [M.paragraph()], null, { label: '換掉內容' }); },
      scrollTo: (id) => { const n = this.wrap?.querySelector(`[data-id="${id}"]`); if (!n) return false; n.scrollIntoView({ block: 'center', behavior: document.documentElement.dataset.motion === 'off' ? 'auto' : 'smooth' }); n.classList.add('is-flash'); setTimeout(() => n.classList.remove('is-flash'), 1600); return true; }
    };
  }
}

class Row extends Component {
  shouldComponentUpdate(n) { const p = this.props; return n.b !== p.b || n.n !== p.n || n.on !== p.on || n.solo !== p.solo || n.ph !== p.ph || n.fold !== p.fold; }
  render(p) { return html`<${RowView} ...${p} />`; }
}

export const BlockEditor = (props) => (props.readOnly ? html`<${Quiet} ...${props} />` : html`<${Live} ...${props} />`);
function Quiet({ blocks, apiRef, compact, max, onCheck, ...p }) {
  const r = useRef(); useLayoutEffect(() => { if (!apiRef) return; apiRef.current = { blocks: () => blocks, focus() {}, insert() {}, replace() {}, undo() {}, redo() {}, getSelection: () => ({ ids: [], text: getSelection().toString() }), scrollTo: (id) => { const n = r.current?.querySelector(`[data-id="${id}"]`); n?.scrollIntoView({ block: 'center' }); return !!n; } }; return () => { apiRef.current = null; }; }, [blocks]);
  return html`<div ref=${r}><${BlockView} blocks=${blocks} compact=${compact} max=${max} onCheck=${onCheck} class=${p.class} /></div>`;
}
function Live(props) {
  const parent = useContext(EdCtx), ed = useMemo(() => new Editor(props, parent), []), wrap = useRef(), root = useRef();
  ed.props = props; if (props.blocks !== ed.seen) ed.adopt(props.blocks);
  ed.rev.value; const picked = ed.picked.value, blocks = ed.blocks, hid = hiddenIds(blocks), nums = listNumbers(blocks), rows = hid.size ? blocks.filter((b) => !hid.has(b.id)) : blocks; ed.shown = rows.length;
  useLayoutEffect(() => { ed.mount(wrap.current, root.current); if (props.apiRef) props.apiRef.current = ed.api(); return () => { ed.unmount(); if (props.apiRef) props.apiRef.current = null; }; }, []);
  useLayoutEffect(() => ed.settle());
  useDrop(wrap, { accept: (d) => d?.type === 'blocks' || d?.type === 'object', onOver: (d, p) => { ed.spot = dropSpot(ed, d, p); }, onLeave: () => dropSpot(ed, null), onDrop: (d) => { const s = ed.spot; dropSpot(ed, null); ed.drop(d, s); } });
  useFileDrop(wrap, (d) => { const s = dropSpot(ed, { type: 'file' }, d); dropSpot(ed, null); if (d.files.length) ed.addFiles(d.files, s); else ed.paste({ getData: (t) => (t === 'text/html' ? d.html : t === 'text/plain' ? d.text || d.url : ''), files: [], items: [] }, s ? { ids: [s.id] } : null); });
  const solo = rows.length === 1 && M.isEmptyText(rows[0]), last = rows[rows.length - 1];
  return html`<${EdCtx.Provider} value=${ed}><div class=${cx('ed', parent && 'is-nested', picked.size && 'has-pick', props.class)} ref=${wrap}>
    ${props.toolbar === 'top' && html`<${TopBar} ed=${ed} />`}
    <div class="ed-root" ref=${root} contenteditable="true" role="textbox" aria-multiline="true" aria-label=${props.label || '內容'} spellcheck=${false} autocapitalize="sentences" data-bar=${props.toolbar || 'float'}>${rows.map((b) => html`<${Row} key=${b.id + ':' + ed.epoch} b=${b} n=${nums.get(b.id)} on=${picked.has(b.id)} solo=${solo} ph=${solo ? props.placeholder : undefined} fold=${b.type === 'heading' && b.folded} ed=${ed} />`)}</div>
    <textarea class="ed-catch" tabindex="-1" inputmode="none" aria-label=${`已選取 ${picked.size} 個區塊`} onKeyDown=${(e) => ed.pickKey(e)} onCopy=${(e) => ed.copyPicked(e)} onCut=${(e) => ed.copyPicked(e, true)} onPaste=${(e) => { e.preventDefault(); ed.paste(e.clipboardData, null); }} onInput=${(e) => { e.target.value = ' '; }} onBlur=${() => setTimeout(() => { if (ed.picked.peek().size && document.activeElement !== document.body && !document.activeElement?.closest?.('.cz-over,.ed-layer,.ed-catch')) ed.picked.value = NOBODY; }, 60)} />
    ${props.handle !== false && html`<${Handle} ed=${ed} />`}
    <div class="ed-line" aria-hidden="true" />
    ${!props.compact && html`<div class="ed-tail" onPointerDown=${(e) => { e.preventDefault(); if (M.isEmptyText(last) || (parent && M.isText(last))) ed.focus(last.id); else ed.run(M.insertAfter(ed.blocks, null, [M.paragraph()])); }} />`}
  </div></${EdCtx.Provider}>`;
}
function TopBar({ ed }) { const [B, set] = useLazy(() => import('./bar.mjs').then((m) => m.DockBar)); return B ? html`<${B} ed=${ed} />` : html`<div class="ed-dock" />`; }
function useLazy(load) { const s = useMemo(() => signal(null), []); useEffect(() => { load().then((v) => { s.value = { v }; }); }, []); return [s.value?.v]; }
