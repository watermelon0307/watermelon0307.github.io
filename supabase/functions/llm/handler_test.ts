// llm 函式（新版對話額度、額外對話包、新人禮）的路由測試：不連網、不用真的 Supabase。
//   node supabase/functions/llm/handler_test.ts      （Node 22.6 以上，直接跑 TypeScript）
// 用假的 PostgREST／Auth／上游模型，檢查函式送給資料庫的參數與回給 App 的內容。SQL 本身沒有在這裡跑。
import assert from "node:assert/strict";
import { makeHandler, forumCheck, forumNeedsReview, marketCheck, marketScanApp } from "./index.ts";

type Call = { fn: string; args: any };
function setup(opts: { rpc?: Record<string, (a: any) => any>; tables?: Record<string, any[]>; reply?: string; env?: Record<string, string> } = {}) {
  const calls: Call[] = [];
  const env: Record<string, string> = {
    SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_ROLE_KEY: "svc", SUPABASE_ANON_KEY: "anon",
    WARMTH_LLM_BASE: "https://llm.test/v1", WARMTH_LLM_KEY: "k", WARMTH_MODEL_BASIC: "basic", WARMTH_ADMIN_TOKEN: "", ...(opts.env || {}),
  };
  const fx = (async (url: string, init: any = {}) => {
    const u = new URL(String(url));
    if (u.pathname === "/auth/v1/user") return new Response(JSON.stringify({ id: "11111111-2222-3333-4444-555555555555", email: "a@b.c" }));
    if (u.pathname.startsWith("/rest/v1/rpc/")) {
      const fn = u.pathname.slice("/rest/v1/rpc/".length), args = JSON.parse(init.body || "{}");
      calls.push({ fn, args });
      const h = opts.rpc && opts.rpc[fn];
      if (!h) return new Response("not found", { status: 404 });
      return new Response(JSON.stringify(h(args)));
    }
    if (u.pathname.startsWith("/rest/v1/")) {
      const t = u.pathname.slice("/rest/v1/".length);
      if (opts.tables && t in opts.tables) return new Response(JSON.stringify(opts.tables[t]));
      return new Response("[]");
    }
    if (u.host === "llm.test") {
      const content = opts.reply ?? "嗨";
      return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }), { headers: { "content-type": "application/json" } });
    }
    if (u.host === "api.elevenlabs.io") { calls.push({ fn: "eleven:" + u.pathname + u.search, args: { key: (init.headers || {})["xi-api-key"], body: init.body } }); return new Response(new Uint8Array([1, 2, 3, 4]), { headers: { "content-type": "audio/mpeg" } }); }
    return new Response("?", { status: 599 });
  }) as unknown as typeof fetch;
  const h = makeHandler({ get: (k: string) => env[k] }, fx);
  const call = (method: string, path: string, body?: unknown) => h(new Request("https://x.test/functions/v1/llm" + path, {
    method, headers: { authorization: "Bearer tok", "content-type": "application/json", origin: "https://watermelon0307.github.io" }, body: body === undefined ? undefined : JSON.stringify(body),
  }));
  const raw = (method: string, path: string, headers: Record<string, string>, body?: string) => h(new Request("https://x.test/functions/v1/llm" + path, { method, headers, body }));
  return { calls, call, raw };
}
const chatBody = (len: string, id: string) => ({ messages: [{ role: "user", content: "早安" }], warmth: { k: "chat", len, id } });

// /plans：新的表都在
{
  const { call } = setup();
  const j: any = await (await call("GET", "/plans")).json();
  assert.equal(j.qpacks.length, 7);
  assert.deepEqual(j.callRates, { voice: 350, video: 550 });
  assert.equal(j.welcome, 3500);
  const g = j.welcomeGift;
  assert.equal(g.title, "HELLO WARMTH · 新人見面禮");
  assert.deepEqual([g.amount, g.cny, g.chats, g.voiceSec, g.videoSec, g.badge, g.firstDay], [3500, 7, 0, 60, 60, "badge-hello", 53]);
  assert.deepEqual(j.lens.map((l: any) => l.rc), [45, 100, 150, 300, 600, 1200]);
  const lite = j.plans.find((p: any) => p.id === "lite");
  assert.equal(lite.limits.chat, 100);
  assert.equal(lite.day, 3.9);
  assert.equal(j.lens.at(-1).id, "novel");
}

// 聊天：劇情模式（上限 2000 字）先扣 5 次，寫了 250 字 → 結算 1 次（退 4）
{
  const { calls, call } = setup({
    rpc: {
      warmth_consume2: (a) => ({ ok: true, src: "day", used: 5, month: 5, pack: 0 }),
      warmth_settle: (a) => ({ ok: true, back: 5 - a.p_cost, cost: a.p_cost }),
    },
    reply: "好".repeat(250),
  });
  const r = await call("POST", "/v1/chat/completions", chatBody("story", "m1"));
  assert.equal(r.status, 200);
  const c = calls.find((x) => x.fn === "warmth_consume2")!;
  assert.equal(c.args.p_cost, 5);
  assert.equal(c.args.p_limit, 50);
  assert.equal(c.args.p_month_limit, 1500);
  assert.match(c.args.p_month_prefix, /^d:\d{4}-\d{2}-$/);
  assert.equal(c.args.p_pack, true);
  const s = calls.find((x) => x.fn === "warmth_settle")!;
  assert.equal(s.args.p_cost, 1);
  assert.equal(r.headers.get("x-warmth-cost"), "1");
  assert.equal(r.headers.get("x-warmth-used"), "1");
}

