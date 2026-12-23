// 共同漫畫：一疊頁。每一頁就是畫板的一張紙（誰都能同時畫），下面寫這一頁的分鏡；讀的時候一頁一頁翻。
import { h, btn, area, field } from '../social/kit.mjs';
import { parts, drawn, picView, side, mayLead, authors } from './cowrite-kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { linkItems, dropItem } from './cowrite-story.mjs';
import { start, framePick } from './draw.mjs';
import { openDesk } from './draw-desk.mjs';
import { COMIC } from './draw-model.mjs';

export function openComic(app, id) {
  const W = () => app.store.get(id), pages = () => parts(app, id);
  app.page((v) => {
    const art = drawn(app, v), fail = oops(app, () => v.redraw()), can = () => !locked(app);
    v.right(app.more(() => { const w = W(), lead = mayLead(app, w), n = pages().length; return [{ icon: 'download', label: '匯出', disabled: !n, run: () => import('./cowrite-out.mjs').then((m) => m.exportComic(app, art, w, pages())) }, can() && { icon: 'edit', label: '改名', run: async () => { const t = await app.stage.ask({ title: '作品名稱', value: w.title, max: 40, allowEmpty: false }); if (t) app.store.save(id, { title: t }).catch(fail); } },
      can() && { icon: 'arrow-left-right', label: w.data.dir === 'rtl' ? '改成往左翻' : '改成往右翻', run: app.run(() => app.store.save(id, { data: { dir: w.data.dir === 'rtl' ? null : 'rtl' } })) }, ...linkItems(app, w), lead && dropItem(app, w, n ? '裡面的 ' + n + ' 頁會一起刪掉。' : '')]; }, { share: W }));
    const add = () => { let frame = 'big'; const l = app.stage.sheet({ title: '第 ' + (pages().length + 1) + ' 頁', body: () => framePick(frame, (x) => { frame = x; l.redraw(); }), foot: () => btn('開始畫', app.run(async () => { l.close(); const d = await side(app, 'draw'), pos = app.store.after(pages()), c = await start(d, { size: ['comic', '', ...COMIC], frame, work: id, title: (W().title || '漫畫') + ' ' + (pages().length + 1) }); if (c) await app.store.add('part', { parent: id, data: { canvas: c }, pos }).catch(fail); }), { kind: 'main', block: true }) }); };
    const draw = app.run(async (p) => { const d = await side(app, 'draw'); if (d.store.get(p.data.canvas)) openDesk(d, p.data.canvas); else app.toast('這一頁的畫已經不在了'); });
    const edit = (p) => {
      let body = p.body; const all = pages(), i = all.findIndex((x) => x.id === p.id), to = (a, b) => app.run(async () => { l.close(); await app.store.save(p.id, { pos: app.store.between(a, b) }).catch(fail); });
      const l = app.stage.sheet({ title: '第 ' + (i + 1) + ' 頁', body: () => [field('分鏡', area({ value: body, max: 2000, rows: 4, placeholder: '每一格要發生什麼', oninput: (t) => { body = t; } }), { key: 'b' }), h('div.cw-move', { key: 'm' }, btn('往前移', to(all[i - 2], all[i - 1]), { disabled: !i, small: true }), btn('往後移', to(all[i + 1], all[i + 2]), { disabled: i === all.length - 1, small: true }), (p.author === app.me || app.lead) && btn('刪除這頁', app.run(async () => {
        if (!(await app.stage.confirm({ title: '刪除第 ' + (i + 1) + ' 頁？', text: '這一頁畫的也會一起刪掉。', ok: '刪除', danger: true }))) return; l.close(); const d = await side(app, 'draw'); await app.store.drop(p.id); const gone = await d.store.drop(p.data.canvas).then(() => true, () => false);
        app.toast('已刪除', { action: { label: '復原', run: app.run(async () => { if (gone) await d.store.restore(p.data.canvas); await app.store.restore(p.id); }) } }); }), { small: true, kind: 'bad' }))],
      foot: () => btn('儲存', app.run(async () => { if (body.trim() !== p.body) await app.store.save(p.id, { body: body.trim() }).catch((e) => { fail(e); throw e; }); l.close(); }), { kind: 'main', block: true }) });
    };
    v.draw(() => {
      const w = W(); if (!w) { v.foot(null); return h('p.so-wait', '這部漫畫已經刪掉了'); } const l = pages(), ok = can(), who = authors(app, w); v.title(w.title || '未命名', { sub: who.slice(0, 3).map((p) => (p === app.me ? '我' : app.room.nameOf(p))).join('、') + (l.length ? '・' + l.length + ' 頁' : '') });
      v.foot(l.length > 0 && btn('從頭讀', () => read(app, id, art), { icon: 'book-open' }), ok && l.length < 200 && btn('加一頁', add, { kind: 'main', icon: 'plus' }));
      if (!l.length) return [lockBar(app), h('p.cw-hush', { key: 'hush' }, '加一頁，選分格就能開始')];
      return [lockBar(app), h('div.cw-pages', { key: 'pages', class: w.data.dir === 'rtl' && 'rtl' }, l.map((p, i) => h('div', { key: p.id }, h('button.pg', { onclick: () => (ok ? draw(p) : read(app, id, art, i)), 'aria-label': '第 ' + (i + 1) + ' 頁' }, picView(art, { c: p.data.canvas })),
        h(ok ? 'button.cap' : 'div.cap', { onclick: ok ? () => edit(p) : undefined, 'aria-label': ok ? '第 ' + (i + 1) + ' 頁的分鏡' : undefined }, h('b', String(i + 1)), h('span', { 'data-no-hans': p.body ? '' : undefined, class: !p.body && 'no' }, p.body || (ok ? '寫分鏡' : ''))))))];
    });
  });
}

/** 一頁一頁讀。左右滑，或點兩側 */
export function read(app, id, art, at = 0) {
  app.push((v) => {
    const l = parts(app, id), w = app.store.get(id), rtl = w.data.dir === 'rtl'; let i = at; v.el.classList.add('cw-read');
    const strip = h('div.cw-strips', { class: rtl && 'rtl', onscroll: () => { const n = Math.round(Math.abs(strip.scrollLeft) / strip.clientWidth); if (n !== i) { i = n; put(); } } }), box = l.map((p, n) => h('div', { 'aria-label': '第 ' + (n + 1) + ' 頁' })); strip.append(...box); const done = new Set();
    const put = () => { v.title(w.title || '未命名', { sub: i + 1 + '／' + l.length }); for (const n of [i, i + 1, i - 1]) if (box[n] && !done.has(n)) { done.add(n); box[n].replaceChildren(picView(art, { c: l[n].data.canvas }, true)); } };
    const go = (d) => strip.scrollTo({ left: (rtl ? -1 : 1) * Math.max(0, Math.min(l.length - 1, i + d)) * strip.clientWidth, behavior: 'smooth' });
    strip.addEventListener('click', (e) => { const r = strip.getBoundingClientRect(), k = (e.clientX - r.left) / r.width; if (k < .33) go(rtl ? 1 : -1); else if (k > .67) go(rtl ? -1 : 1); }); const key = (e) => { if (app.stage.top !== v) return; if (e.key === 'ArrowRight') go(rtl ? -1 : 1); if (e.key === 'ArrowLeft') go(rtl ? 1 : -1); }; addEventListener('keydown', key); v.on(() => removeEventListener('keydown', key));
    v.body.replaceChildren(strip); put(); requestAnimationFrame(() => { strip.scrollLeft = (rtl ? -1 : 1) * at * strip.clientWidth; });
  });
}
