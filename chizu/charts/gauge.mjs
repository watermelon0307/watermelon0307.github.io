// 儀表：一個數字落在好或不好的哪一段（今天的份量、額度用了多少、血壓）。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo } from './frame.mjs';
import { makeFormat, isNum, toNumber, withUnit } from './format.mjs';
import { valueAxis, clamp, polar, f2, arcLine } from './scale.mjs';
import { T } from './axis.mjs';
import { fitText } from './measure.mjs';
import { Hero } from './hero.mjs';

const RAD = Math.PI / 180, SPREAD = 112;
// 狀態不能只靠顏色：每一種都有自己的記號
const SIGN = { ok: 'M-4.2 .4-1.4 3.2 4.4-3', warn: 'M0-4.2V1M0 4.1V4.2', bad: 'M-3.2-3.2 3.2 3.2M3.2-3.2-3.2 3.2', info: 'M0-1.4V4.2M0-4.2V-4.1' };
export const toneVar = (tone, soft) => `var(--cht-${tone}${soft ? '-soft' : ''})`;

/** 一段一段的範圍：[{ from, to, tone, label }]，補齊沒寫的邊界並排好順序 */
export function gaugeBands(bands, min, max) {
  let from = min;
  return (bands || []).map((b) => ({ ...b, to: toNumber(b.to) ?? max })).sort((a, b) => a.to - b.to).map((b) => { const q = { ...b, from, to: clamp(b.to, min, max) }; from = q.to; return q; }).filter((b) => b.to > b.from);
}

