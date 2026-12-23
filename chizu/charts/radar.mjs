// 雷達圖：幾個面向一起看，哪邊突出、哪邊凹下去。少於三個面向畫不成形狀，自動改用長條圖。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo, fontSize, roomy } from './frame.mjs';
import { cartesian, foldSeries } from './data.mjs';
import { makeFormat, isNum, toNumber, percent, withUnit } from './format.mjs';
import { valueAxis, polar, f2, clamp } from './scale.mjs';
import { T, overlap } from './axis.mjs';
import { wrapText } from './measure.mjs';
import { Dot, tipRows, rowsText, datumAt, cartesianTable } from './line.mjs';
import { BarChart } from './bar.mjs';

const TAU = Math.PI * 2, SHOW = 4;

/** 每一列可以帶自己的滿分（max 欄位），不同單位的面向才能放在同一張圖 */
function radarData(p) {
  const rows = Array.isArray(p.data) && p.data.every((r) => r && typeof r === 'object' && !Array.isArray(r)) ? p.data : null, own = rows?.some((r) => isNum(toNumber(r.max)));
  const d = cartesian({ ...p, xType: 'category', data: own ? rows.map(({ max, ...r }) => r) : p.data }), full = own ? new Map(rows.map((r) => [String(p.x ? (typeof p.x === 'function' ? p.x(r) : r[p.x]) : r.name ?? r.label ?? r.title ?? Object.values(r)[0]), toNumber(r.max)])) : null;
  return { ...d, series: foldSeries(d.series, SHOW), all: d.series, full: full && d.labels.map((l) => full.get(l)) };
}

/**
 * 名稱排在外圈：左右兩側靠外對齊，上下置中；半徑是扣掉名稱之後還能畫多大。
 * 三角形、五邊形上下不對稱，圓心跟著往下移，圖才會在正中間，不會下面空一塊。
 */
function layTags(labels, lines, { W, H, lh, lead, wide, a, width, fs }) {
  const names = labels.map((l, i) => { const text = wrapText(l, wide, width, lines), w = Math.max(...text.map((t) => width(t))), s = Math.sin(a(i)), c = Math.cos(a(i)); return { lines: text, w, s, c, side: Math.abs(s) > 0.2 }; });
  const cx = W / 2, room = Math.min(...names.map((q) => (Math.abs(q.s) > 0.05 ? (W / 2 - (q.side ? q.w : q.w / 2) - 1) / Math.abs(q.s) : Infinity))), high = (q) => q.lines.length * lh * (q.side ? 0.6 : 1);
  const reach = (R, dir) => Math.max(...names.map((q) => R * q.c * dir + (q.side || q.c * dir > 0 ? high(q) : 0)));   // 往上（1）或往下（-1）要占多高
  let R = Math.min(room, H);
  for (let i = 0; i < 24 && reach(R, 1) + reach(R, -1) > H - 2; i++) R -= Math.max(0.5, (reach(R, 1) + reach(R, -1) - H + 2) / 2);
  const r = Math.max(36, R - lead), up = reach(r + lead, 1), cy = up + (H - up - reach(r + lead, -1)) / 2;
  const tags = names.map((q, i) => { const [x, y] = polar(cx, cy, r + lead, a(i)), h = q.lines.length * lh, line = q.side ? y - h / 2 + fs * 0.92 + (q.c > 0.5 ? -4 : q.c < -0.5 ? 4 : 0) : q.c > 0 ? y - h + fs : y + fs * 0.9; return { ...q, x: q.side ? (q.s > 0 ? x : x - q.w) : x - q.w / 2, y: line - fs * 0.9, h, tx: x, base: line, anchor: q.side ? (q.s > 0 ? 'start' : 'end') : 'middle' }; });
  return { r, tags, cx, cy };
}

