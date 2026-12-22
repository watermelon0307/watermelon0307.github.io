# WARMTH Developer · SDK 1

對應 U40、M30，並沿用 U16、U20、U27、U30 的隔離、虛擬檔案及生命週期。發行目標為網頁版與 WARMTH OS。免費的 SDK 作品可簽署送審，使用者核對後才能安裝。連線插件、金鑰移轉、跨版本相容性認證及頭戴裝置仍在開發中。

## 導入順序

1. APP 工坊原本以 `os/myapps.js` 管理每個身分的 `warmth.myapps` 清單、`warmth.myapp.<id>` HTML、舊版及 `warmth.myapp.data.<id>` 個別資料。匯出格式為 `warmth.app` v1，透過無同源的 iframe 執行。市場的安裝及更新原先也使用這個入口。MCP 的 TypeScript 連接器是另外一種伺服器整合，它的權限與本 SDK 沒有繼承關係。
2. 原封保留既有 App。SDK 套件須帶有 `sdk` 欄位，仍計入同一個 40 件上限。只有控制台接受這類安裝。檔案需經結構檢查、檢視程式、核對 SHA-256，再由人決定是否安裝。只允許同一識別碼升到較高版本。舊工坊不覆寫 SDK 程式，沒有自動更新。識別碼與作者名稱由製作者自行填寫，雜湊只能比對內容，無法驗證作者。
3. 授權與程式分開。程式可照原存檔政策同步，裝置啟用記錄在 `warmth.local.` 之下。未啟用、核對不符或停用時無法開啟。每次開啟要逐項勾選本次可提出的請求。升級或停用讓舊工作階段失效。程式只能使用當次執行的暫存區，無法讀取其他版本、檔案、角色、日程或帳號。
4. 沿用個人 SQLite 存檔與現有 API 入口。新增私有執行紀錄表，首次使用才建表。授權、限流及待審資料停留在記憶體。核准時在同一交易以新增方式寫入虛擬檔案或行事曆和最少量收據，沿用現有通知與事件路徑。沒有模型或虹幣負擔，不連接任何實體裝置。舊版回退時保留資料表，先停用相關程式。卸載不會抹去使用者核准建立的檔案與待辦。

## 製作和檢查套件

[下載 SDK 1 ZIP](warmth-sdk-1.zip) · [第一個應用](../warmth-v1.5.45-release.md) · [手機發行指南](../warmth-v1.5.56-release.md) · [簽章與發行](releases.md)

解壓縮後在最外層執行下列指令。需要 Node.js 22 或更新版本。工具沒有安裝步驟，不執行輸入的 HTML，不會上傳作品或覆蓋已有檔案。

```sh
node tools/warmth-sdk/validate.mjs tools/warmth-sdk/ink.warmth-app.json
node tools/warmth-sdk/validate.mjs pack tools/warmth-sdk/demo/app.json tools/warmth-sdk/demo/index.html my-app.json
```

要做自己的作品，先複製 demo 資料夾，修改作者、程式與套件 ID。版本號使用三段 0 到 99999 的十進位整數，沒有前導零。更新須維持套件 ID 並增加版本號。使用下列指令檢查新版是否符合。

```sh
node tools/warmth-sdk/validate.mjs new.json --after my-app.json
```

- 檔案一律為 UTF-8，JSON 上限 400 KB，包含可離線執行的單一 HTML，程式上限 150 KB。圖示使用一個圖案與十六進位顏色。名稱、作者、簡介分別限制 16、24、80 個 UTF-16 碼元，禁止控制字元、角括號與前後空白。
- `sdk.api` 固定為 1，`sdk.id` 使用 3 至 6 段以小寫字母開頭的名稱，段落可搭配數字與單一短橫，整體上限 64 字元。`sdk.permissions` 可以是空陣列或下列能力，禁止重複和未公開的能力。不能在套件中指定安裝路徑或傳入宿主命令。
- SHA-256 以 `yw-sdk.js` 的 `serialize()` 產生的 UTF-8 內容為準。固定欄位順序、預設值、能力排序、色碼大寫、換行統一為 LF。比對時請使用控制台或 CLI。直接對格式化後的 JSON 計算會得到不同值。
- 作者欄位不具驗證功能。應從可信管道分開取得識別碼、版本及指紋。範例 1.0.0 使用 `example.warmth.ink` 與 `ced61da85439b11be7ad6fff1e90359fd0f1009e3e580d7cee46b00e509d493d`。

