// 餘溫 WARMTH OS · 後端圖片文字辨識（Supabase Edge Function「ocr」）
//
// 表情包、照片上的字在這裡讀：Google 金鑰放在 Supabase 的 Secrets（GOOGLE_API_KEY），瀏覽器拿不到，
// 換手機、加到主畫面都不用再貼金鑰；只有登入餘溫的帳號能用（每個請求都向 Supabase Auth 確認登入）。
//
// Secrets（Supabase → Edge Functions → Secrets）
//   GOOGLE_API_KEY     必填：Google 的 API Key（開了 Cloud Vision API 最準；只有 Gemini 也可以）
//   GOOGLE_VISION_KEY  選填：Vision 用另一把金鑰
//   GEMINI_API_KEY     選填：Gemini 用另一把金鑰（例如 Google AI Studio 的免費金鑰；注意：免費層送去的內容可能被 Google 拿來改進產品、可能有人工審閱，私人照片建議用付費層）
//   OCR_ENGINE         選填：auto（預設，先 Vision、不能用就 Gemini）｜vision｜gemini
//   OCR_ORIGINS        選填：允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io
//   OCR_PER_MIN / OCR_PER_DAY  選填：每個帳號每分鐘／每天最多讀幾張（預設 30／800）
//
// 部署：supabase functions deploy ocr --no-verify-jwt（登入在函式裡自己檢查），或在 Supabase 後台的編輯器貼上這個檔案。
// 請求：POST { dispatch?: UUIDv4, image: base64 或 data:URL, mime?: "image/jpeg", kind?: "sticker"|"photo"|"doc"|"hand"|"menu" }
//       標頭 Authorization: Bearer <使用者的登入 token>、apikey: <publishable key>
//       kind：sticker 用 Vision 的 TEXT_DETECTION；其他用 DOCUMENT_TEXT_DETECTION（段落、密集的字、手寫）；Gemini 的問法也照 kind 分開
// 回應：{ text, engine: "vision"|"gemini", ms }；GET 回 { ok, ready, engine }（看後端有沒有設定好）
// 用途：只讀圖上的字（v3 只升級讀字品質，用途沒有變）。v3 之後要重新部署一次才會生效。

import { makeUserOf } from "../_shared/user.ts";
import { originOk, siteList } from "../_shared/origins.ts";

const VERSION = 4;
const UUID4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
// 先用會跟著新版走的別名，再退到明確的 3.x 型號；2.0、2.5 已停用不再列。遇到 404，或 400 且訊息提到 model，就換下一個
const GEMINI_MODELS = ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-3.8-flash"];
const KINDS = ["sticker", "photo", "doc", "hand", "menu"] as const;
type Kind = typeof KINDS[number];
// 共同要求：字形照抄、不做繁簡轉換、不改錯字（跟瀏覽器版 os/ocr.js 同一套）
const RULE = "字形照抄：不要做繁簡轉換、不要改錯字或改寫，保留換行；直排的字由右往左、由上往下讀。不要翻譯、不要解釋、不要描述畫面。圖上沒有任何文字的話，只回：（沒有文字）";
const ASK: Record<Kind, string> = {
  sticker: "這是一張聊天用的表情包或梗圖。把圖上看得到的文字照原樣抄下來。" + RULE,
  photo: "把這張照片裡看得到的文字照原樣抄下來（招牌、包裝、螢幕、紙條上的字都算）；看不清楚的字寫「？」。" + RULE,
  doc: "這是一張截圖、文件或書頁。把上面的文字完整照抄，保留段落；表格一列寫一行、欄位之間用「｜」隔開；看不清楚的字寫「？」。" + RULE,
  hand: "這是手寫的字（筆記、便條、卡片）。照原樣抄下來；看不清楚的字寫「？」，不要猜成別的字。" + RULE,
  menu: "這是一張菜單或價目表。照原樣抄下來：保留分組標題，一個品項一行，品項和價格寫在同一行；看不清楚的字寫「？」。" + RULE,
};
export const kindOf = (k: unknown): Kind => (KINDS as readonly string[]).includes(String(k)) ? k as Kind : "photo";
export function visionRequest(b64: string, kind: Kind) {
  const sticker = kind === "sticker";
  return { requests: [{ image: { content: b64 }, features: [{ type: sticker ? "TEXT_DETECTION" : "DOCUMENT_TEXT_DETECTION" }], imageContext: { languageHints: sticker ? ["zh-Hant", "zh", "en", "ja", "ko"] : ["zh-Hant", "en"] } }] };
}
// 不設 temperature；思考壓到最低（不吃就 LOW，再不吃就不帶）；高解析度看圖（多一點 token，讀字比較準）
export function geminiRequest(b64: string, mime: string, kind: Kind, think: string, media: boolean) {
  const g: Record<string, unknown> = { maxOutputTokens: 2048 };
  if (think) g.thinkingConfig = { thinkingLevel: think };
  if (media) g.mediaResolution = "MEDIA_RESOLUTION_HIGH";
  return { contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: b64 } }, { text: ASK[kind] }] }], generationConfig: g };
}
const MAX_B64 = 6_000_000;   // 約 4.5MB 的圖
const KEY_RESTRICTED = "這把 Google 金鑰設了「只限某些網站」，後端用不了：到 Google Cloud 主控台把它改成只限制 API（Cloud Vision、Generative Language），或另外建一把給後端用的金鑰";

