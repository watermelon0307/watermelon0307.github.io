# 餘溫網頁 V1.5.31　角色近況與事件簿

快取版本 `2026-12-18-v1531-core`。這是 WARMTH UNIVERSE 第一批共用服務。

## 在手機上使用

1. 打開角色的「生命檔案」，查看一週活動和心情。只有角色實際運作的日期會有資料。暫停期間會留白。
2. 在 ANGEL.NET 同意角色自行參與活動。角色願意參加時，已獲准查看的「TA 的手機 → 行事曆」會在角色當地日期列出「已答應」。完成出席後才會改成「已出席」。未到場的邀請在活動結束後移除。這些資料不會加入你的現實手機行事曆。
3. 在「設定 → 裝置 → 事件簿與權限」選擇要記錄的來源。預設全部關閉。完成投遞後工作空間會顯示最近一項。可延後、取消、查看歷史、重播或重試。關閉某項來源會刪除該項事件簿紀錄，不影響原始資料。
4. 在「夢境」裡整理經歷或寫醒來小記。只有你選擇帶回的片段才會加入主線。若其他視窗改了同一條線，重新開啟再試一次。

## 其他改動

- 同名 ANGEL.NET 角色分開核對身分。修改人設後，停止採用送出前的舊語氣。角色口吻只用必要的風格資訊。
- 世界書查詢核對存檔內的角色、世界線、類型和版本，封存或變動時停止。記憶更正不把原文寫進事件簿。裝置記憶鎖也適用於收據和歷史。
- 更新中斷保留原本可開啟的版本。安裝完成後，事件簿設定在斷網時也能操作。

## 範圍與開發驗收

角色日程與事件排程在網頁前景運作，離線補算有上限。事件重播只更新收據，不能發文、呼叫模型或使用真實工具。聯機戰役、跨平台事件補投與完整第三方介面仍在開發中。此版未變更雲端資料庫和收費規則。

在專案根目錄執行以下測試。瀏覽器測試使用全新測試身分與合成資料，不會向使用者發訊息。

```sh
for test in soul-week angel-identity core-events angel-events angel-world dream-store dream-db world; do
  node "tools/check/$test.test.mjs" || exit 1
done
for test in soul-week angel-identity core-events phone-agenda dream memory-correction; do
  node "tools/check/$test.e2e.mjs" || exit 1
done
node tools/check/offline-install.test.mjs
OFFLINE_ROLES=1 OFFLINE_WORKSPACE=1 node tools/check/offline-upgrade.e2e.mjs
```

參閱[架構與遷移](universe/architecture.md)及[事件簿操作邊界](universe/events.md)。
