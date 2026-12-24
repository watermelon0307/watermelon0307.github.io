// 日程工具真正做的事。定義在 module.mjs，離線規則在 create/match.mjs；使用者、芝芝、流程都走這裡。
// 原則：沒說清楚就問，不替使用者決定；好幾個同名的不亂猜；撞到而沒交代怎麼辦時不直接建立；每一步都能復原。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { snapshot } from '../../core/versions.mjs';
import { has } from '../../core/find.mjs';
import { titleOf } from '../../core/registry.mjs';
import { occurrences, editEvent, dropEvent, scheduleOpts, calTz, loadOn } from '../../core/agenda.mjs';
import { today, addDays, addMinutes, diffDays, diffMinutes, nowISO, fmtDuration } from '../../core/time.mjs';
import { conflicts, freeSlots } from '../../cal/index.mjs';
import { zonedToISO, isoToZoned, isTz } from '../../cal/tz.mjs';
import { readText, blankForm, put, asksOf, fromEvent, toEvent, createForms, defaultLength, defaultReminders, CATS } from './create/draft.mjs';
import { findNear, nearest, uniq } from './create/match.mjs';
import { whenOf } from './create/many.mjs';
import { busyList, clashOf, placesFor } from './plan/check.mjs';
import { timeChoices } from './plan/choices.mjs';
import { occOf, isSeries, askScope, openCreate, openPlan, openExtra, moveEvent } from './open.mjs';
import { sayDay, sayStart, sayWhen, saySpan, sayRemind, sayRepeat, sayRule, skippedDays, localDay, localTime, STATUS } from './create/words.mjs';
import * as act from './extras/act.mjs';

const byUser = (ctx) => !ctx?.source || ctx.source === 'user', fail = (m) => { throw new Error(m); };
const name = (o) => `「${titleOf(o.event || o)}」`, label = (o) => `${titleOf(o.event)}（${sayWhen(o)}）`, src = (ctx) => ({ source: ctx?.source || 'user' }), val = (v) => v?.value ?? v;
const lines = (l, max = 12) => l.slice(0, max).map((x) => `- ${x}`).join('\n') + (l.length > max ? `\n還有 ${l.length - max} 個。` : '');
const brief = (o) => ({ id: o.event.id, date: o.originalDate, title: titleOf(o.event), startAt: o.startAt, endAt: o.endAt, allDay: o.allDay, location: o.event.location || undefined, category: o.event.category, status: o.event.status, flexibility: o.event.flexibility, repeats: isSeries(o.event) || undefined });

// ---------- 是哪一個 ----------
const nowOn = () => occurrences(today()).filter((o) => !o.allDay && Date.parse(o.startAt) - Date.now() < 1800000 && Date.parse(o.endAt) > Date.now());
function candidates({ id, query, date } = {}, past) {
  if (id) { const o = String(id).includes('@') ? occOf(id) : (date && occOf(`${id}@${date}`)) || occOf(id); return o && o.event.kind === 'event' && !o.event.deletedAt ? [o] : fail('找不到這個日程，可能已經刪掉了。'); }
  if (!query && !date) { const l = nowOn(); return l.length ? l : fail('要說是哪一個日程，給名稱或日期都可以。'); }
  const l = uniq(findNear(query, date, 180, past)), same = query ? l.filter((o) => titleOf(o.event) === query) : l;
  if (!l.length) fail(query ? `找不到叫「${query}」的日程${date ? `（${sayDay(date)}）` : ''}。` : `${sayDay(date)} 沒有日程。`); return same.length ? same : l;
}
async function which(args, ctx, { past, near } = {}) {
  const all = candidates(args, past), l = near ? nearest(all) : all; if (l.length === 1) return l[0]; const some = l.slice(0, 6);
  if (ctx?.ask) { const v = val(await ctx.ask('是哪一個日程？', some.map((o) => ({ label: label(o), value: o.key })))), o = some.find((x) => x.key === v || label(x) === v); return o || fail('沒有選日程，先不動。'); }
  return fail(`有 ${l.length} 個符合，說清楚一點：${some.map(label).join('、')}`);
}
async function scopeOf(o, scope, ctx, usual) {
  if (!isSeries(o.event)) return 'one'; if (scope) return scope; if (usual) return usual; if (byUser(ctx)) return askScope(o, '修改');
  if (ctx?.ask) { const v = val(await ctx.ask(`${name(o)}是重複的，要動哪幾次？`, [{ label: `只有 ${sayDay(o.originalDate)} 這次`, value: 'one' }, { label: '這次和之後的', value: 'following' }, { label: '全部', value: 'all' }])); return ['one', 'following', 'all'].includes(v) ? v : null; }
  return fail('這是重複的日程，要說清楚動哪幾次（scope：one、following、all）。');
}
const stop = () => ({ message: '好，沒有改。', data: { changed: false } });

