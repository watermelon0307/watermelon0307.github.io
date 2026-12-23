// 抽金額、電話、網址、信箱，讀收據和名片。預期結果都是人工寫的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { amounts, dates, phones, urls, emails, parseReceipt, parseCard } from '../../chizu/text/numbers.mjs';

const now = '2026-12-23T10:00:00+08:00';
// [原文, [[金額, 幣別], …]]
const AMOUNTS = [['午餐 120 元', [[120, 'TWD']]], ['NT$1,250', [[1250, 'TWD']]], ['＄３５０', [[350, 'TWD']]], ['房租一萬兩千元', [[12000, 'TWD']]], ['花了三百五十塊', [[350, 'TWD']]], ['1.5 萬元', [[15000, 'TWD']]], ['3萬5千元', [[35000, 'TWD']]], ['US$20 和 €15.50', [[20, 'USD'], [15.5, 'EUR']]], ['入場 1,800円', [[1800, 'JPY']]], ['¥2,400（税込）です', [[2400, 'JPY']]], ['兩千五百元', [[2500, 'TWD']]], ['一塊蛋糕、三塊餅乾', []], ['元旦放 3 天，1 元復始', [[1, 'TWD']]], ['花了 350', [[350, null]]], ['共 1,280', [[1280, null]]], ['房租 14,000', [[14000, null]]], ['預算 50 萬元', [[500000, 'TWD']]], ['100 塊錢', [[100, 'TWD']]], ['2026 年 12 月', []], ['體重 64.2 公斤', []], ['USD 1,200.50', [[1200.5, 'USD']]], ['人民币 300 元', [[300, 'CNY']]], ['共 3 個人', []], ['花了 3 天', []], ['兩千五塊', [[2500, 'TWD']]], ['一百二十八元', [[128, 'TWD']]], ['3 億元', [[3e8, 'TWD']]]];
test(`金額：阿拉伯數字、全形、中文數字、萬、外幣（${AMOUNTS.length} 句）`, () => {
  for (const [text, want] of AMOUNTS) assert.deepEqual(amounts(text).map((x) => [x.value, x.currency]), want, text);
});

const PHONES = [['手機 0912-345-678', ['0912-345-678/mobile']], ['(02) 2345-6789 分機 123', ['(02) 2345-6789/phone#123']], ['+886 912 345 678', ['+886 912 345 678/mobile']], ['Tel: +1 415 555 0123', ['+1 415 555 0123/phone']], ['傳真：04-2222-3333', ['04-2222-3333/fax']], ['日期 2024-12-20', []], ['統編 12345678', []], ['0800-123-456', ['0800-123-456/phone']], ['訂單 202412201234567', []], ['0912345678', ['0912345678/mobile']], ['電話 2345-6789', ['2345-6789/phone']], ['卡號 1234 5678 9012 3456', []], ['T 02-8773-1234 #56', ['02-8773-1234/phone#56']]];
test(`電話：手機、市話、分機、傳真、國碼；日期、統編、卡號不算（${PHONES.length} 句）`, () => {
  for (const [text, want] of PHONES) assert.deepEqual(phones(text).map((x) => `${x.number}/${x.kind}${x.ext ? '#' + x.ext : ''}`), want, text);
});

test('網址與信箱：句尾標點不算進去，全形 @ 也認得', () => {
  assert.deepEqual(emails('寫信到 Mia.Chen@example.com.tw，或 ab＠example.org').map((x) => x.value), ['mia.chen@example.com.tw', 'ab@example.org']);
  assert.deepEqual(urls('看 https://example.com/a?b=1。還有 www.test.org/x，以及 shop.example.tw，寄 a@example.com').map((x) => x.value), ['https://example.com/a?b=1', 'https://www.test.org/x', 'https://shop.example.tw']);
});

test('抽到的每一筆都標得回原文', () => {
  const text = '12/24 午餐 120 元，打 02-2345-6789 訂位，菜單在 https://example.com/menu ，或寄 a@example.com。';
  for (const list of [amounts(text), phones(text), urls(text), emails(text)]) { assert.equal(list.length, 1); assert.equal(text.slice(...list[0].span), list[0].text); }
  assert.deepEqual(dates(text, now).map((d) => [d.date, text.slice(d.from, d.to)]), [['2026-12-24', '12/24']]);
});

