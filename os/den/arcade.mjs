// 二次元小遊戲（自己玩）。首頁：今日一題＋十個遊戲；要在聊天室一起玩的是 os/mini/arcade.mjs（同一套題庫與玩法）。
//   openArcade(stage, { game })   game 給了就直接開那一個（聊天裡的成績卡點進來）
// 沒登入、離線也能玩：題庫存在這台，成績跟著帳號同步。
import { h, icon, btn, finder, empty, waiting, broken, css } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { GAMES, ready, bank, rng, clues, shuffle, workById } from './arcade-core.mjs';
import { den } from './store.mjs';
import { find } from './works.mjs';
import { art, best } from './arcade-kit.mjs';
import { play } from './arcade-play.mjs';
import { openDna, openType, openHundred, openBingo, openShade, SEEN } from './arcade-more.mjs';
await css(import.meta.url, './arcade.css');

const ORDER = ['roles', 'world', 'riddle', 'scene', 'shadow', 'years', 'dna', 'type', 'hundred', 'bingo'];
const day = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };

export function openArcade(stage, { game } = {}) {
  const view = stage.push((v) => {
    let one = null, err = null;
    v.title('小遊戲'); v.el.classList.add('ar', 'ar-home');
    const load = () => ready('riddle').then(async () => { const { rows } = await bank('riddle'), r = rng('day' + day()), [w, c] = rows[Math.floor(r() * rows.length)]; one = { w, clues: c, answer: workById(w).title, from: workById(w).title }; err = null; if (v.alive) v.redraw(); }, (e) => { err = e; if (v.alive) v.redraw(); });
    v.on(prefs.on('arcade.', () => v.redraw())); v.onShow(() => v.redraw()); prefs.get('arcade.best').then(() => v.alive && v.redraw(), () => {});
    v.draw(() => { if (err) return broken(err, load); const b = best(), done = prefs.peek('arcade.day', null)?.d === day() ? prefs.peek('arcade.day') : null;
      return [h('button.ar-today', { key: 'today', disabled: !one, onclick: () => play(stage, 'riddle', { qs: [one], onDone: (r) => { prefs.set('arcade.day', { d: day(), n: r.score }); import('./arcade-kit.mjs').then((m) => m.score(stage, { game: 'riddle', ...r })); } }) },
          h('small', '今日一題'), h('p', one ? one.clues[0] : '　'), h('span.go', done ? (done.n ? '答對了，' + done.n + ' 分' : '沒有猜中') : '猜猜看', icon('chevron-right', 16))),
        h('div.ar-games', { key: 'g' }, ORDER.map((k) => h('button', { key: k, class: 'g-' + k, onclick: () => start(stage, k) }, art(k), h('b', GAMES[k].name), h('small', b[k] ? '最佳 ' + b[k] + ' ' + GAMES[k].unit : GAMES[k].sub))))]; });
    load();
  });
  if (GAMES[game]) start(stage, game);
  return view;
}

export function start(stage, game) {
  if (game === 'dna') return openDna(stage); if (game === 'type') return openType(stage); if (game === 'hundred') return openHundred(stage); if (game === 'bingo') return openBingo(stage);
  if (game === 'world') return pickWorks(stage, { title: '選看過的作品', ok: '開始', save: 'arcade.seen', use: (ids) => play(stage, 'world', { only: ids, again: () => start(stage, 'world') }) });
  if (game === 'riddle') return riddleFrom(stage); if (game === 'shadow') return shade(stage);
  return play(stage, game);
}

