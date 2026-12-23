// 匯入行事曆檔：照 RFC 5545 與 Google、Apple、Outlook 實際匯出的寫法手寫樣本；壞掉的檔不能丟例外。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseICS } from '../../chizu/cal/ics.mjs';
import { expandAll, describe } from '../../chizu/cal/recur.mjs';

const T = { tz: 'Asia/Taipei' }, bytes = (s) => new TextEncoder().encode(s);
const crlf = (s) => s.trim().split('\n').join('\r\n') + '\r\n';
const cal = (body, head = '') => crlf(`BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//test//test//EN\n${head ? head.trim() + '\n' : ''}${body.trim()}\nEND:VCALENDAR`);
const vevent = (lines) => `BEGIN:VEVENT\nUID:e1\nSUMMARY:測試\n${lines.trim()}\nEND:VEVENT`;
const read = (body, head) => parseICS(cal(body, head), T);
const one = (lines, head) => { const r = read(vevent(lines), head); assert.equal(r.events.length, 1, r.warnings.join()); return r.events[0]; };
const times = (events, from, to) => expandAll(events, { from, to, tz: 'Asia/Taipei' }).map((o) => [o.startAt.slice(0, 16), o.event.title]);

const TAIPEI = `BEGIN:VTIMEZONE
TZID:Asia/Taipei
X-LIC-LOCATION:Asia/Taipei
BEGIN:STANDARD
TZOFFSETFROM:+0800
TZOFFSETTO:+0800
TZNAME:CST
DTSTART:19700101T000000
END:STANDARD
END:VTIMEZONE`;

const GOOGLE = crlf(`BEGIN:VCALENDAR
PRODID:-//Google Inc//Google Calendar 70.9054//EN
VERSION:2.0
CALSCALE:GREGORIAN
METHOD:PUBLISH
X-WR-CALNAME:我的行事曆
X-WR-TIMEZONE:Asia/Taipei
X-WR-CALDESC:上課與工作
${TAIPEI}
BEGIN:VEVENT
DTSTART;TZID=Asia/Taipei:20261223T160000
DTEND;TZID=Asia/Taipei:20261223T170000
RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20270630T155959Z;BYDAY=WE
EXDATE;TZID=Asia/Taipei:20261230T160000
DTSTAMP:20261223T022400Z
ORGANIZER;CN=王小明:mailto:ming@example.com
UID:abc123@google.com
ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=王小明
 ;X-NUM-GUESTS=0:mailto:ming@example.com
ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=OPT-PARTICIPANT;PARTSTAT=NEEDS-ACTION;CN="陳, 小
 美";X-NUM-GUESTS=0:mailto:mei@example.com
X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij
CREATED:00001231T000000Z
DESCRIPTION:<b>帶課本</b><br>第三課\\, 第四課<br><a href="https://example.com/a">講義</a>
LAST-MODIFIED:20261202T010203Z
LOCATION:台北市大安區
SEQUENCE:1
STATUS:CONFIRMED
SUMMARY:日文課
TRANSP:OPAQUE
BEGIN:VALARM
ACTION:DISPLAY
DESCRIPTION:This is an event reminder
TRIGGER:-P0DT0H30M0S
END:VALARM
BEGIN:VALARM
ACTION:EMAIL
SUMMARY:Alarm notification
TRIGGER:-P1D
END:VALARM
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=Asia/Taipei:20270107T180000
DTEND;TZID=Asia/Taipei:20270107T190000
DTSTAMP:20261223T022400Z
ORGANIZER;CN=王小明:mailto:ming@example.com
UID:abc123@google.com
ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=王小明
 ;X-NUM-GUESTS=0:mailto:ming@example.com
ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=OPT-PARTICIPANT;PARTSTAT=NEEDS-ACTION;CN="陳, 小
 美";X-NUM-GUESTS=0:mailto:mei@example.com
X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij
RECURRENCE-ID;TZID=Asia/Taipei:20270106T160000
DESCRIPTION:<b>帶課本</b><br>第三課\\, 第四課<br><a href="https://example.com/a">講義</a>
SUMMARY:日文課
LOCATION:台北市大安區
SEQUENCE:2
STATUS:CONFIRMED
TRANSP:OPAQUE
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-P0DT0H30M0S
END:VALARM
BEGIN:VALARM
ACTION:EMAIL
TRIGGER:-P1D
END:VALARM
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=Asia/Taipei:20270113T160000
DTEND;TZID=Asia/Taipei:20270113T170000
UID:abc123@google.com
RECURRENCE-ID;TZID=Asia/Taipei:20270113T160000
SUMMARY:日文課
STATUS:CANCELLED
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20261225
DTEND;VALUE=DATE:20261228
UID:trip@google.com
SUMMARY:花蓮旅行
TRANSP:OPAQUE
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-P0DT15H0M0S
END:VALARM
END:VEVENT
BEGIN:VEVENT
DTSTART:20261224T070000Z
DTEND:20261224T080000Z
UID:utc@google.com
SUMMARY:設計對稿
END:VEVENT
END:VCALENDAR`);

