// 一段時間好不好、一筆日程能不能動：找空檔與自動安排共用同一套標準，給的理由才會一致。
import { toMin } from './day.mjs';
import { MIN, spansOfDay, clip } from './busy.mjs';
import { minutesText, quote } from './words.mjs';

/** 可以自動移動的：彈性或暫定、沒鎖定、還沒開始也沒結束。固定的一律不動。 */
export const isMovable = (event) => !!event && !event.locked && (event.flexibility === 'flexible' || event.flexibility === 'tentative') && !['started', 'done', 'cancelled'].includes(event.status);

// 說出來的時間往下取整，「前後都有 30 分鐘」才不會說多了
const roundDown = (n) => (n >= 60 ? Math.floor(n / 30) * 30 : n >= 10 ? Math.floor(n / 5) * 5 : Math.max(1, Math.floor(n)));

// 同一天裡，這段時間前後最近的行程
function neighbors(board, d, lo, hi) {
  let prev = null, next = null;
  for (const b of board.load(d).busy) {
    if (b.whole) continue;
    if (b.hi <= lo && (!prev || b.hi > prev.hi)) prev = b;
    if (b.lo >= hi && (!next || b.lo < next.lo)) next = b;
  }
  return { prev, next, before: prev ? (lo - prev.hi) / MIN : Infinity, after: next ? (next.lo - hi) / MIN : Infinity };
}

// 以下每個理由是 [重要程度, 句子]；提醒要注意的排在好處前面，使用者才不會看漏
function breathing({ prev, next, before, after }) {
  const room = Math.min(before, after);
  if (room === Infinity) return null;
  if (room < 15) {
    const gap = Math.floor(room), note = gap ? `中間只有 ${gap} 分鐘` : '中間沒有休息';
    return [90, before <= after ? `緊接在${quote(prev.event.title)}後面，${note}` : `後面緊接著${quote(next.event.title)}，${note}`];
  }
  if (prev && next) return [80, room >= 120 ? '前後都有 2 小時以上的空檔' : `前後都有 ${minutesText(roundDown(room))}空檔`];
  return [60, prev ? `離前一個行程${quote(prev.event.title)}有 ${minutesText(roundDown(before))}` : `離下一個行程${quote(next.event.title)}有 ${minutesText(roundDown(after))}`];
}

function crowding(board, d) {
  const { busy, ratio, used, allDay } = board.load(d), out = [], others = board.days.filter((x) => x !== d && board.load(x).work);
  if (!busy.length) out.push([50, '這天還沒有其他行程']);
  else if (ratio > 0.6) out.push([70, `這天已經排了 ${minutesText(used)}，會比較趕`]);
  else if (others.length > 1 && others.every((x) => board.load(x).ratio > ratio + 0.05)) out.push([40, '這段期間最空的一天']);
  if (allDay.length) out.push([85, `這天有全天的${quote(allDay[0].event.title)}`]);
  return out;
}

function wanted(board, lo, times) {
  const min = board.z.local(lo).min, near = times.map((t) => ({ t, off: Math.abs(toMin(t) - min) })).sort((a, b) => a.off - b.off)[0];
  return { closeness: 1 - Math.min(near.off, 240) / 240, reason: near.off === 0 ? [95, `就是你想要的 ${near.t}`] : near.off <= 45 ? [75, `接近你想要的 ${near.t}`] : null };
}

/**
 * 0–100 分加上白話理由（最多三條，都是算出來的）。gap 是這段時間所在的空檔 [起, 迄]。
 * 看的是：前後喘不喘得過氣、當天多滿、會不會把空檔切碎、離想要的時刻多近，其他一樣時早一點比較好。
 */
export function judge(board, d, lo, hi, gap, { times = [], focus } = {}) {
  const side = neighbors(board, d, lo, hi), load = board.load(d), rests = [(lo - gap[0]) / MIN, (gap[1] - hi) / MIN], scraps = rests.filter((n) => n > 0 && n < 30).length;
  const want = times.length ? wanted(board, lo, times) : null, clock = board.z.local(lo).min % 60, inFocus = !!focus && spansOfDay(board.z, d.day, focus).some(([a, b]) => lo >= a && hi <= b);
  const score = 38 + 20 * Math.min(1, side.before / 60, side.after / 60) + 14 * (1 - load.ratio) - 5 * scraps + 8 * (1 - d.index / Math.max(1, board.days.length - 1))
    + (clock === 0 ? 3 : clock === 30 ? 2 : 0) + (want ? 17 * want.closeness : 8) + (inFocus ? 9 : 0);
  const whole = load.busy.length && !scraps && Math.min(...rests) <= 0 && Math.max(...rests) >= 120 ? [45, `不會把空檔切碎，還留著 ${minutesText(roundDown(Math.max(...rests)))}完整的時間`] : null;
  const reasons = [breathing(side), ...crowding(board, d), want?.reason, inFocus ? [78, '在你的專注時段'] : null, whole].filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]);
  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons: reasons.length ? reasons : ['這段時間沒有別的行程'] };
}

/** 排不進去的真正原因：沒有符合的日子、都有事了、空檔太短，或是會超過留白上限。lo／hi＝可以排的範圍，allow＝這種排法准不准用那天。 */
export function whyNot(board, { minutes, limit, lo = board.lo, hi = board.hi, allow }) {
  if (hi <= board.lo) return '期限已經過了';
  let longest = 0, crowded = false, days = 0;
  for (const d of board.days) {
    const start = board.z.toMs(d.day, 0), end = board.z.toMs(d.day + 1, 0);
    if ((allow && !allow(d) && !limit?.anyDay) || start >= hi || end <= lo) continue;
    days++;
    for (const [a, b] of clip(board.gaps(d, { limit, need: 1 }), lo, hi)) {
      const n = (b - a) / MIN;
      longest = Math.max(longest, n);
      if (n >= minutes && board.load(d).room < minutes) crowded = true;
    }
  }
  if (!days) return '這段期間沒有符合條件的日子';
  if (crowded) return `有空檔，但排進去那天會太滿（每天要留白 ${Math.round(board.opts.minFreeRatio * 100)}%）`;
  return longest < 1 ? '符合條件的時間都已經有事了' : `需要 ${minutesText(minutes)}，最長的空檔只有 ${minutesText(longest)}`;
}
