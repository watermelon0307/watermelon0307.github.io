// 沒有模型時的「找」：「上週的筆記」「昨天寫的日記」「最近的錄音」照時間和種類列出來；其他的話拿關鍵字去搜尋。
import { store } from '../core/store.mjs';
import { kinds, kindInfo, titleOf } from '../core/registry.mjs';
import { today, addDays, dateOf } from '../core/time.mjs';
import { has, warmFind } from '../core/find.mjs';
import { parseQuery, parseWhen } from '../nl/index.mjs';
import { understood } from './hant.mjs';
import { lookup, nlContext } from './rules.mjs';

const TIMES = '(?:(?:上|這|本|下)?(?:週|周|星期|禮拜)[一二三四五六日天]|今天|今日|昨天|昨晚|前天|大前天|明天|後天|大後天|上上週|上週|下週|下下週|這週|本週|上星期|下星期|這星期|上個月|下個月|上月|下月|這個月|本月|今年|去年|週末|上次|那次|那天|之前|以前|剛剛|剛才|最近(?:幾天|幾週)?|\\d{1,2}\\s*[/月]\\s*\\d{1,2}\\s*[日號]?)';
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

// 會議不只在「會議」那一頁：日曆上的週會、寫成筆記的會議記錄也是
const MEETING = /^(?:會議(?:紀錄|記錄)?|開會(?:紀錄|記錄)?|會)$/, MEET_NAME = /會議|開會|週會|例會|晨會|月會|座談|討論會|檢討會|meeting/i;
const people = (o) => [...(o.people || []), ...(o.participants || []), ...(o.attendees || [])].map((p) => (typeof p === 'string' ? titleOf(store.peek(p) || {}) || p : p?.name || p?.title || titleOf(store.peek(p?.personId || p?.id) || {}) || '')), wordsOf = (o) => [titleOf(o), kindInfo(o.kind).text?.(o), ...people(o)].filter(Boolean).join('\n');
const live = (kind) => store.all(kind).filter((o) => !o.deletedAt), inRange = (o, r) => !r || daysOf(o).some((d) => d >= r.from && d <= (r.to || r.from)), late = (a, b) => (daysOf(a)[0] < daysOf(b)[0] ? 1 : -1);
async function meetings(r) {
  const own = live('meeting').filter((o) => inRange(o, r)), notes = live('note').filter((o) => (o.type === 'meeting' || MEET_NAME.test(titleOf(o))) && inRange(o, r)), linked = new Set(own.map((m) => m.eventId).filter(Boolean)); let events = [];
  if (r) { const { occurrences } = await import('../core/agenda.mjs'); events = occurrences(r.from, r.to || r.from).map((o) => store.peek(o.event.id)).filter((e, i, l) => e && MEET_NAME.test(titleOf(e)) && !linked.has(e.id) && l.indexOf(e) === i); }
  return [...own.sort(late), ...events, ...notes.sort(late)];
}
// 時間和種類中間剩下的字就是名稱：「上週的設計筆記」的設計、「上週三跟小安開了什麼會」的小安
const middle = (x) => x.replace(/^(?:早上|上午|中午|下午|晚上)/, '').replace(/^(?:我|有|跟|和|與|的|寫|做|記|拍|錄|畫|看|存|收|加|建立|新增|開|談|聊|討論|過|了|下|好|那[個篇張份則筆本場堂次些])+/, '').replace(/(?:一起|開|談|聊|討論|過|了|的|寫|做|記|拍|錄|畫|看|存)+$/, '').trim();

/** → { title, total, list } 看得出是「某段時間的某種東西」（可以再加名稱）才有；看不出來回 null */
export async function recall(text) {
  const u = await understood(text), s = u.text.trim().replace(/[。.？?！!]+$/, '').replace(/^(?:我)?(?:想看|要看|看看|看一下|看|列出|找出|找一下|找)/, '').replace(/(?:有(?:什麼|哪些)|什麼|哪些)(?=會議?$)/, '');
  const names = [...kinds.values()].filter((k) => !k.private).map((k) => k.name), word = [...names, ...Object.keys(SAME), '會議紀錄', '會議記錄', '開會紀錄', '開會記錄', '開會', ...(/[開談聊過了]會$/.test(s) ? ['會'] : [])].filter((n) => s.endsWith(n)).sort((a, b) => b.length - a.length)[0]; if (!word) return null;
  const head = s.slice(0, s.length - word.length).replace(/的$/, ''), when = new RegExp(`^${TIMES}`).exec(head)?.[0] || '', name = middle(head.slice(when.length)), meet = MEETING.test(word); if (!when && !(meet && !name)) return null;   // 沒說時間又有名稱的，交給搜尋
  const r = when ? rangeOf(when) : null, kind = meet ? null : [...kinds.values()].find((k) => k.name === (SAME[word] || word) && !k.private); if ((when && !r) || (!meet && !kind)) return null;
  const all = meet ? await meetings(r) : live(kind.kind).filter((o) => inRange(o, r)).sort(late), list = name ? all.filter((o) => has(wordsOf(o), name)) : all; return { title: u.back(s).replace(/開了?會$/, '開的會'), total: list.length, list: list.slice(0, 8) };
}
/** 要改、要刪的那個東西：名字真的對得上才算找到，不拿「有點像」的充數 */
export async function named(what) { await warmFind(); const n = nameIn((await understood(what)).text); if (n.length < 2) return []; return (await lookup(n, 8)).filter((h) => has(titleOf(h.object), n)); }
