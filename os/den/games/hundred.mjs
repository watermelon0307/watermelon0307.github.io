// 百題問答：十章、一百題，寫在稿紙上。想到再寫，每一題都可以先不給別人看。
// 答案存在自己的帳號裡（hundred:章）；交出去的只有挑過的那幾題，之後再改也不會動到已經交出去的。
import { h, icon, btn, switchRow, avatar, name, nameOf } from '../../social/kit.mjs';
import { prefs, rpc, uuid } from '../../social/net.mjs';
import { CHAPTERS, PER, question } from './questions.mjs';
import { tall, cn } from './bits.mjs';

const key = (ch) => 'hundred:' + ch;
/** 這一章我寫了什麼：{ a:{ 題號:答案 }, off:[不給別人看的題號] } */
const mine = (ch) => { const x = prefs.peek(key(ch)) || {}; return { a: x.a || {}, off: x.off || [] }; };
const filled = (ch) => Object.values(mine(ch).a).filter((t) => t?.trim()).length;
export const total = () => CHAPTERS.reduce((n, _, i) => n + filled(i + 1), 0);
const nums = (ch) => Array.from({ length: PER }, (_, i) => (ch - 1) * PER + i + 1);
/** 交出去的只有寫了、也願意給人看的 */
const given = (ch) => { const x = mine(ch); return Object.fromEntries(nums(ch).filter((n) => x.a[n]?.trim() && !x.off.includes(n)).map((n) => [n, x.a[n].trim()])); };

/** 目錄：像直排的書，從右邊翻起 */
function contents(o) {
  return h('div.gm-toc', [0, 1].map((r) => h('div', { key: r }, CHAPTERS.slice(r * 5, r * 5 + 5).map(([title, sub], k) => { const ch = r * 5 + k + 1, n = o.count ? o.count(ch) : filled(ch); return h(o.pick ? 'button' : 'div', { key: ch, class: o.value === ch && 'on', role: o.value !== undefined ? 'radio' : undefined, 'aria-checked': o.value !== undefined ? o.value === ch : undefined, 'aria-label': '第' + cn(ch) + '章，' + title + '，' + sub + '，寫了 ' + n + ' 題', onclick: o.pick ? () => o.pick(ch) : null }, h('small', tall('第' + cn(ch) + '章')), h('b', tall(title)), h('span', tall(sub)), h('i', { class: n && 'got' }, n ? tall(n === PER ? '寫完了' : cn(n) + '題') : '')); }))));
}
const answers = (d) => Object.entries(d.a || {}).map(([n, t]) => [+n, t]).sort((a, b) => a[0] - b[0]);
const block = ([n, t]) => h('div.gm-qa', { key: n }, h('p.q', h('i', String(n)), question(n)), h('p.a', { 'data-no-hans': '' }, t));
const heading = (d, who) => { const [t, sub] = CHAPTERS[d.ch - 1]; return h('header', h('small', '第' + cn(d.ch) + '章'), h('h2', t), h('p', who ? [h('bdi', { 'data-no-hans': '' }, who), '，', sub] : sub)); };
const result = (run) => h('section.gm-leaf', { key: 'r' + run.id }, heading(run.data, run.person && !run.mine ? nameOf(run.person) : ''), answers(run.data).map(block));
/** 存成圖片：一頁放不下就多印幾頁。host 是已經在畫面上（看不見）的節點，用來量高度 */
export async function print(run, host, who) {
  const tall_ = 620, pages = [], all = answers(run.data); let page = null, box = null;
  const fresh = () => { box = h('div.in'); page = h('section.gm-leaf.page', pages.length ? null : heading(run.data, who), box, h('footer', h('span', '百題問答，' + CHAPTERS[run.data.ch - 1][0]), h('b'))); pages.push(page); host.append(page); };
  await document.fonts?.ready; fresh();
  for (const x of all) { const el = block(x); box.append(el); if (page.offsetHeight > tall_ && box.children.length > 1) { el.remove(); fresh(); box.append(el); } }
  pages.forEach((p, i) => { p.style.minHeight = '640px'; p.querySelector('footer b').textContent = (i + 1) + ' / ' + pages.length; }); return pages;
}
const cover = () => { const n = total(); return h('span.gm-book', { 'aria-hidden': 'true' }, h('span.t', tall('百題問答')), h('span.n', n ? tall('寫了' + (n > 99 ? '一百' : cn(n)) + '題') : tall('還沒動筆'))); };
const mini = (run) => h('span.gm-book.xs', { 'aria-hidden': 'true' }, h('span.t', tall(CHAPTERS[run.data.ch - 1][0])));

/** 同一題，每個人寫了什麼 */
function compare(all, { me } = {}) {
  const ch = all[0].run.data.ch, who = (x) => (x.person.id === me ? '我' : name(nameOf(x.person))), order = [...all].sort((a, b) => (b.person.id === me) - (a.person.id === me)), any = nums(ch).filter((n) => all.some((x) => x.run.data.a[n]));
  return h('section.gm-leaf.many', heading({ ch }), any.map((n) => h('div.gm-qa', { key: n }, h('p.q', h('i', String(n)), question(n)), order.filter((x) => x.run.data.a[n]).map((x) => h('div.who', { key: x.run.id }, avatar(x.person, 26, { plain: true }), h('div', h('b', who(x)), h('p.a', { 'data-no-hans': '' }, x.run.data.a[n])))))));
}

