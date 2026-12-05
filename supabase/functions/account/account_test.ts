// account 函式（刪除帳號）的路由測試：不連網、不用真的 Supabase。
//   node supabase/functions/account/account_test.ts      （Node 22.6 以上，直接跑 TypeScript）
// 用假的 Auth／PostgREST／Storage，檢查：要剛驗證過才能刪、順序（先檢查再刪檔案、最後刪帳號）、可以重複呼叫、回應裡沒有金鑰。
import assert from "node:assert/strict";
import { makeHandler, jwtPayload, freshAt } from "./index.ts";

const UID = "11111111-2222-3333-4444-555555555555";
const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const tok = (amr: { method: string; timestamp: number }[]) => "h." + b64u({ sub: UID, amr, exp: NOW / 1000 + 3600 }) + ".sig";
const fresh = tok([{ method: "otp", timestamp: NOW / 1000 - 60 }]);

type Opts = { user?: "ok" | "gone" | "bad" | "down"; purge?: any; drop?: any; files?: { bucket: string; name: string }[]; storage?: number; admin?: number; noTables?: boolean; env?: Record<string, string> };
function setup(o: Opts = {}) {
  const log: string[] = [];
  const env: Record<string, string> = { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_ROLE_KEY: "svc-secret", SUPABASE_ANON_KEY: "anon", ...(o.env || {}) };
  const fx = (async (url: string, init: any = {}) => {
    const u = new URL(String(url));
    const m = (init.method || "GET").toUpperCase();
    if (u.pathname === "/auth/v1/user") {
      log.push("user");
      if (o.user === "down") throw new TypeError("fetch failed");
      if (o.user === "gone") return new Response(JSON.stringify({ code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" }), { status: 403 });
      if (o.user === "bad") return new Response(JSON.stringify({ code: 403, error_code: "bad_jwt" }), { status: 403 });
      return new Response(JSON.stringify({ id: UID, email: "mei@example.com" }));
    }
    if (u.pathname.startsWith("/rest/v1/rpc/")) {
      const fn = u.pathname.slice("/rest/v1/rpc/".length);
      log.push("rpc:" + fn + ":" + JSON.parse(init.body).p_user);
      assert.equal(init.headers.Authorization, "Bearer svc-secret");
      if (o.noTables) return new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 });
      if (fn === "warmth_account_purge") return new Response(JSON.stringify(o.purge ?? { ok: true, keptOrders: 2, droppedOrders: 1 }));
      if (fn === "warmth_account_files") return new Response(JSON.stringify(o.files ?? []));
      if (fn === "warmth_account_drop_phone") return new Response(JSON.stringify(o.drop ?? { ok: true }));
      if (fn === "warmth_account_summary") return new Response(JSON.stringify({ identities: 2, saveBytes: 1024, coins: 30, tier: "free", paidOrders: 1, blocked: null }));
    }
    if (u.pathname.startsWith("/storage/v1/object/")) {
      const b = JSON.parse(init.body);
      log.push("storage:" + m + ":" + decodeURIComponent(u.pathname.slice("/storage/v1/object/".length)) + ":" + b.prefixes.length);
      return new Response("[]", { status: o.storage || 200 });
    }
    if (u.pathname.startsWith("/auth/v1/admin/users/")) {
      log.push("admin:" + m + ":" + u.pathname.split("/").pop());
      return new Response("{}", { status: o.admin || 200 });
    }
    return new Response("?", { status: 599 });
  }) as unknown as typeof fetch;
  const h = makeHandler({ get: (k: string) => env[k] }, fx, () => NOW);
  const call = (method: string, path: string, body?: unknown, token = fresh, origin = "https://watermelon0307.github.io") => h(new Request("https://x.test/functions/v1/account" + path, {
    method, headers: { authorization: "Bearer " + token, "content-type": "application/json", origin }, body: body === undefined ? undefined : JSON.stringify(body),
  }));
  return { log, call, h };
}
const body = async (r: Response) => { const t = await r.text(); assert.ok(!/svc-secret/.test(t), "回應裡不可以有 service role"); return JSON.parse(t); };

// JWT 解析與「剛驗證過」
{
  assert.equal(jwtPayload(fresh).sub, UID);
  assert.equal(jwtPayload("nope"), null);
  assert.equal(freshAt({ amr: [{ method: "password", timestamp: 100 }, { method: "otp", timestamp: 50 }] }), 50);
  assert.equal(freshAt({ amr: [{ method: "password", timestamp: 100 }] }), 0);
  assert.equal(freshAt({ amr: [{ method: "recovery", timestamp: 70 }, { method: "magiclink", timestamp: 90 }] }), 90);
  assert.equal(freshAt(null), 0);
}

// 健康檢查不用登入；CORS 允許官網與 App 內的來源，不允許陌生網站
{
  const { call } = setup();
  const r = await call("GET", "");
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, v: 1 });
  assert.equal(r.headers.get("access-control-allow-origin"), "https://watermelon0307.github.io");
  const app = await call("GET", "/", undefined, fresh, "capacitor://localhost");
  assert.equal(app.headers.get("access-control-allow-origin"), "capacitor://localhost");
  const evil = await call("GET", "/", undefined, fresh, "https://evil.test");
  assert.equal(evil.headers.get("access-control-allow-origin"), null);
}

