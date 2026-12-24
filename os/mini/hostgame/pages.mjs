// 節目單（首頁）、開演之前、一局的外框、演過的。
import { h, btn, empty, stepper, input, textBtn } from '../../social/kit.mjs';
import { prefs, uuid } from '../../social/net.mjs';
import * as P from './plays.mjs';
import { FIRST, OPEN } from './content.mjs';
import { House, num, says } from './stage.mjs';
import { deal, crowd, pick, lead, titleOf } from './desk.mjs';
import { menuPage, soupGame } from './soup.mjs';
import { haveGame, truthGame } from './round.mjs';
import { chainGame, tabooGame } from './words.mjs';
import { spyGame } from './spy.mjs';
import { tableGame } from './table.mjs';
import { posterSheet } from './poster.mjs';

const GAME = { soup: soupGame, have: haveGame, truth: truthGame, chain: chainGame, taboo: tabooGame, spy: spyGame, table: tableGame };
const any = (l, not) => { const x = l.filter((y) => y !== not); return x[Math.floor(Math.random() * x.length)]; };
/** 台上現在的樣子，首頁也用同一份 */
const look = (app, g) => { if (!g) return null; const d = g.data; if (d.play === 'have') { const s = P.have(app, g); return s.who.slice(0, 8).map((p) => Math.min(5, s.up(p))); } if (d.play === 'spy') return P.crew(app, g).map((p) => ({ out: d.alive.includes(p) ? 0 : 1 })); if (d.play === 'chain') { const s = P.chain(app, g); return s.story ? '一人一句話' : [...d.first, ...s.good.flatMap((t) => [...P.bare(t.body)].slice(1))].slice(-5).join(''); } return null; };
const enter = (app) => (id) => gamePage(app, id);

/** 節目單。上面的戲台演的是正在進行、最需要我的那一局；都沒有就是今天的推薦 */
export function homePage(app) {
  return app.page((v) => {
    let house = null; v.el.classList.add('host-v'); v.title('AI 主持人'); v.right(app.more());
    const today = P.ORDER.filter((k) => app.room.people.length >= P.PLAYS[k].min && k !== 'table')[new Date().getDate() % (app.room.people.length > 2 ? 6 : 5)] || 'soup';
    v.draw(() => {
      const all = P.games(app), on = all.filter((g) => g.state !== 'done').map((g) => ({ g, t: P.stand(app, g, (p) => says(app, p)) })).sort((a, b) => b.t.me - a.t.me || b.g.changed - a.g.changed), past = all.length - on.length, top = on[0], play = top ? top.g.data.play : today;
      if (house?.play !== play) house = new House(play); house.set(look(app, top?.g) ?? undefined);
      v.foot(top ? btn('繼續', () => gamePage(app, top.g.id), { kind: 'main' }) : btn('開場', () => openPage(app, today), { kind: 'main' }));
      return [house.el, h('div.host-bill', { key: 'bill' }, h('small', top ? (P.PLAYS[play].name === titleOf(top.g) ? '正在演' : P.PLAYS[play].name) : '今天演這齣'), h('h2', { 'data-no-hans': top?.g.data.own ? '' : undefined }, top ? titleOf(top.g) : P.PLAYS[play].name), h('p', { class: top?.t.me && 'me' }, top ? top.t.text : P.PLAYS[play].sub)),
        on.length > 1 && h('section.host-on', { key: 'on' }, h('h3.host-h', '也演到一半'), on.slice(1, 12).map(({ g, t }) => lead(g.id, titleOf(g), t.text, { on: t.me, onclick: () => gamePage(app, g.id) }))),
        h('section.host-prog', { key: 'prog' }, h('h3.host-h', '節目單'), h('ol', P.ORDER.map((k, i) => { const x = P.PLAYS[k], few = app.room.people.length < x.min; return h('li', { key: k }, h('button', { class: few && 'few', onclick: () => openPage(app, k) }, h('i', num(i + 1)), h('span', h('span.host-lead', h('b', x.name), h('i.dots', { 'aria-hidden': 'true' }), h('span', x.who)), h('small', x.sub)))); }))),
        past > 0 && h('section.host-on', { key: 'past' }, lead('past', '演過的', past + ' 場', { onclick: () => pastPage(app) }))];
    });
  });
}

