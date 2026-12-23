// 共同日程的算法：重複的活動展開成一次一次、時間怎麼寫、誰回覆了什麼。沒有 DOM，Node 也能跑。
//
//   活動 x（伺服器的 warmth_mini_items）：due 開始（毫秒）· data.end 結束（ISO）· data.allDay＋data.start／data.end（日期字串）
//     data.tz 活動當地的時區 · data.repeat 'week'|'month'|'year'＋stop（最後一天）＋skip（這幾次取消）· data.remind 幾分鐘前
//     data.place · data.cap 名額 · data.who 只問這幾個人 · data.msg 從哪一則訊息來的 · data.moved 改過時間
//     state ''＝在日程裡、'ask'＝還在等確認（不能當成日程）、'canceled'＝取消了
//   回覆是標記 join：{ s:'yes'|'maybe'|'no'|'alt', t:想改成的時間, r:我的提醒, not:[這幾次不去], stale:時間改過要再確認 }
//
// 重複的算法跟伺服器的 warmth_link__cal_next 一定要一樣：照「活動當地的時鐘」往後推，日光節約不會差一小時，31 號遇到小月是月底。
import { clock as clock24, dayKey, fromKey, weekShort, dayGap } from '../social/time.mjs';

const DAY = 864e5, two = (n) => String(n).padStart(2, '0');
export const here = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei'; } catch { return 'Asia/Taipei'; } };

// ---------- 時區 ----------
// 當地時鐘用「假裝是 UTC 的毫秒」表示，加減天數、月份才不會被日光節約影響
const fmts = new Map();
const fmt = (tz) => { let f = fmts.get(tz); if (!f) { try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }); } catch { f = fmt('Asia/Taipei'); } fmts.set(tz, f); } return f; };
export function wall(t, tz) { const p = {}; for (const x of fmt(tz).formatToParts(t)) p[x.type] = +x.value; return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second); }
export function real(w, tz) { let t = w; for (let i = 0; i < 3; i++) { const n = w - (wall(t, tz) - t); if (n === t) break; t = n; } return t; }
const wkey = (w) => new Date(w).toISOString().slice(0, 10);
const unkey = (k) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
function step(w, rep, k) {
  if (rep === 'week') return w + k * 7 * DAY;
  const d = new Date(w), n = d.getUTCFullYear() * 12 + d.getUTCMonth() + k * (rep === 'year' ? 12 : 1), y = Math.floor(n / 12), m = n - y * 12;
  return Date.UTC(y, m, Math.min(d.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) + (w % DAY + DAY) % DAY;
}

// ---------- 一次一次 ----------
/** 活動在 [from, to) 之間的每一次：{ x, id, at, end, allDay, key, first, last }。
    key＝活動當地的日期（skip、not 用它）；first／last＝在這台裝置的月曆上從哪一天到哪一天 */
export function times(x, from, to, most = 400) {
  const d = x.data || {}, rep = ['week', 'month', 'year'].includes(d.repeat) ? d.repeat : '', out = [], allDay = !!d.allDay, tz = d.tz || here();
  const base = allDay ? unkey(d.start) : x.due == null ? NaN : wall(x.due, tz); if (Number.isNaN(base)) return out;
  const len = allDay ? (d.end ? Math.max(0, unkey(d.end) - base) : 0) : d.end ? Math.max(0, Date.parse(d.end) - x.due) : 0;
  const at = (w) => (allDay ? fromKey(wkey(w)) : rep ? real(w, tz) : x.due);
  let k = 0;
  if (rep) { const f = new Date(from - len), b = new Date(base), span = rep === 'week' ? (from - len - at(base)) / (7 * DAY) : (f.getUTCFullYear() - b.getUTCFullYear()) * (rep === 'year' ? 1 : 12) + (rep === 'year' ? 0 : f.getUTCMonth() - b.getUTCMonth()); k = Math.max(0, Math.floor(span) - 1); }
  for (let n = 0; n < 2000 && out.length < most; n++, k++) {
    const w = rep ? step(base, rep, k) : base, key = wkey(w); if (rep && d.stop && key > d.stop) break;
    const a = at(w), e = allDay ? fromKey(wkey(w + len)) : len ? a + len : null; if (a >= to) break;
    const over = allDay ? e + DAY : e ?? a + 1;
    if (over > from && !d.skip?.includes(key)) out.push({ x, id: x.id + ':' + key, at: a, end: e, allDay, key, first: dayKey(a), last: allDay ? dayKey(e) : dayKey(e ? Math.max(a, e - 1) : a) });
    if (!rep) break;
  }
  return out;
}
/** 從 t 開始的下一次（正在進行的也算）；沒有了回 null */
export const nextOf = (x, t = Date.now()) => times(x, t, t + 800 * DAY, 1)[0] || null;
/** 用在活動頁：指定的那一次、下一次，或最後一次 */
export const pick = (x, key, t = Date.now()) => (key && times(x, fromKey(key) - 2 * DAY, fromKey(key) + 3 * DAY).find((o) => o.key === key)) || nextOf(x, t) || times({ ...x, data: { ...x.data, repeat: null } }, 0, 9e15)[0] || null;
export const byTime = (a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0)) || a.at - b.at || (a.id < b.id ? -1 : 1);

