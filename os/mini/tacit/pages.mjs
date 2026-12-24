// 默契問答的幾頁：書架（今天這題、還沒寫完的、問答本）、一本的內頁、對答案、翻過的。
import { h, icon, btn, iconBtn, row, list, section, field, input, area, segmented, empty, avatar, name, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { pickPeople } from '../parts.mjs';
import { marks, myMark } from '../store.mjs';
import { SETS, shape } from './sets.mjs';
import { eclipse, orbit, cover, chipCover } from './art.mjs';
import * as P from './play.mjs';
import { askPage, drafted } from './ask.mjs';
import { posterSheet } from './poster.mjs';

const nm = (app, pid) => (pid === app.me ? '我' : app.room.nameOf(pid));
const keyOf = (r) => (r.data.day ? r.data.set : SETS[r.data.set] ? r.data.set : r.data.set === 'one' ? 'one' : 'own');
const dual = (app) => app.room.others[0]?.id;

// ---------- 書架 ----------
export function homePage(app) {
  return app.page((v) => {
    const s = app.store, day = time.dayKey(); v.el.classList.add('tacit-v'); v.right(iconBtn('history', '翻過的', () => logPage(app)), app.more());
    v.draw(() => {
      const n = P.finished(app).reduce((t, r) => t + r.data.qs.length, 0), wait = P.pending(app), own = s.list('book'); v.title('默契問答', { big: true, sub: n ? '一起答了 ' + n + ' 題' : '' });
      return [today(app, day, () => openDay(app, day)),
        wait.length > 0 && section('還沒翻開的', { key: 'wait' }, list(wait.slice(0, 6).map(({ r, s: st }) => { const mine = !!st.mine, half = drafted(r.id), who = st.left.filter((p) => p !== app.me); return row({ key: r.id, lead: chipCover(keyOf(r)), title: r.title, sub: mine ? ['等', name(who.map((p) => app.room.nameOf(p)).slice(0, 3).join('、')), who.length > 3 ? '等 ' + who.length + ' 個人' : ''] : half ? '寫到第 ' + half + ' 題' : st.a.size ? [app.room.direct ? name(app.room.title) : st.a.size + ' 個人', '寫好了，等你'] : '還沒有人寫', value: mine ? '' : '換你', onclick: () => (mine ? roundPage(app, r.id) : start(app, r.id)) }); }))),
        section('問答本', { key: 'shelf' }, h('div.tacit-shelf', Object.values(SETS).filter((x) => P.fits(app, x)).map((x) => h('button', { key: x.key, 'aria-label': x.name + '，' + x.q.length + ' 題', onclick: () => bookPage(app, x.key) }, cover(x.key, x.name, x.q.length))))),
        section('自己出題', { key: 'own' }, h('div.tacit-shelf', own.map((b) => h('button', { key: b.id, 'aria-label': b.title, onclick: () => bookPage(app, 'own', b.id) }, cover('own', b.title, P.ownList(b).length))), h('button.tacit-new', { key: 'new', onclick: () => newBook(app) }, h('span', icon('plus', 24), '新的一本')), h('button.tacit-new', { key: 'one', onclick: () => oneSheet(app) }, h('span', icon('message', 24), '只問一題'))))];
    });
  });
}
/** 今天這題：一張撕下來的日曆 */
function today(app, key, go) {
  const r = app.store.get(P.dayId(app.room.id, key)), q = r ? shape(r.data.qs[0]) : shape(P.dayQ(app.room.id, key).q), st = r && P.status(app, r), mine = !!st?.mine, rest = st ? [...st.a.keys()].filter((p) => p !== app.me) : [], t = time.fromKey(key), d = new Date(t), duo = app.room.direct, them = duo ? app.room.title : '';
  const line = !rest.length && !mine ? '每天一題，兩邊都寫了才會打開' : mine && st.left.length ? (duo ? '你寫好了，等' + them : '你寫好了，還差 ' + st.left.length + ' 個人') : !mine ? (duo ? them + '寫好了，等你' : rest.length + ' 個人寫好了，等你') : '都打開了，來看答案';
  return h('button.tacit-today', { key: 'today', onclick: app.run(go) }, h('span.d', h('b', String(d.getDate())), h('small', d.getMonth() + 1 + ' 月', h('br'), time.weekday(t))), h('span.q', q.q), h('span.s', eclipse(mine && !st.left.length && duo ? (P.overlap(app, r) ?? .34) : null, { a: mine, b: rest.length > 0 }), h('span', line), icon('chevron-right', 18)));
}
async function openDay(app, key) { const id = await P.openDay(app, key), r = app.store.get(id); if (P.status(app, r).mine) roundPage(app, id); else start(app, id); }
/** 去寫；主角在「大家寫他」的時候不用寫，直接看 */
function start(app, id) { const r = app.store.get(id); if (r.data.mode === 'star' && r.data.who === app.me && SETS[r.data.set]?.about) { roundPage(app, id); return; } askPage(app, id, (x) => roundPage(app, x)); }

// ---------- 一本 ----------
export function bookPage(app, key, bid) {
  return app.page((v) => {
    const s = app.store, get = () => (key === 'own' ? s.get(bid) && P.ownSet(s.get(bid)) : SETS[key]), first = get(), ms = P.modes(app, first); let mode = first.guess && app.room.direct ? 'guess' : ms[0][0], n = prefs.peek('tacit:n', 10), who = []; v.el.classList.add('tacit-v');
    v.right(key === 'own' ? iconBtn('pencil', '改題目', () => ownPage(app, bid)) : null);
    v.draw(() => {
      const x = get(); if (!x) return empty({ icon: 'book', title: '這本已經收掉了' }); v.title(x.name); const past = s.list('round', { where: (r) => (key === 'own' ? r.data.set === bid : r.data.set === key) }), seen = new Set(past.flatMap((r) => r.data.ix || [])), can = P.usable({ ...x, group: !app.room.direct }, mode).length, sizes = [5, 10, 15].filter((c) => c < can).concat(can <= 15 ? [can] : []).slice(0, 3), m = Math.min(n, can), pick = sizes.includes(m) ? m : sizes.at(-1), group = !app.room.direct;
      v.foot(btn('開始', app.run(async () => { const g = P.deal(app, { ...x, key: key === 'own' ? bid : key }, mode, pick), p = s.add('round', { title: x.name, data: { set: key === 'own' ? bid : key, mode, ...g, people: app.room.people.map((y) => y.id), ...(mode === 'star' ? { who: who[0] } : {}) } }); await p; start(app, p.id); v.close(); }), { kind: 'main', disabled: !can || (mode === 'star' && !who.length) }));
      return h('div.tacit-book', h('div.tacit-hold', { key: 'c' }, cover(key, x.name)), h('div.tacit-in', { key: 'i' }, h('p.tacit-sub', { 'data-no-hans': key === 'own' ? '' : undefined }, x.sub || ''), h('p.tacit-count', can ? x.q.length + ' 題' + (seen.size ? '，寫過 ' + seen.size + ' 題' : '') : '這本還沒有題目，先加幾題。'),
        ms.length > 1 && [segmented(ms.map(([k, l]) => [k, l]), mode, (k) => { mode = k; v.redraw(); }, { name: 'tacit-mode', label: '玩法' }), h('p.tacit-hint', { key: 'hint' }, ms.find(([k]) => k === mode)[2])], ms.length === 1 && h('p.tacit-hint', { key: 'hint' }, ms[0][2]),
        mode === 'star' && group && h('div', { key: 'who' }, h('p.tacit-lab', '主角是誰'), pickPeople(app.room, who, (l) => { who = l; v.redraw(); }, { one: true })), sizes.length > 1 && [h('p.tacit-lab', { key: 'l' }, '一次幾題'), segmented(sizes.map((c) => [c, c + ' 題']), pick, (c) => { n = c; prefs.set('tacit:n', c); v.redraw(); }, { name: 'tacit-n', label: '題數' })],
        past.length > 0 && section('之前寫的', { key: 'past' }, list(past.sort((a, b) => b.made - a.made).slice(0, 5).map((r) => logRow(app, r))))));
    });
  });
}

// ---------- 對答案 ----------
export function roundPage(app, id) {
  return app.page((v) => {
    const s = app.store; v.el.classList.add('tacit-v');
    v.right(iconBtn('heart', '喜歡這一回', app.run(() => s.mark(id, 'like', myMark(s.get(id), 'like') != null ? null : 1)), { key: 'like' }), app.more(() => [{ icon: 'image', label: '做成圖片', disabled: !P.status(app, s.get(id)).all, run: () => posterSheet(app, id) }, !P.status(app, s.get(id)).all && (s.get(id)?.author === app.me || app.lead) && { icon: 'eye', label: '不等了，直接公布', sub: '還沒寫的人之後就不能再寫', run: app.run(() => s.save(id, { state: 'done' })) }, (s.get(id)?.author === app.me || app.lead) && { icon: 'trash', label: '刪掉這一回', bad: true, run: app.run(async () => { await s.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: app.run(() => s.restore(id)) } }); }) }]));
    v.draw(() => {
      const r = s.get(id); if (!r) return empty({ icon: 'book', title: '這一回已經刪掉了', action: { label: '回書架', onclick: () => v.close() } }); const st = P.status(app, r), about = SETS[r.data.set]?.about, star = r.data.mode === 'star', hero = star && r.data.who === app.me && about, liked = myMark(r, 'like') != null; v.title(r.title, { sub: r.data.day ? time.date(time.fromKey(r.data.day)) : time.date(r.made) }); v.r.firstChild?.classList.toggle('on', liked); v.r.firstChild?.querySelector('svg')?.classList.toggle('fill', liked);
      // 還沒寫：先看得到誰寫好了
      if (!st.open) { v.foot(hero ? btn('看大家怎麼寫我', app.run(() => s.add('answer', { parent: id, data: { a: [], skip: 1 } })), { kind: 'main', disabled: !st.a.size }) : btn('寫我的答案', () => askPage(app, id), { kind: 'main' })); return h('div.tacit-wait', { key: 'closed' }, eclipse(null, { a: false, b: st.a.size > 0, grain: true }), h('h2', hero ? '大家正在寫你' : !st.a.size ? '還沒有人寫' : app.room.direct ? [name(app.room.title), '寫好了'] : st.a.size + ' 個人寫好了'), h('p', hero ? '全部寫完再打開，會比較完整。' : '一共 ' + r.data.qs.length + ' 題。交出自己的答案，就能打開' + (app.room.direct ? '對方' : '大家') + '的。'), !app.room.direct && roster(app, st)); }
      const left = st.left.filter((p) => !(about && star && p === r.data.who));
      if (left.length && app.room.direct) { v.foot(btn('跟' + app.room.title + '說一聲', app.run(() => app.share(r, '「' + r.title + '」換你寫')), { icon: 'send' })); return [h('div.tacit-wait', { key: 'half' }, eclipse(null, { a: true, b: false, grain: true }), h('h2', '你寫好了'), h('p', '等', name(app.room.title), '也寫完，兩邊會一起打開。')), spread(app, r, st)]; }
      v.foot(!st.all && btn('提醒還沒寫的', app.run(() => app.share(r, '「' + r.title + '」換你寫')), { icon: 'send' }), r.data.day ? null : btn('再來一回', () => { const k = r.data.set; if (SETS[k]) bookPage(app, k); else if (s.get(k)) bookPage(app, 'own', k); else oneSheet(app); }, { kind: st.all ? 'main' : 'ghost' }));
      return [app.room.direct ? duoTop(app, r, st) : star ? starTop(app, r, st) : crowdTop(app, r, st), !st.all && h('p.tacit-late', { key: 'late' }, '還差', name(left.map((p) => app.room.nameOf(p)).join('、')), '，寫完會自己加進來。'), app.room.direct ? spread(app, r, st) : crowd(app, r, st), likes(app, r)];
    });
  });
}
const likes = (app, r) => { const l = marks(r, 'like').filter((m) => m.p !== app.me); return l.length > 0 && h('p.tacit-late', { key: 'likes' }, name(l.map((m) => app.room.nameOf(m.p)).join('、')), '喜歡這一回。'); };
const roster = (app, st) => h('div.tacit-roster', st.people.map((p) => h('span', { key: p, class: st.a.has(p) && 'on' }, avatar(app.room.person(p), 34), h('small', name(nm(app, p)), st.a.has(p) ? '寫好了' : '還沒寫'))));

