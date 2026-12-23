// 餘溫 WARMTH · 帳號（Supabase Edge Function「account」）
//
// 現在做的事：在 App 裡註銷帳號（App Store／Google Play 的要求）。
//   * 提出註銷後等 10 天才真的刪除，期間隨時可以撤回；到期由排程呼叫 /sweep 執行。
//     （防止註銷再註冊重複領新用戶的免費額度；也讓好友有時間存下聊天。）
//   * 只有本人能提出：要帶登入憑證，而且這張憑證是「剛剛（預設 10 分鐘內）用驗證碼驗證過」拿到的
//     （看 JWT 裡的 amr：otp／magiclink／recovery／email_change 的時間；用密碼登入、自動續期的不算）。
//     開了兩步驟驗證的帳號，還要是完成第二步的登入（aal2）。
//   * 刪掉：雲端存檔與錄音室的檔案（Storage）、會員、額度、虹幣、身分、角色庫、推播裝置……（資料表 on delete cascade）、好友與聊天、錯誤回報、登入帳號本身。
//   * 留下雜湊（信箱、手機、裝置、付款人各一個，HMAC，400 天後刪除）：只用來擋重複領新用戶優惠。
//   * 改成匿名保留：已付款的訂單、創作者商城的成交與帳本（帳號 id 清空，只留金額與時間；會計與法律需要）。
//   * 創作者還有可提現的錢或提現處理中：不能提出（409 creator_balance）；到期時才發現有，就先不刪，之後每天再試。
//   * 執行到一半失敗，下一次 /sweep 會接著做完。
//
// 先在 SQL Editor 執行 supabase/migrations/20261222_warmth_account_delete.sql、20270505_warmth_link_safety.sql、20270506_warmth_account_closing.sql，
// 再執行 supabase/sql/account-closing.sql（每小時叫一次 /sweep）。
// 部署：supabase functions deploy account --no-verify-jwt（登入在函式裡自己檢查）。
//
// Secrets（都選填；SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY、SUPABASE_ANON_KEY／SUPABASE_PUBLISHABLE_KEYS 由 Supabase 自動提供）
//   WARMTH_ORIGINS        允許呼叫的網站，逗號分隔（預設 https://watermelon0307.github.io；localhost 與 App 內的 capacitor://localhost、https://localhost 一律允許）
//   WARMTH_REAUTH_SEC     刪除前驗證碼的有效時間（秒，預設 600）
//
// 路由
//   GET  /account                     { ok, v }                                    函式有沒有部署好
//   GET  /account/summary             刪除前的摘要：身分數、雲端存檔大小、虹幣、會員、已付款訂單數、創作者餘額（要登入）
//   GET  /account/closing             { ok, closing: null | { asked, due, started, stuck } }  有沒有在註銷（要登入）
//   POST /account/delete              { confirm: "CLOSE" } → { ok, closing }         提出註銷，10 天後刪除（要登入＋剛驗證過）；舊版送 "DELETE" 會請他更新
//   POST /account/keep                撤回註銷（要登入）
//   POST /account/sweep               排程用（標頭 x-warmth-cron）：執行到期的註銷
//   POST /account/phone/remove        移除手機號（要登入；帳號要還有驗證過的郵箱）

import { originOk, siteList } from "../_shared/origins.ts";
import { needsSecond } from "../_shared/second.ts";

export type Env = { get(k: string): string | undefined };
const V = 2;
const FRESH_METHODS = new Set(["otp", "magiclink", "recovery", "email_change", "email/signup", "signup", "invite"]);
const BUCKETS = ["warmth-saves", "studio"];