test('Google 匯出的檔：重複、取消的那次、改期、全天、提醒、參加的人', () => {
  const r = parseICS(GOOGLE, T), [lesson, trip, review] = r.events;
  assert.deepEqual([r.name, r.description, r.timezone, r.method, r.warnings, r.tasks], ['我的行事曆', '上課與工作', 'Asia/Taipei', 'PUBLISH', [], []]);
  assert.deepEqual([lesson.uid, lesson.id, lesson.kind, lesson.title, lesson.startAt, lesson.endAt, lesson.timezone, lesson.allDay], ['abc123@google.com', undefined, 'event', '日文課', '2026-12-23T16:00:00+08:00', '2026-12-23T17:00:00+08:00', 'Asia/Taipei', false]);
  assert.equal(describe(lesson.recurrence, lesson.startAt), '每週三，直到 2027 年 6 月 30 日');
  assert.deepEqual(lesson.exceptionDates, ['2026-12-30', '2027-01-13'], 'EXDATE 和「某一次取消」都算不去');
  assert.deepEqual(lesson.overrides, { '2027-01-06': { startAt: '2027-01-07T18:00:00+08:00', endAt: '2027-01-07T19:00:00+08:00' } }, '只留有改的欄位');
  assert.equal(lesson.description, '帶課本\n第三課, 第四課\n講義（https://example.com/a）');
  assert.deepEqual(lesson.participants, [{ name: '王小明', email: 'ming@example.com', role: 'organizer', reply: 'accepted' }, { name: '陳, 小美', email: 'mei@example.com', role: 'optional', reply: 'pending' }]);
  assert.deepEqual(lesson.reminders, [{ offsetMinutes: 30, channel: 'notification' }, { offsetMinutes: 1440, channel: 'notification' }]);
  assert.deepEqual([lesson.url, lesson.location, lesson.busy, lesson.flexibility, lesson.createdAt, lesson.updatedAt], ['https://meet.google.com/abc-defg-hij', '台北市大安區', 'busy', 'fixed', undefined, '2026-12-02T09:02:03+08:00'], '西元 0 年的建立時間要當成沒有');
  assert.deepEqual([trip.allDay, trip.startAt, trip.endAt, trip.busy, trip.reminders[0].offsetMinutes], [true, '2026-12-25', '2026-12-27', 'busy', 1440], '檔案裡的結束日是隔天；前一天早上九點的提醒');
  assert.deepEqual([review.startAt, review.endAt, review.timezone], ['2026-12-24T15:00:00+08:00', '2026-12-24T16:00:00+08:00', 'Asia/Taipei']);
  assert.deepEqual(times(r.events, '2026-12-21', '2027-01-21'), [['2026-12-23T16:00', '日文課'], ['2026-12-24T15:00', '設計對稿'], ['2026-12-25', '花蓮旅行'], ['2027-01-07T18:00', '日文課'], ['2027-01-20T16:00', '日文課']]);
});