function duoTop(app, r, st) {
  const you = st.a.get(dual(app)), t = P.together(r, st.mine, you), k = P.overlap(app, r), guess = r.data.mode === 'guess', a = guess && P.knows(r, st.mine, you), b = guess && P.knows(r, you, st.mine); let head, sub = '';
  if (guess) { head = a.of + b.of ? ['我猜中 ' + a.hit + ' 題，', name(app.room.title), '猜中 ' + b.hit + ' 題'] : '猜的都寫好了'; if (b.wait) sub = '有 ' + b.wait + ' 題要你說算不算對。'; else if (a.wait) sub = ['有 ' + a.wait + ' 題等', name(app.room.title), '說算不算對。']; }
  else if (SETS[r.data.set]?.about || !t.of) head = '兩邊都打開了'; else if (r.data.day) head = t.hit ? '今天一樣' : '今天不一樣'; else head = t.hit === t.of && t.of > 1 ? '每一題都一樣' : !t.hit ? '一題都不一樣' : (t.of === r.data.qs.length ? t.of + ' 題裡' : '能比的 ' + t.of + ' 題裡') + '有 ' + t.hit + ' 題一樣';
  return h('div.tacit-top', { key: 'top' }, eclipse(k ?? .34, { text: k == null ? null : guess ? a.hit + b.hit : t.hit, grain: true }), h('div.tacit-side', h('span', '我'), h('span', name(app.room.title))), h('h2', head), sub && h('p', sub));
}
function crowdTop(app, r, st) {
  const l = P.pairs(app, r), t = l[0]; if (!t) return h('div.tacit-top', { key: 'top' }, eclipse(.34, { grain: true }), h('h2', r.data.qs.length > 1 ? '大家的答案' : '都打開了')); const same = l.filter((x) => x.k === t.k);
  return h('div.tacit-top', { key: 'top' }, eclipse(t.k, { text: t.hit, grain: true }), h('div.tacit-side', h('span', name(nm(app, t.a))), h('span', name(nm(app, t.b)))), h('h2', same.length > 1 ? '有 ' + same.length + ' 對一樣像' : ['最像的是', name(nm(app, t.a)), '和', name(nm(app, t.b))]), h('p', t.of + ' 題裡有 ' + t.hit + ' 題選了一樣的'), l.length > 1 && table(app, [...st.a.keys()], (a, b) => { const x = l.find((y) => (y.a === a && y.b === b) || (y.a === b && y.b === a)); return x && { k: x.k, t: x.hit + '／' + x.of }; }, true));
}
function starTop(app, r, st) {
  const hero = r.data.who, label = nm(app, hero), own = st.a.get(hero); if (SETS[r.data.set]?.about) return h('div.tacit-top', { key: 'top' }, h('div.tacit-hold.s', cover(r.data.set, '大家眼中的' + label)));
  const l = own ? [...st.a.values()].filter((x) => x.author !== hero && x.data.a).map((x) => ({ p: x.author, ...P.knows(r, x, own) })).sort((x, y) => y.hit - x.hit) : [];
  return h('div.tacit-top', { key: 'top' }, orbit(l.map((x) => ({ k: P.ratio(x) || 0, label: nm(app, x.p) })), label), h('h2', !own ? ['等', name(label), '自己的答案'] : l.length && l[0].hit ? ['最懂', name(label), '的是', name(nm(app, l[0].p))] : '這一回沒有人猜中'), l.length > 0 && h('p', l.map((x, i) => [i ? '，' : '', name(nm(app, x.p)), ' ' + x.hit + ' 題'])));
}
/** 誰跟誰：小小的圓疊在一起，疊越多越像 */
function table(app, ids, get, half) { return h('div.tacit-table', { style: { '--n': ids.length } }, h('i'), ids.map((b) => h('b', { key: 'h' + b }, avatar(app.room.person(b), 26))), ids.map((a, i) => [h('b', { key: 'r' + a }, avatar(app.room.person(a), 26)), ids.map((b, j) => { const x = a !== b && !(half && j > i) && get(a, b); return h('span', { key: a + b, title: x ? nm(app, a) + '，' + nm(app, b) + '，' + x.t : undefined }, x && eclipse(x.k), x && h('small', x.t)); })])); }

