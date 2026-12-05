# 把滴滴、美團、bilibili 接到萬物互聯（MCP 工作台）

MCP 工作台就是主畫面的「萬物互聯」（`os/Connect.html`）。原本的「MCP 萬物互聯」（`os/MCP.html`）已經併進來，舊連結會自動轉過去。
這份文件說明四個外部服務怎麼一步一步接上去。**對方的程式碼沒有放進餘溫的倉庫**（授權不明的就更不能放），
你要自己 clone 到電腦上；憑證只放在你自己的電腦或這台裝置的瀏覽器裡，不會進 git。

接上之前，萬物互聯一律顯示「未連接」。連上之後，工具清單是對方 `tools/list` 真的回傳的，不是寫死的。

| 服務 | 來源 | 傳輸 | 憑證 | 餘溫怎麼連 |
| --- | --- | --- | --- | --- |
| 滴滴出行 | **官方**（`didi/didi-ride-skill`，DiDi MCP Team） | 遠端 Streamable HTTP | 滴滴 MCP KEY | 經 Supabase「mcp」轉送函式 |
| 美團外賣 | 社群／非官方（`LewisChen1219/Meituan-Mcp-Server-WIP`，作者標 WIP，沒有授權條款） | STDIO | 你自己的美團登入狀態 | 本機橋接器 `services.mjs meituan` |
| bilibili（L-Chris） | 社群／非官方（`L-Chris/bilibili-mcp`） | STDIO（也能 SSE） | 選填 B 站 Cookie | 本機橋接器 `services.mjs bili` |
| bilibili（aimoyuhub） | 社群／非官方（`aimoyuhub/bilibili-mcp`，MIT） | 本機 HTTP，已開 CORS | 你自己的 B 站登入 | 瀏覽器直連 `http://localhost:18666/mcp` |
| bilibili 公開資料 | 餘溫自己的後端（`supabase/functions/bili`、`b23`） | 不是 MCP | 不用 | 內建，部署函式就亮 |

所有動作照同一套權限：查詢預設 L1；加購物車 L2；**叫車、下單、取消訂單預設 L3（每一次都要你確認）**；
付款、對外發訊息（留言、私信）、刪除，最多只能到 L3，永遠要另外確認。

---

## 滴滴出行（官方，遠端）

滴滴的倉庫是給 OpenClaw 用的 Skill，真正的服務是滴滴自己架的遠端 MCP：
`https://mcp.didichuxing.com/mcp-servers?key=<你的 MCP KEY>`（只服務中國大陸城市）。

1. 拿 KEY：用滴滴出行 App 掃倉庫 README 裡的 QR code，或到 `https://mcp.didichuxing.com/claw`。
2. 部署轉送函式（滴滴沒有開 CORS，瀏覽器不能直連）：`supabase functions deploy mcp`，「Verify JWT」保持開著。
3. 萬物互聯 → 工具市集 →「滴滴出行」→ **一鍵新增**。網址已經填好，把 KEY 填進「網址裡的金鑰」欄（只存在這台裝置，畫面上會遮起來）。
4. 按「測連線」。成功會列出對方回傳的工具（README 寫的是 13 個：`maps_textsearch`、`taxi_estimate`、`taxi_create_order`、
   `taxi_query_order`、`taxi_get_driver_location`、`maps_regeocode`、`taxi_cancel_order`、`taxi_generate_ride_app_link`、
   四種路線規劃、`maps_place_around`）。

沙盒裡實測（2026-12-05）：對這個網址送 `initialize`，用假的 KEY 回 `{"error":{"code":-32002,"message":"auth failed"}}`，
`Content-Type: application/json`，沒有 `Access-Control-Allow-Origin`。所以端點是真的、要經轉送函式；有效 KEY **待使用者提供**。

## 美團外賣（社群，STDIO）

這台用 Playwright 開美團 H5、用你自己存下來的登入狀態操作頁面：取得列表、滑動、進店、加購物車（4 個工具）。
結算作者還沒做；**下單與付款餘溫不做**，你在美團 App 裡自己完成。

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

## bilibili（L-Chris，STDIO）

6 個工具：`search_video`、`get_video_subtitle`、`get_video_info`、`get_media_subtitle`、`get_comments`、`send_comment`。
`send_comment` 算「公開發文」，每一次都要你確認。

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

---

## 從 GitHub Pages 連你電腦上的橋接器

餘溫在 `https://…github.io`，橋接器在 `http://localhost`。Chrome、Edge 把 localhost 當成安全來源，通常可以直連；
有些瀏覽器（或之後的「私人網路存取」限制）會擋。被擋時萬物互聯會照實顯示「瀏覽器擋下了這次請求」，
這時改用 Cloudflare Tunnel／ngrok 開一條 HTTPS 通道，連線方式改成「經轉送函式」，網址填通道的網址。開通道之前一定要設 token。

## 驗證過什麼、沒驗過什麼

- `services.mjs`：在沙盒裡用一台自己寫的假 stdio Server 測過：橋接器起得來、`initialize` 與 `tools/list` 正常、沒帶 token 回 401。
- 四個倉庫的 README 與原始碼都讀過（傳輸方式、工具名、需要的憑證都照原始碼寫）。
- **沒在沙盒裡啟動對方的程式**：執行第三方程式這一步被環境的權限擋下。美團、滴滴、B 站的真實帳號流程都待使用者在自己電腦上試。
