// Issue coturn REST credentials only for an active, authorised seat.
// The gateway may run with verify_jwt=false. Authenticate on every issue
// and execute the grant RPC under that same user's token, never a service key.
import { makeUserOf } from "../_shared/user.ts";
import { originOk, siteList } from "../_shared/origins.ts";

type Get = (name: string) => string;
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const enc = new TextEncoder();
const lifetime = 300;
const maxBody = 512;

function settings(get: Get) {
  const base = get("SUPABASE_URL").replace(/\/+$/, "");
  let apikey = get("SUPABASE_ANON_KEY");
  try {
    const keys = JSON.parse(get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    const first = keys.default || Object.values(keys)[0];
    if (typeof first === "string" && first) apikey = first;
  } catch { /* older projects have only an anon key */ }
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base);
  if (!apikey || (!local && !/^https:\/\/[\w.-]+(:\d+)?$/.test(base))) return null;
  const secret = get("WARMTH_TURN_SECRET");
  if (!/^[a-zA-Z0-9_+./=-]{32,256}$/.test(secret)) return null;
  const urls = get("WARMTH_TURN_URLS").split(",").map((s) => s.trim());
  if (urls.length > 4 || new Set(urls).size !== urls.length) return null;
  for (const url of urls) {
    const m = /^(turns?):([a-z0-9.-]{1,253}):(\d{1,5})\?transport=(tcp|udp)$/.exec(url);
    if (!m || +m[3] < 1 || +m[3] > 65535 || (m[1] === "turns" && m[4] !== "tcp")) return null;
    if (local && m[2] === "127.0.0.1") continue;
    if (!/\.[a-z]{2,63}$/.test(m[2]) ||
        !m[2].split(".").every((h) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(h))) return null;
  }
  return { base, apikey, secret, urls };
}

async function params(req: Request) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get("content-type") || "") ||
      !req.body || +(req.headers.get("content-length") || "0") > maxBody) return;
  const reader = req.body.getReader();
  const bytes = new Uint8Array(maxBody);
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > maxBody) {
        reader.cancel().catch(() => {});
        return;
      }
      bytes.set(value, size);
      size += value.length;
    }
    const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
    if (!data || Object.keys(data).sort().join() !== "kind,room,session") return;
    const { kind, room, session } = data;
    if (!["direct", "air", "table", "room", "live"].includes(kind) || typeof room !== "string" || !uuid.test(room) ||
        (kind === "direct" ? session !== null : typeof session !== "string" || !uuid.test(session))) return;
    return { p_kind: kind, p_room: room, p_session: session };
  } catch { return; }
  finally { reader.releaseLock(); }
}

async function sign(secret: string, username: string) {
  // coturn's TURN REST protocol requires the base64 HMAC-SHA1 of the
  // complete, time-limited username. No user ID, room or session in it.
  const key = await crypto.subtle.importKey("raw", enc.encode(secret),
    { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(username)));
  return btoa(String.fromCharCode(...bytes));
}

export function handler(get: Get, fx: typeof fetch = fetch) {
  return async (req: Request) => {
    const origin = req.headers.get("origin") || "";
    const ok = originOk(origin, siteList(get("VOICE_ROUTE_ORIGINS"), get("WARMTH_ORIGINS")));
    const headers = new Headers({
      "Cache-Control": "private, no-store",
      "Vary": "Origin",
      "X-Content-Type-Options": "nosniff",
    });
    if (ok) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "authorization, apikey, x-client-info, content-type");
    }
    const reply = (status: number, body: object) =>
      Response.json({ v: 1, ok: status === 200, ...body }, { headers, status });
    const fail = (status: number, error: string) => reply(status, { error });
    if (!ok && (origin || req.method !== "GET")) return fail(403, "origin");
    if (req.method === "OPTIONS") return new Response(null, { headers, status: 204 });
    const config = settings(get);
    if (req.method === "GET") return reply(200, { ready: !!config });
    if (req.method !== "POST") return fail(405, "method");
    const authorization = req.headers.get("authorization") || "";
    if (authorization.length > 8192 || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/i.test(authorization))
      return fail(401, "auth");
    const body = await params(req);
    if (!body) return fail(400, "input");
    if (!config) return fail(503, "unconfigured");
    try {
      const signal = AbortSignal.timeout(4500);
      const send: typeof fetch = (url, init) => fx(url, { ...init, redirect: "error", signal });
      const user = await makeUserOf(get, send)(req);
      if (!user || user.exp <= Date.now()) return fail(401, "auth");
      const rpc = await send(config.base + "/rest/v1/rpc/warmth_link_voice_route", {
        method: "POST",
        headers: { authorization, apikey: config.apikey, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const grant = await rpc.json().catch(() => null);
      if (rpc.status === 401) return fail(401, "auth");
      if (rpc.status === 429 || /^LINK_RATE:/.test(grant?.message)) return fail(429, "rate");
      if (!rpc.ok) return rpc.status === 403 || /^LINK_/.test(grant?.message)
        ? fail(403, "denied") : fail(503, "unavailable");
      if (grant?.v !== 1 || typeof grant.ticket !== "string" || !uuid.test(grant.ticket) ||
          !Number.isSafeInteger(grant.issued) || Math.abs(grant.issued - Date.now() / 1000) > 15)
        return fail(503, "unavailable");
      const expires = grant.issued + lifetime;
      const username = expires + ":" + grant.ticket;
      return reply(200, { expires, urls: config.urls, username, credential: await sign(config.secret, username) });
    } catch { return fail(503, "unavailable"); }
  };
}
