// 誰是臥底：台上站著幾頂帽子就是幾個人。每個人只拿得到自己的詞；都說完才一起打開，都投完才開票，全部在伺服器。
import { h, btn, icon } from '../../social/kit.mjs';
import * as P from './plays.mjs';
import { House, stamp, fresh, says, num } from './stage.mjs';
import { act, secret, talk, roll, lead } from './desk.mjs';

export function spyGame(app, v, id, ui) {
  const s = app.store, house = new House('spy'), mic = talk(id, () => v.redraw()), box = secret(app, id, () => v.redraw()); let shown = false, vote = null, edit = false, again = 0;
  const go = app.run(async () => { if (await app.stage.confirm({ title: '不等了？', text: '還沒做完的人這一輪就算沒說、沒投。', ok: '往下走' })) await act(app, id, 'go'); });
  ui.items = (g) => { const boss = g.duty === app.me || g.author === app.me || app.lead; return [g.state !== 'done' && { icon: 'check', label: '不玩了，公布答案', disabled: !boss, run: app.run(async () => { if (await app.stage.confirm({ title: '公布答案？', text: '每個人的詞都會打開，這一局就到這裡。', ok: '公布' })) await act(app, id, 'end'); }) }]; };
  /** 一輪：每個人說了什麼，最後誰出局 */
  const round = (g, l, r) => {
    const say = l.filter((t) => t.data.k === 'line' && t.data.r === r), out = l.find((t) => t.data.k === 'out' && t.data.r === r); if (!say.length && !out) return null; const votes = Object.entries(out?.data.votes || {}), got = (p) => votes.filter(([, x]) => x === p).length;
    return h('section.host-round', { key: 'r' + r }, h('h3.host-h', '第' + num(r) + '輪'), h('ol.host-script', say.map((t) => h('li.host-line', { key: t.id, class: [t.author === app.me && 'me', fresh(s, t.made) && 'new'] }, h('b.who', says(app, t.author)), h('div.say', h('p', { 'data-no-hans': '' }, t.body), got(t.author) > 0 && h('small', votes.filter(([, x]) => x === t.author).map(([p], i) => [i ? '、' : '', says(app, p)]), '投給他')), out?.data.out === t.author && stamp('out', t.id, fresh(s, out.made))))),
      out && h('p.host-cue', out.data.out ? ['（', says(app, out.data.out), out.data.spy ? '出局，他就是臥底' : '出局，不是他', '）'] : '（票數一樣，沒有人出局）'));
  };
  return (g) => {
    const d = g.data, done = g.state === 'done', l = P.turns(app, id), all = P.crew(app, g), alive = d.alive.filter((p) => all.includes(p)), did = d.did.includes(app.me), live = alive.includes(app.me), boss = g.duty === app.me || g.author === app.me || app.lead, bad = g.vault?.spy || [], rest = alive.filter((p) => !d.did.includes(p));
    v.title('誰是臥底', { sub: done ? '落幕' : '第 ' + d.r + ' 輪' }); house.set(all.map((p) => ({ out: !alive.includes(p) ? 1 : 0, band: done && bad.includes(p) ? 1 : 0 })), all.length < 5 ? all.map((p) => ({ text: says(app, p), on: !done && rest.includes(p) })) : []);
    const past = Array.from({ length: d.r }, (_, i) => round(g, l, d.r - i)).filter(Boolean), board = all.length > 4 && h('div.host-board', { key: 'board' }, all.map((p) => h('span', { key: p, class: !alive.includes(p) && 'out' }, h('b', says(app, p)), !alive.includes(p) ? '出局' : done ? '留到最後' : d.did.includes(p) ? (d.step === 'say' ? '寫好了' : '投好了') : '還沒')));
    if (done) { v.foot(btn('做成節目單', () => ui.poster(id), { icon: 'image' }), btn('再來一局', () => ui.replay(g), { kind: 'main' })); return [house.el, h('div.host-bill', { key: 'bill' }, h('small', d.win === 'spy' ? '臥底贏了' : d.win ? '抓到了' : '先玩到這裡'), h('h2', bad.length ? [bad.map((p, i) => [i ? '、' : '', says(app, p)]), '是臥底'] : '落幕')), board, roll(app, g), g.vault?.words && h('div.host-roll', { key: 'words' }, all.map((p) => lead(p, says(app, p), g.vault.words[p] || ''))), past]; }
    const x = box('r' + d.r + d.step + did + again, all.includes(app.me)), slip = x && h('button.host-slip', { key: 'slip', 'aria-expanded': shown, onclick: () => { shown = !shown; v.redraw(); } }, h('small', shown ? '你的詞' : '按一下看你的詞', icon(shown ? 'eye-off' : 'eye')), h('p', shown ? x.word : '＊＊＊'));
    if (d.step === 'say') {
      const write = live && (!did || edit); v.foot(write ? h('div.host-desk', { key: 'desk' }, h('div.host-turn', { key: 'turn' }, h('span', '不能直接說出來，也別說得太明白')), mic.draw(app, { hold: '用一句話形容你的詞', max: 40, go: async (w) => { await act(app, id, 'say', { say: w }); edit = false; again++; } })) : h('div.host-two', { key: 'two' }, live && btn('改一句', () => { mic.set(x?.say || ''); edit = true; v.redraw(); }), boss && d.did.length > 0 && btn('不等了', go), !live && !boss && h('p.host-idle', '你出局了，看他們怎麼說')));
      return [house.el, h('div.host-bill', { key: 'bill' }, h('small', live ? (did ? '寫好了' : '輪到你') : '第' + num(d.r) + '輪'), h('h2', did || !live ? ['等', rest.slice(0, 3).map((p, i) => [i ? '、' : '', says(app, p)]), rest.length > 3 ? '等 ' + rest.length + ' 個人' : ''] : '形容你的詞'), h('p', '大家都寫好了，才會一起打開')), slip, board, past];
    }
    const now = l.filter((t) => t.data.k === 'line' && t.data.r === d.r), told = x?.vote, choose = live && (!did || edit); if (vote && !alive.includes(vote)) vote = null;
    v.foot(choose ? btn(vote ? ['投給', says(app, vote)] : '選一個人', app.run(async () => { await act(app, id, 'vote', { who: vote }); edit = false; vote = null; again++; }), { kind: 'main', disabled: !vote }) : h('div.host-two', { key: 'two' }, live && btn('改投別人', () => { vote = told || null; edit = true; v.redraw(); }), boss && d.did.length > 0 && btn('不等了', go), !live && !boss && h('p.host-idle', '你出局了，看他們投給誰')));
    return [house.el, h('div.host-bill', { key: 'bill' }, h('small', '第' + num(d.r) + '輪投票'), h('h2', choose ? '誰的詞不一樣' : ['等', rest.slice(0, 3).map((p, i) => [i ? '、' : '', says(app, p)]), rest.length > 3 ? '等 ' + rest.length + ' 個人' : '', '投票']), !choose && told && h('p', '你投給', says(app, told))), slip,
      h('div.host-votes', { key: 'votes', role: 'radiogroup', 'aria-label': '投給誰' }, alive.map((p) => { const t = now.find((y) => y.author === p), on = (choose ? vote : told) === p; return h('button', { key: p, role: 'radio', 'aria-checked': on, disabled: !choose || p === app.me, onclick: () => { vote = on ? null : p; v.redraw(); } }, h('i', on && icon('check')), h('span', h('b', says(app, p)), h('p', t ? { 'data-no-hans': '' } : null, t ? t.body : '這一輪沒有說'))); })), board, past.slice(1)];
  };
}
