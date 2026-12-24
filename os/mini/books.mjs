// 閱讀清單：一起讀書。主畫面是攤開的封底裡（書後袋、借閱卡、書口上的書籤帶）、想讀的目錄抽屜、讀完的一疊書。
// 筆記照每個人讀到第幾頁打開，還沒讀到的只知道有幾則（規則在伺服器，見 shelf/notes.mjs）。
import { h, btn, iconBtn, textBtn, avatars, chips, empty, finder, css, time } from '../social/kit.mjs';
import { looks } from '../den/lib/works.mjs';
import { prefs } from '../social/net.mjs';
import { pages } from './shelf/base.mjs';
import { also, board, drawer, fresh, stack, years } from './shelf/books-desk.mjs';
import { askPage, editBook, fromMine } from './shelf/books-sheets.mjs';
import { noteRow, openNote, where } from './shelf/books-notes.mjs';
import { openBook, turn } from './shelf/books-book.mjs';
import { notesOf } from './shelf/notes.mjs';
import { cover, doneOn, lastMove, pageText, pile, rec, target, today, total, wants } from './shelf/book.mjs';

const RANK = { doing: 0, '': 2, want: 1, off: 3, done: 4 };
/** 在讀的：我正在讀的在前，再來是還沒開始的，我讀完在等別人的放最後 */
const current = (app, l) => { const day = today(app); return l.filter((x) => pile(x, app.me, day) === 'now').map((x) => ({ x, r: rec(x, app.me) })).sort((a, b) => RANK[a.r.s] - RANK[b.r.s] || (b.r.at || lastMove(b.x)) - (a.r.at || lastMove(a.x))).map((o) => o.x); };
const seenAt = (app, x) => (prefs.peek('books.seen.' + app.room.id) || {})[x.id] || 0;

export default {
  async open(app, item) {
    await Promise.all([css(import.meta.url, './shelf/shelf.css'), css(import.meta.url, './books.css'), looks()]);
    const x = item && app.store.get(item), go = (b) => openBook(app, b.id); main(app);
    if (x?.kind === 'note') { const b = notesOf(app).book(x); if (b) go(b); openNote(app, x.id, { openBook: null }); } else if (x) go(x); else if (item) app.toast('那一則已經不在書單裡了');
  },
  brief(app) {
    const s = app.store, l = s.list('book'), me = l.map((x) => ({ x, r: rec(x, app.me) })).filter((o) => o.r.s === 'doing').sort((a, b) => b.r.at - a.r.at)[0], see = (x) => rec(x, app.me).see;
    const n = s.list('note', { where: (k) => k.author !== app.me && k.made > app.store.now() - 3 * 864e5 }).map((k) => ({ k, x: s.get(k.parent) })).filter((o) => o.x?.kind === 'book' && o.k.pos <= see(o.x) && o.k.made > seenAt(app, o.x)).sort((a, b) => b.k.made - a.k.made)[0];
    if (n) return app.room.nameOf(n.k.author) + '在《' + n.x.title + '》' + (n.k.pos > 0 && n.k.pos < 99998 ? where(n.x, n.k.pos) : '') + '寫了筆記';
    if (me) return '《' + me.x.title + '》' + (me.r.n ? '讀到' + pageText(me.x, me.r.n) : '開始讀了'); const now = current(app, l)[0]; return now ? '在讀《' + now.title + '》' : l.length ? '書單 ' + l.length + ' 本' : '';
  }
};

