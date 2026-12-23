// 迴圈：裡面的步驟一輪一輪跑。每一輪做完就存那一輪的結果，重新整理後從還沒做的那一輪接著跑。
//   logic.foreach  清單裡每一筆各跑一次，可以同時跑好幾筆
//   logic.loop     重複做，直到條件成立；一定有次數與時間的上限
import { fmtDuration } from '../../core/time.mjs';
import { testConditions, describeConditions } from '../expr.mjs';
import { lastNodes } from './graph.mjs';
import { stopError } from './errors.mjs';
import { sleepUntil } from './clock.mjs';
import { brief } from './brief.mjs';
import { childLayer } from './run.mjs';

const DETAIL = 20, DAY = 86400;                                                    // 前 20 輪留完整的紀錄，後面只留狀態，不然紀錄會大到存不動
const clamp = (v, def, low, high) => Math.min(high, Math.max(low, Number.isFinite(Number(v)) && v !== '' && v !== null ? Math.floor(Number(v)) : def));
const bodyOf = (run, box) => run.flow.nodes.filter((n) => n.parent === box.node.id && !n.off);

export async function runContainer(run, box) {
  const { conditions, ...outside } = box.node.params || {}, { params } = run.fill(box, { ...box.node, params: outside });   // 「重複直到」的條件看的是裡面的結果，每一輪做完才算得出來
  const hub = childLayer(box.layer, undefined, box.layer.prefix, null);                // 其中一輪失敗時，其他同時在跑的輪也要停
  return box.node.type === 'logic.loop' ? repeat(run, box, hub, params) : each(run, box, hub, params);
}

async function each(run, box, hub, params) {
  const { key, node } = box, { loopItems } = await import('../nodes/logic.mjs'), saved = run.kept?.get(`${key}#list`), all = saved && !saved.hidden ? saved.out : loopItems(params);
  const items = run.mode === 'live' ? all : all.slice(0, 3), total = items.length, wide = clamp(params.parallel, 1, 1, 5), results = []; let next = 0, done = 0;
  run.setStep(box, { status: 'running', startedAt: box.startedAt, input: brief({ ...params, list: all }), progress: 0 });
  if (items.length < all.length) run.log(`試跑只做前 ${total} 筆（共 ${all.length} 筆）`, 'info', key);
  if (!bodyOf(run, box).length) return { results: all, count: all.length };
  await run.keepOut(`${key}#list`, all);
  const worker = async () => {
    while (next < total && !hub.stopped && !run.halt) {
      const i = next++; try { results[i] = (await round(run, box, hub, i, { item: items[i], index: i, count: total })).value; } catch (e) { if (!hub.failed) run.failLayer(hub, e); return; }
      run.patch(key, { progress: ++done / total });
    }
  };
  await Promise.all(Array.from({ length: Math.min(wide, total) }, worker)); ended(run, hub);
  return { results: results.filter((x) => x !== null && x !== undefined), count: total };
}

async function repeat(run, box, hub, params) {
  const { key, node } = box, conditions = node.params?.conditions, has = !!conditions?.rules?.length, max = run.mode === 'live' ? clamp(params.max, 5, 1, 100) : Math.min(2, clamp(params.max, 5, 1, 100)), gap = clamp(params.waitSeconds, 0, 0, 3600), limit = Number(node.timeoutSeconds) || DAY, since = Date.parse(run.stateOf(key)?.startedAt || box.startedAt);
  let last = null, count = 0, met = false; run.setStep(box, { status: 'running', startedAt: new Date(since).toISOString(), input: brief(params), progress: 0 });
  if (!bodyOf(run, box).length) return { count: 0, last: null, met: false };
  while (count < max && !met) {
    if (Date.now() - since > limit * 1000) { run.log(`重複了 ${fmtDuration(limit / 60)}，到了時間上限，先往下走`, 'warn', key); break; }
    if (count && gap) await rest(run, box, gap);
    const i = count, r = await round(run, box, hub, i, { item: null, index: i, count: i + 1, last }, has && ((scope) => testConditions(conditions, scope))).catch((e) => { run.failLayer(hub, e); throw e; });
    ended(run, hub); last = r.value; met = !!r.stop; count++; run.patch(key, { progress: count / max });
  }
  if (has) run.log(met ? `第 ${count} 次之後，${describeConditions(conditions, run.flow)}，停止重複` : `做了 ${count} 次，條件還沒成立，先往下走`, met ? 'info' : 'warn', key);
  return { count, last, met };
}
/** 每一輪之間休息：迴圈自己不占位子，只改狀態 */
async function rest(run, box, seconds) {
  const at = Date.now() + seconds * 1000; run.setStep(box, { status: 'waiting', until: new Date(at).toISOString(), why: 'gap' });
  await sleepUntil(at, box.signal); run.setStep(box, { status: 'running', until: undefined, why: undefined });
}
const ended = (run, hub) => { if (hub.failed) throw hub.failed; if (run.halt) throw stopError(); };

/** 跑一輪 → { value, stop }。check 是「重複直到」的條件，要趁這一輪的結果還在時看 */
async function round(run, box, hub, index, frame, check) {
  const place = `${box.key}[${index}]`, prefix = `${place}.`, old = run.kept?.get(place); if (old && !old.hidden) return old.out;
  const layer = childLayer(hub, box.node.id, prefix, frame); await run.layer(layer); if (run.halt) throw stopError();
  const value = resultOf(run, box.node, prefix), stop = check ? !!check({ ...run.scopeOf(layer), [box.node.id]: { ...frame, last: value } }) : false;
  await run.keepOut(place, { value, stop }); run.forget(prefix); if (index >= DETAIL) thin(run, prefix);
  return { value, stop };
}
/** 這一輪的結果：最後一步的輸出；最後有好幾步時，用步驟代號分開放 */
function resultOf(run, node, prefix) {
  const ends = lastNodes(run.flow, node.id).filter((n) => run.stateOf(prefix + n.id)?.status === 'done'), out = (n) => run.outs.get(prefix + n.id) ?? null;
  return !ends.length ? null : lastNodes(run.flow, node.id).length === 1 ? out(ends[0]) : Object.fromEntries(ends.map((n) => [n.id, out(n)]));
}
function thin(run, prefix) {
  const nodes = { ...run.now.nodes }; for (const [k, s] of Object.entries(nodes)) if (k.startsWith(prefix) && s.status !== 'failed') nodes[k] = { status: s.status, ms: s.ms, ...(s.port ? { port: s.port } : {}), ...(s.undoId ? { undoId: s.undoId } : {}) };
  run.set({ nodes });
}
