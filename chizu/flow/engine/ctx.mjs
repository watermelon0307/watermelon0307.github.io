// 交給節點 run(ctx) 的東西。寫節點的人看這裡就夠了：
//
// params            欄位的值，變數都換好了（條件、程式碼、公式保持原樣）
// node, flow, run   這一步、這條流程（唯讀，含允許過的權限 granted）、目前的執行紀錄（唯讀）
// item, index       在迴圈裡：這一筆、第幾輪（0 起算）；不在迴圈裡是 null
// signal            停止、逾時的訊號。fetch、模型呼叫、長時間的計算都要接上它
// mode              'live' 真的做｜'draft' 只看預覽｜'test' 在編輯器試跑一步
// scope             全部變數（節點代號 → 輸出，另有 trigger vars item user current_date …）
// log(text, level)  寫進執行紀錄；level：info warn error
// progress(0–1)     進度
// wait({ until, event, minutes })             → { at, data, timedOut }　等的時候不占位子、不算時間，重新整理後會接著等
// approve({ title, show, value, fields, allowEdit, until | timeoutMinutes, onTimeout }) → { ok, value, note, timedOut }
// tool(name, args)  用芝芝的工具，回傳和 runTool 一樣；重新整理後重跑這一步時，已經做過的不會再做一次
// complete(opts)    同 ai/agent.mjs 的 complete；會看費用上限、記下花掉的虹幣
// spend(coins)      自己直接呼叫模型時，用這個回報花費；left() 是這一步最多還能花多少
// connection(id)    連線（connect/connections.mjs 的 handle）
// sub(flowId, data, { wait })                 → 另一條流程的執行紀錄（wait:false 只負責開始）
//
// 回傳值：一般的輸出，另外可以帶 $port（走哪個出口）、$undo（復原編號）、$cost（花了多少虹幣）、$stop（整條到此為止）
import { runTool } from '../../core/registry.mjs';
import { nowISO, addMinutes } from '../../core/time.mjs';
import { FlowError } from './errors.mjs';
import { sleepUntil, orStop } from './clock.mjs';
import { brief, plain } from './brief.mjs';
import { roomLeft, budgetError, passEmergency } from './gate.mjs';
import { markOrigin } from './origin.mjs';

const MONTH = 30 * 1440;
export function makeCtx(run, box, node, params, scope) {
  const frame = box.layer?.frame || null, trial = run.mode !== 'live' && !run.real;
  return {
    params, node, flow: run.flow, run: run.now, item: frame?.item ?? null, index: frame ? frame.index : null, signal: box.signal, mode: run.real ? 'live' : run.mode, scope,
    log: (text, level = 'info') => run.log(text, level, box.key),
    progress: (p) => { const v = Math.min(1, Math.max(0, Number(p) || 0)); if (Math.abs(v - (run.stateOf(box.key)?.progress || 0)) >= 0.01) run.patch(box.key, { progress: v }); },
    wait: (o) => run.waitFor(box, o || {}),
    approve: (ask) => (trial && !ask.fields?.length ? Promise.resolve({ ok: true, value: ask.value ?? ask.show, note: '', auto: true }) : run.ask(box, ask, 'own')),
    tool: (name, args) => useTool(run, box, name, args || {}),
    complete: (o) => useModel(run, box, o || {}),
    spend: (coins) => run.spend(coins, box), left: () => Math.max(0, roomLeft(run).room),
    connection: (id) => connectionOf(id),
    sub: (flowId, data, o = {}) => run.runSub(box, flowId, data || {}, o)
  };
}

// ---------- 芝芝的工具 ----------
async function useTool(run, box, name, args) {
  const same = JSON.stringify([name, plain(args)]), memo = run.memoOf(box, 'tool'), old = memo.get(); if (old?.same === same) return old.result;
  if (name.startsWith('mcp')) passEmergency(); if (box.signal.aborted) throw box.signal.reason;
  box.acts = (box.acts || 0) + 1; run.patch(box.key, { acts: box.acts });
  const r = await orStop(runTool(name, args, { source: 'flow', who: run.flow.title, signal: box.signal, confirm: (info) => mayUse(run, box, info) }), box.signal);
  if (r.undoId) box.ids.push(r.undoId); markOrigin([r.undoId, ...(r.ids || [])], run.chain);
  await memo.set({ same, result: brief({ ok: true, undoId: r.undoId, message: r.message, data: r.data, ids: r.ids, open: r.open }) }); return r;
}
/** 工具要確認時：流程已經允許、而且不是「每次都要問」的就直接做；其他的停下來給你看 */
async function mayUse(run, box, { tool, args, preview }) {
  const granted = [...(run.flow.granted || []), ...run.allow], covered = box.node.type === `tool.${tool.name}` || granted.includes(`tool.${tool.name}`) || (tool.mcp && granted.some((p) => p === 'mcp.call' || p === `mcp.call:${tool.mcp.sid}/${tool.mcp.name}`));
  const many = (tool.bulk?.(args) || 1) > 5 && ['delete', 'share', 'external'].includes(tool.perm); if (covered && !tool.always && !many) return true;
  const text = typeof preview === 'string' ? preview : preview ? JSON.stringify(preview, null, 2) : Object.entries(args || {}).map(([k, v]) => `- ${tool.params?.[k]?.label || k}：${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n');
  return (await run.ask(box, { title: `要使用「${tool.title}」，可以嗎`, show: text || tool.desc || tool.title, kind: 'tool', allowEdit: false, value: null }, 'tool')).ok;
}

// ---------- 模型 ----------
async function useModel(run, box, o) {
  const official = await isOfficial(o); if (official && roomLeft(run).room <= 0) throw budgetError(run);
  const { complete } = await import('../../ai/agent.mjs');
  return complete({ ...o, signal: box.signal, onUse: (u) => { run.spend(u?.coins, box); o.onUse?.(u); } });
}
async function isOfficial(o) { if (o.provider) return o.provider.type === 'warmth'; const { pickProvider } = await import('../../ai/agent.mjs'); return pickProvider(o.use || 'write')?.type === 'warmth'; }

async function connectionOf(id) {
  if (!id) throw new FlowError('還沒選要用哪個連線。', 'setup'); const { connection, handle } = await import('../../connect/connections.mjs'), c = connection(id);
  if (!c) throw new FlowError('這一步要用的連線不見了，可能已經刪掉。', 'missing', { connection: id }); return handle(c);
}

// ---------- 等時間、等事件 ----------
/** 期限第一次就記下來，重新整理後照原本的時間繼續等，不會重新開始算 */
export async function waitFor(run, box, { until, event, minutes }) {
  const memo = run.memoOf(box, 'wait'), old = memo.get(); if (old?.result) return old.result;
  const deadline = old?.until || until || addMinutes(nowISO(), Math.min(MONTH, Number(minutes) > 0 ? Number(minutes) : event ? MONTH : 0)); await memo.set({ until: deadline });
  const result = await run.park(box, { status: 'waiting', until: deadline, why: event ? 'event' : 'time' }, async () => {
    const timer = sleepUntil(Date.parse(deadline), box.signal).then(() => ({ at: nowISO(), data: null, timedOut: !!event })); if (!event) return timer;
    const { listenOnce } = await import('./listen.mjs'), stop = new AbortController();
    try { return await Promise.race([timer, listenOnce(event, run.flow, stop.signal).then((data) => ({ at: nowISO(), data, timedOut: false }))]); } finally { stop.abort(); timer.catch(() => {}); }
  });
  await memo.set({ until: deadline, result: { ...result, data: plain(result.data) } }); return result;
}
