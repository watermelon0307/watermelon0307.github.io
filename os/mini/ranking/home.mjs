// 首頁：今年的節目單放最大，往年的縮小排在下面。開一份新的：挑一套獎項、選墨色、定截止。
import { h, btn, iconBtn, field, input, chips, toggle, row, time } from '../../social/kit.mjs';
import { SETS, INKS, day, dayEnd, zh } from './words.mjs';
import { cover, ink, inks, name, yearOf } from './press.mjs';
import { openYear } from './year.mjs';

const DAY = 864e5;
export const frozen = (app) => app.room.direct && app.room.info?.peer?.friend === false;
/** 我投了幾項、一共幾項 */
export const progress = (app, y) => { const all = app.poll.awards(y).filter((a) => app.poll.nominees(a).length), mine = new Set(app.store.list('ballot', { parent: y.id, where: (b) => b.author === app.me }).map((b) => b.slot)); return { all: all.length, mine: all.filter((a) => mine.has(a.id)).length }; };

export function home(app) {
  const { store: s, poll } = app;
  return app.page((v) => {
    v.on(poll.on(() => v.redraw())); const add = () => openForm(app);
    v.title(app.meta.name, { sub: app.room.title }).right(!frozen(app) && iconBtn('plus', '開一份榜單', add), app.more());
    v.draw(() => {
      const all = s.list('year', { sort: (a, b) => (+yearOf(b) - +yearOf(a)) || b.made - a.made }), W = Math.min(v.el.clientWidth || 390, 640) - (document.documentElement.classList.contains('wos-wide') ? 56 : 40);
      if (!all.length) return h('div.ranking-none', { key: 'none' }, cover({ id: 'x', title: '', made: s.now(), data: { cw: 'ink' } }, { w: Math.min(W, 260), top: app.room.title }), h('h2', '今年誰是第一名'), h('p', '大家一起提名，各自偷偷投票。截止之後一項一項拆開，最後印成一張海報。'), !frozen(app) && btn('開一份榜單', add, { kind: 'main' }));
      const [top, ...rest] = all, done = poll.closed(top), { all: n, mine } = progress(app, top), u = poll.until(top), win = done && poll.results(top)?.find((r) => r.list.length);
      return h('div.ranking-home', { key: 'home' }, frozen(app) && h('p.ranking-note', '你們現在不是好友，結果都還在，只是不能再投。'),
        h('button.ranking-top', { key: top.id, onclick: () => openYear(app, top.id), 'aria-label': `${yearOf(top)} ${name(top)}` }, cover(top, { w: W, top: app.room.title, foot: done ? [win ? `${win.aw.title}：${win.list[0].t}` : '開票了', '看結果'] : [`${zh(poll.awards(top).length)}個獎項`, n && mine >= n ? '你都投完了' : mine ? `你投了 ${mine} 項，還有 ${n - mine} 項` : u ? day(u) + '截止' : '還沒截止'] })),
        rest.length ? h('div.ranking-past', { key: 'past' }, rest.map((y) => h('button', { key: y.id, onclick: () => openYear(app, y.id), 'aria-label': `${yearOf(y)} ${name(y)}` }, cover(y, { w: 104 }), h('span', { 'data-no-hans': '' }, name(y)), h('small', poll.closed(y) ? '開票了' : '還在投')))) : null);
    });
  });
}

