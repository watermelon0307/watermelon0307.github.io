# V3.0 · WARMTH OS 共用行事曆

網頁批次 `2026-12-17-v1520-agenda1`。這是 WARMTH OS 接上 [ANGEL.NET 活動](warmth-v2.5-club-events.md) 的第一批。使用同一帳號、同一瀏覽器中的本機資料庫，桌面和窄螢幕都可使用。跨裝置同步、角色私人手機和裝置原生日曆各有獨立權限。

## 從一場活動開始

1. 到「ANGEL.NET → 社群」，在已加入的社團發起一場有時間的活動。
2. 在「工作空間 → 接下來 7 天」或「設定 → 待辦與行事曆」選擇該日。活動會顯示來源、起訖時間、階段及你自己的表態。跨午夜的活動也會出現在次日，標示「跨日延續」。
3. 按「查看」會開到該社團的活動分頁。改期後舊的「會到」不再有效，回行事曆能看見「已改期，待重新表態」。只改時間、重開社團或翻頁都不算報到。
4. 活動進行中，在 ANGEL.NET 按「本人報到」。回到工作空間會看見「已報到」。結束後可回顧。退社、封存或刪除活動後，個人行事曆會移除相應項目。

有排程的讀書會可定位章節，已讀與否沿用本人的閱讀進度。個人公開活動可以開到原貼文。群聊在群組資料設定開始時間後才列入，改時間、換群名或刪群也會更新。群活動只標明開始時間，未設定結束時間時不猜活動時長。這一批不代替群員答覆或發出通知。

## 資料和隱私

- `GET /api/life/calendar?src=event` 從既有 SQLite 資料表讀取。只讀取本人當版的表態及報到。角色對話、其他成員的回答、共同經歷和私密想法不會附在回傳值裡。社團活動需要有效成員身分。封存、刪除和取消優先於本機快取。
- `event.origin` 分為 `club`、`angel`、`group`、`book`。社團與公開活動的 `phase` 依 ANGEL.NET 的規則計算。開始時立即進入 `running`，到結束時間即進入 `finished`。`event.answer` 過期為 `stale`。`event.checkedIn` 只來自本人當版的報到紀錄。
- 預設按開始日歸檔。`carry=1` 才會顯示次日延續，兩列的 `ref.event` 一樣，`id` 不同。`total` 是顯示的列數。`open=1` 保留進行中的活動，排除已讀章節、已結束活動和已婉拒且沒報到的活動。API 每頁最多 500 筆，用 `next` 續讀。工作空間載入前 300 筆，設定最多 4 頁，超出時會顯示還有多少筆。
- `char=` 不附本人的社交活動。`/api/calendar.ics` 仍只含符合訂閱範圍的待辦、計畫及提醒。使用這兩個入口不會替角色開啟生活公開、曲庫或社團參與。
- 寫入成功後，事件匯流排的 `life:calendar` 只傳更新範圍。可見視窗合併相鄰更新，只排最近的開始、結束或當地午夜。隱藏時停掉計時器，回到前景補讀。舊讀取結果和上一帳號的訂閱失效。行事曆重讀不重建待辦、隨手記與日記輸入框。
- 入口會用本分頁的 `sessionStorage` 交接目標代號、身分和時間。由既有 `an:open` 路由消費一次，超過 10 分鐘或換了帳號即失效。開啟時由社團或貼文頁重新檢查權限。沒有背景模型、額外資料表或外部行事曆寫入。

## 重現檢查

使用 Node.js 22.22 或 24。瀏覽器測試沿用 [本機測試環境](../tools/check/README.md) 和合成帳號。

```sh
node tools/check/life-calendar.test.mjs
node tools/check/agenda.test.mjs
node tools/device-test/run.js angel-nav angel taphone
node tools/check/agenda.e2e.mjs
ANGEL_DESKTOP=1 node tools/check/agenda.e2e.mjs
node tools/check/workspace-save.e2e.mjs
node tools/perf-test/workspace.e2e.mjs
node tools/perf-test/todos.e2e.mjs
```

離線更新沿用版本化程式快取。若新版必要檔案中斷，先用舊版，重連後再整批更新。回退時還原整個網頁批次與對應快取版本。這一批不必降級或刪除使用者資料。