// 猜謎：題庫，或拿自己的坑單出題
let asking = false;
async function riddleFrom(stage) {
  if (asking) return null; asking = true;
  try { await den.ready(); if (!den.lists().length && den.state === 'busy') await Promise.race([den.sync(), new Promise((r) => setTimeout(r, 2500))]); } catch { /* 沒網路：用這台有的 */ } finally { asking = false; }   // 新裝置第一次：等坑單同步下來，才知道能不能拿來出題
  await ready('riddle').catch(() => {}); const mine = den.lists().flatMap((l) => den.items(l.id)).filter((x) => SEEN.has(x.state) && !x.hide).map(clues).filter(Boolean);
  if (mine.length < 5) return play(stage, 'riddle');
  const k = await stage.choose({ title: '題目從哪裡來', items: [{ id: 'bank', icon: 'book', title: '題庫' }, { id: 'mine', icon: 'library', title: '我的坑單', value: mine.length + ' 部' }] }); if (!k) return null;
  return play(stage, 'riddle', k === 'mine' ? { qs: shuffle(mine).slice(0, 5), again: () => play(stage, 'riddle', { qs: shuffle(mine).slice(0, 5) }) } : {});
}
async function shade(stage) { const k = await stage.choose({ title: '剪影猜角色', items: [{ id: 'play', icon: 'eye', title: '開始猜' }, { id: 'make', icon: 'image-plus', title: '用自己的圖出題' }] }); return k === 'play' ? play(stage, 'shadow') : k === 'make' ? openShade(stage) : null; }

// ---------- 選看過的作品：只列題庫裡有的，先勾好坑單裡看過的 ----------
export function pickWorks(stage, { title, ok, save, min = 3, use }) {
  return stage.push((v) => {
    let all = null, on = new Set(), q = '', err = null, mine = false; v.title(title); v.el.classList.add('ar');
    const count = () => (all ? all.filter((x) => on.has(x.w.id)).reduce((n, x) => n + x.n, 0) : 0), foot = () => v.foot(btn(ok + (on.size ? '（' + Math.min(10, count()) + ' 題）' : ''), () => { prefs.set(save, [...on].slice(0, 200)); use([...on]); }, { kind: 'main', block: true, disabled: on.size < min }));
    const load = async () => { try { await ready('world'); const { rows } = await bank('world'), n = new Map(); for (const r of rows) n.set(r[0], (n.get(r[0]) || 0) + 1); all = [...n].map(([id, k]) => ({ w: workById(id), n: k })).sort((a, b) => b.n - a.n || b.w.year - a.w.year); await den.ready().catch(() => {}); if (!v.alive) return; pre(); v.on(den.on(pre)); } catch (e) { err = e; if (v.alive) v.redraw(); } };
    // 還沒動手選之前，坑單同步到什麼就先勾什麼
    const pre = () => { if (mine || !v.alive) return; const n = new Set(all.map((x) => x.w.id)), saved = prefs.peek(save, null), have = new Set(den.lists().flatMap((l) => den.items(l.id)).filter((x) => SEEN.has(x.state)).map((x) => x.work || find(x.title, x.cat)?.work?.id).filter(Boolean)); on = new Set((saved || all.filter((x) => have.has(x.w.id)).map((x) => x.w.id)).filter((id) => n.has(id))); v.redraw(); foot(); };
    v.draw(() => { if (!all) return err ? broken(err, load) : waiting(); const show = q ? all.filter((x) => [x.w.title, x.w.ja, x.w.en, ...x.w.alt].some((t) => String(t).toLowerCase().includes(q.toLowerCase()))) : all;
      return [finder({ value: q, placeholder: '搜尋作品', oninput: (x) => { q = x; v.redraw(); } }), show.length ? h('div.ar-pick', { key: 'p', role: 'group', 'aria-label': title }, show.map(({ w }) => h('button', { key: w.id, 'aria-pressed': on.has(w.id), onclick: () => { mine = true; on.has(w.id) ? on.delete(w.id) : on.add(w.id); v.redraw(); foot(); } }, on.has(w.id) && icon('check', 14), h('span', w.title)))) : empty({ key: 'none', title: '題庫裡沒有這部', text: '清掉搜尋，看看其他作品。' }), !q && on.size < min && h('p.ar-tip', { key: 'tip' }, '至少選 ' + min + ' 部')]; });
    load();
  });
}
