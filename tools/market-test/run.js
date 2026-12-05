// 創作者商城分潤引擎的單元測試：node tools/market-test/run.js
// 驗證擁有者給的範例數字（2026-12-05 訊息），以及退款、取低抽成、提現規則、試算器。
'use strict';
const assert = require('assert');
const M = require('../../os/market-settle.js');

let n = 0, fail = 0;
function t(name, fn) { n++; try { fn(); } catch (e) { fail++; console.log('✗ ' + name + '\n  ' + e.message); } }
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.006, msg + '：' + a + ' ≠ ' + b);

// ---- 03. iOS 中國大陸標準 25%、平台 30% 的範例 ----
t('¥30、iOS 中國 25%、抽成 30% → 渠道 7.50、創作者 15.75、平台 6.75', () => {
  const r = M.settle({ amountFen: 3000, channel: 'ios_cn', at: '2026-12-05', takeBp: 3000 });
  assert.strictEqual(r.channelBp, 2500);
  assert.strictEqual(r.channelFen, 750);
  assert.strictEqual(r.creatorFen, 1575);
  assert.strictEqual(r.platformFen, 675);
});

// ---- 「各渠道新版收益」整張表（創作者 70%、平台 30%）----
[[60, 2087, 895], [100, 2079, 891], [1200, 1848, 792], [1500, 1785, 765], [2500, 1575, 675], [2600, 1554, 666], [3000, 1470, 630]].forEach(([bp, c, p]) => {
  t('渠道 ' + M.pct(bp) + ' → 創作者 ' + M.yuan(c) + '、平台 ' + M.yuan(p), () => {
    const r = M.settle({ amountFen: 3000, channelBp: bp, takeBp: 3000 });
    assert.strictEqual(r.creatorFen, c); assert.strictEqual(r.platformFen, p);
    assert.strictEqual(r.channelFen + r.creatorFen + r.platformFen, 3000);
  });
});

// ---- 渠道費率版本 ----
t('iOS 中國：2026-03-14 還是 30%，3-15 起 25%', () => {
  assert.strictEqual(M.rateAt('ios_cn', '2026-03-14').rateBp, 3000);
  assert.strictEqual(M.rateAt('ios_cn', '2026-03-15').rateBp, 2500);
  assert.strictEqual(M.rateAt('ios_cn_small', '2026-03-15').rateBp, 1200);
});
t('iOS 台灣：10-30 還是 30%，10-31 起 26%', () => {
  assert.strictEqual(M.rateAt('ios_tw', '2026-10-30').rateBp, 3000);
  assert.strictEqual(M.rateAt('ios_tw', '2026-10-31').rateBp, 2600);
});
t('Google Play 新版首 100 萬美元＝10%＋5%', () => {
  const r = M.rateAt('gplay_new_small', '2026-12-05');
  assert.strictEqual(r.rateBp, 1500); assert.strictEqual(r.parts.service + r.parts.payment, 1500);
});
t('歷史版本由新到舊', () => { const h = M.history('ios_cn'); assert.strictEqual(h[0].rateBp, 2500); assert.strictEqual(h[1].rateBp, 3000); });
t('未知渠道會報錯', () => assert.throws(() => M.settle({ amountFen: 100, channel: 'nope' })));

// ---- 抽成：等級與類別取低者，不疊加 ----
t('普通創作者（35%）賣 Live2D（20%）→ 用 20%', () => { const k = M.takeBp('free', 'live2d'); assert.strictEqual(k.bp, 2000); assert.strictEqual(k.by, 'category'); });
t('企業創作者（10%）賣聊天主題（30%）→ 用 10%', () => { const k = M.takeBp('enterprise', 'chat_theme'); assert.strictEqual(k.bp, 1000); assert.strictEqual(k.by, 'tier'); });
t('普通創作者賣客製化委託（15%）→ 用 15%', () => assert.strictEqual(M.takeBp('free', 'commission').bp, 1500));
t('未知類別就只看等級', () => assert.strictEqual(M.takeBp('plus', 'whatever').bp, 2500));
t('六個等級的抽成 35/30/25/20/15/10、月費 0/29/69/129/299/599', () => {
  assert.deepStrictEqual(M.TIERS.map((x) => x.takeBp), [3500, 3000, 2500, 2000, 1500, 1000]);
  assert.deepStrictEqual(M.TIERS.map((x) => x.monthlyFen / 100), [0, 29, 69, 129, 299, 599]);
});
t('settle 用 tier＋category 自動算抽成', () => {
  const r = M.settle({ amountFen: 3000, channel: 'alipay', at: '2026-12-05', tier: 'free', category: 'mcp_plugin' });
  assert.strictEqual(r.channelFen, 18); assert.strictEqual(r.takeBp, 2000);
  assert.strictEqual(r.platformFen, 596); assert.strictEqual(r.creatorFen, 2386);
});

// ---- 加總守恆（大量隨機）----
t('任何金額、費率：渠道＋平台＋創作者＝成交額，且都不為負', () => {
  for (let i = 0; i < 20000; i++) {
    const a = 1 + Math.floor(Math.random() * 1e7), ch = Math.floor(Math.random() * 3001), tk = Math.floor(Math.random() * 10001);
    const r = M.settle({ amountFen: a, channelBp: ch, takeBp: tk });
    assert.strictEqual(r.channelFen + r.platformFen + r.creatorFen, a);
    assert.ok(r.channelFen >= 0 && r.platformFen >= 0 && r.creatorFen >= 0);
  }
});

