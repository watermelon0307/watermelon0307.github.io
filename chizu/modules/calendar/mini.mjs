// 小的月曆：旁邊面板用的、跳月份用的、手機上面那個可以收合的，年檢視的十二個小月也用這裡的格子。
import { html, useRef, useState, useMemo, useLayoutEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, addMonths, monthGrid, startOfWeek, daysOf, weekday, fmtDate } from '../../core/time.mjs';
import { IconBtn, Btn, popover, cx, loadCSS } from '../../core/ui.mjs';
import { useSwipe, Track } from './drag.mjs';
import { byDay, DayNote } from './views/parts.mjs';
import { dayNote } from './layers.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const WEEK_ZH = ['', '一', '二', '三', '四', '五', '六', '日'];
/** 一週的星期標題，照使用者設定的第一天 */
export const weekHead = (first) => Array.from({ length: 7 }, (_, i) => ((first - 1 + i) % 7) + 1);
export const WeekHead = ({ first, long, class: c }) => html`<div class=${cx('cv-wh', c)} aria-hidden="true">${weekHead(first).map((w) => html`<span key=${w} class=${cx(w > 5 && 'is-we')}>${long ? '週' : ''}${WEEK_ZH[w]}</span>`)}</div>`;
export const monthOf = (d) => d.slice(0, 7);
export const shiftMonth = (m, n) => addMonths(m + '-01', n).slice(0, 7);
/** 換到別的月份時落在哪天：那個月有今天就今天，不然一號 */
export const landing = (m) => (monthOf(today()) === m ? today() : m + '-01');

/** 把焦點移到剛選的那一天。換月時新的那一頁晚一點才出來，所以等到它標成「選到的」 */
export function focusDay(root, date, tries = 20) {
  const at = `[data-date="${date}"].is-on`;
  requestAnimationFrame(() => { const el = root?.querySelector('.is-cur ' + at) || root?.querySelector(at); if (el) el.focus(); else if (tries) focusDay(root, date, tries - 1); });
}

// 這天有什麼顏色的事，最多四個點
export function Dots({ list }) {
  const colors = new Map(); for (const i of list) { const k = i.own || i.cls; if (i.type !== 'habit' && !colors.has(k)) colors.set(k, i); }
  return html`<i class="cv-dots">${[...colors.values()].slice(0, 4).map((i) => html`<u key=${i.key} class=${cx(i.cls, i.done && 'is-done')} style=${i.own ? { '--own': i.own } : undefined} />`)}</i>`;
}
function walk(e, date, onPick) {
  const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!n) return; e.preventDefault(); e.stopPropagation();
  const d = addDays(date, n), root = e.currentTarget.closest('.cv-pm, .cv-mini'); onPick(d); focusDay(root, d);
}
/** 一格一格的日期。big：手機上面那個，有農曆和點 */
export function Days({ ctx, days, month, date, big, onPick }) {
  const list = ctx.items(days[0], days.at(-1)), map = useMemo(() => byDay(list, days), [list, days[0]]), t = today();
  const day = (d) => {
    const has = map.get(d), n = has.filter((i) => i.type !== 'habit').length, on = d === date;
    const tone = cx(month && monthOf(d) !== month && 'is-off', d === t && 'is-today', on && 'is-on', weekday(d) > 5 && 'is-we', big && dayNote(d)?.kind === 'red' && 'is-red');
    return html`<button type="button" key=${d} data-date=${d} class=${tone} aria-label=${`${fmtDate(d)}${n ? `，${n} 件` : ''}`} aria-pressed=${on} tabindex=${on ? 0 : -1} onKeyDown=${(e) => walk(e, d, onPick)} onClick=${() => onPick(d)}>
      <b>${+d.slice(8)}</b>${big && html`<${DayNote} date=${d} brief />`}<${Dots} list=${has} /></button>`;
  };
  return html`<div class=${cx('cv-days', big && 'is-big')} data-cal role="grid">${days.map(day)}</div>`;
}
/** 旁邊面板的小月曆：自己翻月，點了才換日期 */
export function MiniMonth({ ctx }) {
  const [m, set] = useState(monthOf(ctx.date)), seen = useRef(ctx.date);
  if (seen.current !== ctx.date) { seen.current = ctx.date; if (m !== monthOf(ctx.date)) set(monthOf(ctx.date)); }
  return html`<section class="cv-mini"><header><b>${+m.slice(0, 4)}年${+m.slice(5)}月</b>
      <${IconBtn} n="chevron-left" size="s" label="上個月" onClick=${() => set(shiftMonth(m, -1))} /><${IconBtn} n="chevron-right" size="s" label="下個月" onClick=${() => set(shiftMonth(m, 1))} /></header>
    <${WeekHead} first=${ctx.first} /><${Days} ctx=${ctx} days=${monthGrid(m + '-01', ctx.first)} month=${m} date=${ctx.date} onPick=${ctx.go} /></section>`;
}

