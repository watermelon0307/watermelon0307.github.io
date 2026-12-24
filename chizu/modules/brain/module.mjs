import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'brain', name: '第二大腦', en: 'Brain', icon: 'brain', tint: 'sea', group: 'learn', order: 3, base: import.meta.url, desc: '連結、問答、來源、重複與遺忘', keywords: '知識庫 圖譜 RAG PARA Zettelkasten',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
