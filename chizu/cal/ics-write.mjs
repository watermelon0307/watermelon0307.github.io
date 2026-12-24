// 寫行事曆檔（.ics）：Google、Apple、Outlook 都能匯入，自己再匯入時資料不變。
// 寫好的每一筆會先用匯入的程式讀回來核對，標準格式放不下的欄位另外記在 X-CHIZU-DATA（見 ics-extra.mjs）。
import { dayNum, dayStr, fromDay, addDays, isDate, toMin, pad2, asList } from './day.mjs';
import { zone, isTz, toMs, isoToZoned } from './tz.mjs';
import { toRRule, ruleDates, lastDate } from './rule.mjs';
import { expand, isAllDay, alignStart } from './recur.mjs';
import { ALL_DAY_AT, FOLLOW_UP } from './remind.mjs';
import { tzOf } from './busy.mjs';
import { parseComponents, escapeText, paramValue, fold } from './ics-text.mjs';
import { zoneId, zoneLines } from './ics-zones.mjs';
import { extrasFor } from './ics-extra.mjs';
import { readCalendar, CATEGORY_NAMES, PRODID } from './ics-read.mjs';
import { forOthers } from './share.mjs';

const LISTED_YEARS = 30; // 寫不成標準規則的重複，改成一次一次列出來：從現在起列三十年，不知道現在是哪年就列到 2100
// 多數行事曆不認得農曆；標準也不准「每週」搭配「幾號」，嚴格的程式會整筆拒收
const needsList = (rule) => rule?.freq === 'lunar-yearly' || (rule?.freq === 'weekly' && !!rule.byMonthDay?.length);

/** 用來辨認「是不是同一筆」的代號：別家匯入的沿用原本的，自己建立的用 id。匯入時拿它比對現有的日程就不會重複。 */
export const uidOf = (item) => item?.uid || (item?.id ? `${item.id}@chizu` : `${item?.startAt ?? item?.due ?? ''}|${item?.title ?? ''}`);

// ── 時間 ────────────────────────────────────────────────

const compact = (date) => date.replace(/-/g, '');
const clockText = (min, sec = 0) => 'T' + pad2(Math.floor(min / 60)) + pad2(min % 60) + pad2(sec);
const utcText = (ms) => { const { day, min, sec } = zone('UTC').local(ms); return compact(dayStr(day)) + clockText(min, sec) + 'Z'; };

// 記下用到哪些時區、涵蓋哪幾年，最後才知道要附哪些 VTIMEZONE
function useZone(ctx, tz, ...years) {
  const id = zoneId(tz), old = ctx.zones.get(id);
  ctx.zones.set(id, { tz, first: Math.min(old?.first ?? Infinity, ...years), last: Math.max(old?.last ?? -Infinity, ...years) });
  return id;
}

// series：重複日程一律寫「時區＋當地時間」，UTC 的也是。寫成 Z 時，有些行事曆會先換成使用者的時區才算星期幾，每週一就變成每週二
function timeLine(name, ms, tz, ctx, series = false) {
  const z = zone(tz), { day, min, sec } = z.local(ms);
  // 秋天重複的那一小時，只寫當地時間會被當成第一次；改寫 UTC 才不會差一小時
  if (!series && (z.name === 'UTC' || z.toMs(day, min) + sec * 1000 !== ms)) return `${name}:${utcText(ms)}`;
  return `${name};TZID=${paramValue(useZone(ctx, tz, fromDay(day).y))}:${compact(dayStr(day))}${clockText(min, sec)}`;
}
const dateLine = (name, date) => `${name};VALUE=DATE:${compact(date)}`;

// 某一天的「原本那次」開始時間：EXDATE、RDATE、RECURRENCE-ID 都要寫得和 RRULE 算出來的一模一樣，別家才對得上
function slotLine(name, date, event, ctx) {
  if (isAllDay(event)) return dateLine(name, date);
  const { min, sec } = zone(event.timezone).local(toMs(event.startAt, event.timezone));
  return `${name};TZID=${paramValue(useZone(ctx, event.timezone, +date.slice(0, 4)))}:${compact(date)}${clockText(min, sec)}`;
}

function spanLines(event, ctx, series) {
  if (isAllDay(event)) {
    const first = isoToZoned(event.startAt, event.timezone).date, last = isoToZoned(event.endAt, event.timezone)?.date ?? first;
    return [dateLine('DTSTART', first), dateLine('DTEND', addDays(last > first ? last : first, 1))]; // 標準的結束日是「隔天」
  }
  const start = toMs(event.startAt, event.timezone), end = toMs(event.endAt, event.timezone);
  // 只有開始時間的不寫 DTEND：標準規定結束一定要晚於開始
  return [timeLine('DTSTART', start, event.timezone, ctx, series), ...(end > start ? [timeLine('DTEND', end, event.timezone, ctx, series)] : [])];
}

