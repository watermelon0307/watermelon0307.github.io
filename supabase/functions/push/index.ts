// 餘溫 WARMTH · 推播（Supabase Edge Function「push」）
//
// 餘溫的後端跑在頁面裡，頁面關掉就不會動。這支函式讓「餘溫關著也收得到 TA 的訊息」：
//   頁面開著時，把接下來 TA 會找妳的時間（只有時間、角色名字）排上來；到點由這裡送 Web Push「沈硯傳了一則訊息」；
//   妳點開餘溫時，TA 才在頁面裡把那則訊息說出來。**這裡沒有模型金鑰、不叫模型、不存對話內容。**
//
// 部署：Supabase 後台 → Edge Functions → 新增「push」貼上這個檔案，關掉 Enforce JWT Verification（登入在函式裡自己檢查）；
//       或 npx supabase functions deploy push --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
//       再到 SQL Editor 執行一次 supabase/sql/push.sql（資料表、每分鐘的排程、內部密語）。
//
// 路由（網址都是 …/functions/v1/push 後面接）：
//   GET    /push            → { ok, ready, vapidPublicKey }（看後端有沒有架好）
//   POST   /push/subscribe  登入 → { deviceId, subscription:{endpoint, keys:{p256dh, auth}} }
//   POST   /push/unsubscribe 登入 → { deviceId }（也清掉這台還沒送的）
//   PUT    /push/schedule   登入 → { deviceId, items:[{ id, at, kind, title, body, url, tag }] }：整批取代這台還沒送的
//   POST   /push/test       登入 → { deviceId }：現在送一則測試
//   POST   /push/tick       pg_cron 每分鐘叫（標頭 x-warmth-cron＝資料庫 Vault 裡的 warmth_cron_secret）：送到點的
//
// Secrets（全部選填；Supabase 自己會給 SUPABASE_URL 與服務金鑰）
//   VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY  想自己指定 VAPID 金鑰才填（base64url，和 web-push 的格式一樣）；沒填就第一次啟動時自己產生、存在資料庫
//   VAPID_SUBJECT                         預設 https://watermelon0307.github.io
//   PUSH_ORIGINS                          允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io
//   PUSH_HOSTS                            額外允許的推播服務主機（逗號分隔；開頭是 . 代表整個網域）
//   WARMTH_USERS（或 PUSH_USERS）          只讓這些帳號用（Supabase 使用者 id，逗號分隔）。沒填＝任何登入的帳號都能用（朋友也能用網頁版）
//
// 防灌爆（任何人都能註冊帳號，所以每個帳號都有上限）：每個帳號最多 10 台裝置的訂閱（多的刪最舊的）、
//   每台最多排 30 則；tick 一輪最多送 100 則（其餘下一分鐘再送）；推播服務回 401／403、或連續失敗 5 次的訂閱刪掉。
//   推播的 Topic 標頭不加密，所以只送雜湊（推播服務看不出是哪位角色、哪個 App）。

import { originOk, siteList } from "../_shared/origins.ts";
import { needsSecond } from "../_shared/second.ts";

const VERSION = 1;
const MAX_ITEMS = 30;
const MAX_AHEAD = 48 * 3600_000;          // 只收 48 小時內
const LATE_OK = 30 * 60_000;              // 到點後 30 分鐘內還沒送出去的照送；更久就算了
const KINDS = ["message", "call", "reminder", "nudge"];
const MAX_SUBS = 10;                      // 每個帳號最多幾台裝置的訂閱
const TICK_MAX = 100;                     // 一輪最多送幾則（函式有執行時間上限）
const MAX_FAILS = 5;                      // 連續失敗幾次就當作訂閱壞了
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

type Env = { get(k: string): string | undefined };
type Sub = { id: string; user_id: string; device_id: string; endpoint: string; p256dh: string; auth: string; fail_count?: number };
type Item = { id: string; at: number; kind: string; title: string; body: string; url: string; tag: string };

