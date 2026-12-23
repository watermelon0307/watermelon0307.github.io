// 周邊記帳的算法：小數、多幣別、數量、運費、退款、願望清單不算、沒填價格不當零元。
import { strict as assert } from 'node:assert';
import test from 'node:test';
import { tally, into, spent, readMoney, show, used } from '../../os/den/money.mjs';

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
