// 專案的計算：欄、標籤、檢查清單、進度、輪到誰、時間軸。只有計算，不碰畫面與網路（node 直接測）。
//
// 存法（一個鍵一個東西，兩個人同時加不會互蓋；同一個鍵才算衝突）
//   project.data  type 'novel|pic|game|plain' · unit 計量單位（'字'；空的＝不計量）· goal 目標 · from 開始那天
//                 l_<id> 欄 { n 名稱, t 色, o 順序, end 完成的那一欄 } · g_<id> 標籤 { n, t, o } · m_<人的編號> 成員 { r 分工, o }
//   project.due   預定完成
//   card          state＝在哪一欄 · duty 負責人 · due 期限 · data.from 開始那天（YYYY-MM-DD）· have／want 目前與目標字數
//                 k_<id> 檢查項 { t, d 做好了, o } · a_<id> 附件 { b 檔案, m 種類, n 名稱 } 或 { u 網址, n } · tags [id]
//   stone         里程碑：due、state 'done'
//   doc           data { app, item } 或 { u 網址 }
//   log           parent＝專案：進度記錄（data.t 'note|count|done|stone'、card、n）；parent＝卡片：留言（data.t 'say'）
import { dayGap, fromKey, dayKey } from '../social/time.mjs';

export const sid = (n = 5) => { let s = ''; for (const x of crypto.getRandomValues(new Uint8Array(n))) s += 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]; return s; };
const under = (data, head) => Object.entries(data || {}).filter(([k, v]) => k.startsWith(head) && v && typeof v === 'object').map(([k, v]) => ({ ...v, id: k.slice(head.length) })).sort((a, b) => (a.o ?? 0) - (b.o ?? 0) || (a.id < b.id ? -1 : 1));

const PLAIN = [{ id: 'a', n: '要做', t: 't7', o: 0 }, { id: 'b', n: '進行中', t: 't0', o: 1 }, { id: 'z', n: '完成', t: 't2', o: 9, end: true }];
/** 欄；一欄都不剩（或還沒同步完）時給預設的，畫面才不會空掉 */
export const lanes = (p) => { const l = under(p?.data, 'l_'); return l.length ? l : PLAIN; };
export const tags = (p) => under(p?.data, 'g_');
export const checks = (c) => under(c?.data, 'k_');
export const files = (c) => under(c?.data, 'a_');
/** 卡片在哪一欄：欄被刪掉的卡片放回第一欄，不會不見 */
export const laneOf = (c, list) => list.find((l) => l.id === c.state) || list[0];
export const done = (c, list) => !!laneOf(c, list)?.end;
export const nextLane = (c, list) => list[list.indexOf(laneOf(c, list)) + 1] || null;

/** 一張卡片做到哪（0–1）：字數、檢查清單，都沒有就看在第幾欄 */
export function portion(c, list) {
  if (done(c, list)) return 1; const k = checks(c);
  if (c.data.want > 0) return Math.min(1, (c.data.have || 0) / c.data.want);
  if (k.length) return k.filter((x) => x.d).length / k.length;
  const i = list.indexOf(laneOf(c, list)); return list.length > 1 ? i / (list.length - 1) : 0;
}
/** 整個專案：{ done, all, have, goal, part } */
export function whole(p, cards) {
  const l = lanes(p), have = cards.reduce((n, c) => n + (c.data.have || 0), 0), goal = +p.data.goal || cards.reduce((n, c) => n + (c.data.want || 0), 0), end = cards.filter((c) => done(c, l)).length;
  return { done: end, all: cards.length, have, goal, part: p.data.unit && goal ? Math.min(1, have / goal) : cards.length ? end / cards.length : 0 };
}
/** 現在最該做的：我負責、還沒完成；過期與最近到期的先，再看誰離完成最近 */
export function turn(p, cards, me) {
  const l = lanes(p), at = (c) => l.indexOf(laneOf(c, l));
  return cards.filter((c) => c.duty === me && !done(c, l)).sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || at(b) - at(a) || a.pos - b.pos);
}
/** 成員：加進來的人，還有手上有卡片的人 → [{ id, role 分工, in 是不是加進來的, now 還沒完成幾張, end 完成幾張 }] */
export function crew(p, cards) {
  const l = lanes(p), m = new Map(under(p?.data, 'm_').map((x) => [x.id, { id: x.id, role: String(x.r || ''), o: x.o, in: true, now: 0, end: 0 }]));
  for (const c of cards) if (c.duty) { const x = m.get(c.duty) || { id: c.duty, role: '', in: false, now: 0, end: 0 }; m.set(c.duty, x); x[done(c, l) ? 'end' : 'now']++; }
  return [...m.values()];
}
export const byLane = (p, cards) => { const l = lanes(p), m = new Map(l.map((x) => [x.id, []])); for (const c of cards) m.get(laneOf(c, l).id).push(c); return l.map((x) => ({ ...x, items: m.get(x.id) })); };

