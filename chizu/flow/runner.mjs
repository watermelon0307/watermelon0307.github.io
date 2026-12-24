// 執行流程的入口：開始、排隊、確認、暫停、取消、接著跑、撤銷。每一次執行的細節在 engine/run.mjs。
// 同一條流程不會兩次疊在一起跑；同時在動的最多 flow.maxRuns 條（在等你、等時間的不算）。
import { signal, batch } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { newId } from '../core/id.mjs';
import { nowISO } from '../core/time.mjs';
import { announce } from '../core/remind.mjs';
import { titleOf } from '../core/registry.mjs';
import { normalize } from './model.mjs';
import { nodeType } from './registry.mjs';
import { Runner, undoRun, outputsOf, ended } from './engine/run.mjs';
import { andAfter } from './engine/graph.mjs';
import { emit, tell, hear } from './engine/bus.mjs';
import { saveRun, getRun, listRuns, runsSig } from './runs.mjs';
import { sampleData } from './triggers.mjs';
export { isGranted, END, ended } from './engine/run.mjs';

export const live = signal(new Map());                                              // 編號 → Signal<run>：正在跑的，加上這次打開之後跑完的；別的分頁在跑的也看得到
const mine = new Map(), queue = [], DEPTH = 6;
const put = (id, s) => { live.value = new Map(live.peek()).set(id, s); };
const stamp = () => { const s = nowISO(), ms = String(Date.now() % 1000).padStart(3, '0'); return s.replace(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)/, `$1.${ms}`); };   // 同一秒開始好幾次也排得出先後
const busy = () => [...mine.values()].filter((r) => r.going && ['running', 'retrying'].includes(r.run.peek().status) && !r.depth);

const flowOf = (t) => { const f = typeof t === 'string' ? store.peek(t) : t; if (!f || f.deletedAt) throw new Error('找不到這條流程，它可能已經刪掉了。'); return normalize(structuredClone(f)); };
/** 開始執行。mode：live 真的做、draft 只預覽、test 只試一步。回傳 { id, run, done, pause, resume, cancel } */
export function runFlow(target, { mode, source = 'manual', data = {}, only = null, outputs = null, real = false, depth = 0, scope = null } = {}) {
  const flow = flowOf(target), id = newId('run'), T = stamp(); mode ||= flow.executionMode === 'draft' ? 'draft' : 'live';
  const record = { id, flowId: store.has(flow.id) ? flow.id : null, name: titleOf(flow), version: flow.ver, mode, source, trigger: { type: flow.trigger.type, data: { ...sampleOnly(flow, mode, only), at: nowISO(), ...data } }, status: 'queued', startedAt: T, endedAt: null, ms: 0, cost: 0, nodes: Object.fromEntries(flow.nodes.map((n) => [n.id, { status: 'idle' }])), log: [], flow, error: null, resumeOf: null, ...(only ? { only } : {}), ...(outputs ? { outputs } : {}) };
  return launch(record, { depth, only, real, scope });
}
// 只看樣子、只試一步的時候，沒有真的觸發資料就用範例；真的執行時不能拿範例當真
const sampleOnly = (flow, mode, only) => (mode !== 'live' || only ? sampleData(flow.trigger) : Object.fromEntries(Object.keys(sampleData(flow.trigger)).map((k) => [k, null])));
function launch(record, { depth = 0, only = null, real = false, scope = null, before = 0 } = {}) {
  const r = new Runner(record, { sub, depth, only, onEnd: (x) => finish(r, x) }); r.before = before; r.real = real; r.onlyScope = scope; r.free = record.mode === 'test' && !record.flowId; r.onAsk = asked;
  mine.set(r.id, r); put(r.id, r.run); lock(r); const go = () => { r.going = true; r.start(); };
  if (only || depth || record.mode === 'draft') go(); else { queue.push({ r, go }); r.save(); pump(); }
  return { id: r.id, run: r.run, done: r.done, cancel: () => cancelRun(r.id), pause: () => pauseRun(r.id), resume: () => resumeRun(r.id) };
}
function pump() {
  const max = Math.max(1, settings.peek('flow.maxRuns', 3));
  for (let i = 0; i < queue.length && busy().length < max;) { const { r, go } = queue[i]; if (r.run.peek().status !== 'queued') { queue.splice(i, 1); continue; } if (r.run.peek().flowId && busy().some((b) => b.run.peek().flowId === r.run.peek().flowId)) { i++; continue; } queue.splice(i, 1); go(); }
}
setInterval(() => { if (queue.length) pump(); }, 1500)?.unref?.();                  // 前面的停下來等你時，後面的可以先走

