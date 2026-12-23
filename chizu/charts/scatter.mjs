// 散布圖：兩個數字之間有沒有關係。每一點是一筆紀錄；第三個數字可以用大小表示。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo, fontSize, roomy, SHAPES } from './frame.mjs';
import { makeFormat, isNum, toNumber } from './format.mjs';
import { readDates, longDate, sameYear } from './time.mjs';
import { plainName } from './data.mjs';
import { valueAxis, linear, trend, clamp, f2, extent, r1 } from './scale.mjs';
import { YAxis, XValueAxis, TimeTicks, gutter, crisp, T } from './axis.mjs';
import { fitText } from './measure.mjs';

const MANY = 1500, GROUPS = 6;
const pick = (row, key) => (typeof key === 'function' ? key(row) : row?.[key]);

/** [{x, y}]、[[x, y]]（第一列可以是欄名）、物件列＋欄位名 → 一致的點 */
export function scatterData(p) {
  const raw = Array.isArray(p.data) ? p.data : [];
  let rows = raw, names = {}, keys = { x: p.x, y: p.y, size: p.size, group: p.group, label: p.label };
  if (Array.isArray(raw[0])) {
    const head = raw[0].every((c) => toNumber(c) === null && !readDates([c]));
    if (head) names = { x: String(raw[0][0]), y: String(raw[0][1]) };
    rows = (head ? raw.slice(1) : raw).map(([x, y, size, group, label]) => ({ x, y, size, group, label })); keys = { x: 'x', y: 'y', size: 'size', group: 'group', label: 'label' };
  } else if (rows.length && typeof rows[0] === 'object') {
    const all = Object.keys(rows[0]), number = all.filter((k) => rows.every((r) => r[k] == null || r[k] === '' || toNumber(r[k]) !== null) && rows.some((r) => toNumber(r[k]) !== null && typeof r[k] !== 'boolean'));
    keys.x ??= 'x' in rows[0] ? 'x' : number.find((k) => k !== keys.y); keys.y ??= 'y' in rows[0] ? 'y' : number.find((k) => k !== keys.x);
    keys.size ??= 'size' in rows[0] ? 'size' : undefined; keys.group ??= 'group' in rows[0] ? 'group' : undefined; keys.label ??= ['label', 'name', 'title', '名稱'].find((k) => k in rows[0]);
  }
  const xs = rows.map((r) => pick(r, keys.x)), dates = p.xType === 'number' ? null : xs.every((v) => toNumber(v) !== null) ? null : readDates(xs.filter((v) => v != null && v !== ''));
  let k = 0, skipped = 0;
  const pts = [];
  rows.forEach((row, i) => {
    const blank = xs[i] == null || xs[i] === '', x = dates ? (blank ? null : dates.ts[k++]) : toNumber(xs[i]), y = toNumber(pick(row, keys.y));
    if (!isNum(x) || !isNum(y)) { skipped++; return; }
    const group = keys.group && pick(row, keys.group);
    pts.push({ x, y, size: keys.size ? Math.max(0, toNumber(pick(row, keys.size)) ?? 0) : null, group: group == null || group === '' ? (keys.group ? '沒有分類' : '') : String(group), label: keys.label && pick(row, keys.label) != null ? String(pick(row, keys.label)) : '', row, i });
  });
  const count = new Map();
  pts.forEach((q) => count.set(q.group, (count.get(q.group) || 0) + 1));
  // 顏色與形狀都只夠分六組；再多就把筆數少的併在一起
  const order = [...count.keys()], keep = order.length > GROUPS ? new Set([...order].sort((a, b) => count.get(b) - count.get(a)).slice(0, GROUPS - 1)) : new Set(order), rest = order.filter((g) => !keep.has(g));
  const groups = order.filter((g) => keep.has(g)).map((g, i) => ({ id: g, name: g, slot: i, mark: SHAPES[i], color: p.colors?.[g] }));
  if (rest.length) groups.push({ id: '__rest', name: `其他（${rest.length} 組）`, slot: -1, mark: 'circle' });
  const of = new Map(groups.map((g) => [g.id, g]));
  pts.forEach((q) => { q.g = of.get(q.group) || of.get('__rest'); });
  pts.sort((a, b) => a.x - b.x || a.y - b.y);
  const name = (k, fallback) => names[k] || (typeof keys[k] === 'string' && !['x', 'y', 'size'].includes(keys[k]) ? plainName(keys[k]) : fallback);
  return { pts, groups, dates: !!dates, grain: dates?.grain, xName: p.xName || name('x', dates ? '日期' : '橫軸'), yName: p.yName || name('y', '縱軸'), sizeName: p.sizeName || name('size', '大小'), sized: !!keys.size, note: skipped ? `有 ${skipped} 筆少了數字，沒有畫進來` : '' };
}

