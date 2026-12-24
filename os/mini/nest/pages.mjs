// 房間的幾頁：看房間、所有房間、搬進新房間、以前的樣子、拍下來。佈置的那一頁在 edit.mjs。
import { h, icon, btn, iconBtn, textBtn, row, list, field, input, area, segmented, chips, empty, waiting, broken, avatar, name, time } from '../../social/kit.mjs';
import { prefs, rpc, uuid } from '../../social/net.mjs';
import { blobURL, shrink, save } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { Frame, thumb, cut, colours, mood, lightNow } from './frame.mjs';
import { GOODS, CATS } from './goods.mjs';
import { things, boxOf } from './scene.mjs';
import { THEMES, furnish } from './themes.mjs';
import { HOURS } from './shell.mjs';
import { LIVE } from './link.mjs';
import { whole } from './acts.mjs';
import { delta, said, news } from './tell.mjs';
import { tread, sweep, prints, here, tags, notesOf, stepsOf, quiet } from './visit.mjs';
import { shoot } from './snap.mjs';
import { editPage } from './edit.mjs';
import { keep } from '../merge.mjs';
import { same } from '../merge.mjs';

export const MAX = 12;
export const roomsOf = (app) => app.store.list('room').sort((a, b) => a.made - b.made);
const who = (app, pid) => (pid === app.me ? '我' : app.room.nameOf(pid));

