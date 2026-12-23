// 費用（虹幣）：估算、已花多少、還剩多少。本機的步驟都是 0。500 虹幣＝¥1。
import { settings } from '../core/settings.mjs';
import { ymd, addDays, today } from '../core/time.mjs';
import { nodeType } from './registry.mjs';
import { LIMITS } from './model.mjs';
import { nextRuns } from './triggers.mjs';

export const COINS_PER_YUAN = 500;
export const toYuan = (coins) => Math.round((coins / COINS_PER_YUAN) * 100) / 100;
const costOf = (n) => { const c = nodeType(n.type)?.cost; const v = typeof c === 'function' ? c(n.params || {}) : c || 0; return Array.isArray(v) ? v : [v, v]; };
export function monthlyRuns(flow) { try { return nextRuns(flow, { count: 1000, until: 30 }).length || 30; } catch { return 30; } }
export function estimate(flow, { runsPerMonth = monthlyRuns(flow) } = {}) {
  const nodes = flow.nodes.filter((n) => !n.off).map((n) => { const [low, high] = costOf(n); return { id: n.id, name: n.name, coins: high, low, high, local: !high }; });
  const low = nodes.reduce((s, n) => s + n.low, 0), high = nodes.reduce((s, n) => s + n.high, 0), perMonth = Math.round(((low + high) / 2) * runsPerMonth);
  return { perRun: [low, high], perMonth, runsPerMonth, nodes, yuan: toYuan(perMonth) };
}
// 花費另外記一份日帳（設定 flow.spent），刪掉執行紀錄也不會讓上限重新計算
export function addSpent(flowId, coins) { if (!(coins > 0)) return; const day = today(); settings.set('flow.spent', (all = {}) => { const next = { ...all, [day]: { ...all[day], [flowId]: (all[day]?.[flowId] || 0) + coins } }, old = addDays(day, -92); for (const k of Object.keys(next)) if (k < old) delete next[k]; return next; }); }
export function spentIn({ flowId, since = today() } = {}) { let sum = 0; for (const [day, by] of Object.entries(settings.get('flow.spent', {}))) if (day >= String(since).slice(0, 10)) for (const [id, c] of Object.entries(by)) if (!flowId || id === flowId) sum += c; return sum; }
export function limitsLeft(flow) {
  const l = { ...LIMITS, ...flow.limits }, day = spentIn({ flowId: flow.id }), month = spentIn({ flowId: flow.id, since: ymd().slice(0, 8) + '01' });
  return { run: l.maxCostRainbowCoins, day: Math.max(0, l.maxCostPerDay - day), month: Math.max(0, l.maxCostPerMonth - month), spentToday: day, spentMonth: month };
}
