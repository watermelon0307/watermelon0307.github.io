// 日曆上疊哪些東西：行事曆、節日、農曆、待辦、習慣、生日。月、週、清單、列印都從 itemsIn() 拿同一份，看到的才會一樣。
//
// itemsIn(from, to) → [{ key, type, title, from, to, s, e, wide, cls, own, done, tentative, locked, occ, … }]
//   type：event 日程｜block 排進日曆的待辦｜due 待辦的期限｜birthday 生日｜mark 紀念日（倒數、紀念冊裡的日子）｜work 作品和委託的交稿、影片發布、直播｜habit 習慣｜stack 疊在一起的一組（items）
//   cls 放在元素的 class（分類顏色 c-*，或 cv-own＋own 自己的顏色）
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, isOn } from '../../core/registry.mjs';
import { occurrences, taskBlocks, calTz } from '../../core/agenda.mjs';
import { today, addDays, mins, daysOf, dateOf, diffMinutes } from '../../core/time.mjs';
import { Icon, IconBtn, Btn, Toggle, Check, Field, Seg, sheet, popover, menu, prompt, confirm, pickColor, toast, isPhone, cx, loadCSS } from '../../core/ui.mjs';
import { isoToZoned } from '../../cal/tz.mjs';
import { isTentative } from '../../cal/busy.mjs';
import { toLunar, festivals, solarTerm } from '../../cal/lunar.mjs';
import { dueOn, doneOn } from '../habits/logic.mjs';
import { nextDate, look, isBirthday, lunarIn } from '../countdown/days.mjs';
import { nextOf, toneOf, typeOf } from '../keepsake/data.mjs';
import { orderItems } from './views/lay.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// ---------- 開關 ----------
export const lunarOn = () => settings.get('cal.lunar', true);
export const festOn = () => settings.get('cal.festivals', settings.get('cal.lunar', true));
/** 作品和委託的交稿日、影片的發布日、直播要不要標出來；關掉創作工坊就沒有 */
export const worksOn = () => isOn('creator') && settings.get('cal.showWorks', true);
const daysShown = () => settings.get('cal.showBirthdays', true);
const flags = () => ({ tasks: settings.get('cal.showTasks', true), birthdays: daysShown(), keeps: isOn('keepsake') && daysShown(), habits: settings.get('cal.showHabits', false), works: worksOn(), byCal: settings.get('cal.paint', 'category') === 'calendar' });

// ---------- 日期旁邊的小字 ----------
// 政府放假的節日用紅字，和牆上的月曆一樣
const RED = new Set(['元旦', '小年夜', '除夕', '春節', '和平紀念日', '兒童節', '清明節', '勞動節', '端午節', '中秋節', '教師節', '國慶日', '光復節']);
/** { text, kind:'red'|'fest'|'term'|'lunar' } ；都關掉就是 null */
export function dayNote(date) {
  const name = festOn() && festivals(date)[0], term = festOn() && !name && solarTerm(date), l = lunarOn() && toLunar(date);
  if (name) return { text: name, kind: RED.has(name) ? 'red' : 'fest' };
  if (term) return { text: term, kind: 'term' };
  return l ? { text: l.day === 1 ? l.monthName : l.dayName, kind: 'lunar' } : null;
}
/** 詳細一點：冬月十五・冬至 */
export function dayWords(date) {
  const l = lunarOn() && toLunar(date), names = festOn() ? new Set([...festivals(date), solarTerm(date)]) : [];
  return [l && l.monthName + l.dayName, ...names].filter(Boolean).join('・');
}

// ---------- 顏色 ----------
const calendarOf = (ev) => store.get(ev.calendarId || 'main');
/** 自己選的顏色最優先；別的行事曆來的、沒有分類的用那個行事曆的顏色；其他照分類 */
export function paintOf(ev, byCal = flags().byCal) {
  const cal = ev.color ? null : calendarOf(ev), own = ev.color || (cal?.color && (byCal || !ev.category || ev.category === 'other') ? cal.color : null);
  return own ? { cls: 'cv-own', own } : { cls: 'c-' + (ev.category || 'other'), own: null };
}

