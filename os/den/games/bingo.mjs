// 賓果：兩色套印的卡片，說中你的就用賓果筆蓋一下。八張現成的，也可以自己寫二十四格。
// 蓋過的章跟著帳號走，隨時回來接著蓋；要傳給別人的時候才交給伺服器數線。
import { h, svg, icon, btn, iconBtn, textBtn, input, avatar, name, nameOf } from '../../social/kit.mjs';
import { prefs, uuid, rpc } from '../../social/net.mjs';
import { BOARDS, OWN, FREE, square, linesOf, blank } from './boards.mjs';
import { dice, width } from './bits.mjs';

const keyFor = (board) => 'bingo:' + board, ownKey = (id) => 'bingo-own:' + id;
const meta = (d) => BOARDS[d.board] || Object.assign({ title: d.title || '自製的' }, OWN);
const count = (m) => [...m].filter((c, i) => c === '1' && i !== FREE).length;
/** 蓋了幾格、幾條線 */
export const tally = (m) => { const n = count(m), l = linesOf(m).length; return !n ? '還沒蓋' : '蓋了 ' + n + ' 格' + (l ? '，' + l + ' 條線' : ''); };

/* ---------- 墨 ---------- */
// 賓果筆的筆頭，每張卡一種；都畫在 48×48 裡
const TIP = {
  star: 'M24 2.6 30.4 17l15.4 1.7-11.4 10.6 3.1 15.3L24 37 10.5 44.6l3.1-15.3L2.2 18.7 17.6 17Z', ticket: 'M4 10h40v9.5a4.8 4.8 0 0 0 0 9.4V38H4v-9.1a4.8 4.8 0 0 0 0-9.4Z', cross: 'M16 4h16v12h12v16H32v12H16V32H4V16h12Z',
  ring: 'M24 3a21 21 0 1 0 0 42 21 21 0 0 0 0-42Zm0 13a8 8 0 1 1 0 16 8 8 0 0 1 0-16Z', moon: 'M30 3.5A21 21 0 1 0 44.6 32 17.4 17.4 0 0 1 30 3.5Z', book: 'M4 9c8-3 15-2 20 2.5C29 7 36 6 44 9v29c-8-3-15-2-20 2.5C19 36 12 35 4 38Z',
  heart: 'M24 43C10 32.5 3.5 25 3.5 16.4 3.5 9.6 8.6 5 14.4 5 18.600 5 22 7.300 24 11c2-3.700 5.400-6 9.600-6 5.800 0 10.900 4.600 10.900 11.400C44.500 25 38 32.500 24 43Z', burst: 'M24 2l5 10.500 9.900-6.200-1.700 11.500L48 21l-8.700 6.900 6 10-11.600-.7L30 48l-6-9.600L18 48l-3.700-10.800-11.600.7 6-10L0 21l10.800-3.200L9.100 6.300 19 12.500Z'
};
/** 蓋下去的一筆：歪一點、中間淡一點，每次蓋都不完全一樣 */
function dab(mark, seed, cls) {
  const r = dice(seed), a = r() * 34 - 17, x = r() * 5 - 2.5, y = r() * 5 - 2.5, k = .94 + r() * .14;
  return svg('svg', { class: 'dab ' + (cls || ''), viewBox: '0 0 48 48', 'data-so': '', 'aria-hidden': 'true' }, svg('g', { transform: `translate(${(24 + x).toFixed(1)} ${(24 + y).toFixed(1)}) rotate(${a.toFixed(0)}) scale(${k.toFixed(2)}) translate(-24 -24)` },
    svg('path', { d: TIP[mark], opacity: .52 }), svg('path', { d: TIP[mark], opacity: .4, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }), svg('ellipse', { cx: 19 + r(9), cy: 28 + r(6), rx: 13, ry: 9, opacity: .16 })));
}
/** 連成線：麥克筆畫過去的一筆，手會抖 */
function stroke(line, i) {
  const r = dice('l' + i), p = (n) => [(n % 5) * 20 + 10, Math.floor(n / 5) * 20 + 10], [ax, ay] = p(line[0]), [bx, by] = p(line[4]), dx = (bx - ax) / 80, dy = (by - ay) / 80, w = () => r() * 3 - 1.5;
  return svg('path', { d: `M${(ax - dx * 7 + w()).toFixed(1)} ${(ay - dy * 7 + w()).toFixed(1)}Q${((ax + bx) / 2 + w() * 1.6).toFixed(1)} ${((ay + by) / 2 + w() * 1.6).toFixed(1)} ${(bx + dx * 7 + w()).toFixed(1)} ${(by + dy * 7 + w()).toFixed(1)}`, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.1, 'stroke-linecap': 'round' });
}

