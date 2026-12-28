// 離線規則：沒有模型可用時（沒網路、沒登入、純本機模式），用各工具自己的 match() 判斷使用者想做什麼。
// 工具的 match(text, ctx) 回 { args, score 0–1, ask?:[{ field, text, options }], also?:[{ tool, args, score, ask }] }；ask＝還缺的資訊，先問再做；also＝同一句話裡的其他事。
import { writingTool } from './writing.mjs';
import { toolList, tools, quicks, isOn } from '../core/registry.mjs';
import { search } from '../core/search.mjs';
import { settings } from '../core/settings.mjs';
import { nowISO, localTz } from '../core/time.mjs';

export const nlContext = () => ({ now: nowISO(), tz: localTz(), prefs: { defaultDuration: 60, morning: '09:00', noon: '12:00', afternoon: '14:00', evening: '19:00', ...settings.peek('nl.prefs', {}) } });
function commandLines(text) {
  const s = String(text || '').trim();
  // 「日記：」或「今天的筆記：」後的換行仍是原文，不能把第二行當成其他指令。
  if (s.includes('\n') && /^[^\n：:]{0,18}(?:日記|手帳|筆記|日誌)(?:裡|上)?\s*[：:]/.test(s) && writingTool(s)) return [s];
  return s.split(/\n+/).map(line => line.trim()).filter(Boolean);
}

// 沒有可用的寫入工具時，明確拒絕，不讓私密文字落到模型或其他應用。
export function blockedWriting(text) {
  if (!/日記|手帳|筆記|日誌/.test(text)) return null;
  for (const line of commandLines(text)) {
    const target = writingTool(line);
    if (!target) continue;
    const tool = tools.get(target);
    if (!tool || !isOn(tool.module)) return target === 'write_journal' ? '手帳' : '筆記';
  }
  return null;
}

export async function checkEntry(text) {
  if (!/[0-9０-９十百千萬万一二三四五六七八九兩两]/.test(text)) return;
  // 多行筆記的下一行可能剛好寫到付款，不能拆成另一筆交易。
  if (text.includes('\n') && /(?:筆記|日記|日誌|手帳|備忘錄|手帐|日记|笔记)(?:裡|上)?\s*[：:]/.test(text)) return;
  const guard = await import('../modules/ledger/entry-language.mjs').catch(() => null);
  if (!guard) return { waiting: true, reason: '收支辨識沒有載入，請稍後重試或指定工具。' };
  const intents = text.split(/\n+/).filter(s => s.trim()).map(guard.entryIntent);
  if (!intents.some(Boolean)) return;
  const stated = !guard.notAnEntry(text) && guard.splitTotal(text);
  const quick = quicks.get('ledger');
  if (!quick?.review || !isOn('ledger')) return { waiting: true, reason: '請先在應用中心開啟起司錢包。' };
  // 報出的合計要在同一張表核對，不能拆成另一個單筆新增動作。
  if (stated) return { at: quick.id, plans: [], review: quick.review, stated: true };
  if (intents.includes('review')) {
    if (!intents.every(Boolean)) return { waiting: true, reason: '請把退款或轉帳與其他事項分開送出。' };
    return { at: quick.id, plans: [], review: quick.review };
  }
}

// → [{ tool, args, score, ask, text, line }]，一行可以有好幾件事；line 是第幾行
export async function plan(text, extra = {}) {
  if (!isOn('ledger') && await checkEntry(text)) return [];
  const ctx = { ...nlContext(), ...extra }, lines = commandLines(text), out = [], list = toolList().filter((t) => t.match);
  for (const [n, line] of (lines.length <= 8 ? lines : [text]).entries()) {
    // 指定的工具沒開就不建立動作，不把私密文字轉交給日程等通用規則。
    const target = writingTool(line);
    let best = null;
    for (const t of list) { if (target && target !== t.name) continue; let m = null; try { m = await t.match(line, ctx); } catch (e) { console.warn('規則判斷出錯', t.name, e); } if (m && m.score > (best?.score || 0)) best = { tool: t, args: m.args || {}, score: m.score, ask: m.ask || null, text: line, line: n, also: m.also }; }
    if (best && best.score >= 0.45) { const { also, ...one } = best; out.push(one, ...(also || []).filter((x) => tools.has(x.tool) && isOn(tools.get(x.tool).module)).map((x) => ({ tool: tools.get(x.tool), args: x.args, score: x.score, ask: x.ask || null, text: line, line: n }))); }
  }
  return out;
}
// 把使用者補選的答案填回去（缺的時間、項目）；pick(k) 給這一題的答案
export function fillPlan(p, pick) { const a = structuredClone(p.args); for (const k of p.ask || []) { const v = pick(k), path = String(k.field).split('.'); let o = a; while (path.length > 1) o = o[path.shift()] ||= {}; o[path[0]] = v; k.apply?.(a, v); } return a; }
// 沒有對應的動作時，把它當成找資料
export async function lookup(text, limit = 5) { const q = text.replace(/^(請|幫我|麻煩)?(找一下|找找|找|搜尋|查一下|查|看看|有沒有)/, '').replace(/(在哪裡|在哪|是什麼|的筆記|嗎)?[？?。]*$/, '').trim() || text; return search(q, { limit }); }
