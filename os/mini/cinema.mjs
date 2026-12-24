// 一起看：門口的時刻表燈箱、電影票、放映廳。同一部片子各自放，時間對在同一秒；說的話留在那一秒，下次看還會飄出來。
// 大廳在這裡；排一場、票與座位、片尾在 cinema/pages.mjs；放映廳在 cinema/hall.mjs。
import { h, icon, btn, iconBtn, avatars, css, time } from '../social/kit.mjs';
import { marks } from './store.mjs';
import { ticket, stub, sign } from './cinema/ticket.mjs';
import { prime } from './cinema/screen.mjs';
import { site } from './cinema/film.mjs';
import { frozen } from './sync/play.mjs';

const STAY = 70000, LATE = 6 * 36e5;
export const house = (app) => (app.room.direct ? '兩個人的放映室' : app.room.title + '放映室');
export const seatOf = (x, p) => marks(x, 'seat').find((m) => m.p === p)?.v?.s || '';
export const inside = (app, x) => marks(x, 'here').filter((m) => app.store.now() - m.at < STAY && app.room.people.some((p) => p.id === m.p)).map((m) => m.p);
/** 還沒演的（照時間）、正在演的、演過的 */
export function shows(app) {
  const all = app.store.list('show'), t = app.store.now(), live = (x) => x.state === 'on' && (inside(app, x).length || t - (x.data.at || 0) < LATE * 2);
  return { on: all.filter((x) => x.state === 'on').sort((a, b) => live(b) - live(a) || b.changed - a.changed), next: all.filter((x) => !x.state).sort((a, b) => (a.due || t) - (b.due || t) || a.made - b.made), done: all.filter((x) => x.state === 'done').sort((a, b) => (b.data.over || b.changed) - (a.data.over || a.changed)) };
}
const pages = () => import('./cinema/pages.mjs');
/** o.go：這一下就是「進場」（先叫過 prime()），進去不用再按一次 */
export const openHall = (ctx, id, o) => import('./cinema/hall.mjs').then((m) => m.hall(ctx, id, (x) => pages().then((p) => p.endPage(ctx, x)), o)).catch((e) => ctx.app.stage.fail(e));
export const to = (ctx, fn, ...a) => () => pages().then((m) => m[fn](ctx, ...a)).catch((e) => ctx.app.stage.fail(e));

export default {
  async open(app, item) {
    await Promise.all([css(import.meta.url, './cinema/ticket.css'), css(import.meta.url, './cinema.css')]);
    const ctx = { app, get locked() { return frozen(app); } }, x = item && app.store.get(item); lobby(ctx);
    const id = x?.kind === 'show' ? x.id : x?.kind === 'note' ? x.parent : null, y = id && app.store.get(id);
    if (item && !y) app.toast('那一場已經拿掉了。'); else if (y) (y.state === 'done' ? to(ctx, 'endPage', id) : y.state === 'on' ? () => openHall(ctx, id) : to(ctx, 'showPage', id))();
  },
  brief(app) { const { on, next } = shows(app), n = on[0] && inside(app, on[0]).length; return n ? '正在放《' + on[0].title + '》' : next[0]?.due ? time.day(next[0].due) + ' ' + time.clock(next[0].due) + '《' + next[0].title + '》' : ''; }
};

