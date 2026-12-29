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
import { requireTarget } from '../../core/plan-access.mjs';
import { today, addDays, atISO, timeOf, hm, mins, minsToTime, diffDays, diffMinutes, fmtShort, fmtDate, fmtRelDay, fmtDuration } from '../../core/time.mjs';
import { busyBetween, calTz, occurrences, occurrenceByKey, isTaskOpen, taskSlot } from '../../core/agenda.mjs';
import { nlContext, MAX_LINES } from '../../ai/rules.mjs';
import { normalizeLines, itemText, scheduleLabel, alreadyDone } from '../../ai/writing.mjs';
import { parseSchedule, parseWhen } from '../../nl/index.mjs';
import { zonedToISO, isoToZoned, toISO } from '../../cal/tz.mjs';
import { isDate, addDays as shiftDay, diffDays as daysBetween } from '../../cal/day.mjs';
import { toBlocks } from '../../cal/busy.mjs';
import { alignStart } from '../../cal/recur.mjs';
import { normalizeRule } from '../../cal/rule.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]?\d|2[0-3]):[0-5]\d$/, pad = (t) => (t.length === 4 ? '0' + t : t);
export const context = (extra) => ({ ...nlContext(), ...extra, tz: extra?.calendarTz || extra?.tz || calTz() });

