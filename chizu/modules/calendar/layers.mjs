// 日曆上疊哪些東西：行事曆、節日、農曆、待辦、習慣、生日。月、週、清單、列印都從 itemsIn() 拿同一份，看到的才會一樣。
//
// itemsIn(from, to) → [{ key, type, title, from, to, s, e, wide, cls, own, done, tentative, locked, occ, … }]
//   type：event 日程｜block 排進日曆的待辦｜due 待辦的期限｜birthday 生日｜mark 紀念日（倒數裡的日子）｜habit 習慣｜stack 疊在一起的一組（items）
//   cls 放在元素的 class（分類顏色 c-*，或 cv-own＋own 自己的顏色）
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { occurrences, taskBlocks, calTz } from '../../core/agenda.mjs';
import { today, addDays, mins, daysOf, diffMinutes } from '../../core/time.mjs';
import { Icon, IconBtn, Btn, Toggle, Check, Field, Seg, sheet, popover, menu, prompt, confirm, pickColor, toast, isPhone, cx } from '../../core/ui.mjs';
import { isoToZoned } from '../../cal/tz.mjs';
import { toLunar, fromLunar, festivals, solarTerm } from '../../cal/lunar.mjs';
import { dueOn, doneOn } from '../habits/logic.mjs';
import { nextDate } from '../countdown/days.mjs';
import { orderItems } from './views/lay.mjs';

// ---------- 開關 ----------
export const lunarOn = () => settings.get('cal.lunar', true);
export const festOn = () => settings.get('cal.festivals', settings.get('cal.lunar', true));
const flags = () => ({ tasks: settings.get('cal.showTasks', true), birthdays: settings.get('cal.showBirthdays', true), habits: settings.get('cal.showHabits', false), byCal: settings.get('cal.paint', 'category') === 'calendar' });

// ---------- 日期旁邊的小字 ----------
// 政府放假的節日用紅字，和牆上的月曆一樣
const RED = new Set(['元旦', '小年夜', '除夕', '春節', '和平紀念日', '兒童節', '清明節', '勞動節', '端午節', '中秋節', '教師節', '國慶日', '光復節']);
/** { text, kind:'red'|'fest'|'term'|'lunar', names } ；都關掉就是 null */
export function dayNote(date) {
  if (festOn()) { const names = festivals(date); if (names.length) return { text: names[0], kind: RED.has(names[0]) ? 'red' : 'fest', names }; const term = solarTerm(date); if (term) return { text: term, kind: 'term', names: [term] }; }
  if (!lunarOn()) return null; const l = toLunar(date); return l ? { text: l.day === 1 ? l.monthName : l.dayName, kind: 'lunar', names: [] } : null;
}
/** 詳細一點：冬月十五・冬至 */
export function dayWords(date) { const l = lunarOn() && toLunar(date), names = festOn() ? [...festivals(date), solarTerm(date)].filter((x, i, a) => x && a.indexOf(x) === i) : []; return [l && l.monthName + l.dayName, ...names].filter(Boolean).join('・'); }

// ---------- 顏色 ----------
const calendarOf = (ev) => store.get(ev.calendarId || 'main');
/** 自己選的顏色最優先；別的行事曆來的、沒有分類的用那個行事曆的顏色；其他照分類 */
export function paintOf(ev, byCal = flags().byCal) {
  const cal = ev.color ? null : calendarOf(ev), own = ev.color || (cal?.color && (byCal || !ev.category || ev.category === 'other') ? cal.color : null);
  return own ? { cls: 'cv-own', own } : { cls: 'c-' + (ev.category || 'other'), own: null };
}

// ---------- 變成一格一格的項目 ----------
function eventItem(o, tz, byCal) {
  const ev = o.event, base = { key: o.key, type: 'event', occ: o, title: titleOf(ev), ...paintOf(ev, byCal), icon: ev.icon || null, rank: 0, done: ev.status === 'done', started: ev.status === 'started', tentative: ev.flexibility === 'tentative', locked: !!(ev.locked || ev.readonly || calendarOf(ev)?.readonly), place: ev.location || '' };
  if (o.allDay) return { ...base, from: o.startAt.slice(0, 10), to: o.endAt.slice(0, 10), s: null, e: null, wide: true, allDay: true };
  const a = isoToZoned(o.startAt, tz), b = isoToZoned(o.endAt, tz), midnight = b.time === '00:00' && b.date > a.date;
  return { ...base, from: a.date, to: midnight ? addDays(b.date, -1) : b.date, s: mins(a.time), e: midnight ? 1440 : mins(b.time), wide: diffMinutes(o.startAt, o.endAt) >= 1440 };
}
const blockItem = (o, tz) => ({ ...eventItem({ ...o, event: { ...o.event, location: '' } }, tz, false), occ: o, type: 'block', key: 'b' + o.key, cls: 'c-' + (o.event.category || 'other'), own: null, task: o.event, locked: false, tentative: false });

