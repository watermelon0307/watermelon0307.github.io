// 書桌：這個聊天室在討論的每一本，和放一本新的上來。
import { h, btn, iconBtn, chips, field, input, select, toggle, row } from '../../social/kit.mjs';
import { pickPhotos, putBlob } from '../../social/media.mjs';
import { KINDS, UNITS, firstUnit, fromWork, kindName, whole, total, place } from './words.mjs';
import { jacket, plan, ribs, extent, cloth, plate, CLOTHS, PLATES } from './book.mjs';
import { openTopic } from './topic.mjs';

let lib = null;
/** 坑單（次元小窩）裝好之後，可以直接從裡面挑；還沒有就不出現這顆按鈕 */
const library = () => (lib ||= import('../../den/lib/works.mjs').then((m) => (m.pickWorks ? m : null), () => null));   // lint-ok：坑單是另一個功能，沒有也要能用
export const frozen = (app) => app.room.direct && app.room.info?.peer?.friend === false;

/** 還在聊天室裡、標過進度的人：[{ p, u }] */
export const readers = (app, t) => app.room.people.map((p) => ({ p, u: app.feed.mark(t, p.id) })).filter((x) => x.u != null);
export const countOf = (view) => (u) => view.units.get(u)?.all || 0;
export const facts = (t) => [kindName(t.data.k) + (total(t) && !whole(t) ? `，全 ${total(t)} ${t.data.unit}` : ''), t.data.by].filter(Boolean);

export function shelf(app) {
  const { store: s, feed: f, seen } = app;
  return app.page((v) => {
    v.on(f.on(() => v.redraw())).on(seenOn(app, () => v.redraw()));
    const add = () => editTopic(app);
    v.title(app.meta.name, { sub: app.room.title }).right(!frozen(app) && iconBtn('plus', '放一本上來', add), app.more());
    v.draw(() => {
      const all = s.list('topic').map((t) => ({ t, view: f.view(t) })).map((x) => ({ ...x, last: Math.max(x.t.made, ...x.view.posts.map((p) => p.made)) })).sort((a, b) => b.last - a.last);
      if (!all.length) return none(app, add);
      return [frozen(app) && h('p.talk-only', '你們現在不是好友，寫過的都還在，只是不能再寫。'), h('div.talk-shelf', { key: 'shelf' }, all.map(({ t, view }) => {
        const who = readers(app, t), { n, open } = extent(t, view, who), pass = f.pass(t), news = seen.all(t, view), mark = f.mark(t);
        return h('button.talk-row', { key: t.id, onclick: () => openTopic(app, t.id) },
          h('span.hd', jacket(t, v.el.clientWidth > 500 ? 88 : 74), h('span.tx', h('b', { 'data-no-hans': '' }, t.title), h('small', facts(t).join('，')),
            h('span.pl', mark == null ? '你還沒翻開' : '你' + place(t, pass)), h('span.st', news ? h('em', news + ' 則新的') : null, view.sealed ? h('span', (news ? '後面還有 ' : '後面有 ') + view.sealed + ' 則沒裁開') : !news && h('span', view.posts.length ? view.posts.length + ' 則' : '還沒有人寫')))),
          h('span.vw', plan({ n, open, pass, count: countOf(view), cl: cloth(t) }), ribs(who, n, { me: app.me })));
      }))];
    });
  });
}
const seenOn = (app, fn) => { const box = app.seen, put = box.put.bind(box); box.subs ||= new Set(); if (!box.wired) { box.wired = true; box.put = (...a) => { put(...a); for (const x of box.subs) x(); }; } box.subs.add(fn); return () => box.subs.delete(fn); };

/** 桌上還沒有書：畫一本還沒裁開的 */
const none = (app, add) => h('div.talk-none', { key: 'none' },
  h('span.pile', plan({ n: 26, pass: 7, count: () => 0, cl: 0 }), h('span.talk-ribs', h('i.me', { style: { left: 7 / 26 * 100 + '%' } }), h('i', { style: { left: 15 / 26 * 100 + '%' } }))),
  h('h2', '看到哪裡，聊到哪裡'), h('p', app.room.direct ? '一部作品是一本書。你們各自標自己看到第幾話，後面的留言會先摺起來，看到了再裁開。' : '一部作品是一本書。每個人標自己看到第幾話，後面的留言會先摺起來，看到了再裁開。'),
  !frozen(app) && btn('放第一本上來', add, { kind: 'main' }));