function draw(ctx, d, p, fmt) {
  const { W, H, fs, phone, hidden } = ctx, n = d.n, shown = d.series.filter((s) => !hidden.has(s.id)), vals = shown.flatMap((s) => s.values).filter(isNum), top = d.full ? 1 : valueAxis([0, ...vals, p.max].filter(isNum), { count: 4, zero: true, max: p.max }), max = d.full ? 1 : top.max, ticks = d.full ? [0.25, 0.5, 0.75, 1] : top.ticks.filter((t) => t > 0);
  const ratio = (i, v) => clamp(v / (d.full ? d.full[i] || 1 : max || 1), 0, 1), text = d.full ? (v) => percent(v) : fmt.axis(top.ticks), lh = fs + 3, lead = Math.max(10, fs * 0.85), wide = Math.min(W * (phone ? 0.25 : 0.24), fs * 9), a = (i) => (i * TAU) / n;
  const base = { W, H, lh, lead, wide, a, width: ctx.width, fs };
  // 兩行的名稱在小圖上會撞到隔壁，撞到就全部改成一行
  const two = layTags(d.labels, 2, base), { r, tags, cx, cy } = two.tags.some((q, i) => two.tags.slice(i + 1).some((o) => overlap(q, o))) ? layTags(d.labels, 1, base) : two;
  const at = (i, k) => polar(cx, cy, r * k, a(i)), ringOf = (k) => 'M' + d.labels.map((_, i) => at(i, k).map(f2).join()).join('L') + 'Z';
  // 沒有資料的面向不能當成 0：跳過那個頂點，形狀直接連到下一個有資料的
  const shapes = shown.map((s) => ({ s, c: ctx.color(s, true), pts: s.values.map((v, i) => (isNum(v) ? at(i, ratio(i, v)) : null)) }));
  const gone = d.labels.map((_, i) => shapes.length > 0 && shapes.every((q) => !q.pts[i]));
  // 相鄰的兩點連實線；中間跳過了沒資料的面向，連虛線
  const edges = (pts, dashed) => { const on = pts.map((q, i) => (q ? i : -1)).filter((i) => i >= 0); return on.length < 2 ? '' : on.map((i, k) => { const j = on[(k + 1) % on.length], near = (i + 1) % n === j; return near === dashed || (on.length === 2 && k) ? '' : `M${pts[i].map(f2).join()}L${pts[j].map(f2).join()}`; }).join(''); };
  const path = (pts) => { const q = pts.filter(Boolean); return q.length > 1 ? 'M' + q.map((t) => t.map(f2).join()).join('L') + 'Z' : ''; };
  // 圈的數字寫在正上方那條軸旁邊，碰到名稱就換到另一邊，兩邊都不行就不寫
  const mids = [];
  // 先放最外圈，再放中間那圈；圖很小時兩個會擠在一起，就只留最外圈
  for (const t of [ticks[ticks.length - 1], ticks.length > 2 && ticks[Math.floor((ticks.length - 1) / 2)]].filter(Boolean)) {
    const label = t === ticks[ticks.length - 1] && text.unit && fmt.type === 'duration' ? withUnit(text(t), text.unit) : text(t), w = ctx.width(label, fs - 1.5), y = cy - r * (d.full ? t : t / max) + fs * 0.36;
    const spot = [{ x: cx + 4, tx: cx + 4 }, { x: cx - 4 - w, tx: cx - 4, a: 'end' }].map((q) => ({ ...q, t, label, w, y: y - fs * 0.85, h: fs, base: y })).find((q) => ![...tags, ...mids].some((o) => overlap(q, o)));
    if (spot) mids.push(spot);
  }
  return {
    keys: d.xs.map((_, i) => i), first: 0,
    hit(x, y) { const dx = x - cx, dy = y - cy; if (Math.hypot(dx, dy) > r + 46) return null; return Math.round((((Math.atan2(dx, -dy) + TAU) % TAU) / TAU) * n) % n; },
    svg: html`<g>${ticks.map((t) => html`<path key=${t} class=${t === ticks[ticks.length - 1] ? 'cht-zero' : 'cht-grid'} style="shape-rendering:auto" d=${ringOf(d.full ? t : t / max)} />`)}${d.labels.map((_, i) => { const [x, y] = at(i, 1); return html`<path key=${i} class="cht-grid" style="shape-rendering:auto" d=${`M${cx},${cy}L${f2(x)},${f2(y)}`} />`; })}</g>
      <g class="cht-pop">${shapes.map((q, i) => html`<g key=${q.s.id}><path d=${path(q.pts)} fill=${ctx.texture ? ctx.fill(q.c, i) : q.c} fill-opacity=${shapes.length > 1 ? 0.1 : 0.2} />${q.pts.every(Boolean) ? html`<path class="cht-line" d=${path(q.pts)} stroke=${q.c} style="animation:none" />` : html`<path class="cht-line" d=${edges(q.pts, false)} stroke=${q.c} style="animation:none" /><path class="cht-line dash" d=${edges(q.pts, true)} stroke=${q.c} stroke-opacity=".7" style="animation:none" />`}${shapes.length < 3 && q.pts.map((t, j) => t && html`<${Dot} key=${j} x=${t[0]} y=${t[1]} r=${3} color=${q.c} />`)}</g>`)}</g>
      <g>${mids.map((q) => html`<${T} key=${q.t} x=${q.tx} y=${q.base} a=${q.a} c="n halo tiny">${q.label}<//>`)}</g>
      <g>${tags.map((q, i) => html`<g key=${i}>${q.lines.map((t, j) => html`<${T} key=${j} x=${q.tx} y=${q.base + j * lh} a=${q.anchor} c=${gone[i] ? 'off' : 'name'}>${t}<//>`)}</g>`)}</g>`,
    focus(i) {
      if (!(i >= 0 && i < n)) return null;
      const on = shapes.filter((q) => q.pts[i]), far = Math.max(0.2, ...on.map((q) => ratio(i, q.s.values[i]))), [x, y] = at(i, far), rows = tipRows(d, shown, i, fmt, (s) => ctx.color(s, true)).map((q) => (d.full && !q.dim ? { ...q, value: `${q.value}　滿分 ${fmt.value(d.full[i])}` } : q)), [ex, ey] = at(i, 1);
      if (rows.length === 1 && d.series.length === 1 && shown[0].name === '數值') rows[0].name = '';
      return { x, y, title: d.labels[i], rows, text: rowsText(d.labels[i], rows), datum: datumAt(d, i), under: html`<path class="cht-cross" style="shape-rendering:auto" d=${`M${cx},${cy}L${f2(ex)},${f2(ey)}`} />`, over: html`${on.map((q) => html`<${Dot} key=${q.s.id} x=${q.pts[i][0]} y=${q.pts[i][1]} r=${4.5} color=${q.c} />`)}` };
    }
  };
}

/** 雷達圖。用法見 index.mjs。 */
export const RadarChart = memo((p) => {
  const d = useMemo(() => radarData(p), [p.data, p.labels, p.x, p.y, p.series, p.agg]), fmt = useMemo(() => makeFormat(p.format, p.unit), [p.format, p.unit]);
  if (d.n > 0 && d.n < 3) return html`<${BarChart} ...${p} data=${{ labels: d.labels, series: d.series.map((s) => ({ name: s.name, values: s.values, color: s.color })) }} note=${[p.note, '不到三個面向，先用長條圖。'].filter(Boolean).join('　')} />`;
  const minus = d.series.some((s) => s.values.some((v) => v < 0)), blank = d.labels.filter((_, i) => d.series.length && d.series.every((s) => !isNum(s.values[i]))), many = d.all.length > SHOW ? `超過 ${SHOW} 組會看不清楚，其餘先併成「其他」，全部在表格裡` : '';
  return html`<${Frame} p=${p} kind="radar" name="雷達圖" empty=${!d.n || !d.series.some((s) => s.values.some(isNum))} items=${d.series.map((s) => ({ ...s, mark: 'line' }))} height=${(W) => roomy(clamp(W * 0.86, 220, 300), fontSize(p.textSize))} note=${[d.note, many, minus ? '負數畫在正中間' : '', blank.length && blank.length < d.n ? `${blank.slice(0, 3).join('、')}${blank.length > 3 ? '等' : ''}沒有資料` : ''].filter(Boolean).join('；')}
    draw=${(ctx) => draw(ctx, d, p, fmt)} table=${() => cartesianTable({ ...d, series: d.all }, d.all, fmt, p.xName || '面向')} summary=${d.n ? `${d.n} 個面向，${d.all.length > 1 ? d.all.map((s) => s.name).join('、') : d.labels.map((l, i) => `${l} ${isNum(d.all[0].values[i]) ? fmt.value(d.all[0].values[i]) : '沒有資料'}`).join('、')}` : '沒有資料'} />`;
});
