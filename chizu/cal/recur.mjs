// 日程展開：把「一筆日程＋重複規則＋例外＋單次改期」變成畫面要畫的每一次。
//
// 日程可以有這些重複相關欄位：
//   recurrence      規則（DEV.md；null＝不重複）
//   exceptionDates  ['2026-12-31']                這幾次取消。日期是「原本那次在日程時區的日期」
//   overrides       { '2026-12-24': { startAt, endAt, title, location, status… } }
//                   只改這一次：鍵是原本的日期，值是要蓋掉的欄位（只放有改的）。改了 startAt 沒給 endAt 時長度不變
//   extraDates      ['2027-01-02']                規則以外再加的幾次（時刻同原日程；要不同時刻就再放一筆 overrides）
import { dayNum, dayStr, fromDay, daysInMonth, isDate, weekdayOf, fromMin, pad2, asList } from './day.mjs';
import { toLunar } from './lunar.mjs';
import { zone, toMs, toISO, isoToZoned, zonedToISO, offsetName, homeTz } from './tz.mjs';
import { compile, walk, normalizeRule, HORIZON } from './rule.mjs';

export { describe, toRRule, fromRRule, parseRRule, normalizeRule, ruleDates, lastDate, rulePresets, clampRule } from './rule.mjs';

const DAY = 86400000, MIN = 60000;

// 同一天的字串會被好幾筆日程重複用到，記下來省掉大半時間
const dayText = new Map();
function cachedDay(n) {
  let s = dayText.get(n);
  if (s === undefined) { if (dayText.size > 20000) dayText.clear(); dayText.set(n, (s = dayStr(n))); }
  return s;
}
/** 這筆日程是全天嗎（allDay 或開始只有日期）。 */
export const isAllDay = (event) => !!event?.allDay || isDate(event?.startAt);

// 日程的「樣板」：第一次在當地的哪天、幾點開始、跨幾天、幾點結束。看不懂開始時間回 null
function shapeOf(event, tz = homeTz(event)) {
  if (isAllDay(event)) {
    const first = dayNum(isoToZoned(event.startAt, tz)?.date), last = dayNum(isoToZoned(event.endAt, tz)?.date);
    return Number.isNaN(first) ? null : { allDay: true, first, span: last > first ? last - first : 0 };
  }
  const start = toMs(event?.startAt, tz), end = toMs(event?.endAt, tz);
  if (!Number.isFinite(start)) return null;
  const z = zone(tz), a = z.local(start), b = z.local(end > start ? end : start);
  return { allDay: false, z, first: a.day, min: a.min, sec: a.sec, span: b.day - a.day, endMin: b.min, endSec: b.sec, length: Math.max(0, end - start) || 0 };
}

const clock = (min, sec) => 'T' + fromMin(min) + ':' + pad2(sec);

// 當地第 n 天的那一次。開始與結束都照當地時刻走，夏令時間換日也不會變成早一小時或晚一小時。
// 每次都回同一個物件（用完就蓋掉）：展開上萬次時，省下的暫存物件比計算本身還花時間
function slotMaker(shape, viewZone) {
  const slot = { lo: 0, hi: 0, date: '', startAt: '', endAt: '' };
  if (shape.allDay) return (n, day = cachedDay(n)) => { slot.lo = n; slot.hi = n + shape.span; slot.date = slot.startAt = day; slot.endAt = shape.span ? cachedDay(slot.hi) : day; return slot; };
  const { z, span } = shape, startMs = shape.min * MIN + shape.sec * 1000, endMs = shape.endMin * MIN + shape.endSec * 1000;
  const startClock = clock(shape.min, shape.sec), endClock = clock(shape.endMin, shape.endSec);
  // 第 first～last 天之間時差都一樣：記住這段，不用每一次都去問時區
  let first = 1, last = 0, off = 0, startTail = '', endTail = '';
  const remember = (n) => {
    const o = z.steady(n * DAY + startMs);
    if (o === null || z.steady((n + span) * DAY + endMs) !== o) return false;
    if (o !== off || !startTail) { off = o; startTail = startClock + offsetName(o); endTail = endClock + offsetName(o); }
    first = Math.ceil((z.lo - startMs) / DAY) + 1; last = Math.ceil((z.hi - endMs) / DAY) - span - 2;
    return true;
  };
  return (n, day = cachedDay(n)) => {
    const steady = (n >= first && n <= last) || remember(n);
    if (steady) {
      slot.lo = n * DAY + startMs - off * MIN; slot.hi = (n + span) * DAY + endMs - off * MIN;
      slot.startAt = day + startTail; slot.endAt = (span ? cachedDay(n + span) : day) + endTail;
    } else {
      slot.lo = z.toMs(n, shape.min) + shape.sec * 1000; slot.hi = z.toMs(n + span, shape.endMin) + shape.endSec * 1000;
      if (slot.hi < slot.lo) slot.hi = slot.lo + shape.length; // 剛好卡在跳過的那一小時裡，順延後可能倒過來
      slot.startAt = z.iso(slot.lo); slot.endAt = z.iso(slot.hi);
    }
    slot.date = viewZone === z && steady ? day : cachedDay(viewZone.local(slot.lo).day);
    return slot;
  };
}

