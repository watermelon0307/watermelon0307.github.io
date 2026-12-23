// 進度環：一個比例離滿還有多遠；也能同心疊幾圈（今天的幾個習慣）。
import { html, useRef } from '../core/lib.mjs';
import { memo } from './frame.mjs';
import { useTheme, useStyles, paint, VEIL } from './theme.mjs';
import { toNumber, isNum, percent } from './format.mjs';
import { clamp, f2, arcLine } from './scale.mjs';
import { mix, parseColor, toHex } from './color.mjs';

const TAU = Math.PI * 2;
export const CHECK = 'M-5 .4-1.7 3.8 5.2-3.6';

/** 一圈：底是同色系的淺色；超過 100% 再疊一圈深的，看得出「做超過了」 */
function Lap({ c, r, w, ratio, color, track, extra }) {
  const over = ratio > 1 ? Math.min(1, ratio - 1) : 0, on = clamp(ratio || 0, 0, 1), end = over * TAU, whole = TAU * r;
  return html`<g>
    <circle cx=${c} cy=${c} r=${f2(r)} fill="none" stroke=${track} stroke-width=${f2(w)} />
    ${on > 0 && html`<circle class="cht-arc" cx=${c} cy=${c} r=${f2(r)} fill="none" stroke=${color} stroke-width=${f2(w)} stroke-linecap=${on < 1 ? 'round' : 'butt'} stroke-dasharray=${`${f2(on * whole)} ${f2(whole * 2)}`} transform=${`rotate(-90 ${c} ${c})`} />`}
    ${over > 0 && html`<path d=${arcLine(c, c, r, 0, end)} fill="none" stroke=${extra} stroke-width=${f2(w)} stroke-linecap=${over < 1 ? 'round' : 'butt'} />`}
  </g>`;
}

/** 進度環。用法見 index.mjs。 */
export const ProgressRing = memo((p) => {
  const root = useRef(), theme = useTheme(root, p.tone), size = p.size || 72, c = size / 2;
  useStyles();
  const list = (p.rings || [{ name: p.label, value: p.value, max: p.max, color: p.color }]).slice(0, 4).map((d, i) => { const v = toNumber(d.value), max = toNumber(d.max ?? 1); return { ...d, i, v, ratio: isNum(v) && max > 0 ? Math.max(0, v / max) : null }; });
  const w = p.thickness || clamp(size * (list.length > 1 ? 0.095 : 0.11), 3, 16), gap = Math.max(2, w * 0.28), one = list.length === 1 ? list[0] : null, text = one && (one.ratio == null ? '—' : percent(one.ratio, 0));
  const inner = size - w * 2 - 8, px = one ? Math.min(size * 0.27, inner / Math.max(0.1, theme ? theme.hero(text, 100) / 100 : 2)) : 0;
  const said = list.map((d) => `${d.name ? d.name + ' ' : ''}${d.ratio == null ? '沒有資料' : percent(d.ratio, 0)}`).join('、');
  const middle = p.center === false || p.center === null ? null : p.center !== undefined ? p.center : !one ? null : px >= 10 ? html`<b style=${{ fontSize: f2(px) + 'px' }}>${text}</b>` : one.ratio >= 1 ? html`<svg width=${size * 0.42} height=${size * 0.42} viewBox="-8 -8 16 16"><path class="cht-check" d=${CHECK} /></svg>` : null;
  return html`<span class=${'cht cht-ring ' + (p.class || '')} ref=${root} role="img" aria-label=${said} style=${{ opacity: VEIL, width: size + 'px', height: size + 'px', ...p.style }}>
    ${theme && html`<svg class="cht-svg" width=${size} height=${size} viewBox=${`0 0 ${size} ${size}`} aria-hidden="true">
      ${list.map((d) => { const color = d.color ? paint(theme, d.color, root.current) : theme.colors[d.i]; return html`<${Lap} key=${d.i} c=${c} r=${c - w / 2 - 0.5 - d.i * (w + gap)} w=${w} ratio=${d.ratio} color=${color} track=${theme.ramp(color, 5)[0]} extra=${toHex(mix(parseColor(color), parseColor(theme.ink), 0.34))} />`; })}</svg>`}
    ${middle && html`<span class="cht-ring-mid">${middle}</span>`}
  </span>`;
});
