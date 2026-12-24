// 畫室：上面是牆，畫好的掛在掛畫線上；下面是桌子，沒畫完的紙和一疊白紙都在手邊。
import { h, btn, time } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { face, index, about, painters, names, partsOf } from './works.mjs';
import { framed, frameOf, sealLayer } from './frame.mjs';
import { sizeOf } from './paper.mjs';
import { tool } from './art.mjs';
import { turnOf } from './turn.mjs';
import { rng } from './brush.mjs';

const TALL = { tall: 1, wide: .76, square: .84, post: .66, scroll: 1.34 }, SIDE = { tape: 0, black: .29, oak: .1, white: .245, scroll: .2 }, HAN = '一二三四';
const wide = () => document.documentElement.classList.contains('wos-wide');
/** 一排掛得下幾張：照比例算寬，再一起放大縮小剛好排滿 */
function hang(list, W, H, gap) {
  const rows = []; let cur = [], sum = 0; const end = () => { if (!cur.length) return; const room = W - gap * (cur.length - 1), k = Math.min(cur.length > 1 ? 1.18 : 1.06, room / sum); rows.push(cur.map((c) => ({ ...c, w: c.w * k, h: c.h * k }))); cur = []; sum = 0; };
  for (const it of list) { const z = sizeOf(it.data), hh = H * (TALL[it.data.size] || 1), w = hh * z.w / z.h, full = w * (1 + SIDE[frameOf(it)]); if (cur.length && (sum + full + gap * cur.length) * .86 > W) end(); cur.push({ it, w, h: hh, full }); sum += full; } end(); return rows;
}
const tilt = (id) => (rng(parseInt(id.slice(0, 7), 16))() - .5) * 3.2;
/** 桌上那張紙現在怎麼樣：[字, 要不要輪到我] */
export function status(app, it, o) {
  const mode = it.data.mode; if (mode === 'turn') { const t = turnOf(app, it, o.by, o.n); return t === pid() ? ['輪到你', true] : ['等' + app.room.nameOf(t), false]; }
  if (mode === 'fold') { const k = partsOf(it).find((p) => !p.done); if (!k) return ['可以攤開了', true]; const say = '第' + HAN[k.i] + '段'; return !k.by ? [say + '還沒人畫', true] : k.by === pid() ? ['你畫到' + say, true] : [app.room.nameOf(k.by) + '在畫' + say, false]; }
  const now = app.store.now(); if (o.by && o.by !== pid() && now - o.last < 90000) return [app.room.nameOf(o.by) + '正在畫', true]; return [time.ago(o.last), false];
}
/** 接力沒畫完：紙是摺著的，只看得到畫過幾段 */
function folded(app, it) { const z = sizeOf(it.data); return h('span.draw-folded', { style: { aspectRatio: z.w + ' / ' + z.h } }, partsOf(it).map((p) => h('i', { key: p.i, class: [p.done && 'done', !p.done && p.by && 'on'] }, p.done || p.by ? h('span', { 'data-no-hans': '' }, app.room.nameOf(p.by)) : null))); }

export function home(app, { open, take, games }) {
  const s = app.store; let shown = 24, all = false;
  return app.page((v) => {
    v.title('共同畫板', { sub: app.room.title }); v.right(app.more([])); v.el.classList.add('draw-home');
    let W = 0; const ro = new ResizeObserver(() => { const w = v.body.clientWidth; if (w && w !== W) { W = w; v.redraw(); } }); ro.observe(v.body); v.on(() => ro.disconnect());
    v.draw(() => {
      const idx = index(app), list = s.list('canvas').filter((x) => x.data.mode !== 'guess'), hung = list.filter((x) => x.state === 'done').sort((a, b) => (b.data.done?.at || b.changed) - (a.data.done?.at || a.changed)), loose = list.filter((x) => x.state !== 'done').map((it) => ({ it, o: about(idx, it) })).sort((a, b) => b.o.last - a.o.last), G = games(app), big = wide(), pad = big ? 40 : 22, width = (W || v.el.offsetWidth || innerWidth) - pad * 2;
      const rows = hang(hung.slice(0, shown), width, big ? 270 : 196, big ? 44 : 22);
      v.foot(!list.length && !G ? null : h('div.draw-shelf', { key: 'shelf' }, h('button.draw-stack0', { onclick: take, 'aria-label': '拿一張紙' }, h('span.pile', h('i'), h('i'), h('i', tool('pencil'))), h('b', '拿一張紙')),
        G ? h('button.draw-loose.game', { key: 'game', onclick: G.open }, h('span.sheet', G.face), h('b', '你畫我猜'), h('small', { class: G.mine && 'me' }, G.say)) : null,
        loose.slice(0, all ? 200 : 16).map(({ it, o }) => { const [say, me] = status(app, it, o); return h('button.draw-loose', { key: it.id, onclick: () => open(it.id), 'aria-label': (it.title || '還沒有題目') + '，' + say }, h('span.sheet', { style: { '--r': tilt(it.id) + 'deg' } }, it.data.mode === 'fold' ? folded(app, it) : face(app, it)), h('b', { 'data-no-hans': '' }, it.title || (it.data.mode === 'turn' ? '一人一筆' : it.data.mode === 'fold' ? '接力' : '還沒有題目')), h('small', { class: me && 'me' }, say)); }),
        !all && loose.length > 16 ? h('button.draw-rest', { key: 'rest', onclick: () => { all = true; v.redraw(); } }, '還有 ' + (loose.length - 16) + ' 張') : null));
      if (!list.length && !G) return h('div.draw-none', { key: 'none' }, h('div.pic', { 'aria-hidden': 'true' }, h('i.paper'), ['pencil', 'brush', 'marker'].map((t) => h('span', { class: t }, tool(t)))), h('h2', '還沒有畫'), h('p', '拿一張紙，兩個人可以同時畫。'), btn('拿一張紙', take, { kind: 'main' }));
      return [rows.length ? h('div.draw-wall', { key: 'wall' }, rows.map((row) => { const top = Math.max(...row.map((c) => c.h)); return h('div.draw-row', { key: row[0].it.id }, row.map(({ it, w, h: hh }) => { const o = about(idx, it), z = sizeOf(it.data), kind = frameOf(it); return h('button.draw-work', { key: it.id, class: kind, style: { '--cord': Math.round((big ? 34 : 24) + (top - hh) / 2) + 'px' }, onclick: () => open(it.id), 'aria-label': (it.title || '沒有題目') + '，' + names(app, painters(o, it)) }, framed(face(app, it), { px: w, kind, seals: sealLayer(app, it, z) }), h('span.lab', { style: { maxWidth: Math.max(110, w) + 'px' } }, h('b', { 'data-no-hans': '' }, it.title || '沒有題目'), h('small', { 'data-no-hans': '' }, names(app, painters(o, it), 2)))); })); }),
        hung.length > shown ? h('div.draw-morewall', { key: 'more' }, btn('再看 ' + Math.min(24, hung.length - shown) + ' 張', () => { shown += 24; v.redraw(); }, { kind: 'ghost' })) : null)
        : h('div.draw-wall.bare', { key: 'bare' }, h('div.draw-row', h('span.draw-ghost', { 'aria-hidden': 'true' }), h('span.draw-ghost.b', { 'aria-hidden': 'true' })), h('p', '畫好了，就掛到這面牆上。'))];
    });
  });
}