function main(app) {
  const s = app.store, f = notesOf(app), fail = (e) => app.stage.fail(e), open = (x) => openBook(app, x.id); let turnOver = 0;
  const add = async (start) => { const id = await editBook(app, null, start); if (id) openBook(app, id); };
  const mark = async (l) => { let x = l[0]; if (l.length > 1) { const id = await app.stage.choose({ title: '哪一本？', items: l.slice(0, 12).map((b) => ({ id: b.id, icon: 'book', title: b.title, sub: '讀到' + pageText(b, rec(b, app.me).n) })) }); if (!id) return; x = s.get(id); } if (x) await askPage(app, x, (o) => turn(app, x, o).catch(fail)); };
  return app.page((v) => {
    v.title('書單', { sub: app.room.title }); v.on(() => f.stop()); v.on(f.on(() => v.redraw())); f.look(null);
    v.right(iconBtn('search', '找書', () => openAll(app)), app.more(() => [{ icon: 'library', label: '從我的坑單挑書', run: app.run(async () => { const got = await fromMine(app); if (got) app.toast('帶進來 ' + got.length + ' 本'); }) }, { icon: 'list', label: '全部的書', run: () => openAll(app) }, { icon: 'check', label: '讀完的書', run: () => openPile(app) }]));
    v.draw(() => {
      const l = s.list('book'), day = today(app), now = current(app, l), wish = l.filter((x) => pile(x, app.me, day) === '').sort((a, b) => wants(b).length - wants(a).length || b.made - a.made), done = years(l.filter((x) => pile(x, app.me, day) === 'done')).flatMap((y) => y[1]), mine = now.filter((x) => rec(x, app.me).s === 'doing');
      if (!l.length) { v.foot(null); return blank(app, add); }
      v.foot(mine.length ? [btn('加書', () => add().catch(fail), { icon: 'plus' }), btn('記頁數', () => mark(mine).catch(fail), { kind: 'main', icon: 'bookmark' })] : btn('加書', () => add().catch(fail), { kind: 'main', icon: 'plus' }));
      return h('div.books-main', now.length ? [board(app, now[0], () => open(now[0])), today1(app, now[0])] : h('p.books-idle', { key: 'idle' }, wish.length ? '現在沒有在讀的書，從抽屜抽一本開始。' : '現在沒有在讀的書。'),
        now.length > 1 && h('section.books-sec', { key: 'also' }, h('header', h('h2', '另外在讀')), now.slice(1, 9).map((x) => also(app, x, () => open(x)))),
        said(app, l), wish.length > 0 && h('section.books-sec', { key: 'wish' }, h('header', h('h2', '想讀'), wish.length > 5 ? textBtn('全部 ' + wish.length + ' 本', () => openAll(app, '')) : null), drawer(app, wish, { open, all: () => openAll(app, '') })),
        done.length > 0 && h('section.books-sec', { key: 'done' }, h('header', h('h2', '讀完的'), done.length > 6 ? textBtn('全部 ' + done.length + ' 本', () => openPile(app)) : null), stack(app, done.slice(0, 6), open)));
    });
    /** 書口下面一行：今天讀到哪就跟得上 */
    const today1 = (app, x) => { const r = rec(x, app.me), t = target(x, today(app)), T = total(x); if (t == null) return null; const on = r.s === 'doing'; return h('p.books-today', { key: 'today' }, !on || t >= T ? time.date(time.fromKey(x.data.goal)) + '讀完' : r.n >= t ? '今天的份讀完了' : '今天讀到' + pageText(x, t) + '就跟得上'); };
    /** 畫過的線：挑一句放大。看得到的才會出現 */
    const said = (app, l) => {
      const pool = l.flatMap((x) => f.of(x).open.map((n) => ({ x, n, t: f.text(n) }))).filter((o) => o.t && o.t.data.t !== 'talk' && o.t.body && [...o.t.body].length <= 110).sort((a, b) => b.n.made - a.n.made); if (!pool.length) return null; const { x, n, t } = pool[turnOver % pool.length], w = f.who(n);
      return h('section.books-sec.books-said', { key: 'said' }, h('header', h('h2', '畫過的線'), pool.length > 1 ? textBtn('換一句', () => { turnOver++; v.redraw(); }) : null), noteRow(app, x, n, { open: (k) => openNote(app, k.id, { openBook: open }), big: false }), l.length > 1 && h('p.from', { 'data-no-hans': '' }, '《' + x.title + '》'));
    };
  });
}

/** 一本都沒有：空的書後袋 */
const blank = (app, add) => h('div.books-main', h('div.books-blank', fresh(), h('h2', '一起讀一本書'), h('p', '記頁數、畫線、聊到哪一章，沒讀到的不會爆雷。'), btn('加第一本', () => add().catch((e) => app.stage.fail(e)), { kind: 'main', icon: 'plus' }), textBtn('從我的坑單挑書', app.run(async () => { const got = await fromMine(app); if (got) app.toast('帶進來 ' + got.length + ' 本'); }))));