/** 開演之前：怎麼玩、誰來玩、要選的東西。海龜湯先看湯單 */
export function openPage(app, k, from = null) {
  if (k === 'soup' && !from) return menuPage(app, enter(app));
  return app.push((v) => {
    const x = P.PLAYS[k], house = new House(k), all = app.room.people.map((p) => p.id), max = x.max || 50, set = { lv: 0, goal: 6, n: 5, mode: 'w', spies: 1, ...prefs.peek('host:set:' + k), ...from }; let who = (from?.who?.filter((p) => all.includes(p)) || all).slice(0, max), first = any(set.mode === 's' ? OPEN : FIRST), title = '', busy = false; v.el.classList.add('host-v'); v.title(x.name);
    const up = (o) => { Object.assign(set, o); v.redraw(); }, start = app.run(async () => {
      if (busy) return; busy = true; v.redraw(); prefs.set('host:set:' + k, { lv: set.lv, goal: set.goal, n: set.n, mode: set.mode, spies: set.spies });
      try {
        let id; if (k === 'taboo' || k === 'spy') id = await deal(app, k, k === 'taboo' ? { who, lv: set.lv, goal: set.goal } : { who, lv: set.lv, spies: set.spies });
        else { id = uuid(); await app.store.add('game', { title: k === 'table' ? title.trim() || '' : '', data: { play: k, who, ...(k === 'have' ? { n: set.n } : k === 'chain' ? { mode: set.mode, first } : {}) } }, id); }
        gamePage(app, id); v.close();
      } finally { busy = false; if (v.alive) v.redraw(); }
    });
    v.draw(() => {
      const few = who.length < x.min; v.foot(btn(app.room.people.length < x.min ? '要' + num(x.min) + '個人以上' : few ? '再選' + (x.min - who.length > 1 ? ' ' + (x.min - who.length) + ' 個人' : '一個人') : '開演', start, { kind: 'main', disabled: few || busy })); house.set(k === 'have' ? who.slice(0, 8).map(() => set.n) : k === 'chain' ? (set.mode === 's' ? '一人一句話' : first) : k === 'spy' && who.length > 2 ? who.map(() => ({})) : undefined);
      return [house.el, h('div.host-bill', { key: 'bill' }, h('h2', x.name), h('ol.host-how', x.how.map((t, i) => h('li', h('i', num(i + 1)), t)))),
        app.room.people.length < x.min && h('p.host-note', { key: 'few' }, '這一齣要人多才好玩，在群組裡打開 AI 主持人就能演。'),
        k === 'have' && pick('n', set.n, [[5, '五根手指', '一般的玩法'], [3, '三根手指', '快一點分出勝負']], (n) => up({ n }), '幾根手指'),
        k === 'chain' && [pick('mode', set.mode, [['w', '詞語接龍', '用上一個詞的最後一個字開頭'], ['s', '一人一句', '你一句我一句，寫成一個故事']], (mode) => { first = any(mode === 's' ? OPEN : FIRST); up({ mode }); }, '怎麼接'), h('div.host-first', { key: 'first' }, h('small', set.mode === 's' ? '第一句' : '第一個詞'), h('p', first), textBtn('換一個', () => { first = any(set.mode === 's' ? OPEN : FIRST, first); v.redraw(); }))],
        (k === 'taboo' || k === 'spy') && pick('lv', set.lv, P.LV.map((l, i) => [i, l]), (lv) => up({ lv }), '題目多難'),
        k === 'taboo' && h('div.host-set', { key: 'goal' }, h('b', '玩幾個詞'), stepper(set.goal, (goal) => up({ goal }), { min: 4, max: 20, label: '玩幾個詞' })),
        k === 'spy' && who.length > 6 && h('div.host-set', { key: 'spies' }, h('b', '幾個臥底'), stepper(set.spies, (spies) => up({ spies }), { min: 1, max: 2, label: '幾個臥底' })),
        k === 'table' && h('div.host-set', { key: 'title' }, h('b', '今天玩什麼'), input({ id: 'host-g', value: title, max: 24, placeholder: '可以不寫', label: '今天玩什麼', oninput: (t) => { title = t; } })),
        app.room.people.length >= x.min && crowd(app, who, (l) => { who = (l.includes(app.me) ? l : [app.me, ...l]).slice(0, max); v.redraw(); })];
    });
  });
}

/** 一局。每種玩法自己畫，這裡管標題列、選單、被刪掉的時候 */
export function gamePage(app, id) {
  const g0 = app.store.get(id); if (!g0) { app.toast('這一局已經不在了'); return null; }
  return app.page((v) => {
    const s = app.store, ui = { items: null, enter: enter(app), poster: () => posterSheet(app, id), replay: (g) => openPage(app, g.data.play, { ...g.data }) }; v.el.classList.add('host-v', 'host-game'); const draw = GAME[g0.data.play](app, v, id, ui);
    v.right(app.more(() => { const g = s.get(id); return !g ? [] : [...(ui.items ? ui.items(g) : []), g.state === 'done' && { icon: 'image', label: '做成節目單', run: () => posterSheet(app, id) }, { icon: 'send', label: '把這一局傳到聊天', run: app.run(() => app.share(g, titleOf(g))) }, (g.author === app.me || app.lead) && { icon: 'trash', label: '刪掉這一局', bad: true, run: app.run(async () => { await s.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: app.run(() => s.restore(id)) } }); }) }]; }));
    v.draw(() => { const g = s.get(id); if (!g) { v.foot(); return empty({ icon: 'drama', title: '這一局已經刪掉了', action: { label: '回節目單', onclick: () => v.close() } }); } return draw(g); });
  });
}

export function pastPage(app) {
  return app.page((v) => {
    v.el.classList.add('host-v'); v.title('演過的'); let play = null;
    v.draw(() => {
      const all = P.games(app).filter((g) => g.state === 'done').sort((a, b) => b.changed - a.changed), kinds = P.ORDER.filter((k) => all.some((g) => g.data.play === k)), l = all.filter((g) => !play || g.data.play === play); let month = '';
      return all.length ? [kinds.length > 1 && h('div.host-kinds', { key: 'k', role: 'group', 'aria-label': '哪一種' }, kinds.map((k) => h('button', { key: k, 'aria-pressed': play === k, onclick: () => { play = play === k ? null : k; v.redraw(); } }, P.PLAYS[k].name))), h('div.host-past', { key: 'l' }, l.slice(0, 200).map((g) => { const d = new Date(g.changed), m = d.getFullYear() + '/' + d.getMonth(), head = m !== month; month = m; return [head && h('h3.host-h', { key: m }, (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + ' 年 ') + (d.getMonth() + 1) + ' 月'), lead(g.id, titleOf(g), [P.PLAYS[g.data.play].name === titleOf(g) ? '' : P.PLAYS[g.data.play].name + '，', d.getDate() + ' 日'], { onclick: () => gamePage(app, g.id) })]; }))] : empty({ icon: 'drama', title: '還沒有演過' });
    });
  });
}
