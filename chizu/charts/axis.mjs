// 座標軸、格線、參考線。畫法刻意安靜：橫線是髮絲線，數字坐在線的上方靠左，單位只寫在最上面那一格。
import { html } from '../core/lib.mjs';
import { dateTicks, weekday, DAY } from './time.mjs';
import { fitText, wrapText } from './measure.mjs';
import { clamp } from './scale.mjs';
import { withUnit, isNum } from './format.mjs';

// 對齊到半像素，1px 的線才不會糊成 2px
export const crisp = (v) => Math.round(v - 0.5) + 0.5;

export const T = ({ x, y, a, c = '', children }) => html`<text class=${'cht-t ' + c} x=${Math.round(x * 10) / 10} y=${Math.round(y * 10) / 10} text-anchor=${a}>${children}</text>`;

/** 左邊要留多寬給刻度文字（單位寫在最上面那格，寫在圖面上緣之外，不算進去） */
export const gutter = (ctx, axis, text) => Math.ceil(Math.max(0, ...axis.ticks.map((t) => ctx.width(text(t))))) + 10;
/** 最上面那格刻度帶著單位，比左邊的空位寬，圖上的字要讓開它 */
export function topTick(ctx, axis, y, text, unit = text.unit) {
  const t = axis.ticks[axis.ticks.length - 1], label = text(t);
  return { x: 0, y: crisp(y(t)) - ctx.fs - 5, w: ctx.width(unit ? withUnit(label, unit) : label) + 4, h: ctx.fs + 5 };
}

/** 靠邊的字會被推回圖裡，可能撞到隔壁：照順序只留放得下的。每個項目要有 x（中心）與 w */
export function spaced(list, { left = 0, right, gap = 6 }) {
  let edge = -Infinity;
  return list.map((k) => ({ ...k, x: clamp(k.x, left + k.w / 2, right - k.w / 2) })).filter((k) => { const ok = k.x - k.w / 2 >= edge; if (ok) edge = k.x + k.w / 2 + gap; return ok; });
}

