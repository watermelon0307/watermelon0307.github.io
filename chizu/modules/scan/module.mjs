// 掃描儀。相機、找邊緣、PDF 都等用到才載。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'scan',
  name: '掃描儀',
  en: 'Scanner',
  icon: 'scan',
  tint: 'cocoa',
  group: 'tool',
  order: 7,
  base: import.meta.url,
  desc: '拍文件、拉正、變成 PDF',
  keywords: '掃描 文件 QR 條碼 名片 收據 白板 PDF 拉正',
  kinds: [
    {
      kind: 'scan',
      name: '掃描',
      icon: 'scan',
      color: 'cocoa',
      defaults: { pages: [] },
      route: (o) => '#/scan/' + o.id,
      text: (o) => [o.title, ...(o.pages || []).map((p) => p.text)].filter(Boolean).join('\n'),
      sub: (o) => `${(o.pages || []).length} 頁`,
    },
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    {
      id: 'scan.new',
      title: '掃描文件',
      icon: 'camera',
      keywords: '拍照 相機 PDF 紙本',
      run: () => go('#/scan/camera'),
    },
    {
      id: 'scan.qr',
      title: '掃 QR、條碼',
      icon: 'qr-code',
      keywords: '二維碼 QR Code 掃碼',
      run: () => go('#/scan/camera?mode=qr'),
    },
  ],
  captures: [
    {
      id: 'scan.camera',
      title: '掃描',
      icon: 'scan',
      order: 41,
      run: ({ done } = {}) => {
        done?.();
        go('#/scan/camera');
      },
    },
  ],
});
