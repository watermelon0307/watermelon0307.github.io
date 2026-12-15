// mcp 函式（MCP Server 的轉送）的測試：不連網、不用真的 Supabase。
//   node supabase/functions/mcp/mcp_test.ts      （Node 22.6 以上，直接跑 TypeScript）
// 檢查（審計 M11、H4）：函式自己驗證登入（閘道擋不住公開金鑰）；每分鐘、每天的上限用驗過的使用者 id 算；
// 內網與解析到內網的網址都擋；使用者的登入憑證不會送到 MCP Server；App 的來源可以呼叫。
import assert from "node:assert/strict";
import { checkRpc, fromSse, makeHandler } from "./index.ts";

const UID = "22222222-3333-4444-8555-666666666666";
const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (sub: string, extra: Record<string, unknown> = {}) => "eyJhbGciOiJIUzI1NiJ9." + b64u({ sub, exp: Math.floor(Date.now() / 1000) + 3600, ...extra }) + ".sig" + Math.random().toString(36).slice(2, 6);
const GOOD = jwt(UID), FORGED = jwt("99999999-0000-4000-8000-000000000000"), LEGACY_ANON = jwt("", { role: "anon" });

type Opts = { upstream?: Response; env?: Record<string, string>; dns?: Record<string, string[]>; day?: "over" | "missing" };
function setup(o: Opts = {}) {
  const up: { url: string; init: any }[] = [], rpc: any[] = [];
  const env: Record<string, string> = { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_ROLE_KEY: "svc-secret", SUPABASE_ANON_KEY: "anon-key", ...(o.env || {}) };
  const fx = (async (url: string, init: any = {}) => {
    const u = new URL(String(url));
    if (u.host === "sb.test" && u.pathname === "/auth/v1/user") {
      const t = String(init.headers.Authorization || "").replace(/^Bearer /, "");
      if (t === GOOD) return Response.json({ id: UID });
      return Response.json({ code: 403, error_code: "bad_jwt" }, { status: 403 });
    }
    if (u.host === "sb.test" && u.pathname === "/rest/v1/rpc/warmth_fn_hit") {
      const b = JSON.parse(init.body); rpc.push(b);
      if (o.day === "missing") return Response.json({ code: "PGRST202" }, { status: 404 });
      return Response.json(o.day === "over" ? { ok: false, n: b.p_max } : { ok: true, n: rpc.length });
    }
    up.push({ url: String(url), init });
    if (o.upstream) return o.upstream;
    return Response.json({ jsonrpc: "2.0", id: 1, result: { tools: [] } }, { headers: { "mcp-session-id": "s-1" } });
  }) as typeof fetch;
  const resolve = o.dns ? async (h: string) => o.dns![h] || [] : null;
  return { h: makeHandler({ get: (k) => env[k] }, fx, { resolve }), up, rpc };
}
const RPC = { jsonrpc: "2.0", id: 1, method: "tools/list" };
const call = (body: unknown, opt: { tok?: string | null; origin?: string; method?: string } = {}) => {
  const hd: Record<string, string> = { "content-type": "application/json", apikey: "sb_publishable_test" };
  if (opt.tok !== null) hd.authorization = "Bearer " + (opt.tok ?? GOOD);
  if (opt.origin) hd.origin = opt.origin;
  const m = opt.method || "POST";
  return new Request("https://sb.test/functions/v1/mcp", { method: m, headers: hd, body: m === "POST" ? JSON.stringify(body) : undefined });
};
const U = "https://mcp.example.com/mcp";

// ---------- 部署確認 ----------
{
  const { h } = setup();
  assert.deepEqual(await (await h(call(null, { method: "GET", tok: null }))).json(), { ok: true, v: 2, login: true, dns: "off" });
}

