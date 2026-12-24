// 把一段「什麼時候」算成真正的日期與時刻。說不準的不擅自決定：留 null，給建議，並產生要問的問題。
import { R } from './fold.mjs';
import { nextWeekday, weekShift } from './dates.mjs';
import { toMinutes, suggestTimes, dayKind } from './clock.mjs';
import { firstDate, datesBetween, makeRule, WORKDAYS } from './repeat.mjs';
import { addDays, addMonths, mondayOf, weekday, weekdayName, clockText, toMin, diffDays, dateLabel, timeLabel, monthLast } from './env.mjs';
import { MORNING_WORD, EVENING_WORD, ALL_DAY_WORD } from './lexicon.mjs';

const DAY = 1440;
const choice = (value, label) => ({ label, value });

// ---- 幾點 ----
const guess = (h, title) => (MORNING_WORD.test(title) && h >= 4 && h < 12 ? 'am' : EVENING_WORD.test(title) && h >= 4 ? 'pm' : h <= 6 ? 'pm' : 'am');
/**
 * 沒說早上晚上的時刻 → 當天第幾分鐘。
 * after：同一天前一件事的時間，要比它晚；next：從現在起最近的那一次（提醒用）；passed：說的是今天，現在幾點。
 */
export function minutesOf(clock, { title = '', after = null, next = null, passed = null } = {}) {
  const sure = toMinutes(clock);
  if (sure !== null) return { min: sure, sure: true };
  const am = clock.h * 60 + clock.m, both = [am, am + 720], floor = after ?? next;
  const later = floor === null ? undefined : both.find((m) => m > floor), hinted = guess(clock.h, title) === 'am' ? am : am + 720;
  if (after !== null && later !== undefined) return { min: later, sure: true };
  const other = hinted === am ? am + 720 : am, said = MORNING_WORD.test(title) || EVENING_WORD.test(title);
  // 下午說「七點叫我起床」是明天早上，不是今天晚上；說了「今天」才往後找
  if (next !== null && later !== undefined && !(said && passed === null)) return { min: later, sure: true };
  // 下午才說「今天七點停電」：早上那個已經過了，講的是晚上
  if (passed !== null && !said && hinted <= passed && other > passed) return { min: other, sure: true };
  return { min: hinted, sure: clock.h <= 6 || clock.h >= 9 || said, other };
}
// 開始時刻沒說早晚、結束說了：「2 點到下午 4 點」要選得比結束早，而且最靠近
function startBefore(clock, endClock, opts) {
  const end = endClock && toMinutes(endClock), am = clock.h * 60 + clock.m;
  if (toMinutes(clock) !== null || !end || !endClock.part) return minutesOf(clock, opts);
  const fit = [am + 720, am].find((m) => m < end);
  return fit === undefined ? minutesOf(clock, opts) : { min: fit, sure: true };
}
function endMinutes(clock, start) {
  const fixed = toMinutes(clock), list = fixed !== null ? [fixed] : [clock.h * 60 + clock.m, clock.h * 60 + clock.m + 720];
  for (const base of [0, DAY]) for (const m of list) if (m + base > start) return m + base;
  return start + 60;
}
// 「八點以後」「九點以前結束」是範圍不是時刻：八點以後多半指晚上
function limitMinutes(clock, isEnd) {
  const fixed = toMinutes(clock);
  if (fixed !== null) return Math.min(fixed, DAY - 1);
  return clock.h * 60 + clock.m + (isEnd || clock.h <= 8 ? 720 : 0);
}

const MEALS = [[R`早午餐|brunch`, ['10:00', '10:30', '11:00']], [R`早餐|breakfast`, ['07:30', '08:00', '08:30']], [R`午餐|中餐|lunch`, ['12:00', '12:30', '13:00']], [R`下午茶`, ['14:30', '15:00', '15:30']], [R`晚餐|晚飯|dinner`, ['18:00', '18:30', '19:00']], [R`宵夜|消夜`, ['21:30', '22:00', '22:30']]];
const NO_MEAL = R`(?:早餐|早午餐)店|(?:買|訂|做|準備|吃完)(?:早|午|晚)餐`;
function mealTime(title) {
  if (NO_MEAL.test(title)) return null;
  for (const [re, suggest] of MEALS) { const m = re.exec(title); if (m) return { at: [m.index, m.index + m[0].length], suggest }; }
  return null;
}

