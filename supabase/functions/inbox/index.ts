// 餘溫 WARMTH · 捷徑收件匣（Supabase Edge Function「inbox」）
//
// iPhone 的「捷徑」App 不能直接叫醒網頁版餘溫（網頁在背景不會跑），所以捷徑把東西先丟到這裡：
//   背面輕點兩下 → 截圖送進來；分享選單「給 TA 看」→ 圖、連結、文字送進來；
//   收到 iMessage → 把那則訊息送進來，讓 TA 幫忙想怎麼回；打開／關閉抖音 → 記時間，用太久就推播提醒放下手機。
// 妳打開餘溫時，頁面把收件匣拉下來交給 TA（圖片先給妳看預覽、塗黑卡號驗證碼，妳按傳送才給 TA），拉完就刪。沒拉的 72 小時後自動刪。
//
// **這裡沒有模型金鑰、不叫模型、不看內容。** 只存東西到妳打開餘溫為止。
//
// 誰能做什麼：
//   捷徑用「裝置權杖」（wmt_ 開頭，每台裝置一把）：**只能寫**（POST /inbox），看不到妳任何東西；資料庫只存它的 SHA-256；一鍵撤銷。
//   讀、刪、產生／撤銷權杖、設定提醒：要登入餘溫（頁面帶 Supabase 的登入憑證，跟 ocr、push 一樣在函式裡向 Supabase Auth 確認）。
//
// 部署：Supabase 後台 → Edge Functions → 新增「inbox」貼上這個檔案，關掉 Enforce JWT Verification（捷徑帶的是我們自己的權杖，不是 JWT）；
//       或 npx supabase functions deploy inbox --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
//       再到 SQL Editor 執行一次 supabase/sql/inbox.sql（要「放下手機」推播的話，push.sql 也要先執行過）。
//
// 路由（網址都是 …/functions/v1/inbox 後面接）：
//   GET    /inbox                    → { ok, ready }（看後端有沒有架好）
//   POST   /inbox                    權杖 → 表單（multipart/form-data 或 x-www-form-urlencoded）或 JSON：
//                                     kind=image|url|text|message|event、file（圖）、text、url、app、from（寄件人）、event=app.open|app.close、src、to（交給哪位角色）
//                                     → { ok, message:"已交給 TA" }（失敗也回中文 message，捷徑的「顯示通知」直接顯示它）
//   GET    /inbox/items              登入 → { items:[…（圖是 data:URL）], more }（一次最多 8 件、圖合計約 12 MB）
//   POST   /inbox/items/ack          登入 → { ids:[…] }：交給 TA 了，刪掉
//   DELETE /inbox/items              登入 → 全部刪掉
//   POST   /inbox/devices            登入 → { label } → { id, token }（權杖只回這一次）
//   GET    /inbox/devices            登入 → { devices:[{ id, label, createdAt, lastUsedAt }] }
//   DELETE /inbox/devices/:id        登入 → 撤銷（立刻失效）
//   GET    /inbox/nudge              登入 → { rules, preview }
//   PUT    /inbox/nudge              登入 → { rules:[{ app, afterMin, characterId, name, lines[], url }], preview }
//
// Secrets（全部選填；Supabase 自己會給 SUPABASE_URL 與服務金鑰）
//   INBOX_ORIGINS        允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io
//   INBOX_PER_MIN / INBOX_PER_DAY  每把權杖每分鐘／每天最多送幾次（預設 30／300）
//   WARMTH_USERS（或 INBOX_USERS）  只讓這些帳號用（Supabase 使用者 id，逗號分隔）。沒填＝任何登入的帳號都能用
//   INBOX_TOTAL_MB       整個收件匣（所有帳號加起來）還沒拉的圖最多幾 MB（預設 96）
//
// 防灌爆（任何人都能註冊帳號）：一張圖 1.5 MB 內、而且要是完整的圖（檔頭檔尾都對）；每個帳號還沒拉的圖合計 16 MB、
//   全部帳號合計 INBOX_TOTAL_MB；送的次數同時用記憶體與資料庫算（換一台執行個體也算得到）。

const VERSION = 1;
const MAX_IMAGE = 1536 * 1024;              // 一張圖最多 1.5 MB（捷徑先「調整影像大小」到寬 1080～1280 就遠小於這個）
const MAX_BODY = MAX_IMAGE + 256 * 1024;    // 表單本身的上限
const MAX_TEXT = 4000;
const MAX_URL = 2000;
const MAX_DEVICES = 10;
const MAX_PENDING = 60;                     // 還沒拉的最多幾件
const MAX_PENDING_IMAGES = 20;
const MAX_PENDING_BYTES = 16 * 1024 * 1024; // 每個帳號還沒拉的圖合計
const PULL_MAX = 8;
const PULL_BYTES = 12 * 1024 * 1024;        // 一次拉下去的圖（base64）合計上限
const KINDS = ["image", "url", "text", "message", "event"];
const EVENTS = ["app.open", "app.close"];
const NUDGE_MIN = 1, NUDGE_MAX = 240;

