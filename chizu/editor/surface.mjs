// 一塊可以打字的地方：一個 contenteditable 的根，裡面有很多段文字（data-tid）。筆記、表格、單行說明都用這一套。
// 原則：一般打字與輸入法組字交給瀏覽器，打完再讀回來；會動到結構的（換行、跨段刪除、貼上…）全部攔下來自己做。
//
// host 要提供（沒有的就當作不支援）：
//   content(id) look(token) readOnly() locked(id)
//   typed(id, content, sel, type)　瀏覽器已經改好畫面　　edit([[id, content]], sel, { out, merge })　要重畫
//   enter(sel) backStart(id) deleteEnd(id) removeRange(sel) insert(sel, 純文字) blockRule(id, rule, content) → 處理了沒
//   paste(DataTransfer, sel, { plain }) copy(sel) → { text, html }　undo() redo() key(e, sel) → 處理了沒　all(sel)
//   broken() recover()　瀏覽器動到了不該動的節點　　features { slash, wiki, tag, at, marks }
import { signal } from '../core/lib.mjs';
import { isMac } from '../core/ui/hooks.mjs';
import { plainOf, markRule, blockRule, replace, setMark, hasMark, marksAt, clearMarks, sizeOfContent, stepBack, stepForward, textRuns, linkAround, slice, toContent, ATOM, NONE } from './inline.mjs';
import { draw, read, mark, offsetOf, pointOf, boxSize, ZW, caretRect } from './dom.mjs';

const EDITABLE = '[contenteditable=true],[contenteditable=""]';
const parentOf = (n) => (n?.nodeType === 1 ? n : n?.parentElement);
export const caret = (id, o) => ({ a: { id, o }, f: { id, o } });
export const isFlat = (s) => !!s?.a && s.a.id === s.f.id && s.a.o === s.f.o;

// 現在在打字的是哪一塊；工具列、選單都看這個
export const active = signal(null);                                // { surface, sel, at }
// 游標前面觸發選單的字：'/'、'[['、'#'、'@'
export const trigger = signal(null);                               // { surface, id, kind, query, from, to, rect }

export class Surface {
  constructor(root, host) {
    Object.assign(this, { root, host, composing: false, last: null, muted: false });
    const on = (t, k, f, o) => { const g = f.bind(this); t.addEventListener(k, g, o); this.offs.push(() => t.removeEventListener(k, g, o)); };
    this.offs = [];
    on(root, 'keydown', this.onKey); on(root, 'beforeinput', this.onBefore); on(root, 'input', this.onInput);
    on(root, 'compositionstart', this.onCompose); on(root, 'compositionend', this.onComposed);
    on(root, 'copy', this.onCopy); on(root, 'cut', this.onCopy); on(root, 'paste', this.onPaste);
    on(root, 'dragstart', (e) => { if (this.owns(e.target)) e.preventDefault(); });
    on(root, 'focusin', () => this.sync()); on(root, 'focusout', () => setTimeout(() => this.blur(), 0));
    on(document, 'selectionchange', this.sync);
  }
  destroy() { this.offs.forEach((f) => f()); this.offs = []; if (active.peek()?.surface === this) active.value = null; if (trigger.peek()?.surface === this) trigger.value = null; }