// ---------- 怎麼寫 ----------
/** 下午 3:00、晚上 7:30、中午 12:00 */
export const clock = (t) => { const d = new Date(t), hh = d.getHours(); return (hh < 5 ? '凌晨' : hh < 12 ? '上午' : hh === 12 ? '中午' : hh < 18 ? '下午' : '晚上') + ' ' + (hh > 12 ? hh - 12 : hh) + ':' + two(d.getMinutes()); };
const year = (d) => (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + ' 年 ');
/** 12 月 26 日（六） */
export const dateLine = (t) => { const d = new Date(t); return year(d) + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日（' + weekShort(t) + '）'; };
export const dateShort = (t) => { const d = new Date(t); return (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '年') + (d.getMonth() + 1) + '月' + d.getDate() + '日（' + weekShort(t) + '）'; };
/** 下午 3:00 – 5:00；整天；跨日的另外寫出哪一天 */
export function timeLine(o) {
  if (o.allDay) return o.last !== o.first ? '到 ' + dateLine(o.end) : '整天';
  if (!o.end) return clock(o.at);
  const a = clock(o.at), b = clock(o.end); if (o.last !== o.first && o.end - o.at > 12 * 36e5) return a + ' – ' + dateShort(o.end) + b;
  return a + ' – ' + (a.slice(0, 2) === b.slice(0, 2) ? b.slice(3) : b);
}
export const whenLine = (o) => dateLine(o.at) + (o.allDay ? (o.last !== o.first ? ' – ' + dateShort(o.end) : '整天') : timeLine(o));
export const REPEAT = { week: '每週', month: '每月', year: '每年' };
export function repeatLine(x) {
  const d = x.data || {}; if (!REPEAT[d.repeat]) return '';
  const t = d.allDay ? fromKey(d.start) : x.due, a = new Date(t);
  return (d.repeat === 'week' ? '每週' + weekShort(t) : d.repeat === 'month' ? '每月 ' + a.getDate() + ' 日' : '每年 ' + (a.getMonth() + 1) + ' 月 ' + a.getDate() + ' 日') + (d.stop ? '，到 ' + dateShort(fromKey(d.stop)) : '');
}
export const REMIND = [[null, '不提醒'], [0, '準時'], [10, '10 分鐘前'], [30, '30 分鐘前'], [60, '1 小時前'], [180, '3 小時前'], [1440, '1 天前'], [10080, '1 週前']];
export const REMIND_DAY = [[null, '不提醒'], [-540, '當天上午 9:00'], [180, '前一天晚上 9:00'], [900, '前一天上午 9:00'], [9540, '1 週前']];
export function remindLine(r, allDay) {
  if (r == null || r === false) return '不提醒';
  const hit = (allDay ? REMIND_DAY : REMIND).find((x) => x[0] === r); if (hit) return hit[1];
  return r % 1440 === 0 ? r / 1440 + ' 天前' : r % 60 === 0 ? r / 60 + ' 小時前' : r + ' 分鐘前';
}
/** 活動當地的時間跟這裡不一樣時才寫：紐約 上午 9:00 */
export function zoneLine(x, at) {
  const d = x.data || {}; if (d.allDay || !d.tz) return ''; const a = wall(at, d.tz), b = wall(at, here()); if (a === b) return '';
  const w = new Date(a), hh = w.getUTCHours(), g = Math.round((Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()) - unkey(dayKey(at))) / DAY);
  return zoneName(d.tz) + ' ' + (g ? (g < 0 ? '前一天' : '隔天') + ' ' : '') + two(hh) + ':' + two(w.getUTCMinutes());
}
export const ZONES = [['Asia/Taipei', '台北'], ['Asia/Hong_Kong', '香港'], ['Asia/Shanghai', '上海'], ['Asia/Macau', '澳門'], ['Asia/Tokyo', '東京'], ['Asia/Seoul', '首爾'], ['Asia/Singapore', '新加坡'], ['Asia/Kuala_Lumpur', '吉隆坡'], ['Asia/Bangkok', '曼谷'], ['Asia/Ho_Chi_Minh', '胡志明市'], ['Asia/Kolkata', '新德里'], ['Asia/Dubai', '杜拜'], ['Europe/London', '倫敦'], ['Europe/Paris', '巴黎'], ['Europe/Berlin', '柏林'], ['America/New_York', '紐約'], ['America/Chicago', '芝加哥'], ['America/Denver', '丹佛'], ['America/Los_Angeles', '洛杉磯'], ['America/Vancouver', '溫哥華'], ['America/Toronto', '多倫多'], ['Australia/Sydney', '雪梨'], ['Pacific/Auckland', '奧克蘭'], ['UTC', '世界標準時間']];
export const zoneName = (tz) => ZONES.find((z) => z[0] === tz)?.[1] || String(tz || '').split('/').pop().replace(/_/g, ' ');

