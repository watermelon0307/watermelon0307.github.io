# 手機 MCP（讓 TA 看得到你的手機狀態）

<a id="mobile-summary"></a>
## 手機工具的唯讀摘要

在「萬物互聯 → 手機工具 → 我的手機 → 查看摘要」使用。可從 iPhone、Android、平板與桌面查看自己最近一次回報的總分鐘數、報表時間與活動時間。**不提供截圖、App 名稱、歷史清單或控制動作**，也不將內容加入角色對話。

1. 在已有手機回報資料的伺服器，設定獨立環境變數 `PHONE_MCP_READ_TOKEN`，使用密碼管理器產生 32 個以上的隨機英數字元。不可使用其他服務的值。重啟服務後才生效。不設定時不會開啟這個端點。
2. 確認伺服器只透過自己控制的 HTTPS 網域提供服務。從手機輸入該網域，程式會補上 `/readonly/mcp`。按「檢查網址」不會送出權杖。核對網域後，貼上唯讀權杖並按「連線並查詢」。
3. 只顯示最後一次有效回報，未更新不代表零分鐘。報表須在 `screen_time` 物件提供帶單位的數字欄位，例如 `{"minutes":75}` 或 `{"total_seconds":4500}`。不解析自由文字或猜測單位。
4. 切換到背景、關閉視窗或按「中斷並清除」，餘溫會放掉這次查詢的權杖與結果。要撤銷其他裝置，請在伺服器更換或移除這項環境變數，再重啟。

網頁使用原有的 HTTPS 來源清單，原生 App 可用 `capacitor://localhost` 及 `https://localhost`。新增的原生來源只適用於唯讀摘要。其他端點的允許來源維持不變。

## 原有服務

讓餘溫裡的 TA 透過 MCP 知道**你自己的** iPhone 現在開著哪個 App、最近開過哪些、今天用了多久，
也能在你同意的情況下幫你「鎖 App」（由手機上的 Jomo 執行）。

伺服器程式來自開源專案 Phone Screen MCP（Ethan 與江暮晚，MIT 授權，見 `LICENSE` 和最下面的致謝）。
這裡的版本只多做兩件事：讓餘溫網頁可以直接連（CORS），以及接受 Tailscale Funnel 的公開網址。Token 驗證完全沒改。

資料只會從你的手機送到你自己家裡的電腦，不會經過別的伺服器。

## TA 能用的工具

| 工具 | 作用 |
|---|---|
| `get_phone_status` | 現在開著的 App、最後一次開／關 |
| `get_recent_app_events` | 最近開過、關過哪些 App |
| `get_today_screen_time` | 今天的螢幕使用時間（Jomo 上傳的） |
| `lock_phone_apps` / `unlock_phone_apps` | 叫手機開始／停止預先設好的 Jomo 鎖定 |
| `get_phone_control_status` | 有沒有還沒執行的鎖定指令 |
| `get_latest_screen` | 最新上傳的截圖 |

> 截圖目前 TA 看不到：餘溫的 MCP 只把工具的「文字」結果交給 TA，圖片會變成「[image]」。其他工具都是文字，可以正常用。

## 一、在 Windows 電腦上啟動（和音樂伺服器同一台）

1. 確認 Tailscale 已經登入（音樂伺服器那時已經裝好了）。
2. 下載並雙擊 [`windows/start-warmth-phone.bat`](windows/start-warmth-phone.bat)。
3. 第一次會安裝套件，要等一下。如果跳出「Funnel is not enabled」的網址，按住 Ctrl 點它、按 Enable，再回來。
4. 啟動後會自動打開記事本「手機MCP設定.txt」，裡面有**網址**和 **Token**。
5. 黑色視窗要一直開著（可以縮小），電腦不要睡眠。

音樂伺服器用的是 `https://…ts.net`，手機 MCP 用 `https://…ts.net:8443`，兩個可以同時開。

## 二、在餘溫裡接上（萬物互聯）

萬物互聯 → 工具市集 → 找「我的手機（Phone MCP）」→ 一鍵新增：

- 連線方式：保持「瀏覽器直連」
- 網址：換成記事本裡那行 `https://你的電腦名稱.ts.net:8443/mcp`
- Bearer Token：記事本裡那串

按「測連線」，出現 7 個工具就好了。（設定 → 萬物互聯（MCP）也會帶你到同一個地方。）

接著到萬物互聯的「工具權限」打開「搜尋公開資訊」和「讀取帳號資料」，TA 才看得到手機狀態和 App 紀錄；在「角色權限」可以分別決定哪位 TA 能用。
要讓 TA 能幫你鎖 App，再打開「提交訂單」（萬物互聯把會動到東西的操作都歸在這一項）；鎖定／解鎖每一次都會先問你。

## 三、iPhone 捷徑

每個「取得 URL 內容」動作都要加標頭：`Authorization` = `Bearer 你的Token`（Bearer 和 Token 中間有一個空格）。

**1. App 開／關（自動化）**

捷徑 App → 自動化 → 新增 →「App」→ 選要記錄的 App，勾「已打開」和「已關閉」→ 立即執行。

- 動作「取得 URL 內容」：網址 `…:8443/event`，方法 `POST`，要求本文選 JSON
- 欄位 `app`：填 App 名稱（例如 `Instagram`）
- 欄位 `event`：打開那個填 `open`，關閉那個填 `close`（要做兩個自動化）

**2. 上傳截圖（選用）**

「截取螢幕畫面」→「取得 URL 內容」：網址 `…:8443/upload`，方法 `POST`，要求本文選「檔案」，放上一步的截圖。

**3. 今天的螢幕使用時間（要 Jomo）**

Jomo 的「Get Today's Screen Time」→「取得 URL 內容」：網址 `…:8443/screen-time`，方法 `POST`，
要求本文 JSON，欄位 `screen_time` 放上一步的結果。可以設成每天固定時間自動執行。

**4. 執行鎖定指令（要 Jomo）**

做一個定時執行的捷徑：

1. 「取得 URL 內容」：`GET …:8443/command`
2. 取得字典裡的 `command`
3. 如果是 `lock` → Jomo「Start Session」；如果是 `unlock` → Jomo「Stop Session」；其他不做事

指令讀過一次就會刪掉。iPhone 不會自己一直問，多久檢查一次看你的自動化怎麼設。

## 安全

- Token 等於密碼。只傳給自己，不要貼到群組、截圖分享或放進公開的地方。
- 外洩了就換：關掉伺服器視窗，刪掉 `%USERPROFILE%\warmth-phone\token.txt`，重新雙擊啟動檔，再把新 Token 填回餘溫和捷徑。
- 資料（App 記錄、截圖）存在 `%USERPROFILE%\warmth-phone\data`，不想留了可以直接刪。
- 不想讓 TA 看了：在萬物互聯的「MCP Server」把它停用、在「角色權限」調成 L0，或關掉伺服器視窗。

## 致謝（來自原專案）

Phone Screen MCP 由 Ethan 與江暮晚設計並實作。原作者在探索階段參考過小紅書用戶 Dew、「之之」的公開分享，
以及沐沫的《應用鎖 × Aru × Jomo 教程》（僅概念啟發，原專案未收錄其內容）。
