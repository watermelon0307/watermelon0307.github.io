// 日程：日、三日、週、月、年、清單。寬的時候左邊有小月曆、行事曆圖層和還沒排時間的待辦。
// 網址：#/calendar、#/calendar/<日期>、#/calendar/<日期>/<日程 id 或 id@日期>（打開那一個）、?d=<日期>、?view=<哪種看法>
import { html, useState, useEffect, useLayoutEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, link } from '../../core/router.mjs';
import { today, addDays, addMonths, startOfWeek, startOfMonth, weekNumber, weekday, WEEK, daysOf, fmtRelDay, fmtDuration, fmtRange, diffDays, mins, hm } from '../../core/time.mjs';
import { occurrenceByKey, setTaskDone, nextOf, tasksOn, loadOn, gapsOn } from '../../core/agenda.mjs';
import { Page, Cols, Seg, Btn, IconBtn, Icon, Check, MonthCal, cx, menu, sheet, pickDate, toast, useDrag, usePress, justDragged, useLatest, inField, hasLayer, reduced } from '../../core/ui.mjs';
import { AddLine, TaskRow } from '../tasks/parts.mjs';
import { TimeGrid, ZOOM } from './grid.mjs';
import { MonthGrid, MonthSmall, YearGrid, calendarMarks } from './month.mjs';
import { Agenda, DayList } from './list.mjs';
import { openCard, openTaskCard, minOf, showTasks } from './item.mjs';
import { openQuick, nextSlot } from './quick.mjs';
import { loadDraft } from './draft-loader.mjs';
import { LayerList, importFile, exportICS, openSubscribe, refreshStale } from './layers.mjs';
import { openFree, openRearrange, openArrange, openBackplan, loose } from './sheets.mjs';
import { lunarOf, isFest, lunarText, festivals, solarTerm } from './lunar.mjs';
import { active, DAY } from '../../core/lang.mjs';
import { usePlace } from '../../ai/place.mjs';

const VIEWS = { day: [DAY, 'd'], days: ['三日', '3'], week: ['週', 'w'], month: ['月', 'm'], year: ['年', 'y'], list: ['清單', 'a'] }, SMALL = ['day', 'days', 'month', 'list'], WIDE = ['day', 'week', 'month', 'year', 'list'];
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s)), first = () => settings.get('week.first', 1);
const move = { day: (d, n) => addDays(d, n), days: (d, n) => addDays(d, 3 * n), week: (d, n) => addDays(d, 7 * n), month: (d, n) => addMonths(startOfMonth(d), n), year: (d, n) => addMonths(startOfMonth(d), 12 * n), list: (d, n) => addDays(d, 7 * n) };
const span = (v, d) => (v === 'day' ? [d] : v === 'days' ? daysOf(d, addDays(d, 2)) : daysOf(startOfWeek(d, first()), addDays(startOfWeek(d, first()), 6)));