/** 一張卡。d：{ board, own, title, marks }。o.tap(i)：可以蓋；o.edit(i)、o.at：正在寫的卡；o.over：另一個人的（兩色疊著看）；o.many：[每格幾個人]，o.of 共幾個人 */
export function sheet(d, o = {}) {
  const b = meta(d), m = d.marks || blank(), title = [...b.title], five = title.length === 3, done = o.edit ? [] : linesOf(m), seed = d.board + (d.title || '');
  const cell = (i) => {
    const t = i === FREE ? (BOARDS[d.board]?.free || '免費') : square(d.board, d.own, i), on = m[i] === '1', two = o.over?.[i] === '1', n = o.many?.[i] || 0, long = width(t);
    const kids = [i === FREE ? svg('svg', { class: 'free', viewBox: '0 0 48 48', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: TIP[b.mark], fill: 'currentColor' })) : null, h('span', { class: long > 8.4 ? 'xs' : long > 6 ? 'sm' : '' }, t || (o.edit ? icon('plus') : '')), o.many ? n > 0 && h('i.many', { style: { '--k': (n / o.of).toFixed(2) } }, String(n)) : i !== FREE && [on && dab(b.mark, seed + i, o.over && 'one'), two && dab(b.mark, seed + i + 'b', 'two')]];
    const cls = [(i % 2 === 0) && 'tint', i === FREE && 'mid', o.at === i && 'at'];
    return o.tap && i !== FREE ? h('button', { key: i, class: cls, 'aria-pressed': on, tabindex: i === (o.focus ?? 0) ? 0 : -1, 'aria-label': t, onclick: (e) => o.tap(i, e) }, kids) : o.edit && i !== FREE ? h('button', { key: i, class: cls, 'aria-label': '第 ' + (i < FREE ? i + 1 : i) + ' 格' + (t ? '：' + t : '，還沒寫'), 'aria-current': o.at === i || undefined, onclick: () => o.edit(i) }, kids) : h('div', { key: i, class: cls }, kids);
  };
  return h('section.gm-bingo', { key: o.key || 'card', style: { '--a': b.ink[0], '--b': b.ink[1], '--s': b.stamp }, 'aria-label': b.title + '賓果' },
    h('h2', { class: five ? 'five' : 'one', style: five ? null : { '--f': Math.min(46, 300 / (width(b.title) + 2)).toFixed(0) + 'px' } }, five ? [...b.title + '賓果'].map((c, i) => h('span', { key: i }, c)) : b.title + '賓果'),
    h('div.grid', { onkeydown: o.tap ? (e) => { const go_ = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }[e.key]; if (!go_) return; e.preventDefault(); const all = [...e.currentTarget.children], i = all.indexOf(e.target.closest('button')); let n = i + go_; if (n === FREE) n += go_; if (all[n]?.tagName === 'BUTTON') { all.forEach((x) => { x.tabIndex = -1; }); all[n].tabIndex = 0; all[n].focus(); } } : null }, Array.from({ length: 25 }, (_, i) => cell(i)), !o.many && !o.over && done.length > 0 && svg('svg', { class: 'lines', viewBox: '0 0 100 100', 'data-so': '', 'aria-hidden': 'true' }, done.map(stroke))),
    o.note && h('p.note', o.note));
}
const result = (run, o = {}) => sheet(run.data, { key: 'r' + run.id, note: run.person && !run.mine ? h('bdi', { 'data-no-hans': '' }, nameOf(run.person) + ' 蓋的') : null, ...o });
/** 抽屜裡的小卡：只看得到花色和蓋過的位置 */
export const small = (d, key) => { const b = meta(d), m = d.marks || blank(); return h('span.gm-bmini', { key, style: { '--a': b.ink[0], '--b': b.ink[1], '--s': b.stamp }, 'aria-hidden': 'true' }, h('b', { class: [...b.title].length === 3 ? '' : 'one' }, [...b.title].length === 3 ? [...b.title + '賓果'].map((c, i) => h('i', { key: i }, c)) : b.title), h('span', Array.from({ length: 25 }, (_, i) => h('i', { key: i, class: [i % 2 === 0 && 'tint', m[i] === '1' && 'on'] })))); };
const mini = (run) => small(run.data);
const cover = ({ last }) => small(last?.data || { board: 'anime', marks: '0100101000001101000100010' });