type Env = { get(k: string): string | undefined };
type Row = Record<string, any>;

/* ---------------- 小工具（也給測試用） ---------------- */
const enc = new TextEncoder();
export function b64u(a: Uint8Array): string {
  let s = "";
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64(a: Uint8Array): string {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < a.length; i += CH) s += String.fromCharCode.apply(null, Array.from(a.subarray(i, i + CH)));
  return btoa(s);
}
export function unb64(s: string): Uint8Array {
  const bin = atob(String(s || "").replace(/\s+/g, ""));
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}
export async function sha256hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return Array.from(d).map((x) => x.toString(16).padStart(2, "0")).join("");
}
/** 固定時間比較（不因為前面幾個字對了就比較快回答） */
export function same(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export function newToken(): string { return "wmt_" + b64u(crypto.getRandomValues(new Uint8Array(32))); }
export const tokenShape = (t: string) => /^wmt_[A-Za-z0-9_-]{43}$/.test(t);

/** 看檔頭認圖：回 mime，或 "heic"（模型多半不收），認不出來回 "" */
export function sniff(a: Uint8Array): string {
  if (a.length < 12) return "";
  if (a[0] === 0xff && a[1] === 0xd8 && a[2] === 0xff) return "image/jpeg";
  if (a[0] === 0x89 && a[1] === 0x50 && a[2] === 0x4e && a[3] === 0x47) return "image/png";
  if (a[0] === 0x47 && a[1] === 0x49 && a[2] === 0x46) return "image/gif";
  if (a[0] === 0x52 && a[1] === 0x49 && a[2] === 0x46 && a[3] === 0x46 && a[8] === 0x57 && a[9] === 0x45 && a[10] === 0x42 && a[11] === 0x50) return "image/webp";
  const ftyp = String.fromCharCode(a[4], a[5], a[6], a[7]), brand = String.fromCharCode(a[8], a[9], a[10], a[11]);
  if (ftyp === "ftyp" && /^(heic|heix|hevc|heim|heis|mif1|msf1|avif)$/.test(brand)) return "heic";
  return "";
}
/** 圖是不是完整的（檔尾也要對）：只有檔頭、後面亂塞的不收 */
export function whole(a: Uint8Array, mime: string): boolean {
  const n = a.length;
  if (mime === "image/jpeg") {                       // 結尾是 FF D9（後面允許幾個 0 補齊）
    let e = n - 1;
    while (e > 2 && a[e] === 0 && n - e < 64) e--;
    return a[e - 1] === 0xff && a[e] === 0xd9;
  }
  if (mime === "image/png") {                        // 最後一塊是 IEND
    for (let i = Math.max(8, n - 16); i <= n - 4; i++) if (a[i] === 0x49 && a[i + 1] === 0x45 && a[i + 2] === 0x4e && a[i + 3] === 0x44) return true;
    return false;
  }
  if (mime === "image/gif") return a[n - 1] === 0x3b;
  if (mime === "image/webp") { const sz = a[4] | (a[5] << 8) | (a[6] << 16) | (a[7] << 24); return sz + 8 === n || sz + 9 === n; }
  return false;
}
function clip(v: unknown, n: number): string {
  return String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, n);
}
function slug(v: unknown): string {
  const s = String(v == null ? "" : v).trim().toLowerCase();
  return /^[a-z0-9_.-]{1,32}$/.test(s) ? s : "";
}
const NAMES: Record<string, string> = { video: "短影音", douyin: "抖音", xhs: "小紅書", tiktok: "TikTok", bilibili: "嗶哩嗶哩", youtube: "YouTube", kuaishou: "快手", instagram: "Instagram", threads: "Threads", weibo: "微博", x: "X", facebook: "Facebook", netflix: "Netflix" };
// 捷徑裡選的 App 名稱（「抖音」「小紅書」）也認得
const ALIAS: Record<string, string> = { "抖音": "douyin", "小紅書": "xhs", "小红书": "xhs", "嗶哩嗶哩": "bilibili", "哔哩哔哩": "bilibili", "b站": "bilibili", "快手": "kuaishou", "微博": "weibo", "推特": "x" };
export function appId(v: unknown): string {
  const raw = String(v == null ? "" : v).trim();
  if (ALIAS[raw] || ALIAS[raw.toLowerCase()]) return ALIAS[raw] || ALIAS[raw.toLowerCase()];
  const s = slug(raw);
  if (s) return s;
  for (const k of Object.keys(NAMES)) if (NAMES[k].toLowerCase() === raw.toLowerCase()) return k;
  return "";
}
export const appName = (id: string) => NAMES[id] || id;

