// 範例：兩個月的日常。金額與日期固定，不用亂數，每次放進來都一樣。
import { store } from '../../core/store.mjs';
import { addDays, addMonths, today } from '../../core/time.mjs';
import { book, newBook } from '../subs/data.mjs';
import { statement } from './due.mjs';
import { flowSum } from './sums.mjs';

const DAILY = [
  ['午餐', 120, '餐飲'],
  ['捷運', 25, '交通'],
  ['咖啡', 65, '餐飲', '路易莎'],
  ['晚餐', 180, '餐飲'],
  ['全聯', 642, '日用', '全聯'],
  ['早餐', 55, '餐飲'],
  ['便當', 110, '餐飲'],
  ['公車', 15, '交通'],
  ['拉麵', 260, '餐飲'],
  ['7-11', 89, '日用', '7-11'],
  ['計程車', 235, '交通'],
  ['手搖', 60, '餐飲', '50嵐'],
  ['水果', 145, '餐飲'],
  ['電影', 320, '娛樂'],
  ['洗髮精', 199, '日用', '寶雅'],
  ['貓砂', 380, '寵物'],
  ['火鍋', 540, '餐飲'],
  ['書', 380, '學習', '誠品'],
  ['剪頭髮', 600, '美容'],
  ['衛生紙', 169, '日用', '全聯'],
  ['外套', 1290, '服飾']
];
export default async function samples({ create, day, ids }) {
  const t = today(),
    A = (title, type, order, more) => create('account', { title, type, order, currency: 'TWD', ...more }).id,
    bank = A('玉山', 'bank', 1, { opening: 86400 }),
    cash = A('現金', 'cash', 0, { opening: 9200 }),
    card = A('國泰 CUBE', 'card', 2, { closeDay: 5, dueDay: 20, payFrom: bank }),
    easy = A('悠遊卡', 'transit', 3, { opening: 1450 });
  const e = (d, title, amount, category, more) => create('expense', { title, amount, category, date: day(d), type: 'out', currency: 'TWD', account: cash, ...more });
  for (let i = 0; i < 62; i++)
    for (const k of i % 3 === 1 ? [i] : [i, i + 7]) {
      const [title, amount, cat, shop] = DAILY[(k * 5 + (i >> 2)) % DAILY.length];
      e(-i, title, amount + (i % 4) * 5, cat, { ...(shop && { shop }), account: cat === '交通' ? easy : amount > 300 ? card : cash });
    }
  for (const n of [0, 1, 2]) {
    const first = addMonths(t.slice(0, 8) + '05', -n);
    if (first <= t) {
      create('expense', { title: '薪水', type: 'in', amount: 42000, category: '薪水', currency: 'TWD', account: bank, date: first });
      create('expense', { title: '房租', type: 'out', amount: 9500, category: '居家', currency: 'TWD', account: bank, date: first });
    }
  }
  create('expense', { title: '提款', type: 'transfer', amount: 6000, currency: 'TWD', account: bank, toAccount: cash, date: day(-9) });
  create('expense', { title: '悠遊卡加值', type: 'transfer', amount: 500, currency: 'TWD', account: cash, toAccount: easy, date: day(-6) });
  const an = { name: '小安', personId: ids.an || null };
  create('expense', {
    title: '巷口義式小館',
    shop: '巷口義式小館',
    type: 'out',
    amount: 460,
    category: '餐飲',
    currency: 'TWD',
    account: card,
    date: day(-2),
    split: { total: 920, by: null, parts: [{ ...an, amount: 460 }] }
  });
  create('expense', { title: '展覽門票', type: 'out', amount: 280, category: '娛樂', currency: 'TWD', date: day(-12), split: { total: 560, by: an, parts: [] } });
  create('expense', { title: '素材包', type: 'out', amount: 12, category: '學習', currency: 'USD', rate: 32.1, rateAt: day(-4), account: card, date: day(-4) });
  create('bill', { title: '電話費', amount: 499, category: '水電網路', cycle: 'month', start: day(-1), next: day(-1), account: bank, remind: 1 });
  create('bill', { title: '電費', amount: null, category: '水電網路', cycle: 'month2', start: day(6), next: day(6), account: bank, remind: 1 });
  create('bill', {
    title: '房租',
    amount: 9500,
    category: '居家',
    cycle: 'month',
    start: addMonths(t.slice(0, 8) + '05', 1),
    next: addMonths(t.slice(0, 8) + '05', 1),
    account: bank,
    remind: 3
  });
  if (!store.peek('budget-main')) create('budget', { id: 'budget-main', title: '預算', months: { [t.slice(0, 7)]: { total: 26000, cats: { 餐飲: 9000, 購物: 3000 } } } });
  const shelf = book() || create('collection', newBook()),
    sub = (title, amount, cycle, next, more = {}, rest = {}) =>
      create('record', {
        collectionId: shelf.id,
        home: '#/subs',
        title,
        wait: [],
        start: next,
        prices: [{ from: day(-200), amount, cur: more.cur || 'TWD' }],
        ...rest,
        props: { amount, cycle, next, cur: 'TWD', state: 'on', remind: 3, account: [card], category: '訂閱', ...more }
      });
  const netflix = sub(
    'Netflix',
    390,
    'month',
    day(4),
    {},
    {
      prices: [
        { from: day(-420), amount: 330, cur: 'TWD' },
        { from: day(-90), amount: 390, cur: 'TWD' }
      ]
    }
  );
  for (const n of [1, 2]) {
    const on = addMonths(day(4), -n);
    create('expense', { title: 'Netflix', type: 'out', amount: 390, category: '訂閱', currency: 'TWD', account: card, date: on, subId: netflix.id, dueOn: on });
  }
  sub('Spotify', 149, 'month', day(11));
  sub('iCloud+', 90, 'month', day(2));
  sub('YouTube Premium', 199, 'month', day(18), { quit: true });
  sub('繪圖軟體', 672, 'month', day(6), { state: 'trial', trial: day(6), category: '工作' });
  sub('網域', 520, 'year', day(140), { category: '工作' });
  for (const [id, now] of [
    [bank, 86400],
    [cash, 3240],
    [easy, 415]
  ]) {
    const a = store.peek(id);
    store.update(id, { opening: now - flowSum(a, store.all('expense'), { base: 'TWD', of: () => 32.1 }) }, { undo: false });
  }
  const st = statement(store.peek(card), store.all('expense'), t);
  if (st.left > 0 && st.due < t)
    create('expense', { title: '繳卡費', type: 'transfer', amount: st.left, currency: 'TWD', account: bank, toAccount: card, date: addDays(st.due, -2) });
  const draw = await import('../receipts/samples.mjs').catch(() => null);
  await draw?.default({ create, day, addDays, account: card });
}
