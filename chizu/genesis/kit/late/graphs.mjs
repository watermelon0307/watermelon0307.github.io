// 圖表：流向圖（用共用的圖表引擎）、子彈圖、瀑布圖、分布圖。數字先在 node.mjs 照「分組、加總」算好
import { html, useMemo } from '../../../core/lib.mjs';
import { cx, loadCSS } from '../../../core/ui.mjs';
import { chartRows, rowsOf } from '../../node.mjs';
import { list } from '../../spec.mjs';
import { fieldOf, rowView } from '../../scope.mjs';
import { useCharts } from '../chart.mjs';
import { Nothing, num, splitList, tap, words } from '../parts.mjs';

export const css = loadCSS(new URL('./graphs.css', import.meta.url).href);
const NUMS = ['number', 'currency', 'percent', 'rating', 'progress', 'duration'], given = (v) => v.n.data?.table || v.n.data?.list !== undefined;
const Frame = ({ v, children, more }) => html`<div class="gk-chart gk-gr" role="group" aria-label=${v.label || v.d.name}>${words(v.p.title) && html`<h3>${words(v.p.title)}</h3>`}${children}${more}</div>`;
const None = ({ v, text = '還沒有資料', hint = '在右邊選資料表和要比什麼' }) => html`<${Frame} v=${v}><${Nothing} text=${text} icon="chart-column" design=${v.design} hint=${hint} /></${Frame}>`;
const press = (v, x) => tap(v.on('click') && !v.design ? () => v.fire('click', x) : null, x.value === null ? '' : String(x.value));
const nice = (n) => { const k = 10 ** Math.floor(Math.log10(n || 1)); return [1, 2, 2.5, 5, 10].map((x) => x * k).find((x) => x >= n) || 1; };

// ---------- 流向圖 ----------
function Flow(v) {
  const { p, rt, n, ctx, d, design } = v, m = useCharts(), rows = given(v) ? rowsOf(rt, n, ctx, d, design) : { entries: [] }, { source } = rows, plain = (source?.fields || []).filter((f) => ['select', 'status', 'text', 'relation', 'person', 'multi', 'tags'].includes(f.type)).sort((a, b) => !!a.main - !!b.main), from = source && (fieldOf(source, p.from) || plain[0]), to = source && (fieldOf(source, p.to) || plain.find((f) => f.id !== from?.id)), amount = source && p.amount ? fieldOf(source, p.amount) : source?.fields.find((f) => NUMS.includes(f.type));
  const links = useMemo(() => { const by = new Map(); if (source && from && to) for (const { item } of rows.entries) { const row = rowView(source, item), size = amount ? Number(source.get(item, amount.id)) || 0 : 1; for (const a of list(row[from.id] ?? row.title)) for (const b of list(row[to.id])) { const x = words(a), y = words(b), k = x + '→' + y; if (x && y && size > 0) by.set(k, { from: x, to: y, value: (by.get(k)?.value || 0) + size }); } } return [...by.values()]; }, [rows.entries, from, to, amount]);
  if (!given(v) || !links.length) return html`<${None} v=${v} text=${given(v) ? '還沒有從哪裡到哪裡的資料' : undefined} hint="選一張有「從哪裡、到哪裡、多少」的表" />`; if (!m) return html`<div class="gk-chart-wait" style=${{ height: '220px' }} aria-hidden="true" />`;
  return html`<${Frame} v=${v}><${m.Sankey} links=${links} unit=${p.unit || undefined} onPick=${v.on('click') ? (x) => v.fire('click', x.kind === 'link' ? { value: `${x.from} → ${x.to}`, from: x.from, to: x.to, count: x.value } : { value: x.name ?? x.id, count: x.value }) : undefined} /></${Frame}>`;
}

// ---------- 子彈圖 ----------
function Bullet(v) {
  const { p } = v, rows = given(v) ? chartRows(v.rt, v.n, v.ctx) : [], target = Number(p.target) || 0, unit = words(p.unit); if (!rows.length) return html`<${None} v=${v} />`;
  const bands = splitList(p.bands).map(Number).filter((x) => x > 0).sort((a, b) => a - b), top = nice(Math.max(target, bands.at(-1) || 0, ...rows.map((r) => r.value)) || 1), at = (x) => `${Math.min(100, (x / top) * 100)}%`;
  return html`<${Frame} v=${v} more=${html`<footer>${target > 0 && html`<span><i class="mark" />目標 ${num(target)}${unit}</span>`}</footer>`}><div class="gk-blt">${rows.map((r) => html`<div key=${r.name} ...${press(v, { value: r.name, count: r.value })}><span>${r.name}</span><div role="img" aria-label=${`${num(r.value)}${unit}${target ? `，目標 ${num(target)}` : ''}`}>${bands.map((b, i) => html`<u key=${b} style=${{ width: at(b) }} />`)}<b class=${target && r.value >= target ? 'is-met' : ''} style=${{ width: at(r.value) }} />${target > 0 && html`<i class="mark" style=${{ left: at(target) }} />`}</div><em class="num">${num(r.value)}${unit}</em></div>`)}</div></${Frame}>`;
}

