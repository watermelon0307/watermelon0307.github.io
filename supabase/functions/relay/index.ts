// 餘溫 WARMTH OS · 自訂中轉站的轉送（Supabase Edge Function「relay」）
//
// 為什麼需要這支：
// 使用者在「設定 → 中轉站」填自己的 OpenAI／Claude 相容網址時，瀏覽器是直接打過去的。
// 但大部分中轉站不開跨網域（CORS）——例如只允許它自家的網站——瀏覽器就會在真的送出前被擋下來，
// Safari 只會丟一句「Load failed」，看起來像網址或金鑰錯了，其實兩個都沒錯。
// 這支函式替瀏覽器把那一下打出去：伺服器對伺服器沒有 CORS 這回事。
//
// 它只做轉送，不看內容、不存金鑰、不記錄請求內容。串流（SSE）原樣流過去，打字機效果照舊。
//
// 請求
//   方法     和要轉送的方法一樣（GET 或 POST）
//   X-Relay-To   目標完整網址（必須 https，不能指向內網）
//   X-Relay-Key  要放進上游 Authorization 的字串（例如 "Bearer sk-…"）；不會被記錄
//   X-Relay-H    選填：其他要帶過去的標頭，JSON 物件（只允許安全的幾個）
//   body         原樣轉送
//   回應：上游的狀態碼、content-type 與內容（串流照串流）
//
// GET（不帶 X-Relay-To）回 { ok: true, v, login: true, dns }，前端與部署後確認用來看有沒有部署好。
//   dns：on＝會解析 DNS 擋內網；off／error／timeout＝這個執行環境查不到 DNS，只擋網址本身。
//
// 只給登入的人用（審計 H2）：
//   Authorization 要帶使用者登入後的 JWT，函式自己向 Supabase Auth 驗證（不靠閘道的 Verify JWT；CI 用 --no-verify-jwt 部署）。
//   網站的公開金鑰、偽造或過期的 JWT 一律回 401（code: login）。次數上限用驗過的使用者 id 算。
//   函式自己擋下的請求都帶 X-Warmth-Relay-Error 標頭（值＝code），前端用它分辨「relay 擋的」還是「中轉站回的」。
//
// Secrets（都是選填）
//   RELAY_ORIGINS  允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io；App 與 localhost 一律允許（_shared/origins.ts）
//   RELAY_PER_MIN  每個使用者每分鐘最多幾次（預設 120）
//   RELAY_PER_DAY  每個使用者每天最多幾次（預設 3000；0＝不限）。記在資料庫（20261237_warmth_fn_quota.sql）
//   RELAY_HOSTS    只允許轉送到這些網域（逗號分隔）。沒設＝任何公開網域都可以（內網、本機一律擋，也會解析 DNS 再擋一次）
//
// 部署：GitHub → Actions →「後端部署（Supabase）」

import { originOk, siteList } from "../_shared/origins.ts";
import { denoResolver, makeDnsGuard, makeDnsProbe, privateHost, type Resolver } from "../_shared/net.ts";
import { makeDailyCap, makeUserOf, numConf, type Who } from "../_shared/user.ts";
export { privateHost };

// 第 3 版接受 x-relay-h 封裝中的 x-warmth-dispatch。先套用 20270111_warmth_relay_receipts.sql。
const VERSION = 3;

// 只放行模型 API 會用到的路徑，免得這支變成什麼都能打的通用代理
const PATHS = [/\/chat\/completions$/, /\/completions$/, /\/messages$/, /\/models$/, /\/models\/[^/]+$/, /\/embeddings$/, /\/images\/generations$/, /\/audio\/(speech|transcriptions)$/, /\/responses$/];
// 上游要帶的標頭裡，只有這幾個是安全的
const SAFE = new Set(["anthropic-version", "anthropic-beta", "x-api-key", "x-goog-api-key", "openai-organization", "openai-beta", "accept", "accept-language"]);

type Env = { get(k: string): string | undefined };