// 例外日期也可能是 ISO 時刻（別家匯入），一律換成日程時區的日期
const dateSet = (values, tz) => new Set((Array.isArray(values) ? values : []).map((v) => isoToZoned(v, tz)?.date).filter(Boolean));

// 單次改期：把蓋掉的欄位併進日程，時間沒改就用原本那次的
function overridden(event, shape, make, n, patch, viewZone, own) {
  const base = make(n), merged = { ...event, ...patch, id: event.id, recurrence: event.recurrence }, tz = homeTz(patch, own);
  const movesTime = patch.startAt !== undefined || patch.endAt !== undefined || patch.allDay !== undefined;
  if (!movesTime) return { ...base, merged, allDay: shape.allDay };
  const allDay = patch.allDay ?? (patch.startAt !== undefined ? isDate(patch.startAt) : shape.allDay);
  const startAt = patch.startAt ?? base.startAt;
  let endAt = patch.endAt;
  if (endAt === undefined) {
    if (allDay) endAt = shape.allDay ? dayStr(dayNum(startAt) + shape.span) : startAt;
    else endAt = toISO(toMs(startAt, tz) + (shape.allDay ? 60 * MIN : shape.length), tz);
  }
  const s = shapeOf({ startAt, endAt, allDay }, tz);
  return s ? { ...slotMaker(s, viewZone)(s.first), merged, allDay } : { ...base, merged, allDay: shape.allDay };
}