// ---------- 瀑布圖 ----------
function Waterfall(v) {
  const { p } = v, rows = given(v) ? chartRows(v.rt, v.n, v.ctx).filter((r) => r.value) : [], unit = words(p.unit), less = splitList(p.less); if (!rows.length) return html`<${None} v=${v} hint="選資料表，照類別分組再加總；要扣掉的類別寫在右邊" />`;
  let run = 0; const steps = rows.map((r) => { const value = less.includes(r.name) ? -Math.abs(r.value) : r.value, from = run; run += value; return { name: r.name, value, lo: Math.min(from, run), hi: Math.max(from, run), end: run }; }), all = [...steps, { name: words(p.total) || '合計', value: run, lo: Math.min(0, run), hi: Math.max(0, run), end: run, sum: true }], max = Math.max(0, ...all.map((x) => x.hi)), min = Math.min(0, ...all.map((x) => x.lo)), H = 100 / (max - min || 1), y = (x) => (max - x) * H;
  return html`<${Frame} v=${v}><div class="gk-wf" style=${{ '--n': all.length }}><div class="plot">${min < 0 && html`<hr style=${{ top: y(0) + '%' }} />`}${all.map((x, i) => html`<div key=${x.name + i} ...${press(v, { value: x.name, count: x.value })} title=${`${x.name}：${num(x.value)}${unit}`}><b class=${cx(x.sum ? 'is-sum' : x.value < 0 ? 'is-down' : 'is-up')} style=${{ top: y(x.hi) + '%', height: `max(3px, ${(x.hi - x.lo) * H}%)` }} />${i < all.length - 1 && html`<i style=${{ top: y(x.end) + '%' }} />`}<em class="num" style=${{ top: y(x.hi) + '%' }}>${x.sum ? '' : x.value > 0 ? '+' : ''}${num(x.value)}</em></div>`)}</div><div class="names">${all.map((x, i) => html`<span key=${x.name + i}>${x.name}</span>`)}</div></div></${Frame}>`;
}

// ---------- 分布圖 ----------
/** 數字分成幾段，每段有幾筆；段的寬度取好看的整數 */
export function bucketsOf(values, want = 8) { const l = values.filter(Number.isFinite); if (!l.length) return []; const lo = Math.min(...l), hi = Math.max(...l), size = hi === lo ? 1 : nice((hi - lo) / Math.max(2, want)), start = Math.floor(lo / size) * size, n = Math.max(1, Math.floor((hi - start) / size) + 1), out = Array.from({ length: n }, (_, i) => ({ from: +(start + i * size).toFixed(6), to: +(start + (i + 1) * size).toFixed(6), count: 0 })); for (const x of l) out[Math.min(n - 1, Math.floor((x - start) / size))].count++; return out; }
function Histogram(v) {
  const { p, rt, n, ctx, d, design } = v, rows = given(v) ? rowsOf(rt, n, ctx, d, design) : { entries: [] }, { source } = rows, f = source && (fieldOf(source, p.field) || source.fields.find((x) => NUMS.includes(x.type))), values = rows.entries.map((e) => (e.source ? (f ? e.source.get(e.item, f.id) : null) : e.item?.value ?? e.item)).filter((x) => x !== null && x !== undefined && x !== '').map(Number).filter(Number.isFinite), l = bucketsOf(values, +p.bins || 8), unit = words(p.unit); if (!l.length) return html`<${None} v=${v} hint="選資料表，再選一個數字欄位" />`;
  const most = Math.max(...l.map((x) => x.count)), sorted = [...values].sort((a, b) => a - b), mid = sorted.length % 2 ? sorted[sorted.length >> 1] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2, avg = values.reduce((a, x) => a + x, 0) / values.length;
  return html`<${Frame} v=${v} more=${html`<footer><span>${values.length} 筆</span><span>平均 ${num(Math.round(avg * 10) / 10)}${unit}</span><span>中間 ${num(mid)}${unit}</span></footer>`}><div class="gk-his" style=${{ '--n': l.length }}><div class="plot">${l.map((x) => html`<div key=${x.from} ...${press(v, { value: x.from, to: x.to, count: x.count })} title=${`${num(x.from)}–${num(x.to)}${unit}：${x.count} 筆`}><em class="num">${x.count || ''}</em><b style=${{ height: `${(x.count / most) * 100}%` }} /></div>`)}</div><div class="names num">${l.map((x) => html`<span key=${x.from}>${num(x.from)}</span>`)}<span>${num(l.at(-1).to)}</span></div></div></${Frame}>`;
}
export default { sankey: Flow, bullet: Bullet, waterfall: Waterfall, histogram: Histogram };
