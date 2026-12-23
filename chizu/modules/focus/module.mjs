import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'focus', name: '專注', en: 'Focus', icon: 'timer', tint: 'strawberry', group: 'core', order: 9, base: import.meta.url, desc: '番茄鐘、自習室、專注紀錄', keywords: '番茄鐘 計時 自習室 pomodoro',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
