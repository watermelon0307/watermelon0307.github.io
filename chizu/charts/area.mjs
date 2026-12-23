// 堆疊面積圖：看總量和組成怎麼一起變。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo, fontSize, roomy } from './frame.mjs';
import { cartesian, foldSeries } from './data.mjs';
import { makeFormat, isNum, percent, shares } from './format.mjs';
import { valueAxis, linear, linePath, areaPath, stack, sum } from './scale.mjs';
import { YAxis, TimeTicks, BandTicks, bandLabels, gutter, crisp } from './axis.mjs';
import { Dot, xScale, nearest, endLabels, tipRows, rowsText, datumAt, cartesianTable, xHead, summarize } from './line.mjs';

function draw(ctx, d, p, fmt) {
  const { W, H, fs, phone, hidden } = ctx, shown = d.series.filter((s) => !hidden.has(s.id)), pct = !!p.percent;
  const layers = stack(shown.map((s) => s.values), d.n, pct), vals = layers.flat(2);
  const axis = valueAxis(vals, { count: H < 140 ? 2 : 3, zero: true, max: pct ? 1 : p.max, integer: !pct && vals.every(Number.isInteger), minutes: fmt.type === 'duration' && !pct });
  const text = pct ? (v) => percent(v) : fmt.axis(axis.ticks), top = fs + 9, left = gutter(ctx, axis, text), end = d.n - 1;
  const names = !phone && p.valueLabels !== 'none' && shown.length <= 6 && W >= 460 ? shown.map((s) => s.name) : [], wide = Math.max(0, ...names.map((t) => ctx.width(t, fs, 500))), room = wide > 0 && wide + 14 <= W * 0.24;
  const right = W - (room ? wide + 14 : 4), at = xScale(d, left + 4, right - 1), labels = d.kind === 'time' ? null : bandLabels(ctx, d.labels, at, (right - left - 5) / Math.max(1, end), { thin: true }), foot = labels ? (labels.lines - 1) * (fs + 3) : 0;
  const bottom = H - fs - 11 - foot, y = linear(axis.min, axis.max, bottom, top), smooth = p.smooth !== false;
  // 一天只有一筆時畫不出面，補成一小段平的
  const xs = d.n === 1 ? [left + 4, right - 1] : d.xs.map((_, i) => at(i)), edge = (k, j) => xs.map((x, i) => [x, y(layers[k][d.n === 1 ? 0 : i][j])]);
  const dark = ctx.theme.tone === 'dark', areas = shown.map((s, k) => { const c = ctx.color(s, true); return { s, c, tint: dark ? ctx.theme.ramp(c, 5)[1] : c, top: edge(k, 1), low: edge(k, 0) }; });
  // 名稱寫在最右邊那一段的正中間；那段太薄就整組不寫，靠圖例
  const mid = areas.map((a, k) => ({ id: a.s.id, y: (y(layers[k][end][0]) + y(layers[k][end][1])) / 2, text: a.s.name }));

  return {
    keys: d.xs.map((_, i) => i), hit: (px) => (px < left - 24 || px > W ? null : nearest(px, at, d.n)),
    svg: html`<${YAxis} ctx=${ctx} axis=${axis} y=${y} text=${text} x1=${W} />
      <g class="cht-area">${areas.map((a, k) => html`<path key=${a.s.id} d=${areaPath(a.top, a.low.map((q) => q[1]).map((v, i) => [xs[i], v]), { smooth })} fill=${ctx.texture ? ctx.fill(a.c, k) : a.tint} fill-opacity=${ctx.texture ? 0.75 : dark ? 0.8 : 0.34} />`)}</g>
      <g class="cht-lines">${areas.map((a, k) => !(pct && k === areas.length - 1) && html`<path key=${a.s.id} class="cht-line" d=${linePath(a.top, { smooth })} stroke=${a.c} pathLength="1" />`)}</g>
      ${room && endLabels(ctx, mid, right + 9, top, bottom)}
      ${d.kind === 'time' ? html`<${TimeTicks} ctx=${ctx} ts=${d.ts} grain=${d.grain} x=${(t) => (d.n === 1 ? at(0) : linear(d.xs[0], d.xs[end], left + 4, right - 1)(t))} y=${H - 3} left=${left - 8} right=${Math.min(W, right + 20)} />`
        : html`<${BandTicks} ctx=${ctx} set=${labels} y=${H - 3 - foot} />`}`,
    focus(i) {
      if (!(i >= 0 && i < d.n)) return null;
      // 由上往下列，跟眼睛看到的順序一樣
      const order = [...shown].reverse(), whole = shares(order.map((s) => Math.abs(s.values[i] || 0))), rows = tipRows(d, order, i, fmt, (s) => ctx.color(s, true), 'rect').map((r, k) => (pct && !r.dim ? { ...r, value: `${whole[k]}%　${r.value}` } : r));
      if (!pct && shown.length > 1) rows.push({ name: '合計', value: fmt.value(sum(shown.map((s) => s.values[i]))) });
      const x = at(i), ys = shown.map((_, k) => y(layers[k][i][1]));
      return {
        x, y: Math.min(...ys, bottom), side: 'x', title: d.labels[i], rows, text: rowsText(d.labels[i], rows), datum: datumAt(d, i),
        under: html`<path class="cht-cross" d=${`M${crisp(x)},${top - 4}V${bottom}`} />`,
        over: html`<path class="cht-cross" d=${`M${crisp(x)},${Math.min(...ys)}V${bottom}`} />${areas.map((a, k) => isNum(a.s.values[i]) && html`<${Dot} key=${a.s.id} x=${x} y=${ys[k]} r=${3.5} color=${a.c} />`)}`
      };
    }
  };
}

/** 堆疊面積圖。percent 顯示占比（每一格都拉到 100%）。用法見 index.mjs。 */
export const StackedArea = memo((p) => {
  const full = useMemo(() => cartesian(p), [p.data, p.labels, p.x, p.y, p.series, p.every, p.agg, p.xType]), d = useMemo(() => ({ ...full, series: foldSeries(full.series) }), [full]);
  const fmt = useMemo(() => makeFormat(p.format, p.unit || (d.percent ? '%' : '')), [p.format, p.unit, d.percent]);
  // 負數沒辦法往上疊成一塊，硬疊會看起來像變少，直接說清楚
  const minus = d.series.some((s) => s.values.some((v) => v < 0));
  return html`<${Frame} p=${minus && !p.error ? { ...p, error: { title: '有負數，疊不起來', text: '堆疊面積只能加總正數。改用折線圖或長條圖就看得到。' } } : p} kind="area" name="堆疊面積圖" axisUnit=${!p.percent} empty=${!d.n || !d.series.some((s) => s.values.some((v) => isNum(v) && v !== 0))} items=${d.series} height=${(W) => roomy(W < 480 ? 204 : 250, fontSize(p.textSize))} note=${d.note}
    draw=${(ctx) => draw(ctx, d, p, fmt)} table=${() => cartesianTable(full, full.series, fmt, p.xName || xHead(full))} summary=${summarize(d, fmt)} />`;
});
