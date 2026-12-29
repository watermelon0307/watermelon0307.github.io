// 一句話 ↔ 日程、待辦。快速記錄、收件箱、待辦的輸入列、日曆的快速新增、芝芝都從這裡走，規則只有一份。
//
// readLine(text, ctx)   → { items:[{ kind:'event'|'task', args, ask, score, text }], idea, tags }　　idea＝比較像想法，不是要做的事
// readAs('task'|'event', text, ctx) → 指定種類時的工具參數
// eventData(args)       → 可以直接存的日程；taskData(args) → 可以直接存的待辦（args 是工具參數，模型和表單給的都收）
// changesOf(o, args)    → 把「改成幾點、延後多久」換成要更新的欄位
// findTarget(target)    → 「明天的會議」是哪一筆 { kind, o, score }
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, atISO, dateOf, timeOf, hm, mins, diffDays, diffMinutes, fmtDate, fmtRange, fmtRelDay, fmtDuration } from '../../core/time.mjs';
import { calTz, occurrences, occurrenceByKey, isTaskOpen } from '../../core/agenda.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { parseSchedule, parseWhen } from '../../nl/index.mjs';
import { zonedToISO, isoToZoned } from '../../cal/tz.mjs';
import { isDate } from '../../cal/day.mjs';
import { alignStart } from '../../cal/recur.mjs';
import { normalizeRule } from '../../cal/rule.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]?\d|2[0-3]):[0-5]\d$/, pad = (t) => (t.length === 4 ? '0' + t : t);
export const context = (extra) => ({ ...nlContext(), tz: calTz(), ...extra });

