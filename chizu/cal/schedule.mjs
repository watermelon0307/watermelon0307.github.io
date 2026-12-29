// 排程：找衝突、找空檔、看每天多滿。安排新的事（suggest、backward）在 plan.mjs，調整已經排好的（rearrange…）在 adjust.mjs，都從這裡匯出。
//
// 共用選項（都可省略，但 from 和 now 至少要有一個）：
//   tz           用哪個時區看「一天」，預設第一筆日程的時區
//   now          ISO；給了就不會排在這之前　　lead 至少幾分鐘後才開始（預設 0；自動安排時 10）
//   from, to     日期（整天，to 含當天）或 ISO 時刻；沒給 from 從 now 開始，沒給 to 看 days 天（預設 7）
//   workHours    { start:'09:00', end:'18:00', weekdays:[1,2,3,4,5] }，或好幾段的陣列，或 { 1:{ start, end }, 7:null }
//   protect      [{ label:'午餐', start:'12:00', end:'13:00', weekdays? }]，絕對不佔用；可以跨午夜
//   buffer       和前後行程至少隔幾分鐘　　step 開始時刻對齊幾分鐘（預設 15）
//   minFreeRatio 每天至少留白的比例（預設 0.2），自動安排不會超過
//   tentative    'busy'（預設，暫定的也算有事）| 'free'（可以蓋過暫定的）
//   allDay       'auto'（預設，跨兩天以上又標忙碌的才算整天沒空）| 'block' | 'ignore'
//   exclude      要當作不存在的日程 id 或 key（例如正在搬的那一筆）
import { dayNum, dayStr, isDate, weekdayOf } from './day.mjs';
import { isoToZoned, homeTz } from './tz.mjs';
import { expand } from './recur.mjs';
import { Board, MIN, toBlocks, tzOf, spansOfDay, subtract, totalMinutes, union, clip, leftOf } from './busy.mjs';
import { judge, isMovable } from './judge.mjs';
import { minutesText, quote, shortDay } from './words.mjs';

export { suggest, repeatSlots, backward } from './plan.mjs';
export { rearrange, dependency, travelBuffer, movePatch } from './adjust.mjs';
export { DEFAULTS as SCHEDULE_DEFAULTS, SUGGESTED_PROTECT } from './busy.mjs';
export { isMovable };

// ── 衝突 ────────────────────────────────────────────────

// 兩邊都能動時移比較不重要的；都不能動就要使用者自己決定
function easierToMove(a, b) {
  const x = isMovable(a.event), y = isMovable(b.event);
  if (x && y) return a.rank < b.rank ? 'a' : 'b';
  return x ? 'a' : y ? 'b' : null;
}

function clash(a, b) {
  const minutes = Math.max(0, Math.round((Math.min(a.hi, b.hi) - b.lo) / MIN)), gap = Math.max(0, Math.round((b.lo - a.hi) / MIN)), names = `${quote(a.event.title)}和${quote(b.event.title)}`;
  const text = minutes ? `${names}重疊 ${minutesText(minutes)}` : gap ? `${names}中間只隔 ${minutesText(gap)}` : `${names}中間沒有休息`;
  return { a: a.item, b: b.item, minutes, gap, kind: minutes ? 'overlap' : 'tight', move: easierToMove(a, b), text };
}

/**
 * 互相重疊（或間隔不到 buffer 分鐘）的日程。list 是展開後的每一次（expandAll 的結果）或不重複的日程；
 * 有沒展開的重複日程時要給 from、to。取消、有空、已完成的不算；全天的預設不算，要算給 allDay:'block'。
 * 回傳 [{ a, b, minutes, gap, kind:'overlap'|'tight', move:'a'|'b'|null, text }]，a、b 是傳進來的那兩筆，a 先開始。
 * minutes＝重疊幾分鐘（只是太近時是 0，看 gap）；move＝建議移動哪一邊，null 表示兩邊都固定。
 */
export function conflicts(list, { buffer = 0, allDay = 'ignore', ...options } = {}) {
  const blocks = toBlocks(list, { ...options, tz: tzOf(list, options.tz), allDay }).filter((b) => b.state && b.event.status !== 'done'), out = [];
  let open = [];
  for (const b of blocks) {
    open = open.filter((a) => a.hi + buffer * MIN > b.lo);
    for (const a of open) if (a.id === undefined || a.id !== b.id) out.push(clash(a, b));
    open.push(b);
  }
  return out;
}

/**
 * 新的（或正在改的）這一筆會撞到哪些。item 可以是草稿、日程或展開後的一次，自己不會跟自己比；
 * item 是重複日程時給 from、to，會把每一次都比過。回傳同 conflicts，另外多 with＝對方。
 */
