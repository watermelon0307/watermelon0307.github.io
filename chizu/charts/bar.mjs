// 長條圖：直的、橫的、分組、堆疊、正負值。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo, fontSize, roomy } from './frame.mjs';
import { inkFor } from './theme.mjs';
import { cartesian, foldSeries, aggregate } from './data.mjs';
import { makeFormat, isNum, percent, shares } from './format.mjs';
import { valueAxis, linear, band, barPath, stack, clamp, extent, sum } from './scale.mjs';
import { YAxis, XValueAxis, BandTicks, bandLabels, refLayout, refLines, refLabel, refNote, gutter, topTick, overlap, crisp, T } from './axis.mjs';
import { textWidth, fitText, wrapText } from './measure.mjs';
import { tipRows, rowsText, datumAt, cartesianTable, xHead, summarize } from './line.mjs';

const GAP = 2, ROUND = 5, THICK = 22, MAX_ROWS = 24;

// 只有一組時：正值用第一格、負值用相鄰的那格（驗證過分得開）；有指定重點就把其他的退成淡色
function painter(ctx, d, p, shown) {
  const one = d.series.length === 1, marks = p.highlight == null ? null : [].concat(p.highlight).map(String);
  const key = (i) => [String(d.xs[i]), d.labels[i], d.ts ? new Date(d.ts[i]).toISOString().slice(0, d.grain === 'year' ? 4 : d.grain === 'month' ? 7 : 10) : ''];
  const lit = marks && d.xs.map((_, i) => marks.some((m) => m === String(i) || key(i).includes(m)));
  return {
    lit,
    of(s, i, v) {
      const own = one && p.colorOf?.(datumAt(d, i));
      const c = own ? ctx.color({ color: own }) : one && v < 0 && p.negative !== 'same' && !s.color ? ctx.theme.colors[1] : ctx.color(s);
      return lit && !lit[i] ? ctx.theme.ramp(c, 5)[ctx.theme.tone === 'dark' ? 0 : 1] : c;
    },
    fill(s, i, v) { return ctx.fill(this.of(s, i, v), one ? 0 : shown.indexOf(s)); }
  };
}

const layersOf = (shown, n, p) => (p.stacked ? stack(shown.map((s) => s.values), n, p.stacked === 'percent') : null);
const valuesOf = (shown, layers) => (layers ? layers.flat(2) : shown.flatMap((s) => s.values));
const wholeNumbers = (v) => v.every((x) => !isNum(x) || Number.isInteger(x));

/** 一格裡每一段的像素位置：[起點, 終點, 序列, 原值, 是不是最外面那段] */
function parts(shown, layers, i, scale) {
  if (!layers) return shown.map((s) => (isNum(s.values[i]) && s.values[i] !== 0 ? [scale(0), scale(s.values[i]), s, s.values[i], true] : null));
  const outer = { up: -1, down: -1 };
  shown.forEach((s, k) => { const [a, b] = layers[k][i]; if (b > a) outer.up = k; else if (b < a) outer.down = k; });
  return shown.map((s, k) => { const [a, b] = layers[k][i]; return a === b ? null : [scale(a), scale(b), s, s.values[i], k === outer.up || k === outer.down]; });
}