// ── 讀懂一句話 ──
// 沒有時間、又像是在想事情的句子，不要硬變成待辦
const IDEA = /^(如果|要是|假如|為什麼|為何|怎麼會|是不是|會不會|有沒有可能|突然|原來|發現|覺得|好像|感覺|靈感|點子|想法|想到|想像)|^(想|想要|好想)(做|寫|畫|拍|弄|設計)(一|個|款|本|首)|[？?]\s*$/;
const DOING = /^(記得|別忘|不要忘|要|得|需要|去|先)|^(買|寫|交|繳|打|回|寄|約|訂|整理|準備|洗|拿|送|修|查|看|讀|練|複習|預習|完成|做|改|更新|聯絡|問|找|丟|倒|搬|退|還|領|預約|報名|申請|填|印|影印|掃|拖|收|晾|煮|備份|上傳|下載|安裝|設定|設計|畫|剪|錄|拍|發|貼|討論|確認|檢查|測試|處理|安排|規劃|報告|付|匯款|轉帳|存|換|加|刪|列|念|背|運動|澆|餵|遛|接|載|開會|call|email|buy|send|pay|book|fix|write|finish)/i;
const TAG = /(^|\s)[#＃]([\p{L}\p{N}_\-/]+)/gu;
let last = null;
// 從某一天點進來時，只說「晚上八點」就是那天的晚上八點；自己說了哪一天才聽他的。
// 引擎會把只有時間的算成今天，所以拿那一天當成今天再讀一次：結果跟著跑的就是沒說哪天
function saysDay(text, { date, now }) { if (/今[天日晚早晨夜]/.test(text)) return true; const real = context(now ? { now } : {}), a = parseWhen(text, real)?.date; if (!a) return false; return parseWhen(text, { ...real, now: `${date}T00:00:00${String(real.now).slice(19)}` })?.date !== date || a === date; }
export function readLine(text, extra) {
  // 同一句話跨過午夜、改了時區或預設提醒時間，都要按新的當地時間重讀。
  const ctx = context(extra), key = JSON.stringify([text, ctx.now, ctx.date, ctx.tz, ctx.prefs, ctx.weekStart]);
  if (last?.key === key) return last.value;
  const tags = [], clean = text.replace(TAG, (_, a, t) => { tags.push(t); return a; }).trim(), r = parseSchedule(clean, ctx), dated = !!parseWhen(clean, ctx), day = extra?.date && !saysDay(clean, extra) ? extra.date : null;
  const idea = IDEA.test(clean) && !(dated && /[點点:：]\s*\d|\d\s*[點点:：]/.test(clean)), items = idea ? [] : r.items.map((d, i) => {
    const kind = d.kind === 'event' ? 'event' : 'task', args = kind === 'event' ? eventArgs(d, ctx) : taskArgs(d, ctx);
    const ask = r.questions.filter(q => q.item === i).map(q => questionFor(kind, args, q, ctx));
    if (tags.length) args.tags = tags; if (day && kind === 'event' && d.date !== day) { if (args.endDate) args.endDate = addDays(day, diffDays(d.date || day, args.endDate)); args.date = day; ask.splice(0, ask.length, ...ask.filter((q) => q.field !== 'date')); } if (day && kind === 'task') args.due = day;
    const score = kind === 'event' ? Math.min(0.96, d.confidence) : d.kind === 'reminder' ? 0.95 : args.due ? Math.max(0.86, d.confidence) : DOING.test(clean) ? 0.78 : 0.5;
    return { kind, args, ask: ask.length ? ask : null, score, text: clean };
  });
  last = { key, value: { items, idea, tags, dated } }; return last.value;
}
// 使用者自己說了這是待辦或日程：照那一種讀，規則猜成另一種也換過來；看不懂就整句當標題
function convert(kind, it, day) {
  const a = it.args;
  if (it.kind === kind) return a;
  return put(kind === 'task' ? { title: a.title, due: a.date, dueTime: a.start, estimate: a.durationMin, repeat: a.recurrence, category: a.category !== 'other' && a.category, note: [a.location && '地點：' + a.location, a.people?.length && '和 ' + a.people.join('、')].filter(Boolean).join('\n'), tags: a.tags }
    : { title: a.title, date: a.due || day || today(), start: a.dueTime, allDay: !a.dueTime, durationMin: a.estimate, recurrence: a.repeat, category: a.category, priority: a.priority, note: a.note, reminders: a.reminders, checklist: a.checklist, tags: a.tags });
}
// 一句話可能有多項日程。切換類型時每一項都要保留，時間選項也要套用到對應的欄位。
export function readItemsAs(kind, text, extra) {
  const v = readLine(text, extra), items = v.items, day = extra?.date;
  if (!items.length) {
    const title = text.replace(TAG, ' ').trim().split('\n')[0].trim() || text;
    const args = put(kind === 'task' ? { title, due: day, tags: v.tags } : { title, date: day || today(), allDay: true, tags: v.tags });
    return [{ kind, args }];
  }
  return items.map(item => {
    // 單行標題若被完整判讀成時間（例如「今天的安排」），仍要有可辨認的名稱。
    const it = items.length === 1 && !item.args.title && text.trim()
      ? { ...item, args: { ...item.args, title: text.trim() } } : item;
    if (it.kind === kind) return it;
    const args = convert(kind, it, day);
    const ask = it.ask?.map(q => questionFor(kind, args, q, context(extra)));
    return { kind, args, ask };
  });
}
export function readAs(kind, text, extra) {
  return readItemsAs(kind, text, extra)[0].args;
}
// 待辦的日期和時間是 due、dueTime，日程才用 date、start。從工具列改種類時也要轉換選項。
const fieldsFor = {
  task: { date: 'due', start: 'dueTime', recurrence: 'repeat' },
  event: { due: 'date', dueTime: 'start', repeat: 'recurrence' }
};
// 日期問題只接受日期，避免把單獨的「下午三點」當作今天。日期與時間皆以原問題的當地時間解讀。
function readAnswer(input, raw, ctx, options) {
  if (typeof raw !== 'string') return;
  const value = raw.trim();
  if (!value || value.length > 64) return;
  if (input === 'date' && DATE.test(value)) return isDate(value) ? value : undefined;
  if (input === 'time') {
    if (TIME.test(value)) return pad(value);
    if (/^(allDay|全天|整天)$/.test(value) && options?.some(o => o.value === 'allDay')) return 'allDay';
  }
  const w = parseWhen(value, ctx);
  if (!w || w.span[0] !== 0 || w.span[1] !== value.length || w.range || w.recurrence) return;
  if (input === 'date') return !w.time && isDate(w.date) ? w.date : undefined;
  return TIME.test(w.time) ? pad(w.time) : undefined;
}
function questionFor(kind, args, q, ctx) {
  const field = fieldsFor[kind][q.field] || q.field;
  let apply;
  if (field === 'date' && args.date && args.endDate) {
    // 跨日行程更換起始日時，結束日也移動相同天數，保留原來的長度。
    const days = diffDays(args.date, args.endDate);
    apply = (a, date) => { a.endDate = addDays(date, days); };
  } else if (field === 'start') {
    apply = (a, time) => {
      if (time === 'allDay') { a.allDay = true; delete a.start; delete a.end; }
      else delete a.allDay;
    };
  } else if (field === 'dueTime') {
    apply = (a, time) => { if (time === 'allDay') delete a.dueTime; };
  }
  const out = { field, text: q.text, options: q.options, apply };
  if (field === 'date' || field === 'due' || field === 'start' || field === 'dueTime') {
    out.input = field === 'date' || field === 'due' ? 'date' : 'time';
    out.readAnswer = v => readAnswer(out.input, v, ctx, out.options);
    out.retry = out.input === 'date' ? '請選一天，或輸入日期，例如「12/31」。' : '請選時間，或輸入時刻，例如「下午三點」。';
  } else if (field === 'title') out.input = 'text';
  return out;
}
const put = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && v !== false && !(Array.isArray(v) && !v.length)));
const eventArgs = (d) => put({ title: d.title, date: d.date, start: d.start, end: d.end, endDate: d.endDate !== d.date && d.endDate, durationMin: d.end ? null : d.durationMin, allDay: d.allDay, recurrence: d.recurrence, skipDates: d.exceptionDates, location: d.location, url: d.url, people: (d.participants || []).map((p) => p.name), category: d.category, priority: d.priority !== 'normal' && d.priority, flexibility: d.flexibility !== 'fixed' && d.flexibility, reminders: (d.reminders || []).map((r) => r.offsetMinutes), checklist: (d.checklist || []).map((c) => c.title), note: d.note, conflict: d.conflict !== 'ask' && d.conflict });
const taskArgs = (d) => put({ title: d.title, due: d.due || d.date, dueTime: d.dueTime || d.start, estimate: d.kind === 'reminder' ? null : d.durationMin, repeat: d.recurrence, priority: d.priority !== 'normal' && d.priority, category: d.category !== 'other' && d.category, reminders: d.kind === 'reminder' ? (d.reminders?.length ? d.reminders : [{ offsetMinutes: 0 }]).map((r) => r.offsetMinutes) : (d.reminders || []).map((r) => r.offsetMinutes), checklist: (d.checklist || []).map((c) => c.title), note: d.note });