// ---- 哪一天 ----
const DUE_IN_SPAN = { week: (a, today) => (addDays(a, 4) >= today ? addDays(a, 4) : addDays(a, 6)), weekend: (a) => a };
const SPAN_ASK = { week: '這一週的哪一天？', weekend: '週六還是週日？', month: '這個月的哪一天？', year: '那一年的哪一天？', days: '這段時間的哪一天？' };
const daysIn = (a, b, env) => { const from = a < env.today ? env.today : a, out = []; for (let d = from; d <= b && out.length < 7; d = addDays(d, 1)) out.push(d); return out; };
const dayChoices = (list, env) => list.map((d) => choice(d, dateLabel(d, env)));

function fromSpan(span, env, kind, ahead) {
  const days = daysIn(span.a, span.b, env), ask = { field: 'date', text: SPAN_ASK[span.unit], options: dayChoices(days, env) };
  // 待辦要有期限才排得進去：一週的事算到週五，一個月的事算到月底
  // 「六月以前」「下週前」：那段時間開始以前就要好
  if (kind === 'task' && ahead && addDays(span.a, -1) >= env.today) return { date: addDays(span.a, -1), asks: [ask] };
  if (kind === 'task') { const d = DUE_IN_SPAN[span.unit]?.(span.a, env.today) ?? span.b; return { date: d < env.today ? span.b : d, asks: [ask] }; }
  return { date: span.unit === 'weekend' ? span.date : null, asks: [ask] };
}
function fromToken(tok, env, base) {
  if (tok.say === 'base') return { date: addDays(base ?? env.today, tok.shift), asks: [] };
  const say = (text, days) => ({ field: 'date', text, options: dayChoices([...new Set(days.filter(Boolean))], env) });
  if (tok.bad) {
    const m = /(\d+)\D+(\d+)/.exec(tok.bad), last = m && +m[1] >= 1 && +m[1] <= 12 ? monthLast(env.y + (+m[1] < env.m ? 1 : 0), +m[1]) : monthLast(env.y, env.m);
    return { date: null, asks: [say(`沒有「${tok.raw ?? tok.bad}」這一天，要改成哪天？`, [last, addDays(last, 1)])] };
  }
  if (tok.mismatch) {
    const near = addDays(tok.date, ((tok.mismatch - weekday(tok.date) + 10) % 7) - 3);
    return { date: tok.date, asks: [say(`${dateLabel(tok.date, env)}不是${weekdayName(tok.mismatch)}，要排哪一天？`, [tok.date, near])] };
  }
  if (tok.other) return { date: tok.date, asks: tok.other === tok.date ? [] : [say('兩個日期對不起來，要排哪一天？', [tok.date, tok.other])] };
  if (tok.passed) return { date: tok.date, asks: [say(`${+tok.passed.slice(5, 7)}/${+tok.passed.slice(8)} 已經過了，是要記在今年，還是指明年？`, [tok.date, tok.passed])] };
  // 凌晨還沒睡的人說「明天」，常常是指天亮之後的今天
  if (tok.say === 'rel' && tok.date === addDays(env.today, 1) && env.now < 240) return { date: tok.date, asks: [say('現在還沒天亮，「明天」是指哪一天？', [env.today, tok.date])] };
  return { date: tok.date, asks: [] };
}
const endOf = (tok, start) => (!tok ? null : tok.say === 'day' && start ? firstDate(makeRule('monthly', 1, { byMonthDay: [tok.day] }), start) : tok.say === 'base' ? addDays(start, tok.shift) : tok.t === 'span' ? tok.b : tok.date && tok.date < start ? addMonths(tok.date, tok.say === 'weekday' ? 0 : 12) : tok.date);