/** 兩個人：兩色疊著看；一群人：每格幾個人 */
function compare(all, { me, open } = {}) {
  const order = [...all].sort((a, b) => b.run.score - a.run.score || count(b.run.data.marks) - count(a.run.data.marks)), who = (x) => (x.person.id === me ? '我' : name(nameOf(x.person)));
  if (all.length === 2) {
    const [a, b] = all[0].person.id === me ? all : [all[1], all[0]], same = [...a.run.data.marks].map((c, i) => c === '1' && b.run.data.marks[i] === '1' && i !== FREE), n = same.filter(Boolean).length, first = same.indexOf(true);
    return h('div.gm-two', h('div.legend', [[a, 'one'], [b, 'two']].map(([x, c]) => h('p', { key: c }, h('i.' + c, { style: { '--s': meta(a.run.data).stamp } }), h('b', who(x)), h('small', tally(x.run.data.marks))))), sheet({ ...a.run.data, marks: a.run.data.marks }, { over: b.run.data.marks }),
      h('p.gm-same', n ? ['一樣的有 ', h('b', String(n)), ' 格', n === 1 && '：' + square(a.run.data.board, a.run.data.own, first)] : '一格都不一樣，你們怎麼認識的'));
  }
  const many = Array.from({ length: 25 }, (_, i) => (i === FREE ? 0 : all.filter((x) => x.run.data.marks[i] === '1').length)), top = many.indexOf(Math.max(...many));
  return h('div.gm-two', sheet({ ...all[0].run.data, marks: blank() }, { many, of: all.length }), many[top] > 1 && h('p.gm-same', '最多人中的是「', square(all[0].run.data.board, all[0].run.data.own, top), '」'),
    h('ol.gm-rank', order.map((x, i) => { const kids = [h('i', String(i + 1)), avatar(x.person, 34, { plain: true }), h('b', who(x)), h('small', tally(x.run.data.marks))]; return open ? h('li.go', { key: x.run.id }, h('button', { onclick: () => open(x) }, kids)) : h('li', { key: x.run.id }, kids); })));
}