// ---------- 工具給的欄位 → 日程欄位 ----------
const stamp = (v, tz) => {
  const s = String(v || '').trim().replace(' ', 'T'), m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(s); if (!m) return null; if (!m[2]) return isoToZoned(s, tz) ? s : null;
  if (!m[3]) return zonedToISO(m[1], m[2], tz); const z = isoToZoned(s, tz); return z && zonedToISO(z.date, z.time, tz);
};
function spanOf(x, old) {
  const tz = x.timezone || old?.event.timezone || calTz(); if (!isTz(tz)) fail(`沒有「${tz}」這個時區，要像 Asia/Taipei。`);
  const a = stamp(x.startAt, tz), b = stamp(x.endAt, tz); if (x.startAt && !a) fail(`看不懂開始時間「${x.startAt}」，要像 2026-08-18T16:00:00+08:00。`); if (x.endAt && !b) fail(`看不懂結束時間「${x.endAt}」，要像 2026-08-18T17:00:00+08:00。`);
  const start = a || old?.startAt || fail('要說什麼時候開始。'), allDay = x.allDay ?? (a ? a.length === 10 : !!old?.allDay);
  if (allDay) { const s = localDay(start, tz), e = b ? localDay(b, tz) : old?.allDay ? addDays(s, diffDays(old.startAt, old.endAt)) : s; return { startAt: s, endAt: e < s ? fail('結束要在開始之後。') : e, allDay: true, timezone: tz }; }
  if (start.length === 10) fail('要說幾點開始，或標成整天。'); const e = b && b.length > 10 ? b : addMinutes(start, old && !old.allDay ? diffMinutes(old.startAt, old.endAt) : defaultLength());
  return { startAt: start, endAt: Date.parse(e) > Date.parse(start) ? e : fail('結束要在開始之後。'), allDay: false, timezone: tz };
}
const asList = (l, old = []) => l.map((c) => { const title = typeof c === 'string' ? c : c.title; return { ...(old.find((x) => x.title === title) || { completed: false }), ...(typeof c === 'object' ? c : null), title }; });
const asPeople = (l, old = []) => l.map((p) => { const n = typeof p === 'string' ? p : p.name; return { ...(old.find((x) => x.name === n) || null), ...(typeof p === 'object' ? p : null), name: n }; });
const KEYS = ['title', 'description', 'category', 'priority', 'flexibility', 'recurrence', 'exceptionDates', 'skipHolidays', 'location', 'url', 'reminders', 'followUp', 'calendarId', 'visibility', 'locked', 'linkedNotes', 'linkedTasks', 'linkedProjects'];
function fieldsOf(x, o) {
  const ev = o?.event, out = Object.fromEntries(KEYS.filter((k) => x[k] !== undefined).map((k) => [k, x[k]])); if (x.checklist) out.checklist = asList(x.checklist, ev?.checklist); if (x.participants) out.participants = asPeople(x.participants, ev?.participants);
  if (out.calendarId && !store.peek(out.calendarId)) fail('沒有這個行事曆。'); if ('title' in out && !String(out.title).trim()) fail('名稱不能是空的。'); if (out.followUp) out.followUp = { enabled: false, intervalMinutes: 30, maxAttempts: 2, ...ev?.followUp, ...out.followUp };
  if (x.startAt || x.endAt || x.allDay !== undefined || x.timezone) Object.assign(out, spanOf(x, o)); return out;
}
// 國定假日跳過是哪幾天由日期算出來，開或關都要把例外日期一起換掉
function withHolidays(c, o) {
  if (c.skipHolidays === undefined || !(c.recurrence || o.event.recurrence)) return c;
  const f = { ...fromEvent(o.event), ...c }; return { ...c, exceptionDates: toEvent({ ...f, exceptionDates: skippedDays({ skipHolidays: true, exceptionDates: f.exceptionDates }) }).exceptionDates };
}
function formOf(x) { const s = spanOf(x); return { ...fromEvent({ calendarId: settings.peek('cal.main', 'main'), reminders: defaultReminders(s.allDay), followUp: { enabled: settings.peek('cal.follow', false) }, ...fieldsOf(x), ...s }), conflict: 'ask' }; }

