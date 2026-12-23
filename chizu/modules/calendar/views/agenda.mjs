// 清單：依日期往下排，捲到底自動多載入。跨日的只列在開始那天（或清單的第一天）。
import { html, useRef, useState, useEffect, useLayoutEffect, useMemo } from '../../../core/lib.mjs';
import { today, addDays, weekday } from '../../../core/time.mjs';
import { Icon, Btn, Empty, cx, loadCSS } from '../../../core/ui.mjs';
import { monthOf } from '../mini.mjs';
import { dayWords } from '../layers.mjs';
import { Line, weekName, relDay, dayTitle } from './parts.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
const STEP = 60, FAR = 720;                                                         // 一次多看兩個月；自動看到兩年後，再遠要自己按
/** 依日期分組；from 之前就開始、還沒結束的放在第一天 */
export function groupDays(list, from) {
  const m = new Map(); for (const i of list) { const d = i.from < from ? from : i.from; if (!m.has(d)) m.set(d, []); m.get(d).push(i); }
  return [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
export function DayGroup({ ctx, date, list }) {
  const near = relDay(date), words = dayWords(date);
  return html`<section class=${cx('cv-g', date === today() && 'is-today', weekday(date) > 5 && 'is-we')} data-date=${date}>
    <button type="button" class="cv-g-d" aria-label=${`${dayTitle(date)} ${weekName(date)}，看這一天`} onClick=${() => ctx.open('day', date)}><b>${+date.slice(8)}</b><span>${near || weekName(date)}</span></button>
    <div>${words && html`<p>${near ? weekName(date) + '・' : ''}${words}</p>`}${list.map((i) => html`<${Line} key=${i.key} item=${i} date=${date} />`)}</div></section>`;
}
/** 換月份時插一個月份標題。title：頁首已經寫著的那個月，開頭就不用再寫一次 */
export function Months({ ctx, groups, title }) {
  let last = title;
  return groups.map(([d, list]) => {
    const m = monthOf(d), fresh = m !== last; last = m;
    return html`${fresh && html`<h2 class="cv-g-m" key=${'h' + m}>${m.slice(0, 4) === today().slice(0, 4) ? '' : `${+m.slice(0, 4)}年`}${+m.slice(5)}月</h2>`}<${DayGroup} key=${d} ctx=${ctx} date=${d} list=${list} />`;
  });
}

export function AgendaView({ ctx }) {
  const box = useRef(), end = useRef(), keep = useRef(null), seen = useRef(null), fresh = { base: ctx.date, back: 0, ahead: STEP, far: FAR };
  const [span, setSpan] = useState(fresh), grow = (patch) => setSpan((s) => ({ ...s, ...patch(s) }));
  // 點了別的日期（跳月份、今天）就從那天重新開始
  if (span.base !== ctx.date) { Object.assign(span, fresh); seen.current = null; if (box.current) box.current.scrollTop = 0; }
  const from = addDays(ctx.date, -span.back), to = addDays(ctx.date, span.ahead), list = ctx.items(from, to), more = span.ahead < span.far;
  const groups = useMemo(() => groupDays(list.filter((i) => i.type !== 'habit'), from), [list, from]);
  useEffect(() => { if (ctx.home) box.current.scrollTo({ top: 0, behavior: 'smooth' }); }, [ctx.home]);
  useEffect(() => {
    if (!more) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) grow((s) => ({ ahead: Math.min(s.far, s.ahead + STEP) })); }, { root: box.current, rootMargin: '500px' });
    io.observe(end.current); return () => io.disconnect();
  }, [span.ahead, more]);
  // 往前多載入時，畫面停在原來看的地方
  useLayoutEffect(() => { if (keep.current != null) { box.current.scrollTop += box.current.scrollHeight - keep.current; keep.current = null; } }, [span.back]);
  const back = () => { keep.current = box.current.scrollHeight; grow((s) => ({ back: s.back + 30 })); };
  // 捲到別的月份，頁首的月份跟著換
  const follow = () => {
    const top = box.current.getBoundingClientRect().top + 40, at = [...box.current.querySelectorAll('.cv-g')].find((g) => g.getBoundingClientRect().bottom > top)?.dataset.date;
    if (at && monthOf(at) !== monthOf(seen.current || ctx.date)) { seen.current = at; ctx.look(at); }
  };
  return html`<div class="cv-scroll cv-ag" ref=${box} onScroll=${follow}><button type="button" class="cv-past" onClick=${back}><${Icon} n="chevron-up" />看更早的</button>
    ${groups.length > 0 && html`<${Months} ctx=${ctx} groups=${groups} title=${ctx.embed ? null : monthOf(ctx.date)} />`}
    ${!groups.length && !more && html`<${Empty} icon="calendar" title="接下來沒有安排" text="有新的日程就會列在這裡。" action=${ctx.canAdd && html`<${Btn} icon="plus" onClick=${(e) => ctx.add({ date: ctx.date }, e.currentTarget)}>加日程</${Btn}>`} />`}
    <i ref=${end} class="cv-tail" />${!more && groups.length > 0 && html`<button type="button" class="cv-past" onClick=${() => grow((s) => ({ far: s.far + 360, ahead: s.ahead + STEP }))}><${Icon} n="chevron-down" />${dayTitle(to)}以後的</button>`}</div>`;
}