// 計費方式 coins：一對一聊天每句直接扣虹幣（照實際字數結算、退回多的），不動每日額度
{
  const { calls, call } = setup({
    env: { WARMTH_CHAT_BILLING: "coins" },
    rpc: {
      warmth_coins_spend: () => ({ ok: true, coins: 9000 }),
      warmth_coins_refund: (a) => ({ ok: true, coins: 9000 + a.p_amount }),
      warmth_consume2: () => ({ ok: true, src: "day", used: 1, month: 1, pack: 0 }),
    },
    reply: "好".repeat(40),
  });
  const r = await call("POST", "/v1/chat/completions", chatBody("daily", "c1"));
  assert.equal(r.status, 200);
  const sp = calls.find((x) => x.fn === "warmth_coins_spend")!;
  assert.equal(sp.args.p_kind, "chat");
  assert.equal(sp.args.p_ref, "chat:" + "11111111:c1");
  assert.equal(calls.filter((x) => x.fn === "warmth_consume2").length, 0);
  assert.ok(r.headers.get("x-warmth-rc"));
  await r.text();
}
// 計費方式 coins：虹幣不夠 → 直接回 402（新制不再有另外的免費次數），不碰舊的每日次數
{
  const { calls, call } = setup({
    env: { WARMTH_CHAT_BILLING: "coins" },
    rpc: { warmth_coins_spend: () => ({ ok: false, coins: 0 }) },
  });
  const r = await call("POST", "/v1/chat/completions", chatBody("daily", "c2"));
  assert.equal(r.status, 402);
  assert.equal(calls.filter((x) => x.fn === "warmth_consume2").length, 0);
  await r.text();
}

// 官方語音：登入的人不用自己的金鑰，後端代轉 ElevenLabs（只轉文字轉語音），每人每天有字數上限
{
  const { calls, call } = setup({ env: { WARMTH_ELEVEN_KEY: "k-eleven", WARMTH_VOICE_DAILY: "30" }, rpc: { warmth_coins_spend: () => ({ ok: true, coins: 9000 }) } });
  const st: any = await (await call("GET", "/")).json();
  assert.equal(st.voice, true);
  const r = await call("POST", "/el/v1/text-to-speech/G1BBVoPgcaqt7sv34ZBL?output_format=mp3_44100_128", { text: "你今天又點了燕麥拿鐵。", model_id: "eleven_v3" });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "audio/mpeg");
  assert.equal((await r.arrayBuffer()).byteLength, 4);
  const e = calls.find((x) => x.fn.startsWith("eleven:"))!;
  assert.equal(e.fn, "eleven:/v1/text-to-speech/G1BBVoPgcaqt7sv34ZBL?output_format=mp3_44100_128");
  assert.equal(e.args.key, "k-eleven");                                   // 金鑰只在後端接上，不是 App 帶來的
  assert.equal((await call("POST", "/el/v1/voices/add", { text: "x" })).status, 404);   // 只提供文字轉語音，不給複製聲音
  const r2 = await call("POST", "/el/v1/text-to-speech/G1BBVoPgcaqt7sv34ZBL/with-timestamps", { text: "這一句字數很多，會超過今天的上限，所以要被擋下來。" });
  assert.equal(r2.status, 402);                                           // 11 + 24 > 30
  assert.equal(calls.filter((x) => x.fn.startsWith("eleven:")).length, 1);
  assert.equal(calls.find((x) => x.fn === "warmth_coins_spend")!.args.p_amount, 250);   // 一句 250 虹幣
}
{
  const { calls, call } = setup({ env: { WARMTH_ELEVEN_KEY: "k-eleven" }, rpc: { warmth_coins_spend: () => ({ ok: false, coins: 10 }) } });   // 虹幣不夠
  const r = await call("POST", "/el/v1/text-to-speech/G1BBVoPgcaqt7sv34ZBL", { text: "哈囉" });
  assert.equal(r.status, 402);
  assert.equal(calls.filter((x) => x.fn.startsWith("eleven:")).length, 0);
}
{
  const { call } = setup();
  assert.equal(((await (await call("GET", "/")).json()) as any).voice, false);
  assert.equal((await call("POST", "/el/v1/text-to-speech/G1BBVoPgcaqt7sv34ZBL", { text: "嗨" })).status, 503);
}

// 通話不能用額外對話包
{
  const { calls, call } = setup({ rpc: { warmth_consume2: () => ({ ok: true, src: "day", used: 1, month: 1, pack: 0 }) } });
  await call("POST", "/v1/chat/completions", { messages: [{ role: "user", content: "喂" }], warmth: { k: "call", id: "c1" } });
  assert.equal(calls.find((x) => x.fn === "warmth_consume2")!.args.p_pack, false);
}