// ---------- 新增 ----------
function formsFrom(args) {
  const { text, date, start, onConflict, ...x } = args, words = text || (x.title && !x.startAt ? x.title : ''); if (!words) return x.startAt ? [{ ...formOf(x), conflict: onConflict || 'ask' }] : fail('要說是什麼事、什麼時候。');
  let forms = readText(words, { date, calendarId: x.calendarId }).forms; if (!forms.length) forms = [{ ...blankForm({ date, title: words }), start: null, end: null }];
  return forms.map((f, i) => {
    let n = f; const vague = (k) => f.choices?.some((c) => c.field === k); if (date && (!f.date || vague('date'))) n = put(n, { date }); if (x.allDay && !n.start) n = put(n, { allDay: true }); else if (start && (!n.start || vague('start'))) n = put(n, { start });
    if (x.startAt && forms.length === 1) { const s = formOf(x); n = { ...n, date: s.date, endDate: s.endDate, start: s.start, end: s.end, allDay: s.allDay }; }
    const more = i === 0 ? fieldsOf({ ...x, title: text && x.title ? x.title : undefined, startAt: undefined, endAt: undefined, allDay: undefined, timezone: undefined }) : {}; return { ...n, ...more, choices: (n.choices || []).filter((c) => !(c.field === 'date' && date) && !(c.field === 'start' && start)), conflict: onConflict || n.conflict || 'ask' };
  });
}
const placeText = (l) => l.map((p) => `${sayStart(p.startAt)}（${p.why}）`).join('、');
async function create_event(args, ctx) {
  let forms = formsFrom(args), f = forms[0]; const one = forms.length === 1, stay = settings.peek('cal.onConflict', 'ask') === 'keep', panel = () => openCreate({ text: args.text || args.title, date: args.date, start: args.start, calendarId: args.calendarId }).then((ids) => ({ message: '', ids, data: { created: ids.length } }));
  const q = one ? asksOf(f)[0] : forms.map((x) => asksOf(x)[0]).find(Boolean);
  if (q) {
    if (byUser(ctx) && !ctx?.quiet) return panel(); const times = q.field === 'start' && !q.options ? timeChoices(f).map((o) => ({ label: `${o.label}（${o.note}）`, value: o.value })) : q.options || [];
    if (!ctx?.ask || !one) fail(`${q.text}說清楚再新增。${times.length ? `可以是：${times.map((o) => o.label).join('、')}` : ''}`);
    const v = val(await ctx.ask(q.text, q.field === 'start' ? [...times, { label: '整天', value: 'allDay' }] : times)); if (v == null || v === '') return { message: '好，先不新增。', data: { created: false } };
    if (q.field === 'start' && v !== 'allDay' && !/^\d{1,2}:\d{2}$/.test(v)) { const g = readText(`${v} ${f.title}`, { date: f.date }).forms[0]; f = g?.start ? put(f, { start: g.start }) : fail(`看不懂「${v}」是幾點。`); } else f = put(f, v === 'allDay' ? { allDay: true } : { [q.field]: q.field === 'start' ? String(v).padStart(5, '0') : v });
    f = { ...f, choices: [], fuzzy: [] }; forms = [f]; if (asksOf(f).length) return create_event({ ...args, date: f.date || args.date, start: f.start || args.start }, ctx);
  }
  if (one && f.conflict === 'ask' && !stay) {
    const { hits } = clashOf(f); if (hits.length) {
      if (byUser(ctx) && !ctx?.quiet) return panel(); const places = placesFor(f), who = [...new Set(hits.map((h) => `「${h.title}」`))].slice(0, 3).join('、'), about = `${sayDay(f.date)} ${f.start} 和${who}撞到了。`;
      if (!ctx?.ask) return { message: `${about}還沒新增。${places.length ? `可以改到：${placeText(places)}` : ''}`, data: { created: false, conflicts: hits.map((h) => ({ title: h.title, date: h.date, minutes: h.minutes })), suggestions: places.map(({ startAt, endAt, why }) => ({ startAt, endAt, why })) } };
      const v = val(await ctx.ask(`${about}要怎麼排？`, [...places.map((p) => ({ label: `改到 ${sayStart(p.startAt)}`, value: p.startAt })), { label: '還是排這個時間', value: 'keep' }, { label: '先不要', value: 'no' }])), p = places.find((x) => x.startAt === v);
      if (!p && v !== 'keep') return { message: '好，先不新增。', data: { created: false } }; forms = [p ? { ...f, date: p.date, endDate: localDay(p.endAt), start: p.start, end: p.end, conflict: 'keep' } : { ...f, conflict: 'keep' }];
    }
  }
  const ids = await createForms(forms, { quiet: true, ...src(ctx) }), made = ids.map((id) => store.peek(id)); if (!made.length) return { message: '那段時間已經有事了，照你說的先跳過。', data: { created: false } };
  if (args.linkedNotes || args.linkedTasks || args.linkedProjects) made.slice(0, 1).forEach((e) => [...(args.linkedNotes || []), ...(args.linkedTasks || []), ...(args.linkedProjects || [])].forEach((to) => store.peek(to) && !store.peek(e.id).links?.some((l) => l.to === to) && store.link(e.id, to, '相關')));
  const was = forms[0], now = made[0], moved = was.start && !now.recurrence && localTime(now.startAt) !== was.start, off = Object.keys(now.overrides || {}).length;
  return { message: made.length > 1 ? `已新增 ${made.length} 個日程：\n${lines(made.map((e) => `${titleOf(e)}　${sayWhen(e)}`))}` : `已新增${name(now)}，${sayWhen(now)}${now.recurrence ? `（${sayRule(now)}）` : ''}${moved ? '，避開了原本撞到的時間' : off ? `，其中 ${off} 次撞到，另外找了空檔` : ''}`, ids, data: made.map(({ id, title, startAt, endAt }) => ({ id, title, startAt, endAt })), open: `#/calendar/${localDay(now.startAt)}` };
}
const batchForms = (args) => (args.events?.length ? args.events.map((e) => ({ ...formOf(e), conflict: 'keep' })) : readText(args.text || fail('要給日程清單或一段文字。'), {}).forms.filter((f) => f.title && f.date && (f.allDay || f.start)).map((f) => ({ ...f, conflict: 'keep' })));
async function create_batch_events(args, ctx) {
  const forms = batchForms(args); if (!forms.length) fail('沒有找到可以新增的日程。每一筆要有名稱、日期和時間。');
  if (byUser(ctx) && !ctx?.quiet && args.text) { const ids = await openCreate({ text: args.text }); return { message: '', ids }; }
  const ids = await createForms(forms, { quiet: true, ...src(ctx) }); return { message: `已新增 ${ids.length} 個日程。`, ids, open: `#/calendar/${forms[0].date}` };
}

