// 熱力圖：日曆（一整年的習慣、專注、花費）與矩陣（星期 × 時段）。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo, fontSize } from './frame.mjs';
import { inkFor } from './theme.mjs';
import { cartesian, aggregate, AGG_NAME } from './data.mjs';
import { makeFormat, isNum, toNumber, withUnit } from './format.mjs';
import { clamp, sum, tidy, niceStep, f2 } from './scale.mjs';
import { toWall, isoDate, addUnit, floorUnit, longDate, parts, DAY } from './time.mjs';
import { T, spaced } from './axis.mjs';
import { fitText, textWidth } from './measure.mjs';

const MANY = 2600, WEEK = ['一', '二', '三', '四', '五', '六', '日'];

/**
 * 數值 → 第幾階（0 起算）。階界取整齊的數；少數極端值不能把其他格子全壓成最淺，所以上限抓在 95 百分位附近。
 * 回傳 { n, of(v), range(k) → [從, 到], top 是否有超過上限的值 }
 */
export function levels(values, { n = 5, thresholds, max } = {}) {
  const v = values.filter((x) => isNum(x) && x > 0).sort((a, b) => a - b);
  if (thresholds?.length) return build(thresholds.map(Number).filter(isNum), v);
  if (!v.length) return build([0], v);
  const whole = v.every(Number.isInteger), hi = v[v.length - 1], p95 = v[Math.min(v.length - 1, Math.floor(v.length * 0.95))], cap = isNum(max) && max > 0 ? max : hi > p95 * 2 ? p95 : hi;
  // 次數很少（一天 1–5 次）時一個數字一階，最好懂
  if (whole && cap <= n) return build(Array.from({ length: cap }, (_, i) => i + (i ? 1 : 0)).map((x, i) => (i ? x : 0)), v, true);
  const step = whole ? Math.max(1, niceStep(cap, n, { integer: true })) : niceStep(cap, n);
  return build(Array.from({ length: Math.min(n, Math.ceil(cap / step - 1e-9)) }, (_, i) => tidy(i * step)), v);
}
// starts：每一階的下界。單位階（unit）時每一階就是一個整數
function build(starts, v, unit = false) {
  const s = [...starts].sort((a, b) => a - b), n = s.length, hi = v[v.length - 1] ?? 0, step = n > 1 ? s[n - 1] - s[n - 2] : hi;
  const of = (x) => { let k = 0; for (let i = 1; i < n; i++) if (unit ? x >= s[i] : x > s[i]) k = i; return k; };
  return { n, of, unit, range: (k) => [unit ? k + 1 : s[k], unit ? k + 1 : s[k + 1] ?? Math.max(hi, s[k] + step)], open: hi > (s[n - 1] || 0) + step * 1.001 };
}

// 階數少的時候挑中間的色，不要一律用到最深那格
const pickRamp = (colors, n) => (n >= colors.length ? colors : n === 1 ? [colors[2]] : Array.from({ length: n }, (_, i) => colors[Math.round(0.6 + (i * (colors.length - 1.6)) / (n - 1))]));

/** 顏色：一般是同色系由淺到深；diverging 是中間灰、兩邊各一個色系 */
function painter(ctx, values, p) {
  const { theme } = ctx, base = p.color ? ctx.color({ color: p.color }) : null;
  if (!p.diverging) {
    const lv = levels(values, p), colors = pickRamp(base ? theme.ramp(base, 5) : theme.heat, lv.n);
    return { zero: (v) => !(v > 0), of: (v) => colors[lv.of(v)], key: colors.map((c, k) => ({ c, range: lv.range(k) })), open: lv.open, lv };
  }
  const mid = isNum(p.diverging?.mid) ? p.diverging.mid : 0, off = values.filter(isNum).map((v) => v - mid), far = Math.max(...off.map(Math.abs), 1e-9), lv = levels(off.map(Math.abs), { n: 3, max: p.diverging?.max ?? far });
  const up = pick3(theme.ramp(base || theme.colors[0], 5)), down = pick3(theme.ramp(theme.colors[base ? 4 : 1], 5));
  const key = [...down.map((c, k) => ({ c, range: lv.range(k).map((x) => mid - x).reverse() })).slice(0, lv.n).reverse(), ...up.map((c, k) => ({ c, range: lv.range(k).map((x) => mid + x) })).slice(0, lv.n)];
  return { zero: (v) => v === mid, of: (v) => (v > mid ? up : down)[lv.of(Math.abs(v - mid))], key, mid, lv };
}
const pick3 = (r) => [r[1], r[2], r[3]];

