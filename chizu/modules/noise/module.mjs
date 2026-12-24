import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'noise', name: '白噪音', en: 'Noise', icon: 'waves', tint: 'sea', group: 'small', order: 23, base: import.meta.url, desc: '雨聲、咖啡館、壁爐，自己調', keywords: '環境音 雨聲 放鬆',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
