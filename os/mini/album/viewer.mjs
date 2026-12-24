// 看大圖：左右滑、兩指放大、點兩下、往下拉就收起來。底下是誰放的、什麼時候、大家說了什麼；也能一張一張自己播。
import { h, icon, iconBtn, avatar, empty, name, paint, copy, time } from '../../social/kit.mjs';
import { hidden, prefs } from '../../social/net.mjs';
import { blobURL } from '../../social/media.mjs';
import { marks, myMark, markCount } from '../store.mjs';
import { tint, takenAt, by, frozen, mayEdit } from './shot.mjs';

const GAP = 20, MAX = 5, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * look(app, { list, id, notes, play, menu })
 *   list() 現在這本的照片，照順序（有人加、有人刪都會變）；menu(照片) 右上角「⋯」的內容；notes＝一打開就看留言；play＝直接開始播
 */
export function look(app, o) {
  const s = app.store, stage = app.stage; let id = o.id, bare = false, playing = 0, side = null;
  return app.push((v) => {
    let list = o.list(), at = Math.max(0, list.findIndex((x) => x.id === id)), z = { k: 1, x: 0, y: 0 }, W = 0, H = 0, dx = 0;
    const cur = () => list[at], track = h('div.album-track'), room = h('div.album-look', { tabindex: '0', role: 'group', 'aria-label': '照片，左右鍵換一張，加號和減號縮放' }, track), top = h('div.album-top'), foot = h('div.album-foot'), panel = h('aside.album-side', { hidden: true });
    v.title('照片'); v.el.classList.add('album-dark'); v.el.append(room, top, foot, panel);

    // ---------- 照片 ----------
    const slide = (x, i) => h('div.album-slide', { key: x.id, keep: true, style: { left: i * (W + GAP) + 'px', width: W + 'px' }, 'aria-hidden': String(i !== at), ref: (el) => queueMicrotask(() => load(el, x)) }, h('div.zoom'));
    const load = async (el, x) => {
      if (!el.isConnected) return; const box = el.firstChild, r = (x.data.w || 4) / (x.data.h || 3), w = Math.min(W, H * r); Object.assign(box.style, { width: w + 'px', height: w / r + 'px', background: tint(x) });
      if (el.__id === x.data.blob) return; el.__id = x.data.blob;
      const put = async (blob, low) => { const im = h('img', { alt: '' }); im.src = await blobURL(blob); await im.decode().catch(() => {}); if (!el.isConnected || (low && el.__full)) return; if (!low) el.__full = true; box.append(im); };
      if (x.data.thumb) put(x.data.thumb, true).catch(() => {});
      try { await put(x.data.blob); } catch (e) { el.__id = null; if (el.isConnected && !el.__full) el.append(h('p.album-off', e?.code === 'NET' ? '沒有網路，連上之後再看' : '這張照片讀不到')); }
    };
    const box = () => track.querySelector('.album-slide[aria-hidden="false"] > .zoom');
    const place = (move) => { track.classList.toggle('move', !!move); track.style.transform = `translate3d(${-at * (W + GAP) + dx}px,0,0)`; };
    const size = () => { const b = box(); return b ? { w: b.offsetWidth, h: b.offsetHeight } : { w: W, h: H }; };
    const zoom = (move) => { const b = box(); if (!b) return; b.classList.toggle('move', !!move); b.style.transform = z.k === 1 && !z.x && !z.y ? '' : `translate3d(${z.x}px,${z.y}px,0) scale(${z.k})`; };
    const rein = () => { const g = size(), mx = Math.max(0, (g.w * z.k - W) / 2), my = Math.max(0, (g.h * z.k - H) / 2); z.k = Math.min(MAX, Math.max(1, z.k)); if (z.k === 1) z = { k: 1, x: 0, y: 0 }; else { z.x = Math.max(-mx, Math.min(mx, z.x)); z.y = Math.max(-my, Math.min(my, z.y)); } };
    const zoomAt = (k, px, py) => { const nk = Math.min(MAX * 1.2, Math.max(.7, k)), cx = px - W / 2, cy = py - H / 2; z.x = cx - (cx - z.x) * nk / z.k; z.y = cy - (cy - z.y) * nk / z.k; z.k = nk; };
    const draw = () => { const a = Math.max(0, at - 1), z1 = Math.min(list.length, at + 2); paint(track, list.slice(a, z1).map((x, i) => slide(x, a + i))); chrome(); };
    const fit = () => { W = room.clientWidth; H = room.clientHeight; if (!W) return; draw(); place(); };
    const go = (n, move = true) => {
      if (n < 0 || n >= list.length) { dx = 0; place(true); return false; }
      const old = box(); if (old) { old.classList.remove('move'); old.style.transform = ''; } z = { k: 1, x: 0, y: 0 }; at = n; id = list[n].id; dx = 0; draw(); place(move && !still()); side?.redraw(); return true;
    };

    // ---------- 手勢 ----------
    const down = new Map(); let g = null, tap = 0, last = null;
    const local = (e) => { const R = room.getBoundingClientRect(), k = R.width / room.offsetWidth || 1; return { x: (e.clientX - R.left) / k, y: (e.clientY - R.top) / k }; };   // 平板上整個畫布會放大，座標要除回來
    room.addEventListener('pointerdown', (e) => {
      if (e.button) return; try { room.setPointerCapture(e.pointerId); } catch { /* 已經放開了 */ }
      down.set(e.pointerId, local(e)); if (playing) { stop(); g = { kind: 'done' }; return; }
      if (down.size === 2) { const [a, b] = [...down.values()]; g = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: z.k, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; clearTimeout(tap); tap = 0; dx = 0; place(); } else if (down.size === 1) g = { kind: '', at: local(e), t: performance.now(), x: z.x, y: z.y };
    });
    room.addEventListener('pointermove', (e) => {
      if (!down.has(e.pointerId) || !g) return; const p = local(e); down.set(e.pointerId, p);
      if (g.kind === 'pinch' && down.size >= 2) { const [a, b] = [...down.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; zoomAt(g.k * Math.hypot(a.x - b.x, a.y - b.y) / g.d, mx, my); z.x += mx - g.mx; z.y += my - g.my; g.mx = mx; g.my = my; zoom(); return; }
      if (down.size > 1 || !g.at) return; const mx = p.x - g.at.x, my = p.y - g.at.y;
      if (!g.kind) { if (Math.hypot(mx, my) < 9) return; g.kind = z.k > 1 ? 'pan' : Math.abs(mx) > Math.abs(my) ? 'swipe' : my > 0 ? 'pull' : 'up'; }
      if (g.kind === 'pan') { z.x = g.x + mx; z.y = g.y + my; zoom(); } else if (g.kind === 'swipe') { dx = (at === 0 && mx > 0) || (at === list.length - 1 && mx < 0) ? mx * .3 : mx; place(); } else if (g.kind === 'pull') { room.style.transform = `translate3d(0,${Math.max(0, my)}px,0) scale(${1 - Math.min(.12, Math.max(0, my) / 2600)})`; v.el.style.setProperty('--dim', String(1 - Math.min(.6, Math.max(0, my) / 420))); }
    });
    const up = (e) => {
      if (!down.delete(e.pointerId) || !g || down.size) { if (g?.kind === 'pinch' && down.size === 1) { const p = [...down.values()][0]; g = { kind: 'pan', at: p, t: 0, x: z.x, y: z.y }; } return; }
      const p = local(e), me = g, fast = performance.now() - me.t < 280; g = null;
      if (me.kind === 'swipe') { const d = dx; if (Math.abs(d) > W * .26 || (fast && Math.abs(d) > 30)) go(at + (d < 0 ? 1 : -1)); else { dx = 0; place(!still()); } } else if (me.kind === 'pan' || me.kind === 'pinch') { rein(); zoom(!still()); } else if (me.kind === 'pull') { const my = p.y - me.at.y; if (my > H * .16 || (fast && my > 40)) v.close(); else { room.classList.add('move'); room.style.transform = ''; v.el.style.removeProperty('--dim'); setTimeout(() => room.classList.remove('move'), 300); } } else if (me.kind === 'up') { if (me.at.y - p.y > 50) talk(true); } else if (!me.kind) {
        if (tap && last && Math.hypot(last.x - p.x, last.y - p.y) < 40) { clearTimeout(tap); tap = 0; if (z.k > 1) z = { k: 1, x: 0, y: 0 }; else { zoomAt(2.5, p.x, p.y); rein(); } zoom(!still()); } else { last = p; tap = setTimeout(() => { tap = 0; bare = !bare; chrome(); }, 260); }
      }
    };
    room.addEventListener('pointerup', up); room.addEventListener('pointercancel', (e) => { down.delete(e.pointerId); if (!down.size) { g = null; dx = 0; place(true); rein(); zoom(true); room.style.transform = ''; v.el.style.removeProperty('--dim'); } });
    room.addEventListener('wheel', (e) => { e.preventDefault(); const p = local(e); if (e.ctrlKey || z.k > 1) { if (e.ctrlKey) zoomAt(z.k * Math.exp(-e.deltaY * .01), p.x, p.y); else { z.x -= e.deltaX; z.y -= e.deltaY; } rein(); zoom(); } }, { passive: false });
    v.el.addEventListener('keydown', (e) => {
      if (e.target.closest('input,textarea') || stage.layers.length) return;
      const f = { ArrowRight: () => go(at + 1), ArrowLeft: () => go(at - 1), Escape: () => v.close(), '+': () => { zoomAt(z.k * 1.4, W / 2, H / 2); rein(); zoom(true); }, '-': () => { zoomAt(z.k / 1.4, W / 2, H / 2); rein(); zoom(true); } }[e.key === '=' ? '+' : e.key];
      if (f) { e.preventDefault(); stop(); f(); }
    });

    // ---------- 自己播：一張停四秒多，用淡入換；碰一下就停，蓋住或看完也停；停在最後一張的時候按，從第一張開始 ----------
    const play = () => { if (at + 1 >= list.length) go(0, false); bare = true; playing = 1; chrome(); next(); };
    const next = () => { clearTimeout(playing); playing = setTimeout(() => { if (hidden() || !v.alive) return stop(); if (at + 1 >= list.length) return stop(); const from = track.querySelector('.album-slide[aria-hidden="false"]'), ghost = still() ? null : from?.cloneNode(true); go(at + 1, false); if (ghost) { ghost.className = 'album-slide ghost'; ghost.style.left = at * (W + GAP) + 'px'; track.append(ghost); ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease', fill: 'forwards' }).onfinish = () => ghost.remove(); setTimeout(() => ghost.remove(), 700); } next(); }, 4200); };
    const stop = () => { if (!playing) return; clearTimeout(playing); playing = 0; bare = false; if (v.alive) chrome(); };

    // ---------- 上下兩條 ----------
    const like = async (x) => { try { await s.mark(x.id, 'like', !myMark(x, 'like')); } catch (e) { stage.fail(e); } };
    const chrome = () => {
      const x = cur(); if (!x) return; v.el.classList.toggle('bare', bare); v.el.classList.toggle('play', !!playing); const t = takenAt(x), n = s.list('note', { parent: x.id }).length, mine = !!myMark(x, 'like'), k = markCount(x, 'like');
      paint(top, iconBtn('chevron-left', '返回', () => v.close()), h('span.no', at + 1 + ' / ' + list.length), iconBtn('play', '自己播', play, { disabled: list.length < 2 }), x.pending ? iconBtn('more', '更多', null, { disabled: true }) : iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, o.menu(x, v))));
      paint(foot, x.title && h('p.cap', x.title), h('p.who', name(by(app, x.author)), x.data.by && x.data.by !== x.author ? ['從聊天放進來，原本是', name(by(app, x.data.by)), '傳的'] : '放的', h('time', time.date(t) + ' ' + time.weekday(t) + ' ' + time.clock(t))),
        x.pending ? h('p.who', x.bad ? '這張沒有放成功' : '還在放') : h('div.act', h('button.do', { class: mine && 'on', disabled: frozen(app), 'aria-pressed': mine, 'aria-label': mine ? '不喜歡了' : '喜歡', onclick: () => like(x) }, icon('heart', mine ? 'fill' : ''), k ? h('b', k) : null), h('button.do', { 'aria-label': n ? n + ' 則留言' : '留言', onclick: () => talk() }, icon('message'), n ? h('b', n) : null), h('span.sp'), o.save && iconBtn('download', '存下來', app.run(() => o.save(x))), o.send && iconBtn('send', '發到聊天', (e) => o.send(x, e.currentTarget))));
    };

    // ---------- 照片底下的話 ----------
    const gone = async (c) => { try { await s.drop(c.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(c.id).catch((e) => stage.fail(e)) } }); } catch (e) { stage.fail(e); } };
    const words = () => { const x = cur(); if (!x) return null; const likes = marks(x, 'like').map((m) => m.p), list = s.list('note', { parent: x.id, sort: (a, b) => a.made - b.made });
      return [likes.length ? h('p.album-liked', icon('heart', 'fill'), h('span', { 'data-no-hans': '' }, likes.map((p) => by(app, p)).join('、')), h('span', '喜歡這張')) : null,
        list.length ? h('div.album-notes', list.map((c) => h('button.n', { key: c.id, onclick: (e) => stage.menu(e.currentTarget, [{ icon: 'copy', label: '複製', run: () => copy(c.body).then((ok) => ok && app.toast('複製好了')) }, mayEdit(app, c) && { icon: 'trash', label: '刪掉', bad: true, run: () => gone(c) }]) }, avatar(app.room.person(c.author), 32), h('span.x', h('b', name(by(app, c.author)), h('time', time.ago(c.made))), h('span.p', { 'data-no-hans': '' }, c.body))))) : empty({ icon: 'message', title: '還沒有人說話', text: frozen(app) ? '' : '這天發生了什麼，寫在照片底下。', small: true })]; };
    // 寫到一半的話跟著那張照片：換一張、關掉再打開都還在
    const say = () => {
      let of = ''; const key = () => 'draft:album-note:' + of, f = h('input', { placeholder: '說點什麼', 'aria-label': '說點什麼', maxlength: 300, enterkeyhint: 'send', autocomplete: 'off', oninput: () => prefs.set(key(), f.value || null, 900), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } } });
      const turn = () => { const x = cur(); if (!x || x.id === of) return; of = x.id; f.value = prefs.peek(key()) || ''; };
      const send = async () => { const t = f.value.trim(), k = key(), id_ = of; if (!t || !of) { f.focus(); return; } f.value = ''; try { await s.add('note', { parent: id_, body: t }); prefs.set(k, null, 50); } catch (e) { if (of === id_) f.value ||= t; stage.fail(e); } };
      turn(); return Object.assign(h('div.mi-quick.album-say', f, iconBtn('send', '送出', send)), { turn });
    };
    const talk = (open) => {
      stop(); const wide = room.offsetWidth + (panel.hidden ? 0 : panel.offsetWidth) > 700;
      if (wide) { const on = open ?? panel.hidden; panel.hidden = !on; v.el.classList.toggle('talk', on); if (on && !side) { const body = h('div.b'), box = frozen(app) ? null : say(); panel.append(h('h2', '照片底下'), body, ...(box ? [box] : [])); side = { redraw: () => { paint(body, words()); box?.turn(); } }; } side?.redraw(); fit(); return; }
      const l = stage.sheet({ title: '照片底下', body: () => words(), foot: frozen(app) ? null : say(), onClose: () => off() }), off = s.on(() => { if (l.open) l.redraw(); });
    };

    const see = new ResizeObserver(fit); see.observe(room); v.on(() => { see.disconnect(); clearTimeout(tap); clearTimeout(playing); });
    v.on(s.on(() => {   // 有人加照片、刪照片：眼前這張不動；眼前這張被刪了就看下一張
      const was = id, next_ = o.list(), i = next_.findIndex((x) => x.id === was); if (!next_.length) { v.close(); return; }
      if (i < 0) { app.toast('這張已經刪掉了'); list = next_; at = Math.min(at, list.length - 1); id = list[at].id; } else { list = next_; at = i; }
      if (g?.kind !== 'swipe') { draw(); place(); } side?.redraw();
    }));
    v.onHide(stop); requestAnimationFrame(() => { fit(); room.focus({ preventScroll: true }); if (o.play) play(); if (o.notes) talk(true); });
  });
}