// 額度用完（每日、對話包都沒有）→ 402，訊息提到額外對話包
{
  const { call } = setup({ rpc: { warmth_consume2: () => ({ ok: false, used: 50, month: 50, pack: 0 }) } });
  const r = await call("POST", "/v1/chat/completions", chatBody("daily", "m2"));
  assert.equal(r.status, 402);
  const j: any = await r.json();
  assert.match(j.error.message, /額外對話包/);
  assert.equal(j.warmth.pack, 0);
}

// 還沒執行 20261213：退回舊的 warmth_consume，不結算
{
  const { calls, call } = setup({ rpc: { warmth_consume: () => ({ ok: true, used: 3 }) } });
  const r = await call("POST", "/v1/chat/completions", chatBody("detailed", "m3"));
  assert.equal(r.status, 200);
  assert.ok(calls.some((x) => x.fn === "warmth_consume"));
  assert.ok(!calls.some((x) => x.fn === "warmth_settle"));
}

// 買額外對話包
{
  const { calls, call } = setup({ rpc: { warmth_qpack_buy: (a) => ({ ok: true, coins: 7000, paid: 5000, pack: a.p_n }) } });
  const r = await call("POST", "/qpack/buy", { sku: "q100", ref: "abc" });
  assert.equal(r.status, 200);
  const a = calls.find((x) => x.fn === "warmth_qpack_buy")!.args;
  assert.equal(a.p_n, 100); assert.equal(a.p_rc, 3000); assert.equal(a.p_ref, "qp:abc");
  const j: any = await r.json();
  assert.equal(j.pack, 100);
}
{
  const { call } = setup({ rpc: { warmth_qpack_buy: () => ({ ok: false, coins: 20000, paid: 0, need: 1500 }) } });
  const r = await call("POST", "/qpack/buy", { sku: "q50", ref: "x" });
  assert.equal(r.status, 402);
  assert.match(((await r.json()) as any).error, /贈送虹幣不能買/);
  const r2 = await call("POST", "/qpack/buy", { sku: "nope" });
  assert.equal(r2.status, 400);
}

// 新人見面禮：送 3,500 贈送虹幣、語音／視訊各 60 秒、紀念徽章
{
  const { calls, call } = setup({
    rpc: { warmth_welcome2: () => ({ ok: true, coins: 3500, pack: 0, badge: "badge-hello" }), warmth_claim_guard: () => ({ ok: true }) },
    tables: { warmth_wallets: [{ coins: 3500, bonus: 3500 }] },
  });
  const r = await call("POST", "/welcome", {});
  assert.equal(r.status, 200);
  const a = calls.find((x) => x.fn === "warmth_welcome2")!.args;
  assert.deepEqual([a.p_amount, a.p_chats, a.p_voice_sec, a.p_video_sec, a.p_badge], [3500, 0, 60, 60, "badge-hello"]);
  const j: any = await r.json();
  assert.equal(j.chats, 0); assert.equal(j.pack, 0);
}
// 新人禮：還沒執行遷移 → 503，不會只送一半
{
  const { call } = setup({ rpc: { warmth_claim_guard: () => ({ ok: true }) } });
  const r = await call("POST", "/welcome", {});
  assert.equal(r.status, 503);
}

// 用量查詢
{
  const { call } = setup({
    rpc: { warmth_usage_month: () => ({ chat: 420 }) },
    tables: { warmth_qpacks: [{ balance: 30 }], warmth_usage: [{ cat: "chat", used: 12 }], warmth_charges: [{ cat: "chat", cost: 2, at: "2026-12-05T01:00:00Z", src: "day" }], warmth_call_free: [{ voice_sec: 60, video_sec: 60 }] },
  });
  const j: any = await (await call("GET", "/usage")).json();
  assert.equal(j.today.used, 12); assert.equal(j.today.limit, 50);
  assert.equal(j.month.used, 420); assert.equal(j.month.limit, 1500);
  assert.equal(j.pack, 30); assert.equal(j.recent.length, 1);
  assert.deepEqual(j.callFree, { voiceSec: 60, videoSec: 60 });
}

// 訪問人數：/hit 不用登入，只收格式對的訪客代號與自己網頁／App 的來源；後台 /admin/visits 要管理員代碼
{
  const { calls, raw } = setup({ rpc: { warmth_visit_hit: () => null } });
  const beacon = (origin: string, body: unknown) => raw("POST", "/hit", { "content-type": "text/plain;charset=UTF-8", ...(origin ? { origin } : {}) }, typeof body === "string" ? body : JSON.stringify(body));
  const ok = { v: "abcdefghijklmnop1234", p: "index", pf: "web", r: "google.com", l: "zh-TW", extra: "x".repeat(50) };
  assert.equal((await beacon("https://watermelon0307.github.io", ok)).status, 204);
  assert.equal((await beacon("capacitor://localhost", { ...ok, pf: "ios" })).status, 204);
  assert.equal((await beacon("https://localhost", { ...ok, pf: "android" })).status, 204);
  await beacon("https://evil.example", ok);                         // 別人的網站：不記
  await beacon("", ok);                                             // 沒有來源：不記
  await beacon("https://watermelon0307.github.io", { ...ok, v: "Bad ID!" });
  await beacon("https://watermelon0307.github.io", "{not json");
  const got = calls.filter((c) => c.fn === "warmth_visit_hit");
  assert.equal(got.length, 3);
  assert.deepEqual(got[0].args, { p_vid: "abcdefghijklmnop1234", p_page: "index", p_platform: "web", p_ref: "google.com", p_lang: "zh-TW" });
  assert.equal(got[1].args.p_platform, "ios");
  // 同一個代號一分鐘最多 30 次
  for (let i = 0; i < 40; i++) await beacon("https://watermelon0307.github.io", ok);
  assert.equal(calls.filter((c) => c.fn === "warmth_visit_hit").length, 30);
}
{
  const T = "t".repeat(32);
  const { calls, raw } = setup({ env: { WARMTH_ADMIN_TOKEN: T }, rpc: { warmth_admin_visits: (a) => ({ days: a.p_days, uv_today: 3 }) } });
  assert.equal((await raw("GET", "/admin/visits", { "x-admin-token": "nope" })).status, 403);
  const j: any = await (await raw("GET", "/admin/visits?days=7", { "x-admin-token": T })).json();
  assert.deepEqual(j, { days: 7, uv_today: 3 });
  assert.deepEqual(calls.at(-1), { fn: "warmth_admin_visits", args: { p_days: 7 } });
}