// 有期限的看期限；只說「那天要做」的看那天。已經排進同一天的時間，就不重複列
function dueItems(tasks, from, to, tz) {
  const out = [];
  for (const t of tasks) {
    if (t.status === 'cancelled') continue; const day = t.due || t.start; if (!day || day < from || day > to) continue;
    if (t.plannedAt && isoToZoned(t.plannedAt, tz)?.date === day) continue;
    out.push({ key: 'd' + t.id, type: 'due', task: t, title: titleOf(t), cls: 'c-' + (t.category || 'other'), own: null, rank: 2, from: day, to: day, s: t.due && t.dueTime ? mins(t.dueTime) : null, e: null, wide: false, done: t.status === 'done', late: !!t.due && t.status !== 'done' && t.due < today() });
  }
  return out;
}
const pad = (n) => String(n).padStart(2, '0');
/** 生日在某一年是哪天。只有月日的農曆生日照農曆的月日算；有完整日期的先換成農曆再算 */
export function birthdayIn(person, year) {
  const b = person.birthday, m = /^(?:(\d{4})-|--)?(\d{1,2})-(\d{1,2})$/.exec(typeof b === 'string' ? b : ''); if (!m) return null;
  const born = +m[1] > 1 ? +m[1] : null, mo = +m[2], d = +m[3];
  if (!person.birthdayLunar) { const last = new Date(year, mo, 0).getDate(); return { date: `${year}-${pad(mo)}-${pad(Math.min(d, last))}`, age: born ? year - born : null }; }
  const l = born ? toLunar(b) : { month: mo, day: d }; if (!l) return null;
  for (const y of [year, year - 1]) { const day = fromLunar({ year: y, month: l.month, day: l.day }) || fromLunar({ year: y, month: l.month, day: l.day - 1 }); if (day?.startsWith(String(year))) return { date: day, age: born ? y - (l.year || born) : null, lunar: true }; }
  return null;
}
function birthdayItems(people, from, to) {
  const out = [];
  for (const p of people) if (p.birthday) for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) {
    const b = birthdayIn(p, y); if (!b || b.date < from || b.date > to || b.age < 0) continue;
    out.push({ key: `p${p.id}@${b.date}`, type: 'birthday', person: p, title: `${titleOf(p)}生日`, note: [b.age > 0 && `${b.age} 歲`, b.lunar && '農曆'].filter(Boolean).join('・'), icon: 'cake', cls: 'c-fun', own: null, rank: 1, from: b.date, to: b.date, s: null, e: null, wide: true, allDay: true, locked: true });
  }
  return out;
}
// 倒數裡的考試、週年。節日本來就會標；從日程、待辦、人物帶過去的，原本那一筆已經在日曆上，都不重複放
function markItems(list, from, to) {
  const out = [], copied = (c) => (c.links || []).some((l) => ['event', 'task', 'person'].includes(store.peek(l.to)?.kind));
  for (const c of list) {
    if (c.mode === 'since' || c.festival || !c.date || copied(c)) continue;
    for (let d = nextDate(c, from), last = ''; d >= from && d <= to && d > last; d = c.mode === 'yearly' ? nextDate(c, addDays(d, 1)) : '') { last = d; const n = c.mode === 'yearly' && !c.lunar ? +d.slice(0, 4) - +c.date.slice(0, 4) : 0; out.push({ key: `c${c.id}@${d}`, type: 'mark', mark: c, title: titleOf(c), note: n > 0 ? `${n} 週年` : '', icon: 'hourglass', cls: c.color ? 'cv-own' : 'c-fun', own: c.color || null, rank: 1, from: d, to: d, s: null, e: null, wide: true, allDay: true, locked: true }); }
  }
  return out;
}
export const habitsOn = dueOn, habitDone = doneOn;
function habitItems(from, to) {
  const end = to < today() ? to : today(); if (from > end) return [];
  return daysOf(from, end).map((d) => { const l = habitsOn(d), n = l.filter((h) => habitDone(h, d)).length; return l.length ? { key: 'h' + d, type: 'habit', title: `習慣 ${n}/${l.length}`, icon: 'sprout', cls: 'c-life', own: null, rank: 3, from: d, to: d, s: null, e: null, wide: false, done: n === l.length, locked: true } : null; }).filter(Boolean);
}
// 疊在一起的幾件小事，同一天收成一格
function stackUp(list) {
  const sets = new Map(), out = [];
  for (const i of list) {
    const st = i.type === 'event' && !i.wide && i.occ.event.stack; if (!st) { out.push(i); continue; }
    const k = `s${st.id}@${i.from}`; let g = sets.get(k); if (!g) { sets.set(k, g = { ...i, key: k, type: 'stack', title: st.title || i.title, icon: 'layers', items: [], locked: true, place: '' }); out.push(g); }
    g.items.push(i); if (i.s < g.s) g.s = i.s; if (i.to > g.to || (i.to === g.to && i.e > g.e)) { g.to = i.to; g.e = i.e; }
  }
  return out.map((g) => (g.type !== 'stack' ? g : g.items.length > 1 ? { ...g, note: `${g.items.length} 件`, done: g.items.every((x) => x.done) } : g.items[0]));
}