/** 開一份、改一份 */
export function openForm(app, y = null) {
  const { stage, store: s, poll } = app, prev = !y && s.list('year', { sort: (a, b) => b.made - a.made }).map((x) => poll.awards(x).map((a) => a.title)).find((x) => x.length), sets = prev ? [['last', '跟上次一樣', prev], ...SETS] : SETS, now = new Date(s.now()), old = y && s.list('ballot', { parent: y.id }).length > 0, shut = y && poll.closed(y) && !poll.idle(y), first = new Date(now); if (first.getMonth() < 2) first.setFullYear(first.getFullYear() - 1);
  const d = y ? { y: yearOf(y), title: name(y), n: y.data.n || 3, open: !!y.data.open, due: y.due, cw: ink(y) } : { y: String(first.getFullYear()), title: '年度榜單', set: sets[0][0], off: new Set(), own: [], n: 3, open: true, due: dayEnd(s.now() + 7 * DAY), cw: INKS[s.list('year').length % INKS.length][0] }; let busy = false, more = '', wrong = '', late = false;
  const list = () => [...sets.find(([k]) => k === d.set)[2], ...d.own].filter((x) => !d.off.has(x));
  const plus = () => { const x = more.replace(/\s+/g, ' ').trim(); if (!x) return; if (!d.own.includes(x) && !sets.find(([k]) => k === d.set)[2].includes(x)) d.own.push(x); d.off.delete(x); more = ''; sh.redraw.now(); };
  const save = stage.run(async () => {
    if (busy || (late && d.due)) return; if (!/^\d{4}$/.test(d.y)) { wrong = '年份寫四位數字。'; sh.redraw.now(); return; } if (!y) plus(); if (!y && !list().length) { app.toast('至少留一個獎項'); return; } busy = true;
    try {
      const patch = { title: d.y + ' ' + (d.title.replace(/\s+/g, ' ').trim() || '年度榜單'), ...(shut ? {} : { due: d.due }), data: { y: d.y, cw: d.cw, ...(old ? {} : { n: d.n, open: d.open }) } };
      if (y) { await s.save(y.id, patch); sh.close(); return; }
      const p = s.add('year', patch); await p; await Promise.all(list().slice(0, 20).map((title, i) => s.add('award', { parent: p.id, title, pos: (i + 1) * 1024 }))); sh.close(); openYear(app, p.id);
    } finally { busy = false; }
  });
  const fake = () => ({ id: 'x', title: d.title, made: s.now(), data: { y: /^\d{4}$/.test(d.y) ? d.y : '2026', cw: d.cw } });
  const sh = stage.sheet({ title: y ? '改這份榜單' : '開一份榜單', full: true, body: () => h('div.ranking-form',
    h('div.fc', { key: 'fc' }, cover(fake(), { w: 112 }), h('div', inks(d.cw, (k) => { d.cw = k; sh.redraw.now(); }), field('哪一年', input({ id: 'ranking-y', key: 'y', value: d.y, max: 4, mode: 'numeric', oninput: (x) => { wrong = ''; d.y = x.trim(); sh.redraw(); } }), { key: 'fy', error: wrong }))),
    field('叫什麼', input({ id: 'ranking-t', key: 't', value: d.title, max: 16, raw: true, oninput: (x) => { d.title = x; sh.redraw(); } }), { key: 'ft' }),
    !y && h('div.so-fld', { key: 'set' }, h('div.lb', h('span', '頒哪些獎')), chips(sets.map(([k, label]) => [k, label]), d.set, (k) => { d.set = k; d.off.clear(); sh.redraw.now(); }, { line: true, label: '哪一套獎項' }),
      h('ul.ranking-aws', [...sets.find(([k]) => k === d.set)[2], ...d.own].map((x) => h('li', { key: x }, h('button', { role: 'checkbox', 'aria-checked': !d.off.has(x), onclick: () => { if (d.off.has(x)) d.off.delete(x); else d.off.add(x); sh.redraw.now(); } }, h('i'), h('span', { 'data-no-hans': '' }, x))))), h('div.ranking-add', input({ id: 'ranking-more', key: 'm', value: more, max: 20, raw: true, label: '自己想一個獎項', placeholder: '自己想一個獎項', oninput: (x) => { more = x; }, onenter: plus }), btn('加上', plus, { key: 'b' }))),
    !old && h('div.so-fld', { key: 'n' }, h('div.lb', h('span', '每項最多投幾名')), h('div.ranking-n', { role: 'radiogroup', 'aria-label': '每項最多投幾名' }, [3, 4, 5].map((n) => h('button', { key: n, role: 'radio', 'aria-checked': d.n === n, 'aria-label': `${n} 名`, onclick: () => { d.n = n; sh.redraw.now(); } }, h('span', String(n)), h('small', '名'))))),
    !shut && row({ key: 'due', class: 'flat', title: '定一個截止日', sub: '時間到就開票，不用等誰按。', end: toggle(!!d.due, (on) => { late = false; d.due = on ? dayEnd(s.now() + 7 * DAY) : null; sh.redraw.now(); }, '定一個截止日') }),
    !shut && d.due && field('哪一天截止', input({ id: 'ranking-due', key: 'd', type: 'date', value: time.toInput(d.due, 'date'), onchange: (x) => { const t = time.fromInput(x); late = !!t && dayEnd(t) <= s.now(); if (t && !late) d.due = dayEnd(t); sh.redraw.now(); } }), { key: 'fd', error: late ? '這天已經過了。' : '' }),
    !old && row({ key: 'open', class: 'flat', title: '開票之後公開每個人的票', sub: d.open ? '揭曉之後，看得到誰投了什麼。' : '只公布結果，誰投了什麼一直保密。', end: toggle(d.open, (on) => { d.open = on; sh.redraw.now(); }, '開票之後公開每個人的票') }),
    old && h('p.ranking-note', { key: 'old' }, shut ? '已經開票了，只能改名字和墨色。' : '已經有人投了，名額和公開與否不能再改。')),
  foot: (l) => [btn('取消', () => l.close()), btn(y ? '改好了' : '開始提名', save, { kind: 'main' })] });
}
