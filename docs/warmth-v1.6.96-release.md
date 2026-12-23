# 餘溫網頁 V1.6.96｜換代答人設時保留語氣與稱呼

[手機圖解](warmth-keep-names.html) · [核對同名成員](warmth-room-names.html) · [群聊操作與部署](universe/group-dialogue.md)

想讓阿澄換一段介紹，卻不想重新設定他怎麼叫社團同學？現在可以先核對雲端那份稱呼和說話習慣，再決定是否和新的人設一起使用。

## 在自己的真人群組操作

1. 使用當初帶入角色的裝置。點自己的 AI，選「核對並更新代答卡」。這項功能需要已有代答卡、已同步的群內補充，以及全員同意。
2. 看清楚這次要用的人設。如果只想換人設，直接確認。與舊版相同，實際變更人設會移除雲端原有補充。
3. 想保留時，選「查看要保留的語氣和稱呼」。同名真人會分行顯示，AI 會標示邀請人。確認後按「確認替換並保留」。要改其中一項，請先關閉，回「群內人設與關係」單獨編輯並同步。
4. 送出後失去連線，請留在本頁，連網後按「查詢這次更新」。已確認就不用再存。尚未查到時可以稍後再查。另一台裝置先改過、成員換人、有人撤回授權或代答已關閉時，請重新核對。

## 資料範圍

- 此操作不發文、不呼叫模型，也不會同步本機的稱呼草稿、私聊或記憶。核對時仍要檢查準備分享的人設是否包含私人資訊。後續實際發生的代答按原有用量規則處理。
- 本次識別碼只在核對頁存活期間供查詢。已送出的操作不會因為關閉頁面而撤銷。查詢不需要再傳角色文字，也不會重試替換。
- 伺服器會在同一筆交易驗證原有補充和新卡，兩部分沿用原來各自的寫入限制。任何一步失敗都不會只存其中一份。舊版後端無法保留時不會退回直接替換。

## 驗收

- `node --test tools/link-test/keep.test.mjs tools/link-test/guest-profile.test.mjs` 核對同名邀請人和其他群友、錯誤資料及版本失效。
- 在本機 PostgreSQL 執行 `node tools/link-test/keep.sql.test.mjs`、`node tools/link-test/review.sql.test.mjs` 和 `node tools/link-test/profile.sql.test.mjs`。測試重複部署、並行修改、任一步失敗回復、舊回覆作廢、撤權與查詢隔離。
- 在隔離的本機 Auth、PostgREST、Realtime 與測試網站執行 `tools/link-test/profile.e2e.mjs`。`PRACTICE_MODE` 可設為 `keep`、`keepReadRace`、`keepRace`、`keepReset`、`keepCancel`、`keepLeave`、`keepRevoke`、`keepOld`、`keepLost`、`keepNewer` 或 `keepOffline`。舊版情境使用尚未套用 `20270308_warmth_link_keep.sql` 的資料庫。
- `KEEP_NAMES_GUIDE=1 node tools/check/club-guide.e2e.mjs` 檢查手機版閱讀、跳頁、離線檔與列印版。
