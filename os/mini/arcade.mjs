// 聊天室的小遊戲：同一組題目大家各自玩，成績並排；還有兩個人的交換問卷。題庫與玩法和自己玩的那一套共用（os/den/arcade-*.mjs）。
//   round 一局   data { g 遊戲, seed, only? 只考這些作品, qs? 猜番的題目 }：同一個 seed 每台裝置出同一組題
//   score 成績   parent＝round，data { n, of, note }：每個人一局只算第一次
//   paper 交換問卷 data.q 出題的人挑的五題 · pick 對方挑的五題（parent＝paper）· reply data.a 回答（parent＝paper）
// 回答在兩邊都寫完之前由伺服器蓋住（reply 的 hide='both'），這裡只拿得到「寫好了」。成績是各自的裝置算的，只當好玩。
import { h, btn, iconBtn, avatar, row, section, list, area, field, segmented, input, empty, waiting, name, nameOf, time, css, clone } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { GAMES, ready, bank, clues, shuffle, seed } from '../den/arcade-core.mjs';
import { art } from '../den/arcade-kit.mjs';
import { play } from '../den/arcade-play.mjs';
import { pickWorks } from '../den/arcade.mjs';
await Promise.all([css(import.meta.url, './arcade.css'), css(import.meta.url, '../den/arcade.css')]);

/** 英文名字前後空一格，中文名字不用 */
const gap = (t) => (/^[\x21-\x7e]/.test(t) ? ' ' : '') + t + (/[\x21-\x7e]$/.test(t) ? ' ' : '');
const PLAY = ['roles', 'world', 'riddle', 'scene', 'shadow', 'years'];
const gameName = (r) => (r.data.qs ? '猜番' : GAMES[r.data.g]?.name || '小遊戲');
const rounds = (app) => app.store.list('round', { where: (r) => GAMES[r.data.g], sort: (a, b) => b.made - a.made });
const papers = (app) => app.store.list('paper', { where: (r) => Array.isArray(r.data.q), sort: (a, b) => b.made - a.made });
/** 每個人的第一次成績，高的在前 */
const board = (app, r) => { const by = new Map(); for (const s of app.store.list('score', { parent: r.id }).sort((a, b) => a.made - b.made)) if (!by.has(s.author)) by.set(s.author, s); return [...by.values()].sort((a, b) => (b.data.n || 0) - (a.data.n || 0) || a.made - b.made); };
const mineOf = (app, r) => board(app, r).find((s) => s.author === app.me);

export default {
  async open(app, item) { home(app, ONLY[item] ? item : ''); const x = item && app.store.get(item); if (x?.kind === 'round') openRound(app, item); if (x?.kind === 'paper') openPaper(app, item); },
  brief(app) { const r = rounds(app).find((x) => !mineOf(app, x)); if (r) return gameName(r) + '等你玩'; const p = papers(app).map((x) => look(app, x)).find((x) => x.todo); return p ? '交換問卷等你寫' : null; }
};

// ---------- 首頁 ----------
/** 從抽屜的「猜番」「交換問卷」進來，就只有那一種 */
const ONLY = { guess: '猜番', asks: '交換問卷' };
function home(app, only = '') {
  let more = 12;
  app.page((v) => {
    v.title(ONLY[only] || '小遊戲', { sub: app.room.title }); v.right(app.more([])); v.el.classList.add('am');
    v.draw(() => {
      const all = only === 'asks' ? [] : rounds(app).filter((r) => !only || r.data.qs), now = all.find((r) => !mineOf(app, r)) || all[0], ps = only === 'guess' ? [] : papers(app).map((p) => look(app, p)), can = !locked(app), todo = ps.filter((p) => p.todo), old = [...all.filter((r) => r !== now).map((r) => ({ at: r.made, id: r.id, r })), ...ps.filter((p) => !p.todo).map((p) => ({ at: p.p.made, id: p.p.id, p }))].sort((a, b) => b.at - a.at);
      if (only) v.foot(can && btn(only === 'guess' ? '出一局' : '出一份', () => (only === 'guess' ? fromShelf(app) : newPaper(app)), { kind: now && !mineOf(app, now) ? 'soft' : 'main', block: true, icon: 'plus' }));
      return [lockBar(app), now && lead(app, now), only && !now && !ps.length && [h('div.am-fig', { key: 'f' }, art(only === 'guess' ? 'riddle' : 'hundred', 84)), h('p.am-say', { key: 's' }, only === 'guess' ? '從共同坑單出題，看線索猜作品。' : app.room.direct ? '各挑五題給對方，都寫完才打開。' : '挑五題，大家都答。')],
        todo.length > 0 && list(todo.map((p) => row({ key: p.p.id, icon: 'mail', title: '交換問卷', value: p.say, onclick: () => openPaper(app, p.p.id) }))),
        can && !only && section(all.length ? '開新的一局' : '挑一個', { key: 'new' }, h('div.am-games', PLAY.map((g) => h('button', { key: g, onclick: () => begin(app, g) }, art(g, 44), h('b', GAMES[g].name))))),
        can && !only && h('div.so-list', { key: 'two', style: { marginTop: '16px' } }, row({ icon: 'library', title: '猜番', sub: '從共同坑單出題', onclick: () => fromShelf(app) }), row({ icon: 'mail', title: '交換問卷', sub: app.room.direct ? '各挑五題給對方' : '挑五題，大家都答', onclick: () => newPaper(app) }), row({ icon: 'gamepad', title: '自己玩', sub: '成分鑑定、賓果、百題', onclick: () => go(app.stage, 'arcade') })),
        old.length > 0 && section('玩過的', { key: 'old' }, list(old.slice(0, more).map((x) => (x.r ? row({ key: x.id, title: gameName(x.r), sub: time.ago(x.at), value: podium(app, x.r), onclick: () => openRound(app, x.id) }) : row({ key: x.id, title: '交換問卷', sub: time.ago(x.at), value: x.p.say, onclick: () => openPaper(app, x.id) })))), old.length > more && btn('看更早的', () => { more += 24; v.redraw(); }, { kind: 'text', block: true }))]; });
  });
}
const podium = (app, r) => { const b = board(app, r); return !b.length ? '還沒有人玩' : !mineOf(app, r) ? '等你玩' : b.length === 1 ? '等其他人' : nameOf(app.room.person(b[0].author)) + ' ' + b[0].data.n + ' ' + GAMES[r.data.g].unit; };
function lead(app, r) { const mine = mineOf(app, r); return h('div.am-now', { key: 'now' }, h('header', art(r.data.g, 52), h('div', h('h2', gameName(r)), h('small', nameOf(app.room.person(r.author)) + ' 開的・' + time.ago(r.made)))), scores(app, r), (mine || !locked(app)) && btn(mine ? '看成績' : '開始', () => (mine ? openRound(app, r.id) : run(app, r)), { kind: mine ? 'soft' : 'main', block: true })); }

// ---------- 開一局 ----------
async function make(app, data, title) {
  const p = app.store.add('round', { title, data }); try { await p; } catch (e) { oops(app)(e); return null; }
  app.share({ id: p.id }, title).catch(() => {}); run(app, app.store.get(p.id)); return p.id;
}
function begin(app, g) {
  if (g !== 'world') return make(app, { g, seed: seed() }, GAMES[g].name);
  return pickWorks(app.stage, { title: '選大家都看過的', ok: '開始', save: 'arcade.room', use: async (only) => { app.stage.pop(); await make(app, { g, seed: seed(), only: only.slice(0, 200) }, GAMES[g].name); } });
}
// 猜番：從這個聊天室的共同坑單出題。線索照規則產生，不用 AI，也不花錢
const fromShelf = (app) => app.stage.toast('正在看共同坑單', { ms: 1200 }) || (async () => {
  try {
    await ready(); let since = 0, items = []; for (let i = 0; i < 8; i++) { const r = await rpc('mini', { p_room: app.room.id, p_app: 'library', p_since: since }); items.push(...r.items); if (!r.more) break; since = r.rev; }
    const qs = [...new Map(items.filter((x) => x.kind === 'work' && !x.gone && x.title).map((x) => clues({ title: x.title, cat: x.data?.cat, topic: x.data?.topic, year: x.data?.year })).filter(Boolean).map((q) => [q.w || q.title, q])).values()];
    if (qs.length < 3) { if (await app.stage.confirm({ title: '共同坑單的作品不夠', text: '要有 3 部以上認得出年份或題材的作品，現在有 ' + qs.length + ' 部。', ok: '去共同坑單' })) app.host.open('library'); return; }
    await make(app, { g: 'riddle', seed: seed(), qs: shuffle(qs).slice(0, 5).map((q) => ({ w: q.w, title: q.title.slice(0, 60), answer: q.answer.slice(0, 60), alt: q.alt.map((x) => x.slice(0, 60)), clues: q.clues, from: q.from.slice(0, 60) })) }, '猜番');
  } catch (e) { app.stage.fail(e); }
})();
function run(app, r) {
  if (!r || mineOf(app, r)) return openRound(app, r.id);
  return play(app.stage, r.data.g, { title: gameName(r), seed: r.data.seed, only: r.data.only, qs: r.data.qs ? clone(r.data.qs) : undefined, onDone: async (x) => {
    try { if (!mineOf(app, r)) await app.store.add('score', { parent: r.id, data: { n: x.score, of: x.of || null, note: x.note || '', miss: (x.misses || []).slice(0, 20).map((m) => ({ q: String(m.q || '').slice(0, 60), a: String(m.a).slice(0, 40), f: String(m.from || '').slice(0, 40) })) } }); } catch (e) { oops(app)(e); } openRound(app, r.id); } });
}

// ---------- 一局的成績 ----------
function scores(app, r) {
  const b = board(app, r), mine = b.find((s) => s.author === app.me), top = Math.max(1, ...b.map((s) => s.data.of || s.data.n || 0)), rest = app.room.people.filter((p) => !b.some((s) => s.author === p.id)), unit = GAMES[r.data.g].unit;
  // 自己還沒玩：只看得到誰玩過，數字先蓋著，也不照名次排
  if (!mine) b.sort((a, b) => a.made - b.made);
  const cell = (p, s) => h('li', { key: p.id, class: [s && mine && s === b[0] && b.length > 1 && 'top'] }, avatar(p, 36, { plain: true }), h('span.n', name(nameOf(p))), s ? (mine ? [h('i', { style: { '--v': (s.data.n || 0) / top } }), h('b', String(s.data.n), h('small', unit))] : h('em', '玩過了')) : h('em', '還沒玩'));
  const people = [...b.map((s) => cell(app.room.person(s.author), s)), ...rest.slice(0, app.room.direct ? 2 : Math.max(0, 6 - b.length)).map((p) => cell(p, null))];
  return h('ol.am-board', { key: 'b', class: app.room.direct && people.length > 1 && 'duo' }, people, !app.room.direct && rest.length > Math.max(0, 6 - b.length) && h('li.more', { key: 'more' }, '還有 ' + (rest.length - Math.max(0, 6 - b.length)) + ' 人沒玩'));
}
function openRound(app, id) {
  if (app.at?.id === id && app.at.v.alive) return app.at.v.redraw();
  app.page((v) => {
    app.at = { id, v }; v.el.classList.add('am');
    v.draw(() => { const r = app.store.get(id); if (!r || r.gone) { v.right(); v.foot(); return empty({ title: '這一局已經刪掉了' }); } const mine = mineOf(app, r), can = !locked(app); v.title(gameName(r), { sub: time.date(r.made) }); v.right(app.more(() => [(r.author === app.me || app.room.lead) && { icon: 'trash', label: '刪掉這一局', bad: true, run: async () => { if (await app.stage.confirm({ title: '刪掉這一局？', text: '大家的成績會一起刪掉。', ok: '刪掉', danger: true })) { try { await app.store.drop(id); v.close(); } catch (e) { oops(app)(e); } } } }], { share: () => ({ id }) }));
      v.foot(can && (mine ? btn('再來一局', () => { v.close(); if (r.data.qs) fromShelf(app); else begin(app, r.data.g); }, { kind: 'main', block: true }) : btn('開始', () => run(app, r), { kind: 'main', block: true })));
      return [lockBar(app), h('div.am-fig', { key: 'f' }, art(r.data.g, 84)), scores(app, r), mine?.data.miss?.length > 0 && section('你錯過的', { key: 'm' }, h('ol.ar-miss', mine.data.miss.map((x, i) => h('li', { key: i }, x.q && h('p', x.q), h('b', x.a), x.f && x.f !== x.a && h('small', '《' + x.f + '》')))))]; });
  });
}

// ---------- 交換問卷 ----------
/** 這一份走到哪裡。ask＝要我回答的五題（兩個人時是對方挑的；一群人時是開的人挑的） */
function look(app, p) {
  const duo = app.room.direct && !p.data.all, picks = app.store.list('pick', { parent: p.id }), other = picks.find((x) => x.author !== p.author) || null, own = p.author === app.me, replies = app.store.list('reply', { parent: p.id }), mine = replies.find((x) => x.author === app.me) || null, open = replies.filter((x) => x !== mine && !x.sealed && Array.isArray(x.data.a));
  const ask = duo && own ? other?.data.q || null : p.data.q, given = duo ? (own ? p.data.q : other?.data.q || null) : p.data.q, pick = duo && !own && !other, write = !pick && ask && !mine;
  return { p, duo, own, ask, given, mine, replies, open, pick, write, todo: pick || write, say: pick ? '等你挑題' : write ? '等你寫' : open.length ? '打開了' : '等對方' };
}
const newPaper = (app) => choose(app, '挑五題', async (q) => { const p = app.store.add('paper', { title: '交換問卷', data: { q, ...(app.room.direct ? {} : { all: 1 }) } }); await p; app.share({ id: p.id }, '交換問卷').catch(() => {}); openPaper(app, p.id); });
function choose(app, title, done) {
  let on = [], cat = '', own = '';
  app.push((v) => {
    let rows = null; v.title(title); v.el.classList.add('am'); bank('swap').then((b) => { rows = b.rows; if (v.alive) v.redraw(); }, (e) => app.stage.fail(e));
    const foot = () => v.foot(btn('隨機補滿', () => { on = [...on, ...shuffle(rows.map((r) => r[1]).filter((t) => !on.includes(t) && (app.room.direct || !/一起|我們/.test(t))))].slice(0, 5); v.redraw(); foot(); }, { class: 'fit', disabled: on.length > 4 || !rows }), btn('送出（' + on.length + ' / 5）', app.run(async () => { await done(on).catch((e) => { oops(app)(e); throw Object.assign(e, { name: 'AbortError' }); }); app.stage.pop(v); }), { kind: 'main', disabled: on.length !== 5 }));
    const flip = (t) => { if (on.includes(t)) on = on.filter((x) => x !== t); else if (on.length < 5) on = [...on, t]; else return app.toast('已經選滿五題'); v.redraw(); foot(); };
    v.draw(() => { if (!rows) return waiting(); foot(); const cats = [...new Set(rows.map((r) => r[0]))], mine = on.filter((t) => !rows.some((r) => r[1] === t));
      return [segmented([['', '全部'], ...cats.slice(0, 5).map((c) => [c, c])], cat, (c) => { cat = c; v.redraw(); }, { label: '分類', name: 'swap-cat' }),
        section(null, { key: 'own' }, list([...mine.map((t) => row({ key: t, title: t, wrap: true, checked: true, square: true, onclick: () => flip(t) })), h('div.am-own', { key: 'in' }, input({ value: own, max: 60, placeholder: '自己寫一題', label: '自己寫一題', oninput: (x) => { own = x; }, onenter: add }), iconBtn('plus', '加入', add))])),
        list(rows.filter((r) => !cat || r[0] === cat).map((r) => row({ key: r[1], title: r[1], wrap: true, checked: on.includes(r[1]), square: true, onclick: () => flip(r[1]) })))]; });
    const add = () => { const t = own.trim(); if (!t || on.includes(t)) return; if (on.length > 4) return app.toast('已經選滿五題'); own = ''; const box = v.body.querySelector('.am-own input'); if (box) box.value = ''; flip(t); };
  });
}
function openPaper(app, id) {
  const draft = {};
  app.page((v) => {
    v.el.classList.add('am'); const back = (e) => { oops(app)(e); throw Object.assign(new Error(), { name: 'AbortError' }); };
    v.guard(() => !Object.values(draft).some((x) => x.trim()) || !look(app, app.store.get(id)).write || app.stage.confirm({ title: '還沒寫完就離開？', text: '寫到一半的不會留下。', ok: '離開' }));
    v.draw(() => {
      const p = app.store.get(id); v.title('交換問卷'); if (!p || p.gone) { v.right(); v.foot(); return empty({ title: '這一份已經刪掉了' }); } const L = look(app, p), can = !locked(app), who = gap(nameOf(app.room.person(p.author === app.me ? app.room.others[0]?.id : p.author)));
      v.right(app.more(() => [(L.own || app.room.lead) && { icon: 'trash', label: '刪掉這一份', bad: true, run: async () => { if (await app.stage.confirm({ title: '刪掉這一份問卷？', text: '兩邊的回答會一起刪掉。', ok: '刪掉', danger: true })) { try { await app.store.drop(id); for (const k in draft) delete draft[k]; v.close(); } catch (e) { oops(app)(e); } } } }], { share: () => ({ id }) }));
      if (L.pick) { v.foot(can && btn('挑五題回給' + who.trimEnd(), () => choose(app, '挑五題給' + who.trimEnd(), (q) => app.store.add('pick', { parent: id, data: { q } })), { kind: 'main', block: true })); return [lockBar(app), h('div.am-fig', { key: 'f' }, art('hundred', 84)), h('p.am-say', { key: 's' }, who.trim() + ' 挑好五題了，換你也挑五題。')]; }
      if (L.write) { const full = () => L.ask.every((_, i) => draft[i]?.trim()), foot = () => v.foot(can && btn('交出去', app.run(async () => { await app.store.add('reply', { parent: id, data: { a: L.ask.map((_, i) => draft[i].trim()) } }).catch(back); await app.store.sync().catch(() => {}); for (const k in draft) delete draft[k]; v.redraw(); }), { kind: 'main', block: true, disabled: !full() })); foot();
        return [lockBar(app), h('p.am-say', { key: 's' }, (L.duo ? '兩邊都寫完才會打開。' : '寫完就看得到大家的。') + '交出去之後不能改。'), h('ol.am-write', { key: 'w' }, L.ask.map((q, i) => h('li', { key: i }, field(q, area({ key: 'a' + i, value: draft[i] || '', max: 300, rows: 2, label: q, placeholder: '寫下答案', oninput: (x) => { draft[i] = x; foot(); } })))))]; }
      v.foot(); if (!L.ask || !L.open.length) return [lockBar(app), h('div.am-fig', { key: 'f' }, art('hundred', 84)), h('p.am-say', { key: 's' }, !L.ask ? '等' + who + '也挑五題給你。' : L.replies.length > 1 ? '正在打開' : '你寫好了，等' + (L.duo ? who.trimEnd() : '其他人') + '。'), L.mine && section('你寫的', { key: 'm' }, h('div.am-qa', L.ask.map((q, i) => qa(app, q, [[app.room.person(app.me), L.mine.data.a[i]]]))))];
      if (!L.duo) return section(null, { key: 'all' }, h('div.am-qa', L.ask.map((q, i) => qa(app, q, [[app.room.person(app.me), L.mine.data.a[i]], ...L.open.map((x) => [app.room.person(x.author), x.data.a[i]])]))));
      const them = L.open[0], P = app.room.person(them.author);
      return [section('你問' + gap(nameOf(P)) + '的', { key: 'a' }, h('div.am-qa', L.given.map((q, i) => qa(app, q, [[P, them.data.a[i]]])))), section(gap(nameOf(P)).trimStart() + '問你的', { key: 'b' }, h('div.am-qa', L.ask.map((q, i) => qa(app, q, [[app.room.person(app.me), L.mine.data.a[i]]]))))];
    });
  });
}
const qa = (app, q, all) => h('div', { key: q }, h('h3', { 'data-no-hans': '' }, q), all.map(([p, t], i) => h('p', { key: i }, avatar(p, 24, { plain: true }), h('span', { 'data-no-hans': '' }, t ?? '跳過'))));
