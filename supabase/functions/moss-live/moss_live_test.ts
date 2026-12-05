// MOSS-Live 中轉的測試：不連網、不用真的 Supabase 或 MOSS（上游是假的 WebSocket）。
//   node supabase/functions/moss-live/moss_live_test.ts   （Node 22.6 以上）
import { makeHandler, tokenFromProtocols, type Upstream } from "./index.ts";

let pass = 0, failN = 0;
const fails: string[] = [];
function ok(c: unknown, m: string) { if (c) pass++; else { failN++; fails.push(m); } }
const tick = () => new Promise((r) => setTimeout(r, 0));

class FakeWS implements Upstream {
  readyState = 0; binaryType = "blob"; sent: unknown[] = []; closed: { code?: number; reason?: string } | null = null;
  onopen: ((e: unknown) => void) | null = null; onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: { code?: number; reason?: string }) => void) | null = null; onerror: ((e: unknown) => void) | null = null;
  send(d: unknown) { this.sent.push(d); }
  close(code?: number, reason?: string) { if (this.readyState === 3) return; this.readyState = 3; this.closed = { code, reason }; this.onclose && this.onclose({ code, reason }); }
  open() { this.readyState = 1; this.onopen && this.onopen({}); }
  recv(d: unknown) { this.onmessage && this.onmessage({ data: d }); }
}