// ---------- 沒登入一律不轉送（閘道擋不住公開金鑰：以前的 anon 金鑰本身就是有效的 JWT）----------
for (const [name, tok] of [["沒帶登入", null], ["網站的公開金鑰", "sb_publishable_test"], ["舊的 anon 金鑰（role: anon、沒有使用者）", LEGACY_ANON], ["偽造的 JWT", FORGED]] as const) {
  const { h, up } = setup();
  const r = await h(call({ url: U, rpc: RPC }, { tok }));
  const j = await r.json();
  assert.equal(r.status, 401, name); assert.equal(j.code, "login", name);
  assert.match(j.error, /登入/, name + "：前端會把 error 顯示出來");
  assert.equal(up.length, 0, name);
}

// ---------- 登入了：照常轉送 ----------
{
  const { h, up, rpc } = setup();
  const r = await h(call({ url: U, rpc: RPC, auth: "Bearer mcp-token", session: "s-0" }));
  const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.ok, true); assert.equal(j.session, "s-1"); assert.deepEqual(j.rpc.result, { tools: [] });
  assert.equal(up.length, 1);
  assert.equal(up[0].init.headers.Authorization, "Bearer mcp-token", "MCP Server 拿到的是它自己的金鑰");
  assert.ok(!JSON.stringify(up[0].init.headers).includes(GOOD), "使用者的登入憑證不會送到 MCP Server");
  assert.equal(up[0].init.redirect, "error");
  assert.deepEqual(rpc, [{ p_user: UID, p_fn: "mcp", p_max: 1000 }], "每天的上限：驗過的使用者 id、預設 1000");
}

// ---------- 上限 ----------
{
  const { h, up } = setup({ env: { MCP_PER_MIN: "1" } });
  assert.equal((await h(call({ url: U, rpc: RPC }))).status, 200);
  const r = await h(call({ url: U, rpc: RPC }));
  assert.equal(r.status, 429); assert.equal((await r.json()).code, "busy");
  assert.equal(up.length, 1);
}
{
  const { h, up } = setup({ day: "over" });
  const r = await h(call({ url: U, rpc: RPC }));
  const j = await r.json();
  assert.equal(r.status, 429); assert.equal(j.code, "daily"); assert.match(j.error, /1000/);
  assert.equal(up.length, 0);
}
{
  const { h, up } = setup({ day: "missing" });
  const warn = console.warn; console.warn = () => {};
  try { assert.equal((await h(call({ url: U, rpc: RPC }))).status, 200, "資料庫讀不到：先放行"); } finally { console.warn = warn; }
  assert.equal(up.length, 1);
}

// ---------- 內網 ----------
for (const url of ["https://127.0.0.1/mcp", "https://[::ffff:127.0.0.1]/mcp", "https://169.254.169.254/mcp", "https://nas.local/mcp"]) {
  const { h, up } = setup();
  const r = await h(call({ url, rpc: RPC }));
  assert.equal(r.status, 403, url); assert.equal((await r.json()).code, "private"); assert.equal(up.length, 0);
}
{
  const { h, up } = setup({ dns: { "rebind.example": ["10.0.0.5"], "mcp.example.com": ["93.184.216.34"] } });
  const r = await h(call({ url: "https://rebind.example/mcp", rpc: RPC }));
  assert.equal(r.status, 403); assert.equal((await r.json()).code, "private");
  assert.equal((await h(call({ url: U, rpc: RPC }))).status, 200);
  assert.equal(up.length, 1);
}

// ---------- 其他規則照舊 ----------
{
  const { h, up } = setup();
  assert.equal((await (await h(call({ url: "http://mcp.example.com/mcp", rpc: RPC }))).json()).code, "https");
  assert.equal((await (await h(call({ url: U, rpc: { jsonrpc: "2.0", id: 1, method: "shell/exec" } }))).json()).code, "bad_rpc");
  assert.equal((await (await h(call({ url: "https://u:p@mcp.example.com/mcp", rpc: RPC }))).json()).code, "bad_url");
  assert.equal(up.length, 0);
  assert.equal(checkRpc(RPC), "");
  assert.deepEqual(fromSse('event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{}}\n\n'), { jsonrpc: "2.0", id: 1, result: {} });
}