// 聊天監控：/chat/sync 要登入、整理格式；看對話要管理金鑰＋營運的名字（寫進存取紀錄）；後台看不到金鑰以外的人
{
  const T = "t".repeat(32);
  const { calls, call, raw } = setup({ env: { WARMTH_ADMIN_TOKEN: T }, rpc: {
    warmth_chat_ingest: (a) => ({ ok: true, n: a.p_items.length }),
    warmth_admin_chat_list: (a) => [{ id: 1, user_code: "U-1234ABCD", n: 3 }],
    warmth_admin_chat_view: (a) => ({ conv: { id: a.p_id }, messages: [], logged: 9 }),
    warmth_gifts_for: () => [{ id: 5, coins: 500 }],
    warmth_gift_claim: (a) => a.p_gift === 5 ? { ok: true } : (() => { throw new Error("x"); })(),
    warmth_admin_gift_create: (a) => ({ ok: true, id: 1 }),
  } });
  const r = await call("POST", "/chat/sync", { items: [{ conv: "c_1", msg: "m_1", sender: "user", text: "早安", at: 1765000000000, extra: "x" }, { conv: "", msg: "m_2" }, "bad"] });
  assert.equal(r.status, 200);
  const ing = calls.find((c) => c.fn === "warmth_chat_ingest")!;
  assert.equal(ing.args.p_user, "11111111-2222-3333-4444-555555555555");
  assert.equal(ing.args.p_items.length, 1);
  assert.equal(ing.args.p_items[0].at, new Date(1765000000000).toISOString());
  assert.equal(ing.args.p_items[0].extra, undefined);
  // 沒登入不能送
  assert.equal((await raw("POST", "/chat/sync", { "content-type": "application/json" }, "{}")).status, 401);
  // 後台：沒有金鑰 403；名字要不要填由資料庫的存取紀錄開關決定（邊緣不擋），有名字就照原樣傳進去
  assert.equal((await raw("GET", "/admin/chats", {})).status, 403);
  assert.equal((await raw("GET", "/admin/chat?id=1", { "x-admin-token": T })).status, 200);
  const v = await raw("GET", "/admin/chat?id=1&after=4", { "x-admin-token": T, "x-admin-name": encodeURIComponent("小美") });
  assert.equal(v.status, 200);
  assert.deepEqual(calls.at(-1), { fn: "warmth_admin_chat_view", args: { p_id: 1, p_who: "小美", p_after: 4 } });
  const l: any = await (await raw("GET", "/admin/chats?filter=flagged&q=想死", { "x-admin-token": T, "x-admin-name": encodeURIComponent("小美") })).json();
  assert.equal(l.list[0].user_code, "U-1234ABCD");
  assert.deepEqual(calls.at(-1)!.args, { p_filter: "flagged", p_q: "想死", p_limit: 60, p_who: "小美" });
  // 贈送：使用者讀、收下；營運送出時贈品格式整理過
  const g: any = await (await call("GET", "/gifts")).json();
  assert.equal(g.list[0].id, 5);
  assert.equal((await call("POST", "/gifts/claim", { id: 5 })).status, 200);
  assert.equal((await raw("POST", "/admin/gifts", { "x-admin-token": T, "content-type": "application/json" }, JSON.stringify({ target: "all", tier: "nope", days: 3 }))).status, 400);
  await raw("POST", "/admin/gifts", { "x-admin-token": T, "content-type": "application/json", "x-admin-name": encodeURIComponent("小美") }, JSON.stringify({ target: "filter", filter: { tier: "paid", active_days: "7", junk: 1 }, coins: 300, message: " 謝謝 ", valid_days: 3 }));
  assert.deepEqual(calls.at(-1), { fn: "warmth_admin_gift_create", args: { p_by: "小美", p_target: "filter", p_code: "", p_filter: { tier: "paid", active_days: 7 }, p_coins: 300, p_tier: null, p_days: null, p_pass: null, p_message: "謝謝", p_valid_days: 3 } });
}
{
  // 資料表還沒建：說要先套遷移
  const T = "t".repeat(32);
  const { raw } = setup({ env: { WARMTH_ADMIN_TOKEN: T } });
  const r = await raw("GET", "/admin/gifts", { "x-admin-token": T });
  assert.equal(r.status, 503);
  assert.match((await r.json() as any).error, /20261226_warmth_ops_monitor_gifts/);
}

