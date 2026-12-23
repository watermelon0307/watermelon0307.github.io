// CalDAV：Nextcloud、群暉、Fastmail、iCloud 的行事曆。和 WebDAV 同一套協定。
import { defineService } from '../registry.mjs';
import { dav, propfind, parseMulti, tidyUrl, kid, kids, textIn } from '../dav.mjs';
import { parseICS, toICS } from '../../cal/ics.mjs';
import { expandAll } from '../../cal/recur.mjs';
import { shortId } from '../../core/id.mjs';
import { toISO, toDate, addDays, localTz } from '../../core/time.mjs';
import { RANGE_FIELDS, rangeOf, EVENT_OUT, eventsText, NEW_EVENT, timesOf } from './gcal.mjs';
import { fail } from '../errors.mjs';

const xml = (inner) => `<?xml version="1.0" encoding="utf-8"?>${inner}`, NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"';
const find = (props) => xml(`<d:propfind ${NS}><d:prop>${props}</d:prop></d:propfind>`);
const isCalendar = (r) => !!kid(kid(r.props, 'resourcetype'), 'calendar');
const hasEvents = (r) => { const set = kid(r.props, 'supported-calendar-component-set'); return !set || kids(set, 'comp').some((c) => c.attrs.name === 'VEVENT'); };
const LIST = find('<d:resourcetype/><d:displayname/><c:supported-calendar-component-set/><d:current-user-privilege-set/>');
const canWrite = (r) => { const set = kid(r.props, 'current-user-privilege-set'); return !set || kids(set, 'privilege').some((p) => kid(p, 'write') || kid(p, 'all') || kid(p, 'write-content') || kid(p, 'bind')); };

