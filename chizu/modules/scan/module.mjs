import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'scan', name: '掃描儀', en: 'Scanner', icon: 'scan', tint: 'cocoa', group: 'tool', order: 7, base: import.meta.url, desc: '拍文件、拉正、變成 PDF', keywords: '掃描 文件 QR',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
