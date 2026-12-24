// 觀影清單：想看、排好、看過的片子排成一本場刊。
// 主畫面是「這個月放什麼」：一部片一條色帶，顏色跟著那部片的海報；下面是想看的海報牆和票根。
// 每部片子的分數各打各的，我剪了票才看得到別人的（伺服器在那之前不會送出來）。
import { h, icon, btn, iconBtn, textBtn, avatar, empty, chips, finder, select, time, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { bill, paper } from './shelf/bill.mjs';
import { pages } from './shelf/base.mjs';
import { dayOf, days, facts, fileFilm, iSaw, same, sawOn, seenBy, wants } from './shelf/film.mjs';
import { drawFilm, editFilm, planFilm, today } from './shelf/watch-sheets.mjs';
import { openFilm, scores, verdict } from './shelf/watch-film.mjs';
import { openStats } from './shelf/watch-stats.mjs';

const say = (app) => (e) => app.stage.fail(e);
const add = async (app, start) => { const id = await editFilm(app, null, start); if (id) openFilm(app, id); };

export default {
  async open(app, item) {
    await Promise.all([css(import.meta.url, './shelf/shelf.css'), css(import.meta.url, './watch.css')]);
    const x = item && app.store.get(item), id = x?.kind === 'film' ? x.id : x?.parent || null;
    main(app); if (id && app.store.get(id)) openFilm(app, id, { talk: x.kind === 'note' }); else if (item) app.toast('那部片子已經不在片單裡了');
  },
  brief(app) {
    const l = app.store.list('film'), now = today(app), next = l.filter((x) => x.data.on >= now).sort((a, b) => (a.data.on < b.data.on ? -1 : 1))[0], n = l.filter((x) => !dayOf(x) && wants(x).length).length;
    return next ? time.day(time.fromKey(next.data.on)) + '看《' + next.title + '》' : n ? n + ' 部想看' : '';
  }
};

function main(app) {
  const s = app.store; let month = today(app).slice(0, 7), shows = [];
  const step = (n) => { const [y, m] = month.split('-').map(Number), d = new Date(y, m - 1 + n, 1); month = time.dayKey(d).slice(0, 7); };
  app.page((v) => {
    v.title('片單', { sub: app.room.title });
    v.right(iconBtn('search', '找片子', () => openAll(app)), app.more(() => [{ icon: 'shuffle', label: '抽一部', run: () => pick() }, { icon: 'chart-line', label: '看了多少', run: () => openStats(app) }]));
    const pick = async () => { const id = await drawFilm(app); if (id) { openFilm(app, id); const x = s.get(id); if (x) planFilm(app, x); } };
    v.draw(() => {
      const all = s.list('film'); v.foot(all.length ? [btn('抽一部', pick, { icon: 'shuffle' }), btn('加片子', () => add(app), { kind: 'main', icon: 'plus' })] : null);
      if (!all.length) return blank(app);
      const now = today(app), on = all.flatMap((x) => days(x).concat(x.data.on).filter((d) => d && d.startsWith(month)).map((d) => ({ x, d, plan: d === x.data.on }))).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.x.data.time || '') < (b.x.data.time || '') ? -1 : 1));
      const next = all.filter((x) => x.data.on >= now).sort((a, b) => (a.data.on + (a.data.time || '') < b.data.on + (b.data.time || '') ? -1 : 1))[0], late = all.filter((x) => x.data.on && x.data.on < now);
      const want = all.filter((x) => !dayOf(x) && !seenBy(x, app.room.people.map((p) => p.id)).length).sort((a, b) => wants(b).length - wants(a).length || b.made - a.made), stubs = all.filter((x) => x.data.day || seenBy(x).length).sort((a, b) => ((b.data.day || sawOn(b)) < (a.data.day || sawOn(a)) ? -1 : 1));
      const [y, m] = month.split('-'), cur = month === now.slice(0, 7), extra = shows.filter((q) => !all.some((x) => x.data.show === q.id || same(x.title) === same(q.title)));
      return h('div.watch-main', h('div.watch-cols',
        h('section.watch-prog', { key: 'prog', 'aria-label': +m + ' 月的片單' },
          h('header.watch-mast', h('h2', { 'aria-label': +m + ' 月' }, h('b', String(+m)), '月'), h('span', y + ' 年', h('br'), on.length ? on.length + ' 部' : '還沒有片子'), iconBtn('chevron-left', '上個月', () => { step(-1); v.redraw(); }), iconBtn('chevron-right', '下個月', () => { step(1); v.redraw(); })),
          on.length ? h('div.watch-bands', on.map((o) => band(app, o, cur && o.x === next && o.plan, now))) : h('button.watch-open', { key: 'open', onclick: () => (want.length ? pick() : add(app)) }, h('span', cur ? '這個月還空著' : +m + ' 月空著'), h('b', want.length ? '抽一部來看' : '加片子')),
          !cur && textBtn('回到這個月', () => { month = now.slice(0, 7); v.redraw(); }, { key: 'back' })),
        h('div.watch-side', { key: 'side' },
          late.filter((x) => !on.some((o) => o.x === x)).slice(0, 2).map((x) => h('button.watch-ask', { key: 'late' + x.id, style: paper(x), onclick: () => openFilm(app, x.id) }, bill(x, { small: true }), h('span', h('b.so-clip', x.title), h('small', time.date(time.fromKey(x.data.on)) + '排的，看了嗎')), icon('chevron-right'))),
          extra.slice(0, 2).map((q) => h('div.watch-ask', { key: 'show' + q.id }, h('span', h('b.so-clip', q.title), h('small', '在「一起看」看完的')), btn('收進片單', app.run(async () => { await fileFilm(app.room.id, q); await s.sync(); app.toast('收好了'); }), { small: true }))),
          want.length ? h('section', { key: 'want' }, h('header.watch-h', h('h2', '想看'), want.length > 9 ? textBtn('全部 ' + want.length + ' 部', () => openAll(app, 'want')) : h('span', want.length + ' 部')), h('div.watch-wall', want.slice(0, 9).map((x) => tile(app, x)))) : null,
          stubs.length ? h('section', { key: 'stubs' }, h('header.watch-h', h('h2', '票根'), stubs.length > 4 ? textBtn('全部 ' + stubs.length + ' 張', () => openAll(app, 'seen')) : h('span', stubs.length + ' 張')), h('div.watch-stubs', stubs.slice(0, 4).map((x) => stub(app, x)))) : null)));
    });
    // 「一起看」看完的場次：問要不要收進片單。那個小程式沒有用過就安靜地略過
    rpc('mini', { p_room: app.room.id, p_app: 'cinema', p_since: 0 }).then((r) => { shows = r.items.filter((q) => q.kind === 'show' && q.state === 'done' && q.title).map((q) => { const d = q.data || {}, ms = (t) => (typeof t === 'number' ? t : Date.parse(t)); return { id: q.id, show: q.id, title: q.title, minutes: +d.len ? Math.round(d.len / 6e4) : undefined, day: time.dayKey(ms(d.began || d.over || q.changed)), people: [...new Set([...(d.with || []), q.author])].filter(Boolean) }; }); if (shows.length && v.alive) v.redraw(); }, () => {});
  });
}