type Env = { get(k: string): string | undefined };
type Send = (url: string, init: RequestInit) => Promise<Response>;

export function makeHandler(env: Env, fx: typeof fetch = fetch) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const state = { visionOff: 0, model: "", billing: false, think: {} as Record<string, string>, media: {} as Record<string, boolean> };   // Vision 不能用（沒開、沒帳單）就先跳過十分鐘

  const allowed = (o: string) => originOk(o, siteList(get("OCR_ORIGINS"), get("WARMTH_ORIGINS")));   // 網站＋App（capacitor://localhost、https://localhost）＋本機測試：_shared/origins.ts
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  function json(req: Request, status: number, body: unknown, stop = false) {
    const headers = new Headers(cors(req));
    headers.set("Content-Type", "application/json; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    headers.set("Access-Control-Expose-Headers", "x-should-retry");
    if (stop) headers.set("x-should-retry", "false");
    return new Response(JSON.stringify(body), { status, headers });
  }
  const fail = (req: Request, status: number, code: string, error: string) =>
    json(req, status, { error, code }, !["no_key", "bad_key", "key_restricted", "vision_off"].includes(code));

  // 由後端決定限制。每日和滾動分鐘的名額由同一筆資料庫交易保護，跨執行個體生效。
  function limit(key: string, fallback: number) {
    const v = Number(get(key));
    return Number.isInteger(v) && v > 0 && v <= 2147483647 ? v : fallback;
  }
  async function claim(send: Send, uid: string, id: string) {
    const base = get("SUPABASE_URL").replace(/\/+$/, ""), service = get("SUPABASE_SERVICE_ROLE_KEY");
    if (!base || !service) return "unknown";
    try {
      const r = await send(base + "/rest/v1/rpc/warmth_ocr_claim", {
        method: "POST", signal: AbortSignal.timeout(8000),
        headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" },
        body: JSON.stringify({ p_user: uid, p_dispatch: id,
          p_per_min: limit("OCR_PER_MIN", 30), p_per_day: limit("OCR_PER_DAY", 800) }),
      });
      if (!r.ok) { await r.body?.cancel(); return "unknown"; }
      const state = (await r.json())?.state;
      return ["accepted", "daily", "minute", "duplicate"].includes(state) ? state : "unknown";
    } catch { return "unknown"; }
  }

  function upstreamErr(who: string, r: Response, j: any) {
    const e = (j && (j.error || (j.responses && j.responses[0] && j.responses[0].error))) || {};
    const msg = String(e.message || ("HTTP " + r.status));
    // 供應商的錯誤文字可能包含請求片段。只在記憶體內分類，不傳回，也不寫入日誌。
    const err: any = new Error(who + " HTTP " + r.status);
    if (r.headers.get("x-should-retry") === "false" || ![200,400,403].includes(r.status)) return err;
    err.http = r.status;
    err.off = r.status === 403 || /has not been used|is disabled|SERVICE_DISABLED|API_KEY_SERVICE_BLOCKED|are blocked|not enabled|billing/i.test(msg) || /SERVICE_DISABLED|BILLING_DISABLED/.test(JSON.stringify(e.details || ""));
    err.billing = /billing/i.test(msg) || /BILLING_DISABLED/.test(JSON.stringify(e.details || ""));
    err.badKey = /API key not valid|API_KEY_INVALID|invalid api key/i.test(msg);
    err.referrer = /referer|referrer/i.test(msg + JSON.stringify(e.details || ""));   // 金鑰設了「只限某些網站」：後端呼叫沒有網址，會被擋
    return err;
  }

  async function vision(send: Send, key: string, b64: string, kind: Kind) {
    const r = await send("https://vision.googleapis.com/v1/images:annotate", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
      body: JSON.stringify(visionRequest(b64, kind)),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.error || !Array.isArray(j.responses) || !j.responses[0] || j.responses[0].error) throw upstreamErr("Google Vision", r, j);
    const res = (j.responses && j.responses[0]) || {};
    return String((res.fullTextAnnotation && res.fullTextAnnotation.text) || (res.textAnnotations && res.textAnnotations[0] && res.textAnnotations[0].description) || "");
  }

  async function gemini(send: Send, key: string, b64: string, mime: string, kind: Kind) {
    const list = state.model ? [state.model, ...GEMINI_MODELS.filter((m: string) => m !== state.model)] : GEMINI_MODELS.slice();
    let last: Error | null = null;
    for (const m of list) {
      let think = state.think[m] ?? "MINIMAL", media = state.media[m] ?? true;
      for (let tries = 0; tries < 4; tries++) {
        const r = await send("https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent", {
          method: "POST", headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
          body: JSON.stringify(geminiRequest(b64, mime, kind, think, media)),
        });
        const j = await r.json().catch(() => null);
        if (!r.ok && r.headers.get("x-should-retry") === "false") throw upstreamErr("Gemini", r, j);
        const raw = JSON.stringify(j || "");
        // 這個型號不吃這個思考等級／解析度：降一級再試，記住（同一個執行個體下次直接用）
        if (r.status === 400 && think && /think/i.test(raw)) { think = think === "MINIMAL" ? "LOW" : ""; state.think[m] = think; continue; }
        if (r.status === 400 && media && /media_?resolution/i.test(raw)) { media = false; state.media[m] = false; continue; }
        if (r.status === 404 || (r.status === 400 && /model|not found|is not supported|unknown name/i.test(raw))) { last = upstreamErr("Gemini", r, j); break; }
        if (!r.ok || !j?.candidates?.[0]?.content?.parts) throw upstreamErr("Gemini", r, j);
        state.model = m;
        const c = j.candidates && j.candidates[0], parts = (c && c.content && c.content.parts) || [];
        const t = parts.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text || "").join("").trim();
        return /^[（(]?沒有文字[）)]?$/.test(t) ? "" : t;
      }
    }
    throw last || new Error("Gemini：找不到能用的模型");
  }

  function tidy(t: string) {
    return String(t || "").replace(/\r/g, "").split("\n").map((l: string) => l.replace(/[ \t　]+/g, " ").trim())
      .filter((l: string) => l && l.replace(/[^㐀-鿿぀-ヿA-Za-z0-9가-힯]/g, "").length >= 1).join("\n").slice(0, 4000);
  }

  function keys() {
    const g = get("GOOGLE_API_KEY");
    return { vision: get("GOOGLE_VISION_KEY") || g, gemini: get("GEMINI_API_KEY") || g, engine: (get("OCR_ENGINE") || "auto").toLowerCase() };
  }

  return async function handler(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const K = keys();
    const ready = !!(K.vision || K.gemini);
    if (req.method === "GET") return json(req, 200, { ok: true, v: VERSION, ready, engine: K.engine });
    if (req.method !== "POST") return fail(req, 405, "method", "只接受 POST");

    // 登入、收據和辨識共用一個期限。不要把帳號授權、金鑰或圖檔轉交重新導向的服務。
    const deadline = AbortSignal.any([req.signal, AbortSignal.timeout(25000)]);
    const send: typeof fetch = (url, init = {}) => {
      const signal = init.signal ? AbortSignal.any([deadline, init.signal]) : deadline;
      signal.throwIfAborted();
      return fx(url, { ...init, redirect: "error", signal });
    };
    // 每次讀字都向 Auth 核對，請求結束後不保留登入憑證。
    let uid: string | undefined;
    try { uid = (await makeUserOf(get, send)(req))?.uid; }
    catch { return fail(req, 503, "auth_unavailable", "暫時無法核對登入狀態"); }
    if (!uid) return fail(req, 401, "auth", "請先登入餘溫再用後端讀字");
    if (!ready) return fail(req, 503, "no_key", "後端還沒設定 Google 金鑰：到 Supabase → Edge Functions → Secrets 加上 GOOGLE_API_KEY");

    let body: any = null;
    try { body = await req.json(); } catch { body = null; }
    let b64 = String((body && body.image) || "");
    let mime = String((body && body.mime) || "");
    const dm = /^data:([\w/+.-]+);base64,/.exec(b64);
    if (dm) { mime = mime || dm[1]; b64 = b64.slice(dm[0].length); }
    b64 = b64.replace(/\s+/g, "");
    if (!b64) return fail(req, 400, "bad_image", "沒有收到圖片");
    if (b64.length > MAX_B64) return fail(req, 413, "too_big", "圖片太大了（請小於 4MB）");
    if (!/^[A-Za-z0-9+/]+=*$/.test(b64)) return fail(req, 400, "bad_image", "圖片格式不對");
    if (!/^image\/(jpeg|png|webp|gif|bmp)$/.test(mime)) mime = "image/jpeg";
    const kind = kindOf(body && body.kind);

    // 舊客戶端沒有識別碼時仍執行額度檢查，但無法辨認重送的副本。
    const dispatch = body.dispatch === undefined ? crypto.randomUUID() : body.dispatch;
    if (typeof dispatch !== "string" || !UUID4.test(dispatch)) return fail(req, 400, "bad_dispatch", "讀字請求編號格式錯誤");
    const receipt = await claim(send, uid, dispatch);
    if (receipt === "duplicate") return fail(req, 409, "duplicate", "已受理同一筆讀字請求，不會重複送出");
    if (receipt === "minute") return fail(req, 429, "rate", "這一分鐘讀太多張了，等一下再試");
    if (receipt === "daily") return fail(req, 429, "rate", "今天讀字的次數用完了，明天再試");
    if (receipt !== "accepted" || deadline.aborted) return fail(req, 503, "unconfirmed", "未能確認讀字額度，請先檢查用量");

    const t0 = Date.now();
    const useVision = K.vision && K.engine !== "gemini" && !(K.engine === "auto" && state.visionOff > Date.now());
    try {
      if (useVision) {
        try {
          const t = await vision(send, K.vision, b64, kind);
          return json(req, 200, { text: tidy(t), engine: "vision", ms: Date.now() - t0, v: VERSION });
        } catch (e: any) {
          console.error("[ocr] vision", Number(e?.http) || 0, e?.off ? "disabled" : "failed");
          if (e.badKey) return fail(req, 502, "bad_key", "後端的 Google 金鑰不對，請到 Supabase Secrets 重新設定 GOOGLE_API_KEY");
          if (e.referrer) return fail(req, 502, "key_restricted", KEY_RESTRICTED);
          if (!(e.off && K.engine === "auto" && K.gemini)) throw e;
          state.visionOff = Date.now() + 10 * 60_000;   // 這把金鑰沒開 Vision：先改用 Gemini
          state.billing = !!e.billing;
        }
      }
      if (!K.gemini || K.engine === "vision") return fail(req, 502, "vision_off", state.billing ? "Cloud Vision 要先在 Google Cloud 幫專案綁定帳單（每月前 1000 張免費）" : "這把金鑰還不能用 Cloud Vision：到 Google Cloud 主控台啟用 Cloud Vision API");
      const t = await gemini(send, K.gemini, b64, mime, kind);
      return json(req, 200, { text: tidy(t), engine: "gemini", ms: Date.now() - t0, v: VERSION });
    } catch (e: any) {
      console.error("[ocr] failed", Number(e?.http) || 0, deadline.aborted ? "aborted" : "failed");
      if (e && e.referrer) return fail(req, 502, "key_restricted", KEY_RESTRICTED);
      if (e?.badKey) return fail(req, 502, "bad_key", "後端的 Google 金鑰無法使用");
      return fail(req, 502, "upstream", "無法確認讀字結果，請先檢查用量");
    }
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
