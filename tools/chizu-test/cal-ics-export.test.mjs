// 匯出行事曆檔：格式照 RFC 5545，匯出再匯入資料不變，給別人的檔不帶私人欄位。
// 開發時另外拿 1500 個隨機日程（81961 次）匯出，給 Python 的 icalendar＋recurring-ical-events 重讀重算，時刻與標題全部相同。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseICS, toICS, uidOf } from '../../chizu/cal/ics.mjs';
import { zoneLines } from '../../chizu/cal/ics-zones.mjs';
import { expand, expandAll, alignStart } from '../../chizu/cal/recur.mjs';
import { zonedToISO, toMs, toISO } from '../../chizu/cal/tz.mjs';
import { addDays } from '../../chizu/cal/day.mjs';

const T = 'Asia/Taipei', NOW = '2026-12-23T10:24:00+08:00', at = (time, date = '2026-12-24') => `${date}T${time}:00+08:00`;
const ev = (more = {}) => ({ kind: 'event', id: 'e1', title: '會議', startAt: at('15:00'), endAt: at('16:00'), timezone: T, allDay: false, ...more });
const unfolded = (text) => text.replace(/\r\n[ \t]/g, '').split('\r\n'), bytes = (s) => new TextEncoder().encode(s);
const pick = (text, name) => unfolded(text).filter((l) => new RegExp(`^${name}[;:]`).test(l));
const block = (text, name) => { const l = unfolded(text); return l.slice(l.indexOf('BEGIN:' + name), l.indexOf('END:' + name) + 1); };

function random(seed) {
  let s = seed;
  const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const r = { int: (a, b) => a + Math.floor(next() * (b - a + 1)), chance: (p) => next() < p, pick: (list) => list[Math.floor(next() * list.length)] };
  return { ...r, some: (list, n) => [...new Set(Array.from({ length: n }, () => r.pick(list)))] };
}

test('一筆普通日程：每一行都照標準', () => {
  const lines = unfolded(toICS([ev({ description: '第一行\n第二行', location: '台北, 大安', url: 'https://example.com/a b', priority: 'high', category: 'work', tags: ['專案;A'], busy: 'busy', reminders: [{ offsetMinutes: 30, channel: 'notification' }, { offsetMinutes: 0 }], participants: [{ name: '王小明', email: 'ming@example.com', role: 'organizer', reply: 'accepted' }], createdAt: at('09:00', '2026-12-01'), updatedAt: at('09:00', '2026-12-20'), version: 3 })], { name: '我的日程', color: '#5B8DEF', now: NOW }));
  assert.deepEqual(lines.filter((l) => !l.startsWith('X-CHIZU')), [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CHIZU//Chizu Calendar//ZH-TW', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:我的日程', 'NAME:我的日程', 'X-APPLE-CALENDAR-COLOR:#5B8DEF', 'X-WR-TIMEZONE:Asia/Taipei',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Taipei', 'X-LIC-LOCATION:Asia/Taipei', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0800', 'TZOFFSETTO:+0800', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', 'UID:e1@chizu', 'DTSTAMP:20261220T010000Z', 'CREATED:20261201T010000Z', 'LAST-MODIFIED:20261220T010000Z', 'SEQUENCE:2', 'SUMMARY:會議', 'DESCRIPTION:第一行\\n第二行', 'URL:https://example.com/a%20b', 'PRIORITY:3', 'CATEGORIES:工作,專案\\;A',
    'DTSTART;TZID=Asia/Taipei:20261224T150000', 'DTEND;TZID=Asia/Taipei:20261224T160000', 'LOCATION:台北\\, 大安', 'STATUS:CONFIRMED', 'TRANSP:OPAQUE', 'X-MICROSOFT-CDO-BUSYSTATUS:BUSY',
    'ORGANIZER;CN=王小明:mailto:ming@example.com', 'ATTENDEE;CN=王小明;ROLE=CHAIR;PARTSTAT=ACCEPTED:mailto:ming@example.com',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:會議', 'TRIGGER:-PT30M', 'END:VALARM', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:會議', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''
  ]);
});