/** 全部的書：找、分堆 */
export function openAll(app, start) {
  const s = app.store, more = pages(40); let q = '', k = start === '' ? 'wish' : 'all';
  return app.page((v) => {
    v.title('全部的書'); v.right(iconBtn('plus', '加書', app.run(async () => { const id = await editBook(app); if (id) openBook(app, id); })));
    v.draw(() => {
      const day = today(app), all = s.list('book').sort((a, b) => lastMove(b) - lastMove(a)), at = (x) => ({ now: 'now', done: 'done', '': 'wish' })[pile(x, app.me, day)], w = q.trim().toLowerCase(), n = (g) => all.filter((x) => at(x) === g).length, l = all.filter((x) => (k === 'all' || at(x) === k) && (!w || [x.title, x.data.by, x.data.pub, x.data.y].join(' ').toLowerCase().includes(w)));
      return h('div.books-all', h('div.top', finder({ value: q, placeholder: '書名、作者', oninput: (t) => { q = t; more.reset(); v.redraw(); } }), chips([['all', '全部 ' + all.length], ['now', '在讀 ' + n('now')], ['wish', '想讀 ' + n('wish')], ['done', '讀完 ' + n('done')]], k, (g) => { k = g || 'all'; more.reset(); v.redraw(); }, { line: true, label: '哪一堆' })),
        l.length ? [h('div.ls', more.cut(l).map((x) => { const r = rec(x, app.me), g = wants(x); return h('button.books-row', { key: x.id, onclick: () => openBook(app, x.id) }, cover(x, 44), h('span', h('b', { 'data-no-hans': '' }, x.title), h('small.so-clip', { 'data-no-hans': '' }, x.data.by || (total(x) ? total(x) + ' 頁' : ''))), r.s === 'doing' || r.s === 'off' ? h('i', pageText(x, r.n)) : r.s === 'done' ? h('i', '讀完') : g.length ? avatars(g.map((p) => app.room.person(p)), 28, 3) : null); })), more.tail(l, v.redraw)] : empty({ icon: 'search', small: true, title: q ? '沒有找到「' + q + '」' : '這一堆是空的', action: q ? { label: '加「' + q.slice(0, 20) + '」', kind: 'ghost', onclick: app.run(async () => { const id = await editBook(app, null, { title: q }); if (id) openBook(app, id); }) } : null }));
    });
    if (start === undefined) requestAnimationFrame(() => v.el.querySelector('.so-find input')?.focus({ preventScroll: true }));
  });
}

/** 讀完的書，一年一疊 */
export function openPile(app) {
  const s = app.store, more = pages(30); let who = '';
  return app.page((v) => {
    v.title('讀完的書');
    v.draw(() => {
      const all = s.list('book').filter((x) => doneOn(x)), pals = app.room.people.length > 1 && app.room.people.length < 7 ? app.room.people : [], both = (x) => app.room.people.every((p) => rec(x, p.id).s === 'done'), l = all.filter((x) => !who || (who === 'both' ? both(x) : rec(x, who).s === 'done')), shown = years(more.cut(years(l).flatMap((y) => y[1])));
      if (!all.length) return empty({ icon: 'book', title: '還沒有讀完的書', text: '讀完的書會一本一本疊在這裡。' });
      return h('div.books-pile', pals.length > 0 && chips([['', '全部 ' + all.length], ...pals.map((p) => [p.id, (p.id === app.me ? '我' : app.room.nameOf(p.id)) + ' ' + all.filter((x) => rec(x, p.id).s === 'done').length]), ...(all.some(both) ? [['both', (app.room.direct ? '都讀完 ' : '大家都讀完 ') + all.filter(both).length]] : [])], who, (k) => { who = k || ''; more.reset(); v.redraw(); }, { line: true, label: '誰讀完的' }),
        shown.map(([y, b]) => { const full = l.filter((x) => (doneOn(x).slice(0, 4) || '以前') === y), p = full.reduce((n, x) => n + (x.data.u === 'pct' ? 0 : total(x)), 0); return h('section.books-year', { key: y }, h('header', h('h2', y), h('p', full.length + ' 本', p ? '　' + p.toLocaleString('en-US') + ' 頁' : '')), stack(app, b, (x) => openBook(app, x.id), { key: 's' + y })); }), more.tail(l, v.redraw), !l.length && empty({ small: true, icon: 'book', title: '這一疊是空的' }));
    });
  });
}
