// 拖曳：滑鼠按住就拖，觸控按住 0.22 秒再拖（這樣才不會跟捲動打架）。
// 1) 排序：useSort(容器ref, { onSort({ id, from, to, index }), handle? })
//    容器裡每個清單加 data-list="清單id"，每個項目加 data-id="項目id"。可以跨清單拖；清單外面那一整塊（含標題）加 data-zone，放在標題上也算進去。
//    裡外兩層都能排的（側欄的分類與功能）：外層給 handle＋hold，內層用 lists 指定只認哪一種清單、用 skip 避開外層的把手。
//    給了 data:(id)=>({ type:'object', ids:[…], title }) 的話，同一個項目也能拖出去，放到 2) 的放置區（例如側邊清單的資料夾）。
// 2) 跨區拖放：useDrag(ref, () => ({ type:'object', ids:[…], title }))、useDrop(ref, { accept, onOver, onDrop(data, { x, y, clientX, clientY }) })
//    例如把便利貼、待辦拖到日曆的某個時間。
import { signal, useEffect, html, useRef } from '../lib.mjs';
import { useLatest, cx, holdOn, claimHold } from './hooks.mjs';
import { Icon } from './base.mjs';

export const dragging = signal(null);                                              // { data, x, y, title, icon }
export const carrying = signal(null);                                              // useSort 給了 data 的項目正被拿著；要在這時候才出現的放置區看這個
const drops = new Set();
const zoneAt = (x, y, data) => { let best = null; for (const t of drops) { const r = t.el.getBoundingClientRect(); if (r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && t.o.current.accept?.(data) !== false && (!best || best.el.contains(t.el))) best = t; } return best; };
const spotIn = (t, x, y) => { const r = t.el.getBoundingClientRect(); return { x: x - r.left + t.el.scrollLeft, y: y - r.top + t.el.scrollTop, clientX: x, clientY: y }; };
const hover = (was, now) => { if (was !== now) { was?.o.current.onLeave?.(); was?.el.classList.remove('is-drop'); now?.el.classList.add('is-drop'); } return now; };
let lastDrag = 0;
export const justDragged = () => Date.now() - lastDrag < 120;                       // 拖完的那一下 click 不算點擊

// 自己畫拖曳畫面的地方（日曆的格子、時間軸）用這個，手感才會跟其他地方一樣：begin(e, s) 回傳 false 就不拖；move、end(e, s, 取消了嗎)
// handle：只有抓著這裡才能拖，觸控一碰就拖；整條標題都是把手的加 hold，要先按住，才不會一捲動就拖走
export function press(el, { delay = 220, handle, hold, skip, begin, move, end }) {
  const down = (e) => {
    if (e.button || e.isPrimary === false || (handle && !e.target.closest(handle)) || e.target.closest(skip || 'input,textarea,select,[contenteditable=true],[data-nodrag]')) return;
    const s = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, el: e.target, mouse: e.pointerType === 'mouse' }, quick = s.mouse || (handle && !hold);
    const go = (ev) => { if (s.on) return; if (!begin(ev, s)) { off(); return; } claimHold(off); s.on = true; try { el.setPointerCapture(s.id); } catch { /* 指標已放開 */ } document.body.classList.add('is-dragging'); };
    // 觸控按住之後先「拿起來」，手指真的動了才開始拖；一直沒動就讓給長按選單
    const t = quick ? 0 : setTimeout(() => { s.held = true; navigator.vibrate?.(8); }, delay);
    const mv = (ev) => { if (ev.pointerId !== s.id) return; const d = Math.hypot(ev.clientX - s.x, ev.clientY - s.y); if (!s.on) { if (quick) { if (d > 4) go(ev); } else if (s.held) { if (d > 6) go(ev); } else if (d > 9) { off(); return; } } if (s.on) { ev.preventDefault(); move(ev, s); } };
    const tm = (ev) => { if (s.on || s.held) ev.preventDefault(); };
    const up = (ev) => { if (ev.pointerId !== s.id) return; const was = s.on; off(); if (was) { lastDrag = Date.now(); end(ev, s, ev.type === 'pointercancel'); } };
    const esc = (ev) => { if (ev.key === 'Escape' && s.on) { ev.stopPropagation(); off(); end(ev, s, true); } };
    const off = () => { clearTimeout(t); free(); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('touchmove', tm); removeEventListener('keydown', esc, true); document.body.classList.remove('is-dragging'); };
    const free = holdOn(off); addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('touchmove', tm, { passive: false }); addEventListener('keydown', esc, true);
  };
  const click = (e) => { if (justDragged()) { e.preventDefault(); e.stopPropagation(); } }, native = (e) => { if (!e.target.closest?.('[draggable=true]')) e.preventDefault(); };   // 連結和圖片：不讓瀏覽器搶走拖曳
  el.addEventListener('pointerdown', down); el.addEventListener('click', click, true); el.addEventListener('dragstart', native);
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('click', click, true); el.removeEventListener('dragstart', native); };
}
export function autoScroll(x, y) { let el = document.elementFromPoint(x, y); while (el && el !== document.body) { const s = getComputedStyle(el), r = el.getBoundingClientRect(); if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 2) { if (y < r.top + 56) el.scrollTop -= 9; else if (y > r.bottom - 56) el.scrollTop += 9; } if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2) { if (x < r.left + 48) el.scrollLeft -= 9; else if (x > r.right - 48) el.scrollLeft += 9; } el = el.parentElement; } }

