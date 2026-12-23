// 活動：一場聚會從約時間到留回憶。時間投票和出席回覆借用表單模組來收，這裡只讀結果。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { today, dateOf, timeOf, diffDays, nowISO } from '../../core/time.mjs';
import { occurrences } from '../../core/agenda.mjs';
import { createForm, rowsOf } from '../forms/model.mjs';
import { ANSWERS, slotLabel, dayName, voters, makeSlot } from './poll.mjs';
import { balances, settle } from './split.mjs';

export const TYPES = [
  { id: 'dinner', name: '聚餐', icon: 'utensils', cover: 'check', color: '#e58c8a', at: '18:30', min: 150, bring: ['蛋糕', '飲料', '桌遊'], plan: [['18:30', '集合入座'], ['20:30', '拍大合照']] },
  { id: 'trip', name: '出遊', icon: 'tent', cover: 'hills', color: '#7fae6b', at: '09:00', min: 540, bring: ['野餐墊', '行動電源', '急救包', '零食', '垃圾袋'], plan: [['09:00', '集合出發'], ['12:00', '午餐'], ['17:00', '回程']] },
  { id: 'club', name: '社團', icon: 'users', cover: 'stripe', color: '#6f9fc4', at: '19:00', min: 120, bring: ['器材', '簽到表', '延長線'], plan: [['19:00', '簽到'], ['19:15', '開場'], ['20:45', '收場']] },
  { id: 'reunion', name: '同學會', icon: 'graduation-cap', cover: 'envelope', color: '#c79a5b', at: '12:00', min: 180, bring: ['畢業紀念冊', '老照片', '名牌'], plan: [['12:00', '報到'], ['13:30', '老照片時間'], ['14:30', '大合照']] },
  { id: 'party', name: '慶生', icon: 'cake', cover: 'party', color: '#e3a6c0', at: '18:00', min: 180, bring: ['蛋糕', '蠟燭', '禮物', '卡片'], plan: [['18:00', '布置'], ['19:00', '壽星到'], ['20:00', '切蛋糕']] },
  { id: 'other', name: '其他', icon: 'ticket', cover: 'wash', color: '#d9ac3a', at: '14:00', min: 120, bring: [], plan: [] }
];
export const typeOf = (id) => TYPES.find((t) => t.id === id) || TYPES.at(-1);
export const DEFAULTS = { title: '', type: 'dinner', desc: '', place: '', startAt: null, endAt: null, allDay: false, eventId: null, state: 'open', slots: [], votes: [], pollId: null, rsvpId: null, guests: [], bring: [], costs: [], paid: [], agenda: [], photos: [], recap: '' };
export const myName = () => settings.get('me.name', '') || '我', lookOf = (g) => { const t = typeOf(g.type); return { style: 'letter', cover: g.cover || t.cover, color: g.color || t.color, font: g.font || 'sans', tone: 'light' }; };
export const titleFor = (g) => (g?.title || '').trim() || typeOf(g?.type).name;
export const row = (d) => ({ id: 'x' + shortId(6), ...d });

/** 新的一場：我自己一定在名單上 */
export function createGathering(d = {}, o = {}) { const { guests = [], ...rest } = d; return store.create('gathering', { ...structuredClone(DEFAULTS), ...rest, guests: [{ id: 'me', name: myName(), me: true, reply: 'yes' }, ...guests.map((n) => (typeof n === 'string' ? row({ name: n }) : n)).filter((g) => g.name && !g.me)] }, { label: `新增活動「${titleFor(d)}」`, ...o }); }