// ---- 重複 ----
function limitRule(rule, w, first, env) {
  const out = { ...rule }, until = w.until ?? (w.repeat && w.endDateTok) ?? null;
  if (until) out.until = until.b ?? until.date;
  else if (w.since?.t === 'span' && w.since.unit !== 'year' && w.since.lead !== 'from' && w.since.tail !== 'start') out.until = w.since.b;
  if (w.count) out.count = w.count;
  if (w.streak) out.count = w.streak.unit === 'day' || w.streak.unit === 'week' ? w.streak.n : null;
  if (w.period && !out.until) {
    const { n, unit } = w.period, end = unit === 'day' ? addDays(first, n) : unit === 'week' ? addDays(first, n * 7) : addMonths(first, Math.round(n * (unit === 'year' ? 12 : 1)));
    out.until = addDays(end, -1);
  }
  return out;
}
// 「週末不要」對每天的事是換成平日；「除了下週」是跳過那幾次
function applyExcept(rule, excepts, first, env) {
  let out = rule;
  const skipped = [];
  for (const tok of excepts) {
    const days = tok.t === 'weekdays' ? tok.days : tok.t === 'span' && tok.unit === 'weekend' && !tok.fixed ? [6, 7] : tok.t === 'date' && tok.say === 'weekday' && !tok.prefix ? [tok.wd] : null;
    if (days && (out.freq === 'daily' || out.freq === 'weekly')) {
      const keep = (out.freq === 'daily' ? [1, 2, 3, 4, 5, 6, 7] : out.byWeekday ?? [1, 2, 3, 4, 5, 6, 7]).filter((d) => !days.includes(d));
      if (keep.length && out.interval === 1) { out = { ...out, freq: 'weekly', byWeekday: keep }; continue; }
    }
    if (tok.t === 'date' && tok.date) skipped.push(...datesBetween(out, first, tok.date, tok.endDate ?? tok.date, env));
    else if (tok.t === 'span') skipped.push(...datesBetween(out, first, tok.a, tok.b, env));
  }
  return { rule: out, skipped: [...new Set(skipped)].sort() };
}
const TWICE = { 2: [[1, 4], [2, 5], [6, 7]], 3: [[1, 3, 5], [2, 4, 6]], 4: [[1, 2, 4, 5], [1, 3, 5, 7]], 5: [WORKDAYS] };
const daysLabel = (days) => '週' + days.map((d) => weekdayName(d).slice(1)).join('、');
function repeatAsk(w, rule) {
  const { need, times } = w.repeat ?? {};
  if (need === 'monthEnd') return { field: 'recurrence', text: `不是每個月都有 ${Math.max(...rule.byMonthDay)} 號，沒有的月份怎麼辦？`, options: [choice({ ...rule, byMonthDay: [...rule.byMonthDay.filter((d) => d <= 28), -1] }, '用那個月的最後一天'), choice(rule, '那個月跳過')] };
  if (need === 'gap') return { field: 'recurrence', text: `是隔 ${rule.interval - 1} 天，還是每 ${rule.interval - 1} 天一次？`, options: [choice(rule, `中間空 ${rule.interval - 1} 天`), choice({ ...rule, interval: rule.interval - 1 }, `每 ${rule.interval - 1} 天一次`)] };
  // 沒說「每」的「週六日」，可能只是這個週末
  if (w.weekdays && !w.weekdays.prefix && !w.until && !w.count && String(rule.byWeekday) === '6,7') return { field: 'recurrence', text: '是每週六、日，還是只有這個週末？', options: [choice(rule, '每週六、日'), choice({ ...rule, until: w.weekend }, '只有這個週末')] };
  if (need === 'weekday' && !rule.byWeekday) {
    const sets = times ? TWICE[times] ?? [] : [1, 2, 3, 4, 5, 6, 7].map((d) => [d]);
    return { field: 'recurrence', text: times ? `每週 ${times} 次要排在哪幾天？` : '每週的哪一天？', options: sets.map((days) => choice({ ...rule, byWeekday: days }, daysLabel(days))) };
  }
  return null;
}
// 「下週一到週三出差」「週六日露營」：連著的幾天是一整段；「下週一三五早上」只有那一週，不是每週
function settleWeekdays(w, env, title) {
  const { days, prefix } = w.weekdays ?? {};
  if (!days) return w;
  const monday = prefix ? addDays(mondayOf(env.today), 7 * weekShift(prefix)) : null, inRow = days.every((d, k) => !k || d === (days[k - 1] % 7) + 1), at = (k) => (monday ? addDays(monday, days[k] - 1 + (k && days[k] < days[0] ? 7 : 0)) : null);
  if (!w.clock && !w.part && inRow && ALL_DAY_WORD.test(title)) { const date = at(0) ?? nextWeekday(env.today, days[0]); return { ...w, weekdays: null, date: { t: 'date', say: 'block', date, endDate: addDays(date, days.length - 1) } }; }
  return monday ? { ...w, since: { t: 'date', date: monday }, until: w.until ?? { t: 'date', date: at(days.length - 1) } } : w;
}
function ruleOf(w) {
  if (w.repeat) return w.repeat.rule;
  if (w.streak) return w.streak.unit === 'day' ? makeRule('daily') : w.streak.unit === 'week' ? makeRule('weekly', 1, w.weekday ? { byWeekday: [w.weekday] } : {}) : null;
  if (w.weekdays) return makeRule('weekly', 1, { byWeekday: w.weekdays.days });
  return null;
}
/** 每天幾點的第一次：今天的時間已經過了就從下一次開始。 */
function firstTime(rule, w, env, startMin) {
  const from = w.since?.date ?? w.since?.a ?? env.today, begin = from < env.today && !w.since?.sure ? env.today : from;
  const first = firstDate(rule, begin, env);
  return first === env.today && startMin !== null && startMin <= env.now ? firstDate(rule, addDays(first, 1), env) : first;
}