export function useSort(ref, opts) {
  const o = useLatest(opts);
  useEffect(() => {
    const root = ref.current; if (!root) return;
    let g = null, raf = 0;
    const lists = () => (root.dataset.list !== undefined ? [root] : [...root.querySelectorAll(opts.lists || '[data-list]')]);
    const items = (l) => [...l.querySelectorAll('[data-id]')].filter((x) => x.closest('[data-list]') === l && x !== g?.item);
    const clear = () => { for (const l of lists()) { l.classList.remove('is-over'); items(l).forEach((i) => { i.style.transform = ''; }); } };
    // 離指標最近的清單。左右算得比較重：在看板某一欄的空白處放開，要進那一欄，不是隔壁比較長的那欄
    const near = (L, x, y) => { let best = null, d = 480; for (const l of L) { const r = (l.closest('[data-zone]') || l).getBoundingClientRect(); if (!r.width) continue; const k = Math.max(r.left - x, 0, x - r.right) * 4 + Math.max(r.top - y, 0, y - r.bottom); if (k < d || (k === d && best?.contains(l))) { d = k; best = l; } } return best; };
    const place = (x, y) => {
      if (!g) return; const L = lists(), hit = near(L, x, y) || g.list;
      const horiz = hit.dataset.axis === 'x', wrap = hit.dataset.axis === 'grid', its = items(hit); let at = its.length;
      for (let i = 0; i < its.length; i++) { const r = g.rect.get(its[i]) || its[i].getBoundingClientRect(); const cx0 = r.left + r.width / 2, cy0 = r.top + r.height / 2; if (wrap ? (y < r.top || (y < r.bottom && x < cx0)) : horiz ? x < cx0 : y < cy0) { at = i; break; } }
      g.list = hit; g.index = at;
      for (const l of L) { l.classList.toggle('is-over', l === hit); const list = items(l); list.forEach((it, i) => { const same = l === g.home; let s = 0; if (same && i >= g.start) s -= 1; if (l === hit && i >= at) s += 1; const size = l.dataset.axis === 'x' ? g.w : g.h; it.style.transform = wrap || l.dataset.axis === 'grid' ? (l === hit && i === at ? 'translateX(6px)' : '') : s ? (l.dataset.axis === 'x' ? `translateX(${s * size}px)` : `translateY(${s * size}px)`) : ''; }); }
    };
    const off = press(root, {
      delay: 220, handle: opts.handle, hold: opts.hold, skip: opts.skip,
      begin(e, s) {
        const it = s.el.closest?.('[data-id]'); if (!it || !root.contains(it) || o.current.disabled) return false;
        const list = it.closest('[data-list]'); if (!list) return false;
        const r = it.getBoundingClientRect(), gap = parseFloat(getComputedStyle(list).rowGap) || 0;
        g = { item: it, home: list, list, start: 0, w: r.width + gap, h: r.height + gap, rect: new Map(), dx: s.x - r.left, dy: s.y - r.top };
        g.start = [...list.querySelectorAll('[data-id]')].filter((x) => x.closest('[data-list]') === list).indexOf(it); g.index = g.start;
        for (const l of lists()) items(l).forEach((i) => g.rect.set(i, i.getBoundingClientRect()));
        const c = g.ghost = it.cloneNode(true); c.classList.add('cz-ghost'); c.style.cssText += `;width:${r.width}px;height:${r.height}px;left:0;top:0;transform:translate(${r.left}px,${r.top}px)`; document.body.append(c);
        g.data = o.current.data?.(it.dataset.id) || null; g.zone = null; it.classList.add('is-hole'); if (g.data) carrying.value = g.data; return true;
      },
      move(e) { g.ghost.style.transform = `translate(${e.clientX - g.dx}px,${e.clientY - g.dy}px) rotate(1.2deg)`; g.x = e.clientX; g.y = e.clientY; cancelAnimationFrame(raf); const tick = () => { if (!g) return; autoScroll(g.x, g.y); g.zone = g.data ? hover(g.zone, zoneAt(g.x, g.y, g.data)) : null; if (g.zone) { g.list = g.home; g.index = g.start; clear(); g.zone.o.current.onOver?.(g.data, spotIn(g.zone, g.x, g.y)); } else place(g.x, g.y); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); },
      end(e, s, cancel) {
        cancelAnimationFrame(raf); const q = g; g = null; if (!q) return; carrying.value = null; const z = q.zone; hover(z, null); clearAll(q); if (z) { if (!cancel) z.o.current.onDrop(q.data, spotIn(z, q.x, q.y)); return; } const to = q.list.dataset.list, from = q.home.dataset.list;
        if (!cancel && (to !== from || q.index !== q.start)) o.current.onSort({ id: q.item.dataset.id, from, to, index: q.index });
        function clearAll(z) { for (const l of lists()) { l.classList.remove('is-over'); l.querySelectorAll('[data-id]').forEach((i) => { i.style.transition = 'none'; i.style.transform = ''; requestAnimationFrame(() => { i.style.transition = ''; }); }); } z.item.classList.remove('is-hole'); z.ghost.classList.add('is-end'); setTimeout(() => z.ghost.remove(), 160); }
      }
    });
    return () => { off(); cancelAnimationFrame(raf); if (g) { g.ghost.remove(); clear(); carrying.value = null; } };
  }, []);
}
// 把陣列照拖曳結果重排（同一個清單裡）
export function moveIn(list, id, index, key = 'id') { const a = list.slice(), i = a.findIndex((x) => (typeof x === 'object' ? x[key] : x) === id); if (i < 0) return a; const [x] = a.splice(i, 1); a.splice(index, 0, x); return a; }

