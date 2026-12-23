// 點連結、筆記名稱、標籤、人物、公式時做什麼。外面給了 onLink 而且回 true，就當作它處理好了。
import { store } from '../core/store.mjs';
import { menu, toast, alertBox } from '../core/ui/overlay.mjs';
import { pickObject } from '../core/ui/pickers.mjs';
import { titleOf, routeOf } from '../core/registry.mjs';
import { go } from '../core/router.mjs';
import { atomInfo, routeOfAtom, findByTitle } from './links.mjs';
import { parseInline, okHref, marksOf } from './inline.mjs';
import * as M from './model.mjs';

export const safeName = (name) => !/[[\]|#^\n]/.test(name);
// 連到一個物件的寫法：筆記名稱裡有特別符號時改用一般連結，才不會讀錯
export function linkRuns(o, alias) {
  const title = titleOf(o), text = String(alias || '').replace(/[[\]|\n]/g, ' ').trim();
  if (o.kind === 'note' && safeName(title) && findByTitle(title)?.id === o.id) return parseInline(`[[${title}${text && text !== title ? '|' + text : ''}]]`);
  return [{ text: text || title, marks: marksOf({ link: { href: routeOf(o) } }) }];
}
const opener = (s) => ({ onLink: s.opts.onLink, noteId: s.opts.noteId });
const visit = (s, hash) => (s.opts.pane?.go || go)(hash);

export function openAtom(s, el, e) {
  const atom = el._atom || JSON.parse(el.dataset.tok), info = atomInfo(atom, s.doc);
  if (atom.t === 'math') return s.readOnly ? null : s.opts.math?.(el, atom);
  if (atom.t === 'comment') return alertBox('註解', el.title.replace(/^註解：/, ''));
  if (atom.t === 'footnote' || atom.t === 'image') return null;
  if (opener(s).onLink?.({ type: atom.t, ...atom, object: info.object || null }, e) === true) return null;
  if (atom.t === 'blockref' && s.rows.has(atom.target)) return s.api.scrollTo(atom.target);
  if (info.missing) return atom.t === 'blockref' ? toast('這一塊已經刪掉了') : missing(s, el, atom);
  const to = routeOfAtom(atom, opener(s));
  return to ? visit(s, to) : null;
}
// 還沒有這一篇：直接建立，或改成連到別篇
function missing(s, el, atom) {
  if (s.readOnly) return create(s, atom.target, true);
  return menu(el, [
    { label: `建立「${atom.target}」`, icon: 'file-plus-2', run: () => create(s, atom.target, true) },
    { label: '改成連到別篇', icon: 'link', run: async () => { const o = await pickObject(el, { kinds: ['note'], title: '找一篇筆記' }).done; if (o) swapAtom(s, el, linkRuns(o, atom.alias)); } },
    { label: '拿掉連結', icon: 'unlink', run: () => swapAtom(s, el, parseInline(atom.alias || atom.target)) }
  ]);
}
export function create(s, title, open) {
  const had = findByTitle(title);
  const here = s.opts.noteId && store.peek(s.opts.noteId), note = had || store.create('note', { title, folderId: here?.folderId || null, blocks: [M.paragraph()] }, { label: `建立「${title}」` });
  if (open) visit(s, routeOf(note)); else if (!had) toast(`已建立「${title}」`, { icon: 'file-plus-2' });
  return note;
}
// 換掉一顆連結（或公式）
export function swapAtom(s, el, runs) {
  const row = s.rowOf(el);
  if (!row || !runs) return;
  const off = s.pointOf(el.parentNode, [...el.parentNode.childNodes].indexOf(el)).off, sel = { anchor: { id: row._b.id, off }, focus: { id: row._b.id, off: off + 1 } }, r = M.insertText(s.doc, sel, runs);
  s.apply(r.blocks, { sel: r.sel, label: '修改連結' });
}
// 一般連結：站內的直接換頁，網址另開分頁
export function openHref(s, href, e) {
  const to = okHref(href);
  if (!to) return toast('這個連結打不開');
  if (opener(s).onLink?.({ type: 'link', href: to }, e) === true) return null;
  return to.startsWith('#') ? visit(s, to) : window.open(to, '_blank', 'noopener');
}
export function openTag(s, tag, e) {
  if (opener(s).onLink?.({ type: 'tag', tag }, e) === true) return;
  s.opts.search?.('#' + tag);
}
