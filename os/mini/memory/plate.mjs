// 一件記憶自己的那一頁：照片、說明牌、經過、大家的章。也在這裡看不同的說法、以前的版本、存成圖片。
import { h, btn, iconBtn, pic, empty, waiting, broken, time } from '../../social/kit.mjs';
import { blobURL, save } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { marks, myMark } from '../store.mjs';
import { chop, diff, frozen, called, join, awaits, say, wide, onWide, fitted } from '../keep.mjs';
import { Wall, when, week } from './data.mjs';
import { openEdit } from './edit.mjs';

/** 點頭。最後一個人點完，就掛上牆了 */
export async function agree(app, x) {
  await app.store.mark(x.id, 'agree', true); const w = new Wall(app), now = app.store.get(x.id);
  app.toast(now && w.state(now) === 'kept' ? '掛到牆上了' : '蓋好章了，' + awaits(w.missing(now || x).map((id) => called(app, id))));
}
export async function dropIt(app, x) { await app.store.drop(x.id); app.toast('拿下來了', { action: { label: '復原', run: () => app.store.restore(x.id).catch((e) => app.stage.fail(e)) } }); }

const facts = (rows) => h('dl.mem-facts', rows.filter(([, t]) => t && t.length !== 0).map(([k, t]) => h('div', { key: k }, h('dt', k), h('dd', { 'data-no-hans': '' }, t))));
const words = (list, keep) => list.map(([k, t]) => (k === '=' ? t : k === keep ? h(k === '-' ? 'del' : 'ins', t) : null));

