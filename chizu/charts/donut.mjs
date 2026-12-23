// 圓環圖：看組成。最多六塊，其餘併成「其他」；名稱、占比、數字列在旁邊，不壓在環上。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, Swatch, memo, useSlots } from './frame.mjs';
import { items } from './data.mjs';
import { makeFormat, shares, shareText, withUnit } from './format.mjs';
import { ringSlice, polar, sum, clamp } from './scale.mjs';
import { T } from './axis.mjs';
import { fitText } from './measure.mjs';
import { Hero } from './hero.mjs';

const REST = '__rest';

/** 留最大的幾塊，剩下併成「其他」；原本就叫「其他」的一起併進去並放最後 */
export function foldItems(list, max = 6, sort = 'desc') {
  const mine = list.filter((d) => d.name === '其他'), others = list.filter((d) => d.name !== '其他'), rank = [...others].sort((a, b) => b.value - a.value);
  const cut = others.length + mine.length > max ? max - 1 : others.length, top = new Set(rank.slice(0, cut)), rest = [...rank.slice(cut), ...mine];
  const kept = (sort === 'none' ? others : rank).filter((d) => top.has(d));
  if (!rest.length) return kept;
  return [...kept, { id: REST, name: '其他', value: sum(rest.map((d) => d.value)), raws: rest.flatMap((d) => d.raws || []), folded: rest.length > 1 ? rest.map((d) => d.name) : null, slot: -1, muted: true }];
}

function draw(ctx, list, p, fmt) {
  const { W, H, fs, hidden, theme } = ctx, shown = list.filter((d) => !hidden.has(d.id) && d.value > 0), total = sum(shown.map((d) => d.value)), whole = shares(shown.map((d) => d.value));
  const size = Math.min(W, H), cx = W / 2, cy = H / 2, r1 = size / 2 - 5, r0 = r1 - clamp(r1 * 0.27, 10, 34), inner = r0 * 1.62, tau = Math.PI * 2;
  let a = 0;
  // 太小的塊留一點點寬度才點得到；數字還是真的
  const arcs = shown.map((d, i) => { const span = (d.value / total) * tau, q = { d, i, a0: a, a1: a + span, c: ctx.color(d), share: shareText(whole[i], d.value) }; a += span; return q; });
  const at = new Map(arcs.map((q) => [q.d.id, q])), slice = (q, out = 0) => ringSlice(cx, cy, r0, r1 + out, q.a0, q.a1, { gap: arcs.length > 1 ? 2.5 : 0, corner: 5 });
  const big = Math.min(r0 * 0.42, fs * 2.4);
  const words = (value, label) => html`<g><${Hero} ctx=${ctx} text=${value} x=${cx} y=${cy + big * 0.22} room=${inner} max=${big} /><${T} x=${cx} y=${cy + big * 0.22 + fs + 6} a="middle">${fitText(label, inner, ctx.width)}<//></g>`;
  const sumText = fmt.type === 'number' ? withUnit(fmt.short(total), fmt.unit) : fmt.short(total), middle = p.center === false ? null : p.center ? words(String(p.center.value ?? p.center), p.center.label || '') : words(sumText, '合計');
  return {
    keys: arcs.map((q) => q.d.id), first: arcs[0]?.d.id,
    hit(x, y) { const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy); if (r < r0 - 12 || r > r1 + 14) return null; const t = (Math.atan2(dx, -dy) + tau) % tau; return arcs.find((q) => t >= q.a0 && t < q.a1)?.d.id ?? null; },
    svg: html`<g class="cht-pop">${arcs.map((q) => html`<path key=${q.d.id} d=${slice(q)} fill=${ctx.fill(q.c, q.i)} />`)}</g><${Middle} active=${ctx.active} at=${at} rest=${middle} words=${words} />`,
    focus(id) {
      const q = at.get(id);
      if (!q) return null;
      const [x, y] = polar(cx, cy, r1, (q.a0 + q.a1) / 2), value = fmt.value(q.d.value);
      return { x, y, quiet: p.center !== false, title: q.d.name, rows: [{ color: q.c, name: q.share, value }], text: `${q.d.name}：${q.share}，${value}${q.d.folded ? `，包含${q.d.folded.join('、')}` : ''}`, datum: { ...q.d, index: q.i, share: q.d.value / total, rows: q.d.raws }, over: html`<path d=${slice(q, 4)} fill=${ctx.fill(q.c, q.i)} />` };
    }
  };
}

// 中間的字跟著選到的那塊換，數字永遠在同一個位置，不用追著提示框看
const Middle = ({ active, at, rest, words }) => { const q = rest && active.value && at.get(active.value.key); return q ? words(q.share, q.d.name) : rest; };

