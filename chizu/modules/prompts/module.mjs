import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'prompts', name: '提示詞庫', en: 'Prompts', icon: 'quotes', tint: 'cheese', group: 'small', order: 7, base: import.meta.url, desc: '提示詞、變數與版本', keywords: 'prompt 咒語',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
