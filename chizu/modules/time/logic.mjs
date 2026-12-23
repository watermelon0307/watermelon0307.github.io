// 時間帳本的規則：紀錄（kind session）的新增、修改、刪除、分割、合併，一天的帳本，報告，時數預算。沒有畫面。
// 改紀錄一律走這裡：待辦上「已經花了多久」才會一起對上。
//   addEntry({ startAt, endAt | minutes, title, taskId, projectId, category, note, type })   type：focus 專注、track 計時、manual 補記
//   editEntry(id, patch)　removeEntries(ids)　splitEntry(id, 時間)　mergeEntries(ids)
//   dayLedger(日期) → { rows, minutes, focus, first, last }　report(從, 到) → 分類、專案、計畫與實際、時段　budgets()
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { occurrencesOn, taskBlocks, protects } from '../../core/agenda.mjs';
import { CATEGORIES, catName } from '../../core/kinds.mjs';
import { MIN, HOUR, toDate, toISO, at, ymd, addDays, daysOf, hasTime, startOfWeek, startOfMonth, endOfMonth } from '../../core/time.mjs';

const live = (id, kind) => { const o = id && store.peek(id); return o && !o.deletedAt && (!kind || o.kind === kind) ? o : null; };
const sum = (l, f = (x) => x.minutes) => l.reduce((n, x) => n + (f(x) || 0), 0);
export const startOf = (s) => +toDate(s.startAt);
export const endOf = (s) => (s.endAt ? +toDate(s.endAt) : startOf(s) + (s.minutes || 0) * MIN);
// 開始到結束之間，沒有算進去的分鐘（暫停的時間）
export const pausedOf = (s) => Math.max(0, Math.round((endOf(s) - startOf(s)) / MIN) - (s.minutes || 0));
export const taskOf = (s) => live(s.taskId, 'task');
export const projectOf = (s) => live(s.projectId, 'project') || live(taskOf(s)?.projectId, 'project');
export const catOf = (s) => s.category || taskOf(s)?.category || projectOf(s)?.category || 'other';
export const labelOf = (s) => s.title || (taskOf(s) && titleOf(taskOf(s))) || s.note || (live(s.habitId) && titleOf(live(s.habitId))) || (projectOf(s) && titleOf(projectOf(s))) || (s.type === 'focus' ? '專注' : s.category ? catName(s.category) : '沒有寫是什麼');
export const noteOf = (s) => (s.note && s.note !== labelOf(s) ? s.note : '');

