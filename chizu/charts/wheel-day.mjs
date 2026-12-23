// 一天 24 小時（計算的部分）：行程落在圓的哪一段、重疊的怎麼分層、哪些時段空著、字放不放得下。純函式，不碰畫面。
import { toWall, MIN, DAY } from './time.mjs';
import { clamp } from './scale.mjs';

export const FULL = 1440, TAU = Math.PI * 2;
export const angle = (min) => (min / FULL) * TAU;

/** 'HH:mm'、'9:05'、'24:00'、當天第幾分鐘、ISO 日期時間、Date → 當天第幾分鐘（0–1440）；看不懂或只有日期回傳 null */
export function minuteOf(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' && v <= FULL) return v >= 0 ? v : null;
  const w = toWall(v);
  if (!w || (w.grain !== 'time' && w.grain !== 'minute')) return null;
  const m = w.grain === 'time' ? w.t / MIN : (((w.t % DAY) + DAY) % DAY) / MIN;
  return m > FULL ? m - FULL : m;
}
export const clock = (m) => { const t = Math.round(m); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

// 有多長：跨過午夜的（23:00 到 01:00）往後算；有日期的用真正的差距，最多一整圈
function lengthOf(it, start, end) {
  if (end == null) return 0;
  const a = toWall(it.start), b = toWall(it.end);
  if (a?.grain === 'minute' && b?.grain === 'minute') return clamp((b.t - a.t) / MIN, 0, FULL);
  return end === start ? 0 : end - start === FULL ? FULL : (end - start + FULL) % FULL;
}

const hits = (a, b) => (b.start - a.start + FULL) % FULL < a.len || (a.start - b.start + FULL) % FULL < b.len;

// 同一時間有好幾件：分成內外幾層。互相牽連的一群用同樣的層數，寬度才一致
function layer(slices) {
  const list = slices.filter((s) => s.len > 0).sort((a, b) => a.start - b.start || b.len - a.len);
  const team = new Map(list.map((s) => [s, s])), root = (s) => { while (team.get(s) !== s) s = team.get(s); return s; };
  for (const s of list) {
    const near = list.filter((o) => o !== s && hits(o, s)), used = new Set(near.filter((o) => o.lane != null).map((o) => o.lane));
    let k = 0;
    while (used.has(k)) k++;
    s.lane = k;
    near.forEach((o) => team.set(root(o), root(s)));
  }
  const most = new Map();
  list.forEach((s) => most.set(root(s), Math.max(most.get(root(s)) || 1, s.lane + 1)));
  list.forEach((s) => { s.lanes = most.get(root(s)); });
}

/**
 * 行程 → { slices:[{ item, id, start, len, lane, lanes }], free:[{ start, len }], rest:[{ start, len }], loose:[沒有時間的] }
 * free 與 rest 不跨午夜（00:00 前後是同一天的頭和尾，不是連在一起的一段）。sleep：{ start, end } 睡覺的時段，不算空著。
 */
export function dayPlan(items, sleep) {
  const slices = [], loose = [];
  (items || []).forEach((item, i) => {
    const start = minuteOf(item?.start);
    if (start == null) { if (item) loose.push(item); return; }
    slices.push({ item, id: String(item.id ?? i), start: start % FULL, len: lengthOf(item, start, minuteOf(item.end)), lane: null, lanes: 1 });
  });
  layer(slices);
  slices.sort((a, b) => a.start - b.start || b.len - a.len);
  const used = new Uint8Array(FULL), mark = (start, len, v) => { for (let m = Math.floor(start); m < Math.ceil(start + len); m++) if (!used[m % FULL]) used[m % FULL] = v; };
  slices.forEach((s) => mark(s.start, s.len, 1));
  const from = sleep && minuteOf(sleep.start), to = sleep && minuteOf(sleep.end);
  if (from != null && to != null && from !== to) mark(from % FULL, (to - from + FULL) % FULL, 2);
  const runs = (v) => { const out = []; for (let m = 0; m < FULL; m++) { if (used[m] !== v) continue; const last = out[out.length - 1]; if (last && last.start + last.len === m) last.len++; else out.push({ start: m, len: 1 }); } return out; };
  return { slices, free: runs(0), rest: runs(2), loose };
}

/** 畫圖用：00:00 前後都空著時接成一段，不要在正上方斷開 */
export function joined(runs) {
  if (runs.length < 2 || runs[0].start !== 0) return runs;
  const last = runs[runs.length - 1];
  return last.start + last.len === FULL ? [...runs.slice(1, -1), { start: last.start, len: last.len + runs[0].len }] : runs;
}

/** 現在的狀態：'done'｜'now'｜'past'（時間過了還沒完成）｜'next' */
export function stateOf(s, now) {
  if (s.item.done) return 'done';
  if (now == null) return 'next';
  if (s.len > 0 && (now - s.start + FULL) % FULL < s.len) return 'now';
  return s.start + s.len <= now ? 'past' : 'next';
}

/** 字放不放得進這一段：框的四個角都在環裡、也沒有蓋到中間。w、h 是字框，(x, y) 是中心，都以圓心為原點 */
export function fitsIn(x, y, w, h, { r0, r1, a0, a1, pad = 3 }) {
  const near = Math.hypot(Math.max(0, Math.abs(x) - w / 2), Math.max(0, Math.abs(y) - h / 2));
  if (near < r0 + pad) return false;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => {
    const px = x + (i * w) / 2, py = y + (j * h) / 2, r = Math.hypot(px, py), a = (Math.atan2(px, -py) - a0 + TAU * 2) % TAU, slack = pad / r;
    return r <= r1 - pad && (a1 - a0 >= TAU || (a >= slack && a <= a1 - a0 - slack));
  });
}
