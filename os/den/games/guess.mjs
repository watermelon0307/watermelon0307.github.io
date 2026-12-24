// 猜番：架上十卷沒寫片名的錄影帶。線索一條一條翻開，越早認出來分數越高。
// 題目、答案、分數都在伺服器，這裡只拿得到已經翻開的那幾條。
import { h, icon, btn, textBtn, input, chips, waiting, broken, avatar, name, nameOf } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { titles, lookup } from './titles.mjs';
import { tall, cut, cn, dice, once } from './bits.mjs';

const WORTH = [10, 8, 6, 4, 2, 1], ROWS = ['年份形式', '類型', '一句話', '一個人物', '其他人物', '片名'];
const WHY = { none: '架上沒有這個名字，換個寫法試試', many: '符合的不只一部，再寫清楚一點', again: '這部剛剛猜過了' };
export const LEVELS = [['0', '混合', '入門四卷、普通四卷、冷門兩卷'], ['1', '入門', '大部分人都聽過'], ['2', '普通', '看動畫的人大概知道'], ['3', '冷門', '看得很雜的人才認得']];
// 貼紙的配色和花樣：位置固定，每一排看起來都有節奏
const PAINT = [['#D9483B', '#F2A23A', '#F4D35E'], ['#1F5FA8', '#4FA3D1', '#CFE6EE'], ['#23262E', '#C9A24B', '#EFE3C2'], ['#2E8B6F', '#8CC7A1', '#E4EED6'], ['#6B4FA0', '#B493CB', '#EBDDF0'], ['#C2447A', '#F2A3B8', '#FBE6E6']];   // lint-ok 內容美術：錄影帶貼紙
const LOOK = [[0, 0], [1, 1], [2, 3], [3, 2], [4, 0], [5, 4], [0, 1], [1, 3], [2, 0], [3, 4]];
const skin = (i, seed) => { const [p, k] = LOOK[(i + seed) % 10], c = PAINT[p]; return { class: 'k' + k, style: { '--a': c[0], '--b': c[1], '--c': c[2] } }; };
const seedOf = (run) => dice(run?.day || run?.round || run?.id || 'tape')(10);
const point = (x) => x.s && h('i.pt', { class: x.s === 'hit' ? 'w' + x.p : 'no' }, x.s === 'hit' ? String(x.p) : icon('x'));

/** 立在架上的一卷 */
const spine = (x, i, seed, on, big) => { const k = skin(i, seed), n = big ? 18 : 12; return h('span.gm-tape', { key: 'v' + i, class: [k.class, x.s, on && 'on'], style: k.style }, h('i.n', String(i + 1)), h('span.lab', x.name && tall(/[a-z]/i.test(x.name) ? x.name : cut(x.name, n), { per: big ? 9.5 : 6.45, lead: 1.12 })), point(x)); };
const words = (list) => list.map((x, i) => '第 ' + (i + 1) + ' 卷' + (x.s === 'hit' ? '猜中，' + x.p + ' 分' : x.s ? '沒猜中' : '還沒猜')).join('；');
export const shelf = (list, { seed = 0, on = -1, big } = {}) => h('div.gm-shelf', { key: 'shelf', class: big && 'big', role: 'img', 'aria-label': words(list) }, h('div.gm-tapes', list.map((x, i) => spine(x, i, seed, i === on, big))), h('i.gm-plank'));
const blank = () => Array.from({ length: 10 }, () => ({ s: '' }));
/** 玩完的資料 → 十卷 */
const listOf = (run) => { const d = run?.data || {}; return d.p ? d.p.map((p, i) => ({ s: p > 0 ? 'hit' : 'miss', p, name: d.q?.[i] || '', year: d.y?.[i] || '' })) : run?.list || blank(); };

/** 錄影機的計數器：三個小窗格 */
export const counter = (n, label) => h('span.gm-count', { role: 'img', 'aria-label': label + ' ' + n }, [...String(n).padStart(3, '0')].map((c, i) => h('b', { key: i }, c)));

