// 餘溫 WARMTH CONNECT · MCP 轉送（Supabase Edge Function「mcp」）
//
// 餘溫是純瀏覽器的靜態站，沒辦法直接連 MCP Server——對方不會開跨網域（CORS），
// 金鑰也不該放在瀏覽器裡。所以由這支函式代為轉送 JSON-RPC，金鑰存在使用者自己的 Supabase 上。
//
// 這支函式只做三件事：轉送、擋內網、記次數。它不解讀 MCP 的內容，不替使用者決定要不要執行某個工具——
// 要不要執行、要不要付款，是前端「工具權限」和「任務中心」的事。
//
// 請求（POST，JSON）
//   { url, rpc, auth?, session?, headers? }
//     url      MCP Server 的網址，必須是 https，而且不能指向內網
//     rpc      一則 JSON-RPC 訊息（initialize / tools/list / tools/call / resources/read …）
//     auth     要放進 Authorization 的字串（例如 "Bearer sk-…"）；不會被記錄
//     session  上一次拿到的 Mcp-Session-Id
//     headers  其他要帶過去的標頭（只允許安全的幾個）
//   回應 { ok, rpc, session?, status }，或 { error, code }
//
// GET（不帶參數）回 { ok: true, v }，前端用來看有沒有部署好。
//
// Secrets（Supabase → Edge Functions → Secrets，都是選填）
//   MCP_ORIGINS   允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io
//   MCP_PER_MIN   每個使用者每分鐘最多幾次（預設 60）
//   MCP_HOSTS     只允許連這些 MCP Server 網域（逗號分隔）。沒設＝任何公開網域都可以
//   MCP_MAX_KB    回應最大幾 KB（預設 512）
//
// 部署：supabase functions deploy mcp
//       **「Verify JWT」要開著**——這是一支會替人連外的轉送函式，不能讓沒登入的人拿去用。

const VERSION = 1;
const SAFE_HEADERS = new Set(["accept-language", "x-api-key", "x-client-name", "user-agent"]);

type Env = { get(k: string): string | undefined };

// 內網、本機、保留位址一律擋掉（避免被拿來打使用者自己的內部服務）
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
    if (a === 169 && b === 254) return true;                 // link-local，雲端的 metadata 就在這裡
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;       // CGNAT
    if (a >= 224) return true;                               // multicast／保留
  }
  return false;
}

// JSON-RPC 訊息長什麼樣子：只放行 MCP 真的會用到的那幾個方法
const METHODS = new Set(["initialize", "notifications/initialized", "ping", "tools/list", "tools/call", "resources/list", "resources/read", "resources/templates/list", "prompts/list", "prompts/get", "completion/complete"]);
export function checkRpc(rpc: unknown): string {
  if (!rpc || typeof rpc !== "object" || Array.isArray(rpc)) return "rpc 要是一個 JSON-RPC 物件";
  const r = rpc as Record<string, unknown>;
  if (r.jsonrpc !== "2.0") return "jsonrpc 要是 \"2.0\"";
  if (typeof r.method !== "string" || !METHODS.has(r.method)) return "不支援這個方法：" + String(r.method);
  if (r.id !== undefined && typeof r.id !== "string" && typeof r.id !== "number") return "id 要是字串或數字";
  return "";
}

// MCP Server 可以用 SSE 回一則 JSON-RPC：把裡面的 data: 撿出來
export function fromSse(text: string): unknown {
  let last: unknown = null;
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^data:\s?(.*)$/);
    if (!m || !m[1].trim()) continue;
    try { const j = JSON.parse(m[1]); if (j && typeof j === "object") last = j; } catch { /* 不是 JSON 就跳過 */ }
  }
  return last;
}