/** 寫一題。關掉就是存好了 */
function write(stage, ch, n) {
  return stage.push((v) => {
    let at = n; const x = () => mine(ch);
    const put = (t) => { const c = x(); if (t.trim()) c.a[at] = t; else delete c.a[at]; prefs.set(key(ch), Object.keys(c.a).length ? c : null, 1500); size(); };
    const size = () => { const t = v.el.querySelector('#gm-t'); if (t) v.inner.querySelector('.gm-left').textContent = String(120 - [...t.value].length); };
    const step = (d) => { at += d; draw(); v.body.scrollTop = 0; };
    const draw = () => { v.title(CHAPTERS[ch - 1][0], { sub: '第 ' + at + ' 題' }); v.redraw.now(); const t = v.inner.querySelector('#gm-t'); if (t) { t.value = x().a[at] || ''; if (matchMedia('(pointer: fine)').matches) t.focus({ preventScroll: true }); } size(); const [lo, hi] = [nums(ch)[0], nums(ch)[9]]; v.foot(btn('上一題', () => step(-1), { key: 'p', class: 'fit', disabled: at === lo }), at === hi ? btn('寫好了', () => v.close(), { key: 'n', kind: 'main' }) : btn('下一題', () => step(1), { key: 'n', kind: 'main' })); };
    v.draw(() => [h('h2.gm-ask', { key: 'q' }, question(at)), h('div.gm-paper', { key: 'paper' }, h('textarea', { id: 'gm-t', maxlength: 120, rows: 10, spellcheck: 'false', 'aria-label': question(at), placeholder: '寫在這裡', 'data-no-hans': '', oninput: (e) => put(e.currentTarget.value) }), h('span.gm-left', { 'aria-hidden': 'true' }, '')),
      h('div.so-list.flat', { key: 'show' }, switchRow({ title: '這題可以給別人看', on: !x().off.includes(at), onchange: (on) => { const c = x(); c.off = on ? c.off.filter((k) => k !== at) : [...c.off, at]; prefs.set(key(ch), c, 600); v.redraw(); } }))]);
    requestAnimationFrame(() => v.alive && draw());
  });
}

/** 一章：十題的清單，寫好的看得到第一行。o：{ data:{ ch }, round, done(run), share(run) } */
function play(stage, o) {
  const ch = o.data.ch;
  return stage.push((v) => {
    let last = null;
    const send = async () => { const a = given(ch), k = JSON.stringify(a); if (last?.k === k) return last.run; const run = await rpc('arcade_save', { p_id: uuid(), p_game: 'hundred', p_data: { ch, a }, p_round: o.round || null }); last = { k, run }; return run; };
    const foot = () => { const n = Object.keys(given(ch)).length; v.foot(btn(o.round ? '交出去' : o.with ? '對照' : '傳給朋友', stage.run(async () => { const run = await send(); if (v.alive) await (o.round || o.with ? o.done(run, v) : o.share(run)); }), { key: 'send', kind: 'main', icon: o.round || o.with ? null : 'send', disabled: !n }), !o.round && !o.with && btn(null, stage.run(async () => { const run = await send(); if (v.alive) o.done(run, v); }), { key: 'more', class: 'fit', icon: 'more', label: '存圖片、發動態', disabled: !n })); };
    const head = () => { const n = filled(ch), g = Object.keys(given(ch)).length; v.title('第' + cn(ch) + '章 ' + CHAPTERS[ch - 1][0], { sub: n ? '寫了 ' + n + ' 題' + (g < n ? '，' + (n - g) + ' 題不給看' : '') : '十題都可以跳過' }); };
    v.draw(() => { const x = mine(ch); return h('ol.gm-leafs', nums(ch).map((n) => h('li', { key: n }, h('button', { onclick: () => write(stage, ch, n), 'aria-label': question(n) + (x.a[n]?.trim() ? '，寫好了' : '，還沒寫') }, h('i', cn((n - 1) % PER + 1)), h('span', h('b', question(n)), x.a[n]?.trim() && h('p', { 'data-no-hans': '' }, x.a[n])), x.off.includes(n) && x.a[n] && icon('eye-off'))))); });
    const again = () => { v.redraw(); head(); foot(); }; again(); v.onShow(again); v.on(prefs.on(key(ch), again));
  });
}
const setup = (data, set) => contents({ value: data.ch || 0, pick: (ch) => set({ ch }) });
const nth = (ch) => '第' + cn(ch) + '章';
const room = {
  title: (d) => '百題問答，' + CHAPTERS[d.ch - 1][0], line: '寫同一章，都寫完了交換看', face: (d) => h('span.gm-book', { 'aria-hidden': 'true' }, h('span.t', tall(CHAPTERS[d.ch - 1][0])), h('span.n', tall(nth(d.ch)))),
  pre: (d) => h('section.gm-leaf', { key: 'pre' }, heading(d), h('ol.list', nums(d.ch).map((n) => h('li', { key: n }, h('i', String(n)), question(n))))),
  sum: (all) => { const n = nums(all[0].run.data.ch).filter((k) => all.every((x) => x.run.data.a[k])).length; return n ? (all.length === 2 ? '兩個人都寫了的有 ' : '每個人都寫了的有 ') + n + ' 題' : '挑的題目都不一樣'; }
};
export { contents, filled, mine as answersOf };
export default { room, key: 'hundred', name: '百題問答', line: '十章一百題，想到再寫', setup, play, result, print, mini, cover, compare, again: () => null };
