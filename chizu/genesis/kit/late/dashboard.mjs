// 儀表板：選一張表，就有數字、趨勢、進度、清單四格。用哪些欄位可以自己指定，沒指定就挑最像的那一個。
import { html, useMemo } from '../../../core/lib.mjs';
import { Icon, cx, loadCSS } from '../../../core/ui.mjs';
import { today, dateOf, addDays, addMonths, startOfWeek, fmtShort } from '../../../core/time.mjs';
import { calcOf, fieldOf } from '../../scope.mjs';
import { Nothing, itemOf, num, splitList, tap, words } from '../parts.mjs';

export const css = loadCSS(new URL('./dashboard.css', import.meta.url).href);
const NAMES = ['全部', '最近的變化', '完成了多少', '最新的'];
// 趨勢一格是多久、看幾格、怎麼往前退
const SPAN = {
  day: { count: 14, name: '天', start: (d) => d, step: addDays, say: fmtShort },
  week: { count: 8, name: '週', start: (d) => startOfWeek(d), step: (d, n) => addDays(d, n * 7), say: fmtShort },
  month: { count: 6, name: '個月', start: (d) => d.slice(0, 8) + '01', step: addMonths, say: (d) => `${+d.slice(5, 7)}月` }
};
const pickField = (source, id, types) => (id && fieldOf(source, id)) || source.fields.find((f) => types.includes(f.type)) || null;
/** 每一筆是哪一天的；沒有日期欄位就用加入的那天 */
const dayReader = (source, f) => (item) => { const v = f ? source.get(item, f.id) : item.createdAt; return dateOf(v && typeof v === 'object' ? v.start || v.end : v) || ''; };
/** → [{ date, value }]，最後一格是現在 */
export function trendOf(source, items, { by = 'week', dayOf, amount, now = today() }) {
  const s = SPAN[by] || SPAN.week, last = s.start(now), out = Array.from({ length: s.count }, (_, i) => ({ date: s.step(last, i - s.count + 1), items: [] })), at = new Map(out.map((x) => [x.date, x]));
  for (const it of items) { const day = dayOf(it); if (day) at.get(s.start(day))?.items.push(it); }
  return out.map(({ date, items: l }) => ({ date, value: amount ? Number(calcOf(source, l, { calc: 'sum', field: amount })) || 0 : l.length }));
}

function Spark({ points, span, unit }) {
  const W = 240, H = 64, max = Math.max(1, ...points.map((p) => p.value)), xy = points.map((p, i) => [4 + (i * (W - 8)) / (points.length - 1), H - 6 - (p.value / max) * (H - 14)]), line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(''), end = xy.at(-1);
  return html`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label=${`最近 ${points.length} ${span.name}：${points.map((p) => num(p.value)).join('、')}`}><path class="area" d=${`${line}L${end[0]} ${H}L${xy[0][0]} ${H}Z`} /><path class="line" d=${line} vector-effect="non-scaling-stroke" />${xy.map(([x], i) => html`<rect key=${i} x=${x - W / points.length / 2} y="0" width=${W / points.length} height=${H}><title>${`${span.say(points[i].date)}：${num(points[i].value)}${unit}`}</title></rect>`)}</svg><i class="dot" style=${{ insetBlockStart: `${(end[1] / H) * 100}%` }} aria-hidden="true" />`;
}
const Tile = ({ name, kind, children }) => html`<section class=${cx('gk-dash-t', 'is-' + kind)}><h4>${name}</h4>${children}</section>`;