/** 玩完：十卷疊成一疊，片名在側面。hide＝不寫片名（今天的題目，別人可能還沒玩） */
function result(run, { hide } = {}) {
  const seed = seedOf(run), r = dice(seed + 'pile'), list = listOf(run);
  return h('div.gm-guess', { key: 'r' + run.id }, h('div.gm-tally', h('b', String(run.score)), h('span', '分'), h('p', String(run.sub).split('，').map((t) => h('span', t)))),
    h('div.gm-pile', list.map((x, i) => { const k = skin(i, seed); return h('div.gm-lie', { key: i, class: [k.class, x.s], style: { ...k.style, '--dx': (r() * 14 - 7).toFixed(1) + 'px' } }, h('i.n', String(i + 1)), h('span.lab', h('b', hide ? '' : x.name), !hide && x.year && h('small', x.year)), point(x)); })));
}
/** 清單上的小樣子：十格顏色 */
const mini = (run) => h('span.gm-dots', { 'aria-hidden': 'true' }, listOf(run).map((x, i) => h('i', { key: i, class: x.s === 'hit' ? 'w' + x.p : 'no' })));
/** 桌上的那一排 */
const cover = ({ today }) => shelf(today?.p ? today.p.map((p) => ({ s: p > 0 ? 'hit' : 'miss', p })) : blank(), { seed: seedOf(today || { id: 'today' }) });

/** 大家的十卷排在一起。people：[{ person, run }]，自己的有片名就用自己的 */
function compare(all, { me } = {}) {
  const key = all.find((x) => x.run.data?.q)?.run.data, order = [...all].sort((a, b) => b.run.score - a.run.score);
  return h('div.gm-versus', order.map((x) => h('div.gm-lane', { key: x.run.id }, h('div.who', avatar(x.person, 34, { plain: true }), h('b', x.person.id === me ? '我' : name(nameOf(x.person))), h('span', String(x.run.score))), h('div.gm-cells', listOf(x.run).map((t, i) => h('i', { key: i, class: t.s === 'hit' ? 'w' + t.p : 'no' }, t.s === 'hit' ? String(t.p) : ''))))),
    key && h('ol.gm-key', { 'aria-label': '這一局的十部' }, key.q.map((q, i) => { const got = all.filter((x) => x.run.data?.p?.[i] > 0).length; return h('li', { key: i }, h('i', String(i + 1)), h('b', q), h('small', got === all.length ? '都猜中' : got ? got + ' 個人猜中' : '沒有人猜中')); })));
}

/** 選難度。best：每種難度最好的一次（自己玩的時候點了就開始） */
const setup = (data, set, stage, { best, going } = {}) => h('div.gm-levels', { key: 'lv', role: best ? 'group' : 'radiogroup', 'aria-label': '難度' }, LEVELS.map(([k, label, sub]) => h('button', { key: k, role: best ? undefined : 'radio', 'aria-checked': best ? undefined : String(data.lv || 0) === k, onclick: () => set({ lv: +k }) }, h('b', label), h('small', going === +k ? '看到一半，接著看' : sub), best?.[k] != null && h('span', String(best[k])))));

