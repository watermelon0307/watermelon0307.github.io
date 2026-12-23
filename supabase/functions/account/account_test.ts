// account 函式（刪除帳號）的路由測試：不連網、不用真的 Supabase。
//   node supabase/functions/account/account_test.ts      （Node 22.6 以上，直接跑 TypeScript）
// 用假的 Auth／PostgREST／Storage，檢查：要剛驗證過（開了兩步驟還要完成第二步）才能提出、十天後才由排程刪、順序（先留雜湊與檢查，再刪檔案，最後刪帳號）、可以撤回、中途失敗會接著做、回應裡沒有金鑰。
import assert from "node:assert/strict";
import { makeHandler, jwtPayload, freshAt, mailKey, goneMark } from "./index.ts";

const UID = "11111111-2222-3333-4444-555555555555";
const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const tok = (amr: { method: string; timestamp: number }[]) => "h." + b64u({ sub: UID, amr, exp: NOW / 1000 + 3600 }) + ".sig";
const fresh = tok([{ method: "otp", timestamp: NOW / 1000 - 60 }]);

type Opts = { user?: "ok" | "gone" | "bad" | "down"; purge?: any; drop?: any; files?: { bucket: string; name: string }[]; storage?: number; admin?: number; noTables?: boolean; close?: any; keep?: any; due?: string[]; begin?: any; factors?: any[]; env?: Record<string, string>; stuck?: boolean; queue?: string[]; each?: number };   // queue＝排隊等著刪的人；each＝刪一個花幾毫秒
function setup(o: Opts = {}) {
  let now = NOW;
  const log: string[] = [], left = [...(o.files ?? [])];   // 檔案真的會被刪掉；資料 API 一次最多回 1000 列
  const env: Record<string, string> = { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_ROLE_KEY: "svc-secret", SUPABASE_ANON_KEY: "anon", ...(o.env || {}) };
  const fx = (async (url: string, init: any = {}) => {
    const u = new URL(String(url));
    const m = (init.method || "GET").toUpperCase();
    if (u.pathname === "/auth/v1/user") {
      log.push("user");
      if (o.user === "down") throw new TypeError("fetch failed");
      if (o.user === "gone") return new Response(JSON.stringify({ code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" }), { status: 403 });
      if (o.user === "bad") return new Response(JSON.stringify({ code: 403, error_code: "bad_jwt" }), { status: 403 });
      return new Response(JSON.stringify({ id: UID, email: "mei@example.com", factors: o.factors }));
    }
    if (u.pathname.startsWith("/rest/v1/rpc/")) {
      const fn = u.pathname.slice("/rest/v1/rpc/".length);
      const args = JSON.parse(init.body);
      if (fn === "warmth_cron_ok") return new Response(JSON.stringify(args.s === "cron-secret"));
      if (fn === "warmth_account_due" && o.queue) return new Response(JSON.stringify(o.queue.splice(0, args.p_max)));
      if (fn === "warmth_account_due" && !o.due) return new Response("[]");
      log.push("rpc:" + fn + ":" + args.p_user + (args.p_marks ? ":" + args.p_marks.map((m: string) => m.slice(0, 2)).join("") : ""));
      assert.equal(init.headers.Authorization, "Bearer svc-secret");
      if (o.noTables) return new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 });
      if (fn === "warmth_account_purge") return new Response(JSON.stringify(o.purge ?? { ok: true, keptOrders: 2, droppedOrders: 1 }));
      if (fn === "warmth_account_close") return new Response(JSON.stringify(o.close ?? { ok: true, asked: "2026-12-05T12:00:00Z", due: "2026-12-15T12:00:00Z" }));
      if (fn === "warmth_account_keep") return new Response(JSON.stringify(o.keep ?? { ok: true }));
      if (fn === "warmth_account_closing") return new Response("null");
      if (fn === "warmth_account_due") return new Response(JSON.stringify(o.due));
      if (fn === "warmth_account_begin") return new Response(JSON.stringify(o.begin ?? { ok: true }));
      if (fn === "warmth_account_files") return new Response(JSON.stringify(left.slice(0, 1000)));
      if (fn === "warmth_account_drop_phone") return new Response(JSON.stringify(o.drop ?? { ok: true }));
      if (fn === "warmth_account_summary") return new Response(JSON.stringify({ identities: 2, saveBytes: 1024, coins: 30, tier: "free", paidOrders: 1, blocked: null }));
    }
    if (u.pathname.startsWith("/storage/v1/object/")) {
      const b = JSON.parse(init.body);
      const bucket = decodeURIComponent(u.pathname.slice("/storage/v1/object/".length)); log.push("storage:" + m + ":" + bucket + ":" + b.prefixes.length);
      if (!o.storage && !o.stuck) for (let i = left.length - 1; i >= 0; i--) if (left[i].bucket === bucket && b.prefixes.includes(left[i].name)) left.splice(i, 1);
      return new Response("[]", { status: o.storage || 200 });
    }
    if (u.pathname.startsWith("/auth/v1/admin/users/")) {
      if (m === "GET") return new Response(JSON.stringify({ id: UID, email: "Mei.Lin+x@gmail.com", phone: "+886900000000" }), { status: o.user === "gone" ? 404 : 200 });
      log.push("admin:" + m + ":" + u.pathname.split("/").pop()); now += o.each || 0;
      return new Response("{}", { status: o.admin || 200 });
    }
    return new Response("?", { status: 599 });
  }) as unknown as typeof fetch;
  const h = makeHandler({ get: (k: string) => env[k] }, fx, () => now);
  const call = (method: string, path: string, body?: unknown, token = fresh, origin = "https://watermelon0307.github.io") => h(new Request("https://x.test/functions/v1/account" + path, {
    method, headers: { authorization: "Bearer " + token, "content-type": "application/json", origin }, body: body === undefined ? undefined : JSON.stringify(body),
  }));
  return { log, call, h, left };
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
  assert.deepEqual(await body(r), { ok: true, v: 2 });
  assert.equal(r.headers.get("access-control-allow-origin"), "https://watermelon0307.github.io");
  const app = await call("GET", "/", undefined, fresh, "capacitor://localhost");
  assert.equal(app.headers.get("access-control-allow-origin"), "capacitor://localhost");
  const evil = await call("GET", "/", undefined, fresh, "https://evil.test");
  assert.equal(evil.headers.get("access-control-allow-origin"), null);
}

// 沒登入、憑證壞掉 → 401
{
  const { call } = setup({ user: "bad" });
  const r = await call("POST", "/delete", { confirm: "CLOSE" });
  assert.equal(r.status, 401);
  assert.equal((await body(r)).error, "auth");
}

// 登入服務連不上 → 503 network
{
  const { call } = setup({ user: "down" });
  const r = await call("POST", "/delete", { confirm: "CLOSE" });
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
  const pw = await call("POST", "/delete", { confirm: "CLOSE" }, tok([{ method: "password", timestamp: NOW / 1000 - 5 }]));
  assert.equal(pw.status, 403);
  assert.equal((await body(pw)).error, "reauth");
  const old = await call("POST", "/delete", { confirm: "CLOSE" }, tok([{ method: "otp", timestamp: NOW / 1000 - 601 }]));
  assert.equal(old.status, 403);
  assert.ok(!log.some((x) => x.startsWith("rpc") || x.startsWith("admin") || x.startsWith("storage")));
}
// WARMTH_REAUTH_SEC 可以放寬
{
  const { call } = setup({ env: { WARMTH_REAUTH_SEC: "1800" } });
  const r = await call("POST", "/delete", { confirm: "CLOSE" }, tok([{ method: "otp", timestamp: NOW / 1000 - 900 }]));
  assert.equal(r.status, 200);
}

// 提出註銷：只記日期，什麼都還沒刪
{
  const { call, log } = setup();
  const r = await call("POST", "/delete", { confirm: "CLOSE" });
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, closing: { asked: "2026-12-05T12:00:00Z", due: "2026-12-15T12:00:00Z" } });
  assert.deepEqual(log, ["user", "rpc:warmth_account_close:" + UID]);
  const k = await call("POST", "/keep"); assert.equal(k.status, 200); assert.deepEqual(await body(k), { ok: true, closing: null });
  const st = await call("GET", "/closing"); assert.deepEqual(await body(st), { ok: true, closing: null });
}
// 舊版 App 送 DELETE（它以為會立刻刪，還會清掉這台裝置）→ 請他更新，什麼都沒動
{
  const { call, log } = setup();
  const r = await call("POST", "/delete", { confirm: "DELETE" });
  assert.equal(r.status, 409); assert.equal((await body(r)).error, "update"); assert.deepEqual(log, ["user"]);
}
// 開了兩步驟驗證：只過第一步的憑證什麼都不能做；完成第二步才行；沒驗證完成的不算
{
  const { call, log } = setup({ factors: [{ id: "f", status: "verified" }] });
  for (const [m, p] of [["POST", "/delete"], ["POST", "/keep"], ["GET", "/summary"], ["POST", "/phone/remove"]]) { const r = await call(m, p, m === "POST" ? { confirm: "CLOSE" } : undefined); assert.equal(r.status, 403); assert.equal((await body(r)).error, "second"); }
  assert.ok(!log.some((x) => x.startsWith("rpc")));
  const two = "h." + b64u({ sub: UID, aal: "aal2", amr: [{ method: "totp", timestamp: NOW / 1000 - 30 }, { method: "otp", timestamp: NOW / 1000 - 60 }], exp: NOW / 1000 + 3600 }) + ".sig";
  assert.equal((await call("POST", "/delete", { confirm: "CLOSE" }, two)).status, 200);
  assert.equal((await setup({ factors: [{ id: "f", status: "unverified" }] }).call("POST", "/delete", { confirm: "CLOSE" })).status, 200);
}
// 創作者還有錢沒領、已經開始刪、資料庫還沒更新、試太多次
{
  const a = await setup({ close: { ok: false, reason: "creator_balance" } }).call("POST", "/delete", { confirm: "CLOSE" }); assert.equal(a.status, 409); assert.equal((await body(a)).error, "creator_balance");
  const b = await setup({ keep: { ok: false, reason: "started" } }).call("POST", "/keep"); assert.equal(b.status, 409); assert.equal((await body(b)).error, "started");
  const n = setup({ noTables: true });
  for (const [m, p] of [["POST", "/delete"], ["POST", "/keep"], ["GET", "/closing"]]) { const r = await n.call(m, p, m === "POST" ? { confirm: "CLOSE" } : undefined); assert.equal(r.status, 503); assert.equal((await body(r)).error, "not_ready"); }
  const l = setup(); for (let i = 0; i < 5; i++) await l.call("POST", "/delete", { confirm: "CLOSE" }); assert.equal((await l.call("POST", "/delete", { confirm: "CLOSE" })).status, 429);
}

