// 餘溫 WARMTH · 手機簡訊驗證碼（Supabase Auth「Send SMS Hook」→ Edge Function「sms-hook」）
//
// 手機號登入時，Supabase Auth 不自己發簡訊，而是把「要發給誰、驗證碼是什麼」交給這支函式；這支照國碼選簡訊服務送出：
//   * 中國大陸（+86）預設走阿里雲簡訊（或騰訊雲簡訊）——要有實名認證過的帳號，以及審核通過的簽名與驗證碼範本。
//   * 其他地區預設走 Twilio（台灣、港澳、日韓、美加、新馬都能送）。
//   * 換服務商不用改程式：改 Secrets 的 WARMTH_SMS_ROUTES 就好。
// 防盜刷（簡訊要錢，「簡訊轟炸／SMS pumping」很常見）：
//   * 只接受 Supabase 簽過名的請求（Standard Webhooks，5 分鐘內）；
//   * 只送開放的地區（WARMTH_SMS_REGIONS），而且號碼要像手機號（擋掉高費率的特殊號碼）；
//   * 每個號碼每小時、每天上限，全站每小時上限（存在資料表 warmth_sms_sends，只存號碼的雜湊，48 小時後自動清掉）；
//   * 前端另外有冷卻倒數、可以開 CAPTCHA；Supabase 本身也有每小時的簡訊上限（Auth → Rate Limits）。
// 不記錄、不回傳驗證碼與任何金鑰；記錄裡的號碼一律遮住中間。
//
// 部署：supabase functions deploy sms-hook --no-verify-jwt（Supabase Auth 呼叫時帶的是簽名，不是使用者的 JWT）
// 設定：Supabase → Authentication → Hooks → Send SMS hook → HTTPS → 填這支函式的網址，產生 secret，把它存成 SEND_SMS_HOOK_SECRETS。
// 先在 SQL Editor 執行 supabase/migrations/20261223_warmth_sms.sql。完整步驟：docs/phone-login.md。
//
// Secrets（Supabase → Edge Functions → Secrets；這裡只寫名稱）
//   SEND_SMS_HOOK_SECRETS        必填：Hook 的簽名密鑰（後台產生的 v1,whsec_…）；換密鑰時可以先放兩個，用空白或 | 隔開
//   WARMTH_SMS_REGIONS           選填：開放的國碼，逗號分隔（預設 +886,+852,+853,+86,+81,+82,+1,+65,+60）
//   WARMTH_SMS_ROUTES            選填：國碼走哪家，例如 +86=aliyun,+852=tencent,*=twilio（預設 +86 走 aliyun（沒設定就 tencent），其他走 twilio）
//   WARMTH_SMS_PER_NUMBER_HOUR   選填：同一個號碼每小時最多幾則（預設 5）
//   WARMTH_SMS_PER_NUMBER_DAY    選填：同一個號碼每天最多幾則（預設 10）
//   WARMTH_SMS_PER_HOUR          選填：全站每小時最多幾則（預設 300；防止被刷爆帳單）
//   WARMTH_SMS_TEXT              選填：Twilio 的簡訊內容，{code} 換成驗證碼（預設「【餘溫 WARMTH】驗證碼 {code}，請勿轉告他人。不是你本人操作請忽略。」）
//   ── 阿里雲簡訊（dysmsapi，HMAC-SHA1 簽名）
//   ALIYUN_SMS_ACCESS_KEY_ID、ALIYUN_SMS_ACCESS_KEY_SECRET（建議用只有簡訊權限的 RAM 子帳號）
//   ALIYUN_SMS_SIGN_NAME（審核通過的簽名）、ALIYUN_SMS_TEMPLATE_CODE（驗證碼範本，例如 SMS_123456789）
//   ALIYUN_SMS_TEMPLATE_PARAM    選填：範本裡驗證碼的變數名（預設 code）
//   ── 騰訊雲簡訊（API 3.0，TC3-HMAC-SHA256 簽名）
//   TENCENT_SMS_SECRET_ID、TENCENT_SMS_SECRET_KEY、TENCENT_SMS_SDK_APP_ID、TENCENT_SMS_SIGN_NAME、TENCENT_SMS_TEMPLATE_ID
//   TENCENT_SMS_TEMPLATE_ID_INTL 選填：國際／港澳台的範本 ID（走騰訊雲送 +86 以外時要）
//   TENCENT_SMS_REGION           選填：預設 ap-guangzhou
//   ── Twilio（Messages API）
//   TWILIO_ACCOUNT_SID、TWILIO_AUTH_TOKEN，以及 TWILIO_MESSAGING_SERVICE_SID 或 TWILIO_FROM（二選一）
//   SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY：Supabase 自動提供
//
// 路由
//   GET  /sms-hook     { ok, v, hook, providers: { aliyun, tencent, twilio } }   只說有沒有設定，不給值
//   POST /sms-hook     Supabase Auth 的 Send SMS Hook：{ user: { phone, … }, sms: { otp, sms_type? } } → {}；失敗 → { error: { http_code, message } }

