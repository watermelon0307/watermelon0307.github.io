// 一筆還沒存的日程（form）。一句話、完整表單、圖片、檔案、信件、匯入都先變成這個樣子，看過、改過再存成日程。
//
// form = { title, date, endDate, start:'HH:mm'|null, end, allDay, timezone, category, priority, flexibility, busy, locked, recurrence, exceptionDates, skipHolidays,
//          reminders, followUp, quiet, location, url, participants, checklist, description, color, icon, calendarId, visibility, tags, attachments,
//          links:[{ to, rel }], dependsOn:[id], workspace:[], flows:[{ when, id }], template, props, conflict, constraints, travelMinutes, fuzzy, choices }
// blankForm(init)　readText(一句話, 預設值) → { forms, rest }　fromEvent(某一次) → form　toEvent(form) → 日程欄位
// put(form, 要改的) 會把互相牽動的欄位一起算好（改開始，結束跟著走）　asksOf(form) 還缺什麼、可以點的選項　problems(form) 不能存的原因
// createForms(forms) → 建立並提示，可復原　saveEdit(某一次, form) → 改好的日程
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { snapshot } from '../../../core/versions.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { calTz, editEvent, occurrences } from '../../../core/agenda.mjs';
import { today, addDays, diffDays, weekday, startOfWeek, mins, minsToTime, hm } from '../../../core/time.mjs';
import { toast } from '../../../core/ui/overlay.mjs';
import { nlContext } from '../../../ai/rules.mjs';
import { parseSchedule, chineseNumber } from '../../../nl/index.mjs';
import { QTY } from '../../../nl/number.mjs';
import { isDayOff } from '../../../nl/holiday.mjs';
import { zonedToISO } from '../../../cal/tz.mjs';
import { expandAll, alignStart } from '../../../cal/recur.mjs';
import { moveRange } from '../../../cal/busy.mjs';
import { localDay, localTime, sayWhen, sayRule } from './words.mjs';

export const CATS = [
  { v: 'study', label: '學習', icon: 'book-open' }, { v: 'work', label: '工作', icon: 'briefcase' }, { v: 'life', label: '生活', icon: 'coffee' },
  { v: 'create', label: '創作', icon: 'palette' }, { v: 'fun', label: '娛樂', icon: 'ticket' }, { v: 'other', label: '其他', icon: 'shapes' }
];
export const ON_CLASH = { ask: '撞到時問我', find_free: '撞到就找空檔', keep: '撞到也照排', skip: '撞到就跳過那次' };
export const remindAt = (minutes, channel = 'notification') => ({ offsetMinutes: minutes, channel });
export const defaultLength = () => settings.peek('nl.prefs', {}).defaultDuration || 60;
export const defaultReminders = (allDay) => (allDay ? settings.peek('cal.remindDay', []) : settings.peek('cal.remind', [15])).map((m) => remindAt(m));
const FOLLOW = { enabled: false, intervalMinutes: 30, maxAttempts: 2 };
const nextHour = (date) => (date === today() ? minsToTime(Math.min(23 * 60, (Math.floor(mins(hm()) / 60) + 1) * 60)) : '09:00');

// ---------- 時刻的加減（'HH:mm'，超過午夜算隔天） ----------
const plusTime = (t, n) => { const m = mins(t) + n; return { time: minsToTime(((m % 1440) + 1440) % 1440), days: Math.floor(m / 1440) }; };
export function lengthOf(f) {
  if (f.allDay || !f.start) return null; if (!f.end) return f.length || defaultLength();
  const days = f.date && f.endDate ? diffDays(f.date, f.endDate) : 0, m = mins(f.end) - mins(f.start) + days * 1440; return m > 0 ? m : m + 1440;
}
function withLength(f, n) { const e = plusTime(f.start, n); return { ...f, end: e.time, endDate: f.date ? addDays(f.date, e.days) : null, length: n }; }

