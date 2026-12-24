import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'capture', name: '截圖與辨識', en: 'Capture', icon: 'selection-plus', tint: 'sea', group: 'tool', order: 6, base: import.meta.url, desc: '截圖、錄影、文字辨識、貼圖置頂', keywords: '截圖 錄影 OCR 螢幕',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
