// 芝芝用說的操作時間帳本。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, addMonths, startOfWeek, startOfMonth, endOfMonth, isDate, isTime, atISO, addMinutes, nowISO, dateOf, timeOf, fmtDuration, fmtRelDay, hm, minsToTime } from '../../core/time.mjs';
import { run as now, start, finish, nameOf } from '../focus/engine.mjs';
import { minutesIn } from '../focus/tools.mjs';
import { aimOf } from '../../ai/aim.mjs';
import * as L from './logic.mjs';

const CAT = Object.fromEntries(L.CATEGORIES.flatMap((c) => [[c.id, c.id], [c.name, c.id]]));
function linkOf({ project, task, category }) {
  const out = {}; if (project) { const p = store.peek(project)?.kind === 'project' ? store.peek(project) : store.all('project', { archived: false }).find((x) => titleOf(x) === project) || store.all('project', { archived: false }).find((x) => titleOf(x).includes(project)); if (!p) throw new Error(`找不到「${project}」這個專案。`); out.projectId = p.id; }
  if (task) { const t = store.peek(task)?.kind === 'task' ? store.peek(task) : store.all('task').find((x) => titleOf(x) === task) || store.all('task').find((x) => titleOf(x).includes(task)); if (t) Object.assign(out, { taskId: t.id, projectId: out.projectId || t.projectId || null, category: t.category || null }); } if (category) { if (!CAT[category]) throw new Error(`分類只有：${L.CATEGORIES.map((c) => c.name).join('、')}。`); out.category = CAT[category]; } return out;
}
const span = (s) => `${timeOf(s.startAt)}–${hm(new Date(L.endOf(s)))}`, sayEntry = (s) => `${fmtRelDay(dateOf(s.startAt))} ${span(s)}「${L.labelOf(s)}」${fmtDuration(s.minutes)}`;
// 找某一段：編號、或「今天 14 點那段」「寫報告那段」
function findEntry({ id, title, date, at }) { if (id) { const s = store.peek(id); if (s?.kind === 'session' && !s.deletedAt) return s; } let l = store.all('session').filter((s) => s.startAt && s.type !== 'break'); if (date) l = l.filter((s) => dateOf(s.startAt) === date); if (title) l = l.filter((s) => L.labelOf(s).includes(title)); if (at) { const t = +new Date(atISO(date || today(), at)); l = l.filter((s) => L.startOf(s) <= t && L.endOf(s) >= t); } l.sort((a, b) => L.startOf(b) - L.startOf(a)); if (!l.length) throw new Error('找不到這段時間紀錄，說一下日期或做了什麼。'); return l[0]; }
const RANGE = { today: (T) => [T, T], yesterday: (T) => [addDays(T, -1), addDays(T, -1)], week: (T) => [startOfWeek(T), T], last_week: (T) => [addDays(startOfWeek(T), -7), addDays(startOfWeek(T), -1)], month: (T) => [startOfMonth(T), T], last_month: (T) => { const m = addMonths(startOfMonth(T), -1); return [m, endOfMonth(m)]; } }, NAME = { today: '今天', yesterday: '昨天', week: '這週', last_week: '上週', month: '這個月', last_month: '上個月' };
export const run = {
  log_time(a) {
    const title = String(a.title || '').trim(), link = linkOf(a), m = Math.round(a.minutes || 0), d = a.date || today(); if (!isDate(d)) throw new Error('日期要寫成 YYYY-MM-DD。'); for (const t of [a.start, a.end]) if (t && !isTime(t)) throw new Error('時間要寫成 HH:mm，例如 14:30。'); if (!m && !(a.start && a.end)) throw new Error('要說做了多久，或從幾點到幾點。'); if (!title && !link.taskId && !link.projectId) throw new Error('這段時間在做什麼？');
    let startAt, endAt; if (a.start) { startAt = atISO(d, a.start); endAt = a.end ? atISO(a.end <= a.start ? addDays(d, 1) : d, a.end) : addMinutes(startAt, m); } else { const free = lastFree(d, m); startAt = free[0]; endAt = free[1]; } if (new Date(startAt) > new Date()) throw new Error('這段時間還沒到，先排的事請加到日程。');
    const s = L.addEntry({ type: 'manual', title: link.taskId && titleOf(store.peek(link.taskId)) === title ? '' : title, startAt, endAt, note: a.note || '', ...link }); return { message: `記下了：${sayEntry(s)}。`, ids: [s.id], data: { id: s.id, minutes: s.minutes }, open: d === today() ? '#/time' : '#/time/' + d };
  },
  start_timer(a) { const cur = now.peek(); if (cur && cur.mode !== 'track' && cur.phase === 'focus') throw new Error(`「${nameOf(cur)}」正在專注計時，先結束再開始。`); const link = linkOf(a), { kept } = start({ mode: 'track', title: link.taskId ? '' : String(a.title || '').trim(), ...link }); return { message: `開始計時：${nameOf()}。${kept ? `上一段記下了 ${fmtDuration(kept.minutes)}。` : ''}`, open: '#/time' }; },
  stop_timer() { const r = now.peek(); if (!r || r.mode !== 'track') throw new Error('現在沒有在手動計時。'); const f = finish(); return { message: f.minutes ? `停了，記下：${sayEntry(f.session)}。` : '不到一分鐘，沒有記下來。', ids: f.session ? [f.session.id] : [], open: '#/time' }; },
  edit_time(a) {
    const s = findEntry(a), p = { ...linkOf(a) }, d = a.new_date || dateOf(s.startAt), from = a.start || timeOf(s.startAt), to = a.end || (a.start && !a.end ? null : hm(new Date(L.endOf(s)))); if (a.new_title != null) p.title = a.new_title; if (a.note != null) p.note = a.note; for (const t of [a.start, a.end]) if (t && !isTime(t)) throw new Error('時間要寫成 HH:mm。');
    if (a.start || a.end || a.new_date) { p.startAt = atISO(d, from); p.endAt = to ? atISO(to <= from ? addDays(d, 1) : d, to) : addMinutes(p.startAt, a.minutes || s.minutes); } else if (a.minutes) p.endAt = addMinutes(s.startAt, a.minutes); const n = L.editEntry(s.id, p); return { message: `改好了：${sayEntry(n)}。`, ids: [n.id], open: '#/time' + (d === today() ? '' : '/' + d) };
  },
  delete_time(a) { const s = findEntry(a), t = sayEntry(s); L.removeEntries(s.id); return { message: `刪掉了：${t}。`, ids: [s.id] }; },
  time_report({ range = 'week', from, to, project }) {
    const T = today(), [a, b] = from ? [from, to || T] : (RANGE[range] || RANGE.week)(T), p = project ? linkOf({ project }).projectId : null; if (!isDate(a) || !isDate(b) || a > b) throw new Error('日期要寫成 YYYY-MM-DD，而且開始要在結束之前。'); const r = L.report(a, b, { projectId: p }), name = from ? `${a} 到 ${b}` : NAME[range] || '這週', top = (l) => l.slice(0, 5).map((x) => `${x.name} ${fmtDuration(x.minutes)}`).join('、');
    if (!r.minutes) return { message: `${name}還沒有時間紀錄。`, data: { minutes: 0 }, open: '#/time' }; return { message: [`${name}${p ? `「${titleOf(store.peek(p))}」` : ''}記下 ${fmtDuration(r.minutes)}${r.focus ? `，專注 ${fmtDuration(r.focus)}` : ''}。`, `分類：${top(r.byCat)}。`, !p && r.byProject.some((x) => x.id) && `專案：${top(r.byProject.filter((x) => x.id))}。`, r.planned && `排了 ${fmtDuration(r.planned)}。`, r.best && `最常在 ${r.best.from} 到 ${r.best.to} 點專注。`].filter(Boolean).join('\n'), data: { from: a, to: b, minutes: r.minutes, focus: r.focus, planned: r.planned, byCategory: r.byCat.map((x) => [x.name, x.minutes]), byProject: r.byProject.map((x) => [x.name, x.minutes]), tasks: r.byTask.map((t) => ({ title: t.title, estimate: t.estimate, spent: t.spent })), best: r.best }, open: a === b ? (a === T ? '#/time' : '#/time/' + a) : `#/time/report?by=${/month/.test(range) ? 'month' : 'week'}${b < T ? '&at=' + a : ''}` };
  },
  set_time_budget({ project, category, hours, per, at_least }) { const l = project ? linkOf({ project }) : category === 'focus' || category === '專注' ? null : category ? linkOf({ category }) : null, what = l?.projectId ? 'proj:' + l.projectId : l?.category ? 'cat:' + l.category : 'focus', g = { what, hours, per: per || (l?.projectId ? 'total' : 'week'), dir: at_least ? 'min' : 'max' }; L.setBudget(g); return { message: `訂好了：${L.whatName(what)}${L.PER[g.per]}${at_least ? '至少' : '不超過'} ${hours} 小時。`, open: '#/time/budget' }; }
};
// 只說做了多久、沒說幾點：從現在往回找，不跟已經記的重疊
function lastFree(date, m) { const T = today(), end = date === T ? nowISO() : atISO(date, '18:00'); let b = +new Date(end), a = b - m * 60000; for (const s of L.entriesOn(date).slice().reverse()) if (L.startOf(s) < b && L.endOf(s) > a) { b = L.startOf(s); a = b - m * 60000; } return [new Date(a), new Date(b)]; }
export const preview = { edit_time: (a) => `現在是：${sayEntry(findEntry(a))}。`, delete_time: (a) => `會刪掉：${sayEntry(findEntry(a))}。`, set_time_budget: (a) => `${a.project || a.category || '專注'} ${a.hours} 小時` };