// 把一筆日程展開進 out，keys 同步記下排序用的毫秒——之後排序不必再把 ISO 字串讀回來
function expandInto(event, { from, to, limit = Infinity, tz }, out, keys) {
  const own = homeTz(event, tz), shape = shapeOf(event, own);
  if (!shape || limit <= 0) return;
  const view = zone(tz ? tz : own);
  const fromDate = from === undefined ? shape.first : dayNum(isoToZoned(from, tz)?.date);
  const toDate = to === undefined ? (limit === Infinity ? fromDate + 365 : HORIZON) : dayNum(isoToZoned(to, tz)?.date);
  if (!(fromDate <= toDate)) return;
  const lo = view.toMs(fromDate, 0), hi = view.toMs(toDate + 1, 0), base = out.length;
  // 全天比日期（含最後一天）；有時刻的結束那一刻不算，剛好零點結束的不會多佔一天
  const visible = (s, allDay) => (allDay ? s.lo <= toDate && s.hi >= fromDate : s.lo < hi && (s.hi > lo || (s.hi === s.lo && s.lo >= lo)));
  const prefix = (event.id ?? '') + '@';
  const add = (original, s, ev, allDay, isOverride) => {
    out.push({ event: ev, date: s.date, startAt: s.startAt, endAt: s.endAt, key: prefix + original, allDay, originalDate: original, overridden: isOverride });
    keys.push(allDay ? view.toMs(s.lo, 0) - 1 : s.lo); // 減一：同一天裡全天的排最前面
  };

  const make = slotMaker(shape, view), rule = event.recurrence ? compile(event.recurrence, shape.first, own) : null;
  const skip = event.exceptionDates?.length ? dateSet(event.exceptionDates, own) : null;
  const patches = event.overrides && typeof event.overrides === 'object' ? event.overrides : null;
  // 兩個時區最多差一天多，前後各多看兩天再用真正的時刻過濾。
  // 重複的日程一次就超過一年是壞掉的資料（匯入時開始變成 1970 年），只往前找一年，才不會每天疊上萬次把畫面卡死
  const firstDay = fromDate - (rule ? Math.min(shape.span, 366) : shape.span) - 2, lastDay = toDate + 2;
  const each = (n) => {
    const date = cachedDay(n);
    if (skip?.has(date) || patches?.[date]) return true;
    const s = make(n, date);
    if (visible(s, shape.allDay)) add(date, s, event, shape.allDay, false);
    return out.length - base < limit;
  };
  if (rule) walk(rule, firstDay, lastDay, each); else if (shape.first >= firstDay && shape.first <= lastDay) each(shape.first);
  const extras = event.extraDates?.length ? [...dateSet(event.extraDates, own)].map(dayNum).filter((n) => !inRule(rule, shape.first, n)) : [];
  for (const n of extras) if (n >= firstDay && n <= lastDay) each(n);
  if (patches) for (const [date, patch] of Object.entries(patches)) {
    const n = dayNum(date);
    // 規則改過以後，舊的改期可能已經對不到任何一次：留著資料但不顯示
    if (Number.isNaN(n) || !patch || skip?.has(date) || !(inRule(rule, shape.first, n) || extras.includes(n))) continue;
    const s = overridden(event, shape, make, n, patch, view, own);
    if (visible(s, s.allDay)) add(date, s, s.merged, s.allDay, true);
  }
}

function inRule(rule, first, n) {
  if (!rule) return n === first;
  let hit = false;
  walk(rule, n, n, () => { hit = true; });
  return hit;
}

function sorted(out, keys, limit = Infinity) {
  const n = keys.length;
  let inOrder = true, min = Infinity, max = -Infinity;
  for (let i = 0; i < n; i++) { const k = keys[i]; if (k < max) inOrder = false; else max = k; if (k < min) min = k; }
  let list = out;
  if (!inOrder && (max - min + 1) * n < Number.MAX_SAFE_INTEGER) {
    // 時刻與原本的位置合成一個數字，交給數字陣列排；比自訂比較函式快好幾倍，同時刻也維持原順序
    const packed = new Float64Array(n);
    for (let i = 0; i < n; i++) packed[i] = (keys[i] - min) * n + i;
    packed.sort();
    // 直接依索引讀回，省去逐項轉換的中間開銷。僅取前幾筆時也不必重排整份結果。
    const count = Number.isInteger(limit) && limit >= 0 ? Math.min(n, limit) : n;
    list = new Array(count);
    for (let i = 0; i < count; i++) list[i] = out[packed[i] % n];
  } else if (!inOrder) list = keys.map((_, i) => i).sort((a, b) => keys[a] - keys[b] || a - b).map((i) => out[i]);
  return list.length > limit ? list.slice(0, limit) : list;
}

/**
 * 展開一筆日程在 from～to（日期，含頭尾）之間的每一次；不重複的日程也可以丟進來。
 * 回傳照開始時間排：[{ event, date, startAt, endAt, key, allDay, originalDate, overridden }]
 * - date＝開始那天（以 tz 看）；跨日的日程如果在 from 之前就開始，date 會早於 from，要逐日畫格子用 occurrenceDays
 * - event：有單次改期時是併好欄位的新物件，否則就是原本那筆。時間一律看這一次的 startAt／endAt
 * - key＝日程 id@原本日期，每一次都不同，改期後也不變
 * - tz：畫面用的時區（預設日程自己的）；limit：最多幾次；沒給 to 但有 limit 時會一直往後找
 */
export function expand(event, options = {}) {
  const out = [], keys = [];
  expandInto(event, options, out, keys);
  return sorted(out, keys, options.limit);
}

