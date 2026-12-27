// 觸發器：觸發方式一條流程。
//
// 時間類（定期執行、排程、待辦到期、日程開始）：同時開很多分頁時，只有搶到鎖的那一頁負責，每 15 秒看一次「上次看到現在」這段有沒有該跑的。
// 資料變動類（新增筆記、完成待辦…）：在哪一頁發生就由那一頁開始，所以不用選誰負責。
// 要自己去聽的（信箱、RSS、快捷鍵…）：各觸發器的 watch，見 nodes/watch.mjs。
// 沒有伺服器排程：芝芝關著的時候錯過的放進 missed，下次打開由使用者決定要不要補做。
import { signal, effect } from '../core/lib.mjs';
import { store, ready } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { db } from '../core/db.mjs';
import {shareableOwner,mayUseFile} from '../core/file-access.mjs';
import { blobs, blobIdsIn } from '../core/blobs.mjs';
import { shortId } from '../core/id.mjs';
import { localTz, toISO, nowISO, today, addDays, diffDays, startOfWeek, atISO, toDate, ymd } from '../core/time.mjs';
import { occurrences, isTaskOpen } from '../core/agenda.mjs';
import { nextRuns as cronRuns, describeCron } from '../calc/cron.mjs';
import { triggerType } from './registry.mjs';
import { validate, neededPermissions } from './model.mjs';
import { eventRow, taskRow, noteRow, recordRow, kindOfFile, fileRow } from './nodes/shape.mjs';
import { emit, listen } from './engine/bus.mjs';

export const missed = signal([]);                                                   // [{ flowId, at, data }]：芝芝關著時錯過的，一條流程只留最近一次
const LATE = 10 * 60000, TICK = 15000;                                              // 晚十分鐘以內照跑（電腦剛醒來）；更晚就算錯過
const cronOf = (t) => { const [h, m] = String(t.time || '09:00').split(':').map(Number); if (t.type === 'schedule') return t.cron; if (t.type !== 'repeat') return null; return t.every === 'week' ? `${m} ${h} * * ${(t.days?.length ? t.days : [1]).map((d) => d % 7).join(',')}` : t.every === 'month' ? `${m} ${h} ${t.monthDay === -1 ? 'L' : t.monthDay || 1} * *` : `${m} ${h} * * *`; };
// 「隔幾次」從流程建立那天算起，所以每台裝置、每次重開算出來都一樣
function onBeat(flow, iso) {
  const t = flow.trigger, n = Math.max(1, Number(t.interval) || 1); if (t.type !== 'repeat' || n === 1) return true; const a = (flow.createdAt || nowISO()).slice(0, 10), b = iso.slice(0, 10);
  const k = t.every === 'week' ? diffDays(startOfWeek(a), startOfWeek(b)) / 7 : t.every === 'month' ? (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7)) : diffDays(a, b); return ((k % n) + n) % n === 0;
}
/** 限制條件：期間、例外日期 */
function inGuard(flow, iso) { const g = flow.trigger.guard || {}, d = ymd(toDate(iso)); return !(g.from && d < g.from) && !(g.until && d > g.until) && !(g.exceptDates || []).includes(d); }
export function nextRuns(flow, { count = 5, from = nowISO(), until } = {}) {
  const t = flow.trigger || {}, tz = flow.timezone || localTz(), end = until ? Date.now() + until * 86400000 : Infinity;
  if (t.type === 'once') return t.at && Date.parse(t.at) > Date.parse(from) && Date.parse(t.at) <= end && inGuard(flow, t.at) ? [t.at] : [];
  const cron = cronOf(t); if (!cron) return []; const plain = !((Number(t.interval) || 1) > 1 || t.guard?.from || t.guard?.until || t.guard?.exceptDates?.length), max = plain ? count : Math.min(2000, count * 40 + 60);
  const list = cronRuns(cron, { from, tz, count: max, until: until ? toISO(new Date(end)) : null }); return plain ? list : list.filter((x) => onBeat(flow, x) && inGuard(flow, x)).slice(0, count);
}
/** 白話：每天 07:00。說明由各觸發器自己寫 */
export function describeTrigger(t = {}) { const d = triggerType(t.type); try { if (d) return d.describe?.(t) || d.name; if (t.type === 'schedule') return describeCron(t.cron); } catch { return d?.name || '還沒設定時間'; } return '還沒設定觸發方式'; }
export const sampleData = (t = {}) => Object.fromEntries((triggerType(t.type)?.outputs || []).map((o) => [o.id, structuredClone(o.sample ?? null)]));
export function setEnabled(flowId, on) {
  const flow = store.peek(flowId); if (!flow) throw new Error('找不到這條流程。');
  if (on) { const bad = validate(flow).filter((v) => v.level === 'error'); if (bad.length) throw Object.assign(new Error(`還不能啟用：${bad[0].text}`), { code: 'invalid', problems: bad }); const perms = neededPermissions(flow).filter((p) => !flow.granted.includes(p)); if (perms.length) throw Object.assign(new Error(`還有 ${perms.length} 項權限要你允許`), { code: 'permission', perms }); }
  return store.update(flowId, { enabled: !!on, enabledAt: on ? nowISO() : flow.enabledAt ?? null }, { label: on ? '啟用自動化' : '暫停自動化' });
}