// ---- 全部合起來 ----
const partSoonest = (part, env) => { const list = suggestTimes(part, env, -1); return toMin(list[list.length - 1]); };
const isPast = (w, env) => w.part && partSoonest(w.part, env) <= env.now;

function chooseDate(w, env, { kind, prev }, clockMin) {
  if (w.date) return { ...fromToken(w.date, env, prev?.date), explicit: true };
  if (w.span) return { ...fromSpan(w.span, env, kind, w.ahead), explicit: true };
  const timed = clockMin !== null || w.part || w.soon;
  if (prev?.date) {
    // 前一件沒說日期（今天晚上十點），這一件的時刻比較早，就是隔天
    const back = clockMin !== null && prev.startMin !== null && prev.startMin !== undefined && clockMin <= prev.startMin;
    if (!back) return { date: prev.date, asks: [], carried: true };
    if (!prev.explicit) return { date: addDays(prev.date, 1), asks: [], carried: true };
    return { date: prev.date, asks: [{ field: 'date', text: '這件比前一件早，是同一天還是隔天？', options: dayChoices([prev.date, addDays(prev.date, 1)], env) }], carried: true };
  }
  if (!timed) return { date: null, asks: [] };
  const past = clockMin !== null ? clockMin <= env.now : isPast(w, env);
  return { date: past ? addDays(env.today, 1) : env.today, asks: [] };
}

function fuzzyStart(w, env, date, title, phrase) {
  if (w.soon) { const base = Math.ceil((env.now + 1) / 30) * 30, list = [base, base + 30, base + 60].filter((m) => m < DAY); return { field: 'start', phrase, suggest: (list.length > 1 ? list : [DAY - 30, DAY - 1]).map(clockText) }; }
  if (w.part) return { field: 'start', phrase, suggest: suggestTimes(w.part, env, date === env.today && !isPast(w, env) ? env.now : -1) };
  return null;
}
function wholeDays(w, date, title, kind) {
  if (kind !== 'event' || w.clock || w.moment || w.part || w.soon || w.after === 'clock') return null;
  const n = w.days ?? (w.period?.unit === 'day' && !w.repeat ? w.period.n : null);
  if (n) return { endDate: date && addDays(date, n - 1), days: n };
  if (date && w.endDate) return { endDate: endOf(w.endDate, date) };
  if (date && w.date?.endDate) return { endDate: w.date.endDate };
  if (date && !w.repeat && w.endDateTok) return { endDate: endOf(w.endDateTok, date) };
  return ALL_DAY_WORD.test(title) && !w.length ? { endDate: date } : null;
}

/**
 * w：組好的「什麼時候」；ctx：{ kind, title, phrase, prev:{ date, startMin, explicit } }
 * 回 { date, endDate, start, end, durationMin, allDay, recurrence, exceptionDates, fuzzy, due, dueTime, asks, notBefore, notAfter, startMin, explicit }
 */
