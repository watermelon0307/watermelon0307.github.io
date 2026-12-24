// 年份接龍：一條麻繩，把作品照年份夾上去。放對的留著，放錯三次就收繩子。
// 下一張是哪一年只有伺服器知道；放上去才會告訴你。
import { h, icon, btn, waiting, broken, avatar, name, nameOf } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { tall, cut, dice, once } from './bits.mjs';

const tilt = (k) => ({ '--t': (dice(k)() * 2.2 - 1.1).toFixed(2) + 'deg' });
/** 夾在繩子上的一張 */
const slip = (x, k, o = {}) => h('div.gm-slip', { key: 's' + k, class: [x.bad && 'bad', o.fresh && 'fresh'], style: tilt(x.name) }, h('time', String(x.year)), h('i.peg'), h('span.p', h('b', x.name), x.form && h('small', x.form)));
const pegs = (miss) => h('span.gm-lives', { role: 'img', 'aria-label': '還可以放錯 ' + (3 - miss) + ' 次' }, [0, 1, 2].map((i) => h('i', { key: i, class: i >= 3 - miss && 'off' })));
const lineOf = (run) => { const d = run?.data || {}; return (d.q || []).map((q, i) => ({ name: q, year: d.y[i], bad: d.bad?.includes(i) })); };

function result(run, { hide } = {}) {
  const list = lineOf(run);
  return h('div.gm-order', { key: 'r' + run.id }, h('div.gm-tally', h('b', String(run.score)), h('span', '張'), h('p', String(run.sub).split('，').map((t) => h('span', t)))),
    list.length && !hide ? h('div.gm-twine.flat', list.map((x, i) => slip(x, i))) : h('p.gm-hush', '排好的順序先不給你看'));
}
const mini = (run) => h('span.gm-dots', { 'aria-hidden': 'true' }, lineOf(run).slice(0, 16).map((x, i) => h('i', { key: i, class: x.bad ? 'no' : 'w8' })));
/** 桌上的那條繩子：掛最近一局的五張，還沒玩過就掛空白的年代 */
function cover({ last }) {
  const all = lineOf(last).filter((x) => !x.bad), show = all.length >= 5 ? [0, 1, 2, 3, 4].map((i) => all[Math.round((i / 4) * (all.length - 1))]) : [1988, 1997, 2006, 2015, '？'].map((year) => ({ year, name: '' }));
  return h('div.gm-rope', { role: 'img', 'aria-label': '夾在繩子上的紙條' }, show.map((x, i) => h('span.hang', { key: i, style: tilt('c' + i + x.year) }, h('i.peg'), h('time', String(x.year)), x.name && tall(cut(x.name, 5)))));
}
function compare(all, { me } = {}) {
  const seen = new Map(); for (const x of all) lineOf(x.run).forEach((t) => { if (!seen.has(t.name)) seen.set(t.name, { ...t, bad: 0, by: 0 }); const s = seen.get(t.name); s.by++; if (t.bad) s.bad++; });
  const deck = [...seen.values()].sort((a, b) => a.year - b.year), order = [...all].sort((a, b) => b.run.score - a.run.score);
  return h('div.gm-versus', order.map((x) => { const own = new Map(lineOf(x.run).map((t) => [t.name, t])); return h('div.gm-lane', { key: x.run.id }, h('div.who', avatar(x.person, 34, { plain: true }), h('b', x.person.id === me ? '我' : name(nameOf(x.person))), h('span', String(x.run.score))), h('div.gm-cells.thin', deck.map((t) => { const m = own.get(t.name); return h('i', { key: t.name, class: !m ? 'none' : m.bad ? 'no' : 'w8' }); }))); }),
    deck.length > 0 && h('div.gm-twine.flat', deck.map((t, i) => slip({ ...t, form: t.bad ? (t.bad === t.by && t.by > 1 ? '都放錯了' : t.bad + ' 個人放錯') : '' }, i))));
}