// ---------- 什麼時候可以開始 ----------
const master = () => settings.peek('flow.master', true), runner = () => import('./runner.mjs');
// 這台裝置的代號：流程可以指定「只在這台執行」，同步到別台才不會兩邊都跑
export const thisDevice = signal(null);
const here = async () => { let id = await db.kvGet('flow:device'); if (!id) { id = shortId(8); await db.kvSet('flow:device', id); } return (thisDevice.value = id); };
const armed = () => store.all('flow').filter((f) => f.enabled && f.executionMode !== 'manual' && (!f.onlyDevice || f.onlyDevice === thisDevice.peek()));
const starts = new Map();                                                           // 流程 → 這次打開之後自動開始的時間（毫秒）：兩次之間隔多久、每天幾次、停不下來的保護
/** 自動開始一次。data 是觸發資料；depth 是「流程做完又觸發流程」的層數 */
export async function fire(flow, data = {}, { source = 'event', depth = 0, key } = {}) {
  const f = store.peek(flow.id); if (!f?.enabled || f.deletedAt || !master()) return null; const now = Date.now(), at = toISO(new Date(now)), g = f.trigger.guard || {}; if (!inGuard(f, at)) return null;
  const list = (starts.get(f.id) || []).filter((x) => now - x < 86400000); if (key && fired.has(f.id + key)) return null; if (key) { fired.add(f.id + key); if (fired.size > 2000) fired.delete(fired.values().next().value); }
  if (g.minGapMinutes && list.some((x) => now - x < g.minGapMinutes * 60000)) return null;
  if (g.perDay) { const { listRuns } = await import('./runs.mjs'), n = (await listRuns({ flowId: f.id, limit: g.perDay + 50 })).filter((r) => ymd(toDate(r.startedAt)) === today() && ['schedule', 'event'].includes(r.source)).length; if (n >= g.perDay) return null; }
  if (depth > 5 || list.filter((x) => now - x < 60000).length >= 20) { setEnabled(f.id, false); const { announce } = await import('../core/remind.mjs'); announce({ key: 'flow-loop-' + f.id, title: `「${f.title}」先幫你暫停了`, body: '它一分鐘內被觸發了二十次以上，可能是自己觸發自己。', icon: 'triangle-alert', open: '#/flow/edit/' + f.id }); return null; }
  starts.set(f.id, [...list, now]); return (await runner()).runFlow(f.id, { source, data, depth });
}
const fired = new Set();