// ---------- 讀 ----------
async function get_event(args, ctx) {
  const o = await which(args, ctx, { near: true }), e = o.event, facts = [sayWhen(o), e.location && `在 ${e.location}`, e.participants?.length && `和 ${e.participants.map((p) => p.name).join('、')}`, e.checklist?.length && `要準備：${e.checklist.map((c) => c.title).join('、')}`, e.description].filter(Boolean);
  const { links, version, ...data } = e; return { message: `${name(o)}\n${lines(facts)}`, data: { ...data, date: o.originalDate, startAt: o.startAt, endAt: o.endAt }, ids: [e.id], open: `#/calendar/${o.date}/${e.id}` };
}
const wordsIn = (e) => [e.title, e.location, e.description, ...(e.participants || []).map((p) => p.name), ...(e.checklist || []).map((c) => c.title), ...(e.tags || [])];
// 「下一堂課」「今天有幾場會議」說的是一種事，不是名稱裡一定有這個字
const SORT = [[/^(?:上課|課程?|堂課)$/, (e) => !!e.courseId || /課/.test(e.title || '')], [/^(?:開會|會議?|場會議)$/, (e) => /會議|開會|[週周月例晨早晚大]會|(?:讀書|說明|檢討|討論|籌備|家長|同學)會/.test(e.title || '')]];
const isAbout = (e, q) => { const s = SORT.find(([re]) => re.test(q)); return has(wordsIn(e), q) || !!s?.[1](e); };
function search_events({ query, from = today(), to, category, status, upcoming, limit = 30 }) {
  const q = String(query || '').trim(), until = to && to >= from ? to : addDays(from, q ? 180 : 7); let l = occurrences(from, until, { all: true }).filter((o) => (status ? o.event.status === status : o.event.status !== 'cancelled') && (!category || o.event.category === category) && (!q || isAbout(o.event, q)));
  if (upcoming) l = l.filter((o) => (o.allDay ? o.endAt >= today() : Date.parse(o.endAt) > Date.now())); const some = l.slice(0, Math.max(1, limit)), range = from === until ? sayDay(from) : `${sayDay(from, { plain: true })} 到 ${sayDay(until, { plain: true })}`;
  if (!l.length) return { message: q ? `${range}沒有和「${query}」有關的日程。` : `${range}沒有排事情。`, data: [] };
  return { message: some.length === 1 ? `${name(some[0])}${sayWhen(some[0])}${some[0].event.location ? `，在 ${some[0].event.location}` : ''}` : `${range}有 ${l.length} 個日程：\n${lines(some.map((o) => `${sayWhen(o)}　${titleOf(o.event)}${o.event.location ? `（${o.event.location}）` : ''}`))}`, data: some.map(brief), ids: [...new Set(some.map((o) => o.event.id))], open: `#/calendar/${some[0].date}` };
}
function find_free_slots({ durationMinutes = defaultLength(), from = today(), to, after, before, avoidWeekend, limit = 5 }) {
  const a = from < today() ? today() : from, b = to && to >= a ? to : addDays(a, 6), need = Math.max(5, durationMinutes), l = freeSlots(busyList(a, b), scheduleOpts({ now: nowISO(), from: a, to: b, durationMin: need, limit, constraints: { avoidWeekdays: avoidWeekend ? [6, 7] : [], notBefore: after, notAfter: before } }));
  return { message: l.length ? `這些時間有 ${fmtDuration(need)}的空檔：\n${lines(l.map((s) => `${sayDay(localDay(s.startAt))} ${saySpan(s.startAt, s.endAt)}${s.reasons?.[0] ? `（${s.reasons[0]}）` : ''}`))}` : `這段時間沒有連續 ${fmtDuration(need)}的空檔。可以縮短一點，或往後幾天找。`, data: l.map(({ startAt, endAt, reasons }) => ({ startAt, endAt, reasons })) };
}
function detect_conflicts({ from = today(), to, startAt, endAt }) {
  if (startAt) { const s = spanOf({ startAt, endAt }), { hits } = clashOf({ ...s, title: '想排的時間' }), places = hits.length ? placesFor({ ...s, title: '' }) : []; return { message: hits.length ? `會撞到${hits.map((h) => `「${h.title}」（${h.span}）`).join('、')}。${places.length ? `可以改到：${placeText(places)}` : ''}` : `${sayDay(localDay(s.startAt))} ${saySpan(s.startAt, s.endAt)} 是空的。`, data: { conflicts: hits.map((h) => ({ title: h.title, date: h.date, minutes: h.minutes, span: h.span })), suggestions: places.map(({ startAt: a, endAt: b, why }) => ({ startAt: a, endAt: b, why })) } }; }
  const b = to && to >= from ? to : addDays(from, 13), l = conflicts(busyList(from, b), { tz: calTz() }); return { message: l.length ? `有 ${l.length} 處撞到：\n${lines(l.map((c) => `${sayDay(localDay(c.b.startAt))}　${c.text}`))}` : `${sayDay(from)} 到 ${sayDay(b)} 都沒有撞到。`, data: l.map((c) => ({ a: brief2(c.a), b: brief2(c.b), minutes: c.minutes, move: c.move })), ...(l.length ? { open: `#/calendar/${localDay(l[0].b.startAt)}` } : null) };
}
const brief2 = (o) => ({ id: (o.event || o).id, title: titleOf(o.event || o), startAt: o.startAt, endAt: o.endAt });
async function suggest_schedule({ items, text, from, days = 7, maxBlock }, ctx) {
  const { readItems, planOf } = await import('./plan/split.mjs'), list = (items || (text ? readItems(text) : [])).map((x) => ({ title: x.title, minutes: Math.max(15, x.minutes || 60), due: x.deadline ? localDay(x.deadline) : x.due || null, taskId: x.taskId })); if (!list.length) fail('要說有哪些事、各要多久，例如「企劃書 6 小時，週五前」。');
  if (byUser(ctx) && !ctx?.quiet) { const ids = (await openPlan('split', { items: list, date: from })) || []; return { message: '', ids }; }
  const a = from && from > today() ? from : today(), plans = planOf(list, { from: a, to: addDays(a, Math.max(1, days) - 1), maxBlock: maxBlock || Math.max(120, ...list.map((x) => x.maxBlock || 0)) });
  return { message: `有 ${plans.length} 種排法，還沒建立：\n${plans.map((p) => `${p.name}：${p.desc}\n${lines(p.items.map((x) => `${sayDay(x.date)} ${saySpan(x.startAt, x.endAt)}　${x.draft.title}`), 8)}${p.failed.length ? `\n排不進去：${p.failed.map((x) => x.draft.title).join('、')}` : ''}`).join('\n\n')}`, data: plans.map((p) => ({ id: p.id, name: p.name, desc: p.desc, items: p.items.map((x) => ({ title: x.draft.title, startAt: x.startAt, endAt: x.endAt })), failed: p.failed.map((x) => ({ title: x.draft.title, why: x.why })) })) };
}