// ---------- 放一本上來、改書名和封面 ----------
export async function editTopic(app, t = null) {
  const { stage, store: s, feed: f } = app, works = await library(), id = t?.id || crypto.randomUUID();
  const d = t ? { title: t.title, ...t.data } : { title: '', k: 'anime', unit: firstUnit('anime'), n: null, by: '', cl: null, pl: null, c: null }; let at0 = null, shot = null, busy = false, touched = !!t, wrong = '';
  const fake = () => ({ id, title: d.title, data: { ...d, c: shot ? null : d.c, cl: d.cl ?? undefined, pl: d.pl ?? undefined } });
  const set = (o) => { Object.assign(d, o); touched = true; sh.redraw(); }, num = (v, hi) => { const n = parseInt(v, 10); return n > 0 ? Math.min(hi, n) : null; };
  const face = () => { const x = fake(); return shot ? h('span.talk-jk.photo', { key: 'shot', class: 'talk-c' + cloth(x), style: { '--w': '118px' }, 'aria-hidden': 'true' }, h('img', { src: shot.data })) : jacket(x, 118); };
  const turn = () => { const x = fake(), p = (plate(x) + 1) % PLATES; set({ pl: p, cl: p % 2 ? cloth(x) : (cloth(x) + 3) % CLOTHS, c: null }); shot = null; };
  const photo = stage.run(async () => { const [x] = await pickPhotos({ multi: false, side: 720 }); if (x) { shot = x; touched = true; sh.redraw(); } });
  const save = stage.run(async () => {
    if (busy) return; const title = d.title.replace(/\s+/g, ' ').trim(); if (!title) { wrong = '還沒寫書名。'; sh.redraw.now(); sh.body.querySelector('input')?.focus(); return; }
    busy = true;
    try {
      if (shot) { d.c = await putBlob(app.room.id, shot.data, 'cover.jpg'); shot = null; }
      const film = d.k === 'film', x = fake(), data = { k: d.k, unit: film ? '話' : d.unit, n: film ? null : d.n || null, by: d.by.trim() || null, c: d.c || null, cl: cloth(x), pl: plate(x), w: d.w || null };
      if (t) { await s.save(t.id, { title, data }); sh.close(); return; }
      const p = s.add('topic', { title, data: Object.fromEntries(Object.entries(data).filter(([, y]) => y != null)) }, id); await p; if (at0) await f.move(s.get(id), at0);
      sh.close(); openTopic(app, id);
    } finally { busy = false; }
  });
  const sh = stage.sheet({ title: t ? '改這一本' : '放一本上來', full: true, onClose: () => {}, body: () => {
    const film = d.k === 'film';
    return h('div.talk-form', { class: 'k-' + d.k },
      h('div.fc', h('button.jk', { key: 'jk', onclick: turn, 'aria-label': '換一種封面' }, face()), h('div', btn('換封面設計', turn, { small: true, icon: 'palette', key: 'turn' }), btn(shot || d.c ? '換一張圖' : '用圖片當書衣', photo, { small: true, icon: 'image', key: 'photo' }), (shot || d.c) && btn('拿掉圖片', () => { shot = null; set({ c: null }); }, { small: true, kind: 'text', key: 'no' }))),
      works && !t && btn('從我的坑單挑', stage.run(async () => { const [w] = (await works.pickWorks(stage, { one: true })) || []; if (w) { const got = fromWork(w); set({ title: w.title, ...got, w: w.id }); if (+w.progress > 0) at0 = Math.min(Math.round(+w.progress), got.n || 9999); } }), { icon: 'library', block: true, key: 'lib' }),
      field('書名', input({ id: 'talk-title', key: 'title', value: d.title, max: 60, raw: true, placeholder: '作品的名字', oninput: (x) => { wrong = ''; d.title = x; touched = true; sh.redraw(); } }), { key: 'f1', error: wrong }),
      h('div.so-fld', { key: 'f2' }, h('div.lb', h('span', '是哪一種')), chips(KINDS, d.k, (k) => set({ k, unit: firstUnit(k) }), { label: '是哪一種' })),
      !film && field('一共多長', h('div.talk-len', { key: 'len' }, input({ id: 'talk-n', key: 'n', value: d.n || '', mode: 'numeric', max: 4, label: '一共幾' + d.unit, placeholder: '還在連載就空著', oninput: (x) => { d.n = num(x, 9999); touched = true; } }), select(UNITS.map((u) => [u, u]), d.unit, (unit) => set({ unit }), { key: 'u', label: '怎麼數' })), { key: 'f4' }),
      field('作者或製作（可以不填）', input({ id: 'talk-by', key: 'by', value: d.by || '', max: 40, raw: true, oninput: (x) => { d.by = x; touched = true; } }), { key: 'f5' }),
      !t && (film ? row({ key: 'f6', title: '我已經看完了', class: 'flat', end: toggle(!!at0, (x) => { at0 = x ? 1 : null; }, '我已經看完了') })
        : field(`我看到第幾${d.unit}`, input({ id: 'talk-at', key: 'at', value: at0 || '', mode: 'numeric', max: 4, placeholder: '還沒開始就空著', oninput: (x) => { at0 = num(x, d.n || 9999); } }), { key: 'f7' })));
  }, foot: (l) => [btn('取消', () => l.close()), btn(t ? '改好了' : '放上來', save, { kind: 'main' })] });
  return sh.done.then(() => touched);
}

/** 誰看到哪裡 */
export function whoSheet(app, t) {
  const f = app.feed;
  app.stage.sheet({ title: '大家看到哪裡', body: () => {
    const all = app.room.people.map((p) => ({ p, u: f.mark(t, p.id) })).sort((a, b) => (b.u ?? -1) - (a.u ?? -1));
    return h('div.so-list.flat', all.map(({ p, u }) => row({ key: p.id, person: p, size: 40, title: p.me ? '我' : app.room.nameOf(p.id), value: u == null ? '還沒翻開' : place(t, u) })));
  } });
}
