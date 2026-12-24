// 拿一張紙：先看怎麼畫，再挑紙。上面那張就是等一下要畫的紙，選了什麼馬上看得到。
import { h, svg, btn, input, segmented } from '../../social/kit.mjs';
import { prefs, pid } from '../../social/net.mjs';
import { SIZES, PAPERS, url } from './paper.mjs';
import { paperChip } from './desk.mjs';

const L = (d, c, w = 3) => svg('path', { d, fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
// 四種玩法的示意，畫在紙上：兩枝筆一起、一筆一筆換顏色、摺起來只露出邊、蓋著的題目
const HOW = {
  free: ['一起畫', '同時畫在同一張紙上。', () => [L('M10 46c10-22 22-24 28-8s16 16 22-6', '#3B4657'), L('M54 62c8-4 14-16 10-26s6-22 20-20', '#C4523B')]],
  turn: ['一人一筆', '一次一筆，輪流畫，不能擦。', () => [L('M14 58 34 22', '#3B4657'), L('M34 22 56 54', '#C4523B'), L('M22 44h26', '#3B4657'), L('M62 56c0-20 20-20 20-4s-18 14-18 2', '#C4523B')]],
  fold: ['接力', '紙摺起來，只看得到上一段的邊。', () => [svg('path', { d: 'M0 26h96M0 52h96', stroke: '#B9BDC4', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }), L('M38 26c-8-14 28-14 20 0', '#3B4657'), L('M38 26c-4 8-12 14-8 26M58 26c4 8 12 14 8 26', '#C4523B'), L('M30 52c2 8 0 14-4 18M66 52c-2 8 0 14 4 18', '#7A8596')]],
  guess: ['你畫我猜', '一個人畫題目，其他人猜。', () => [L('M20 56c-6-20 8-34 22-32s18 20 8 30-20 6-20-4', '#3B4657'), svg('text', { x: 72, y: 54, 'font-size': 40, 'font-weight': 700, 'text-anchor': 'middle', fill: '#C4523B', style: { fontFamily: 'var(--serif)' } }, '？')]]
};
const LAYER = { La1: { n: '圖層一', o: 100, z: 1 } };

export function fresh(app, { made, guess }) {
  const s = app.store, f = { mode: 'free', paper: 'white', size: 'tall', goal: 40, n: 3, ...prefs.peek('draw.new', {}) }; let title = '';
  return app.push((v) => {
    v.title('拿一張紙'); v.el.classList.add('draw-new'); const typed = input({ value: '', max: 40, placeholder: '題目，想到再寫也可以', label: '題目', oninput: (t) => { title = t; } });
    const pick = (p) => { Object.assign(f, p); if (f.mode === 'fold' && f.size === 'wide') f.size = 'tall'; prefs.set('draw.new', { mode: f.mode, paper: f.paper, size: f.size, goal: f.goal, n: f.n }, 1500); v.redraw(); };
    const start = app.run(async () => {
      if (f.mode === 'guess') { v.close(); guess(); return; }
      const people = app.room.people.map((p) => p.id).sort((a, b) => (a === pid() ? -1 : b === pid() ? 1 : a < b ? -1 : 1)).slice(0, 12), data = { mode: f.mode, paper: f.paper, size: f.size, ...LAYER, ...(f.mode === 'turn' ? { order: people, goal: f.goal } : f.mode === 'fold' ? { n: f.n } : {}) };
      const p = s.add('canvas', { title: title.trim(), data, pos: s.after(s.list('canvas')) }); await p; if (v.alive) v.close(); made(p.id);
    });
    v.draw(() => {
      const [, w, hh] = SIZES[f.size], dark = PAPERS[f.paper].dark, square = f.mode === 'guess'; v.foot(btn(square ? '去出題' : '開始畫', start, { kind: 'main', block: true }));
      return [
        h('div.draw-hold', { key: 'hold' }, h('div.sheet', { class: dark && 'dark', style: { aspectRatio: square ? '1' : w + ' / ' + hh, backgroundImage: url(square ? 'white' : f.paper), '--tall': square ? 1 : Math.min(1, hh / 1600) } }, f.mode === 'fold' ? Array.from({ length: f.n - 1 }, (_, i) => h('i', { key: i, style: { top: ((i + 1) / f.n) * 100 + '%' } })) : null, square ? h('b.q', '？') : null)),
        h('div.draw-how', { key: 'how', role: 'radiogroup', 'aria-label': '怎麼畫' }, Object.entries(HOW).map(([k, [name, , art]]) => h('button', { key: k, role: 'radio', 'aria-checked': f.mode === k, onclick: () => pick({ mode: k }) }, h('span.pv', svg('svg', { viewBox: '0 0 96 78', 'data-so': '', 'aria-hidden': 'true' }, art())), h('b', name)))),
        h('p.draw-say', { key: 'say', role: 'status' }, HOW[f.mode][1]),
        f.mode === 'turn' ? h('div.draw-set', { key: 'goal' }, h('b', '畫到幾筆'), segmented([[20, '20'], [40, '40'], [80, '80'], [0, '不限']], f.goal, (goal) => pick({ goal }), { label: '畫到幾筆' })) : null,
        f.mode === 'fold' ? h('div.draw-set', { key: 'n' }, h('b', '分成幾段'), segmented([[2, '兩段'], [3, '三段'], [4, '四段']], f.n, (n) => pick({ n }), { label: '分成幾段' })) : null,
        square ? null : h('div.draw-sizes', { key: 'size', role: 'radiogroup', 'aria-label': '大小' }, Object.entries(SIZES).filter(([k]) => f.mode !== 'fold' || k !== 'wide').map(([k, [name, a, b]]) => h('button', { key: k, role: 'radio', 'aria-checked': f.size === k, onclick: () => pick({ size: k }) }, h('i', { style: { width: (a / 1800) * 46 + 'px', height: (b / 1800) * 46 + 'px' } }), h('span', name)))),
        square ? null : h('div.draw-papers.row', { key: 'paper' }, Object.entries(PAPERS).map(([k, p]) => paperChip(k, p, k === f.paper, () => pick({ paper: k })))),
        square ? null : h('div.draw-set', { key: 'title' }, typed)
      ];
    });
      });
}
