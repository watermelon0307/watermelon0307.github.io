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
// GET（不帶 X-Relay-To）回 { ok: true, v }，前端用來看有沒有部署好。
//
// Secrets（都是選填）
//   RELAY_ORIGINS  允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io
//   RELAY_PER_MIN  每個使用者每分鐘最多幾次（預設 120）
//   RELAY_HOSTS    只允許轉送到這些網域（逗號分隔）。沒設＝任何公開網域都可以
//
// 部署：supabase functions deploy relay
//       **「Verify JWT」要開著**——這是一支會替人連外的函式，不能讓沒登入的人拿去用。

const VERSION = 1;

// 只放行模型 API 會用到的路徑，免得這支變成什麼都能打的通用代理
const PATHS = [/\/chat\/completions$/, /\/completions$/, /\/messages$/, /\/models$/, /\/models\/[^/]+$/, /\/embeddings$/, /\/images\/generations$/, /\/audio\/(speech|transcriptions)$/, /\/responses$/];
// 上游要帶的標頭裡，只有這幾個是安全的
const SAFE = new Set(["anthropic-version", "anthropic-beta", "x-api-key", "x-goog-api-key", "openai-organization", "openai-beta", "accept", "accept-language"]);

type Env = { get(k: string): string | undefined };

const BAD_HOST = /^(localhost|.*\.local|.*\.internal|.*\.lan|.*\.home|.*\.localhost)$/i;
export function privateHost(host: string): boolean {
  const h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!h || BAD_HOST.test(h)) return true;
  if (h === "::1" || h === "::" || /^fe80:/i.test(h) || /^f[cd][0-9a-f]{2}:/i.test(h)) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = +m[1], b = +m[2];
    if ([a, b, +m[3], +m[4]].some((x) => x > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;                 // 雲端的 metadata 就在這裡
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;       // CGNAT
    if (a >= 224) return true;                               // multicast／保留
  }
  return false;
}

export function pathOk(pathname: string): boolean {
  const p = String(pathname || "").replace(/\/+$/, "");
  return PATHS.some((re) => re.test(p));
}

export function makeHandler(env: Env, fx: typeof fetch = fetch) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const hits = new Map<string, number[]>();
  const origins = () => (get("RELAY_ORIGINS") || get("WARMTH_ORIGINS") || "https://watermelon0307.github.io").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  const allowed = (o: string) => !!o && (origins().includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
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
      "Access-Control-Expose-Headers": "x-warmth-relay",
      "X-Warmth-Relay": String(VERSION),          // 前端用這個分辨「函式回的」還是「函式根本沒部署」
    };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const fail = (req: Request, status: number, code: string, error: string) =>
    new Response(JSON.stringify({ error: { message: error, code }, v: VERSION }), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  function who(req: Request) {
    const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const seg = t.split(".")[1];
    if (seg) try { const p = JSON.parse(atob(seg.replace(/-/g, "+").replace(/_/g, "/"))); if (p && p.sub) return "u:" + String(p.sub); } catch { /* 解不開就用 IP */ }
    return "ip:" + ((req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?");
  }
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
      if (req.method === "GET") return new Response(JSON.stringify({ ok: true, v: VERSION }), { status: 200, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
      return fail(req, 400, "no_target", "少了 X-Relay-To");
    }
    let url: URL;
    try { url = new URL(to); } catch { return fail(req, 400, "bad_url", "看不懂這個網址"); }
    if (url.protocol !== "https:") return fail(req, 400, "https", "中轉站的網址要用 https");
    if (privateHost(url.hostname)) return fail(req, 403, "private", "不能連內網或本機位址");
    if (!hostOk(url.hostname)) return fail(req, 403, "host", "這個網域不在允許清單裡");
    if (!pathOk(url.pathname)) return fail(req, 403, "path", "只轉送模型 API 的路徑");
    if (limited(who(req))) return fail(req, 429, "busy", "呼叫得太頻繁了，等一分鐘再試");

    const method = (req.headers.get("x-relay-method") || req.method).toUpperCase();
    if (method !== "GET" && method !== "POST") return fail(req, 405, "method", "只轉送 GET 和 POST");

    const h = new Headers();
    const key = (req.headers.get("x-relay-key") || "").trim();
    if (key) h.set("Authorization", key.length > 8192 ? key.slice(0, 8192) : key);
    const ct = req.headers.get("content-type");
    if (ct) h.set("Content-Type", ct);
    h.set("Accept", req.headers.get("accept") || "application/json");
    let extra: Record<string, unknown> = {};
    try { extra = JSON.parse(req.headers.get("x-relay-h") || "{}") || {}; } catch { extra = {}; }
    for (const k of Object.keys(extra).slice(0, 10)) {
      if (!SAFE.has(k.toLowerCase())) continue;
      const v = String((extra as Record<string, unknown>)[k] ?? "");
      if (v && v.length < 1024 && !/[\r\n]/.test(v)) h.set(k, v);
    }

    let r: Response;
    try {
      r = await fx(url.href, { method, headers: h, body: method === "GET" ? undefined : req.body, redirect: "error", ...(method === "GET" ? {} : { duplex: "half" } as Record<string, unknown>) });
    } catch (e) {
      console.error("[relay] fetch failed:", e && (e as Error).message);   // 只記錯誤，不記網址或金鑰
      return fail(req, 502, "upstream", "連不到這個中轉站");
    }

    // 原樣流回去：串流照串流，打字機效果不受影響
    const out = new Headers(cors(req));
    for (const k of ["content-type", "cache-control", "x-request-id", "retry-after"]) {
      const v = r.headers.get(k);
      if (v) out.set(k, v);
    }
    if (!out.has("content-type")) out.set("content-type", "application/json; charset=utf-8");
    return new Response(r.body, { status: r.status, headers: out });
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
