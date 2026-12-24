// 編輯面：一個 contenteditable 根節點，裡面一列一塊。內容、選取、復原都由這裡管，畫面只重畫改到的那一列。
// 為什麼不用 Preact 畫每一列：打字與輸入法組字時瀏覽器會自己改 DOM，要由我們決定什麼時候可以碰它。
//   文字類：直接畫（marker＋.ed-txt）；其餘：放進 contenteditable=false 的框，用登記的 View 畫。
import { html, render, signal, effect } from '../core/lib.mjs';
import { PaneCtx } from '../core/router.mjs';
import { Guard } from '../core/ui/base.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { store } from '../core/store.mjs';
import { setTaskDone } from '../core/agenda.mjs';
import { today, fmtRelDay, dateOf, timeOf } from '../core/time.mjs';
import { listNumbers, hiddenIds, RICH_TYPES } from '../fmt/blocks.mjs';
import { blockType, blockName, isTextType, blocksSig } from './registry.mjs';
import { toneOf } from './blocks-text.mjs';
import { lenOf, marksAt, sameRuns, plainOf, readableOf } from './inline.mjs';
import * as M from './model.mjs';
import { make, iconEl, drawRuns, readRuns, isDrawn, offsetIn, pointAt } from './dom.mjs';
import { drawAtom, onNames } from './links.mjs';
import { History } from './history.mjs';

const ECHO = 120;
const sameBlock = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const samePoint = (a, b) => a.id === b.id && a.off === b.off;
export const sameSel = (a, b) => a === b || (!!a && !!b && samePoint(a.anchor, b.anchor) && samePoint(a.focus, b.focus));
const CK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.6l3.6 3.5 7.4-8"/></svg>';

export class Surface {
  // opts 會跟著 props 更新：{ readOnly checkable single placeholder noteId pane onChange onLeave api bottomInset }
  // wire(surface)：畫之前先把 api、選單、面板接上來（index.mjs）
  constructor(root, blocks, opts, wire) {
    Object.assign(this, { root, opts, rows: new Map(), sel: null, current: null, pending: null, composing: null, goalX: null, folds: new Map(), hidden: new Set() });
    this.tick = signal(0);                 // 選取或內容變了；工具列、字數、選單看這個
    this.picked = signal(null);            // 整塊選取：[id…]，沒有就是 null
    this.focused = signal(false);
    this.popup = signal(null);             // 打字叫出來的小選單（見 menus.mjs）
    this.finder = signal(null);            // 尋找（find.mjs）
    this.shade = signal(null);             // 開面板時，原本選到的範圍要留著顏色
    this.away = signal(false);             // 選單或面板開著：貼著鍵盤的工具列先收起來
    this.busy = signal(null);              // 芝芝正在處理哪幾塊
    this.tasks = signal([]);
    root._surface = this;
    wire?.(this);
    this.history = new History();
    this.recent = [];                      // 剛送出去的幾版內容，用來認出外面慢半拍的回音
    this.doc = blocks?.length ? blocks : [M.paragraph()];
    this.draw();
    this.stops = [
      listen(document, 'selectionchange', () => this.onSelectionChange()),
      onNames(() => this.refreshAtoms()),
      blocksSig.subscribe(() => this.refreshViews()),
      effect(() => { for (const [id, task] of this.tasks.value) { store.get(task); this.dressCheck(id); } })
    ];
  }
  destroy() {
    clearTimeout(this.behind);
    this.stops.forEach((f) => f());
    for (const row of this.rows.values()) this.unmount(row);
    this.rows.clear();
  }
  get readOnly() { return !!this.opts.readOnly; }
  get api() { return this.opts.api; }
  // 頁面給的功能（marks、onMark、onNote、blockItems）。分欄裡的編輯器自己沒有，就問外面那一個；同步區塊裡是別則筆記，不能算在這一則頭上
  hook(name) { const out = this.opts[name] ?? null, up = out === null && this.root.parentElement?.closest('.ed-body')?._surface; return up && up.opts.noteId === this.opts.noteId ? up.hook(name) : out; }
  block(id) { return this.rows.get(id)?._b || null; }
  runs(id) { return M.runsOf(this.block(id)); }

