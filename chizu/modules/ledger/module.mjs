import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { guessCategory } from './cats.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }),
  N = (title, extra) => ({ type: 'number', title, ...extra }),
  L = (title, items = { type: 'string' }) => ({ type: 'array', title, items }),
  P = (properties, required) => ({ type: 'object', properties, ...(required && { required }) }),
  D = (title) => S(title + ' YYYY-MM-DD');
const run = (name) => async (a, ctx) => (await import('./tools.mjs'))[name](a, ctx),
  say = (name) => async (t, ctx) => (await import('./match.mjs'))[name](t, ctx),
  look = (name) => async (a) => (await import('./tools.mjs')).before[name](a);
const widget = (id, title, desc, icon, sizes, name) => ({ id: 'ledger.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[name]) });
const TYPE = { enum: ['out', 'in', 'transfer', 'settle'] },
  ITEM = P(
    {
      title: S('買了什麼'),
      amount: N('自己花的金額', { minimum: 0 }),
      currency: S('幣別代號，不填是台幣，例如 USD JPY'),
      type: S('out 支出、in 收入、transfer 轉帳、settle 還錢或收回借出去的錢', TYPE),
      category: S('分類，例如 餐飲 交通 日用 購物 居家 娛樂 學習 醫療；不確定就不要填'),
      date: D('哪一天，不填是今天'),
      shop: S('店家'),
      account: S('付款的帳戶名稱，例如 現金、信用卡'),
      toAccount: S('轉帳轉進哪個帳戶'),
      note: S('備註'),
      tags: L('標籤'),
      person: S('type 是 settle 時，和誰'),
      dir: S('settle 時：in 對方給我、out 我給對方', { enum: ['in', 'out'] }),
      split_total: N('分帳時的全額'),
      split_with: L('和誰分（名字）'),
      paid_by: S('分帳時是誰先付的；自己先付就不填')
    },
    ['amount']
  );
const brief = (a) =>
  a.items?.length
    ? a.items
        .slice(0, 4)
        .map((i) => `${i.title || i.shop || i.category || ''} ${Number(i.amount || 0).toLocaleString('en-US')}`.trim())
        .join('、') + (a.items.length > 4 ? ` 等 ${a.items.length} 筆` : '')
    : a.text || '';

// 收件箱裡的「午餐 120、捷運 25」：每一段都是「名稱＋金額」，而且認得出至少一個分類或有寫元
const PIECE = /^(?:今天|昨天|前天)?\s*[^\d\n]{1,14}?\s*(?:NT\$|\$)?\s*\d[\d,]*(?:\.\d+)?\s*(?:元|塊)?$/i;
function inboxText(item, text) {
  const s = String(item.content || text || '').trim();
  if (!s || s.length > 200 || item.files?.length || /[?？]|https?:|\d{1,2}:\d{2}|\d{8,}|[點分]鐘?$/.test(s)) return null;
  const l = s
    .split(/[、，；;\n]|,(?!\d{3})/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!l.length || !l.every((x) => PIECE.test(x))) return null;
  const known = l.filter((x) => guessCategory(x) || guessCategory(x, 'in')).length;
  return known || /元|塊|\$/.test(s) ? { score: known === l.length ? 0.92 : 0.75, args: { text: s }, why: '看起來是花的錢' } : null;
}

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
  tools: [
    {
      name: 'log_expense',
      title: '記帳',
      perm: 'create',
      icon: 'wallet',
      keywords: '花了 買了 支出 收入 轉帳 記一筆',
      desc: '使用者說花了、買了、付了、收到錢時記下來。可以把原話放在 text，會自己拆成好幾筆；或用 items 一筆一筆給。金額照使用者說的，不要自己估。',
      params: P({ text: S('使用者的原話，例如 午餐 120、捷運 25、昨天全聯 860'), items: L('一筆一筆', ITEM) }),
      brief,
      bulk: (a) => a.items?.length || 1,
      match: say('log'),
      run: run('logExpense'),
      inbox: { label: '記帳', icon: 'wallet', verb: '記下', match: inboxText }
    },
    {
      name: 'list_expenses',
      title: '找帳目',
      perm: 'read',
      icon: 'list-filter',
      keywords: '明細 買了什麼 花在哪',
      desc: '找使用者記過的帳。可以用日期、分類、關鍵字、帳戶篩選。',
      params: P({
        from: D('從哪天'),
        to: D('到哪天'),
        category: S('分類'),
        text: S('關鍵字'),
        type: S('收支', TYPE),
        account: S('帳戶名稱'),
        limit: { type: 'integer', title: '最多幾筆', minimum: 1, maximum: 100, default: 30 }
      }),
      match: say('list'),
      run: run('listExpenses')
    },
    {
      name: 'expense_report',
      title: '收支統計',
      perm: 'read',
      icon: 'receipt-text',
      keywords: '花了多少 這個月 比上個月 預算還剩',
      desc: '這個月或某段時間花了多少、花在哪些分類、和上個月同一段比、預算剩多少。照數字說，不要評論使用者的花法。',
      params: P({ month: S('月份 YYYY-MM'), from: D('從哪天'), to: D('到哪天'), category: S('只看一個分類') }),
      match: async (t, ctx) => (await import('./match.mjs')).report(t, ctx) || (await import('./match.mjs')).left(t, ctx),
      run: run('expenseReport')
    },
    {
      name: 'set_budget',
      title: '設定預算',
      perm: 'update',
      icon: 'target',
      keywords: '每月預算 上限',
      desc: '設定每個月的總預算，或某個分類的預算。從這個月開始一直有效。填 0 就是拿掉。',
      params: P({ amount: N('金額', { minimum: 0 }), category: S('分類；不填就是總預算'), month: S('從哪個月開始 YYYY-MM，不填是這個月') }, ['amount']),
      brief: (a) => `${a.category || '每月'} ${Number(a.amount || 0).toLocaleString('en-US')}`,
      preview: look('budget'),
      match: say('budget'),
      run: run('setBudgetTool')
    },
    {
      name: 'upcoming_bills',
      title: '接下來要付的',
      perm: 'read',
      icon: 'calendar-days',
      keywords: '帳單 扣款 卡費 房租 訂閱 繳費',
      desc: '等著確認的，和接下來幾天會扣的：固定收支、訂閱、信用卡帳單。',
      params: P({ days: { type: 'integer', title: '幾天內', minimum: 1, maximum: 366, default: 30 } }),
      match: say('due'),
      run: run('upcomingBills')
    },
    {
      name: 'update_expense',
      title: '改一筆帳',
      perm: 'update',
      icon: 'pencil',
      keywords: '改金額 改分類 記錯',
      desc: '改使用者記過的一筆帳。用 id 指定，或用 title、amount、date 找；new_ 開頭的是要改成什麼。',
      params: P({
        id: S('編號'),
        title: S('原本的名稱'),
        amount: N('原本的金額'),
        date: D('原本的日期'),
        new_title: S('新名稱'),
        new_amount: N('新金額', { minimum: 0 }),
        new_category: S('新分類'),
        new_date: D('新日期'),
        new_shop: S('新店家'),
        new_account: S('新帳戶'),
        new_note: S('新備註'),
        new_type: S('支出或收入', { enum: ['out', 'in'] })
      }),
      brief: (a) => a.title || '一筆帳',
      preview: look('update'),
      match: say('amend'),
      run: run('updateExpense')
    },
    {
      name: 'delete_expense',
      title: '刪掉一筆帳',
      perm: 'delete',
      icon: 'trash-2',
      keywords: '刪除 記錯',
      desc: '刪掉一筆帳（可以復原）。用 id，或用名稱、金額、日期找。',
      params: P({ id: S('編號'), title: S('名稱'), amount: N('金額'), date: D('日期') }),
      brief: (a) => a.title || '一筆帳',
      preview: look('remove'),
      match: say('erase'),
      run: run('deleteExpense')
    },
    {
      name: 'add_bill',
      title: '新增固定收支',
      perm: 'create',
      icon: 'repeat',
      keywords: '房租 水電 電話費 薪水 每個月 固定',
      desc: '每隔一段時間固定要付或會收到的錢，例如房租、電話費、薪水。到了那天會請使用者確認，不會自動記帳。軟體或影音的會員用 add_subscription。',
      params: P(
        {
          title: S('名稱'),
          amount: N('金額；每次不一樣就不填', { minimum: 0 }),
          type: S('out 支出、in 收入', { enum: ['out', 'in'] }),
          cycle: S('多久一次', { enum: ['week', 'week2', 'month', 'month2', 'quarter', 'half', 'year'] }),
          next: D('下一次'),
          category: S('分類'),
          account: S('帳戶'),
          remind_days: N('提前幾天提醒', { minimum: 0, maximum: 30 })
        },
        ['title']
      ),
      brief: (a) => [a.title, a.amount].filter(Boolean).join(' '),
      match: say('recurring'),
      run: run('addBill')
    },
    {
      name: 'confirm_bill',
      title: '確認固定收支',
      perm: 'create',
      icon: 'circle-check',
      keywords: '繳了 付了 房租繳了 薪水入帳',
      desc: '使用者說某個固定收支或訂閱已經付了、扣了、收到了，就記下這一次。這次金額不同就填 amount；這次沒有發生就 skip。',
      params: P({ title: S('名稱'), amount: N('這次的金額', { minimum: 0 }), skip: { type: 'boolean', title: '這次跳過' } }, ['title']),
      brief: (a) => a.title,
      match: say('paid'),
      run: run('confirmBill')
    },
    {
      name: 'who_owes',
      title: '看分帳',
      perm: 'read',
      icon: 'users',
      keywords: '誰欠誰 欠我多少 分帳',
      desc: '和朋友之間還沒結清的錢：誰要給誰多少。',
      params: P({ person: S('只看某個人') }),
      match: say('owes'),
      run: run('whoOwes')
    },
    {
      name: 'settle_up',
      title: '結清分帳',
      perm: 'create',
      icon: 'handshake',
      keywords: '還錢 還我了 結清',
      desc: '使用者說和某人的分帳還清了，記下這筆還款。沒說金額就是全部。',
      params: P({ person: S('和誰'), amount: N('這次還多少', { minimum: 0 }), date: D('哪一天') }, ['person']),
      brief: (a) => a.person,
      run: run('settleUp')
    },
    {
      name: 'list_accounts',
      title: '看帳戶餘額',
      perm: 'read',
      icon: 'wallet-cards',
      keywords: '餘額 還有多少錢 存款',
      desc: '每個帳戶現在的餘額。',
      params: P({}),
      match: say('balance'),
      run: run('listAccounts')
    },
    {
      name: 'set_balance',
      title: '更新帳戶餘額',
      perm: 'update',
      icon: 'wallet-cards',
      keywords: '餘額 對帳',
      desc: '使用者說某個帳戶現在有多少錢，就更新成那個數字。',
      params: P({ account: S('帳戶名稱'), amount: N('現在有多少') }, ['account', 'amount']),
      brief: (a) => `${a.account} ${a.amount}`,
      preview: look('balance'),
      run: run('updateBalance')
    }
  ],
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
