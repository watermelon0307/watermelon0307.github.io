// 拖曳：滑鼠按住就拖，觸控按住 0.22 秒再拖（這樣才不會跟捲動打架）。
// 1) 排序：useSort(容器ref, { onSort({ id, from, to, index }), handle? })
//    容器裡每個清單加 data-list="清單id"，每個項目加 data-id="項目id"。可以跨清單拖。
// 2) 跨區拖放：useDrag(ref, () => ({ type:'object', ids:[…], title }))、useDrop(ref, { accept, onOver, onDrop(data, { x, y, clientX, clientY }) })
//    例如把便利貼、待辦拖到日曆的某個時間。
import { signal, useEffect, html, useRef } from '../lib.mjs';
import { useLatest, cx } from './hooks.mjs';
import { Icon } from './base.mjs';

export const dragging = signal(null);                                              // { data, x, y, title, icon }
const drops = new Set();
let lastDrag = 0;
export const justDragged = () => Date.now() - lastDrag < 120;                       // 拖完的那一下 click 不算點擊

function press(el, { delay = 220, handle, skip, begin, move, end }) {
  const down = (e) => {
    const typing = e.target.closest(skip || 'input,textarea,select,[contenteditable=true],[data-nodrag]');
    if (e.button || e.isPrimary === false || (handle && !e.target.closest(handle)) || (typing && el.contains(typing))) return;        // 只看清單裡面的：清單放在文章裡時，外面整篇本來就是可以打字的
    const s = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, el: e.target, mouse: e.pointerType === 'mouse' };
    const go = (ev) => { if (s.on) return; if (!begin(ev, s)) { off(); return; } s.on = true; try { el.setPointerCapture(s.id); } catch { /* 指標已放開 */ } document.body.classList.add('is-dragging'); if (!s.mouse) navigator.vibrate?.(8); };
    const t = s.mouse || handle ? 0 : setTimeout(() => go(e), delay);
    const mv = (ev) => { if (ev.pointerId !== s.id) return; const d = Math.hypot(ev.clientX - s.x, ev.clientY - s.y); if (!s.on) { if (s.mouse || handle) { if (d > 4) go(ev); } else if (d > 9) { off(); return; } } if (s.on) { ev.preventDefault(); move(ev, s); } };
    const tm = (ev) => { if (s.on) ev.preventDefault(); };
    const up = (ev) => { if (ev.pointerId !== s.id) return; const was = s.on; off(); if (was) { lastDrag = Date.now(); end(ev, s, ev.type === 'pointercancel'); } };
    const esc = (ev) => { if (ev.key === 'Escape' && s.on) { ev.stopPropagation(); off(); end(ev, s, true); } };
    const off = () => { clearTimeout(t); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('touchmove', tm); removeEventListener('keydown', esc, true); document.body.classList.remove('is-dragging'); };
    addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('touchmove', tm, { passive: false }); addEventListener('keydown', esc, true);
  };
  const click = (e) => { if (justDragged()) { e.preventDefault(); e.stopPropagation(); } };
  el.addEventListener('pointerdown', down); el.addEventListener('click', click, true);
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('click', click, true); };
}
function autoScroll(x, y) { let el = document.elementFromPoint(x, y); while (el && el !== document.body) { const s = getComputedStyle(el), r = el.getBoundingClientRect(); if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 2) { if (y < r.top + 56) el.scrollTop -= 9; else if (y > r.bottom - 56) el.scrollTop += 9; } if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2) { if (x < r.left + 48) el.scrollLeft -= 9; else if (x > r.right - 48) el.scrollLeft += 9; } el = el.parentElement; } }

