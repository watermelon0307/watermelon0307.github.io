// 餘溫 WARMTH · 手機號／微信／QQ 登入（Supabase Edge Function「auth」）
//
// 郵箱登入由 Supabase Auth 自己處理。這支函式補上另外三種，登入後拿到的是**同一種 Supabase 登入狀態**，
// 其他函式（官方對話、推播、收件匣…）不用改：
//   手機號（中國 +86、香港 +852、台灣 +886）：這裡產生驗證碼、叫簡訊商送出、核對。
//   微信、QQ：標準 OAuth 2.0（只用官方文件裡的介面）。可以「在這台裝置跳轉」，也可以「用手機掃電腦上的 QR Code」。
// 核對成功後：用服務金鑰找到（或建立）帳號 → 產生一次性的登入憑證（token_hash）→ 網頁用 supabase.auth.verifyOtp 換成登入狀態。
// **瀏覽器拿不到任何金鑰；微信／QQ 的 access token 用完就丟，不存。**
//
// 部署：npx supabase functions deploy auth --project-ref <專案> --no-verify-jwt
//       再到 SQL Editor 執行一次 supabase/sql/auth.sql。步驟與各家申請方式見同資料夾的 README.md。
//
// 路由（網址都是 …/functions/v1/auth 後面接）：
//   GET  /                 → { ok, ready, phone:{regions}, wechat:{on,qr}, qq:{on,qr}, captcha }（開了哪些登入方式）
//   POST /phone/send       { phone, captcha? } → { ok, cooldown, expiresIn }
//   POST /phone/verify     { phone, code, link? } → { ok, token_hash, isNew, user } ；link＝true 且帶登入憑證＝綁定到目前帳號
//   POST /oauth/start      { provider:'wechat'|'qq', returnTo, link? } → { ok, ticket, url, qrcode_content?, expiresIn }
//   GET  /oauth/go?s=&d=   使用者的瀏覽器（或掃碼的手機）從這裡被帶去微信／QQ
//   GET  /oauth/cb/<provider>?code=&state=   微信／QQ 帶使用者回來
//   POST /oauth/confirm    { confirm, ok }  掃碼的手機按「確認登入／取消」
//   POST /oauth/check      { ticket, grant? } → { status:'pending'|'scanned'|'success'|'expired', token_hash?, isNew?, user?, linked? }
//   GET  /identities       登入 → { ok, email, items:[{ provider, label, created_at }] }
//   POST /unlink           登入 → { provider }（至少要留一種登入方式）
//
// Secrets（Supabase 自己會給 SUPABASE_URL 與服務金鑰；其餘沒填的登入方式就是「沒開」，GET / 會照實回報）
//   AUTH_ORIGINS            允許哪些網站呼叫、登入後可以回到哪些網站（逗號分隔），預設 https://watermelon0307.github.io
//   AUTH_SITE               顯示「確認登入／出錯了」那一頁的網站，預設取 AUTH_ORIGINS 的第一個（頁面是 /auth-return.html）
//   AUTH_PUBLIC_BASE        這支函式對外的網址（有自己的網域時填），預設 <SUPABASE_URL>/functions/v1/auth
//   AUTH_EMAIL_DOMAIN       沒有郵箱的帳號在 Supabase 裡用的內部信箱網域（不會寄信），預設 id.warmth.invalid
//   AUTH_PEPPER             驗證碼雜湊用的密語（選填；沒填用服務金鑰導出）
//   AUTH_PHONE_REGIONS      開放的區碼，預設 86,852,886
//   SMS_ROUTE               哪個區碼用哪家簡訊商，例：86:aliyun,852:twilio,886:twilio；沒寫的區碼用 SMS_PROVIDER
//   SMS_PROVIDER            aliyun｜tencent｜twilio｜log（log＝不送簡訊，只寫在函式紀錄裡，測試用）
//   SMS_DAILY_MAX           全站一天最多發幾則（預設 500）
//   阿里雲：ALIYUN_ACCESS_KEY_ID、ALIYUN_ACCESS_KEY_SECRET、ALIYUN_SMS_SIGN、ALIYUN_SMS_TEMPLATE
//           （港台另有簽名／範本就填 ALIYUN_SMS_SIGN_INTL、ALIYUN_SMS_TEMPLATE_INTL；範本變數名預設 code，可用 ALIYUN_SMS_PARAM 改）
//   騰訊雲：TENCENT_SECRET_ID、TENCENT_SECRET_KEY、TENCENT_SMS_APPID、TENCENT_SMS_SIGN、TENCENT_SMS_TEMPLATE
//           （港台：TENCENT_SMS_TEMPLATE_INTL、TENCENT_SMS_SIGN_INTL；範本有第二個變數「幾分鐘」就設 TENCENT_SMS_PARAMS=code,minutes）
//   Twilio： TWILIO_ACCOUNT_SID、TWILIO_AUTH_TOKEN，以及 TWILIO_FROM 或 TWILIO_MESSAGING_SERVICE_SID
//   TURNSTILE_SITE_KEY / TURNSTILE_SECRET   Cloudflare Turnstile 人機驗證（選填；填了發簡訊前要先過）
//   微信：WECHAT_WEB_APPID、WECHAT_WEB_SECRET（開放平台「網站應用」，電腦掃碼）；WECHAT_MP_APPID、WECHAT_MP_SECRET（服務號，在微信裡打開）
//   QQ：  QQ_APPID、QQ_APPKEY（QQ 互聯）
//
// 防濫發：同一個手機號 60 秒一則、一小時 5 則、一天 10 則；同一個 IP 一小時 10 則、一天 30 則；全站一天 SMS_DAILY_MAX 則。
//   驗證碼 5 分鐘有效、只存雜湊、錯 5 次作廢、用過就刪。檢查和寫入在資料庫同一個交易裡（warmth_auth_otp_issue）。
// 防「別人把他的 QR Code／連結丟給你」：
//   同一台裝置的跳轉——登入完成後，一次性憑證只會回到**完成授權的那個瀏覽器**；發起的人光有 ticket 換不到登入。
//   另一台裝置掃碼——掃碼的手機上會看到「哪一台裝置想登入你的帳號」，要自己按「確認登入」才算。