// ── 讀懂一句話 ──
// 沒有時間、又像是在想事情的句子，不要硬變成待辦
const IDEA = /^(如果|要是|假如|為什麼|為何|怎麼會|是不是|會不會|有沒有可能|突然|原來|發現|覺得|好像|感覺|靈感|點子|想法|想到|想像)|^(想|想要|好想)(做|寫|畫|拍|弄|設計)(一|個|款|本|首)|[？?]\s*$/;
const DOING = /^(記得|別忘|不要忘|要|得|需要|去|先)|^(買|寫|交|繳|打|回|寄|約|訂|整理|準備|洗|拿|送|修|查|看|讀|練|複習|預習|完成|做|改|更新|聯絡|問|找|丟|倒|搬|退|還|領|預約|報名|申請|填|印|影印|掃|拖|收|晾|煮|備份|上傳|下載|安裝|設定|設計|畫|剪|錄|拍|發|貼|討論|確認|檢查|測試|處理|安排|規劃|報告|付|匯款|轉帳|存|換|加|刪|列|念|背|運動|澆|餵|遛|接|載|開會|call|email|buy|send|pay|book|fix|write|finish)/i;
const TAG = /(^|\s)[#＃]([\p{L}\p{N}_\-/]+)/gu;
let last = null;
export function readLine(text, extra) {
  // 同一句話跨過午夜、改了時區或預設提醒時間，都要按新的當地時間重讀。
  const ctx = context(extra), key = JSON.stringify([text, ctx.now, ctx.date, ctx.tz, ctx.prefs, ctx.weekStart]);
  if (last?.key === key) return last.value;
  const tags = [], clean = text.replace(TAG, (_, a, t) => { tags.push(t); return a; }).trim(), r = parseSchedule(clean, ctx, { trackDates: true, selectedDate: isDate(extra?.date) ? extra.date : null }), dated = !!parseWhen(clean, ctx);
  const idea = IDEA.test(clean) && !(dated && /[點点:：]\s*\d|\d\s*[點点:：]/.test(clean)), items = idea ? [] : r.items.map((d, i) => {
    const kind = d.kind === 'event' ? 'event' : 'task', args = kind === 'event' ? eventArgs(d, ctx) : taskArgs(d, ctx);
    const ask = r.questions.filter(q => q.item === i).map(q => questionFor(kind, args, q, ctx));
    if (tags.length) args.tags = tags;
    const score = kind === 'event' ? Math.min(0.96, d.confidence) : d.kind === 'reminder' ? 0.95 : args.due ? Math.max(0.86, d.confidence) : DOING.test(clean) ? 0.78 : 0.5;
    return { kind, args, ask: ask.length ? ask : null, score, text: clean };
  });
  linkDays(items, i => r.items[i].inheritsDate);
  last = { key, value: { items, idea, tags, dated } }; return last.value;
}

// 日曆和待辦的輸入列會接到整份清單。每行獨立讀日期與標籤，保留同一行的相對日期。
// 專案、時段由原輸入列補上，所有行都能核對後才一起建立。
export function readQuick(text, extra, kind) {
  const lines = normalizeLines(text).split('\n').map(line => line.trim()).filter(Boolean);
  const stop = reason => ({ items:[], reason });
  if (lines.length > MAX_LINES) return stop(`一次最多 ${MAX_LINES} 行，請分批加入。`);
  const batch = lines.length > 1;
  if (batch && lines.some(alreadyDone)) return stop('清單裡有已完成的項目，請先移除打勾的行。');
  const ctx = batch ? context(extra) : extra;
  const items = [];
  for (const [line,original] of lines.entries()) {
    const value = batch ? scheduleLabel(original)?.text || itemText(original).trim() || original : original;
    let rows;
    if (kind === 'raw') rows = [{ kind:'task', args:{ title:original } }];
    else if (kind) rows = readItemsAs(kind, value, ctx);
    else rows = readLine(value, ctx).items;
    if (!rows.length && batch) rows = [{ kind:'task', args:{ title:value } }];
    for (const item of rows) items.push(batch ? { ...item, line } : item);
    if (items.length > MAX_LINES) return stop(`一次最多 ${MAX_LINES} 項安排，請分批加入。`);
  }
  return { items, tags:items[0]?.args.tags || [] };
}
// 只連結辨識器明確指出沿用日期的相鄰兩件事。「後天」即使原本日期相同，也要獨立。
// 每次都從原稿換算；保留跨日的結束日，以及「隔天」相對前一件的天數。
const dayOf = a => a.date || a.due;
function linkDays(items, carries) {
  for (let i = 1; i < items.length; i++) {
    const base = carries(i);
    if (!base) continue;
    const prev = items[i - 1], item = items[i];
    if (!prev.follow && !prev.ask?.some(q => q.input === 'date')) continue;
    const from = prev.args, start = dayOf(item.args);
    if (!isDate(base) || !isDate(start)) continue;
    const field = item.kind === 'event' ? 'date' : 'due';
    item.follow = {
      from, base,
      move(answer) {
        const date = dayOf(answer);
        if (!isDate(date)) return {};
        const offset = daysBetween(base, date);
        const args = { ...item.args, [field]: shiftDay(start, offset) };
        if (args.endDate) args.endDate = shiftDay(args.endDate, offset);
        // 同一天、隔天記的是選擇的關係。直接輸入完整日期則固定在選的那一天。
        const ask = item.ask?.map(q => {
          if (q.field !== field || q.options?.length !== 2 ||
              q.options[0].value !== base || q.options[1].value !== shiftDay(base, 1)) return q;
          const options = ['同一天', '隔天'].map((value, n) => ({
            value, label: value + ' · ' + fmtShort(shiftDay(date, n))
          }));
          return { ...q, source: q, options, readAnswer(v) {
            const n = options.findIndex(o => o.value === v);
            return n < 0 ? q.readAnswer(v) : shiftDay(date, n);
          } };
        });
        return { args, ask };
      }
    };
  }
  return items;
}
// 使用者自己說了這是待辦或日程：照那一種讀，規則猜成另一種也換過來；看不懂就整句當標題
function convert(kind, it, day) {
  const a = it.args;
  if (it.kind === kind) return a;
  return put(kind === 'task' ? {
    ...eventTaskFields(a), due:a.date, dueTime:a.start, estimate:a.durationMin
  } : {
    title:a.title, date:a.due || day || today(), start:a.dueTime, allDay:!a.dueTime,
    durationMin:a.estimate, recurrence:a.repeat, category:a.category, priority:a.priority, note:a.note,
    reminders:a.reminders, checklist:a.checklist, tags:a.tags
  });
}
// 待辦沒有單獨的地點和出席者欄位，接在原有備註之後。
export function eventTaskFields(a) {
  return put({
    title:a.title, repeat:a.recurrence, category:a.category !== 'other' && a.category, priority:a.priority,
    reminders:a.reminders, checklist:a.checklist, tags:a.tags,
    note:[a.note, a.location && '地點：' + a.location, a.people?.length && '和 ' + a.people.join('、'), a.url].filter(Boolean).join('\n')
  });
}
// 一句話可能有多項日程。切換類型時每一項都要保留，時間選項也要套用到對應的欄位。
export function readItemsAs(kind, text, extra) {
  const v = readLine(text, extra), items = v.items, day = extra?.date;
  if (!items.length) {
    const title = text.replace(TAG, ' ').trim().split('\n')[0].trim() || text;
    const args = put(kind === 'task' ? { title, due: day, tags: v.tags } : { title, date: day || today(), allDay: true, tags: v.tags });
    return [{ kind, args }];
  }
  const rows = items.map(item => {
    // 單行標題若被完整判讀成時間（例如「今天的安排」），仍要有可辨認的名稱。
    const it = items.length === 1 && !item.args.title && text.trim()
      ? { ...item, args: { ...item.args, title: text.trim() } } : item;
    if (it.kind === kind) return { ...it };
    const args = convert(kind, it, day);
    const ask = it.ask?.map(q => questionFor(kind, args, q, context(extra)));
    return { kind, args, ask };
  });
  return linkDays(rows, i => items[i].follow?.base);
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
// range 來自原稿，重選幾次都不會把起訖的差距累加。
function chooseTime(a, time, range, task) {
  if (time === 'allDay') {
    if (task) delete a.dueTime;
    else {
      a.allDay = true;
      delete a.start;
      delete a.end;
      delete a.durationMin;
      if (range) delete a.endDate;
    }
    return;
  }
  if (!task) delete a.allDay;
  if (!range) return;
  const start = mins(time);
  let stop = range.end ? range.days * 1440 + mins(range.end) : start + range.durationMin;
  if (stop <= start) stop += 1440;
  // 沒寫時長的待辦不加預估時間。
  if (task) {
    if (a.estimate) a.estimate = stop - start;
    return;
  }
  if (a.durationMin) a.durationMin = stop - start;
  a.end = minsToTime(stop);
  if (stop >= 1440 && a.date) a.endDate = shiftDay(a.date, Math.floor(stop / 1440));
  else delete a.endDate;
}
function questionFor(kind, args, q, ctx) {
  const field = fieldsFor[kind][q.field] || q.field;
  let apply;
  if (field === 'date' && args.date && args.endDate) {
    // 跨日行程更換起始日時，結束日也移動相同天數，保留原來的長度。
    const days = daysBetween(args.date, args.endDate);
    apply = (a, date) => { a.endDate = shiftDay(date, days); };
  } else if (field === 'start' || field === 'dueTime') {
    apply = (a, time) => chooseTime(a, time, q.range, field === 'dueTime');
  }
  if (field === 'reminders') apply = (a, value) => {
    if (Array.isArray(value)) a.reminders = value.map(r => r?.offsetMinutes ?? r);
  };
  const out = { field, text: q.text, options: q.options, apply, ...(q.range && { range:q.range }) };
  if (field === 'date' || field === 'due' || field === 'start' || field === 'dueTime') {
    out.input = field === 'date' || field === 'due' ? 'date' : 'time';
    out.readAnswer = v => readAnswer(out.input, v, ctx, out.options);
    out.retry = out.input === 'date' ? '請選一天，或輸入日期，例如「12/31」。' : '請選時間，或輸入時刻，例如「下午三點」。';
  } else if (field === 'title') out.input = 'text';
  return out;
}
const put = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && v !== false && !(Array.isArray(v) && !v.length)));
const eventArgs = (d) => put({ title: d.title, date: d.date, start: d.start, end: d.end, endDate: d.endDate !== d.date && d.endDate, durationMin: d.end && !d.spans?.some(s => s.field === 'end' || s.field === 'durationMin') ? null : d.durationMin, allDay: d.allDay, recurrence: d.recurrence, skipDates: d.exceptionDates, location: d.location, url: d.url, people: (d.participants || []).map((p) => p.name), category: d.category, priority: d.priority !== 'normal' && d.priority, flexibility: d.flexibility !== 'fixed' && d.flexibility, reminders: (d.reminders || []).map((r) => r.offsetMinutes), checklist: (d.checklist || []).map((c) => c.title), note: d.note, conflict: d.conflict !== 'ask' && d.conflict });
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
// 直接保留時差。夏令時間結束那天，同一個 01:30 可能出現兩次。
const isoAdd = (iso, min, tz) => toISO(Date.parse(iso) + min * 60000, tz);
// 只比較已確認起訖的時段。預覽重複安排的第一次，期限和整天備忘不佔時段。
// 既有安排只提供重疊分鐘數，不把標題或備註帶到其他入口。略過的行也不參與比較。
export function scheduleHints(rows, picks, omitted = []) {
  const tz = calTz(), slots = [], notes = new Map();
  let pending = false;
  for (const [i,row] of rows.entries()) {
    const { args, ask, tool } = row;
    pending = !!(pending && row.follow && rows[i-1]?.line === row.line) ||
      !!ask?.some(q => picks[i + q.field] === undefined && (q.input === 'date' || q.input === 'time'));
    if (pending || omitted.includes(row.line)) continue;
    let start, end;
    if (tool?.name === 'create_event' && !args.allDay && args.busy !== 'free' && (args.start || args.startAt)) {
      const ev = eventData(args);
      if (ev.allDay) continue;
      start = Date.parse(ev.startAt);
      end = Date.parse(ev.endAt);
    } else if (tool?.name === 'create_task' && args.plannedAt) {
      const slot = taskSlot(args);
      if (!slot) continue;
      ({ start, end } = slot);
    } else continue;
    if (!(end > start)) continue;
    slots.push({ i, start, end, first:isoToZoned(start,tz).date, last:isoToZoned(end-1,tz).date });
  }
  if (!slots.length) return notes;
  const cache = new Map();
  const overlap = (a,b) => Math.round((Math.min(a.end,b.end)-Math.max(a.start,b.start))/60000);
  for (const slot of slots) {
    const key = slot.first + '/' + slot.last;
    if (!cache.has(key)) {
      const list = busyBetween(slot.first,slot.last,{ visible:true });
      cache.set(key, toBlocks(list,{ tz,allDay:'ignore' })
        .filter(b => b.state && b.event.status !== 'done')
        .map(b => ({ start:b.lo,end:b.hi })));
    }
    let target, count = 0, minutes = 0;
    const check = (item,label) => {
      const n = overlap(slot,item);
      if (n <= 0) return;
      count++;
      if (n > minutes) { minutes = n; target = label; }
    };
    for (const other of slots) {
      if (other === slot) break;
      check(other,'第 ' + (other.i+1) + ' 項');
    }
    for (const other of cache.get(key)) {
      if (other.start >= slot.end) break;
      check(other,'既有安排');
    }
    if (count) {
      const first = rows[slot.i].args.recurrence || rows[slot.i].args.repeat ? '首次' : '';
      notes.set(slot.i, first + '與' + target + '重疊 ' + fmtDuration(minutes) + (count > 1 ? '，另有 ' + (count-1) + ' 項' : ''));
    }
  }
  return notes;
}
export function findProject(v) { if (!v) return null; const s = String(v).trim(), all = store.all('project'); return store.peek(s)?.kind === 'project' ? s : (all.find((p) => p.title === s) || all.find((p) => p.title && (p.title.includes(s) || s.includes(p.title))))?.id || null; }
export function taskData({ date, ...a }) {
  a.due ??= date; // 快速記錄從某一天打開時，給的是 date
  const due = readDate(a.due), time = readTime(a.dueTime) || (a.due && /T\d/.test(a.due) ? a.due.slice(11, 16) : null), who = a.assignee && person(a.assignee), projectId = findProject(a.projectId || a.project);
  const out = put({ title: (a.title || '').trim(), due: due || (time || a.repeat ? today() : null), dueTime: time, start: readDate(a.start), estimate: a.estimate, priority: a.priority || 'normal', category: a.category, note: a.note, projectId, parentId: a.parentId && store.peek(a.parentId)?.kind === 'task' ? a.parentId : null, columnId: projectId && (a.columnId || store.peek(projectId).columns?.[0]?.id), repeat: readRule(a.repeat), reminders: reminders(a.reminders ?? (time ? settings.peek('tasks.remind') : undefined)), checklist: list(a.checklist), assignee: who && (who.personId || who.name), energy: a.energy, firstStep: a.firstStep, tags: a.tags });
  // 提醒的時刻今天已經過了，就是明天
  if (time && !a.due && out.due === today() && time <= hm()) out.due = addDays(today(), 1); out.order = Math.min(0, ...store.all('task').map((t) => t.order || 0)) - 1; return out;
}