// ── 工具參數 → 資料 ──
// 模型偶爾會填「明天」「下午三點」，看得懂就收
const when = (v, ctx) => (v ? parseWhen(String(v), ctx) : null);
export const readDate = (v) => (!v ? null : DATE.test(v) ? v : DATE.test(String(v).slice(0, 10)) ? String(v).slice(0, 10) : when(v, context())?.date || null);
export const readTime = (v) => (!v || v === 'allDay' ? null : TIME.test(v) ? pad(v) : /T\d{2}:\d{2}/.test(v) ? v.slice(11, 16) : when(v, context())?.time || null);
export function readRule(v) { if (!v) return null; if (typeof v === 'string') return when(v, context())?.recurrence || null; const r = v.freq ? v : null; return r && { interval: 1, ...r }; }
const reminders = (l) => (l || []).map((r) => (typeof r === 'object' ? { channel: 'notification', ...r } : { offsetMinutes: +r, channel: 'notification' })).filter((r) => Number.isFinite(r.offsetMinutes));
const list = (l) => (l || []).map((c) => (typeof c === 'string' ? { title: c, completed: false } : { completed: false, ...c })).filter((c) => c.title?.trim());
const person = (name) => { const n = typeof name === 'object' ? name.name : String(name), p = store.all('person').find((x) => x.title === n || x.nick === n); return p ? { name: titleOf(p), personId: p.id } : { name: n }; };
export function eventData(a) {
  const tz = a.timezone || calTz(), date = readDate(a.date) || (a.startAt ? readDate(a.startAt) : null) || today(), start = a.allDay ? null : readTime(a.start) || (a.startAt?.length > 10 ? isoToZoned(a.startAt, tz)?.time : null), end = readTime(a.end) || (a.endAt?.length > 10 ? isoToZoned(a.endAt, tz)?.time : null), endDate = readDate(a.endDate) || (a.endAt ? readDate(a.endAt) : null);
  const span = start ? (() => { const s = zonedToISO(date, start, tz), len = a.durationMin || settings.get('nl.prefs', {}).defaultDuration || 60; let e = end ? zonedToISO(endDate || date, end, tz) : null; if (e && Date.parse(e) <= Date.parse(s)) e = endDate ? null : zonedToISO(addDays(date, 1), end, tz); return { allDay: false, startAt: s, endAt: e || isoAdd(s, len, tz) }; })() : { allDay: true, startAt: date, endAt: endDate && endDate > date ? endDate : date };
  const rule = readRule(a.recurrence), out = put({ title: (a.title || '').trim(), ...span, timezone: tz, location: a.location, url: a.url, description: a.note, category: a.category || 'other', priority: a.priority, flexibility: a.flexibility, busy: a.busy, calendarId: a.calendarId, participants: (a.people || []).map(person), reminders: a.reminders ? reminders(a.reminders) : settings.get('cal.remind', []).map((n) => ({ offsetMinutes: n, channel: 'notification' })), checklist: list(a.checklist), tags: a.tags, exceptionDates: a.skipDates });
  out.allDay = span.allDay; if (!rule) return out; out.recurrence = normalizeRule(rule, tz) || rule;
  // 「每週三」說的時候是週五：第一次要落在週三
  try { const f = alignStart(out, { tz }); if (f?.startAt) { out.startAt = f.startAt; out.endAt = f.endAt; } } catch { /* 規則看不懂就照原本的日期 */ } return out;
}
const isoAdd = (iso, min, tz) => { const t = new Date(Date.parse(iso) + min * 60000).toISOString(), z = isoToZoned(t, tz); return zonedToISO(z.date, z.time, tz); };
export function findProject(v) { if (!v) return null; const s = String(v).trim(), all = store.all('project'); return store.peek(s)?.kind === 'project' ? s : (all.find((p) => p.title === s) || all.find((p) => p.title && (p.title.includes(s) || s.includes(p.title))))?.id || null; }
export function taskData({ date, ...a }) {
  a.due ??= date; // 快速記錄從某一天打開時，給的是 date
  const due = readDate(a.due), time = readTime(a.dueTime) || (a.due && /T\d/.test(a.due) ? a.due.slice(11, 16) : null), who = a.assignee && person(a.assignee), projectId = findProject(a.projectId || a.project);
  const out = put({ title: (a.title || '').trim(), due: due || (time || a.repeat ? today() : null), dueTime: time, start: readDate(a.start), estimate: a.estimate, priority: a.priority || 'normal', category: a.category, note: a.note, projectId, parentId: a.parentId && store.peek(a.parentId)?.kind === 'task' ? a.parentId : null, columnId: projectId && (a.columnId || store.peek(projectId).columns?.[0]?.id), repeat: readRule(a.repeat), reminders: reminders(a.reminders ?? (time ? settings.peek('tasks.remind') : undefined)), checklist: list(a.checklist), assignee: who && (who.personId || who.name), energy: a.energy, firstStep: a.firstStep, tags: a.tags });
  // 提醒的時刻今天已經過了，就是明天
  if (time && !a.due && out.due === today() && time <= hm()) out.due = addDays(today(), 1); out.order = Math.min(0, ...store.all('task').map((t) => t.order || 0)) - 1; return out;
}

