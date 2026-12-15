// 餘溫 WARMTH CONNECT · MCP 轉送（Supabase Edge Function「mcp」）
//
// 餘溫是純瀏覽器的靜態站，沒辦法直接連 MCP Server——對方不會開跨網域（CORS），
// 由這支函式代為轉送 JSON-RPC。金鑰由使用者的裝置隨請求送來，函式不保存。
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
// GET（不帶參數）回 { ok: true, v, login: true, dns }，前端用來看有沒有部署好。
//   dns：on＝會解析 DNS 擋內網；off／error／timeout＝這個執行環境查不到 DNS，只擋網址本身。
//
// 只給登入的人用（審計 M11）：
//   閘道的 Verify JWT 擋不住網站的公開金鑰（以前的 anon 金鑰本身就是一張有效的 JWT），所以函式自己再向 Supabase Auth 驗證一次；
//   沒登入、匿名帳號回 401（code: login）。每分鐘、每天的上限都用驗過的使用者 id 算。
//
// Secrets（Supabase → Edge Functions → Secrets，都是選填）
//   MCP_ORIGINS   允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io；App 與 localhost 一律允許（_shared/origins.ts）
//   MCP_PER_MIN   每個使用者每分鐘最多幾次（預設 60）
//   MCP_PER_DAY   每個使用者每天最多幾次（預設 1000；0＝不限）。記在資料庫（20261237_warmth_fn_quota.sql）
//   MCP_HOSTS     只允許連這些 MCP Server 網域（逗號分隔）。沒設＝任何公開網域都可以（內網、本機一律擋，也會解析 DNS 再擋一次）
//   MCP_MAX_KB    回應最大幾 KB（預設 512）
//
// 部署：GitHub → Actions →「後端部署（Supabase）」（閘道的 Verify JWT 照舊開著）

import { originOk, siteList } from "../_shared/origins.ts";
import { denoResolver, makeDnsGuard, makeDnsProbe, privateHost, type Resolver } from "../_shared/net.ts";
import { makeDailyCap, makeUserOf, numConf, type Who } from "../_shared/user.ts";
export { privateHost };

const VERSION = 2;
const SAFE_HEADERS = new Set(["accept-language", "x-api-key", "x-client-name", "user-agent"]);

type Env = { get(k: string): string | undefined };

// JSON-RPC 訊息長什麼樣子：只放行 MCP 真的會用到的那幾個方法
const METHODS = new Set(["server/discover", "initialize", "notifications/initialized", "ping", "tools/list", "tools/call", "resources/list", "resources/read", "resources/templates/list", "prompts/list", "prompts/get", "completion/complete"]);
export function checkRpc(rpc: unknown): string {
  if (!rpc || typeof rpc !== "object" || Array.isArray(rpc)) return "rpc 要是一個 JSON-RPC 物件";
  const r = rpc as Record<string, unknown>;
  if (r.jsonrpc !== "2.0") return "jsonrpc 要是 \"2.0\"";
  if (typeof r.method !== "string" || !METHODS.has(r.method)) return "不支援這個方法：" + String(r.method);
  if (r.id !== undefined && typeof r.id !== "string" && typeof r.id !== "number") return "id 要是字串或數字";
  return "";
}

// MCP Server 可以用 SSE 回一則 JSON-RPC：把裡面的 data: 撿出來
export function fromSse(text: string, expected?: unknown): unknown {
  let last: unknown = null;
  for (const event of text.split(/\r?\n\r?\n/)) {
    const data=event.split(/\r?\n/).filter(line=>line.startsWith("data:")).map(line=>line.slice(5).replace(/^ /,"")).join("\n");
    if(!data.trim())continue;
    try{
      const m=JSON.parse(data);
      if(m && typeof m==="object" && (expected===undefined || m.id===expected && !m.method))last=m;
    }catch{/* Ignore heartbeats and unrelated non-JSON events. */}
  }
  return last;
}