const day = (t) => (/前天/.test(t) ? addDays(today(), -2) : /昨天|昨晚/.test(t) ? addDays(today(), -1) : undefined), WHEN = '(凌晨|早上|上午|中午|下午|傍晚|晚上|昨晚|今晚)?', CLOCK = '(\\d{1,2})(?:[:：點](\\d{2}|半)?)?分?', SPAN = new RegExp(`${WHEN}\\s*${CLOCK}\\s*(?:到|至|-|–|~)\\s*${WHEN}\\s*${CLOCK}`);
const HAN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }, hanHour = (s) => { const [a, b] = s.includes('十') ? s.split('十') : ['', s]; return s.includes('十') ? (HAN[a] || 1) * 10 + (HAN[b] || 0) : HAN[b] || 0; };
// 「下午兩點到四點半」：沒說上午下午的，1 到 6 點當成下午；結束的沒說就跟著開始
function clocks(t) {
  const m = SPAN.exec(t.replace(/[一二兩三四五六七八九十]{1,3}(?=\s*點)/g, hanHour)); if (!m) return null; const [, p, h, a, q, k, b] = m, half = (x) => (x === '半' ? 30 : +x || 0);
  const hour = (n, w) => (/下午|傍晚|晚/.test(w) && n < 12) || (/中午/.test(w) && n < 6) ? n + 12 : /晚/.test(w) && n === 12 ? 0 : n; if (+h > 24 || +k > 24 || half(a) > 59 || half(b) > 59) return null;
  const from = hour(+h, p || (!q && +h && +h < 7 ? '下午' : '')) * 60 + half(a); let to = hour(+k, q || p || '') * 60 + half(b); if (to <= from && to + 720 > from && !q) to += 720; return { text: m[0], start: minsToTime(from % 1440), end: minsToTime(to % 1440) };
}
export const match = {
  log_time(t) {
    if (/(提醒|明天|後天|下週|安排|排|預約|新增日程|多久[？?]?$|報告[？?]?$|統計|[嗎？?]$)/.test(t) && !/(補記|補登)/.test(t)) return null; const r = clocks(t), plain = t.replace(/[一二兩三四五六七八九十]{1,3}(?=\s*點)/g, hanHour), m = minutesIn(r ? plain.replace(r.text, '') : t), did = aimOf(t)?.kind === 'did', said = did || /(記下?|補記|補登)/.test(t); if (!said || (!m && !r)) return null; if (/(喝|睡|習慣|打卡)/.test(t) && !/(補記|補登)/.test(t)) return null;
    const title = (r ? plain.replace(r.text, '') : t).replace(/(\d+|[一二兩三四五六七八九十半]+)\s*(個)?(半)?\s*(小時|鐘頭|分鐘|分)(半)?/g, '').replace(/(今天|昨天|前天|昨晚|早上|上午|中午|下午|晚上|傍晚|剛剛|剛才|我|幫我|補記|補登|記下?|花了|的?時間|從|在|做了|忙了|才)/g, '').replace(/^(.{1,3})(.{0,6}?)\1了/, '$1$2').replace(/(完|好|過)?了/g, '').replace(/[，,。\s]/g, '').trim(), d = day(t); return { args: { ...(title && { title }), ...(r ? { start: r.start, end: r.end } : { minutes: m }), ...(d && { date: d }) }, score: /(補記|補登)/.test(t) ? 0.98 : did || /記下/.test(t) ? 0.84 : 0.66, ...(!title && { ask: [{ field: 'title', text: '這段時間在做什麼？' }] }) };
  },
  start_timer(t) { const m = /^(?:開始|幫我)?計時[：:，,\s]*(.*)$/.exec(t.trim()); return m && !/(專注|番茄|倒數|停|結束|分鐘)/.test(t) ? { args: m[1] ? { title: m[1].trim() } : {}, score: 0.82 } : null; },
  stop_timer: (t) => (now.peek()?.mode === 'track' && /(停止|結束|停掉)(計時)?/.test(t) && /計時|^(停止|結束)$/.test(t.trim()) ? { args: {}, score: 0.92 } : null),
  time_report(t) { if (!/(時間(都)?(花|去|用)|工時|時間報告|時間分布|時間統計|做了多久|花了多久|花多少時間)/.test(t)) return null; const range = /今天/.test(t) ? 'today' : /昨天/.test(t) ? 'yesterday' : /上個?月/.test(t) ? 'last_month' : /上(週|周|星期|禮拜)/.test(t) ? 'last_week' : /(這|本)個?月/.test(t) ? 'month' : 'week'; return { args: { range }, score: 0.94 }; }
};