// ---------- 變成一格一格的項目 ----------
const wholeDay = (from, to = from) => ({ from, to, s: null, e: null, wide: true, allDay: true });
function eventItem(o, tz, byCal) {
  const ev = o.event, base = {
    key: o.key, type: 'event', occ: o, title: titleOf(ev), ...paintOf(ev, byCal), icon: ev.icon || null, rank: 0, place: ev.location || '',
    done: ev.status === 'done', started: ev.status === 'started', tentative: isTentative(ev), locked: !!(ev.locked || ev.readonly || calendarOf(ev)?.readonly)
  };
  if (o.allDay) return { ...base, ...wholeDay(o.startAt.slice(0, 10), o.endAt.slice(0, 10)) };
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
    const open = t.status !== 'done';
    out.push({
      key: 'd' + t.id, type: 'due', task: t, title: titleOf(t), cls: 'c-' + (t.category || 'other'), own: null, rank: 2, from: day, to: day,
      s: t.due && t.dueTime ? mins(t.dueTime) : null, e: null, wide: false, done: !open, late: !!t.due && open && t.due < today()
    });
  }
  return out;
}
const pad = (n) => String(n).padStart(2, '0');
/** 生日在某一年是哪幾天，照日期排。只有月日的農曆生日照農曆的月日算；有完整日期的先換成農曆再算。
 *  農曆年底的生日在國曆會跨年：有的年年初、年底各一次，有的年一次也沒有，所以回傳清單 */
