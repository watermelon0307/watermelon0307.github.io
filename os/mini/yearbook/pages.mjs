// 全部頁面：攤開來看整本，按住可以拖、也可以用按鈕搬；加一頁、複製、拿掉。
import { h, paint, icon, btn, empty } from '../../social/kit.mjs';
import { templateOf } from './spread.mjs';
import { shot } from './shots.mjs';
import { newPage } from './edit.mjs';

export function organise(c, at, open) {
  const { app, book } = c; let sel = at, drag = null;
  return app.push((v) => {
    v.el.classList.add('yb', 'yb-all'); const count = () => book.pages.length; v.on(app.store.on(() => { if (!drag) v.redraw(); }));
    const move = app.run(async (d) => { const ps = book.pages, i = ps.findIndex((p) => p.id === sel); if (i < 0 || !ps[i + d]) return; await c.moveTo(sel, i + d); }), kill = app.run(async () => { const ps = book.pages, i = ps.findIndex((p) => p.id === sel); if (i < 0) return; const id = sel; sel = ps[i + 1]?.id || ps[i - 1]?.id || null; await c.remove(id); }), twin = app.run(async () => { const id = await c.copy(sel); if (id) sel = id; v.redraw(); }), add = () => newPage(c, sel);
    const grid = h('div.yb-grid', { keep: true, role: 'list' });

    // ---------- 拖 ----------
    const tiles = () => [...grid.children], spot = (e) => { const r = grid.getBoundingClientRect(), k = r.width / grid.offsetWidth || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
    const lift = (el, e, p) => { const all = tiles(), i = all.indexOf(el); if (i < 0) return; drag = { el, i, to: i, p, at: all.map((t) => [t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]), y: v.body.scrollTop, last: e }; sel = el.dataset.id; el.classList.add('up'); grid.classList.add('drag'); navigator.vibrate?.(8); try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } roll(); };
    const follow = () => { const { el, i, at: a, p, last } = drag, [x, y] = spot(last), [bx, by] = [x - p[0], y - p[1]]; el.style.transform = `translate(${bx}px, ${by}px) scale(1.04)`; const cx = a[i][0] + a[i][2] / 2 + bx, cy = a[i][1] + a[i][3] / 2 + by; let to = 0, best = 1e9; a.forEach(([l, t, w, hh], k) => { const d = Math.hypot(l + w / 2 - cx, t + hh / 2 - cy); if (d < best) { best = d; to = k; } }); if (to !== drag.to) { drag.to = to; tiles().forEach((t, k) => { if (k === i) return; const n = k > i && k <= to ? k - 1 : k < i && k >= to ? k + 1 : k; t.style.transform = n === k ? '' : `translate(${a[n][0] - a[k][0]}px, ${a[n][1] - a[k][1]}px)`; }); } };
    const roll = () => { if (!drag) return; const r = v.body.getBoundingClientRect(), y = drag.last.clientY, up = y - r.top < 70, dn = r.bottom - y < 110; if (up || dn) { v.body.scrollTop += up ? -7 : 7; follow(); } drag.raf = requestAnimationFrame(roll); };
    const drop = app.run(async (ok) => { const d = drag; if (!d) return; drag = null; cancelAnimationFrame(d.raf); grid.classList.remove('drag'); d.el.classList.remove('up'); tiles().forEach((t) => { t.style.transform = ''; }); if (ok && d.to !== d.i) await c.moveTo(d.el.dataset.id, d.to); v.redraw(); });
    let press = null; const off = () => { clearTimeout(press?.t); press = null; };
    grid.addEventListener('pointerdown', (e) => { const el = e.target.closest?.('.yb-tile'); if (!el || e.button > 0 || drag || c.locked()) return; const p = spot(e); press = { el, p, e, x: e.clientX, y: e.clientY, t: e.pointerType === 'mouse' ? 0 : setTimeout(() => { if (press) { lift(press.el, press.e, press.p); press = null; } }, 300) }; });
    grid.addEventListener('pointermove', (e) => { if (drag) { drag.last = e; drag.on = true; follow(); return; } if (!press) return; press.e = e; if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { if (e.pointerType === 'mouse') { lift(press.el, e, press.p); press = null; } else off(); } });
    for (const t of ['pointerup', 'pointercancel']) grid.addEventListener(t, () => { off(); if (drag) { const done = drag.on; drop(t === 'pointerup' && done); grid.__skip = true; setTimeout(() => { grid.__skip = false; }, 80); } }); grid.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false }); grid.addEventListener('contextmenu', (e) => e.preventDefault());

    v.draw(() => {
      const ps = book.pages, x = c.get(); if (!x) { v.foot(null); return empty({ icon: 'book', title: '這一本已經拿掉了', action: { label: '回到書架', onclick: () => v.close(), kind: 'soft' } }); } const W = v.body.clientWidth || app.stage.root.offsetWidth, n = W >= 900 ? 5 : W >= 520 ? 3 : 2, side = 20, gap = 16, w = Math.floor((W - side * 2 - gap * (n - 1)) / n), i = ps.findIndex((p) => p.id === sel);
      v.title('全部頁面', { sub: count() + ' 個跨頁' }); grid.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`; v.foot(h('div.yb-bar', { key: 'bar' }, tool('往前', 'arrow-left', () => move(-1), i <= 0), tool('往後', 'arrow-right', () => move(1), i < 0 || i >= ps.length - 1), tool('複製', 'copy', twin, i < 0), tool('拿掉', 'trash', kill, i < 0), tool('加一頁', 'plus', add)), btn(i < 0 ? '點一頁來改' : '打開第 ' + book.no(i + 2) + ' 頁', () => { v.close(); open(sel); }, { kind: 'main', block: true, disabled: i < 0 }));
      paintTiles(ps, w); return [h('p.so-note', { key: 'tip', style: { margin: '0 0 12px' } }, '按住一頁可以拖到別的地方。'), grid];
    });
    function paintTiles(ps, w) {
      if (drag) return; paint(grid, ps.map((p, i) => h('button.yb-tile', { key: p.id, role: 'listitem', data: { id: p.id }, 'aria-current': p.id === sel ? 'true' : null, 'aria-label': '第 ' + book.no(i + 2) + '、' + (book.no(i + 2) + 1) + ' 頁，' + (p.h || templateOf(p.t).name), onclick: () => { if (grid.__skip) return; if (sel === p.id) { v.close(); open(p.id); } else { sel = p.id; v.redraw(); } } }, shot('s', book.sig(i + 2), w, Math.round(w * 2 / 3), (px) => book.paint(book.at(p.id), px)), h('span', h('b', String(book.no(i + 2))), h('i.so-clip', p.h || templateOf(p.t).name)))));
    }
  });
}
const tool = (label, glyph, fn, disabled) => h('button.yb-tool', { key: label, onclick: fn, disabled: !!disabled }, icon(glyph), h('span', label));
