// 餘溫 WARMTH OS · 官方對話後端（Supabase Edge Function「llm」）
//
// 營運方自己的模型金鑰放在 Supabase Secrets，瀏覽器拿不到；每個登入的帳號照會員等級有每天的額度：
//   免費（初見）每天 30 點「對話」，一句 1 點，長訊息多扣一點；開了會員額度更多（等級表見 PLANS）。
// 對外是一個 OpenAI 相容的端點（/llm/v1/chat/completions），餘溫的 App 後端把它當成一個服務商「餘溫官方」來用。
//
// Secrets（Supabase → Edge Functions → Secrets）
//   WARMTH_LLM_BASE      必填：上游的 OpenAI 相容網址，例如 https://api.deepseek.com/v1、https://api.openai.com/v1
//   WARMTH_LLM_KEY       必填：上游的 API Key（只放這裡）
//   WARMTH_MODEL_BASIC   必填：一般對話用的模型，例如 deepseek-flash
//   WARMTH_MODEL_ADV     選填：「進階聊天」用的模型（沒有設定就不提供進階）
//   WARMTH_VISION        選填：1＝一般模型看得懂圖（預設 0：圖會換成一句「（對方傳了一張圖片）」）
//   WARMTH_VISION_ADV    選填：1＝進階模型看得懂圖
//   WARMTH_MAX_TOKENS    選填：每次回覆最多幾個 token（預設 1200，防止被拿去寫長文）
//   WARMTH_ADMIN_TOKEN   選填：管理員代碼（24 字以上）。有設定才開放 /admin/*（手動開通會員、完成訂單）
//   WARMTH_PAY_NOTE      選填：付款方式說明（付款管道接上之前，顯示在訂單畫面，例如「加客服微信 xxx，備註訂單代碼」）
//   WARMTH_PER_MIN       選填：每個帳號每分鐘最多幾次請求（預設 20，防止程式迴圈把額度一次打光）
//   STRIPE_SECRET_KEY    選填：Stripe 的 Secret key（sk_live_…）。有設定就用 Stripe Checkout 線上付款（卡、支付寶、微信支付），付完自動開通
//   STRIPE_WEBHOOK_SECRET 選填：Stripe Webhook 的簽章密鑰（whsec_…），Webhook 網址填 …/functions/v1/llm/stripe-webhook
//   STRIPE_METHODS       選填：付款方式，逗號分隔（預設 card,alipay,wechat_pay；你的 Stripe 帳號沒開的要拿掉）
//   STRIPE_CURRENCY      選填：收款幣別（預設 cny）。不是人民幣時要設 STRIPE_RATE（1 元人民幣＝多少這個幣別，例如 cad 設 0.19）
//   WARMTH_SITE_URL      選填：付款完回到哪裡（預設 https://watermelon0307.github.io/）
//   WARMTH_ORIGINS       選填：允許呼叫的網站，逗號分隔（預設 https://watermelon0307.github.io）
//   SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY：Supabase 自動提供，不用設
//
// 先在 SQL Editor 執行 supabase/migrations/20261202_warmth_billing.sql（建表與扣點函式）。
// 部署：supabase functions deploy llm --no-verify-jwt（登入在函式裡自己檢查），或在後台編輯器貼上這個檔案。
//
// 路由
//   GET  /llm                         { ok, ready, adv }                     後端有沒有設定好
//   GET  /llm/plans                   { plans, items, rate }                 等級與價格（公開）
//   GET  /llm/quota                   目前等級、今天各類用了多少、什麼時候重置（要登入）
//   GET  /llm/v1/models               warmth-basic、warmth-advanced
//   POST /llm/v1/chat/completions     OpenAI 相容（要登入）；請求裡可以帶 warmth: { p: purpose, k: kind, id: 請求編號 }
//   POST /llm/order                   { kind: member|pass|item|coins, sku } → 建立待付款訂單；有 Stripe 就回付款網址（要登入）
//   POST /llm/order/cancel            { code } 取消自己還沒付款的訂單
//   POST /llm/spend                   { kind: member|pass|item, sku } 用虹幣買（要登入）
//   GET  /llm/wallet                  虹幣餘額、最近的進出、充值方案（要登入）
//   POST /llm/stripe-webhook          Stripe 付款成功的通知（驗簽章）
//   GET  /llm/orders                  自己的訂單與已解鎖的素材（要登入）
//   POST /llm/admin/grant             { email|user, tier, days } 或 { email|user, pass: tier }   標頭 x-admin-token
//   POST /llm/admin/fulfill           { code }  把訂單標成已付款並開通                        標頭 x-admin-token

const VERSION = 2;

// ---------- 等級與額度 ----------
// 每天的額度（點）。日卡＝那個等級的一天，24 小時一組，不因跨過午夜重置。
// voice（語音分鐘）、image（AI 生圖）先列出來給商城顯示，這個函式還沒有計量（語音與生圖走別的服務）。
export const CATS = {
  chat: "基礎聊天", adv: "進階聊天", multi: "多角色回覆", memory: "記憶整理", proactive: "主動訊息", social: "AI 社交生成", other: "其他背景工作",
} as const;
type Cat = keyof typeof CATS;
type Limits = Record<Cat, number> & { voice: number; image: number; ownApi: boolean; noAds: boolean };
type Plan = { id: string; name: string; en: string; rank: number; day: number; month: number; quarter: number; year: number; limits: Limits; coins: number };
const L = (chat: number, adv: number, multi: number, memory: number, proactive: number, social: number, voice: number, image: number, ownApi: boolean, noAds: boolean): Limits =>
  ({ chat, adv, multi, memory, proactive, social, other: Math.max(40, chat * 2), voice, image, ownApi, noAds });
