import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

// 沒有在計時就不用下載計時的程式：有存著的、這裡按了開始、或別的視窗開始了，才載入
const going = () => { try { return !!localStorage.getItem('chizu.focus'); } catch { return false; } };
const needed = typeof addEventListener === 'function' ? new Promise((ok) => { if (going()) return ok(); addEventListener('chizu-focus', ok, { once: true }); addEventListener('storage', () => going() && ok()); }) : new Promise(() => {});

export default defineModule({
  id: 'focus', name: '專注', en: 'Focus', icon: 'timer', tint: 'strawberry', group: 'core', order: 9, base: import.meta.url, desc: '番茄鐘、自習室、專注紀錄', keywords: '番茄鐘 計時 自習室 pomodoro 倒數 讀書 五分鐘 專心',
  commands: [
    { id: 'focus.start', title: '開始專注', icon: 'timer', keywords: '番茄鐘 計時 自習室 專心', run: () => go('#/focus') },
    { id: 'focus.five', title: '先做五分鐘', icon: 'sprout', keywords: '拖延 開始 五分鐘', run: () => go('#/focus?start=5') }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  settings: [{ id: 'focus', title: '專注', icon: 'timer', order: 13, load: () => import('./settings.mjs') }],
  slots: { status: { load: () => needed.then(() => import('./status.mjs')), order: 4 }, overlay: { load: () => needed.then(() => import('./screen.mjs')), order: 4 } }
});
