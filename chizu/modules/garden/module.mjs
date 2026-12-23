import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { settings } from '../../core/settings.mjs';

export default defineModule({
  id: 'garden', name: '花園', en: 'Garden', icon: 'sprout', tint: 'matcha', group: 'life', order: 6, base: import.meta.url, desc: '植物照顧、澆水與生長紀錄', keywords: '植物 澆水 盆栽 施肥 換盆 多肉',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'garden.add', title: '加一盆植物', icon: 'sprout', keywords: '盆栽 花園', run: () => import('./forms.mjs').then((m) => m.openPlant()) }],
  widgets: [{ id: 'garden.sill', title: '窗台', desc: '今天要澆水的植物', icon: 'sprout', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.SillBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).gardenSamples(ctx),
  onBoot() { addReminders('garden', async (range) => (await import('./tools.mjs')).reminders(range, { on: settings.peek('garden.remind', true), at: settings.peek('garden.remindAt', '08:40') })); }
});
