// 離線規則：沒有模型可用時（沒網路、沒登入、純本機模式），用各工具自己的 match() 判斷使用者想做什麼。
// 工具的 match(text, ctx) 回 { args, score 0–1, ask?:[{ field, text, options }], also?:[{ tool, args, score, ask }] }；ask＝還缺的資訊，先問再做；also＝同一句話裡的其他事。
import { loadDraft as loadCalendarDraft } from '../modules/calendar/draft-loader.mjs';
import { clockQuestion, noteQuestion, chatSchedule, lookupText, questionBody, localGreeting, chatCalendar } from './chat-phrases.mjs';
import { mathQuestion } from './calculation.mjs';
import { listQuestion } from './list-question.mjs';
import { writingTool, writingText, commandLines, scheduleLabel, itemText, alreadyDone } from './writing.mjs';
import { toolList, tools, quicks, isOn } from '../core/registry.mjs';
import { search } from '../core/search.mjs';
import { settings } from '../core/settings.mjs';
import { nowISO, localTz } from '../core/time.mjs';

export const nlContext = () => ({ now: nowISO(), tz: localTz(), prefs: { defaultDuration: 60, morning: '09:00', noon: '12:00', afternoon: '14:00', evening: '19:00', ...settings.peek('nl.prefs', {}) } });
export { commandLines };

// 整句只有一個清單問題才可提早查詢。保留完整的寫入標籤、物品名稱和多行內容給原流程。
export async function listRequest(text, ctx) {
  if (typeof text !== 'string' || text.length > 80 || /[\r\n\u2028\u2029]/.test(text)) return;
  ctx ||= { ...nlContext(), calendarTz:settings.peek('cal.tz'), weekStart: settings.peek('week.first', 1) };
  const s = questionBody(text), quick = clockQuestion(s) || mathQuestion(s) || noteQuestion(s,ctx) || listQuestion(s,ctx);
  if (quick) return quick;
  if (!/[待代][辦办]|任[務务]|行程|日程|安排|有空|空不空|空[檔档閒闲]/.test(s) ||
      !/[哪什幾几嗎吗？?]|多少|有沒|有没|查|列出|空不空/.test(s) ||
      writingTool(itemText(s)) || scheduleLabel(s) || alreadyDone(s)) return;
  const {timedRequest} = await import('./timed-question.mjs');
  return timedRequest(s,ctx,{simple:true});
}
export function readList(request) {
  const tool = request && !request.error && tools.get(request.name);
  if (tool?.perm === 'read' && isOn(tool.module))
    return { tool, args: request.args, score: 0.97, ask: null };
}

// 長清單由快速建立分批顯示。其他入口不得把整份清單當成一句話而只儲存第一行。
export const MAX_LINES = 32;

// 沒有可用的寫入工具時，明確拒絕，不讓私密文字落到模型或其他應用。
export function blockedWriting(text) {
  for (const line of commandLines(text)) {
    const target = writingTool(itemText(line));
    if (!target) continue;
    const tool = tools.get(target);
    if (!tool || !isOn(tool.module)) return target === 'write_journal' ? '手帳' : target === 'add_memo' ? '備忘錄' : '筆記';
  }
  return null;
}

// 對話中的明確指令清單先留在裝置上，由原訊息開啟逐項確認。
export function directedList(text) {
  if (!/[\n\r\u2028\u2029]/.test(text)) return false;
  const lines = commandLines(text);
  return lines.length > 1 && lines.some(l => scheduleLabel(l) || alreadyDone(l) || writingTool(itemText(l)));
}

// 私人查帳與存錢指令只帶原句進錢包。先排除清單與指定筆記的文字。
export async function walletRequest(text) {
  const s = text.trim();
  if (!s || s.length > 180 || /[\r\n\u2028\u2029]/.test(s) || writingTool(itemText(s)) || scheduleLabel(s) || alreadyDone(s)) return;
  const [{ savingsRequest }, { walletQuestion }] = await Promise.all([
    import('../modules/ledger/wallet-request.mjs'), import('../modules/ledger/query-language.mjs')
  ]);
  const action = savingsRequest(s) ? 'saving' : walletQuestion(s) ? 'query' : null;
  if (!action) return;
  return isOn('ledger') ? { action } : { reason: '請先在應用中心開啟起司錢包。' };
}

export async function checkEntry(text, { grouped = false } = {}) {
  if (!/[0-9０-９十百千萬万一二三四五六七八九兩两]/.test(text)) return;
  const lines = commandLines(text).map(itemText);
  const protectedLine = line => alreadyDone(line) || writingTool(line) || scheduleLabel(line);
  if (lines.every(protectedLine)) return;
  const guard = await import('../modules/ledger/entry-language.mjs').catch(() => null);
  if (!guard) return { waiting: true, reason: '收支辨識沒有載入，請稍後重試或指定工具。' };
  const intents = lines.map(line => protectedLine(line) ? '' : guard.entryIntent(line));
  if (!intents.some(Boolean)) return;
  const stated = !lines.some(protectedLine) && !guard.notAnEntry(text) && guard.splitTotal(lines.join('\n'));
  const quick = quicks.get('ledger');
  if (!quick?.review || !isOn('ledger')) return { waiting: true, reason: '請先在應用中心開啟起司錢包。' };
  // 報出的合計要在同一張表核對，不能拆成另一個單筆新增動作。
  if (stated) return { at: quick.id, plans: [], review: quick.review, stated: true };
  // 混合清單由分行入口隔開，不能用整段原文開啟錢包，也不能直接交給模型。
  if (grouped && !intents.every(Boolean)) return { list: true };
  if (intents.includes('review')) {
    if (!intents.every(Boolean)) return { waiting: true, reason: '請把退款或轉帳與其他事項分開送出。' };
    return { at: quick.id, plans: [], review: quick.review };
  }
  // 對話中的收支，以及其他入口的外語金額，由本人核對幣別。
  if (intents.every(Boolean) && (grouped || lines.some(guard.international)))
    return { at: quick.id, plans: [], review: quick.review, amounts: true };
}

