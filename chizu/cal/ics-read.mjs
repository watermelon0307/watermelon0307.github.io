// 讀行事曆檔（.ics／.ifb／.vcs）：Google、Apple、Outlook 匯出的都認得。
// 別家的寫法五花八門，原則是「能讀多少算多少」：不丟例外，讀不懂的地方照實放進 warnings，資料本身不亂猜。
import { dayNum, dayStr, toMin } from './day.mjs';
import { zone, isTz, toMs, toISO, isoToZoned, tzLabel, DEFAULT_TZ } from './tz.mjs';
import { parseRRule, ruleDates } from './rule.mjs';
import { expand, editSeries } from './recur.mjs';
import { ALL_DAY_AT, FOLLOW_UP } from './remind.mjs';
import { quote } from './words.mjs';
import { parseComponents, propOf, propsOf, textOf, listOf, unescapeText } from './ics-text.mjs';
import { zoneName, zoneFromRules } from './ics-zones.mjs';
import { mergeExtras, same } from './ics-extra.mjs';

const MIN = 60000, DAY = 86400000;
export const PRODID = '-//CHIZU//Chizu Calendar//ZH-TW';
/** 日程分類寫進 CATEGORIES 用的名稱。 */
export const CATEGORY_NAMES = { study: '學習', work: '工作', life: '生活', create: '創作', fun: '娛樂', other: '其他' };
const CATEGORY_ALIASES = { study: ['study', 'school', 'education', 'class', '課程', '讀書'], work: ['work', 'business', 'meeting', '會議', '公司'], life: ['life', 'personal', 'family', '個人', '家庭'], create: ['creative', 'art', '創意'], fun: ['fun', 'entertainment', 'travel', '休閒', '旅行', '旅遊'], other: ['other', 'miscellaneous'] };

// ── 時間 ────────────────────────────────────────────────

const STAMP = /^(\d{4})-?(\d{2})-?(\d{2})(?:[T ](\d{2}):?(\d{2}):?(\d{2})?(?:[.,]\d+)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i;

/**
 * DTSTART 這類屬性 → { date, ms, tz, timed, utc }；看不懂回 null。
 * 寫 Z 或時差的是確定的時刻；寫 TZID 的是那個時區的當地時間；都沒寫的是「浮動時間」，當成這份行事曆的時區。
 */
function readTime(prop, ctx) {
  if (!prop) return null;
  let value = prop.value.trim(), tzid = prop.params.TZID;
  // 有些程式忘了替 TZID="(UTC+08:00) 台北" 加引號，冒號會把它切斷
  const cut = value.lastIndexOf(':');
  if (!STAMP.test(value) && cut > 0 && STAMP.test(value.slice(cut + 1))) { tzid = `${tzid ?? ''}:${value.slice(0, cut)}`; value = value.slice(cut + 1); }
  const m = STAMP.exec(value), date = m && `${m[1]}-${m[2]}-${m[3]}`, day = dayNum(date);
  if (!m || Number.isNaN(day)) return null;
  if (!m[4] || prop.params.VALUE?.toUpperCase() === 'DATE') return { date, day, min: 0, timed: false };
  const min = +m[4] * 60 + +m[5], sec = Math.min(59, +(m[6] ?? 0));
  if (min > 1440 || +m[5] > 59) return null;
  if (m[7]) { const ms = toMs(`${date}T${m[4]}:${m[5]}:${String(sec).padStart(2, '0')}${m[7]}`); return { ms, tz: ctx.local, date: isoToZoned(ms, ctx.local).date, timed: true, utc: true }; }
  const tz = tzid ? ctx.zoneOf(tzid, +m[1]) : ctx.local, ms = zone(tz).toMs(day, min) + sec * 1000;
  return { ms, tz, date, day, min, timed: true, utc: tz === 'UTC' };
}

/** PT1H30M、-P1D → { sign, days, ms }；天數要照當地日期加，不能當成 24 小時（遇到夏令時間會差一小時）。 */
function readDuration(text) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(String(text ?? '').trim());
  if (!m || !m.slice(2).some(Boolean)) return null;
  const n = m.slice(2).map((x) => +(x ?? 0));
  return { sign: m[1] === '-' ? -1 : 1, days: n[0] * 7 + n[1], ms: ((n[2] * 60 + n[3]) * 60 + n[4]) * 1000 };
}