/* ---------------- base64url ---------------- */
export function b64u(buf: ArrayBuffer | Uint8Array): string {
  const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(s: string): Uint8Array {
  const t = String(s || "").replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}
const enc = new TextEncoder();
function cat(...parts: Uint8Array[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/* ---------------- Web Push 加密（RFC 8291，aes128gcm 內容編碼 RFC 8188） ---------------- */
async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}
type Ephemeral = { publicRaw: Uint8Array; privateKey: CryptoKey };
async function ephemeral(): Promise<Ephemeral> {
  const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  return { publicRaw: new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)), privateKey: kp.privateKey };
}
/** 測試用：用固定的金鑰（RFC 8291 附錄 A） */
export async function ephemeralFrom(publicB64: string, privateB64: string): Promise<Ephemeral> {
  const pub = unb64u(publicB64);
  const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: privateB64, ext: true };
  const privateKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  return { publicRaw: pub, privateKey };
}
/** 把一則推播的內容加密給這個訂閱：回傳 HTTP 本文（標頭＋密文） */
export async function encrypt(plain: Uint8Array, p256dhB64: string, authB64: string, opt: { as?: Ephemeral; salt?: Uint8Array; rs?: number } = {}): Promise<Uint8Array> {
  const ua = unb64u(p256dhB64), authSecret = unb64u(authB64);
  if (ua.length !== 65 || ua[0] !== 4) throw new Error("bad p256dh");
  if (authSecret.length < 16) throw new Error("bad auth");
  const as = opt.as || await ephemeral();
  const salt = opt.salt || crypto.getRandomValues(new Uint8Array(16));
  const rs = opt.rs || 4096;
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(authSecret, ecdh);
  const keyInfo = cat(enc.encode("WebPush: info\0"), ua, as.publicRaw, new Uint8Array([1]));
  const ikm = await hmac(prkKey, keyInfo);
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  if (plain.length + 1 + 16 > rs) throw new Error("payload too big");
  const padded = cat(plain, new Uint8Array([2]));   // 只有一段：結尾分隔字元 0x02
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, key, padded));
  const head = new Uint8Array(16 + 4 + 1);
  head.set(salt, 0);
  new DataView(head.buffer).setUint32(16, rs, false);
  head[20] = as.publicRaw.length;
  return cat(head, as.publicRaw, ct);
}

/* ---------------- VAPID（RFC 8292） ---------------- */
export type Vapid = { publicKey: string; privateKey: string; subject: string; sign?: CryptoKey };
export async function vapidSigner(v: Vapid): Promise<CryptoKey> {
  if (v.sign) return v.sign;
  const pub = unb64u(v.publicKey);
  if (pub.length !== 65) throw new Error("VAPID 公鑰格式不對");
  const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: v.privateKey, ext: true };
  v.sign = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return v.sign;
}
export async function vapidHeader(v: Vapid, endpoint: string, nowMs: number): Promise<string> {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(nowMs / 1000) + 3600, sub: v.subject })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await vapidSigner(v), enc.encode(head + "." + body)));
  return "vapid t=" + head + "." + body + "." + b64u(sig) + ", k=" + v.publicKey;
}
export async function newVapid(subject: string): Promise<Vapid> {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey) as JsonWebKey;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  return { publicKey: b64u(raw), privateKey: String(jwk.d), subject };
}

/* ---------------- 檢查（給測試也用） ---------------- */
export function pushHostOk(endpoint: string, extra: string[] = []): boolean {
  let u: URL;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== "https:") return false;
  const h = u.hostname.toLowerCase();
  if (PUSH_HOSTS.some((re) => re.test(h))) return true;
  return extra.some((e) => e && (e.startsWith(".") ? h.endsWith(e) || h === e.slice(1) : h === e));
}
/** 頁面送來的排程項目：只收規定的欄位與長度，網址只能是站內路徑 */
export function cleanItems(raw: unknown, nowMs: number): { items: Item[]; dropped: number } | { error: string } {
  if (!Array.isArray(raw)) return { error: "items 要是陣列" };
  if (raw.length > MAX_ITEMS) return { error: "一次最多排 " + MAX_ITEMS + " 則" };
  const items: Item[] = [];
  let dropped = 0;
  const seen = new Set<string>();
  for (const r of raw as Record<string, unknown>[]) {
    if (!r || typeof r !== "object") { dropped++; continue; }
    const id = String(r.id || "").slice(0, 80);
    const at = Number(r.at);
    const kind = String(r.kind || "message");
    const title = String(r.title || "餘溫");
    const body = String(r.body || "");
    let url = String(r.url || "/");
    const tag = String(r.tag || "").slice(0, 64);
    if (!/^[\w.:-]{1,80}$/.test(id) || seen.has(id)) { dropped++; continue; }
    if (!Number.isFinite(at) || at < nowMs - 5 * 60_000 || at > nowMs + MAX_AHEAD) { dropped++; continue; }
    if (!KINDS.includes(kind)) { dropped++; continue; }
    if ([...title].length > 60 || [...body].length > 120 || !body.trim()) { dropped++; continue; }
    if (!/^\/(?!\/)[^\s\\]*$/.test(url)) url = "/";
    seen.add(id);
    items.push({ id, at, kind, title, body, url: url.slice(0, 300), tag });
  }
  return { items, dropped };
}