// ---------- 時間 ----------
// 放進日曆之後以日曆那筆為準：在日曆上拖動時間，這裡會跟著變
export function whenOf(g) { const e = g.eventId && store.get(g.eventId), s = e && !e.deletedAt ? { startAt: e.startAt, endAt: e.endAt, allDay: e.allDay } : { startAt: g.startAt, endAt: g.endAt, allDay: g.allDay }; return s.startAt ? s : null; }
export const placeOf = (g) => { const e = g.eventId && store.get(g.eventId); return (e && !e.deletedAt && e.location) || g.place || ''; };
export function whenText(w, { year } = {}) { if (!w) return ''; const d = dateOf(w.startAt), e = dateOf(w.endAt || w.startAt), [y, m, day] = d.split('-'), far = year ?? y !== today().slice(0, 4); return `${far ? y + '年' : ''}${+m}月${+day}日 ${dayName(d)}${w.allDay ? (e !== d ? ` 到 ${+e.slice(5, 7)}月${+e.slice(8)}日` : '') : ` ${timeOf(w.startAt)}`}`; }
/** 定下時間：同時放進日曆。已經放過就改那一筆 */
export function setTime(g, slot, { calendar = true } = {}) {
  const w = { startAt: slot.startAt, endAt: slot.endAt || slot.startAt, allDay: !!slot.allDay }; return store.tx(`《${titleFor(g)}》定在 ${slotLabel(slot)}`, () => {
    const old = g.eventId && store.peek(g.eventId); let eventId = old && !old.deletedAt ? g.eventId : null; if (eventId) store.update(eventId, w); else if (calendar) eventId = store.create('event', { title: titleFor(g), ...w, location: g.place || '', gatheringId: g.id }).id; return store.update(g.id, { ...w, eventId });
  });
}
/** 改名稱、地點時，日曆上的那筆一起改 */
export function saveInfo(g, patch, o) { return store.tx(o?.label || '修改活動', () => { const e = g.eventId && store.peek(g.eventId); if (e && !e.deletedAt) { const p = { ...(patch.title !== undefined && { title: patch.title || titleFor({ ...g, ...patch }) }), ...(patch.place !== undefined && { location: patch.place }) }; if (Object.keys(p).length) store.update(e.id, p); } return store.update(g.id, patch); }, o); }
export const busyIn = (from, to, skip) => occurrences(from, to, { all: true }).filter((o) => o.event.id !== skip && o.event.status !== 'cancelled').map((o) => ({ title: o.event.title || '有事', startAt: o.startAt, endAt: o.endAt, allDay: o.allDay ?? o.event.allDay }));
/** 走到哪一步：plan 還沒定時間、soon 等那天、now 就是今天、after 結束了、cancelled */
export function stageOf(g, w = whenOf(g)) { if (g.state === 'cancelled') return 'cancelled'; if (!w) return 'plan'; const t = today(), a = dateOf(w.startAt), b = dateOf(w.endAt || w.startAt); return a > t ? 'soon' : b >= t && (w.allDay || nowISO() < w.endAt || a === t) ? 'now' : 'after'; }
export function countdown(g, w = whenOf(g)) { const s = stageOf(g, w); if (s === 'cancelled') return '已經取消'; if (s === 'plan') return '時間還沒定'; if (s === 'now') return '就是今天'; const n = diffDays(today(), dateOf(w.startAt)); return s === 'soon' ? (n === 1 ? '明天' : n === 2 ? '後天' : `還有 ${n} 天`) : `${-n || 1} 天前`; }

// ---------- 投票與出席 ----------
export const pollRows = (g) => { const f = g.pollId && store.get(g.pollId); return f && !f.deletedAt ? rowsOf(f) : []; }, rsvpRows = (g) => { const f = g.rsvpId && store.get(g.rsvpId); return f && !f.deletedAt ? rowsOf(f) : []; };
export const votesOf = (g) => voters(g.votes, pollRows(g));
export function vote(g, person, when, more) { const l = g.votes || [], same = (v) => (person.me ? v.me : v.name === person.name), v = { ...(l.find(same) || person), ...more, when, at: nowISO() }; return store.update(g.id, { votes: [...l.filter((x) => !same(x)), v] }, { label: `登記「${person.name}」的時間`, merge: 'vote:' + g.id + person.name }); }
const COME = { a1: 'yes', a2: 'maybe', a3: 'no' };
/** 名單：自己加的人，加上別人從邀請回覆的。同一個名字合成一位，比較晚的說法為準 */
export function peopleOf(g, rows = rsvpRows(g)) {
  const list = (g.guests || []).map((p) => ({ ...p })), clean = (n) => String(n || '').replace(/\s+/g, '').toLowerCase();
  for (const r of [...rows].reverse()) { const a = r.answers, name = String(a.name || r.title || '').trim(), hit = list.find((p) => p.rid === r.id || clean(p.name) === clean(name)), said = { reply: COME[a.come] || null, plus: a.come === 'a1' ? Math.max(0, Math.min(20, +a.plus || 0)) : 0, ...(a.note && { note: String(a.note) }), bring: a.bring || [], rid: r.id }; if (!hit) list.push({ id: r.id, name, ...said }); else Object.assign(hit, (hit.setAt || '') > r.at ? { rid: r.id, bring: said.bring } : said); } return list;
}
export function setPerson(g, id, patch, label = '修改名單') { const has = (g.guests || []).some((p) => p.id === id), now = 'reply' in patch || 'plus' in patch ? { setAt: nowISO() } : {}, base = has ? g.guests : [...(g.guests || []), (({ bring, ...p }) => p)(peopleOf(g).find((p) => p.id === id))]; return store.update(g.id, { guests: base.map((p) => (p.id === id ? { ...p, ...patch, ...now } : p)) }, { label, merge: `guest:${g.id}:${id}:${Object.keys(patch)}` }); }
export const heads = (list) => list.reduce((s, p) => s + 1 + (p.plus || 0), 0), going = (g, l = peopleOf(g)) => (stageOf(g) === 'after' && l.some((p) => p.came) ? l.filter((p) => p.came) : l.filter((p) => p.reply === 'yes'));
export function countText(g, l = peopleOf(g)) { const yes = l.filter((p) => p.reply === 'yes'), maybe = l.filter((p) => p.reply === 'maybe').length, wait = l.filter((p) => !p.reply).length; if (stageOf(g) === 'after' && l.some((p) => p.came)) return `${heads(going(g, l))} 人到場`; return [`${heads(yes)} 人會來`, maybe && `${maybe} 人不確定`, wait && `${wait} 人還沒回`].filter(Boolean).join('，'); }
/** 帶東西：自己指定的，加上別人在邀請裡認領的 */
export const claims = (g, people = peopleOf(g)) => (g.bring || []).map((b) => ({ ...b, who: [...new Set([b.by, ...people.filter((p) => p.reply !== 'no' && p.bring?.includes(b.id)).map((p) => p.id)].filter(Boolean))].map((id) => people.find((p) => p.id === id)).filter(Boolean) }));

