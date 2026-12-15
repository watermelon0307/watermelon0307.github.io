# 餘溫內測：給營運方的說明

這份是給妳（營運方）看的：怎麼邀請測試者、測試者會看到什麼、回報到哪裡、邀請之前要確認哪些事。
測試者自己看的說明在 App 裡：**設定 → 最上面「內測版」那一列 → 內測說明**（`os/Beta.html`）。

---

## 邀請之前（檢查清單）

- [ ] **後端部署好了**：照 [docs/deploy/README.md](../deploy/README.md) 的步驟（官方後端 `llm` 函式、資料表的遷移）。
      錯誤回報要靠 `llm` 函式和 `warmth_feedback` 資料表才收得到；沒部署時，測試者的回報會先存在他們自己的裝置，等連得上才自動補送。
- [ ] **營運後台登得進去**：打開 <https://watermelon0307.github.io/ops/>，用管理員代碼（Supabase Secrets 的 `WARMTH_ADMIN_TOKEN`）登入，「回報」分頁看得到東西。
- [ ] **自己送一則試試**：登入餘溫 → 設定最上面「回報問題」→ 寫一句送出 → 後台「回報」分頁出現（會帶版本、畫面）→ 在後台回覆 →
      回到餘溫的「錯誤回報與建議 → 我的回報」看得到回覆。
- [ ] 想在有新回報時收到通知：Supabase Secrets 加 `WARMTH_NOTIFY_URL`（見 `supabase/functions/llm/README.md` 的設定表）。
- [ ] **官方對話**：後端還沒設好模型的話，測試者要自己在 AI 設定填 API 金鑰才能聊天（已經寫在「已知問題」）。
      設好之後，內測說明頁打開時會問後端，後端說好了，這一項就自動不顯示。