  // ── 改動 ──
  // 所有改動都走這裡：換上新的區塊、畫出來、記一步復原、通知外面
  apply(next, { sel, pick, label = '編輯', merge = null, record = true } = {}) {
    const prev = this.doc;
    if (next !== prev) {
      const key = record ? this.history.record(prev, next, { before: this.sel, after: sel || this.sel, label, merge }) : null;
      this.doc = next;
      this.draw(prev);
      this.emit({ merge: key || undefined, label });
    }
    if (pick) this.pick([].concat(pick)); else if (sel) this.select(sel);
    this.tick.value++;
    return next !== prev;
  }
  // 改一塊的文字。drawn：畫面上已經是新的樣子（瀏覽器自己打進去的），只要核對
  setRuns(id, runs, { sel, label = '打字', merge = 'type:' + id, drawn = false } = {}) {
    const i = M.indexOf(this.doc, id), b = this.doc[i];
    if (!b) return;
    const block = M.withRuns(b, runs), next = this.doc.slice();
    next[i] = block;
    if (!drawn) { this.apply(next, { sel, label, merge }); return; }
    const key = this.history.record(this.doc, next, { before: this.sel, after: sel || this.sel, label, merge });
    this.doc = next;
    this.rows.get(id)._b = block;
    this.emit({ merge: key, label });
    if (sel) this.sel = sel;
    this.settle(id);
    this.tick.value++;
  }
  emit(info) {
    const now = performance.now();
    this.recent = this.recent.filter((r) => now - r.t < ECHO);
    this.recent.push({ t: now, doc: this.doc, info });
    this.opts.onChange?.(this.doc, info);
  }
  // 外面送進來的：內容一樣的沿用，不必重畫；慢半拍、其實是我們剛剛送出去的舊內容也不理它，不然連續打字會被吃掉
  withMine(blocks) {
    const now = performance.now(), recent = this.recent.filter((r) => now - r.t < ECHO), mine = new Map(this.doc.map((b) => [b.id, b]));
    let news = false, late = false;
    const next = blocks.map((b) => {
      const had = mine.get(b.id);
      if (had && sameBlock(had, b)) return had;
      if (recent.some((r) => { const o = r.doc.find((x) => x.id === b.id); return o && sameBlock(o, b); })) { late = true; return had || b; }
      news = true;
      return b;
    });
    const shape = (d) => d.length === next.length && d.every((b, i) => b.id === next[i].id);
    if (news || !(shape(this.doc) || recent.some((r) => shape(r.doc)))) return next;
    if (late || !shape(this.doc)) this.behind = setTimeout(() => this.emit(recent.at(-1).info), ECHO * 2);         // 之後都沒有送新的來，就再告訴外面一次，存檔才會是最新的
    return this.doc;
  }
  update(id, patch, { merge, label = '修改內容' } = {}) {
    const i = M.indexOf(this.doc, id);
    if (i < 0) return;
    const next = this.doc.slice();
    next[i] = M.patchBlock(this.doc[i], patch);
    this.apply(next, { label, merge: merge ? `${id}:${merge}` : null });
  }
  // 外面換掉內容（復原、同步、芝芝修改）：只重畫不一樣的，游標留在原本的字旁邊
  load(blocks) {
    clearTimeout(this.behind);
    if (!blocks?.length && this.doc.length === 1 && this.doc[0].type === 'paragraph' && M.isBlank(this.doc[0])) return;          // 兩邊都是空的，不用換
    if (blocks !== this.doc && blocks?.length) blocks = this.withMine(blocks);
    if (blocks === this.doc) return;
    if (this.composing) return this.loadLater(blocks);
    const next = blocks?.length ? blocks : [M.paragraph()], prev = this.doc, sel = this.sel && this.carry(prev, next, this.sel), had = this.hasFocus();
    this.doc = next;
    this.draw(prev);
    const picks = this.picked.peek()?.filter((id) => this.rows.has(id));
    if (this.picked.peek()) this.showPicks(picks?.length ? picks : null);
    this.sel = sel;
    if (had && sel && !this.picked.peek()) this.place(sel);
    this.tick.value++;
  }
  // 正在組字：內容先換好，正在打的那一塊留自己的；畫面等組完字再更新（input.mjs）
  loadLater(blocks) {
    const id = this.composing.id, mine = this.block(id), at = M.indexOf(blocks, id), next = blocks.slice();
    if (at < 0) next.splice(Math.min(next.length, M.indexOf(this.doc, id)), 0, mine); else next[at] = mine;
    this.doc = next;
    this.late = true;
  }
  carry(prev, next, sel) {
    const move = (p) => {
      const now = next.find((b) => b.id === p.id);
      if (!now) return M.endOf(next[Math.max(0, Math.min(next.length, M.indexOf(prev, p.id)) - 1)]);
      const was = prev.find((b) => b.id === p.id);
      if (!was || was === now || !isTextType(now.type) || !isTextType(was.type)) return { id: p.id, off: Math.min(p.off, M.sizeOf(now)) };
      return { id: p.id, off: shiftOffset(plainOf(M.runsOf(was)), plainOf(M.runsOf(now)), p.off) };
    };
    return { anchor: move(sel.anchor), focus: move(sel.focus) };
  }
  undo() { this.replay('undo'); }
  redo() { this.replay('redo'); }
  replay(dir) {
    const r = this.history.step(this.doc, dir), was = this.doc, outer = this.root.parentElement.closest('.ed-body')?._surface;
    if (!r && outer) return outer.replay(dir);                             // 表格裡的一格沒有步驟了，換外面整篇的
    if (!r) return toast(dir === 'undo' ? '沒有可以復原的步驟' : '沒有可以重做的步驟');
    store.tx(dir === 'undo' ? '復原' : '重做', () => { this.apply(r.blocks, { sel: this.valid(r.sel, r.blocks), record: false, label: (dir === 'undo' ? '復原：' : '重做：') + r.label }); this.followTasks(was); });
  }
  valid(sel, blocks = this.doc) { return sel && [sel.anchor, sel.focus].every((p) => M.indexOf(blocks, p.id) >= 0) ? sel : null; }