// Apply the limit while consuming bytes, including responses with no declared
// length. An SSE response can leave the connection open after the actual reply.
async function readBounded(message: Request|Response, cap:number, expected?:unknown){
  if(!message.body)return "";
  const reader=message.body.getReader(),decoder=new TextDecoder();
  let raw="",bytes=0;
  const events=expected!==undefined&&message.headers.get("content-type")?.includes("text/event-stream");
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)return raw+decoder.decode();
      bytes+=value.byteLength;
      if(bytes>cap)throw new RangeError("size");
      raw+=decoder.decode(value,{stream:true});
      if(events){
        const blocks=raw.split(/\r?\n\r?\n/);
        raw=blocks.pop()||"";
        for(const block of blocks){
          const result=fromSse(block,expected);
          if(result!=null)return "data: "+JSON.stringify(result)+"\n\n";
        }
      }
    }
  }finally{void reader.cancel().catch(()=>{});}
}

export function makeHandler(env: Env, fx: typeof fetch = fetch, deps: { resolve?: Resolver | null } = {}) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const hits = new Map<string, number[]>();
  const allowed = (o: string) => originOk(o, siteList(get("MCP_ORIGINS"), get("WARMTH_ORIGINS")));
  const userOf = makeUserOf(get, fx);
  const daily = makeDailyCap(get, fx, "mcp");
  const dnsBad = makeDnsGuard(deps.resolve ?? null), dnsProbe = makeDnsProbe(deps.resolve ?? null);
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
  // 每分鐘幾次：以驗過的使用者 id 為單位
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
    if (req.method === "GET") return json(req, 200, { ok: true, v: VERSION, login: true, dns: await dnsProbe() });
    if (req.method !== "POST") return fail(req, 405, "method", "只接受 POST");
    let who: Who | null;
    try { who = await userOf(req); } catch (e) {
      console.error("[mcp] 登入驗證連不上：", e && (e as Error).message);
      return fail(req, 503, "auth_down", "暫時沒辦法確認登入，等一下再試");
    }
    if (!who) return fail(req, 401, "login", "要先登入餘溫帳號才能連 MCP Server（登入過期的話重新登入）");

    let body: Record<string, unknown>;
    try {
      body=JSON.parse(await readBounded(req,1024*1024));
      if(!body||Array.isArray(body)||typeof body!=="object")throw Error();
    }catch {return fail(req,400,"bad_json","需要 1 MB 以內的 JSON 物件");}
    const raw = String(body.url || "").trim();
    let url: URL;
    try { url = new URL(raw); } catch { return fail(req, 400, "bad_url", "看不懂這個網址"); }
    if (url.protocol !== "https:") return fail(req, 400, "https", "MCP Server 的網址要用 https");
    if (url.username || url.password) return fail(req, 400, "bad_url", "網址裡不能放帳號密碼");
    if (privateHost(url.hostname)) return fail(req, 403, "private", "不能連內網或本機位址");
    if (!hostOk(url.hostname)) return fail(req, 403, "host", "這個網域不在允許清單裡");
    const why = checkRpc(body.rpc);
    if (why) return fail(req, 400, "bad_rpc", why);
    if (limited("u:" + who.uid)) return fail(req, 429, "busy", "呼叫得太頻繁了，等一分鐘再試");
    if (await dnsBad(url.hostname)) return fail(req, 403, "private", "這個網址解析出來是內網或本機位址，不能連");
    const perDay = numConf(get, "MCP_PER_DAY", 1000);
    if ((await daily(who.uid, perDay)).over) return fail(req, 429, "daily", "今天連 MCP Server 的次數用完了（每天 " + perDay + " 次），明天再試");

    const h: Record<string, string> = { "Content-Type": "application/json", "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18" };
    const protocol = body.protocol || "2025-06-18";
    if (typeof protocol !== "string" || !["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"].includes(protocol))
      return fail(req, 400, "protocol", "不支援的協議版本");
    h["MCP-Protocol-Version"] = protocol;
    const inbound=body.rpc as {id?:string|number,method:string,params?:Record<string,unknown>};
    if(protocol!=="2026-07-28"&&inbound.method==="server/discover")return fail(req,400,"protocol","服務發現需要新版協議");
    if (protocol === "2026-07-28") {
      const {method, params} = body.rpc as {method:string,params?:Record<string,unknown>};
      const meta = params?._meta as Record<string,unknown> | undefined;
      if (body.session || method === "initialize" || method === "notifications/initialized" ||
        meta?.["io.modelcontextprotocol/protocolVersion"] !== protocol || !meta?.["io.modelcontextprotocol/clientCapabilities"] || !meta?.["io.modelcontextprotocol/clientInfo"])
        return fail(req,400,"metadata","新版協議需要逐次請求的版本與能力資料");
      h["Mcp-Method"] = method;
      const name = method === "resources/read" ? params?.uri : ["tools/call","prompts/get"].includes(method) ? params?.name : undefined;
      if (typeof name === "string") {
        if (name.length > 2048) return fail(req,400,"name","名稱過長");
        h["Mcp-Name"] = /^[ -~]+$/.test(name) && name.trim()===name && !/^=\?base64\?.*\?=$/.test(name)
          ? name : "=?base64?"+btoa(String.fromCharCode(...new TextEncoder().encode(name)))+"?=";
      }
    }
    const auth = String(body.auth || "").trim();
    if(auth.length>4096||/[\r\n]/.test(auth))return fail(req,400,"auth","驗證標頭無效");
    if(auth)h["Authorization"]=auth;
    const sess = String(body.session || "").trim();
    if (sess && /^[\w.\-]{1,128}$/.test(sess)) h["Mcp-Session-Id"] = sess;
    const extra = (body.headers && typeof body.headers === "object" ? body.headers : {}) as Record<string, unknown>;
    if(Object.keys(extra).length>32)return fail(req,400,"header","標頭過多");
    const seen=new Set<string>();
    for (const k of Object.keys(extra)) {
      const param=protocol==="2026-07-28" && inbound.method==="tools/call" && /^Mcp-Param-[!#$%&'*+\-.^_\x60|~0-9A-Za-z]{1,96}$/i.test(k);
      if (!SAFE_HEADERS.has(k.toLowerCase())&&!param) continue;
      const v=String(extra[k]??""),name=k.toLowerCase();
      if(!v||v.length>(param?8192:512)||!/^[\x20-\x7e]+$/.test(v)||seen.has(name))return fail(req,400,"header","標頭內容無效");
      seen.add(name);h[k]=v;
    }
    let r:Response, text:string;
    const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),25000);
    const cancel=()=>ctl.abort();
    req.signal.addEventListener("abort",cancel,{once:true});
    try {
      r=await fx(url.href,{method:"POST",headers:h,body:JSON.stringify(body.rpc),redirect:"error",signal:ctl.signal});
      const cap=Math.min(2048,Math.max(1,Number(get("MCP_MAX_KB"))||512))*1024;
      text=await readBounded(r,cap,inbound.id);
    } catch (e) {
      if(e instanceof RangeError)return fail(req,502,"size","服務回應超出大小限制");
      return fail(req,502,"upstream","連不到這個 MCP Server 或回應逾時");
    } finally {
      clearTimeout(tm);req.signal.removeEventListener("abort",cancel);
    }
    const back = protocol === "2026-07-28" ? "" : r.headers.get("mcp-session-id") || "";
    const ct = (r.headers.get("content-type") || "").toLowerCase();
    if (r.status === 202 && !text.trim()) return json(req, 200, { ok: true, rpc: null, session: back || undefined, status: 202, v: VERSION });
    if (r.status === 429) return fail(req, 429, "upstream_limit", "MCP 服務請求過多（429），請稍後再試");
    if (!r.ok && !text.trim()) return fail(req, 502, "http_" + r.status, "MCP Server 回了 " + r.status);
    let rpc: unknown = null;
    if (ct.includes("text/event-stream")) rpc = fromSse(text,inbound.id);
    else { try { rpc = JSON.parse(text); } catch { rpc = null; } }
    const response=rpc as {id?:unknown,jsonrpc?:string,method?:string,error?:unknown}|null;
    if(!response||response.jsonrpc!=="2.0"||response.method||response.id!==inbound.id&&!(response.id===null&&response.error))return json(req, 502, { error: "MCP Server 回的東西看不懂", code: "bad_reply", status: r.status, v: VERSION });
    return json(req, 200, { ok: r.ok, rpc, session: back || undefined, status: r.status, v: VERSION });
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }, fetch, { resolve: denoResolver(D) }));
}