// ── 共用的欄位 ───────────────────────────────────────────

const PRIORITY = { critical: 1, high: 3, low: 7 };
const uri = (s) => String(s).replace(/[\u0000-\u0020]+/g, (m) => (/[\r\n]/.test(m) ? '' : '%20'));

function commonLines(item, ctx) {
  const at = (v) => { const ms = toMs(v, ctx.local); return Number.isFinite(ms) ? utcText(ms) : ''; }, line = (name, value) => (value ? [`${name}:${value}`] : []);
  const names = [item.category !== 'other' && CATEGORY_NAMES[item.category], ...asList(item.tags)].filter(Boolean);
  return [
    `UID:${escapeText(uidOf(item))}`, `DTSTAMP:${at(item.updatedAt) || at(ctx.now) || at(item.createdAt) || at(item.startAt ?? item.due) || '19700101T000000Z'}`,
    ...line('CREATED', at(item.createdAt)), ...line('LAST-MODIFIED', at(item.updatedAt)), ...line('SEQUENCE', item.version > 1 ? item.version - 1 : ''),
    `SUMMARY:${escapeText(item.title)}`, ...line('DESCRIPTION', escapeText(item.description)), ...line('URL', item.url && uri(item.url)), ...line('PRIORITY', PRIORITY[item.priority]),
    ...(ctx.share ? [] : [...line('CATEGORIES', names.map(escapeText).join(',')), ...attachLines(item)])
  ];
}

const attachLines = (item) => asList(item.attachments).filter((a) => /^https?:/i.test(a?.url ?? '')).map((a) => `ATTACH${a.name ? `;FILENAME=${paramValue(a.name)}` : ''}${a.mime ? `;FMTTYPE=${paramValue(a.mime)}` : ''}:${uri(a.url)}`);

const ROLES = { organizer: 'CHAIR', required: 'REQ-PARTICIPANT', optional: 'OPT-PARTICIPANT', info: 'NON-PARTICIPANT' };
const REPLIES = { accepted: 'ACCEPTED', declined: 'DECLINED', tentative: 'TENTATIVE', pending: 'NEEDS-ACTION' };

// 沒有電子郵件的人寫不進標準格式（出席者一定要有地址），留在 X-CHIZU-DATA
function peopleLines(event) {
  const people = asList(event.participants).filter((p) => /^[^\s@]+@[^\s@]+$/.test(p?.email ?? '')), host = people.find((p) => p.role === 'organizer');
  const line = (name, p, params) => `${name};CN=${paramValue(p.name || p.email)}${params.filter(Boolean).map((x) => ';' + x).join('')}:mailto:${p.email}`;
  return [...(host ? [line('ORGANIZER', host, [])] : []), ...people.filter((p) => p !== host || p.reply).map((p) => line('ATTENDEE', p, [ROLES[p.role] && `ROLE=${ROLES[p.role]}`, REPLIES[p.reply] && `PARTSTAT=${REPLIES[p.reply]}`]))];
}