  // ── 畫 ──
  draw(prev) {
    const want = new Set(this.doc.map((b) => b.id));
    for (const [id, row] of this.rows) if (!want.has(id)) { this.unmount(row); row.remove(); this.rows.delete(id); }
    let spot = this.root.firstChild, shape = !prev || prev.length !== this.doc.length;
    this.doc.forEach((b, i) => {
      let row = this.rows.get(b.id);
      if (!row || row._b.type !== b.type) { const old = row; row = this.makeRow(b); if (old) { if (old === spot) spot = row; this.unmount(old); old.replaceWith(row); } this.rows.set(b.id, row); shape = true; }
      else if (row._b !== b) { shape = shape || shapeOf(row._b) !== shapeOf(b); this.dress(row, b); }
      if (prev && !shape) shape = prev[i]?.id !== b.id;
      if (row === spot) { spot = spot.nextSibling; return; }
      if (spot && spot.nextSibling === row) { const lone = spot; spot = row.nextSibling; lone.remove(); return; }       // 有一塊被往下搬：把它抽走，後面的不用跟著動
      this.root.insertBefore(row, spot);
    });
    if (shape) this.arrange();
  }
  makeRow(b) {
    const row = make('div', '', { 'data-id': b.id }), def = blockType(b.type);
    if (isTextType(b.type)) {
      const mark = this.makeMark(b, def);
      row._txt = make('div', 'ed-txt');
      if (mark) { row._mk = mark; row.append(mark); }
      row.append(row._txt);
      if (b.type === 'heading') { row._fold = make('button', 'ed-fd', { type: 'button', contenteditable: 'false', tabindex: '-1', 'data-act': 'fold' }); row._fold.append(iconEl('chevron-down')); row.append(row._fold); }
    } else {
      row._isl = make('div', 'ed-isl', { contenteditable: 'false' });
      row.append(row._isl);
    }
    this.dress(row, b);
    this.dressNote(row);
    return row;
  }
  // 右邊的批註記號：marks 是 Map（哪一塊 → 幾則）
  dressNote(row) {
    const n = (!this.opts.single && this.hook('marks')?.get(row._b.id)) || 0;
    if ((row._nt || 0) === n) return;
    row._nt = n;
    row.querySelector(':scope > .ed-nt')?.remove();
    if (!n) return;
    const el = make('button', 'ed-nt', { type: 'button', contenteditable: 'false', tabindex: '-1', 'data-act': 'note', 'aria-label': n > 1 ? `看 ${n} 則批註` : '看批註' });
    el.append(iconEl('message-square-text'), n > 1 ? String(n) : '');
    row.append(el);
  }
  showMarks() { for (const row of this.rows.values()) this.dressNote(row); for (const el of this.root.querySelectorAll('.ed-body')) el._surface?.showMarks(); }
  // 文字左邊那一小塊：勾選框、三角形、提示框圖示。符號與編號用 CSS 畫，不放進 DOM，複製時才不會跟著走
  makeMark(b, def) {
    const act = (name, role) => make('button', 'ed-mk', { type: 'button', contenteditable: 'false', tabindex: '-1', 'data-act': name, role });
    if (b.type === 'checkbox') { const m = act('check', 'checkbox'); m.innerHTML = CK; return m; }
    if (b.type === 'toggle') { const m = act('fold'); m.append(iconEl('chevron-right')); return m; }
    if (b.type === 'callout') return act('tone');
    if (b.type === 'bullet' || b.type === 'numbered') return make('span', 'ed-mk', { contenteditable: 'false', 'aria-hidden': 'true' });
    return def.View ? make('div', 'ed-mk ed-own', { contenteditable: 'false' }) : null;
  }
  dress(row, b) {
    const was = row._b, tint = b.type === 'callout' ? toneOf(b.tone).tint : null;
    row._b = b;
    const cls = ['ed-b', 'is-' + b.type, b.type === 'heading' && 'is-h' + b.level, tint && 't-' + tint, b.color && 'has-c', b.bg && 'has-bg', b.locked && 'is-locked', !row._txt && 'is-x', b.align && 'al-' + b.align].filter(Boolean).join(' ');
    if (row._cls !== cls) { row.className = cls + (this.isPicked(b.id) ? ' is-pick' : '') + (this.current === b.id ? ' is-cur' : ''); row._cls = cls; }
    if (was?.color !== b.color || was?.bg !== b.bg) { setVar(row, '--c', b.color && `var(--${b.color}-ink)`); setVar(row, '--b', b.bg && `var(--${b.bg}-soft)`); }
    if (!row._txt) return this.mount(row, row._isl);
    if (row._mk?.classList.contains('ed-own')) this.mount(row, row._mk);
    if (b.type === 'checkbox') this.dressCheck(b.id, row);
    if (b.type === 'callout' && (was?.tone !== b.tone || was?.icon !== b.icon || !row._mk.firstChild)) { row._mk.replaceChildren(b.icon && /[^\x00-\x7F]/.test(b.icon) ? b.icon : iconEl(b.icon || toneOf(b.tone).icon)); row._mk.setAttribute('aria-label', toneOf(b.tone).name + '，按一下換別種'); }
    if (!was || was.locked !== b.locked) { if (b.locked) row._txt.contentEditable = 'false'; else row._txt.removeAttribute('contenteditable'); }
    if (!was || M.runsOf(was) !== M.runsOf(b)) this.drawText(row);
    this.dressA11y(row, b);
  }
  dressA11y(row, b) {
    const t = row._txt, head = b.type === 'heading';
    if (head) { t.setAttribute('role', 'heading'); t.setAttribute('aria-level', b.level); }
    if (b.type !== 'paragraph') { row.setAttribute('role', 'group'); row.setAttribute('aria-label', blockName(b)); }
  }
  isChecked(b) { const t = b.taskId && store.peek(b.taskId); return t && !t.deletedAt ? t.status === 'done' : !!b.checked; }
  dressCheck(id, row = this.rows.get(id)) {
    if (row?._b.type !== 'checkbox') return;
    const on = this.isChecked(row._b);
    row.classList.toggle('is-done', on);
    row._mk.classList.toggle('is-linked', !!row._b.taskId);
    row._mk.setAttribute('aria-checked', on);
    row._mk.setAttribute('aria-label', (on ? '取消完成：' : '完成：') + (readableOf(M.runsOf(row._b)).slice(0, 40) || '這一項'));
    this.dressDue(row, on);
  }
  // 右邊的期限（沒有期限就看排在哪天幾點）；已經是真的待辦的話，點下去可以打開它
  dressDue(row, on) {
    const task = row._b.taskId && store.peek(row._b.taskId), real = task && !task.deletedAt, due = real ? task.due || dateOf(task.plannedAt || task.start || '') : row._b.due, at = (real && (task.due ? task.dueTime : timeOf(task.plannedAt || ''))) || '', key = `${due || ''}|${at}|${!!real}|${on}`, say = due && fmtRelDay(due) + (at && ' ' + at);
    if (row._due === key) return;
    row._due = key;
    row.querySelector(':scope > .ed-due')?.remove();
    if (!due && !real) return;
    const el = make(real ? 'button' : 'span', 'ed-due' + (due && !on && due < today() ? ' is-late' : ''), { contenteditable: 'false', ...(real ? { type: 'button', tabindex: '-1', 'data-act': 'task', 'aria-label': (due ? say + '，' : '') + '打開這件待辦' } : {}) });
    el.append(due ? say : iconEl('arrow-up-right'));
    row.append(el);
  }
  drawText(row, host) {
    drawRuns(row._txt, M.runsOf(row._b), { host, atom: (el, atom) => drawAtom(el, atom, this.doc) });
    row._host = !!host;
  }
  // 打完字後核對：畫面跟內容該有的樣子一致就不碰；不一致（變成標籤、網址、用掉的零寬字）才重畫這一塊
  settle(id) {
    const row = this.rows.get(id);
    if (!row?._txt || this.composing) return;
    const runs = M.runsOf(row._b);
    row._txt.classList.toggle('is-empty', !runs.length);
    if (isDrawn(row._txt, runs)) return;
    this.drawText(row);
    if (this.sel?.focus.id === id && this.hasFocus()) this.place(this.sel);
  }
  // 種類、縮排、收合變了才需要：編號、藏起來的、縮排、提示文字
  arrange() {
    const nums = listNumbers(this.doc), hidden = this.hidden = hiddenIds(this.folds.size ? this.doc.map((b) => (this.folds.has(b.id) ? { ...b, ...this.folds.get(b.id) } : b)) : this.doc);
    const alone = this.doc.length === 1, tasks = [];
    this.doc.forEach((b, i) => {
      const row = this.rows.get(b.id), num = nums.get(b.id) ? nums.get(b.id) + '.' : null;
      if (row._in !== b.indent) { row._in = b.indent; row.style.setProperty('--in', b.indent || 0); }
      if (row.hidden !== hidden.has(b.id)) row.hidden = hidden.has(b.id);
      if (num && row._mk.dataset.n !== num) row._mk.dataset.n = num;
      if (b.type === 'bullet') row._mk.dataset.d = (b.indent || 0) % 3;
      if (b.type === 'toggle' || b.type === 'heading') this.dressFold(row, b, i);
      if (row._txt) { const ph = this.hint(b, alone); if (row._ph !== ph) { row._ph = ph; row._txt.dataset.ph = ph; } }
      if (b.taskId) tasks.push([b.id, b.taskId]);
    });
    this.root.classList.toggle('is-alone', alone);
    if (tasks.length || this.tasks.peek().length) this.tasks.value = tasks;
  }
  isFolded(b) { const own = this.folds.get(b.id); return b.type === 'toggle' ? (own ? !own.open : b.open === false) : own ? own.folded : !!b.folded; }
  dressFold(row, b, i) {
    const shut = this.isFolded(b), inside = M.foldEnd(this.doc, i) - i - 1;
    row.classList.toggle('is-shut', shut);
    if (b.type === 'toggle') { row._mk.setAttribute('aria-expanded', !shut); row._mk.setAttribute('aria-label', shut ? '展開' : '收合'); }
    if (shut && inside) row.dataset.more = inside; else delete row.dataset.more;
    if (row._fold) { row._fold.hidden = !inside; row._fold.setAttribute('aria-expanded', !shut); row._fold.setAttribute('aria-label', shut ? `展開這一節，裡面有 ${inside} 塊` : '收合這一節'); }
  }
  hint(b, alone) {
    if (b.type === 'paragraph') return alone ? this.opts.placeholder ?? '' : this.opts.touch ? '' : '按 / 插入';
    return { bullet: '項目', numbered: '項目', checkbox: '要做的事', toggle: '標題，底下的可以收起來', quote: '引用的話', callout: '想提醒的事' }[b.type] || blockName(b);
  }
  mount(row, host) {
    const b = row._b, def = blockType(b.type), View = def?.View || (b.type === 'divider' ? Rule : Unknown);
    render(html`<${PaneCtx.Provider} value=${this.opts.pane}><${Guard} name=${def?.name || '這一塊'}><${View} block=${b} api=${this.api} readOnly=${this.readOnly || !!b.locked} selected=${this.isPicked(b.id)}
      update=${(patch, o) => this.update(b.id, patch, o)} /></${Guard}></${PaneCtx.Provider}>`, host);
  }
  unmount(row) { const host = row._isl || (row._mk?.classList.contains('ed-own') && row._mk); if (host) render(null, host); }
  refreshViews() { for (const row of this.rows.values()) if (row._isl) this.mount(row, row._isl); }
  refreshAtoms() { for (const el of this.root.querySelectorAll('.ed-wl,.ed-rf')) if (el._atom && !this.composing) drawAtom(el, el._atom, this.doc); }