test('Apple 匯出的檔：夏令時間、多行地點、生日、「不要提醒」、分組顏色、待辦', () => {
  const r = parseICS(crlf(`BEGIN:VCALENDAR
CALSCALE:GREGORIAN
PRODID:-//Apple Inc.//macOS 14.0//EN
VERSION:2.0
X-APPLE-CALENDAR-COLOR:#1BADF8FF
X-WR-CALNAME:家庭
BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
DTSTART:20070311T020000
TZNAME:EDT
TZOFFSETTO:-0400
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
DTSTART:20071104T020000
TZNAME:EST
TZOFFSETTO:-0500
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
CREATED:20261201T010203Z
DTEND;TZID=America/New_York:20270310T100000
DTSTAMP:20261201T010203Z
DTSTART;TZID=America/New_York:20270310T090000
LOCATION:Bryant Park\\nNew York\\, NY
RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20270601T035959Z;BYDAY=WE;WKST=SU
EXDATE;TZID=America/New_York:20270324T090000
SEQUENCE:1
SUMMARY:Coffee
TRANSP:OPAQUE
UID:AAAA-1
URL;VALUE=URI:https://example.com/coffee
X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-ADDRESS="New York, NY";X-APPLE-RADIUS=70;X-TITLE="Bryant Park":geo:40.75,-73.98
BEGIN:VALARM
ACTION:AUDIO
ATTACH;VALUE=URI:Chord
TRIGGER:-PT15M
END:VALARM
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20261225
DTEND;VALUE=DATE:20261226
RRULE:FREQ=YEARLY
SUMMARY:媽媽生日
TRANSP:TRANSPARENT
UID:AAAA-2
BEGIN:VALARM
ACTION:NONE
TRIGGER;VALUE=DATE-TIME:19760401T005545Z
END:VALARM
END:VEVENT
BEGIN:VTODO
UID:AAAA-3
SUMMARY:買牛奶
DUE;TZID=Asia/Taipei:20261224T183000
PRIORITY:1
STATUS:NEEDS-ACTION
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER;VALUE=DATE-TIME:20261224T100000Z
END:VALARM
END:VTODO
BEGIN:VTODO
UID:AAAA-4
SUMMARY:寄包裹
COMPLETED:20261220T030000Z
PERCENT-COMPLETE:100
STATUS:COMPLETED
END:VTODO
END:VCALENDAR`), T), [coffee, birthday] = r.events, [milk, parcel] = r.tasks;
  assert.deepEqual([r.name, r.color, r.warnings], ['家庭', '#1BADF8', []]);
  assert.deepEqual([coffee.timezone, coffee.startAt, coffee.location, coffee.url, coffee.reminders.length], ['America/New_York', '2027-03-10T09:00:00-05:00', 'Bryant Park\nNew York, NY', 'https://example.com/coffee', 1]);
  assert.equal(describe(coffee.recurrence, coffee.startAt), '隔週三，直到 2027 年 5 月 31 日', 'UNTIL 是 UTC，紐約那邊還是前一天');
  assert.deepEqual(expandAll([coffee], { from: '2027-03-01', to: '2027-04-30' }).map((o) => o.startAt), ['2027-03-10T09:00:00-05:00', '2027-04-07T09:00:00-04:00', '2027-04-21T09:00:00-04:00'], '換夏令時間以後還是當地早上九點');
  assert.deepEqual([birthday.allDay, birthday.startAt, birthday.endAt, birthday.busy, birthday.reminders, birthday.recurrence.freq], [true, '2026-12-25', '2026-12-25', 'free', [], 'yearly']);
  assert.deepEqual([milk.kind, milk.uid, milk.title, milk.due, milk.dueTime, milk.priority, milk.status, milk.reminders], ['task', 'AAAA-3', '買牛奶', '2026-12-24', '18:30', 'high', 'todo', [{ offsetMinutes: 30, channel: 'notification' }]]);
  assert.deepEqual([parcel.status, parcel.doneAt, parcel.due], ['done', '2026-12-20T11:00:00+08:00', null]);
});

