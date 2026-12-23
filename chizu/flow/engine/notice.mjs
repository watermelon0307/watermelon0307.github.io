// 跑完之後的收尾：記下上次結果、告訴你、交給錯誤處理流程。
// 怎麼告訴你照設定頁的 flow.notify：none 不說｜app 在芝芝裡說｜system 用系統通知（沒有權限就在芝芝裡說）
import { db } from '../../core/db.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { inQuiet } from '../../core/remind.mjs';
import { show, permission } from '../../core/notify.mjs';
import { parseKey } from './graph.mjs';

const DEFAULTS = { ok: 'none', bad: 'system', ask: 'system' }, BAD = new Set(['failed', 'timed_out', 'rolled_back']);
const wayFor = (what) => ({ ...DEFAULTS, ...settings.peek('flow.notify', {}) })[what];
const seen = () => typeof document !== 'undefined' && !document.hidden, watching = (id) => seen() && location.hash.includes(id);
const urlOf = (r) => (BAD.has(r.status) ? '#/flow/doctor/' : '#/flow/run/') + r.id;

/** 一次執行結束。流程自己開錯誤處理流程時要防止又觸發下去 */
export function afterRun(record, run) {
  if (record.mode === 'live' && record.flowId && store.has(record.flowId)) store.update(record.flowId, { lastRun: { id: record.id, status: record.status, at: record.endedAt, ms: record.ms, ...(record.due ? { due: record.due } : {}) } }, { undo: false, keepTime: true, source: 'flow' });
  if (record.mode !== 'live' || record.source === 'subflow') return; const bad = BAD.has(record.status);
  if (bad && run.flow.errorFlowId && !run.forError) callErrorFlow(record, run).catch((e) => console.error('錯誤處理流程沒有開始', e));
  if (record.status === 'cancelled') return; const byHand = record.source !== 'schedule' && record.source !== 'event'; if (!bad && byHand && seen()) return;
  tellYou(bad ? 'bad' : 'ok', { key: record.id, title: bad ? `「${record.name}」沒有完成` : record.status === 'partial' ? `「${record.name}」做完了，有幾步沒有成功` : `「${record.name}」完成了`, body: bad ? record.error?.message || '' : lastText(record), url: urlOf(record), label: bad ? '看原因' : '看結果', tone: bad ? 'bad' : 'ok' }, record.id);
}
async function callErrorFlow(r, run) {
  const { runFlow } = await import('../runner.mjs'), id = run.flow.errorFlowId, node = r.flow.nodes.find((n) => n.id === parseKey(r.error?.node || '').id); if (run.chain.includes(id) || !store.peek(id) || store.peek(id).deletedAt) return;
  runFlow(id, { source: 'event', chain: run.chain, forError: true, data: { flowId: r.flowId, name: r.name, runId: r.id, status: r.status, node: node?.name || '', message: r.error?.message || '', error: r.error?.message || '', code: r.error?.code || '', at: r.endedAt } });
}
const lastText = (r) => { const out = Object.values(r.nodes).filter((s) => s.status === 'done').at(-1)?.output, t = out?.text || out?.title || out?.message || ''; return typeof t === 'string' ? t.replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) : ''; };

const asked = new Set();
/** 有一步在等你：同一步只說一次 */
export function noticeAsk(record) {
  if (record?.status !== 'approval') return;
  for (const [key, s] of Object.entries(record.nodes)) { const id = `${record.id}/${key}`; if (!['approval', 'unknown'].includes(s.status) || asked.has(id)) continue; asked.add(id); const name = record.flow.nodes.find((n) => n.id === parseKey(key).id)?.name || ''; tellYou('ask', { key: id, title: `「${record.name}」等你確認`, body: s.ask?.title || (s.status === 'unknown' ? `不確定「${name}」有沒有送出去，請看一下` : name), url: `#/flow/run/${record.id}`, label: '去看看', tone: 'warn' }, record.id); }
}

/** 引擎自己把一條流程停掉 */
export const noticeStop = (flow, body) => tellYou('bad', { key: `stop-${flow.id}`, title: `暫停了「${flow.title}」`, body, url: `#/flow/edit/${flow.id}`, label: '去看看', tone: 'bad' }, flow.id);

async function tellYou(what, n, runId) {
  const way = wayFor(what); if (way === 'none' || watching(runId)) return; const quiet = settings.peek('flow.quiet', {});
  if (quiet?.on && inQuiet() && what !== 'ask' && !seen()) { const held = (await db.kvGet('flow.hush')) || []; await db.kvSet('flow.hush', [...held, n].slice(-50)); return; }
  await speak(way, n);
}
async function speak(way, n) {
  if (way === 'system' && (!seen() || permission.peek() === 'granted') && (await show({ title: n.title, body: n.body, tag: `flow-${n.key}`.replace(/[^\w-]/g, '_').slice(0, 60), url: n.url }))) return;
  if (!seen()) return; const { toast } = await import('../../core/ui.mjs'); toast(n.title, { tone: n.tone, action: { label: n.label, run: () => go(n.url) } });
}
/** 安靜時段結束：收著的一次說完 */
export async function flushHeld() {
  if (inQuiet()) return; const held = (await db.kvGet('flow.hush')) || []; if (!held.length) return; await db.kvDel('flow.hush');
  await speak('system', held.length === 1 ? held[0] : { key: 'hush', title: `安靜時段裡，自動化有 ${held.length} 件事`, body: held.map((n) => n.title).slice(0, 4).join('\n'), url: '#/flow/runs', label: '看紀錄', tone: 'ok' });
}
