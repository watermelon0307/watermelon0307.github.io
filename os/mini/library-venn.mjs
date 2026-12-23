// 對照圖：兩個玻璃圓交疊。左邊只有我看過、右邊只有他看過、中間都入坑；圓裡放的是真的作品。首頁的主角和「比對」頁共用。
import { h, svg, icon, btn, empty, section, avatar } from '../social/kit.mjs';
import { pair, val } from './library-core.mjs';
import { mini, cover, namer } from './club-kit.mjs';
import { openList, openWork, openReverse } from './library-pages.mjs';
import { stateName } from '../den/kinds.mjs';

const L = [113, 128], R = [237, 128], r = 112;
let n = 0;
const glass = (dashA, dashB) => { const id = 'lbv' + (++n); return svg('svg.lb-glass', { viewBox: '0 0 350 256', 'aria-hidden': 'true', 'data-so': '' },
  svg('defs', svg('linearGradient', { id: id + 'e', x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', '#9FC1EA'], ['.3', '#C9B6EA'], ['.55', '#F0BFD0'], ['.78', '#EAD9B0'], ['1', '#A9DDD3']].map(([o, c]) => svg('stop', { offset: o, 'stop-color': c }))),
    svg('linearGradient', { id: id + 'f', x1: 0, y1: 0, x2: .5, y2: 1 }, [['0', '#B9D2F2', .5], ['.5', '#DCCBF2', .34], ['1', '#F6CEDB', .42]].map(([o, c, a]) => svg('stop', { offset: o, 'stop-color': c, 'stop-opacity': a })))),
  svg('circle.g', { cx: L[0], cy: L[1], r }), svg('circle.g', { cx: R[0], cy: R[1], r }),
  !dashA && !dashB && svg('path', { d: 'M175 34.700A112 112 0 0 1 175 221.300A112 112 0 0 1 175 34.700Z', fill: `url(#${id}f)` }),
  svg('circle', { cx: L[0], cy: L[1], r, fill: 'none', stroke: `url(#${id}e)`, 'stroke-width': 1.6, 'stroke-dasharray': dashA ? '3 7' : undefined, 'stroke-linecap': 'round' }), svg('circle', { cx: R[0], cy: R[1], r, fill: 'none', stroke: `url(#${id}e)`, 'stroke-width': 1.6, 'stroke-dasharray': dashB ? '3 7' : undefined, 'stroke-linecap': 'round' }),
  // 玻璃上緣的反光
  svg('path.s', { d: 'M38 74A92 92 0 0 1 84 41' }), svg('path.s', { d: 'M266 41A92 92 0 0 1 312 74' }),
  // 手畫的小星
  svg('path.d', { d: 'M175 8.500c.7 4.600 2 6 6.500 6.900c-4.600.9-5.900 2.300-6.500 6.900c-.7-4.600-2-6-6.500-6.900c4.500-.9 5.800-2.300 6.500-6.900' })); };
const fan = (list, k = 3) => h('span.fan', { 'aria-hidden': 'true' }, list.slice(0, k).map((w) => mini(w)));

const gap = (n) => (/^[\x21-\x7e]/.test(n) ? ' ' + n : n);   // 中文後面接英文名字，中間空一格
/** o：{ a, b 兩個人的編號, works, real 用真的名字（存成圖片時）, onpick('left'|'both'|'right') } */
export function venn(app, { a, b, works, real, onpick }) {
  const p = pair(works, a, b), say = real ? (id) => app.room.nameOf(id) : namer(app), part = (key, list, label) => h(onpick ? 'button.p' : 'span.p', { key, class: key, disabled: onpick ? !list.length : undefined, onclick: onpick && (() => onpick(key, list)), 'aria-label': label + ' ' + list.length + ' 部' }, h('b', String(list.length)), h('small.so-clip', label), fan(list));
  return h('div.lb-venn', { key: 'venn' }, h('div.names', [a, b].map((id) => h('span', { key: id }, avatar(app.room.person(id), 26, { plain: true }), h('b.so-clip', { 'data-no-hans': '' }, say(id))))),
    h('div.map', glass(!p.a, !p.b), p.a ? part('left', p.left, '只有' + (real ? gap(say(a)) : a === app.me ? '我' : '這邊')) : h('span.p.left.no', '還沒分享'), p.a && p.b ? part('both', p.both, '都入坑') : null, p.b ? part('right', p.right, real ? '只有' + gap(say(b)) : '只有' + (app.room.direct ? '對方' : '這邊')) : h('span.p.right.no', '還沒分享')));
}

const five = (n) => String(Math.round(n / 2) / 10);
/** 評分差最多的：一條 0–5 的線，兩個人各站一點 */
const scale = (app, list, a, b) => h('div.lb-gaps', { key: 'gaps' }, list.map(({ w, x, y }) => h('button', { key: w.id, onclick: () => openWork(app, w.id) }, h('b.so-clip', { 'data-no-hans': '' }, w.title),
  h('span.rail', h('i.bar', { style: { left: Math.min(x, y) + '%', width: Math.abs(x - y) + '%' } }), h('i.me', { style: { left: x + '%' } }), h('i', { style: { left: y + '%' } })), h('span.num', h('em.me', { 'aria-label': '我' }, five(x)), h('em', { 'aria-label': app.room.nameOf(b) }, five(y))))));

/** 比對：一張可以存成圖片的對照圖 */
export function openPair(app, a, b) {
  const s = app.store;
  return app.page((v) => {
    v.title('比對'); v.right(app.more([], { share: null }));
    const keep = app.run(async () => { const [{ snap }, { save }] = await Promise.all([import('../social/snap.mjs'), import('../social/media.mjs')]); v.el.classList.add('shot'); try { v.redraw.now(); await save(await snap(v.body.querySelector('.lb-sheet'), { scale: 3, bg: true, pad: 20 }), '比對.png', 'image/png'); } finally { v.el.classList.remove('shot'); v.redraw(); } });
    v.draw(() => {
      const works = s.list('work'), p = pair(works, a, b), shot = v.el.classList.contains('shot'), nm = (id) => app.room.nameOf(id), sx = shot ? nm : namer(app); v.foot(p.both.length + p.left.length + p.right.length ? btn('存成圖片', keep, { icon: 'image', block: true }) : null);
      if (!p.a && !p.b) return empty({ title: '兩邊都還沒分享' });
      const strip = (title, list, key, act) => list.length > 0 && section(title, { key, more: shot || list.length < 5 ? null : { label: '全部 ' + list.length, onclick: () => openList(app, { title, ids: list.map((w) => w.id) }) } }, h('div.lb-faces', { class: shot && 'flat' }, list.slice(0, shot ? 4 : 12).map((w) => h('button', { key: w.id, onclick: () => openWork(app, w.id) }, cover(w), h('b.so-clip', { 'data-no-hans': '' }, w.title), act && h('small', act(w))))));
      return h('div.lb-sheet', { key: 'sheet' }, venn(app, { a, b, works, real: shot, onpick: shot ? null : (k, list) => openList(app, { title: { left: '只有' + namer(app)(a), both: '都入坑', right: '只有' + namer(app)(b) }[k], ids: list.map((w) => w.id) }) }),
        strip('都入坑', p.both, 'both', (w) => (val(w, a).s === val(w, b).s ? '都' + stateName(val(w, a).s, { cat: w.data.cat }).replace(/^已/, '') : '進度不同')),
        p.gap.length ? section('看法差最多', { key: 'gap' }, scale(app, p.gap.slice(0, 5), a, b), h('div.lb-key', h('span.me', nm(a)), h('span', nm(b)))) : null,
        strip('都想看', p.want, 'want'),
        strip(sx(b) + '看過，' + sx(a) + '想看', p.fromYou, 'fy'), strip(sx(a) + '看過，' + sx(b) + '想看', p.fromMe, 'fm'),
        !shot && a === app.me && p.rev.length ? section('反向安利', { key: 'rev', note: null, more: { label: '全部 ' + p.rev.length, onclick: () => openReverse(app, b) } }, h('div.lb-faces', p.rev.slice(0, 12).map((w) => h('button', { key: w.id, onclick: () => openWork(app, w.id) }, cover(w), h('b.so-clip', { 'data-no-hans': '' }, w.title))))) : null);
    });
  });
}