// ---------- 回覆 ----------
export const said = (x, pid) => (x?.marks || []).find((m) => m.k === 'join' && m.p === pid)?.v || null;
export const SAY = { yes: '會到', maybe: '再說', no: '不會', alt: '想改時間' };
export const SAY_ASK = { yes: '可以', maybe: '再說', no: '不行', alt: '想改時間' };
/** 要問誰：指定的人，或現在在聊天室裡的每個人 */
export const asked = (room, x) => (Array.isArray(x.data?.who) ? room.people.filter((p) => x.data.who.includes(p.id)) : room.people);
/** 分好類的名單：{ yes, wait（候補）, maybe, no, alt, none（還沒回覆或要再確認） }，每個人是 { p, v, at } */
export function roll(room, x, key) {
  const out = { yes: [], wait: [], maybe: [], no: [], alt: [], none: [] }, seen = new Set(), here = new Set(room.people.map((p) => p.id)), cap = x.data?.cap || Infinity;
  const said = (x.marks || []).filter((m) => m.k === 'join' && here.has(m.p)).sort((a, b) => a.at - b.at); let n = 0;
  for (const m of said) { seen.add(m.p); const s = m.v?.s, seat = s === 'yes' ? ++n : 0; (m.v?.stale ? out.none : key && s === 'yes' && m.v.not?.includes(key) ? out.no : seat > cap ? out.wait : out[s] || out.none).push({ p: m.p, v: m.v, at: m.at }); }
  for (const p of asked(room, x)) if (!seen.has(p.id)) out.none.push({ p: p.id, v: null });
  return out;
}
/** 這個約定是不是在等我：還沒回覆，或時間改過要再說一次 */
export const waitsMe = (room, x, me) => { if (x.state === 'canceled') return false; const v = said(x, me); if (v) return !!v.stale; return x.state === 'ask' ? asked(room, x).some((p) => p.id === me) : false; };
export { clock24, dayGap };
