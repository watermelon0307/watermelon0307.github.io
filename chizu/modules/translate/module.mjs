import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'translate', name: '翻譯', en: 'Translate', icon: 'translate', tint: 'taro', group: 'tool', order: 8, base: import.meta.url, desc: '文字、圖片、文件與術語表', keywords: '翻譯 語言',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
