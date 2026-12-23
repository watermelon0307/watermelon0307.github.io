// 用名字挑圖表：筆記的 chart 區塊、簡報、資料庫視圖都走這裡，存的是 type 和 data，不是元件。
import { html, useMemo, useState } from '../core/lib.mjs';
import { Frame, Icon } from './frame.mjs';
import { VEIL } from './theme.mjs';
import { CHART_TYPES, autoChart } from './suggest.mjs';
import { LineChart } from './line.mjs';
import { BarChart } from './bar.mjs';
import { StackedArea } from './area.mjs';
import { DonutChart } from './donut.mjs';
import { Heatmap } from './heatmap.mjs';
import { RadarChart } from './radar.mjs';
import { ScatterChart } from './scatter.mjs';
import { Sparkline } from './spark.mjs';
import { ProgressRing } from './ring.mjs';
import { Gauge } from './gauge.mjs';
import { Treemap } from './treemap.mjs';
import { Funnel } from './funnel.mjs';
import { Sankey } from './sankey.mjs';
import { StatTile } from './stat.mjs';
import { WheelChart } from './wheel.mjs';

// 進度環與數字磚自己沒有標題列，補上才和其他圖一致
const Ring = (p) => html`<figure class="cht cht-solo" style=${{ opacity: VEIL }}><${ProgressRing} size=${120} ...${p} />${(p.title || p.label) && html`<figcaption>${p.title || p.label}</figcaption>`}</figure>`;
const one = (p) => (p.value !== undefined ? p.value : Array.isArray(p.data) ? p.data[0]?.value ?? p.data[0] : typeof p.data === 'object' && p.data ? p.data.value ?? Object.values(p.data)[0] : p.data);

const DRAW = {
  line: [LineChart], bar: [BarChart, { direction: 'vertical' }], hbar: [BarChart, { direction: 'horizontal' }], stacked: [BarChart, { stacked: true }], area: [StackedArea], donut: [DonutChart], calendar: [Heatmap, { mode: 'calendar' }], matrix: [Heatmap, { mode: 'matrix' }], scatter: [ScatterChart],
  radar: [RadarChart], treemap: [Treemap], funnel: [Funnel], sankey: [Sankey], gauge: [(p) => html`<${Gauge} ...${p} value=${one(p)} />`], ring: [(p) => html`<${Ring} ...${p} value=${one(p)} />`], stat: [(p) => html`<${StatTile} ...${p} label=${p.label || p.title} value=${one(p)} />`], wheel: [WheelChart], spark: [Sparkline]
};
// 常見的別名：匯入的資料、AI 給的名稱不會剛好一樣
const ALIAS = { pie: 'donut', doughnut: 'donut', column: 'bar', barh: 'hbar', horizontal: 'hbar', 'horizontal-bar': 'hbar', 'stacked-bar': 'stacked', stack: 'stacked', 'stacked-area': 'area', heatmap: 'calendar', heat: 'matrix', bubble: 'scatter', progress: 'ring', number: 'stat', metric: 'stat', flow: 'sankey', day: 'wheel', sparkline: 'spark' };
export const chartType = (type) => { const t = String(type || '').trim().toLowerCase().replace(/[_\s]+/g, '-'); return DRAW[t] ? t : ALIAS[t] || CHART_TYPES.find((c) => c.name === String(type || '').trim())?.type || null; };

// 筆記的 chart 區塊只有 chartType 和 data 兩格，標題、單位這些設定就跟著存在 data 裡：{ rows, title, unit, … }
function unpack({ data, ...p }) {
  const packed = data && typeof data === 'object' && !Array.isArray(data) && !data.values && !data.series && ['rows', 'data', 'links', 'items'].some((k) => Array.isArray(data[k]));
  if (!packed) return data === undefined ? p : { ...p, data };
  const { rows, ...set } = data;
  return { ...(rows ? { data: rows } : {}), ...set, ...p };
}

/** 依名字畫圖。type 不認得時顯示原因，不會讓整頁壞掉；type="auto" 會自己挑。用法見 index.mjs。 */
export function Chart({ type, ...rest }) {
  const t = chartType(type), p = unpack(rest);
  if (type === 'auto' || (type == null && p.data)) return html`<${AutoChart} ...${p} />`;
  if (!t) return html`<${Frame} p=${{ ...p, error: `還不會畫「${type || '沒有指定種類'}」這種圖，可以換成長條圖或折線圖。` }} kind="unknown" name="圖表" />`;
  const [draw, preset] = DRAW[t];
  return html`<${draw} ...${preset} ...${p} />`;
}

/** 自動挑一種圖來畫，右上角可以換別種。用法見 index.mjs。 */
export function AutoChart({ rows, data, fields, chart, onChart, switcher = true, ...p }) {
  const source = rows || data, list = useMemo(() => autoChart(source, fields), [source, fields]), [own, setOwn] = useState(null), want = chart || own, pick = list.find((s) => s.chart === want) || list[0];
  if (!pick) return html`<${Frame} p=${p} kind="auto" name="圖表" empty />`;
  const few = list.slice(0, 4), shown = few.includes(pick) ? few : [pick, ...few.slice(0, 3)];
  const tools = html`${p.tools}${switcher && list.length > 1 && html`<span class="cht-switch" role="group" aria-label="換一種圖">${shown.map((s) => html`<button key=${s.chart} type="button" class="cht-btn" aria-pressed=${String(s === pick)} aria-label=${s.name} title=${`${s.name}：${s.why}`} onClick=${() => { setOwn(s.chart); onChart?.(s.chart); }}><${Icon} name=${s.icon} /></button>`)}</span>`}`;
  return html`<${Chart} key=${pick.chart} type=${pick.chart} ...${pick.props} ...${p} title=${p.title ?? pick.props.title} tools=${tools} />`;
}