/** 圖例：色階與實際數字範圍，不是只寫「少、多」 */
function Scale({ ctx, paint, fmt }) {
  const { key } = paint, first = key[0].range[0], last = key[key.length - 1].range[1];
  const lo = paint.lv.unit ? key[0].range[0] : first, brief = (v) => (fmt.type === 'number' ? withUnit(fmt.short(v), fmt.unit) : fmt.short(v)), title = (k) => { const [a, b] = k.range; return a === b ? fmt.value(a) : `${fmt.short(a)}–${fmt.short(b)}`; };
  return html`<div class="cht-scale" role="img" aria-label=${`顏色由淺到深代表 ${fmt.value(lo)} 到 ${fmt.value(last)}`}><span>${fmt.short(lo)}</span>${key.map((k, i) => html`<i key=${i} title=${title(k)} style=${{ background: k.c }} />`)}<span>${paint.open ? '超過 ' + brief(key[key.length - 1].range[0]) : brief(last)}</span></div>`;
}

/* ---- 日曆 ---- */

const cellOf = (row, n) => (n > 20 ? 1.5 : 2);

/** 把日期範圍切成幾排，每排是連續幾個月；格子太小（手機看一整年）就多切幾排 */
export function calendarRows(from, to, W, { min = 10.5, weekStart = 1, gutter = 20 } = {}) {
  const months = [];
  for (let t = floorUnit(from, 'month'); t <= to; t = addUnit(t, 'month', 1)) months.push(t);
  const span = (a, b) => (floorUnit(b, 'week', 1, weekStart) - floorUnit(a, 'week', 1, weekStart)) / (7 * DAY) + 1;
  for (let n = 1; ; n++) {
    const per = Math.ceil(months.length / n), rows = [];
    for (let i = 0; i < months.length; i += per) rows.push([Math.max(from, months[i]), Math.min(to, addUnit(months[Math.min(months.length, i + per) - 1], 'month', 1) - DAY)]);
    const weeks = Math.max(...rows.map(([a, b]) => span(a, b))), pitch = (W - gutter) / weeks;
    if (pitch >= min || per === 1) return { rows: rows.map(([a, b]) => ({ from: a, to: b, start: floorUnit(a, 'week', 1, weekStart), weeks: span(a, b) })), weeks, pitch: Math.min(20, pitch) };
  }
}

