// 餘溫 WARMTH · 對話額度規則（2026-12-09 版：6 級付費會員）
// 只放「表」和純函式：index.ts（後端）、測試（quota_test.ts）都用這一份；前端 os/store.js、yw-len.js 的備份表要跟這裡一樣。
// 要調整額度、換算或價格，只改這個檔案。

// 會員每天的基礎對話額度（次）。每月最高＝每天 × MONTH_DAYS。
// 2026-12-09：付費會員從 5 級變 6 級，在微光與星語之間加「暮光 TWILIGHT」（每天 350 次）
export const DAILY: Record<string, number> = { free: 50, lite: 100, plus: 250, twilight: 350, premium: 500, pro: 1000, infinity: 2000 };
export const MONTH_DAYS = 30;
export const monthlyOf = (tier: string) => (DAILY[tier] ?? DAILY.free) * MONTH_DAYS;

// 收費表（人民幣）：日費（24 小時日卡）、月費、季費、年費
// 2026-12-09 新方案（營運方定的表）：月費 28／48／68／98／168／298；日卡、季費、年費照原本跟月費的比例換算後取整。
// 已經買的會員照原本買的等級和天數用到到期，只有之後的新訂單用新價格（訂單的金額在下單當下就記好了）。
export const PRICES: Record<string, { day: number; month: number; quarter: number; year: number }> = {
  free: { day: 0, month: 0, quarter: 0, year: 0 },
  lite: { day: 3.9, month: 28, quarter: 78, year: 308 },
  plus: { day: 6.9, month: 48, quarter: 138, year: 528 },
  twilight: { day: 8.9, month: 68, quarter: 198, year: 738 },
  premium: { day: 12.9, month: 98, quarter: 288, year: 1068 },
  pro: { day: 21.9, month: 168, quarter: 488, year: 1828 },
  infinity: { day: 38.9, month: 298, quarter: 868, year: 3248 },
};


// 回覆字數 → 扣幾次（上限含）。超過最後一級也算最後一級。
export const LEN_COST: ReadonlyArray<readonly [number, number]> = [[300, 1], [600, 2], [1000, 3], [2000, 5], [4000, 10], [8000, 20]];
export function pointsFor(chars: number): number {
  if (!(chars > 0)) return 0;
  for (const [max, pts] of LEN_COST) if (chars <= max) return pts;
  return LEN_COST[LEN_COST.length - 1][1];
}
// 選了某個聊天長度：發送前預扣這個長度上限的次數
export const modePoints = (maxChars: number) => Math.max(1, pointsFor(maxChars));
// 寫完照實際字數結算：不超過預扣的；一個字都沒寫＝0（全部退回）
export const settlePoints = (held: number, chars: number) => Math.min(held, pointsFor(chars));

// 額外對話包：只能用「充值虹幣」買（贈送虹幣不能用）；跟每日額度分開記、可累積、不過期、會員到期也保留；不能用在語音／視訊通話
export const QPACKS = [
  { sku: "q50", n: 50, rc: 1500, name: "輕量補充包" },
  { sku: "q100", n: 100, rc: 3000, name: "日常補充包" },
  { sku: "q300", n: 300, rc: 7500, name: "進階對話包" },
  { sku: "q500", n: 500, rc: 12500, name: "沉浸對話包" },
  { sku: "q1000", n: 1000, rc: 25000, name: "深度對話包" },
  { sku: "q3000", n: 3000, rc: 75000, name: "大型對話包" },
  { sku: "q5000", n: 5000, rc: 100000, name: "旗艦對話包" },
] as const;
export const qpackOf = (sku: string) => QPACKS.find((p) => p.sku === sku) || null;

// 通話（付費虹幣／分鐘起）。會員折扣規則還沒定，這裡只是公告價；通話目前還沒有計費機制。
export const CALL_RC = { voice: 350, video: 550 } as const;

// 每一級、每一種長度，當天只用這一種時能聊幾句（給商城與試算顯示）
export const repliesFor = (tier: string, maxChars: number) => Math.floor((DAILY[tier] ?? 0) / modePoints(maxChars));

// 成本試算（營運後台也有一份一樣的算法）：每次基礎對話成本 cost（元）、使用率 use（0～1）、抽成 fee（0～1）
export function margin(tier: string, cost: number, use: number, fee: number) {
  const rev = PRICES[tier].month * (1 - fee), spend = monthlyOf(tier) * use * cost;
  return { rev, spend, left: rev - spend, rate: rev > 0 ? (rev - spend) / rev : 0 };
}
// 滿額使用時，要維持 target 毛利，每次對話成本的上限
export const costCap = (tier: string, target: number, fee = 0) => PRICES[tier].month * (1 - fee) * (1 - target) / monthlyOf(tier);

