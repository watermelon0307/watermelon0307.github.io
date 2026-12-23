// 反向排程：給截止日和一共要多久，算出每天要做多少；排不下就直接說差幾小時，並給三條路。
import { store } from '../../core/store.mjs';
import { today, addDays, diffDays, timeOf, addMinutes, fmtDuration } from '../../core/time.mjs';
import { roomOn, energyAt, prefs } from './days.mjs';
import { toDay } from './periods.mjs';

const STEP = 5, MIN_BLOCK = 25, MAX_BLOCK = 120;
/** 把工作量平均倒進每一天的空位：空位少的日子裝滿為止，其他天一起分。純計算 → 每天幾分鐘 */
export function level(rooms, need) {
  const out = rooms.map(() => 0); let left = Math.min(need, rooms.reduce((a, b) => a + b, 0));
  while (left >= 1) {
    const open = rooms.map((r, i) => i).filter((i) => rooms[i] - out[i] >= 1); if (!open.length) break;
    const each = Math.max(1, Math.min(left / open.length, ...open.map((i) => rooms[i] - out[i]))); let used = 0;
    for (const i of open) { const add = Math.min(each, left - used, rooms[i] - out[i]); out[i] += add; used += add; }
    left -= used;
  }
  return tidy(out, rooms);
}
// 湊成 5 分鐘的倍數，總和不變；每天至少值得坐下來 15 分鐘
function tidy(list, rooms) {
  const total = Math.round(list.reduce((a, b) => a + b, 0)), out = list.map((m) => Math.floor(m / STEP) * STEP); let rest = total - out.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0 && i < out.length * 60; i++) { const k = i % out.length, add = Math.min(STEP, rest); if (out[k] + add <= rooms[k] && (out[k] > 0 || rooms[k] >= 15)) { out[k] += add; rest -= add; } }
  return out;
}
/**
 * → { days:[{ date, kind, room, minutes }], total, short 差幾分鐘, each 大多數日子要做多少, fits, extra 每天要多幾分鐘才排得下, later 改到哪天就排得下, reach 到那天做得完多少 }
 */
export function quota({ minutes, deadline, from = today(), perDay = null, spare = 1, exclude }) {
  const last = spare && diffDays(from, deadline) >= spare ? addDays(deadline, -spare) : deadline, days = last >= from ? roomOn(from, last, { exclude }) : [], cap = (d) => Math.min(d.room, perDay || Infinity);
  const rooms = days.map(cap), have = rooms.reduce((a, b) => a + b, 0), short = Math.max(0, Math.round(minutes - have)), share = level(rooms, minutes), out = days.map((d, i) => ({ ...d, minutes: share[i] })), busy = share.filter(Boolean).sort((a, b) => a - b);
  const res = { days: out, total: minutes, short, fits: !short, each: busy[busy.length >> 1] || 0, reach: Math.min(minutes, have), last };
  if (short) { const usable = days.filter((d) => d.kind !== 'rest').length; res.extra = usable ? Math.ceil(short / usable / STEP) * STEP : null; res.later = laterDay({ need: short, from: addDays(last, 1), perDay, exclude, spare }); }
  return res;
}
// 往後一週一週看，看到哪天才裝得下剩的
function laterDay({ need, from, perDay, exclude, spare }) {
  let left = need, d = from;
  for (let w = 0; w < 12; w++) { for (const x of roomOn(d, addDays(d, 6), { exclude })) { left -= Math.min(x.room, perDay || Infinity); if (left <= 0) return addDays(x.date, spare ? 1 : 0); } d = addDays(d, 7); }
  return null;
}
/** 每天的分量放進當天真正的空檔 → [{ date, startAt, endAt, minutes, part, parts }]。先用精神最好的時段 */
export function placeQuota(q) {
  const out = [];
  for (const d of q.days) {
    let left = d.minutes; const p = prefs(), rank = (g) => (energyAt(timeOf(g.startAt)) === 'high' ? 0 : energyAt(timeOf(g.startAt)) === 'low' ? 2 : 1), gaps = d.gaps.map((g) => cutAt(g, p.peak.start)).flat().sort((a, b) => rank(a) - rank(b) || b.minutes - a.minutes);
    for (const g of gaps) { if (left <= 0) break; const m = Math.min(left, g.minutes, MAX_BLOCK); if (m < MIN_BLOCK && m < left) continue; out.push({ date: d.date, startAt: g.startAt, endAt: addMinutes(g.startAt, m), minutes: m }); left -= m; if (g.minutes - m >= MIN_BLOCK && left > 0) gaps.push({ ...g, startAt: addMinutes(g.startAt, m), minutes: g.minutes - m }); }
  }
  out.sort((a, b) => a.startAt.localeCompare(b.startAt)); return out.map((b, i) => ({ ...b, part: i + 1, parts: out.length }));
}
// 一段很長的空檔從早上八點開始時，先切出精神好的那一段
function cutAt(g, start) { const t = timeOf(g.startAt); if (t >= start || timeOf(g.endAt) <= start) return [g]; const head = (+start.slice(0, 2) - +t.slice(0, 2)) * 60 + (+start.slice(3) - +t.slice(3)); return head >= MIN_BLOCK && g.minutes - head >= MIN_BLOCK ? [{ ...g, minutes: head, endAt: addMinutes(g.startAt, head) }, { ...g, startAt: addMinutes(g.startAt, head), minutes: g.minutes - head }] : [g]; }

/** 寫進日曆：建一件待辦記著期限和總量，時間塊是彈性日程，連回那件待辦。已經有待辦（taskId）就用它 */
export async function applyQuota(q, { title, deadline, taskId, goalId }) {
  const { createForms, blankForm } = await import('../calendar/create/draft.mjs'), blocks = placeQuota(q);
  const t = taskId ? store.peek(taskId) : null, before = store.lastTx, name = t?.title || title;
  const id = store.tx(`倒推「${name}」`, () => (t ? store.update(t.id, { due: t.due || deadline, estimate: t.estimate || q.total }).id : store.create('task', { title, due: deadline, estimate: q.total, goalId: goalId || null }).id)), first = store.lastTx !== before ? store.lastTx : null;
  const ids = blocks.length ? await createForms(blocks.map((b) => ({ ...blankForm({ title: b.parts > 1 ? `${name}（${b.part}/${b.parts}）` : name, date: b.date, start: timeOf(b.startAt), end: timeOf(b.endAt) }), flexibility: 'flexible', conflict: 'keep', links: [{ to: id, rel: '來源' }] })), { quiet: true, label: `倒推「${name}」` }) : [], second = ids.length ? store.lastTx : null;
  return { taskId: id, ids, undo: store.addUndo(`倒推「${name}」`, () => { if (second) store.undoStep(second); if (first) store.undoStep(first); }) };
}
/** 一句話說清楚 */
export function sayQuota(q, title = '這件事') {
  if (!q.days.length) return '截止日已經過了，換一個日期。';
  if (q.short) return `到${toDay(q.last)} 還差 ${fmtDuration(q.short)} 排不下。`;
  const n = q.days.filter((d) => d.minutes).length; return n > 1 ? `${title}：接下來 ${n} 天，一天大約 ${fmtDuration(q.each)}。` : `${title}：今天做 ${fmtDuration(q.each || q.total)} 就好。`;
}
