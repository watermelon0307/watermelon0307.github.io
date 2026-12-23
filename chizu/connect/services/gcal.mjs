// Google 日曆：讀行程、建立行程。
import { defineService } from '../registry.mjs';
import { google, googleAuth, googleErrors, googleRevoke, GOOGLE_WHY, GOOGLE_HOSTS } from '../google.mjs';
import { fail } from '../errors.mjs';
import { toISO, toDate, today, addDays, startOfWeek, startOfMonth, endOfMonth, fmtRange, fmtDate, at, localTz } from '../../core/time.mjs';

const API = 'https://www.googleapis.com/calendar/v3', write = (c) => c.allow?.some((x) => ['create', 'update', 'delete'].includes(x));
const calUrl = (p) => `${API}/calendars/${encodeURIComponent(p.calendar || 'primary')}/events`;
const CALENDAR = { id: 'calendar', label: '哪個日曆', type: 'text', vars: true, advanced: true, placeholder: '不填就是主要日曆', hint: '日曆設定裡的「日曆 ID」' };
export const RANGES = [{ v: 'today', label: '今天' }, { v: 'tomorrow', label: '明天' }, { v: 'week', label: '這週' }, { v: 'next7', label: '接下來 7 天' }, { v: 'month', label: '這個月' }, { v: 'custom', label: '自訂' }];
export function rangeOf(p) {
  const t = today(), days = { today: [t, t], tomorrow: [addDays(t, 1), addDays(t, 1)], week: [startOfWeek(t), addDays(startOfWeek(t), 6)], next7: [t, addDays(t, 6)], month: [startOfMonth(t), endOfMonth(t)], custom: [p.from || t, p.to || p.from || t] }[p.range || 'today'];
  return [toISO(at(days[0].slice(0, 10))), toISO(at(addDays(days[1].slice(0, 10), 1)))];
}
export const RANGE_FIELDS = [{ id: 'range', label: '哪段時間', type: 'select', default: 'today', options: RANGES }, { id: 'from', label: '從', type: 'date', when: (p) => p.range === 'custom', vars: true }, { id: 'to', label: '到', type: 'date', when: (p) => p.range === 'custom', vars: true }];
export const EVENT_OUT = [{ id: 'events', name: '行程清單', type: 'list', sample: [{ id: 'abc', title: '專題會議', start: '2026-05-01T16:00:00+08:00', end: '2026-05-01T17:00:00+08:00', allDay: false, location: '會議室 A', url: 'https://…' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- 16:00–17:00 專題會議（會議室 A）' }, { id: 'count', name: '數量', type: 'number', sample: 1 }];
export const eventsText = (l) => l.map((e) => `- ${fmtDate(e.start)} ${e.allDay ? '整天' : fmtRange(e.start, e.end)} ${e.title}${e.location ? `（${e.location}）` : ''}`).join('\n');
const eventOf = (e) => ({ id: e.id, title: e.summary || '（沒有標題）', start: e.start?.dateTime || e.start?.date, end: e.end?.dateTime || e.end?.date, allDay: !!e.start?.date, location: e.location || '', note: e.description || '', url: e.htmlLink || '', status: e.status });
// 只有日期＝整天；Google 的整天行程結束日要寫隔天
export function timesOf(p, tz = localTz()) {
  const allDay = String(p.start).length <= 10, start = toDate(p.start); if (!start || Number.isNaN(+start)) throw fail('bad', '開始時間看不懂', { steps: ['格式像 2026-05-01 16:00，只寫日期就是整天'] });
  if (allDay) { const d = String(p.start), e = p.end ? String(p.end).slice(0, 10) : d; return { start: { date: d }, end: { date: addDays(e, 1) } }; }
  const end = p.end ? toDate(p.end) : new Date(+start + 3600000); if (end <= start) throw fail('bad', '結束時間要在開始之後', {});
  return { start: { dateTime: toISO(start), timeZone: tz }, end: { dateTime: toISO(end), timeZone: tz } };
}
export const NEW_EVENT = [{ id: 'title', label: '標題', type: 'text', required: true, vars: true }, { id: 'start', label: '開始', type: 'datetime', required: true, vars: true }, { id: 'end', label: '結束', type: 'datetime', vars: true, hint: '不填就是一小時' }, { id: 'location', label: '地點', type: 'text', vars: true }, { id: 'note', label: '說明', type: 'longtext', vars: true }];

export default defineService({
  id: 'gcal', name: 'Google 日曆', logo: 'google-calendar', group: 'plan', desc: '把 Google 日曆的行程帶進來，也能新增', keywords: 'google calendar 行程 日程', can: ['calendar'],
  hosts: GOOGLE_HOSTS, how: 'direct', cors: 'ok', prep: '要先申請一組自己的 Client ID', why: GOOGLE_WHY,
  auth: googleAuth({ api: 'calendar-json.googleapis.com', apiName: 'Google Calendar API', scopes: (c) => ['calendar.calendarlist.readonly', write(c) ? 'calendar.events' : 'calendar.events.readonly'] }),
  errors: googleErrors, revoke: googleRevoke,
  test: async (conn) => { const { data } = await google(conn, `${API}/users/me/calendarList`, { query: { maxResults: 50 }, timeout: 20 }), main = data.items?.find((c) => c.primary); conn.set({ account: main?.id || '' }); return { who: main?.id || '', note: `${data.items?.length || 0} 個日曆` }; },
  actions: [
    { id: 'list_events', name: '讀取 Google 行程', desc: '某段時間的行程', icon: 'calendar-days', level: 'read', fields: [...RANGE_FIELDS, { id: 'query', label: '包含的字', type: 'text', vars: true, advanced: true }, CALENDAR], outputs: EVENT_OUT,
      run: async (conn, p, o) => { const [timeMin, timeMax] = rangeOf(p), { data } = await google(conn, calUrl(p), { signal: o.signal, query: { timeMin, timeMax, q: p.query, singleEvents: true, orderBy: 'startTime', maxResults: 250 } }), events = (data.items || []).filter((e) => e.status !== 'cancelled').map(eventOf); return { events, count: events.length, text: eventsText(events) }; } },
    { id: 'list_calendars', name: '列出日曆', desc: '看有哪些日曆和它們的 ID', icon: 'calendar-range', level: 'read', fields: [], outputs: [{ id: 'calendars', name: '日曆', type: 'list', sample: [{ id: 'primary', name: '我的日曆' }] }],
      run: async (conn, p, o) => ({ calendars: ((await google(conn, `${API}/users/me/calendarList`, { signal: o.signal })).data.items || []).map((c) => ({ id: c.id, name: c.summaryOverride || c.summary, main: !!c.primary })) }) },
    { id: 'create_event', name: '新增 Google 行程', desc: '在 Google 日曆建立一筆行程', icon: 'calendar-plus', level: 'create', once: true, fields: [...NEW_EVENT, CALENDAR], outputs: [{ id: 'url', name: '連結', type: 'text', sample: 'https://calendar.google.com/…' }, { id: 'eventId', name: '行程編號', type: 'text', sample: 'abc123' }],
      preview: (p) => `會在 Google 日曆新增「${p.title}」，${p.start}`,
      run: async (conn, p, o) => { const { data } = await google(conn, calUrl(p), { method: 'POST', signal: o.signal, json: { summary: p.title, location: p.location || undefined, description: p.note || undefined, ...timesOf(p) } }); return { url: data.htmlLink, eventId: data.id }; } }
  ]
});
