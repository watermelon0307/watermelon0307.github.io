// 迷你線：放在數字旁邊或表格裡，只看走勢，不看刻度。
import { html, useRef } from '../core/lib.mjs';
import { memo } from './frame.mjs';
import { useTheme, useStyles, useWidth, lineColor, paint, VEIL } from './theme.mjs';
import { toNumber, isNum, makeFormat } from './format.mjs';
import { linear, linePath, areaPath, segments, decimate, extent, barPath, f2, clamp } from './scale.mjs';

/** 給報讀軟體聽的一句話：最近的數字和高低點 */
export function sparkText(values, fmt, label = '') {
  const real = values.filter(isNum);
  if (!real.length) return (label ? label + '，' : '') + '沒有資料';
  const [lo, hi] = extent(real), last = real[real.length - 1];
  return `${label ? label + '，' : ''}${values.length} 筆，最近 ${fmt.value(last)}${hi > lo ? `，最高 ${fmt.value(hi)}，最低 ${fmt.value(lo)}` : ''}`;
}

const lastReal = (v) => { for (let i = v.length - 1; i >= 0; i--) if (isNum(v[i])) return i; return -1; };

function line({ values, W, H, y, theme, stroke, accent, p }) {
  const pad = 5, n = values.length, at = (i) => (n === 1 ? W - pad : pad / 2 + ((W - pad * 1.5) * i) / (n - 1)), raw = values.map((v, i) => [at(i), isNum(v) ? y(v) : null]), pts = decimate(raw, W), k = lastReal(values), lone = segments(raw).filter((s) => s.length === 1).map((s) => s[0]);
  return html`${p.area && html`<path d=${areaPath(pts, H - 1, { smooth: p.smooth !== false })} fill=${theme.ramp(stroke, 5)[1]} fill-opacity=".45" />`}
    <path class="cht-line thin" d=${linePath(pts, { smooth: p.smooth !== false })} stroke=${stroke} />
    ${lone.filter((q) => q[0] !== raw[k][0]).map((q) => html`<circle key=${q[0]} cx=${f2(q[0])} cy=${f2(q[1])} r="1.5" fill=${stroke} />`)}
    ${p.last !== false && html`<circle class="cht-dot" cx=${f2(raw[k][0])} cy=${f2(raw[k][1])} r="4" fill=${accent} />`}`;
}

function bars({ values, W, y, stroke, accent, p }) {
  const n = values.length, step = W / n, gap = step > 5 ? 2 : 1, w = clamp(step - gap, 1, 14), k = lastReal(values), zero = y(0);
  return values.map((v, i) => { if (!isNum(v) || v === 0) return null; const a = y(v), up = a < zero; return html`<path key=${i} d=${barPath(step * i + (step - w) / 2, Math.min(a, zero), w, Math.max(1, Math.abs(a - zero)), Math.min(2.5, w / 2.4), up ? 'up' : 'down')} fill=${i === k && p.last !== false ? accent : stroke} />`; });
}

/** 迷你線（type="bar" 是迷你長條）。用法見 index.mjs。 */
export const Sparkline = memo((p) => {
  const root = useRef(), theme = useTheme(root, p.tone), fill = p.width === 'fill', wide = useWidth(root);
  useStyles();
  const source = p.values || p.data || [], values = source.map((v) => toNumber(v && typeof v === 'object' ? v[p.y || 'value'] : v)), W = fill ? wide : p.width || 96, H = p.height || 28, fmt = makeFormat(p.format, p.unit), any = values.some(isNum);
  const [lo, hi] = extent(p.type === 'bar' ? [0, ...values] : [...values, p.target].filter(isNum)), a = p.min ?? lo, b = p.max ?? hi;
  // 全部一樣高就畫在正中間；上下各留 4px 給末端的圓點
  const y = b > a ? linear(a, b, H - (p.type === 'bar' ? 0.5 : 4.5), p.type === 'bar' ? 0.5 : 4.5) : () => H / 2;
  const own = theme && p.color && lineColor(theme, p.color, root.current), ctx = theme && { values, W, H, y, theme, p, stroke: own || theme.mute, accent: own || theme.colors[0] };
  return html`<span class=${'cht cht-spark ' + (p.class || '')} ref=${root} role="img" aria-label=${sparkText(values, fmt, p.label)} style=${{ opacity: VEIL, '--cht-solid': theme?.surface, width: fill ? '100%' : W + 'px', height: H + 'px', ...p.style }}>
    ${theme && W > 0 && html`<svg class="cht-svg" width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} aria-hidden="true">
      ${isNum(p.target) && any && html`<path class="cht-refline thin" d=${`M0,${f2(y(p.target))}H${W}`} />`}
      ${any ? (p.type === 'bar' ? bars : line)(ctx) : html`<path class="cht-grid" d=${`M0,${H / 2}H${W}`} />`}</svg>`}
  </span>`;
});