/* ---------- 蓋章 ---------- */
/** 一張卡的一頁。o：{ data:{ board, own, title }, own（自己那張的編號）, round, done(run), share(run) } */
function play(stage, o) {
  return stage.push((v) => {
    v.el.classList.add('gm-mid'); const d = { ...o.data }, key = o.round ? 'bingo-room:' + o.round : o.own ? ownKey(o.own) : keyFor(d.board); let last = null, at = 0;
    const saved = () => { const x = prefs.peek(key); return typeof x === 'string' ? x : x?.marks; };
    d.marks = saved() || (o.round && BOARDS[d.board] && prefs.peek(keyFor(d.board))) || blank();
    const put = () => { prefs.set(key, o.own && !o.round ? { ...prefs.peek(key), marks: d.marks } : d.marks, 900); v.redraw(); head(); foot(); };
    const tap = (i) => { at = i; const was = linesOf(d.marks).length; d.marks = d.marks.slice(0, i) + (d.marks[i] === '1' ? '0' : '1') + d.marks.slice(i + 1); put(); const n = linesOf(d.marks).length; if (n > was) v.inner.querySelector('.gm-bingo')?.classList.add('hit'), setTimeout(() => v.inner.querySelector('.gm-bingo')?.classList.remove('hit'), 420); };
    const send = async () => { if (last?.marks === d.marks) return last.run; const run = await rpc('arcade_save', { p_id: uuid(), p_game: 'bingo', p_data: { board: BOARDS[d.board] ? d.board : 'own', marks: d.marks, ...(BOARDS[d.board] ? {} : { own: d.own, title: d.title || '' }) }, p_round: o.round || null }); last = { marks: d.marks, run }; return run; };
    const wipe = () => { const old = d.marks; d.marks = blank(); put(); stage.toast('擦乾淨了', { action: { label: '復原', run: () => { d.marks = old; put(); } } }); };
    const head = () => { v.title(o.title || meta(d).title + '賓果', { sub: tally(d.marks) }); v.right(iconBtn('eraser', '擦掉重蓋', wipe, { disabled: !count(d.marks) }), o.edit && iconBtn('pencil', '改這張卡', o.edit)); };
    const foot = () => v.foot(btn(o.round ? '交出去' : o.with ? '對照' : '傳給朋友', stage.run(async () => { const run = await send(); if (!v.alive) return; await (o.round || o.with ? o.done(run, v) : o.share(run)); if (o.round) prefs.set(key, null); }), { kind: 'main', icon: o.round || o.with ? null : 'send', disabled: !count(d.marks) }), !o.round && !o.with && btn(null, stage.run(async () => { const run = await send(); if (v.alive) o.done(run, v); }), { key: 'more', class: 'fit', icon: 'more', label: '存圖片、發動態', disabled: !count(d.marks) }));
    v.draw(() => sheet(d, { tap, focus: at })); head(); foot(); v.on(prefs.on(key, () => { const now = saved(); if (now && now !== d.marks) { d.marks = now; v.redraw(); head(); foot(); } }));
  });
}