// 「家庭」這種本來就要給別人看的行事曆，會記著自己平常的設定；其他的都從「只有我」開始
const usualFor = (calendarId) => store.peek(calendarId || settings.peek('cal.main', 'main'))?.visibility || 'private';
export function blankForm(init = {}) {
  const allDay = !!init.allDay, date = init.date || today(), start = allDay ? null : init.start || nextHour(date);
  const f = {
    title: '', date, endDate: init.endDate || date, start, end: null, allDay, timezone: null, category: 'other', priority: 'normal', flexibility: 'fixed', busy: allDay ? 'free' : 'busy', locked: false,
    recurrence: null, exceptionDates: [], skipHolidays: false, reminders: defaultReminders(allDay), followUp: { ...FOLLOW, enabled: settings.peek('cal.follow', false) }, quiet: null, location: '', url: '',
    participants: [], checklist: [], description: '', color: null, icon: null, calendarId: init.calendarId || settings.peek('cal.main', 'main'), visibility: usualFor(init.calendarId), tags: [], attachments: [],
    links: [], dependsOn: [], workspace: [], flows: [], template: null, props: {}, conflict: 'ask', constraints: null, travelMinutes: null, fuzzy: [], choices: [], ...pickKnown(init)
  };
  return allDay ? f : init.end ? { ...f, end: init.end, endDate: init.endDate || (mins(init.end) <= mins(start) ? addDays(date, 1) : date) } : withLength(f, init.length || defaultLength());
}
const KNOWN = ['title', 'timezone', 'category', 'priority', 'flexibility', 'busy', 'recurrence', 'exceptionDates', 'skipHolidays', 'reminders', 'followUp', 'location', 'url', 'participants', 'checklist', 'description', 'color', 'icon', 'links', 'dependsOn', 'workspace', 'flows', 'template', 'props', 'tags', 'attachments', 'visibility', 'conflict', 'constraints', 'travelMinutes'];
const pickKnown = (o) => Object.fromEntries(KNOWN.filter((k) => o[k] !== undefined && o[k] !== null).map((k) => [k, o[k]]));

