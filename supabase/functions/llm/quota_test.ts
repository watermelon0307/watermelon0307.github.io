// node supabase/functions/llm/quota_test.ts （Node 22+ 會直接剝掉型別執行）
import assert from "node:assert/strict";
import { DAILY, DAILY_COINS, OWN_API_TIERS, PRICES, monthlyOf, pointsFor, modePoints, settlePoints, QPACKS, qpackOf, CALL_RC, repliesFor, margin, costCap, COIN_PER_REPLY, WELCOME, welcomeChats, firstDayDaily, RC_PER_CNY } from "./quota.ts";

// 每日額度與每月上限
assert.deepEqual(DAILY, { free: 50, lite: 100, plus: 250, twilight: 350, premium: 500, pro: 1000, infinity: 2000 });
assert.deepEqual(DAILY_COINS, { free: 1800, lite: 2500, plus: 5000, twilight: 6500, premium: 8000, pro: 13000, infinity: 25000 });
assert.deepEqual([...OWN_API_TIERS], ["plus", "twilight", "premium", "pro", "infinity"], "自接 API 微光以上");
assert.equal(monthlyOf("lite"), 3000);
assert.equal(monthlyOf("infinity"), 60000);
assert.equal(monthlyOf("nope"), 1500);

// 字數 → 次數（邊界）
const cases: Array<[number, number]> = [[0, 0], [-5, 0], [1, 1], [300, 1], [301, 2], [600, 2], [601, 3], [1000, 3], [1001, 5], [2000, 5], [2001, 10], [4000, 10], [4001, 20], [8000, 20], [12000, 20]];
for (const [c, p] of cases) assert.equal(pointsFor(c), p, "pointsFor(" + c + ")");
assert.equal(modePoints(100), 1);
assert.equal(modePoints(8000), 20);
// 結算不超過預扣；0 字全退
assert.equal(settlePoints(5, 250), 1);
assert.equal(settlePoints(5, 1800), 5);
assert.equal(settlePoints(3, 5000), 3);
assert.equal(settlePoints(10, 0), 0);

// 額外對話包價格
assert.deepEqual(QPACKS.map((p) => [p.n, p.rc]), [[50, 1500], [100, 3000], [300, 7500], [500, 12500], [1000, 25000], [3000, 75000], [5000, 100000]]);
assert.equal(qpackOf("q300")!.rc, 7500);
assert.equal(qpackOf("x"), null);
assert.deepEqual({ ...CALL_RC }, { voice: 350, video: 550 });

// 收費表（2026-12-09 營運方定的 6 級價格：日卡／月／季／年）
const T = (day: number, month: number, quarter: number, year: number) => ({ day, month, quarter, year });
assert.deepEqual(PRICES, {
  free: T(0, 0, 0, 0), lite: T(3.9, 28, 78, 308), plus: T(6.9, 48, 138, 528), twilight: T(8.9, 68, 198, 738),
  premium: T(12.9, 98, 288, 1068), pro: T(21.9, 168, 488, 1828), infinity: T(38.9, 298, 868, 3248),
});
// 越高級越貴（每一種期限都是）
const order = ["lite", "plus", "twilight", "premium", "pro", "infinity"] as const;
for (const k of ["day", "month", "quarter", "year"] as const) for (let i = 1; i < order.length; i++) assert.ok(PRICES[order[i]][k] > PRICES[order[i - 1]][k], k + " " + order[i]);
assert.equal(repliesFor("premium", 600), 250);
assert.equal(repliesFor("twilight", 600), 175);

// 成本試算：晨曦 ¥0.005、使用率 30% → 成本 ¥4.50（月費 ¥28 → 剩 ¥23.50）
const m = margin("lite", 0.005, 0.3, 0);
assert.ok(Math.abs(m.spend - 4.5) < 1e-9);
assert.ok(Math.abs(m.left - 23.5) < 1e-9);
// 無垠滿額 60% 毛利的每次成本上限 ≈ ¥0.00199（298 × 0.4 ÷ 60,000）
const cap = costCap("infinity", 0.6);
assert.ok(Math.abs(cap - 0.0019867) < 1e-6, String(cap));
assert.ok(margin("infinity", cap, 1, 0).rate > 0.5999);

// 虹幣兌換對話與新人見面禮
assert.deepEqual(COIN_PER_REPLY, { minimal: 45, daily: 100, detailed: 150, immersive: 300, story: 600, novel: 1200 });
assert.equal(WELCOME.coins / RC_PER_CNY, 7);
assert.equal(welcomeChats(3500, "minimal"), 77);
assert.equal(welcomeChats(3500, "daily"), 35);
assert.equal(welcomeChats(3500, "detailed"), 23);
assert.equal(welcomeChats(3500, "immersive"), 11);
assert.equal(welcomeChats(3500, "story"), 5);
assert.equal(welcomeChats(3500, "novel"), 2);
assert.equal(firstDayDaily(), 53);
assert.equal(firstDayDaily(3500, 0, "minimal"), 117);
assert.equal(firstDayDaily(3500, 0, "novel"), 4);
// 對話包的單價跟 1 元＝500 虹幣一致（50 次 1,500 虹幣＝¥3）
assert.equal(QPACKS[0].rc / RC_PER_CNY, 3);

console.log("quota_test ok");