// ── 說得出來 ──
// 用日程的時區顯示剛選定的起訖。裝置在別的時區時，預覽、衝突提示和建立結果也要一致。
function describeSpan(e, full) {
  const day = full ? fmtDate : fmtRelDay;
  if (e.allDay) {
    if (e.startAt === e.endAt) return day(e.startAt) + (full ? '，整天' : '整天');
    return day(e.startAt) + (full ? ' 到 ' : '到') + day(e.endAt);
  }
  const tz = e.timezone || calTz(), start = isoToZoned(e.startAt, tz), end = isoToZoned(e.endAt, tz);
  if (!start) return '';
  const left = day(start.date) + ' ' + start.time;
  if (!end) return left;
  const reversed = end.date === start.date && end.time <= start.time && end.offset !== start.offset;
  const elapsed = reversed ? '（實際 ' + fmtDuration(diffMinutes(e.startAt, e.endAt)) + '）' : '';
  return left + ' – ' + (end.date === start.date ? '' : fmtShort(end.date) + ' ') + end.time + elapsed;
}
export const spanText = e => describeSpan(e, false);
export const fullSpan = e => describeSpan(e, true);
export function dueText(t) {
  const due = t.due ? fmtRelDay(t.due) + (t.dueTime ? ' ' + t.dueTime : '') : '';
  const slot = taskSlot(t);
  if (!slot) return due;
  const scheduled = fmtRelDay(slot.date) + ' ' + slot.time +
    (slot.date === slot.endDate ? '' : ' – ' + fmtRelDay(slot.endDate) + ' ' + slot.endTime);
  return !due || due === scheduled ? scheduled : '預定 ' + scheduled + '，期限 ' + due;
}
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
export function target(a, kinds, ctx) {
  const match = resolveTarget(a,kinds);
  requireTarget(match.o.event || match.o,ctx);
  return match;
}
function resolveTarget(a,kinds) {
  if (a.id) { const id = String(a.id), base = id.split('@')[0], o = store.peek(base); if (!o || o.deletedAt || !kinds.includes(o.kind)) throw new Error('找不到這一筆，可能已經刪掉了'); return { kind: o.kind, o: o.kind === 'event' ? occurrenceByKey(id) || o : o }; }
  const t = findTarget({ query: a.query, date: readDate(a.on), last: !a.query }, { kinds, done: a.done === false }); if (!t) throw new Error(a.query ? `找不到「${a.query}」` : '不知道是哪一筆，說一下名稱'); return t;
}
export { timeOf, mins, atISO };
