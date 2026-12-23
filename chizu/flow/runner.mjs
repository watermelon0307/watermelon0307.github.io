// 執行引擎（第一版：依順序與分支執行、等你確認、取消；續跑與撤銷陸續補上）。
import { signal } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { newId } from '../core/id.mjs';
import { nowISO, today, hm, localTz } from '../core/time.mjs';
import { runTool } from '../core/registry.mjs';
import { normalize, parseDep, permOf } from './model.mjs';
import { nodeType, realPort } from './registry.mjs';
import { resolveParams } from './expr.mjs';
import { saveRun, getRun } from './runs.mjs';
import { sampleData } from './triggers.mjs';

export const live = signal(new Map());
const doors = new Map(), ctls = new Map();
const END = ['completed', 'partial', 'failed', 'cancelled', 'timed_out', 'rolled_back'];

export function runFlow(target, { mode = 'live', source = 'manual', data = {}, only = null, outputs = {} } = {}) {
  const flow = normalize(typeof target === 'string' ? store.peek(target) || (() => { throw new Error('找不到這條流程。'); })() : target), id = newId('run'), ctl = new AbortController();
  const run = signal({ id, flowId: flow.id || null, name: flow.title, version: flow.version, mode, source, trigger: { type: flow.trigger.type, data }, status: 'running', startedAt: nowISO(), endedAt: null, ms: 0, cost: 0, nodes: Object.fromEntries(flow.nodes.map((n) => [n.id, { status: 'idle' }])), log: [], flow, error: null, resumeOf: null });
  ctls.set(id, ctl); live.value = new Map(live.peek()).set(id, run);
  const set = (patch) => { run.value = { ...run.peek(), ...patch }; saveRun(run.peek()).catch(() => {}); }, step = (key, patch) => set({ nodes: { ...run.peek().nodes, [key]: { ...run.peek().nodes[key], ...patch } } }), log = (text, level = 'info', node = null) => set({ log: [...run.peek().log, { at: nowISO(), level, node, text }] });
  const main = {}, scope = { trigger: { ...sampleData(flow.trigger), ...data }, vars: Object.fromEntries(flow.variables.map((v) => [v.name, v.value])), user: { preferred_language: 'zh-TW', notification_channel: 'app', quiet_hours: '', max_execution_cost: flow.limits.maxCostRainbowCoins }, current_date: today(), current_time: hm(), user_timezone: flow.timezone || localTz(), workspace_id: 'main', execution_id: id, $main: main };
  for (const n of flow.nodes) { const d = nodeType(n.type), outs = typeof d?.outputs === 'function' ? d.outputs(n.params) : d?.outputs || []; if (outs[0]) main[n.id] = outs[0].id; scope[n.id] = outputs[n.id] ?? null; }
  const exec = async (n) => {
    const def = nodeType(n.type), key = n.id, t0 = performance.now(); if (!def) throw new Error(`這個步驟（${n.type}）需要的功能沒有安裝或被關掉了`);
    const lack = permOf(n).filter((p) => !flow.granted.includes(p)); if (lack.length && mode === 'live' && !only) throw Object.assign(new Error('這一步需要你先允許權限：' + lack.join('、')), { code: 'permission' });
    const params = resolveParams(n.params, def.fields, scope); step(key, { status: 'running', startedAt: nowISO(), input: params });
    const ctx = { params, node: n, flow, run: run.peek(), item: null, index: null, signal: ctl.signal, mode, scope, log: (t, l) => log(t, l, key), progress: (p) => step(key, { progress: p }), tool: (name, args) => runTool(name, args, { source: 'flow', signal: ctl.signal, confirm: async () => true }), complete: async (o) => (await import('../ai/agent.mjs')).complete({ signal: ctl.signal, ...o }), wait: ({ until }) => new Promise((ok) => { step(key, { status: 'waiting', until }); setTimeout(() => { step(key, { status: 'running' }); ok({ at: nowISO() }); }, Math.max(0, Date.parse(until) - Date.now())); }), approve: (ask) => new Promise((ok) => { doors.set(id + key, ok); step(key, { status: 'approval', ask }); set({ status: 'approval' }); }).then((r) => { step(key, { status: 'running' }); set({ status: 'running' }); return r; }), connection: () => null, sub: async (flowId, d) => (await runFlow(flowId, { source: 'subflow', data: d }).done) };
    const draft = mode === 'draft' && def.level !== 'read', out = draft ? { $draft: true, preview: await def.preview?.(ctx) } : (await def.run(ctx)) || {}, { $port, $undo, ...output } = out;
    scope[key] = output; step(key, { status: 'done', output, port: realPort(n, $port || 'out'), ms: Math.round(performance.now() - t0), undoId: $undo || null });
  };
  const done = (async () => {
    const left = new Set(flow.nodes.filter((n) => !n.parent && (!only || n.id === only)).map((n) => n.id)), t0 = performance.now(); let status = 'completed', error = null;
    while (left.size && !ctl.signal.aborted) {
      const ready = flow.nodes.filter((n) => left.has(n.id) && (only || n.dependsOn.every((d) => !left.has(parseDep(d).id)))); if (!ready.length) break;
      await Promise.all(ready.slice(0, flow.limits.maxParallelNodes).map(async (n) => {
        left.delete(n.id); const st = run.peek().nodes, passes = n.dependsOn.map(parseDep).map(({ id: from, port }) => st[from]?.status === 'done' && realPort(flow.nodes.find((x) => x.id === from), port) === st[from].port);
        if (n.off || (!only && passes.length && !(n.type === 'logic.merge' ? passes.some(Boolean) : passes.every(Boolean)))) return void step(n.id, { status: 'skipped' });
        try { await exec(n); } catch (e) { error ||= { node: n.id, message: e.message, code: e.code || 'error' }; step(n.id, { status: 'failed', error: { message: e.message, code: e.code, status: e.status } }); log(e.message, 'error', n.id); left.clear(); status = 'failed'; }
      }));
    }
    if (ctl.signal.aborted) status = 'cancelled';
    set({ status, error, endedAt: nowISO(), ms: Math.round(performance.now() - t0) }); if (flow.id && store.has(flow.id) && !only) store.update(flow.id, { lastRun: { id, status, at: nowISO(), ms: run.peek().ms } }, { undo: false, keepTime: true });
    await saveRun(run.peek()); return run.peek();
  })();
  const cancel = () => { ctl.abort(); for (const [k, ok] of doors) if (k.startsWith(id)) { doors.delete(k); ok({ ok: false }); } };
  return { id, run, done, cancel, pause: () => pauseRun(id), resume: () => resumeRun(id) };
}
export const testNode = (flow, nodeId, { data } = {}) => runFlow(flow, { mode: 'test', only: nodeId, data }).done;
export function approve(runId, key, answer) { const k = runId + key, ok = doors.get(k); if (!ok) return false; doors.delete(k); ok(answer); return true; }
export function cancelRun(id) { ctls.get(id)?.abort(); for (const [k, ok] of doors) if (k.startsWith(id)) { doors.delete(k); ok({ ok: false }); } }
export function pauseRun() { return false; }
export async function resumeRun(id) { const r = await getRun(id); return r ? runFlow(r.flow, { mode: r.mode, source: 'retry', data: r.trigger.data }) : null; }
export async function rollback(runId) { const r = await getRun(runId); let n = 0; for (const x of Object.values(r?.nodes || {}).reverse()) if (x.undoId && store.undoStep(x.undoId)) n++; return { undone: n, kept: [] }; }
export function stopAll() { for (const [id, s] of live.peek()) if (!END.includes(s.peek().status)) cancelRun(id); }
