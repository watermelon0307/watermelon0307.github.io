// 日曆各種畫面共用的零件：一條日程、日期旁的小字、點開、選單、搬移、那一天的清單、還沒排的待辦。
import { html, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { go } from '../../../core/router.mjs';
import { calTz, setTaskDone, isTaskOpen, byUrgency, scheduleOpts, workHours } from '../../../core/agenda.mjs';
import { today, addDays, minsToTime, mins, fmtDuration, fmtRelDay, nowISO, weekday, WEEK, toDate, diffDays } from '../../../core/time.mjs';
import { Icon, IconBtn, Btn, menu, popover, toast, openObject, useDrag, useNow, pickDate, pickTime, justDragged, cx } from '../../../core/ui.mjs';
import { zonedToISO, isoToZoned } from '../../../cal/tz.mjs';
import { openEvent, moveEvent, eventMenu } from '../open.mjs';
import { justSwiped } from '../drag.mjs';
import { dayNote, dayWords, habitsOn, habitDone } from '../layers.mjs';
import { measureOf, valueOn, targetOf, unitOf, setValue, tap } from '../../habits/logic.mjs';
import { pieceOn } from './lay.mjs';

// ---------- 時間的寫法 ----------
export const hhmm = (min) => (min >= 1440 ? '24:00' : minsToTime(min));
export const isoAt = (date, min, tz = calTz()) => (min >= 1440 ? zonedToISO(addDays(date, 1), minsToTime(min - 1440), tz) : zonedToISO(date, minsToTime(min), tz));
export const nowIn = (tz = calTz()) => { const z = isoToZoned(nowISO(), tz); return { date: z.date, min: mins(z.time) }; };
export const weekName = (d) => '週' + WEEK[toDate(d).getDay()];
export const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
export const dayTitle = (d) => `${d.slice(0, 4) === today().slice(0, 4) ? '' : +d.slice(0, 4) + '年'}${+d.slice(5, 7)}月${+d.slice(8)}日`;
export const relDay = (d) => { const n = diffDays(today(), d); return n === 0 ? '今天' : n === 1 ? '明天' : n === -1 ? '昨天' : n === 2 ? '後天' : ''; };
/** 把項目放進每一天 */
export function byDay(list, days) { const m = new Map(days.map((d) => [d, []])); for (const i of list) for (const d of days) if (d >= i.from && d <= i.to) m.get(d).push(i); return m; }

// ---------- 點開與選單 ----------
export function openItem(item, el) {
  if (justDragged() || justSwiped()) return;
  if (item.type === 'event' || item.type === 'block') openEvent(item.occ, el);
  else if (item.type === 'due') menu(el, dueMenu(item.task), { title: item.title });
  else if (item.type === 'stack') popover(el, ({ close }) => html`<div class="cv-stack"><h4>${item.title}</h4>${item.items.map((i) => html`<${Line} key=${i.key} item=${i} date=${i.from} onOpen=${(e) => { close(); setTimeout(() => openItem(i, e), 60); }} />`)}</div>`, { width: 320 });
  else if (item.type === 'birthday' || item.type === 'mark') openObject(item.person || item.mark);
  else go('#/habits');
}
const finish = (t) => { const on = isTaskOpen(t); setTaskDone(t.id, on); toast(on ? `完成「${titleOf(t)}」` : '改回還沒完成', { undo: true, icon: on ? 'circle-check' : 'undo-2' }); };
const dueMenu = (t) => [{ label: isTaskOpen(t) ? '做完了' : '還沒完成', icon: 'circle-check', run: () => finish(t) }, isTaskOpen(t) && { label: '排進時間', icon: 'calendar-plus', run: () => planMenu(t, null) }, { label: '改日期', icon: 'calendar-days', run: async () => { const k = t.due ? 'due' : 'start', d = await pickDate(null, t[k], { clear: false }); if (d) moveDays({ type: 'due', task: t }, diffDays(t[k], d)); } }, { label: '打開待辦', icon: 'arrow-up-right', run: () => openObject(t) }];
export function itemMenu(item, at) {
  const list = item.type === 'event' ? eventMenu(item.occ) : item.type === 'due' ? dueMenu(item.task) : item.type === 'block' ? [{ label: isTaskOpen(item.task) ? '做完了' : '還沒完成', icon: 'circle-check', run: () => finish(item.task) }, { label: '打開待辦', icon: 'arrow-up-right', run: () => openObject(item.task) }, { label: '從日曆拿掉', icon: 'calendar-x', run: () => { store.update(item.task.id, { plannedAt: null }, { label: '從日曆拿掉' }); toast('已從日曆拿掉，待辦還在', { undo: true }); } }] : null;
  if (list) menu(at, list, { title: item.title }); else openItem(item, at?.target || at);
}

// ---------- 搬移 ----------
export const canMove = (i) => !!i && !i.locked && ['event', 'block', 'due'].includes(i.type);
/** 移到別天，時刻不變 */
export async function moveDays(item, n) {
  if (!n) return null;
  if (item.type === 'due') { const t = item.task, k = t.due ? 'due' : 'start', day = addDays(t[k], n), r = store.update(t.id, { [k]: day }, { label: '改待辦的日期' }); toast(`「${titleOf(t)}」改到 ${fmtRelDay(day)}`, { undo: true, icon: 'calendar-check' }); return r; }
  const o = item.occ, tz = calTz(), shift = (iso) => { const z = isoToZoned(iso, tz); return zonedToISO(addDays(z.date, n), z.time, tz); };
  return o.allDay ? moveEvent(o, { startAt: addDays(o.startAt, n), endAt: addDays(o.endAt, n), allDay: true }) : moveEvent(o, { startAt: shift(o.startAt), endAt: shift(o.endAt), allDay: false });
}
export const moveSpan = (item, { from, s, to, e }) => moveEvent(item.occ, { startAt: isoAt(from, s), endAt: isoAt(to, e), allDay: false });
export const moveAllDay = (item, from, to = from) => moveEvent(item.occ, { startAt: from, endAt: to, allDay: true });
/** 待辦排進某個時間 */
export function planTask(t, date, min) { const next = store.update(t.id, { plannedAt: isoAt(date, min), estimate: t.estimate || 30 }, { label: `把「${titleOf(t)}」排進日曆` }); toast(`「${titleOf(t)}」排在 ${relDay(date) || md(date)} ${hhmm(min)}`, { undo: true, icon: 'calendar-check' }); return next; }
/** 不用拖的作法：直接給幾個空的時間 */
export async function planMenu(t, el) {
  const [{ freeSlots }, { busyList }] = await Promise.all([import('../../../cal/index.mjs'), import('../plan/check.mjs')]), from = today(), to = addDays(from, 6), min = t.estimate || 30, tz = calTz();
  const slots = freeSlots(busyList(from, to), scheduleOpts({ now: nowISO(), from, to, durationMin: min, limit: 4 })).map((s) => isoToZoned(s.startAt, tz));
  const pick = async () => { const d = await pickDate(el, t.due || today(), { clear: false }); if (!d) return; const at = await pickTime(el, '09:00', { clear: false }); if (at) planTask(t, d, mins(at)); };
  menu(el, [...slots.map((z) => ({ label: `${relDay(z.date) || `${md(z.date)} ${weekName(z.date)}`} ${z.time}`, icon: 'clock', run: () => planTask(t, z.date, mins(z.time)) })), slots.length > 0 && '-', { label: '自己選時間', icon: 'calendar-days', run: pick }], { title: `排進 ${fmtDuration(min)}` });
}
/** 拖到某一天、沒有說幾點：沒有期限的記成那天做；有期限的不能動到期限，所以排進那天第一個空檔 */
async function planDay(t, date) {
  if (!t.due) { store.update(t.id, { start: date }, { label: `「${titleOf(t)}」排在那天` }); toast(`「${titleOf(t)}」排在 ${relDay(date) || md(date)}`, { undo: true, icon: 'calendar-check' }); return; }
  const [{ freeSlots }, { busyList }] = await Promise.all([import('../../../cal/index.mjs'), import('../plan/check.mjs')]), slot = freeSlots(busyList(date, date), scheduleOpts({ now: nowISO(), from: date, to: date, durationMin: t.estimate || 30, limit: 1 }))[0], z = slot && isoToZoned(slot.startAt, calTz());
  planTask(t, date, z?.date === date ? mins(z.time) : date === today() ? Math.min(1380, Math.ceil(nowIn().min / 15) * 15) : mins(workHours().start));
}
/** 從別的地方拖進來的：待辦排進時間，其他的變成有關聯的日程 */
export function dropObjects(ctx, data, date, min) {
  const list = (data.ids || []).map((id) => store.peek(id)).filter(Boolean); let at = min;
  for (const o of list) {
    if (o.kind === 'task' && at != null) { planTask(o, date, at); at += o.estimate || 30; } else if (o.kind === 'task') planDay(o, date); else if (o.kind !== 'event') { ctx.add({ date, ...(at == null ? { allDay: true } : { start: hhmm(at) }), title: titleOf(o), links: [o.id] }); return; }
  }
}

// ---------- 一條 ----------
const Tick = ({ item }) => html`<button type="button" class=${cx('cv-tick', item.done && 'is-on')} data-nodrag role="checkbox" aria-checked=${!!item.done} aria-label=${`完成「${item.title}」`} onClick=${(e) => { e.stopPropagation(); finish(item.task); }}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.4 8.4l2.4 2.4 4.8-5.2" /></svg></button>`;
export { Tick };
export const isTask = (i) => i.type === 'due' || i.type === 'block';
export const sayItem = (i) => [i.title, i.wide ? (i.from === i.to ? '整天' : `${md(i.from)} 到 ${md(i.to)}`) : i.s != null ? hhmm(i.s) + (i.e != null ? ` 到 ${hhmm(i.e)}` : '') : '', i.place, i.done && '已完成'].filter(Boolean).join('，');
export const toneClass = (i) => cx(i.cls, i.done && 'is-done', i.tentative && 'is-maybe', isTask(i) && 'is-task', i.late && 'is-late');
/** 點、右鍵、鍵盤都一樣的那一組屬性 */
export const press = (item, open = openItem) => ({
  role: 'button', tabindex: 0, 'data-key': item.key, 'aria-label': sayItem(item), style: item.own ? { '--own': item.own } : undefined,
  onClick: (e) => { e.stopPropagation(); open(item, e.currentTarget); }, onContextMenu: (e) => { e.preventDefault(); e.stopPropagation(); if (!justDragged() && !document.body.classList.contains('is-dragging') && !touching) itemMenu(item, e); },
  onKeyDown: (e) => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(item, e.currentTarget); } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); itemMenu(item, e.currentTarget); } }
});
// 手指長按時瀏覽器也會丟右鍵事件，那時選單由拖曳那邊開
let touching = false;
if (typeof addEventListener === 'function') addEventListener('pointerdown', (e) => { touching = e.pointerType !== 'mouse'; }, true);
export const byTouch = () => touching;

