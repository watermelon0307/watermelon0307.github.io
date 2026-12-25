// 專案的資料：進度、下一步、照速度估哪天做完、看板的階段、範本。畫面和工具都從這裡拿。
import { computed } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { isTaskOpen, setTaskDone, isLate } from '../../core/agenda.mjs';
import { today, addDays, diffDays, dateOf, fmtRelDay, fmtShort } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { kindSource } from '../../views/source.mjs';
import { newOption } from '../../views/fields.mjs';

export const STATUS = [{ id: 'active', name: '進行中', color: 'cheese' }, { id: 'someday', name: '以後再說', color: 'cocoa' }, { id: 'paused', name: '先放著', color: 'taro' }, { id: 'done', name: '完成', color: 'matcha' }];
export const statusOf = (p) => STATUS.find((s) => s.id === p.status) || STATUS[0];
export const COLUMNS = () => [{ id: 'todo', name: '待處理', color: 'cocoa' }, { id: 'doing', name: '進行中', color: 'cheese' }, { id: 'done', name: '已完成', color: 'matcha', done: true }];
export const colsOf = (p) => (p.columns?.length ? p.columns : COLUMNS());

const NONE = [], group = (kind) => computed(() => { const m = new Map(); for (const o of store.all(kind, { archived: false })) if (o.projectId) { const l = m.get(o.projectId); l ? l.push(o) : m.set(o.projectId, [o]); } return m; });
const byTask = group('task'), byMoney = group('expense'), byTime = group('session');
export const tasksOf = (id) => byTask.value.get(id) || NONE, alive = (id) => tasksOf(id).filter((t) => t.status !== 'cancelled');
const inside = (t) => t.parentId && store.peek(t.parentId)?.projectId === t.projectId && !store.peek(t.parentId).deletedAt;

