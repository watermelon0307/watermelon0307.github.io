// 只有一段行內文字的輸入框（圖說、卡片說明、單行備註）。和大編輯器同一套打字引擎，連結、標籤、輸入法的行為都一樣。
// 放在編輯器裡面時（圖說），復原交給外面那個編輯器；單獨用時自己記。
import { html, useRef, useMemo, useLayoutEffect } from '../core/lib.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { Surface, caret, isFlat } from './surface.mjs';
import { draw, mark, atEdge } from './dom.mjs';
import { plainOf, textRuns, runsOf, sizeOfContent, slice } from './inline.mjs';
import { inlineToHtml } from '../fmt/html-write.mjs';
import { Inline } from './inline-view.mjs';
import { lookFor } from './links.mjs';
import { useEditor } from './ctx.mjs';
import { mountLayer } from './layer.mjs';

let seq = 0;
class Line {
  constructor(ed) { Object.assign(this, { ed, value: '', past: [], future: [], look: lookFor(() => ed?.top.blocks) }); }
  get features() { const m = this.p.marks !== false; return { slash: false, wiki: m, tag: m, at: m, marks: m }; }
  content() { return this.value; }
  readOnly() { return !!this.p.readOnly; }
  save(merge) { if (this.ed) return; const now = Date.now(), t = this.past[this.past.length - 1]; this.future = []; if (merge && t?.merge && now - t.t < 900) { t.t = now; return; } this.past.push({ v: this.value, sel: this.s.last, merge, t: now }); if (this.past.length > 100) this.past.shift(); }
  put(v, merge) { this.value = v; this.p.onChange?.(v, { merge, label: '編輯文字' }); }
  typed(id, c) { if (c === this.value) return; this.save(true); this.put(c, 'text'); }
  edit([[, c]], sel, o = {}) { if (c !== this.value) { this.save(); this.value = c; draw(this.box, c, this.look); this.s.place(sel, o); this.put(c); } else this.s.place(sel, o); const f = sel.f; if (isFlat(sel)) this.s.watch(f.id, c, f.o); }
  enter(sel) { if (this.p.singleLine) this.p.onEnter?.(this.value); else this.s.type(sel, '\n'); }
  backStart() { this.p.onBack?.(); }
  removeRange() {}
  travel(a, b) { const x = a.pop(); if (!x) return; b.push({ v: this.value, sel: this.s.last }); this.value = x.v; draw(this.box, x.v, this.look); this.s.place(x.sel || caret(this.id, sizeOfContent(x.v))); this.p.onChange?.(x.v, { label: '復原' }); }
  undo() { if (this.ed) this.ed.top.undo(); else this.travel(this.past, this.future); }
  redo() { if (this.ed) this.ed.top.redo(); else this.travel(this.future, this.past); }
  key(e, sel) {
    if (this.p.onKey?.(e, sel)) return true;
    if (e.key === 'Escape' && this.p.onEscape) { this.p.onEscape(); return true; }
    if (this.p.onLeave && sel && isFlat(sel) && !e.shiftKey && !e.metaKey && !e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { const d = e.key === 'ArrowUp' ? -1 : 1; if (atEdge(this.box, d)) { this.p.onLeave(d); return true; } }
    return false;
  }
  blur() { if (this.on) { this.on = false; this.p.onBlur?.(this.value); } }
  select() { if (!this.on) { this.on = true; this.p.onFocus?.(); } }
  link(sel) { import('./layer.mjs').then((m) => m.editLink(this.s, sel)); }
  copy(sel) { const c = slice(this.value, Math.min(sel.a.o, sel.f.o), Math.max(sel.a.o, sel.f.o)); return { text: plainOf(c), html: inlineToHtml(c) }; }
  async paste(data, sel, { plain } = {}) {
    let c = null; const h = !plain && this.p.marks !== false && data.getData('text/html'), t = data.getData('text/plain').replace(/\r/g, '');
    if (h) { const { htmlToBlocks } = await import('../fmt/html-read.mjs'); c = htmlToBlocks(h).map((b) => b.content).filter(Boolean).join(this.p.singleLine ? ' ' : '<br>'); }
    const runs = c ? runsOf(c) : textRuns(this.p.singleLine ? t.replace(/\s*\n\s*/g, ' ').trim() : t), a = Math.min(sel.a.o, sel.f.o), b = Math.max(sel.a.o, sel.f.o);
    this.s.swap(this.id, a, b, runs, { out: true });
  }
}
export function RichText({ value = '', readOnly, singleLine, placeholder, autoFocus, label, id, class: c, apiRef, ...p }) {
  const ed = useEditor(), root = useRef(), box = useRef(), h = useMemo(() => new Line(ed), []); h.id = useMemo(() => id || 'rt' + ++seq, [id]);
  h.p = { ...p, value, readOnly, singleLine }; const live = !readOnly;
  useLayoutEffect(() => {
    if (!live) return; mountLayer(); h.box = box.current; h.value = value; draw(h.box, value, h.look); const s = (h.s = new Surface(root.current, h)); root.current.__surface = s;
    const focus = (where = 'end') => s.place(caret(h.id, where === 'start' ? 0 : sizeOfContent(h.value))); if (apiRef) apiRef.current = { focus, blur: () => root.current?.blur() }; if (autoFocus) focus();
    return () => { s.destroy(); h.s = null; if (apiRef) apiRef.current = null; };
  }, [live]);
  useLayoutEffect(() => { if (!live) return; if (h.value !== value) { h.value = value; const on = h.s.focused() && h.s.last; draw(h.box, value, h.look); if (on) h.s.place({ a: { ...on.a, o: Math.min(on.a.o, sizeOfContent(value)) }, f: { ...on.f, o: Math.min(on.f.o, sizeOfContent(value)) } }); } else mark(h.box, value); }, [value, live]);
  if (!live) return value ? html`<div class=${cx('ed-rt is-read', c)}><${Inline} content=${value} /></div>` : null;
  return html`<div class=${cx('ed-rt', singleLine && 'is-line', c)} ref=${root} contenteditable="true" role="textbox" aria-label=${label || placeholder || '文字'} aria-multiline=${!singleLine} spellcheck=${false} data-bar=${p.toolbar || 'float'} enterkeyhint=${singleLine ? 'done' : undefined}><div class="ed-rt-t" ref=${box} data-tid=${h.id} data-ph=${placeholder} /></div>`;
}
