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
| `LewisChen1219/Meituan-Mcp-Server-WIP` | Playwright 開美團 H5、存登入 Session、找店家加購物車；作者自己標 Beta、結算還沒做 | stdio | **不接**。靠儲存的登入 Session 自動操作網頁，不是美團給的介面 |
| `hhy5562877/douyin_mcp` | 抖音：httpx＋JS 解密去抓分享連結的內容 | stdio | **不接**。不是官方介面 |
| `Lozzi1910/Douyin-mcp` | 抖音：Playwright 開頁面抓畫面與資料 | stdio／SSE | **不接**。不是官方介面 |
| `meituan/MT-Paotui-For-Client` | 美團官方的**跑腿 Agent Skill**（`SKILL.md`＋`paotui.js`），不是 MCP Server | — | 餘溫接不到。要中國大陸的安全備案與企業對接 |
| `NetEase/skills` | 網易雲音樂官方的 **Skill**，要 `@music163/ncm-cli` 與開發者對接 | — | 餘溫接不到 |

抖音與美團那三個不接，是因為餘溫自己的規則第 9 條：**不繞過平台的登入驗證、年齡限制或存取限制**。
用儲存的 Cookie 或無頭瀏覽器代替使用者去操作那些網站，就是在繞過。沒有開放介面的服務，
餘溫的做法是用官方連結把人帶過去，在原本的 App 裡完成——不是做一個只能看的假功能。

## 跑過的驗證

- `ZubeidHendricks/youtube-mcp-server`：`MCP_TRANSPORT=http` 起來之後，餘溫的 `mcp.js` 經過真的轉送函式連上去，
  `initialize → tools/list → tools/call` 全程走通，拿到 10 個工具，十個都判成唯讀類（`search`）。
  沒放真金鑰，所以 `tools/call` 由那台 Server 自己回「API key not valid」——這是對的，整條路是通的。
  測試：`node scratchpad/t/e2e32.mjs`（8 項）。
- `bridge.mjs`：包 `nabid-pf/youtube-video-summarizer-mcp`（stdio）之後，`GET /mcp` 回 ok、
  沒帶 token 回 401、`initialize` 與 `tools/list` 都正常。