const GUTTERS = 40;   // 一列裡色樣 14、三個 8 的間距，再留 2 的餘裕
// 占比與數字兩欄各要多寬
const columns = (list, say, width, fs) => [Math.ceil(width('100%', fs + 1, 600)), Math.ceil(Math.max(...list.map((d) => width(say(d.value))))) + 1];
// 清單欄要放得下最長的名稱（八個字以內），圓環讓出位置但至少留 150px，不然名稱會多折一行只剩一個字；
// 字放大到連四個字都放不下時就別並排，清單改排在下面
function listWidth(W, list, fmt, width, fs) {
  const [pw, vw] = columns(list, fmt.value, width, fs), name = Math.max(...list.map((d) => width(d.name) + (d.folded ? width(`${d.folded.length} 項`, fs - 1) + 5 : 0)));
  const need = (n) => Math.ceil(Math.min(name, fs * n) + pw + vw + GUTTERS), room = W - 174;
  return need(4) > room ? 0 : clamp(Math.max(Math.round(W * 0.48), need(8)), 190, Math.min(Math.max(340, need(4)), room));
}

/** 圓環旁邊的清單：同時是圖例、數字表、開關。滑過會亮起對應的那一塊 */
function List({ ctx, list, fmt, room }) {
  const { hidden, active, fs } = ctx, on = active.value?.key, shown = list.filter((d) => !hidden.has(d.id)), whole = shares(shown.map((d) => d.value));
  // 數字要上下對齊才好比較：欄寬用最寬的那個
  const cols = (say) => columns(list, say, ctx.width, fs), full = cols(fmt.value), tight = full[0] + full[1] + GUTTERS + fs * 2.5 > room, say = tight ? fmt.short : fmt.value, [pw, vw] = tight ? cols(say) : full;   // 很窄又放大字：數字改用縮寫，名稱才有位置
  return html`<ul class="cht-list" aria-label="圖例，按一下可以隱藏或顯示">${list.map((d) => {
    const off = hidden.has(d.id), k = shown.indexOf(d);
    return html`<li key=${d.id}><button type="button" class=${'cht-item' + (on === d.id ? ' on' : '')} aria-pressed=${String(!off)} title=${d.folded ? d.folded.join('、') : off ? '顯示' : '隱藏'}
      onClick=${() => ctx.toggle(d.id)} onPointerEnter=${(e) => { if (e.pointerType === 'mouse' && !off && d.value > 0) active.value = { key: d.id, by: 'mouse' }; }} onPointerLeave=${(e) => { if (e.pointerType === 'mouse') active.value = null; }}>
      <${Swatch} color=${ctx.color(d)} off=${off} /><span class="nm">${d.name}${d.folded && html`<small>${d.folded.length} 項</small>`}</span><b style=${{ width: pw + 'px' }}>${off ? '' : shareText(whole[k], d.value)}</b><span class="vl" style=${{ width: vw + 'px' }}>${say(d.value)}</span></button></li>`;
  })}</ul>`;
}

/** 圓環圖。用法見 index.mjs。 */
export const DonutChart = memo((p) => {
  const all = useMemo(() => items(p), [p.data, p.x, p.y, p.name, p.value]), fmt = useMemo(() => makeFormat(p.format, p.unit), [p.format, p.unit]);
  const slotOf = useSlots(), list = useMemo(() => slotOf(foldItems(all.list, p.max || 6, p.sort)), [all, p.max, p.sort]), total = sum(all.list.map((d) => d.value));
  const empty = total > 0 ? false : !all.list.length, wide = (W, width, fs) => (p.list === false || W < 400 || !list.length ? 0 : listWidth(W, list, fmt, width, fs));
  const whole = shares(all.list.map((d) => d.value)), top = list[0];
  return html`<${Frame} p=${!empty && !total && !p.error ? { ...p, empty: p.empty || { title: '目前都是 0', hint: '有數字之後才看得出比例。' } } : p} kind="donut" name="圓環圖" axisUnit empty=${!total} items=${list} legend=${false} height=${(W) => clamp(W, 150, p.list === false ? 220 : 196)} note=${all.note}
    draw=${(ctx) => draw(ctx, list, p, fmt)} aside=${p.list === false ? undefined : { width: wide, main: 300, view: (ctx, room) => html`<${List} ctx=${ctx} list=${list} fmt=${fmt} room=${room} />` }}
    table=${() => ({ head: [p.xName || '項目', p.yName || (fmt.unit ? `數字（${fmt.unit}）` : '數字'), '占比'], rows: all.list.map((d, i) => [d.name, fmt.value(d.value), shareText(whole[i], d.value)]), raw: all.list.map((d) => [d.name, d.value, total ? d.value / total : 0]) })}
    summary=${total ? `${all.list.length} 項，合計 ${fmt.value(total)}，最多的是${top.name}` : '沒有資料'} />`;
});
