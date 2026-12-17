// relay 函式（自訂中轉站的轉送）的測試：不連網、不用真的 Supabase。
//   node supabase/functions/relay/relay_test.ts      （Node 22.6 以上，直接跑 TypeScript）
// 檢查（審計 H2、H4）：沒登入／公開金鑰／偽造或過期的 JWT／匿名帳號一律不轉送；上限用驗過的使用者 id 算；
// 內網、本機、解析到內網的網址都擋；每天的上限記在資料庫（讀不到先放行）；App 的來源（capacitor://localhost、https://localhost）可以呼叫；
// 使用者的登入憑證不會被送到中轉站。
import assert from "node:assert/strict";
import { makeHandler, pathOk } from "./index.ts";

const UID = "11111111-2222-4333-8444-555555555555";
const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (sub: string, extra: Record<string, unknown> = {}) => "eyJhbGciOiJIUzI1NiJ9." + b64u({ sub, exp: Math.floor(Date.now() / 1000) + 3600, ...extra }) + ".sig-" + sub.slice(0, 4) + "-" + Math.random().toString(36).slice(2, 6);
const GOOD = jwt(UID), FORGED = jwt("99999999-0000-4000-8000-000000000000"), ANON = jwt("aaaaaaaa-0000-4000-8000-000000000000");

type Opts = { env?: Record<string, string>; dns?: Record<string, string[]>; day?: "ok" | "over" | "missing" | "down"; auth?: "down" | "500" };
function setup(o: Opts = {}) {
  const log: string[] = [], up: { url: string; init: any }[] = [], rpc: any[] = [];
  const env: Record<string, string> = { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_ROLE_KEY: "svc-secret", SUPABASE_ANON_KEY: "anon-key", ...(o.env || {}) };
  const fx = (async (url: string, init: any = {}) => {
    const u = new URL(String(url));
    if (u.host === "sb.test" && u.pathname === "/auth/v1/user") {
      const t = String(init.headers.Authorization || "").replace(/^Bearer /, "");
      log.push("auth");
      assert.equal(init.headers.apikey, "anon-key", "驗證登入用網站的公開金鑰，不用 service role");
      if (o.auth === "down") throw new TypeError("fetch failed");
      if (o.auth === "500") return new Response("{}", { status: 500 });
      if (t === GOOD) return Response.json({ id: UID, email: "a@example.com" });
      if (t === ANON) return Response.json({ id: "aaaaaaaa-0000-4000-8000-000000000000", is_anonymous: true });
      return Response.json({ code: 403, error_code: "bad_jwt", msg: "invalid JWT" }, { status: 403 });
    }
    if (u.host === "sb.test" && u.pathname === "/rest/v1/rpc/warmth_fn_hit") {
      assert.equal(init.headers.Authorization, "Bearer svc-secret");
      const b = JSON.parse(init.body); rpc.push(b);
      if (o.day === "missing") return Response.json({ code: "PGRST202", message: "Could not find the function public.warmth_fn_hit" }, { status: 404 });
      if (o.day === "down") throw new TypeError("fetch failed");
      return Response.json(o.day === "over" ? { ok: false, n: b.p_max, max: b.p_max } : { ok: true, n: rpc.length, max: b.p_max });
    }
    up.push({ url: String(url), init });
    return new Response('data: {"ok":1}\n\n', { status: 200, headers: { "content-type": "text/event-stream", "x-request-id": "r1", "set-cookie": "s=1", "x-should-retry": "false" } });
  }) as typeof fetch;
  const asked: string[] = [];
  const resolve = o.dns ? async (h: string) => { asked.push(h); return o.dns![h] || []; } : null;
  const h = makeHandler({ get: (k) => env[k] }, fx, { resolve });
  return { h, log, up, rpc, asked };
}
const req = (to: string | null, opt: { tok?: string | null; origin?: string; method?: string; relayMethod?: string; key?: string; extra?: Record<string, string>; body?: string } = {}) => {
  const hd: Record<string, string> = { "content-type": "application/json", apikey: "sb_publishable_test" };
  if (to) hd["x-relay-to"] = to;
  if (opt.tok !== null) hd.authorization = "Bearer " + (opt.tok ?? GOOD);
  if (opt.origin) hd.origin = opt.origin;
  if (opt.key !== undefined) hd["x-relay-key"] = opt.key;
  if (opt.relayMethod) hd["x-relay-method"] = opt.relayMethod;
  if (opt.extra) hd["x-relay-h"] = JSON.stringify(opt.extra);
  const m = opt.method || (to ? "POST" : "GET");
  return new Request("https://sb.test/functions/v1/relay", { method: m, headers: hd, body: m === "GET" || m === "OPTIONS" ? undefined : (opt.body ?? '{"model":"x","messages":[]}') });
};
const errOf = async (r: Response) => ({ status: r.status, code: r.headers.get("x-warmth-relay-error"), body: await r.json() });
const T = "https://relay.example.com/v1/chat/completions";