// ---------- 改欄位 ----------
const WEEKLY = (r) => r?.freq === 'weekly' && (r.byWeekday?.length || 1) === 1;
export function put(f, patch) {
  let n = { ...f, ...patch };
  if ('allDay' in patch && patch.allDay !== f.allDay) {
    if (patch.allDay) n = { ...n, start: null, end: null, was: { start: f.start, end: f.end }, busy: 'free', endDate: n.endDate || n.date, reminders: same(f.reminders, defaultReminders(false)) ? defaultReminders(true) : n.reminders };
    else { const start = patch.start || f.was?.start || nextHour(n.date || today()); n = withLength({ ...n, start, busy: 'busy', endDate: n.date, reminders: same(f.reminders, defaultReminders(true)) ? defaultReminders(false) : n.reminders }, lengthOf({ ...f.was, allDay: false }) || defaultLength()); }
    return n;
  }
  if ('date' in patch && patch.date) {
    n.endDate = f.date && f.endDate ? addDays(patch.date, diffDays(f.date, f.endDate)) : patch.date;
    if (!patch.recurrence && WEEKLY(f.recurrence) && f.date && weekday(f.date) === (f.recurrence.byWeekday?.[0] || weekday(f.date))) n.recurrence = { ...f.recurrence, byWeekday: [weekday(patch.date)] };
  }
  if ('start' in patch && patch.start) { n.allDay = false; if (!('end' in patch)) n = withLength(n, lengthOf(f) || f.length || defaultLength()); n.fuzzy = []; if (f.allDay) n.busy = 'busy'; }
  if ('length' in patch && n.start) n = withLength(n, patch.length);
  if ('end' in patch && patch.end && n.start && !('endDate' in patch)) n.endDate = n.date ? addDays(n.date, mins(patch.end) <= mins(n.start) ? 1 : 0) : null;
  if (n.endDate && n.date && n.endDate < n.date) n.endDate = n.date;
  return n;
}
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// ---------- 一句話 → form ----------
// 「，路上 40 分」「 車程要一個半小時」：接在後面補充的才算，「車程三小時的旅行」是在說那件事本身
const ROAD = new RegExp(`(^|[，,、。；;（(\\s])\\s*(?:路上|車程|路程|通勤|交通)(?:時間)?(?:大概|大約|差不多|約|是|要|需要|得|會|留|抓|花|算|：|:|\\s)*(${QTY})\\s*個?\\s*(半)?\\s*(小時|鐘頭|分鐘?)(半)?[)）]?(?=[，,、。；;\\s]|$)`);
function takeRoad(text) {
  const m = ROAD.exec(text); if (!m) return { text }; const n = chineseNumber(m[2]) + (m[3] || m[5] ? 0.5 : 0), rest = `${text.slice(0, m.index)}${m[1]}${text.slice(m.index + m[0].length)}`.replace(/[，,、；;\s]+$/, '');
  return rest.trim() && n > 0 ? { text: rest, at: m.index, minutes: Math.round(m[4][0] === '分' ? n : n * 60) } : { text };
}
// 「【資訊系通知】」自己一行：是整張公告的標題，不是一件沒有日期的事
const isHeading = (text, d) => !d.date && !d.due && !d.start && !!d.title && text.split('\n').some((l) => l.trim() === `【${d.title}】`);
// 「明天三點開會，記得跟老闆說會晚到」：引擎把「跟老闆說會晚到」拆成另一件待辦（told）。這裡只會新增日程，
// 所以照舊掛回它前面那一件當小步驟，不然會多出一個沒有時間、叫「跟老闆說會晚到」的日程。回每一件掛在第幾件上（自己就是自己）
const hostsOf = (items) => { let last = -1; return items.map((d, i) => (d.told && d.kind === 'task' && !d.dueTime && last >= 0 ? last : (last = i))); };
export function readText(said, base = {}) {
  const { text, at, minutes } = takeRoad(String(said || '')), ctx = { ...nlContext(), tz: calTz() }, r = parseSchedule(text, ctx), host = hostsOf(r.items), all = r.items.map((d, i) => (host[i] === i ? fromDraft({ ...d, checklist: [...d.checklist, ...r.items.filter((x, k) => k !== i && host[k] === i).map((x) => ({ title: x.title, completed: false }))] }, base, r.questions.filter((q) => q.item === i)) : null));
  const forms = (r.items.some((d) => d.date) ? all.filter((_, i) => !isHeading(text, r.items[i])) : all).filter(Boolean);
  // 一次說好幾件時，路上的時間算在它前面最近的那一個地點
  if (minutes && forms.length) { const near = (f) => { const i = f.location ? text.indexOf(f.location) : -1; return i < at ? i : -1; }, to = [...forms].sort((a, b) => near(b) - near(a))[0]; to.travelMinutes = minutes; }
  return { forms, rest: r.rest };
}
// 說了「不用提醒」要留空，沒提到提醒才用預設
const saidRemind = (d) => (d.spans || []).some((s) => s.field === 'reminders');
// 「下午三點開會」沒說哪一天，就留在使用者正在看的那一天；看的是今天時照引擎的判斷（已經過了的會排到明天）。「半小時後」是從現在算，不能換日子
const saidDay = (d) => (d.spans || []).some((s) => ['date', 'recurrence', 'due'].includes(s.field) || (s.field === 'start' && /[後内內]|再過/.test(s.text)));
export function fromDraft(d, base = {}, questions = []) {
  const stay = base.date && base.date !== today() && !saidDay(d), date = (stay ? base.date : d.date || d.due || base.date) || null, endDate = stay && d.endDate && d.date ? addDays(date, diffDays(d.date, d.endDate)) : d.endDate, said = d.start || d.dueTime || null, start = d.allDay ? null : said || (d.date && d.date !== base.date ? null : base.start) || null, allDay = !!d.allDay || (!said && !!base.allDay);
  const f = blankForm({
    title: d.title, date: date || today(), start: start || '09:00', end: said ? d.end : base.start ? base.end : null, endDate, allDay, length: d.durationMin || undefined, calendarId: base.calendarId, links: base.links, timezone: d.timezone && d.timezone !== calTz() ? d.timezone : null,
    category: d.category, priority: d.priority, flexibility: d.flexibility, recurrence: d.recurrence, exceptionDates: d.exceptionDates, skipHolidays: d.skipHolidays, location: d.location || '', url: d.url || '', participants: d.participants, checklist: d.checklist, description: d.note || '', conflict: d.conflict, constraints: d.constraints
  });
  const reminders = saidRemind(d) || d.reminders?.length ? d.reminders.map((x) => ({ ...remindAt(x.offsetMinutes), ...(x.text && { text: x.text }) })) : defaultReminders(allDay);
  const out = { ...f, reminders, length: d.durationMin || null, fuzzy: start || allDay ? [] : d.fuzzy || [], choices: questions.filter((q) => (q.field === 'date' && d.date) || (q.field === 'start' && d.start)).map(({ field, text, options }) => ({ field, text, options })), sure: d.confidence ?? 1 };
  if (!date) Object.assign(out, { date: null, endDate: null }); if (!start && !allDay) Object.assign(out, { start: null, end: null, endDate: date }); return out;
}

