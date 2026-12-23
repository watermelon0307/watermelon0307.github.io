// 折線圖。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo, fontSize, roomy } from './frame.mjs';
import { cartesian } from './data.mjs';
import { makeFormat, isNum, shortNumber } from './format.mjs';
import { valueAxis, linear, linePath, areaPath, segments, decimate, clamp } from './scale.mjs';
import { YAxis, XValueAxis, TimeTicks, BandTicks, bandLabels, refLayout, refLines, refLabel, refNote, lineTraffic, quietest, gutter, topTick, crisp, T } from './axis.mjs';

// r 是看得到的半徑；外面再包一圈 2px 底色，壓在線上才分得開
export const Dot = ({ x, y, r = 4, color }) => html`<circle class="cht-dot" cx=${Math.round(x * 10) / 10} cy=${Math.round(y * 10) / 10} r=${r + 1} fill=${color} />`;

// 橫軸位置：時間照真實間隔、數字照大小、名稱等距。只有一筆就放中間
export function xScale(d, from, to) {
  const { n, kind, xs } = d;
  if (n === 1) return () => (from + to) / 2;
  if (kind === 'category') return (i) => from + ((to - from) * i) / (n - 1);
  const s = linear(xs[0], xs[n - 1], from, to);
  return (i) => s(xs[i]);
}
export function nearest(px, at, n) {
  let lo = 0, hi = n - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (at(mid) < px) lo = mid + 1; else hi = mid; }
  return lo > 0 && Math.abs(at(lo - 1) - px) <= Math.abs(at(lo) - px) ? lo - 1 : lo;
}

/** 線末端的名稱與數字。撞在一起就全部不寫（圖例和提示都有），不把標籤硬推開 */
export function endLabels(ctx, list, x, top, bottom) {
  const sorted = list.map((l) => ({ ...l, ty: clamp(l.y + ctx.fs * 0.35, top + ctx.fs, bottom - ctx.fs * 0.3) })).sort((a, b) => a.ty - b.ty);
  if (sorted.some((l, i) => i && l.ty - sorted[i - 1].ty < ctx.fs + 3)) return null;
  return html`<g>${sorted.map((l) => html`<${T} key=${l.id} x=${x} y=${l.ty} c="end">${l.text}<//>`)}</g>`;
}

/** 滑過時每條線各一列；缺值照實寫「沒有資料」 */
export function tipRows(d, series, i, fmt, colorOf, mark = 'line') {
  return series.map((s) => ({ color: colorOf(s), mark: s.dash ? 'dash' : mark, name: s.name, value: isNum(s.values[i]) ? fmt.value(s.values[i]) : '沒有資料', dim: !isNum(s.values[i]) }));
}
export const rowsText = (title, rows) => `${title}：${rows.map((r) => `${r.name} ${r.value}`).join('、')}`;
export const datumAt = (d, i, extra) => { const r = d.rows?.[i]; return { index: i, x: d.xs[i], label: d.labels[i], values: Object.fromEntries(d.series.map((s) => [s.id, s.values[i]])), rows: r == null ? [] : Array.isArray(r) ? r : [r], ...extra }; };

export function cartesianTable(d, series, fmt, head) {
  const cell = (v) => (isNum(v) ? fmt.value(v) : '—');
  return { head: [head, ...series.map((s) => s.name)], rows: d.labels.map((l, i) => [l, ...series.map((s) => cell(s.values[i]))]), raw: d.labels.map((l, i) => [l, ...series.map((s) => s.values[i])]) };
}
export const xHead = (d) => (d.kind !== 'time' ? '項目' : { year: '年', quarter: '季', month: '月份', week: '週', minute: '時間', time: '時刻' }[d.grain] || '日期');

// 圖還沒看到數字前，先用一句話講重點（報讀軟體與 aria-label 用）
export function summarize(d, fmt) {
  if (!d.n) return '沒有資料';
  const one = d.series.length === 1 ? d.series[0].values : null, real = one?.map((v, i) => [v, i]).filter(([v]) => isNum(v));
  const range = `${d.labels[0]}${d.n > 1 ? ' 到 ' + d.labels[d.n - 1] : ''}`;
  if (!real) return `${range}，${d.series.length} 組：${d.series.map((s) => s.name).join('、')}`;
  if (!real.length) return `${range}，沒有數字`;
  const hi = real.reduce((a, b) => (b[0] > a[0] ? b : a)), lo = real.reduce((a, b) => (b[0] < a[0] ? b : a));
  return `${range}，${d.n} 筆，最高 ${fmt.value(hi[0])}（${d.labels[hi[1]]}），最低 ${fmt.value(lo[0])}（${d.labels[lo[1]]}）`;
}