/** 用一句話講趨勢；筆數少或關係弱要照實說，不誇大 */
export function trendText(t, xName, yName, fx, fy) {
  if (!t) return '';
  if (t.n < 8) return `只有 ${t.n} 筆，還看不出趨勢`;
  if (t.r2 < 0.04 || !t.slope) return `${xName}和${yName}看不出關係`;
  const how = t.r2 >= 0.5 ? '關係很明顯' : t.r2 >= 0.16 ? '大致有關係' : '關係很弱';
  return `${xName}越多，${yName}通常越${t.slope > 0 ? '多' : '少'}（${how}，共 ${t.n} 筆）`;
}

// 各種記號畫到同一個面積，大小看起來才一致
const GLYPH = {
  circle: (g, x, y, r) => g.arc(x, y, r, 0, 7), square: (g, x, y, r) => g.rect(x - r * 0.89, y - r * 0.89, r * 1.78, r * 1.78),
  triangle: (g, x, y, r) => poly(g, [[x, y - r * 1.25], [x + r * 1.15, y + r * 0.78], [x - r * 1.15, y + r * 0.78]]), diamond: (g, x, y, r) => poly(g, [[x, y - r * 1.3], [x + r * 1.3, y], [x, y + r * 1.3], [x - r * 1.3, y]]),
  down: (g, x, y, r) => poly(g, [[x, y + r * 1.25], [x + r * 1.15, y - r * 0.78], [x - r * 1.15, y - r * 0.78]]),
  cross: (g, x, y, r) => { const a = r * 0.42, b = r * 1.12; poly(g, [[x - a, y - b], [x + a, y - b], [x + a, y - a], [x + b, y - a], [x + b, y + a], [x + a, y + a], [x + a, y + b], [x - a, y + b], [x - a, y + a], [x - b, y + a], [x - b, y - a], [x - a, y - a]]); }
};
const poly = (g, q) => { g.moveTo(...q[0]); q.slice(1).forEach((t) => g.lineTo(...t)); g.closePath(); };
// 同一套形狀，SVG 與畫布共用：把畫布指令錄成路徑
export function glyph(kind, x, y, r) {
  let d = '';
  const pen = { moveTo: (a, b) => { d += `M${f2(a)},${f2(b)}`; }, lineTo: (a, b) => { d += `L${f2(a)},${f2(b)}`; }, closePath: () => { d += 'Z'; }, rect: (a, b, w, h) => { d += `M${f2(a)},${f2(b)}h${f2(w)}v${f2(h)}h${f2(-w)}Z`; }, arc: (a, b, q) => { d += `M${f2(a - q)},${f2(b)}a${f2(q)},${f2(q)} 0 1 1 ${f2(2 * q)},0a${f2(q)},${f2(q)} 0 1 1 ${f2(-2 * q)},0Z`; } };
  GLYPH[kind](pen, x, y, r);
  return d;
}