// ---------- 時間 ----------
const TIMED = new Set(['once', 'repeat', 'schedule', 'task.due', 'event.start', 'event.end']);
/** 這條流程在 (a, b] 之間該開始的時間點，毫秒 */
function due(f, a, b) {
  const t = f.trigger, out = [], put = (ms, data, key) => { if (ms > a && ms <= b) out.push({ ms, data, key }); };
  if (t.type === 'once') { if (t.at) put(Date.parse(t.at), {}); }
  else if (t.type === 'repeat' || t.type === 'schedule') { for (const x of nextRuns(f, { from: toISO(new Date(a)), count: 50 })) { const ms = Date.parse(x); if (ms > b) break; put(ms, {}); } }
  else if (t.type === 'task.due') { const before = (Number(t.beforeMinutes ?? 1440) || 0) * 60000; for (const x of store.all('task')) if (x.due && isTaskOpen(x) && (!t.projectId || x.projectId === t.projectId)) put(Date.parse(atISO(x.due, x.dueTime || '08:00')) - before, taskOut(x), `|${x.id}|${x.due}|${x.dueTime || ''}`); }
  else { const start = t.type === 'event.start', before = start ? (Number(t.beforeMinutes ?? 10) || 0) * 60000 : 0, q = (t.query || '').trim().toLowerCase(); for (const o of occurrences(addDays(ymd(new Date(a)), -1), addDays(ymd(new Date(b + before)), 1), { all: true })) { if (o.allDay || (t.category && o.category !== t.category) || (q && !(o.title || '').toLowerCase().includes(q)) || o.status === 'cancelled') continue; put(Date.parse(start ? o.startAt : o.endAt) - before, eventOut(o), `|${o.id}|${o.startAt}`); } }
  return out.sort((x, y) => x.ms - y.ms);
}
const taskOut = (t) => ({ task: taskRow(t), taskId: t.id, title: t.title || '' }), eventOut = (o) => ({ event: eventRow(o), eventId: String(o.id).split('@')[0], title: o.title || '', startAt: o.startAt, endAt: o.endAt, location: o.location || '' });
const since = (f, last) => Math.max(last, Date.parse(f.enabledAt || 0) || 0);
let clock = 0, ticking = false;
async function tick() {
  if (ticking) return; ticking = true;
  try {
    const now = Date.now(), last = clock || now; clock = now; if (master()) for (const f of armed()) {
      if (!TIMED.has(f.trigger.type)) continue; let list; try { list = due(f, since(f, last), now); } catch { continue; } if (!list.length) continue;
      const late = list.filter((x) => now - x.ms > LATE), fresh = list.filter((x) => now - x.ms <= LATE);
      if (late.length && !fresh.length) await wasLate(f, late[late.length - 1]);
      for (const x of fresh.slice(-10)) { const at = toISO(new Date(x.ms)); if (f.lastFired && Date.parse(f.lastFired) >= x.ms && !x.key) continue; if (!x.key) store.update(f.id, { lastFired: at }, { undo: false, keepTime: true }); await fire(f, { at, ...x.data }, { source: 'schedule', key: '|' + x.ms + (x.key || '') }); }
      if (f.trigger.type === 'once') store.update(f.id, { enabled: false }, { undo: false, keepTime: true });
    }
    await db.kvSet('flow:clock', now);
  } finally { ticking = false; }
}
async function wasLate(f, x) {
  const at = toISO(new Date(x.ms)), how = settings.peek('flow.late', 'ask'); if (f.lastFired && Date.parse(f.lastFired) >= x.ms && !x.key) return;
  if (!x.key) store.update(f.id, { lastFired: at }, { undo: false, keepTime: true });
  if (how === 'skip') return; if (how === 'run') { await fire(f, { at, late: true, ...x.data }, { source: 'schedule' }); return; }
  keepMissed([...missed.peek().filter((m) => m.flowId !== f.id), { flowId: f.id, at, data: x.data }]);
}
const keepMissed = (list) => { missed.value = list; db.kvSet('flow:missed', list); };

