// 餘溫 WARMTH OS · MOSS-Live 即時語音的中轉（Supabase Edge Function「moss-live」）
//
// 為什麼需要這支：
// MOSS-Live（https://platform.moss.cn）只收 WebSocket，而且 API 金鑰只能放在握手的 Authorization 標頭。
// 瀏覽器原生的 WebSocket 不能自己設標頭，金鑰也不能放進網頁，所以由這支函式替瀏覽器連上去：
//   瀏覽器 ──(使用者的 Supabase 登入憑證)──▶ 這支函式 ──(Bearer MOSS_API_KEY)──▶ wss://api.mosi.cn/v1/realtime
// 文字訊息與二進位聲音訊框兩邊原樣轉送，不看內容、不存聲音、不記錄對話。
//
// 連線方式（瀏覽器）
//   new WebSocket("wss://<project>.supabase.co/functions/v1/moss-live", ["warmth-moss", "bearer." + accessToken])
//   登入憑證放在子協定裡（瀏覽器只能帶這個），不放網址，免得被記在存取紀錄。
//   連上後第一則訊息照 MOSS 的規格送 attach_session，之後全部原樣轉送。
//   函式自己送的訊息只有一種：{"action":"warmth.error","data":{"code","message"}}，送完就關。
//
// 一般 HTTP
//   GET            → { ok, v, configured }   前端用來看有沒有部署、後台有沒有設金鑰（不需要登入）
//   GET ?voices=1  → 轉送 MOSS 的 GET /v1/audio/voices（要登入）
//
// 限制
//   每個使用者同時 1 條（同一個執行個體內；Supabase 可能同時開好幾個執行個體，所以這是盡力而為，MOSS 那邊本身還有每人 3 條的上限）
//   單次最長 60 分鐘（MOSS 自己也是 60 分鐘，從 session_attached 起算；這裡從連線起算，多一點緩衝）
//   結束時把 MOSS 回的 session.closed 用量（audio_duration_ms 等）寫進函式的 log。這一版不扣點數：
//   計費表（warmth_usage）是給文字模型用的，語音通話要怎麼算還沒定案，不在這裡自己發明。
//
// Secrets
//   MOSS_API_KEY     必填。platform.moss.cn 後台建立的 API Key
//   MOSS_MODEL       選填，預設 moss-live-1.0
//   MOSS_ORIGINS     選填，允許哪些網站連（逗號分隔），預設 https://watermelon0307.github.io
//   SUPABASE_URL、SUPABASE_ANON_KEY／SUPABASE_PUBLISHABLE_KEYS：Supabase 自動提供
//
// 部署：supabase functions deploy moss-live --no-verify-jwt
//       （瀏覽器的 WebSocket 帶不了 Authorization 標頭，閘道的 JWT 檢查一定會擋；登入改在函式裡自己驗）

import { originOk, siteList } from "../_shared/origins.ts";
import { needsSecond } from "../_shared/second.ts";

const VERSION = 1;
const UPSTREAM = "wss://api.mosi.cn/v1/realtime";
const VOICES = "https://api.mosi.cn/v1/audio/voices";
const PROTO = "warmth-moss";
const MAX_MS = 60 * 60_000;