export function birthdaysIn(person, year) {
  const b = person.birthday, m = /^(?:(\d{4})-|--)?(\d{1,2})-(\d{1,2})$/.exec(typeof b === 'string' ? b : ''); if (!m) return [];
  const born = +m[1] > 1 ? +m[1] : null, mo = +m[2], d = +m[3];
  if (!person.birthdayLunar) { const last = new Date(year, mo, 0).getDate(); return [{ date: `${year}-${pad(mo)}-${pad(Math.min(d, last))}`, age: born ? year - born : null }]; }
  const l = born ? toLunar(b) : { month: mo, day: d }; if (!l) return [];
  return [year - 1, year].map((y) => ({ date: lunarIn(y, l), age: born ? y - (l.year || born) : null, lunar: true })).filter((x) => x.date?.startsWith(`${year}-`));
}
// pages：在紀念冊裡另外做了一頁的人，點了打開那一頁
function birthdayItems(people, pages, from, to) {
  const out = [];
  for (const p of people) if (p.birthday) for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) for (const b of birthdaysIn(p, y)) {
    if (b.date < from || b.date > to || b.age < 0) continue;
    const note = [b.age > 0 && `${b.age} 歲`, b.lunar && '農曆'].filter(Boolean).join('・');
    out.push({ key: `p${p.id}@${b.date}`, type: 'birthday', person: p, page: pages.get(p.id), title: `${titleOf(p)}生日`, note, icon: 'cake', cls: 'c-fun', own: null, rank: 1, locked: true, ...wholeDay(b.date) });
  }
  return out;
}
const markItem = (c, d, years) => ({ key: `c${c.id}@${d}`, type: 'mark', mark: c, title: titleOf(c), note: years > 0 ? `${years} ${isBirthday(c) ? '歲' : '週年'}` : '', icon: isBirthday(c) ? 'cake' : 'hourglass', cls: c.color ? 'cv-own' : 'c-fun', own: c.color || null, rank: 1, locked: true, ...wholeDay(d) });
// 倒數裡的考試、週年。節日本來就會標；從日程、待辦、人物、紀念冊帶過去的，原本那一筆已經在日曆上，都不重複放
function markItems(list, from, to) {
  const out = [], copied = (c) => (c.links || []).some((l) => ['event', 'task', 'person', 'anniversary'].includes(store.peek(l.to)?.kind));
  for (const c of list) {
    if (c.mode === 'since' || c.festival || !c.date || copied(c)) continue; const yearly = c.mode === 'yearly';
    for (let d = nextDate(c, from), last = ''; d >= from && d <= to && d > last; d = yearly ? nextDate(c, addDays(d, 1)) : '') { last = d; out.push(markItem(c, d, (yearly && look(c, d).years) || 0)); }
  }
  return out;
}
const isPage = (a) => a.type === 'birthday' && a.personId, same = (i) => `${i.title}@${i.from}`;
function keepItem(a, d) {
  const n = nextOf(a, d).years, note = [n > 0 && `${n} ${a.type === 'birthday' ? '歲' : '週年'}`, a.lunar && '農曆'].filter(Boolean).join('・');
  return { key: `k${a.id}@${d}`, type: 'mark', mark: a, title: titleOf(a), note, icon: typeOf(a).icon, cls: a.color ? 'cv-own' : 'c-fun', own: a.color ? toneOf(a) : null, rank: 1, locked: true, ...wholeDay(d) };
}
// 紀念冊的日子，每年那一天都標；第一次的那天不寫週年，更早的還沒發生，不出現。同一天已經有同名的（倒數、日程、聯絡人的生日）就不重複放
function keepItems(list, people, others, from, to) {
  const out = [], taken = new Set(others.filter((i) => i.wide).map(same)), known = new Set(people.filter((p) => p.birthday).map((p) => p.id));
  for (const a of list) {
    if (!a.date || (isPage(a) && known.has(a.personId))) continue; const c = { mode: 'yearly', date: a.date, lunar: a.lunar || undefined };
    for (let d = nextDate(c, a.date > from ? a.date : from), last = ''; d >= from && d <= to && d > last; d = nextDate(c, addDays(d, 1))) { last = d; const i = keepItem(a, d); if (!taken.has(same(i))) out.push(i); }
  }
  return out;
}
const after = (name, word) => (/[\u3400-\u9fff]$/.test(name) ? name + word : `${name} ${word}`);
/** 作品哪天交稿、影片哪天發布。長長的製作過程在甘特圖，這裡只標那一天 */
function workItem(o) {
  const film = o.kind === 'vidplan', day = dateOf(o.due);
  return { key: `w${o.id}@${day}`, type: 'work', work: o, title: after(titleOf(o), film ? '發布' : '交稿'), note: film ? '影片' : '作品', icon: o.icon || (film ? 'clapperboard' : 'palette'), cls: o.color ? 'cv-own' : 'c-create', own: o.color || null, rank: 1, done: film ? o.step === 'done' : o.status === 'done', locked: true, ...wholeDay(day) };
}
const workItems = (list, from, to) => list.filter((o) => o.due && (o.work || o.kind === 'vidplan') && o.status !== 'cancelled' && dateOf(o.due) >= from && dateOf(o.due) <= to).map(workItem);
/** 委託的交稿日。委託是一筆紀錄，放在創作工坊自己的那個資料庫裡；取消的不標 */
function dealItems(records, books, from, to) {
  const book = books.find((c) => c.system === 'creator' && c.part === 'deal')?.id; if (!book) return [];
  return records.filter((r) => r.collectionId === book && r.props?.due && r.props.state !== 'off' && r.props.due >= from && r.props.due <= to).map((r) => ({
    key: `q${r.id}@${r.props.due}`, type: 'work', work: r, title: after(titleOf(r), '交稿'), note: r.props.dir === 'out' ? '委託別人' : '委託', icon: 'handshake', cls: 'c-create', own: null, rank: 1, done: r.props.state === 'done', locked: true, ...wholeDay(r.props.due)
  }));
}
/** 直播：有開始的時間就畫在那個時段，長度照流程加起來。已經另外放進日程的不重複 */
function streamItem(o) {
  const base = { key: `v${o.id}@${o.date}`, type: 'work', work: o, title: titleOf(o), note: '直播', icon: 'radio', cls: 'c-create', own: null, rank: 1, locked: true }; if (!o.time) return { ...base, ...wholeDay(o.date) };
  const s = mins(o.time), e = s + Math.max(15, (o.rundown || []).reduce((n, r) => n + (+r.min || 0), 0) || 60);
  return { ...base, from: o.date, to: e > 1440 ? addDays(o.date, 1) : o.date, s, e: e > 1440 ? e - 1440 : e, wide: false };
}
const streamItems = (list, from, to) => list.filter((o) => o.date && o.date >= addDays(from, -1) && o.date <= to && !(o.eventId && store.peek(o.eventId)?.deletedAt === null)).map(streamItem);
export const habitsOn = dueOn, habitDone = doneOn;
function habitItem(d) {
  const all = habitsOn(d), n = all.filter((h) => habitDone(h, d)).length; if (!all.length) return null;
  return { key: 'h' + d, type: 'habit', title: `習慣 ${n}/${all.length}`, icon: 'sprout', cls: 'c-life', own: null, rank: 3, from: d, to: d, s: null, e: null, wide: false, done: n === all.length, locked: true };
}
function habitItems(from, to) { const end = to < today() ? to : today(); return from > end ? [] : daysOf(from, end).map((d) => habitItem(d)).filter(Boolean); }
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