// ---------- 排程執行 ----------
const sweep = (h: any, secret = "cron-secret") => h(new Request("https://x.test/functions/v1/account/sweep", { method: "POST", headers: { "x-warmth-cron": secret }, body: "{}" }));
{
  const files = [
    { bucket: "warmth-saves", name: UID + "/main/chat.db" }, { bucket: "warmth-saves", name: UID + "/main/img/1.webp" },
    { bucket: "studio", name: UID + "/job1/song.m4a" }, { bucket: "studio", name: "someone-else/x.m4a" },
  ];
  const { h, log } = setup({ files, due: [UID] });
  assert.equal((await sweep(h, "wrong")).status, 401); assert.equal((await sweep(h, "")).status, 401); assert.deepEqual(log, []);
  const r = await sweep(h); assert.deepEqual(await body(r), { ok: true, done: 1, left: 0 });
  assert.deepEqual(log, ["rpc:warmth_account_due:undefined", "rpc:warmth_account_begin:" + UID + ":m:p:", "rpc:warmth_account_purge:" + UID, "rpc:warmth_account_files:" + UID,
    "storage:DELETE:warmth-saves:2", "storage:DELETE:studio:1", "rpc:warmth_account_files:" + UID, "admin:DELETE:" + UID]);
}
// 檔案很多：一次只拿得到 1000 個，要一直拿到沒有為止，全部刪完才刪登入帳號（不然剩下的永遠沒人刪）
{
  const { h, log, left } = setup({ files: Array.from({ length: 2300 }, (_, i) => ({ bucket: i % 2 ? "studio" : "warmth-saves", name: UID + "/f" + i })), due: [UID] });
  assert.deepEqual(await body(await sweep(h)), { ok: true, done: 1, left: 0 }); assert.equal(left.length, 0, "一個都不剩"); assert.ok(log.filter((x) => x.startsWith("storage")).every((x) => Number(x.split(":").pop()) <= 900));
  const s = setup({ files: [{ bucket: "studio", name: UID + "/a" }], stuck: true, due: [UID] }); assert.deepEqual(await body(await sweep(s.h)), { ok: true, done: 0, left: 1 }); assert.ok(!s.log.some((x) => x.startsWith("admin")), "說刪了卻還在：登入帳號先留著");
}
// 到期的人很多：接著拿到沒有為止，時間快到就停（以前一小時只刪五個，排後面的人會晚好幾天）
{
  const many = () => Array.from({ length: 23 }, (_, i) => UID.slice(0, -2) + String(i).padStart(2, "0"));
  assert.deepEqual(await body(await sweep(setup({ queue: many() }).h)), { ok: true, done: 23, left: 0 });
  const slow = many(); assert.deepEqual(await body(await sweep(setup({ queue: slow, each: 4000 }).h)), { ok: true, done: 15, left: 0 }); assert.equal(slow.length, 8, "剩下的還在排，下一次再做");
}
// 一天提出太多次（資料庫算的）
{ const r = await setup({ close: { ok: false, reason: "often" } }).call("POST", "/delete", { confirm: "CLOSE" }); assert.equal(r.status, 429); assert.equal((await body(r)).message, "今天提出太多次了，請明天再試"); }
// 已經撤回（還沒到期）、還有款項：什麼都不刪
for (const o of [{ begin: { ok: false, reason: "not_due" } }, { begin: { ok: false, reason: "creator_balance" } }, { purge: { ok: false, reason: "creator_balance" } }]) {
  const { h, log } = setup({ ...o, due: [UID] }); assert.deepEqual(await body(await sweep(h)), { ok: true, done: 0, left: 1 });
  assert.ok(!log.some((x) => x.startsWith("storage") || x.startsWith("admin")));
}
// 檔案沒刪完：登入帳號留著，下次再來；帳號已經不在：算完成；刪登入帳號失敗：留到下次
{
  const a = setup({ files: [{ bucket: "warmth-saves", name: UID + "/a" }], storage: 500, due: [UID] }); assert.deepEqual(await body(await sweep(a.h)), { ok: true, done: 0, left: 1 }); assert.ok(!a.log.some((x) => x.startsWith("admin")));
  assert.deepEqual(await body(await sweep(setup({ user: "gone", due: [UID] }).h)), { ok: true, done: 1, left: 0 });
  assert.deepEqual(await body(await sweep(setup({ admin: 404, due: [UID] }).h)), { ok: true, done: 1, left: 0 });
  assert.deepEqual(await body(await sweep(setup({ admin: 500, due: [UID] }).h)), { ok: true, done: 0, left: 1 });
}
// 排程沒裝：有人用到這個函式時順便做，一小時一次
{
  const { call, log } = setup({ due: [UID] }); await call("GET", "/closing"); await call("GET", "/closing"); await new Promise((r) => setTimeout(r, 30));
  assert.equal(log.filter((x) => x.startsWith("rpc:warmth_account_due")).length, 1); assert.ok(log.some((x) => x.startsWith("admin:DELETE")));
}
// 同一個信箱的不同寫法算同一個；雜湊看不出原本是什麼
{
  assert.equal(mailKey(" Mei.Lin+warmth@GoogleMail.com "), "meilin@gmail.com"); assert.equal(mailKey("a.b+c@Example.com"), "a.b@example.com"); assert.equal(mailKey("壞掉"), "");
  assert.match(await goneMark("k", "mail:meilin@gmail.com"), /^[0-9a-f]{32}$/); assert.notEqual(await goneMark("k", "x"), await goneMark("k2", "x"));
}

// 帳號已經刪掉了（憑證是真的、帳號不在）→ 再呼叫回 ok already，不再動任何東西
{
  const { call, log } = setup({ user: "gone" });
  const r = await call("POST", "/delete", { confirm: "CLOSE" });
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, already: true });
  assert.deepEqual(log, ["user"]);
  assert.equal((await call("GET", "/summary")).status, 401);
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