function vertical(ctx, d, p, fmt, set) {
  const { W, H, fs, hidden } = ctx, shown = d.series.filter((s) => !hidden.has(s.id)), refs = refLines(p, shown), layers = layersOf(shown, d.n, p), pct = p.stacked === 'percent';
  const vals = valuesOf(shown, layers), nice = valueAxis([...vals, ...refs.map((r) => r.value)], { count: H < 140 ? 2 : 3, zero: true, min: p.min, max: pct ? 1 : p.max, integer: !pct && wholeNumbers(vals), minutes: fmt.type === 'duration' && !pct });
  const text = pct ? (v) => percent(v) : fmt.axis(nice.ticks), one = shown.length === 1 && !layers;
  // 每一條都標得下數字時就不需要左邊的刻度，少一層東西。時間長度每個都帶「小時」，標滿反而吵，留刻度就好
  const wide = Math.max(0, ...(one ? shown[0].values.filter(isNum).map((v) => ctx.width(fmt.short(v), fs, 500)) : [0])), every = one && p.valueLabels !== 'none' && p.valueLabels !== 'max' && (p.valueLabels === 'all' || (d.n <= 12 && fmt.type !== 'duration')) && wide <= W / d.n - 4;
  // 沒有刻度時不用湊整數，讓長條用滿高度
  const [lo, hi] = extent([0, ...vals]), axis = every && !refs.length && p.max == null && p.min == null && hi > lo ? { ...nice, min: lo, max: hi } : nice, neg = axis.min < 0;
  const left = every ? 0 : gutter(ctx, axis, text), top = fs + 9, bands = band(d.n, left, W, { thick: THICK * (fs / 12), fill: layers || shown.length === 1 ? 0.62 : 0.8 });
  // 名稱要幾行，要等知道每一格真正多寬才準
  const names = set.at(bands), bottom = H - Math.max(1, names.lines) * (fs + 3) - 7, y = linear(axis.min, axis.max, bottom - (neg ? fs + 4 : 0), top), paint = painter(ctx, d, p, shown);
  const m = shown.length, w = layers || m === 1 ? bands.size : Math.max(1.5, Math.min(THICK * (fs / 12), (bands.step * 0.8 - GAP * (m - 1)) / m)), group = layers || m === 1 ? w : w * m + GAP * (m - 1), r = Math.min(ROUND, w / 2.4);

  const bars = d.xs.map((_, i) => parts(shown, layers, i, y).map((q, k) => {
    if (!q) return null;
    const [a, b, s, v, outer] = q, x = bands.at(i) - group / 2 + (layers || m === 1 ? 0 : k * (w + GAP)), up = b < a, gap = layers && a !== y(0) ? GAP : 0, lo = Math.min(a, b) + (up ? 0 : gap), h = Math.max(1, Math.abs(a - b) - gap);
    return html`<path key=${s.id + i} class=${up ? 'cht-up' : 'cht-down'} d=${barPath(x, lo, w, h, outer ? r : 0, up ? 'up' : 'down')} fill=${paint.fill(s, i, v)} />`;
  }));
  const peak = one && shown[0].values.reduce((best, v, i) => (isNum(v) && (best < 0 || v > shown[0].values[best]) ? i : best), -1);
  const named = !one || p.valueLabels === 'none' ? [] : every ? d.xs.map((_, i) => i) : paint.lit ? d.xs.map((_, i) => i).filter((i) => paint.lit[i]) : d.n > 1 && peak >= 0 ? [peak] : [];
  const unitBox = every ? null : topTick(ctx, axis, y, text);
  const caps = named.filter((i) => isNum(shown[0].values[i])).map((i) => { const v = shown[0].values[i], label = fmt.short(v), w = ctx.width(label, fs, 500), x = clamp(bands.at(i), Math.max(0, left - 6) + w / 2, W - w / 2), base = v < 0 ? y(v) + fs + 3 : y(v) - 6; return { i, label, x: x - w / 2, y: base - fs, w, h: fs + 4, cx: x, base }; }).filter((c) => !unitBox || !overlap(c, unitBox));
  const marks = refLayout({ ctx, refs, y, taken: [...caps, ...(unitBox ? [unitBox] : [])], text: pct ? percent : fmt.short, x0: left, x1: W, top, bottom, busy: (x0, x1, y0, y1) => d.xs.filter((_, i) => { const at = bands.at(i), t = Math.min(y(0), ...shown.map((s, k) => y(layers ? Math.max(...layers[k][i]) : s.values[i] || 0))); return at + group / 2 > x0 && at - group / 2 < x1 && t < y1; }).length });
  const tall = (i) => Math.min(y(0), ...shown.map((s, k) => y(layers ? Math.max(...layers[k][i]) : isNum(s.values[i]) ? s.values[i] : 0)));

  return {
    unitShown: !every, keys: d.xs.map((_, i) => i), hit: (px) => (px < left - 6 || px > W ? null : bands.index(px)),
    svg: html`${every ? html`<path class="cht-zero" d=${`M0,${crisp(y(0))}H${W}`} />` : html`<${YAxis} ctx=${ctx} axis=${axis} y=${y} text=${text} x1=${W} />`}
      <g>${bars}</g>${neg && html`<path class="cht-zero" d=${`M${every ? 0 : left},${crisp(y(0))}H${W}`} />`}${marks.lines}<g class="cht-fade">${caps.map((c) => html`<${T} key=${c.i} x=${c.cx} y=${c.base} a="middle" c="val halo">${c.label}<//>`)}</g>${marks.names}
      <${BandTicks} ctx=${ctx} set=${names} y=${bottom + fs + 6} />`,
    focus: (i) => focusOf(ctx, d, p, fmt, { shown, layers, i, refs, paint, x: bands.at(i), y: tall(i) - (every ? fs + 2 : 0), under: html`<rect class="cht-hover" x=${bands.at(i) - bands.step / 2 + 1} y=${top - 4} width=${bands.step - 2} height=${bottom - top + 4} rx=${Math.min(8, bands.step / 4)} />`, below: 20 })
  };
}

function focusOf(ctx, d, p, fmt, o) {
  const { shown, layers, i, refs, paint } = o;
  if (!(i >= 0 && i < d.n)) return null;
  const pct = p.stacked === 'percent', total = sum(shown.map((s) => Math.abs(s.values[i] || 0))), one = shown.length === 1;
  // 堆疊時由上往下列，跟眼睛看到的順序一樣
  const order = layers && !o.flat ? [...shown].reverse() : shown, whole = pct && shares(order.map((s) => Math.abs(s.values[i] || 0)));
  const rows = tipRows(d, order, i, fmt, (s) => paint.of(s, i, s.values[i]), 'rect').map((r, k) => (pct && total && !r.dim ? { ...r, value: `${whole[k]}%　${r.value}` } : r));
  if (layers && !one && !pct) rows.push({ name: '合計', value: fmt.value(sum(shown.map((s) => s.values[i]))) });
  // 只有一組時圖名已經說明是什麼，不用再重複序列名稱
  if (one && !rows[0].dim && d.series.length === 1) rows[0].name = p.yName || (shown[0].name === '數值' ? '' : shown[0].name);
  return { x: o.x, y: o.y, side: o.side || 'top', below: o.below, title: d.labels[i], rows, note: refNote(refs, fmt.value), under: o.under, text: rowsText(d.labels[i], rows), datum: datumAt(d, i) };
}

/* ---- 橫條 ---- */

const rowPlan = (labels, { W, fs, width }, m, layers) => {
  const widest = Math.max(0, ...labels.map((t) => width(t))), k = fs / 12, side = widest <= W * 0.34, bar = layers || m === 1 ? (side ? 18 : 12) * k : Math.max(7, (side ? 11 : 9) * k), body = layers || m === 1 ? bar : bar * m + GAP * (m - 1);
  return { side, label: side ? Math.ceil(widest) + 10 : 0, bar, body, row: side ? Math.max(body + 12 * k, fs * 2.3) : body + fs * 1.5 + 13 * k };
};

// 參考線的字寫在最上面，靠太近就分兩行；第三條再擠不下就只留線，數字在提示裡
function refTags(ctx, refs, x, fmt, [from, to]) {
  const ends = [], list = refs.filter((q) => x(q.value) >= from - 1 && x(q.value) <= to + 1).map((q) => { const px = crisp(x(q.value)), text = refLabel(q, fmt.short, ctx, ctx.W * 0.6), w = ctx.width(text); return { ...q, px, text, w, x: clamp(px, w / 2, ctx.W - w / 2), lane: null }; }).sort((a, b) => a.x - a.w / 2 - (b.x - b.w / 2));
  for (const q of list) { const start = q.x - q.w / 2, lane = [0, 1].find((k) => ends[k] === undefined || start > ends[k] + 8); if (lane === undefined || q.w > ctx.W) continue; q.lane = lane; ends[lane] = start + q.w; }
  return { list, lanes: ends.length };
}

function horizontal(ctx, d, p, fmt) {
  const { W, fs, hidden } = ctx, shown = d.series.filter((s) => !hidden.has(s.id)), refs = refLines(p, shown), layers = layersOf(shown, d.n, p), pct = p.stacked === 'percent', plan = rowPlan(d.labels, ctx, shown.length, layers);
  const vals = valuesOf(shown, layers), [lo, hi] = extent([0, ...vals, ...refs.map((r) => r.value)]), total = (i) => sum(shown.map((s) => s.values[i]));
  const tag = (i, s) => (layers ? (pct ? '' : fmt.short(total(i))) : isNum(s.values[i]) ? fmt.short(s.values[i]) : '—');
  const every = p.valueLabels !== 'none' && (layers || shown.length <= 3), tagW = every ? Math.max(0, ...d.xs.flatMap((_, i) => (layers ? [ctx.width(tag(i), fs, 500)] : shown.map((s) => ctx.width(tag(i, s), fs, 500))))) + 8 : 0;
  const axis = every && !refs.length ? null : valueAxis([lo, hi], { count: ctx.phone ? 3 : 4, zero: true, max: pct ? 1 : p.max, integer: !pct && wholeNumbers(vals), minutes: fmt.type === 'duration' && !pct }), a = axis ? axis.min : p.min ?? lo, b = axis ? axis.max : pct ? 1 : p.max ?? hi;
  const x0 = plan.label + (lo < 0 ? tagW : 0), x1 = W - (hi > 0 || !lo ? tagW : 0), x = linear(a, b || (a ? 0 : 1), x0, x1), paint = painter(ctx, d, p, shown), tags = refTags(ctx, refs, x, fmt, [x0, x1]), top = tags.lanes ? tags.lanes * (fs + 4) + 6 : 2, foot = axis && !every ? fs + 10 : 2, rowY = (i) => top + i * plan.row, barY = (i) => rowY(i) + (plan.side ? (plan.row - plan.body) / 2 : fs * 1.5 + 3), height = top + d.n * plan.row + foot, text = axis && fmt.axis(axis.ticks);
  const r = Math.min(ROUND, plan.bar / 2.4);

  const rows = d.xs.map((_, i) => {
    const whole = pct && shares(shown.map((s) => Math.abs(s.values[i] || 0)));
    const by = barY(i), segs = parts(shown, layers, i, x), end = layers ? Math.max(x(0), ...segs.filter(Boolean).map((q) => Math.max(q[0], q[1]))) : 0;
    return html`<g key=${i}>
      <${T} x="0" y=${plan.side ? by + plan.body / 2 + fs * 0.35 : rowY(i) + fs + 2} c=${paint.lit && !paint.lit[i] ? '' : 'name'}>${plan.side ? d.labels[i] : fitText(d.labels[i], W, ctx.width)}<//>
      ${segs.map((q, k) => {
        if (!q) return null;
        const [p0, p1, s, v, outer] = q, right = p1 > p0, gap = layers && p0 !== x(0) ? GAP : 0, sx = Math.min(p0, p1) + (right ? gap : 0), w = Math.max(1.5, Math.abs(p1 - p0) - gap), sy = by + (layers ? 0 : k * (plan.bar + GAP)), c = paint.of(s, i, v), inside = pct && whole[k] + '%';
        return html`<g key=${s.id}><path class=${right ? 'cht-right' : 'cht-left'} d=${barPath(sx, sy, w, plan.bar, outer ? r : 0, right ? 'right' : 'left')} fill=${paint.fill(s, i, v)} />
          ${inside && ctx.width(inside, fs - 0.5) + 10 <= w && plan.bar >= fs + 3 && html`<text class="cht-t in" x=${sx + w / 2} y=${sy + plan.bar / 2 + fs * 0.35} text-anchor="middle" style=${{ fill: inkFor(c) }}>${inside}</text>`}</g>`;
      })}
      ${every && (layers ? !pct && html`<${T} x=${end + 6} y=${by + plan.bar / 2 + fs * 0.35} c="val">${tag(i)}<//>` : shown.map((s, k) => { const v = s.values[i], left = v < 0; return html`<${T} key=${s.id} x=${isNum(v) ? x(v) + (left ? -6 : 6) : x(0) + 6} y=${by + k * (plan.bar + GAP) + plan.bar / 2 + fs * 0.35} a=${left ? 'end' : 'start'} c="val">${tag(i, s)}<//>`; }))}
    </g>`;
  });
  return {
    height, unitShown: !!axis && !every, keys: d.xs.map((_, i) => i), hit: (_, py) => (py < top - 4 || py > height ? null : clamp(Math.floor((py - top) / plan.row), 0, d.n - 1)),
    svg: html`${axis && !every && html`<${XValueAxis} ctx=${ctx} axis=${axis} x=${x} text=${pct ? percent : text} y0=${top} y1=${height - foot} />`}<g>${rows}</g>${lo < 0 && html`<path class="cht-zero" d=${`M${crisp(x(0))},${top}V${height - foot}`} />`}
      ${tags.list.map((q, i) => html`<g key=${i}><path class=${'cht-refline ' + (q.kind || '')} d=${`M${q.px},${(q.lane == null ? top : q.lane * (fs + 4) + fs + 6) - 4}V${height - foot}`} />${q.lane != null && html`<${T} x=${q.x} y=${q.lane * (fs + 4) + fs - 1} a="middle" c="ref">${q.text}<//>`}</g>`)}`,
    focus: (i) => focusOf(ctx, d, p, fmt, { flat: true, shown, layers, i, refs, paint, x: clamp((x(0) + Math.max(x(0), ...shown.map((s, k) => x(layers ? Math.max(...layers[k][i]) : s.values[i] || 0)))) / 2, 60, W - 60), y: rowY(i) + 4, under: html`<rect class="cht-hover" x="-6" y=${rowY(i) + 1} width=${W + 12} height=${plan.row - 2} rx="8" />`, below: plan.row })
  };
}

// 名稱放不下（要截斷或跳著寫）就改成橫的，每一條的名字都看得到
function decide(ctx, d, p) {
  const { W, fs } = ctx, step = (W - 36) / Math.max(1, d.n), set = bandLabels(ctx, d.labels, () => 0, step, { ts: d.ts, grain: d.grain });
  const flat = p.direction === 'horizontal' || (p.direction !== 'vertical' && d.kind === 'category' && d.n > 1 && (set.cut || set.skipped));
  return { flat, at: (b) => bandLabels(ctx, d.labels, b.at, b.step, { ts: d.ts, grain: d.grain }), fs };
}

// 排序與「其他」：要在算顏色之前做，重畫時顏色才不會跳
function arrange(d, p, rows) {
  const total = (i) => sum(d.series.map((s) => s.values[i])), order = d.xs.map((_, i) => i);
  if (p.sort === 'desc' || p.sort === 'asc') order.sort((a, b) => (p.sort === 'desc' ? total(b) - total(a) : total(a) - total(b)));
  const cut = p.limit && order.length > p.limit ? p.limit - 1 : rows && order.length > rows ? rows : order.length, keep = order.slice(0, cut), rest = order.slice(cut), folded = p.limit && rest.length > 0;
  if (!rest.length && order.every((v, i) => v === i)) return d;
  const take = (a) => keep.map((i) => a[i]), last = `其他（${rest.length} 項）`;
  return {
    ...d, n: keep.length + (folded ? 1 : 0), xs: [...take(d.xs), ...(folded ? [last] : [])], ts: d.ts && take(d.ts), labels: [...take(d.labels), ...(folded ? [last] : [])], rows: d.rows && [...take(d.rows), ...(folded ? [rest.flatMap((i) => d.rows[i])] : [])],
    series: d.series.map((s) => ({ ...s, values: [...take(s.values), ...(folded ? [aggregate(rest.map((i) => s.values[i]))] : [])] })),
    note: [d.note, rest.length && !folded ? `只畫前 ${cut} 項，全部 ${order.length} 項在表格裡` : ''].filter(Boolean).join('；')
  };
}

/** 長條圖：比大小。名稱太長會自動改成橫的。用法見 index.mjs。 */
export const BarChart = memo((p) => {
  const full = useMemo(() => { const d = cartesian(p); return { ...d, series: foldSeries(d.series) }; }, [p.data, p.labels, p.x, p.y, p.series, p.every, p.agg, p.xType]);
  const d = useMemo(() => arrange(full, p, full.kind === 'category' ? MAX_ROWS : 0), [full, p.sort, p.limit]);
  const fmt = useMemo(() => makeFormat(p.format, p.unit || (d.percent ? '%' : '')), [p.format, p.unit, d.percent]), fs = fontSize(p.textSize);
  const height = (W, theme) => { const c = { fs, W, phone: W < 480, width: (t, px = fs, w = 400) => (theme ? theme.width(t, px, w) : textWidth(t, px, '', w)) }; return decide(c, d, p).flat ? 4 + d.n * rowPlan(d.labels, c, d.series.length, p.stacked).row : roomy(W < 480 ? 196 : 232, fs); };
  return html`<${Frame} p=${p} kind="bar" name="長條圖" axisUnit=${!!fmt.unit && !p.showUnit} empty=${!d.n || !d.series.some((s) => s.values.some(isNum))} items=${d.series} height=${height} note=${d.note}
    draw=${(ctx) => { const how = decide(ctx, d, p); return how.flat ? horizontal(ctx, d, p, fmt) : vertical(ctx, d, p, fmt, how); }}
    table=${() => cartesianTable(full, full.series, fmt, p.xName || xHead(full))} summary=${summarize(d, fmt)} />`;
});
