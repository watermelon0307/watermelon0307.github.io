// 掛起來的一張畫：牆、框、旁邊一張說明牌。還有「畫好了」的儀式：挑框、題名、每個人蓋自己的印。
import { h, icon, iconBtn, btn, input, time } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { myMark, markCount } from '../store.mjs';
import { Board } from './board.mjs';
import { twin } from './pack.mjs';
import { tilesOf, strokesOf } from './sync.mjs';
import { layersOf, Table } from './table.mjs';
import { sizeOf, paperOf, lay, PAPERS } from './paper.mjs';
import { FRAMES, framed, frameOf, seal, sealLayer, sealsOf, stampOn, SEAL_W } from './frame.mjs';
import { index, about, painters, names, medium } from './works.mjs';
import { openFilm } from './film.mjs';
import { outSheet } from '../collage/out.mjs';

const kindOf = (it) => (it.data.mode === 'fold' ? 'fold' : 'ink');
/** 整張畫疊成一張圖。back＝要不要紙 */
export async function whole(app, id, { k = 1, back = true, seals = true } = {}) {
  const s = app.store, it = s.get(id), z = sizeOf(it.data), kind = kindOf(it), snap = s.get(twin(id)), gone = new Set(snap?.data.rows || []), b = new Board({ win: { x: 0, y: 0, w: z.w, h: z.h }, q: 1 }), ls = layersOf(it); b.order(ls.map((l) => l.id)); for (const l of ls) b.look(l.id, { o: l.o });
  const list = s.list(kind, { parent: id }).filter((r) => !gone.has(r.id) && !r.sealed).flatMap(strokesOf); await b.load(await tilesOf(snap), list); const c = b.flat({ k, back: back ? (g, w, hh) => lay(g, w, hh, paperOf(it.data), k) : null }); b.dispose();
  if (seals) { await document.fonts?.ready; const g = c.getContext('2d'); for (const v of sealsOf(it)) stampOn(g, app.room.nameOf(v.p), v.p, v.x * k, v.y * k, SEAL_W * k); } return c;
}
/** 做完了：把狀態、縮圖、底稿都收好（收底稿慢慢做，不擋畫面） */
export async function settle(app, id) {
  const it = app.store.get(id); if (!it) return; const T = new Table(app, id, { kind: kindOf(it) }); T.board.el.hidden = true; try { await T.ink.open(); if (T.total !== it.data.seen || !it.data.thumb) await T.thumb(); await T.ink.snap({ all: true, least: 30 }); } catch (e) { console.warn('[mini]', e); } finally { T.ink.shut = false; await T.ink.close(); T.board.dispose(); T.hand.off(); }
}
/** 畫好了 → 掛起來 */
export function finish(app, id, { then } = {}) {
  const { store: s } = app, it0 = s.get(id); if (!it0) return null;
  return app.push((v) => {
    let kind = it0.data.frame || (it0.data.size === 'scroll' ? 'scroll' : it0.data.size === 'post' ? 'tape' : 'black'), pic = null, title = it0.title; v.title('掛起來'); v.el.classList.add('draw-hang');
    const typed = input({ value: title, max: 40, placeholder: '題目', label: '題目', oninput: (t) => { title = t; } });
    const px = () => { const it = s.get(id) || it0, z = sizeOf(it.data), W = Math.min(v.el.offsetWidth || 390, 560) - 120, H = (v.el.offsetHeight || 800) * .33; return Math.min(W, H * z.w / z.h); };
    v.draw(() => { const it = s.get(id) || it0, z = sizeOf(it.data); return [h('div.draw-stand', { key: 'st' }, framed(pic || h('span.draw-face', { style: { aspectRatio: z.w + ' / ' + z.h, background: PAPERS[paperOf(it.data)].c } }), { px: px(), kind })),
      h('div.draw-frames', { key: 'fr', role: 'radiogroup', 'aria-label': '框' }, Object.entries(FRAMES).map(([k, n]) => h('button', { key: k, role: 'radio', 'aria-checked': k === kind, onclick: () => { kind = k; v.redraw(); } }, h('span.pv', framed(h('i', { style: { background: PAPERS[paperOf(it.data)].c } }), { px: 40, kind: k })), h('span', n)))), h('div.draw-set', { key: 'ti' }, typed)]; });
    v.foot(btn('掛到牆上', app.run(async () => { await s.save(id, { title: title.trim(), state: 'done', data: { frame: kind, done: { by: pid(), at: Math.round(s.now()) } } }, { force: true }); settle(app, id); if (v.alive) v.close(true); then?.(id); }), { kind: 'main', block: true }));
    whole(app, id, { k: .6 }).then((c) => { if (!v.alive) return; c.className = 'draw-face'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', title || '這張畫'); pic = c; v.redraw(); }, () => {});
  });
}

export function show(app, id, { edit, film = false } = {}) {
  const { stage, store: s } = app;
  return app.page((v) => {
    let pic = null, busy = false, at = null; const it0 = s.get(id); v.el.classList.add('draw-show');
    const get = () => s.get(id) || it0, mineIn = (o) => painters(o, get()).includes(pid());
    const paintIt = async () => { if (busy) return; busy = true; try { const c = await whole(app, id, { k: Math.min(1, 1100 / Math.max(sizeOf(get().data).w, sizeOf(get().data).h) * 1.2), seals: false }); if (!v.alive) return; c.className = 'draw-face'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', get().title || '這張畫'); pic = c; v.redraw(); } catch (e) { console.warn('[mini]', e); } busy = false; };
    const box = () => { const it = get(), z = sizeOf(it.data), big = document.documentElement.classList.contains('wos-wide'), k = frameOf(it), extra = k === 'black' ? 1.3 : k === 'white' ? 1.25 : k === 'oak' ? 1.1 : k === 'scroll' ? 1.2 : 1, W = ((v.el.offsetWidth || 390) - (big ? 200 : 52)) / extra, H = ((v.el.offsetHeight || 844) - (big ? 330 : 330)) / (k === 'scroll' ? 1.3 : extra); return Math.min(W, H * z.w / z.h, big ? 720 : 900); };
    // 蓋印：先浮在右下角，拖到想要的地方再按下去
    const stamp = () => { const z = sizeOf(get().data), n = sealsOf(get()).length; at = { x: z.w - 82, y: z.h - 100 - n * 128 }; if (at.y < 90) at = { x: z.w - 180, y: z.h - 100 }; v.redraw(); };
    const drag = (e) => { if (!at || !(e.buttons || e.type === 'pointerdown')) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(), z = sizeOf(get().data); at = { x: Math.max(40, Math.min(z.w - 40, ((e.clientX - r.left) / r.width) * z.w)), y: Math.max(50, Math.min(z.h - 50, ((e.clientY - r.top) / r.height) * z.h)) }; v.redraw(); };
    const press = app.run(async () => { const p = at; await s.save(id, { data: { ['S' + pid().slice(0, 8)]: { p: pid(), x: Math.round(p.x), y: Math.round(p.y) } } }); at = null; fresh = pid(); v.redraw(); }); let fresh = null;
    v.draw(() => {
      const it = get(), o = about(index(app), it), z = sizeOf(it.data), kind = frameOf(it), people = painters(o, it), mySeal = sealsOf(it).some((x) => x.p === pid()), like = !!myMark(it, 'like'), n = markCount(it, 'like');
      v.title(it.title || '沒有題目'); const cover = h('span.seals', { key: 'seals', class: at && 'live', onpointerdown: drag, onpointermove: drag }, sealLayer(app, it, z).map((q) => { if (fresh && q.__p?.key === 'seal' + fresh) q.classList.add('hit'); return q; }), at && seal(app.room.nameOf(pid()), pid(), { key: 'me', class: 'draw-seal ghost', style: { position: 'absolute', width: (SEAL_W / z.w) * 100 + '%', left: (at.x / z.w) * 100 + '%', top: (at.y / z.h) * 100 + '%', transform: 'translate(-50%,-50%)' } }));
      v.foot(...(at ? [btn('不蓋了', () => { at = null; v.redraw(); }), btn('蓋在這裡', press, { kind: 'main' })] : [btn('看縮時', () => openFilm(app, id, { kind: kindOf(it) }), { icon: 'play' }), !mySeal && mineIn(o) ? btn('蓋章', stamp, { icon: 'stamp', kind: 'main' }) : btn('傳出去', () => out(), { icon: 'share' })]));
      return [h('div.draw-stand.big', { key: 'st', class: kind, style: { '--px': Math.round(box()) + 'px' } }, framed(pic || h('span.draw-face', { style: { aspectRatio: z.w + ' / ' + z.h, background: PAPERS[paperOf(it.data)].c } }), { px: box(), kind, seals: cover })),
        h('div.draw-card', { key: 'card' }, h('div.x', h('h2', { 'data-no-hans': '' }, it.title || '沒有題目'), h('p', { 'data-no-hans': '' }, names(app, people, 6)), h('p.m', medium(o, it) + '，' + o.n + ' 筆'), h('p.m', time.fullDate(it.data.done?.at || it.changed))), h('button.draw-like', { 'aria-pressed': like, 'aria-label': (like ? '收回喜歡' : '喜歡') + (n ? '，' + n + ' 個人喜歡' : ''), onclick: () => s.mark(id, 'like', like ? null : true).catch((e) => stage.fail(e)) }, icon('heart', { class: like && 'fill' }), n ? h('span', String(n)) : null))];
    });
    const out = () => stage.menu(v.f || v.r, [{ icon: 'image', label: '這張畫', sub: '紙和印章都在', run: () => outSheet(app, { title: '傳出去', name: get().title || '一起畫的', item: get(), card: '點了可以一起看', make: () => whole(app, id) }) }, { icon: 'frame', label: '連框一起', run: () => outSheet(app, { title: '傳出去', name: get().title || '一起畫的', item: get(), card: '點了可以一起看', make: () => withFrame() }) }, { icon: 'layers', label: '只要筆畫', sub: '背景是透明的', run: () => outSheet(app, { title: '傳出去', name: (get().title || '一起畫的') + '（去背）', make: () => whole(app, id, { back: false, seals: false }) }) }]);
    const withFrame = async () => { const { snap } = await import('../../social/snap.mjs'), it = get(), o = about(index(app), it), z = sizeOf(it.data), c = await whole(app, id, { seals: false }); c.className = 'draw-face'; const w = z.w >= z.h ? 520 : 400, node = h('div.draw-poster', framed(c, { px: w, kind: frameOf(it), seals: h('span.seals', sealLayer(app, it, z)) }), h('b', it.title || ''), h('small', names(app, painters(o, it), 6) + '　' + new Date(it.data.done?.at || it.changed).getFullYear())); v.el.append(node); try { return await snap(node, { scale: 2.4, bg: '#E9E6E0', canvas: true }); } finally { node.remove(); } };
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'share', label: '傳出去', run: () => out() }, { icon: 'pencil', label: '改題目', run: async () => { const t = await stage.ask({ title: '題目', value: get().title, max: 40, allowEmpty: true }); if (t != null) s.save(id, { title: t }).catch((x) => stage.fail(x)); } }, { icon: 'frame', label: '換框', run: () => reframe() }, sealsOf(get()).some((x) => x.p === pid()) && { icon: 'stamp', label: '收回我的印', run: () => s.save(id, { data: { ['S' + pid().slice(0, 8)]: null } }).catch((x) => stage.fail(x)) }, { icon: 'brush', label: '拿下來繼續畫', run: () => s.save(id, { state: '', data: { done: null } }).then(() => { if (get().data.mode !== 'free') return s.save(id, { data: { mode: 'free' } }); }).then(() => { v.close(); edit?.(id); }).catch((x) => stage.fail(x)) }, '-', (get().author === pid() || app.lead) && { icon: 'trash', label: '丟掉這張畫', bad: true, run: () => toss(app, id, v) }].filter(Boolean))));
    const reframe = () => { const l = stage.sheet({ title: '換框', body: () => { const it = get(); return h('div.draw-frames', Object.entries(FRAMES).map(([k, n]) => h('button', { key: k, role: 'radio', 'aria-checked': k === frameOf(it), onclick: () => { s.save(id, { data: { frame: k } }).then(() => l.redraw(), (x) => stage.fail(x)); } }, h('span.pv', framed(h('i', { style: { background: PAPERS[paperOf(it.data)].c } }), { px: 40, kind: k })), h('span', n)))); } }); };
    v.on(s.on(() => { if (!v.alive) return; const it = s.get(id); if (!it && s.loaded === true) { app.toast('這張畫被丟掉了'); v.close(); return; } if (it && it.state !== 'done') { v.close(); edit?.(id); } })); const ro = new ResizeObserver(() => v.redraw()); ro.observe(v.el); v.on(() => ro.disconnect());
    queueMicrotask(async () => { await paintIt(); if (film) openFilm(app, id, { kind: kindOf(get()) }); if (!get().data.thumb || get().data.seen == null) settle(app, id); });
  });
}
/** 丟掉：可以復原 */
export async function toss(app, id, v) { const it = app.store.get(id); v?.close(); try { await app.store.drop(id); app.toast('丟掉「' + (it?.title || '這張畫') + '」了', { action: { label: '復原', run: () => app.store.restore(id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } }
