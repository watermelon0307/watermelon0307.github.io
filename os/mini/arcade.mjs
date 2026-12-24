// 聊天室的小遊戲：同一份題目，各自找時間玩，交了才看得到別人的。遊戲本身在 os/den/games，跟次元小窩是同一份。
//   round 一局：data = { game, lv | board, own, title | ch }；state 'done' ＝ 結算了，沒交的也看得到、不能再交
//   score 成績：編號就是那一局的編號，內容由伺服器從玩完的紀錄填（20270322 的 __arcade_hand），這裡只負責交
// 桌上的每一局都夾著一張傳閱單：交了的人在自己那一格蓋章。
import { h, svg, btn, empty, avatar, name, time } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { game, loadTable, table, note, TITLE } from '../den/games/table.mjs';
import { dice, cut } from '../den/games/bits.mjs';

const KEYS = ['guess', 'bingo', 'taste', 'order', 'hundred'], M = {};
const begun = cache('arcade.begun', 6000);   // 這台手機上開始過、還沒交的
const mark = (id, on) => { const x = begun.get() || {}; if (on) x[id] = Date.now(); else delete x[id]; const keep = Object.entries(x).sort((a, b) => b[1] - a[1]).slice(0, 40); begun.set(Object.fromEntries(keep)); };

/* ---------- 一局現在的樣子 ---------- */
const titleOf = (r) => r.title || M[r.data.game]?.room.title(r.data) || TITLE[r.data.game] || '一局';
const nm = (app, pid) => (pid === app.me ? '我' : app.room.nameOf(pid));
/** 發到聊天的字：用大家都看得到的名字，不用我自己寫的備註 */
const open_ = (app, pid) => { const p = app.room.person(pid); return p.nick || p.nickname; };
/** { all:[{ person, run }]（看得到內容的）, got:交了的人, mine, left:還沒交的人, over:結算了 } */
function state(app, r, by) {
  const list = by ? by.get(r.id) || [] : app.store.list('score', { parent: r.id }), got = new Set(list.map((x) => x.author)), over = r.state === 'done';
  const all = list.filter((x) => !x.sealed && x.data.game).map((x) => ({ person: { ...app.room.person(x.author), id: x.author }, run: { id: x.id, game: x.data.game, state: 'done', score: x.data.score || 0, data: x.data, title: x.title, sub: x.body, round: r.id, at: x.made, mine: x.author === app.me } }));
  return { all, got, over, mine: all.find((x) => x.run.mine), left: app.room.people.filter((p) => !got.has(p.id)) };
}
const best = (app, r, s) => (s.all.length ? M[r.data.game].room.sum(s.all, (x) => nm(app, x.person.id)) : '');
/** 圖說的第二行 */
function line(app, r, s) {
  const who = [...s.got].filter((p) => p !== app.me);
  if (s.over) return s.all.length ? '結算了，' + best(app, r, s) : '結算了，沒有人交'; if (s.mine && !s.left.length) return best(app, r, s);
  if (s.mine) return s.left.length === 1 ? ['等', name(app.room.nameOf(s.left[0].id))] : '交了 ' + s.got.size + ' 個，還差 ' + s.left.length + ' 個'; if (!who.length) return begun.get()?.[r.id] ? '你玩到一半' : '還沒有人交';
  return who.length === 1 ? [name(app.room.nameOf(who[0])), '交了，換你'] : who.length + ' 個人交了，換你';
}

/* ---------- 傳閱單 ---------- */
const CLIP = 'M15.500 9.500v15.200a5 5 0 0 1-10 0V7.200a3.600 3.600 0 0 1 7.200 0v16.300a1.900 1.900 0 0 1-3.800 0V9.500';
/** 印章上的兩個字：中文取後兩個，其他取前兩個 */
const chop = (t) => { const c = [...String(t || '').replace(/[\s_.\-]+/g, '')], cn = c.filter((x) => /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(x)); return cn.length > 1 ? cn.slice(-2) : c.slice(0, 2); };
function slip(app, r, s, { big } = {}) {
  const per = big ? 5 : 4, room = app.room, seat = room.people.map((p) => p.id), gone = [...s.got].filter((p) => !seat.includes(p)), all = [...seat, ...gone], most = big ? 50 : room.direct ? 2 : 8;
  // 人多的時候：小張的先放交了的，最後一格寫還有幾個人
  const show = all.length <= most ? all : [...all.filter((p) => s.got.has(p)), ...all.filter((p) => !s.got.has(p))].slice(0, most - 1), rest = all.length - show.length, n = show.length + (rest ? 1 : 0), cols = Math.min(per, Math.max(room.direct ? 2 : 1, n)), pad = (cols - (n % cols)) % cols;
  return h('span.gm-route', { class: [big && 'big', room.direct && 'two'], style: { '--n': cols } }, svg('svg', { viewBox: '0 0 21 34', class: 'clip', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: CLIP, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round' })), h('span.top', h('b', '傳閱'), h('time', time.date(r.made))),
    h('span.cells', show.map((p) => { const d = dice(r.id + p), t = room.nameOf(p); return h('span.cell', { key: p }, h('small', { 'data-no-hans': '' }, p === app.me ? '我' : cut(t, 4)), s.got.has(p) && h('i', { style: { '--t': (d() * 34 - 17).toFixed(0) + 'deg', '--x': (d() * 4 - 2).toFixed(1) + 'px' } }, chop(t).map((c, i) => h('u', { key: i }, c)))); }), rest > 0 && h('span.cell.rest', { key: 'rest' }, h('b', '＋' + rest)), Array.from({ length: pad }, (_, i) => h('span.cell.pad', { key: 'x' + i }))));
}

/* ---------- 桌面 ---------- */
function home(app) {
  return app.page((v) => {
    v.title('小遊戲', { sub: app.room.title }); v.right(app.more());
    const pack = ([r, s]) => { const m = M[r.data.game]; return h('button.gm-pack', { key: r.id, class: 'x-' + r.data.game, onclick: () => roundPage(app, r.id) }, h('span.o', m.room.face({ ...r.data, round: r.id }, s.mine?.run)), slip(app, r, s), h('span.cap', h('b', titleOf(r)), h('small', { class: !s.mine && s.got.size && 'turn' }, line(app, r, s)))); };
    const old = ([r, s]) => { const m = M[r.data.game]; return h('li', { key: r.id }, h('button', { onclick: () => roundPage(app, r.id) }, (s.mine || s.all[0]) ? m.mini((s.mine || s.all[0]).run) : h('span'), h('span', h('b', titleOf(r)), h('small', s.over && !s.all.length ? '沒有人交' : best(app, r, s)), h('time', time.day(r.made))))); };
    let n = 12;
    v.draw(() => {
      const all = app.store.list('round', { sort: (a, b) => b.made - a.made }).filter((r) => M[r.data.game]); if (!all.length) { v.foot(); return things(app, '挑一個開局，大家玩同一份'); }
      const by = new Map(); for (const x of app.store.list('score')) { if (!by.has(x.parent)) by.set(x.parent, []); by.get(x.parent).push(x); }
      const now = all.map((r) => [r, state(app, r, by)]), open = ([, s]) => !s.over && (s.left.length || !s.mine), on = now.filter(open), done = now.filter((x) => !open(x)); v.foot(btn('開一局', () => pickPage(app), { key: 'new', kind: 'main' }));
      return [on.map(pack), !on.length && h('p.gm-hush', { key: 'none' }, '桌上的都玩完了，再開一局吧。'), done.length > 0 && h('section.gm-free', { key: 'old' }, h('header', h('h2', '玩過的')), h('ol.gm-past', done.slice(0, n).map(old)), done.length > n && h('p.gm-give', btn('看更早的', () => { n += 20; v.redraw(); }, { kind: 'text' })))];
    });
  });
}
/** 五樣東西擺在桌上，拿起來就是開那一種 */
const things = (app, lead) => [h('p.gm-lead', { key: 'lead' }, lead), h('div.gm-table', { key: 'things' }, KEYS.map((k) => h('button.gm-thing', { key: k, class: 'x-' + k, onclick: () => setPage(app, k) }, h('span.o', M[k].cover({})), h('span.cap', h('b', M[k].name), h('small', M[k].room.line)))))];
const pickPage = (app) => app.push((v) => { v.picking = true; v.title('開一局'); v.draw(() => things(app, '挑一個，大家玩同一份')); });

/* ---------- 開局 ---------- */
function setPage(app, k) {
  const m = M[k];
  return app.push((v) => {
    let d = { game: k, ...(k === 'guess' ? { lv: 0 } : {}) }; const ready = () => (k === 'bingo' ? !!d.board : k === 'hundred' ? !!d.ch : true);
    const make = (call) => app.run(async () => {
      const { id, ...data } = d; for (const x in data) if (data[x] == null) delete data[x]; const r = await app.store.add('round', { title: m.room.title(data), data }); let bad = null; if (call) await app.share(r, titleOf(r)).catch((e) => { bad = e; });
      if (!v.alive) return; const back = app.stage.views.filter((x) => x.picking || x === v); roundPage(app, r.id); if (bad) app.stage.fail(bad);
      setTimeout(() => back.forEach((x) => x.alive && x !== app.stage.top && x.close()), 360);   // 滑進來之後才收掉底下那兩頁
    });
    const foot = () => v.foot(btn('先開著', make(false), { key: 'quiet', class: 'fit', disabled: !ready() }), btn('開局，發到聊天', make(true), { key: 'go', kind: 'main', disabled: !ready() }));
    const set = (x) => { d = k === 'bingo' ? { game: k, ...x } : { ...d, ...x }; v.redraw(); foot(); };
    v.title(m.name, { sub: '開一局' }); v.draw(() => [h('p.gm-lead', { key: 'lead' }, m.room.line), (k === 'guess' || k === 'order') && h('div.gm-stock', { key: 'face', class: 's-' + k }, m.room.pre(d)), m.setup(d, set, app.stage)]); foot();
  });
}

/* ---------- 一局 ---------- */
/** 交成績。斷線重送、收回之後再交都是同一份 */
async function handIn(app, r, run) {
  try { await app.store.add('score', { parent: r.id }, run.id); } catch (e) { if (e.code === 'LINK_ALREADY') { await app.store.sync(); return; } if (e.code !== 'LINK_GONE') throw e; await app.store.restore(run.id); if (!app.store.get(run.id)) throw e; }
  mark(r.id, false); if (table.get()) note(run); else loadTable().catch(() => {}); await app.store.sync().catch(() => {});   // 我交了，別人的才打得開：馬上去拿
}
function roundPage(app, id) {
  return app.page((v) => {
    const s = app.store, get = () => s.get(id); let was = null;
    const play = () => { const r = get(), m = M[r.data.game]; mark(id, true); m.play(app.stage, { data: r.data, round: id, title: titleOf(r), done: async (run, w) => { await handIn(app, r, run); w.close(); v.body.scrollTop = 0; } }); };
    const settle = async (on) => { await s.save(id, { state: on ? 'done' : '' }); app.toast(on ? '結算了' : '又可以交了', on ? { action: { label: '復原', run: () => settle(false).catch((e) => app.stage.fail(e)) } } : {}); };
    const drop = async () => { await s.drop(id); v.close(); app.toast('這一局收掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }); };
    const back = async (x) => { await s.drop(x.run.id); app.toast('你的收回來了', { action: { label: '復原', run: () => s.restore(x.run.id).catch((e) => app.stage.fail(e)) } }); };
    const menu = () => { const r = get(), t = r && state(app, r), can = r && (r.author === app.me || app.lead); return r ? [t.mine && !t.over && { icon: 'undo', label: '收回我交的', run: () => back(t.mine).catch((e) => app.stage.fail(e)) }, can && { icon: t.over ? 'refresh' : 'flag', label: t.over ? '繼續收' : '結算', sub: t.over ? '還沒交的人可以再交' : '不等了，大家都看得到', run: () => settle(!t.over).catch((e) => app.stage.fail(e)) }, can && { icon: 'trash', label: '收掉這一局', bad: true, run: () => drop().catch((e) => app.stage.fail(e)) }, '-'] : []; };
    const call = (r, t) => app.share(r, t.over || !t.left.length ? titleOf(r) + '：' + M[r.data.game].room.sum(t.all, (x) => open_(app, x.person.id)) : titleOf(r));
    const one = (x) => app.push((w) => { w.title([name(app.room.nameOf(x.person.id)), '的', M[x.run.game].name]); w.draw(() => M[x.run.game].result({ ...x.run, person: x.person, mine: false })); });
    const foot = (r, t) => {
      const m = M[r.data.game], key = [t.over, !!t.mine, t.left.length > 0, t.all.length > 0, begun.get()?.[id]].join(); if (key === was) return; was = key; const again = () => setPage(app, m.key), send = app.run(() => call(get(), state(app, get())));
      if (!t.over && !t.mine) v.foot(btn(begun.get()?.[id] ? '接著玩' : '開始玩', play, { key: 'play', kind: 'main' }));
      else if (!t.over && t.left.length) v.foot(btn(app.room.direct ? '叫對方來玩' : '叫還沒玩的來', send, { key: 'call', kind: 'main' }));
      else v.foot(t.all.length > 0 && btn('發到聊天', send, { key: 'send', class: 'fit' }), btn('再開一局', again, { key: 'again', kind: 'main' }));
    };
    v.right(app.more(menu)); v.onShow(() => { was = null; v.redraw(); });
    v.draw(() => {
      const r = get(); if (!r || !M[r.data.game]) { v.title('小遊戲'); v.foot(); return empty({ title: '這一局已經收掉了', text: '開局的人或管理者把它收起來了。', action: { label: '看桌上的', onclick: () => v.close() } }); }
      const m = M[r.data.game], t = state(app, r), by = r.author === app.me ? '我開的' : [name(app.room.nameOf(r.author)), '開的']; v.title(titleOf(r), { sub: by }); foot(r, t);
      if (!t.mine && !t.over) return [h('div.gm-stock', { key: 'pre', class: 's-' + m.key }, m.room.pre({ ...r.data, round: id })), h('div.gm-hang', { key: 'slip' }, slip(app, r, t, { big: true })), h('p.gm-hush', { key: 'tip' }, t.got.size ? '自己的交了，就看得到別人的' : '什麼時候玩都可以，交了才看得到彼此的')];
      if (!t.all.length) return [h('div.gm-stock', { key: 'pre', class: 's-' + m.key }, m.room.pre({ ...r.data, round: id })), h('p.gm-hush', { key: 'tip' }, '還沒有人交就結算了')];
      const solo = t.all.length === 1 ? t.all[0] : null;
      return [solo ? h('div.gm-shown', { key: 'solo' }, !solo.run.mine && h('p.gm-by', avatar(solo.person, 30, { plain: true }), name(app.room.nameOf(solo.person.id))), m.result(solo.run)) : h('div.gm-shown', { key: 'all' }, m.compare(t.all, { me: app.me, open: one })), t.left.length > 0 && h('div.gm-hang', { key: 'slip' }, slip(app, r, t, { big: true }))];
    });
  });
}

export default {
  async open(app, item) {
    await Promise.all(KEYS.map(async (k) => { M[k] ||= await game(k); })); home(app);
    if (!item) return; const x = app.store.get(item), r = x?.kind === 'score' ? app.store.get(x.parent) : x; if (r?.kind === 'round') roundPage(app, r.id); else app.toast('那一局已經收掉了');
  },
  brief(app) { const l = app.store.list('round', { where: (r) => r.state !== 'done' }).filter((r) => { const got = app.store.list('score', { parent: r.id }); return got.length && !got.some((x) => x.author === app.me); }); return l.length > 1 ? l.length + ' 局換你' : l.length ? '「' + (l[0].title || '一局') + '」換你' : ''; }
};
