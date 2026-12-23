// 信裡的事變成芝芝的東西：待辦、日程、花費、聯絡人。都會連回原本那封信。
import { store } from '../../core/store.mjs';
import { runTool, titleOf, tools, isOn } from '../../core/registry.mjs';
import { atISO, dateOf, localTz, toDate, toISO } from '../../core/time.mjs';
import { parseICS } from '../../cal/index.mjs';
import { asksOf } from './rules.mjs';
import { lastIn, nameOf } from './data.mjs';

const back = (t) => [{ to: t.id, rel: '來自信件' }];
/** 信裡要我做的事。已經收下的標記起來，不會重複加 */
export async function asksIn(t) {
  const m = lastIn(t); if (m.mine) return []; let inv = null; try { inv = inviteIn(t)?.ev; } catch { /* 邀請壞掉就當沒有 */ }
  // 有正式的行事曆邀請時，下面那張卡就能加進日程，這裡不再列一次
  const list = (t.brief?.asks || await asksOf({ subject: t.title, text: m.text, at: m.at, from: m.from, bulk: t.bulk, auto: t.auto }, localTz())).filter((a) => !inv || !(a.title.includes(inv.title) || (a.kind === 'event' && a.due === dateOf(inv.startAt))));
  return list.map((a, i) => { const took = (t.taken || []).find((x) => x.key === a.title), o = took && store.peek(took.id); return { ...a, key: a.title, n: i, had: o && !o.deletedAt ? o.id : null }; });
}
function eventFrom(a) {
  const d = a.data || {}, day = a.due || d.date; if (!day) return null; const time = a.dueTime || null, end = d.end && time && d.end > time ? d.end : null, start = time ? atISO(day, time) : null;
  return { title: a.title, location: d.location || '', timezone: localTz(), ...(time ? { startAt: start, endAt: end ? atISO(day, end) : toISO(new Date(toDate(start).getTime() + 36e5)), allDay: false } : { startAt: day, endAt: day, allDay: true }) };
}
/** 勾選的事加進待辦或日程 → 新東西的 id */
export function takeAsks(t, list) {
  return store.tx(`從信件加 ${list.length} 件事`, () => {
    const ids = list.map((a) => { const ev = a.kind === 'event' && eventFrom(a), o = ev ? store.create('event', { ...ev, links: back(t) }) : store.create('task', { title: a.title, due: a.due || null, dueTime: a.due ? a.dueTime || null : null, links: back(t) }); return { key: a.key || a.title, id: o.id }; });
    store.update(t.id, (d) => { d.taken = [...(d.taken || []).filter((x) => !ids.some((y) => y.key === x.key)), ...ids]; }, { keepTime: true }); return ids.map((x) => x.id);
  });
}

// ---------- 會議邀請 ----------
/** 信裡的行事曆邀請 → { ev, had, state:'new'|'same'|'moved'|'off' }，沒有就 null */
export function inviteIn(t) {
  const m = [...t.msgs].reverse().find((x) => x.ics); if (!m) return null; const cal = parseICS(m.ics, { tz: localTz() }), ev = cal.events[0]; if (!ev) return null; const had = ev.uid && store.all('event').find((e) => e.uid === ev.uid) || null;
  return { ev, had, state: cal.method === 'CANCEL' ? 'off' : !had ? 'new' : had.startAt === ev.startAt && had.endAt === ev.endAt && (had.location || '') === (ev.location || '') ? 'same' : 'moved' };
}
export function takeInvite(t) {
  const v = inviteIn(t); if (!v) throw new Error('這封信裡沒有邀請。'); if (v.state === 'off') { if (v.had) store.remove(v.had.id, { label: '取消的活動' }); return null; } if (v.state === 'same') return v.had.id;
  if (v.had) { store.update(v.had.id, { title: v.ev.title, startAt: v.ev.startAt, endAt: v.ev.endAt, allDay: v.ev.allDay, location: v.ev.location }, { label: '更新活動時間' }); return v.had.id; } const { id, ...ev } = v.ev; return store.create('event', { ...ev, links: back(t) }, { label: `加進日程「${ev.title}」` }).id;
}

// ---------- 花費、聯絡人 ----------
export const canLog = () => isOn('ledger') && !!tools.get('log_expense');
export async function takeBill(t) { if (!t.amount) throw new Error('這封信裡沒看到金額。'); const r = await runTool('log_expense', { items: [{ title: t.title.slice(0, 40), amount: t.amount.value, shop: nameOf(lastIn(t).from), date: dateOf(t.at) }] }, { by: 'mail' }); const id = r?.ids?.[0]; if (id) store.link(id, t.id, '來自信件'); return r; }
export const eventTitle = (id) => titleOf(store.peek(id));
