// Stateless MCP Streamable HTTP. Discovery is public. Every tools/call uses the caller's WARMTH session.
import { originOk, siteList } from "../_shared/origins.ts";
import { makeDailyCap, makeUserOf, numConf } from "../_shared/user.ts";
import { denoResolver, type Resolver } from "../_shared/net.ts";
import { accepts, type Args, message, readBody, type Tool } from "./common.ts";
import { fetchPages, webTools } from "./fetcher.ts";
import { bili, biliTools } from "./bili.ts";
import { mcd, mcdTools } from "./mcd.ts";

const services: Record<string, Tool[]> = { fetcher: webTools, bili: biliTools, mcd: mcdTools };
const versions = ["2025-11-25", "2025-06-18"];
const version = "1.0.1";

export function makeHandler(
  get: (k: string) => string,
  fx: typeof fetch = fetch,
  resolve: Resolver | null = denoResolver(globalThis.Deno),
) {
  const userOf = makeUserOf(get, fx);
  const cap = makeDailyCap(get, fx, "readers");
  const max = numConf(get, "READERS_PER_DAY", 200);
  const origins = siteList(get("READERS_ORIGINS"), get("WARMTH_ORIGINS"));
  const hits = new Map<string, number[]>();
  const base = get("SUPABASE_URL").replace(/\/+$/, "");
  function limited(uid: string) {
    const now = Date.now(), log = (hits.get(uid) || []).filter((at) => now - at < 60000);
    if (log.length >= 20) return true;
    if (hits.size >= 2000) hits.delete(hits.keys().next().value!);
    hits.set(uid, [...log, now]);
    return false;
  }
  function run(id: string, name: string, args: Args, signal: AbortSignal) {
    if (id === "fetcher") return fetchPages(args, fx, resolve, signal);
    if (id === "mcd") return mcd(name, args, fx, signal);
    return bili(name, args, fx, signal, base);
  }
  // Fixed public examples only. No parameters, user data or HTML in the health response.
  const checks = new Map<string, { until: number; result: Promise<unknown> }>();
  function health(id: string) {
    const cached = checks.get(id);
    if (cached && Date.now() < cached.until) return cached.result;
    const cases: Record<string, Args> = id === "mcd"
      ? { mcd_menu: {}, mcd_news: {}, mcd_product: { product: "Big-Mac" } }
      : id === "fetcher"
      ? { fetch_url: { url: "https://example.com/" } }
      : {
        get_video_info: { bvid: "BV17x411w7KC" },
        search_video: { keyword: "數學", page_size: 2 },
        get_comments: { oid: 170001 },
      };
    const result = Promise.all(
      Object.entries(cases).map(async ([key, args]) => {
        try {
          const value = await run(id, key, args, AbortSignal.timeout(12000));
          const ok = key === "fetch_url"
            ? !!(value as any).content
            : key === "search_video"
            ? !!(value as any).items?.length
            : true;
          return [key, ok];
        } catch (e) {
          return [key, message(e)];
        }
      }),
    ).then(Object.fromEntries);
    checks.set(id, { result, until: Date.now() + 120000 });
    return result;
  }
  return async function handle(req: Request) {
    const origin = req.headers.get("origin") || "";
    if (origin && !originOk(origin, origins)) return new Response(null, { status: 403 });
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      "Access-Control-Allow-Origin": origin || origins[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers":
        "authorization, apikey, content-type, accept, mcp-protocol-version, mcp-session-id, mcp-method, mcp-name",
    };
    const send = (data: unknown, status = 200) =>
      new Response(data === null ? null : JSON.stringify(data), { status, headers });
    if (req.method === "OPTIONS") return send(null, 204);
    const path = new URL(req.url).pathname.replace(/\/+$/, "");
    if (/\/readers$/.test(path) && req.method === "GET") {
      return send({ ok: true, version, services: Object.keys(services) });
    }
    const match = /\/readers\/(fetcher|mcd|bili)(\/health)?$/.exec(path);
    if (!match) return send({ error: "unknown service" }, 404);
    const service = match[1], tools = services[service];
    if (match[2] && req.method === "GET") return send({ service, version, checks: await health(service) });
    if (match[2] || req.method !== "POST") return send(null, 405);
    let id: string | number | null = null;
    const error = (code: number, message: string, status = 200) =>
      send({ jsonrpc: "2.0", id, error: { code, message } }, status);
    const ok = (result: unknown) => send({ jsonrpc: "2.0", id, result });
    if (!/^application\/json\b/i.test(req.headers.get("content-type") || "")) {
      return error(-32600, "需要 application/json", 415);
    }
    let msg;
    try {
      msg = JSON.parse(await readBody(req.body, 16384));
    } catch {
      return error(-32700, "無效或過大的 JSON", 400);
    }
    if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
      return error(-32600, "無效的 MCP 請求", 400);
    }
    if (msg.id === undefined && msg.method.startsWith("notifications/")) return send(null, 202);
    if (!(typeof msg.id === "string" || Number.isSafeInteger(msg.id))) return error(-32600, "缺少請求編號", 400);
    id = msg.id;
    const params = msg.params || {};
    if (msg.method === "server/discover") return error(-32601, "Use initialize", 400);
    if (msg.method === "initialize") {
      return ok({
        protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: "warmth-" + service, version },
      });
    }
    const proto = req.headers.get("mcp-protocol-version");
    if (proto && !versions.includes(proto)) return error(-32600, "不支援該協議版本", 400);
    if (msg.method === "ping") return ok({});
    if (msg.method === "tools/list") return ok({ tools });
    if (msg.method !== "tools/call") return error(-32601, "不支援這個方法");
    const t = tools.find((x) => x.name === params.name),
      args = params.arguments === undefined ? {} : params.arguments;
    if (!t || !accepts(t, args)) return error(-32602, "請檢查工具名稱和輸入參數");
    let who;
    try {
      who = await userOf(req);
    } catch {
      return error(-32001, "登入驗證暫時無法使用", 503);
    }
    if (!who) return error(-32001, "請先登入餘溫帳號", 401);
    if (limited(who.uid)) return error(-32002, "操作過於頻繁，請稍後再試", 429);
    const budget = await cap(who.uid, max);
    if (budget.over) return error(-32002, "今天的雲端閱讀次數已用完", 429);
    if (max > 0 && budget.n === null) return error(-32002, "無法確認今天的閱讀額度，請稍後再試", 503);
    try {
      const timeout = AbortSignal.timeout(18000);
      const signal = typeof AbortSignal.any === "function" ? AbortSignal.any([req.signal, timeout]) : timeout;
      const data = await run(service, t.name, args, signal);
      const text = JSON.stringify(data);
      if (text.length > 150000) throw Error("response too large");
      return ok({ content: [{ type: "text", text }], structuredContent: data });
    } catch (e) {
      return ok({ isError: true, content: [{ type: "text", text: message(e) }] });
    }
  };
}