function draw(ctx, d, p, fmt) {
  const { W, H, fs, phone, hidden } = ctx, shown = d.series.filter((s) => !hidden.has(s.id)), refs = refLines(p, shown);
  const color = (s) => ctx.color(s, true), all = shown.flatMap((s) => s.values);
  const axis = valueAxis([...all, ...refs.map((r) => r.value), ...(p.band ? [p.band.from, p.band.to] : [])], { count: H < 140 ? 2 : H < 260 ? 3 : 4, zero: p.zero ?? 'auto', min: p.min, max: p.max, integer: all.every((v) => !isNum(v) || Number.isInteger(v)), minutes: fmt.type === 'duration' });
  // 面積代表「從 0 累積起來的量」，軸不是從 0 開始就不能鋪，會誇大差距
  const area = p.area ?? (d.series.length === 1 && axis.min <= 0 && axis.max >= 0);
  const text = fmt.axis(axis.ticks), top = fs + 9, left = gutter(ctx, axis, text);
  const last = shown.map((s) => { let i = s.values.length - 1; while (i >= 0 && !isNum(s.values[i])) i--; return { s, i, v: s.values[i] }; }).filter((l) => l.i >= 0);
  const named = !phone && p.valueLabels !== 'none' && shown.length <= 4 && W >= 460, ends = named ? last.filter((l) => l.i === d.n - 1).map((l) => ({ ...l, text: shown.length > 1 ? `${l.s.name} ${fmt.short(l.v)}` : fmt.short(l.v) })) : [];
  // 右邊的空位同時放線末標籤和參考線的名稱，太寬就放棄，不要為了標籤把圖擠窄
  const wide = Math.max(0, ...ends.map((l) => ctx.width(l.text, fs, 600)), ...(named ? refs.map((r) => ctx.width(refLabel(r, fmt.short)) + 4) : [])), room = named && wide > 0 && wide + 18 <= W * 0.26;
  const right = W - (room ? wide + 18 : 7);
  const at = xScale(d, left + 4, right - 1), names = d.kind === 'category' ? bandLabels(ctx, d.labels, at, (right - left - 5) / Math.max(1, d.n - 1), { thin: true }) : null, foot = names ? (names.lines - 1) * (fs + 3) : 0;
  const bottom = H - fs - 11 - foot, y = linear(axis.min, axis.max, bottom, top), base = clamp(y(0), top, bottom), smooth = p.smooth !== false;

  const points = (s) => s.values.map((v, i) => [at(i), isNum(v) ? y(v) : null]);
  const few = p.points ?? (d.n <= 8 && shown.length <= 2);
  const lines = shown.map((s) => {
    const raw = points(s), pts = decimate(raw, right - left), c = color(s), id = `${ctx.id}-a${d.series.indexOf(s)}`;
    // 前後都缺值的單獨一點畫不成線，要用圓點標出來，不然等於沒資料
    const lone = segments(raw, p.connect).filter((g) => g.length === 1).map((g) => g[0]);
    return { s, c, id, raw, tint: ctx.theme.ramp(c, 5)[2], d: linePath(pts, { smooth, connect: p.connect }), fill: area && !s.muted && !s.dash ? areaPath(pts, base, { smooth, connect: p.connect }) : '', dots: few ? raw.filter((q) => q[1] !== null) : lone };
  });
  const showEnd = last.map((l) => ({ ...l, x: at(l.i), y: y(l.v) }));
  const labels = room && ends.length ? endLabels(ctx, ends.map((l) => ({ id: l.s.id, y: y(l.v), text: l.text })), right + 9, top, bottom) : null;
  const busy = lineTraffic(lines.map((l) => l.raw)), taken = [topTick(ctx, axis, y, text), ...(labels ? ends.map((l) => ({ x: right + 9, y: y(l.v) - fs * 0.7, w: wide, h: fs * 1.4 })) : [])];
  const band = p.band && bandLayout(ctx, p.band, axis, y, left, right, busy, taken);
  const marks = refLayout({ ctx, refs, y, text: fmt.short, x0: left, x1: right, top, bottom, busy, taken, side: room && { x: right + 9, w: wide } });

  const svg = html`
    <defs>${lines.filter((l) => l.fill).map((l) => html`<linearGradient key=${l.id} id=${l.id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color=${l.tint} stop-opacity=${shown.length > 1 ? 0.2 : ctx.theme.tone === 'dark' ? 0.34 : 0.42} /><stop offset="1" stop-color=${l.tint} stop-opacity=${shown.length > 1 ? 0.06 : 0.03} /></linearGradient>`)}</defs>
    ${band}
    <${YAxis} ctx=${ctx} axis=${axis} y=${y} text=${text} x1=${W} />
    ${marks.lines}
    <g class="cht-area">${lines.map((l) => l.fill && html`<path key=${l.id} d=${l.fill} fill=${`url(#${l.id})`} />`)}</g>
    <g class="cht-lines">${[...lines].reverse().map((l) => html`<path key=${l.s.id} class=${'cht-line' + (l.s.dash ? ' dash' : '')} d=${l.d} stroke=${l.c} pathLength=${l.s.dash ? undefined : 1} />`)}</g>
    <g class="cht-dots">${lines.map((l) => l.dots.map((q) => html`<${Dot} key=${l.s.id + q[0]} x=${q[0]} y=${q[1]} r=${few ? 3 : 4} color=${l.c} />`))}${showEnd.map((l) => !l.s.muted && html`<${Dot} key=${l.s.id} x=${l.x} y=${l.y} color=${color(l.s)} />`)}</g>
    ${marks.names}${labels}
    ${d.kind === 'time' ? html`<${TimeTicks} ctx=${ctx} ts=${d.ts} grain=${d.grain} x=${(t) => (d.n === 1 ? at(0) : linear(d.xs[0], d.xs[d.n - 1], left + 4, right - 1)(t))} y=${H - 3} left=${left - 8} right=${Math.min(W, right + 20)} />`
      : d.kind === 'number' ? html`<${NumberTicks} ctx=${ctx} d=${d} left=${left + 4} right=${right - 1} unit=${p.xUnit} />`
        : html`<${BandTicks} ctx=${ctx} set=${names} y=${H - 3 - foot} />`}`;

  const title = (i) => (d.kind === 'number' ? `${p.xName ? p.xName + ' ' : ''}${d.labels[i]}${p.xUnit ? ' ' + p.xUnit : ''}` : d.labels[i]);
  return {
    svg, keys: d.xs.map((_, i) => i),
    hit: (px) => (px < left - 24 || px > W ? null : nearest(px, at, d.n)),
    focus(i) {
      if (!(i >= 0 && i < d.n)) return null;
      const x = at(i), rows = tipRows(d, shown, i, fmt, color), real = shown.filter((s) => isNum(s.values[i])), ys = real.map((s) => y(s.values[i]));
      return {
        x, y: ys.length ? Math.min(...ys) : (top + bottom) / 2, side: 'x', title: title(i), rows, note: [refNote(refs, fmt.value), p.band?.label && `${p.band.label} ${fmt.short(p.band.from)}–${fmt.short(p.band.to)}`].filter(Boolean).join('　'), text: rowsText(title(i), rows), datum: datumAt(d, i),
        under: html`<path class="cht-cross" d=${`M${crisp(x)},${top - 4}V${bottom}`} />`,
        over: html`${real.map((s) => html`<${Dot} key=${s.id} x=${x} y=${y(s.values[i])} r=${4.5} color=${color(s)} />`)}`
      };
    }
  };
}

// 橫向色帶（例如理想範圍）；名稱寫在帶子裡沒有線經過的角落，帶子太薄就不寫，提示和表格都有
function bandLayout(ctx, band, axis, y, x0, x1, busy, taken) {
  const top = y(Math.min(axis.max, band.to ?? axis.max)), bottom = y(Math.max(axis.min, band.from ?? axis.min)), w = band.label ? ctx.width(band.label) + 4 : 0, h = ctx.fs + 4;
  if (bottom <= top) return null;
  const spots = [0, 1, 0.25, 0.75, 0.5].flatMap((k) => [top + 3, bottom - h - 3].map((ty) => ({ x: x0 + 6 + (x1 - x0 - w - 12) * k, y: ty, w, h }))), b = w && bottom - top > h + 4 ? quietest(spots, taken, busy) : null;
  if (b) taken.push(b);
  return html`<g class="cht-band"><rect x=${x0} y=${top} width=${x1 - x0} height=${bottom - top} rx="6" />${b && html`<${T} x=${b.x + 2} y=${b.y + ctx.fs - 1}>${band.label}<//>`}</g>`;
}

function NumberTicks({ ctx, d, left, right, unit }) {
  const lo = d.xs[0], hi = d.xs[d.n - 1], axis = valueAxis([lo, hi], { count: ctx.phone ? 4 : 7, zero: false, min: lo, max: hi }), x = linear(lo, hi, left, right);
  return html`<${XValueAxis} ctx=${ctx} axis=${axis} x=${x} text=${shortNumber} unit=${unit} y1=${ctx.H - ctx.fs - 8} grid=${false} />`;
}

/**
 * 折線圖：看變化。單線時底下鋪一層淡色，多線時不鋪（要鋪給 area）。
 * 用法見 index.mjs。
 */
export const LineChart = memo((p) => {
  const d = useMemo(() => cartesian(p, { numeric: p.xType !== 'category', mergeNames: false }), [p.data, p.labels, p.x, p.y, p.series, p.every, p.agg, p.xType]);
  const fmt = useMemo(() => makeFormat(p.format, p.unit || (d.percent ? '%' : '')), [p.format, p.unit, d.percent]);
  const empty = !d.n || !d.series.some((s) => s.values.some(isNum));
  return html`<${Frame} p=${p} kind="line" name="折線圖" axisUnit empty=${empty} items=${d.series.map((s) => ({ ...s, mark: s.dash ? 'dash' : 'line' }))} height=${(W) => roomy(W < 480 ? 196 : 240, fontSize(p.textSize))} note=${d.note}
    draw=${(ctx) => draw(ctx, d, p, fmt)} table=${() => cartesianTable(d, d.series, fmt, p.xName || xHead(d))} summary=${summarize(d, fmt)} />`;
});