// → [{ tool, args, score, ask, text, line }]，一行可以有好幾件事；line 是第幾行
export async function plan(text, extra = {}) {
  const lines = commandLines(text);
  if (lines.length > MAX_LINES || !isOn('ledger') && await checkEntry(text)) return [];
  const ctx = { ...nlContext(), calendarTz:extra.tz || settings.peek('cal.tz'), weekStart: settings.peek('week.first', 1), ...extra }, out = [];
  let list;
  for (const [n, line] of lines.entries()) {
    if (extra.signal?.aborted) return [];
    const label = scheduleLabel(line);
    if (label) {
      const tool = tools.get('create_' + label.kind);
      if (tool && isOn(tool.module)) {
        const { readItemsAs } = await loadCalendarDraft();
        const group = readItemsAs(label.kind, label.text, ctx);
        for (const item of group) out.push({ tool, args: item.args, ask: item.ask || null, follow: item.follow, score: 0.96, text: line, line: n });
      }
      continue;
    }
    if (alreadyDone(line)) continue;
    const body = itemText(line), target = writingTool(body);
    if (!target && extra.conversation && localGreeting(body)) continue;
    const question = !target && await listRequest(body, ctx);
    if (question) {
      // 明確查詢只能交給啟用的讀取工具。關閉該應用時，不把問句當成新增指令。
      const action = readList(question);
      if (action) out.push({ ...action, text: line, line: n });
      continue;
    }
    let best = null;
    const calendar = !extra.conversation || chatCalendar(body);
    list ||= toolList().filter(t => t.match);
    for (const t of list) {
      if (target && target !== t.name) continue;
      if (!calendar && ['list_events','list_tasks','find_free_time'].includes(t.name)) continue;
      let m;
      try { m = await t.match(target ? writingText(body) : body, ctx); }
      catch (e) { console.warn('規則判斷出錯', t.name, e); }
      if (m && extra.conversation) {
        if ((t.name === 'create_task' || t.name === 'create_event') && !chatSchedule(body, m.score)) continue;
        if (t.name === 'log_health' && m.args?.type === 'mood' && !/記錄|紀錄|记录|记下|記下|心情\s*[：:]/.test(body)) continue;
      }
      if (m && m.score > (best?.score || 0)) best = { tool: t, args: m.args || {}, score: m.score, ask: m.ask || null, text: line, line: n, also: m.also };
    }
    if (!best || best.score < 0.45) continue;
    const { also, ...one } = best;
    out.push(one);
    for (const x of also || []) {
      const tool = tools.get(x.tool);
      if (tool && isOn(tool.module)) out.push({ tool, args: x.args, score: x.score, ask: x.ask || null, follow: x.follow, text: line, line: n });
    }
  }
  return out;
}
// 把使用者補選的答案填回去（缺的時間、項目）；pick(k) 給這一題的答案
// 手動回答日期或時刻時，先在提問的時區裡辨識。無效回答留在原問題，不能套用到草稿。
export function answerPlan(args, q, value) {
  const v = q.readAnswer ? q.readAnswer(value) : value;
  if (q.readAnswer && v == null) return false;
  const path = String(q.field).split('.');
  let o = args;
  while (path.length > 1) o = o[path.shift()] ||= {};
  o[path[0]] = v;
  q.apply?.(args, v);
  return true;
}
export function fillPlan(p, pick) {
  const args = structuredClone(p.args);
  for (const q of p.ask || []) {
    if (!answerPlan(args, q, pick(q))) throw new Error(q.retry || q.text);
  }
  return args;
}
// 選項尚未填齊時，只替換已選的欄位。重選時永遠由原始辨識結果推算。
export function previewArgs(p, pick) {
  const ask = p.ask?.filter(k => pick(k) !== undefined);
  return ask?.length ? fillPlan({ args: p.args, ask }, pick) : p.args;
}
// 只有同一句裡、前一項原稿仍在的情況下才能沿用它的答案。換行、停用工具或過濾弱匹配都會斷開。
export function nextPlan(plan, previous) {
  const link = plan.follow;
  if (!link || link.from !== previous?.plan.args || previous.plan.line !== plan.line) return plan;
  return { ...plan, ...link.move(previous.args) };
}
// 預覽與確認按相同順序填答，讓後面的時間接在已選的日期上。不要改寫快取的原稿。
export function resolvePlans(plans, picks, { preview = false } = {}) {
  let previous;
  return plans.map((plan, i) => {
    const p = nextPlan(plan, previous);
    const args = (preview ? previewArgs : fillPlan)(p, k => picks[i + k.field]);
    previous = { plan, args };
    return { ...p, args };
  });
}
// 沒有對應的動作時，把它當成找資料
export async function lookup(text, limit = 5, filter) {
  const query = lookupText(text);
  const hits = await search(query, { limit, filter, forAI:true });
  // 避免長句只因同一個「看」或「花」就翻出私人資料。短關鍵字和單字查詢照常顯示。
  if (query.length < 4) return hits;
  return hits.filter(h => {
    let first;
    for (const {snippet, marks} of h.hits) for (const [a,b] of marks) {
      const word = snippet.slice(a,b);
      first ??= word;
      if (b - a > 1 || first !== word) return true;
    }
    return false;
  });
}
