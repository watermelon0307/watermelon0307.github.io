// 成分鑑定：填一張十二題的送驗單，加上自己的坑單，印一張像食品包裝背面那樣的成分標示。
// 比例和文字都在 labels.mjs，同樣的答案永遠驗出同樣的結果；存成績的時候坑單的數字由伺服器算。
import { h, svg, btn, avatar, name, nameOf, time } from '../../social/kit.mjs';
import { rpc, uuid, prefs } from '../../social/net.mjs';
import { QUESTIONS, STUFF, analyse } from './labels.mjs';
import { dice, hash, cn, once } from './bits.mjs';
import { tint } from '../goods/tint.mjs';

const DRAFT = 'draft:taste', BOX = ['甲', '乙', '丙', '丁'];

/** 品名那一塊的底色和字：淺的底配深字，深的底配白字，中間的把底調深一點 */
const shade = (c) => { const t = tint(c); return { '--c': t['--hf'], '--co': t['--ho'] }; };
/** 條碼：從答案算出來的，每個人不一樣 */
function bars(seed) { const r = dice(seed), out = []; let x = 0; while (x < 116) { const w = 1 + r(3); out.push(svg('rect', { x, y: 0, width: w, height: 34 })); x += w + 1 + r(3); } return svg('svg', { viewBox: '0 0 118 34', class: 'bars', 'data-so': '', 'aria-hidden': 'true' }, out); }
/** 標籤只印八行：跟主要成分最有關係的先留 */
function lines(d, a) { const top = new Map(a.parts.map((p, i) => [p.k, 9 - i])), rank = a.says.map((s, i) => [i, Object.keys(QUESTIONS[i][1][+d.a[i]][1]).reduce((n, k) => n + (top.get(k) || 0), 0)]).sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 8).map((x) => x[0]).sort((x, y) => x - y); return rank.map((i) => a.says[i]); }
/** 一張標示。d：{ a, name, w } */
export function label(d, o = {}) {
  const a = analyse(d), no = String(hash(d.a + d.name) % 9000000 + 1000000);
  return h('section.gm-label', { key: o.key || 'label', style: shade(a.ink), 'aria-label': (d.name || '') + '的成分標示' },
    h('header', h('small', '品名'), h('h2', a.kind), d.name && h('p', { 'data-no-hans': '' }, d.name)),
    h('div.facts', h('h3', '成分'), h('p.unit', h('span', '每一份量 1 個人'), h('span', '請勿拆售')), h('ol', a.parts.map((p, i) => h('li', { key: p.name, class: i === 0 && 'top' }, h('span', p.name), h('b', String(p.pct), h('small', '%')))))),
    h('dl', lines(d, a).map(([k, t]) => [h('dt', { key: k }, k), h('dd', { key: k + '-' }, t)])),
    a.facts.length > 0 && h('div.lots', [...a.facts].sort((x, y) => (x[1].length > 7) - (y[1].length > 7)).map(([k, t]) => h('p', { key: k, class: t.length > 7 && 'wide' }, h('span', k), h('b', t)))),
    a.note && h('p.memo', a.note),
    h('footer', h('div', bars(no), h('small', no.replace(/(.)(...)(...)/, '$1 $2 $3'))), h('span.pass', h('b', '合格'), h('small', o.at ? time.date(o.at) : ''))));
}
const result = (run) => label(run.data, { key: 'r' + run.id, at: run.done || run.at });
const strip = (d) => { if (!d) return h('span.gm-lmini.none', { 'aria-hidden': 'true' }, h('b', '待驗'), h('i.bar'), [0, 1, 2, 3, 4].map((i) => h('span', { key: i }, h('i', '　'), h('em', '？'))), h('i.bar.thin'), h('u'), h('u'), h('u'), bars('none')); const a = analyse(d); return h('span.gm-lmini', { style: shade(a.ink), 'aria-hidden': 'true' }, h('b', a.kind), h('i.bar'), a.parts.slice(0, 5).map((p, i) => h('span', { key: i, style: { '--w': p.pct } }, h('i', p.name), h('em', String(p.pct)))), h('i.bar.thin'), h('u'), h('u'), h('u'), bars(d.a + d.name)); };
const mini = (run) => strip(run.data);
const cover = ({ last }) => strip(last?.data || { a: '013022130213', name: '樣品', w: {} });