test('每行不超過 75 位元組、CRLF、不把一個字切成兩半', () => {
  const long = '這是一段很長的說明，裡面有中文、English words 和表情符號\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}\u{1F1F9}\u{1F1FC}。'.repeat(20), text = toICS([ev({ title: long, description: long + '\n' + 'a'.repeat(300), location: 'é'.repeat(200), checklist: [{ title: long, completed: true }] })], { name: long });
  assert.ok(text.endsWith('END:VCALENDAR\r\n') && !/[^\r]\n|\r[^\n]/.test(text));
  for (const line of text.split('\r\n')) {
    assert.ok(bytes(line).length <= 75, line);
    assert.ok(!/^[\udc00-\udfff]|[\ud800-\udbff]$/.test(line.trim()), '表情符號被切開了');
  }
  const back = parseICS(bytes(text), { tz: T });
  assert.deepEqual([back.events[0].title, back.events[0].description, back.events[0].checklist, back.name], [long, long + '\n' + 'a'.repeat(300), [{ title: long, completed: true }], long]);
});

test('重複、改期、取消、額外加的一次', () => {
  const text = toICS([ev({ recurrence: { freq: 'weekly', interval: 1, byWeekday: [4], until: '2027-02-28' }, exceptionDates: ['2026-12-31'], overrides: { '2027-01-07': { startAt: at('18:00', '2027-01-08'), endAt: at('19:00', '2027-01-08'), title: '會議（改）' }, '2027-01-14': { status: 'cancelled' }, '2026-12-31': { title: '已經取消的' }, '2027-01-09': { title: '對不到任何一次' } }, extraDates: ['2027-01-02'] })], { now: NOW });
  assert.deepEqual([pick(text, 'RRULE'), pick(text, 'EXDATE'), pick(text, 'RDATE'), pick(text, 'RECURRENCE-ID')], [['RRULE:FREQ=WEEKLY;BYDAY=TH;UNTIL=20270228T155959Z'], ['EXDATE;TZID=Asia/Taipei:20261231T150000', 'EXDATE;TZID=Asia/Taipei:20270114T150000'], ['RDATE;TZID=Asia/Taipei:20270102T150000'], ['RECURRENCE-ID;TZID=Asia/Taipei:20270107T150000']]);
  assert.equal(text.match(/BEGIN:VEVENT/g).length, 2);
  assert.deepEqual(pick(toICS([ev({ extraDates: ['2026-12-26'] })]), 'RDATE'), ['RDATE;TZID=Asia/Taipei:20261224T150000', 'RDATE;TZID=Asia/Taipei:20261226T150000'], '沒有規則、只有加場時，第一次也要列進去');
  // 週一建立的「每週三」：標準規定 DTSTART 就是第一次，所以要先挪到週三
  const shifted = toICS([ev({ startAt: at('15:00', '2026-12-21'), endAt: at('16:00', '2026-12-21'), recurrence: { freq: 'weekly', interval: 1, byWeekday: [3] } })]);
  assert.deepEqual(pick(block(shifted, 'VEVENT').join('\r\n'), 'DTSTART'), ['DTSTART;TZID=Asia/Taipei:20261223T150000']);
  assert.deepEqual(expandAll(parseICS(shifted, { tz: T }).events, { from: '2026-12-20', to: '2026-12-31' }).map((o) => o.date), ['2026-12-23', '2026-12-30']);
});

test('農曆每年：寫成一次一次的日期給別家看，自己再匯入還是農曆', () => {
  const birthday = ev({ title: '阿嬤生日', startAt: '2026-04-18', endAt: '2026-04-18', allDay: true, busy: 'free', recurrence: { freq: 'lunar-yearly', interval: 1, lunar: { month: 3, day: 2, leap: false } } }), text = toICS([birthday], { now: NOW });
  assert.deepEqual([pick(text, 'RRULE').length, pick(text, 'RDATE').slice(0, 3), pick(text, 'RDATE').length], [0, ['RDATE;VALUE=DATE:20260418', 'RDATE;VALUE=DATE:20270408', 'RDATE;VALUE=DATE:20280327'], 31], '第一次也要列進去，有些程式只看清單');
  const [own] = parseICS(text, { tz: T }).events;
  assert.deepEqual([own.recurrence, own.extraDates], [birthday.recurrence, []]);
  const [other] = parseICS(text.replace(/X-CHIZU-DATA[^]*?\r\n(?! )/, ''), { tz: T }).events, dates = (e) => expand(e, { from: '2026-01-01', to: '2055-12-31' }).map((o) => o.date);
  assert.deepEqual(dates(other), dates(birthday));
});