// ── 說得出來 ──
export const spanText = (e) => (e.allDay ? (dateOf(e.startAt) === dateOf(e.endAt) ? `${fmtRelDay(dateOf(e.startAt))}整天` : `${fmtRelDay(dateOf(e.startAt))}到${fmtRelDay(dateOf(e.endAt))}`) : `${fmtRelDay(dateOf(e.startAt))} ${fmtRange(e.startAt, e.endAt)}`);
export const fullSpan = (e) => (e.allDay ? (dateOf(e.startAt) === dateOf(e.endAt) ? `${fmtDate(e.startAt)}，整天` : `${fmtDate(e.startAt)} 到 ${fmtDate(e.endAt)}`) : `${fmtDate(dateOf(e.startAt))} ${fmtRange(e.startAt, e.endAt)}`);
export const dueText = (t) => (t.due ? `${fmtRelDay(t.due)}${t.dueTime ? ' ' + t.dueTime : ''}` : '');
export const briefEvent = (a) => { const e = a.start === undefined && !a.allDay && !a.startAt ? null : eventData(a); return [e ? spanText(e) : a.date ? fmtRelDay(readDate(a.date)) : '', a.location, a.durationMin && !a.end && !e ? fmtDuration(a.durationMin) : ''].filter(Boolean).join('・') || '日程'; };
export const briefTask = (a) => { const t = { due: readDate(a.due), dueTime: readTime(a.dueTime) }; return ['待辦', dueText(t), a.estimate && fmtDuration(a.estimate)].filter(Boolean).join('・'); };