/** 一條色帶：左邊是日期，中間片名，右邊是那張海報的一角 */
function band(app, { x, d, plan }, big, now) {
  const t = time.fromKey(d), late = plan && d < now;
  return h('button.watch-band', { key: x.id + d, class: [big && 'next', plan && 'plan'], style: paper(x), onclick: () => openFilm(app, x.id) },
    h('span.d', h('b', String(new Date(t).getDate())), h('small', time.weekShort(t))),
    h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('small.so-clip', facts(x.data).join('　') || x.data.at || ''),
      h('span.w', plan ? h('em', late ? '看了嗎' : [d === now ? '今天' : '', x.data.time, x.data.place].filter(Boolean).join('　') || '時間還沒定') : verdict(app, x))),
    h('span.p', bill(x, { bare: true })));
}
/** 誰想看：「都想看」「小魚想看」「5 個人想看」 */
const whose = (app, x) => { const w = wants(x); return !w.length ? '' : app.room.people.length > 1 && app.room.people.every((p) => w.includes(p.id)) ? (app.room.direct ? '都想看' : '大家都想看') : w.length === 1 ? (w[0] === app.me ? '我' : app.room.nameOf(w[0])) + '想看' : w.length + ' 個人想看'; };
const tile = (app, x) => { const w = whose(app, x); return h('button.watch-tile', { key: x.id, 'aria-label': [x.title, w].filter(Boolean).join('，'), onclick: () => openFilm(app, x.id) }, bill(x), h('span.c', x.data.pic && h('b.so-clip', { 'data-no-hans': '' }, x.title), h('span.so-clip', { class: /都想看/.test(w) && 'both' }, w || x.data.at || x.data.y || ''))); };
/** 票根：撕剩的那一半 */
const stub = (app, x) => { const d = x.data.day || sawOn(x); return h('button.watch-stub', { key: x.id, style: paper(x), onclick: () => openFilm(app, x.id) }, h('span.a', h('small', d ? d.replace(/-/g, '.') : '看過'), h('b.so-clip2', { 'data-no-hans': '' }, x.title)), h('span.b', verdict(app, x))); };

