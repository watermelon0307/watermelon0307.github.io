// 會動到資料的步驟：筆記、待辦、日程、收件箱、資料庫、通知、信件、檔案、備份、還原點、MCP。
// 寫入都經過 util 的 write，可以整批撤銷；重複執行時更新同一份，不會多出一樣的。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { blobs } from '../../core/blobs.mjs';
import { tools, titleOf, routeOf } from '../../core/registry.mjs';
import { CATEGORIES, PRIORITIES, TASK_STATUS, catName } from '../../core/kinds.mjs';
import { today, addDays, atISO, nowISO, fmtRange, fmtRelDay, toISO } from '../../core/time.mjs';
import { announce } from '../../core/remind.mjs';
import { connectionsFor, filesOf, runAction, connection } from '../../connect/index.mjs';
import { actionOf } from '../../connect/registry.mjs';
import { defineNode } from '../registry.mjs';
import { findNote } from './data.mjs';
import { eventRow, taskRow, noteRow, recordRow, fieldBy, toCell, fileRow } from './shape.mjs';
import { write, undoOf, upsert, dedupeField, dedupeKey, inputText, asList, uniq, readWhen, clip, oneLine, show, fail, plainText, sizeText, toText, itemText, hasVar, bullets } from './util.mjs';

const T = (id, label, o) => ({ id, label, type: 'text', vars: true, ...o });
const notes = () => import('../../modules/notes/data.mjs');
// 內文第一個大標題和筆記標題一樣就不重複寫；不一樣就留在內文
const blocksOf = async (md, title = '') => { const { mdToBlocks } = await import('../../fmt/md.mjs'), r = mdToBlocks(String(md || ''), { tex: true }); return r.title && r.title.trim() !== title ? mdToBlocks(String(md), { tex: true, keepTitle: true }).blocks : r.blocks; };
const tagList = (v) => uniq(asList(v).flatMap((t) => String(typeof t === 'object' ? t.word || t.title || t.name || '' : t).split(/[,，、\s]+/)).map((t) => t.trim().replace(/^#/, '')).filter(Boolean)).slice(0, 20);
const one = (v) => { const x = Array.isArray(v) ? v[0] : v; return x && typeof x === 'object' ? x.id : String(x ?? '').trim(); };
const live = (id, kind, name) => { const o = store.peek(id); if (!o || o.kind !== kind || o.deletedAt) throw fail(`找不到這${name}，它可能已經刪掉了。請重新選一次。`, 'notfound'); return o; };

// ---------- 筆記 ----------
defineNode({
  type: 'note.create', name: '建立筆記', desc: '把結果寫成一則新的筆記', icon: 'notebook-pen', group: 'action', level: 'create', keywords: '筆記 新增 寫 存成',
  fields: [T('title', '標題', { required: true, placeholder: '晨間簡報 {{current_date}}' }), { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '可以用 Markdown。不填就用前一步的結果。' }, { id: 'folderId', label: '放在哪個資料夾', type: 'folder' }, { id: 'tags', label: '標籤', type: 'tags', vars: true }, dedupeField()],
  outputs: [{ id: 'note', name: '筆記', type: 'json', sample: { id: 'note_sample', title: '晨間簡報 2026-12-24', url: '#/notes/note_sample' } }, { id: 'noteId', name: '筆記編號', type: 'text', sample: 'note_sample' }, { id: 'title', name: '標題', type: 'text', sample: '晨間簡報 2026-12-24' }],
  perm: 'notes.write', summary: (p) => (p.title ? show(p.title) : '還沒填標題'),
  preview: async (ctx) => `會新增一則筆記「${clip(ctx.params.title, 40)}」\n${clip(plainText(inputText(ctx, ctx.params.content)), 400)}`,
  run: async (ctx) => {
    const p = ctx.params, md = inputText(ctx, p.content), title = oneLine(p.title, 120) || '未命名', blocks = await blocksOf(md, title), { excerptOf } = await notes(), key = dedupeKey(ctx, title, p.dedupe);
    const { value, undoId } = await write(`自動化：建立筆記「${clip(title, 20)}」`, () => upsert(ctx, 'note', { title, type: 'block_document', blocks, folderId: p.folderId && store.peek(p.folderId) ? p.folderId : null, tags: tagList(p.tags), excerpt: excerptOf(blocks, title) }, { key }));
    if (value.kept) ctx.log('今天已經有這一則，而且你改過，這次沒有蓋掉。', 'warn'); const o = value.object; return { note: noteRow(o, md), noteId: o.id, title: titleOf(o), undoId, $undo: undoId };
  }, undo: undoOf
});
defineNode({
  type: 'note.append', name: '接著寫進筆記', desc: '在現有筆記的最後或最前面加內容', icon: 'file-pen', group: 'action', level: 'update', keywords: '筆記 附加 追加 接續 日誌',
  fields: [{ id: 'noteId', label: '哪一則', type: 'object', kinds: ['note'], required: true, vars: true }, { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, { id: 'position', label: '加在哪裡', type: 'select', default: 'end', options: [{ v: 'end', label: '最後面' }, { v: 'start', label: '最前面' }] }],
  outputs: [{ id: 'noteId', name: '筆記編號', type: 'text', sample: 'note_sample' }, { id: 'title', name: '標題', type: 'text', sample: '每週紀錄' }],
  perm: 'notes.write', summary: (p) => (hasVar(p.noteId) ? '前面的那則' : p.noteId ? clip(titleOf(store.peek(p.noteId)) || '已刪掉的筆記', 18) : '還沒選筆記'),
  preview: async (ctx) => `會在「${titleOf(findNote(ctx.params.noteId))}」${ctx.params.position === 'start' ? '最前面' : '最後面'}加上：\n${clip(plainText(inputText(ctx, ctx.params.content)), 400)}`,
  run: async (ctx) => { const p = ctx.params, n = findNote(p.noteId), add = await blocksOf(inputText(ctx, p.content)), { excerptOf } = await notes(), { snapshot } = await import('../../core/versions.mjs'); await snapshot(n.id, '自動化寫入前'); const { undoId } = await write(`自動化：寫進「${clip(titleOf(n), 20)}」`, () => { const old = (store.peek(n.id).blocks || []).slice(); while (p.position !== 'start' && old.length && old[old.length - 1].type === 'paragraph' && !(old[old.length - 1].content || '').trim()) old.pop(); const blocks = p.position === 'start' ? [...add, ...old] : [...old, ...add]; store.update(n.id, { blocks, excerpt: excerptOf(blocks, n.title) }); }); return { noteId: n.id, title: titleOf(n), undoId, $undo: undoId }; }, undo: undoOf
});
defineNode({
  type: 'note.tag', name: '幫筆記加標籤', desc: '加上標籤，原本的會留著', icon: 'tag', group: 'action', level: 'update', keywords: '筆記 標籤 分類',
  fields: [{ id: 'noteId', label: '哪一則', type: 'object', kinds: ['note'], required: true, vars: true }, { id: 'tags', label: '標籤', type: 'tags', required: true, vars: true }],
  outputs: [{ id: 'noteId', name: '筆記編號', type: 'text', sample: 'note_sample' }, { id: 'tags', name: '現在的標籤', type: 'list', sample: ['遊戲開發', '主城'] }],
  perm: 'notes.write', summary: (p) => (p.tags?.length ? show(p.tags) : '還沒填標籤'),
  preview: async ({ params: p }) => `會幫「${titleOf(findNote(p.noteId))}」加上：${tagList(p.tags).map((t) => '#' + t).join(' ') || '（沒有標籤可以加）'}`,
  run: async (ctx) => { const n = findNote(ctx.params.noteId), tags = uniq([...(n.tags || []), ...tagList(ctx.params.tags)]); if (tags.length === (n.tags || []).length) return { noteId: n.id, tags }; const { undoId } = await write(`自動化：幫「${clip(titleOf(n), 20)}」加標籤`, () => store.update(n.id, { tags })); return { noteId: n.id, tags, undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 待辦 ----------
const PRIO = { id: 'priority', label: '重要程度', type: 'select', default: 'normal', options: PRIORITIES.map((p) => ({ v: p.id, label: p.name })) };
// 清單的每一筆 → 待辦：文字、{ title, due }、上一步抽出來的都可以
async function taskRows(p) {
  const list = p.list === undefined || p.list === '' || (Array.isArray(p.list) && !p.list.length) ? null : asList(p.list), out = [];
  for (const x of list || [p.title]) { const o = x && typeof x === 'object' ? x : { title: x }, title = oneLine(o.title || o.name || o.task || itemText(o), 120).replace(/^(?:[-*•]\s+)?(?:\[[ x]?\]\s*)?/i, ''); if (!title) continue; const w = o.due ? await readWhen(o.dueTime ? `${o.due} ${o.dueTime}` : o.due, '期限').catch(() => null) : null, base = w || (p.due ? await readWhen(p.due, '期限') : null); out.push({ title, due: base?.date || null, dueTime: base?.time || null, priority: PRIORITIES.some((k) => k.id === o.priority) ? o.priority : p.priority || 'normal', note: typeof o.note === 'string' ? o.note : '' }); }
  return out;
}
defineNode({
  type: 'task.create', name: '新增待辦', desc: '加一件，或把清單的每一筆都變成待辦', icon: 'list-plus', group: 'action', level: 'create', keywords: '待辦 任務 新增 清單',
  fields: [T('title', '標題', { required: true, when: (p) => !p.list || !p.list.length }), { id: 'list', label: '或整份清單', type: 'list', vars: true, hint: '選了清單，就每一筆建一件待辦。' }, T('due', '期限', { placeholder: '明天、三天後、2026-12-24' }), { id: 'projectId', label: '專案', type: 'project' }, PRIO, dedupeField()],
  outputs: [{ id: 'tasks', name: '新增的待辦', type: 'list', sample: [{ id: 'task_sample', title: '整理專案需求', due: '2026-12-24' }] }, { id: 'count', name: '幾件', type: 'number', sample: 1 }, { id: 'taskId', name: '第一件的編號', type: 'text', sample: 'task_sample' }],
  perm: 'tasks.write', summary: (p) => (p.list?.length ? '清單的每一筆' : p.title ? show(p.title) : '還沒填標題'),
  preview: async ({ params: p }) => { const l = await taskRows(p); return l.length ? `會新增 ${l.length} 件待辦：\n${bullets(l.slice(0, 20).map((t) => `${t.title}${t.due ? `（${fmtRelDay(t.due)}${t.dueTime ? ' ' + t.dueTime : ''}）` : ''}`))}` : '沒有要新增的待辦。'; },
  run: async (ctx) => { const p = ctx.params, rows = await taskRows(p); if (!rows.length) return { tasks: [], count: 0, taskId: '' }; const projectId = p.projectId && store.peek(p.projectId) ? p.projectId : null, { value, undoId } = await write(`自動化：新增 ${rows.length} 件待辦`, () => rows.map((r, i) => upsert(ctx, 'task', { ...r, status: 'todo', projectId }, { key: dedupeKey(ctx, r.title, p.dedupe), i }))), kept = value.filter((v) => v.kept).length; if (kept) ctx.log(`有 ${kept} 件已經存在而且你改過，沒有蓋掉。`, 'warn'); return { tasks: value.map((v) => taskRow(v.object)), count: value.length, taskId: value[0].object.id, undoId, $undo: undoId }; }, undo: undoOf
});
defineNode({
  type: 'task.update', name: '修改待辦', desc: '改狀態、期限或重要程度', icon: 'square-check', group: 'action', level: 'update', keywords: '待辦 任務 完成 延期 狀態',
  fields: [{ id: 'taskId', label: '哪一件', type: 'object', kinds: ['task'], required: true, vars: true }, { id: 'status', label: '狀態', type: 'select', default: '', options: [{ v: '', label: '不改' }, ...TASK_STATUS.map((s) => ({ v: s.id, label: s.name }))] }, T('due', '新的期限', { placeholder: '不填就不改' }), { ...PRIO, default: '', options: [{ v: '', label: '不改' }, ...PRIO.options] }],
  outputs: [{ id: 'task', name: '待辦', type: 'json', sample: { id: 'task_sample', title: '整理專案需求', status: 'done' } }],
  perm: 'tasks.write', summary: (p) => [p.status && TASK_STATUS.find((s) => s.id === p.status)?.name, p.due && `期限改成 ${show(p.due)}`, p.priority && PRIORITIES.find((x) => x.id === p.priority)?.name].filter(Boolean).join('・') || '還沒說要改什麼',
  preview: async ({ params: p }) => `會修改「${titleOf(live(one(p.taskId), 'task', '件待辦'))}」${p.status ? `，狀態改成${TASK_STATUS.find((s) => s.id === p.status)?.name}` : ''}${p.due ? `，期限改成 ${p.due}` : ''}`,
  run: async ({ params: p }) => { const t = live(one(p.taskId), 'task', '件待辦'), w = p.due ? await readWhen(p.due, '期限') : null, { setTaskDone } = await import('../../core/agenda.mjs'); const { undoId } = await write(`自動化：修改「${clip(titleOf(t), 20)}」`, () => { const patch = { ...(w ? { due: w.date, dueTime: w.time || null } : {}), ...(p.priority ? { priority: p.priority } : {}), ...(p.status && p.status !== 'done' ? { status: p.status } : {}) }; if (Object.keys(patch).length) store.update(t.id, patch); if (p.status === 'done') setTaskDone(t.id, true); }); return { task: taskRow(store.peek(t.id)), undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 日程、收件箱 ----------
async function eventData(p) {
  const title = oneLine(p.title, 120); if (!title) throw fail('要給這個日程一個名稱。'); const a = await readWhen(p.start, '開始時間'); if (!a) throw fail('還沒填什麼時候開始。'); const b = p.end ? await readWhen(p.end, '結束時間') : null;
  if (!a.time) { const last = b?.date && b.date >= a.date ? b.date : a.date; return { title, allDay: true, startAt: atISO(a.date, '00:00'), endAt: atISO(addDays(last, 1), '00:00') }; }
  const startAt = atISO(a.date, a.time); let endAt = b?.time ? atISO(/^\s*\d{1,2}:\d{2}\s*$/.test(String(p.end)) ? a.date : b.date, b.time) : a.end ? atISO(a.date, a.end) : null; if (!endAt || Date.parse(endAt) <= Date.parse(startAt)) endAt = toISO(new Date(Date.parse(startAt) + (a.minutes || Number(p.minutes) || 60) * 60000)); return { title, allDay: false, startAt, endAt };
}
defineNode({
  type: 'event.create', name: '新增日程', desc: '在行事曆排一個時間', icon: 'calendar-plus', group: 'action', level: 'create', keywords: '日曆 行程 會議 排 新增',
  fields: [T('title', '標題', { required: true }), T('start', '開始', { required: true, placeholder: '明天下午三點、2026-12-24 15:00' }), T('end', '結束', { placeholder: '不填就排一小時' }), T('location', '地點', { advanced: true }), { id: 'category', label: '分類', type: 'select', default: 'other', options: CATEGORIES.map((c) => ({ v: c.id, label: c.name })) }, { id: 'reminders', label: '提早多久提醒', type: 'duration', placeholder: '不提醒' }, { id: 'note', label: '備註', type: 'longtext', vars: true, advanced: true }, dedupeField()],
  outputs: [{ id: 'event', name: '日程', type: 'json', sample: { id: 'event_sample', title: '專案週會', startAt: '2026-12-24T10:30:00+08:00' } }, { id: 'eventId', name: '日程編號', type: 'text', sample: 'event_sample' }],
  perm: 'calendar.write', summary: (p) => [p.title && show(p.title), p.start && show(p.start)].filter(Boolean).join('・') || '還沒填標題',
  preview: async ({ params: p }) => { const e = await eventData(p); return `會新增日程「${e.title}」\n${fmtRelDay(e.startAt)} ${e.allDay ? '整天' : fmtRange(e.startAt, e.endAt)}${p.category ? `・${catName(p.category)}` : ''}`; },
  run: async (ctx) => { const p = ctx.params, e = await eventData(p), before = Number(p.reminders); const { value, undoId } = await write(`自動化：新增「${clip(e.title, 20)}」`, () => upsert(ctx, 'event', { ...e, category: p.category || 'other', location: p.location || '', description: p.note || '', ...(p.reminders !== undefined && p.reminders !== '' && before >= 0 ? { reminders: [{ offsetMinutes: before, channel: 'app' }] } : {}) }, { key: dedupeKey(ctx, [e.title, e.startAt], p.dedupe) })); return { event: eventRow(value.object), eventId: value.object.id, undoId, $undo: undoId }; }, undo: undoOf
});
defineNode({
  type: 'inbox.add', name: '放進收件箱', desc: '先收著，晚點再整理', icon: 'inbox', group: 'action', level: 'create', keywords: '收件箱 暫存 收集',
  fields: [{ id: 'text', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, dedupeField()],
  outputs: [{ id: 'itemId', name: '編號', type: 'text', sample: 'inbox_sample' }],
  perm: 'inbox.write', summary: (p) => (p.text ? show(p.text) : '前一步的結果'), preview: async (ctx) => `會放進收件箱：\n${clip(inputText(ctx, ctx.params.text), 300)}`,
  run: async (ctx) => { const text = inputText(ctx, ctx.params.text).trim(); if (!text) throw fail('沒有內容可以放進收件箱。', 'empty'); const url = /^https?:\/\/\S+$/.test(text) ? text : null; const { value, undoId } = await write('自動化：放進收件箱', () => upsert(ctx, 'inbox', { title: '', content: text, url, files: [], type: url ? 'link' : 'text', from: 'flow', state: 'new' }, { key: dedupeKey(ctx, text, ctx.params.dedupe) })); return { itemId: value.object.id, undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 資料庫 ----------
const cellsOf = (c, values) => { const props = {}, lost = []; let title; for (const [k, v] of Object.entries(values || {})) { if (!k.trim()) continue; if (['title', '標題', '名稱'].includes(k.trim()) && !fieldBy(c.fields || [], k.trim())) { title = oneLine(toText(v), 200); continue; } const f = fieldBy(c.fields || [], k.trim()); if (f) props[f.id] = toCell(f, v); else lost.push(k); } return { title, props, lost }; };
defineNode({
  type: 'record.save', name: '寫進資料庫', desc: '新增一筆，或修改現有的一筆', icon: 'database', group: 'action', level: 'create', keywords: '資料庫 表格 新增 修改 欄位',
  fields: [{ id: 'collectionId', label: '資料庫', type: 'collection', required: true }, { id: 'recordId', label: '改哪一筆', type: 'object', kinds: ['record'], vars: true, hint: '不填就是新增。' }, { id: 'values', label: '欄位與內容', type: 'map', vars: true, required: true, hint: '左邊寫欄位名稱，標題就寫「標題」。', keys: (p) => ['標題', ...(store.peek(p.collectionId)?.fields || []).map((f) => f.name)] }, dedupeField('run')],
  outputs: [{ id: 'record', name: '那筆資料', type: 'json', sample: { id: 'record_sample', title: '森林木屋參考圖' } }, { id: 'recordId', name: '資料編號', type: 'text', sample: 'record_sample' }],
  perm: 'database.write', summary: (p) => (p.collectionId ? `${p.recordId ? '改' : '加到'}「${clip(titleOf(store.peek(p.collectionId)) || '已刪掉的資料庫', 14)}」` : '還沒選資料庫'),
  preview: async ({ params: p }) => `會${p.recordId ? '修改' : '新增'}「${titleOf(live(p.collectionId, 'collection', '個資料庫'))}」的一筆：\n${bullets(Object.entries(p.values || {}).map(([k, v]) => `${k}：${clip(toText(v), 60)}`))}`,
  run: async (ctx) => { const p = ctx.params, c = live(p.collectionId, 'collection', '個資料庫'), { title, props, lost } = cellsOf(c, p.values); if (lost.length) ctx.log(`「${titleOf(c)}」沒有這些欄位，先略過：${lost.join('、')}`, 'warn'); const old = one(p.recordId) ? live(one(p.recordId), 'record', '筆資料') : null; const { value, undoId } = await write(`自動化：寫進「${clip(titleOf(c), 20)}」`, () => (old ? { object: store.update(old.id, { ...(title !== undefined ? { title } : {}), props: { ...old.props, ...props } }) } : upsert(ctx, 'record', { title: title || '', collectionId: c.id, home: c.home || undefined, props }, { key: dedupeKey(ctx, [title, props], p.dedupe) }))); return { record: recordRow(value.object, c.fields), recordId: value.object.id, undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 通知 ----------
const WAYS = [{ v: 'app', label: '芝芝裡的提醒卡' }, { v: 'system', label: '系統通知' }, { v: 'voice', label: '念出來' }, { v: 'pet', label: '桌寵說話' }];
export const petSay = (text, open) => globalThis.dispatchEvent?.(new CustomEvent('chizu-pet', { detail: { text, open } }));
defineNode({
  type: 'notification.send', name: '發送通知', desc: '用提醒卡、系統通知、語音或桌寵告訴你', icon: 'bell', group: 'action', level: 'create', keywords: '通知 提醒 念 語音 桌寵 推播',
  fields: [T('title', '標題', { required: true }), { id: 'body', label: '內容', type: 'longtext', vars: true }, { id: 'channel', label: '怎麼通知', type: 'select', default: 'app', options: WAYS }, T('open', '點了打開哪裡', { placeholder: '#/today', advanced: true }), { id: 'urgent', label: '安靜時段也要通知', type: 'toggle', default: false, advanced: true }],
  outputs: [{ id: 'sent', name: '有沒有通知到', type: 'text', sample: 'true' }],
  perm: 'notification.send', summary: (p) => (p.title ? show(p.title) : '還沒填標題'), preview: async ({ params: p }) => `會通知你：${p.title}${p.body ? `\n${clip(plainText(p.body), 200)}` : ''}`,
  run: async (ctx) => {
    const p = ctx.params, title = oneLine(p.title, 80), body = clip(plainText(toText(p.body)), 400), open = /^#\//.test(p.open || '') ? p.open : ctx.flow?.id ? '#/flow/run/' + ctx.run.id : '#/today', key = `flow-${ctx.run?.id}-${ctx.key || ctx.node?.id}`;
    if (p.channel === 'voice') { const { speak, canSpeak } = await import('../../core/speech.mjs'), { inQuiet } = await import('../../core/remind.mjs'); if (canSpeak() && (p.urgent || !inQuiet())) { speak([title, body].filter(Boolean).join('。'), { id: key }).catch((e) => ctx.log(`念不出來：${e.message}`, 'warn')); announce({ key, title, body, open, icon: 'volume-2', system: false }); return { sent: true }; } ctx.log(canSpeak() ? '現在是安靜時段，改成放提醒卡。' : '這個瀏覽器沒有朗讀功能，改成提醒卡。', 'warn'); }
    if (p.channel === 'pet' && settings.peek('pet.on', false)) { petSay([title, body].filter(Boolean).join('\n'), open); return { sent: true }; }
    if (p.channel === 'system') { const { permission, whyNot } = await import('../../core/notify.mjs'); if (permission.peek() !== 'granted') ctx.log(whyNot() || '還沒有允許系統通知，先放在芝芝的提醒卡。到設定的「提醒」打開。', 'warn'); }
    announce({ key, title, body, open, icon: 'workflow', urgent: !!p.urgent, system: p.channel === 'system' ? true : undefined }); return { sent: true };
  }
});

// ---------- 信件 ----------
const MAILBOX = { id: 'connection', label: '信箱', type: 'connection', service: 'mail', required: true }, MAIL = [MAILBOX, T('to', '收件人', { required: true, placeholder: 'an@example.com' }), T('subject', '主旨', { required: true }), { id: 'body', label: '內文', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }];
const mailText = (ctx) => `收件人：${toText(ctx.params.to)}\n主旨：${ctx.params.subject}\n\n${clip(inputText(ctx, ctx.params.body), 1200)}`;
async function mailWith(ctx, ids, body) { const c = connection(ctx.params.connection); if (!c) throw fail('這一步用的信箱已經不在了，重新選一個。', 'missing'); const id = ids.find((i) => actionOf(c.service, i)); if (!id) throw fail(`${c.name} 不能做這件事，換一個信箱試試。`, 'unsupported'); return runAction(c.id, id, { to: toText(ctx.params.to), subject: ctx.params.subject, body }, { signal: ctx.signal, log: ctx.log }); }
defineNode({ type: 'mail.draft', name: '寫信件草稿', desc: '存進信箱的草稿，不會寄出', icon: 'mail-plus', group: 'action', level: 'create', keywords: '郵件 草稿 email 寫信', fields: MAIL, outputs: [{ id: 'draftId', name: '草稿編號', type: 'text', sample: 'draft_1' }], perm: 'mail.draft', summary: (p) => (p.subject ? show(p.subject) : '還沒填主旨'), preview: async (ctx) => `會存成草稿，不會寄出\n${mailText(ctx)}`, run: async (ctx) => { const r = await mailWith(ctx, ['create_draft', 'draft'], inputText(ctx, ctx.params.body)); return { draftId: r.id || r.draftId || '' }; } });
defineNode({ type: 'mail.send', name: '寄信', desc: '寄出之後收不回來', icon: 'send', group: 'action', level: 'external', once: true, always: true, keywords: '郵件 寄出 email', fields: MAIL, outputs: [{ id: 'sent', name: '寄出了嗎', type: 'text', sample: 'true' }, { id: 'id', name: '信件編號', type: 'text', sample: 'mail_1' }], perm: 'mail.send', summary: (p) => (p.to ? `寄給 ${show(p.to)}` : '還沒填收件人'), preview: async (ctx) => `會寄出這封信\n${mailText(ctx)}`, run: async (ctx) => { const r = await mailWith(ctx, ['send_mail', 'send'], inputText(ctx, ctx.params.body)); return { sent: true, id: r.id || '' }; } });

// ---------- 檔案 ----------
const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().slice(0, 120);
/** 把 Blob 存成芝芝裡的檔案（不會被當成沒人用的清掉） */
export async function saveFile(ctx, blob, name) { const blobId = await blobs.put(blob, { name }); const { value, undoId } = await write(`自動化：存檔案「${clip(name, 20)}」`, () => store.create('file', { title: name, blobId, mime: blob.type, size: blob.size, source: 'flow' })); return { file: { ...fileRow({ id: blobId, name, mime: blob.type, size: blob.size, at: nowISO() }), url: routeOf(value) }, undoId }; }
defineNode({
  type: 'file.write', name: '存成檔案', desc: '把文字存成 Markdown、CSV 或其他文字檔', icon: 'file-plus', group: 'action', level: 'create', keywords: '檔案 匯出 儲存 csv markdown txt',
  fields: [T('name', '檔名', { required: true, placeholder: '每週報告 {{current_date}}.md', hint: '沒有寫副檔名就存成 .md。' }), { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, { id: 'download', label: '同時下載到這台裝置', type: 'toggle', default: false }],
  outputs: [{ id: 'file', name: '檔案', type: 'file', sample: { id: 'blob_sample', name: '每週報告.md', size: 2048 } }, { id: 'name', name: '檔名', type: 'text', sample: '每週報告.md' }],
  perm: 'files.write', summary: (p) => (p.name ? show(p.name) : '還沒填檔名'), preview: async (ctx) => `會存一個檔案「${ctx.params.name}」\n${clip(inputText(ctx, ctx.params.content), 300)}`,
  run: async (ctx) => { const p = ctx.params, name = safeName(/\.[a-z0-9]{1,5}$/i.test(p.name) ? p.name : p.name + '.md') || '未命名.md', { typeOf } = await import('../../connect/filein.mjs'), text = inputText(ctx, p.content), blob = new Blob([/\.csv$/i.test(name) ? '\ufeff' : '', text], { type: typeOf(name) }), { file, undoId } = await saveFile(ctx, blob, name); if (p.download) (await import('../../core/ui.mjs')).download(blob, name); return { file, name, undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 備份、還原點 ----------
const WHERE = () => [{ v: 'device', label: '下載到這台裝置' }, ...connectionsFor({ can: 'files' }).map((c) => ({ v: c.id, label: c.name }))], SCOPE = [{ v: 'all', label: '全部資料' }, { v: 'light', label: '全部資料，不含檔案' }, { v: 'notes', label: '只有筆記（Markdown）' }];
defineNode({
  type: 'backup.run', name: '備份', desc: '打包下載，或存到你連接的空間', icon: 'archive', group: 'action', level: 'create', keywords: '備份 webdav 匯出 打包 雲端',
  fields: [{ id: 'target', label: '存到哪裡', type: 'select', required: true, options: WHERE, hint: '要存到雲端或資料夾，先到「應用連接」連好。' }, { id: 'what', label: '備份什麼', type: 'select', default: 'all', options: SCOPE }, { id: 'incremental', label: '沒有變動就不備份', type: 'toggle', default: true }, T('folder', '子資料夾', { default: '芝芝備份', advanced: true, when: (p) => p.target && p.target !== 'device' }), { id: 'keep', label: '最多留幾份', type: 'number', default: 14, min: 0, max: 365, advanced: true, when: (p) => p.target && p.target !== 'device', hint: '超過就刪最舊的，只刪這一步自己存的。填 0 就都留著。' }],
  outputs: [{ id: 'text', name: '結果說明', type: 'text', sample: '備份了 128 則，共 2.4 MB' }, { id: 'files', name: '幾個檔案', type: 'number', sample: 1 }, { id: 'bytes', name: '大小（位元組）', type: 'number', sample: 2516582 }, { id: 'name', name: '檔名', type: 'text', sample: '芝芝備份-2026-12-24.chizu' }],
  perm: (p) => (p.target && p.target !== 'device' ? ['backup.run', 'backup.upload'] : 'backup.run'), summary: (p) => `${SCOPE.find((s) => s.v === (p.what || 'all'))?.label}・${WHERE().find((w) => w.v === p.target)?.label || '還沒選存到哪裡'}`,
  preview: async ({ params: p }) => `會備份${SCOPE.find((s) => s.v === (p.what || 'all'))?.label}，存到${WHERE().find((w) => w.v === p.target)?.label || '你選的地方'}。`,
  run: async (ctx) => {
    const p = ctx.params, key = `flow.backup.${ctx.flow?.id}.${ctx.node?.id}`, last = (await db.kvGet(key)) || {}, what = p.what || 'all', list = what === 'notes' ? store.all('note', { archived: true }) : store.everything({ trash: true }), stamp = `${what}|${list.length}|${list.reduce((m, o) => Math.max(m, Date.parse(o.updatedAt) || 0), 0)}|${list.reduce((n, o) => n + (o.version || 0), 0)}`;
    if (p.incremental && last.stamp === stamp && last.target === p.target) { ctx.log('上次備份之後沒有變動，這次不用重做。'); return { text: '上次備份之後沒有變動，這次略過。', files: 0, bytes: 0, name: last.name || '' }; }
    let blob, name, count = list.length;
    if (what === 'notes') { const { vaultZip } = await import('../../modules/notes/files.mjs'), r = await vaultZip(list.filter((n) => !n.secret && !n.deletedAt)); blob = new Blob([r], { type: 'application/zip' }); name = `芝芝筆記-${today()}.zip`; } else { const { makeBackup } = await import('../../modules/sync/backup.mjs'), r = await makeBackup({ files: what === 'all' }); blob = r.blob; name = r.name; count = r.count; }
    if (!p.target || p.target === 'device') (await import('../../core/ui.mjs')).download(blob, name);
    else { const f = filesOf(p.target), dir = safeName(p.folder ?? '芝芝備份'), path = (n) => (dir ? `${dir}/${n}` : n); if (dir) await f.mkdir(dir).catch(() => {}); await f.put(path(name), blob, { signal: ctx.signal, type: blob.type }); const mine = uniq([...(last.names || []), name]), keep = Number(p.keep ?? 14); last.names = mine; if (keep > 0) for (const n of mine.slice(0, Math.max(0, mine.length - keep))) { await f.remove(path(n), { signal: ctx.signal }).catch(() => {}); last.names = last.names.filter((x) => x !== n); } }
    await db.kvSet(key, { stamp, target: p.target, at: nowISO(), name, names: last.names || [] }); return { text: `備份了 ${count} ${what === 'notes' ? '則筆記' : '筆資料'}，共 ${sizeText(blob.size)}`, files: 1, bytes: blob.size, name };
  }
});
defineNode({
  type: 'snapshot.create', name: '留一份還原點', desc: '記下現在的樣子，之後在時光機可以回到這裡', icon: 'history', group: 'action', level: 'create', keywords: '還原點 快照 時光機 備份',
  fields: [T('label', '名稱', { default: '自動化執行前' })], outputs: [{ id: 'snapshotId', name: '還原點編號', type: 'text', sample: 'cp_1' }],
  perm: 'snapshot.create', summary: (p) => show(p.label, '自動化執行前'), preview: async ({ params: p }) => `會留一份還原點「${p.label || '自動化執行前'}」。`,
  run: async ({ params: p }) => { const r = await (await import('../../core/checkpoint.mjs')).checkpoint(oneLine(p.label, 40) || '自動化執行前', { keep: true }); return { snapshotId: r?.id || '' }; }
});

// ---------- MCP ----------
const mcpTools = () => [...tools.values()].filter((t) => t.mcp), servers = () => [...new Map(mcpTools().map((t) => [t.mcp.sid, { v: t.mcp.sid, label: t.title.split('：')[0] }])).values()];
defineNode({
  type: 'mcp.call', name: '使用 MCP 工具', desc: '呼叫你加入的 MCP 服務', icon: 'plug', group: 'action', level: 'external', once: true, keywords: 'mcp 工具 服務 外部',
  fields: [{ id: 'server', label: '哪一台服務', type: 'select', required: true, options: servers, hint: '到「MCP 工具」加入服務後會出現在這裡。' }, { id: 'tool', label: '哪一個工具', type: 'select', required: true, options: (p) => mcpTools().filter((t) => t.mcp.sid === p.server).map((t) => ({ v: t.mcp.name, label: t.title.split('：').slice(1).join('：') })) }, { id: 'args', label: '參數', type: 'json', vars: true, hint: 'JSON 格式，要填什麼看工具的說明。' }],
  outputs: [{ id: 'result', name: '結果', type: 'json', sample: { ok: true } }, { id: 'text', name: '結果文字', type: 'longtext', sample: '完成' }],
  perm: (p) => 'mcp.call:' + (servers().find((s) => s.v === p.server)?.label || p.server || ''), summary: (p) => (p.tool ? show(p.tool) : '還沒選工具'),
  preview: async ({ params: p }) => `會呼叫 MCP 工具「${p.tool}」，送出：\n${clip(typeof p.args === 'string' ? p.args : JSON.stringify(p.args ?? {}, null, 2), 400)}`,
  run: async (ctx) => { const p = ctx.params, { mcp } = await import('../../ai/mcp.mjs'), w = await mcp(); let args = p.args ?? {}; if (typeof args === 'string') { try { args = args.trim() ? JSON.parse(args) : {}; } catch { throw fail('參數不是正確的 JSON，檢查引號和逗號。', 'format'); } } const r = await w.run(p.server, p.tool, args, { confirmed: true, signal: ctx.signal }); if (!r.ok) throw fail(clip(r.text || 'MCP 服務回報失敗', 300), 'tool'); return { result: r.structured ?? r.text ?? null, text: r.text || '' }; }
});
