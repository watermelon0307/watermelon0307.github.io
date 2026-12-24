// 周邊記帳的算法：小數、多幣別、數量、運費、退款、願望清單不算、沒填價格不當零元。
import { strict as assert } from 'node:assert';
import test from 'node:test';
import { rebase, tally, into, spent, readMoney, show, used, mainOf, rateOf, owing, partBook, ledger, total } from '../../os/den/money.mjs';
import { csv, parseCSV } from '../../os/den/formats.mjs';

const g = (o) => ({ state: 'done', cur: 'TWD', since: '2026-12-01', ...o });
test('小數不會多出尾巴', () => { const [t] = tally([g({ cost: .1 }), g({ cost: .2 }), g({ cost: 1.005, num: 3 })]); assert.equal(t.all, 3.33); assert.equal(show(t.all), 'NT$ 3.33'); assert.equal(show(1234567.5, 'JPY'), '¥ 1,234,567.5'); });
test('單價乘數量，加運費，減退款', () => { assert.deepEqual(spent(g({ cost: 180, num: 12, ship: 60, back: 360 })), { goods: 216000, ship: 6000, back: 36000, all: 186000 }); assert.equal(tally([g({ cost: 100, back: 100, ship: 30 })])[0].all, 30); });
test('退得比花得多：是負的，不會變成零', () => { const [t] = tally([g({ state: 'out', cost: 500, back: 800 })]); assert.equal(t.all, -300); assert.equal(show(t.all), '−NT$ 300'); });
test('幣別各算各的，沒填匯率就說缺哪一種', () => {
  const r = tally([g({ cost: 300 }), g({ cost: 1100, cur: 'JPY' }), g({ cost: 9.9, cur: 'USD' })]); assert.deepEqual(r.map((x) => [x.cur, x.all]).sort(), [['JPY', 1100], ['TWD', 300], ['USD', 9.9]]);
  assert.deepEqual(into(r, 'TWD', { JPY: .21 }), { sum: 531, miss: ['USD'] }); assert.deepEqual(into(r, 'TWD', { JPY: .21, USD: 32.5 }), { sum: 852.75, miss: [] });
});
test('願望、不收了、待確認不算；預購與待到貨已經付錢，算', () => assert.equal(tally([g({ cost: 1, state: 'want' }), g({ cost: 2, state: 'drop' }), g({ cost: 4, state: 'wait' }), g({ cost: 8, state: 'hold' }), g({ cost: 16, state: 'doing' })])[0].all, 24));
test('這個月、今年；沒寫日期的不混進去，另外數', () => {
  const l = [g({ cost: 10 }), g({ cost: 20, since: '2026-03' }), g({ cost: 40, since: '2025-12-01' }), g({ cost: 80, since: '' }), g({})];
  const m = tally(l, '2026-12'), y = tally(l, '2026'), all = tally(l); assert.equal(m[0].all, 10); assert.equal(y[0].all, 30); assert.equal(all[0].all, 150); assert.equal(m.undated, 1); assert.equal(all.blank, 1);
});
test('推角與作品分開算，花最多的在前', () => { const [t] = tally([g({ cost: 5, who: '曉美焰', series: '小圓' }), g({ cost: 9, who: '鹿目圓', series: '小圓' }), g({ cost: 1 })]); assert.deepEqual(t.who, [['鹿目圓', 9], ['曉美焰', 5], ['', 1]]); assert.deepEqual(t.series, [['小圓', 14], ['', 1]]); });
test('打進來的字', () => { assert.equal(readMoney('NT$ 1,280'), 1280); assert.equal(readMoney('１２．５'), 12.5); assert.equal(readMoney(''), null); for (const x of ['abc', '-5', '1.2.3', '99999999999']) assert.ok(Number.isNaN(readMoney(x)), x); });
test('預算', () => { assert.equal(used(150, 100), 1.5); assert.equal(used(10, 0), null); });
test('件數和筆數分開；外幣各寫各的，填了匯率就合在一起', () => {
  const l = [g({ cost: 100, num: 3 }), g({ cost: 1100, num: 2, cur: 'JPY' }), g({ cost: 9.9, cur: 'USD' })], r = tally(l); assert.deepEqual(r.map((x) => [x.cur, x.n, x.num]).sort(), [['JPY', 1, 2], ['TWD', 1, 3], ['USD', 1, 1]]);
  assert.equal(total(r, 'TWD', { JPY: .21, USD: 32 }), 'NT$ 1,078.8'); assert.equal(total(r, 'TWD', { JPY: .21 }), 'NT$ 762＋US$ 9.9'); assert.equal(total(tally([g({ cost: 5, cur: 'JPY' })]), 'TWD'), '¥ 5'); assert.equal(total([], 'TWD'), '');
});
test('主要幣別：自己選的優先，沒選就用最常買的那一種，不認得的幣別不當真', () => {
  const l = [g({ cost: 9000 }), g({ cost: 1, cur: 'JPY' }), g({ cost: 1, cur: 'JPY' })]; assert.equal(mainOf(null, l), 'JPY'); assert.equal(mainOf({ cur: 'TWD' }, l), 'TWD'); assert.equal(mainOf({ cur: 'XXX' }, l), 'JPY'); assert.equal(mainOf({}, []), 'TWD'); assert.equal(rateOf('JPY', 'TWD', { JPY: '0.21' }), .21); assert.equal(rateOf('JPY', 'TWD'), 0);
});
test('歲序簿只補差額：沒變是零，退款是負的，改價只記多出來的', () => {
  assert.equal(owing(g({ cost: 180, num: 3, ship: 60 }), 'TWD'), 60000); assert.equal(owing(g({ cost: 100, state: 'want' }), 'TWD'), 0); assert.equal(owing(g({}), 'TWD'), 0);
  const book = { t: 'a', n: 7, a: 60000, c: 'TWD', m: 60000, u: 'TWD' }, x = { cost: 180, num: 3, ship: 60, book };
  assert.equal(owing(g(x), 'TWD'), 0); assert.equal(owing(g({ ...x, state: 'out', ret: true, back: 540 }), 'TWD'), -54000); assert.equal(owing(g({ ...x, cost: 200 }), 'TWD'), 6000);
  assert.equal(owing(g({ ...x, state: 'drop' }), 'TWD'), -60000);   // 記過以後改成不收了：那筆錢要收回來
  assert.equal(owing(g({ cost: 500, state: 'out', back: 800 }), 'TWD'), -30000);   // 轉讓賺了
});
test('歲序簿：外幣沒匯率不猜；匯率後來改了不算變；換了主要幣別照新的算', () => {
  assert.equal(owing(g({ cost: 1100, cur: 'JPY' }), 'TWD'), null); assert.equal(owing(g({ cost: 1100, cur: 'JPY' }), 'TWD', { JPY: .21 }), 23100);
  const j = { cost: 1100, cur: 'JPY', book: { a: 110000, c: 'JPY', m: 23100, u: 'TWD' } }; assert.equal(owing(g(j), 'TWD', { JPY: .3 }), 0); assert.equal(owing(g({ ...j, back: 100 }), 'TWD', { JPY: .21 }), -2100); assert.equal(owing(g({ ...j, back: 100 }), 'JPY'), -10000);
  assert.equal(owing(g({ cost: 300, book: { t: 'a', n: 1, a: 30000 } }), 'TWD'), 0); assert.equal(owing(g({ cost: 250, book: { t: 'a', n: 1, a: 30000 } }), 'TWD'), -5000);   // 舊的記法只有原幣
});
test('換主要幣別：填過的匯率跟著換算，不知道的清空，不會拿舊數字當新的', () => {
  const r = { JPY: .2, USD: 32 }, l = tally([g({ cost: 1000, cur: 'JPY' }), g({ cost: 10, cur: 'USD' }), g({ cost: 480 })]); assert.deepEqual(rebase(r, 'TWD', 'JPY'), { USD: 160, TWD: 5 });
  assert.equal(into(l, 'TWD', r).sum, 1000); assert.equal(into(l, 'JPY', rebase(r, 'TWD', 'JPY')).sum, 5000);   // 同一批東西，換了幣別還是同樣的錢
  assert.deepEqual(rebase(r, 'TWD', 'EUR'), {}); assert.deepEqual(rebase(r, 'TWD', 'TWD'), r); assert.deepEqual(rebase({}, 'TWD', 'JPY'), {}); assert.deepEqual(rebase({ JPY: 'x', USD: 32 }, 'TWD', 'JPY'), {});
});
test('只退其中幾件：兩筆加起來還是原本那一筆，只差退回來的錢', () => {
  const x = g({ cost: 180, num: 5, ship: 60, book: { t: 'a', n: 7, a: 96000, c: 'TWD', m: 96000, u: 'TWD' } }), [left, took] = partBook(x, 2), a = { ...x, num: 3, book: left }, b = { ...x, num: 2, ship: null, state: 'out', ret: true, back: 360, book: took };
  assert.equal(left.a + took.a, 96000); assert.equal(left.m + took.m, 96000); assert.equal(owing(a, 'TWD'), 0); assert.equal(owing(b, 'TWD'), -36000); assert.equal(tally([a, b])[0].all, 600); assert.deepEqual(partBook(g({ cost: 1, num: 2 }), 1), [null, null]);
});
test('匯出的帳目：一筆一列，每種幣別一列合計，公式開頭的字不會被執行', () => {
  const l = [g({ name: '=1+1', type: '徽章', cost: 180, num: 2, ship: 60, since: '2026-12-03', who: 'a', book: { n: 1 } }), g({ name: '通販, 初回', cost: 1100, cur: 'JPY', since: '2026-12-01' }), g({ name: '願望', cost: 9, state: 'want' }), g({ name: '上個月', cost: 7, since: '2026-11-30' })];
  const rows = ledger(l, { span: '2026-12', main: 'TWD', rates: { JPY: .21 }, who: (k) => (k === 'a' ? '曉美焰' : ''), state: () => '已收' }), text = csv(rows), back = parseCSV(text);
  assert.equal(text[0], '\ufeff'); assert.deepEqual(rows.map((r) => r.length), rows.map(() => rows[0].length)); assert.deepEqual(rows.slice(1).map((r) => [r[0], r[1], r[7], r[12], r[13]]), [['2026-12-01', '通販, 初回', 1, 1100, 231], ['2026-12-03', '=1+1', 2, 420, 420], ['合計', '', 1, 1100, 231], ['合計', '', 2, 420, 420]]);
  assert.ok(text.includes("'=1+1")); assert.equal(back[1][1], '通販, 初回'); assert.equal(back[2][3], '曉美焰'); assert.equal(back[0][13], '換算新臺幣'); assert.equal(ledger([], {}).length, 1);
});
