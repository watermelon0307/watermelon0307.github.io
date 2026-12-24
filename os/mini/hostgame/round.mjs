// 輪流說話的兩種：我有你沒有（折手指）、真心話（那張椅子）。
import { h, btn, textBtn, iconBtn, time, chips } from '../../social/kit.mjs';
import { marks, myMark } from '../store.mjs';
import { pickPeople } from '../parts.mjs';
import * as P from './plays.mjs';
import { HAVE, TRUTH } from './content.mjs';
import { House, script, line, fresh, says } from './stage.mjs';
import { act, talk, roll } from './desk.mjs';

const ALL = Object.values(HAVE).flat();
/** 還沒說過的裡面隨便挑一個 */
const fresh1 = (all, used, now) => { const l = all.filter((x) => !used.has(x) && x !== now), from = l.length ? l : all; return from[Math.floor(Math.random() * from.length)]; };

export function haveGame(app, v, id, ui) {
  const s = app.store, house = new House('have'), mic = talk(id, () => v.redraw()), end = app.run(() => act(app, id, 'end')); ui.items = (g) => [g.state !== 'done' && { icon: 'check', label: '結束這一局', run: end }];
  const say = (t, x) => app.run(() => s.mark(t.id, 'have', x));
  const row = (st) => (t) => { const y = marks(t, 'have').filter((m) => m.v === 'y'), n = marks(t, 'have').filter((m) => m.v === 'n'), mine = myMark(t, 'have'); return line(t.id, says(app, t.author), ['我', t.body], { me: t.author === app.me, end: h('i.host-tally', { class: fresh(s, t.changed) && 'new' }, h('b', String(y.length)), '有', h('b', String(n.length)), '沒有'), onclick: st.who.includes(app.me) && t.author !== app.me && mine != null ? (e) => app.stage.menu(e.currentTarget, [{ icon: 'undo', label: mine === 'y' ? '改成我沒有' : '改成我也有', run: say(t, mine === 'y' ? 'n' : 'y') }]) : null }); };
  return (g) => {
    const st = P.have(app, g), done = g.state === 'done' || st.over, need = st.need[0], turn = !need && st.next === app.me && st.who.includes(app.me); v.title('我有你沒有', { sub: st.l.length ? '說了 ' + st.l.length + ' 件' : '每個人 ' + st.n + ' 根手指' });
    house.set(st.who.slice(0, 8).map((p) => Math.min(5, st.up(p))), st.who.length < 5 ? st.who.map((p) => ({ text: says(app, p), on: !done && (st.wait.includes(p) || (!st.wait.length && st.next === p)) })) : []);
    const log = st.l.length ? script([...st.l].reverse(), row(st)) : null, board = st.who.length > 4 && h('div.host-board', { key: 'board' }, st.who.map((p) => h('span', { key: p, class: !st.up(p) && 'out' }, h('b', says(app, p)), st.up(p) ? '剩 ' + st.up(p) + ' 根' : '折完了')));
    if (done) { v.foot(btn('做成節目單', () => ui.poster(id), { icon: 'image' }), btn('再來一局', () => ui.replay(g), { kind: 'main' })); return [house.el, h('div.host-bill', { key: 'bill' }, h('small', '落幕'), h('h2', st.win.length === 1 ? [says(app, st.win[0]), '留到最後'] : st.win.length ? '一起倒下' : '先玩到這裡')), board, roll(app, g), log && h('h3.host-h', { key: 'h' }, '說過的事'), log]; }
    let big, foot;
    if (need) { big = [h('small', says(app, need.author), '說'), h('h2', { 'data-no-hans': '' }, '我' + need.body), h('p', st.need.length > 1 ? '還有 ' + (st.need.length - 1) + ' 件等你回答' : '沒做過的話，折一根手指')]; foot = h('div.host-two', { key: 'two' }, btn('我沒有', say(need, 'n')), btn('我也有', say(need, 'y'))); }
    else if (turn) { big = [h('small', '輪到你'), h('h2.dim', '我', h('u', mic.text.trim() || '做過什麼')), h('p', st.wait.length ? '還有 ' + st.wait.length + ' 個人沒回答上一件，可以先說' : '說一件別人可能沒做過的')]; foot = h('div.host-desk', { key: 'desk' }, mic.draw(app, { hold: '……過', max: 60, label: '我做過什麼', lead: iconBtn('shuffle', '給我靈感', () => mic.put(fresh1(ALL, new Set(st.l.map((t) => t.body)), mic.text)), { key: 'idea' }), go: (w) => s.add('turn', { parent: id, body: w.replace(/^我/, ''), data: { k: 'have' } }) })); }
    else if (st.wait.length) big = [h('small', says(app, st.last.author), '說'), h('h2', { 'data-no-hans': '' }, '我' + st.last.body), h('p', '等', st.wait.slice(0, 3).map((p, i) => [i ? '、' : '', says(app, p)]), st.wait.length > 3 ? '等 ' + st.wait.length + ' 個人回答' : '回答')];
    else big = [h('small', '下一個'), h('h2', says(app, st.next)), h('p', '等他說一件做過的事')];
    v.foot(foot); return [house.el, h('div.host-bill', { key: 'bill' }, big), board, log && h('h3.host-h', { key: 'h' }, '說過的事'), log];
  };
}

