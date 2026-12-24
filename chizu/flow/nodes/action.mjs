// 會改到芝芝資料的步驟：筆記、待辦、日程、收件箱、資料庫。
// 每一步都包成可以撤銷的一次寫入；同一條流程同一天再跑一次時，更新原本那一份，不會多出一樣的。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { occurrencesOn, setTaskDone, isTaskOpen } from '../../core/agenda.mjs';
import { CATEGORIES, PRIORITIES, TASK_STATUS, catName } from '../../core/kinds.mjs';
import { addDays, addMinutes, diffMinutes, fmtDuration, fmtRange, localTz, today } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { eventRow, taskRow, noteRow, recordRow, toCell, fieldBy, taskLine } from './shape.mjs';
import { findNote } from './data.mjs';
import { write, upsert, undoOf, dedupeField, dedupeKey, madeBefore, readWhen, dayTitle, atISO, inputText, asList, bullets, clip, oneLine, show, toText, fail, hasVar, joinParts, num, plainText } from './util.mjs';

const nameById = (id, gone) => (id ? clip(store.peek(id)?.title || gone, 16) : '');
const saved = (r, what) => (r.kept ? `這次沒有動「${clip(titleOf(r.object), 20)}」：你改過它，不會蓋掉你的內容` : r.reused ? `更新了今天稍早建立的${what}「${clip(titleOf(r.object), 20)}」` : `新增${what}「${clip(titleOf(r.object), 20)}」`);
const TAGS = { id: 'tags', label: '標籤', type: 'tags', vars: true };
const cleanTags = (v) => [...new Set(asList(typeof v === 'string' ? v.split(/[、,，\s]+/) : v).map((t) => String(t?.title ?? t?.word ?? t).replace(/^#/, '').trim()).filter(Boolean))].slice(0, 30);

// ---------- 筆記 ----------
const NOTE = { id: 'note_sample', title: '晨間簡報 2026-12-24', text: '今天有 2 個行程……', tags: ['簡報'], folder: '日記', url: '#/notes/note_sample' };
async function toNote(ctx) {
  const p = ctx.params, md = inputText(ctx, p.content, { rich: true }).trim(), own = toText(p.title).trim(), { mdToBlocks } = await import('../../fmt/md.mjs'), r = mdToBlocks(md, {}), title = clip(own || r.title || `${ctx.flow?.title || '自動化'} ${today()}`, 120);
  // 內文第一個大標題和筆記標題一樣就不用寫兩次；不一樣就留在內文
  const blocks = own && r.title && r.title !== own ? mdToBlocks(md, { keepTitle: true }).blocks : r.blocks; return { title, md, blocks, excerpt: excerptOf(md) };
}
const excerptOf = (md) => oneLine(plainText(md).replace(/^#+\s*/gm, ''), 120);
defineNode({
  type: 'note.create', name: '建立筆記', desc: '把結果寫成一則新的筆記', icon: 'notebook-pen', group: 'action', keywords: '筆記 新增 存成 寫下 日記',
  fields: [{ id: 'title', label: '標題', type: 'text', vars: true, placeholder: '晨間簡報 {{current_date}}', hint: '不填就用內容的大標題。' }, { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '可以用 Markdown。不填就用前一步的結果。' }, { id: 'folderId', label: '資料夾', type: 'folder' }, TAGS, dedupeField('day')],
  outputs: [{ id: 'note', name: '筆記', type: 'json', sample: NOTE }, { id: 'noteId', name: '筆記編號', type: 'text', sample: NOTE.id }, { id: 'title', name: '標題', type: 'text', sample: NOTE.title }],
  perm: 'notes.write', level: 'create', summary: (p) => [p.title ? show(p.title) : '標題取自內容', nameById(p.folderId, '已刪掉的資料夾')].filter(Boolean).join('・'),
  preview: async (ctx) => { const n = await toNote(ctx), p = ctx.params, old = madeBefore(ctx, 'note', dedupeKey(ctx, n.title, p.dedupe)); return joinParts([`會${old ? '更新今天稍早建立的筆記' : '新增一則筆記'}「${n.title}」${p.folderId ? `，放在「${nameById(p.folderId, '已刪掉的資料夾')}」` : ''}。`, n.md ? clip(n.md, 500) : '目前沒有內容。']); },
  run: async (ctx) => {
    const p = ctx.params, n = await toNote(ctx); if (!n.md && !toText(p.title).trim()) throw fail('沒有標題也沒有內容，沒有東西可以寫成筆記。'); const folder = p.folderId && store.peek(p.folderId) && !store.peek(p.folderId).deletedAt ? p.folderId : null; if (p.folderId && !folder) ctx.log?.('選的資料夾已經刪掉了，先放在最外層', 'warn');
    const { value: r, undoId } = await write(`自動化：建立筆記「${n.title}」`, () => upsert(ctx, 'note', { title: n.title, blocks: n.blocks, excerpt: n.excerpt, folderId: folder, tags: cleanTags(p.tags) }, { key: dedupeKey(ctx, n.title, p.dedupe) })); ctx.log?.(saved(r, '筆記'));
    return { note: noteRow(r.object, n.md), noteId: r.object.id, title: r.object.title, undoId, $undo: undoId };
  },
  undo: undoOf
});
defineNode({
  type: 'note.append', name: '寫進筆記', desc: '在一則現有的筆記前面或後面加上內容', icon: 'file-pen', group: 'action', keywords: '筆記 接著寫 追加 補上 日誌',
  fields: [{ id: 'noteId', label: '哪一則', type: 'object', kinds: ['note'], required: true, vars: true }, { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, { id: 'position', label: '加在哪裡', type: 'select', default: 'end', options: [{ v: 'end', label: '最後面' }, { v: 'start', label: '最前面' }] }, { id: 'dedupe', label: '一樣的內容', type: 'select', default: 'day', advanced: true, options: [{ v: 'day', label: '同一天只加一次' }, { v: 'off', label: '每次都加' }] }],
  outputs: [{ id: 'noteId', name: '筆記編號', type: 'text', sample: NOTE.id }, { id: 'note', name: '筆記', type: 'json', sample: NOTE }],
  perm: 'notes.write', level: 'update', summary: (p) => `${hasVar(p.noteId) ? '前面的筆記' : p.noteId ? nameById(p.noteId, '已刪掉的筆記') : '還沒選筆記'}・${p.position === 'start' ? '加在最前面' : '加在最後面'}`,
  preview: async (ctx) => { const n = findNote(ctx.params.noteId), md = inputText(ctx, ctx.params.content, { rich: true }).trim(); return `會在「${titleOf(n)}」的${ctx.params.position === 'start' ? '最前面' : '最後面'}加上：\n\n${clip(md, 500) || '（沒有內容）'}`; },
  run: async (ctx) => {
    const p = ctx.params, n = findNote(p.noteId), md = inputText(ctx, p.content, { rich: true }).trim(); if (!md) throw fail('沒有內容可以加進筆記。'); if (n.locked) throw fail(`「${clip(titleOf(n), 20)}」鎖住了，打開鎖再執行。`, 'denied');
    const key = dedupeKey(ctx, [n.id, md], p.dedupe), marks = n.flowMarks || []; if (key && marks.includes(key)) { ctx.log?.('今天已經加過一樣的內容，沒有重複加'); return { noteId: n.id, note: noteRow(n) }; }
    const [{ mdToBlocks }] = await Promise.all([import('../../fmt/md.mjs')]), { snapshot } = await import('../../core/versions.mjs'); await snapshot(n.id, '自動化修改前').catch(() => {}); const add = mdToBlocks(md, { keepTitle: true }).blocks, blocks = p.position === 'start' ? [...add, ...(n.blocks || [])] : [...(n.blocks || []), ...add];
    const { value, undoId } = await write(`自動化：寫進「${titleOf(n)}」`, () => store.update(n.id, { blocks, excerpt: p.position === 'start' || !n.excerpt ? excerptOf(md) : n.excerpt, ...(key ? { flowMarks: [...marks, key].slice(-30) } : {}) })); return { noteId: n.id, note: noteRow(value), undoId, $undo: undoId };
  },
  undo: undoOf
});
const notesFrom = (v) => (Array.isArray(v) ? v : [v]).slice(0, 200).map((x) => findNote(x));
defineNode({
  type: 'note.tag', name: '幫筆記加標籤', desc: '一則或整份清單的筆記都可以', icon: 'tag', group: 'action', keywords: '標籤 分類 整理 筆記',
  fields: [{ id: 'noteId', label: '哪一則', type: 'object', kinds: ['note'], required: true, vars: true, hint: '也可以放「找筆記」給的清單。' }, { ...TAGS, required: true }, { id: 'mode', label: '怎麼加', type: 'select', default: 'add', options: [{ v: 'add', label: '加上去' }, { v: 'remove', label: '拿掉' }], advanced: true }],
  outputs: [{ id: 'noteId', name: '筆記編號', type: 'text', sample: NOTE.id }, { id: 'count', name: '改了幾則', type: 'number', sample: 1 }],
  perm: 'notes.write', level: 'update', summary: (p) => `${p.mode === 'remove' ? '拿掉' : '加上'} ${hasVar(p.tags) || p.tags?.some?.(hasVar) ? '前面的標籤' : cleanTags(p.tags).map((t) => '#' + t).slice(0, 3).join(' ') || '（還沒填標籤）'}`,
  preview: async ({ params: p }) => { const l = notesFrom(p.noteId); return `會${p.mode === 'remove' ? '拿掉' : '加上'}標籤 ${cleanTags(p.tags).map((t) => '#' + t).join(' ')}：\n${bullets(l.slice(0, 20).map(titleOf))}${l.length > 20 ? `\n……共 ${l.length} 則` : ''}`; },
  run: async ({ params: p }) => {
    const list = notesFrom(p.noteId), tags = cleanTags(p.tags); if (!tags.length) throw fail('還沒有標籤可以加。'); const next = (n) => (p.mode === 'remove' ? (n.tags || []).filter((t) => !tags.includes(t)) : [...new Set([...(n.tags || []), ...tags])]), todo = list.filter((n) => next(n).length !== (n.tags || []).length);
    const { undoId } = await write(`自動化：${p.mode === 'remove' ? '拿掉' : '加上'}標籤`, () => todo.forEach((n) => store.update(n.id, { tags: next(n) }))); return { noteId: list[0].id, count: todo.length, undoId, $undo: undoId };
  },
  undo: undoOf
});

// ---------- 待辦 ----------
const TASK = { id: 'task_sample', title: '整理專案需求', due: '2026-12-24', dueTime: null, priority: 'high', status: 'todo', url: '#/tasks/task_sample' };
const PRIORITY = (o) => ({ id: 'priority', label: '優先程度', type: 'select', options: PRIORITIES.map((x) => ({ v: x.id, label: x.name })), ...o });
const PRI = { 重要: 'critical', 緊急: 'critical', urgent: 'critical', 高: 'high', 普通: 'normal', 中: 'normal', medium: 'normal', 低: 'low' }, priOf = (v) => (PRIORITIES.some((x) => x.id === v) ? v : PRI[v] || null);
const DUE = { id: 'due', label: '期限', type: 'text', vars: true, placeholder: '三天後、週五下午五點、{{current_date}}', hint: '日期，或像說話一樣寫。' };
// 一份清單或一個標題 → 要建立的待辦；清單裡每一項自己寫的期限、優先程度優先
async function toTasks(ctx) {
  const p = ctx.params, items = asList(p.list).length ? asList(p.list) : asList(toText(p.title).trim() ? [toText(p.title).trim()] : []), base = await readWhen(p.due, '期限'), out = []; if (!items.length) return [];
  for (const x of items.slice(0, 200)) {
    const o = x && typeof x === 'object' ? x : { title: String(x) }, title = clip(oneLine(o.title || o.name || o.text || o.content || o.task || '', 200), 200); if (!title) continue; let w = o.due || o.date ? await readWhen(o.due || o.date, '期限').catch(() => null) : null; if (w && !w.time && /^\d{1,2}:\d{2}$/.test(o.dueTime || '')) w = { ...w, time: o.dueTime }; w ||= base;
    out.push({ title, due: w?.date || null, dueTime: w?.time || null, priority: priOf(o.priority) || priOf(p.priority) || 'normal', projectId: p.projectId || o.projectId || null, note: toText(o.note && o.note !== title ? o.note : p.note || '').trim(), estimate: num(o.estimate ?? o.minutes) > 0 ? Math.round(num(o.estimate ?? o.minutes)) : null, tags: cleanTags(o.tags || []) });
  }
  return out;
}
const sameTask = (ctx, t) => store.all('task').find((x) => x.flowRef?.flow === ctx.flow?.id && x.flowRef?.node === ctx.node?.id && x.title === t.title && (x.due || null) === t.due && (x.projectId || null) === t.projectId && isTaskOpen(x));
defineNode({
  type: 'task.create', name: '建立待辦', desc: '一件，或把一份清單各變成一件', icon: 'square-check', group: 'action', keywords: '待辦 任務 新增 清單 todo',
  fields: [{ id: 'title', label: '標題', type: 'text', vars: true, placeholder: '回信給 {{trigger.from}}', hint: '有選清單時，以清單為準。' }, { id: 'list', label: '從清單建立', type: 'list', vars: true, hint: '清單裡每一項變成一件待辦，自己有寫期限的照它的。' }, DUE, { id: 'projectId', label: '專案', type: 'project' }, PRIORITY({ default: 'normal' }), { id: 'note', label: '備註', type: 'longtext', vars: true, advanced: true }, dedupeField('day')],
  outputs: [{ id: 'tasks', name: '建立的待辦', type: 'list', sample: [TASK] }, { id: 'count', name: '新增幾件', type: 'number', sample: 1 }, { id: 'taskId', name: '第一件的編號', type: 'text', sample: TASK.id }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '- 整理專案需求（今天到期・優先）' }],
  perm: 'tasks.write', level: 'create', summary: (p) => [p.list ? '清單裡每一項各一件' : p.title ? show(p.title) : '還沒填標題', p.due && show(p.due), nameById(p.projectId, '已刪掉的專案')].filter(Boolean).join('・'),
  preview: async (ctx) => { const l = await toTasks(ctx); return l.length ? `會新增 ${l.length} 件待辦${ctx.params.projectId ? `，放進「${nameById(ctx.params.projectId, '已刪掉的專案')}」` : ''}：\n${bullets(l.slice(0, 30).map((t) => `${t.title}${t.due ? `（${dayTitle(t.due)}${t.dueTime ? ' ' + t.dueTime : ''}到期）` : ''}`))}${l.length > 30 ? `\n……共 ${l.length} 件` : ''}` : '清單是空的，不會新增待辦。'; },
  run: async (ctx) => {
    const p = ctx.params, list = await toTasks(ctx); if (!list.length) { if (!p.list && !toText(p.title).trim()) throw fail('還沒填待辦的標題，也沒有選清單。'); ctx.log?.('清單是空的，沒有新增待辦'); return { tasks: [], count: 0, taskId: null, text: '' }; }
    const { value: made, undoId } = await write(list.length > 1 ? `自動化：建立 ${list.length} 件待辦` : `自動化：建立待辦「${list[0].title}」`, () => list.map((t, i) => { const twin = p.dedupe === 'off' ? null : sameTask(ctx, t); return twin ? { object: twin, reused: true, kept: true, twin: true } : upsert(ctx, 'task', { ...t, order: Date.now() + i }, { key: dedupeKey(ctx, [t.title, t.projectId], p.dedupe), i }); }));
    const fresh = made.filter((r) => !r.reused).length, kept = made.length - fresh; ctx.log?.(`新增 ${fresh} 件待辦${kept ? `，另外 ${kept} 件之前就有了` : ''}`); const rows = made.map((r) => taskRow(r.object)); return { tasks: rows, count: fresh, taskId: rows[0]?.id || null, text: bullets(rows.map(taskLine)), undoId, $undo: undoId };
  },
  undo: undoOf
});
export function findTask(v) { const x = Array.isArray(v) ? v[0] : v, id = typeof x === 'object' && x ? x.id || x.taskId : String(x ?? '').trim(); if (!id) throw fail('還沒選是哪一件待辦。'); const t = store.peek(id) || store.all('task').filter(isTaskOpen).find((o) => o.title === id); if (!t || t.kind !== 'task' || t.deletedAt) throw fail('找不到這件待辦，它可能已經改名或刪掉了。', 'notfound'); return t; }
const KEEP = { v: '', label: '不變' };
defineNode({
  type: 'task.update', name: '修改待辦', desc: '改狀態、期限或優先程度', icon: 'list-checks', group: 'action', keywords: '待辦 完成 延期 改期 狀態',
  fields: [{ id: 'taskId', label: '哪一件', type: 'object', kinds: ['task'], required: true, vars: true, hint: '也可以放「讀取待辦」給的清單，一次改好幾件。' }, { id: 'status', label: '狀態', type: 'select', default: '', options: [KEEP, ...TASK_STATUS.map((s) => ({ v: s.id, label: s.name }))] }, { ...DUE, placeholder: '不變', hint: '日期，或像說話一樣寫。寫「清除」就拿掉期限。' }, PRIORITY({ default: '', options: [KEEP, ...PRIORITIES.map((x) => ({ v: x.id, label: x.name }))] })],
  outputs: [{ id: 'task', name: '待辦', type: 'json', sample: TASK }, { id: 'count', name: '改了幾件', type: 'number', sample: 1 }],
  perm: 'tasks.write', level: 'update', summary: (p) => [hasVar(p.taskId) ? '前面的待辦' : p.taskId ? nameById(p.taskId, '已刪掉的待辦') : '還沒選待辦', p.status && `改成${TASK_STATUS.find((s) => s.id === p.status)?.name}`, p.due && `期限 ${show(p.due)}`, p.priority && `優先 ${PRIORITIES.find((x) => x.id === p.priority)?.name}`].filter(Boolean).join('・'),
  preview: async (ctx) => { const { list, patch } = await taskPatch(ctx.params), what = [patch.status && `狀態改成「${TASK_STATUS.find((s) => s.id === patch.status)?.name}」`, 'due' in patch && (patch.due ? `期限改到 ${dayTitle(patch.due)}${patch.dueTime ? ' ' + patch.dueTime : ''}` : '拿掉期限'), patch.priority && `優先程度改成「${PRIORITIES.find((x) => x.id === patch.priority)?.name}」`].filter(Boolean); return `會把 ${list.length} 件待辦${what.join('、')}：\n${bullets(list.slice(0, 20).map(titleOf))}`; },
  run: async (ctx) => {
    const { list, patch } = await taskPatch(ctx.params), { status, ...rest } = patch;
    const { undoId } = await write(list.length > 1 ? `自動化：修改 ${list.length} 件待辦` : `自動化：修改「${titleOf(list[0])}」`, () => { for (const t of list) { if (Object.keys(rest).length) store.update(t.id, rest); if (status === 'done') { if (isTaskOpen(t)) setTaskDone(t.id, true); } else if (status) store.update(t.id, { status, doneAt: null }); } });
    return { task: taskRow(store.peek(list[0].id)), count: list.length, undoId, $undo: undoId };
  },
  undo: undoOf
});
async function taskPatch(p) {
  const list = (Array.isArray(p.taskId) ? p.taskId : [p.taskId]).slice(0, 200).map((x) => findTask(x)); if (!list.length) throw fail('清單是空的，沒有待辦可以改。'); const patch = {};
  if (p.status) { if (!TASK_STATUS.some((s) => s.id === p.status)) throw fail(`沒有「${clip(p.status, 12)}」這種狀態。`); patch.status = p.status; } if (/^(清除|沒有|無|none)$/i.test(String(p.due ?? '').trim())) { patch.due = null; patch.dueTime = null; } else { const w = await readWhen(p.due, '期限'); if (w) { patch.due = w.date; patch.dueTime = w.time; } } if (p.priority) patch.priority = priOf(p.priority) || 'normal';
  if (!Object.keys(patch).length) throw fail('還沒選要改什麼：狀態、期限或優先程度至少改一個。'); return { list, patch };
}

// ---------- 日程 ----------
const EVENT = { id: 'event_sample', title: '專案週會', startAt: '2026-12-24T10:30:00+08:00', endAt: '2026-12-24T11:30:00+08:00', url: '#/calendar/2026-12-24/event_sample' };
const REMIND = [{ v: 0, label: '開始時' }, { v: 5, label: '5 分鐘前' }, { v: 10, label: '10 分鐘前' }, { v: 15, label: '15 分鐘前' }, { v: 30, label: '30 分鐘前' }, { v: 60, label: '1 小時前' }, { v: 1440, label: '1 天前' }];
async function toEvent(p) {
  const title = clip(oneLine(toText(p.title), 200), 200); if (!title) throw fail('還沒填日程的標題。'); const s = await readWhen(p.start, '開始時間'); if (!s) throw fail('還沒填開始時間。'); const allDay = !s.time; let endAt, startAt = atISO(s.date, s.time || '00:00');
  // 「90 分鐘」「25 分鐘後」「一小時後」都是「多久」，從開始時間算起。以前帶「後」的會從現在算，開始時間不是現在時，結束就跑到開始前面
  const long = await lengthOf(p.end); if (long) endAt = addMinutes(startAt, long);
  else { const e = await readWhen(p.end, '結束時間'); if (e) endAt = allDay ? atISO(addDays(e.date < s.date ? s.date : e.date, 1), '00:00') : atISO(/^\d{1,2}:\d{2}$/.test(String(p.end).trim()) ? s.date : e.date, e.time || '23:59'); else endAt = allDay ? atISO(addDays(s.date, 1), '00:00') : s.end ? atISO(s.date, s.end) : addMinutes(startAt, s.minutes || 60); }
  // 結束只寫了時刻（「下午五點半」「17:00」）：讀出來是今天的那個時刻，開始在別天時要換到開始的那一天。
  // 有說是哪一天的（「今晚八點」「明早九點」「週五下午三點」）不搬：那是使用者指定的日子，比開始早就照實說
  if (!allDay && Date.parse(endAt) <= Date.parse(startAt) && TIME_ONLY.test(String(p.end ?? ''))) { const same = atISO(s.date, endAt.slice(11, 16)); if (Date.parse(same) > Date.parse(startAt)) endAt = same; }
  if (!allDay && Date.parse(endAt) <= Date.parse(startAt)) { if (/^\d{1,2}:\d{2}$/.test(String(p.end ?? '').trim())) endAt = addMinutes(endAt, 1440); else throw fail(`結束時間（${endAt.slice(0, 16).replace('T', ' ')}）比開始時間早，請改一下。`); }
  return { title, startAt, endAt, allDay, timezone: settings.peek('cal.tz') || localTz(), category: CATEGORIES.some((c) => c.id === p.category) ? p.category : CATEGORIES.find((c) => c.name === p.category)?.id || 'other', location: toText(p.location).trim() || null, description: toText(p.description).trim(), reminders: asList(p.reminders).map(num).filter((n) => n !== null).map((offsetMinutes) => ({ offsetMinutes, channel: 'notification' })) };
}
/** 結束欄寫的是「多久」→ 幾分鐘；寫的是時刻、日期，或看不出來 → null */
async function lengthOf(v) {
  const s = String(v ?? '').trim(); if (!s || hasDate(s)) return null; const len = LENGTH.exec(s);
  if (len) { const n = /\d/.test(len[1]) ? +len[1] : len[1] === '半' ? 0.5 : (await import('../../nl/number.mjs')).chineseNumber(len[1]); return n > 0 ? Math.round(n * (/小時|鐘頭|h/i.test(len[2] || '') ? 60 : 1)) : null; }
  // 「一個半小時後」「1 小時 30 分後」：上面那條只認一個數字。拿掉「後」整句還是一段長度的，一樣從開始時間算
  const rest = s.replace(/\s*(?:之後|以後|後)$/, ''), [{ parseWhen }, { nlContext }] = await Promise.all([import('../../nl/index.mjs'), import('../../ai/rules.mjs')]), r = rest ? parseWhen(rest, nlContext()) : null;
  return r && r.durationMin > 0 && !r.date && !r.time && !r.end && r.span?.[0] === 0 && r.span[1] === rest.length ? Math.round(r.durationMin) : null;
}
// 整句只有時刻，沒有說哪一天。用「只認得這幾種寫法」來判斷，不用「沒有出現日子的字」：今晚、明早、今夜這類說法列不完，漏一個就會把使用者指定的日子默默換掉。
// 「當天、同一天」說的就是開始那一天，也算
const TIME_ONLY = /^\s*(?:(?:當天|當日|同一?天)(?:的)?)?\s*(?:早上|上午|中午|下午|傍晚|晚上|晚間|凌晨|半夜|清晨|午夜|[ap]\.?m\.?)?\s*(?:\d{1,2}\s*[:：]\s*\d{2}|(?:\d{1,2}|[零一二兩两三四五六七八九十]{1,3})\s*[點点時时](?:鐘|钟|整|半|[一三]刻|\s*(?:\d{1,2}|[零一二三四五六七八九十]{1,3})\s*分?)?|\d{1,2}(?=\s*[ap]))\s*(?:[ap]\.?m\.?)?\s*$/i;
const hasDate = (v) => /\d{4}-\d{2}/.test(String(v ?? '')), LENGTH = /^\s*(\d+(?:\.\d+)?|(?:半|[一二兩三四五六七八九十]{1,3})(?=\s*(?:分|個|小時|鐘頭)))\s*(分鐘|分|個?小時|個?鐘頭|h|m)?\s*(?:之?後)?\s*$/i;
const eventWhen = (e) => `${dayTitle(e.startAt.slice(0, 10))}${e.allDay ? '・整天' : ` ${fmtRange(e.startAt, e.endAt)}`}`;
const clash = (e, own) => (e.allDay ? [] : occurrencesOn(e.startAt.slice(0, 10)).filter((o) => !o.allDay && o.event.id !== own && o.event.busy !== 'free' && Date.parse(o.startAt) < Date.parse(e.endAt) && Date.parse(o.endAt) > Date.parse(e.startAt)));
defineNode({
  type: 'event.create', name: '建立日程', desc: '在日曆上新增一個行程', icon: 'calendar-plus', group: 'action', keywords: '日曆 行程 會議 排時間 新增',
  fields: [{ id: 'title', label: '標題', type: 'text', required: true, vars: true, placeholder: '專案週會' }, { id: 'start', label: '開始', type: 'text', required: true, vars: true, placeholder: '明天下午三點、{{slots.0.startAt}}', hint: '時間點，或像說話一樣寫。只寫日期就是整天。' }, { id: 'end', label: '結束', type: 'text', vars: true, placeholder: '一小時後', hint: '時間，或寫多久（例如 90 分鐘）。不填就是一小時。' }, { id: 'category', label: '分類', type: 'select', default: 'other', options: CATEGORIES.map((c) => ({ v: c.id, label: c.name })) }, { id: 'reminders', label: '提醒', type: 'multi', default: [], options: REMIND }, { id: 'location', label: '地點', type: 'text', vars: true, advanced: true }, { id: 'description', label: '說明', type: 'longtext', vars: true, advanced: true }, dedupeField('day')],
  outputs: [{ id: 'event', name: '日程', type: 'json', sample: EVENT }, { id: 'eventId', name: '日程編號', type: 'text', sample: EVENT.id }],
  perm: 'calendar.write', level: 'create', summary: (p) => [p.title ? show(p.title) : '還沒填標題', p.start && show(p.start)].filter(Boolean).join('・'),
  preview: async ({ params: p }) => { const e = await toEvent(p), c = clash(e); return joinParts([`會新增日程「${e.title}」：${eventWhen(e)}（${catName(e.category)}${e.allDay ? '' : `・${fmtDuration(diffMinutes(e.startAt, e.endAt))}`}）。`, c.length && `這段時間已經有：${c.map((o) => titleOf(o.event)).join('、')}`]); },
  run: async (ctx) => {
    const p = ctx.params, e = await toEvent(p), key = dedupeKey(ctx, [e.title, e.startAt], p.dedupe), { value: r, undoId } = await write(`自動化：建立日程「${e.title}」`, () => upsert(ctx, 'event', e, { key })); ctx.log?.(`${saved(r, '日程')}：${eventWhen(e)}`); const c = clash(e, r.object.id); if (c.length) ctx.log?.(`這段時間還有別的行程：${c.map((o) => titleOf(o.event)).join('、')}`, 'warn');
    return { event: eventRow(r.object), eventId: r.object.id, undoId, $undo: undoId };
  },
  undo: undoOf
});

// ---------- 收件箱 ----------
defineNode({
  type: 'inbox.add', name: '放進收件箱', desc: '先收起來，晚點再整理', icon: 'inbox', group: 'action', keywords: '收件箱 收集 暫存 靈感',
  fields: [{ id: 'text', label: '內容', type: 'longtext', vars: true, hint: '文字或網址。不填就用前一步的結果。' }, dedupeField('day')],
  outputs: [{ id: 'itemId', name: '收件編號', type: 'text', sample: 'inbox_sample' }],
  perm: 'inbox.write', level: 'create', summary: (p) => (p.text ? show(p.text) : '前一步的結果'),
  preview: async (ctx) => `會在收件箱放一筆：\n${clip(inputText(ctx, ctx.params.text, { rich: true }), 400) || '（沒有內容）'}`,
  run: async (ctx) => {
    const text = inputText(ctx, ctx.params.text, { rich: true }).trim(); if (!text) throw fail('沒有內容可以放進收件箱。'); const url = /^https?:\/\/\S+$/i.test(text) ? text : null, title = clip(oneLine(plainText(text).split('\n')[0], 80), 80) || '一則內容';
    const { value: r, undoId } = await write(`自動化：收進「${title}」`, () => upsert(ctx, 'inbox', { title, content: url ? '' : text, type: url ? 'link' : 'text', url, from: ctx.flow?.title ? `自動化「${clip(ctx.flow.title, 20)}」` : '自動化', state: 'new' }, { key: dedupeKey(ctx, text, ctx.params.dedupe) })); return { itemId: r.object.id, undoId, $undo: undoId };
  },
  undo: undoOf
});

// ---------- 資料庫 ----------
const findCollection = (id) => { const c = store.peek(id); if (!c || c.kind !== 'collection' || c.deletedAt) throw fail(id ? '找不到這個資料庫，它可能已經刪掉了。請重新選一次。' : '還沒選資料庫。', 'notfound'); return c; };
function toRecord(ctx) {
  const p = ctx.params, c = findCollection(p.collectionId), fields = c.fields || [], props = {}, lost = []; let title; for (const [k, v] of Object.entries(p.values || {})) { const key = k.trim(); if (!key) continue; if (/^(title|標題|名稱)$/i.test(key) && !fieldBy(fields, key)) { title = oneLine(toText(v), 200); continue; } const f = fieldBy(fields, key); if (f) props[f.id] = toCell(f, v); else lost.push(key); }
  const all = () => store.all('record').filter((r) => r.collectionId === c.id && !r.deletedAt); let old = null; if (p.recordId) { const id = typeof p.recordId === 'object' ? p.recordId.id : String(p.recordId).trim(); old = store.peek(id); if (old && (old.kind !== 'record' || old.collectionId !== c.id || old.deletedAt)) old = null; old ||= all().find((r) => r.title === id); if (!old) throw fail(`在「${clip(c.title, 14)}」裡找不到這筆資料，它可能已經刪掉了。`, 'notfound'); }
  else if (p.matchBy) { const f = fieldBy(fields, p.matchBy), byTitle = p.matchBy === 'title' || (!f && /^(標題|名稱)$/.test(p.matchBy)), want = byTitle ? title : f && props[f.id]; if (want !== undefined && want !== null && want !== '') old = all().find((r) => JSON.stringify(byTitle ? r.title : r.props?.[f.id] ?? null) === JSON.stringify(want)) || null; }
  return { c, fields, props, title, lost, old };
}
/** 欄位的規定（不能重複、一定要填、範圍）和在表格裡改是同一套；不合的整筆不寫，並說出是跟哪一筆重複 */
async function obey(c, values, old) { const { collectionSource } = await import('../../views/source.mjs'), { problemsOf } = await import('../../views/rules.mjs'), src = collectionSource(c.id), bad = src && problemsOf(src, values, { id: old?.id, whole: !old })[0]; if (bad) throw fail(bad.text, 'rule'); }
const fieldChoices = (p) => [{ v: '', label: '每次都新增' }, { v: 'title', label: '標題' }, ...(store.peek(p.collectionId)?.fields || []).map((f) => ({ v: f.id, label: f.name }))];
defineNode({
  type: 'record.save', name: '寫進資料庫', desc: '新增一筆，或更新現有的那一筆', icon: 'database', group: 'action', keywords: '資料庫 表格 新增 更新 欄位 紀錄',
  fields: [{ id: 'collectionId', label: '資料庫', type: 'collection', required: true }, { id: 'values', label: '欄位', type: 'map', required: true, vars: true, hint: '左邊是欄位名稱（標題也可以），右邊是內容。' }, { id: 'recordId', label: '更新哪一筆', type: 'object', kinds: ['record'], vars: true, hint: '不選就新增一筆。' }, { id: 'matchBy', label: '這一欄相同就更新', type: 'select', default: '', options: fieldChoices, when: (p) => !p.recordId, advanced: true, hint: '例如選「網址」，網址一樣的就更新，沒有才新增。' }, dedupeField('run')],
  outputs: [{ id: 'record', name: '資料', type: 'json', sample: { id: 'record_sample', title: '森林木屋參考圖', 狀態: '已整理' } }, { id: 'recordId', name: '資料編號', type: 'text', sample: 'record_sample' }],
  perm: 'database.write', level: 'update', summary: (p) => { const k = Object.keys(p.values || {}); return [p.collectionId ? nameById(p.collectionId, '已刪掉的資料庫') : '還沒選資料庫', p.recordId || p.matchBy ? '更新' : '新增', k.length ? clip(k.join('、'), 16) : ''].filter(Boolean).join('・'); },
  preview: async (ctx) => { const { c, fields, props, title, old } = toRecord(ctx), row = recordRow({ id: '', kind: 'record', collectionId: c.id, title: title ?? old?.title ?? '未命名', props }, fields), lines = Object.entries(ctx.params.values || {}).map(([k]) => `${k}：${oneLine(toText(/^(title|標題|名稱)$/i.test(k) && !fieldBy(fields, k) ? row.title : row[fieldBy(fields, k)?.name] ?? '（沒有這個欄位）'), 80)}`); return `會${old ? `更新「${c.title}」裡的「${titleOf(old)}」` : `在「${c.title}」新增一筆`}：\n${bullets(lines)}`; },
  run: async (ctx) => {
    const { c, fields, props, title, lost, old } = toRecord(ctx), p = ctx.params; if (!Object.keys(props).length && title === undefined) throw fail(lost.length ? `「${clip(c.title, 14)}」裡沒有這些欄位：${lost.join('、')}。` : '還沒填任何欄位。'); if (lost.length) ctx.log?.(`「${c.title}」沒有這些欄位，略過了：${lost.join('、')}`, 'warn'); await obey(c, { ...props, ...(title !== undefined ? { title } : null) }, old);
    const { value: r, undoId } = await write(`自動化：寫進「${titleOf(c)}」`, () => (old ? { object: store.update(old.id, { ...(title !== undefined ? { title } : {}), props: { ...old.props, ...props } }), reused: true } : upsert(ctx, 'record', { title: title ?? firstText(fields, props) ?? '未命名', collectionId: c.id, props, order: Date.now() }, { key: dedupeKey(ctx, [c.id, title, props], p.dedupe) }))); return { record: recordRow(r.object, fields), recordId: r.object.id, undoId, $undo: undoId };
  },
  undo: undoOf
});
const firstText = (fields, props) => { for (const f of fields) if (['text', 'longtext', 'url', 'email'].includes(f.type) && typeof props[f.id] === 'string' && props[f.id]) return clip(props[f.id], 80); return undefined; };