function draw(ctx, d, p, fx, fy) {
  const { W, H, fs, hidden, theme } = ctx, pts = d.pts.filter((q) => !hidden.has(q.g.id)), xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), whole = (v) => v.every(Number.isInteger);
  const yAxis = valueAxis(ys, { count: H < 200 ? 3 : 4, zero: p.zero ?? 'auto', min: p.min, max: p.max, integer: whole(ys), minutes: fy.type === 'duration' }), textY = fy.axis(yAxis.ticks), top = fs * 2 + 12, foot = fs * 2 + 14, bottom = H - foot, left = gutter(ctx, yAxis, textY), [lo, hi] = extent(xs);
  const xAxis = d.dates ? null : valueAxis(xs, { count: ctx.phone ? 4 : 6, zero: p.xZero ?? 'auto', min: p.xMin, max: p.xMax, integer: whole(xs), minutes: fx.type === 'duration' }), a = d.dates ? lo : xAxis.min, b = d.dates ? hi : xAxis.max;
  const big = Math.max(...pts.map((q) => q.size || 0), 0), cap = clamp(W * 0.045, 12, 24), dense = pts.length > 400, base = p.radius || (dense ? 3 : 4.5), rOf = (q) => (d.sized && big > 0 ? Math.max(3, cap * Math.sqrt(q.size / big)) : base), pad = d.sized ? cap * 0.7 : 6;
  const x = b > a ? linear(a, b, left + pad, W - pad - 2) : () => (left + W) / 2, y = linear(yAxis.min, yAxis.max, bottom, top), color = (q) => ctx.color(q.g, true), order = d.sized ? [...pts].sort((q, t) => t.size - q.size) : pts, alpha = dense ? 0.55 : d.sized ? 0.72 : 0.9;
  const t = p.trend ? trend(pts.map((q) => [q.x, q.y])) : null, ends = t && lo < hi && clipLine(t, lo, hi, yAxis.min, yAxis.max);
  const canvas = pts.length > MANY ? (g) => { g.globalAlpha = alpha; for (const q of order) { g.fillStyle = color(q); g.beginPath(); GLYPH[q.g.mark](g, x(q.x), y(q.y), rOf(q)); g.fill(); } } : undefined;
  const at = new Map(); pts.forEach((q) => { const k = r1(x(q.x)) + ',' + r1(y(q.y)); if (!at.has(k)) at.set(k, []); at.get(k).push(q); });
  const xText = d.dates ? (v) => longDate(v, d.grain, !sameYear([lo, hi])) : (v) => fx.value(v), textX = d.dates ? null : fx.axis(xAxis.ticks), title = (name, text) => { const unit = text?.unit ? `（${text.unit}）` : ''; return fitText(name, W - ctx.width(unit), ctx.width) + unit; };
  const byId = new Map(pts.map((q) => [q.i, q]));
  return {
    canvas, keys: pts.map((q) => q.i), first: pts[0]?.i,
    hit(px, py, by) { let best = null, near = by === 'touch' ? 46 : 30; for (const q of pts) { const dx = x(q.x) - px; if (Math.abs(dx) > near + cap) continue; const far = Math.max(0, Math.hypot(dx, y(q.y) - py) - rOf(q)); if (far < near || (far === near && best && rOf(q) < rOf(best))) { near = far; best = q; } } return best ? best.i : null; },
    svg: html`<${YAxis} ctx=${ctx} axis=${yAxis} y=${y} text=${textY} unit="" x1=${W} />
      ${d.dates ? html`<${TimeTicks} ctx=${ctx} ts=${lo < hi ? [lo, hi] : [lo]} grain=${d.grain} x=${x} y=${bottom + fs + 5} left=${left - 8} right=${W} />` : html`<${XValueAxis} ctx=${ctx} axis=${xAxis} x=${x} text=${textX} unit="" y0=${top} y1=${bottom} grid=${false} />`}
      <${T} x="0" y=${fs - 1} c="title">${title(d.yName, textY)}<//><${T} x=${W} y=${H - 3} a="end" c="title">${title(d.xName, textX)}<//>
      ${ends && html`<path class="cht-refline" d=${`M${f2(x(ends[0][0]))},${f2(y(ends[0][1]))}L${f2(x(ends[1][0]))},${f2(y(ends[1][1]))}`} />`}
      ${!canvas && html`<g class="cht-pts cht-fade">${order.map((q) => html`<path key=${q.i} d=${glyph(q.g.mark, x(q.x), y(q.y), rOf(q))} fill=${color(q)} fill-opacity=${alpha} class=${dense ? '' : 'ringed'} />`)}</g>`}`,
    focus(id) {
      const q = byId.get(id);
      if (!q) return null;
      const px = x(q.x), py = y(q.y), same = at.get(r1(px) + ',' + r1(py)).filter((o) => o !== q), r = rOf(q), rows = [{ name: d.yName, value: fy.value(q.y) }, { name: d.xName, value: xText(q.x) }, ...(d.sized && isNum(q.size) ? [{ name: d.sizeName, value: makeFormat(p.sizeFormat, p.sizeUnit).value(q.size) }] : [])], name = q.label || (d.groups.length > 1 ? q.g.name : ''), more = same.length ? `同一個位置還有 ${same.length} 筆${same.some((o) => o.label) ? '：' + same.slice(0, 3).map((o) => o.label).filter(Boolean).join('、') : ''}` : '';
      return { x: px, y: py - r, below: r * 2 + 10, title: name && d.groups.length > 1 && q.label ? `${name}　${q.g.name}` : name, rows, note: more, text: `${name ? name + '：' : ''}${rows.map((o) => `${o.name} ${o.value}`).join('、')}${more ? '，' + more : ''}`, datum: { index: q.i, x: q.x, y: q.y, size: q.size, group: q.group, label: q.label, row: q.row, same: same.map((o) => o.row) },
        under: html`<path class="cht-cross" d=${`M${crisp(px)},${f2(py)}V${bottom}M${left},${crisp(py)}H${f2(px)}`} />`, over: html`<path d=${glyph(q.g.mark, px, py, r + 1)} fill=${color(q)} class="cht-dot" />` };
    }
  };
}
// 趨勢線只畫在圖面內，超出的部分裁掉
function clipLine({ slope, intercept }, lo, hi, y0, y1) {
  const f = (x) => intercept + slope * x, fix = (x) => { const y = f(x); return y >= y0 && y <= y1 ? [x, y] : slope ? [clamp((clamp(y, y0, y1) - intercept) / slope, lo, hi), clamp(y, y0, y1)] : null; }, a = fix(lo), b = fix(hi);
  return a && b && a[0] < b[0] ? [a, b] : null;
}

