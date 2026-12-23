import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { tasksOn, setTaskDone, calTz } from '../../core/agenda.mjs';
import { addReminders } from '../../core/remind.mjs';
import { today, fmtRelDay, fmtDuration, dateOf, timeOf, toISO, addMinutes } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), N = (title, extra) => ({ type: 'integer', title, minimum: 1, ...extra }), LIST = (title, items = { type: 'string' }) => ({ type: 'array', title, items }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const heavy = () => import('./tools.mjs');
// 工具：這裡只有名稱、說明、參數；真正做事、預覽、認句子都在 tools.mjs，用到才載入
const T = (name, title, perm, icon, desc, params, more = {}) => ({ name, title, perm, icon, desc, params, ...more, run: async (a, ctx) => (await heavy()).run[name](a, ctx || {}), match: async (t, ctx) => (await heavy()).match[name]?.(t, ctx) || null, ...(perm !== 'read' && perm !== 'create' && { preview: async (a) => (await heavy()).preview[name]?.(a) }) });
const DATE = '日期，寫成 YYYY-MM-DD', PICK = { id: S('待辦編號'), title: S('標題或標題的一部分（沒有編號時用）') };
const FIELDS = { due: S(`期限，${DATE}`), dueTime: S('期限的時刻 HH:mm'), start: S(`打算哪天做（沒做也不算遲到），${DATE}`), plannedAt: S('排進日曆的時間 YYYY-MM-DDTHH:mm'), estimate: N('預估幾分鐘', { maximum: 6000 }), priority: S('重要性', { enum: ['low', 'normal', 'high', 'critical'] }), project: S('專案名稱或編號'), assignee: S('負責人或在等誰'), note: S('備註'), repeat: S('重複方式，例如「每週五」；拿掉重複就給空字串'), remind: { type: 'array', title: '提前幾分鐘提醒，0＝時間到', items: { type: 'integer' } }, checklist: LIST('檢查清單') };
const when = (a) => (a.due ? `${fmtRelDay(dateOf(a.due))}${a.dueTime ? ` ${a.dueTime} 前` : '前'}` : a.plannedAt ? `${fmtRelDay(dateOf(a.plannedAt))} ${timeOf(a.plannedAt)}` : a.start || a.date ? `${fmtRelDay(dateOf(a.start || a.date))}做` : '');
const brief = (a) => ['待辦', when(a), a.estimate && fmtDuration(a.estimate), { critical: '重要', high: '優先' }[a.priority], ...(a.tags || []).map((t) => '#' + t)].filter(Boolean).join('・'), late = () => tasksOn(today()).late.length;

export default defineModule({
  id: 'tasks', name: '待辦', en: 'Tasks', icon: 'check-circle', tint: 'cheese', group: 'core', order: 4, base: import.meta.url, desc: '待辦清單、四象限、1-3-5、小步驟', keywords: '任務 清單 todo GTD 行動模式 拖延 下一步 估時',
  badge: () => { const t = tasksOn(today()); return [...t.late, ...t.due, ...t.plan].filter((x) => !x.someday).length || null; },
  commands: [
    { id: 'tasks.new', title: '新增待辦', icon: 'plus', keywords: 'todo 加一件 任務', run: () => go('#/tasks?new=1') },
    { id: 'tasks.go', title: '幫我開始第一步', icon: 'footprints', keywords: '行動模式 拖延 不想動 下一步 五分鐘 開始做', run: () => go('#/tasks/go') },
    { id: 'tasks.light', title: '今天很累，少做一點', icon: 'battery-low', keywords: '低負擔 減量 休息 順延', run: () => import('./light.mjs').then((m) => m.openLight()) },
    { id: 'tasks.five', title: '排今天的 1-3-5', icon: 'list-numbers', keywords: '一件大事 三件中事 五件小事', run: () => go('#/tasks?as=five') },
    { id: 'tasks.gtd', title: '一條一條想清楚', icon: 'funnel', keywords: 'GTD 釐清 收集 回顧 整理待辦', run: () => go('#/tasks?as=gtd') },
    { id: 'tasks.matrix', title: '四象限', icon: 'grid-four', keywords: '重要 緊急 艾森豪', run: () => go('#/tasks?as=matrix') },
    { id: 'tasks.week', title: '這週的待辦', icon: 'columns', keywords: '週計畫 一週', run: () => go('#/tasks?as=week') }
  ],
  tools: [
    T('create_task', '新增待辦', 'create', 'check-circle', '新增一件要做的事。有明確開始時刻、會佔用時間的活動（開會、上課、聚餐）請用 create_event。「明天前交」用 due，「打算明天做」用 start。', obj({ title: S('要做什麼'), ...FIELDS, date: S('預設的日子'), tags: LIST('標籤'), parent: S('母項的標題或編號') }, ['title']), { core: true, keywords: '加待辦 提醒我 記得 todo 任務', brief }),
    T('create_tasks', '一次新增好幾件待辦', 'create', 'list-checks', '一次新增好幾件待辦。items 一件一件列；或把一行一件的文字放在 text。', obj({ items: LIST('待辦', obj({ title: S('要做什麼'), ...FIELDS, tags: LIST('標籤') }, ['title'])), text: S('一行一件的文字'), project: S('全部放進這個專案') }), { keywords: '批次 多筆 清單', bulk: (a) => a.items?.length || String(a.text || '').split('\n').filter((x) => x.trim()).length || 1, brief: (a) => (a.items ? `${a.items.length} 件待辦：${a.items.slice(0, 3).map((x) => x.title).join('、')}${a.items.length > 3 ? '…' : ''}` : '好幾件待辦') }),
    T('update_task', '修改待辦', 'update', 'pencil-simple', '改一件或好幾件待辦的內容：標題（new_title）、期限、重要性、專案、狀態等。只給要改的欄位。date 是「改到這一天」，會自己決定改期限還是改打算哪天做。', obj({ ...PICK, ids: LIST('好幾件的編號'), new_title: S('新的標題'), ...FIELDS, date: S(`改到這一天，${DATE}`), status: S('狀態', { enum: ['todo', 'doing', 'waiting', 'done', 'cancelled'] }), tags: LIST('標籤（整個換掉）'), add_tags: LIST('多加的標籤') }), { core: true, keywords: '改期 延後 改到', bulk: (a) => a.ids?.length || 1 }),
    T('complete_task', '完成待辦', 'update', 'check', '把待辦打勾，或用 done:false 改回還沒完成。重複的待辦會跳到下一次。', obj({ ...PICK, ids: LIST('好幾件的編號'), done: { type: 'boolean', title: '完成', default: true } }), { core: true, keywords: '做完了 打勾', bulk: (a) => a.ids?.length || 1 }),
    T('delete_task', '刪除待辦', 'delete', 'trash', '把待辦移到垃圾桶（底下的子任務一起），可以復原。', obj({ ...PICK, ids: LIST('好幾件的編號') }), { bulk: (a) => a.ids?.length || 1 }),
    T('list_tasks', '看待辦', 'read', 'list-checks', '列出待辦。list：today 今天（含過期）、week 接下來七天、all 全部、waiting 等別人、loose 還沒整理、someday 將來也許、done 最近完成的。', obj({ list: S('哪個清單', { enum: ['today', 'week', 'all', 'waiting', 'loose', 'someday', 'done'], default: 'today' }), date: S(`只看這一天，${DATE}；要看一段日子就再給 until`), until: S(`到哪一天為止，${DATE}`), project: S('專案'), tag: S('標籤'), query: S('標題或備註裡有這些字'), limit: N('幾件', { maximum: 100, default: 30 }) }), { core: true, keywords: '有哪些待辦 要做什麼' }),
    T('plan_today', '排今天的 1-3-5', 'update', 'list-numbers', '從還沒做的事裡挑一件大事、三件中的、五件小的，排成今天的計畫。', obj({}), { keywords: '安排今天 計畫 先做什麼', bulk: () => 1 }),
    T('split_task', '把待辦拆成小步驟', 'update', 'footprints', '把一件事拆成 2～5 分鐘就做得完的小步驟，方便馬上開始。steps 直接給你想好的步驟；as 用 subtasks 會變成子任務。', obj({ ...PICK, steps: LIST('步驟', obj({ title: S('要做的動作'), minutes: N('幾分鐘', { maximum: 5 }) }, ['title'])), as: S('變成什麼', { enum: ['steps', 'subtasks'], default: 'steps' }) }), { keywords: '拆解 微任務 不知道怎麼開始' }),
    T('next_step', '現在的下一步', 'read', 'footprints', '說出正在做的事（或指定的待辦）下一個小動作是什麼。', obj(PICK), { keywords: '現在做什麼 從哪裡開始 第一步' }),
    T('reschedule_overdue', '重新排過期的待辦', 'update', 'calendar-check', '把過期的待辦改到別天。to：today 全部改今天、spread 攤到接下來幾天、或給一個日期。', obj({ to: S('改到哪裡', { default: 'spread' }) }), { keywords: '過期 逾期 延後', bulk: late }),
    T('lighten_today', '今天少做一點', 'update', 'battery-low', '今天很累或時間不夠時：只留必要的，其他換到之後比較空的日子。', obj({}), { keywords: '很累 低負擔 減量 順延', bulk: () => 1 }),
    T('estimate_task', '估要花多久', 'read', 'hourglass', '用以前做過的類似待辦，估這件事大概要花多久，並說明依據。', obj({ ...PICK, save: { type: 'boolean', title: '順便填進待辦的預估' } }), { keywords: '估時 多久 幾分鐘' })
  ],
  widgets: [
    { id: 'tasks.next', title: '下一步', desc: '正在做的事，只看下一個小動作', icon: 'footprints', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.Next) },
    { id: 'tasks.five', title: '今天的 1-3-5', desc: '一件大事、三件中的、五件小的', icon: 'list-numbers', sizes: ['m', 'l'], load: () => import('./widgets.mjs').then((m) => m.Five) }
  ],
  settings: [{ id: 'tasks', title: '待辦', icon: 'check-circle', order: 15, load: () => import('./settings.mjs') }],
  samples({ create, day, at, ids }) {
    create('task', { title: '買牛奶和貓砂', category: 'life', estimate: 15, order: 11 }); create('task', { title: '想一下明年想學什麼', order: 12, someday: true });
    create('task', { title: '主城的美術排程', status: 'waiting', assignee: ids.an, waitingSince: at(-2, '16:00'), projectId: ids.game, columnId: 'todo', order: 13, category: 'work' }); create('task', { title: '寄出合約', due: day(-1), priority: 'high', estimate: 10, category: 'work', order: 14 });
    for (const [title, est, min, k] of [['整理會議重點', 20, 35, -4], ['整理訪談筆記', 30, 40, -9], ['寄發票給廠商', 10, 8, -6]]) { const t = create('task', { title, estimate: est, spentMinutes: min, status: 'done', doneAt: at(k, '17:00'), category: 'work' }); create('session', { type: 'track', taskId: t.id, startAt: at(k, '16:00'), endAt: addMinutes(at(k, '16:00'), min), minutes: min, category: 'work' }); }
  },
  onBoot() {
    addReminders('tasks', async ({ from, to }) => [...await taskAlerts(from, to), ...care(from, to), ...five(from, to)]);
    keepStickyInStep();
  }
});

