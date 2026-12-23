// 掃描儀。相機、找邊緣、PDF 都等用到才載。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
const T = () => import('./tools.mjs'),
  S = (description, more) => ({ type: 'string', description, ...more });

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
  tools: [
    {
      name: 'scan_document',
      title: '掃描文件',
      icon: 'scan',
      perm: 'create',
      keywords: '掃描 拉正 去陰影 PDF',
      desc: '把拍到的紙自動找出四個角、拉正、去掉陰影，收成一份掃描；可以直接存成能搜尋文字的 PDF。沒給圖就打開相機讓使用者自己拍。',
      params: {
        type: 'object',
        properties: {
          files: {
            type: 'array',
            items: { type: 'string' },
            description: '要掃的圖，一張一頁：檔案、收件、筆記的 id 或圖的名稱',
          },
          look: S('看起來的樣子，沒給就自己猜', { enum: ['doc', 'receipt', 'board', 'photo', 'raw'] }),
          title: S('文件名稱'),
          as: S('要什麼結果：scan 收成掃描、pdf 存成 PDF、text 讀出文字', {
            enum: ['scan', 'pdf', 'text'],
            default: 'scan',
          }),
        },
      },
      brief: (a) =>
        `${a.files?.length ? `掃描 ${a.files.length} 頁` : '打開相機掃描'}${a.as === 'pdf' ? '，存成 PDF' : ''}`,
      match: (t) =>
        /^(?:幫我)?掃描(?:文件|一下|這張|名片|收據)?$|(?:照片|文件|紙本).{0,6}(?:掃描|變成|轉成|做成)\s*pdf/i.test(
          t.trim(),
        )
          ? { args: /pdf/i.test(t) ? { as: 'pdf' } : {}, score: 0.86 }
          : null,
      run: async (a, ctx) => (await T()).scanDocument(a, ctx),
      inbox: {
        label: '掃描成文件',
        icon: 'scan',
        verb: '掃描',
        match: async (item) =>
          (item.files || []).some((f) => /^image\/(jpeg|heic|heif|webp)/.test(f.mime || ''))
            ? (await T()).suggest(item)
            : null,
      },
    },
  ],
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
