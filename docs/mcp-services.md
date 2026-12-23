# 在餘溫「萬物互聯」接入 MCP

[Flow Studio 與背景主機](warmth-connect-flow.md) 整理了工作流、版本協商、憑證遷移、授權及部署方法。

## 手機工具

登入餘溫後，從「設定 → 萬物互聯 → 手機工具」進入，也可以在同一個瀏覽器打開[手機工具](https://watermelon0307.github.io/os/Connect.html#mobile)。安裝版 App 與網頁版各有獨立的登入狀態和裝置金鑰。第一次使用新版本請先重新開啟餘溫。

| 服務 | 手機上的操作 | 條件 |
| --- | --- | --- |
| 麥當勞中國 | 啟用雲端版後查菜單、營養與公告 | 公開查詢不含個人優惠券 |
| 滴滴出行 | 選城市、搜尋並核對地點，查詢路線或預估車資 | 個人 MCP Key，依帳號權限，手機快捷入口不會叫車 |
| 百度地圖 | 連接地圖後，選「搜尋地點」「規劃路線」等，在送出前核對資料 | [百度官方開通說明](https://lbsyun.baidu.com/faq/api?title=mcpserver/quickstart)，個人服務端 AK 需開通 MCP |
| 微信朋友圈 | 編寫草稿，複製或使用系統分享，最後在微信核對受眾和發佈 | 分享目標由系統和微信決定，複製後也可自行貼上。草稿在關閉面板時清除。進階填入 Mac 微信需個人橋接器 |
| 小紅書（xpzouying） | 連接個人服務後選「顯示登入碼」，在自己的小紅書或 RedNote 內驗證 | 每人獨立部署及登入。若無法從相簿識別，需在另一台裝置顯示登入碼 |
| Fetcher 網頁閱讀 | 貼上 HTTPS 網址，批次時每行一個 | 需公開靜態網頁，最多三個 |

百度地圖的手機入口用 Streamable HTTP 連接官方 `https://mcp.map.baidu.com/mcp`，透過餘溫已驗證的轉送服務帶入 AK。裝置憑證庫分帳號加密儲存，匯出設定不含 AK。只允許明列的地圖查詢工具，每次送出地點前需確認。成功取得工具清單只代表伺服器可連線，實際 AK 權限、額度與費用以百度查詢回應和帳戶為準。不要把 AK 放在網址或聊天訊息中。

[個人服務手機連線步驟](https://watermelon0307.github.io/connect-local/#mobile)適用於小紅書和微信 Mac 橋接器。個人主機需要在線。使用自己管理且有有效憑證的 HTTPS 網域，只轉送 `/mcp` 至對應橋接器。請勿公開上游服務或共用登入狀態。手機先以不含金鑰的 GET 確認橋接器要求 Bearer 驗證，再送出握手，檢查必要工具後才保存連線。這項檢查不能替代確認網域所有權。新版小紅書部署包支援正式站、`capacitor://localhost` 和 `https://localhost`，舊版請用原設定檔重新啟動新版。微信橋接器需在 Mac 登入微信，手動啟用發文權限。完成工具連線不代表已在微信發佈。

觸控測試可在已安裝 Playwright 的環境執行 `node tools/mcp-bridge/mobile.test.mjs`、`node tools/mcp-bridge/readers.test.mjs` 以及 `node tools/mcp-bridge/didi.test.mjs`。預設 Chromium，設定 `WARMTH_MOBILE_ENGINE=webkit` 或 `WARMTH_PHONE_WIDTH=320` 可切換測試環境。這些測試使用隔離資料，不會實際分享、登入或建立訂單。

## 直接使用雲端工具

登入餘溫，打開[萬物互聯總覽](https://watermelon0307.github.io/os/Connect.html)，在「手機工具」按「啟用雲端版」。取得工具清單後就能操作，不必安裝橋接器或填寫其他服務的金鑰。可在「MCP Server」停用或移除連線。全域「查詢」和角色權限仍然有效。

| 雲端工具 | 可以直接查詢 | 限制 |
| --- | --- | --- |
| [麥當勞中國](https://watermelon0307.github.io/os/Connect.html#market/mcd-mcp) | 中國大陸官網菜單、餐點營養、附發布日期的活動公告。先選「麥當勞公開菜單」，再按「查餐點」。 | 活動期限以原文為準。個人優惠券另按「綁定個人優惠券」，使用本人官方 MCP Token。 |
| [bilibili](https://watermelon0307.github.io/os/Connect.html#market/bili) | 相容 L-Chris 的搜尋、影片資料、公開 CC 字幕和評論工具。用 BV 號取得影片資料，再用 aid 查評論。 | 依 B 站回應，部分影片沒有公開字幕。雲端不使用帳號 Cookie，不代發評論或轉錄媒體。 |
| [Fetcher 網頁閱讀](https://watermelon0307.github.io/os/Connect.html#market/fetcher) | 一次讀取 1 到 3 個公開 HTTPS 網頁，批次閱讀每行填一個網址。 | 靜態 HTML、Markdown、純文字。不要提交私人網址、簽名連結或密鑰。需要執行網頁 JavaScript 時另選本機版。 |

### 滴滴出行 · 個人授權查詢

登入餘溫後，在總覽或[滴滴出行工具卡](https://watermelon0307.github.io/os/Connect.html#market/didi)選「連接滴滴」。依[滴滴官方文件](https://mcp.didichuxing.com/api)，查詢需要個人 MCP Key。只在連線表單輸入，請勿將金鑰傳到聊天。這個入口使用既有 Supabase `mcp` 轉送，不必安裝本機程式。服務範圍是中國大陸，請遵守滴滴帳戶與使用條款。

1. 連線時會實際驗證服務，僅在成功取得可用的唯讀工具後儲存連線。Key 由裝置上的帳號憑證庫加密，匯出及雲端存檔不包含 Key。換裝置後需要另行綁定。
2. 有開放 `maps_textsearch` 時，輸入城市和想查的地名。填入終點後，可從滴滴回傳的候選地點選擇起終點並核對座標。每次查詢須明確同意，不自動讀取 GPS。
3. 支援公車與地鐵、步行、騎行、駕車和車資預估，僅顯示個人 Key 允許的項目。只有部分工具的帳號會顯示實際可用清單。地點、路線或車資由滴滴即時提供。
4. 「全部查詢工具」可檢視可用工具。「MCP Server」可換 Key、停用或移除。要讓原 Key 徹底失效，請在滴滴官方控制台撤銷。這個快捷連線只允許地圖與預估查詢，不開放叫車、取消訂單、生成叫車連結、存取訂單或司機位置。既有手動連線的設定和權限分開管理。

測試使用 `node tools/mcp-bridge/didi.test.mjs`。隔離的瀏覽器測試涵蓋驗證失敗、取得地點、核對座標、估價、路線規劃、撤銷權限、取消及帳號切換。使用合成資料，不會向滴滴發送真實地點或訂單。

### 高德地圖 · 自己的 Key（2026-12-23）

工具市集的「高德地圖」會帶入官方 Streamable HTTP 端點 `https://mcp.amap.com/mcp?key=`，Key 填在「網址裡的金鑰」，加密存在這台裝置。

- 核對過的：端點格式來自高德官方文件 <https://lbs.amap.com/api/mcp-server/gettingstarted>；12 個工具的名稱與參數來自官方 npm 套件 `@amap/amap-maps-mcp-server` 0.0.8（`fixtures/amap-tools.json`）。
- 沒核對過的：官方雲端端點實際的 `tools/list`（需要真的 Key）。清單以測連線列出來的為準；認不得的工具一律每次確認，`maps_schema_…`（叫車、導航這類喚起連結）也是。
- 會送出地點的查詢（地理編碼、周邊、距離、路線、IP 定位）最多 L3，聊天、任務、工作流每次都先問；城市天氣與關鍵字搜尋可以設 L4。叫車與導航由本人在高德 App 完成。

### 瑞幸咖啡 · 填官方給的網址

瑞幸有開放平台 <https://open.lkcoffee.com/>，但服務端點與工具清單沒辦法在開發時核對，所以市集只放說明與空白欄位，不預填網址，也不接受把 Token 送到非瑞幸網域。下單類工具最多 L3（每次確認）；付款一律由本人在瑞幸官方頁面完成。

### HTTP 工具（沒有 MCP、只有網址文件的服務）

萬物互聯 › MCP Server ›「新增 HTTP 工具」。畫面在 `os/connect-rest.js`，網址規則與回應處理在 `os/rest-tools.mjs`，權限、確認卡與紀錄沿用 `os/mcp.js`。

- 一個服務是一台固定的 `https://` 主機，底下最多 20 個工具。網址寫成樣板，例如 `https://api.example.com/v1/items/{id}?lang={lang}`；主機不能放參數。
- 參數編碼後才代入。路徑參數不能有斜線、`.`、`..`；送出前再驗一次主機與路徑。IP 位址、localhost、內網網域與把 IP 包成網域的服務一律擋掉。瀏覽器看不到 DNS 結果，一般網域若自己解析到內網，無從得知。
- 只有 GET 可能算「查資料」；其他方法每次都要本人確認，角色最多 L3。使用者寫的說明只會讓分類變嚴，存檔裡的分類不算數，每次由定義重推。
- 參數名稱或說明像地點、地址、電話的（`latitude`、`address`、`phone`…），就算是 GET 也每次確認，不能設 L4。
- 金鑰放在「驗證方式」（Bearer、X-API-Key、自訂標頭、網址參數），走同一個裝置加密保管；定義會跟著雲端存檔，金鑰不會。
- 只從瀏覽器直連，對方沒開跨網域（CORS）就用不了，畫面會照實說。餘溫的轉送函式目前只轉 MCP，不轉一般 HTTP。

### GitHub 倉庫（不是 MCP，餘溫自己的頁面）

入口：虛擬檔案 ›「GitHub」、工作空間 › 檔案、工具市集 ›「GitHub 倉庫」。畫面 `os/github.mjs`，連線 `os/github-api.js`，和虛擬檔案的對照 `os/github-files.mjs`。

- 只連 `https://api.github.com`，從瀏覽器直連，拒絕轉址。Token 用 `os/mcp-vault.js` 的裝置金鑰加密存在這台的 IndexedDB，不進雲端存檔、匯出、紀錄與提示詞；換裝置要重新填；設定的「清除全部資料」和刪除帳號會一起刪掉。
- 建議用只給單一倉庫的 Fine-grained Token：只看選 Contents Read-only，要推送選 Read and write。
- 只收 128 KB 以內的文字檔，一次最多 200 個；其餘列在「跳過」。放進虛擬檔案的「GH·倉庫名」，對照表 `warmth.github.links` 只有路徑與版本，沒有內容。
- 推送前重抓遠端並逐檔列差異，像金鑰的內容不能推；要寫提交說明並親手按確認，預設新分支。遠端變過就停。搬出資料夾的檔案不再推；只改名字的推回原路徑。`force` 一律是 false，沒有刪除。TA 與工具載不到連線模組。
- 測試：`node tools/work-test/github.test.mjs`、`node tools/work-test/github.e2e.mjs`，全用 `fake-github.mjs`，不連真的 GitHub。

### 三項公開資料服務的雲端部署與檢查

`supabase/functions/readers` 是餘溫提供的唯讀 MCP 相容服務。B 站直接讀取公開影片、分段和播放器提供的 CC 字幕。Fetcher 使用 Readability 與 Turndown 擷取文章。完整的 Python 或 Chromium 程式可在下方另行部署。

- 專案需有 `20261237_warmth_fn_quota.sql` 的 `warmth_fn_hit` 和 Supabase Auth。用「後端部署（Supabase）」選 `functions=readers`，或執行 `supabase functions deploy readers --no-verify-jwt`。函式在每次工具呼叫驗證餘溫登入，公開探索只提供工具定義。額度無法驗證時拒絕查詢。
- 端點為 `/functions/v1/readers/{mcd,bili,fetcher}`，支援 Streamable HTTP 2025-06-18、2025-11-25。對單一端點加上 `/health` 可檢查固定公開範例。檢查不會測試登入或個人帳戶。
- 三項查詢共用每人每日 200 次的預設額度（台北時間，`READERS_PER_DAY`），另有每個函式實例每人每分鐘 20 次限制。可用 `READERS_ORIGINS` 指定網站來源。雲端服務不保存餘溫登入權杖到 MCP 設定，亦不把權杖送往資料來源。
- 後端測試執行 `deno test --no-lock supabase/functions/readers/readers_test.ts`。前端測試執行 `node tools/mcp-bridge/readers.test.mjs`，需 Playwright 和 Chromium。

## 本機版與需個人授權的服務

先選服務，再按「測連線」。看到工具數量代表餘溫成功取得該服務的工具清單。Spotify 授權、抖音登入、小紅書掃碼等帳號步驟需要另外完成。

| 服務 | 市集項目或啟動名稱 | 網址或本機埠 | 需要準備 |
| --- | --- | --- | --- |
| [抖音掃碼版](https://github.com/pazwusimple-netizen/douyin-mcp) | `douyin2` | 8798 | Python 3.12 以上、Playwright Chromium 和手機抖音 App |
| [小紅書 xpzouying](https://github.com/xpzouying/xiaohongshu-mcp) | `xiaohongshu` | 8807 | 先在 18060 啟動服務，再掃碼 |
| [Spotify](https://github.com/varunneal/spotify-mcp) | `spotify` | 8803 | 開發者應用程式、OAuth，播放控制需 Premium |
| [百度地圖](https://github.com/baidu-maps/mcp) | `baidu` | 8806 | 服務端 AK |
| [Fetcher 本機版](https://github.com/jae-jae/fetcher-mcp) | `fetcher` | 8801 | Node.js、Playwright Chromium |
| [微信朋友圈](https://github.com/geminiwen/mcp-wechat-moments) | `wechat-moments` | 8804 | 已登入微信的 Mac、輔助使用權限 |
| [QQBot 好友私訊（telppa）](qqbot.md) | `telppa-qqbot` | 8808 | 本機 NapCat 正向 WebSocket、登入帳號、允許的好友與兩組獨立 Token |
| [QQ Bot](https://github.com/natsume37/qq-bot-mcp) | `qq-bot` | 8805 | QQ 開放平台機器人憑證 |
| [麥當勞中國個人優惠券](https://mcp.mcd.cn/) | 麥當勞中國 | `https://mcp.mcd.cn/mcp-servers/mcd-mcp` | 麥當勞 MCP Token |
| [滴滴出行](https://mcp.didichuxing.com/) | 滴滴出行 | `https://mcp.didichuxing.com/mcp-servers?key=` | 滴滴個人 MCP Key |

## 使用個人部署包

Fetcher、百度地圖、小紅書（xpzouying）和美團外賣可以直接在工具市集點「下載個人部署包」。也可開啟[安裝說明](https://watermelon0307.github.io/connect-local/) 或[下載 ZIP](../connect-local/warmth-connect.zip)。使用自己的電腦及作業系統帳號。每項服務獨立啟動，金鑰不共用。手機只用於掃碼，無法透過 localhost 操作另一台電腦。

安裝 Node.js 22 以上版本，百度地圖和美團外賣另需 uv。解壓縮後開啟 Start 或執行 `node start.mjs`，依提示選擇服務。餘溫只填該服務的橋接器金鑰，百度地圖 AK 在終端機中輸入。詳見[使用條件、設定檔、撤銷與診斷](../tools/mcp-bridge/personal/README.md)。`--check` 僅檢查握手與工具清單，不能替代第三方帳號驗收。

維護部署包時用 `python3 tools/mcp-bridge/personal/build.py` 重建，並以 `--check` 核對。安裝程式依照個人部署包內的執行檔 SHA-256、npm lock 與 Python 套件雜湊校驗。ZIP 僅含列入清單的程式和說明，不含帳戶資料。以下手動設定仍適用，請避免在同一連接埠同時啟動兩種版本。

## 從工具市集連線

1. **本機服務**先在自己的電腦安裝所需的上游程式，啟動橋接器。**遠端服務**使用餘溫已部署的 Supabase `mcp` 轉送函式，請先登入餘溫。自行架站時需部署 `supabase/functions/mcp` 並保持 JWT 驗證。
2. 在「萬物互聯 → 工具市集」找到對應服務，按「一鍵新增」。本機項目預填 `http://localhost:埠號/mcp`，選「瀏覽器直連」，Bearer Token 填本機橋接器的密鑰。麥當勞、滴滴按下方說明各填自己的憑證。
3. 按「測連線」，成功後按「新增並測連線」儲存。在「MCP Server」點工具數量，選「使用工具」，依欄位說明填參數並按「執行一次」。陣列、物件要填 JSON。
4. 「工具權限」預設只開放查詢和讀取。領券、帳號互動、控制 Spotify、發文傳訊、取得叫車連結等各需開啟對應權限並逐次確認。登入碼只供本人手動取得。

餘溫把憑證存在這台裝置的瀏覽器。雲端存檔排除 Bearer Token、網址裡的 Key 與工作階段識別碼。經轉送時，函式會收到目的網址、必要的憑證與工具參數。請核對網址，僅使用可信任的服務與轉送函式。不要把金鑰、登入檔、個人設定檔或登入碼貼進聊天或提交到 Git。

## 啟動本機橋接器

以下範例用 Bash、Node.js 22 以上及 Python 套件管理器 [uv](https://docs.astral.sh/uv/)。從餘溫專案或橋接包根目錄執行。上游程式需另外安裝，選需要的服務即可。先用密碼管理器產生一組隨機長密鑰，從終端機隱藏輸入。請保留同一個終端機工作階段。

```bash
umask 077
mkdir -p "$HOME/mcp"
read -rs -p '橋接器 Token > ' WARMTH_BRIDGE_TOKEN && echo
export WARMTH_BRIDGE_TOKEN
node tools/mcp-bridge/services.mjs --list
```

安裝後執行 `node tools/mcp-bridge/services.mjs 服務名稱`。可以同時指定多項，例如 `node tools/mcp-bridge/services.mjs douyin2 xiaohongshu spotify`。所有指定項目都要完成環境設定。保持程序運行，在同一台電腦開啟餘溫並允許瀏覽器存取本機網路。手機上的 `localhost` 指手機本身，無法直接連到電腦。

### 抖音掃碼版

請在有桌面瀏覽器的電腦上操作。先完成上方的橋接器 Token 設定。在餘溫專案或橋接包根目錄執行以下指令。已經下載過上游程式時，將第一行指向它的資料夾並略過 `git clone`。

```bash
export WARMTH_DOUYIN2_DIR="$HOME/mcp/douyin2"
git clone https://github.com/pazwusimple-netizen/douyin-mcp.git "$WARMTH_DOUYIN2_DIR"
(cd "$WARMTH_DOUYIN2_DIR" && uv sync --python 3.12 && uv run playwright install chromium)
node tools/mcp-bridge/services.mjs douyin2
```

1. 在同一台電腦開啟「萬物互聯 → 工具市集 → 抖音（掃碼版）→ 一鍵新增」。確認網址是 `http://localhost:8798/mcp`，貼上橋接器 Token，按「新增並測連線」。
2. 在「MCP Server」點抖音的工具數量，選「抖音掃碼登入 → 開啟電腦登入頁 → 確認這一次」。用手機抖音 App 掃描電腦瀏覽器中的登入碼，核對裝置後確認。請在五分鐘內完成。可執行 `check_login_status` 查詢狀態。
3. 已安裝舊版橋接器時，使用新版重新啟動後再測連線。若要從終端機直接登入，可在上游資料夾執行 `uv run login.py`。Cline 範本中的 `douyin2` 預設停用，啟用後可手動選用 `douyin_browser_login`。

掃碼版仍有 16 個工具。新版橋接器把原本只在終端機輸出的 `get_login_qrcode` 換成 `douyin_browser_login`，以固定的 `login.py --browser` 指令開啟上游登入頁。餘溫只接收完成或失敗訊息。登入檔由上游保存在電腦，預設路徑是 `~/.config/douyinmcp/cookies.txt`。請勿分享登入碼或登入檔。若已設定 `DOUYIN_COOKIE`，請先移除該環境變數並重啟橋接器，再用掃碼登入。

原有 hhy 唯讀版仍可獨立使用，保留 8797 埠與原設定。兩台同時啟用時，「一起刷」優先使用掃碼版。語音轉文字另需 ASR 憑證，可能會產生費用。

### 小紅書

若官方網址會轉到 RedNote，請使用[新版個人部署包](https://watermelon0307.github.io/connect-local/)。停止舊服務，在同一個作業系統帳號用原設定檔重啟新版選項 3。視窗會顯示 `v2.8.0-warmth.1`。從工具清單手動確認「取得登入碼」，可取消等待或重新確認取碼。請自行核對平台條款，在手機確認登入，再以 `check_login_status` 驗證。收到圖片僅表示取得登入碼。相容版的[原始碼、編譯方式和授權聲明](../tools/mcp-bridge/xhs-compat/)隨專案維護。

若手動安裝原版，原版 v2.8.0 只等候小紅書首頁的登入元件。在轉往 RedNote 的網路環境可能無法取碼。可從 [xpzouying 發行頁](https://github.com/xpzouying/xiaohongshu-mcp/releases) 下載符合系統與處理器的版本，核對校驗碼。下例以 v2.8.0 為準，將下載的伺服器執行檔命名為 `xiaohongshu-mcp`，放在 `~/mcp/xiaohongshu`。使用獨立的本機上游密鑰。

```bash
export WARMTH_XIAOHONGSHU_TOKEN="$(openssl rand -hex 32)"
(cd "$HOME/mcp/xiaohongshu" && AUTH_TOKEN="$WARMTH_XIAOHONGSHU_TOKEN" ./xiaohongshu-mcp -port 127.0.0.1:18060) &
# 等待服務啟動完成，再啟動已裝好的兩台。只使用小紅書時省略 douyin2。
node tools/mcp-bridge/services.mjs douyin2 xiaohongshu
```

在市集選「小紅書（xpzouying）」的 **8807**，Bearer 欄只填 `WARMTH_BRIDGE_TOKEN`。在工具清單按「顯示登入碼 → 取得登入碼」，確認後用小紅書 App 掃碼，再執行 `check_login_status`。首次執行可能下載瀏覽器。舊版「小紅書（唯讀）」使用 8799，兩者分開設定。這兩個平台的整合均為社群專案，請留意平台規範和帳號限制。

### 在音樂頁使用 Spotify

```bash
export WARMTH_SPOTIFY_DIR="$HOME/mcp/spotify"
git clone https://github.com/varunneal/spotify-mcp.git "$WARMTH_SPOTIFY_DIR"
(cd "$WARMTH_SPOTIFY_DIR" && uv sync --python 3.12)
export SPOTIFY_REDIRECT_URI=http://127.0.0.1:8888/callback
read -rs -p 'Spotify Client ID > ' SPOTIFY_CLIENT_ID && echo
read -rs -p 'Spotify Client Secret > ' SPOTIFY_CLIENT_SECRET && echo
export SPOTIFY_CLIENT_ID SPOTIFY_CLIENT_SECRET
node tools/mcp-bridge/services.mjs spotify
```

在 [Spotify 開發者控制台](https://developer.spotify.com/dashboard) 登記完全相同的回呼網址。首次使用請在啟動橋接器的電腦完成授權，妥善保管該專案的 `.cache`。市集測連線成功後，開啟「音樂 → Spotify」搜尋歌曲。在手機或電腦先打開 Spotify 並播放一首歌，再到「工具權限」開啟「控制 Spotify」。可以點歌、看目前曲目、暫停、繼續、切歌或加入佇列。聲音從 Spotify 裝置播放。上游專案已停止積極維護，實際可用範圍受 Spotify API 和帳號資格影響。

### 百度地圖、Fetcher、微信朋友圈、QQ Bot

先把上表的來源倉庫 `git clone` 到自己的電腦，在對應的工作資料夾執行以下安裝命令。用 `export 變數名="/絕對路徑"` 設定目錄，依需求設定憑證，再回到餘溫或橋接包根目錄啟動。

| 服務 | 目錄變數 | 在該目錄安裝 | 使用方式 |
| --- | --- | --- | --- |
| 百度地圖 | `WARMTH_BAIDU_DIR` 指向倉庫內的 `src/baidu-map/python` | `uv venv --python 3.12 && uv pip install . 'mcp<2'` | 將服務端 AK 存入 `BAIDU_MAPS_API_KEY`，用於地點與路線查詢 |
| Fetcher | `WARMTH_FETCHER_DIR` 指向倉庫根目錄 | `npm ci && npm run build`，缺瀏覽器時執行 `npx playwright install chromium` | `fetch_url`、`fetch_urls` 可讀取公開網頁。保留預設的內網限制 |
| 微信朋友圈 | `WARMTH_WECHAT_MOMENTS_DIR` 指向倉庫根目錄 | macOS 上執行 `brew install cliclick` 和 `uv venv --python 3.12 && uv pip install 'mcp<2'` | 登入微信並授予輔助使用權限。橋接器強制 `AUTO_PUBLISH=false`，請在微信核對草稿及可見範圍 |
| QQ Bot | `WARMTH_QQ_BOT_DIR` 指向倉庫根目錄 | `uv sync --python 3.12 --no-dev` | 設定小寫 `qq_bot_id`、`qq_bot_appsecret`。上游 `.env` 優先。啟動器使用 `--mode all`，回覆前請核對事件編號 |

## 麥當勞中國與滴滴出行的手動連線

兩者使用 Streamable HTTP。請向各自平台取得個人憑證。地理位置、會員權益等資料會傳給相應服務。

- **麥當勞中國**適用中國大陸，不含港澳台。選「麥當勞中國 → 綁定個人優惠券」，在 Bearer Token 欄貼上 Token，餘溫會加上 `Bearer`。協定版本使用 `2025-06-18`。每個 Token 每分鐘上限 600 次，轉送函式另有限額。收到 429 時請稍後再試。
- 查詢活動、可領券、我的券與時間分別用 `campaign-calender`、`available-coupons`、`my-coupons`、`now-time-info`。`auto-bind-coupons` 會一次領取所有可領的麥麥省券，需開啟「領券與帳號操作」並確認。
- **滴滴出行**請在開發者控制台啟用 MCP Key，填在「網址裡的金鑰」欄。`wyc_estimate` 的 `from_lng`、`from_lat`、`from_name`、`to_lng`、`to_lat`、`to_name` 均為字串。起終點資料會用於查詢可用車型及預估車資。
- `wyc_new_order` 需要四個經緯度字串，另將預估結果中的車型代碼填成 `product_category` JSON 陣列。此工具歸在「提交訂單」權限，確認後取得跳轉連結。叫車仍需在滴滴 App 或微信小程式內完成。可用工具以個人 Key 對應的 `tools/list` 為準。

## 在 Cline 共用設定

[Cline](https://github.com/cline/cline) 是另一個 MCP 用戶端。從工具市集下載 [Cline 設定範本](../os/cline.example.json)，將需要的項目合併到 Cline 的 `mcpServers`。範本預設停用且沒有自動核准清單。請在自己電腦的私有設定中替換 `YOUR_BRIDGE_TOKEN`、`YOUR_MCP_TOKEN`、`YOUR_API_KEY`，再將要使用的項目設成 `"disabled": false`。本機項目需要橋接器，遠端項目由 Cline 直接連線。請確認用戶端支援 `streamableHttp` 與麥當勞的版本限制。餘溫的工具權限只在餘溫內生效。

## 其他市集來源及既有設定

| 服務 | 來源 | 傳輸 | 憑證 | 餘溫怎麼連 |
| --- | --- | --- | --- | --- |
| 滴滴出行 | **官方**（`didi/didi-ride-skill`，DiDi MCP Team） | 遠端 Streamable HTTP | 滴滴 MCP KEY | 經 Supabase「mcp」轉送函式 |
| 美團外賣 | 社群／非官方（`LewisChen1219/Meituan-Mcp-Server-WIP`，作者標 WIP，沒有授權條款） | STDIO | 你自己的美團登入狀態 | 個人部署包選 5 或手動設定 `services.mjs meituan` |
| bilibili（L-Chris） | 社群／非官方（`L-Chris/bilibili-mcp`） | STDIO（也能 SSE） | 選填 B 站 Cookie | 本機橋接器 `services.mjs bili` |
| bilibili（aimoyuhub） | 社群／非官方（`aimoyuhub/bilibili-mcp`，MIT） | 本機 HTTP，已開 CORS | 你自己的 B 站登入 | 瀏覽器直連 `http://localhost:18666/mcp` |
| bilibili 公開資料 | 餘溫自己的後端（`supabase/functions/bili`、`b23`） | 不是 MCP | 不用 | 內建，部署函式就亮 |
| 微信（iLink Bot） | 社群／非官方（`Howardzhangdqs/mcp-wechat-server`，MIT） | STDIO（`bunx mcp-wechat-server`） | 你自己用微信掃碼登入 | 本機橋接器 `services.mjs wechat-ilink` |
| 微信電腦版（視窗自動化） | 社群／非官方（`1052666/WeChat-MCP-Server`，MIT），**只限 Windows** | STDIO | 已登入的電腦版微信 | 本機橋接器 `services.mjs wechat-win` |
| 微信電腦版（pywechat） | 社群／非官方（`panxingfeng/mcp_server_wechat`，MIT），**只限 Windows** | STDIO（另有 SSE／HTTP 版，不要用） | 已登入的電腦版微信 | 本機橋接器 `services.mjs wechat-pyw` |
| 微信桥（Weixin Bridge） | 社群／非官方（`joinwell52-AI/weixin-bridge`，MIT） | STDIO（`node` 跑 npm 裝的 `weixin-bridge-mcp`） | 你自己用微信掃碼（`weixin_connect`） | 本機橋接器 `services.mjs weixin-bridge` |
| QQ（NapCat） | 社群／非官方（`mouse114514/Xadeus-QQ-MCP`，MIT）＋ NapCat | STDIO | NapCat 登入你自己的 QQ（掃碼） | 本機橋接器 `services.mjs qq` |
| 抖音（hhy，唯讀） | 社群／非官方（`hhy5562877/douyin_mcp`） | STDIO | 你自己的抖音 Cookie（`cookies.txt`） | 本機橋接器 `services.mjs douyin` |
| 抖音（搜尋＋下載＋轉文字） | 社群／非官方（`pazwusimple-netizen/douyin-mcp`，MIT） | STDIO | 你自己掃碼登入；轉文字另要 ASR 金鑰（選填） | 本機橋接器 `services.mjs douyin2` |
| 小紅書（唯讀） | 社群／非官方（`haoyu-haoyu/xhs-mcp`，僅限非商業學習用途） | STDIO | 你自己掃碼登入（`xhs_login`） | 本機橋接器 `services.mjs xhs` |
| God's Eye View | 社群（`bilawalsidhu/gods-eye-view`，MIT），公開資料 | STDIO（它自己的 `/mcp` 只收同網址） | 不用 | 本機橋接器 `services.mjs godseye` |

所有動作照同一套權限：查詢預設 L1；加購物車 L2；**叫車、下單、取消訂單預設 L3（每一次都要你確認）**；
付款、對外發訊息（留言、私信、微信、QQ）、群組管理（禁言、踢人、改群名片）、刪除，最多只能到 L3，永遠要另外確認，
確認時寫出「傳給誰／對誰做」；群發會把每一個收件人都列出來。登入、登出、掃碼、QQ 的喚醒規則與定時器**只有你自己能用**，角色一律 L0。

---

## 美團外賣（社群，STDIO）

這台用 Playwright 開美團 H5、用你自己存下來的登入狀態操作頁面：取得列表、滑動、進店、加購物車（4 個工具）。
結算作者還沒做；**下單與付款餘溫不做**：TA 加好購物車之後，你在電腦上那個美團視窗自己確認地址、結帳付款。
（購物車存在那個瀏覽器的登入狀態裡，不一定會同步到你手機的美團 App。）

### 個人部署包（建議）

在電腦上依[安裝說明](https://watermelon0307.github.io/connect-local/#mt)選 5 或執行 `node start.mjs meituan`。在開啟的 Chromium 視窗自行登入及設定配送地點。請在同機的[美團工具市集](https://watermelon0307.github.io/os/Connect.html#market/mt)輸入啟動器提供的橋接器金鑰。服務只監聽 `127.0.0.1:8791`，請勿開放到網際網路。

部署包由使用者端下載[上游固定版本的 server.py](https://github.com/LewisChen1219/Meituan-Mcp-Server-WIP/blob/b989e7c753d193c1e020f377c014b592d15ed27a/server.py)，通過 SHA-256 後載入原版 MCP Server、列表解析與捲動。餘溫用獨立的瀏覽器設定檔，未指定預設座標。進店和加購只接受 90 秒內最近一次列表上的唯一完整名稱，每次都要在餘溫確認。加購結果不明時請本人核對購物車。細節見[部署包說明](../tools/mcp-bridge/personal/README.md)。

可在原始碼目錄用部署包的 Python 跑 `MEITUAN_SOURCE=/path/to/verified/server.py CHROMIUM_PATH=/path/to/chromium python3 -B tools/mcp-bridge/meituan.test.py`。測試攔截瀏覽器請求，透過上游 SDK 處理模擬店家頁，不使用真實帳號。

### 手動安裝上游原版

原版缺少上述點擊和數量核對，請留意同名店家及餐點。以下定位說明僅適用於手動安裝的原版。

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

### 微信桥（Weixin Bridge，Windows／macOS／Linux；2026-12-15 讀過原始碼，沒有執行）

`joinwell52-AI/weixin-bridge`（npm `weixin-bridge-mcp`，MIT）。跟上面那台一樣走微信 iLink（ClawBot），功能多一些：
多個微信號、群聊線路、圖片與檔案（單檔 16 MiB）、送達回執。讀的是 npm 上 0.2.9 的 tarball（sha512 跟 npm 登記的相同），
工具名、說明、參數名抄在 `tools/mcp-bridge/fixtures/wxbridge-tools.json`（它預設用簡體中文說明，也能改成英文，兩種都抄了）。

**角色讀得到、回得到的，只有你傳給「小桥」這個 ClawBot 對話的訊息**，不是你跟朋友、家人的聊天。

工具（沒設 `WX_MCP_PORT`／`WX_MCP_TOKEN`、用它預設設定檔時有這 8 個）：

| 工具 | 做什麼 | 權限 |
| --- | --- | --- |
| `weixin_channel_status` | 已授權的微信號與狀態 | 讀取帳號資料 |
| `weixin_read_events` | 讀新訊息（`wait_ms` 它自己限最多 20 秒） | 讀取帳號資料 |
| `weixin_delivery_status` | 查一則訊息送到了沒 | 讀取帳號資料 |
| `weixin_ack_events` | 把訊息標成「已處理」（游標往前推；不會傳出去，但會真的寫進它的佇列） | 領券與帳號操作（跟 QQ Bot 丟棄事件同一項），**每一次都要你確認** |
| `weixin_send_message` | 傳文字、連結、圖片、檔案 | 發文與傳訊息，**每一次都要你確認**，確認卡寫出 `conversation_id` |
| `weixin_download_attachment` | 把收到的附件存到你電腦上 | 每一次都要你確認 |
| `weixin_connect` | 掃碼配對：在你電腦上開掃碼頁、起背景服務 | **只有你自己能用**，角色一律 L0 |
| `weixin_initialize` | 在你電腦上另建一套新的設定檔 | **只有你自己能用** |

工作台開著的話還會多 6 個（`weixin_create_form`、`weixin_get_form_result`、`weixin_share_file_link`、`weixin_open_my_files`、
`weixin_save_my_file`、`weixin_open_workbench`）：它的工作台用 Cloudflare 免費臨時轉發（`trycloudflare.com`），
把你電腦上的工作台和檔案開成公開網址；Windows x64 上找不到 `cloudflared` 還會自己去 GitHub 下載。餘溫用不到，
所以 `services.mjs` 預設設 `WX_BRIDGE_AUTO_WORKSPACE=0` 關掉（你自己設了什麼就照你的）。萬一開著，
`weixin_share_file_link`、`weixin_open_my_files`、`weixin_open_workbench` 只有你自己能按，表單照「發文與傳訊息」、存檔每次確認。

這幾個工具名字前面都有 `weixin_`，一般規則看名字開頭認不出來（讀訊息會被說明裡的 events、cursor order 帶去「行程」「訂單」，
英文說明下的 `weixin_window_reply` 甚至會變成「讀取」），所以 `os/mcp.js` 照原始碼一個一個寫死，簡中、英文說明分到的類別都一樣。

1. 裝 Node.js 22.13 以上（它用 `node:sqlite`），找一個資料夾裝它：
   ```bash
   mkdir -p ~/mcp/weixin-bridge && cd ~/mcp/weixin-bridge
   npm install weixin-bridge-mcp@0.2.9          # 餘溫讀過、照著分權限的是這一版
   ```
2. 包成 HTTP（直接用 node 跑它的 `core/server.mjs`，不經 `npx`：Windows 上 `npx` 是 `.cmd`，橋接器啟動不了）：
   ```bash
   export WARMTH_WXBRIDGE_DIR=~/mcp/weixin-bridge
   export WARMTH_BRIDGE_TOKEN=自己取一組字
   node tools/mcp-bridge/services.mjs weixin-bridge
   ```
   回覆前面的署名、掃碼頁上的名字預設寫「餘溫」（`WX_BRIDGE_HOST_NAME` 可以改）。裝的版本不是 0.2.9 時會提醒你。
   它只拿得到基本執行環境和你自己設的 `WX_…` 設定，別台服務的金鑰、Cookie 不會給它。
3. 萬物互聯 → 工具市集 →「微信桥（Weixin Bridge）」→ 一鍵新增（`http://localhost:8809/mcp`、瀏覽器直連），Bearer Token 填同一組字 → 測連線。
4. 配對一次：萬物互聯 →「自動化」→ 新增一步 `weixin_connect`，參數填 `route_type: personal`、`window_id: warmth` → 執行（會先問你）。
   電腦上會開一個掃碼頁，用微信掃；掃完在微信對小桥傳一句「你好」（iLink 要你先傳一則，它才回得了）。
   授權和 token 存在 `%LOCALAPPDATA%\Weixin-Bridge-Setup`（Windows）或 `~/Weixin-Bridge-Setup`，只在你的電腦上。
   也可以在終端機配對：在第 1 步的資料夾跑 `WX_BRIDGE_AUTO_WORKSPACE=0 npx weixin-bridge-service setup`
   （要帶這個變數：背景服務是誰啟動的，就照誰的設定開不開工作台）。
5. 角色讀訊息：`weixin_read_events` 帶 `account_id: weixin`。如果你也把它接在 Codex、Cursor 上，訊息會照「線路」分給當下選中的那一條，
   只給餘溫用最單純。

它另外附的 `weixin-bridge-conversation`（在微信續聊 Codex 指定會話，也接 Cursor CLI、ACP、HTTP 會話事件）
是給你電腦上的 AI 程式用的，不經過餘溫，這裡沒有接。

### 在微信裡遙控你電腦上的 AI 程式（不是 MCP Server，只放連結）

下面三個也是把微信接到 Codex／Claude Code，但方向相反：是**你在微信裡指揮自己電腦上的 AI 程式**，不是給餘溫的角色用的工具。
它們不是 MCP Server，萬物互聯接不到，所以工具市集只放連結（標「只放連結」，沒有「加進來」，也不列在通訊領域的「可以接的」）。
程式碼沒有複製進餘溫，裝在你自己的電腦上，餘溫不經手。

| 專案 | 是什麼 | 查過什麼 | 要小心的 |
| --- | --- | --- | --- |
| `zktww/weixin-codex-bridge`（npm `@zk-experiment/weixin-codex-bridge` 0.1.0，MIT） | 微信（iLink）→ 常駐程式 → `codex app-server`（`codex exec` 備用）。每個微信使用者綁一個 Codex 對話；`/new`、`/use`、`/interrupt`、`/approve`、`/deny`；可以傳圖片給 Codex。要 Node.js 22 以上＋已登入的 Codex CLI | npm 上的 README | 白名單裡的微信等於能叫你電腦上的 Codex 讀寫檔案、跑指令；預設會改寫 Codex Desktop 的會話索引並置頂（`codex-weixin desktop-index auto off` 關掉）；app-server 介面官方標實驗性 |
| `getinslow/codex-weixin-gateway`（MIT） | 獨立的微信頻道閘道，後端是常駐的 Codex App Server：掃碼登入、文字與控制命令、圖片進出、每個微信對話各自一個 Codex 對話；預設只收本人或白名單、Codex 唯讀沙盒 | **只讀到倉庫簡介**（npm、PyPI 都沒有這個套件；這次沒讀原始碼），功能照專案自己的介紹寫 | 裝之前自己看過程式；放寬白名單或沙盒之前想清楚 |
| `AIhubmix/wechat-agent-sdk`（PyPI 0.2.1，MIT，Python 3.11 以上） | Python SDK：Bot 層（`WeChatBot`）＋ Transport 層（`WeChatTransport`）；`pip install "wechat-agent-sdk[acp]"` 經 ACP 接 Claude Code、Codex、Kimi CLI | PyPI 上的 README | 作者寫明非微信官方、只供學習研究；README 的 Claude Code 範例用 `permission_mode="bypassPermissions"`，等於讓微信那一頭叫它直接跑指令、改檔案，**不要照抄** |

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

### QQBot 好友私訊（telppa/QQBot）

參考 [Windows、macOS 與 Linux 設定步驟](qqbot.md)。這一台使用 [telppa/QQBot](https://github.com/telppa/QQBot) 的好友私訊介面，Windows 可直接載入上游 AutoHotkey 程式庫。也可用 Node.js 直連同一個 NapCat WebSocket。
在本機設定後執行 `node tools/mcp-bridge/services.mjs telppa-qqbot`，到工具市集搜尋 `telppa`，選 **8808**。角色預設無法使用，傳送前需確認。群組管理請查看下方的 8796 服務。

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

## 抖音、小紅書、God's Eye View

這幾台和上面一樣：**對方的程式碼沒有放進餘溫的倉庫**，每個使用者在自己的電腦上 clone、用自己的帳號登入，
再用橋接器接進自己的萬物互聯。工具市集對所有使用者都看得到，但**沒有一台是共用的**：誰接上的，就只用誰自己的帳號。
抖音、小紅書都是社群寫的、非官方：有被平台限制的風險，請自行完成登入並保護憑證。

### 抖音（hhy5562877/douyin_mcp，唯讀）

8 個工具全部唯讀：`search_videos`、`get_video_detail`、`get_video_comments`、`get_sub_comments`、
`get_user_info`、`get_user_posts`、`get_homefeed`、`check_login_status`。不留言、不按讚、不發私信。

```bash
# 選用舊版時，另行設定獨立目錄與自己的 cookies.txt
export WARMTH_DOUYIN_DIR="$HOME/mcp/douyin"
git clone https://github.com/hhy5562877/douyin_mcp.git "$WARMTH_DOUYIN_DIR"
(cd "$WARMTH_DOUYIN_DIR" && uv sync --python 3.14)
node tools/mcp-bridge/services.mjs douyin
```

工具市集「抖音（唯讀，hhy）」→ 一鍵新增（`http://localhost:8797/mcp`）。

### 抖音（掃碼版，pazwusimple-netizen/douyin-mcp）

安裝步驟見本文開頭。掃碼登入及登出只供本人使用。下載、圖文 OCR 和轉文字每次都要確認，下載位置使用上游預設值。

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
- 在微信裡遙控 Codex／Claude Code 的三個專案有列，但只放連結，見上面「在微信裡遙控你電腦上的 AI 程式」。

---

## 從 GitHub Pages 連你電腦上的橋接器

餘溫在 `https://…github.io`，橋接器在 `http://localhost`。Chrome、Edge 把 localhost 當成安全來源，通常可以直連；
有些瀏覽器（或之後的「私人網路存取」限制）會擋。被擋時萬物互聯會照實顯示「瀏覽器擋下了這次請求」，
這時改用 Cloudflare Tunnel／ngrok 開一條 HTTPS 通道，連線方式改成「經轉送函式」，網址填通道的網址。開通道之前一定要設 token。

## 驗證過什麼、沒驗過什麼

- `node tools/mcp-bridge/qqbot.test.mjs` 使用本機 WebSocket 模擬 NapCat，驗證 HTTP 橋接、帳號與好友篩選、圖文私訊、取消、逾時與斷線重連。`connect.test.mjs` 在瀏覽器驗證市集、手動確認及角色權限。未使用真實 QQ 帳號，也未在 Windows 實測 AutoHotkey。
- `services.mjs`：在沙盒裡用一台自己寫的假 stdio Server 測過：橋接器起得來、`initialize` 與 `tools/list` 正常、沒帶 token 回 401。
- 四個倉庫的 README 與原始碼都讀過（傳輸方式、工具名、需要的憑證都照原始碼寫）。
- 微信三台、QQ 一台的原始碼也讀過（只讀，沒執行）：工具名、說明、annotations、參數名抄在 `tools/mcp-bridge/fixtures/`，
  `node tools/mcp-bridge/classify.test.mjs` 用它們測權限分類、固定參數、確認時的對象，也確認滴滴、美團、B 站那幾台的分類一個都沒變。
  `node tools/mcp-bridge/services.test.mjs` 測 `wechat-ilink`、`wechat-win`、`wechat-pyw`、`qq` 的啟動指令（`qq` 沒有 `WARMTH_QQ` 不啟動）。
- 抖音兩台、小紅書、God's Eye View（2026-12-11）：原始碼讀過，工具名、說明、參數名抄在 `tools/mcp-bridge/fixtures/social-tools.json`
  （God's Eye View 只抄 10 個代表性的）；`classify.test.mjs` 測權限分類、只有你能用的工具、`save_dir` 固定參數；
  `services.test.mjs` 測 `douyin`、`douyin2`、`xhs`、`godseye` 的啟動指令。工具市集四張卡的「一鍵新增」在瀏覽器裡點過，網址與埠都對。
- 本次實測上游握手與工具清單。抖音掃碼版（ab9eb3b）有 16 個工具，瀏覽器登入以隔離的模擬資料驗證。抖音 hhy 有 8 個工具，小紅書 v2.8.0 有 20 個，經 8807 轉接後定義一致。Spotify 有 5 個，百度地圖有 10 個，Fetcher 有 3 個。微信朋友圈只測通訊，QQ Bot 以離線 MCP 模式列出 7 個工具。
- 星座運勢因資料來源無法解析，已暫停接入。麥當勞與滴滴未帶憑證的請求都要求金鑰。瀏覽器測試使用模擬回覆。未驗證個人登入、實際播放、領券、叫車或對外發佈。
- 微信桥（2026-12-15）：讀了 npm 上 `weixin-bridge-mcp` 0.2.9 的原始碼（`core/server.mjs`、`core/tools.mjs`、`core/channel.mjs`、
  `core/setup*.mjs`、`adapters/conversation/forms*.mjs`），沒有執行。`classify.test.mjs` 用 `fixtures/wxbridge-tools.json` 測 16 個工具
  在簡中、英文說明下分到的類別都一樣、只有你能用的那 5 個、角色叫不動、傳訊息要確認；`services.test.mjs` 測 `weixin-bridge` 的啟動指令、
  Node 版本、`WX_BRIDGE_AUTO_WORKSPACE=0`、只拿到基本執行環境和自己的 `WX_` 設定（別台的金鑰、Cookie 拿不到）、版本與配對提醒。工具市集的四張卡在瀏覽器裡打開看過。
  另外三個「只放連結」的專案只查了 npm、PyPI 與倉庫簡介（`codex-weixin-gateway` 只有簡介）。
