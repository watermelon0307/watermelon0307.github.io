// 記帳的規則：鍵盤算式、一句話拆好幾筆、日期往過去找、分帳與餘額、信用卡週期、固定收支。純計算，不開瀏覽器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { press, work, showSum } from '../../chizu/modules/ledger/money.mjs';
import { sayExpense, evenly } from '../../chizu/modules/ledger/say.mjs';
import * as sums from '../../chizu/modules/ledger/sums.mjs';
import { billingOf, comingDates, handled, rolled, statement, waiting } from '../../chizu/modules/ledger/due.mjs';
import { datesIn, nextFrom, perMonth, stepOn } from '../../chizu/modules/ledger/cycles.mjs';

const ctx = { now: '2026-12-23T12:00:00+08:00', tz: 'Asia/Taipei', accounts: [{ id: 'bank1', title: '玉山', type: 'bank' }, { id: 'card1', title: '國泰 CUBE', type: 'card' }] };
const say = (t, more) => sayExpense(t, { ...ctx, ...more }), brief = (t) => say(t).items.map((i) => [i.title, i.amount, i.category, i.date.slice(5)]);
const rates = { base: 'TWD', of: (c) => ({ USD: 32 })[c] || null };

test('數字鍵盤：可以直接算，按錯不會壞', () => {
  assert.equal(work('120+45'), 165); assert.equal(work('120+45×2'), 210); assert.equal(work('100−20÷4'), 95); assert.equal(work('5+'), 5); assert.equal(work('1÷0'), null); assert.equal(work(''), null); assert.equal(work('0.1+0.2'), 0.3);
  const type = (keys) => keys.split(' ').reduce(press, ''); assert.equal(type('0 0 1 2 . 5'), '12.5'); assert.equal(type('+ 5 + × 3'), '5×3'); assert.equal(type('1 . 2 3 4'), '1.23', '小數只到兩位'); assert.equal(type('1 2 back'), '1'); assert.equal(type('1 2 clear'), ''); assert.equal(showSum('1200+45'), '1,200 + 45');
});
test('一句話拆成好幾筆，分類和日期都猜得到', () => {
  assert.deepEqual(brief('午餐 120、捷運 25、昨天全聯 860'), [['午餐', 120, '餐飲', '12-23'], ['捷運', 25, '交通', '12-23'], ['全聯', 860, '日用', '12-22']]);
  assert.deepEqual(brief('午餐120捷運25').map((x) => x[1]), [120, 25]); assert.deepEqual(brief('120 午餐 25 捷運').map((x) => x[0]), ['午餐', '捷運']);
  assert.deepEqual(brief('昨天：早餐 60，午餐 1,120').map((x) => [x[1], x[3]]), [[60, '12-22'], [1120, '12-22']]); assert.equal(brief('晚餐兩百五')[0][1], 250); assert.equal(brief('房租 1.2萬')[0][1], 12000); assert.equal(brief('午餐 120+45')[0][1], 165);
});
test('數量、店名、型號裡的數字不當成價錢', () => {
  for (const [t, title, v] of [['7-11 咖啡 65', '7-11 咖啡', 65], ['咖啡 2 杯 130', '咖啡 2 杯', 130], ['買 3 送 1 洗髮精 299', '買 3 送 1 洗髮精', 299], ['PS5 遊戲 1,790', 'PS5 遊戲', 1790], ['iPhone 15 手機殼 590', 'iPhone 15 手機殼', 590], ['五十嵐 60', '五十嵐', 60], ['停車 2 小時 60', '停車 2 小時', 60]]) assert.deepEqual(brief(t)[0].slice(0, 2), [title, v], t);
  assert.equal(say('手機 0912345678').items.length, 0); assert.equal(say('買牛奶 2 瓶').items.length, 0);
});
test('日期往過去找：帳是已經發生的事', () => { for (const [t, d] of [['12/20 書 450', '2026-12-20'], ['12/28 書 450', '2026-12-28'], ['11/3 書 450', '2026-11-03'], ['早上 8 點買早餐 60', '2026-12-23'], ['星期一早餐60', '2026-12-21'], ['20日房租 15000', '2026-12-20'], ['25日房租 15000', '2026-11-25'], ['上個月電費 1850', '2026-11-23'], ['前天計程車 235 元', '2026-12-21']]) assert.equal(say(t).items[0].date, d, t); assert.equal(brief('星期一早餐60')[0][0], '早餐'); });
test('收入、轉帳、分帳、還錢、外幣、付款方式', () => {
  const one = (t) => say(t).items[0]; assert.deepEqual([one('薪水 45000').type, one('薪水 45000').category], ['in', '薪水']); assert.equal(one('包紅包 3600').type, 'out');
  assert.deepEqual([one('提款 3000').type, one('提款 3000').account, one('提款 3000').toAccount], ['transfer', 'bank1', 'cash']); assert.equal(one('玉山轉到國泰 CUBE 8000').toAccount, 'card1'); assert.equal(one('晚餐 刷卡 350').account, 'card1'); assert.equal(one('晚餐 刷卡 350').title, '晚餐');
  assert.deepEqual([one('晚餐 900，三個人分').amount, one('晚餐 900，三個人分').split.total], [300, 900]); assert.deepEqual(one('晚餐 1000 小安先付').split, { total: 1000, by: { name: '小安' }, parts: [] }); assert.deepEqual([one('小安還我 200').type, one('小安還我 200').dir], ['settle', 'in']); assert.equal(one('日幣1200 拉麵').currency, 'JPY'); assert.deepEqual(evenly(100, 3), { each: 33, mine: 34 });
});
test('口語的說法：一起分、誰先付、三萬五、誰欠誰、標籤；店名與物品的字不要被拿掉', () => {
  const one = (t) => say(t).items[0], half = one('跟小安吃飯 900 平分'); assert.deepEqual([half.title, half.amount, half.split.parts], ['吃飯', 450, [{ name: '小安', amount: 450 }]]);
  const paid = one('晚餐阿哲先付 800 兩個人分'); assert.deepEqual([paid.title, paid.amount, paid.category, paid.split.by.name], ['晚餐', 400, '餐飲', '阿哲']); assert.deepEqual([one('午餐 120 阿哲幫我付').amount, one('午餐 120 阿哲幫我付').split.total], [120, 120], '別人幫我付全部，我欠全部');
  assert.deepEqual(['學費 3萬5', '夾克 2千5', '停車 1百2', '薪水 4.2萬'].map((t) => one(t).amount), [35000, 2500, 120, 42000]); assert.deepEqual([one('$30 USD 訂閱').currency, one('午餐 $120').currency], ['USD', 'TWD']); assert.equal(say('午餐 $12', { base: 'USD' }).items[0].currency, 'USD', '沒說哪一國就是自己的幣別');
  assert.deepEqual([one('阿哲欠我 300'), one('我欠小安 250')].map((x) => [x.type, x.person, x.dir]), [['settle', '阿哲', 'out'], ['settle', '小安', 'in']]); assert.deepEqual([one('計程車 235 #報帳').title, one('計程車 235 #報帳').tags], ['計程車', ['報帳']]);
  assert.deepEqual(brief('午餐 120 晚餐 200 昨天').map((x) => x[3]), ['12-22', '12-22']); assert.deepEqual([one('媽媽給我 2000').type, one('收紅包 3600').type], ['in', 'in']);
  for (const [t, title] of [['我家牛排 599', '我家牛排'], ['記憶卡 500', '記憶卡'], ['請客吃飯 900', '請客吃飯'], ['花生糖 60', '花生糖'], ['加油站 1200', '加油站'], ['三百五十塊的外套', '外套'], ['花 250 看電影', '看電影'], ['我花了 120 元買午餐', '午餐'], ['買單 900', '買單']]) assert.equal(one(t).title, title, t);
});
test('不是在記帳的話不要搶：問句、待辦、行程', () => { for (const t of ['體重 62', '會議室 301', '公車 307', 'iPhone 17', '今天花了多少', '明天三點開會', '跑步 5 公里', '買牛奶 2 瓶', '提醒我繳電費 1850', '100']) assert.ok(say(t).score < 0.6, t); for (const t of ['午餐 120', '捷運 25', '記一筆 停車 40', '花了 300 買花', 'lunch 120']) assert.ok(say(t).score > 0.6, t); });
test('分類會學：以前怎麼分，下次就怎麼分', () => { const learn = sums.learnFrom([{ title: '小農', category: '日用', amount: 1 }, { title: '小農', category: '日用', amount: 1 }, { title: '小農', category: '餐飲', amount: 1 }, { title: '百香果', category: '餐飲', amount: 1 }]); assert.equal(learn('小農'), '日用'); assert.equal(learn('小農鮮乳'), '日用'); assert.equal(learn('沒看過'), null); assert.equal(say('百香果 60', { learn }).items[0].category, '餐飲'); });
const E = (o) => ({ id: Math.random().toString(36).slice(2), type: 'out', currency: 'TWD', category: '餐飲', ...o });
test('月份加總：轉帳與結清不算花費，沒有匯率的外幣分開列，英文代號併回同一類', () => {
  const s = sums.sumUp([E({ date: '2026-12-01', amount: 100 }), E({ date: '2026-12-01', amount: 50, category: 'food' }), E({ date: '2026-12-02', amount: 10, currency: 'USD' }), E({ date: '2026-12-02', amount: 900, currency: 'JPY' }), E({ type: 'transfer', date: '2026-12-02', amount: 5000 }), E({ type: 'settle', dir: 'out', person: '小安', date: '2026-12-02', amount: 200 }), E({ type: 'in', date: '2026-12-05', amount: 45000, category: '薪水' })], rates);
  assert.deepEqual([s.out, s.in], [470, 45000]); assert.deepEqual(s.foreign, [{ currency: 'JPY', amount: 900 }]); assert.deepEqual(s.cats.map((c) => [c.name, c.value]), [['餐飲', 470]]); assert.equal(s.days.get('2026-12-01'), 150);
});
test('和上個月同一天比；預算沿用到下一次改', () => {
  const l = [E({ date: '2026-11-05', amount: 300 }), E({ date: '2026-11-28', amount: 999 }), E({ date: '2026-12-05', amount: 500 })], v = sums.versus(l, '2026-12', '2026-12-23', rates); assert.deepEqual([v.now, v.was, v.diff], [500, 300, 200]); assert.equal(sums.versus([l[2]], '2026-12', '2026-12-23', rates), null);
  const months = { '2026-10': { total: 20000 }, '2026-12': { total: 9000, cats: { 餐飲: 400 } } }; assert.equal(sums.budgetAt(months, '2026-11').total, 20000); assert.equal(sums.budgetAt(months, '2026-09'), null); const b = sums.budgetState(sums.budgetAt(months, '2026-12'), sums.sumUp([l[2]], rates), '2026-12', '2026-12-23'); assert.deepEqual([b.total.left, b.days, b.perDay, b.cats[0].left], [8500, 9, 944, -100]);
});
test('帳戶餘額與分帳：自己先付扣全額，別人先付不扣；結清後歸零', () => {
  const a = { id: 'cash', opening: 1000, currency: 'TWD' }, p = { name: '小安' }, list = [E({ account: 'cash', amount: 300, split: { total: 900, by: null, parts: [{ ...p, amount: 300 }, { name: '小天', amount: 300 }] }, date: '2026-12-01' }), E({ account: 'cash', amount: 100, split: { total: 200, by: p, parts: [] }, date: '2026-12-02' }), E({ type: 'transfer', account: 'bank', toAccount: 'cash', amount: 500, fee: 15, date: '2026-12-03' })];
  assert.equal(sums.balanceOf(a, list, rates), 600); assert.equal(sums.flowOf(list[2], 'bank'), -515); assert.equal(sums.balanceOf({ id: 'x' }, list, rates), null); const net = (l) => Object.fromEntries(sums.balances(l).map((b) => [b.name, b.net.TWD])); assert.deepEqual(net(list), { 小安: 200, 小天: 300 }); assert.equal(net([...list, E({ type: 'settle', dir: 'in', person: '小安', amount: 200 })]).小安, 0);
});
test('信用卡：結帳日在月底、繳款日跨月；繳了就不再提醒', () => {
  const card = { id: 'c', closeDay: 31, dueDay: 15 }; assert.deepEqual(billingOf(card, '2026-12-23'), { close: '2026-11-30', from: '2026-11-01', due: '2026-12-15', nextClose: '2026-12-31' }); assert.equal(billingOf({ closeDay: 5, dueDay: 20 }, '2026-12-23').due, '2026-12-20');
  const list = [E({ account: 'c', amount: 1000, date: '2026-11-10' }), E({ account: 'c', amount: 200, date: '2026-12-10' }), E({ type: 'transfer', account: 'b', toAccount: 'c', amount: 400, date: '2026-12-05' })], st = statement(card, list, '2026-12-23'); assert.deepEqual([st.bill, st.paid, st.left, st.fresh], [1000, 400, 600, 200]);
});
test('固定收支：月底開始的不會往前漂；過期的等確認，不會自己記', () => {
  assert.deepEqual(datesIn('2026-01-31', 'month', '2026-02-01', '2026-04-30'), ['2026-02-28', '2026-03-31', '2026-04-30']); assert.equal(stepOn('2026-01-31', 'month', '2026-02-28'), '2026-03-31'); assert.equal(nextFrom('2024-02-29', 'year', '2026-01-01'), '2026-02-28'); assert.equal(perMonth(3600, 'year'), 300);
  const rent = { start: '2026-01-05', next: '2026-11-05', cycle: 'month' }; assert.deepEqual(waiting(rent, '2026-12-23'), ['2026-11-05', '2026-12-05']); const r = { ...rent, ...rolled(rent, '2026-12-23') }; assert.equal(r.next, '2027-01-05'); assert.deepEqual(waiting(r, '2026-12-23'), ['2026-11-05', '2026-12-05']);
  assert.deepEqual(waiting({ ...r, ...handled(r, '2026-12-05', '2026-12-23') }, '2026-12-23'), ['2026-11-05']); const today = { start: '2026-12-23', next: '2026-12-23', cycle: 'month' }; assert.deepEqual(waiting(today, '2026-12-23'), ['2026-12-23']); assert.deepEqual(waiting({ ...today, ...handled(today, '2026-12-23', '2026-12-23') }, '2026-12-23'), []); assert.deepEqual(comingDates({ ...today, off: true }, '2026-12-01', '2027-02-01'), []);
  const early = { ...r, ...handled(r, '2027-01-05', '2026-12-23') }; assert.equal(early.next, '2027-02-05', '提早繳：下一次往後推'); assert.deepEqual(early.wait, ['2026-11-05', '2026-12-05']);
});