const cache = new Map();
export function itemsIn(from, to = from) {
  const tz = calTz(), on = flags(), tasks = on.tasks ? store.all('task', { archived: false }) : null, key = [from, to, tz, today(), JSON.stringify(on)].join('|');
  const deps = [occurrences(from, to), store.all('calendar'), tasks, on.tasks && taskBlocks(from, to), on.birthdays && store.all('person', { archived: false }), on.habits && store.all('habit', { archived: false }), on.birthdays && store.all('countdown', { archived: false })], hit = cache.get(key);
  if (hit && deps.every((d, i) => d === hit.deps[i])) return hit.list;
  const list = stackUp([...deps[0].map((o) => eventItem(o, tz, on.byCal)), ...(tasks ? [...deps[3].map((o) => blockItem(o, tz)), ...dueItems(tasks, from, to, tz)] : []), ...(on.birthdays ? [...birthdayItems(deps[4], from, to), ...markItems(deps[6], from, to)] : []), ...(on.habits ? habitItems(from, to) : [])]).filter((i) => i.to >= from && i.from <= to).sort(orderItems);
  if (cache.size > 80) cache.clear(); cache.set(key, { deps, list }); return list;
}

// ---------- 圖層面板 ----------
const MAIN = { id: 'main', title: '我的日程', color: null, hidden: false };
/** 「我的日程」平常沒有自己的物件，改了顏色或關掉才建立 */
export const calendars = () => { const l = store.all('calendar'), main = l.find((c) => c.id === 'main'); return [{ ...MAIN, ...main }, ...l.filter((c) => c.id !== 'main')]; };
function setCal(c, patch, label) { return store.peek(c.id) ? store.update(c.id, patch, { label }) : store.create('calendar', { id: c.id, title: c.title, ...patch }, { label }); }
const flip = (c) => setCal(c, { hidden: !c.hidden }, `${c.hidden ? '顯示' : '隱藏'}「${titleOf(c)}」`);
async function addCalendar() { const title = (await prompt({ title: '新的行事曆', placeholder: '例如：家裡、社團', ok: '建立', validate: (v) => (v.trim() ? '' : '先取個名稱') }))?.trim(); if (title) { const used = calendars().map((c) => c.color), color = ['#A9CBE0', '#B5CC95', '#F2B5BC', '#B8B0DF', '#D9B48F', '#FFD66B'].find((x) => !used.includes(x)) || '#A9CBE0'; store.create('calendar', { title, color }, { label: `新增行事曆「${title}」` }); } }
async function removeCalendar(c) {
  const list = store.where('event', (e) => e.calendarId === c.id);
  if (!(await confirm({ title: `刪除「${titleOf(c)}」？`, text: list.length ? `裡面的 ${list.length} 個日程會一起移到垃圾桶，30 天內可以放回來。` : '裡面沒有日程。', ok: '刪除', danger: true }))) return;
  if (settings.peek('cal.main', 'main') === c.id) settings.set('cal.main', 'main');
  store.remove([c.id, ...list.map((e) => e.id)], { label: `刪除行事曆「${titleOf(c)}」` }); toast('已移到垃圾桶', { undo: true, icon: 'trash-2' });
}
function calMenu(e, c) {
  const all = calendars(), at = e.currentTarget, only = all.every((x) => x.id === c.id || x.hidden) && !c.hidden;
  menu(at, [
    { label: only ? '全部顯示' : '只看這一個', icon: 'eye', run: () => store.tx(only ? '顯示全部行事曆' : `只看「${titleOf(c)}」`, () => all.forEach((x) => { const hidden = !only && x.id !== c.id; if (!!x.hidden !== hidden) setCal(x, { hidden }); })) },
    { label: '換顏色', icon: 'palette', run: async () => { const v = await pickColor(at, c.color); if (v !== undefined) setCal(c, { color: v }, '換行事曆的顏色'); } },
    { label: '改名', icon: 'pencil', run: async () => { const v = (await prompt({ title: '行事曆的名稱', value: titleOf(c) }))?.trim(); if (v) setCal(c, { title: v }, '改行事曆的名稱'); } },
    !c.readonly && { label: '新日程放這裡', icon: 'star', checked: settings.peek('cal.main', 'main') === c.id, run: () => settings.set('cal.main', c.id) },
    c.id !== 'main' && '-', c.id !== 'main' && { label: '刪除', icon: 'trash-2', danger: true, run: () => removeCalendar(c) }
  ], { title: titleOf(c) });
}
const CalRow = ({ c }) => html`<div class=${cx('cv-lay-r', c.hidden && 'is-off')} style=${{ '--own': c.color || undefined }}><${Check} on=${!c.hidden} label=${`顯示「${titleOf(c)}」`} onChange=${() => flip(c)} /><button type="button" class="cv-lay-n" onClick=${() => flip(c)}><b>${titleOf(c)}</b>${settings.get('cal.main', 'main') === c.id && calendars().length > 1 && html`<small>新日程放這裡</small>`}${c.readonly && html`<small>訂閱，只能看</small>`}</button><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(c)}」的選項`} onClick=${(e) => calMenu(e, c)} /></div>`;
const Extra = ({ k, first, icon, label }) => { const on = settings.get(k, first); return html`<label class="cv-lay-s"><${Icon} n=${icon} /><span>${label}</span><${Toggle} on=${on} label=${label} onChange=${(v) => settings.set(k, v)} /></label>`; };
function Layers() {
  const all = calendars(), mine = all.filter((c) => !c.feed && !c.readonly), feeds = all.filter((c) => c.feed || c.readonly);
  return html`<div class="cv-lay"><section><h4>行事曆</h4>${mine.map((c) => html`<${CalRow} key=${c.id} c=${c} />`)}<button type="button" class="cv-lay-add" onClick=${addCalendar}><${Icon} n="plus" />新增行事曆</button></section>
    <section><h4>訂閱</h4>${feeds.map((c) => html`<${CalRow} key=${c.id} c=${c} />`)}<button type="button" class="cv-lay-add" onClick=${() => import('./open.mjs').then((m) => m.openExtra('sync'))}><${Icon} n="rss" />${feeds.length ? '管理訂閱與同步' : '訂閱別的日曆'}</button></section>
    <section><h4>一起顯示</h4><${Extra} k="cal.showTasks" first=${true} icon="list-checks" label="待辦" /><${Extra} k="cal.showBirthdays" first=${true} icon="cake" label="生日與紀念日" /><${Extra} k="cal.showHabits" first=${false} icon="sprout" label="習慣" /><${Extra} k="cal.festivals" first=${settings.get('cal.lunar', true)} icon="party-popper" label="節日與節氣" /><${Extra} k="cal.lunar" first=${true} icon="moon" label="農曆" /><${Extra} k="cal.showProtect" first=${true} icon="coffee" label="留給自己的時間" /></section>
    <${Field} label="顏色跟著"><${Seg} block label="顏色跟著" value=${settings.get('cal.paint', 'category')} onChange=${(v) => settings.set('cal.paint', v)} options=${[{ v: 'category', label: '分類' }, { v: 'calendar', label: '行事曆' }]} /></${Field}></div>`;
}
export function openLayers(anchor) { return isPhone.peek() || !anchor ? sheet(() => html`<${Layers} />`, { title: '圖層', size: 's' }) : popover(anchor, () => html`<${Layers} />`, { width: 320, cls: 'cv-lay-pop' }); }
export { Layers };