// 提前幾分鐘 → VALARM。全天的從早上九點起算，換成標準的「離當天零點多遠」
function alarmLines(item, allDay, related = '') {
  const list = [...new Set(asList(item.reminders).map((r) => Math.round(+r?.offsetMinutes)).filter(Number.isFinite))], chase = item.followUp?.enabled ? item.followUp : null;
  if (chase && !list.includes(0)) list.push(0);
  return list.flatMap((offset) => {
    const before = offset - (allDay ? toMin(ALL_DAY_AT) : 0), repeat = chase && offset === 0 ? [`REPEAT:${Math.min(FOLLOW_UP.limit, +chase.maxAttempts || FOLLOW_UP.maxAttempts)}`, `DURATION:PT${+chase.intervalMinutes || FOLLOW_UP.intervalMinutes}M`] : [];
    return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(item.title || '提醒')}`, `TRIGGER${related}:${before > 0 ? '-' : ''}PT${Math.abs(before)}M`, ...repeat, 'END:VALARM'];
  });
}

// ── 日程 ────────────────────────────────────────────────

const BUSY = { free: 'FREE', tentative: 'TENTATIVE', busy: 'BUSY' };

// 一個 VEVENT；head 是 RECURRENCE-ID 或重複規則那幾行，series 表示這是整串的本體
function eventBlock(event, head, ctx, series = false) {
  const allDay = isAllDay(event), busy = BUSY[event.busy] ?? (allDay ? 'FREE' : 'BUSY');
  return [
    'BEGIN:VEVENT', ...commonLines(event, ctx), ...spanLines(event, ctx, series), ...head, ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
    ...(event.visibility === 'private' && !ctx.share ? ['CLASS:PRIVATE'] : []), `STATUS:${event.status === 'cancelled' ? 'CANCELLED' : event.flexibility === 'tentative' ? 'TENTATIVE' : 'CONFIRMED'}`, `TRANSP:${busy === 'FREE' ? 'TRANSPARENT' : 'OPAQUE'}`, `X-MICROSOFT-CDO-BUSYSTATUS:${busy}`,
    ...(ctx.share ? [] : [...peopleLines(event), ...alarmLines(event, allDay)]), 'END:VEVENT'
  ];
}

// 重複規則那幾行：RRULE、額外加的、取消的
function repeatLines(event, ctx) {
  const { recurrence: rule, timezone } = event, start = isoToZoned(event.startAt, timezone).date, asDates = needsList(rule);
  if (rule && !isAllDay(event)) useZone(ctx, timezone, +(lastDate(rule, start, timezone) ?? addDays(start, 3653)).slice(0, 4));
  const listed = asDates ? ruleDates(rule, { start, to: ctx.today ? addDays(start > ctx.today ? start : ctx.today, LISTED_YEARS * 366) : '2100-12-31', limit: 500 }) : [];
  const cancelled = Object.entries(event.overrides ?? {}).filter(([, p]) => p?.status === 'cancelled').map(([d]) => d);
  const gone = [...asList(event.exceptionDates), ...cancelled].map((d) => isoToZoned(d, timezone)?.date).filter(Boolean), added = [...listed, ...asList(event.extraDates).filter(isDate)];
  // 只有日期清單、沒有規則時，第一次也要列進去：有些程式只看清單，會漏掉開始那天（重複列出標準規定只算一次）
  const extra = rule && !asDates ? added : added.length ? [start, ...added] : [];
  return [
    ...(rule && !asDates ? [`RRULE:${toRRule(rule, { ...event, allDay: isAllDay(event) })}`] : []),
    ...[...new Set(extra)].map((d) => slotLine('RDATE', d, event, ctx)), ...[...new Set(gone)].sort().map((d) => slotLine('EXDATE', d, event, ctx))
  ];
}

// 單次改期 → 同一個 UID、帶 RECURRENCE-ID 的 VEVENT。對不到任何一次的舊紀錄不寫，不然別家會多出一筆
function changedBlocks(event, ctx) {
  const gone = new Set(asList(event.exceptionDates).map((d) => isoToZoned(d, event.timezone)?.date));
  return Object.entries(event.overrides ?? {}).sort().flatMap(([date, patch]) => {
    if (!isDate(date) || !patch || patch.status === 'cancelled' || gone.has(date)) return [];
    const moved = isoToZoned(patch.startAt ?? date, event.timezone)?.date ?? date, [from, to] = [date, moved].sort();
    const o = expand({ ...event, exceptionDates: [], overrides: { [date]: patch } }, { from: addDays(from, -2), to: addDays(to, 2) }).find((x) => x.originalDate === date);
    return o ? eventBlock({ ...o.event, startAt: o.startAt, endAt: o.endAt, allDay: o.allDay }, [slotLine('RECURRENCE-ID', date, event, ctx)], ctx) : [];
  });
}

function eventLines(event, ctx) {
  // 標準規定開始那天就是第一次；週一建立的「每週三」要先挪到第一個週三，不然別家會多出週一那次
  const main = event.recurrence ? alignStart(event, { tz: ctx.local }) ?? { ...event, recurrence: null } : event, timezone = isTz(main.timezone) ? main.timezone : ctx.local, ready = { ...main, timezone };
  return [...eventBlock(ready, repeatLines(ready, ctx), ctx, !!(ready.recurrence || ready.extraDates?.length)), ...changedBlocks(ready, ctx)];
}

// ── 待辦 ────────────────────────────────────────────────

const TASK_STATUS = { todo: 'NEEDS-ACTION', doing: 'IN-PROCESS', done: 'COMPLETED', cancelled: 'CANCELLED' };

function taskLines(task, ctx) {
  const tz = isTz(task.timezone) ? task.timezone : ctx.local, day = isDate(task.due) ? dayNum(task.due) : NaN, clock = toMin(task.dueTime), timed = day >= 0 && clock >= 0, due = Number.isNaN(day) ? null : (name) => (timed ? timeLine(name, zone(tz).toMs(day, clock), tz, ctx) : dateLine(name, task.due));
  // 標準規定 DTSTART 和 DUE 的寫法要一樣，重複的待辦也一定要有 DTSTART
  const startAt = timed ? `${task.due}T${task.dueTime}` : task.due, start = task.repeat && due ? [due('DTSTART'), `RRULE:${toRRule(task.repeat, { startAt, timezone: tz, allDay: !timed })}`] : isDate(task.start) && !timed ? [dateLine('DTSTART', task.start)] : [];
  const done = toMs(task.doneAt, tz), parent = ctx.byId.get(task.parentId);
  return [
    'BEGIN:VTODO', ...commonLines({ ...task, description: task.note || task.description, category: task.category ?? 'other' }, ctx), ...start, ...(due ? [due('DUE')] : []), `STATUS:${TASK_STATUS[task.status] ?? 'NEEDS-ACTION'}`,
    ...(task.status === 'done' ? ['PERCENT-COMPLETE:100', ...(Number.isFinite(done) ? [`COMPLETED:${utcText(done)}`] : [])] : []), ...(parent ? [`RELATED-TO:${escapeText(uidOf(parent))}`] : []),
    ...(ctx.share || !due ? [] : alarmLines(task, !timed, ';RELATED=END')), 'END:VTODO'
  ];
}

// ── 整個檔案 ─────────────────────────────────────────────

// 展開後的某一次也可以單獨匯出：當成不重複的一筆
const single = (o) => (o?.event ? { ...o.event, startAt: o.startAt, endAt: o.endAt, allDay: o.allDay, recurrence: null, exceptionDates: [], overrides: {}, extraDates: [], uid: o.event.recurrence ? `${uidOf(o.event)}#${o.originalDate}` : uidOf(o.event) } : o);
const isWritable = (x) => !!x && !x.deletedAt && (x.kind === 'task' || Number.isFinite(toMs(x.startAt, x.timezone)));

// 照匯入的方式讀回來，看哪些欄位不一樣
function withExtras(item, lines, ctx) {
  const cal = { name: 'VCALENDAR', props: ctx.props, children: parseComponents(lines).root.children }, { events, tasks } = readCalendar(cal, { tz: ctx.local }, () => {}), extra = extrasFor(item, events[0] ?? tasks[0] ?? {});
  if (!extra) return lines;
  const at = lines.findIndex((l) => l === 'BEGIN:VALARM' || l === 'END:VEVENT' || l === 'END:VTODO');
  return [...lines.slice(0, at), `X-CHIZU-DATA;X-SUM=${extra.sum}:${escapeText(extra.json)}`, ...lines.slice(at)];
}

/**
 * 日程（與待辦、展開後的某一次）→ .ics 檔案內容。選項：
 *   name、color、description  這份行事曆的名稱、顏色（#RRGGBB）、說明
 *   tz     寫給別家看的行事曆時區，預設第一筆日程的時區
 *   now    ISO；沒有修改時間的日程用它當時間戳記，農曆重複也從這時候起再列三十年
 *   share  true＝要給別人的：不含提醒、參加的人、標籤、附件和只有自己看得懂的欄位；設成「只有我」的只剩時間和「忙碌」（見 share.mjs）
 * 已刪除的、沒有開始時間的會略過。農曆重複寫成一次一次的日期（最多五百次），因為多數行事曆不認得農曆規則。
 */
export function toICS(events, options = {}) {
  const items = [].concat(events ?? []).map((x) => single(options.share ? forOthers(x) : x)).filter(isWritable), local = isTz(options.tz) ? options.tz : tzOf(items), head = [`PRODID:${PRODID}`, `X-WR-TIMEZONE:${zoneId(local)}`];
  const latest = [options.now, ...items.map((x) => x.updatedAt)].filter((v) => typeof v === 'string').sort().pop(), today = isoToZoned(latest, local)?.date ?? '';
  const ctx = { local, now: options.now, today, share: !!options.share, zones: new Map(), byId: new Map(items.filter((x) => x.id).map((x) => [x.id, x])), props: parseComponents(head).root.props };
  const body = items.flatMap((x) => { const lines = x.kind === 'task' ? taskLines(x, ctx) : eventLines(x, ctx); return ctx.share ? lines : withExtras(x, lines, ctx); });
  const about = [...(options.name ? [`X-WR-CALNAME:${escapeText(options.name)}`, `NAME:${escapeText(options.name)}`] : []), ...(options.description ? [`X-WR-CALDESC:${escapeText(options.description)}`] : []), ...(/^#[0-9a-f]{6}$/i.test(options.color ?? '') ? [`X-APPLE-CALENDAR-COLOR:${options.color}`] : [])];
  const zones = [...ctx.zones.values()].flatMap(({ tz, first, last }) => zoneLines(tz, first, last));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', head[0], 'CALSCALE:GREGORIAN', ...about, head[1], ...zones, ...body, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