  // ── 位置 ──
  owns(node) { return parentOf(node)?.closest(EDITABLE) === this.root; }
  boxes() { return [...this.root.querySelectorAll('[data-tid]')].filter((b) => b.closest(EDITABLE) === this.root); }
  box(id) { return this.boxes().find((b) => b.dataset.tid === id) || null; }
  find(id) { const b = this.root.querySelector(`[data-tid="${id}"]`); return b && b.closest(EDITABLE) === this.root ? b : null; }
  content(id) { return this.host.content(id) ?? ''; }
  sel() {
    const s = getSelection(); if (!s.rangeCount || !this.owns(s.anchorNode)) return null;
    const a = this.locate(s.anchorNode, s.anchorOffset, 1), f = s.isCollapsed ? a : this.owns(s.focusNode) ? this.locate(s.focusNode, s.focusOffset, -1) : a;
    return a && f ? { a, f } : null;
  }
  locate(node, off, side) {
    const b = parentOf(node).closest('[data-tid]');
    if (b && this.root.contains(b)) return { id: b.dataset.tid, o: offsetOf(b, node, off) };
    // 停在兩段中間（分隔線旁邊、整塊最外層）：找最近的一段
    const r = document.createRange(); r.setStart(node, off); let prev = null;
    for (const x of this.boxes()) { if (r.comparePoint(x, 0) >= 0) { if (side > 0 || !prev) return { id: x.dataset.tid, o: 0 }; break; } prev = x; }
    return prev && { id: prev.dataset.tid, o: boxSize(prev) };
  }
  place(sel, opt = {}) {
    if (!sel?.a) return false;
    const a = this.find(sel.a.id), f = sel.f.id === sel.a.id ? a : this.find(sel.f.id); if (!a || !f) return false;
    if (document.activeElement !== this.root) this.root.focus({ preventScroll: true });
    const flat = isFlat(sel), q = pointOf(f, sel.f.o, opt), p = flat ? q : pointOf(a, sel.a.o), s = getSelection();
    if (s.anchorNode !== p.node || s.anchorOffset !== p.offset || s.focusNode !== q.node || s.focusOffset !== q.offset) s.setBaseAndExtent(p.node, p.offset, q.node, q.offset);
    this.last = sel; return true;
  }
  focused() { return document.activeElement === this.root; }
  reveal(gap = 72) {
    const c = caretRect(); if (!c) return;
    const v = globalThis.visualViewport, bottom = (v ? v.offsetTop + v.height : innerHeight) - gap; let box = this.root; while (box && box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (!box || box === document.body) return;
    const r = box.getBoundingClientRect(), lo = r.top + 40, hi = Math.min(r.bottom - 24, bottom);
    if (c.bottom > hi) box.scrollTop += c.bottom - hi; else if (c.top < lo) box.scrollTop -= lo - c.top;
  }

  // ── 選取變了 ──
  sync() {
    if (this.composing || this.muted || !this.focused()) return;
    const sel = this.sel(); if (!sel) return;
    this.last = sel; this.host.select?.(sel);
    active.value = { surface: this, sel, t: Date.now() };
    const t = trigger.peek(); if (t?.surface === this && (t.id !== sel.f.id || !isFlat(sel) || sel.f.o < t.from)) trigger.value = null;
  }
  blur() {
    if (this.focused()) return;
    this.pendingAppend = null;
    if (this.composing) { this.composing = false; this.readBack('compositionend'); }
    if (active.peek()?.surface === this && !document.activeElement?.closest?.('[data-edkeep]')) active.value = null;
    if (trigger.peek()?.surface === this) trigger.value = null;
    this.host.blur?.();
  }

  // ── 鍵盤 ──
  onKey(e) {
    if (!this.focused()) return;   // 裡面還有別的輸入框（程式碼、欄位），那些自己處理
    if (e.isComposing || e.keyCode === 229) {
      // 選了好幾段才開始用輸入法：先把選到的刪掉，組字才不會把別段的節點弄壞
      if (!this.composing && e.keyCode === 229) { const s = this.sel(); if (s && s.a.id !== s.f.id && !this.host.readOnly?.()) this.host.removeRange?.(s); }
      return;
    }
    if (this.menuKey?.(e)) { e.preventDefault(); e.stopPropagation(); return; }
    const sel = this.sel(), mod = isMac ? e.metaKey : e.ctrlKey, k = e.key.toLowerCase();
    if (this.host.key?.(e, sel)) { e.preventDefault(); return; }
    if (e.defaultPrevented || !sel) return;
    const run = (f) => { e.preventDefault(); e.stopPropagation(); f(); };
    if (mod && !e.altKey) {
      if (k === 'a' && this.host.all) return run(() => this.host.all(sel));
      if (this.host.readOnly?.()) return;
      if (k === 'z') return run(() => (e.shiftKey ? this.host.redo?.() : this.host.undo?.()));
      if (k === 'y') return run(() => this.host.redo?.());
      if (this.host.features?.marks === false) return;
      const m = !e.shiftKey ? { b: 'bold', i: 'italic', u: 'underline', e: 'code' }[k] : { x: 'strike', s: 'strike', h: 'mark' }[k];
      if (m) return run(() => this.toggle(m));
      if (k === 'k' && !e.shiftKey && (!isFlat(sel) || linkAround(this.content(sel.f.id), sel.f.o))) return run(() => this.host.link?.(sel));
      if (k === '\\') return run(() => this.clear());
    }
    if (k === 'arrowleft' || k === 'arrowright') this.step(e, sel, mod);
  }
  // 左右鍵：旁邊是連結小方塊或守位字時自己走一格，不然要按兩下才會動
  step(e, sel, mod) {
    if (mod || e.altKey || (!e.shiftKey && !isFlat(sel))) return;
    const d = e.key === 'ArrowLeft' ? -1 : 1, { id, o } = sel.f, plain = plainOf(this.content(id)), s = getSelection(), n = s.focusNode, zw = n?.nodeType === 3 && (d < 0 ? n.data[s.focusOffset - 1] : n.data[s.focusOffset]) === ZW;
    if ((d < 0 ? plain[o - 1] : plain[o]) !== ATOM && !zw) return;
    let p = { id, o: d < 0 ? stepBack(plain, o) : stepForward(plain, o) };
    if (p.o === o) { const list = this.boxes(), b = list[list.findIndex((x) => x.dataset.tid === id) + d]; if (!b) return; p = { id: b.dataset.tid, o: d < 0 ? boxSize(b) : 0 }; }
    e.preventDefault(); this.place({ a: e.shiftKey ? sel.a : p, f: p });
  }

  // ── 改內容之前 ──
  onBefore(e) {
    this.pendingAppend = null;
    if (!this.focused()) return;
    const h = this.host, t = e.inputType, sel = this.sel(), stop = (f) => { if (e.cancelable) e.preventDefault(); f?.(); };
    if (h.readOnly?.()) return stop();
    if (!sel) return stop();
    if (t === 'historyUndo') return stop(() => h.undo?.());
    if (t === 'historyRedo') return stop(() => h.redo?.());
    const one = sel.a.id === sel.f.id, flat = isFlat(sel), { id, o } = sel.f;
    if (h.locked?.(id) || (!one && h.locked?.(sel.a.id))) return stop(() => h.refuse?.());
    if (this.composing || e.isComposing || t === 'insertCompositionText' || t === 'insertFromComposition' || t === 'deleteCompositionText' || t === 'deleteByComposition') return;
    switch (t) {
      case 'insertText':
        if (e.data == null) return;
        if (!flat || /\n/.test(e.data)) return stop(() => this.type(sel, e.data));
        // WebKit 偶爾在新段落把第二個字插到第一個字之前。只記錄可核對的單一
        // 純文字節點，瀏覽器的選取範圍與預計插入位置都必須在第一個字之後。
        if (o > 0 && o <= 2 && e.data && !e.defaultPrevented && e.getTargetRanges) {
          const [range] = e.getTargetRanges(), node = range?.startContainer;
          if (node?.nodeType === 3 && node.length === o && node.data !== ZW && node.parentElement?.dataset.tid === id &&
              node.parentElement.childNodes.length === 1 && node === range.endContainer &&
              range.startOffset === o && range.endOffset === o && [...node.data].length === 1) {
            this.pendingAppend = { id, before: node.data, text: e.data };
          }
        }
        return;                                                                   // 一般打字：瀏覽器做
      case 'insertReplacementText': if (!one) stop(); return;                     // 自動修正
      case 'insertParagraph': return stop(() => h.enter?.(sel));
      case 'insertLineBreak': return stop(() => this.type(sel, '\n'));
      case 'insertFromPaste': case 'insertFromYank': case 'insertFromDrop': return stop(() => { if (e.dataTransfer && !this.pasted) h.paste?.(e.dataTransfer, sel, {}); });
      case 'formatBold': return stop(() => this.toggle('bold'));
      case 'formatItalic': return stop(() => this.toggle('italic'));
      case 'formatUnderline': return stop(() => this.toggle('underline'));
      case 'formatStrikeThrough': return stop(() => this.toggle('strike'));
      case 'deleteByCut': case 'deleteByDrag': return stop();
      default:
    }
    if (/^delete/.test(t)) {
      if (!flat) return stop(() => (one ? this.swap(id, Math.min(sel.a.o, o), Math.max(sel.a.o, o), []) : h.removeRange?.(sel)));
      const plain = plainOf(this.content(id)), back = !/Forward/.test(t);
      if (back && o === 0) return stop(() => h.backStart?.(id));
      if (!back && o >= plain.length) return stop(() => h.deleteEnd?.(id));
      const near = back ? plain[o - 1] : plain[o];
      if (/^deleteContent/.test(t) && (near === ATOM || near === '\n')) return stop(() => this.swap(id, back ? o - 1 : o, back ? o : o + 1, []));
      return;
    }
    if (/^(insert|format)/.test(t)) stop();                                       // 清單、對齊、縮排…瀏覽器內建的排版一律不要
  }
  // 選了一段再打字：自己換掉，樣式跟著第一個字
  type(sel, text) {
    if (sel.a.id !== sel.f.id) { this.host.insert?.(sel, text); return; }
    const from = Math.min(sel.a.o, sel.f.o), to = Math.max(sel.a.o, sel.f.o), c = this.content(sel.a.id), m = marksAt(c, from < to ? from + 1 : from);
    this.swap(sel.a.id, from, to, textRuns(text, m.link && from === to ? NONE : m.marks));
  }
  swap(id, from, to, runs, opt) { const r = replace(this.content(id), from, to, runs); this.host.edit([[id, r.content]], caret(id, r.end), opt); }

  // ── 瀏覽器改完了：讀回來 ──
  onInput(e) {
    const pending = this.pendingAppend;
    this.pendingAppend = null;
    if (!this.focused()) return;
    if (this.composing || e.isComposing) { this.host.composing?.(); return; }
    if (pending && e.inputType === 'insertText' && e.data === pending.text) {
      const selection = getSelection(), node = selection.focusNode;
      // 僅修正新字完整出現在錯誤一側、且游標也停在那裡的情況。沿用正常的
      // 回讀、格式規則與復原紀錄，不攔截組字、自動更正或手動移到句首的輸入。
      if (selection.isCollapsed && selection.focusOffset === pending.text.length &&
          node?.nodeType === 3 && node.parentElement?.dataset.tid === pending.id &&
          node.parentElement.childNodes.length === 1 && this.root.contains(node) &&
          node.data === pending.text + pending.before) {
        node.data = pending.before + pending.text;
        selection.collapse(node, node.length);
      }
    }
    this.readBack(e.inputType, e.data);
  }
  onCompose(e) { this.pendingAppend = null; if (!this.focused()) return; const s = this.sel(); if (s && s.a.id !== s.f.id) this.host.removeRange?.(s); this.composing = true; const b = s && this.find(s.f.id); b?.removeAttribute('data-empty'); }
  onComposed(e) { if (!this.composing) return; this.composing = false; this.readBack('compositionend', e.data); this.sync(); }
  readBack(type = '', data = '') {
    const s = getSelection(), n = s.focusNode, h = this.host;
    if (h.broken?.()) { h.recover?.(); return; }
    const b = n && parentOf(n)?.closest('[data-tid]'); if (!b || !this.root.contains(b)) { h.recover?.(); return; }
    const id = b.dataset.tid, { runs, dirty } = read(b), content = toContent(runs), o = offsetOf(b, s.focusNode, s.focusOffset), sel = caret(id, o);
    b.__c = content; mark(b, content);
    const typed = type === 'insertText' || type === 'compositionend';
    if (typed && data && this.rules(id, content, o, data)) return;
    if (dirty || (!content && !b.querySelector('br'))) { draw(b, content, h.look); this.place(sel); }
    this.last = sel; h.typed(id, content, sel, type);
    this.watch(id, content, o);
  }
  rules(id, content, o, data) {
    const last = data.slice(-1), h = this.host, before = plainOf(content).slice(0, o);
    if (h.blockRule && ' \u3000`-$—'.includes(last)) { const r = blockRule(before, { whole: before.length === sizeOfContent(content) }); if (r && h.blockRule(id, r, content)) return true; }
    if (h.features?.marks === false) return false;
    const m = markRule(content, o, last); if (!m) return false;
    h.typed(id, content, caret(id, o), 'rule');                                   // 先記一步：按復原會回到剛打出來的原文
    const r = replace(content, m.from, m.to, m.put); h.edit([[id, r.content]], caret(id, r.end), { out: true }); trigger.value = null; return true;
  }
  // 游標前面是不是在叫選單
  watch(id, content, o) {
    const f = this.host.features || {}, old = trigger.peek(), line = plainOf(content).slice(0, o); let m, hit = null;
    if (f.slash && (m = /(?:^|[\s\uFFFC])([/／、])([^\s/／、]{0,12})$/.exec(line)) && (m[1] !== '、' || m.index === 0 && line[0] === '、')) hit = { kind: '/', query: m[2] };
    else if (f.wiki !== false && (m = /(?:\[\[|【【|「「)([^\]\n\uFFFC]{0,40})$/.exec(line))) hit = { kind: '[[', query: m[1], skip: 2 };
    else if (f.tag !== false && (m = /(?:^|[\s\uFFFC，。、；：（）「」])[#＃]([\p{L}\p{N}_/-]{0,20})$/u.exec(line))) hit = { kind: '#', query: m[1] };
    else if (f.at !== false && (m = /(?:^|[^A-Za-z0-9._%+-])[@＠]([^\s@\uFFFC]{0,16})$/.exec(line))) hit = { kind: '@', query: m[1] };
    if (!hit) { if (old?.surface === this) trigger.value = null; return; }
    const from = o - hit.query.length - (hit.skip || 1);
    if (this.quiet && this.quiet.id === id && this.quiet.from === from) return;       // 按過 Esc 的不要再跳出來
    this.quiet = null; trigger.value = { surface: this, id, kind: hit.kind, query: hit.query, from, to: o, rect: old?.id === id && old.from === from ? old.rect : caretRect() };
  }
  dismiss() { const t = trigger.peek(); if (t?.surface === this) { this.quiet = { id: t.id, from: t.from }; trigger.value = null; } }
  // 選單選好了：把觸發的字換成結果
  fill(t, runs, opt) { trigger.value = null; if (document.activeElement !== this.root) this.root.focus({ preventScroll: true }); this.swap(t.id, t.from, t.to, typeof runs === 'string' ? textRuns(runs) : runs, { out: true, ...opt }); }

  // ── 樣式 ──
  // 選取範圍碰到的每一段 → [id, from, to]
  parts(sel = this.sel() || this.last) {
    if (!sel) return [];
    if (sel.a.id === sel.f.id) return [[sel.a.id, Math.min(sel.a.o, sel.f.o), Math.max(sel.a.o, sel.f.o)]];
    const list = this.boxes().map((b) => b.dataset.tid), i = list.indexOf(sel.a.id), j = list.indexOf(sel.f.id), [p, q] = i < j ? [sel.a, sel.f] : [sel.f, sel.a];
    return list.slice(Math.min(i, j), Math.max(i, j) + 1).map((id) => [id, id === p.id ? p.o : 0, id === q.id ? q.o : sizeOfContent(this.content(id))]);
  }
  has(name, value) { const sel = this.sel() || this.last; if (!sel) return false; if (isFlat(sel)) { const m = marksAt(this.content(sel.f.id), sel.f.o); return name === 'code' ? m.code : m.marks.has(name) && (value === undefined || m.marks.get(name) === value); } const list = this.parts(sel).filter(([, a, b]) => b > a); return list.length > 0 && list.every(([id, a, b]) => hasMark(this.content(id), a, b, name, value) || !plainOf(slice(this.content(id), a, b)).trim()); }
  toggle(name, value = true) {
    const sel = this.sel() || this.last; if (!sel || this.host.readOnly?.()) return;
    if (!this.focused()) this.place(sel);
    const on = value !== null && this.has(name, value === true ? undefined : value);
    if (isFlat(sel)) { this.markCaret(sel, name, on ? null : value); return; }
    this.host.edit(this.parts(sel).filter(([id, a, b]) => b > a && !this.host.locked?.(id)).map(([id, a, b]) => [id, setMark(this.content(id), a, b, name, on ? null : value)]), sel, { label: '改樣式' });
  }
  clear() { const sel = this.sel() || this.last; if (!sel || isFlat(sel)) return; this.host.edit(this.parts(sel).map(([id, a, b]) => [id, clearMarks(this.content(id), a, b)]), sel, { label: '清掉樣式' }); }
  setLink(sel, href) { this.host.edit(this.parts(sel).map(([id, a, b]) => [id, setMark(this.content(id), a, b, 'link', href ? { href } : null)]), sel, { label: href ? '加上連結' : '拿掉連結' }); }
  // 沒有選字就按粗體：先放一個看不見的字在粗體裡，接著打的（含輸入法）就是粗體
  markCaret(sel, name, value) {
    const TAGS = { bold: 'strong', italic: 'em', strike: 's', mark: 'mark', underline: 'u', code: 'code', sub: 'sub', sup: 'sup' }, b = this.find(sel.f.id), s = getSelection(), r = s.getRangeAt(0), n = document.createTextNode(ZW);
    const is = (x) => (name === 'color' ? x.dataset.c : name === 'bg' ? x.dataset.bg : x.nodeName.toLowerCase() === TAGS[name] || (name === 'bold' && x.nodeName === 'B') || (name === 'italic' && x.nodeName === 'I'));
    let host = null; for (let x = parentOf(r.startContainer); x && x !== b; x = x.parentElement) if (is(x)) { host = x; break; }
    if (host) { const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEndAfter(host); const rest = tail.extractContents(); host.after(n, rest); if (n.nextSibling && !n.nextSibling.textContent.replace(/\u200B/g, '')) n.nextSibling.remove(); if (!host.textContent.replace(/\u200B/g, '')) host.remove(); }
    if (value && !(host && value === true)) { const w = document.createElement(TAGS[name] || 'span'); if (name === 'color') { w.dataset.c = value; w.className = 'ed-c c-' + value; } if (name === 'bg') { w.dataset.bg = value; w.className = 'ed-bg c-' + value; } w.append(n.parentNode ? document.createTextNode(ZW) : n); if (host) { n.after(w); } else r.insertNode(w); const t = w.firstChild; s.collapse(t, t.data.length); }
    else if (host) s.collapse(n, 1);
    b.querySelector('br[data-f]')?.previousSibling && !this.content(sel.f.id) && b.querySelector('br[data-f]').remove();
    active.value = { surface: this, sel, t: Date.now(), next: { name, on: !!value } };
  }

  // ── 剪貼簿 ──
  onCopy(e) {
    if (!this.focused()) return;
    const sel = this.sel(); if (!sel || isFlat(sel)) return;
    const d = this.host.copy?.(sel) || { text: this.parts(sel).map(([id, a, b]) => plainOf(slice(this.content(id), a, b))).join('\n') };
    e.preventDefault(); e.clipboardData.setData('text/plain', d.text); if (d.html) e.clipboardData.setData('text/html', d.html);
    if (e.type === 'cut' && !this.host.readOnly?.()) { if (sel.a.id === sel.f.id) { const [[id, a, b]] = this.parts(sel); if (!this.host.locked?.(id)) this.swap(id, a, b, []); } else this.host.removeRange?.(sel); }
  }
  onPaste(e) {
    if (!this.focused() || this.host.readOnly?.()) return;
    const sel = this.sel(); if (!sel) return;
    e.preventDefault(); if (this.host.locked?.(sel.f.id)) { this.host.refuse?.(); return; }
    this.pasted = true; setTimeout(() => { this.pasted = false; }, 0);
    this.host.paste?.(e.clipboardData, sel, { plain: this.plainPaste });
  }
}
