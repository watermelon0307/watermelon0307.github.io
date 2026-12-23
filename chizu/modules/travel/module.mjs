import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';

export default defineModule({
  id: 'travel', name: '旅行', en: 'Travel', icon: 'luggage', tint: 'sea', group: 'life', order: 9, base: import.meta.url, desc: '行程、行李、票券、花費', keywords: '旅遊 行李 出國 自由行 機票 飯店 護照',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'travel.new', title: '開一本旅行', icon: 'luggage', keywords: '出國 自由行 規劃', run: () => import('./forms.mjs').then(async (m) => { const t = await m.openTrip(); if (t?.id) (await import('../../core/router.mjs')).go('#/travel/' + t.id); }) }],
  widgets: [{ id: 'travel.next', title: '下一趟旅行', desc: '倒數，玩的時候變成今天的行程', icon: 'luggage', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.TripBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).travelSamples(ctx),
  onBoot() { addReminders('travel', async (range) => (await import('./tools.mjs')).reminders(range)); }
});
