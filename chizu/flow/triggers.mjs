// 觸發器的介面：什麼時候會執行、啟用與暫停、錯過的要不要補。
// 真正值班的程式（engine/duty.mjs）用到才載入。
import { signal } from '../core/lib.mjs';
import { store, ready } from '../core/store.mjs';
import { nowISO, toISO, hm, dateOf, timeOf, fmtRelDay } from '../core/time.mjs';
import { describeCron } from '../calc/cron.mjs';
import { triggerType } from './registry.mjs';
import { blankFlow, normalize, validate, neededPermissions } from './model.mjs';
import { link } from './kinds.mjs';
import { linkFlows } from './mode.mjs';
import { timesOf } from './engine/schedule.mjs';

/** 芝芝關著時錯過的：[{ flowId, at 最近錯過的那一次, count 一共幾次 }]，一條流程只有一筆 */
export const missed = signal([]);
const duty = () => import('./engine/duty.mjs');

/** 接下來什麼時候會執行 → [ISO]。until：只看幾天內。跟著日程、待辦走的也算得出來；其他事件類是空的 */
export function nextRuns(flow, { count = 5, from = nowISO(), until } = {}) {
  const list = timesOf(flow, { from, count, until: until ? toISO(new Date(Date.parse(from) + until * 86400000)) : null });
  return list.map((at) => toISO(new Date(at)));                                       // 流程可以各用各的時區；給出去的一律是這台裝置的時差，才能放在一起排
}

const WEEK = ['', '一', '二', '三', '四', '五', '六', '日'], NAMES = { manual: '你按的時候', voice: '說出口令時', hotkey: '按快捷鍵時', 'note.created': '新增筆記時', 'note.updated': '筆記更新時', 'task.created': '新增待辦時', 'task.done': '完成待辦時', 'task.due': '待辦快到期時', 'event.start': '日程開始前', 'event.end': '日程結束時', 'event.done': '日程標記完成時', 'file.added': '新增檔案時', 'record.changed': '資料庫變動時', mail: '收到新信時', webhook: '收到外部資料時', rss: '有新文章時', github: 'GitHub 有動態時', location: '到達或離開某個地方時', nfc: '靠近 NFC 標籤時', device: '裝置狀態改變時', 'app.open': '打開芝芝時', 'flow.done': '另一條流程跑完時' };
function plainText(t) {
  if (t.type === 'once') return t.at ? `${fmtRelDay(dateOf(t.at))} ${timeOf(t.at)}，一次` : '還沒選時間';
  if (t.type === 'schedule') { try { return t.cron ? describeCron(t.cron) : '還沒設定排程'; } catch { return '排程寫法有錯'; } }
  if (t.type === 'repeat') return `${t.every === 'week' ? '每週' + (t.days || []).map((d) => WEEK[d]).join('、') : t.every === 'month' ? `每月 ${Number(t.monthDay) === -1 ? '最後一天' : (t.monthDay || 1) + ' 日'}` : '每天'} ${t.time || ''}`.trim();
  return NAMES[t.type] || '還沒設定觸發方式';
}
/** 觸發方式的白話，例如「每天 07:00」。節點庫載入後用它寫得更細的說法 */
export function describeTrigger(t = {}) { const d = triggerType(t?.type); try { return (d?.describe && d.describe(t)) || plainText(t || {}); } catch { return plainText(t || {}); } }
/** 試跑用的範例資料：每個輸出的 sample */
export const sampleData = (t = {}) => Object.fromEntries((triggerType(t?.type)?.outputs || []).map((o) => [o.id, structuredClone(o.sample ?? null)]));

/** 啟用或暫停。有錯誤、有權限還沒允許就不能啟用，會說明原因（code：invalid | permission） */
export async function setEnabled(flowId, on) {
  await ready; const own = store.peek(flowId), flow = own && !own.deletedAt ? normalize(own) : null; if (!flow) throw Object.assign(new Error('找不到這條流程，可能已經刪掉了。'), { code: 'notfound' });
  if (on) {
    const bad = validate(flow).filter((v) => v.level === 'error'), where = flow.nodes.find((n) => n.id === bad[0]?.node)?.name; if (bad.length) throw Object.assign(new Error(`還不能啟用：${where ? `「${where}」` : ''}${bad[0].text}${bad.length > 1 ? `（還有 ${bad.length - 1} 個問題）` : ''}`), { code: 'invalid', problems: bad });
    if (flow.trigger.type === 'once' && Date.parse(flow.trigger.at) <= Date.now()) throw Object.assign(new Error(`設定的時間已經過了（現在是 ${hm()}），請換一個之後的時間。`), { code: 'invalid', problems: [{ level: 'error', node: 'trigger', field: 'at', text: '時間已經過了' }] });
    const perms = neededPermissions(flow).filter((p) => !(flow.granted || []).includes(p)); if (perms.length) throw Object.assign(new Error(`還有 ${perms.length} 項權限要你允許，才能啟用。`), { code: 'permission', perms });
  }
  if (on && flow.trigger.type === 'file.added') await (await duty()).filesFromNow(flow);
  const next = store.update(flowId, { enabled: !!on, enabledAt: on ? nowISO() : null }, { label: on ? `啟用「${flow.title}」` : `暫停「${flow.title}」` });
  if (!on && missed.peek().some((m) => m.flowId === flowId)) await skipMissed([{ flowId }]); return next;
}

/** 開機呼叫一次：好幾個分頁只有一頁會負責排程；沒跑完的也在這時候接著跑 */
export async function startFlows() { await ready; await (await duty()).startDuty(); }

// 從清單上拿走這幾條 → 拿走的那幾筆。已經不在清單上的（連按兩下、別頁先按了）就沒有
const takeLate = (list, setMissed) => { const ids = new Set([].concat(list).map((m) => m.flowId)), mine = missed.peek().filter((m) => ids.has(m.flowId)); if (mine.length) setMissed(missed.peek().filter((m) => !ids.has(m.flowId))); return mine; };
/** 補做錯過的：每一條最多補最近那一次，而且同一次只會做一遍 → 每一次執行的把手 */
export async function runMissed(list = missed.peek()) {
  const { fire, setMissed, lateKey } = await duty(), mine = takeLate(list, setMissed);
  const got = await Promise.all(mine.map((m) => fire(m.flowId, { source: 'schedule', data: { ...m.data, at: m.at, late: true }, key: lateKey(m), at: m.at, force: true }))); return got.filter(Boolean);
}
/** 這幾條不用補了，之後也不會再拿出來問 */
export async function skipMissed(list = missed.peek()) { const { setMissed, letGo } = await duty(); await Promise.all(takeLate(list, setMissed).map(letGo)); }
linkFlows((id) => store.peek(id));                                                   // 「執行另一條流程」的那一步，要看那一條會做什麼
link({ blankFlow, nextRuns, describeTrigger });                                      // 物件清單上的「每天 07:00」從這裡來