// ---------- 還缺什麼 ----------
export function asksOf(f) {
  const out = [];
  if (!f.date) { const t = today(), sat = addDays(startOfWeek(t), 5); out.push({ field: 'date', text: '哪一天？', options: [['今天', t], ['明天', addDays(t, 1)], ['後天', addDays(t, 2)], ...(diffDays(t, sat) > 2 ? [['這週六', sat]] : [['下週一', addDays(startOfWeek(t), 7)]])].map(([label, value]) => ({ label, value })) }); }
  if (f.date && !f.allDay && !f.start) out.push({ field: 'start', text: f.fuzzy[0]?.phrase ? `「${f.fuzzy[0].phrase}」要幾點？` : '幾點開始？', options: null });
  return [...out, ...(f.choices || [])];
}
export function problems(f) {
  const out = []; if (!f.title.trim()) out.push({ field: 'title', text: '幫它取個名稱' }); if (!f.date) out.push({ field: 'date', text: '選一天' });
  if (!f.allDay && !f.start) out.push({ field: 'start', text: '選開始時間，或改成整天' }); if (f.allDay && f.endDate && f.date && f.endDate < f.date) out.push({ field: 'endDate', text: '結束要在開始之後' });
  if (f.url && !/^(https?:\/\/|[\w-]+(\.[\w-]+)+)/i.test(f.url)) out.push({ field: 'url', text: '連結看起來不完整' }); return out;
}

// ---------- form ⇄ 日程 ----------
// 國定假日和補假。和「元旦連假」是同一份算法，兩邊說的才會一樣
export const isHoliday = isDayOff;
// 「假日跳過」：把接下來兩年遇到國定假日的那幾次列進例外日期，匯出到別家也看得懂
function holidayDates(ev, tz) { return expandAll([{ ...ev, id: 'x', exceptionDates: [] }], { from: localDay(ev.startAt), to: addDays(localDay(ev.startAt), 730), tz }).map((o) => o.originalDate).filter(isHoliday); }
const cleanUrl = (u) => (u = String(u || '').trim()) && (/^[a-z][\w+.-]*:/i.test(u) ? u : 'https://' + u);
const personLinks = (list) => list.filter((p) => p.personId).map((p) => ({ to: p.personId, rel: '參加的人' }));
const byKind = (links, kind) => links.map((l) => l.to).filter((id) => store.peek(id)?.kind === kind);

export function toEvent(f) {
  const tz = f.timezone || calTz(), allDay = !!f.allDay, endDate = f.endDate && f.endDate >= f.date ? f.endDate : f.date;
  const people = f.participants.map((p) => (typeof p === 'string' ? { name: p } : p)).filter((p) => p.name).map((p) => { const hit = !p.personId && store.all('person').find((x) => x.title === p.name || x.nick === p.name); return hit ? { ...p, personId: hit.id } : p; });
  const links = [...f.links, ...personLinks(people)].filter((l, i, a) => a.findIndex((x) => x.to === l.to) === i);
  const ev = {
    title: f.title.trim(), description: f.description || '', calendarId: f.calendarId || 'main', startAt: allDay ? f.date : zonedToISO(f.date, f.start, tz), endAt: allDay ? endDate : zonedToISO(endDate, f.end || plusTime(f.start, defaultLength()).time, tz),
    timezone: tz, allDay, category: f.category, color: f.color || null, icon: f.icon || null, priority: f.priority, flexibility: f.flexibility, busy: f.busy, locked: !!f.locked, recurrence: f.recurrence || null, exceptionDates: [...(f.exceptionDates || [])],
    skipHolidays: !!f.skipHolidays, location: f.location?.trim() || null, url: cleanUrl(f.url) || null, participants: people, reminders: f.reminders, followUp: f.followUp, quiet: f.quiet || null, checklist: f.checklist.filter((c) => c.title?.trim()),
    links, linkedNotes: byKind(links, 'note'), linkedTasks: byKind(links, 'task'), linkedProjects: byKind(links, 'project'), attachments: f.attachments, visibility: f.visibility, tags: f.tags || [], dependsOn: f.dependsOn || [], workspace: f.workspace || [], flows: f.flows || [], template: f.template || null, props: f.props || {},
    constraints: f.flexibility === 'fixed' ? null : moveRange(f.constraints), travelMinutes: f.travelMinutes ?? null
  };
  if (f.overrides) ev.overrides = f.overrides; if (!ev.recurrence) return ev;
  const aligned = { ...(alignStart(ev, { tz }) || ev) }; if (f.skipHolidays) aligned.exceptionDates = [...new Set([...aligned.exceptionDates, ...holidayDates(aligned, tz)])].sort(); return fromFirst(aligned, tz);
}
// 第一次剛好是不要的那天（假日、例外）：從真的會有的那次開始，日曆上才不會看起來像在那天
function fromFirst(ev, tz) {
  const day = localDay(ev.startAt, tz); if (!ev.exceptionDates.includes(day)) return ev;
  const o = expandAll([{ ...ev, id: 'x' }], { from: day, to: addDays(day, 1100), tz })[0]; return o ? { ...ev, startAt: o.startAt, endAt: o.endAt, exceptionDates: ev.exceptionDates.filter((d) => d > o.originalDate) } : ev;
}
export function fromEvent(o) {
  const ev = o.event || o, tz = ev.timezone || calTz(), a = o.startAt, b = o.endAt, allDay = !!(o.allDay ?? ev.allDay), extra = [['note', ev.linkedNotes], ['task', ev.linkedTasks], ['project', ev.linkedProjects]].flatMap(([, ids]) => (ids || []).map((to) => ({ to, rel: '相關' })));
  const links = [...(ev.links || []), ...extra].filter((l, i, all) => all.findIndex((x) => x.to === l.to) === i && l.rel !== '參加的人');
  return { ...blankForm({ date: localDay(a, tz), start: allDay ? null : localTime(a, tz), allDay }), ...pickKnown(ev), title: ev.title || '', date: localDay(a, tz), endDate: localDay(b, tz), start: allDay ? null : localTime(a, tz), end: allDay ? null : localTime(b, tz), allDay, timezone: tz === calTz() ? null : tz,
    location: ev.location || '', url: ev.url || '', description: ev.description || '', checklist: ev.checklist || [], participants: ev.participants || [], reminders: ev.reminders || [], followUp: { ...FOLLOW, ...ev.followUp }, quiet: ev.quiet || null, calendarId: ev.calendarId || 'main', skipHolidays: !!ev.skipHolidays, locked: !!ev.locked, busy: ev.busy || 'busy', links, conflict: 'ask' };
}