// ---------- 改紀錄 ----------
const spend = (taskId, minutes) => { const t = live(taskId, 'task'); if (t && minutes) store.update(t.id, { spentMinutes: Math.max(0, (t.spentMinutes || 0) + minutes) }); };
function tidy(d, rest = 0) {
  const a = +toDate(d.startAt); let b = d.endAt ? +toDate(d.endAt) : a + (d.minutes || 0) * MIN; if (!a || !b) throw new Error('要有開始和結束的時間'); if (b <= a) throw new Error('結束的時間要在開始之後'); if (b - a > 24 * HOUR) throw new Error('一段時間最長 24 小時，太長的請分成兩段');
  return { ...d, startAt: toISO(new Date(a)), endAt: toISO(new Date(b)), minutes: Math.max(1, d.endAt && d.minutes == null ? Math.round((b - a) / MIN) - rest : Math.round(d.minutes)) };
}
export function addEntry(d, { label, ...opts } = {}) { const e = tidy({ type: 'manual', ...d }); return store.tx(label || `記下 ${e.minutes} 分鐘`, () => { const s = store.create('session', e); spend(e.taskId, e.minutes); return s; }, opts); }
export function editEntry(id, patch, { label = '修改時間紀錄', ...opts } = {}) {
  const s = live(id, 'session'); if (!s) return null; const moved = 'startAt' in patch || 'endAt' in patch, next = moved || 'minutes' in patch ? tidy({ ...s, minutes: undefined, ...patch }, 'minutes' in patch ? 0 : pausedOf(s)) : { ...s, ...patch };
  return store.tx(label, () => { const { id: _, kind, createdAt, updatedAt, version, ...data } = next, r = store.update(id, data); if (s.taskId === next.taskId) spend(s.taskId, next.minutes - s.minutes); else { spend(s.taskId, -s.minutes); spend(next.taskId, next.minutes); } return r; }, opts);
}
export function removeEntries(ids, { label, ...opts } = {}) { const l = [].concat(ids).map((i) => live(i, 'session')).filter(Boolean); if (!l.length) return 0; return store.tx(label || (l.length > 1 ? `刪除 ${l.length} 段時間` : '刪除這段時間'), () => { l.forEach((s) => spend(s.taskId, -(s.minutes || 0))); store.remove(l.map((s) => s.id)); return l.length; }, opts); }
// 從中間切開：前半留在原本那筆，後半變成新的
export function splitEntry(id, when) {
  const s = live(id, 'session'), a = startOf(s), b = endOf(s), c = +toDate(when); if (c - a < MIN || b - c < MIN) throw new Error('分割的時間要在開始和結束之間');
  const front = Math.max(1, Math.round(((c - a) / (b - a)) * s.minutes)), back = Math.max(1, s.minutes - front), { id: _, kind, createdAt, updatedAt, version, ...rest } = s;
  return store.tx('分割這段時間', () => { store.update(id, { endAt: toISO(new Date(c)), minutes: front }); spend(s.taskId, front + back - s.minutes); return store.create('session', { ...rest, startAt: toISO(new Date(c)), endAt: toISO(new Date(b)), minutes: back }); });
}
// 併成一段：中間空著的不算進去；不同的事，後面的寫進備註
export function mergeEntries(ids) {
  const l = ids.map((i) => live(i, 'session')).filter(Boolean).sort((a, b) => startOf(a) - startOf(b)); if (l.length < 2) throw new Error('要選兩段以上才能合併');
  const [a, ...rest] = l, end = Math.max(...l.map(endOf)), pick = (k) => l.map((s) => s[k]).find(Boolean) || null, name = labelOf(a), said = [...new Set(l.flatMap((s) => [labelOf(s), s.note]).filter((x) => x && x !== name))].join('、'), minutes = Math.min(sum(l), Math.round((end - startOf(a)) / MIN));
  return store.tx(`合併 ${l.length} 段時間`, () => { l.forEach((s) => spend(s.taskId, -s.minutes)); const taskId = pick('taskId'), r = store.update(a.id, { endAt: toISO(new Date(end)), minutes, taskId, projectId: pick('projectId'), category: pick('category'), note: said }); spend(taskId, minutes); store.remove(rest.map((s) => s.id)); return r; });
}

