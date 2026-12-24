// 事件類的觸發器：聽物件庫的變動，換成流程要的資料。引擎、「等某件事發生」都用這一份。
//   listenTo({ trigger, flow, emit, signal }) → 停止用的函式；事情發生時呼叫 emit(資料, { key, chain, later })
//   key   同一件事的代號，用來避免重複執行。chain 是誰造成的（見 origin.mjs）
//   later 還要再等一下才算數（筆記還在寫）：{ slot, minutes, id }，由 emit 那一邊負責等
//   listenChosen(start) 日程上自己選的「標記完成時跑這條」（event.flows）；開始、結束時的由 schedule.mjs 的 chosenTimes 算
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { nowISO, addDays, today, dateOf } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { occurrences, occurrenceByKey, isTaskOpen } from '../../core/agenda.mjs';
import { titleOf } from '../../core/registry.mjs';
import { triggerType } from '../registry.mjs';
import { eventRow, taskRow, noteRow, noteMarkdown, recordRow, fileRow, kindOfFile } from '../nodes/shape.mjs';
import { toText } from '../expr.mjs';
import { originOf, busyWork } from './origin.mjs';
import { sleep, sleepUntil } from './clock.mjs';
import { TIMED, FOLLOW, timesOf, dataTimes } from './schedule.mjs';

