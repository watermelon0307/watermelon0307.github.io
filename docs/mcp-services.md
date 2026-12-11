# 把滴滴、美團、bilibili、微信、QQ、抖音、小紅書接到萬物互聯（MCP 工作台）

MCP 工作台就是主畫面的「萬物互聯」（`os/Connect.html`）。原本的「MCP 控制中心」（`os/MCP.html`）已經併進來，舊連結會自動轉過去。
這份文件說明這些外部服務怎麼一步一步接上去。**對方的程式碼沒有放進餘溫的倉庫**（授權不明的就更不能放），
你要自己 clone 到電腦上；憑證只放在你自己的電腦或這台裝置的瀏覽器裡，不會進 git。

接上之前，萬物互聯一律顯示「未連接」。連上之後，工具清單是對方 `tools/list` 真的回傳的，不是寫死的。

| 服務 | 來源 | 傳輸 | 憑證 | 餘溫怎麼連 |
| --- | --- | --- | --- | --- |
| 滴滴出行 | **官方**（`didi/didi-ride-skill`，DiDi MCP Team） | 遠端 Streamable HTTP | 滴滴 MCP KEY | 經 Supabase「mcp」轉送函式 |
| 美團外賣 | 社群／非官方（`LewisChen1219/Meituan-Mcp-Server-WIP`，作者標 WIP，沒有授權條款） | STDIO | 你自己的美團登入狀態 | 本機橋接器 `services.mjs meituan` |
| bilibili（L-Chris） | 社群／非官方（`L-Chris/bilibili-mcp`） | STDIO（也能 SSE） | 選填 B 站 Cookie | 本機橋接器 `services.mjs bili` |
| bilibili（aimoyuhub） | 社群／非官方（`aimoyuhub/bilibili-mcp`，MIT） | 本機 HTTP，已開 CORS | 你自己的 B 站登入 | 瀏覽器直連 `http://localhost:18666/mcp` |
| bilibili 公開資料 | 餘溫自己的後端（`supabase/functions/bili`、`b23`） | 不是 MCP | 不用 | 內建，部署函式就亮 |
| 微信（iLink Bot） | 社群／非官方（`Howardzhangdqs/mcp-wechat-server`，MIT） | STDIO（`bunx mcp-wechat-server`） | 你自己用微信掃碼登入 | 本機橋接器 `services.mjs wechat-ilink` |
| 微信電腦版（視窗自動化） | 社群／非官方（`1052666/WeChat-MCP-Server`，MIT），**只限 Windows** | STDIO | 已登入的電腦版微信 | 本機橋接器 `services.mjs wechat-win` |
| 微信電腦版（pywechat） | 社群／非官方（`panxingfeng/mcp_server_wechat`，MIT），**只限 Windows** | STDIO（另有 SSE／HTTP 版，不要用） | 已登入的電腦版微信 | 本機橋接器 `services.mjs wechat-pyw` |
| QQ（NapCat） | 社群／非官方（`mouse114514/Xadeus-QQ-MCP`，MIT）＋ NapCat | STDIO | NapCat 登入你自己的 QQ（掃碼） | 本機橋接器 `services.mjs qq` |
| 抖音（hhy，唯讀） | 社群／非官方（`hhy5562877/douyin_mcp`） | STDIO | 你自己的抖音 Cookie（`cookies.txt`） | 本機橋接器 `services.mjs douyin` |
| 抖音（搜尋＋下載＋轉文字） | 社群／非官方（`pazwusimple-netizen/douyin-mcp`，MIT） | STDIO | 你自己掃碼登入；轉文字另要 ASR 金鑰（選填） | 本機橋接器 `services.mjs douyin2` |
| 小紅書（唯讀） | 社群／非官方（`haoyu-haoyu/xhs-mcp`，僅限非商業學習用途） | STDIO | 你自己掃碼登入（`xhs_login`） | 本機橋接器 `services.mjs xhs` |
| God's Eye View | 社群（`bilawalsidhu/gods-eye-view`，MIT），公開資料 | STDIO（它自己的 `/mcp` 只收同網址） | 不用 | 本機橋接器 `services.mjs godseye` |

