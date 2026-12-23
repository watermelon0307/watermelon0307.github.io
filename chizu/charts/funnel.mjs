// 漏斗：一步一步剩下多少，在哪一步掉最多。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo, fontSize } from './frame.mjs';
import { items } from './data.mjs';
import { makeFormat, percent } from './format.mjs';
import { clamp, f2 } from './scale.mjs';
import { T } from './axis.mjs';
import { fitText, textWidth } from './measure.mjs';

/** 每一步剩多少、比上一步留下幾成；biggest 是掉最多的那一步（只有真的有掉才算） */
export function funnelSteps(list) {
  const steps = list.map((d, i) => { const prev = i ? list[i - 1].value : null; return { ...d, i, keep: prev ? d.value / prev : null, whole: list[0].value ? d.value / list[0].value : null, lost: prev == null ? 0 : prev - d.value }; });
  const worst = steps.slice(1).filter((d) => d.keep != null).reduce((a, b) => (b.keep < (a?.keep ?? 1) ? b : a), null);
  return { steps, worst };
}

const plan = (list, W, fs, width) => { const wide = Math.max(0, ...list.map((d) => width(d.name))), side = W >= 440 && wide <= W * 0.3; return { side, left: side ? Math.ceil(wide) + 18 : 0, bar: Math.round(fs * 2), link: Math.round(fs * 1.9), cap: side ? 0 : Math.round(fs * 1.6) }; };
const tall = (n, q) => n * (q.bar + q.cap) + (n - 1) * q.link + 4;

function draw(ctx, d, p, fmt) {
  const { W, fs, theme } = ctx, { steps, worst } = d, q = plan(steps, W, fs, ctx.width), n = steps.length, max = Math.max(...steps.map((s) => s.value), 1e-9), right = q.side ? Math.max(...steps.map((s) => ctx.width(fmt.short(s.value), fs, 600))) + 14 : 0, room = W - q.left - right, cx = q.left + room / 2, row = q.bar + q.cap + q.link;
  const base = ctx.color({ color: p.color, slot: 0 }), colors = p.color ? steps.map(() => base) : theme.ordered(Math.max(3, n)), w = (s) => (s.value > 0 ? Math.max(4, (s.value / max) * room) : 0), top = (i) => 2 + i * row + q.cap;
  // 沒有左側欄位時靠左對齊，名稱才好讀；有欄位時置中，看起來才像漏斗
  const x0 = (s) => (q.side ? cx - w(s) / 2 : 0), pale = theme.ramp(base, 7)[theme.tone === 'dark' ? 0 : 1], height = tall(n, q);
  const link = (s) => { const a = steps[s.i - 1], y0 = top(s.i - 1) + q.bar + 2, y1 = top(s.i) - q.cap - 2; return w(a) > 0 ? `M${f2(x0(a))},${y0}H${f2(x0(a) + w(a))}L${f2(x0(s) + Math.max(w(s), 1))},${y1}H${f2(x0(s))}Z` : ''; };
  return {
    height, keys: steps.map((s) => s.i), first: 0, hit: (_, y) => clamp(Math.floor((y - 2) / row), 0, n - 1),
    svg: html`<g class="cht-fade">${steps.slice(1).map((s) => { const t = s.keep == null ? '' : `${s.keep > 1 ? '上一步的' : '留下'} ${percent(s.keep, 0)}`, y = top(s.i) - q.cap - q.link / 2 + fs * 0.36; return html`<g key=${s.i}><path d=${link(s)} fill=${pale} /><${T} x=${q.side ? cx : 8} y=${y} a=${q.side ? 'middle' : 'start'} c=${worst === s && n > 2 ? 'val' : ''}>${t}<//></g>`; })}</g>
      <g>${steps.map((s) => { const value = fmt.short(s.value), y = top(s.i), mid = y + q.bar / 2 + fs * 0.36, c = colors[s.i]; return html`<g key=${s.i}>
        <rect class="cht-pop" x=${f2(x0(s))} y=${y} width=${f2(w(s))} height=${q.bar} rx=${Math.min(5, w(s) / 3)} fill=${ctx.fill(c, s.i)} />
        ${q.side ? html`<${T} x="0" y=${mid} c="name">${s.name}<//><${T} x=${W} y=${mid} a="end" c="val">${value}<//>` : html`<${T} x="0" y=${y - fs * 0.5} c="name">${fitText(s.name, W - ctx.width(value, fs, 600) - 12, ctx.width)}<//><${T} x=${W} y=${y - fs * 0.5} a="end" c="val">${value}<//>`}</g>`; })}</g>`,
    focus(i) {
      const s = steps[i];
      if (!s) return null;
      const rows = [{ color: colors[i], name: '', value: fmt.value(s.value) }, ...(s.keep == null ? [] : [{ name: s.keep > 1 ? '是上一步的' : '比上一步留下', value: percent(s.keep) }, { name: s.lost < 0 ? '比上一步多' : '這一步少了', value: fmt.value(Math.abs(s.lost)) }]), ...(i > 1 && s.whole != null ? [{ name: s.whole > 1 ? '是第一步的' : '從頭算起留下', value: percent(s.whole) }] : [])];
      return { x: q.side ? cx : clamp(w(s) / 2, 70, W - 70), y: top(i) - q.cap, below: q.bar + q.cap + 10, title: s.name, rows, text: `${s.name}：${rows.map((r) => `${r.name} ${r.value}`.trim()).join('、')}`, datum: { ...s, rows: s.raws }, under: html`<rect class="cht-hover" x="-6" y=${top(i) - q.cap - 4} width=${W + 12} height=${q.bar + q.cap + 8} rx="8" />` };
    }
  };
}

/** 漏斗圖。資料照步驟順序給，不會重新排序。用法見 index.mjs。 */
export const Funnel = memo((p) => {
  const all = useMemo(() => items(p), [p.data, p.x, p.y, p.name, p.value]), d = useMemo(() => funnelSteps(all.list), [all]), fmt = useMemo(() => makeFormat(p.format, p.unit), [p.format, p.unit]), fs = fontSize(p.textSize), { steps, worst } = d, last = steps[steps.length - 1];
  const total = steps.length > 1 && last.whole != null ? `${last.whole > 1 ? '最後是一開始的' : '從頭到尾留下'} ${percent(last.whole)}` : '', drop = worst && steps.length > 2 && worst.lost > 0 ? `「${steps[worst.i - 1].name}」到「${worst.name}」留下的比例最低` : '';
  return html`<${Frame} p=${p} kind="funnel" name="漏斗圖" empty=${!steps.some((s) => s.value > 0)} height=${(W, theme) => tall(Math.max(1, steps.length), plan(steps, W, fs, (t) => (theme ? theme.width(t, fs) : textWidth(t, fs))))} note=${[drop, total, all.note].filter(Boolean).join('；')}
    draw=${(ctx) => draw(ctx, d, p, fmt)} table=${() => ({ head: ['步驟', '數字', '比上一步留下', '從頭算起'], rows: steps.map((s) => [s.name, fmt.value(s.value), s.keep == null ? '—' : percent(s.keep), s.whole == null ? '—' : percent(s.whole)]), raw: steps.map((s) => [s.name, s.value, s.keep, s.whole]) })}
    summary=${steps.length ? `${steps.length} 個步驟，從 ${fmt.value(steps[0].value)} 到 ${fmt.value(last.value)}${drop ? '，' + drop : ''}` : '沒有資料'} />`;
});