/** 左頁是我、右頁是對方，中間是書的裝訂線；一樣的答案跨過中線印在一起 */
function spread(app, r, st) {
  const mine = st.mine, you = st.a.get(dual(app)), guess = r.data.mode === 'guess', about = SETS[r.data.set]?.about, show = (d, q, i) => P.wording(app, q, d?.data.a?.[i]) || '跳過';
  return h('ol.tacit-spread', { key: 'spread' }, !you && h('li.names', { key: 'names' }, h('span', '我'), h('span', name(app.room.title))), r.data.qs.map((raw, i) => {
    const q = shape(raw), a = mine?.data.a?.[i], b = you?.data.a?.[i], same = !guess && you && P.alike(q, a, b);
    const under = (g, o, who) => { const x = g?.data.g?.[i]; if (!guess || x == null || x === '') return null; const j = P.judged(r, i, g, o), ask = q.t === 'text' && o?.author === app.me && j !== true && o.data.a?.[i]; return h('small', { class: j === true ? 'yes' : j === false ? 'no' : '' }, h('span', who, '猜 ', h('em', { 'data-no-hans': '' }, P.wording(app, q, x))), ask && h('span.judge', { role: 'group', 'aria-label': '算對嗎' }, ['o', 'x'].map((m) => h('button', { key: m, 'aria-pressed': (j === false ? 'x' : '') === m, onclick: app.run(() => rule(app, r, g, i, m)) }, m === 'o' ? '算對' : '不算')))); };
    return h('li', { key: i, class: same && 'same' }, h('h3', h('i', String(i + 1)), h('span', { 'data-no-hans': r.data.set in SETS ? undefined : '' }, about ? P.neutral(app, r, i) : q.q)), same ? h('p.one', { 'data-no-hans': '' }, show(mine, q, i)) : h('div', h('p', { 'data-no-hans': '' }, show(mine, q, i), under(you, mine, app.room.title)), you ? h('p', { 'data-no-hans': '' }, show(you, q, i), under(mine, you, '我')) : h('p.shut', { 'aria-label': '還沒寫' }, h('i'), h('i')))) ;
  }));
}
/** 自己寫的題目，本人說算不算 */
function rule(app, r, item, i, x) { const j = [...(myMark(item, 'judge')?.j || '-'.repeat(r.data.qs.length))]; j[i] = j[i] === x ? '-' : x; return app.store.mark(item.id, 'judge', { j: j.join('') }); }
/** 群組：每一題底下，誰選了什麼 */
function crowd(app, r, st) {
  const hero = r.data.mode === 'star' && !SETS[r.data.set]?.about ? r.data.who : null, own = hero && st.a.get(hero), l = [...st.a.values()].filter((x) => x.data.a && !x.data.skip);
  return h('ol.tacit-crowd', { key: 'crowd' }, r.data.qs.map((raw, i) => {
    const q = shape(raw), by = new Map(); for (const x of l) { const a = x.data.a[i]; if (a == null || a === '' || x.author === hero) continue; const k = q.t === 'text' ? x.author : String(a); if (!by.has(k)) by.set(k, { v: a, who: [], x }); by.get(k).who.push(x.author); } const rows = [...by.values()].sort((a, b) => b.who.length - a.who.length), right = own?.data.a?.[i];
    return h('li', { key: i }, h('h3', h('i', String(i + 1)), h('span', { 'data-no-hans': r.data.set in SETS ? undefined : '' }, P.neutral(app, r, i))), right != null && right !== '' && h('p.true', name(nm(app, hero)), h('b', { 'data-no-hans': '' }, P.wording(app, q, right))),
      rows.map((g) => { const ok = own ? P.judged(r, i, g.x, own) : null, ask = own?.author === app.me && q.t === 'text' && ok !== true; return h('p', { key: String(g.v) + g.who[0], class: ok === true ? 'yes' : '' }, h('b', { 'data-no-hans': '' }, P.wording(app, q, g.v)), h('span', name(g.who.map((p) => nm(app, p)).join('、'))), ask && h('span.judge', ['o', 'x'].map((m) => h('button', { key: m, 'aria-pressed': (ok === false ? 'x' : '') === m, onclick: app.run(() => rule(app, r, g.x, i, m)) }, m === 'o' ? '算對' : '不算')))); }), !rows.length && h('p', h('span', '沒有人寫這題')));
  }));
}

