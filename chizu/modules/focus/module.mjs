import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { focusTools } from './tools.mjs';
import { boot, focusReminders } from './clock.mjs';

const parts = () => import('./parts.mjs');
// 只有專注小島自己用的東西：不進搜尋、不能連結
const K = (kind, name, icon, route, defaults) => ({ kind, name, icon, color: 'sea', noSearch: true, linkable: false, when: () => null, route, defaults });
export default defineModule({
  id: 'focus', name: '專注小島', short: '專注', en: 'Focus Island', icon: 'timer', tint: 'sea', group: 'core', order: 9, base: import.meta.url, desc: '你專注的時候，小島也在慢慢建設', keywords: '番茄鐘 計時 自習室 白噪音 環境音 沉浸 pomodoro focus',
  kinds: [K('focusset', '專注預設', 'bookmark', (o) => '#/focus?preset=' + o.id, { title: '', scene: 'isle', mix: null, mode: 'custom', minutes: 25, restMin: 5, play: true }), K('soundset', '音景', 'headphones', () => '#/focus/sound', { title: '', mix: {} }), K('soundfile', '自己的聲音', 'file-audio', () => '#/focus/sound', { title: '', blob: null, secs: 0 }), K('focusroom', '自習室', 'users', (o) => '#/focus/hall/' + o.id, { title: '', focus: 25, rest: 5, cards: [], me: {} })],
  tools: focusTools,
  acts: () => [{ label: '專注 25 分鐘', icon: 'timer', tool: 'start_focus', args: { minutes: 25 } }, { label: '這週專注多久', icon: 'chart-column', tool: 'focus_report', args: { days: 7 } }],
  commands: [{ id: 'focus.start', title: '開始專注', icon: 'timer', keywords: '番茄鐘 計時 專心', run: () => go('#/focus?start=0') }, { id: 'focus.plan', title: '階段專注', icon: 'list-ordered', keywords: '拆解 番茄鐘 幾輪 AI 自習室', run: () => go('#/focus/plan') }, { id: 'focus.sound', title: '環境音', icon: 'headphones', keywords: '白噪音 雨聲 混音器 音景', run: () => go('#/focus/sound') }, { id: 'focus.log', title: '專注紀錄', icon: 'chart-column', keywords: '統計 時間分布 熱力圖', run: () => go('#/focus/log') }, { id: 'focus.hall', title: '自習室', icon: 'users', keywords: '共同專注 一起讀書', run: () => go('#/focus/hall') }],
  quick: [{ id: 'focus', title: '專注', act: '開始專注', icon: 'timer', tint: 'sea', order: 11, tool: 'start_focus', verb: '開始專注', run: () => go('#/focus'), args: async (t) => (await focusTools.find((x) => x.name === 'start_focus').match('專注' + t))?.args || { title: t } }],
  settings: [{ id: 'focus', cat: 'ui', page: true, title: '專注', note: '時長、休息、環境音', icon: 'timer', order: 24, load: () => parts().then((m) => ({ default: m.PrefsPanel })) }],
  slots: { status: { load: () => parts().then((m) => m.Pill), order: 2 }, overlay: { load: () => parts().then((m) => m.PhonePill), order: 7 } },
  onBoot() { boot(); addReminders('focus', focusReminders); }
});