export function conflictsWith(item, list, options = {}) {
  if (!item) return [];
  const self = item?.event ?? item, tz = options.tz ?? homeTz(self);
  const own = !item?.event && item?.recurrence && options.from && options.to ? expand(item, { from: options.from, to: options.to, tz }) : [item];
  const others = (list ?? []).filter((x) => x && (item.key !== undefined ? x.key !== item.key : self.id === undefined || (x.event ?? x).id !== self.id));
  // 只比對正在預覽的時段。既有安排之間即使彼此重疊，也不用列出所有組合再丟掉。
  const opts = { ...options, tz, allDay:options.allDay ?? 'ignore' };
  const buffer = (options.buffer ?? 0) * MIN;
  const blocks = toBlocks(others, opts).filter(b => b.state && b.event.status !== 'done');
  const hits = [];
  for (const one of own) {
    const probe = { startAt:one.startAt, endAt:one.endAt, allDay:one.allDay, event:{ ...self, id:undefined, status:'scheduled' } };
    const [p] = toBlocks([probe], opts);
    if (!p?.state) continue;
    const date = isoToZoned(one.startAt, tz)?.date ?? null;
    for (const b of blocks) {
      if (b.lo >= p.hi + buffer && b.lo > p.lo) break;
      // 與 toBlocks 相同順序。起訖都一樣時，原先放在最前面的草稿仍排在前面。
      const first = b.lo < p.lo || (b.lo === p.lo && b.hi > p.hi);
      const a = first ? b : p, z = first ? p : b;
      if (a.hi + buffer > z.lo) hits.push({ ...clash(a,z), with:b.item, date });
    }
  }
  return hits;
}

// ── 空檔 ────────────────────────────────────────────────

/** 一整段一整段的空檔，照時間排：[{ date, startAt, endAt, minutes }]。比 minMinutes（預設 30）短的不列。 */
export function freeGaps(list, { minMinutes = 30, constraints, ...options } = {}) {
  const board = new Board(list, options);
  return board.days.flatMap((d) => board.gaps(d, { limit: constraints, need: minMinutes }).map(([a, b]) => ({ date: d.date, startAt: board.iso(a), endAt: board.iso(b), minutes: Math.round((b - a) / MIN) })));
}

/**
 * 找適合的時段，最好的在前：[{ date, startAt, endAt, score, reasons:[] }]，彼此不重疊。
 * 除了共用選項還有：durationMin（預設 60）、limit（最多幾個，預設 10）、prefer:['14:00']（想要的時刻）、
 * focus:{ start, end }（專注時段）、constraints:{ avoidWeekdays, notBefore, notAfter }（自然語言草稿的同名欄位直接丟進來）。
 * minFreeRatio 有給時，排進去會超過留白上限的那天不列。
 */
export function freeSlots(list, options = {}) {
  const { limit = 10, prefer = [], focus, constraints } = options, board = new Board(list, options), need = Math.max(1, board.opts.durationMin), found = [];
  for (const d of board.days) {
    if (options.minFreeRatio !== undefined && board.load(d).room < need) continue;
    for (const gap of board.gaps(d, { limit: constraints, need })) for (const lo of board.starts(gap, need)) {
      const hi = lo + need * MIN;
      found.push({ d, lo, hi, ...judge(board, d, lo, hi, gap, { times: prefer, focus }) });
    }
  }
  return varied(found, limit).map(({ d, lo, hi, score, reasons }) => ({ date: d.date, startAt: board.iso(lo), endAt: board.iso(hi), score, reasons }));
}

// 前幾名常常是同一天差 15 分鐘的時段；選過的那天、那附近扣分，重疊的跳過，給的選擇才真的不一樣
function varied(found, limit) {
  const out = [];
  let pool = found.map((s) => ({ ...s }));
  while (out.length < limit && pool.length) {
    const best = pool.reduce((a, b) => (b.score > a.score ? b : a));
    out.push({ ...best, score: Math.max(0, best.score) });
    pool = pool.filter((s) => s.lo >= best.hi || s.hi <= best.lo);
    for (const s of pool) if (s.d === best.d) s.score -= 6 + (Math.abs(s.lo - best.lo) < 180 * MIN ? 4 : 0);
  }
  return out;
}

// ── 每天多滿 ─────────────────────────────────────────────

const LEVELS = [[0.4, '輕鬆'], [0.7, '剛好'], [0.9, '偏滿'], [Infinity, '過載']];
const REST_DAY = 480; // 平常不排事情的日子沒有「工作時間」可以比，用八小時當分母