function Dashboard(v) {
  const { p, rt, n, ctx, rows, one, design, on, fire, label } = v, { source, entries } = rows, unit = words(p.unit), names = NAMES.map((x, i) => splitList(p.names)[i] || x), span = SPAN[p.bucket] || SPAN.week, items = useMemo(() => entries.map((e) => e.item), [entries]);
  const facts = useMemo(() => {
    if (!source) return null; const amount = p.field && fieldOf(source, p.field), date = pickField(source, p.date, ['date', 'daterange']), dayOf = dayReader(source, date), total = amount ? Number(calcOf(source, items, { calc: 'sum', field: amount.id })) || 0 : items.length, points = trendOf(source, items, { by: p.bucket, dayOf, amount: amount?.id });
    const newest = n.data?.sort ? entries.map((_, i) => i) : entries.map((e, i) => [i, e.item.createdAt || '']).sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : b[0] - a[0])).map(([i]) => i);
    return { amount, total, points, newest };
  }, [source, items, p.field, p.date, p.bucket, n.data?.sort]);
  if (!facts) return html`<${Nothing} text=${rows.error || '選一張資料表，就會有四格'} icon="layout-dashboard" design=${design} />`;
  if (!items.length && !design) return html`<${Nothing} text=${words(p.empty) || '還沒有資料，加了第一筆這裡就會動起來'} icon="layout-dashboard" />`;
  // 有寫目標就跟目標比；沒有就看做完了幾筆
  const goal = Number(p.goal) || 0, byField = p.done && fieldOf(source, p.done), finished = byField ? (byField.type === 'check' ? items.filter((it) => source.get(it, byField.id)).length : byField.options ? items.filter((it) => byField.options.find((o) => o.id === source.get(it, byField.id))?.done).length : null) : items.filter((it) => source.done?.(it)).length;
  const can = goal > 0 || byField || source.fields.some((f) => ['check', 'status'].includes(f.type)), share = goal > 0 ? facts.total / goal : items.length ? finished / items.length : 0, pct = Math.round(share * 100), [before, now] = facts.points.slice(-2).map((x) => x.value), diff = now - before, open = on('click');
  return html`<div class=${cx('gk-dash', p.tone && 't-' + p.tone + ' is-tone')} role="group" aria-label=${label || '儀表板'}>${words(p.title) && html`<h3>${words(p.title)}</h3>`}<div class="gk-dash-g" data-cols=${p.cols || undefined}>
    ${p.count !== false && html`<${Tile} name=${names[0]} kind="count"><p class="gk-dash-n"><b class="num">${num(facts.total)}</b>${unit && html`<small>${unit}</small>`}</p><small>${facts.amount ? `一共 ${items.length} 筆` : diff ? `這${span.name === '個月' ? '個月' : span.name}${now ? `多了 ${num(now)}` : '還沒有新的'}` : now ? `最近這${span.name === '個月' ? '個月' : span.name}有 ${num(now)}` : '最近沒有新的'}</small></${Tile}>`}
    ${p.trend !== false && html`<${Tile} name=${names[1]} kind="trend"><div class="gk-dash-s"><${Spark} points=${facts.points} span=${span} unit=${unit} /></div><footer><span>${span.say(facts.points[0].date)}</span><span class=${cx('d', diff && (diff > 0 ? 'is-up' : 'is-down'))}>${diff ? html`<${Icon} n=${diff > 0 ? 'arrow-up' : 'arrow-down'} />${num(Math.abs(diff))}${unit}` : '和上一格一樣'}</span></footer></${Tile}>`}
    ${p.progress !== false && (can || design) && html`<${Tile} name=${names[2]} kind="progress">${can ? html`<p class="gk-dash-n"><b class="num">${pct}</b><small>%</small></p><div class="gk-dash-p" role="progressbar" aria-valuenow=${Math.min(100, pct)} aria-valuemin="0" aria-valuemax="100" aria-label=${names[2]}><i style=${{ width: Math.min(100, Math.max(0, pct)) + '%' }} /></div><small>${goal > 0 ? `${num(facts.total)}／${num(goal)}${unit}` : `${finished}／${items.length} 筆`}</small>` : html`<small>這張表沒有能打勾的欄位，寫一個目標也可以。</small>`}</${Tile}>`}
    ${p.list !== false && html`<${Tile} name=${names[3]} kind="list"><ul>${facts.newest.slice(0, Math.max(1, +p.top || 4)).map((i) => { const o = one(i), title = words(o.p.line) || '沒有名稱', sub = words(o.p.sub); return html`<li key=${o.key} ...${tap(open && !design ? () => fire('click', itemOf(o), o.ctx) : null, title)}><span>${title}</span>${sub && html`<small>${sub}</small>`}</li>`; })}</ul></${Tile}>`}
  </div></div>`;
}
export default { dashboard: Dashboard };