function calendar(ctx, d, p, fmt) {
  const { W, fs, theme } = ctx, { from, to, map, today, weekStart } = d, days = (weekStart === 7 ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6]).map((i) => WEEK[i]);
  const plan = calendarRows(from, to, W, { weekStart, gutter: fs + 10 }), k = plan.pitch, gap = k > 13 ? 3 : 2, s = k - gap, left = fs + 10, headH = fs + 7, rowH = headH + k * 7 + 12, paint = painter(ctx, [...map.values()].map((q) => q.value), p), r = clamp(s * 0.26, 2, 4);
  const place = (t) => { const i = plan.rows.findIndex((q) => t >= q.from && t <= q.to), q = plan.rows[i], n = Math.round((t - q.start) / DAY); return [left + Math.floor(n / 7) * k, i * rowH + headH + (n % 7) * k]; };
  const cells = [];
  for (let t = from; t <= to; t += DAY) { const [x, y] = place(t), q = map.get(t), v = q?.value; cells.push(html`<rect key=${t} x=${f2(x)} y=${f2(y)} width=${f2(s)} height=${f2(s)} rx=${f2(r)} class=${isNum(v) ? (paint.zero(v) ? 'cht-zero-cell' : undefined) : 'cht-none'} fill=${isNum(v) && !paint.zero(v) ? paint.of(v) : undefined} />`); }
  const labels = plan.rows.map((q, i) => {
    let edge = -9;
    return html`<g key=${i}>${monthsIn(q).map((m) => { const [x] = place(m.t), text = `${parts(m.t).m}月`; if (x < edge) return null; edge = x + ctx.width(text) + 6; return x + ctx.width(text) <= W + 2 && html`<${T} key=${m.t} x=${x} y=${i * rowH + fs} c="n">${text}<//>`; })}
      ${[0, 2, 4].map((n) => html`<${T} key=${n} x="0" y=${i * rowH + headH + n * k + s / 2 + fs * 0.36}>${days[n]}<//>`)}</g>`;
  });
  const now = today >= from && today <= to ? place(today) : null, box = ([x, y], c) => html`<rect class=${c} x=${x - 1.5} y=${y - 1.5} width=${s + 3} height=${s + 3} rx=${r + 1.5} />`;
  return {
    height: plan.rows.length * rowH - 8, keys: d.dates, paint,
    first: now ? today : to,
    hit(x, y, by) {
      const pad = by === 'touch' ? k : 4;
      if (x < left - pad || y < 0) return null;
      const i = clamp(Math.floor(y / rowH), 0, plan.rows.length - 1), q = plan.rows[i], c = clamp(Math.floor((x - left + gap / 2) / k), 0, plan.weeks), w = clamp(Math.floor((y - i * rowH - headH + gap / 2) / k), 0, 6), t = q.start + (c * 7 + w) * DAY;
      return t >= q.from && t <= q.to ? t : null;
    },
    move: (t, dir) => clamp(t + { left: -7, right: 7, up: -1, down: 1 }[dir] * DAY, from, to),
    svg: html`<g>${labels}</g><g class="cht-fade">${cells}</g>${now && box(now, 'cht-today')}`,
    focus(t) {
      if (!(t >= from && t <= to)) return null;
      const q = map.get(t), pos = place(t), v = q?.value, title = longDate(t, 'day', !d.oneYear) + (t === today ? '（今天）' : ''), value = isNum(v) ? fmt.value(v) : t > today ? '還沒到' : '沒有紀錄';
      return { x: pos[0] + s / 2, y: pos[1], below: s + 10, title, rows: [{ color: isNum(v) && !paint.zero(v) ? paint.of(v) : undefined, name: d.name, value, dim: !isNum(v) }], text: `${title}：${value}`, datum: { date: isoDate(t), value: isNum(v) ? v : null, rows: q?.rows || [] }, over: box(pos, 'cht-pick') };
    }
  };
}
const monthsIn = (q) => { const out = [{ t: q.from }]; for (let t = addUnit(floorUnit(q.from, 'month'), 'month', 1); t <= q.to; t = addUnit(t, 'month', 1)) out.push({ t }); return out; };

export function calendarData(p) {
  const src = p.data && !Array.isArray(p.data) && !p.data.series && !p.data.labels ? Object.entries(p.data).map(([date, value]) => ({ date, value })) : p.data, c = cartesian({ ...p, data: src, every: 'day', agg: p.agg || 'sum' }), s = c.series[0];
  if (c.kind !== 'time' || !s) return { map: new Map(), dates: [], name: '', note: c.n ? '日期看不懂，請用 2026-12-24 這種寫法' : '' };
  const map = new Map(c.ts.map((t, i) => [t, { value: s.values[i], rows: [].concat(c.rows?.[i] || []) }])), weekStart = p.weekStart === 7 || p.weekStart === 0 ? 7 : 1;
  const wall = (v) => { const w = v && toWall(v); return w ? Math.floor(w.t / DAY) * DAY : null; }, today = wall(p.today) ?? wall(new Date()), last = c.ts[c.n - 1];
  let from = wall(p.from), to = wall(p.to);
  if (p.year) { from = Date.UTC(+p.year, 0, 1); to = Date.UTC(+p.year, 11, 31); }
  to ??= Math.max(last, Math.min(today, last + 366 * DAY));
  // 預設看最近一年；資料很短就只顯示有資料的那幾個月，不要一整片空格
  from ??= Math.max(addUnit(to, 'year', -1) + DAY, floorUnit(Math.min(c.ts[0], addUnit(to, 'month', -2)), 'month'));
  const dates = [];
  for (let t = from; t <= to; t += DAY) dates.push(t);
  const inside = c.ts.filter((t) => t >= from && t <= to && isNum(map.get(t).value)), out = c.ts.filter((t) => (t < from || t > to) && isNum(map.get(t).value)).length;
  // 0 分鐘、0 次是「那天沒有做」，不算一天的紀錄；有正有負的資料（例如心情增減）才每天都算
  const signed = inside.some((t) => map.get(t).value < 0), did = signed ? inside : inside.filter((t) => map.get(t).value > 0);
  const name = s.name === '數值' ? '' : s.name;
  return { kind: 'calendar', from, to, map, today, weekStart, dates, name, oneYear: parts(from).y === parts(to).y, count: did.length, note: [c.note, out ? `另有 ${out} 天在這個範圍外` : ''].filter(Boolean).join('；'), streak: streakOf(did) };
}
function streakOf(ts) { let best = 0, run = 0, prev = NaN; for (const t of ts) { run = t - prev === DAY ? run + 1 : 1; best = Math.max(best, run); prev = t; } return best; }

/* ---- 矩陣 ---- */

const uniq = (a) => [...new Set(a)];
// 一列好幾個數字欄（groupRows 的結果、資料庫的列）：每個數字欄就是一欄格子。一筆一格的資料一定有 y 欄，用這點分辨
const isWide = ({ data, series, y, value }) => !!series || !!data?.series || (y == null && value == null && Array.isArray(data) && data.length > 0 && !data.some((r) => r && typeof r === 'object' && 'y' in r));
// 表格（第一列是欄名、第一欄是列名）、{ rows, cols, values }、一列好幾個數字欄、或一筆一格的 { x, y, value }
function matrixData(p) {
  const { data } = p, agg = p.agg || 'sum';
  if (data && !Array.isArray(data) && Array.isArray(data.values)) return shape(data.rows || data.y || data.values.map((_, i) => i + 1), data.cols || data.x || (data.values[0] || []).map((_, i) => i + 1), data.values.map((r) => r.map(toNumber)));
  if (Array.isArray(data) && Array.isArray(data[0])) { const [head, ...rows] = data; return shape(rows.map((r) => r[0]), head.slice(1), rows.map((r) => head.slice(1).map((_, i) => toNumber(r[i + 1])))); }
  if (isWide(p)) { const c = cartesian({ ...p, xType: 'category' }); return { ...shape(c.xs, c.series.map((s) => s.name), c.xs.map((_, i) => c.series.map((s) => s.values[i]))), note: c.note }; }
  const rows = (Array.isArray(data) ? data : []).filter((r) => r && typeof r === 'object'), get = (r, k, f) => (typeof k === 'function' ? k(r) : r[k ?? f]), at = new Map();
  const xs = (p.cols || uniq(rows.map((r) => get(r, p.x, 'x')))).filter((v) => v != null), ys = (p.rows || uniq(rows.map((r) => get(r, p.y, 'y')))).filter((v) => v != null);
  for (const r of rows) { const k = get(r, p.x, 'x') + '\u0001' + get(r, p.y, 'y'); if (!at.has(k)) at.set(k, []); at.get(k).push(toNumber(get(r, p.value, 'value'))); }
  const many = [...at.values()].some((v) => v.length > 1);
  return { ...shape(ys, xs, ys.map((y) => xs.map((x) => { const v = at.get(x + '\u0001' + y); return v ? aggregate(v, agg) : null; }))), note: many ? `同一格有好幾筆，顯示${AGG_NAME[agg]}` : '' };
}
const shape = (rows, cols, values) => ({ kind: 'matrix', rows: rows.map(String), cols: cols.map(String), values, note: '' });

function matrixPlan(d, W, fs, width) {
  const widest = Math.max(0, ...d.rows.map((t) => width(t))), left = Math.min(Math.ceil(widest) + 10, Math.round(W * 0.3)), step = (W - left) / Math.max(1, d.cols.length), n = d.rows.length;
  // 列多就矮一點，但不能矮到分不出來；格子不要比寬還高太多
  return { left, step, row: clamp(Math.min(step * 1.15, n > 40 ? 6 : n > 24 ? 12 : 30), n > 40 ? 3 : Math.min(fs + 2, 14), 34) };
}
function matrix(ctx, d, p, fmt) {
  const { W, fs } = ctx, n = d.cols.length, m = d.rows.length, { left, step, row } = matrixPlan(d, W, fs, ctx.width), gap = step > 9 && row > 9 ? 2 : step > 4 && row > 4 ? 1 : 0, flat = d.values.flat(), paint = painter(ctx, flat, p), r = Math.min(5, step / 4, row / 4);
  // 欄寬寫得下幾個字就先截短，真的太窄才隔幾欄寫一個
  const heads = d.cols.map((t) => fitText(t, step >= fs * 2.6 ? step - 4 : Math.min((W - left) / 2, fs * 8), ctx.width)), every = Math.max(1, Math.ceil((Math.max(...heads.map((t) => ctx.width(t))) + 6) / step)), rowEvery = Math.max(1, Math.ceil((fs + 3) / row)), height = m * row + fs + 10;
  const at = (i, j) => [left + j * step, i * row, step - gap, row - gap], ink = (v) => (paint.zero(v) ? 'var(--cht-ink-2)' : inkFor(paint.of(v)));
  const canvas = n * m > MANY ? (g) => { d.values.forEach((line, i) => line.forEach((v, j) => { if (!isNum(v)) return; const [x, y, w, h] = at(i, j); g.fillStyle = paint.zero(v) ? ctx.theme.empty : paint.of(v); g.fillRect(x, y, w, h); })); } : undefined;
  const texts = p.valueLabels !== 'none' && (p.valueLabels === 'all' || n * m <= 120) && row >= fs + 6, wide = texts ? Math.max(0, ...flat.filter(isNum).map((v) => ctx.width(fmt.short(v), fs - 0.5, 500))) : 0, write = texts && wide + 6 <= step - gap;
  const key = (i, j) => i * n + j;
  return {
    height, canvas, paint, keys: Array.from({ length: n * m }, (_, i) => i), first: 0,
    hit(x, y) { if (x < left - 6 || y < 0 || y > m * row + 4) return null; return key(clamp(Math.floor(y / row), 0, m - 1), clamp(Math.floor((x - left) / step), 0, n - 1)); },
    move(k, dir) { const i = Math.floor(k / n), j = k % n; return key(clamp(i + (dir === 'down') - (dir === 'up'), 0, m - 1), clamp(j + (dir === 'right') - (dir === 'left'), 0, n - 1)); },
    svg: html`<g>${d.rows.map((t, i) => i % rowEvery === 0 && html`<${T} key=${i} x="0" y=${i * row + (row - gap) / 2 + fs * 0.36} c="name">${fitText(t, left - 8, ctx.width)}<//>`)}</g>
      <g class="cht-fade">${!canvas && d.values.map((line, i) => line.map((v, j) => { const [x, y, w, h] = at(i, j), on = isNum(v), zero = on && paint.zero(v); return html`<g key=${key(i, j)}><rect x=${f2(x)} y=${f2(y)} width=${f2(w)} height=${f2(h)} rx=${f2(r)} class=${on ? (zero ? 'cht-zero-cell' : undefined) : 'cht-none'} fill=${on && !zero ? paint.of(v) : undefined} />${write && on && html`<text class="cht-t in" x=${f2(x + w / 2)} y=${f2(y + h / 2 + fs * 0.34)} text-anchor="middle" style=${{ fill: ink(v) }}>${fmt.short(v)}</text>`}</g>`; }))}</g>
      <g class="cht-x">${spaced(heads.map((name, j) => { const text = fitText(name, Math.max(step * every - 4, 24), ctx.width); return { j, text, w: ctx.width(text), x: left + j * step + (step - gap) / 2 }; }).filter((k) => k.j % every === 0 && k.text), { right: W, gap: 2 }).map((k) => html`<${T} key=${k.j} x=${k.x} y=${m * row + fs + 5} a="middle" c="n">${k.text}<//>`)}</g>`,
    focus(k) {
      const i = Math.floor(k / n), j = k % n, v = d.values[i]?.[j];
      if (v === undefined) return null;
      const [x, y, w, h] = at(i, j), title = `${d.rows[i]}　${d.cols[j]}`, value = isNum(v) ? fmt.value(v) : '沒有資料';
      return { x: x + w / 2, y, below: h + 10, title, rows: [{ color: isNum(v) && !paint.zero(v) ? paint.of(v) : undefined, name: p.valueName || '', value, dim: !isNum(v) }], text: `${title}：${value}`, datum: { row: d.rows[i], col: d.cols[j], value: v }, over: html`<rect class="cht-pick" x=${x - 1.5} y=${y - 1.5} width=${w + 3} height=${h + 3} rx=${r + 1.5} />` };
    }
  };
}

/* ---- 元件 ---- */

function tableOf(d, fmt) {
  const cell = (v) => (isNum(v) ? fmt.value(v) : '—');
  if (d.kind === 'matrix') return { head: ['', ...d.cols], rows: d.values.map((l, i) => [d.rows[i], ...l.map(cell)]), raw: d.values.map((l, i) => [d.rows[i], ...l]) };
  const list = d.dates.filter((t) => isNum(d.map.get(t)?.value)).reverse();
  return { head: ['日期', d.name || '數值'], rows: list.map((t) => [longDate(t, 'day', !d.oneYear), cell(d.map.get(t).value)]), raw: list.map((t) => [isoDate(t), d.map.get(t).value]), note: list.length < d.dates.length ? '只列有紀錄的日子。' : '' };
}

/** 熱力圖。有 date 欄位（或 mode="calendar"）畫日曆，其餘畫矩陣。用法見 index.mjs。 */
export const Heatmap = memo((p) => {
  const cal = p.mode ? p.mode === 'calendar' : !!p.year || !!p.from || looksDated(p), fs = fontSize(p.textSize);
  const d = useMemo(() => (cal ? calendarData(p) : matrixData(p)), [p.data, p.series, p.x, p.y, p.value, p.agg, p.year, p.from, p.to, p.today, p.weekStart, p.rows, p.cols, cal]);
  const fmt = useMemo(() => makeFormat(p.format, p.unit), [p.format, p.unit]), nums = cal ? [...d.map.values()].map((q) => q.value).filter(isNum) : d.values.flat().filter(isNum);
  const height = (W, theme) => { if (!nums.length) return 150; if (!cal) return d.rows.length * matrixPlan(d, W, fs, (t) => (theme ? theme.width(t, fs) : textWidth(t, fs))).row + fs + 10; const q = calendarRows(d.from, d.to, W, { weekStart: d.weekStart, gutter: fs + 10 }); return q.rows.length * (fs + 7 + q.pitch * 7 + 12) - 8; };
  const stats = cal && nums.length > 0 && p.stats !== false ? `${d.count} 天有紀錄${d.streak > 1 ? `，最長連續 ${d.streak} 天` : ''}` : '';
  const foot = (ctx) => html`<div class="cht-foot"><span>${stats}</span>${p.legend !== false && html`<${Scale} ctx=${ctx} paint=${painter(ctx, nums, p)} fmt=${fmt} />`}</div>`;
  return html`<${Frame} p=${!cal && !nums.length && d.note ? { ...p, note: d.note } : p} kind="heatmap" name=${cal ? '日曆熱力圖' : '熱力圖'} axisUnit empty=${!nums.length} height=${height} note=${d.note} aside=${{ width: () => 0, view: foot }}
    draw=${(ctx) => (cal ? calendar : matrix)(ctx, d, p, fmt)} table=${() => tableOf(d, fmt)}
    summary=${!nums.length ? '沒有資料' : cal ? `${longDate(d.from, 'day')} 到 ${longDate(d.to, 'day')}，${stats}，合計 ${fmt.value(sum(nums))}` : `${d.rows.length} 列 ${d.cols.length} 欄，最高 ${fmt.value(Math.max(...nums))}`} />`;
});

// 沒指定模式時：橫軸是一天一筆的日期就畫日曆
function looksDated({ data, x, y, value, cols }) {
  if (!data || cols || (y != null && value != null)) return false;
  const keys = Array.isArray(data) ? data.slice(0, 5).map((r) => (Array.isArray(r) ? null : r?.[typeof x === 'string' ? x : 'date'])) : data.values || data.series ? [] : Object.keys(data).slice(0, 5);
  return keys.length > 0 && keys.every((k) => toWall(k)?.grain === 'day' || toWall(k)?.grain === 'minute');
}