export function truthGame(app, v, id, ui) {
  const s = app.store, house = new House('truth'), mic = talk(id, () => v.redraw()), end = app.run(() => act(app, id, 'end')); let to = null, lv = Object.keys(TRUTH)[0], own = false, drawn = '';
  ui.items = (g) => [g.state !== 'done' && { icon: 'check', label: '結束這一局', run: end }];
  const ask = (body, target) => s.add('turn', { parent: id, body, data: { k: 'q', to: target } });
  const pairs = (st) => script([...st.qs].reverse().filter((q) => st.answer(q)), (q) => { const a = st.answer(q); return h('li.host-pair', { key: q.id }, h('p.q', h('b', says(app, q.author)), h('span', { 'data-no-hans': '' }, q.body)), h('p.a', { class: a.data.skip && 'skip' }, h('b', says(app, a.author)), h('span', a.data.skip ? '這題不答' : h('span', { 'data-no-hans': '' }, a.body)))); });
  return (g) => {
    const st = P.truth(app, g), done = g.state === 'done', others = st.who.filter((p) => p !== app.me), q = st.now, mine = !q && (st.asker === app.me || st.late) && st.who.includes(app.me), log = st.qs.some((x) => st.answer(x)) ? pairs(st) : null; if (!others.includes(to)) to = others.length === 1 ? others[0] : null;
    v.title('真心話', { sub: st.qs.length ? '第 ' + st.qs.length + ' 題' : '' }); house.set(null, done ? [] : [{ text: q ? says(app, q.data.to) : mine ? (to ? says(app, to) : '誰來坐') : says(app, st.asker), on: true }]);
    if (done) { v.foot(btn('做成節目單', () => ui.poster(id), { icon: 'image' }), btn('再來一局', () => ui.replay(g), { kind: 'main' })); return [house.el, h('div.host-bill', { key: 'bill' }, h('small', '落幕'), h('h2', '說了 ' + st.qs.filter((x) => st.answer(x) && !st.answer(x).data.skip).length + ' 句真心話')), roll(app, g), log && h('h3.host-h', { key: 'h' }, '問過的'), log]; }
    if (q) {
      const me = q.data.to === app.me; v.foot(me ? h('div.host-desk', { key: 'desk' }, h('div.host-turn', { key: 'turn' }, h('span', '答完換你問'), textBtn('這題不答', app.run(() => s.add('turn', { parent: id, data: { k: 'a', of: q.id, to: q.author, skip: true } })))), mic.draw(app, { hold: '老實說', max: 500, go: (w) => s.add('turn', { parent: id, body: w, data: { k: 'a', of: q.id, to: q.author } }) })) : null);
      return [house.el, h('div.host-bill', { key: 'bill' }, h('small', says(app, q.author), '問'), h('h2', { 'data-no-hans': '' }, q.body), h('p', me ? '輪到你說' : ['等', says(app, q.data.to), '回答，', time.ago(q.made), '問的']), q.author === app.me && !q.busy && textBtn('收回這一題', app.run(() => s.drop(q.id)))), log && h('h3.host-h', { key: 'h' }, '問過的'), log];
    }
    if (!mine) { v.foot(); return [house.el, h('div.host-bill', { key: 'bill' }, h('small', '下一個發問'), h('h2', says(app, st.asker)), h('p', '等他想一個問題')), log && h('h3.host-h', { key: 'h' }, '問過的'), log]; }
    const used = new Set(st.qs.map((x) => x.body)); if (!drawn || used.has(drawn)) drawn = fresh1(TRUTH[lv], used, drawn);
    v.foot(h('div.host-desk', { key: 'desk' }, own ? mic.draw(app, { hold: '你想知道什麼', max: 120, go: (w) => (to ? ask(w, to) : (app.toast('先選要問誰'), false)) }) : btn('就問這題', app.run(async () => { const w = drawn; drawn = ''; await ask(w, to); }), { kind: 'main', disabled: !to, key: 'ask' })));
    return [house.el, h('div.host-bill', { key: 'bill' }, h('small', st.asker === app.me ? '輪到你問' : [says(app, st.asker), '很久沒來，你可以先問']), own ? h('h2.dim', h('u', mic.text.trim() || '自己寫一題')) : h('h2', drawn), h('div.host-act2', own ? null : textBtn('換一題', () => { drawn = fresh1(TRUTH[lv], used, drawn); v.redraw(); }), textBtn(own ? '抽題目' : '自己寫', () => { own = !own; v.redraw(); }))),
      !own && chips(Object.keys(TRUTH).map((k) => [k, k]), lv, (k) => { lv = k; drawn = fresh1(TRUTH[lv], used, drawn); v.redraw(); }, { label: '多深' }), others.length > 1 && h('div.host-crowd', { key: 'to' }, h('h3', '請誰坐上去'), pickPeople(app.room, to ? [to] : [], (l) => { to = l[0] || null; v.redraw(); }, { one: true, people: app.room.people.filter((p) => others.includes(p.id)) })), log && h('h3.host-h', { key: 'h' }, '問過的'), log];
  };
}
