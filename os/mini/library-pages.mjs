// 作品清單（全部、都入坑、冷門…共用）和一部作品的頁面：誰看到哪、安利、討論、一起補。
import { h, icon, btn, empty, finder, chips, section, list, row, avatars } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { den } from '../den/store.mjs';
import { norm, loadWorks } from '../den/works.mjs';
import { STATE_ROWS, stateName, stateTone, catName } from '../den/kinds.mjs';
import { rating } from '../den/bits.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { shelf, pair, val, holders, into, packItem } from './library-core.mjs';
import { actor, cover, mini, namer, who, toDen, inDen } from './club-kit.mjs';
import { writePitch, pitchCard } from './library-pitch.mjs';
import { planCard, makePlan } from './library-plan.mjs';

const nameState = (w, s) => stateName(s, { cat: w.data.cat });
export const dot = (w, s) => h('span.dn-st', { class: stateTone(s) }, nameState(w, s));

/** o：{ title, ids 編號（之後新加的不會自己跑進來）, find 顯示搜尋與篩選, act:'pitch' 每列右邊放安利 } */
export function openList(app, { title, ids, find, act }) {
  const s = app.store; let q = '', f = 'all', shown = 60;
  return app.page((v) => {
    v.title(title);
    v.draw(() => {
      const works = s.list('work'), S = shelf(works, app.room.people.map((p) => p.id)), k = norm(q), lock = locked(app);
      const base = f === 'both' ? S.both.length ? S.both : S.most : f === 'want' ? S.want.length ? S.want : S.wants : f === 'solo' ? S.solo : f === 'new' ? S.all.filter((w) => !val(w, app.me)) : find ? S.all : ids.map((i) => s.get(i)).filter(Boolean), rows = base.filter((w) => !k || norm(w.title).includes(k));
      return [find && finder({ value: q, placeholder: '搜尋作品', oninput: (t) => { q = t; shown = 60; v.redraw(); } }), find && S.sharers.length > 1 && h('div.cb-line', { key: 'chips' }, chips([['all', '全部'], ['both', '都入坑'], ['want', '都想看'], ['solo', '一個人看過'], ['new', '我沒有']], f, (x) => { f = x; shown = 60; v.redraw(); }, { line: true, label: '篩選' })),
        rows.length ? h('div.lb-rows', { key: 'rows' }, rows.slice(0, shown).map((w) => line(app, w, act && !lock && into(val(w, app.me)?.s) && { }))) : empty({ small: true, key: 'none', title: k ? '找不到「' + q + '」' : '這裡是空的' }), rows.length > shown ? btn('看更多', () => { shown += 120; v.redraw(); }, { kind: 'text', block: true, key: 'more' }) : null];
    });
  });
}
/** 反向安利：我看過、他完全沒碰過的，喜歡的排前面；按一下就寫推薦信給他 */
export function openReverse(app, to) {
  const s = app.store;
  return app.page((v) => {
    v.title('反向安利'); let shown = 60;
    v.draw(() => {
      const works = s.list('work'), them = shelf(works, app.room.people.map((p) => p.id)).sharers.filter((p) => p !== app.me), lock = locked(app); if (!them.includes(to)) to = them[0];
      const rows = to ? pair(works, app.me, to).rev : [], sent = new Set(s.list('pitch', { where: (x) => x.author === app.me && (!x.data.to || x.data.to.includes(to)) }).map((x) => x.data.key));
      return [lockBar(app), them.length > 1 && h('div.cb-line', { key: 'who' }, chips(them.map((p) => [p, app.room.nameOf(p)]), to, (p) => { to = p; shown = 60; v.redraw(); }, { line: true, label: '推薦給誰' })),
        rows.length ? h('div.lb-rows', { key: 'rows' + to }, rows.slice(0, shown).map((w) => line(app, w, !lock && { to, sent: sent.has(w.data.key) }))) : empty({ small: true, key: 'none', title: to ? '你看過的，' + namer(app)(to) + '都碰過了' : '還沒有人分享' }), rows.length > shown ? btn('看更多', () => { shown += 120; v.redraw(); }, { kind: 'text', block: true, key: 'more' }) : null];
    });
  });
}
/** pitch：右邊放安利。{ to 給誰, sent 已經推薦過 } */
function line(app, w, pitch) {
  const hs = holders(w), direct = app.room.direct, order = direct ? app.room.people.map((p) => p.id) : [];
  const body = [mini(w), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, w.title), h('small', catName(w.data.cat) || '其他')),
    pitch?.to ? h('span.lb-end', val(w, app.me).r != null && rating(val(w, app.me).r, 'five')) : direct ? h('span.lb-vs', order.sort((a, b) => (b === app.me) - (a === app.me)).map((p) => val(w, p) && h('i', { key: p }, h('em.so-clip', { 'data-no-hans': '' }, namer(app)(p)), nameState(w, val(w, p).s)))) : avatars(hs.map((m) => app.room.person(m.p)), 24, 4)];
  return h('div.lb-row', { key: w.id }, h('button.o', { onclick: () => openWork(app, w.id) }, body), pitch && (pitch.sent ? h('span.lb-sent', '已推薦') : h('button.so-ib', { 'aria-label': '安利' + w.title, onclick: () => writePitch(app, w, null, pitch.to) }, icon('send', 19))));
}

