// 離線規則：沒有模型可用時（沒網路、沒登入、純本機模式），用各工具自己的 match() 判斷使用者想做什麼。
// 工具的 match(text, ctx) 回 { args, score 0–1, ask?:[{ field, text, options }] }；ask＝還缺的資訊，先問再做。
import { toolList, moreReady } from '../core/registry.mjs';
import { search } from '../core/search.mjs';
import { settings } from '../core/settings.mjs';
import { nowISO, localTz, isDate, isTime } from '../core/time.mjs';
import { understood } from './hant.mjs';
import { aimOf } from './aim.mjs';
import { featureOf } from './feature.mjs';
import { labelOf } from '../core/preview.mjs';

// 什麼句子都收得下的工具。明擺著是要改、要刪、要找、要問的句子不給它們，不然會多出一筆「把明天的開會改到後天」
const LOOSE = new Set(['create_task', 'create_tasks', 'create_event']);

export const nlContext = () => ({ now: nowISO(), tz: localTz(), prefs: { defaultDuration: 60, morning: '09:00', noon: '12:00', afternoon: '14:00', evening: '19:00', ...settings.peek('nl.prefs', {}) } });
/** 這句話的用意（打簡體也行）→ null｜{ kind, what }，見 aim.mjs */
export async function aim(text) { const u = await understood(text), a = aimOf(u.text); return a && { ...a, what: u.back(a.what) }; }
// → [{ tool, args, score, ask, text }]，一行一件事
// extra.last：剛剛做出來的東西的編號（新的在前），match 的 ctx.last 拿得到，「改成十點」說的就是它
export async function plan(text, extra = {}) {
  await moreReady();
  const ctx = { ...nlContext(), ...extra }, lines = String(text).split(/\n+/).map((s) => s.trim()).filter(Boolean), out = [], list = toolList().filter((t) => t.match);
  const table = /\t|^\s*\|.*\|/m.test(text) && lines.length > 1;                    // 貼上的表格要整段一起看，拆開就讀不懂了
  for (const line of lines.length <= 8 && !table ? lines : [text]) {                // 收件箱什麼都收：同分時讓給別的工具
    let best = null; const u = await understood(line); let aim = aimOf(u.text);       // 打簡體就換成繁體去比對，內容再換回來
    if (aim?.kind === 'care') { if (!extra.plain) continue; aim = null; }            // 「不想活了」：先關心人，什麼工具都不接；他說不是這個意思才照平常處理
    for (const t of list) { if (aim && LOOSE.has(t.name)) continue; let m = null; try { m = await t.match(u.text, ctx); } catch (e) { console.warn('規則判斷出錯', t.name, e); } if (m && (m.score > (best?.score || 0) || (m.score === best?.score && best.tool.name === 'add_inbox'))) best = { tool: t, args: u.back(m.args || {}, t.params), score: m.score, ask: asksOf(m, t), text: line }; }
    if (aim && best && best.score < 0.6) best = null;                                  // 已經看得出用意時，沒什麼把握的猜測不算
    if (!best || best.score < 0.45 || (LOOSE.has(best.tool.name) && best.score < 0.8 && !best.ask)) best = byName(u.text, line) || best;   // 沒有人接、或只是勉強當成待辦：看看是不是在說某個功能
    if (best && best.score >= 0.45) out.push(best);
  }
  return out;
}
// 「合併 PDF」「整理畫布」：說的就是功能的名字 → 打開它，或直接用那個工具（少的東西先問）
function byName(text, line) {
  const f = featureOf(text), use = f && (f.kind === 'tool' ? f.it : toolList().find((t) => t.name === 'use_feature')); if (!use) return null;
  const score = f.p >= 1000 ? 0.95 : 0.9;                                            // 一字不差就直接做，接了模型也不用再問它
  if (f.kind === 'command') return { tool: use, args: { id: f.id, title: f.title }, score, ask: null, text: line };
  return { tool: use, args: {}, score, text: line, ask: asksOf({ ask: (use.params?.required || []).map((field) => ({ field, text: `${labelOf(use.params.properties?.[field], field)}？`, options: use.params.properties?.[field]?.enum })) }, use) };
}
// 還缺什麼：可以給 [{ field, text, options }]，也可以只給欄位名稱。寫錯的（欄位不存在）不問，也不能讓整句話跟著壞掉
function asksOf(m, t) {
  const have = t.params?.properties || {}, l = (m.ask == null ? [] : [].concat(m.ask)).map((x) => (typeof x === 'string' ? { field: x, text: `${have[x]?.title || have[x]?.description || t.title}？` } : x)).filter((q) => { const ok = q && (q.apply || String(q.field).split('.')[0] in have); if (!ok) console.warn(`「${t.name}」的 match 問了不存在的欄位`, q); return ok; });
  return l.length ? l.map((q) => ({ ...q, type: askType(q, t) })) : null;
}
// 問的是哪一種東西：date 日期、time 時刻、number 數字、text 文字、pick 只能從選項裡挑。畫面照這個給日期、時刻或填字的欄位
export function askType(q, tool) {
  if (q.type) return q.type; const p = tool?.params?.properties?.[String(q.field).split('.')[0]] || {}, hint = `${p.title || ''} ${p.description || ''}`, vals = (q.options || []).map((o) => o?.value ?? o), any = (re) => vals.some((v) => re.test(v));
  if (any(/^\d{4}-\d\d-\d\d$/) || (!vals.length && (q.field === 'date' || /YYYY-MM-DD/.test(hint)))) return 'date';
  if (any(/^\d\d:\d\d$/) || (!vals.length && /HH:mm/i.test(hint))) return 'time';
  if (vals.length) return vals.every((v) => typeof v === 'number') ? 'number' : 'pick'; return p.type === 'number' || p.type === 'integer' ? 'number' : 'text';
}
/** 使用者自己打的回答 → 工具要的值；看不懂回 null。「下週五」→ 2027-01-01、「晚上八點」→ 20:00 */
export async function readAnswer(q, v) {
  const raw = v?.value ?? v, s = String(raw ?? '').trim(), hit = (q.options || []).find((o) => (o?.value ?? o) === raw || String(o?.label ?? o) === s); if (hit !== undefined) return hit?.value ?? hit; if (!s) return null;
  if (q.type === 'date' || q.type === 'time') { if (q.type === 'date' ? isDate(s) : isTime(s)) return s; const [{ parseWhen }, u] = await Promise.all([import('../nl/index.mjs'), understood(s)]), w = parseWhen(q.type === 'time' ? `今天${u.text}` : u.text, nlContext()); return (q.type === 'date' ? w?.date : w?.start) || null; }
  if (q.type === 'number') { const n = parseFloat(s.replace(/,/g, '')); return Number.isFinite(n) ? n : null; }
  if (q.type === 'pick') { const near = (q.options || []).filter((o) => String(o?.label ?? o).includes(s)); return near.length === 1 ? near[0]?.value ?? near[0] : null; }
  return s;
}
// 沒有對應的動作時，把它當成找資料
export async function lookup(text, limit = 5) { const u = await understood(text), q = u.back(u.text.replace(/^(請|幫我|麻煩)?(找一下|找找|找|搜尋|查一下|查|看看|有沒有)/, '').replace(/(在哪裡|在哪|是什麼|的筆記|嗎)?[？?。]*$/, '').trim() || u.text); return search(q, { limit, filter: (o) => o.kind !== 'chat' }); }   // 不然每次都會找到這段對話自己
