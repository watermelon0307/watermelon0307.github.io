// 離線規則：沒有模型可用時（沒網路、沒登入、純本機模式），用各工具自己的 match() 判斷使用者想做什麼。
// 工具的 match(text, ctx) 回 { args, score 0–1, ask?:[{ field, text, options }] }；ask＝還缺的資訊，先問再做。
import { toolList } from '../core/registry.mjs';
import { search } from '../core/search.mjs';
import { settings } from '../core/settings.mjs';
import { nowISO, localTz } from '../core/time.mjs';
import { understood } from './hant.mjs';

export const nlContext = () => ({ now: nowISO(), tz: localTz(), prefs: { defaultDuration: 60, morning: '09:00', noon: '12:00', afternoon: '14:00', evening: '19:00', ...settings.peek('nl.prefs', {}) } });
// → [{ tool, args, score, ask, text }]，一行一件事
export async function plan(text, extra = {}) {
  const ctx = { ...nlContext(), ...extra }, lines = String(text).split(/\n+/).map((s) => s.trim()).filter(Boolean), out = [], list = toolList().filter((t) => t.match);
  const table = /\t|^\s*\|.*\|/m.test(text) && lines.length > 1;                    // 貼上的表格要整段一起看，拆開就讀不懂了
  for (const line of lines.length <= 8 && !table ? lines : [text]) {
    let best = null; const u = await understood(line);                               // 打簡體就換成繁體去比對，內容再換回來
    for (const t of list) { let m = null; try { m = await t.match(u.text, ctx); } catch (e) { console.warn('規則判斷出錯', t.name, e); } if (m && m.score > (best?.score || 0)) best = { tool: t, args: u.back(m.args || {}, t.params), score: m.score, ask: m.ask || null, text: line }; }
    if (best && best.score >= 0.45) out.push(best);
  }
  return out;
}
// 沒有對應的動作時，把它當成找資料
export async function lookup(text, limit = 5) { const u = await understood(text), q = u.back(u.text.replace(/^(請|幫我|麻煩)?(找一下|找找|找|搜尋|查一下|查|看看|有沒有)/, '').replace(/(在哪裡|在哪|是什麼|的筆記|嗎)?[？?。]*$/, '').trim() || u.text); return search(q, { limit }); }