/** 點標題跳月份 */
export function jumpMonth(anchor, date, onPick, { years } = {}) {
  return popover(anchor, ({ close }) => html`<${Jump} date=${date} years=${years} pick=${(m) => { close(); onPick(m); }} />`, { width: 300 }).done;
}
/** 十二個月，或十二年 */
function Jump({ date, pick, years }) {
  const [y, set] = useState(+date.slice(0, 4)), now = today(), from = Math.floor(y / 12) * 12, step = years ? 12 : 1, twelve = Array.from({ length: 12 }, (_, i) => i);
  const month = (i) => { const m = `${y}-${String(i + 1).padStart(2, '0')}`; return { v: m, l: `${i + 1}月`, on: m === monthOf(date), now: m === monthOf(now) }; };
  const year = (i) => ({ v: `${from + i}-01`, l: String(from + i), on: from + i === +date.slice(0, 4), now: from + i === +now.slice(0, 4) });
  return html`<div class="cv-jump"><header><${IconBtn} n="chevron-left" label=${years ? '前十二年' : '前一年'} onClick=${() => set(y - step)} /><b>${years ? `${from} – ${from + 11}` : `${y}年`}</b><${IconBtn} n="chevron-right" label=${years ? '後十二年' : '後一年'} onClick=${() => set(y + step)} /></header>
    <div>${twelve.map(years ? year : month).map((c) => html`<button type="button" key=${c.v} class=${cx(c.on && 'is-on', c.now && 'is-now')} data-auto=${c.on ? '' : undefined} onClick=${() => pick(c.v)}>${c.l}</button>`)}</div>
    <${Btn} kind="plain" size="s" onClick=${() => pick(monthOf(now))}>回到${years ? '今年' : '這個月'}</${Btn}></div>`;
}

/**
 * 手機上面的月曆。左右滑換月；往上推（或點中間那條）收成一週，往下拉展開。
 * only：固定只有一週（日檢視用）
 */
export function PhoneMonth({ ctx, only }) {
  const root = useRef(), box = useRef(), { date, first } = ctx, fold = only || settings.get('cal.fold', false), [peek, setPeek] = useState(false), g = useRef({}).current, month = monthOf(date), week = startOfWeek(date, first), asWeek = fold && !peek;
  const days = monthGrid(month + '-01', first), rows = days.length / 7, row = Math.floor(days.indexOf(date) / 7);
  const put = (f, anim) => { box.current?.classList.toggle('is-moving', !!anim); box.current?.style.setProperty('--fold', f); };
  const settle = (open) => { put(open ? 0 : 1, true); clearTimeout(g.t); g.t = setTimeout(() => { box.current?.classList.remove('is-moving'); settings.set('cal.fold', !open); setPeek(false); }, 230); };
  // 從一週往下拉時，要先把整個月放進來才拉得開
  const start = () => { clearTimeout(g.t); g.from = fold ? 1 : 0; if (fold) setPeek(true); }, step = () => (rows - 1) * parseFloat(getComputedStyle(box.current).getPropertyValue('--rh-px') || 52);
  const vertical = only ? null : { start, move: (dy) => put(Math.max(0, Math.min(1, g.from - dy / step()))), end: (dy, v) => settle(Math.abs(v) > 0.3 ? v > 0 : g.from - dy / step() < 0.5) };
  useLayoutEffect(() => { if (box.current) box.current.style.setProperty('--fold', fold ? 1 : 0); }, [fold]);
  useSwipe(root, asWeek ? week : month, { prev: asWeek ? addDays(week, -7) : shiftMonth(month, -1), next: asWeek ? addDays(week, 7) : shiftMonth(month, 1), go: (n) => ctx.go(asWeek ? addDays(date, 7 * n) : landing(shiftMonth(month, n))), vertical });
  const toggle = () => { start(); requestAnimationFrame(() => requestAnimationFrame(() => settle(fold))); };
  return html`<section class=${cx('cv-pm', only && 'is-only')} ref=${root}><${WeekHead} first=${first} /><div class="cv-pm-b" ref=${box} style=${{ '--rows': asWeek ? 1 : rows, '--row': asWeek ? 0 : Math.max(0, row) }}>
    ${asWeek ? html`<${Track} key="w" keys=${[addDays(week, -7), week, addDays(week, 7)]} render=${(w) => html`<${Days} big ctx=${ctx} days=${daysOf(w, addDays(w, 6))} date=${date} onPick=${ctx.go} />`} />` : html`<${Track} key="m" keys=${[shiftMonth(month, -1), month, shiftMonth(month, 1)]} render=${(m) => html`<${Days} big ctx=${ctx} days=${monthGrid(m + '-01', first)} month=${m} date=${date} onPick=${ctx.go} />`} />`}
  </div>${!only && html`<button type="button" class="cv-grab" aria-label=${fold ? '展開月曆' : '收起月曆'} aria-expanded=${!fold} onClick=${toggle}><i /></button>`}</section>`;
}