// ---------- 物件的變動 ----------
const WATCHED = new Set(['note', 'task', 'record', 'event']), shadow = new Map(), subs = new Set(); let off = null, line = Promise.resolve();
const SETTLE = 400;                                                                // 等一下再判斷：工具做完才知道這個改動是不是流程自己造成的
function hub(sub) {
  subs.add(sub); if (!off) { for (const kind of WATCHED) for (const o of store.all(kind)) shadow.set(o.id, o); off = store.on(hearChange); }
  return () => { subs.delete(sub); if (!subs.size) { off?.(); off = null; shadow.clear(); } };
}
function hearChange(e) {
  const list = []; if (e.type === 'import' || e.type === 'destroy') { for (const id of e.ids || []) remember(id); return; }
  if (e.type === 'change') for (const c of e.changes) list.push({ id: c.id, before: c.before || null, after: c.after || store.peek(c.id) });
  else if (e.type === 'remote') for (const id of e.ids) list.push({ id, before: shadow.get(id) || null, after: store.peek(id) });
  const mine = list.filter((c) => WATCHED.has((c.after || c.before)?.kind)); for (const c of mine) remember(c.id); if (!mine.length) return;
  const due = Date.now() + SETTLE; line = line.then(async () => { await sleep(Math.max(0, due - Date.now())); for (let i = 0; i < 1200 && busyWork(); i++) await sleep(250); for (const c of mine) for (const s of [...subs]) try { judge(s, c, e); } catch (err) { console.error('判斷觸發條件時出錯', err); } });
}
const remember = (id) => { const o = store.peek(id); if (o && WATCHED.has(o.kind)) shadow.set(id, o); else shadow.delete(id); };
function judge({ trigger, emit }, change, event) {
  if ((change.after || change.before).kind !== trigger.type.split('.')[0]) return;    // note.created 只看筆記、task.done 只看待辦
  const hit = MATCH[trigger.type]?.(trigger, change); if (!hit) return; const chain = originOf(change.after || change.before, event);
  Promise.resolve(hit.later ? null : dataOf(trigger, change.id, hit)).then((data) => emit(data, { key: hit.key, chain, occurrence: hit.occurrence, later: hit.later && { ...hit.later, id: change.id } })).catch((e) => console.error('準備觸發資料時出錯', e));
}
const inFolder = (o, folderId) => { if (!folderId) return true; for (let id = o.folderId, i = 0; id && i < 20; i++) { if (id === folderId) return true; id = store.peek(id)?.parentId; } return false; };
const wrote = (a, b) => ['title', 'blocks', 'markdown', 'content'].some((k) => a?.[k] !== b?.[k] && JSON.stringify(a?.[k] ?? null) !== JSON.stringify(b?.[k] ?? null));
const hasText = (n) => !!(n.excerpt || n.markdown || n.blocks?.some((b) => (typeof b.content === 'string' ? b.content.trim() : b.content) || b.children?.length));
const wantsNote = (t, n) => inFolder(n, t.folderId) && (!t.tags?.length || t.tags.some((x) => (n.tags || []).includes(x))) && (!t.noteType || n.type === t.noteType);
const born = (c) => !c.before && c.after && !c.after.deletedAt;
const MATCH = {
  // 剛建立的筆記多半是空的：等到寫了東西、停筆一分鐘才算「新增了一則筆記」。一次就有內容的（快速記下、匯入網頁）馬上算
  'note.created': (t, { id, before, after }) => {
    if (!after || after.deletedAt) return null; const key = `new:${id}`, first = born({ before, after });
    if (first && hasText(after)) return wantsNote(t, after) ? { key } : null;
    const fresh = Date.now() - Date.parse(after.createdAt) < 1800000, moved = first || (before && (wrote(before, after) || before.folderId !== after.folderId || String(before.tags) !== String(after.tags)));
    return fresh && moved && (first || !after.flowRef) && (hasText(after) || String(after.title || '').trim()) && wantsNote(t, after) ? { key, later: { slot: key, minutes: 1 } } : null;
  },
  'note.updated': (t, { id, before, after }) => { if (!before || !after || after.deletedAt || !wrote(before, after) || (t.noteId ? id !== t.noteId : !inFolder(after, t.folderId))) return null; const m = Number(t.quietMinutes ?? 5) || 0, key = `edit:${id}:${after.version}`; return { key, later: { slot: `edit:${id}`, minutes: Math.max(0.05, m) } }; },
  'task.created': (t, c) => (born(c) && (!t.projectId || c.after.projectId === t.projectId) ? { key: `new:${c.id}` } : null),
  'task.done': (t, { id, before, after }) => { if (!before || !after || after.deletedAt || (t.projectId && after.projectId !== t.projectId)) return null; const now = after.status === 'done' && before.status !== 'done', again = (after.doneLog?.length || 0) > (before.doneLog?.length || 0); return now || again ? { key: `done:${id}:${after.doneAt || after.doneLog?.at(-1)?.at || after.version}` } : null; },
  'event.done': (t, { id, before, after }) => { const o = justDone(id, before, after); return o && fitsEvent(t, o.event) ? { key: `done:${o.key}:${o.event.doneAt || after.version}`, occurrence: o } : null; },
  'record.changed': (t, { id, before, after }) => {
    const o = after || before; if (o.collectionId !== t.collectionId) return null; const gone = !after || (after.deletedAt && !before?.deletedAt), what = gone ? 'delete' : !before || (before.deletedAt && !after.deletedAt) ? 'create' : 'update', on = t.on || 'any'; if (on !== 'any' && on !== what) return null;
    const keys = what === 'update' ? changedFields(before, after) : []; if (what === 'update' && (!keys.length || (t.field && !keys.includes(t.field)))) return null; return { key: `${what}:${id}:${o.version}`, what, before, after, keys: t.field ? [t.field] : keys };
  }
};
// 剛標記完成的是哪一次：重複的日程記在那一天自己的紀錄裡，不重複的記在日程本身
function justDone(id, before, after) {
  if (!before || !after || after.deletedAt) return null; const was = before.overrides || {}, days = Object.entries(after.overrides || {}).filter(([d, x]) => x?.status === 'done' && was[d]?.status !== 'done').map(([d]) => d);
  const day = days.at(-1) || (after.status === 'done' && before.status !== 'done' ? dateOf(after.startAt) : null); return day && occurrenceByKey(`${id}@${day}`);
}
/** 日程上選了「標記完成時」要跑的流程：start(流程編號, { data, key, chain }) → 停止用的函式 */
export const listenChosen = (start) => hub({ trigger: { type: 'event.done' }, emit: (data, { key, chain, occurrence }) => { for (const x of occurrence?.event.flows || []) if (x.when === 'done') start(x.id, { data, key, chain }); } });
const cell = (o, k) => (k === 'title' ? o?.title : o?.props?.[k]) ?? null;
const changedFields = (a, b) => ['title', ...new Set([...Object.keys(a?.props || {}), ...Object.keys(b?.props || {})])].filter((k) => JSON.stringify(cell(a, k)) !== JSON.stringify(cell(b, k)));

