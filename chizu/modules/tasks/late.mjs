// 指令、工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { tasksOn } from '../../core/agenda.mjs';
import { today, fmtRelDay, fmtDuration, dateOf, timeOf } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { describe } from '../../cal/recur.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), N = (title, extra) => ({ type: 'integer', title, minimum: 1, ...extra }), LIST = (title, items = { type: 'string' }) => ({ type: 'array', title, items }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const heavy = () => import('./tools.mjs');
// 工具：這裡只有名稱、說明、參數；真正做事、預覽、認句子都在 tools.mjs，用到才載入
const T = (name, title, perm, icon, desc, params, more = {}) => ({ name, title, perm, icon, desc, params, rich: ['repeat'], ...more, run: async (a, ctx) => (await heavy()).run[name](a, ctx || {}), match: async (t, ctx) => (await heavy()).match[name]?.(t, ctx) || null, ...(perm !== 'read' && perm !== 'create' && { preview: async (a) => (await heavy()).preview[name]?.(a) }) });
const DATE = '日期，寫成 YYYY-MM-DD', PICK = { id: S('待辦編號'), title: S('標題或標題的一部分（沒有編號時用）') };
const FIELDS = { due: S(`期限，${DATE}`), dueTime: S('期限的時刻 HH:mm'), start: S(`打算哪天做（沒做也不算遲到），${DATE}`), plannedAt: S('排進日曆的時間 YYYY-MM-DDTHH:mm'), estimate: N('預估幾分鐘', { maximum: 6000 }), priority: S('重要性', { enum: ['low', 'normal', 'high', 'critical'] }), project: S('專案名稱或編號'), assignee: S('負責人或在等誰'), note: S('備註'), repeat: S('重複方式，例如「每週五」；拿掉重複就給空字串'), remind: { type: 'array', title: '提前幾分鐘提醒，0＝時間到', items: { type: 'integer' } }, checklist: LIST('檢查清單') };
// 重複的先說多久一次：「每天 08:00，明天開始」
const often = (a) => { let w = ''; try { w = typeof a.repeat === 'string' ? a.repeat : describe(a.repeat); } catch { w = '重複'; } const first = dateOf(a.due || a.plannedAt || a.start || a.date || today()), t = a.dueTime || (a.plannedAt ? timeOf(a.plannedAt) : ''); return `${w}${t ? ' ' + t : ''}${first > today() ? `，${fmtRelDay(first)}開始` : ''}`; };
const when = (a) => (a.repeat ? often(a) : a.due ? `${fmtRelDay(dateOf(a.due))}${a.dueTime ? ` ${a.dueTime} 前` : '前'}` : a.plannedAt ? `${fmtRelDay(dateOf(a.plannedAt))} ${timeOf(a.plannedAt)}` : a.start || a.date ? `${fmtRelDay(dateOf(a.start || a.date))}做` : '');
const brief = (a) => ['待辦', when(a), a.estimate && fmtDuration(a.estimate), { critical: '重要', high: '優先' }[a.priority], ...(a.tags || []).map((t) => '#' + t)].filter(Boolean).join('・'), late = () => tasksOn(today()).late.length;