// ---------- 翻過的 ----------
const logRow = (app, r) => { const st = P.status(app, r), k = app.room.direct && st.all ? P.overlap(app, r) : null; return row({ key: r.id, lead: chipCover(keyOf(r)), title: r.title, sub: time.date(r.made) + '，' + r.data.qs.length + ' 題', end: st.all ? k != null && h('span.tacit-end', eclipse(k)) : h('small.tacit-ing', st.mine ? '等對方' : '換你'), chevron: true, onclick: () => (st.mine || st.shut ? roundPage(app, r.id) : start(app, r.id)) }); };
export function logPage(app) {
  return app.page((v) => {
    const now = new Date(); let y = now.getFullYear(), m = now.getMonth(); v.el.classList.add('tacit-v'); v.title('翻過的');
    v.draw(() => {
      const s = app.store, all = P.finished(app), rounds = all.filter((r) => !r.data.day), by = new Map(), sets = new Map(); for (const r of rounds) { const k = time.date(r.made).replace(/ \d+ 日$/, ''); if (!by.has(k)) by.set(k, []); by.get(k).push(r); const o = app.room.direct ? P.overlap(app, r) : null; if (o != null && r.data.mode === 'same' && SETS[r.data.set]) { const t = P.together(r, P.status(app, r).mine, P.status(app, r).a.get(dual(app))), z = sets.get(r.data.set) || { hit: 0, of: 0 }; z.hit += t.hit; z.of += t.of; sets.set(r.data.set, z); } }
      const rank = [...sets].filter(([, z]) => z.of >= 3).sort((a, b) => b[1].hit / b[1].of - a[1].hit / a[1].of), future = y === now.getFullYear() && m === now.getMonth();
      const at = P.atlas(app), ids = app.room.people.map((p) => p.id);
      return [rank.length > 1 && h('p.tacit-line', { key: 'rank' }, '最像的是「' + SETS[rank[0][0]].name + '」，最不像的是「' + SETS[rank.at(-1)[0]].name + '」。'),
        section('每天一題', { key: 'cal' }, h('div.tacit-cal', h('header', iconBtn('chevron-left', '上個月', () => { if (--m < 0) { m = 11; y--; } v.redraw(); }), h('b', y + ' 年 ' + (m + 1) + ' 月'), iconBtn('chevron-right', '下個月', () => { if (++m > 11) { m = 0; y++; } v.redraw(); }, { disabled: future })), h('div', '日一二三四五六'.split('').map((d) => h('small', { key: 'w' + d }, d)), time.monthGrid(y, m).map((d) => { const r = d.in && s.get(P.dayId(app.room.id, d.key)), st = r && P.status(app, r); return h(r ? 'button' : 'span', { key: d.key, class: !d.in && 'out', 'aria-label': r ? time.date(d.at) + '，' + r.data.qs.map((q) => shape(q).q) : undefined, onclick: r ? () => (st.mine || st.shut ? roundPage(app, r.id) : start(app, r.id)) : undefined }, st ? eclipse(st.all ? (app.room.direct ? P.overlap(app, r) ?? .34 : .34) : null, { a: !!st.mine, b: st.a.size > (st.mine ? 1 : 0) }) : h('i', d.in ? String(d.day) : ''), st && h('i.n', String(d.day))); })))),
        !app.room.direct && at.size > 0 && section('誰認識誰', { key: 'atlas', note: '橫的是猜的人，直的是被猜的人。疊得越多，猜得越準。' }, h('div.tacit-pad', table(app, ids, (a, b) => { const x = at.get(a + '>' + b); return x && { k: x.hit / x.of, t: x.hit + '／' + x.of }; }))),
        rounds.length ? [...by].map(([k, l]) => section(k, { key: k }, list(l.map((r) => logRow(app, r))))) : h('p.tacit-line', { key: 'none' }, '還沒有寫完的問答本。寫完的每一回都會收在這裡，隨時可以翻回來看。')];
    });
  });
}

