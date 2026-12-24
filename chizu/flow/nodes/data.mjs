// 讀芝芝自己的資料：日程、空檔、待辦、筆記、資料庫。只讀不改；設了密碼的筆記、健康與證件這類私密資料不會出現。
import { store } from '../../core/store.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { occurrences, gapsOn, openTasks, tasksOn, isTaskOpen, isLate, byUrgency } from '../../core/agenda.mjs';
import { CATEGORIES, catName } from '../../core/kinds.mjs';
import { today, addDays, daysOf, dateOf, timeOf, toISO, fmtDuration, startOfWeek } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { testConditions, compare } from '../expr.mjs';
import { eventRow, eventLine, taskRow, taskLine, noteRow, noteMarkdown, recordRow, fieldBy } from './shape.mjs';
import { RANGES, rangeName, daySpan, dayTitle, bullets, clampNum, oneLine, clip, show, fail, asList, joinParts, hasVar } from './util.mjs';
import { fieldOptions } from './triggers.mjs';

const RANGE = { id: 'range', label: '哪幾天', type: 'select', default: 'today', options: RANGES }, CUSTOM = (p) => p.range === 'custom';
const FROM_TO = [{ id: 'from', label: '從', type: 'date', required: true, when: CUSTOM, vars: true }, { id: 'to', label: '到', type: 'date', when: CUSTOM, vars: true }];
const CATEGORY = { id: 'category', label: '分類', type: 'select', default: '', options: [{ v: '', label: '全部' }, ...CATEGORIES.map((c) => ({ v: c.id, label: c.name }))] };
const LIMIT = (def = 20, hint) => ({ id: 'limit', label: '最多幾筆', type: 'number', default: def, min: 1, max: 500, advanced: true, hint });

// ---------- 日程 ----------
const EVENTS = [{ id: 'event_sample', title: '專案週會', date: '2026-12-24', startAt: '2026-12-24T10:30:00+08:00', endAt: '2026-12-24T11:30:00+08:00', start: '10:30', end: '11:30', allDay: false, location: '線上會議', category: 'work', categoryName: '工作', people: ['小安', '阿哲'], note: '' }, { id: 'event_sample2', title: '日文複習', date: '2026-12-24', startAt: '2026-12-24T16:00:00+08:00', endAt: '2026-12-24T17:00:00+08:00', start: '16:00', end: '17:00', allDay: false, location: '', category: 'study', categoryName: '學習', people: [], note: '複習文法與單字' }];
const headOf = (p) => ({ today: '今天', tomorrow: '明天', week: '這週', next7: '接下來 7 天', month: '這個月' }[p.range || 'today'] || '這幾天');
function eventsText(rows, p, from, to) {
  const which = `${p.category ? catName(p.category) + '類' : ''}行程${p.query ? `（標題有「${clip(p.query, 12)}」）` : ''}`; if (!rows.length) return `${headOf(p)}沒有${which}。`;
  if (from === to) return `${headOf(p)}有 ${rows.length} 個${which}\n${bullets(rows.map(eventLine))}`;
  const days = [...new Set(rows.map((r) => r.date))]; return [`${headOf(p)}有 ${rows.length} 個${which}`, ...days.map((d) => `${dayTitle(d)}\n${bullets(rows.filter((r) => r.date === d).map(eventLine))}`)].join('\n\n');
}
defineNode({
  type: 'calendar.get_events', name: '讀取行程', desc: '今天、這週或某段日期的日程', icon: 'calendar-days', group: 'data', keywords: '日曆 日程 行程 會議 今天 明天',
  fields: [RANGE, ...FROM_TO, CATEGORY, { id: 'query', label: '標題有這些字', type: 'text', vars: true, placeholder: '會議' }],
  outputs: [{ id: 'events', name: '行程清單', type: 'list', sample: EVENTS }, { id: 'count', name: '幾個行程', type: 'number', sample: 2 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '今天有 2 個行程\n- 10:30 – 11:30　專案週會（線上會議）\n- 16:00 – 17:00　日文複習' }],
  perm: 'calendar.read', summary: (p) => [rangeName(p), p.category && catName(p.category), p.query && `「${show(p.query)}」`].filter(Boolean).join('・') + '的行程',
  run: async ({ params: p }) => {
    const [from, to] = daySpan(p.range, p), q = String(p.query || '').trim().toLowerCase();
    const rows = occurrences(from, to).filter((o) => (!p.category || o.event.category === p.category) && (!q || `${o.event.title} ${o.event.description || ''}`.toLowerCase().includes(q))).map(eventRow);
    return { events: rows, count: rows.length, text: eventsText(rows, p, from, to) };
  }
});