function lobby(ctx) {
  const { app } = ctx, s = app.store;
  app.page((v) => {
    v.el.classList.add('cinema-view'); v.right(!ctx.locked && iconBtn('plus', '排一場', to(ctx, 'newPage')), app.more());
    v.draw(() => {
      const { on, next, done } = shows(app), t = s.now(), names = (l) => l.map((p) => (p === app.me ? '你' : app.room.nameOf(p))).join('、'); v.title('一起看', { sub: app.room.title });
      const x = on[0] || next[0], rest = [...on.slice(1), ...next].filter((y) => y !== x), here = x ? inside(app, x) : [], seat = x && seatOf(x, app.me), soon = x?.due && x.due - t < 45 * 60000, live = x?.state === 'on';
      const people = x ? (here.length ? here : marks(x, 'seat').map((m) => m.p)).filter((p) => app.room.people.some((m) => m.id === p)) : [];
      return [sign({ on: !!x, live, head: live ? '放映中' : x?.due && time.dayGap(x.due) > 0 ? '下期放映' : '今日放映', right: time.date(x?.due && !live ? x.due : t) + ' ' + time.weekday(x?.due && !live ? x.due : t) },
        x ? [h('b.t', { key: 't', class: x.title.length > 9 && 'long', 'data-no-hans': '' }, x.title), h('p.w', { key: 'w' }, live ? [h('i.bulb'), h('span', here.length ? names(here) + '在裡面' : '停在 ' + time.track(x.data.pos || 0))] : [x.due ? h('b', time.clock(x.due)) : h('span', '到齊就開'), x.data.len ? h('span', Math.round(x.data.len / 60000) + ' 分') : null, h('span', site(x.data.src))]), !live && h('div.f', { key: 'f' }, people.length ? avatars(people.map((p) => app.room.person(p)), 26) : null, h('span', people.length ? names(people.slice(0, 3)) + (people.length > 3 ? '等 ' + people.length + ' 個人' : '') + (here.length ? '已經在裡面' : '劃了位') : '還沒有人劃位'))]
          : h('p.off', { key: 'off' }, '今天沒有排片')),
      h('div.cinema-go', { key: 'go' }, ctx.locked ? h('p', ctx.locked) : !x ? btn('放一部片', to(ctx, 'newPage'), { kind: 'main', icon: 'plus', block: true }) : live || soon || !x.due ? btn('進場', () => { prime(); openHall(ctx, x.id, { go: true }); }, { kind: 'main', block: true }) : btn(seat ? '看我的票' : '劃位子', to(ctx, 'showPage', x.id), { kind: 'main', icon: 'ticket', block: true }),
        ctx.locked ? null : x && !live && (soon || !x.due) ? h('p', h('button.so-tb', { onclick: to(ctx, 'showPage', x.id) }, seat ? '看我的票' : '先劃位子')) : !x ? h('p', '手機裡的影片、YouTube、B 站都可以。各自播放，停在同一秒。') : null),
      rest.length ? [h('div.cinema-h', { key: 'nh' }, h('h2', '接下來')), h('div.cinema-list', { key: 'n' }, rest.map((y) => h('button', { key: y.id, onclick: y.state === 'on' ? () => openHall(ctx, y.id) : to(ctx, 'showPage', y.id), 'aria-label': y.title }, ticket({ id: y.id, title: y.title, house: house(app), due: y.due, seat: seatOf(y, app.me), small: true, foot: y.state === 'on' ? '停在 ' + time.track(y.data.pos || 0) : '' }))))] : null,
      done.length ? [h('div.cinema-h', { key: 'dh' }, h('h2', '放過的'), h('span', done.length + ' 場')), h('div.cinema-stubs', { key: 'd' }, done.slice(0, ctx.all ? 400 : 6).map((y) => { const w = new Date(y.data.over || y.changed), n = s.list('note', { parent: y.id, where: (q) => !q.data.r }).length; return stub({ key: y.id, id: y.id, title: y.title, day: String(w.getDate()), month: w.getMonth() + 1 + ' 月', sub: y.data.with?.length ? names(y.data.with.slice(0, 4)) : site(y.data.src), end: n ? h('span.n', icon('message'), String(n)) : null, onclick: to(ctx, 'endPage', y.id) }); })), done.length > 6 && !ctx.all ? h('div', { key: 'dm', style: { textAlign: 'center', marginTop: '10px' } }, btn('全部 ' + done.length + ' 場', () => { ctx.all = true; v.redraw(); }, { kind: 'text' })) : null] : null];
    });
    const tick = setInterval(() => { if (!document.hidden) v.redraw(); }, 30000); v.on(() => clearInterval(tick));   // lint-ok：三十秒看一次有沒有到開演時間
  });
}