  // ── 選取 ──
  hasFocus() { return document.activeElement === this.root; }
  rowOf(node) { let n = node?.nodeType === 1 ? node : node?.parentElement; while (n && n.parentNode !== this.root) n = n.parentNode; return n?._b ? n : null; }
  isPicked(id) { return !!this.picked.peek()?.includes(id); }
  pointOf(node, offset) {
    if (node === this.root) { const row = this.root.children[Math.min(offset, this.root.children.length - 1)]; return row ? (offset < this.root.children.length ? M.startOf(row._b) : M.endOf(row._b)) : null; }
    const row = this.rowOf(node), txt = row?._txt;
    if (!row) return null;
    if (!txt) return { id: row._b.id, off: node === row && offset > 0 ? 1 : 0 };
    if (txt.contains(node)) return { id: row._b.id, off: offsetIn(txt, node, offset) };
    const after = node === row ? offset > [...row.childNodes].indexOf(txt) : !!(txt.compareDocumentPosition(node) & 4);
    return after ? M.endOf(row._b) : M.startOf(row._b);
  }
  readSelection() {
    const s = getSelection();
    if (!s.rangeCount || !this.root.contains(s.anchorNode) || !this.root.contains(s.focusNode)) return null;
    const anchor = this.pointOf(s.anchorNode, s.anchorOffset), focus = this.pointOf(s.focusNode, s.focusOffset);
    return anchor && focus ? { anchor, focus } : null;
  }
  // 瀏覽器的 selectionchange 會晚一步，動作開始前先讀一次最新的
  refresh() { if (!this.picked.peek() && this.hasFocus()) { const got = this.readSelection(); if (got && !sameSel(got, this.sel)) { this.sel = got; this.pending = null; } } return this.sel; }
  onSelectionChange() {
    if (this.composing || (!this.readOnly && !this.hasFocus())) return;      // 焦點在特殊區塊自己的輸入框裡，不關我們的事
    const got = this.readSelection();
    if (!got) return;
    if (this.picked.peek()) { if (this.held && sameSel(got, this.held)) return; this.showPicks(null); }
    if (sameSel(got, this.sel)) return;
    if (!this.readOnly && M.isCaret(got) && !isTextType(this.block(got.focus.id).type)) return this.pick([got.focus.id]);
    this.sel = got;
    this.history.close();
    this.leaveHost();
    this.setCurrent(got.focus.id);
    this.shadeRange();
    this.tick.value++;
  }
  // 選好位置並把游標放過去
  select(sel, { focus = true, reveal = true } = {}) {
    if (this.picked.peek()) this.showPicks(null);
    this.sel = sel;
    this.pending = null;
    this.leaveHost();
    if (focus && !this.hasFocus()) this.root.focus({ preventScroll: true });
    this.place(sel);
    this.setCurrent(sel.focus.id);
    this.shadeRange();
    if (reveal) this.reveal();
    this.tick.value++;
  }
  place(sel) {
    const a = this.domPoint(sel.anchor), f = this.domPoint(sel.focus);
    if (a && f) getSelection().setBaseAndExtent(a[0], a[1], f[0], f[1]);
  }
  domPoint({ id, off }) { const row = this.rows.get(id); return !row ? null : row._txt ? pointAt(row._txt, off) : [row, off ? row.childNodes.length : 0]; }
  setCurrent(id) {
    if (this.current === id) return;
    this.rows.get(this.current)?.classList.remove('is-cur');
    this.rows.get((this.current = id))?.classList.add('is-cur');
  }
  // 跨區塊選字時，中間的圖片也要看得出來被選到
  shadeRange() {
    const r = M.isCaret(this.sel) ? null : M.ordered(this.doc, this.sel), on = new Set(r && r.i !== r.j ? this.doc.slice(r.i, r.j + 1).filter((b) => !isTextType(b.type) && (b.id !== r.to.id || r.to.off) && (b.id !== r.from.id || !r.from.off)).map((b) => b.id) : []);
    if (!on.size && !this.shaded?.size) return;
    for (const id of new Set([...on, ...(this.shaded || [])])) this.rows.get(id)?.classList.toggle('is-in', on.has(id));
    this.shaded = on;
  }

