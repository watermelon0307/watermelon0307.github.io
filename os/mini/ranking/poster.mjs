// 海報：把一整年的結果排成一張活版印刷的大報。字的大小跟著名字的長短走，每一行都撐滿版心。
import { h, btn, icon } from '../../social/kit.mjs';
import { snap } from '../../social/snap.mjs';
import { outSheet } from '../collage/out.mjs';
import { day, names, wide, zh } from './words.mjs';
import { fit, ink, inks, name, number, yearOf } from './press.mjs';
import { who } from './year.mjs';

const first = (r) => r.list.filter((x) => x.r === 1), rest = (r) => r.list.filter((x) => x.r > 1).slice(0, 3);
/** 排版：第一項是頭條；接下來兩個名字都短的並排，長的自己一欄 */
export function layout(list) {
  const out = [], short = (r) => r && first(r).length === 1 && wide(first(r)[0].t) <= 6.4; let i = 0;
  if (list.length) out.push([list[i++]]);
  while (i < list.length) if (short(list[i]) && short(list[i + 1])) { out.push([list[i], list[i + 1]]); i += 2; } else out.push([list[i++]]);
  return out;
}
export function sheet(app, y, { w, cw, flip }) {
  const { poll } = app, res = (poll.results(y) || []).filter((r) => r.list.length), voters = poll.voters(y), M = Math.round(w * .06), W = w - M * 2, votes = res.reduce((n, r) => n + r.n, 0);
  const item = (r, width, max, i) => { const win = first(r), many = win.length > 1; return h('section', { key: r.aw.id, class: !i && 'top' }, h('h3', h('span', { 'data-no-hans': '' }, r.aw.title), h('i'), h('em', many ? '並列' : win[0].p + ' 分')), win.slice(0, 3).map((x) => h('b', { key: x.id, 'data-no-hans': '' }, fit(x.t, { width, max: many ? max * .6 : max, min: width < 200 ? 17 : 24, rows: width < 200 ? 5 : many ? 11 : 8 }))), max > 50 && rest(r).length ? h('p', { 'data-no-hans': '' }, rest(r).map((x) => h('span', { key: x.id }, h('i', String(x.r)), x.t))) : null); };
  return h('article.ranking-ps', { key: 'ps', class: ['ranking-i-' + cw, flip && 'flip'], style: { width: w + 'px', '--m': M + 'px', '--w': w + 'px', '--yy': number(yearOf(y), W).toFixed(1) + 'px' }, 'aria-label': y.title + '的海報' },
    h('header', h('span', { 'data-no-hans': '' }, app.room.title), h('span', day(y.vault?.at || poll.until(y) || y.changed) + '開票')), h('div.yr', Array.from(yearOf(y), (c, i) => h('i', { key: i }, c))), h('h2', { 'data-no-hans': '' }, fit(name(y), { width: W, max: 46, min: 20, rows: 12 })),
    layout(res).map((row, i) => h('div.rw', { key: row[0].aw.id, class: [!i && 'hero', row.length > 1 && 'two'] }, row.map((r) => item(r, !i ? W - M * 1.4 : row.length > 1 ? (W - 32) / 2 : W, !i ? 104 : row.length > 1 ? 48 : W * .29, i)))),
    h('footer', h('p', { 'data-no-hans': '' }, `${zh(voters.length)}個人，${votes} 張票。`, h('br'), names(voters.map((p) => (p === app.me ? app.room.nameOf(p) : who(app, p))), 12)), h('u', { 'aria-hidden': 'true' }, '榜')));
}

export function openPoster(app, id, replace = false) {
  const { store: s, poll } = app; let cw = null, flip = false;
  return app.push((v) => {
    v.on(poll.on(() => v.redraw())); v.title(app.meta.name, { sub: '海報' }); v.el.classList.add('ranking-print');
    const out = () => { const y = s.get(id), el = v.inner.querySelector('.ranking-ps'); if (el) outSheet(app, { title: '印出來', name: y.title, item: y, card: '點了看每一項的名次', make: () => snap(el, { scale: 1080 / el.offsetWidth, canvas: true }) }); };
    v.draw(() => {
      const y = s.get(id); if (!y) { v.foot(); return h('div.so-empty', h('h2', '這份榜單已經收掉了')); } cw ||= ink(y);
      if (!poll.results(y)) { v.foot(); return h('div.ranking-wait', { role: 'status' }, '正在開票'); }
      v.foot(btn('存起來、傳出去', out, { kind: 'main', key: 'out' }));
      const wideTone = document.documentElement.classList.contains('wos-wide'), w = Math.min((v.el.clientWidth || 390) - (wideTone ? 56 : 40), 460);
      return h('div.ranking-pr', { key: 'pr' }, sheet(app, y, { w, cw, flip }),
        h('div.op', { key: 'op' }, inks(cw, (k) => { cw = k; v.redraw.now(); }), h('button.fl', { 'aria-pressed': flip, onclick: () => { flip = !flip; v.redraw.now(); } }, icon(flip ? 'check' : 'circle'), '滿版上墨')));
    });
  }, null, { replace });
}