// 沒登入、憑證壞掉 → 401
{
  const { call } = setup({ user: "bad" });
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 401);
  assert.equal((await body(r)).error, "auth");
}

// 登入服務連不上 → 503 network
{
  const { call } = setup({ user: "down" });
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 503);
  assert.equal((await body(r)).error, "network");
}

// 沒有確認字 → 400，什麼都沒動
{
  const { call, log } = setup();
  const r = await call("POST", "/delete", {});
  assert.equal(r.status, 400);
  assert.equal((await body(r)).error, "confirm");
  assert.deepEqual(log, ["user"]);
}

// 用密碼登入的憑證、或驗證碼超過 10 分鐘 → 403 reauth，什麼都沒動
{
  const { call, log } = setup();
  const pw = await call("POST", "/delete", { confirm: "DELETE" }, tok([{ method: "password", timestamp: NOW / 1000 - 5 }]));
  assert.equal(pw.status, 403);
  assert.equal((await body(pw)).error, "reauth");
  const old = await call("POST", "/delete", { confirm: "DELETE" }, tok([{ method: "otp", timestamp: NOW / 1000 - 601 }]));
  assert.equal(old.status, 403);
  assert.ok(!log.some((x) => x.startsWith("rpc") || x.startsWith("admin") || x.startsWith("storage")));
}
// WARMTH_REAUTH_SEC 可以放寬
{
  const { call } = setup({ env: { WARMTH_REAUTH_SEC: "1800" } });
  const r = await call("POST", "/delete", { confirm: "DELETE" }, tok([{ method: "otp", timestamp: NOW / 1000 - 900 }]));
  assert.equal(r.status, 200);
}

// 正常刪除：先 purge（資料庫）→ 刪檔案（每個 bucket 一次，只刪自己資料夾裡的）→ 刪登入帳號
{
  const files = [
    { bucket: "warmth-saves", name: UID + "/main/chat.db" }, { bucket: "warmth-saves", name: UID + "/main/img/1.webp" },
    { bucket: "studio", name: UID + "/job1/song.m4a" }, { bucket: "studio", name: "someone-else/x.m4a" },
  ];
  const { call, log } = setup({ files });
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, keptOrders: 2, files: 3 });
  assert.deepEqual(log, [
    "user", "rpc:warmth_account_purge:" + UID, "rpc:warmth_account_files:" + UID,
    "storage:DELETE:warmth-saves:2", "storage:DELETE:studio:1", "admin:DELETE:" + UID,
  ]);
}