// ── 進度 ──
export function progressOf(p) { const l = alive(p.id), done = l.filter((t) => t.status === 'done').length; return { done, total: l.length, late: l.filter((t) => isLate(t)).length }; }
export const stageOf = (p, t) => { const C = colsOf(p), last = C.find((c) => c.done) || C.at(-1); return !isTaskOpen(t) ? last.id : (C.find((c) => c.id === t.columnId && !c.done) || C.find((c) => !c.done) || C[0]).id; };
/** 每個階段幾件：進度條用 */
export const stagesOf = (p) => { const l = alive(p.id).filter((t) => !inside(t)); return colsOf(p).map((c) => ({ ...c, n: l.filter((t) => stageOf(p, t) === c.id).length })); };
const free = (t) => (t.blockedBy || []).every((i) => { const x = store.get(i); return !x || x.deletedAt || !isTaskOpen(x); });
/** 接下來可以做的：在等別人、前一件還沒好的不算 */
export function nextOf(p) { const C = colsOf(p), at = (t) => C.findIndex((c) => c.id === stageOf(p, t)); return tasksOf(p.id).filter((t) => isTaskOpen(t) && t.status !== 'waiting' && free(t) && !inside(t)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || at(b) - at(a) || (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt)); }
export const leftText = (p) => { if (!p.due || p.status === 'done') return ''; const n = diffDays(today(), p.due); return n > 0 ? `還有 ${n} 天` : n === 0 ? '今天到期' : `過了 ${-n} 天`; };
export const spanOf = (p) => [p.start, p.due].filter(Boolean).map(fmtShort).join(' – ');
/** 照最近四週做完的速度，剩下的哪天會做完。做完不到三件還看不出來 */
export function forecast(p) {
  const T = today(), l = alive(p.id), left = l.filter(isTaskOpen).length, days = l.filter((t) => t.status === 'done' && t.doneAt).map((t) => dateOf(t.doneAt)).sort(); if (!left || days.length < 3) return null;
  const first = [p.start && p.start <= T ? p.start : null, days[0]].filter(Boolean).sort()[0], from = first > addDays(T, -27) ? first : addDays(T, -27), n = days.filter((d) => d >= from).length; if (!n) return { left, stuck: diffDays(days.at(-1), T) };
  const span = Math.max(7, diffDays(from, T) + 1), end = addDays(T, Math.ceil((left * span) / n)); return { left, end, week: Math.round((n / span) * 70) / 10, over: p.due ? diffDays(p.due, end) : null };
}
/** 剩下幾件，一天一天看。開專案那天就在的事，算是一開始就有 */
export function burn(p) {
  const T = today(), l = alive(p.id); if (l.length < 4) return null; const made = dateOf(p.createdAt), from = [p.start, ...l.filter((t) => t.doneAt).map((t) => dateOf(t.doneAt))].filter((d) => d && d <= T).sort()[0]; const born = (t) => { const d = dateOf(t.createdAt); return d <= made ? from : [d, t.doneAt && dateOf(t.doneAt)].filter(Boolean).sort()[0]; }; if (!from || diffDays(from, T) < 2 || !l.some((t) => t.status === 'done')) return null;
  const end = p.due && p.due > T ? p.due : T, n = diffDays(from, end), step = Math.max(1, Math.ceil(n / 36)), days = [...new Set([...Array.from({ length: Math.floor(n / step) + 1 }, (_, i) => i * step), diffDays(from, T), n])].sort((a, b) => a - b); return days.map((i) => { const d = addDays(from, i); return { date: d, 剩下: d <= T ? l.filter((t) => born(t) <= d).filter((t) => !(t.status === 'done' && dateOf(t.doneAt || t.updatedAt) <= d)).length : null, ...(p.due && { 照期限: Math.max(0, Math.round(l.length * (1 - i / Math.max(1, diffDays(from, p.due))) * 10) / 10) }) }; });
}
export const minutesOf = (p) => ({ spent: tasksOf(p.id).reduce((n, t) => n + (t.spentMinutes || 0), 0) + (byTime.value.get(p.id) || NONE).filter((s) => !s.taskId && s.type !== 'break').reduce((n, s) => n + (s.minutes || 0), 0), plan: alive(p.id).reduce((n, t) => n + (t.estimate || 0), 0) });
export const moneyOf = (p) => (byMoney.value.get(p.id) || NONE).reduce((n, e) => n + (e.type === 'in' ? -1 : e.type === 'out' ? 1 : 0) * (e.amount || 0) * (e.rate || 1), 0);
export const lately = (p, n = 7) => alive(p.id).filter((t) => t.status === 'done' && t.doneAt && dateOf(t.doneAt) > addDays(today(), -n)).sort((a, b) => Date.parse(b.doneAt) - Date.parse(a.doneAt));

// ── 階段 ──
export function putStage(p, id, cid) {
  const C = colsOf(p), c = C.find((x) => x.id === cid) || C[0], first = C.find((x) => !x.done), t = store.peek(id); if (!t) return;
  store.tx(`搬到「${c.name}」`, () => { if (c.done) { if (isTaskOpen(t)) setTaskDone(id, true); store.update(id, { columnId: isTaskOpen(store.peek(id)) ? first?.id : c.id }); } else { if (!isTaskOpen(t)) setTaskDone(id, false); store.update(id, { columnId: c.id, status: c === first ? 'todo' : t.status === 'waiting' ? 'waiting' : 'doing' }); } });
}
export function addTask(p, values = {}) { const l = tasksOf(p.id); return store.create('task', { projectId: p.id, columnId: colsOf(p)[0].id, order: l.reduce((n, t) => Math.max(n, t.order || 0), 0) + 1, ...values }); }