test('Outlook 匯出的檔：Windows 時區名稱、忙碌狀態、會議室、只有 HTML 的說明、全天旗標', () => {
  const r = parseICS(crlf(`BEGIN:VCALENDAR
PRODID:-//Microsoft Corporation//Outlook 16.0 MIMEDIR//EN
VERSION:2.0
METHOD:PUBLISH
X-MS-OLK-FORCEINSPECTOROPEN:TRUE
BEGIN:VTIMEZONE
TZID:Taipei Standard Time
BEGIN:STANDARD
DTSTART:16010101T000000
TZOFFSETFROM:+0800
TZOFFSETTO:+0800
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
ATTENDEE;CN="Lin, Amy";RSVP=TRUE;PARTSTAT=TENTATIVE:mailto:amy@example.com
ATTENDEE;CN=3F 會議室;CUTYPE=ROOM;ROLE=NON-PARTICIPANT:mailto:room3f@example.com
CLASS:PUBLIC
DTEND;TZID="Taipei Standard Time":20261224T160000
DTSTAMP:20261201T010203Z
DTSTART;TZID="Taipei Standard Time":20261224T150000
ORGANIZER;CN="Chen Bob":MAILTO:bob@example.com
PRIORITY:1
RRULE:FREQ=WEEKLY;COUNT=5;BYDAY=TH
SUMMARY;LANGUAGE=zh-tw:週會
TRANSP:OPAQUE
UID:040000008200E00074C5B7101A82E008
X-ALT-DESC;FMTTYPE=text/html:<html><head><style>p{color:red}</style></head><body><p>議程</p><ul><li>開場</li></ul></body></html>
X-MICROSOFT-CDO-BUSYSTATUS:TENTATIVE
X-MICROSOFT-CDO-IMPORTANCE:2
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=Taipei Standard Time:20261226T000000
DTEND;TZID=Taipei Standard Time:20261228T000000
SUMMARY:花蓮
UID:ex-2
X-MICROSOFT-CDO-ALLDAYEVENT:TRUE
X-MICROSOFT-CDO-BUSYSTATUS:OOF
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID="(UTC-05:00) Eastern Time (US & Canada)":20270701T090000
DTEND;TZID="(UTC-05:00) Eastern Time (US & Canada)":20270701T100000
SUMMARY:東岸
UID:ex-3
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=(UTC+08:00) Taipei:20270701T090000
DTEND;TZID=(UTC+08:00) Taipei:20270701T100000
SUMMARY:時區沒加引號
UID:ex-4
END:VEVENT
END:VCALENDAR`), T), [weekly, trip, east, bare] = r.events;
  assert.deepEqual(r.warnings, []);
  assert.deepEqual([weekly.timezone, weekly.startAt, weekly.busy, weekly.flexibility, weekly.priority, weekly.location], ['Asia/Taipei', '2026-12-24T15:00:00+08:00', 'tentative', 'tentative', 'high', '3F 會議室']);
  assert.match(weekly.description, /^議程\n.*開場$/);
  assert.deepEqual(weekly.participants, [{ name: 'Chen Bob', email: 'bob@example.com', role: 'organizer' }, { name: 'Lin, Amy', email: 'amy@example.com', reply: 'tentative' }]);
  assert.deepEqual([trip.allDay, trip.startAt, trip.endAt, trip.busy], [true, '2026-12-26', '2026-12-27', 'busy']);
  assert.deepEqual([east.timezone, east.startAt], ['America/New_York', '2027-07-01T09:00:00-04:00'], '名稱寫 UTC-05:00，七月還是夏令時間');
  assert.deepEqual([bare.timezone, bare.startAt], ['Asia/Taipei', '2027-07-01T09:00:00+08:00']);
});

test('時區：自訂規則、看不懂的、沒寫時區的浮動時間、整份行事曆的時區', () => {
  const rules = (tzid) => `BEGIN:VTIMEZONE
TZID:${tzid}
BEGIN:STANDARD
DTSTART:19701025T030000
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:19700329T020000
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
END:DAYLIGHT
END:VTIMEZONE`;
  const custom = read(`${rules('Customized Time Zone 1')}\n${vevent('DTSTART;TZID=Customized Time Zone 1:20270701T090000\nDURATION:PT1H30M')}`);
  assert.deepEqual([custom.events[0].timezone, custom.events[0].startAt, custom.events[0].endAt, custom.warnings], ['Europe/Berlin', '2027-07-01T09:00:00+02:00', '2027-07-01T10:30:00+02:00', []], '照規則找到一樣的地區');
  const lost = read(vevent('DTSTART;TZID=Nowhere/Land:20270701T090000'));
  assert.deepEqual([lost.events[0].startAt, lost.warnings], ['2027-07-01T09:00:00+08:00', ['看不懂時區「Nowhere/Land」，先當成台北時間']]);
  for (const [tzid, tz] of [['Tokyo Standard Time', 'Asia/Tokyo'], ['/freeassociation.sourceforge.net/Asia/Taipei', 'Asia/Taipei'], ['/mozilla.org/20050126_1/Europe/Berlin', 'Europe/Berlin'], ['asia/taipei', 'Asia/Taipei'], ['UTC', 'UTC'], ['Etc/UTC', 'UTC'], ['GMT+0530', '+05:30'], ['UTC+08:00', '+08:00']]) assert.equal(one(`DTSTART;TZID=${tzid}:20270701T090000`).timezone, tz, tzid);
  assert.equal(one('DTSTART:20270701T090000').startAt, '2027-07-01T09:00:00+08:00', '浮動時間就是使用者自己的時間');
  assert.equal(one('DTSTART:20270701T090000', 'X-WR-TIMEZONE:Asia/Tokyo').startAt, '2027-07-01T09:00:00+09:00', '檔案有寫時區就照檔案的');
  assert.equal(one('DTSTART:20270701T090000Z', 'X-WR-TIMEZONE:UTC').startAt, '2027-07-01T17:00:00+08:00', '有些服務一律寫 UTC，那不是使用者看的時區');
});