/** 一次展開很多筆日程並照時間排好（同一天全天的在前）；選項同 expand，limit 是合計。刪除或封存的（deletedAt、archived）會略過。 */
export function expandAll(events, options = {}) {
  const out = [], keys = [];
  for (const event of events ?? []) if (event && !event.deletedAt && !event.archived) expandInto(event, options, out, keys);
  return sorted(out, keys, options.limit);
}

/** 從 after（ISO 或日期）起，下一次還沒開始的是哪一次；沒有回 null。 */
export function nextOccurrence(event, after, { tz } = {}) {
  const own = homeTz(event, tz), shape = shapeOf(event, own), view = tz ?? own, from = toMs(after, view), date = isoToZoned(after, view)?.date;
  if (!shape || !date) return null;
  // 已經開始但還沒結束的那幾次也會被展開，最多就是跨的天數加改期的次數
  const limit = shape.span + 4 + Object.keys(event.overrides ?? {}).length;
  return expand(event, { from: date, limit, tz }).find((o) => (o.allDay ? o.startAt >= date : toMs(o.startAt, own) >= from)) ?? null;
}

/** 這一次在畫面上佔哪幾天（以 tz 看）；from／to 可以把範圍外的天切掉。剛好零點結束的不算進隔天。 */
export function occurrenceDays(o, { tz, from, to } = {}) {
  const z = zone(tz ?? homeTz(o.event ?? o));
  let a, b;
  if (o.allDay || isDate(o.startAt)) { a = dayNum(o.startAt); b = Math.max(a, dayNum(o.endAt) || a); } else {
    const lo = toMs(o.startAt, z.name), hi = toMs(o.endAt, z.name);
    a = z.local(lo).day; b = z.local(hi > lo ? hi - 1 : lo).day;
  }
  if (from) a = Math.max(a, dayNum(from));
  if (to) b = Math.min(b, dayNum(to));
  return a <= b ? Array.from({ length: b - a + 1 }, (_, i) => dayStr(a + i)) : [];
}

/** 待辦也能放進行事曆與提醒：轉成像日程的物件，時間是期限（due＋dueTime），repeat 當重複規則。沒有期限回 null。 */
export function taskAsEvent(task, tz) {
  if (!isDate(task?.due)) return null;
  const timezone = task.timezone ?? tz, startAt = task.dueTime ? zonedToISO(task.due, task.dueTime, timezone) ?? task.due : task.due;
  // 完成一次會把期限移到下一次。剩餘次數也要往前走，否則「共三次」會一直重複。
  const repeat = task.repeat;
  const recurrence = repeat?.count && Array.isArray(task.doneLog) && task.doneLog.length
    ? { ...repeat, count:Math.max(1, repeat.count - task.doneLog.length) } : repeat ?? null;
  return { ...task, kind: 'task', startAt, endAt: startAt, timezone, allDay: isDate(startAt), recurrence, status: task.status === 'doing' ? 'started' : task.status === 'todo' || task.status === 'waiting' ? 'scheduled' : task.status, busy: 'free' };
}

/**
 * 待辦排進日曆的那一段（plannedAt 開始，長度是 estimate，沒估過先抓 30 分鐘）→ 佔時間、可以移動的一筆，和日程一起丟進排程函式。
 * 沒有排進日曆回 null。搬動之後用 movePatch 換回 { plannedAt }。
 */
export function taskBlock(task, tz) {
  const timezone = task?.timezone ?? tz, start = isDate(task?.plannedAt) ? NaN : toMs(task?.plannedAt, timezone);
  if (!Number.isFinite(start)) return null;
  const closed = task.status === 'done' || task.status === 'cancelled', length = +(task.estimate ?? task.estimateMinutes) || 30;
  return { ...task, kind: 'task', startAt: toISO(start, timezone), endAt: toISO(start + length * MIN, timezone), timezone, allDay: false, recurrence: null, status: closed ? task.status : 'scheduled', busy: 'busy', flexibility: 'flexible' };
}

// ── 改一次／之後都改／全部改 ────────────────────────────────