// ---------- 來源（審計 H4）----------
{
  const { h } = setup();
  for (const o of ["capacitor://localhost", "https://localhost", "https://watermelon0307.github.io"]) {
    const r = await h(call(null, { method: "OPTIONS", origin: o, tok: null }));
    assert.equal(r.headers.get("access-control-allow-origin"), o, "允許 " + o);
  }
  const r = await h(call({ url: U, rpc: RPC }, { origin: "https://evil.example" }));
  assert.equal(r.status, 403); assert.equal((await r.json()).code, "origin");
}

// 麥當勞限制協定版本，滴滴用 URL key。上游拒絕、回傳非 JSON 時不回顯原始資料。
{
  const { h, up } = setup({ upstream: new Response("token-demo", { status: 429 }) });
  const url = "https://mcp.mcd.cn/mcp-servers/mcd-mcp";
  const r = await h(call({ url, rpc: RPC, auth: "Bearer token-demo" }));
  assert.equal(up[0].init.headers["MCP-Protocol-Version"], "2025-06-18");
  assert.equal(up[0].init.headers.Authorization, "Bearer token-demo");
  assert.equal(r.status, 429);
  assert.doesNotMatch(await r.text(), /token-demo/);
}
{
  const url = "https://mcp.didichuxing.com/mcp-servers?key=demo%2F%26%3D";
  const { h, up } = setup({ upstream: new Response(url, { status: 400 }) });
  const r = await h(call({ url, rpc: RPC }));
  assert.equal(up[0].url, url);
  assert.ok(!up[0].init.headers.Authorization);
  assert.doesNotMatch(await r.text(), /demo%2F/);
}

const protocol="2026-07-28";
const modern={jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"查詢",arguments:{city:"Taipei"},_meta:{
  "io.modelcontextprotocol/protocolVersion":protocol,
  "io.modelcontextprotocol/clientInfo":{name:"test",version:"1"},
  "io.modelcontextprotocol/clientCapabilities":{}
}}};
{
  const {h,up}=setup();
  const r=await h(call({url:U,protocol,rpc:modern,headers:{"Mcp-Param-City":"Taipei",Authorization:"forged"}}));
  assert.equal(r.status,200);
  assert.equal((await r.json()).session,undefined);
  const hd=up[0].init.headers;
  assert.equal(hd["Mcp-Method"],"tools/call");
  assert.equal(hd["Mcp-Name"],"=?base64?"+Buffer.from('查詢').toString('base64')+"?=");
  assert.equal(hd["Mcp-Param-City"],"Taipei");
  assert.equal(hd.Authorization,undefined);
  assert.equal((await h(call({url:U,protocol,rpc:modern,session:"old"}))).status,400);
  assert.equal((await h(call({url:U,protocol,rpc:RPC}))).status,400);
  assert.equal((await h(call({url:U,protocol,rpc:modern,headers:{"Mcp-Param-X":"A\nB"}}))).status,400);
}
{
  const up=new Response('x'.repeat(4096));
  const {h}=setup({upstream:up,env:{MCP_MAX_KB:'1'}});
  assert.equal((await (await h(call({url:U,rpc:RPC}))).json()).code,'size');
}
{
  let closed=false;
  const data=new TextEncoder().encode('data: {"jsonrpc":"2.0","id":2,"result":{}}\r\n\r\ndata: {"jsonrpc":"2.0",\r\ndata: "id":1,"result":{"name":"世界"}}\r\n\r\n');
  const stream=new ReadableStream({start(c){
    c.enqueue(data.slice(0,-10));c.enqueue(data.slice(-10));
  },cancel(){closed=true;}});
  const {h}=setup({upstream:new Response(stream,{headers:{"content-type":"text/event-stream"}})});
  const j=await (await h(call({url:U,rpc:RPC}))).json();
  assert.equal(j.rpc.result.name,"世界");
  assert.equal(closed,true);
}
{
  const {h}=setup({upstream:Response.json({jsonrpc:"2.0",id:9,result:{}})});
  assert.equal((await h(call({url:U,rpc:RPC}))).status,502);
}
console.log("mcp ok");