- [ ] **Android**：`main` 上最新一次「餘溫 App 編譯」是綠的，[Releases](https://github.com/watermelon0307/watermelon0307.github.io/releases) 有最新的 `android-b<編號>`。
      還沒設定固定簽章時，每一版要「先備份 → 解除安裝 → 裝新版 → 還原」（見 [docs/app/android.md](../app/android.md)）；長期內測建議先設好固定簽章。
- [ ] **已知問題是不是還對**：改 `os/beta.js` 的 `KNOWN`，再照著改本文件下面那一份。
- [ ] **聊天監控、贈送**：要用的話先照 [docs/ops-monitor.md](../ops-monitor.md) 部署（遷移 `20261226_warmth_ops_monitor_gifts.sql`＋重新部署 `llm`）。
      內測期間 `yowen-auth-config.js` 的 `chatMonitorNotice` 是 `false`：不跳「營運人員可能查看對話」的告知、隱私說明也不寫那一段（聊天照樣會存到後端）。
- [ ] **版本一致**：`sw.js` 的 `VERSION` 和 `index.html` 的 `<meta name="yw-build">` 一樣（上線前檢查會擋，見下面「版本」）。

## 怎麼邀請

| 測試者用 | 給他什麼 | 說明 |
|---|---|---|
| 任何裝置的瀏覽器 | <https://watermelon0307.github.io/> | 網頁版就是完整的餘溫；手機上建議再「加入主畫面」，全螢幕、也收得到通知 |
| Android 手機 | <https://watermelon0307.github.io/android/> | 這頁會連到 GitHub Releases 最新的 `android-b<編號>` APK，手機瀏覽器點了就下載，不用登入 GitHub；頁面上有安裝步驟 |
| iPhone、iPad | 網頁版：用 Safari 打開上面的網址 → 分享 →「加入主畫面」 | iPhone 版還沒上 TestFlight（要 Apple 開發者帳號，見 [docs/app/ios.md](../app/ios.md)）。`/ios/` 頁有 SideStore 自己簽名的裝法，但免費帳號 7 天要重簽，一般測試者先用網頁版 |

Android App 和網頁版的資料是分開的（角色、聊天不會自己同步）；兩邊都想用的人，用「設定 → 備份到檔案」再到另一邊「從備份還原」。

可以直接貼給測試者的話（照需要改）：

> 謝謝你願意幫忙試《餘溫》內測版！
> 打開 https://watermelon0307.github.io/ （Android 想裝 App：https://watermelon0307.github.io/android/ ；iPhone 請用 Safari 打開後「加入主畫面」）。
> 第一次登入會跳一張內測說明；之後在「設定」最上面可以看「內測說明」、按「回報問題」。
> 回報會自動附上版本和你剛剛在的畫面，不會附上金鑰和聊天內容。內測期間請不要付真錢。

## 測試者會看到什麼

- **第一次登入後的歡迎卡**：登入、開場播完、回到主畫面之後跳一次（每台裝置一次，`localStorage` 的 `warmth.beta.welcome.v1`）。
  有「回報問題」「看內測說明」，按哪一個或關掉都不會再出現。不會蓋在開場、登入、通話、別的 App 上；官方公告（`yw-notice.js`）先跳的話，它等公告關掉再出現。
- **設定最上面一列**：「內測版 · 內測說明 · 網頁版本」和「回報問題」。設定 → 幫助與關於 也有「內測說明」一列。
- **內測說明頁**（`os/Beta.html`）：這次內測是什麼、遇到問題怎麼回報、想請你試的清單（可以打勾，只記在他自己的裝置）、已知問題、怎麼寫回報最有幫助。
- **設定 → 關於與安全**、設定最底下：顯示真的版本（網頁版本；App 裡另外有「App 第幾版（Android／iPhone）」）。

## 回報到哪裡

- 測試者按「回報問題」→ 打開「錯誤回報與建議」，類型先選好「錯誤回報」、「附上診斷資訊」預設關閉，可預覽後自行選擇，「畫面」填他來之前在的畫面（例如 `Main`＝聊天）。
- 送出後到 **營運後台（`/ops/`）→「回報」分頁**。每一則列出：類型、帳號、聯絡方式、畫面、**版本**（網頁版本；App 版再加「Android 第幾版」）、截圖、診斷資訊。
- 在後台寫回覆、改狀態；測試者在「錯誤回報與建議 → 我的回報」看到回覆（有紅點）。
- 沒登入、或連不到後端時：先存在測試者的裝置（不含截圖），下次打開能連上時自動補送。每人 24 小時內最多 20 則。
- 診斷資訊有什麼：網頁版本、App 版本、內測標記（`channel: "beta"`）、裝置與瀏覽器、螢幕、最近開過的畫面、最近 20 個程式錯誤、用哪一家模型（名稱、模型、主機）。**不含任何金鑰、聊天內容、角色資料。**

## 版本

- **網頁版本**＝`sw.js` 的 `VERSION`（例如 `2026-12-05j`）＝`index.html` 的 `<meta name="yw-build">`。
  換 `sw.js` 的 `VERSION` 時，`index.html` 的 `yw-build` 也要改成同一個字。`node tools/app-bundle/split.mjs --check`（GitHub Actions「上線前檢查」每次推送都會跑）
  發現兩個不一樣就失敗，訊息會說要改成哪個字。
- **App 第幾版**＝GitHub Actions「餘溫 App 編譯」的第幾次建置＝發行版 `android-b<編號>`／`ios-b<編號>` 的編號（Android 的 versionCode、iOS 的 build 都是它）。
  App 裡的網頁向 Capacitor 的 `App.getInfo()` 問（`yw-diag.js` 的 `YWDiag.build()`）。

## 這次想請測試者試的、已知問題

**來源是 `os/beta.js` 的 `TRY`、`KNOWN` 兩個陣列（App 裡的內測說明頁直接讀它們）。改了那裡，請照著改下面。**

想請你試：

1. 建立角色／從 DeepSeek 匯入（角色創建）
2. 聊天與語音（長按訊息、按住說話、打電話）
3. 劇本（角色創建 →「新建劇本」「匯入劇本」）
4. 衣櫃
5. 萬物互聯（MCP）
6. 外賣（虛擬商品，用虹幣付）
7. TA 鎖機（Android；「TA 與手機」，App 版可以另外打開「鎖機時也鎖住真的手機螢幕」）

已知問題（不用另外回報）：

1. **官方對話服務還沒開通**：營運方還沒在後端設好模型；在那之前要在 AI 設定填自己的 API 金鑰才能聊天。（後端回報設好了，App 裡這一項就不顯示）
2. **MCP 轉送、B 站、MOSS-Live 通話的後端還沒部署**：萬物互聯裡要經過餘溫後端轉送的服務（例如滴滴）和 B 站公開資料顯示「未連接」；通話選 MOSS-Live 會跳提示、照舊用原本的通話。
3. **真的付款（支付寶、微信支付、Stripe）還沒在真的商戶上跑過**：內測期間請不要付真錢。
4. **iPhone 版還沒上 TestFlight**：iPhone、iPad 先用網頁版（Safari → 加入主畫面）。
5. **Android 的兩個原生功能還沒在真機上測過**：「TA 鎖機也關掉真的螢幕」、WARMTH Remote 的原生工具。
6. **買到的家具、桌面素材還套不到 3D 房間與桌面**：現在用得到的是筆刷、頭像框、極光 Widget。
7. **聊天還不能傳一般檔案**：只能傳照片和語音。

## 內測結束時

**正式上線、送商店審核之前一定要做**：把 `yowen-auth-config.js` 的 `chatMonitorNotice` 從 `false` 改成 `true`（見 [docs/ops-monitor.md](../ops-monitor.md)）。
不改的話，營運看得到對話、使用者卻沒被告知，商店審核會因為隱私政策沒有說清楚而退件。


把 `yw-diag.js` 最上面的 `CHANNEL` 從 `'beta'` 改成 `''`：歡迎卡、設定最上面那一列、「內測說明」那一列、「內測版」標籤都會收起來，診斷資訊的 `channel` 也變成空的。
`os/Beta.html` 這一頁還在（直接打網址才看得到），要拿掉的話再刪 `os/Beta.html`、`os/beta.js`、`os/beta.css`、`os/skin/Beta.css`，
並把 `warmth-os.js` 的 `NAMES.Beta` 那一行、`os/bridge.js` 的 `SKINS` 裡的 `Beta` 一起拿掉。

## 實驗功能中心

從「設定 → 內測說明」開啟。兩個清單工具預設關閉，按「全部還原」撤銷本機選擇並保留已勾選項目。「回饋實驗功能」會開啟建議表單並填入標題，需使用者主動送出。診斷資訊預設關閉。

| 發布環境 | 主機 | 只看未試項目 | 內測清單快搜 |
|---|---|---|---|
| 開發 | localhost、127.0.0.1、[::1] | v1 | v2 |
| 測試 | warmth.test | v1 | v2 |
| Beta | beta.warmth.test | v1 | v1 |
| 正式 | watermelon0307.github.io | v1 | 關閉 |

環境表由 [experiment-policy.json](../../os/experiment-policy.json) 設定。兩個 .test 網域為隔離測試用，尚無對外服務。原有 YWDiag.channel 控制內測入口。站點資格只決定本地介面可試用的版本。涉及帳號、權限或機密的服務仍須另做伺服器驗證。未知站點、發布資料錯誤或無法連線時，顯示原有清單。

- 僅測試者手動選用的項目會開啟。選擇存在 warmth.local.experiments.v1.環境，沿用 yw-idn.js 分身分處理，雲端存檔排除 warmth.local. 前綴。搜尋字串僅存在頁面中。損毀資料保留供使用者決定是否還原。
- 發布或回滾時修改 releases 下指定環境的整數版本。finder 從 2 改成 1 可從全文退回標題搜尋，改為 0 停用該功能。緊急停止全部實驗時，將頂層 enabled 設為 false 並發布設定檔。停用不清除個人選擇，再開放時會沿用先前勾選。欲取消個人選擇可按「全部還原」。
- 內測頁每次開啟、返回前景或保持可見每 60 秒以 no-store 重新取得同源設定。5 秒逾時後關閉實驗。實際生效時間還受部署與 CDN 更新影響，尚未操作正式環境。新實驗須在 experiments.js 明列版本、限制與關閉後的行為，並在發布表逐環境指定資格。
- 執行 `node tools/check/experiments.e2e.mjs` 可測試清單、回滾、隔離及回饋路由。設定 BETA_SHOTS 為既有目錄可留下三種尺寸的截圖。
