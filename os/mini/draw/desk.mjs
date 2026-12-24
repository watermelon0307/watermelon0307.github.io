// 畫桌：一張紙、一袋筆。四種玩法都在這一頁畫，不一樣的地方由 o 給：
//   { win, kind, sealed } 紙上的哪一塊、筆畫存在哪裡　skip 不能用的筆　plain 不給圖層
//   top(D) 紙上面那一條　may(D) 現在輪不輪得到我　ended(D, 筆) 畫完一筆　done(D) 右上角的按鈕　menu(D) 多幾個選項
import { h, icon, iconBtn, paint } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { Table, layersOf } from './table.mjs';
import { layersSheet } from './layers.mjs';
import { tray, mine, keep, sizeOf, dense } from './tray.mjs';
import { flood } from './fill.mjs';
import { PAPERS, url } from './paper.mjs';
import { isDark } from './art.mjs';

const NEAR = 2;   // 填色的時候一格是幾個單位：夠準，又不會讓手機想太久
export function desk(app, id, o = {}) {
  const { stage, store: s } = app;
  return app.push((v) => {
    const m = mine(), st = { on: null, place: () => place() }, D = { app, v, id, m, st, gone: false, lock: null, note: null, who: [] };
    const layer = () => { const ls = layersOf(D.T.item); if (!ls.some((l) => l.id === st.on)) st.on = (ls.at(-1) || { id: 'a1' }).id; return st.on; };
    let x = null, tap = null, dropAt = null;
    const spec = () => ({ t: m.tool, c: m.c, w: sizeOf(m), o: dense(m), l: layer() });
    const stop = () => { x = null; tap = null; dropAt = null; loupe.hidden = true; };
    const T = (D.T = new Table(app, id, { ...o, hand: {
      may: (say) => { if (D.lock || !T.ink.ready) return false; const ok = o.may ? o.may(D) : true; if (!ok && say) o.wait?.(D); return ok; },
      start: (p) => { if (m.tool === 'fill') tap = p; else if (m.tool === 'drop') { dropAt = p; look(p); } else { if (T.off[layer()]) { app.toast('這一層先收起來了，打開才看得到你畫的', { action: { label: '打開', run: () => { T.off[layer()] = false; T.look(); } } }); return false; } x = T.ink.begin(spec()); T.ink.move(x, [p]); } return true; },
      move: (pts) => { if (o.inside) { inside(pts); return; } if (dropAt) { dropAt = pts.at(-1); look(dropAt); } else if (x) { T.ink.move(x, pts); if (T.ink.long(x)) { const last = x.pts.at(-1), was = { ...x.s }; T.ink.end(x); x = T.ink.begin({ t: was.t, c: was.c, w: was.w, o: was.o, l: was.l }); T.ink.move(x, [last]); } } else if (tap && Math.hypot(pts.at(-1)[0] - tap[0], pts.at(-1)[1] - tap[1]) > 40) tap = null; },
      end: () => { if (dropAt) { pickUp(T.color(dropAt)); } else if (x) { const done = T.ink.end(x); if (done) o.ended?.(D, done); } else if (tap) flow(tap); stop(); draw(); },
      cancel: () => { if (x) T.ink.cancel(x); stop(); },
      hold: o.nohold ? null : (p, at, end) => { if (end) { pickUp(T.color(p)); stop(); } else look(p, at); },
      undo: () => back(), redo: () => again(), pen: () => { if (prefs.peek('draw', {}).pen == null) app.toast('用筆畫，手指就只移動紙'); }, nib: () => (['drop', 'fill'].includes(m.tool) || D.lock ? 0 : sizeOf(m)),
      view: () => { if (D.moved !== T?.hand.moved) { D.moved = T?.hand.moved; draw(); } }
    }, on: { change: () => draw(), who: (w) => { D.who = w; head(); }, trouble: (e, fatal) => { D.note = e; if (fatal) { D.lock = e; stop(); } draw(); } } }));
    T.hand.pad = { t: 12, r: 14, b: 66, l: 14 }; T.hand.penOnly = !!prefs.peek('draw', {}).pen;

    // 接力：線走到紙外面就斷開，不會跑到別人那一段去
    const inside = (pts) => {
      if (dropAt) { dropAt = pts.at(-1); look(dropAt); return; } if (tap) { if (Math.hypot(pts.at(-1)[0] - tap[0], pts.at(-1)[1] - tap[1]) > 40) tap = null; return; } const { x: X, y: Y, w: W, h: H } = T.win;
      for (const p of pts) { const ok = p[0] >= X && p[0] <= X + W && p[1] >= Y && p[1] <= Y + H; if (ok) { x ||= T.ink.begin(spec()); T.ink.move(x, [p]); if (T.ink.long(x)) { T.ink.end(x); x = T.ink.begin(spec()); T.ink.move(x, [p]); } } else if (x) { T.ink.move(x, [[Math.max(X, Math.min(X + W, p[0])), Math.max(Y, Math.min(Y + H, p[1])), p[2]]]); T.ink.end(x); x = null; } }
    };

    // ---------- 工具 ----------
    const loupe = h('div.draw-loupe', { hidden: true, 'aria-hidden': 'true' }, h('i'), h('i'));
    const look = (p, at = T.hand.toTable(p)) => { const c = T.color(p); loupe.hidden = false; loupe.style.transform = `translate3d(${Math.round(at[0])}px,${Math.round(at[1])}px,0)`; loupe.children[0].style.background = c; loupe.children[1].style.background = m.c; loupe.c = c; };
    const pickUp = (c) => { K.set(c); };
    const K = (D.K = tray(stage, m, { skip: o.skip, used: () => used(), on: { change: () => { draw(); }, size: (w) => T.hand.show(w), again: () => {} } }));
    if (PAPERS[T.paper].dark && isDark(m.c)) { m.c = '#F7F3E8'; m.pal = 'chalk'; K.look(); }   // 深色的紙配淺色的筆
    const used = () => { const n = { ...T.ink.snapRow?.data.cols }; for (const q of T.board.all()) if (q.t !== 'eraser' && q.t !== 'wipe') n[q.c] = (n[q.c] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 12).map((e) => e[0]); };
    const flow = (p) => {
      const c = T.board.flat({ k: 1 / NEAR, back: (g, w, hh) => { g.fillStyle = PAPERS[T.paper].c; g.fillRect(0, 0, w, hh); } }), im = c.getContext('2d').getImageData(0, 0, c.width, c.height), r = flood(im, (p[0] - T.win.x) / NEAR, (p[1] - T.win.y) / NEAR, { k: NEAR, x0: T.win.x, y0: T.win.y });
      if (!r) { app.toast('這裡太窄了，放大一點再點'); return; } const done = T.ink.op({ t: 'fill', c: m.c, o: dense(m), l: layer(), p: r.p }); o.ended?.(D, done);
    };
    const back = () => { if (D.lock || (o.may && !o.undoable?.(D) && !o.may(D))) return; const q = T.ink.undo(); if (q) o.undid?.(D, q); draw(); }, again = () => { if (D.lock || (o.may && !o.may(D))) return; const q = T.ink.redo(); if (q) o.ended?.(D, q); draw(); };

    // ---------- 參考圖的位置 ----------
    const place = () => {
      const r = { ...T.item.data.ref }, was = { ...r }, full = T.full; if (!r.b) return; const mid = () => [r.x + r.w / 2, r.y + r.h / 2], show = () => { T.refEl.style.left = ((r.x - T.win.x) / T.win.w) * 100 + '%'; T.refEl.style.top = ((r.y - T.win.y) / T.win.h) * 100 + '%'; T.refEl.style.width = (r.w / T.win.w) * 100 + '%'; T.refEl.style.height = (r.h / T.win.h) * 100 + '%'; };
      const size = (w) => { const [cx, cy] = mid(), k = Math.max(80, Math.min(full.w * 4, w)) / r.w; r.w *= k; r.h *= k; r.x = cx - r.w / 2; r.y = cy - r.h / 2; show(); }, P = new Map(); let g0 = null; const at = () => { const [a, b] = [...P.values()]; return b ? { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) } : { x: a[0], y: a[1], d: 0 }; };
      const grab = (e) => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } P.set(e.pointerId, T.hand.toPaper(pt(e))); g0 = at(); }, drag = (e) => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, T.hand.toPaper(pt(e))); const n = at(); r.x += n.x - g0.x; r.y += n.y - g0.y; if (n.d && g0.d) size(r.w * n.d / g0.d); g0 = n; show(); }, drop = (e) => { P.delete(e.pointerId); if (P.size) g0 = at(); };
      const pt = (e) => { const b = T.el.getBoundingClientRect(), k = b.width / T.el.offsetWidth || 1; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; };
      const end = (save) => { D.place = null; paint(D.over2, null); if (!save) { Object.assign(r, was); show(); } else s.save(id, { data: { ref: { ...r, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) } } }).catch((e) => stage.fail(e)); T.sheet.classList.remove('placing'); draw(); };
      D.place = end; T.off.ref = false; T.look(); T.sheet.classList.add('placing'); T.hand.rest(); paint(D.over2, h('div.draw-place', { onpointerdown: grab, onpointermove: drag, onpointerup: drop, onpointercancel: drop, onwheel: (e) => { e.preventDefault(); size(r.w * Math.exp(-e.deltaY * .0016)); } }), h('div.draw-placebar', iconBtn('x', '不要了', () => end(false)), h('span', '拖動、用兩指縮放'), iconBtn('check', '放這裡', () => end(true), { class: 'on' }))); draw();
    };

    // ---------- 畫面 ----------
    D.over2 = h('div.draw-over2', { keep: true }); const load = h('i.draw-load', { hidden: true });
    const head = () => { const it = T.item, w = D.who.filter((p) => app.room.map?.has(p)).map((p) => app.room.nameOf(p)); v.title(o.name?.(D) || it.title || '還沒有題目', { sub: w.length ? w.slice(0, 3).join('、') + ' 正在畫' : o.sub?.(D) || null }); };
    const ico = (n, label, fn, x = {}) => h('button.draw-fab', { 'aria-label': label, onclick: fn, disabled: x.off, class: x.class, key: n }, icon(n), x.n > 1 ? h('b', { 'aria-hidden': 'true' }, String(x.n)) : null);
    const draw = (D.draw = () => v.redraw());
    v.el.classList.add('draw-desk'); v.el.classList.toggle('plain', !!o.plain);
    v.draw(() => {
      head(); const n = layersOf(T.item).length, idle = o.may && !o.may(D); v.el.classList.toggle('idle', !!idle || !!D.lock);
      return [o.top ? h('div.draw-top', { key: 'top' }, o.top(D)) : null, h('div.draw-stage', { key: 'stage' }, T.el, load, D.over2, loupe,
        D.place ? null : h('div.draw-fabs.l', { key: 'l' }, ico('undo', '復原', back, { off: !T.ink.canUndo }), ico('redo', '重做', again, { off: !T.ink.canRedo })),
        D.place ? null : h('div.draw-fabs.r', { key: 'r' }, D.moved && ico('minimize', '回到整張', () => T.hand.rest()), !o.plain && ico('layers', '圖層', () => layersSheet(app, T, st, draw), { n })),
        D.note && h('p.draw-note', { key: 'note', role: 'status' }, D.lock ? stop_(D.lock) : '沒有網路，先畫在這台，連上再送'))];
    });
    const stop_ = (e) => (e.message || '現在不能畫').replace(/^LINK_\w+:\s*/, '');
    v.foot(K.el);
    const items = () => [...(o.menu?.(D) || []), { icon: 'pencil', label: '題目', run: rename }, !o.plain && { icon: 'swatch', label: '換一張紙', run: () => papers() }, { icon: 'hand', label: '只用觸控筆畫', on: T.hand.penOnly, sub: '手指用來移動紙', run: () => { T.hand.penOnly = !T.hand.penOnly; keep({ pen: T.hand.penOnly }); } }, o.sharing === false ? null : { icon: 'send', label: '發到聊天', run: () => app.share(T.item, T.item.title || '一起畫這張').catch((e) => stage.fail(e)) }].filter(Boolean);
    const rename = async () => { const t = await stage.ask({ title: '題目', value: T.item.title, placeholder: '想到再寫也可以', max: 40, allowEmpty: true }); if (t != null) s.save(id, { title: t }).catch((e) => stage.fail(e)); };
    const papers = () => { const l = stage.sheet({ title: '換一張紙', body: () => h('div.draw-papers', Object.entries(PAPERS).map(([k, p]) => paperChip(k, p, k === T.paper, () => { s.save(id, { data: { paper: k } }).catch((e) => stage.fail(e)); l.redraw(); }))) }); };
    v.right(o.done ? o.done(D) : null, iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, items())));
    v.on(s.on(() => { if (D.gone || !v.alive) return; const it = s.get(id); if (!it && s.loaded === true) { D.gone = true; T.ink.fatal ||= { code: 'LINK_GONE' }; app.toast('這張畫被刪掉了'); v.close(); return; } T.look(); o.live?.(D); draw(); }));
    const keys = (e) => { if (stage.top !== v || stage.layers.length || e.target.closest?.('input,textarea')) return; const k = e.key.toLowerCase(); if (k === ' ') { T.hand.space = e.type === 'keydown'; return; } if (e.type !== 'keydown') return; if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? again() : back(); } else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); again(); } else if (e.ctrlKey || e.metaKey || e.altKey) return; else if (k === '0') T.hand.rest(); else if (k === 'b') K.pick('brush'); else if (k === 'p') K.pick('pencil'); else if (k === 'e' && !o.skip?.includes('eraser')) K.pick('eraser'); else if (k === 'i') K.pick('drop'); else if ((k === '[' || k === ']') && m.tool !== 'drop' && m.tool !== 'fill') { m.w[m.tool] = Math.max(1, Math.min(400, Math.round(sizeOf(m) * (k === ']' ? 1.15 : .87) * 10) / 10)); K.look(); T.hand.show(sizeOf(m)); } };
    window.addEventListener('keydown', keys); window.addEventListener('keyup', keys); v.on(() => { window.removeEventListener('keydown', keys); window.removeEventListener('keyup', keys); });
    v.on(() => { D.off?.(); T.close({ snap: o.kind !== 'fold' }); });
    if (o.under) T.sheet.insertBefore(o.under(D), T.board.el);
    queueMicrotask(async () => {
      const t = setTimeout(() => { load.hidden = false; }, 350);
      try { await T.open((p) => { load.style.transform = `scaleX(${p})`; }); layer(); o.ready?.(D); } catch (e) { D.lock = D.note = e; } clearTimeout(t); load.hidden = true; if (v.alive) draw();
    });
    D.api = { back, again, rename, papers };
  });
}
/** 右上角的文字按鈕 */
export const tb = (label, fn) => h('button.so-tb', { onclick: fn }, label);
/** 紙的樣本：真的那張紙 */
export function paperChip(k, p, on, fn) { return h('button.draw-swatch', { key: k, 'aria-pressed': on, onclick: fn }, h('i', { style: { backgroundImage: url(k) }, class: p.dark && 'dark' }, on && icon('check')), h('span', p.name)); }
