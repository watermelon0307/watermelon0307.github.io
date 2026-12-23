import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), N = (title, extra) => ({ type: 'integer', title, minimum: 1, ...extra }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const heavy = () => import('./tools.mjs'), T = (name, title, perm, icon, desc, params, more = {}) => ({ name, title, perm, icon, desc, params, ...more, run: async (a) => (await heavy()).run[name](a), match: async (t) => (await heavy()).match[name]?.(t) || null, ...(perm === 'update' && { preview: async (a) => (await heavy()).preview(name, a) }) });
// 沒有在計時就不用下載計時的程式：有存著的、這裡按了開始、或別的視窗開始了，才載入
const going = () => { try { return !!localStorage.getItem('chizu.focus'); } catch { return false; } };
const needed = typeof addEventListener === 'function' ? new Promise((ok) => { if (going()) return ok(); addEventListener('chizu-focus', ok, { once: true }); addEventListener('storage', () => going() && ok()); }) : new Promise(() => {});

export default defineModule({
  id: 'focus', name: '專注', en: 'Focus', icon: 'timer', tint: 'strawberry', group: 'core', order: 9, base: import.meta.url, desc: '番茄鐘、自習室、專注紀錄', keywords: '番茄鐘 計時 自習室 pomodoro 倒數 讀書 五分鐘 專心',
  commands: [
    { id: 'focus.start', title: '開始專注', icon: 'timer', keywords: '番茄鐘 計時 自習室 專心', run: () => go('#/focus') },
    { id: 'focus.five', title: '先做五分鐘', icon: 'sprout', keywords: '拖延 開始 五分鐘', run: () => go('#/focus?start=5') }
  ],
  tools: [
    T('start_focus', '開始專注', 'create', 'timer', '開始一段專注計時，畫面會變成倒數。一次只能有一段；正在手動計時的會先記下來。mode：pomodoro 倒數、countup 正計時、five 先做五分鐘（使用者說不想動、拖延時適合）。', obj({ minutes: N('幾分鐘', { maximum: 240, description: '不填就用使用者平常的長度' }), task: S('哪一件待辦', { description: '待辦的標題或編號' }), title: S('在做什麼', { description: '不是待辦時，用一句話寫' }), mode: S('怎麼計時', { enum: ['pomodoro', 'countup', 'five'] }), noise: S('要放的白噪音', { description: '例如「雨天窗邊」' }) }), { core: true, keywords: '番茄鐘 計時 專心 讀書 倒數', brief: (a) => `開始專注${a.minutes ? ` ${a.minutes} 分鐘` : ''}${a.task || a.title ? `：${a.task || a.title}` : ''}` }),
    T('stop_focus', '結束專注', 'update', 'square', '結束正在計時的專注或手動計時，把時間記下來。note 寫剛剛做了什麼；done 為 true 時把待辦勾掉。', obj({ note: S('做了什麼'), done: { type: 'boolean', title: '待辦也勾掉' } }), { keywords: '停止計時 收工', brief: () => '結束計時並記下來' }),
    T('pause_focus', '暫停或繼續專注', 'create', 'pause', '暫停正在計時的專注，或把暫停的繼續。', obj({ resume: { type: 'boolean', title: '繼續（不是暫停）' } }), { keywords: '暫停 繼續 等一下', brief: (a) => (a.resume ? '繼續計時' : '暫停計時') }),
    T('focus_status', '現在專注到哪', 'read', 'timer', '正在做什麼、還剩幾分鐘、今天專注了多久。', obj({}), { keywords: '還剩多久 剩幾分鐘' })
  ],
  settings: [{ id: 'focus', title: '專注', icon: 'timer', order: 13, load: () => import('./settings.mjs') }],
  slots: { status: { load: () => needed.then(() => import('./status.mjs')), order: 4 }, overlay: { load: () => needed.then(() => import('./screen.mjs')), order: 4 } }
});