export type Env = { get(k: string): string | undefined };
const V = 1;
const enc = new TextEncoder();

// ---------- 地區與號碼 ----------
// 去掉國碼後的手機號格式（和前端 yowen-supabase.js 同一份規則）：擋掉不是手機號的號碼（高費率、特殊服務號碼常被拿來盜刷）
export const MOBILE: Record<string, RegExp> = {
  "+886": /^9\d{8}$/, "+852": /^[4-9]\d{7}$/, "+853": /^6\d{7}$/, "+86": /^1[3-9]\d{9}$/, "+81": /^[789]0\d{8}$/,
  "+82": /^1[016789]\d{7,8}$/, "+1": /^[2-9]\d{2}[2-9]\d{6}$/, "+65": /^[89]\d{7}$/, "+60": /^1\d{8,9}$/,
};
const DEFAULT_REGIONS = "+886,+852,+853,+86,+81,+82,+1,+65,+60";
export function splitPhone(raw: string): { e164: string; cc: string; national: string } | null {
  const digits = String(raw || "").replace(/[^\d]/g, "");
  if (!digits || digits.length < 8 || digits.length > 15) return null;
  const e164 = "+" + digits;
  const cc = Object.keys(MOBILE).sort((a, b) => b.length - a.length).find((c) => e164.startsWith(c));
  if (!cc) return { e164, cc: "", national: "" };
  return { e164, cc, national: e164.slice(cc.length) };
}
export function maskPhone(e164: string): string {
  const p = splitPhone(e164);
  if (!p) return "+?";
  const cc = p.cc || p.e164.slice(0, 3), rest = p.e164.slice(cc.length);
  return rest.length < 6 ? cc + " •••" : cc + " " + rest.slice(0, 1) + "•• ••• " + rest.slice(-3);
}

// ---------- 雜湊與簽名的小工具（Deno 與 Node 都有 Web Crypto） ----------
const b64 = (u: Uint8Array) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
const unb64 = (s: string) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const hex = (u: Uint8Array) => Array.from(u).map((x) => x.toString(16).padStart(2, "0")).join("");
async function hmac(alg: "SHA-1" | "SHA-256", key: Uint8Array | string, msg: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: alg }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
export async function sha256hex(s: string): Promise<string> { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))); }
function safeEqual(a: string, b: string): boolean { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

// ---------- Standard Webhooks（Supabase Auth Hooks 用的簽名） ----------
// 簽的是「webhook-id.webhook-timestamp.原始內容」，HMAC-SHA256，密鑰是 whsec_ 後面那段 base64；標頭可以有好幾個 v1,簽名（換密鑰時）
export async function verifyWebhook(secrets: string, id: string, ts: string, body: string, sigHeader: string, nowSec: number, tolerance = 300): Promise<"ok" | "missing" | "expired" | "bad"> {
  if (!id || !ts || !sigHeader) return "missing";
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(nowSec - t) > tolerance) return "expired";
  const keys = String(secrets || "").split(/[\s|]+/).map((s) => s.trim().replace(/^v1,/, "").replace(/^whsec_/, "")).filter(Boolean);
  if (!keys.length) return "bad";
  const given = sigHeader.split(" ").map((s) => s.trim()).filter((s) => s.startsWith("v1,")).map((s) => s.slice(3));
  for (const k of keys) {
    let key: Uint8Array;
    try { key = unb64(k); } catch { continue; }
    const want = b64(await hmac("SHA-256", key, `${id}.${ts}.${body}`));
    if (given.some((g) => safeEqual(g, want))) return "ok";
  }
  return "bad";
}