所有動作照同一套權限：查詢預設 L1；加購物車 L2；**叫車、下單、取消訂單預設 L3（每一次都要你確認）**；
付款、對外發訊息（留言、私信、微信、QQ）、群組管理（禁言、踢人、改群名片）、刪除，最多只能到 L3，永遠要另外確認，
確認時寫出「傳給誰／對誰做」；群發會把每一個收件人都列出來。登入、登出、掃碼、QQ 的喚醒規則與定時器**只有你自己能用**，角色一律 L0。

---

## 滴滴出行（官方，遠端）

滴滴的倉庫是給 OpenClaw 用的 Skill，真正的服務是滴滴自己架的遠端 MCP：
`https://mcp.didichuxing.com/mcp-servers?key=<你的 MCP KEY>`（只服務中國大陸城市）。

1. 拿 KEY：用滴滴出行 App 掃倉庫 README 裡的 QR code，或到 `https://mcp.didichuxing.com/claw`。
2. 部署轉送函式（滴滴沒有開 CORS，瀏覽器不能直連）：GitHub → Actions →「後端部署（Supabase）」（mcp 的「Verify JWT」保持開著；函式自己也會驗證登入，只有登入的帳號能用）。
3. 萬物互聯 → 工具市集 →「滴滴出行」→ **一鍵新增**。網址已經填好，把 KEY 填進「網址裡的金鑰」欄（只存在這台裝置，畫面上會遮起來）。
4. 按「測連線」。成功會列出對方回傳的工具（README 寫的是 13 個：`maps_textsearch`、`taxi_estimate`、`taxi_create_order`、
   `taxi_query_order`、`taxi_get_driver_location`、`maps_regeocode`、`taxi_cancel_order`、`taxi_generate_ride_app_link`、
   四種路線規劃、`maps_place_around`）。

沙盒裡實測（2026-12-05）：對這個網址送 `initialize`，用假的 KEY 回 `{"error":{"code":-32002,"message":"auth failed"}}`，
`Content-Type: application/json`，沒有 `Access-Control-Allow-Origin`。所以端點是真的、要經轉送函式；有效 KEY **待使用者提供**。

## 美團外賣（社群，STDIO）

這台用 Playwright 開美團 H5、用你自己存下來的登入狀態操作頁面：取得列表、滑動、進店、加購物車（4 個工具）。
結算作者還沒做；**下單與付款餘溫不做**：TA 加好購物車之後，你在電腦上那個美團視窗自己確認地址、結帳付款。
（購物車存在那個瀏覽器的登入狀態裡，不一定會同步到你手機的美團 App。）

**定位寫死在上海人民廣場**：`save_auth_meituan.py`、`check_auth_meituan.py`、`server.py` 三個檔案裡都有
`geolocation={"longitude": 121.4737, "latitude": 31.2304}`，要改成你自己所在位置的經緯度（三個檔案都改），
不然美團列出的是上海的店。美團外賣只配送中國大陸地區。

```bash
git clone https://github.com/LewisChen1219/Meituan-Mcp-Server-WIP ~/mcp/meituan
cd ~/mcp/meituan
python3.10 -m venv .venv && . .venv/bin/activate
pip install playwright "mcp<2" beautifulsoup4      # 它用的是 mcp 1.x 的 Server API，2.x 會啟動失敗
playwright install chromium
python save_auth_meituan.py      # 會開一個瀏覽器，你自己登入美團；存成 auth_meituan.json
python check_auth_meituan.py     # 確認登入還有效
```

然後回到餘溫的資料夾：

```bash
export WARMTH_BRIDGE_TOKEN=自己取一組字
export WARMTH_PYTHON=~/mcp/meituan/.venv/bin/python
export WARMTH_MEITUAN_DIR=~/mcp/meituan
node tools/mcp-bridge/services.mjs meituan
```

萬物互聯 → 工具市集 →「美團外賣」→ 一鍵新增（`http://localhost:8791/mcp`、瀏覽器直連），Bearer Token 填同一組字 → 測連線。

讓 TA 在聊天裡用：萬物互聯的權限打開「建立購物車」（滑動、點店、加購物車都算這一項；看畫面只算搜尋）。
角色等級預設就是 L2（可以加購物車、不能提交），不用另外設。之後跟 TA 說「幫我點外賣」，
TA 會一步一步看畫面、點店、看菜單、加購物車，每一步聊天裡都留一行小字；加好會請你去電腦上結帳
（`os/meituan-agent.js` 照這位角色真的能用的工具寫步驟給 TA）。在 iPad 或手機上用餘溫的話，要照下面「從 GitHub Pages 連你電腦上的橋接器」那一段開通道（開之前一定要設 token）。