// ---------- 自己出題 ----------
function newBook(app) { let t = '', b = ''; const l = app.stage.sheet({ title: '新的一本', focus: true, body: () => [field('書名', input({ id: 'tacit-t', value: t, max: 16, placeholder: '例如 上班族限定', oninput: (x) => { t = x; l.foot(foot()); } })), field('一句說明', input({ id: 'tacit-b', value: b, max: 40, placeholder: '可以不寫', oninput: (x) => { b = x; } }))] }); const foot = () => btn('開始出題', app.run(async () => { const p = app.store.add('book', { title: t.trim(), body: b.trim() }); await p; l.close(); ownPage(app, p.id); }), { kind: 'main', disabled: !t.trim() }); l.foot(foot()); }
const KINDS = [['text', '自己寫'], ['pick', '選一個'], ['who', '選人']];
const pack = (d) => (d.t === 'pick' ? [d.q.trim(), ...d.o.map((x) => x.trim()).filter(Boolean)] : d.t === 'who' ? { q: d.q.trim(), who: 1 } : d.q.trim());
const ready = (d) => d.q.trim() && (d.t !== 'pick' || d.o.filter((x) => x.trim()).length >= 2);
const form = (d, redraw, foot) => h('div.tacit-form', field('題目', area({ id: 'tacit-q', value: d.q, max: 60, rows: 2, placeholder: '例如 最近一次大笑是因為什麼', oninput: (x) => { d.q = x; foot(); } })), segmented(KINDS, d.t, (x) => { d.t = x; redraw(); foot(); }, { name: 'tacit-kind', label: '怎麼答' }), d.t === 'pick' && h('div.tacit-many', { key: 'o' }, d.o.map((x, i) => input({ key: 'o' + i, value: x, max: 20, label: '選項 ' + (i + 1), placeholder: '選項 ' + (i + 1), oninput: (y) => { d.o[i] = y; if (i === d.o.length - 1 && y.trim() && d.o.length < 6) { d.o.push(''); redraw(); } foot(); } }))), d.t === 'who' && h('p.tacit-hint', { key: 'w' }, '答案是這個聊天裡的某一個人。'));
function questionSheet(app, title, d, done, ok) { const l = app.stage.sheet({ title, focus: true, body: () => form(d, () => l.redraw(), () => l.foot(foot())) }); const foot = () => btn(ok, app.run(async () => { await done(pack(d)); l.close(); }), { kind: 'main', disabled: !ready(d) }); l.foot(foot()); }
export function ownPage(app, id) {
  return app.page((v) => {
    const s = app.store; v.el.classList.add('tacit-v'); const blank = () => ({ q: '', t: 'text', o: ['', ''] }), unpack = (x) => { const q = shape(x); return { q: q.q, t: q.t, o: q.t === 'pick' ? [...q.o, ...(q.o.length < 6 ? [''] : [])] : ['', ''] }; };
    const add = () => questionSheet(app, '加一題', blank(), (x) => { const l = P.ownList(s.get(id)); return s.save(id, { data: { ['q:' + Math.random().toString(36).slice(2, 8)]: { v: x, n: (l.at(-1)?.n || 0) + 1, b: app.me } } }); }, '加進去');
    v.right(app.more(() => [{ icon: 'pencil', label: '改書名', run: async () => { const t = await app.stage.ask({ title: '書名', value: s.get(id).title, max: 16 }); if (t) app.run(() => s.save(id, { title: t }))(); } }, (s.get(id)?.author === app.me || app.lead) && { icon: 'trash', label: '收掉這本', bad: true, run: app.run(async () => { await s.drop(id); v.close(); app.toast('收掉了，寫過的回合還留著', { action: { label: '復原', run: app.run(() => s.restore(id)) } }); }) }]));
    v.draw(() => { const b = s.get(id); if (!b) return empty({ icon: 'book', title: '這本已經收掉了' }); const l = P.ownList(b); v.title(b.title, { sub: l.length + ' 題' }); v.foot(btn('加一題', add, { kind: l.length ? 'ghost' : 'main', icon: 'plus', disabled: l.length >= 60 }), l.length > 0 && btn('用這本來答', () => bookPage(app, 'own', id), { kind: 'main' }));
      if (!l.length) return empty({ icon: 'pencil', title: '還是空白的', text: '兩邊都可以加題目，寫好就能一起答。' });
      return h('ol.tacit-qs', { key: 'qs' }, l.map((x, i) => { const q = shape(x.v); return h('li', { key: x.id }, h('button', { onclick: (e) => app.stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改這題', run: () => questionSheet(app, '改這題', unpack(x.v), (y) => s.save(id, { data: { [x.id]: { ...b.data[x.id], v: y } } }), '改好了') }, i > 0 && { icon: 'arrow-up', label: '往前', run: app.run(() => s.save(id, { data: { [x.id]: { ...b.data[x.id], n: l[i - 1].n }, [l[i - 1].id]: { ...b.data[l[i - 1].id], n: x.n } } })) }, { icon: 'trash', label: '拿掉這題', bad: true, run: app.run(async () => { await s.save(id, { data: { [x.id]: null } }); app.toast('拿掉了', { action: { label: '復原', run: app.run(() => s.save(id, { data: { [x.id]: b.data[x.id] } })) } }); }) }]) }, h('i', String(i + 1)), h('span', h('b', { 'data-no-hans': '' }, q.q), h('small', { 'data-no-hans': q.t === 'pick' ? '' : undefined }, q.t === 'pick' ? q.o.join('、') : q.t === 'who' ? '選人' : '自己寫')))); })); });
  });
}
/** 只問一題：出題的人先答，再丟到聊天裡 */
function oneSheet(app) { questionSheet(app, '只問一題', { q: '', t: 'text', o: ['', ''] }, async (x) => { const p = app.store.add('round', { title: '一題', data: { set: 'one', mode: 'same', qs: [x], ix: [], people: app.room.people.map((y) => y.id) } }); await p; setTimeout(() => askPage(app, p.id, async (id) => { roundPage(app, id); try { await app.share(app.store.get(id), shape(x).q); } catch (e) { app.stage.fail(e); } }), 60); }, '問出去'); }