export const count = (n) => { const x = Math.round((+n || 0) * 10) / 10; return x.toLocaleString('en-US'); };
/** 目標這種大數字唸得出來：100000 → 10 萬 */
export const goalText = (n) => (n >= 10000 && n % 1000 === 0 ? n / 10000 + ' 萬' : count(n));
/** 期限離今天幾天 → { text, late, soon } */
export function until(due, now = Date.now(), over = false) {
  if (due == null) return null; const d = dayGap(due, now), t = new Date(due), date = (t.getFullYear() === new Date(now).getFullYear() ? '' : t.getFullYear() + '/') + (t.getMonth() + 1) + '/' + t.getDate();
  if (over) return { text: date, days: d, date }; return { text: d < 0 ? '晚了 ' + -d + ' 天' : d === 0 ? '今天' : d === 1 ? '明天' : d < 14 ? '剩 ' + d + ' 天' : date, late: d < 0, soon: d >= 0 && d <= 2, days: d, date };
}

// ---------- 里程碑那條線 ----------
/** 開始到最後一個里程碑：每個點在線上的位置（0–1）與今天在哪。兩個點太近就推開，字才不會疊 */
export function ribbon(p, stones, now, gap = 0.16) {
  const list = [...stones].filter((s) => s.due).sort((a, b) => a.due - b.due); if (!list.length) return null;
  const from = Math.min(fromKey(p.data.from) || p.made, list[0].due), to = Math.max(list[list.length - 1].due, from + 864e5), at = (t) => Math.max(0, Math.min(1, (t - from) / (to - from)));
  const next = list.find((s) => s.state !== 'done') || null, dots = list.map((s) => ({ s, x: at(s.due), done: s.state === 'done', next: s === next }));
  for (let i = dots.length - 2; i >= 0; i--) dots[i].x = Math.min(dots[i].x, dots[i + 1].x - gap);
  if (dots[0].x < 0) { const k = 1 / (1 - dots[0].x); for (const d of dots) d.x = 1 - (1 - d.x) * k; }
  return { from, to, now: at(now), dots, next };
}
/** 點下面的名字放哪：盡量在自己那個點的正下方，會撞到就往旁邊讓，還是放不下才用「…」。
 *  tips＝[{ x, name, note }]（照 x 由小到大）；回傳加上 left、w（都是 0–1）、side（貼在哪一邊）。寬度照最窄的手機估 */
export function tips(list, wide = 320) {
  const n = list.length, G = .025, most = (1 - G * (n - 1)) / n, em = (t) => [...String(t || '')].reduce((k, c) => k + (c.charCodeAt(0) < 0x2e80 ? .6 : 1), 0);
  const w = list.map((d) => Math.min(most, Math.max(em(d.name) * 14.5, em(d.note) * 12.5) / wide + .02)), at = list.map((d, i) => Math.max(0, Math.min(1 - w[i], d.x - w[i] / 2)));
  for (let i = 1; i < n; i++) at[i] = Math.max(at[i], at[i - 1] + w[i - 1] + G);
  for (let i = n - 1, end = 1; i >= 0; i--) { at[i] = Math.max(0, Math.min(at[i], end - w[i])); end = at[i] - G; }
  return list.map((d, i) => { const l = at[i] < .004, r = at[i] + w[i] > .996; return { ...d, left: at[i], w: w[i], side: l && (!r || d.x < .5) ? 'start' : r ? 'end' : '' }; });
}