export function resolve(raw, env, ctx) {
  const { kind, title } = ctx, w = settleWeekdays(raw, env, title);
  const out = { date: null, endDate: null, start: null, end: null, durationMin: null, allDay: false, recurrence: null, exceptionDates: [], fuzzy: [], due: null, dueTime: null, asks: [], notBefore: null, notAfter: null, startMin: null, explicit: !!(w.date || w.span) };
  if (w.moment) return fromMoment(out, w, env, kind);
  const time = readStart(w, env, ctx, out);
  const rule = ruleOf(w);
  if (rule) applyRule(out, rule, w, env, time, ctx);
  else if (!(w.repeat && w.repeat.need === 'finer')) Object.assign(out, pickDay(w, env, ctx, time, out));
  if (w.repeat?.need === 'finer') out.asks.push({ field: 'recurrence', text: '重複最密是每天一次，要改成每天嗎？', options: [choice(makeRule('daily'), '每天'), choice(null, '只要這一次')] });
  if (kind === 'task') return asTask(out, w, time, env, ctx);
  fillTime(out, w, env, ctx, time);
  return out;
}

function fromMoment(out, w, env, kind) {
  const at = env.now + w.moment.min, date = addDays(env.today, Math.floor(at / DAY)), time = clockText(at);
  Object.assign(out, { date, explicit: true });
  // 「半小時內回電」是期限，「半小時後開會」是開始
  if (kind === 'task') return Object.assign(out, { due: date, dueTime: time });
  Object.assign(out, { start: time, startMin: at % DAY });
  return kind === 'event' ? setEnd(out, at % DAY + (w.length ?? env.prefs.defaultDuration)) : out;
}

function readStart(w, env, { title, prev, kind }, out) {
  if (w.endBy && w.endClock) { out.notAfter = clockText(limitMinutes(w.endClock, true)); return null; }
  if (!w.clock) return null;
  if (w.endBy) { out.notAfter = clockText(limitMinutes(w.clock, true)); return null; }
  if (w.after === 'clock') { out.notBefore = clockText(limitMinutes(w.clock, false)); return null; }
  const noDate = !w.date && !w.span && !w.repeat && !w.weekdays && !w.streak, sameDay = prev?.startMin !== undefined && prev?.startMin !== null && (noDate || (w.date?.date && w.date.date === prev.date));
  const opts = { title, after: sameDay && !EVENING_WORD.test(title) ? prev.startMin : null, next: (kind === 'reminder' || w.deadline) && (noDate ? !prev?.date : w.date?.date === env.today) ? env.now : null, passed: w.date?.date === env.today ? env.now : null };
  return startBefore(w.clock, w.endClock, opts);
}
function applyRule(out, rule, w, env, time, { kind, title }) {
  const loose = w.excepts?.length ? applyExcept(rule, w.excepts, env.today, env) : { rule, skipped: [] };
  const unknown = w.repeat?.need === 'date';
  let first = unknown ? null : firstTime(loose.rule, w, env, time ? time.min % DAY : isPast(w, env) ? 0 : null);
  const gone = w.excepts?.length && first ? applyExcept(rule, w.excepts, first, env).skipped : [];
  if (gone.includes(first)) first = datesBetween(loose.rule, first, first, addMonths(first, 36), env).find((d) => !gone.includes(d)) ?? first; // 第一次剛好是不要的那天，就從真的會有的那次開始
  out.recurrence = limitRule(loose.rule, w, first ?? env.today, env);
  out.date = first && time && time.min >= DAY ? addDays(first, 1) : first;
  out.exceptionDates = gone.filter((d) => d > first);
  const ask = repeatAsk({ ...w, weekend: first && addDays(first, 7 - weekday(first)) }, out.recurrence);
  if (ask) out.asks.push(ask);
  if (unknown) out.asks.push({ field: 'date', text: '是哪一天？', options: [] });
  if (kind === 'event' && !time && !w.part && !w.length && ALL_DAY_WORD.test(title) && first) { out.allDay = true; out.endDate = first; }
  out.explicit = true;
}
function pickDay(w, env, ctx, time, out) {
  const at = time ? time.min : null, day = chooseDate(w, env, ctx, at), whole = wholeDays(w, day.date, ctx.title, ctx.kind);
  const got = { date: day.date, asks: [...out.asks, ...day.asks], explicit: !!day.explicit };
  if (whole) { Object.assign(got, { allDay: !!day.date || !!whole.days, endDate: whole.endDate ?? null }); return got; }
  if (at !== null && at >= DAY && got.date) got.date = addDays(got.date, Math.floor(at / DAY));
  // 「1/8 到 1/10 早上九點」：好幾天、每天同一個時間
  const last = w.date?.endDate ?? (w.endDate ? endOf(w.endDate, day.date) : null);
  if (last && day.date && last > day.date && time) got.recurrence = { ...makeRule('daily'), until: last };
  return got;
}