export function pathOk(pathname: string): boolean {
  const p = String(pathname || "").replace(/\/+$/, "");
  return PATHS.some((re) => re.test(p));
}

export function makeHandler(env: Env, fx: typeof fetch = fetch, deps: { resolve?: Resolver | null } = {}) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const hits = new Map<string, number[]>();
  const allowed = (o: string) => originOk(o, siteList(get("RELAY_ORIGINS"), get("WARMTH_ORIGINS")));
  const userOf = makeUserOf(get, fx);
  const daily = makeDailyCap(get, fx, "relay");
  // 新客戶端帶收據時只允許取得唯一資格的請求連上游。RPC 回應遺失也不可再送。
  async function claim(uid: string, id: string, max: number) {
    const base = get("SUPABASE_URL").replace(/\/+$/, ""), service = get("SUPABASE_SERVICE_ROLE_KEY");
    if (!base || !service) return "unknown";
    try {
      const response = await fx(base + "/rest/v1/rpc/warmth_relay_claim", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" },
        body: JSON.stringify({ p_user: uid, p_dispatch: id, p_max: max })
      });
      if (!response.ok) { await response.body?.cancel(); return "unknown"; }
      const state = (await response.json())?.state;
      return state === "accepted" || state === "daily" || state === "duplicate" ? state : "unknown";
    } catch { return "unknown"; }
  }
  const dnsBad = makeDnsGuard(deps.resolve ?? null), dnsProbe = makeDnsProbe(deps.resolve ?? null);
  const hostOk = (h: string) => {
    const list = get("RELAY_HOSTS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    return !list.length || list.includes(h.toLowerCase());
  };
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = {
      "Vary": "Origin",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-relay-to, x-relay-key, x-relay-h, x-relay-method",
      "Access-Control-Max-Age": "86400",
      "Access-Control-Expose-Headers": "x-warmth-relay, x-warmth-relay-error, x-should-retry",
      "X-Warmth-Relay": String(VERSION),          // 前端用這個分辨「函式回的」還是「函式根本沒部署」
    };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  // relay 自己擋下的：OpenAI 格式的錯誤（App 會顯示 message）＋ X-Warmth-Relay-Error 標頭
  const fail = (req: Request, status: number, code: string, error: string) =>
    new Response(JSON.stringify({ error: { message: error, code }, v: VERSION }), { status, headers: { ...cors(req), "X-Warmth-Relay-Error": code, "x-should-retry": "false", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  function limited(key: string) {
    const per = Number(get("RELAY_PER_MIN")) || 120, now = Date.now();
    const a = (hits.get(key) || []).filter((t) => now - t < 60_000);
    if (a.length >= per) { hits.set(key, a); return true; }
    a.push(now); if (hits.size > 2000) hits.clear(); hits.set(key, a); return false;
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const origin = req.headers.get("origin") || "";
    if (origin && !allowed(origin)) return fail(req, 403, "origin", "這個網站不能用");

    const to = (req.headers.get("x-relay-to") || "").trim();
    if (!to) {
      if (req.method === "GET") return new Response(JSON.stringify({ ok: true, v: VERSION, login: true, dns: await dnsProbe() }), { status: 200, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
      return fail(req, 400, "no_target", "少了 X-Relay-To");
    }
    // 先確認是登入的使用者：沒登入一律不轉送
    let who: Who | null;
    try { who = await userOf(req); } catch (e) {
      console.error("[relay] 登入驗證連不上：", e && (e as Error).message);
      return fail(req, 503, "auth_down", "暫時沒辦法確認登入，等一下再試");
    }
    if (!who) return fail(req, 401, "login", "要先登入餘溫帳號才能用中轉站的轉送（登入過期的話重新登入；中轉站的金鑰不用改）");

    let url: URL;
    try { url = new URL(to); } catch { return fail(req, 400, "bad_url", "看不懂這個網址"); }
    if (url.protocol !== "https:") return fail(req, 400, "https", "中轉站的網址要用 https");
    if (url.username || url.password) return fail(req, 400, "bad_url", "網址裡不能放帳號密碼");
    if (privateHost(url.hostname)) return fail(req, 403, "private", "不能連內網或本機位址");
    if (!hostOk(url.hostname)) return fail(req, 403, "host", "這個網域不在允許清單裡");
    if (!pathOk(url.pathname)) return fail(req, 403, "path", "只轉送模型 API 的路徑");
    const method = (req.headers.get("x-relay-method") || req.method).toUpperCase();
    if (method !== "GET" && method !== "POST") return fail(req, 405, "method", "只轉送 GET 和 POST");
    if (limited("u:" + who.uid)) return fail(req, 429, "busy", "呼叫得太頻繁了，等一分鐘再試");
    if (await dnsBad(url.hostname)) return fail(req, 403, "private", "這個網址解析出來是內網或本機位址，不能轉送");
    const perDay = numConf(get, "RELAY_PER_DAY", 3000);
    let extra: Record<string, unknown> = {};
    try {
      const fields = JSON.parse(req.headers.get("x-relay-h") || "{}");
      if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw Error();
      extra = fields;
    } catch { return fail(req, 400, "headers", "無法讀取轉送標頭"); }
    const id = method === "POST" ? extra["x-warmth-dispatch"] : undefined;
    if (id !== undefined && (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id))) {
      return fail(req, 400, "dispatch", "傳送識別碼無效");
    }
    if (req.signal.aborted) return fail(req, 499, "cancelled", "已取消傳送");
    // 未帶識別碼的舊客戶端與清單查詢維持原有每日計數。
    const state = typeof id === "string" ? await claim(who.uid, id, perDay) :
      (await daily(who.uid, perDay)).over ? "daily" : "accepted";
    if (state === "duplicate") return fail(req, 409, "duplicate", "這筆請求已受理，請先確認服務商用量");
    if (state === "unknown") return fail(req, 503, "dispatch_unknown", "無法確認轉送紀錄，已停止傳送");
    if (state === "daily") return fail(req, 429, "daily", "今天的轉送次數用完了（每天 " + perDay + " 次），明天再試；或換一個允許瀏覽器直接呼叫的中轉站");

    const h = new Headers();
    const key = (req.headers.get("x-relay-key") || "").trim();
    if (key) h.set("Authorization", key.length > 8192 ? key.slice(0, 8192) : key);
    const ct = req.headers.get("content-type");
    if (ct) h.set("Content-Type", ct);
    h.set("Accept", req.headers.get("accept") || "application/json");
    if (typeof id === "string") h.set("Idempotency-Key", id);
    for (const k of Object.keys(extra).slice(0, 10)) {
      if (!SAFE.has(k.toLowerCase())) continue;
      const v = String((extra as Record<string, unknown>)[k] ?? "");
      if (v && v.length < 1024 && !/[\r\n]/.test(v)) h.set(k, v);
    }

    if (req.signal.aborted) return fail(req, 499, "cancelled", "已取消傳送");
    let r: Response;
    try {
      r = await fx(url.href, { method, signal: req.signal, headers: h, body: method === "GET" ? undefined : req.body, redirect: "error", ...(method === "GET" ? {} : { duplex: "half" } as Record<string, unknown>) });
    } catch {
      // 部分環境的例外訊息會帶有完整網址，不把使用者的中轉站資料寫入日誌。
      return fail(req, 502, "upstream", "連不到這個中轉站");
    }

    // 原樣流回去：串流照串流，打字機效果不受影響
    const out = new Headers(cors(req));
    for (const k of ["content-type", "cache-control", "x-request-id", "retry-after"]) {
      const v = r.headers.get(k);
      if (v) out.set(k, v);
    }
    // 只傳遞禁止重試的指示。允許重試仍由呼叫端核對操作種類和收據。
    if (r.headers.get("x-should-retry")?.toLowerCase() === "false") out.set("x-should-retry", "false");
    if (!out.has("content-type")) out.set("content-type", "application/json; charset=utf-8");
    return new Response(r.body, { status: r.status, headers: out });
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }, fetch, { resolve: denoResolver(D) }));
}