test('用 UTC 寫的重複日程換回當地時區，星期跟著換；換了會差一小時的不換', () => {
  const weekly = one('DTSTART:20261221T200000Z\nDTEND:20261221T210000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=3\nEXDATE:20261228T200000Z');
  assert.deepEqual([weekly.timezone, weekly.startAt, describe(weekly.recurrence, weekly.startAt), weekly.exceptionDates], ['Asia/Taipei', '2026-12-22T04:00:00+08:00', '每週二，共 3 次', ['2026-12-29']]);
  const ny = parseICS(cal(vevent('DTSTART:20270301T140000Z\nDTEND:20270301T150000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO')), { tz: 'America/New_York' }).events[0];
  assert.equal(ny.timezone, 'UTC', '紐約三月換時間，硬換過去會差一小時');
  assert.deepEqual(expandAll([ny], { from: '2027-03-08', to: '2027-03-16', tz: 'UTC' }).map((o) => o.startAt), ['2027-03-08T14:00:00+00:00', '2027-03-15T14:00:00+00:00']);
});

test('折行、跳脫、編碼：中文被切在中間、CR 或 LF 換行、BOM、Big5、quoted-printable', () => {
  const text = cal(vevent('DTSTART:20261224T150000\nDESCRIPTION:一、a\\, b\\; c\\\\d\\n二、第二行\\N三、\\"引號\\"'));
  assert.equal(parseICS(text, T).events[0].description, '一、a, b; c\\d\n二、第二行\n三、"引號"');
  const raw = bytes(cal(vevent('DTSTART:20261224T150000\nLOCATION:台北市大安區和平東路')));
  const at = raw.findIndex((b, i) => raw[i] === 0xe5 && raw[i + 3] === 0xe5), folded = new Uint8Array([...raw.slice(0, at + 1), 13, 10, 32, ...raw.slice(at + 1)]);
  assert.ok(at > 0);
  assert.equal(parseICS(folded, T).events[0].location, '台北市大安區和平東路', '標準按位元組折行，會把一個字切成兩半');
  assert.equal(parseICS(folded.buffer, T).events[0].location, '台北市大安區和平東路');
  for (const [name, t] of [['LF', text.replace(/\r\n/g, '\n')], ['CR', text.replace(/\r\n/g, '\r')], ['BOM', '\ufeff' + text], ['前面有空行', '\r\n\r\n' + text], ['小寫', text.replace(/BEGIN:VEVENT/, 'begin:vevent').replace('SUMMARY', 'summary')], ['Tab 折行', text.replace('第二行', '第\r\n\t二行')]]) assert.equal(parseICS(t, T).events[0]?.description, '一、a, b; c\\d\n二、第二行\n三、"引號"', name);
  // 「會議」「台北」的 Big5 位元組
  const big5 = new Uint8Array([...bytes('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:b5\r\nDTSTART:20261224T150000\r\nSUMMARY:'), 0xb7, 0x7c, 0xc4, 0xb3, ...bytes('\r\nLOCATION:'), 0xa5, 0x78, 0xa5, 0x5f, ...bytes('\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n')]);
  assert.deepEqual([parseICS(big5, T).events[0].title, parseICS(big5, T).events[0].location], ['會議', '台北']);
  const old = parseICS(crlf(`BEGIN:VCALENDAR\nVERSION:1.0\nBEGIN:VEVENT\nUID:old\nDTSTART:20261224T070000Z\nDTEND:20261224T080000Z\nSUMMARY;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=E6=9C=83=E8=AD=B0\nDESCRIPTION;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=E7=AC=AC=E4=B8=80=E8=A1=8C=0D=0A=\n=E7=AC=AC=E4=BA=8C=E8=A1=8C\nEND:VEVENT\nEND:VCALENDAR`), T).events[0];
  assert.deepEqual([old.title, old.description, old.startAt], ['會議', '第一行\n第二行', '2026-12-24T15:00:00+08:00']);
});