// ---------- 改 ----------
// 新的時間撞到別的：有得問就問；沒得問就先不動，把空檔列出來。{ to } 可以改到這裡；{ out } 停下來，要回的話
async function settleMove(o, to, { scope, onConflict = 'ask' }, ctx) {
  const { hits } = to.allDay || onConflict === 'keep' ? { hits: [] } : clashOf({ ...o.event, ...to, recurrence: scope === 'one' ? null : to.recurrence ?? o.event.recurrence }, { exclude: o.key }); if (!hits.length) return { to };
  const places = placesFor({ ...o.event, ...to, recurrence: null }, { exclude: o.key }), about = `${sayStart(to.startAt)} 和「${hits[0].title}」撞到了。`; if (onConflict === 'find_free' && places.length) return { to: { ...places[0], allDay: false } };
  if (!ctx?.ask) return { out: { message: `${about}還沒改。${places.length ? `可以改到：${placeText(places)}` : ''}`, data: { changed: false, suggestions: places.map(({ startAt: a, endAt: b, why }) => ({ startAt: a, endAt: b, why })) } } };
  const v = val(await ctx.ask(`${about}要怎麼排？`, [...places.map((p) => ({ label: `改到 ${sayStart(p.startAt)}`, value: p.startAt })), { label: '還是改到這裡', value: 'keep' }, { label: '先不要', value: 'no' }])), p = places.find((x) => x.startAt === v); return p ? { to: { ...p, allDay: false } } : v === 'keep' ? { to } : { out: stop() };
}
const edited = (o, changes, scope, title, ctx) => editEvent(o, changes, { scope, label: title, ...src(ctx) }) || fail('這一次已經不在了。');
async function update_event({ changes, scope, ...w }, ctx) {
  const o = await which(w, ctx), c = withHolidays(fieldsOf(changes || {}, o), o); if (!Object.keys(c).length) fail('沒有說要改什麼。'); const s = await scopeOf(o, scope, ctx, 'recurrence' in c || 'exceptionDates' in c ? 'all' : null); if (!s) return stop();
  if (c.startAt && ctx?.ask && (c.startAt !== o.startAt || c.endAt !== o.endAt)) { const r = await settleMove(o, c, { scope: s }, ctx); if (r.out) return r.out; Object.assign(c, { startAt: r.to.startAt, endAt: r.to.endAt }); }
  await snapshot(o.event.id, '修改之前'); const r = edited(o, c, s, `修改${name(o)}`, ctx), t = c.startAt ? `，改到 ${sayWhen({ ...c })}` : ''; return { message: `已修改${name(o)}${t}`, ids: [r.id], open: `#/calendar/${localDay(c.startAt || o.startAt)}/${r.id}` };
}
async function delete_event({ scope, ...w }, ctx) {
  const o = await which(w, ctx), s = await scopeOf(o, scope, ctx); if (!s) return stop(); await snapshot(o.event.id, '刪除之前'); dropEvent(o, { scope: s, label: `刪除${name(o)}`, ...src(ctx) });
  return { message: s === 'one' && isSeries(o.event) ? `已刪除${name(o)}${sayDay(o.originalDate)}這一次` : s === 'following' ? `已刪除${name(o)}${sayDay(o.originalDate)}起的每一次` : `${name(o)}已移到垃圾桶`, ids: [o.event.id] };
}
// 沒說改到什麼時候：最近的空檔。預覽和真的執行算的是同一個
function newTime(o, { startAt, endAt }) { if (startAt || endAt) return spanOf({ startAt, endAt }, o); const p = placesFor({ ...o.event, startAt: o.startAt, endAt: o.endAt, recurrence: null, title: titleOf(o.event) }, { limit: 1, exclude: o.key })[0]; return p ? { startAt: p.startAt, endAt: p.endAt, allDay: false, why: p.why } : null; }
async function reschedule_event({ startAt, endAt, scope, onConflict = 'ask', ...w }, ctx) {
  const o = await which(w, ctx); if (o.event.locked) fail(`${name(o)}鎖住了，要先解鎖才能改時間。`); let to = newTime(o, { startAt, endAt }); if (!to) fail('接下來七天都找不到合適的空檔，直接說要改到什麼時候。');
  if (byUser(ctx) && !ctx?.quiet) { const r = await moveEvent(o, to, { scope }); return { message: '', ids: r ? [r.id] : [], data: { changed: !!r } }; } const s = await scopeOf(o, scope, ctx); if (!s) return stop();
  if (startAt) { const r = await settleMove(o, to, { scope: s, onConflict }, ctx); if (r.out) return r.out; to = r.to; }
  await snapshot(o.event.id, '改時間之前'); const r = edited(o, { startAt: to.startAt, endAt: to.endAt, allDay: !!to.allDay }, s, `移動${name(o)}`, ctx); return { message: `${name(o)}改到 ${sayWhen(to)}${to.why ? `（${to.why}）` : ''}`, ids: [r.id], open: `#/calendar/${localDay(to.startAt)}` };
}
async function set_reminders({ reminders, scope, ...w }, ctx) { const o = await which(w, ctx), l = (reminders || []).map((r) => ({ channel: 'notification', ...r, offsetMinutes: Math.round(r.offsetMinutes ?? 15) })), r = edited(o, { reminders: l }, scope || (isSeries(o.event) ? 'all' : 'one'), `改${name(o)}的提醒`, ctx); return { message: l.length ? `${name(o)}會在${l.map((x) => sayRemind(x.offsetMinutes)).join('、')}提醒` : `${name(o)}不提醒`, ids: [r.id] }; }
const mark = (fn, text) => async (w, ctx) => { const o = await which(w, ctx, { past: true }), r = fn(o, { quiet: true, ...src(ctx) }); if (!(r?.r || r)) fail('這一次已經不在了。'); return { message: text(o), ids: [o.event.id] }; };
async function snooze_event({ minutes = 10, ...w }, ctx) { const o = await which(w, ctx); if (o.allDay) fail('整天的日程不能延後幾分鐘，改移到別天。'); const r = act.snooze(o, Math.max(1, minutes), { quiet: true, ...src(ctx) }); return { message: r.moved ? `${name(o)}改到 ${saySpan(r.startAt, r.endAt)}` : `${localTime(r.at)} 再提醒，${name(o)}的時間沒有改`, ids: [o.event.id], ...(r.undo && !r.moved ? { undo: () => store.undoStep(r.undo) } : null) }; }
const BACK = { note: 'linkedNotes', task: 'linkedTasks', project: 'linkedProjects' };
async function link_event_object({ objectId, objectQuery, rel = '相關', ...w }, ctx) {
  const o = await which(w, ctx); let x = objectId && store.peek(objectId); if (!x && objectQuery) { const { search } = await import('../../core/search.mjs'), l = (await search(objectQuery, { limit: 5 })).map((r) => r.object).filter((y) => y && y.id !== o.event.id); if (l.length > 1 && ctx?.ask) { const v = val(await ctx.ask('要連哪一個？', l.map((y) => ({ label: titleOf(y), value: y.id })))); x = l.find((y) => y.id === v); } else x = l[0]; }
  if (!x) fail(objectQuery ? `找不到「${objectQuery}」。` : '要說連到哪一個。'); const k = BACK[x.kind];
  store.tx(`把${name(o)}連到「${titleOf(x)}」`, () => { store.link(o.event.id, x.id, rel); if (k) store.update(o.event.id, (e) => { e[k] = [...new Set([...(e[k] || []), x.id])]; }); }, src(ctx)); return { message: `${name(o)}已連到「${titleOf(x)}」`, ids: [o.event.id, x.id] };
}
async function sync_calendar({ calendarId } = {}, ctx) {
  const { links, syncAll, doneText } = await import('./sync/run.mjs'); if (!links().length) { if (byUser(ctx)) { openExtra('sync'); return { message: '還沒有要同步的日曆，先選一個。' }; } fail('還沒有要同步的日曆。到「日曆的匯入與同步」加訂閱網址，或連接 Google 日曆、CalDAV。'); }
  const r = await syncAll({ calendarId }); if (r.errors.length === r.count) fail(r.errors.map((e) => `${e.name}：${e.message}`).join('；')); return { message: `同步好了，${doneText(r)}。${r.conflicts ? `有 ${r.conflicts} 筆兩邊都改過，到同步頁選要留哪個。` : ''}${r.errors.map((e) => `${e.name}沒有成功：${e.message}`).join('')}`, data: r };
}
function lastChange(id) { return store.history().find((h) => h.ids.some((x) => (id ? x === id : store.peek(x)?.kind === 'event'))); }
function undo_event_change({ id }) { const h = lastChange(id) || fail('沒有可以復原的日程修改。關掉再打開之後，改用日程「更多」裡的歷史。'); store.undoStep(h.id); return { message: `已復原：${h.label}`, ids: h.ids, data: { label: h.label, at: h.at } }; }

