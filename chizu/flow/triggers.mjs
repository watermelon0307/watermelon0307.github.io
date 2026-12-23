// 觸發器：什麼時候開始一條流程。
import { signal } from '../core/lib.mjs';
import { store, ready } from '../core/store.mjs';
import { localTz, toISO, nowISO } from '../core/time.mjs';
import { nextRuns as cronRuns, describeCron } from '../calc/cron.mjs';
import { triggerType } from './registry.mjs';
import { validate, neededPermissions } from './model.mjs';

export const missed = signal([]);                                                   // [{ flowId, at }]：芝芝關著時錯過的
const WEEK = ['', '一', '二', '三', '四', '五', '六', '日'];
const cronOf = (t) => { const [h, m] = String(t.time || '09:00').split(':').map(Number); if (t.type === 'schedule') return t.cron; if (t.type !== 'repeat') return null; return t.every === 'week' ? `${m} ${h} * * ${(t.days?.length ? t.days : [1]).map((d) => d % 7).join(',')}` : t.every === 'month' ? `${m} ${h} ${t.monthDay === -1 ? 'L' : t.monthDay || 1} * *` : `${m} ${h} * * *`; };
export function nextRuns(flow, { count = 5, from = nowISO(), until } = {}) {
  const t = flow.trigger || {}, tz = flow.timezone || localTz();
  if (t.type === 'once') return t.at && Date.parse(t.at) > Date.parse(from) ? [t.at] : [];
  const cron = cronOf(t); if (!cron) return []; return cronRuns(cron, { from, tz, count, until: until ? toISO(new Date(Date.now() + until * 86400000)) : null });
}
export function describeTrigger(t = {}) {
  if (t.type === 'schedule') { try { return describeCron(t.cron); } catch { return '還沒設定時間'; } }
  if (t.type === 'repeat') return `${t.every === 'week' ? '每週' + (t.days || []).map((d) => WEEK[d]).join('、') : t.every === 'month' ? `每月 ${t.monthDay === -1 ? '最後一天' : (t.monthDay || 1) + ' 日'}` : '每天'} ${t.time || ''}`.trim();
  return triggerType(t.type)?.name || '還沒設定觸發方式';
}
export const sampleData = (t = {}) => Object.fromEntries((triggerType(t.type)?.outputs || []).map((o) => [o.id, structuredClone(o.sample ?? null)]));
export function setEnabled(flowId, on) {
  const flow = store.peek(flowId); if (!flow) throw new Error('找不到這條流程。');
  if (on) { const bad = validate(flow).filter((v) => v.level === 'error'); if (bad.length) throw Object.assign(new Error(`還不能啟用：${bad[0].text}`), { code: 'invalid', problems: bad }); const perms = neededPermissions(flow).filter((p) => !flow.granted.includes(p)); if (perms.length) throw Object.assign(new Error(`還有 ${perms.length} 項權限要你允許`), { code: 'permission', perms }); }
  return store.update(flowId, { enabled: !!on }, { label: on ? '啟用自動化' : '暫停自動化' });
}
export async function startFlows() { await ready; }
export async function runMissed(list = missed.peek()) { const { runFlow } = await import('./runner.mjs'); skipMissed(list); return list.map((m) => runFlow(m.flowId, { source: 'schedule', data: { at: m.at, late: true } })); }
export function skipMissed(list = missed.peek()) { const gone = new Set(list.map((m) => m.flowId + m.at)); missed.value = missed.peek().filter((m) => !gone.has(m.flowId + m.at)); }