function setup(env: Record<string, string>) {
  const ups: { url: string; headers: Record<string, string>; ws: FakeWS }[] = [];
  const downs: FakeWS[] = [];
  const logs: string[] = [];
  let now = 1_000_000;
  const h = makeHandler({ get: (k) => env[k] }, {
    fetch: (async (u: string, init?: RequestInit) => {
      if (String(u).endsWith("/auth/v1/user")) {
        const a = new Headers(init?.headers).get("authorization") || "";
        return a === "Bearer good" ? new Response(JSON.stringify({ id: "u1" })) : a === "Bearer good2" ? new Response(JSON.stringify({ id: "u2" })) : new Response("{}", { status: 401 });
      }
      if (String(u).startsWith("https://api.mosi.cn/v1/audio/voices")) return new Response(JSON.stringify({ object: "list", data: [{ id: "v1", name: "Nuannuan" }] }));
      return new Response("nope", { status: 404 });
    }) as typeof fetch,
    connect: (url, headers) => { const ws = new FakeWS(); ups.push({ url, headers, ws }); return ws; },
    upgrade: (_req, protocol) => { const ws = new FakeWS(); downs.push(ws); return { socket: ws, response: new Response(null, { status: 200, headers: { "x-proto": protocol } }) }; },
    log: (...a) => logs.push(a.join(" ")),
    now: () => now,
  });
  return { h, ups, downs, logs, adv: (ms: number) => { now += ms; } };
}
const ENV = { MOSS_API_KEY: "sk-test", SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon" };
const wsReq = (tok: string, origin = "https://watermelon0307.github.io") => new Request("https://x.supabase.co/functions/v1/moss-live", { headers: { upgrade: "websocket", "sec-websocket-protocol": "warmth-moss, bearer." + tok, origin } });

/* 子協定 */
{
  const t = tokenFromProtocols("warmth-moss, bearer.abc.def.ghi");
  ok(t.ok && t.token === "abc.def.ghi", "子協定拆出 token");
  ok(!tokenFromProtocols("foo").ok, "沒有 warmth-moss 不算");
}
/* GET 探測 */
{
  const { h } = setup(ENV);
  const r = await h(new Request("https://x/functions/v1/moss-live", { headers: { origin: "https://watermelon0307.github.io" } }));
  const j = await r.json();
  ok(r.status === 200 && j.configured === true, "GET 回 configured=true");
  const { h: h2 } = setup({ ...ENV, MOSS_API_KEY: "" });
  ok((await (await h2(new Request("https://x/"))).json()).configured === false, "沒金鑰 configured=false");
  const r3 = await h(new Request("https://x/", { headers: { origin: "https://evil.example" } }));
  ok(r3.status === 403, "別的網站擋掉");
}
/* 聲音清單 */
{
  const { h } = setup(ENV);
  const r = await h(new Request("https://x/?voices=1", { headers: { authorization: "Bearer good" } }));
  const j = await r.json();
  ok(r.status === 200 && j.voices[0].id === "v1", "聲音清單轉送");
  ok((await h(new Request("https://x/?voices=1"))).status === 401, "聲音清單要登入");
}
/* 沒登入／沒金鑰：接受後送錯誤再關 */
{
  const { h, downs, ups } = setup(ENV);
  await h(wsReq("bad")); downs[0].open();
  ok(String(downs[0].sent[0]).includes("\"auth\"") && downs[0].closed?.code === 4001 && !ups.length, "沒登入：送 auth 錯誤、4001、不連上游");
  const s2 = setup({ ...ENV, MOSS_API_KEY: "" });
  await s2.h(wsReq("good")); s2.downs[0].open();
  ok(String(s2.downs[0].sent[0]).includes("no_key") && s2.downs[0].closed?.code === 4003, "沒金鑰：送 no_key、4003");
}
/* 正常轉送 */
{
  const { h, downs, ups, logs } = setup(ENV);
  const res = await h(wsReq("good"));
  ok(res.headers.get("x-proto") === "warmth-moss", "回應子協定 warmth-moss");
  const d = downs[0];
  d.open();
  ok(ups.length === 1 && ups[0].url === "wss://api.mosi.cn/v1/realtime?model=moss-live-1.0" && ups[0].headers.Authorization === "Bearer sk-test", "上游網址與金鑰標頭");
  d.recv(JSON.stringify({ action: "attach_session" }));          // 上游還沒開：先排隊
  const pcm = new ArrayBuffer(640); d.recv(pcm);
  ok(ups[0].ws.sent.length === 0, "上游沒開前不送");
  ups[0].ws.open();
  ok(ups[0].ws.sent.length === 2 && ups[0].ws.sent[1] === pcm, "上游開了把排隊的送出去（含二進位）");
  ups[0].ws.recv(JSON.stringify({ action: "session_attached", data: { session_id: "s9" } }));
  const audio = new ArrayBuffer(960); ups[0].ws.recv(audio);
  ok(d.sent.length === 2 && d.sent[1] === audio, "下行文字與聲音原樣轉回");
  /* 同一個人第二條：拒絕 */
  const s2 = await h(wsReq("good")); void s2; downs[1].open();
  ok(String(downs[1].sent[0]).includes("busy_self"), "同時第二條被擋");
  /* 別人可以 */
  await h(wsReq("good2")); downs[2].open();
  ok(ups.length === 2, "別的使用者可以連");
  /* 瀏覽器關掉：替它送 session.close，收到用量就結束並記 log */
  d.close(1000, "bye");
  ok(String(ups[0].ws.sent[ups[0].ws.sent.length - 1]).includes("session.close"), "瀏覽器關掉時替它送 session.close");
  ups[0].ws.recv(JSON.stringify({ action: "session.closed", data: { session_id: "s9", usage: { audio_duration_ms: 1234, video_duration_ms: 0, web_search_count: 0 } } }));
  ups[0].ws.close(1000, "");
  ok(logs.some((l) => l.includes("audio_duration_ms") && l.includes("s9") && l.includes("u1")), "用量與 session_id 寫進 log");
  ok(!logs.some((l) => l.includes("sk-test")), "log 不含金鑰");
  /* 結束後同一個人可以再打 */
  await h(wsReq("good")); downs[3].open();
  ok(ups.length === 3, "掛掉之後可以再打");
}
/* 上游一連上就斷 → 告訴瀏覽器 */
{
  const { h, downs, ups } = setup(ENV);
  await h(wsReq("good")); downs[0].open(); ups[0].ws.open();
  ups[0].ws.close(1013, "Session limit");
  ok(downs[0].sent.some((x) => String(x).includes("\"busy\"")) && downs[0].readyState === 3, "1013 滿線：告訴瀏覽器並關閉");
}
await tick();
console.log(`moss-live：通過 ${pass}，失敗 ${failN}`);
if (failN) { for (const f of fails) console.log("  ✗ " + f); (globalThis as any).process?.exit(1); }
(globalThis as any).process?.exit(0);
