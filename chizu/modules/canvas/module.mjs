import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'canvas', name: '畫布', en: 'Canvas', icon: 'bezier-curve', tint: 'sea', group: 'make', order: 1, base: import.meta.url, desc: '無限畫布、流程圖、UML、心智圖', keywords: '白板 流程圖 架構圖 心智圖',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
