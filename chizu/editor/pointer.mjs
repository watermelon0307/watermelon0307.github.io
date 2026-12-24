// 滑鼠與觸控：勾選、收合、點連結、三擊選整塊、點圖片選取整塊、點空白處接著寫。
import { listen } from './surface.mjs';
import { store } from '../core/store.mjs';
import * as M from './model.mjs';
import { isTextType } from './registry.mjs';
import { ZW } from './inline.mjs';
import { offsetAtPoint, between } from './keys.mjs';

const LIVE = 'button,a,input,textarea,select,video,audio,iframe,canvas,label,summary,[contenteditable=true],[contenteditable=""],[role=button],[role=slider],[tabindex]:not([tabindex="-1"])';

export function bindPointer(s) {
  const stops = [
    listen(s.root, 'mousedown', (e) => onDown(s, e)),
    listen(s.root, 'click', (e) => onClick(s, e)),
    listen(s.root, 'dragstart', (e) => { if (!e.target.closest?.('.ed-isl')) e.preventDefault(); })        // 拖著選取的字移動會讓瀏覽器亂改結構；搬移一律用把手
  ];
  return () => stops.forEach((f) => f());
}
function onDown(s, e) {
  const t = e.target.nodeType === 1 ? e.target : e.target.parentElement, row = s.rowOf(t);
  s.pressed = t;
  if (e.button !== 0 || !row || t.closest('.ed-body') !== s.root) return;
  s.goalX = null;
  if (t.closest('.ed-mk,.ed-fd,.ed-due,.ed-nt')) { e.preventDefault(); return; }                         // 按勾選框時游標不要跑掉
  if (row._isl) return pickByMouse(s, e, t, row);
  if (e.shiftKey && s.picked.peek()) { e.preventDefault(); return s.pick(between(s, s.origin || s.picked.peek()[0], row._b.id)); }
  if (e.detail === 3 && row._txt) { e.preventDefault(); s.select({ anchor: M.startOf(row._b), focus: M.endOf(row._b) }, { reveal: false }); }
}
// 點到圖片、表格這類：點在它自己的按鈕、輸入框上就讓它處理，其餘選取整塊
function pickByMouse(s, e, t, row) {
  if (s.readOnly || (t.closest(LIVE) && row._isl.contains(t.closest(LIVE)))) return;
  e.preventDefault();
  const id = row._b.id, on = s.picked.peek();
  if (e.shiftKey && (on || s.sel)) return s.pick(between(s, on ? s.origin || on[0] : s.sel.anchor.id, id));
  s.origin = s.head = null;
  s.pick([id], { focus: !s.opts.touch });
}
function onClick(s, e) {
  const t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
  if (t.closest('.ed-body') !== s.root || t.closest('.ed-isl')) return;
  const row = s.rowOf(t), act = t.closest('[data-act]');
  if (act && row) { e.preventDefault(); return onMark(s, act, row); }
  const atom = t.closest('[data-tok]'), link = t.closest('a.ed-a'), tag = t.closest('.ed-tag');
  if (atom && row) { e.preventDefault(); return s.opts.openAtom?.(atom, e); }
  if (link) { if (s.readOnly && !/^#\//.test(link.getAttribute('href') || '')) return; e.preventDefault(); return s.opts.openLink?.(link, e); }
  if (tag && (s.readOnly || e.metaKey || e.ctrlKey)) { e.preventDefault(); return s.opts.openTag?.(tag.textContent.replaceAll(ZW, '').slice(1), e); }
  if (t === s.root && s.pressed === t && !s.readOnly && !s.opts.single) below(s, e);          // 跨區塊拖選放開時，click 也會落在根節點上，那不是點空白
}
function onMark(s, act, row) {
  const id = row._b.id, what = act.dataset.act;
  if (what === 'check') { if (!row._b.locked) s.toggleCheck(id); }
  else if (what === 'fold') s.toggleFold(id);
  else if (what === 'task') { const o = store.peek(row._b.taskId); if (o) s.opts.openObject?.(o); }
  else if (what === 'tone' && !s.readOnly) s.opts.tone?.(act, row._b);
  else if (what === 'note') s.hook('onMark')?.(id, act, s.api);
}
// 點在最後一塊下面：最後是空白行就回到那裡，不然開一行新的
export function below(s, e) {
  const last = s.doc[s.doc.length - 1], row = s.rows.get(last.id);
  if (e && e.clientY < row.getBoundingClientRect().bottom) {
    // 點在兩塊之間的縫：放到最近的那一塊
    const near = [...s.rows.values()].find((r) => !r.hidden && r._txt && e.clientY <= r.getBoundingClientRect().bottom + 6);
    if (near) { const b = near._txt.getBoundingClientRect(), off = offsetAtPoint(s, near, Math.max(b.left + 1, Math.min(e.clientX, b.right - 1)), Math.max(b.top + 4, Math.min(e.clientY, b.bottom - 4))); s.select(M.at(near._b.id, off ?? M.sizeOf(near._b))); }
    return;
  }
  if (isTextType(last.type) && (M.isBlank(last) || s.opts.single)) return s.select({ anchor: M.endOf(last), focus: M.endOf(last) });
  const p = M.paragraph();
  s.apply([...s.doc, p], { sel: M.at(p.id), label: '新增一段', merge: null });
}