test('標準不准的「每週」搭配「幾號」改成逐次列出', () => {
  const e = ev({ startAt: at('10:00', '2026-04-01'), endAt: at('11:00', '2026-04-01'), recurrence: { freq: 'weekly', interval: 2, byWeekday: [3], byMonthDay: [1, 15], count: 5 } }), text = toICS([e], { now: NOW });
  assert.deepEqual([pick(text, 'RRULE').length, pick(text, 'RDATE').length], [0, 5]);
  assert.deepEqual(parseICS(text, { tz: T }).events[0].recurrence, e.recurrence);
});

test('時區：夏令時間、秋天重複的那一小時、UTC、固定時差', () => {
  const NY = 'America/New_York', e = (startAt, endAt, more) => ev({ startAt, endAt, timezone: NY, ...more });
  const series = toICS([e('2026-10-01T09:00:00-04:00', '2026-10-01T10:00:00-04:00', { recurrence: { freq: 'daily', interval: 1 } })], { tz: T });
  assert.deepEqual(block(series, 'VTIMEZONE').filter((l) => /RRULE|TZID:/.test(l)), ['TZID:America/New_York', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU']);
  const second = toICS([e('2026-11-01T01:30:00-05:00', '2026-11-01T02:30:00-05:00')]);
  assert.deepEqual(pick(block(second, 'VEVENT').join('\r\n'), 'DTSTART'), ['DTSTART:20261101T063000Z'], '第二個一點半只能用 UTC 寫，不然會差一小時');
  assert.equal(toMs(parseICS(second, { tz: T }).events[0].startAt), Date.UTC(2026, 10, 1, 6, 30));
  // 重複的 UTC 日程不寫成 Z：有些行事曆會先換時區才算星期幾
  const utc = toICS([ev({ startAt: '2026-12-21T20:00:00+00:00', endAt: '2026-12-21T21:00:00+00:00', timezone: 'UTC', recurrence: { freq: 'weekly', interval: 1, byWeekday: [1] } })], { tz: T });
  assert.deepEqual(pick(block(utc, 'VEVENT').join('\r\n'), 'DTSTART'), ['DTSTART;TZID=Etc/UTC:20261221T200000']);
  const fixed = toICS([ev({ startAt: '2026-12-21T20:00:00+05:30', endAt: '2026-12-21T21:00:00+05:30', timezone: '+05:30' })], { tz: T });
  assert.deepEqual(pick(fixed, 'TZID'), ['TZID:GMT+0530']);
  for (const [text, tz] of [[series, NY], [second, NY], [utc, 'UTC'], [fixed, '+05:30']]) assert.equal(parseICS(text, { tz: T }).events[0].timezone, tz);
});

// 自己寫的 VTIMEZONE 讀法（和引擎的匯入程式無關）：把每一段展開成換時差的時刻，照標準取「最近一次」的時差
function readZone(lines, lastYear) {
  const stamp = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13)), offset = (s) => (s[0] === '-' ? -1 : 1) * (+s.slice(1, 3) * 60 + +s.slice(3, 5)), list = [];
  let cur = null;
  for (const line of lines) {
    const [name, value] = [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)];
    if (name === 'BEGIN' && value !== 'VTIMEZONE') cur = {}; else if (name === 'END' && value !== 'VTIMEZONE') { list.push(cur); cur = null; } else if (cur) cur[name] = value;
  }
  return list.flatMap((o) => {
    const start = stamp(o.DTSTART), out = [start], rule = Object.fromEntries((o.RRULE ?? '').split(';').map((p) => p.split('='))), from = offset(o.TZOFFSETFROM) * 60000, until = rule.UNTIL ? stamp(rule.UNTIL) : Infinity;
    if (o.RRULE) for (let y = +o.DTSTART.slice(0, 4) + 1; y <= lastYear; y++) {
      const n = parseInt(rule.BYDAY, 10), weekday = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].indexOf(rule.BYDAY.slice(-2)), days = [], m = +rule.BYMONTH - 1;
      for (let d = new Date(Date.UTC(y, m, 1)); d.getUTCMonth() === m; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() === weekday) days.push(+d);
      const t = days.at(n > 0 ? n - 1 : n) + start % 86400000;
      if (t - from <= until) out.push(t);
    }
    return out.map((t) => ({ at: t - from, to: offset(o.TZOFFSETTO) }));
  }).sort((a, b) => a.at - b.at);
}