// ANGEL TALK 玩家論壇：讀不用登入；寫要登入、先擋明顯違規的內容；資料庫的錯誤代碼（FORUM_XXX）照樣講給畫面聽
{
  assert.equal(forumCheck("今天好冷，大家記得穿外套"), null);
  assert.equal(forumCheck("這篇是 R18 的"), "sexual");
  assert.equal(forumCheck("I like porn"), "sexual");
  assert.equal(forumCheck("Sussex 的海邊"), null);                  // 英文字要整個字才算
  assert.equal(forumCheck("高中生的裸照"), "minor");
  assert.equal(forumCheck("蘿莉控"), "minor");
  assert.equal(forumCheck("高中生的個性很好"), null);
  assert.equal(forumCheck("你怎麼不去死"), "hate");
  assert.equal(forumNeedsReview("看這裡 https://x.y"), true);
  assert.equal(forumNeedsReview("加我微信"), true);
  assert.equal(forumNeedsReview("電話 0912345678"), true);
  assert.equal(forumNeedsReview("我養了 3 隻貓"), false);
}
{
  const T = "t".repeat(32);
  const posted: any[] = [];
  const { calls, call, raw } = setup({ env: { WARMTH_ADMIN_TOKEN: T }, rpc: {
    warmth_forum_list: (a) => [{ id: 1, title: "嗨", mine: a.p_user === "11111111-2222-3333-4444-555555555555" }],
    warmth_forum_get: (a) => a.p_id === 1 ? { post: { id: 1 }, comments: [] } : null,
    warmth_forum_post: (a) => { posted.push(a); return { id: 9, status: a.p_image ? "pending" : "visible" }; },
    warmth_forum_comment: () => { throw new Error('db 400 {"code":"P0001","message":"FORUM_RATE: 留言太快了，等幾秒再送"}'); },
    warmth_forum_like: (a) => ({ liked: a.p_on, likes: 3 }),
    warmth_forum_report: () => ({ ok: true }),
    warmth_forum_delete: () => ({ ok: true }),
    warmth_forum_inbox: () => ({ list: [], stats: { posts: 1 } }),
    warmth_admin_forum_list: (a) => [{ type: "post", id: 1, status: a.p_status }],
    warmth_admin_forum_counts: () => ({ reported: 2, hidden: 1, pending: 0 }),
    warmth_admin_forum_review: (a) => ({ ok: true, ...a }),
  } });
  const anon = (m: string, p: string, body?: unknown) => raw(m, p, { "content-type": "application/json", origin: "https://watermelon0307.github.io" }, body === undefined ? undefined : JSON.stringify(body));
  // 沒登入：讀得到清單與一篇，不能寫
  const l = await anon("GET", "/forum/list?board=chars&sort=hot&q=%25雨_天&limit=999");
  assert.equal(l.status, 200);
  const lj: any = await l.json();
  assert.equal(lj.signedIn, false);
  assert.deepEqual(calls.at(-1), { fn: "warmth_forum_list", args: { p_user: null, p_board: "chars", p_kind: "", p_sort: "hot", p_q: "雨天", p_mine: false, p_offset: 0, p_limit: 50 } });
  assert.equal(l.headers.get("access-control-allow-origin"), "https://watermelon0307.github.io");
  assert.equal((await anon("GET", "/forum/list?board=nope")).status, 200);
  assert.equal(calls.at(-1)!.args.p_board, "");
  assert.equal((await anon("GET", "/forum/list?mine=1")).status, 401);
  assert.equal((await anon("GET", "/forum/post?id=1")).status, 200);
  assert.equal((await anon("GET", "/forum/post?id=2")).status, 404);   // 不在了（刪掉、隱藏或審核中）
  const nw = await anon("POST", "/forum/post", { board: "daily", title: "x" });
  assert.equal(nw.status, 401);
  assert.equal(((await nw.json()) as any).code, "FORUM_AUTH");
  // 有登入：清單帶帳號
  const l2: any = await (await call("GET", "/forum/list?mine=1")).json();
  assert.equal(l2.list[0].mine, true);
  assert.equal(calls.at(-1)!.args.p_mine, true);
  // 發文：版塊、空白、角色名字、違規字詞先擋；角色發文與匿名照實傳
  assert.equal((await call("POST", "/forum/post", { board: "nope", title: "x" })).status, 400);
  assert.equal((await call("POST", "/forum/post", { board: "daily", title: "  ", body: "" })).status, 400);
  assert.equal((await call("POST", "/forum/post", { board: "chars", title: "x", kind: "character", char_name: " " })).status, 400);
  const bad = await call("POST", "/forum/post", { board: "daily", title: "約炮嗎" });
  assert.equal(bad.status, 400);
  assert.equal(((await bad.json()) as any).why, "sexual");
  assert.equal((await call("POST", "/forum/post", { board: "create", title: "畫", image: "https://evil/x.png" })).status, 400);
  assert.equal(posted.length, 0);
  const ok = await call("POST", "/forum/post", { board: "chars", title: " 雨天的工地 ", body: "模型又改了", kind: "character", char_name: "沈硯", anon: true, author_name: "星野", extra: 1 });
  assert.equal(ok.status, 200);
  assert.deepEqual(posted[0], { p_user: "11111111-2222-3333-4444-555555555555", p_author_name: "", p_anon: true, p_kind: "character", p_char_name: "沈硯", p_board: "chars", p_title: "雨天的工地", p_body: "模型又改了", p_image: null, p_thumb: null });
  const img: any = await (await call("POST", "/forum/post", { board: "create", title: "畫", image: "data:image/webp;base64,AAAA", thumb: "data:image/webp;base64,AA==" })).json();
  assert.equal(img.status, "pending");
  // 留言：連結先擋；資料庫說太快 → 429 加上原話
  assert.equal((await call("POST", "/forum/comment", { post: 1, body: "加我微信 abc" })).status, 400);
  const rc = await call("POST", "/forum/comment", { post: 1, body: "你也是" });
  assert.equal(rc.status, 429);
  assert.deepEqual(await rc.json(), { error: "留言太快了，等幾秒再送", code: "FORUM_RATE" });
  // 按讚、檢舉、刪除、訊息
  assert.equal(((await (await call("POST", "/forum/like", { post: 1, on: true })).json()) as any).likes, 3);
  assert.equal((await call("POST", "/forum/report", { post: 1, kind: "nope" })).status, 400);
  assert.equal((await call("POST", "/forum/report", { post: 1, comment: 4, kind: "harass", reason: "罵人" })).status, 200);
  assert.deepEqual(calls.at(-1), { fn: "warmth_forum_report", args: { p_user: "11111111-2222-3333-4444-555555555555", p_post: 1, p_comment: 4, p_kind: "harass", p_reason: "罵人" } });
  assert.equal((await call("POST", "/forum/delete", { comment: 4 })).status, 200);
  assert.deepEqual(calls.at(-1)!.args, { p_user: "11111111-2222-3333-4444-555555555555", p_post: null, p_comment: 4 });
  assert.equal((await call("GET", "/forum/inbox")).status, 200);
  // 營運：要管理員代碼；清單、數量、處理
  assert.equal((await raw("GET", "/admin/forum?status=reported", {})).status, 403);
  const al: any = await (await raw("GET", "/admin/forum?status=reported", { "x-admin-token": T })).json();
  assert.equal(al.list[0].status, "reported");
  assert.equal(((await (await raw("GET", "/admin/forum/counts", { "x-admin-token": T })).json()) as any).reported, 2);
  const adm = (body: unknown) => raw("POST", "/admin/forum/review", { "x-admin-token": T, "content-type": "application/json" }, JSON.stringify(body));
  assert.equal((await adm({ type: "post", id: 1, action: "nuke" })).status, 400);
  assert.equal((await adm({ type: "post", id: 1, action: "hide", reason: "洗版" })).status, 200);
  assert.deepEqual(calls.at(-1), { fn: "warmth_admin_forum_review", args: { p_type: "post", p_id: 1, p_action: "hide", p_reason: "洗版" } });
}
{
  // 還沒套遷移：說要先套 20261229
  const { call } = setup();
  const r = await call("GET", "/forum/list");
  assert.equal(r.status, 503);
  assert.match(((await r.json()) as any).error, /20261229_warmth_forum/);
}

