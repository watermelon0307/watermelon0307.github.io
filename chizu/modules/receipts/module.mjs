import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }),
  P = (properties, required) => ({ type: 'object', properties, ...(required && { required }) }),
  run = (name) => async (a, ctx) => (await import('./tools.mjs'))[name](a, ctx);
const E_INVOICE = /(?:^|\n)\s*[A-Z]{2}\d{8}\d{7}\d{4}[0-9a-fA-F]{16}\d{16}/,
  WORDS = /統一編號|電子發票|發票|收據|合\s*計|總\s*計|應付|小計|找零|receipt|invoice|total/i;
// 收件箱裡的收據：掃到電子發票的 QR，或是圖片上有收據會有的字
function inboxReceipt(item, text) {
  if (E_INVOICE.test(item.content || '')) return { score: 0.97, args: { inbox: item.id }, why: '電子發票的 QR' };
  const pic = item.files?.some((f) => /^image\//.test(f.mime || ''));
  if (!pic) return null;
  const name = item.files.map((f) => f.name).join(' ');
  return WORDS.test(item.ocr || '') && /\d{2,}/.test(item.ocr || '')
    ? { score: 0.93, args: { inbox: item.id }, why: '圖上有總計' }
    : WORDS.test(`${name} ${text || ''}`)
      ? { score: 0.85, args: { inbox: item.id }, why: '看起來是收據' }
      : null;
}

export default defineModule({
  id: 'receipts',
  name: '收據箱',
  en: 'Receipts',
  icon: 'receipt',
  tint: 'matcha',
  group: 'small',
  order: 15,
  base: import.meta.url,
  desc: '收據拍照、分類、對帳',
  keywords: '發票 收據',
  kinds: [
    {
      kind: 'receipt',
      name: '收據',
      icon: 'receipt',
      color: 'matcha',
      route: (o) => '#/receipts/' + o.id,
      when: (o) => o.date,
      text: (o) => [o.title, o.shop, o.invoice, o.note, ...(o.items || []).map((i) => i.name)].filter(Boolean).join('\n'),
      sub: (o) => (o.total ? Number(o.total).toLocaleString('en-US') : '還沒核對'),
      defaults: {
        files: [],
        shop: '',
        date: null,
        total: null,
        currency: 'TWD',
        items: [],
        invoice: '',
        seller: '',
        category: null,
        account: null,
        state: 'new',
        expenseId: null,
        warrantyUntil: null,
        returnUntil: null,
        note: ''
      }
    }
  ],
  commands: [{ id: 'receipts.add', title: '拍收據', icon: 'camera', keywords: '發票 掃描 記帳', run: () => go('#/receipts?add=1') }],
  tools: [
    {
      name: 'scan_receipt',
      title: '讀收據',
      perm: 'create',
      icon: 'receipt',
      keywords: '發票 收據 照片 掃描',
      desc: '讀收據或電子發票：收件箱裡的圖片（inbox）、圖片檔（file）、或貼上的文字（text）。都不填就讀收據箱裡最新一張還沒核對的。讀完請使用者核對；使用者說直接記帳才把 log 設成 true。',
      params: P({ inbox: S('收件箱項目的編號'), file: S('圖片檔的編號'), text: S('收據上的文字或 QR 的內容'), log: { type: 'boolean', title: '直接記成支出' } }),
      brief: () => '一張收據',
      run: run('scan'),
      inbox: { label: '放進收據箱', icon: 'receipt', verb: '讀收據', match: inboxReceipt }
    },
    {
      name: 'list_receipts',
      title: '看收據',
      perm: 'read',
      icon: 'receipt',
      keywords: '保固 退貨 發票',
      desc: '收據箱裡有哪些：店名、日期、金額、保固到期、退貨期限。',
      params: P({ state: S('new 還沒核對、done 收好了', { enum: ['new', 'done'] }) }),
      run: run('list')
    }
  ],
  onBoot() {
    addReminders('receipts', async (range) => (await import('./remind.mjs')).list(range));
  }
});