// ---- 退款 ----
t('全額退款＝原訂單三個部分全部撤銷', () => {
  const o = M.settle({ amountFen: 3000, channelBp: 2500, takeBp: 3000 });
  const r = M.refund(o, 0, 3000);
  assert.deepStrictEqual([r.channelFen, r.platformFen, r.creatorFen, r.fully], [750, 675, 1575, true]);
});
t('退一半＝各撤一半', () => {
  const o = M.settle({ amountFen: 3000, channelBp: 2500, takeBp: 3000 });
  const r = M.refund(o, 0, 1500);
  assert.deepStrictEqual([r.channelFen, r.platformFen, r.creatorFen], [375, 338, 787]);
});
t('多次部分退款加總＝一次全退（不會多扣或少扣一分）', () => {
  for (let i = 0; i < 3000; i++) {
    const a = 1 + Math.floor(Math.random() * 100000);
    const o = M.settle({ amountFen: a, channelBp: Math.floor(Math.random() * 3001), takeBp: Math.floor(Math.random() * 10001) });
    let done = 0, sum = { channelFen: 0, platformFen: 0, creatorFen: 0 };
    while (done < a) {
      const k = Math.min(a - done, 1 + Math.floor(Math.random() * a));
      const r = M.refund(o, done, k); done += k;
      sum.channelFen += r.channelFen; sum.platformFen += r.platformFen; sum.creatorFen += r.creatorFen;
    }
    assert.deepStrictEqual(sum, { channelFen: o.channelFen, platformFen: o.platformFen, creatorFen: o.creatorFen });
  }
});
t('累計退款超過成交額會報錯', () => {
  const o = M.settle({ amountFen: 1000, channelBp: 0, takeBp: 3000 });
  assert.throws(() => M.refund(o, 600, 500));
});

// ---- 結算與提現 ----
t('T+7', () => assert.strictEqual(M.settleAt('2026-12-05T00:00:00Z').toISOString(), '2026-12-12T00:00:00.000Z'));
t('最低提現 ¥50', () => { assert.strictEqual(M.canWithdraw({ amountFen: 4999, availableFen: 10000 }).code, 'MIN'); assert.ok(M.canWithdraw({ amountFen: 5000, availableFen: 5000 }).ok); });
t('餘額不足', () => assert.strictEqual(M.canWithdraw({ amountFen: 6000, availableFen: 5000 }).code, 'BALANCE'));
t('未成年沒有監護人同意不能提現', () => {
  assert.strictEqual(M.canWithdraw({ amountFen: 5000, availableFen: 5000, isMinor: true }).code, 'GUARDIAN');
  assert.ok(M.canWithdraw({ amountFen: 5000, availableFen: 5000, isMinor: true, guardianConsent: true }).ok);
});
t('一天一次', () => assert.strictEqual(M.canWithdraw({ amountFen: 5000, availableFen: 5000, requestedToday: true }).code, 'DAILY'));

// ---- 06. 完整平台盈利計算器（她的預設值）----
t('試算器：¥30 × 10,000 筆、iOS 優惠 12%、抽 30%、變動 8%、稅 6%、固定 ¥10,000、會員收入 ¥5,000', () => {
  const f = M.forecast({ priceYuan: 30, count: 10000, channelPct: 12, takePct: 30, varCostPct: 8, taxPct: 6, fixedYuan: 10000, memberIncomeYuan: 5000 });
  near(f.gmv, 300000, 'GMV'); near(f.channel, 36000, '渠道費'); near(f.creator, 184800, '創作者');
  near(f.platformTrade, 79200, '交易收入'); near(f.varCost, 24000, '變動成本'); near(f.tax, 5052, '稅務預留');
  near(f.monthly, 45148, '每月'); near(f.yearly, 541776, '全年'); near(f.perOrder, 4.5148, '每筆');
  assert.strictEqual((f.margin * 100).toFixed(1), '53.6');
});
t('04 表：¥30、網頁 0.6%、抽 30%、變動 8%、稅 6% → 剩 ¥6.01', () => {
  const f = M.forecast({ priceYuan: 30, count: 1, channelPct: 0.6, takePct: 30, varCostPct: 8, taxPct: 6 });
  assert.strictEqual(f.platformTrade.toFixed(2), '8.95'); assert.strictEqual(f.monthly.toFixed(2), '6.01');
});
t('04 表：商店標準 30% → 剩 ¥3.52', () => {
  const f = M.forecast({ priceYuan: 30, count: 1, channelPct: 30, takePct: 30, varCostPct: 8, taxPct: 6 });
  assert.strictEqual(f.monthly.toFixed(2), '3.52');
});
t('金額顯示', () => { assert.strictEqual(M.yuan(123456789), '¥1,234,567.89'); assert.strictEqual(M.yuan(-150), '−¥1.50'); });

console.log((fail ? '✗ ' : '✓ ') + (n - fail) + '/' + n + ' 項通過');
process.exit(fail ? 1 : 0);
