// 海龜湯：湯單、一碗湯、自己寫的湯、這一局。湯底在伺服器，主持人另外拿；其他人的裝置要等布幕拉開才收得到。
import { h, btn, textBtn, icon, input, area, field, segmented, waiting, broken, empty } from '../../social/kit.mjs';
import { rpc, prefs, cache } from '../../social/net.mjs';
import { askConsent, runAction } from '../../social/actions.mjs';
import * as P from './plays.mjs';
import { House, Show, script, line, stamp, fresh, says } from './stage.mjs';
import { act, deal, secret, talk, crowd, pick, roll } from './desk.mjs';

const BY = { me: ['我來主持', '你會看到湯底，回答大家的問題'], card: ['翻線索卡', '沒有人知道湯底，一張一張翻開來猜'], ai: ['請 AI 主持', '隨時都可以問，AI 來回答是或不是'] };
/** 開一局之前先問過大家：AI 要讀得到你們問的問題 */
const consent = (app) => askConsent(app.stage, { room: app.room.id, feature: 'host' });

/** 湯單：三十六碗，喝過的有記號 */
export function menuPage(app, enter) {
  return app.push((v) => {
    const mem = cache('host.shelf.' + app.room.id); let data = mem.get(), error = null, lv = 0; v.el.classList.add('host-v'); v.title('湯單');
    const read = async () => { try { data = mem.set(await rpc('host_shelf', { p_room: app.room.id })); error = null; } catch (e) { error = e; } v.redraw?.(); };
    v.draw(() => {
      if (!data) return error ? broken(error, read) : waiting('正在端上來'); const l = data.soups.filter((x) => !lv || x.lv === lv), n = data.soups.filter((x) => x.done).length;
      return [h('div.host-own', { key: 'own' }, h('button', { onclick: () => ownPage(app, enter) }, icon('pencil'), h('span', h('b', '自己寫一碗'), h('small', '你來當主持人'))), h('button', { onclick: app.run(() => fromAI(app, enter)) }, icon('sparkles'), h('span', h('b', '請 AI 出題'), h('small', '連湯底都沒有人知道')))),
        segmented([[0, '全部'], [1, P.THICK[1]], [2, P.THICK[2]], [3, P.THICK[3]]], lv, (x) => { lv = x; v.redraw(); }, { name: 'host-lv', label: '濃淡' }), h('p.host-note', { key: 'n' }, n ? '喝過 ' + n + ' 碗，還有 ' + (data.soups.length - n) + ' 碗' : data.soups.length + ' 碗，都是新的'),
        h('ol.host-menu', { key: 'menu' }, l.map((x) => h('li', { key: x.no }, h('button', { class: x.done && 'done', onclick: () => (x.game && !x.done && app.store.get(x.game) ? enter(x.game) : bowlPage(app, x, enter)) }, h('b', x.title), h('p', x.face), h('small', x.game && !x.done ? '正在喝' : x.done ? '喝過了' : P.THICK[x.lv])))))];
    });
    read(); v.onShow(read);
  });
}
/** 一碗湯：看湯面，決定誰來主持 */
function bowlPage(app, x, enter) {
  return app.push((v) => {
    let by = prefs.peek('host:by', 'me'), who = app.room.people.map((p) => p.id), busy = false; const house = new House('soup'); v.el.classList.add('host-v'); v.title(P.THICK[x.lv]);
    v.draw(() => {
      v.foot(btn('開演', app.run(async () => { if (busy) return; if (by === 'ai' && !await consent(app)) return; busy = true; v.redraw(); try { prefs.set('host:by', by); const id = await deal(app, 'soup', { no: x.no, by, who }); enter(id); v.close(); } finally { busy = false; if (v.alive) v.redraw(); } }), { kind: 'main', disabled: busy || who.length < 2 }));
      return [house.el, h('div.host-bill', { key: 'bill' }, h('h2', x.title), h('p.host-face', x.face)), pick('by', by, Object.entries(BY).map(([k, [a, b]]) => [k, a, b]), (k) => { by = k; v.redraw(); }, '誰來主持'), crowd(app, who, (l) => { who = l.includes(app.me) ? l : [app.me, ...l]; v.redraw(); })];
    });
  });
}
async function fromAI(app, enter) {
  if (!await consent(app)) return; const id = await deal(app, 'soup', { by: 'ai', who: app.room.people.map((p) => p.id) });
  const r = await runAction(app.stage, 'hostopen', { scope: app.room.id, title: '請 AI 出題', about: '一碗新的海龜湯', payload: { room: app.room.id, item: id } }).catch((e) => { app.stage.fail(e); return null; });
  if (!r) { await app.store.drop(id); return; } await app.store.sync(); enter(id);
}
/** 自己寫一碗。寫到一半會留著 */
function ownPage(app, enter) {
  return app.push((v) => {
    const key = 'draft:host:own', d = { title: '', face: '', truth: '', ...prefs.peek(key) }; let who = app.room.people.map((p) => p.id), sent = false; v.el.classList.add('host-v'); v.title('自己寫一碗'); const set = (k) => (x) => { const was = ok(); d[k] = x; prefs.set(key, { ...d }); if (was !== ok()) v.redraw(); }, ok = () => d.title.trim() && d.face.trim() && d.truth.trim();
    prefs.get(key).then((x) => { if (v.alive && x && !d.title && !d.face && !d.truth) { Object.assign(d, x); v.redraw(); } });
    v.draw(() => {
      v.foot(btn('開演', app.run(async () => { if (sent) return; sent = true; try { const id = await deal(app, 'soup', { title: d.title.trim(), face: d.face.trim(), truth: d.truth.trim(), who }); prefs.set(key, null); enter(id); v.close(); } finally { sent = false; } }), { kind: 'main', disabled: !ok() }));
      return [field('題目', input({ id: 'host-t', value: d.title, max: 24, placeholder: '一雙鞋', oninput: set('title') })), field('湯面，大家看得到的', area({ id: 'host-f', value: d.face, max: 600, rows: 3, placeholder: '只寫結局，越離奇越好', oninput: set('face') })), field('湯底，只有你看得到', area({ id: 'host-r', value: d.truth, max: 1500, rows: 5, placeholder: '到底發生了什麼事', oninput: set('truth') })), crowd(app, who, (l) => { who = l.includes(app.me) ? l : [app.me, ...l]; v.redraw(); }, '誰來喝')];
    });
  });
}