export function useSort(ref, opts) {
  const o = useLatest(opts);
  useEffect(() => {
    const root = ref.current; if (!root) return;
    let g = null, raf = 0;
    const lists = () => (root.dataset.list !== undefined ? [root] : [...root.querySelectorAll('[data-list]')]);
    const items = (l) => [...l.querySelectorAll('[data-id]')].filter((x) => x.closest('[data-list]') === l && x !== g?.item);
    const clear = () => { for (const l of lists()) { l.classList.remove('is-over'); items(l).forEach((i) => { i.style.transform = ''; }); } };
    const place = (x, y) => {
      if (!g) return; const L = lists(), far = (l) => { const r = l.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 40 && y <= Math.max(r.bottom, r.top + 60) + 60 ? Math.max(0, r.top - y, y - r.bottom) : Infinity; };
      // 上下相疊的清單（分節）感應範圍會重疊：選最近的，指在哪一節裡面就是哪一節
      const near = L.reduce((a, l) => (far(l) < far(a) ? l : a), L[0]), hit = near && far(near) < Infinity ? near : g.list;
      const horiz = hit.dataset.axis === 'x', wrap = hit.dataset.axis === 'grid', its = items(hit); let at = its.length;
      for (let i = 0; i < its.length; i++) { const r = g.rect.get(its[i]) || its[i].getBoundingClientRect(); const cx0 = r.left + r.width / 2, cy0 = r.top + r.height / 2; if (wrap ? (y < r.top || (y < r.bottom && x < cx0)) : horiz ? x < cx0 : y < cy0) { at = i; break; } }
      g.list = hit; g.index = at;
      for (const l of L) { l.classList.toggle('is-over', l === hit); const list = items(l); list.forEach((it, i) => { const same = l === g.home; let s = 0; if (same && i >= g.start) s -= 1; if (l === hit && i >= at) s += 1; const size = l.dataset.axis === 'x' ? g.w : g.h; it.style.transform = wrap || l.dataset.axis === 'grid' ? (l === hit && i === at ? 'translateX(6px)' : '') : s ? (l.dataset.axis === 'x' ? `translateX(${s * size}px)` : `translateY(${s * size}px)`) : ''; }); }
    };
    const off = press(root, {
      delay: 220, handle: opts.handle, skip: opts.skip,
      begin(e, s) {
        const it = s.el.closest?.('[data-id]'); if (!it || !root.contains(it) || o.current.disabled) return false;
        const list = it.closest('[data-list]'); if (!list) return false;
        const r = it.getBoundingClientRect(), gap = parseFloat(getComputedStyle(list).rowGap) || 0;
        g = { item: it, home: list, list, start: 0, w: r.width + gap, h: r.height + gap, rect: new Map(), dx: s.x - r.left, dy: s.y - r.top };
        g.start = [...list.querySelectorAll('[data-id]')].filter((x) => x.closest('[data-list]') === list).indexOf(it); g.index = g.start;
        for (const l of lists()) items(l).forEach((i) => g.rect.set(i, i.getBoundingClientRect()));
        const c = g.ghost = it.cloneNode(true); c.classList.add('cz-ghost'); c.style.cssText += `;width:${r.width}px;height:${r.height}px;left:0;top:0;transform:translate(${r.left}px,${r.top}px)`; document.body.append(c);
        it.classList.add('is-hole'); return true;
      },
      move(e) { g.ghost.style.transform = `translate(${e.clientX - g.dx}px,${e.clientY - g.dy}px) rotate(1.2deg)`; g.x = e.clientX; g.y = e.clientY; cancelAnimationFrame(raf); const tick = () => { if (!g) return; autoScroll(g.x, g.y); place(g.x, g.y); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); },
      end(e, s, cancel) {
        cancelAnimationFrame(raf); const q = g; g = null; if (!q) return; clearAll(q); const to = q.list.dataset.list, from = q.home.dataset.list;
        if (!cancel && (to !== from || q.index !== q.start)) o.current.onSort({ id: q.item.dataset.id, from, to, index: q.index });
        function clearAll(z) { for (const l of lists()) { l.classList.remove('is-over'); l.querySelectorAll('[data-id]').forEach((i) => { i.style.transition = 'none'; i.style.transform = ''; requestAnimationFrame(() => { i.style.transition = ''; }); }); } z.item.classList.remove('is-hole'); z.ghost.classList.add('is-end'); setTimeout(() => z.ghost.remove(), 160); }
      }
    });
    return () => { off(); cancelAnimationFrame(raf); if (g) { g.ghost.remove(); clear(); } };
  }, []);
}
// 把陣列照拖曳結果重排（同一個清單裡）
export function moveIn(list, id, index, key = 'id') { const a = list.slice(), i = a.findIndex((x) => (typeof x === 'object' ? x[key] : x) === id); if (i < 0) return a; const [x] = a.splice(i, 1); a.splice(index, 0, x); return a; }

