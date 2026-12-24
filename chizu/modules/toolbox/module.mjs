import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'toolbox', name: '工具箱', en: 'Toolbox', icon: 'toolbox', tint: 'caramel', group: 'tool', order: 10, base: import.meta.url, desc: '取色、尺規、放大鏡、改名、轉檔、QR', keywords: '取色器 尺規 正規式 批次 JSON',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