function blank(app) {
  return h('div.watch-blank', h('div.watch-ghost', { 'aria-hidden': 'true' }, h('span', '日期'), h('span', '片名'), h('span', '座位'), Array.from({ length: 10 }, (_, i) => h('i', String(i + 1)))), h('h2', '還沒有片子'), h('p', '加一部想看的，排個日子，看完各自剪票打分。'), btn('加第一部', () => add(app), { kind: 'main', icon: 'plus' }));
}

const SORTS = [['new', '最近加的'], ['day', '看的日期'], ['score', '分數'], ['year', '年份'], ['name', '片名']];
export function openAll(app, start = 'all') {
  const s = app.store, more = pages(30); let f = start, q = '', sort = start === 'seen' ? 'day' : 'new';
  const group = !app.room.direct;
  return app.page((v) => {
    v.title('全部片子'); v.right(iconBtn('plus', '加片子', () => add(app)));
    const has = { all: () => true, want: (x) => !dayOf(x) && !seenBy(x).length, both: (x) => !seenBy(x).length && app.room.people.every((p) => wants(x).includes(p.id)), seen: (x) => seenBy(x).length > 0, only: (x) => { const l = seenBy(x); return l.length === 1 && l[0] === app.me; }, miss: (x) => seenBy(x).length > 0 && !iSaw(x), punch: (x) => iSaw(x) && !scores(app, x).mine };
    const by = { new: (a, b) => b.made - a.made, day: (a, b) => ((b.data.day || sawOn(b) || '') < (a.data.day || sawOn(a) || '') ? -1 : 1), score: (a, b) => (scores(app, b).mean || 0) - (scores(app, a).mean || 0), year: (a, b) => (parseInt(b.data.y, 10) || 0) - (parseInt(a.data.y, 10) || 0), name: (a, b) => a.title.localeCompare(b.title, 'zh-Hant') };
    v.draw(() => {
      const all = s.list('film'), n = (k) => all.filter(has[k]).length, opts = [['all', '全部', all.length], ['want', '還沒看', n('want')], ['both', group ? '大家都想看' : '都想看', n('both')], ['seen', '看過', n('seen')], ['only', '只有我看過', n('only')], ['miss', '我還沒看', n('miss')], ['punch', '等我剪票', n('punch')]].filter((o) => o[2] || o[0] === f || o[0] === 'all');
      const word = same(q), l = all.filter(has[f]).filter((x) => !word || same([x.title, x.data.alt, x.data.by, x.data.at, x.data.y].join(' ')).includes(word)).sort(by[sort]);
      return h('div.watch-all', h('div.top', finder({ value: q, placeholder: '片名、導演、哪裡看', oninput: (t) => { q = t; more.reset(); v.redraw(); } }), chips(opts.map(([k, t, c]) => [k, t + ' ' + c]), f, (k) => { f = k; more.reset(); v.redraw(); }, { line: true, label: '看哪些' }), h('label.sort', h('span', l.length + ' 部'), select(SORTS, sort, (k) => { sort = k; v.redraw(); }, { label: '怎麼排' }))),
        l.length ? h('div.rows', more.cut(l).map((x) => { const d = x.data.day || sawOn(x); return h('button.watch-row', { key: x.id, onclick: () => openFilm(app, x.id) }, bill(x, { small: true }), h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('small.so-clip', { 'data-no-hans': '' }, facts(x.data).join('　')), h('small.g', x.data.on ? '排在 ' + time.day(time.fromKey(x.data.on)) : d ? time.date(time.fromKey(d)) + '看的' : seenBy(x).length ? '看過了' : x.data.at || '')), seenBy(x).length ? h('span.v', verdict(app, x)) : h('span.v.who', { 'aria-label': whose(app, x) }, wants(x).slice(0, 3).map((p) => avatar(app.room.person(p), 28)))); }), more.tail(l, v.redraw)) : empty({ icon: 'search', small: true, title: q ? '沒有找到「' + q + '」' : '這裡還沒有片子', action: q ? { label: '加「' + q.slice(0, 20) + '」', kind: 'ghost', onclick: () => add(app, { title: q }) } : null }));
    });
  });
}