test('VTIMEZONE：每一個時區 2015～2030 年都和 Intl 一致', () => {
  let checked = 0;
  for (const tz of Intl.supportedValuesOf('timeZone')) {
    const list = readZone(zoneLines(tz, 2015, 2030), 2030), format = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' });
    for (let t = Date.UTC(2015, 0, 3); t < Date.UTC(2030, 11, 28); t += 9.3 * 86400000) {
      const m = /GMT(?:([+-])(\d+):(\d+))?/.exec(format.format(t)), want = m[1] ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0;
      assert.equal(list.findLast((x) => x.at <= t)?.to, want, `${tz} ${new Date(t).toISOString()}`);
      checked++;
    }
  }
  assert.ok(checked > 200000, String(checked));
});

test('全天、提醒、追問、待辦', () => {
  const trip = toICS([ev({ startAt: '2026-12-25', endAt: '2026-12-27', allDay: true, busy: 'busy', reminders: [{ offsetMinutes: 0 }, { offsetMinutes: 1440 }] })]);
  assert.deepEqual([pick(trip, 'DTSTART')[0], pick(trip, 'DTEND')[0], pick(trip, 'TRIGGER')], ['DTSTART;VALUE=DATE:20261225', 'DTEND;VALUE=DATE:20261228', ['TRIGGER:PT540M', 'TRIGGER:-PT900M']], '結束日是隔天；提醒從早上九點算');
  const chase = toICS([ev({ reminders: [], followUp: { enabled: true, intervalMinutes: 15, maxAttempts: 4 } })]);
  assert.deepEqual(block(chase, 'VALARM').slice(3, 6), ['TRIGGER:PT0M', 'REPEAT:4', 'DURATION:PT15M']);
  const [parent, child] = [{ kind: 'task', id: 'p', title: '搬家', due: '2026-12-31', status: 'doing' }, { kind: 'task', id: 'c', title: '打包', due: '2026-12-28', dueTime: '18:00', status: 'done', doneAt: at('12:00', '2026-12-28'), parentId: 'p', repeat: { freq: 'weekly', interval: 1 }, reminders: [{ offsetMinutes: 60 }] }], text = toICS([parent, child], { tz: T });
  for (const line of ['DUE;VALUE=DATE:20261231', 'STATUS:IN-PROCESS', 'DTSTART;TZID=Asia/Taipei:20261228T180000', 'DUE;TZID=Asia/Taipei:20261228T180000', 'RRULE:FREQ=WEEKLY', 'STATUS:COMPLETED', 'COMPLETED:20261228T040000Z', 'RELATED-TO:p@chizu', 'TRIGGER;RELATED=END:-PT60M']) assert.ok(unfolded(text).includes(line), line);
});