function finish(r, x) {
  if (x.mode === 'live' && !r.only) {
    if (x.flowId && store.has(x.flowId)) store.update(x.flowId, { lastRun: { id: x.id, status: x.status, at: x.endedAt, ms: x.ms } }, { undo: false, keepTime: true });
    const flow = x.flow, bad = ['failed', 'timed_out', 'rolled_back'].includes(x.status);
    if (bad && !['manual', 'ai', 'retry', 'subflow'].includes(x.source)) announce({ key: 'flow-bad-' + x.id, title: `「${x.name}」沒有成功`, body: x.error?.message || '', icon: 'triangle-alert', open: '#/flow/doctor/' + x.id });
    if (bad && flow.errorFlowId && flow.errorFlowId !== x.flowId && r.depth < DEPTH && store.has(flow.errorFlowId)) { try { runFlow(flow.errorFlowId, { source: 'event', depth: r.depth + 1, data: { flowId: x.flowId, name: x.name, runId: x.id, status: x.status, error: x.error?.message || '' } }); } catch (e) { console.warn('錯誤處理的流程沒有開始', e); } }
    emit('flow.done', { flowId: x.flowId, name: x.name, status: ['completed', 'partial'].includes(x.status) ? 'completed' : x.status === 'cancelled' ? 'cancelled' : 'failed', runId: x.id, error: x.error?.message || '', at: x.endedAt }, { depth: r.depth });
  }
  r.unlock?.(); mine.delete(r.id); pump();
}
// 停下來等你的時候提醒一次；人已經在看那一頁就不用
function asked(run) { const here = typeof location !== 'undefined' && (location.hash.includes(run.id) || (run.flowId && location.hash.startsWith('#/flow/edit/' + run.flowId))); if (!here || document.hidden) announce({ key: 'flow-ask-' + run.id, title: `「${run.name}」等你確認`, body: '看過之後才會繼續', icon: 'shield-check', open: '#/flow/run/' + run.id }); }

/** 子流程：等它做完就回傳最後的結果 */
async function sub(flowId, data, { wait = true, depth, signal: sig } = {}) {
  if (depth > DEPTH) throw Object.assign(new Error('流程一層叫一層，已經超過六層，先停下來。'), { code: 'subflow' }); const r = runFlow(flowId, { source: 'subflow', data, depth }); if (!wait) return { id: r.id, status: 'running', output: null };
  const stop = () => r.cancel(); sig?.addEventListener('abort', stop, { once: true }); const x = await r.done; sig?.removeEventListener('abort', stop); const f = x.flow, used = new Set(f.nodes.flatMap((n) => n.dependsOn.map((d) => d.split(':')[0]))), last = f.nodes.filter((n) => !n.parent && !used.has(n.id) && x.nodes[n.id]?.status === 'done').map((n) => x.nodes[n.id].output?.[outputsOf(n)[0]?.id]).filter((v) => v !== undefined && v !== null);
  return { id: x.id, status: x.status, failed: !['completed', 'partial'].includes(x.status), error: x.error?.message, output: last.length > 1 ? last : last[0] ?? null };
}
/** 只試這一步：前面的結果用上次執行的，沒有就用範例。會改東西的步驟預設只預覽，real 才真的做 */
export async function testNode(target, nodeId, { data = {}, real = false } = {}) {
  const flow = flowOf(target), last = flow.id ? (await listRuns({ flowId: flow.id, limit: 5 })).find((r) => r.nodes && Object.values(r.nodes).some((n) => n.status === 'done')) : null, outputs = {};
  for (const n of flow.nodes) if (n.id !== nodeId) outputs[n.id] = (last?.nodes[n.id]?.status === 'done' && !last.nodes[n.id].cut && last.nodes[n.id].output) || Object.fromEntries(outputsOf(n).map((o) => [o.id, structuredClone(o.sample ?? null)]));
  const me = flow.nodes.find((n) => n.id === nodeId), loop = me?.parent && flow.nodes.find((n) => n.id === me.parent); let scope = null; if (loop?.type === 'logic.foreach') { const { resolve } = await import('./expr.mjs'); let l; try { l = resolve(loop.params.list, { trigger: { ...sampleData(flow.trigger), ...data }, vars: Object.fromEntries((flow.variables || []).map((v) => [v.name, v.value])), ...outputs, $main: Object.fromEntries(flow.nodes.map((n) => [n.id, outputsOf(n)[0]?.id])) }); } catch { /* 清單拿不到就用空的 */ } scope = { item: Array.isArray(l) ? l[0] ?? null : null, index: 0 }; }
  return runFlow(flow, { mode: 'test', only: nodeId, outputs, data: { ...(last?.trigger.type === flow.trigger.type ? last.trigger.data : {}), ...data }, real, scope }).done;
}

