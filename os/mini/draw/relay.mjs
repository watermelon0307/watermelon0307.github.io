// 接力：一張紙摺成幾段，一人畫一段，只看得到上一段露出來的邊。最後一段摺起來，整張才攤開。
//   canvas.data：n 段數　c<i> 誰拿著第幾段 { p, at }　d<i> 摺起來的時間　e<i> 露出來的邊（圖）
//   筆畫存在 fold：在全部畫完之前，伺服器只給畫的人自己看。
import { h, btn, iconBtn, avatar, waiting } from '../../social/kit.mjs';
import { pid, cache } from '../../social/net.mjs';
import { blobURL, putBlob } from '../../social/media.mjs';
import { desk, tb } from './desk.mjs';
import { partsOf } from './works.mjs';
import { sizeOf, paperOf, url } from './paper.mjs';
import { whole, toss, settle } from './show.mjs';

const HAN = '一二三四', EDGE = .15, COS = Math.cos(24 * Math.PI / 180), SIN = Math.sin(24 * Math.PI / 180), still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const seen = () => cache('draw.unfold');
export const unfolded = (id) => (seen().get() || []).includes(id);
const mark = (id) => seen().set([id, ...(seen().get() || []).filter((x) => x !== id)].slice(0, 200));

/** 畫第 i 段 */
export function part(app, id, i, then) {
  const s = app.store, z = sizeOf(s.get(id).data), n = partsOf(s.get(id)).length, ph = z.h / n, eh = i ? Math.round(ph * EDGE) : 0, win = { x: 0, y: Math.round(i * ph) - eh, w: z.w, h: Math.round(ph) + eh };
  const fold = (D) => app.run(async () => {
    const T = D.T, own = T.board.all().filter((x) => x.by === pid() && x.a > T.ink.floor); if (!own.length) { app.toast('先畫一點再摺'); return; } await T.ink.drain();
    const last = i === n - 1, at = Math.round(s.now()), data = { ['d' + i]: at }; if (!last) { const eh1 = Math.round(ph * EDGE), c = T.board.flat({}), e = document.createElement('canvas'); e.width = z.w; e.height = eh1; e.getContext('2d').drawImage(c, 0, win.h - eh1, z.w, eh1, 0, 0, z.w, eh1); data['e' + i] = await putBlob(app.room.id, e.toDataURL('image/png'), '接力露出來的邊'); } else data.done = { by: pid(), at };
    await s.save(id, { data, ...(last ? { state: 'done' } : {}) }, { force: true }); if (last) await s.sync().catch(() => {}); if (D.v.alive) D.v.close(); then?.(last);
  });
  return desk(app, id, { win, kind: 'fold', plain: true, inside: true, sharing: false, name: () => '第' + HAN[i] + '段', sub: () => (i ? '接著上面露出來的邊畫' : n > 1 ? '畫到最底下，讓下一個人接' : null), done: (D) => tb('摺起來', fold(D)), ready: (D) => { D.T.ink.floor = (s.get(id)?.data['c' + i]?.at || 0) - s.get(id).made - 1; },
    under: () => { const e = partsOf(s.get(id))[i - 1]?.edge, im = h('img.draw-edge', { alt: '上一段露出來的邊' }); im.style.height = (eh / win.h) * 100 + '%'; if (e) blobURL(e).then((u) => { im.src = u; }, () => {}); return h('div.draw-crease', { class: !i && 'none', style: { '--at': (eh / win.h) * 100 + '%' } }, i ? im : null); },
    live: (D) => { const it = s.get(id), c = it?.data['c' + i]; if (c && c.p !== pid() && !D.lock) { D.lock = D.note = { message: app.room.nameOf(c.p) + '接手畫這一段了' }; } } });
}