export function openPlate(app, id, o = {}) {
  const w = new Wall(app); let past = null, ver = 0, fresh = null;
  return app.page((v) => {
    v.el.classList.add('mem', 'mem-plate'); v.title('');
    const heart = () => { const x = app.store.get(id); if (!x) return null; const on = !!myMark(x, 'like'); return iconBtn('heart', on ? '收回喜歡' : '喜歡', () => app.store.mark(id, 'like', !on).catch((e) => app.stage.fail(e)), { on, fill: on }); };
    const more = iconBtn('more', '更多', (e) => { const x = app.store.get(id); if (x) app.stage.menu(e.currentTarget, [
      !frozen(app) && w.mayEdit(x) && { icon: 'pencil', label: '改一下', sub: '改過之後，大家要重新點頭', run: () => openEdit(app, x) },
      x.ver > 1 && { icon: 'history', label: '以前的說法', run: () => openPast(app, id) },
      !frozen(app) && w.yes(x).has(app.me) && w.need(x).length > 1 && { icon: 'undo', label: '收回我的章', run: () => app.store.mark(id, 'agree', null).catch((err) => app.stage.fail(err)) },
      { icon: 'download', label: '存成圖片', run: () => openPicture(app, x) }, { icon: 'send', label: '發到聊天', run: () => app.share(x).catch((err) => app.stage.fail(err)) },
      !frozen(app) && w.mayDrop(x) && { icon: 'trash', label: '拿下來', bad: true, run: async () => { v.close(); try { await dropIt(app, x); } catch (err) { app.stage.fail(err); } } }]); });
    v.on(onWide(() => v.redraw()));
    // 有人改過、還沒說定：把前一種說法拿來對照
    const readPast = (x) => { if (ver === x.ver || x.busy) return; ver = x.ver; if (x.ver < 2) { past = []; return; } app.store.past(id).then((r) => { past = r; if (v.alive) v.redraw(); }, () => { ver = 0; }); };
    v.draw(() => {
      const x = app.store.get(id); v.right(heart(), more);
      if (!x) { v.foot(); return empty({ icon: 'image', title: '這一件已經拿下來了', action: { label: '回到牆上', onclick: () => v.close(), kind: 'ghost' } }); }
      const st = w.state(x), ps = x.data.photos || [], me = app.me, ask = st === 'mine', kept = st === 'kept', y = w.yes(x); if (!kept) readPast(x);
      const old = !kept && past?.find((p) => p.editor !== x.editor && (p.body !== x.body || p.title !== x.title)), short = !wide() && ps.length && (ps[0].h || 1) / (ps[0].w || 1) > .62 && /^[\u3400-\u9fff]{2,9}$/.test(x.title);   // 直排：字少、都是漢字，照片也夠高
      const can = !frozen(app) && w.mayEdit(x);
      v.foot(!can ? null : ask ? [btn('不太一樣', () => openEdit(app, x, { differ: true })), btn('我也記得', app.run(async () => { fresh = me; await agree(app, x); }), { kind: 'main' })]
        : kept ? null : [btn('提醒一聲', app.run(() => app.share(x, '等你點頭：' + x.title)), { icon: 'bell' })]);
      const all = kept ? w.kept() : [], at = all.findIndex((q) => q.id === id), older = all[at + 1], newer = all[at - 1];
      // 直排自己一個字一格：各家字型的直排字距差太多，有的會疊在一起
      const title = h('h2.mem-title', { class: short && 'up', 'data-no-hans': '', 'aria-label': short ? x.title : undefined }, short ? [...x.title].map((c, i) => h('span', { key: i, 'aria-hidden': 'true' }, c)) : x.title); v.el.setAttribute('aria-label', x.title);
      return h('div.mem-page', { key: x.id, class: !ps.length && 'words' },
        ps.length ? h('div.mem-frame', { key: 'frame', class: short && 'up' }, h('span.mem-mat', pic(() => blobURL(ps[0].id), { key: ps[0].id, ratio: (ps[0].w || 4) / (ps[0].h || 3), alt: x.title + '的照片', onclick: () => look(app, x, 0) })), short && title, ps.length > 1 && h('div.rest', ps.slice(1).map((p, i) => pic(() => blobURL(p.id), { key: p.id, ratio: 1, alt: '第 ' + (i + 2) + ' 張照片', onclick: () => look(app, x, i + 1) })))) : null,
        h('div.mem-text', { key: 'text' }, !short && title,
          facts([['時間', when(x.data) && [h('span', when(x.data)), week(x.data) && h('span', week(x.data))]], ['地點', x.data.place], ['在場', app.room.direct ? '' : join((x.data.who || []).map((i) => called(app, i)))], ['心情', x.data.mood], ['喜歡', join(marks(x, 'like').map((m) => called(app, m.p)))]]),
          old ? versus(app, x, old, { mine: ask && old.editor === me, run: (fn) => app.run(fn) }) : x.data.two ? h('div.mem-two', { key: 'two' }, [[x.data.two.of, x.body], [x.data.two.by, x.data.two.body]].map(([who, t], i) => h('section', { key: i }, h('h3', say`${called(app, who)}記得的`), h('p.mem-body', { 'data-no-hans': '' }, t)))) : x.body ? h('p.mem-body', { key: 'body', 'data-no-hans': '' }, x.body) : null,
          h('div.mem-sign', { key: 'sign' }, h('div.row', w.need(x).map((i) => h('span', { key: i }, chop({ id: i, name: app.room.nameOf(i) }, { size: 40, on: y.has(i), fresh: fresh === i }), h('small.so-clip', { 'data-no-hans': '' }, called(app, i))))), h('p', kept ? time.fullDate(w.keptAt(x)) + '掛上牆' : ask ? '等你點頭' : awaits(w.missing(x).map((i) => called(app, i))))),
          kept && (older || newer) ? h('nav.mem-nav', { key: 'nav' }, [['上一件', older], ['下一件', newer]].map(([t, q], i) => q ? h('button', { key: i, class: i ? 'r' : 'l', onclick: () => { v.close(); openPlate(app, q.id); } }, h('small', t), h('b.so-clip', { 'data-no-hans': '' }, q.title)) : h('span', { key: i }))) : null));
    });
    if (o.differ) queueMicrotask(() => { const x = app.store.get(id); if (x) openEdit(app, x, { differ: true }); });
  });
}
const look = (app, x, i) => app.stage.viewer(x.data.photos.map((p) => ({ src: () => blobURL(p.id), text: x.title })), i, { actions: [{ icon: 'download', label: '存這張照片', run: async (m) => { try { await save(await (await fetch(await m.src())).blob(), x.title + '.jpg', 'image/jpeg'); } catch (e) { app.stage.fail(e); } } }] });

