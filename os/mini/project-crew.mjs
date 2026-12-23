// 專案的成員：誰在這個專案裡、分工是什麼、手上有幾張卡。分工記在專案上（m_<編號>），所以每個人看到的都一樣；計算在 project-model.mjs。
import { h, btn, field, chips, input, list, row, section, empty, avatar, name } from '../social/kit.mjs';
import { pickPeople } from './parts.mjs';
import * as M from './project-model.mjs';

const ROLES = { novel: ['作者', '設定', '編輯', '校稿', '插畫'], pic: ['草稿', '線稿', '上色', '背景', '排版'], game: ['企劃', '劇本', '美術', '程式', '音樂', '測試'], plain: ['統籌', '協力', '記錄'] };
const one = (t) => String(t || '').replace(/\s+/g, ' ').trim(), called = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
/** 兩個人的聊天室：兩個都算；群組：加進來的人、手上有卡片的人 */
export const crewOf = (app, p, cards) => { const here = new Set(app.room.people.map((x) => x.id)), all = M.crew(p, cards).filter((x) => here.has(x.id) || x.now); return app.room.direct ? [...all, ...app.room.people.filter((x) => !all.some((y) => y.id === x.id)).map((x) => ({ id: x.id, role: '', in: true, now: 0, end: 0 }))] : all; };

export function crew(app, p, cards, act) {
  const all = crewOf(app, p, cards); if (!all.length) return empty({ icon: 'users', title: '還沒有成員' });
  return h('div.so-list', { key: 'crew' }, all.map((x) => row({ key: x.id, lead: avatar(app.room.person(x.id), 40), title: name(called(app, x.id)), tag: x.role && name(x.role), sub: [x.now && '進行中 ' + x.now, x.end && '完成 ' + x.end].filter(Boolean).join('・') || '還沒有卡片', onclick: () => person(app, p.id, x.id, act) })));
}
/** 一個人：分工、他的卡片 */
function person(app, id, who, { cards, lock, open, fail }) {
  const s = app.store, me = () => crewOf(app, s.get(id), cards()).find((x) => x.id === who); let role = me()?.role || '';
  const set = (v) => s.save(id, { data: { ['m_' + who]: v } }, { force: true });
  const l = app.stage.sheet({ title: called(app, who), body: () => {
    const p = s.get(id); if (!p) return null; const L = M.lanes(p), mine = cards().filter((c) => c.duty === who).sort((a, b) => M.done(a, L) - M.done(b, L) || (a.due ?? Infinity) - (b.due ?? Infinity));
    return [lock() ? null : field('分工', chips((ROLES[p.data.type] || ROLES.plain).map((x) => [x, x]), role, (k) => { role = k || ''; l.redraw(); }, { off: true, label: '分工' }), { key: 'role' }), lock() ? null : field(null, input({ value: role, max: 12, placeholder: '自己寫', label: '自己寫分工', oninput: (t) => { role = t; } }), { key: 'own' }),
      mine.length ? section('卡片', { key: 'cards' }, list(mine.slice(0, 60).map((c) => row({ key: c.id, title: name(c.title), value: M.laneOf(c, L).n, onclick: () => { l.close(); open(c.id); } })))) : lock() ? h('p.so-note', { key: 'none' }, '還沒有卡片') : null];
  }, foot: () => { const x = me(); return lock() ? [] : [!app.room.direct && x?.in && !x.now && !x.end ? btn('移出', app.run(async () => { await set(null); l.close(); }), { kind: 'bad', class: 'fit' }) : null, btn('儲存', app.run(async () => { await set({ r: one(role).slice(0, 12), o: M.crew(s.get(id), []).find((y) => y.id === who)?.o ?? s.now() }); l.close(); }), { kind: 'main' })]; } });
  const off = s.on(() => { if (s.get(id)) l.redraw(); else l.close(); }); l.done.then(off, off); void fail;
}
/** 從聊天室的人裡挑 */
export function addCrew(app, p, cards) {
  const s = app.store, had = new Set(M.crew(p, cards).filter((x) => x.in).map((x) => x.id)), rest = app.room.people.filter((x) => !had.has(x.id)); if (!rest.length) { app.toast('大家都在裡面了'); return; }
  let on = []; const add = app.run(async () => { const t = s.now(); await s.save(p.id, { data: Object.fromEntries(on.map((k, i) => ['m_' + k, { r: '', o: t + i }])) }, { force: true }); l.close(); });
  const foot = () => btn(on.length ? '加入 ' + on.length + ' 人' : '加入', add, { kind: 'main', disabled: !on.length }), l = app.stage.sheet({ title: '加成員', body: () => pickPeople(app.room, on, (ids) => { on = ids; l.redraw(); l.foot(foot()); }, { people: rest }), foot });
}