// ── 改時間 ──
// 沒說長度就維持原本的長度；shiftMin 是「延後半小時」
export function changesOf(o, a) {
  const tz = o.event?.timezone || o.timezone || calTz(), was = o.event ? { ...o.event, startAt: o.startAt, endAt: o.endAt, allDay: o.allDay } : o, out = {};
  for (const k of ['title', 'location', 'url', 'category', 'priority', 'flexibility', 'busy', 'status', 'calendarId', 'tags']) if (a[k] !== undefined) out[k] = a[k];
  if (a.note !== undefined) out.description = a.note; if (a.people) out.participants = a.people.map(person); if (a.reminders) out.reminders = reminders(a.reminders); if (a.checklist) out.checklist = list(a.checklist); if (a.recurrence !== undefined) out.recurrence = readRule(a.recurrence);
  const from = was.allDay ? { date: was.startAt, time: null } : isoToZoned(was.startAt, tz), len = was.allDay ? 60 : diffMinutes(was.startAt, was.endAt), days = was.allDay ? diffDays(was.startAt, was.endAt) : 0;
  if (a.shiftMin && !was.allDay) { out.startAt = isoAdd(was.startAt, a.shiftMin, tz); out.endAt = isoAdd(was.endAt, a.shiftMin, tz); return out; }
  const date = readDate(a.date) || (a.shiftDays ? addDays(from.date, a.shiftDays) : null), start = readTime(a.start), end = readTime(a.end);
  if (a.allDay || (was.allDay && !start && (date || a.endDate))) { const d = date || from.date; return { ...out, allDay: true, startAt: d, endAt: readDate(a.endDate) || addDays(d, was.allDay ? days : 0) }; }
  if (!date && !start && !end && !a.durationMin && !a.endDate) return out;
  const d = date || from.date, s = zonedToISO(d, start || from.time || '09:00', tz); let e = end ? zonedToISO(readDate(a.endDate) || d, end, tz) : isoAdd(s, a.durationMin || len, tz); if (Date.parse(e) <= Date.parse(s)) e = zonedToISO(addDays(d, 1), end, tz);
  return { ...out, allDay: false, startAt: s, endAt: e };
}

// ── 說的是哪一筆 ──
const norm = (s) => String(s || '').toLowerCase().replace(/[\s「」『』"'的]/g, '');
const like = (title, q) => { const a = norm(title), b = norm(q); if (!a || !b) return 0; if (a === b) return 1; if (a.includes(b)) return 0.7 + 0.25 * (b.length / a.length); if (b.includes(a) && a.length > 1) return 0.7; const g = [...b].filter((c) => a.includes(c)).length / b.length; return b.length > 2 && g > 0.7 ? g * 0.55 : 0; };
export function findTarget({ query, date, last: latest } = {}, { kinds = ['event', 'task'], done = false } = {}) {
  // 「把它延後一小時」：剛剛才動過的那一筆
  if (latest && !query) { const o = kinds.flatMap((k) => store.all(k, { archived: false })).filter((x) => Date.now() - Date.parse(x.updatedAt) < 3 * 3600000).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0]; return o ? { kind: o.kind, o: o.kind === 'event' ? occurrenceByKey(o.id) || o : o, score: 0.85 } : null; }
  const out = [], from = date || addDays(today(), -1), to = date || addDays(today(), 60);
  if (kinds.includes('event')) { const seen = new Set(); for (const o of occurrences(from, to)) { const s = query ? like(o.event.title, query) : date ? 0.6 : 0; if (!s || (seen.has(o.event.id) && !date)) continue; seen.add(o.event.id); out.push({ kind: 'event', o, score: s + (o.date >= today() ? 0.02 : 0) }); } }
  if (kinds.includes('task')) for (const t of store.all('task', { archived: false })) { if (!done && !isTaskOpen(t)) continue; const s = query ? like(t.title, query) : 0; if (s && (!date || t.due === date || t.start === date)) out.push({ kind: 'task', o: t, score: s }); }
  out.sort((a, b) => b.score - a.score); return out[0]?.score >= 0.4 ? { ...out[0], more: out.slice(1, 5).filter((x) => x.score > out[0].score - 0.05) } : null;
}
// 工具收到的 id 可能是日程、某一次（id@日期）或待辦；沒有 id 就用名稱找
export function target(a, kinds) {
  if (a.id) { const id = String(a.id), base = id.split('@')[0], o = store.peek(base); if (!o || o.deletedAt || !kinds.includes(o.kind)) throw new Error('找不到這一筆，可能已經刪掉了'); return { kind: o.kind, o: o.kind === 'event' ? occurrenceByKey(id) || o : o }; }
  const t = findTarget({ query: a.query, date: readDate(a.on), last: !a.query }, { kinds, done: a.done === false }); if (!t) throw new Error(a.query ? `找不到「${a.query}」` : '不知道是哪一筆，說一下名稱'); return t;
}
export { timeOf, mins, atISO };