type Env = { get(k: string): string | undefined };
// 對上游的 WebSocket：Deno 的 WebSocket 建構子可以帶 headers（Deno 專屬的擴充）；測試時換成假的
export type Upstream = { readyState: number; binaryType: string; send(d: string | ArrayBuffer | Uint8Array): void; close(code?: number, reason?: string): void; onopen: ((e: unknown) => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: ((e: { code?: number; reason?: string }) => void) | null; onerror: ((e: unknown) => void) | null };
export type Deps = {
  fetch: typeof fetch;
  connect: (url: string, headers: Record<string, string>) => Upstream;
  upgrade: (req: Request, protocol: string) => { socket: Upstream; response: Response };
  log: (...a: unknown[]) => void;
  now: () => number;
};

// 子協定裡的登入憑證：["warmth-moss", "bearer.<jwt>"]
export function tokenFromProtocols(h: string | null): { ok: boolean; token: string } {
  const list = String(h || "").split(",").map((s) => s.trim()).filter(Boolean);
  const ok = list.includes(PROTO);
  const b = list.find((s) => /^bearer\./i.test(s));
  return { ok, token: b ? b.slice(7) : "" };
}

export function makeHandler(env: Env, deps: Deps) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const live = new Map<string, number>();                 // uid → 目前幾條
  const tokens = new Map<string, { uid: string; exp: number }>();
  const allowed = (o: string) => originOk(o, siteList(get("MOSS_ORIGINS"), get("WARMTH_ORIGINS")));   // 網站＋App（capacitor://localhost、https://localhost）＋本機測試：_shared/origins.ts
  const sbUrl = () => get("SUPABASE_URL").replace(/\/+$/, "");
  function publishable(): string {
    try { const m = JSON.parse(get("SUPABASE_PUBLISHABLE_KEYS") || "{}"); const k = m && (m.default || Object.values(m)[0]); return typeof k === "string" ? k : ""; } catch { return ""; }
  }
  async function userOf(token: string): Promise<string> {
    if (!token) return "";
    const hit = tokens.get(token);
    if (hit && hit.exp > deps.now()) return hit.uid;
    const apikey = publishable() || get("SUPABASE_ANON_KEY");
    if (!sbUrl() || !apikey) return "";
    let r: Response;
    try { r = await deps.fetch(sbUrl() + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey } }); } catch { return ""; }
    if (!r.ok) return "";
    const u = await r.json().catch(() => null);
    if (!u || !u.id || needsSecond(u, token)) return "";
    if (tokens.size > 1000) tokens.clear();
    tokens.set(token, { uid: String(u.id), exp: deps.now() + 5 * 60_000 });
    return String(u.id);
  }
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  const fail = (req: Request, status: number, code: string, message: string) => json(req, status, { error: { code, message }, v: VERSION });

  // 接受瀏覽器的連線，然後立刻送一則錯誤再關（瀏覽器的 WebSocket 讀不到握手失敗的原因，只好這樣說）
  function refuse(req: Request, code: string, message: string, close = 4000) {
    const { socket, response } = deps.upgrade(req, PROTO);
    socket.onopen = () => { try { socket.send(JSON.stringify({ action: "warmth.error", data: { code, message } })); } catch { /* 略過 */ } try { socket.close(close, code); } catch { /* 略過 */ } };
    return response;
  }

  function bridge(req: Request, uid: string): Response {
    const key = get("MOSS_API_KEY");
    const model = get("MOSS_MODEL") || "moss-live-1.0";
    const { socket: down, response } = deps.upgrade(req, PROTO);
    down.binaryType = "arraybuffer";
    live.set(uid, (live.get(uid) || 0) + 1);
    const t0 = deps.now();
    let up: Upstream | null = null, done = false, usage: unknown = null, sid = "";
    const pending: (string | ArrayBuffer)[] = [];
    const finish = (why: string, code = 1000) => {
      if (done) return; done = true;
      clearTimeout(timer);
      live.set(uid, Math.max(0, (live.get(uid) || 1) - 1)); if (!live.get(uid)) live.delete(uid);
      // 只記時長與 MOSS 回的用量，不記內容
      deps.log("[moss-live] end", JSON.stringify({ uid, sid, why, ms: deps.now() - t0, usage }));
      try { if (up && up.readyState <= 1) up.close(1000, "bye"); } catch { /* 略過 */ }
      try { if (down.readyState <= 1) down.close(code, why.slice(0, 100)); } catch { /* 略過 */ }
    };
    const tellDown = (code: string, message: string) => { try { if (down.readyState === 1) down.send(JSON.stringify({ action: "warmth.error", data: { code, message } })); } catch { /* 略過 */ } };
    const timer = setTimeout(() => {
      tellDown("time_limit", "這通電話已經 60 分鐘了，先掛斷，想繼續可以再打一次。");
      try { if (up && up.readyState === 1) up.send(JSON.stringify({ action: "session.close" })); } catch { /* 略過 */ }
      setTimeout(() => finish("time_limit", 4008), 5000);
    }, MAX_MS);

    down.onopen = () => {
      try {
        up = deps.connect(UPSTREAM + "?model=" + encodeURIComponent(model), { Authorization: "Bearer " + key });
      } catch (e) {
        deps.log("[moss-live] connect threw:", (e as Error)?.message);
        tellDown("upstream", "連不到 MOSS-Live 的伺服器。"); finish("upstream", 1011); return;
      }
      up.binaryType = "arraybuffer";
      up.onopen = () => { while (pending.length) { try { up!.send(pending.shift()!); } catch { /* 略過 */ } } };
      up.onmessage = (e) => {
        const d = e.data;
        if (typeof d === "string") {
          // 只偷看兩種事件：記下 session_id 和最後的用量
          if (d.length < 4000 && (d.includes("session.closed") || d.includes("session_attached"))) {
            try { const m = JSON.parse(d); if (m.action === "session.closed") usage = m.data && m.data.usage; if (m.action === "session_attached") sid = String(m.data?.session_id || ""); } catch { /* 略過 */ }
          }
        }
        try { if (down.readyState === 1) down.send(d as string | ArrayBuffer); } catch { /* 略過 */ }
      };
      up.onerror = () => { /* 交給 onclose */ };
      up.onclose = (e) => {
        if (!done && (e?.code === 1008 || e?.code === 1013 || e?.code === 4001 || e?.code === 4003)) {
          tellDown(e.code === 1013 ? "busy" : "upstream_refused", e.code === 1013 ? "MOSS-Live 現在滿線或在維護，晚點再打。" : "MOSS-Live 拒絕了這次連線" + (e.reason ? "：" + e.reason : "") + "。");
        } else if (!done && !usage && deps.now() - t0 < 3000) {
          tellDown("upstream", "MOSS-Live 一連上就斷了，可能是金鑰不對或帳戶沒有額度。");
        }
        finish("upstream_closed:" + (e?.code ?? ""), e?.code === 1000 ? 1000 : 1011);
      };
    };
    down.onmessage = (e) => {
      const d = e.data as string | ArrayBuffer;
      if (!up || up.readyState === 0) { if (pending.length < 400) pending.push(d); return; }
      if (up.readyState === 1) try { up.send(d); } catch { /* 略過 */ }
    };
    down.onclose = () => {
      // 瀏覽器直接關掉：替它送 session.close，等 MOSS 回用量（最多 5 秒）
      if (up && up.readyState === 1 && !usage) {
        try { up.send(JSON.stringify({ action: "session.close" })); } catch { /* 略過 */ }
        setTimeout(() => finish("client_closed"), 5000);
      } else finish("client_closed");
    };
    down.onerror = () => { /* 交給 onclose */ };
    return response;
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const origin = req.headers.get("origin") || "";
    if (origin && !allowed(origin)) return fail(req, 403, "origin", "這個網站不能用");
    const url = new URL(req.url);
    const isWs = (req.headers.get("upgrade") || "").toLowerCase() === "websocket";

    if (!isWs) {
      if (req.method !== "GET") return fail(req, 405, "method", "只收 GET 與 WebSocket");
      if (url.searchParams.get("voices")) {
        const tok = (/^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "") || [])[1] || "";
        if (!(await userOf(tok.trim()))) return fail(req, 401, "auth", "要先登入餘溫");
        if (!get("MOSS_API_KEY")) return fail(req, 503, "no_key", "後台還沒設定 MOSS_API_KEY");
        try {
          const r = await deps.fetch(VOICES + "?limit=150", { headers: { Authorization: "Bearer " + get("MOSS_API_KEY") } });
          const j = await r.json().catch(() => null);
          if (!r.ok) return fail(req, 502, "upstream", "MOSS 回了 " + r.status);
          const list = Array.isArray(j?.data) ? j.data.map((v: { id?: string; name?: string }) => ({ id: String(v.id || ""), name: String(v.name || "") })).filter((v: { id: string }) => v.id) : [];
          return json(req, 200, { voices: list });
        } catch { return fail(req, 502, "upstream", "連不到 MOSS"); }
      }
      return json(req, 200, { ok: true, v: VERSION, configured: !!get("MOSS_API_KEY") });
    }

    const p = tokenFromProtocols(req.headers.get("sec-websocket-protocol"));
    if (!p.ok) return fail(req, 400, "protocol", "子協定要有 warmth-moss");
    const uid = await userOf(p.token);
    if (!uid) return refuse(req, "auth", "要先登入餘溫，才能用 MOSS-Live 通話。", 4001);
    if (!get("MOSS_API_KEY")) return refuse(req, "no_key", "後台還沒設定 MOSS-Live 的金鑰（MOSS_API_KEY）。", 4003);
    if ((live.get(uid) || 0) >= 1) return refuse(req, "busy_self", "你已經有一通 MOSS-Live 電話在講，先掛掉那一通。", 4029);
    return bridge(req, uid);
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
// deno-lint-ignore no-explicit-any
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }, {
    fetch,
    // deno-lint-ignore no-explicit-any
    connect: (url, headers) => new (globalThis as any).WebSocket(url, { headers }),
    upgrade: (req, protocol) => D.upgradeWebSocket(req, { protocol }),
    log: (...a) => console.log(...a),
    now: () => Date.now(),
  }));
}