function draw(ctx, d, p, fmt) {
  const { W, H, fs, theme } = ctx, { v, min, max, bands, target } = d, thick = clamp(W * 0.034, 9, 14), foot = fs * 1.35 + 5;
  const r = Math.min((W - thick) / 2 - 2, (H - thick / 2 - foot - 2) / (1 - Math.cos(SPREAD * RAD))), cx = W / 2, cy = thick / 2 + r + 2, a = (x) => (-SPREAD + 2 * SPREAD * clamp((x - min) / (max - min || 1), 0, 1)) * RAD;
  const band = bands.find((b) => v <= b.to) || bands[bands.length - 1], base = ctx.color({ color: p.color, slot: 0 }), tone = isNum(v) && band?.tone, arc = (x0, x1, c, extra) => html`<path d=${arcLine(cx, cy, r, x0, x1)} fill="none" stroke=${c} stroke-width=${f2(thick)} ...${extra} />`;
  const gap = (thick + 3) / r, track = bands.length ? bands.map((b, i) => { const x0 = a(b.from) + (i ? gap / 2 : 0), x1 = a(b.to) - (i < bands.length - 1 ? gap / 2 : 0); return x1 > x0 && arc(x0, x1, b.tone ? toneVar(b.tone, true) : theme.ramp(base, 5)[0], { key: i, 'stroke-linecap': 'round' }); }) : arc(a(min), a(max), theme.ramp(base, 5)[0], { 'stroke-linecap': 'round' });
  const on = isNum(v) ? a(v) : null, color = tone ? toneVar(tone) : base, [hx, hy] = on == null ? [0, 0] : polar(cx, cy, r, on), text = isNum(v) && fmt.type === 'number' ? withUnit(fmt.short(v), fmt.unit) : fmt.short(v), inner = (r - thick) * 1.62, big = Math.min(r * 0.42, fs * 3.2);
  const [ex, ey] = polar(cx, cy, r, SPREAD * RAD), side = (x, v) => { const t = fmt.type === 'duration' && v ? fmt.short(v) : d.text(v), w = ctx.width(t); return html`<${T} x=${clamp(x, w / 2, W - w / 2)} y=${ey + thick / 2 + fs + 2} a="middle" c="n">${t}<//>`; }, label = band?.label || p.label || '', lw = ctx.width(label, fs, 500), mark = isNum(target) && [polar(cx, cy, r - thick / 2 - 3, a(target)), polar(cx, cy, r + thick / 2 + 2, a(target))];
  return {
    keys: [], hit: () => null, focus: () => null,
    svg: html`<g>${track}</g>
      ${on != null && html`<g class="cht-fade">${v > min && arc(a(min), on, color, { 'stroke-linecap': 'round' })}<circle class="cht-dot" cx=${f2(hx)} cy=${f2(hy)} r=${f2(thick / 2 + 2)} style=${{ fill: color }} /></g>`}
      ${mark && html`<path class="cht-tick" d=${`M${f2(mark[0][0])},${f2(mark[0][1])}L${f2(mark[1][0])},${f2(mark[1][1])}`} />`}
      <${Hero} ctx=${ctx} text=${text} x=${cx} y=${cy + big * 0.16} room=${inner} max=${big} />
      ${label && html`<g>${tone && html`<g transform=${`translate(${f2(cx - lw / 2 - 5)},${f2(cy + big * 0.16 + fs + 5)})`}><circle r="7" style=${{ fill: toneVar(tone) }} /><path class="cht-sign" d=${SIGN[tone]} /></g>`}<${T} x=${cx + (tone ? 7 : 0)} y=${cy + big * 0.16 + fs + 9} a="middle" c="name">${fitText(label, inner, ctx.width)}<//></g>`}
      ${side(cx - (ex - cx), min)}${side(ex, max)}`
  };
}

// 沒說最大值：有目標或分段就照那個範圍，否則抓 1、10、100 這種一看就懂的滿分；剛好等於現在的數字會永遠是滿的，沒有意義
function guessMax(p, v, min) {
  if (p.format === 'percent') return 1;
  const known = [toNumber(p.target), ...(p.bands || []).map((b) => toNumber(b.to))].filter(isNum);
  if (known.length || min !== 0) return valueAxis([min, v ?? 0, ...known], { zero: min === 0 }).max || 100;
  return [1, 10, 100].find((m) => (v ?? 100) <= m) ?? valueAxis([0, v * 1.05], { zero: true, count: 2 }).max;
}

/** 儀表。用法見 index.mjs。 */
export const Gauge = memo((p) => {
  const fmt = useMemo(() => makeFormat(p.format, p.unit), [p.format, p.unit]), v = toNumber(p.value), min = p.min ?? 0, max = p.max ?? guessMax(p, v, min);
  const bands = gaugeBands(p.bands, min, max), text = fmt.axis([min, max]), band = isNum(v) && (bands.find((b) => v <= b.to) || bands[bands.length - 1]), target = toNumber(p.target);
  const d = { v, min, max, bands, target, text }, out = isNum(v) && (v > max || v < min) ? `實際是 ${fmt.value(v)}，超出這個儀表的範圍` : '';
  return html`<${Frame} p=${p} kind="gauge" name="儀表" axisUnit empty=${!isNum(v)} height=${(W) => clamp(W * 0.62, 130, 196)} note=${[out, isNum(target) ? `目標 ${fmt.value(target)}` : ''].filter(Boolean).join('　')}
    draw=${(ctx) => draw(ctx, d, p, fmt)} summary=${isNum(v) ? `${fmt.value(v)}，範圍 ${fmt.value(min)} 到 ${fmt.value(max)}${band?.label ? `，${band.label}` : ''}` : '沒有資料'}
    table=${() => ({ head: ['項目', '數字'], rows: [['現在', fmt.value(v)], ['範圍', `${fmt.value(min)} 到 ${fmt.value(max)}`], ...(isNum(target) ? [['目標', fmt.value(target)]] : []), ...bands.map((b) => [b.label || '分段', `${fmt.value(b.from)} 到 ${fmt.value(b.to)}`])], raw: [['現在', v], ['最小', min], ['最大', max], ...(isNum(target) ? [['目標', target]] : []), ...bands.map((b) => [b.label || '分段', b.to])] })} />`;
});