export function useDrag(ref, make, { handle, disabled, skip } = {}) {
  const f = useLatest(make), d = useLatest(disabled);
  useEffect(() => { const el = ref.current; if (!el) return; let over = null, raf = 0, pt = null;
    const find = (x, y) => zoneAt(x, y, dragging.peek().data);
    return press(el, { handle, skip,
      begin(e) { if (d.current) return false; const data = f.current(); if (!data) return false; dragging.value = { data, x: e.clientX, y: e.clientY, title: data.title, icon: data.icon }; return true; },
      move(e) { pt = [e.clientX, e.clientY]; dragging.value = { ...dragging.peek(), x: pt[0], y: pt[1] }; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { autoScroll(...pt); const t = find(...pt); over = hover(over, t); t?.o.current.onOver?.(dragging.peek().data, spotIn(t, ...pt)); }); },
      end(e, s, cancel) { cancelAnimationFrame(raf); const dt = dragging.peek()?.data, t = !cancel && pt ? find(...pt) : null; over = hover(over, null); dragging.value = null; if (t && dt) t.o.current.onDrop(dt, spotIn(t, ...pt)); }
    });
  }, []);
}
export function useDrop(ref, opts) { const o = useLatest(opts); useEffect(() => { const t = { el: ref.current, o }; if (!t.el) return; drops.add(t); return () => drops.delete(t); }, []); }
// 從電腦或其他網頁拖進來的檔案、圖片、連結
export function useFileDrop(ref, opts) { const o = useLatest(opts), n = useRef(0); useEffect(() => { const el = ref.current; if (!el) return; const ok = (e) => [...(e.dataTransfer?.types || [])].some((t) => /Files|uri-list|html|plain/.test(t)); const en = (e) => { if (!ok(e)) return; e.preventDefault(); n.current++; el.classList.add('is-filedrop'); }, ov = (e) => { if (ok(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }, lv = () => { if (--n.current <= 0) { n.current = 0; el.classList.remove('is-filedrop'); } }, dp = (e) => { if (!ok(e)) return; e.preventDefault(); e.stopPropagation(); n.current = 0; el.classList.remove('is-filedrop'); const d = e.dataTransfer; o.current({ files: [...d.files], html: d.getData('text/html'), url: d.getData('text/uri-list').split('\n').find((x) => x && x[0] !== '#') || '', text: d.getData('text/plain'), clientX: e.clientX, clientY: e.clientY }); }; el.addEventListener('dragenter', en); el.addEventListener('dragover', ov); el.addEventListener('dragleave', lv); el.addEventListener('drop', dp); return () => { el.removeEventListener('dragenter', en); el.removeEventListener('dragover', ov); el.removeEventListener('dragleave', lv); el.removeEventListener('drop', dp); }; }, []); }
export function DragLayer() { const d = dragging.value; return d ? html`<div class=${cx('cz-drag')} style=${{ transform: `translate(${d.x + 12}px,${d.y + 10}px)` }}>${d.icon && html`<${Icon} n=${d.icon} />`}<span>${d.title || '拖到想放的地方'}</span>${d.data.ids?.length > 1 && html`<b>${d.data.ids.length}</b>`}</div>` : null; }

// 左右滑一列（只有觸控）：右滑做完最常用的那件事，左滑露出幾個按鈕。同樣的事一定也在長按選單裡，不會滑的人不會少東西。
// right：{ icon, label, tone, run }　left：[{ icon, label, tone, run }]
export function Swipe({ right, left = [], disabled, children, class: c }) {
  const r = useRef(), o = useLatest({ right, left, disabled });
  useEffect(() => {
    const el = r.current, box = el.querySelector('.cz-swipe-m'), W = () => 68 * o.current.left.length; let s = null, at = 0;
    const put = (x, ease) => { box.style.transition = ease ? 'transform 200ms var(--ease)' : 'none'; box.style.transform = x ? `translateX(${x}px)` : ''; el.classList.toggle('is-r', x > 0); el.classList.toggle('is-l', x < 0); el.classList.toggle('is-far', x > 84); };
    const shut = () => { if (at) { at = 0; put(0, true); } };
    const down = (e) => { if (e.pointerType === 'mouse' || o.current.disabled || e.clientX < 22 || e.target.closest('.cz-swipe-a')) return; s = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; };
    const move = (e) => {
      if (!s || e.pointerId !== s.id) return; const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.on) { if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) { s = null; return; } if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.4) return; s.on = true; claimHold(null); try { el.setPointerCapture(s.id); } catch { /* 指標已放開 */ } }
      const x = at + dx, lim = W(); put(x > 0 ? (o.current.right ? (x > 120 ? 120 + (x - 120) * 0.2 : x) : 0) : lim ? (x < -lim ? -lim + (x + lim) * 0.25 : x) : 0); s.v = x;
    };
    const up = () => { const g = s; s = null; if (!g?.on) return; lastDrag = Date.now(); if (g.v > 84 && o.current.right) { at = 0; put(0, true); navigator.vibrate?.(8); o.current.right.run(); return; } at = g.v < -W() * 0.4 && W() ? -W() : 0; put(at, true); if (at) { const out = (e) => { if (!el.contains(e.target)) { shut(); document.removeEventListener('pointerdown', out, true); } }; document.addEventListener('pointerdown', out, true); } };
    const click = (e) => { if (justDragged()) { e.preventDefault(); e.stopPropagation(); return; } if (at && !e.target.closest('.cz-swipe-a')) { e.preventDefault(); e.stopPropagation(); } if (at) setTimeout(shut, 0); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('click', click, true);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('click', click, true); };
  }, []);
  return html`<div class=${cx('cz-swipe', c)} ref=${r}>${right && html`<span class=${cx('cz-swipe-r', right.tone && 't-' + right.tone)} aria-hidden="true"><${Icon} n=${right.icon} />${right.label}</span>`}${left.length > 0 && html`<span class="cz-swipe-a" aria-hidden="true">${left.map((a) => html`<button type="button" tabindex="-1" key=${a.label} class=${a.tone ? 't-' + a.tone : ''} onClick=${a.run}><${Icon} n=${a.icon} />${a.label}</button>`)}</span>`}<div class="cz-swipe-m">${children}</div></div>`;
}
