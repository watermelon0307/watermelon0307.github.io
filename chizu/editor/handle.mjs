// 左邊的把手：滑鼠移到哪一塊就跟到哪一塊；觸控時跟著游標所在的那一塊。
// 按住拖＝搬動，點一下＝選單，＋＝在下面加一塊。鍵盤用 Esc 選起整塊後按 ⌘/ 開同一個選單。
import { html, useRef, useEffect } from '../core/lib.mjs';
import { Icon } from '../core/ui/base.mjs';
import { useDrag, justDragged, dragging } from '../core/ui/sort.mjs';
import { inlineText } from '../fmt/blocks.mjs';
import * as M from './model.mjs';
import { typeOf } from './types.mjs';

const rowsOf = (ed) => [...ed.root.children].filter((n) => n.dataset.id);
// 把手對齊那一塊的第一行字
function anchorTop(ed, row) {
  const w = ed.wrap.getBoundingClientRect(), t = row.querySelector('.ed-t') || row.firstElementChild || row, r = t.getBoundingClientRect(), cs = getComputedStyle(t), lh = row.querySelector(':scope > .ed-t, :scope > * > .ed-t') ? parseFloat(cs.lineHeight) || 28 : 28;
  return r.top - w.top + parseFloat(cs.paddingTop || 0) + lh / 2;
}
export function Handle({ ed }) {
  const r = useRef();
  useDrag(r, () => { const ids = M.whole(ed.blocks, ed.dragIds(), { kids: true }); if (!ids.length) return null; const list = ed.blocks.filter((b) => ids.includes(b.id)), b = list[0]; return { type: 'blocks', ids, blocks: list, from: ed, title: (b.content && inlineText(b.content).slice(0, 24)) || typeOf(b).name, icon: 'grip-vertical' }; }, { skip: '[data-nodrag]' });
  useEffect(() => {
    const w = ed.wrap, h = r.current; let shown = '';
    const show = (row) => {
      if (dragging.peek()) return; const id = row?.dataset.id || '';
      if (!id) { if (shown) { h.classList.remove('is-on'); shown = ''; ed.hover = null; } return; }
      ed.hover = id; h.style.top = anchorTop(ed, row) + 'px'; h.style.left = row.getBoundingClientRect().left - w.getBoundingClientRect().left + 'px'; if (shown !== id) { shown = id; h.classList.add('is-on'); }
    };
    const near = (e) => { const own = e.target.closest?.('.ed-b'); if (own && own.parentElement === ed.root) return own; return rowsOf(ed).find((n) => { const b = n.getBoundingClientRect(); return e.clientY >= b.top - 2 && e.clientY < b.bottom + 2; }); };
    const move = (e) => { if (e.pointerType !== 'mouse' || h.contains(e.target)) return; if (e.target.closest?.('.ed') !== w) { show(null); return; } show(near(e)); };
    const out = (e) => { if (e.pointerType === 'mouse') show(null); };
    // 觸控與鍵盤：跟著游標
    ed.grip = () => { const row = ed.cur; if (matchMedia('(hover: hover)').matches) return; show(row); };
    w.addEventListener('pointermove', move); w.addEventListener('pointerleave', out);
    return () => { w.removeEventListener('pointermove', move); w.removeEventListener('pointerleave', out); ed.grip = null; };
  }, []);
  const add = (e) => { const id = ed.hover, b = ed.get(id); if (!b) return; if (M.isEmptyText(b) && b.type === 'paragraph') { ed.focus(id); ed.surface.type(ed.surface.last, '/'); ed.surface.watch(id, ed.content(id), 1); return; } const n = M.paragraph(); ed.run(M.insertAfter(ed.blocks, id, [n], { before: e.altKey })); requestAnimationFrame(() => { ed.focus(n.id); ed.surface.type(ed.surface.last, '/'); ed.surface.watch(n.id, ed.content(n.id), 1); }); };
  return html`<div class="ed-h" ref=${r} onMouseDown=${(e) => e.preventDefault()}>
    <button type="button" class="ed-h-a" data-nodrag tabindex="-1" aria-label="加一塊" title="加一塊" onClick=${add}><${Icon} n="plus" /></button>
    <button type="button" class="ed-h-g" tabindex="-1" aria-label="拖曳搬動，點一下打開選單" title="拖曳搬動・點一下打開選單" onClick=${(e) => { if (!justDragged() && ed.hover) ed.openMenu(ed.hover, e.currentTarget); }}><${Icon} n="grip-vertical" /></button>
  </div>`;
}

// 拖到哪裡會放在哪裡：上緣／下緣、縮排幾格、或是放到旁邊並排。data＝null 收起提示線
export function dropSpot(ed, data, p) {
  const line = ed.wrap?.querySelector(':scope > .ed-line'); if (!line) return null;
  const off = () => { line.className = 'ed-line'; return null; }; if (!data) return off();
  const rows = rowsOf(ed), skip = data.from === ed ? new Set(data.ids) : null; let best = null;
  for (const n of rows) { const b = n.getBoundingClientRect(); if (p.clientY < b.bottom || n === rows[rows.length - 1]) { best = { n, b }; break; } }
  if (!best) return off();
  const { n, b } = best, id = n.dataset.id, w = ed.wrap.getBoundingClientRect(), block = ed.get(id); if (!block) return off();
  const set = (cls, x, y, len) => { line.className = 'ed-line is-on ' + cls; line.style.transform = `translate(${x - w.left}px,${y - w.top}px)`; line.style.setProperty('--len', len + 'px'); };
  if (skip?.has(id)) return off();
  // 夠寬才能並排；分欄裡面不再分欄
  const side = !ed.parent && data.type === 'blocks' && b.width > 520 && (p.clientX < b.left + 34 ? 'left' : p.clientX > b.right - 64 ? 'right' : '');
  if (side && p.clientY > b.top + 4 && p.clientY < b.bottom - 4 && !data.blocks.some((x) => x.type === 'columns')) { set('is-v', side === 'left' ? b.left - 6 : b.right + 6, b.top, b.height); return { id, side }; }
  const before = p.clientY < b.top + b.height / 2, see = ed.visible(), i = see.findIndex((x) => x.id === id), up = before ? see[i - 1] : see[i], room = up ? Math.min(M.MAX || 6, (up.indent || 0) + 1) : 0;
  const base = ed.root.getBoundingClientRect().left, want = Math.max(0, Math.min(room, Math.round((p.clientX - base - 20) / 26))), low = before ? Math.min(block.indent || 0, room) : Math.min(see[i + 1]?.indent || 0, room), indent = Math.max(low, Math.min(want, room));
  set('', base + indent * 26, before ? b.top - 1 : b.bottom - 1, b.right - base - indent * 26); return { id, where: before ? 'before' : 'after', indent };
}