// ---------- 阿里雲（RPC 風格，簽名 v1：HMAC-SHA1） ----------
// percentEncode：RFC 3986（空白 %20、* %2A、~ 不編碼，! ' ( ) 也要編碼）
export function aliPct(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}
export async function aliyunSign(params: Record<string, string>, secret: string, method = "GET"): Promise<string> {
  const q = Object.keys(params).sort().map((k) => aliPct(k) + "=" + aliPct(params[k])).join("&");
  const sts = method + "&" + aliPct("/") + "&" + aliPct(q);
  return b64(await hmac("SHA-1", secret + "&", sts));
}

// ---------- 騰訊雲（API 3.0，TC3-HMAC-SHA256） ----------
export async function tc3Authorization(o: { secretId: string; secretKey: string; service: string; host: string; payload: string; timestamp: number; signedHeaders?: [string, string][] }): Promise<string> {
  const date = new Date(o.timestamp * 1000).toISOString().slice(0, 10);
  const headers = o.signedHeaders || [["content-type", "application/json; charset=utf-8"], ["host", o.host]];
  const canonHeaders = headers.map(([k, v]) => k + ":" + v + "\n").join("");
  const signedNames = headers.map(([k]) => k).join(";");
  const canonical = ["POST", "/", "", canonHeaders, signedNames, await sha256hex(o.payload)].join("\n");
  const scope = `${date}/${o.service}/tc3_request`;
  const sts = ["TC3-HMAC-SHA256", String(o.timestamp), scope, await sha256hex(canonical)].join("\n");
  const kDate = await hmac("SHA-256", "TC3" + o.secretKey, date);
  const kService = await hmac("SHA-256", kDate, o.service);
  const kSigning = await hmac("SHA-256", kService, "tc3_request");
  const sig = hex(await hmac("SHA-256", kSigning, sts));
  return `TC3-HMAC-SHA256 Credential=${o.secretId}/${scope}, SignedHeaders=${signedNames}, Signature=${sig}`;
}

type Fail = { status: number; code: string; message: string };
const RATE: Fail = { status: 429, code: "sms_rate", message: "sms_rate: 簡訊發送太頻繁，請稍後再試。" };
const BADNUM: Fail = { status: 400, code: "invalid_phone", message: "invalid phone number: 手機號碼格式不太對，再檢查一次？" };
const REGION: Fail = { status: 400, code: "region_not_allowed", message: "region_not_allowed: 這個地區的手機號目前還不能收驗證碼。" };
const PROVIDER: Fail = { status: 500, code: "sms_provider", message: "sms_provider: 簡訊沒有發出去，請稍後再試，或先用郵箱登入。" };
const NOTCONF: Fail = { status: 500, code: "sms_not_configured", message: "sms_provider: 簡訊服務還沒設定好，請先用郵箱登入。" };

