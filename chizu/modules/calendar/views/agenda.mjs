// 清單：依日期往下排，捲到底自動多載入。跨日的只列在開始那天（或清單的第一天）。
import { html, useRef, useState, useEffect, useLayoutEffect, useMemo } from '../../../core/lib.mjs';
import { today, addDays, addMonths, weekday } from '../../../core/time.mjs';
import { Icon, Btn, Empty, cx } from '../../../core/ui.mjs';
import { dayWords } from '../layers.mjs';
import { Line, weekName, relDay, dayTitle } from './parts.mjs';

const STEP = 60, FAR = 720;                                                         // 一次多看兩個月，最多往後兩年
/** 依日期分組；from 之前就開始、還沒結束的放在第一天 */
export function groupDays(list, from) {
  const m = new Map(); for (const i of list) { const d = i.from < from ? from : i.from; if (!m.has(d)) m.set(d, []); m.get(d).push(i); }
  return [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
export function DayGroup({ ctx, date, list }) {
  return html`<section class=${cx('cv-g', date === today() && 'is-today', weekday(date) > 5 && 'is-we')} data-date=${date}><button type="button" class="cv-g-d" aria-label=${`${dayTitle(date)} ${weekName(date)}，看這一天`} onClick=${() => ctx.open('day', date)}><b>${+date.slice(8)}</b><span>${relDay(date) || weekName(date)}</span></button><div>${dayWords(date) && html`<p>${relDay(date) ? weekName(date) + '・' : ''}${dayWords(date)}</p>`}${list.map((i) => html`<${Line} key=${i.key} item=${i} date=${date} />`)}</div></section>`;
}
export function Months({ ctx, groups }) {
  let last = ''; return groups.map(([d, list]) => { const m = d.slice(0, 7), first = m !== last; last = m; return html`${first && html`<h2 class="cv-g-m" key=${'h' + m}>${m.slice(0, 4) === today().slice(0, 4) ? '' : `${+m.slice(0, 4)}年`}${+m.slice(5)}月</h2>`}<${DayGroup} key=${d} ctx=${ctx} date=${d} list=${list} />`; });
}
export function AgendaView({ ctx }) {
  const box = useRef(), end = useRef(), keep = useRef(null), [span, setSpan] = useState({ base: ctx.date, back: 0, ahead: STEP });
  // 點了別的日期（跳月份、今天）就從那天重新開始
  if (span.base !== ctx.date) { span.base = ctx.date; span.back = 0; span.ahead = STEP; if (box.current) box.current.scrollTop = 0; }
  const from = addDays(ctx.date, -span.back), to = addDays(ctx.date, span.ahead), list = ctx.items(from, to), groups = useMemo(() => groupDays(list.filter((i) => i.type !== 'habit'), from), [list, from]);
  const more = span.ahead < FAR;
  useEffect(() => { if (!more) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setSpan((s) => ({ ...s, ahead: Math.min(FAR, s.ahead + STEP) })); }, { root: box.current, rootMargin: '500px' }); io.observe(end.current); return () => io.disconnect(); }, [span.ahead, more]);
  // 往前多載入時，畫面停在原來看的地方
  useLayoutEffect(() => { if (keep.current != null) { box.current.scrollTop += box.current.scrollHeight - keep.current; keep.current = null; } }, [span.back]);
  const back = () => { keep.current = box.current.scrollHeight; setSpan((s) => ({ ...s, back: s.back + 30 })); };
  return html`<div class="cv-scroll cv-ag" ref=${box}><button type="button" class="cv-back" onClick=${back}><${Icon} n="chevron-up" />看更早的</button>
    ${groups.length ? html`<${Months} ctx=${ctx} groups=${groups} />` : !more && html`<${Empty} icon="calendar" title="接下來沒有安排" text="有新的日程就會列在這裡。" action=${ctx.canAdd && html`<${Btn} icon="plus" onClick=${(e) => ctx.add({ date: ctx.date }, e.currentTarget)}>加日程</${Btn}>`} />`}
    <i ref=${end} class="cv-end" />${!more && groups.length > 0 && html`<p class="cv-none is-mid">只列到 ${dayTitle(addMonths(ctx.date, 24))}</p>`}</div>`;
}
