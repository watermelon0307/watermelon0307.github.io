// 看了多少：一年一頁。每個月疊幾張票根就是看了幾部；兩個人的分數放在同一張方格紙上，站在斜線上的是一樣喜歡的。
import { h, svg, iconBtn, avatar, chips, empty } from '../../social/kit.mjs';
import { bill, paper } from './bill.mjs';
import { days, one, seenBy } from './film.mjs';
import { today } from './watch-sheets.mjs';
import { openFilm, scores, verdict } from './watch-film.mjs';
import { shapeOf, punch } from './punch.mjs';

export function openStats(app) {
  const s = app.store, now = today(app); let year = +now.slice(0, 4), who = app.room.others[0]?.id, near = null, on = +now.slice(5, 7);
  return app.page((v) => {
    v.title('看了多少', { sub: app.room.title });
    v.draw(() => {
      const all = s.list('film'), seen = all.filter((x) => seenBy(x).length); if (!seen.length) return empty({ icon: 'ticket', title: '還沒有票根', text: '看完第一部，這裡就會開始疊。' });
      const at = seen.flatMap((x) => days(x).filter((d) => +d.slice(0, 4) === year).map((d) => ({ x, d }))).sort((a, b) => (a.d < b.d ? -1 : 1)), mins = at.reduce((a, o) => a + (o.x.data.min || 0), 0), byMonth = Array.from({ length: 12 }, (_, m) => at.filter((o) => +o.d.slice(5, 7) === m + 1)), most = Math.max(4, ...byMonth.map((l) => l.length)), first = Math.min(year, ...seen.flatMap((x) => days(x).map((d) => +d.slice(0, 4))));
      const by = new Map(); for (const x of seen) if (x.data.by) by.set(x.data.by, [...(by.get(x.data.by) || []), x]); const fav = [...by].filter((d) => d[1].length > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 4);
      const k = seen.map((x) => ({ x, k: scores(app, x) })), strict = app.room.people.map((p) => { const r = k.flatMap((o) => (p.id === app.me ? [o.k.mine] : o.k.others.filter((q) => q.p === p.id).map((q) => q.r))).filter((q) => q && !q.sealed && q.data.r).map((q) => q.data.r); return { p, n: r.length, avg: r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0 }; }).filter((o) => o.n).sort((a, b) => a.avg - b.avg);
      const pair = who ? k.map((o) => ({ x: o.x, a: o.k.mine?.data.r, b: o.k.others.find((q) => q.p === who)?.r?.data.r })).filter((o) => o.a && o.b) : [], far = [...pair].sort((a, b) => Math.abs(b.a - b.b) - Math.abs(a.a - a.b)).filter((o) => o.a !== o.b).slice(0, 3), same = pair.filter((o) => o.a === o.b).length, name = who && app.room.nameOf(who);
      return h('div.watch-stat',
        h('header.watch-mast.year', h('h2', { 'aria-label': year + ' 年' }, h('b', String(year)), '年'), h('span', at.length ? '看了 ' + at.length + ' 部' + (mins ? '，' + Math.round(mins / 60) + ' 小時' : '') : '沒有寫日期的票根'), iconBtn('chevron-left', '前一年', () => { year--; v.redraw(); }, { disabled: year <= first }), iconBtn('chevron-right', '後一年', () => { year++; v.redraw(); }, { disabled: year >= +now.slice(0, 4) })),
        h('div.watch-piles', { role: 'slider', tabindex: 0, 'aria-label': '每個月看的片子', 'aria-valuemin': 1, 'aria-valuemax': 12, 'aria-valuenow': on, 'aria-valuetext': on + ' 月 ' + byMonth[on - 1].length + ' 部',
          onclick: (e) => { const b = e.currentTarget.getBoundingClientRect(); on = Math.min(12, Math.max(1, Math.ceil((e.clientX - b.left) / b.width * 12))); v.redraw(); }, onkeydown: (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); on = Math.min(12, Math.max(1, on + d)); v.redraw(); } } },
          byMonth.map((l, m) => h('div', { key: m, class: on === m + 1 && 'on' }, h('b.so-num', l.length ? String(l.length) : ''), h('span', { style: { '--n': most } }, l.map((o) => h('i', { key: o.x.id + o.d, style: paper(o.x) }))), h('small', String(m + 1))))),
        h('div.watch-month', { key: 'month' }, byMonth[on - 1].length ? h('div.watch-stubs', byMonth[on - 1].map((o) => h('button.watch-stub', { key: o.x.id + o.d, style: paper(o.x), onclick: () => openFilm(app, o.x.id) }, h('span.a', h('small', o.d.replace(/-/g, '.')), h('b.so-clip2', { 'data-no-hans': '' }, o.x.title)), h('span.b', verdict(app, o.x))))) : h('p', on + ' 月沒有看片子')),
        app.room.others.length ? h('section', { key: 'pair' }, h('header.watch-h', h('h2', '我和' + name), h('span', pair.length ? pair.length + ' 部都打了分' + (same ? '，' + same + ' 部一樣' : '') : '還沒有都打分的片子')),
          app.room.others.length > 1 ? chips(app.room.others.map((p) => [p.id, app.room.nameOf(p.id)]), who, (p) => { who = p; near = null; v.redraw(); }, { line: true, label: '和誰比' }) : null,
          pair.length ? field(pair, name, near, (c) => { near = c; v.redraw(); }, app) : null,
          far.length ? h('div.watch-far', h('h3', '差最多的'), far.map((o) => h('button', { key: o.x.id, onclick: () => openFilm(app, o.x.id) }, bill(o.x, { small: true }), h('b.so-clip', { 'data-no-hans': '' }, o.x.title), h('span', '我 ' + o.a), h('span', name + ' ' + o.b)))) : null) : null,
        strict.length > 1 ? h('section', { key: 'strict' }, h('header.watch-h', h('h2', '誰剪得最嚴')), h('div.watch-hard', strict.slice(0, 12).map((o) => h('div', { key: o.p.id }, avatar(o.p, 28), h('span.l', { role: 'img', 'aria-label': (o.p.me ? '我' : app.room.nameOf(o.p.id)) + '平均 ' + one(o.avg) + ' 分，' + o.n + ' 部' }, h('i', { style: { left: (o.avg - 1) / 9 * 100 + '%' } }, punch(shapeOf(app.room, o.p.id), 18))), h('b.so-num', one(o.avg)))))) : null,
        fav.length ? h('section', { key: 'fav' }, h('header.watch-h', h('h2', '常看的導演')), h('div.watch-fav', fav.map(([n, l]) => h('div', { key: n }, h('b', { 'data-no-hans': '' }, n), h('span', l.slice(0, 5).map((x) => h('button', { key: x.id, 'aria-label': x.title, onclick: () => openFilm(app, x.id) }, bill(x, { small: true })))))))) : null);
    });
  });
}
/** 方格紙：左右是我的分數，上下是對方的；同一格疊在一起，點開看是哪幾部 */
function field(pair, name, near, pick, app) {
  const cell = new Map(); for (const o of pair) { const c = o.a + ',' + o.b; cell.set(c, [...(cell.get(c) || []), o]); }
  const on = near && cell.get(near);
  return h('div.watch-field', h('div.ay', name + '的分數'), h('div.g', { role: 'group', 'aria-label': '左右是我的分數，上下是' + name + '的' },
    svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { class: 'g1', d: Array.from({ length: 11 }, (_, i) => `M${i * 10} 0V100M0 ${i * 10}H100`).join('') }), svg('path', { class: 'g2', d: 'M0 100L100 0' })),
    h('em.a', '只有' + name + '喜歡'), h('em.b', '只有我喜歡'),
    [...cell].map(([c, l]) => { const [a, b] = c.split(',').map(Number); return h('button', { key: c, 'aria-pressed': near === c, 'aria-label': l.map((o) => o.x.title).join('、') + '，我 ' + a + ' 分，' + name + ' ' + b + ' 分', style: { left: (a - 1) * 10 + '%', top: (10 - b) * 10 + '%' }, onclick: () => (l.length === 1 ? openFilm(app, l[0].x.id) : pick(near === c ? null : c)) }, l.slice(0, 3).map((o) => bill(o.x, { bare: true })), l.length > 1 ? h('i', String(l.length)) : null); })),
    h('div.ax', h('span', '1'), h('span', '我的分數'), h('span', '10')),
    on ? h('div.near', on.map((o) => h('button', { key: o.x.id, onclick: () => openFilm(app, o.x.id) }, h('span.so-clip', { 'data-no-hans': '' }, o.x.title)))) : null);
}