function setEnd(out, endMin) {
  out.end = clockText(endMin); out.durationMin = endMin - out.startMin;
  if (out.date) out.endDate = addDays(out.date, Math.floor(endMin / DAY));
  return out;
}
function fillTime(out, w, env, { kind, title, phrase }, time) {
  if (time) {
    out.startMin = time.min % DAY; out.start = clockText(time.min);
    if (time.other !== undefined && !time.sure) out.asks.push({ field: 'start', text: `是${timeLabel(clockText(time.min))}，還是${timeLabel(clockText(time.other))}？`, options: [time.min, time.other].map((m) => choice(clockText(m), timeLabel(clockText(m)))) });
    if (kind === 'event') fillEnd(out, w, env);
    return;
  }
  if (out.allDay) return;
  if (w.length) out.durationMin = w.length;
  if (w.endClock && !w.endBy && kind === 'event') { fillEndOnly(out, w, env); return; }
  const fuzzy = fuzzyStart(w, env, out.date, title, phrase) ?? mealFuzzy(out, title);
  if (fuzzy) out.fuzzy.push(fuzzy);
}
/** 「今晚加班到九點」：只知道結束。結束先填好，開始給幾個往前推的建議。 */
function fillEndOnly(out, w, env) {
  const kind = dayKind(w.part), sure = toMinutes(w.endClock), today = out.date === env.today, end = sure ?? minutesOf(w.endClock, { next: today ? env.now : null }).min, floor = today ? env.now : -1;
  out.end = clockText(end);
  if (out.date) out.endDate = addDays(out.date, Math.floor(end / DAY));
  if (w.length) { out.startMin = Math.max(0, end - w.length); out.start = clockText(out.startMin); return; }
  const near = today && end - floor <= 240 && end > floor ? [Math.ceil((floor + 1) / 30) * 30] : [], from = kind === 'am' || !kind ? 0 : kind === 'pm' ? 720 : 1080;
  const list = [...near, ...[180, 120, 60].map((n) => end - n)].filter((m) => m > floor && m < end && m >= from);
  out.fuzzy.push({ field: 'start', phrase: `到${timeLabel(out.end)}`, suggest: [...new Set((list.length ? list : [end - 60]).slice(0, 3).map(clockText))].sort() });
}
const mealFuzzy = (out, title) => { const meal = out.date || out.recurrence ? mealTime(title) : null; return meal && { field: 'start', phrase: title.slice(...meal.at), meal: meal.at, suggest: meal.suggest }; };
function fillEnd(out, w, env) {
  const start = out.startMin;
  if (w.endClock && w.endDateTok && out.date) {
    const last = endOf(w.endDateTok, out.date), fixed = toMinutes(w.endClock), min = fixed ?? minutesOf(w.endClock).min, total = diffDays(out.date, last) * DAY + min;
    if (total > start) return setEnd(out, total);
  }
  if (w.endClock) return setEnd(out, endMinutes(w.endClock, start));
  return setEnd(out, start + (w.length ?? (w.days ? w.days * DAY : env.prefs.defaultDuration)));
}

// 待辦：日期就是期限；「下午三點前」的時刻放在 dueTime，不當成開始
function asTask(out, w, time, env, { phrase }) {
  if (time) out.dueTime = clockText(time.min);
  if (!time && w.part && w.deadline) out.dueTime = suggestTimes(w.part, env, -1)[0];
  else if (!time && w.part) { const f = fuzzyStart(w, env, out.date, '', phrase); if (f) out.fuzzy.push(f); }
  if (w.length) out.durationMin = w.length;
  out.due = out.date;
  return out;
}
