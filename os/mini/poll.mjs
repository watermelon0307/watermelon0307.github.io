// 投票：一張一張的選票。紙上有題目、號次、圈選欄；投完用正字計票。
//   poll/count.mjs   選項、選票、開票的計算（不碰畫面）   poll/ballot.mjs  一張選票、計票紙   poll/form.mjs  新增與修改
// 內容：poll 一個投票（標記 vote；記名又截止才公開的用 late）、option 大家後來加的選項。規則由伺服器守（20270329_warmth_link_dates.sql）
import { h, btn, icon, avatars, css, time } from '../social/kit.mjs';
import { myMark } from './store.mjs';
import { over, box, choices, unpack, count, outcome } from './poll/count.mjs';
import { openPoll, paper, seal, chest, dayOf } from './poll/ballot.mjs';
import { editPoll, KINDS, mini } from './poll/form.mjs';

export default {
  async open(app, item) {
    await css(import.meta.url, './poll.css');
    const s = app.store, read = (x) => { const opts = choices(x, s.list('option', { parent: x.id })), c = count(x, opts), mine = unpack(myMark(x, box(x)), x.data.rank).filter((i) => opts.some((o) => o.i === i)), done = over(x, s.now()); return { x, opts, c, mine, done, hidden: !done && (c.sealed || x.data.show === 'closed' || (x.data.show === 'voted' && !mine.length)) }; };
    app.page((v) => {
      v.el.classList.add('poll-view', 'poll-home'); v.title('投票', { sub: app.room.title }); v.right(app.more(() => [])); let bell = 0, most = 12; v.on(() => clearTimeout(bell));
      v.foot(btn('發起投票', () => editPoll(app), { kind: 'main', icon: 'plus' }));
      // 最近一個要截止的：到點自己翻到下面去
      const arm = (all) => { clearTimeout(bell); const t = Math.min(...all.filter((g) => !g.done && g.x.data.until).map((g) => Date.parse(g.x.data.until) - s.now())); if (t > 0 && t < Infinity) bell = setTimeout(() => (t < 6e4 ? s.refresh(all.filter((g) => !g.done).map((g) => g.x.id)).catch(() => {}) : null, v.redraw()), t < 6e4 ? t + 700 : Math.min(t, 6e4)); };
      const slip = ({ x, opts, c, mine, hidden }) => {
        const faces = c.voted?.map((p) => app.room.person(p)), open = !hidden && mine.length > 0, show = opts.slice(0, opts.length > 4 ? 3 : 4), rest = opts.length - show.length;
        return h('button.poll-slip', { key: x.id, class: [paper(x), mine.length && 'voted'], onclick: () => openPoll(app, x.id), 'aria-label': x.title + '，' + c.n + ' 個人投了' + (mine.length ? '，我投了' : '，我還沒投') + (x.data.until ? '，' + time.left(x.data.until) : '') },
          h('header', h('h3.so-clip2', { 'data-no-hans': '' }, x.title || '投票'), x.data.until && h('small', time.left(x.data.until, '開票中'))),
          h('div.cells', { style: { '--n': show.length + (rest > 0 ? 1 : 0) } }, show.map((o, n) => { const d = o.day && dayOf(o.day), r = c.rows.find((k) => k.i === o.i); return h('span', { key: o.i }, mine.includes(o.i) ? seal(o.i) : h('i.poll-no', String(n + 1)), d ? h('b.d', { class: d.red ? 'red' : d.sat && 'sat' }, h('small', d.m + ' 月'), String(d.d)) : h('b.so-clip2', { 'data-no-hans': '' }, o.text), open && h('em', { class: r.score === c.best && c.best && 'lead' }, String(r.score))); }), rest > 0 && h('span.rest', { key: 'rest' }, h('b', '還有 ' + rest + ' 個'))),
          h('footer', faces?.length ? avatars(faces, 28, 3) : null, h('small', c.n ? c.n + ' 個人投了' : '還沒有人投'), h('span.go', mine.length ? '看結果' : '去投票', icon('chevron-right', 15))));
      };
      const past = ({ x, c, opts }) => { const end = outcome(x, c), d = end.row?.day && dayOf(end.row.day); return h('button.poll-past', { key: x.id, onclick: () => openPoll(app, x.id) }, h('span.x', h('small.so-clip', { 'data-no-hans': '' }, x.title), h('b.so-clip', { 'data-no-hans': '' }, end.row ? (d ? d.m + ' 月 ' + d.d + ' 日 ' + d.w + (d.at ? ' ' + d.at : '') : end.row.text) : end.is === 'tie' ? '平手' : end.is === 'few' ? '人數不夠，不算' : '沒有人投')), h('span.v', end.row ? [h('b', String(end.row.score)), h('small', x.data.rank ? '分' : '票')] : h('small', opts.length + ' 個選項')), icon('chevron-right', 16)); };
      v.draw(() => {
        const all = s.list('poll', { sort: (a, b) => b.made - a.made }).map(read), live = all.filter((g) => !g.done), end = (g) => (g.x.data.until ? Date.parse(g.x.data.until) : Infinity), todo = live.filter((g) => !g.mine.length).sort((a, b) => end(a) - end(b) || b.x.made - a.x.made), voted = live.filter((g) => g.mine.length), done = all.filter((g) => g.done).sort((a, b) => Math.min(end(b), b.x.changed) - Math.min(end(a), a.x.changed)); arm(all);
        if (!all.length) return h('div.poll-first', chest(null), h('h2', '還沒有投過票'), h('p', app.room.direct ? '兩個人拿不定主意的時候，投一下。' : '大家拿不定主意的時候，投一下。'), h('div.poll-kinds.big', KINDS.map(([k, t]) => h('button', { key: k, onclick: () => editPoll(app, null, { kind: k }) }, mini(k), h('span', t)))));
        return [
          todo.length > 0 && h('section.poll-sec', { key: 'todo' }, h('h2', '等你投'), h('div.poll-slips', todo.map(slip))),
          voted.length > 0 && h('section.poll-sec', { key: 'voted' }, h('h2', '投過了，等開票'), h('div.poll-slips', voted.map(slip))),
          done.length > 0 && h('section.poll-sec', { key: 'done' }, h('h2', '開過的票'), h('div.poll-pasts', done.slice(0, most).map(past)), done.length > most && btn('再看幾個', () => { most += 30; v.redraw(); }, { kind: 'text', block: true }))
        ];
      });
    });
    const x = item && s.get(item), up = x?.kind === 'option' ? s.get(x.parent) : x; if (up?.kind === 'poll') openPoll(app, up.id); else if (item) app.toast('那個投票已經不在了');
  },
  brief(app) { const s = app.store, n = s.list('poll', { where: (x) => !over(x, s.now()) && !myMark(x, box(x)) }).length; return n ? n + ' 個投票等你' : ''; }
};
