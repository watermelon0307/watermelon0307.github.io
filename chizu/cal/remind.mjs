// 提醒：每一次日程（或待辦）什麼時候要提醒、現在該響哪些。這裡只決定時間，怎麼響由畫面決定。
//
// 日程的 reminders:[{ offsetMinutes, channel }]：offsetMinutes＝開始前幾分鐘，0＝開始時，負數＝開始後。
// followUp:{ enabled, intervalMinutes, maxAttempts }：開始後還沒處理就再提醒，最多 maxAttempts 次（預設 2，上限 10）。
// 全天日程沒有時刻，從早上九點起算：「開始時」是當天九點，「提前 1 天」是前一天九點。
import { dayNum, dayStr, toMin, fromMin, isDate, asList } from './day.mjs';
import { zone, toMs, homeTz } from './tz.mjs';
import { expandAll, taskAsEvent, taskBlock } from './recur.mjs';
import { minutesText, dayName, dayClock } from './words.mjs';

const MIN = 60000;
export const ALL_DAY_AT = '09:00';
export const FOLLOW_UP = { intervalMinutes: 30, maxAttempts: 2, limit: 10 };

// ── 安靜時段 ─────────────────────────────────────────────

// 這一刻如果在安靜時段裡，回時段結束的毫秒；不在就回 null
function quietUntil(ms, quiet, z) {
  if (!quiet || quiet.on === false) return null;
  const a = toMin(quiet.from), b = toMin(quiet.to), { day, min } = z.local(ms);
  if (Number.isNaN(a) || Number.isNaN(b) || a === b) return null;
  const inside = a < b ? min >= a && min < b : min >= a || min < b;
  return inside ? z.toMs(day + (a > b && min >= a ? 1 : 0), b) : null;
}

/** 這個時刻（ISO）在不在安靜時段 { from:'23:00', to:'07:30' } 裡；quiet.on === false 表示關閉。 */
export const inQuiet = (at, quiet, tz) => quietUntil(toMs(at, tz), quiet, zone(tz)) !== null;

// ── 一次日程的全部提醒 ──────────────────────────────────────

// 日程開始了就不用再提醒；待辦的「進行中」不一樣，期限還沒到，只是不必再追問做了沒
const isClosed = (e) => e.status === 'done' || e.status === 'cancelled' || (e.status === 'started' && e.kind !== 'task');
const asOccurrence = (x) => (x?.event ? x : { event: x, startAt: x?.startAt, endAt: x?.endAt, allDay: x?.allDay ?? isDate(x?.startAt), key: `${x?.id ?? ''}@${String(x?.startAt).slice(0, 10)}` });

function startOf(occ, z, allDayAt) {
  return occ.allDay || isDate(occ.startAt) ? z.toMs(dayNum(occ.startAt), toMin(allDayAt)) : toMs(occ.startAt, z.name);
}

/**
 * 這一次的全部提醒，照時間排好。安靜時段裡的順延到時段結束，但順延後會晚於開始時間的（06:30 的飛機）照原時間提醒並標 urgent——
 * 開始了才說等於沒說。critical 的一律不延。追問一律順延，而且好幾次擠在同一刻時只留最後一次，不會一早連響。
 */