test('重複日程的各種零件：額外的一次、對不上規則的開始日、只有期間的 RDATE、EXRULE', () => {
  const extra = one('DTSTART;TZID=Asia/Taipei:20261224T150000\nDTEND;TZID=Asia/Taipei:20261224T160000\nRRULE:FREQ=WEEKLY;COUNT=2\nRDATE;TZID=Asia/Taipei:20261226T150000,20261227T100000\nRDATE;VALUE=PERIOD;TZID=Asia/Taipei:20261228T150000/PT3H');
  assert.deepEqual([extra.extraDates, Object.keys(extra.overrides)], [['2026-12-26', '2026-12-27', '2026-12-28'], ['2026-12-27', '2026-12-28']]);
  assert.deepEqual(expandAll([extra], { from: '2026-12-01', to: '2027-01-31' }).map((o) => [o.startAt.slice(5, 16), o.endAt.slice(11, 16)]), [['12-24T15:00', '16:00'], ['12-26T15:00', '16:00'], ['12-27T10:00', '11:00'], ['12-28T15:00', '18:00'], ['12-31T15:00', '16:00']]);
  // 標準說開始那天一定算一次，而且算在次數裡
  const monday = one('DTSTART;VALUE=DATE:20261221\nRRULE:FREQ=WEEKLY;BYDAY=WE;COUNT=3');
  assert.deepEqual(times([monday], '2026-12-01', '2027-02-01').map((x) => x[0]), ['2026-12-21', '2026-12-23', '2026-12-30']);
  const skip = one('DTSTART;VALUE=DATE:20261201\nRRULE:FREQ=DAILY;COUNT=6\nEXRULE:FREQ=DAILY;INTERVAL=2;COUNT=3');
  assert.deepEqual(times([skip], '2026-12-01', '2027-02-01').map((x) => x[0]), ['2026-12-02', '2026-12-04', '2026-12-06']);
  const nth = one('DTSTART;VALUE=DATE:20261209\nRRULE:FREQ=MONTHLY;BYDAY=2WE');
  assert.equal(describe(nth.recurrence, nth.startAt), '每月第二個週三');
});

test('只有其中一次、這次與之後、改到規則外、同一個 UID 出現很多次', () => {
  const orphan = read(`BEGIN:VEVENT\nUID:x\nRECURRENCE-ID;TZID=Asia/Taipei:20261224T150000\nDTSTART;TZID=Asia/Taipei:20261224T160000\nSUMMARY:只邀我這次\nEND:VEVENT`).events;
  assert.deepEqual(orphan.map((e) => [e.uid, e.title, e.startAt, e.recurrence]), [['x#2026-12-24', '只邀我這次', '2026-12-24T16:00:00+08:00', null]]);
  const base = 'BEGIN:VEVENT\nUID:s\nSUMMARY:瑜珈\nDTSTART;TZID=Asia/Taipei:20261201T190000\nDTEND;TZID=Asia/Taipei:20261201T200000\nRRULE:FREQ=WEEKLY\nEND:VEVENT\n';
  const later = read(base + 'BEGIN:VEVENT\nUID:s\nSUMMARY:瑜珈（換時段）\nRECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Asia/Taipei:20261215T190000\nDTSTART;TZID=Asia/Taipei:20261215T203000\nDTEND;TZID=Asia/Taipei:20261215T213000\nEND:VEVENT').events;
  assert.deepEqual(times(later, '2026-12-01', '2026-12-29'), [['2026-12-01T19:00', '瑜珈'], ['2026-12-08T19:00', '瑜珈'], ['2026-12-15T20:30', '瑜珈（換時段）'], ['2026-12-22T20:30', '瑜珈（換時段）'], ['2026-12-29T20:30', '瑜珈（換時段）']]);
  const outside = read(base + 'BEGIN:VEVENT\nUID:s\nSUMMARY:加開\nRECURRENCE-ID;TZID=Asia/Taipei:20261210T190000\nDTSTART;TZID=Asia/Taipei:20261211T100000\nDTEND;TZID=Asia/Taipei:20261211T110000\nEND:VEVENT').events;
  assert.deepEqual(times(outside, '2026-12-08', '2026-12-15'), [['2026-12-08T19:00', '瑜珈'], ['2026-12-11T10:00', '加開'], ['2026-12-15T19:00', '瑜珈']], '規則改過，對不到原本那次的也不能不見');
  const versions = read(`${base}BEGIN:VEVENT\nUID:s\nSEQUENCE:3\nSUMMARY:瑜珈（新）\nDTSTART;TZID=Asia/Taipei:20261201T180000\nEND:VEVENT`).events;
  assert.deepEqual(versions.map((e) => e.title), ['瑜珈（新）'], '同一筆的新舊版本只留最新的');
  const sloppy = read('BEGIN:VEVENT\nUID:0\nSUMMARY:甲\nDTSTART:20261201T100000\nEND:VEVENT\nBEGIN:VEVENT\nUID:0\nSUMMARY:乙\nDTSTART:20261202T100000\nEND:VEVENT\nBEGIN:VEVENT\nSUMMARY:沒有代號\nDTSTART:20261203T100000\nEND:VEVENT').events;
  assert.deepEqual(sloppy.map((e) => [e.uid, e.title]), [['0', '甲'], ['0#2', '乙'], ['2026-12-03T10:00:00+08:00|沒有代號', '沒有代號']], '有些程式每筆都寫同一個代號');
});