## bilibili（L-Chris，STDIO）

6 個工具：`search_video`、`get_video_subtitle`、`get_video_info`、`get_media_subtitle`、`get_comments`、`send_comment`。
`send_comment` 算「發文與傳訊息」，每一次都要你確認。

```bash
git clone https://github.com/L-Chris/bilibili-mcp ~/mcp/bili
cd ~/mcp/bili
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt "mcp<2"
# 選填：發評論才需要，從瀏覽器的 B 站 Cookie 抄
export sessdata=… bili_jct=… buvid3=…
```

```bash
export WARMTH_BRIDGE_TOKEN=自己取一組字
export WARMTH_PYTHON=~/mcp/bili/.venv/bin/python
export WARMTH_BILI_DIR=~/mcp/bili
node tools/mcp-bridge/services.mjs bili           # 兩台一起：services.mjs meituan bili
```

萬物互聯 → 工具市集 →「bilibili（L-Chris）」→ 一鍵新增（`http://localhost:8792/mcp`）。

## bilibili（aimoyuhub，本機 HTTP）

Go 寫的，自己開 `http://localhost:18666/mcp`，已經開 CORS，所以瀏覽器可以直接連，不用橋接器。
14 個工具：影片資訊、串流、下載、使用者影片、點讚、投幣、收藏、關注、留言、回覆、多帳號。

1. 到它的 Releases 下載你電腦的版本，解壓。
2. `./bilibili-login` 開瀏覽器登入 B 站（cookies 存在它自己的資料夾）。
3. `./bilibili-mcp`。
4. 萬物互聯 → 工具市集 →「bilibili（aimoyuhub）」→ 一鍵新增 → 測連線。

**它沒有任何驗證**：只能聽 localhost，不要用 Cloudflare Tunnel、ngrok 開到網路上，否則任何人都能用你的 B 站帳號點讚、留言。

## bilibili 公開資料（餘溫自己的後端）

不是 MCP Server。萬物互聯把它當成內建服務：`get_video_info`、`get_video_subtitle`、`get_danmaku`、`resolve_short_link`，
全部唯讀，不登入 B 站。要先部署：

```bash
supabase functions deploy bili --no-verify-jwt
supabase functions deploy b23 --no-verify-jwt
```

沒部署時，萬物互聯顯示「未連接」，呼叫會回「函式還沒部署」。（2026-12-05 檢查：`bili`、`b23`、`mcp` 三支都還沒部署。）

## 微信、QQ（社群，STDIO）

先講清楚：**這幾台都是社群寫的、非官方**。微信、QQ 都沒有給個人的聊天介面，它們用的是你自己的帳號——
iLink Bot 的介面、操作電腦版微信的視窗，或第三方的 QQ 協定端 NapCat。**平台可能限制、凍結或封你的帳號，建議用小號**；
用不用、出了什麼事，是你自己的帳號在承擔。登入永遠是你自己掃碼，餘溫不碰任何登入驗證。

權限照同一套：讀訊息、讀好友／群清單算「讀取帳號資料」；傳文字／圖片／語音／檔案、群公告、收回訊息、
禁言、踢人、改群名片都算「發文與傳訊息」，**每一次都要你確認**，確認卡上寫出傳給誰、對誰做。

有些工具預設會「一直等」，角色叫的時候餘溫會把參數固定住（照工具自己的參數表，不管那台是怎麼加進來的），
在「MCP Server」→ 那台 → 工具清單裡看得到「固定參數」：

| 工具 | 固定成 | 為什麼 |
| --- | --- | --- |
| QQ `send_message` | `wait_reply=false` | 預設傳完會等對方回，而且沒有上限 |
| QQ `wait_for_reply` | `timeout` 最多 20 秒 | 預設 120 秒，轉送函式 25 秒就放棄 |
| 微信 iLink `get_messages` | `wait=false`、`timeout=10000` | 說明寫「一律 wait=true」，那會一直等到有新訊息（最久七天） |

### 微信 iLink Bot（推薦，Windows／macOS／Linux）