// ---------- 看房間 ----------
export function roomPage(app, id, at) {
  prefs.set('nest:last:' + app.room.id, id);
  return app.page((v) => {
    const s = app.store, get = () => s.get(id); let sel = at || null, all = false; v.el.classList.add('nest-v');
    const room = () => { const x = get(); return x && whole(x.data); }, object = () => { const r = sel && room(), o = r?.['o:' + sel]; return o && GOODS.has(o.k) ? { id: sel, ...o } : null; };
    const line = h('i.nest-lead', { 'aria-hidden': 'true', keep: true, hidden: true });
    const frame = new Frame(app, v, { room, label: '房間的樣子，下面有家具表', more: () => ({ steps: prints(app, id), tags: tags(app, id) }), tap: (o) => { sel = o === sel ? null : o; v.redraw(); }, onzoom: (k) => { frame.el.classList.toggle('zoomed', k > 1); lead(); }, after: () => lead(), minute: () => v.redraw() });
    /** 從東西身上拉一條細線到下面的圖說 */
    function lead() { const o = object(), box = frame.el.getBoundingClientRect(); if (!o || !box.width) { line.hidden = true; return; } const b = boxOf(o), [x, y] = frame.plate.spot((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), px = x - box.left, py = y - box.top, ok = px > 2 && px < box.width - 2 && py > 0 && py < box.height; line.hidden = !ok; line.style.setProperty('left', px.toFixed(1) + 'px'); line.style.setProperty('top', py.toFixed(1) + 'px'); }
    const light = (e) => app.stage.menu(e.currentTarget, HOURS.map(([k, label]) => ({ label, sub: k === 'auto' ? '外面天黑，這裡也天黑' : '', on: String(prefs.peek('nest:light', 'auto')) === k, run: () => { prefs.set('nest:light', k); frame.draw(); v.redraw(); } })));

    const cap = () => {
      const x = get(), r = room(), o = object(); if (o) return caption(o, r);
      const near = here(app, id), seen = stepsOf(s, id).filter((y) => y.author !== app.me)[0], fresh = news(app, r);
      return h('div.nest-cap', { key: 'room' }, h('h2', { 'data-no-hans': '' }, x.title || '房間'), h('p.nest-when', mood(r)), x.body && h('p.nest-lede', { 'data-no-hans': '' }, x.body), fresh && h('p.nest-news', fresh), near.length > 0 ? h('p.nest-news', name(near.map((p) => app.room.nameOf(p)).join('、')), '也在這裡。') : seen && h('p.nest-news', name(app.room.nameOf(seen.author)), ' ' + time.ago(seen.data.at) + '來過。'));
    };
    const caption = (o, r) => {
      const it = GOODS.get(o.k), x = it.live && LIVE[it.live], d = x && frame.links.get(it.live), mine = notesOf(s, id).filter((n) => n.data.o === o.id).slice(0, 3), pics = (o.p || []).filter(Boolean);
      return h('div.nest-cap.on', { key: 'o' + o.id }, h('div.nest-cap-h', h('h2', it.name), iconBtn('x', '收起圖說', () => { sel = null; v.redraw(); lead(); })), h('p.nest-when', colours(o)),
        o.w && h('p.nest-lede', { 'data-no-hans': '' }, o.w), h('p.nest-news', x ? x.say(d, app) + '。' : o.b ? [name(who(app, o.b)), ' ' + time.day(o.t * 1000) + '放的。'] : '搬進來的時候就在了。'),
        mine.map((n) => h('p.nest-slip', { key: n.id }, h('span', { 'data-no-hans': '' }, n.body), h('small', name(who(app, n.author)), ' ' + time.ago(n.made)))),
        h('div.nest-acts', x?.app && btn(x.open, () => app.open(x.app), { small: true, kind: 'soft' }), it.lamp && btn(o.l ? '關燈' : '開燈', app.run(() => s.save(id, { data: { ['o:' + o.id]: strip({ ...o, l: o.l ? 0 : 1 }) } })), { small: true, icon: o.l ? 'moon' : 'sun' }), pics.length > 0 && btn('看照片', () => app.stage.viewer(pics.map((p) => ({ src: () => blobURL(p) }))), { small: true, icon: 'image' }), btn('留張字條', () => noteSheet(app, id, o, () => v.redraw()), { small: true, icon: 'sticky-note' })));
    };
    const book = () => { const l = notesOf(s, id), r = room(), show = all ? l : l.slice(0, 12); return h('section.nest-book', { key: 'book' }, h('header', h('h3', '留言簿'), l.length > 0 && h('span', l.length + ' 則')), !l.length && h('p.nest-none', '還沒有人留言。寫一句給下次來的人。'), show.map((n) => noteRow(app, n, r, () => { sel = n.data.o; v.body.scrollTo({ top: 0, behavior: 'smooth' }); v.redraw(); frame.draw(); })), l.length > show.length && h('div.nest-more', textBtn('看更早的 ' + (l.length - show.length) + ' 則', () => { all = true; v.redraw(); }))); };

    v.title('共享空間'); v.right(iconBtn('layers', '所有房間', () => roomsPage(app)), app.more(() => [
      { icon: 'list', label: '家具表', run: () => listSheet(app, room(), (o) => { sel = o; v.body.scrollTop = 0; v.redraw(); frame.draw(); }) }, { icon: 'pencil', label: '名字和介紹', run: () => aboutSheet(app, id) }, { icon: 'history', label: '以前的樣子', run: () => pastPage(app, id) },
      { icon: 'footprints', label: quiet() ? '我來的時候留下腳印' : '我來的時候不留腳印', run: async () => { const q = !quiet(); prefs.set('nest:quiet', q); if (q) await sweep(app, id).catch(() => {}); else tread(app, id); app.toast(q ? '之後來不會留下腳印' : '對方看得到你來過'); } },
      (get()?.author === app.me || app.lead) && { icon: 'trash', label: '收掉這間房間', bad: true, run: app.run(async () => { const t = get()?.title; await s.drop(id); app.toast('收掉了「' + t + '」', { action: { label: '復原', run: app.run(() => s.restore(id)) } }); roomsPage(app, true); v.close(); }) }]));
    v.foot(btn('留句話', () => noteSheet(app, id, object(), () => v.redraw()), { icon: 'message' }), btn('佈置', () => editPage(app, id, object()?.id), { kind: 'main', icon: 'sofa' }));
    v.draw(() => {
      if (!get()) return empty({ icon: 'sofa', title: '這間房間收掉了', text: '可以回去看其他房間。', action: { label: '看所有房間', onclick: () => { roomsPage(app, true); v.close(); } } });
      requestAnimationFrame(lead);
      return h('div.nest-room', h('div.nest-fig', { key: 'fig' }, frame.el, line, h('div.nest-tools', { key: 'tools' }, iconBtn(lightNow() < 6 || lightNow() > 18.5 ? 'moon' : 'sun', '光線', light), iconBtn('camera', '拍下來', () => photoPage(app, id, frame.links.all())))), h('div.nest-text', { key: 'text' }, cap(), book()));
    });
    v.on(s.on(() => frame.draw())); v.onShow(() => { frame.draw(); }); frame.draw();
    // 看了三秒才算來過；還在看就每四分鐘更新一次
    let t = setTimeout(function again() { if (!v.alive) return; if (!document.hidden && get()) tread(app, id); t = setTimeout(again, 240e3); }, 3000); v.on(() => clearTimeout(t));
    if (sel) { v.redraw(); }
  });
}
const strip = ({ id, ...o }) => { if (!o.l) delete o.l; return o; };
function noteRow(app, n, r, go) {
  const o = n.data.o && r?.['o:' + n.data.o], mine = n.author === app.me, liked = myMark(n, 'like') != null, k = marks(n, 'like').length;
  return h('article.nest-note', { key: n.id }, avatar(app.room.person(n.author), 32), h('div', h('p', { 'data-no-hans': '' }, n.body), h('small', name(who(app, n.author)), h('span', time.ago(n.made)), o && GOODS.has(o.k) && h('button', { onclick: go }, '夾在' + GOODS.get(o.k).name + '上'))),
    mine ? iconBtn('trash', '收回這則留言', app.run(async () => { await app.store.drop(n.id); app.toast('留言收回了', { action: { label: '復原', run: app.run(() => app.store.restore(n.id)) } }); }), { key: 'del' }) : h('button.nest-like', { key: 'like', 'aria-pressed': liked, 'aria-label': liked ? '取消喜歡' : '喜歡這則留言', onclick: app.run(() => app.store.mark(n.id, 'like', liked ? null : 1)) }, icon('heart', liked ? 'fill' : 18), k > 0 && h('i', String(k))));
}
/** 寫字條。o 有給就是夾在那件家具上 */
export function noteSheet(app, id, o, done) {
  const key = 'draft:nest:' + id.slice(0, 13); let text = prefs.peek(key, ''), on = o; const s = app.store;
  const l = app.stage.sheet({ title: on ? '在' + GOODS.get(on.k).name + '上留張字條' : '留句話', focus: true, body: () => [
    h('div.nest-card', area({ id: 'nest-note', value: text, max: 100, rows: 3, label: '要說的話', placeholder: on ? '下次坐在這裡的人會看到' : '寫給下一個走進來的人', oninput: (t) => { text = t; prefs.set(key, t); l.foot(foot()); } }), h('small', { 'aria-hidden': 'true' }, 100 - text.length + '')),
    on && h('div', { style: { marginTop: '10px' } }, btn('不夾在' + GOODS.get(on.k).name + '上', () => { on = null; l.title('留句話'); l.redraw(); }, { small: true, kind: 'text' }))] });
  const foot = () => btn('留下', app.run(async () => { await s.add('visit', { parent: id, body: text.trim(), data: on ? { k: 'note', o: on.id } : { k: 'note' } }); prefs.set(key, null); l.close(); app.toast('留在房間裡了'); done?.(); }), { kind: 'main', disabled: !text.trim() });
  l.foot(foot());
}
function aboutSheet(app, id) {
  const x = app.store.get(id); let t = x.title, b = x.body;
  const l = app.stage.sheet({ title: '名字和介紹', body: () => [field('房間的名字', input({ id: 'nest-name', value: t, max: 24, oninput: (y) => { t = y; l.foot(foot()); } })), field('一句介紹', area({ id: 'nest-body', value: b, max: 80, rows: 2, placeholder: '例如 週末都在這裡', oninput: (y) => { b = y; } }))] });
  const foot = () => btn('存好', app.run(async () => { if (await keep(app, x, { title: t.trim(), body: b.trim() })) l.close(); }), { kind: 'main', disabled: !t.trim() }); l.foot(foot());
}
/** 家具表：讀屏和鍵盤也能找到每一件；點了就回到畫面上選起來 */
export function listSheet(app, room, pick) {
  const all = things(room), l = app.stage.sheet({ title: '家具表', full: all.length > 7, body: () => (all.length ? CATS.map(([c, label]) => { const g = all.filter((o) => GOODS.get(o.k).cat === c); return g.length > 0 && h('section.nest-inv', { key: c }, h('h3', label), g.map((o) => { const it = GOODS.get(o.k); return h('button.nest-inv-r', { key: o.id, onclick: () => { l.close(); pick(o.id); } }, h('span.nest-inv-i', h('img', { src: cut(o.k, o.c, !!o.l).url, alt: '' })), h('span', h('b', it.name), h('small', colours(o) + (o.w ? '，' + o.w : ''))), h('i', o.b ? [name(who(app, o.b)), ' ' + time.stamp(o.t * 1000)] : '')); })); }) : empty({ icon: 'sofa', title: '還是空的', text: '按佈置，放第一件家具進來。' })) });
}

// ---------- 所有房間：像雜誌的目次 ----------
export function roomsPage(app, replace) {
  return app.push((v) => {
    const s = app.store, urls = new Map(); let busy = 0; v.el.classList.add('nest-v'); v.title('我們的房間', { big: true, sub: '' });
    const later = () => { if (busy || !v.alive) return; const x = roomsOf(app).find((y) => urls.get(y.id)?.ver !== y.ver); if (!x) return; busy = setTimeout(() => { busy = 0; if (!v.alive) return; urls.set(x.id, { ver: x.ver, url: thumb(x.data) }); v.redraw(); later(); }, 30); };
    v.draw(() => {
      const l = roomsOf(app); v.title('我們的房間', { big: true, sub: l.length ? l.length + ' 間' : '' }); later();
      v.foot(btn(l.length >= MAX ? '最多 ' + MAX + ' 間，先收掉一間' : l.length ? '再搬一間' : '挑第一間', () => newPage(app), { kind: 'main', icon: 'plus', disabled: l.length >= MAX }));
      if (!l.length) return empty({ icon: 'sofa', title: '還沒有房間', text: '挑一個房型住進去，再一起慢慢佈置。' });
      return h('div.nest-index', l.map((x, i) => { const r = whole(x.data), n = things(r).length, last = notesOf(s, x.id)[0]; return h('button.nest-entry', { key: x.id, class: i % 2 && 'alt', onclick: () => { roomPage(app, x.id); } }, h('span.nest-entry-p', urls.get(x.id) ? h('img', { src: urls.get(x.id).url, alt: '' }) : null), h('span.nest-entry-x', h('i.so-num', String(i + 1)), h('b', { 'data-no-hans': '' }, x.title), h('small', n ? n + ' 件家具，' + time.day(x.changed) + (x.editor ? who(app, x.editor) : '') + '動過' : '空房間'), last && h('small.q', { 'data-no-hans': '' }, last.body))); }));
    });
    v.on(s.on(() => v.redraw())); v.on(() => clearTimeout(busy));
  }, null, { replace });
}

// ---------- 搬進新房間 ----------
export function newPage(app, first) {
  return app.push((v) => {
    const keys = [...THEMES.keys()], small = new Map(); let k = keys[roomsOf(app).length % keys.length], full = true, title = '', t = 0; v.el.classList.add('nest-v'); v.title(first ? '共享空間' : '新的房間', first ? { sub: app.room.title } : {});
    const fill = () => { if (!v.alive) return; const n = keys.find((x) => !small.has(x)); if (n) { small.set(n, thumb(furnish(n), 12.5)); v.redraw(); t = setTimeout(fill, 20); } }; t = setTimeout(fill, 260); v.on(() => clearTimeout(t)); let mine = false;
    if (first) v.on(app.store.on(() => { const x = roomsOf(app)[0]; if (!x || mine || !v.alive) return; mine = true; roomPage(app, x.id); v.close(); app.toast(app.room.nameOf(x.author) + '先挑好了房間，一起佈置吧'); }));   // 兩個人同時在挑：對方先搬進去，就直接到那一間
    v.draw(() => { const T = THEMES.get(k); return h('div.nest-new', h('div.nest-show', { key: 'show' }, h('img', { key: k + full, src: thumb(furnish(k, full), 12.5), alt: T.name + '的樣子' })),
      h('div.nest-new-x', { key: 'x' }, h('div.nest-cap.flat', h('h2', T.name), h('p.nest-when', T.base.sub)),
        h('div.nest-strip', { role: 'radiogroup', 'aria-label': '房型' }, keys.map((x) => h('button', { key: x, role: 'radio', 'aria-checked': x === k, onclick: () => { k = x; v.redraw(); } }, h('span', small.has(x) && h('img', { src: small.get(x), alt: '' })), h('b', THEMES.get(x).name)))),
        segmented([[true, '家具都擺好'], [false, '空房間自己來']], full, (x) => { full = x; v.redraw(); }, { name: 'nest-full', label: '家具' }),
        field('房間的名字', input({ id: 'nest-new', value: title, max: 24, placeholder: T.name, oninput: (x) => { title = x; } })))); });
    v.foot(btn('住進來', app.run(async () => { mine = true; const p = app.store.add('room', { title: title.trim() || THEMES.get(k).name, data: furnish(k, full) }); await p; roomPage(app, p.id); v.close(); if (!full) editPage(app, p.id); }), { kind: 'main' }));
  });
}

// ---------- 以前的樣子 ----------
export function pastPage(app, id) {
  return app.push((v) => {
    let l = null, error = null, i = 0; const s = app.store; v.el.classList.add('nest-v'); v.title('以前的樣子', { sub: s.get(id)?.title });
    const read = async () => { error = null; try { l = await s.past(id); } catch (e) { error = e; } if (v.alive) v.redraw(); };
    const back = async (x) => { const now = s.get(id), patch = {}; for (const k of new Set([...Object.keys(now.data), ...Object.keys(x.data)])) if (!same(now.data[k], x.data[k])) patch[k] = x.data[k] ?? null; const undo = Object.fromEntries(Object.keys(patch).map((k) => [k, now.data[k] ?? null])); await s.save(id, { data: patch }, { force: true }); v.close(); app.toast('換回' + time.at(x.at) + '的樣子了', { action: { label: '復原', run: app.run(() => s.save(id, { data: undo }, { force: true })) } }); };
    v.draw(() => {
      if (error) return broken(error, read); if (!l) return waiting(); const now = s.get(id); if (!now) return null;
      if (!l.length) return empty({ icon: 'history', title: '還沒有改過', text: '之後每次佈置，前一個樣子都會留在這裡，最多 20 個。' }); const x = l[Math.min(i, l.length - 1)];
      v.foot(btn('換回這個樣子', app.run(() => back(x)), { kind: 'main', icon: 'undo' }));
      return h('div.nest-new', h('div.nest-show', { key: 'show' }, h('img', { key: 'v' + x.ver, src: thumb(x.data, 12.5), alt: time.at(x.at) + '的樣子' })), h('div.nest-new-x', { key: 'x' }, h('p.nest-gap', { key: 'gap' }, said(delta(now.data, x.data)) ? '換回去的話，會' + said(delta(now.data, x.data)) + '。' : '跟現在一樣。'), list(l.map((y, n) => row({ key: 'p' + y.ver, title: time.at(y.at), sub: [name(who(app, y.editor)), '改之前的樣子'], checked: n === i, onclick: () => { i = n; v.redraw(); } })))));
    }); read();
  });
}

// ---------- 拍下來 ----------
export function photoPage(app, id, live) {
  return app.push((v) => {
    const x = app.store.get(id), now = lightNow(); let hour = now, words = true, shot = null, error = null, turn = 0; v.el.classList.add('nest-v'); v.title('拍下來');
    const people = app.room.direct ? '我和' + app.room.title : app.room.title;
    const take = async () => { const n = ++turn; error = null; v.redraw(); try { const p = await shoot(whole(x.data), { hour, live, words, title: x.title, who: people, root: app.stage.root }); if (n !== turn || !v.alive) { URL.revokeObjectURL(p.url); return; } if (shot) URL.revokeObjectURL(shot.url); shot = p; } catch (e) { error = e; } v.redraw(); foot(); };
    const foot = () => v.foot(btn('存下來', app.run(() => save(shot.blob, x.title + '-' + time.dayKey() + '.png', 'image/png')), { icon: 'download', disabled: !shot }), btn('傳到聊天', app.run(async () => { const p = await shrink(shot.url, { side: 1600, bytes: 420000 }); await rpc('send', { p_room: app.host.at, p_kind: 'image', p_body: '', p_meta: { img: p.data, w: p.w, h: p.h }, p_client_id: uuid() }); app.host.chat?.sent?.(); app.toast('傳到聊天了'); v.close(); }), { kind: 'main', icon: 'send', disabled: !shot }));
    v.draw(() => (!x ? empty({ icon: 'sofa', title: '這間房間收掉了' }) : h('div.nest-new', h('div.nest-print', { key: 'print', class: !words && 'sq' }, error ? broken(error, take) : shot ? h('img', { key: shot.url, src: shot.url, alt: x.title + '的照片' }) : waiting('正在沖洗…')),
      h('div.nest-new-x', { key: 'x' }, chips([[now, '現在'], ...HOURS.slice(1).map(([k, label]) => [+k, label])].filter(([k], i, a) => a.findIndex((y) => y[0] === k) === i), hour, (t) => { hour = t; take(); }, { label: '光線' }), segmented([[true, '有名字和日期'], [false, '只有房間']], words, (t) => { words = t; take(); }, { name: 'nest-words', label: '版面' })))));
    v.on(() => { turn++; if (shot) URL.revokeObjectURL(shot.url); }); foot(); if (x) take();
  });
}