/* ---------- 自己寫一張 ---------- */
/** 二十四格直接寫在卡上：點哪一格寫哪一格，按完成跳下一格。回傳 { title, own } 或 undefined */
export function compose(stage, id, { ok = '寫好了' } = {}) {
  return stage.push((v) => {
    const key = ownKey(id), old = prefs.peek(key) || {}, d = { board: 'own', title: old.title || '', own: Array.from({ length: 24 }, (_, i) => old.own?.[i] || ''), marks: blank() }; let at = Math.max(0, d.own.indexOf('')); at = at < FREE ? at : at + 1;
    const n = (i) => (i < FREE ? i : i - 1), left = () => d.own.filter((t) => !t.trim()).length;
    const put = () => { prefs.set(key, { ...prefs.peek(key), title: d.title, own: d.own, at: old.at || Date.now(), marks: prefs.peek(key)?.marks || blank() }, 1200); v.redraw(); head(); };
    const move = (i) => { at = i === FREE ? FREE + 1 : i > 24 ? 0 : i; v.redraw.now(); foot(); const el = v.f?.querySelector('input'); if (el) { el.value = d.own[n(at)]; el.focus({ preventScroll: true }); } };
    const fill = () => { const pool = Object.values(BOARDS).flatMap((b) => b.squares).filter((t) => !d.own.includes(t)), r = dice(Date.now()); d.own = d.own.map((t) => t.trim() || pool.splice(r(pool.length), 1)[0]); put(); foot(); };
    const head = () => { v.title('自己做一張', { sub: left() ? '還差 ' + left() + ' 格' : '二十四格都寫好了' }); v.right(btn(ok, () => v.close({ title: d.title, own: d.own }), { kind: 'text', disabled: !!left() })); };
    const foot = () => v.foot(h('div.gm-answer', { key: 'w' }, h('form.line', { onsubmit: (e) => { e.preventDefault(); move(at + 1); } }, input({ id: 'gm-w', value: d.own[n(at)], max: 14, placeholder: '第 ' + (n(at) + 1) + ' 格寫什麼', label: '第 ' + (n(at) + 1) + ' 格', enter: 'next', oninput: (t) => { d.own[n(at)] = t; put(); }, onenter: () => move(at + 1) }), btn('下一格', () => move(at + 1), { kind: 'soft' }))));
    v.draw(() => [h('div.gm-name', { key: 'name' }, input({ id: 'gm-t', value: d.title, max: 6, placeholder: '這張叫什麼（最多六個字）', label: '卡片的名字', enter: 'next', oninput: (t) => { d.title = t.trim(); put(); } })), sheet(d, { key: 'edit', edit: move, at }), left() > 0 && left() < 24 && h('p.gm-give', { key: 'fill' }, textBtn('剩下的從現成的卡裡借', fill))]);
    head(); foot();
  }).done;
}
export const owns = () => Object.entries(prefs.list('bingo-own:')).map(([k, x]) => ({ id: k.slice(10), ...x })).sort((a, b) => (b.at || 0) - (a.at || 0));
export const marksOf = (board) => prefs.peek(keyFor(board)) || blank();
/** 蓋過的有幾張 */
export const used = () => Object.keys(BOARDS).filter((k) => count(marksOf(k))).length + owns().filter((x) => count(x.marks || blank())).length;
export { ownKey };

/** 抽屜最後一格：自己做一張 */
export const blankTile = (onclick) => h('button.new', { key: 'new', onclick }, h('span.gm-bmini', h('b.one', '自己做一張'), h('span', Array.from({ length: 25 }, (_, i) => h('i', { key: i })))), h('small', '寫二十四格'));
/** 選一張。set({ board }) 或 set({ board:'own', own, title, id }) */
const setup = (data, set, stage) => h('div.gm-drawer', { role: 'radiogroup', 'aria-label': '選一張卡' }, Object.keys(BOARDS).map((k) => h('button', { key: k, role: 'radio', 'aria-checked': data.board === k, 'aria-label': BOARDS[k].title, onclick: () => set({ board: k }) }, small({ board: k, marks: blank() }))),
  owns().filter((x) => x.own?.every((t) => t.trim())).map((x) => h('button', { key: x.id, role: 'radio', 'aria-checked': data.id === x.id, 'aria-label': x.title || '自製的', onclick: () => set({ board: 'own', own: x.own, title: x.title, id: x.id }) }, small({ board: 'own', title: x.title, marks: blank() }))),
  blankTile(async () => { const id = uuid().slice(0, 8), r = await compose(stage, id); if (r) set({ board: 'own', ...r, id }); }));

const room = {
  title: (d) => meta(d).title + '賓果', line: '同一張卡，蓋完疊起來看', face: (d, run) => small({ ...d, marks: run?.data.marks }), pre: (d) => sheet({ ...d, marks: blank() }, { key: 'pre' }),
  sum: (all, nm) => { if (all.length === 2) { const n = [...all[0].run.data.marks].filter((c, i) => c === '1' && all[1].run.data.marks[i] === '1' && i !== FREE).length; return n ? '一樣的有 ' + n + ' 格' : '一格都不一樣'; } const top = [...all].sort((a, b) => b.run.score - a.run.score)[0]; return top.run.score ? nm(top) + '連了 ' + top.run.score + ' 條線，最多' : all.length + ' 個人都沒連成線'; }
};
export default { room, key: 'bingo', name: '賓果', line: '說中你的就蓋一下', unit: '條線', setup, play, result, mini, cover, compare, again: () => null };