// ---------- 部署確認（GET 不用登入）----------
{
  const { h } = setup();
  const r = await h(req(null, { tok: null }));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, v: 3, login: true, dns: "off" });
  const { h: h2 } = setup({ dns: { "example.com": ["93.184.216.34"] } });
  assert.equal((await (await h2(req(null, { tok: null }))).json()).dns, "on", "查得到 DNS 會寫出來（部署後確認用）");
}

// ---------- 沒登入一律不轉送 ----------
for (const [name, tok] of [["沒帶登入", null], ["網站的公開金鑰", "sb_publishable_test"], ["偽造的 JWT", FORGED], ["匿名帳號", ANON], ["亂碼", "abc.def.ghi"]] as const) {
  const { h, up } = setup();
  const e = await errOf(await h(req(T, { tok, key: "Bearer sk-user" })));
  assert.equal(e.status, 401, name);
  assert.equal(e.code, "login", name + "：標頭寫出是 relay 擋的");
  assert.equal(e.body.error.code, "login");
  assert.match(e.body.error.message, /登入/);
  assert.equal(up.length, 0, name + "：沒有轉送出去");
}
{
  const { h, log } = setup();
  await h(req(T, { tok: "sb_publishable_test" }));
  assert.ok(!log.includes("auth"), "公開金鑰不是 JWT，不用去問 Auth");
}
{
  const { h, up } = setup({ auth: "down" });
  const e = await errOf(await h(req(T)));
  assert.equal(e.status, 503, "Auth 連不上：不要叫人重新登入");
  assert.equal(e.code, "auth_down");
  assert.equal(up.length, 0);
  const { h: h5 } = setup({ auth: "500" });
  assert.equal((await errOf(await h5(req(T)))).code, "auth_down");
}

// ---------- 登入了：照常轉送 ----------
{
  const { h, up, log, rpc } = setup();
  const r = await h(req(T, { key: "Bearer sk-user", extra: { "anthropic-version": "2023-06-01", cookie: "x=1", "x-forwarded-for": "1.2.3.4" } }));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("x-warmth-relay"), "3");
  assert.equal(r.headers.get("x-warmth-relay-error"), null, "中轉站自己的回應不帶 relay 的錯誤標頭");
  assert.equal(r.headers.get("content-type"), "text/event-stream", "串流原樣回來");
  assert.equal(r.headers.get("set-cookie"), null, "上游的 cookie 不帶回來");
  assert.equal(r.headers.get("x-should-retry"), "false", "禁止再次提交的標頭須傳給用戶端");
  assert.equal(await r.text(), 'data: {"ok":1}\n\n');
  assert.equal(up.length, 1);
  const sent = up[0].init.headers as Headers;
  assert.equal(sent.get("authorization"), "Bearer sk-user", "上游拿到的是中轉站的金鑰");
  assert.ok(!String(sent.get("authorization")).includes(GOOD), "使用者的登入憑證不會送到中轉站");
  assert.equal(sent.get("anthropic-version"), "2023-06-01");
  assert.equal(sent.get("cookie"), null, "不安全的標頭不轉送");
  assert.equal(sent.get("x-forwarded-for"), null);
  assert.equal(up[0].init.redirect, "error", "不跟著轉址（免得被轉到內網）");
  assert.deepEqual(rpc, [{ p_user: UID, p_fn: "relay", p_max: 3000 }], "每天的上限：驗過的使用者 id、預設 3000");
  await h(req(T));
  assert.equal(log.filter((x) => x === "auth").length, 1, "同一張登入憑證 5 分鐘內不用再問 Auth");
}

// ---------- 每分鐘上限用驗過的使用者 id 算 ----------
{
  const { h, up } = setup({ env: { RELAY_PER_MIN: "2" } });
  assert.equal((await h(req(T))).status, 200);
  assert.equal((await h(req(T))).status, 200);
  const e = await errOf(await h(req(T)));
  assert.equal(e.status, 429); assert.equal(e.code, "busy");
  // 偽造別人的 sub 不能換到新的額度：Auth 不認，直接 401
  assert.equal((await errOf(await h(req(T, { tok: FORGED })))).status, 401);
  assert.equal(up.length, 2);
}

