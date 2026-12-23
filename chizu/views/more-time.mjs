// 時間軸與甘特圖共用的畫面：可以一直往前後捲的時間尺、刻度、今天那條線。
import { html, useState, useRef, useMemo, useLayoutEffect } from '../core/lib.mjs';
import { cx, IconBtn, Btn, Seg, pickDate, reduced, useSize } from '../core/ui.mjs';
import { diffDays, addDays } from '../core/time.mjs';
import { viewState } from './parts.mjs';
import { ZOOMS, zoomOf, fitAxis, ticks } from './more-scale.mjs';

const STEP = 160;                                                                  // 捲過這麼多才重畫一次刻度，不用每一格都算
/**
 * 時間尺的捲動狀態。lead 是左邊固定欄的寬度，min、max 是資料最早和最晚的日期。
 * 縮放或往前補日期時，畫面中間的那一天不會跑掉。
 */
export function useAxis({ min, max, today, zoom, lead = 0 }) {
  const box = useRef(), dim = useSize(box), seen = Math.max(200, (dim.w || 800) - lead), wide = Math.ceil(seen / 400) * 400, px = zoomOf(zoom).px;
  const [more, setMore] = useState({ before: 0, after: 0 }), [at, setAt] = useState({ x: 0, y: 0 }), hold = useRef(null);
  const axis = useMemo(() => fitAxis({ min, max, today, px, view: wide, more }), [min, max, today, px, wide, more]);
  const home = !min || (min <= today && max >= today) ? today : min > today ? min : max;
  useLayoutEffect(() => { const el = box.current, h = hold.current || { day: home, off: 0.5 }; if (!el || !dim.w) return; hold.current = h; el.scrollLeft = (diffDays(axis.from, h.day) + h.off) * axis.px - seen / 2; }, [axis, dim.w > 0]);
  const onScroll = (e) => {
    const el = e.currentTarget, mid = (el.scrollLeft + seen / 2) / axis.px, x = Math.floor(el.scrollLeft / STEP) * STEP, y = Math.floor(el.scrollTop / STEP) * STEP;
    hold.current = { day: addDays(axis.from, Math.floor(mid)), off: mid % 1 }; if (x !== at.x || y !== at.y) setAt({ x, y });
    const add = Math.ceil(wide / axis.px); if (el.scrollLeft < 40) setMore((m) => ({ ...m, before: m.before + add })); else if (el.scrollLeft + seen > axis.width - 40) setMore((m) => ({ ...m, after: m.after + add }));
  };
  const goTo = (day) => {
    const el = box.current; if (!el) return;
    if (day <= axis.from || day >= axis.to) { hold.current = { day, off: 0.5 }; setMore((m) => ({ before: m.before + Math.max(0, diffDays(day, axis.from)) + 14, after: m.after + Math.max(0, diffDays(axis.to, day)) + 14 })); return; }
    el.scrollTo({ left: axis.x(day) + axis.px / 2 - seen / 2, behavior: reduced.value ? 'auto' : 'smooth' });
  };
  return { box, axis, seen, height: dim.h, x0: at.x - 200, x1: at.x + seen + STEP + 200, y0: at.y - 200, y1: at.y + (dim.h || 600) + STEP + 200, mid: axis.dayAt(at.x + seen / 2), onScroll, goTo };
}
/** 指標在時間尺上的位置（像素）。inner 是會跟著捲動的那一層 */
export const axisX = (inner, clientX, lead = 0) => clientX - inner.getBoundingClientRect().left - lead;

/** 上面一列：現在看哪裡、回今天、縮放。note 是視圖自己要說的一句 */
export function TimeBar({ t, zoom, today, view, patch, note, add }) {
  const jump = async (e) => { const d = await pickDate(e.currentTarget, t.mid, { clear: false, quick: false }); if (d) t.goTo(d); }, here = t.mid;
  return html`<header class="mv-bar"><button type="button" class="mv-when" aria-label="跳到某一天" onClick=${jump}><b>${here.slice(0, 4)}</b> 年 <b>${+here.slice(5, 7)}</b> 月</button>${note}<span class="sp" />${add && html`<${IconBtn} n="plus" size="s" label="新增" onClick=${add} />`}<${Btn} kind="plain" size="s" onClick=${() => t.goTo(today)}>今天</${Btn}><${Seg} size="s" label="縮放" value=${zoom} options=${ZOOMS.map(({ v, label }) => ({ v, label }))} onChange=${(v) => patch({ opts: { ...view.opts, zoom: v } }, viewState)} /></header>`;
}
/** 黏在上面的刻度 */
export function AxisHead({ t, zoom, today, lead = 0, children }) {
  const { top, low } = ticks(t.axis, t.x0, t.x1, zoom), now = t.axis.x(today) + t.axis.px / 2;
  return html`<div class="mv-ax" style=${{ paddingLeft: lead + 'px' }}>${children}<div class="mv-ax-in" aria-hidden="true">${top.map((k) => html`<span class="mv-ax-t" key=${k.day} style=${{ left: k.x + 'px', width: k.w + 'px' }}><i style=${{ left: lead + 10 + 'px' }}>${k.label}</i></span>`)}
    ${low.map((k) => html`<span class=${cx('mv-ax-l', k.off && 'is-off', k.day === today && 'is-today', !k.sub && 'is-left')} key=${k.day} style=${{ left: k.x + 'px', width: k.w + 'px' }}>${k.sub && html`<small>${k.sub}</small>`}<b>${k.label}</b></span>`)}<i class="mv-now-h" style=${{ left: now + 'px' }} /></div></div>`;
}
/** 直的格線和今天那條線，鋪在長條後面 */
export function AxisGrid({ t, zoom, today, lead = 0 }) {
  const { low } = ticks(t.axis, t.x0, t.x1, zoom);
  return html`<div class="mv-gr" style=${{ left: lead + 'px' }} aria-hidden="true">${low.map((k) => html`<i key=${k.day} class=${cx(k.off && 'is-off')} style=${{ left: k.x + 'px', width: k.w + 'px' }} />`)}<b style=${{ left: t.axis.x(today) + t.axis.px / 2 + 'px' }} /></div>`;
}
