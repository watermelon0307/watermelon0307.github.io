import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'academy', name: '學院', en: 'Academy', icon: 'graduation-cap', tint: 'taro', group: 'learn', order: 1, base: import.meta.url, desc: '日文、韓文、考試、作業與學習紀錄', keywords: 'JLPT TOPIK 日文 韓文 考試 作業 課表',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
