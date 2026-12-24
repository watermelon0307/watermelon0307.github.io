// 撤銷：把一次執行改過、還原得了的東西改回去。
// 復原堆疊只在記憶體裡，重新整理就沒了；所以每一步改完，就把「改之前、改之後」存在這次執行名下（keep.mjs 的 flow.undo）。
// 原則：只動「還是流程留下的那個樣子」的內容。你後來又改過的不碰，列出來說明。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { nowISO } from '../../core/time.mjs';
import { nodeType } from '../registry.mjs';
import { parseKey } from './graph.mjs';
import { addUndo, readUndo, readOuts, undoSaved } from './keep.mjs';
import { readError } from './errors.mjs';

// ---------- 記下改了什麼 ----------
const SKIP = new Set(['version', 'updatedAt', 'createdAt', 'syncStatus', 'flowRef', 'flowMarks', 'openedAt', 'viewedAt', 'lastOpenedAt']);
const blank = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const tidy = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? v.map(tidy) : Object.fromEntries(Object.keys(v).sort().filter((k) => !blank(v[k])).map((k) => [k, tidy(v[k])]))) : v);
const same = (a, b) => (blank(a) && blank(b)) || JSON.stringify(tidy(a)) === JSON.stringify(tidy(b));
/** 一個物件內容的指紋：之後對得上，就代表沒有人再改過 */
export function finger(o) {
  const text = JSON.stringify(tidy(Object.fromEntries(Object.entries(o || {}).filter(([k]) => !SKIP.has(k))))); let a = 5381, b = 52711;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = ((a * 33) ^ c) >>> 0; b = ((b * 31) ^ c) >>> 0; }
  return a.toString(36) + b.toString(36);
}
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o?.[k] === undefined ? null : o[k]]));
function changeOf({ id, before, after }) {
  if (!before) return { id, made: true };
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after || {})])].filter((k) => !SKIP.has(k) && !same(before[k], after?.[k]));
  return { id, keys, before: pick(before, keys), after: pick(after, keys) };
}
// 工具只回報「這一步的編號」，改動的內容要在它發生的當下留住
const recent = new Map(); let listening = false;
export function listenChanges() {
  if (listening) return; listening = true;
  store.on((e) => { if (e.type !== 'change' || !e.id) return; recent.set(e.id, e); while (recent.size > 400) recent.delete(recent.keys().next().value); });
}
const fromNodes = async (id) => ((await db.kvGet('flow.undo')) || []).find((x) => x.id === id);          // 節點庫自己留的（flow/nodes/util.mjs 的 write）
/** 把這一步的改動存到這次執行名下。ids 是改動編號；回傳動到的物件 id */
export async function noteChanges(runId, key, label, ids) {
  const touched = [];
  for (const id of [...new Set([].concat(ids).filter(Boolean).map(String))]) {
    const event = recent.get(id), saved = event ? null : await fromNodes(id), changes = event ? event.changes.map(changeOf) : saved?.changes; if (!changes?.length) continue;
    const made = Object.fromEntries(changes.filter((c) => c.made && store.peek(c.id)).map((c) => [c.id, finger(store.peek(c.id))]));
    await addUndo(runId, { key, id, label, at: nowISO(), changes, made }); touched.push(...changes.map((c) => c.id));
  }
  return touched;
}

// ---------- 改回去 ----------
const NAMES = { title: '標題', blocks: '內容', markdown: '內容', content: '內容', excerpt: '內容', note: '備註', status: '狀態', doneAt: '狀態', due: '期限', dueTime: '期限', tags: '標籤', props: '欄位', startAt: '時間', endAt: '時間', priority: '優先順序', projectId: '專案', folderId: '資料夾', checklist: '清單', deletedAt: '刪除狀態' };
const nameOf = (o) => `「${String(o?.title || '未命名').slice(0, 24)}」`;
const wordsOf = (keys) => [...new Set(keys.map((k) => NAMES[k] || '其他欄位'))].join('、');
function revertOne(c, made, kept) {
  const now = store.peek(c.id); if (!now) return 0;
  if (c.made) {
    if (now.deletedAt) return 0;
    if (made?.[c.id] && made[c.id] !== finger(now)) { kept.push(`${nameOf(now)}你後來改過，所以留著沒有刪掉。`); return 0; }
    store.remove(c.id); return 1;
  }
  const mine = c.keys.filter((k) => same(now[k], c.after[k]) && !same(now[k], c.before[k])), yours = c.keys.filter((k) => !same(now[k], c.after[k]) && !same(now[k], c.before[k]));
  if (yours.length) kept.push(`${nameOf(now)}的${wordsOf(yours)}你後來改過，沒有動它。`);
  if (!mine.length) return 0;
  store.update(c.id, Object.fromEntries(mine.map((k) => [k, c.before[k]]))); return 1;
}
function revert(entry, kept) { let n = 0; store.tx(`撤銷：${entry.label}`, () => { for (const c of [...entry.changes].reverse()) n += revertOne(c, entry.made, kept); }, { source: 'flow' }); return n; }

/** 把一次執行改過的東西改回去 → { undone, kept:[說明], keys:[還原過的步驟] }。kept 是收不回來、或你改過所以沒動的 */
export async function undoRun(record, { ctx } = {}) {
  await undoSaved(record.id); const log = await readUndo(record.id), outs = await readOuts(record.id), kept = [], keys = []; let undone = 0;
  // 從最後做的往回退。時間只記到秒，同一秒做的照開始的順序倒過來
  const steps = Object.entries(record.nodes || {}).reverse().filter(([, s]) => !s.undone && (s.status === 'done' || s.status === 'failed' || s.status === 'unknown')).sort((a, b) => (Date.parse(b[1].startedAt) || 0) - (Date.parse(a[1].startedAt) || 0));
  for (const [key, state] of steps) {
    const node = record.flow?.nodes?.find((n) => n.id === parseKey(key).id), def = node && nodeType(node.type), mine = log.filter((e) => e.key === key).reverse(); let n = 0;
    if (state.child) { const child = await db.get('runs', state.child), r = child && (await undoRun(child, { ctx })); if (r) { undone += r.undone; kept.push(...r.kept); if (r.undone) keys.push(key); } continue; }   // 子流程改的東西記在它自己名下
    for (const e of mine) n += revert(e, kept);
    if (!mine.length && def && !def.container && def.level !== 'read' && state.status !== 'failed') n += await undoByNode(def, node, state, outs.get(key)?.out, kept, ctx);
    if (n || mine.length) keys.push(key); undone += n;
  }
  return { undone, kept: [...new Set(kept)], keys };
}
async function undoByNode(def, node, state, out, kept, ctx) {
  const output = out || state.output || {}, undoId = state.undoId || output.undoId || null, name = `「${node.name}」`; if (output.$draft) return 0;
  if (state.status === 'unknown') { kept.push(`${name}不確定有沒有送出去，請自己去看一下。`); return 0; }
  if (typeof def.undo === 'function') {
    try { const n = Number(await def.undo({ ...output, undoId }, ctx)) || 0; if (n) return n; } catch (e) { kept.push(`${name}沒有還原成功：${readError(e).message}`); return 0; }
  }
  if (undoId && store.canStep(undoId)) { store.undoStep(undoId); return 1; }
  if (def.perm === 'notification.send' || (!undoId && ['create', 'update'].includes(def.level) && !def.undo && !def.once)) return 0;
  kept.push(def.level === 'external' || def.level === 'share' ? `${name}已經送出去了，收不回來。` : `${name}改過的內容沒辦法自動還原。`); return 0;
}