export function YAxis({ ctx, axis, y, text, unit = text.unit, x0 = 0, x1 }) {
  const last = axis.ticks.length - 1;
  return html`<g class="cht-y">${axis.ticks.map((t, i) => {
    const py = crisp(y(t)), zero = t === 0, label = text(t);
    return html`<g key=${t}><path class=${zero ? 'cht-zero' : 'cht-grid'} d=${`M${x0},${py}H${x1}`} /><${T} x=${x0} y=${py - 5} c="n">${i === last && unit ? withUnit(label, unit) : label}<//></g>`;
  })}</g>`;
}

/** 直向格線與刻度（橫條圖、散布圖的橫軸） */
export function XValueAxis({ ctx, axis, x, text, unit = text.unit, y0, y1, grid = true }) {
  const last = axis.ticks.length - 1;
  let edge = -Infinity;
  return html`<g class="cht-x">${axis.ticks.map((t, i) => {
    const px = crisp(x(t)), label = i === last && unit ? withUnit(text(t), unit) : text(t), w = ctx.width(label), tx = clamp(px, w / 2, ctx.W - w / 2), room = tx - w / 2 > edge + 8;
    if (room) edge = tx + w / 2;
    return html`<g key=${t}>${grid && html`<path class=${t === 0 ? 'cht-zero' : 'cht-grid'} d=${`M${px},${y0}V${y1}`} />`}${room && html`<${T} x=${tx} y=${y1 + ctx.fs + 5} a="middle" c="n">${label}<//>`}</g>`;
  })}</g>`;
}

/** 連續時間軸的刻度（折線、面積） */
export function TimeTicks({ ctx, ts, grain, x, y, left = 0, right = ctx.W }) {
  const min = ts[0], max = ts[ts.length - 1];
  let ticks;
  if (grain === 'day' && ts.length <= 8 && max - min <= 7 * DAY) ticks = weekTicks(ctx, ts, x);
  ticks ||= dateTicks({ min, max, grain, place: x, width: (t) => ctx.width(t), count: ctx.phone ? 5 : Math.max(6, Math.round((right - left) / 96)), gap: 14, left, right }).ticks.map((k) => ({ x: x(k.t), text: k.text }));
  return html`<g class="cht-x">${spaced(ticks.map((k) => ({ ...k, w: ctx.width(k.text) })), { left, right }).map((k) => html`<${T} key=${k.x} x=${k.x} y=${y} a="middle" c="n">${k.text}<//>`)}</g>`;
}
// 一週以內寫星期最好懂；放不下就退回日期
function weekTicks(ctx, ts, x) {
  const full = ts.map((t) => ({ x: x(t), text: weekday(t) })), roomy = full.every((k, i) => !i || k.x - full[i - 1].x > ctx.width(k.text) + 8);
  if (roomy) return full;
  const short = full.map((k) => ({ ...k, text: k.text.slice(1) }));
  return short.every((k, i) => !i || k.x - short[i - 1].x > ctx.width(k.text) + 4) ? short : null;
}

/**
 * 分格的橫軸文字（長條圖、類別折線）：先試完整、再試兩行、再試截短、最後隔幾個才寫一個。
 * 回傳 { lines 最多幾行, items:[{ i, x, lines:[] }], skipped }
 */
export function bandLabels(ctx, labels, at, step, { ts, grain, thin = false } = {}) {
  const W = (t) => ctx.width(t), n = labels.length, side = thin && n > 1 ? Math.max(0, Math.min(at(0), ctx.W - at(n - 1))) : 0;
  // 點在最邊邊時，字會被推回圖裡，跟隔壁的距離就變近，所以可用的寬度要再少一點
  const room = thin && n > 1 ? Math.min(step - 6, ((step + side - 6) * 2) / 3) : step - 6;
  if (ts) return timeBands(ctx, ts, grain, at, step);
  if (labels.every((l) => W(l) <= room)) return { lines: 1, items: labels.map((l, i) => ({ i, x: at(i), lines: [l] })) };
  const digits = labels.every((l) => /^[\d\s/.:%-]+$/.test(l));                 // 「12/1」切成「1…」等於沒寫：放不下就隔幾個寫一個
  if (!digits && step >= ctx.fs * 2.4) {
    const two = labels.map((l) => wrapText(l, room, W, 2));
    if (two.every((l) => l.length)) return { lines: Math.max(...two.map((l) => l.length)), items: two.map((l, i) => ({ i, x: at(i), lines: l })), cut: two.some((l) => l[l.length - 1].endsWith('…')) };
  }
  if (!digits && !thin && step >= ctx.fs * 2) { const cut = labels.map((l) => fitText(l, room, W)); if (cut.every(Boolean)) return { lines: 1, items: cut.map((l, i) => ({ i, x: at(i), lines: [l] })), cut: true }; }
  const short = labels.map((l) => fitText(l, Math.min(ctx.fs * 9, ctx.W * 0.4), W)), widest = Math.max(...short.map(W)), every = Math.max(1, Math.ceil((widest + 12) / step), Math.ceil((widest * 1.5 + 6 - side) / step));
  return { lines: 1, skipped: true, items: short.map((l, i) => ({ i, x: at(i), lines: [l] })).filter((k) => k.i % every === 0 && k.i < n) };
}
function timeBands(ctx, ts, grain, at, step) {
  if (grain === 'day' && ts.length <= 8 && ts[ts.length - 1] - ts[0] <= 7 * DAY) { const w = ts.map((t) => weekday(t)); for (const text of [w, w.map((s) => s.slice(1))]) if (text.every((s) => ctx.width(s) <= step - 4)) return { lines: 1, items: text.map((s, i) => ({ i, x: at(i), lines: [s] })) }; }
  const index = new Map(ts.map((t, i) => [t, i])), place = (t) => at(index.get(t) ?? 0), n = ts.length;
  const found = dateTicks({ min: ts[0], max: ts[n - 1], grain, place: (t) => (index.has(t) ? place(t) : NaN), width: (t) => ctx.width(t), count: ctx.phone ? 6 : 12, gap: 10, left: 0, right: ctx.W });
  const hit = found.ticks.filter((k) => index.has(k.t));
  // 整齊的刻度（每月 1 號）剛好沒資料時會漏掉，寧可照順序隔幾格寫一個
  if (hit.length === found.ticks.length && (hit.length > 1 || n < 3)) return { lines: 1, items: hit.map((k) => ({ i: index.get(k.t), x: place(k.t), lines: [k.text] })) };
  const text = ts.map((t) => { const d = new Date(t); return grain === 'month' ? `${d.getUTCMonth() + 1}月` : grain === 'year' ? String(d.getUTCFullYear()) : grain === 'quarter' ? `${Math.floor(d.getUTCMonth() / 3) + 1}季` : grain === 'minute' || grain === 'time' ? `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}` : `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; });
  const every = Math.max(1, Math.ceil((Math.max(...text.map((t) => ctx.width(t))) + 10) / step));
  return { lines: 1, items: text.map((t, i) => ({ i, x: at(i), lines: [t] })).filter((k) => k.i % every === 0) };
}
export const BandTicks = ({ ctx, set, y }) => html`<g class="cht-x">${spaced(set.items.map((k) => ({ ...k, w: Math.max(...k.lines.map((l) => ctx.width(l))) })), { right: ctx.W, gap: 2 }).map((k) => html`<g key=${k.i}>${k.lines.map((l, j) => html`<${T} key=${j} x=${k.x} y=${y + j * (ctx.fs + 3)} a="middle" c="n">${l}<//>`)}</g>`)}</g>`;