test('提醒：各種時間寫法、重複響的變成追問、全天從早上九點算', () => {
  const alarm = (lines) => `BEGIN:VALARM\nACTION:DISPLAY\n${lines}\nEND:VALARM`, offsets = (when, ...list) => { const e = one(`${when}\n${list.map(alarm).join('\n')}`); return [e.reminders.map((r) => r.offsetMinutes), e.followUp.enabled && [e.followUp.intervalMinutes, e.followUp.maxAttempts]]; };
  const timed = 'DTSTART;TZID=Asia/Taipei:20261224T150000\nDTEND;TZID=Asia/Taipei:20261224T160000';
  assert.deepEqual(offsets(timed, 'TRIGGER:-PT30M', 'TRIGGER:-P1DT2H', 'TRIGGER:-P1W', 'TRIGGER:PT0S', 'TRIGGER:PT10M', 'TRIGGER;RELATED=END:-PT15M', 'TRIGGER;VALUE=DATE-TIME:20261224T060000Z', 'TRIGGER:-PT30M'), [[30, 1560, 10080, 0, -10, -45, 60], false]);
  assert.deepEqual(offsets(timed, 'TRIGGER:PT0S\nREPEAT:3\nDURATION:PT10M'), [[0], [10, 3]]);
  assert.deepEqual(offsets(timed, 'TRIGGER:-PT30M\nREPEAT:2\nDURATION:PT10M'), [[30, 20, 10], false], '開始前重複響的，拆成幾個提醒');
  assert.deepEqual(offsets(timed, 'TRIGGER:PT0S\nREPEAT:999\nDURATION:PT1M'), [[0], [1, 10]], '別家寫再多次也有上限');
  assert.deepEqual(offsets('DTSTART;VALUE=DATE:20261224', 'TRIGGER:PT9H', 'TRIGGER:-PT15H', 'TRIGGER:-P1D'), [[0, 1440, 1980], false], '當天九點、前一天九點、前一天零點');
  assert.deepEqual(offsets(timed, 'TRIGGER:亂寫', 'DESCRIPTION:沒有 TRIGGER'), [[], false]);
});

test('待辦：截止、開始、重複、母項、狀態', () => {
  const { tasks, events, warnings } = read(`BEGIN:VTODO
UID:p
SUMMARY:搬家
DTSTART;VALUE=DATE:20261220
DUE;VALUE=DATE:20261231
STATUS:IN-PROCESS
CATEGORIES:生活,大事
END:VTODO
BEGIN:VTODO
UID:c
SUMMARY:打包
RELATED-TO:p
DUE:20261228T100000Z
END:VTODO
BEGIN:VTODO
UID:r
SUMMARY:倒垃圾
DTSTART;TZID=Asia/Taipei:20261224T190000
DUE;TZID=Asia/Taipei:20261224T190000
RRULE:FREQ=WEEKLY;BYDAY=TH
END:VTODO
BEGIN:VTODO
UID:n
SUMMARY:哪天有空再做
END:VTODO
BEGIN:VJOURNAL
UID:j
SUMMARY:日記
END:VJOURNAL`);
  assert.deepEqual(events, []);
  assert.deepEqual(tasks.map((t) => [t.title, t.start, t.due, t.dueTime, t.status, t.parentUid, t.tags]), [['搬家', '2026-12-20', '2026-12-31', null, 'doing', undefined, ['大事']], ['打包', null, '2026-12-28', '18:00', 'todo', 'p', []], ['倒垃圾', null, '2026-12-24', '19:00', 'todo', undefined, []], ['哪天有空再做', null, null, null, 'todo', undefined, []]]);
  assert.deepEqual(tasks.map((t) => t.category), ['life', null, null, null]);
  assert.equal(describe(tasks[2].repeat, '2026-12-24'), '每週四');
  assert.deepEqual(warnings, ['檔案裡的1 則日誌沒有匯入']);
});

