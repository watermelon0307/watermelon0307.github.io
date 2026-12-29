import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { failedDownload } from '../index.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { MODES, modeNow, modeOf, pickMode, matchMode } from './modes.mjs';

const W = (id, title, desc, icon, sizes, more) => ({ id: 'today.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[id]), ...more });
const S = (id, title, desc, icon, sizes, more) => ({ id: 'today.' + id, title, desc, icon, sizes, load: () => { loadCSS(new URL('./school.css', import.meta.url).href); return import('./school.mjs').then((m) => m[id]); }, ...more });
const useMode = (id) => import('./mode-pick.mjs').then((m) => m.useMode(id));
export default defineModule({
  id: 'today', name: '今日', en: 'Today', icon: 'sun', tint: 'cheese', group: 'core', order: 1, required: true, base: import.meta.url, desc: '待辦、行程和自己排的小工具', keywords: '首頁 主頁 我的今日 簡報 小工具 佈局 widget',
  acts: () => [{ label: '今天的安排', icon: 'sun', tool: 'daily_brief', args: {} }, { label: '先做哪一件', icon: 'list-checks', tool: 'plan_day', args: {} }, { label: '明天的安排', icon: 'calendar-days', tool: 'daily_brief', args: { when: 'tomorrow' } }],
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
    W('pins', '捷徑', '釘選的內容和常用功能', 'push-pin', ['s', 'm', 'l']),
    S('timetable', '課表', '每週固定的課和下一堂', 'graduation-cap', ['s', 'm'], { tint: 'sea', full: true }),
    S('homework', '作業', '還沒交的，照期限排', 'notebook', ['s', 'm', 'l'], { tint: 'matcha' }),
    S('exam', '考試', '離下一場還有幾天', 'clipboard-list', ['s', 'm', 'l'], { tint: 'strawberry' })
  ],
  tools: [{
    name:'daily_brief',title:'每日簡報',icon:'sun',perm:'read',area:'plan',
    desc:'列出今天剩下或明天的日程與待辦，不改動資料。',keywords:'今天 明天 待辦 日程 行程 安排 晨間簡報',
    params:{type:'object',properties:{when:{type:'string',title:'日期',enum:['today','tomorrow']}}},
    async run(args,ctx) {
      const {daily} = await import('./daily.mjs').catch(e => {
        if (ctx?.signal?.aborted || !failedDownload(e)) throw e;
        return import('./daily.mjs?retry=1');
      });
      if (ctx?.signal?.aborted) throw Error('已停止');
      return daily(args,ctx);
    }
  }, { name: 'change_mode', title: '切換介面模式', icon: 'layout-template', perm: 'update', keywords: '學生 工作 健康 生活 創作 極簡 自由 介面 版面', desc: '換一套首頁、導航和快捷工具。只換畫面，資料不動。', params: { type: 'object', required: ['mode'], properties: { mode: { type: 'string', enum: MODES.map((m) => m.id), description: MODES.map((m) => `${m.id} ${m.name}（${m.desc}）`).join('、') } } }, brief: (a) => modeOf(a.mode).name + '模式', match: matchMode,
    run(a) { if (!MODES.some((m) => m.id === a.mode)) throw new Error('沒有這個模式'); const was = modeOf(modeNow()).name, undo = pickMode(a.mode); return { message: undo ? `已換成${modeOf(a.mode).name}模式` : `現在就是${was}模式`, ...(undo && { undo }) }; } }],
  settings: [{ id: 'mode', cat: 'ui', title: '介面模式', icon: 'layout-template', order: 0.5, words: MODES.map((m) => m.name).join(' ') + ' 情境 版面', load: () => import('./mode-pick.mjs') }],
  commands: [...MODES.map((m) => ({ id: 'mode.' + m.id, title: `介面模式：${m.name}`, icon: m.icon, keywords: '切換 版面 情境 ' + m.desc, run: () => useMode(m.id) })), { id: 'today.edit', title: '編輯首頁佈局', icon: 'squares-four', keywords: '小工具 版面 自訂首頁', run: () => go('#/today?edit=1') }, { id: 'today.brief', title: '唸今天的簡報', icon: 'speaker-high', keywords: '朗讀 早報 晨報', run: () => import('./brief.mjs').then((m) => m.readAloud()) }]
});