// ---------- 執行中的操作：不在這一頁跑的，請那一頁處理 ----------
const call = (id, cmd, ...args) => { const r = mine.get(id); if (r) return r[cmd](...args); tell({ t: 'cmd', id, cmd, args }); return true; };
hear((m) => {
  if (m.t === 'cmd') { const r = mine.get(m.id); if (r && ['answer', 'pause', 'resume', 'stop'].includes(m.cmd)) r[m.cmd](...m.args); }
  if (m.t === 'run' && !mine.has(m.run.id)) { const s = live.peek().get(m.run.id); if (s) s.value = m.run; else put(m.run.id, signal(m.run)); if (ended(m.run)) runsSig.value++; }
});
/** 回答「請我確認」：{ ok, value, note } */
export const approve = (id, key, answer) => call(id, 'answer', key, answer);
export const pauseRun = (id) => call(id, 'pause');
export function cancelRun(id) { const i = queue.findIndex((q) => q.r.id === id); if (i >= 0) { const [{ r }] = queue.splice(i, 1); r.set({ status: 'cancelled', endedAt: nowISO() }); r.save(true); r.finish(r.run.peek()); r.unlock?.(); mine.delete(id); return true; } return call(id, 'stop', 'cancelled'); }
/** 緊急停止：全部停下來，包括別的分頁在跑的 */
export function stopAll() { batch(() => { for (const [id, s] of live.peek()) if (!ended(s.peek())) cancelRun(id); }); }

