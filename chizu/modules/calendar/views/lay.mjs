// 日曆的排版計算：純函式，不碰畫面、不讀時間與設定，Node 裡就能測。
// 項目 item ＝ { key, title, from, to, s, e, wide, rank, … }
//   from、to：佔到的第一天和最後一天（含）　s、e：第幾分鐘（整天的是 null）　wide：橫跨的長條（整天或滿 24 小時）
import { addDays, diffDays } from '../../../core/time.mjs';

const DAY = 1440;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** 長條在前（早開始、比較長的先），其他照時間；同時間的看種類和名稱，順序才不會跳來跳去 */
export function orderItems(a, b) {
  if (!!a.wide !== !!b.wide) return a.wide ? -1 : 1;
  if (a.from !== b.from) return a.from < b.from ? -1 : 1;
  if (a.wide && a.to !== b.to) return a.to > b.to ? -1 : 1;
  return (a.rank || 0) - (b.rank || 0) || (a.s ?? 0) - (b.s ?? 0) || String(a.title).localeCompare(String(b.title), 'zh-Hant');
}

const covers = (bar, col) => bar.col <= col && col < bar.col + bar.span;
/**
 * 一週（或任何連續幾天）排成一條一條：同一條上不重疊。
 * fit 是放得下幾條；放不下時最後一條讓給「還有幾件」。跨天的藏掉可能讓別天也要藏，所以算到不再變為止。
 */
export function weekLayout(days, items, fit = Infinity) {
  const lanes = [], bars = [];
  for (const item of items) {
    const a = days.findIndex((d) => d >= item.from), z = days.filter((d) => d <= item.to).length - 1;
    if (a < 0 || z < a) continue;
    let lane = 0; while (lanes[lane]?.slice(a, z + 1).some(Boolean)) lane++;
    lanes[lane] ||= days.map(() => false); lanes[lane].fill(true, a, z + 1);
    bars.push({ item, col: a, span: z - a + 1, lane, left: item.from < days[a], right: item.to > days[z] });
  }
  const hidden = new Set();
  for (let again = true; again;) {
    again = false;
    for (let c = 0; c < days.length; c++) {
      const here = bars.filter((b) => covers(b, c)); if (!here.some((b) => hidden.has(b) || b.lane >= fit)) continue;
      for (const b of here) if (b.lane >= fit - 1 && !hidden.has(b)) { hidden.add(b); again = true; }
    }
  }
  return { bars: bars.filter((b) => !hidden.has(b)), more: days.map((_, c) => [...hidden].filter((b) => covers(b, c)).length), rows: Math.min(lanes.length, fit) };
}

/** 名稱可以寫幾格寬。只佔一兩天的寫不下，右邊空著就借過去寫，最多五格。last：這一列一共幾格 */
export function reachOf(bar, bars, last) {
  const next = bars.filter((b) => b.lane === bar.lane && b.col > bar.col).map((b) => b.col);
  return Math.max(bar.span, Math.min(5, Math.min(last, ...next) - bar.col));
}

/** 一個有時刻的項目在 date 這天佔的那一段；跨午夜的會分成兩段 */
export function pieceOn(item, date) {
  if (item.wide || date < item.from || date > item.to) return null;
  return { item, s: date === item.from ? item.s : 0, e: date === item.to ? item.e : DAY, head: date === item.from, tail: date === item.to };
}
/** 同一天撞在一起的並排（col、cols、span）；右邊沒有人就往右長。min 是最短當成幾分鐘，太短的才點得到 */
export function packDay(pieces, min = 20) {
  const list = pieces.map((p) => ({ ...p, end: Math.max(p.e, p.s + min) })).sort((a, b) => a.s - b.s || b.end - a.end), hit = (a, b) => a.s < b.end && b.s < a.end;
  // 交疊的排法：晚開始的蓋在上面、往右縮一層（level）。free 是自己露出來幾分鐘；gap 是整組最擠的，太近就蓋住名稱，只能並排
  const layer = (group) => {
    let gap = Infinity, deep = 0;
    group.forEach((p, k) => { p.level = 0; p.free = Infinity; for (const q of group.slice(0, k)) if (hit(p, q)) { p.level = Math.max(p.level, q.level + 1); q.free = Math.min(q.free, p.s - q.s); gap = p.due || q.due ? 0 : Math.min(gap, p.s - q.s); } deep = Math.max(deep, p.level); });
    for (const p of group) Object.assign(p, { gap, deep });
  };
  const place = (group) => {
    const cols = [];
    for (const p of group) { p.col = cols.findIndex((l) => l.at(-1).end <= p.s); if (p.col < 0) p.col = cols.push([]) - 1; cols[p.col].push(p); }
    for (const p of group) { p.cols = cols.length; p.span = 1; while (cols[p.col + p.span] && !cols[p.col + p.span].some((q) => hit(p, q))) p.span++; }
    layer(group);
  };
  let group = [], edge = -1;
  for (const p of list) { if (p.s >= edge && group.length) { place(group); group = []; } group.push(p); edge = Math.max(edge, p.end); }
  if (group.length) place(group); return list;
}

/** 靠近別的日程的頭尾（或現在）就貼上去，不然照格子 */
export function snapTo(min, step, marks = [], pull = 6) {
  let best = Math.round(min / step) * step, near = pull + 0.001;
  for (const m of marks) { const d = Math.abs(m - min); if (d < near) { best = m; near = d; } } return best;
}
/** 從 base 那天零點起算的總分鐘 ⇄ 日期＋分鐘 */
export const absOf = (base, date, min) => diffDays(base, date) * DAY + min;
export function fromAbs(base, abs) { const n = Math.floor(abs / DAY); return { date: addDays(base, n), min: abs - n * DAY }; }
/** 從 a 到 b（總分鐘）佔到哪幾天 */
export function spanOf(base, a, b) { const from = fromAbs(base, a), to = fromAbs(base, b); return to.min === 0 && b > a ? { from: from.date, s: from.min, to: addDays(to.date, -1), e: DAY } : { from: from.date, s: from.min, to: to.date, e: to.min }; }

/** 每一天忙幾分鐘：重疊的只算一次 */
export function busyByDay(items, days) {
  const out = new Map(days.map((d) => [d, 0]));
  for (const d of days) {
    const list = items.map((i) => pieceOn(i, d)).filter(Boolean).sort((a, b) => a.s - b.s); let end = -1, sum = 0;
    for (const p of list) { sum += Math.max(0, p.e - Math.max(p.s, end)); end = Math.max(end, p.e); } out.set(d, sum);
  }
  return out;
}
/** 忙碌程度分五階：沒事、一點、半天、快滿、很滿 */
export const busyLevel = (min) => (min <= 0 ? 0 : min < 120 ? 1 : min < 300 ? 2 : min < 480 ? 3 : 4);