/**
 * 每天的忙碌程度：[{ date, weekday, busyMinutes, freeMinutes, level, ratio, taskMinutes, tentativeMinutes, count, longestFree, away, text }]。
 * busyMinutes 含工作時間以外的行程，重疊只算一次；freeMinutes 是工作時間扣掉保護時段與行程後剩下的；away＝整天不在的那筆日程標題。
 * tasks（可省略）是全部待辦：還沒做完的估計時間（estimate 扣掉 spentMinutes）會算進忙碌程度，算在排進日曆的那天（plannedAt）、
 * 打算做的那天（start）、期限那天（due）裡最先遇到、還沒過的那天；都過了就算今天（要給 now）。
 * 已經用 taskBlock 放進 list 的不會重複算，等別人的（waiting）不算。
 */
export function capacity(list, { from, to, tasks = [], ...options } = {}) {
  const board = new Board(list, { ...options, from, to, buffer: 0 });
  const first = isDate(from) ? dayNum(from) : board.days[0]?.day, last = isDate(to) ? dayNum(to) : board.days[board.days.length - 1]?.day, out = [];
  const load = taskLoad(tasks, board, options.now);
  for (let n = first; n <= last; n++) out.push(dayLoad(board, n, load));
  return out;
}

// 每件待辦的時間算在哪一天：{ 'YYYY-MM-DD': 分鐘 }
function taskLoad(tasks, board, now) {
  const today = isoToZoned(now, board.tz)?.date, earliest = today ?? board.days[0]?.date, load = {};
  const shown = new Set(board.blocks.filter((b) => b.state).map((b) => b.id));
  for (const t of tasks ?? []) {
    if (!t || t.deletedAt || shown.has(t.id) || ['done', 'cancelled', 'waiting'].includes(t.status)) continue;
    const days = [isoToZoned(t.plannedAt, board.tz)?.date, t.start, t.due].filter(isDate), date = days.find((d) => d >= earliest) ?? (days.length ? today : undefined);
    if (date) load[date] = (load[date] ?? 0) + leftOf(t);
  }
  return load;
}

function dayLoad(board, n, load) {
  const { z } = board, date = dayStr(n), lo = z.toMs(n, 0), hi = z.toMs(n + 1, 0), today = board.blocks.filter((b) => b.lo < hi && b.hi > lo);
  const timed = (state) => union(clip(today.filter((b) => b.state === state && !b.whole).map((b) => [b.lo, b.hi]), lo, hi)), busy = timed('busy');
  const work = subtract(union(spansOfDay(z, n, board.opts.workHours)), board.protects), free = subtract(work, busy), away = today.find((b) => b.state === 'busy' && b.whole)?.event.title ?? null;
  const taskMinutes = load[date] ?? 0, busyMinutes = Math.round(totalMinutes(busy)), freeMinutes = away === null ? Math.round(totalMinutes(free)) : 0, ratio = (busyMinutes + taskMinutes) / (totalMinutes(work) || REST_DAY);
  const count = today.filter((b) => b.state === 'busy' && !b.whole).length, parts = [count ? `${count} 個行程共 ${minutesText(busyMinutes)}` : '沒有行程'];
  if (taskMinutes) parts.push(`待辦估計 ${minutesText(taskMinutes)}`);
  if (away !== null) parts.unshift(`整天是${quote(away)}`); else if (freeMinutes) parts.push(`還有 ${minutesText(freeMinutes)}可以用`);
  return {
    date, weekday: weekdayOf(n), busyMinutes, freeMinutes, level: LEVELS.find(([max]) => ratio < max)[1], ratio: Math.round(ratio * 100) / 100, taskMinutes, tentativeMinutes: Math.round(totalMinutes(timed('tentative'))),
    count, longestFree: away === null ? Math.round(Math.max(0, ...free.map(([a, b]) => (b - a) / MIN))) : 0, away, text: parts.join('，')
  };
}

/** 一段期間的一句話總結，capacity 的結果直接丟進來：'最滿的是 12/24（四），偏滿；最空的是 12/27（日）'。 */
export function capacityText(days) {
  if (!days?.length) return '';
  const byRatio = [...days].sort((a, b) => b.ratio - a.ratio), busiest = byRatio[0], easiest = byRatio[byRatio.length - 1];
  if (days.length === 1) return `${shortDay(busiest.date)}${busiest.level}：${busiest.text}`;
  return busiest.ratio === easiest.ratio ? `這 ${days.length} 天都一樣，${busiest.level}` : `最滿的是 ${shortDay(busiest.date)}，${busiest.level}；最空的是 ${shortDay(easiest.date)}`;
}
