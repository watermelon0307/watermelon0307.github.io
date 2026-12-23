// 會議的規則（純函式，Node 也能跑）：時間怎麼算、議程怎麼讀、投票怎麼數、紀錄怎麼寫成一篇字。
//
// 一場會議＝{ title, goal, startAt, endAt, place, url, eventKey, people, agenda, prep, state, clock, entries, polls, asks, boardId, rec, recordings, minutes, review, prevId, nextId }
//   state    plan 還沒開｜live 正在開｜done 開完了
//   agenda   [{ id, title, minutes 排幾分鐘, extra 臨時加的, spent 談了幾毫秒, who, done }]
//   clock    { item 正在談哪一項, since 從哪一刻開始走，null＝暫停 }　只記時刻，所以換頁、重新打開都不會亂
//   entries  [{ id, type: note｜decision｜action, text, why, who, due, taskId, item, at }]
//   polls    [{ id, q, options: [{ id, text }], votes: [{ o: [選項], k }], open }]　k 是隨機碼，只用來讓同一支手機改票
//   asks     [{ id, text, done }]　不記名字，也不記時間
import { toISO, fmtRelDay, fmtDate, fmtShort, timeOf } from '../../core/time.mjs';

export const MIN = 60000;
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []), str = (v) => String(v ?? '').trim();
export const agendaOf = (m) => list(m?.agenda), entriesOf = (m) => list(m?.entries), pollsOf = (m) => list(m?.polls), asksOf = (m) => list(m?.asks), peopleOf = (m) => list(m?.people), prepOf = (m) => list(m?.prep), recsOf = (m) => list(m?.recordings);
export const ofType = (m, type) => entriesOf(m).filter((e) => e.type === type), stateOf = (m) => (['live', 'done'].includes(m?.state) ? m.state : 'plan');

// ---------- 時間 ----------
export const lengthOf = (a) => Math.max(1, (+a.minutes || 5) + (+a.extra || 0));
export const totalOf = (m) => agendaOf(m).reduce((n, a) => n + lengthOf(a), 0);
export const spentOf = (m, a, now) => (+a.spent || 0) + (m.clock?.item === a.id && m.clock.since ? Math.max(0, now - m.clock.since) : 0);
export const leftOf = (m, a, now) => lengthOf(a) * MIN - spentOf(m, a, now);
export const currentOf = (m) => agendaOf(m).find((a) => a.id === m?.clock?.item) || null;
/** 接下來談哪一項：往後找，後面都談完了再回頭找跳過的 */
export const upNext = (m) => { const l = agendaOf(m), i = l.findIndex((a) => a.id === m.clock?.item); return l.slice(i + 1).find((a) => !a.done) || l.slice(0, Math.max(0, i)).find((a) => !a.done) || null; };
/** 剩下的都照排的時間談，幾點會結束 */
export const endsAt = (m, now) => now + agendaOf(m).filter((a) => !a.done).reduce((n, a) => n + Math.max(0, leftOf(m, a, now)), 0);

// 把正在走的時間收進那一項。每次換項目、暫停、結束都先做這一步
const settle = (m, now) => agendaOf(m).map((a) => (a.id === m.clock?.item ? { ...a, spent: spentOf(m, a, now) } : a));
export const startClock = (m, now) => ({ state: 'live', startedAt: m.startedAt || toISO(new Date(now)), endedAt: null, clock: { item: agendaOf(m).find((a) => !a.done)?.id || null, since: now } });
export const goTo = (m, id, now) => ({ agenda: settle(m, now).map((a) => (a.id === id ? { ...a, done: false } : a.id === m.clock?.item ? { ...a, done: true } : a)), clock: { item: id, since: now } });
export const holdClock = (m, now) => ({ agenda: settle(m, now), clock: { ...m.clock, since: null } });
export const runClock = (m, now) => ({ clock: { item: m.clock?.item || agendaOf(m).find((a) => !a.done)?.id || null, since: now } });
export const moreTime = (m, id, min = 5) => ({ agenda: agendaOf(m).map((a) => (a.id === id ? { ...a, extra: (+a.extra || 0) + min } : a)) });
export const endClock = (m, now) => ({ state: 'done', endedAt: toISO(new Date(now)), agenda: settle(m, now).map((a) => (a.id === m.clock?.item ? { ...a, done: true } : a)), clock: null });