/** 暫停中的就繼續；已經結束的，從失敗的地方（或指定的步驟）開一次新的，做完的不重做 */
export async function resumeRun(id, { from = 'failed', confirmUnknown = false, fresh = true } = {}) {
  if (mine.get(id)?.paused || (live.peek().get(id) && !ended(live.peek().get(id).peek()))) return call(id, 'resume');
  const old = await getRun(id); if (!old) throw new Error('這次的執行紀錄已經清掉了。'); if (confirmUnknown === 'done') for (const n of Object.values(old.nodes)) if (n.unknown || n.status === 'unknown') Object.assign(n, { status: 'done', unknown: undefined, error: undefined, output: n.output || {} }); const now = old.flowId && store.peek(old.flowId), flow = normalize(structuredClone(fresh && now && !now.deletedAt ? now : old.flow)), nodes = {}, known = new Set(flow.nodes.map((n) => n.id));
  const start = from === 'failed' ? Object.entries(old.nodes).filter(([, n]) => ['failed', 'running', 'retrying', 'waiting', 'approval', 'unknown'].includes(n.status) || n.cut).map(([k]) => k.split('.')[0].replace(/\[\d+\]$/, '')) : [from], redo = new Set(start.flatMap((k) => [...andAfter(flow, k)]));
  const shaky = Object.entries(old.nodes).filter(([, n]) => n.unknown || n.status === 'unknown'); if (shaky.length && !confirmUnknown) throw Object.assign(new Error(`「${shaky.map(([k]) => flow.nodes.find((n) => n.id === k.split('.').pop())?.name || k).join('、')}」已經送出去，但不確定有沒有成功。先看過對方那邊再決定。`), { code: 'unknown', keys: shaky.map(([k]) => k) });
  for (const [k, n] of Object.entries(old.nodes)) { const root = k.split('.')[0].replace(/\[\d+\]$/, ''), last = k.split('.').pop(); if (!known.has(last) || !known.has(root) || n.status !== 'done' || n.cut) continue; if (!redo.has(root) || (k !== root && from === 'failed')) nodes[k] = { ...n }; }
  for (const n of flow.nodes) nodes[n.id] ||= { status: 'idle' };
  return launch({ ...old, id: newId('run'), flow, nodes, version: flow.ver, status: 'queued', source: 'retry', startedAt: stamp(), endedAt: null, ms: 0, cost: 0, log: [{ at: nowISO(), level: 'info', node: null, text: '接著上次沒做完的地方執行，做好的不重做。' }], error: null, resumeOf: old.resumeOf || old.id });
}
/** 撤銷一次已經結束的執行 */
export async function rollback(id) {
  const old = await getRun(id); if (!old) throw new Error('這次的執行紀錄已經清掉了。'); const nodes = { ...old.nodes }, r = await undoRun(old, (k) => { nodes[k] = { ...nodes[k], undone: true }; });
  if (r.undone) { const next = { ...old, nodes, status: r.kept.length ? old.status : 'rolled_back', log: [...old.log, { at: nowISO(), level: 'info', node: null, text: `你撤銷了這次的變更，改回 ${r.undone} 處。` }] }; await saveRun(next); const s = live.peek().get(id); if (s) s.value = next; } return r;
}

// ---------- 關掉再打開 ----------
// 每次執行都拿著一把鎖，別的分頁才分得出「還在跑」和「那一頁已經關掉」
function lock(r) { if (!globalThis.navigator?.locks || r.run.peek().mode === 'test') return; navigator.locks.request('chizu-run-' + r.id, () => new Promise((ok) => { r.unlock = ok; })).catch(() => {}); }
const free = async (id) => { if (!globalThis.navigator?.locks) return true; const q = await navigator.locks.query(); return !q.held.some((l) => l.name === 'chizu-run-' + id); };
/** 上次關掉時還沒跑完的：在等你、等時間、排隊的接著來；做到一半的說清楚，不自己重做 */
export async function revive() {
  const list = await listRuns({ status: ['queued', 'running', 'waiting', 'approval', 'paused', 'retrying'], days: 40, limit: 200 });
  for (const old of list) {
    if (mine.has(old.id) || !(await free(old.id))) continue; const cut = Object.entries(old.nodes).filter(([, n]) => n.status === 'running' || n.status === 'retrying').filter(([k]) => !['logic.foreach', 'logic.loop', 'logic.wait', 'logic.subflow'].includes(old.flow.nodes.find((n) => n.id === k.split('.').pop())?.type)), sent = cut.filter(([k, n]) => n.sending || nodeType(old.flow.nodes.find((x) => x.id === k.split('.').pop())?.type)?.once === true);
    const nodes = Object.fromEntries(Object.entries(old.nodes).map(([k, n]) => [k, n.status === 'waiting' || n.status === 'approval' ? { status: 'idle', until: n.until } : n.status === 'running' || n.status === 'retrying' ? { status: 'idle' } : n]));
    if (cut.length && old.mode !== 'draft') { for (const [k, n] of cut) nodes[k] = { ...n, status: 'failed', passed: null, unknown: sent.some(([x]) => x === k) || undefined, error: { message: sent.some(([x]) => x === k) ? '送到一半時芝芝被關掉了，不確定有沒有送出去。' : '做到一半時芝芝被關掉了。', code: 'closed' } }; await saveRun({ ...old, nodes, status: 'failed', endedAt: nowISO(), error: { node: cut[0][0], ...nodes[cut[0][0]].error } }); continue; }
    if (old.mode !== 'live') { await saveRun({ ...old, nodes, status: 'cancelled', endedAt: nowISO() }); continue; }
    launch({ ...old, nodes, status: 'queued' }, { before: old.ms || 0 });
  }
}
