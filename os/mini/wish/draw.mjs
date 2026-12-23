// 抽一個：晚上不知道做什麼的時候，選幾個條件，搖一搖，從牆上抽一張出來。抽過的先放旁邊，全部抽完才會重來。
import { h, svg, btn, chips, name } from '../../social/kit.mjs';
import { CATS, TAGS, catOf, tagText, mark, size, inside } from './art.mjs';
import { openWish, wants, everyone } from './one.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches, wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 六角的籤筒：籤從上面的小洞滑出來 */
const box = () => svg('svg.wish-lot', { viewBox: '0 0 120 176', 'aria-hidden': 'true', 'data-so': '' },
  svg('clipPath', { id: 'wish-lot-hole' }, svg('path', { d: 'M0-80H120V50H67A7 2.8 0 0 1 53 50H0Z' })),
  svg('path', { class: 'a', d: 'M16 50 36 58V164L16 154Z' }), svg('path', { class: 'c', d: 'M84 58 104 50V154L84 164Z' }), svg('path', { class: 't', d: 'M16 50 36 42H84L104 50 84 58H36Z' }), svg('ellipse', { class: 'h', cx: 60, cy: 50, rx: 7, ry: 2.8 }),
  svg('g', { 'clip-path': 'url(#wish-lot-hole)' }, svg('g', { class: 'st' }, svg('path', { class: 'k', d: 'M56.4 14h7.2v80h-7.2Z' }), svg('path', { class: 'm', d: 'M56.4 14h7.2v9h-7.2Z' }))),
  svg('path', { class: 'b', d: 'M36 58H84V164H36Z' }), svg('path', { class: 'p', d: 'M46 72H74V142H46Z' }), svg('text', { x: 60, y: 96 }, '抽'), svg('text', { x: 60, y: 122 }, '願'));

export function drawOne(app) {
  const s = app.store, f = { tags: [], cat: '' }, out = new Set(), open = s.list('wish', { where: (x) => x.state !== 'done' }), tallest = Math.max(230, ...open.map((x) => size(x, everyone(app, x)).h)) + 16; let got = null, busy = false;
  const pool = () => s.list('wish', { where: (x) => x.state !== 'done' && (!f.cat || catOf(x.data.cat).id === f.cat) && f.tags.every((t) => x.data.tags?.includes(t)) });
  const roll = async () => {
    let p = pool(); if (!p.length || busy) return; if (p.every((x) => out.has(x.id))) out.clear(); p = p.filter((x) => !out.has(x.id) && (x.id !== got?.id || p.length === 1)); if (!p.length) p = pool();
    got = null; busy = true; l.redraw(); foot(); navigator.vibrate?.([12, 60, 12]); if (!still()) await wait(620); if (!l.open) return; got = p[Math.floor(Math.random() * p.length)]; out.add(got.id); busy = false; l.redraw(); foot();
  };
  const slip = (x) => { const z = size(x, everyone(app, x)), c = catOf(x.data.cat), n = wants(app, x), more = [x.data.place].concat(tagText(x)).filter(Boolean); return h('div.wish-got', { key: 'got' + x.id }, h('div.wish-strip.fresh', { class: c.tone, style: { width: z.w + 'px', height: z.h + 'px' } }, inside(app, x, z.t)), h('div.x', h('p', n.length ? [name(n.map((p) => (p.id === app.me ? '我' : app.room.nameOf(p.id))).slice(0, 3).join('、')), n.length > 3 ? '等 ' + n.length + ' 個人' : '', '想做'] : '還沒有人蓋章'), more.map((t, i) => h('p', { key: i, 'data-no-hans': '' }, t)))); };
  const set = (patch) => { Object.assign(f, patch); got = null; l.redraw(); foot(); };
  const l = app.stage.sheet({ title: '抽一個', body: () => { const n = pool().length, x = got && s.get(got.id), cats = CATS.filter((c) => open.some((w) => catOf(w.data.cat) === c));
    return h('div.wish-lots', h('div.wish-draw', { key: 'stage', class: busy && 'go', 'aria-live': 'polite', style: { height: tallest + 'px' } }, x ? slip(x) : box()),
      cats.length > 1 ? h('div.wish-cats.low', { key: 'cat', role: 'group', 'aria-label': '只抽哪一種', style: { gridTemplateColumns: 'repeat(' + cats.length + ', 1fr)' } }, cats.map((c) => h('button', { key: c.id, class: [c.tone, f.cat === c.id && 'on'], 'aria-pressed': f.cat === c.id, onclick: () => set({ cat: f.cat === c.id ? '' : c.id }) }, mark(c.id), h('span', c.label)))) : null,
      chips(TAGS, f.tags, (tags) => set({ tags }), { multi: true, label: '條件', key: 'tags' }),
      h('p.so-note', { key: 'n', role: 'status' }, n ? '籤筒裡有 ' + n + ' 張' : open.length ? '沒有符合的，少選一個條件' : '牆上還沒有願望，先掛幾張')); } });
  const foot = () => l.foot(got ? [btn('再抽一次', roll, { class: 'fit' }), btn('就這個', () => { const id = got.id; l.close(); openWish(app, id); }, { kind: 'main' })] : [btn(busy ? '搖一搖…' : '搖一搖', roll, { kind: 'main', block: true, disabled: busy || !pool().length })]); foot();
}