export function makeHandler(env: Env, fx: typeof fetch = fetch) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const hits = new Map<string, number[]>();
  const origins = () => (get("MCP_ORIGINS") || get("WARMTH_ORIGINS") || "https://watermelon0307.github.io").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  const allowed = (o: string) => !!o && (origins().includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
  const hostOk = (h: string) => {
    const list = get("MCP_HOSTS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    return !list.length || list.includes(h.toLowerCase());
  };
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  const fail = (req: Request, status: number, code: string, error: string) => json(req, status, { error, code, v: VERSION });
  // 每分鐘幾次：以登入的人為單位（沒有 JWT 就退回 IP）
  function who(req: Request) {
    const a = req.headers.get("authorization") || "";
    const t = a.replace(/^Bearer\s+/i, "");
    const seg = t.split(".")[1];
    if (seg) try { const p = JSON.parse(atob(seg.replace(/-/g, "+").replace(/_/g, "/"))); if (p && p.sub) return "u:" + String(p.sub); } catch { /* 解不開就用 IP */ }
    return "ip:" + ((req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?");
  }
  function limited(key: string) {
    const per = Number(get("MCP_PER_MIN")) || 60, now = Date.now();
    const a = (hits.get(key) || []).filter((t) => now - t < 60_000);
    if (a.length >= per) { hits.set(key, a); return true; }
    a.push(now); if (hits.size > 2000) hits.clear(); hits.set(key, a); return false;
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const origin = req.headers.get("origin") || "";
    if (origin && !allowed(origin)) return fail(req, 403, "origin", "這個網站不能用");
    if (req.method === "GET") return json(req, 200, { ok: true, v: VERSION });
    if (req.method !== "POST") return fail(req, 405, "method", "只接受 POST");

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return fail(req, 400, "bad_json", "送來的不是 JSON"); }
    const raw = String(body.url || "").trim();
    let url: URL;
    try { url = new URL(raw); } catch { return fail(req, 400, "bad_url", "看不懂這個網址"); }
    if (url.protocol !== "https:") return fail(req, 400, "https", "MCP Server 的網址要用 https");
    if (privateHost(url.hostname)) return fail(req, 403, "private", "不能連內網或本機位址");
    if (!hostOk(url.hostname)) return fail(req, 403, "host", "這個網域不在允許清單裡");
    const why = checkRpc(body.rpc);
    if (why) return fail(req, 400, "bad_rpc", why);
    if (limited(who(req))) return fail(req, 429, "busy", "呼叫得太頻繁了，等一分鐘再試");

    const h: Record<string, string> = { "Content-Type": "application/json", "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18" };
    const auth = String(body.auth || "").trim();
    if (auth) h["Authorization"] = auth.length > 4096 ? auth.slice(0, 4096) : auth;
    const sess = String(body.session || "").trim();
    if (sess && /^[\w.\-]{1,128}$/.test(sess)) h["Mcp-Session-Id"] = sess;
    const extra = (body.headers && typeof body.headers === "object" ? body.headers : {}) as Record<string, unknown>;
    for (const k of Object.keys(extra).slice(0, 8)) {
      if (!SAFE_HEADERS.has(k.toLowerCase())) continue;
      const v = String(extra[k] ?? "");
      if (v && v.length < 512 && !/[\r\n]/.test(v)) h[k] = v;
    }

    let r: Response;
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 25_000);
      try { r = await fx(url.href, { method: "POST", headers: h, body: JSON.stringify(body.rpc), redirect: "error", signal: ctl.signal }); }
      finally { clearTimeout(tm); }
    } catch (e) {
      console.error("[mcp] fetch failed:", e && (e as Error).message);     // 只記錯誤，不記網址或金鑰
      return fail(req, 502, "upstream", "連不到這個 MCP Server");
    }

    const back = r.headers.get("mcp-session-id") || "";
    const ct = (r.headers.get("content-type") || "").toLowerCase();
    const cap = (Number(get("MCP_MAX_KB")) || 512) * 1024;
    const text = (await r.text()).slice(0, cap);
    if (r.status === 202 && !text.trim()) return json(req, 200, { ok: true, rpc: null, session: back || undefined, status: 202, v: VERSION });
    if (!r.ok && !text.trim()) return fail(req, 502, "http_" + r.status, "MCP Server 回了 " + r.status);
    let rpc: unknown = null;
    if (ct.includes("text/event-stream")) rpc = fromSse(text);
    else { try { rpc = JSON.parse(text); } catch { rpc = null; } }
    if (rpc === null) return json(req, 502, { error: "MCP Server 回的東西看不懂", code: "bad_reply", status: r.status, body: text.slice(0, 400), v: VERSION });
    return json(req, 200, { ok: r.ok, rpc, session: back || undefined, status: r.status, v: VERSION });
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