/** 給對方看的表單：投票或出席。只有要傳出去時才做；內容變了就更新同一份 */
export function formFor(g, kind) {
  const w = whenOf(g), look = lookOf(g), old = store.peek(kind === 'poll' ? g.pollId : g.rsvpId), name = { id: 'name', type: 'short', title: '你的名字', required: true }, note = { id: 'note', type: 'short', title: '想說的話', hint: '可以不寫' };
  const d = kind === 'poll' ? { title: `${titleFor(g)}，哪天可以？`, desc: [g.place && `地點：${g.place}`, g.desc].filter(Boolean).join('\n'), questions: [name, { id: 'when', type: 'matrix', title: '這些時間可以嗎', required: true, rows: g.slots.map((s) => ({ id: s.id, name: slotLabel(s) })), cols: ANSWERS }, note] }
    : { title: titleFor(g), desc: [w && whenText(w), placeOf(g), g.desc].filter(Boolean).join('\n'), questions: [name, { id: 'come', type: 'single', title: '會來嗎', required: true, options: [{ id: 'a1', name: '會' }, { id: 'a2', name: '還不確定' }, { id: 'a3', name: '不能來' }] }, { id: 'plus', type: 'number', title: '另外帶幾位', integer: true, min: 0, max: 20, unit: '位' }, ...(g.bring?.length ? [{ id: 'bring', type: 'multi', title: '我可以帶', options: g.bring.map((b) => ({ id: b.id, name: b.title })) }] : []), note], rules: [{ id: 'r1', if: [{ q: 'come', op: 'is', v: ['a3'] }], do: 'hide', to: ['plus', 'bring'] }] };
  const all = { rules: [], ...d, look, thanks: { title: kind === 'poll' ? '收到了' : '收到你的回覆了', text: kind === 'poll' ? '時間定了再跟你說。' : w ? `${whenText(w)}見。` : '' }, from: myName() === '我' ? '' : myName(), forId: g.id, home: `#/events/${g.id}/${kind === 'poll' ? 'time' : 'people'}` };
  if (old && !old.deletedAt) return store.update(old.id, all, { undo: false, label: '更新要傳出去的內容' }); return store.tx('準備要傳出去的內容', () => { const f = createForm(all, { undo: false }); store.update(g.id, { [kind === 'poll' ? 'pollId' : 'rsvpId']: f.id }, { undo: false }); return f; }, { undo: false });
}

// ---------- 錢 ----------
export const money = (n) => `NT$ ${Math.round(+n || 0).toLocaleString('en-US')}`;
export function moneyOf(g, people = peopleOf(g)) {
  const come = new Set(going(g, people).map((p) => p.id)), l = people.map((p) => ({ id: p.id, weight: 1 + (p.plus || 0), out: !come.has(p.id) })), costs = (g.costs || []).filter((c) => +c.amount > 0), total = costs.reduce((s, c) => s + Math.round(+c.amount), 0), net = balances(l, costs, g.paid), before = balances(l, costs); const mine = costs.filter((c) => c.paidBy === 'me').reduce((s, c) => s + Math.round(+c.amount), 0) - (before.get('me') || 0);
  return { total, net, moves: settle(net), mine, each: heads(going(g, people)) ? total / heads(going(g, people)) : 0 };
}
export { slotLabel, makeSlot, timeOf };