// ---------- 一天的帳本 ----------
const days = new WeakMap();
export function entriesOn(date) {
  const all = store.all('session'); let m = days.get(all);
  if (!m) { m = new Map(); for (const s of all) { if (!s.startAt || s.type === 'break') continue; const d = ymd(toDate(s.startAt)); (m.get(d) || m.set(d, []).get(d)).push(s); } for (const l of m.values()) l.sort((a, b) => startOf(a) - startOf(b)); days.set(all, m); }
  return m.get(date) || [];
}
// 圖表用的分類顏色，跟日程同一套
export const CAT_LINE = { work: 'var(--sea)', study: 'var(--taro)', life: 'var(--matcha)', create: 'var(--caramel)', fun: 'var(--strawberry)', other: 'var(--cocoa)' };
export const withEvents = () => settings.get('time.events', true);                  // 過去的日程要不要也算進「時間去了哪裡」
// 從一段時間裡扣掉已經有紀錄的部分
const cut = (a, b, busy) => busy.reduce((out, [x, y]) => out.flatMap(([s, e]) => (y <= s || x >= e ? [[s, e]] : [[s, x], [y, e]].filter(([p, q]) => q > p))), [[a, b]]);
function awake(date) { const s = protects().find((p) => p.id === 'sleep') || { start: '23:00', end: '07:30' }, next = +at(addDays(date, 1)); return [+at(date, s.end), s.start > s.end ? +at(date, s.start) : next]; }
export function dayLedger(date, { now = Date.now(), running = null, events = withEvents(), gap = 15 } = {}) {
  const day0 = +at(date), until = Math.min(now, +at(addDays(date, 1))), row = (type, key, o, start, end, minutes, title, cat, project) => ({ type, key, [type === 'event' ? 'o' : 's']: o, start, end, minutes, title, cat, project });
  const rows = entriesOn(date).map((s) => row('entry', s.id, s, startOf(s), endOf(s), s.minutes || 0, labelOf(s), catOf(s), projectOf(s))), busy = [...entriesOn(addDays(date, -1)).map((s) => [startOf(s), endOf(s)]).filter(([, e]) => e > day0), ...rows.map((r) => [r.start, r.end])];
  if (running && running.startAt < until && running.startAt >= day0) { rows.push(row('now', 'now', running, running.startAt, until, running.done || Math.round((until - running.startAt) / MIN), labelOf(running), catOf(running), projectOf(running))); busy.push([running.startAt, until]); }
  if (events) for (const o of occurrencesOn(date).filter((x) => !x.allDay && hasTime(x.startAt)).sort((a, b) => toDate(a.startAt) - toDate(b.startAt))) {
    const a = Math.max(+toDate(o.startAt), day0), b = Math.min(+toDate(o.endAt || o.startAt), until); if (b <= a) continue;
    cut(a, b, busy).forEach(([x, y], i) => { if (y - x < 5 * MIN) return; rows.push(row('event', `${o.key}#${i}`, o, x, y, Math.round((y - x) / MIN), o.title || titleOf(o.event), o.event.category || 'other', live(o.event.projectId, 'project'))); busy.push([x, y]); });
  }
  const spent = rows.slice(), first = spent.length ? Math.min(...spent.map((r) => r.start)) : null, last = spent.length ? Math.max(...spent.map((r) => r.end)) : null, [wake, bed] = awake(date), a = Math.min(wake, first ?? wake), b = Math.min(until, Math.max(bed, last ?? bed));
  if (b > a) for (const [x, y] of cut(a, b, busy)) if (y - x >= gap * MIN) rows.push({ type: 'gap', key: 'gap' + x, start: x, end: y, minutes: Math.round((y - x) / MIN) });
  return { date, rows: rows.sort((x, y) => x.start - y.start || x.end - y.end), minutes: sum(spent), focus: sum(spent.filter((r) => r.type === 'entry' && r.s.type === 'focus')), count: spent.length, first, last, wake, bed };
}
// 最近做過的事，拿來一鍵再開始
export function recents(n = 6) { const seen = new Map(); for (const s of [...store.all('session')].filter((x) => x.startAt && x.type !== 'break').sort((a, b) => startOf(b) - startOf(a)).slice(0, 120)) { const t = taskOf(s); if (t && t.status === 'done') continue; const k = s.taskId || `${labelOf(s)}|${s.projectId || ''}`; if (labelOf(s) !== '專注' && !seen.has(k)) seen.set(k, { title: labelOf(s), taskId: t ? t.id : null, projectId: projectOf(s)?.id || null, category: catOf(s) }); if (seen.size >= n) break; } return [...seen.values()]; }

// ---------- 報告 ----------
const group = (rows, keyOf) => { const m = new Map(); for (const r of rows) { const k = keyOf(r); if (k == null) continue; const g = m.get(k.id) || m.set(k.id, { ...k, minutes: 0, count: 0 }).get(k.id); g.minutes += r.minutes; g.count++; } return [...m.values()].sort((a, b) => b.minutes - a.minutes); };
const timed = (o) => !o.allDay && hasTime(o.startAt) && o.endAt, lengthOf = (o) => Math.round((toDate(o.endAt) - toDate(o.startAt)) / MIN);
export function report(from, to, { now = Date.now(), events = withEvents(), projectId = null } = {}) {
  const T = ymd(new Date(now)), mine = (r) => !projectId || r.project?.id === projectId, rows = [], out = [];
  for (const date of daysOf(from, to)) { if (date > T) { out.push({ date, minutes: null, planned: null }); continue; } const l = dayLedger(date, { now, events }).rows.filter((r) => r.type !== 'gap' && mine(r)); l.forEach((r) => rows.push({ ...r, date })); const plan = projectId ? 0 : sum([...occurrencesOn(date).filter(timed), ...taskBlocks(date)].filter((o) => +toDate(o.startAt) < now), lengthOf); out.push({ date, minutes: sum(l), planned: plan, byCat: Object.fromEntries(group(l, (r) => ({ id: r.cat })).map((g) => [g.id, g.minutes])) }); }
  const focus = rows.filter((r) => r.type === 'entry' && r.s.type === 'focus'), hours = Array(24).fill(0); for (const r of focus) spread(hours, r);
  const byTask = group(rows.filter((r) => r.type === 'entry' && taskOf(r.s)?.estimate), (r) => ({ id: r.s.taskId, title: titleOf(taskOf(r.s)), estimate: taskOf(r.s).estimate, done: taskOf(r.s).status === 'done' })).map((g) => ({ ...g, spent: sum(store.all('session').filter((s) => s.taskId === g.id)) }));
  return { from, to, rows, days: out, minutes: sum(rows), focus: sum(focus), focusCount: focus.length, planned: sum(out, (d) => d.planned), activeDays: out.filter((d) => d.minutes).length, byCat: group(rows, (r) => ({ id: r.cat, name: catName(r.cat) })), byProject: group(rows, (r) => (r.project ? { id: r.project.id, name: titleOf(r.project), color: r.project.color } : { id: '', name: '沒有放進專案' })), byTitle: group(rows, (r) => ({ id: r.title, name: r.title })), byTask, hours, best: bestTime(focus, hours) };
}
// 跨整點的紀錄照比例分到每個鐘頭
function spread(hours, r) { const scale = r.minutes / Math.max(1, (r.end - r.start) / MIN); for (let t = r.start; t < r.end;) { const d = new Date(t), next = Math.min(r.end, +new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1)); hours[d.getHours()] += ((next - t) / MIN) * scale; t = next; } }
// 哪個時段最常專注：連續兩小時裡分鐘最多的。資料太少（不到 5 次或 3 天）就不說，免得亂講
function bestTime(focus, hours) { if (focus.length < 5 || new Set(focus.map((r) => r.date)).size < 3) return null; let best = 0; for (let h = 0; h < 23; h++) if (hours[h] + hours[h + 1] > hours[best] + hours[best + 1] + 0.5) best = h; const minutes = Math.round(hours[best] + hours[best + 1]); return { from: best, to: best + 2, minutes, share: minutes / Math.max(1, sum(hours, (x) => x)) }; }