/** 這個專案的待辦當成資料來源：「階段」跟著看板的欄走，也可以自己加欄位。kids＝連子待辦一起（甘特、樹狀） */
const made = new Map();
export function projectSource(pid, { kids = false, open } = {}) {
  const p = store.get(pid), all = store.all('task', { archived: false }), k = pid + (kids ? '+' : ''), had = made.get(k); if (!p) return null; if (had && had.p === p && had.all === all && had.day === today()) { had.src.go = open; return had.src; }
  const src = makeSource(pid, p, kids); src.go = open; if (made.size > 12) made.clear(); made.set(k, { p, all, day: today(), src }); return src;
}
function makeSource(pid, p, kids) {
  const own = p.fields || [], C = colsOf(p); let base = null;
  const stage = { id: 'stage', name: '階段', type: 'status', icon: 'kanban', options: C.map((c) => ({ id: c.id, name: c.name, color: c.color || 'cocoa', done: !!c.done })), read: (o) => stageOf(store.peek(pid), o), save: (id, v) => putStage(store.peek(pid), id, v) };
  const src = kindSource('task', { id: 'project:' + pid, name: titleOf(p), filter: (t) => t.projectId === pid && t.status !== 'cancelled' && (kids || !inside(t)), fields: (l) => { const rest = l.filter((f) => !/^(title|status|projectId)$/.test(f.id)); base = new Set(['title', 'stage', ...rest.map((f) => f.id)]); return [l.find((f) => f.id === 'title'), stage, ...rest, ...own.map((f) => ({ ...f, read: (o) => o.props?.[f.id] ?? null, write: (v, o) => ({ props: { ...o.props, [f.id]: v } }) }))]; },
    create: (values = {}, opts) => store.tx('新增待辦', () => { const o = addTask(store.peek(pid), { title: values.title || '' }); for (const f of src.fields) { const v = values[f.id]; if (v == null || f.id === 'title' || f.readonly) continue; if (f.save) f.save(o.id, v); else store.update(o.id, f.write ? f.write(v, store.peek(o.id)) : { [f.id]: v }); } return store.peek(o.id); }, opts) });
  const was = src.open; src.open = (o, how) => (how || !src.go ? was(o, how) : src.go(o)); src.fresh = () => projectSource(pid, { kids, open: src.go });
  // 新的一欄放在「完成」前面；欄位只存自己加的，內建的不能改掉
  src.saveFields = (fields, opts = {}) => { const st = fields.find((f) => f.id === 'stage')?.options, had = new Set(C.map((c) => c.id)); let cols = st?.length ? st.map(({ id, name, color, done }) => ({ id, name, color, ...(done && { done: true }) })) : C; const add = cols.filter((c) => !had.has(c.id)); if (add.length && !add.some((c) => c.done)) cols = [...cols.filter((c) => had.has(c.id) && !c.done), ...add, ...cols.filter((c) => had.has(c.id) && c.done)]; if (!cols.some((c) => c.done)) cols = cols.map((c, i) => (i === cols.length - 1 ? { ...c, done: true } : c)); return store.update(pid, { columns: cols, fields: fields.filter((f) => !base.has(f.id)).map(({ read, write, save, result, ...f }) => f) }, { label: '改欄位', ...opts }); };
  src.marks = [...marksOf(p).filter((m) => m.date).map((m) => ({ id: m.id, date: m.date, name: m.title, done: m.done })), ...(p.due && !marksOf(p).some((m) => m.date === p.due) ? [{ id: 'due', date: p.due, name: '截止', icon: 'flag-triangle-right' }] : [])];
  src.addOption = (fid, name) => { const f = src.fresh().field(fid), old = f.options?.find((o) => o.name === name); if (old) return old; const o = newOption(name, f.options); src.fresh().saveFields(src.fresh().fields.map((x) => (x.id === fid ? { ...x, options: [...(x.options || []), o] } : x)), { label: '加一個選項' }); return o; };
  return src;
}
export const firstViews = () => [
  { id: 'board', type: 'board', name: '看板', sort: [], filter: { op: 'and', rules: [] }, group: 'stage', show: ['due', 'assignee', 'tags', 'progress'], opts: {} },
  { id: 'list', type: 'table', name: '清單', sort: [], filter: { op: 'and', rules: [] }, show: ['stage', 'due', 'priority', 'assignee', 'estimate', 'tags'], opts: {} },
  { id: 'gantt', type: 'gantt', name: '甘特圖', sort: [], filter: { op: 'and', rules: [] }, date: 'span', show: ['due'], color: 'stage', opts: { zoom: 'week' } },
  { id: 'calendar', type: 'calendar', name: '日曆', sort: [], filter: { op: 'and', rules: [] }, date: 'due', show: [], color: 'stage', opts: {} }
];

