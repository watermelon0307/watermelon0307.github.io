import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const W = (id, title, desc, icon, sizes, more) => ({ id: 'today.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[id]), ...more });
export default defineModule({
  id: 'today', name: '今日', en: 'Today', icon: 'sun', tint: 'cheese', group: 'core', order: 1, required: true, base: import.meta.url, desc: '待辦、行程和自己排的小工具', keywords: '首頁 主頁 我的今日 簡報 小工具 佈局 widget',
  acts: () => [{ label: '今天有什麼事', icon: 'sun', tool: 'list_events', args: {} }, { label: '先做哪一件', icon: 'list-checks', tool: 'plan_day', args: {} }, { label: '明天有什麼事', icon: 'calendar-days', tool: 'list_events', args: { from: '明天' } }],
  widgets: [
    W('schedule', '今日行程', '時間、地點和中間的空檔', 'calendar-blank', ['s', 'm', 'l'], { tint: 'sea' }),
    W('tasks', '今日待辦', '今天到期、過期和正在做的', 'check-circle', ['s', 'm', 'l']),
    W('life', '生活紀錄', '飲水、習慣、心情，點一下就記', 'heart-pulse', ['s'], { tint: 'strawberry' }),
    W('focus', '專注計時', '番茄鐘，按下去就開始', 'timer', ['s', 'm'], { tint: 'strawberry' }),
    W('habits', '習慣島', '今天要做的，點一下就記一次', 'island', ['s', 'm', 'l'], { tint: 'matcha' }),
    W('notes', '最近筆記', '最近改過的幾篇', 'note', ['s', 'm', 'l'], { tint: 'taro' }),
    W('week', '這一週', '七天各排了多少', 'calendar-dots', ['m'], { tint: 'sea', full: true }),
    W('month', '月曆', '點一天看那天的安排', 'calendar', ['m'], { tint: 'sea', full: true }),
    W('tomorrow', '明天', '先看一眼明天有什麼', 'moon', ['s', 'm', 'l'], { tint: 'taro' }),
    W('inbox', '收件箱', '還沒整理的靈感', 'tray', ['s', 'm'], { tint: 'caramel' }),
    W('projects', '專案進度', '進行中的專案做到哪裡', 'kanban', ['s', 'm', 'l'], { tint: 'caramel' }),
    W('done', '今天完成的', '回頭看看做了哪些', 'checks', ['s', 'm'], { tint: 'matcha' }),
    W('pins', '捷徑', '釘選的內容和常用功能', 'push-pin', ['s', 'm', 'l'])
  ],
  commands: [{ id: 'today.edit', title: '編輯首頁佈局', icon: 'squares-four', keywords: '小工具 版面 自訂首頁', run: () => go('#/today?edit=1') }, { id: 'today.brief', title: '唸今天的簡報', icon: 'speaker-high', keywords: '朗讀 早報 晨報', run: () => import('./brief.mjs').then((m) => m.readAloud()) }]
});