// ---------- 時數預算與自己訂的目標 ----------
export const PER = { day: '每天', week: '每週', month: '每月', total: '總共' };
export const spanOf = (per, T = ymd(new Date())) => (per === 'day' ? [T, T] : per === 'week' ? [startOfWeek(T), addDays(startOfWeek(T), 6)] : per === 'month' ? [startOfMonth(T), endOfMonth(T)] : ['0000-01-01', '9999-12-31']);
const fits = (what, s) => what === 'all' || (what === 'focus' ? s.type === 'focus' : what.startsWith('cat:') ? catOf(s) === what.slice(4) : what.startsWith('proj:') && projectOf(s)?.id === what.slice(5));
export const whatName = (w) => (w === 'all' ? '全部記下的時間' : w === 'focus' ? '專注' : w.startsWith('cat:') ? catName(w.slice(4)) : titleOf(live(w.slice(5)) || { kind: 'project', title: '找不到的專案' }));
export const goals = () => settings.get('time.goals', []);
export function budgets({ today: T = ymd(new Date()) } = {}) {
  const list = [...store.all('project', { archived: false }).filter((p) => p.timeBudget?.hours).map((p) => ({ id: p.id, what: 'proj:' + p.id, project: p, dir: 'max', ...p.timeBudget })), ...goals()], all = store.all('session').filter((s) => s.startAt && s.type !== 'break');
  return list.map((g) => { const [a, b] = spanOf(g.per, T), used = sum(all.filter((s) => { const d = ymd(toDate(s.startAt)); return d >= a && d <= b && fits(g.what, s); })), target = Math.round(g.hours * 60); return { ...g, title: whatName(g.what), used, target, left: target - used }; });
}
export function setBudget({ id, what, hours, per = 'week', dir = 'max' }) {
  const h = Math.round(hours * 4) / 4; if (!(h > 0)) throw new Error('時數要大於 0'); const p = what.startsWith('proj:') && live(what.slice(5), 'project'); if (what.startsWith('proj:')) { if (!p) throw new Error('找不到這個專案'); return store.update(p.id, { timeBudget: { hours: h, per } }, { label: '設定時數預算' }); }
  const l = goals().filter((g) => g.id !== id && !(g.what === what && g.per === per && g.dir === dir)), g = { id: id || 'g' + Date.now().toString(36), what, hours: h, per, dir }; settings.set('time.goals', [...l, g]); return g;
}
export function dropBudget(g) { if (g.what.startsWith('proj:')) { const was = store.peek(g.id).timeBudget; store.update(g.id, { timeBudget: null }, { label: '拿掉時數預算' }); return () => store.update(g.id, { timeBudget: was }, { label: '時數預算' }); } const l = goals(); settings.set('time.goals', l.filter((x) => x.id !== g.id)); return () => settings.set('time.goals', l); }
export { CATEGORIES, catName };
