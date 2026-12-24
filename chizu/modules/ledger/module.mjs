import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'ledger', name: '收支管理', short: '收支', en: 'Ledger', icon: 'wallet', tint: 'matcha', group: 'life', order: 1, base: import.meta.url, desc: '收支、帳單、預算、訂閱、收據', keywords: '錢 收支 預算 帳單',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