const addDuration = (time, d) => { const z = zone(time.tz), { day, min, sec } = z.local(time.ms); return z.toMs(day + d.days, min) + sec * 1000 + d.ms; };

// 開始與結束 → { startAt, endAt, allDay, timezone }；全天的結束在檔案裡是「隔天」，我們存最後一天
function readSpan(c, ctx) {
  const start = readTime(propOf(c, 'DTSTART'), ctx), end = readTime(propOf(c, 'DTEND'), ctx), length = readDuration(propOf(c, 'DURATION')?.value);
  if (!start) return null;
  const midnights = start.timed && start.min === 0 && /^true$/i.test(textOf(c, 'X-MICROSOFT-CDO-ALLDAYEVENT'));
  if (!start.timed || midnights) {
    const first = dayNum(start.date), last = end ? dayNum(end.date) - (end.timed && end.min ? 0 : 1) : length ? first + Math.max(1, length.days || Math.ceil(length.ms / DAY)) - 1 : first;
    return { allDay: true, startAt: start.date, endAt: dayStr(Math.max(first, last)), timezone: start.timed ? start.tz : ctx.local, utc: false };
  }
  const z = zone(start.tz), stop = end ? (end.timed ? end.ms : z.toMs(dayNum(end.date), 0)) : length ? addDuration(start, length) : start.ms;
  return { allDay: false, startAt: z.iso(start.ms), endAt: z.iso(Math.max(start.ms, stop)), timezone: start.tz, utc: start.utc, backwards: stop < start.ms };
}

// ── 文字與人 ─────────────────────────────────────────────

const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plainTags = (s) => s.replace(/<[^>]*>/g, '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => (e[0] === '#' ? codeText(e) ?? all : ENTITIES[e.toLowerCase()] ?? all));
const codeText = (e) => { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : null; };

/** Google 與 Outlook 的備註常帶 HTML；只留文字、換行和連結網址。 */
function fromHtml(s) {
  if (!/<\/?(?:a|b|i|u|p|br|div|span|ul|ol|li|strong|em|html|table|font)\b[^>]*>/i.test(s)) return s;
  const text = s.replace(/<(style|script|head)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<li\b[^>]*>/gi, '・').replace(/<br\b[^>]*>|<\/(?:p|div|li|tr|h\d)>/gi, '\n');
  const linked = text.length > 50000 ? text : text.replace(/<a\b([^>]*)>([^<]*(?:<(?!\/a>)[^<]*)*)<\/a>/gi, (_, attrs, inner) => {
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs), url = href?.[1] ?? href?.[2] ?? href?.[3] ?? '', label = plainTags(inner).trim();
    return !url || url.replace(/^mailto:/i, '') === label ? label : !label || url.includes(label) ? url : `${label}（${url}）`;
  });
  return plainTags(linked).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const MEETING = /https?:\/\/[^\s<>"]*(?:zoom\.us\/(?:j|my|w)\/|teams\.microsoft\.com\/(?:l\/|meet)|teams\.live\.com\/meet|meet\.google\.com\/|webex\.com\/)[^\s<>"）)]*/i;
const URL_PROPS = ['URL', 'X-GOOGLE-CONFERENCE', 'CONFERENCE', 'X-MICROSOFT-SKYPETEAMSMEETINGURL', 'X-MICROSOFT-ONLINEMEETINGEXTERNALLINK'];
const isWeb = (s) => /^[a-z][a-z0-9+.-]*:/i.test(s) && !/^(?:javascript|data|vbscript|file|blob):/i.test(s);
function readUrl(c, description, ours) {
  const found = URL_PROPS.map((k) => textOf(c, k)).find((s) => s && isWeb(s));
  return found ?? (ours ? null : MEETING.exec(description)?.[0] ?? null);
}

const ROLES = { CHAIR: 'organizer', 'REQ-PARTICIPANT': 'required', 'OPT-PARTICIPANT': 'optional', 'NON-PARTICIPANT': 'info' };
const REPLIES = { ACCEPTED: 'accepted', DECLINED: 'declined', TENTATIVE: 'tentative', 'NEEDS-ACTION': 'pending' };

