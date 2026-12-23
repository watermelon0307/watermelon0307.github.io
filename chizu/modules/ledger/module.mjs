import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

const widget = (id, title, desc, icon, sizes, name) => ({ id: 'ledger.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[name]) });

export default defineModule({
  id: 'ledger',
  name: '記帳',
  en: 'Ledger',
  icon: 'wallet',
  tint: 'matcha',
  group: 'life',
  order: 1,
  base: import.meta.url,
  desc: '收支、帳單、預算、訂閱、收據',
  keywords: '錢 收支 預算 帳單',
  kinds: [
    {
      kind: 'account',
      name: '帳戶',
      icon: 'wallet-cards',
      color: 'matcha',
      recent: false,
      route: (o) => '#/ledger/accounts/' + o.id,
      defaults: { type: 'cash', currency: 'TWD', opening: null, closeDay: null, dueDay: null, limit: null, payFrom: null }
    },
    {
      kind: 'bill',
      name: '固定收支',
      icon: 'calendar-days',
      color: 'matcha',
      recent: false,
      route: () => '#/ledger/bills',
      when: (o) => (o.off ? null : o.next),
      defaults: {
        type: 'out',
        amount: null,
        currency: 'TWD',
        category: null,
        account: null,
        toAccount: null,
        cycle: 'month',
        start: null,
        next: null,
        wait: [],
        remind: 1,
        off: false,
        note: ''
      }
    },
    { kind: 'budget', name: '預算', icon: 'target', linkable: false, recent: false, noSearch: true, route: () => '#/ledger/budget', defaults: { months: {} } }
  ],
  commands: [
    { id: 'ledger.add', title: '記一筆帳', icon: 'wallet', keywords: '花錢 支出 收入 記帳', run: () => go('#/ledger') },
    { id: 'ledger.month', title: '這個月花了多少', icon: 'receipt-text', keywords: '月報 支出 統計', run: () => go('#/ledger/month') },
    { id: 'ledger.bills', title: '要付的錢', icon: 'calendar-days', keywords: '帳單 固定收支 房租 卡費 扣款', run: () => go('#/ledger/bills') }
  ],
  captures: [
    {
      id: 'expense',
      title: '記帳',
      icon: 'wallet',
      order: 40,
      run: async ({ text, set, close }) => {
        const [t, { toast }] = await Promise.all([import('./tools.mjs'), import('../../core/ui.mjs')]);
        if (!text?.trim()) {
          close();
          return go('#/ledger');
        }
        try {
          const r = t.logExpense({ text });
          set?.('');
          close();
          toast(r.message, { undo: true, icon: 'wallet' });
        } catch (e) {
          toast(e.message, { tone: 'bad' });
        }
      }
    }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [
    widget('today', '今天花了', '今天花的，和這一週的長短', 'wallet', ['s', 'm'], 'Today'),
    widget('budget', '本月預算', '還剩多少、還有幾天', 'target', ['s', 'm'], 'Budget'),
    widget('due', '即將扣款', '帳單、訂閱、卡費', 'calendar-days', ['s', 'm', 'l'], 'Due')
  ],
  settings: [{ id: 'ledger', title: '記帳', icon: 'wallet', order: 41, load: () => import('./settings.mjs') }],
  samples: async (ctx) => (await import('./samples.mjs')).default(ctx),
  onBoot() {
    addReminders('ledger', async (range) => (await import('./remind.mjs')).list(range));
  }
});