const ms = (v) => { const t = Date.parse(v); return Number.isFinite(t) ? t : 0; };
/** 最後一次有動靜是什麼時候 */
export const lastSign = (m) => Math.max(ms(m.startedAt), +m.clock?.since || 0, ...entriesOf(m).map((e) => ms(e.at)));
/** 忘了按結束：很久沒動靜，而且早就超過排的時間 */
export const forgotten = (m, now) => stateOf(m) === 'live' && !!m.clock?.since && now - lastSign(m) > Math.max(2 * 60, 2 * (currentOf(m) ? lengthOf(currentOf(m)) : 60)) * MIN;

// ---------- 議程：一行一項 ----------
const BULLET = /^\s*(?:[-*・•‧●○]|\(?[0-9０-９]{1,2}[.)、．）]|[（(]?[一二三四五六七八九十]{1,3}[、）)])\s*/, NUM = { 一: 1, 兩: 2, 半: 0.5 };
const TIMES = [[/[（(\[]?\s*(\d{1,3})\s*(?:分鐘|分|mins?\b)\s*[）)\]]?(?=\s|$|[，,、@＠])/i, (n) => +n], [/[（(]?\s*(半)個?小時\s*[）)]?/, () => 30], [/[（(]?\s*(\d(?:\.5)?|一|兩)\s*個?小時\s*[）)]?/, (n) => Math.round((NUM[n] || +n) * 60)]];
export function readAgenda(text, { minutes = 10 } = {}) {
  return str(text).split(/\n+/).map((line) => {
    let t = line.replace(BULLET, ''), min = null, who = '';
    for (const [re, to] of TIMES) t = t.replace(re, (all, n) => { if (min !== null) return all; min = to(n); return ' '; });
    t = t.replace(/[@＠]([^\s@，,、]{1,12})/, (all, n) => { who = n; return ' '; });
    return { title: t.replace(/\s+/g, ' ').replace(/^[，,、\s]+|[，,、：:\s]+$/g, '').slice(0, 120), minutes: Math.min(600, Math.max(1, min ?? minutes)), who };
  }).filter((a) => a.title);
}
/** 幾種常開的會：先放好議程，再改成自己的 */
export const SHAPES = [
  { id: 'week', name: '週會', icon: 'calendar-days', goal: '知道彼此在做什麼，把卡住的事解開', items: [['上次說好的事', 5], ['每個人的進度', 20], ['卡住的地方', 15], ['下週先做什麼', 10]] },
  { id: 'decide', name: '做決定', icon: 'scale', goal: '選出一個做法，並且寫下原因', items: [['要決定的是什麼', 5], ['有哪些做法', 15], ['各自的好處和代價', 20], ['決定與原因', 10]] },
  { id: 'ideas', name: '想點子', icon: 'lightbulb', goal: '先多想，再挑三個來試', items: [['題目與限制', 5], ['各自寫下點子', 10], ['輪流講、不批評', 20], ['挑出要試的', 10]] },
  { id: 'one', name: '一對一', icon: 'messages-square', goal: '聽對方最近怎麼樣、需要什麼幫忙', items: [['最近怎麼樣', 10], ['對方想談的', 15], ['需要什麼幫忙', 10], ['下次之前', 5]] },
  { id: 'review', name: '回顧', icon: 'history', goal: '留下做得好的，換掉沒用的', items: [['做得好的', 10], ['不順的地方', 15], ['為什麼會這樣', 10], ['下次要改什麼', 10]] }
];

// ---------- 投票 ----------
export function tally(p) {
  const votes = list(p?.votes), rows = list(p?.options).map((o) => ({ ...o, n: votes.filter((v) => [].concat(v.o || []).includes(o.id)).length })), top = Math.max(0, ...rows.map((r) => r.n));
  return { total: votes.length, rows, top, win: top ? rows.filter((r) => r.n === top) : [] };
}
/** 投一票。同一個 k 再投一次就是改票；選項不在裡面的不算 */
export function castVote(p, picks, k) {
  const can = new Set(list(p.options).map((o) => o.id)), o = [...new Set([].concat(picks))].filter((x) => can.has(x)).slice(0, p.multi ? 99 : 1);
  return !p.open || !o.length ? p : { ...p, votes: [...list(p.votes).filter((v) => v.k !== k), { o, k }] };
}
export function pollLine(p) {
  const t = tally(p), names = t.win.map((w) => w.text).join('、'); if (!t.total) return `${p.q}：沒有人投`;
  return t.win.length > 1 ? `${p.q}：${names} 一樣多，各 ${t.top} 票（${t.total} 人投）` : `${p.q}：${names}，${t.top} 票（${t.total} 人投）`;
}
/** 問題照隨機碼排，不照送出的順序，才猜不出是誰寫的 */
export const shuffled = (asks) => [...asks].sort((a, b) => !!a.done - !!b.done || (a.id < b.id ? -1 : 1));