// ---------- 畫面上做得到的其他動作 ----------
async function plan_backward({ title, deadline, stages }, ctx) {
  const m = await import('./plan/backward.mjs'), list = m.planBackward({ title, deadline, stages: stages?.length ? stages : m.STAGES.report[1].map(([t, h]) => ({ title: t, hours: h })) }); if (!list.some((x) => x.startAt)) fail('到那天之前排不進去。把時數改少，或把日期往後一點。');
  const ids = await m.createBackward(list, { title, deadline: localDay(deadline), final: true }); return { message: `「${title}」已往回排好 ${ids.length} 個時間塊：\n${lines(list.filter((x) => x.startAt).map((x) => `${sayStart(x.startAt)}　${x.title}`))}`, ids };
}
async function awayPlan({ from, until }) { const { planAway } = await import('./plan/rearrange.mjs'), tz = calTz(), a = stamp(from, tz), b = stamp(until, tz); if (!a || !b || a.length === 10 || b.length === 10 || Date.parse(b) <= Date.parse(a)) fail('要說清楚從幾點到幾點沒空。'); return planAway({ from: a, until: b }); }
async function rearrange_schedule(args, ctx) {
  if (byUser(ctx) && !ctx?.quiet) { const a = isoToZoned(args.from, calTz()), b = isoToZoned(args.until, calTz()); await openPlan('rearrange', { date: a?.date, from: a?.time, until: b?.time }); return { message: '' }; } const r = await awayPlan(args); if (!r.moves.length) return { message: r.summary || '這段時間沒有可以挪的。', data: { moved: 0 } };
  const { applyMoves } = await import('./extras/chain.mjs'); applyMoves(r.moves, `重新安排 ${r.moves.length} 件`); return { message: `已挪 ${r.moves.length} 件：\n${lines(r.moves.map((m) => `${m.title}　改到 ${sayStart(m.to.startAt)}`))}${r.kept.some((k) => k.blocked) ? `\n固定的沒有動：${r.kept.filter((k) => k.blocked).map((k) => k.title).join('、')}` : ''}`, ids: r.moves.map((m) => m.id) };
}
const shiftList = ({ query, from = today(), to }) => occurrences(from, to && to >= from ? to : addDays(from, query ? 180 : 6)).filter((o) => !o.event.locked && o.event.status !== 'done' && has(titleOf(o.event), query));
async function shift_events(args, ctx) {
  const { days = 0, minutes = 0 } = args, l = shiftList(args); if (!days && !minutes) fail('要說往前還是往後挪多久。'); if (!l.length) fail('這段時間沒有符合的日程。'); if (l.length > 300) fail(`一共有 ${l.length} 個，太多了，先縮小日期範圍。`);
  const { shiftMany } = await import('./plan/batch.mjs'); shiftMany(l, { days, minutes }); return { message: `已把 ${l.length} 個日程${days + minutes / 1440 > 0 ? '往後' : '往前'}挪 ${days ? `${Math.abs(days)} 天` : fmtDuration(Math.abs(minutes))}`, ids: [...new Set(l.map((o) => o.event.id))] };
}
async function copy_events({ id, from = today(), days = 1, to }, ctx) { const { copyOne, copyRange } = await import('./extras/copy.mjs'), ids = id ? await copyOne(candidates({ id })[0], [to], src(ctx)) : await copyRange({ from, days, to }, src(ctx)); if (!ids.length) fail('那幾天沒有日程可以複製。'); return { message: `已複製 ${ids.length} 個日程到 ${sayDay(to)}`, ids, open: `#/calendar/${to}` }; }
async function review_schedule({ from = addDays(today(), -6), to = today() }) { const { statsOf } = await import('./extras/review.mjs'), r = statsOf(from, to); return { message: r.text, data: r }; }
function schedule_capacity({ from = today(), days = 7 }) { const l = loadOn(from, addDays(from, Math.min(60, Math.max(1, days)) - 1)); return { message: lines(l.map((d) => `${sayDay(d.date)}　${d.busyMinutes ? `排了 ${fmtDuration(d.busyMinutes)}，${d.level}` : '沒有排事情'}`), 31), data: l.map(({ date, busyMinutes, freeMinutes, level, count }) => ({ date, busyMinutes, freeMinutes, level, count })) }; }
async function export_calendar(args) {
  const { saveICS } = await import('./sync/ics.mjs'), r = saveICS(args); if (!r.count) fail('這段時間沒有日程可以匯出。');
  const more = args.full ? '。裡面是完整內容，給你自己用的，不要傳給別人' : r.hidden ? `。${r.hidden}。要給自己用的完整版，說「匯出完整的行事曆給我自己用」` : '';
  return { message: `已匯出 ${r.count} 個日程：${r.name}${more}`, data: { count: r.count, name: r.name } };
}
async function import_calendar({ ics }, ctx) { const m = await import('./sync/ics.mjs'), r = m.readICS(ics); if (!r.rows.length) fail('裡面沒有日程。'); const fresh = r.rows.filter((x) => x.kind !== 'same'), ids = m.addRows(fresh, src(ctx)); return { message: `已匯入 ${ids.length} 個日程${r.rows.length > fresh.length ? `，略過 ${r.rows.length - fresh.length} 個一樣的` : ''}`, ids }; }
async function travel_mode({ timezone }) { const m = await import('./extras/travel.mjs'); if (!timezone) { m.endTravel(); return { message: '旅行模式結束，回到平常的時區。' }; } if (!isTz(timezone)) fail(`沒有「${timezone}」這個時區。`); m.startTravel(timezone); return { message: `旅行模式開始，日程改用${m.placeName(timezone)}的時間。` }; }

