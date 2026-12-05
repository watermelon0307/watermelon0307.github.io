// 餘溫 WARMTH · 帳號（Supabase Edge Function「account」）
//
// 現在做的事：在 App 裡刪除帳號（App Store／Google Play 的要求）。
//   * 只有本人能刪：要帶登入憑證，而且這張憑證是「剛剛（預設 10 分鐘內）用郵箱驗證碼驗證過」拿到的
//     （看 JWT 裡的 amr：otp／magiclink／recovery／email_change 的時間；用密碼登入、自動續期的不算）。
//   * 刪掉：雲端存檔與錄音室的檔案（Storage）、會員、額度、虹幣、身分、角色庫、推播裝置……（資料表 on delete cascade）、錯誤回報、登入帳號本身。
//   * 改成匿名保留：已付款的訂單、創作者商城的成交與帳本（帳號 id 清空，只留金額與時間；會計與法律需要）。
//   * 創作者還有可提現的錢或提現處理中：先不刪，回 409 creator_balance。
//   * 可以重複呼叫：做到一半失敗，再按一次會接著做完；帳號已經刪掉了再呼叫，回 { ok: true, already: true }。
//
// 先在 SQL Editor 執行 supabase/migrations/20261222_warmth_account_delete.sql。
// 部署：supabase functions deploy account --no-verify-jwt（登入在函式裡自己檢查）。
//
// Secrets（都選填；SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY、SUPABASE_ANON_KEY／SUPABASE_PUBLISHABLE_KEYS 由 Supabase 自動提供）
//   WARMTH_ORIGINS        允許呼叫的網站，逗號分隔（預設 https://watermelon0307.github.io；localhost 與 App 內的 capacitor://localhost、https://localhost 一律允許）
//   WARMTH_REAUTH_SEC     刪除前驗證碼的有效時間（秒，預設 600）
//
// 路由
//   GET  /account                     { ok, v }                                    函式有沒有部署好
//   GET  /account/summary             刪除前的摘要：身分數、雲端存檔大小、虹幣、會員、已付款訂單數、創作者餘額（要登入）
//   POST /account/delete              { confirm: "DELETE" } → { ok, keptOrders }     刪除帳號（要登入＋剛驗證過）
//   POST /account/phone/remove        移除手機號（要登入；帳號要還有驗證過的郵箱）

export type Env = { get(k: string): string | undefined };
const V = 1;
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

export function makeHandler(env: Env, fx: typeof fetch = fetch, clock: () => number = Date.now) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const hits = new Map<string, number[]>();

  const origins = () => (get("WARMTH_ORIGINS") || "https://watermelon0307.github.io").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  const allowed = (o: string) => !!o && (origins().includes(o) || /^(https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?|capacitor:\/\/localhost|ionic:\/\/localhost)$/.test(o));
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
  async function whoami(req: Request): Promise<{ uid: string; email: string; token: string } | { gone: true } | null> {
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
    return { uid: String(u.id), email: String(u.email || ""), token };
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

  async function removeFiles(uid: string): Promise<number> {
    const rows: { bucket: string; name: string }[] = (await rpc("warmth_account_files", { p_user: uid })) || [];
    let n = 0;
    for (const bucket of BUCKETS) {
      const names = rows.filter((r) => r && r.bucket === bucket && typeof r.name === "string" && r.name.startsWith(uid + "/")).map((r) => r.name);
      for (let i = 0; i < names.length; i += 900) {
        const chunk = names.slice(i, i + 900);
        const r = await call(sbUrl() + "/storage/v1/object/" + encodeURIComponent(bucket), { method: "DELETE", headers: svcHeaders(), body: JSON.stringify({ prefixes: chunk }) }, 20_000);
        if (!r.ok && r.status !== 404) throw Object.assign(new Error("storage " + r.status), { http: 502, step: "files" });
        n += chunk.length;
      }
    }
    return n;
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

  async function remove(req: Request, who: { uid: string; token: string }) {
    const b = await req.json().catch(() => ({}));
    if (!b || b.confirm !== "DELETE") return fail(req, 400, "confirm", "請先確認要刪除帳號");
    const at = freshAt(jwtPayload(who.token)), sec = Math.max(60, Number(get("WARMTH_REAUTH_SEC")) || 600);
    if (!at || clock() / 1000 - at > sec) return fail(req, 403, "reauth", "為了確認是你本人，請先用郵箱驗證碼再驗證一次");
    if (limited("del:" + who.uid, 3)) return fail(req, 429, "rate", "試太多次了，請 10 分鐘後再試");
    if (!service()) return fail(req, 503, "not_ready", "刪除帳號的功能還沒設定好");

    // 1) 資料庫：先檢查能不能刪（創作者還有錢沒領就停在這裡，什麼都不動），再刪除／匿名
    let purged: any;
    try { purged = await rpc("warmth_account_purge", { p_user: who.uid }); } catch (e: any) {
      if (e && e.http === 404) return fail(req, 503, "not_ready", "刪除帳號的功能還沒設定好（資料庫）");
      throw e;
    }
    if (!purged || purged.ok !== true) {
      if (purged && purged.reason === "creator_balance") return fail(req, 409, "creator_balance", "你在創作者商城還有可提現的收入或提現處理中，請先處理完款項再刪除帳號", { balanceFen: purged.balanceFen || 0, pendingWithdrawals: purged.pendingWithdrawals || 0 });
      return fail(req, 500, "server", "刪除沒有完成，請稍後再試");
    }
    // 2) 雲端檔案
    let files = 0;
    try { files = await removeFiles(who.uid); } catch (_e) { return fail(req, 502, "files", "雲端檔案沒刪完，請再按一次（已經刪掉的不會重來）"); }
    // 3) 登入帳號本身（其他資料表 on delete cascade）
    let r: Response;
    try { r = await call(sbUrl() + "/auth/v1/admin/users/" + encodeURIComponent(who.uid), { method: "DELETE", headers: svcHeaders(), body: JSON.stringify({ should_soft_delete: false }) }); } catch { return fail(req, 502, "auth", "登入帳號沒刪掉，請再按一次"); }
    if (!r.ok && r.status !== 404) return fail(req, 502, "auth", "登入帳號沒刪掉，請再按一次");
    return json(req, 200, { ok: true, keptOrders: Number(purged.keptOrders) || 0, files });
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
      const who = await whoami(req);
      if (who && "gone" in who) {
        if (req.method === "POST" && path === "/delete") return json(req, 200, { ok: true, already: true });
        return fail(req, 401, "auth", "這個帳號已經不在了");
      }
      if (!who) return fail(req, 401, "auth", "請先登入");
      if (req.method === "GET" && path === "/summary") return await summary(req, who);
      if (req.method === "POST" && path === "/delete") return await remove(req, who);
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