  // 整塊選取。原生選取也一起蓋上去，⌘C 才會觸發複製；用手指點的（focus:false）不蓋，免得跳出鍵盤與系統的選字選單
  pick(ids, { focus = !this.opts.touch || this.hasFocus(), quiet = false } = {}) {
    const list = ids.filter((id) => this.rows.has(id));
    if (!list.length) return;
    this.head = this.head && list.includes(this.head) ? this.head : list[list.length - 1];
    if (!this.origin || !list.includes(this.origin)) this.origin = list[0];
    this.showPicks(list);
    this.setCurrent(this.head);
    const set = new Set(list), all = this.doc.filter((b) => set.has(b.id));
    this.sel = this.held = { anchor: M.startOf(all[0]), focus: M.endOf(all[all.length - 1]) };
    if (focus) { this.root.focus({ preventScroll: true }); this.place(this.held); } else { this.root.blur(); getSelection().removeAllRanges(); }
    if (!quiet) this.say(list.length > 1 ? `已選取 ${list.length} 塊` : `已選取：${blockName(all[0])}`);
    this.tick.value++;
  }
  showPicks(list) {
    const old = this.picked.peek() || [], now = list || [];
    this.picked.value = list;
    if (!list) this.held = this.origin = this.head = this.passing = null;
    this.root.classList.toggle('is-picking', !!list);
    for (const id of new Set([...old, ...now])) { const row = this.rows.get(id); if (!row || old.includes(id) === now.includes(id)) continue; row.classList.toggle('is-pick', now.includes(id)); if (row._isl) this.mount(row, row._isl); }
  }
  // 現在動作的對象：整塊選取的，或選取範圍碰到的每一塊
  targets() {
    if (this.picked.peek()) return this.doc.filter((b) => this.isPicked(b.id)).map((b) => b.id);
    const r = M.ordered(this.doc, this.sel);
    return r ? this.doc.slice(r.i, r.j + 1).filter((b, k, all) => k < all.length - 1 || !k || r.to.off > 0 || r.i === r.j).map((b) => b.id) : [];
  }
  // 收起來的內容跟著標題一起走：剪下、刪除時看不到的那些也算在內
  withHidden(ids) {
    const set = new Set(ids);
    this.doc.forEach((b, i) => { if (set.has(b.id) && (b.type === 'toggle' || b.type === 'heading') && this.isFolded(b)) for (let j = i + 1, end = M.foldEnd(this.doc, i); j < end; j++) set.add(this.doc[j].id); });
    return this.doc.filter((b) => set.has(b.id));
  }
  text() { const r = this.picked.peek() ? null : this.sel; return r && !M.isCaret(r) ? readableSlice(this.doc, r) : ''; }
  // 接著打字要帶的樣式
  typingMarks() { const { id, off } = this.sel.focus; return this.pending || marksAt(this.runs(id), off); }
  setPending(marks) {
    this.pending = marks;
    const { id, off } = this.sel.focus, row = this.rows.get(id);
    this.drawText(row, { off, marks });
    this.place(this.sel);
    this.tick.value++;
  }
  leaveHost() {
    for (const el of this.root.querySelectorAll('[data-host]')) { const row = this.rowOf(el); if (row && !this.composing) { this.drawText(row); if (this.hasFocus() && this.sel) this.place(this.sel); } }
    this.pending = null;
  }