export default function Calendar({ path, query }) {
  const pane = usePane(), narrow = pane.size === 'narrow', T = today(), date = isDate(path[0]) ? path[0] : isDate(query.d) ? query.d : T, eid = path[1], key = 'cal.view.' + (narrow ? 'narrow' : 'wide'), allow = narrow ? [...SMALL, 'year'] : WIDE, want = query.view || settings.get(key, narrow ? 'day' : 'week'), view = allow.includes(want) ? want : narrow ? 'day' : 'week', root = useRef(), [focus, setFocus] = useState(null);
  // 從指定檢視的連結進來，換日或翻頁保留看法，手動切換才套用新的偏好。
  const via = query.view === view ? { view } : undefined;
  const at = (d, o, keep = true) => pane.go(link('calendar', d === T ? [] : [d], keep ? via : undefined), o);
  const setView = (v, d = date) => { settings.set(key, v); at(d, { replace: true }, false); };
  const turn = (n) => at(move[view](date, n), { replace: true });
  const onDay = (d) => { settings.set(key, 'day'); at(d, undefined, false); };
  const open = (o, el) => openCard(el, o), onTask = (t, el) => openTaskCard(el, t), onNew = (slot, el, live) => openQuick(el, 'a' in slot || slot.allDay ? slot : nextSlot(slot.date), live), add = (el) => onNew({ date: view === 'month' || view === 'year' ? (date.slice(0, 7) === T.slice(0, 7) ? T : date) : span(view, date).includes(T) ? T : date }, el);
  // 只在日程畫面出現之後，利用瀏覽器的空檔準備本機解析器。省流量模式等到新增時再讀。
  useEffect(() => {
    const net = navigator.connection;
    if (net?.saveData || ['slow-2g', '2g'].includes(net?.effectiveType)) return;
    const warm = () => { loadDraft().catch(() => {}); };
    if (window.requestIdleCallback) {
      const id = requestIdleCallback(warm);
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 0);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { refreshStale(); }, []); usePlace({ title: '日程', ids: [] });
  // 從提醒、搜尋、連結來的：捲到那一個並打開它的卡片
  useEffect(() => {
    if (!eid) return; const o = occurrenceByKey(eid) || (store.peek(eid)?.recurrence && nextOf(store.peek(eid))); if (!o) { toast('找不到這個日程，可能已經刪掉了'); at(date, { replace: true }); return; }
    const d = o.allDay ? o.startAt : minOf(o.startAt).date; if (d !== date && !path[0]) { pane.go(link('calendar', [d, eid], via), { replace: true }); return; } if (!o.allDay) setFocus({ key: eid, min: minOf(o.startAt).min }); let live = true;
    const t = setTimeout(() => { if (!live) return; const el = root.current?.querySelector(`[data-key="${CSS.escape(o.key)}"]`); openCard(el || null, o, { onClose: () => live && at(date, { replace: true }) }); }, 260); return () => { live = false; clearTimeout(t); };
  }, [eid]);
  useKeys({ turn, setView, at, narrow, add: () => add(root.current?.querySelector('.ca-add') || null), T });
  const flip = useFlip(root, turn, view === 'list'); useSlide(root, date, view);
  const layers = () => sheet(() => html`<div class="ca-side is-sheet"><${LayerList} /><${Tray} date=${date} onTask=${onTask} /></div>`, { title: '行事曆', bare: false });
  const more = () => [narrow && { label: '行事曆和待排的事', icon: 'sliders-horizontal', run: layers }, narrow && view !== 'year' && { label: '看一整年', icon: 'calendar-dots', run: () => setView('year') }, { label: '找空檔', icon: 'magnifying-glass', run: () => openFree() }, { label: '有空的時間貼給別人', icon: 'copy', run: () => openFree('share') }, { label: '把待辦排進空檔', icon: 'magic-wand', run: openArrange }, { label: '從截止日往回排', icon: 'flag', run: () => openBackplan() }, { label: '今天來不及了，重排', icon: 'refresh-cw', run: openRearrange }, '-',
    ['day', 'days', 'week'].includes(view) && { label: '格子大小', icon: 'unfold-vertical', sub: ZOOM.map(([v, label]) => ({ label, checked: settings.get('cal.zoom', 'm') === v, run: () => settings.set('cal.zoom', v) })) }, { label: '訂閱行事曆', icon: 'rss', run: () => openSubscribe() }, { label: '匯入課表', icon: 'calendar', run: async () => (await import('./timetable.mjs')).openTimetable() }, { label: '從其他日曆帶入', icon: 'calendar', run: async () => (await import('./remote.mjs')).remoteCalendar() }, { label: '匯入檔案', icon: 'import', run: () => importFile() }, { label: '匯出', icon: 'download-simple', run: () => exportICS() }, '-', { label: '日程與提醒設定', icon: 'gear-six', run: () => pane.go('#/settings/calendar') }].filter(Boolean);
  const y = date.slice(0, 4), m = +date.slice(5, 7), days = ['day', 'days', 'week'].includes(view) ? span(view, date) : null, here = days ? days.includes(T) : view === 'month' ? date.slice(0, 7) === T.slice(0, 7) : view === 'year' ? y === T.slice(0, 4) : date === T, z = days?.at(-1), big = view === 'year' ? `${y} 年` : view === 'day' && !narrow ? `${m} 月 ${+date.slice(8)} 日` : z && z.slice(0, 7) !== days[0].slice(0, 7) ? `${+days[0].slice(5, 7)}${narrow ? '–' : ' – '}${+z.slice(5, 7)} 月` : `${m} 月`;
  const side = view === 'day' ? [`星期${WEEK[weekday(date) % 7]}`, settings.get('cal.lunar', !active) && lunarText(date), ...festivals(date).slice(0, 1), solarTerm(date)].filter(Boolean).join('・') : view === 'year' ? '' : [(pane.size !== 'mid' || y !== T.slice(0, 4)) && y, view === 'week' && `第 ${weekNumber(days[0])} 週`].filter(Boolean).join('　');
  const jump = async (e) => { const d = await pickDate(e.currentTarget, date, { clear: false }); if (d) at(d); }, title = html`<h1 class="ca-t"><button type="button" onClick=${jump} aria-label=${`${y} 年 ${m} 月，選別的日期`}>${big}<${Icon} n="caret-down" /></button></h1>`;
  const seg = html`<${Seg} class="ca-seg" size=${narrow ? undefined : 's'} block=${narrow} label="看法" value=${view} onChange=${(v) => setView(v)} options=${(narrow ? SMALL : WIDE).map((v) => ({ v, label: VIEWS[v][0] }))} />`;
  const actions = narrow ? html`${!here && html`<${Btn} size="s" onClick=${() => at(T)}>今天</${Btn}>`}<${IconBtn} n="plus" label="新增日程" class="ca-add" onClick=${(e) => add(e.currentTarget)} />` : html`<div class="ca-nav"><${IconBtn} n="caret-left" label="往前" onClick=${() => turn(-1)} /><${Btn} size="s" kind="plain" disabled=${here} onClick=${() => at(T)}>今天</${Btn}><${IconBtn} n="caret-right" label="往後" onClick=${() => turn(1)} /></div>${seg}<${Btn} kind="primary" size="s" icon="plus" class="ca-add" onClick=${(e) => add(e.currentTarget)}>新增</${Btn}>`;
  const ev = { onOpen: open, onTask, onNew, onDay }, facing = view === 'day' && pane.width > 820 && showTasks();
  const body = view === 'month' ? (narrow ? html`<div class="ca-pm cz-scroll"><${MonthSmall} month=${date} value=${date} onPick=${(d) => at(d, { replace: true })} /><section><h2><button type="button" onClick=${() => onDay(date)}>${fmtRelDay(date)}<small>${/週/.test(fmtRelDay(date)) ? `${m}/${+date.slice(8)}` : `${m}/${+date.slice(8)} 週${WEEK[weekday(date) % 7]}`}</small></button></h2><${DayList} date=${date} ...${ev} /></section></div>` : html`<${MonthGrid} month=${date} ...${ev} />`) : view === 'year' ? html`<div class="ca-ys cz-scroll"><${YearGrid} year=${+y} tap=${narrow} onDay=${onDay} onMonth=${(d) => setView('month', d.slice(0, 7) === T.slice(0, 7) ? T : d)} /></div>` : view === 'list' ? html`<div class="ca-ls cz-scroll"><${Agenda} key=${date} from=${date} ...${ev} /></div>` : facing ? html`<div class="ca-two-up"><${TimeGrid} days=${days} focus=${focus} head=${false} due=${false} ...${ev} /><${DaySide} date=${date} onTask=${onTask} /></div>` : html`${narrow && view === 'day' && html`<${WeekStrip} date=${date} onPick=${(d) => at(d, { replace: true })} />`}<${TimeGrid} days=${days} focus=${focus} head=${!(narrow && view === 'day')} ...${ev} />`;
  const rail = html`<div class="ca-side"><${MonthCal} key=${date.slice(0, 7)} value=${date} range=${view === 'week' ? [days[0], z] : undefined} markDays=${calendarMarks} onPick=${(d) => at(d, { replace: true })} /><${LayerList} />${!facing && html`<${Tray} date=${date} onTask=${onTask} drag />`}</div>`;
  return html`<${Cols} id="cal" class="ca-cols" rail=${rail} railIcon="sliders-horizontal" railSheet=${layers}>${() => html`<${Page} class=${cx('ca', 'is-' + view)} wide flush title=${title} note=${side} actions=${actions} more=${more} tabs=${narrow && seg}><div class="ca-main" ref=${root} ...${flip}>${body}</div></${Page}>`}</${Cols}>`;
}

// 手機的日檢視：上面一排是這一週，左右滑整頁換天
function WeekStrip({ date, onPick }) {
  const l = span('week', date), T = today(), n = calendarMarks(l[0],l[6]);
  return html`<div class="ca-ws" role="tablist" aria-label="這一週">${l.map((d) => html`<button type="button" role="tab" key=${d} aria-selected=${d === date} class=${cx(d === date && 'is-on', d === T && 'is-today')} onClick=${() => onPick(d)}><small>${WEEK[weekday(d) % 7]}</small><b>${+d.slice(8)}</b><i class=${n.get(d) ? 'has' : ''} /><em class=${isFest(d) ? 'is-fest' : ''}>${lunarOf(d)}</em></button>`)}</div>`;
}

// 寬螢幕的日檢視：右邊是這一天要做的事和還空著的時間，像手帳攤開的另一頁
function DaySide({ date, onTask }) {
  const T = today(), x = tasksOn(date), list = [...(date === T ? x.late : []), ...x.due, ...x.plan, ...(date === T ? x.doing : [])], load = loadOn(date)[0], gaps = date >= T ? gapsOn(date, { min: 45 }) : [], [adding, setAdding] = useState(0);
  return html`<aside class="ca-ds cz-scroll"><section><header><h3>要做的事</h3>${list.length > 0 && html`<small>${list.length}</small>`}</header><${AddLine} key=${date + adding} small defaults=${{ due: date }} placeholder="加一件事" onAdded=${() => setAdding((n) => n + 1)} /><div class="ts-l">${[...list, ...x.done].map((t) => html`<${Paper} key=${t.id} t=${t} hide=${t.due === date || !t.due ? ['date'] : []} onTask=${onTask} />`)}</div>${!list.length && !x.done.length && html`<p class="cz-dim">這天沒有要做的事</p>`}</section>
    ${gaps.length > 0 && html`<section><header><h3>還空著的時間</h3><small>${fmtDuration(load?.freeMinutes || gaps.reduce((s, g) => s + g.minutes, 0))}</small></header><ul>${gaps.slice(0, 6).map((g) => html`<li key=${g.startAt}><b>${fmtRange(g.startAt, g.endAt)}</b><span>${fmtDuration(g.minutes)}</span></li>`)}</ul></section>`}</aside>`;
}

function Paper({ t, hide, onTask }) { const r = useRef(); useDrag(r, () => ({ type: 'object', ids: [t.id], title: titleOf(t), icon: 'check-circle' }), { skip: '.cz-ck,button' }); return html`<div ref=${r}><${TaskRow} t=${t} hide=${hide} drag=${false} onOpen=${() => !justDragged() && onTask(t, r.current)} /></div>`; }

// ── 還沒排時間的待辦：拖到格子上就排好了；不拖的話點開也能找空檔 ──
function Tray({ drag, onTask }) {
  if (!showTasks()) return null;
  const T = today(), all = loose(), list = all.filter((t) => t.status === 'doing' || (t.due && t.due <= addDays(T, 3)) || t.priority === 'critical' || t.priority === 'high'), l = list.length ? list : all, min = l.reduce((s, t) => s + (t.estimate || 0), 0);
  if (!all.length) return null;
  return html`<section class="ca-tray"><header><h4>還沒排時間</h4><small>${min ? fmtDuration(min) : l.length}</small></header><div>${l.slice(0, drag ? 7 : 12).map((t) => html`<${Loose} key=${t.id} t=${t} drag=${drag} onTask=${onTask} />`)}</div><${Btn} size="s" kind="plain" icon="magic-wand" onClick=${openArrange}>幫我排進空檔</${Btn}></section>`;
}
function Loose({ t, drag, onTask }) {
  const r = useRef(), T = today(), p = usePress((at) => menu(at, [{ label: '排到現在', icon: 'clock', run: () => { const m = Math.ceil(mins(hm()) / 15) * 15; import('./item.mjs').then((x) => store.update(t.id, { plannedAt: x.atMin(T, m) }, { label: '排進日曆' })); } }, { label: '完成了', icon: 'check-circle', run: () => setTaskDone(t.id, true) }], { title: titleOf(t) }), (e) => { if (!justDragged() && !e.target.closest('.cz-ck')) onTask(t, r.current); });
  useDrag(r, () => ({ type: 'object', ids: [t.id], title: titleOf(t), icon: 'check-circle' }), { disabled: !drag, skip: '.cz-ck' });
  return html`<div ref=${r} class="ca-lo" role="button" tabindex="0" ...${p}><${Check} size="s" label=${titleOf(t)} onChange=${() => { setTaskDone(t.id, true); toast(`完成「${titleOf(t)}」`, { scene: 'done', undo: true, icon: 'check-circle' }); }} /><span>${titleOf(t)}</span>${t.due ? html`<small class=${t.due < T ? 'is-late' : ''}>${t.due < T ? `過期 ${diffDays(t.due, T)} 天` : diffDays(T, t.due) > 6 ? `${+t.due.slice(5, 7)}/${+t.due.slice(8)}` : fmtRelDay(t.due)}</small>` : t.estimate ? html`<small>${fmtDuration(t.estimate)}</small>` : null}</div>`;
}

// 左右滑換一頁（只有觸控）；上下捲、按住拖日程都不受影響
function useFlip(ref, turn, off) {
  const s = useRef(null), t = useLatest(turn);
  return off ? {} : { onTouchStart: (e) => { s.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() } : null; }, onTouchMove: (e) => { if (document.querySelector('.is-moving, .cz-drag')) s.current = null; else if (s.current && Math.abs(e.touches[0].clientY - s.current.y) > 30 && Math.abs(e.touches[0].clientX - s.current.x) < 30) s.current = null; }, onTouchEnd: (e) => { const a = s.current; s.current = null; if (!a || hasLayer() || justDragged()) return; const c = e.changedTouches[0], x = c.clientX - a.x, y = c.clientY - a.y; if (Math.abs(x) > 56 && Math.abs(x) > Math.abs(y) * 1.6 && Date.now() - a.at < 600) t.current(x < 0 ? 1 : -1); } };
}
// 換到前後一頁時往那邊滑一小段，才知道自己往哪邊走
function useSlide(ref, date, view) {
  const last = useRef([date, view]);
  useLayoutEffect(() => { const [d, v] = last.current; last.current = [date, view]; if (reduced.peek() || v !== view || d === date || !ref.current) return; const el = ref.current.querySelector('.ca-body, .ca-m-b, .ca-ms-g, .ca-y') || ref.current, x = date > d ? 18 : -18; if (view === 'month' && d.slice(0, 7) === date.slice(0, 7)) return; if (view === 'week' && span('week', d)[0] === span('week', date)[0]) return; el.animate?.([{ transform: `translateX(${x}px)`, opacity: 0.35 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.2,.7,.2,1)' }); }, [date, view]);
}
// 鍵盤：← → 前後、t 今天、d w m y a 換看法、n 新增
function useKeys(o) {
  const r = useLatest(o);
  useEffect(() => { const h = (e) => { if (e.ctrlKey || e.metaKey || e.altKey || inField(e.target) || hasLayer()) return; const { turn, setView, at, narrow, add, T } = r.current, k = e.key.toLowerCase(), v = Object.entries(VIEWS).find(([id, x]) => x[1] === k && (narrow ? [...SMALL, 'year'] : WIDE).includes(id)); if (k === 'arrowleft') turn(-1); else if (k === 'arrowright') turn(1); else if (k === 't') at(T); else if (k === 'n') add(); else if (v) setView(v[0]); else return; e.preventDefault(); }; addEventListener('keydown', h); return () => removeEventListener('keydown', h); }, []);
}