/** o：{ data:{ lv }, day, round, run, done(run) } */
function play(stage, o) {
  return stage.push((v) => {
    let run = o.run || null, shown = null, err = null, text = '', bank = null, note = ''; const id = o.id || uuid();
    titles().then((t) => { bank = t; if (text) foot(); }, () => {});
    const start = async () => { try { const r = await rpc('arcade_start', { p_id: id, p_game: 'guess', p_opts: { lv: o.data?.lv || 0, ...(o.day ? { day: true } : {}) }, p_round: o.round || null }); if (!v.alive) return; err = null; if (r.state === 'done') { await o.done(r, v); return; } run = r; } catch (e) { err = e; } if (!v.alive) return; head(); foot(); v.redraw(); };
    const act = once(stage, v, async (p_act, p_data = {}) => {
      const was = run.n, r = await rpc('arcade_step', { p_id: run.id, p_ver: run.ver, p_act, p_data }); if (!v.alive) return;
      const moved = r.ver !== run.ver, list = listOf(r), t = list[was - 1], known = run.now?.clues || []; run = r; note = WHY[r.why] || ''; if (!r.why) text = '';
      if (moved && t?.s) { shown = { ...t, n: was, known }; note = ''; v.body.scrollTo({ top: 0 }); }
      head(); v.redraw.now(); foot();
      if (shown) v.f?.querySelector('.so-btn')?.focus({ preventScroll: true }); else { const el = v.f?.querySelector('input'); if (el) { if (!text) el.value = ''; if (p_act === 'guess' || matchMedia('(pointer: fine)').matches) el.focus({ preventScroll: true }); } if (moved) v.el.querySelector('.gm-card .new')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    });
    const guess = () => text.trim() && act('guess', { t: text.trim() });
    const finish = stage.run(() => o.done(run, v));
    const next = (e) => { if (run.state === 'done') return finish(e); shown = null; v.redraw.now(); foot(); if (matchMedia('(pointer: fine)').matches) v.f?.querySelector('input')?.focus({ preventScroll: true }); };
    const head = () => { v.title(o.title || '猜番', { sub: run ? (run.day ? '今天的十卷' : run.round ? '大家同一份' : LEVELS[run.lv][1] + '的十卷') : '' }); v.right(run && counter(run.score, '總分')); };
    const foot = () => {
      if (!run || err) { v.foot(); return; }
      if (shown) { v.foot(btn(run.state === 'done' ? (o.round ? '交出去' : '看成績') : '下一卷', next, { key: 'next', kind: 'main' })); return; }
      const near = text.trim() ? lookup(bank, text, 4).filter((x) => x.name !== text) : [];
      v.foot(h('div.gm-answer', { key: 'answer' }, note ? h('p.note', { role: 'status' }, note) : near.length > 0 && h('div.near', { key: 'near' }, chips(near.map((x) => [x.name, x.name]), null, (n) => { text = n; const el = v.f.querySelector('input'); el.value = n; el.focus(); foot(); }, { off: true, line: true, label: '架上的片名' })),
        h('form.line', { key: 'line', onsubmit: (e) => { e.preventDefault(); guess(); } }, input({ id: 'gm-a', value: text, max: 60, placeholder: '片名，別名也可以', label: '猜片名', enter: 'done', oninput: (t) => { text = t; note = ''; foot(); } }), btn('猜', guess, { kind: 'main', disabled: !text.trim() }))));
    };
    const card = () => {
      const { c, clues, wrong } = run.now;
      return h('section.gm-card', { key: 'c' + run.n, 'aria-label': '第 ' + run.n + ' 卷的線索' }, h('header', h('h2', '第' + cn(run.n) + '卷'), h('p', '現在猜中', h('b', String(run.now.worth)), '分')),
        h('dl', ROWS.map((label, i) => [h('dt', { key: 't' + i, class: i > c && 'off' }, label), h('dd', { key: 'd' + i, class: i === c - 1 && c > 1 && 'new' }, i < c ? h('span', { class: i === 5 && 'spell' }, clues[i]) : i === c ? h('button', { onclick: () => act('clue') }, '翻開這一條', h('small', '猜中剩 ' + WORTH[i] + ' 分')) : null)])),
        wrong.length > 0 && h('p.gm-wrong', { key: 'wrong' }, h('span.so-sr', '猜錯的：'), wrong.map((w) => h('s', { key: w }, w))));
    };
    const reveal = () => h('section.gm-card.done', { key: 'r' + shown.n, class: shown.s, role: 'status' }, h('header', h('h2', '第' + cn(shown.n) + '卷')), h('div.title', h('h3', { style: { '--f': [...shown.name].length > 12 ? '24px' : [...shown.name].length > 7 ? '30px' : '38px' } }, shown.name), h('p', [shown.year, shown.form].filter(Boolean).join('，')), shown.known[2] && h('p.said', shown.known[2]), h('span.gm-mark', { class: shown.s }, shown.s === 'hit' ? ['猜中', h('b', '+' + shown.p)] : '沒猜中')));
    v.draw(() => {
      if (!run) return err ? broken(err, () => { err = null; v.redraw(); start(); }) : waiting();
      return [shelf(listOf(run), { seed: seedOf(run), on: (shown?.n || run.n || 11) - 1 }), shown ? reveal() : run.now && [card(), h('p.gm-give', { key: 'give' }, textBtn('想不到，放棄這卷', () => act('pass')))]];
    });
    head(); if (run) foot(); else start();
  });
}

/** 聊天室的一局：還沒玩的樣子、大家交了之後一句話 */
const room = {
  title: (d) => '猜番，' + LEVELS[d.lv || 0][1] + '的十卷', line: '同樣十卷，看誰先認出來', face: (d, run) => shelf(listOf(run), { seed: seedOf(d) }), pre: (d) => shelf(blank(), { seed: seedOf(d), big: true }),
  sum: (all, nm) => { const top = Math.max(...all.map((x) => x.run.score)), win = all.filter((x) => x.run.score === top); return win.length > 1 ? (win.length === all.length ? '平手，都是 ' : win.map(nm).join('和') + '都是 ') + top + ' 分' : nm(win[0]) + ' ' + top + ' 分最高'; }
};
export default { room, key: 'guess', name: '猜番', line: '線索看越少，分數越高', daily: '今天的十卷', unit: '分', full: 100, setup, play, result, mini, cover, compare, stock: (run) => shelf(listOf(run), { seed: seedOf(run), big: true }), again: (run) => (run.day ? '練習十卷' : '再來十卷'), levels: LEVELS };
