# 餘溫 MCP 橋接器

請先看 [安裝與連線說明](../../docs/mcp-services.md)。在餘溫專案根目錄執行以下指令可列出支援的服務、埠號、上游來源與需要設定的變數。

```bash
node tools/mcp-bridge/services.mjs --list
```

安裝要用的上游程式並在本機設定 `WARMTH_BRIDGE_TOKEN`。例如 `node tools/mcp-bridge/services.mjs douyin2 xiaohongshu` 會為這兩項服務分別啟動橋接器。請先啟動小紅書自己的本機服務。

橋接器預設只在 `127.0.0.1` 監聽。用同一台電腦上的瀏覽器開餘溫，選「瀏覽器直連」，在 Bearer Token 欄填同一組密鑰。遠端 HTTPS 服務可透過 Supabase 的 `mcp` 函式轉送。請勿把帶有個人帳號的本機服務公開到網路。

若要自行指定其他 stdio 服務，設定好 `WARMTH_BRIDGE_TOKEN` 後使用 `node tools/mcp-bridge/bridge.mjs --port 8790 -- <啟動命令及參數>`。

## QQBot 好友私訊

依照[安裝步驟](../../docs/qqbot.md)設定登入帳號、允許的好友、NapCat 與橋接器的密鑰，再執行 `node tools/mcp-bridge/services.mjs telppa-qqbot`。在餘溫搜尋 `telppa`，使用 `http://localhost:8808/mcp`。Windows 可透過 `qqbot.ahk` 載入 [telppa/QQBot](https://github.com/telppa/QQBot) 原庫，預設用 Node.js 直連 NapCat。這一台只收發指定好友的私訊。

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

## 微信、QQ（2026-12-05 讀過原始碼，沒有執行）

| 倉庫 | 是什麼 | 傳輸 | 平台 | 餘溫怎麼接 |
| --- | --- | --- | --- | --- |
| `Howardzhangdqs/mcp-wechat-server`（MIT，**推薦**） | 微信 iLink Bot：掃碼登入、拉新訊息、傳文字、「正在輸入」；6 個工具 | stdio（`bunx mcp-wechat-server`，要 Bun） | Windows／macOS／Linux | `services.mjs wechat-ilink`（埠 8793），標成「自己接（非官方）」 |
| `1052666/WeChat-MCP-Server`（MIT） | 操作電腦版微信視窗傳文字；2 個工具。作者寫明中文可能亂碼 | stdio（逐行 JSON） | **只限 Windows** | `services.mjs wechat-win`（埠 8794），`WARMTH_WECHAT_DIR` |
| `panxingfeng/mcp_server_wechat`（MIT） | pywechat127 操作電腦版微信：讀某天聊天記錄、傳訊息、群發；4 個工具 | stdio（另有 SSE／HTTP 版：聽 0.0.0.0、沒有驗證，不要用） | **只限 Windows** | `services.mjs wechat-pyw`（埠 8795），`WARMTH_WECHAT_HISTORY` |
| `mouse114514/Xadeus-QQ-MCP`（MIT） | 經 NapCat（OneBot v11）操作你自己的 QQ：讀訊息、傳文字／圖片／語音／檔案、群管理、喚醒規則、定時器；33 個工具 | stdio（FastMCP） | NapCat ＋ Python 3.11 | `services.mjs qq`（埠 8796）。**一定要 `WARMTH_QQ`**（以 `QQ_OVERRIDE` 傳入；它的 `--qq` 沒作用，沒設會用作者寫死的號碼） |
| `shuakami/mcp-qq` | 空的倉庫，沒有程式碼 | — | — | 沒有列進工具市集 |
| `joinwell52-AI/weixin-bridge`（npm `weixin-bridge-mcp` 0.2.9，MIT；2026-12-15 讀過，沒有執行） | 微信 iLink（ClawBot）：多帳號、群聊線路、附件、送達回執；預設 8 個工具 | stdio（直接 `node` 跑 `core/server.mjs`，要 Node.js 22.13） | Windows／macOS／Linux | `services.mjs weixin-bridge`（埠 8809），`WARMTH_WXBRIDGE_DIR`＝你 `npm install weixin-bridge-mcp@0.2.9` 的資料夾。工作台預設關掉（`WX_BRIDGE_AUTO_WORKSPACE=0`，不然會開 trycloudflare 公開網址）；`weixin_connect`、`weixin_initialize` 與工作台連結只有你自己能用 |
| `zktww/weixin-codex-bridge`（npm，MIT） | 在微信裡指揮你電腦上的 Codex（`codex app-server`，`codex exec` 備用） | 不是 MCP | — | 餘溫接不到，工具市集只放連結 |
| `getinslow/codex-weixin-gateway`（MIT） | 微信頻道閘道，後端是常駐的 Codex App Server（只讀到倉庫簡介） | 不是 MCP | — | 餘溫接不到，工具市集只放連結 |
| `AIhubmix/wechat-agent-sdk`（PyPI，MIT） | Python SDK，經 ACP 把 Claude Code、Codex、Kimi CLI 接到微信 | 不是 MCP | — | 餘溫接不到，工具市集只放連結 |

## 抖音、小紅書、God's Eye View

抖音預設使用掃碼版（8798）。連線後選「抖音掃碼登入」開啟電腦瀏覽器。詳細步驟請見 [安裝說明](../../docs/mcp-services.md)。

| 倉庫 | 是什麼 | 傳輸 | 餘溫怎麼接 |
| --- | --- | --- | --- |
| `hhy5562877/douyin_mcp` | 抖音唯讀：搜尋、影片、評論、使用者、推薦流；8 個工具。Cookie 放 `cookies.txt`，Python 3.14 | stdio（FastMCP） | `services.mjs douyin`（埠 8797），`WARMTH_DOUYIN_DIR` |
| `pazwusimple-netizen/douyin-mcp`（MIT） | 抖音：同上＋解析短網址、下載、圖文 OCR、語音轉文字；16 個工具。掃碼登入 | stdio（FastMCP） | `services.mjs douyin2`（埠 8798），`WARMTH_DOUYIN2_DIR`。下載／OCR／轉文字每次確認，`save_dir` 固定 |
| `haoyu-haoyu/xhs-mcp`（僅限非商業學習用途） | 小紅書唯讀：搜尋、筆記全文與評論、作者主頁；5 個工具 | stdio（mcp 1.x） | `services.mjs xhs`（埠 8799），`WARMTH_XHS_DIR`。`xhs_login` 只有你自己能用（它能讀你瀏覽器的 Cookie） |
| `bilawalsidhu/gods-eye-view`（MIT） | 全球即時公開資料：航班、船舶、衛星、地震、火災、公開攝影機…；33 個 MCP 工具，全部唯讀 | stdio（`server/mcp/stdio.js`）；它的 HTTP `/mcp` 只收同網址 | `services.mjs godseye`（埠 8800），`WARMTH_GODSEYE_DIR`；God's Eye View 本身要開著 |
| `oil-oil/kimi` | 不是 MCP Server：叫本機 Kimi Code CLI 的 Agent Skill | — | 沒有列進工具市集 |

這幾台都是**社群寫的、非官方**，用你自己的帳號：有被微信／QQ 限制、凍結或封號的風險，建議用小號。
權限：讀訊息算「讀取帳號資料」；傳出去（文字、圖片、語音、檔案、群公告、收回）與群組管理（禁言、踢人、改群名片）
算「發文與傳訊息」，**每一次都要你確認，確認卡寫出傳給誰／對誰做**；登入、登出、掃碼、QQ 的喚醒規則與定時器只有你自己能用（角色一律 L0）。
QQ `send_message` 固定 `wait_reply=false`、`wait_for_reply` 最多等 20 秒、微信 iLink `get_messages` 固定 `wait=false`：不然轉送會一直等。
微信桥的工具名字前面都有 `weixin_`，一般規則認不出來，`os/mcp.js` 照原始碼一個一個寫進 `knownNeed`，簡中、英文說明分到的類別一樣；標成已處理（`weixin_ack_events`）跟 QQ Bot 丟棄事件一樣算「領券與帳號操作」，每次確認。
分類照 `fixtures/` 裡抄下來的工具名與說明測過：`node tools/mcp-bridge/classify.test.mjs`。

## 抖音兩台、美團那台

這三台是社群寫的，**不是官方介面**：它們用的是你自己的登入狀態（抖音 Cookie、掃碼登入的瀏覽器、
存下來的美團 Session）。餘溫照使用者的決定把它們接起來，但有三條線不跨過去：

1. **登入永遠是你自己做一次。** 餘溫不碰 CAPTCHA、不碰簡訊驗證、不碰任何登入驗證。
2. **在服務清單裡標成「自己接（非官方）」**，和官方 API 分得清清楚楚，說明裡寫明它用的是你自己的登入狀態。
3. **權限照舊。** 發抖音私信算「發文與傳訊息」，開了權限也**每一次都要你點頭**；
   美團的加購物車、點擊、滑動算「建立購物車」，要你自己打開那一項；
   真的下單與付款餘溫不做，你在美團 App 裡自己完成。

這三台都跑在你自己的電腦上。美團可用[個人部署包](personal/README.md)選 5，由同一台電腦上的餘溫透過橋接器直連。進店和加購會逐次確認，請勿把登入服務公開到網路上。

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
