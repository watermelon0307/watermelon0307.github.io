// 沒有模型時的「找」：「上週的筆記」「昨天寫的日記」「最近的錄音」照時間和種類列出來；其他的話拿關鍵字去搜尋。
import { store } from '../core/store.mjs';
import { kinds, kindInfo, titleOf } from '../core/registry.mjs';
import { today, addDays, dateOf } from '../core/time.mjs';
import { has, warmFind } from '../core/find.mjs';
import { parseQuery, parseWhen } from '../nl/index.mjs';
import { understood } from './hant.mjs';
import { lookup, nlContext } from './rules.mjs';

const TIMES = '(?:今天|今日|昨天|昨晚|前天|大前天|明天|後天|大後天|上上週|上週|下週|下下週|這週|本週|上星期|下星期|這星期|上個月|下個月|上月|下月|這個月|本月|今年|去年|週末|上次|那次|那天|之前|以前|剛剛|剛才|最近(?:幾天|幾週)?)';
const lead = new RegExp(`^${TIMES}(?:早上|上午|中午|下午|晚上)?(?:寫|做|記|拍|錄|畫|看|存|收|加|建立|新增|開)?(?:過|下|好)?的?`);
const SAME = { 行程: '日程', 任務: '待辦', 代辦: '待辦', 相片: '照片', 手帳: '日記', 心情: '日記' };
/** 去掉「明天的」「上週寫的」，剩下東西本身的名字 */
export const nameIn = (what) => { const s = String(what || '').trim(), n = s.replace(lead, '').replace(/^(?:那|這)[個篇張份則筆本場堂次些]/, '').trim(); return n || s; };

function rangeOf(when) {
  if (/最近|剛剛|剛才/.test(when)) return { from: addDays(today(), /週/.test(when) ? -21 : -6), to: today() };
  const c = nlContext(), r = parseQuery(when + '的日程', c)?.range; if (r?.from) return r; const d = parseWhen(when, c)?.date; return d ? { from: d, to: d } : null;
}
// 一筆東西算哪一天：有自己的日子就看那天（日程、待辦期限、日記），沒有就看寫下和最後改的日子
const daysOf = (o) => { const w = kindInfo(o.kind).when?.(o), own = o.date || o.startAt || o.due || w; return (own ? [own] : [o.createdAt, o.updatedAt]).filter(Boolean).map((x) => (String(x).length > 10 ? dateOf(x) : String(x))); };

/** → { title, total, list } 看得出是「某段時間的某種東西」才有；看不出來回 null */
export async function recall(text) {
  const u = await understood(text), s = u.text.trim().replace(/[。.？?！!]+$/, '').replace(/^(?:我)?(?:想看|要看|看看|看一下|看|列出)/, ''), m = new RegExp(`^(${TIMES})[\\s\\S]{0,6}?的?([\\u4e00-\\u9fff]{2,4})$`).exec(s); if (!m) return null;
  const word = SAME[m[2]] || m[2], kind = [...kinds.values()].find((k) => k.name === word && !k.private); if (!kind) return null; const r = rangeOf(m[1]); if (!r) return null;
  const list = store.all(kind.kind).filter((o) => !o.deletedAt && daysOf(o).some((d) => d >= r.from && d <= (r.to || r.from))).sort((a, b) => (daysOf(a)[0] < daysOf(b)[0] ? 1 : -1)); return { title: u.back(s), total: list.length, list: list.slice(0, 8) };
}
/** 要改、要刪的那個東西：名字真的對得上才算找到，不拿「有點像」的充數 */
export async function named(what) { await warmFind(); const n = nameIn((await understood(what)).text); if (n.length < 2) return []; return (await lookup(n, 8)).filter((h) => has(titleOf(h.object), n)); }
