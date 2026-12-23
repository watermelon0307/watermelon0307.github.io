// 時間投票的邏輯（不碰畫面）：找候選時間、排名、讀懂群組裡的回覆。
import { addDays, addMinutes, atISO, dateOf, timeOf } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';

const W = '日一二三四五六'; export const dayName = (d) => '週' + W[new Date(d + 'T12:00').getDay()];
export const SPANS = [{ id: 'noon', name: '中午', at: '12:00', min: 120 }, { id: 'pm', name: '下午', at: '14:00', min: 180 }, { id: 'night', name: '晚上', at: '18:30', min: 150 }, { id: 'day', name: '整天', at: null, min: 0 }];
export const ANSWERS = [{ id: 'y', name: '可以' }, { id: 'm', name: '勉強' }, { id: 'n', name: '不行' }];
export const slotLabel = (s) => { const d = dateOf(s.startAt), [, m, day] = d.split('-'); return `${+m}/${+day}（${dayName(d)[1]}）${s.allDay ? '整天' : timeOf(s.startAt)}`; };
export const makeSlot = (date, at, min = 120) => (at ? { id: 's' + shortId(5), startAt: atISO(date, at), endAt: addMinutes(atISO(date, at), min) } : { id: 's' + shortId(5), startAt: date, endAt: date, allDay: true });
const T = (iso) => new Date(iso.length === 10 ? iso + 'T00:00' : iso).getTime();
/** 這個時段我自己有什麼事。busy：[{ title, startAt, endAt, allDay }] */
export function clashOf(s, busy) { const a = T(s.startAt), b = s.allDay ? T(addDays(s.endAt, 1)) : T(s.endAt); return busy.filter((x) => !x.allDay && T(x.startAt) < b && T(x.endAt) > a).map((x) => x.title); }
export function candidates({ from, days = 14, spans = ['night'], which = 'all', busy = [], now = Date.now(), limit = 60 }) {
  const out = []; for (let i = 0; i < days && out.length < limit; i++) { const date = addDays(from, i), wd = new Date(date + 'T12:00').getDay(), rest = wd === 0 || wd === 6; if ((which === 'rest' && !rest) || (which === 'work' && rest)) continue; for (const id of spans) { const p = SPANS.find((x) => x.id === id), s = makeSlot(date, p.at, p.min); if (T(s.startAt) + (s.allDay ? 86400000 : 0) <= now) continue; const clash = clashOf(s, busy); out.push(clash.length ? { ...s, clash } : s); } } return out;
}
/** 大家的回覆：表單收到的加上自己登記的，同一個名字以比較晚的為準 */
const key = (n) => String(n || '').replace(/\s+/g, '').toLowerCase();
export function voters(votes = [], rows = []) {
  const m = new Map(); for (const r of [...rows].reverse()) if (r.answers?.when) m.set(key(r.answers.name || r.title), { name: r.answers.name || r.title, when: r.answers.when, note: r.answers.note, at: r.at });
  for (const v of votes) { const k = key(v.name), old = m.get(k); if (!old || (v.at || '') >= (old.at || '')) m.set(k, { ...old, ...v }); } return [...m.values()].sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0));
}
/** 最多人可以的排前面；一樣多時看不行的人少，再看誰先到 */
export function rank(slots, people) {
  return slots.map((slot) => { const by = (id) => people.filter((p) => p.when?.[slot.id] === id), y = by('y'), m = by('m'), n = by('n'); return { slot, y, m, n, score: y.length * 100 + m.length * 40 - n.length * 30 }; }).sort((a, b) => b.score - a.score || (a.slot.startAt < b.slot.startAt ? -1 : 1));
}
const NO = /不行|不能|沒空|無法|不可以|沒辦法|有事|✗|❌|x$/i, SOSO = /勉強|不一定|可能|看看|晚到|應該|△/, YES = /可以|都行|有空|OK|ok|沒問題|✓|✅|⭕|○/, ALL = /都可以|都行|都ok|全部|皆可|隨便/i;
const numbers = (s) => { const out = []; for (const m of s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).matchAll(/(\d{1,2})\s*(?:[-~～到至]\s*(\d{1,2}))?/g)) { const a = +m[1], b = m[2] ? +m[2] : a; for (let i = a; i <= b && i - a < 20; i++) out.push(i); } return out; };
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';
/** 群組裡的回覆 → [{ name, when }]。看得懂「小安：1、3 可以」「阿哲 都可以」「Mina：2 不行其他可以」，也會去掉聊天紀錄的時間 */
export function parseReplies(text, slots) {
  const out = []; for (let line of String(text).split(/\r?\n/)) {
    line = line.trim().replace(/^\[?(?:\d{4}[/.-]\d{1,2}[/.-]\d{1,2}\s*)?(?:上午|下午|AM|PM)?\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\]?\s*/i, '').replace(/[①-⑩]/g, (c) => ' ' + (CIRCLED.indexOf(c) + 1) + ' '); if (!line) continue;
    const m = /^([^：:\t\d]{1,20}?)\s*[：:\t]\s*(.+)$/.exec(line) || /^([^\s\d：:]{1,12})\s+(.+)$/.exec(line) || /^([^\s\d：:]{1,8}?)((?:\d|都可以|都行|都不行).*)$/.exec(line); if (!m) continue; const name = m[1].trim().replace(/^@/, ''), said = m[2], when = {};
    if (ALL.test(said) && !numbers(said).length) for (const s of slots) when[s.id] = 'y'; else if (/都(?:不行|沒空|不能)/.test(said) && !numbers(said).length) for (const s of slots) when[s.id] = 'n';
    else {
      // 一句可能有好幾段：「1、3 可以，2 勉強」。沒說好壞的號碼就是可以
      for (const part of said.split(/[，,；;。]|\s{2,}/).reduce((a, p) => (a.length && /^\s*\d[\d、\s]*$/.test(a.at(-1)) ? [...a.slice(0, -1), a.at(-1) + ' ' + p] : [...a, p]), [])) { const list = numbers(part), v = NO.test(part) ? 'n' : SOSO.test(part) ? 'm' : 'y'; for (const i of list) if (slots[i - 1]) when[slots[i - 1].id] = v; if (!list.length && /其他|其它|剩下/.test(part)) for (const s of slots) when[s.id] ??= v; }
      if (Object.keys(when).length && Object.values(when).every((v) => v === 'y')) for (const s of slots) when[s.id] ??= 'n';
    }
    if (Object.keys(when).length && (YES.test(said) || NO.test(said) || SOSO.test(said) || ALL.test(said) || /^[\d、,，\s\-~～]+$/.test(said))) out.push({ name, when });
  } return out;
}