/** 推播的 Topic 標頭（不加密）：tag 的 SHA-256 取 base64url 前 22 字，推播服務看不出原本的字 */
export async function topicOf(tag: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("warmth-topic:" + tag)));
  return b64u(d).slice(0, 22);
}

/* ============================================================ */
export function makeHandler(env: Env, fx: typeof fetch = fetch, opt: { now?: () => number } = {}) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const now = opt.now || (() => Date.now());
  const tokens = new Map<string, { uid: string; exp: number }>();
  const usage = new Map<string, number[]>();
  const st: { vapid: Vapid | null; vapidErr: string; cronOk: { s: string; exp: number } | null } = { vapid: null, vapidErr: "", cronOk: null };

  const allowed = (o: string) => originOk(o, siteList(get("PUSH_ORIGINS"), get("WARMTH_ORIGINS")));   // 網站＋App（capacitor://localhost、https://localhost）＋本機測試：_shared/origins.ts
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  const fail = (req: Request, status: number, code: string, error: string) => json(req, status, { ok: false, code, error });

  function keyFrom(name: string): string {
    try { const m = JSON.parse(get(name) || "{}"); const k = m && (m.default || Object.values(m)[0]); return typeof k === "string" ? k : ""; } catch { return ""; }
  }
  const base = () => get("SUPABASE_URL").replace(/\/+$/, "");
  const secret = () => keyFrom("SUPABASE_SECRET_KEYS") || get("SUPABASE_SERVICE_ROLE_KEY");
  const publishable = () => keyFrom("SUPABASE_PUBLISHABLE_KEYS") || get("SUPABASE_ANON_KEY");
  const dbReady = () => !!(base() && secret());
  /** WARMTH_USERS／PUSH_USERS 有填就只讓名單上的帳號用 */
  const userOk = (uid: string) => {
    const l = (get("PUSH_USERS") || get("WARMTH_USERS")).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    return !l.length || l.includes(String(uid).toLowerCase());
  };

  /* --- 資料庫（PostgREST，用服務金鑰；資料表開了 RLS 而且沒有任何 policy，瀏覽器碰不到） --- */
  async function db(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<{ ok: boolean; status: number; data: any }> {
    const key = secret();
    const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
    if (/^eyJ/.test(key)) h.Authorization = "Bearer " + key;   // 舊式 service_role（JWT）；新式 sb_secret_ 只放 apikey
    if (init.prefer) h.Prefer = init.prefer;
    let r: Response;
    try { r = await fx(base() + "/rest/v1/" + path, { method: init.method || "GET", headers: h, body: init.body === undefined ? undefined : JSON.stringify(init.body) }); } catch (e) { return { ok: false, status: 0, data: { message: String((e as Error)?.message || e) } }; }
    const t = await r.text().catch(() => "");
    let data: any = null;
    try { data = t ? JSON.parse(t) : null; } catch { data = t; }
    return { ok: r.ok, status: r.status, data };
  }
  const q = encodeURIComponent;
  const iso = (ms: number) => new Date(ms).toISOString();

  /* --- VAPID 金鑰：Secrets → 資料庫 → 自己產生一組存進資料庫（私鑰只在 Supabase） --- */
  async function vapid(): Promise<Vapid | null> {
    if (st.vapid) return st.vapid;
    const subject = get("VAPID_SUBJECT") || "https://watermelon0307.github.io";
    if (get("VAPID_PUBLIC_KEY") && get("VAPID_PRIVATE_KEY")) { st.vapid = { publicKey: get("VAPID_PUBLIC_KEY"), privateKey: get("VAPID_PRIVATE_KEY"), subject }; return st.vapid; }
    if (!dbReady()) { st.vapidErr = "函式拿不到 Supabase 的服務金鑰"; return null; }
    const read = async () => {
      const r = await db("warmth_kv?k=eq.vapid&select=v");
      if (!r.ok) throw new Error(r.status === 404 || /warmth_kv|42P01|PGRST205/.test(JSON.stringify(r.data)) ? "no_tables" : "db " + r.status);
      const v = Array.isArray(r.data) && r.data[0] && r.data[0].v;
      return v && v.publicKey && v.privateKey ? v : null;
    };
    try {
      let v = await read();
      if (!v) {
        const fresh = await newVapid(subject);
        await db("warmth_kv", { method: "POST", body: { k: "vapid", v: { publicKey: fresh.publicKey, privateKey: fresh.privateKey, createdAt: iso(now()) } }, prefer: "resolution=ignore-duplicates,return=minimal" });
        v = await read();   // 兩個請求同時產生時，以先存進去的那一組為準
      }
      if (!v) throw new Error("存不進 VAPID 金鑰");
      st.vapid = { publicKey: v.publicKey, privateKey: v.privateKey, subject };
      st.vapidErr = "";
      return st.vapid;
    } catch (e) {
      st.vapidErr = String((e as Error).message || e) === "no_tables" ? "還沒建資料表：到 SQL Editor 執行 supabase/sql/push.sql" : "讀不到 VAPID 金鑰：" + String((e as Error).message || e).slice(0, 120);
      return null;
    }
  }

  /* --- 登入（跟 ocr 一樣，向 Supabase Auth 確認） --- */
  // fresh：不用五分鐘內查過的結果，現在就問一次
  async function userOf(req: Request, fresh = false): Promise<string | null> {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (!m) return null;
    const token = m[1].trim();
    const hit = tokens.get(token);
    if (!fresh && hit && hit.exp > now()) return hit.uid;
    const apikey = publishable() || req.headers.get("apikey") || "";
    if (!base() || !apikey) return null;
    let r: Response;
    try { r = await fx(base() + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey } }); } catch { return null; }
    if (!r.ok) { if (r.status < 500) tokens.delete(token); return null; }
    const u = await r.json().catch(() => null);
    if (!u || !u.id || needsSecond(u, token)) return null;
    if (tokens.size > 500) tokens.clear();
    tokens.set(token, { uid: String(u.id), exp: now() + 5 * 60_000 });
    return String(u.id);
  }
  // 這是哪一次登入（憑證的簽章已經由 /auth/v1/user 驗過，這裡只讀欄位）：在「登入裝置」登出那一台時，資料庫才知道要停哪一個（20270505）
  function sessionOf(req: Request): string | null {
    try { const s = String(JSON.parse(atob((req.headers.get("authorization") || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).session_id || ""); return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s) ? s : null; } catch { return null; }
  }
  function limited(uid: string, perMin = 30) {
    const t = now(), a = (usage.get(uid) || []).filter((x) => t - x < 60_000);
    if (a.length >= perMin) return true;
    a.push(t); usage.set(uid, a);
    if (usage.size > 2000) usage.clear();
    return false;
  }

  /* --- 送一則 --- */
  async function send(sub: Sub, msg: Record<string, unknown>, o: { ttl?: number; urgency?: string; topic?: string } = {}): Promise<{ ok: boolean; status: number; gone: boolean; text?: string }> {
    const v = await vapid();
    if (!v) return { ok: false, status: 0, gone: false, text: st.vapidErr };
    let body: Uint8Array;
    try { body = await encrypt(enc.encode(JSON.stringify(msg)), sub.p256dh, sub.auth); } catch (e) { return { ok: false, status: 0, gone: true, text: "訂閱的金鑰壞了：" + String((e as Error).message) }; }
    const headers: Record<string, string> = { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(o.ttl ?? 4 * 3600), Urgency: o.urgency || "normal", Authorization: await vapidHeader(v, sub.endpoint, now()) };
    // Topic 標頭不加密：只送雜湊，同一個 tag 一樣會取代舊的那則，但推播服務看不出是誰、哪個 App
    if (o.topic) headers.Topic = await topicOf(String(o.topic));
    let r: Response;
    try { r = await fx(sub.endpoint, { method: "POST", headers, body }); } catch (e) { return { ok: false, status: 0, gone: false, text: String((e as Error).message || e) }; }
    const text = r.ok ? "" : (await r.text().catch(() => "")).slice(0, 200);
    // 404／410＝訂閱沒了；401／403＝這個訂閱不認我們的 VAPID 金鑰（或被推播服務封了），重送也不會好
    return { ok: r.ok, status: r.status, gone: r.status === 404 || r.status === 410 || r.status === 401 || r.status === 403, text };
  }
  async function afterSend(sub: Sub, r: { ok: boolean; gone: boolean }) {
    const fails = (Number(sub.fail_count) || 0) + 1;
    if (r.gone || (!r.ok && fails >= MAX_FAILS)) { await db("warmth_push_subs?id=eq." + q(sub.id), { method: "DELETE" }); return; }
    if (r.ok) await db("warmth_push_subs?id=eq." + q(sub.id), { method: "PATCH", body: { last_ok_at: iso(now()), fail_count: 0 } });
    else await db("warmth_push_subs?id=eq." + q(sub.id), { method: "PATCH", body: { fail_count: fails } });
    sub.fail_count = r.ok ? 0 : fails;
  }
  const wire = (row: { id: string; kind: string; title: string; body: string; url?: string | null; tag?: string | null; due_at?: string }) =>
    ({ v: 1, id: row.id.split(":").pop(), kind: row.kind, title: row.title, body: row.body, url: row.url || "/", tag: row.tag || "", at: row.due_at ? Date.parse(row.due_at) : now() });

  /* --- 排程：pg_cron 每分鐘叫一次 --- */
  async function cronOk(given: string): Promise<boolean> {
    if (!given || given.length < 16) return false;
    if (st.cronOk && st.cronOk.exp > now()) return st.cronOk.s === given;
    const r = await db("rpc/warmth_cron_ok", { method: "POST", body: { s: given } });
    if (r.ok && r.data === true) { st.cronOk = { s: given, exp: now() + 10 * 60_000 }; return true; }
    return false;
  }
  async function tick() {
    const t = now();
    // 太久沒送出去的就不送了（例如函式停過）：標成取消
    await db("warmth_push_queue?sent_at=is.null&cancelled_at=is.null&due_at=lt." + q(iso(t - LATE_OK)), { method: "PATCH", body: { cancelled_at: iso(t) }, prefer: "return=minimal" });
    // 一輪最多送 TICK_MAX 則（每則都要加密簽章，函式有執行時間上限）：先挑最早到點的幾筆 id，
    // 再「認領」那幾筆（把 sent_at 填上，只拿回真的被自己改到的），兩個 tick 重疊也不會送兩次；沒挑到的下一分鐘再送
    const pick = await db("warmth_push_queue?sent_at=is.null&cancelled_at=is.null&due_at=lte." + q(iso(t)) + "&select=id&order=due_at.asc&limit=" + TICK_MAX);
    if (!pick.ok) return { ok: false, error: "db " + pick.status };
    const ids: string[] = (Array.isArray(pick.data) ? pick.data : []).map((x: any) => String(x.id));
    if (!ids.length) return { ok: true, due: 0, sent: 0, failed: 0, gone: 0, nosub: 0 };
    const c = await db("warmth_push_queue?id=in.(" + q(ids.map((x) => '"' + x.replace(/"/g, "") + '"').join(",")) + ")&sent_at=is.null&cancelled_at=is.null", { method: "PATCH", body: { sent_at: iso(t) }, prefer: "return=representation" });
    if (!c.ok) return { ok: false, error: "db " + c.status };
    const rows: any[] = Array.isArray(c.data) ? c.data : [];
    let sent = 0, failed = 0, gone = 0, nosub = 0;
    const subsCache = new Map<string, Sub[]>();
    for (const row of rows) {
      const key = row.user_id + "|" + (row.device_id || "");
      let subs = subsCache.get(key);
      if (!subs) {
        const r = await db("warmth_push_subs?user_id=eq." + q(row.user_id) + (row.device_id ? "&device_id=eq." + q(row.device_id) : "") + "&select=id,user_id,device_id,endpoint,p256dh,auth,fail_count&order=created_at.desc&limit=" + MAX_SUBS);
        subs = r.ok && Array.isArray(r.data) ? r.data : [];
        subsCache.set(key, subs);
      }
      if (!subs.length) { nosub++; continue; }
      for (const s of subs) {
        if (Number(s.fail_count) >= MAX_FAILS) continue;   // 這一輪已經刪掉了
        const res = await send(s, wire(row), { ttl: row.kind === "message" || row.kind === "nudge" ? 4 * 3600 : 1800, urgency: row.kind === "call" || row.kind === "reminder" ? "high" : "normal", topic: row.tag || "" });
        if (res.ok) sent++; else if (res.gone) gone++; else failed++;
        if (!res.ok) console.error("[push] send", res.status, res.text);
        await afterSend(s, res);
      }
    }
    return { ok: true, due: rows.length, sent, failed, gone, nosub, more: ids.length >= TICK_MAX };
  }

  function route(req: Request): string {
    const p = new URL(req.url).pathname;
    const m = /\/push(\/[a-z]*)?\/?$/.exec(p);
    return m ? (m[1] || "") : "";
  }
  async function body(req: Request): Promise<any> {
    const len = Number(req.headers.get("content-length") || 0);
    if (len > 65536) return null;
    try { return await req.json(); } catch { return null; }
  }
  const devOk = (d: unknown) => typeof d === "string" && /^[\w-]{6,64}$/.test(d);

  return async function handler(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const r = route(req);
    if (req.method === "GET" && r === "") {
      const v = await vapid();
      return json(req, 200, { ok: true, v: VERSION, ready: !!v, vapidPublicKey: v ? v.publicKey : "", why: v ? "" : st.vapidErr });
    }
    if (r === "/tick" && req.method === "POST") {
      if (!dbReady()) return fail(req, 503, "no_db", "函式拿不到 Supabase 的服務金鑰");
      if (!(await cronOk(req.headers.get("x-warmth-cron") || ""))) return fail(req, 401, "cron", "排程密語不對");
      return json(req, 200, await tick());
    }
    if (!["/subscribe", "/unsubscribe", "/schedule", "/test"].includes(r)) return fail(req, 404, "route", "沒有這個路徑");
    if (!(r === "/schedule" ? req.method === "PUT" || req.method === "POST" : req.method === "POST")) return fail(req, 405, "method", "方法不對");
    if (!dbReady()) return fail(req, 503, "no_db", "推播後端還沒設定好");
    const uid = await userOf(req, r === "/subscribe");   // 開了通知就會一直收到：剛在別台被登出的，五分鐘內也不能再開
    if (!uid) return fail(req, 401, "auth", "請先登入餘溫");
    if (r !== "/unsubscribe" && !userOk(uid)) return fail(req, 403, "not_allowed", "這個推播後端只開放給指定的帳號");
    if (limited(uid)) return fail(req, 429, "rate", "太頻繁了，等一下再試");
    const b = await body(req);
    if (!b || typeof b !== "object") return fail(req, 400, "body", "內容看不懂");
    if (!devOk(b.deviceId)) return fail(req, 400, "device", "裝置代號不對");
    const dev = String(b.deviceId);

    if (r === "/subscribe") {
      const s = b.subscription || {};
      const endpoint = String(s.endpoint || ""), p256dh = String((s.keys && s.keys.p256dh) || ""), auth = String((s.keys && s.keys.auth) || "");
      const extra = get("PUSH_HOSTS").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
      if (!pushHostOk(endpoint, extra)) return fail(req, 400, "endpoint_host", "這個瀏覽器的推播服務還沒驗證過，先不送");
      try { if (unb64u(p256dh).length !== 65 || unb64u(auth).length < 16) throw new Error("x"); } catch { return fail(req, 400, "keys", "推播金鑰格式不對"); }
      if (!(await vapid())) return fail(req, 503, "not_ready", st.vapidErr || "推播後端還沒準備好");
      await db("warmth_push_subs?endpoint=eq." + q(endpoint), { method: "DELETE" });   // 同一個推播網址只留一筆（換帳號登入時搬過來）
      const row = { user_id: uid, device_id: dev, endpoint, p256dh, auth, ua: String(req.headers.get("user-agent") || "").slice(0, 200), fail_count: 0 }, sid = sessionOf(req);
      const put = (b: Record<string, unknown>) => db("warmth_push_subs?on_conflict=user_id,device_id", { method: "POST", body: b, prefer: "resolution=merge-duplicates,return=minimal" });
      let w = await put({ ...row, session_id: sid });
      if (w.status === 400) w = await put(row);   // 資料庫還沒有 session_id 這一欄
      if (!w.ok) return fail(req, 502, "db", "存不進訂閱（" + w.status + "）");
      // 每個帳號最多 MAX_SUBS 台：多的刪最舊的（還沒送的排程一起刪）
      const all = await db("warmth_push_subs?user_id=eq." + q(uid) + "&select=id,device_id,created_at&order=created_at.desc");
      const old = (all.ok && Array.isArray(all.data) ? all.data : []).filter((x: any) => x.device_id !== dev).slice(MAX_SUBS - 1);
      for (const x of old) {
        await db("warmth_push_queue?user_id=eq." + q(uid) + "&device_id=eq." + q(String(x.device_id)) + "&sent_at=is.null", { method: "DELETE" });
        await db("warmth_push_subs?id=eq." + q(String(x.id)), { method: "DELETE" });
      }
      return json(req, 200, { ok: true, removed: old.length });
    }
    if (r === "/unsubscribe") {
      await db("warmth_push_queue?user_id=eq." + q(uid) + "&device_id=eq." + q(dev) + "&sent_at=is.null", { method: "DELETE" });
      const d = await db("warmth_push_subs?user_id=eq." + q(uid) + "&device_id=eq." + q(dev), { method: "DELETE" });
      return d.ok ? json(req, 200, { ok: true }) : fail(req, 502, "db", "沒有刪掉（" + d.status + "）");
    }
    if (r === "/schedule") {
      const c = cleanItems(b.items, now());
      if ("error" in c) return fail(req, 400, "items", c.error);
      const pre = uid + ":" + dev + ":";
      const del = await db("warmth_push_queue?user_id=eq." + q(uid) + "&device_id=eq." + q(dev) + "&sent_at=is.null", { method: "DELETE" });
      if (!del.ok) return fail(req, 502, "db", "排程沒有更新（" + del.status + "）");
      let items = c.items;
      if (items.length) {
        // 同一則已經送過了（同 id、同時間）就不要再排一次
        const ids = items.map((x) => '"' + pre + x.id + '"').join(",");
        const done = await db("warmth_push_queue?id=in.(" + q(ids) + ")&sent_at=not.is.null&select=id,due_at");
        const sent = new Set((done.ok && Array.isArray(done.data) ? done.data : []).map((x: any) => x.id + "@" + Date.parse(x.due_at)));
        items = items.filter((x) => !sent.has(pre + x.id + "@" + x.at));
        if (items.length) {
          const rows = items.map((x) => ({ id: pre + x.id, user_id: uid, device_id: dev, kind: x.kind, title: x.title, body: x.body, url: x.url, tag: x.tag || null, due_at: iso(x.at), sent_at: null, cancelled_at: null }));
          const w = await db("warmth_push_queue?on_conflict=id", { method: "POST", body: rows, prefer: "resolution=merge-duplicates,return=minimal" });
          if (!w.ok) return fail(req, 502, "db", "排程沒有存進去（" + w.status + "）");
        }
      }
      // 順便記下這台現在是哪一次登入：重新登入過，編號就換了
      const mine = "warmth_push_subs?user_id=eq." + q(uid) + "&device_id=eq." + q(dev) + "&select=id", sid = sessionOf(req);
      let s = sid ? await db(mine, { method: "PATCH", body: { session_id: sid }, prefer: "return=representation" }) : null;
      if (!s || !s.ok) s = await db(mine);
      return json(req, 200, { ok: true, scheduled: items.length, dropped: c.dropped, subscribed: !!(s.ok && Array.isArray(s.data) && s.data.length) });
    }
    // /test
    const s = await db("warmth_push_subs?user_id=eq." + q(uid) + "&device_id=eq." + q(dev) + "&select=id,user_id,device_id,endpoint,p256dh,auth,fail_count");
    const sub = s.ok && Array.isArray(s.data) ? s.data[0] : null;
    if (!sub) return fail(req, 404, "no_sub", "這台裝置還沒開通知");
    const res = await send(sub, { v: 1, id: "test", kind: "message", title: "餘溫", body: "通知設定好了。TA 之後會在這裡找妳", url: "/", tag: "yw-test", at: now() }, { ttl: 600, urgency: "high", topic: "yw-test" });
    await afterSend(sub, res);
    return res.ok ? json(req, 200, { ok: true }) : fail(req, 502, res.gone ? "gone" : "send", res.gone ? "這台裝置的訂閱失效了，請重新開通知" : "推播服務沒有收下（" + res.status + "）");
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
