# WARMTH CONNECT 個人部署包

圖文指引 https://watermelon0307.github.io/connect-local/

1. 在自己的電腦安裝 Node.js 22 以上版本（含 npm），將整個 ZIP 解壓縮。百度地圖和美團外賣另需安裝 uv。用一般使用者權限執行。
2. Windows 開啟 Start.cmd，Mac 開啟 Start.command，或在解壓資料夾開終端機執行 `node start.mjs`。依畫面輸入 1、2、3 或 5。選項 4 用於小紅書視窗登入。每項服務開一個視窗。
3. 首次啟動需連網下載，請保留視窗。看到「已就緒」後，停止螢幕分享，輸入 `key` 並按 Enter 顯示橋接器金鑰。也可用文字編輯器打開終端機列出的 bridge-token.txt。
4. 在同一台電腦的瀏覽器開啟終端機顯示的餘溫正式站市集網址。按「一鍵新增」，保留本機直連，將橋接器金鑰貼入「認證金鑰」，按「新增並測連線」。只在確認網址為 https://watermelon0307.github.io 時允許區域網路權限。
5. 握手完成只代表能讀取工具清單。登入、額度和角色可用權限需要另行確認。使用完按 Ctrl+C 停止。再次使用時開啟相同服務即可。

## 選擇服務

| 編號 | 命令列啟動 | 網址 | 使用條件 |
| --- | --- | --- | --- |
| 1 | `node start.mjs fetcher` | http://localhost:8801/mcp | [Fetcher 0.4.1](https://github.com/jae-jae/fetcher-mcp) 和 Playwright。請用 fetch_url 測試 https://example.com/ 。個人部署包會校驗並替換上游的瀏覽器啟動參數，強制使用 Chromium 沙盒。請只讀取可信公開來源，請勿輸入私人網址或採信網頁中的指令。 |
| 2 | `node start.mjs baidu` | http://localhost:8806/mcp | [百度地圖 Python 0.2.4](https://github.com/baidu-maps/mcp) 由 [uv](https://docs.astral.sh/uv/getting-started/installation/) 建立 Python 3.12 環境。啟動時在終端機輸入[服務端 AK](https://lbsyun.baidu.com/apiconsole/key)，不會回顯。也可預設 BAIDU_MAPS_API_KEY 環境變數。請勿貼到餘溫。查詢會送到百度並可能消耗 API 額度。 |
| 3 | `node start.mjs xiaohongshu` | http://localhost:8807/mcp | [餘溫相容版 v2.8.0-warmth.1](https://github.com/watermelon0307/watermelon0307.github.io/tree/main/tools/mcp-bridge/xhs-compat) 以 xpzouying/xiaohongshu-mcp v2.8.0 為基礎， 另用 127.0.0.1:18060。支援 Windows x64、Apple 晶片 Mac 及 Linux x64。用「顯示登入碼」→「取得登入碼」，本人核對後以小紅書或 RedNote App 掃碼，再用 check_login_status 確認。請留意平台規範，執行互動前務必確認帳號及內容。 |
| 5 | `node start.mjs meituan` | http://localhost:8791/mcp | [美團外賣社群版](https://github.com/LewisChen1219/Meituan-Mcp-Server-WIP) 需要 uv 和圖形桌面。請在自動開啟的 Chromium 視窗自行登入和選擇配送地點。 |

## 美團外賣

首次啟動會安裝獨立的 Python 3.12 環境、校驗上游固定版本並下載 Chromium。登入狀態在個人設定檔的 `meituan-browser` 目錄。請保留這個視窗，使用完先在美團登出再關閉。請勿貼上美團帳密、驗證碼、Cookie 或地址。

連線後先執行 `fetch_meituan_content` 查看畫面上可識別的店名。若要捲動、進店或加購，在餘溫「工具權限」開啟「建立購物車」。捲動或進店後重新讀取。進店和加購需逐次確認，限 90 秒內剛讀到的唯一完整名稱。頁面改版、需要選規格或數量無法確認時，請自己檢查美團視窗和購物車，不要重試加購。下單及付款由本人在美團完成。

`node start.mjs meituan --check` 只測 MCP 握手及工具清單，不下載或開啟 Chromium。電腦若需代理才能下載 GitHub 檔案，可用支援系統代理的 Node.js 24 執行 `node --use-env-proxy --use-system-ca start.mjs meituan`。請勿關閉 TLS 驗證或 Chromium 沙盒。

## 小紅書更新

舊版本請先按 Ctrl+C 停止，解壓新版，在同一台電腦用原設定檔啟動選項 3。第一次啟動會下載餘溫相容版，校驗執行檔 SHA-256 後才會啟動。金鑰和本機登入檔不會因這次更新被清除。這個更新會在官方轉址後打開 RedNote 登入頁並選擇掃碼分頁。請依平台提示自行查看條款及核准登入。若未顯示有效圖片，可取消等待或重新確認取碼。伺服器等待掃碼的上限是四分鐘，實際到期時間以平台為準。

## 在手機使用小紅書

選項 3 的橋接器接受餘溫正式站、iOS 和 Android 版的請求。手機使用自己的 HTTPS 網域和獨立 Token 直連 8807 橋接器。請勿公開 18060、Cookie 或在網址內加入金鑰。需保持個人主機運行。完整步驟見 https://watermelon0307.github.io/connect-local/#mobile 。

## 隔離、撤銷與診斷

- 使用獨立的作業系統帳號和瀏覽器設定檔。每個服務的橋接器金鑰、小紅書及美團登入狀態是本機私密檔案，儲存在家目錄的 `.warmth-connect/服務名稱/p-default/`。這些檔案依賴本機檔案權限，請勿分享或同步。百度 AK 只交給本機服務以呼叫百度 API。只允許餘溫正式網站來源，沒有提供公網轉發。請勿公開連接埠。
- 如有多組自己的帳號，在命令後加 `--profile alice` 分開儲存。名稱限 1–32 位小寫英數字、底線和短橫，以英數字開頭。相同服務一次限一個設定檔。切換前請先停止，並在餘溫改填對應金鑰。設定檔無法隔離同一作業系統帳號下的其他程式。
- 更換金鑰時先停止，在原命令後加 `--rotate`，再更新餘溫設定。停止連線不會登出第三方帳號。如需撤銷小紅書登入，請在小紅書 App 管理已登入裝置，並清除本機登入狀態。
- 在原命令後加 `--check` 只測試啟動、握手、工具清單並自動停止，無需百度 AK。登入碼逾時時，可先停止小紅書服務，在啟動器選 4 或執行 `node start.mjs xiaohongshu --login`，透過同版本的桌面登入視窗完成驗證。重新啟動選項 3，用 check_login_status 確認結果。若使用自訂設定檔，登入和啟動時請都加上相同的 `--profile 名稱`。初次啟動瀏覽器服務可能需要下載超過 100 MB。Linux 需要系統具備執行 Chromium 的相依套件。
