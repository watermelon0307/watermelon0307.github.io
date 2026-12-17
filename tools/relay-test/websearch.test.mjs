// 聯網搜索的後端（supabase/functions/llm/index.ts 的 searchWeb，12/17）
// 國內使用者的裝置連不到 wikipedia.org：沒有 Tavily／Brave 金鑰、上游失敗或沒結果時，要由後端查維基百科。
// 全部用假的 fetch，不連網。
import assert from "node:assert/strict";
import { searchWeb, searchKeywords } from "../../supabase/functions/llm/index.ts";

const wikiBody = (titles) => Response.json({ query: { search: titles.map((t, i) => ({ title: t, snippet: `<span class="searchmatch">${t}</span> 的摘要 &amp; 說明`, timestamp: `2026-0${i + 1}-02T00:00:00Z` })) } });
function fake(routes) {
  const seen = [];
  const fx = async (url, init) => {
    seen.push(String(url));
    for (const [test, reply] of routes) if (test(String(url), init)) return typeof reply === "function" ? reply(String(url), init) : reply.clone();
    throw new Error("unexpected " + url);
  };
  return { fx, seen };
}
const isWiki = (lang) => (u) => u.startsWith(`https://${lang}.wikipedia.org/w/api.php?`);

// 1. 沒有金鑰：直接查中文維基百科（帶介面的變體），不碰 Tavily／Brave
{
  const { fx, seen } = fake([[isWiki("zh"), wikiBody(["周杰倫", "周杰倫音樂作品列表"])]]);
  const r = await searchWeb({}, "周杰倫", 5, "zh-cn", fx);
  assert.equal(r.engine, "維基百科");
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].t, "周杰倫");
  assert.equal(r.items[0].u, "https://zh.wikipedia.org/wiki/" + encodeURIComponent("周杰倫"));
  assert.equal(r.items[0].s, "周杰倫 的摘要 & 說明…", "摘要去掉 HTML 標籤與實體");
  assert.equal(r.items[0].src, "zh.wikipedia.org");
  assert.equal(r.items[0].d, "2026-01-02");
  assert.equal(seen.length, 1);
  assert.match(seen[0], /variant=zh-cn/);
  assert.ok(!r.upstream);
}

// 2. 整句找不到：拿掉「什麼時候、是誰…」再找一次
{
  const { fx, seen } = fake([[(u) => isWiki("zh")(u) && u.includes(encodeURIComponent("沙丘第三部什麼時候上映")), wikiBody([])], [isWiki("zh"), wikiBody(["沙丘：第三部"])]]);
  const r = await searchWeb({}, "沙丘第三部什麼時候上映", 5, "zh-tw", fx);
  assert.equal(r.items.length, 1);
  assert.equal(seen.length, 2);
  assert.ok(seen[1].includes(encodeURIComponent(searchKeywords("沙丘第三部什麼時候上映"))));
  assert.equal(searchKeywords("沙丘第三部什麼時候上映"), "沙丘第三部 上映");
}

// 3. 英文字的問題查英文維基百科
{
  const { fx, seen } = fake([[isWiki("en"), wikiBody(["Taylor Swift"])]]);
  const r = await searchWeb({}, "Taylor Swift new album", 5, "zh-tw", fx);
  assert.equal(r.engine, "Wikipedia");
  assert.equal(r.items[0].src, "en.wikipedia.org");
  assert.ok(!/variant=/.test(seen[0]), "英文不帶中文變體");
}

// 4. 有 Tavily 金鑰：用 Tavily，不查維基百科；沒有 https 的結果丟掉
{
  const { fx, seen } = fake([[(u) => u === "https://api.tavily.com/search", (u, init) => {
    assert.equal(init.headers.Authorization, "Bearer tv-key");
    assert.equal(JSON.parse(init.body).query, "颱風最新消息");
    return Response.json({ results: [{ title: "颱風動態", url: "https://news.example/a", content: "<b>最新</b>路徑", published_date: "2026-12-17" }, { title: "不安全", url: "http://x.example/b", content: "x" }] });
  }]]);
  const r = await searchWeb({ tav: "tv-key" }, "颱風最新消息", 5, "zh-tw", fx);
  assert.equal(r.engine, "Tavily");
  assert.deepEqual(r.items.map((x) => x.u), ["https://news.example/a"]);
  assert.equal(r.items[0].s, "最新路徑");
  assert.equal(seen.length, 1);
}

// 5. Tavily 掛了：改查維基百科，記下上游的錯（不回給 App）
{
  const { fx } = fake([[(u) => u.startsWith("https://api.tavily.com/"), new Response("no", { status: 500 })], [isWiki("zh"), wikiBody(["颱風"])]]);
  const r = await searchWeb({ tav: "tv-key" }, "颱風", 5, "zh-tw", fx);
  assert.equal(r.engine, "維基百科");
  assert.equal(r.items.length, 1);
  assert.equal(r.upstream, "tavily 500");
}

// 6. Brave 沒結果：也改查維基百科
{
  const { fx } = fake([[(u) => u.startsWith("https://api.search.brave.com/"), Response.json({ web: { results: [] } })], [isWiki("zh"), wikiBody(["月餅"])]]);
  const r = await searchWeb({ brave: "br-key" }, "月餅", 5, "zh-tw", fx);
  assert.equal(r.items[0].t, "月餅");
}

// 7. 維基百科也失敗：丟錯（路由回 502「搜尋服務暫時連不上」）
{
  const { fx } = fake([[isWiki("zh"), new Response("busy", { status: 503 })]]);
  await assert.rejects(() => searchWeb({}, "颱風", 5, "zh-tw", fx), /wiki 503/);
}

// 8. 變體只收白名單，其他一律 zh-tw
{
  const { fx, seen } = fake([[isWiki("zh"), wikiBody(["颱風"])]]);
  await searchWeb({}, "颱風", 5, "zh-tw&uselang=evil", fx);
  assert.match(seen[0], /variant=zh-tw$/);
}

console.log("聯網搜索後端：沒金鑰改查維基百科、上游失敗改查、關鍵字重試、英文、變體白名單 全部通過（離線）");