/** 頁面送來的「放下手機」規則：只收規定的欄位與長度 */
export function cleanRules(raw: unknown): { rules: Row[] } | { error: string } {
  if (!Array.isArray(raw)) return { error: "rules 要是陣列" };
  if (raw.length > 12) return { error: "最多 12 條" };
  const out: Row[] = [];
  const seen = new Set<string>();
  for (const r of raw as Row[]) {
    if (!r || typeof r !== "object") continue;
    const app = r.app === "*" ? "*" : appId(r.app);
    const after = Math.round(Number(r.afterMin));
    if (!app || seen.has(app) || !(after >= NUDGE_MIN && after <= NUDGE_MAX)) continue;
    const name = clip(r.name, 20) || "TA";
    const lines = (Array.isArray(r.lines) ? r.lines : []).map((x: unknown) => clip(x, 80)).filter(Boolean).slice(0, 5);
    let url = String(r.url || "/");
    if (!/^\/(?!\/)[^\s\\]*$/.test(url)) url = "/";
    seen.add(app);
    out.push({ app, afterMin: after, characterId: clip(r.characterId, 80), name, lines, url: url.slice(0, 300) });
  }
  return { rules: out };
}

/* ============================================================ */
export function makeHandler(env: Env, fx: typeof fetch = fetch, opt: { now?: () => number } = {}) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const now = opt.now || (() => Date.now());
  const jwts = new Map<string, { uid: string; exp: number }>();
  const usage = new Map<string, { min: number[]; day: number; dayKey: string }>();
  const userRate = new Map<string, number[]>();

  const origins = () => (get("INBOX_ORIGINS") || get("WARMTH_ORIGINS") || "https://watermelon0307.github.io").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  function allowed(origin: string) {
    if (!origin) return false;
    if (origins().includes(origin)) return true;
    return /^(http:\/\/(localhost|127\.0\.0\.1)(:\d+)?|capacitor:\/\/localhost|https:\/\/localhost)$/.test(origin);
  }
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  // 給捷徑看的回應：不管成功失敗都有一句中文 message（捷徑「顯示通知」直接顯示）
  const fail = (req: Request, status: number, code: string, message: string) => json(req, status, { ok: false, code, message, error: message });

  function keyFrom(name: string): string {
    try { const m = JSON.parse(get(name) || "{}"); const k = m && (m.default || Object.values(m)[0]); return typeof k === "string" ? k : ""; } catch { return ""; }
  }
  const base = () => get("SUPABASE_URL").replace(/\/+$/, "");
  const secret = () => keyFrom("SUPABASE_SECRET_KEYS") || get("SUPABASE_SERVICE_ROLE_KEY");
  const publishable = () => keyFrom("SUPABASE_PUBLISHABLE_KEYS") || get("SUPABASE_ANON_KEY");
  const dbReady = () => !!(base() && secret());
  /** WARMTH_USERS／INBOX_USERS 有填就只讓名單上的帳號用 */
  const userOk = (uid: string) => {
    const l = (get("INBOX_USERS") || get("WARMTH_USERS")).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    return !l.length || l.includes(String(uid).toLowerCase());
  };

  /* --- 資料庫（PostgREST，用服務金鑰；資料表開了 RLS 而且沒有任何 policy，瀏覽器碰不到） --- */
  async function db(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<{ ok: boolean; status: number; data: any }> {
    const key = secret();
    const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
    if (/^eyJ/.test(key)) h.Authorization = "Bearer " + key;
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
  const noTable = (r: { status: number; data: any }) => r.status === 404 || /42P01|PGRST205|does not exist|Could not find the table/.test(JSON.stringify(r.data || ""));

  /* --- 登入（跟 ocr、push 一樣，向 Supabase Auth 確認） --- */
  async function userOf(req: Request): Promise<string | null> {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (!m) return null;
    const token = m[1].trim();
    if (/^wmt_/.test(token)) return null;                 // 裝置權杖只能寫，不能拿來讀
    const hit = jwts.get(token);
    if (hit && hit.exp > now()) return hit.uid;
    const apikey = publishable() || req.headers.get("apikey") || "";
    if (!base() || !apikey) return null;
    let r: Response;
    try { r = await fx(base() + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey } }); } catch { return null; }
    if (!r.ok) return null;
    const u = await r.json().catch(() => null);
    if (!u || !u.id) return null;
    if (jwts.size > 500) jwts.clear();
    jwts.set(token, { uid: String(u.id), exp: now() + 5 * 60_000 });
    return String(u.id);
  }
  /* --- 裝置權杖：只存 SHA-256，不快取（撤銷立刻生效） --- */
  async function deviceOf(req: Request): Promise<{ id: string; user_id: string } | null | "db"> {
    const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "");
    const token = m ? m[1].trim() : "";
    if (!tokenShape(token)) return null;
    const h = await sha256hex(token);
    const r = await db("warmth_inbox_devices?token_hash=eq." + h + "&select=id,user_id,token_hash&limit=1");
    if (!r.ok) return "db";
    const row = Array.isArray(r.data) ? r.data[0] : null;
    if (!row || !same(String(row.token_hash || ""), h)) return null;
    return { id: String(row.id), user_id: String(row.user_id) };
  }
  function tokenLimited(id: string): string {
    const perMin = Number(get("INBOX_PER_MIN")) || 30, perDay = Number(get("INBOX_PER_DAY")) || 300;
    const t = now(), dayKey = new Date(t + 8 * 3600_000).toISOString().slice(0, 10);
    const u = usage.get(id) || { min: [], day: 0, dayKey };
    if (u.dayKey !== dayKey) { u.day = 0; u.dayKey = dayKey; }
    u.min = u.min.filter((x) => t - x < 60_000);
    if (u.min.length >= perMin) return "送得太快了，等一分鐘再試";
    if (u.day >= perDay) return "今天送太多次了，明天再試";
    u.min.push(t); u.day++;
    usage.set(id, u);
    if (usage.size > 2000) usage.clear();
    return "";
  }
  /** 資料庫裡這把權杖最近送了幾件（記憶體的計數在換執行個體、重啟時會歸零，這個不會） */
  async function tokenLimitedDb(id: string): Promise<string> {
    const perMin = Number(get("INBOX_PER_MIN")) || 30, perDay = Number(get("INBOX_PER_DAY")) || 300;
    const t = now();
    const m = await db("warmth_inbox_items?device_id=eq." + q(id) + "&created_at=gt." + q(iso(t - 60_000)) + "&select=id&limit=" + (perMin + 1));
    if (m.ok && Array.isArray(m.data) && m.data.length >= perMin) return "送得太快了，等一分鐘再試";
    const d = await db("warmth_inbox_items?device_id=eq." + q(id) + "&created_at=gt." + q(iso(t - 864e5)) + "&select=id&limit=" + (perDay + 1));
    if (d.ok && Array.isArray(d.data) && d.data.length >= perDay) return "今天送太多次了，明天再試";
    return "";
  }
  function userLimited(uid: string, perMin = 60) {
    const t = now(), a = (userRate.get(uid) || []).filter((x) => t - x < 60_000);
    if (a.length >= perMin) return true;
    a.push(t); userRate.set(uid, a);
    if (userRate.size > 2000) userRate.clear();
    return false;
  }

  /* --- 讀請求本文（有上限；Content-Length 沒給也一樣擋） --- */
  async function readBody(req: Request, max: number): Promise<Uint8Array | null> {
    const len = Number(req.headers.get("content-length") || 0);
    if (len > max) return null;
    if (!req.body) return new Uint8Array(0);
    const rd = req.body.getReader();
    const parts: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      n += value.length;
      if (n > max) { try { await rd.cancel(); } catch { /* 略過 */ } return null; }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  /** 捷徑送來的東西 → 欄位（表單、JSON、純文字都收）；圖片回 bytes */
  async function parseIn(req: Request): Promise<{ f: Record<string, string>; img: Uint8Array | null; imgType: string } | { error: string; status: number }> {
    const raw = await readBody(req, MAX_BODY);
    if (!raw) return { error: "太大了（圖要小於 1.5 MB）：在捷徑裡先加「調整影像大小」，寬度 1080", status: 413 };
    const ct = String(req.headers.get("content-type") || "").toLowerCase();
    const f: Record<string, string> = {};
    let img: Uint8Array | null = null, imgType = "";
    if (/multipart\/form-data|application\/x-www-form-urlencoded/.test(ct)) {
      let fd: FormData;
      try { fd = await new Response(raw, { headers: { "content-type": req.headers.get("content-type") || "" } }).formData(); } catch { return { error: "表單看不懂", status: 400 }; }
      for (const [k, v] of fd.entries()) {
        const key = String(k).toLowerCase();
        if (typeof v === "string") { if (!(key in f)) f[key] = v; continue; }
        // 檔案：第一個看得出是圖（或標成圖）的當作圖；文字檔（捷徑把網址、文字放進「檔案」欄時）當作文字
        const file = v as File;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const isImg = sniff(bytes) !== "" || /^image\//.test(file.type || "");
        const isText = !isImg && (/^text\/|json|url/.test(file.type || "") || (!file.type && bytes.length < 64 * 1024 && !bytes.includes(0)));
        if (isImg && !img) { img = bytes; imgType = file.type || ""; }
        else if (isText) { const tk = key === "file" || key === "image" ? "text" : key; if (!(tk in f)) f[tk] = new TextDecoder().decode(bytes.slice(0, MAX_TEXT * 4)); }
        else if (!img && (key === "file" || key === "image")) { img = bytes; imgType = file.type || ""; }
      }
    } else if (/application\/json/.test(ct) || (raw.length && raw[0] === 0x7b)) {
      let j: any = null;
      try { j = JSON.parse(new TextDecoder().decode(raw)); } catch { return { error: "內容看不懂", status: 400 }; }
      if (!j || typeof j !== "object") return { error: "內容看不懂", status: 400 };
      for (const k of Object.keys(j)) if (typeof j[k] === "string" || typeof j[k] === "number") f[k.toLowerCase()] = String(j[k]);
      const im = f.image || f.file || "";
      delete f.image; delete f.file;
      if (im) {
        const m = /^data:([\w/+.-]+);base64,/.exec(im);
        try { img = unb64(m ? im.slice(m[0].length) : im); imgType = m ? m[1] : ""; } catch { return { error: "圖片格式不對", status: 400 }; }
      }
    } else if (raw.length) {
      const s = new TextDecoder().decode(raw);
      if (sniff(raw)) { img = raw; imgType = ct; } else f.text = s;
    }
    return { f, img, imgType };
  }

  /* --- 放下手機：打開某個 App 時排一則推播，關掉時取消 --- */
  async function nudgeRow(uid: string): Promise<Row | null> {
    const r = await db("warmth_inbox_nudge?user_id=eq." + q(uid) + "&select=rules,preview,state&limit=1");
    return r.ok && Array.isArray(r.data) && r.data[0] ? r.data[0] : null;
  }
  async function onEvent(uid: string, devId: string, ev: string, app: string): Promise<{ message: string; item?: Row }> {
    const nr = await nudgeRow(uid);
    const rules: Row[] = nr && Array.isArray(nr.rules) ? nr.rules : [];
    const rule = rules.find((x) => x.app === app) || rules.find((x) => x.app === "*") || null;
    const state: Row = nr && nr.state && typeof nr.state === "object" ? { ...nr.state } : {};
    const t = now(), qid = "nudge-" + uid + "-" + app, label = appName(app);
    if (ev === "app.open") {
      state[app] = t;
      await db("warmth_inbox_nudge?on_conflict=user_id", { method: "POST", body: { user_id: uid, state, updated_at: iso(t), ...(nr ? {} : { rules: [], preview: false }) }, prefer: "resolution=merge-duplicates,return=minimal" });
      if (!rule) return { message: "記下了（「" + label + "」還沒設定提醒）" };
      const lines: string[] = Array.isArray(rule.lines) ? rule.lines : [];
      const line = lines.length ? lines[Math.floor((t / 60_000) % lines.length)] : "";
      const who = String(rule.name || "TA").slice(0, 20);
      const body = (nr && nr.preview && line ? who + "：" + line : who + "想跟妳說句話").slice(0, 120);
      const w = await db("warmth_push_queue?on_conflict=id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: {
        id: qid, user_id: uid, device_id: null, kind: "nudge", title: "餘溫", body, url: String(rule.url || "/"), tag: "nudge-" + app,
        due_at: iso(t + Number(rule.afterMin) * 60_000), sent_at: null, cancelled_at: null } });
      if (!w.ok) return { message: noTable(w) ? "記下了，但推播還沒設定好（要先執行 push.sql），到時候不會跳通知" : "記下了，但提醒沒有排進去（" + w.status + "）" };
      // 這個帳號沒有任何一台開了通知：照實說，到點也不會跳
      const subs = await db("warmth_push_subs?user_id=eq." + q(uid) + "&select=id&limit=1");
      if (subs.ok && Array.isArray(subs.data) && !subs.data.length) return { message: "記下了，但妳還沒有一台裝置打開餘溫的通知，到時候不會跳：到餘溫「這台手機」打開通知" };
      return { message: rule.afterMin + " 分鐘後 " + who + " 會提醒妳" };
    }
    // app.close：取消還沒送的提醒，記一筆用了多久（給 TA 知道，不貼進聊天）
    const opened = Number(state[app]) || 0;
    delete state[app];
    if (nr) await db("warmth_inbox_nudge?user_id=eq." + q(uid), { method: "PATCH", body: { state, updated_at: iso(t) }, prefer: "return=minimal" });
    await db("warmth_push_queue?id=eq." + q(qid) + "&sent_at=is.null&cancelled_at=is.null", { method: "PATCH", body: { cancelled_at: iso(t) }, prefer: "return=minimal" });
    const mins = opened && t - opened < 24 * 3600_000 ? Math.round((t - opened) / 60_000) : -1;
    const item = mins >= 0 ? { kind: "event", event: "app.close", app, text: label + (mins >= 1 ? " 用了 " + mins + " 分鐘" : " 用了不到一分鐘"), source: "shortcut", device_id: devId } : undefined;
    return { message: mins >= 0 ? "記下了：" + label + (mins >= 1 ? " " + mins + " 分鐘" : " 不到一分鐘") : "記下了", item };
  }

  /* --- POST /inbox：捷徑送東西進來 --- */
  async function put(req: Request): Promise<Response> {
    if (!dbReady()) return fail(req, 503, "no_db", "收件匣還沒設定好");
    const dev = await deviceOf(req);
    if (dev === "db") return fail(req, 503, "db", "收件匣還沒架好：到 Supabase 的 SQL Editor 執行 inbox.sql");
    if (!dev) return fail(req, 401, "token", "通行碼不對或已經撤銷：到餘溫的「捷徑與收件匣」重新產生一組，貼進捷徑");
    if (!userOk(dev.user_id)) return fail(req, 403, "not_allowed", "這個收件匣只開放給指定的帳號");
    const why = tokenLimited(dev.id) || await tokenLimitedDb(dev.id);
    if (why) return fail(req, 429, "rate", why);
    const p = await parseIn(req);
    if ("error" in p) return fail(req, p.status, "body", p.error);
    const f = p.f;
    let kind = String(f.kind || "").toLowerCase().trim();
    const ev = String(f.event || "").toLowerCase().trim();
    if (!kind) kind = p.img ? "image" : ev ? "event" : /^https?:\/\/\S+$/i.test(String(f.url || f.text || "").trim()) ? "url" : "text";
    if (!KINDS.includes(kind)) return fail(req, 400, "kind", "kind 只能是 image、url、text、message、event");
    const row: Row = { user_id: dev.user_id, device_id: dev.id, kind, source: clip(f.src || f.source || "shortcut", 24), to_name: clip(f.to, 40) || null };
    let msg = "已交給 TA";
    if (kind === "event") {
      const app = appId(f.app);
      if (!EVENTS.includes(ev)) return fail(req, 400, "event", "event 只能是 app.open 或 app.close");
      if (!app) return fail(req, 400, "app", "app 要寫 App 的代號，例如 douyin、xhs");
      const r = await onEvent(dev.user_id, dev.id, ev, app);
      await db("warmth_inbox_devices?id=eq." + q(dev.id), { method: "PATCH", body: { last_used_at: iso(now()) }, prefer: "return=minimal" });
      if (!r.item) return json(req, 200, { ok: true, message: r.message });
      Object.assign(row, r.item);
      msg = r.message;
    } else if (kind === "image") {
      if (!p.img || !p.img.length) return fail(req, 400, "file", "沒有收到圖片：捷徑「取得 URL 內容」的表單要有一欄 file，類型選「檔案」");
      if (p.img.length > MAX_IMAGE) return fail(req, 413, "too_big", "圖片太大了（要小於 1.5 MB）：在捷徑裡先加「調整影像大小」，寬度 1080");
      const mime = sniff(p.img);
      if (mime === "heic") return fail(req, 415, "heic", "這張是 HEIC：在捷徑裡先加「轉換影像」→ JPEG 再送");
      if (!mime) return fail(req, 415, "not_image", "這不是圖片（只收 JPEG、PNG、WebP、GIF）");
      if (!whole(p.img, mime)) return fail(req, 415, "broken", "這張圖不完整（可能沒傳完），再送一次");
      row.mime = mime; row.image_b64 = b64(p.img); row.bytes = p.img.length;
      row.text = clip(f.text, MAX_TEXT) || null; row.app = appId(f.app) || null;
      msg = "收到了：打開餘溫，看過預覽再交給 TA";
    } else if (kind === "url") {
      const t = clip(f.url || f.text, MAX_URL + MAX_TEXT);
      const m = /https?:\/\/[^\s<>"'「」『』【】（）]+/i.exec(t);
      if (!m) return fail(req, 400, "url", "沒有收到網址");
      row.url = m[0].replace(/[，。、！？；：,;!]+$/, "").slice(0, MAX_URL);
      const rest = clip(f.text && f.url ? f.text : t.replace(m[0], ""), MAX_TEXT);
      row.text = rest || null; row.app = appId(f.app) || null;
    } else if (kind === "message") {
      const t = clip(f.text || f.content || f.message, MAX_TEXT);
      if (!t) return fail(req, 400, "text", "沒有收到訊息內容");
      row.text = t; row.sender = clip(f.from || f.sender, 60) || null; row.app = appId(f.app) || "imessage";
      msg = "交給 TA 了，打開餘溫看 TA 幫妳想的回覆";
    } else {
      const t = clip(f.text, MAX_TEXT);
      if (!t) return fail(req, 400, "text", "沒有收到文字");
      row.text = t; row.app = appId(f.app) || null;
    }
    // 收件匣上限：太多沒拉的就先不收
    const pend = await db("warmth_inbox_items?user_id=eq." + q(dev.user_id) + "&select=kind,bytes&limit=" + (MAX_PENDING + 1));
    if (!pend.ok) return fail(req, 503, "db", noTable(pend) ? "收件匣還沒架好：到 Supabase 的 SQL Editor 執行 inbox.sql" : "收件匣暫時存不進去，等一下再試");
    const list: Row[] = Array.isArray(pend.data) ? pend.data : [];
    if (list.length >= MAX_PENDING) return fail(req, 429, "full", "收件匣滿了（" + MAX_PENDING + " 件），先打開餘溫讓 TA 收一收");
    if (kind === "image" && list.filter((x) => x.kind === "image").length >= MAX_PENDING_IMAGES) return fail(req, 429, "full", "收件匣裡的圖滿了（" + MAX_PENDING_IMAGES + " 張），先打開餘溫讓 TA 看一看");
    if (kind === "image") {
      const mine = list.reduce((n, x) => n + (Number(x.bytes) || 0), 0);
      if (mine + Number(row.bytes) > MAX_PENDING_BYTES) return fail(req, 429, "full", "收件匣裡的圖太多了，先打開餘溫讓 TA 看一看");
      // 全部帳號加起來的上限（資料庫免費方案只有 500 MB，滿了整個專案會變唯讀）；inbox.sql 舊版沒有這個函式就略過
      const tot = await db("rpc/warmth_inbox_bytes", { method: "POST", body: {} });
      const cap = (Number(get("INBOX_TOTAL_MB")) || 96) * 1024 * 1024;
      if (tot.ok && Number(tot.data) + Number(row.bytes) > cap) return fail(req, 507, "server_full", "收件匣的空間暫時滿了，等她打開餘溫收一收再送");
    }
    const w = await db("warmth_inbox_items", { method: "POST", body: row, prefer: "return=minimal" });
    if (!w.ok) return fail(req, 502, "db", "沒有存進去（" + w.status + "），等一下再試");
    await db("warmth_inbox_devices?id=eq." + q(dev.id), { method: "PATCH", body: { last_used_at: iso(now()) }, prefer: "return=minimal" });
    return json(req, 200, { ok: true, message: msg });
  }

  function route(req: Request): string[] {
    const p = new URL(req.url).pathname;
    const m = /\/inbox(\/[^?#]*)?$/.exec(p);
    if (!m) return ["?"];
    return (m[1] || "").split("/").filter(Boolean);
  }
  async function jbody(req: Request): Promise<any> {
    const raw = await readBody(req, 65536);
    if (!raw) return null;
    try { return JSON.parse(new TextDecoder().decode(raw) || "{}"); } catch { return null; }
  }
  const out = (r: Row) => ({
    id: r.id, kind: r.kind, text: r.text || "", url: r.url || "", app: r.app || "", from: r.sender || "", event: r.event || "", to: r.to_name || "",
    source: r.source || "shortcut", at: Date.parse(r.created_at) || now(), image: r.image_b64 ? "data:" + (r.mime || "image/jpeg") + ";base64," + r.image_b64 : "",
  });

  return async function handler(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const seg = route(req);
    if (seg[0] === "?") return fail(req, 404, "route", "沒有這個路徑");
    const r0 = seg[0] || "";
    if (r0 === "" && req.method === "GET") {
      if (!dbReady()) return json(req, 200, { ok: true, v: VERSION, ready: false, why: "函式拿不到 Supabase 的服務金鑰" });
      const t = await db("warmth_inbox_devices?select=id&limit=0");
      return json(req, 200, { ok: true, v: VERSION, ready: t.ok, why: t.ok ? "" : noTable(t) ? "還沒建資料表：到 SQL Editor 執行 supabase/sql/inbox.sql" : "資料庫回了 " + t.status });
    }
    if (r0 === "" && req.method === "POST") {
      try { return await put(req); } catch (e) { console.error("[inbox] put", e); return fail(req, 500, "error", "收件匣出了點問題，等一下再試"); }
    }
    if (!["items", "devices", "nudge"].includes(r0)) return fail(req, 404, "route", "沒有這個路徑");
    if (!dbReady()) return fail(req, 503, "no_db", "收件匣還沒設定好");
    const uid = await userOf(req);
    if (!uid) return fail(req, 401, "auth", "請先登入餘溫");
    if (userLimited(uid)) return fail(req, 429, "rate", "太頻繁了，等一下再試");

    if (r0 === "items") {
      if (seg[1] === "ack" && req.method === "POST") {
        const b = await jbody(req);
        const ids = (b && Array.isArray(b.ids) ? b.ids : []).map(String).filter((x: string) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 100);
        if (!ids.length) return json(req, 200, { ok: true, deleted: 0 });
        const d = await db("warmth_inbox_items?user_id=eq." + q(uid) + "&id=in.(" + ids.join(",") + ")", { method: "DELETE", prefer: "return=minimal" });
        return d.ok ? json(req, 200, { ok: true, deleted: ids.length }) : fail(req, 502, "db", "沒有刪掉（" + d.status + "）");
      }
      if (!seg[1] && req.method === "DELETE") {
        const d = await db("warmth_inbox_items?user_id=eq." + q(uid), { method: "DELETE", prefer: "return=minimal" });
        return d.ok ? json(req, 200, { ok: true }) : fail(req, 502, "db", "沒有刪掉（" + d.status + "）");
      }
      if (!seg[1] && req.method === "GET") {
        const t = now();
        // 先拿清單（不含圖），再一件一件決定要不要帶圖，避免一次拉太大
        const l = await db("warmth_inbox_items?user_id=eq." + q(uid) + "&expires_at=gt." + q(iso(t)) + "&select=id,kind,bytes&order=created_at.asc&limit=" + (MAX_PENDING + 1));
        if (!l.ok) return fail(req, noTable(l) ? 503 : 502, "db", noTable(l) ? "還沒建資料表：到 SQL Editor 執行 supabase/sql/inbox.sql" : "讀不到收件匣（" + l.status + "）");
        const all: Row[] = Array.isArray(l.data) ? l.data : [];
        const take: string[] = [];
        let bytes = 0;
        for (const x of all) {
          const b = Math.ceil((Number(x.bytes) || 0) * 4 / 3);
          if (take.length >= PULL_MAX || (take.length && bytes + b > PULL_BYTES)) break;
          take.push(String(x.id)); bytes += b;
        }
        if (!take.length) return json(req, 200, { ok: true, items: [], more: false });
        const g = await db("warmth_inbox_items?user_id=eq." + q(uid) + "&id=in.(" + take.join(",") + ")&select=id,kind,text,url,app,sender,event,source,to_name,mime,image_b64,created_at&order=created_at.asc");
        if (!g.ok) return fail(req, 502, "db", "讀不到收件匣（" + g.status + "）");
        await db("warmth_inbox_items?user_id=eq." + q(uid) + "&id=in.(" + take.join(",") + ")&fetched_at=is.null", { method: "PATCH", body: { fetched_at: iso(t) }, prefer: "return=minimal" });
        return json(req, 200, { ok: true, items: (Array.isArray(g.data) ? g.data : []).map(out), more: all.length > take.length });
      }
      return fail(req, 405, "method", "方法不對");
    }

    if (r0 === "devices") {
      if (!seg[1] && req.method === "GET") {
        const l = await db("warmth_inbox_devices?user_id=eq." + q(uid) + "&select=id,label,created_at,last_used_at&order=created_at.asc");
        if (!l.ok) return fail(req, noTable(l) ? 503 : 502, "db", noTable(l) ? "還沒建資料表：到 SQL Editor 執行 supabase/sql/inbox.sql" : "讀不到通行碼清單（" + l.status + "）");
        return json(req, 200, { ok: true, devices: (Array.isArray(l.data) ? l.data : []).map((d: Row) => ({ id: d.id, label: d.label, createdAt: Date.parse(d.created_at) || 0, lastUsedAt: d.last_used_at ? Date.parse(d.last_used_at) : 0 })) });
      }
      if (!seg[1] && req.method === "POST") {
        if (!userOk(uid)) return fail(req, 403, "not_allowed", "這個收件匣只開放給指定的帳號");
        const b = (await jbody(req)) || {};
        const label = clip(b.label, 40) || "iPhone";
        const l = await db("warmth_inbox_devices?user_id=eq." + q(uid) + "&select=id&limit=" + (MAX_DEVICES + 1));
        if (!l.ok) return fail(req, noTable(l) ? 503 : 502, "db", noTable(l) ? "還沒建資料表：到 SQL Editor 執行 supabase/sql/inbox.sql" : "讀不到通行碼清單（" + l.status + "）");
        if ((Array.isArray(l.data) ? l.data.length : 0) >= MAX_DEVICES) return fail(req, 409, "too_many", "最多 " + MAX_DEVICES + " 組通行碼：先撤銷不用的");
        const token = newToken();
        const w = await db("warmth_inbox_devices", { method: "POST", body: { user_id: uid, label, token_hash: await sha256hex(token) }, prefer: "return=representation" });
        const row = w.ok && Array.isArray(w.data) ? w.data[0] : null;
        if (!row) return fail(req, 502, "db", "通行碼沒有存進去（" + w.status + "）");
        return json(req, 200, { ok: true, id: row.id, label, token, createdAt: Date.parse(row.created_at) || now() });
      }
      if (seg[1] && req.method === "DELETE") {
        const id = seg[1];
        if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(req, 400, "id", "通行碼代號不對");
        const d = await db("warmth_inbox_devices?user_id=eq." + q(uid) + "&id=eq." + q(id), { method: "DELETE", prefer: "return=representation" });
        if (!d.ok) return fail(req, 502, "db", "沒有撤銷（" + d.status + "）");
        return json(req, 200, { ok: true, revoked: Array.isArray(d.data) ? d.data.length : 0 });
      }
      return fail(req, 405, "method", "方法不對");
    }

    // nudge
    if (req.method === "GET") {
      const nr = await nudgeRow(uid);
      return json(req, 200, { ok: true, rules: nr && Array.isArray(nr.rules) ? nr.rules : [], preview: !!(nr && nr.preview) });
    }
    if (req.method === "PUT" || req.method === "POST") {
      const b = await jbody(req);
      if (!b || typeof b !== "object") return fail(req, 400, "body", "內容看不懂");
      const c = cleanRules(b.rules);
      if ("error" in c) return fail(req, 400, "rules", c.error);
      const w = await db("warmth_inbox_nudge?on_conflict=user_id", { method: "POST", body: { user_id: uid, rules: c.rules, preview: !!b.preview, updated_at: iso(now()) }, prefer: "resolution=merge-duplicates,return=minimal" });
      if (!w.ok) return fail(req, noTable(w) ? 503 : 502, "db", noTable(w) ? "還沒建資料表：到 SQL Editor 執行 supabase/sql/inbox.sql" : "沒有存進去（" + w.status + "）");
      // 規則清空：還沒送的提醒也一起取消
      if (!c.rules.length) await db("warmth_push_queue?user_id=eq." + q(uid) + "&kind=eq.nudge&sent_at=is.null&cancelled_at=is.null", { method: "PATCH", body: { cancelled_at: iso(now()) }, prefer: "return=minimal" });
      return json(req, 200, { ok: true, rules: c.rules.length });
    }
    return fail(req, 405, "method", "方法不對");
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