/** 月曆格子裡的一行：整天是長條，有時刻的是淡底加左邊色線，待辦前面有勾選圈 */
export function Chip({ item, left, right, time, note, style, class: c }) {
  const p = press(item);
  return html`<div ...${p} class=${cx('cv-chip', toneClass(item), item.wide && 'is-wide', left && 'has-left', right && 'has-right', canMove(item) && 'can-move', c)} style=${{ ...p.style, ...style }}>${isTask(item) ? html`<${Tick} item=${item} />` : item.icon && html`<${Icon} n=${item.icon} />`}${time && item.s != null && !isTask(item) && html`<time>${hhmm(item.s)}</time>`}<span>${item.title}</span>${note && item.note && html`<small>${item.note}</small>`}${canMove(item) && item.wide && html`${!left && html`<i data-edge="start" />`}${!right && html`<i data-edge="end" />`}`}</div>`;
}
/** 日期旁的農曆、節日 */
const BRIEF = { 和平紀念日: '二二八', 白色情人節: '白情人' };                      // 手機的一格只放得下四個字
export function DayNote({ date, brief }) { const n = dayNote(date); return n && html`<small class=${cx('cv-note', 'k-' + n.kind)}>${(brief && BRIEF[n.text]) || n.text}</small>`; }

// ---------- 那一天的清單 ----------
/** 左邊的時間：[開始, 結束]。只有期限的待辦和習慣沒有時段 */
function whenOf(item, date) {
  const p = item.type === 'due' || item.type === 'habit' || item.s == null ? null : pieceOn(item, date);
  return p ? [p.head ? hhmm(p.s) : '昨天起', hhmm(p.tail ? p.e : item.e)] : ['', ''];
}
function dueWords({ task, late, s, from }) {
  const day = from === today() ? '今天' : '這天';
  return !task.due ? `打算${day}做` : late ? `${fmtRelDay(task.due)}到期` : s != null ? `${hhmm(s)} 前` : `${day}到期`;
}
/** 名稱下面那行小字 */
function subOf(item, date) {
  const people = isTask(item) ? [] : item.occ?.event.participants || [], next = !item.wide && item.to > item.from && date === item.from;
  return [next && '到隔天', item.place, people.map((x) => x.name).join('、'), item.type === 'due' && dueWords(item), item.note, item.tentative && '還沒確定', item.started && '進行中'].filter(Boolean).join('・');
}
/** 整天、跨日的是一條色塊 */
function WideLine({ item, p }) {
  const span = item.from === item.to ? item.note || '整天' : `${md(item.from)} – ${md(item.to)}`;
  return html`<div ...${p} class=${cx('cv-bar', toneClass(item))}>${item.icon && html`<${Icon} n=${item.icon} />`}<b>${item.title}</b><small>${span}</small></div>`;
}
/** 一列：左邊時間、中間色線（待辦是勾選圈）、右邊名稱。前兩欄固定寬，日程和待辦的名稱才對得齊 */
export function Line({ item, date, onOpen }) {
  const p = press(item, onOpen ? (_, el) => onOpen(el) : openItem); if (item.wide) return html`<${WideLine} item=${item} p=${p} />`;
  const [from, till] = whenOf(item, date), sub = subOf(item, date), ev = item.occ?.event;
  const mark = isTask(item) ? html`<${Tick} item=${item} />` : item.type === 'habit' ? html`<${Icon} n=${item.icon} />` : html`<i />`;
  return html`<div ...${p} class=${cx('cv-line', toneClass(item), !from && 'no-time')}>
    ${from && html`<time>${from}<small>${till}</small></time>`}${mark}<span><b>${item.title}</b>${sub && html`<small>${sub}</small>`}</span>
    ${item.done && !isTask(item) && html`<${Icon} n="circle-check" title="已完成" />`}${ev?.recurrence && html`<${Icon} n="repeat" title="重複" />`}${ev?.locked && html`<${Icon} n="lock" title="鎖住了" />`}</div>`;
}
const NowMark = () => html`<div class="cv-now-l" aria-label="現在"><time>${hhmm(nowIn().min)}</time></div>`;
/** 選到那天有什麼。short：不寫標題（上面已經有日期） */
export function DayList({ ctx, date, short }) {
  useNow(60000); const list = ctx.items(date, date), bars = list.filter((i) => i.wide), timed = list.filter((i) => !i.wide && ['event', 'block', 'stack'].includes(i.type)).sort((a, b) => (a.from < date ? 0 : a.s) - (b.from < date ? 0 : b.s)), dues = list.filter((i) => i.type === 'due'), now = date === today() ? nowIn().min : null;
  const at = now == null ? -1 : timed.findIndex((i) => i.from === date && i.s > now), mark = now != null && timed.length > 0, words = dayWords(date), habits = settings.get('cal.showHabits', false) && date <= today() ? habitsOn(date) : [];
  return html`<div class="cv-dl">${!short && html`<header><h2>${dayTitle(date)}<small>${weekName(date)}</small></h2>${relDay(date) && html`<em>${relDay(date)}</em>`}${words && html`<p>${words}</p>`}</header>`}
    ${short && words && html`<p class="cv-dl-w">${words}</p>`}
    ${bars.length > 0 && html`<div class="cv-bars">${bars.map((i) => html`<${Line} key=${i.key} item=${i} date=${date} />`)}</div>`}
    ${timed.map((i, k) => html`${mark && k === at && html`<${NowMark} key="now" />`}<${Line} key=${i.key} item=${i} date=${date} />`)}${mark && at < 0 && html`<${NowMark} key="now" />`}
    ${dues.length > 0 && html`<h3>待辦</h3>${dues.map((i) => html`<${Line} key=${i.key} item=${i} date=${date} />`)}`}
    ${habits.length > 0 && html`<h3>習慣</h3><div class="cv-hb">${habits.map((h) => html`<button type="button" key=${h.id} class=${cx(habitDone(h, date) && 'is-on')} aria-pressed=${habitDone(h, date)} onClick=${() => logHabit(h, date)}><${Icon} n=${h.icon || 'sprout'} /><span>${titleOf(h)}</span>${measureOf(h) !== 'check' && html`<small>${valueOn(h, date)}/${targetOf(h)} ${unitOf(h)}</small>`}</button>`)}</div>`}
    ${!list.length && html`<p class="cv-none">${date < today() ? '這天沒有紀錄。' : '這天還沒有安排。'}</p>`}
    ${ctx.canAdd && html`<button type="button" class="cv-add" onClick=${(e) => ctx.add({ date }, e.currentTarget)}><${Icon} n="plus" />加日程</button>`}</div>`;
}
const logHabit = (h, date) => (measureOf(h) === 'time' ? setValue(h.id, date, habitDone(h, date) ? 0 : targetOf(h)) : tap(h, date));   // 時間型的點一下就算做完

