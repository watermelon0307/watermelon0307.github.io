// 「履歷什麼時候要交」「遊戲開發計畫哪天截止」：待辦、專案、日程（考試）、作業、資料庫都找過，說出那一天。
// 「畢業專題截止前三天提醒我寄給老師」也用同一份找日子。只讀，不改東西。
import { store } from '../../core/store.mjs';
import { foldText } from '../../core/find.mjs';
import { canShareWithAI, kindInfo, routeOf, titleOf } from '../../core/registry.mjs';
import { dateOf, diffDays, fmtDate, today } from '../../core/time.mjs';
import { chineseNumber } from '../../nl/number.mjs';

const END = /截止|截稿|交稿|交件|期限|到期|死線|deadline|\bdue\b|要交|繳交/i, KINDS = ['task', 'project', 'event', 'record'];
const day = (v) => { const s = String(v?.start || v || ''); return /^\d{4}-\d\d-\d\d/.test(s) ? (s.length > 10 ? dateOf(s) : s) : null; };
/** 這一筆是哪一天到：資料庫的看名字像期限的日期欄，只有一個日期欄就用它 */
function endOf(o) {
  if (o.kind === 'event') return day(o.startAt); if (o.kind !== 'record') return day(o.due);
  const f = (store.peek(o.collectionId)?.fields || []).filter((x) => x.type === 'date'), own = f.filter((x) => END.test(x.name)); return (own.length ? own : f.length === 1 ? f : []).map((x) => day(o.props?.[x.id])).find(Boolean) || null;
}
const rank = (title, name) => (title === name ? 3 : title.includes(name) ? 2 : title.length > 2 && name.includes(title) ? 1 : 0), open = (o) => !(o.kind === 'task' && ['done', 'cancelled'].includes(o.status)) && !(o.kind === 'event' && o.status === 'cancelled');
/** 名稱最像的那幾筆 → [{ o, date }]，有日子的、還沒過的在前 */
export function duesNamed(name, { ai = false } = {}) {
  const q = foldText(String(name || '').replace(/^[「『《"\s]+|[」』》"\s]+$/g, '').trim()); if (q.length < 2) return [];
  const all = KINDS.flatMap((k) => store.all(k, { archived: false })).filter((o) => open(o) && (!ai || canShareWithAI(o))).map((o) => ({ o, r: rank(foldText(titleOf(o)), q) })).filter((x) => x.r), top = Math.max(0, ...all.map((x) => x.r)), now = today();
  const l = all.filter((x) => x.r === top).map(({ o }) => ({ o, date: endOf(o) })); return l.sort((a, b) => (b.date ? 1 : 0) - (a.date ? 1 : 0) || (b.date >= now ? 1 : 0) - (a.date >= now ? 1 : 0) || String(a.date).localeCompare(String(b.date)));
}
const kindOf = (o) => (o.kind === 'record' ? titleOf(store.peek(o.collectionId) || {}) || '資料' : o.exam ? '考試' : o.assignment ? '作業' : kindInfo(o.kind).name), left = (d) => { const n = diffDays(today(), d); return n > 0 ? `，還有 ${n} 天` : n === 0 ? '，就是今天' : `，過了 ${-n} 天`; };
const say = ({ o, date }) => `「${titleOf(o)}」${o.kind === 'event' ? '是' : ''}${fmtDate(date)}${o.kind === 'event' ? '' : '截止'}${left(date)}`;
export function whenDue({ name }, ctx) {
  const l = duesNamed(name, { ai: ctx?.source === 'ai' }), dated = l.filter((x) => x.date);
  if (dated.length) { const some = dated.slice(0, 4); return { message: some.map(say).join('；') + '。', ids: some.map((x) => x.o.id), open: routeOf(some[0].o), data: some.map((x) => ({ 名稱: titleOf(x.o), 種類: kindOf(x.o), 日期: x.date })) }; }
  if (l.length) return { message: `有${kindOf(l[0].o)}「${titleOf(l[0].o)}」，可是沒有寫是哪一天。打開它就能補上。`, ids: l.slice(0, 4).map((x) => x.o.id), open: routeOf(l[0].o) };
  return { message: `沒有寫「${name}」是哪一天。待辦、專案、日程、作業和資料庫都找過了。` };
}

// ---------- 認句子 ----------
const WHEN = '(?:什麼時候|甚麼時候|何時|哪一?天|幾月幾[號日]|幾號|星期幾|禮拜幾)', DUE = '(?:截止|截稿|交稿|交件|繳交|交出去|交|deadline)', PLAIN = /^(?:作業|報告|功課|考試|待辦|專案|任務|這個|那個|它|東西|日程|會議)$/;
const ASKS = [new RegExp(`^(.{2,24}?)(?:的|是|到底)?${WHEN}(?:之?前)?(?:要|該|得|會|才|就|可以|需要)*${DUE}(?:了)?$`, 'i'), new RegExp(`^(.{2,24}?)(?:的)?(?:截止|截稿|交稿|交件|繳交)(?:日期?|時間|期限)?(?:是|在|到)?${WHEN}$`, 'i'), new RegExp(`^(.{2,24}?)(?:的)?(?:期限|死線|deadline)(?:是|在|到)?${WHEN}$`, 'i'), /^(.{2,24}?)(?:還有|還剩|剩)(?:幾天|多久|多少天)(?:就)?(?:要|會)?(?:截止|截稿|交稿|交件|要交|交)$/];
export function matchDue(text) {
  const s = text.trim().replace(/[。？?！!\s]+$/, '').replace(/^(?:請問|想問|我想知道|幫我查一?下?|查一?下?|你知道|芝芝)+[，,\s]*/, ''), m = ASKS.map((re) => re.exec(s)).find(Boolean), name = m?.[1].replace(/^(?:我的|我們的|那個|這個)|(?:的|要|得|該|這個)$/g, '').trim();
  return name && name.length > 1 && !PLAIN.test(name) ? { args: { name }, score: 0.95 } : null;
}
const SEND = /^(?:寄|交|傳|送|繳|拿|發|貼|印)(?:給|到|去|出|回)/;
/** 「畢業專題截止前三天提醒我寄給老師」→ { base, days, what }。寄給誰沒說寄什麼，名稱就把那件事帶上 */
export function beforeDue(text) {
  const m = /^(?:在)?(.{2,20}?)(?:的)?(?:截止|截稿|交稿|交件|期限|到期|要交)(?:日期?|那天)?(?:的)?(?:之|以)?前\s*(\d{1,3}|[一兩二三四五六七八九十]{1,3})\s*(天|日|週|周|個?星期|個?禮拜)(?:的)?(?:早上|上午|中午|下午|晚上)?(?:就|要|先|再)*(?:提醒|叫|通知|記得)我?(?:要|記得|去)?(.{2,40})$/.exec(text.trim().replace(/[。.!！]+$/, '')); if (!m) return null;
  const days = (/\d/.test(m[2]) ? +m[2] : m[2] === '兩' ? 2 : chineseNumber(m[2])) * (/天|日/.test(m[3]) ? 1 : 7), what = m[4].trim(); return days > 0 ? { base: m[1].trim(), days, what: SEND.test(what) ? m[1].trim() + what : what } : null;
}