test('寫法特別的時間：沒有結束、只有長度、同一天的全天、倒過來的結束', () => {
  const span = (lines) => { const e = one(lines); return [e.startAt, e.endAt, e.allDay]; };
  assert.deepEqual(span('DTSTART:20261224T150000'), ['2026-12-24T15:00:00+08:00', '2026-12-24T15:00:00+08:00', false]);
  assert.deepEqual(span('DTSTART:20261224T150000\nDURATION:P1DT1H'), ['2026-12-24T15:00:00+08:00', '2026-12-25T16:00:00+08:00', false]);
  assert.deepEqual(span('DTSTART;VALUE=DATE:20261224'), ['2026-12-24', '2026-12-24', true]);
  assert.deepEqual(span('DTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261224'), ['2026-12-24', '2026-12-24', true]);
  assert.deepEqual(span('DTSTART;VALUE=DATE:20261224\nDURATION:P3D'), ['2026-12-24', '2026-12-26', true]);
  assert.deepEqual(span('DTSTART:20261224'), ['2026-12-24', '2026-12-24', true], '忘了寫 VALUE=DATE');
  const back = read(vevent('DTSTART:20261224T150000\nDTEND:20261224T140000'));
  assert.deepEqual([back.events[0].endAt, back.warnings], ['2026-12-24T15:00:00+08:00', ['「測試」的結束時間比開始早，先當成只有開始時間']]);
});

test('壞掉的檔：看得懂的都留下，看不懂的用白話說，不丟例外', () => {
  const r = parseICS(`BEGIN:VCALENDAR
BEGIN:VEVENT
UID:q1
SUMMARY:沒有結尾
DTSTART:20261224T150000
DESCRIPTION:第一行
Note: 記得帶傘
還有這行
BEGIN:VEVENT
UID:q2
SUMMARY:沒有時間
BEGIN:VEVENT
UID:q3
DTSTART:20261350T990000
SUMMARY:時間壞掉
END:VEVENT
BEGIN:VEVENT
UID:q4
DTSTART:20261224T150000
RRULE:FREQ=HOURLY
SUMMARY:每小時`, T);
  assert.deepEqual(r.events.map((e) => [e.title, e.description, e.recurrence]), [['沒有結尾', '第一行\nNote: 記得帶傘\n還有這行', null], ['每小時', '', null]]);
  assert.deepEqual(r.warnings, ['「沒有時間」沒有看得懂的開始時間，沒有匯入', '「時間壞掉」沒有看得懂的開始時間，沒有匯入', '「每小時」的重複方式讀不懂，只匯入第一次：不支援每小時、每分鐘這種重複（HOURLY）']);
  for (const x of ['', null, undefined, 42, {}, [], '<html><body>404</body></html>', '{"a":1}', new Uint8Array([0xff, 0xfe, 0, 1, 2]), new Uint8Array(0)]) assert.deepEqual([parseICS(x).events, parseICS(x).warnings], [[], ['這不是行事曆檔（找不到日程資料）']], String(x));
  assert.deepEqual(parseICS('BEGIN:VCALENDAR\nEND:VCALENDAR').warnings, ['這個檔案裡沒有日程']);
  const many = parseICS('BEGIN:VCALENDAR\n' + Array.from({ length: 80 }, (_, i) => `BEGIN:VEVENT\nSUMMARY:第 ${i} 筆\nEND:VEVENT\n`).join('') + 'END:VCALENDAR', T);
  assert.equal(many.warnings.length, 31, '問題太多時收起來，不要讓使用者看一整頁');
  assert.match(many.warnings[30], /^還有 \d+ 個類似的問題$/);
});

test('截斷、打亂、塞亂碼都不丟例外，而且回傳的形狀不變', () => {
  let seed = 20261223;
  const int = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }, raw = bytes(GOOGLE), lines = GOOGLE.split('\r\n');
  const ok = (input) => {
    const r = parseICS(input, T);
    assert.ok(Array.isArray(r.events) && Array.isArray(r.tasks) && Array.isArray(r.warnings));
    for (const e of r.events) { assert.ok(e.uid && typeof e.title === 'string' && Number.isFinite(Date.parse(e.startAt)) && Date.parse(e.endAt) >= Date.parse(e.startAt), JSON.stringify(e)); expandAll([e], { from: '2026-12-01', to: '2027-02-01' }); }
  };
  for (let i = 0; i < raw.length; i += 7) ok(raw.slice(0, i));
  for (let i = 0; i < 400; i++) ok(lines.filter(() => int(10)).join('\r\n'));
  for (let i = 0; i < 400; i++) { const a = [...lines]; for (let k = 0; k < 6; k++) { const x = int(a.length), y = int(a.length); [a[x], a[y]] = [a[y], a[x]]; } ok(a.join('\r\n')); }
  for (let i = 0; i < 400; i++) { const b = raw.slice(); for (let k = 0; k < 30; k++) b[int(b.length)] = int(256); ok(b); }
  for (let i = 0; i < 200; i++) ok(Uint8Array.from({ length: int(500) }, () => int(256)));
});