function planOf(item, { tz, quiet, allDayAt = ALL_DAY_AT, defaults = [] }) {
  const occ = asOccurrence(item), { event } = occ;
  if (!event || isClosed(event) || event.deletedAt) return [];
  const z = zone(tz ?? homeTz(event)), start = startOf(occ, z, allDayAt);
  if (!Number.isFinite(start)) return [];
  const list = Array.isArray(event.reminders) ? event.reminders : defaults, chase = event.followUp?.enabled && event.status !== 'started' ? event.followUp : null, raw = new Map(), channel = list.find((r) => r?.channel)?.channel ?? 'notification';
  for (const r of list) { const n = Math.round(+r?.offsetMinutes); if (Number.isFinite(n) && !raw.has(n)) raw.set(n, { kind: n > 0 ? 'before' : 'start', offsetMinutes: n, channel: r.channel ?? 'notification', name: n > 0 ? 'before' + n : 'start' + (n ? -n : '') }); }
  // 開了追問就一定要有「開始時」那一次，不然第一次出聲就是在追問
  if (chase && !raw.has(0)) raw.set(0, { kind: 'start', offsetMinutes: 0, channel, name: 'start' });
  const out = [...raw.values()], every = Math.max(1, Math.round(+chase?.intervalMinutes) || FOLLOW_UP.intervalMinutes), attempts = Math.min(FOLLOW_UP.limit, Math.max(1, Math.round(+chase?.maxAttempts) || FOLLOW_UP.maxAttempts));
  if (chase) for (let i = 1; i <= attempts; i++) out.push({ kind: 'followup', offsetMinutes: -every * i, channel, name: 'followup' + i, attempt: i, attempts });
  // 鍵帶著開始時間：會議從兩點改到四點，新的時間要再提醒一次
  const stamp = Math.round(start / MIN), timed = out.map((r) => {
    const planned = start - r.offsetMinutes * MIN, until = event.priority === 'critical' ? null : quietUntil(planned, quiet, z), useless = until !== null && r.kind !== 'followup' && until > start && !quiet.strict;
    const quietNow = quietUntil(planned, quiet, z) !== null;
    return { ...r, planned, at: until === null || useless ? planned : until, urgent: quietNow && (useless || event.priority === 'critical'), deferred: until !== null && !useless, start, z, occ, key: `${occ.key}#${r.name}#${stamp}` };
  });
  const byTime = new Map();
  for (const r of timed.sort((a, b) => a.at - b.at || a.planned - b.planned)) byTime.set(r.at, r);
  return [...byTime.values()];
}

// ── 文字 ────────────────────────────────────────────────

// 顯示用的一句話。now 是現在（或預計提醒的那一刻），「30 分鐘後」才會跟實際情況一致
function lineOf(r, now) {
  // 待辦有期限的說「到期」；只是排進日曆的說「開始」
  const { z, occ, start } = r, task = occ.event.kind === 'task', ends = task && !!occ.event.due, will = ends ? '到期' : '開始', today = dayStr(z.local(now).day), date = dayStr(z.local(start).day), left = Math.round((start - now) / MIN);
  if (occ.allDay || isDate(occ.startAt)) return dayName(occ.startAt, today) + (ends ? '到期' : '');
  const clock = fromMin(z.local(start).min);
  const when = dayClock(date, today, clock), past = date === today ? clock : when;
  if (r.kind === 'followup') return `${past} ${ends ? '就到期了，做完了嗎' : task ? '排好要做的，開始了嗎' : '就開始了，去了嗎'}`;
  if (left > 180 || (left > 0 && date !== today)) return `${when} ${will}`;
  return left > 0 ? `${minutesText(left)}後${will}` : left > -2 ? `現在${will}` : `${left > -180 ? minutesText(-left) + '前' : past + ' '}${will}了`;
}

const publish = (r, now) => ({
  key: r.key, event: r.occ.event, occurrence: r.occ, kind: r.kind, at: r.z.iso(r.at), offsetMinutes: r.offsetMinutes, channel: r.channel, startAt: r.occ.startAt, endAt: r.occ.endAt,
  attempt: r.attempt ?? 0, attempts: r.attempts ?? 0, urgent: r.urgent, deferred: r.deferred, lateMinutes: Math.max(0, Math.round((now - r.at) / MIN)), text: lineOf(r, now)
});

// 白天錯過、剛好在安靜時段才輪到的（半夜打開 App）：能等到時段結束的就等，等下去會來不及的才現在說
function catchUp(r, t, quiet) {
  const until = r.urgent ? null : quietUntil(t, quiet, r.z);
  if (until === null) return r;
  const hurry = r.occ.event.priority === 'critical' || (!quiet.strict && r.kind !== 'followup' && t < r.start && until > r.start);
  return hurry ? { ...r, urgent: true } : null;
}

// ── 對外 ────────────────────────────────────────────────

const reader = (set) => (set?.has ? (k) => set.has(k) : Array.isArray(set) ? (k) => set.includes(k) : (k) => !!set && k in set);
const entries = (m) => (m instanceof Map ? [...m] : Object.entries(m ?? {}));