const without = (obj, keep) => { const o = Object.fromEntries(Object.entries(obj ?? {}).filter(([k]) => keep(k))); return Object.keys(o).length ? o : undefined; };
const tidy = (event) => { const e = { ...event }; for (const k of ['overrides', 'extraDates']) if (e[k] === undefined || (Array.isArray(e[k]) && !e[k].length)) delete e[k]; return e; };

// 整串往後挪 days 天時，規則裡的星期、日期也要跟著挪，不然改到週四的課還是出現在週三
function shiftRule(rule, first, days, tz) {
  const r = normalizeRule(rule, tz);
  if (!r || !days) return r;
  const to = first + days, { m, d } = fromDay(to);
  if (r.until) r.until = dayStr(dayNum(r.until) + days);
  if (r.freq === 'lunar-yearly') { const l = toLunar(dayStr(to)); if (l) r.lunar = { month: l.month, day: l.day, leap: l.leap }; return r; }
  if (r.byWeekday && !r.bySetPos && !r.byMonthDay) r.byWeekday = r.byWeekday.map((w) => ((w - 1 + days) % 7 + 7) % 7 + 1).sort((a, b) => a - b);
  else if (r.byWeekday?.length === 1 && r.bySetPos) {
    const f = fromDay(to), last = f.d + 7 > daysInMonth(f.y, f.m) && r.bySetPos.includes(-1);
    r.byWeekday = [weekdayOf(to)]; r.bySetPos = [last ? -1 : Math.ceil(f.d / 7)];
  } else if (r.byMonthDay?.length === 1 && !r.bySetPos) {
    const f = fromDay(to);
    r.byMonthDay = [r.byMonthDay[0] === -1 && f.d === daysInMonth(f.y, f.m) ? -1 : d];
  }
  if (r.byMonth?.length === 1 && r.freq === 'yearly') r.byMonth = [m];
  return r;
}

// 把「這一次改成什麼時間」換算成整串要挪幾天、改成幾點
function shiftSeries(event, shape, n, changes, own) {
  const { startAt, endAt, allDay, timezone, ...rest } = changes;
  if (startAt === undefined && endAt === undefined && allDay === undefined && timezone === undefined) return { ...event, ...rest };
  const tz = timezone ?? own, now = slotMaker(shape, zone(tz))(n);
  const next = shapeOf({ startAt: startAt ?? now.startAt, endAt: endAt ?? (startAt === undefined ? now.endAt : undefined) ?? endFor(shape, startAt, tz), allDay: allDay ?? (startAt !== undefined ? isDate(startAt) : shape.allDay) }, tz);
  if (!next) return { ...event, ...rest };
  const days = next.first - n, slot = slotMaker(next, zone(tz))(shape.first + days), move = (d) => dayStr(dayNum(d) + days);
  const out = { ...event, ...rest, startAt: slot.startAt, endAt: slot.endAt, allDay: next.allDay, recurrence: changes.recurrence !== undefined ? changes.recurrence : shiftRule(event.recurrence, shape.first, days, tz) };
  if (timezone) out.timezone = timezone;
  if (event.exceptionDates) out.exceptionDates = [...dateSet(event.exceptionDates, own)].map(move);
  if (event.extraDates) out.extraDates = [...dateSet(event.extraDates, own)].map(move);
  if (event.overrides) out.overrides = Object.fromEntries(Object.entries(event.overrides).filter(([d]) => isDate(d)).map(([d, p]) => [move(d), p]));
  return out;
}
const endFor = (shape, startAt, tz) => (isDate(startAt) ? dayStr(dayNum(startAt) + (shape.allDay ? shape.span : 0)) : toISO(toMs(startAt, tz) + (shape.allDay ? 60 * MIN : shape.length), tz));

/**
 * 修改重複日程。date＝要改的那一次的 originalDate，changes＝新的欄位（startAt／endAt 直接給那一次的新時間）。
 * scope：'one' 只改這次、'following' 這次與之後、'all' 全部（時間會換算成整串一起挪，規則裡的星期也跟著挪）。
 * 回傳 { update: 原日程的新內容, create: 需要另外新增的日程（沒有 id，只有 'following' 會有）| null }；date 不是這串裡的一次時回 null。
 * tz：使用者的時區，日程自己沒存 timezone 時才用得到。
 */
