// 給外面（apiRef）與特殊區塊用的操作介面。清單見 EDITOR.md。
import * as M from './model.mjs';
import { isTextType, createBlock } from './registry.mjs';
import { leave, turn, indent, move, duplicate } from './keys.mjs';
import { removePicked } from './input.mjs';
import { parseInline } from './inline.mjs';

export function makeApi(s) {
  return {
    get noteId() { return s.opts.noteId; },
    get readOnly() { return s.readOnly; },
    blocks: () => s.doc,
    block: (id) => s.block(id),
    update: (id, patch, opts) => s.update(id, patch, opts),
    insert: (blocks, afterId, opts) => insertBlocks(s, [].concat(blocks), { after: afterId, ...opts }),
    replace: (ids, blocks, opts) => replaceBlocks(s, [].concat(ids), blocks, opts),
    remove(ids) { s.pick([].concat(ids), { quiet: true }); removePicked(s); },
    selectBlocks: (ids) => s.pick([].concat(ids)),
    focus(id, where = 'end') {
      const b = (id && s.block(id)) || (id ? null : s.sel && s.block(s.sel.focus.id)) || s.doc[where === 'start' ? 0 : s.doc.length - 1];
      if (!b) return;
      s.open(b.id);
      if (!isTextType(b.type)) return s.pick([b.id]);
      const p = !id && s.sel?.focus.id === b.id ? s.sel.focus : where === 'start' ? M.startOf(b) : M.endOf(b);
      s.select({ anchor: p, focus: p });
    },
    blur: () => s.root.blur(),
    leave: (id, dir = 'down') => leave(s, id, dir),
    scrollTo: (id, { flash = true } = {}) => scrollTo(s, id, flash),
    toggleFold: (id) => s.toggleFold(id),
    turn: (type, fields) => turn(s, type, fields),
    indent: (step) => indent(s, step),
    move: (dir) => move(s, dir),
    duplicate: () => duplicate(s),
    openLink: (link, e) => s.opts.openHref?.(link, e),
    outline: () => M.outlineOf(s.doc),
    stats: () => M.statsOf(s.doc),
    undo: () => s.undo(),
    redo: () => s.redo(),
    find: (q) => s.opts.find?.(q),
    ask: (what, extra) => s.opts.ask?.(what, extra),
    getSelection: () => ({ ids: s.targets(), text: s.text() }),
    insertText(text) { if (!s.sel) this.focus(); const r = M.insertText(s.doc, s.sel, parseInline(text)); s.apply(r.blocks, { sel: r.sel, label: '插入' }); }
  };
}

// 放進新的區塊。游標停在空白的一段時直接取代它，不留一行空的
export function insertBlocks(s, blocks, { after, focus = true, label = '插入內容', over } = {}) {
  const list = blocks.filter(Boolean).map((b) => (s.block(b.id) || !b.id ? { ...createBlock(b.type || 'paragraph', { ...b, id: undefined }) } : b));
  if (!list.length || s.readOnly) return [];
  const here = after !== undefined ? after : s.targets().pop() ?? s.doc[s.doc.length - 1].id, i = after === null ? -1 : M.indexOf(s.doc, here), b = s.doc[i];
  const blank = b && M.isBlank(b) && b.type === 'paragraph' && (over ?? after === undefined), base = b?.indent || 0;
  const made = list.map((x) => (base && after === undefined ? { ...x, indent: Math.min(M.MAX_INDENT, (x.indent || 0) + base) } : x));
  const next = [...s.doc.slice(0, blank ? i : i + 1), ...made, ...s.doc.slice(i + 1)];
  s.apply(next, { label });
  if (focus) land(s, made[made.length - 1].id, made.length === 1);
  return made.map((x) => x.id);
}
// 放好之後游標去哪：文字接著打；表格、程式碼直接進去；圖片這類選取起來
export function land(s, id, alone = true) {
  const b = s.block(id);
  if (!b) return;
  if (isTextType(b.type)) s.select({ anchor: M.endOf(b), focus: M.endOf(b) });
  else if (b.type === 'divider') leave(s, id, 'down');
  else if (!(alone && s.opts.enterView?.(id))) s.pick([id]);
}
export function replaceBlocks(s, ids, blocks, { label = '取代內容', focus = true } = {}) {
  const first = Math.min(...ids.map((id) => M.indexOf(s.doc, id)).filter((i) => i >= 0)), gone = new Set(ids);
  if (!isFinite(first)) return;
  const keep = s.doc.slice(first).filter((b) => !gone.has(b.id)), next = [...s.doc.slice(0, first), ...blocks, ...keep];
  s.apply(next.length ? next : [M.paragraph()], { label });
  if (focus && blocks.length) land(s, blocks[blocks.length - 1].id, false);
}
export function scrollTo(s, id, flash = true) {
  const row = s.rows.get(id);
  if (!row) return false;
  s.open(id);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  row.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  if (flash) { row.classList.remove('is-flash'); void row.offsetWidth; row.classList.add('is-flash'); setTimeout(() => row.classList.remove('is-flash'), 1800); }
  return true;
}
