// 圖表的日期：看懂各種寫法、挑剛好放得下的刻度、寫成中文。純函式。
// 內部一律用「牆上時間」（把年月日時分當成 UTC 的毫秒數），日光節約與裝置時區都不會讓某一天多出或少掉一小時。

export const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const WEEK = '日一二三四五六';
const RANK = { time: 0, minute: 1, day: 2, week: 3, month: 4, quarter: 5, year: 6 };
const pad = (n) => String(n).padStart(2, '0');
const utc = (y, m = 1, d = 1, h = 0, n = 0, s = 0) => Date.UTC(y, m - 1, d, h, n, s);

export function parts(t) {
  const d = new Date(t);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), n: d.getUTCMinutes(), w: d.getUTCDay() };
}
export const isoDate = (t) => { const p = parts(t); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };

const local = (d) => (Number.isNaN(+d) ? null : { t: utc(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()), grain: 'minute' });
const real = (y, m, d) => { const p = parts(utc(y, m, d)); return p.y === y && p.m === m && p.d === d; };

const isoWeek = (y, w) => { const jan4 = utc(y, 1, 4), monday = jan4 - ((parts(jan4).w + 6) % 7) * DAY; return monday + (w - 1) * 7 * DAY; };

// 一個值 → { t, grain }；看不懂就 null（2 月 30 日這種不存在的日子也算看不懂，不偷偷進位）
export function toWall(v) {
  if (v instanceof Date) return local(v);
  if (typeof v === 'number') return Number.isInteger(v) && v >= 1900 && v <= 2100 ? { t: utc(v), grain: 'year' } : v > 1e11 ? local(new Date(v)) : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  let m = /^(\d{4})[-/.年]\s*(\d{1,2})[-/.月]\s*(\d{1,2})日?(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(s);
  if (m) {
    if (/^z$/i.test(m[7] || '')) return local(new Date(s));
    if (!real(+m[1], +m[2], +m[3]) || +(m[4] || 0) > 24 || +(m[5] || 0) > 59) return null;
    return { t: utc(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)), grain: m[4] ? 'minute' : 'day' };
  }
  if ((m = /^(\d{4})[-/.年]\s*(\d{1,2})月?$/.exec(s))) return +m[2] >= 1 && +m[2] <= 12 ? { t: utc(+m[1], +m[2]), grain: 'month' } : null;
  if ((m = /^(\d{4})-?W(\d{1,2})$/i.exec(s))) return +m[2] >= 1 && +m[2] <= 53 ? { t: isoWeek(+m[1], +m[2]), grain: 'week' } : null;
  if ((m = /^(\d{4})[-\s]?(?:Q([1-4])|第\s*([1-4一二三四])\s*季)$/i.exec(s))) { const q = +m[2] || +m[3] || '一二三四'.indexOf(m[3]) + 1; return { t: utc(+m[1], q * 3 - 2), grain: 'quarter' }; }
  if ((m = /^((?:19|20)\d{2})年?$/.exec(s))) return { t: utc(+m[1]), grain: 'year' };
  if ((m = /^(\d{1,2}):(\d{2})$/.exec(s))) return +m[1] <= 24 && +m[2] <= 59 ? { t: +m[1] * HOUR + +m[2] * MIN, grain: 'time' } : null;
  return null;
}

// 一整欄都看得懂才算日期軸；粒度取最細的那個
export function readDates(values) {
  const out = [];
  let grain = null;
  for (const v of values) {
    const w = toWall(v);
    if (!w || (grain && (grain === 'time') !== (w.grain === 'time'))) return null;
    if (!grain || RANK[w.grain] < RANK[grain]) grain = w.grain;
    out.push(w.t);
  }
  return out.length ? { ts: out, grain } : null;
}

export function addUnit(t, unit, n) {
  if (unit === 'minute') return t + n * MIN;
  if (unit === 'hour') return t + n * HOUR;
  if (unit === 'day') return t + n * DAY;
  if (unit === 'week') return t + n * 7 * DAY;
  const p = parts(t), months = unit === 'year' ? n * 12 : unit === 'quarter' ? n * 3 : n, i = p.y * 12 + p.m - 1 + months, y = Math.floor(i / 12), m = (i % 12) + 1;
  // 月底往後推要停在當月最後一天（1/31 加一個月是 2/28，不是 3/3）
  return utc(y, m, Math.min(p.d, new Date(Date.UTC(y, m, 0)).getUTCDate())) + (t % DAY + DAY) % DAY;
}

