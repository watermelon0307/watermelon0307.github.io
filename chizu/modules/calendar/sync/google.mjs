// Google 日曆的雙向同步：用 syncToken 只拿有變的。重複日程裡改過的某一次，對應到這裡的 overrides。
import { connection, handle } from '../../../connect/index.mjs';
import { google } from '../../../connect/google.mjs';
import { calTz } from '../../../core/agenda.mjs';
import { addDays, today } from '../../../core/time.mjs';
import { toRRule, fromRRule } from '../../../cal/rule.mjs';
import { zonedToISO, isoToZoned } from '../../../cal/tz.mjs';

const API = 'https://www.googleapis.com/calendar/v3', conn = (l) => handle(connection(l.connId)), at = (l, path = '') => `${API}/calendars/${encodeURIComponent(l.remote.id)}/events${path}`, call = async (l, url, o) => (await google(conn(l), url, o)).data;
export const calendars = async (connId) => ((await google(handle(connection(connId)), `${API}/users/me/calendarList`, { query: { maxResults: 100 } })).data.items || []).map((c) => ({ id: c.id, name: c.summaryOverride || c.summary, color: c.backgroundColor, write: ['owner', 'writer'].includes(c.accessRole), main: !!c.primary }));

const when = (x, tz) => (x?.date ? x.date : x?.dateTime ? zonedToISO(...Object.values(pickZone(x.dateTime, x.timeZone || tz)), x.timeZone || tz) : null), pickZone = (iso, tz) => { const z = isoToZoned(new Date(iso).toISOString(), tz); return { date: z.date, time: z.time }; };
export function fromGoogle(g, tz = calTz()) {
  const allDay = !!g.start?.date, zone = g.start?.timeZone || tz, startAt = when(g.start, zone), endAt = allDay ? addDays(g.end?.date || addDays(g.start.date, 1), -1) : when(g.end, zone), rule = g.recurrence?.find((r) => /^RRULE:/i.test(r)), ex = (g.recurrence || []).filter((r) => /^EXDATE/i.test(r)).flatMap((r) => r.split(':').pop().split(',')).map((d) => (/Z$/.test(d) ? isoToZoned(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(9, 11)}:${d.slice(11, 13)}:00Z`, zone).date : `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`));
  return { uid: g.iCalUID || g.id, title: g.summary || '', startAt, endAt: endAt || startAt, allDay, timezone: zone, description: g.description || '', location: g.location || null, url: g.hangoutLink || null, busy: g.transparency === 'transparent' ? 'free' : 'busy', recurrence: rule ? fromRRule(rule.replace(/^RRULE:/i, '')) : null, exceptionDates: [...new Set(ex)].sort(), overrides: {}, ...(g.attendees?.length ? { participants: g.attendees.filter((a) => !a.self).map((a) => ({ name: a.displayName || a.email.split('@')[0], email: a.email, reply: { accepted: 'yes', declined: 'no', tentative: 'maybe' }[a.responseStatus] })) } : null), reminders: (g.reminders?.overrides || []).filter((r) => r.method === 'popup').map((r) => ({ offsetMinutes: r.minutes, channel: 'notification' })) };
}
const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]|\.\d+/g, ''), side = (iso, tz, next) => (String(iso).length === 10 ? { date: next ? addDays(iso, 1) : iso } : { dateTime: iso, timeZone: tz });
export function toGoogle(e) {
  const tz = e.timezone || calTz(), time = e.allDay ? null : isoToZoned(e.startAt, tz).time, ex = (e.exceptionDates || []).map((d) => (e.allDay ? d.replace(/-/g, '') : `${d.replace(/-/g, '')}T${time.replace(':', '')}00`));
  return { summary: e.title || '未命名', description: e.description || '', location: e.location || '', start: side(e.startAt, tz), end: side(e.endAt, tz, true), transparency: e.busy === 'free' ? 'transparent' : 'opaque', recurrence: e.recurrence ? [`RRULE:${toRRule(e.recurrence)}`, ...(ex.length ? [e.allDay ? `EXDATE;VALUE=DATE:${ex.join(',')}` : `EXDATE;TZID=${tz}:${ex.join(',')}`] : [])] : [], reminders: { useDefault: false, overrides: (e.reminders || []).slice(0, 5).map((r) => ({ method: 'popup', minutes: Math.min(40320, Math.max(0, r.offsetMinutes)) })) } };
}

export async function pull(link, map) {
  const items = [], loop = async (token) => { let page, next; do { const d = await call(link, at(link), { query: { showDeleted: true, maxResults: 250, ...(token ? { syncToken: token } : { timeMin: `${addDays(today(), -180)}T00:00:00Z` }), ...(page ? { pageToken: page } : null) } }); items.push(...(d.items || [])); page = d.nextPageToken; next = d.nextSyncToken; } while (page); return next; };
  let cursor, full = !link.cursor; try { cursor = await loop(link.cursor); } catch (e) { if (e.status !== 410 && e.extra?.status !== 410 && !/410/.test(e.message)) throw e; items.length = 0; full = true; cursor = await loop(null); }   // 太久沒同步，對方要求整份重拿
  const out = new Map(items.filter((g) => !g.recurringEventId).map((g) => [g.id, g.status === 'cancelled' ? { rid: g.id, deleted: true } : { rid: g.id, etag: g.etag, event: fromGoogle(g) }]));
  for (const g of items.filter((x) => x.recurringEventId)) {
    let p = out.get(g.recurringEventId); if (!p) { if (!map[g.recurringEventId] && full) continue; try { const top = await call(link, at(link, '/' + g.recurringEventId), {}); p = { rid: top.id, etag: top.etag, event: fromGoogle(top) }; out.set(top.id, p); for (const x of (await call(link, at(link, `/${top.id}/instances`), { query: { maxResults: 250, showDeleted: true } })).items || []) if (x.status === 'cancelled' || x.originalStartTime) one(p.event, x); } catch { continue; } }
    if (!p.deleted) one(p.event, g);
  }
  return { items: [...out.values()], cursor, full };
}
function one(ev, g) { const o = g.originalStartTime, day = o?.date || (o?.dateTime && isoToZoned(new Date(o.dateTime).toISOString(), ev.timezone).date); if (!day) return; if (g.status === 'cancelled') { if (!ev.exceptionDates.includes(day)) ev.exceptionDates = [...ev.exceptionDates, day].sort(); return; } const x = fromGoogle(g, ev.timezone), same = !o.date && Date.parse(o.dateTime) === Date.parse(x.startAt) && x.title === ev.title && x.location === ev.location; if (!same) ev.overrides[day] = { startAt: x.startAt, endAt: x.endAt, ...(x.title !== ev.title ? { title: x.title } : null), ...(x.location !== ev.location ? { location: x.location } : null) }; }
// 某一次改過時間：用「系列 id＋原本時間」指到那一次
async function pushOnes(link, rid, e) { for (const [day, o] of Object.entries(e.overrides || {})) { const tz = e.timezone || calTz(), key = e.allDay ? day.replace(/-/g, '') : stamp(zonedToISO(day, isoToZoned(e.startAt, tz).time, tz)); if (o.status === 'cancelled') { await call(link, at(link, `/${rid}_${key}`), { method: 'DELETE' }).catch(() => {}); continue; } if (!o.startAt && !o.title && !o.location) continue; const full = { ...e, ...o, recurrence: null, exceptionDates: [] }; if (!o.startAt) { const d = Date.parse(e.endAt) - Date.parse(e.startAt); full.startAt = e.allDay ? day : zonedToISO(day, isoToZoned(e.startAt, tz).time, tz); full.endAt = e.allDay ? day : new Date(Date.parse(full.startAt) + d).toISOString(); } const { recurrence, ...body } = toGoogle(full); await call(link, at(link, `/${rid}_${key}`), { method: 'PATCH', json: body }); } }
export async function insert(link, e) { const d = await call(link, at(link), { method: 'POST', json: toGoogle(e) }); await pushOnes(link, d.id, e); return { rid: d.id, etag: d.etag }; }
export async function update(link, rid, e) { const d = await call(link, at(link, '/' + rid), { method: 'PATCH', json: toGoogle(e) }); await pushOnes(link, rid, e); return { etag: d.etag }; }
export async function remove(link, rid) { try { await call(link, at(link, '/' + rid), { method: 'DELETE' }); } catch (e) { if (!['notfound', 'gone'].includes(e.code) && !/40[4]|410/.test(e.message)) throw e; } }