// ---------- 存 ----------
export const nameList = (list) => (list.length > 1 ? `${list.length} 個日程` : `「${list[0].title || '未命名'}」`);
export async function createForms(forms, { quiet = false, label, extra = {}, source } = {}) {
  const { settle } = await import('../plan/check.mjs'), ready = forms.map((f) => settle(f)).filter((r) => r.form);
  if (!ready.length) { toast('那段時間已經有事了，照你說的先跳過。', { icon: 'calendar-x' }); return []; }
  const list = store.tx(label || `新增${nameList(ready.map((r) => r.form))}`, () => ready.map((r) => store.create('event', { ...toEvent(r.form), ...extra })), { source });
  if (!quiet) toast(createdText(list, ready), { undo: true, icon: 'calendar-check' }); return list.map((e) => e.id);
}
const createdText = (list, ready) => { if (list.length > 1) return `已建立 ${list.length} 個日程`; const ev = list[0], moved = ready[0].moved; return `已加入「${titleOf(ev)}」${ev.recurrence ? sayRule(ev) + '・' : ''}${sayWhen(ev)}${moved.length ? '（避開了撞到的）' : ''}`; };
// 只寫真的改過的欄位：改標題不會動到別次自己改過的時間
export function changesOf(o, form) { const a = toEvent(fromEvent(o)), b = toEvent(form), out = {}; for (const k of Object.keys(b)) if (!same(a[k], b[k])) out[k] = b[k]; if (out.startAt || out.endAt || 'allDay' in out) Object.assign(out, { startAt: b.startAt, endAt: b.endAt, allDay: b.allDay }); return out; }
export async function saveEdit(o, form, { scope } = {}) {
  const ev = o.event, changes = changesOf(o, form); if (!Object.keys(changes).length) return ev;
  const series = !!(ev.recurrence || ev.extraDates?.length);
  // 重複規則是整串的事，只改一次沒有意義；其他欄位才問要改哪幾次
  if (!scope) { if (series && 'recurrence' in changes) scope = 'all'; else { const { askScope } = await import('../open.mjs'); scope = await askScope(o, '修改'); } } if (!scope) return null;
  await snapshot(ev.id, '修改之前'); const r = editEvent(o, changes, { scope, label: `修改「${titleOf(ev)}」` });
  if (!r) { toast('這一次已經不在了，重新打開看看。', { tone: 'bad' }); return null; } toast('已存好', { undo: true, icon: 'circle-check' }); return r;
}
// 同一天已經有同名的：多半是重複加入
export const twinOf = (f) => (f.date ? occurrences(f.date).find((o) => o.event.title?.trim() === f.title.trim() && (f.allDay || !f.start || localTime(o.startAt) === f.start || o.allDay))?.event || null : null);