// ── 範本 ── [事情, 在整段時間的哪裡（0 開始 1 截止）, 大約幾小時]
const T = (id, name, icon, desc, words, steps, columns) => ({ id, name, icon, desc, words, steps, columns });
export const TEMPLATES = [
  T('report', '寫報告或論文', 'file-text', '從題目到定稿', /報告|論文|專題|作業|研究|期末|期中|文章|企劃|提案/, [['決定題目和要回答的問題', 0.05, 1], ['找十份資料', 0.18, 3], ['讀資料、記下能用的', 0.35, 5], ['列大綱', 0.45, 1.5], ['寫初稿', 0.7, 6], ['找人看一遍', 0.8, 0.5], ['照意見修改', 0.92, 3], ['排版、檢查引用', 1, 1.5]]),
  T('event', '辦活動', 'party-popper', '場地、報名、當天', /活動|派對|聚會|婚禮|講座|工作坊|展覽|市集|比賽|營隊|生日/, [['定目的、日期和人數', 0.05, 1], ['抓預算', 0.1, 1], ['找場地', 0.22, 3], ['邀請講者或表演', 0.32, 2], ['開放報名', 0.42, 1], ['宣傳', 0.55, 3], ['列要準備的東西', 0.7, 1], ['確認最後人數', 0.86, 0.5], ['場佈和彩排', 0.97, 4], ['當天', 1, 6]]),
  T('trip', '旅行', 'luggage', '訂票、住宿、每天的行程', /旅行|旅遊|出國|自由行|環島|露營|日本|東京|大阪|京都|首爾|沖繩|蜜月/, [['決定日期和地點', 0.05, 1], ['訂機票或車票', 0.15, 1], ['訂住的地方', 0.25, 2], ['排每天的行程', 0.55, 3], ['查證件和簽證', 0.6, 0.5], ['保險和網路', 0.75, 0.5], ['換錢', 0.85, 0.5], ['打包', 0.97, 1.5]]),
  T('move', '搬家', 'truck', '打包、改地址、斷水電', /搬家|租屋|新家|裝潢|退租/, [['量新家的尺寸', 0.08, 1], ['約搬家公司', 0.15, 0.5], ['丟掉不要的', 0.35, 4], ['打包不常用的', 0.55, 5], ['改地址：銀行、學校、訂閱', 0.7, 1.5], ['約水電瓦斯和網路', 0.78, 0.5], ['打包每天用的', 0.93, 3], ['搬家當天', 1, 8]]),
  T('make', '做一個作品', 'palette', '草稿、做細、發布', /作品|插畫|畫冊|漫畫|影片|歌|音樂|設計|封面|書|小說|模型|拍/, [['寫下要給誰看、想讓他感覺什麼', 0.05, 0.5], ['收集參考', 0.15, 2], ['畫三個草稿', 0.3, 3], ['挑一個做細', 0.6, 8], ['找三個人看', 0.75, 1], ['修改', 0.9, 3], ['完成並發布', 1, 1]]),
  T('app', '做網站或程式', 'code', '第一版做小一點', /網站|app|程式|軟體|遊戲|外掛|系統|工具|開發|上線/i, [['寫下要解決的一個問題', 0.04, 0.5], ['定第一版做哪些、不做哪些', 0.1, 1], ['畫主要的幾個畫面', 0.2, 3], ['做最重要的功能', 0.5, 12], ['自己用一個禮拜', 0.65, 1], ['給五個人試用', 0.75, 2], ['修他們卡住的地方', 0.9, 6], ['上線', 1, 2]], [['todo', '待處理', 'cocoa'], ['doing', '開發中', 'cheese'], ['test', '測試', 'sea'], ['done', '完成', 'matcha', true]]),
  T('learn', '學一樣新東西', 'graduation-cap', '從會一點到做得出來', /學|考試|檢定|證照|語言|日文|英文|韓文|鋼琴|吉他|多益|自學/, [['寫下學會之後要做到什麼', 0.03, 0.5], ['挑一份教材', 0.08, 1], ['排好每週的時間', 0.1, 0.5], ['讀完第一單元', 0.25, 5], ['做一個小練習', 0.35, 2], ['讀完一半', 0.55, 8], ['用學到的做一個東西', 0.8, 8], ['模擬一次或發表', 1, 3]])
];
export const guessTemplate = (title) => TEMPLATES.find((t) => t.words.test(title || '')) || null;
/** 範本或 AI 給的步驟 → 有日期的待辦。at 是 0–1；沒有期限就不排日期 */
export function schedule(steps, { start = today(), due } = {}) { const n = due ? Math.max(0, diffDays(start, due)) : 0; let from = start; return steps.map((s) => { const [title, at, hours] = Array.isArray(s) ? s : [s.title, s.at, s.hours ?? (s.estimate ? s.estimate / 60 : null)], d = s.due || (due && at != null ? addDays(start, Math.round(n * at)) : null), out = { title, due: d, start: d ? (from <= d ? from : d) : null, estimate: hours ? Math.round(hours * 60) : null }; if (d) from = d < due ? addDays(d, 1) : d; return out; }); }
export function createProject({ title, desc = '', start, due = null, icon, color, template, columns, tasks = [], goalId = null, status = 'active', more }) {
  const tp = TEMPLATES.find((t) => t.id === template), cols = columns?.length ? columns.map((c, i) => (typeof c === 'string' ? { id: 'c' + i, name: c, color: ['cocoa', 'cheese', 'caramel', 'sea', 'taro', 'matcha'][i % 6], ...(i === columns.length - 1 && { done: true }) } : c)) : tp?.columns ? tp.columns.map(([id, name, color, done]) => ({ id, name, color, ...(done && { done: true }) })) : COLUMNS();
  return store.tx(`開新專案「${title}」`, () => { const p = store.create('project', { title, desc, start: start || (tasks.some((t) => t.due) || due ? today() : null), due, icon: icon || tp?.icon || null, color: color || null, columns: cols, goalId, status, ...(tp && { template: tp.id }), ...more }); tasks.forEach((t, i) => addTask(store.peek(p.id), { title: t.title, due: t.due || null, start: t.start || null, estimate: t.estimate || null, note: t.note || '', order: i + 1, ...(t.stage && { columnId: cols.find((c) => c.name === t.stage || c.id === t.stage)?.id || cols[0].id }) })); return store.peek(p.id); });
}

