// 一起看、一起讀的節奏：每週往前多少、星期幾對一次。觀影清單（集數）和閱讀清單（頁數）共用。只有計算，不碰畫面。
// pace：{ from:'2026-12-20' 開始那天, at: 開始時的進度, per: 每週多少, day: 0–6 星期幾對進度, t:'21:00' 幾點（可以沒有） }
import { fromKey, dayGap } from '../social/time.mjs';
const DAY = 864e5;
const plus = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };   // 照日期加，不受夏令時間影響
const clock = (t, hm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hm || ''), d = new Date(t); if (m) d.setHours(+m[1], +m[2], 0, 0); return d.getTime(); };

/** 這一次要到哪裡 → { to 目標, due 哪一天（毫秒）, n 第幾次, last 是不是最後一次 }；沒有設定或已經到底回 null。total 0＝不知道總數 */
export function step(pace, total, now = Date.now()) {
  const from = fromKey(pace?.from), per = Math.round(pace?.per || 0); if (!pace || !(per > 0) || Number.isNaN(from)) return null;
  const at = Math.max(0, Math.round(pace.at || 0)), first = plus(from, ((pace.day ?? 0) - new Date(from).getDay() + 7) % 7 || 7);   // 開始那天就是對進度的那一天：算下一週，不然第一次等於沒時間
  let n = 1; const gap = dayGap(now, first); if (gap > 0) n += Math.floor(gap / 7);
  let due = plus(first, (n - 1) * 7); const end = pace.t ? clock(due, pace.t) : plus(due, 1); if (now >= end) { n++; due = plus(first, (n - 1) * 7); }
  const want = at + per * n; if (total && at + per * (n - 1) >= total) return null;
  return { to: total ? Math.min(total, want) : want, due: pace.t ? clock(due, pace.t) : due, n, last: !!total && want >= total };
}
/** 照這個節奏大概哪天到底 */
export function finish(pace, total) { const s = step(pace, 0, fromKey(pace?.from)); if (!s || !total) return null; const n = Math.max(1, Math.ceil((total - (pace.at || 0)) / pace.per)); return plus(s.due, (n - 1) * 7); }
export const weeks = (a, b) => Math.max(1, Math.ceil((b - a) / (7 * DAY)));