export const PLANS: Plan[] = [
  { id: "free", name: "初見", en: "FREE", rank: 0, day: 0, month: 0, quarter: 0, year: 0, coins: 0, limits: L(30, 0, 3, 2, 1, 3, 0, 0, false, false) },
  { id: "lite", name: "晨曦", en: "LITE", rank: 1, day: 2, month: 20, quarter: 58, year: 220, coins: 0, limits: L(50, 2, 5, 2, 1, 5, 1, 0, false, true) },
  { id: "plus", name: "微光", en: "PLUS", rank: 2, day: 3, month: 42, quarter: 120, year: 462, coins: 0, limits: L(80, 5, 10, 5, 3, 10, 2, 0, false, true) },
  { id: "premium", name: "星語", en: "PREMIUM", rank: 3, day: 5, month: 68, quarter: 194, year: 748, coins: 0, limits: L(150, 15, 20, 10, 5, 20, 3, 1, false, true) },
  { id: "pro", name: "星環", en: "PRO", rank: 4, day: 8, month: 108, quarter: 308, year: 1188, coins: 0, limits: L(300, 30, 50, 20, 10, 40, 5, 2, true, true) },
  { id: "infinity", name: "無垠", en: "INFINITY", rank: 5, day: 12, month: 188, quarter: 536, year: 2068, coins: 0, limits: L(500, 60, 100, 40, 20, 80, 8, 3, true, true) },
];
const PLAN = Object.fromEntries(PLANS.map((p) => [p.id, p]));
const TERMS: Record<string, number> = { month: 30, quarter: 90, year: 365 };

// 商城：分類與價位（¥1＝500 虹幣）。每個價位一個 sku；永久解鎖。
export const RATE = 500;
// 虹幣充值方案（人民幣）：1 元＝500 虹幣，沒有加贈
export const PACKS = [1, 6, 30, 68, 128, 328, 648].map((cny) => ({ sku: "c" + cny, cny, coins: cny * RATE }));
const PACK = Object.fromEntries(PACKS.map((p) => [p.sku, p]));
export const SHOP = [
  { id: "chat", name: "聊天主題", en: "CHAT THEME", preview: "免費預覽", tiers: [[3, "靜態背景、聊天氣泡"], [6, "完整聊天介面、字體與圖標"], [9, "動態背景、特殊訊息動畫"], [12, "完整主題及專屬互動特效"]] },
  { id: "desk", name: "桌面主題", en: "WARMTH OS", preview: "免費預覽", tiers: [[6, "基礎桌面主題"], [12, "圖標與 Widget 套裝"], [18, "動態桌面及 Dock 動畫"], [28, "全系統沉浸式主題"]] },
  { id: "furniture", name: "3D 家具套裝", en: "FURNITURE", preview: "3D 互動預覽", tiers: [[6, "小型家具套裝"], [12, "標準家具套裝"], [18, "完整房間家具"], [28, "大型主題家具及互動動畫"]] },
  { id: "board", name: "大型桌遊地圖", en: "BOARD WORLD", preview: "地圖預覽", tiers: [[12, "標準主題地圖"], [18, "特殊事件地圖"], [22, "大型互動地圖"], [28, "完整世界地圖及專屬玩法"]] },
  { id: "brush", name: "繪畫筆刷", en: "BRUSH STUDIO", preview: "試用 24 小時", tiers: [[6, "基礎材質筆刷"], [8, "進階仿真筆刷"], [10, "特殊效果筆刷"], [12, "高精度複合材質筆刷"]] },
  { id: "motion", name: "動畫素材包", en: "MOTION STUDIO", preview: "素材展示", tiers: [[30, "粒子特效、動作模板、骨骼預設、轉場動畫、攝影機運鏡、物理參數預設"]] },
] as const;
// 商品：sku＝分類-編號。價格以這裡為準（前端只是顯示）。
export const ITEMS: { sku: string; cat: string; name: string; en?: string; price: number; desc: string }[] = [
  { sku: "chat-moonlit", cat: "chat", name: "月光信箋", en: "Moonlit Letter", price: 3, desc: "靜態背景、聊天氣泡" },
  { sku: "chat-glass", cat: "chat", name: "冰透玻璃", en: "Glass Frost", price: 6, desc: "完整聊天介面、字體與圖標" },
  { sku: "chat-tide", cat: "chat", name: "深海潮汐", en: "Abyss Tide", price: 9, desc: "動態背景、特殊訊息動畫" },
  { sku: "chat-rose", cat: "chat", name: "薔薇夜宴", en: "Rose Nocturne", price: 12, desc: "完整主題及專屬互動特效" },
  { sku: "desk-dawn", cat: "desk", name: "晨霧桌面", en: "Dawn Mist", price: 6, desc: "基礎桌面主題" },
  { sku: "desk-iris", cat: "desk", name: "虹膜圖標組", en: "Iris Icons", price: 12, desc: "圖標與 Widget 套裝" },
  { sku: "desk-aurora", cat: "desk", name: "極光 Dock", en: "Aurora Dock", price: 18, desc: "動態桌面及 Dock 動畫" },
  { sku: "desk-nocturne", cat: "desk", name: "夜曲全系統", en: "Nocturne OS", price: 28, desc: "全系統沉浸式主題" },
  { sku: "furniture-tea", cat: "furniture", name: "午後茶几", en: "Tea Corner", price: 6, desc: "小型家具套裝" },
  { sku: "furniture-study", cat: "furniture", name: "書房標準組", en: "Quiet Study", price: 12, desc: "標準家具套裝" },
  { sku: "furniture-snow", cat: "furniture", name: "雪屋整間", en: "Snow Lodge", price: 18, desc: "完整房間家具" },
  { sku: "furniture-rose", cat: "furniture", name: "薔薇夜宴 · 哥德薔薇系列", en: "Rose Nocturne", price: 28, desc: "大型主題家具及互動動畫" },
  { sku: "board-harbor", cat: "board", name: "港灣小鎮", en: "Harbor Town", price: 12, desc: "標準主題地圖" },
  { sku: "board-festival", cat: "board", name: "燈節夜市", en: "Lantern Fair", price: 18, desc: "特殊事件地圖" },
  { sku: "board-sky", cat: "board", name: "浮空群島", en: "Sky Isles", price: 22, desc: "大型互動地圖" },
  { sku: "board-world", cat: "board", name: "新霓全境", en: "Neon World", price: 28, desc: "完整世界地圖及專屬玩法" },
  { sku: "brush-pencil", cat: "brush", name: "鉛筆素描", en: "Graphite", price: 6, desc: "基礎材質筆刷" },
  { sku: "brush-butter", cat: "brush", name: "奶油水彩", en: "Butter Watercolor", price: 8, desc: "柔和混色・濕邊擴散・紙張紋理" },
  { sku: "brush-glow", cat: "brush", name: "星塵光筆", en: "Stardust", price: 10, desc: "特殊效果筆刷" },
  { sku: "brush-oil", cat: "brush", name: "厚塗油彩", en: "Impasto", price: 12, desc: "高精度複合材質筆刷" },
  { sku: "motion-basic", cat: "motion", name: "動畫工作室素材包", en: "Motion Kit", price: 30, desc: "粒子、動作模板、骨骼預設、轉場、運鏡、物理參數" },
];
const ITEM = Object.fromEntries(ITEMS.map((i) => [i.sku, i]));