// 使用者貼的可能是首頁、帳號那一層或某個日曆：照標準一路找到「日曆清單」那一層
export async function calendars(conn, o = {}) {
  const at = conn.config.url, list = (rows, base) => rows.filter((r) => r.props && isCalendar(r) && hasEvents(r)).map((r) => ({ url: new URL(r.href, base).href, name: textIn(r.props, 'displayname') || r.parts[r.parts.length - 1], readOnly: !canWrite(r) }));
  const here = await propfind(conn, at, { depth: 1, body: LIST, ...o }), found = list(here, at); if (found.length) return found;
  const [me] = await propfind(conn, at, { depth: 0, body: find('<d:current-user-principal/>'), ...o }), who = textIn(kid(me?.props, 'current-user-principal'), 'href'); if (!who) return [];
  const mine = new URL(who, at).href, [p] = await propfind(conn, mine, { depth: 0, body: find('<c:calendar-home-set/>'), ...o }), home = textIn(kid(p?.props, 'calendar-home-set'), 'href');
  if (!home) return []; const base = new URL(home, mine).href; return list(await propfind(conn, base, { depth: 1, body: LIST, ...o }), base);
}
async function pick(conn, name, o, { write = false } = {}) {
  const all = await calendars(conn, o), want = String(name || conn.config.calendar || '').trim(), hit = want ? all.find((c) => c.name === want || c.url === want) : write ? all.find((c) => !c.readOnly) : null;
  if (want && !hit) throw fail('notfound', `沒有叫「${want}」的日曆`, { steps: [`現有的日曆：${all.map((c) => c.name).join('、') || '沒有'}`] });
  if (write && !hit) throw fail('forbidden', '沒有可以新增行程的日曆', { steps: ['到伺服器建立一個日曆，或確認帳號有寫入權限'] });
  return hit ? [hit] : all;
}
const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
// 重複的行程自己展開：有些伺服器不支援代為展開，有些展開錯
const spread = (text, from, to) => { const tz = localTz(), day = { from: from.slice(0, 10), to: addDays(to.slice(0, 10), -1), tz }; return expandAll(parseICS(text, { tz }).events, day).map(({ event: e, startAt, endAt, allDay }) => ({ id: e.uid || '', title: e.title || '（沒有標題）', start: startAt, end: endAt, allDay: !!allDay, location: e.location || '', note: e.description || '' })); };
async function listEvents(conn, p, o) {
  const [from, to] = rangeOf(p), body = xml(`<c:calendar-query ${NS}><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${stamp(from)}" end="${stamp(to)}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`), out = [];
  for (const c of await pick(conn, p.calendar, { signal: o.signal })) {
    const rows = parseMulti((await dav(conn, 'REPORT', c.url, { depth: 1, body, signal: o.signal })).data || '');
    for (const r of rows) out.push(...spread(textIn(r.props, 'calendar-data'), from, to).map((e) => ({ ...e, calendar: c.name })));
  }
  const events = out.filter((e) => (!p.query || `${e.title} ${e.location} ${e.note}`.toLowerCase().includes(p.query.toLowerCase()))).sort((a, b) => toDate(a.start) - toDate(b.start));
  return { events, count: events.length, text: eventsText(events) };
}
async function createEvent(conn, p, o) {
  const t = timesOf(p), uid = `${shortId(16)}@chizu`, allDay = !!t.start.date, [cal] = await pick(conn, p.calendar, { signal: o.signal }, { write: true });
  const event = allDay ? { uid, title: p.title, allDay: true, startAt: t.start.date, endAt: addDays(t.end.date, -1) } : { uid, title: p.title, startAt: toISO(toDate(t.start.dateTime)), endAt: toISO(toDate(t.end.dateTime)) };
  const url = `${cal.url.replace(/\/?$/, '/')}${uid}.ics`;
  await dav(conn, 'PUT', url, { body: new Blob([toICS([{ ...event, location: p.location || '', description: p.note || '' }], { tz: localTz(), share: true })]), headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'If-None-Match': '*' }, as: 'none', signal: o.signal });
  return { eventId: uid, calendar: cal.name };
}
export default defineService({
  id: 'caldav', name: 'CalDAV 行事曆', icon: 'calendar-sync', group: 'plan', desc: 'Nextcloud、群暉、iCloud 這類行事曆', keywords: 'apple 蘋果 icloud nextcloud fastmail 行事曆 日曆 synology', can: ['calendar'],
  how: 'direct', cors: 'needs-setup', prep: '伺服器要先開放這個網頁連線',
  why: 'iCloud 和多數行事曆服務不讓網頁直接連，也沒有地方可以改；自己架的 Nextcloud 或群暉加幾行設定就行。只想看的話，把行事曆匯出成 .ics 再匯入芝芝的日曆最快。',
  auth: {
    type: 'basic',
    fields: [
      { id: 'kind', label: '哪一種', type: 'select', default: 'nextcloud', options: [{ v: 'nextcloud', label: 'Nextcloud' }, { v: 'icloud', label: 'iCloud' }, { v: 'other', label: '其他' }] },
      { id: 'url', label: '網址', type: 'url', required: true, when: (c) => c.kind !== 'icloud', placeholder: 'https://cloud.example.com', hint: (c) => (c.kind === 'nextcloud' ? '貼平常打開 Nextcloud 的網址就好' : '伺服器說明裡的 CalDAV 位址') },
      { id: 'user', label: '帳號', type: 'text', required: true }, { id: 'password', label: '應用程式密碼', type: 'secret', secret: true, required: true, hint: '不要用平常登入的密碼' },
      { id: 'calendar', label: '預設的日曆', type: 'text', placeholder: '不填就是全部', advanced: true }
    ],
    help: [
      { when: (c) => c.kind === 'nextcloud', text: '管理員在 Nextcloud 安裝「WebAppPassword」這個應用程式，把下面這個網址加進允許來源。', copy: 'origin' },
      { when: (c) => c.kind === 'icloud', text: '在 Apple 帳號頁產生一組「App 專用密碼」。', link: { label: '打開 Apple 帳號', url: 'https://account.apple.com/account/manage' } },
      { when: (c) => c.kind === 'icloud', text: 'iCloud 不讓網頁直接連，要先設定「自己的轉接」，並在轉接裡放行 caldav.icloud.com 和實際分配到的 pXX-caldav.icloud.com。', open: { label: '設定自己的轉接', to: 'relay' } },
      { when: (c) => c.kind === 'other', text: '在伺服器前面的反向代理加上這段設定，讓芝芝的網頁可以連。', recipe: 'dav' }
    ]
  },
  corsHelp: { kind: 'dav' }, errors: { 401: { message: '帳號或應用程式密碼不對', steps: ['帳號注意大小寫；iCloud 用的是 Apple 帳號的信箱', '一定要用應用程式密碼，不是平常登入的那組'] }, 405: { message: '這個網址不是 CalDAV 的位置', steps: ['照上面選對「哪一種」，網址會自動補好'], code: 'url' } },
  other: [{ title: '匯入 .ics 檔', text: '在原本的行事曆匯出 .ics，選進來就會變成日程', open: 'import:ics' }, { title: '自己的轉接', text: '伺服器改不了設定時用', open: 'relay' }],
  tidy(c) { c.url = tidyUrl(c.kind === 'icloud' ? 'https://caldav.icloud.com/' : c.url); if (c.kind === 'icloud') c.relay = true; const u = new URL(c.url); if (c.kind === 'nextcloud' && !/\/remote\.php\/dav\/calendars\//.test(u.pathname)) c.url = `${u.origin}/remote.php/dav/calendars/${encodeURIComponent(c.user)}/`; return c; },
  test: async (conn) => { const all = await calendars(conn, { timeout: 20 }); if (!all.length) throw fail('notfound', '帳密正確，但找不到任何日曆', { steps: ['確認網址指到你的帳號那一層', '到伺服器看看有沒有建立過日曆'] }); return { who: conn.config.user, note: all.slice(0, 3).map((c) => c.name).join('、') + (all.length > 3 ? ` 等 ${all.length} 個` : '') }; },
  actions: [
    { id: 'list_events', name: '讀取 CalDAV 行程', desc: '某段時間的行程', icon: 'calendar-days', level: 'read', fields: [...RANGE_FIELDS, { id: 'query', label: '包含的字', type: 'text', vars: true, advanced: true }, { id: 'calendar', label: '哪個日曆', type: 'text', vars: true, advanced: true, placeholder: '不填就是全部' }], outputs: EVENT_OUT, run: listEvents },
    { id: 'create_event', name: '新增 CalDAV 行程', desc: '在行事曆建立一筆行程', icon: 'calendar-plus', level: 'create', once: true, fields: [...NEW_EVENT, { id: 'calendar', label: '哪個日曆', type: 'text', vars: true, advanced: true }], outputs: [{ id: 'eventId', name: '行程編號', type: 'text', sample: 'abc@chizu' }, { id: 'calendar', name: '日曆', type: 'text', sample: '個人' }], preview: (p) => `會在行事曆新增「${p.title}」，${p.start}`, run: createEvent }
  ]
});
