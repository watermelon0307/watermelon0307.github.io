// 時間膠囊：一塊地的剖面。越久以後才能打開的，埋得越深；到日子的浮上來，拆過的掛在地面上晾著。
// 寫信 capsule/write、拆信 capsule/open、畫的東西 capsule/art；資料與規則見 capsule/data。
import { h, css, btn, time } from '../social/kit.mjs';
import { called, say, zh, frozen, onWide, wide, moreBelow } from './keep.mjs';
import { Ground, count } from './capsule/data.mjs';
import { envelope, edge, grass, bits, roots, fossil, clods, rope, hole } from './capsule/art.mjs';
import { openWrite } from './capsule/write.mjs';
import { openLetter, openSealed, openShelf, hung } from './capsule/open.mjs';

const LAYERS = [[31, '今天'], [366, '一個月'], [1096, '一年'], [3653, '三年'], [Infinity, '十年']];   // [這一層最多幾天, 上緣寫什麼]
const depth = (days) => LAYERS.findIndex(([n]) => days < n);
const tilt = (id) => ((id.charCodeAt(0) + id.charCodeAt(2)) % 9) - 4;

export default {
  async open(app, item) {
    await Promise.all([css(import.meta.url, './keep.css'), css(import.meta.url, './capsule.css')]); const g = new Ground(app); let limit = 40;
    const write = () => openWrite(app, g, (id) => { const x = g.get(id); if (x) app.toast(say`埋好了，${time.fullDate(x.opens)}打開`); });
    app.page((v) => {
      v.el.classList.add('cap', 'cap-dig'); v.title('時間膠囊', { sub: app.room.title }); v.on(onWide(() => v.redraw()));
      v.draw(() => {
        g.peek().then((did) => { if (did && v.alive) v.redraw(); }); const free = !frozen(app), deep = g.buried(), old = g.opened(), ripe = g.fresh(), shown = deep.slice(0, limit), hangs = old.filter((x) => !ripe.includes(x)), next = deep[0], layers = LAYERS.map(() => []), W = wide() ? 700 : 400; shown.forEach((x) => layers[depth(g.days(x))].push(x)); let no = 0;
        v.right(app.more(() => [hangs.length && { icon: 'mail', label: '已經打開的', sub: hangs.length + ' 封', run: () => openShelf(app, g) }, ripe.length && free && { icon: 'feather', label: '寫一封信', run: write }])); v.foot(edge(8), ripe.length ? btn('拆開', () => openLetter(app, g, ripe[0].id), { kind: 'main', block: true }) : free ? btn('寫一封信', write, { kind: 'main', block: true }) : null);
        const bed = (x) => { const [n, u] = count(g.days(x), x.opens), i = no++; return h('button.cap-item', { key: x.id, class: [i % 2 && 'flip', x.busy && 'busy'], style: { '--t': tilt(x.id) + 'deg' }, 'aria-label': say`${g.title(x)}，${g.line(x)}，${time.fullDate(x.opens)}打開`, onclick: () => openSealed(app, g, x.id) }, h('span.env', envelope(x.data.wax, { name: app.room.nameOf(x.author) }), clods(i)), h('span.t', h('b.so-clip2', { 'data-no-hans': '' }, g.title(x)), h('small.so-clip2', { 'data-no-hans': '' }, g.line(x)), h('span.n', h('i', n), h('em', u)), h('time', time.fullDate(x.opens)))); };
        const top = ripe[0], also = ripe.slice(1);
        return [h('div.cap-sky', { key: 'sky' }, !free && h('p.kp-only', '你們現在不是好友，還是可以看，不能寫。'),
          top ? h('div.cap-ripe', { key: top.id }, h('h2', { 'data-no-hans': '' }, say`${called(app, top.author)}寫給${g.whom(top)}的信`), h('p', g.kept(top) ? say`到日子了，放了 ${g.kept(top)} 天` : '到日子了，今天才埋的'), h('button', { 'aria-label': '拆開「' + g.title(top) + '」', onclick: () => openLetter(app, g, top.id) }, envelope(top.data.wax, { name: app.room.nameOf(top.author) })), also.length ? h('div.also', also.slice(0, 6).map((x) => h('button', { key: x.id, 'aria-label': '拆開「' + g.title(x) + '」', onclick: () => openLetter(app, g, x.id) }, envelope(x.data.wax, { name: app.room.nameOf(x.author) })))) : null)
            : [h('div.cap-say', { key: 'say' }, h('h2', deep.length ? '土裡有' + zh(deep.length, '封信') : old.length ? '都打開了' : '還沒有埋東西'), h('p', next ? (g.days(next) ? say`最近的一封，再過 ${g.days(next)} 天` : say`最近的一封，今天 ${time.clock(next.opens)}`) : old.length ? '再寫一封給以後的人吧。' : '寫一封信，選好哪一天才能打開。')),
              hangs.length ? h('div.cap-line', { key: 'line' }, h('div.w', { style: { '--n': Math.min(hangs.length, 9) + (hangs.length > 9 ? 1 : 0) } }, rope(), hangs.slice(0, 9).map((x, i, l) => { const k = (i + .5) / (l.length + (hangs.length > 9 ? 1 : 0)); return hung(app, g, x, { y: Math.round(96 * k * (1 - k)) }); }), hangs.length > 9 && h('button.cap-all', { key: 'all', onclick: () => openShelf(app, g) }, '全部', h('b', hangs.length), '封'))) : null],
          grass(W)),
        h('div.cap-ground', { key: 'ground' }, LAYERS.map(([, label], n) => h('section.cap-soil', { key: n, class: ['d' + n, !layers[n].length && (n || deep.length || old.length) && 'thin'], 'aria-label': layers[n].length ? label + '以後打開的' : undefined }, edge(n), n ? bits(n, W) : roots(W), n === 4 && fossil(), h('span.cap-depth', label), layers[n].map(bed), !n && !deep.length && !old.length && free ? h('button.cap-hole', { key: 'hole', onclick: write }, hole(), h('span', '第一封埋在這裡')) : null)),
          deep.length > limit && moreBelow(() => { limit += 40; v.redraw(); }))];
      });
    });
    if (item) { const x = g.get(item.id || item); if (x) openLetter(app, g, x.id); else app.toast('這封信已經不在了'); }
  },
  brief(app) {
    const g = new Ground(app), f = g.fresh()[0]; if (f) return '有一封信可以打開了'; const n = g.buried()[0]; return !n ? '' : g.days(n) ? say`再過 ${g.days(n)} 天` : say`今天 ${time.clock(n.opens)} 打開`;
  }
};