const FULL = ev({
  title: '日文課；第一週, 帶課本', description: '第一行\n第二行\\n不是換行 <b>也不是粗體</b>', category: 'study', priority: 'critical', status: 'started', flexibility: 'flexible', busy: 'tentative', location: '樓上\n第二間', url: 'https://example.com/a?b=1,2;3', tags: ['N2', '學校'], color: '#E57373', icon: 'book', cover: null,
  startAt: at('16:00', '2026-12-23'), endAt: at('17:00', '2026-12-23'), recurrence: { freq: 'weekly', interval: 1, byWeekday: [3], until: '2027-06-30', count: null }, exceptionDates: ['2026-12-30'], overrides: { '2027-01-06': { startAt: at('18:00', '2027-01-07'), endAt: at('19:00', '2027-01-07'), title: '日文課（改到週四）', checklist: [{ title: 'x', completed: false }] }, '2027-01-13': { status: 'cancelled' } }, extraDates: ['2027-01-01'],
  participants: [{ name: '小美' }, { name: '王小明', email: 'ming@example.com', role: 'organizer' }], reminders: [{ offsetMinutes: 30, channel: 'notification' }, { offsetMinutes: 1440, channel: 'email' }], followUp: { enabled: true, intervalMinutes: 10, maxAttempts: 5 }, checklist: [{ title: '課本', completed: false }], attachments: [{ name: '講義.pdf', url: 'https://example.com/h.pdf', mime: 'application/pdf' }],
  links: [{ to: 'note_1', rel: '相關' }], pinned: true, locked: true, calendarId: 'cal_1', constraints: { notBefore: '09:00' }, dependsOn: ['e0'], props: { 老師: '田中', 分數: 3 }, createdAt: at('09:00', '2026-12-01'), updatedAt: at('09:00', '2026-12-20'), version: 4
});
const SKIP = new Set(['id', 'version']);
const sameItem = (want, got, why) => { for (const k of Object.keys(want)) if (!SKIP.has(k)) assert.deepEqual(got?.[k], want[k], `${why} ${k}`); };

test('匯出再匯入，每個欄位都不變；別的行事曆改過以後以改過的為準', () => {
  const text = toICS([FULL], { now: NOW }), back = parseICS(bytes(text), { tz: 'America/New_York' });
  assert.deepEqual(back.warnings, []);
  sameItem(FULL, back.events[0], '換一個時區的使用者匯入');
  assert.equal(uidOf(back.events[0]), uidOf(FULL), '用 uid 就認得出是同一筆');
  assert.equal(uidOf(parseICS(toICS(back.events), { tz: T }).events[0]), uidOf(FULL), '再匯出一次代號還是一樣');
  const edited = parseICS(text.replace('SUMMARY:日文課；第一週\\, 帶課本', 'SUMMARY:在別的 App 改了標題').replace('TRIGGER:-PT30M', 'TRIGGER:-PT5M'), { tz: T }).events[0];
  assert.equal(edited.title, '在別的 App 改了標題');
  assert.ok(edited.reminders.some((r) => r.offsetMinutes === 5));
  assert.deepEqual([edited.checklist, edited.color, edited.props], [FULL.checklist, FULL.color, FULL.props], '只有我們有的欄位還在');
});