// ---------- 資料變動 ----------
// 流程自己改的不再觸發同一條流程（不然會停不下來）；別的流程可以接著做，有層數與次數的保護
const quietly = new Map();                                                          // note.updated 停筆的計時：流程|筆記 → timer
const folderIn = (id, root) => { for (let f = store.peek(id), n = 0; f && n < 30; f = store.peek(f.parentId), n++) if (f.id === root) return true; return false; };
const tagged = (n, tags) => !tags?.length || tags.some((t) => (n.tags || []).includes(t));
const noteFor = (n, md) => ({ note: noteRow(n, md), noteId: n.id, title: n.title || '', text: md });
function onChange(e) {
  if (e.type !== 'change' || e.source === 'undo' || e.source === 'sample') return; const list = armed(), who = running();
  for (const { before, after } of e.changes) {
    const o = after || before; if (!o) continue; const born = after && !after.deletedAt && !before, gone = before && !before.deletedAt && (!after || after.deletedAt), t = born ? 'create' : gone ? 'delete' : after && !after.deletedAt ? 'update' : null; if (!t) continue;
    if (o.kind === 'note' && t !== 'delete' && !o.secret) { if (born) wake(list, who, 'note.created', (f) => { const c = f.trigger; return (!c.folderId || folderIn(o.folderId, c.folderId)) && tagged(o, c.tags) && (!c.noteType || o.type === c.noteType); }, () => settle(o.id)); else if (before.blocks !== o.blocks || before.title !== o.title) for (const f of list) if (f.trigger.type === 'note.updated' && !(e.source === 'flow' && who.has(f.id)) && (f.trigger.noteId ? f.trigger.noteId === o.id : !f.trigger.folderId || folderIn(o.folderId, f.trigger.folderId))) { const k = f.id + '|' + o.id; clearTimeout(quietly.get(k)); quietly.set(k, setTimeout(async () => { quietly.delete(k); const d = await noteData(o.id); if (d) fire(f, d); }, Math.max(1, Number(f.trigger.quietMinutes ?? 5) * 60) * 1000)); } }
    if (o.kind === 'task') { const mine = (f) => !f.trigger.projectId || f.trigger.projectId === o.projectId; if (born) wake(list, who, 'task.created', mine, () => taskOut(o)); if (t === 'update' && o.status === 'done' && before.status !== 'done') wake(list, who, 'task.done', mine, () => taskOut(o)); }
    if (o.kind === 'record'&&shareableOwner(t==='delete'?before:o)&&(!before||shareableOwner(before))) wake(list, who, 'record.changed', (f) => { const c = f.trigger, on = c.on || 'any'; return c.collectionId === o.collectionId && (on === 'any' || on === t) && (!c.field || (t === 'update' && valueOf(before, c.field) !== valueOf(o, c.field))); }, () => { const fields = store.peek(o.collectionId)?.fields || []; return { record: recordRow(o, fields), recordId: o.id, title: o.title || '', change: t, before: before ? recordRow(before, fields) : null }; });
    if (t !== 'delete' && e.source !== 'flow' && shareableOwner(o)) files(before, o, list, who);
  }
}
const valueOf = (o, id) => JSON.stringify(id === 'title' ? o.title : o.props?.[id]);
let live = null; const running = () => new Set(live ? [...live.peek().values()].filter((s) => !s.peek().endedAt).map((s) => s.peek().flowId) : []);
async function wake(list, who, type, ok, data) {
  const hit = list.filter((f) => f.trigger.type === type && !who.has(f.id) && ok(f)); let d = null; try { d = await data(); } catch (e) { console.warn(e); } if (!d) return; emit(type, d); for (const f of hit) fire(f, d);
}
// 剛新增的筆記通常還是空的：等標題或內容寫下來、停兩秒才算
function settle(id) { return new Promise((ok) => { let last = null, n = 0; const look = async () => { const o = store.peek(id); if (!o || o.deletedAt) return ok(null); const now = JSON.stringify([o.title, o.updatedAt]); if ((now === last && (o.title || o.excerpt)) || ++n > 300) return ok(await noteData(id)); last = now; setTimeout(look, 2000); }; look(); }); }
async function noteData(id) { const o = store.peek(id); if (!o || o.deletedAt || o.secret) return null; const { noteMarkdown } = await import('./nodes/shape.mjs'); return noteFor(o, await noteMarkdown(o)); }
async function files(before, o, list, who) {
  const old = before ? blobIdsIn(before) : new Set(), fresh = [...blobIdsIn(o)].filter((id) => !old.has(id)); if (!fresh.length) return;
  for (const id of fresh.slice(0, 50)) { const b = await blobs.get(id); if (mayUseFile(b)) wake(list, who, 'file.added', (f) => !f.trigger.types?.length || f.trigger.types.includes(kindOfFile(b.mime, b.name)), () => ({ file: fileRow(b), fileId: b.id, name: b.name || '', size: b.size })); }
}

