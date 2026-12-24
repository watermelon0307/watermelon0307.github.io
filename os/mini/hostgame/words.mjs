// 跟字有關的兩種：接龍（接詞、一人一句）、禁語（題目卡在台上，猜的人看到的是塗黑的版本）。
import { h, btn, textBtn, time } from '../../social/kit.mjs';
import * as P from './plays.mjs';
import { PAPER } from './art.mjs';
import { House, script, line, stamp, fresh, says } from './stage.mjs';
import { act, secret, talk, roll } from './desk.mjs';

const ink = (who, p) => ({ '--by': PAPER[Math.max(0, who.indexOf(p)) % PAPER.length][0] });
const legend = (app, who) => h('p.host-legend', { key: 'legend' }, who.map((p) => h('span', { key: p, style: ink(who, p) }, says(app, p))));

export function chainGame(app, v, id, ui) {
  const s = app.store, house = new House('chain', { small: true }), mic = talk(id, () => v.redraw()), end = app.run(() => act(app, id, 'end')); let swap = false;
  ui.items = (g) => [g.state !== 'done' && { icon: 'check', label: g.data.mode === 's' ? '故事寫到這裡' : '結束這一局', run: end }];
  const menu = (t, g) => (e) => app.stage.menu(e.currentTarget, [{ icon: 'clock', label: time.at(t.made), disabled: true }, g.state !== 'done' && !t.busy && (t.author === app.me || app.lead) && { icon: 'undo', label: t.author === app.me ? '收回' : '這個不算', run: app.run(async () => { await s.drop(t.id); app.toast('拿掉了', { action: { label: '復原', run: app.run(() => s.restore(t.id)) } }); }) }]);
  /** 整條鏈子。兩個詞共用的那個字圈起來，用接上去的人的顏色 */
  const ribbon = (g, st) => { const out = [h('b', { key: 'f' }, [...g.data.first].slice(0, -1).join('')), h('i', { key: 'j' }, [...g.data.first].at(-1))]; st.good.forEach((t, i) => { const c = [...P.bare(t.body)], nx = st.good[i + 1], linked = !t.data.swap; if (!linked) out.push(h('s', { key: 's' + t.id, 'aria-hidden': 'true' }), h('b', { key: 'h' + t.id }, c[0])); out.push(h('button', { key: t.id, style: ink(st.who, t.author), class: [fresh(s, t.made) && 'new', !nx && 'last'], onclick: menu(t, g), 'aria-label': t.body, 'data-no-hans': '' }, c.slice(1, -1).join(''), h('i', c.at(-1)))); }); return h('div.host-chain', { key: 'chain' }, out); };
  const story = (g, st) => h('div.host-story', { key: 'story' }, h('span', g.data.first), st.good.map((t) => h('span', { key: t.id, style: ink(st.who, t.author), class: ['by', fresh(s, t.made) && 'new'], 'data-no-hans': '' }, t.body)));
  return (g) => {
    const st = P.chain(app, g), done = g.state === 'done', all = [...g.data.first, ...st.good.flatMap((t) => [...P.bare(t.body)].slice(t.data.swap ? 0 : 1))].slice(-5).join(''), my = st.who.includes(app.me) && (st.last !== app.me || st.who.length < 2);
    v.title(st.story ? '一人一句' : '接龍', { sub: st.n + (st.story ? ' 句' : ' 個詞') }); house.set(st.story ? '一人一句話' : all);
    const body = st.story ? story(g, st) : ribbon(g, st);
    if (done) { v.foot(btn('做成節目單', () => ui.poster(id), { icon: 'image' }), btn('再來一局', () => ui.replay(g), { kind: 'main' })); return [house.el, h('div.host-bill', { key: 'bill' }, h('small', '落幕'), h('h2', st.story ? '故事寫完了' : '接了 ' + st.n + ' 個詞')), roll(app, g), legend(app, st.who), body]; }
    const err = !st.story && mic.text.trim() ? st.check(mic.text, swap) : '', slow = [...st.bad].slice(-3);
    v.foot(!my ? h('p.host-idle', { key: 'idle' }, '等別人接下去') : h('div.host-desk', { key: 'desk' }, !st.story && h('div.host-turn', { key: 'turn' }, h('span', { class: err && 'bad' }, err || (swap ? '隨便一個詞，重新開始' : '用「' + st.tail + '」開頭')), textBtn(swap ? '接原來的' : '換一個字', () => { swap = !swap; v.redraw(); })),
      mic.draw(app, st.story ? { hold: '接著寫', max: 200, go: (w) => s.add('turn', { parent: id, body: w, data: { k: 's' } }) } : { hold: swap ? '換個新的詞' : st.tail + '…', max: 16, need: 2, lead: !swap && h('i.host-ring', { key: 'ring' }, st.tail), go: async (w) => { const no = st.check(w, swap); if (no) { app.toast(no); return false; } await s.add('turn', { parent: id, body: P.bare(w), data: { k: 'w', ...(swap ? { swap: true } : {}) } }); swap = false; } })));
    const t = st.story && st.good.at(-1); return [house.el, legend(app, st.who), body, t && h('div.host-turn.solo', { key: 'last' }, h('span', '最後一句是', says(app, t.author), '寫的，', time.ago(t.made)), t.author === app.me && !t.busy && textBtn('收回', app.run(() => s.drop(t.id)))), slow.length > 0 && h('div.host-late', { key: 'late' }, slow.map(([k, why]) => { const t = s.get(k); return t && h('p', { key: k }, says(app, t.author), h('s', { 'data-no-hans': '' }, t.body), why); }))];
  };
}