  // ── 位置與捲動 ──
  caretRect() {
    const s = getSelection();
    if (!s.rangeCount || !this.root.contains(s.focusNode)) return null;
    const r = document.createRange();
    r.setStart(s.focusNode, s.focusOffset);
    const box = r.getClientRects();
    if (box.length) return box[box.length - 1];
    const el = s.focusNode.nodeType === 1 ? s.focusNode.childNodes[s.focusOffset] || s.focusNode.lastChild || s.focusNode : s.focusNode.parentElement, own = (el.nodeType === 1 ? el : s.focusNode.parentElement).getBoundingClientRect();
    return own.height ? new DOMRect(own.left, own.top, 0, own.height) : this.rows.get(this.sel?.focus.id)?.getBoundingClientRect() || null;
  }
  scroller() {
    for (let n = this.root.parentElement; n; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
    return document.scrollingElement;
  }
  reveal() {
    const r = this.caretRect();
    if (!r) return;
    const box = this.scroller(), page = box === document.scrollingElement, vv = window.visualViewport, edge = page ? { top: 0, bottom: innerHeight } : box.getBoundingClientRect();
    const top = Math.max(edge.top, vv?.offsetTop || 0), bottom = Math.min(edge.bottom, vv ? vv.offsetTop + vv.height : innerHeight) - (this.opts.bottomInset?.() || 0);
    const by = this.opts.typewriter ? r.top - (top + (bottom - top) * 0.42) : r.bottom > bottom - 24 ? r.bottom - bottom + 24 : r.top < top + 12 ? r.top - top - 12 : 0;
    if (Math.abs(by) > 1) box.scrollBy({ top: by, behavior: 'instant' });
  }
  say(text) { this.opts.say?.(text); }

  // ── 勾選與收合 ──
  toggleCheck(id) {
    const b = this.block(id), on = !this.isChecked(b), task = b.taskId && store.peek(b.taskId);
    if (this.readOnly && !this.opts.checkable) return;
    store.tx(on ? '完成待辦' : '取消完成', () => {
      if (task && !task.deletedAt) setTaskDone(b.taskId, on);
      const now = task && !task.deletedAt ? store.peek(b.taskId).status === 'done' : on;         // 重複的待辦做完會換到下一次，勾選框會自己放開
      if (now !== !!b.checked) this.update(id, { checked: now }, { label: on ? '完成待辦' : '取消完成' }); else this.dressCheck(id);
    });
  }
  // 復原之後，連著的待辦也要一起回到那個狀態
  followTasks(was) {
    const old = new Map(was.map((b) => [b.id, b]));
    for (const b of this.doc) { const o = old.get(b.id), t = b.taskId && store.peek(b.taskId); if (t && !t.deletedAt && !t.repeat && o && !!o.checked !== !!b.checked && (t.status === 'done') !== !!b.checked) setTaskDone(b.taskId, !!b.checked); }
  }
  toggleFold(id) {
    const b = this.block(id), shut = this.isFolded(b);
    const patch = b.type === 'toggle' ? { open: shut } : { folded: !shut };
    if (this.readOnly) { this.folds.set(id, patch); this.arrange(); } else this.update(id, patch, { label: shut ? '展開' : '收合' });
    if (this.sel && this.hidden.has(this.sel.focus.id)) this.select(M.at(id, M.sizeOf(b)));       // 游標被收進去了，移到標題上
    this.say(shut ? '已展開' : '已收合');
  }
  // 讓某一塊看得到：打開收著它的那些
  open(id) {
    const i = M.indexOf(this.doc, id);
    for (let k = i - 1; k >= 0; k--) { const b = this.doc[k]; if ((b.type === 'toggle' || b.type === 'heading') && this.isFolded(b) && M.foldEnd(this.doc, k) > i) this.toggleFold(b.id); }
  }
  lockedIn(ids) { return ids.some((id) => this.block(id)?.locked); }
  refuseLocked(ids = this.targets()) { if (!this.lockedIn(ids)) return false; toast('這一塊鎖住了，要改請先解鎖', { icon: 'lock' }); return true; }
}

const shapeOf = (b) => `${b.type}|${b.indent}|${b.level || ''}|${b.open === false}|${!!b.folded}|${b.start ?? ''}|${b.taskId || ''}`;
const setVar = (el, k, v) => { if (v) el.style.setProperty(k, v); else el.style.removeProperty(k); };
export function listen(target, type, fn, opts) { target.addEventListener(type, fn, opts); return () => target.removeEventListener(type, fn, opts); }
export const readableSlice = (doc, sel) => M.sliceOf(doc, sel).blocks.map((b) => (RICH_TYPES.has(b.type) || isTextType(b.type) ? readableOf(M.runsOf(b)) : '')).join('\n');
// 內容在別處被改過：頭尾相同的部分不動，游標跟著它旁邊的字走
export function shiftOffset(was, now, off) {
  let a = 0, z = 0;
  const max = Math.min(was.length, now.length);
  while (a < max && was[a] === now[a]) a++;
  while (z < max - a && was[was.length - 1 - z] === now[now.length - 1 - z]) z++;
  if (off <= a) return off;
  return off >= was.length - z ? now.length - (was.length - off) : Math.min(off, now.length - z);
}
const Rule = () => html`<hr class="ed-hr" />`;
const Unknown = ({ block }) => html`<div class="ed-unk"><b>這一塊還不能顯示</b><small>${block.format || block.type}${typeof block.content === 'string' && block.content ? '：' + block.content.slice(0, 120) : ''}</small></div>`;
export { lenOf, sameRuns, readRuns };