/** 散布圖／泡泡圖。用法見 index.mjs。 */
export const ScatterChart = memo((p) => {
  const d = useMemo(() => scatterData(p), [p.data, p.x, p.y, p.size, p.group, p.label, p.xType, p.colors]), fy = useMemo(() => makeFormat(p.format, p.unit), [p.format, p.unit]), fx = useMemo(() => makeFormat(p.xFormat, p.xUnit), [p.xFormat, p.xUnit]);
  const said = p.trend ? trendText(trend(d.pts.map((q) => [q.x, q.y])), d.xName, d.yName) : '', one = sameYear(d.dates && d.pts.length ? d.pts.map((q) => q.x) : [0]), cellX = (v) => (d.dates ? longDate(v, d.grain, !one) : fx.value(v)), named = d.pts.some((q) => q.label), many = d.groups.length > 1;
  const head = [...(named ? ['名稱'] : []), d.xName, d.yName, ...(d.sized ? [d.sizeName] : []), ...(many ? ['分類'] : [])], row = (q, x, y) => [...(named ? [q.label] : []), x, y, ...(d.sized ? [q.size] : []), ...(many ? [q.group] : [])];
  return html`<${Frame} p=${p} kind="scatter" name="散布圖" axisUnit empty=${!d.pts.length} items=${many ? d.groups : []} height=${(W) => roomy(W < 480 ? 268 : 320, fontSize(p.textSize))} note=${[said, d.note].filter(Boolean).join('；')}
    draw=${(ctx) => draw(ctx, d, p, fx, fy)} table=${() => ({ head, rows: d.pts.map((q) => row(q, cellX(q.x), fy.value(q.y))), raw: d.pts.map((q) => row(q, d.dates ? cellX(q.x) : q.x, q.y)) })} summary=${`${d.pts.length} 筆，${d.xName}與${d.yName}${said ? '，' + said : ''}`} />`;
});