// 沒開的圖層都用同一個空的，下面才比得出「資料沒變」
const cache = new Map(), NONE = [], LIVE = { archived: false };
export function itemsIn(from, to = from) {
  const tz = calTz(), on = flags(), key = [from, to, tz, today(), JSON.stringify(on)].join('|'), hit = cache.get(key);
  const deps = [
    occurrences(from, to), on.tasks ? taskBlocks(from, to) : NONE, on.tasks ? store.all('task', LIVE) : NONE, on.birthdays ? store.all('person', LIVE) : NONE, on.birthdays ? store.all('countdown', LIVE) : NONE,
    on.habits ? store.all('habit', LIVE) : NONE, store.all('calendar'), on.works ? store.all('project', LIVE) : NONE, on.works ? store.all('vidplan', LIVE) : NONE,
    on.works ? store.all('stream', LIVE) : NONE, on.works ? store.all('record', LIVE) : NONE, on.works ? store.all('collection') : NONE, on.keeps ? store.all('anniversary', LIVE) : NONE
  ];
  if (hit && deps.every((d, i) => d === hit.deps[i])) return hit.list;
  const [events, blocks, tasks, people, marks, , , projects, films, streams, records, books, keeps] = deps, pages = new Map(keeps.filter(isPage).map((a) => [a.personId, a])), all = [
    ...events.map((o) => eventItem(o, tz, on.byCal)), ...blocks.map((o) => blockItem(o, tz)), ...dueItems(tasks, from, to, tz), ...birthdayItems(people, pages, from, to), ...markItems(marks, from, to),
    ...workItems([...projects, ...films], from, to), ...dealItems(records, books, from, to), ...streamItems(streams, from, to), ...(on.habits ? habitItems(from, to) : [])
  ];
  all.push(...keepItems(keeps, people, all, from, to));
  const list = stackUp(all).filter((i) => i.to >= from && i.from <= to).sort(orderItems);
  if (cache.size > 80) cache.clear(); cache.set(key, { deps, list }); return list;
}