// JWT 的內容（簽章已經由 /auth/v1/user 驗過，這裡只讀欄位）
export function jwtPayload(token: string): any {
  const p = String(token || "").split(".")[1];
  if (!p) return null;
  try {
    const b = p.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((p.length + 3) % 4);
    const bin = atob(b), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { return null; }
}
// 最近一次「用郵箱驗證碼（或等同的一次性連結）」驗證的時間（秒）；沒有就 0
export function freshAt(payload: any): number {
  const amr = payload && Array.isArray(payload.amr) ? payload.amr : [];
  let t = 0;
  for (const a of amr) {
    const m = a && String(a.method || "");
    const ts = Number(a && a.timestamp) || 0;
    if (FRESH_METHODS.has(m) && ts > t) t = ts;
  }
  return t;
}

// 信箱整理成同一個寫法：大小寫、+標籤、Gmail 的點都算同一個信箱（只拿來算雜湊，不寄信）
export function mailKey(email: string): string {
  const [a, d] = String(email || "").trim().toLowerCase().split("@");
  if (!a || !d) return "";
  const host = d === "googlemail.com" ? "gmail.com" : d, box = a.split("+")[0];
  return (host === "gmail.com" ? box.replace(/\./g, "") : box) + "@" + host;
}
// 跟 llm 用同一把鑰匙（service role 衍生）與同一種寫法，兩邊算出來才會一樣
export async function goneMark(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode("warmth-claim|" + key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
  return Array.from(sig.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function makeHandler(env: Env, fx: typeof fetch = fetch, clock: () => number = Date.now) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const hits = new Map<string, number[]>();

  const allowed = (o: string) => originOk(o, siteList(get("WARMTH_ORIGINS")));   // 網站＋App（capacitor://localhost、https://localhost）＋本機測試：_shared/origins.ts
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  const fail = (req: Request, status: number, code: string, message: string, extra: Record<string, unknown> = {}) => json(req, status, { ok: false, error: code, message, ...extra });

  const sbUrl = () => get("SUPABASE_URL").replace(/\/+$/, "");
  const service = () => get("SUPABASE_SERVICE_ROLE_KEY");
  function publishable(): string {
    try { const m = JSON.parse(get("SUPABASE_PUBLISHABLE_KEYS") || "{}"); const k = m && (m.default || Object.values(m)[0]); return typeof k === "string" ? k : ""; } catch { return ""; }
  }
  // 逾時：外部請求最多等這麼久
  async function call(url: string, init: RequestInit = {}, ms = 10_000): Promise<Response> {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
    try { return await fx(url, { ...init, signal: ac.signal }); } finally { clearTimeout(t); }
  }
  const svcHeaders = (extra: Record<string, string> = {}) => ({ apikey: service(), Authorization: "Bearer " + service(), "Content-Type": "application/json", ...extra });

  // 登入的是誰：{ uid, email, token } ｜ { gone: true }（憑證是真的，但帳號已經不在了）｜ null
  async function whoami(req: Request): Promise<{ uid: string; email: string; token: string; second?: boolean } | { gone: true } | null> {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (!m) return null;
    const token = m[1].trim();
    const apikey = publishable() || get("SUPABASE_ANON_KEY") || "";
    if (!sbUrl() || !apikey) return null;
    let r: Response;
    try { r = await call(sbUrl() + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey } }); } catch { throw Object.assign(new Error("auth unreachable"), { http: 503 }); }
    if (!r.ok) {
      const e = await r.json().catch(() => ({}));
      // GoTrue 先驗 JWT 簽章才找帳號：user_not_found 代表憑證是真的、帳號已經刪掉了
      if ((r.status === 403 || r.status === 404) && /user_not_found/.test(String(e && (e.error_code || e.code || "")))) return { gone: true };
      return null;
    }
    const u = await r.json().catch(() => null);
    if (!u || !u.id) return null;
    // 開了兩步驟、這張憑證還沒過第二步：什麼都不能做
    const second = needsSecond(u, token);
    return { uid: String(u.id), email: String(u.email || ""), token, second };
  }

  async function db(path: string, init: RequestInit = {}): Promise<any> {
    const r = await call(sbUrl() + "/rest/v1/" + path, { ...init, headers: svcHeaders({ Prefer: "return=representation", ...((init.headers as Record<string, string>) || {}) }) });
    const t = await r.text();
    if (!r.ok) throw Object.assign(new Error("db " + r.status), { http: r.status, body: t.slice(0, 200) });
    return t ? JSON.parse(t) : null;
  }
  const rpc = (fn: string, args: unknown) => db("rpc/" + fn, { method: "POST", body: JSON.stringify(args) });

  // 每個帳號 10 分鐘最多 n 次
  function limited(key: string, n: number, windowMs = 10 * 60_000): boolean {
    const now = clock(), arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= n) { hits.set(key, arr); return true; }
    arr.push(now); hits.set(key, arr);
    if (hits.size > 5000) hits.clear();
    return false;
  }

  // 資料 API 一次最多回 1000 列，檔案比這多的要一直拿到沒有為止。沒刪完就丟錯：登入帳號還留著，下次再接著刪
  async function removeFiles(uid: string): Promise<number> {
    let n = 0;
    for (let round = 0; round < 40; round++) {
      const rows: { bucket: string; name: string }[] = ((await rpc("warmth_account_files", { p_user: uid })) || []).filter((r: any) => r && BUCKETS.includes(r.bucket) && typeof r.name === "string" && r.name.startsWith(uid + "/"));
      if (!rows.length) return n;
      for (const bucket of BUCKETS) {
        const names = rows.filter((r) => r.bucket === bucket).map((r) => r.name);
        for (let i = 0; i < names.length; i += 900) {
          const chunk = names.slice(i, i + 900);
          const r = await call(sbUrl() + "/storage/v1/object/" + encodeURIComponent(bucket), { method: "DELETE", headers: svcHeaders(), body: JSON.stringify({ prefixes: chunk }) }, 20_000);
          if (!r.ok && r.status !== 404) throw Object.assign(new Error("storage " + r.status), { http: 502, step: "files" });
          n += chunk.length;
        }
      }
    }
    throw Object.assign(new Error("files left"), { http: 502, step: "files" });
  }

  async function summary(req: Request, who: { uid: string }) {
    try {
      const s = await rpc("warmth_account_summary", { p_user: who.uid });
      return json(req, 200, { ok: true, summary: s });
    } catch (e: any) {
      if (e && e.http === 404) return fail(req, 503, "not_ready", "刪除帳號的功能還沒設定好（資料庫）");
      throw e;
    }
  }

  const missing = (e: any) => !!e && e.http === 404;
  async function closing(req: Request, who: { uid: string }) {
    try { return json(req, 200, { ok: true, closing: (await rpc("warmth_account_closing", { p_user: who.uid })) || null }); }
    catch (e: any) { if (missing(e)) return fail(req, 503, "not_ready", "註銷帳號還沒開通"); throw e; }
  }

  // 提出註銷：只記下日期，10 天後由 sweep 執行
  async function ask(req: Request, who: { uid: string; token: string }) {
    const b = await req.json().catch(() => ({}));
    if (b && b.confirm === "DELETE") return fail(req, 409, "update", "請更新餘溫後再註銷帳號");   // 舊版會立刻清掉這台裝置，不能讓它以為成功了
    if (!b || b.confirm !== "CLOSE") return fail(req, 400, "confirm", "請先確認要註銷帳號");
    const at = freshAt(jwtPayload(who.token)), sec = Math.max(60, Number(get("WARMTH_REAUTH_SEC")) || 600);
    if (!at || clock() / 1000 - at > sec) return fail(req, 403, "reauth", "為了確認是你本人，請先用驗證碼再驗證一次");
    if (limited("del:" + who.uid, 5)) return fail(req, 429, "rate", "試太多次了，請 10 分鐘後再試");
    if (!service()) return fail(req, 503, "not_ready", "註銷帳號還沒開通");
    let r: any;
    try { r = await rpc("warmth_account_close", { p_user: who.uid }); } catch (e: any) { if (missing(e)) return fail(req, 503, "not_ready", "註銷帳號還沒開通"); throw e; }
    if (r && r.ok === true) return json(req, 200, { ok: true, closing: { asked: r.asked, due: r.due } });
    if (r && r.reason === "creator_balance") return fail(req, 409, "creator_balance", "創作者收入還沒提領完，請先處理款項再註銷");
    if (r && r.reason === "often") return fail(req, 429, "often", "今天提出太多次了，請明天再試");   // 每次都會通知所有好友
    return fail(req, 500, "server", "沒有提出成功，請稍後再試");
  }

  async function keep(req: Request, who: { uid: string }) {
    if (limited("keep:" + who.uid, 10)) return fail(req, 429, "rate", "試太多次了，請 10 分鐘後再試");
    let r: any;
    try { r = await rpc("warmth_account_keep", { p_user: who.uid }); } catch (e: any) { if (missing(e)) return fail(req, 503, "not_ready", "註銷帳號還沒開通"); throw e; }
    if (r && r.ok === true) return json(req, 200, { ok: true, closing: null });
    return fail(req, 409, "started", "已經開始刪除，不能撤回了");
  }

  // 真的刪除一個到期的帳號。每一步都能重來：中途失敗，下次 sweep 從頭再走一遍
  async function finish(uid: string): Promise<string> {
    const u = await call(sbUrl() + "/auth/v1/admin/users/" + encodeURIComponent(uid), { headers: svcHeaders() });
    if (u.status === 404) return "gone";
    if (!u.ok) throw new Error("auth " + u.status);
    const user = await u.json().catch(() => ({})), marks: string[] = [], mail = mailKey(String(user.email || "")), phone = String(user.phone || "").replace(/\D/g, "");
    if (mail) marks.push("m:" + await goneMark(service(), "mail:" + mail));
    if (phone) marks.push("p:" + await goneMark(service(), "phone:" + phone));
    // 1) 再確認一次日期、欠款，留下雜湊；之後就不能撤回
    const b = await rpc("warmth_account_begin", { p_user: uid, p_marks: marks });
    if (!b || b.ok !== true) return String(b && b.reason || "stop");
    // 2) 資料庫 3) 檔案 4) 登入帳號（其他資料表 on delete cascade）
    const purged = await rpc("warmth_account_purge", { p_user: uid });
    if (!purged || purged.ok !== true) return String(purged && purged.reason || "stop");
    await removeFiles(uid);
    const r = await call(sbUrl() + "/auth/v1/admin/users/" + encodeURIComponent(uid), { method: "DELETE", headers: svcHeaders(), body: JSON.stringify({ should_soft_delete: false }) }, 20_000);
    if (!r.ok && r.status !== 404) throw new Error("auth delete " + r.status);
    return "done";
  }
  // 一次拿幾個，還有人在排就接著拿，做到 ms 用完為止（同一個帳號剛試過，半小時內不會再拿到）
  async function sweep(max = 5, ms = 0) {
    const t0 = clock(); let done = 0, left = 0;
    for (;;) {
      const ids: string[] = (await rpc("warmth_account_due", { p_max: max })) || [];
      for (const id of ids) {
        try { const s = await finish(id); if (s === "done" || s === "gone") done++; else { left++; console.warn("[account] 註銷先跳過：" + s); } }
        catch (e: any) { left++; console.error("[account] 註銷沒做完，下次再接著做：", e && e.message); }   // 不記是誰
      }
      if (ids.length < max || clock() - t0 >= ms) return { done, left };
    }
  }
  let swept = 0;
  // 排程沒裝好也不會永遠不刪：有人用到這個函式時順便檢查，一小時最多一次
  function nudge() {
    if (!service() || clock() - swept < 3600_000) return;
    swept = clock();
    const job = sweep(2).catch(() => null), E = (globalThis as any).EdgeRuntime;
    if (E && typeof E.waitUntil === "function") E.waitUntil(job);
  }

  // 移除手機號：要還有驗證過的郵箱（不然會登不進來）
  async function dropPhone(req: Request, who: { uid: string }) {
    if (limited("phone:" + who.uid, 5)) return fail(req, 429, "rate", "試太多次了，請 10 分鐘後再試");
    let r: any;
    try { r = await rpc("warmth_account_drop_phone", { p_user: who.uid }); } catch (e: any) {
      if (e && e.http === 404) return fail(req, 503, "not_ready", "這個功能還沒設定好（資料庫）");
      throw e;
    }
    if (r && r.ok === true) return json(req, 200, { ok: true, already: !!r.already });
    if (r && r.reason === "no_email") return fail(req, 409, "no_email", "先加上並驗證郵箱，才能移除手機號（不然會登不進來）");
    return fail(req, 500, "server", "沒有移除成功，請稍後再試");
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    const path = (url.pathname.replace(/^.*?\/account(?=\/|$)/, "") || "/").replace(/\/+$/, "") || "/";
    try {
      if (req.method === "GET" && path === "/") return json(req, 200, { ok: true, v: V });
      if (req.method === "POST" && path === "/sweep") {
        const given = req.headers.get("x-warmth-cron") || "";
        if (!given || !service() || (await rpc("warmth_cron_ok", { s: given }).catch(() => false)) !== true) return fail(req, 401, "cron", "排程密語不對");
        return json(req, 200, { ok: true, ...(await sweep(5, 45_000)) });   // 排程等 60 秒
      }
      const who = await whoami(req);
      if (who && "gone" in who) {
        if (req.method === "POST" && path === "/delete") return json(req, 200, { ok: true, already: true });
        return fail(req, 401, "auth", "這個帳號已經不在了");
      }
      if (!who) return fail(req, 401, "auth", "請先登入");
      if (who.second) return fail(req, 403, "second", "還差一步，請完成兩步驟驗證");
      nudge();
      if (req.method === "GET" && path === "/closing") return await closing(req, who);
      if (req.method === "POST" && path === "/keep") return await keep(req, who);
      if (req.method === "GET" && path === "/summary") return await summary(req, who);
      if (req.method === "POST" && path === "/delete") return await ask(req, who);
      if (req.method === "POST" && path === "/phone/remove") return await dropPhone(req, who);
      return fail(req, 404, "not_found", "沒有這個路徑");
    } catch (e: any) {
      console.error("[account] failed:", e && e.message);       // 不記郵箱、憑證
      if (e && e.http === 503) return fail(req, 503, "network", "連不上登入服務，請稍後再試");
      return fail(req, 500, "server", "後端出錯了，請稍後再試");
    }
  };
}

const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