6 個工具：`login_qrcode`、`check_qrcode_status`、`logout`（這三個只有你自己能用）、`get_messages`（讀）、
`send_text_message`、`send_typing`（「對方正在輸入」，也算傳出去，每次確認）。

1. 裝 [Bun](https://bun.sh/) 1.0 以上（`bunx` 會自己從 npm 抓 `mcp-wechat-server`，不用 clone）。
2. 包成 HTTP：
   ```bash
   export WARMTH_BRIDGE_TOKEN=自己取一組字
   node tools/mcp-bridge/services.mjs wechat-ilink
   # 想用自己 clone 的版本：export WARMTH_WECHAT_CMD="bun run /你的路徑/mcp-wechat-server/src/index.ts"
   ```
3. 萬物互聯 → 工具市集 →「微信（iLink Bot）」→ 一鍵新增（`http://localhost:8793/mcp`、瀏覽器直連），Bearer Token 填同一組字 → 測連線。
4. 登入一次：萬物互聯 →「自動化」→ 新增工作流，一步 `login_qrcode` → 執行（會先問你）。
   打開電腦上的 `~/.mcp-wechat-server/qrcode.png`（或 `cat ~/.mcp-wechat-server/qrcode.txt`），用微信掃。再用同樣方式跑一次 `check_qrcode_status`。
   Bot Token 存在 `~/.mcp-wechat-server/account.json`，只在你的電腦上。
5. **對方要先傳一則訊息給這個 Bot**，它才回得了（回覆要用對方訊息帶來的 context token）。

### 微信電腦版（只限 Windows）

兩台都是操作你電腦上微信視窗的 UI 自動化：跑的時候別動滑鼠鍵盤。

- `1052666/WeChat-MCP-Server`：2 個工具，`send_wechat_message`、`schedule_wechat_message`（過幾秒再傳）。
  作者寫明**中文訊息可能變亂碼**。
  ```bat
  git clone https://github.com/1052666/WeChat-MCP-Server C:\mcp\wechat
  cd C:\mcp\wechat && pip install -r requirements.txt
  set WARMTH_WECHAT_DIR=C:\mcp\wechat
  set WARMTH_BRIDGE_TOKEN=自己取一組字
  node tools\mcp-bridge\services.mjs wechat-win
  ```
  工具市集「微信電腦版（視窗自動化）」→ 一鍵新增（`http://localhost:8794/mcp`）。
- `panxingfeng/mcp_server_wechat`：4 個工具，`wechat_get_chat_history`（讀某一天的聊天記錄）、`wechat_send_message`、
  `wechat_send_multiple_messages`、`wechat_send_to_multiple_friends`（群發，確認時列出每一個收件人）。
  它另外附的 SSE／HTTP 版聽 `0.0.0.0`、沒有任何驗證，**只用 stdio 版**。
  ```bat
  pip install mcp_server_wechat
  set WARMTH_WECHAT_HISTORY=C:\你自己選的資料夾
  set WARMTH_BRIDGE_TOKEN=自己取一組字
  node tools\mcp-bridge\services.mjs wechat-pyw
  ```
  工具市集「微信電腦版（pywechat）」→ 一鍵新增（`http://localhost:8795/mcp`）。

### QQ（Xadeus-QQ-MCP ＋ NapCat）

33 個工具：讀群／好友清單、最近訊息、等回覆、截聊天畫面（讀）；傳文字／圖片／語音／檔案、群公告、收回（每次確認）；
禁言、解除禁言、踢人、改群名片（每次確認，寫出群號與 QQ 號）；壓縮暫存訊息（會刪掉原始訊息，每次確認）；
喚醒規則與定時器（會在你電腦上自己動起來：只有你自己能用）。

1. 裝 [NapCatQQ](https://github.com/NapNeko/NapCatQQ)（第三方的 QQ 協定端），開 OneBot v11：HTTP `3000`、WebSocket `3001`。
   用你自己的 QQ 掃碼登入——建議小號。
2. 裝 Server（Python 3.11 以上）：
   ```bash
   git clone https://github.com/mouse114514/Xadeus-QQ-MCP ~/mcp/qq
   cd ~/mcp/qq && uv venv && uv sync
   ```
3. 包成 HTTP。**一定要設 `WARMTH_QQ`**：那台 Server 的 `--qq` 參數其實沒有作用，它只看環境變數 `QQ_OVERRIDE`，
   沒設就用作者寫死在程式裡的號碼。所以 `services.mjs` 沒有 `WARMTH_QQ` 就不讓它啟動，有的話以 `QQ_OVERRIDE` 傳給它。
   ```bash
   export WARMTH_QQ=你登入 NapCat 的 QQ 號
   export WARMTH_QQ_DIR=~/mcp/qq            # 裡面有 .venv 就用它的 python；也可以自己設 WARMTH_PYTHON
   export WARMTH_BRIDGE_TOKEN=自己取一組字
   node tools/mcp-bridge/services.mjs qq
   ```
4. 萬物互聯 → 工具市集 →「QQ（NapCat）」→ 一鍵新增（`http://localhost:8796/mcp`），Bearer Token 填同一組字 → 測連線。

`shuakami/mcp-qq` 目前是空的倉庫（沒有程式碼），所以工具市集裡沒有它。

## 抖音、小紅書、God's Eye View（2026-12-11 讀過原始碼，沒有執行）

這幾台和上面一樣：**對方的程式碼沒有放進餘溫的倉庫**，每個使用者在自己的電腦上 clone、用自己的帳號登入，
再用橋接器接進自己的萬物互聯。工具市集對所有使用者都看得到，但**沒有一台是共用的**：誰接上的，就只用誰自己的帳號。
抖音、小紅書都是社群寫的、非官方：有被平台限制的風險，建議用小號；登入永遠是你自己掃碼，餘溫不碰任何驗證。

### 抖音（hhy5562877/douyin_mcp，唯讀）

8 個工具全部唯讀：`search_videos`、`get_video_detail`、`get_video_comments`、`get_sub_comments`、
`get_user_info`、`get_user_posts`、`get_homefeed`、`check_login_status`。不留言、不按讚、不發私信。

```bash
git clone https://github.com/hhy5562877/douyin_mcp ~/mcp/douyin
cd ~/mcp/douyin && uv sync                     # 作者要求 Python 3.14 以上
# 瀏覽器登入 douyin.com → F12 → Application → Cookies，整串複製，貼成這個資料夾裡的 cookies.txt（單行）
export WARMTH_DOUYIN_DIR=~/mcp/douyin          # 裡面有 .venv 就用它的 python
export WARMTH_BRIDGE_TOKEN=自己取一組字
node tools/mcp-bridge/services.mjs douyin
```

工具市集「抖音（唯讀，hhy）」→ 一鍵新增（`http://localhost:8797/mcp`）。

### 抖音（pazwusimple-netizen/douyin-mcp，搜尋＋下載＋轉文字）

16 個工具。讀的那幾個和上面那台一樣，另外有 `resolve_share_url`（解析分享短網址，也算讀）；
`download_video`、`download_aweme_images`、`ocr_aweme_images`、`transcribe_video`、`batch_transcribe` **每一次都要你確認**：
下載和 OCR 會存檔到你電腦，`save_dir` 一律固定成空的（存到它預設的「下載／douyinmcp」），角色不能挑資料夾；
轉文字會把音訊送去你自己設定的 ASR 服務（會計費）。`get_login_qrcode`、`logout` 只有你自己能用。
和 hhy 那台功能重疊，挑一台就好。

```bash
git clone https://github.com/pazwusimple-netizen/douyin-mcp ~/mcp/douyin2
cd ~/mcp/douyin2 && uv sync && uv run playwright install chromium     # Python 3.12 以上
uv run login.py                                # 開瀏覽器，用抖音 App 掃碼；Cookie 存在 ~/.config/douyinmcp/cookies.txt
# 選填：語音轉文字。金鑰只放在你自己的環境變數
export ASR_PROVIDER=siliconflow ASR_API_KEY=…
export WARMTH_DOUYIN2_DIR=~/mcp/douyin2
export WARMTH_BRIDGE_TOKEN=自己取一組字
node tools/mcp-bridge/services.mjs douyin2
```

工具市集「抖音（搜尋＋下載＋轉文字）」→ 一鍵新增（`http://localhost:8798/mcp`）。

### 一起刷抖音（2026-12-12，`os/douyin-together.js`）

TA 在聊天裡用上面任何一台抖音服務找到影片（推薦流、搜尋、單支、個人作品——只看結果裡有沒有 `aweme_id`，不看工具名字），聊天裡會多一張 TA 傳的「抖音」卡；
點開是蓋在手機範圍裡的直式播放器：

- **播放**用抖音官方的嵌入播放器 `open.douyin.com/player/video?vid=<影片 id>`（沙盒 iframe）。工具結果裡的影片直連網址幾分鐘就過期，不用。
  第一支要自己點播放（瀏覽器規定），之後滑到哪支播哪支。圖文作品、直播間放不了：圖文只顯示封面＋「在抖音開啟」，直播間直接略過。
- **換影片**：上下滑、右邊的上下鍵、方向鍵、滾輪。影片開始播以後 iframe 會吃掉手勢，那時改滑兩側或下方資訊區。
  推薦流一次只回幾支，快看完會自己再向那台服務要一批（這是你在滑，不經過 TA、也不算 TA 的工具次數）。
- **TA 跟著看**（右上角可關）：停在一支超過 6 秒，把標題、作者、讚數、長度交給 TA，TA 的回覆浮在播放器下方，兩次之間至少隔 25 秒；每一次都是一次模型回覆。
  你在播放器裡打的字就是一般的聊天訊息。
- **TA 看得到封面**：告訴 TA 或請 TA 評論時，播放器會把這支的封面圖抓下來（抖音的封面可以跨站讀）傳到 `/api/upload`。模型看得懂圖：那一次回覆暫時多一則圖片訊息給它看，回完幾秒就刪（跟一起玩遊戲同一種做法）。
  模型看不懂圖：把「設定 › AI 與語音 › 圖片文字辨識」改成「需要時」或「每張都讀」，就改給封面上讀到的字（`os/ocr.js`）。只有封面一格、沒有聲音，不是整支影片；提示裡寫明不要假裝知道沒給的細節。
- 交給 TA 的工具結果也換成整理過的影片清單（原本是幾十萬字 JSON 的前 1500 字）。
- **一直刷**：前面剩不到三支就自己再要一批（推薦流用 `get_homefeed`，搜尋結果用同一個詞的下一頁）；連續三次沒有新的才停，滑到底會再試一次。
- **搜尋**（右上角放大鏡）：`search_videos`；同一個抽屜可以回推薦流、看「我的收藏」「按過讚的」。
- **按讚、收藏**（右側）：只記在這台裝置的餘溫裡（`yw_douyin_marks_v1`），TA 會知道你按了；**不會動到抖音帳號**——這兩台服務都是唯讀，沒有按讚、收藏、發留言的工具。
- **留言**（右側）：讀抖音上真的留言（`get_video_comments`，前 20 則）；「讓 TA 評論這支」會把影片資訊和前幾則留言交給 TA，TA 的評論記在那支影片底下，只留在餘溫、不會發到抖音。

驗證過：`node tools/douyin-test/douyin.test.mjs`（挑影片、清單、卡片）；用真的推薦流結果在本機測試頁跑過 mcp-agent → 卡片 → 播放器 → 換影片 → 告訴 TA 的整條路，嵌入播放器在沙盒 iframe 裡能播。
沒驗過：登入後真實聊天畫面裡的卡片（卡片用的是 `os/chat-plus.js` 既有的卡片樣板）、iPhone Safari 的自動播放、真實模型的回覆品質、封面過期之後的樣子（會退回漸層底）。

### 小紅書（haoyu-haoyu/xhs-mcp，唯讀）

5 個工具：`xhs_search`（搜尋筆記）、`xhs_detail`（全文＋評論）、`xhs_creator`（作者主頁）、`xhs_status`（讀），
`xhs_login`（**只有你自己能用**：它除了掃碼，還能從你電腦上真的 Chrome／Edge 讀出登入 Cookie，角色一律叫不動）。
作者的授權寫「Non-Commercial Learning Use Only」（僅限非商業學習用途）。

```bash
git clone https://github.com/haoyu-haoyu/xhs-mcp ~/mcp/xhs
cd ~/mcp/xhs && python3 -m venv .venv && . .venv/bin/activate
pip install mcp playwright httpx tenacity xhshow browser-cookie3 && playwright install chromium
export WARMTH_XHS_DIR=~/mcp/xhs
export WARMTH_BRIDGE_TOKEN=自己取一組字
node tools/mcp-bridge/services.mjs xhs
```

工具市集「小紅書（唯讀）」→ 一鍵新增（`http://localhost:8799/mcp`）→ 測連線。
登入一次：萬物互聯 →「自動化」→ 新增一步 `xhs_login`、`action` 填 `qrcode` → 執行，電腦上會開一個瀏覽器，用小紅書 App 掃。
Cookie 存在那個資料夾的 `config/cookies.json`。

### God's Eye View（bilawalsidhu/gods-eye-view，公開資料）

不用登入。33 個工具全部唯讀（`readOnlyHint: true`）：飛機、船、衛星、地震、火災、颱風、空氣品質、公開攝影機、海底電纜、區域概況。
它自己在 `npm run dev／preview` 的 `/mcp` 只收同一個網址來的請求，餘溫（github.io）連不到，所以走它的 stdio 入口，由橋接器包起來。
公開攝影機、車牌辨識攝影機的位置是公開資料，但別拿來追蹤特定的人。

```bash
git clone https://github.com/bilawalsidhu/gods-eye-view ~/mcp/godseye
cd ~/mcp/godseye && npm install && npm run build && npm run preview    # 開著（:4173）
export WARMTH_GODSEYE_DIR=~/mcp/godseye        # npm run dev 的話再設 WARMTH_GODSEYE_API=http://localhost:5173
export WARMTH_BRIDGE_TOKEN=自己取一組字
node tools/mcp-bridge/services.mjs godseye
```

工具市集「God's Eye View」→ 一鍵新增（`http://localhost:8800/mcp`）。

### 沒有列進工具市集的

- `shuakami/mcp-qq`：空的倉庫，沒有程式碼。
- `oil-oil/kimi`：不是 MCP Server，是讓 Agent 叫本機 Kimi Code CLI 的 Skill（`SKILL.md`＋`ask_kimi.sh`），萬物互聯接不到。

---

## 從 GitHub Pages 連你電腦上的橋接器

餘溫在 `https://…github.io`，橋接器在 `http://localhost`。Chrome、Edge 把 localhost 當成安全來源，通常可以直連；
有些瀏覽器（或之後的「私人網路存取」限制）會擋。被擋時萬物互聯會照實顯示「瀏覽器擋下了這次請求」，
這時改用 Cloudflare Tunnel／ngrok 開一條 HTTPS 通道，連線方式改成「經轉送函式」，網址填通道的網址。開通道之前一定要設 token。

## 驗證過什麼、沒驗過什麼

- `services.mjs`：在沙盒裡用一台自己寫的假 stdio Server 測過：橋接器起得來、`initialize` 與 `tools/list` 正常、沒帶 token 回 401。
- 四個倉庫的 README 與原始碼都讀過（傳輸方式、工具名、需要的憑證都照原始碼寫）。
- 微信三台、QQ 一台的原始碼也讀過（只讀，沒執行）：工具名、說明、annotations、參數名抄在 `tools/mcp-bridge/fixtures/`，
  `node tools/mcp-bridge/classify.test.mjs` 用它們測權限分類、固定參數、確認時的對象，也確認滴滴、美團、B 站那幾台的分類一個都沒變。
  `node tools/mcp-bridge/services.test.mjs` 測 `wechat-ilink`、`wechat-win`、`wechat-pyw`、`qq` 的啟動指令（`qq` 沒有 `WARMTH_QQ` 不啟動）。
- 抖音兩台、小紅書、God's Eye View（2026-12-11）：原始碼讀過，工具名、說明、參數名抄在 `tools/mcp-bridge/fixtures/social-tools.json`
  （God's Eye View 只抄 10 個代表性的）；`classify.test.mjs` 測權限分類、只有你能用的工具、`save_dir` 固定參數；
  `services.test.mjs` 測 `douyin`、`douyin2`、`xhs`、`godseye` 的啟動指令。工具市集四張卡的「一鍵新增」在瀏覽器裡點過，網址與埠都對。
- **沒在沙盒裡啟動對方的程式**：執行第三方程式這一步被環境的權限擋下。美團、滴滴、B 站的真實帳號流程都待使用者在自己電腦上試。