function readPerson({ params, value }, role) {
  const email = /^mailto:(.+)$/i.exec(value.trim())?.[1] ?? params.EMAIL ?? '', name = (params.CN ?? '').replace(/^'+|'+$/g, '').trim() || email;
  if (!name) return null;
  const reply = REPLIES[params.PARTSTAT?.toUpperCase()], as = role ?? ROLES[params.ROLE?.toUpperCase()];
  return { name, ...(email && { email }), ...(as && { role: as }), ...(reply && { reply }) };
}

// 主辦人通常也在出席名單裡，合成一筆；會議室與設備不是人
function readPeople(c) {
  const people = propsOf(c, 'ATTENDEE').filter((p) => !/^(?:ROOM|RESOURCE)$/i.test(p.params.CUTYPE ?? '')).map((p) => readPerson(p)).filter(Boolean), host = propsOf(c, 'ORGANIZER').map((p) => readPerson(p, 'organizer')).find(Boolean);
  if (!host) return people;
  const i = people.findIndex((p) => (host.email ? p.email?.toLowerCase() === host.email.toLowerCase() : p.name === host.name));
  return [{ ...host, ...(people[i]?.reply && { reply: people[i].reply }) }, ...people.filter((_, k) => k !== i)];
}
const roomOf = (c) => propsOf(c, 'ATTENDEE').filter((p) => /^ROOM$/i.test(p.params.CUTYPE ?? '')).map((p) => p.params.CN).find(Boolean) ?? '';

const alias = (name) => Object.keys(CATEGORY_NAMES).find((k) => CATEGORY_NAMES[k] === name || CATEGORY_ALIASES[k].includes(name.toLowerCase()));
// 分類名稱剛好是我們的六類之一就當成分類；其他都留成標籤
function readCategories(c) {
  const names = [...new Set(propsOf(c, 'CATEGORIES').flatMap((p) => listOf(p.value)))], at = names.findIndex(alias);
  return { category: at < 0 ? 'other' : alias(names[at]), tags: names.filter((n, i) => i !== at || (n !== CATEGORY_NAMES[alias(n)] && !CATEGORY_ALIASES[alias(n)].includes(n.toLowerCase()))) };
}

function readPriority(c) {
  const n = parseInt(textOf(c, 'PRIORITY'), 10), importance = textOf(c, 'X-MICROSOFT-CDO-IMPORTANCE');
  if (n > 0) return n < 5 ? 'high' : n === 5 ? 'normal' : 'low';
  return importance === '2' ? 'high' : importance === '0' ? 'low' : 'normal';
}

