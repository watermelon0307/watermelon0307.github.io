// 好友足跡：一起完成的事排成一條路。別的小程式完成的會自動出現（伺服器的 mini_trail 彙整，見 20270420），自己也可以留一個。
// 沒有地點：不記定位，也不從照片拿位置（照片放上去之前已經重畫過）。
//
// step：title 做了什麼 · body 一句話 · data.day 哪一天 · data.pics 照片 · data.who 群組裡有誰
import { h, svg, css, icon, btn, iconBtn, area, input, chips, avatars, empty, waiting, broken, time, name } from '../social/kit.mjs';
import { rpc, watch, cache } from '../social/net.mjs';
import { pickPeople, locked, lockBar, oops } from './parts.mjs';
import { APPS } from './apps.mjs';
import { Shots, shotRow, photo, look, who, dots } from './memory-kit.mjs';
await css(import.meta.url, './trail.css');

export const TYPE = { play: '一起玩', watch: '看完', read: '讀完', trip: '旅行', meet: '見面', wish: '願望', make: '作品', keep: '記憶', letter: '信', step: '自己寫的' };
const TZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei';

export default { open(app, item) { road(app); const id = item?.id || item; if (app.store.get(id)) setTimeout(() => step(app, id), 40); } };

function road(app) {
  const mem = cache('trail.' + app.room.id); let data = mem.get(), type = null, month = null, error = null, turn = 0, old = !!data;
  app.push((v) => {
    const read = async () => { const me = ++turn; try { const r = await rpc('mini_trail', { p_room: app.room.id, p_before: null, p_type: type, p_month: month, p_tz: TZ(), p_limit: 40 }); if (me !== turn || !v.alive) return; data = r; error = null; old = false; if (!type && !month) mem.set(r); } catch (e) { if (me === turn) error = e; } v.redraw(); };
    const more = app.run(async () => { const me = turn, r = await rpc('mini_trail', { p_room: app.room.id, p_before: data.next, p_type: type, p_month: month, p_tz: TZ(), p_limit: 40 }); if (me !== turn) return; data = { ...data, items: [...data.items, ...r.items], next: r.next }; v.redraw(); });
    let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(read, 250); };
    v.on(watch('mini', read).stop); v.on(app.store.on(soon)); v.on(() => clearTimeout(t)); v.onShow(read); read();
    const by = async () => { const all = data?.months || [], id = await app.stage.choose({ title: '依月份', value: month || '', items: [{ id: 'all', title: '全部', end: month ? null : icon('check', 'mark') }, ...all.slice(0, 60).map((m) => ({ id: m.m, title: +m.m.slice(0, 4) + ' 年 ' + +m.m.slice(5) + ' 月', end: m.m === month ? icon('check', 'mark') : h('span.so-row-v', String(m.n)) }))] }); if (!id) return; month = id === 'all' ? null : id; read(); };
    const go = (x) => (x.app === 'trail' ? step(app, x.id, x) : APPS[x.app] ? app.open(x.app, x.id) : null);
    const stop = (x) => { const pics = (x.pics || []).slice(0, 3), can = x.app === 'trail' || !!APPS[x.app]; return h((can ? 'button' : 'div') + '.tr-stop', { key: x.id, onclick: can ? () => go(x) : null }, h('i.dot', { 'aria-hidden': 'true' }), h('span.d', h('b.mk-num', dots(x.day, true)), x.type !== 'step' && h('small', TYPE[x.type] || '')), h('b.t', { 'data-no-hans': '' }, x.title || TYPE[x.type]),
      x.note && h('p', { 'data-no-hans': '' }, x.note), pics.length > 0 && h('span.p', { class: 'n' + pics.length }, pics.map((id) => photo(id))), !app.room.direct && x.who?.length > 1 && avatars(x.who.map((id) => app.room.person(id)), 24, 6)); };
    const bend = (k, to) => h('div.tr-bend', { key: 'b' + k, class: to, 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 100 56', preserveAspectRatio: 'none', 'data-so': '' }, svg('path', { d: 'M0 0C0 40 100 16 100 56' })));
    v.right(iconBtn('calendar', '依月份', by), app.more());
    v.draw(() => {
      v.title('好友足跡', { sub: error && data ? '離線' : app.room.title });
      if (!data) { v.foot(); return error ? broken(error, read) : waiting(); }
      const off = locked(app), items = data.items, bare = !type && !month, one = app.room.direct; v.foot(!off && btn(data.total || !bare ? '留一個腳印' : '留下第一個', () => write(app).then((id) => id && read()), { kind: 'main', icon: 'footprints' }));
      const out = []; let side = 'l', run = 0, last = '';
      items.forEach((x, i) => { const m = x.day.slice(0, 7), fresh = m !== last; if (i && (run >= 2 || fresh && run >= 1)) { side = side === 'l' ? 'r' : 'l'; out.push(bend(x.id, side)); run = 0; } if (fresh) out.push(h('h3.tr-month', { key: 'm' + m, class: side }, h('b.mk-num', String(+m.slice(5))), ' 月', h('small.mk-num', m.slice(0, 4)))); last = m; run++; out.push(h('div.tr-lane', { key: 'l' + x.id, class: side }, stop(x))); });
      const from = data.start?.at, days = from ? Math.max(1, 1 - time.dayGap(from)) : 0;
      return [lockBar(app), bare && h('header.tr-top', { key: 'top' }, data.total ? [h('b.mk-num', String(data.total)), h('span', '個腳印', from && h('small', one ? '成為好友 ' : '一起 ', h('i.mk-num', String(days)), ' 天'))] : [h('b.mk-num', String(days)), h('span', '天', h('small', one ? '成為好友' : '群組成立'))], old && h('em', '更新中')),
        (data.types?.length > 1 || type) && h('div.tr-by', { key: 'by' }, chips([[null, '全部'], ...(data.types || []).map((x) => [x.t, (TYPE[x.t] || x.t) + ' ' + x.n])], type, (t2) => { type = t2; read(); }, { line: true, label: '類型', tail: null })),
        month && h('button.tr-pick', { key: 'pick', onclick: () => { month = null; read(); } }, +month.slice(0, 4) + ' 年 ' + +month.slice(5) + ' 月', icon('x', 16)),
        !items.length && !bare ? h('p.tr-none', { key: 'none' }, '這裡還沒有腳印') : h('div.tr-road', { key: 'road' }, out,
          data.next ? btn('更早的', more, { key: 'more', class: 'tr-more' }) : bare && from && [items.length > 0 && bend('end', side === 'l' ? 'r' : 'l'), h('div.tr-lane.start', { key: 'start', class: items.length ? (side === 'l' ? 'r' : 'l') : 'l' }, h('div.tr-stop', h('i.dot.end', { 'aria-hidden': 'true' }), h('span.d', h('b.mk-num', dots(time.dayKey(from)))), h('b.t', one ? '成為好友' : '群組成立')))])];
    });
  });
}

/** 自己留的一個腳印 */
function step(app, id, seen) {
  const s = app.store;
  app.page((v) => {
    const failed = oops(app, () => v.redraw()), X = () => s.get(id) || (s.loaded === true ? null : seen && { ...seen, data: { day: seen.day, pics: seen.pics }, body: seen.note });
    v.right(app.more(() => { const x = s.get(id); return !x || x.author !== app.me || locked(app) ? [] : [{ icon: 'pencil', label: '修改', run: () => write(app, x) }, { icon: 'trash', label: '刪除', bad: true, run: async () => { try { v.close(); await s.drop(id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch(failed) } }); } catch (e) { failed(e); } } }]; }, { share: () => s.get(id) }));
    v.draw(() => { const x = X(); v.title('足跡'); if (!x) return empty({ title: '這個腳印不在了' }); const pics = x.data.pics || [], d = x.data.day || time.dayKey(x.made); return [pics.length > 0 && h('div.tr-pics', { key: 'p', class: pics.length === 1 && 'one' }, pics.map((p, i) => photo(p, { onclick: () => look(app.stage, pics, i) }))),
      h('article.tr-one', { key: 'one' }, h('p.mk-num', dots(d)), h('h2', { 'data-no-hans': '' }, x.title), x.body && h('p.b', { 'data-no-hans': '' }, x.body), h('small', x.data.who?.length ? x.data.who.map((p, i) => [i > 0 && '、', name(who(app, p))]) : ['留下的人 ', name(who(app, x.author))]))]; });
  });
}
async function write(app, x) {
  const shots = new Shots(x?.data.pics, 6), f = { title: x?.title || '', body: x?.body || '', day: x?.data.day || time.dayKey(), who: x?.data.who || [] };
  const v = app.push((v) => {
    v.title(x ? '修改足跡' : '留一個腳印');
    const save = app.run(async () => { const title = f.title.replace(/\s+/g, ' ').trim(); if (!title) return; if (!(f.day <= time.dayKey())) { app.toast('日期不能在未來'); return; }
      try { const pics = await shots.up(app.room.id), patch = { title, body: f.body.trim(), data: { day: f.day, pics: pics.length ? pics : null, who: f.who.length ? f.who : null } }; let id = x?.id; if (x) await app.store.save(id, patch); else { const p = app.store.add('step', patch); id = p.id; await p; } v.close(id); } catch (e) { oops(app)(e); } });
    const foot = () => v.foot(btn(x ? '儲存' : '留下', save, { kind: 'main', disabled: !f.title.trim() }));
    v.draw(() => { foot(); return [h('div.tr-fld', { key: 't' }, h('span', '一起做了什麼'), input({ value: f.title, max: 60, placeholder: '去看了海', label: '一起做了什麼', oninput: (t) => { f.title = t; foot(); } })), h('div.tr-fld', { key: 'd' }, h('span', '日期'), input({ type: 'date', value: f.day, max: time.dayKey(), label: '日期', onchange: (t) => { f.day = t; } })),
      h('div.tr-fld', { key: 'p' }, h('span', '照片'), shotRow(app, shots, () => v.redraw())), !app.room.direct && h('div.tr-fld', { key: 'w' }, h('span', '有誰'), pickPeople(app.room, f.who, (ids) => { f.who = ids; v.redraw(); })), h('div.tr-fld', { key: 'b' }, h('span', '一句話'), area({ value: f.body, max: 1000, rows: 3, placeholder: '記得什麼', label: '一句話', oninput: (t) => { f.body = t; } }))]; });
  }); if (!x) setTimeout(() => v.alive && v.body.querySelector('input')?.focus({ preventScroll: true }), 340);
  return (await v.done) || null;
}