/** 一個物件 → 觸發器的輸出（欄位和 nodes/triggers.mjs 寫的一樣） */
export async function dataOf(trigger, id, more = {}) {
  const at = nowISO(), o = store.peek(id) || more.after || more.before;
  if (trigger.type.startsWith('note.')) { const text = await noteMarkdown(o), note = noteRow(o, text); return { note, noteId: id, title: note.title, text, at }; }
  if (trigger.type.startsWith('task.')) return { task: taskRow(o), taskId: id, title: titleOf(o), at };
  if (trigger.type.startsWith('event.')) { const event = eventRow(more.occurrence || o); return { event, eventId: id, title: event.title, startAt: event.startAt, endAt: event.endAt, location: event.location, bring: event.bring, at }; }
  if (trigger.type === 'record.changed') { const say = (x) => (more.keys || []).map((k) => toText(cell(x, k))).join('、'); return { record: recordRow(o), recordId: id, title: titleOf(o), change: more.what || 'update', before: more.before ? say(more.before) : '', after: more.after ? say(more.after) : '', at }; }
  return { at };
}

// ---------- 檔案（檔案庫不會發出事件，隔一陣子比一次） ----------
export async function newFiles(trigger, after) {
  const ids = (await db.keys('blobs')).filter((id) => /^blob_[0-9A-Z]{26}$/.test(id) && id > after).sort(); if (!ids.length) return { last: after, files: [] };
  const list = (await db.getMany('blobs', ids.slice(-50))).filter(Boolean).filter((b) => !trigger?.types?.length || trigger.types.includes(kindOfFile(b.mime, b.name)));
  return { last: ids.at(-1), files: list.map((b) => { const file = fileRow(b); return { file, fileId: b.id, name: file.name, size: file.size, at: nowISO() }; }) };
}
/** 那個時刻的記號：之後才放進來的檔案，編號都比它大（編號前十碼是時間） */
export function markAt(time) { let t = '', n = time; for (let i = 0; i < 10; i++) { t = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[n % 32] + t; n = Math.floor(n / 32); } return `blob_${t}${'0'.repeat(16)}`; }
export const lastFile = async () => (await db.keys('blobs')).filter((id) => /^blob_[0-9A-Z]{26}$/.test(id)).sort().at(-1) || 'blob_';

// ---------- 流程跑完 ----------
const doneEars = new Set();
export const flowEnded = (record, chain) => { for (const f of [...doneEars]) f(record, chain); };
const doneData = (r) => ({ flowId: r.flowId, name: r.name, status: r.status, runId: r.id, error: r.error?.message || '', at: r.endedAt || nowISO() });
const wantsRun = (t, r) => r.mode === 'live' && (!t.flowId || r.flowId === t.flowId) && ((t.status || 'any') === 'any' || (t.status === 'failed' ? ['failed', 'timed_out'].includes(r.status) : ['completed', 'partial'].includes(r.status)));