// ---------- 扣點規則 ----------
// 一句 1 點；你這句超過 150 字，每多 250 字再 +1（最多 +3）；附圖 +1。
export function costOf(body: any): { cost: number; chars: number; image: boolean } {
  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  let chars = 0, image = false;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (!m || m.role !== "user") continue;
    const parts = typeof m.content === "string" ? [{ type: "text", text: m.content }] : Array.isArray(m.content) ? m.content : [];
    const text = parts.filter((p: any) => p && p.type === "text").map((p: any) => String(p.text || "")).join("");
    if (/^（導演提示/.test(text.trim())) continue;                    // App 自己加的提示，不算對方說的話
    image = parts.some((p: any) => p && (p.type === "image_url" || p.type === "image"));
    chars = [...text.replace(/\s+/g, "")].length;
    break;
  }
  const extra = chars > 150 ? Math.min(3, Math.ceil((chars - 150) / 250)) : 0;
  return { cost: 1 + extra + (image ? 1 : 0), chars, image };
}
// 這一次算哪一類：看 App 帶來的 purpose（chat／task）和 kind（呼叫的地方）
export function catOf(w: any, adv: boolean): Cat {
  const p = String(w?.p || ""), k = String(w?.k || "");
  if (/^(group|persona)$/.test(k)) return "multi";
  if (/^(summary|extract|distill)$/.test(k)) return "memory";
  if (/^(post|comment|netizen|diary|pet_diary|note|homenote|schedule)$/.test(k)) return "social";
  if (k === "proactive") return "proactive";
  if (p === "chat" || /^(chat|call|pet|poke)$/.test(k)) return adv ? "adv" : "chat";
  return "other";
}

type Env = { get(k: string): string | undefined };

