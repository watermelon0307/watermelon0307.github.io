import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { focusTools } from './tools.mjs';
import { boot, focusReminders } from './clock.mjs';

const parts = () => import('./parts.mjs');
export default defineModule({
  id: 'focus', name: '專注', en: 'Focus', icon: 'timer', tint: 'strawberry', group: 'core', order: 9, base: import.meta.url, desc: '番茄鐘、自習室、專注紀錄', keywords: '番茄鐘 計時 自習室 pomodoro',
  tools: focusTools,
  acts: () => [{ label: '專注 25 分鐘', icon: 'timer', tool: 'start_focus', args: { minutes: 25 } }, { label: '這週專注多久', icon: 'chart-column', tool: 'focus_report', args: { days: 7 } }],
  commands: [{ id: 'focus.start', title: '開始專注', icon: 'timer', keywords: '番茄鐘 計時 專心', run: () => go('#/focus?start=0') }],
  quick: [{ id: 'focus', title: '專注', act: '開始專注', icon: 'timer', tint: 'strawberry', order: 11, tool: 'start_focus', verb: '開始專注', run: () => go('#/focus'), args: async (t) => (await focusTools.find((x) => x.name === 'start_focus').match('專注' + t))?.args || { title: t } }],
  settings: [{ id: 'focus', cat: 'ui', page: true, title: '專注', note: '時長、休息、白噪音', icon: 'timer', order: 24, load: () => parts().then((m) => ({ default: m.PrefsPanel })) }],
  slots: { status: { load: () => parts().then((m) => m.Pill), order: 2 }, overlay: { load: () => parts().then((m) => m.PhonePill), order: 7 } },
  onBoot() { boot(); addReminders('focus', focusReminders); }
});