export function editSeries(event, date, changes, scope = 'one', { tz } = {}) {
  const own = homeTz(event, tz), shape = shapeOf(event, own), n = dayNum(date);
  if (!shape || Number.isNaN(n)) return null;
  // 沒有規則、只列出日期的（別家匯入的）也是一串，不能改到別次
  const rule = event.recurrence ? compile(event.recurrence, shape.first, own) : null, extras = dateSet(event.extraDates, own);
  if (!inRule(rule, shape.first, n) && !extras.has(date)) return null;
  if (!rule && !extras.size) return { update: { ...event, ...changes }, create: null };
  if (scope === 'one') return { update: { ...event, overrides: { ...event.overrides, [date]: { ...event.overrides?.[date], ...changes } } }, create: null };
  if (scope === 'all' || n === shape.first) return { update: tidy(shiftSeries(event, shape, n, changes, own)), create: null };
  const [before, after] = splitSeries(event, shape, rule, n, own), { id, ...rest } = after;
  return { update: before, create: tidy(shiftSeries(rest, shapeOf(rest, own), n, changes, own)) };
}

/** 刪除重複日程的一次／這次與之後／全部。回傳 { update: 新內容 | null }，null 表示整筆刪掉。 */
export function removeFromSeries(event, date, scope = 'one', { tz } = {}) {
  const own = homeTz(event, tz), shape = shapeOf(event, own), n = dayNum(date);
  const rule = shape && event.recurrence ? compile(event.recurrence, shape.first, own) : null, extras = shape ? dateSet(event.extraDates, own) : new Set();
  if (!shape || Number.isNaN(n) || (!rule && !extras.size) || scope === 'all' || (scope === 'following' && n <= shape.first)) return { update: null };
  if (scope === 'following') return { update: splitSeries(event, shape, rule, n, own)[0] };
  const update = tidy({ ...event, exceptionDates: [...dateSet([...asList(event.exceptionDates), date], own)].sort(), overrides: without(event.overrides, (d) => d !== date), extraDates: [...extras].filter((d) => d !== date) });
  return { update: expand(update, { limit: 1, tz }).length ? update : null };
}

// 從第 n 天切成前後兩串；次數限制要把前面用掉的扣掉
function splitSeries(event, shape, rule, n, own) {
  const date = dayStr(n), clean = rule && normalizeRule(event.recurrence, own), dates = (key, keep) => event[key] && [...dateSet(event[key], own)].filter(keep);
  let used = 0;
  if (rule && rule.count !== Infinity) walk(rule, shape.first, n - 1, () => { used++; });
  const part = (keep) => ({ exceptionDates: dates('exceptionDates', keep), overrides: without(event.overrides, keep), extraDates: dates('extraDates', keep) });
  const before = tidy({ ...event, ...part((d) => d < date), recurrence: clean && { ...clean, until: dayStr(n - 1), count: null } });
  const slot = slotMaker(shape, zone(own))(n);
  const after = tidy({ ...event, ...part((d) => d >= date), startAt: slot.startAt, endAt: slot.endAt, recurrence: clean && { ...clean, count: clean.count ? clean.count - used : null } });
  return [before, after];
}

/** 開始日不在規則裡時（週一建立「每週三」），把日程挪到第一個符合的日子；規則永遠不會發生回 null。 */
export function alignStart(event, { tz } = {}) {
  const own = homeTz(event, tz), shape = shapeOf(event, own), rule = shape && event.recurrence ? compile(event.recurrence, shape.first, own) : null;
  if (!rule) return shape ? event : null;
  let first = null;
  walk(rule, shape.first, HORIZON, (n) => { first = n; return false; });
  if (first === null) return null;
  if (first === shape.first) return event;
  const slot = slotMaker(shape, zone(own))(first);
  return { ...event, startAt: slot.startAt, endAt: slot.endAt };
}