// ---------- 監聽類 ----------
const EVERY_TAB = new Set(['hotkey', 'app.open']), watches = new Map();              // 這兩種要在使用者正在看的那一頁聽
function tend(leader) {
  effect(() => {
    const on = settings.get('flow.master', true), list = on ? store.all('flow').filter((f) => f.enabled && f.executionMode !== 'manual' && (!f.onlyDevice || f.onlyDevice === thisDevice.value) && triggerType(f.trigger.type)?.watch && EVERY_TAB.has(f.trigger.type) !== leader) : [], seen = new Set();
    for (const f of list) { const sign = f.id + JSON.stringify({ ...f.trigger, x: 0, y: 0 }); seen.add(sign); if (watches.has(sign)) continue; const stop = new AbortController(); stop.leader = leader; watches.set(sign, stop); try { triggerType(f.trigger.type).watch({ flow: f, trigger: f.trigger, signal: stop.signal, fire: (data, o) => fire(f, { at: nowISO(), ...data }, o) }); } catch (e) { console.warn('觸發器沒有開始聽', e); } }
    for (const [sign, stop] of watches) if (!seen.has(sign) && stop.leader === leader) { stop.abort(); watches.delete(sign); }
  });
}

let started = null;
/** 開機呼叫一次：接上資料變動、接著跑上次沒跑完的、開始看時間 */
export function startFlows() {
  return (started ||= (async () => {
    await ready; await here(); const m = await runner(); live = m.live; store.on(onChange); tend(false);
    listen(({ type, data, depth = 0 }) => { if (type !== 'flow.done') return; for (const f of armed()) { const t = f.trigger; if (t.type === 'flow.done' && t.flowId === data.flowId && f.id !== data.flowId && (t.status === 'any' || (t.status || 'completed') === data.status)) fire(f, data, { depth: depth + 1 }); } });
    const lead = async () => {
      missed.value = ((await db.kvGet('flow:missed')) || []).filter((x) => store.has(x.flowId)); clock = (await db.kvGet('flow:clock')) || Date.now(); await m.revive(); await tick(); setInterval(tick, TICK); addEventListener('visibilitychange', () => { if (!document.hidden) tick(); }); tend(true);
      (await import('./runs.mjs')).dropOld().catch(() => {});
    };
    if (navigator.locks) { let first; const got = new Promise((ok) => { first = ok; }); navigator.locks.request('chizu-flow', async () => { await lead(); first(); await new Promise(() => {}); }); await Promise.race([got, new Promise((ok) => setTimeout(ok, 1500))]); } else await lead();
  })());
}
export async function runMissed(list = missed.peek()) { const { runFlow } = await runner(); skipMissed(list); return list.filter((m) => store.has(m.flowId)).map((m) => runFlow(m.flowId, { source: 'schedule', data: { ...m.data, at: m.at, late: true } })); }
export function skipMissed(list = missed.peek()) { const gone = new Set(list.map((m) => m.flowId + m.at)); keepMissed(missed.peek().filter((m) => !gone.has(m.flowId + m.at))); }
export { due as dueBetween };