// 虹幣兌換對話：每日額度和額外對話額度都用完後，使用者確認才用虹幣逐則付（不自動扣）。
// 可以用贈送虹幣（先扣贈送、再扣充值，見 warmth_coins_spend）。每則先扣這個模式的價格，寫完照實際字數退回多的。
// 2026-12-07：六種模式（極簡 45、日常 100、詳細 150、沉浸 300、劇情 600、長篇 1,200）；原本的簡短併進極簡、超長篇併進長篇。
export const COIN_PER_REPLY: Record<string, number> = { minimal: 45, daily: 100, detailed: 150, immersive: 300, story: 600, novel: 1200 };
export const RC_PER_CNY = 500;                                         // 1 元＝500 虹幣（跟對話包價格一致）

// 扣費順序：每日額度 → 額外對話額度 → 虹幣逐則兌換（要使用者確認）

// 新人見面禮「HELLO WARMTH · 新人見面禮」：每個新帳號一次
// coins＝贈送虹幣（不能買額外對話包、不能提現、不能用在正式通話；可以用在虹幣兌換對話與商城）；
// chats＝直接進額外對話額度；voiceSec／videoSec＝免費通話秒數（通話計費時先扣）；badge＝新人紀念徽章（warmth_entitlements 的 sku）
export const WELCOME = { title: "HELLO WARMTH · 新人見面禮", coins: 3500, chats: 0, voiceSec: 60, videoSec: 60, badge: "badge-hello" } as const;
// 見面禮能聊幾次（給畫面顯示）：每種模式用贈送虹幣能兌換幾則
export const welcomeChats = (coins: number, mode: string) => Math.floor(coins / (COIN_PER_REPLY[mode] || COIN_PER_REPLY.daily));
// 新人第一天能聊幾次日常對話：虹幣兌換＋額外對話＋每日免費
// 每日虹幣（每天簽到領；當天有效、不累積）：各級會員不同，已經包含簽到福利（不重複發）。免費 1,800 ≈ 40 次極簡。
export const DAILY_COINS: Record<string, number> = { free: 1800, lite: 2500, plus: 5000, twilight: 6500, premium: 8000, pro: 13000, infinity: 25000 };
export const dailyCoinsOf = (tier: string) => DAILY_COINS[tier] ?? DAILY_COINS.free;
export const CHECKIN_COINS = DAILY_COINS.free;
// 自接 API（自己填金鑰）：微光（plus，¥48）以上才開放；初見、晨曦一律用官方（2026-12-09 營運方決定）
export const OWN_API_TIERS = ["plus", "twilight", "premium", "pro", "infinity"] as const;
// 新人第一天能聊幾次（照模式價格）：註冊禮＋當天簽到的虹幣合併來扣
export const firstDayDaily = (coins = WELCOME.coins as number, chats = WELCOME.chats as number, mode = "daily") => Math.floor((coins + CHECKIN_COINS) / (COIN_PER_REPLY[mode] || COIN_PER_REPLY.daily)) + chats;

// 固定價的 AI 功能（虹幣）。「建議定價，尚未根據實際 API、儲存及平台抽成成本核算」：正式開放前要用真的用量算過；要改價只改這裡，
// 或用後端設定 WARMTH_ACTION_RC='{"memoir":1800}' 先蓋過去。整組關掉：WARMTH_ACTIONS=off（App 會顯示還沒開通）。
// tok＝正文輸出上限（不含思考）；day＝不扣虹幣的那兩個，一個帳號一天幾次。
export type ActionItem = { id: string; name: string; rc: number; tok: number; per: string; day?: number };
export const ACTIONS: ReadonlyArray<ActionItem> = [
  { id: "chat-digest", name: "AI 聊天記錄摘要", rc: 200, tok: 1600, per: "次" },
  { id: "game-host", name: "AI 群聊遊戲主持", rc: 500, tok: 1600, per: "局" },
  { id: "memory-tidy", name: "AI 共同回憶整理", rc: 800, tok: 2400, per: "次" },
  { id: "memoir", name: "AI 好友回憶冊", rc: 1500, tok: 5000, per: "次" },
  { id: "space-theme", name: "AI 生成共同空間主題", rc: 2500, tok: 2400, per: "次" },
  { id: "translate", name: "雲端翻譯", rc: 0, tok: 3000, per: "則", day: 150 },
  { id: "assist", name: "問 AI", rc: 0, tok: 700, per: "次", day: 20 },
];
/** 現在的價目表：後端設定可以改價，寫錯的一律不理會 */
export function actionsOf(override: string | undefined): ActionItem[] {
  let o: Record<string, unknown> = {};
  try { const j = JSON.parse(override || "{}"); if (j && typeof j === "object" && !Array.isArray(j)) o = j; } catch { /* 格式不對：用表裡的價格 */ }
  return ACTIONS.map((x) => { const rc = o[x.id]; return x.rc > 0 && typeof rc === "number" && Number.isSafeInteger(rc) && rc > 0 && rc <= 100000 ? { ...x, rc } : { ...x }; });
}