// ---------- 開始聽 ----------
export function listenTo({ trigger, flow, emit, signal }) {
  const type = trigger?.type, stops = [], stop = () => { while (stops.length) stops.pop()?.(); }; signal?.addEventListener('abort', stop, { once: true });
  if (MATCH[type]) stops.push(hub({ trigger, flow, emit }));
  else if (type === 'flow.done') { const f = (r, chain) => { if (wantsRun(trigger, r)) emit(doneData(r), { key: `run:${r.id}`, chain }); }; doneEars.add(f); stops.push(() => doneEars.delete(f)); }
  else { const def = triggerType(type); if (typeof def?.watch === 'function') { const own = new AbortController(), end = def.watch({ trigger, flow, emit: (data, o) => emit({ at: nowISO(), ...data }, typeof o === 'string' ? { key: o } : o || {}), signal: own.signal }); stops.push(() => { own.abort(); if (typeof end === 'function') end(); }); } }
  return stop;
}
/** 等某件事發生一次（「等一下」節點）。時間類、跟著日程的也可以等 */
export function listenOnce(trigger, flow, signal) {
  return new Promise((ok, no) => {
    const type = trigger?.type, seen = new Map(); let stop = null; const done = (data) => { for (const t of seen.values()) clearTimeout(t); stop?.(); ok(data); };
    if (TIMED.has(type)) { const at = timesOf({ ...flow, trigger }, { count: 1 })[0]; if (at) sleepUntil(Date.parse(at), signal).then(() => done({ at }), no); return; }
    if (FOLLOW.has(type) || type === 'file.added') { pollOnce(trigger, flow, signal).then(done, no); return; }
    stop = listenTo({ trigger, flow, signal, emit: (data, o = {}) => { if (!o.later) return done(data); clearTimeout(seen.get(o.later.slot)); seen.set(o.later.slot, setTimeout(async () => done(await dataOf(trigger, o.later.id)), o.later.minutes * 60000)); } });
  });
}
async function pollOnce(trigger, flow, signal) {
  let last = trigger.type === 'file.added' ? await lastFile() : nowISO();
  for (;;) {
    await sleep(15000, signal); if (trigger.type === 'file.added') { const r = await newFiles(trigger, last); last = r.last; if (r.files[0]) return r.files[0]; continue; }
    const now = nowISO(), hit = dataTimes({ ...flow, trigger }, last, now)[0]; last = now; if (hit) return dataOf(trigger, hit.id, hit);
  }
}

const ms = (iso) => Date.parse(iso) || 0;
/** 手動執行、試跑時代替觸發的真資料：最近的那一個 → { data, name }，沒有就是 null */
export async function recentData(trigger = {}) {
  const type = trigger.type || '', byTime = (k) => (a, b) => ms(b[k]) - ms(a[k]), pick = async (o, name, more) => (o ? { data: await dataOf(trigger, o.id, more), name } : null);
  if (type.startsWith('note.')) { const o = trigger.noteId ? store.peek(trigger.noteId) : store.all('note').filter((n) => hasText(n) && wantsNote(trigger, n)).sort(byTime('updatedAt'))[0]; return pick(o, `筆記「${titleOf(o || {})}」`); }
  if (type.startsWith('task.')) { const done = type === 'task.done', o = store.all('task').filter((t) => (done ? t.status === 'done' : isTaskOpen(t)) && (!trigger.projectId || t.projectId === trigger.projectId)).sort(byTime(done ? 'doneAt' : 'createdAt'))[0]; return pick(o, `待辦「${titleOf(o || {})}」`); }
  if (type === 'event.done') { const o = occurrences(addDays(today(), -90), today(), { all: true }).filter((x) => x.event.status === 'done' && fitsEvent(trigger, x.event)).sort((a, b) => ms(b.event.doneAt) - ms(a.event.doneAt))[0]; return o ? { data: await dataOf(trigger, o.event.id, { occurrence: o }), name: `日程「${titleOf(o.event)}」` } : null; }
  if (type.startsWith('event.')) { const o = occurrences(today(), addDays(today(), 14)).filter((x) => ms(x.endAt || x.startAt) > Date.now() && fitsEvent(trigger, x.event || x))[0]; return o ? { data: await dataOf(trigger, (o.event || o).id, { occurrence: o }), name: `日程「${titleOf(o.event || o)}」` } : null; }
  if (type === 'record.changed') { const o = store.all('record').filter((r) => r.collectionId === trigger.collectionId).sort(byTime('updatedAt'))[0]; return pick(o, `資料「${titleOf(o || {})}」`, { what: 'update' }); }
  if (type === 'file.added') { const { files } = await newFiles(trigger, 'blob_'); return files.length ? { data: files.at(-1), name: `檔案「${files.at(-1).name}」` } : null; }
  if (type === 'flow.done') { const [r] = await db.runs({ limit: 1, keep: (x) => wantsRun(trigger, x) }); return r ? { data: doneData(r), name: `「${r.name}」最近一次的結果` } : null; }
  return null;
}
const fitsEvent = (t, e) => (!t.category || (e.category || 'other') === t.category) && (!t.query || has(e.title, t.query));