// 空檔：今天已經過去的時間不算
export function slotsIn(from, to, minutes) {
  const now = new Date(), t = today(), nowAt = toISO(new Date(Math.ceil(now.getTime() / 300000) * 300000)), out = [];
  for (const d of daysOf(from < t ? t : from, to).slice(0, 62)) for (const g of gapsOn(d, { min: minutes })) {
    let { startAt } = g; if (Date.parse(g.endAt) <= now) continue; if (Date.parse(startAt) < now) startAt = nowAt;
    const n = Math.round((Date.parse(g.endAt) - Date.parse(startAt)) / 60000); if (n < minutes) continue;
    out.push({ title: `空檔 ${fmtDuration(n)}`, date: d, startAt, endAt: g.endAt, start: timeOf(startAt), end: timeOf(g.endAt), minutes: n });
  }
  return out;
}
defineNode({
  type: 'calendar.free_slots', name: '找空檔', desc: '避開日程、工作時間外和留給自己的時間', icon: 'calendar-search', group: 'data', keywords: '有空 空閒 時段 約時間',
  fields: [{ ...RANGE, default: 'today' }, ...FROM_TO, { id: 'minutes', label: '至少多長', type: 'duration', default: 60, min: 10 }],
  outputs: [{ id: 'slots', name: '空檔清單', type: 'list', sample: [{ title: '空檔 2 小時', date: '2026-12-24', startAt: '2026-12-24T13:00:00+08:00', endAt: '2026-12-24T15:00:00+08:00', start: '13:00', end: '15:00', minutes: 120 }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '今天有 1 段空檔\n- 13:00 – 15:00（2 小時）' }, { id: 'count', name: '幾段空檔', type: 'number', sample: 1 }],
  perm: 'calendar.read', summary: (p) => `${rangeName(p)}・至少 ${fmtDuration(Number(p.minutes) || 60)}`,
  run: async ({ params: p }) => {
    const [from, to] = daySpan(p.range, p), min = clampNum(p.minutes, 60, 5, 1440), slots = slotsIn(from, to, min), one = from === to;
    const text = slots.length ? `${headOf(p)}有 ${slots.length} 段空檔\n${bullets(slots.map((s) => `${one ? '' : dayTitle(s.date) + ' '}${s.start} – ${s.end}（${fmtDuration(s.minutes)}）`))}` : `${headOf(p)}沒有 ${fmtDuration(min)}以上的空檔。`;
    return { slots, text, count: slots.length };
  }
});

// ---------- 待辦 ----------
const SCOPES = [{ v: 'today', label: '今天要做的' }, { v: 'overdue', label: '已經過期的' }, { v: 'week', label: '這週到期的' }, { v: 'all', label: '全部還沒做完的' }];
const TASKS = [{ id: 'task_sample1', title: '交報告', due: '2026-12-23', dueTime: null, late: true, when: '昨天到期', priority: 'high', priorityName: '高', status: 'todo', statusName: '還沒開始', project: '', note: '' }, { id: 'task_sample2', title: '整理專案需求', due: '2026-12-24', dueTime: '18:00', late: false, when: '今天 18:00', priority: 'high', priorityName: '高', status: 'doing', statusName: '進行中', project: '起司開發工作區', note: '' }];
function pendingIn(scope) {
  const t = today(), all = () => store.all('task', { archived: false }).filter(isTaskOpen).sort(byUrgency);
  if (scope === 'overdue') return tasksOn(t).late; if (scope === 'all') return all();
  if (scope === 'week') { const end = addDays(startOfWeek(t), 6); return all().filter((x) => (x.due ? x.due <= end : x.start && x.start <= end) || x.status === 'doing'); }
  return openTasks(t);
}
function tasksText(rows, total, scope) {
  if (!total) return { today: '今天沒有要做的待辦。', overdue: '沒有過期的待辦。', week: '這週沒有到期的待辦。', all: '待辦都做完了。' }[scope];
  const t = today(), g = [['過期', rows.filter((r) => r.late)], ['今天', rows.filter((r) => !r.late && (r.due === t || (!r.due && scope === 'today')))], ['之後', rows.filter((r) => !r.late && r.due > t)], ['沒有期限', rows.filter((r) => !r.due && scope !== 'today')]].filter(([, l]) => l.length);
  const head = { 過期: (n) => `有 ${n} 件過期`, 今天: (n) => `今天要做 ${n} 件`, 之後: (n) => (scope === 'today' ? `另外 ${n} 件排在今天` : `接下來 ${n} 件`), 沒有期限: (n) => `${n} 件沒有期限` };
  return joinParts([...g.map(([k, l]) => `${head[k](l.length)}\n${bullets(l.map(taskLine))}`), total > rows.length && `另外還有 ${total - rows.length} 件沒有列出來。`].filter(Boolean));
}
defineNode({
  type: 'tasks.get_pending', name: '讀取待辦', desc: '還沒做完的事，過期和快到期的排前面', icon: 'list-checks', group: 'data', keywords: '待辦 任務 過期 期限 今天',
  fields: [{ id: 'scope', label: '哪些待辦', type: 'select', default: 'today', options: SCOPES }, { id: 'projectId', label: '只看這個專案', type: 'project' }, LIMIT(50)],
  outputs: [{ id: 'pending', name: '還沒做完的待辦', type: 'list', sample: TASKS }, { id: 'overdue', name: '過期的待辦', type: 'list', sample: TASKS.slice(0, 1) }, { id: 'count', name: '還剩幾件', type: 'number', sample: 2 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '有 1 件過期\n- 交報告（昨天到期・優先）\n\n今天要做 1 件\n- 整理專案需求（今天 18:00・優先）' }],
  perm: 'tasks.read', summary: (p) => [SCOPES.find((s) => s.v === (p.scope || 'today'))?.label, p.projectId && clip(store.peek(p.projectId)?.title || '已刪掉的專案', 12)].filter(Boolean).join('・'),
  run: async ({ params: p }) => {
    const scope = SCOPES.some((s) => s.v === p.scope) ? p.scope : 'today', all = pendingIn(scope).filter((t) => !p.projectId || t.projectId === p.projectId), late = all.filter((t) => isLate(t)), list = [...late, ...all.filter((t) => !late.includes(t))], rows = list.slice(0, clampNum(p.limit, 50, 1, 500)).map(taskRow);
    return { pending: rows, overdue: late.map(taskRow), count: all.length, text: tasksText(rows, all.length, scope) };
  }
});

// ---------- 筆記 ----------
const NOTES = [{ id: 'note_sample', title: '新的遊戲開發企劃', text: '原創開放世界遊戲企劃。先做出能走的主城。', excerpt: '原創開放世界遊戲企劃', tags: ['遊戲開發', '創作'], folder: '創作', updatedAt: '2026-12-23T21:10:00+08:00' }];
const folderTree = (id) => { const out = new Set([id]); for (let grew = true; grew;) { grew = false; for (const f of store.all('folder')) if (f.parentId && out.has(f.parentId) && !out.has(f.id)) { out.add(f.id); grew = true; } } return out; };
const readable = (n) => n && n.kind === 'note' && !n.deletedAt && !n.secret;
const DETAIL = [{ v: 'title', label: '只有標題' }, { v: 'short', label: '標題與開頭' }, { v: 'full', label: '標題與全文' }];
export function notesText(rows, detail = 'short') {
  if (!rows.length) return '沒有符合的筆記。'; let room = 24000;
  if (detail === 'title') return bullets(rows.map((n) => n.title));
  return rows.map((n) => { const cut = detail === 'full' ? 12000 : 600, body = room > 0 ? clip(n.text || n.excerpt, Math.min(cut, room)) : ''; room -= body.length; return `## ${n.title}\n${body || '（沒有內容）'}`; }).join('\n\n');
}
defineNode({
  type: 'notes.search', name: '找筆記', desc: '用關鍵字、標籤、資料夾或最近幾天找', icon: 'notebook-text', group: 'data', keywords: '筆記 搜尋 標籤 最近 孤立',
  fields: [
    { id: 'query', label: '關鍵字', type: 'text', vars: true, placeholder: '不填就是全部', hint: '不填時照更新時間由新到舊。' }, { id: 'tags', label: '有這些標籤', type: 'tags', vars: true, hint: '有其中一個就算。' }, { id: 'folderId', label: '資料夾', type: 'folder', hint: '裡面的子資料夾也算。' },
    { id: 'days', label: '最近幾天改過', type: 'number', min: 1, max: 3650, placeholder: '不限' }, { id: 'orphan', label: '只找還沒有連結的', type: 'toggle', default: false, hint: '沒有連到別的筆記，也沒有被連到的。', advanced: true }, LIMIT(20), { id: 'detail', label: '文字要多詳細', type: 'select', default: 'short', options: DETAIL, advanced: true }
  ],
  outputs: [{ id: 'notes', name: '筆記清單', type: 'list', sample: NOTES }, { id: 'count', name: '幾則', type: 'number', sample: 1 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '## 新的遊戲開發企劃\n原創開放世界遊戲企劃。先做出能走的主城。' }],
  perm: 'notes.read', summary: (p) => [p.query && `「${show(p.query)}」`, p.tags?.length && `#${show(p.tags[0])}${p.tags.length > 1 ? `等 ${p.tags.length} 個標籤` : ''}`, p.folderId && clip(store.peek(p.folderId)?.title || '已刪掉的資料夾', 10), p.days && `最近 ${show(p.days)} 天`, p.orphan && '沒有連結的'].filter(Boolean).join('・') || '全部筆記',
  run: async ({ params: p }) => {
    const limit = clampNum(p.limit, 20, 1, 500), since = Number(p.days) > 0 ? addDays(today(), 1 - Number(p.days)) : null, tags = asList(p.tags).map((t) => String(t).replace(/^#/, '').toLowerCase()), home = p.folderId ? folderTree(p.folderId) : null;
    const ok = (n) => readable(n) && (!since || dateOf(n.updatedAt) >= since) && (!tags.length || (n.tags || []).some((t) => tags.includes(String(t).toLowerCase()))) && (!home || home.has(n.folderId)) && (!p.orphan || !store.linksOf(n.id).length);
    let list; const q = String(p.query || '').trim();
    if (q) { const { search } = await import('../../core/search.mjs'); list = (await search(q, { kinds: ['note'], limit: 500, filter: ok })).map((r) => r.object); } else list = store.all('note', { archived: false }).filter(ok).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    const rows = await Promise.all(list.slice(0, limit).map(async (n) => noteRow(n, await noteMarkdown(n)))); return { notes: rows, count: list.length, text: notesText(rows, p.detail) };
  }
});
defineNode({
  type: 'notes.get', name: '讀一則筆記', desc: '拿出一則筆記的標題和全文', icon: 'file-text', group: 'data', keywords: '筆記 內容 全文 讀取',
  fields: [{ id: 'noteId', label: '哪一則', type: 'object', kinds: ['note'], required: true, vars: true }],
  outputs: [{ id: 'note', name: '筆記', type: 'json', sample: NOTES[0] }, { id: 'title', name: '標題', type: 'text', sample: NOTES[0].title }, { id: 'text', name: '全文', type: 'longtext', sample: NOTES[0].text }],
  perm: 'notes.read', summary: (p) => (hasVar(p.noteId) ? '前面找到的那則' : p.noteId ? clip(store.peek(p.noteId)?.title || '已刪掉的筆記', 20) : '還沒選筆記'),
  run: async ({ params: p }) => { const n = findNote(p.noteId), text = await noteMarkdown(n), row = noteRow(n, text); return { note: row, title: row.title, text }; }
});
/** 編號、物件或標題 → 筆記；找不到、鎖住的都用白話說明 */
export function findNote(v) {
  const x = Array.isArray(v) ? v[0] : v, id = typeof x === 'object' && x ? x.id || x.noteId : String(x ?? '').trim(); if (!id) throw fail('還沒選是哪一則筆記。');
  const n = store.peek(id) || store.all('note').find((o) => o.title === id); if (!n || n.kind !== 'note') throw fail('找不到這則筆記，它可能已經改名或刪掉了。請重新選一次。', 'notfound'); if (n.deletedAt) throw fail(`「${clip(n.title, 20)}」在垃圾桶裡，先放回來才能用。`, 'notfound'); if (n.secret) throw fail(`「${clip(n.title, 20)}」設了密碼，自動化不會讀它的內容。`, 'denied'); return n;
}

// ---------- 資料庫 ----------
defineNode({
  type: 'data.query', name: '讀取資料庫', desc: '從資料庫挑出符合條件的資料', icon: 'database', group: 'data', keywords: '資料庫 表格 查詢 篩選 收藏',
  fields: [{ id: 'collectionId', label: '資料庫', type: 'collection', required: true }, { id: 'conditions', label: '條件', type: 'conditions', of: 'item', hint: '每一筆都會檢查，用 {{item.欄位名稱}}。不設就是全部。' }, { id: 'sort', label: '排序', type: 'select', default: '', options: (p) => [{ v: '', label: '照原本的順序' }, ...fieldOptions(p.collectionId, null).flatMap((f) => [{ v: f.v, label: `${f.label}（小到大）` }, { v: '-' + f.v, label: `${f.label}（大到小）` }])] }, LIMIT(100)],
  outputs: [{ id: 'rows', name: '資料清單', type: 'list', sample: [{ id: 'record_sample', title: '森林木屋參考圖', 狀態: '還沒整理', 標籤: ['森林', '暖光'] }] }, { id: 'count', name: '幾筆', type: 'number', sample: 1 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '有 1 筆\n- 森林木屋參考圖（狀態：還沒整理）' }],
  perm: 'database.read', summary: (p) => `${p.collectionId ? clip(store.peek(p.collectionId)?.title || '已刪掉的資料庫', 14) : '還沒選資料庫'}${p.conditions?.rules?.length ? `・${p.conditions.rules.length} 個條件` : ''}`,
  run: async ({ params: p, scope }) => {
    const c = store.peek(p.collectionId); if (!c || c.kind !== 'collection' || c.deletedAt) throw fail(p.collectionId ? '找不到這個資料庫，它可能已經刪掉了。請重新選一次。' : '還沒選資料庫。', 'notfound'); if (c.secret || kindInfo(c.system || '').private) throw fail(`「${clip(c.title, 20)}」是私密的資料，自動化不會讀。`, 'denied');
    const fields = c.fields || [], sort = String(p.sort || ''), key = sort.replace(/^-/, ''), f = fieldBy(fields, key), get = (r) => (key === 'title' ? r.title : f ? r[f.name] : r[key]);
    // 條件可以用欄位名稱，也可以用欄位代號（改了欄位名稱也不會斷）
    let rows = store.all('record', { archived: false }).filter((r) => r.collectionId === c.id && !r.secret).sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt)).filter((r) => eachPass(p.conditions, { ...(r.props || {}), ...recordRow(r, fields) }, scope)).map((r) => recordRow(r, fields));
    if (key) { const rank = (r) => { const v = get(r), i = f?.options?.findIndex((o) => o.name === v) ?? -1; return i >= 0 ? i : v; }; rows = [...rows].sort((a, b) => sortBy(rank(a), rank(b), sort[0] === '-')); }
    const count = rows.length; rows = rows.slice(0, clampNum(p.limit, 100, 1, 500)); return { rows, count, text: rowsText(rows, count) };
  }
});
export const sortBy = (a, b, desc) => { const none = (v) => v === null || v === undefined || v === ''; return none(a) || none(b) ? compare(a, b) : desc ? compare(b, a) : compare(a, b); };
const itemPath = (s) => (typeof s === 'string' && s.trim() && !s.includes('{{') ? `{{item[${JSON.stringify(s.trim().replace(/^item\./, ''))}]}}` : s);
/** 一筆資料符不符合條件。左邊可以寫 {{item.欄位}}，也可以只寫欄位名稱 */
export function eachPass(conditions, item, scope, index = 0) {
  if (!conditions || !(Array.isArray(conditions) ? conditions : conditions.rules || []).length) return true;
  const fix = (r) => (r.rules ? { ...r, rules: r.rules.map(fix) } : { ...r, left: itemPath(r.left) }), c = Array.isArray(conditions) ? { op: 'and', rules: conditions.map(fix) } : fix(conditions); return testConditions(c, { ...scope, item, index });
}
export function rowsText(rows, count = rows.length) {
  if (!rows.length) return '沒有符合的資料。'; const brief = (r) => { if (r === null || typeof r !== 'object') return String(r); const more = Object.entries(r).filter(([k, v]) => !['id', 'title', 'url', 'name'].includes(k) && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length) && (typeof v !== 'object' || Array.isArray(v))).slice(0, 3).map(([k, v]) => `${k}：${oneLine(Array.isArray(v) ? v.join('、') : v === true ? '是' : v, 24)}`).join('・'); return `${r.title || r.name || '未命名'}${more ? `（${more}）` : ''}`; };
  return `有 ${count} 筆\n${bullets(rows.slice(0, 60).map(brief))}${count > 60 ? `\n\n另外還有 ${count - 60} 筆沒有列出來。` : ''}`;
}