// ---------- 還沒排的待辦 ----------
// 已經說好哪一天做的（沒有期限、只有 start）就不算還沒排
export function unplanned() { const t = today(), tz = calTz(); return store.all('task', { archived: false }).filter((x) => isTaskOpen(x) && !x.repeat && (!x.plannedAt || isoToZoned(x.plannedAt, tz)?.date < t) && !(!x.due && x.start >= t)).slice().sort(byUrgency); }
function Loose({ t }) {
  const ref = useRef(); useDrag(ref, () => ({ type: 'object', ids: [t.id], title: titleOf(t), icon: 'list-checks' }));
  const sub = [t.due && `${fmtRelDay(t.due)}到期`, t.estimate && fmtDuration(t.estimate), t.plannedAt && '上次沒做完'].filter(Boolean).join('・');
  return html`<div class="cv-loose" ref=${ref}><${Tick} item=${{ task: t, title: titleOf(t) }} /><button type="button" class="cv-loose-t" onClick=${() => !justDragged() && openObject(t)}><b>${titleOf(t)}</b>${sub && html`<small class=${cx(t.due && t.due < today() && 'is-late')}>${sub}</small>`}</button><${IconBtn} n="calendar-plus" size="s" label=${`把「${titleOf(t)}」排進時間`} onClick=${(e) => planMenu(t, e.currentTarget)} /></div>`;
}
/** bare：放在小視窗裡，標題寫在視窗上，也沒有日曆可以拖。day：旁邊是一格一天的月曆 */
export function Backlog({ max = 30, bare, day }) {
  const all = unplanned(); return html`<section class="cv-bk">${!bare && html`<header><h3>還沒排的待辦</h3>${all.length > 0 && html`<small>${all.length}</small>`}</header>`}${all.length ? html`<p class="cv-hint">${bare ? '點右邊的日曆，選要排在什麼時候。' : day ? '拖到某一天，就排在那天。' : '拖到日曆上，就排進那個時間。'}</p>${all.slice(0, max).map((t) => html`<${Loose} key=${t.id} t=${t} />`)}${all.length > max && html`<${Btn} size="s" kind="plain" iconEnd="chevron-right" onClick=${() => go('#/tasks')}>看全部 ${all.length} 件</${Btn}>`}` : html`<p class="cv-none">都排好了。</p>`}</section>`;
}
export const isOffDay = (d) => weekday(d) > 5;