export function makeHandler(env: Env, fx: typeof fetch = fetch) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const tokens = new Map<string, { uid: string; email: string; exp: number }>();
  const burst = new Map<string, number[]>();                         // 每個帳號每分鐘最多 20 次（防止迴圈打爆）

  const origins = () => (get("WARMTH_ORIGINS") || "https://watermelon0307.github.io").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  const allowed = (o: string) => !!o && (origins().includes(o) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-admin-token, stripe-signature", "Access-Control-Expose-Headers": "x-warmth-used, x-warmth-limit, x-warmth-cat, x-warmth-cost", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });
  // OpenAI 格式的錯誤（App 會把 message 顯示出來）
  const oaiErr = (req: Request, status: number, code: string, message: string, extra: Record<string, unknown> = {}) => json(req, status, { error: { message, type: code, code }, ...extra });

  const sbUrl = () => get("SUPABASE_URL").replace(/\/+$/, "");
  const service = () => get("SUPABASE_SERVICE_ROLE_KEY");
  function publishable(): string {
    try { const m = JSON.parse(get("SUPABASE_PUBLISHABLE_KEYS") || "{}"); const k = m && (m.default || Object.values(m)[0]); return typeof k === "string" ? k : ""; } catch { return ""; }
  }
  async function userOf(req: Request): Promise<{ uid: string; email: string } | null> {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (!m) return null;
    const token = m[1].trim();
    const hit = tokens.get(token);
    if (hit && hit.exp > Date.now()) return hit;
    const apikey = publishable() || get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || "";
    if (!sbUrl() || !apikey) return null;
    let r: Response;
    try { r = await fx(sbUrl() + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey } }); } catch { return null; }
    if (!r.ok) return null;
    const u = await r.json().catch(() => null);
    if (!u || !u.id) return null;
    if (tokens.size > 1000) tokens.clear();
    const v = { uid: String(u.id), email: String(u.email || ""), exp: Date.now() + 5 * 60_000 };
    tokens.set(token, v);
    return v;
  }
  // 資料庫（PostgREST，用 service role）
  async function db(path: string, init: RequestInit = {}): Promise<any> {
    const r = await fx(sbUrl() + "/rest/v1/" + path, { ...init, headers: { apikey: service(), Authorization: "Bearer " + service(), "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers || {}) } });
    const t = await r.text();
    if (!r.ok) throw Object.assign(new Error("db " + r.status + " " + t.slice(0, 200)), { http: r.status });
    return t ? JSON.parse(t) : null;
  }
  const rpc = (fn: string, args: unknown) => db("rpc/" + fn, { method: "POST", body: JSON.stringify(args) });

  // 台北時間的「今天」與下一次重置
  function today(now = Date.now()) {
    const d = new Date(now + 8 * 3600_000), key = d.toISOString().slice(0, 10);
    const reset = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - 8 * 3600_000;
    return { key, reset };
  }
  // 這個人現在算哪一級、用哪一組額度
  async function planOf(uid: string) {
    const rows = await db("warmth_members?user_id=eq." + uid + "&select=*");
    const m = rows && rows[0] || null, now = Date.now();
    let tier = m && m.tier && PLAN[m.tier] ? m.tier : "free";
    const until = m && m.tier_until ? Date.parse(m.tier_until) : 0;
    if (tier !== "free" && until && until < now) tier = "free";       // 月費到期：回到免費
    const passOn = m && m.pass_tier && PLAN[m.pass_tier] && m.pass_until && Date.parse(m.pass_until) > now;
    const t = today(now);
    if (passOn && PLAN[m.pass_tier].rank > PLAN[tier].rank) {
      return { plan: PLAN[m.pass_tier], via: "pass", bucket: "p:" + m.pass_from, reset: Date.parse(m.pass_until), tierUntil: until || null, base: PLAN[tier], passUntil: Date.parse(m.pass_until) };
    }
    return { plan: PLAN[tier], via: tier === "free" ? "free" : "member", bucket: "d:" + t.key, reset: t.reset, tierUntil: tier === "free" ? null : (until || null), base: PLAN[tier], passUntil: passOn ? Date.parse(m.pass_until) : null };
  }
  async function usageOf(uid: string, bucket: string) {
    const rows = await db("warmth_usage?user_id=eq." + uid + "&bucket=eq." + encodeURIComponent(bucket) + "&select=cat,used");
    const u: Record<string, number> = {};
    for (const r of rows || []) u[r.cat] = r.used;
    return u;
  }
  function tooFast(uid: string) {
    const now = Date.now(), l = (burst.get(uid) || []).filter((t) => now - t < 60_000);
    if (l.length >= (Number(get("WARMTH_PER_MIN")) || 20)) { burst.set(uid, l); return true; }
    l.push(now); burst.set(uid, l);
    if (burst.size > 5000) burst.clear();
    return false;
  }
  function genCode() { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = "W"; const b = crypto.getRandomValues(new Uint8Array(7)); for (const x of b) s += a[x % a.length]; return s; }

  // 圖片換成一句話（模型看不懂圖時）
  function noImages(messages: any[]) {
    return messages.map((m) => Array.isArray(m?.content) ? { ...m, content: m.content.map((p: any) => p && (p.type === "image_url" || p.type === "image") ? { type: "text", text: "（對方傳了一張圖片）" } : p) } : m);
  }

  async function chat(req: Request, who: { uid: string }) {
    if (!get("WARMTH_LLM_BASE") || !get("WARMTH_LLM_KEY") || !get("WARMTH_MODEL_BASIC")) return oaiErr(req, 503, "not_ready", "餘溫官方的對話服務還沒設定好（後端缺少模型金鑰），請稍後再試，或先到「AI 與語音」接自己的金鑰");
    if (tooFast(who.uid)) return oaiErr(req, 429, "too_fast", "說得太快了，休息幾秒再試");
    let body: any;
    try { body = await req.json(); } catch { return oaiErr(req, 400, "bad_request", "請求格式不對"); }
    if (!body || !Array.isArray(body.messages) || !body.messages.length) return oaiErr(req, 400, "bad_request", "沒有訊息內容");
    const w = body.warmth || {};
    delete body.warmth;
    const wantAdv = body.model === "warmth-advanced" && !!get("WARMTH_MODEL_ADV");
    const P = await planOf(who.uid);
    let adv = wantAdv && P.plan.limits.adv > 0;
    let cat = catOf(w, adv);
    let { cost } = costOf(body);
    if (cat !== "chat" && cat !== "adv") cost = 1;                     // 背景工作一次算 1 點
    let limit = P.plan.limits[cat];
    const charge = w.id ? who.uid.slice(0, 8) + ":" + String(w.id).slice(0, 40) : crypto.randomUUID();
    let r = await rpc("warmth_consume", { p_user: who.uid, p_bucket: P.bucket, p_cat: cat, p_cost: cost, p_limit: limit, p_charge: charge });
    if (!r.ok && cat === "adv") {                                       // 進階用完：改用一般模型、扣基礎聊天
      adv = false; cat = "chat"; limit = P.plan.limits.chat;
      r = await rpc("warmth_consume", { p_user: who.uid, p_bucket: P.bucket, p_cat: cat, p_cost: cost, p_limit: limit, p_charge: charge });
    }
    if (!r.ok) {
      const when = P.via === "pass" ? "日卡額度用完了（日卡到期後回到原本的等級）" : "明天 0 點（台北時間）重置";
      const msg = cat === "chat"
        ? `今天的 ${limit} 點對話額度用完了，${when}。到主畫面「餘溫商城」開通會員可以聊更多。`
        : `今天的「${CATS[cat]}」額度（${limit} 次）用完了，${when}。`;
      return oaiErr(req, 402, "quota", msg, { warmth: { cat, used: r.used, limit, tier: P.plan.id, reset: P.reset } });
    }
    const vision = adv ? get("WARMTH_VISION_ADV") === "1" : get("WARMTH_VISION") === "1";
    const maxTok = Math.max(200, Number(get("WARMTH_MAX_TOKENS")) || 1200);
    const up: any = { ...body, model: adv ? get("WARMTH_MODEL_ADV") : get("WARMTH_MODEL_BASIC"), messages: vision ? body.messages : noImages(body.messages) };
    for (const k of ["max_tokens", "max_completion_tokens"]) if (typeof up[k] === "number") up[k] = Math.min(up[k], maxTok);
    if (up.max_tokens === undefined && up.max_completion_tokens === undefined) up.max_tokens = maxTok;
    delete up.user;
    let res: Response;
    try {
      res = await fx(get("WARMTH_LLM_BASE").replace(/\/+$/, "") + "/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + get("WARMTH_LLM_KEY") }, body: JSON.stringify(up), signal: req.signal });
    } catch (e) {
      await rpc("warmth_refund", { p_charge: charge }).catch(() => null);
      return oaiErr(req, 502, "upstream", "餘溫官方的模型暫時連不上，這句沒有扣點，請再試一次");
    }
    if (!res.ok) {
      await rpc("warmth_refund", { p_charge: charge }).catch(() => null);
      const t = await res.text().catch(() => "");
      console.error("[llm] upstream", res.status, t.slice(0, 300));
      const busy = res.status === 429 || res.status >= 500;
      return oaiErr(req, busy ? 503 : 502, "upstream", busy ? "餘溫官方的模型現在太忙，這句沒有扣點，等一下再試" : "餘溫官方的模型回應錯誤（" + res.status + "），這句沒有扣點");
    }
    const h = { ...cors(req), "Content-Type": res.headers.get("content-type") || "application/json", "Cache-Control": "no-store", "x-warmth-used": String(r.used), "x-warmth-limit": String(limit), "x-warmth-cat": cat, "x-warmth-cost": String(cost) };
    return new Response(res.body, { status: 200, headers: h });
  }

  async function quota(req: Request, who: { uid: string; email: string }) {
    const P = await planOf(who.uid);
    const used = await usageOf(who.uid, P.bucket);
    const items = await db("warmth_entitlements?user_id=eq." + who.uid + "&select=sku").catch(() => []);
    return json(req, 200, {
      tier: P.plan.id, name: P.plan.name, en: P.plan.en, via: P.via, base: P.base.id, tierUntil: P.tierUntil, passUntil: P.passUntil, reset: P.reset,
      limits: P.plan.limits, used, cats: CATS, adv: !!get("WARMTH_MODEL_ADV"), items: (items || []).map((x: any) => x.sku),
    });
  }

  // 商品的名稱與價格（以這裡為準，前端只是顯示）
  async function priceOf(kind: string, sku: string, uid: string): Promise<{ title: string; amount: number } | { error: string; status: number }> {
    if (kind === "member") {
      const [pid, term] = sku.split(":"), p = PLAN[pid];
      if (!p || !p.rank || !TERMS[term]) return { error: "沒有這個方案", status: 400 };
      return { amount: (p as any)[term], title: `${p.name} ${p.en} · ${{ month: "月費", quarter: "季費", year: "年費" }[term as "month"]}` };
    }
    if (kind === "pass") {
      const p = PLAN[sku];
      if (!p || !p.rank) return { error: "沒有這個日卡", status: 400 };
      return { amount: p.day, title: `${p.name} ${p.en} · 24 小時日卡` };
    }
    if (kind === "item") {
      const it = ITEM[sku];
      if (!it) return { error: "沒有這個商品", status: 400 };
      const own = await db("warmth_entitlements?user_id=eq." + uid + "&sku=eq." + encodeURIComponent(sku) + "&select=sku");
      if (own && own.length) return { error: "你已經擁有這個素材了", status: 409 };
      return { amount: it.price, title: it.name };
    }
    if (kind === "coins") {
      const p = PACK[sku];
      if (!p) return { error: "沒有這個充值方案", status: 400 };
      return { amount: p.cny, title: `虹幣 ${p.coins.toLocaleString("en-US")}` };
    }
    return { error: "沒有這種訂單", status: 400 };
  }
  const stripeOn = () => !!get("STRIPE_SECRET_KEY");
  async function order(req: Request, who: { uid: string }) {
    const b = await req.json().catch(() => ({}));
    const kind = String(b.kind || ""), sku = String(b.sku || "");
    const pr = await priceOf(kind, sku, who.uid);
    if ("error" in pr) return json(req, pr.status, { error: pr.error });
    const pend = await db("warmth_orders?user_id=eq." + who.uid + "&status=eq.pending&select=id");
    if (pend && pend.length >= 5) return json(req, 429, { error: "還有 5 筆訂單等待付款，先付款或取消再下單" });
    const rows = await db("warmth_orders", { method: "POST", body: JSON.stringify({ code: genCode(), user_id: who.uid, kind, sku, title: pr.title, amount_cny: pr.amount, method: stripeOn() ? "stripe" : "manual" }) });
    const o = rows && rows[0];
    let url = "";
    if (stripeOn()) {
      try { url = await stripeCheckout({ code: o.code, title: pr.title, amount: pr.amount }); }
      catch (e: any) {
        console.error("[llm] stripe:", e && e.message);
        await db("warmth_orders?code=eq." + o.code, { method: "PATCH", body: JSON.stringify({ status: "cancelled", note: "付款頁面建立失敗" }) }).catch(() => null);
        return json(req, 502, { error: "付款頁面沒有建立成功，請稍後再試" });
      }
    }
    return json(req, 200, { order: { code: o.code, kind, sku, title: pr.title, amount: pr.amount, status: "pending", created_at: o.created_at }, pay: { url, note: get("WARMTH_PAY_NOTE") || "" } });
  }
  async function cancelOrder(req: Request, who: { uid: string }) {
    const b = await req.json().catch(() => ({}));
    const rows = await db("warmth_orders?code=eq." + encodeURIComponent(String(b.code || "")) + "&user_id=eq." + who.uid + "&status=eq.pending", { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) });
    return rows && rows.length ? json(req, 200, { ok: true }) : json(req, 404, { error: "這筆訂單不能取消（已經付款或不存在）" });
  }
  async function walletOf(uid: string) {
    const w = await db("warmth_wallets?user_id=eq." + uid + "&select=coins");
    return w && w[0] ? Number(w[0].coins) : 0;
  }
  async function wallet(req: Request, who: { uid: string }) {
    const tx = await db("warmth_coin_tx?user_id=eq." + who.uid + "&select=amount,balance,kind,ref,note,created_at&order=id.desc&limit=40");
    return json(req, 200, { coins: await walletOf(who.uid), tx: tx || [], packs: PACKS, rate: RATE, online: stripeOn(), pay: get("WARMTH_PAY_NOTE") || "" });
  }
  // 用虹幣買：先扣（餘額夠才扣），開通失敗就退回
  async function spend(req: Request, who: { uid: string }) {
    const b = await req.json().catch(() => ({}));
    const kind = String(b.kind || ""), sku = String(b.sku || "");
    if (kind === "coins") return json(req, 400, { error: "不能用虹幣買虹幣" });
    const pr = await priceOf(kind, sku, who.uid);
    if ("error" in pr) return json(req, pr.status, { error: pr.error });
    const cost = pr.amount * RATE, code = genCode();
    const r = await rpc("warmth_coins_spend", { p_user: who.uid, p_amount: cost, p_kind: "spend", p_ref: code, p_note: pr.title });
    if (!r || !r.ok) return json(req, 402, { error: `虹幣不夠：要 ${cost.toLocaleString("en-US")}，你有 ${Number(r && r.coins || 0).toLocaleString("en-US")}`, coins: r && r.coins || 0, need: cost });
    try {
      await grant(who.uid, kind, sku);
    } catch (e: any) {
      await rpc("warmth_coins_add", { p_user: who.uid, p_amount: cost, p_kind: "refund", p_ref: code, p_note: "開通失敗，退回" });
      throw e;
    }
    await db("warmth_orders", { method: "POST", body: JSON.stringify({ code, user_id: who.uid, kind, sku, title: pr.title, amount_cny: pr.amount, method: "coins", status: "paid", paid_at: new Date().toISOString() }) });
    return json(req, 200, { ok: true, code, title: pr.title, coins: r.coins });
  }
  async function orders(req: Request, who: { uid: string }) {
    const list = await db("warmth_orders?user_id=eq." + who.uid + "&select=code,kind,sku,title,amount_cny,status,method,created_at,paid_at&order=created_at.desc&limit=30");
    const items = await db("warmth_entitlements?user_id=eq." + who.uid + "&select=sku,created_at");
    return json(req, 200, { orders: list || [], items: items || [], coins: await walletOf(who.uid), online: stripeOn(), pay: get("WARMTH_PAY_NOTE") || "" });
  }

  // ---------- 開通（管理員確認收款、Stripe 付款成功都走這裡） ----------
  // 先把訂單從 pending 改成 paid（只有一個請求改得成功），再開通；開通失敗就改回 pending
  async function fulfillOrder(code: string, note: string) {
    const rows = await db("warmth_orders?code=eq." + encodeURIComponent(code) + "&status=eq.pending", { method: "PATCH", body: JSON.stringify({ status: "paid", paid_at: new Date().toISOString(), note: note ? note.slice(0, 200) : null }) });
    const o = rows && rows[0];
    if (!o) {
      const ex = await db("warmth_orders?code=eq." + encodeURIComponent(code) + "&select=status");
      return { ok: false, already: !!(ex && ex[0] && ex[0].status === "paid"), missing: !(ex && ex[0]) };
    }
    try { await grant(o.user_id, o.kind, o.sku, undefined, o.code); }
    catch (e) { await db("warmth_orders?id=eq." + o.id, { method: "PATCH", body: JSON.stringify({ status: "pending", paid_at: null }) }).catch(() => null); throw e; }
    return { ok: true, order: o };
  }

  // ---------- Stripe ----------
  async function stripeCheckout(o: { code: string; title: string; amount: number }) {
    const site = (get("WARMTH_SITE_URL") || "https://watermelon0307.github.io/").replace(/\/?$/, "/");
    const cur = (get("STRIPE_CURRENCY") || "cny").toLowerCase(), rate = cur === "cny" ? 1 : Number(get("STRIPE_RATE"));
    if (!(rate > 0)) throw new Error("STRIPE_CURRENCY 不是 cny 時要設定 STRIPE_RATE");
    const methods = (get("STRIPE_METHODS") || "card,alipay,wechat_pay").split(",").map((x) => x.trim()).filter(Boolean);
    const f = new URLSearchParams();
    f.set("mode", "payment");
    f.set("success_url", site + "?paid=" + o.code);
    f.set("cancel_url", site + "?unpaid=" + o.code);
    f.set("client_reference_id", o.code);
    f.set("metadata[code]", o.code);
    f.set("payment_intent_data[metadata][code]", o.code);
    f.set("line_items[0][quantity]", "1");
    f.set("line_items[0][price_data][currency]", cur);
    f.set("line_items[0][price_data][unit_amount]", String(Math.round(o.amount * rate * 100)));
    f.set("line_items[0][price_data][product_data][name]", "餘溫 WARMTH · " + o.title);
    methods.forEach((m, i) => f.set(`payment_method_types[${i}]`, m));
    if (methods.includes("wechat_pay")) f.set("payment_method_options[wechat_pay][client]", "web");
    f.set("expires_at", String(Math.floor(Date.now() / 1000) + 3600));
    f.set("locale", "auto");
    const r = await fx("https://api.stripe.com/v1/checkout/sessions", { method: "POST", headers: { Authorization: "Bearer " + get("STRIPE_SECRET_KEY"), "Content-Type": "application/x-www-form-urlencoded" }, body: f.toString() });
    const j: any = await r.json().catch(() => null);
    if (!r.ok || !j || !j.url) throw new Error((j && j.error && j.error.message) || "HTTP " + r.status);
    await db("warmth_orders?code=eq." + o.code, { method: "PATCH", body: JSON.stringify({ pay_ref: j.id }) });
    return String(j.url);
  }
  const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  function sameStr(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
  async function stripeHook(req: Request) {
    const secret = get("STRIPE_WEBHOOK_SECRET");
    if (!secret) return json(req, 503, { error: "沒有設定 STRIPE_WEBHOOK_SECRET" });
    const raw = await req.text(), sig = req.headers.get("stripe-signature") || "";
    let t = 0; const v1: string[] = [];
    for (const kv of sig.split(",")) { const [k, v] = kv.split("="); if (k === "t") t = Number(v); else if (k === "v1" && v) v1.push(v.trim()); }
    if (!t || Math.abs(Date.now() / 1000 - t) > 300 || !v1.length) return json(req, 400, { error: "簽章不對" });
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(t + "." + raw)));
    if (!v1.some((v) => sameStr(v, mac))) return json(req, 400, { error: "簽章不對" });
    let ev: any; try { ev = JSON.parse(raw); } catch { return json(req, 400, { error: "格式不對" }); }
    if (ev.type !== "checkout.session.completed" && ev.type !== "checkout.session.async_payment_succeeded") return json(req, 200, { received: true });
    const ss = ev.data && ev.data.object || {};
    if (ss.payment_status !== "paid") return json(req, 200, { received: true, waiting: true });   // 非同步付款：等 async_payment_succeeded
    const code = String(ss.metadata && ss.metadata.code || ss.client_reference_id || "");
    const rows = await db("warmth_orders?code=eq." + encodeURIComponent(code) + "&select=amount_cny,status");
    const o = rows && rows[0];
    if (!o) { console.error("[llm] stripe: 找不到訂單", code); return json(req, 200, { received: true, missing: true }); }
    const cur = (get("STRIPE_CURRENCY") || "cny").toLowerCase(), rate = cur === "cny" ? 1 : Number(get("STRIPE_RATE")) || 1;
    if (String(ss.currency || "").toLowerCase() !== cur || Number(ss.amount_total) !== Math.round(Number(o.amount_cny) * rate * 100)) {
      console.error("[llm] stripe: 金額對不上", code, ss.amount_total, ss.currency);
      return json(req, 200, { received: true, mismatch: true });
    }
    const r = await fulfillOrder(code, "stripe " + String(ss.id || ""));
    return json(req, 200, { received: true, ...r, order: undefined });
  }

  // ---------- 管理員 ----------
  function admin(req: Request) {
    const t = get("WARMTH_ADMIN_TOKEN");
    return t.length >= 24 && req.headers.get("x-admin-token") === t;
  }
  async function resolveUser(b: any): Promise<string | null> {
    if (b.user && /^[0-9a-f-]{36}$/i.test(String(b.user))) return String(b.user);
    if (b.email) { const id = await rpc("warmth_user_by_email", { p_email: String(b.email) }); return id ? String(id) : null; }
    return null;
  }
  async function grant(uid: string, kind: string, sku: string, days?: number, ref?: string) {
    const now = Date.now();
    if (kind === "coins") {
      const p = PACK[sku]; if (!p) throw new Error("沒有這個充值方案");
      await rpc("warmth_coins_add", { p_user: uid, p_amount: p.coins, p_kind: "topup", p_ref: ref || null, p_note: "充值 ¥" + p.cny });
      return;
    }
    const rows = await db("warmth_members?user_id=eq." + uid + "&select=*");
    const m = rows && rows[0] || { user_id: uid, tier: "free" };
    if (kind === "pass") {
      if (!PLAN[sku] || !PLAN[sku].rank) throw new Error("沒有這個日卡");
      // 日卡還有效時再買：從原本到期的時間接下去（新的一組額度從那時開始）
      const from = m.pass_until && Date.parse(m.pass_until) > now && m.pass_tier === sku ? Date.parse(m.pass_until) : now;
      Object.assign(m, { pass_tier: sku, pass_from: new Date(from).toISOString(), pass_until: new Date(from + 24 * 3600_000).toISOString() });
    } else if (kind === "member") {
      const [pid, term] = sku.split(":"), p = PLAN[pid];
      if (!p) throw new Error("沒有這個等級");
      const d = days || TERMS[term] || 30;
      const cur = m.tier_until ? Date.parse(m.tier_until) : 0;
      // 同等級續費：接在到期日後面；升級：從現在開始
      const start = m.tier === pid && cur > now ? cur : now;
      Object.assign(m, { tier: pid, tier_until: pid === "free" ? null : new Date(start + d * 86400_000).toISOString() });
    } else if (kind === "item") {
      if (!ITEM[sku]) throw new Error("沒有這個商品");
      await db("warmth_entitlements", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ user_id: uid, sku, source: "order" }) });
      return;
    }
    m.updated_at = new Date().toISOString();
    await db("warmth_members", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify(m) });
  }

  return async function handler(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const path = new URL(req.url).pathname.replace(/^.*?\/llm(?=\/|$)/, "").replace(/\/+$/, "") || "/";
    const ready = !!(get("WARMTH_LLM_BASE") && get("WARMTH_LLM_KEY") && get("WARMTH_MODEL_BASIC"));
    try {
      if (req.method === "GET" && path === "/") return json(req, 200, { ok: true, ready, adv: !!get("WARMTH_MODEL_ADV"), v: VERSION });
      if (req.method === "GET" && path === "/plans") return json(req, 200, { plans: PLANS, cats: CATS, shop: SHOP, items: ITEMS, rate: RATE, packs: PACKS, online: stripeOn(), adv: !!get("WARMTH_MODEL_ADV") });
      if (req.method === "GET" && path === "/v1/models") return json(req, 200, { object: "list", data: [{ id: "warmth-basic", object: "model", owned_by: "warmth" }, ...(get("WARMTH_MODEL_ADV") ? [{ id: "warmth-advanced", object: "model", owned_by: "warmth" }] : [])] });

      if (req.method === "POST" && path === "/stripe-webhook") return await stripeHook(req);
      if (path.startsWith("/admin/")) {
        if (req.method !== "POST" || !admin(req)) return json(req, 403, { error: "沒有權限" });
        const b = await req.json().catch(() => ({}));
        if (path === "/admin/grant") {
          const uid = await resolveUser(b); if (!uid) return json(req, 404, { error: "找不到這個帳號" });
          if (b.coins) { const n = Math.floor(Number(b.coins)); if (!(n > 0)) return json(req, 400, { error: "虹幣數量不對" }); await rpc("warmth_coins_add", { p_user: uid, p_amount: n, p_kind: "grant", p_ref: null, p_note: b.note ? String(b.note).slice(0, 100) : "營運方贈送" }); return json(req, 200, { ok: true, user: uid, coins: await walletOf(uid) }); }
          if (b.pass) await grant(uid, "pass", String(b.pass));
          else if (b.item) await grant(uid, "item", String(b.item));
          else await grant(uid, "member", String(b.tier || "") + ":" + String(b.term || "month"), Number(b.days) || undefined);
          return json(req, 200, { ok: true, user: uid });
        }
        if (path === "/admin/fulfill") {
          const r = await fulfillOrder(String(b.code || ""), b.note ? String(b.note) : "manual");
          if (r.missing) return json(req, 404, { error: "找不到這筆訂單" });
          if (!r.ok) return r.already ? json(req, 200, { ok: true, already: true }) : json(req, 409, { error: "這筆訂單已經取消了，不能開通；請使用者重新下單，或用 /admin/grant 直接送" });
          return json(req, 200, { ok: true, order: r.order.code, title: r.order.title });
        }
        return json(req, 404, { error: "沒有這個管理功能" });
      }

      const who = await userOf(req);
      if (!who) return oaiErr(req, 401, "auth", "要先登入餘溫，才能用餘溫官方的對話服務");
      if (!sbUrl() || !service()) return oaiErr(req, 503, "not_ready", "後端缺少 Supabase 設定");
      if (req.method === "POST" && path === "/v1/chat/completions") return await chat(req, who);
      if (req.method === "GET" && path === "/quota") return await quota(req, who);
      if (req.method === "POST" && path === "/order") return await order(req, who);
      if (req.method === "GET" && path === "/orders") return await orders(req, who);
      if (req.method === "POST" && path === "/order/cancel") return await cancelOrder(req, who);
      if (req.method === "POST" && path === "/spend") return await spend(req, who);
      if (req.method === "GET" && path === "/wallet") return await wallet(req, who);
      return json(req, 404, { error: "沒有這個路徑" });
    } catch (e: any) {
      console.error("[llm] failed:", e && e.message);
      const db404 = e && e.http === 404;
      return oaiErr(req, 500, db404 ? "no_tables" : "server", db404 ? "資料表還沒建立：請先在 Supabase SQL Editor 執行 warmth_billing.sql" : "後端出錯了，這句沒有扣點");
    }
  };
}

const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