// 應用市場：白名單、App 安全檢查、讀不用登入、寫要登入、營運審核
{
  // 白名單：只收認得的欄位，型別與範圍不對就退回
  const th = { schema: "warmth.theme", schemaVersion: 1, name: "夜藍", tokens: { tpl: "star-glass", bg: "#0b1026", accent: "#6FB4FF", icon: { style: "glass" } }, tone: "night", wallpaper: { type: "gradient", colors: ["#0B1026", "#2A3A7A"], angle: 160 } };
  const ok = marketCheck("theme", th);
  assert.equal(ok.ok, true);
  assert.equal((ok as any).content.tokens.bg, "#0B1026");                 // 色碼統一大寫
  assert.equal((marketCheck("theme", { ...th, evil: 1 }) as any).code, "MARKET_FIELD");
  assert.equal((marketCheck("theme", { ...th, tokens: { tpl: "star-glass", onload: "x" } }) as any).code, "MARKET_FIELD");
  assert.equal((marketCheck("theme", { ...th, tokens: { bg: "red; background:url(//x)" } }) as any).code, "MARKET_VALUE");
  assert.equal((marketCheck("theme", { ...th, tone: "rainbow" }) as any).code, "MARKET_VALUE");
  assert.equal((marketCheck("theme", JSON.parse('{"schema":"warmth.theme","tokens":{},"__proto__":{"x":1}}')) as any).ok, false);
  assert.equal((marketCheck("theme", { schema: "warmth.theme" }) as any).code, "MARKET_SHAPE");   // 少了 tokens
  const sb = { schema: "warmth.statusbar", schemaVersion: 1, name: "小熊", style: { layout: "split", time: "24", battery: "heart", text: "今天也要好好的", emoji: "🐻", size: 1, color: "#FFFFFF" } };
  assert.equal(marketCheck("statusbar", sb).ok, true);
  assert.equal((marketCheck("statusbar", { ...sb, style: { ...sb.style, size: 9 } }) as any).code, "MARKET_VALUE");
  assert.equal((marketCheck("statusbar", { ...sb, style: { ...sb.style, text: "<img src=x>" } }) as any).code, "MARKET_VALUE");
  assert.equal((marketCheck("statusbar", { ...sb, style: { ...sb.style, css: "x" } }) as any).code, "MARKET_FIELD");
  assert.equal((marketCheck("wallpaper", { schema: "warmth.wallpaper", type: "image", image: "https://evil/x.png" }) as any).code, "MARKET_VALUE");
  assert.equal((marketCheck("wallpaper", { schema: "warmth.wallpaper", type: "image" }) as any).code, "MARKET_SHAPE");
  assert.equal(marketCheck("wallpaper", { schema: "warmth.wallpaper", type: "image", image: "data:image/webp;base64,AAAA", dim: 10 }).ok, true);
  assert.equal(marketCheck("icons", { schema: "warmth.icons", style: "clay", shape: "heart", color: "" }).ok, true);
  assert.equal((marketCheck("icons", { schema: "warmth.icons", style: "nope" }) as any).code, "MARKET_VALUE");
  assert.equal(marketCheck("bubble", { schema: "warmth.bubble", theme: "sakura", style: "warmth" }).ok, true);
  assert.equal((marketCheck("nope", {}) as any).code, "MARKET_KIND");
  // App：外部腳本、外部網址、連網一律擋；沙盒裡本來就不能用的 eval 只提醒
  const app = (html: string) => ({ schema: "warmth.app", schemaVersion: 1, name: "喝水", icon: { emoji: "💧", color: "#4F9BFF", png: "" }, version: "1", html });
  assert.equal(marketCheck("app", app("<!DOCTYPE html><h1>hi</h1><script>localStorage.setItem('a','1')</script>")).ok, true);
  for (const bad of ['<script src="https://cdn.x/a.js"></script>', "<script src=//x/a.js></script>", '<img src="https://x/a.png">', "<style>@import url(x.css)</style>",
    "<div style=\"background:url('//x/a.png')\"></div>", "<script>fetch('/x')</script>", "<script>new WebSocket('wss://x')</script>", "<iframe></iframe>", '<meta http-equiv="refresh" content="0;url=https://x">',
    "<script>import('https://x/m.js')</script>", '<a href="https://evil.test">點我</a>']) {
    const r = marketCheck("app", app("<h1>x</h1>" + bad));
    assert.equal((r as any).code, "MARKET_UNSAFE", bad);
  }
  assert.deepEqual(marketScanApp("<script>eval('1')</script>").warns.length, 1);
  assert.equal((marketCheck("app", { ...app("<h1>x</h1>"), icon: { emoji: "x", color: "#000000", png: "data:image/jpeg;base64,AA" } }) as any).code, "MARKET_VALUE");   // 圖示只收 PNG
}
{
  const T = "t".repeat(32);
  const up: any[] = [];
  const { calls, call, raw } = setup({ env: { WARMTH_ADMIN_TOKEN: T }, rpc: {
    warmth_market_list: (a) => [{ id: 1, kind: "theme", title: "夜藍", mine: a.p_user === "11111111-2222-3333-4444-555555555555" }],
    warmth_market_get: (a) => a.p_id === 1 ? { id: 1, kind: "theme", content: { schema: "warmth.theme" } } : null,
    warmth_market_upload: (a) => { up.push(a); return { id: 7, status: "pending", size: 100 }; },
    warmth_market_download: (a) => ({ ok: true, downloads: a.p_key ? 5 : 4 }),
    warmth_market_like: (a) => ({ liked: a.p_on, likes: 2 }),
    warmth_market_report: () => { throw new Error('db 400 {"code":"P0001","message":"MARKET_DUP: 你已經檢舉過了，營運會盡快處理"}'); },
    warmth_market_delete: () => ({ ok: true }),
    warmth_admin_market_list: (a) => [{ id: 1, status: a.p_status }],
    warmth_admin_market_counts: () => ({ pending: 3, reported: 1 }),
    warmth_admin_market_get: (a) => a.p_id === 1 ? { id: 1, content: {} } : null,
    warmth_admin_market_review: (a) => ({ ok: true, ...a }),
  } });
  const anon = (m: string, p: string, body?: unknown) => raw(m, p, { "content-type": "application/json", origin: "https://watermelon0307.github.io" }, body === undefined ? undefined : JSON.stringify(body));
  // 沒登入：讀清單、一件、下載（裝置代號換成雜湊）
  const l = await anon("GET", "/market/list?kind=theme&sort=hot&q=%25夜_藍&limit=999");
  assert.equal(l.status, 200);
  assert.equal(((await l.json()) as any).signedIn, false);
  assert.deepEqual(calls.at(-1), { fn: "warmth_market_list", args: { p_user: null, p_kind: "theme", p_sort: "hot", p_q: "夜藍", p_mine: false, p_offset: 0, p_limit: 50 } });
  assert.equal((await anon("GET", "/market/list?kind=evil")).status, 200);
  assert.equal(calls.at(-1)!.args.p_kind, "");
  assert.equal((await anon("GET", "/market/list?mine=1")).status, 401);
  assert.equal((await anon("GET", "/market/item?id=1")).status, 200);
  assert.equal((await anon("GET", "/market/item?id=2")).status, 404);
  assert.equal((await anon("POST", "/market/download", { id: 1, d: "abcdefghijklmnop12" })).status, 200);
  assert.match(calls.at(-1)!.args.p_key, /^[0-9a-f]{32}$/);
  await anon("POST", "/market/download", { id: 1, d: "x" });                              // 不像裝置代號：照樣回，不算數
  assert.equal(calls.at(-1)!.args.p_key, "");
  const nw = await anon("POST", "/market/upload", { kind: "theme", title: "x" });
  assert.equal(nw.status, 401);
  assert.equal(((await nw.json()) as any).code, "MARKET_AUTH");
  // 登入：上傳走白名單；違規字詞、未知欄位、不安全的 App 都不會送到資料庫
  const sbc = { schema: "warmth.statusbar", schemaVersion: 1, name: "小熊", style: { layout: "split", time: "24", battery: "heart" } };
  assert.equal((await call("POST", "/market/upload", { kind: "nope", title: "x", content: sbc })).status, 400);
  assert.equal((await call("POST", "/market/upload", { kind: "statusbar", title: " ", content: sbc })).status, 400);
  assert.equal((await call("POST", "/market/upload", { kind: "statusbar", title: "x", content: { ...sbc, hack: 1 } })).status, 400);
  const fl = await call("POST", "/market/upload", { kind: "statusbar", title: "約炮", content: sbc });
  assert.equal(((await fl.json()) as any).code, "MARKET_TEXT");
  const un = await call("POST", "/market/upload", { kind: "app", title: "x", content: { schema: "warmth.app", html: '<script src="https://x/a.js"></script>' } });
  assert.equal(((await un.json()) as any).code, "MARKET_UNSAFE");
  assert.equal((await call("POST", "/market/upload", { kind: "statusbar", title: "x", content: sbc, preview: "https://x/a.png" })).status, 400);
  assert.equal(up.length, 0);
  const okr = await call("POST", "/market/upload", { kind: "statusbar", title: " 小熊狀態欄 ", desc: "可愛", tags: ["#可愛", "小熊", 3, "a,b", "x", "y", "z"], version: "1.2", content: sbc, author_name: "星野", extra: 1 });
  assert.equal(okr.status, 200);
  assert.deepEqual(up[0], { p_user: "11111111-2222-3333-4444-555555555555", p_author_name: "星野", p_kind: "statusbar", p_title: "小熊狀態欄", p_descr: "可愛", p_tags: ["可愛", "小熊", "a b", "x", "y"], p_version: "1.2", p_content: sbc, p_preview: null });
  // 按讚、檢舉（資料庫說重複 → 409）、刪除、我的上傳
  assert.equal(((await (await call("POST", "/market/like", { id: 1, on: true })).json()) as any).likes, 2);
  assert.equal((await call("POST", "/market/report", { id: 1, kind: "nope" })).status, 400);
  const rp = await call("POST", "/market/report", { id: 1, kind: "malware", reason: "偷資料" });
  assert.equal(rp.status, 409);
  assert.deepEqual(await rp.json(), { error: "你已經檢舉過了，營運會盡快處理", code: "MARKET_DUP" });
  assert.equal((await call("POST", "/market/delete", {})).status, 400);
  assert.equal((await call("POST", "/market/delete", { id: 3 })).status, 200);
  assert.deepEqual(calls.at(-1), { fn: "warmth_market_delete", args: { p_user: "11111111-2222-3333-4444-555555555555", p_id: 3 } });
  const mine: any = await (await call("GET", "/market/list?mine=1")).json();
  assert.equal(mine.list[0].mine, true);
  // 營運：要管理員代碼；退回、下架要寫原因
  assert.equal((await raw("GET", "/admin/market?status=pending", {})).status, 403);
  const al: any = await (await raw("GET", "/admin/market?status=pending", { "x-admin-token": T })).json();
  assert.equal(al.list[0].status, "pending");
  assert.equal(((await (await raw("GET", "/admin/market/counts", { "x-admin-token": T })).json()) as any).pending, 3);
  assert.equal((await raw("GET", "/admin/market/item?id=9", { "x-admin-token": T })).status, 404);
  const adm = (body: unknown) => raw("POST", "/admin/market/review", { "x-admin-token": T, "content-type": "application/json" }, JSON.stringify(body));
  assert.equal((await adm({ id: 1, action: "nuke" })).status, 400);
  assert.equal((await adm({ id: 1, action: "reject", reason: " " })).status, 400);
  assert.equal((await adm({ id: 1, action: "approve" })).status, 200);
  assert.deepEqual(calls.at(-1), { fn: "warmth_admin_market_review", args: { p_id: 1, p_action: "approve", p_reason: "" } });
}
{
  // 還沒套遷移：說要先套 20261230
  const { call } = setup();
  const r = await call("GET", "/market/list");
  assert.equal(r.status, 503);
  assert.match(((await r.json()) as any).error, /20261230_warmth_market/);
}

console.log("handler_test ok");