/** 兩種說法並排：刪掉的劃線、加上的底下一條線 */
function versus(app, x, old, { mine, run }) {
  const d = diff(old.body, x.body), t = old.title !== x.title ? diff(old.title, x.title) : null;
  const part = (who, keep, title) => h('section', { key: keep }, h('h3', say`${called(app, who)}${keep === '-' ? '原本寫的' : '記得的'}`), title && h('p.t', { 'data-no-hans': '' }, words(title, keep)), h('p.mem-body', { 'data-no-hans': '' }, words(d, keep)));
  return h('div.mem-two', { key: 'versus' }, part(old.editor, '-', t), part(x.editor, '+', t),
    mine && old.body && x.body && !x.data.two && h('div.act', btn('兩種都留著', run(async () => { await app.store.save(x.id, { body: old.body, data: { two: { of: old.editor, by: x.editor, body: x.body } } }); app.toast(say`兩種說法並排放好了，等${called(app, x.editor)}點頭`); }), { kind: 'soft', small: true, icon: 'columns' })));
}

/** 以前的說法：每一版跟前一版差在哪裡 */
function openPast(app, id) {
  app.push((v) => {
    let list = null, bad = null; v.el.classList.add('mem', 'mem-narrow'); v.title('以前的說法');
    const read = () => app.store.past(id).then((r) => { list = r; bad = null; v.redraw(); }, (e) => { bad = e; v.redraw(); }); read();
    v.draw(() => {
      const x = app.store.get(id); if (!x) return null; if (!list) return bad ? broken(bad, read) : waiting();
      const all = [{ ver: x.ver, title: x.title, body: x.body, data: x.data, editor: x.editor, at: x.changed }, ...list];
      return h('ol.mem-past', all.map((p, i) => { const before = all[i + 1], d = before ? diff(before.body, p.body) : [['=', p.body]];
        return h('li', { key: p.ver }, h('header', h('b', called(app, p.editor || x.author)), h('span', time.ago(p.at)), i > 0 && !frozen(app) && Wall.prototype.mayEdit.call({ app }, x) && btn('改回這一版', app.run(async () => { const gone = Object.fromEntries(Object.keys(x.data).filter((k) => k !== 'who' && !(k in p.data)).map((k) => [k, null])); await app.store.save(id, { title: p.title, body: p.body, data: { ...gone, ...p.data, who: x.data.who } }); v.close(); app.toast('改回來了，大家要重新點頭'); }), { small: true, kind: 'text' })),
          h('p.t', { 'data-no-hans': '' }, p.title, h('small', when(p.data))), h('p.mem-body', { 'data-no-hans': '' }, d.map(([k, t]) => (k === '=' ? t : h(k === '-' ? 'del' : 'ins', t))))); }));
    });
  });
}

// ---------- 存成圖片 ----------
/** 一張展覽明信片：照片、標題、那天、大家的章 */
export function openPicture(app, x) {
  const w = new Wall(app), p = x.data.photos?.[0], y = w.yes(x), r = p ? Math.max(.8, Math.min(1.7, (p.w || 4) / (p.h || 3))) : 0;
  const card = h('div.mem-card', { class: !p && 'plain' }, p && h('img', { src: '', style: { aspectRatio: String(r) }, ref: (el) => { blobURL(p.id).then((u) => { el.src = u; }, () => el.remove()); } }),
    h('div.in', h('h2', { 'data-no-hans': '' }, x.title), h('p.d', { 'data-no-hans': '' }, [when(x.data), x.data.place].filter(Boolean).map((t) => h('span', t))), x.body && h('p.b', { class: p && 'cut', 'data-no-hans': '' }, x.body),
      h('footer', h('span', { 'data-no-hans': '' }, app.room.direct ? join(w.need(x).map((i) => app.room.nameOf(i))) : app.room.title), h('span.c', w.need(x).slice(0, 8).map((i) => chop({ id: i, name: app.room.nameOf(i) }, { size: 30, on: y.has(i) }))))));
  const l = app.stage.sheet({ title: '存成圖片', body: fitted(card), foot: btn('儲存', app.run(async () => { const im = card.querySelector('img'); if (im) await im.decode?.().catch(() => {}); await save(await snap(card, { scale: 3 }), x.title + '.png', 'image/png'); l.close(); }), { kind: 'main', icon: 'download' }) });
}