// ---------- 時間軸 ----------
const DAY = 864e5, day0 = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }, plus = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
export const spanOf = (c) => { if (c.due == null) return null; const f = fromKey(c.data.from), a = Number.isNaN(f) ? Math.min(day0(c.made), day0(c.due)) : Math.min(f, day0(c.due)); return [a, day0(c.due)]; };
/** { from, days, today, months:[{ i, n, label }], ticks:[{ i, d }], rows:[{ c, a, n, lane }], stones:[{ s, i }], loose:[沒有期限的] }；i＝第幾天 */
export function timeline(p, cards, stones, now) {
  const l = lanes(p), rows = [], loose = [], today0 = day0(now); let lo = plus(today0, -7), hi = plus(today0, 21);
  for (const c of cards) { const s = spanOf(c); if (!s) { if (!done(c, l)) loose.push(c); continue; } rows.push({ c, s, lane: laneOf(c, l), done: done(c, l) }); lo = Math.min(lo, plus(s[0], -2)); hi = Math.max(hi, plus(s[1], 4)); }
  const flags = stones.filter((s) => s.due); for (const s of flags) { lo = Math.min(lo, plus(s.due, -2)); hi = Math.max(hi, plus(s.due, 6)); }
  lo = Math.max(lo, plus(today0, -400)); hi = Math.min(hi, plus(today0, 800));
  const from = plus(lo, -((new Date(lo).getDay() + 6) % 7)), days = Math.round((day0(hi) - from) / DAY) + 1, at = (t) => Math.max(0, Math.min(days - 1, Math.round((day0(t) - from) / DAY)));
  const months = [], ticks = [];
  for (let i = 0; i < days; i++) { const d = new Date(plus(from, i)); if (!i || d.getDate() === 1) { if (months.length) months.at(-1).n = i - months.at(-1).i; months.push({ i, n: days - i, label: (d.getMonth() ? '' : d.getFullYear() + ' 年 ') + (d.getMonth() + 1) + ' 月' }); } if (d.getDay() === 1) ticks.push({ i, d: d.getDate() }); }
  rows.sort((a, b) => a.done - b.done || a.s[0] - b.s[0] || a.s[1] - b.s[1]);
  return { from, days, today: at(now), months, ticks, rows: rows.map((r) => ({ c: r.c, lane: r.lane, done: r.done, a: at(r.s[0]), n: at(r.s[1]) - at(r.s[0]) + 1 })), stones: flags.map((s) => ({ s, i: at(s.due) })).sort((a, b) => a.i - b.i), loose };
}

// ---------- 進度記錄 ----------
export function week(logs, now) { const t = now - 7 * DAY, l = logs.filter((x) => x.made > t); return { n: l.reduce((a, x) => a + (x.data.t === 'count' || x.data.t === 'note' ? +x.data.n || 0 : 0), 0), done: l.filter((x) => x.data.t === 'done').length, notes: l.filter((x) => x.data.t === 'note').length }; }
export function byDay(logs) { const m = new Map(); for (const x of [...logs].sort((a, b) => b.made - a.made)) { const k = dayKey(x.made); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [...m.entries()].map(([k, items]) => ({ k, at: fromKey(k), items })); }

// ---------- 範本 ----------
const L = (...list) => Object.fromEntries(list.map(([id, n, t, end], i) => ['l_' + id, { n, t, o: i, ...(end ? { end: true } : {}) }]));
const G = (...list) => Object.fromEntries(list.map(([id, n, t], i) => ['g_' + id, { n, t, o: i }]));
export const KINDS = {
  novel: { name: '小說', line: '章節・字數・校稿', hint: '小說名稱', data: { type: 'novel', unit: '字', goal: 100000, ...L(['a', '大綱', 't7'], ['b', '草稿', 't0'], ['c', '修稿', 't4'], ['z', '完稿', 't2', true]) }, last: '完稿' },
  pic: { name: '插畫', line: '草稿・線稿・上色', hint: '畫集或企劃名稱', data: { type: 'pic', ...L(['a', '草稿', 't7'], ['b', '線稿', 't0'], ['c', '上色', 't3'], ['z', '完成', 't2', true]) }, last: '交稿' },
  game: { name: '遊戲企劃', line: '劇本・美術・程式', hint: '遊戲名稱', data: { type: 'game', ...L(['a', '點子', 't7'], ['b', '製作中', 't0'], ['c', '測試', 't1'], ['z', '完成', 't2', true]), ...G(['s', '劇本', 't4'], ['p', '美術', 't3'], ['c', '程式', 't0'], ['m', '音樂', 't6'], ['d', '企劃', 't1']) }, last: '試玩版' },
  plain: { name: '一般專案', line: '自訂欄與卡片', hint: '專案名稱', data: { type: 'plain', ...L(['a', '要做', 't7'], ['b', '進行中', 't0'], ['z', '完成', 't2', true]) }, last: '完成' }
};
const NUM = '一二三四五六七八九十';
export const chapter = (i) => { const n = i + 1; return '第' + (n <= 10 ? NUM[n - 1] : n < 20 ? '十' + NUM[n - 11] : NUM[Math.floor(n / 10) - 1] + '十' + (n % 10 ? NUM[(n % 10) - 1] : '')) + '章'; };