export function floorUnit(t, unit, step = 1, weekStart = 1) {
  const p = parts(t);
  if (unit === 'minute') return Math.floor(t / (step * MIN)) * step * MIN;
  if (unit === 'hour') return Math.floor(t / DAY) * DAY + Math.floor(p.h / step) * step * HOUR;
  if (unit === 'day') return Math.floor(t / DAY / step) * step * DAY;
  if (unit === 'week') { const day = Math.floor(t / DAY) * DAY, back = (p.w - (weekStart % 7) + 7) % 7, monday = day - back * DAY; return step === 1 ? monday : monday - (Math.floor(monday / DAY / 7) % step) * 7 * DAY; }
  if (unit === 'month' || unit === 'quarter') { const k = unit === 'quarter' ? 3 * step : step; return utc(p.y, Math.floor((p.m - 1) / k) * k + 1); }
  return utc(Math.floor(p.y / step) * step);
}

const STEPS = [
  ['minute', 1], ['minute', 5], ['minute', 10], ['minute', 15], ['minute', 30], ['hour', 1], ['hour', 2], ['hour', 3], ['hour', 6], ['hour', 12],
  ['day', 1], ['day', 2], ['week', 1], ['week', 2], ['month', 1], ['month', 2], ['month', 3], ['month', 6],
  ['year', 1], ['year', 2], ['year', 5], ['year', 10], ['year', 20], ['year', 50], ['year', 100]
];
const FINEST = { time: 'minute', minute: 'minute', day: 'day', week: 'week', month: 'month', quarter: 'month', year: 'year' };

function range(min, max, unit, step) {
  const out = [];
  let t = floorUnit(min, unit, step);
  for (let i = 0; t <= max && i < 400; i++) { if (t >= min) out.push(t); t = addUnit(t, unit, step); }
  return out;
}

// 刻度文字：只有換月、換年、換日時才把大單位寫出來，其餘只寫會變的那一截
function tickText(t, prev, unit, style, wide) {
  const p = parts(t), q = prev == null ? null : parts(prev), clock = `${p.h}:${pad(p.n)}`;
  const md = style === 'long' ? `${p.m}月${p.d}日` : `${p.m}/${p.d}`;
  if (unit === 'minute' || unit === 'hour') return wide && (!q || p.d !== q.d || p.m !== q.m) && p.h === 0 && p.n === 0 ? md : clock;
  if (unit === 'day' || unit === 'week') return !q || p.m !== q.m ? md : style === 'long' ? `${p.d}日` : String(p.d);
  if (unit === 'month') return q && p.y !== q.y && p.m === 1 ? (style === 'long' ? `${p.y}年1月` : String(p.y)) : `${p.m}月`;
  return style === 'long' ? `${p.y}年` : String(p.y);
}

/**
 * 挑刻度：從最細的開始試，第一個「數量不超過 max、而且字不相撞」的就用它。
 * place(t) → 像素位置；width(text) → 像素寬。回傳 { unit, step, ticks:[{ t, text }] }
 */
export function dateTicks({ min, max, grain = 'day', place, width, count = 7, gap = 12, left = -Infinity, right = Infinity }) {
  const from = Math.max(0, STEPS.findIndex(([u]) => u === FINEST[grain])), wide = max - min >= DAY;
  let last = null;
  for (let i = from; i < STEPS.length; i++) {
    const [unit, step] = STEPS[i];
    if ((max - min) / (addUnit(0, unit, step) || DAY) > count * 3) continue;
    const ts = range(min, max, unit, step);
    if (!ts.length) continue;
    for (const style of ['long', 'short']) {
      const ticks = ts.map((t, k) => ({ t, text: tickText(t, ts[k - 1], unit, style, wide) }));
      last = { unit, step, ticks };
      if (ts.length <= count && fits(ticks, place, width, gap, left, right)) return last;
    }
  }
  return last ? { ...last, ticks: last.ticks.slice(0, 1) } : { unit: 'day', step: 1, ticks: [] };
}

function fits(ticks, place, width, gap, left, right) {
  let edge = -Infinity;
  for (const k of ticks) {
    const w = width(k.text), x = Math.max(left + w / 2, Math.min(right - w / 2, place(k.t)));
    if (x - w / 2 < edge + gap) return false;
    edge = x + w / 2;
  }
  return true;
}

// 提示與表格用的完整寫法；全部資料在同一年就不重複寫年份
export function longDate(t, grain, withYear = true) {
  const p = parts(t), y = withYear ? p.y + '年' : '', md = `${p.m}月${p.d}日`;
  if (grain === 'time') return `${pad(p.h)}:${pad(p.n)}`;
  if (grain === 'year') return p.y + '年';
  if (grain === 'quarter') return `${p.y}年第${Math.floor((p.m - 1) / 3) + 1}季`;
  if (grain === 'month') return `${y}${p.m}月`;
  if (grain === 'week') { const e = parts(t + 6 * DAY); return `${y}${md}到${e.m === p.m ? '' : e.m + '月'}${e.d}日`; }
  if (grain === 'minute') return `${y}${md} ${pad(p.h)}:${pad(p.n)}`;
  return `${y}${md} 週${WEEK[p.w]}`;
}
export const weekday = (t) => '週' + WEEK[parts(t).w];
export const sameYear = (ts) => ts.every((t) => parts(t).y === parts(ts[0]).y);
