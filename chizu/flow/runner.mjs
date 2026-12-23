// 執行引擎的介面：開始、停止、暫停、確認、接著跑、撤銷。真正在跑的在 engine/run.mjs。
// 每一次執行都記在 IndexedDB：重新整理、當機、換一個分頁都接得回來（engine/launch.mjs）。
import { effect } from '../core/lib.mjs';
import { db } from '../core/db.mjs';
import { store } from '../core/store.mjs';
import { nowISO } from '../core/time.mjs';
import { normalize } from './model.mjs';
import { nodeType } from './registry.mjs';
import { sampleData } from './triggers.mjs';
import { FlowRun, isEnded } from './engine/run.mjs';
import { FlowError, stopError } from './engine/errors.mjs';
import { andAfter, parseKey } from './engine/graph.mjs';
import { copyOuts, copyUndo, readOuts, readUndo } from './engine/keep.mjs';
import { isOnce } from './engine/gate.mjs';
import { undoRun } from './engine/undo.mjs';
import { brief } from './engine/brief.mjs';
import { touched } from './runs.mjs';
import { live, runs, launch, handleOf, order, seatFor, stopEverywhere, onChange, onEnd } from './engine/launch.mjs';
import { afterRun, noticeAsk } from './engine/notice.mjs';
export { onScreen } from './engine/notice.mjs';

export { live };
onChange.add(touched); onChange.add(noticeAsk); onEnd.add(afterRun);
const BY_HAND = new Set(['manual', 'ai', 'retry']);
function flowOf(target) {
  if (typeof target !== 'string') return normalize(target);
  const o = store.peek(target); if (!o || o.kind !== 'flow' || o.deletedAt) throw new FlowError('找不到這條流程，可能已經刪掉了。', 'notfound'); return normalize(o);
}

/**
 * 開始執行 → { id, run（訊號，隨時是最新的紀錄）, done（跑完的紀錄）, cancel(), pause(), resume() }
 * mode：'live' 真的做｜'draft' 只預覽，不動到資料。source：'manual' | 'schedule' | 'event' | 'ai' | 'retry' | 'subflow'
 * data：觸發器給的資料（{{trigger.…}}）。from：從這一步開始，前面用上一次的結果。chain：是哪些流程觸發的（防止自己觸發自己）
 */