const BLANK = [62, 88, 48, 76, 56];
export function tabooGame(app, v, id, ui) {
  const s = app.store, house = new House('taboo'), mic = talk(id, () => v.redraw()), box = secret(app, id, () => v.redraw()); let shut = false;
  ui.items = (g) => [g.state !== 'done' && (g.duty === app.me || app.lead) && { icon: 'redo', label: '跳過這個詞', run: app.run(() => act(app, id, 'pass')) }, g.state !== 'done' && { icon: 'check', label: '結束這一局', disabled: g.duty !== app.me && !app.lead && g.author !== app.me, run: app.run(() => act(app, id, 'end')) }];
  const ticks = (g, l) => h('div.host-ticks', { key: 'ticks', role: 'img', 'aria-label': '猜中 ' + g.data.hits + ' 個，一共 ' + g.data.goal + ' 個' }, Array.from({ length: g.data.goal }, (_, i) => { const r = l.find((t) => t.data.n === i + 1 && (t.data.k === 'hit' || t.data.k === 'pass')); return h('i', { class: [r?.data.k, g.state !== 'done' && i + 1 === g.data.n && 'now'] }); }));
  const row = (t) => { const k = t.data.k; return k === 'pass' ? line(t.id, says(app, t.author), ['跳過了「', t.data.w, '」'], { cls: 'pass', free: false }) : line(t.id, says(app, t.author), t.body, { me: t.author === app.me, cls: k, end: k === 'clue' ? null : stamp(k, t.id, fresh(s, t.made)), note: k === 'hit' ? ['答案是「', t.data.w, '」'] : null }); };
  return (g) => {
    const l = P.turns(app, id), d = g.data, done = g.state === 'done', mine = g.duty === app.me, now = l.filter((t) => t.data.n === d.n && !done), old = l.filter((t) => !now.includes(t)), clue = now.some((t) => t.data.k === 'clue'), in_ = P.crew(app, g).includes(app.me);
    v.title('禁語', { sub: done ? '落幕' : '第 ' + d.n + ' 個詞，一共 ' + d.goal + ' 個' });
    const past = old.length > 0 && [h('h3.host-h', { key: 'h' }, done ? '從頭到尾' : '前面的'), script(done ? old : [...old].reverse(), row, 'old')];
    if (done) { v.foot(btn('做成節目單', () => ui.poster(id), { icon: 'image' }), btn('再來一局', () => ui.replay(g), { kind: 'main' })); house.set(); return [house.el, h('div.host-bill', { key: 'bill' }, h('small', '落幕'), h('h2', '猜中 ' + d.hits + ' 個詞')), ticks(g, l), roll(app, g), past]; }
    const x = box('n' + d.n, mine); house.hold(mine ? h('div.host-card', { key: 'card' + d.n }, h('b', x && !shut ? x.word : '　'), h('ul', (x && !shut ? x.ban : BLANK).map((w) => (typeof w === 'string' ? h('li', { key: w }, w) : h('li.ink', { key: w, style: { width: w + '%' } }))))) : h('div.host-card.shut', { key: 'card' + d.n }, h('b', { 'aria-label': d.len + ' 個字' }, Array.from({ length: d.len }, () => h('i'))), h('ul', { 'aria-label': '塗掉的五個禁語' }, BLANK.map((w) => h('li.ink', { key: w, style: { width: w + '%' } })))));
    v.foot(!in_ ? h('p.host-idle', { key: 'idle' }, '你不在這一局裡，看看他們怎麼說') : h('div.host-desk', { key: 'desk' }, h('div.host-turn', { key: 'turn' }, h('span', mine ? '卡片上的字都不能用' : clue ? '有線索了，猜猜看' : ['等', says(app, g.duty), '先說一句']), mine ? textBtn(shut ? '看題目' : '遮起來', () => { shut = !shut; v.redraw(); }) : null),
      (mine || clue) && mic.draw(app, mine ? { hold: '用別的話形容它', max: 80, go: (w) => act(app, id, 'say', { say: w }) } : { hold: '是什麼', max: 20, go: async (w) => { const r = await act(app, id, 'say', { say: w }); if (r.data.n !== d.n || r.state === 'done') app.toast('猜中了'); } })));
    return [house.el, ticks(g, l), now.length ? script(now, row, 'now') : h('p.host-quiet', { key: 'quiet' }, mine ? '一句一句形容，' + (app.room.direct ? '對方' : '大家') + '就會猜。' : '這張卡有五個不能說的詞，出題的人正在想怎麼講。'), past];
  };
}