export function useDrag(ref, make, { handle, disabled } = {}) {
  const f = useLatest(make), d = useLatest(disabled);
  useEffect(() => { const el = ref.current; if (!el) return; let over = null, raf = 0, pt = null;
    // 捲到看不見、或被別的東西蓋住的放置點不算：它的位置還在，手指下面卻是別的
    const find = (x, y) => { const top = document.elementFromPoint(x, y); let best = null; for (const t of drops) { const r = t.el.getBoundingClientRect(); if ((!top || t.el.contains(top)) && r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && t.o.current.accept?.(dragging.peek().data) !== false && (!best || best.el.contains(t.el))) best = t; } return best; };
    const at = (t, x, y) => { const r = t.el.getBoundingClientRect(); return { x: x - r.left + t.el.scrollLeft, y: y - r.top + t.el.scrollTop, clientX: x, clientY: y }; };
    return press(el, { handle,
      begin(e) { if (d.current) return false; const data = f.current(); if (!data) return false; dragging.value = { data, x: e.clientX, y: e.clientY, title: data.title, icon: data.icon }; return true; },
      move(e) { pt = [e.clientX, e.clientY]; dragging.value = { ...dragging.peek(), x: pt[0], y: pt[1] }; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { autoScroll(...pt); const t = find(...pt); if (t !== over) { over?.o.current.onLeave?.(); over?.el.classList.remove('is-drop'); over = t; t?.el.classList.add('is-drop'); } t?.o.current.onOver?.(dragging.peek().data, at(t, ...pt)); }); },
      end(e, s, cancel) { cancelAnimationFrame(raf); const dt = dragging.peek()?.data, t = !cancel && pt ? find(...pt) : null; over?.o.current.onLeave?.(); over?.el.classList.remove('is-drop'); over = null; dragging.value = null; if (t && dt) t.o.current.onDrop(dt, at(t, ...pt)); }
    });
  }, []);
}
export function useDrop(ref, opts) { const o = useLatest(opts); useEffect(() => { const t = { el: ref.current, o }; if (!t.el) return; drops.add(t); return () => drops.delete(t); }, []); }
// 從電腦或其他網頁拖進來的檔案、圖片、連結
export function useFileDrop(ref, opts) { const o = useLatest(opts), n = useRef(0); useEffect(() => { const el = ref.current; if (!el) return; const ok = (e) => [...(e.dataTransfer?.types || [])].some((t) => /Files|uri-list|html|plain/.test(t)); const en = (e) => { if (!ok(e)) return; e.preventDefault(); n.current++; el.classList.add('is-filedrop'); }, ov = (e) => { if (ok(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }, lv = () => { if (--n.current <= 0) { n.current = 0; el.classList.remove('is-filedrop'); } }, dp = (e) => { if (!ok(e)) return; e.preventDefault(); e.stopPropagation(); n.current = 0; el.classList.remove('is-filedrop'); const d = e.dataTransfer; o.current({ files: [...d.files], html: d.getData('text/html'), url: d.getData('text/uri-list').split('\n').find((x) => x && x[0] !== '#') || '', text: d.getData('text/plain'), clientX: e.clientX, clientY: e.clientY }); }; el.addEventListener('dragenter', en); el.addEventListener('dragover', ov); el.addEventListener('dragleave', lv); el.addEventListener('drop', dp); return () => { el.removeEventListener('dragenter', en); el.removeEventListener('dragover', ov); el.removeEventListener('dragleave', lv); el.removeEventListener('drop', dp); }; }, []); }
export function DragLayer() { const d = dragging.value; return d ? html`<div class=${cx('cz-drag')} style=${{ transform: `translate(${d.x + 12}px,${d.y + 10}px)` }}>${d.icon && html`<${Icon} n=${d.icon} />`}<span>${d.title || '拖到想放的地方'}</span>${d.data.ids?.length > 1 && html`<b>${d.data.ids.length}</b>`}</div>` : null; }
// 自己算落點的拖曳（日曆、時間軸、甘特圖、樹狀）用同一套手感
export { press as dragPress, autoScroll as dragScroll };