// ---------- 圖層面板 ----------
const MAIN = { id: 'main', title: '我的日程', color: null, hidden: false };
/** 「我的日程」平常沒有自己的物件，改了顏色或關掉才建立 */
export const calendars = () => { const l = store.all('calendar'), main = l.find((c) => c.id === 'main'); return [{ ...MAIN, ...main }, ...l.filter((c) => c.id !== 'main')]; };
function setCal(c, patch, label) { return store.peek(c.id) ? store.update(c.id, patch, { label }) : store.create('calendar', { id: c.id, title: c.title, ...patch }, { label }); }
const flip = (c) => setCal(c, { hidden: !c.hidden }, `${c.hidden ? '顯示' : '隱藏'}「${titleOf(c)}」`);
const COLORS = ['#A9CBE0', '#B5CC95', '#F2B5BC', '#B8B0DF', '#D9B48F', '#FFD66B'];
async function addCalendar() {
  const title = (await prompt({ title: '新的行事曆', placeholder: '例如：家裡、社團', ok: '建立', validate: (v) => (v.trim() ? '' : '先取個名稱') }))?.trim(); if (!title) return;
  const used = calendars().map((c) => c.color); store.create('calendar', { title, color: COLORS.find((x) => !used.includes(x)) || COLORS[0] }, { label: `新增行事曆「${title}」` });
}
async function removeCalendar(c) {
  const list = store.where('event', (e) => e.calendarId === c.id);
  if (!(await confirm({ title: `刪除「${titleOf(c)}」？`, text: list.length ? `裡面的 ${list.length} 個日程會一起移到垃圾桶，30 天內可以放回來。` : '裡面沒有日程。', ok: '刪除', danger: true }))) return;
  if (settings.peek('cal.main', 'main') === c.id) settings.set('cal.main', 'main');
  store.remove([c.id, ...list.map((e) => e.id)], { label: `刪除行事曆「${titleOf(c)}」` }); toast('已移到垃圾桶', { undo: true, icon: 'trash-2' });
}
/** 只看這一個；本來就只剩它時，全部打開 */
function lookOnly(c, all, only) {
  store.tx(only ? '顯示全部行事曆' : `只看「${titleOf(c)}」`, () => all.forEach((x) => { const hidden = !only && x.id !== c.id; if (!!x.hidden !== hidden) setCal(x, { hidden }); }));
}
function calMenu(e, c) {
  const all = calendars(), at = e.currentTarget, only = all.every((x) => x.id === c.id || x.hidden) && !c.hidden;
  const paint = async () => { const v = await pickColor(at, c.color); if (v !== undefined) setCal(c, { color: v }, '換行事曆的顏色'); };
  const rename = async () => { const v = (await prompt({ title: '行事曆的名稱', value: titleOf(c) }))?.trim(); if (v) setCal(c, { title: v }, '改行事曆的名稱'); };
  menu(at, [
    { label: only ? '全部顯示' : '只看這一個', icon: 'eye', run: () => lookOnly(c, all, only) }, { label: '換顏色', icon: 'palette', run: paint }, { label: '改名', icon: 'pencil', run: rename },
    !c.readonly && { label: '新日程放這裡', icon: 'star', checked: settings.peek('cal.main', 'main') === c.id, run: () => settings.set('cal.main', c.id) },
    c.id !== 'main' && '-', c.id !== 'main' && { label: '刪除', icon: 'trash-2', danger: true, run: () => removeCalendar(c) }
  ], { title: titleOf(c) });
}
function CalRow({ c }) {
  const name = titleOf(c), main = settings.get('cal.main', 'main') === c.id && calendars().length > 1;
  return html`<div class=${cx('cv-lay-r', c.hidden && 'is-off')} style=${{ '--own': c.color || undefined }}><${Check} on=${!c.hidden} label=${`顯示「${name}」`} onChange=${() => flip(c)} />
    <button type="button" class="cv-lay-n" onClick=${() => flip(c)}><b>${name}</b>${main && html`<small>新日程放這裡</small>`}${c.readonly && html`<small>訂閱，只能看</small>`}</button>
    <${IconBtn} n="ellipsis" size="s" label=${`「${name}」的選項`} onClick=${(e) => calMenu(e, c)} /></div>`;
}
// on：還沒動過開關時要不要顯示
const EXTRAS = [
  { k: 'cal.showTasks', on: () => true, icon: 'list-checks', label: '待辦' }, { k: 'cal.showBirthdays', on: () => true, icon: 'cake', label: '生日與紀念日' }, { k: 'cal.showHabits', on: () => false, icon: 'sprout', label: '習慣' },
  { k: 'cal.showWorks', on: () => true, icon: 'palette', label: '交稿、發布與直播', need: 'creator' },
  { k: 'cal.festivals', on: lunarOn, icon: 'party-popper', label: '節日與節氣' }, { k: 'cal.lunar', on: () => true, icon: 'moon', label: '農曆' }, { k: 'cal.showProtect', on: () => true, icon: 'coffee', label: '留給自己的時間' }
];
const Extra = ({ k, on, icon, label }) => html`<label class="cv-lay-s"><${Icon} n=${icon} /><span>${label}</span><${Toggle} on=${settings.get(k, on())} label=${label} onChange=${(v) => settings.set(k, v)} /></label>`;
const PAINTS = [{ v: 'category', label: '分類' }, { v: 'calendar', label: '行事曆' }];
function Layers() {
  const all = calendars(), mine = all.filter((c) => !c.feed && !c.readonly), feeds = all.filter((c) => c.feed || c.readonly), rows = (l) => l.map((c) => html`<${CalRow} key=${c.id} c=${c} />`);
  const sync = () => import('./open.mjs').then((m) => m.openExtra('sync'));
  return html`<div class="cv-lay"><section><h4>行事曆</h4>${rows(mine)}<button type="button" class="cv-lay-add" onClick=${addCalendar}><${Icon} n="plus" />新增行事曆</button></section>
    <section><h4>訂閱</h4>${rows(feeds)}<button type="button" class="cv-lay-add" onClick=${sync}><${Icon} n="rss" />${feeds.length ? '管理訂閱與同步' : '訂閱別的日曆'}</button></section>
    <section><h4>一起顯示</h4>${EXTRAS.filter((x) => !x.need || isOn(x.need)).map((x) => html`<${Extra} key=${x.k} ...${x} />`)}</section>
    <${Field} label="顏色跟著"><${Seg} block label="顏色跟著" value=${settings.get('cal.paint', 'category')} onChange=${(v) => settings.set('cal.paint', v)} options=${PAINTS} /></${Field}></div>`;
}
export function openLayers(anchor) { return isPhone.peek() || !anchor ? sheet(() => html`<${Layers} />`, { title: '圖層', size: 's' }) : popover(anchor, () => html`<${Layers} />`, { width: 320, cls: 'cv-lay-pop' }); }
export { Layers };
