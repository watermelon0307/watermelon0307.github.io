import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'contacts', name: '名片夾', en: 'Contacts', icon: 'address-book', tint: 'sea', group: 'small', order: 12, base: import.meta.url, desc: '聯絡人、生日與往來紀錄', keywords: '聯絡人 名片 人',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