// 檔案很多：每 900 個分一批
{
  const files = Array.from({ length: 2000 }, (_, i) => ({ bucket: "warmth-saves", name: UID + "/f" + i }));
  const { call, log } = setup({ files });
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 200);
  assert.deepEqual(log.filter((x) => x.startsWith("storage")), ["storage:DELETE:warmth-saves:900", "storage:DELETE:warmth-saves:900", "storage:DELETE:warmth-saves:200"]);
}

// 創作者還有錢沒領 → 409，不刪檔案、不刪帳號
{
  const { call, log } = setup({ purge: { ok: false, reason: "creator_balance", balanceFen: 12300, pendingWithdrawals: 0 } });
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 409);
  const j = await body(r);
  assert.equal(j.error, "creator_balance");
  assert.equal(j.balanceFen, 12300);
  assert.ok(!log.some((x) => x.startsWith("storage") || x.startsWith("admin")));
}

// 資料庫還沒執行 migration → 503 not_ready，不刪帳號
{
  const { call, log } = setup({ noTables: true });
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 503);
  assert.equal((await body(r)).error, "not_ready");
  assert.ok(!log.some((x) => x.startsWith("admin")));
}

// Storage 出錯 → 502 files，帳號還在（再按一次會接著做）
{
  const { call, log } = setup({ files: [{ bucket: "warmth-saves", name: UID + "/a" }], storage: 500 });
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 502);
  assert.equal((await body(r)).error, "files");
  assert.ok(!log.some((x) => x.startsWith("admin")));
}

// 刪登入帳號時已經不在（404）也算成功；Admin API 其他錯誤 → 502 auth
{
  const a = setup({ admin: 404 });
  assert.equal((await a.call("POST", "/delete", { confirm: "DELETE" })).status, 200);
  const b = setup({ admin: 500 });
  const r = await b.call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 502);
  assert.equal((await body(r)).error, "auth");
}

// 帳號已經刪掉了（憑證是真的、帳號不在）→ 再呼叫回 ok already，不再動任何東西
{
  const { call, log } = setup({ user: "gone" });
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, already: true });
  assert.deepEqual(log, ["user"]);
  const s = await call("GET", "/summary");
  assert.equal(s.status, 401);
}

// 每個帳號 10 分鐘最多 3 次
{
  const { call } = setup({ admin: 500 });
  for (let i = 0; i < 3; i++) assert.equal((await call("POST", "/delete", { confirm: "DELETE" })).status, 502);
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 429);
  assert.equal((await body(r)).error, "rate");
}

// 摘要
{
  const { call, log } = setup();
  const r = await call("GET", "/summary");
  assert.equal(r.status, 200);
  const j = await body(r);
  assert.equal(j.summary.identities, 2);
  assert.ok(log.includes("rpc:warmth_account_summary:" + UID));
  const n = setup({ noTables: true });
  assert.equal((await n.call("GET", "/summary")).status, 503);
}

// 移除手機號：成功、沒有郵箱擋下、資料庫還沒設定
{
  const ok = setup();
  const r = await ok.call("POST", "/phone/remove", {});
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, already: false });
  assert.ok(ok.log.includes("rpc:warmth_account_drop_phone:" + UID));
  const noEmail = setup({ drop: { ok: false, reason: "no_email" } });
  const r2 = await noEmail.call("POST", "/phone/remove", {});
  assert.equal(r2.status, 409);
  assert.equal((await body(r2)).error, "no_email");
  const nt = setup({ noTables: true });
  assert.equal((await nt.call("POST", "/phone/remove", {})).status, 503);
  const anon = setup({ user: "bad" });
  assert.equal((await anon.call("POST", "/phone/remove", {})).status, 401);
}

// 沒有的路徑、OPTIONS
{
  const { call, h } = setup();
  assert.equal((await call("GET", "/nope")).status, 404);
  const o = await h(new Request("https://x.test/functions/v1/account/delete", { method: "OPTIONS", headers: { origin: "https://watermelon0307.github.io" } }));
  assert.equal(o.status, 204);
  assert.match(o.headers.get("access-control-allow-headers") || "", /authorization/);
}

console.log("account ok");
