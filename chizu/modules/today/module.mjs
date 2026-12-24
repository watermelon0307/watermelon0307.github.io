import { defineModule } from '../../core/registry.mjs';

const W = (id, title, desc, icon, sizes, more) => ({ id: 'today.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[id]), ...more });
export default defineModule({
  id: 'today', name: '今日', alias: ['首頁', '主頁', '今日頁'], en: 'Today', icon: 'sun', tint: 'cheese', group: 'core', order: 1, required: true, base: import.meta.url, desc: '一眼看完今天：待辦、日程和你排的小工具', keywords: '首頁 主頁 簡報 小工具 widget',
  widgets: [
    W('tasks', '今天的待辦', '今天到期、過期和正在做的', 'check-circle', ['s', 'm', 'l']),
    W('schedule', '今天的日程', '時間、地點和中間的空檔', 'calendar-blank', ['s', 'm', 'l']),
    W('week', '這一週', '七天各排了多少', 'calendar-dots', ['m', 'l']),
    W('month', '月曆', '點一天看那天的安排', 'calendar', ['m', 's']),
    W('tomorrow', '明天', '先看一眼明天有什麼', 'moon', ['s', 'm', 'l']),
    W('notes', '最近的筆記', '最近改過的幾篇', 'note', ['s', 'm', 'l']),
    W('inbox', '收件箱', '還沒整理的靈感', 'tray', ['s', 'm']),
    W('projects', '專案進度', '進行中的專案做到哪裡', 'kanban', ['s', 'm', 'l']),
    W('habits', '習慣', '點一下就記一次', 'plant', ['s', 'm', 'l']),
    W('focus', '專注', '開始一段不被打擾的時間', 'timer', ['s', 'm']),
    W('done', '今天完成的', '回頭看看做了哪些', 'checks', ['s', 'm']),
    W('pins', '捷徑', '釘選的內容和常用功能', 'push-pin', ['s', 'm', 'l'])
  ],
  tools: () => import('./late.mjs').then((m) => m.prepared.then(() => m.tools)),
  commands: [{ id: 'today.brief', title: '唸今天的簡報', icon: 'speaker-high', keywords: '朗讀 早報 晨報', run: () => import('./brief.mjs').then((m) => m.readAloud()) }]
});