/** 兩張以上的標示：先講像不像，再一張一張看 */
function compare(all, { me: mine } = {}) {
  const who = (x) => (x.person.id === mine ? '我' : name(nameOf(x.person))), got = all.map((x) => analyse(x.run.data)), order = all.map((x, i) => [x, got[i]]).sort((a, b) => (b[0].person.id === mine) - (a[0].person.id === mine));
  const both = all.length === 2 ? got[0].parts.filter((p) => p.k && got[1].parts.some((q) => q.k === p.k)).map((p) => p.name) : [], same = all.length === 2 ? QUESTIONS.map(([q, o], i) => (all[0].run.data.a[i] === all[1].run.data.a[i] ? [q, o[+all[0].run.data.a[i]][0]] : null)).filter(Boolean) : [];
  const tops = {}; for (const g of got) tops[g.parts[0].k] = (tops[g.parts[0].k] || 0) + 1; const most = Object.entries(tops).sort((a, b) => b[1] - a[1])[0];
  return h('div.gm-lab2', all.length === 2 ? h('p.gm-same', same.length ? ['十二題有 ', h('b', String(same.length)), ' 題選了一樣的'] : '十二題沒有一題選一樣的', both.length > 0 && h('small', '都驗出' + both.join('、'))) : h('p.gm-same', most[1] > 1 ? '最多人的主要成分是' + STUFF[most[0]][0] : '每個人的主要成分都不一樣'),
    h('div.gm-rack', { tabindex: '0', role: 'group', 'aria-label': '每個人的標示' }, order.map(([x]) => h('div', { key: x.run.id }, h('p.who', avatar(x.person, 28, { plain: true }), h('b', who(x))), label(x.run.data, { at: x.run.at || x.at })))),
    same.length > 0 && h('dl.gm-both', same.map(([q, t]) => [h('dt', { key: q }, q), h('dd', { key: q + '-' }, t)])));
}

/** 送驗單。o：{ round, done(run) } */
function play(stage, o) {
  return stage.push((v) => {
    v.el.classList.add('gm-mid'); let a = prefs.peek(DRAFT) || '', at = a.length, moving = 0, id = null, sent = ''; if (at > 11) at = 11;
    const put = (x) => { a = x; prefs.set(DRAFT, a || null, 900); };
    const send = once(stage, v, async () => { if (sent !== a) { sent = a; id = uuid(); } const w = await rpc('arcade_taste'), run = await rpc('arcade_save', { p_id: id, p_game: 'taste', p_data: { a, sub: analyse({ a, w }).sub }, p_round: o.round || null }); if (!v.alive) return; await o.done(run, v); prefs.set(DRAFT, null); });
    const pick = (i) => { if (moving) return; put(a.slice(0, at) + i + a.slice(at + 1)); v.redraw.now(); foot(); if (at < 11) { moving = setTimeout(() => { moving = 0; if (!v.alive) return; at++; v.redraw.now(); foot(); v.inner.querySelector('.gm-form [role=radiogroup]')?.focus({ preventScroll: true }); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240); } };
    const foot = () => { const all = a.length === 12; v.foot(at > 0 && btn('上一題', () => { at--; v.redraw(); foot(); }, { key: 'prev', class: 'fit' }), all ? btn('送驗', send, { key: 'send', kind: 'main' }) : h('p.gm-tip', { key: 'tip' }, '憑第一個念頭選就好')); };
    v.title(o.title || '成分鑑定', { sub: '送驗單' });
    v.draw(() => { const [q, opts] = QUESTIONS[at]; return h('section.gm-form', { key: 'form' }, h('header', h('h2', '送驗單'), h('ol', { 'aria-hidden': 'true' }, Array.from({ length: 12 }, (_, i) => h('li', { key: i, class: [i === at && 'on', a[i] != null && 'got'] }, a[i] != null ? BOX[+a[i]] : '')))),
      h('div.q', { key: 'q' + at }, h('small', '第' + cn(at + 1) + '項'), h('h3', q), h('div', { role: 'radiogroup', tabindex: '-1', 'aria-label': q }, opts.map(([t], i) => h('button', { key: i, role: 'radio', 'aria-checked': a[at] === String(i), onclick: () => pick(i) }, h('i', { 'aria-hidden': 'true' }, a[at] === String(i) ? svg('svg', { viewBox: '0 0 24 24', 'data-so': '' }, svg('path', { d: 'M4 13.500c2.200 1.600 3.900 3.600 5.300 6.300C12 12.500 15.600 7 21.500 2.500', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) : ''), h('span', t)))))); });
    v.el.addEventListener('keydown', (e) => { if (/^[1-4]$/.test(e.key) && !stage.layers.length) { e.preventDefault(); pick(+e.key - 1); } else if (e.key === 'Backspace' && at > 0) { e.preventDefault(); at--; v.redraw(); foot(); } });
    foot(); v.on(() => clearTimeout(moving));
  });
}
export const half = () => (prefs.peek(DRAFT) || '').length;
export function kindOf(run) { return analyse(run.data).kind; }
const room = {
  title: () => '成分鑑定', line: '每個人驗一份，並排著看', face: (d, run) => strip(run?.data), pre: () => h('div.gm-sample', { key: 'pre' }, strip(null)),
  sum: (all, nm) => { if (all.length > 2) { const n = {}; for (const x of all) { const k = kindOf(x.run); n[k] = (n[k] || 0) + 1; } const [k, c] = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return c > 1 ? c + ' 個人都是' + k : all.length + ' 個人，驗出 ' + Object.keys(n).length + ' 種人'; } if (all.length < 2) return nm(all[0]) + '是' + kindOf(all[0].run); const s = [...all[0].run.data.a].filter((c, i) => c === all[1].run.data.a[i]).length; return '十二題有 ' + s + ' 題選了一樣的'; }
};
export default { room, key: 'taste', name: '成分鑑定', line: '十二題送驗，印一張你的成分標示', setup: () => h('div.gm-sample', { key: 'sample' }, cover({})), play, result, mini, cover, compare, again: () => '重新送驗' };