const RECEIPTS = [
  ['7-ELEVEN 新大安門市\n統一編號：23456789\n113/12/20 08:12\n茶葉蛋        1    13TX\n拿鐵(中)      1    45TX\n小計 58\n現金 100\n找零 42\n合計 58', { store: '7-ELEVEN 新大安門市', date: '2024-12-20', time: '08:12', total: 58, currency: 'TWD', items: [{ name: '茶葉蛋', qty: 1, price: 13 }, { name: '拿鐵(中)', qty: 1, price: 45 }], balanced: true }],
  ['全聯福利中心\n電子發票證明聯\n113年11-12月\nAB-12345678\n2024-11-23 18:32:15\n隨機碼 1234 總計 385\n賣方 12345678\n鮮奶 2 85 170\n雞蛋 1 95 95\n吐司 x2 $80\n香蕉 40\n合計 385', { store: '全聯福利中心', date: '2024-11-23', time: '18:32', total: 385, currency: 'TWD', items: [{ name: '鮮奶', qty: 2, unit: 85, price: 170 }, { name: '雞蛋', qty: 1, price: 95 }, { name: '吐司', qty: 2, unit: 40, price: 80 }, { name: '香蕉', qty: 1, price: 40 }], balanced: true }],
  ['小林麵館\n桌號 A12  人數 2\n2026/12/22 19:05\n牛肉麵 x2  $360\n燙青菜  1  $50\n服務費 10%  $41\n總計 NT$451', { store: '小林麵館', date: '2026-12-22', time: '19:05', total: 451, currency: 'TWD', items: [{ name: '牛肉麵', qty: 2, unit: 180, price: 360 }, { name: '燙青菜', qty: 1, price: 50 }], balanced: true }],
  ['BLUE BOTTLE CAFE\n12/18/2026 9:41 AM\nLatte  5.50\nCroissant 2 x 4.25  8.50\nSubtotal 14.00\nSales Tax 1.19\nTotal $15.19\nVISA **** 1234', { store: 'BLUE BOTTLE CAFE', date: '2026-12-18', time: '09:41', total: 15.19, currency: 'USD', items: [{ name: 'Latte', qty: 1, price: 5.5 }, { name: 'Croissant', qty: 2, unit: 4.25, price: 8.5 }], balanced: true }],
  ['セブンイレブン 京都駅前店\n2026年12月29日 08:15\nおにぎり 鮭 ¥150\nお茶 ¥130\n小計 ¥280\n合計 ¥302\nお預り ¥500\nお釣り ¥198', { store: 'セブンイレブン 京都駅前店', date: '2026-12-29', time: '08:15', total: 302, currency: 'JPY', items: [{ name: 'おにぎり 鮭', qty: 1, price: 150 }, { name: 'お茶', qty: 1, price: 130 }], balanced: false }],
  ['好書店\n2026-12-01\n原子習慣\n1 x 330   330\n沉思錄\n2 x 200   400\n折扣 -73\n應付金額\n657', { store: '好書店', date: '2026-12-01', time: null, total: 657, currency: 'TWD', items: [{ name: '原子習慣', qty: 1, price: 330 }, { name: '沉思錄', qty: 2, unit: 200, price: 400 }, { name: '折扣', qty: 1, price: -73 }], balanced: true }],
  ['', { store: null, date: null, time: null, total: null, currency: null, items: [], balanced: null }],
  ['今天天氣很好', { store: '今天天氣很好', date: '2026-12-23', time: null, total: null, currency: 'TWD', items: [], balanced: null }]
];
for (const [text, want] of RECEIPTS) test(`收據：${text.split('\n')[0] || '空白'}`, () => assert.deepEqual(parseReceipt(text, { now }), want));

const CARDS = [
  ['好好設計有限公司\n王小明\n產品經理\n手機：0912-345-678\n電話：(02) 2345-6789 分機 12\n傳真：(02) 2345-6780\nEmail：ming@example.com\n台北市大安區和平東路一段 162 號 5 樓\nwww.example.com', { name: '王小明', englishName: null, company: '好好設計有限公司', title: '產品經理', phone: '0912-345-678', phones: ['0912-345-678', '(02) 2345-6789 分機 12'], fax: '(02) 2345-6780', email: 'ming@example.com', address: '台北市大安區和平東路一段 162 號 5 樓', url: 'https://www.example.com' }],
  ['ACME Technologies Inc.\nMing-Hua Wang\nSenior Software Engineer\nM +886 912 345 678\nE mh.wang@acme.example.com\n12F., No. 100, Sec. 2, Roosevelt Rd.,\nTaipei City 100, Taiwan', { name: 'Ming-Hua Wang', englishName: 'Ming-Hua Wang', company: 'ACME Technologies Inc.', title: 'Senior Software Engineer', phone: '+886 912 345 678', phones: ['+886 912 345 678'], fax: null, email: 'mh.wang@acme.example.com', address: '12F., No. 100, Sec. 2, Roosevelt Rd., Taipei City 100, Taiwan', url: null }],
  ['林 怡 君  Amy Lin\n資深編輯｜小日子出版社\namy@example.org\n100 台北市中正區羅斯福路二段 1 號', { name: '林怡君', englishName: 'Amy Lin', company: '小日子出版社', title: '資深編輯', phone: null, phones: [], fax: null, email: 'amy@example.org', address: '100 台北市中正區羅斯福路二段 1 號', url: null }],
  ['國立台灣大學 醫學院\n陳大文 教授\nTel 02-2312-3456', { name: '陳大文', englishName: null, company: '國立台灣大學', title: '教授', phone: '02-2312-3456', phones: ['02-2312-3456'], fax: null, email: null, address: null, url: null }]
];
for (const [text, want] of CARDS) test(`名片：${text.split('\n')[0]}`, () => assert.deepEqual(parseCard(text), want));

test('空的名片每一欄都是空值，不會編資料', () => {
  const c = parseCard('');
  assert.deepEqual([c.name, c.company, c.title, c.phone, c.email, c.address, c.url], [null, null, null, null, null, null, null]);
  assert.deepEqual(parseCard(null).phones, []);
});

test('台灣的收據也寫「合計」：有日圓符號或假名才當成日圓', () => {
  assert.equal(parseReceipt('阿姨自助餐\n雞腿飯 90\n豆漿 20\n合計 110').currency, 'TWD');
  assert.equal(parseReceipt('食堂\n定食 ¥800\n合計 ¥800').currency, 'JPY');
});
