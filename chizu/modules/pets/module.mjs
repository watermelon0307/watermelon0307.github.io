import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';

export default defineModule({
  id: 'pets', name: '寵物', en: 'Pets', icon: 'paw-print', tint: 'caramel', group: 'life', order: 7, base: import.meta.url, desc: '毛孩的飲食、就醫、疫苗與照片', keywords: '貓 狗 疫苗 驅蟲 體重 獸醫 毛孩 走失',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'pets.record', title: '記寵物的疫苗、體重或看診', icon: 'paw-print', keywords: '毛孩 驅蟲', run: async () => { const [d, f] = await Promise.all([import('./data.mjs'), import('./forms.mjs')]), p = d.lastSeen(); return p ? f.openRecord(p.id) : f.openPet(); } }],
  widgets: [{ id: 'pets.today', title: '毛孩今天', desc: '餵食、散步、吃藥', icon: 'paw-print', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.PetBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).petsSamples(ctx),
  onBoot() { addReminders('pets', async (range) => (await import('./tools.mjs')).reminders(range)); }
});