export function makeHandler(env: Env, fx: typeof fetch = fetch, clock: () => number = Date.now) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const num = (k: string, d: number) => { const n = Math.floor(Number(get(k))); return n > 0 ? n : d; };
  const sbUrl = () => get("SUPABASE_URL").replace(/\/+$/, "");
  const service = () => get("SUPABASE_SERVICE_ROLE_KEY");
  const configured = {
    aliyun: () => !!(get("ALIYUN_SMS_ACCESS_KEY_ID") && get("ALIYUN_SMS_ACCESS_KEY_SECRET") && get("ALIYUN_SMS_SIGN_NAME") && get("ALIYUN_SMS_TEMPLATE_CODE")),
    tencent: () => !!(get("TENCENT_SMS_SECRET_ID") && get("TENCENT_SMS_SECRET_KEY") && get("TENCENT_SMS_SDK_APP_ID") && get("TENCENT_SMS_TEMPLATE_ID")),
    twilio: () => !!(get("TWILIO_ACCOUNT_SID") && get("TWILIO_AUTH_TOKEN") && (get("TWILIO_MESSAGING_SERVICE_SID") || get("TWILIO_FROM"))),
  };
  const log = (...a: unknown[]) => console.log("[sms-hook]", ...a);       // 只記遮住的號碼、服務商與錯誤代碼

  async function call(url: string, init: RequestInit, ms = 8000): Promise<Response> {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
    try { return await fx(url, { ...init, signal: ac.signal }); } finally { clearTimeout(t); }
  }
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  const failRes = (f: Fail) => reply(f.status, { error: { http_code: f.status, message: f.message } });

  function routeOf(cc: string): string {
    const table: Record<string, string> = {};
    for (const part of get("WARMTH_SMS_ROUTES").split(",")) { const [k, v] = part.split("=").map((s) => s && s.trim()); if (k && v) table[k] = v.toLowerCase(); }
    if (table[cc]) return table[cc];
    if (cc === "+86" && !table["*"]) return configured.aliyun() ? "aliyun" : configured.tencent() ? "tencent" : "twilio";
    return table["*"] || "twilio";
  }

  // ---------- 各家服務商：成功回 null，失敗回 Fail（照服務商的錯誤代碼對應） ----------
  async function viaAliyun(p: { e164: string; cc: string; national: string }, otp: string): Promise<Fail | null> {
    if (!configured.aliyun()) return NOTCONF;
    const params: Record<string, string> = {
      AccessKeyId: get("ALIYUN_SMS_ACCESS_KEY_ID"), Action: "SendSms", Format: "JSON", RegionId: "cn-hangzhou",
      PhoneNumbers: p.cc === "+86" ? p.national : p.e164.slice(1),                // 大陸號碼不帶國碼；港澳台與國際：國碼＋號碼
      SignName: get("ALIYUN_SMS_SIGN_NAME"), TemplateCode: get("ALIYUN_SMS_TEMPLATE_CODE"),
      TemplateParam: JSON.stringify({ [get("ALIYUN_SMS_TEMPLATE_PARAM") || "code"]: otp }),
      SignatureMethod: "HMAC-SHA1", SignatureVersion: "1.0", SignatureNonce: crypto.randomUUID(),
      Timestamp: new Date(clock()).toISOString().replace(/\.\d{3}Z$/, "Z"), Version: "2017-05-25",
    };
    const Signature = await aliyunSign(params, get("ALIYUN_SMS_ACCESS_KEY_SECRET"));
    const qs = Object.entries({ Signature, ...params }).map(([k, v]) => aliPct(k) + "=" + aliPct(v)).join("&");
    let j: any;
    try { const r = await call("https://dysmsapi.aliyuncs.com/?" + qs, { method: "GET" }); j = await r.json().catch(() => ({})); } catch { log("aliyun network", maskPhone(p.e164)); return PROVIDER; }
    const code = String(j && j.Code || "");
    if (code === "OK") return null;
    log("aliyun error", code, maskPhone(p.e164));
    if (/LIMIT_CONTROL/.test(code)) return RATE;
    if (/MOBILE_NUMBER_ILLEGAL|MOBILE_COUNT_OVER_LIMIT/.test(code)) return BADNUM;
    if (/BLACK_KEY|DENY_IP|NOT_SUPPORT|OUT_OF_SERVICE/.test(code) && /PHONE|MOBILE|COUNTRY|INTERNATIONAL/.test(code)) return REGION;
    return PROVIDER;                                                            // 餘額不足、簽名／範本沒過審、金鑰錯：記錄代碼，回通用錯誤
  }
  async function viaTencent(p: { e164: string; cc: string }, otp: string): Promise<Fail | null> {
    if (!configured.tencent()) return NOTCONF;
    const intl = p.cc !== "+86";
    const tpl = intl ? (get("TENCENT_SMS_TEMPLATE_ID_INTL") || "") : get("TENCENT_SMS_TEMPLATE_ID");
    if (!tpl) return REGION;
    const host = "sms.tencentcloudapi.com", ts = Math.floor(clock() / 1000);
    const payloadObj: Record<string, unknown> = { PhoneNumberSet: [p.e164], SmsSdkAppId: get("TENCENT_SMS_SDK_APP_ID"), TemplateId: tpl, TemplateParamSet: [otp] };
    if (!intl || get("TENCENT_SMS_SIGN_NAME")) payloadObj.SignName = get("TENCENT_SMS_SIGN_NAME");
    const payload = JSON.stringify(payloadObj);
    const auth = await tc3Authorization({ secretId: get("TENCENT_SMS_SECRET_ID"), secretKey: get("TENCENT_SMS_SECRET_KEY"), service: "sms", host, payload, timestamp: ts });
    let j: any;
    try {
      const r = await call("https://" + host, { method: "POST", body: payload, headers: { Authorization: auth, "Content-Type": "application/json; charset=utf-8", Host: host, "X-TC-Action": "SendSms", "X-TC-Version": "2021-01-11", "X-TC-Timestamp": String(ts), "X-TC-Region": get("TENCENT_SMS_REGION") || "ap-guangzhou" } });
      j = await r.json().catch(() => ({}));
    } catch { log("tencent network", maskPhone(p.e164)); return PROVIDER; }
    const R = (j && j.Response) || {};
    const code = String((R.Error && R.Error.Code) || (R.SendStatusSet && R.SendStatusSet[0] && R.SendStatusSet[0].Code) || "");
    if (code === "Ok") return null;
    log("tencent error", code, maskPhone(p.e164));
    if (/^LimitExceeded\./.test(code)) return RATE;
    if (/IncorrectPhoneNumber|PhoneNumberInBlacklist|InvalidParameterValue\.(IncorrectPhoneNumber|ProhibitedUseUrlInTemplateParameter)/.test(code)) return BADNUM;
    if (/UnsupportedRegion|ContainDomesticAndInternationalPhoneNumber|InternationalPhoneNumber/.test(code)) return REGION;
    return PROVIDER;
  }
  async function viaTwilio(p: { e164: string }, otp: string): Promise<Fail | null> {
    if (!configured.twilio()) return NOTCONF;
    const sid = get("TWILIO_ACCOUNT_SID");
    const text = (get("WARMTH_SMS_TEXT") || "【餘溫 WARMTH】驗證碼 {code}，請勿轉告他人。不是你本人操作請忽略。").replace(/\{code\}/g, otp);
    const form = new URLSearchParams({ To: p.e164, Body: text });
    if (get("TWILIO_MESSAGING_SERVICE_SID")) form.set("MessagingServiceSid", get("TWILIO_MESSAGING_SERVICE_SID")); else form.set("From", get("TWILIO_FROM"));
    let r: Response, j: any;
    try {
      r = await call(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, { method: "POST", body: form.toString(), headers: { Authorization: "Basic " + btoa(sid + ":" + get("TWILIO_AUTH_TOKEN")), "Content-Type": "application/x-www-form-urlencoded" } });
      j = await r.json().catch(() => ({}));
    } catch { log("twilio network", maskPhone(p.e164)); return PROVIDER; }
    if (r.ok) return null;
    const code = Number(j && j.code) || 0;
    log("twilio error", r.status, code, maskPhone(p.e164));
    if (r.status === 429 || code === 20429 || code === 14107) return RATE;
    if (code === 21211 || code === 21614 || code === 21217) return BADNUM;
    if (code === 21408 || code === 21612 || code === 21610) return REGION;
    return PROVIDER;
  }

  // ---------- 上限（資料表 warmth_sms_sends；只存號碼雜湊） ----------
  async function take(hash: string, cc: string, provider: string): Promise<{ ok: boolean; id?: number; reason?: string }> {
    if (!sbUrl() || !service()) return { ok: true };
    try {
      const r = await call(sbUrl() + "/rest/v1/rpc/warmth_sms_take", { method: "POST", headers: { apikey: service(), Authorization: "Bearer " + service(), "Content-Type": "application/json" },
        body: JSON.stringify({ p_hash: hash, p_region: cc, p_provider: provider, p_per_hour: num("WARMTH_SMS_PER_NUMBER_HOUR", 5), p_per_day: num("WARMTH_SMS_PER_NUMBER_DAY", 10), p_global_hour: num("WARMTH_SMS_PER_HOUR", 300) }) });
      if (r.status === 404) { log("warmth_sms_take missing: run 20261223_warmth_sms.sql"); return { ok: true }; }   // 還沒建表：只靠 Supabase 自己的上限
      if (!r.ok) { log("limit check failed", r.status); return { ok: false, reason: "db" }; }
      return await r.json();
    } catch { log("limit check unreachable"); return { ok: false, reason: "db" }; }
  }
  async function mark(id: number | undefined, ok: boolean, code: string) {
    if (!id || !sbUrl() || !service()) return;
    try { await call(sbUrl() + "/rest/v1/warmth_sms_sends?id=eq." + id, { method: "PATCH", headers: { apikey: service(), Authorization: "Bearer " + service(), "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ ok, err: ok ? null : code.slice(0, 40) }) }); } catch { /* 略過 */ }
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === "GET") return reply(200, { ok: true, v: V, hook: !!get("SEND_SMS_HOOK_SECRETS"), providers: { aliyun: configured.aliyun(), tencent: configured.tencent(), twilio: configured.twilio() } });
    if (req.method !== "POST") return reply(405, { error: { http_code: 405, message: "method not allowed" } });
    const raw = await req.text();
    const v = await verifyWebhook(get("SEND_SMS_HOOK_SECRETS"), req.headers.get("webhook-id") || "", req.headers.get("webhook-timestamp") || "", raw, req.headers.get("webhook-signature") || "", Math.floor(clock() / 1000));
    if (v !== "ok") { log("rejected signature:", v); return reply(401, { error: { http_code: 401, message: "invalid signature" } }); }
    let body: any;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: { http_code: 400, message: "bad payload" } }); }
    const otp = String(body?.sms?.otp ?? "");
    // 換手機號時，驗證碼要送到新號碼（user.phone_change）；登入、註冊送到 user.phone
    const target = String((body?.sms?.sms_type === "phone_change" && body?.user?.phone_change) || body?.user?.phone || "");
    if (!/^\d{4,10}$/.test(otp)) return reply(400, { error: { http_code: 400, message: "bad payload" } });
    const p = splitPhone(target);
    if (!p) return failRes(BADNUM);
    const regions = (get("WARMTH_SMS_REGIONS") || DEFAULT_REGIONS).split(",").map((s) => s.trim()).filter(Boolean);
    if (!p.cc || !regions.includes(p.cc)) { log("region blocked", maskPhone(p.e164)); return failRes(REGION); }
    if (!MOBILE[p.cc].test(p.national)) { log("not a mobile number", maskPhone(p.e164)); return failRes(BADNUM); }
    const provider = routeOf(p.cc);
    const t = await take(await sha256hex(p.e164), p.cc, provider);
    if (!t.ok) { log("limited", t.reason, maskPhone(p.e164)); return failRes(t.reason === "db" ? PROVIDER : RATE); }
    const f = provider === "aliyun" ? await viaAliyun(p, otp) : provider === "tencent" ? await viaTencent(p, otp) : provider === "twilio" ? await viaTwilio(p, otp) : NOTCONF;
    await mark(t.id, !f, f ? f.code : "");
    if (f) return failRes(f);
    log("sent", provider, maskPhone(p.e164));
    return reply(200, {});
  };
}

const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