// ---------- 寫成一篇字 ----------
export const sayWhen = ({ startAt, endAt }) => (startAt ? `${fmtRelDay(startAt)}${timeOf(startAt) ? ` ${timeOf(startAt)}${endAt && timeOf(endAt) ? `–${timeOf(endAt)}` : ''}` : ''}` : '');
const fullWhen = ({ startAt, endAt }) => (startAt ? `${fmtDate(startAt)}${timeOf(startAt) ? ` ${timeOf(startAt)}${endAt && timeOf(endAt) ? `–${timeOf(endAt)}` : ''}` : ''}` : '');
const line = (l, end = '。') => (l.length ? l.map((t) => str(t).trim().replace(/[。；;，,.]+$/, '')).filter(Boolean).join('；') + end : '');
/** 沒有模型時的草稿：把記下的決定、分工、還沒答案的問題排成幾句話 */
export function plainRecap(m, actions = ofType(m, 'action')) {
  const decided = ofType(m, 'decision').map((e) => e.text).filter(Boolean), todo = actions.filter((a) => a.text && !a.done), open = asksOf(m).filter((a) => !a.done && a.text).map((a) => a.text), voted = pollsOf(m).filter((p) => !p.open && tally(p).total && !decided.some((d) => same(d, p.q) || tally(p).win.some((w) => str(d).includes(w.text)))).map(pollLine);
  return [decided.length && `決定：${line(decided)}`, voted.length && `投票：${line(voted)}`, todo.length && `接下來：${line(todo.map((a) => sayAction({ ...a, who: '', text: (a.who || '') + a.text })))}`, open.length && `還沒有答案：${line(open, '')}`].filter(Boolean).join('\n');
}
export const sayAction = (a) => `${a.who ? `${a.who}：` : ''}${a.text}${a.due ? `（${fmtShort(a.due)} 前）` : ''}`;
/** 會議紀錄。actions 給的是合併過待辦的清單；md：要不要用 Markdown 的標題 */
export function recap(m, { when = m, actions = ofType(m, 'action'), md = false, notes = false } = {}) {
  const out = [], part = (name, lines) => { const l = lines.filter(Boolean); if (l.length) out.push(`${md ? '## ' : ''}${name}\n${l.join('\n')}`); }, dot = md ? '- ' : '・', people = peopleOf(m).map((p) => p.name).filter(Boolean);
  part(md ? '這場會議' : '', [fullWhen(when) && `${md ? dot : ''}時間：${fullWhen(when)}`, when.place && `${md ? dot : ''}地點：${when.place}`, people.length && `${md ? dot : ''}參加：${people.join('、')}`, m.goal && `${md ? dot : ''}目的：${m.goal}`]);
  part('重點', [str(m.minutes?.text)]);
  part('決定', ofType(m, 'decision').map((d, i) => `${i + 1}. ${d.text}${d.why ? `\n${md ? '   ' : '　'}原因：${d.why}` : ''}`));
  part('要做的事', actions.map((a) => `${md ? `- [${a.done ? 'x' : ' '}] ` : dot}${sayAction(a)}`));
  part('投票', pollsOf(m).filter((p) => list(p.votes).length).map((p) => dot + pollLine(p)));
  part('還沒有答案的問題', asksOf(m).filter((a) => !a.done).map((a) => dot + a.text));
  if (notes) part('過程', entriesOf(m).filter((e) => e.type === 'note').map((e) => dot + e.text));
  return out.join('\n\n').trim();
}
/** 給搜尋用的全部文字 */
export const wordsOf = (m) => [m.title, m.goal, m.place, ...peopleOf(m).map((p) => p.name), ...agendaOf(m).map((a) => a.title), ...entriesOf(m).flatMap((e) => [e.text, e.why, e.who]), ...pollsOf(m).map((p) => p.q), ...asksOf(m).map((a) => a.text), m.minutes?.text].map(str).filter(Boolean).join('\n');
/** 拿去整理重點的原文：打字記的，加上錄音的逐字稿 */
export const sourceText = (m, heard = [], all = true) => [...entriesOf(m).filter((e) => e.text && (all || e.type === 'note')).map((e) => ({ note: '', decision: '決定', action: '要做的事：' }[e.type] ?? '') + (e.type === 'action' ? sayAction(e) : e.text)), ...heard.map((x) => x.text)].map((t) => str(t).replace(/[。.]?$/, '。')).join('\n');
const flat = (t) => str(t).replace(/[\s，。、；：:,.!?！？「」『』（）()]/g, '');
/** 整理出來的跟已經記下的是不是同一件 */
export const same = (a, b) => { const x = flat(a), y = flat(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)))); };
