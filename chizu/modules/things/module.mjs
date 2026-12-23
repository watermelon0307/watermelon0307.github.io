import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';

export default defineModule({
  id: 'things', name: '收納盒', en: 'Things', icon: 'package', tint: 'cocoa', group: 'life', order: 5, base: import.meta.url, desc: '東西放哪裡、保固到什麼時候', keywords: '收納 物品 保固 位置 借出 搬家 盒子 說明書',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'things.put', title: '放東西', icon: 'package', keywords: '收納 記位置', run: () => import('./pick.mjs').then((m) => m.openPut()) },
    { id: 'things.find', title: '找東西放在哪', icon: 'search', keywords: '收納 位置', run: () => go('#/things') },
    { id: 'things.labels', title: '印收納盒的 QR 標籤', icon: 'qr-code', keywords: '標籤 盒子', run: () => import('./labels.mjs').then((m) => m.openLabels()) }
  ],
  widgets: [{ id: 'things.where', title: '東西放哪', desc: '打幾個字就知道在哪', icon: 'package', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.WhereBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).thingsSamples(ctx),
  onBoot() { addReminders('things', async (range) => (await import('./tools.mjs')).reminders(range, { on: settings.peek('things.remind', true), at: settings.peek('things.remindAt', '10:10') })); }
});
