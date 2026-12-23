// 轉送函式（relay、mcp）共用：誰在用、今天用了幾次（審計 H2、M11）
//
// 登入：在函式裡用 Supabase Auth 的 /auth/v1/user 驗證 JWT（簽章、過期、帳號被刪都會被擋），不靠閘道的設定。
//   網站的公開金鑰（publishable／anon）不是登入憑證；匿名登入的帳號也不算（真的要用轉送就要有帳號）。
//   驗過的結果記 5 分鐘，而且不超過權杖本身的期限。
// 每天幾次：資料庫的 warmth_fn_hit（20261237_warmth_fn_quota.sql）。資料庫讀不到時先放行並記一筆，不讓轉送整個停掉。

import { needsSecond } from "./second.ts";

type Get = (k: string) => string;
export type Who = { uid: string; exp: number };

function jwtExp(t: string): number {
  try { const p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); return typeof p.exp === "number" ? p.exp * 1000 : 0; } catch { return 0; }
}

export function makeUserOf(get: Get, fx: typeof fetch) {
  const cache = new Map<string, Who>();
  const sbUrl = () => get("SUPABASE_URL").replace(/\/+$/, "");
  function publishable(): string {
    try { const m = JSON.parse(get("SUPABASE_PUBLISHABLE_KEYS") || "{}"); const k = m && (m.default || Object.values(m)[0]); return typeof k === "string" ? k : ""; } catch { return ""; }
  }
  // 回傳：登入的使用者；null＝沒登入或憑證無效；丟出錯誤＝Auth 暫時連不上（不要叫使用者重新登入）
  return async function userOf(req: Request): Promise<Who | null> {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (!m) return null;
    const token = m[1].trim();
    if (token.split(".").length !== 3) return null;              // 公開金鑰（sb_publishable_…）不是登入憑證
    const now = Date.now(), hit = cache.get(token);
    if (hit && hit.exp > now) return hit;
    const apikey = publishable() || get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || "";
    if (!sbUrl() || !apikey) throw new Error("auth not configured");
    const r = await fx(sbUrl() + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) {
      await r.text().catch(() => "");
      if (r.status >= 500 || r.status === 429) throw new Error("auth " + r.status);
      return null;
    }
    const u = await r.json().catch(() => null);
    if (!u || !u.id || u.is_anonymous === true || needsSecond(u, token)) return null;
    const exp = Math.min(now + 5 * 60_000, jwtExp(token) || now + 60_000);
    const who = { uid: String(u.id), exp };
    if (cache.size > 2000) cache.clear();
    cache.set(token, who);
    return who;
  };
}

// 每人每天幾次。max <= 0 ＝不限
export function makeDailyCap(get: Get, fx: typeof fetch, fn: string) {
  let warned = 0;
  return async function hit(uid: string, max: number): Promise<{ over: boolean; n: number | null }> {
    const url = get("SUPABASE_URL").replace(/\/+$/, ""), key = get("SUPABASE_SERVICE_ROLE_KEY");
    if (!(max > 0) || !url || !key) return { over: false, n: null };
    try {
      const r = await fx(url + "/rest/v1/rpc/warmth_fn_hit", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ p_user: uid, p_fn: fn, p_max: max }), signal: AbortSignal.timeout(5000) });
      const t = await r.text();
      if (!r.ok) throw new Error("db " + r.status + " " + t.slice(0, 120));
      const j = JSON.parse(t);
      return { over: !!j && j.ok === false, n: j && typeof j.n === "number" ? j.n : null };
    } catch (e) {
      if (Date.now() - warned > 600_000) { warned = Date.now(); console.warn("[" + fn + "] 每日次數讀不到，先放行：", e && (e as Error).message); }
      return { over: false, n: null };
    }
  };
}

// 設定值：沒設用預設；設 0 ＝不限
export function numConf(get: Get, k: string, dflt: number): number {
  const v = get(k);
  if (v === "") return dflt;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : dflt;
}
