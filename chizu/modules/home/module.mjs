import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';

export default defineModule({
  id: 'home', name: '家務', en: 'Home', icon: 'house', tint: 'sea', group: 'life', order: 8, base: import.meta.url, desc: '輪流做的家事與家裡的大小事', keywords: '家事 打掃 家庭 家人 帳單 水電 濾網 維修 Wi-Fi 垃圾',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'home.us', title: '我們家這七天', icon: 'users', keywords: '家庭 家人 全家 行事曆 分享 購物', run: () => import('../../core/router.mjs').then((m) => m.go('#/home/us')) }, { id: 'home.chore', title: '加一件家事', icon: 'house', keywords: '家務 打掃 輪流', run: () => import('./forms.mjs').then((m) => m.openChore()) }, { id: 'home.away', title: '出門幾天，家事先停', icon: 'luggage', keywords: '旅行 不在家', run: () => import('./forms.mjs').then((m) => m.openAway()) }],
  widgets: [{ id: 'home.chores', title: '家事', desc: '今天可以做的，點一下就是做好了', icon: 'house', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.ChoreBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).homeSamples(ctx),
  onBoot() { addReminders('home', async (range) => (await import('./tools.mjs')).reminders(range)); }
});