// ---------- 每天的上限 ----------
{
  const { h, up } = setup({ day: "over" });
  const e = await errOf(await h(req(T)));
  assert.equal(e.status, 429); assert.equal(e.code, "daily"); assert.match(e.body.error.message, /3000/);
  assert.equal(up.length, 0);
}
{
  const { h, rpc } = setup({ env: { RELAY_PER_DAY: "5" } });
  await h(req(T)); assert.equal(rpc[0].p_max, 5);
  const { h: h0, rpc: rpc0, up: up0 } = setup({ env: { RELAY_PER_DAY: "0" } });
  assert.equal((await h0(req(T))).status, 200); assert.equal(rpc0.length, 0, "設 0＝不限，不用問資料庫"); assert.equal(up0.length, 1);
}
for (const day of ["missing", "down"] as const) {
  const { h, up } = setup({ day });
  const warn = console.warn; const said: string[] = []; console.warn = (...a: unknown[]) => { said.push(a.join(" ")); };
  try { assert.equal((await h(req(T))).status, 200, "資料庫讀不到（" + day + "）：先放行"); await h(req(T)); }
  finally { console.warn = warn; }
  assert.equal(up.length, 2);
  assert.equal(said.length, 1, "只記一次，不會每則都記");
  assert.ok(!said[0].includes("svc-secret") && !said[0].includes(GOOD), "記錄裡沒有金鑰或登入憑證");
}

// ---------- 內網、本機、保留位址 ----------
for (const to of ["https://127.0.0.1/v1/chat/completions", "https://localhost/v1/chat/completions", "https://169.254.169.254/v1/models", "https://[::1]/v1/models", "https://[::ffff:127.0.0.1]/v1/models", "https://[::ffff:a9fe:a9fe]/v1/models", "https://0x7f000001/v1/models", "https://10.1.2.3/v1/models", "https://db.internal/v1/models"]) {
  const { h, up } = setup();
  const e = await errOf(await h(req(to)));
  assert.equal(e.status, 403, to); assert.equal(e.code, "private", to); assert.equal(up.length, 0);
}
{
  const { h, up, asked } = setup({ dns: { "rebind.example": ["127.0.0.1"], "v6.example": ["::ffff:192.168.0.10"], "ok.example": ["93.184.216.34"] } });
  for (const host of ["rebind.example", "v6.example"]) {
    const e = await errOf(await h(req("https://" + host + "/v1/chat/completions")));
    assert.equal(e.status, 403, host + " 解析出來是內網"); assert.equal(e.code, "private");
  }
  assert.equal((await h(req("https://ok.example/v1/chat/completions"))).status, 200);
  assert.equal((await h(req("https://ok.example/v1/chat/completions"))).status, 200);
  assert.equal(asked.filter((x) => x === "ok.example").length, 1, "同一個中轉站一分鐘內只查一次 DNS");
  assert.equal(up.length, 2);
}

// ---------- 其他規則照舊 ----------
{
  const { h, up } = setup({ env: { RELAY_HOSTS: "relay.example.com" } });
  assert.equal((await errOf(await h(req("http://relay.example.com/v1/chat/completions")))).code, "https");
  assert.equal((await errOf(await h(req("https://other.example/v1/chat/completions")))).code, "host");
  assert.equal((await errOf(await h(req("https://relay.example.com/admin/delete")))).code, "path");
  assert.equal((await errOf(await h(req("https://u:p@relay.example.com/v1/chat/completions")))).code, "bad_url", "網址裡不能放帳號密碼");
  assert.equal((await errOf(await h(req(T, { relayMethod: "DELETE" })))).code, "method");
  assert.equal((await errOf(await h(req("not a url")))).code, "bad_url");
  assert.equal(up.length, 0);
  assert.ok(pathOk("/v1/messages") && pathOk("/v1/chat/completions/") && !pathOk("/v1/files"));
}

// ---------- 來源（審計 H4）----------
{
  const { h } = setup();
  for (const o of ["capacitor://localhost", "https://localhost", "http://localhost:5173", "https://watermelon0307.github.io"]) {
    const r = await h(req(T, { method: "OPTIONS", origin: o, tok: null }));
    assert.equal(r.status, 204); assert.equal(r.headers.get("access-control-allow-origin"), o, "允許 " + o);
    assert.match(String(r.headers.get("access-control-expose-headers")), /x-should-retry/);
    assert.match(String(r.headers.get("access-control-expose-headers")), /x-warmth-relay-error/, "前端讀得到 relay 的錯誤標頭");
  }
  const bad = await h(req(T, { origin: "https://evil.example" }));
  assert.equal(bad.status, 403); assert.equal(bad.headers.get("access-control-allow-origin"), null);
  assert.equal((await h(req(T, { origin: "capacitor://localhost" }))).status, 200, "iOS App 可以用");
}

console.log("relay ok");