// 待辦的提醒。做完、延後都可以直接在提醒上按
async function taskAlerts(from, to) {
  const { remindersFor } = await import('../../cal/remind.mjs'), list = store.all('task', { archived: false }).filter((t) => t.reminders?.length && t.status !== 'done' && t.status !== 'cancelled'); if (!list.length) return [];
  return remindersFor(list, { from: toISO(new Date(from)), to: toISO(new Date(to)), tz: calTz() }).map((r) => { const id = r.event.id; return { key: 'task:' + r.key, at: r.at, title: r.event.title, body: r.text, icon: 'check-circle', open: '#/tasks/' + id, urgent: r.urgent, actions: [{ id: 'done', label: '做完了', run: () => setTaskDone(id) }, { id: 'go', label: '開始做', run: () => go('#/tasks/go/' + id) }] }; });
}
// 關心提醒：預設關閉。停下來一陣子問一次就好，同一段不會再問第二次
// 五分鐘倒數時人常常在別的 App 裡做事，時間到要叫得到；人就在那一頁時畫面自己會說，不用再跳一張
function five(from, to) {
  const g = settings.peek('tasks.go', null), at = g?.five?.left == null ? Date.parse(g?.five?.endAt || '') : NaN, t = g?.taskId && store.peek(g.taskId); if (!(at >= from && at <= to) || !t || t.deletedAt) return [];
  if (at <= Date.now() && !document.hidden && location.hash.startsWith('#/tasks/go')) return []; return [{ key: `tasks:five:${g.five.endAt}`, at, title: '五分鐘到了', body: `「${t.title}」要繼續嗎？停在這裡也可以。`, icon: 'timer', open: '#/tasks/go/' + g.taskId }];
}
function care(from, to) {
  const c = settings.peek('tasks.care', null), g = settings.peek('tasks.go', null), t = g?.taskId && store.peek(g.taskId); if (!c?.on || !g?.since || !t || t.deletedAt || t.status === 'done') return [];
  const at = Date.parse(addMinutes(g.at, c.minutes || 30)); return at >= from && at <= to ? [{ key: `tasks:care:${g.taskId}:${g.at}`, at, title: `「${t.title}」還順利嗎？`, body: '卡住了可以一起看看，想休息也沒關係。', icon: 'footprints', open: '#/tasks/go/' + g.taskId }] : [];
}
// 便利貼和它的待辦是同一件事：日期、負責人改了一邊，另一邊跟著改（復原時也一起）
const SHARED = ['due', 'start', 'assignee'];
function keepStickyInStep() {
  let busy = false;
  store.on((e) => {
    if (busy || e.type !== 'change' || !e.changes) return; const pairs = [];
    for (const c of e.changes) { const id = c.id || c.after?.id || c.before?.id, o = id && store.peek(id); if (!o || o.deletedAt) continue; if (o.kind === 'sticky' && o.taskId) pairs.push([o, store.peek(o.taskId)]); else if (o.kind === 'task' && o.source?.kind === 'sticky') pairs.push([o, store.peek(o.source.id)]); }
    const todo = pairs.filter(([a, b]) => b && !b.deletedAt && SHARED.some((k) => (a[k] || null) !== (b[k] || null))); if (!todo.length) return;
    busy = true; try { for (const [a, b] of todo) store.update(b.id, Object.fromEntries(SHARED.map((k) => [k, a[k] || null])), { undo: false }); } finally { busy = false; }
  });
}