const VERSION = 1;
const OTP_TTL = 300, OTP_MAX_TRIES = 5, COOLDOWN = 60;
const LIMIT = { phoneHour: 5, phoneDay: 10, ipHour: 10, ipDay: 30 };
const TICKET_SHOW = 300;                  // QR Code 顯示多久（秒）
const TICKET_TTL = 600;                   // 整個登入流程最久多久（秒）
const REGIONS: Record<string, { re: RegExp; name: string }> = {
  "86": { re: /^1[3-9]\d{9}$/, name: "中國" },
  "852": { re: /^[4-9]\d{7}$/, name: "香港" },
  "886": { re: /^9\d{8}$/, name: "台灣" },
};

type Env = { get(k: string): string | undefined };
type Profile = { subjects: string[]; nick: string; avatar: string; label: string };

/* ================= 可以單獨測的小工具 ================= */
const te = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("");
export async function sha256hex(s: string): Promise<string> { return hex(await crypto.subtle.digest("SHA-256", te.encode(s))); }
async function hmacRaw(algo: "SHA-1" | "SHA-256", key: Uint8Array | string, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? te.encode(key) : key, { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, te.encode(data)));
}
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
export function randToken(bytes = 24): string { return b64(crypto.getRandomValues(new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
export function randCode(): string { const v = crypto.getRandomValues(new Uint32Array(1))[0]; return String(v % 1000000).padStart(6, "0"); }

/** 把使用者輸入的手機號整理成 E.164；只收開放的區碼，而且要像那個地區的手機號 */
export function normPhone(raw: unknown, regions: string[] = ["86", "852", "886"]): { phone: string; region: string } | { error: string } {
  let s = String(raw ?? "").trim().replace(/[\s().\-]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (!/^\+?\d{6,16}$/.test(s)) return { error: "format" };
  let region = "", nat = "";
  if (s.startsWith("+")) {
    const d = s.slice(1);
    region = ["886", "852", "86"].find((r) => d.startsWith(r)) || "";
    if (!region || !REGIONS[region]) return { error: "region" };
    nat = d.slice(region.length);
  } else if (/^09\d{8}$/.test(s)) { region = "886"; nat = s.slice(1); }
  else if (/^1[3-9]\d{9}$/.test(s)) { region = "86"; nat = s; }
  else if (/^[4-9]\d{7}$/.test(s)) { region = "852"; nat = s; }
  else return { error: "format" };
  if (region === "886" && /^09\d{8}$/.test(nat)) nat = nat.slice(1);   // +886 0912… → +886 912…
  if (!regions.includes(region)) return { error: "region" };
  if (!REGIONS[region].re.test(nat)) return { error: "format" };
  return { phone: "+" + region + nat, region };
}
export function maskPhone(phone: string): string {
  const m = /^\+(886|852|86)(\d+)$/.exec(phone);
  if (!m) return phone.slice(0, 4) + "****";
  const n = m[2];
  return "+" + m[1] + " " + n.slice(0, n.length > 8 ? 3 : 2) + "****" + n.slice(-(n.length > 8 ? 4 : 2));
}

/** 阿里雲 RPC 簽章（V1，HMAC-SHA1）。回傳要放進 Signature 參數的字串 */
export const rfc3986 = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
export async function aliyunSign(params: Record<string, string>, secret: string, method = "GET"): Promise<string> {
  const canon = Object.keys(params).sort().map((k) => rfc3986(k) + "=" + rfc3986(params[k])).join("&");
  return b64(await hmacRaw("SHA-1", secret + "&", method + "&" + rfc3986("/") + "&" + rfc3986(canon)));
}

/** 騰訊雲 API 3.0 簽章（TC3-HMAC-SHA256）。回傳 Authorization 標頭 */
export async function tc3Auth(o: { secretId: string; secretKey: string; service: string; host: string; payload: string; timestamp: number; contentType?: string; action?: string }): Promise<string> {
  const ct = o.contentType || "application/json; charset=utf-8";
  const date = new Date(o.timestamp * 1000).toISOString().slice(0, 10);
  const signed = o.action ? "content-type;host;x-tc-action" : "content-type;host";
  const canonHeaders = "content-type:" + ct + "\nhost:" + o.host + "\n" + (o.action ? "x-tc-action:" + o.action.toLowerCase() + "\n" : "");
  const canon = ["POST", "/", "", canonHeaders, signed, await sha256hex(o.payload)].join("\n");
  const scope = date + "/" + o.service + "/tc3_request";
  const toSign = ["TC3-HMAC-SHA256", String(o.timestamp), scope, await sha256hex(canon)].join("\n");
  const kDate = await hmacRaw("SHA-256", "TC3" + o.secretKey, date);
  const kService = await hmacRaw("SHA-256", kDate, o.service);
  const kSigning = await hmacRaw("SHA-256", kService, "tc3_request");
  return "TC3-HMAC-SHA256 Credential=" + o.secretId + "/" + scope + ", SignedHeaders=" + signed + ", Signature=" + hex(await hmacRaw("SHA-256", kSigning, toSign));
}

/** QQ 互聯的回應有三種樣子：JSON、callback( {...} );、a=1&b=2 */
export function parseLoose(text: string): Record<string, any> {
  const t = String(text || "").trim();
  const m = /^[\w$]*\s*\(\s*(\{[\s\S]*\})\s*\)\s*;?$/.exec(t);
  try { const v = JSON.parse(m ? m[1] : t); if (v && typeof v === "object") return v; } catch { /* 不是 JSON */ }
  const out: Record<string, string> = {};
  if (/^[\w%.\-]+=/.test(t)) for (const [k, v] of new URLSearchParams(t)) out[k] = v;
  return out;
}

/** 「哪一台裝置想登入」給人看的說法 */
export function deviceLabel(ua: string): string {
  const u = String(ua || "");
  const os = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac OS X|Macintosh/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "";
  const br = /MicroMessenger/.test(u) ? "微信" : /\bQQ\//.test(u) ? "QQ" : /Edg\//.test(u) ? "Edge" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "";
  return [os, br].filter(Boolean).join(" · ") || "另一台裝置";
}

/** 登入後要回去的網址：只接受名單上的網站；不合就回預設 */
export function safeReturn(raw: unknown, origins: string[], fallback: string): string {
  try {
    const u = new URL(String(raw || ""));
    const local = /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
    if ((u.protocol === "https:" || (local && u.protocol === "http:")) && (origins.includes(u.origin) || local) && !u.username && !u.password) { u.hash = ""; return u.toString().slice(0, 600); }
  } catch { /* 不是網址 */ }
  return fallback;
}

const cleanName = (s: unknown, max = 40) => String(s ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, max);
const cleanUrl = (s: unknown) => { const v = String(s ?? "").trim().replace(/^http:\/\//i, "https://"); return /^https:\/\/[\w.\-]+\/[^\s"'<>]*$/.test(v) && v.length <= 500 ? v : ""; };

/* ================= 主程式 ================= */
export function makeHandler(env: Env, fx: typeof fetch = fetch, opt: { now?: () => number; log?: (s: string) => void } = {}) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const now = opt.now || (() => Date.now());
  const log = opt.log || ((s: string) => console.log(s));
  const iso = (ms: number) => new Date(ms).toISOString();
  const q = encodeURIComponent;
  const tokens = new Map<string, { uid: string; exp: number }>();
  const hits = new Map<string, number[]>();

  const origins = () => (get("AUTH_ORIGINS") || "https://watermelon0307.github.io").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  const site = () => (get("AUTH_SITE") || origins()[0]).replace(/\/+$/, "");
  function allowed(origin: string) {
    if (!origin) return false;
    if (origins().includes(origin)) return true;
    return /^(http:\/\/(localhost|127\.0\.0\.1)(:\d+)?|capacitor:\/\/localhost|https:\/\/localhost)$/.test(origin);
  }
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  const fail = (req: Request, status: number, code: string, error: string, extra: Record<string, unknown> = {}) => json(req, status, { ok: false, code, error, ...extra });
  const redirect = (to: string) => new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

  function keyFrom(name: string): string {
    try { const m = JSON.parse(get(name) || "{}"); const k = m && (m.default || Object.values(m)[0]); return typeof k === "string" ? k : ""; } catch { return ""; }
  }
  const base = () => get("SUPABASE_URL").replace(/\/+$/, "");
  const secret = () => keyFrom("SUPABASE_SECRET_KEYS") || get("SUPABASE_SERVICE_ROLE_KEY");
  const publishable = () => keyFrom("SUPABASE_PUBLISHABLE_KEYS") || get("SUPABASE_ANON_KEY");
  const dbReady = () => !!(base() && secret());
  const pub = () => (get("AUTH_PUBLIC_BASE") || base() + "/functions/v1/auth").replace(/\/+$/, "");
  const mailDomain = () => (get("AUTH_EMAIL_DOMAIN") || "id.warmth.invalid").toLowerCase();
  const pepper = async () => get("AUTH_PEPPER") || await sha256hex("warmth-auth-pepper:" + secret());
  const codeHash = async (phone: string, code: string) => hex(await hmacRaw("SHA-256", await pepper(), phone + ":" + code));

  /* --- Supabase：資料表（PostgREST）與帳號（Auth admin），都用服務金鑰 --- */
  async function sb(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<{ ok: boolean; status: number; data: any }> {
    const key = secret();
    const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
    if (/^eyJ/.test(key)) h.Authorization = "Bearer " + key;   // 舊式 service_role（JWT）；新式 sb_secret_ 只放 apikey
    if (init.prefer) h.Prefer = init.prefer;
    let r: Response;
    try { r = await fx(base() + path, { method: init.method || "GET", headers: h, body: init.body === undefined ? undefined : JSON.stringify(init.body) }); } catch (e) { return { ok: false, status: 0, data: { message: String((e as Error)?.message || e) } }; }
    const t = await r.text().catch(() => "");
    let data: any = null;
    try { data = t ? JSON.parse(t) : null; } catch { data = t; }
    return { ok: r.ok, status: r.status, data };
  }
  const db = (path: string, init: { method?: string; body?: unknown; prefer?: string } = {}) => sb("/rest/v1/" + path, init);
  const rpc = (name: string, args: unknown) => sb("/rest/v1/rpc/" + name, { method: "POST", body: args });
  const admin = (path: string, init: { method?: string; body?: unknown } = {}) => sb("/auth/v1/admin/" + path, init);
  const noTables = (r: { status: number; data: any }) => r.status === 404 || /42P01|42883|PGRST20[25]/.test(JSON.stringify(r.data || ""));

  async function userOf(req: Request): Promise<string | null> {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (!m) return null;
    const token = m[1].trim();
    if (token.split(".").length !== 3) return null;         // 不是使用者的登入憑證（例如只帶了公開金鑰）
    const hit = tokens.get(token);
    if (hit && hit.exp > now()) return hit.uid;
    const apikey = publishable() || req.headers.get("apikey") || "";
    if (!base() || !apikey) return null;
    let r: Response;
    try { r = await fx(base() + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey } }); } catch { return null; }
    if (!r.ok) return null;
    const u = await r.json().catch(() => null);
    if (!u || !u.id) return null;
    if (tokens.size > 500) tokens.clear();
    tokens.set(token, { uid: String(u.id), exp: now() + 5 * 60_000 });
    return String(u.id);
  }
  /** 同一個來源在 windowMs 內最多 max 次（函式實例各算各的，只擋最粗的灌爆；簡訊的頻率在資料庫裡算） */
  function limited(key: string, max: number, windowMs = 60_000) {
    const t = now(), a = (hits.get(key) || []).filter((x) => t - x < windowMs);
    if (a.length >= max) { hits.set(key, a); return true; }
    a.push(t); hits.set(key, a);
    if (hits.size > 5000) hits.clear();
    return false;
  }
  const ipOf = (req: Request) => (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0] || "").trim().slice(0, 64);

  /* --- 開了哪些登入方式 --- */
  const smsReady = (p: string) =>
    p === "aliyun" ? !!(get("ALIYUN_ACCESS_KEY_ID") && get("ALIYUN_ACCESS_KEY_SECRET") && get("ALIYUN_SMS_SIGN") && get("ALIYUN_SMS_TEMPLATE"))
    : p === "tencent" ? !!(get("TENCENT_SECRET_ID") && get("TENCENT_SECRET_KEY") && get("TENCENT_SMS_APPID") && get("TENCENT_SMS_TEMPLATE"))
    : p === "twilio" ? !!(get("TWILIO_ACCOUNT_SID") && get("TWILIO_AUTH_TOKEN") && (get("TWILIO_FROM") || get("TWILIO_MESSAGING_SERVICE_SID")))
    : p === "log";
  function smsFor(region: string): string {
    const route: Record<string, string> = {};
    get("SMS_ROUTE").split(",").forEach((x) => { const [r, p] = x.split(":").map((y) => y.trim().toLowerCase()); if (r && p) route[r.replace(/^\+/, "")] = p; });
    const p = route[region] || get("SMS_PROVIDER").toLowerCase();
    return p && smsReady(p) ? p : "";
  }
  const openRegions = () => (get("AUTH_PHONE_REGIONS") || "86,852,886").split(",").map((x) => x.trim().replace(/^\+/, "")).filter((r) => REGIONS[r]);
  const liveRegions = () => openRegions().filter((r) => !!smsFor(r));
  const wx = () => ({ web: !!(get("WECHAT_WEB_APPID") && get("WECHAT_WEB_SECRET")), mp: !!(get("WECHAT_MP_APPID") && get("WECHAT_MP_SECRET")) });
  const qqOn = () => !!(get("QQ_APPID") && get("QQ_APPKEY"));
  const providerOn = (p: string) => (p === "wechat" ? wx().web || wx().mp : p === "qq" ? qqOn() : false);

  /* --- 簡訊 --- */
  async function sendSms(provider: string, phone: string, region: string, code: string): Promise<{ ok: boolean; detail: string }> {
    const minutes = String(Math.round(OTP_TTL / 60));
    const signal = (AbortSignal as any).timeout ? (AbortSignal as any).timeout(10_000) : undefined;
    try {
      if (provider === "log") { log("[auth] 測試模式沒有送簡訊：" + maskPhone(phone) + " 的驗證碼是 " + code); return { ok: true, detail: "log" }; }
      if (provider === "aliyun") {
        const intl = region !== "86";
        const p: Record<string, string> = {
          AccessKeyId: get("ALIYUN_ACCESS_KEY_ID"), Action: "SendSms", Format: "JSON", RegionId: get("ALIYUN_REGION") || "cn-hangzhou",
          PhoneNumbers: intl ? phone.slice(1) : phone.slice(3),
          SignName: (intl && get("ALIYUN_SMS_SIGN_INTL")) || get("ALIYUN_SMS_SIGN"),
          TemplateCode: (intl && get("ALIYUN_SMS_TEMPLATE_INTL")) || get("ALIYUN_SMS_TEMPLATE"),
          TemplateParam: JSON.stringify({ [get("ALIYUN_SMS_PARAM") || "code"]: code }),
          SignatureMethod: "HMAC-SHA1", SignatureNonce: randToken(16), SignatureVersion: "1.0", Timestamp: iso(now()).replace(/\.\d{3}Z$/, "Z"), Version: "2017-05-25",
        };
        p.Signature = await aliyunSign(p, get("ALIYUN_ACCESS_KEY_SECRET"));
        const r = await fx("https://" + (get("ALIYUN_SMS_HOST") || "dysmsapi.aliyuncs.com") + "/?" + Object.keys(p).map((k) => rfc3986(k) + "=" + rfc3986(p[k])).join("&"), { signal });
        const d = await r.json().catch(() => ({}));
        return { ok: r.ok && d.Code === "OK", detail: String(d.Code || r.status) + " " + String(d.Message || "").slice(0, 120) };
      }
      if (provider === "tencent") {
        const intl = region !== "86", host = "sms.tencentcloudapi.com", ts = Math.floor(now() / 1000);
        const params = (get("TENCENT_SMS_PARAMS") || "code").split(",").map((x) => (x.trim() === "minutes" ? minutes : code));
        const body: Record<string, unknown> = { PhoneNumberSet: [phone], SmsSdkAppId: get("TENCENT_SMS_APPID"), TemplateId: (intl && get("TENCENT_SMS_TEMPLATE_INTL")) || get("TENCENT_SMS_TEMPLATE"), TemplateParamSet: params };
        const sign = (intl && get("TENCENT_SMS_SIGN_INTL")) || (intl ? "" : get("TENCENT_SMS_SIGN"));
        if (sign) body.SignName = sign;
        const payload = JSON.stringify(body), ct = "application/json; charset=utf-8";
        const r = await fx("https://" + host + "/", { method: "POST", signal, body: payload, headers: {
          "Content-Type": ct, Host: host, "X-TC-Action": "SendSms", "X-TC-Version": "2021-01-11", "X-TC-Timestamp": String(ts),
          "X-TC-Region": get("TENCENT_SMS_REGION") || (intl ? "ap-singapore" : "ap-guangzhou"),
          Authorization: await tc3Auth({ secretId: get("TENCENT_SECRET_ID"), secretKey: get("TENCENT_SECRET_KEY"), service: "sms", host, payload, timestamp: ts, contentType: ct }),   // 只簽 content-type;host（和官方文件的範例一樣，測試裡逐字比對過）
        } });
        const d = await r.json().catch(() => ({}));
        const one = d && d.Response && Array.isArray(d.Response.SendStatusSet) ? d.Response.SendStatusSet[0] : null, err = d && d.Response && d.Response.Error;
        return { ok: !!one && one.Code === "Ok", detail: String((one && one.Code) || (err && err.Code) || r.status) + " " + String((one && one.Message) || (err && err.Message) || "").slice(0, 120) };
      }
      if (provider === "twilio") {
        const sid = get("TWILIO_ACCOUNT_SID");
        const text = (get("SMS_TEXT") || (region === "86" ? "【余温】验证码 {code}，{minutes} 分钟内有效。不是你本人操作请忽略。" : "【餘溫】驗證碼 {code}，{minutes} 分鐘內有效。不是你本人操作請忽略。")).replace("{code}", code).replace("{minutes}", minutes);
        const form = new URLSearchParams({ To: phone, Body: text });
        if (get("TWILIO_MESSAGING_SERVICE_SID")) form.set("MessagingServiceSid", get("TWILIO_MESSAGING_SERVICE_SID")); else form.set("From", get("TWILIO_FROM"));
        const r = await fx("https://api.twilio.com/2010-04-01/Accounts/" + q(sid) + "/Messages.json", { method: "POST", signal, body: form.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + btoa(sid + ":" + get("TWILIO_AUTH_TOKEN")) } });
        const d = await r.json().catch(() => ({}));
        return { ok: r.ok && !!d.sid, detail: String(d.code || r.status) + " " + String(d.message || d.status || "").slice(0, 120) };
      }
    } catch (e) { return { ok: false, detail: "fetch " + String((e as Error)?.message || e).slice(0, 120) }; }
    return { ok: false, detail: "no provider" };
  }

  async function captchaOk(token: string, ip: string): Promise<boolean> {
    if (!get("TURNSTILE_SECRET")) return true;
    if (!token || token.length > 2100) return false;
    try {
      const form = new URLSearchParams({ secret: get("TURNSTILE_SECRET"), response: token });
      if (ip) form.set("remoteip", ip);
      const r = await fx("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      const d = await r.json().catch(() => ({}));
      return !!d.success;
    } catch { return false; }
  }

  /* --- 帳號：找到或建立，再發一次性登入憑證 --- */
  const isInternalMail = (email: string) => String(email || "").toLowerCase().endsWith("@" + mailDomain());
  async function findIdentity(provider: string, subjects: string[]): Promise<{ subject: string; user_id: string }[] | null> {
    const list = subjects.map((s) => '"' + s.replace(/["\\]/g, "") + '"').join(",");
    const r = await db("warmth_auth_identities?provider=eq." + q(provider) + "&subject=in.(" + q(list) + ")&select=subject,user_id");
    return r.ok && Array.isArray(r.data) ? r.data : null;
  }
  /** 回傳 { uid, isNew } 或 { error }。linkUser 有值＝綁定到那個帳號（不建新帳號） */
  async function resolveUser(provider: string, pf: Profile, linkUser: string | null): Promise<{ uid: string; isNew: boolean } | { error: string }> {
    const found = await findIdentity(provider, pf.subjects);
    if (!found) return { error: "db" };
    const rows = (uid: string, subs: string[]) => subs.map((s) => ({ provider, subject: s, user_id: uid, label: pf.label || null, avatar: pf.avatar || null, last_login_at: iso(now()) }));
    const addMissing = async (uid: string) => {
      const miss = pf.subjects.filter((s) => !found.some((f) => f.subject === s));
      if (miss.length) await db("warmth_auth_identities", { method: "POST", body: rows(uid, miss), prefer: "resolution=ignore-duplicates,return=minimal" });
    };
    if (linkUser) {
      if (found.some((f) => f.user_id !== linkUser)) return { error: "taken" };
      await addMissing(linkUser);
      return { uid: linkUser, isNew: false };
    }
    if (found.length) {
      const uid = found[0].user_id;
      await addMissing(uid);
      await db("warmth_auth_identities?provider=eq." + q(provider) + "&user_id=eq." + q(uid), { method: "PATCH", body: { last_login_at: iso(now()), ...(pf.label ? { label: pf.label } : {}), ...(pf.avatar ? { avatar: pf.avatar } : {}) }, prefer: "return=minimal" });
      return { uid, isNew: false };
    }
    // 第一次用這個方式登入：建一個帳號（內部信箱不會寄信，只是 Supabase 需要一個）
    const email = provider + "." + hex(crypto.getRandomValues(new Uint8Array(12))) + "@" + mailDomain();
    const meta: Record<string, string> = { warmth_via: provider, warmth_label: pf.label };
    if (pf.nick) meta.nick = pf.nick;
    if (pf.avatar) meta.avatar_url = pf.avatar;
    const made = await admin("users", { method: "POST", body: { email, email_confirm: true, user_metadata: meta, app_metadata: { warmth_via: provider } } });
    const uid = made.ok && made.data && (made.data.id || (made.data.user && made.data.user.id));
    if (!uid) { log("[auth] 建帳號失敗 " + made.status + " " + JSON.stringify(made.data || "").slice(0, 200)); return { error: "create" }; }
    const first = await db("warmth_auth_identities", { method: "POST", body: rows(uid, pf.subjects.slice(0, 1)), prefer: "resolution=ignore-duplicates,return=representation" });
    if (!first.ok || !Array.isArray(first.data) || !first.data.length) {
      // 兩個請求同時第一次登入：以先寫進去的為準，自己剛建的帳號刪掉
      await admin("users/" + q(uid), { method: "DELETE" });
      const again = await findIdentity(provider, pf.subjects);
      if (again && again.length) return { uid: again[0].user_id, isNew: false };
      return { error: "db" };
    }
    if (pf.subjects.length > 1) await db("warmth_auth_identities", { method: "POST", body: rows(uid, pf.subjects.slice(1)), prefer: "resolution=ignore-duplicates,return=minimal" });
    return { uid, isNew: true };
  }
  async function mint(uid: string): Promise<{ token_hash: string; nick: string } | null> {
    const u = await admin("users/" + q(uid));
    const email = u.ok && u.data && (u.data.email || (u.data.user && u.data.user.email));
    if (!email) { log("[auth] 讀不到帳號 " + u.status); return null; }
    const md = (u.data.user_metadata || (u.data.user && u.data.user.user_metadata) || {}) as Record<string, unknown>;
    const l = await admin("generate_link", { method: "POST", body: { type: "magiclink", email } });
    const th = l.ok && l.data && (l.data.hashed_token || (l.data.properties && l.data.properties.hashed_token));
    if (!th) { log("[auth] 產生登入憑證失敗 " + l.status + " " + JSON.stringify(l.data || "").slice(0, 200)); return null; }
    return { token_hash: String(th), nick: cleanName(md.nick || md.name || "") };
  }

  /* --- 微信／QQ --- */
  const cbUrl = (p: string) => pub() + "/oauth/cb/" + p;
  function authorizeUrl(provider: string, via: string, state: string, mobile: boolean): string {
    if (provider === "qq") return "https://graph.qq.com/oauth2.0/authorize?response_type=code&client_id=" + q(get("QQ_APPID")) + "&redirect_uri=" + q(cbUrl("qq")) + "&state=" + q(state) + "&scope=get_user_info" + (mobile ? "&display=mobile" : "");
    if (via === "mp") return "https://open.weixin.qq.com/connect/oauth2/authorize?appid=" + q(get("WECHAT_MP_APPID")) + "&redirect_uri=" + q(cbUrl("wechat")) + "&response_type=code&scope=snsapi_userinfo&state=" + q(state) + "#wechat_redirect";
    return "https://open.weixin.qq.com/connect/qrconnect?appid=" + q(get("WECHAT_WEB_APPID")) + "&redirect_uri=" + q(cbUrl("wechat")) + "&response_type=code&scope=snsapi_login&state=" + q(state) + "#wechat_redirect";
  }
  async function getLoose(url: string): Promise<Record<string, any>> {
    const signal = (AbortSignal as any).timeout ? (AbortSignal as any).timeout(10_000) : undefined;
    const r = await fx(url, { signal });
    return parseLoose(await r.text());
  }
  async function profileOf(provider: string, via: string, code: string): Promise<Profile | { error: string }> {
    try {
      if (provider === "qq") {
        const appid = get("QQ_APPID");
        const t = await getLoose("https://graph.qq.com/oauth2.0/token?grant_type=authorization_code&fmt=json&client_id=" + q(appid) + "&client_secret=" + q(get("QQ_APPKEY")) + "&code=" + q(code) + "&redirect_uri=" + q(cbUrl("qq")));
        if (!t.access_token) return { error: "token" };
        const me = await getLoose("https://graph.qq.com/oauth2.0/me?fmt=json&unionid=1&access_token=" + q(t.access_token));
        if (!me.openid || (me.client_id && String(me.client_id) !== appid)) return { error: "openid" };
        let info: Record<string, any> = {};
        try { info = await getLoose("https://graph.qq.com/user/get_user_info?access_token=" + q(t.access_token) + "&oauth_consumer_key=" + q(appid) + "&openid=" + q(me.openid)); } catch { /* 拿不到暱稱不影響登入 */ }
        const nick = Number(info.ret) === 0 ? cleanName(info.nickname) : "";
        const subjects = [me.unionid ? "u:" + me.unionid : "", "o:" + appid + ":" + me.openid].filter(Boolean);
        return { subjects, nick, avatar: cleanUrl(info.figureurl_qq_2 || info.figureurl_qq_1), label: nick || "QQ 用戶" };
      }
      const appid = via === "mp" ? get("WECHAT_MP_APPID") : get("WECHAT_WEB_APPID"), sec = via === "mp" ? get("WECHAT_MP_SECRET") : get("WECHAT_WEB_SECRET");
      const t = await getLoose("https://api.weixin.qq.com/sns/oauth2/access_token?appid=" + q(appid) + "&secret=" + q(sec) + "&code=" + q(code) + "&grant_type=authorization_code");
      if (!t.access_token || !t.openid) return { error: "token" };
      let info: Record<string, any> = {};
      try { info = await getLoose("https://api.weixin.qq.com/sns/userinfo?access_token=" + q(t.access_token) + "&openid=" + q(t.openid) + "&lang=zh_TW"); } catch { /* 同上 */ }
      const union = String(t.unionid || info.unionid || ""), nick = info.errcode ? "" : cleanName(info.nickname);
      const subjects = [union ? "u:" + union : "", "o:" + appid + ":" + t.openid].filter(Boolean);
      return { subjects, nick, avatar: cleanUrl(info.headimgurl), label: nick || "微信用戶" };
    } catch (e) { log("[auth] " + provider + " 沒有回應：" + String((e as Error)?.message || e).slice(0, 120)); return { error: "network" }; }
  }
  const back = (code: string, provider: string, ret = "") => redirect(site() + "/auth-return.html#error=" + q(code) + "&p=" + q(provider) + (ret ? "&back=" + q(ret) : ""));

  /* ================= 路由 ================= */
  return async function handler(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = (url.pathname.replace(/^.*?\/auth(?=\/|$)/, "") || "/").replace(/\/+$/, "") || "/";
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const ip = ipOf(req);

    if (req.method === "GET" && path === "/") {
      const w = wx();
      return json(req, 200, { ok: true, v: VERSION, ready: dbReady(),
        phone: { regions: dbReady() ? liveRegions() : [] },
        wechat: { on: dbReady() && (w.web || w.mp), qr: w.mp },      // 自己畫的 QR Code 只有服務號能用（在微信裡授權）；只有網站應用時改用微信官方的掃碼頁
        qq: { on: dbReady() && qqOn(), qr: true },
        captcha: get("TURNSTILE_SITE_KEY") && get("TURNSTILE_SECRET") ? { provider: "turnstile", siteKey: get("TURNSTILE_SITE_KEY") } : null });
    }
    if (!dbReady()) return fail(req, 503, "not_ready", "登入服務還沒設定好");

    /* ---------- 使用者的瀏覽器被帶去微信／QQ（GET，不是 fetch） ---------- */
    if (req.method === "GET" && path === "/oauth/go") {
      const scan = String(url.searchParams.get("s") || ""), d = String(url.searchParams.get("d") || "");
      if (!/^[\w\-]{10,64}$/.test(scan) || limited("go:" + ip, 30)) return back("expired", "");
      const r = await db("warmth_auth_tickets?scan_id=eq." + q(scan) + "&expires_at=gt." + q(iso(now())) + "&status=in.(pending,scanned)&select=id,provider,same_hash,return_to");
      const row = r.ok && Array.isArray(r.data) ? r.data[0] : null;
      if (!row) return back("expired", "");
      const provider = String(row.provider);
      if (!providerOn(provider)) return back("off", provider, row.return_to);
      const ua = req.headers.get("user-agent") || "", inWx = /MicroMessenger/i.test(ua), w = wx();
      const mode = d && (await sha256hex(d)) === row.same_hash ? "same" : "cross";
      let via = "";
      if (provider === "wechat") {
        via = inWx && w.mp ? "mp" : w.web && !inWx ? "web" : w.mp ? "" : "web";
        if (!via) return back("open_in_wechat", provider, row.return_to);       // 只有服務號：要在微信裡打開
        if (via === "web" && inWx) return back("open_in_browser", provider, row.return_to);   // 只有網站應用：微信裡沒辦法掃自己
      }
      const state = randToken(24);
      const up = await db("warmth_auth_tickets?id=eq." + q(row.id) + "&status=in.(pending,scanned)", { method: "PATCH", body: { state_hash: await sha256hex(state), mode, via: via || null, status: "scanned" }, prefer: "return=representation" });
      if (!up.ok || !Array.isArray(up.data) || !up.data.length) return back("expired", provider, row.return_to);
      return redirect(authorizeUrl(provider, via, state, /Mobile|Android|iPhone/i.test(ua)));
    }

    /* ---------- 微信／QQ 帶使用者回來 ---------- */
    const cb = /^\/oauth\/cb\/(wechat|qq)$/.exec(path);
    if (req.method === "GET" && cb) {
      const provider = cb[1], state = String(url.searchParams.get("state") || ""), code = String(url.searchParams.get("code") || "");
      if (!/^[\w\-]{16,80}$/.test(state)) return back("expired", provider);
      // state 只能用一次：先把它清掉再去換資料，重送同一個網址不會再跑一次
      const take = await db("warmth_auth_tickets?state_hash=eq." + q(await sha256hex(state)) + "&provider=eq." + provider + "&status=eq.scanned&expires_at=gt." + q(iso(now())), { method: "PATCH", body: { state_hash: null }, prefer: "return=representation" });
      const row = take.ok && Array.isArray(take.data) ? take.data[0] : null;
      if (!row) return back("expired", provider);
      const upd = (body: Record<string, unknown>) => db("warmth_auth_tickets?id=eq." + q(row.id), { method: "PATCH", body, prefer: "return=minimal" });
      if (!code || code.length > 600) { await upd({ status: "denied" }); return back("denied", provider, row.return_to); }
      const pf = await profileOf(provider, String(row.via || ""), code);
      if ("error" in pf) { await upd({ status: "denied" }); return back("provider_" + pf.error, provider, row.return_to); }
      const who = await resolveUser(provider, pf, row.link_user || null);
      if ("error" in who) { await upd({ status: "denied" }); return back(who.error === "taken" ? "taken" : "account", provider, row.return_to); }
      if (row.mode === "same") {
        const grant = randToken(24);
        await upd({ status: "success", user_id: who.uid, is_new: who.isNew, nick: pf.nick || null, grant_hash: await sha256hex(grant) });
        return redirect(String(row.return_to) + "#warmth_login=" + q(grant));
      }
      const confirm = randToken(24);
      await upd({ status: "confirm", user_id: who.uid, is_new: who.isNew, nick: pf.nick || null, confirm_hash: await sha256hex(confirm) });
      return redirect(site() + "/auth-return.html#confirm=" + q(confirm) + "&p=" + q(provider) + "&device=" + q(String(row.device || "")) + "&link=" + (row.link_user ? "1" : "0"));
    }

    /* ---------- 以下都是網頁用 fetch 呼叫的 JSON 介面 ---------- */
    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      const t = await req.text().catch(() => "");
      if (t.length > 8000) return fail(req, 413, "too_big", "內容太長");
      try { const v = t ? JSON.parse(t) : {}; if (v && typeof v === "object" && !Array.isArray(v)) body = v; } catch { return fail(req, 400, "bad_json", "格式不對"); }
    }

    if (req.method === "POST" && path === "/phone/send") {
      const n = normPhone(body.phone, openRegions());
      if ("error" in n) return fail(req, 400, n.error === "region" ? "region" : "phone", n.error === "region" ? "目前只開放中國（+86）、香港（+852）、台灣（+886）的手機號" : "手機號碼的格式不對");
      const provider = smsFor(n.region);
      if (!provider) return fail(req, 503, "region_off", REGIONS[n.region].name + "的簡訊還沒開通，請先用其他方式登入");
      if (limited("send:" + ip, 6)) return fail(req, 429, "busy", "操作太頻繁，請稍等一下");
      if (!(await captchaOk(String(body.captcha || ""), ip))) return fail(req, 400, "captcha", "請先完成人機驗證");
      const code = randCode();
      const r = await rpc("warmth_auth_otp_issue", { p_phone: n.phone, p_ip: ip, p_hash: await codeHash(n.phone, code), p_ttl: OTP_TTL, p_cooldown: COOLDOWN,
        p_phone_hour: LIMIT.phoneHour, p_phone_day: LIMIT.phoneDay, p_ip_hour: LIMIT.ipHour, p_ip_day: LIMIT.ipDay, p_global_day: Math.max(1, Number(get("SMS_DAILY_MAX")) || 500) });
      if (!r.ok) return fail(req, 503, noTables(r) ? "no_tables" : "db", noTables(r) ? "登入服務還沒建資料表（請執行 supabase/sql/auth.sql）" : "登入服務暫時沒有回應，請再試一次");
      const res = String(r.data || "");
      if (res !== "ok") {
        const cd = /^cooldown:(\d+)$/.exec(res);
        if (cd) return fail(req, 429, "cooldown", "發送太頻繁，請 " + cd[1] + " 秒後再試", { cooldown: Number(cd[1]) });
        if (res === "global_day") { log("[auth] 今天的簡訊量到上限了"); return fail(req, 429, "global", "今天的簡訊額度用完了，請改用其他方式登入"); }
        return fail(req, 429, res, /hour/.test(res) ? "這個號碼或網路發送太多次了，請一小時後再試" : "這個號碼或網路今天發送太多次了，請明天再試");
      }
      const sent = await sendSms(provider, n.phone, n.region, code);
      if (!sent.ok) {
        log("[auth] 簡訊送不出去（" + provider + "，" + maskPhone(n.phone) + "）：" + sent.detail);
        await db("warmth_auth_otp?phone=eq." + q(n.phone), { method: "DELETE" });
        return fail(req, 502, "sms", "簡訊暫時送不出去，請 1 分鐘後再試，或改用其他方式登入", { cooldown: COOLDOWN });
      }
      return json(req, 200, { ok: true, cooldown: COOLDOWN, expiresIn: OTP_TTL, to: maskPhone(n.phone) });
    }

    if (req.method === "POST" && path === "/phone/verify") {
      const n = normPhone(body.phone, openRegions());
      if ("error" in n) return fail(req, 400, "phone", "手機號碼的格式不對");
      const code = String(body.code ?? "").trim();
      if (!/^\d{6}$/.test(code)) return fail(req, 400, "code", "請輸入 6 位數字驗證碼");
      if (limited("verify:" + ip, 20) || limited("verify:" + n.phone, 10)) return fail(req, 429, "busy", "操作太頻繁，請稍等一下");
      let linkUser: string | null = null;
      if (body.link === true) { linkUser = await userOf(req); if (!linkUser) return fail(req, 401, "login", "請先登入再綁定手機號"); }
      const r = await rpc("warmth_auth_otp_try", { p_phone: n.phone, p_hash: await codeHash(n.phone, code), p_max: OTP_MAX_TRIES });
      if (!r.ok) return fail(req, 503, noTables(r) ? "no_tables" : "db", "登入服務暫時沒有回應，請再試一次");
      const res = String(r.data || "");
      if (res !== "ok") {
        const bad = /^bad:(\d+)$/.exec(res);
        if (bad) return fail(req, 400, "wrong", "驗證碼不正確，還可以試 " + bad[1] + " 次", { left: Number(bad[1]) });
        if (res === "locked") return fail(req, 400, "locked", "錯太多次，這組驗證碼作廢了，請重新取得");
        return fail(req, 400, "expired", res === "none" ? "請先取得驗證碼" : "驗證碼過期了，請重新取得");
      }
      const who = await resolveUser("phone", { subjects: [n.phone], nick: "", avatar: "", label: maskPhone(n.phone) }, linkUser);
      if ("error" in who) return who.error === "taken" ? fail(req, 409, "taken", "這個手機號已經綁定其他餘溫帳號") : fail(req, 503, "account", "帳號暫時建立不了，請再試一次");
      if (linkUser) return json(req, 200, { ok: true, linked: true, label: maskPhone(n.phone) });
      const m = await mint(who.uid);
      if (!m) return fail(req, 503, "session", "登入沒有完成，請重新取得驗證碼再試一次");
      return json(req, 200, { ok: true, token_hash: m.token_hash, isNew: who.isNew, user: m.nick ? { name: m.nick } : null });
    }

    if (req.method === "POST" && path === "/oauth/start") {
      const provider = String(body.provider || "");
      if (provider !== "wechat" && provider !== "qq") return fail(req, 400, "provider", "不支援的登入方式");
      if (!providerOn(provider)) return fail(req, 503, "off", (provider === "qq" ? "QQ" : "微信") + "登入還沒開通");
      if (limited("start:" + ip, 20)) return fail(req, 429, "busy", "操作太頻繁，請稍等一下");
      let linkUser: string | null = null;
      if (body.link === true) { linkUser = await userOf(req); if (!linkUser) return fail(req, 401, "login", "請先登入再綁定"); }
      const ticket = randToken(32), scan = randToken(16), same = randToken(18);
      const ins = await db("warmth_auth_tickets", { method: "POST", prefer: "return=minimal", body: {
        ticket_hash: await sha256hex(ticket), scan_id: scan, same_hash: await sha256hex(same), provider, status: "pending",
        return_to: safeReturn(body.returnTo, origins(), site() + "/intro/"), link_user: linkUser,
        device: deviceLabel(req.headers.get("user-agent") || ""), ip: ip || null, expires_at: iso(now() + TICKET_TTL * 1000) } });
      if (!ins.ok) return fail(req, 503, noTables(ins) ? "no_tables" : "db", noTables(ins) ? "登入服務還沒建資料表（請執行 supabase/sql/auth.sql）" : "登入服務暫時沒有回應，請再試一次");
      const go = pub() + "/oauth/go?s=" + q(scan);
      const qr = provider === "qq" || wx().mp;
      return json(req, 200, { ok: true, ticket, url: go + "&d=" + q(same), ...(qr ? { qrcode_content: go } : {}), expiresIn: TICKET_SHOW });
    }

    if (req.method === "POST" && path === "/oauth/confirm") {
      const c = String(body.confirm || "");
      if (!/^[\w\-]{16,80}$/.test(c) || limited("confirm:" + ip, 20)) return fail(req, 400, "expired", "這次登入已經過期了，請重新掃碼");
      const r = await db("warmth_auth_tickets?confirm_hash=eq." + q(await sha256hex(c)) + "&status=eq.confirm&expires_at=gt." + q(iso(now())), { method: "PATCH", body: { status: body.ok === true ? "success" : "denied", confirm_hash: null }, prefer: "return=representation" });
      if (!r.ok || !Array.isArray(r.data) || !r.data.length) return fail(req, 400, "expired", "這次登入已經過期了，請重新掃碼");
      return json(req, 200, { ok: true, done: body.ok === true ? "allowed" : "denied" });
    }

    if (req.method === "POST" && path === "/oauth/check") {
      const ticket = String(body.ticket || ""), grant = String(body.grant || "");
      if (!/^[\w\-]{20,90}$/.test(ticket)) return json(req, 200, { ok: true, status: "expired" });
      if (limited("check:" + ip, 90)) return fail(req, 429, "busy", "操作太頻繁，請稍等一下");
      const r = await db("warmth_auth_tickets?ticket_hash=eq." + q(await sha256hex(ticket)) + "&expires_at=gt." + q(iso(now())) + "&select=id,status,mode,grant_hash,user_id,link_user,is_new,nick");
      if (!r.ok) return fail(req, 503, "db", "登入服務暫時沒有回應");
      const row = Array.isArray(r.data) ? r.data[0] : null;
      if (!row || row.status === "consumed") return json(req, 200, { ok: true, status: "expired" });
      if (row.status === "denied") return json(req, 200, { ok: true, status: "expired", reason: "denied" });
      if (row.status === "pending") return json(req, 200, { ok: true, status: "pending" });
      if (row.status !== "success") return json(req, 200, { ok: true, status: "scanned" });
      // 同一台裝置的跳轉：要帶著「回到網站時拿到的一次性憑證」才給登入（光有 ticket 不夠）
      if (row.mode === "same" && (!grant || (await sha256hex(grant)) !== row.grant_hash)) return json(req, 200, { ok: true, status: "scanned" });
      const take = await db("warmth_auth_tickets?id=eq." + q(row.id) + "&status=eq.success", { method: "PATCH", body: { status: "consumed", grant_hash: null }, prefer: "return=representation" });
      if (!take.ok || !Array.isArray(take.data) || !take.data.length) return json(req, 200, { ok: true, status: "expired" });
      if (row.link_user) return json(req, 200, { ok: true, status: "success", linked: true });
      const m = await mint(String(row.user_id));
      if (!m) return fail(req, 503, "session", "登入沒有完成，請再試一次");
      const name = m.nick || cleanName(row.nick);
      return json(req, 200, { ok: true, status: "success", token_hash: m.token_hash, isNew: !!row.is_new, user: name ? { name } : null });
    }

    if (path === "/identities" || path === "/unlink") {
      const uid = await userOf(req);
      if (!uid) return fail(req, 401, "login", "請先登入");
      const u = await admin("users/" + q(uid));
      const email = String((u.ok && u.data && (u.data.email || (u.data.user && u.data.user.email))) || "");
      const realMail = !!email && !isInternalMail(email);
      const ids = await db("warmth_auth_identities?user_id=eq." + q(uid) + "&select=provider,label,created_at&order=created_at.asc");
      if (!ids.ok) return fail(req, 503, noTables(ids) ? "no_tables" : "db", "登入服務暫時沒有回應");
      const byP: Record<string, { provider: string; label: string; created_at: string }> = {};
      (ids.data as any[]).forEach((x) => { if (!byP[x.provider]) byP[x.provider] = { provider: x.provider, label: String(x.label || ""), created_at: x.created_at }; });
      if (req.method === "GET" && path === "/identities") return json(req, 200, { ok: true, email: realMail ? email : "", items: Object.values(byP) });
      if (req.method === "POST" && path === "/unlink") {
        const p = String(body.provider || "");
        if (!byP[p]) return fail(req, 404, "none", "沒有綁定這個登入方式");
        if (!realMail && Object.keys(byP).length <= 1) return fail(req, 409, "last", "這是唯一的登入方式，解除後就進不來了；請先綁定郵箱或其他方式");
        const del = await db("warmth_auth_identities?user_id=eq." + q(uid) + "&provider=eq." + q(p), { method: "DELETE" });
        return del.ok ? json(req, 200, { ok: true }) : fail(req, 503, "db", "解除失敗，請再試一次");
      }
    }
    return fail(req, 404, "not_found", "沒有這個路徑");
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
