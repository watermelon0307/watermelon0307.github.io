// 看大圖：左右滑、兩指或點兩下放大、往下拉關掉；說明、喜歡、留言都在照片下面。
// 只放前後三張在畫面上，幾百張也一樣順。資料說明見 album.mjs。
import { h, icon, iconBtn, avatar, name, time } from '../social/kit.mjs';
import { pid } from '../social/net.mjs';
import { marks, myMark } from './store.mjs';
import { locked, photo, thumb, whenOf } from './album-photos.mjs';
import { askMove, dropPhotos, savePhotos } from './album-add.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');

/** ids：要翻的照片（已經排好順序），start：從哪一張開始 */
export function openPhoto(app, ids, start) {
  const s = app.store, who = (id) => (id === pid() ? '我' : app.room.nameOf(id)); let list = ids.filter((id) => s.get(id)), i = Math.max(0, list.indexOf(start)), bare = false;
  return app.push((v) => {
    v.el.classList.add('al-view'); const track = h('div.al-track'), pane = h('div.al-stage', { 'aria-label': '照片' }, track), slides = new Map(); let zoom = { k: 1, x: 0, y: 0 };
    v.draw(() => pane);

    // ---------- 照片 ----------
    const slide = (n) => {
      const id = s.get(list[n])?.data.blob; if (!id) return null; let d = slides.get(list[n]);
      if (!d) { const low = h('img.low'), hi = h('img.hi'), box = h('div.al-zoom', low, hi); d = { el: h('div.al-slide', box), box, id }; slides.set(list[n], d); track.append(d.el); thumb(id).then((u) => { low.src = u; }, () => {}); d.full = () => { d.full = () => {}; photo(id).then((u) => { hi.onload = () => hi.classList.add('ok'); hi.src = u; }, () => d.el.classList.add('lost')); }; }
      d.el.style.left = n * 100 + '%'; return d;
    };
    const place = (dx = 0, ease = 0) => { const W = pane.offsetWidth || 1; track.style.transition = ease && !still() ? 'transform ' + ease + 'ms var(--ease)' : 'none'; track.style.transform = `translate3d(${-i * W + dx}px,0,0)`; };
    const show = () => {
      const near = [i, i + 1, i - 1].filter((n) => n >= 0 && n < list.length), keep = new Set(near.map((n) => list[n])); for (const [id, d] of slides) if (!keep.has(id)) { d.el.remove(); slides.delete(id); }
      near.forEach((n) => slide(n)); slides.get(list[i])?.full(); setTimeout(() => { if (v.alive) near.slice(1).forEach((n) => slides.get(list[n])?.full()); }, 260);
      zoom = { k: 1, x: 0, y: 0 }; for (const d of slides.values()) d.box.style.transform = ''; info();
    };
    const go = (n, ease = 280) => { const to = Math.max(0, Math.min(list.length - 1, n)); if (to !== i) { i = to; show(); } place(0, ease); };
    const scale = (ease) => { const d = slides.get(list[i]); if (!d) return; const W = pane.offsetWidth, H = pane.offsetHeight, mx = W * (zoom.k - 1) / 2, my = H * (zoom.k - 1) / 2; zoom.x = Math.max(-mx, Math.min(mx, zoom.x)); zoom.y = Math.max(-my, Math.min(my, zoom.y)); d.box.style.transition = ease && !still() ? 'transform .26s var(--ease)' : 'none'; d.box.style.transform = zoom.k === 1 ? '' : `translate3d(${zoom.x}px,${zoom.y}px,0) scale(${zoom.k})`; };

    // ---------- 手勢 ----------
    const pts = new Map(); let mode = '', from = null, tap = 0, t0 = 0;
    const at = (e) => { const r = pane.getBoundingClientRect(), k = r.width / pane.offsetWidth || 1; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
    const pair = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    pane.addEventListener('pointerdown', (e) => { if (e.button) return; try { pane.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } pts.set(e.pointerId, at(e)); if (pts.size === 2) { mode = 'pinch'; from = { ...pair(), ...{ k0: zoom.k, zx: zoom.x, zy: zoom.y } }; } else if (pts.size === 1) { mode = ''; from = { ...at(e), zx: zoom.x, zy: zoom.y }; t0 = performance.now(); } });
    pane.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, at(e));
      if (mode === 'pinch' && pts.size === 2) { const p = pair(), k = Math.max(1, Math.min(4, from.k0 * p.d / from.d)), W = pane.offsetWidth / 2, H = pane.offsetHeight / 2, r = k / from.k0; zoom = { k, x: p.x - W - (from.x - W - from.zx) * r, y: p.y - H - (from.y - H - from.zy) * r }; scale(); return; }
      if (pts.size !== 1 || !from) return; const p = at(e), dx = p.x - from.x, dy = p.y - from.y;
      if (!mode) { if (Math.hypot(dx, dy) < 7) return; mode = zoom.k > 1 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'swipe' : dy > 0 ? 'pull' : 'none'; }
      if (mode === 'pan') { zoom.x = from.zx + dx; zoom.y = from.zy + dy; scale(); } else if (mode === 'swipe') place((i === 0 && dx > 0) || (i === list.length - 1 && dx < 0) ? dx * .3 : dx); else if (mode === 'pull') { pane.style.transition = 'none'; pane.style.transform = `translate3d(0,${Math.max(0, dy)}px,0) scale(${Math.max(.8, 1 - dy / 1600)})`; v.el.style.setProperty('--dim', String(Math.max(.35, 1 - dy / 500))); }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return; const p = at(e), was = mode, d = from && { x: p.x - from.x, y: p.y - from.y }, ms = performance.now() - t0; pts.delete(e.pointerId);
      if (was === 'pinch') { if (pts.size === 1) { from = { ...[...pts.values()][0], zx: zoom.x, zy: zoom.y }; mode = 'pan'; } else { if (zoom.k < 1.05) zoom = { k: 1, x: 0, y: 0 }; scale(true); mode = ''; } return; }
      if (pts.size) return; mode = '';
      if (was === 'swipe') { const v0 = d.x / ms; go(Math.abs(d.x) > pane.offsetWidth * .28 || Math.abs(v0) > .4 ? i - Math.sign(d.x) : i); } else if (was === 'pull') { if (d.y > 110 || d.y / ms > .7) { v.close(); return; } pane.style.transition = still() ? 'none' : 'transform .26s var(--ease)'; pane.style.transform = ''; v.el.style.removeProperty('--dim'); }
      else if (!was && e.type === 'pointerup' && ms < 400) { if (tap) { clearTimeout(tap); tap = 0; const W = pane.offsetWidth / 2, H = pane.offsetHeight / 2; zoom = zoom.k > 1 ? { k: 1, x: 0, y: 0 } : { k: 2.4, x: (W - p.x) * 1.4, y: (H - p.y) * 1.4 }; scale(true); } else tap = setTimeout(() => { tap = 0; bare = !bare; v.el.classList.toggle('bare', bare); }, 240); }
    };
    pane.addEventListener('pointerup', up); pane.addEventListener('pointercancel', up);
    pane.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); zoom.k = Math.max(1, Math.min(4, zoom.k * (1 - e.deltaY / 200))); scale(); }, { passive: false });
    v.el.addEventListener('keydown', (e) => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowLeft') go(i - 1); else if (e.key === 'ArrowRight') go(i + 1); });
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => place()); ro.observe(pane); v.on(() => ro.disconnect()); }

    // ---------- 照片下面 ----------
    const like = async (e) => { const x = s.get(list[i]), on = !myMark(x, 'like'); if (on && !still()) e.currentTarget.querySelector('svg').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.32)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); try { await s.mark(x.id, 'like', on || null); } catch (x2) { app.stage.fail(x2); } };
    const say = async () => { const x = s.get(list[i]), t = await app.stage.ask({ title: '照片說明', value: x.body, max: 300, multi: true, placeholder: '寫一句' }); if (t != null) try { await s.save(x.id, { body: t }); } catch (e) { app.stage.fail(e); } };
    const more = (e) => {
      const x = s.get(list[i]), mine = (x.author === pid() || app.lead) && !locked(app), b = x.parent && s.get(x.parent), run = (p) => p.catch((er) => app.stage.fail(er));
      app.stage.menu(e.currentTarget, [mine && { icon: 'pencil', label: '編輯說明', run: say }, !locked(app) && { icon: 'send', label: '傳到聊天', run: () => run(app.share(x, x.body.slice(0, 60) || '一張照片')) },
        mine && { icon: 'folder', label: '移動到', sub: b?.title, run: () => run(askMove(app, [x.id])) }, b && !locked(app) && { icon: 'image', label: b.data.cover === x.data.blob ? '已是封面' : '設為封面', disabled: b.data.cover === x.data.blob, run: () => run(s.save(b.id, { data: { cover: x.data.blob } }).then(() => app.toast('已設為封面'))) },
        mine && { icon: 'gamepad', label: x.data.shot ? '取消標記截圖' : '標記為遊戲截圖', run: () => run(s.save(x.id, { data: { shot: x.data.shot ? null : true } })) }, mine && '-', mine && { icon: 'trash', label: '刪除', bad: true, run: () => run(dropPhotos(app, [x.id])) }]);
    };
    const talk = () => {
      const id = list[i], inp = h('input', { placeholder: '留言', 'aria-label': '留言', maxlength: 300, enterkeyhint: 'send', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } } });
      const send = async () => { const t = inp.value.trim(); if (!t) return; inp.value = ''; try { await s.add('note', { body: t, parent: id }); } catch (e) { inp.value ||= t; app.stage.fail(e); } };
      const l = app.stage.sheet({ title: '留言', focus: false, onClose: () => off(), body: () => { const ns = s.list('note', { parent: id }); return ns.length ? h('div.al-notes', ns.map((n) => h('div', { key: n.id }, avatar(app.room.person(n.author), 32), h('p', h('small', name(who(n.author)), h('time', time.ago(n.made))), n.body), (n.author === pid() || app.lead) && !locked(app) && iconBtn('x', '刪除留言', () => s.drop(n.id).catch((e) => app.stage.fail(e)))))) : h('p.al-quiet', '還沒有留言'); }, foot: locked(app) ? null : [h('div.mi-quick', inp, iconBtn('send', '送出', send))] });
      const off = s.on(() => { l.redraw(); requestAnimationFrame(() => { l.body.scrollTop = l.body.scrollHeight; }); }); if (!s.list('note', { parent: id }).length) inp.focus({ preventScroll: true });
    };
    const info = () => {
      const x = s.get(list[i]); if (!x) return; const ns = s.list('note', { parent: x.id }), hearts = marks(x, 'like'), mine = !!myMark(x, 'like'), at = whenOf(x);
      v.title(list.length > 1 ? i + 1 + '／' + list.length : ''); v.right(iconBtn('more', '更多', more));
      v.foot(h('div.al-info', { key: x.id }, x.body && h('p.say', x.body),
        h('div.by', avatar(app.room.person(x.author), 26), h('b', name(who(x.author))), h('time', (new Date(at).getFullYear() === new Date().getFullYear() ? time.day(at) : time.fullDate(at)) + ' ' + time.clock(at))),
        ns.slice(-2).map((n) => h('p.line', { key: n.id, onclick: talk }, h('b', name(who(n.author))), n.body)),
        h('div.do', h('button.talk', { onclick: talk }, icon('message', 19), ns.length ? '留言 ' + ns.length : '留言'), h('button.heart', { class: mine && 'on', 'aria-pressed': mine, 'aria-label': '喜歡', disabled: locked(app), onclick: like }, icon('heart', mine ? { class: 'fill', style: { '--i': '23px' } } : 23), hearts.length ? h('span.so-num', hearts.length) : null), iconBtn('download', '存到手機', app.run(() => savePhotos(app, [x.id]))))));
    };
    v.on(s.on(() => { const cur = list[i]; list = list.filter((id) => s.get(id)); if (!list.length) { v.close(); return; } const n = list.indexOf(cur); if (n < 0) { i = Math.min(i, list.length - 1); show(); place(0, 0); } else { i = n; for (const [id, d] of slides) { const k = list.indexOf(id); if (k < 0) { d.el.remove(); slides.delete(id); } else d.el.style.left = k * 100 + '%'; } place(); info(); } }));
    if (!list.length) { queueMicrotask(() => { v.close(); app.toast('這張照片已刪除'); }); return; }
    show(); requestAnimationFrame(() => place());
  });
}
