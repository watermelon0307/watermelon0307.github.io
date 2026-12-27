// 會動到資料的步驟：筆記、待辦、日程、收件箱、資料庫、通知、信件、檔案、備份、還原點、MCP。
// 寫入都經過 util 的 write，可以整批撤銷；重複執行時更新同一份，不會多出一樣的。
import {appAllows} from '../../core/app-access.mjs';
import {shareableOwner} from '../../core/file-access.mjs';
import { store } from '../../core/store.mjs';
import { moneyRecord } from '../../modules/ledger/scope.mjs';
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
const live = (id, kind, name) => { const o = store.peek(id);
  if(o&&['collection','record'].includes(kind)&&(!appAllows(o,true)||!shareableOwner(o)))throw fail('資料庫未開放工作流寫入。','denied'); if (!o || o.kind !== kind || o.deletedAt) throw fail(`找不到這${name}，可能已刪除，請重新選擇`, 'notfound'); return o; };

// ---------- 筆記 ----------
defineNode({
  type: 'note.create', name: '建立筆記', desc: '將結果存為新筆記', icon: 'notebook-pen', group: 'action', level: 'create', keywords: '筆記 新增 寫 存成',
  fields: [T('title', '標題', { required: true, placeholder: '晨間簡報 {{current_date}}' }), { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '支援 Markdown，留空使用前一步結果' }, { id: 'folderId', label: '目標資料夾', type: 'folder' }, { id: 'tags', label: '標籤', type: 'tags', vars: true }, dedupeField()],
  outputs: [{ id: 'note', name: '筆記', type: 'json', sample: { id: 'note_sample', title: '晨間簡報 2026-12-24', url: '#/notes/note_sample' } }, { id: 'noteId', name: '筆記編號', type: 'text', sample: 'note_sample' }, { id: 'title', name: '標題', type: 'text', sample: '晨間簡報 2026-12-24' }],
  perm: 'notes.write', summary: (p) => (p.title ? show(p.title) : '還沒填標題'),
  preview: async (ctx) => `會新增一則筆記「${clip(ctx.params.title, 40)}」\n${clip(plainText(inputText(ctx, ctx.params.content)), 400)}`,
  run: async (ctx) => {
    const p = ctx.params, md = inputText(ctx, p.content), title = oneLine(p.title, 120) || '未命名', blocks = await blocksOf(md, title), { excerptOf } = await notes(), key = dedupeKey(ctx, title, p.dedupe);
    const { value, undoId } = await write(`自動化：建立筆記「${clip(title, 20)}」`, () => upsert(ctx, 'note', { title, type: 'block_document', blocks, folderId: p.folderId && store.peek(p.folderId) ? p.folderId : null, tags: tagList(p.tags), excerpt: excerptOf(blocks, title) }, { key }));
    if (value.kept) ctx.log('今日筆記已修改過，未覆寫', 'warn'); const o = value.object; return { note: noteRow(o, md), noteId: o.id, title: titleOf(o), undoId, $undo: undoId };
  }, undo: undoOf
});
defineNode({
  type: 'note.append', name: '寫入筆記', desc: '在現有筆記前後加入內容', icon: 'file-pen', group: 'action', level: 'update', keywords: '筆記 附加 追加 接續 日誌',
  fields: [{ id: 'noteId', label: '筆記', type: 'object', kinds: ['note'], required: true, vars: true }, { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, { id: 'position', label: '插入位置', type: 'select', default: 'end', options: [{ v: 'end', label: '最後面' }, { v: 'start', label: '最前面' }] }],
  outputs: [{ id: 'noteId', name: '筆記編號', type: 'text', sample: 'note_sample' }, { id: 'title', name: '標題', type: 'text', sample: '每週紀錄' }],
  perm: 'notes.write', summary: (p) => (hasVar(p.noteId) ? '前面的那則' : p.noteId ? clip(titleOf(store.peek(p.noteId)) || '已刪掉的筆記', 18) : '還沒選筆記'),
  preview: async (ctx) => `會在「${titleOf(findNote(ctx.params.noteId))}」${ctx.params.position === 'start' ? '最前面' : '最後面'}加上：\n${clip(plainText(inputText(ctx, ctx.params.content)), 400)}`,
  run: async (ctx) => { const p = ctx.params, n = findNote(p.noteId), add = await blocksOf(inputText(ctx, p.content)), { excerptOf } = await notes(), { snapshot } = await import('../../core/versions.mjs'); await snapshot(n.id, '自動化寫入前'); const { undoId } = await write(`自動化：寫進「${clip(titleOf(n), 20)}」`, () => { const old = (store.peek(n.id).blocks || []).slice(); while (p.position !== 'start' && old.length && old[old.length - 1].type === 'paragraph' && !(old[old.length - 1].content || '').trim()) old.pop(); const blocks = p.position === 'start' ? [...add, ...old] : [...old, ...add]; store.update(n.id, { blocks, excerpt: excerptOf(blocks, n.title) }); }); return { noteId: n.id, title: titleOf(n), undoId, $undo: undoId }; }, undo: undoOf
});
defineNode({
  type: 'note.tag', name: '加入標籤', desc: '加上標籤，原本的會留著', icon: 'tag', group: 'action', level: 'update', keywords: '筆記 標籤 分類',
  fields: [{ id: 'noteId', label: '筆記', type: 'object', kinds: ['note'], required: true, vars: true }, { id: 'tags', label: '標籤', type: 'tags', required: true, vars: true }],
  outputs: [{ id: 'noteId', name: '筆記編號', type: 'text', sample: 'note_sample' }, { id: 'tags', name: '目前標籤', type: 'list', sample: ['遊戲開發', '主城'] }],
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
  type: 'task.create', name: '新增待辦', desc: '新增待辦，或將清單逐筆轉換', icon: 'list-plus', group: 'action', level: 'create', keywords: '待辦 任務 新增 清單',
  fields: [T('title', '標題', { required: true, when: (p) => !p.list || !p.list.length }), { id: 'list', label: '清單', type: 'list', vars: true, hint: '依清單逐筆建立待辦' }, T('due', '期限', { placeholder: '明天、三天後、2026-12-24' }), { id: 'projectId', label: '專案', type: 'project' }, PRIO, dedupeField()],
  outputs: [{ id: 'tasks', name: '新增的待辦', type: 'list', sample: [{ id: 'task_sample', title: '整理專案需求', due: '2026-12-24' }] }, { id: 'count', name: '幾件', type: 'number', sample: 1 }, { id: 'taskId', name: '首筆編號', type: 'text', sample: 'task_sample' }],
  perm: 'tasks.write', summary: (p) => (p.list?.length ? '清單的每一筆' : p.title ? show(p.title) : '還沒填標題'),
  preview: async ({ params: p }) => { const l = await taskRows(p); return l.length ? `會新增 ${l.length} 件待辦：\n${bullets(l.slice(0, 20).map((t) => `${t.title}${t.due ? `（${fmtRelDay(t.due)}${t.dueTime ? ' ' + t.dueTime : ''}）` : ''}`))}` : '沒有要新增的待辦。'; },
  run: async (ctx) => { const p = ctx.params, rows = await taskRows(p); if (!rows.length) return { tasks: [], count: 0, taskId: '' }; const projectId = p.projectId && store.peek(p.projectId) ? p.projectId : null, { value, undoId } = await write(`自動化：新增 ${rows.length} 件待辦`, () => rows.map((r, i) => upsert(ctx, 'task', { ...r, status: 'todo', projectId }, { key: dedupeKey(ctx, r.title, p.dedupe), i }))), kept = value.filter((v) => v.kept).length; if (kept) ctx.log(`有 ${kept} 件已修改過，未覆寫`, 'warn'); return { tasks: value.map((v) => taskRow(v.object)), count: value.length, taskId: value[0].object.id, undoId, $undo: undoId }; }, undo: undoOf
});
defineNode({
  type: 'task.update', name: '修改待辦', desc: '改狀態、期限或重要程度', icon: 'square-check', group: 'action', level: 'update', keywords: '待辦 任務 完成 延期 狀態',
  fields: [{ id: 'taskId', label: '待辦', type: 'object', kinds: ['task'], required: true, vars: true }, { id: 'status', label: '狀態', type: 'select', default: '', options: [{ v: '', label: '不改' }, ...TASK_STATUS.map((s) => ({ v: s.id, label: s.name }))] }, T('due', '新的期限', { placeholder: '不填就不改' }), { ...PRIO, default: '', options: [{ v: '', label: '不改' }, ...PRIO.options] }],
  outputs: [{ id: 'task', name: '待辦', type: 'json', sample: { id: 'task_sample', title: '整理專案需求', status: 'done' } }],
  perm: 'tasks.write', summary: (p) => [p.status && TASK_STATUS.find((s) => s.id === p.status)?.name, p.due && `期限改成 ${show(p.due)}`, p.priority && PRIORITIES.find((x) => x.id === p.priority)?.name].filter(Boolean).join('・') || '還沒說要改什麼',
  preview: async ({ params: p }) => `會修改「${titleOf(live(one(p.taskId), 'task', '件待辦'))}」${p.status ? `，狀態改成${TASK_STATUS.find((s) => s.id === p.status)?.name}` : ''}${p.due ? `，期限改成 ${p.due}` : ''}`,
  run: async ({ params: p }) => { const t = live(one(p.taskId), 'task', '件待辦'), w = p.due ? await readWhen(p.due, '期限') : null, { setTaskDone } = await import('../../core/agenda.mjs'); const { undoId } = await write(`自動化：修改「${clip(titleOf(t), 20)}」`, () => { const patch = { ...(w ? { due: w.date, dueTime: w.time || null } : {}), ...(p.priority ? { priority: p.priority } : {}), ...(p.status && p.status !== 'done' ? { status: p.status } : {}) }; if (Object.keys(patch).length) store.update(t.id, patch); if (p.status === 'done') setTaskDone(t.id, true); }); return { task: taskRow(store.peek(t.id)), undoId, $undo: undoId }; }, undo: undoOf
});

defineNode({
  type: 'habits.log', name: '習慣打卡', desc: '幫指定的習慣記一次', icon: 'sprout', group: 'action', level: 'update', keywords: '習慣 打卡 完成 記錄 習慣島',
  fields: [{ id: 'habitId', label: '習慣', type: 'object', kinds: ['habit'], required: true, vars: true }, T('amount', '記多少', { placeholder: '不填就記成今天做到了' })],
  outputs: [{ id: 'habit', name: '習慣', type: 'json', sample: { id: 'habit_sample', title: '看書十分鐘', value: 10, target: 10, unit: '分鐘' } }, { id: 'done', name: '今天做到了嗎', type: 'boolean', sample: true }],
  perm: 'habits.write', summary: (p) => (hasVar(p.habitId) ? '前面的那個' : p.habitId ? clip(titleOf(store.peek(p.habitId)) || '已刪掉的習慣', 18) : '還沒選習慣'),
  preview: async ({ params: p }) => { const h = live(one(p.habitId), 'habit', '個習慣'); return `會幫「${titleOf(h)}」${String(p.amount ?? '').trim() ? `加上 ${p.amount} ${h.unit || '次'}` : '記成今天做到了'}`; },
  run: async ({ params: p }) => {
    const H = await import('../../modules/habits/data.mjs'), h = live(one(p.habitId), 'habit', '個習慣'), d = today(), n = String(p.amount ?? '').trim(), add = Number(n); if (n && !(add > 0)) throw fail('「記多少」要是大於 0 的數字。');
    const { undoId } = await write(`自動化：「${clip(titleOf(h), 20)}」打卡`, () => (n ? H.addOn(h.id, d, add) : H.doneOn(h, d) ? null : H.setOn(h.id, d, H.goalOf(h)))); const x = store.peek(h.id); return { habit: { id: x.id, title: titleOf(x), value: H.valOn(x, d), target: H.goalOf(x), unit: x.unit || '次' }, done: H.doneOn(x, d), undoId, $undo: undoId };
  }, undo: undoOf
});

// ---------- 日程、收件箱 ----------
async function eventData(p) {
  const title = oneLine(p.title, 120); if (!title) throw fail('要給這個日程一個名稱。'); const a = await readWhen(p.start, '開始時間'); if (!a) throw fail('還沒填觸發方式。'); const b = p.end ? await readWhen(p.end, '結束時間') : null;
  if (!a.time) { const last = b?.date && b.date >= a.date ? b.date : a.date; return { title, allDay: true, startAt: atISO(a.date, '00:00'), endAt: atISO(addDays(last, 1), '00:00') }; }
  const startAt = atISO(a.date, a.time); let endAt = b?.time ? atISO(/^\s*\d{1,2}:\d{2}\s*$/.test(String(p.end)) ? a.date : b.date, b.time) : a.end ? atISO(a.date, a.end) : null; if (!endAt || Date.parse(endAt) <= Date.parse(startAt)) endAt = toISO(new Date(Date.parse(startAt) + (a.minutes || Number(p.minutes) || 60) * 60000)); return { title, allDay: false, startAt, endAt };
}
defineNode({
  type: 'event.create', name: '新增日程', desc: '在行事曆排一個時間', icon: 'calendar-plus', group: 'action', level: 'create', keywords: '日曆 行程 會議 排 新增',
  fields: [T('title', '標題', { required: true }), T('start', '開始', { required: true, placeholder: '明天下午三點、2026-12-24 15:00' }), T('end', '結束', { placeholder: '不填就排一小時' }), T('location', '地點', { advanced: true }), { id: 'category', label: '分類', type: 'select', default: 'other', options: CATEGORIES.map((c) => ({ v: c.id, label: c.name })) }, { id: 'reminders', label: '提前時間', type: 'duration', placeholder: '不提醒' }, { id: 'note', label: '備註', type: 'longtext', vars: true, advanced: true }, dedupeField()],
  outputs: [{ id: 'event', name: '日程', type: 'json', sample: { id: 'event_sample', title: '專案週會', startAt: '2026-12-24T10:30:00+08:00' } }, { id: 'eventId', name: '日程編號', type: 'text', sample: 'event_sample' }],
  perm: 'calendar.write', summary: (p) => [p.title && show(p.title), p.start && show(p.start)].filter(Boolean).join('・') || '還沒填標題',
  preview: async ({ params: p }) => { const e = await eventData(p); return `會新增日程「${e.title}」\n${fmtRelDay(e.startAt)} ${e.allDay ? '整天' : fmtRange(e.startAt, e.endAt)}${p.category ? `・${catName(p.category)}` : ''}`; },
  run: async (ctx) => { const p = ctx.params, e = await eventData(p), before = Number(p.reminders); const { value, undoId } = await write(`自動化：新增「${clip(e.title, 20)}」`, () => upsert(ctx, 'event', { ...e, category: p.category || 'other', location: p.location || '', description: p.note || '', ...(p.reminders !== undefined && p.reminders !== '' && before >= 0 ? { reminders: [{ offsetMinutes: before, channel: 'app' }] } : {}) }, { key: dedupeKey(ctx, [e.title, e.startAt], p.dedupe) })); return { event: eventRow(value.object), eventId: value.object.id, undoId, $undo: undoId }; }, undo: undoOf
});
defineNode({
  type: 'inbox.add', name: '加入收件箱', desc: '先收著，晚點再整理', icon: 'inbox', group: 'action', level: 'create', keywords: '收件箱 暫存 收集',
  fields: [{ id: 'text', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, dedupeField()],
  outputs: [{ id: 'itemId', name: '編號', type: 'text', sample: 'inbox_sample' }],
  perm: 'inbox.write', summary: (p) => (p.text ? show(p.text) : '前一步的結果'), preview: async (ctx) => `會放進收件箱：\n${clip(inputText(ctx, ctx.params.text), 300)}`,
  run: async (ctx) => { const text = inputText(ctx, ctx.params.text).trim(); if (!text) throw fail('沒有可加入收件箱的內容', 'empty'); const url = /^https?:\/\/\S+$/.test(text) ? text : null; const { value, undoId } = await write('自動化：放進收件箱', () => upsert(ctx, 'inbox', { title: '', content: text, url, files: [], type: url ? 'link' : 'text', from: 'flow', state: 'new' }, { key: dedupeKey(ctx, text, ctx.params.dedupe) })); return { itemId: value.object.id, undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 資料庫 ----------
const cellsOf = (c, values) => { const props = {}, lost = []; let title; for (const [k, v] of Object.entries(values || {})) { if (!k.trim()) continue; if (['title', '標題', '名稱'].includes(k.trim()) && !fieldBy(c.fields || [], k.trim())) { title = oneLine(toText(v), 200); continue; } const f = fieldBy(c.fields || [], k.trim()); if (f) props[f.id] = toCell(f, v); else lost.push(k); } return { title, props, lost }; };
defineNode({
  type: 'record.save', name: '寫入資料庫', desc: '新增或修改一筆資料', icon: 'database', group: 'action', level: 'create', keywords: '資料庫 表格 新增 修改 欄位',
  fields: [{ id: 'collectionId', label: '資料庫', type: 'collection', required: true }, { id: 'recordId', label: '目標資料', type: 'object', kinds: ['record'], vars: true, hint: '不填就是新增。' }, { id: 'values', label: '欄位與內容', type: 'map', vars: true, required: true, hint: '左側填欄位名稱', keys: (p) => ['標題', ...(store.peek(p.collectionId)?.fields || []).map((f) => f.name)] }, dedupeField('run')],
  outputs: [{ id: 'record', name: '資料內容', type: 'json', sample: { id: 'record_sample', title: '森林木屋參考圖' } }, { id: 'recordId', name: '資料編號', type: 'text', sample: 'record_sample' }],
  perm: 'database.write', summary: (p) => (p.collectionId ? `${p.recordId ? '改' : '加到'}「${clip(titleOf(store.peek(p.collectionId)) || '已刪掉的資料庫', 14)}」` : '還沒選資料庫'),
  preview: async ({ params: p }) => `會${p.recordId ? '修改' : '新增'}「${titleOf(live(p.collectionId, 'collection', '個資料庫'))}」的一筆：\n${bullets(Object.entries(p.values || {}).map(([k, v]) => `${k}：${clip(toText(v), 60)}`))}`,
  run: async (ctx) => { const p = ctx.params, c = live(p.collectionId, 'collection', '個資料庫'), { title, props, lost } = cellsOf(c, p.values); if (lost.length) ctx.log(`「${titleOf(c)}」沒有這些欄位，先略過：${lost.join('、')}`, 'warn'); const old = one(p.recordId) ? live(one(p.recordId), 'record', '筆資料') : null; if(old&&old.collectionId!==c.id)throw fail('這筆資料不在指定表格。','denied'); const { value, undoId } = await write(`自動化：寫進「${clip(titleOf(c), 20)}」`, () => (old ? { object: store.update(old.id, { ...(title !== undefined ? { title } : {}), props: { ...old.props, ...props } }) } : upsert(ctx, 'record', { title: title || '', collectionId: c.id, home: c.home || undefined, props }, { key: dedupeKey(ctx, [title, props], p.dedupe) }))); return { record: recordRow(value.object, c.fields), recordId: value.object.id, undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 通知 ----------
const WAYS = [{ v: 'app', label: '應用內通知' }, { v: 'system', label: '系統通知' }, { v: 'voice', label: '語音播報' }, { v: 'pet', label: '桌寵說話' }];
export const petSay = (text, open) => globalThis.dispatchEvent?.(new CustomEvent('chizu-pet', { detail: { text, open } }));
defineNode({
  type: 'notification.send', name: '發送通知', desc: '發送應用內、系統、語音或桌寵通知', icon: 'bell', group: 'action', level: 'create', keywords: '通知 提醒 念 語音 桌寵 推播',
  fields: [T('title', '標題', { required: true }), { id: 'body', label: '內容', type: 'longtext', vars: true }, { id: 'channel', label: '通知方式', type: 'select', default: 'app', options: WAYS }, T('open', '點了打開哪裡', { placeholder: '#/today', advanced: true }), { id: 'urgent', label: '忽略安靜時段', type: 'toggle', default: false, advanced: true }],
  outputs: [{ id: 'sent', name: '通知狀態', type: 'text', sample: 'true' }],
  perm: 'notification.send', summary: (p) => (p.title ? show(p.title) : '還沒填標題'), preview: async ({ params: p }) => `會通知你：${p.title}${p.body ? `\n${clip(plainText(p.body), 200)}` : ''}`,
  run: async (ctx) => {
    const p = ctx.params, title = oneLine(p.title, 80), body = clip(plainText(toText(p.body)), 400), open = /^#\//.test(p.open || '') ? p.open : ctx.flow?.id ? '#/flow/run/' + ctx.run.id : '#/today', key = `flow-${ctx.run?.id}-${ctx.key || ctx.node?.id}`;
    if (p.channel === 'voice') { const { speak, canSpeak } = await import('../../core/speech.mjs'), { inQuiet } = await import('../../core/remind.mjs'); if (canSpeak() && (p.urgent || !inQuiet())) { speak([title, body].filter(Boolean).join('。'), { id: key }).catch((e) => ctx.log(`念不出來：${e.message}`, 'warn')); announce({ key, title, body, open, icon: 'volume-2', system: false }); return { sent: true }; } ctx.log(canSpeak() ? '安靜時段，改為應用內通知' : '不支援語音，改為應用內通知', 'warn'); }
    if (p.channel === 'pet' && settings.peek('pet.on', false)) { petSay([title, body].filter(Boolean).join('\n'), open); return { sent: true }; }
    if (p.channel === 'system') { const { permission, whyNot } = await import('../../core/notify.mjs'); if (permission.peek() !== 'granted') ctx.log(whyNot() || '未授權系統通知，改為應用內通知', 'warn'); }
    announce({ key, title, body, open, icon: 'workflow', urgent: !!p.urgent, system: p.channel === 'system' ? true : undefined }); return { sent: true };
  }
});

// ---------- 信件 ----------
const MAILBOX = { id: 'connection', label: '信箱', type: 'connection', service: 'mail', required: true }, MAIL = [MAILBOX, T('to', '收件人', { required: true, placeholder: 'an@example.com' }), T('subject', '主旨', { required: true }), { id: 'body', label: '內文', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }];
const mailText = (ctx) => `收件人：${toText(ctx.params.to)}\n主旨：${ctx.params.subject}\n\n${clip(inputText(ctx, ctx.params.body), 1200)}`;
async function mailWith(ctx, ids, body) { const c = connection(ctx.params.connection); if (!c) throw fail('信箱已移除，請重新選擇', 'missing'); const id = ids.find((i) => actionOf(c.service, i)); if (!id) throw fail(`${c.name} 不支援此操作，請更換信箱`, 'unsupported'); return runAction(c.id, id, { to: toText(ctx.params.to), subject: ctx.params.subject, body }, { signal: ctx.signal, log: ctx.log }); }
defineNode({ type: 'mail.draft', name: '寫信件草稿', desc: '儲存為草稿，不寄出', icon: 'mail-plus', group: 'action', level: 'create', keywords: '郵件 草稿 email 寫信', fields: MAIL, outputs: [{ id: 'draftId', name: '草稿編號', type: 'text', sample: 'draft_1' }], perm: 'mail.draft', summary: (p) => (p.subject ? show(p.subject) : '還沒填主旨'), preview: async (ctx) => `會存成草稿，不會寄出\n${mailText(ctx)}`, run: async (ctx) => { const r = await mailWith(ctx, ['create_draft', 'draft'], inputText(ctx, ctx.params.body)); return { draftId: r.id || r.draftId || '' }; } });
defineNode({ type: 'mail.send', name: '寄信', desc: '寄出之後收不回來', icon: 'send', group: 'action', level: 'external', once: true, always: true, keywords: '郵件 寄出 email', fields: MAIL, outputs: [{ id: 'sent', name: '寄送狀態', type: 'text', sample: 'true' }, { id: 'id', name: '信件編號', type: 'text', sample: 'mail_1' }], perm: 'mail.send', summary: (p) => (p.to ? `寄給 ${show(p.to)}` : '還沒填收件人'), preview: async (ctx) => `會寄出這封信\n${mailText(ctx)}`, run: async (ctx) => { const r = await mailWith(ctx, ['send_mail', 'send'], inputText(ctx, ctx.params.body)); return { sent: true, id: r.id || '' }; } });

// ---------- 檔案 ----------
const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().slice(0, 120);
/** 把 Blob 存成芝芝裡的檔案（不會被當成沒人用的清掉） */
export async function saveFile(ctx, blob, name) { const blobId = await blobs.put(blob, { name }); const { value, undoId } = await write(`自動化：存檔案「${clip(name, 20)}」`, () => store.create('file', { title: name, blobId, mime: blob.type, size: blob.size, source: 'flow' })); return { file: { ...fileRow({ id: blobId, name, mime: blob.type, size: blob.size, at: nowISO() }), url: routeOf(value) }, undoId }; }
defineNode({
  type: 'file.write', name: '存成檔案', desc: '匯出為 Markdown、CSV 或文字檔', icon: 'file-plus', group: 'action', level: 'create', keywords: '檔案 匯出 儲存 csv markdown txt',
  fields: [T('name', '檔名', { required: true, placeholder: '每週報告 {{current_date}}.md', hint: '沒有寫副檔名就存成 .md。' }), { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, { id: 'download', label: '同步下載', type: 'toggle', default: false }],
  outputs: [{ id: 'file', name: '檔案', type: 'file', sample: { id: 'blob_sample', name: '每週報告.md', size: 2048 } }, { id: 'name', name: '檔名', type: 'text', sample: '每週報告.md' }],
  perm: 'files.write', summary: (p) => (p.name ? show(p.name) : '還沒填檔名'), preview: async (ctx) => `會存一個檔案「${ctx.params.name}」\n${clip(inputText(ctx, ctx.params.content), 300)}`,
  run: async (ctx) => { const p = ctx.params, name = safeName(/\.[a-z0-9]{1,5}$/i.test(p.name) ? p.name : p.name + '.md') || '未命名.md', { typeOf } = await import('../../connect/filein.mjs'), text = inputText(ctx, p.content), blob = new Blob([/\.csv$/i.test(name) ? '\ufeff' : '', text], { type: typeOf(name) }), { file, undoId } = await saveFile(ctx, blob, name); if (p.download) (await import('../../core/ui.mjs')).download(blob, name); return { file, name, undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 備份、還原點 ----------
const WHERE = () => [{ v: 'device', label: '下載至裝置' }, ...connectionsFor({ can: 'files' }).map((c) => ({ v: c.id, label: c.name }))], SCOPE = [{ v: 'all', label: '一般資料與附件（不含錢包）' }, { v: 'light', label: '一般資料（不含檔案與錢包）' }, { v: 'notes', label: '只有筆記（Markdown）' }];
defineNode({
  type: 'backup.run', name: '備份', desc: '下載或備份至雲端', icon: 'archive', group: 'action', level: 'create', keywords: '備份 webdav 匯出 打包 雲端',
  fields: [{ id: 'target', label: '儲存位置', type: 'select', required: true, options: WHERE, hint: '雲端備份需先設定應用連接' }, { id: 'what', label: '備份內容', type: 'select', default: 'all', options: SCOPE }, { id: 'incremental', label: '無變動略過', type: 'toggle', default: true }, T('folder', '子資料夾', { default: '芝芝備份', advanced: true, when: (p) => p.target && p.target !== 'device' }), { id: 'keep', label: '保留份數', type: 'number', default: 14, min: 0, max: 365, advanced: true, when: (p) => p.target && p.target !== 'device', hint: '自動刪除最舊備份，0 為全部保留' }],
  outputs: [{ id: 'text', name: '結果說明', type: 'text', sample: '備份了 128 則，共 2.4 MB' }, { id: 'files', name: '檔案數', type: 'number', sample: 1 }, { id: 'bytes', name: '大小（位元組）', type: 'number', sample: 2516582 }, { id: 'name', name: '檔名', type: 'text', sample: '芝芝備份-2026-12-24.chizu' }],
  perm: (p) => (p.target && p.target !== 'device' ? ['backup.run', 'backup.upload'] : 'backup.run'), summary: (p) => `${SCOPE.find((s) => s.v === (p.what || 'all'))?.label}・${WHERE().find((w) => w.v === p.target)?.label || '還沒選存到哪裡'}`,
  preview: async ({ params: p }) => `會備份${SCOPE.find((s) => s.v === (p.what || 'all'))?.label}，存到${WHERE().find((w) => w.v === p.target)?.label || '你選的地方'}。`,
  run: async (ctx) => {
    const p = ctx.params, key = `flow.backup.${ctx.flow?.id}.${ctx.node?.id}`, last = (await db.kvGet(key)) || {}, what = p.what || 'all', list = what === 'notes' ? store.all('note', { archived: true }) : [...store.everything(),...store.everything({trash:true})].filter(o=>!moneyRecord(o)), stamp = `${what}|${list.length}|${list.reduce((m, o) => Math.max(m, Date.parse(o.updatedAt) || 0), 0)}|${list.reduce((n, o) => n + (o.version || 0), 0)}`;
    if (p.incremental && last.stamp === stamp && last.target === p.target) { ctx.log('無變動，略過備份'); return { text: '無變動，略過備份', files: 0, bytes: 0, name: last.name || '' }; }
    let blob, name, count = list.length;
    if (what === 'notes') { const { vaultZip } = await import('../../modules/notes/files.mjs'), r = await vaultZip(list.filter((n) => !n.secret && !n.deletedAt)); blob = new Blob([r], { type: 'application/zip' }); name = `芝芝筆記-${today()}.zip`; } else { const { makeBackup } = await import('../../modules/sync/backup.mjs'), r = await makeBackup({ files: what === 'all',wallet:false }); blob = r.blob; name = r.name; count = r.count; }
    if (!p.target || p.target === 'device') (await import('../../core/ui.mjs')).download(blob, name);
    else { const f = filesOf(p.target), dir = safeName(p.folder ?? '芝芝備份'), path = (n) => (dir ? `${dir}/${n}` : n); if (dir) await f.mkdir(dir).catch(() => {}); await f.put(path(name), blob, { signal: ctx.signal, type: blob.type }); const mine = uniq([...(last.names || []), name]), keep = Number(p.keep ?? 14); last.names = mine; if (keep > 0) for (const n of mine.slice(0, Math.max(0, mine.length - keep))) { await f.remove(path(n), { signal: ctx.signal }).catch(() => {}); last.names = last.names.filter((x) => x !== n); } }
    await db.kvSet(key, { stamp, target: p.target, at: nowISO(), name, names: last.names || [] }); return { text: `備份了 ${count} ${what === 'notes' ? '則筆記' : '筆資料'}，共 ${sizeText(blob.size)}`, files: 1, bytes: blob.size, name };
  }
});
defineNode({
  type: 'snapshot.create', name: '留一份還原點', desc: '建立可從時光機還原的時間點', icon: 'history', group: 'action', level: 'create', keywords: '還原點 快照 時光機 備份',
  fields: [T('label', '名稱', { default: '自動化執行前' })], outputs: [{ id: 'snapshotId', name: '還原點編號', type: 'text', sample: 'cp_1' }],
  perm: 'snapshot.create', summary: (p) => show(p.label, '自動化執行前'), preview: async ({ params: p }) => `會留一份還原點「${p.label || '自動化執行前'}」。`,
  run: async ({ params: p }) => { const r = await (await import('../../core/checkpoint.mjs')).checkpoint(oneLine(p.label, 40) || '自動化執行前', { keep: true }); return { snapshotId: r?.id || '' }; }
});

// ---------- MCP ----------
const mcpTools = () => [...tools.values()].filter((t) => t.mcp), servers = () => [...new Map(mcpTools().map((t) => [t.mcp.sid, { v: t.mcp.sid, label: t.title.split('：')[0] }])).values()];
defineNode({
  type: 'mcp.call', name: '使用 MCP 工具', desc: '呼叫你加入的 MCP 服務', icon: 'plug', group: 'action', level: 'external', once: true, keywords: 'mcp 工具 服務 外部',
  fields: [{ id: 'server', label: '服務', type: 'select', required: true, options: servers, hint: '請先至「MCP 工具」加入服務' }, { id: 'tool', label: '工具', type: 'select', required: true, options: (p) => mcpTools().filter((t) => t.mcp.sid === p.server).map((t) => ({ v: t.mcp.name, label: t.title.split('：').slice(1).join('：') })) }, { id: 'args', label: '參數', type: 'json', vars: true, hint: 'JSON 格式，依工具說明填寫' }],
  outputs: [{ id: 'result', name: '結果', type: 'json', sample: { ok: true } }, { id: 'text', name: '結果文字', type: 'longtext', sample: '完成' }],
  perm: (p) => 'mcp.call:' + (servers().find((s) => s.v === p.server)?.label || p.server || ''), summary: (p) => (p.tool ? show(p.tool) : '還沒選工具'),
  preview: async ({ params: p }) => `會呼叫 MCP 工具「${p.tool}」，送出：\n${clip(typeof p.args === 'string' ? p.args : JSON.stringify(p.args ?? {}, null, 2), 400)}`,
  run: async (ctx) => { const p = ctx.params, { runConnected } = await import('../../ai/mcp.mjs'); let args = p.args ?? {}; if (typeof args === 'string') { try { args = args.trim() ? JSON.parse(args) : {}; } catch { throw fail('JSON 格式錯誤', 'format'); } } const r = await runConnected(p.server,p.tool,args,{signal:ctx.signal}); return { result: r.structured ?? r.text ?? null, text: r.text || '' }; }
});
