import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'pets', name: '寵物', en: 'Pets', icon: 'paw-print', tint: 'caramel', group: 'life', order: 7, base: import.meta.url, desc: '毛孩的飲食、就醫、疫苗與照片', keywords: '貓 狗 疫苗',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