## 程式內介面

程式碼在隔離的 srcdoc 內執行。可使用 `window.WarmthSDK.info` 檢查 `api`、`id`、`version`、本次可用的 `permissions` 與是否為 `preview`。舊版 App Lab 及一般網頁不會注入這個物件。欄位型別見 `tools/warmth-sdk/index.d.ts`。

| 能力 | 可提出的資料 | 使用者核對後的結果 |
| --- | --- | --- |
| `notes.propose` | `await window.WarmthSDK.proposeNote({title:"第一行",text:"午後的青色"})` | 在虛擬檔案根目錄建立純文字檔。檔名上限 100，正文上限 8000 個 UTF-16 碼元。檔名禁用斜線、獨立句點及方向控制字元，須為 NFC。 |
| `agenda.propose` | `await window.WarmthSDK.proposeReminder({title:"回看筆記",due:Date.now()+3600000})` | 新增本人待辦。標題上限 120，時間用 Unix 毫秒整數，必須在未來 366 天內。系統是否發通知仍由原有設定決定。 |

兩者都回傳 Promise。寫入成功只得到 `{ok:true}`。拒絕時檢查 `error.message`。預覽回傳 `preview`，另有 `invalid_request`、`permission_denied`、`busy`、`rate_limit`、`denied` 與 `expired`。失敗時不回傳檔案衝突等個人資訊，不要自動重送。一個應用一次只能核對一筆，核對期間至多 60 秒，同一套件 10 分鐘內最多 12 筆核對。每次工作階段最長 30 分鐘。關閉或切到背景會放棄暫存。

## 隔離、紀錄與驗收

沙盒僅允許執行腳本，無同源權限。宿主限制框架導覽和內容來源，並用來源視窗、opaque origin、隨機值及一次性 MessageChannel 建立通道。SDK 沒有登入資料、審核票據、任意網址、裝置 API、模型、MCP、私訊或資料查詢介面。宿主每次重新比對身分、程式、裝置啟用狀態、租期與請求結構。停用、切換身分、換版本或啟動另一個執行視窗均會使舊核准失效。瀏覽器隔離無法保證不耗盡 CPU 或記憶體，請勿開啟不可信程式。

待核對內容只在記憶體。SQLite 中只保留最近 400 筆紀錄，含套件 ID、版本、指紋、動作、時間與結果。新建目標可能依使用者原本的雲端設定同步。一般工坊 App 與市場 App 都不會自動取得 SDK 能力。卸載清除程式和圖示，保留本人已建立的文件、待辦和紀錄。

在完整專案根目錄執行。兩個瀏覽器測試使用隔離的本機存檔。

```sh
node tools/check/developer.test.mjs
node tools/check/developer-core.e2e.mjs
node tools/check/developer.e2e.mjs
node tools/check/offline-install.test.mjs
OFFLINE_SDK=1 OFFLINE_BASE=/absolute/path/to/previous-build node tools/check/offline-upgrade.e2e.mjs
```

檢查命令列與瀏覽器雜湊一致、空權限開啟、逐次拒絕及核准、同名衝突、交易回滾、前後景切換、過期、停用、重送、版本升級和移除。斷網換版時比對舊工坊程式與私人設定，新版未啟用前不能開啟。頁面在 Chromium 與 WebKit 測試，仍需由實機確認行動瀏覽器的下載位置與操作手感。