/** o：{ day, round, run, done(run) } */
function play(stage, o) {
  return stage.push((v) => {
    v.el.classList.add('gm-long'); let run = o.run || null, err = null, at = null, note = '', fresh = null; const id = o.id || uuid();
    const start = async () => { try { const r = await rpc('arcade_start', { p_id: id, p_game: 'order', p_opts: o.day ? { day: true } : {}, p_round: o.round || null }); if (!v.alive) return; err = null; if (r.state === 'done') { await o.done(r, v); return; } run = r; } catch (e) { err = e; } if (!v.alive) return; head(); foot(); v.redraw(); };
    const finish = stage.run(() => o.done(run, v)), line = () => (run.state === 'done' ? lineOf(run).map((x, i) => ({ ...x, n: 'd' + i })) : run.line);
    const put = once(stage, v, async () => {
      if (at == null) return; const r = await rpc('arcade_step', { p_id: run.id, p_ver: run.ver, p_act: 'place', p_data: { i: at } }); if (!v.alive) return;
      const l = r.last || r.data?.last, over = r.state === 'done'; run = r; at = null; fresh = over ? line().find((x) => x.name === l?.name)?.n : l?.n; note = l && !l.ok ? '《' + l.name + '》是 ' + l.year + ' 年，' + (over ? '夾子用完了' : '放回去了') : over ? '十六張都放完了' : '';
      head(); v.redraw.now(); foot(); show('.fresh');
    });
    const show = (sel) => v.inner.querySelector(sel)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const pick = (i) => { if (at === i) { put(); return; } at = i; note = ''; fresh = null; v.redraw.now(); foot(); };
    const head = () => { v.title(o.title || '年份接龍', { sub: run ? '放對 ' + run.score + ' 張' + (run.state === 'done' ? '' : '，剩 ' + run.left + ' 張') : '' }); v.right(run && pegs(run.state === 'done' ? run.data.bad.length : run.miss)); };
    const foot = () => { if (!run || err) { v.foot(); return; } if (run.state === 'done') { v.foot(h('div.gm-hold', { key: 'end' }, h('p.note', { role: 'status' }, note), btn(o.round ? '交出去' : '看成績', finish, { kind: 'main' }))); return; } const n = run.next; v.foot(h('div.gm-hold', { key: 'hold' }, note ? h('p.note', { key: 'note', role: 'status' }, note) : run.line.length === 1 && h('p.note', { key: 'help' }, '這張比較早還是比較晚？點上面的空位'), h('div.gm-slip.held', { key: 'n' + n.n, style: tilt(n.name) }, h('span.p', h('b', n.name), h('small', n.form + '，' + n.genre))), btn(at == null ? '點一個空位' : '放這裡', put, { key: 'put', kind: 'main', disabled: at == null }))); };
    const where = (i) => { const a = run.line[i - 1], b = run.line[i]; return !a ? '放在 ' + b.year + ' 年之前' : !b ? '放在 ' + a.year + ' 年之後' : '放在 ' + a.year + ' 和 ' + b.year + ' 年之間'; };
    const gap = (i) => h('button.gm-gap', { key: 'g' + i, class: at === i && 'on', 'aria-pressed': at === i, 'aria-label': where(i), onclick: () => pick(i) }, h('span', at === i ? h('b', run.next.name) : icon('plus')));
    v.draw(() => { if (!run) return err ? broken(err, () => { err = null; v.redraw(); start(); }) : waiting(); if (run.state === 'done') return h('div.gm-twine.flat', { key: 'line' }, line().map((x) => slip(x, x.n, { fresh: x.n === fresh }))); return h('div.gm-twine', { key: 'line' }, run.line.flatMap((x, i) => [gap(i), slip(x, x.n, { fresh: x.n === fresh })]), gap(run.line.length)); });
    v.el.addEventListener('keydown', (e) => {
      if (!run || run.state === 'done' || stage.layers.length || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault();
      const n = run.line.length, i = at == null ? (e.key === 'ArrowUp' ? n : 0) : Math.max(0, Math.min(n, at + (e.key === 'ArrowUp' ? -1 : 1))); at = null; pick(i); v.inner.querySelectorAll('.gm-gap')[i]?.focus({ preventScroll: true }); show('.gm-gap.on');
    });
    head(); if (run) foot(); else start();
  });
}

const room = {
  title: () => '年份接龍', line: '同樣十六張，看誰放得準', face: (d, run) => cover({ last: run }), pre: () => cover({}),
  sum: (all, nm) => { const top = Math.max(...all.map((x) => x.run.score)), win = all.filter((x) => x.run.score === top); return win.length > 1 ? (win.length === all.length ? '平手，都放對 ' : win.map(nm).join('和') + '都放對 ') + top + ' 張' : nm(win[0]) + '放對 ' + top + ' 張，最多'; }
};
export default { room, key: 'order', name: '年份接龍', line: '照年份夾好，放錯三次就收', daily: '今天的十六張', unit: '張', full: 15, setup: () => null, play, result, mini, cover, compare, stock: (run) => cover({ last: run }), again: (run) => (run.day ? '練習一局' : '再排一局') };
