# MCP 橋接器，和那九台 Server 實際跑過的結果

餘溫是 GitHub Pages 上的靜態網站。它能連的 MCP Server 只有一種：**走 HTTPS 的 Streamable HTTP**
（經由 `supabase/functions/mcp` 轉送）。stdio 的 Server 是你電腦上的一個程序，瀏覽器碰不到——
`bridge.mjs` 就是把那種程序包成 HTTP 端點的小工具。

```bash
node tools/mcp-bridge/bridge.mjs --port 8790 --token 自己取一組字 -- <啟動那台 Server 的指令>
```

`--token` 不是裝飾：一旦你把這個埠透過 Cloudflare Tunnel、ngrok 這類通道開到網路上，
等於把那台 MCP Server 開給所有人。只聽本機（預設）時還好，對外之前一定要設。

**要讓 GitHub Pages 上的餘溫用到你電腦上的 Server，一定需要一條對外的 HTTPS 通道。**
沒有通道的話，這些 Server 只有在你自己電腦上的 MCP 用戶端（Claude Desktop、Claude Code）用得到，餘溫連不到。

## 九個倉庫，實際裝起來跑過之後

| 倉庫 | 是什麼 | 傳輸 | 餘溫能不能用 |
| --- | --- | --- | --- |
| `ZubeidHendricks/youtube-mcp-server` | 官方 YouTube Data API，10 個工具（找影片、字幕、頻道、播放清單） | **Streamable HTTP**（`MCP_TRANSPORT=http`）或 stdio | **可以，而且最乾淨**。要一把 YouTube Data API v3 金鑰 |
| `L-Chris/bilibili-mcp` | bilibili 搜尋、影片資訊、字幕；6 個工具 | **Streamable HTTP**（`MCP_TRANSPORT=streamable-http`）或 stdio | 可以。要 `pip install 'mcp<2'`（程式碼還是 FastMCP v1）。讀自己的收藏要 `sessdata` 等 Cookie |
| `nabid-pf/youtube-video-summarizer-mcp` | 一個工具：把影片資訊整理給模型摘要 | stdio only | 要經橋接器 |
| `aimoyuhub/bilibili-mcp` | Go 寫的，自己開 `/mcp`；但靠無頭瀏覽器＋Cookie 操作 bilibili | HTTP | 技術上可以，但是瀏覽器自動化＋Cookie，不是官方介面 |
| `LewisChen1219/Meituan-Mcp-Server-WIP` | Playwright 開美團 H5、存登入 Session；4 個工具（找店、滑動、進店、加購物車）。作者自己標 Beta，結算還沒做 | stdio（經橋接器） | **已接**，標成「自己接（非官方）」 |
| `hhy5562877/douyin_mcp` | 抖音：用你自己的 Cookie 讀搜尋、影片、評論、使用者、推薦流；8 個工具，全部唯讀 | stdio（經橋接器） | **已接**，標成「自己接（非官方）」 |
| `Lozzi1910/Douyin-mcp` | 抖音私信：你自己掃碼登入的瀏覽器，4 個工具（找人、會話列表、讀私信、發私信） | stdio（經橋接器） | **已接**，標成「自己接（非官方）」；發私信每次都要你點頭 |
| `meituan/MT-Paotui-For-Client` | 美團官方的**跑腿 Agent Skill**（`SKILL.md`＋`paotui.js`），不是 MCP Server | — | 餘溫接不到。要中國大陸的安全備案與企業對接 |
| `NetEase/skills` | 網易雲音樂官方的 **Skill**，要 `@music163/ncm-cli` 與開發者對接 | — | 餘溫接不到 |

## 抖音兩台、美團那台

這三台是社群寫的，**不是官方介面**：它們用的是你自己的登入狀態（抖音 Cookie、掃碼登入的瀏覽器、
存下來的美團 Session）。餘溫照使用者的決定把它們接起來，但有三條線不跨過去：

1. **登入永遠是你自己做一次。** 餘溫不碰 CAPTCHA、不碰簡訊驗證、不碰任何登入驗證。
2. **在服務清單裡標成「自己接（非官方）」**，和官方 API 分得清清楚楚，說明裡寫明它用的是你自己的登入狀態。
3. **權限照舊。** 發抖音私信算「公開發文」，開了權限也**每一次都要你點頭**；
   美團的加購物車、點擊、滑動算「建立購物車」，要你自己打開那一項；
   真的下單與付款餘溫不做，你在美團 App 裡自己完成。

這三台都跑在你自己的電腦上。餘溫（GitHub Pages）要連得到，還需要橋接器＋一條對外的 HTTPS 通道。

## 跑過的驗證

- `ZubeidHendricks/youtube-mcp-server`：`MCP_TRANSPORT=http` 起來之後，餘溫的 `mcp.js` 經過真的轉送函式連上去，
  `initialize → tools/list → tools/call` 全程走通，拿到 10 個工具，十個都判成唯讀類（`search`）。
  沒放真金鑰，所以 `tools/call` 由那台 Server 自己回「API key not valid」——這是對的，整條路是通的。
  測試：`node scratchpad/t/e2e32.mjs`（8 項）。
- `bridge.mjs`：包 `nabid-pf/youtube-video-summarizer-mcp`（stdio）之後，`GET /mcp` 回 ok、
  沒帶 token 回 401、`initialize` 與 `tools/list` 都正常。

- 抖音兩台與美團那台：用橋接器包起來之後，餘溫的 `mcp.js` 經真的轉送函式連上去，
  `initialize → tools/list` 走通，工具數 8／4／4，權限判讀全部正確
  （`send_message=post` 每次確認、`read_messages=read` 只算讀、`add_food_to_cart=cart`、`click_target`／`smart_scroll=cart`）。
  測試：`node scratchpad/t/e2e34.mjs`（13 項）。
