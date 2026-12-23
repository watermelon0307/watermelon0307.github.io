import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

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
  tools: () => import('./late.mjs').then((m) => m.tools),
  onBoot() {
    addReminders('receipts', async (range) => (await import('./remind.mjs')).list(range));
  }
});