test('別人給的檔案不能偷塞危險的欄位', () => {
  const data = (obj) => parseICS(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:x\r\nSUMMARY:a\r\nDTSTART:20261224T150000\r\nX-CHIZU-DATA:${JSON.stringify(obj).replace(/([,;\\])/g, '\\$1')}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`, { tz: T }).events[0];
  const e = data({ id: 'task_1', kind: 'note', visibility: 'public', archived: true, checklist: '不是陣列', pinned: 'yes', color: '#fff', links: [1], startAt: '2020-01-01', ['__proto__']: { bad: 1 }, order: 'x' });
  assert.deepEqual([e.id, e.kind, e.visibility, e.archived, e.checklist, e.pinned, e.color, e.links, e.startAt, e.bad], [undefined, 'event', undefined, undefined, [], undefined, '#fff', undefined, at('15:00'), undefined]);
  assert.equal({}.bad, undefined);
});

test('給別人的檔（share）不帶提醒、參加的人、標籤、附件與自己的欄位', () => {
  const text = toICS([FULL], { now: NOW, share: true, name: '日文課' });
  for (const word of ['VALARM', 'ATTENDEE', 'ORGANIZER', '小美', 'ming@', 'X-CHIZU', 'CATEGORIES', 'N2', '講義', 'ATTACH', '田中', 'note_1', '課本"']) assert.ok(!unfolded(text).join('\n').includes(word), word);
  assert.equal(parseICS(text, { tz: T }).events[0].title, FULL.title);
});

test('隨機的日程與待辦：匯出再匯入完全相同；拿掉自己的欄位後，每一次的時間還是一樣', () => {
  const r = random(7), words = ['會議', '交報告', '跑步, 5 公里', '看牙醫；記得帶健保卡', 'C:\\temp\\n', '\u{1F382} 生日', ' 前後有空格 ', '"引號"', 'a:b=c', 'é ü ñ'], zones = [T, 'America/New_York', 'Europe/London', 'Australia/Lord_Howe', 'Africa/Casablanca', 'UTC', '-03:30'], items = [];
  const rule = (weekday) => ({ interval: r.int(1, 3), ...r.pick([{ freq: 'daily' }, { freq: 'weekly', byWeekday: r.some([1, 2, 3, 4, 5, 6, 7], 3).sort() }, { freq: 'weekly' }, { freq: 'monthly', byMonthDay: r.some([1, 15, 28, 31, -1], 2).sort((a, b) => a - b) }, { freq: 'monthly', byWeekday: [weekday], bySetPos: [r.pick([1, 2, -1])] }, { freq: 'yearly' }, { freq: 'lunar-yearly', interval: 1, lunar: { month: r.int(1, 12), day: r.int(1, 30), leap: false } }]), ...r.pick([{}, { count: r.int(2, 30) }, { until: addDays('2026-06-01', r.int(100, 900)) }]) });
  while (items.length < 350) {
    const i = items.length, allDay = r.chance(0.25), timezone = allDay ? T : r.pick(zones), day = addDays('2026-01-01', r.int(0, 700)), clock = `${String(r.int(0, 23)).padStart(2, '0')}:${r.pick(['00', '15', '30', '45'])}`;
    if (r.chance(0.2)) { const due = r.chance(0.8) ? day : null; items.push({ kind: 'task', id: 't' + i, title: r.pick(words).trim(), due, dueTime: due && r.chance(0.5) ? clock : null, start: due && r.chance(0.3) ? addDays(day, -3) : null, status: r.pick(['todo', 'doing', 'cancelled']), priority: r.pick(['low', 'normal', 'high', 'critical']), important: r.chance(0.5), estimateMinutes: r.pick([null, 30, 90]), checklist: [], reminders: due && r.chance(0.5) ? [{ offsetMinutes: r.pick([0, 10, 1440]), channel: 'notification' }] : [], repeat: due && r.chance(0.3) ? { freq: 'weekly', interval: 2 } : null, projectId: r.pick([null, 'p1']), energy: r.pick(['low', 'high']) }); continue; }
    const startAt = allDay ? day : zonedToISO(day, clock, timezone), endAt = allDay ? addDays(day, r.int(0, 4)) : toISO(toMs(startAt) + r.int(0, 30) * 900000, timezone);
    let e = { kind: 'event', id: 'e' + i, title: r.pick(words).trim(), description: r.pick(['', '兩行\n說明', 'https://example.com']), startAt, endAt, allDay, timezone, category: r.pick(['study', 'work', 'life', 'create', 'fun', 'other']), priority: r.pick(['low', 'normal', 'high', 'critical']), status: r.pick(['scheduled', 'scheduled', 'done', 'cancelled']), flexibility: r.pick(['fixed', 'flexible', 'tentative']), busy: r.pick(['busy', 'free', 'tentative']), tags: r.some(['A', 'b,c', '生活'], r.int(0, 2)), location: r.pick([null, '台北, 101']), recurrence: r.chance(0.6) ? rule(r.int(1, 7)) : null, exceptionDates: [], overrides: {}, extraDates: [], reminders: r.some([0, 10, 30, 1440], r.int(0, 3)).map((offsetMinutes) => ({ offsetMinutes, channel: 'notification' })), followUp: { enabled: r.chance(0.2), intervalMinutes: 10, maxAttempts: 3 }, checklist: r.chance(0.3) ? [{ title: '一', completed: true }] : [] };
    if (e.recurrence) {
      e = alignStart(e);
      const list = e ? expand(e, { from: '2026-01-01', to: '2028-12-31', limit: 30 }) : [];
      if (list.length < 4) continue;
      e.exceptionDates = r.some(list.slice(1), r.int(0, 2)).map((o) => o.originalDate).sort();
      const o = r.pick(list.slice(1));
      if (r.chance(0.5) && !e.exceptionDates.includes(o.originalDate)) e.overrides = { [o.originalDate]: r.pick([{ title: '改名' }, { status: 'done' }, allDay ? { startAt: addDays(o.startAt, 1), endAt: addDays(o.endAt, 1) } : { startAt: toISO(toMs(o.startAt) + 5400000, timezone), endAt: toISO(toMs(o.endAt) + 5400000, timezone) }]) };
    }
    items.push(e);
  }
  const text = toICS(items, { tz: T, now: NOW }), back = parseICS(bytes(text), { tz: T }), found = new Map([...back.events, ...back.tasks].map((x) => [x.uid, x]));
  assert.deepEqual([back.warnings, back.events.length + back.tasks.length], [[], 350]);
  for (const x of items) sameItem(x, found.get(uidOf(x)), x.id);
  for (const line of text.split('\r\n')) assert.ok(bytes(line).length <= 75);
  const plain = parseICS(text.replace(/X-CHIZU-DATA[^]*?\r\n(?! )/g, ''), { tz: T }), brief = (list) => expandAll(list.filter((e) => e.status !== 'cancelled'), { from: '2026-01-01', to: '2028-06-30', tz: T }).filter((o) => o.event.status !== 'cancelled').map((o) => `${toMs(o.startAt, T)} ${toMs(o.endAt, T)} ${o.allDay} ${o.event.title}`).sort();
  assert.deepEqual(brief(plain.events), brief(items.filter((x) => x.kind === 'event')));
  assert.ok(brief(plain.events).length > 5000);
});

test('單獨匯出某一次、略過刪掉的、奇怪的輸入', () => {
  const weekly = ev({ recurrence: { freq: 'weekly', interval: 1 } }), [, second] = expand(weekly, { from: '2026-12-01', to: '2027-01-31' }), text = toICS([second]);
  assert.deepEqual([pick(text, 'UID'), pick(text, 'RRULE'), pick(block(text, 'VEVENT').join('\r\n'), 'DTSTART')], [['UID:e1@chizu#2026-12-31'], [], ['DTSTART;TZID=Asia/Taipei:20261231T150000']]);
  assert.equal(toICS([ev({ deletedAt: NOW }), ev({ startAt: null }), ev({ startAt: '亂寫' }), null]).includes('VEVENT'), false);
  for (const x of [null, undefined, [], [{}], [ev({ title: undefined, endAt: null, timezone: '不存在', recurrence: { freq: '亂寫' }, reminders: [null, {}], participants: [null], overrides: { x: null }, exceptionDates: ['x'], attachments: [null] })], [{ kind: 'task' }], ev({ recurrence: { freq: 'weekly', byWeekday: [3], until: '2020-01-01' } })]) { const out = toICS(x); assert.ok(out.startsWith('BEGIN:VCALENDAR\r\n') && out.endsWith('END:VCALENDAR\r\n')); parseICS(out); }
});

test('大檔案夠快', () => {
  const list = Array.from({ length: 3000 }, (_, i) => ev({ id: 'x' + i, title: '日程 ' + i, startAt: toISO(toMs(at('08:00', '2026-01-01')) + i * 5400000, T), endAt: toISO(toMs(at('08:00', '2026-01-01')) + i * 5400000 + 3600000, T), recurrence: i % 5 ? null : { freq: 'weekly', interval: 1, count: 10 }, reminders: [{ offsetMinutes: 10, channel: 'notification' }], description: '說明文字'.repeat(10) }));
  let t = performance.now();
  const text = toICS(list), write = performance.now() - t;
  t = performance.now();
  const back = parseICS(bytes(text), { tz: T }), readTime = performance.now() - t;
  assert.equal(back.events.length, 3000);
  assert.ok(write < 4000 && readTime < 3000, `寫 ${write.toFixed(0)} 毫秒，讀 ${readTime.toFixed(0)} 毫秒`);
});