export const run = {
  create_event, create_batch_events, get_event, search_events, find_free_slots, detect_conflicts, suggest_schedule, update_event, delete_event, reschedule_event, set_reminders,
  start_event: mark((o, x) => act.start(o, { ...x, open: false }), (o) => `開始${name(o)}`), complete_event: mark(act.finish, (o) => { const n = act.nextInChain(o.event); return `${name(o)}完成了${n ? `，接著可以做${name(n)}` : ''}`; }), cancel_event: mark(act.cancel, (o) => `${name(o)}${isSeries(o.event) ? sayDay(o.originalDate) + ' ' : ''}這一次取消了`),
  snooze_event, link_event_object, sync_calendar, undo_event_change, plan_backward, rearrange_schedule, shift_events, copy_events, review_schedule, schedule_capacity, export_calendar, import_calendar, travel_mode
};

// ---------- 執行前先看 ----------
const NAMES = { title: '名稱', startAt: '時間', description: '備註', category: '分類', priority: '優先', flexibility: '彈性', recurrence: '重複', exceptionDates: '跳過的日期', skipHolidays: '國定假日跳過', location: '地點', url: '連結', participants: '參加的人', reminders: '提醒', followUp: '追蹤', checklist: '準備', calendarId: '行事曆', visibility: '誰看得到', locked: '鎖定', linkedNotes: '筆記', linkedTasks: '待辦', linkedProjects: '專案' };
const show = (k, x) => { const v = x[k]; if (k === 'startAt') return sayWhen(x); if (v === null || v === undefined || v === '' || v.length === 0) return '沒有'; if (k === 'recurrence') return sayRepeat(v); if (k === 'category') return CATS.find((c) => c.v === v)?.label || v; if (k === 'reminders') return v.map((r) => sayRemind(r.offsetMinutes)).join('、'); if (k === 'calendarId') return titleOf(store.peek(v)); if (k === 'exceptionDates') return skippedDays(x).map((d) => sayDay(d, { plain: true })).join('、') || '沒有'; if (k === 'followUp' || k === 'locked' || k === 'skipHolidays') return (v.enabled ?? v) ? '開' : '關'; if (Array.isArray(v)) return v.map((i) => i.title || i.name || titleOf(store.peek(i)) || i).join('、'); return String(v); };
const one = (fn) => async (args) => { const l = candidates(args); return l.length > 1 ? `有 ${l.length} 個符合，執行時會先問是哪一個。\n${lines(l.map(label), 6)}` : fn(l[0], args); }, times = (o, scope) => (isSeries(o.event) ? { one: `（只有 ${sayDay(o.originalDate)}）`, following: `（${sayDay(o.originalDate)} 起）`, all: '（全部）' }[scope] || '（重複的，會先問動哪幾次）' : '');
const state = (to) => one((o) => [{ title: titleOf(o.event), before: STATUS[o.event.status] || '還沒開始', after: to }]);
const moves = (l) => l.map((m) => ({ title: m.title, before: sayWhen(m.from), after: sayWhen(m.to) }));
export const preview = {
  create_event: (a) => { const l = formsFrom(a); return l.map((f) => { const { hits } = clashOf(f), q = asksOf(f)[0]; return `會新增「${f.title}」${whenOf(f)}${q ? `。還要問：${q.text}` : ''}${hits.length ? `。會和「${hits[0].title}」撞到` : ''}`; }).join('\n'); },
  create_batch_events: (a) => { const f = batchForms(a); return f.length ? `會新增 ${f.length} 個日程：\n${lines(f.map((x) => `${x.title}　${whenOf(x)}${clashOf(x).hits.length ? '（和別的撞到）' : ''}`), 20)}` : '沒有找到可以新增的日程。'; },
  update_event: one((o, a) => { const c = fieldsOf(a.changes || {}, o), now = { ...o.event, startAt: o.startAt, endAt: o.endAt, allDay: o.allDay }; return Object.keys(c).filter((k) => NAMES[k]).map((k) => ({ title: `${titleOf(o.event)}・${NAMES[k]}${times(o, a.scope)}`, before: show(k, now), after: show(k, { ...now, ...c }) })); }),
  delete_event: one((o, a) => `會把${label(o)}移到垃圾桶${times(o, a.scope)}。30 天內都能還原。`),
  reschedule_event: one((o, a) => { const to = newTime(o, a); return to ? [{ title: titleOf(o.event) + times(o, a.scope), before: sayWhen(o), after: sayWhen(to) + (to.why ? `（${to.why}）` : '') }] : '接下來七天都找不到合適的空檔。'; }),
  set_reminders: one((o, a) => [{ title: `${titleOf(o.event)}・提醒`, before: show('reminders', o.event), after: show('reminders', { reminders: a.reminders }) }]),
  start_event: state('進行中'), complete_event: state('已完成'), cancel_event: one((o) => [{ title: titleOf(o.event), before: sayWhen(o), after: `已取消${times(o, 'one')}` }]), snooze_event: one((o, a) => `${name(o)}延後 ${a.minutes || 10} 分鐘。${['flexible', 'tentative'].includes(o.event.flexibility) && !o.event.locked ? '日程會往後挪。' : '這是固定的時間，只會晚一點再提醒。'}`),
  link_event_object: one((o, a) => `把${name(o)}連到${a.objectId ? `「${titleOf(store.peek(a.objectId)) || '找不到的內容'}」` : `「${a.objectQuery || ''}」`}。`),
  sync_calendar: async () => { const { links } = await import('./sync/run.mjs'), l = links(); return l.length ? `會連到：\n${lines(l.map((x) => `${titleOf(store.peek(x.calendarId)) || x.remote?.name || '日曆'}（${x.service === 'feed' ? new URL(x.url).host + '，只讀進來' : x.twoWay ? '兩邊互相更新，這裡改過的會送過去' : '只讀進來'}）`))}` : '還沒有要同步的日曆。'; },
  undo_event_change: (a) => { const h = lastChange(a.id); return h ? `會復原：${h.label}` : '沒有可以復原的修改。'; },
  plan_backward: async ({ title, deadline, stages }) => { const m = await import('./plan/backward.mjs'), l = m.planBackward({ title, deadline, stages: stages?.length ? stages : m.STAGES.report[1].map(([t, h]) => ({ title: t, hours: h })) }).filter((x) => x.startAt); return l.length ? `會排進 ${l.length} 個時間塊：\n${lines(l.map((x) => `${sayStart(x.startAt)}　${x.title}`), 20)}` : '到那天之前排不進去。'; },
  rearrange_schedule: async (a) => { const r = await awayPlan(a); return r.moves.length ? moves(r.moves) : r.summary || '這段時間沒有可以挪的。'; },
  shift_events: async (a) => { const { shifted } = await import('./plan/batch.mjs'), l = shiftList(a); return l.length ? moves(l.slice(0, 50).map((o) => ({ title: titleOf(o.event), from: o, to: shifted(o, a) }))) : '這段時間沒有符合的日程。'; },
  copy_events: async ({ id, from = today(), days = 1, to }) => { const l = id ? candidates({ id }) : occurrences(from, addDays(from, days - 1)); return `會複製 ${l.length} 個到 ${sayDay(to)}：\n${lines(l.map((o) => titleOf(o.event)))}`; },
  import_calendar: async ({ ics }) => { const { readICS } = await import('./sync/ics.mjs'), r = readICS(ics), f = r.rows.filter((x) => x.kind !== 'same'); return f.length ? `會匯入 ${f.length} 個：\n${lines(f.map((x) => `${x.event.title}　${sayWhen(x.event)}`), 20)}` : '裡面的都已經有了。'; },
  travel_mode: async ({ timezone }) => { const { placeName } = await import('./extras/travel.mjs'); return [{ title: '看日程的時區', before: placeName(calTz()), after: timezone ? placeName(timezone) : placeName(settings.peek('cal.travel', {}).home || calTz()) }]; }
};