function readAttachments(c) {
  return propsOf(c, 'ATTACH').map(({ params, value }) => {
    const mime = params.FMTTYPE ?? '', name = params.FILENAME ?? params['X-FILENAME'] ?? params['X-APPLE-FILENAME'];
    if (/^(?:BASE64|B)$/i.test(params.ENCODING ?? '')) return { name: name ?? '附件', ...(mime && { mime }), base64: value.replace(/\s+/g, '') };
    const url = value.trim();
    return isWeb(url) ? { name: name ?? decodeName(url), ...(mime && { mime }), url } : null;
  }).filter(Boolean);
}
const decodeName = (url) => { const tail = url.split(/[?#]/)[0].split('/').pop(); try { return decodeURIComponent(tail) || url; } catch { return tail || url; } };

// CREATED:00001231T000000Z 這種壞掉的時間 Google 真的會寫
const readStamp = (c, name, ctx) => { const t = readTime(propOf(c, name), ctx); return t?.timed && t.ms > 0 ? toISO(t.ms, ctx.local) : null; };
const stamps = (c, ctx) => { const createdAt = readStamp(c, 'CREATED', ctx), updatedAt = readStamp(c, 'LAST-MODIFIED', ctx); return { ...(createdAt && { createdAt }), ...(updatedAt && { updatedAt }) }; };

// 日程與待辦都有的欄位
function readCommon(c, ctx) {
  const raw = textOf(c, 'DESCRIPTION') || fromHtml(unescapeText(propOf(c, 'X-ALT-DESC')?.value)), description = ctx.ours ? raw : fromHtml(raw);
  return { title: textOf(c, 'SUMMARY'), description, ...readCategories(c), priority: readPriority(c), url: readUrl(c, description, ctx.ours), attachments: readAttachments(c), checklist: [], ...stamps(c, ctx) };
}

// ── 提醒 ────────────────────────────────────────────────

/**
 * VALARM → { reminders, followUp }。start 是開始的毫秒，length 是長度（分鐘）。
 * 全天的從早上九點起算（見 remind.mjs），所以「前一天 09:00」（檔案裡是 -PT15H）是提前 1440 分鐘。
 */
function readAlarms(c, { start, length, allDay, tz }) {
  const nine = allDay ? toMin(ALL_DAY_AT) : 0, offsets = [], followUp = { enabled: false, intervalMinutes: FOLLOW_UP.intervalMinutes, maxAttempts: FOLLOW_UP.maxAttempts }, minutes = (d) => d.days * 1440 + d.ms / MIN;
  for (const alarm of c.children.filter((x) => x.name === 'VALARM')) {
    const trigger = propOf(alarm, 'TRIGGER'), away = readDuration(trigger?.value), exact = away || !trigger ? null : readTime(trigger, { local: tz, zoneOf: () => tz });
    if ((!away && !exact?.timed) || /^NONE$/i.test(textOf(alarm, 'ACTION'))) continue; // Apple 用 1976 年的 ACTION:NONE 表示「不要提醒」
    const before = away ? -away.sign * minutes(away) - (/^END$/i.test(trigger.params.RELATED ?? '') ? length : 0) : (start - exact.ms) / MIN, offset = Math.round(before + nine);
    if (Math.abs(offset) > 1440 * 400) continue;
    const times = Math.min(FOLLOW_UP.limit, parseInt(textOf(alarm, 'REPEAT'), 10) || 0), every = readDuration(textOf(alarm, 'DURATION')), gap = every ? Math.round(minutes(every)) : 0;
    offsets.push(offset);
    if (times > 0 && gap > 0) { if (offset === 0) Object.assign(followUp, { enabled: true, intervalMinutes: gap, maxAttempts: times }); else for (let i = 1; i <= times; i++) offsets.push(offset - gap * i); }
  }
  return { reminders: [...new Set(offsets)].map((offsetMinutes) => ({ offsetMinutes, channel: 'notification' })), followUp };
}

// ── 日程 ────────────────────────────────────────────────

function readBusy(c, allDay) {
  const status = textOf(c, 'X-MICROSOFT-CDO-BUSYSTATUS').toUpperCase(), transparent = textOf(c, 'TRANSP').toUpperCase();
  if (status === 'FREE' || status === 'WORKINGELSEWHERE') return 'free';
  if (status) return status === 'TENTATIVE' ? 'tentative' : 'busy';
  // 標準說沒寫就算忙碌，但全天又沒寫的幾乎都是節日、生日這種訂閱，算成忙碌會讓連假整段排不了事
  return transparent === 'TRANSPARENT' || (!transparent && allDay) ? 'free' : 'busy';
}

/** 一個 VEVENT → { event, uid, sequence, modified, recurrenceId }；沒有開始時間回 null。重複規則另外處理。 */
function readEvent(c, ctx) {
  const span = readSpan(c, ctx), title = textOf(c, 'SUMMARY'), status = textOf(c, 'STATUS').toUpperCase();
  if (!span) { ctx.warn(`${quote(title)}沒有看得懂的開始時間，沒有匯入`); return null; }
  if (span.backwards) ctx.warn(`${quote(title)}的結束時間比開始早，先當成只有開始時間`);
  const { startAt, endAt, allDay, timezone } = span, start = toMs(startAt, timezone), length = allDay ? (dayNum(endAt) + 1 - dayNum(startAt)) * 1440 : (toMs(endAt, timezone) - start) / MIN, place = textOf(c, 'LOCATION');
  const busy = readBusy(c, allDay), event = {
    kind: 'event', ...readCommon(c, ctx), startAt, endAt, timezone, allDay, status: status === 'CANCELLED' ? 'cancelled' : 'scheduled', flexibility: status === 'TENTATIVE' || busy === 'tentative' ? 'tentative' : 'fixed', busy, ...(/^(?:PRIVATE|CONFIDENTIAL)$/i.test(textOf(c, 'CLASS')) ? { visibility: 'private' } : null),
    recurrence: null, exceptionDates: [], overrides: {}, extraDates: [], location: place || propOf(c, 'X-APPLE-STRUCTURED-LOCATION')?.params['X-TITLE'] || roomOf(c) || null, participants: readPeople(c), ...readAlarms(c, { start, length, allDay, tz: timezone })
  };
  const id = propOf(c, 'RECURRENCE-ID');
  return { c, event, utc: span.utc, uid: textOf(c, 'UID'), sequence: parseInt(textOf(c, 'SEQUENCE'), 10) || 0, modified: readStamp(c, 'LAST-MODIFIED', ctx) ?? readStamp(c, 'DTSTAMP', ctx) ?? '', recurrenceId: id ? readTime(id, ctx) : null, following: /^THISANDFUTURE$/i.test(id?.params.RANGE ?? ''), extra: propOf(c, 'X-CHIZU-DATA') };
}

const localDate = (time, tz) => (time.timed ? isoToZoned(time.ms, tz).date : time.date);
const listProps = (c, name) => propsOf(c, name).flatMap((p) => p.value.split(',').filter((v) => v.trim()).map((value) => ({ ...p, value })));

// RRULE、EXDATE、RDATE → 我們的重複欄位。日期都以日程自己的時區為準
function readRepeat({ c, event }, ctx) {
  const tz = event.timezone, rules = propsOf(c, 'RRULE'), name = quote(event.title), firstDay = event.startAt.slice(0, 10);
  if (rules.length) {
    const { rule, notes } = parseRRule(rules[0].value, event);
    if (!rule) ctx.warn(`${name}的重複方式讀不懂，只匯入第一次：${notes.join('；')}`); else for (const n of notes) ctx.warn(`${name}：${n}`);
    if (rules.length > 1) ctx.warn(`${name}有好幾條重複規則，只用第一條`);
    event.recurrence = rule;
    // 標準說開始那天一定算一次；規則對不上那天時（週一開始的「每週三」）要另外補上，不然會少一次
    if (rule && ruleDates(rule, { start: firstDay, limit: 1 })[0] !== firstDay) { event.extraDates.push(firstDay); if (rule.count) rule.count -= 1; if (rule.count === 0) event.recurrence = null; }
  }
  for (const p of listProps(c, 'EXDATE')) { const t = readTime(p, ctx); if (t) event.exceptionDates.push(localDate(t, tz)); }
  for (const p of propsOf(c, 'EXRULE')) { const { rule } = parseRRule(p.value, event); if (rule) event.exceptionDates.push(...ruleDates(rule, { start: firstDay, limit: 500 })); }
  for (const p of listProps(c, 'RDATE')) readExtraDate(p, event, ctx);
  event.exceptionDates = [...new Set(event.exceptionDates)].sort();
  event.extraDates = [...new Set(event.extraDates)].filter((d) => d !== firstDay || event.recurrence).sort();
}

// RDATE 可以是日期、時刻或「開始/結束」；時刻和原本不同時要另外記成單次改期
function readExtraDate(prop, event, ctx) {
  const [from, to] = prop.value.split('/'), start = readTime({ ...prop, params: { ...prop.params, VALUE: /^DATE$/i.test(prop.params.VALUE ?? '') ? 'DATE' : '' }, value: from }, ctx), tz = event.timezone;
  if (!start) return;
  const date = localDate(start, tz);
  event.extraDates.push(date);
  if (event.allDay || !start.timed) return;
  const z = zone(tz), length = toMs(event.endAt) - toMs(event.startAt), until = to ? readDuration(to) : null, end = to ? (until ? addDuration({ ...start, tz }, until) : readTime({ ...prop, value: to }, ctx)?.ms) : start.ms + length;
  if (z.local(start.ms).min !== z.local(toMs(event.startAt)).min || end - start.ms !== length) event.overrides[date] = { startAt: z.iso(start.ms), endAt: z.iso(Math.max(start.ms, end || start.ms)) };
}

// 用 UTC 寫的重複日程換成當地時區才好編輯（日期跨過午夜時，星期也要跟著換）。
// 換完每一次的時刻都沒變才算數；當地有夏令時間、對不上時就照原樣留在 UTC
function localSeries(event, local) {
  if (event.timezone === local) return event;
  const moved = editSeries(event, event.startAt.slice(0, 10), { startAt: toISO(toMs(event.startAt), local), endAt: toISO(toMs(event.endAt), local), timezone: local }, 'all')?.update;
  const times = (e) => expand(e, { limit: 400 }).map((o) => toMs(o.startAt)).join();
  return moved && times(event) === times(moved) ? Object.assign(event, moved) : event;
}

// ── 同一串日程的組合 ────────────────────────────────────────

const PATCHABLE = ['title', 'description', 'location', 'url', 'category', 'tags', 'priority', 'status', 'flexibility', 'busy', 'participants', 'reminders', 'followUp', 'attachments'];

// 這一次和原本那次差在哪：只留有改的欄位，之後改整串的標題時，沒改過標題的那幾次才會跟著變
function patchFrom(base, event, tz) {
  const patch = Object.fromEntries(PATCHABLE.filter((k) => !same(base.event[k], event[k])).map((k) => [k, event[k]])), at = (v) => toMs(v, tz);
  if (base.allDay !== event.allDay) return { ...patch, allDay: event.allDay, startAt: event.startAt, endAt: event.endAt };
  if (at(base.startAt) === at(event.startAt) && at(base.endAt) === at(event.endAt)) return patch;
  const [startAt, endAt] = event.allDay ? [event.startAt, event.endAt] : [toISO(at(event.startAt), tz), toISO(at(event.endAt), tz)];
  return at(base.startAt) === at(event.startAt) ? { ...patch, endAt } : { ...patch, startAt, endAt };
}

// RECURRENCE-ID：只改某一次。回傳要另外新增的日程（「這次與之後」才會有）
function applyPart(event, part) {
  const date = localDate(part.recurrenceId, event.timezone), find = () => expand({ ...event, exceptionDates: [], overrides: {} }, { from: date, to: date }).find((o) => o.originalDate === date);
  if (part.event.status === 'cancelled') { if (!event.exceptionDates.includes(date)) event.exceptionDates.push(date); return null; }
  // 規則改過以後對不到原本那次的，當成額外加的一次，不能讓它消失
  if (!find()) event.extraDates.push(date);
  const patch = patchFrom(find(), part.event, event.timezone);
  if (!Object.keys(patch).length) return null;
  if (!part.following || !event.recurrence) { event.overrides[date] = patch; return null; }
  const split = editSeries(event, date, patch, 'following');
  Object.assign(event, { overrides: {}, extraDates: [], exceptionDates: [] }, split?.update);
  return split?.create ? { exceptionDates: [], overrides: {}, extraDates: [], ...split.create, uid: `${part.uid}#${date}` } : null;
}

// 同一個 UID 出現好幾次：是新舊版本就只留最新的；明明是不同的事（有些程式每筆都寫同一個 UID）就都留下
function latest(list) {
  const [top, ...rest] = [...list].sort((a, b) => b.sequence - a.sequence || b.modified.localeCompare(a.modified));
  return [top, ...rest.filter((x) => x.sequence === top.sequence && x.event.startAt !== top.event.startAt && x.event.title !== top.event.title)];
}

function readSeries(main, parts, ctx) {
  const { event } = main, repeats = ['RRULE', 'RDATE'].some((k) => propOf(main.c, k));
  // 用 UTC 寫的規則，星期幾也是 UTC 的星期幾，要先照 UTC 算
  if (main.utc && repeats && !event.allDay) Object.assign(event, { timezone: 'UTC', startAt: toISO(toMs(event.startAt), 'UTC'), endAt: toISO(toMs(event.endAt), 'UTC') });
  readRepeat(main, ctx);
  const more = parts.map((p) => applyPart(event, p)).filter(Boolean);
  event.exceptionDates.sort();
  if (main.utc && repeats && !event.allDay) localSeries(event, ctx.local);
  return [mergeExtras(event, main.extra), ...more];
}

function assemble(items, ctx) {
  const groups = new Map();
  for (const it of items) {
    // 沒寫 UID 的用時間加標題代替，同一個檔案再匯入一次時才對得起來
    const uid = it.uid || `${it.event.startAt}|${it.event.title}`, g = groups.get(uid) ?? { mains: [], parts: [] };
    groups.set(uid, g);
    (it.recurrenceId ? g.parts : g.mains).push(it);
  }
  return [...groups].flatMap(([uid, { mains, parts }]) => {
    // 只被邀請參加其中一次時，檔案裡不會有整串的原件
    if (!mains.length) return latestParts(parts).map((p) => ({ ...p.event, uid: `${uid}#${localDate(p.recurrenceId, p.event.timezone)}` }));
    return latest(mains).flatMap((m, i) => { m.event.uid = i ? `${uid}#${i + 1}` : uid; return ctx.safely(m.event.title, () => readSeries(m, i ? [] : latestParts(parts), ctx)) ?? [m.event]; });
  });
}
const latestParts = (parts) => { const map = new Map(); for (const p of [...parts].sort((a, b) => a.sequence - b.sequence)) map.set(p.recurrenceId.ms ?? p.recurrenceId.date, p); return [...map.values()]; };

// ── 待辦 ────────────────────────────────────────────────

const TASK_STATUS = { 'NEEDS-ACTION': 'todo', 'IN-PROCESS': 'doing', COMPLETED: 'done', CANCELLED: 'cancelled' };

function readTask(c, ctx) {
  const start = readTime(propOf(c, 'DTSTART'), ctx), length = readDuration(propOf(c, 'DURATION')?.value), written = readTime(propOf(c, 'DUE'), ctx), rule = propOf(c, 'RRULE')?.value;
  const later = !written && start?.timed && length ? { ...start, ms: addDuration(start, length) } : null, due = written ?? later ?? (rule ? start : null), tz = ctx.local;
  const at = due && (due.timed ? isoToZoned(due.ms, tz) : { date: due.date, time: null }), begin = start && localDate(start, tz), done = readStamp(c, 'COMPLETED', ctx), { category, description: note, ...common } = readCommon(c, ctx);
  const startAt = at ? (at.time ? toISO(due.ms, tz) : at.date) : null, { rule: repeat, notes } = rule && startAt ? parseRRule(rule, { startAt, timezone: tz, allDay: !at.time }) : { rule: null, notes: [] };
  if (rule && !repeat) ctx.warn(`${quote(common.title)}的重複方式讀不懂，只匯入一次：${notes.join('；') || '沒有期限'}`);
  const base = due ?? start, ms = base && (base.timed ? base.ms : zone(tz).toMs(dayNum(base.date), 0)), alarms = base ? readAlarms(c, { start: ms, length: 0, allDay: !base.timed, tz }) : { reminders: [] };
  const task = {
    kind: 'task', uid: textOf(c, 'UID') || `${startAt ?? ''}|${common.title}`, ...common, note, category: category === 'other' ? null : category, status: TASK_STATUS[textOf(c, 'STATUS').toUpperCase()] ?? (done ? 'done' : 'todo'),
    start: begin && !(repeat && begin === at?.date) ? begin : null, due: at?.date ?? null, dueTime: at?.time ?? null, repeat, reminders: alarms.reminders, ...(done && { doneAt: done })
  };
  const parent = propsOf(c, 'RELATED-TO').find((p) => /^(?:PARENT)?$/i.test(p.params.RELTYPE ?? ''));
  if (parent) task.parentUid = unescapeText(parent.value).trim();
  return mergeExtras(task, propOf(c, 'X-CHIZU-DATA'));
}

// ── 整個檔案 ─────────────────────────────────────────────

const IGNORED = { VJOURNAL: '則日誌', VFREEBUSY: '段忙碌時間', VAVAILABILITY: '段可預約時間' };
const colorOf = (s) => /^#[0-9a-f]{6}/i.exec(s.trim())?.[0].toUpperCase() ?? null;

function makeContext(cal, options, warn) {
  const ours = textOf(cal, 'PRODID').startsWith('-//CHIZU//'), own = zoneName(textOf(cal, 'X-WR-TIMEZONE')), user = isTz(options.tz) ? options.tz : null;
  // 有些服務一律寫 UTC，那不是使用者看的時區
  const local = own && (own !== 'UTC' || ours) ? own : user ?? own ?? DEFAULT_TZ, zones = new Map(), blocks = new Map(cal.children.filter((c) => c.name === 'VTIMEZONE').map((c) => [textOf(c, 'TZID').toLowerCase(), c]));
  const find = (tzid, year) => {
    const known = zoneName(tzid);
    if (known) return known;
    const block = blocks.get(tzid.trim().toLowerCase()), hit = block && zoneFromRules(block, year, [local, user].filter(Boolean)), fixed = /^\((?:UTC|GMT)([+-]\d{2}:?\d{2})\)/i.exec(tzid.trim())?.[1];
    if (hit?.exact) return hit.tz;
    const tz = hit?.tz ?? fixed;
    warn(tz ? `時區「${tzid}」對不到地區，先用固定的時差（${tzLabel(tz)}）；當地有夏令時間的話可能差一小時` : `看不懂時區「${tzid}」，先當成${tzLabel(local)}`);
    return tz ?? local;
  };
  const zoneOf = (tzid, year) => { if (!zones.has(tzid)) zones.set(tzid, find(tzid, year)); return zones.get(tzid); };
  const safely = (title, run) => { try { return run(); } catch { warn(`${quote(title)}讀到一半出錯，可能不完整，請對照原本的行事曆`); return null; } };
  return { local, ours, warn, zoneOf, safely };
}

/** 一個 VCALENDAR → { events, tasks, local }；匯出時也用它把剛寫好的內容讀回來核對。 */
export function readCalendar(cal, options, warn) {
  const ctx = makeContext(cal, options, warn), pick = (name) => cal.children.filter((c) => c.name === name), each = (name, read) => pick(name).map((c) => ctx.safely(textOf(c, 'SUMMARY'), () => read(c, ctx))).filter(Boolean);
  return { local: ctx.local, events: assemble(each('VEVENT', readEvent), ctx), tasks: each('VTODO', readTask), ignored: Object.keys(IGNORED).filter((k) => pick(k).length).map((k) => `${pick(k).length} ${IGNORED[k]}`) };
}

// 同一句話只說一次；太多時收起來，不要讓使用者看一整頁
function collector(limit = 30) {
  const seen = new Set();
  return { warn: (text) => { seen.add(text); }, list: () => { const all = [...seen]; return all.length > limit ? [...all.slice(0, limit), `還有 ${all.length - limit} 個類似的問題`] : all; } };
}

/**
 * 讀行事曆檔。input 是文字或位元組（Uint8Array／ArrayBuffer；給位元組比較好，中文被折行切開時才救得回來）。tz 是使用者的時區。
 * 回傳 { name, description, color, timezone, method, events, tasks, warnings }，任何檔案都不會丟例外：
 *   events    可以直接新增的日程（欄位齊全，沒有 id；uid 用來辨認同一筆，見 uidOf）；單次改期在 overrides，取消的那次在 exceptionDates
 *   tasks     VTODO 轉成的待辦（parentUid＝母項的 uid）
 *   timezone  這份行事曆的時區　　method 'CANCEL' 表示這是一封取消通知
 *   warnings  給使用者看的白話說明：哪些沒匯入、哪裡是猜的
 */
export function parseICS(input, options = {}) {
  const out = { name: '', description: '', color: null, timezone: isTz(options.tz) ? options.tz : DEFAULT_TZ, method: '', events: [], tasks: [], warnings: [] }, { warn, list } = collector();
  try {
    const { root, broken } = parseComponents(input), loose = root.children.filter((c) => c.name !== 'VCALENDAR'), calendars = root.children.filter((c) => c.name === 'VCALENDAR');
    if (loose.length) calendars.push({ name: 'VCALENDAR', props: root.props, children: loose });
    calendars.forEach((cal, i) => {
      const { local, events, tasks, ignored } = readCalendar(cal, options, warn);
      out.name ||= textOf(cal, 'X-WR-CALNAME') || textOf(cal, 'NAME');
      out.description ||= textOf(cal, 'X-WR-CALDESC');
      out.color ??= colorOf(textOf(cal, 'X-APPLE-CALENDAR-COLOR')) ?? colorOf(textOf(cal, 'COLOR'));
      out.method ||= textOf(cal, 'METHOD').toUpperCase();
      if (!i) out.timezone = local;
      out.events.push(...events);
      out.tasks.push(...tasks);
      if (ignored.length) warn(`檔案裡的${ignored.join('、')}沒有匯入`);
    });
    if (!calendars.length) warn('這不是行事曆檔（找不到日程資料）'); else if (!out.events.length && !out.tasks.length) warn('這個檔案裡沒有日程');
    if (broken && calendars.length) warn(`有 ${broken} 行看不懂，已經跳過`);
  } catch { warn('這個檔案讀到一半出錯，後面的沒有匯入'); }
  out.warnings = list();
  return out;
}
