# 上線前檢查

把網站每一頁真的打開一次：簡體／繁體、六種色調（霧、夜、深夜、灰、粉、薄荷）、三種尺寸（手機 390、平板 820、電腦 1280）。
有下面這些問題就算失敗，不該上線。

| 問題 | 怎麼判斷 | 舊問題可以先記著嗎 |
|---|---|---|
| 卡死 | 頁面打開後 30 多秒都叫不動（只是很忙、最後有回應的算「很慢」，只提醒不擋） | 不行，一律擋 |
| 開不了 | 載入失敗、白畫面 | 不行 |
| 入口 | 開場「輕觸，進入夢境」40 秒內沒好、變成「重新載入」、按了沒反應、或按了之後卡死（真的會按一下；簡體、繁體都測） | 不行 |
| 主畫面 | 打開網站（index.html）60 秒內沒有進到開場（沒登入的人會被帶去開場）、開場按鈕沒好、或卡死 | 不行 |
| 錯誤 | 沒接住的程式錯誤 | 可以（記在 baseline.json） |
| 缺檔 | 頁面要的本站檔案不存在 | 可以 |
| 跑版 | 畫面比螢幕寬、可以左右滑 | 可以 |
| 搶字 | 有程式一直把簡體轉換改回去（簡體卡死的前兆） | 可以 |

「可以」的那幾種：本來就有的舊問題記在 `baseline.json`，只擋**新出現**的。

## 怎麼跑

```sh
node tools/check/check.mjs                      # 每頁 6 種組合（語言、色調、尺寸都會輪到），幾分鐘
node tools/check/check.mjs --full               # 每頁 36 種組合全跑（慢）
node tools/check/check.mjs --pages Music.dc,Store   # 只跑幾頁
node tools/check/check.mjs --pages Mystery,RoundTable,Wander --jobs 3 --timings
node tools/perf-test/w3d-light.mjs            # 本機 SwiftShader 核對暖光資料與六種材質，指定 --write 重新產生
node tools/perf-test/w3d-light.mjs --persona  # 調香室的環境光與材質，指定 --write 重新產生
ROOM_CASE=delivery node tools/perf-test/chat-recovery.e2e.mjs # 已讀保護、語音轉換、延遲快照與重開存檔
ROOM_CASE=voice node tools/perf-test/chat-recovery.e2e.mjs # 角色語音條總開關、單一私聊與生成途中變更
ROOM_CASE=wallet node tools/perf-test/chat-recovery.e2e.mjs # 餘額貼邊、聊天帳單和充值返回
ROOM_CASE=affection node tools/perf-test/chat-recovery.e2e.mjs # 好感度歷史補計、首次送達、跨日、重試和小組件
node tools/perf-test/w3d-rooms.e2e.mjs         # 主題地圖、宅邸與調香室可見繪製、切換、環境光資源故障
node tools/perf-test/w3d-start.e2e.mjs        # 等到三頁的 3D 畫面可見，再切換頁面檢查卸載
node tools/check/check.mjs --out 截圖資料夾        # 有問題的畫面存成截圖
node tools/check/check.mjs --update-baseline    # 修好舊問題、或確認新的不是問題之後，更新基準
```

用 `--pages` 複查時沿用全站排序，語言、色調、尺寸與完整巡檢一致。`--timings` 逐行記錄每個組合的 `peak`，單位為毫秒。這是兩次探測時已觀察到的單次最長主執行緒任務，0 表示尚未收到長任務紀錄。另用 `w3d-start.e2e.mjs` 追蹤到畫布可見，確認有送出繪製指令與三角形。兩種測試的觀察時間不同，請分開比較。

需要 Playwright（Chromium）。本機沒有的話：`npm i --no-save playwright && npx playwright install chromium`。

外部網址一律擋掉，結果不受網路影響；所以登入、雲端存檔、付款這些要連後端的功能不在這裡檢查。
用的是 Chromium，不是 iPhone／iPad 的 Safari：Safari 特有的問題（捲動、輸入框放大、安全區域）這裡測不到。

## 自動檢查與擋住上線

### 公開圖鑑

執行 `node tools/roles/catalog.mjs --check` 核對圖鑑與按作品整理的年齡表。日常用 `node tools/check/catalog.e2e.mjs` 驗證動漫與遊戲分類、版別、搜尋、關係、劇透和返回。批次更新後另跑 `node tools/check/catalog.e2e.mjs --all`，以 390 與 1280 像素各點開每部作品的每一張角色卡，核對清單和詳情的年齡、圖片解碼、內文、同作連結和關閉試讀後的位置。

瀏覽器測試讀取本機檔案。正式站另用 `node tools/check/public-library.mjs` 比對每部作品的公開設定集、網頁版本、主程式、索引與圖鑑檔案。依公開入口的腳本與樣式網址驗證快取，按 App 的讀取路徑核對最新動漫與各遊戲版的故事背景入口。逐一比對作品封面、最新作品和遊戲角色已配的頭像。這項驗收確認伺服器回傳的檔案內容，版別篩選和人物資料呈現另由瀏覽器測試。

Pages 部署與公開圖鑑驗收同時啟動。先比對首頁、快取腳本與角色清單。清單帶版本參數及不帶參數的兩個網址均與提交一致才讀設定集。每隔 25 秒重試，整體最多等 8 分 30 秒。結束前再核對這四個網址，中途讀到其他版本會重驗整批。超時、缺檔或內容不同仍會讓驗收失敗。可離線執行 `node --test tools/check/library-release.test.mjs` 模擬延遲與版本切換。

### GitHub Actions

`.github/workflows/check.yml`：每次推送（任何分支）和每個要合併到 main 的 PR 都會跑，有問題就是紅色 ✗，
有問題的畫面截圖在那次執行的 Artifacts（check-shots）。

要真的「檢查沒過就不上線」：到 GitHub 的 **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。
之後 main 的網站由這個工作流程發佈，而且要檢查通過才發佈；沒通過，線上維持上一版。
來源還是「Deploy from a branch」時，網站照舊由 GitHub 直接發佈（不經過檢查）。
