// 費用（虹幣）：估算、已經花多少、還剩多少。在這台裝置上做的步驟都是 0。500 虹幣＝¥1。
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { addDays, today } from '../core/time.mjs';
import { nodeType } from './registry.mjs';
import { LIMITS } from './model.mjs';
import { nextRuns } from './triggers.mjs';

export const COINS_PER_YUAN = 500;
export const toYuan = (coins) => Math.round((coins / COINS_PER_YUAN) * 100) / 100;
/** 一步大概花多少 → [最少, 最多]。節點的 cost 可以給一個數字，或 [最少, 最多] */
export function costRange(node, params = node.params) {
  const cost = nodeType(node.type)?.cost, v = typeof cost === 'function' ? cost(params || {}) : cost || 0, [low, high] = Array.isArray(v) ? v : [v, v];
  return [Math.max(0, Number(low) || 0), Math.max(0, Number(high) || 0)];
}
// 在迴圈裡的步驟會跑很多次：最少一次，最多到迴圈設的上限
function timesIn(flow, node) { let n = 1; for (let p = node.parent, i = 0; p && i < 9; i++) { const loop = flow.nodes.find((x) => x.id === p); if (!loop) break; n *= Math.max(1, Number(loop.params?.max) || (loop.type === 'logic.loop' ? 5 : 50)); p = loop.parent; } return n; }
function rangeOf(flow, node, seen) {
  if (node.type === 'logic.subflow') { const id = node.params?.flowId?.id || node.params?.flowId, child = id && !seen.includes(id) && seen.length < 5 ? store.peek(id) : null; if (!child?.nodes) return [0, 0]; const all = child.nodes.filter((n) => !n.off).map((n) => rangeOf(child, n, [...seen, id])); return [all.reduce((s, x) => s + x[0], 0), all.reduce((s, x) => s + x[1], 0)]; }
  const [low, high] = costRange(node); return [low, high * timesIn(flow, node)];
}
const MONTH = 30 * 86400000, MANY = 1000;
/** 一個月大概跑幾次；事件類算不出來，先當作一天一次。太密的（每分鐘）用前一千次的間隔去推 */
export function monthlyRuns(flow) {
  const t = flow.trigger || {}, most = Number(t.guard?.perDay) > 0 ? t.guard.perDay * 30 : Infinity; if (t.type === 'manual') return 30;
  try { const list = nextRuns(flow, { count: MANY, until: 30 }), n = list.length < MANY ? list.length : Math.round((MONTH * (MANY - 1)) / (Date.parse(list.at(-1)) - Date.parse(list[0]))); return Math.min(most, n || (t.type === 'once' ? 1 : 30)); } catch { return 30; }
}
/** 估算 → { perRun:[最少, 最多], perMonth, runsPerMonth, nodes:[{ id, name, coins, low, high, local }], yuan } */
export function estimate(flow, { runsPerMonth = monthlyRuns(flow) } = {}) {
  const nodes = (flow.nodes || []).filter((n) => !n.off).map((n) => { const [low, high] = rangeOf(flow, n, flow.id ? [flow.id] : []); return { id: n.id, name: n.name, coins: high, low, high, local: !high }; });
  const low = nodes.reduce((s, n) => s + n.low, 0), high = nodes.reduce((s, n) => s + n.high, 0), cap = Number(flow.limits?.maxCostRainbowCoins ?? LIMITS.maxCostRainbowCoins), perMonth = Math.round(((low + Math.min(high, cap)) / 2) * runsPerMonth);
  return { perRun: [low, high], perMonth, runsPerMonth, nodes, yuan: toYuan(perMonth) };
}

// 花費另外記一份日帳（設定 flow.spent）：刪掉執行紀錄，不會讓每天、每月的上限重新計算
export function addSpent(flowId, coins) {
  if (!(coins > 0)) return; const day = today(), old = addDays(day, -92);
  settings.set('flow.spent', (all = {}) => { const next = { ...all, [day]: { ...all?.[day], [flowId]: (all?.[day]?.[flowId] || 0) + coins } }; for (const k of Object.keys(next)) if (k < old) delete next[k]; return next; });
}
/** 從 since（含）到今天花了多少虹幣；不給 flowId 就是全部流程加起來 */
export function spentIn({ flowId, since = today() } = {}) { let sum = 0; for (const [day, by] of Object.entries(settings.get('flow.spent', {}) || {})) if (day >= String(since).slice(0, 10)) for (const [id, c] of Object.entries(by)) if (!flowId || id === flowId) sum += c; return sum; }
/** 還能花多少：流程自己的上限，和設定頁「全部加起來」的上限（flow.caps），取比較少的 */
export function limitsLeft(flow) {
  const l = { ...LIMITS, ...flow.limits }, all = settings.get('flow.caps', {}) || {}, month = today().slice(0, 8) + '01', none = (v) => v === null || v === undefined || v === '';
  const spentToday = spentIn({ flowId: flow.id }), spentMonth = spentIn({ flowId: flow.id, since: month });
  const left = (own, used, cap, usedAll) => { const a = Math.max(0, own - used), b = none(cap) ? Infinity : Math.max(0, cap - usedAll); return b < a ? [b, Number(cap)] : [a, own]; };
  const run = none(all.run) ? l.maxCostRainbowCoins : Math.min(l.maxCostRainbowCoins, Number(all.run)), [day, dayCap] = left(l.maxCostPerDay, spentToday, all.day, none(all.day) ? 0 : spentIn()), [mon, monCap] = left(l.maxCostPerMonth, spentMonth, all.month, none(all.month) ? 0 : spentIn({ since: month }));
  return { run, day, month: mon, spentToday, spentMonth, caps: { run, day: dayCap, month: monCap } };
}