/**
 * 現在（now）該響的提醒，照時間排。每一次日程最多回一個：錯過好幾個時只說最新的那個，舊的不補響。
 * 選項：now（必填，ISO）、fired（已經響過的 key：Set、Map、陣列或物件）、quiet:{ from, to, on?, strict? }、tz、
 *   defaults（日程沒有設定 reminders 時用的預設）、allDayAt（預設 '09:00'）、snoozed:{ [key]: ISO }（按過「等一下再提醒」的）、
 *   maxLateMinutes（已經開始的，過了多久就不再補提醒，預設 1440）。quiet.strict:true＝安靜時段裡一律順延，不管來不來得及。
 * 回傳 [{ key, event, occurrence, kind:'before'|'start'|'followup', at, offsetMinutes, channel, startAt, endAt,
 *         attempt, attempts, urgent, deferred, lateMinutes, text }]。urgent＝在安靜時段裡也該響；text 例如「30 分鐘後開始」。
 * 顯示之後把 key 放進 fired；追問（followup）會一直來到最多次數，或日程狀態變成 started／done／cancelled。
 */
export function due(occurrences, { now, fired, snoozed, maxLateMinutes = 1440, ...options } = {}) {
  const t = toMs(now, options.tz), done = reader(fired), naps = new Map(entries(snoozed).map(([k, v]) => [k, toMs(v, options.tz)])), out = [];
  if (!Number.isFinite(t)) throw new Error('提醒需要知道現在時間（now）');
  for (const occ of occurrences ?? []) {
    const plan = planOf(occ, options), nap = Math.max(-Infinity, ...plan.map((r) => naps.get(r.key) ?? -Infinity));
    if (nap > t) continue; // 使用者說等一下再說，這段時間連追問都不要出聲
    // 幾點再提醒是使用者自己選的，在安靜時段裡也照響
    if (nap > -Infinity) { const r = plan.find((x) => naps.get(x.key) === nap); plan.push({ ...r, at: nap, deferred: false, urgent: quietUntil(nap, options.quiet, r.z) !== null, key: `${r.key}~${Math.round(nap / MIN)}` }); plan.sort((a, b) => a.at - b.at); }
    const passed = plan.filter((r) => r.at <= t), last = passed[passed.length - 1];
    if (!last || done(last.key) || (last.start <= t && t - last.at > maxLateMinutes * MIN)) continue;
    const ring = catchUp(last, t, options.quiet);
    if (ring) out.push(ring);
  }
  return out.sort((a, b) => a.at - b.at).map((r) => publish(r, t));
}

/** from～to（ISO）之間預計會響的全部提醒，照時間排；給倒數計時、背景推播排程與「接下來」清單用。欄位同 due。 */
export function reminders(occurrences, { from, to, fired, ...options } = {}) {
  const a = toMs(from, options.tz), b = to === undefined ? Infinity : toMs(to, options.tz), done = reader(fired);
  return (occurrences ?? []).flatMap((o) => planOf(o, options)).filter((r) => r.at >= a && r.at <= b && !done(r.key)).sort((x, y) => x.at - y.at).map((r) => publish(r, r.at));
}

/**
 * 直接給日程與待辦（還沒展開的），回 from～to 之間的提醒。會自己多展開幾天，「提前一週」這種才不會漏掉。
 * 待辦的提醒從期限（due、dueTime、repeat）算起；沒有期限但排進日曆的（plannedAt）從排定的時間算起，已經在做的就不用再叫。
 */
export function remindersFor(items, { from, to, ...options } = {}) {
  const { tz } = options, list = (items ?? []).map((x) => (x?.kind === 'task' ? taskAsEvent(x, tz) ?? (x.status === 'doing' ? null : taskBlock(x, tz)) : x)).filter(Boolean), all = list.flatMap((e) => [...asList(e.reminders ?? options.defaults), ...Object.values(e.overrides ?? {}).flatMap((p) => asList(p?.reminders))]);
  const ahead = Math.max(0, ...all.map((r) => +r?.offsetMinutes || 0)), behind = Math.max(0, ...list.map((e) => (e.followUp?.enabled ? (+e.followUp.intervalMinutes || FOLLOW_UP.intervalMinutes) * FOLLOW_UP.limit : 0)), ...all.map((r) => -r?.offsetMinutes || 0));
  const z = zone(tz ?? homeTz(list[0])), day = (ms) => z.local(ms).day, a = toMs(from, tz), b = toMs(to, tz);
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('要給提醒的時間範圍（from、to）');
  return reminders(expandAll(list, { from: dayStr(day(a - behind * MIN) - 1), to: dayStr(day(b + ahead * MIN) + 1), tz }), { from, to, ...options });
}