export const commands = [
  { id: 'tasks.new', title: '新增待辦', icon: 'plus', keywords: 'todo 加一件 任務', run: () => go('#/tasks?new=1') },
  { id: 'tasks.go', title: '幫我開始第一步', icon: 'footprints', keywords: '行動模式 拖延 不想動 下一步 五分鐘 開始做', run: () => go('#/tasks/go') },
  { id: 'tasks.light', title: '今天很累，少做一點', icon: 'battery-low', keywords: '低負擔 減量 休息 順延', run: () => import('./light.mjs').then((m) => m.openLight()) },
  { id: 'tasks.five', title: '排今天的 1-3-5', icon: 'list-numbers', keywords: '一件大事 三件中事 五件小事', run: () => go('#/tasks?as=five') },
  { id: 'tasks.gtd', title: '一條一條想清楚', icon: 'funnel', keywords: 'GTD 釐清 收集 回顧 整理待辦', run: () => go('#/tasks?as=gtd') },
  { id: 'tasks.matrix', title: '四象限', icon: 'grid-four', keywords: '重要 緊急 艾森豪', run: () => go('#/tasks?as=matrix') },
  { id: 'tasks.week', title: '這週的待辦', icon: 'columns', keywords: '週計畫 一週', run: () => go('#/tasks?as=week') }
];
export const tools = [
  T('create_task', '新增待辦', 'create', 'check-circle', '新增一件要做的事。有明確開始時刻、會佔用時間的活動（開會、上課、聚餐）請用 create_event。「明天前交」用 due，「打算明天做」用 start。', obj({ title: S('要做什麼'), ...FIELDS, date: S('預設的日子'), tags: LIST('標籤'), parent: S('母項的標題或編號') }, ['title']), { core: true, keywords: '加待辦 提醒我 記得 todo 任務', brief }),
  T('create_tasks', '一次新增好幾件待辦', 'create', 'list-checks', '一次新增好幾件待辦。items 一件一件列；或把一行一件的文字放在 text。', obj({ items: LIST('待辦', obj({ title: S('要做什麼'), ...FIELDS, tags: LIST('標籤') }, ['title'])), text: S('一行一件的文字'), project: S('全部放進這個專案') }), { keywords: '批次 多筆 清單', bulk: (a) => a.items?.length || String(a.text || '').split('\n').filter((x) => x.trim()).length || 1, brief: (a) => (a.items ? `${a.items.length} 件待辦：${a.items.slice(0, 3).map((x) => x.title).join('、')}${a.items.length > 3 ? '…' : ''}` : '好幾件待辦') }),
  T('update_task', '修改待辦', 'update', 'pencil-simple', '改一件或好幾件待辦的內容：標題（new_title）、期限、重要性、專案、狀態等。只給要改的欄位。date 是「改到這一天」，會自己決定改期限還是改打算哪天做。', obj({ ...PICK, ids: LIST('好幾件的編號'), new_title: S('新的標題'), ...FIELDS, date: S(`改到這一天，${DATE}`), status: S('狀態', { enum: ['todo', 'doing', 'waiting', 'done', 'cancelled'] }), tags: LIST('標籤（整個換掉）'), add_tags: LIST('多加的標籤') }), { core: true, keywords: '改期 延後 改到', bulk: (a) => a.ids?.length || 1 }),
  T('sort_tasks', '待辦清單的順序', 'update', 'sort-ascending', '換待辦清單的排法：smart 依期限、priority 依重要性、new 新加的在前、manual 自己排。只改看的順序。', obj({ by: S('照什麼排', { enum: ['smart', 'priority', 'new', 'manual'] }) }, ['by']), { keywords: '排序 優先順序 期限' }),
  T('put_in_quadrant', '放進四象限', 'update', 'grid-four', '把一件待辦放到四象限的一格：重要、緊急各是或不是。沒有這件待辦就新增一件再放。', obj({ id: S('待辦編號'), title: S('標題；沒有這件就用它新增'), important: { type: 'boolean', title: '重要' }, urgent: { type: 'boolean', title: '緊急' } }, ['important', 'urgent']), { keywords: '重要 緊急 艾森豪 象限 先做 之後再說', bulk: () => 1 }),
  T('complete_task', '完成待辦', 'update', 'check', '把待辦打勾，或用 done:false 改回還沒完成。重複的待辦會跳到下一次。', obj({ ...PICK, ids: LIST('好幾件的編號'), done: { type: 'boolean', title: '完成', default: true } }), { tick: true, core: true, keywords: '做完了 打勾', bulk: (a) => a.ids?.length || 1 }),
  T('delete_task', '刪除待辦', 'delete', 'trash', '把待辦移到垃圾桶（底下的子任務一起），可以復原。', obj({ ...PICK, ids: LIST('好幾件的編號') }), { bulk: (a) => a.ids?.length || 1 }),
  T('list_tasks', '看待辦', 'read', 'list-checks', '列出待辦。list：today 今天（含過期）、week 接下來七天、all 全部、waiting 等別人、loose 還沒整理、someday 將來也許、done 最近完成的。', obj({ list: S('哪個清單', { enum: ['today', 'week', 'all', 'waiting', 'loose', 'someday', 'done'], default: 'today' }), date: S(`只看這一天，${DATE}；要看一段日子就再給 until`), until: S(`到哪一天為止，${DATE}`), project: S('專案'), tag: S('標籤'), query: S('標題或備註裡有這些字'), important: { type: 'boolean', title: '只看重要的（false 是只看不重要的）' }, urgent: { type: 'boolean', title: '只看緊急的' }, limit: N('幾件', { maximum: 100, default: 30 }) }), { core: true, keywords: '有哪些待辦 要做什麼 重要的事' }),
  T('when_due', '哪一天截止', 'read', 'calendar-clock', '問一件事是哪一天截止、哪一天要交：找過待辦、專案、日程（考試）、作業和資料庫的日期欄。', obj({ name: S('那件事的名稱') }, ['name']), { keywords: '期限 截止日 什麼時候交 死線 還有幾天' }),
  T('plan_today', '排今天的 1-3-5', 'update', 'list-numbers', '從還沒做的事裡挑一件大事、三件中的、五件小的，排成今天的計畫。', obj({}), { keywords: '安排今天 計畫 先做什麼', bulk: () => 1 }),
  T('split_task', '把待辦拆成小步驟', 'update', 'footprints', '把一件事拆成 2～5 分鐘就做得完的小步驟，方便馬上開始。steps 直接給你想好的步驟；as 用 subtasks 會變成子任務。', obj({ ...PICK, steps: LIST('步驟', obj({ title: S('要做的動作'), minutes: N('幾分鐘', { maximum: 5 }) }, ['title'])), as: S('變成什麼', { enum: ['steps', 'subtasks'], default: 'steps' }) }), { keywords: '拆解 微任務 不知道怎麼開始' }),
  T('next_step', '現在的下一步', 'read', 'footprints', '說出正在做的事（或指定的待辦）下一個小動作是什麼。', obj(PICK), { keywords: '現在做什麼 從哪裡開始 第一步' }),
  T('unstick', '卡住了怎麼辦', 'read', 'life-buoy', '做到一半做不下去的時候：找出是哪一種卡住（不知道怎麼開始、這一步太大、缺東西或在等人、不想做、一直分心），各給一個可以馬上做的小動作。不指定就是正在做的那一件。', obj(PICK), { keywords: '卡住 瓶頸 做不下去 沒動力 拖延 不想做 分心' }),
  T('reschedule_overdue', '重新排過期的待辦', 'update', 'calendar-check', '把過期的待辦改到別天。to：today 全部改今天、spread 攤到接下來幾天、或給一個日期。', obj({ to: S('改到哪裡', { default: 'spread' }) }), { keywords: '過期 逾期 延後', bulk: late }),
  T('lighten_today', '今天少做一點', 'update', 'battery-low', '今天很累或時間不夠時：只留必要的，其他換到之後比較空的日子。', obj({}), { keywords: '很累 低負擔 減量 順延', bulk: () => 1 }),
  T('estimate_task', '估要花多久', 'read', 'hourglass', '用以前做過的類似待辦，估這件事大概要花多久，並說明依據。', obj({ ...PICK, save: { type: 'boolean', title: '順便填進待辦的預估' } }), { keywords: '估時 多久 幾分鐘' })
];