export function runFlow(target, { mode = 'live', source = 'manual', data, from = null, chain = [], due = null, forError = false } = {}) {
  const flow = flowOf(target), given = data ?? null, line = [...chain, ...(flow.id && !chain.includes(flow.id) ? [flow.id] : [])];
  const run = new FlowRun(flow, { mode, source, data: given || { at: nowISO() }, chain: line, due, forError, seat: seatFor(BY_HAND.has(source)) });
  const ready = (async () => { if (!given && BY_HAND.has(source)) await standIn(run); if (from) await startFrom(run, from); })();
  return launch(run, { before: ready });
}
/** 手動執行「筆記更新時」這類流程：沒有真正的觸發，就用最近的那一個；真的沒有時，只有預覽才用範例 */
async function standIn(run) {
  const { recentData } = await import('./engine/listen.mjs'), real = await recentData(run.flow.trigger);
  if (real) { Object.assign(run.data, real.data); run.log(`這次是手動執行，用${real.name}代替觸發的內容`); } else if (run.mode !== 'live') Object.assign(run.data, sampleData(run.flow.trigger), { at: nowISO() });
  run.set({ trigger: { type: run.flow.trigger.type, data: brief(run.data) } });
}
async function startFrom(run, from) {
  if (!run.flow.nodes.some((n) => n.id === from)) throw new FlowError('找不到要從哪一步開始，它可能已經刪掉了。', 'notfound');
  const last = await lastOuts(run.flow), redo = andAfter(run.flow, from); if (!last) throw new FlowError('還沒有之前的結果可以接，請先整條執行一次。', 'missing');
  const states = Object.fromEntries(Object.entries(last.record.nodes).filter(([k]) => !redo.has(parseKey(k).id) && !(parseKey(k).path.length && redo.has(parseKey(k).path[0].id))));
  await copyOuts(last.record.id, run.id, (k) => k !== '$trigger' && !redo.has(parseKey(k.replace(/#list$|\[\d+\]$/, '')).id)); run.restore({ record: { ...run.now, nodes: {} }, outs: await readOuts(run.id), states });
}
async function lastOuts(flow) {
  if (!flow.id) return null; const [record] = await db.runs({ limit: 1, keep: (r) => r.flowId === flow.id && r.mode === 'live' && ['completed', 'partial'].includes(r.status) });
  return record ? { record, outs: await readOuts(record.id) } : null;
}

/**
 * 只試跑一步 → 跑完的紀錄。前面的步驟用最近一次的結果，沒有就用範例。
 * 讀資料、模型會真的執行；會改資料或對外送出的只給預覽，real:true 才真的做。
 */
export async function testNode(target, nodeId, { data, real = false } = {}) {
  const flow = flowOf(target), node = flow.nodes.find((n) => n.id === nodeId); if (!node) throw new FlowError('找不到這一步。', 'notfound');
  const last = await lastOuts(flow), { recentData } = await import('./engine/listen.mjs'), near = data ? null : await recentData(flow.trigger).catch(() => null);
  const run = new FlowRun(flow, { mode: 'test', only: nodeId, real, data: { ...sampleData(flow.trigger), ...near?.data, ...data } }), used = [];
  for (const n of flow.nodes) if (n.id !== nodeId) { const keep = last?.outs.get(n.id) || last?.outs.get(lastRound(last, n.id)); run.outs.set(n.id, n.sample ?? keep?.out ?? last?.record.nodes[n.id]?.output ?? samplesOf(n)); if (!keep) used.push(n.name); }
  run.frames = await framesOf(run, flow, node); return launch(run, { queue: false }).done;
}
const lastRound = (last, id) => [...last.outs.keys()].filter((k) => k.endsWith('.' + id)).at(-1);
const samplesOf = (n) => { const d = nodeType(n.type), outs = typeof d?.outputs === 'function' ? d.outputs(n.params || {}) : d?.outputs || []; return Object.fromEntries(outs.map((o) => [o.id, structuredClone(o.sample ?? null)])); };
/** 要試的那一步在迴圈裡：拿清單的第一筆來試 */
async function framesOf(run, flow, node) {
  const path = []; for (let p = node.parent; p; p = flow.nodes.find((n) => n.id === p)?.parent) path.unshift(flow.nodes.find((n) => n.id === p)); const { loopItems } = await import('./nodes/logic.mjs'), frames = [];
  for (const loop of path) { let item = null, count = 1; if (loop.type !== 'logic.loop') { const box = { node: loop, def: nodeType(loop.type), layer: { up: null, parent: null, prefix: '', frame: null } }; try { const list = loopItems(run.fill(box).params); item = list[0] ?? null; count = list.length; } catch { /* 清單還沒設定好，這一筆就是空的 */ } } frames.push({ id: loop.id, frame: { item, index: 0, count } }); }
  return frames;
}

// ---------- 對正在跑的下指令 ----------
const stateNow = (id, key) => live.peek().get(id)?.peek().nodes[key]?.status;
/** 回覆等你確認的步驟：{ ok, value, note }。已經不在等了回 false */
export function approve(runId, key, answer = {}) {
  const here = runs.get(runId); if (here) return here.stateOf(key)?.status === 'approval' ? here.answer(key, { ok: !!answer.ok, value: answer.value, note: answer.note || '' }) : false;
  if (live.peek().has(runId) && stateNow(runId, key) !== 'approval') return false;
  order(runId, 'approve', [key, { ok: !!answer.ok, value: answer.value, note: answer.note || '' }]).catch((e) => console.error(e)); return true;
}
const send = (id, name) => { const here = runs.get(id); if (here) return name === 'cancel' ? here.stop('cancelled', stopError('你停止了這次執行。')) : here[name](); const r = live.peek().get(id)?.peek(); if (r && isEnded(r)) return false; order(id, name).catch((e) => console.error(e)); return true; };
export const cancelRun = (id) => send(id, 'cancel');
/** 正在做的那一步做完才會停；已經結束或本來就暫停的回 false */
export const pauseRun = (id) => send(id, 'pause');
/** 緊急停止：全部分頁正在跑的都停。回傳這一頁停了幾個 */
export const stopAll = () => stopEverywhere();

// ---------- 接著跑 ----------
/**
 * 接著跑 → { id, run, done }，找不到紀錄回 null。
 * - 暫停中的：繼續。不確定有沒有送出去的：confirmUnknown true＝已經送出，接著做；false＝沒有，重送一次。
 * - 已經結束的：開一次新的執行，前面做完的不重做；from 是 'failed'（預設）或某一步的代號。
 */
export async function resumeRun(id, { from = 'failed', confirmUnknown } = {}) {
  const now = runs.get(id)?.now || (await db.get('runs', id)); if (!now) return null;
  if (!isEnded(now)) { await (confirmUnknown === undefined ? order(id, 'resume') : order(id, 'sure', [!!confirmUnknown])); return attach(id, now); }
  const flow = store.peek(now.flowId) && !store.peek(now.flowId).deletedAt ? flowOf(now.flowId) : normalize(now.flow), outs = await readOuts(id), states = keepDone(flow, now, from);
  const run = new FlowRun(flow, { mode: now.mode, source: 'retry', data: outs.get('$trigger')?.out || now.trigger?.data || {}, resumeOf: now.resumeOf || id, seat: seatFor(true) }); run.sure = confirmUnknown;
  const kept = new Set(Object.keys(states).filter((k) => states[k].status === 'done')), partly = new Set(flow.nodes.filter((n) => nodeType(n.type)?.container && !kept.has(n.id)).map((n) => n.id));
  const ready = (async () => {
    await copyOuts(id, run.id, (k) => kept.has(k) || (from === 'failed' && partly.has(parseKey(k.replace(/#list$|\[\d+\]$/, '')).id) && k !== '$trigger')); await copyUndo(id, run.id);
    run.restore({ record: { ...run.now, nodes: {} }, outs: await readOuts(run.id), states }); run.log(`接著上次的執行，前面做完的 ${kept.size} 步不重做`);
    const skipped = Object.entries(states).filter(([, s]) => s.already).map(([k]) => flow.nodes.find((n) => n.id === parseKey(k).id)?.name); if (skipped.length) run.log(`「${skipped.join('」「')}」上次已經送出去了，這次不再送`, 'warn');
  })();
  return launch(run, { before: ready });
}
/** 哪些步驟的結果可以留著。會送出去的做過就不再做，就算它前面的步驟要重來 */
function keepDone(flow, record, from) {
  const out = {}, node = (k) => flow.nodes.find((n) => n.id === parseKey(k).id), all = Object.entries(record.nodes).filter(([k]) => node(k)), redo = new Set();
  const start = from === 'failed' ? all.filter(([k, s]) => s.undone || (!parseKey(k).path.length && (s.status === 'failed' || s.status === 'unknown') && !nodeType(node(k).type)?.container)).map(([k]) => parseKey(k).id) : [from];   // 已經還原掉的也要重做
  if (from !== 'failed' && !flow.nodes.some((n) => n.id === from)) throw new FlowError('找不到要從哪一步開始，它可能已經刪掉了。', 'notfound');
  for (const id of start) for (const x of andAfter(flow, id)) redo.add(x);
  for (const [k, s] of all) {
    const n = node(k), again = redo.has(n.id) || parseKey(k).path.some((p) => redo.has(p.id));
    if (s.status === 'done' && (!again || (isOnce(nodeType(n.type), s.input || n.params) && n.id !== from))) out[k] = again ? { ...s, already: true } : s; else if (s.status === 'failed' && s.error?.unsure) out[k] = s;
  }
  return out;
}
/** 別頁在跑的也給得出同樣的把手 */
function attach(id, now) {
  const here = runs.get(id); if (here) return handleOf(here); const run = live.peek().get(id); if (!run) return { id, run: { peek: () => now, get value() { return now; } }, done: Promise.resolve(now) };
  return { id, run, done: new Promise((ok) => { const off = effect(() => { const r = run.value; if (isEnded(r)) { ok(r); queueMicrotask(() => off()); } }); }), cancel: () => cancelRun(id), pause: () => pauseRun(id), resume: () => resumeRun(id) };
}

// ---------- 撤銷 ----------
/** 把這次執行改過、可以還原的改回去 → { undone, kept:[說明] }。kept：已經送出去收不回來的、你後來自己改過所以沒動的 */
export async function rollback(runId) {
  const here = runs.get(runId); if (here) throw new FlowError('這次執行還沒結束，先停止再撤銷。', 'conflict'); const record = await db.get('runs', runId); if (!record) throw new FlowError('找不到這次執行的紀錄，可能超過保留天數清掉了。', 'notfound');
  if (record.mode !== 'live') return { undone: 0, kept: [] }; const { undone, kept, keys } = await undoRun(record);
  const nodes = { ...record.nodes }; for (const k of keys) nodes[k] = { ...nodes[k], undone: true };
  const text = undone ? `撤銷了 ${undone} 個變更${kept.length ? `，有 ${kept.length} 個沒有動` : ''}` : '沒有可以撤銷的變更', next = { ...record, nodes, ...(undone ? { status: 'rolled_back' } : {}), log: [...record.log, { at: nowISO(), level: kept.length ? 'warn' : 'info', node: null, text }, ...kept.map((t) => ({ at: nowISO(), level: 'warn', node: null, text: t }))] };
  await db.write('runs', [next]); const seen = live.peek().get(runId); if (seen) seen.value = next; touched(next); return { undone, kept };
}
/** 這次執行有沒有東西可以撤銷（畫面用來決定要不要放按鈕） */
export const canRollback = async (runId) => (await readUndo(runId)).length > 0;