// ── 里程碑 ──
export const marksOf = (p) => (p.marks || []).slice().sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
export const newMark = (title, date) => ({ id: shortId(), title, date, done: false });

/** 這段時間做了什麼、卡在哪裡：Markdown，週報和工具都用它 */
export function reportOf(p, days = 7) {
  const T = today(), pr = progressOf(p), did = lately(p, days), late = alive(p.id).filter((t) => isLate(t)), doing = alive(p.id).filter((t) => isTaskOpen(t) && t.status === 'doing'), wait = alive(p.id).filter((t) => t.status === 'waiting'), next = nextOf(p).filter((t) => !doing.includes(t) && !late.includes(t)).slice(0, 5), f = forecast(p), li = (l, x = () => '') => l.map((t) => `- ${titleOf(t)}${x(t)}`).join('\n'), when = (t) => (t.due ? `（${fmtRelDay(t.due)}）` : '');
  return [`**進度** ${pr.done}/${pr.total}${p.due ? `，${fmtShort(p.due)} 截止，${leftText(p)}` : ''}`, f?.end && `照最近的速度（一週 ${f.week} 件），大約 ${fmtShort(f.end)} 做完${f.over > 0 ? `，比期限晚 ${f.over} 天` : f.over != null && f.over < 0 ? `，比期限早 ${-f.over} 天` : ''}。`, did.length ? `**這 ${days} 天做完的**\n${li(did)}` : `這 ${days} 天沒有做完的項目。`, late.length && `**過期了**\n${li(late, (t) => `（${fmtShort(t.due)}）`)}`, doing.length && `**正在做**\n${li(doing, when)}`, wait.length && `**在等別人**\n${li(wait)}`, next.length && `**接下來**\n${li(next, when)}`, marksOf(p).some((m) => !m.done && m.date >= T) && `**下一個里程碑** ${marksOf(p).find((m) => !m.done && m.date >= T).title}（${fmtRelDay(marksOf(p).find((m) => !m.done && m.date >= T).date)}）`].filter(Boolean).join('\n\n');
}