/** 參考線的設定統一成 [{ value, label, kind }]；target／avg 是常用的簡寫 */
export function refLines(p, series) {
  const out = (p.refs || []).map((r) => (isNum(r) ? { value: r, label: '參考' } : r));
  if (p.target != null) out.push(isNum(p.target) ? { value: p.target, label: '目標', kind: 'target' } : { label: '目標', kind: 'target', ...p.target });
  if (p.avg) { const v = series.flatMap((s) => s.values).filter(isNum); if (v.length) out.push({ value: v.reduce((a, b) => a + b, 0) / v.length, label: '平均', kind: 'avg' }); }
  return out.filter((r) => isNum(r.value));
}

export const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
/** 從候選位置裡挑最空的：不能壓到別的字，再盡量避開資料經過的地方。spots 越前面越優先；每個位置都會壓到字就回傳 null */
export function quietest(spots, taken, busy) {
  let best = null;
  spots.forEach((s, i) => { if (taken.some((t) => overlap(s, t))) return; const cost = i * 0.15 + busy(s.x, s.x + s.w, s.y, s.y + s.h) * 2; if (!best || cost < best.cost) best = { ...s, cost }; });
  return best;
}

/**
 * 橫向參考線與它的名稱、數字。side 是右邊留給線末標籤的空位，寫得下就寫那裡；
 * 不然沿著線找一段沒有資料經過的地方寫，字才不會被線劃過。完全沒有空位就只畫線，數字在提示裡。
 */
export function refLayout({ ctx, refs, y, text, x0, x1, top, bottom, busy = () => 0, taken = [], side }) {
  const h = ctx.fs + 4, list = refs.filter((r) => y(r.value) >= top - 1 && y(r.value) <= bottom + 1).map((r) => {
    const py = crisp(y(r.value)), label = refLabel(r, text, ctx, (x1 - x0) * 0.6), w = ctx.width(label) + 4, spots = [];
    if (side && w <= side.w) spots.push({ x: side.x, y: py - h / 2, w, h, gutter: true });
    for (let k = 0; k <= 8; k++) for (const dy of [-h - 2, 3]) if (py + dy >= top - h && py + dy + h <= bottom + 2) spots.push({ x: x1 - w - ((x1 - x0 - w - 4) * k) / 8, y: py + dy, w, h });
    const b = quietest(spots, taken, busy), key = r.value + label, kind = r.kind || '';
    if (!b) return { key, kind, py };
    taken.push(b);
    return { key, kind, py, label, x: b.x + (b.gutter ? 0 : 2), y: b.y + ctx.fs - 1 };
  });
  // 線在資料底下、字在資料上面：真的沒有空位時，字的底色邊框會把線斷開，還是讀得到
  return {
    lines: html`<g>${list.map((r) => html`<path key=${r.key} class=${'cht-refline ' + r.kind} d=${`M${x0},${r.py}H${x1}`} />`)}</g>`,
    names: html`<g>${list.filter((r) => r.label).map((r) => html`<${T} key=${r.key} x=${r.x} y=${r.y} c="ref">${r.label}<//>`)}</g>`
  };
}
/** 參考線的字。太長時只縮短名稱，數字一定要完整 */
export function refLabel(r, text, ctx, max = Infinity) {
  const value = text(r.value), name = !r.label || max === Infinity ? r.label : fitText(r.label, max - ctx.width(' ' + value), ctx.width);
  return name ? `${name} ${value}` : value;
}
// 折線經過某塊的程度：每 4 像素取樣一次
export const lineTraffic = (lines) => (x0, x1, y0, y1) => {
  let n = 0;
  for (const pts of lines) for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    if (ay == null || by == null || bx < x0 || ax > x1) continue;
    const steps = Math.max(1, Math.min(200, Math.ceil((bx - ax) / 4)));
    for (let k = 0; k <= steps; k++) { const x = ax + ((bx - ax) * k) / steps, y = ay + ((by - ay) * k) / steps; if (x >= x0 && x <= x1 && y >= y0 - 2 && y <= y1 + 2) n++; }
  }
  return n;
};
export const refNote = (refs, text) => refs.map((r) => `${r.label || '參考'} ${text(r.value)}`).join('　');