/** 這一局 */
export function soupGame(app, v, id, ui) {
  const s = app.store, house = new House('soup', { small: true }), show = new Show('soup', id, () => v.redraw()), mic = talk(id, () => v.redraw()), box = secret(app, id, () => v.redraw()); let guess = false, slip = true, note = '', at = 0, agreed = false;
  const mark = (t, x) => app.run(async () => { const m = { v: x }; if (note.trim()) m.t = note.trim(); note = ''; at = 0; await s.mark(t.id, 'say', m); });
  const end = (how, who) => app.run(() => act(app, id, 'end', { how, who }));
  // AI 主持：問的人的手機去請 AI 回答，把章蓋在自己那一行上
  const askAI = async (t) => { const g = s.get(id), r = await runAction(app.stage, 'hostsay', { scope: app.room.id, title: '請主持人回答', about: '「' + t.body + '」', payload: { room: app.room.id, item: id, say: t.body } }); if (!r) return; const x = r.data || r; await s.save(t.id, { data: { v: { yes: 'y', no: 'n', partly: 'p', unrelated: 'x' }[x.verdict] || (x.done ? 'hit' : 'x'), say: x.say || null } }); if (x.done && g.state !== 'done') await act(app, id, 'end', { how: 'solved', who: app.me }); };
  const add = async (body) => { const ai = P.soup(app, s.get(id)).ai; if (ai && !agreed) { if (!await consent(app)) return false; agreed = true; } const p = s.add('turn', { parent: id, body, data: { k: guess ? 'tell' : 'ask' } }); const t = await p; guess = false; if (ai) askAI(t).catch((e) => app.stage.fail(e)); };
  const row = (g, st) => (t) => {
    const k = t.data.k, r = st.say(t); if (k === 'card') return line(t.id, '線索', t.body, { free: false, cls: 'card', end: stamp(t.data.v, t.id, fresh(s, t.made)) });
    return line(t.id, says(app, t.author), k === 'tell' ? ['我猜，', t.body] : t.body, { me: t.author === app.me, cls: k, note: r?.t && ['（', h('span', { 'data-no-hans': '' }, r.t), '）'], end: r ? stamp(r.v, t.id, fresh(s, r.at)) : g.state !== 'done' && (st.host || st.ai) ? h('i.host-wait', st.ai && t.author === app.me ? textBtn('再問', app.run(() => askAI(t))) : '還沒答') : null, onclick: t.author === app.me && !r && g.state !== 'done' && !t.busy ? (e) => app.stage.menu(e.currentTarget, [{ icon: 'undo', label: '收回這一句', run: app.run(() => s.drop(t.id)) }]) : null });
  };
  /** 主持人的桌上：一次一題，蓋章 */
  const desk = (st) => {
    const n = st.open.length; at = Math.min(at, n - 1); if (!n) return [h('p.host-idle', { key: 'idle' }, st.asks.length ? '都回答了，等他們再問' : '等他們發問'), h('div.host-two', { key: 'two' }, st.left > 0 && btn('給一張線索', app.run(() => act(app, id, 'card')), { icon: 'lightbulb' }), btn('公布湯底', () => close(), {}))];
    const t = st.open[Math.max(0, at)], tell = t.data.k === 'tell'; return [h('div.host-q', { key: 'q' + t.id }, h('small', says(app, t.author), tell ? '說出他的答案' : '問', n > 1 && h('button', { onclick: () => { at = (at + 1) % n; v.redraw(); } }, '先看下一題（' + n + '）')), h('p', { 'data-no-hans': '' }, t.body)),
      input({ id: 'host-note', key: 'note', value: note, max: 60, placeholder: '補一句，不寫也可以', label: '補一句', oninput: (x) => { note = x; } }),
      h('div.host-stamps', { key: 'st' }, tell ? [h('button.hit', { onclick: end('solved', t.author) }, '猜到了'), h('button.p', { onclick: mark(t, 'p') }, '差一點'), h('button.n', { onclick: mark(t, 'n') }, '不是')] : [['y', '是'], ['n', '不是'], ['x', '無關'], ['p', '部分是']].map(([x, l]) => h('button', { key: x, class: x, onclick: mark(t, x) }, l)))];
  };
  const close = async () => { if (await app.stage.confirm({ title: '拉開布幕？', text: '湯底會讓大家都看到，這一局就到這裡。', ok: '公布' })) app.run(() => act(app, id, 'end', { how: 'open' }))(); };
  ui.items = (g) => [g.state !== 'done' && { icon: 'eye', label: '不猜了，看湯底', disabled: !!g.duty && g.duty !== app.me && !app.lead, run: close }];
  return (g) => {
    const st = P.soup(app, g), done = g.state === 'done', bank = g.data.no != null, by = g.data.by === 'ai' ? 'AI 主持' : st.host ? [says(app, st.host), '主持'] : '翻線索';
    v.title(g.title || '海龜湯', { sub: by });
    if (g.data.blank) { v.foot(); return empty({ icon: 'hourglass', title: '還沒有題目', text: 'AI 沒有把題目寫好。換一碗現成的湯吧。', action: { label: '看湯單', onclick: () => { v.close(); menuPage(app, ui.enter); } } }); }
    const face = h('p.host-face', { key: 'face', 'data-no-hans': bank ? undefined : '' }, g.body), log = st.l.length ? script(st.l, row(g, st)) : null;
    if (done) {
      const x = g.vault || {}; if (st.mine) show.open = true; v.foot(btn('做成節目單', () => ui.poster(id), { icon: 'image' }), btn('再來一碗', () => menuPage(app, ui.enter), { kind: 'main' }));
      return [show.draw('湯底在後面', h('small', '湯底'), h('p', { 'data-no-hans': bank ? undefined : '' }, x.truth || '這一局沒有留下湯底')), face, show.open && roll(app, g), show.open && log && h('h3.host-h', { key: 'h' }, '從頭到尾'), show.open && log];
    }
    const mine = st.mine ? box('t') : box(null, false);
    if (st.mine) v.foot(h('div.host-desk', { key: 'desk' }, desk(st)));
    else if (!st.host && !st.ai) v.foot(h('div.host-desk', { key: 'desk' }, mic.draw(app, { hold: '寫下你的推測', max: 200, go: (w) => { guess = true; return add(w); } }), st.left > 0 ? btn('翻一張線索，還有 ' + st.left + ' 張', app.run(() => act(app, id, 'card')), { kind: 'main', icon: 'layers', key: 'card' }) : btn('線索翻完了，看湯底', close, { kind: 'main', key: 'card' })));
    else v.foot(h('div.host-desk', { key: 'desk' }, h('div.host-turn', { key: 'turn' }, h('span', st.gone ? '主持人離開了，可以直接看湯底' : guess ? '把你想的整件事寫出來' : '只能問是或不是'), st.gone ? textBtn('看湯底', close) : textBtn(guess ? '再問一題' : '我知道答案了', () => { guess = !guess; v.redraw(); })), mic.draw(app, { hold: guess ? '其實是因為…' : '問一個是非題', max: guess ? 200 : 60, go: add })));
    return [house.el, face, st.mine && h('button.host-slip', { key: 'slip', 'aria-expanded': slip, onclick: () => { slip = !slip; v.redraw(); } }, h('small', '湯底，只有你看得到', icon(slip ? 'eye-off' : 'eye')), slip && h('p', { 'data-no-hans': bank ? undefined : '' }, mine ? mine.truth : '正在拿給你'), slip && mine?.keys && h('span', '講到' + mine.keys.map((k) => '「' + k + '」').join('') + '就算猜到')),
      log || h('p.host-quiet', { key: 'quiet' }, st.mine ? '他們問的會寫在這裡。' : st.host || st.ai ? '第一題由你來問。' : '先翻一張線索，或是直接寫下推測。')];
  };
}
