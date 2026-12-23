import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), N = (title, extra) => ({ type: 'integer', title, minimum: 1, ...extra }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) }), DATE = '日期，寫成 YYYY-MM-DD';
const heavy = () => import('./tools.mjs'), T = (name, title, perm, icon, desc, params, more = {}) => ({ name, title, perm, icon, desc, params, ...more, run: async (a) => (await heavy()).run[name](a), match: async (t, ctx) => (await heavy()).match[name]?.(t, ctx) || null, ...(['update', 'delete'].includes(perm) && { preview: async (a) => (await heavy()).preview[name]?.(a) }) });
const SHAPE = { frequency: S('多久一次', { enum: ['daily', 'weekdays', 'weekly', 'every', 'monthly'], description: 'daily 每天、weekdays 固定星期幾（搭配 days）、weekly 每週幾次（搭配 times）、every 每隔幾天（搭配 interval）、monthly 每月幾次（搭配 times）' }), days: { type: 'array', title: '星期幾', items: { type: 'integer', minimum: 1, maximum: 7 }, description: '1 是週一，7 是週日' }, times: N('幾次'), interval: N('隔幾天'), target: N('一天要多少', { description: '例如 8 杯的 8、20 分鐘的 20；只有「有做就好」的不用填' }), unit: S('單位', { description: '杯、頁、分鐘…；分鐘的會接到專注計時' }), avoid: { type: 'boolean', title: '想少做的', description: 'true 時 target 是上限，例如每週最多 2 杯手搖' }, remind: S('提醒時間', { description: 'HH:mm，例如 21:30' }), cue: S('接在什麼之後做') };

export default defineModule({
  id: 'habits', name: '習慣島', en: 'Habits', icon: 'tree-palm', tint: 'matcha', group: 'core', order: 8, base: import.meta.url, desc: '想養成的習慣，各自長成島上的一樣東西', keywords: '打卡 習慣 每天 養成 追蹤 喝水 運動 早睡',
  commands: [
    { id: 'habits.new', title: '新的習慣', icon: 'plant', keywords: '養成 打卡 每天', run: () => go('#/habits/new') },
    { id: 'habits.list', title: '打勾習慣', icon: 'list-checks', keywords: '打卡 清單 今天', run: () => { settings.set('habits.view', 'list'); go('#/habits'); } }
  ],
  tools: [
    T('create_habit', '新增習慣', 'create', 'plant', '新增一個想養成（或想少做）的習慣。使用者說「我想每天…」「我想養成…」「想戒…」時用。有期限、做一次就好的事請用 create_task。', obj({ title: S('習慣', { description: '短短的，例如「喝水」「睡前伸展」' }), ...SHAPE }, ['title']), { core: true, keywords: '習慣 養成 每天 打卡 戒', brief: (a) => `新增習慣「${a.title}」` }),
    T('log_habit', '記下習慣', 'create', 'check-circle', '記下某個習慣做了（打卡），或補記某一天。數量型的用 amount 加上去；skip 為 true 是那天跳過；clear 為 true 是把那天的清掉。', obj({ habit: S('哪一個習慣'), amount: { type: 'number', title: '多少', description: '例如喝了 2 杯就是 2；有做就好的不用填' }, date: S('哪一天', { description: `${DATE}，不填就是今天` }), skip: { type: 'boolean', title: '這天跳過' }, clear: { type: 'boolean', title: '清掉這天的紀錄' } }, ['habit']), { core: true, keywords: '打卡 做了 完成 喝了 補記 習慣', brief: (a) => `${a.skip ? '跳過' : a.clear ? '清掉' : '記下'}「${a.habit}」${a.amount ? ` ${a.amount}` : ''}${a.date ? `（${a.date}）` : ''}` }),
    T('habit_report', '看習慣紀錄', 'read', 'calendar-dots', '今天還有哪些習慣沒做、一段時間裡各做到幾天、通常星期幾做得到。只講事實，不評分。', obj({ habit: S('只看哪一個'), days: N('看最近幾天', { maximum: 366, default: 7 }) }), { keywords: '習慣 紀錄 做得怎樣 幾天' }),
    T('update_habit', '修改習慣', 'update', 'pencil-simple', '修改習慣的名稱、頻率、目標、提醒，或暫停、繼續。只填要改的。', obj({ habit: S('哪一個習慣'), title: S('新的名稱'), ...SHAPE, pause: { type: 'boolean', title: '暫停', description: 'true 暫停，false 繼續' } }, ['habit']), { keywords: '暫停 改成 提醒', brief: (a) => `修改「${a.habit}」` }),
    T('delete_habit', '刪除習慣', 'delete', 'trash', '刪除一個習慣和它的紀錄。只是想休息時請改用 update_habit 的 pause。', obj({ habit: S('哪一個習慣') }, ['habit']), { brief: (a) => `刪除「${a.habit}」` })
  ],
  // 只有真的設了提醒的人才載入規則
  onBoot: () => { addReminders('habits', async (range) => { if (!settings.peek('habits.remind', true) || !store.all('habit').some((h) => h.reminders?.length && !h.paused)) return []; const L = await import('./logic.mjs'); return L.remindersBetween(range, { log: (h, d) => L.tap(store.peek(h.id), d), skip: (h, d) => L.setSkip(h.id, d), open: (h) => go(`#/focus?start=${L.targetOf(h)}&habit=${h.id}`) }); }); }
});
