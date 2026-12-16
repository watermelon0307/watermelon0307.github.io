import { makeHandler } from "./handler.ts";
import { fetchPages } from "./fetcher.ts";
import { mcd } from "./mcd.ts";
import { bili } from "./bili.ts";
function assert(value: unknown, why: string) {
  if (!value) throw Error(why);
}
const json = (value: unknown) => Response.json(value);
const html = (text: string) => new Response(text, { headers: { "content-type": "text/html" } });
const signal = AbortSignal.timeout(30000);
const resolve = async (h: string) => [h === "private.example" ? "10.0.0.1" : "93.184.216.34"];
const document =
  "<html><head><title>餘溫</title></head><body><h1>公開標題</h1><p>文章文字</p><script>secret</script></body></html>";
Deno.test("MCP discovery, request validation, user boundaries, budget, anonymous denial", async () => {
  const hit: string[] = [];
  let over = false;
  const fx: typeof fetch = async (url, init) => {
    const auth = new Headers(init!.headers).get("authorization");
    if (String(url).endsWith("/auth/v1/user")) return json({ id: auth === "Bearer user.a.a" ? "a" : "b" });
    if (String(url).endsWith("/rpc/warmth_fn_hit")) {
      hit.push(JSON.parse(String(init!.body)).p_user);
      return json({ ok: !over, n: 1 });
    }
    assert(!auth && init?.credentials === "omit", "upstream must never receive auth");
    return html(document);
  };
  const handle = makeHandler(
    (k) => k === "SUPABASE_URL" ? "https://example.supabase.co" : k.startsWith("SUPABASE_") ? "key" : "",
    fx,
    resolve,
  );
  const call = async (
    id: string,
    method: string,
    params: unknown = {},
    token = "",
    origin = "https://watermelon0307.github.io",
  ) => {
    const r = await handle(
      new Request("https://example.supabase.co/functions/v1/readers/" + id, {
        method: "POST",
        headers: { "Content-Type": "application/json", origin, authorization: token ? "Bearer " + token : "" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
    return { status: r.status, j: await r.json().catch(() => null) };
  };
  for (const [id, n] of [["fetcher", 2], ["bili", 4], ["mcd", 3]] as const) {
    const init = await call(id, "initialize", { protocolVersion: "2025-11-25" });
    assert(init.j.result.protocolVersion === "2025-11-25", "init");
    const list = (await call(id, "tools/list")).j.result.tools;
    assert(list.length === n && list.every((t: any) => t.annotations.readOnlyHint), "tools " + id);
  }
  assert((await call("bili", "tools/list", {}, "", "https://foreign.invalid")).status === 403, "origin");
  assert(
    (await call("bili", "tools/call", { name: "send_comment" })).j.error.code === -32602,
    "no comment writing",
  );
  const args = { name: "fetch_url", arguments: { url: "https://example.com/" } };
  assert((await call("fetcher", "tools/call", args)).status === 401, "login required");
  assert(
    (await call("fetcher", "tools/call", { ...args, arguments: { ...args.arguments, headers: {} } })).j.error
      .code === -32602,
    "no custom headers",
  );
  for (const user of ["user.a.a", "user.b.b"]) {
    const out = (await call("fetcher", "tools/call", args, user)).j.result;
    assert(
      out.structuredContent.content.includes("文章文字") && !out.content[0].text.includes("secret"),
      "safe extraction",
    );
  }
  assert(hit.join() === "a,b", "accounted separately");
  over = true;
  assert((await call("fetcher", "tools/call", args, "user.a.a")).status === 429, "daily limit");
});
Deno.test("Private hosts and redirects, no credentials, failed batch items", async () => {
  let calls = 0;
  const fx: typeof fetch = async (u) => {
    calls++;
    return String(u).includes("redirect")
      ? new Response(null, { status: 302, headers: { Location: "https://private.example/" } })
      : html(document);
  };
  for (
    const url of [
      "http://127.0.0.1",
      "https://[::1]",
      "https://localhost",
      "https://private.example",
      "https://example.com?token=x",
      "https://a:b@example.org",
    ]
  ) {
    const ok = await fetchPages({ url }, fx, resolve, signal).then(() => true, () => false);
    assert(!ok && calls === 0, "blocked " + url);
  }
  const r: any = await fetchPages(
    { urls: ["https://example.com/redirect", "https://example.com/"] },
    fx,
    resolve,
    signal,
  );
  assert(calls === 2 && !r.results[0].ok && r.results[1].ok, "per redirect checks");
});
Deno.test("Official menu, dated posts, video identity and unavailable subtitles", async () => {
  const page = async () =>
    html(
      '<a href="/product/Big-Mac"><span class="name">巨无霸</span></a><a href="/news/a"><h4>公告</h4><time>2026.12.15</time></a><a href="https://foreign.invalid/product/x"><span class="name">ignore</span></a>',
    );
  const menu: any = await mcd("mcd_menu", {}, page, signal);
  assert(menu.items.length === 1 && menu.items[0].product === "Big-Mac", "official menu");
  const news: any = await mcd("mcd_news", {}, page, signal);
  assert(news.items[0].published === "2026.12.15", "date");
  const info = await bili(
    "get_video_info",
    { bvid: "BV1GJ411x7h7" },
    async () => json({ code: 0, data: { title: "test", bvid: "BV1GJ411x7h7", aid: 123 } }),
    signal,
  );
  assert(info.aid === 123, "public aid");
  assert(
    await bili("get_video_subtitle", { bvid: "BV1GJ411x7h7" }, async () => json({ sub: null }), signal).then(
      () => false,
      () => true,
    ),
    "do not invent missing captions",
  );
});

Deno.test("Public CC stays on the selected part, missing and untrusted tracks fail closed", async () => {
  const bvid = "BV17x411w7KC";
  const view = {
    bvid,
    aid: 170001,
    title: "Test",
    cid: 100,
    pages: [{ page: 1, cid: 100 }, { page: 2, cid: 101 }],
    subtitle: { list: [{ subtitle_url: "https://first.hdslb.com/first.json" }] },
  };
  let track = "//aisubtitle.hdslb.com/captions.json";
  let reads = 0;
  const fx: typeof fetch = async (url, init) => {
    const u = new URL(String(url));
    if (u.pathname === "/x/web-interface/view") return json({ code: 0, data: view });
    if (u.pathname === "/x/player/v2") {
      assert(u.searchParams.get("cid") === "101", "wrong part");
      return json({ code: 0, data: { subtitle: { subtitles: [{ lan: "zh-TW", subtitle_url: track }] } } });
    }
    reads++;
    assert(
      u.href === "https://aisubtitle.hdslb.com/captions.json" && init?.redirect === "error",
      "unexpected source",
    );
    return json({ body: [{ from: 2.25, to: 3, content: "字幕內容" }] });
  };
  const read = (p: number) => bili("get_video_subtitle", { bvid, p, format: "srt" }, fx, signal);
  const result = await read(2);
  assert(
    typeof result.content === "string" && result.content.includes("00:00:02,250 --> 00:00:03,000\n字幕內容"),
    "SRT",
  );
  for (const url of ["https://hdslb.com.foreign.invalid/captions", "http://bilibili.com/cc", ""]) {
    track = url;
    assert(await read(2).then(() => false, () => true), "invalid or missing tracks");
  }
  assert(await read(3).then(() => false, () => true), "no fallback for missing part");
  assert(reads === 1, "no untrusted request");
});