/** 改我對這部的狀態：寫進我的坑單，也分享到這裡 */
export async function setMine(app, w, state) {
  const done = await toDen(w, { state }), i = den.item([].concat(done)[0]?.id) || inDen(w.data.key), rated = app.store.list('work').some((x) => val(x, app.me)?.r != null);
  await rpc('club_share', { p_room: app.room.id, p_put: [{ ...packItem({ ...i, title: w.title }, rated), k: w.data.key, s: state }], p_off: [] }); await app.store.sync();
}
export function pickState(app, w, fail) {
  const now = val(w, app.me)?.s;
  const l = app.stage.sheet({ title: w.title, body: () => h('div.lb-states', STATE_ROWS.map(([t, all]) => h('section', { key: t }, h('h3', t), h('div', all.filter((x) => x !== 'unsure').map((x) => h('button.so-chip', { key: x, 'aria-pressed': x === now, onclick: async () => { l.close(); try { await setMine(app, w, x); } catch (e) { fail(e); } } }, nameState(w, x))))))) });
  if (now) l.foot(btn('從這裡收回', app.run(async () => { await rpc('club_share', { p_room: app.room.id, p_put: [], p_off: [w.data.key] }); l.close(); await app.store.sync(); }), { kind: 'bad' }));
}

export function openWork(app, id) {
  const s = app.store, name = namer(app); loadWorks().catch(() => {}); den.ready().catch(() => {});
  return app.page((v) => {
    const fail = oops(app, () => v.redraw()), act = actor(app, fail); v.title(''); v.right(app.more([], { share: () => s.get(id) }));
    v.draw(() => {
      const w = s.get(id); if (!w) { v.foot(null); return empty({ title: '沒有人分享這一部了' }); }
      const lock = locked(app), my = val(w, app.me), hs = holders(w).sort((a, b) => (b.p === app.me) - (a.p === app.me) || into(b.v.s) - into(a.v.s) || b.at - a.at), plan = s.list('plan', { where: (x) => x.data.key === w.data.key && x.state !== 'done' })[0], letters = s.list('pitch', { where: (x) => x.data.key === w.data.key });
      v.foot(lock ? null : my ? [btn('討論', () => app.open('talk', { title: w.title, cat: w.data.cat, key: w.data.key }), { icon: 'messages', key: 't' }), into(my.s) ? btn('安利', () => writePitch(app, w), { kind: 'main', icon: 'send', key: 'p' }) : btn('一起補', () => (plan ? import('./library-plan.mjs').then((m) => m.openPlan(app, plan.id)) : makePlan(app, w)), { kind: 'main', icon: 'plus', key: 'g' })]
        : [btn('其他狀態', () => pickState(app, w, fail), { key: 'o' }), btn('我也想看', act(() => setMine(app, w, 'want')), { kind: 'main', icon: 'heart', key: 'w' })]);
      return [lockBar(app), h('header.lb-work', { key: 'top' }, h('div.cov', cover(w)), h('div', h('h2', { 'data-no-hans': '' }, w.title), h('p', catName(w.data.cat) || '其他'), my && !lock && h('button.lb-my', { onclick: () => pickState(app, w, fail) }, dot(w, my.s), icon('chevron-down', 15)))),
        section(hs.length + ' 個人分享了', { key: 'who' }, list(hs.map((m) => row({ key: m.p, lead: who(app, m.p, 38), title: h('span', { 'data-no-hans': '' }, name(m.p)), sub: m.v.n ? '第 ' + m.v.n + (m.v.of ? '／' + m.v.of : '') + ' 集' : '', end: h('span.lb-end', dot(w, m.v.s), m.v.r != null && rating(m.v.r, 'five')) })))),
        plan ? section('正在補', { key: 'plan' }, planCard(app, plan)) : null, letters.length ? section('安利', { key: 'pitch' }, letters.map((x) => pitchCard(app, x))) : null];
    });
  });
}