/** 摺著的紙：看畫到第幾段、換誰 */
export function relay(app, id, { show, finish }) {
  const { store: s, stage } = app; if (s.get(id)?.state === 'done') return unfold(app, id, { show, finish });
  return app.page((v) => {
    v.el.classList.add('draw-relay'); const it0 = s.get(id); v.title(it0.title || '接力');
    const take = (i) => app.run(async () => { const c = s.get(id).data['c' + i]; if (c?.p !== pid()) await s.save(id, { data: { ['c' + i]: { p: pid(), at: Math.round(s.now()) } } }, { force: !!c }); part(app, id, i, (last) => { if (last) { settle(app, id); if (v.alive) v.close(); unfold(app, id, { show, finish }); } }); });
    v.draw(() => {
      const it = s.get(id); if (!it) return waiting(); const z = sizeOf(it.data), ps = partsOf(it), k = ps.findIndex((p) => !p.done), p = ps[k], prev = ps[k - 1], me = pid(), many = app.room.others.length > 0; let say = '', act = null;
      if (p) {
        const said = '第' + HAN[k] + '段', idle = p.by && s.now() - p.at > 40 * 6e4; if (p.by === me) { say = said + '還沒畫完。'; act = btn('繼續畫', take(k), { kind: 'main', block: true }); }
        else if (p.by && !idle) say = app.room.nameOf(p.by) + '正在畫' + said + '。'; else if (prev && prev.by === me && many) say = '你剛畫完，換' + (app.room.direct ? app.room.nameOf(app.room.others[0].id) : '別人') + '接' + said + '。'; else { say = p.by ? app.room.nameOf(p.by) + '拿著' + said + '很久了，可以換你畫。' : k ? '換你接' + said + '，只看得到上面露出來的邊。' : '從最上面開始。'; act = btn(k ? '接著畫' : '開始畫', take(k), { kind: 'main', block: true }); }
      }
      v.foot(act || btn('叫大家來接', () => app.share(it, it.title || '接力畫').catch((e) => stage.fail(e)), { icon: 'send', block: true }));
      const w = Math.min(280, (v.el.offsetHeight || 800) * .52 * z.w / z.h), ph = w * z.h / z.w / ps.length, up = ph * (COS - 1), deep = -ph * SIN;   // 摺線要接得起來：每一段往上收一點，前後錯開
      return [h('div.draw-accordion', { key: 'a', style: { '--w': w + 'px', '--up': up + 'px' } }, ps.map((x) => h('div.pan', { key: x.i, class: [x.done && 'back', x.i === k && 'now', x.i % 2 && 'odd'], style: { height: ph + 'px', '--z': (x.i % 2 ? deep : 0) + 'px', backgroundImage: url(paperOf(it.data)) } }, x.done ? h('span.who', avatar(app.room.person(x.by), 30), h('b', { 'data-no-hans': '' }, app.room.nameOf(x.by))) : x.i === k ? h('span.who', x.by ? [avatar(app.room.person(x.by), 30), h('b', { 'data-no-hans': '' }, app.room.nameOf(x.by))] : h('b', '第' + HAN[x.i] + '段')) : null))), h('p.draw-say', { key: 'say', role: 'status' }, say)];
    });
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '題目', run: async () => { const t = await stage.ask({ title: '題目', value: s.get(id)?.title, max: 40, allowEmpty: true }); if (t != null) { v.title(t || '接力'); s.save(id, { title: t }).catch((x) => stage.fail(x)); } } }, { icon: 'send', label: '發到聊天', run: () => app.share(s.get(id), s.get(id).title || '接力畫').catch((x) => stage.fail(x)) }, (it0.author === pid() || app.lead) && { icon: 'trash', label: '丟掉這張畫', bad: true, run: () => toss(app, id, v) }].filter(Boolean))));
    v.on(s.on(() => { const it = s.get(id); if (!v.alive || stage.top !== v) return; if (!it && s.loaded === true) { app.toast('這張畫被丟掉了'); v.close(); } else if (it?.state === 'done') { v.close(); unfold(app, id, { show, finish }); } }));
    v.onShow(() => { const it = s.get(id); if (it?.state === 'done') queueMicrotask(() => { if (v.alive) { v.close(); if (!unfolded(id)) unfold(app, id, { show, finish }); } }); });
  });
}

/** 攤開：一段一段翻下來 */
export function unfold(app, id, { show, finish }) {
  const s = app.store;
  return app.push((v) => {
    const it = s.get(id), z = sizeOf(it.data), ps = partsOf(it); let c = null, open = 0; v.title(it.title || '接力'); v.el.classList.add('draw-relay', 'open'); const pans = ps.map((p) => h('canvas.leaf', { key: p.i, 'aria-hidden': 'true' }));
    v.draw(() => [h('div.draw-unfold', { key: 'u', role: 'img', 'aria-label': '攤開的畫', style: { '--w': Math.min((v.el.offsetWidth || 390) - 56, (v.el.offsetHeight || 800) * .62 * z.w / z.h) + 'px' } }, ps.map((p, i) => h('div.pan', { key: i, class: c && open > i && 'on', style: { aspectRatio: z.w + ' / ' + z.h / ps.length } }, pans[i], h('span.by', { 'data-no-hans': '' }, app.room.nameOf(p.by))))), c ? null : h('p.draw-say', { key: 'w' }, '正在攤開…')]);
    v.foot(btn('掛起來', () => finish(id, () => { if (v.alive) v.close(); }), { kind: 'main', block: true }));
    queueMicrotask(async () => { try { if (s.list('fold', { parent: id }).some((r) => r.sealed)) await s.sync().catch(() => {}); c = await whole(app, id, { seals: false }); if (!v.alive) return; const ph = c.height / ps.length; pans.forEach((p, i) => { p.width = c.width; p.height = Math.round(ph); p.getContext('2d').drawImage(c, 0, i * ph, c.width, ph, 0, 0, c.width, p.height); }); mark(id); if (still()) { open = ps.length; v.redraw(); return; } for (open = 1; open <= ps.length && v.alive; open++) { v.redraw(); await new Promise((r) => setTimeout(r, 520)); } } catch (e) { app.stage.fail(e); } });
    v.right(iconBtn('x', '先不掛', () => { v.close(); if (it.data.frame) show(id); }));
  });
}
